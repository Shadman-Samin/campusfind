import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = mkdtempSync(path.join(process.env.CAMPUSFIND_TEST_TMP || tmpdir(), 'network-'));
Object.assign(process.env, { DATABASE_URL: pathToFileURL(path.join(root, 'network.db')).href, AI_PROVIDER: 'lexical', DEMO_MODE: 'true', STORAGE_MODE: 'db', NODE_ENV: 'test' });
const { default: app } = await import('../src/app');
const { client } = await import('../src/db');
const { ensureDbReady } = await import('../src/db/init');
const { scenarioSteps } = await import('../src/network/scenarios');
const { machines, legal } = await import('../src/network/store');
const { evidenceFor } = await import('../src/network/matching');
await ensureDbReady();
after(() => client.close());
let cookie = '';
async function request(url: string, body?: object, status = 200) {
    const r = await app.request('/api/network' + url, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const c = r.headers.get('set-cookie');
    if (c)
        cookie = c.split(';')[0];
    const result = await r.json();
    assert.equal(r.status, status, `${url}: ${JSON.stringify(result)}`);
    return result as any;
}
async function as(persona: string, scenario = 'hero') { await request('/demo/session', { persona, scenario }); }
async function play(scenario = 'hero', count = scenarioSteps(scenario).length) { await as('presenter', scenario); await request('/demo/play', { count }); }
async function snapshot(space: string) {
    const out: Record<string, any> = {};
    for (const t of ['reports', 'candidates', 'claims', 'custody', 'handovers', 'sightings', 'disputes', 'messages', 'notifications', 'events'])
        out[t] = (await client.execute({ sql: `SELECT * FROM network_${t} WHERE space=? ORDER BY id`, args: [`demo-${space}`] })).rows;
    return out;
}
test('Hero and every variant execute through real API endpoints; reset replay is deterministic', async () => {
    const campusBefore = (await client.execute('SELECT COUNT(*) n FROM items')).rows[0].n;
    for (const s of ['hero', 'authority', 'hybrid', 'sighting', 'competing']) {
        await play(s);
        const first = await snapshot(s);
        await play(s);
        assert.deepEqual(await snapshot(s), first, s);
        if (s === 'sighting') {
            assert.equal(first.reports[0].state, 'open');
            assert.equal(first.sightings[0].state, 'visible');
            assert.equal(first.handovers.length, 0);
        }
        else {
            assert.equal(first.handovers[0].state, 'completed');
            assert.equal(first.reports.filter((r: any) => r.state === 'returned').length, 2);
        }
        assert(first.events.every((e: any, i: number, arr: any[]) => i === 0 || e.seq >= arr[i - 1].seq || e.id.localeCompare(arr[i - 1].id) !== 0));
    }
    assert.equal((await client.execute('SELECT COUNT(*) n FROM items')).rows[0].n, campusBefore);
});
test('presenter cannot mutate live data; stale sessions and forged personas cannot cross scopes', async () => {
    await as('presenter');
    await request('/reports', { type: 'lost' }, 403);
    await request('/demo/session', { scenario: 'hero', persona: 'real-admin' }, 400);
    const old = cookie;
    await request('/demo/reset', { scenario: 'hero' });
    cookie = old;
    await request('/activity', undefined, 401);
    await as('owner', 'sighting');
    const r = (await request('/reports')).reports[0];
    if (r)
        await request(`/reports/${encodeURIComponent(r.id)}/state`, { state: 'returned' }, 400);
    const legacy = await app.request('/api/claims/my-activity', { headers: { Cookie: cookie } });
    assert.equal(legacy.status, 401);
});
test('stored evidence, notifications, emails and audit contain no private answer/hash, and matching never creates ownership', async () => {
    await play('hero', 3);
    await as('owner');
    const before = await client.execute("SELECT COUNT(*) n FROM network_claims WHERE space='demo-hero'");
    const evidence = await request('/matches');
    assert(evidence.matches.length);
    assert(evidence.matches[0].evidence.signals.every((s: any) => typeof s.contribution === 'number'));
    assert.equal(evidence.matches[0].evidence.score, Math.round(evidence.matches[0].evidence.signals.reduce((n: number, s: any) => n + s.contribution, 0)));
    await request('/matches/compute', {});
    assert.deepEqual((await client.execute("SELECT COUNT(*) n FROM network_claims WHERE space='demo-hero'")).rows, before.rows);
    for (const endpoint of ['/reports', '/matches', '/notifications', '/activity'])
        assert.doesNotMatch(JSON.stringify(await request(endpoint)), /violet paper crane|answer_hash|token_hash|privateVerificationDetail|handover_code/);
    await as('presenter');
    assert.doesNotMatch(JSON.stringify(await request('/events')), /violet paper crane|answer_hash|token_hash/);
    const n = await client.execute("SELECT COUNT(*) n FROM network_notifications WHERE space='demo-hero'");
    assert.equal(Number(n.rows[0].n), 1, 'duplicate computation does not duplicate notifications');
});
test('blind verification has identical wrong-answer output, cooldown, lockout and no plaintext audit', async () => {
    async function wrong(answer: string) { await play('hero', 4); await as('owner'); const cl = (await request('/activity')).claims[0]; return { result: await request(`/claims/${encodeURIComponent(cl.id)}/verify`, { answer }), id: cl.id }; }
    const a = await wrong('wrong alpha'), b = await wrong('wrong omega');
    assert.deepEqual(a.result, b.result);
    assert.deepEqual(b.result, { passed: false, remaining: 2 });
    const cooldown = await request(`/claims/${encodeURIComponent(b.id)}/verify`, { answer: 'wrong beta' });
    assert.deepEqual(cooldown, b.result);
    for (let i = 0; i < 2; i++) {
        await as('presenter');
        await request('/demo/clock', { seconds: 120 });
        await as('owner');
        await request(`/claims/${encodeURIComponent(b.id)}/verify`, { answer: 'wrong again' });
    }
    assert.equal((await request('/activity')).claims[0].state, 'under_review');
    const locked = await request(`/claims/${encodeURIComponent(b.id)}/verify`, { answer: 'violet paper crane' });
    assert.equal(locked.passed, false);
    assert.equal(locked.remaining, 0);
    assert.doesNotMatch(JSON.stringify((await snapshot('hero')).events), /wrong alpha|wrong omega|violet paper crane/);
});
test('organization boundaries, disputed approval and private messages are enforced server-side', async () => {
    await play('authority', 5);
    await as('other-staff', 'authority');
    assert.equal((await request('/activity')).claims.length, 0);
    const snap = await snapshot('authority'), found = snap.reports.find((r: any) => r.type === 'found'), cl = snap.claims[0];
    await request('/custody', { report_id: found.id }, 403);
    await request(`/claims/${encodeURIComponent(cl.id)}/review`, { state: 'approved', reason: 'unauthorized' }, 403);
    await as('owner', 'authority');
    await request(`/claims/${encodeURIComponent(cl.id)}/dispute`, {}, 201);
    await as('staff', 'authority');
    await request(`/claims/${encodeURIComponent(cl.id)}/review`, { state: 'approved', reason: 'Cannot approve a disputed claim' }, 409);
    await request('/handovers', { claim_id: cl.id }, 409);
    await as('rival', 'authority');
    assert.equal((await request('/activity')).messages.length, 0);
});
test('concurrent approvals have one database-enforced winner and completed recovery closes competing claims', async () => {
    await play('competing', 13);
    await as('staff', 'competing');
    let activity = await request('/activity');
    const claims = activity.claims;
    assert.equal(claims.length, 2);
    const headers = { 'Content-Type': 'application/json', Cookie: cookie };
    const responses = await Promise.all(claims.map((cl: any) => app.request(`/api/network/claims/${encodeURIComponent(cl.id)}/review`, { method: 'POST', headers, body: JSON.stringify({ state: 'approved', reason: 'Human review complete' }) })));
    assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
    const approved = (await request('/activity')).claims.filter((cl: any) => cl.state === 'approved');
    assert.equal(approved.length, 1);
    await play('competing');
    const snap = await snapshot('competing');
    assert(snap.claims.some((cl: any) => cl.state === 'rejected' && cl.decision));
});
test('one-time handover token rejects wrong, expired and reused tokens and permits only the correct reviewer', async () => {
    async function ready() { await play('hero', 8); await as('finder'); const h = (await request('/activity')).handovers[0]; assert(h); await as('owner'); return h; }
    let h = await ready();
    let issued = await request(`/handovers/${encodeURIComponent(h.id)}/token`, {});
    await as('finder');
    await request(`/handovers/${encodeURIComponent(h.id)}/complete`, { token: 'invalid' }, 403);
    await request(`/handovers/${encodeURIComponent(h.id)}/complete`, { token: issued.token });
    await request(`/handovers/${encodeURIComponent(h.id)}/complete`, { token: issued.token }, 409);
    h = await ready();
    issued = await request(`/handovers/${encodeURIComponent(h.id)}/token`, {});
    await as('presenter');
    await request('/demo/clock', { seconds: 301 });
    await as('finder');
    await request(`/handovers/${encodeURIComponent(h.id)}/complete`, { token: issued.token }, 409);
    assert.equal((await request('/activity')).handovers[0].state, 'expired');
});
test('all entity state machines reject every unlisted transition', () => {
    for (const [entity, states] of Object.entries(machines))
        for (const [from, allowed] of Object.entries(states))
            for (const to of [...Object.keys(states), 'invented']) {
                if (allowed.includes(to))
                    assert.doesNotThrow(() => legal(entity, from, to));
                else
                    assert.throws(() => legal(entity, from, to));
            }
});
test('audit is append-only and reset never touches live rows or another scenario', async () => {
    await client.execute("INSERT OR IGNORE INTO network_people VALUES('live-user','live','Live person','member','')");
    await play('sighting');
    const before = await snapshot('sighting');
    await as('presenter', 'hero');
    await request('/demo/reset', { scenario: 'hero' });
    assert.deepEqual(await snapshot('sighting'), before);
    assert.equal((await client.execute("SELECT COUNT(*) n FROM network_people WHERE id='live-user'")).rows[0].n, 1);
    await assert.rejects(client.execute("UPDATE network_events SET to_state='fake' WHERE space='demo-sighting'"));
    await assert.rejects(client.execute("DELETE FROM network_events WHERE space='demo-sighting'"));
});
test('demo mode off blocks persona/reset routes and old demo credentials; production guard refuses startup', () => {
    const loader = import.meta.resolve('tsx'), appUrl = new URL('../src/app.ts', import.meta.url).href;
    const off = spawnSync(process.execPath, ['--import', loader, '--input-type=module', '-e', `import assert from 'node:assert/strict';const {default:a}=await import(${JSON.stringify(appUrl)});for(const p of ['/api/network/demo/session','/api/network/demo/reset']){const r=await a.request(p,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});assert.equal(r.status,404);}const login=await a.request('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'student@diu.edu.bd',password:'demo1234'})});assert.equal(login.status,401);(await import(${JSON.stringify(new URL('../src/db/index.ts', import.meta.url).href)})).client.close();`], { env: { ...process.env, DEMO_MODE: 'false', DATABASE_URL: pathToFileURL(path.join(root, 'off.db')).href }, encoding: 'utf8', timeout: 45000 });
    assert.equal(off.status, 0, off.stderr);
    for (const marker of [{ NODE_ENV: 'production' }, { ENV: 'production' }, { VERCEL_ENV: 'production' }, { VERCEL: '1' }]) {
        const r = spawnSync(process.execPath, ['--import', loader, '--input-type=module', '-e', `await import(${JSON.stringify(new URL('../src/config.ts', import.meta.url).href)})`], { env: { ...process.env, ...marker, DEMO_MODE: 'true' }, encoding: 'utf8', timeout: 15000 });
        assert.notEqual(r.status, 0);
        assert.match(r.stderr, /DEMO_MODE is prohibited/);
    }
});
test('public-photo ablation changes the score and discloses missing visual evidence', async () => { await play('hero', 3); const reports = (await snapshot('hero')).reports; const l = reports.find((r: any) => r.type === 'lost'), f = reports.find((r: any) => r.type === 'found'); const enabled = evidenceFor(l, f), disabled = evidenceFor(l, f, { image: false }); assert(enabled.score > disabled.score); assert.equal(enabled.signals.find(s => s.key === 'image')!.contribution, 10); assert.equal(disabled.signals.find(s => s.key === 'image')!.contribution, 0); assert.match(disabled.image, /unavailable or disabled/); assert.deepEqual(enabled.attributes, disabled.attributes); });
test('invalid public input is a client error and completion delivers a new inbox update', async () => { await play('hero', 8); await as('owner'); await request('/reports', { type: 'invented' }, 400); await request('/sightings', { report_id: 12 }, 400); const before = (await request('/notifications')).notifications; const ready = before.find((n: any) => n.type === 'handover'); assert(ready); await request('/notifications/' + encodeURIComponent(ready.id) + '/read', {}); await as('finder'); const h = (await request('/activity')).handovers[0]; await request('/handovers/' + encodeURIComponent(h.id) + '/complete', { authorized: true }); await as('owner'); const notices = (await request('/notifications')).notifications; assert(notices.some((n: any) => n.type === 'handover_completed' && !n.read)); });
test('verification quotas are finite, audited and generic even after lockout', async () => { await play('hero', 4); await as('owner'); const cl = (await request('/activity')).claims[0]; for (let i = 0; i < 6; i++)
    await request('/claims/' + encodeURIComponent(cl.id) + '/verify', { answer: 'wrong detail' }); await request('/claims/' + encodeURIComponent(cl.id) + '/verify', { answer: 'another wrong detail' }, 429); await as('presenter'); assert((await request('/events')).events.some((e: any) => e.to_state === 'rate_limited')); });
