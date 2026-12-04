import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { after, test } from "node:test";
import { pathToFileURL } from "node:url";
import { createClient } from "@libsql/client";

const cwd = process.cwd();
const root = mkdtempSync(path.join(process.env.CAMPUSFIND_TEST_TMP || tmpdir(), "campusfind-production-"));
const env = {
  DEMO_MODE: "false", SHOWCASE_MODE: "false", NODE_ENV: "production", DOTENV_CONFIG_PATH: path.join(root, "no-dotenv"),
  JWT_SECRET: randomBytes(32).toString("hex"), HANDOVER_KEY: randomBytes(32).toString("hex"),
  DATABASE_URL: pathToFileURL(path.join(root, "production.db")).href, DATABASE_AUTH_TOKEN: "",
  APP_URL: "https://campus.example.test", AI_PROVIDER: "lexical", STORAGE_MODE: "db",
  VERCEL: "", RENDER: "", ALLOWED_EMAIL_DOMAIN: "", SMTP_HOST: "", SMTP_USER: "", SMTP_PASS: "",
  GEMINI_API_KEY: "", OPENAI_API_KEY: "",
};
Object.assign(process.env, env);
process.chdir(root);
const loader = import.meta.resolve("tsx");
function probe(overrides: Record<string, string>, init = false) {
  const module = new URL(init ? "../src/db/init.ts" : "../src/config.ts", import.meta.url).href;
  return spawnSync(process.execPath, ["--import", loader, "--input-type=module", "-e",
    `const m = await import(${JSON.stringify(module)}); ${init ? "await m.ensureDbReady();" : ""}`],
    { cwd: root, env: { ...process.env, ...env, ...overrides }, encoding: "utf8", timeout: 60000 });
}

function appProbe(overrides: Record<string, string>, script: string) {
  return spawnSync(process.execPath, ["--import", loader, "--input-type=module", "-e", `
    import assert from 'node:assert/strict';
    const { default: app } = await import(${JSON.stringify(new URL('../src/app.ts', import.meta.url).href)});
    const { client } = await import(${JSON.stringify(new URL('../src/db/index.ts', import.meta.url).href)});
    const { ensureDbReady } = await import(${JSON.stringify(new URL('../src/db/init.ts', import.meta.url).href)});
    const post = (route, body, cookie) => app.request(route, { method: 'POST',
      headers: { Origin: ${JSON.stringify(env.APP_URL)}, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body) });
    try { ${script} } finally { client.close(); }
  `], { cwd: root, env: { ...process.env, ...env, ...overrides }, encoding: "utf8", timeout: 60000 });
}
after(async () => { (await import("../src/db")).client.close(); process.chdir(cwd); });

test("production requires independent non-placeholder signing and pickup keys", () => {
  for (const [overrides, name] of [
    [{ JWT_SECRET: "" }, "JWT_SECRET"], [{ JWT_SECRET: "change-this-to-a-long-random-secret-key" }, "JWT_SECRET"],
    [{ HANDOVER_KEY: "" }, "HANDOVER_KEY"], [{ HANDOVER_KEY: "not-a-key" }, "HANDOVER_KEY"],
    [{ HANDOVER_KEY: env.JWT_SECRET }, "HANDOVER_KEY"],
  ] as const) {
    const result = probe(overrides);
    assert.notEqual(result.status, 0, `should reject invalid ${name}`);
    assert.match(result.stderr, new RegExp(name));
    assert.ok(!result.stderr.includes(env.JWT_SECRET) && !result.stderr.includes(env.HANDOVER_KEY));
  }
});

test("production requires an HTTPS origin and explicit durable database and media storage", () => {
  for (const overrides of [
    { APP_URL: "" }, { APP_URL: "http://campus.example.test" }, { APP_URL: "https://campus.example.test/subpath" },
    { DATABASE_URL: "" }, { DATABASE_URL: "file:./data/campusfind.db" }, { DATABASE_URL: "file::memory:" },
    { NODE_ENV: "development", VERCEL: "1" }, { RENDER: "true" }, { STORAGE_MODE: "disk" },
    { NODE_ENV: "development", DATABASE_URL: "libsql://db.example.test", DATABASE_AUTH_TOKEN: "fixture-token", JWT_SECRET: "" },
    { DATABASE_URL: "libsql://db.example.test", DATABASE_AUTH_TOKEN: "" },
    { DATABASE_URL: "libsql://db.example.test?tls=0", DATABASE_AUTH_TOKEN: "fixture-token" },
  ]) assert.notEqual(probe(overrides as Record<string, string>).status, 0, `unsafe configuration accepted: ${Object.keys(overrides)}`);
  assert.equal(probe({}).status, 0);
  assert.equal(probe({ VERCEL: "1", DATABASE_URL: "libsql://db.example.test", DATABASE_AUTH_TOKEN: "fixture-token", STORAGE_MODE: "auto" }).status, 0);
});

test("production refuses a seeded database without mutating the existing fixture", async () => {
  const url = pathToFileURL(path.join(root, "legacy-demo.db")).href;
  const fixture = createClient({ url });
  try {
    await fixture.execute("CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT)");
    await fixture.execute("INSERT INTO users VALUES ('usr-desk', 'desk@diu.edu.bd')");
    const result = probe({ DATABASE_URL: url }, true);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /demo database/i);
    assert.deepEqual((await fixture.execute("SELECT name FROM sqlite_master WHERE type='table'")).rows.map(r => r.name), ["users"]);
    assert.equal((await fixture.execute("SELECT COUNT(*) AS n FROM users")).rows[0].n, 1);
  } finally { fixture.close(); }
});

test("a production restart with the wrong pickup key refuses readiness without changing the active approval", async () => {
  const { sealPickupCode } = await import("../src/services/pickup-code");
  const url = pathToFileURL(path.join(root, "key-check.db")).href;
  assert.equal(probe({ DATABASE_URL: url }, true).status, 0);
  const fixture = createClient({ url });
  try {
    await fixture.execute("INSERT INTO users (id,name,email,password_hash,created_at) VALUES ('owner','Owner','owner@example.test','fixture',1)");
    await fixture.execute("INSERT INTO items (id,user_id,title,type,category,zone,description,occurred_at,created_at) VALUES ('F','owner','Wallet','FOUND','Wallet','AB4','Wallet',1,1)");
    const envelope = sealPickupCode("claim", "234567");
    await fixture.execute({ sql: "INSERT INTO claims (id,item_id,claimant_id,proof_text,status,handover_code,handover_code_expires_at,created_at,updated_at) VALUES ('claim','F','owner','fixture','APPROVED',?,?,1,1)", args: [envelope, Date.now() + 3600000] });
    const result = probe({ DATABASE_URL: url, HANDOVER_KEY: randomBytes(32).toString("hex") }, true);
    assert.notEqual(result.status, 0);
    assert.ok(/HANDOVER_KEY/.test(result.stderr) && !result.stderr.includes(envelope));
    assert.equal((await fixture.execute("SELECT handover_code FROM claims")).rows[0].handover_code, envelope);
    assert.equal(probe({ DATABASE_URL: url }, true).status, 0);
  } finally { fixture.close(); }
});

test("new production instances agree on a pickup key before the first claim", () => {
  const url = pathToFileURL(path.join(root, "empty-deployment.db")).href;
  assert.equal(probe({ DATABASE_URL: url }, true).status, 0);
  assert.notEqual(probe({ DATABASE_URL: url, HANDOVER_KEY: randomBytes(32).toString("hex") }, true).status, 0);
  assert.equal(probe({ DATABASE_URL: url }, true).status, 0);
});

test("development cannot seed or serve an initialized production database", async () => {
  const url = pathToFileURL(path.join(root, "production-only.db")).href;
  assert.equal(probe({ DATABASE_URL: url }, true).status, 0);
  const development = probe({ DATABASE_URL: url, NODE_ENV: "development" }, true);
  assert.notEqual(development.status, 0);
  assert.match(development.stderr, /production database/i);
  const fixture = createClient({ url });
  try { assert.equal((await fixture.execute("SELECT COUNT(*) AS n FROM users")).rows[0].n, 0); }
  finally { fixture.close(); }
});

test("production refuses to strand a legacy disk photo on cutover", async () => {
  const url = pathToFileURL(path.join(root, "legacy-media.db")).href;
  assert.equal(probe({ DATABASE_URL: url }, true).status, 0);
  const fixture = createClient({ url });
  try {
    await fixture.execute("INSERT INTO users (id,name,email,password_hash,created_at) VALUES ('owner','Owner','owner@example.test','fixture',1)");
    await fixture.execute("INSERT INTO items (id,user_id,title,type,category,zone,description,public_image_url,occurred_at,created_at) VALUES ('F','owner','Wallet','FOUND','Wallet','AB4','Wallet','/api/uploads/public/legacy.jpg',1,1)");
    const result = probe({ DATABASE_URL: url }, true);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /disk.*media|disk.*photo/i);
    assert.equal((await fixture.execute("SELECT public_image_url FROM items")).rows[0].public_image_url, "/api/uploads/public/legacy.jpg");
  } finally { fixture.close(); }
});

test("production starts without demo users; private sessions use protected cookies and current identity", async () => {
  const { default: app } = await import("../src/app");
  const { client } = await import("../src/db");
  const me = await app.request("/api/auth/me");
  assert.equal(me.status, 200);
  assert.deepEqual(await me.json(), { user: null, unreadNotifications: 0, allowedEmailDomain: null, demoEnabled: false });
  assert.match(me.headers.get("cache-control") ?? "", /no-store/);
  assert.equal((await client.execute("SELECT COUNT(*) AS n FROM users")).rows[0].n, 0);
  for (const email of ['student@diu.edu.bd', 'finder@diu.edu.bd', 'desk@diu.edu.bd']) {
    const login = await app.request('/api/auth/login', { method: 'POST', headers: { Origin: env.APP_URL, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'demo1234' }) });
    assert.equal(login.status, 401);
    assert.equal(login.headers.has('set-cookie'), false);
  }
  const register = (origin: string) => app.request("/api/auth/register", { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ email: "operator@example.test", name: "Campus operator", password: "fixture-account-password" }) });
  assert.equal((await register("https://different.example.test")).status, 403);
  const registered = await register(env.APP_URL);
  assert.equal(registered.status, 201);
  const cookie = registered.headers.get("set-cookie") ?? "";
  for (const flag of [/; Secure\b/i, /; HttpOnly\b/i, /; SameSite=Lax\b/i]) assert.ok(flag.test(cookie));
  const id = (await registered.json() as { user: { id: string } }).user.id;
  const session = () => app.request("/api/auth/me", { headers: { Cookie: cookie.split(";")[0] } });
  await client.execute({ sql: "UPDATE users SET name='Updated Name' WHERE id=?", args: [id] });
  assert.equal(((await (await session()).json()) as {user: {name: string}}).user.name, "Updated Name");
  await client.execute({ sql: "DELETE FROM users WHERE id=?", args: [id] });
  assert.equal(((await (await session()).json()) as {user: unknown}).user, null);
});

test("production showcase provisions only missing demo accounts and supports protected sessions", async () => {
  const url = pathToFileURL(path.join(root, 'public-showcase.db')).href;
  assert.equal(probe({ DATABASE_URL: url }, true).status, 0);
  const fixture = createClient({ url });
  try {
    await fixture.execute("INSERT INTO users (id,name,email,password_hash,created_at) VALUES ('real-owner','Existing Owner','owner@example.test','unchanged-hash',1)");
    await fixture.execute("INSERT INTO items (id,user_id,title,type,category,zone,description,private_verification_detail,occurred_at,created_at) VALUES ('F','real-owner','Existing report','FOUND','Wallet','AB4','Public details','Private fixture proof',1,1)");
    await fixture.execute("INSERT INTO claims (id,item_id,claimant_id,proof_text,status,created_at,updated_at) VALUES ('claim','F','real-owner','Private fixture claim','PENDING',1,1)");
    const before = await Promise.all(['users', 'items', 'claims'].map(table => fixture.execute(`SELECT * FROM ${table}`)));
    const enabled = appProbe({ DATABASE_URL: url, SHOWCASE_MODE: 'true' }, `
      await Promise.all(Array.from({ length: 8 }, () => ensureDbReady(false)));
      assert.equal((await (await app.request('/api/auth/me')).json()).demoEnabled, true);
      assert.equal((await client.execute('SELECT COUNT(*) AS n FROM users')).rows[0].n, 4);
      const cookies = {};
      for (const [name, role] of [['student','student'], ['finder','student'], ['desk','staff']]) {
        const email = name + '@diu.edu.bd';
        const login = await post('/api/auth/login', { email, password: 'demo1234' });
        assert.equal(login.status, 200);
        const user = (await login.json()).user;
        assert.equal(user.id, 'pub-demo-' + name);
        assert.equal(user.role, role);
        const header = login.headers.get('set-cookie');
        for (const flag of [/; Secure\\b/i, /; HttpOnly\\b/i, /; SameSite=Lax\\b/i]) assert.match(header, flag);
        const cookie = header.split(';')[0];
        cookies[name] = cookie;
        const session = await (await app.request('/api/auth/me', { headers: { Cookie: cookie } })).json();
        assert.deepEqual(session.user, user);
        assert.equal(session.demoEnabled, true);
        const reserved = await post('/api/auth/register', { email, name: 'Replacement', password: 'fixture-account-password' });
        assert.equal(reserved.status, 400);
        assert.match((await reserved.json()).error, /reserved/i);
      }
      assert.equal((await post('/api/auth/login', { email: 'student@diu.edu.bd', password: 'wrong-password' })).status, 401);
      const logout = await post('/api/auth/logout', {}, cookies.student);
      assert.equal(logout.status, 200);
      assert.match(logout.headers.get('set-cookie'), /Max-Age=0/i);
      assert.equal((await (await app.request('/api/auth/me')).json()).user, null);
      assert.equal((await post('/api/auth/register', { name: 'New Member', email: 'new@example.test', password: 'short' })).status, 400);
      const normal = await post('/api/auth/register', { name: 'New Member', email: 'new@example.test', password: 'fixture-account-password' });
      assert.equal(normal.status, 201);
      cookies.normal = normal.headers.get('set-cookie').split(';')[0];
      for (const route of ['/api/network/demo/session', '/api/network/demo/reset']) assert.equal((await post(route, {})).status, 404);
      const crossSite = await app.request('/api/auth/login', { method: 'POST', headers: { Origin: 'https://other.example.test', 'Content-Type': 'application/json' }, body: '{}' });
      assert.equal(crossSite.status, 403);
      process.stdout.write(JSON.stringify(cookies));
    `);
    assert.equal(enabled.status, 0, enabled.stderr);
    for (let i = 0; i < before.length; i++) {
      const table = ['users', 'items', 'claims'][i];
      const rows = (await fixture.execute(`SELECT * FROM ${table}${table === 'users' ? " WHERE id='real-owner'" : ''}`)).rows;
      assert.deepEqual(rows, before[i].rows);
    }
    const accounts = (await fixture.execute('SELECT * FROM users ORDER BY id')).rows;
    for (let i = 0; i < 2; i++) assert.equal(probe({ DATABASE_URL: url, SHOWCASE_MODE: 'true' }, true).status, 0);
    assert.deepEqual((await fixture.execute('SELECT * FROM users ORDER BY id')).rows, accounts);
    const cookies = JSON.parse(enabled.stdout);
    const disabled = appProbe({ DATABASE_URL: url }, `
      const cookies = ${JSON.stringify(cookies)};
      for (const name of ['student', 'finder', 'desk']) {
        const login = await post('/api/auth/login', { email: name + '@diu.edu.bd', password: 'demo1234' });
        assert.equal(login.status, 401);
        const session = await (await app.request('/api/auth/me', { headers: { Cookie: cookies[name] } })).json();
        assert.equal(session.user, null);
        assert.equal(session.demoEnabled, false);
      }
      const normal = await (await app.request('/api/auth/me', { headers: { Cookie: cookies.normal } })).json();
      assert.equal(normal.user.email, 'new@example.test');
      assert.equal(normal.demoEnabled, false);
    `);
    assert.equal(disabled.status, 0, disabled.stderr);
    assert.deepEqual((await fixture.execute('SELECT * FROM users ORDER BY id')).rows, accounts);
  } finally { fixture.close(); }
});

test("showcase provisioning never replaces credentials or promotes an existing reserved email", async () => {
  const url = pathToFileURL(path.join(root, 'showcase-existing-account.db')).href;
  assert.equal(probe({ DATABASE_URL: url }, true).status, 0);
  const fixture = createClient({ url });
  try {
    const bcrypt = (await import('bcryptjs')).default;
    const passwordHash = await bcrypt.hash('existing-account-password', 10);
    await fixture.execute({ sql: "INSERT INTO users (id,name,email,password_hash,role,created_at) VALUES ('existing-user','Original Name','desk@diu.edu.bd',?,'student',1)", args: [passwordHash] });
    const before = (await fixture.execute("SELECT * FROM users WHERE id='existing-user'")).rows;
    const enabled = appProbe({ DATABASE_URL: url, SHOWCASE_MODE: 'true' }, `
      const invalid = await post('/api/auth/login', { email: 'desk@diu.edu.bd', password: 'demo1234' });
      assert.equal(invalid.status, 401);
      const valid = await post('/api/auth/login', { email: 'desk@diu.edu.bd', password: 'existing-account-password' });
      assert.equal(valid.status, 200);
      assert.equal((await valid.json()).user.role, 'student');
      assert.equal((await client.execute("SELECT COUNT(*) AS n FROM users WHERE id='pub-demo-desk'")).rows[0].n, 0);
    `);
    assert.equal(enabled.status, 0, enabled.stderr);
    assert.deepEqual((await fixture.execute("SELECT * FROM users WHERE id='existing-user'")).rows, before);
  } finally { fixture.close(); }
});

test("authentication quotas enforce a finite window and apply before login and registration", async () => {
  const { ensureDbReady } = await import("../src/db/init");
  await ensureDbReady();
  const { takeAuthSlot } = await import("../src/services/auth-limit");
  const { default: app } = await import("../src/app");
  const now = Date.now();
  assert.equal(await takeAuthSlot("unit", "fixture", 1, now), 0);
  assert.ok(await takeAuthSlot("unit", "fixture", 1, now) > 0);
  assert.equal(await takeAuthSlot("unit", "different", 1, now), 0);
  assert.equal(await takeAuthSlot("unit", "fixture", 1, now + 15 * 60 * 1000), 0);
  for (const [action, max] of [["login", 10], ["register", 5]] as const) {
    const email = `${action}@example.test`;
    for (let i = 0; i < max; i++) await takeAuthSlot(`${action}:account`, email, max);
    const response = await app.request(`/api/auth/${action}`, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Fixture User", email, password: "fixture-account-password" }) });
    assert.equal(response.status, 429);
    assert.ok(Number(response.headers.get("retry-after")) > 0);
    assert.equal(response.headers.has("set-cookie"), false);
  }
});

test("draft scans have a smaller body budget than photo uploads", async () => {
  const { default: app } = await import("../src/app");
  const registration = await app.request("/api/auth/register", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Draft Tester", email: "draft@example.test", password: "fixture-account-password" }) });
  assert.equal(registration.status, 201);
  const cookie = registration.headers.get("set-cookie")?.split(";")[0];
  assert.ok(cookie);
  const response = await app.request("/api/items/preview-matches", { method: "POST", headers: { Cookie: cookie, "Content-Type": "application/json" },
    body: JSON.stringify({ type: "LOST", description: "x".repeat(33000) }) });
  assert.equal(response.status, 413);
});

test("health reports an unavailable database even after a successful startup", async (t) => {
  const { default: app } = await import("../src/app");
  assert.equal((await app.request("/api/health")).status, 200);
  const { client } = await import("../src/db");
  t.mock.method(client, "execute", async () => { throw new Error("private fixture details"); });
  const response = await app.request("/api/health");
  assert.equal(response.status, 503);
  assert.equal((await response.json() as { ok: boolean }).ok, false);
});
