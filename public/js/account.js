// Account settings, notification preferences and saved searches.
// Staff pages expose authorized existing operational records.
// All mutations are sent to the corresponding authenticated APIs.
import { state, api, esc, text, icon, s, localizeValue, btn, link, heading, empty, gated, date } from './core.js';
export function auth() {
    const demoCards = state.demo ? `<section id="demo-showcase" class="quick-demo" aria-labelledby="demo-showcase-title" hidden>
<p class="eyebrow">${s.quickAccess}</p><h2 id="demo-showcase-title">${s.quickShowcase}</h2><p class="quick-demo-hint small muted">${s.quickShowcaseHint}</p>
<div class="quick-demo-list">${[[s.quickStudent, 'student@diu.edu.bd', s.quickStudentRole], [s.quickFinder, 'finder@diu.edu.bd', s.quickFinderRole], [s.quickDesk, 'desk@diu.edu.bd', s.quickDeskRole]].map(([name, email, role]) => `<button class="quick-demo-card" type="button" data-action="demo-login" data-id="${email}"><span class="quick-demo-icon">${icon('user', 20)}</span><span class="quick-demo-copy"><strong>${name}</strong><span class="quick-demo-meta">${email} · ${role}</span></span>${icon('arrow', 18)}</button>`).join('')}</div>
<p class="quick-demo-foot small muted">${s.quickShowcaseFoot}</p></section>` : '';
    return `<div class="auth-layout"><div><p class="eyebrow">${s.copyAFamiliarFace}</p><h1>${s.copyGoodToSeeYou}</h1><p class="muted">${s.copyACampusAccountKeepsYourRecoveryAnd}</p></div><form id="auth-form" class="card" data-mode="login"><div class="tabs"><button type="button" data-action="auth-mode" data-id="login" aria-pressed="true">${s.signIn}</button><button type="button" data-action="auth-mode" data-id="register" aria-pressed="false">${s.copyCreateAccount}</button></div>${demoCards}<label id="auth-name" hidden>${s.copyYourName}<input name="name" autocomplete="name" minlength="2" maxlength="80"></label><label>${s.copyEmail}<input name="email" type="email" autocomplete="email" required placeholder="${s.copyYouDiuEduBd}"></label><label>${s.copyPassword}<span class="password-field"><input name="password" type="password" autocomplete="current-password" required><button type="button" class="password-toggle" data-action="toggle-password" aria-label="${s.polishShowPassword}">${icon('eye', 18)}</button></span><small id="password-help" hidden>${s.copyUseAtLeast12Characters} <span id="password-check"></span></small></label><p class="small muted">${state.allowedEmailDomain ? `${s.copyUseYour}${esc(state.allowedEmailDomain)} ${s.copyCampusEmail}` : s.copyUseTheEmailConnectedToYourCampus}</p><p class="form-error" role="alert"></p><button class="button primary">${s.copyContinue} ${icon('arrow')}</button></form></div>`;
}
export async function profile() {
    if (!state.user)
        return gated();
    const p = await api('/api/notifications/preferences');
    state.preferences = p.preferences;
    return heading(s.copyYourCornerOfCampus, s.copyProfileSettings, s.copyYourNameYourPreferencesYourNextConnection) + `<section class="card recovery-shortcut"><h2>${s.shellRecovery}</h2><p>${s.copyYourReportsPrivateConversationsAndTheNextSmallStep}</p>${link(s.polishOpenRecovery, 'recovery', 'primary')}</section><div class="settings-grid"><form id="profile-form" class="card"><h2>${s.copyAFamiliarName}</h2><label>${s.copyDisplayName}<input name="name" value="${esc(state.user.name)}" minlength="2" maxlength="80" required></label><label>${s.copyEmail}<input name="email" value="${esc(state.user.email)}" readonly></label><label>${s.copyTheme}<select name="theme"><option value="system">${s.copyUseDeviceSetting}</option><option value="light">${s.copyWarmPaper}</option><option value="dark">${s.copyNightPlatform}</option></select></label><p class="small muted">${s.copyEnglishInterfaceBanglaReportContentAndSearch}</p><p class="form-error" role="alert"></p><button class="button primary">${s.copySaveChanges}</button></form><form id="preferences-form" class="card"><h2>${s.copyTheUpdatesYouWant}</h2><p class="small muted">${s.copyCriticalClaimAndHandoverUpdatesAlwaysAppear}</p>${p.eventTypes.map(type => `<label class="privacy-switch"><input name="${type}" type="checkbox" ${p.preferences[type].inApp ? 'checked' : ''}><span>${s.preferences[type] || s.copyCommunityUpdates}</span></label>`).join('')}<p class="form-error" role="alert"></p><button class="button secondary">${s.copySavePreferences}</button></form></div><section class="card"><div class="section-head"><h2>${s.copyKeepAnEyeOut}</h2>${link(s.copySavedSearchesWatchlist, 'saved')}</div><div class="toolbar">${link(s.copyNotifications, 'inbox', 'ghost')}${btn(s.copySignOut, 'logout', '', 'ghost')}</div></section>`;
}
export async function saved() {
    if (!state.user)
        return gated();
    const d = await api('/api/watchlists');
    return heading(s.copyFollowTheSmallThings, s.copySavedSearchesWatchlist, s.copyAQuietWayToStayCloseTo) + `<div class="settings-grid"><section class="card"><h2>${s.copySavedSearches}</h2>${d.searches.map(x => `<div class="saved-row"><button type="button" class="text-button" data-action="apply-search" data-id="${esc(x.id)}">${text(x.name || x.q || s.copyCampusSearch)}</button>${btn(s.copyRemove, 'remove-search', x.id, 'ghost')}</div>`).join('') || `<p class="muted">${s.copySaveASearchFromReportsAndIt}</p>`}</section><section class="card"><h2>${s.copyWatchedReports}</h2>${d.watchlists.map(x => `<div class="saved-row"><a href="#detail/${encodeURIComponent(x.itemId)}">${text(x.title)}</a>${btn(s.copyRemove, 'remove-watch', x.itemId, 'ghost')}</div>`).join('') || `<p class="muted">${s.copyWatchAReportToKeepItsNext}</p>`}</section></div>`;
}
function notificationCopy(n) {
    const kinds = [
        ['Possible match for ', 'Match'], ['New sighting of ', 'Sighting'], ['Report published: ', 'Published'],
        ['Ownership claim not approved: ', 'Rejected'], ['Item returned: ', 'Returned'], ['Pickup approved: ', 'Approved'],
        ['Pickup update: ', 'Pickup'], ['Ownership claim to review: ', 'Review'], ['Report update: ', 'Update'],
    ];
    const [prefix, kind] = kinds.find(([prefix]) => n.title.startsWith(prefix)) || ['', 'Update'];
    const item = prefix ? n.title.slice(prefix.length) : s.polishYourReport;
    const report = item === 'your report' ? s.polishYourReport : item;
    return {
        ...n,
        title: s[`polishNotice${kind}`].replace('{item}', () => report),
        message: s[`polishNotice${kind}Body`],
        match: kind === 'Match',
        destination: ['Sighting', 'Published'].includes(kind) && n.itemId ? 'detail/' + encodeURIComponent(n.itemId) : kind === 'Match' ? 'matches' : 'recovery',
    };
}
export async function inbox() {
    if (!state.user)
        return gated();
    const d = await api('/api/notifications');
    state.notifications = d.notifications.map(notificationCopy);
    return heading(s.copyANoteFromTheCommunity, s.copyYourInbox, s.copyRealUpdatesAboutYourReportsClaimsAnd) + `<div class="section-head">${btn(s.copyMarkAllAsRead, 'read-all', '', 'ghost')}${link(s.copyPreferences, 'profile', 'ghost')}</div><div class="inbox-list">${state.notifications.map(n => `<article class="card inbox-row ${n.read ? '' : 'unread'}"><span>${icon(n.match ? 'match' : 'inbox')}</span><div><h2>${text(n.title)}</h2><p>${text(n.message)}</p><time class="small muted">${date(n.createdAt)}</time></div>${btn(s.copyOpenUpdate, 'notification', n.id, 'ghost')}</article>`).join('') || empty(s.copyACalmInbox, s.copyWhenSomeoneFindsAPossibleConnectionYou, link(s.copyBrowseReports, 'reports'))}</div>`;
}
export async function desk() {
    if (state.user?.role !== 'staff')
        return gated();
    const [d, c, p] = await Promise.all([api('/api/claims/my-activity'), api('/api/ui/custody'), api('/api/ui/problems')]);
    state.activity = d;
    const custodyWords = { finder: s.copyHeldByFinder, intake: s.copyReceivedAtDesk, stored: s.copySafelyStored, released: s.copyReleasedToFinder };
    return heading(s.copyCampusDesk, s.copyACalmPlaceToReview, s.copyComparePrivateProofKeepAnItemSafe) + `<div class="settings-grid"><section class="card desk-review-queue"><h2>${s.copyOwnershipReviewQueue}</h2>${d.incomingClaims.filter(c => !['COMPLETED', 'REJECTED'].includes(c.status)).map(c => `<div class="saved-row"><strong>${text(c.itemTitle)}</strong><span class="chip match">${s.statuses[c.status] || s.copyWaitingForReview}</span>${link(s.copyReview, 'recovery')}</div>`).join('') || `<p class="muted">${s.copyNoReviewsWaitingALittleBreathingRoom}</p>`}</section><section class="card"><h2>${s.copyReportedProblems}</h2>${p.problems.map(n => `<div class="case-note" data-private><h3>${text(n.title)}</h3><p>${text(n.text)}</p><p class="small muted">${date(n.createdAt)} · ${n.state === 'resolved' ? s.copyResolved : s.copyWaitingForTheDesk}</p>${n.state !== 'resolved' ? btn(s.copyResolveConcern, 'resolve-problem', n.id, 'secondary') : ''}</div>`).join('') || `<p class="muted">${s.copyNoConcernsWaitingPrivateReportsWillAppear}</p>`}</section></div><section class="card"><h2>${s.copySafeKeepingRegister}</h2><p class="muted">${s.copyRecordADeskIntakeOrStorageChange}</p>${c.custody.map(r => `<div class="saved-row"><div><strong>${text(r.title)}</strong><p class="small muted">${esc(localizeValue(r.zone))} · ${custodyWords[r.state] || s.copyHeldByFinder}</p></div><div class="toolbar">${link(s.copyOpen, 'detail/' + encodeURIComponent(r.id), 'ghost')}${r.status !== 'RETURNED' ? (r.custody === 'DESK' ? `${r.state !== 'stored' ? btn(s.copyMarkStored, 'custody-store', r.id) : ''}${btn(s.copyReleaseToFinder, 'custody-release', r.id, 'ghost')}` : btn(s.copyReceiveAtDesk, 'custody-intake', r.id)) : ''}</div></div>`).join('') || `<p class="muted">${s.copyNoItemsEntrustedToTheDeskYet}</p>`}</section>`;
}
export function how() { return heading(s.copyALittleHelpGoesALongWay, s.copyPublicLeadsHumanDecisions, s.copyTechnologyHelpsFindAConnectionPeopleDecide) + `<div class="settings-grid">${[[s.copy01Report, s.copyLeaveASignal, s.copyShareBroadPlaceTimeAndPublicDetails], [s.copy02Connect, s.copyFollowFamiliarDetails, s.copyTheMatcherComparesCategoryWordsPlaceAnd], [s.copy03Verify, s.copyADetailOnlyYouKnow, s.copyASignedInClaimantAnswersAPrivate], [s.copy04Return, s.copyBringItHome, s.copyMeetInASafePublicPlaceThe]].map(([n, t, c]) => `<section class="card"><p class="eyebrow">${n}</p><h2>${t}</h2><p>${c}</p></section>`).join('')}</div><section class="card"><h2>${s.polishPracticalHelp}</h2><details><summary>${s.polishWhereToMeet}</summary><p>${s.polishWhereToMeetAnswer}</p></details><details><summary>${s.polishCodeExpiredQuestion}</summary><p>${s.polishCodeExpiredAnswer}</p></details></section>`; }
export function notFound() { return heading(s.copyAQuietCorner, s.copyThatPageHasWanderedOff, s.copyFindYourWayBackToAFamiliar) + empty(s.copyLetSStartAgain, s.copyHomeReportsAndYourRecoveryAreAlways, link(s.copyGoHome, 'home', 'primary')); }
export function afterRender() {
    const select = document.querySelector('#profile-form [name=theme]');
    if (select)
        select.value = localStorage.getItem('campusfind-network-theme') || 'system';
}
