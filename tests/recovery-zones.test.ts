import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { mkdtempSync, readFileSync } from 'node:fs';
import sceneAreas from '../public/scene-areas.json';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient } from '@libsql/client';

const root = mkdtempSync(path.join(process.env.CAMPUSFIND_TEST_TMP || tmpdir(), 'recovery-zones-'));
Object.assign(process.env, { DATABASE_URL: pathToFileURL(path.join(root, 'zones.db')).href, AI_PROVIDER: 'lexical', DEMO_MODE: 'true', STORAGE_MODE: 'db', NODE_ENV: 'test' });
const { default: app } = await import('../src/app');
const { client } = await import('../src/db');
const { ensureDbReady } = await import('../src/db/init');
const { initializeZones, metroZones, diuZones, venueZonesByPlace, beaconZoneFor } = await import('../src/network/zones');
await ensureDbReady();
after(() => client.close());
let cookie = '';
let appCookie = '';
async function request(url: string, body?: object, status = 200) {
    const response = await app.request('/api/network' + url, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', Cookie: [cookie, appCookie].filter(Boolean).join('; ') }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const next = response.headers.get('set-cookie');
    if (next) cookie = next.split(';')[0];
    const result = await response.json() as any;
    assert.equal(response.status, status, `${url}: ${JSON.stringify(result)}`);
    return result;
}
async function as(persona: string, scenario = 'hero') { await request('/demo/session', { persona, scenario }); }
const report = (extra = {}) => ({ type: 'lost', title: 'A canvas backpack', description: 'Canvas backpack with a front pocket', category: 'Bag', place_id: 'metro-farmgate', answer: 'never disclose this private answer', occurred_at: Date.parse('2026-11-29T04:00:00Z'), ...extra });

test('Farmgate zones stay unchanged while DIU zones expose honest spatial metadata', async () => {
    const data = await request('/places/metro-farmgate/zones');
    assert.equal(data.place_id, 'metro-farmgate');
    assert.deepEqual(data.zones.map((z: any) => z.id).sort(), metroZones.map(z => z.id).sort());
    for (const zone of metroZones) {
        const row = data.zones.find((z: any) => z.id === zone.id);
        assert.deepEqual(Object.fromEntries(Object.keys(zone).map(key => [key, row[key]])), zone);
        assert.equal(row.place_id, 'metro-farmgate');
        assert.equal(row.spatial_confidence, 'illustrative');
    }
    const campus = await request('/places/diu/zones');
    assert.equal(campus.place_id, 'diu');
    const zoneIds = ['diu-campus-grounds', 'ab4-knowledge-tower', 'ab1-inspiration', 'diu-cafeteria', 'basketball-ground', 'engineering-complex', 'central-field', 'central-mosque', 'residential-areas', 'bonomaya-lake', 'lake-side-facilities', 'gate-4', 'gate-3', 'gate-2-3', 'gate-1'];
    const expectedIds = ['diu-campus-grounds', ...sceneAreas.diu.map(zone => zone.id)].sort();
    assert.ok(zoneIds.every(id => expectedIds.includes(id)), 'Every existing campus zone remains available');
    assert.deepEqual(diuZones.map((z: any) => z.id).sort(), expectedIds);
    assert.deepEqual(campus.zones.map((z: any) => z.id).sort(), expectedIds);
    assert.equal(campus.zones.find((z: any) => z.id === 'diu-campus-grounds').spatial_confidence, 'illustrative');
    const knowledge = campus.zones.find((z: any) => z.id === 'ab4-knowledge-tower');
    assert.equal(knowledge.spatial_confidence, 'aerial-interpreted');
    assert.equal(knowledge.geometry_confidence, 'illustrative');
    assert.equal(knowledge.floor_verified, false);
    assert.match(knowledge.spatial_source, /Student Handbook 2024|mapcarta\.com/);
    assert.match(knowledge.spatial_basis, /schematic/);
    assert.equal(campus.zones.find((z: any) => z.id === 'bonomaya-lake').spatial_confidence, 'illustrative');
    assert.equal(campus.zones.find((z: any) => z.id === 'lake-side-facilities').spatial_confidence, 'illustrative');
    assert.equal(campus.zones.find((z: any) => z.id === 'diu-cafeteria').spatial_confidence, 'mapped');
    assert.equal(campus.zones.find((z: any) => z.id === 'basketball-ground').spatial_confidence, 'mapped');
    assert.equal(beaconZoneFor('Central Library'), 'diu-campus-grounds');
    assert.equal(beaconZoneFor(' Cafeteria '), 'diu-cafeteria');
    assert.equal(beaconZoneFor('Innovation Lab'), 'innovation-lab');
    for (const zone of campus.zones) {
        assert.equal(typeof zone.x, 'number');
        assert.equal(typeof zone.z, 'number');
        assert.equal(zone.floor_verified, false);
        assert.equal(zone.geometry_confidence, 'illustrative');
        assert.equal('latitude' in zone || 'longitude' in zone || 'lat' in zone || 'lng' in zone, false);
    }
    await request('/places/not-a-place/zones', undefined, 404);
    const places = (await request('/places')).places;
    assert.equal(places.find((p: any) => p.id === 'metro-farmgate').has_zones, true);
    assert.equal(places.find((p: any) => p.id === 'diu').has_zones, true);
    assert.ok(places.find((p: any) => p.id === 'metro-uttara-center').has_zones);
    assert.ok(places.every((p: any) => p.has_zones));
    assert.ok(!places.some((p: any) => p.id === 'diu-library'));
});

test('the area catalogue covers every clickable landmark in both supplied campus maps', async () => {
    const diuSource = readFileSync(new URL('./fixtures/maps/diuCampus.html', import.meta.url), 'utf8');
    const locations = diuSource.split('const locations = [')[1].split('\n];')[0];
    const poiIds = [...locations.matchAll(/\{id:'([^']+)'/g)].map(match => match[1]).sort();
    assert.equal(poiIds.length, 31, 'The supplied DIU map contains 31 distinct POIs');
    assert.deepEqual(sceneAreas.diu.map(zone => zone.model_id).sort(), poiIds);
    const dmcSource = readFileSync(new URL('./fixtures/maps/dmcCampus.html', import.meta.url), 'utf8');
    const landmarkNames = [...dmcSource.matchAll(/(?:userData\.landmark\s*=\s*|createBlock\()\{name:'([^']+)'/g)].map(match => match[1]).sort();
    assert.equal(landmarkNames.length, 24, 'The supplied DMC map contains 24 distinct landmarks');
    assert.deepEqual(sceneAreas.hospital.map(zone => zone.model_id).sort(), landmarkNames);
    for (const [place, areas] of Object.entries(sceneAreas)) {
        const { zones } = await request(`/places/${place}/zones`);
        assert.equal(new Set(areas.map(zone => zone.id)).size, areas.length, `${place} has distinct area IDs`);
        for (const area of areas) assert.ok(zones.some((zone: any) => zone.id === area.id), `${place}: ${area.model_id} is selectable`);
    }
});

test('DIU map exposes public Beacon reports at supported precision and signed-in stored matches', async () => {
    const anonymous = await request('/places/diu/zone-activity');
    assert.equal(anonymous.beacon_matches_locked, true);
    const all = [...anonymous.zones.flatMap((z: any) => z.items), ...anonymous.unspecified.items];
    const report = (id: string) => all.find((item: any) => item.id === id);
    assert.equal(report('CF-1043').zone_id, 'ab4-knowledge-tower');
    assert.equal(report('CF-1043').type, 'lost');
    assert.equal(report('CF-1041').zone_id, 'ab4-knowledge-tower');
    assert.equal(report('CF-1040').zone_id, 'diu-cafeteria');
    assert.equal(report('CF-1037').zone_id, 'diu-campus-grounds');
    assert.equal(report('CF-1039').zone_id, 'innovation-lab');
    assert.equal(report('CF-1039').source_zone, 'Innovation Lab');
    assert.equal(report('CF-1038').zone_id, null);
    assert.equal(anonymous.beacon_matches.length, 0);
    assert.doesNotMatch(JSON.stringify(anonymous), /privateVerificationDetail|privateLocationDetail|privateImageUrl|locationDetail|verifyPrompt|passwordHash/);

    const login = await app.request('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'student@diu.edu.bd', password: 'demo1234' }) });
    assert.equal(login.status, 200);
    appCookie = login.headers.get('set-cookie')!.split(';')[0];
    const signedIn = await request('/places/diu/zone-activity');
    assert.equal(signedIn.beacon_matches_locked, false);
    assert(signedIn.beacon_matches.some((m: any) => m.source === 'beacon' && m.lost_id === 'CF-1043' && m.found_id === 'CF-1041'));
    assert(signedIn.beacon_matches.every((m: any) => !('reasonsJson' in m) && !('reasons' in m)));
    assert.equal((await request('/places/metro-farmgate/zone-activity')).beacon_matches.length, 0);
    appCookie = '';
});

test('DIU reports with and without a zone stay at their supported public precision', async () => {
    await as('owner', 'authority');
    const building = (await request('/reports', report({ place_id: 'diu', zone_id: 'ab4-knowledge-tower' }), 201)).report;
    const unspecified = (await request('/reports', report({ place_id: 'diu', title: 'A campus item', answer: 'private answer' }), 201)).report;
    const data = await request('/places/diu/zone-activity');
    assert(data.zones.find((z: any) => z.id === 'ab4-knowledge-tower').items.some((r: any) => r.id === building.id));
    assert.equal(data.unspecified.items.find((r: any) => r.id === unspecified.id).zone_id, null);
    assert.equal(data.unspecified.items.find((r: any) => r.id === unspecified.id).spatial_position, undefined);
    assert.doesNotMatch(JSON.stringify(data), /private answer|answer_hash|image_feature/);
    assert.equal(data.zones.flatMap((z: any) => z.items).filter((r: any) => r.source !== 'beacon').length, 1);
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
        assert.equal((await historical.execute('SELECT COUNT(*) n FROM network_zones')).rows[0].n, 3 * metroZones.length + diuZones.length + Object.values(venueZonesByPlace).flat().length);
        assert.deepEqual((await historical.execute('SELECT * FROM network_reports')).rows[0], { id: 'old-report', place_id: 'metro-farmgate', zone_id: null });
        assert.deepEqual((await historical.execute('SELECT * FROM network_sightings')).rows[0], { id: 'old-sighting', place_id: 'metro-farmgate', zone_id: null, created_at: 0 });
    } finally { historical.close(); }
});
