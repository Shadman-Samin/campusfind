// The unified hash router owns the shell and page lifecycle.
// Each page receives the same account and campus report state.
// Async renders use a generation guard to prevent stale navigation.
import { state, $, api, icon, esc, s, btn, refresh, toast } from './core.js';
import * as pages from './pages.js';
import * as wizard from './wizard.js';
import * as places from './places.js';
import * as recovery from './recovery.js';
import * as account from './account.js';
import { installEvents } from './events.js';
import { presenter } from './presenter.js';
import { applyStrings, getLanguage } from './strings.js';
import { mountHome } from './home.js';
window.beaconIcon = icon;
let disposeVenue, disposeHome, disposeMatches;
export async function render() {
    const generation = ++state.generation;
    pages.rememberFeed();
    let scrollTop = 0;
    disposeMatches?.();
    disposeMatches = null;
    disposeVenue?.();
    disposeVenue = null;
    disposeHome?.();
    disposeHome = null;
    let [name, id = ''] = location.hash.slice(1).split('/');
    name = ({ activity: 'recovery', architecture: 'how', 'report-form': 'report', feed: 'reports' })[name] || name || 'home';
    id = decodeURIComponent(id);
    const section = name === 'detail' ? (['home', 'reports', 'places', 'matches', 'recovery'].includes(state.navSection) ? state.navSection : state.detailNavSection || 'reports')
        : ({ place: 'places', explorer: 'places', edit: 'reports', 'report-claim': 'report', saved: 'profile', inbox: 'profile', desk: 'profile', signin: 'profile' })[name] || name;
    if (name === 'detail') state.detailNavSection = section;
    state.navSection = section;
    state.view = name;
    state.id = id;
    document.querySelectorAll('[data-nav],.bottom-nav .report-tab').forEach(a => {
        const current = a.closest('.bottom-nav') && section === 'recovery' ? 'profile' : section;
        const active = (a.dataset.nav || 'report') === current;
        a.classList.toggle('active', active);
        if (active)
            a.setAttribute('aria-current', (a.dataset.nav || 'report') === name ? 'page' : 'location');
        else
            a.removeAttribute('aria-current');
    });
    document.querySelectorAll('.account-menu').forEach(d => d.open = false);
    $('modal').open && $('modal').close();
    const screen = $('screen');
    screen.setAttribute('aria-busy', 'true');
    screen.innerHTML = `<div class="skeleton" role="status">
<div></div>
<div></div>
<div></div>
<p>${s.loading}</p></div>`;
    wizard.dispose();
    try {
        let html;
        if (['report', 'report-claim', 'edit'].includes(name) && !state.user) {
            state.returnTo = name + (id ? '/' + id : '');
            html = account.auth();
        }
        else
            switch (name) {
                case 'home':
                    html = pages.home();
                    break;
                case 'reports':
                    html = pages.reports();
                    break;
                case 'detail':
                    html = await pages.detail(id);
                    break;
                case 'places':
                    html = places.places();
                    break;
                case 'place':
                    html = await places.place(id);
                    break;
                case 'explorer':
                    html = await places.explorer(id);
                    break;
                case 'report':
                case 'report-claim':
                case 'edit':
                    html = await wizard.wizard(name === 'edit' ? id : null, name === 'report' ? id : '', name === 'report-claim' ? id : '');
                    break;
                case 'matches':
                    html = await pages.matches();
                    break;
                case 'recovery':
                    html = await recovery.recovery();
                    break;
                case 'profile':
                    html = await account.profile();
                    break;
                case 'saved':
                    html = await account.saved();
                    break;
                case 'inbox':
                    html = await account.inbox();
                    break;
                case 'desk':
                    html = await account.desk();
                    break;
                case 'signin':
                    html = account.auth();
                    break;
                case 'how':
                    html = account.how();
                    break;
                default: html = account.notFound();
            }
        if (generation !== state.generation)
            return;
        screen.innerHTML = html;
        if (name === 'home') disposeHome = mountHome();
        if (name === 'matches') disposeMatches = pages.mountMatches();
        if (name === 'reports') {
            scrollTop = pages.restoreFeed();
            await pages.filterFeed(false, true);
        }
        if (['report', 'report-claim', 'edit'].includes(name) && state.user)
            wizard.mountWizard();
        if (name === 'explorer')
            disposeVenue = await places.mountVenue(id);
        if (name === 'recovery')
            recovery.countdown();
        account.afterRender();
        if (name === 'detail' && state.pendingClaim?.itemId === id) {
            const pending = state.pendingClaim;
            state.pendingClaim = null;
            await pages.claim(id, pending.lostItemId).catch(error => toast(error.message));
        }
    }
    catch (error) {
        if (generation !== state.generation)
            return;
        screen.innerHTML = `<div class="empty">
<h1>${s.copyWeLostTheThread}</h1>
<p>${esc(error.message)}</p>${btn(s.retry, 'retry', '', 'primary')}</div>`;
        screen.setAttribute('aria-busy', 'false');
    }
    if (generation !== state.generation) return;
    window.scrollTo(0, scrollTop);
    screen.setAttribute('aria-busy', 'false');
    if (!$('modal').open) $('content').focus({ preventScroll: true });
}
export function navigate(hash) {
    if (location.hash === '#' + hash)
        return render();
    location.hash = hash;
}
applyStrings();
function languageState() {
    const button = $('language');
    const bangla = getLanguage() === 'bn';
    button.textContent = bangla ? 'English' : 'বাংলা';
    button.setAttribute('aria-label', bangla ? 'ইংরেজিতে দেখুন' : 'বাংলায় দেখুন');
}
languageState();
document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));
function themeState() {
    const dark = document.documentElement.dataset.theme === 'dark';
    $('theme').innerHTML = icon(dark ? 'sun' : 'moon');
    $('theme').setAttribute('aria-label', dark ? s.useLightTheme : s.shellUseDarkTheme);
    $('theme').setAttribute('aria-pressed', String(dark));
}
installEvents({ render, navigate, themeState, languageState });
document.addEventListener('click', event => {
    const a = event.target.closest('a[href^="#"]');
    if (a && a.getAttribute('href') === location.hash && a.getAttribute('href') !== '#content') {
        event.preventDefault();
        render();
    }
});
window.addEventListener('hashchange', render);
window.addEventListener('offline', () => toast(s.copyYouReOfflineReconnectToSaveChanges));
setInterval(recovery.countdown, 1000);
await refresh().catch(() => toast(s.copyConnectionIsTakingAMomentPleaseTryAgain));
themeState();
presenter();
await render();
