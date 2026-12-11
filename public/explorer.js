import {strings as s} from '/js/strings.js';
// This module mounts the place's 3D explorer and its accessible activity list.
// The local 3D engine is shared by every place; filters and selection use the same API records.
// The returned disposer releases listeners, animation frames and graphics resources.
import { icon, illustration } from '/js/art.js';
import { date, localizeValue } from '/js/core.js';
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const typeOf = item => ['lost', 'found'].includes(item.type?.toLowerCase()) ? item.type.toLowerCase() : 'sighting';
const itemTitle = item => item.title || item.text || s.copyCommunitySighting;
const itemKey = item => `${typeOf(item)}:${item.id}`;
const count = zone => zone.items.length;

export async function mountExplorer(container, { placeId, venues = [], api, onReport, onPlace, onVenue, onNewReport, onMatch }) {
  if (!document.querySelector('link[data-venue-styles]')) {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/explorer.css' });
    link.dataset.venueStyles = '';
    document.head.append(link);
  }
  let disposed = false, generation = 0, scene = null, venueMap = null, sceneVersion = 0;
  let mode = '2d', selectedZone = null, selectedItem = null, expanded = null, separated = false, dusk = false;
  let type = '', range = '', category = '', statusFilter = '', search = '', fromDate = '', toDate = '', data = null, sourceData = null, lastError = '';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const el = name => container.querySelector(`[data-venue="${name}"]`);
  const venueName = localizeValue(venues.find(v => v.id === placeId)?.name || (placeId === 'diu' ? s.copyDIUPermanentCampus : s.copyFarmgateMetroStation));
  container.innerHTML = `<section class="venue-explorer" aria-label="${escape(venueName)} ${s.venueExplorer}">
    <div class="venue-heading"><div><p class="eyebrow">${s.copyTHEPLACEBEHINDTHEREPORT}</p><h2>${escape(venueName)}</h2><p class="muted" data-venue="accuracy">${s.copyLoadingLocationProvenance}</p></div><div class="venue-heading-actions"><label class="venue-filter">${s.copyActiveVenue}<select data-venue="venue" aria-label="${s.copyActiveVenue}">${venues.map(v => `<option value="${escape(v.id)}"${v.id === placeId ? ' selected' : ''}>${escape(localizeValue(v.name))}</option>`).join('')}</select></label><button type="button" data-venue-command="place">${s.copyBackToPlace} ${icon('chevron')}</button></div></div>
    <div class="venue-controls"><details class="venue-filters"><summary>${s.copyFilterActivity}</summary><div class="venue-toolbar" aria-label="${s.copyExplorerFilters}">
      <label class="venue-filter">${s.copyReportType}<select data-venue="type"><option value="">${s.copyAllActivity}</option><option value="lost">${s.lost}</option><option value="found">${s.found}</option><option value="sighting">${s.sightings}</option></select></label>
      <label class="venue-filter">${s.copyTimeRange}<select data-venue="range"><option value="">${s.copyAllTime}</option><option value="1">${s.last24Hours}</option><option value="7">${s.last7Days}</option><option value="30">${s.last30Days}</option></select></label>
      <label class="venue-filter">${s.copyCategory}<select data-venue="category"><option value="">${s.copyAllCategories}</option></select></label>
      <label class="venue-filter">${s.copyBuildingOrZone}<select data-venue="zone"><option value="">${s.copyAllAreas}</option></select></label>
      <label class="venue-filter">${s.copyStatus}<select data-venue="state"><option value="">${s.copyAllStatuses}</option><option value="open">${s.copyLookingForAnOwner}</option><option value="claimed">${s.copyOwnershipCheck}</option><option value="returned">${s.returned}</option><option value="closed">${s.closed}</option><option value="visible">${s.copyPublicSighting}</option></select></label>
      <label class="venue-filter">${s.from}<input data-venue="from" type="date"></label><label class="venue-filter">${s.to}<input data-venue="to" type="date"></label>
      <label class="venue-filter venue-search">${s.copySearchBuildingsAndReports}<input data-venue="search" type="search" placeholder="${s.copySearchNamesOrActivity}"></label>
      <button type="button" data-venue-command="refresh" aria-label="${s.copyRefreshRealVenueActivity}">${s.copyRefresh}</button>
    </div></details></div>
    <p class="venue-status" data-venue="status" role="status">${s.copyLoadingZonesAndRealReportActivity}</p>
    <div class="venue-layout"><div class="venue-spatial-column">
      <div class="venue-stage" data-venue="stage" aria-busy="true"><div class="venue-skeleton" role="status"><span></span><p>${s.copyPreparingTheLocalVenueModel}</p></div></div>
      <div class="venue-scene-controls"><div class="venue-view-switch" role="group" aria-label="Map view"><button type="button" data-venue-command="2d" aria-pressed="true">${s.mapView2D}</button><button type="button" data-venue-command="3d" aria-pressed="false">${s.mapView3D}</button></div><button type="button" data-venue-command="zoom-in" aria-label="${s.mapZoomIn}" title="${s.mapZoomIn}">+</button><button type="button" data-venue-command="zoom-out" aria-label="${s.mapZoomOut}" title="${s.mapZoomOut}">&#8722;</button><button type="button" data-venue-command="reset">${s.copyResetView}</button><button type="button" data-venue-command="levels" aria-pressed="false" data-venue="levels-control">${s.copySeparateLevels}</button><button type="button" data-venue-command="dusk" aria-pressed="false">${s.copyDaylight}</button><span class="small muted" data-venue="help">${s.mapNavigationHelp}</span></div>
      <div class="venue-legend" aria-label="${s.copySceneSignals}"><span class="venue-type lost">${icon('lost',16)} ${s.lost}</span><span class="venue-type found">${icon('found',16)} ${s.found}</span><span class="venue-type sighting">${icon('sighting',16)} ${s.sighting}</span><span class="venue-type match">${icon('match',16)} ${s.possible}</span><span class="small muted" data-venue="scene-note">${s.copy3DScenePositionsAreIllustrative}</span></div>
      <section class="venue-report-panel" data-venue="panel" aria-label="${s.copySelectedReport}"><h3>${s.copyAPlaceForEveryLead}</h3><p class="muted">${s.copySelectAZoneOrAReportOnlyPublicDetails}</p></section>
      <button type="button" data-venue-command="new-report">${s.copyReportAtThisPlace}</button>
    </div><aside class="venue-companion" aria-label="${s.copyAccessibleVenueActivityList}"><div class="venue-list-heading"><p class="eyebrow">${s.copyZONEDIRECTORY}</p><span data-venue="total" class="small muted"></span></div><div data-venue="list"></div></aside></div>
    <p class="venue-announcement" data-venue="announce" aria-live="polite" aria-atomic="true"></p>
  </section>`;

  function groups() { return data ? [...data.zones, data.unspecified].filter(Boolean) : []; }
  function findItem(key) { return groups().flatMap(z => z.items).find(i => itemKey(i) === key); }
  function publicItems() { return [...new Map(groups().flatMap(z => z.items).map(item => [item.id, item])).values()]; }
  function applyFilters() {
    if (!sourceData) return;
    const start = fromDate ? Date.parse(`${fromDate}T00:00:00+06:00`) : -Infinity;
    const end = toDate ? Date.parse(`${toDate}T23:59:59.999+06:00`) : Infinity;
    const rolling = range ? Number(sourceData.clock || Date.now()) - Number(range) * 86400000 : -Infinity;
    const needle = search.trim().toLocaleLowerCase();
    const all = [...sourceData.zones, sourceData.unspecified];
    const filtered = all.map(group => ({ ...group, items: group.items.filter(item => {
      const stamp = Number(item.occurred_at || item.created_at || 0);
      const haystack = `${item.title || ''} ${item.description || ''} ${item.category || ''} ${group.name} ${group.canonical_name || ''}`.toLocaleLowerCase();
      const related = sourceData.matches.some(m => [m.lost_id, m.found_id].includes(item.report_id || item.id));
      return (!type || (type === 'matches' ? related : typeOf(item) === type))
        && (!category || item.category === category)
        && (!statusFilter || item.state === statusFilter)
        && (!(fromDate || toDate || range) || stamp > 0 && stamp >= Math.max(start, rolling) && stamp <= end)
        && (!needle || haystack.includes(needle));
    }) }));
    const matchRows = sourceData.matches.filter(match => [match.lost_id, match.found_id].every(id => filtered.some(group => group.items.some(item => id === (item.report_id || item.id)))));
    data = { ...sourceData, zones: filtered.slice(0, -1), unspecified: filtered.at(-1), matches: matchRows };
  }
  function updateFilterOptions() {
    const categories = [...new Set([...sourceData.zones, sourceData.unspecified].flatMap(z => z.items.map(i => i.category).filter(Boolean)))].sort();
    const categorySelect = el('category');
    categorySelect.innerHTML = `<option value="">${s.copyAllCategories}</option>` + categories.map(c => `<option value="${escape(c)}">${escape(localizeValue(c))}</option>`).join('');
    categorySelect.value = category;
    const zoneSelect = el('zone');
    zoneSelect.innerHTML = `<option value="">${s.copyAllAreas}</option>` + sourceData.zones.map(z => `<option value="${escape(z.id)}">${escape(localizeValue(z.name))}</option>`).join('') + `<option value="unspecified">${s.copyUnspecifiedArea}</option>`;
    zoneSelect.value = selectedZone || '';
    el('accuracy').textContent = mode === '2d' ? 'OpenStreetMap · public report points and approximate areas' : s.copy3DSceneForOrientationOnly;
    el('levels-control').hidden = !sourceData.zones.some(z => z.level > 0);
    el('stage').dataset.environment = venues.find(v => v.id === placeId)?.scene || 'venue';
  }
  function announce(text) { el('announce').textContent = text; }
  function status(text) { el('status').textContent = text; }
  function selection() {
    container.querySelectorAll('[data-venue-zone]').forEach(button => {
      const selected = button.dataset.venueZone === selectedZone;
      button.setAttribute('aria-pressed', String(selected));
      button.classList.toggle('selected', selected);
    });
    container.querySelectorAll('[data-venue-item]').forEach(button => {
      const selected = button.dataset.venueItem === selectedItem;
      button.classList.toggle('selected', selected);
    });
  }
  function renderList(scrollToTop = false) {
    if (!data) return;
    const focused = el('list').contains(document.activeElement) ? document.activeElement : null;
    const focusKey = focused?.dataset.venueZone || focused?.dataset.venueItem;
    el('total').textContent = `${groups().reduce((n, z) => n + count(z), 0)} ${s.copyReports}${data.matches.length ? ` · ${data.matches.length} ${s.copyPossibleMatchesFragment}` : ''}`;
    const matches = data.matches.length ? `<section class="venue-zone-group venue-match-group"><p class="eyebrow">${s.copyPOSSIBLEMATCHES}</p>${data.matches.map(m => `<button class="venue-match-row" type="button" data-venue-match="${escape(m.id)}"><span class="venue-type match">${icon('match',16)} ${s.possible}</span><strong>${escape(m.lost_title || s.copyLostReport)} ${s.and} ${escape(m.found_title || s.copyFoundReport)}</strong><span class="small muted">${s.copyCompareThePublicDetails}</span></button>`).join('')}</section>` : '';
    const needle=search.trim().toLocaleLowerCase();
    const visibleGroups=groups().filter(z=>(z.id||'unspecified')===selectedZone||!needle||`${z.name} ${z.canonical_name || ''}`.toLocaleLowerCase().includes(needle)||z.items.length).sort((a,b)=>Number(!a.id)-Number(!b.id)||count(b)-count(a));
    const prioritized = visibleGroups.find(z => z.id && z.id === selectedZone);
    const hasRecords=groups().some(z=>z.items.length);
    const emptyState=!hasRecords?`<div class="venue-zone-empty">${illustration('bag')}<p>${s.copyNothingReportedHereYetYourReportCouldHelpSomeone}</p><button type="button" data-venue-command="new-report">${s.copyReportAtThisPlace}</button></div>`:'';
    const matchAccess=data.beacon_matches_locked?`<p class="small muted">${s.copySignInToSeePossibleMatchesForYourReports}</p>`:'';
    const renderGroup = z => `<section class="venue-zone-group"><button type="button" class="venue-zone-heading" data-venue-zone="${escape(z.id || 'unspecified')}" aria-pressed="false"><span>${icon('pin',16)} ${data.zones.indexOf(z) >= 0 ? `${data.zones.indexOf(z) + 1}. ` : ''}${escape(localizeValue(z.name))}</span><span class="venue-zone-count">${count(z)}</span></button><p class="venue-zone-meta">${z.id ? `${count(z)} ${s.copyReportsInThisArea}` : s.copyAMorePreciseAreaHasNotBeenShared}</p>${z.items.map(item => `<button type="button" class="venue-report-row ${typeOf(item)}" data-venue-item="${escape(itemKey(item))}" data-venue-report="${escape(item.report_id || item.id)}" data-source="${escape(item.source || 'network')}"><span class="venue-type">${icon(typeOf(item),16)} ${({lost:s.lost,found:s.found,sighting:s.sighting})[typeOf(item)]}</span><strong>${escape(itemTitle(item))}</strong><span class="small muted">${escape(localizeValue(item.source_zone || z.name))}${item.public_subplace ? ' · ' + escape(item.public_subplace) : ''}${item.state === 'returned' ? s.returnedSuffix : ''}${item.demo || item.space && item.space !== 'live' ? s.demoDataSuffix : ''}</span></button>`).join('') || `<p class="venue-zone-empty">${s.copyNoActivityInThisFilter}</p>`}</section>`;
    el('list').innerHTML = (prioritized ? renderGroup(prioritized) : '') + emptyState + matchAccess + matches + (visibleGroups.filter(z => z !== prioritized).map(renderGroup).join('') || (!prioritized ? `<p class="venue-zone-empty">${s.copyNoMatchingReportsClearAFilterToSeeAll}</p>` : ''));
    selection();
    if (focusKey) [...el('list').querySelectorAll('[data-venue-zone],[data-venue-item]')].find(button => (button.dataset.venueZone || button.dataset.venueItem) === focusKey)?.focus({ preventScroll: true });
    if (scrollToTop) el('list').scrollTo({ top: 0, behavior: reduced.matches ? 'auto' : 'smooth' });
  }
  function renderPanel() {
    const item = findItem(selectedItem);
    const zone = groups().find(z => (z.id || 'unspecified') === selectedZone);
    if (item) {
      const reportId = item.report_id || item.id;
      const precision = zone?.id ? s.copyApproximateArea : s.copyAMorePreciseAreaHasNotBeenShared;
      el('panel').innerHTML = `<div class="venue-panel-heading"><span class="venue-type ${typeOf(item)}">${icon(typeOf(item))} ${({lost:s.lost,found:s.found,sighting:s.sighting})[typeOf(item)]}</span>${item.demo || item.space && item.space !== 'live' ? `<span class="pill demo">${s.copyDEMODATA}</span>` : ''}</div><div class="venue-report-detail">${item.photo_url ? `<img src="${escape(item.photo_url)}" alt="${escape(itemTitle(item))}" width="160" height="120" loading="lazy">` : `<div class="venue-no-photo">${illustration(item.category || 'bag')}</div>`}<div><h3>${escape(itemTitle(item))}</h3><p>${escape(item.description || item.text || '')}</p><p class="small muted">${escape(localizeValue(zone?.name || (item.source_zone ? `${item.source_zone} ${s.copyNotPlacedInScene}` : s.copyUnspecifiedArea)))} · ${item.public_subplace ? escape(item.public_subplace) + ' · ' : ''}${escape(item.state === 'returned' ? s.returned : item.type === 'found' ? s.copyHeldSafely : s.copyLookingForALead)}${item.occurred_at || item.created_at ? ` · ${escape(date(item.occurred_at || item.created_at))} ${s.copyDhaka}` : ''}</p><p class="venue-precision">${s.copyLocationPrecision} ${escape(precision)}${s.markerSpacingNote}</p><button type="button" data-venue-report="${escape(reportId)}" data-source="${escape(item.source || 'network')}">${s.copyOpenFullReport} ${icon('chevron',16)}</button></div></div><p class="small muted">${s.copyAMarkerIsAPublicLeadPeopleVerifyOwnership}</p>`;
    } else if (zone) {
      el('panel').innerHTML = `<p class="eyebrow">${zone.id ? `${escape(s.copyApproximateArea)} · ${escape(s.location)}` : s.copyAREANOTSHARED}</p><h3>${escape(zone.name)}</h3><p>${count(zone)} ${count(zone) === 1 ? s.record : s.records} ${s.copyInTheSelectedFilters}</p><p class="muted">${zone.id ? (count(zone) ? s.copyMarkersShowAreaOnly : s.copyNoReportsOrSightingsInThisAreaYet) : s.copyRecordsWithoutSupportedArea}</p>${zone.id ? `<button type="button" data-venue-command="new-report" data-venue-zone-id="${escape(zone.id)}">${s.copyReportIn} ${escape(zone.name)}</button>` : ''}`;
    } else {
      el('panel').innerHTML=`<h3>${s.copyAPlaceForEveryLead}</h3><p class="muted">${s.copySelectAZoneOrReportOnlyPublicDetailsAppear}</p>`;
    }
  }
  function updateViewButtons() {
    container.querySelectorAll('[data-venue-command="2d"],[data-venue-command="3d"]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.venueCommand === mode)));
  }
  async function loadMap() {
    if (disposed || !data) return;
    const viewRequest = ++sceneVersion;
    updateViewButtons();
    scene?.dispose(); scene = null;
    el('stage').setAttribute('aria-busy', 'true');
    status('Loading 2D OpenStreetMap…');
    try {
      const { createPublicMap } = await import('/venue-map.js');
      if (disposed || viewRequest !== sceneVersion) return;
      const place = venues.find(v => v.id === placeId);
      venueMap = await createPublicMap(el('stage'), {
        place, items: publicItems(), selectedItem: findItem(selectedItem),
        onItem: item => chooseItem(itemKey(item), false),
        onNearby: async (origin, radius) => {
          const query = new URLSearchParams({ lat: String(origin.lat), lng: String(origin.lng), radius: String(radius), originRadius: String(origin.radiusMeters || 0) });
          const response = await api(`/nearby?${query}`);
          return response.results || [];
        },
      });
      el('stage').setAttribute('aria-busy', 'false');
      el('help').textContent = s.mapPanZoomHelp;
      status(s.mapAccuracyLegend);
      updateViewButtons();
    } catch {
      if (!disposed && viewRequest === sceneVersion) {
        venueMap = null;
        el('stage').setAttribute('aria-busy', 'false');
        el('stage').innerHTML = `<div class="venue-error"><h3>${s.mapUnavailableTitle}</h3><p>${s.mapUnavailableBody}</p><button type="button" data-venue-command="3d">${s.mapView3D}</button></div>`;
        status(s.mapUnavailableTitle);
      }
    }
  }
  function chooseZone(id, focusCamera = true) {
    selectedZone = id || null;
    el('zone').value = selectedZone || '';
    selectedItem = null;
    if (expanded && expanded !== selectedZone) expanded = null;
    renderList(true); renderPanel();
    venueMap?.selectItem(null); scene?.selectItem(null); scene?.selectZone(selectedZone, focusCamera);
    const zone = groups().find(z => (z.id || 'unspecified') === selectedZone);
    announce(selectedZone ? `${zone?.name || s.copyUnspecifiedArea} ${s.selectedComma} ${zone ? count(zone) : 0} ${s.recordsPeriod}` : s.copyVenueViewReset);
  }
  function chooseItem(key, focusCamera = true) {
    const item = findItem(key);
    if (!item) return;
    const zoneChanged = selectedZone !== (item.zone_id || 'unspecified');
    selectedZone = item.zone_id || 'unspecified'; selectedItem = key;
    el('zone').value = selectedZone;
    expanded = selectedZone;
    renderList(zoneChanged); renderPanel();
    venueMap?.selectItem(item);
    scene?.setActivity(data.zones, expanded); scene?.selectItem(key); if (focusCamera) scene?.selectZone(selectedZone);
    announce(`${({lost:s.lost,found:s.found,sighting:s.sighting})[typeOf(item)]}: ${itemTitle(item)}, ${groups().find(z => z.id === selectedZone)?.name || s.copyUnspecifiedArea}.`);
  }
  async function loadScene() {
    if (disposed || !data) return;
    const sceneRequest = ++sceneVersion;
    mode = '3d';
    updateViewButtons();
    el('help').textContent = s.copyDragToOrbitScrollToZoomRightDragTo;
    el('stage').setAttribute('aria-busy', 'true');
      scene?.dispose(); scene = null; venueMap?.dispose(); venueMap = null;

    el('stage').innerHTML = `<div class="venue-skeleton" role="status"><span></span><p>${s.copyLoadingTheLocal3DEngine}</p></div>`;
    status(s.copyLoading3DViewReportsAndZonesRemainAvailableIn);
    try {
      const { createVenueScene } = await import('/vendor/scene.js');
      if (disposed || sceneRequest !== sceneVersion) return;
      el('stage').replaceChildren();
      scene = createVenueScene(el('stage'), { zones:data.zones, placeId, environment:venues.find(v => v.id === placeId)?.scene || 'venue', venueName, reducedMotion:reduced.matches,
        onZone:id => chooseZone(id), onItem:key => chooseItem(key),
        onMatch:(id, source) => onMatch?.(id, source),
        onCluster:id => { expanded=id; chooseZone(id); scene?.setActivity(data.zones, expanded); },
        onContextLoss:() => sceneUnavailable(s.copyTheGraphicsContextWasLostDirectoryRemainsAvailable)
      });
      scene.setActivity(data.zones, expanded); scene.setSeparated(separated, true); scene.setDusk(dusk); scene.setMatches(data.matches || []);
      if (selectedZone) scene.selectZone(selectedZone, false);
      if (selectedItem) scene.selectItem(selectedItem);
      el('stage').setAttribute('aria-busy','false');
      status(s.copy3DExplorerRealZoneActivityIllustrativeModelNotA);
    } catch (error) {
      if (!disposed && sceneRequest === sceneVersion) sceneUnavailable(s.copy3DGraphicsUnavailableAccessibleDirectory);
    }
  }
  function sceneUnavailable(message) {
    scene?.dispose(); scene = null;
    el('stage').setAttribute('aria-busy', 'false');
    el('stage').innerHTML = `<div class="venue-error"><h3>${s.copy3DExplorerUnavailable}</h3><p>${message}</p><button type="button" data-venue-command="refresh">${s.copyRetry3DExplorer}</button></div>`;
    status(message);
  }
  async function refresh() {
    const version = ++generation;
    status(s.copyRefreshingRealZoneActivity);
    el('stage').setAttribute('aria-busy','true');
    try {
      const definitions = await api(`/places/${encodeURIComponent(placeId)}/zones`);
      const activity = await api(`/places/${encodeURIComponent(placeId)}/zone-activity`);
      if (disposed || version !== generation) return;
      const matchResponse = await api('/matches').catch(() => ({ matches: [] }));
      const reportItems = [...activity.zones.flatMap(z => z.items || []), ...(activity.unspecified?.items || [])].filter(i => ['lost', 'found'].includes(i.type?.toLowerCase()));
      const reportById = new Map(reportItems.map(r => [r.id, r]));
      const connections = matchResponse.matches.filter(m => !['dismissed','rejected'].includes(m.state)
        && reportById.get(m.lost_id)?.zone_id && reportById.get(m.found_id)?.zone_id);
      sourceData = { ...activity, zones:definitions.zones.map(z => { const live = activity.zones.find(a=>a.id === z.id); return {...z,...live,canonical_name:live?.name || z.name,name:localizeValue(live?.model_label || live?.name || z.model_label || z.name),items:live?.items || []}; }), unspecified:activity.unspecified ? {...activity.unspecified,name:s.copyUnspecifiedArea} : {id:null,name:s.copyUnspecifiedArea,items:[]}, matches:[...connections,...(activity.beacon_matches || [])] };
      applyFilters(); updateFilterOptions();
      lastError = '';
      if (selectedItem && !findItem(selectedItem)) selectedItem = null;
      renderList(); renderPanel();
      if (mode === '3d' && scene) { scene.setActivity(data.zones,expanded); scene.setMatches(data.matches); status(s.copy3DExplorerRealZoneActivityRefreshed); el('stage').setAttribute('aria-busy','false'); }
      else if (mode === '2d' && venueMap) { venueMap.setItems(publicItems()); el('stage').setAttribute('aria-busy','false'); }
      else if (mode === '3d') await loadScene();
      else await loadMap();
    } catch (error) {
      if (disposed || version !== generation) return;
      lastError = error.message;
      status(s.copyVenueActivityCouldNotLoadRefreshToRetry);
      el('stage').setAttribute('aria-busy','false');
      if (!data) {
        el('stage').innerHTML = `<div class="venue-error"><h3>${s.copyTheVenueIsTemporarilyUnavailable}</h3><p>${s.copyReportsAndRecoveryStillWorkFromThePlacePage}</p><button type="button" data-venue-command="refresh">${s.copyRetryLoading}</button><button type="button" data-venue-command="place">${s.copyReturnToPlace}</button></div>`;
        el('list').innerHTML = `<p class="muted">${s.copyNoZoneDataLoadedRetryToSeeTheReal}</p>`;
      }
    }
  }
  const onClick = event => {
    const command = event.target.closest('[data-venue-command]')?.dataset.venueCommand;
    const zone = event.target.closest('[data-venue-zone]')?.dataset.venueZone;
    const report = event.target.closest('[data-venue-report]')?.dataset.venueReport;
    const cluster = event.target.closest('[data-venue-cluster]')?.dataset.venueCluster;
    const matchId = event.target.closest('[data-venue-match]')?.dataset.venueMatch;
    const match = data?.matches.find(m => m.id === matchId);
    if (command === 'place') onPlace(placeId);
    else if (command === 'refresh') refresh();
    else if (command === '2d' || command === '3d') { mode = command; updateFilterOptions(); command === '2d' ? loadMap() : loadScene(); }
    else if (command === 'new-report') onNewReport?.(placeId, event.target.closest('[data-venue-zone-id]')?.dataset.venueZoneId || selectedZone);
    else if (command === 'dusk') { dusk=!dusk;event.target.closest('button').setAttribute('aria-pressed',String(dusk));event.target.closest('button').textContent=dusk?s.dusk:s.copyDaylight;scene?.setDusk(dusk);announce(dusk?s.copyDuskLightingSelected:s.copyDaylightSelected); }
    else if (command === 'zoom-in' || command === 'zoom-out') (mode === '2d' ? venueMap : scene)?.zoom(command === 'zoom-in' ? -1 : 1);
    else if (command === 'reset') { expanded=null; chooseZone(null, false); (mode === '2d' ? venueMap : scene)?.reset(); }
    else if (command === 'levels') { separated=!separated; event.target.closest('button').setAttribute('aria-pressed',String(separated)); scene?.setSeparated(separated); announce(separated?s.copyPlatformLevelSeparated:s.copyPlatformLevelRestored); }
    else if (match) onMatch?.(match.match_id || match.id, match.source || 'network');
    else if (zone) chooseZone(zone);
    else if (report) onReport(report, event.target.closest('[data-venue-report]')?.dataset.source || 'network');
    else if (cluster) { expanded=cluster; chooseZone(cluster); scene?.setActivity(data.zones,expanded); }
  };
  const onChange = event => {
    if (event.target === el('venue')) { onVenue?.(event.target.value); return; }
    if (event.target === el('type')) type=event.target.value;
    if (event.target === el('range')) range=event.target.value;
    if (event.target === el('category')) category=event.target.value;
    if (event.target === el('zone')) { chooseZone(event.target.value); return; }
    if (event.target === el('state')) statusFilter=event.target.value;
    if (event.target === el('from')) fromDate=event.target.value;
    if (event.target === el('to')) toDate=event.target.value;
    if (event.target === el('search')) return;
    applyFilters();renderList();renderPanel();
    if(selectedItem&&!findItem(selectedItem)){selectedItem=null;scene?.selectItem(null);}
    if (mode === '2d') venueMap?.setItems(publicItems()); else { scene?.setActivity(data.zones,expanded); scene?.setMatches(data.matches); }
  };
  const onInput = event => {if(event.target===el('search')){search=event.target.value;applyFilters();renderList();renderPanel();if(mode==='2d')venueMap?.setItems(publicItems());else{scene?.setActivity(data.zones,expanded);scene?.setMatches(data.matches);}}};
  const onReduced = () => mode === '3d' ? loadScene() : loadMap();
  container.addEventListener('click',onClick); container.addEventListener('change',onChange);container.addEventListener('input',onInput); reduced.addEventListener('change',onReduced);
  container.__venueExplorer = { selectZone:chooseZone, setView: mode === '2d' ? loadMap : loadScene, refresh, getMetrics:()=>({mode, lastError, ...(scene?.getMetrics() || {draws:0,triangles:0}),records:groups().reduce((n,z)=>n+count(z),0)}) };
  await refresh();
  return () => { disposed=true; generation++; scene?.dispose(); venueMap?.dispose(); container.removeEventListener('click',onClick); container.removeEventListener('change',onChange);container.removeEventListener('input',onInput); reduced.removeEventListener('change',onReduced); delete container.__venueExplorer; };
}
