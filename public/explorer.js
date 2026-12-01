const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon = (name, size = 20) => window.beaconIcon?.(name, size) || '';
const typeOf = item => ['lost', 'found'].includes(item.type?.toLowerCase()) ? item.type.toLowerCase() : 'sighting';
const itemTitle = item => item.title || item.text || 'Community sighting';
const itemKey = item => `${typeOf(item)}:${item.id}`;
const count = zone => zone.items.length;

export async function mountExplorer(container, { placeId, venues = [], api, onReport, onPlace, onVenue, onNewReport, onMatch }) {
  if (!document.querySelector('link[data-venue-styles]')) {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/explorer.css' });
    link.dataset.venueStyles = '';
    document.head.append(link);
  }
  let disposed = false, generation = 0, scene = null, sceneVersion = 0;
  let mode = '2d', selectedZone = null, selectedItem = null, expanded = null, separated = false, dusk = false;
  let type = '', range = '', category = '', zoneFilter = '', statusFilter = '', search = '', fromDate = '', toDate = '', data = null, sourceData = null, lastError = '';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const weak = navigator.hardwareConcurrency <= 2 || navigator.deviceMemory && navigator.deviceMemory <= 2;
  const el = name => container.querySelector(`[data-venue="${name}"]`);
  const venueName = venues.find(v => v.id === placeId)?.name || (placeId === 'diu' ? 'DIU Permanent Campus' : 'Farmgate Metro Station');
  container.innerHTML = `<section class="venue-explorer" aria-label="${escape(venueName)} venue explorer">
    <div class="venue-heading"><div><p class="eyebrow">THE PLACE BEHIND THE REPORT</p><h2>${escape(venueName)}</h2><p class="muted" data-venue="accuracy">Loading location provenance…</p></div><div class="venue-heading-actions"><label class="venue-filter">Active venue<select data-venue="venue" aria-label="Active venue">${venues.map(v => `<option value="${escape(v.id)}"${v.id === placeId ? ' selected' : ''}>${escape(v.name)}</option>`).join('')}</select></label><button type="button" data-venue-command="place">Back to place ${icon('chevron')}</button></div></div>
    <div class="venue-toolbar" aria-label="Explorer controls">
      <div class="venue-view-switch" role="group" aria-label="Venue view"><button type="button" data-venue-command="3d" aria-pressed="false">3D explorer</button><button type="button" data-venue-command="2d" aria-pressed="true">2D view</button></div>
      <label class="venue-filter">Report type<select data-venue="type"><option value="">All activity</option><option value="lost">Lost</option><option value="found">Found</option><option value="sighting">Sightings</option></select></label>
      <label class="venue-filter">Time range<select data-venue="range"><option value="">All time</option><option value="1">Last 24 hours</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select></label>
      <label class="venue-filter">Category<select data-venue="category"><option value="">All categories</option></select></label>
      <label class="venue-filter">Building or zone<select data-venue="zone"><option value="">All areas</option></select></label>
      <label class="venue-filter">Status<select data-venue="state"><option value="">All statuses</option><option>open</option><option>claimed</option><option>returned</option><option>closed</option><option>visible</option></select></label>
      <label class="venue-filter">From<input data-venue="from" type="date"></label><label class="venue-filter">To<input data-venue="to" type="date"></label>
      <label class="venue-filter venue-search">Search buildings and reports<input data-venue="search" type="search" placeholder="Search names or activity"></label>
      <button type="button" data-venue-command="refresh" aria-label="Refresh real venue activity">Refresh</button>
    </div>
    <p class="venue-status" data-venue="status" role="status">Loading zones and real report activity…</p>
    <div class="venue-layout"><div class="venue-spatial-column">
      <div class="venue-stage" data-venue="stage" aria-busy="true"><div class="venue-skeleton" role="status"><span></span><p>Preparing the local venue model…</p></div></div>
      <div class="venue-scene-controls"><button type="button" data-venue-command="reset">Reset view</button><button type="button" data-venue-command="levels" aria-pressed="false" data-venue="levels-control">Separate levels</button><button type="button" data-venue-command="dusk" aria-pressed="false">Daylight</button><span class="small muted" data-venue="help">Choose a zone to see its activity.</span></div>
      <div class="venue-legend" aria-label="Map signals"><span class="venue-type lost">${icon('lost',16)} Lost</span><span class="venue-type found">${icon('found',16)} Found</span><span class="venue-type sighting">${icon('sighting',16)} Sighting</span><span class="venue-type match">${icon('match',16)} Stored candidate</span><span class="small muted" data-venue="map-note">Zone-level map · marker spacing is visual only.</span></div>
      <section class="venue-report-panel" data-venue="panel" aria-label="Selected report"><h3>A place for every lead.</h3><p class="muted">Select a zone or a report. Only public details appear here; ownership is verified privately.</p></section>
      <button type="button" data-venue-command="new-report">Report at this place</button>
    </div><aside class="venue-companion" aria-label="Accessible venue activity list"><div class="venue-list-heading"><p class="eyebrow">ZONE DIRECTORY</p><span data-venue="total" class="small muted"></span></div><div data-venue="list"></div></aside></div>
    <p class="venue-announcement" data-venue="announce" aria-live="polite" aria-atomic="true"></p>
  </section>`;

  function groups() { return data ? [...data.zones, data.unspecified].filter(Boolean) : []; }
  function findItem(key) { return groups().flatMap(z => z.items).find(i => itemKey(i) === key); }
  function applyFilters() {
    if (!sourceData) return;
    const start = fromDate ? Date.parse(`${fromDate}T00:00:00+06:00`) : -Infinity;
    const end = toDate ? Date.parse(`${toDate}T23:59:59.999+06:00`) : Infinity;
    const rolling = range ? Number(sourceData.clock || Date.now()) - Number(range) * 86400000 : -Infinity;
    const needle = search.trim().toLocaleLowerCase();
    const all = [...sourceData.zones, sourceData.unspecified];
    const filtered = all.map(group => ({ ...group, items: group.items.filter(item => {
      const stamp = Number(item.occurred_at || item.created_at || 0);
      const haystack = `${item.title || ''} ${item.description || ''} ${item.category || ''} ${group.name}`.toLocaleLowerCase();
      const related = sourceData.matches.some(m => [m.lost_id, m.found_id].includes(item.report_id || item.id));
      return (!type || (type === 'matches' ? related : typeOf(item) === type))
        && (!category || item.category === category)
        && (!zoneFilter || (zoneFilter === 'unspecified' ? !group.id : group.id === zoneFilter))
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
    categorySelect.innerHTML = '<option value="">All categories</option>' + categories.map(c => `<option value="${escape(c)}">${escape(c)}</option>`).join('');
    categorySelect.value = category;
    const zoneSelect = el('zone');
    zoneSelect.innerHTML = '<option value="">All areas</option>' + sourceData.zones.map(z => `<option value="${escape(z.id)}">${escape(z.name)}</option>`).join('') + '<option value="unspecified">Unspecified area</option>';
    zoneSelect.value = zoneFilter;
    el('accuracy').textContent = placeId === 'diu' ? 'Approximate campus orientation · aerial-interpreted positions · illustrative forms.' : 'Illustrative station model · not a survey.';
    el('map-note').textContent = placeId === 'diu' ? 'Approximate positions · aerial-interpreted · marker spacing is visual only.' : 'Zone-level map · marker spacing is visual only.';
    el('levels-control').hidden = !sourceData.zones.some(z => z.level > 0);
    el('stage').dataset.environment = placeId === 'diu' ? 'campus' : 'station';
  }
  function announce(text) { el('announce').textContent = text; }
  function status(text) { el('status').textContent = text; }
  function selection() {
    container.querySelectorAll('[data-venue-zone]').forEach(button => {
      const selected = button.dataset.venueZone === (selectedZone || 'unspecified');
      button.setAttribute('aria-pressed', String(selected));
      button.classList.toggle('selected', selected);
    });
    container.querySelectorAll('[data-venue-item]').forEach(button => {
      const selected = button.dataset.venueItem === selectedItem;
      button.setAttribute('aria-pressed', String(selected));
      button.classList.toggle('selected', selected);
    });
  }
  function renderList() {
    el('total').textContent = `${groups().reduce((n, z) => n + count(z), 0)} reports · ${data.matches.length} stored matches`;
    const matches = data.matches.length ? `<section class="venue-zone-group venue-match-group"><p class="eyebrow">POTENTIAL MATCHES</p>${data.matches.map(m => `<button class="venue-match-row" type="button" data-venue-match="${escape(m.id)}"><span class="venue-type match">${icon('match',16)} ${m.source === 'beacon' ? 'CampusFind match' : 'Stored candidate'}</span><strong>${escape(m.evidence?.score ?? 'Stored score')} · ${escape(m.lost_title || m.lost_id)} ↔ ${escape(m.found_title || m.found_id)}</strong><span class="small muted">Open Match Intelligence evidence</span></button>`).join('')}</section>` : '';
    const needle=search.trim().toLocaleLowerCase();
    const visibleGroups=groups().filter(z=>(!zoneFilter||(zoneFilter==='unspecified'?!z.id:z.id===zoneFilter))&&(!needle||z.name.toLocaleLowerCase().includes(needle)||z.items.length));
    const hasRecords=groups().some(z=>z.items.length);
    const emptyState=!hasRecords?'<div class="venue-zone-empty">No reports or sightings in this venue yet. Use the existing report form to add the first real record.</div>':'';
    const matchAccess=data.beacon_matches_locked?'<p class="small muted">Sign in to the CampusFind app to see its stored match connections.</p>':'';
    el('list').innerHTML = emptyState + matchAccess + matches + (visibleGroups.map(z => `<section class="venue-zone-group"><button type="button" class="venue-zone-heading" data-venue-zone="${escape(z.id || 'unspecified')}" aria-pressed="false"><span>${icon('pin',16)} ${escape(z.name)}</span><span class="venue-zone-count">${count(z)}</span></button><p class="venue-zone-meta">${z.id ? `${escape(z.spatial_confidence || 'illustrative')} · ${escape(z.type)} · ${count(z)} reports` : 'Unspecified or unplaced location · no map pin'}</p>${z.items.map(item => `<button type="button" class="venue-report-row ${typeOf(item)}" data-venue-item="${escape(itemKey(item))}" aria-pressed="false"><span class="venue-type">${icon(typeOf(item),16)} ${typeOf(item)}</span><strong>${escape(itemTitle(item))}</strong><span class="small muted">${escape(item.source_zone ? `${item.source_zone} · unplaced` : z.spatial_confidence || 'unknown')} placement · ${escape(item.state || 'visible')}${item.demo || item.space && item.space !== 'live' ? ' · DEMO DATA' : ''}</span></button>`).join('') || '<p class="venue-zone-empty">No activity in this filter.</p>'}</section>`).join('') || '<p class="venue-zone-empty">No matching reports. Clear a filter to see all available activity.</p>');
    selection();
  }
  function renderPanel() {
    const item = findItem(selectedItem);
    const zone = groups().find(z => (z.id || 'unspecified') === selectedZone);
    if (item) {
      const reportId = item.report_id || item.id;
      const precision = zone?.id ? `${zone.spatial_confidence || 'illustrative'} · area-level` : 'Unknown · no map position';
      el('panel').innerHTML = `<div class="venue-panel-heading"><span class="venue-type ${typeOf(item)}">${icon(typeOf(item))} ${typeOf(item)}</span>${item.demo || item.space && item.space !== 'live' ? '<span class="pill demo">DEMO DATA</span>' : ''}</div><div class="venue-report-detail">${item.photo_url ? `<img src="${escape(item.photo_url)}" alt="${escape(itemTitle(item))}" width="160" height="120">` : '<div class="venue-no-photo">No public photo</div>'}<div><h3>${escape(itemTitle(item))}</h3><p>${escape(item.description || item.text || '')}</p><p class="small muted">${escape(zone?.name || (item.source_zone ? `${item.source_zone} · not placed on map` : 'Unspecified area'))} · ${escape(item.state || 'visible')}${item.occurred_at || item.created_at ? ` · ${escape(new Date(item.occurred_at || item.created_at).toLocaleString('en-GB', { timeZone:'Asia/Dhaka', dateStyle:'medium', timeStyle:'short' }))} Dhaka` : ''}</p><p class="venue-precision">Location precision: ${escape(precision)}. Marker spacing is visual only.</p><button type="button" data-venue-report="${escape(reportId)}" data-source="${escape(item.source || 'network')}">Open full report ${icon('chevron',16)}</button></div></div><p class="small muted">A marker is a public lead. People verify ownership.</p>`;
    } else if (zone) {
      el('panel').innerHTML = `<p class="eyebrow">${zone.id ? `${escape(zone.spatial_confidence || 'illustrative')} · ${escape(zone.type)}` : 'LOCATION UNKNOWN'}</p><h3>${escape(zone.name)}</h3><p>${count(zone)} real ${count(zone) === 1 ? 'record' : 'records'} in the selected filters.</p><p class="muted">${zone.id ? (count(zone) ? 'Markers refer to this area; marker spacing is visual only.' : 'No reports or sightings in this area yet.') : 'These records do not contain a supported map location, so no map marker is shown.'}</p>${zone.id ? `<button type="button" data-venue-command="new-report" data-venue-zone-id="${escape(zone.id)}">Report in ${escape(zone.name)}</button>` : ''}`;
    } else {
      el('panel').innerHTML='<h3>A place for every lead.</h3><p class="muted">Select a zone or report. Only public details appear here; ownership is verified privately.</p>';
    }
  }
  function chooseZone(id, focusCamera = true) {
    selectedZone = id;
    selectedItem = null;
    if (expanded && expanded !== selectedZone) expanded = null;
    selection(); renderPanel();
    if (mode === '2d') renderMap();
    else { scene?.selectItem(null); scene?.selectZone(selectedZone, focusCamera); }
    const zone = groups().find(z => (z.id || 'unspecified') === selectedZone);
    announce(`${zone?.name || 'Unspecified area'} selected, ${zone ? count(zone) : data.unspecified.items.length} records.`);
  }
  function chooseItem(key, focusCamera = true) {
    const item = findItem(key);
    if (!item) return;
    selectedZone = item.zone_id || 'unspecified'; selectedItem = key;
    expanded = selectedZone;
    selection(); renderPanel();
    if (mode === '2d') renderMap();
    else { scene?.setActivity(data.zones, expanded); scene?.selectItem(key); if (focusCamera) scene?.selectZone(selectedZone); }
    announce(`${typeOf(item)}: ${itemTitle(item)}, ${groups().find(z => z.id === selectedZone)?.name || 'Unspecified area'}.`);
  }
  function renderMap() {
    const stage = el('stage');
    const source = data.zones;
    const campus = placeId === 'diu';
    const linkedZones = new Set(data.matches.flatMap(m => [m.lost_id, m.found_id].map(id => data.zones.find(z => z.items.some(i => i.id === id))?.id).filter(Boolean)));
    stage.innerHTML = `<svg class="venue-map" viewBox="-34 -34 68 68" role="group" aria-label="Two dimensional ${campus ? 'DIU campus' : 'Farmgate station'} schematic with the same zones and reports"><title>${escape(venueName)} illustrative location map</title><text class="venue-map-level" x="-31" y="-30">N ↑ · SCHEMATIC, NOT TO SCALE</text>${source.map(z => {
      const offset = !campus && z.level === 1 ? 26 : 0;
      const x = z.x, y = z.z + offset;
      const items = z.items;
      const marker = items.length ? `<g class="venue-map-cluster" role="button" tabindex="0" data-venue-cluster="${escape(z.id)}" aria-label="${items.length} reports in ${escape(z.name)}; area-level locations"><circle cx="${x}" cy="${y}" r="2.4"/><text x="${x}" y="${y+.55}">${items.length}</text><text class="venue-map-precision" x="${x}" y="${y+3.6}">area</text></g>` : '';
      return `<g class="venue-map-zone${selectedZone === z.id ? ' selected' : ''} ${escape(z.type)}${linkedZones.has(z.id) ? ' has-match' : ''}" role="button" tabindex="0" data-venue-zone="${escape(z.id)}" aria-pressed="${selectedZone === z.id}" aria-label="${escape(z.name)}, ${escape(z.spatial_confidence || 'illustrative')} position, ${count(z)} reports"><rect x="${x-z.width/2}" y="${y-z.depth/2}" width="${z.width}" height="${z.depth}" rx=".5"/><text x="${x}" y="${y+0.7}">${escape(z.name)}</text></g>${marker}`;
    }).join('')}</svg>`;
    stage.setAttribute('aria-busy','false');
  }
  async function setView(next, reason = '') {
    if (disposed || !data) return;
    const sceneRequest = ++sceneVersion;
    mode = next;
    container.querySelectorAll('[data-venue-command="2d"],[data-venue-command="3d"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.venueCommand === mode)));
    el('help').textContent = next === '3d' ? 'Drag to orbit · Scroll to zoom · Right-drag to pan' : 'Choose a zone or use the accessible list.';
    el('stage').setAttribute('aria-busy', String(next === '3d'));
    scene?.dispose(); scene = null;
    if (next === '2d') { renderMap(); status(reason || '2D schematic · Same real reports, filters and selection as the 3D view.'); return; }

    el('stage').innerHTML = '<div class="venue-skeleton" role="status"><span></span><p>Loading the local 3D engine…</p></div>';
    status('Loading 3D view. Reports and zones remain available in the list.');
    try {
      const { createVenueScene } = await import('/vendor/scene.js');
      if (disposed || mode !== '3d' || sceneRequest !== sceneVersion) return;
      el('stage').replaceChildren();
      scene = createVenueScene(el('stage'), { zones:data.zones, environment:placeId === 'diu' ? 'campus' : 'station', reducedMotion:reduced.matches,
        onZone:id => chooseZone(id), onItem:key => chooseItem(key),
        onMatch:(id, source) => onMatch?.(id, source),
        onCluster:id => { expanded=id; chooseZone(id); scene?.setActivity(data.zones, expanded); },
        onContextLoss:() => { setView('2d','The graphics context was lost. The 2D view keeps your reports available. Choose 3D explorer to retry.'); }
      });
      scene.setActivity(data.zones, expanded); scene.setSeparated(separated, true); scene.setDusk(dusk); scene.setMatches(data.matches || []);
      if (selectedZone) scene.selectZone(selectedZone, false);
      if (selectedItem) scene.selectItem(selectedItem);
      el('stage').setAttribute('aria-busy','false');
      status('3D explorer · Real zone activity · Illustrative model, not a survey.');
    } catch (error) {
      if (!disposed && sceneRequest === sceneVersion) await setView('2d', '3D graphics are unavailable on this device. The complete 2D view is ready; choose 3D explorer to retry.');
    }
  }
  async function refresh() {
    const version = ++generation;
    status('Refreshing real zone activity…');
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
      sourceData = { ...activity, zones:definitions.zones.map(z => ({...z,...activity.zones.find(a=>a.id === z.id),items:activity.zones.find(a=>a.id===z.id)?.items || []})), unspecified:activity.unspecified || {id:null,name:'Unspecified area',items:[]}, matches:[...connections,...(activity.beacon_matches || [])] };
      applyFilters(); updateFilterOptions();
      lastError = '';
      if (selectedItem && !findItem(selectedItem)) selectedItem = null;
      renderList(); renderPanel();
      if (scene && mode === '3d') { scene.setActivity(data.zones,expanded); scene.setMatches(data.matches); status('3D explorer · Real zone activity refreshed.'); el('stage').setAttribute('aria-busy','false'); }
      else await setView(mode);
    } catch (error) {
      if (disposed || version !== generation) return;
      lastError = error.message;
      status('Venue activity could not load. Refresh to retry.');
      el('stage').setAttribute('aria-busy','false');
      if (!data) {
        el('stage').innerHTML = '<div class="venue-error"><h3>The venue is temporarily unavailable.</h3><p>Reports and recovery still work from the place page.</p><button type="button" data-venue-command="refresh">Retry loading</button><button type="button" data-venue-command="place">Return to place</button></div>';
        el('list').innerHTML = '<p class="muted">No zone data loaded. Retry to see the real records.</p>';
      }
    }
  }
  const onClick = event => {
    const command = event.target.closest('[data-venue-command]')?.dataset.venueCommand;
    const zone = event.target.closest('[data-venue-zone]')?.dataset.venueZone;
    const item = event.target.closest('[data-venue-item]')?.dataset.venueItem;
    const report = event.target.closest('[data-venue-report]')?.dataset.venueReport;
    const cluster = event.target.closest('[data-venue-cluster]')?.dataset.venueCluster;
    const matchId = event.target.closest('[data-venue-match]')?.dataset.venueMatch;
    const match = data?.matches.find(m => m.id === matchId);
    if (command === 'place') onPlace(placeId);
    else if (command === 'refresh') refresh();
    else if (command === 'new-report') onNewReport?.(placeId, event.target.closest('[data-venue-zone-id]')?.dataset.venueZoneId || selectedZone);
    else if (command === '3d' || command === '2d') setView(command);
    else if (command === 'dusk') { dusk=!dusk;event.target.closest('button').setAttribute('aria-pressed',String(dusk));event.target.closest('button').textContent=dusk?'Dusk':'Daylight';scene?.setDusk(dusk);announce(dusk?'Dusk lighting selected.':'Daylight selected.'); }
    else if (command === 'reset') { selectedZone=null; selectedItem=null; expanded=null; scene?.reset(); selection(); renderPanel(); if(mode==='2d')renderMap(); announce('Venue view reset.'); }
    else if (command === 'levels') { separated=!separated; event.target.closest('button').setAttribute('aria-pressed',String(separated)); scene?.setSeparated(separated); announce(separated?'Platform level separated.':'Platform level restored.'); if(mode==='2d') status('2D view shows levels separately at all times.'); }
    else if (match) onMatch?.(match.match_id || match.id, match.source || 'network');
    else if (zone) chooseZone(zone);
    else if (item) chooseItem(item);
    else if (report) onReport(report, event.target.closest('[data-venue-report]')?.dataset.source || 'network');
    else if (cluster) { expanded=cluster; chooseZone(cluster); if(mode==='2d') renderMap(); else scene?.setActivity(data.zones,expanded); }
  };
  const onKey = event => {
    if (['Enter',' '].includes(event.key) && event.target.matches('svg [role="button"]')) { event.preventDefault(); event.target.dispatchEvent(new MouseEvent('click',{bubbles:true})); }
  };
  const onChange = event => {
    if (event.target === el('venue')) { onVenue?.(event.target.value); return; }
    if (event.target === el('type')) type=event.target.value;
    if (event.target === el('range')) range=event.target.value;
    if (event.target === el('category')) category=event.target.value;
    if (event.target === el('zone')) zoneFilter=event.target.value;
    if (event.target === el('state')) statusFilter=event.target.value;
    if (event.target === el('from')) fromDate=event.target.value;
    if (event.target === el('to')) toDate=event.target.value;
    if (event.target === el('search')) return;
    applyFilters();renderList();renderPanel();
    if(selectedItem&&!findItem(selectedItem)){selectedItem=null;scene?.selectItem(null);}
    if (scene && mode === '3d') { scene.setActivity(data.zones,expanded);scene.setMatches(data.matches); }
    else if (mode === '2d') renderMap();
  };
  const onInput = event => {if(event.target===el('search')){search=event.target.value;applyFilters();renderList();renderPanel();if(mode==='2d')renderMap();else{scene?.setActivity(data.zones,expanded);scene?.setMatches(data.matches);}}};
  const onReduced = () => { if(reduced.matches) setView('2d','Reduced motion: the equivalent 2D view is selected. You can still choose 3D explorer.'); };
  container.addEventListener('click',onClick); container.addEventListener('keydown',onKey); container.addEventListener('change',onChange);container.addEventListener('input',onInput); reduced.addEventListener('change',onReduced);
  container.__venueExplorer = { selectZone:chooseZone, setView, refresh, getMetrics:()=>({mode, lastError, ...(scene?.getMetrics() || {draws:0,triangles:0}),records:groups().reduce((n,z)=>n+count(z),0)}) };
  mode = reduced.matches || weak ? '2d' : '3d';
  await refresh();
  if(reduced.matches) status('Reduced motion: the equivalent 2D view is selected. You can still choose 3D explorer.');
  else if(weak) status('A lighter 2D view is selected for this device. You can still choose 3D explorer.');
  return () => { disposed=true; generation++; scene?.dispose(); container.removeEventListener('click',onClick); container.removeEventListener('keydown',onKey); container.removeEventListener('change',onChange);container.removeEventListener('input',onInput); reduced.removeEventListener('change',onReduced); delete container.__venueExplorer; };
}
