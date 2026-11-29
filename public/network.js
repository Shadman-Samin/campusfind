'use strict';
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x]));
const path = id => encodeURIComponent(id);
const state = { view: 'home', session: null, places: [], reports: [], scenario: 'hero', persona: 'owner', cursor: 0, steps: [], events: [], place: null, busy: false };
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
function photo(r) { return r.photo_url ? `<img class="report-thumb" src="${esc(r.photo_url)}" alt="Public photo of ${esc(r.title)}" loading="lazy">` : '<div class="placeholder">NO PUBLIC PHOTO PROVIDED</div>'; }
function placeName(id) { return state.places.find(p => p.id === id)?.name || id; }
function empty(title, copy) { return `<div class="empty"><h3>${esc(title)}</h3><p>${esc(copy)}</p></div>`; }
function heading(kicker, title, copy) { return `<p class="eyebrow">${esc(kicker)}</p><h2>${esc(title)}</h2><p class="muted">${esc(copy)}</p>`; }
function reportCard(r) { return `<article class="card">${photo(r)}<div class="section-head"><span class="pill">${esc(r.type)} · ${esc(r.state)}</span><span class="small muted">${esc(r.category)}</span></div><h3>${esc(r.title)}</h3><p>${esc(r.description)}</p><p>${esc(placeName(r.place_id))}</p><p class="small">${r.has_candidates ? 'Possible candidates · ' : ''}${r.has_active_claims ? 'Claims pending human review' : 'No pending claims'}</p>${r.type === 'found' && r.state === 'open' ? button('Start an ownership claim', 'claim', r.id) : ''}${r.type === 'lost' && r.state === 'open' ? button('Add a sighting', 'sighting', r.id) : ''}</article>`; }
function placeCard(p) { return `<article class="card"><span class="pill">${esc(p.category)} / ${esc(p.mode)}</span><h3>${esc(p.name)}</h3><p>${esc(p.area)} · ${esc(p.partnership)}</p><div class="stats"><span><strong>${p.counts.lost}</strong>LOST</span><span><strong>${p.counts.found}</strong>FOUND</span><span><strong>${p.counts.sightings}</strong>SIGHTINGS</span></div>${button('Explore this place ↗', 'place', p.id)}</article>`; }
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
    $('demo-marker').hidden = !state.session.demoEnabled;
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
    state.view = view;
    document.querySelectorAll('[data-nav]').forEach(b => b.classList.toggle('active', b.dataset.nav === view));
    if (extra !== undefined)
        state.place = extra;
    const screen = $('screen');
    if (view === 'home') {
        screen.innerHTML = `<section class="hero"><p class="eyebrow">A SHARED NETWORK. A HUMAN WAY HOME.</p><h1>Lost somewhere.<br><em>Found, together.</em></h1><p>Start with a place. Connect the details. Bring what matters back to the person it belongs to.</p><form id="search" class="hero-search"><input name="q" aria-label="Search places and items" placeholder="Where did you lose something?" autocomplete="off"><button class="primary">Find a place →</button></form><span class="small muted">Metro stations · Campuses · Everyday places</span></section><div class="section-head"><h2>Places that connect us.</h2>${button('View the network ↗', 'nav', 'places')}</div><div class="cards">${state.places.slice(0, 3).map(placeCard).join('')}</div><div class="section-head"><h2>A lead is just the beginning.</h2></div><div class="cards"><article class="card"><span class="eyebrow">01 / DISCOVER</span><h3>Start where it happened.</h3><p>Lost reports, found items and sightings stay connected to a real place.</p></article><article class="card"><span class="eyebrow">02 / COMPARE</span><h3>Understand every signal.</h3><p>Possible matches explain their public evidence. Private proof never affects the score.</p></article><article class="card"><span class="eyebrow">03 / RECOVER</span><h3>People make the call.</h3><p>Private verification, human review and an authorized handover close the loop.</p></article></div>`;
    }
    if (view === 'places') {
        screen.innerHTML = heading('THE NETWORK', 'Every place has a story.', 'A schematic of Dhaka, not to scale. Select a node or use the place list. Counts come from this session’s real database.') + `<form class="toolbar" id="place-search"><input name="q" aria-label="Search places" placeholder="Search a station, campus or area"><select name="category" aria-label="Place category"><option value="">All places</option><option>Metro</option><option>Campus</option><option>Mall</option><option>Hospital</option></select><select name="itemCategory" aria-label="Item type"><option value="">All items</option><option>Bag</option><option>Electronics</option><option>Wallet</option><option>Keys</option></select><button>Filter</button></form><div class="map-layout"><svg class="map" role="img" aria-label="Illustrative Dhaka recovery network" viewBox="0 0 340 360"><line x1="110" y1="100" x2="130" y2="200"/><line x1="50" y1="45" x2="110" y2="100"/><line x1="130" y1="200" x2="240" y2="220"/><line x1="240" y1="220" x2="240" y2="300"/>${state.places.map(p => `<g role="button" tabindex="0" data-action="place" data-id="${p.id}" aria-label="${esc(p.name)}"><circle cx="${p.x}" cy="${p.y}" r="8"/><text x="${p.x + 14}" y="${p.y + 4}">${esc(p.id === 'diu' ? 'DIU' : p.id === 'diu-library' ? 'Library' : p.name.replace(' Metro Station', '').replace('Dhaka Medical College Hospital', 'Medical College'))}</text></g>`).join('')}<text class="caption" x="20" y="340">DHAKA / SCHEMATIC, NOT TO SCALE</text></svg><div class="card"><p class="eyebrow">A RECOVERY NETWORK IN THE MAKING</p><h3>Community, with context.</h3><p>Unpartnered public places support community reports. DIU desk operations in these scenarios are a simulated partnership.</p><p>Place names and coordinates provide context. This layout is illustrative.</p><p class="small">${state.session.matching} · Public-photo fingerprint; semantic image model unavailable.</p></div></div><div class="section-head"><h2>Choose a place</h2></div><div class="cards" id="place-results">${state.places.map(placeCard).join('')}</div>`;
    }
    if (view === 'place') {
        const p = state.places.find(p => p.id === state.place);
        if (!p)
            throw Error('Place not found.');
        const reports = state.reports.filter(r => r.place_id === p.id);
        const sightings = (await api('/sightings')).sightings.filter(s => s.place_id === p.id);
        screen.innerHTML = heading(`${p.category} / ${p.mode}`, p.name, p.partnership) + `<p class="muted">${esc(p.policy)}</p><div class="toolbar">${button('Follow place', 'follow', p.id)}${button('Report an item', 'new-report', p.id, true)}</div><div class="cards">${reports.map(reportCard).join('') || empty('No reports yet.', 'Be the first to connect a lost or found item to this place.')}</div><div class="section-head"><h2>Community sightings</h2></div>${sightings.map(s => `<article class="notice"><span class="pill">Sighting · not a found report</span><p>${esc(s.text)}</p>${button('Flag for review', 'flag-sighting', s.id)}</article>`).join('') || empty('No sightings yet.', 'A sighting is a lead, never proof that an item was found or returned.')}`;
    }
    if (view === 'reports') {
        screen.innerHTML = heading('LOST & FOUND', 'The details make a difference.', 'Public descriptions help discovery. Private details are reserved for ownership verification.') + `<div class="toolbar"><form id="report-search" class="toolbar"><input name="q" aria-label="Search reports" placeholder="Search public item descriptions"><button>Search</button></form>${button('Report an item +', 'new-report', '', true)}</div><div class="cards" id="report-results">${state.reports.map(reportCard).join('') || empty('A fresh start.', 'Create a report, or use Next in the showcase to begin the Metro recovery.')}</div>`;
    }
    if (view === 'report-form') {
        screen.innerHTML = heading('MAKE A CONNECTION', 'Report an item.', 'Keep identifying marks and contents private. Contact details in public text are masked on the server.') + `<form id="report-form" class="card"><div class="form-grid"><div><label for="report-type">Report type</label><select id="report-type" name="type"><option value="lost">I lost something</option><option value="found">I found something</option></select></div><div><label for="report-place">Place</label><select id="report-place" name="place_id">${state.places.map(p => `<option value="${p.id}"${p.id === state.place ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div><div class="wide"><label for="report-title">Public title</label><input id="report-title" name="title" required minlength="3" maxlength="100" placeholder="e.g. Black canvas backpack"></div><div class="wide"><label for="report-desc">Public description</label><textarea id="report-desc" name="description" required minlength="5" maxlength="1200" placeholder="Describe only details safe to share publicly"></textarea></div><div><label for="report-category">Category</label><select id="report-category" name="category"><option>Bag</option><option>Electronics</option><option>Wallet</option><option>Keys</option><option>ID Card</option><option>Other</option></select></div><div><label for="report-time">Occurrence date and time (Dhaka)</label><input id="report-time" name="occurred_at" type="datetime-local" required></div>${['color', 'brand', 'model', 'size'].map(k => `<div><label for="report-${k}">Public ${k} (optional)</label><input id="report-${k}" name="${k}" maxlength="30"></div>`).join('')}<div class="wide"><label for="report-answer">Private identifying detail</label><input id="report-answer" name="answer" type="password" minlength="3" maxlength="200" required autocomplete="off"><p class="muted small">Stored as a hash; never used in matching. For a found report, choose a distinctive detail only its owner would know.</p></div><div class="wide"><label for="report-photo">Public photo (optional, JPEG/PNG/WebP, up to 5 MB)</label><input id="report-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp"><p class="muted small">Metadata is stripped. ID and wallet photos are blurred. Check your image for private details; OCR redaction is not available.</p></div></div><button class="primary">Publish report →</button></form>`;
    }
    if (view === 'matches') {
        const matches = (await api('/matches')).matches.filter(m => m.state !== 'dismissed' && m.state !== 'rejected');
        screen.innerHTML = heading('AI MATCH INTELLIGENCE', 'A possible match. An explainable lead.', 'Humans verify ownership. Scores rank public similarities; they are not probabilities of ownership.') + `<div class="toolbar"><span class="pill">${esc(state.session.matching)}</span><span class="pill">Public-photo similarity · 10% weight; no semantic image model</span>${button('Compute possible matches', 'compute', '', true)}</div>${matches.map(m => {
            const l = state.reports.find(r => r.id === m.lost_id), f = state.reports.find(r => r.id === m.found_id), e = m.evidence;
            if (!l || !f)
                return '';
            return `<article class="card"><div class="section-head"><div><span class="eyebrow">POSSIBLE MATCH / ${esc(m.state)}</span><h3>${esc(l.category)} recovery lead</h3></div><span class="score">${e.score}<small>/100</small></span></div>${state.session.demoEnabled ? '<p class="small muted">Simulated reports reuse one bundled photo. Appearance alone never proves ownership.</p>' : ''}<div class="pair"><div>${photo(l)}<span class="pill">LOST</span><h3>${esc(l.title)}</h3><p>${esc(placeName(l.place_id))}<br>${new Date(l.occurred_at).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })} Dhaka</p></div><div>${photo(f)}<span class="pill">FOUND</span><h3>${esc(f.title)}</h3><p>${esc(placeName(f.place_id))}<br>${new Date(f.occurred_at).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })} Dhaka</p></div></div>${e.signals.map(s => `<div class="signal"><span>${esc(s.key)}</span><progress value="${s.contribution}" max="50" aria-label="${esc(s.key)} score contribution"></progress><span>${s.contribution.toFixed(1)} pt</span></div><p class="small muted">${esc(s.key)}: raw ${s.raw.toFixed(3)}, normalized ${s.normalized.toFixed(3)}, weight ${s.weight}${s.flag ? ` · ${esc(s.flag)}` : ''}</p>`).join('')}<div class="attribute"><strong>Attribute</strong><strong>Lost</strong><strong>Found</strong><strong>Comparison</strong></div>${e.attributes.map(a => `<div class="attribute"><span>${esc(a.key)}</span><span>${esc(a.lost || 'Unknown')}</span><span>${esc(a.found || 'Unknown')}</span><span>${esc(a.status)}</span></div>`).join('')}<p class="small muted">Why not higher: ${esc(e.whyNotHigher)}. ${esc(e.image)}.</p><div class="toolbar">${button('Start a claim', 'claim', f.id, true)}${button('Dismiss lead', 'dismiss', m.id)}</div></article>`;
        }).join('') || empty('No candidates yet.', 'Publish a lost and found report, then compute matches. The demonstration uses this same matcher.')}`;
    }
    if (view === 'claim-form') {
        const found = state.reports.find(r => r.id === state.place), lost = state.reports.filter(r => r.type === 'lost' && r.actor === state.session.actor?.id && r.state === 'open');
        screen.innerHTML = heading('OWNERSHIP CLAIM', 'Tell us which report is yours.', 'Each claimant keeps their own record. Matching does not approve ownership.') + `<form id="claim-form" class="card" data-found="${esc(found.id)}"><h3>${esc(found.title)}</h3><label for="claim-lost">Your open lost report</label><select id="claim-lost" name="lost_id" required>${lost.map(r => `<option value="${esc(r.id)}">${esc(r.title)}</option>`).join('')}</select><p class="muted small">Private verification happens after filing. Three attempts maximum with increasing cooldowns.</p><button class="primary"${lost.length ? '' : ' disabled'}>File claim →</button>${!lost.length ? button('Create your lost report', 'new-report') : ''}</form>`;
    }
    if (view === 'sighting-form') {
        screen.innerHTML = heading('COMMUNITY LEAD', 'Seen something similar?', 'A sighting does not change a report to found or returned.') + `<form id="sighting-form" class="card" data-report="${esc(state.place)}"><label for="sighting-place">Place</label><select id="sighting-place" name="place_id">${state.places.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select><label for="sighting-text">Public sighting description</label><textarea id="sighting-text" name="text" required maxlength="1000"></textarea><button class="primary">Submit sighting</button></form>`;
    }
    if (view === 'activity')
        await activity(screen);
    if (view === 'inbox') {
        if (!state.session.actor) {
            screen.innerHTML = empty('Sign in to open your inbox.', 'Use a seeded demo persona or sign in through the campus app.');
            return;
        }
        const n = await api('/notifications');
        screen.innerHTML = heading('YOUR INBOX', 'The next step, in one place.', 'Only your notifications are shown. Claim and handover updates remain visible even when optional alerts are disabled.') + `<span class="pill">${esc(n.emailStatus)}</span>${n.notifications.map(n => `<article class="notice ${n.read ? '' : 'unread'}"><strong>${esc(n.type)} update</strong><p class="small muted">Open the related application view for current details. No private verification answers are included.</p>${button(n.read ? 'Read' : 'Mark as read', 'read', n.id)}${button('Open recovery desk', 'nav', 'activity')}</article>`).join('') || empty('You are all caught up.', 'Persisted match, claim, sighting and handover notifications will appear here.')}<div class="section-head"><h2>Optional alerts</h2></div>${['match', 'sighting', 'message'].map(type => `<label><input type="checkbox" data-pref="${type}" ${n.preferences.find(p => p.type === type)?.enabled === 0 ? '' : 'checked'}> ${type} alerts</label>`).join('')}<details class="notice"><summary>Email preview</summary><p>Simulation: email preview</p><p>A recovery update is available. Sign in to CampusFind to review it.</p><p class="small muted">No message is sent. No private answer, proof, contact address or token is included.</p></details>`;
    }
    if (view === 'architecture') {
        const a = await api('/architecture');
        screen.innerHTML = heading('UNDER THE HOOD', 'Real software. Visible boundaries.', 'An illustrative architecture view based on the implementation in this repository.') + `<div class="cards">${a.components.map(c => `<details class="card"><summary><span class="pill">${c.status}</span><h3>${esc(c.name)}</h3></summary><p>${esc(c.tech)}</p><p>${esc(c.flow)}</p><p class="small">${c.files.map(esc).join('<br>')}</p></details>`).join('')}</div>`;
    }
    location.hash = view;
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
    screen.innerHTML = heading('RECOVERY OPERATIONS', 'Every decision has a record.', `${state.session.actor.name} · ${state.session.actor.role}. Organization actions are restricted to your organization.`) + `<div class="section-head"><h2>Reports in your care</h2></div><div class="cards">${a.reports.map(r => `<article class="card"><span class="pill">${r.type} / ${r.state}</span><h3>${esc(r.title)}</h3><p>${esc(placeName(r.place_id))}</p>${r.type === 'found' && r.state === 'open' && ['org_staff', 'org_admin'].includes(state.session.actor.role) && state.session.actor.org === 'diu' && !a.custody.find(c => c.report_id === r.id) ? button('Register desk custody', 'custody', r.id) : ''}${r.state === 'open' ? button('Withdraw report', 'withdraw-report', r.id) : ''}</article>`).join('') || empty('No reports in your care.', 'Create a report or select a different authorized persona.')}</div><div class="section-head"><h2>Ownership claims</h2></div>${a.claims.map(cl => { const h = a.handovers.find(h => h.claim_id === cl.id && ['approved', 'token_issued', 'completed'].includes(h.state)) || a.handovers.find(h => h.claim_id === cl.id); const mine = cl.actor === state.session.actor.id, review = canReviewFound(cl.found_id); return `<article class="card"><span class="pill">Claim / ${esc(cl.state)}</span><h3>${esc(state.reports.find(r => r.id === cl.found_id)?.title || 'Found item')}</h3><p class="small muted">${cl.attempts} of 3 verification attempts used. ${esc(cl.decision)}</p>${mine && ['verification_pending', 'verification_failed'].includes(cl.state) ? `<form data-form="verify" data-id="${esc(cl.id)}"><label for="answer-${esc(cl.id)}">Private identifying detail</label><input id="answer-${esc(cl.id)}" name="answer" type="password" required autocomplete="off" maxlength="200"><button>Verify privately</button></form>` : ''}${review && ['verification_passed', 'under_review'].includes(cl.state) ? `<form data-form="review" data-id="${esc(cl.id)}"><label for="reason-${esc(cl.id)}">Human decision reason</label><input id="reason-${esc(cl.id)}" name="reason" required maxlength="400"><div class="toolbar"><button name="decision" value="approved" class="primary">Approve claim</button><button name="decision" value="rejected">Reject claim</button></div></form>` : ''}${mine && ['submitted', 'verification_pending', 'verification_failed', 'verification_passed', 'under_review', 'approved'].includes(cl.state) ? button('Open dispute', 'dispute', cl.id) : ''}${review && cl.state === 'approved' && (!h || ['expired', 'cancelled'].includes(h.state)) ? button('Authorize handover', 'handover', cl.id, true) : ''}${h ? `<div class="notice"><strong>Handover / ${esc(h.state)}</strong>${review && h.state === 'approved' ? button('Record authorized handover', 'complete', h.id, true) : ''}${mine && h.state === 'approved' ? button('Generate one-time token', 'token', h.id) : ''}${review && h.state === 'token_issued' ? `<form data-form="complete-token" data-id="${esc(h.id)}"><label for="token-${esc(h.id)}">Claimant’s one-time token</label><input id="token-${esc(h.id)}" name="token" required maxlength="100" autocomplete="off"><button>Validate & complete</button></form>` : ''}</div>` : ''}<div class="messages">${a.messages.filter(m => m.claim_id === cl.id).map(m => `<div class="message">${esc(m.text)}</div>`).join('')}</div><form data-form="message" data-id="${esc(cl.id)}"><label for="message-${esc(cl.id)}">Protected coordination message</label><input id="message-${esc(cl.id)}" name="text" required maxlength="1000" placeholder="Arrange a safe public meeting"><button>Send message</button></form></article>`; }).join('') || empty('No claims to review.', 'Find a possible match and link it to your own lost report.')}<div class="section-head"><h2>Custody & disputes</h2></div>${a.custody.map(c => `<article class="notice"><strong>Custody / ${esc(c.state)}</strong>${c.state === 'received' ? button('Mark stored', 'store', c.id) : ''}</article>`).join('')}${a.disputes.map(d => `<article class="notice"><strong>Dispute / ${esc(d.state)}</strong><p>${esc(d.decision)}</p>${canReviewFound(a.claims.find(cl => cl.id === d.claim_id)?.found_id) && d.state === 'open' ? button('Review evidence', 'dispute-review', d.id) : canReviewFound(a.claims.find(cl => cl.id === d.claim_id)?.found_id) && d.state === 'evidence_review' ? `<form data-form="decide" data-id="${esc(d.id)}"><label for="dispute-${esc(d.id)}">Authorized decision reason</label><input id="dispute-${esc(d.id)}" name="reason" required maxlength="400"><button>Record decision</button></form>` : canReviewFound(a.claims.find(cl => cl.id === d.claim_id)?.found_id) && d.state === 'decided' ? button('Close dispute', 'dispute-close', d.id) : ''}</article>`).join('')}`;
}
async function action(name, id) {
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
    if (['next', 'back', 'replay'].includes(name))
        return play(name === 'next' ? Math.min(state.steps.length, state.cursor + 1) : name === 'back' ? Math.max(0, state.cursor - 1) : state.cursor);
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
        toast('Update recorded.');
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
$('theme').addEventListener('click', () => { const dark = document.documentElement.dataset.theme !== 'dark'; document.documentElement.dataset.theme = dark ? 'dark' : 'light'; $('theme').textContent = dark ? 'Light theme' : 'Dark theme'; localStorage.setItem('campusfind-network-theme', dark ? 'dark' : 'light'); });
$('scenario').addEventListener('change', () => task(async () => { state.scenario = $('scenario').value; await persona('owner'); await script(); await timeline(); await refresh(); await show('home'); }));
$('persona').addEventListener('change', () => task(async () => { await persona($('persona').value); await refresh(); await show(state.view === 'home' ? 'home' : 'activity'); }));
document.addEventListener('submit', e => {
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
        if (f.id === 'report-search') {
            const r = await api('/reports?' + new URLSearchParams(b));
            $('report-results').innerHTML = r.reports.map(reportCard).join('') || empty('No reports found.', 'Try another public item description.');
            return;
        }
        if (f.id === 'report-form') {
            b.occurred_at = Date.parse(b.occurred_at + ':00+06:00');
            const file = f.elements.photo.files[0];
            delete b.photo;
            if (file) {
                if (file.size > 5 * 1024 * 1024)
                    throw Error('Choose a photo smaller than 5 MB.');
                b.photo = await new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsDataURL(file); });
            }
            await api('/reports', b);
            await refresh();
            await show('reports');
        }
        if (f.id === 'claim-form') {
            await api('/claims', { found_id: f.dataset.found, lost_id: b.lost_id });
            await show('activity');
        }
        if (f.id === 'sighting-form') {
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
            await show('activity');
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
    try {
        const theme = localStorage.getItem('campusfind-network-theme') || 'light';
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
            await script();
            await timeline();
        }
        await refresh();
        const requested = location.hash.slice(1);
        await show(['home', 'places', 'reports', 'matches', 'activity', 'inbox', 'architecture'].includes(requested) ? requested : 'home');
    }
    catch (e) {
        $('screen').innerHTML = empty('The network could not load.', e.message);
    }
})();
