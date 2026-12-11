// Public home, searchable feed, report details and personal match comparisons.
// Every report card reads the same campus records, including place views.
// Private claim questions are requested only after the user starts a claim.
import { state, $, api, esc, text, icon, s, englishStrings, localizeValue, btn, link, heading, empty, card, art, chip, date, reporterLabel, timeline, gated, modal, toast, number } from './core.js';
import { explorerHighlights } from './places.js';
import { homeHeadline, homeActivity } from './home.js';
import { getLanguage } from './strings.js';
export function home() {
    return `<section class="hero">
<div class="hero-copy">
<p class="eyebrow">
<span class="signal-dot"></span> ${s.copyTheCampusLooksOutForYou}</p>
${homeHeadline()}
<p>${s.copyAFamiliarPlaceASmallDetailSomeoneWhoCares}<br>${s.copyLetSFindAWayBackToWhatS}</p>
<form id="home-search" class="hero-search">
<label class="sr-only" for="home-q">${s.copySearchPlacesAndPublicDetails}</label>${icon('pin')}<input id="home-q" name="q" placeholder="${s.copyStartWithAPlaceOrAnItem}" autocomplete="off">
<button class="icon-button" aria-label="${s.copySearch}">${icon('search')}</button></form>
<div class="toolbar">${btn(s.copyILostSomething + ' ' + icon('arrow'), 'report-lost', '', 'primary')}${btn(s.copyIFoundSomething, 'report-found')}</div>
<p class="small muted home-welcome" lang="bn">${s.homeBanglaWelcome}</p>
${homeActivity()}</div>
${explorerHighlights()}</section>
<section>
<div class="section-head">
<div>
<p class="eyebrow">${s.copyTheCampusNoticeboard}</p>
<h2>${s.copySomeoneMightBeLookingForThis}</h2></div>${link(s.copyAllReports + ' ' + icon('arrow'), 'reports', 'ghost')}</div>
<div class="report-grid">${state.items.slice(0, 4).map(card).join('') || empty(s.copyRoomForYourFirstReport, s.copyAFewPublicDetailsCouldHelpSomeoneFindTheir, link(s.report, 'report', 'primary'))}</div></section>
<section class="how-section">
<div>
<p class="eyebrow">${s.copyALittleHelpGoesALongWay}</p>
<h2>${s.copyHowALeadBecomes}<br>${s.copyARecovery}</h2>
<p class="muted">${s.copyTechnologyFindsAConnection}<br>${s.copyPeopleMakeTheDecision}</p>${link(s.shellHow, 'how', 'ghost')}</div>
<ol class="recovery-steps">${[['01', s.copyLeaveASignalText, s.copyShareWhatWhereAndWhenKeepIdentifyingDetailsPrivate], ['02', s.copyFindAFamiliarDetail, s.copyComparePossibleMatchesOneSmallClueAtATime], ['03', s.copyMakeSureItSYours, s.copyAnswerAPrivateQuestionAPersonChecksTheProof], ['04', s.copyBringItHomeText, s.copyMeetSafelyShareYourPickupCodeAndMarkIt]].map(([n, t, c]) => `<li>
<span class="step-number">${n}</span>
<h3>${t}</h3>
<p>${c}</p></li>`).join('')}</ol></section>
<section>
<div class="section-head">
<div>
<p class="eyebrow">${s.copySmallActsRealConnections}</p>
<h2>${s.copyACampusThatCares}</h2></div>${link(s.copyExplorePlaces, 'places', 'ghost')}</div>
<div class="activity-list">${state.items.slice(0, 3).map(r => `<a class="activity-row" href="#detail/${encodeURIComponent(r.id)}">${chip(r)}<strong>${text(r.title)}</strong>
<span>${esc(localizeValue(r.zone || s.copyCampusCommunity))}</span>
<time>${date(r.createdAt)}</time>${icon('arrow')}</a>`).join('') || `<p class="muted">${s.copyYourCommunitySUpdatesWillAppearHere}</p>`}</div></section>`;
}
export function reports() {
    return heading(s.copyTheCampusNoticeboard, s.copyBrowseReports, s.copySearchInEnglishবলOrBanglishKeepAn) + `<form id="feed-form">
<div class="toolbar feed-search">
<label class="sr-only" for="feed-q">${s.copySearchReports}</label>
<input id="feed-q" name="q" type="search" placeholder="${s.copyAGreyBagKeysAFamiliarDetail}">
<button class="button primary">${icon('search')} ${s.copySearch}</button>${btn(s.copyFilters + ' ' + icon('filter'), 'filters')}</div>
<div class="tabs" aria-label="${s.copyReportType}">${['ALL', 'LOST', 'FOUND'].map((t, i) => `<button type="button" data-action="feed-type" data-id="${t}" aria-pressed="${!i}">${t === 'ALL' ? s.copyAllReports : t === 'LOST' ? s.lost : s.found}</button>`).join('')}</div>
<input type="hidden" name="type" value="ALL">
<div id="feed-filters" class="form-grid filter-panel" hidden>
<label>${s.copyCategory}<select name="category">
<option value="ALL">${s.copyAllCategories}</option>${s.categories.map((c, i) => `<option value="${esc(englishStrings.categories[i])}">${c}</option>`).join('')}</select></label>
<label>${s.copyPlace}<select name="zone">
<option value="ALL">${s.copyAllPlaces}</option>${[...new Set([...englishStrings.zones, ...state.items.map(r => r.zone)])].filter(Boolean).map(c => `<option value="${esc(c)}">${esc(localizeValue(c))}</option>`).join('')}</select></label>
<label>${s.copyColour}<input name="colour" placeholder="${s.copyAnyColour}"></label>
<label>${s.copySince}<input type="date" name="since"></label>
<label>${s.copySort}<select name="sort">
<option value="newest">${s.copyNewestFirst}</option>
<option value="oldest">${s.copyOldestFirst}</option></select></label></div></form>
<div id="feed-applied" class="applied-filters" role="group" aria-label="${s.polishActiveFilters}" hidden></div>
<div class="section-head">
<p id="feed-count" class="muted small"></p>${btn(s.copySaveThisSearch, 'save-search', '', 'ghost')}</div>
<div id="feed-results" class="report-grid"></div>
<div class="load-more">${btn(s.copyShowMore, 'more')}</div>`;
}
let limit = 12;
let feedRequest = 0;
const feedDefaults = { q: '', type: 'ALL', category: 'ALL', zone: 'ALL', colour: '', since: '', sort: 'newest' };
export function rememberFeed() {
    const form = $('feed-form');
    if (form) state.feed = { values: Object.fromEntries(new FormData(form)), limit, expanded: !$('feed-filters').hidden, scroll: window.scrollY };
}
export function restoreFeed() {
    const form = $('feed-form'), pending = state.pendingSearch;
    const saved = pending ? { values: pending, limit: 12, scroll: 0 } : state.feed;
    limit = saved?.limit || 12;
    for (const [key, fallback] of Object.entries(feedDefaults)) form.elements.namedItem(key).value = saved?.values[key] || fallback;
    const expanded = saved?.expanded ?? ['category', 'zone', 'colour', 'since', 'sort'].some(key => form.elements.namedItem(key).value !== feedDefaults[key]);
    $('feed-filters').hidden = !expanded;
    form.querySelector('[data-action=filters]').setAttribute('aria-expanded', String(expanded));
    form.querySelectorAll('[data-action=feed-type]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.id === form.elements.type.value)));
    state.pendingSearch = null;
    return saved?.scroll || 0;
}
export async function clearFeedFilter(key) {
    const form = $('feed-form');
    for (const name of key === 'all' ? Object.keys(feedDefaults) : [key]) {
        if (Object.hasOwn(feedDefaults, name)) form.elements.namedItem(name).value = feedDefaults[name];
    }
    form.querySelectorAll('[data-action=feed-type]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.id === form.elements.type.value)));
    await filterFeed();
}
export async function filterFeed(more = false, initial = false) {
    const request = ++feedRequest;
    if (more)
        limit += 12;
    else if (!initial)
        limit = 12;
    const f = $('feed-form');
    if (!f)
        return;
    const data = Object.fromEntries(new FormData(f)), params = new URLSearchParams(data);
    const unfiltered = !data.q && !data.colour && !data.since && data.sort === 'newest' && ['type', 'category', 'zone'].every(key => data[key] === 'ALL');
    const result = initial && unfiltered ? { items: state.items } : await api('/api/items?' + params);
    if (!f.isConnected || request !== feedRequest)
        return;
    const list = result.items.filter(r => (!data.colour || `${r.title} ${r.description}`.toLowerCase().includes(data.colour.toLowerCase())) && (!data.since || (r.occurredAt || r.createdAt) >= Date.parse(data.since + 'T00:00:00+06:00')));
    const labels = { q: s.copySearch, type: s.copyReportType, category: s.copyCategory, zone: s.copyPlace, colour: s.copyColour, since: s.copySince, sort: s.copySort };
    const active = Object.keys(feedDefaults).filter(key => data[key] && data[key] !== feedDefaults[key]);
    const applied = $('feed-applied');
    applied.hidden = !active.length;
    applied.innerHTML = active.map(key => {
        const value = key === 'type' ? (data[key] === 'LOST' ? s.lost : s.found) : key === 'sort' ? s.copyOldestFirst : key === 'since' ? new Intl.DateTimeFormat(getLanguage() === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Dhaka' }).format(new Date(data[key] + 'T00:00:00+06:00')) : localizeValue(data[key]);
        return btn(`<span class="sr-only">${s.polishRemoveFilter}: </span>${esc(labels[key])}: ${esc(value)} ${icon('close', 16)}`, 'clear-feed-filter', key, 'ghost');
    }).join('') + (active.length ? btn(s.polishClearFilters, 'clear-feed-filter', 'all', 'ghost') : '');
    $('feed-results').innerHTML = list.slice(0, limit).map(card).join('') || empty(s.copyNoFamiliarDetailsYet, s.copyTryABroaderSearchOrLeaveAReportSo, link(s.report, 'report', 'primary'));
    $('feed-count').textContent = `${number(list.length)} ${list.length === 1 ? s.copyReport : s.copyReports} ${s.copyPublicDetailsOnly}`;
    document.querySelector('[data-action=more]').hidden = list.length <= limit;
}
export async function detail(id) {
    const [{ item: r }, { sightings }, watched] = await Promise.all([api('/api/items/' + encodeURIComponent(id)), api('/api/ui/items/' + encodeURIComponent(id) + '/sightings'), state.user ? api('/api/watchlists') : null]);
    state.detail = r;
    state.detailWatching = Boolean(watched?.watchlists.some(row => row.itemId === r.id && row.active));
    return heading(s.copyASmallSignal, text(r.title)) + `<div class="detail-layout">
${itemGallery(r)}
<section class="card detail-facts" aria-label="${esc(s.polishReportDetails)}">${chip(r)}
<p>${text(r.description)}</p>
<div class="toolbar detail-actions">${r.type === 'FOUND' && r.status === 'OPEN' && !r.isOwn ? btn(s.copyThisMightBeMine, 'claim', r.id, 'primary') : ''}${r.type === 'LOST' && r.status === 'OPEN' ? btn(s.copyAddASighting, 'sighting', r.id) : ''}${state.user ? !r.isOwn ? `<button type="button" class="button secondary" data-action="watch" data-id="${esc(r.id)}" aria-pressed="${state.detailWatching}">${state.detailWatching ? s.polishWatching : s.copyWatchThisReport}</button>` : '' : btn(s.copySignInForUpdates, 'auth')}${r.canEdit ? link(s.copyEditReport, 'edit/' + encodeURIComponent(id), 'ghost') : ''}${r.isOwn && r.status === 'OPEN' ? btn(s.copyWithdrawReport, 'withdraw', r.id, 'ghost') : ''}</div>
<p class="privacy-note">${icon('shield')} ${s.copyOwnershipProofIsAlwaysSharedPrivately}</p>
<dl>
<dt>${s.postedBy}</dt>
<dd>${reporterLabel(r, true)}</dd>
<dt>${s.copyPlace}</dt>
<dd>${esc(localizeValue(r.zone || s.copyCampusCommunity))}${r.publicSubplace ? ' · ' + esc(r.publicSubplace) : ''}</dd>
<dt>${s.copyWhen}</dt>
<dd>${date(r.occurredAt || r.createdAt)}</dd>
<dt>${s.copyCategory}</dt>
<dd>${esc(localizeValue(r.category || s.copyOther))}</dd>
<dt>${s.copySafeKeeping}</dt>
<dd>${r.custody === 'DESK' ? s.copyHeldAtTheDesk : s.copyHeldByFinder}</dd></dl></section></div>
<section>
<h2>${s.copyEveryStepBringsItCloser}</h2>${timeline(r.step)}<p class="muted">${s.statuses[r.status] || s.copyACommunityLead}</p></section><section id="report-sightings"><h2>${s.pages.sightingsTitle}</h2><p class="small muted">${s.pages.sightingsHint}</p>${sightings.map(n => `<article class="card"><p>${text(n.text)}</p><time class="small muted">${date(Number(n.createdAt))}</time></article>`).join('') || `<p class="muted">${s.pages.sightingsEmpty}</p>`}</section>`;
}
function itemPhotos(item) {
    return item.publicImageUrls?.length ? item.publicImageUrls : item.publicImageUrl ? [item.publicImageUrl] : [];
}
function photoPosition(index, count) {
    return s.itemPhotoCount.replace('{index}', number(index + 1)).replace('{count}', number(count));
}
function itemGallery(item) {
    const photos = itemPhotos(item);
    if (!photos.length) return `<figure class="detail-media"><div class="detail-art report-art">${art(item, true)}</div></figure>`;
    return `<figure class="detail-media item-gallery" data-index="0" aria-label="${s.itemPhotos}">
<button type="button" class="detail-art report-art gallery-open" data-action="open-photo" aria-label="${s.enlargePhoto}"><img id="gallery-image" src="${esc(photos[0])}" alt="${esc(item.title)} — ${photoPosition(0, photos.length)}" width="800" height="600"></button>
<figcaption><p id="gallery-count" class="small muted" aria-live="polite">${photoPosition(0, photos.length)}</p>${photos.length > 1 ? `<div class="gallery-thumbnails" role="group" aria-label="${s.itemPhotos}">${photos.map((url, index) => `<button type="button" class="gallery-thumbnail" data-action="select-photo" data-id="${index}" aria-label="${s.viewPhoto} ${number(index + 1)}" aria-pressed="${index === 0}"><img src="${esc(url)}" alt="" width="96" height="72" loading="lazy"></button>`).join('')}</div>` : ''}<p class="small muted">${s.enlargePhotoHint}</p></figcaption></figure>`;
}
export function selectPhoto(value) {
    const gallery = document.querySelector('.item-gallery');
    if (!gallery) return;
    const photos = itemPhotos(state.detail), index = ((Number(value) % photos.length) + photos.length) % photos.length;
    if (!Number.isInteger(index)) return;
    gallery.dataset.index = index;
    $('gallery-image').src = photos[index];
    $('gallery-image').alt = `${state.detail.title} — ${photoPosition(index, photos.length)}`;
    $('gallery-count').textContent = photoPosition(index, photos.length);
    gallery.querySelectorAll('.gallery-thumbnail').forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.id) === index)));
    const viewer = document.querySelector('.photo-viewer');
    if (viewer) {
        viewer.querySelector('img').src = photos[index];
        viewer.querySelector('img').alt = $('gallery-image').alt;
        viewer.querySelector('[role=status]').textContent = photoPosition(index, photos.length);
        viewer.querySelector('[data-direction=previous]').dataset.id = index - 1;
        viewer.querySelector('[data-direction=next]').dataset.id = index + 1;
    }
}
export function openPhoto() {
    const gallery = document.querySelector('.item-gallery');
    if (!gallery) return;
    const photos = itemPhotos(state.detail), index = Number(gallery.dataset.index);
    modal(text(state.detail.title), `<div class="photo-viewer"><img class="photo-lightbox" src="${esc(photos[index])}" alt="${esc($('gallery-image').alt)}" width="800" height="600"><div class="toolbar"><button type="button" class="button secondary" data-action="select-photo" data-direction="previous" data-id="${index - 1}"${photos.length === 1 ? ' hidden' : ''}>${s.previousPhoto}</button><span role="status">${photoPosition(index, photos.length)}</span><button type="button" class="button secondary" data-action="select-photo" data-direction="next" data-id="${index + 1}"${photos.length === 1 ? ' hidden' : ''}>${s.nextPhoto}</button></div></div>`);
}
const isStrongMatch = m => Boolean(m.distinctive && m.band === englishStrings.strong);
function matchSignals(m) {
    const lost = m.lostReport, found = m.foundCandidate;
    const same = key => lost[key] && found[key] && lost[key].toLowerCase() === found[key].toLowerCase();
    const signals = [
        same('category') && `${s.copyCategory}: ${localizeValue(lost.category)}`,
        same('zone') && `${s.copyPlace}: ${localizeValue(lost.zone)}`,
        lost.occurredAt && found.occurredAt && Math.abs(lost.occurredAt - found.occurredAt) < 172800000 && s.matchCloseInTime,
        m.distinctive && s.matchDistinctiveDetail,
    ].filter(Boolean);
    return signals.length ? `<div class="match-signals">${signals.map(label => `<span class="chip found">${icon('check', 16)} ${esc(label)}</span>`).join('')}</div>` : '';
}
function matchDifferences(m) {
    const fields = m.evidence?.fields || ['category', 'zone'].map(key => ({ key, lost: m.lostReport[key], found: m.foundCandidate[key] }));
    const differences = fields.filter(field => ['category', 'zone'].includes(field.key) && field.lost && field.found && field.lost.toLowerCase() !== field.found.toLowerCase())
        .map(field => `${field.key === 'zone' ? s.copyPlace : s.copyCategory}: ${s.matchDifferencePair.replace('{lost}', localizeValue(field.lost)).replace('{found}', localizeValue(field.found))}`);
    return differences.length ? `<p class="small muted match-differences">${esc(s.matchDiffers)} ${esc(differences.join('; '))}</p>` : '';
}
function matchTimeGap(m) {
    const times = [m.lostReport.occurredAt, m.foundCandidate.occurredAt];
    if (!times.every(time => typeof time === 'number' && time > 0 && Number.isFinite(new Date(time).getTime())))
        return '';
    const delta = times[1] - times[0], elapsed = Math.abs(delta);
    let label = s.matchTimeNearlySame;
    if (elapsed >= 60000) {
        const [unit, divisor] = elapsed >= 86400000 ? ['Day', 86400000] : elapsed >= 3600000 ? ['Hour', 3600000] : ['Minute', 60000];
        const count = Math.floor(elapsed / divisor);
        const locale = getLanguage() === 'bn' ? 'bn-BD' : 'en-GB';
        const plural = new Intl.PluralRules(locale).select(count) === 'one' ? 'One' : 'Other';
        const gap = s[`matchTime${unit}${plural}`].replace('{count}', new Intl.NumberFormat(locale).format(count));
        label = (delta > 0 ? s.matchTimeAfter : s.matchTimeBefore).replace('{gap}', gap);
    }
    return `<p class="small muted match-time-gap">${esc(label)}</p>`;
}
function matchReason(reason) {
    const keys = {
        'The public descriptions have details in common.': 'matchReasonDescriptions',
        'Both reports describe the same kind of item.': 'matchReasonCategory',
        'Both reports are from the same place.': 'matchReasonPlace',
        'The reported times are close together.': 'matchReasonTime',
        'The reports share a distinctive public detail.': 'matchReasonDistinctive',
    };
    return s[keys[reason]] || reason;
}
export async function matches() {
    if (!state.user)
        return gated();
    const { matches: rows } = await api('/api/items/matches');
    state.matches = rows;
    state.matchesLastChecked = Date.now();
    state.matchFilter = 'all';
    const strongCount = rows.filter(isStrongMatch).length;
    return (state.demo ? `<div class="banner matches-demo-banner">${s.matchDemoPreview}</div>` : '') + heading(s.copyALeadNotAPromise, s.copyPossibleMatches, s.copyTheseConnectionsInvolveYourReportsCompareTheDetailsThen) + `<div class="section-head matches-toolbar">
<div class="match-controls"><span class="chip found">${number(rows.length)} ${rows.length === 1 ? s.copyMatch : s.copyMatches}</span>
<div class="match-filters" role="group" aria-label="${s.matchFilterLabel}">${[['all', s.matchAll, rows.length], ['strong', s.matchStrong, strongCount], ['possible', s.matchPossible, rows.length - strongCount]].map(([value, label, count]) => `<button type="button" class="chip" data-action="match-filter" data-id="${value}" aria-pressed="${value === 'all'}">${label} (${number(count)})</button>`).join('')}</div></div><div class="match-refresh">${btn(s.copyCheckForUpdates, 'rescore')}<span class="small muted" id="matches-last-checked">${lastChecked()}</span></div></div><div id="match-results" aria-live="polite">${matchResults()}</div>`;
}
function lastChecked() {
    const elapsed = Math.max(0, Date.now() - state.matchesLastChecked);
    const [unit, divisor] = elapsed >= 86400000 ? ['day', 86400000] : elapsed >= 3600000 ? ['hour', 3600000] : ['minute', 60000];
    const locale = getLanguage() === 'bn' ? 'bn-BD' : 'en-GB';
    const relative = elapsed < 60000 ? s.matchJustNow : new Intl.RelativeTimeFormat(locale, { style: 'short', numeric: 'always' }).format(-Math.floor(elapsed / divisor), unit);
    return s.matchLastChecked.replace('{time}', `<time datetime="${new Date(state.matchesLastChecked).toISOString()}">${esc(relative)}</time>`);
}
export function mountMatches() {
    if (!$('matches-last-checked'))
        return;
    const timer = setInterval(() => {
        $('matches-last-checked').innerHTML = lastChecked();
    }, 30000);
    return () => clearInterval(timer);
}
function matchResults() {
    const rows = [...state.matches].sort((a, b) => Number(isStrongMatch(b)) - Number(isStrongMatch(a)))
        .filter(m => state.matchFilter === 'all' || isStrongMatch(m) === (state.matchFilter === 'strong'));
    return rows.map(m => matchCard(m, state.matches.indexOf(m))).join('') || (state.matches.length ? empty(s.matchFilterEmpty, s.matchFilterEmptyHint, btn(s.matchAll, 'match-filter', 'all')) : empty(s.copyNoLeadsJustYet, s.copyWeLlKeepYourReportsConnectedToNewPossibilities));
}
export function filterMatches(value) {
    state.matchFilter = value;
    document.querySelectorAll('.match-filters button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.id === value)));
    $('match-results').innerHTML = matchResults();
}
function matchCard(m, i) {
    return `<article class="lead-card" data-match-id="${esc(m.id)}">
<div class="section-head">
<div>
<p class="eyebrow">${s.copyConnection} ${number(i + 1)}</p>
<h2>${isStrongMatch(m) ? s.strong : s.possible}</h2></div>
<div class="strength-meter" data-strength="${isStrongMatch(m) ? 'strong' : 'possible'}" role="img" aria-label="${isStrongMatch(m) ? s.matchStrengthStrong : s.matchStrengthPossible}">${[0, 1, 2].map(index => `<span data-filled="${index < (isStrongMatch(m) ? 3 : 2)}" aria-hidden="true"></span>`).join('')}</div></div>
<div class="compare-grid">${[m.lostReport, m.foundCandidate].map(r => `<div>${card(r, 'matches')}<details class="match-description"><summary>${s.polishReadDescription}</summary><p class="small">${text(r.description)}</p></details></div>`).join(`<span class="connection-badge" role="img" aria-label="${s.matchConnectedReports}">${icon('match', 16)}</span>`)}</div>
${matchSignals(m)}
${matchDifferences(m)}
${matchTimeGap(m)}
<div class="toolbar">${!m.foundCandidate.isOwn ? btn(s.copyStartAClaim, 'claim', m.foundCandidate.id, 'primary') : link(s.copyReviewMyRecovery, 'recovery', 'primary')}${btn(s.copyNotMine, 'dismiss', m.id, 'ghost')}</div>${!m.foundCandidate.isOwn ? `<p class="small muted claim-helper">${s.matchClaimHelper}</p>` : ''}
<details>
<summary>${s.copyHowThisWasRanked}</summary>
<p>${s.rankNote}</p>
${['category', 'zone'].filter(key => m.lostReport[key]?.toLowerCase() !== m.foundCandidate[key]?.toLowerCase()).map(key => `<p>${key === 'zone' ? s.copyPlace : s.copyCategory}: ${esc(localizeValue(m.lostReport[key] || s.copyNotShared))} / ${esc(localizeValue(m.foundCandidate[key] || s.copyNotShared))}</p>`).join('')}
${(m.plainReasons || []).map(reason => `<p>${esc(matchReason(reason))}</p>`).join('')}
<p>${s.copySimilarity} ${number(Math.min(m.score, 99))}. ${s.copyRankingExplanation}</p></details></article>`;
}

export async function claim(id, lostItemId = '', opener) {
    if (!state.user) {
        location.hash = 'signin';
        return;
    }
    const generation = state.generation;
    const question = await api('/api/items/' + encodeURIComponent(id) + '/claim-question');
    if (generation !== state.generation) return;
    const lost = state.items.filter(r => r.type === 'LOST' && r.isOwn && !['RETURNED', 'WITHDRAWN'].includes(r.status));
    modal(s.copyADetailOnlyYouWouldKnow, lost.length ? `<p class="privacy-note">${icon('shield')} ${s.privacy}</p>
<form id="claim-form">
<input type="hidden" name="itemId" value="${esc(id)}">
<label>${s.copyYourLostReport}<select name="lostItemId" required>${lost.map(r => `<option value="${esc(r.id)}"${r.id === lostItemId ? ' selected' : ''}>${esc(r.title)}</option>`).join('')}</select></label>
<label>${esc(question.question)}<textarea name="proofText" minlength="3" maxlength="1000" required rows="4" placeholder="${s.copyShareAHiddenMarkOrSomethingInside}"></textarea></label>
<p class="small muted">${s.copyNeverShareYourPasswordFullIDNumberOrBank}</p>
<p class="form-error" role="alert"></p>
<button class="button primary">${s.copySendPrivateProof} ${icon('arrow')}</button></form>` : empty(s.copyFirstTellUsWhatYouLost, s.copyLinkYourOwnLostReportSoBothItemsCan, link(s.copyReportMyLoss, 'report-claim/' + encodeURIComponent(id), 'primary')), opener);
}
