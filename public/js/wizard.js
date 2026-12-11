// A single four-step report wizard, with public and possible-match previews.
// Only public draft fields survive refresh; photos and private proof never do.
// Native validation runs per step and the server validates the final submission.
import { state, $, api, esc, icon, illustration, s, englishStrings, localizeValue, btn, heading, card, date, toast, refresh } from './core.js';
let step = 0, previewTimer, previewVersion = 0, subplaceVersion = 0, locationPicker = null, mapLocation = null, mapLocationCleared = false;
let photoPreviews = [];
let photoSelectionError = '';
let claimTarget = '';
const maxPhotos = 5, maxPhotoBytes = 4 * 1024 * 1024;
const key = () => `campusfind-draft-${state.user?.id || 'guest'}`;
const field = (label, name, extra = '', type = 'input') => `<label class="field">${label}<${type} name="${name}" ${extra}>${type === 'textarea' ? '</textarea>' : ''}</label>`;
export async function wizard(editId, context = '', foundItemId = '') {
    claimTarget = foundItemId;
    let draft = { type: state.reportType, category: 'Backpack', zone: englishStrings.zones[0] };
    try {
        draft = { ...draft, ...JSON.parse(sessionStorage.getItem(key()) || '{}') };
    }
    catch {
    }
    if (claimTarget) draft.type = 'LOST';
    if (!editId && context) {
        const [placeId, zoneId] = context.split('~');
        const place = state.places.find(p => p.id === placeId);
        draft.publicSubplace = '';
        draft.zone = ({'metro-farmgate': englishStrings.zones[0], 'metro-agargaon': englishStrings.zones[1], 'metro-uttara-center': place?.name, diu: englishStrings.zones[2]})[placeId] || place?.name || draft.zone;
        if (zoneId) {
            const {zones} = await api('/api/ui/places/' + encodeURIComponent(placeId) + '/zones');
            const zone = zones.find(z => z.id === zoneId);
            if (zone) draft.zone += ' · ' + zone.name;
        }
    }
    if (editId) {
        draft = (await api('/api/items/' + encodeURIComponent(editId))).item;
        state.editId = editId;
    }
    else
        state.editId = null;
    mapLocation = draft.mapLocation ? { ...draft.mapLocation } : null;
    mapLocationCleared = false;
    delete draft.mapLocation;
    state.draft = draft;
    step = 0;
    return heading(s.copyLeaveALittleSignal, editId ? s.copyAClearerPicture : s.copyLetSHelpItFindItsWayHome, s.copyShareWhatOthersCanRecogniseSaveTheDetailOnly) + `<div class="wizard-layout">
<section>${claimTarget ? `<div class="banner"><p>${s.polishReportThenClaim}</p><a href="#detail/${encodeURIComponent(claimTarget)}">${s.polishBackToFoundReport}</a></div>` : ''}
<ol class="wizard-steps">${[s.copyWhat, s.copyWhereWhen, s.copyPhotos, s.copyPrivateProof].map((t, i) => `<li data-step-label="${i}"${!i ? ' aria-current="step"' : ''}>
<span>${i + 1}</span>${t}</li>`).join('')}</ol>
<form id="report-form" enctype="multipart/form-data">
<fieldset data-step="0">
<legend>${s.copyFirstTheFamiliarDetails}</legend>
<div class="form-grid">
<label>${s.copyWhatHappened}<select name="type">
<option value="LOST">${s.copyILostSomething}</option>
<option value="FOUND">${s.copyIFoundSomething}</option></select></label>
<label>${s.copyCategory}<select name="category">${s.categories.map((c, i) => `<option value="${esc(englishStrings.categories[i])}">${c}</option>`).join('')}</select></label></div>${field(s.copyGiveItAShortTitle, 'title', `required minlength="2" maxlength="160" placeholder="${s.copyLightGreyCanvasBackpack}"`)}${field(s.copyPublicDescription, 'description', `required maxlength="1000" rows="4" placeholder="${s.copyColourMaterialShapeKeepHiddenMarksPrivate}"`, 'textarea')}</fieldset>
<fieldset data-step="1" hidden>
<legend>${s.copyAPlaceToStartLooking}</legend>
<label>${s.copyPlace}<select name="zone">${[...new Set([...state.places.map(p => p.name), ...englishStrings.zones, draft.zone])].filter(Boolean).map(z => `<option value="${esc(z)}">${esc(localizeValue(z))}</option>`).join('')}</select></label>
<label class="field">${s.copyPublicSubplace}<input name="publicSubplace" list="report-subplaces" maxlength="120" placeholder="${s.copyPublicSubplaceExample}" aria-describedby="subplace-hint"><datalist id="report-subplaces"></datalist></label>
<p id="subplace-hint" class="small muted">${s.copyPublicSubplaceHint}</p><section class="report-map-picker" aria-labelledby="report-map-title"><h3 id="report-map-title">${s.reportMapTitle}</h3><p class="small muted">${s.reportMapIntro}</p><div role="group" aria-label="${s.reportMapPrecision}" class="map-precision-options"><label><input type="radio" name="mapPrecisionChoice" value="approximate" checked> ${s.reportMapApproximate}</label><label><input type="radio" name="mapPrecisionChoice" value="exact"> ${s.reportMapExact}</label></div><p class="small muted" data-map-exact-note hidden>${s.reportMapExactOnly}</p><label class="field map-radius-field">${s.reportMapRadius}<select name="mapRadiusChoice"><option value="100">100 m</option><option value="250">250 m</option><option value="500">500 m</option></select></label><p class="small muted" data-picker-status role="status">${s.reportMapChooseLocation}</p><div class="report-location-map" data-report-map aria-label="${s.reportMapTitle}"></div><button type="button" class="button ghost" data-action="clear-map-location">${s.reportMapClear}</button></section><input type="hidden" name="mapLatitude"><input type="hidden" name="mapLongitude"><input type="hidden" name="mapPrecision"><input type="hidden" name="mapRadiusMeters">${field(s.copyWhereExactlyPrivate, 'locationDetail', `maxlength="200" placeholder="${s.copyNearTheTicketCounterOrARoomNumber}"`)}${field(s.copyWhenDidItHappenDhakaTime, 'occurredAt', 'type="datetime-local" required')}<p id="formatted-date" class="small muted"></p></fieldset>
<fieldset data-step="2" hidden>
<legend>${s.copyAPictureCanHelp}</legend>
<p>${s.uploadPhotosIntro}</p>
<label class="dropzone" for="report-photo">${icon('camera', 24)}<strong>${s.choosePhotos}</strong>
<span>${s.photoFormats}</span>
<input id="report-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" multiple aria-describedby="photo-count photo-hint"></label>
<p id="photo-count" class="small muted" role="status"></p>
<p id="photo-hint" class="small muted">${editId ? s.replacePhotosHint : s.uploadPhotosHint}</p>
<div id="photo-preview" class="photo-previews"></div><label class="privacy-switch">
<input name="sensitive" type="checkbox" checked>
<span>
<strong>${s.copyProtectSensitiveInformation}</strong>
<small>${s.copyBlurThePublicPhotoOfCardsIDsAndWallets}</small></span></label></fieldset>
<fieldset data-step="3" hidden>
<legend>${s.copyTheDetailThatProvesIt}</legend>
<label class="privacy-switch"><input name="anonymous" type="checkbox"><span><strong>${s.postAnonymously}</strong><small>${s.anonymousReportHint}</small></span></label>
<div class="banner">${icon('shield')} ${s.copyNeverShownOnYourPublicReport}</div>${field(s.copyPrivateIdentifyingDetail, 'privateVerificationDetail', `required minlength="3" maxlength="1000" rows="4" placeholder="${s.copyAConcealedMarkANoteInsideAUniqueRepair}"`, 'textarea')}<span id="proof-count" class="small muted">0 / 1000</span>
<p class="small">
<strong>${s.copyGood}</strong> ${s.copyAHiddenMarkOrTheWordsInsideANotebook}<br>
<strong>${s.copyAvoid}</strong> ${s.copyItSBlackPasswordsOrAFullIDNumber}</p>${field(s.copyAQuestionForTheOwnerForFoundItems, 'verifyPrompt', `maxlength="300" placeholder="${s.copyWhatIsTuckedInTheInsidePocket}"`)}<label>${s.copySafeKeeping}<select name="custody">
<option value="FINDER">${s.copyHeldByFinder}</option>
<option value="DESK">${s.copyHeldAtTheDesk}</option></select></label></fieldset>
<p class="form-error" role="alert"></p>
<div class="toolbar wizard-actions">${btn(s.copyBack, 'wizard-back')}${btn(s.copyContinue + ' ' + icon('arrow'), 'wizard-next', '', 'primary')}<button class="button primary" id="publish-report" hidden>${editId ? s.copySaveChanges : s.copyPublishReport} ${icon('arrow')}</button></div></form></section>
<aside class="wizard-preview">
<p class="eyebrow">${s.copyYourPublicCard}</p>
<div id="public-preview"></div>
<p class="privacy-note">${icon('shield', 16)} ${s.copyYourPrivateProofStaysPrivate}</p>
<div class="card">
<p class="eyebrow">${s.copyAFirstLook}</p>
<h3>${s.copyPossibleMatches}</h3>
<div id="match-preview">
<p class="muted small">${s.copyAddATitleAndDescriptionToLookForFamiliar}</p></div></div>
<p class="small muted">${s.copyYourPublicDraftIsSavedOnThisDevicePhotos}</p></aside></div>`;
}
export function mountWizard() {
    const f = $('report-form');
    for (const [k, v] of Object.entries(state.draft)) {
        const el = f.elements.namedItem(k);
        if (el?.type === 'checkbox') el.checked = Boolean(v);
        else if (el && el.type !== 'file' && v != null)
            el.value = k === 'occurredAt' && typeof v === 'number' && v ? new Date(v + 21600000).toISOString().slice(0, 16) : v;
    }
    if (!f.elements.occurredAt.value)
        f.elements.occurredAt.value = new Date(Date.now() + 21600000).toISOString().slice(0, 16);
    if (claimTarget) f.elements.type.querySelector('[value=FOUND]').disabled = true;
    f.addEventListener('input', event => { if (event.target !== f.elements.photo) update(); });
    f.addEventListener('change', event => event.target === f.elements.photo ? choosePhotos() : update());
    [...f.querySelectorAll('[name="mapPrecisionChoice"]')].forEach(control => control.addEventListener('change', () => { if (control.checked) setMapPrecision(control.value); }));
    f.elements.mapRadiusChoice.addEventListener('change', () => locationPicker?.setRadius(Number(f.elements.mapRadiusChoice.value)));
    f.elements.zone.addEventListener('change', () => {
        f.elements.publicSubplace.value = '';
        mapLocationCleared = true;
        locationPicker?.dispose(); locationPicker = null;
        syncMapFields(null);
        populateSubplaces(f);
        update();
    });
    populateSubplaces(f);
    setStep(0, false);
    update();
}
function syncMapFields(location) {
    const form = $('report-form');
    if (!form) return;
    mapLocation = location ? { ...location } : null;
    if (location) mapLocationCleared = false;
    form.elements.mapLatitude.value = location ? String(location.lat) : '';
    form.elements.mapLongitude.value = location ? String(location.lng) : '';
    form.elements.mapPrecision.value = location?.precision || '';
    form.elements.mapRadiusMeters.value = location ? String(location.radiusMeters || 0) : '';
    const status = form.querySelector('[data-picker-status]');
    if (status) status.textContent = !location ? 'Click the map to choose a public area.' : `${location.precision === 'approximate' ? `Approximate ${location.radiusMeters} m area` : 'Exact public point'} selected.`;
    update();
}
function setMapPrecision(precision) {
    const form = $('report-form');
    if (!form) return;
    form.querySelector('.map-radius-field').hidden = precision !== 'approximate';
    form.querySelector('[data-map-exact-note]').hidden = precision !== 'exact';
    locationPicker?.setMode(precision);
}
async function mountLocationPicker() {
    const container = document.querySelector('[data-report-map]');
    if (!container || locationPicker) return;
    const parent = $('report-form').elements.zone.value.split('·')[0].trim().toLowerCase();
    const place = state.places.find(candidate => candidate.name.toLowerCase() === parent)
        || state.places.find(candidate => candidate.id === (/farmgate/.test(parent) ? 'metro-farmgate' : /agargaon/.test(parent) ? 'metro-agargaon' : /uttara/.test(parent) ? 'metro-uttara-center' : /bashundhara|panthapath/.test(parent) ? 'bashundhara' : /medical|hospital/.test(parent) ? 'hospital' : 'diu'));
    const form = $('report-form');
    const choice = mapLocation?.precision || form.querySelector('[name="mapPrecisionChoice"]:checked')?.value || 'approximate';
    form.elements.mapRadiusChoice.value = String(mapLocation?.radiusMeters || 100);
    form.querySelector(`[name="mapPrecisionChoice"][value="${choice}"]`).checked = true;
    setMapPrecision(choice);
    try {
        const { createLocationPicker } = await import('/venue-map.js');
        if (!container.isConnected) return;
        locationPicker = await createLocationPicker(container, { place, initial: mapLocation, precision: choice, radiusMeters: Number(form.elements.mapRadiusChoice.value) || 100, onChange: syncMapFields });
    } catch {
        const status = form.querySelector('[data-picker-status]');
        if (status) status.textContent = 'The map could not load. This optional public pin can be left blank.';
    }
}
async function populateSubplaces(form) {
    const version = ++subplaceVersion;
    const parent = form.elements.zone.value.split('·')[0].trim().toLowerCase();
    const place = state.places.find(p => p.name.toLowerCase() === parent)
        || state.places.find(p => p.id === (/farmgate/.test(parent) ? 'metro-farmgate' : /agargaon/.test(parent) ? 'metro-agargaon' : /uttara/.test(parent) ? 'metro-uttara-center' : /bashundhara|panthapath/.test(parent) ? 'bashundhara' : /medical|hospital/.test(parent) ? 'hospital' : 'diu'));
    $('report-subplaces').replaceChildren();
    if (!place) return;
    try {
        const { zones } = await api('/api/ui/places/' + encodeURIComponent(place.id) + '/zones');
        if (version === subplaceVersion && form.isConnected)
            $('report-subplaces').innerHTML = zones.map(zone => `<option value="${esc(zone.name)}">${esc(localizeValue(zone.name))}</option>`).join('');
    } catch {}
}
export function dispose() {
    subplaceVersion++;
    clearTimeout(previewTimer);
    previewVersion++;
    photoPreviews.forEach(photo => URL.revokeObjectURL(photo.url));
    photoPreviews = [];
    photoSelectionError = '';
    locationPicker?.dispose();
    locationPicker = null;
}
function existingPhotos() {
    return state.editId ? state.draft.publicImageUrls || (state.draft.publicImageUrl ? [state.draft.publicImageUrl] : []) : [];
}
function photoError(files) {
    if (files.length > maxPhotos) return s.tooManyPhotos;
    if (files.some(file => file.size > maxPhotoBytes)) return s.wizard.photoTooLarge;
    if (files.reduce((total, file) => total + file.size, 0) > maxPhotoBytes) return s.photosTooLarge;
    if (files.some(file => !file.size || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) return s.invalidPhotoFormat;
    return '';
}
function syncPhotoInput() {
    const transfer = new DataTransfer();
    photoPreviews.forEach(photo => transfer.items.add(photo.file));
    $('report-photo').files = transfer.files;
}
function choosePhotos() {
    const files = photoPreviews.map(photo => photo.file);
    for (const file of $('report-photo').files) {
        if (!files.some(existing => existing.name === file.name && existing.size === file.size && existing.lastModified === file.lastModified)) files.push(file);
    }
    photoSelectionError = photoError(files);
    if (!photoSelectionError) {
        files.slice(photoPreviews.length).forEach(file => photoPreviews.push({ file, url: URL.createObjectURL(file) }));
    }
    syncPhotoInput();
    update();
    $('report-form').querySelector('.form-error').textContent = photoSelectionError;
}
export function setStep(next, validate = true) {
    const f = $('report-form');
    if (validate) {
        const fields = [...f.querySelectorAll(`[data-step="${step}"] input,[data-step="${step}"] textarea,[data-step="${step}"] select`)];
        const error = photoSelectionError || photoError([...f.elements.photo.files]);
        if (step === 2 && error) {
            f.querySelector('.form-error').textContent = error;
            return;
        }
        if (step === 2 && f.elements.type.value === 'FOUND' && !photoPreviews.length && !existingPhotos().length) {
            f.querySelector('.form-error').textContent = s.copyAddAPhotoOfTheFoundItemBeforeContinuing;
            return;
        }
        for (const el of fields)
            if (!el.reportValidity())
                return;
    }
    step = Math.max(0, Math.min(3, next));
    f.querySelector('.form-error').textContent = '';
    document.querySelectorAll('[data-step]').forEach(el => el.hidden = Number(el.dataset.step) !== step);
    document.querySelectorAll('[data-step-label]').forEach(el => {
        el.removeAttribute('aria-current');
        if (Number(el.dataset.stepLabel) === step)
            el.setAttribute('aria-current', 'step');
    });
    document.querySelector('[data-action=wizard-back]').hidden = step === 0;
    document.querySelector('[data-action=wizard-next]').hidden = step === 3;
    $('publish-report').hidden = step !== 3;
    if (step === 1) mountLocationPicker();
}
export function advance(delta) {
    setStep(step + delta, delta > 0);
}
export function removePhoto(index) {
    const removed = photoPreviews.splice(Number(index), 1)[0];
    if (removed) URL.revokeObjectURL(removed.url);
    photoSelectionError = '';
    syncPhotoInput();
    update();
    $('report-form').querySelector('.form-error').textContent = '';
    const buttons = $('photo-preview').querySelectorAll('button');
    (buttons[Math.min(Number(index), buttons.length - 1)] || $('report-photo')).focus();
}
export function clearMapLocation() {
    mapLocationCleared = true;
    locationPicker?.clear();
    syncMapFields(null);
}
function update() {
    const f = $('report-form');
    if (!f)
        return;
    const d = Object.fromEntries(new FormData(f));
    d.anonymous = f.elements.anonymous.checked;
    const safe = {};
    for (const k of ['title', 'description', 'type', 'category', 'zone', 'publicSubplace', 'occurredAt', 'anonymous'])
        safe[k] = d[k];
    if (mapLocation) Object.assign(safe, { mapLocation: { ...mapLocation } });
    sessionStorage.setItem(key(), JSON.stringify(safe));
    $('proof-count').textContent = `${String(d.privateVerificationDetail || '').length} / 1000`;
    $('formatted-date').textContent = d.occurredAt ? date(Date.parse(d.occurredAt + '+06:00')) : '';
    const photos = photoPreviews.length ? photoPreviews.map(photo => photo.url) : existingPhotos();
    $('public-preview').innerHTML = card({ title: d.title || s.copyYourItemInAFewWords, description: d.description, type: d.type, category: d.category, zone: d.zone, publicSubplace: d.publicSubplace, anonymous: d.anonymous, reporter: d.anonymous ? null : { name: state.user?.name }, createdAt: Date.now(), id: 'preview', publicImageUrl: photos[0] });
    $('public-preview').querySelectorAll('a').forEach(a => {
        a.removeAttribute('href');
        a.removeAttribute('aria-label');
    });
    $('photo-count').textContent = s.photoSelectionCount.replace('{count}', photos.length).replace('{max}', maxPhotos);
    $('photo-preview').innerHTML = photos.map((url, index) => `<figure class="photo-preview"><img src="${esc(url)}" alt="${s.copySelectedPhoto} ${index + 1}" width="640" height="480"><figcaption>${index === 0 ? `<span class="chip">${s.coverPhoto}</span>` : ''}${photoPreviews.length ? `<button type="button" class="button ghost" data-action="remove-photo" data-id="${index}" aria-label="${s.copyRemovePhoto} ${index + 1}">${icon('close', 16)} ${s.copyRemovePhoto}</button>` : ''}</figcaption></figure>`).join('');
    clearTimeout(previewTimer);
    const version = ++previewVersion;
    previewTimer = setTimeout(async () => {
        if (!d.title || d.title.length < 3)
            return;
        try {
            const result = await api('/api/items/preview-matches', safe);
            if (version !== previewVersion || !$('match-preview'))
                return;
            $('match-preview').innerHTML = result.candidates.length ? result.candidates.map(c => `<p>
<span class="chip match">${s.possible}</span> ${esc(c.title)}</p>`).join('') : `<p class="small muted">${s.copyNoFamiliarDetailsYetNewReportsMayBringA}</p>`;
        }
        catch {
            $('match-preview') && ($('match-preview').textContent = s.copyMatchPreviewIsTakingAMomentYouCanStill);
        }
    }, 450);
}
export async function publish(form) {
    for (const el of form.querySelectorAll('[required]')) {
        if (!el.checkValidity()) {
            setStep(Number(el.closest('[data-step]').dataset.step), false);
            el.reportValidity();
            return;
        }
    }
    const error = photoSelectionError || photoError([...form.elements.photo.files]);
    if (error || (form.elements.type.value === 'FOUND' && !photoPreviews.length && !existingPhotos().length)) {
        setStep(2, false);
        form.querySelector('.form-error').textContent = error || s.copyAddAPhotoOfTheFoundItemBeforeContinuing;
        return;
    }
    const body = new FormData(form);
    if (!form.elements.photo.files[0]?.size)
        body.delete('photo');
    body.set('sensitive', String(form.elements.sensitive.checked));
    body.set('anonymous', String(form.elements.anonymous.checked));
    if (mapLocation) {
        body.set('mapLatitude', String(mapLocation.lat));
        body.set('mapLongitude', String(mapLocation.lng));
        body.set('mapPrecision', mapLocation.precision);
        body.set('mapRadiusMeters', String(mapLocation.radiusMeters || 0));
    } else if (mapLocationCleared) body.set('mapClear', 'true');
    const id = state.editId;
    const returnToClaim = !id && claimTarget;
    if (id) body.set('expectedUpdatedAt', String(state.draft.editedAt || 0));
    const result = await api('/api/items' + (id ? '/' + encodeURIComponent(id) : ''), body, id ? 'PATCH' : 'POST');
    sessionStorage.removeItem(key());
    await refresh();
    toast(id ? s.copyYourReportIsUpdated : s.copyYourSignalIsOutThereWeLlHelpYou);
    if (returnToClaim) state.pendingClaim = { itemId: returnToClaim, lostItemId: result.item.id };
    location.hash = 'detail/' + encodeURIComponent(returnToClaim || result.item.id);
}
