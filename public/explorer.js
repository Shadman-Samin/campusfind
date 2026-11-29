const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon = (name, size = 20) => window.beaconIcon?.(name, size) || '';
const typeOf = item => ['lost', 'found'].includes(item.type) ? item.type : 'sighting';
const itemTitle = item => item.title || item.text || 'Community sighting';
const itemKey = item => `${typeOf(item)}:${item.id}`;
const count = zone => zone.items.length;

export async function mountExplorer(container, { placeId, api, onReport, onPlace }) {
  if (!document.querySelector('link[data-venue-styles]')) {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/explorer.css' });
    link.dataset.venueStyles = '';
    document.head.append(link);
  }
  let disposed = false, generation = 0, scene = null, sceneVersion = 0;
  let mode = '2d', selectedZone = null, selectedItem = null, expanded = null, separated = false;
  let type = '', range = '', data = null, lastError = '';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const weak = navigator.hardwareConcurrency <= 2 || navigator.deviceMemory && navigator.deviceMemory <= 2;
  const el = name => container.querySelector(`[data-venue="${name}"]`);
  container.innerHTML = `<section class="venue-explorer" aria-label="Farmgate venue explorer">
    <div class="venue-heading"><div><p class="eyebrow">THE PLACE BEHIND THE REPORT</p><h2>Inside Farmgate.</h2><p class="muted">Illustrative model, not a survey of a real station.</p></div><button type="button" data-venue-command="place">Back to place ${icon('chevron')}</button></div>
    <div class="venue-toolbar" aria-label="Explorer controls">
      <div class="venue-view-switch" role="group" aria-label="Venue view"><button type="button" data-venue-command="3d" aria-pressed="false">3D explorer</button><button type="button" data-venue-command="2d" aria-pressed="true">2D view</button></div>
      <label class="venue-filter">Report type<select data-venue="type"><option value="">All activity</option><option value="lost">Lost</option><option value="found">Found</option><option value="sighting">Sightings</option></select></label>
      <label class="venue-filter">Time range<select data-venue="range"><option value="">All time</option><option value="1">Last 24 hours</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select></label>
      <button type="button" data-venue-command="refresh" aria-label="Refresh real venue activity">Refresh</button>
    </div>
    <p class="venue-status" data-venue="status" role="status">Loading zones and real report activity…</p>
    <div class="venue-layout"><div class="venue-spatial-column">
      <div class="venue-stage" data-venue="stage" aria-busy="true"><div class="venue-skeleton" role="status"><span></span><p>Preparing the local venue model…</p></div></div>
      <div class="venue-scene-controls"><button type="button" data-venue-command="reset">Reset view</button><button type="button" data-venue-command="levels" aria-pressed="false">Separate levels</button><span class="small muted" data-venue="help">Choose a zone to see its activity.</span></div>
      <div class="venue-legend" aria-label="Report types"><span class="venue-type lost">${icon('lost',16)} Lost</span><span class="venue-type found">${icon('found',16)} Found</span><span class="venue-type sighting">${icon('sighting',16)} Sighting</span><span class="small muted">L0 Concourse · L1 Platforms</span></div>
      <section class="venue-report-panel" data-venue="panel" aria-label="Selected report"><h3>A place for every lead.</h3><p class="muted">Select a zone or a report. Only public details appear here; ownership is verified privately.</p></section>
    </div><aside class="venue-companion" aria-label="Accessible venue activity list"><div class="venue-list-heading"><p class="eyebrow">ZONE DIRECTORY</p><span data-venue="total" class="small muted"></span></div><div data-venue="list"></div></aside></div>
    <p class="venue-announcement" data-venue="announce" aria-live="polite" aria-atomic="true"></p>
  </section>`;

  function groups() { return data ? [...data.zones, data.unspecified].filter(Boolean) : []; }
  function findItem(key) { return groups().flatMap(z => z.items).find(i => itemKey(i) === key); }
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
    el('total').textContent = `${groups().reduce((n, z) => n + count(z), 0)} records`;
    el('list').innerHTML = groups().map(z => `<section class="venue-zone-group"><button type="button" class="venue-zone-heading" data-venue-zone="${escape(z.id || 'unspecified')}" aria-pressed="false"><span>${icon('pin',16)} ${escape(z.name)}</span><span class="venue-zone-count">${count(z)}</span></button><p class="venue-zone-meta">${z.id ? `L${z.level} · ${escape(z.type)}` : 'Records without a precise zone'}</p>${z.items.map(item => `<button type="button" class="venue-report-row ${typeOf(item)}" data-venue-item="${escape(itemKey(item))}" aria-pressed="false"><span class="venue-type">${icon(typeOf(item),16)} ${typeOf(item)}</span><strong>${escape(itemTitle(item))}</strong><span class="small muted">${escape(item.state || 'visible')}${item.demo || item.space && item.space !== 'live' ? ' · DEMO' : ''}</span></button>`).join('') || '<p class="venue-zone-empty">No activity in this filter.</p>'}</section>`).join('');
    selection();
  }
  function renderPanel() {
    const item = findItem(selectedItem);
    const zone = groups().find(z => (z.id || 'unspecified') === selectedZone);
    if (item) {
      const reportId = item.report_id || item.id;
      el('panel').innerHTML = `<div class="venue-panel-heading"><span class="venue-type ${typeOf(item)}">${icon(typeOf(item))} ${typeOf(item)}</span>${item.demo || item.space && item.space !== 'live' ? '<span class="pill demo">DEMO DATA</span>' : ''}</div><div class="venue-report-detail">${item.photo_url ? `<img src="${escape(item.photo_url)}" alt="${escape(itemTitle(item))}" width="160" height="120">` : ''}<div><h3>${escape(itemTitle(item))}</h3><p>${escape(item.description || item.text || '')}</p><p class="small muted">${escape(zone?.name || 'Unspecified area')} · ${escape(item.state || 'visible')}${item.occurred_at || item.created_at ? ` · ${escape(new Date(item.occurred_at || item.created_at).toLocaleString('en-GB', { timeZone:'Asia/Dhaka', dateStyle:'medium', timeStyle:'short' }))} Dhaka` : ''}</p><button type="button" data-venue-report="${escape(reportId)}">Open full report ${icon('chevron',16)}</button></div></div><p class="small muted">A marker is a public lead. People verify ownership.</p>`;
    } else if (zone) {
      el('panel').innerHTML = `<p class="eyebrow">${zone.id ? `LEVEL ${zone.level} · ${escape(zone.type)}` : 'UNSPECIFIED AREA'}</p><h3>${escape(zone.name)}</h3><p>${count(zone)} real ${count(zone) === 1 ? 'record' : 'records'} in the selected time and type filters.</p><p class="muted">${count(zone) ? 'Choose a report in the zone list or select its marker.' : 'No reports or sightings in this zone yet. Reporting and recovery remain available from the place page.'}</p>`;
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
    stage.innerHTML = `<svg class="venue-map" viewBox="-34 -29 68 67" role="group" aria-label="Two dimensional Farmgate station schematic with the same zones and reports"><title>Farmgate illustrative station zone map</title><path class="venue-map-connection" d="M-24,-10 L-24,0 L18,0 L24,10"/><text class="venue-map-level" x="-31" y="-22">L0 / CONCOURSE</text><text class="venue-map-level" x="-31" y="17">L1 / PLATFORMS</text>${source.map(z => {
      const offset = z.level === 1 ? 26 : 0;
      const x = z.x, y = z.z + offset;
      const items = z.items;
      return `<g class="venue-map-zone${selectedZone === z.id ? ' selected' : ''}" role="button" tabindex="0" data-venue-zone="${escape(z.id)}" aria-pressed="${selectedZone === z.id}" aria-label="${escape(z.name)}, level ${z.level}, ${count(z)} records"><rect x="${x-z.width/2}" y="${y-z.depth/2}" width="${z.width}" height="${z.depth}" rx=".5"/><text x="${x}" y="${y+0.7}">${escape(z.id==='concourse'?'Hall':z.id==='stairs-lifts'?'Stairs/lift':z.name)}</text></g>${items.length > 6 && expanded !== z.id ? `<g class="venue-map-cluster" role="button" tabindex="0" data-venue-cluster="${escape(z.id)}" aria-label="Expand ${items.length} reports in ${escape(z.name)}"><circle cx="${x+z.width/2-1}" cy="${y-z.depth/2}" r="2"/><text x="${x+z.width/2-1}" y="${y-z.depth/2+.7}">${items.length}</text></g>` : items.map((item, index) => {
        const mx=x+((index % 5)-Math.min(items.length-1,4)/2)*2.1, my=y-z.depth/2-1.6-Math.floor(index/5)*2.8;
        return `<g class="venue-map-marker ${typeOf(item)}${selectedItem === itemKey(item) ? ' selected' : ''}" role="button" tabindex="0" data-venue-item="${escape(itemKey(item))}" aria-label="${escape(typeOf(item)+': '+itemTitle(item))}" aria-pressed="${selectedItem === itemKey(item)}"><title>${escape(itemTitle(item))}</title><path d="M${mx},${my+1.7} l-1,-2 a1.2,1.2 0 1 1 2,0 Z"/><circle cx="${mx}" cy="${my-.7}" r=".35"/></g>`;
      }).join('')}`;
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
      scene = createVenueScene(el('stage'), { zones:data.zones, reducedMotion:reduced.matches,
        onZone:id => chooseZone(id), onItem:key => chooseItem(key),
        onCluster:id => { expanded=id; chooseZone(id); scene?.setActivity(data.zones, expanded); },
        onContextLoss:() => { setView('2d','The graphics context was lost. The 2D view keeps your reports available. Choose 3D explorer to retry.'); }
      });
      scene.setActivity(data.zones, expanded); scene.setSeparated(separated, true);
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
      let url = `/places/${encodeURIComponent(placeId)}/zone-activity`;
      const query = new URLSearchParams();
      if (type) query.set('type',type);
      if (range) {
        const base = data?.clock || (await api(url)).clock;
        query.set('since', String(base - Number(range)*86400000));
      }
      if (query.size) url += '?' + query;
      const activity = await api(url);
      if (disposed || version !== generation) return;
      data = { ...activity, zones:definitions.zones.map(z => ({...z,...activity.zones.find(a=>a.id === z.id),items:activity.zones.find(a=>a.id===z.id)?.items || []})), unspecified:activity.unspecified || {id:null,name:'Unspecified area',items:[]} };
      lastError = '';
      if (selectedItem && !findItem(selectedItem)) selectedItem = null;
      renderList(); renderPanel();
      if (scene && mode === '3d') { scene.setActivity(data.zones,expanded); status('3D explorer · Real zone activity refreshed.'); el('stage').setAttribute('aria-busy','false'); }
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
    if (command === 'place') onPlace(placeId);
    else if (command === 'refresh') refresh();
    else if (command === '3d' || command === '2d') setView(command);
    else if (command === 'reset') { selectedZone=null; selectedItem=null; expanded=null; scene?.reset(); selection(); renderPanel(); if(mode==='2d')renderMap(); announce('Venue view reset.'); }
    else if (command === 'levels') { separated=!separated; event.target.closest('button').setAttribute('aria-pressed',String(separated)); scene?.setSeparated(separated); announce(separated?'Platform level separated.':'Platform level restored.'); if(mode==='2d') status('2D view shows levels separately at all times.'); }
    else if (zone) chooseZone(zone);
    else if (item) chooseItem(item);
    else if (report) onReport(report);
    else if (cluster) { expanded=cluster; chooseZone(cluster); if(mode==='2d') renderMap(); else scene?.setActivity(data.zones,expanded); }
  };
  const onKey = event => {
    if (['Enter',' '].includes(event.key) && event.target.matches('svg [role="button"]')) { event.preventDefault(); event.target.dispatchEvent(new MouseEvent('click',{bubbles:true})); }
  };
  const onChange = event => { if(event.target === el('type')) {type=event.target.value;refresh();} if(event.target===el('range')) {range=event.target.value;refresh();} };
  const onReduced = () => { if(reduced.matches) setView('2d','Reduced motion: the equivalent 2D view is selected. You can still choose 3D explorer.'); };
  container.addEventListener('click',onClick); container.addEventListener('keydown',onKey); container.addEventListener('change',onChange); reduced.addEventListener('change',onReduced);
  container.__venueExplorer = { selectZone:chooseZone, setView, refresh, getMetrics:()=>({mode, lastError, ...(scene?.getMetrics() || {draws:0,triangles:0}),records:groups().reduce((n,z)=>n+count(z),0)}) };
  mode = reduced.matches || weak ? '2d' : '3d';
  await refresh();
  if(reduced.matches) status('Reduced motion: the equivalent 2D view is selected. You can still choose 3D explorer.');
  else if(weak) status('A lighter 2D view is selected for this device. You can still choose 3D explorer.');
  return () => { disposed=true; generation++; scene?.dispose(); container.removeEventListener('click',onClick); container.removeEventListener('keydown',onKey); container.removeEventListener('change',onChange); reduced.removeEventListener('change',onReduced); delete container.__venueExplorer; };
}
