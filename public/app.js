// ==================== STATE ====================
let currentUser = null;
let currentView = 'feed';
let feedStatusFilter = 'ALL';
let feedSort = 'newest';
let reportType = 'LOST';
let editState = null;
let pendingIntent = null;
let reportGeneration = 0;
let matchScope = 'mine';
let dialogOpener = null;
let notificationRead = null;
let unreadRevision = 0;
let maxPhotoBytes = 5 * 1024 * 1024;
let activeModalItem = null;
let authMode = 'login';
let lastDismissedMatchId = null;
let toastTimer = null;
let searchDebounce = null;
let previewDebounce = null;
let accountGeneration = 0;
let sessionRequestId = 0;
let feedRequestId = 0;
let matchesRequestId = 0;
let activityRequestId = 0;
let notificationsRequestId = 0;
let detailRequest = null;
let previewRequestId = 0;

// ==================== HELPERS ====================
const byId = (id) => document.getElementById(id);
const sessionChannel = 'BroadcastChannel' in window ? new BroadcastChannel('campusfind-session') : null;
const campusClock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const campusDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric' });

function occurrence(item) {
  return `${item.type === 'LOST' ? 'Last seen' : 'Found time'}: ${item.occurredAt ? `${campusClock.format(item.occurredAt)} (Asia/Dhaka)` : 'Not specified'}`;
}

function jumpTo(id) {
  const el = byId(id);
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'start' });
}

function showDialog(id, opener = document.activeElement) {
  const dialog = byId(id);
  if (id !== 'detail-modal' && detailRequest) closeModal(false);
  if (dialog.open) return;
  dialogOpener = opener;
  if (!history.state?.dialog) history.pushState({ dialog: true }, '');
  dialog.classList.add('open');
  dialog.showModal();
}

function hideDialog(id, back) {
  const dialog = byId(id);
  if (!dialog.open) return;
  dialog.classList.remove('open');
  dialog.close();
  const opener = dialogOpener?.isConnected && dialogOpener !== document.body && !dialogOpener.disabled && dialogOpener.getClientRects().length ? dialogOpener :
    [...document.querySelectorAll(`[data-nav="${currentView}"], [data-mobile-nav="${currentView}"]`)].find((el) => el.getClientRects().length);
  opener?.focus({ preventScroll: true });
  dialogOpener = null;
  if (back && history.state?.dialog) history.back();
}

function timeAgo(ts) {
  const mins = Math.max(1, Math.floor((Date.now() - ts) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function matchScore(score) {
  return `Match score: ${score}/100`;
}

function renderEvidence({ method, fields, sharedKinds }, lost, found, expanded = false) {
  const labels = { title: 'Title', description: 'Description', category: 'Category', zone: 'Campus zone', locationDetail: 'Specific location', occurredAt: 'Occurrence time <span class="compare-zone">Asia/Dhaka</span>' };
  const methodLabel = { lexical: 'Lexical', 'neural-assisted': 'Neural-assisted', unrecorded: 'Unrecorded' }[method];
  const value = (key, fact) => fact === null ? '<span class="compare-empty">Not provided</span>' : key === 'occurredAt'
    ? `<time datetime="${new Date(fact).toISOString()}">${campusClock.format(fact)}</time>` : escapeHtml(fact);
  const photo = (report) => report?.publicImageUrl ? `<div class="comparison-photo">${renderItemVisual(report)}</div>`
    : `<span class="compare-empty">${report ? 'No public photo' : 'Draft photo not shown'}</span>`;
  const rows = fields.map(({ key, state, lost, found }) => {
    const status = state === 'different' && (key === 'title' || key === 'description') ? 'Wording differs'
      : { shared: 'Shared', different: 'Different', missing: 'Missing' }[state];
    return `<tr data-state="${escapeHtml(state)}"><th scope="row">${labels[key]} <span class="compare-state">${status}</span></th><td>${value(key, lost)}</td><td>${value(key, found)}</td></tr>`;
  }).join('');
  return `<details class="comparison"${expanded ? ' open' : ''}>
    <summary>Compare public details</summary>
    <table class="compare-table" aria-label="Public report comparison"><thead><tr><th scope="col">Public detail</th><th scope="col">Lost ${lost ? 'report' : 'draft'}</th><th scope="col">Found ${found ? 'report' : 'draft'}</th></tr></thead>
      <tbody>${rows}${lost?.publicImageUrl || found?.publicImageUrl ? `<tr><th scope="row">Public photo <span class="compare-state">For reference</span></th><td>${photo(lost)}</td><td>${photo(found)}</td></tr>` : ''}</tbody></table>
    <div class="comparison-notes">${sharedKinds.length ? `<p>Both reports mention: <strong>${escapeHtml(sharedKinds.join(', '))}</strong>.</p>` : ''}
      ${fields.some((f) => f.state === 'different') ? '<p>Different wording alone does not prove a contradiction.</p>' : ''}
      <p>Method: ${escapeHtml(methodLabel)} &middot; Photos are not scored.</p></div></details>`;
}

function fallbackImage(img) {
  const note = document.createElement('span');
  note.className = 'no-photo';
  note.textContent = 'Photo unavailable';
  img.parentElement.replaceChildren(note);
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'include',
    ...options,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw Object.assign(new Error(data?.error || 'Request failed'), { status: res.status });
  }
  return res.json();
}

function showToast(msg, showUndo = false) {
  const toast = document.getElementById('toast');
  const undoBtn = document.getElementById('toast-undo');
  document.getElementById('toast-message').textContent = msg;
  undoBtn.classList.toggle('hidden', !showUndo);
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, showUndo ? 4500 : 2800);
}

function hideToast() {
  document.getElementById('toast').classList.remove('show');
}

function clearPrivateState(keepGuestIntent = false) {
  if (!keepGuestIntent) closeAuthModal(false);
  matchScope = 'mine';
  notificationRead = null;
  unreadRevision++;
  lastDismissedMatchId = null;
  resetReportForm();
  hideToast();
  document.getElementById('toast-message').textContent = '';
  document.getElementById('toast-undo').classList.add('hidden');
  document.getElementById('toast-undo').disabled = false;
  document.getElementById('activity-content').innerHTML = '';
  document.getElementById('matches-container').innerHTML = '';
  document.getElementById('notif-dot').classList.add('hidden');
  ['nav-match-count', 'mobile-match-count'].forEach((id) => {
    const badge = document.getElementById(id);
    badge.textContent = '0';
    badge.classList.add('hidden');
  });
  byId('matches-error').textContent = '';
  byId('page-error').textContent = '';
  closeNotifModal(false);
  closeModal(false);
  if (!keepGuestIntent && history.state?.dialog) history.replaceState(null, '');
}

// ==================== THUMBNAIL RENDERER ====================
function renderItemVisual(item, loading = 'lazy') {
  if (!item.publicImageUrl) return '<span class="no-photo">No public photo</span>';
  return `<img src="${escapeHtml(item.publicImageUrl)}" alt="Public photo: ${escapeHtml(item.title)}" loading="${loading}" decoding="async" onerror="fallbackImage(this)" class="w-full h-full" />${item.sensitive ? '<span class="masked-label">Masked photo</span>' : ''}`;
}

// ==================== AUTH ====================
async function loadSession(resetAccount = false, signingInAs = null) {
  const requestId = ++sessionRequestId;
  const revision = unreadRevision;
  const demoAccounts = document.getElementById('demo-accounts');
  demoAccounts.hidden = true;
  if (resetAccount) {
    accountGeneration++;
    currentUser = null;
    clearPrivateState();
    if (currentView === 'report') byId('view-report').classList.add('hidden');
    document.getElementById('auth-btn').textContent = 'Sign In';
    document.getElementById('auth-btn').onclick = openAuthModal;
    document.getElementById('notif-btn').classList.add('hidden');
  }
  const generation = accountGeneration;
  try {
    const data = await api('/api/auth/me');
    if (requestId !== sessionRequestId || generation !== accountGeneration) return false;
    if (currentUser?.id !== data.user?.id) {
      accountGeneration++;
      // Only the explicit guest login that issued this cookie can continue a journey.
      clearPrivateState(!currentUser && signingInAs === data.user?.id && byId('auth-modal').open);
    }
    currentUser = data.user || null;
    demoAccounts.hidden = data.demoEnabled !== true;
    const authBtn = document.getElementById('auth-btn');
    const notifBtn = document.getElementById('notif-btn');
    const notifDot = document.getElementById('notif-dot');

    if (currentUser) {
      authBtn.innerHTML = `<span class="account-name">${escapeHtml(currentUser.name.split(' ')[0])}</span> · Sign Out`;
      authBtn.onclick = handleLogout;
      notifBtn.classList.remove('hidden');
      if (currentView === 'report') byId('view-report').classList.remove('hidden');
      if (revision === unreadRevision || generation !== accountGeneration || resetAccount) notifDot.classList.toggle('hidden', !data.unreadNotifications);
    } else {
      authBtn.textContent = 'Sign In';
      authBtn.onclick = openAuthModal;
      notifBtn.classList.add('hidden');
      notifDot.classList.add('hidden');
      if (currentView === 'report') switchView('feed', true);
    }
    return true;
  } catch (err) {
    if (requestId === sessionRequestId && generation === accountGeneration) {
      if (byId('auth-modal').open) byId('auth-error').textContent = `${err.message} Try signing in again.`;
      else byId('page-error').textContent = `${err.message} Reload the page to check your session.`;
    }
    return false;
  }
}

function openAuthModal() {
  byId('auth-context').textContent = pendingIntent?.action === 'claim' ? 'Sign in to continue with this Found report.' :
    pendingIntent ? `Sign in to report a ${pendingIntent.action.toLowerCase()} item.` : 'Sign in to report items and manage claims.';
  showDialog('auth-modal');
}
function closeAuthModal(back = true) {
  pendingIntent = null;
  hideDialog('auth-modal', back);
  byId('auth-form').reset();
  byId('auth-context').textContent = '';
  byId('auth-error').textContent = '';
  if (authMode !== 'login') toggleAuthMode();
}

function toggleAuthMode() {
  authMode = authMode === 'login' ? 'register' : 'login';
  document.getElementById('auth-modal-title').textContent =
    authMode === 'login' ? 'Sign in to CampusFind' : 'Create Account';
  document.getElementById('auth-submit-btn').textContent =
    authMode === 'login' ? 'Sign In' : 'Create Account';
  document.getElementById('auth-toggle-mode').textContent =
    authMode === 'login' ? 'Need an account? Register' : 'Already have an account? Sign In';
  document.getElementById('auth-name-wrap').classList.toggle('hidden', authMode === 'login');
  document.getElementById('auth-sid-wrap').classList.toggle('hidden', authMode === 'login');
  byId('auth-name').required = authMode === 'register';
  byId('auth-error').textContent = '';
  const password = document.getElementById('auth-password');
  password.minLength = authMode === 'login' ? 1 : 12;
  password.autocomplete = authMode === 'login' ? 'current-password' : 'new-password';
  password.placeholder = authMode === 'login' ? 'Password' : 'At least 12 characters';
}

function demoLogin(email) {
  if (!byId('demo-accounts').hidden) return signIn('login', { email, password: 'demo1234' });
}

function handleAuthSubmit(e) {
  e.preventDefault();
  return signIn(authMode, {
    email: byId('auth-email').value.trim(), password: byId('auth-password').value,
    ...(authMode === 'register' ? { name: byId('auth-name').value.trim(), studentId: byId('auth-sid').value.trim() } : {}),
  });
}

async function signIn(mode, fields) {
  const authBtn = document.getElementById('auth-btn');
  if (authBtn.disabled) return;
  const intent = pendingIntent;
  const controls = [...document.querySelectorAll('#auth-modal button:not([aria-label]), #auth-modal input')];
  controls.forEach((control) => { control.disabled = true; });
  authBtn.disabled = true;
  byId('auth-error').textContent = '';
  try {
    const { user } = await api(`/api/auth/${mode}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fields) });
    sessionChannel?.postMessage('changed');
    if (!await loadSession(false, intent === pendingIntent ? user.id : null) || currentUser?.id !== user.id) return;
    const next = pendingIntent === intent ? intent : null;
    closeAuthModal(!next);
    showToast(`Welcome, ${currentUser.name}`);
    if (next?.action === 'claim') await openModal(next.foundId);
    else if (next) switchView('report', false, next.action);
    if (currentView === 'feed' && !next) loadFeed();
    await Promise.all([loadMatches(), loadActivity()]);
  } catch (err) {
    if (byId('auth-modal').open) byId('auth-error').textContent = `${err.message} Check your details and try again.`;
  } finally {
    controls.forEach((control) => { control.disabled = false; });
    authBtn.disabled = false;
  }
}

async function handleLogout() {
  const btn = document.getElementById('auth-btn');
  if (btn.disabled) return;
  btn.disabled = true;
  byId('page-error').textContent = '';
  try {
    await api('/api/auth/logout', { method: 'POST' });
    sessionChannel?.postMessage('changed');
    await loadSession(true);
    showToast('Signed out');
    await Promise.all([loadFeed(), loadMatches(), currentView === 'activity' ? loadActivity() : null]);
  } catch (err) {
    byId('page-error').textContent = `${err.message} Could not confirm sign out. Check your connection and try Sign Out again.`;
  } finally {
    btn.disabled = false;
  }
}

// ==================== NOTIFICATIONS ====================
function noticeAction(title) {
  // Legacy notice bodies can contain pickup details. Only navigate to the authorized view.
  if (/reject|not approved/i.test(title)) return { status: 'REJECTED', label: 'Claim not approved', link: 'View case history', rank: 2 };
  if (/complet|returned/i.test(title)) return { status: 'COMPLETED', label: 'Handover completed', link: 'View case history', rank: 2 };
  if (/^(pickup|claim) update$/i.test(title)) return { label: 'Check the current status in My Activity.', link: 'View related claims', rank: 0 };
  if (/approv|renew|pickup|code/i.test(title)) return { status: 'APPROVED', label: 'Pickup update', link: 'Open pickup in My Activity', rank: 0 };
  if (/claim|review|proof/i.test(title)) return { status: 'PENDING', label: 'Ownership claim to review', link: 'Review claim in My Activity', rank: 0 };
  return { label: 'Report update', link: 'Open related report', rank: 1 };
}

async function openNotice(button) {
  const itemId = button.dataset.item;
  if (button.dataset.report && itemId) {
    switchView('feed');
    return openModal(itemId);
  }
  if (!await switchView('activity')) return;
  const content = byId('activity-content');
  const rows = [...content.querySelectorAll(`[data-case="${CSS.escape(itemId)}"]`)];
  const status = button.dataset.status;
  // Staff may see both cards for their own claim. Review notices address the reviewer.
  const claimant = rows.filter((row) => row.dataset.claimRole === 'claimant');
  const related = status !== 'PENDING' && claimant.length ? claimant : rows.filter((row) => row.dataset.claimRole === 'reviewer');
  const matches = related.filter((row) => row.dataset.claimStatus === status);
  let target;
  if (matches.length === 1) target = matches[0];
  else {
    const cards = matches.length ? matches : related;
    target = document.createElement('section');
    target.tabIndex = -1;
    target.className = 'space-y-3';
    target.setAttribute('aria-labelledby', 'related-claims-heading');
    target.innerHTML = `<h2 id="related-claims-heading" class="text-base font-bold">Related claims (${cards.length})</h2>
      <p class="text-xs text-[#58665F]">${cards.length ? 'This notice identifies the report, not an individual claim.' : 'No claims for this report are available to this account.'}</p>
      <button type="button" onclick="loadActivity()" class="btn-secondary px-3 py-2 text-xs">Show all activity</button>`;
    target.append(...cards);
    content.replaceChildren(target);
  }
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'start' });
}

async function openNotifications() {
  if (!currentUser) {
    openAuthModal();
    return;
  }
  const generation = accountGeneration;
  const requestId = ++notificationsRequestId;
  showDialog('notif-modal');
  const list = document.getElementById('notif-list');
  const error = byId('notif-error');
  error.textContent = '';
  list.innerHTML = '<div class="text-xs text-[#58665F]">Loading...</div>';
  try {
    // A second opening must see the first displayed batch's committed read state.
    if (notificationRead) await notificationRead;
    if (generation !== accountGeneration || requestId !== notificationsRequestId) return;
    const { notifications } = await api('/api/auth/notifications');
    if (generation !== accountGeneration || requestId !== notificationsRequestId) return;
    if (notifications.length === 0) {
      list.innerHTML = '<div class="text-xs text-[#58665F]">No notifications yet.</div>';
      return;
    }
    const displayed = notifications.map((n) => ({ ...n, ...noticeAction(n.title) }))
      .sort((a, b) => Number(a.read) - Number(b.read) || a.rank - b.rank);
    list.innerHTML = displayed.map((n) => `
      <div data-notice-id="${escapeHtml(n.id)}" class="p-3 rounded-[8px] border border-[#D6DED8] bg-[#F5F6F2] space-y-1">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold text-[#1C2420]">${n.read ? '' : '<span class="text-[#176B55]">Unread &middot; </span>'}${escapeHtml(n.title.replace(/[0-9০-৯]{6}/g, '[private]'))}</span>
          <span class="text-[10px] text-[#58665F] tabular-nums">${timeAgo(n.createdAt)}</span>
        </div>
        <p class="text-xs text-[#58665F]">${n.rank === 1 && /match/i.test(n.title) ? escapeHtml(n.message.replace(/[0-9০-৯]{6}/g, '[private]')) : n.label}</p>
        <button type="button" data-item="${escapeHtml(n.itemId)}" data-status="${escapeHtml(n.status)}" ${n.rank === 1 ? 'data-report="true"' : ''} onclick="openNotice(this)" class="text-xs font-semibold text-[#176B55] hover:underline">${n.link} &rarr;</button>
      </div>
    `).join('');
    const ids = displayed.filter((n) => !n.read).map((n) => n.id);
    if (!ids.length) return;
    notificationRead = api('/api/auth/notifications/read', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }),
    }).then(({ unreadNotifications }) => {
      if (generation !== accountGeneration) return;
      unreadRevision++;
      byId('notif-dot').classList.toggle('hidden', !unreadNotifications);
    }).catch((err) => {
      if (generation === accountGeneration && requestId === notificationsRequestId) error.textContent = `${err.message} Reopen notifications to retry marking these as read.`;
    });
    await notificationRead;
  } catch (err) {
    if (generation !== accountGeneration || requestId !== notificationsRequestId) return;
    error.textContent = `${err.message} Try loading your notifications again.`;
    list.innerHTML = '<button class="btn-secondary px-3 py-2 text-xs" onclick="openNotifications()">Retry</button>';
  }
}
function closeNotifModal(back = true) {
  notificationsRequestId++;
  hideDialog('notif-modal', back);
  byId('notif-error').textContent = '';
  document.getElementById('notif-list').innerHTML = '';
}

// ==================== NAVIGATION ====================
function switchView(view, replaceHistory = false, type = 'LOST') {
  const views = ['feed', 'matches', 'report', 'activity'];
  if (!views.includes(view)) view = 'feed';
  closeAuthModal(false);
  closeNotifModal(false);
  closeModal(false);
  resetReportForm(type);
  byId('page-error').textContent = '';
  byId('matches-error').textContent = '';
  if (view === 'report' && !currentUser) {
    if (currentView === 'report') switchView('feed', true);
    if (location.hash === '#report') history.replaceState(null, '', `#${currentView === 'report' ? 'feed' : currentView}`);
    pendingIntent = { action: type };
    openAuthModal();
    if (currentView === 'feed' && !byId('feed-grid').childElementCount) return loadFeed();
    return;
  }
  activityRequestId++;
  byId('activity-content').replaceChildren();

  // Update the URL without triggering a second view load from hashchange.
  const hash = `#${view}`;
  if (window.location.hash !== hash || history.state?.dialog) {
    if (replaceHistory || history.state?.dialog) {
      window.history.replaceState(null, '', hash);
    } else {
      window.history.pushState(null, '', hash);
    }
  }

  currentView = view;
  views.forEach((v) => {
    document.getElementById(`view-${v}`).classList.toggle('hidden', v !== view);
  });
  document.querySelectorAll('[data-nav]').forEach((btn) => {
    const active = btn.dataset.nav === view;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-current', active ? 'page' : 'false');
  });
  document.querySelectorAll('[data-mobile-nav]').forEach((btn) => {
    const active = btn.dataset.mobileNav === view;
    btn.className = active
      ? 'px-2.5 py-1.5 rounded-[8px] bg-[#E9EDE7] text-[#1C2420] font-semibold flex items-center gap-1'
      : 'px-2.5 py-1.5 rounded-[8px] text-[#58665F] flex items-center gap-1';
    btn.setAttribute('aria-current', active ? 'page' : 'false');
  });

  window.scrollTo(0, 0);
  if (view === 'feed') return loadFeed();
  if (view === 'matches') return loadMatches();
  if (view === 'report') return updateLiveMatches();
  if (view === 'activity') return loadActivity();
}

// ==================== VIEW 1: LIVE FEED ====================
async function loadFeed() {
  const generation = accountGeneration;
  const requestId = ++feedRequestId;
  const q = document.getElementById('feed-search').value.trim();
  const category = document.getElementById('filter-category').value;
  const zone = document.getElementById('filter-zone').value;
  feedSort = document.getElementById('feed-sort').value;
  document.getElementById('clear-search').classList.toggle('hidden', !q);
  byId('clear-filters').hidden = !q && feedStatusFilter === 'ALL' && category === 'ALL' && zone === 'ALL' && feedSort === 'newest';
  document.querySelectorAll('#status-filter-group button').forEach((btn) => {
    const active = btn.dataset.status === feedStatusFilter;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  const params = new URLSearchParams({ type: feedStatusFilter, category, zone, sort: feedSort });
  if (q) params.set('q', q);

  const grid = document.getElementById('feed-grid');
  const count = document.getElementById('feed-count-label');
  count.textContent = 'Loading listings...';
  grid.innerHTML = '<div class="col-span-full card-surface p-10 text-center text-xs text-[#58665F]">Loading listings...</div>';
  try {
    const { items } = await api(`/api/items?${params.toString()}`);
    if (generation !== accountGeneration || requestId !== feedRequestId) return;
    count.textContent = `Showing ${items.length} listing${items.length === 1 ? '' : 's'}`;

    if (items.length === 0) {
      grid.innerHTML = `
        <div class="col-span-full card-surface p-10 text-center space-y-2">
          <div class="text-sm font-semibold text-[#1C2420]">No matching items found</div>
          <p class="text-xs text-[#58665F]">Try another word or clear the filters. You can also publish your own report.</p>
          <div class="pt-2 flex flex-wrap items-center justify-center gap-2">
            <button type="button" onclick="clearFeedFilters()" class="btn-secondary px-4 py-2 text-xs">Clear Filters</button>
            <button type="button" onclick="switchView('report')" class="btn-primary px-4 py-2 text-xs">Report an Item</button>
          </div>
        </div>`;
      return;
    }

    grid.innerHTML = items.map((item, index) => `
      <article class="listing card-surface">
        ${item.publicImageUrl ? `<div class="listing-media">${renderItemVisual(item, index < 2 ? 'eager' : 'lazy')}</div>` : ''}
        <div class="listing-body">
          <div class="listing-meta"><span class="board-badge ${item.type === 'LOST' ? 'badge-lost' : 'badge-found'}">${item.type === 'LOST' ? 'Lost' : 'Found'}</span>
            ${item.status === 'RETURNED' ? '<span class="board-badge badge-returned">Returned</span>' : item.step >= 3 ? '<span class="board-badge badge-match">Claim in progress</span>' : ''}
            <time class="tabular-nums" datetime="${new Date(item.createdAt).toISOString()}">Posted ${campusDate.format(item.createdAt)}</time></div>
          <h3>${escapeHtml(item.title)}</h3>
          <p class="listing-location">${escapeHtml(item.location)}${item.category ? ` &middot; ${escapeHtml(item.category)}` : ''}</p>
          ${!item.publicImageUrl ? '<p class="listing-note">No public photo</p>' : ''}
          ${item.searchReason ? `<p class="listing-note">${escapeHtml(item.searchReason)}</p>` : ''}
          <div class="listing-footer"><span class="tabular-nums">${escapeHtml(occurrence(item))}</span>
            <button type="button" class="listing-action" data-item-id="${escapeHtml(item.id)}" onclick="openModal(this.dataset.itemId)" aria-haspopup="dialog" aria-label="View report: ${escapeHtml(item.title)}">View report <span aria-hidden="true">&rarr;</span></button></div>
        </div>
      </article>
    `).join('');
  } catch (err) {
    if (generation !== accountGeneration || requestId !== feedRequestId) return;
    count.textContent = 'Could not load listings';
    grid.innerHTML = `
      <div class="col-span-full card-surface p-10 text-center space-y-2">
        <div class="text-sm font-semibold text-[#1C2420]">Could not load listings</div>
        <p class="text-xs text-red-600">${escapeHtml(err.message)}</p>
        <div class="pt-2"><button type="button" onclick="loadFeed()" class="btn-secondary px-4 py-2 text-xs">Retry</button></div>
      </div>`;
  }
}

function clearFeedSearch() {
  document.getElementById('feed-search').value = '';
  loadFeed();
}

function clearFeedFilters() {
  document.getElementById('feed-search').value = '';
  document.getElementById('filter-category').value = 'ALL';
  document.getElementById('filter-zone').value = 'ALL';
  document.getElementById('feed-sort').value = 'newest';
  feedStatusFilter = 'ALL';
  loadFeed();
}

// ==================== VIEW 2: AI MATCHES ====================
function matchHeading(item) {
  const lost = item.type === 'LOST';
  return `<div class="match-side"><span class="board-badge ${lost ? 'badge-lost' : 'badge-found'}">${lost ? 'Lost' : 'Found'} report</span>
    <h2>${escapeHtml(item.title)}</h2><p>${escapeHtml(item.location)} &middot; Posted ${timeAgo(item.createdAt)}</p></div>`;
}

async function loadMatches() {
  const generation = accountGeneration;
  const requestId = ++matchesRequestId;
  const container = document.getElementById('matches-container');
  byId('match-scope').hidden = !currentUser;
  document.querySelectorAll('[data-scope]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.scope === matchScope);
    btn.setAttribute('aria-pressed', String(btn.dataset.scope === matchScope));
  });
  if (!currentUser) {
    document.getElementById('nav-match-count').classList.add('hidden');
    document.getElementById('mobile-match-count').classList.add('hidden');
    container.innerHTML = `
      <div class="card-surface p-10 text-center space-y-3">
        <div class="text-sm font-semibold text-[#1C2420]">Sign in to compare reports</div>
        <p class="text-xs text-[#58665F]">Match suggestions are available after you sign in. You can still browse every public report in the Live Feed.</p>
        <div class="pt-1 flex flex-wrap items-center justify-center gap-2">
          <button type="button" onclick="openAuthModal()" class="btn-primary px-4 py-2 text-xs">Sign in or sign up</button>
          <button type="button" onclick="switchView('feed')" class="btn-secondary px-4 py-2 text-xs">Browse reports</button>
        </div>
      </div>`;
    return;
  }
  container.innerHTML = '<div class="card-surface p-10 text-center text-xs text-[#58665F]">Loading match suggestions...</div>';
  try {
    const { matches: campus } = await api('/api/items/matches');
    if (generation !== accountGeneration || requestId !== matchesRequestId) return;
    const matches = currentUser && matchScope === 'mine' ? campus.filter((m) => [m.lostReport.userId, m.foundCandidate.userId].includes(currentUser.id)) : campus;
    const deskBadge = document.getElementById('nav-match-count');
    const mobBadge = document.getElementById('mobile-match-count');
    deskBadge.textContent = matches.length;
    mobBadge.textContent = matches.length;
    deskBadge.classList.toggle('hidden', matches.length === 0);
    mobBadge.classList.toggle('hidden', matches.length === 0);

    if (matches.length === 0) {
      container.innerHTML = `
        <div class="card-surface p-10 text-center space-y-2">
          <div class="text-sm font-semibold text-[#1C2420]">All caught up</div>
          <p class="text-xs text-[#58665F]">${currentUser && matchScope === 'mine' ? 'No suggestions for your reports. Select All campus reports to browse other comparisons.' : 'No pending campus match suggestions right now.'}</p>
        </div>`;
      return;
    }

    container.innerHTML = matches.map((m, index) => `
      <div data-match-id="${escapeHtml(m.id)}" class="card-surface overflow-hidden">
        <div class="match-pair">${matchHeading(m.lostReport)}${matchHeading(m.foundCandidate)}</div>
        ${renderEvidence(m.evidence, m.lostReport, m.foundCandidate, index === 0)}
        <div class="match-actions">
          <p class="match-rank"><strong class="tabular-nums">${matchScore(m.score)}</strong> &middot; Ranked from public report details. Not proof of ownership.</p>
          <button type="button" onclick="dismissMatch('${escapeHtml(m.id)}')" class="btn-secondary">Hide for me</button>
          ${m.foundCandidate.userId === currentUser?.id ? `<button type="button" onclick="openModal('${escapeHtml(m.lostReport.id)}')" class="btn-primary px-4 py-2 text-xs">View Lost report</button>` :
          `<button type="button" onclick="openModal('${escapeHtml(m.foundCandidate.id)}', '${escapeHtml(m.lostReport.id)}')" class="btn-primary px-4 py-2 text-xs">${m.lostReport.userId === currentUser?.id ? 'This is mine (Verify)' : 'View Found report'}</button>`}
        </div>
      </div>
    `).join('');
  } catch (err) {
    if (generation !== accountGeneration || requestId !== matchesRequestId) return;
    container.innerHTML = `
      <div class="card-surface p-10 text-center space-y-2">
        <div class="text-sm font-semibold text-[#1C2420]">Could not load match suggestions</div>
        <p class="text-xs text-red-600">${escapeHtml(err.message)}</p>
        <div class="pt-2"><button type="button" onclick="loadMatches()" class="btn-secondary px-4 py-2 text-xs">Retry</button></div>
      </div>`;
  }
}

async function refreshMatchSuggestions() {
  const btn = document.getElementById('refresh-matches-btn');
  if (!currentUser) {
    openAuthModal();
    showToast('Sign in to recalculate match scores');
    return;
  }
  if (btn.disabled) return;
  btn.disabled = true;
  const label = btn.textContent;
  btn.textContent = 'Refreshing...';
  const generation = accountGeneration;
  try {
    await api('/api/items/matches/rescore', { method: 'POST' });
    if (generation !== accountGeneration) return;
    await loadMatches();
    if (generation === accountGeneration) showToast('Match scores refreshed');
  } catch (err) {
    if (generation === accountGeneration) byId('matches-error').textContent = `${err.message} Try refreshing scores again.`;
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
}

async function dismissMatch(matchId) {
  if (!currentUser) {
    openAuthModal();
    showToast('Sign in to hide suggestions from your list');
    return;
  }
  const row = document.querySelector(`[data-match-id="${CSS.escape(matchId)}"]`);
  if (!row || row.getAttribute('aria-busy') === 'true') return;
  const generation = accountGeneration;
  const controls = [...row.querySelectorAll('button')];
  row.setAttribute('aria-busy', 'true');
  controls.forEach((control) => { control.disabled = true; });
  try {
    await api(`/api/items/matches/${matchId}/dismiss`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dismissed: true }),
    });
    if (generation !== accountGeneration) return;
    await loadMatches();
    if (generation !== accountGeneration) return;
    lastDismissedMatchId = matchId;
    showToast('Suggestion hidden from your list', true);
  } catch (err) {
    if (generation === accountGeneration) byId('matches-error').textContent = `${err.message} Try hiding the suggestion again.`;
  } finally {
    row.removeAttribute('aria-busy');
    controls.forEach((control) => { control.disabled = false; });
  }
}

async function undoDismissMatch() {
  const btn = document.getElementById('toast-undo');
  if (!currentUser || !lastDismissedMatchId || btn.disabled) return;
  const generation = accountGeneration;
  const matchId = lastDismissedMatchId;
  btn.disabled = true;
  try {
    await api(`/api/items/matches/${matchId}/dismiss`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dismissed: false }),
    });
    if (generation !== accountGeneration) return;
    await loadMatches();
    if (generation !== accountGeneration || lastDismissedMatchId !== matchId) return;
    lastDismissedMatchId = null;
    byId('matches-error').textContent = '';
    hideToast();
  } catch (err) {
    if (generation === accountGeneration && lastDismissedMatchId === matchId) {
      byId('matches-error').innerHTML = `${escapeHtml(err.message)} <button type="button" class="font-semibold hover:underline" onclick="undoDismissMatch()">Retry undo</button>`;
    }
  } finally {
    if (generation === accountGeneration) btn.disabled = false;
  }
}

// ==================== VIEW 3: REPORT FLOW ====================
function resetReportForm(type = 'LOST') {
  reportGeneration++;
  editState = null;
  const form = byId('report-form');
  form.reset();
  form.removeAttribute('aria-busy');
  for (const control of form.elements) control.disabled = false;
  document.getElementById('rep-type-lost').disabled = false;
  document.getElementById('rep-type-found').disabled = false;
  document.getElementById('rep-submit-btn').textContent = 'Publish Report';
  byId('report-context').textContent = 'Only share what you know. Compare possible matches before publishing.';
  byId('report-error').textContent = '';
  setReportType(type, false);
}

function campusInputValue(ms) {
  return new Date(ms + 6 * 3600_000).toISOString().slice(0, 16);
}

function editTimeLeft(deadline) {
  const minutes = Math.max(0, Math.ceil((deadline - Date.now()) / 60_000));
  if (minutes === 0) return 'Editing window ended';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours}h ${rest}m left` : `${rest}m left`;
}

function startEdit(item) {
  switchView('report', false, item.type);
  editState = { id: item.id, expectedUpdatedAt: item.editedAt || 0 };
  updatePhotoRequirement();
  byId('report-heading').textContent = `Edit ${item.type.toLowerCase()} report`;
  byId('report-context').textContent = 'Update this report. Cancel leaves the published version unchanged.';
  document.getElementById('rep-title').value = item.title;
  for (const key of ['category', 'zone']) {
    const select = byId(`rep-${key}`);
    const value = item[key] || '';
    if (![...select.options].some((option) => option.value === value)) {
      const option = new Option(value, value);
      option.dataset.editOption = '';
      select.add(option);
    }
    select.value = value;
  }
  document.getElementById('rep-location-detail').value = item.locationDetail || '';
  document.getElementById('rep-custody').value = item.custody;
  document.getElementById('rep-occurred-at').value = item.occurredAt ? campusInputValue(item.occurredAt) : '';
  document.getElementById('rep-desc').value = item.description || '';
  document.getElementById('rep-photo').value = '';
  document.getElementById('rep-sensitive').checked = Boolean(item.sensitive);
  document.getElementById('rep-private').value = item.privateVerificationDetail || '';
  document.getElementById('rep-type-lost').disabled = true;
  document.getElementById('rep-type-found').disabled = true;
  document.getElementById('rep-submit-btn').textContent = 'Save changes';
  updateLiveMatches();
  document.getElementById('rep-title').focus();
}

function startLinkedReport() {
  const foundId = activeModalItem.id;
  switchView('report');
  pendingIntent = { action: 'claim', foundId };
  byId('rep-type-found').disabled = true;
  byId('report-context').textContent = 'Publish your Lost report to return to the Found item. You will add private ownership proof there.';
  byId('rep-title').focus();
}

function updatePhotoRequirement() {
  const photo = byId('rep-photo');
  photo.required = reportType === 'FOUND' && !editState;
  byId('rep-photo-label').textContent = photo.required ? 'Item Photo (Required)' : 'Item Photo (Optional)';
}

function setReportType(type, scan = true) {
  reportType = type;
  byId('custody-field').hidden = type !== 'FOUND';
  updatePhotoRequirement();
  byId('report-heading').textContent = `Report a ${type.toLowerCase()} item`;
  const btnLost = document.getElementById('rep-type-lost');
  const btnFound = document.getElementById('rep-type-found');
  if (type === 'LOST') {
    btnLost.className = 'px-4 py-1.5 text-xs font-semibold rounded-[6px] btn-primary';
    btnFound.className = 'px-4 py-1.5 text-xs font-semibold rounded-[6px] text-[#58665F]';
    document.getElementById('live-match-target').textContent = 'Scanning FOUND items';
  } else {
    btnFound.className = 'px-4 py-1.5 text-xs font-semibold rounded-[6px] btn-primary';
    btnLost.className = 'px-4 py-1.5 text-xs font-semibold rounded-[6px] text-[#58665F]';
    document.getElementById('live-match-target').textContent = 'Scanning LOST items';
  }
  btnLost.setAttribute('aria-pressed', String(type === 'LOST'));
  btnFound.setAttribute('aria-pressed', String(type === 'FOUND'));
  if (scan) updateLiveMatches();
}

async function updateLiveMatches({ debounce = false, reset = false } = {}) {
  clearTimeout(previewDebounce);
  const generation = accountGeneration;
  const requestId = ++previewRequestId;
  const title = document.getElementById('rep-title').value.trim();
  const description = document.getElementById('rep-desc').value.trim();
  const category = document.getElementById('rep-category').value;
  const zone = document.getElementById('rep-zone').value;
  const locationDetail = document.getElementById('rep-location-detail').value.trim();
  const occurredAt = document.getElementById('rep-occurred-at').value;
  const container = document.getElementById('live-match-results');

  if (reset || (!title && !description)) {
    container.removeAttribute('aria-busy');
    container.innerHTML = `
      <div class="bg-[#F5F6F2] border border-[#D6DED8] rounded-[8px] p-4 space-y-1.5">
        <div class="text-xs font-semibold text-[#1C2420]">Real-Time AI Matching Active</div>
        <p class="text-xs text-[#58665F]">Start typing (e.g., "মানিব্যাগ", "AirPods", or "Casio") to scan existing opposite-type reports.</p>
      </div>`;
    return;
  }

  container.setAttribute('aria-busy', 'true');
  container.innerHTML = '<p class="text-xs text-[#58665F]">Scanning for matches...</p>';
  if (debounce) {
    previewDebounce = setTimeout(updateLiveMatches, 250);
    return;
  }
  try {
    const { candidates } = await api('/api/items/preview-matches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: reportType, title, description, category, zone, locationDetail, occurredAt }),
    });
    if (generation !== accountGeneration || requestId !== previewRequestId) return;

    if (candidates.length === 0) {
      container.innerHTML = `
        <div class="bg-[#F5F6F2] border border-[#D6DED8] rounded-[8px] p-4 space-y-1">
          <div class="text-xs font-semibold text-[#1C2420]">No strong matches yet</div>
          <p class="text-xs text-[#58665F]">You can still publish your report and check Matches later.</p>
        </div>`;
      return;
    }

    container.innerHTML = candidates.map((c) => `
      <article class="preview-card">
        <button type="button" onclick="openModal('${escapeHtml(c.id)}')">
          <span class="text-sm font-semibold text-[#176B55]">${escapeHtml(c.title)} &rarr;</span>
          <span class="text-xs text-[#58665F]">${escapeHtml(c.location)} &middot; Posted ${timeAgo(c.createdAt)}</span>
          <small class="text-[11px] text-[#58665F] tabular-nums">${matchScore(c.score)}</small>
        </button>
        ${renderEvidence(c.evidence, c.type === 'LOST' ? c : null, c.type === 'FOUND' ? c : null)}
      </article>
    `).join('');
  } catch (err) {
    if (generation !== accountGeneration || requestId !== previewRequestId) return;
    container.innerHTML = `
      <div class="bg-[#F5F6F2] border border-[#D6DED8] rounded-[8px] p-4 space-y-1.5">
        <div class="text-xs font-semibold text-[#1C2420]">Could not scan for matches</div>
        <p class="text-xs text-red-600">${escapeHtml(err.message)}</p>
        <button type="button" onclick="updateLiveMatches()" class="btn-secondary px-3 py-1.5 text-xs">Retry</button>
      </div>`;
  } finally {
    if (requestId === previewRequestId) container.removeAttribute('aria-busy');
  }
}

async function handleReportSubmit(e) {
  e.preventDefault();
  if (!currentUser) {
    switchView('report', true, reportType);
    return;
  }

  const form = e.target;
  if (form.getAttribute('aria-busy') === 'true' || !form.reportValidity()) return;
  const generation = accountGeneration;
  const version = reportGeneration;
  const wasEditing = Boolean(editState);
  const error = byId('report-error');
  error.textContent = '';

  const title = document.getElementById('rep-title').value.trim();
  if (title.length < 2) {
    error.textContent = 'Enter an item title of at least 2 characters.';
    document.getElementById('rep-title').focus();
    return;
  }
  const fileInput = document.getElementById('rep-photo');
  const photo = fileInput.files[0];
  if (photo) {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(photo.type)) {
      error.textContent = 'Choose a PNG, JPEG or WebP photo, or remove it to continue.';
      fileInput.focus();
      return;
    }
    if (photo.size > maxPhotoBytes) {
      error.textContent = `Choose a photo no larger than ${maxPhotoBytes / 1048576} MiB, or remove it to continue.`;
      fileInput.focus();
      return;
    }
  }

  const controls = [...form.elements, byId('rep-type-lost'), byId('rep-type-found')].filter((control) => !control.disabled);
  form.setAttribute('aria-busy', 'true');
  controls.forEach((control) => { control.disabled = true; });
  const btn = document.getElementById('rep-submit-btn');
  btn.textContent = wasEditing ? 'Saving...' : 'Publishing...';

  try {
    const fd = new FormData();
    fd.append('type', reportType);
    fd.append('title', title);
    fd.append('category', document.getElementById('rep-category').value);
    fd.append('zone', document.getElementById('rep-zone').value);
    fd.append('locationDetail', document.getElementById('rep-location-detail').value.trim());
    fd.append('occurredAt', document.getElementById('rep-occurred-at').value);
    if (reportType === 'FOUND') fd.append('custody', document.getElementById('rep-custody').value);
    if (wasEditing) fd.append('expectedUpdatedAt', String(editState.expectedUpdatedAt));
    fd.append('description', document.getElementById('rep-desc').value.trim());
    fd.append('privateVerificationDetail', document.getElementById('rep-private').value.trim());
    fd.append('sensitive', String(document.getElementById('rep-sensitive').checked));

    if (photo) {
      fd.append('photo', photo);
    }

    const endpoint = wasEditing
      ? `/api/items/${encodeURIComponent(editState.id)}`
      : '/api/items';
    const res = await api(endpoint, { method: wasEditing ? 'PATCH' : 'POST', body: fd });
    if (generation !== accountGeneration || version !== reportGeneration) return;
    const foundId = !wasEditing && reportType === 'LOST' && pendingIntent?.foundId;
    if (wasEditing) {
      const updatedCount = res.matchesUpdated ?? 0;
      showToast(`Report updated. ${updatedCount} suggestion${updatedCount === 1 ? '' : 's'} reconciled.`);
    } else {
      showToast(
        res.matchesCreated
          ? `Report published. ${matchScore(res.bestMatchScore)}. This ranking is not proof of ownership.`
          : `Report ${res.item.id} published to Live Feed`
      );
    }
    const feed = switchView('feed');
    await Promise.all([feed, loadSession(), loadMatches(), foundId ? openModal(foundId, res.item.id) : null]);
  } catch (err) {
    if (generation === accountGeneration && version === reportGeneration) {
      if (err.status >= 400 && err.status < 500) error.textContent = err.message;
      else error.innerHTML = 'We could not confirm whether your report was saved. Check <a href="#activity" target="_blank" rel="noopener" class="font-semibold underline">My Activity in a new tab</a> before retrying.';
    }
  } finally {
    if (version === reportGeneration) {
      form.removeAttribute('aria-busy');
      controls.forEach((control) => { control.disabled = false; });
      btn.textContent = editState ? 'Save changes' : 'Publish Report';
    }
  }
}

// ==================== VIEW 4: MY ACTIVITY & CLAIM VERIFICATION ====================
function renderClaimBadge(status) {
  const [label, className] = {
    PENDING: ['Pending', 'badge-lost'],
    APPROVED: ['Approved / Awaiting pickup', 'badge-match'],
    REJECTED: ['Rejected', 'badge-returned'],
    COMPLETED: ['Completed', 'badge-returned'],
  }[status] || [status, 'badge-returned'];
  return `<span class="${className} text-[11px] font-semibold px-2.5 py-0.5">${escapeHtml(label)}</span>`;
}

async function loadActivity() {
  if (currentView !== 'activity') return;
  const generation = accountGeneration;
  const requestId = ++activityRequestId;
  const container = document.getElementById('activity-content');
  if (!currentUser) {
    container.innerHTML = `
      <div class="card-surface p-10 text-center space-y-3">
        <div class="text-sm font-semibold text-[#1C2420]">Sign in to view your reports and claims</div>
        <p class="text-xs text-[#58665F]">Use your campus account to review claims and track pickups.</p>
        <button type="button" onclick="openAuthModal()" class="btn-primary px-4 py-2 text-xs">Sign In</button>
      </div>`;
    return;
  }

  container.innerHTML = '<div class="card-surface p-10 text-center text-xs text-[#58665F]">Loading your activity...</div>';
  try {
    const { myReports, outgoingClaims, incomingClaims } = await api('/api/claims/my-activity');
    if (generation !== accountGeneration || requestId !== activityRequestId) return;

    const incomingCard = (cl) => {
            const needsLost = !cl.lostItemId;
            const eligibleLost = cl.eligibleLostReports || [];
            const canApprove = cl.itemStatus !== 'RETURNED' && (!needsLost || eligibleLost.length > 0);
            const codeIssue = cl.handoverLocked || cl.handoverAttempts >= 5 ? 'locked' :
              cl.handoverExpired || (cl.handoverCodeExpiresAt && new Date(cl.handoverCodeExpiresAt).getTime() <= Date.now()) ? 'expired' : null;
            return `
            <div tabindex="-1" data-case="${escapeHtml(cl.itemId)}" data-claim-id="${escapeHtml(cl.id)}" data-claim-status="${escapeHtml(cl.status)}" data-claim-role="reviewer" class="card-surface p-5 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="min-w-0">
                  <span class="text-sm font-bold text-[#1C2420]">${escapeHtml(cl.itemTitle)}</span>
                  <span class="text-xs text-[#58665F] ml-2">Claimed by ${escapeHtml(cl.claimantName)} (${escapeHtml(cl.claimantEmail)})</span>
                </div>
                ${renderClaimBadge(cl.status)}
              </div>
              ${cl.lostItemId ? `<div class="text-xs text-[#58665F]">Lost report: ${escapeHtml(cl.lostItemTitle || cl.lostItemId)}</div>` : ''}
              <div data-private class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div class="bg-[#F5F6F2] border border-[#D6DED8] rounded-[8px] p-3">
                  <div class="font-semibold text-[#58665F] mb-1">Your Private Verification Detail</div>
                  <div class="text-[#1C2420]">${escapeHtml(cl.privateVerificationDetail)}</div>
                </div>
                <div class="bg-[#E8F3EE] border border-[#BFDBFE] rounded-[8px] p-3">
                  <div class="font-semibold text-[#176B55] mb-1">Claimant's Submitted Proof</div>
                  <div class="text-[#1C2420]">${escapeHtml(cl.proofText)}</div>
                </div>
              </div>
              ${needsLost && ['PENDING', 'APPROVED'].includes(cl.status) && cl.itemStatus !== 'RETURNED' ? `
                <div class="space-y-1.5">
                  <label for="claim-lost-${escapeHtml(cl.id)}" class="block text-xs font-semibold text-[#1C2420]">Claimant's Lost report</label>
                  <select id="claim-lost-${escapeHtml(cl.id)}" required ${eligibleLost.length ? '' : 'disabled'} class="input-field w-full px-3 py-2 text-xs">
                    <option value="">Select the claimant's unresolved Lost report</option>
                    ${eligibleLost.map((lost) => `<option value="${escapeHtml(lost.id)}">${escapeHtml(lost.title)}</option>`).join('')}
                  </select>
                  <p class="text-xs text-[#58665F]">${eligibleLost.length ? 'This older claim needs a Lost report linked before pickup.' : 'The claimant needs an unresolved Lost report before approval or pickup.'}</p>
                </div>
              ` : ''}
              ${cl.status === 'APPROVED' && cl.handoverCodeExpiresAt ? `<p class="text-xs text-[#58665F] tabular-nums">Pickup expiry: ${campusClock.format(cl.handoverCodeExpiresAt)} (campus time, Asia/Dhaka).</p>` : ''}
              <p class="inline-error" role="alert"></p>
              ${cl.status === 'PENDING' ? `
                <p class="text-xs text-[#58665F]">Compare the private details before approving. <span lang="bn">অনুমোদনের আগে গোপন তথ্য মিলিয়ে নিন।</span></p>
                <div class="flex flex-wrap items-center justify-end gap-2">
                  <button type="button" onclick="reviewClaim('${escapeHtml(cl.id)}', 'REJECTED')" class="btn-secondary px-3.5 py-1.5 text-xs">Reject</button>
                  <button type="button" onclick="reviewClaim('${escapeHtml(cl.id)}', 'APPROVED')" ${canApprove ? '' : 'disabled'} class="btn-primary px-4 py-1.5 text-xs">Approve &amp; Generate Handover Code</button>
                </div>
              ` : cl.status === 'APPROVED' ? cl.itemStatus === 'RETURNED' ? `
                <div class="text-xs text-[#58665F]">This Found report is already Returned. Pickup is unavailable.</div>
              ` : codeIssue ? `
                <div class="flex flex-wrap items-center justify-between gap-2">
                   <p class="text-xs text-[#58665F]">${codeIssue === 'locked' ? 'Pickup code locked after five incorrect attempts.' : 'Pickup code expired.'} Renew it before handover. <span lang="bn">হস্তান্তরের আগে নতুন কোড দিন।</span></p>
                  <button type="button" onclick="reviewClaim('${escapeHtml(cl.id)}', 'APPROVED', true)" ${canApprove ? '' : 'disabled'} class="btn-primary px-4 py-1.5 text-xs">Renew Code</button>
                </div>
              ` : needsLost ? `
                <div class="flex flex-wrap items-center justify-end gap-2">
                  <button type="button" onclick="reviewClaim('${escapeHtml(cl.id)}', 'APPROVED')" ${canApprove ? '' : 'disabled'} class="btn-primary px-4 py-1.5 text-xs">Link Lost Report</button>
                </div>
              ` : `
                <p class="text-xs text-[#58665F]">At pickup, enter the claimant's six digits from My Activity (English or বাংলা). <span lang="bn">হস্তান্তরের সময় দাবিদারের ছয় অঙ্কের কোড লিখুন।</span> Incorrect attempts: ${Number(cl.handoverAttempts) || 0}/5.</p>
                <form onsubmit="completeHandover(event, '${escapeHtml(cl.id)}')" class="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <label for="handover-code-${escapeHtml(cl.id)}" class="sr-only">6-digit handover code for ${escapeHtml(cl.itemTitle)}</label>
                  <input id="handover-code-${escapeHtml(cl.id)}" type="text" inputmode="numeric" autocomplete="off" pattern="[0-9০-৯]{6}" minlength="6" maxlength="6" required placeholder="Enter 6-digit pickup code" class="input-field px-3 py-1.5 text-xs font-mono w-48" />
                  <button type="submit" class="btn-primary px-4 py-1.5 text-xs">Verify Code &amp; Mark Returned</button>
                </form>
              ` : cl.status === 'COMPLETED' ? `<div class="text-xs text-[#276749] font-medium">Handover completed.</div>` : cl.status === 'REJECTED' ? `<div class="text-xs text-[#58665F]">Claim rejected. No pickup is authorized.</div>` : ''}
            </div>
          `;
    };
    const outgoingCard = (cl) => {
            const codeIssue = cl.handoverLocked || cl.handoverAttempts >= 5 ? 'locked' :
              cl.handoverExpired || (cl.handoverCodeExpiresAt && new Date(cl.handoverCodeExpiresAt).getTime() <= Date.now()) ? 'expired' : null;
            return `
            <div tabindex="-1" data-case="${escapeHtml(cl.itemId)}" data-claim-id="${escapeHtml(cl.id)}" data-claim-status="${escapeHtml(cl.status)}" data-claim-role="claimant" class="card-surface p-4 flex flex-col-reverse sm:flex-row sm:flex-wrap items-start sm:items-center justify-between gap-3">
              <div class="space-y-1 min-w-0 w-full sm:w-auto sm:flex-1">
                <div class="text-sm font-semibold text-[#1C2420]">${escapeHtml(cl.itemTitle)} <span class="text-xs text-[#58665F] font-normal">· ${escapeHtml(cl.itemZone)}</span></div>
                ${cl.lostItemId ? `<div class="text-xs text-[#58665F]">Lost report: ${escapeHtml(cl.lostItemTitle || cl.lostItemId)}</div>` : ''}
                <div data-private class="text-xs text-[#58665F]">Your private proof: "${escapeHtml(cl.proofText)}"</div>
                ${cl.status === 'APPROVED' && !codeIssue && cl.handoverCode ? `
                  <p class="text-xs text-[#58665F]">Show the code only at pickup. <span lang="bn">জিনিসটি নেওয়ার সময়ই শুধু কোড দেখান।</span></p>
                  <div data-private class="inline-flex flex-wrap items-center gap-2 max-w-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] px-3 py-1 rounded-[6px] text-xs font-semibold mt-1">
                    Handover Code: <span class="font-mono text-sm tracking-widest">${escapeHtml(cl.handoverCode)}</span>
                    ${cl.contactEmail ? `<span class="font-normal text-[#276749]">· Contact: ${escapeHtml(cl.contactEmail)}</span>` : ''}
                  </div>
                ` : ''}
                ${cl.status === 'APPROVED' && cl.handoverCodeExpiresAt ? `<p class="text-xs text-[#58665F] tabular-nums">Pickup expiry: ${campusClock.format(cl.handoverCodeExpiresAt)} (campus time, Asia/Dhaka).</p>` : ''}
                ${cl.status === 'APPROVED' && codeIssue ? `<p class="text-xs text-[#58665F]">Pickup code ${codeIssue === 'locked' ? 'locked after five incorrect attempts' : 'expired'}. Ask the finder or desk to renew it. <span lang="bn">নতুন কোডের জন্য সন্ধানদাতা বা ডেস্কে যোগাযোগ করুন।</span></p>` : ''}
                ${cl.status === 'PENDING' ? `<p class="text-xs text-[#58665F]">Waiting for finder or desk review.</p>` : cl.status === 'COMPLETED' ? `<p class="text-xs text-[#276749]">Handover completed.</p>` : cl.status === 'REJECTED' ? `<p class="text-xs text-[#58665F]">Claim rejected. No pickup is authorized.</p>` : ''}
              </div>
              ${renderClaimBadge(cl.status)}
            </div>
          `;
    };
    const attention = [], waiting = [], historyCards = [];
    for (const cl of outgoingClaims) (cl.status === 'APPROVED' ? attention : cl.status === 'PENDING' ? waiting : historyCards).push(outgoingCard(cl));
    for (const cl of incomingClaims) (['PENDING', 'APPROVED'].includes(cl.status) && cl.itemStatus !== 'RETURNED' ? attention : historyCards).push(incomingCard(cl));
    const section = (label, cards) => cards.length ? `<section class="space-y-3"><h2 class="text-base font-bold">${label} (${cards.length})</h2>${cards.join('')}</section>` : '';
    container.innerHTML = `
      ${section('Pickup &amp; review', attention)}${section('Waiting for review', waiting)}
      ${!attention.length && !waiting.length ? '<p class="card-surface p-4 text-sm text-[#58665F]">No claims awaiting review or pickup.</p>' : ''}
      ${section('Claim history', historyCards)}
      <!-- My Reports -->
      <div class="space-y-3">
        <h2 class="text-base font-bold text-[#1C2420]">My Reports (${myReports.length})</h2>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          ${myReports.map((r) => `
            <div role="button" tabindex="0" onclick="openModal('${escapeHtml(r.id)}')" class="card-surface card-surface-interactive p-4 cursor-pointer flex items-center justify-between gap-3">
              <div class="min-w-0">
                <div class="text-sm font-semibold text-[#1C2420] truncate">${escapeHtml(r.title)}</div>
                <div class="text-xs text-[#58665F]">${escapeHtml(r.location)} · Step ${r.step}/4 (${escapeHtml(r.status)})</div>
              </div>
              <span class="${r.type === 'LOST' ? 'badge-lost' : 'badge-found'} text-[10px] font-semibold px-2 py-0.5 shrink-0">${r.type}</span>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    return true;
  } catch (err) {
    if (generation !== accountGeneration || requestId !== activityRequestId) return;
    container.innerHTML = `
      <div class="card-surface p-10 text-center space-y-2">
        <div class="text-sm font-semibold text-[#1C2420]">Could not load your activity</div>
        <p class="text-xs text-red-600">${escapeHtml(err.message)}</p>
        <div class="pt-2"><button type="button" onclick="loadActivity()" class="btn-secondary px-4 py-2 text-xs">Retry</button></div>
      </div>`;
  }
}

async function reviewClaim(claimId, decision, reissue = false) {
  if (!currentUser) {
    openAuthModal();
    return;
  }
  const row = document.querySelector(`[data-claim-id="${CSS.escape(claimId)}"][data-claim-role="reviewer"]`);
  if (!row || row.getAttribute('aria-busy') === 'true') return;
  const lostSelect = row.querySelector('select');
  if (decision === 'APPROVED' && lostSelect && !lostSelect.value) {
    lostSelect.reportValidity();
    row.querySelector('[role="alert"]').textContent = "Select the claimant's unresolved Lost report first.";
    return;
  }
  const linking = decision === 'APPROVED' && row.dataset.claimStatus === 'APPROVED' && !reissue;
  if (!window.confirm(decision === 'REJECTED' ? 'Reject this ownership claim?' : reissue ? 'Renew the pickup code for this claim?' : linking ? 'Link this Lost report to the approved claim?' : 'Approve this claim and authorize pickup?')) return;
  const generation = accountGeneration;
  const controls = [...row.querySelectorAll('button, input, select')].filter((control) => !control.disabled);
  row.setAttribute('aria-busy', 'true');
  controls.forEach((control) => { control.disabled = true; });
  try {
    await api(`/api/claims/${claimId}/review`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision, ...(reissue ? { reissue: true } : {}), ...(decision === 'APPROVED' && lostSelect ? { lostItemId: lostSelect.value } : {}) }),
    });
    if (generation !== accountGeneration) return;
    await Promise.all([loadSession(), loadActivity(), loadFeed(), loadMatches()]);
    if (generation !== accountGeneration) return;
    showToast(decision === 'REJECTED' ? 'Claim rejected' : reissue ? 'Pickup code renewed. The claimant can view it in My Activity.' : linking ? 'Lost report linked. Awaiting pickup.' : 'Claim approved. The claimant can view the pickup code in My Activity.');
  } catch (err) {
    if (generation !== accountGeneration) return;
    await refreshClaimError(claimId, generation, `${err.message} Review the current claim before trying again.`);
  } finally {
    row.removeAttribute('aria-busy');
    controls.forEach((control) => { control.disabled = false; });
  }
}

async function completeHandover(e, claimId) {
  e.preventDefault();
  if (!currentUser) {
    openAuthModal();
    return;
  }
  const row = e.target.closest('[data-claim-id]');
  if (!row || row.getAttribute('aria-busy') === 'true' || !e.target.reportValidity()) return;
  const code = e.target.querySelector('input').value.trim();
  if (!window.confirm('Verify this code and mark both Lost and Found reports Returned?')) return;
  const generation = accountGeneration;
  const controls = [...row.querySelectorAll('button, input, select')].filter((control) => !control.disabled);
  row.setAttribute('aria-busy', 'true');
  controls.forEach((control) => { control.disabled = true; });
  try {
    await api(`/api/claims/${claimId}/complete-handover`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handoverCode: code }),
    });
    if (generation !== accountGeneration) return;
    await Promise.all([loadSession(), loadActivity(), loadFeed(), loadMatches()]);
    if (generation === accountGeneration) showToast('Handover completed. Both Lost and Found reports marked Returned.');
  } catch (err) {
    if (generation !== accountGeneration) return;
    await refreshClaimError(claimId, generation, `${err.message} Check the current pickup instructions below.`);
  } finally {
    row.removeAttribute('aria-busy');
    controls.forEach((control) => { control.disabled = false; });
  }
}

async function refreshClaimError(claimId, generation, message) {
  await Promise.all([loadSession(), loadActivity()]);
  if (generation !== accountGeneration) return;
  const error = document.querySelector(`[data-claim-id="${CSS.escape(claimId)}"][data-claim-role="reviewer"] [role="alert"]`);
  if (error) error.textContent = message;
}

// ==================== ITEM DETAIL MODAL ====================
async function openModal(itemId, lostItemId = null) {
  closeModal(false);
  const opener = document.activeElement;
  const generation = accountGeneration;
  detailRequest = new AbortController();
  const { signal } = detailRequest;
  const userId = currentUser?.id;
  try {
    const { item } = await api(`/api/items/${encodeURIComponent(itemId)}`, { signal });
    if (generation !== accountGeneration || signal.aborted) return;
    const lostDraft = currentView === 'report' && reportType === 'LOST' && item.type === 'FOUND';
    let ownedLostReports = [];
    if (!lostDraft && userId && item.type === 'FOUND' && item.status !== 'RETURNED' && item.userId !== userId) {
      const { items } = await api('/api/items?type=LOST', { signal });
      if (generation !== accountGeneration || signal.aborted) return;
      ownedLostReports = items.filter((lost) => lost.type === 'LOST' && lost.userId === userId && lost.status !== 'RETURNED');
    }
    activeModalItem = item;

    const badge = document.getElementById('modal-status-badge');
    badge.textContent = item.type;
    badge.className = `${item.type === 'LOST' ? 'badge-lost' : 'badge-found'} text-[11px] font-semibold px-2.5 py-0.5 shrink-0`;

    document.getElementById('modal-item-id').textContent = `#${item.id}`;
    document.getElementById('modal-item-id').title = `#${item.id}`;
    const custody = byId('modal-custody-badge');
    custody.hidden = item.type !== 'FOUND';
    custody.textContent = custody.hidden ? '' : item.custody === 'DESK' ? 'Desk drop-off (reporter-reported, not verified)' : 'Held by finder (reporter-reported)';
    document.getElementById('modal-media').innerHTML = renderItemVisual(item);
    document.getElementById('modal-category').textContent = item.category || 'Category not specified';
    document.getElementById('modal-title').textContent = item.title;
    document.getElementById('modal-location').textContent = item.location;
    document.getElementById('modal-time').textContent = `Posted ${timeAgo(item.createdAt)} · ${occurrence(item)}`;
    document.getElementById('modal-desc').textContent = item.description;

    const editBtn = document.getElementById('modal-edit-btn');
    const editDeadline = document.getElementById('modal-edit-deadline');
    const isOwner = Boolean(currentUser && currentUser.id === item.userId);
    const editable = isOwner && item.canEdit === true;
    editBtn.hidden = !editable;
    editBtn.onclick = editable ? () => startEdit(item) : null;
    editDeadline.textContent = editable
      ? editTimeLeft(item.editDeadline)
      : isOwner ? (item.editedAt ? 'Edited' : 'Editing closed') : '';

    byId('modal-progress').textContent = `Case progress: step ${item.step} of 4`;
    const steps = ['Reported', 'Matched', 'Claim review', 'Returned'];
    document.getElementById('modal-stepper').innerHTML = steps.map((label, idx) => {
      const num = idx + 1;
      const done = num <= item.step;
      return `
        <div class="flex flex-col gap-1.5 min-w-0">
          <div class="h-1.5 rounded-full ${done ? 'bg-[#276749]' : 'bg-[#D6DED8]'}"></div>
          <div class="flex items-center gap-1 min-w-0">
            <span class="text-[10px] font-bold shrink-0 ${done ? 'text-[#276749]' : 'text-[#58665F]'}">${num}.</span>
            <span class="text-[10px] sm:text-[11px] font-medium ${done ? 'text-[#1C2420]' : 'text-[#58665F]'}">${label}</span>
          </div>
        </div>`;
    }).join('');

    const verifyBox = document.getElementById('modal-verify-section');
    if (lostDraft) {
      verifyBox.innerHTML = `<div class="space-y-3 text-xs text-[#58665F]"><p>${item.status === 'RETURNED' ? 'This Found item has already been returned.' : pendingIntent?.foundId ? 'Publishing your draft will still take you back to the Found report you started with.' : 'Your Lost report is still open for editing.'}</p><button type="button" onclick="closeModal(); jumpTo('rep-title')" class="btn-primary px-4 py-2 text-xs">Back to your Lost draft</button></div>`;
    } else if (item.status === 'RETURNED') {
      verifyBox.innerHTML = `<div class="bg-[#E9EDE7] border border-[#D6DED8] rounded-[8px] p-4 text-xs font-medium text-[#4F5D55]">This report is marked Returned and is view-only.</div>`;
    } else if (item.type !== 'FOUND') {
      verifyBox.innerHTML = `<div class="bg-[#F5F6F2] border border-[#D6DED8] rounded-[8px] p-4 text-xs text-[#58665F]">This is a Lost report. Only Found reports can receive ownership claims.</div>`;
    } else if (currentUser && currentUser.id === item.userId) {
      verifyBox.innerHTML = `<div class="bg-[#F5F6F2] border border-[#D6DED8] rounded-[8px] p-4 text-xs text-[#58665F]">You posted this report. Manage incoming ownership claims in <button type="button" onclick="switchView('activity')" class="text-[#176B55] font-semibold hover:underline">My Activity</button>.</div>`;
    } else if (!currentUser) {
      verifyBox.innerHTML = `<div class="bg-[#F5F6F2] border border-[#D6DED8] rounded-[8px] p-4 space-y-3 text-xs text-[#58665F]"><p>Sign in to link your Lost report and submit proof privately. <span lang="bn">হারানো জিনিসের রিপোর্ট যুক্ত করে গোপনে প্রমাণ দিন।</span></p><button type="button" onclick="signInToClaim()" class="btn-primary px-4 py-2">Sign in to claim</button></div>`;
    } else if (!ownedLostReports.length) {
      verifyBox.innerHTML = `<div class="bg-[#F5F6F2] border border-[#D6DED8] rounded-[8px] p-4 space-y-3 text-xs text-[#58665F]"><p>First publish a Lost report of your own. We will bring you back here to add private proof.</p><p lang="bn">আগে আপনার হারানো জিনিসের রিপোর্ট দিন। তারপর এখানে গোপনে প্রমাণ দিন।</p><button type="button" onclick="startLinkedReport()" class="btn-primary px-4 py-2 text-xs">Report a Lost Item</button></div>`;
    } else {
      verifyBox.innerHTML = `
        <form onsubmit="submitClaim(event)" autocomplete="off" class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm font-semibold text-[#1C2420]">Verify Ownership</h3>
            <span class="text-[11px] text-[#58665F]">Reviewed by finder or desk</span>
          </div>
          <div class="space-y-1.5">
            <label for="verify-lost-item" class="block text-xs font-semibold text-[#1C2420]">Your Lost report</label>
            <select id="verify-lost-item" name="lostItemId" required class="input-field w-full px-3 py-2.5 text-sm">
              <option value="">Select your unresolved Lost report</option>
              ${ownedLostReports.map((lost) => `<option value="${escapeHtml(lost.id)}" ${lost.id === lostItemId ? 'selected' : ''}>${escapeHtml(lost.title)}</option>`).join('')}
            </select>
          </div>
          <label for="verify-answer" class="block text-xs font-semibold text-[#1C2420]">Private ownership proof (3-1000 characters)</label>
          <p id="verify-prompt" class="text-xs text-[#58665F]">${escapeHtml(item.verifyPrompt)} <span lang="bn">শুধু মালিক জানেন এমন একটি চিহ্ন লিখুন। এটি প্রকাশ্যে দেখানো হবে না।</span></p>
          <textarea id="verify-answer" required minlength="3" maxlength="1000" aria-describedby="verify-prompt" rows="2" placeholder="Type your private identifying detail here..." class="input-field w-full px-3.5 py-2.5 text-sm resize-none"></textarea>
          <p class="inline-error" role="alert"></p>
          <div class="flex flex-wrap items-center justify-end gap-2">
            <button type="button" onclick="closeModal()" class="btn-secondary px-4 py-2 text-xs">Cancel</button>
            <button type="submit" class="btn-primary px-4 py-2 text-xs">Submit Ownership Proof</button>
          </div>
        </form>`;
    }

    showDialog('detail-modal', opener !== document.body ? opener : document.querySelector(`#feed-grid [data-item-id="${CSS.escape(itemId)}"]`));
  } catch (err) {
    if (generation !== accountGeneration || signal.aborted) return;
    byId('modal-title').textContent = 'Could not load report';
    byId('modal-verify-section').innerHTML = '<p class="inline-error" role="alert"></p><button class="btn-secondary px-3 py-2 text-xs">Retry</button>';
    byId('modal-verify-section').querySelector('p').textContent = err.message;
    byId('modal-verify-section').querySelector('button').onclick = () => openModal(itemId, lostItemId);
    showDialog('detail-modal', opener);
  }
}

function signInToClaim() {
  pendingIntent = { action: 'claim', foundId: activeModalItem.id };
  closeModal(false);
  openAuthModal();
}

async function submitClaim(e) {
  e.preventDefault();
  if (!currentUser) {
    if (activeModalItem) signInToClaim();
    return;
  }
  const form = e.target;
  if (form.getAttribute('aria-busy') === 'true' || !form.reportValidity()) return;
  const error = form.querySelector('[role="alert"]');
  error.textContent = '';
  if (!activeModalItem || activeModalItem.type !== 'FOUND' || activeModalItem.status === 'RETURNED' || activeModalItem.userId === currentUser.id) {
    error.textContent = 'This report cannot receive an ownership claim. Open another unresolved Found report.';
    return;
  }
  const proofText = form.querySelector('#verify-answer').value.trim();
  const lostItemId = form.querySelector('#verify-lost-item').value;
  if (proofText.length < 3 || proofText.length > 1000) {
    error.textContent = 'Enter 3-1000 characters of private proof, excluding leading or trailing spaces.';
    form.querySelector('#verify-answer').focus();
    return;
  }
  const itemId = activeModalItem.id;
  const generation = accountGeneration;
  const { signal } = detailRequest;
  const controls = [...form.elements];
  form.setAttribute('aria-busy', 'true');
  controls.forEach((control) => { control.disabled = true; });
  try {
    await api('/api/claims', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemId, lostItemId, proofText }),
    });
    if (generation !== accountGeneration) return;
    if (!signal.aborted) closeModal();
    await Promise.all([loadSession(), loadActivity(), loadFeed(), loadMatches()]);
    if (generation === accountGeneration) showToast('Ownership proof submitted. Track review and pickup in My Activity.');
  } catch (err) {
    if (generation === accountGeneration && !signal.aborted) error.textContent = err.status >= 400 && err.status < 500 ? err.message : 'We could not confirm whether your proof was submitted. Check My Activity before retrying.';
  } finally {
    form.removeAttribute('aria-busy');
    controls.forEach((control) => { control.disabled = false; });
  }
}

function closeModal(back = true) {
  detailRequest?.abort();
  detailRequest = null;
  hideDialog('detail-modal', back);
  activeModalItem = null;
  byId('modal-edit-btn').onclick = null;
  byId('modal-edit-btn').hidden = true;
  byId('modal-custody-badge').hidden = true;
  byId('modal-progress').parentElement.open = false;
  ['modal-status-badge', 'modal-item-id', 'modal-custody-badge', 'modal-category', 'modal-title', 'modal-location', 'modal-time', 'modal-desc', 'modal-edit-deadline'].forEach((id) => {
    document.getElementById(id).textContent = '';
  });
  document.getElementById('modal-item-id').removeAttribute('title');
  ['modal-media', 'modal-stepper', 'modal-verify-section'].forEach((id) => {
    document.getElementById(id).innerHTML = '';
  });
}

// ==================== INIT & LISTENERS ====================
document.getElementById('status-filter-group').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-status]');
  if (!btn) return;
  feedStatusFilter = btn.dataset.status;
  loadFeed();
});

document.getElementById('feed-search').addEventListener('input', () => {
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(loadFeed, 220);
});
document.getElementById('filter-category').addEventListener('change', loadFeed);
document.getElementById('filter-zone').addEventListener('change', loadFeed);
document.getElementById('feed-sort').addEventListener('change', loadFeed);
byId('match-scope').addEventListener('click', (event) => {
  const scope = event.target.closest('button')?.dataset.scope;
  if (!scope || matchScope === scope) return;
  matchScope = scope;
  loadMatches();
});

  ['rep-title', 'rep-desc', 'rep-location-detail', 'rep-occurred-at'].forEach((id) => {
    document.getElementById(id).addEventListener('input', () => updateLiveMatches({ debounce: true }));
  });
document.getElementById('report-form').addEventListener('reset', (event) => {
  event.target.querySelectorAll('option[data-edit-option]').forEach((option) => option.remove());
  updateLiveMatches({ reset: true });
});
['rep-category', 'rep-zone'].forEach((id) => {
  document.getElementById(id).addEventListener('change', updateLiveMatches);
});

document.getElementById('toast-undo').addEventListener('click', undoDismissMatch);
document.addEventListener('invalid', (event) => {
  const error = event.target.form?.querySelector('.inline-error') || event.target.closest('[data-claim-id]')?.querySelector('.inline-error');
  if (error) error.textContent = `${event.target.labels?.[0]?.textContent || 'Input'}: ${event.target.validationMessage}`;
}, true);

document.addEventListener('keydown', (e) => {
  const modal = document.querySelector('.modal-backdrop.open');
  if (modal) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') e.preventDefault();
    else if (e.key === 'Tab') {
      const stops = [...modal.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary')].filter((el) => el.getClientRects().length);
      if (stops.length && (e.shiftKey ? stops[0] : stops.at(-1)) === document.activeElement) {
        e.preventDefault();
        (e.shiftKey ? stops.at(-1) : stops[0]).focus();
      }
    } else if (!modal.contains(e.target) && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
    return;
  }
  if (e.key === 'Escape' && detailRequest) {
    closeModal(false);
    if (history.state?.dialog) history.back();
    return;
  }
  if ((e.key === 'Enter' || e.key === ' ') && !e.ctrlKey && !e.metaKey && !e.altKey && e.target.matches?.('[role="button"][tabindex="0"]')) {
    e.preventDefault();
    if (!e.repeat) e.target.click();
    return;
  }
  const tag = document.activeElement?.tagName;
  const isTyping = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag);
  if (e.key === '/' && !isTyping && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    if (currentView !== 'feed') switchView('feed');
    document.getElementById('feed-search').focus();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && currentView === 'report') {
    e.preventDefault();
    const form = document.getElementById('report-form');
    if (form && form.getAttribute('aria-busy') !== 'true') form.requestSubmit();
  }
});

(async function bootstrap() {
  await loadSession();
  const routeParams = new URLSearchParams(location.search);
  const requestedReport = routeParams.get('report');
  const requestedMatch = routeParams.get('match');
  if (requestedMatch) matchScope = 'all';
  async function syncSession(reset = false) {
    const before = accountGeneration;
    if (await loadSession(reset) && accountGeneration !== before) await Promise.all([loadFeed(), loadMatches(), loadActivity()]);
  }
  if (sessionChannel) sessionChannel.onmessage = () => syncSession(true);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !byId('auth-btn').disabled) syncSession();
  });
  window.addEventListener('pagehide', () => clearPrivateState());
  window.addEventListener('pageshow', (event) => { if (event.persisted) syncSession(true); });
  const navigateHash = () => {
    const view = location.hash.slice(1) || 'feed';
    if (view !== currentView) switchView(view, true);
  };
  window.addEventListener('popstate', () => {
    if (byId('auth-modal').open) closeAuthModal(false);
    closeNotifModal(false);
    closeModal(false);
    // Forward never resurrects a closed proof form or another account's dialog.
    if (history.state?.dialog) history.replaceState(null, '');
    navigateHash();
  });
  window.addEventListener('hashchange', navigateHash);
  const initialView = requestedMatch ? 'matches' : location.hash.slice(1);
  const viewLoad = byId('auth-modal').open && (!initialView || initialView === 'feed') ? loadFeed() : switchView(initialView, true);
  if (currentView !== 'matches') await loadMatches();
  await viewLoad;
  if (requestedReport) await openModal(requestedReport);
  if (requestedMatch) {
    const matchCard = document.querySelector(`[data-match-id="${CSS.escape(requestedMatch)}"]`);
    if (matchCard) {
      matchCard.tabIndex = -1;
      matchCard.scrollIntoView({ block: 'center' });
      matchCard.focus({ preventScroll: true });
    }
  }
  if (requestedReport || requestedMatch) history.replaceState(history.state, '', `${location.pathname}${location.hash}`);
  try {
    const health = await api('/api/health');
    if (Number.isInteger(health.maxPhotoBytes) && health.maxPhotoBytes > 0) maxPhotoBytes = health.maxPhotoBytes;
    byId('ai-engine-badge').textContent = `AI: ${health.aiProvider === 'lexical-crosslingual' ? 'Cross-language keywords' : health.aiProvider} (configured)`;
  } catch { byId('ai-engine-badge').textContent = 'AI: Configuration unavailable'; }
})();
