const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function verify() {
  const deployment = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
  const rewrite = deployment.rewrites.find(route => route.source === '/api/(.*)');
  assert.ok(rewrite, 'Nested API routes need a rewrite');
  const destination = new URL(rewrite.destination, process.env.APP_URL);
  assert.equal(destination.pathname, '/api/entry', 'Route to the tracked Vercel function');
  const { default: entry } = await import('../api/entry.ts');
  const request = (route, init) => {
    const original = new URL(route, process.env.APP_URL);
    const rewritten = new URL(rewrite.destination.replace('$1', original.pathname.slice('/api/'.length)), process.env.APP_URL);
    for (const [key, value] of original.searchParams) rewritten.searchParams.append(key, value);
    return entry.fetch(new Request(rewritten, init));
  };
  const json = async (route, init, status = 200) => {
    const response = await request(route, init);
    assert.equal(response.status, status, `${init?.method || 'GET'} ${route}`);
    assert.match(response.headers.get('content-type'), /^application\/json\b/);
    return { response, data: await response.json() };
  };
  assert.equal((await json('/api/health')).data.ok, true);
  assert.equal((await entry.fetch(new Request(process.env.APP_URL + '/api/health'))).status, 200);
  assert.equal((await json('/api/auth/me')).data.demoEnabled, true);
  assert.equal((await json('/api/items')).data.items.length, 0);
  const { places } = (await json('/api/ui/places')).data;
  assert.equal(places.length, 6);
  for (const place of places) {
    const route = '/api/ui/places/' + encodeURIComponent(place.id);
    assert.equal((await json(route + '/activity')).data.place.id, place.id);
    assert.equal((await json(route + '/zones')).data.place_id, place.id);
  }
  let studentCookie;
  for (const [name, role] of [['student', 'student'], ['finder', 'student'], ['desk', 'staff']]) {
    const { response, data } = await json('/api/auth/login', {
      method: 'POST', headers: { Origin: process.env.APP_URL, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: name + '@diu.edu.bd', password: 'demo1234' }),
    });
    assert.equal(data.user.role, role);
    const cookie = response.headers.get('set-cookie');
    assert.match(cookie, /; Secure/);
    assert.match(cookie, /; HttpOnly/);
    const sessionCookie = cookie.split(';')[0];
    const session = (await json('/api/auth/me', { headers: { Cookie: sessionCookie } })).data;
    assert.equal(session.user.email, name + '@diu.edu.bd');
    if (name === 'student') studentCookie = sessionCookie;
  }
  const headers = { Origin: process.env.APP_URL, 'Content-Type': 'application/json', Cookie: studentCookie };
  const { item } = (await json('/api/items', { method: 'POST', headers, body: JSON.stringify({
    title: 'Routing verification wallet', type: 'LOST', category: 'Wallet', zone: 'AB4', description: 'Lost near the library desk.',
  }) }, 201)).data;
  const feed = (await json('/api/items?q=Routing&type=LOST&category=Wallet&zone=AB4')).data;
  assert.equal(feed.items[0].id, item.id);
  assert.equal((await json('/api/items?type=FOUND')).data.items.length, 0, 'Preserve query filters across rewrites');
  assert.equal((await json('/api/items/' + item.id)).data.item.id, item.id);
  await json('/api/auth/login', { method: 'POST', headers: { ...headers, Origin: 'https://other.example.test' }, body: '{}' }, 403);
  assert.equal((await request('/api/no-such-route')).status, 404);
  assert.equal((await entry.fetch(new Request(process.env.APP_URL + '/api/entry'))).status, 404);
  console.log('Vercel artifact passed: rewritten reports, all places, filters, demo roles, sessions and origin checks.');
}

async function main() {
  if (process.env.CAMPUSFIND_VERCEL_ARTIFACT_CHILD === 'true') return verify();
  assert.ok(fs.existsSync('api/index.js'), 'Run npm run build:vercel first');
  const parent = path.resolve(process.env.CAMPUSFIND_TEST_TMP || os.tmpdir());
  assert.ok(!/^(?:public|data)(?:[\/]|$)/i.test(path.relative(process.cwd(), parent)), 'Use a disposable test directory');
  fs.mkdirSync(parent, { recursive: true });
  const root = fs.mkdtempSync(path.join(parent, 'campusfind-vercel-'));
  try {
    const result = spawnSync(process.execPath, ['--import', 'tsx', __filename], { stdio: 'inherit', timeout: 90000, env: {
      ...process.env, CAMPUSFIND_VERCEL_ARTIFACT_CHILD: 'true', CAMPUSFIND_TEST_TMP: root, NODE_ENV: 'production', ENV: 'production',
      VERCEL: '', VERCEL_ENV: '', RENDER: '', DEMO_MODE: 'false', SHOWCASE_MODE: 'true', AI_PROVIDER: 'lexical',
      DATABASE_URL: pathToFileURL(path.join(root, 'disposable.db')).href, DATABASE_AUTH_TOKEN: '', STORAGE_MODE: 'db',
      APP_URL: 'https://campusfind.example.test', DOTENV_CONFIG_PATH: path.join(root, 'no-dotenv'),
      JWT_SECRET: randomBytes(32).toString('hex'), HANDOVER_KEY: randomBytes(32).toString('hex'),
      ALLOWED_EMAIL_DOMAIN: '', SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '', GEMINI_API_KEY: '', OPENAI_API_KEY: '',
    } });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  } finally {
    await fs.promises.rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
