// Personal recovery cases, human ownership review and six-digit handover.
// Codes and private proof are fetched from authenticated APIs for each view.
// Private material is rendered in memory only and never copied to public assets.
import { state, $, api, esc, text, icon, s, localizeValue, btn, link, heading, empty, timeline, gated, date, modal, toast, reporterLabel, number } from './core.js';
let tab = 'active';
export async function recovery() {
    if (!state.user)
        return gated();
    const data = await api('/api/claims/my-activity');
    state.activity = data;
    return heading(s.shellStrapline, s.shellRecovery, s.copyYourReportsPrivateConversationsAndTheNextSmallStep) + `<div class="toolbar">${btn(s.copyRefreshUpdates, "refresh-recovery", "", "ghost")}</div>
<div class="tabs" aria-label="${s.copyRecoveryViews}">${['active', 'claims', 'returned'].map(t => `<button data-action="recovery-tab" data-id="${t}" aria-pressed="${tab === t}">${({ active: s.active, claims: s.claims, returned: s.returned })[t]}</button>`).join('')}</div>
<div id="recovery-cases">${cases(data)}</div>`;
}
function claimNextStep(c, incoming) {
    if (c.status === 'PENDING') return incoming ? s.polishReviewProof : s.polishWaitingReview;
    if (c.status === 'APPROVED') {
        if (c.handoverExpired || c.handoverLocked) return incoming ? s.copyRenewPickupCode : s.polishAskRenewal;
        return incoming ? s.polishEnterOwnerCode : s.polishArrangePickup;
    }
    return c.status === 'COMPLETED' ? s.copyHandoverCompleteThankYouForHelpingItHome : s.copyThisClaimCouldNotBeConfirmedLookForAnother;
}
function cases(data) {
    if (tab === 'claims') {
        const rows = [...data.incomingClaims.map(c => claimCard(c, true)), ...data.outgoingClaims.map(c => claimCard(c, false))];
        return rows.join('') || empty(s.copyNoOwnershipChecksYet, s.copyWhenAPossibleMatchFeelsFamiliarStartAPrivate, link(s.copyViewMyMatches, 'matches', 'primary'));
    }
    const rows = data.myReports.filter(r => tab === 'returned' ? r.status === 'RETURNED' : r.status !== 'RETURNED');
    return rows.map(r => {
        const claims = [...data.incomingClaims.filter(c => c.itemId === r.id).map(c => ({ claim: c, incoming: true })), ...data.outgoingClaims.filter(c => c.lostItemId === r.id).map(c => ({ claim: c, incoming: false }))];
        const active = claims.find(({ claim }) => claim.status === 'APPROVED') || claims.find(({ claim }) => claim.status === 'PENDING');
        const closed = ['RETURNED', 'WITHDRAWN'].includes(r.status);
        const next = closed ? s.statuses[r.status] : active ? claimNextStep(active.claim, active.incoming) : r.type === 'FOUND' ? s.polishWaitingOwner : s.polishCompareMatches;
        return `<article class="card recovery-case ${r.status === 'RETURNED' ? 'returned-state' : ''}">
<div class="recovery-summary">
<div class="recovery-art">${icon(r.status === 'RETURNED' ? 'check' : 'bag', 24)}</div>
<div>
<p class="eyebrow">${r.status === 'RETURNED' ? s.copyHomeAgain : r.type === 'LOST' ? s.copyYouLostSomething : s.copyYouHelpedSomeone}</p>
<h2>${text(r.title)}</h2>
<p class="small muted">${s.postedBy}: ${reporterLabel(r)}</p>
<p class="muted small">${esc(localizeValue(r.zone || s.copyCampusCommunity))} · ${date(r.createdAt)}</p></div>${link(s.copyOpenReport, 'detail/' + encodeURIComponent(r.id), 'ghost')}</div>
<div class="recovery-next-step"><p class="eyebrow">${closed ? s.polishCurrentStatus : s.polishNextStep}</p><p><strong>${next}</strong></p>${!closed && !active && r.type === 'LOST' ? link(s.copyViewMyMatches, 'matches', 'primary') : ''}</div>
${claims.map(({ claim, incoming }) => claimCard(claim, incoming)).join('')}
<details class="recovery-progress"><summary>${s.polishViewProgress}</summary>${timeline(r.step)}</details></article>`;
    }).join('') || empty(tab === 'returned' ? s.copyAPlaceForHappyEndings : s.copyNothingToFollowJustYet, tab === 'returned' ? s.copyCompletedHandoversWillLiveHereEachOneStartsWith : s.copyReportALostOrFoundItemAndWeLl, link(s.report, 'report', 'primary'));
}
function claimCard(c, incoming) {
    return `<section class="card claim-card" data-claim-id="${esc(c.id)}">
<div class="section-head">
<div>
<p class="eyebrow">${incoming ? s.copyOwnershipReview : s.copyYourPrivateClaim}</p>
<h3>${text(c.itemTitle)}</h3></div>
<span class="chip ${c.status === 'COMPLETED' ? 'returned' : 'match'}">${s.statuses[c.status] || s.copyAwaitingUpdate}</span></div><p class="claim-next-step"><strong>${claimNextStep(c, incoming)}</strong></p>${incoming ? `<div class="compare-grid review-proof" data-private>
<div>
<h4>${s.copyClaimantSAnswer}</h4>
<p>${text(c.proofText)}</p></div>
<div>
<h4>${s.copyYourPrivateDetail}</h4>
<p>${text(c.privateVerificationDetail === s.copyNoneProvided ? s.copyNoPrivateDetailWasRecordedAskForMoreEvidence : c.privateVerificationDetail)}</p></div></div>
<p class="small muted">${text(c.claimantAnonymous ? s.anonymousReporter : c.claimantName)} ${s.copyCompareTheDetailCarefullySimilarityAloneCannotEstablishOwnership}</p>` : `<p class="privacy-note">${icon('shield', 16)} ${s.copyYourProofWasSentPrivately}</p>`}${c.reviewerNote ? `<p>${s.copyReviewNote} ${text(c.reviewerNote)}</p>` : ''}${c.status === 'PENDING' && incoming ? `<div class="toolbar">${btn(s.copyApproveOwnership, 'approve', c.id, 'primary')}${btn(s.copyNotEnoughProof, 'reject', c.id, 'ghost')}</div>` : ''}${c.status === 'PENDING' && !incoming ? `<p class="muted">${s.copyTheFinderIsCheckingYourDetailWeLlUpdate}</p>` : ''}${c.status === 'APPROVED' ? incoming ? `<form class="handover-form" data-id="${esc(c.id)}">
<label>${s.copyAskTheOwnerForTheirSixDigitPickupCode}<input class="segmented-code" name="handoverCode" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9০-৯]{6}" maxlength="6" required placeholder="— — — — — —" aria-label="${s.copySixDigitHandoverCode}"></label>
<p class="form-error" role="alert"></p>
<button class="button primary">${s.copyConfirmHandover} ${icon('check')}</button></form>${c.handoverExpired || c.handoverLocked ? btn(s.copyRenewPickupCode, 'renew', c.id) : ''}` : c.handoverCode ? `<div class="pickup-code">
<p class="eyebrow">${s.copyShareOnlyWhenYouMeet}</p>
<strong class="code">${esc(c.handoverCode)}</strong>${btn(s.copyCopyCode, 'copy-code', c.id, 'ghost')}<p class="small muted" data-countdown="${c.handoverCodeExpiresAt}">${s.copyExpires} ${date(c.handoverCodeExpiresAt)}</p>
<p>${s.copyShowThisCodeToTheFinderAfterYouReceive}</p></div>` : `<p class="banner">${s.copyYourCodeHasExpiredOrIsLockedAskThe}</p>` : ''}${c.status === 'COMPLETED' ? `<div class="returned-state">
<h3>${s.copyBackWhereItBelongs}</h3>
<p>${s.copyHandoverCompleteThankYouForHelpingItHome}</p></div>` : ''}${c.status === 'REJECTED' ? `<p class="muted">${s.copyThisClaimCouldNotBeConfirmedLookForAnother}</p>` : ''}<div class="toolbar">${btn(s.copyProtectedMessages, 'messages', c.id, 'ghost')}${btn(s.copyReportAProblem, 'problem', c.id, 'ghost')}</div></section>`;
}
export function changeTab(value) {
    tab = value;
}
export async function review(id, decision, reissue = false) {
    await api('/api/claims/' + encodeURIComponent(id) + '/review', { decision, reissue }, 'PATCH');
    toast(decision === 'APPROVED' ? s.copyOwnershipCheckedTheOwnerCanNowSeeTheirPickup : s.copyTheClaimWasNotApprovedTheOwnerWillSee);
}
export function countdown() {
    document.querySelectorAll('[data-countdown]').forEach(el => {
        const seconds = Math.max(0, Math.floor((Number(el.dataset.countdown) - Date.now()) / 1000));
        el.textContent = seconds ? `${s.copyCodeExpiresIn} ${number(Math.floor(seconds / 3600))}${s.hoursShort} ${number(Math.floor(seconds % 3600 / 60))}${s.minutesShort} ${number(seconds % 60)}${s.secondsShort}` : s.copyCodeExpiredAskTheFinderToRenewIt;
    });
}
export async function messages(id, opener) {
    const related = [...(state.activity?.incomingClaims || []), ...(state.activity?.outgoingClaims || [])].find(c => c.id === id);
    const closed = ['COMPLETED', 'REJECTED'].includes(related?.status);
    const data = await api('/api/ui/claims/' + encodeURIComponent(id) + '/messages');
    modal(s.copyAPrivatePlaceToCoordinate, `<p class="privacy-note">${icon('shield')} ${s.copyContactDetailsAreProtectedArrangeASafeMeetingAt}</p>
<div class="message-list">${data.messages.map(m => `<p>
<strong>${m.mine ? s.copyYou : s.copyOtherPerson}</strong>
<br>${text(m.text)}<br>
<time class="small muted">${date(m.createdAt)}</time></p>`).join('') || `<p class="muted">${s.copyStartWithASafePlaceAndATimeTo}</p>`}</div>${closed ? `<p class="banner">${s.readOnlyConversation}</p>` : `<form id="message-form" data-id="${esc(id)}">
<label>${s.copyYourMessage}<textarea name="text" minlength="3" maxlength="1000" required rows="3"></textarea></label>
<p class="form-error" role="alert"></p>
<button class="button primary">${s.copySendMessage}</button></form>`}`, opener);
}
