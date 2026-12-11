// Shared request, formatting and rendering helpers for every page.
// The campus item and claim APIs remain the source of truth.
// No private answer or pickup code is stored in browser storage.
import { icon, illustration } from './art.js';
import { strings as s, englishStrings, getLanguage, localizeValue } from './strings.js';
export { icon, illustration, s, englishStrings, localizeValue };
export const $ = id => document.getElementById(id);
export const state = { user: null, demo: false, items: [], places: [], view: 'home', id: '', reportType: 'LOST', returnTo: '', generation: 0 };
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const text = value => `<span${/[\u0980-\u09ff]/.test(value || '') ? " lang=\"bn\"" : ''}>${esc(value)}</span>`;
export const number = value => new Intl.NumberFormat(getLanguage() === 'bn' ? 'bn-BD' : 'en-GB', { useGrouping: false }).format(value);
export async function api(url, body, method) {
    const response = await fetch(url, { credentials: 'same-origin', ...(body !== undefined ? { method: method || 'POST', ...(body instanceof FormData ? { body } : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) } : method ? { method } : {}) });
    const data = await response.json();
    if (!response.ok)
        throw Error(data.error || s.copyWeCouldNotSaveThatPleaseTry);
    return data;
}
export function date(time) {
    if (!time)
        return s.copyTimeNotShared;
    const d = new Date(time);
    if (!Number.isFinite(d.getTime()))
        return s.copyTimeNotShared;
    const now = new Date();
    const locale = getLanguage() === 'bn' ? 'bn-BD' : 'en-GB';
    const day = x => new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(x);
    const clock = new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Dhaka', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
    return day(d) === day(now) ? `${s.copyToday} ${clock}` : `${new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric' }).format(d)}, ${clock}`;
}
export const btn = (label, action, id = '', kind = 'secondary') => `<button type="button" class="button ${kind}" data-action="${action}" data-id="${esc(id)}">${label}</button>`;
export const link = (label, route, kind = 'secondary') => `<a class="button ${kind}" href="#${esc(route)}">${label}</a>`;
export const heading = (over, title, copy = '') => `<header class="page-heading"><p class="eyebrow">${over}</p><h1>${title}</h1>${copy ? `<p class="muted">${copy}</p>` : ''}</header>`;
export const empty = (title, copy, action = link(s.copyBrowseReports, 'reports')) => `<div class="empty">${illustration('other')}<h2>${title}</h2><p>${copy}</p>${action}</div>`;
export function chip(item) { const status = item.status === 'RETURNED' ? 'returned' : item.type?.toLowerCase() || 'match'; return `<span class="chip ${status}">${icon(status === 'returned' ? 'check' : status, 16)} ${status === 'returned' ? s.returned : status === 'lost' ? s.lost : s.found}</span>`; }
export function art(item, eager = false) { return item.publicImageUrl ? `<img src="${esc(item.publicImageUrl)}" alt="${esc(item.title)}" width="640" height="480" loading="${eager ? 'eager' : 'lazy'}">` : illustration(item.category || item.visualType || 'other'); }
export function reporterLabel(item, details = false) {
    const name = item.reporter?.name ? text(item.reporter.name) : esc(item.anonymous ? s.anonymousReporter : s.campusMember);
    const note = item.anonymous && item.reporter ? ' · ' + s.postedAnonymously : '';
    const contact = details && item.reporter?.email ? '<br>' + text(item.reporter.email) + (item.reporter.studentId ? '<br>' + esc(s.reporterStudentId) + ': ' + text(item.reporter.studentId) : '') : '';
    return name + note + contact;
}
export function card(item, context = '') { return `<article class="report-card"><a class="report-art" href="#detail/${encodeURIComponent(item.id)}" aria-label="${s.copyOpen} ${esc(item.title)}">${art(item)}${context === 'matches' && item.sensitive && item.publicImageUrl ? `<span class="privacy-overlay">${icon('lock', 16)} ${s.matchHiddenForPrivacy}</span>` : ''}</a><div class="card-body"><div class="section-head">${chip(item)}${context !== 'matches' && state.demo && item.id.includes('DEMO') ? `<span class="small muted">${s.copyDemoData}</span>` : ''}</div><h3><a href="#detail/${encodeURIComponent(item.id)}">${text(item.title)}</a></h3><p class="muted small">${icon('pin', 16)} ${esc(localizeValue(item.zone || s.copyCampusCommunity))}${item.publicSubplace ? ' · ' + esc(item.publicSubplace) : ''}</p><p class="small muted">${icon('user', 16)} ${reporterLabel(item)}</p><time class="small muted">${date(item.occurredAt || item.createdAt)}</time></div></article>`; }
export function timeline(step = 1) { return `<ol class="timeline">${s.steps.map((label, i) => `<li class="${i < step ? 'complete' : ''}"${i === step - 1 ? " aria-current=\"step\"" : ''}><span>${i < step ? icon('check', 16) : number(i + 1)}</span><strong>${label}</strong></li>`).join('')}</ol>`; }
let toastTimer;
export function busy(button, label) {
    const html = button.innerHTML, disabled = button.disabled;
    button.textContent = label;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    return replacement => {
        if (replacement === undefined) button.innerHTML = html;
        else button.textContent = replacement;
        button.disabled = disabled;
        button.removeAttribute('aria-busy');
    };
}
export function toast(message, action) {
    const notice = $('toast');
    clearTimeout(toastTimer);
    notice.textContent = message;
    notice.hidden = false;
    const expire = () => { toastTimer = setTimeout(() => notice.hidden = true, action ? 10000 : 5000); };
    notice.onpointerenter = notice.onfocusin = () => clearTimeout(toastTimer);
    notice.onpointerleave = notice.onfocusout = () => { clearTimeout(toastTimer); expire(); };
    if (action) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'toast-action';
        button.textContent = action.label;
        button.addEventListener('click', async () => {
            if (button.disabled) return;
            clearTimeout(toastTimer);
            const restore = busy(button, s.polishWorking);
            try {
                await action.run();
                if (button.isConnected) notice.hidden = true;
            } catch (error) { toast(error.message); }
            finally { restore(); }
        });
        notice.append(button);
    }
    expire();
}
let previousFocus;
export function modal(title, content, opener = document.activeElement) {
    const d = $('modal');
    if (!d.open) previousFocus = opener;
    d.innerHTML = `<div class="section-head"><h2 id="modal-title">${title}</h2>${btn(icon('close') + `<span class="sr-only">${s.copyCloseDialog}</span>`, 'close', '', 'ghost')}</div>${content}`;
    if (!d.open)
        d.showModal();
    d.addEventListener('close', () => previousFocus?.focus(), { once: true });
    d.querySelector('input,select,textarea,button')?.focus();
}
export const gated = () => empty(s.copyYourRecoveryStartsHere, s.copySignInToSeeYourReportsPrivate, btn(s.signIn, 'auth', '', 'primary'));
export async function refresh() { const [session, reports, places] = await Promise.all([api('/api/auth/me'), api('/api/items'), api('/api/ui/places')]); state.user = session.user; state.allowedEmailDomain = session.allowedEmailDomain; state.demo = session.demoEnabled === true; state.items = reports.items; state.places = places.places; $('auth-btn').textContent = state.user ? s.copySignOut : s.signIn; $('auth-btn').dataset.action = state.user ? 'logout' : 'auth'; $('desk-link').hidden = state.user?.role !== 'staff'; state.unreadNotifications = session.unreadNotifications || 0; $('unread').textContent = state.unreadNotifications ? number(state.unreadNotifications) : ''; }
