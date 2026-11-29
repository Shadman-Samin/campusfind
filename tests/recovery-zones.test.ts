import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient } from '@libsql/client';

const root = mkdtempSync(path.join(process.env.CAMPUSFIND_TEST_TMP || tmpdir(), 'recovery-zones-'));
Object.assign(process.env, { DATABASE_URL: pathToFileURL(path.join(root, 'zones.db')).href, AI_PROVIDER: 'lexical', DEMO_MODE: 'true', STORAGE_MODE: 'db', NODE_ENV: 'test' });
const { default: app } = await import('../src/app');
const { client } = await import('../src/db');
const { ensureDbReady } = await import('../src/db/init');
const { initializeZones, metroZones } = await import('../src/network/zones');
await ensureDbReady();
after(() => client.close());
let cookie = '';
async function request(url: string, body?: object, status = 200) {
    const response = await app.request('/api/network' + url, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const next = response.headers.get('set-cookie');
    if (next) cookie = next.split(';')[0];
    const result = await response.json() as any;
    assert.equal(response.status, status, `${url}: ${JSON.stringify(result)}`);
    return result;
}
async function as(persona: string, scenario = 'hero') { await request('/demo/session', { persona, scenario }); }
const report = (extra = {}) => ({ type: 'lost', title: 'A canvas backpack', description: 'Canvas backpack with a front pocket', category: 'Bag', place_id: 'metro-farmgate', answer: 'never disclose this private answer', occurred_at: Date.parse('2026-11-29T04:00:00Z'), ...extra });

test('venue zones persist with exact stable IDs and documented dimensions; unsupported places stay empty', async () => {
    const data = await request('/places/metro-farmgate/zones');
    assert.equal(data.place_id, 'metro-farmgate');
    assert.deepEqual(data.zones.map((z: any) => z.id).sort(), metroZones.map(z => z.id).sort());
    for (const zone of metroZones) assert.deepEqual(data.zones.find((z: any) => z.id === zone.id), { ...zone, place_id: 'metro-farmgate' });
    assert.equal((await request('/places/diu/zones')).zones.length, 0);
    await request('/places/not-a-place/zones', undefined, 404);
    const places = (await request('/places')).places;
    assert.equal(places.find((p: any) => p.id === 'metro-farmgate').has_zones, true);
    assert.equal(places.find((p: any) => p.id === 'diu').has_zones, false);
});

test('Hero reports bind to real zones, counts and filtered activity match persisted data without private material', async () => {
    await as('presenter');
    await request('/demo/play', { count: 3 });
    const data = await request('/places/metro-farmgate/zone-activity');
    assert.equal(data.zones.find((z: any) => z.id === 'concourse').counts.lost, 1);
    assert.equal(data.zones.find((z: any) => z.id === 'gates').counts.found, 1);
    assert.equal(data.unspecified.items.length, 0);
    const items = data.zones.flatMap((z: any) => z.items);
    assert.equal(items.length, 2);
    assert(items.every((r: any) => r.demo && r.id === r.report_id && r.photo_url));
    assert.doesNotMatch(JSON.stringify(data), /violet paper crane|answer_hash|image_feature|token_hash/);
    const onlyFound = await request('/places/metro-farmgate/zone-activity?type=found');
    assert.equal(onlyFound.zones.flatMap((z: any) => z.items).length, 1);
    assert.equal((await request(`/places/metro-farmgate/zone-activity?since=${data.clock + 1}`)).zones.flatMap((z: any) => z.items).length, 0);
    await request('/places/metro-farmgate/zone-activity?type=claim', undefined, 400);
    await request('/places/metro-farmgate/zone-activity?since=NaN', undefined, 400);
    await request('/places/metro-farmgate/zone-activity?since=-1', undefined, 400);
});

test('optional area stays unspecified and cross-place or invalid zones are rejected by API and database', async () => {
    await as('owner');
    const item = (await request('/reports', report(), 201)).report;
    assert.equal(item.zone_id, null);
    let data = await request('/places/metro-farmgate/zone-activity');
    assert(data.unspecified.items.some((r: any) => r.id === item.id));
    await request('/reports', report({ place_id: 'diu', zone_id: 'gates' }), 400);
    await request('/reports', report({ zone_id: 'imaginary-area' }), 400);
    await request('/reports', report({ zone_id: 123 }), 400);
    await assert.rejects(client.execute({ sql: 'UPDATE network_reports SET zone_id=?,place_id=? WHERE id=?', args: ['gates', 'diu', item.id] }), /Zone does not belong/);
    await client.execute({ sql: "UPDATE network_reports SET state='flagged' WHERE id=?", args: [item.id] });
    data = await request('/places/metro-farmgate/zone-activity');
    assert(!data.unspecified.items.some((r: any) => r.id === item.id), 'flagged records are excluded from public markers');
});

test('zone sightings open the real report, remain independent, and never cross namespaces', async () => {
    await as('owner');
    const item = (await request('/reports', report({ zone_id: 'ticketing' }), 201)).report;
    await as('finder');
    await request('/sightings', { report_id: item.id, place_id: 'diu', zone_id: 'gates', text: 'Seen near the gates' }, 400);
    const sighting = await request('/sightings', { report_id: item.id, place_id: 'metro-farmgate', zone_id: 'gates', text: 'Seen near the public gates' }, 201);
    const data = await request('/places/metro-farmgate/zone-activity?type=sighting');
    const zone = data.zones.find((z: any) => z.id === 'gates');
    assert.equal(zone.counts.sighting, 1);
    assert.equal(zone.items[0].report_id, item.id);
    assert.equal(zone.items[0].id, sighting.id);
    assert.equal((await request('/reports')).reports.find((r: any) => r.id === item.id).state, 'open');
    await as('finder', 'authority');
    assert.equal((await request('/places/metro-farmgate/zone-activity')).zones.flatMap((z: any) => z.items).length, 0);
    cookie = '';
    const live = await request('/places/metro-farmgate/zone-activity');
    assert.equal(live.zones.flatMap((z: any) => z.items).length, 0);
    assert.equal(live.unspecified.items.length, 0);
});

test('additive zone migration preserves historical rows and is idempotent', async () => {
    const historical = createClient({ url: pathToFileURL(path.join(root, 'historical.db')).href });
    try {
        await historical.batch([
            'CREATE TABLE network_reports(id TEXT PRIMARY KEY, place_id TEXT NOT NULL)',
            'CREATE TABLE network_sightings(id TEXT PRIMARY KEY, place_id TEXT NOT NULL)',
            "INSERT INTO network_reports VALUES('old-report','metro-farmgate')",
            "INSERT INTO network_sightings VALUES('old-sighting','metro-farmgate')",
        ]);
        await initializeZones(historical);
        await initializeZones(historical);
        assert.equal((await historical.execute('SELECT COUNT(*) n FROM network_zones')).rows[0].n, 8);
        assert.deepEqual((await historical.execute('SELECT * FROM network_reports')).rows[0], { id: 'old-report', place_id: 'metro-farmgate', zone_id: null });
        assert.deepEqual((await historical.execute('SELECT * FROM network_sightings')).rows[0], { id: 'old-sighting', place_id: 'metro-farmgate', zone_id: null, created_at: 0 });
    } finally { historical.close(); }
});
