// The place directory and each local 3D explorer read the same campus records.
import { state, $, api, esc, icon, heading, link, card, empty, s, localizeValue, number } from './core.js';

function placeArtwork(place, variant = 'hero') {
    const wrapper = variant === 'row' ? 'place-row-art' : 'hero-place-art';
    const assets = { diu: '/places/diu-preview.webp', bashundhara: '/places/bashundhara.jpg', hospital: '/places/hospital.jpg' };
    const src = assets[place.id] || (place.category === 'Metro' ? '/icons/dmtcl.svg' : '');
    if (src) return `<span class="${wrapper} ${place.id === 'diu' || src.includes('/icons/') ? 'place-logo' : 'place-photo'}" aria-hidden="true"><img src="${src}" alt="" width="64" height="64" loading="lazy"></span>`;
    return `<span class="place-symbol">${icon(place.category === 'Metro' ? 'route' : 'pin', 20)}</span>`;
}

export function explorerHighlights() {
    const places = [...state.places].sort((a, b) => b.reportCount - a.reportCount).slice(0, 4);
    const numbers = new Intl.NumberFormat(document.documentElement.lang);
    return `<div class="hero-map"><div class="section-head"><div><p class="eyebrow">${s.copyExplorePlaces}</p><h2>${s.copyFindThePlaceBehindTheDetail}</h2></div>${link(s.copyAllPlaces, 'places', 'ghost')}</div><div class="hero-place-links">${places.map(p => `<a href="#explorer/${encodeURIComponent(p.id)}">${placeArtwork(p)}<span><strong>${esc(localizeValue(p.name))}</strong><small>${esc(localizeValue(p.category))} · ${esc(localizeValue(p.area))}</small>${p.counts?.found > 0 ? `<span class="home-found-count">${esc((p.counts.found === 1 ? s.homeMotion.foundReportSingular : s.homeMotion.foundReportPlural).replace('{count}', numbers.format(p.counts.found)))}</span>` : ''}</span>${icon('arrow')}</a>`).join('')}</div><p class="map-note">${s.copy3DExplorer}</p></div>`;
}

export function places() {
    const ranked = [...state.places].sort((a, b) => b.reportCount - a.reportCount);
    return heading(s.copyEveryPlaceHoldsAPossibility, s.shellPlaces, s.copyFromCampusPathsToCityStations)
        + `<section><div class="section-head"><h2>${s.copyFollowTheActivity}</h2><span class="muted small">${s.copyPlacesWithReportsFirst}</span></div><div class="place-list">${ranked.map(p => `<article class="place-row"><a class="place-row-main" href="#place/${encodeURIComponent(p.id)}">${placeArtwork(p, 'row')}<span class="place-row-copy"><p class="eyebrow">${esc(localizeValue(p.category))} · ${esc(localizeValue(p.area))}</p><h3>${esc(localizeValue(p.name))}</h3><p class="small muted">${p.reportCount ? `${number(p.reportCount)} ${s.copyCommunityReports}` : s.copyBeTheFirstToLeaveASignal}</p></span></a>${p.has_zones ? link(`${s.copyExploreThisPlace} ${icon('arrow')}`, `explorer/${p.id}`, 'ghost') : ''}</article>`).join('')}</div></section>`;
}

export async function place(id) {
    const { place: p, reports } = await api('/api/ui/places/' + encodeURIComponent(id) + '/activity');
    return heading(esc(localizeValue(p.category)), esc(localizeValue(p.name)), s.copyCommunityListedPlaceNoOfficialPartnershipIs)
        + `<div class="toolbar">${state.places.find(x => x.id === p.id)?.has_zones ? link(s.copyExploreThisPlace + icon('arrow'), 'explorer/' + p.id, 'primary') : ''}${link(s.report, 'report/' + p.id)}${link(s.copyAllPlaces, 'places', 'ghost')}</div><section><div class="section-head"><h2>${s.copySignalsFromHere}</h2><span class="small muted">${number(reports.length)} ${s.copyReports}</span></div><div class="report-grid">${reports.map(card).join('') || empty(s.copyAQuietCornerForNow, s.copyLeaveAReportAtThisPlaceAnd, link(s.report, 'report/' + p.id, 'primary'))}</div></section>`;
}

export async function explorer(id) {
    return heading(s.copyFindThePlaceBehindTheDetail, s.copyAClearerViewOfWhere, s.copyChooseAnAreaToSeeReportsNearby) + `<div id="venue-root"></div>`;
}

export async function mountVenue(id) {
    const { mountExplorer } = await import('/explorer.js');
    return mountExplorer($('venue-root'), { placeId: id, venues: state.places.filter(p => p.has_zones), api: url => url === '/matches' ? Promise.resolve({ matches: [] }) : api('/api/ui' + url), onReport: r => { location.hash = 'detail/' + encodeURIComponent(typeof r === 'string' ? r : r.id); }, onPlace: p => location.hash = 'place/' + p, onVenue: p => location.hash = 'explorer/' + p, onNewReport: (placeId, zoneId) => location.hash = 'report/' + encodeURIComponent(placeId + (zoneId && zoneId !== 'unspecified' ? '~' + zoneId : '')), onMatch: () => location.hash = 'matches' });
}
