import { Hono, type Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { SignJWT, jwtVerify } from 'jose';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { eq, gte } from 'drizzle-orm';
import { config } from '../config';
import { client, db } from '../db';
import { items as beaconItems, matches as beaconMatchesTable, matchDismissals } from '../db/schema';
import { PUBLISHED_MATCH_SCORE } from '../ai/matcher';
import { getSessionUser } from '../services/auth';
import { takeAuthSlot } from '../services/auth-limit';
import { processUploadedImage } from '../services/media';
import { locationRelevance } from './places';
import { evidenceFor } from './matching';
import { beaconZoneFor, validateZone, zoneSpatialMetadata } from './zones';
import { ensureNetwork, rows, one, atomic, assert, digest, clock, nextId, event, notice, move, reportView, orgFor, reviewer, isStaff, places, DEMO_CLOCK, type Actor, type Executor } from './store';
export const networkRoutes = new Hono();
const key = new TextEncoder().encode(config.jwtSecret);
const DEMO = process.env.DEMO_MODE === 'true';
export const scenarios = [
    { id: 'hero', name: 'A · Metro peer recovery', place: 'metro-farmgate' },
    { id: 'authority', name: 'B/C · University desk', place: 'diu' },
    { id: 'hybrid', name: 'C · Library hybrid', place: 'diu-library' },
    { id: 'sighting', name: 'D · Community sighting', place: 'metro-agargaon' },
    { id: 'competing', name: 'E · Competing claims', place: 'diu' },
];
const personas = [{ id: 'owner', name: 'Item owner', role: 'owner', org: '' }, { id: 'finder', name: 'Community finder', role: 'finder', org: '' },
    { id: 'staff', name: 'DIU desk operator', role: 'org_staff', org: 'diu' }, { id: 'other-staff', name: 'Other organization staff', role: 'org_staff', org: 'other' },
    { id: 'rival', name: 'Second claimant', role: 'claimant', org: '' }, { id: 'presenter', name: 'Demo presenter', role: 'presenter', org: '' }];
async function actor(c: Context, required = true): Promise<Actor | null> {
    const cookie = getCookie(c, 'campusfind_network');
    if (cookie && DEMO) {
        try {
            const { payload: p } = await jwtVerify(cookie, key, { algorithms: ['HS256'], issuer: 'campusfind-network', audience: config.appUrl, requiredClaims: ['sub', 'exp', 'iat'] });
            const [space] = await rows(client, 'SELECT generation FROM network_spaces WHERE id=?', [String(p.space)]);
            if (space && space.generation === p.generation) {
                const [person] = await rows(client, 'SELECT * FROM network_people WHERE id=? AND space=?', [String(p.sub), String(p.space)]);
                if (person)
                    return { ...person, generation: Number(space.generation) } as Actor;
            }
        }
        catch { /* Expired/reset demo sessions cannot authorize another namespace. */ }
    }
    const user = await getSessionUser(c);
    if (user) {
        const [membership] = await rows(client, "SELECT role,org FROM network_people WHERE id=? AND space='live'", [user.id]);
        return { id: user.id, name: user.name, role: membership?.role || 'member', org: membership?.org || '', space: 'live' };
    }
    assert(!required, 401, 'Sign in or select a demo persona.');
    return null;
}
async function session(c: Context, a: Actor) {
    const token = await new SignJWT({ space: a.space, generation: a.generation }).setProtectedHeader({ alg: 'HS256' }).setSubject(a.id).setIssuer('campusfind-network').setAudience(config.appUrl).setIssuedAt().setExpirationTime('2h').sign(key);
    setCookie(c, 'campusfind_network', token, { httpOnly: true, sameSite: 'Strict', path: '/api/network', maxAge: 7200 });
}
async function scope(c: Context) { return (await actor(c, false))?.space || 'live'; }
function text(value: unknown, max = 1000) { return z.string().trim().min(1).max(max).parse(value); }
const mask = (value: string) => value.replace(/(?:\+?\d[\d ()-]{7,}\d)|(?:[\w.+-]+@[\w.-]+\.[a-z]{2,})/gi, '[contact detail protected]');
async function body(c: Context) { const b = await c.req.json().catch(() => null); assert(b && typeof b === 'object' && !Array.isArray(b), 400, 'Invalid request.'); return b; }
networkRoutes.use('*', async (c, next) => { await ensureNetwork(); await next(); });
networkRoutes.get('/session', async (c) => c.json({ actor: await actor(c, false), clock: await clock(client, await scope(c)), demoEnabled: DEMO, scenarios: DEMO ? scenarios : [], personas: DEMO ? personas : [], matching: 'Deterministic lexical fallback', image: 'Public-photo perceptual fingerprint; semantic image model unavailable', labels: 'Real place names; illustrative schematic; no partnership implied.' }));
networkRoutes.post('/logout', c => { deleteCookie(c, 'campusfind_network', { path: '/api/network' }); return c.json({ ok: true }); });
async function reset(q: Executor, scenario: string) {
    const space = `demo-${scenario}`;
    const [old] = await rows(q, 'SELECT generation FROM network_spaces WHERE id=?', [space]);
    await q.execute({ sql: 'DELETE FROM network_spaces WHERE id=?', args: [space] });
    await q.execute({ sql: 'INSERT INTO network_spaces VALUES(?,?,?)', args: [space, Number(old?.generation || 0) + 1, DEMO_CLOCK] });
    for (const p of personas)
        await q.execute({ sql: 'INSERT INTO network_people VALUES(?,?,?,?,?)', args: [`${space}:${p.id}`, space, p.name, p.role, p.org] });
    return { space, generation: Number(old?.generation || 0) + 1 };
}
networkRoutes.post('/demo/session', async (c) => {
    if (!DEMO)
        return c.notFound();
    const b = await body(c);
    assert(scenarios.some(s => s.id === b.scenario) && personas.some(p => p.id === b.persona), 400, 'Choose a seeded scenario and persona.');
    const space = `demo-${b.scenario}`;
    if (!(await rows(client, 'SELECT id FROM network_spaces WHERE id=?', [space])).length)
        await atomic(q => reset(q, b.scenario));
    const [s] = await rows(client, 'SELECT generation FROM network_spaces WHERE id=?', [space]);
    const p = await one(client, 'network_people', `${space}:${b.persona}`, space);
    const a = { ...p, generation: s.generation } as Actor;
    await session(c, a);
    return c.json({ actor: a });
});
networkRoutes.post('/demo/reset', async (c) => {
    if (!DEMO)
        return c.notFound();
    const a = (await actor(c))!;
    assert(a.role === 'presenter' && a.space !== 'live', 403);
    assert(!playing.has(a.space), 409, 'A scenario command is in progress.');
    const b = await body(c);
    assert(b.all === true || b.scenario === a.space.replace('demo-', ''), 400, 'Reset the active scenario or reset all.');
    const result = await atomic(async (q) => {
        let r;
        for (const s of b.all ? scenarios : scenarios.filter(s => s.id === b.scenario)) {
            const next = await reset(q, s.id);
            if (next.space === a.space)
                r = next;
        }
        return r!;
    });
    await session(c, { ...a, ...result });
    return c.json({ ok: true, ...result });
});
networkRoutes.post('/demo/clock', async (c) => {
    if (!DEMO)
        return c.notFound();
    const a = (await actor(c))!;
    assert(a.role === 'presenter' && a.space !== 'live', 403);
    const b = await body(c);
    const seconds = z.number().int().min(1).max(86400).parse(b.seconds);
    await client.execute({ sql: 'UPDATE network_spaces SET clock=clock+? WHERE id=?', args: [seconds * 1000, a.space] });
    return c.json({ ok: true });
});
networkRoutes.get('/places', async (c) => {
    const space = await scope(c), query = (c.req.query('q') || '').toLowerCase(), category = c.req.query('category'), itemCategory = c.req.query('itemCategory');
    const reports = await rows(client, 'SELECT type,category,place_id,state FROM network_reports WHERE space=?', [space]);
    const sightings = await rows(client, "SELECT place_id FROM network_sightings WHERE space=? AND state='visible'", [space]);
    const zoned = new Set((await rows(client, 'SELECT DISTINCT place_id FROM network_zones')).map(z => z.place_id));
    return c.json({ places: places.filter(p => (!query || `${p.name} ${p.area}`.toLowerCase().includes(query)) && (!category || p.category === category)).map(p => ({ ...p, has_zones: zoned.has(p.id), policy: 'Coordinate collection in a public place. Humans verify ownership. Layout is illustrative.',
            counts: { lost: reports.filter(r => r.place_id === p.id && r.type === 'lost' && (!itemCategory || r.category === itemCategory)).length, found: reports.filter(r => r.place_id === p.id && r.type === 'found' && (!itemCategory || r.category === itemCategory)).length, sightings: sightings.filter(r => r.place_id === p.id).length } })) });
});
networkRoutes.get('/places/:id/zones', async (c) => {
    const place = c.req.param('id');
    assert(places.some(p => p.id === place), 404, 'Place not found.');
    const zones = await rows(client, 'SELECT * FROM network_zones WHERE place_id=? ORDER BY level,id', [place]);
    return c.json({ place_id: place, zones: zones.map(zone => ({ ...zone, ...(zoneSpatialMetadata(zone.id) || {}) })) });
});
networkRoutes.get('/places/:id/zone-activity', async (c) => {
    const place = c.req.param('id'), space = await scope(c);
    assert(places.some(p => p.id === place), 404, 'Place not found.');
    const type = c.req.query('type'), sinceText = c.req.query('since');
    assert(!type || ['lost', 'found', 'sighting'].includes(type), 400, 'Choose lost, found or sighting.');
    const since = sinceText === undefined ? 0 : Number(sinceText);
    assert(Number.isSafeInteger(since) && since >= 0, 400, 'Use an epoch-millisecond start time.');
    const zones = await rows(client, 'SELECT * FROM network_zones WHERE place_id=? ORDER BY level,id', [place]);
    const reports = (await rows(client, "SELECT * FROM network_reports WHERE space=? AND place_id=? AND state IN ('open','returned','closed') AND created_at>=? ORDER BY created_at DESC,id", [space, place, since]))
        .map(r => ({ ...reportView(r), report_id: r.id, demo: space !== 'live' }));
    const sightings = await rows(client, "SELECT s.*,r.title,r.category,r.photo FROM network_sightings s JOIN network_reports r ON r.id=s.report_id AND r.space=s.space WHERE s.space=? AND s.place_id=? AND s.state='visible' AND s.created_at>=? ORDER BY s.created_at DESC,s.id", [space, place, since]);
    const beaconReports = place === 'diu' ? (await db.select({ id: beaconItems.id, type: beaconItems.type, title: beaconItems.title,
        description: beaconItems.description, category: beaconItems.category, zone: beaconItems.zone, status: beaconItems.status,
        occurredAt: beaconItems.occurredAt, createdAt: beaconItems.createdAt, publicImageUrl: beaconItems.publicImageUrl,
        updatedAt: beaconItems.updatedAt }).from(beaconItems))
        .filter(item => item.createdAt >= since)
        .map(item => {
            const photo = item.publicImageUrl?.startsWith('data:image/jpeg;base64,')
                ? `/api/items/${encodeURIComponent(item.id)}/thumbnail?v=${item.updatedAt}`
                : item.publicImageUrl && !item.publicImageUrl.startsWith('data:') ? item.publicImageUrl : null;
            return { id: item.id, report_id: item.id, source: 'beacon', type: item.type.toLowerCase(), state: item.status.toLowerCase(),
                title: item.title, description: item.description, category: item.category, place_id: 'diu', zone_id: beaconZoneFor(item.zone),
                source_zone: item.zone || null, created_at: item.createdAt, occurred_at: item.occurredAt || item.createdAt,
                demo: DEMO, has_photo: Boolean(photo), photo_url: photo };
        }) : [];
    const items = [...reports, ...sightings.map(s => ({ id: s.id, space: s.space, report_id: s.report_id, type: 'sighting', state: s.state, title: s.title, description: s.text, category: s.category, place_id: s.place_id, zone_id: s.zone_id, created_at: s.created_at, occurred_at: s.created_at, demo: space !== 'live', has_photo: Boolean(s.photo), photo_url: s.photo ? `/api/network/reports/${encodeURIComponent(s.report_id)}/photo` : null })), ...beaconReports]
        .filter(item => !type || item.type === type);
    const reportMap = new Map(beaconReports.filter(item => item.zone_id && item.state !== 'returned').map(item => [item.id, item]));
    let beacon_matches: { id: string; match_id: string; source: string; lost_id: string; found_id: string; lost_title: string; found_title: string; evidence: { score: number } }[] = [];
    const user = place === 'diu' ? await getSessionUser(c) : null;
    if (user) {
        const dismissedRows = await db.select({ matchId: matchDismissals.matchId }).from(matchDismissals).where(eq(matchDismissals.userId, user.id));
        const dismissed = new Set(dismissedRows.map(row => row.matchId));
        const stored = await db.select({ id: beaconMatchesTable.id, lostId: beaconMatchesTable.lostItemId,
            foundId: beaconMatchesTable.foundItemId, score: beaconMatchesTable.score }).from(beaconMatchesTable)
            .where(gte(beaconMatchesTable.score, PUBLISHED_MATCH_SCORE));
        beacon_matches = stored.filter(match => !dismissed.has(match.id) && reportMap.has(match.lostId) && reportMap.has(match.foundId))
            .map(match => ({ id: `beacon:${match.id}`, match_id: match.id, source: 'beacon', lost_id: match.lostId,
                found_id: match.foundId, lost_title: reportMap.get(match.lostId)!.title, found_title: reportMap.get(match.foundId)!.title,
                evidence: { score: match.score } }));
    }
    const group = (zone_id: string | null) => {
        const grouped = items.filter(item => item.zone_id === zone_id);
        return { counts: { lost: grouped.filter(i => i.type === 'lost').length, found: grouped.filter(i => i.type === 'found').length, sighting: grouped.filter(i => i.type === 'sighting').length }, items: grouped };
    };
    return c.json({ place_id: place, zones: zones.map(zone => ({ ...zone, ...group(zone.id) })), unspecified: { id: null, name: 'Unspecified area', ...group(null) }, beacon_matches, beacon_matches_locked: place === 'diu' && !user, clock: await clock(client, space) });
});
networkRoutes.post('/places/:id/follow', async (c) => { const a = (await actor(c))!; assert(places.some(p => p.id === c.req.param('id')), 404); await client.execute({ sql: 'INSERT OR IGNORE INTO network_follows VALUES(?,?,?)', args: [a.space, a.id, c.req.param('id')] }); return c.json({ ok: true }); });
networkRoutes.get('/reports', async (c) => {
    const a = await actor(c, false), space = a?.space || 'live', q = (c.req.query('q') || '').toLowerCase();
    const reports = await rows(client, `SELECT r.*,EXISTS(SELECT 1 FROM network_candidates m WHERE (m.lost_id=r.id OR m.found_id=r.id) AND m.state NOT IN ('dismissed','rejected')) has_candidates,EXISTS(SELECT 1 FROM network_claims cl WHERE (cl.lost_id=r.id OR cl.found_id=r.id) AND cl.state IN ('submitted','verification_pending','verification_failed','verification_passed','under_review','disputed')) has_active_claims FROM network_reports r WHERE r.space=? ORDER BY r.created_at DESC,r.id`, [space]);
    return c.json({ reports: reports.filter(r => (!c.req.query('place') || r.place_id === c.req.query('place')) && (!q || `${r.title} ${r.description} ${r.category}`.toLowerCase().includes(q))).map(reportView) });
});
networkRoutes.post('/reports', async (c) => {
    const a = (await actor(c))!;
    assert(a.role !== 'presenter', 403, 'Choose the owner or finder persona.');
    const b = await body(c);
    const parsed = z.object({ type: z.enum(['lost', 'found']), title: z.string().trim().min(3).max(100), description: z.string().trim().min(5).max(1200), category: z.enum(['Bag', 'Electronics', 'Wallet', 'Keys', 'ID Card', 'Other', 'Cards']), place_id: z.string(), color: z.string().max(30).default(''), brand: z.string().max(40).default(''), model: z.string().max(40).default(''), size: z.string().max(30).default(''), answer: z.string().trim().min(3).max(200), occurred_at: z.number().int().positive(), photo: z.string().max(8000000).optional() }).parse(b);
    assert(places.some(p => p.id === parsed.place_id), 400, 'Choose a listed place.');
    const zone = await validateZone(client, parsed.place_id, b.zone_id);
    let photo: string | null = null;
    let imageFeature = '';
    if (parsed.photo) {
        assert(/^data:image\/(jpeg|png|webp);base64,/.test(parsed.photo), 400, 'Use a JPEG, PNG or WebP photo.');
        const bytes = Buffer.from(parsed.photo.split(',')[1], 'base64');
        assert(bytes.length <= config.maxPhotoBytes, 400, 'Photo is too large.');
        photo = (await processUploadedImage(bytes, ['ID Card', 'Wallet', 'Cards'].includes(parsed.category), 'db')).publicImageUrl;
    }
    if (photo) {
        const sharp = (await import('sharp')).default;
        const pixels = await sharp(Buffer.from(photo.split(',')[1], 'base64')).greyscale().resize(9, 8, { fit: 'fill' }).raw().toBuffer();
        imageFeature = Array.from({ length: 64 }, (_, i) => pixels[Math.floor(i / 8) * 9 + i % 8] > pixels[Math.floor(i / 8) * 9 + i % 8 + 1] ? '1' : '0').join('');
    }
    return c.json(await atomic(async (q) => {
        const id = await nextId(q, 'network_reports', a.space), now = await clock(q, a.space);
        assert(parsed.occurred_at <= now + 60000, 400, 'Occurrence time cannot be in the future.');
        await q.execute({ sql: 'INSERT INTO network_reports(id,space,actor,type,title,description,category,place_id,color,brand,model,size,answer_hash,photo,image_feature,occurred_at,created_at,zone_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', args: [id, a.space, a.id, parsed.type, mask(parsed.title), mask(parsed.description), parsed.category, parsed.place_id, mask(parsed.color), mask(parsed.brand), mask(parsed.model), mask(parsed.size), digest(`${id}:${parsed.answer}`), photo, imageFeature, parsed.occurred_at, now, zone] });
        await event(q, a, 'report', id, null, 'open');
        return { report: reportView(await one(q, 'network_reports', id, a.space)) };
    }), 201);
});
networkRoutes.get('/reports/:id/photo', async (c) => { const r = await one(client, 'network_reports', c.req.param('id'), await scope(c)); assert(r.photo, 404); return c.body(Buffer.from(r.photo.split(',')[1], 'base64'), 200, { 'Content-Type': 'image/jpeg' }); });
networkRoutes.post('/reports/:id/state', async (c) => {
    const a = (await actor(c))!, b = await body(c);
    return c.json(await atomic(async (q) => {
        const r = await one(q, 'network_reports', c.req.param('id'), a.space);
        assert(r.actor === a.id || isStaff(a, r), 403);
        assert(['closed', 'withdrawn', 'flagged', 'open'].includes(b.state), 400, 'Returns require a completed handover.');
        await move(q, a, 'report', r, b.state);
        return { ok: true };
    }));
});
networkRoutes.post('/matches/compute', async (c) => {
    const a = (await actor(c))!;
    assert(a.role !== 'presenter', 403);
    return c.json(await atomic(async (q) => {
        const reports = await rows(q, "SELECT * FROM network_reports WHERE space=? AND state='open'", [a.space]);
        for (const l of reports.filter(r => r.type === 'lost'))
            for (const f of reports.filter(r => r.type === 'found')) {
                if (l.actor === f.actor || locationRelevance(l.place_id, f.place_id) === 0 || l.category !== f.category || Math.abs(f.occurred_at - l.occurred_at) > 30 * 86400000)
                    continue;
                const evidence = evidenceFor(l, f);
                if (evidence.score < 40)
                    continue;
                const id = await nextId(q, 'network_candidates', a.space);
                const result = await q.execute({ sql: 'INSERT OR IGNORE INTO network_candidates VALUES(?,?,?,?,?,?)', args: [id, a.space, l.id, f.id, 'suggested', JSON.stringify(evidence)] });
                if (result.rowsAffected) {
                    await event(q, a, 'candidate', id, null, 'suggested');
                    await notice(q, a, l.actor, 'match', id);
                }
            }
        return { ok: true };
    }));
});
networkRoutes.get('/matches', async (c) => c.json({ matches: (await rows(client, 'SELECT * FROM network_candidates WHERE space=? ORDER BY id', [await scope(c)])).map(r => ({ ...r, evidence: JSON.parse(r.evidence) })).sort((a, b) => b.evidence.score - a.evidence.score || a.id.localeCompare(b.id)) }));
networkRoutes.post('/matches/:id/state', async (c) => { const a = (await actor(c))!, b = await body(c); return c.json(await atomic(async (q) => { const m = await one(q, 'network_candidates', c.req.param('id'), a.space), l = await one(q, 'network_reports', m.lost_id, a.space); assert(l.actor === a.id, 403); assert(['viewed', 'dismissed', 'suggested'].includes(b.state), 400); await move(q, a, 'candidate', m, b.state); return { ok: true }; })); });
networkRoutes.post('/sightings', async (c) => {
    const a = (await actor(c))!, b = await body(c);
    return c.json(await atomic(async (q) => {
        const r = await one(q, 'network_reports', text(b.report_id), a.space);
        assert(r.type === 'lost' && r.state === 'open', 409);
        assert(places.some(p => p.id === b.place_id), 400);
        const zone = await validateZone(q, b.place_id, b.zone_id);
        const id = await nextId(q, 'network_sightings', a.space);
        await q.execute({ sql: 'INSERT INTO network_sightings(id,space,report_id,actor,place_id,text,state,zone_id,created_at) VALUES(?,?,?,?,?,?,?,?,?)', args: [id, a.space, r.id, a.id, b.place_id, mask(text(b.text)), 'submitted', zone, await clock(q, a.space)] });
        await event(q, a, 'sighting', id, null, 'submitted');
        const s = await one(q, 'network_sightings', id, a.space);
        await move(q, a, 'sighting', s, 'visible');
        await notice(q, a, r.actor, 'sighting', id);
        for (const f of await rows(q, 'SELECT actor FROM network_follows WHERE space=? AND place_id=?', [a.space, b.place_id]))
            await notice(q, a, f.actor, 'sighting', id);
        return { id };
    }), 201);
});
networkRoutes.get('/sightings', async (c) => c.json({ sightings: await rows(client, "SELECT * FROM network_sightings WHERE space=? AND state='visible'", [await scope(c)]) }));
networkRoutes.post('/sightings/:id/state', async (c) => { const a = (await actor(c))!, b = await body(c); return c.json(await atomic(async (q) => { const s = await one(q, 'network_sightings', c.req.param('id'), a.space), r = await one(q, 'network_reports', s.report_id, a.space); assert(b.state === 'flagged' || s.actor === a.id || isStaff(a, r), 403); await move(q, a, 'sighting', s, text(b.state)); return { ok: true }; })); });
networkRoutes.post('/claims', async (c) => {
    const a = (await actor(c))!, b = await body(c);
    return c.json(await atomic(async (q) => {
        const f = await one(q, 'network_reports', text(b.found_id), a.space), l = await one(q, 'network_reports', text(b.lost_id), a.space);
        assert(f.type === 'found' && l.type === 'lost' && l.actor === a.id && f.actor !== a.id, 403);
        assert(f.state === 'open' && l.state === 'open', 409);
        const id = await nextId(q, 'network_claims', a.space);
        await q.execute({ sql: 'INSERT INTO network_claims(id,space,found_id,lost_id,actor,created_at) VALUES(?,?,?,?,?,?)', args: [id, a.space, f.id, l.id, a.id, await clock(q, a.space)] });
        await event(q, a, 'claim', id, null, 'submitted');
        const cl = await one(q, 'network_claims', id, a.space);
        await move(q, a, 'claim', cl, 'verification_pending');
        for (const m of await rows(q, "SELECT * FROM network_candidates WHERE space=? AND lost_id=? AND found_id=? AND state IN ('suggested','viewed')", [a.space, l.id, f.id]))
            await move(q, a, 'candidate', m, 'claim_linked');
        await notice(q, a, f.actor, 'claim', id);
        return { claim: cl };
    }), 201);
});
networkRoutes.post('/claims/:id/verify', async (c) => {
    const a = (await actor(c))!, b = await body(c), id = c.req.param('id');
    const cl = await one(client, 'network_claims', id, a.space);
    assert(cl.actor === a.id, 403);
    const answer = text(b.answer, 200), peer = (c.env as any)?.incoming?.socket?.remoteAddress || 'shared-peer';
    // Constant-sized hashes and generic responses; no field-by-field feedback.
    let limited = false;
    for (const [s, v, max] of [['account', a.id, 20], ['claim', id, 6], ['peer', peer, 200]] as const) {
        if (await takeAuthSlot(`network-verify:${s}`, `${a.space}:${a.generation || 0}:${v}`, max))
            limited = true;
    }
    if (limited) {
        await atomic(q => event(q, a, 'verification', id, null, 'rate_limited'));
        return c.json({ error: 'Verification unavailable. Try later or request manual review.' }, 429);
    }
    const result = await atomic(async (q) => {
        const r = await one(q, 'network_claims', id, a.space), now = await clock(q, a.space);
        if (r.attempts >= 3 || r.next_attempt > now || !['verification_pending', 'verification_failed'].includes(r.state)) {
            await event(q, a, 'verification', id, null, 'unavailable');
            return { passed: false, remaining: Math.max(0, 3 - r.attempts) };
        }
        if (r.state === 'verification_failed')
            await move(q, a, 'claim', r, 'verification_pending');
        const f = await one(q, 'network_reports', r.found_id, a.space);
        const passed = timingSafeEqual(Buffer.from(f.answer_hash, 'hex'), Buffer.from(digest(`${f.id}:${answer}`), 'hex'));
        const attempts = r.attempts + 1;
        await q.execute({ sql: 'UPDATE network_claims SET attempts=?,next_attempt=? WHERE id=? AND space=?', args: [attempts, passed ? 0 : now + attempts * 30000, id, a.space] });
        await event(q, a, 'verification', id, null, passed ? 'passed' : 'failed');
        await move(q, a, 'claim', r, passed ? 'verification_passed' : 'verification_failed');
        if (!passed && attempts >= 3)
            await move(q, a, 'claim', r, 'under_review');
        return { passed, remaining: 3 - attempts };
    });
    return c.json(result);
});
networkRoutes.post('/claims/:id/review', async (c) => {
    const a = (await actor(c))!, b = await body(c), decision = z.enum(['approved', 'rejected', 'under_review']).parse(b.state), reason = mask(text(b.reason, 400));
    return c.json(await atomic(async (q) => {
        const cl = await one(q, 'network_claims', c.req.param('id'), a.space), f = await one(q, 'network_reports', cl.found_id, a.space), l = await one(q, 'network_reports', cl.lost_id, a.space);
        assert(reviewer(a, f) && cl.actor !== a.id, 403);
        assert(f.state === 'open' && l.state === 'open', 409, 'The reports are no longer open.');
        if (decision === 'approved')
            assert(['verification_passed', 'under_review'].includes(cl.state), 409, 'Verify or complete manual review first.');
        await move(q, a, 'claim', cl, decision);
        await q.execute({ sql: 'UPDATE network_claims SET decision=? WHERE id=? AND space=?', args: [reason, cl.id, a.space] });
        await notice(q, a, cl.actor, `claim_${decision}`, cl.id);
        return { ok: true };
    }));
});
networkRoutes.post('/claims/:id/withdraw', async (c) => { const a = (await actor(c))!; return c.json(await atomic(async (q) => { const cl = await one(q, 'network_claims', c.req.param('id'), a.space); assert(cl.actor === a.id, 403); await move(q, a, 'claim', cl, 'withdrawn'); return { ok: true }; })); });
networkRoutes.post('/claims/:id/dispute', async (c) => {
    const a = (await actor(c))!;
    return c.json(await atomic(async (q) => {
        const cl = await one(q, 'network_claims', c.req.param('id'), a.space), f = await one(q, 'network_reports', cl.found_id, a.space);
        assert(a.id === cl.actor || reviewer(a, f), 403);
        assert(f.state === 'open', 409);
        const hs = await rows(q, 'SELECT * FROM network_handovers WHERE claim_id=? AND space=?', [cl.id, a.space]);
        for (const h of hs)
            if (['approved', 'token_issued'].includes(h.state))
                await move(q, a, 'handover', h, 'cancelled');
        await move(q, a, 'claim', cl, 'disputed');
        const id = await nextId(q, 'network_disputes', a.space);
        await q.execute({ sql: 'INSERT INTO network_disputes VALUES(?,?,?,?,?)', args: [id, a.space, cl.id, 'open', ''] });
        await event(q, a, 'dispute', id, null, 'open');
        return { id };
    }), 201);
});
networkRoutes.post('/disputes/:id/state', async (c) => {
    const a = (await actor(c))!, b = await body(c);
    return c.json(await atomic(async (q) => {
        const d = await one(q, 'network_disputes', c.req.param('id'), a.space), cl = await one(q, 'network_claims', d.claim_id, a.space), f = await one(q, 'network_reports', cl.found_id, a.space);
        assert(reviewer(a, f) && cl.actor !== a.id, 403);
        await move(q, a, 'dispute', d, text(b.state));
        if (b.state === 'decided') {
            await q.execute({ sql: 'UPDATE network_disputes SET decision=? WHERE id=?', args: [mask(text(b.reason, 400)), d.id] });
            await move(q, a, 'claim', cl, 'under_review');
        }
        return { ok: true };
    }));
});
networkRoutes.post('/custody', async (c) => {
    const a = (await actor(c))!, b = await body(c);
    return c.json(await atomic(async (q) => {
        const r = await one(q, 'network_reports', text(b.report_id), a.space);
        assert(isStaff(a, r) && r.type === 'found' && r.state === 'open', 403);
        const id = await nextId(q, 'network_custody', a.space);
        await q.execute({ sql: 'INSERT INTO network_custody VALUES(?,?,?,?,?)', args: [id, a.space, r.id, 'received', a.org] });
        await event(q, a, 'custody', id, null, 'received');
        await notice(q, a, r.actor, 'organization', id);
        return { id };
    }), 201);
});
networkRoutes.post('/custody/:id/state', async (c) => { const a = (await actor(c))!, b = await body(c); return c.json(await atomic(async (q) => { const cr = await one(q, 'network_custody', c.req.param('id'), a.space), r = await one(q, 'network_reports', cr.report_id, a.space); assert(isStaff(a, r), 403); assert(['stored', 'disposed'].includes(b.state), 400, 'Release requires handover.'); await move(q, a, 'custody', cr, b.state); return { ok: true }; })); });
networkRoutes.post('/handovers', async (c) => {
    const a = (await actor(c))!, b = await body(c);
    return c.json(await atomic(async (q) => {
        const cl = await one(q, 'network_claims', text(b.claim_id), a.space), f = await one(q, 'network_reports', cl.found_id, a.space);
        assert(reviewer(a, f), 403);
        assert(cl.state === 'approved' && f.state === 'open', 409, 'An approved, undisputed claim is required.');
        const id = await nextId(q, 'network_handovers', a.space);
        await q.execute({ sql: 'INSERT INTO network_handovers VALUES(?,?,?,?,?,?,?)', args: [id, a.space, cl.id, f.id, 'approved', null, null] });
        await event(q, a, 'handover', id, null, 'approved');
        await notice(q, a, cl.actor, 'handover', id);
        return { id };
    }), 201);
});
networkRoutes.post('/handovers/:id/token', async (c) => {
    const a = (await actor(c))!;
    return c.json(await atomic(async (q) => {
        const h = await one(q, 'network_handovers', c.req.param('id'), a.space), cl = await one(q, 'network_claims', h.claim_id, a.space);
        assert(cl.actor === a.id, 403);
        assert(cl.state === 'approved', 409);
        const token = randomBytes(24).toString('hex');
        await move(q, a, 'handover', h, 'token_issued');
        const expires = await clock(q, a.space) + 300000;
        await q.execute({ sql: 'UPDATE network_handovers SET token_hash=?,expires_at=? WHERE id=?', args: [digest(token), expires, h.id] });
        return { token, expires_at: expires };
    }));
});
networkRoutes.post('/handovers/:id/complete', async (c) => {
    const a = (await actor(c))!, b = await body(c);
    const result = await atomic(async (q) => {
        const h = await one(q, 'network_handovers', c.req.param('id'), a.space), cl = await one(q, 'network_claims', h.claim_id, a.space), f = await one(q, 'network_reports', cl.found_id, a.space), l = await one(q, 'network_reports', cl.lost_id, a.space);
        assert(reviewer(a, f), 403);
        assert(cl.state === 'approved' && f.state === 'open' && l.state === 'open', 409);
        const disputes = await rows(q, "SELECT 1 FROM network_disputes WHERE claim_id=? AND state NOT IN ('decided','closed')", [cl.id]);
        assert(!disputes.length, 409, 'Resolve disputes first.');
        if (h.state === 'token_issued') {
            if (h.expires_at <= await clock(q, a.space)) {
                await move(q, a, 'handover', h, 'expired');
                return { expired: true };
            }
            const supplied = typeof b.token === 'string' ? b.token : '';
            assert(timingSafeEqual(Buffer.from(h.token_hash, 'hex'), Buffer.from(digest(supplied), 'hex')), 403, 'Invalid handover token.');
        }
        else
            assert(h.state === 'approved' && b.authorized === true, 409, 'Confirm authorized handover.');
        if (orgFor(f.place_id)) {
            const [cr] = await rows(q, 'SELECT * FROM network_custody WHERE report_id=? AND space=?', [f.id, a.space]);
            assert(cr && ['received', 'stored'].includes(cr.state), 409, 'Register custody before release.');
            await move(q, a, 'custody', cr, 'released');
        }
        await move(q, a, 'handover', h, 'completed');
        await move(q, a, 'report', f, 'returned');
        await move(q, a, 'report', l, 'returned');
        for (const other of await rows(q, "SELECT * FROM network_claims WHERE space=? AND id<>? AND (found_id=? OR lost_id=?) AND state NOT IN ('rejected','withdrawn')", [a.space, cl.id, f.id, l.id])) {
            await move(q, a, 'claim', other, 'rejected');
            await q.execute({ sql: 'UPDATE network_claims SET decision=? WHERE id=?', args: ['Another claim completed an authorized handover.', other.id] });
            await notice(q, a, other.actor, 'claim_rejected', other.id);
        }
        for (const m of await rows(q, "SELECT * FROM network_candidates WHERE space=? AND lost_id=? AND found_id=? AND state='claim_linked'", [a.space, l.id, f.id]))
            await move(q, a, 'candidate', m, 'confirmed_by_humans');
        await notice(q, a, cl.actor, 'handover_completed', h.id);
        return { ok: true };
    });
    return result.expired ? c.json({ error: 'Handover token expired.' }, 409) : c.json(result);
});
networkRoutes.post('/messages', async (c) => {
    const a = (await actor(c))!, b = await body(c);
    return c.json(await atomic(async (q) => {
        const cl = await one(q, 'network_claims', text(b.claim_id), a.space), f = await one(q, 'network_reports', cl.found_id, a.space);
        assert(cl.actor === a.id || reviewer(a, f), 403);
        const id = await nextId(q, 'network_messages', a.space);
        await q.execute({ sql: 'INSERT INTO network_messages VALUES(?,?,?,?,?,?)', args: [id, a.space, cl.id, a.id, mask(text(b.text)), await clock(q, a.space)] });
        await event(q, a, 'message', id, null, 'sent');
        await notice(q, a, a.id === cl.actor ? f.actor : cl.actor, 'message', id);
        return { id };
    }), 201);
});
networkRoutes.get('/activity', async (c) => {
    const a = (await actor(c))!, reports = await rows(client, 'SELECT * FROM network_reports WHERE space=?', [a.space]);
    const visible = (r: any) => r.actor === a.id || isStaff(a, r), ids = new Set(reports.filter(visible).map(r => r.id));
    const claims = (await rows(client, 'SELECT * FROM network_claims WHERE space=?', [a.space])).filter(cl => cl.actor === a.id || ids.has(cl.found_id));
    const claimIds = new Set(claims.map(cl => cl.id));
    return c.json({ reports: reports.filter(visible).map(reportView), claims, handovers: (await rows(client, 'SELECT id,space,claim_id,found_id,state,expires_at FROM network_handovers WHERE space=?', [a.space])).filter(h => claimIds.has(h.claim_id)), custody: (await rows(client, 'SELECT * FROM network_custody WHERE space=?', [a.space])).filter(r => ids.has(r.report_id)), disputes: (await rows(client, 'SELECT * FROM network_disputes WHERE space=?', [a.space])).filter(d => claimIds.has(d.claim_id)), messages: (await rows(client, 'SELECT * FROM network_messages WHERE space=? ORDER BY created_at,id', [a.space])).filter(m => claimIds.has(m.claim_id)) });
});
networkRoutes.get('/notifications', async (c) => { const a = (await actor(c))!; return c.json({ notifications: await rows(client, 'SELECT * FROM network_notifications WHERE space=? AND actor=? ORDER BY created_at DESC,id', [a.space, a.id]), preferences: await rows(client, 'SELECT type,enabled FROM network_preferences WHERE space=? AND actor=?', [a.space, a.id]), emailStatus: a.space === 'live' ? 'Email delivery is not configured' : 'Simulation: email preview' }); });
networkRoutes.post('/notifications/:id/read', async (c) => { const a = (await actor(c))!; await client.execute({ sql: 'UPDATE network_notifications SET read=1 WHERE id=? AND space=? AND actor=?', args: [c.req.param('id'), a.space, a.id] }); return c.json({ ok: true }); });
networkRoutes.post('/preferences', async (c) => { const a = (await actor(c))!, b = await body(c); assert(['match', 'sighting', 'message', 'claim', 'handover', 'organization'].includes(b.type) && typeof b.enabled === 'boolean', 400); await client.execute({ sql: 'INSERT INTO network_preferences VALUES(?,?,?,?) ON CONFLICT(space,actor,type) DO UPDATE SET enabled=excluded.enabled', args: [a.space, a.id, b.type, b.enabled ? 1 : 0] }); return c.json({ ok: true }); });
networkRoutes.get('/events', async (c) => { const a = (await actor(c))!; assert(a.role === 'presenter' && a.space !== 'live', 403); return c.json({ events: await rows(client, 'SELECT * FROM network_events WHERE space=? ORDER BY created_at,seq', [a.space]) }); });
networkRoutes.get('/architecture', c => c.json({ components: [
        { id: 'ui', name: 'Frontend', status: 'Implemented', files: ['public/network.html', 'public/network.js', 'public/network.css'], tech: 'Vanilla JavaScript + HTML + CSS', flow: 'Browser → local Hono API; no external assets' },
        { id: 'api', name: 'Recovery API', status: 'Implemented', files: ['src/network/routes.ts', 'src/network/store.ts'], tech: 'Hono 4 / TypeScript / Zod', flow: 'Authenticated API → scoped transaction → persisted events and inbox' },
        { id: 'ai', name: 'Match intelligence', status: 'Implemented', files: ['src/network/matching.ts', 'src/ai/matcher.ts', 'src/ai/banglish.ts'], tech: 'Deterministic bilingual lexical matcher; public structured attributes', flow: 'Public reports → candidate retrieval → stored weighted evidence; semantic image model unavailable; public-photo fingerprint implemented' },
        { id: 'db', name: 'Database', status: 'Implemented', files: ['src/network/store.ts', 'src/db/index.ts'], tech: 'libSQL client 0.18 / SQLite locally', flow: 'Separate entity tables, unique winning-claim indexes, append-only events' },
        { id: 'demo', name: 'Scenario fixtures', status: 'Simulated', files: ['src/network/routes.ts', 'public/scenarios.js'], tech: 'Fixed clock and scenario namespaces', flow: 'Presenter UI → ordinary API commands; simulations use real persistence' },
    ] }));
import { playScenario, scenarioSteps } from './scenarios';
const playing = new Set<string>();
networkRoutes.get('/demo/script', async (c) => {
    if (!DEMO)
        return c.notFound();
    const a = (await actor(c))!;
    assert(a.space !== 'live', 403);
    const scenario = a.space.replace('demo-', '');
    const [run] = await rows(client, 'SELECT cursor FROM network_runs WHERE space=?', [a.space]);
    return c.json({ cursor: Number(run?.cursor || 0), steps: scenarioSteps(scenario).map(({ label, persona, screen }) => ({ label, persona, screen })) });
});
networkRoutes.post('/demo/play', async (c) => {
    if (!DEMO)
        return c.notFound();
    const a = (await actor(c))!;
    assert(a.role === 'presenter' && a.space !== 'live', 403);
    assert(!playing.has(a.space), 409, 'Scenario is already playing.');
    const b = await body(c), scenario = a.space.replace('demo-', '');
    const count = z.number().int().min(0).max(scenarioSteps(scenario).length).parse(b.count);
    playing.add(a.space);
    try {
        const resetResult = await atomic(q => reset(q, scenario));
        await playScenario(scenario, count, async (persona, path, body) => {
            const token = await new SignJWT({ space: a.space, generation: resetResult.generation }).setProtectedHeader({ alg: 'HS256' }).setSubject(`${a.space}:${persona}`).setIssuer('campusfind-network').setAudience(config.appUrl).setIssuedAt().setExpirationTime('2h').sign(key);
            const response = await networkRoutes.request(path, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: `campusfind_network=${token}` }, body: JSON.stringify(body) });
            assert(response.ok, 409, `Scenario command failed (${response.status}): ${path.split('/')[1]}.`);
            return response.json();
        });
        await client.execute({ sql: 'INSERT INTO network_runs VALUES(?,?) ON CONFLICT(space) DO UPDATE SET cursor=excluded.cursor', args: [a.space, count] });
        await session(c, { ...a, ...resetResult });
        return c.json({ ok: true, cursor: count });
    }
    finally {
        playing.delete(a.space);
    }
});
