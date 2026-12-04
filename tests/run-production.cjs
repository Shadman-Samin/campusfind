const { spawn } = require('node:child_process');
const { createDecipheriv, createHash, randomBytes } = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createInterface } = require('node:readline');
const { Readable } = require('node:stream');
const { pathToFileURL } = require('node:url');

const workspace = process.cwd();
const origin = 'https://campusfind.example.test';
const host = '127.0.0.1';
const shutdown = new AbortController();
let phase = 'setup';

// Only verifier-authored messages reach stderr, never assertions, child logs or response bodies.
class Failure extends Error {}
function check(ok, message) {
  if (!ok) throw new Failure(message);
}

async function within(promise, ms, message) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Failure(message)), ms);
    })]);
  } finally { clearTimeout(timer); }
}

async function withServer(env, run) {
  const child = spawn(process.execPath, ['dist/server.js'], {
    cwd: workspace, env, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true,
    signal: shutdown.signal, timeout: 90000, killSignal: 'SIGKILL',
  });
  const closed = new Promise(resolve => child.once('close', resolve));
  const lines = createInterface({ input: child.stdout });
  const kill = signal => { if (child.pid && child.exitCode === null && child.signalCode === null) child.kill(signal); };
  try {
    const ready = new Promise((resolve, reject) => {
      child.on('error', () => reject(new Failure('server process error')));
      child.once('close', () => reject(new Failure('server closed before announcing its port')));
      lines.on('line', line => {
        const match = /^CampusFind running at http:\/\/(?:localhost|127\.0\.0\.1):(\d+)\s*$/.exec(line);
        if (match && +match[1] > 0 && +match[1] < 65536) resolve(+match[1]);
      });
    });
    const port = await within(ready, 30000, 'no loopback startup announcement');
    // Direct loopback sockets: even a proxy-enabled Node cannot forward these Secure cookies.
    async function request(route, { method = 'GET', cookie, body, status = 200 } = {}) {
      const headers = { Origin: origin, ...(cookie && { Cookie: cookie }) };
      let bytes;
      if (body !== undefined) {
        const entity = body instanceof FormData ? new Response(body) : Response.json(body);
        headers['Content-Type'] = entity.headers.get('content-type');
        bytes = Buffer.from(await entity.arrayBuffer());
      }
      const response = await new Promise((resolve, reject) => {
        const req = http.request({ hostname: host, port, path: route, method, headers,
          agent: false, signal: AbortSignal.timeout(10000) }, resolve);
        req.once('error', reject).end(bytes);
      });
      if (response.statusCode !== status) {
        response.destroy();
        throw new Failure(`expected HTTP ${status}, received ${response.statusCode}`);
      }
      return new Response(Readable.toWeb(response), { headers: response.headers });
    }
    const api = async (route, options) => (await request(route, options)).json();
    const health = await api('/api/health');
    check(health.ok === true && health.aiProvider === 'lexical-crosslingual', 'lexical health check failed');
    check((await api('/api/auth/me')).demoEnabled === false, 'release artifact permits demo mode');
    const page = await request('/');
    const html = await page.text();
    check(/^text\/html\b/i.test(page.headers.get('content-type')) && /<title\b[^>]*>[^<]*CampusFind/i.test(html), 'missing CampusFind HTML');
    for (const [, src] of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/gi)) {
      check(new URL(src, origin).origin === origin, 'private workflow loads executable scripts from an external origin');
    }
    const css = await request('/components.css');
    check(html.includes('href="/components.css"') && /^text\/css\b/.test(css.headers.get('content-type')) && (await css.text()).includes('.button'), 'UI stylesheet unavailable');
    return await run({ request, api });
  } finally {
    lines.close();
    child.stdout.resume();
    kill('SIGTERM');
    try { await within(closed, 4000, 'server did not stop'); }
    catch {
      kill('SIGKILL');
      await within(closed, 4000, 'server did not close after forced stop');
    }
  }
}

async function authenticate(request, action, user) {
  const { name, email, password } = user;
  const register = action === 'register';
  const response = await request(`/api/auth/${action}`, { method: 'POST', status: register ? 201 : 200,
    body: register ? { name, email, password } : { email, password } });
  const header = response.headers.get('set-cookie') || '';
  const [cookie, ...attributes] = header.split(/;\s*/);
  const attrs = attributes.map(value => value.toLowerCase());
  check(/^campusfind_session=.+/.test(cookie) && ['secure', 'httponly', 'samesite=lax', 'path=/'].every(attr => attrs.includes(attr)), 'session cookie attributes missing');
  const identity = (await response.json()).user;
  check(identity?.id && identity.email === email && (register || identity.id === user.id), 'wrong authenticated identity');
  return { ...user, id: identity.id, cookie };
}

async function pickup(api, state) {
  const activity = await api('/api/claims/my-activity', { cookie: state.owner.cookie });
  const row = activity.outgoingClaims.find(claim => claim.id === state.claimId);
  check(row?.status === 'APPROVED' && row.itemId === state.found && row.lostItemId === state.lost &&
    typeof row.handoverCode === 'string' && /^\d{6}$/.test(row.handoverCode), 'approved pickup unavailable to claimant');
  return row.handoverCode;
}

async function thumbnail(api, request, id) {
  const { item } = await api(`/api/items/${encodeURIComponent(id)}`);
  const thumbnailUrl = new URL(item.publicImageUrl, 'http://localhost');
  check(item.id === id && item.sensitive === true && thumbnailUrl.pathname === `/api/items/${id}/thumbnail` && /^\d+$/.test(thumbnailUrl.searchParams.get('v') || ''), 'public thumbnail must be served separately from listing JSON');
  const imageResponse = await request(item.publicImageUrl);
  check(imageResponse.headers.get('content-type') === 'image/jpeg', 'incorrect thumbnail media type');
  check(/\bno-store\b/i.test(imageResponse.headers.get('cache-control') || ''), 'public thumbnail permits stale copies');
  const bytes = Buffer.from(await imageResponse.arrayBuffer());
  const image = require('sharp')(bytes);
  const { format, width, height } = await image.metadata();
  check(format === 'jpeg' && width === 800 && height === 600, 'invalid public JPEG thumbnail');
  // The fixture has a hard black/white edge at row 300. A real mask softens it on both sides.
  const p = await image.extract({ left: 400, top: 0, width: 1, height }).greyscale().raw().toBuffer();
  check(p[150] < 25 && p[450] > 205 && p[292] > p[150] + 20 && p[308] < p[450] - 20, 'public image did not mask the fixture edge');
  return createHash('sha256').update(bytes).digest('hex');
}

async function inspectEnvelope(env, state) {
  const db = require('@libsql/client').createClient({ url: env.DATABASE_URL });
  try {
    const { rows } = await db.execute({ sql: 'SELECT handover_code FROM claims WHERE id = ?', args: [state.claimId] });
    const stored = rows[0]?.handover_code;
    check(typeof stored === 'string' && /^v1:[0-9a-f]{68}$/.test(stored) && stored !== state.code, 'pickup not stored as a v1 envelope');
    const bytes = Buffer.from(stored.slice(3), 'hex');
    const cipher = createDecipheriv('aes-256-gcm', Buffer.from(env.HANDOVER_KEY, 'hex'), bytes.subarray(0, 12));
    cipher.setAAD(Buffer.from(state.claimId));
    cipher.setAuthTag(bytes.subarray(18));
    check(Buffer.concat([cipher.update(bytes.subarray(12, 18)), cipher.final()]).toString() === state.code, 'stored pickup does not match claimant pickup');
  } finally { db.close(); }
}

async function main() {
  check(fs.existsSync(path.join(workspace, 'dist/server.js')), 'build dist/server.js first');
  const temp = path.resolve(process.env.CAMPUSFIND_TEST_TMP || os.tmpdir());
  check(!pathToFileURL(temp).host && !/^(?:public|data)(?:[\\/]|$)/i.test(path.relative(workspace, temp)), 'use a local temporary parent outside public and data');
  const root = fs.mkdtempSync(path.join(temp, 'campusfind-production-'));
  try {
    // Allowlist OS essentials rather than inheriting cloud, mail, proxy, dotenv or Node options.
    const env = {};
    for (const key of ['PATH', 'SystemRoot', 'WINDIR']) if (process.env[key]) env[key] = process.env[key];
    Object.assign(env, {
      HOST: host, PORT: process.env.CAMPUSFIND_TEST_PORT || '0', APP_URL: origin, AI_PROVIDER: 'lexical', STORAGE_MODE: 'db',
      DATABASE_URL: pathToFileURL(path.join(root, 'fixture.db')).href, DOTENV_CONFIG_PATH: path.join(root, 'missing.env'),
      JWT_SECRET: randomBytes(32).toString('hex'), HANDOVER_KEY: randomBytes(32).toString('hex'),
      TMPDIR: root, TEMP: root, TMP: root,
    });
    phase = 'first startup';
    const state = await withServer(env, async ({ request, api }) => {
      phase = 'registration';
      const register = name => authenticate(request, 'register', { name, email: `${name.toLowerCase()}@example.test`, password: randomBytes(18).toString('hex') });
      const owner = await register('Claimant');
      const finder = await register('Finder');
      phase = 'report publication';
      const fields = { title: 'Striped campus wallet', category: 'Wallet', zone: 'AB4', description: 'Wallet at the library desk.' };
      await api('/api/items', { method: 'POST', cookie: finder.cookie, body: { ...fields, type: 'FOUND' }, status: 400 });
      const form = new FormData();
      for (const [k, v] of Object.entries({ ...fields, type: 'FOUND', sensitive: 'true' })) form.set(k, v);
      const pixels = Buffer.alloc(800 * 600);
      pixels.fill(255, pixels.length / 2);
      const png = await require('sharp')(pixels, { raw: { width: 800, height: 600, channels: 1 } }).png().toBuffer();
      form.set('photo', new Blob([png], { type: 'image/png' }), 'wallet.png');
      const found = (await api('/api/items', { method: 'POST', cookie: finder.cookie, body: form, status: 201 })).item.id;
      const lost = (await api('/api/items', { method: 'POST', cookie: owner.cookie, body: { ...fields, type: 'LOST' }, status: 201 })).item.id;
      check(found && lost && found !== lost, 'missing distinct report IDs');
      const feed = await api('/api/items?q=striped&type=FOUND&category=Wallet&zone=AB4');
      check(feed.items.length === 1 && feed.items[0].id === found, 'guest filtered search unavailable');
      phase = 'comparison access';
      const draft = { ...fields, type: 'FOUND' };
      await api('/api/items/matches', { status: 401 });
      await api('/api/items/preview-matches', { method: 'POST', body: draft, status: 401 });
      const { matches } = await api('/api/items/matches', { cookie: owner.cookie });
      check(matches.some(m => m.lostReport.id === lost && m.foundCandidate.id === found), 'signed-in match unavailable');
      const { candidates } = await api('/api/items/preview-matches', { method: 'POST', cookie: finder.cookie, body: draft });
      check(candidates.some(c => c.id === lost), 'signed-in photo-less Found draft cannot compare');
      phase = 'public thumbnail';
      const digest = await thumbnail(api, request, found);
      phase = 'ownership claim';
      const { claimId } = await api('/api/claims', { method: 'POST', cookie: owner.cookie, status: 201,
        body: { itemId: found, lostItemId: lost, proofText: 'Initials sewn inside the pocket.' } });
      check(claimId, 'missing claim ID');
      await api(`/api/claims/${encodeURIComponent(claimId)}/review`, { method: 'PATCH', cookie: finder.cookie, body: { decision: 'APPROVED' } });
      const state = { owner, finder, found, lost, claimId, digest };
      return { ...state, code: await pickup(api, state) };
    });

    phase = 'on-disk pickup envelope';
    check(fs.existsSync(path.join(root, 'fixture.db')), 'server did not persist the fixture database');
    await inspectEnvelope(env, state);
    phase = 'restart';
    env.NODE_ENV = 'production';
    env.DEMO_MODE = 'false';
    env.ALLOWED_EMAIL_DOMAIN = 'members.example.test';
    await withServer(env, async ({ request, api }) => {
      phase = 'operator-restricted registration';
      const member = { name: 'Member', password: randomBytes(18).toString('hex') };
      const denied = await api('/api/auth/register', { method: 'POST', status: 400, body: { ...member, email: 'member@diu.edu.bd' } });
      check(denied.error?.includes('@members.example.test'), 'registration did not explain the operator domain restriction');
      const allowed = await api('/api/auth/register', { method: 'POST', status: 201, body: { ...member, email: 'member@members.example.test' } });
      check(allowed.user?.role === 'student', 'operator domain must not grant privileges');
      phase = 'session persistence and fresh login';
      for (const role of ['owner', 'finder']) {
        const user = state[role];
        check((await api('/api/auth/me', { cookie: user.cookie })).user?.id === user.id, 'pre-restart session lost');
        state[role] = await authenticate(request, 'login', user);
      }
      phase = 'persisted thumbnail';
      check(await thumbnail(api, request, state.found) === state.digest, 'public JPEG changed on restart');
      phase = 'persisted pickup';
      const code = await pickup(api, state);
      check(code === state.code, 'claimant pickup changed on restart');
      phase = 'handover';
      await api(`/api/claims/${encodeURIComponent(state.claimId)}/complete-handover`, {
        method: 'POST', cookie: state.finder.cookie, body: { handoverCode: code },
      });
      for (const [id, type] of [[state.found, 'FOUND'], [state.lost, 'LOST']]) {
        const { item } = await api(`/api/items/${encodeURIComponent(id)}`);
        check(item.id === id && item.type === type && item.status === 'RETURNED' && item.step === 4, `${type} report not returned`);
      }
      const { outgoingClaims } = await api('/api/claims/my-activity', { cookie: state.owner.cookie });
      const spent = outgoingClaims.find(row => row.id === state.claimId);
      check(spent?.status === 'COMPLETED' && spent.handoverCode === null, 'pickup not retired');
    });
  } finally {
    try { await fs.promises.rm(root, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 }); }
    catch { throw new Failure('could not remove disposable fixture'); }
  }
}

const interrupt = () => shutdown.abort();
process.on('SIGINT', interrupt).on('SIGTERM', interrupt);
main().then(() => {
  check(!shutdown.signal.aborted, 'verification interrupted');
  console.log('Production artifact lifecycle passed (including restart and handover).');
}).catch(error => {
  console.error(`Production artifact lifecycle failed at ${phase}: ${error instanceof Failure ? error.message : 'operation failed'}.`);
  process.exitCode = 1;
}).finally(() => { process.off('SIGINT', interrupt).off('SIGTERM', interrupt); });
