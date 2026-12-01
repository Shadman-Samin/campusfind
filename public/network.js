'use strict';
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x]));
const path = id => encodeURIComponent(id);
const state = { view: 'home', session: null, places: [], reports: [], scenario: 'hero', persona: 'owner', cursor: 0, steps: [], events: [], place: null, reportZoneId: null, busy: false };
async function api(url, body) {
    const r = await fetch('/api/network' + url, { credentials: 'same-origin', ...(body !== undefined ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) });
    const data = await r.json();
    if (!r.ok)
        throw Error(data.error || 'The request could not be completed.');
    return data;
}
let timer;
function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(timer); timer = setTimeout(() => $('toast').hidden = true, 5000); }
function button(label, action, id = '', primary = false) { return `<button data-action="${action}" data-id="${esc(id)}"${primary ? ' class="primary"' : ''}>${esc(label)}</button>`; }
function placeName(id) { return state.places.find(p => p.id === id)?.name || id; }
function empty(title, copy) { return `<div class="empty">${window.beaconIcon?.('pin',24)||''}<h3>${esc(title)}</h3><p>${esc(copy)}</p></div>`; }
function heading(kicker, title, copy) { return `<p class="eyebrow">${esc(kicker)}</p><h2>${esc(title)}</h2><p class="muted">${esc(copy)}</p>`; }
const icon = (name, size=20) => window.beaconIcon?.(name, size) || '';
const typeLabel = type => `<span class="pill ${esc(type)}" data-type="${esc(type)}">${icon(type,16)} ${esc(type === 'sighting' ? 'Sighting' : type === 'found' ? 'Found' : 'Lost')}</span>`;
const when = time => new Date(time).toLocaleString('en-GB',{timeZone:'Asia/Dhaka',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
function photo(r, eager=false) { return r.photo_url ? `<img class="report-thumb" src="${esc(r.photo_url)}" alt="${esc(r.title)}" width="640" height="480" loading="${eager?'eager':'lazy'}">` : `<div class="placeholder">${icon('bag',24)}<span>No public photo</span></div>`; }
function reportCard(r) { return `<article class="report-tile type-${esc(r.type)}"><button class="tile-image" data-action="report" data-id="${esc(r.id)}" aria-label="Open ${esc(r.title)}">${photo(r)}</button><div class="tile-body"><div class="section-head">${typeLabel(r.type)}<span class="small muted">${esc(r.state)}</span></div><h3><button class="text-button" data-action="report" data-id="${esc(r.id)}">${esc(r.title)}</button></h3><p>${icon('pin',16)} ${esc(placeName(r.place_id))}</p><time class="small muted">${when(r.occurred_at)} · Dhaka</time><div class="tile-actions">${r.type==='found' && r.state==='open'?button('Start an ownership claim','claim',r.id):''}${r.type==='lost' && r.state==='open'?button('Add a sighting','sighting',r.id):''}</div></div></article>`; }
function placeCard(p) { return `<article class="place-row"><span class="place-symbol">${icon(p.category==='Metro'?'route':'pin',24)}</span><div><span class="eyebrow">${esc(p.category)} / ${esc(p.area)}</span><h3>${esc(p.name)}</h3><p class="small muted">${esc(p.partnership)}</p></div><div class="place-meta"><span class="pill">${esc(p.mode)}</span><span class="data">${p.counts.lost} lost · ${p.counts.found} found · ${p.counts.sightings} sightings</span></div>${button('Explore place','place',p.id)}</article>`; }
function signalMap(compact=false) {
 const nodes=state.places.map(p=>{const count=p.counts.lost+p.counts.found+p.counts.sightings;const recent=state.reports.some(r=>r.place_id===p.id && r.created_at>=(state.session.clock || Date.now())-86400000);return `<g role="button" tabindex="0" data-action="map-place" data-id="${p.id}" aria-label="${esc(p.name)}, ${count} reports"><title>${esc(p.name)}: ${count} reports</title>${recent?`<circle class="ping-ring" cx="${p.x}" cy="${p.y}" r="${8+Math.min(count,8)}"/>`:''}${p.category==='Metro'?`<circle cx="${p.x}" cy="${p.y}" r="${6+Math.min(count,8)}"/>`:`<rect x="${p.x-6}" y="${p.y-6}" width="12" height="12" rx="2"/>`}<text x="${p.x+16}" y="${p.y+4}">${esc(p.id==='diu'?'DIU':p.id==='diu-library'?'Library':p.id==='hospital'?'Dhaka Medical':p.name.replace(' Metro Station',''))}</text></g>`}).join('');
 return `<svg class="map ${compact?'signal-map':''}" role="group" aria-label="Dhaka place network, schematic, not to scale" viewBox="0 0 360 360"><path class="river" d="M300 0 Q190 80 295 160 T310 360"/><path class="metro-line" d="M110 70V130L130 170V235"/><text x="135" y="145" class="caption">MRT 6 · STOPS OMITTED</text>${nodes}<text class="caption" x="16" y="340">DHAKA / SCHEMATIC, NOT TO SCALE</text></svg>`;
}
function setupNetworkMap(){
 const svg=document.querySelector('#network-map svg');if(!svg)return;
 let box={x:0,y:0,size:360},start=null,moved=false;const pointers=new Map();
 svg.setAttribute('tabindex','0');svg.setAttribute('aria-label','Dhaka network. Drag to pan, pinch or scroll to zoom. Arrow keys pan, plus and minus zoom, Home resets. Place nodes are keyboard selectable.');svg.style.touchAction='none';
 const paint=()=>svg.setAttribute('viewBox',`${box.x} ${box.y} ${box.size} ${box.size}`);
 const zoom=(factor)=>{const size=Math.max(120,Math.min(500,box.size*factor));box.x+=(box.size-size)/2;box.y+=(box.size-size)/2;box.size=size;paint();};
 const reset=()=>{box={x:0,y:0,size:360};paint();};svg.__networkMap={zoom,reset};
 const gesture=()=>{const pts=[...pointers.values()],a=pts[0],b=pts[1];return{x:b?(a.x+b.x)/2:a.x,y:b?(a.y+b.y)/2:a.y,d:b?Math.hypot(a.x-b.x,a.y-b.y):0};};
 svg.addEventListener('pointerdown',e=>{pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});start={...gesture(),box:{...box}};moved=false;});
 svg.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId)||!start)return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});const g=gesture(),rect=svg.getBoundingClientRect();if(Math.hypot(g.x-start.x,g.y-start.y)>4||g.d&&Math.abs(g.d-start.d)>4)moved=true;if(!moved)return;svg.setPointerCapture(e.pointerId);const size=Math.max(120,Math.min(500,start.box.size*(g.d&&start.d?start.d/g.d:1)));box={x:start.box.x-(g.x-start.x)*size/rect.width+(start.box.size-size)/2,y:start.box.y-(g.y-start.y)*size/rect.height+(start.box.size-size)/2,size};paint();});
 const end=e=>{pointers.delete(e.pointerId);start=pointers.size?{...gesture(),box:{...box}}:null;};svg.addEventListener('pointerup',end);svg.addEventListener('pointercancel',end);
 svg.addEventListener('click',e=>{if(moved){e.preventDefault();e.stopImmediatePropagation();moved=false;}},true);
 svg.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY>0?1.12:.89);},{passive:false});
 svg.addEventListener('keydown',e=>{if(e.target!==svg)return;if(['+','=','-','Home','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();if(e.key==='Home')reset();else if(['+','=','-'].includes(e.key))zoom(e.key==='-'?1.15:.85);else{box.x+=e.key==='ArrowLeft'?-20:e.key==='ArrowRight'?20:0;box.y+=e.key==='ArrowUp'?-20:e.key==='ArrowDown'?20:0;paint();}}});
}
let disposeExplorer;
let reportStep=0;
function reportPreview() {
 const f=$('report-form'); if(!f)return;
 const data=Object.fromEntries(new FormData(f));
 const preview=$('report-preview');
 preview.innerHTML=`<span class="eyebrow">PUBLIC CARD PREVIEW</span><div id="preview-image" class="placeholder">${icon('bag',24)}<span>Your photo appears here</span></div>${typeLabel(data.type)}<h3>${esc(data.title||'Your item title')}</h3><p>${esc(data.description||'Only public details appear on this card.')}</p><p class="small muted">${esc(placeName(data.place_id))}</p><p class="privacy-note">${icon('shield',16)} Private proof never appears here.</p>`;
 const file=f.elements.photo.files[0];
 if(file){const u=URL.createObjectURL(file);const im=new Image();im.alt='Selected public photo preview';im.className='report-thumb';im.width=640;im.height=480;im.onload=()=>URL.revokeObjectURL(u);im.src=u;$('preview-image').replaceWith(im);}
 // Save public fields only. Answers and image data never enter browser storage.
 delete data.answer;delete data.photo;data._step=reportStep;
 sessionStorage.setItem('beacon-report-draft',JSON.stringify(data));
}
function setReportStep(next, validate=true) {
 const f=$('report-form');if(!f)return;
 if(validate && next>reportStep){const invalid=[...f.querySelectorAll(`[data-step="${reportStep}"] input,[data-step="${reportStep}"] textarea,[data-step="${reportStep}"] select`)].find(el=>!el.checkValidity());if(invalid){invalid.reportValidity();return;}}
 reportStep=Math.max(0,Math.min(3,next));
 f.querySelectorAll('[data-step]').forEach(el=>el.hidden=Number(el.dataset.step)!==reportStep);
 document.querySelectorAll('[data-report-step]').forEach(el=>{el.classList.toggle('active',Number(el.dataset.reportStep)===reportStep);el.setAttribute('aria-current',Number(el.dataset.reportStep)===reportStep?'step':'false');});
 $('report-prev').hidden=reportStep===0;$('report-next').hidden=reportStep===3;$('report-publish').hidden=reportStep!==3;
 $('report-step-status').textContent=`Step ${reportStep+1} of 4`;
 reportPreview();
}
async function reportForm(screen) {
 let draft={};try{draft=JSON.parse(sessionStorage.getItem('beacon-report-draft')||'{}');}catch{}
 state.place=state.places.some(p=>p.id===state.place)?state.place:state.places.some(p=>p.id===draft.place_id)?draft.place_id:state.places[0].id;
 const zones=(await api(`/places/${path(state.place)}/zones`)).zones;
 screen.innerHTML=heading('MAKE A CONNECTION','Every detail brings it closer.','Four short steps. Public information helps discovery. Private proof helps people verify ownership.')+`<ol class="stepper">${['What','Where & when','Photos','Private details'].map((v,i)=>`<li><button type="button" data-report-step="${i}"><span>${i+1}</span>${v}</button></li>`).join('')}</ol><div class="report-layout"><form id="report-form" class="card" novalidate><p id="report-step-status" class="eyebrow" role="status"></p><fieldset data-step="0"><legend>What are we looking for?</legend><div class="form-grid"><div><label for="report-type">Report type</label><select id="report-type" name="type"><option value="lost">I lost something</option><option value="found">I found something</option></select></div><div><label for="report-category">Category</label><select id="report-category" name="category">${['Bag','Electronics','Wallet','Keys','ID Card','Other'].map(c=>`<option>${c}</option>`).join('')}</select></div><div class="wide"><label for="report-title">Public title</label><input id="report-title" name="title" required minlength="3" maxlength="100" placeholder="e.g. Grey canvas backpack"></div><div class="wide"><label for="report-desc">Public description</label><textarea id="report-desc" name="description" required minlength="5" maxlength="1200" placeholder="Describe details safe to share publicly"></textarea></div>${['color','brand','model','size'].map(k=>`<div><label for="report-${k}">Public ${k} (optional)</label><input id="report-${k}" name="${k}" maxlength="30"></div>`).join('')}</div></fieldset><fieldset data-step="1" hidden><legend>Where and when?</legend><label for="report-place">Place</label><select id="report-place" name="place_id">${state.places.map(p=>`<option value="${p.id}"${p.id===state.place?' selected':''}>${esc(p.name)}</option>`).join('')}</select><label for="report-zone">Area within the place (optional)</label><select id="report-zone" name="zone_id"><option value="">Unspecified area</option>${zones.map(z=>`<option value="${z.id}">${esc(z.name)}</option>`).join('')}</select><p class="small muted">Choose a campus area if known. You can leave the location unspecified; the map never asks for an exact point.</p><label for="report-time">Occurrence date and approximate time (Dhaka)</label><input id="report-time" name="occurred_at" type="datetime-local" required></fieldset><fieldset data-step="2" hidden><legend>A picture helps people recognize it.</legend><label for="report-photo">Public photo (optional, JPEG/PNG/WebP, up to 5 MB)</label><input id="report-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp"><p class="small muted">Metadata is removed. Wallet and ID photos are blurred. Check for private details; automatic OCR redaction is unavailable.</p><p id="photo-feedback" role="status"></p><button type="button" data-action="remove-photo">Remove photo</button></fieldset><fieldset data-step="3" hidden><legend>Private details</legend><p class="privacy-note">${icon('shield',24)} Never shown publicly</p><label for="report-answer">A distinctive identifying detail</label><input id="report-answer" name="answer" type="password" required minlength="3" maxlength="200" autocomplete="off"><p class="small muted">For a found item, choose something only its owner would know. Stored as a hash. Never used to rank matches. This answer is not saved in your draft.</p></fieldset><div class="toolbar"><button type="button" id="report-prev" data-action="report-prev">Back</button><button type="button" id="report-next" data-action="report-next" class="primary">Continue ${icon('arrow',16)}</button><button id="report-publish" class="primary" hidden>Publish report</button></div></form><aside class="report-preview card" id="report-preview"></aside></div>`;
 for(const el of $('report-form').elements)if(el.name&&el.name!=='photo'&&el.name!=='answer'&&typeof draft[el.name]==='string')el.value=draft[el.name];
 if(state.reportType)$('report-type').value=state.reportType;
 if(state.place)$('report-place').value=state.place;
 if(state.reportZoneId && zones.some(z=>z.id===state.reportZoneId))$('report-zone').value=state.reportZoneId;
 state.reportZoneId=null;
 reportStep=Number.isInteger(draft._step)?Math.max(0,Math.min(3,draft._step)):0;setReportStep(reportStep,false);
}
async function reportDetail(screen,id) {
 const r=state.reports.find(r=>r.id===id);if(!r)throw Error('Report not found in this session.');
 const events=state.events.filter(e=>e.entity_type==='report'&&e.entity_id===id);
 screen.innerHTML=`<div class="toolbar">${button('Back to reports','nav','reports')}${button('View place','place',r.place_id)}</div><div class="detail-layout"><div class="detail-gallery"><button class="image-inspect" data-action="inspect-image" aria-label="Zoom item photo">${photo(r,true)}</button><p class="small muted">Select image to inspect · Escape to close</p></div><aside class="detail-facts">${typeLabel(r.type)}<span class="pill">${esc(r.state)}</span><h1>${esc(r.title)}</h1><p>${esc(r.description)}</p><dl>${[['Category',r.category],['Color',r.color||'Unknown'],['Brand',r.brand||'Unknown'],['Model',r.model||'Unknown'],['Place',placeName(r.place_id)],['Area',r.zone_id?.replaceAll('-',' ')||'Unspecified area'],['When',when(r.occurred_at)+' Dhaka']].map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><div class="mini-place">${icon('pin',24)} ${esc(placeName(r.place_id))}</div><div class="toolbar">${r.type==='found'&&r.state==='open'?button('Start an ownership claim','claim',r.id,true):r.type==='lost'&&r.state==='open'?button('Add a sighting','sighting',r.id,true):''}${button('Possible matches','nav','matches')}${r.place_id==='metro-farmgate'?button('Explore venue','explorer',r.place_id):''}</div><p class="privacy-note">${icon('shield',16)} Public details only. People verify ownership.</p></aside></div><section><div class="section-head"><h2>Item event timeline</h2></div>${events.length?`<ol class="event-list">${events.map(e=>`<li><time>${when(e.created_at)}</time><strong>${esc(e.from_state||'created')} → ${esc(e.to_state)}</strong></li>`).join('')}</ol>`:empty('Report published',`Created ${when(r.created_at)}. Detailed events are available to authorized recovery participants.`)}</section>`;
}
function filterReports() {
 const f=$('report-search');if(!f)return;const q=Object.fromEntries(new FormData(f));
 let rows=state.reports.filter(r=>(!q.q||`${r.title} ${r.description}`.toLowerCase().includes(q.q.toLowerCase()))&&(!q.type||r.type===q.type)&&(!q.category||r.category===q.category)&&(!q.color||r.color.toLowerCase().includes(q.color.toLowerCase()))&&(!q.place||r.place_id===q.place)&&(!q.date||r.occurred_at>=Date.parse(q.date)));
 rows.sort((a,b)=>q.sort==='oldest'?a.created_at-b.created_at:b.created_at-a.created_at);
 const grid=$('report-results');const previous=new Map([...grid.children].map(el=>[el.dataset.id,el.getBoundingClientRect()]));
 grid.innerHTML=rows.map(reportCard).join('')||empty('No reports match these filters.','Try another place, date or public description.');
 [...grid.children].slice(0,30).forEach((el,i)=>{el.dataset.id=rows[i]?.id;const old=previous.get(el.dataset.id),now=el.getBoundingClientRect();el.animate(matchMedia('(prefers-reduced-motion: reduce)').matches?[{opacity:.5},{opacity:1}]:[{opacity:.4,transform:`translate(${old?old.x-now.x:0}px,${old?old.y-now.y:8}px)`},{opacity:1,transform:'none'}],{duration:matchMedia('(prefers-reduced-motion: reduce)').matches?120:320});});
 $('report-count').textContent=`${rows.length} ${rows.length===1?'report':'reports'}`;
}
function omniboxSuggestions() {
 const input=$('omni-input'),panel=$('omni-results');if(!input||!panel)return;
 const q=input.value.trim().toLowerCase();const places=state.places.filter(p=>`${p.name} ${p.area}`.toLowerCase().includes(q)).slice(0,4),reports=state.reports.filter(r=>`${r.title} ${r.description}`.toLowerCase().includes(q)).slice(0,4);
 panel.hidden=!q;input.setAttribute('aria-expanded',String(!!q));
 panel.innerHTML=`<p class="eyebrow">Places</p>${places.map(p=>`<button type="button" role="option" aria-selected="false" data-action="place" data-id="${p.id}">${icon('pin',16)} ${esc(p.name)}</button>`).join('')||'<p>No places found</p>'}<p class="eyebrow">Items</p>${reports.map(r=>`<button type="button" role="option" aria-selected="false" data-action="report" data-id="${r.id}">${icon(r.type,16)} ${esc(r.title)}</button>`).join('')||'<p>No matching reports</p>'}`;
}
async function refresh() {
    const [p, r] = await Promise.all([api('/places'), api('/reports')]);
    state.places = p.places;
    state.reports = r.reports;
    if (state.session?.actor) {
        const n = await api('/notifications');
        const count = n.notifications.filter(n => !n.read).length;
        $('unread').textContent = count || '';
    }
    else
        $('unread').textContent = '';
}
async function loadSession() {
    state.session = await api('/session');
    $('mode').textContent = state.session.actor ? `${state.session.actor.name} · ${state.session.actor.role}` : 'Local recovery network';
    $('presenter').hidden = !state.session.demoEnabled;
    $('demo-marker').hidden = false;
    $('demo-marker').textContent = state.session.demoEnabled ? 'DEMO DATA' : 'LOCAL RECOVERY NETWORK';
    $('demo-marker').classList.toggle('demo', state.session.demoEnabled);
    if (state.session.demoEnabled) {
        $('scenario').innerHTML = state.session.scenarios.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
        $('persona').innerHTML = state.session.personas.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
    }
}
async function persona(p) { await api('/demo/session', { scenario: state.scenario, persona: p }); state.persona = p; $('persona').value = p; state.session = await api('/session'); $('mode').textContent = `${state.session.actor.name} · ${state.session.actor.role}`; }
async function script() { const s = await api('/demo/script'); state.cursor = s.cursor; state.steps = s.steps; $('step-position').textContent = `${state.cursor} / ${state.steps.length}`; $('beat').textContent = state.steps[state.cursor - 1]?.label || 'Ready when you are.'; document.querySelector('[data-action=next]').disabled = state.cursor === state.steps.length; document.querySelector('[data-action=back]').disabled = state.cursor === 0; }
function renderTimeline() { $('timeline').innerHTML = state.events.length ? state.events.map(e => `<li><strong>${esc(e.entity_type.replaceAll('_', ' '))} → ${esc(e.to_state.replaceAll('_', ' '))}</strong><time>${esc(new Date(e.created_at).toISOString().slice(11, 19))} · event ${e.seq}</time></li>`).join('') : '<li>Waiting for an application event.</li>'; }
async function timeline() {
    if (!state.session.demoEnabled)
        return;
    const original = state.persona;
    await persona('presenter');
    state.events = (await api('/events')).events;
    await persona(original);
    renderTimeline();
}
async function play(count) { await persona('presenter'); await api('/demo/play', { count }); state.events = (await api('/events')).events; renderTimeline(); await script(); const beat = state.steps[count - 1]; await persona(beat?.persona || 'owner'); await refresh(); await show(beat?.screen || 'home'); }
async function show(view, extra) {
 disposeExplorer?.();disposeExplorer=null;
 state.view=view;document.body.dataset.view=view;
 document.querySelectorAll('[data-nav]').forEach(b=>b.classList.toggle('active',b.dataset.nav===view));
 if(extra!==undefined)state.place=extra;
 const screen=$('screen');screen.dataset.view=view;
 screen.innerHTML='<div class="skeleton" role="status" aria-label="Loading view"><div></div><div></div><div></div><span>Loading your recovery network…</span></div>';
 if(view==='home') {
 screen.innerHTML=`<section class="hero"><div class="hero-copy"><p class="eyebrow">BEACON / DHAKA RECOVERY NETWORK</p><h1>Where did you<br>lose something?</h1><p>Start with a place. Follow a possible lead.<br>Get it back, with people you can trust.</p><form id="search" class="hero-search"><label class="sr-only" for="omni-input">Search places and items</label><div class="omnibox">${icon('search',24)}<input id="omni-input" name="q" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="omni-results" placeholder="A place, a backpack, a small detail…" autocomplete="off"><kbd>/</kbd><div id="omni-results" class="suggestions" role="listbox" aria-label="Places and items" hidden></div></div><button class="sr-only">Search</button></form><div class="toolbar">${button('Report lost','report-lost','',true)}${button('Report found','report-found')}${button('Browse places','nav','places')}</div><p class="small muted">তথ্য খুঁজুন, নিরাপদে ফিরিয়ে দিন।</p></div><div class="hero-map"><div class="section-head"><span class="eyebrow">SIGNALS ACROSS THE CITY</span><span class="pill">${state.reports.filter(r=>r.state==='open').length} open reports</span></div>${signalMap(true)}<p class="small muted">Real reports. Community-listed places.</p></div></section><section><div class="section-head"><div><p class="eyebrow">SOMEWHERE FAMILIAR</p><h2>Recently reported near popular places</h2></div>${button('View all reports','nav','reports')}</div><div class="report-strip">${state.reports.slice(0,6).map(reportCard).join('')||empty('A quiet network. A fresh start.','Report an item or use the demo controls to begin a real recovery journey.')}</div></section><section><div class="section-head"><h2>A lead becomes a recovery.</h2></div><ol class="recovery-steps">${[['01','Report · open','Share public details at a real place.'],['02','Candidate · suggested','Compare evidence from the matching engine.'],['03','Claim · approved','Private proof and a human decision.'],['04','Handover · completed','The return is recorded. Both reports close.']].map(([n,t,c])=>`<li><span class="eyebrow">${n}</span><h3>${t}</h3><p>${c}</p></li>`).join('')}</ol></section><section><div class="section-head"><h2>Community activity</h2></div><div class="place-list">${state.reports.slice(0,3).map(r=>`<div class="activity-row">${typeLabel(r.type)}<strong>${esc(r.title)}</strong><span class="muted">${esc(placeName(r.place_id))}</span><time>${when(r.created_at)}</time>${button('Open report','report',r.id)}</div>`).join('')||empty('No activity yet.','Every update here comes from a real application record.')}</div></section>`;
 }
 if(view==='places')screen.innerHTML=heading('THE NETWORK','A city of possible connections.','Schematic, not to scale. Community listings do not imply a partnership.')+`<form class="toolbar" id="place-search"><input name="q" aria-label="Search places" placeholder="Station, campus or area"><select name="category" aria-label="Place category"><option value="">All places</option>${['Metro','Campus','Mall','Hospital'].map(c=>`<option>${c}</option>`).join('')}</select><select name="itemCategory" aria-label="Item category"><option value="">All items</option>${['Bag','Electronics','Wallet','Keys'].map(c=>`<option>${c}</option>`).join('')}</select><button>Filter</button></form><div class="toolbar">${button('Network view','network-view')}${button('List view','list-view')}<button data-action="map-zoom-in" aria-label="Zoom map in">${icon('zoom',20)}</button>${button('Reset map','map-reset')}</div><div id="network-map" class="map-layout"><div class="map-viewport">${signalMap()}</div><aside id="map-selection" class="card"><p class="eyebrow">A PLACE IS A STARTING POINT</p><h3>Find your way back.</h3><p>Select a node to see its real activity, operating mode and recent reports.</p><p class="small muted">MRT Line 6 excerpt. Intermediate stops omitted. Station order verified with DMTCL.</p></aside></div><div class="section-head"><h2>Choose a place</h2></div><div class="place-list" id="place-results">${state.places.map(placeCard).join('')}</div>`;
 if(view==='place') {
 const p=state.places.find(p=>p.id===state.place);if(!p)throw Error('Place not found.');
 const reports=state.reports.filter(r=>r.place_id===p.id),sightings=(await api('/sightings')).sightings.filter(r=>r.place_id===p.id);
 screen.innerHTML=heading(`${p.category} / ${p.area}`,p.name,p.partnership)+`<div class="toolbar"><span class="pill">${p.mode}</span>${p.has_zones?button('Explore in 3D','explorer',p.id,true):button('Report an item','new-report',p.id,true)}${button('Back to places','nav','places')}</div><div class="place-layout"><section><div class="tabs" role="tablist" aria-label="Place feeds">${['lost','found','sighting','matches'].map((t,i)=>`<button role="tab" aria-selected="${i===0}" data-place-tab="${t}">${t==='sighting'?'Sightings':t==='matches'?'Matches':t==='lost'?'Lost':'Found'}</button>`).join('')}</div><div id="place-feed" class="mosaic">${reports.filter(r=>r.type==='lost').map(reportCard).join('')||empty('No lost reports here.','Check found items or report a loss at this place.')}</div></section><aside class="card place-info"><p class="eyebrow">PLACE INFORMATION</p><h3>${esc(p.mode)} recovery</h3><p>${esc(p.policy)}</p><p class="small muted">Policy source: CampusFind community guidance. This is not an official venue policy.</p><div class="stats"><span><strong>${p.counts.lost}</strong>Lost</span><span><strong>${p.counts.found}</strong>Found</span><span><strong>${p.counts.sightings}</strong>Sightings</span></div>${button('Follow place','follow',p.id)}${button('Report an item','new-report',p.id)}</aside></div>`;
 state.placeSightings=sightings;
 }
 if(view==='reports') {
 screen.innerHTML=heading('LOST & FOUND','The details make a difference.','A public lead, a familiar place, a way home.')+`<div class="section-head"><span id="report-count" class="data"></span><button class="mobile-filter-toggle" data-action="filters">Filters & sort</button>${button('Report an item','new-report','',true)}</div><div class="feed-layout"><form id="report-search" class="filter-rail"><label for="feed-query">Search public details</label><input id="feed-query" name="q" placeholder="Backpack, keys, wallet…"><label for="feed-type">Report type</label><select id="feed-type" name="type"><option value="">Lost & found</option><option value="lost">Lost</option><option value="found">Found</option></select><label for="feed-category">Category</label><select id="feed-category" name="category"><option value="">All categories</option>${['Bag','Electronics','Wallet','Keys','Other'].map(c=>`<option>${c}</option>`).join('')}</select><label for="feed-color">Color</label><input id="feed-color" name="color" placeholder="Any color"><label for="feed-place">Place</label><select id="feed-place" name="place"><option value="">All places</option>${state.places.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select><label for="feed-date">Since date</label><input id="feed-date" name="date" type="date"><label for="feed-sort">Sort</label><select id="feed-sort" name="sort"><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select><button>Apply filters</button></form><div class="mosaic" id="report-results"></div></div>`;filterReports();
 }
 if(view==='report-detail')await reportDetail(screen,state.place);
 if(view==='report-form')await reportForm(screen);
 if(view==='matches')await matchesView(screen);
 if(view==='claim-form') {
 const found=state.reports.find(r=>r.id===state.place),lost=state.reports.filter(r=>r.type==='lost'&&r.actor===state.session.actor?.id&&r.state==='open');if(!found)throw Error('Found report not available.');
 screen.innerHTML=heading('OWNERSHIP CLAIM','Tell us which report is yours.','Each claimant has a separate record. A possible match does not approve ownership.')+`<form id="claim-form" class="card" data-found="${esc(found.id)}"><h3>${esc(found.title)}</h3><label for="claim-lost">Your open lost report</label><select id="claim-lost" name="lost_id" required>${lost.map(r=>`<option value="${r.id}">${esc(r.title)}</option>`).join('')}</select><p class="small muted">Private verification follows filing. Three attempts maximum, with increasing cooldowns.</p><button class="primary"${lost.length?'':' disabled'}>File claim</button>${!lost.length?button('Create your lost report','new-report'):''}</form>`;
 }
 if(view==='sighting-form')screen.innerHTML=heading('COMMUNITY LEAD','Seen something similar?','A sighting is a lead. It never marks an item found or returned.')+`<form id="sighting-form" class="card" data-report="${esc(state.place)}"><label for="sighting-place">Place</label><select id="sighting-place" name="place_id">${state.places.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select><label for="sighting-zone">Area (optional)</label><select id="sighting-zone" name="zone_id"><option value="">Unspecified area</option></select><label for="sighting-text">Public sighting description</label><textarea id="sighting-text" name="text" required maxlength="1000"></textarea><button class="primary">Submit sighting</button></form>`;
 if(view==='sighting-form'){
 const report=state.reports.find(r=>r.id===state.place);if(report)$('sighting-place').value=report.place_id;
 const zones=(await api(`/places/${path($('sighting-place').value)}/zones`)).zones;$('sighting-zone').innerHTML='<option value="">Unspecified area</option>'+zones.map(z=>`<option value="${z.id}">${esc(z.name)}</option>`).join('');
 }
 if(view==='activity')await activity(screen);
 if(view==='inbox')await inboxView(screen);
 if(view==='explorer') {
 screen.innerHTML='<div id="venue-root"></div>';
 const {mountExplorer}=await import('/explorer.js');
 disposeExplorer=await mountExplorer($('venue-root'),{placeId:state.place,venues:state.places.filter(p=>p.has_zones).map(p=>({id:p.id,name:p.name,scene:p.scene})),api,onReport:(id,source)=>source==='beacon'?location.assign(`/?report=${encodeURIComponent(id)}`):task(()=>show('report-detail',id)),onPlace:id=>task(()=>show('place',id)),onVenue:id=>task(()=>show('explorer',id)),onNewReport:(placeId,zoneId)=>task(()=>{state.reportZoneId=zoneId;return show('report-form',placeId);}),onMatch:(id,source)=>source==='beacon'?location.assign(`/?match=${encodeURIComponent(id)}`):task(async()=>{const rows=(await api('/matches')).matches.filter(m=>!['dismissed','rejected'].includes(m.state));const index=rows.findIndex(m=>m.id===id);if(index<0){toast('This candidate is no longer available.');return;}state.matchIndex=index;await show('matches');})});
 }
 if(view==='architecture') {
 const a=await api('/architecture');screen.innerHTML=heading('UNDER THE HOOD','Real software. Visible boundaries.','Select a component to inspect its implementation and data flow.')+`<div class="architecture-flow">${a.components.map(c=>`<details class="card"><summary><span class="pill">${esc(c.status)}</span><h3>${esc(c.name)}</h3></summary><p>${esc(c.tech)}</p><p>${esc(c.flow)}</p><p class="small data">${c.files.map(esc).join('<br>')}</p></details>`).join('')}<details class="card"><summary><span class="pill">Implemented</span><h3>Local venue explorer</h3></summary><p>Lazy Three.js, real zone activity, accessible SVG and list fallback.</p><p class="data">public/explorer.js · src/network/zones.ts</p></details></div>`;
 }
 if(view==='simulation'){
 const a=state.session.actor?await api('/activity'):{reports:[],claims:[]};
 screen.innerHTML=heading('LIVE RECOVERY SIMULATION','Follow the signal home.','Simulated actors. Real reports, matching, decisions and persisted events.')+`<div class="simulation-layout"><aside class="simulation-script"><p class="eyebrow">SCENARIO SCRIPT</p><ol class="simulation-steps">${state.steps.map((s,i)=>`<li class="${i===state.cursor-1?'active':''}"><button data-action="simulation-beat" data-id="${i+1}" aria-current="${i===state.cursor-1?'step':'false'}">${i+1}. ${esc(s.label)}</button></li>`).join('')}</ol><div class="toolbar">${button('Back','back')}${button('Next','next','',true)}${button('Replay','replay')}${button('Reset','reset')}</div></aside><section class="simulation-live"><span class="pill demo">DEMO DATA</span><p class="eyebrow">LIVE APPLICATION / ${esc(state.session.actor?.name)}</p><h2>${esc(state.steps[state.cursor-1]?.label||'Ready when you are.')}</h2><p>${state.cursor} of ${state.steps.length} real API steps</p><div class="report-strip">${state.reports.slice(0,2).map(reportCard).join('')||empty('No reports yet.','Use Next to publish the first real report.')}</div>${a.claims.map(c=>`<p class="notice">Claim / ${esc(c.state)}</p>`).join('')}<div class="toolbar">${button('Open active recovery desk','nav','activity')}${button('Inspect match evidence','nav','matches')}</div></section><aside class="simulation-events"><p class="eyebrow">REAL EVENT STREAM</p><ol class="timeline" tabindex="0" aria-label="Simulation event history">${state.events.slice().reverse().map(e=>`<li><strong>${esc(e.entity_type)} → ${esc(e.to_state)}</strong><time>${when(e.created_at)} · event ${e.seq}</time></li>`).join('')||'<li>Waiting for an application event.</li>'}</ol></aside></div>`;
 }
 if(view==='places')setupNetworkMap();
 location.hash=view;screen.animate(matchMedia('(prefers-reduced-motion: reduce)').matches?[{opacity:.5},{opacity:1}]:[{opacity:.5,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:matchMedia('(prefers-reduced-motion: reduce)').matches?120:200});
}
async function matchesView(screen) {
 const matches=(await api('/matches')).matches.filter(m=>!['dismissed','rejected'].includes(m.state));
 state.matches=matches;state.matchIndex=Math.min(state.matchIndex||0,Math.max(0,matches.length-1));
 screen.innerHTML=heading('AI MATCH INTELLIGENCE','A possible match. A human decision.','This is a suggestion. People verify ownership.')+`<div class="toolbar"><span class="pill">Deterministic lexical fallback</span><span class="pill">Semantic image model unavailable</span>${button('Compute possible matches','compute','',true)}</div><div class="match-layout"><nav class="candidate-rail" aria-label="Ranked possible matches">${matches.map((m,i)=>{const r=state.reports.find(r=>r.id===m.found_id);return `<button data-action="candidate" data-id="${i}" aria-pressed="${i===state.matchIndex}"><span class="data">${i+1}</span>${r?photo(r):''}<span>${esc(r?.title||'Found report')}</span><strong class="score">${m.evidence.score}<small>/100</small></strong></button>`}).join('')}</nav><div id="match-detail"></div></div>`;
 renderCandidate();
}
function renderCandidate(){
 const m=state.matches[state.matchIndex],target=$('match-detail');if(!m){target.innerHTML=empty('No candidates yet.','Publish lost and found reports, then compute possible matches with the real engine.');return;}
 const l=state.reports.find(r=>r.id===m.lost_id),f=state.reports.find(r=>r.id===m.found_id),e=m.evidence;if(!l||!f)return;
 target.innerHTML=`<article class="match-panel"><div class="section-head"><div><span class="eyebrow">POSSIBLE MATCH / ${esc(m.state)}</span><h2>${esc(l.category)} recovery lead</h2></div><span class="score">${e.score}<small>/100</small></span></div>${state.session.demoEnabled?'<p class="small muted">Demo reports reuse a bundled photo. Appearance alone never proves ownership.</p>':''}<div class="toolbar">${button('Zoom both images','compare-zoom')}${button('Reset inspection','compare-reset')}<span class="small muted">Drag either image to pan both · arrow keys also pan</span></div><div class="compare-stage"><div class="compare-image" tabindex="0" role="group" aria-label="Lost item inspection">${typeLabel('lost')}<div class="compare-crop">${photo(l,true)}</div><h3>${esc(l.title)}</h3><p>${esc(placeName(l.place_id))} · ${when(l.occurred_at)}</p></div><div class="signal-spine" aria-label="Stored evidence signals">${e.signals.map(s=>`<div class="signal-row" tabindex="0"><strong>${esc(s.key)}</strong><span class="pill">${s.flag?'Unknown':s.normalized>=.7?'Matched':'Mismatched'}</span><progress value="${s.normalized}" max="1" aria-label="${esc(s.key)} normalized signal"></progress><dl><div><dt>Raw / normalized</dt><dd>${s.raw.toFixed(3)} / ${s.normalized.toFixed(3)}</dd></div><div><dt>Weight / contribution</dt><dd>${s.weight} / ${s.contribution.toFixed(1)} pt</dd></div></dl>${s.flag?`<p class="small muted">${esc(s.flag)}</p>`:''}</div>`).join('')}</div><div class="compare-image" tabindex="0" role="group" aria-label="Found item inspection">${typeLabel('found')}<div class="compare-crop">${photo(f,true)}</div><h3>${esc(f.title)}</h3><p>${esc(placeName(f.place_id))} · ${when(f.occurred_at)}</p></div></div><div class="attribute"><strong>Attribute</strong><strong>Lost</strong><strong>Found</strong><strong>Result</strong></div>${e.attributes.map(a=>`<div class="attribute"><span>${esc(a.key)}</span><span>${esc(a.lost||'Unknown')}</span><span>${esc(a.found||'Unknown')}</span><span class="comparison-${a.status}">${icon(a.status==='matched'?'check':a.status==='mismatched'?'close':'search',16)} ${esc(a.status)}</span></div>`).join('')}<div class="ranking-notes"><h3>Why this ranking</h3><p>${e.reasons.map(esc).join(' · ')}</p><h3>Why not higher</h3><p>${esc(e.whyNotHigher)}. ${esc(e.image)}.</p><p class="privacy-note">This is a suggestion. People verify ownership.</p></div><div class="toolbar">${button('Start a claim','claim',f.id,true)}${button('Dismiss lead','dismiss',m.id)}</div></article>`;
 document.querySelectorAll('.candidate-rail button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===state.matchIndex)));
 state.compare={scale:1,x:0,y:0};
}
async function inboxView(screen){
 if(!state.session.actor){screen.innerHTML=empty('Sign in to open your inbox.','Use a demo persona or sign in through the campus app.');return;}
 const n=await api('/notifications');state.notifications=n.notifications;let day='';
 screen.innerHTML=heading('YOUR INBOX','A little closer to getting it back.','Your alerts, protected messages and recovery updates.')+`<span class="pill">${esc(n.emailStatus)}</span><div class="inbox-list">${n.notifications.map(n=>{const d=new Date(n.created_at).toLocaleDateString('en-GB',{timeZone:'Asia/Dhaka'}),head=d!==day?`<h3 class="eyebrow">${d}</h3>`:'';day=d;return `${head}<article class="notice ${n.read?'':'unread'}">${icon(n.type==='message'?'message':'bell',24)}<div><strong>${n.read?'':'● '}${esc(n.type.replaceAll('_',' '))}</strong><time class="small muted">${when(n.created_at)}</time><p class="small muted">Open this update for current details.</p></div>${button(n.read?'Read':'Mark as read','read',n.id)}${button('Open update','notification-open',n.id)}</article>`}).join('')||empty('You are all caught up.','Real match, claim, sighting and handover updates appear here.')}</div><details class="notice"><summary>Optional alerts & email preview</summary>${['match','sighting','message'].map(type=>`<label><input type="checkbox" data-pref="${type}" ${n.preferences.find(p=>p.type===type)?.enabled===0?'':'checked'}> ${type} alerts</label>`).join('')}<p>Simulation: email preview</p><p>A recovery update is available. Sign in to CampusFind to review it.</p><p class="small muted">No email is sent. Private proof and tokens are never included.</p></details>`;
 screen.insertAdjacentHTML('beforeend',protectedThreads(await api('/activity')));
}
function protectedThreads(a){
 const claim=a.claims.find(c=>c.id===state.threadId)||a.claims[0];state.threadId=claim?.id;
 return `<section aria-label="Protected messages"><div class="section-head"><h2>Protected messages</h2></div><div class="thread-layout"><nav class="thread-list" aria-label="Claim conversations">${a.claims.map(c=>`<button data-action="thread" data-id="${esc(c.id)}" aria-pressed="${c.id===claim?.id}">${icon('message',16)} ${esc(state.reports.find(r=>r.id===c.found_id)?.title||'Ownership claim')}<span class="small muted"> · ${esc(c.state.replaceAll('_',' '))}</span></button>`).join('')||'<p class="muted">No claim conversations yet.</p>'}</nav><div class="thread-conversation">${claim?`<p class="privacy-note">${icon('shield',16)} Visible only to authorized recovery participants.</p><div class="messages" role="log" aria-label="Conversation">${a.messages.filter(m=>m.claim_id===claim.id).map(m=>`<div class="message ${m.actor===state.session.actor.id?'mine':''}"><p>${esc(m.text)}</p><time class="small muted">${when(m.created_at)}</time></div>`).join('')||'<p class="muted">No messages yet. Arrange a safe public handover here.</p>'}</div><form data-form="message" data-id="${esc(claim.id)}"><label for="thread-message">Protected coordination message</label><input id="thread-message" name="text" required maxlength="1000" placeholder="Arrange a safe public meeting"><button class="primary">Send message</button></form>`:empty('A conversation starts with a claim.','Messages stay separate from public reports and private identifying proof.')}</div></div></section>`;
}
function canReviewFound(id) {
    const r = state.reports.find(r => r.id === id), a = state.session.actor;
    if (!r || !a)
        return false;
    return ['diu', 'diu-library'].includes(r.place_id) ? ['org_staff', 'org_admin'].includes(a.role) && a.org === 'diu' : r.actor === a.id;
}
async function activity(screen) {
    if (!state.session.actor) {
        screen.innerHTML = empty('Your recovery desk.', 'Sign in through the campus app or select a demo persona.');
        return;
    }
    const a = await api('/activity');
    state.desk=a;
    screen.innerHTML = heading('RECOVERY OPERATIONS', 'Every decision has a record.', `${state.session.actor.name} · ${state.session.actor.role}. Organization actions are restricted to your organization.`) + `<div class="section-head"><h2>Reports in your care</h2></div><div class="cards">${a.reports.map(r => `<article class="card"><span class="pill">${r.type} / ${r.state}</span><h3>${esc(r.title)}</h3><p>${esc(placeName(r.place_id))}</p>${r.type === 'found' && r.state === 'open' && ['diu', 'diu-library'].includes(r.place_id) && ['org_staff', 'org_admin'].includes(state.session.actor.role) && state.session.actor.org === 'diu' && !a.custody.find(c => c.report_id === r.id) ? button('Register desk custody', 'custody', r.id) : ''}${r.state === 'open' ? button('Withdraw report', 'withdraw-report', r.id) : ''}</article>`).join('') || empty('No reports in your care.', 'Create a report or select a different authorized persona.')}</div><div class="section-head"><h2>Ownership claims</h2></div>${a.claims.map(cl => { const h = a.handovers.find(h => h.claim_id === cl.id && ['approved', 'token_issued', 'completed'].includes(h.state)) || a.handovers.find(h => h.claim_id === cl.id); const mine = cl.actor === state.session.actor.id, review = canReviewFound(cl.found_id); return `<article class="card"><span class="pill">Claim / ${esc(cl.state)}</span><h3>${esc(state.reports.find(r => r.id === cl.found_id)?.title || 'Found item')}</h3><p class="small muted">${cl.attempts} of 3 verification attempts used. ${esc(cl.decision)}</p>${mine && ['verification_pending', 'verification_failed'].includes(cl.state) ? `<form data-form="verify" data-id="${esc(cl.id)}"><label for="answer-${esc(cl.id)}">Private identifying detail</label><input id="answer-${esc(cl.id)}" name="answer" type="password" required autocomplete="off" maxlength="200"><button>Verify privately</button></form>` : ''}${review && ['verification_passed', 'under_review'].includes(cl.state) ? `<form data-form="review" data-id="${esc(cl.id)}"><label for="reason-${esc(cl.id)}">Human decision reason</label><input id="reason-${esc(cl.id)}" name="reason" required maxlength="400"><div class="toolbar"><button name="decision" value="approved" class="primary">Approve claim</button><button name="decision" value="rejected">Reject claim</button></div></form>` : ''}${mine && ['submitted', 'verification_pending', 'verification_failed', 'verification_passed', 'under_review', 'approved'].includes(cl.state) ? button('Open dispute', 'dispute', cl.id) : ''}${review && cl.state === 'approved' && (!h || ['expired', 'cancelled'].includes(h.state)) ? button('Authorize handover', 'handover', cl.id, true) : ''}${h ? `<div class="notice"><strong>Handover / ${esc(h.state)}</strong>${review && h.state === 'approved' ? button('Record authorized handover', 'complete', h.id, true) : ''}${mine && h.state === 'approved' ? button('Generate one-time token', 'token', h.id) : ''}${review && h.state === 'token_issued' ? `<form data-form="complete-token" data-id="${esc(h.id)}"><label for="token-${esc(h.id)}">Claimant’s one-time token</label><input id="token-${esc(h.id)}" name="token" required maxlength="100" autocomplete="off"><button>Validate & complete</button></form>` : ''}</div>` : ''}<div class="messages">${a.messages.filter(m => m.claim_id === cl.id).map(m => `<div class="message">${esc(m.text)}</div>`).join('')}</div><form data-form="message" data-id="${esc(cl.id)}"><label for="message-${esc(cl.id)}">Protected coordination message</label><input id="message-${esc(cl.id)}" name="text" required maxlength="1000" placeholder="Arrange a safe public meeting"><button>Send message</button></form></article>`; }).join('') || empty('No claims to review.', 'Find a possible match and link it to your own lost report.')}<div class="section-head"><h2>Custody & disputes</h2></div>${a.custody.map(c => `<article class="notice"><strong>Custody / ${esc(c.state)}</strong>${c.state === 'received' && ['org_staff', 'org_admin'].includes(state.session.actor.role) && state.session.actor.org === c.org ? button('Mark stored', 'store', c.id) : ''}</article>`).join('')}${a.disputes.map(d => `<article class="notice"><strong>Dispute / ${esc(d.state)}</strong><p>${esc(d.decision)}</p>${canReviewFound(a.claims.find(cl => cl.id === d.claim_id)?.found_id) && d.state === 'open' ? button('Review evidence', 'dispute-review', d.id) : canReviewFound(a.claims.find(cl => cl.id === d.claim_id)?.found_id) && d.state === 'evidence_review' ? `<form data-form="decide" data-id="${esc(d.id)}"><label for="dispute-${esc(d.id)}">Authorized decision reason</label><input id="dispute-${esc(d.id)}" name="reason" required maxlength="400"><button>Record decision</button></form>` : canReviewFound(a.claims.find(cl => cl.id === d.claim_id)?.found_id) && d.state === 'decided' ? button('Close dispute', 'dispute-close', d.id) : ''}</article>`).join('')}`;
    const nodes=[...screen.children];
    const layout=document.createElement('div');layout.className='desk-layout';
    const queue=document.createElement('aside');queue.className='desk-queue';
    queue.innerHTML=`<p class="eyebrow">AUTHORIZED QUEUE</p><h3>Reports <span class="data">${a.reports.length}</span></h3>${a.reports.map(r=>`<button class="queue-row" data-action="desk-select" data-id="${r.id}" aria-pressed="false"><span>${esc(r.title)}</span><span class="pill">${esc(r.state)}</span></button>`).join('')}<h3>Claims <span class="data">${a.claims.length}</span></h3>${a.claims.map(c=>`<button class="queue-row" data-action="desk-select" data-id="${c.id}" aria-pressed="false"><span>${esc(state.reports.find(r=>r.id===c.found_id)?.title||'Claim')}</span><span class="pill">${esc(c.state.replaceAll("_"," "))}</span></button>`).join('')}`;
    const detail=document.createElement('section');detail.className='desk-detail';detail.innerHTML='<h3 id="desk-selected">Reports & claims</h3>';
    const actions=document.createElement('aside');actions.className='desk-actions';actions.innerHTML='<p class="eyebrow">CUSTODY & AUDIT</p>';
    let custody=false,reportIndex=0,claimIndex=0;
    for(const node of nodes.slice(3)){
        if(node.textContent==='Custody & disputes'){custody=true;continue;}
        if(custody){actions.append(node);continue;}
        if(node.classList.contains('cards')){for(const article of [...node.children]){article.dataset.deskId=a.reports[reportIndex++]?.id||'';detail.append(article);}continue;}
        if(node.matches('article.card')&&a.claims[claimIndex]){node.dataset.deskId=a.claims[claimIndex++].id;}
        detail.append(node);
    }
    if(!a.custody.length&&!a.disputes.length)actions.innerHTML+=empty('No custody or disputes.','Authorized actions and recorded decisions appear here.');
    layout.append(queue,detail,actions);screen.replaceChildren(...nodes.slice(0,3),layout);

}
async function action(name, id) {
    if(name==='thread'){state.threadId=id;return show('inbox');}
    if(name==='filters'){
        const f=$('report-search'),parent=f.parentNode,d=document.createElement('dialog');d.id='mobile-filters';
        d.innerHTML='<form method="dialog"><button>Close filters</button></form>';d.append(f);document.body.append(d);
        d.addEventListener('close',()=>{parent.prepend(f);d.remove();});d.showModal();return;
    }
    if(name==='desk-select'){
        document.querySelectorAll('.desk-detail [data-desk-id]').forEach(el=>el.hidden=el.dataset.deskId!==id);
        document.querySelectorAll('.queue-row').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.id===id)));
        $('desk-selected').textContent=state.reports.find(r=>r.id===id)?.title || 'Claim review';return;
    }
    if(name==='simulation-beat'){await play(Number(id));return show('simulation');}
    if(name==='report')return show('report-detail',id);
    if(name==='explorer')return show('explorer',id);
    if(name==='report-lost'||name==='report-found'){state.reportType=name==='report-lost'?'lost':'found';state.place=null;return show('report-form');}
    if(name==='report-next'){setReportStep(reportStep+1);return;}
    if(name==='report-prev'){setReportStep(reportStep-1,false);return;}
    if(name==='remove-photo'){$('report-photo').value='';$('photo-feedback').textContent='Photo removed.';reportPreview();return;}
    if(name==='candidate'){state.matchIndex=Number(id);renderCandidate();return;}
    if(name==='compare-zoom'||name==='compare-reset'){state.compare=name==='compare-reset'?{scale:1,x:0,y:0}:{...state.compare,scale:state.compare.scale===1?2:1};syncInspection();return;}
    if(name==='inspect-image'){const r=state.reports.find(r=>r.id===state.place);if(!r?.photo_url)return;const d=document.createElement('dialog');d.className='image-dialog';d.innerHTML=`<form method="dialog"><button aria-label="Close image inspection">${icon('close',24)}</button></form>${photo(r,true)}`;document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();return;}
    if(name==='notification-open'){
        const n=state.notifications.find(n=>n.id===id);if(!n)return;
        if(n.type==='match'){const rows=(await api('/matches')).matches.filter(m=>!['dismissed','rejected'].includes(m.state));const index=rows.findIndex(m=>m.id===n.entity);if(index<0){toast('This match has been dismissed or is no longer available.');return;}state.matchIndex=index;return show('matches');}
        if(n.type==='sighting'){const sighting=(await api('/sightings')).sightings.find(s=>s.id===n.entity);if(sighting)return show('report-detail',sighting.report_id);}
        await show('activity');const desk=state.desk;
        const claimId=n.type==='message'?desk.messages.find(m=>m.id===n.entity)?.claim_id:n.type.startsWith('handover')?desk.handovers.find(h=>h.id===n.entity)?.claim_id:n.entity;
        if(desk.claims.some(c=>c.id===claimId))await action('desk-select',claimId);return;
    }
    if(name==='list-view'||name==='network-view'){$('network-map').hidden=name==='list-view';return;}
    if(name==='map-zoom-in'||name==='map-reset'){const map=document.querySelector('#network-map svg').__networkMap;name==='map-reset'?map.reset():map.zoom(.8);return;}
    if(name==='map-place'){
      if(state.view==='home')return show('place',id);
      const p=state.places.find(p=>p.id===id);$('map-selection').innerHTML=`<span class="pill">${p.mode}</span><h3>${esc(p.name)}</h3><p>${esc(p.partnership)}</p><p class="data">${p.counts.lost} lost · ${p.counts.found} found · ${p.counts.sightings} sightings</p>${state.reports.filter(r=>r.place_id===id).slice(0,3).map(r=>`<p>${esc(r.title)}</p>`).join('')||'<p class="small muted">No reports yet.</p>'}${button('Open place','place',id,true)}${p.has_zones?button('Explore in 3D','explorer',id):''}`;return;
    }

    if (name === 'nav')
        return show(id);
    if (name === 'place')
        return show('place', id);
    if (name === 'new-report')
        return show('report-form', id || state.place);
    if (name === 'claim') {
        if (!state.session.actor)
            throw Error('Sign in before filing an ownership claim.');
        return show('claim-form', id);
    }
    if (name === 'sighting')
        return show('sighting-form', id);
    if (['next', 'back', 'replay'].includes(name)){
        const simulation=state.view==='simulation';await play(name === 'next' ? Math.min(state.steps.length, state.cursor + 1) : name === 'back' ? Math.max(0, state.cursor - 1) : state.cursor);
        if(simulation)await show('simulation');return;
    }
    if (name === 'reset' || name === 'reset-all') {
        await persona('presenter');
        await api('/demo/reset', name === 'reset-all' ? { all: true } : { scenario: state.scenario });
        state.cursor = 0;
        state.events = [];
        renderTimeline();
        await persona('owner');
        await script();
        await refresh();
        return show('home');
    }
    if (name === 'timeline')
        return timeline();
    const commands = { compute: ['/matches/compute', {}], follow: [`/places/${path(id)}/follow`, {}], dismiss: [`/matches/${path(id)}/state`, { state: 'dismissed' }], read: [`/notifications/${path(id)}/read`, {}], custody: ['/custody', { report_id: id }], store: [`/custody/${path(id)}/state`, { state: 'stored' }], dispute: [`/claims/${path(id)}/dispute`, {}], handover: ['/handovers', { claim_id: id }], complete: [`/handovers/${path(id)}/complete`, { authorized: true }], 'dispute-review': [`/disputes/${path(id)}/state`, { state: 'evidence_review' }], 'dispute-close': [`/disputes/${path(id)}/state`, { state: 'closed' }], 'withdraw-report': [`/reports/${path(id)}/state`, { state: 'withdrawn' }], 'flag-sighting': [`/sightings/${path(id)}/state`, { state: 'flagged' }] };
    if (name === 'token') {
        const data = await api(`/handovers/${path(id)}/token`, {});
        const node = document.createElement('div');
        node.className = 'notice';
        node.textContent = `One-time token (shown once): ${data.token}. Expires in five minutes. Share only during the human handover.`;
        $('screen').prepend(node);
        await timeline();
        return;
    }
    if (commands[name]) {
        await api(...commands[name]);
        await refresh();
        await show(state.view);
        await timeline();
        toast(name === 'follow' ? 'Place followed. Sighting updates will appear in your inbox.' : 'Update recorded.');
    }
}
async function task(fn) {
    if (state.busy)
        return;
    state.busy = true;
    document.body.setAttribute('aria-busy', 'true');
    try {
        await fn();
    }
    catch (e) {
        toast(e.message);
        if($('screen').querySelector('.skeleton'))$('screen').innerHTML=empty('This view could not load.',e.message)+button('Try again','nav',state.view);
    }
    finally {
        state.busy = false;
        document.body.removeAttribute('aria-busy');
    }
}
document.addEventListener('click', e => {
    const nav = e.target.closest('[data-nav]'), b = e.target.closest('[data-action]');
    if (nav)
        task(() => show(nav.dataset.nav));
    if (b)
        task(() => action(b.dataset.action, b.dataset.id));
});
document.addEventListener('keydown', e => {
    if(e.target.matches('.queue-row')&&['ArrowUp','ArrowDown','Home','End'].includes(e.key)){
        e.preventDefault();const rows=[...document.querySelectorAll('.queue-row')],i=rows.indexOf(e.target),next=e.key==='Home'?0:e.key==='End'?rows.length-1:Math.max(0,Math.min(rows.length-1,i+(e.key==='ArrowDown'?1:-1)));rows[next]?.focus();rows[next]?.click();return;
    }
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName))
        return;
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('svg [role=button]')) {
        e.preventDefault();
        task(() => action(e.target.dataset.action, e.target.dataset.id));
    }
    if (state.session?.demoEnabled && (e.altKey && ['ArrowLeft', 'ArrowRight'].includes(e.key) || e.key === 'r')) {
        e.preventDefault();
        task(() => action(e.key === 'r' ? 'replay' : e.key === 'ArrowRight' ? 'next' : 'back'));
    }
});
document.addEventListener('change', e => {
    if (e.target.dataset.pref)
        task(() => api('/preferences', { type: e.target.dataset.pref, enabled: e.target.checked }));
});
function syncInspection(){
 document.querySelectorAll('.compare-image img').forEach(img=>{img.style.transform=`translate(${state.compare.x}px,${state.compare.y}px) scale(${state.compare.scale})`;});
}
let inspectionDrag;
document.addEventListener('pointerdown',e=>{
 const stage=e.target.closest('.compare-image');if(!stage)return;
 inspectionDrag={x:e.clientX,y:e.clientY,initialX:state.compare.x,initialY:state.compare.y};stage.setPointerCapture(e.pointerId);
});
document.addEventListener('pointermove',e=>{
 if(!inspectionDrag)return;state.compare.x=Math.max(-100,Math.min(100,inspectionDrag.initialX+e.clientX-inspectionDrag.x));state.compare.y=Math.max(-100,Math.min(100,inspectionDrag.initialY+e.clientY-inspectionDrag.y));syncInspection();
});
document.addEventListener('pointerup',()=>inspectionDrag=null);
document.addEventListener('pointercancel',()=>inspectionDrag=null);
document.addEventListener('keydown',e=>{
 if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)){
 e.preventDefault();if($('omni-input'))$('omni-input').focus();else task(async()=>{await show('home');$('omni-input').focus();});
 }
 if(e.target.id==='omni-input'){
 const options=[...$('omni-results').querySelectorAll('button')];let i=options.findIndex(b=>b.getAttribute('aria-selected')==='true');
 if(['ArrowDown','ArrowUp'].includes(e.key)&&options.length){e.preventDefault();i=(i+(e.key==='ArrowDown'?1:-1)+options.length)%options.length;options.forEach((b,j)=>b.setAttribute('aria-selected',String(j===i)));options[i].id=`omni-option-${i}`;e.target.setAttribute('aria-activedescendant',options[i].id);}
 if(e.key==='Enter'&&i>=0){e.preventDefault();options[i].click();}
 if(e.key==='Escape'){$('omni-results').hidden=true;e.target.setAttribute('aria-expanded','false');}
 }
 if(e.target.closest('.compare-image')&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();state.compare.x+=e.key==='ArrowLeft'?-8:e.key==='ArrowRight'?8:0;state.compare.y+=e.key==='ArrowUp'?-8:e.key==='ArrowDown'?8:0;syncInspection();}
});
document.addEventListener('input',e=>{
 if(e.target.id==='omni-input')omniboxSuggestions();
 if(e.target.closest('#report-form'))reportPreview();
 if(e.target.closest('#report-search'))filterReports();
});
document.addEventListener('change',e=>{
 if(['report-place','sighting-place'].includes(e.target.id))task(async()=>{
 const select=$(e.target.id==='report-place'?'report-zone':'sighting-zone');e.target.disabled=true;select.disabled=true;
 try{const zones=(await api(`/places/${path(e.target.value)}/zones`)).zones,value=select.value;select.innerHTML='<option value="">Unspecified area</option>'+zones.map(z=>`<option value="${z.id}">${esc(z.name)}</option>`).join('');if(zones.some(z=>z.id===value))select.value=value;}finally{select.disabled=false;e.target.disabled=false;}
 if(e.target.id==='report-place')reportPreview();
 });
 if(e.target.id==='report-photo'){
 const file=e.target.files[0];if(file?.size>5*1024*1024){e.target.value='';$('photo-feedback').textContent='Choose a photo smaller than 5 MB.';}else $('photo-feedback').textContent=file?'Preview ready. Check that the item is clear and private details are hidden.':'';reportPreview();
 }
});
document.addEventListener('click',e=>{
 const step=e.target.closest('[data-report-step]');if(step)setReportStep(Number(step.dataset.reportStep));
 const tab=e.target.closest('[data-place-tab]');if(tab)task(async()=>{
 document.querySelectorAll('[data-place-tab]').forEach(b=>b.setAttribute('aria-selected',String(b===tab)));
 const type=tab.dataset.placeTab;
 if(type==='matches'){$('place-feed').innerHTML=(await api('/matches')).matches.filter(m=>[m.lost_id,m.found_id].some(id=>state.reports.find(r=>r.id===id)?.place_id===state.place)).map(m=>`<article class="notice"><h3>Possible match · ${m.evidence.score}/100</h3>${button('Inspect stored evidence','nav','matches')}</article>`).join('')||empty('No candidates at this place.','Matching uses public details and never determines ownership.');return;}
 $('place-feed').innerHTML=type==='sighting'?(state.placeSightings.map(s=>`<article class="notice">${typeLabel('sighting')}<p>${esc(s.text)}</p>${button('Open related report','report',s.report_id)}${button('Flag for review','flag-sighting',s.id)}</article>`).join('')||empty('No sightings yet.','A sighting is a lead, never proof of recovery.')):state.reports.filter(r=>r.place_id===state.place&&r.type===type).map(reportCard).join('')||empty(`No ${type} reports here.`,'Try another tab or report an item.');
 });
});
$('theme').addEventListener('click', () => { const dark = document.documentElement.dataset.theme !== 'dark'; document.documentElement.dataset.theme = dark ? 'dark' : 'light'; $('theme').textContent = dark ? 'Light theme' : 'Dark theme'; localStorage.setItem('campusfind-network-theme', dark ? 'dark' : 'light'); });
$('scenario').addEventListener('change', () => task(async () => { state.scenario = $('scenario').value; await persona('owner'); await script(); await timeline(); await refresh(); await show('home'); }));
$('persona').addEventListener('change', () => task(async () => { await persona($('persona').value); await refresh(); await show(state.view === 'home' ? 'home' : 'activity'); }));
document.addEventListener('submit', e => {
    if(e.target.getAttribute('method')==='dialog')return;
    e.preventDefault();
    task(async () => {
        const f = e.target, b = Object.fromEntries(new FormData(f)), id = f.dataset.id;
        if (f.id === 'search' || f.id === 'place-search') {
            const p = await api('/places?' + new URLSearchParams(b));
            if (f.id === 'search') {
                await show('places');
                $('place-results').innerHTML = p.places.map(placeCard).join('') || empty('No places found.', 'Try a nearby area or search reports.');
            }
            else
                $('place-results').innerHTML = p.places.map(placeCard).join('') || empty('No places found.', 'Try another filter.');
            return;
        }
        if (f.id === 'report-search') { filterReports(); return; }
        if (f.id === 'report-form') {
            const invalid=[...f.querySelectorAll('input,textarea,select')].find(el=>!el.checkValidity());if(invalid){setReportStep(Number(invalid.closest('[data-step]').dataset.step),false);invalid.reportValidity();return;}
            delete b.zone_id; if(f.elements.zone_id.value)b.zone_id=f.elements.zone_id.value;
            b.occurred_at = Date.parse(b.occurred_at + ':00+06:00');
            const file = f.elements.photo.files[0];
            delete b.photo;
            if (file) {
                if (file.size > 5 * 1024 * 1024)
                    throw Error('Choose a photo smaller than 5 MB.');
                b.photo = await new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsDataURL(file); });
            }
            const created=await api('/reports', b);
            sessionStorage.removeItem('beacon-report-draft');state.reportType=null;
            await refresh();
            await show('report-detail',created.report.id);
            toast('Report published. Your public card is ready.');
        }
        if (f.id === 'claim-form') {
            await api('/claims', { found_id: f.dataset.found, lost_id: b.lost_id });
            await show('activity');
        }
        if (f.id === 'sighting-form') {
            if(!b.zone_id)delete b.zone_id;
            await api('/sightings', { ...b, report_id: f.dataset.report });
            await refresh();
            await show('places');
        }
        if (f.dataset.form === 'verify') {
            const r = await api(`/claims/${path(id)}/verify`, b);
            f.reset();
            await show('activity');
            await timeline();
            toast(r.passed ? 'Verification passed. Human review is still required.' : `Verification unavailable or unsuccessful. ${r.remaining} attempts remain. Request manual review if needed.`);
            return;
        }
        if (f.dataset.form === 'review') {
            await api(`/claims/${path(id)}/review`, { ...b, state: e.submitter.value });
            await refresh();
            await show('activity');
        }
        if (f.dataset.form === 'message') {
            await api('/messages', { ...b, claim_id: id });
            await show(state.view==='inbox'?'inbox':'activity');
        }
        if (f.dataset.form === 'decide') {
            await api(`/disputes/${path(id)}/state`, { ...b, state: 'decided' });
            await show('activity');
        }
        if (f.dataset.form === 'complete-token') {
            await api(`/handovers/${path(id)}/complete`, b);
            await refresh();
            await show('activity');
        }
        await timeline();
        toast('Update recorded.');
    });
});
(async () => {
    state.busy = true;
    const requested = location.hash.slice(1);
    try {
        // Paint the stable discovery layout before session and timeline requests.
        await show('home');
        const theme = document.documentElement.dataset.theme || 'light';
        document.documentElement.dataset.theme = theme;
        $('theme').textContent = theme === 'dark' ? 'Light theme' : 'Dark theme';
        await loadSession();
        if (state.session.demoEnabled) {
            const existing = state.session.actor;
            if (existing && existing.space !== 'live') {
                state.scenario = existing.space.replace('demo-', '');
                state.persona = existing.id.split(':').at(-1);
                $('scenario').value = state.scenario;
                $('persona').value = state.persona;
            }
            else
                await persona('owner');
        }
        await refresh();
        if (state.session.demoEnabled) { await script(); await timeline(); }
        await show(['home', 'places', 'reports', 'matches', 'activity', 'inbox', 'architecture','simulation'].includes(requested) ? requested : 'home');
    }
    catch (e) {
        $('screen').innerHTML = empty('The network could not load.', e.message);
    } finally { state.busy = false; }
})();
