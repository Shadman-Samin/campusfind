// Delegated actions keep templates free of inline handlers.
// Forms show local validation and server errors without losing entered text.
// Mutations reload the shared data before returning to a case or report.
import { state, $, api, esc, s, icon, toast, modal, refresh, number, busy } from './core.js';
import { filterFeed, clearFeedFilter, filterMatches, claim, selectPhoto, openPhoto } from './pages.js';
import { advance, removePhoto, publish, clearMapLocation } from './wizard.js';
import { review, messages, changeTab } from './recovery.js';
import { presenter, presentAction } from './presenter.js';
import { applyStrings, getLanguage, setLanguage } from './strings.js';
export function installEvents({ render, navigate, themeState, languageState }) {
    const pendingActions = new Set();
    document.addEventListener('click', async (event) => {
        const el = event.target.closest('[data-action]');
        if (!el || el.disabled)
            return;
        const a = el.dataset.action, id = el.dataset.id;
        const label = ({ rescore: s.polishChecking, 'refresh-recovery': s.polishChecking, retry: s.polishChecking,
            claim: s.polishWorking, messages: s.polishWorking, notification: s.polishWorking,
            watch: s.polishSaving, 'save-search': s.polishSaving, 'apply-search': s.polishWorking,
            'remove-search': s.polishSaving, 'remove-watch': s.polishSaving,
            approve: s.polishSaving, reject: s.polishSaving, renew: s.polishSaving,
            dismiss: s.polishSaving, 'read-all': s.polishSaving, 'resolve-problem': s.polishSaving,
            'custody-intake': s.polishSaving, 'custody-store': s.polishSaving, 'custody-release': s.polishSaving })[a];
        const pendingKey = (['approve', 'reject', 'renew'].includes(a) ? 'review' : a) + ':' + (id || '');
        if (pendingActions.has(pendingKey)) return;
        if (label) pendingActions.add(pendingKey);
        const restoreBusy = label ? busy(el, label) : () => {};
        let replacementLabel;
        try {
            if (a === 'language') {
                const scrollTop = window.scrollY;
                const authMode = document.querySelector('#auth-form [data-action=auth-mode][aria-pressed=true]')?.dataset.id;
                const savedForms = [...document.forms].map(form => [...form.querySelectorAll('input,select,textarea')].map(control => ({
                    name: control.name, occurrence: [...form.querySelectorAll('input,select,textarea')].filter(item => item.name === control.name).indexOf(control),
                    type: control.type, value: control.value, checked: control.checked, files: [...(control.files || [])]
                })));
                setLanguage(getLanguage() === 'en' ? 'bn' : 'en');
                applyStrings();
                languageState();
                $('unread').textContent = state.unreadNotifications ? number(state.unreadNotifications) : '';
                await render();
                if (authMode) document.querySelector(`#auth-form [data-action=auth-mode][data-id=${authMode}]`)?.click();
                savedForms.forEach((saved, formIndex) => saved.forEach(value => {
                    const form = document.forms[formIndex];
                    const control = [...(form?.querySelectorAll('input,select,textarea') || [])].filter(item => item.name === value.name)[value.occurrence];
                    if (!control) return;
                    if (value.type === 'file' && value.files.length) {
                        try { const transfer = new DataTransfer(); value.files.forEach(file => transfer.items.add(file)); control.files = transfer.files; } catch {}
                    } else if (value.type === 'checkbox' || value.type === 'radio') control.checked = value.checked;
                    else if (!control.readOnly) control.value = value.value;
                    control.dispatchEvent(new Event(['file', 'select-one', 'select-multiple', 'checkbox', 'radio'].includes(value.type) ? 'change' : 'input', { bubbles: true }));
                }));
                window.scrollTo(0, scrollTop);
                $('language').focus({ preventScroll: true });
                themeState();
                await presenter();
                return;
            }
            if (a.startsWith('present-')) {
                await presentAction(a, id);
                return;
            }
            if (a === 'theme') {
                setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
                themeState();
                return;
            }
            if (a === 'auth') {
                state.returnTo = location.hash.slice(1) || 'home';
                navigate('signin');
                return;
            }
            if (a === 'auth-mode') {
                const register = id === 'register', f = $('auth-form');
                f.dataset.mode = id;
                $('demo-showcase')?.toggleAttribute('hidden', !register);
                $('auth-name').hidden = !register;
                f.elements.name.required = register;
                f.elements.password.minLength = register ? 12 : 1;
                f.elements.password.autocomplete = register ? 'new-password' : 'current-password';
                $('password-help').hidden = !register;
                f.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-pressed', String(b === el)));
                return;
            }
            if (a === 'demo-login') {
                const form = $('auth-form');
                if (!state.demo || form?.dataset.mode !== 'register' || !['student@diu.edu.bd', 'finder@diu.edu.bd', 'desk@diu.edu.bd'].includes(id)) return;
                form.elements.email.value = id;
                form.elements.password.value = 'demo1234';
                form.querySelector('[data-action=auth-mode][data-id=login]').click();
                form.requestSubmit();
                return;
            }
            if (a === 'toggle-password') {
                const input = el.previousElementSibling, show = input.type === 'password';
                input.type = show ? 'text' : 'password';
                el.innerHTML = icon(show ? 'eye-off' : 'eye');
                el.setAttribute('aria-label', show ? s.polishHidePassword : s.polishShowPassword);
                return;
            }
            if (a === 'logout') {
                await api('/api/auth/logout', {});
                await api('/api/network/logout', {});
                state.activity = null;
                state.detail = null;
                state.draft = null;
                state.notifications = [];
                await refresh();
                sessionStorage.removeItem('campusfind-presenter');
                presenter();
                navigate('home');
                toast(s.copyYouReSignedOut);
                return;
            }
            if (a === 'report-lost' || a === 'report-found') {
                state.reportType = a === 'report-lost' ? 'LOST' : 'FOUND';
                navigate('report');
                return;
            }
            if (a === 'filters') {
                $('feed-filters').hidden = !$('feed-filters').hidden;
                el.setAttribute('aria-expanded', String(!$('feed-filters').hidden));
                return;
            }
            if (a === 'feed-type') {
                document.querySelector('#feed-form [name=type]').value = id;
                document.querySelectorAll('[data-action=feed-type]').forEach(b => b.setAttribute('aria-pressed', String(b === el)));
                await filterFeed();
                return;
            }
            if (a === 'clear-feed-filter') {
                await clearFeedFilter(id);
                return;
            }
            if (a === 'more') {
                await filterFeed(true);
                return;
            }
            if (a === 'wizard-next') {
                advance(1);
                return;
            }
            if (a === 'wizard-back') {
                advance(-1);
                return;
            }
            if (a === 'remove-photo') {
                removePhoto(id);
                return;
            }
            if (a === 'clear-map-location') {
                clearMapLocation();
                return;
            }
            if (a === 'select-photo') {
                selectPhoto(id);
                return;
            }
            if (a === 'open-photo') {
                openPhoto();
                return;
            }
            if (a === 'close') {
                $('modal').close();
                return;
            }
            if (a === 'claim') {
                if (!state.user) {
                    state.returnTo = location.hash.slice(1);
                    navigate('signin');
                    return;
                }
                const match = state.matches?.find(row => row.id === el.closest('[data-match-id]')?.dataset.matchId);
                await claim(id, match?.lostReport.id, el);
                return;
            }
            if (a === 'approve' || a === 'reject' || a === 'renew') {
                await review(id, a === 'reject' ? 'REJECTED' : 'APPROVED', a === 'renew');
                await refresh();
                await render();
                return;
            }
            if (a === 'recovery-tab') {
                changeTab(id);
                await render();
                return;
            }
            if (a === 'copy-code') {
                const c = state.activity?.outgoingClaims.find(c => c.id === id)?.handoverCode;
                if (c) {
                    await navigator.clipboard.writeText(c);
                    toast(s.copyPickupCodeCopiedShareItOnlyAtHandover);
                }
                return;
            }
            if (a === 'messages') {
                await messages(id, el);
                return;
            }
            if (a === 'sighting' || a === 'problem') {
                if (!state.user) {
                    state.returnTo = location.hash.slice(1);
                    navigate('signin');
                    return;
                }
                modal(a === 'sighting' ? s.copyLeaveAUsefulSighting : s.copyTellTheDeskWhatHappened, `<p>${a === 'sighting' ? s.publicSightingHelp : s.copyExplainTheConcernYourMessageGoesToTheCampus}</p>
<form id="${a}-form" data-id="${esc(id)}">
<label>${a === 'sighting' ? s.copyWhatDidYouSee : s.copyYourConcern}<textarea name="text" minlength="3" maxlength="1000" rows="4" required></textarea></label>
<p class="form-error" role="alert"></p>
<button class="button primary">${a === 'sighting' ? s.publishSighting : s.copySendPrivately}</button></form>`);
                return;
            }
            if (a === 'withdraw') {
                modal(s.copyWithdrawThisReport, `<p>${s.copyCloseThisReportIfYouNoLongerNeedHelp}</p>
<form id="withdraw-form" data-id="${esc(id)}">
<p class="form-error" role="alert"></p>
<button class="button danger">${s.copyWithdrawReport}</button></form>`);
                return;
            }
            if (a === 'watch') {
                const watching = el.getAttribute('aria-pressed') === 'true';
                await api('/api/watchlists/items/' + encodeURIComponent(id), watching ? undefined : {}, watching ? 'DELETE' : 'POST');
                state.detailWatching = !watching;
                replacementLabel = watching ? s.copyWatchThisReport : s.polishWatching;
                el.setAttribute('aria-pressed', String(!watching));
                toast(watching ? s.polishWatchStopped : s.copyReportAddedToYourWatchlist);
                return;
            }
            if (a === 'save-search') {
                if (!state.user) {
                    navigate('signin');
                    return;
                }
                const d = Object.fromEntries(new FormData($('feed-form')));
                await api('/api/watchlists/searches', { name: d.q || s.copyCampusReports, q: d.q, type: d.type, zone: d.zone === 'ALL' ? '' : d.zone, category: d.category === 'ALL' ? '' : d.category, colour: d.colour, since: d.since, sort: d.sort });
                toast(s.copySearchSavedFindItInYourAccountMenu);
                return;
            }
            if (a === 'apply-search') {
                const d = await api('/api/watchlists');
                const saved = d.searches.find(row => row.id === id);
                if (!saved) {
                    toast(s.savedSearchUnavailable);
                    return;
                }
                state.pendingSearch = JSON.parse(saved.queryJson);
                navigate('reports');
                return;
            }
            if (a === 'remove-search' || a === 'remove-watch') {
                await api('/api/watchlists/' + (a === 'remove-search' ? 'searches/' : 'items/') + encodeURIComponent(id), undefined, 'DELETE');
                await render();
                return;
            }
            if (a === 'match-filter') {
                filterMatches(id);
                return;
            }
            if (a === 'dismiss') {
                await api('/api/items/matches/' + encodeURIComponent(id) + '/dismiss', { dismissed: true }, 'PATCH');
                const filter = state.matchFilter, scrollTop = window.scrollY;
                await render();
                if (state.view === 'matches') { filterMatches(filter); window.scrollTo(0, scrollTop); }
                toast(s.copyLeadHiddenFromYourMatches, { label: s.polishUndo, run: async () => {
                    await api('/api/items/matches/' + encodeURIComponent(id) + '/dismiss', { dismissed: false }, 'PATCH');
                    if (state.view === 'matches') {
                        const scrollTop = window.scrollY;
                        await render();
                        filterMatches(filter);
                        window.scrollTo(0, scrollTop);
                    }
                    toast(s.polishLeadRestored);
                } });
                return;
            }
            if (a === 'rescore') {
                const generation = state.generation;
                await api('/api/items/matches/rescore', {});
                toast(s.copyYourPossibleMatchesAreUpToDate);
                if (generation === state.generation) await render();
                return;
            }
            if (a === 'notification') {
                const n = state.notifications.find(n => n.id === id);
                await api('/api/notifications/read', { ids: [id] });
                await refresh();
                navigate(n.destination);
                return;
            }
            if (a === 'read-all') {
                const ids = state.notifications.filter(n => !n.read).map(n => n.id);
                for (let i = 0; i < ids.length; i += 50)
                    await api('/api/notifications/read', { ids: ids.slice(i, i + 50) });
                await refresh();
                await render();
                return;
            }
            if (a === 'resolve-problem') {
                await api('/api/ui/problems/' + encodeURIComponent(id) + '/resolve', {});
                await render();
                toast(s.copyConcernMarkedResolved);
                return;
            }
            if (a.startsWith('custody-')) {
                await api('/api/ui/items/' + encodeURIComponent(id) + '/custody', { state: ({ 'custody-intake': 'intake', 'custody-store': 'stored', 'custody-release': 'released' })[a] });
                await refresh();
                await render();
                toast(s.copySafeKeepingRecordUpdated);
                return;
            }
            if (a === 'refresh-recovery') {
                await refresh();
                await render();
                toast(s.copyRecoveryUpdatesRefreshed);
                return;
            }
            if (a === 'retry') {
                await refresh();
                await render();
                return;
            }
        }
        catch (error) {
            toast(error.message);
        }
        finally {
            pendingActions.delete(pendingKey);
            restoreBusy(replacementLabel);
        }
    });
    document.addEventListener('submit', async (event) => {
        const f = event.target;
        if (f.method === 'dialog')
            return;
        event.preventDefault();
        if (f.getAttribute('aria-busy') === 'true') return;
        f.setAttribute('aria-busy', 'true');
        const controls = [...f.querySelectorAll('button[type=submit],button:not([type])')];
        const label = f.id === 'report-form' ? (state.editId ? s.polishSaving : s.polishPublishing)
            : ['claim-form', 'message-form', 'problem-form'].includes(f.id) ? s.polishSending
            : f.id === 'sighting-form' ? s.polishPublishing
            : ['home-search', 'feed-form'].includes(f.id) ? s.polishSearching : s.polishSaving;
        const restoreButtons = controls.map(button => busy(button, label));
        const alert = f.querySelector('.form-error');
        if (alert) alert.textContent = '';
        try {
            const data = () => Object.fromEntries(new FormData(f));
            if (f.id === 'auth-form') {
                const mode = f.dataset.mode === 'register' ? 'register' : 'login';
                await api('/api/auth/' + mode, data());
                await refresh();
                toast(mode === 'register' ? s.copyYourCampusAccountIsReady : s.copyGoodToSeeYouAgain);
                navigate(state.returnTo || 'home');
                state.returnTo = '';
                return;
            }
            if (f.id === 'home-search') {
                state.pendingSearch = {q: f.elements.q.value};
                navigate('reports');
                return;
            }
            if (f.id === 'feed-form') {
                await filterFeed();
                return;
            }
            if (f.id === 'report-form') {
                await publish(f);
                return;
            }
            if (f.id === 'claim-form') {
                await api('/api/claims', data());
                $('modal').close();
                await refresh();
                toast(s.copyPrivateProofSentTheFinderWillReviewIt);
                navigate('recovery');
                return;
            }
            if (f.classList.contains('handover-form')) {
                await api('/api/claims/' + encodeURIComponent(f.dataset.id) + '/complete-handover', data());
                await refresh();
                await render();
                toast(s.copyBackWhereItBelongsThankYouForHelpingIt);
                return;
            }
            if (f.id === 'profile-form') {
                await api('/api/auth/me', { name: data().name }, 'PATCH');
                await refresh();
                toast(s.copyYourProfileIsUpToDate);
                return;
            }
            if (f.id === 'preferences-form') {
                const patch = {};
                f.querySelectorAll('input').forEach(el => patch[el.name] = { inApp: el.checked });
                await api('/api/notifications/preferences', patch, 'PATCH');
                toast(s.copyNotificationPreferencesSaved);
                return;
            }
            if (f.id === 'message-form') {
                await api('/api/ui/claims/' + encodeURIComponent(f.dataset.id) + '/messages', data());
                await messages(f.dataset.id);
                return;
            }
            if (f.id === 'problem-form') {
                await api('/api/ui/claims/' + encodeURIComponent(f.dataset.id) + '/problem', data());
                $('modal').close();
                toast(s.copyYourConcernWasSentToTheCampusDesk);
                return;
            }
            if (f.id === 'sighting-form') {
                await api('/api/ui/items/' + encodeURIComponent(f.dataset.id) + '/sightings', data());
                $('modal').close();
                toast(s.sightingShared);
                await render();
                return;
            }
            if (f.id === 'withdraw-form') {
                await api('/api/ui/items/' + encodeURIComponent(f.dataset.id) + '/withdraw', {});
                $('modal').close();
                await refresh();
                navigate('recovery');
                toast(s.copyYourReportHasBeenWithdrawn);
                return;
            }
        }
        catch (error) {
            const alert = f.querySelector('.form-error');
            if (alert)
                alert.textContent = error.message;
            else
                toast(error.message);
        }
        finally {
            f.removeAttribute('aria-busy');
            restoreButtons.forEach(restore => restore());
        }
    });
    document.addEventListener('input', event => {
        if (event.target.name === 'password' && $('password-check'))
            $('password-check').textContent = event.target.value.length >= 12 ? s.copyLengthRequirementMet : `${Math.max(0, 12 - event.target.value.length)} ${s.copyMoreCharactersNeeded}`;
    });
    document.addEventListener('change', event => {
        if (event.target.name === 'theme') {
            setTheme(event.target.value);
            themeState();
        }
    });
    document.addEventListener('keydown', event => {
        const gallery = document.querySelector('.item-gallery');
        if ($('modal').open && gallery && document.querySelector('.photo-viewer') && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
            event.preventDefault();
            const index = Number(gallery.dataset.index);
            selectPhoto(index + (event.key === 'ArrowLeft' ? -1 : 1));
        }
        if (event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
            event.preventDefault();
            $('home-q')?.focus();
        }
        if (event.shiftKey && event.key.toLowerCase() === 'p' && state.demo) {
            event.preventDefault();
            sessionStorage.setItem('campusfind-presenter', sessionStorage.getItem('campusfind-presenter') === '1' ? '0' : '1');
            presenter();
        }
    });
}
function setTheme(value) {
    const theme = value === 'system' ? (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light') : value;
    document.documentElement.dataset.theme = theme;
    if (value === 'system')
        localStorage.removeItem('campusfind-network-theme');
    else
        localStorage.setItem('campusfind-network-theme', theme);
    document.dispatchEvent(new CustomEvent('themechange'));
}
