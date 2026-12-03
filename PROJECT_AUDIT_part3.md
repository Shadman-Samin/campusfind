# CampusFind Audit — Source Appendix

Full file snapshots from the audited source. Credential-like literal values have been replaced with `[REDACTED]`; no `.env` file or database is included.

## `src/config.ts` (full source snapshot; 73 lines)

```ts
import "dotenv/config";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const IS_VERCEL = Boolean(process.env.VERCEL);
const managedHost = IS_VERCEL || process.env.RENDER === "true";
const databaseUrl = process.env.DATABASE_URL || "file:./data/campusfind.db";
export const IS_PRODUCTION = process.env.ENV === "production" || process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production" || managedHost || !databaseUrl.startsWith("file:");
if (process.env.DEMO_MODE === 'true' && (IS_PRODUCTION || process.env.ENV === 'production' || process.env.VERCEL_ENV === 'production')) throw new Error('DEMO_MODE is prohibited in production.');
const jwtSecret = process.env.JWT_SECRET || "[REDACTED-DEVELOPMENT-FALLBACK]";
const hexKey = /^[0-9a-f]{64}$/i;
const suppliedKey = process.env.HANDOVER_KEY;
const appUrl = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
const requestedStorage = (process.env.STORAGE_MODE || "auto").toLowerCase();
const storageMode = requestedStorage === "auto" ? (IS_PRODUCTION ? "db" : "disk") : requestedStorage;

if (IS_PRODUCTION) {
  if (!hexKey.test(jwtSecret) || /^(.)\1+$/i.test(jwtSecret)) throw new Error("JWT_SECRET must be a random 32-byte hex key in production.");
  if (!suppliedKey || !hexKey.test(suppliedKey) || /^(.)\1+$/i.test(suppliedKey) || suppliedKey.toLowerCase() === jwtSecret.toLowerCase()) {
    throw new Error("HANDOVER_KEY must be an independent random 32-byte hex key in production.");
  }
  if (!URL.canParse(appUrl) || new URL(appUrl).protocol !== "https:" || new URL(appUrl).origin !== appUrl) {
    throw new Error("APP_URL must be the public HTTPS origin, without a path, in production.");
  }
  const url = URL.canParse(databaseUrl) ? new URL(databaseUrl) : null;
  if (!process.env.DATABASE_URL || !url || url.search || url.hash || url.username || url.password) throw new Error("Set an explicit durable DATABASE_URL with no embedded credentials or query parameters.");
  if (url.protocol === "file:") {
    if (managedHost || url.host || !databaseUrl.startsWith("file:///") || url.pathname.endsWith("/")) {
      throw new Error("DATABASE_URL must target managed libSQL on hosted platforms, or an absolute file:/// database on a mounted local volume.");
    }
    const relative = path.relative(path.resolve("public"), fileURLToPath(url));
    if (!path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(`..${path.sep}`)) throw new Error("DATABASE_URL must be outside the public directory.");
  } else if (!["libsql:", "https:"].includes(url.protocol) || !url.hostname || !process.env.DATABASE_AUTH_TOKEN?.trim()) {
    throw new Error("Remote DATABASE_URL requires TLS and DATABASE_AUTH_TOKEN.");
  }
  if (storageMode !== "db") throw new Error("Production requires STORAGE_MODE=db so media persists with reports.");
}
if (suppliedKey && !hexKey.test(suppliedKey)) throw new Error("HANDOVER_KEY must contain 64 hex characters.");

const reportEditWindowHours = Number(process.env.REPORT_EDIT_WINDOW_HOURS ?? "3");
if (!Number.isInteger(reportEditWindowHours) || reportEditWindowHours < 0) {
  throw new Error("REPORT_EDIT_WINDOW_HOURS must be a non-negative integer.");
}
const smtpPort = Number(process.env.SMTP_PORT || 587);
if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
  throw new Error("SMTP_PORT must be a valid TCP port.");
}

export const config = {
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || (IS_PRODUCTION ? "0.0.0.0" : "127.0.0.1"),
  nodeEnv: process.env.NODE_ENV || "development",
  appUrl,
  jwtSecret,
  handoverKey: suppliedKey || createHash("sha256").update(`local-pickup:${jwtSecret}`).digest("hex"),
  databaseUrl,
  databaseAuthToken: process.env.DATABASE_AUTH_TOKEN || undefined,
  aiProvider: (process.env.AI_PROVIDER || "auto").toLowerCase(),
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  openaiApiKey: process.env.OPENAI_API_KEY || "",
  storageMode,
  maxPhotoBytes: (IS_VERCEL ? 4 : 5) * 1024 * 1024,
  reportEditWindowHours,
  allowedEmailDomain: (process.env.ALLOWED_EMAIL_DOMAIN || "").trim().toLowerCase(),
  smtp: {
    host: process.env.SMTP_HOST || "",
    port: smtpPort,
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    from: process.env.SMTP_FROM || "CampusFind Alerts <alerts@campusfind.edu>",
  },
};
```

## `src/network/routes.ts` (full source snapshot; 506 lines)

```ts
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
```

## `public/index.html` (full source snapshot; 595 lines)

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="referrer" content="no-referrer" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; script-src-attr 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'" />
  <title>CampusFind — University AI Lost &amp; Found</title>
  <link rel="stylesheet" href="/utilities.css" />

  <style>
    :root {
      --bg: #F5F6F2;
      --surface: #FFFFFF;
      --surface-muted: #E9EDE7;
      --border: #D6DED8;
      --text-primary: #1C2420;
      --text-muted: #58665F;
      --accent: #176B55;
      --accent-hover: #125642;
      --accent-soft: #E8F3EE;
      --accent-ring: rgba(23, 107, 85, 0.2);
      --accent-text: #FFFFFF;
      --danger: #963B32;
      --warning: #8A5700;
      --info: #295D80;
    }

    body {
      font-family: 'DM Sans', 'Hind Siliguri', 'Nirmala UI', sans-serif;
      background-color: var(--bg);
      color: var(--text-primary);
      -webkit-font-smoothing: antialiased;
      margin: 0;
    }
    :lang(bn) { font-family: 'Hind Siliguri', 'DM Sans', sans-serif; }
    h1, h2, h3, h4 { font-family: 'Manrope', 'Hind Siliguri', sans-serif; }
    code, .font-mono, .tabular-nums { font-variant-numeric: tabular-nums; }
    .tabular-nums { font-variant-numeric: tabular-nums; }

    .btn-primary {
      background-color: var(--accent);
      color: var(--accent-text);
      border-radius: 7px;
      font-weight: 600;
      transition: background-color 0.16s ease, transform 0.16s ease, box-shadow 0.16s ease;
    }
    .btn-primary:hover { background-color: var(--accent-hover); box-shadow: 0 5px 12px rgb(23 107 85 / .16); transform: translateY(-1px); }
    .btn-primary:active { transform: translateY(0); }

    .btn-secondary {
      background-color: var(--surface);
      color: var(--text-primary);
      border: 1px solid var(--border);
      border-radius: 7px;
      font-weight: 600;
      transition: background-color 0.16s ease, border-color 0.16s ease, transform 0.16s ease;
    }
    .btn-secondary:hover { background-color: var(--surface-muted); border-color: #B8C8BE; transform: translateY(-1px); }
    button:disabled, input:disabled, select:disabled, textarea:disabled { opacity: 0.6; cursor: not-allowed; }

    .input-field {
      background-color: var(--surface);
      color: var(--text-primary);
      border: 1px solid var(--border);
      border-radius: 7px;
      outline: none;
      min-width: 0;
      max-width: 100%;
      transition: border-color 0.16s ease, box-shadow 0.16s ease;
    }
    .input-field:focus { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-ring); }

    .card-surface {
      background-color: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      transition: border-color 0.16s ease, box-shadow 0.16s ease;
    }
    .card-surface-interactive:hover { border-color: #9DB2A5; box-shadow: 0 8px 24px rgb(28 36 32 / .07); }
    :is(button, [role="button"], summary, [tabindex="-1"]):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    [hidden] { display: none !important; }

    .badge-lost { background-color: #F9E8C8; color: #815500; border-radius: 9999px; }
    .badge-found { background-color: #DCECF2; color: #295D80; border-radius: 9999px; }
    .badge-match { background-color: #DDEFE6; color: #276749; border-radius: 9999px; }
    .badge-returned { background-color: #E9EDE7; color: #4F5D55; border-radius: 9999px; }

    .nav-tab { position: relative; color: var(--text-muted); font-weight: 600; transition: color 0.16s ease; }
    .nav-tab:hover { color: var(--text-primary); }
    .nav-tab.active { color: var(--accent); font-weight: 700; }
    .nav-tab.active::after { content: ''; position: absolute; left: 0; right: 0; bottom: -21px; height: 2px; background-color: var(--accent); }

    .filter-chip { border: 1px solid var(--border); background-color: var(--surface); color: var(--text-muted); border-radius: 7px; transition: all 0.16s ease; }
    .filter-chip:hover { color: var(--text-primary); border-color: #B8C8BE; }
    .filter-chip.active { background-color: var(--accent); color: var(--accent-text); border-color: var(--accent); }

    #toast { max-width: calc(100vw - 40px); transform: translateY(16px); opacity: 0; pointer-events: none; transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1); }
    #toast.show { transform: translateY(0); opacity: 1; pointer-events: auto; }
    #toast-message { min-width: 0; overflow-wrap: anywhere; }
    #toast-undo { flex-shrink: 0; }
    #activity-content, #matches-container, #detail-modal, #notif-list { overflow-wrap: anywhere; }

    .modal-backdrop { margin: 0; width: 100%; height: 100%; max-width: none; max-height: none; color: inherit; opacity: 0; pointer-events: none; transition: opacity 0.18s ease; }
    .modal-backdrop.open { opacity: 1; pointer-events: auto; }
    .modal-backdrop:not([open]) { display: none; }
    .modal-backdrop::backdrop { background: transparent; }
    body:has(dialog[open]) { overflow: hidden; }
    #auth-modal > div { max-height: 90dvh; overflow-y: auto; }
    .eyebrow { color: var(--accent); font-size: 10px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; }
    .board-title { font-size: clamp(1.7rem, 3vw, 2.35rem); line-height: 1.08; letter-spacing: -.05em; font-weight: 800; }
    .board-tools { display: flex; flex-direction: column; gap: 8px; padding: 10px; border: 1px solid var(--border); background: var(--surface); border-radius: 10px; box-shadow: 0 8px 24px rgb(28 36 32 / .04); }
    .board-query { position: relative; min-width: 0; }
    .board-filters, .board-selects { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
    .board-filters { justify-content: space-between; }
    .board-tools :is(select, .filter-chip, #clear-filters) { min-height: 36px; }
    .report-actions { display: flex; flex-wrap: wrap; gap: 8px; }
    .report-actions button { min-height: 42px; padding: 9px 14px; font-size: 13px; }
    @media (min-width: 1024px) { .board-tools { flex-direction: row; align-items: center; gap: 14px; } .board-query { flex: 1; } .board-filters { gap: 14px; } }
    #feed-grid { align-items: start; gap: clamp(16px, 2vw, 26px); }
    .listing { position: relative; min-width: 0; overflow: hidden; overflow-wrap: anywhere; box-shadow: 0 2px 5px rgb(28 36 32 / .04), 0 8px 20px -12px rgb(28 36 32 / .14); }
    .listing:hover { border-color: #9DB2A5; box-shadow: 0 12px 28px -16px rgb(28 36 32 / .24); }
    .listing-media, .comparison-photo { position: relative; display: grid; place-items: center; overflow: hidden; aspect-ratio: 4 / 3; background: var(--surface-muted); }
    .listing-media img, .comparison-photo img { width: 100%; height: 100%; display: block; }
    .listing-media img { object-fit: cover; }
    .listing-body { padding: clamp(16px, 2vw, 22px); }
    .listing-meta, .listing-footer { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; }
    .listing-meta time { margin-left: auto; font-size: 12px; }
    .listing-meta time, .listing-location, .listing-footer > span, .no-photo { color: var(--text-muted); }
    .board-badge { display: inline-block; padding: 3px 10px; font-size: 12px; line-height: 1.4; font-weight: 700; }
    .listing h3 { margin: 10px 0 4px; font-size: clamp(1.2rem, 1.65vw, 1.42rem); font-weight: 700; letter-spacing: -.035em; line-height: 1.25; }
    .listing-location { font-size: 14px; line-height: 1.55; }
    .listing-note { margin-top: 6px; font-size: 12px; color: var(--text-muted); }
    .listing-footer { justify-content: space-between; border-top: 1px solid var(--border); margin-top: 16px; padding-top: 10px; font-size: 12px; }
    .listing-action { margin-left: auto; color: var(--accent); font-size: 14px; font-weight: 700; }
    .listing-action::after { content: ''; position: absolute; inset: 0; }
    .listing:hover .listing-action, .listing-action:focus-visible { text-decoration: underline; text-underline-offset: 3px; }
    .listing:has(.listing-action:focus-visible) { outline: 3px solid var(--accent); outline-offset: 3px; }
    .listing-action:focus-visible { outline: none; }
    .masked-label { position: absolute; bottom: 8px; left: 8px; padding: 3px 8px; border-radius: 4px; background: #1C2420; color: white; font-size: 11px; font-weight: 700; }
    .no-photo { padding: 6px; text-align: center; font-size: 12px; }
    .listing-media:has(.no-photo) { aspect-ratio: auto; padding: 9px; }
    #modal-media:has(.no-photo) { aspect-ratio: auto; width: 72px; min-height: 54px; }
    .case-overview:has(.no-photo) { grid-template-columns: auto minmax(0, 1fr); }
    .case-overview:has(.no-photo) > * { grid-column: auto; }
    #modal-media img { object-fit: contain; }
    #modal-item-id { max-width: 24ch; }
    #modal-edit-deadline:empty { display: none; }
    #feed-search:placeholder-shown { padding-right: 12px; }
    .inline-error { margin: 0; padding: 9px 12px; border-left: 3px solid var(--danger); background: #FBEDEC; color: #7E3029; font-size: 13px; overflow-wrap: anywhere; }
    .inline-error:empty { display: none; }
    #page-error:not(:empty) { margin-bottom: 12px; }
    .match-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .match-side { padding: clamp(14px, 2vw, 22px); }
    .match-side + .match-side { border-left: 1px solid var(--border); }
    .match-side h2 { margin: 6px 0 4px; font-size: clamp(16px, 1.4vw, 20px); line-height: 1.3; letter-spacing: -.025em; font-weight: 700; }
    .match-side p, .comparison-notes, .match-rank { color: var(--text-muted); font-size: 12px; line-height: 1.6; }
    .match-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; padding: 12px 18px; background: var(--bg); border-top: 1px solid var(--border); }
    .match-actions button { min-height: 42px; padding: 8px 14px; font-size: 13px; }
    .match-rank { margin-right: auto; } .match-rank strong { font-weight: 700; }
    .comparison { container-type: inline-size; min-width: 0; overflow-wrap: anywhere; border-top: 1px solid var(--border); }
    .comparison summary { cursor: pointer; color: var(--accent); font-size: 14px; font-weight: 700; padding: 13px 18px; min-height: 46px; scroll-margin-top: 72px; }
    .comparison summary:hover { background: var(--bg); }
    .comparison summary:focus-visible, .preview-card > button:focus-visible { outline-offset: -3px; }
    .compare-table { width: 100%; table-layout: fixed; text-align: left; font-size: 14px; line-height: 1.55; }
    .compare-table :is(th, td) { padding: 10px 18px; border-top: 1px solid var(--border); vertical-align: top; }
    .compare-table th { font-weight: 700; } .compare-table thead { background: var(--bg); font-size: 13px; }
    .compare-table thead th:first-child { width: 21%; } .compare-table tbody th { font-size: 13px; }
    .compare-table td { white-space: pre-wrap; } .compare-table td + td { border-left: 1px solid var(--border); }
    .compare-state { display: block; width: fit-content; margin-top: 3px; padding: 1px 6px; border-radius: 4px; background: var(--surface-muted); color: var(--text-muted); font-size: 11px; font-weight: 600; }
    tr[data-state="shared"] .compare-state { background: #E2F2E8; color: #276749; }
    tr[data-state="different"] .compare-state { background: var(--accent-soft); color: var(--accent-hover); }
    .compare-empty, .compare-zone { color: var(--text-muted); } .compare-zone { font-size: 12px; font-weight: 400; }
    .comparison-photo { width: min(100%, 144px); border-radius: 6px; white-space: normal; } .comparison-photo img { object-fit: contain; }
    .comparison-notes { padding: 12px 18px; border-top: 1px solid var(--border); }
    @container (max-width: 35rem) { .compare-table, .compare-table thead, .compare-table tbody { display: block; } .compare-table tr { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); } .compare-table thead th:first-child { display: none; } .compare-table :is(th, td) { padding: 8px 12px; } .compare-table tbody th { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px; background: var(--bg); } .compare-state { margin: 0 0 0 auto; } .compare-table td { border-top: 0; } }
    #preview-panel { min-width: 0; }
    .preview-card { overflow: hidden; border: 1px solid var(--border); border-radius: 8px; overflow-wrap: anywhere; }
    .preview-card > button { display: grid; gap: 3px; text-align: left; padding: 11px 13px; width: 100%; }
    .preview-card > button:hover { background: var(--bg); }
    .preview-card summary, .preview-card .comparison-notes { padding-inline: 12px; }
    #preview-panel, [data-claim-id], [aria-labelledby="related-claims-heading"], #rep-title { scroll-margin-top: 80px; }
    @media (min-width: 1024px) { .preview-jump { display: none; } }
    @media (max-width: 639px) { #view-feed > div + div { margin-top: 16px; } .board-filters { justify-content: flex-start; align-items: stretch; gap: 6px; } .board-selects { width: 100%; } .board-selects select { flex: 1 1 0; min-width: 0; width: 0; } .match-actions { padding: 12px; } .match-rank { width: 100%; } #modal-media:has(img) { aspect-ratio: auto; height: 150px; } #auth-btn { white-space: nowrap; } #auth-btn .account-name { display: inline-block; max-width: 21vw; overflow: hidden; text-overflow: ellipsis; vertical-align: bottom; } }
  </style>
</head>
<body class="min-h-screen flex flex-col">
  <a href="#main-content" class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:bg-white focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-[#176B55] focus:shadow-lg">Skip to main content</a>

  <!-- Sticky 64px Navigation Header -->
  <header class="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur border-b border-[#D6DED8]">
    <div class="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">

      <!-- Brand -->
      <button type="button" onclick="switchView('feed')" class="flex items-center gap-2.5 text-left">
        <div class="w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0 bg-[#176B55]">
          <svg class="w-4 h-4 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
            <rect x="4" y="4" width="7" height="7" rx="1.5"></rect>
            <circle cx="16.5" cy="16.5" r="3.5"></circle>
            <path d="M14 7.5h6M7.5 14v6" stroke-linecap="round"></path>
          </svg>
        </div>
        <div class="leading-tight">
<span class="text-[15px] font-extrabold tracking-tight text-[#1C2420] block">CampusFind</span>
           <span class="text-[10px] font-semibold text-[#58665F] uppercase tracking-wider hidden sm:block">Campus recovery desk</span>
        </div>
      </button>

      <!-- Desktop Tabs -->
      <nav class="hidden md:flex items-center gap-7" aria-label="Primary navigation">
        <button type="button" data-nav="feed" aria-current="page" onclick="switchView('feed')" class="nav-tab active text-sm py-1">Feed</button>
        <button type="button" data-nav="matches" onclick="switchView('matches')" class="nav-tab text-sm py-1 flex items-center gap-1.5">
          <span>Matches</span>
          <span id="nav-match-count" class="badge-match text-[11px] font-semibold px-1.5 py-0.5 leading-none tabular-nums hidden">0</span>
        </button>
        <button type="button" data-nav="report" onclick="switchView('report')" class="nav-tab text-sm py-1">Report Item</button>
        <button type="button" data-nav="activity" onclick="switchView('activity')" class="nav-tab text-sm py-1">My Activity</button>
      </nav>

      <!-- Right Controls: Notifications + Auth + Report CTA -->
      <div class="flex items-center gap-2">
        <a href="/network.html" class="hidden md:flex text-xs font-semibold text-[#176B55] px-2 py-2">Network &rarr;</a>
        <button id="notif-btn" type="button" onclick="openNotifications()" class="hidden relative p-2 rounded-[8px] border border-[#D6DED8] hover:bg-[#E9EDE7] text-[#58665F]" aria-label="Notifications">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"></path>
          </svg>
          <span id="notif-dot" class="hidden absolute top-1 right-1 w-2 h-2 rounded-full bg-[#176B55]"></span>
        </button>

        <button id="auth-btn" type="button" onclick="openAuthModal()" class="btn-secondary px-3 py-2 text-xs">
          Sign In
        </button>

        <button type="button" onclick="switchView('report')" aria-label="Report an item" class="btn-primary px-3.5 py-2 text-xs sm:text-sm hidden sm:flex items-center gap-1.5 shrink-0">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
            <path stroke-linecap="round" d="M12 5v14M5 12h14"></path>
          </svg>
          <span class="hidden sm:inline">Report Item</span>
        </button>
      </div>
    </div>
  </header>

  <!-- Mobile Sub-Nav -->
  <div class="md:hidden bg-white border-b border-[#D6DED8] px-3 py-2 flex items-center justify-around text-xs font-medium">
    <button type="button" data-mobile-nav="feed" aria-current="page" onclick="switchView('feed')" class="px-2.5 py-1.5 rounded-[8px] bg-[#E9EDE7] text-[#1C2420] font-semibold">Feed</button>
    <button type="button" data-mobile-nav="matches" onclick="switchView('matches')" class="px-2.5 py-1.5 rounded-[8px] text-[#58665F] flex items-center gap-1">
      <span>Matches</span>
      <span id="mobile-match-count" class="badge-match text-[10px] font-semibold px-1.5 py-0.5 leading-none tabular-nums hidden">0</span>
    </button>
    <button type="button" data-mobile-nav="report" onclick="switchView('report')" class="px-2.5 py-1.5 rounded-[8px] text-[#58665F]">Report</button>
    <button type="button" data-mobile-nav="activity" onclick="switchView('activity')" class="px-2.5 py-1.5 rounded-[8px] text-[#58665F]">Activity</button>
    <a href="/network.html" class="px-2 py-1.5 text-[#176B55]">Network</a>
  </div>

  <!-- Main Content -->
  <main id="main-content" class="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
    <p id="page-error" class="inline-error" role="alert"></p>

    <!-- ==================== VIEW 1: LIVE FEED ==================== -->
    <section id="view-feed" class="space-y-6">
      <div class="space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div class="space-y-1.5">
            <p class="eyebrow">Campus noticeboard</p>
            <h1 class="board-title">Find what you lost on campus.</h1>
            <p class="text-sm text-[#58665F]">Search reports in English, <span lang="bn">বাংলা</span> or Banglish.</p>
          </div>
          <div class="report-actions">
            <button type="button" onclick="switchView('report', false, 'LOST')" class="btn-primary">Report lost item</button>
            <button type="button" onclick="switchView('report', false, 'FOUND')" class="btn-secondary">Report found item</button>
          </div>
        </div>

        <!-- Bilingual Search Bar -->
        <div class="board-tools">
        <div class="board-query">
          <svg class="w-4 h-4 text-[#58665F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <circle cx="11" cy="11" r="7"></circle>
            <path stroke-linecap="round" d="M20 20l-3.5-3.5"></path>
          </svg>
          <input
            id="feed-search"
            aria-label="Search campus reports"
            type="text"
            placeholder="Try 'earbuds', 'মানিব্যাগ' or 'kalo ghori'"
            class="input-field w-full pl-10 pr-16 py-3 text-sm"
          />
          <button id="clear-search" type="button" onclick="clearFeedSearch()" class="hidden absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#58665F] hover:text-[#1C2420] px-2 py-0.5 rounded bg-[#E9EDE7]">Clear</button>
        </div>

        <!-- Quick Filter Bar -->
        <div class="board-filters">
          <div class="flex items-center gap-1.5" id="status-filter-group" role="group" aria-label="Report type">
            <button type="button" data-status="ALL" aria-pressed="true" class="filter-chip active px-3 py-1.5 text-xs font-medium">All</button>
            <button type="button" data-status="LOST" aria-pressed="false" class="filter-chip px-3 py-1.5 text-xs font-medium">Lost</button>
            <button type="button" data-status="FOUND" aria-pressed="false" class="filter-chip px-3 py-1.5 text-xs font-medium">Found</button>
          </div>

          <div class="board-selects">
            <select id="filter-category" aria-label="Filter by category" class="input-field px-3 py-1.5 text-xs font-medium text-[#1C2420] cursor-pointer">
              <option value="ALL">All Categories</option>
              <option value="ID Card">ID Card</option>
              <option value="Electronics">Electronics</option>
              <option value="Wallet">Wallet</option>
              <option value="Keys">Keys</option>
              <option value="Accessories">Accessories</option>
              <option value="Backpack">Backpack</option>
            </select>

            <select id="filter-zone" aria-label="Filter by campus zone" class="input-field px-3 py-1.5 text-xs font-medium text-[#1C2420] cursor-pointer">
              <option value="ALL">All Zones</option>
              <option value="AB4">AB4</option>
              <option value="Knowledge Tower">Knowledge Tower</option>
              <option value="Cafeteria">Cafeteria</option>
              <option value="Transport / Bus">Transport / Bus</option>
              <option value="Innovation Lab">Innovation Lab</option>
              <option value="Central Library">Central Library</option>
            </select>

            <select id="feed-sort" aria-label="Sort campus reports" class="input-field px-3 py-1.5 text-xs font-medium text-[#1C2420] cursor-pointer">
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>

            <button type="button" id="clear-filters" hidden onclick="clearFeedFilters()" class="btn-secondary px-3 py-1.5 text-xs">Clear filters</button>
          </div>
        </div>
        </div>
      </div>

      <div class="space-y-3">
        <div class="flex items-center justify-between gap-2"><h2 class="text-base font-semibold">Campus reports</h2><span class="text-xs text-[#58665F] tabular-nums" id="feed-count-label" role="status">Loading listings...</span></div>
        <div id="feed-grid" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"></div>
      </div>
    </section>

    <!-- ==================== VIEW 2: AI MATCH DASHBOARD ==================== -->
    <section id="view-matches" class="hidden space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <p class="eyebrow">Match suggestions</p>
          <h1 class="board-title">Compare reports</h1>
          <p class="text-sm text-[#58665F] mt-0.5">Possible leads, ranked from the details people reported. Compare the evidence before you decide what to do next.</p>
        </div>
        <div class="flex items-center gap-2"><span id="ai-engine-badge" class="text-[11px] text-[#58665F]">Checking engine configuration</span><button type="button" id="refresh-matches-btn" onclick="refreshMatchSuggestions()" class="btn-secondary px-3.5 py-2 text-xs">Refresh suggestions</button></div>
      </div>
      <div id="match-scope" hidden class="flex gap-2" role="group" aria-label="Match scope">
        <button type="button" data-scope="mine" class="filter-chip px-3 py-1.5 text-xs">My reports</button>
        <button type="button" data-scope="campus" class="filter-chip px-3 py-1.5 text-xs">All campus reports</button>
      </div>
      <p id="matches-error" class="inline-error" role="alert"></p>
      <div id="matches-container" class="space-y-5"></div>
    </section>

    <!-- ==================== VIEW 3: SMART REPORT FLOW ==================== -->
    <section id="view-report" class="hidden space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p class="eyebrow">One clear next step</p>
          <h1 id="report-heading" class="board-title">Report a lost item</h1>
          <p id="report-context" class="text-xs sm:text-sm text-[#58665F] mt-0.5">Only share what you know. Compare possible matches before publishing.</p>
        </div>

        <div class="inline-flex p-1 bg-white border border-[#D6DED8] rounded-[8px] self-start sm:self-auto">
          <button type="button" id="rep-type-lost" onclick="setReportType('LOST')" class="px-4 py-1.5 text-xs font-semibold rounded-[6px] btn-primary">I Lost Something</button>
          <button type="button" id="rep-type-found" onclick="setReportType('FOUND')" class="px-4 py-1.5 text-xs font-semibold rounded-[6px] text-[#58665F] hover:text-[#1C2420]">I Found Something</button>
        </div>
      </div>

      <button type="button" class="preview-jump btn-secondary px-4 py-2 text-xs" onclick="jumpTo('preview-panel')">Jump to match preview &darr;</button>
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form id="report-form" autocomplete="off" class="lg:col-span-7 card-surface p-5 sm:p-6 space-y-5" onsubmit="handleReportSubmit(event)">
          <div class="space-y-1.5">
            <label for="rep-title" class="block text-xs font-semibold text-[#1C2420]">Item Title (English, বাংলা, or Banglish)</label>
            <input id="rep-title" type="text" required placeholder="e.g., Black AirPods Pro Case or কালো মানিব্যাগ" class="input-field w-full px-3.5 py-2.5 text-sm" />
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div class="space-y-1.5">
              <label for="rep-category" class="block text-xs font-semibold text-[#1C2420]">Category</label>
              <select id="rep-category" class="input-field w-full px-3 py-2.5 text-sm">
                <option value="">Not sure</option>
                <option value="Electronics">Electronics</option>
                <option value="ID Card">ID Card</option>
                <option value="Wallet">Wallet</option>
                <option value="Keys">Keys</option>
                <option value="Accessories">Accessories</option>
                <option value="Backpack">Backpack</option>
              </select>
            </div>
            <div class="space-y-1.5">
              <label for="rep-zone" class="block text-xs font-semibold text-[#1C2420]">Campus Zone</label>
              <select id="rep-zone" class="input-field w-full px-3 py-2.5 text-sm">
                <option value="">Not sure</option>
                <option value="AB4">AB4</option>
                <option value="Knowledge Tower">Knowledge Tower</option>
                <option value="Cafeteria">Cafeteria</option>
                <option value="Transport / Bus">Transport / Bus</option>
                <option value="Innovation Lab">Innovation Lab</option>
                <option value="Central Library">Central Library</option>
              </select>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div class="space-y-1.5">
              <label for="rep-location-detail" class="block text-xs font-semibold text-[#1C2420]">Specific Spot / Floor</label>
              <input id="rep-location-detail" type="text" placeholder="e.g., 3rd Floor, Room 302" class="input-field w-full px-3.5 py-2.5 text-sm" />
            </div>
            <div id="custody-field" hidden class="space-y-1.5">
              <label for="rep-custody" class="block text-xs font-semibold text-[#1C2420]">Where is the found item?</label>
              <select id="rep-custody" class="input-field w-full px-3 py-2.5 text-sm">
                <option value="FINDER">Held by Finder / Reporter</option>
                <option value="DESK">I dropped it at the campus security desk</option>
              </select>
            </div>
          </div>

          <div class="space-y-1.5">
            <label for="rep-occurred-at" class="block text-xs font-semibold text-[#1C2420]">When did this happen? (Campus time, Asia/Dhaka)</label>
            <input id="rep-occurred-at" type="datetime-local" class="input-field w-full px-3.5 py-2.5 text-sm" />
            <p class="text-[11px] text-[#58665F]">Leave blank if you do not know the time.</p>
          </div>

          <div class="space-y-1.5">
            <label for="rep-desc" class="block text-xs font-semibold text-[#1C2420]">Public Description</label>
            <textarea id="rep-desc" rows="3" placeholder="Color, brand, general condition. Avoid typing sensitive ID numbers here..." class="input-field w-full px-3.5 py-2.5 text-sm resize-none"></textarea>
          </div>

          <!-- Real Photo Upload -->
          <div class="space-y-2.5">
            <label for="rep-photo" id="rep-photo-label" class="block text-xs font-semibold text-[#1C2420]">Item Photo (Optional)</label>
            <input id="rep-photo" type="file" accept="image/png,image/jpeg,image/webp" class="input-field w-full px-3 py-2 text-xs file:mr-3 file:py-1 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-[#E8F3EE] file:text-[#176B55] hover:file:bg-[#DBEAFE]" />
            <label class="flex items-center gap-2.5 cursor-pointer select-none pt-0.5">
              <input id="rep-sensitive" type="checkbox" class="w-4 h-4 rounded border-[#CBD5E1] accent-[#176B55]" />
              <span class="text-xs text-[#58665F]">Contains sensitive info (Student ID, NID, bank card) — <strong class="text-[#1C2420] font-medium">server-side blur mask</strong></span>
            </label>
          </div>

          <!-- Private Verification Detail -->
          <div class="bg-[#E9EDE7] border border-[#D6DED8] rounded-[8px] p-4 space-y-2">
            <div class="flex items-center gap-2">
              <label for="rep-private" class="text-xs font-semibold text-[#1C2420]">Private Verification Detail</label>
              <span class="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-white border border-[#D6DED8] text-[#58665F] ml-auto">Private</span>
            </div>
            <p class="text-[11px] text-[#58665F]">Keep identifying marks here, not in the public description. <span lang="bn">গোপন চিহ্ন এখানে লিখুন, প্রকাশ্য বর্ণনায় নয়।</span></p>
            <input id="rep-private" type="text" placeholder="e.g., Small scratch on back, specific sticker, or last 3 digits of ID" class="input-field w-full px-3 py-2 text-xs bg-white" />
          </div>

          <p id="report-error" class="inline-error" role="alert"></p>
          <div class="pt-1 flex items-center justify-end gap-2.5">
            <button type="button" onclick="switchView('feed')" class="btn-secondary px-4 py-2.5 text-xs">Cancel</button>
            <button type="submit" id="rep-submit-btn" class="btn-primary px-5 py-2.5 text-xs">Publish Report</button>
          </div>
        </form>

        <!-- Sticky Live AI Match Preview -->
        <aside id="preview-panel" tabindex="-1" aria-label="Live match preview" class="lg:col-span-5 lg:sticky lg:top-24 card-surface p-5 space-y-4">
          <div class="flex items-center justify-between border-b border-[#D6DED8] pb-3.5">
            <div class="flex items-center gap-2">
              <span class="w-2 h-2 rounded-full bg-[#10B981]"></span>
              <h2 class="text-sm font-semibold text-[#1C2420]">Live AI Match Preview</h2>
            </div>
            <span id="live-match-target" class="text-[11px] font-medium text-[#58665F]">Scanning FOUND items</span>
          </div>
          <p class="text-xs text-[#58665F]">Compare your draft with a published report. Scores rank suggestions; they are not proof of ownership.</p>
          <div id="live-match-results" aria-live="polite" class="space-y-3"></div>
          <button type="button" class="preview-jump btn-secondary px-3 py-2 text-xs" onclick="jumpTo('rep-title')">Back to report &uarr;</button>
        </aside>
      </div>
    </section>

    <!-- ==================== VIEW 4: MY ACTIVITY & CLAIM REVIEW ==================== -->
    <section id="view-activity" class="hidden space-y-6">
      <div>
        <h1 class="text-xl sm:text-2xl font-extrabold tracking-tight text-[#1C2420]">My recovery</h1>
        <p class="text-xs sm:text-sm text-[#58665F] mt-0.5">Follow reports, claims, review decisions, and pickup from one place.</p>
      </div>
      <div id="activity-content" class="space-y-6"></div>
    </section>

  </main>

  <!-- ==================== ITEM DETAIL MODAL ==================== -->
  <dialog id="detail-modal" aria-labelledby="modal-title" aria-modal="true" class="modal-backdrop fixed inset-0 z-50 bg-[#1C2420]/45 backdrop-blur-[2px] flex items-center justify-center p-4" oncancel="event.preventDefault();closeModal()" onclick="if(event.target===this) closeModal()">
    <div class="bg-white border border-[#D6DED8] rounded-[12px] max-w-2xl w-full max-h-[90vh] overflow-y-auto" onclick="event.stopPropagation()">
      <div class="px-5 py-4 border-b border-[#D6DED8] flex items-start justify-between gap-3 sticky top-0 bg-white z-10">
        <div class="min-w-0 flex-1 space-y-2">
          <h2 id="modal-title" class="text-lg font-bold text-[#1C2420] leading-snug"></h2>
          <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <span id="modal-status-badge" class="badge-found text-[11px] font-semibold px-2.5 py-0.5">FOUND</span>
          <span id="modal-item-id" class="text-xs text-[#58665F] font-mono tabular-nums min-w-0 truncate"></span>
          <span id="modal-custody-badge" class="text-[11px] font-medium text-[#58665F] bg-[#F8FAFC] border border-[#D6DED8] px-2 py-0.5 rounded-[6px]"></span>
          <button type="button" id="modal-edit-btn" class="btn-secondary px-3 py-1.5 text-xs w-full sm:w-auto">Edit report</button>
          <span id="modal-edit-deadline" class="text-[11px] text-[#58665F] tabular-nums w-full sm:w-auto"></span>
          </div>
        </div>
        <button type="button" autofocus onclick="closeModal()" aria-label="Close item details" class="p-1.5 rounded-[8px] text-[#58665F] hover:text-[#1C2420] hover:bg-[#E9EDE7] shrink-0">✕</button>
      </div>

      <div class="p-5 sm:p-6 space-y-6">
        <div class="case-overview grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
          <div id="modal-media" class="sm:col-span-5 aspect-[4/3] rounded-[10px] overflow-hidden border border-[#D6DED8] bg-[#E9EDE7] relative flex items-center justify-center"></div>
          <div class="sm:col-span-7 space-y-3 min-w-0">
            <div>
              <div id="modal-category" class="text-[11px] font-semibold uppercase tracking-wider text-[#58665F]"></div>
            </div>
            <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#58665F]">
              <span id="modal-location"></span>
              <span id="modal-time" class="tabular-nums"></span>
            </div>
            <p id="modal-desc" class="text-sm text-[#58665F] leading-relaxed"></p>
          </div>
        </div>

        <details class="bg-[#F8FAFC] border border-[#D6DED8] rounded-[8px] p-3 space-y-2">
          <summary id="modal-progress" class="text-xs font-semibold cursor-pointer text-[#58665F]">Case progress</summary>
          <div class="grid grid-cols-4 gap-2" id="modal-stepper"></div>
          <p class="text-[11px] text-[#58665F]">Follow claim review and pickup in My Activity.</p>
        </details>
        <div id="modal-verify-section" class="border-t border-[#D6DED8] pt-5"></div>
      </div>
    </div>
  </dialog>

  <!-- ==================== AUTH MODAL ==================== -->
  <dialog id="auth-modal" aria-labelledby="auth-modal-title" aria-modal="true" class="modal-backdrop fixed inset-0 z-50 bg-[#1C2420]/45 backdrop-blur-[2px] flex items-center justify-center p-4" oncancel="event.preventDefault();closeAuthModal()" onclick="if(event.target===this) closeAuthModal()">
    <div class="bg-white border border-[#D6DED8] rounded-[12px] max-w-md w-full p-6 space-y-5" onclick="event.stopPropagation()">
      <div class="flex items-center justify-between">
        <h2 id="auth-modal-title" class="text-lg font-bold text-[#1C2420]">Sign in to CampusFind</h2>
        <button type="button" aria-label="Close sign-in dialog" onclick="closeAuthModal()" class="p-1.5 text-[#58665F] hover:text-[#1C2420]">✕</button>
      </div>
      <p id="auth-context" class="text-sm text-[#58665F]"></p>

      <!-- Quick Demo Account Switcher -->
      <div id="demo-accounts" hidden class="bg-[#F8FAFC] border border-[#D6DED8] rounded-[8px] p-3 space-y-2">
        <div class="text-[11px] font-semibold text-[#58665F] uppercase tracking-wider">1-Click Demo Accounts</div>
        <div class="grid grid-cols-3 gap-1.5">
          <button type="button" onclick="demoLogin('student@diu.edu.bd')" class="btn-secondary py-1.5 text-[11px]">Student</button>
          <button type="button" onclick="demoLogin('finder@diu.edu.bd')" class="btn-secondary py-1.5 text-[11px]">Finder</button>
          <button type="button" onclick="demoLogin('desk@diu.edu.bd')" class="btn-secondary py-1.5 text-[11px]">Security Desk</button>
        </div>
      </div>

      <form id="auth-form" onsubmit="handleAuthSubmit(event)" class="space-y-3.5">
        <div id="auth-name-wrap" class="hidden space-y-1">
          <label for="auth-name" class="block text-xs font-semibold text-[#1C2420]">Full Name</label>
          <input id="auth-name" type="text" placeholder="e.g., Shadman Samin" class="input-field w-full px-3 py-2 text-sm" />
        </div>
        <div id="auth-sid-wrap" class="hidden space-y-1">
          <label for="auth-sid" class="block text-xs font-semibold text-[#1C2420]">Student ID (optional)</label>
          <input id="auth-sid" type="text" placeholder="e.g., 251-35-536" class="input-field w-full px-3 py-2 text-sm" />
        </div>
        <div class="space-y-1">
          <label for="auth-email" class="block text-xs font-semibold text-[#1C2420]">Email Address</label>
          <input id="auth-email" type="email" required placeholder="you@example.edu" class="input-field w-full px-3 py-2 text-sm" />
        </div>
        <div class="space-y-1">
          <label for="auth-password" class="block text-xs font-semibold text-[#1C2420]">Password</label>
          <input id="auth-password" type="password" autocomplete="current-password" required placeholder="••••••••" class="input-field w-full px-3 py-2 text-sm" />
        </div>
        <p id="auth-error" class="inline-error" role="alert"></p>
        <button type="submit" id="auth-submit-btn" class="btn-primary w-full py-2.5 text-sm">Sign In</button>
      </form>

      <div class="text-center text-xs text-[#58665F]">
        <button type="button" id="auth-toggle-mode" onclick="toggleAuthMode()" class="text-[#176B55] hover:underline font-medium">
          Need an account? Register
        </button>
      </div>
    </div>
  </dialog>

  <!-- ==================== NOTIFICATIONS MODAL ==================== -->
  <dialog id="notif-modal" aria-labelledby="notif-title" aria-modal="true" class="modal-backdrop fixed inset-0 z-50 bg-[#1C2420]/45 backdrop-blur-[2px] flex items-center justify-center p-4" oncancel="event.preventDefault();closeNotifModal()" onclick="if(event.target===this) closeNotifModal()">
    <div class="bg-white border border-[#D6DED8] rounded-[12px] max-w-md w-full max-h-[80vh] overflow-y-auto p-5 space-y-4" onclick="event.stopPropagation()">
      <div class="flex items-center justify-between border-b border-[#D6DED8] pb-3">
        <h2 id="notif-title" class="text-base font-bold text-[#1C2420]">Notifications</h2>
        <button type="button" aria-label="Close notifications" onclick="closeNotifModal()" class="p-1.5 text-[#58665F] hover:text-[#1C2420]">✕</button>
      </div>
      <div id="notif-list" class="space-y-2.5"></div>
      <p id="notif-error" class="inline-error" role="alert"></p>
    </div>
  </dialog>

  <!-- Toast -->
  <div id="toast" class="fixed bottom-5 right-5 z-50 bg-[#1C2420] text-white border border-[#334155] px-4 py-2.5 rounded-[8px] text-xs font-medium flex items-center gap-3">
    <span id="toast-message" role="status" class="tabular-nums"></span>
    <button id="toast-undo" type="button" class="hidden text-[#34D399] hover:underline font-semibold">Undo</button>
  </div>

  <script src="/app.js"></script>
</body>
</html>
```

## `public/app.js` (full source snapshot; 1506 lines)

```js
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
  if (!byId('demo-accounts').hidden) return signIn('login', { email, password: '[REDACTED-DEMO-PASSWORD]' });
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
```

## `public/network.html` (full source snapshot; 69 lines)

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'">
  <title>CampusFind · A signal toward home</title>
  <script src="/theme-init.js"></script>
  <link rel="preload" href="/fonts/instrument-sans-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/fonts/bricolage-grotesque-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/tokens.css">
  <link rel="stylesheet" href="/network.css">
  <script src="/icons.js" defer></script>
  <script src="/network.js" defer></script>
</head>
<body>
  <a class="skip" href="#content">Skip to content</a>
  <span id="demo-marker" class="pill" role="status">LOCAL RECOVERY NETWORK</span>
  <header class="masthead">
    <a class="brand" href="/network.html" aria-label="CampusFind, discover">
      <span class="brand-icon" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5"><ellipse cx="24" cy="36" rx="19" ry="8"/><ellipse cx="24" cy="36" rx="11" ry="4"/><path d="M35 16c0 8-11 20-11 20S13 24 13 16a11 11 0 1 1 22 0Z" fill="var(--bg)"/><circle cx="24" cy="16" r="4"/></svg></span>
      <span class="brand-copy">CampusFind <span class="edition">BEACON / DHAKA</span></span>
    </a>
    <div class="header-actions">
      <span id="mode" class="pill">Local recovery network</span>
      <button id="theme" aria-label="Switch color theme">Dark theme</button>
      <a href="/index.html">Campus app <span aria-hidden="true">↗</span></a>
    </div>
  </header>
  <div class="workspace">
    <aside class="sidebar">
      <nav aria-label="Network navigation">
        <button data-nav="home" class="active">01 <span>Discover</span></button>
        <button data-nav="places">02 <span>Places & network</span></button>
        <button data-nav="reports">03 <span>Lost & found</span></button>
        <button data-nav="matches">04 <span>Match intelligence</span></button>
        <button data-nav="activity">05 <span>Recovery desk</span></button>
        <button data-nav="inbox">06 <span>Inbox <b id="unread"></b></span></button>
        <button data-nav="simulation">07 <span>Live simulation</span></button>
        <button data-nav="architecture">08 <span>Under the hood</span></button>
      </nav>
    </aside>
    <main id="content" tabindex="-1"><div id="screen" aria-live="polite"></div></main>
    <aside id="presenter" class="presenter" aria-label="Live recovery showcase controls" hidden>
      <div class="presenter-script">
        <div class="console-title"><span class="status-dot" aria-hidden="true"></span><p class="eyebrow">SHOWCASE CONTROL</p><span class="pill demo">DEMO DATA</span></div>
        <h2>Recovery, live.</h2>
        <p class="muted small">Simulated people. Real reports, match evidence, private verification and handover decisions.</p>
        <div class="persona-controls">
          <div><label for="scenario">Recovery scenario</label><select id="scenario"></select></div>
          <div><label for="persona">Active persona</label><select id="persona"></select></div>
        </div>
        <div class="progress"><span id="step-position">0 / 0</span><span>steps</span></div>
        <h3 id="beat">Ready when you are.</h3>
        <div class="console-controls"><button data-action="back" title="Replay to the preceding step (Alt+Left)">← Back</button><button data-action="next" class="primary" title="Next step (Alt+Right)">Next →</button></div>
        <div class="console-controls"><button data-action="replay">Replay</button><button data-action="reset">Reset</button><button data-action="reset-all">Reset all</button></div>
        <p class="presenter-hints"><span><kbd>Alt</kbd> + <kbd>←</kbd> / <kbd>→</kbd> step</span><span><kbd>R</kbd> replay</span><span>Back reconstructs prior state.</span></p>
      </div>
      <section class="presenter-events" aria-label="Persisted recovery events">
        <div class="timeline-title"><div><p class="eyebrow">PERSISTED EVENTS</p><h3>Every step leaves a trace.</h3></div><button data-action="timeline" aria-label="Refresh event stream">↻</button></div>
        <ol id="timeline" class="timeline" tabindex="0" aria-label="Recovery event history" aria-live="polite" aria-relevant="additions"><li>Waiting for an application event.</li></ol>
      </section>
    </aside>
  </div>
  <footer><span>Public details. Private proof. Human decisions.</span><span>Dhaka · Community-listed places · No partnership implied</span></footer>
  <div id="toast" role="status" hidden></div>
</body>
</html>
```

## `public/network.js` (full source snapshot; 521 lines)

```js
'use strict';
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x]));
const path = id => encodeURIComponent(id);
const state = { view: 'home', session: null, places: [], reports: [], scenario: 'hero', persona: 'owner', cursor: 0, steps: [], events: [], place: null, reportZoneId: null, busy: false };
async function api(url, body) {
    const r = await fetch('/api/network' + url, { credentials: 'same-origin', ...(body !== undefined ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) });
    const data = await r.json();
    if (!r.ok)
        throw Error(data.error || 'The request could not be completed.');
    return data;
}
let timer;
function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(timer); timer = setTimeout(() => $('toast').hidden = true, 5000); }
function button(label, action, id = '', primary = false) { return `<button data-action="${action}" data-id="${esc(id)}"${primary ? ' class="primary"' : ''}>${esc(label)}</button>`; }
function placeName(id) { return state.places.find(p => p.id === id)?.name || id; }
function empty(title, copy) { return `<div class="empty">${window.beaconIcon?.('pin',24)||''}<h3>${esc(title)}</h3><p>${esc(copy)}</p></div>`; }
function heading(kicker, title, copy) { return `<p class="eyebrow">${esc(kicker)}</p><h2>${esc(title)}</h2><p class="muted">${esc(copy)}</p>`; }
const icon = (name, size=20) => window.beaconIcon?.(name, size) || '';
const typeLabel = type => `<span class="pill ${esc(type)}" data-type="${esc(type)}">${icon(type,16)} ${esc(type === 'sighting' ? 'Sighting' : type === 'found' ? 'Found' : 'Lost')}</span>`;
const when = time => new Date(time).toLocaleString('en-GB',{timeZone:'Asia/Dhaka',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
function photo(r, eager=false) { return r.photo_url ? `<img class="report-thumb" src="${esc(r.photo_url)}" alt="${esc(r.title)}" width="640" height="480" loading="${eager?'eager':'lazy'}">` : `<div class="placeholder">${icon('bag',24)}<span>No public photo</span></div>`; }
function reportCard(r) { return `<article class="report-tile type-${esc(r.type)}"><button class="tile-image" data-action="report" data-id="${esc(r.id)}" aria-label="Open ${esc(r.title)}">${photo(r)}</button><div class="tile-body"><div class="section-head">${typeLabel(r.type)}<span class="small muted">${esc(r.state)}</span></div><h3><button class="text-button" data-action="report" data-id="${esc(r.id)}">${esc(r.title)}</button></h3><p>${icon('pin',16)} ${esc(placeName(r.place_id))}</p><time class="small muted">${when(r.occurred_at)} · Dhaka</time><div class="tile-actions">${r.type==='found' && r.state==='open'?button('Start an ownership claim','claim',r.id):''}${r.type==='lost' && r.state==='open'?button('Add a sighting','sighting',r.id):''}</div></div></article>`; }
function placeCard(p) { return `<article class="place-row"><span class="place-symbol">${icon(p.category==='Metro'?'route':'pin',24)}</span><div><span class="eyebrow">${esc(p.category)} / ${esc(p.area)}</span><h3>${esc(p.name)}</h3><p class="small muted">${esc(p.partnership)}</p></div><div class="place-meta"><span class="pill">${esc(p.mode)}</span><span class="data">${p.counts.lost} lost · ${p.counts.found} found · ${p.counts.sightings} sightings</span></div>${button('Explore place','place',p.id)}</article>`; }
function signalMap(compact=false) {
 const nodes=state.places.map(p=>{const count=p.counts.lost+p.counts.found+p.counts.sightings;const recent=state.reports.some(r=>r.place_id===p.id && r.created_at>=(state.session.clock || Date.now())-86400000);return `<g role="button" tabindex="0" data-action="map-place" data-id="${p.id}" aria-label="${esc(p.name)}, ${count} reports"><title>${esc(p.name)}: ${count} reports</title>${recent?`<circle class="ping-ring" cx="${p.x}" cy="${p.y}" r="${8+Math.min(count,8)}"/>`:''}${p.category==='Metro'?`<circle cx="${p.x}" cy="${p.y}" r="${6+Math.min(count,8)}"/>`:`<rect x="${p.x-6}" y="${p.y-6}" width="12" height="12" rx="2"/>`}<text x="${p.x+16}" y="${p.y+4}">${esc(p.id==='diu'?'DIU':p.id==='diu-library'?'Library':p.id==='hospital'?'Dhaka Medical':p.name.replace(' Metro Station',''))}</text></g>`}).join('');
 return `<svg class="map ${compact?'signal-map':''}" role="group" aria-label="Dhaka place network, schematic, not to scale" viewBox="0 0 360 360"><path class="river" d="M300 0 Q190 80 295 160 T310 360"/><path class="metro-line" d="M110 70V130L130 170V235"/><text x="135" y="145" class="caption">MRT 6 · STOPS OMITTED</text>${nodes}<text class="caption" x="16" y="340">DHAKA / SCHEMATIC, NOT TO SCALE</text></svg>`;
}
function setupNetworkMap(){
 const svg=document.querySelector('#network-map svg');if(!svg)return;
 let box={x:0,y:0,size:360},start=null,moved=false;const pointers=new Map();
 svg.setAttribute('tabindex','0');svg.setAttribute('aria-label','Dhaka network. Drag to pan, pinch or scroll to zoom. Arrow keys pan, plus and minus zoom, Home resets. Place nodes are keyboard selectable.');svg.style.touchAction='none';
 const paint=()=>svg.setAttribute('viewBox',`${box.x} ${box.y} ${box.size} ${box.size}`);
 const zoom=(factor)=>{const size=Math.max(120,Math.min(500,box.size*factor));box.x+=(box.size-size)/2;box.y+=(box.size-size)/2;box.size=size;paint();};
 const reset=()=>{box={x:0,y:0,size:360};paint();};svg.__networkMap={zoom,reset};
 const gesture=()=>{const pts=[...pointers.values()],a=pts[0],b=pts[1];return{x:b?(a.x+b.x)/2:a.x,y:b?(a.y+b.y)/2:a.y,d:b?Math.hypot(a.x-b.x,a.y-b.y):0};};
 svg.addEventListener('pointerdown',e=>{pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});start={...gesture(),box:{...box}};moved=false;});
 svg.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId)||!start)return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});const g=gesture(),rect=svg.getBoundingClientRect();if(Math.hypot(g.x-start.x,g.y-start.y)>4||g.d&&Math.abs(g.d-start.d)>4)moved=true;if(!moved)return;svg.setPointerCapture(e.pointerId);const size=Math.max(120,Math.min(500,start.box.size*(g.d&&start.d?start.d/g.d:1)));box={x:start.box.x-(g.x-start.x)*size/rect.width+(start.box.size-size)/2,y:start.box.y-(g.y-start.y)*size/rect.height+(start.box.size-size)/2,size};paint();});
 const end=e=>{pointers.delete(e.pointerId);start=pointers.size?{...gesture(),box:{...box}}:null;};svg.addEventListener('pointerup',end);svg.addEventListener('pointercancel',end);
 svg.addEventListener('click',e=>{if(moved){e.preventDefault();e.stopImmediatePropagation();moved=false;}},true);
 svg.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY>0?1.12:.89);},{passive:false});
 svg.addEventListener('keydown',e=>{if(e.target!==svg)return;if(['+','=','-','Home','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();if(e.key==='Home')reset();else if(['+','=','-'].includes(e.key))zoom(e.key==='-'?1.15:.85);else{box.x+=e.key==='ArrowLeft'?-20:e.key==='ArrowRight'?20:0;box.y+=e.key==='ArrowUp'?-20:e.key==='ArrowDown'?20:0;paint();}}});
}
let disposeExplorer;
let reportStep=0;
function reportPreview() {
 const f=$('report-form'); if(!f)return;
 const data=Object.fromEntries(new FormData(f));
 const preview=$('report-preview');
 preview.innerHTML=`<span class="eyebrow">PUBLIC CARD PREVIEW</span><div id="preview-image" class="placeholder">${icon('bag',24)}<span>Your photo appears here</span></div>${typeLabel(data.type)}<h3>${esc(data.title||'Your item title')}</h3><p>${esc(data.description||'Only public details appear on this card.')}</p><p class="small muted">${esc(placeName(data.place_id))}</p><p class="privacy-note">${icon('shield',16)} Private proof never appears here.</p>`;
 const file=f.elements.photo.files[0];
 if(file){const u=URL.createObjectURL(file);const im=new Image();im.alt='Selected public photo preview';im.className='report-thumb';im.width=640;im.height=480;im.onload=()=>URL.revokeObjectURL(u);im.src=u;$('preview-image').replaceWith(im);}
 // Save public fields only. Answers and image data never enter browser storage.
 delete data.answer;delete data.photo;data._step=reportStep;
 sessionStorage.setItem('beacon-report-draft',JSON.stringify(data));
}
function setReportStep(next, validate=true) {
 const f=$('report-form');if(!f)return;
 if(validate && next>reportStep){const invalid=[...f.querySelectorAll(`[data-step="${reportStep}"] input,[data-step="${reportStep}"] textarea,[data-step="${reportStep}"] select`)].find(el=>!el.checkValidity());if(invalid){invalid.reportValidity();return;}}
 reportStep=Math.max(0,Math.min(3,next));
 f.querySelectorAll('[data-step]').forEach(el=>el.hidden=Number(el.dataset.step)!==reportStep);
 document.querySelectorAll('[data-report-step]').forEach(el=>{el.classList.toggle('active',Number(el.dataset.reportStep)===reportStep);el.setAttribute('aria-current',Number(el.dataset.reportStep)===reportStep?'step':'false');});
 $('report-prev').hidden=reportStep===0;$('report-next').hidden=reportStep===3;$('report-publish').hidden=reportStep!==3;
 $('report-step-status').textContent=`Step ${reportStep+1} of 4`;
 reportPreview();
}
async function reportForm(screen) {
 let draft={};try{draft=JSON.parse(sessionStorage.getItem('beacon-report-draft')||'{}');}catch{}
 state.place=state.places.some(p=>p.id===state.place)?state.place:state.places.some(p=>p.id===draft.place_id)?draft.place_id:state.places[0].id;
 const zones=(await api(`/places/${path(state.place)}/zones`)).zones;
 screen.innerHTML=heading('MAKE A CONNECTION','Every detail brings it closer.','Four short steps. Public information helps discovery. Private proof helps people verify ownership.')+`<ol class="stepper">${['What','Where & when','Photos','Private details'].map((v,i)=>`<li><button type="button" data-report-step="${i}"><span>${i+1}</span>${v}</button></li>`).join('')}</ol><div class="report-layout"><form id="report-form" class="card" novalidate><p id="report-step-status" class="eyebrow" role="status"></p><fieldset data-step="0"><legend>What are we looking for?</legend><div class="form-grid"><div><label for="report-type">Report type</label><select id="report-type" name="type"><option value="lost">I lost something</option><option value="found">I found something</option></select></div><div><label for="report-category">Category</label><select id="report-category" name="category">${['Bag','Electronics','Wallet','Keys','ID Card','Other'].map(c=>`<option>${c}</option>`).join('')}</select></div><div class="wide"><label for="report-title">Public title</label><input id="report-title" name="title" required minlength="3" maxlength="100" placeholder="e.g. Grey canvas backpack"></div><div class="wide"><label for="report-desc">Public description</label><textarea id="report-desc" name="description" required minlength="5" maxlength="1200" placeholder="Describe details safe to share publicly"></textarea></div>${['color','brand','model','size'].map(k=>`<div><label for="report-${k}">Public ${k} (optional)</label><input id="report-${k}" name="${k}" maxlength="30"></div>`).join('')}</div></fieldset><fieldset data-step="1" hidden><legend>Where and when?</legend><label for="report-place">Place</label><select id="report-place" name="place_id">${state.places.map(p=>`<option value="${p.id}"${p.id===state.place?' selected':''}>${esc(p.name)}</option>`).join('')}</select><label for="report-zone">Area within the place (optional)</label><select id="report-zone" name="zone_id"><option value="">Unspecified area</option>${zones.map(z=>`<option value="${z.id}">${esc(z.name)}</option>`).join('')}</select><p class="small muted">Choose a campus area if known. You can leave the location unspecified; the map never asks for an exact point.</p><label for="report-time">Occurrence date and approximate time (Dhaka)</label><input id="report-time" name="occurred_at" type="datetime-local" required></fieldset><fieldset data-step="2" hidden><legend>A picture helps people recognize it.</legend><label for="report-photo">Public photo (optional, JPEG/PNG/WebP, up to 5 MB)</label><input id="report-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp"><p class="small muted">Metadata is removed. Wallet and ID photos are blurred. Check for private details; automatic OCR redaction is unavailable.</p><p id="photo-feedback" role="status"></p><button type="button" data-action="remove-photo">Remove photo</button></fieldset><fieldset data-step="3" hidden><legend>Private details</legend><p class="privacy-note">${icon('shield',24)} Never shown publicly</p><label for="report-answer">A distinctive identifying detail</label><input id="report-answer" name="answer" type="password" required minlength="3" maxlength="200" autocomplete="off"><p class="small muted">For a found item, choose something only its owner would know. Stored as a hash. Never used to rank matches. This answer is not saved in your draft.</p></fieldset><div class="toolbar"><button type="button" id="report-prev" data-action="report-prev">Back</button><button type="button" id="report-next" data-action="report-next" class="primary">Continue ${icon('arrow',16)}</button><button id="report-publish" class="primary" hidden>Publish report</button></div></form><aside class="report-preview card" id="report-preview"></aside></div>`;
 for(const el of $('report-form').elements)if(el.name&&el.name!=='photo'&&el.name!=='answer'&&typeof draft[el.name]==='string')el.value=draft[el.name];
 if(state.reportType)$('report-type').value=state.reportType;
 if(state.place)$('report-place').value=state.place;
 if(state.reportZoneId && zones.some(z=>z.id===state.reportZoneId))$('report-zone').value=state.reportZoneId;
 state.reportZoneId=null;
 reportStep=Number.isInteger(draft._step)?Math.max(0,Math.min(3,draft._step)):0;setReportStep(reportStep,false);
}
async function reportDetail(screen,id) {
 const r=state.reports.find(r=>r.id===id);if(!r)throw Error('Report not found in this session.');
 const events=state.events.filter(e=>e.entity_type==='report'&&e.entity_id===id);
 screen.innerHTML=`<div class="toolbar">${button('Back to reports','nav','reports')}${button('View place','place',r.place_id)}</div><div class="detail-layout"><div class="detail-gallery"><button class="image-inspect" data-action="inspect-image" aria-label="Zoom item photo">${photo(r,true)}</button><p class="small muted">Select image to inspect · Escape to close</p></div><aside class="detail-facts">${typeLabel(r.type)}<span class="pill">${esc(r.state)}</span><h1>${esc(r.title)}</h1><p>${esc(r.description)}</p><dl>${[['Category',r.category],['Color',r.color||'Unknown'],['Brand',r.brand||'Unknown'],['Model',r.model||'Unknown'],['Place',placeName(r.place_id)],['Area',r.zone_id?.replaceAll('-',' ')||'Unspecified area'],['When',when(r.occurred_at)+' Dhaka']].map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><div class="mini-place">${icon('pin',24)} ${esc(placeName(r.place_id))}</div><div class="toolbar">${r.type==='found'&&r.state==='open'?button('Start an ownership claim','claim',r.id,true):r.type==='lost'&&r.state==='open'?button('Add a sighting','sighting',r.id,true):''}${button('Possible matches','nav','matches')}${r.place_id==='metro-farmgate'?button('Explore venue','explorer',r.place_id):''}</div><p class="privacy-note">${icon('shield',16)} Public details only. People verify ownership.</p></aside></div><section><div class="section-head"><h2>Item event timeline</h2></div>${events.length?`<ol class="event-list">${events.map(e=>`<li><time>${when(e.created_at)}</time><strong>${esc(e.from_state||'created')} → ${esc(e.to_state)}</strong></li>`).join('')}</ol>`:empty('Report published',`Created ${when(r.created_at)}. Detailed events are available to authorized recovery participants.`)}</section>`;
}
function filterReports() {
 const f=$('report-search');if(!f)return;const q=Object.fromEntries(new FormData(f));
 let rows=state.reports.filter(r=>(!q.q||`${r.title} ${r.description}`.toLowerCase().includes(q.q.toLowerCase()))&&(!q.type||r.type===q.type)&&(!q.category||r.category===q.category)&&(!q.color||r.color.toLowerCase().includes(q.color.toLowerCase()))&&(!q.place||r.place_id===q.place)&&(!q.date||r.occurred_at>=Date.parse(q.date)));
 rows.sort((a,b)=>q.sort==='oldest'?a.created_at-b.created_at:b.created_at-a.created_at);
 const grid=$('report-results');const previous=new Map([...grid.children].map(el=>[el.dataset.id,el.getBoundingClientRect()]));
 grid.innerHTML=rows.map(reportCard).join('')||empty('No reports match these filters.','Try another place, date or public description.');
 [...grid.children].slice(0,30).forEach((el,i)=>{el.dataset.id=rows[i]?.id;const old=previous.get(el.dataset.id),now=el.getBoundingClientRect();el.animate(matchMedia('(prefers-reduced-motion: reduce)').matches?[{opacity:.5},{opacity:1}]:[{opacity:.4,transform:`translate(${old?old.x-now.x:0}px,${old?old.y-now.y:8}px)`},{opacity:1,transform:'none'}],{duration:matchMedia('(prefers-reduced-motion: reduce)').matches?120:320});});
 $('report-count').textContent=`${rows.length} ${rows.length===1?'report':'reports'}`;
}
function omniboxSuggestions() {
 const input=$('omni-input'),panel=$('omni-results');if(!input||!panel)return;
 const q=input.value.trim().toLowerCase();const places=state.places.filter(p=>`${p.name} ${p.area}`.toLowerCase().includes(q)).slice(0,4),reports=state.reports.filter(r=>`${r.title} ${r.description}`.toLowerCase().includes(q)).slice(0,4);
 panel.hidden=!q;input.setAttribute('aria-expanded',String(!!q));
 panel.innerHTML=`<p class="eyebrow">Places</p>${places.map(p=>`<button type="button" role="option" aria-selected="false" data-action="place" data-id="${p.id}">${icon('pin',16)} ${esc(p.name)}</button>`).join('')||'<p>No places found</p>'}<p class="eyebrow">Items</p>${reports.map(r=>`<button type="button" role="option" aria-selected="false" data-action="report" data-id="${r.id}">${icon(r.type,16)} ${esc(r.title)}</button>`).join('')||'<p>No matching reports</p>'}`;
}
async function refresh() {
    const [p, r] = await Promise.all([api('/places'), api('/reports')]);
    state.places = p.places;
    state.reports = r.reports;
    if (state.session?.actor) {
        const n = await api('/notifications');
        const count = n.notifications.filter(n => !n.read).length;
        $('unread').textContent = count || '';
    }
    else
        $('unread').textContent = '';
}
async function loadSession() {
    state.session = await api('/session');
    $('mode').textContent = state.session.actor ? `${state.session.actor.name} · ${state.session.actor.role}` : 'Local recovery network';
    $('presenter').hidden = !state.session.demoEnabled;
    $('demo-marker').hidden = false;
    $('demo-marker').textContent = state.session.demoEnabled ? 'DEMO DATA' : 'LOCAL RECOVERY NETWORK';
    $('demo-marker').classList.toggle('demo', state.session.demoEnabled);
    if (state.session.demoEnabled) {
        $('scenario').innerHTML = state.session.scenarios.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
        $('persona').innerHTML = state.session.personas.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
    }
}
async function persona(p) { await api('/demo/session', { scenario: state.scenario, persona: p }); state.persona = p; $('persona').value = p; state.session = await api('/session'); $('mode').textContent = `${state.session.actor.name} · ${state.session.actor.role}`; }
async function script() { const s = await api('/demo/script'); state.cursor = s.cursor; state.steps = s.steps; $('step-position').textContent = `${state.cursor} / ${state.steps.length}`; $('beat').textContent = state.steps[state.cursor - 1]?.label || 'Ready when you are.'; document.querySelector('[data-action=next]').disabled = state.cursor === state.steps.length; document.querySelector('[data-action=back]').disabled = state.cursor === 0; }
function renderTimeline() { $('timeline').innerHTML = state.events.length ? state.events.map(e => `<li><strong>${esc(e.entity_type.replaceAll('_', ' '))} → ${esc(e.to_state.replaceAll('_', ' '))}</strong><time>${esc(new Date(e.created_at).toISOString().slice(11, 19))} · event ${e.seq}</time></li>`).join('') : '<li>Waiting for an application event.</li>'; }
async function timeline() {
    if (!state.session.demoEnabled)
        return;
    const original = state.persona;
    await persona('presenter');
    state.events = (await api('/events')).events;
    await persona(original);
    renderTimeline();
}
async function play(count) { await persona('presenter'); await api('/demo/play', { count }); state.events = (await api('/events')).events; renderTimeline(); await script(); const beat = state.steps[count - 1]; await persona(beat?.persona || 'owner'); await refresh(); await show(beat?.screen || 'home'); }
async function show(view, extra) {
 disposeExplorer?.();disposeExplorer=null;
 state.view=view;document.body.dataset.view=view;
 document.querySelectorAll('[data-nav]').forEach(b=>b.classList.toggle('active',b.dataset.nav===view));
 if(extra!==undefined)state.place=extra;
 const screen=$('screen');screen.dataset.view=view;
 screen.innerHTML='<div class="skeleton" role="status" aria-label="Loading view"><div></div><div></div><div></div><span>Loading your recovery network…</span></div>';
 if(view==='home') {
 screen.innerHTML=`<section class="hero"><div class="hero-copy"><p class="eyebrow">BEACON / DHAKA RECOVERY NETWORK</p><h1>Where did you<br>lose something?</h1><p>Start with a place. Follow a possible lead.<br>Get it back, with people you can trust.</p><form id="search" class="hero-search"><label class="sr-only" for="omni-input">Search places and items</label><div class="omnibox">${icon('search',24)}<input id="omni-input" name="q" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="omni-results" placeholder="A place, a backpack, a small detail…" autocomplete="off"><kbd>/</kbd><div id="omni-results" class="suggestions" role="listbox" aria-label="Places and items" hidden></div></div><button class="sr-only">Search</button></form><div class="toolbar">${button('Report lost','report-lost','',true)}${button('Report found','report-found')}${button('Browse places','nav','places')}</div><p class="small muted">তথ্য খুঁজুন, নিরাপদে ফিরিয়ে দিন।</p></div><div class="hero-map"><div class="section-head"><span class="eyebrow">SIGNALS ACROSS THE CITY</span><span class="pill">${state.reports.filter(r=>r.state==='open').length} open reports</span></div>${signalMap(true)}<p class="small muted">Real reports. Community-listed places.</p></div></section><section><div class="section-head"><div><p class="eyebrow">SOMEWHERE FAMILIAR</p><h2>Recently reported near popular places</h2></div>${button('View all reports','nav','reports')}</div><div class="report-strip">${state.reports.slice(0,6).map(reportCard).join('')||empty('A quiet network. A fresh start.','Report an item or use the demo controls to begin a real recovery journey.')}</div></section><section><div class="section-head"><h2>A lead becomes a recovery.</h2></div><ol class="recovery-steps">${[['01','Report · open','Share public details at a real place.'],['02','Candidate · suggested','Compare evidence from the matching engine.'],['03','Claim · approved','Private proof and a human decision.'],['04','Handover · completed','The return is recorded. Both reports close.']].map(([n,t,c])=>`<li><span class="eyebrow">${n}</span><h3>${t}</h3><p>${c}</p></li>`).join('')}</ol></section><section><div class="section-head"><h2>Community activity</h2></div><div class="place-list">${state.reports.slice(0,3).map(r=>`<div class="activity-row">${typeLabel(r.type)}<strong>${esc(r.title)}</strong><span class="muted">${esc(placeName(r.place_id))}</span><time>${when(r.created_at)}</time>${button('Open report','report',r.id)}</div>`).join('')||empty('No activity yet.','Every update here comes from a real application record.')}</div></section>`;
 }
 if(view==='places')screen.innerHTML=heading('THE NETWORK','A city of possible connections.','Schematic, not to scale. Community listings do not imply a partnership.')+`<form class="toolbar" id="place-search"><input name="q" aria-label="Search places" placeholder="Station, campus or area"><select name="category" aria-label="Place category"><option value="">All places</option>${['Metro','Campus','Mall','Hospital'].map(c=>`<option>${c}</option>`).join('')}</select><select name="itemCategory" aria-label="Item category"><option value="">All items</option>${['Bag','Electronics','Wallet','Keys'].map(c=>`<option>${c}</option>`).join('')}</select><button>Filter</button></form><div class="toolbar">${button('Network view','network-view')}${button('List view','list-view')}<button data-action="map-zoom-in" aria-label="Zoom map in">${icon('zoom',20)}</button>${button('Reset map','map-reset')}</div><div id="network-map" class="map-layout"><div class="map-viewport">${signalMap()}</div><aside id="map-selection" class="card"><p class="eyebrow">A PLACE IS A STARTING POINT</p><h3>Find your way back.</h3><p>Select a node to see its real activity, operating mode and recent reports.</p><p class="small muted">MRT Line 6 excerpt. Intermediate stops omitted. Station order verified with DMTCL.</p></aside></div><div class="section-head"><h2>Choose a place</h2></div><div class="place-list" id="place-results">${state.places.map(placeCard).join('')}</div>`;
 if(view==='place') {
 const p=state.places.find(p=>p.id===state.place);if(!p)throw Error('Place not found.');
 const reports=state.reports.filter(r=>r.place_id===p.id),sightings=(await api('/sightings')).sightings.filter(r=>r.place_id===p.id);
 screen.innerHTML=heading(`${p.category} / ${p.area}`,p.name,p.partnership)+`<div class="toolbar"><span class="pill">${p.mode}</span>${p.has_zones?button('Explore in 3D','explorer',p.id,true):button('Report an item','new-report',p.id,true)}${button('Back to places','nav','places')}</div><div class="place-layout"><section><div class="tabs" role="tablist" aria-label="Place feeds">${['lost','found','sighting','matches'].map((t,i)=>`<button role="tab" aria-selected="${i===0}" data-place-tab="${t}">${t==='sighting'?'Sightings':t==='matches'?'Matches':t==='lost'?'Lost':'Found'}</button>`).join('')}</div><div id="place-feed" class="mosaic">${reports.filter(r=>r.type==='lost').map(reportCard).join('')||empty('No lost reports here.','Check found items or report a loss at this place.')}</div></section><aside class="card place-info"><p class="eyebrow">PLACE INFORMATION</p><h3>${esc(p.mode)} recovery</h3><p>${esc(p.policy)}</p><p class="small muted">Policy source: CampusFind community guidance. This is not an official venue policy.</p><div class="stats"><span><strong>${p.counts.lost}</strong>Lost</span><span><strong>${p.counts.found}</strong>Found</span><span><strong>${p.counts.sightings}</strong>Sightings</span></div>${button('Follow place','follow',p.id)}${button('Report an item','new-report',p.id)}</aside></div>`;
 state.placeSightings=sightings;
 }
 if(view==='reports') {
 screen.innerHTML=heading('LOST & FOUND','The details make a difference.','A public lead, a familiar place, a way home.')+`<div class="section-head"><span id="report-count" class="data"></span><button class="mobile-filter-toggle" data-action="filters">Filters & sort</button>${button('Report an item','new-report','',true)}</div><div class="feed-layout"><form id="report-search" class="filter-rail"><label for="feed-query">Search public details</label><input id="feed-query" name="q" placeholder="Backpack, keys, wallet…"><label for="feed-type">Report type</label><select id="feed-type" name="type"><option value="">Lost & found</option><option value="lost">Lost</option><option value="found">Found</option></select><label for="feed-category">Category</label><select id="feed-category" name="category"><option value="">All categories</option>${['Bag','Electronics','Wallet','Keys','Other'].map(c=>`<option>${c}</option>`).join('')}</select><label for="feed-color">Color</label><input id="feed-color" name="color" placeholder="Any color"><label for="feed-place">Place</label><select id="feed-place" name="place"><option value="">All places</option>${state.places.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select><label for="feed-date">Since date</label><input id="feed-date" name="date" type="date"><label for="feed-sort">Sort</label><select id="feed-sort" name="sort"><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select><button>Apply filters</button></form><div class="mosaic" id="report-results"></div></div>`;filterReports();
 }
 if(view==='report-detail')await reportDetail(screen,state.place);
 if(view==='report-form')await reportForm(screen);
 if(view==='matches')await matchesView(screen);
 if(view==='claim-form') {
 const found=state.reports.find(r=>r.id===state.place),lost=state.reports.filter(r=>r.type==='lost'&&r.actor===state.session.actor?.id&&r.state==='open');if(!found)throw Error('Found report not available.');
 screen.innerHTML=heading('OWNERSHIP CLAIM','Tell us which report is yours.','Each claimant has a separate record. A possible match does not approve ownership.')+`<form id="claim-form" class="card" data-found="${esc(found.id)}"><h3>${esc(found.title)}</h3><label for="claim-lost">Your open lost report</label><select id="claim-lost" name="lost_id" required>${lost.map(r=>`<option value="${r.id}">${esc(r.title)}</option>`).join('')}</select><p class="small muted">Private verification follows filing. Three attempts maximum, with increasing cooldowns.</p><button class="primary"${lost.length?'':' disabled'}>File claim</button>${!lost.length?button('Create your lost report','new-report'):''}</form>`;
 }
 if(view==='sighting-form')screen.innerHTML=heading('COMMUNITY LEAD','Seen something similar?','A sighting is a lead. It never marks an item found or returned.')+`<form id="sighting-form" class="card" data-report="${esc(state.place)}"><label for="sighting-place">Place</label><select id="sighting-place" name="place_id">${state.places.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select><label for="sighting-zone">Area (optional)</label><select id="sighting-zone" name="zone_id"><option value="">Unspecified area</option></select><label for="sighting-text">Public sighting description</label><textarea id="sighting-text" name="text" required maxlength="1000"></textarea><button class="primary">Submit sighting</button></form>`;
 if(view==='sighting-form'){
 const report=state.reports.find(r=>r.id===state.place);if(report)$('sighting-place').value=report.place_id;
 const zones=(await api(`/places/${path($('sighting-place').value)}/zones`)).zones;$('sighting-zone').innerHTML='<option value="">Unspecified area</option>'+zones.map(z=>`<option value="${z.id}">${esc(z.name)}</option>`).join('');
 }
 if(view==='activity')await activity(screen);
 if(view==='inbox')await inboxView(screen);
 if(view==='explorer') {
 screen.innerHTML='<div id="venue-root"></div>';
 const {mountExplorer}=await import('/explorer.js');
 disposeExplorer=await mountExplorer($('venue-root'),{placeId:state.place,venues:state.places.filter(p=>p.has_zones).map(p=>({id:p.id,name:p.name,scene:p.scene})),api,onReport:(id,source)=>source==='beacon'?location.assign(`/?report=${encodeURIComponent(id)}`):task(()=>show('report-detail',id)),onPlace:id=>task(()=>show('place',id)),onVenue:id=>task(()=>show('explorer',id)),onNewReport:(placeId,zoneId)=>task(()=>{state.reportZoneId=zoneId;return show('report-form',placeId);}),onMatch:(id,source)=>source==='beacon'?location.assign(`/?match=${encodeURIComponent(id)}`):task(async()=>{const rows=(await api('/matches')).matches.filter(m=>!['dismissed','rejected'].includes(m.state));const index=rows.findIndex(m=>m.id===id);if(index<0){toast('This candidate is no longer available.');return;}state.matchIndex=index;await show('matches');})});
 }
 if(view==='architecture') {
 const a=await api('/architecture');screen.innerHTML=heading('UNDER THE HOOD','Real software. Visible boundaries.','Select a component to inspect its implementation and data flow.')+`<div class="architecture-flow">${a.components.map(c=>`<details class="card"><summary><span class="pill">${esc(c.status)}</span><h3>${esc(c.name)}</h3></summary><p>${esc(c.tech)}</p><p>${esc(c.flow)}</p><p class="small data">${c.files.map(esc).join('<br>')}</p></details>`).join('')}<details class="card"><summary><span class="pill">Implemented</span><h3>Local venue explorer</h3></summary><p>Lazy Three.js, real zone activity, accessible SVG and list fallback.</p><p class="data">public/explorer.js · src/network/zones.ts</p></details></div>`;
 }
 if(view==='simulation'){
 const a=state.session.actor?await api('/activity'):{reports:[],claims:[]};
 screen.innerHTML=heading('LIVE RECOVERY SIMULATION','Follow the signal home.','Simulated actors. Real reports, matching, decisions and persisted events.')+`<div class="simulation-layout"><aside class="simulation-script"><p class="eyebrow">SCENARIO SCRIPT</p><ol class="simulation-steps">${state.steps.map((s,i)=>`<li class="${i===state.cursor-1?'active':''}"><button data-action="simulation-beat" data-id="${i+1}" aria-current="${i===state.cursor-1?'step':'false'}">${i+1}. ${esc(s.label)}</button></li>`).join('')}</ol><div class="toolbar">${button('Back','back')}${button('Next','next','',true)}${button('Replay','replay')}${button('Reset','reset')}</div></aside><section class="simulation-live"><span class="pill demo">DEMO DATA</span><p class="eyebrow">LIVE APPLICATION / ${esc(state.session.actor?.name)}</p><h2>${esc(state.steps[state.cursor-1]?.label||'Ready when you are.')}</h2><p>${state.cursor} of ${state.steps.length} real API steps</p><div class="report-strip">${state.reports.slice(0,2).map(reportCard).join('')||empty('No reports yet.','Use Next to publish the first real report.')}</div>${a.claims.map(c=>`<p class="notice">Claim / ${esc(c.state)}</p>`).join('')}<div class="toolbar">${button('Open active recovery desk','nav','activity')}${button('Inspect match evidence','nav','matches')}</div></section><aside class="simulation-events"><p class="eyebrow">REAL EVENT STREAM</p><ol class="timeline" tabindex="0" aria-label="Simulation event history">${state.events.slice().reverse().map(e=>`<li><strong>${esc(e.entity_type)} → ${esc(e.to_state)}</strong><time>${when(e.created_at)} · event ${e.seq}</time></li>`).join('')||'<li>Waiting for an application event.</li>'}</ol></aside></div>`;
 }
 if(view==='places')setupNetworkMap();
 location.hash=view;screen.animate(matchMedia('(prefers-reduced-motion: reduce)').matches?[{opacity:.5},{opacity:1}]:[{opacity:.5,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:matchMedia('(prefers-reduced-motion: reduce)').matches?120:200});
}
async function matchesView(screen) {
 const matches=(await api('/matches')).matches.filter(m=>!['dismissed','rejected'].includes(m.state));
 state.matches=matches;state.matchIndex=Math.min(state.matchIndex||0,Math.max(0,matches.length-1));
 screen.innerHTML=heading('AI MATCH INTELLIGENCE','A possible match. A human decision.','This is a suggestion. People verify ownership.')+`<div class="toolbar"><span class="pill">Deterministic lexical fallback</span><span class="pill">Semantic image model unavailable</span>${button('Compute possible matches','compute','',true)}</div><div class="match-layout"><nav class="candidate-rail" aria-label="Ranked possible matches">${matches.map((m,i)=>{const r=state.reports.find(r=>r.id===m.found_id);return `<button data-action="candidate" data-id="${i}" aria-pressed="${i===state.matchIndex}"><span class="data">${i+1}</span>${r?photo(r):''}<span>${esc(r?.title||'Found report')}</span><strong class="score">${m.evidence.score}<small>/100</small></strong></button>`}).join('')}</nav><div id="match-detail"></div></div>`;
 renderCandidate();
}
function renderCandidate(){
 const m=state.matches[state.matchIndex],target=$('match-detail');if(!m){target.innerHTML=empty('No candidates yet.','Publish lost and found reports, then compute possible matches with the real engine.');return;}
 const l=state.reports.find(r=>r.id===m.lost_id),f=state.reports.find(r=>r.id===m.found_id),e=m.evidence;if(!l||!f)return;
 target.innerHTML=`<article class="match-panel"><div class="section-head"><div><span class="eyebrow">POSSIBLE MATCH / ${esc(m.state)}</span><h2>${esc(l.category)} recovery lead</h2></div><span class="score">${e.score}<small>/100</small></span></div>${state.session.demoEnabled?'<p class="small muted">Demo reports reuse a bundled photo. Appearance alone never proves ownership.</p>':''}<div class="toolbar">${button('Zoom both images','compare-zoom')}${button('Reset inspection','compare-reset')}<span class="small muted">Drag either image to pan both · arrow keys also pan</span></div><div class="compare-stage"><div class="compare-image" tabindex="0" role="group" aria-label="Lost item inspection">${typeLabel('lost')}<div class="compare-crop">${photo(l,true)}</div><h3>${esc(l.title)}</h3><p>${esc(placeName(l.place_id))} · ${when(l.occurred_at)}</p></div><div class="signal-spine" aria-label="Stored evidence signals">${e.signals.map(s=>`<div class="signal-row" tabindex="0"><strong>${esc(s.key)}</strong><span class="pill">${s.flag?'Unknown':s.normalized>=.7?'Matched':'Mismatched'}</span><progress value="${s.normalized}" max="1" aria-label="${esc(s.key)} normalized signal"></progress><dl><div><dt>Raw / normalized</dt><dd>${s.raw.toFixed(3)} / ${s.normalized.toFixed(3)}</dd></div><div><dt>Weight / contribution</dt><dd>${s.weight} / ${s.contribution.toFixed(1)} pt</dd></div></dl>${s.flag?`<p class="small muted">${esc(s.flag)}</p>`:''}</div>`).join('')}</div><div class="compare-image" tabindex="0" role="group" aria-label="Found item inspection">${typeLabel('found')}<div class="compare-crop">${photo(f,true)}</div><h3>${esc(f.title)}</h3><p>${esc(placeName(f.place_id))} · ${when(f.occurred_at)}</p></div></div><div class="attribute"><strong>Attribute</strong><strong>Lost</strong><strong>Found</strong><strong>Result</strong></div>${e.attributes.map(a=>`<div class="attribute"><span>${esc(a.key)}</span><span>${esc(a.lost||'Unknown')}</span><span>${esc(a.found||'Unknown')}</span><span class="comparison-${a.status}">${icon(a.status==='matched'?'check':a.status==='mismatched'?'close':'search',16)} ${esc(a.status)}</span></div>`).join('')}<div class="ranking-notes"><h3>Why this ranking</h3><p>${e.reasons.map(esc).join(' · ')}</p><h3>Why not higher</h3><p>${esc(e.whyNotHigher)}. ${esc(e.image)}.</p><p class="privacy-note">This is a suggestion. People verify ownership.</p></div><div class="toolbar">${button('Start a claim','claim',f.id,true)}${button('Dismiss lead','dismiss',m.id)}</div></article>`;
 document.querySelectorAll('.candidate-rail button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===state.matchIndex)));
 state.compare={scale:1,x:0,y:0};
}
async function inboxView(screen){
 if(!state.session.actor){screen.innerHTML=empty('Sign in to open your inbox.','Use a demo persona or sign in through the campus app.');return;}
 const n=await api('/notifications');state.notifications=n.notifications;let day='';
 screen.innerHTML=heading('YOUR INBOX','A little closer to getting it back.','Your alerts, protected messages and recovery updates.')+`<span class="pill">${esc(n.emailStatus)}</span><div class="inbox-list">${n.notifications.map(n=>{const d=new Date(n.created_at).toLocaleDateString('en-GB',{timeZone:'Asia/Dhaka'}),head=d!==day?`<h3 class="eyebrow">${d}</h3>`:'';day=d;return `${head}<article class="notice ${n.read?'':'unread'}">${icon(n.type==='message'?'message':'bell',24)}<div><strong>${n.read?'':'● '}${esc(n.type.replaceAll('_',' '))}</strong><time class="small muted">${when(n.created_at)}</time><p class="small muted">Open this update for current details.</p></div>${button(n.read?'Read':'Mark as read','read',n.id)}${button('Open update','notification-open',n.id)}</article>`}).join('')||empty('You are all caught up.','Real match, claim, sighting and handover updates appear here.')}</div><details class="notice"><summary>Optional alerts & email preview</summary>${['match','sighting','message'].map(type=>`<label><input type="checkbox" data-pref="${type}" ${n.preferences.find(p=>p.type===type)?.enabled===0?'':'checked'}> ${type} alerts</label>`).join('')}<p>Simulation: email preview</p><p>A recovery update is available. Sign in to CampusFind to review it.</p><p class="small muted">No email is sent. Private proof and tokens are never included.</p></details>`;
 screen.insertAdjacentHTML('beforeend',protectedThreads(await api('/activity')));
}
function protectedThreads(a){
 const claim=a.claims.find(c=>c.id===state.threadId)||a.claims[0];state.threadId=claim?.id;
 return `<section aria-label="Protected messages"><div class="section-head"><h2>Protected messages</h2></div><div class="thread-layout"><nav class="thread-list" aria-label="Claim conversations">${a.claims.map(c=>`<button data-action="thread" data-id="${esc(c.id)}" aria-pressed="${c.id===claim?.id}">${icon('message',16)} ${esc(state.reports.find(r=>r.id===c.found_id)?.title||'Ownership claim')}<span class="small muted"> · ${esc(c.state.replaceAll('_',' '))}</span></button>`).join('')||'<p class="muted">No claim conversations yet.</p>'}</nav><div class="thread-conversation">${claim?`<p class="privacy-note">${icon('shield',16)} Visible only to authorized recovery participants.</p><div class="messages" role="log" aria-label="Conversation">${a.messages.filter(m=>m.claim_id===claim.id).map(m=>`<div class="message ${m.actor===state.session.actor.id?'mine':''}"><p>${esc(m.text)}</p><time class="small muted">${when(m.created_at)}</time></div>`).join('')||'<p class="muted">No messages yet. Arrange a safe public handover here.</p>'}</div><form data-form="message" data-id="${esc(claim.id)}"><label for="thread-message">Protected coordination message</label><input id="thread-message" name="text" required maxlength="1000" placeholder="Arrange a safe public meeting"><button class="primary">Send message</button></form>`:empty('A conversation starts with a claim.','Messages stay separate from public reports and private identifying proof.')}</div></div></section>`;
}
function canReviewFound(id) {
    const r = state.reports.find(r => r.id === id), a = state.session.actor;
    if (!r || !a)
        return false;
    return ['diu', 'diu-library'].includes(r.place_id) ? ['org_staff', 'org_admin'].includes(a.role) && a.org === 'diu' : r.actor === a.id;
}
async function activity(screen) {
    if (!state.session.actor) {
        screen.innerHTML = empty('Your recovery desk.', 'Sign in through the campus app or select a demo persona.');
        return;
    }
    const a = await api('/activity');
    state.desk=a;
    screen.innerHTML = heading('RECOVERY OPERATIONS', 'Every decision has a record.', `${state.session.actor.name} · ${state.session.actor.role}. Organization actions are restricted to your organization.`) + `<div class="section-head"><h2>Reports in your care</h2></div><div class="cards">${a.reports.map(r => `<article class="card"><span class="pill">${r.type} / ${r.state}</span><h3>${esc(r.title)}</h3><p>${esc(placeName(r.place_id))}</p>${r.type === 'found' && r.state === 'open' && ['diu', 'diu-library'].includes(r.place_id) && ['org_staff', 'org_admin'].includes(state.session.actor.role) && state.session.actor.org === 'diu' && !a.custody.find(c => c.report_id === r.id) ? button('Register desk custody', 'custody', r.id) : ''}${r.state === 'open' ? button('Withdraw report', 'withdraw-report', r.id) : ''}</article>`).join('') || empty('No reports in your care.', 'Create a report or select a different authorized persona.')}</div><div class="section-head"><h2>Ownership claims</h2></div>${a.claims.map(cl => { const h = a.handovers.find(h => h.claim_id === cl.id && ['approved', 'token_issued', 'completed'].includes(h.state)) || a.handovers.find(h => h.claim_id === cl.id); const mine = cl.actor === state.session.actor.id, review = canReviewFound(cl.found_id); return `<article class="card"><span class="pill">Claim / ${esc(cl.state)}</span><h3>${esc(state.reports.find(r => r.id === cl.found_id)?.title || 'Found item')}</h3><p class="small muted">${cl.attempts} of 3 verification attempts used. ${esc(cl.decision)}</p>${mine && ['verification_pending', 'verification_failed'].includes(cl.state) ? `<form data-form="verify" data-id="${esc(cl.id)}"><label for="answer-${esc(cl.id)}">Private identifying detail</label><input id="answer-${esc(cl.id)}" name="answer" type="password" required autocomplete="off" maxlength="200"><button>Verify privately</button></form>` : ''}${review && ['verification_passed', 'under_review'].includes(cl.state) ? `<form data-form="review" data-id="${esc(cl.id)}"><label for="reason-${esc(cl.id)}">Human decision reason</label><input id="reason-${esc(cl.id)}" name="reason" required maxlength="400"><div class="toolbar"><button name="decision" value="approved" class="primary">Approve claim</button><button name="decision" value="rejected">Reject claim</button></div></form>` : ''}${mine && ['submitted', 'verification_pending', 'verification_failed', 'verification_passed', 'under_review', 'approved'].includes(cl.state) ? button('Open dispute', 'dispute', cl.id) : ''}${review && cl.state === 'approved' && (!h || ['expired', 'cancelled'].includes(h.state)) ? button('Authorize handover', 'handover', cl.id, true) : ''}${h ? `<div class="notice"><strong>Handover / ${esc(h.state)}</strong>${review && h.state === 'approved' ? button('Record authorized handover', 'complete', h.id, true) : ''}${mine && h.state === 'approved' ? button('Generate one-time token', 'token', h.id) : ''}${review && h.state === 'token_issued' ? `<form data-form="complete-token" data-id="${esc(h.id)}"><label for="token-${esc(h.id)}">Claimant’s one-time token</label><input id="token-${esc(h.id)}" name="token" required maxlength="100" autocomplete="off"><button>Validate & complete</button></form>` : ''}</div>` : ''}<div class="messages">${a.messages.filter(m => m.claim_id === cl.id).map(m => `<div class="message">${esc(m.text)}</div>`).join('')}</div><form data-form="message" data-id="${esc(cl.id)}"><label for="message-${esc(cl.id)}">Protected coordination message</label><input id="message-${esc(cl.id)}" name="text" required maxlength="1000" placeholder="Arrange a safe public meeting"><button>Send message</button></form></article>`; }).join('') || empty('No claims to review.', 'Find a possible match and link it to your own lost report.')}<div class="section-head"><h2>Custody & disputes</h2></div>${a.custody.map(c => `<article class="notice"><strong>Custody / ${esc(c.state)}</strong>${c.state === 'received' && ['org_staff', 'org_admin'].includes(state.session.actor.role) && state.session.actor.org === c.org ? button('Mark stored', 'store', c.id) : ''}</article>`).join('')}${a.disputes.map(d => `<article class="notice"><strong>Dispute / ${esc(d.state)}</strong><p>${esc(d.decision)}</p>${canReviewFound(a.claims.find(cl => cl.id === d.claim_id)?.found_id) && d.state === 'open' ? button('Review evidence', 'dispute-review', d.id) : canReviewFound(a.claims.find(cl => cl.id === d.claim_id)?.found_id) && d.state === 'evidence_review' ? `<form data-form="decide" data-id="${esc(d.id)}"><label for="dispute-${esc(d.id)}">Authorized decision reason</label><input id="dispute-${esc(d.id)}" name="reason" required maxlength="400"><button>Record decision</button></form>` : canReviewFound(a.claims.find(cl => cl.id === d.claim_id)?.found_id) && d.state === 'decided' ? button('Close dispute', 'dispute-close', d.id) : ''}</article>`).join('')}`;
    const nodes=[...screen.children];
    const layout=document.createElement('div');layout.className='desk-layout';
    const queue=document.createElement('aside');queue.className='desk-queue';
    queue.innerHTML=`<p class="eyebrow">AUTHORIZED QUEUE</p><h3>Reports <span class="data">${a.reports.length}</span></h3>${a.reports.map(r=>`<button class="queue-row" data-action="desk-select" data-id="${r.id}" aria-pressed="false"><span>${esc(r.title)}</span><span class="pill">${esc(r.state)}</span></button>`).join('')}<h3>Claims <span class="data">${a.claims.length}</span></h3>${a.claims.map(c=>`<button class="queue-row" data-action="desk-select" data-id="${c.id}" aria-pressed="false"><span>${esc(state.reports.find(r=>r.id===c.found_id)?.title||'Claim')}</span><span class="pill">${esc(c.state.replaceAll("_"," "))}</span></button>`).join('')}`;
    const detail=document.createElement('section');detail.className='desk-detail';detail.innerHTML='<h3 id="desk-selected">Reports & claims</h3>';
    const actions=document.createElement('aside');actions.className='desk-actions';actions.innerHTML='<p class="eyebrow">CUSTODY & AUDIT</p>';
    let custody=false,reportIndex=0,claimIndex=0;
    for(const node of nodes.slice(3)){
        if(node.textContent==='Custody & disputes'){custody=true;continue;}
        if(custody){actions.append(node);continue;}
        if(node.classList.contains('cards')){for(const article of [...node.children]){article.dataset.deskId=a.reports[reportIndex++]?.id||'';detail.append(article);}continue;}
        if(node.matches('article.card')&&a.claims[claimIndex]){node.dataset.deskId=a.claims[claimIndex++].id;}
        detail.append(node);
    }
    if(!a.custody.length&&!a.disputes.length)actions.innerHTML+=empty('No custody or disputes.','Authorized actions and recorded decisions appear here.');
    layout.append(queue,detail,actions);screen.replaceChildren(...nodes.slice(0,3),layout);

}
async function action(name, id) {
    if(name==='thread'){state.threadId=id;return show('inbox');}
    if(name==='filters'){
        const f=$('report-search'),parent=f.parentNode,d=document.createElement('dialog');d.id='mobile-filters';
        d.innerHTML='<form method="dialog"><button>Close filters</button></form>';d.append(f);document.body.append(d);
        d.addEventListener('close',()=>{parent.prepend(f);d.remove();});d.showModal();return;
    }
    if(name==='desk-select'){
        document.querySelectorAll('.desk-detail [data-desk-id]').forEach(el=>el.hidden=el.dataset.deskId!==id);
        document.querySelectorAll('.queue-row').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.id===id)));
        $('desk-selected').textContent=state.reports.find(r=>r.id===id)?.title || 'Claim review';return;
    }
    if(name==='simulation-beat'){await play(Number(id));return show('simulation');}
    if(name==='report')return show('report-detail',id);
    if(name==='explorer')return show('explorer',id);
    if(name==='report-lost'||name==='report-found'){state.reportType=name==='report-lost'?'lost':'found';state.place=null;return show('report-form');}
    if(name==='report-next'){setReportStep(reportStep+1);return;}
    if(name==='report-prev'){setReportStep(reportStep-1,false);return;}
    if(name==='remove-photo'){$('report-photo').value='';$('photo-feedback').textContent='Photo removed.';reportPreview();return;}
    if(name==='candidate'){state.matchIndex=Number(id);renderCandidate();return;}
    if(name==='compare-zoom'||name==='compare-reset'){state.compare=name==='compare-reset'?{scale:1,x:0,y:0}:{...state.compare,scale:state.compare.scale===1?2:1};syncInspection();return;}
    if(name==='inspect-image'){const r=state.reports.find(r=>r.id===state.place);if(!r?.photo_url)return;const d=document.createElement('dialog');d.className='image-dialog';d.innerHTML=`<form method="dialog"><button aria-label="Close image inspection">${icon('close',24)}</button></form>${photo(r,true)}`;document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();return;}
    if(name==='notification-open'){
        const n=state.notifications.find(n=>n.id===id);if(!n)return;
        if(n.type==='match'){const rows=(await api('/matches')).matches.filter(m=>!['dismissed','rejected'].includes(m.state));const index=rows.findIndex(m=>m.id===n.entity);if(index<0){toast('This match has been dismissed or is no longer available.');return;}state.matchIndex=index;return show('matches');}
        if(n.type==='sighting'){const sighting=(await api('/sightings')).sightings.find(s=>s.id===n.entity);if(sighting)return show('report-detail',sighting.report_id);}
        await show('activity');const desk=state.desk;
        const claimId=n.type==='message'?desk.messages.find(m=>m.id===n.entity)?.claim_id:n.type.startsWith('handover')?desk.handovers.find(h=>h.id===n.entity)?.claim_id:n.entity;
        if(desk.claims.some(c=>c.id===claimId))await action('desk-select',claimId);return;
    }
    if(name==='list-view'||name==='network-view'){$('network-map').hidden=name==='list-view';return;}
    if(name==='map-zoom-in'||name==='map-reset'){const map=document.querySelector('#network-map svg').__networkMap;name==='map-reset'?map.reset():map.zoom(.8);return;}
    if(name==='map-place'){
      if(state.view==='home')return show('place',id);
      const p=state.places.find(p=>p.id===id);$('map-selection').innerHTML=`<span class="pill">${p.mode}</span><h3>${esc(p.name)}</h3><p>${esc(p.partnership)}</p><p class="data">${p.counts.lost} lost · ${p.counts.found} found · ${p.counts.sightings} sightings</p>${state.reports.filter(r=>r.place_id===id).slice(0,3).map(r=>`<p>${esc(r.title)}</p>`).join('')||'<p class="small muted">No reports yet.</p>'}${button('Open place','place',id,true)}${p.has_zones?button('Explore in 3D','explorer',id):''}`;return;
    }

    if (name === 'nav')
        return show(id);
    if (name === 'place')
        return show('place', id);
    if (name === 'new-report')
        return show('report-form', id || state.place);
    if (name === 'claim') {
        if (!state.session.actor)
            throw Error('Sign in before filing an ownership claim.');
        return show('claim-form', id);
    }
    if (name === 'sighting')
        return show('sighting-form', id);
    if (['next', 'back', 'replay'].includes(name)){
        const simulation=state.view==='simulation';await play(name === 'next' ? Math.min(state.steps.length, state.cursor + 1) : name === 'back' ? Math.max(0, state.cursor - 1) : state.cursor);
        if(simulation)await show('simulation');return;
    }
    if (name === 'reset' || name === 'reset-all') {
        await persona('presenter');
        await api('/demo/reset', name === 'reset-all' ? { all: true } : { scenario: state.scenario });
        state.cursor = 0;
        state.events = [];
        renderTimeline();
        await persona('owner');
        await script();
        await refresh();
        return show('home');
    }
    if (name === 'timeline')
        return timeline();
    const commands = { compute: ['/matches/compute', {}], follow: [`/places/${path(id)}/follow`, {}], dismiss: [`/matches/${path(id)}/state`, { state: 'dismissed' }], read: [`/notifications/${path(id)}/read`, {}], custody: ['/custody', { report_id: id }], store: [`/custody/${path(id)}/state`, { state: 'stored' }], dispute: [`/claims/${path(id)}/dispute`, {}], handover: ['/handovers', { claim_id: id }], complete: [`/handovers/${path(id)}/complete`, { authorized: true }], 'dispute-review': [`/disputes/${path(id)}/state`, { state: 'evidence_review' }], 'dispute-close': [`/disputes/${path(id)}/state`, { state: 'closed' }], 'withdraw-report': [`/reports/${path(id)}/state`, { state: 'withdrawn' }], 'flag-sighting': [`/sightings/${path(id)}/state`, { state: 'flagged' }] };
    if (name === 'token') {
        const data = await api(`/handovers/${path(id)}/token`, {});
        const node = document.createElement('div');
        node.className = 'notice';
        node.textContent = `One-time token (shown once): ${data.token}. Expires in five minutes. Share only during the human handover.`;
        $('screen').prepend(node);
        await timeline();
        return;
    }
    if (commands[name]) {
        await api(...commands[name]);
        await refresh();
        await show(state.view);
        await timeline();
        toast(name === 'follow' ? 'Place followed. Sighting updates will appear in your inbox.' : 'Update recorded.');
    }
}
async function task(fn) {
    if (state.busy)
        return;
    state.busy = true;
    document.body.setAttribute('aria-busy', 'true');
    try {
        await fn();
    }
    catch (e) {
        toast(e.message);
        if($('screen').querySelector('.skeleton'))$('screen').innerHTML=empty('This view could not load.',e.message)+button('Try again','nav',state.view);
    }
    finally {
        state.busy = false;
        document.body.removeAttribute('aria-busy');
    }
}
document.addEventListener('click', e => {
    const nav = e.target.closest('[data-nav]'), b = e.target.closest('[data-action]');
    if (nav)
        task(() => show(nav.dataset.nav));
    if (b)
        task(() => action(b.dataset.action, b.dataset.id));
});
document.addEventListener('keydown', e => {
    if(e.target.matches('.queue-row')&&['ArrowUp','ArrowDown','Home','End'].includes(e.key)){
        e.preventDefault();const rows=[...document.querySelectorAll('.queue-row')],i=rows.indexOf(e.target),next=e.key==='Home'?0:e.key==='End'?rows.length-1:Math.max(0,Math.min(rows.length-1,i+(e.key==='ArrowDown'?1:-1)));rows[next]?.focus();rows[next]?.click();return;
    }
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName))
        return;
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('svg [role=button]')) {
        e.preventDefault();
        task(() => action(e.target.dataset.action, e.target.dataset.id));
    }
    if (state.session?.demoEnabled && (e.altKey && ['ArrowLeft', 'ArrowRight'].includes(e.key) || e.key === 'r')) {
        e.preventDefault();
        task(() => action(e.key === 'r' ? 'replay' : e.key === 'ArrowRight' ? 'next' : 'back'));
    }
});
document.addEventListener('change', e => {
    if (e.target.dataset.pref)
        task(() => api('/preferences', { type: e.target.dataset.pref, enabled: e.target.checked }));
});
function syncInspection(){
 document.querySelectorAll('.compare-image img').forEach(img=>{img.style.transform=`translate(${state.compare.x}px,${state.compare.y}px) scale(${state.compare.scale})`;});
}
let inspectionDrag;
document.addEventListener('pointerdown',e=>{
 const stage=e.target.closest('.compare-image');if(!stage)return;
 inspectionDrag={x:e.clientX,y:e.clientY,initialX:state.compare.x,initialY:state.compare.y};stage.setPointerCapture(e.pointerId);
});
document.addEventListener('pointermove',e=>{
 if(!inspectionDrag)return;state.compare.x=Math.max(-100,Math.min(100,inspectionDrag.initialX+e.clientX-inspectionDrag.x));state.compare.y=Math.max(-100,Math.min(100,inspectionDrag.initialY+e.clientY-inspectionDrag.y));syncInspection();
});
document.addEventListener('pointerup',()=>inspectionDrag=null);
document.addEventListener('pointercancel',()=>inspectionDrag=null);
document.addEventListener('keydown',e=>{
 if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)){
 e.preventDefault();if($('omni-input'))$('omni-input').focus();else task(async()=>{await show('home');$('omni-input').focus();});
 }
 if(e.target.id==='omni-input'){
 const options=[...$('omni-results').querySelectorAll('button')];let i=options.findIndex(b=>b.getAttribute('aria-selected')==='true');
 if(['ArrowDown','ArrowUp'].includes(e.key)&&options.length){e.preventDefault();i=(i+(e.key==='ArrowDown'?1:-1)+options.length)%options.length;options.forEach((b,j)=>b.setAttribute('aria-selected',String(j===i)));options[i].id=`omni-option-${i}`;e.target.setAttribute('aria-activedescendant',options[i].id);}
 if(e.key==='Enter'&&i>=0){e.preventDefault();options[i].click();}
 if(e.key==='Escape'){$('omni-results').hidden=true;e.target.setAttribute('aria-expanded','false');}
 }
 if(e.target.closest('.compare-image')&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();state.compare.x+=e.key==='ArrowLeft'?-8:e.key==='ArrowRight'?8:0;state.compare.y+=e.key==='ArrowUp'?-8:e.key==='ArrowDown'?8:0;syncInspection();}
});
document.addEventListener('input',e=>{
 if(e.target.id==='omni-input')omniboxSuggestions();
 if(e.target.closest('#report-form'))reportPreview();
 if(e.target.closest('#report-search'))filterReports();
});
document.addEventListener('change',e=>{
 if(['report-place','sighting-place'].includes(e.target.id))task(async()=>{
 const select=$(e.target.id==='report-place'?'report-zone':'sighting-zone');e.target.disabled=true;select.disabled=true;
 try{const zones=(await api(`/places/${path(e.target.value)}/zones`)).zones,value=select.value;select.innerHTML='<option value="">Unspecified area</option>'+zones.map(z=>`<option value="${z.id}">${esc(z.name)}</option>`).join('');if(zones.some(z=>z.id===value))select.value=value;}finally{select.disabled=false;e.target.disabled=false;}
 if(e.target.id==='report-place')reportPreview();
 });
 if(e.target.id==='report-photo'){
 const file=e.target.files[0];if(file?.size>5*1024*1024){e.target.value='';$('photo-feedback').textContent='Choose a photo smaller than 5 MB.';}else $('photo-feedback').textContent=file?'Preview ready. Check that the item is clear and private details are hidden.':'';reportPreview();
 }
});
document.addEventListener('click',e=>{
 const step=e.target.closest('[data-report-step]');if(step)setReportStep(Number(step.dataset.reportStep));
 const tab=e.target.closest('[data-place-tab]');if(tab)task(async()=>{
 document.querySelectorAll('[data-place-tab]').forEach(b=>b.setAttribute('aria-selected',String(b===tab)));
 const type=tab.dataset.placeTab;
 if(type==='matches'){$('place-feed').innerHTML=(await api('/matches')).matches.filter(m=>[m.lost_id,m.found_id].some(id=>state.reports.find(r=>r.id===id)?.place_id===state.place)).map(m=>`<article class="notice"><h3>Possible match · ${m.evidence.score}/100</h3>${button('Inspect stored evidence','nav','matches')}</article>`).join('')||empty('No candidates at this place.','Matching uses public details and never determines ownership.');return;}
 $('place-feed').innerHTML=type==='sighting'?(state.placeSightings.map(s=>`<article class="notice">${typeLabel('sighting')}<p>${esc(s.text)}</p>${button('Open related report','report',s.report_id)}${button('Flag for review','flag-sighting',s.id)}</article>`).join('')||empty('No sightings yet.','A sighting is a lead, never proof of recovery.')):state.reports.filter(r=>r.place_id===state.place&&r.type===type).map(reportCard).join('')||empty(`No ${type} reports here.`,'Try another tab or report an item.');
 });
});
$('theme').addEventListener('click', () => { const dark = document.documentElement.dataset.theme !== 'dark'; document.documentElement.dataset.theme = dark ? 'dark' : 'light'; $('theme').textContent = dark ? 'Light theme' : 'Dark theme'; localStorage.setItem('campusfind-network-theme', dark ? 'dark' : 'light'); });
$('scenario').addEventListener('change', () => task(async () => { state.scenario = $('scenario').value; await persona('owner'); await script(); await timeline(); await refresh(); await show('home'); }));
$('persona').addEventListener('change', () => task(async () => { await persona($('persona').value); await refresh(); await show(state.view === 'home' ? 'home' : 'activity'); }));
document.addEventListener('submit', e => {
    if(e.target.getAttribute('method')==='dialog')return;
    e.preventDefault();
    task(async () => {
        const f = e.target, b = Object.fromEntries(new FormData(f)), id = f.dataset.id;
        if (f.id === 'search' || f.id === 'place-search') {
            const p = await api('/places?' + new URLSearchParams(b));
            if (f.id === 'search') {
                await show('places');
                $('place-results').innerHTML = p.places.map(placeCard).join('') || empty('No places found.', 'Try a nearby area or search reports.');
            }
            else
                $('place-results').innerHTML = p.places.map(placeCard).join('') || empty('No places found.', 'Try another filter.');
            return;
        }
        if (f.id === 'report-search') { filterReports(); return; }
        if (f.id === 'report-form') {
            const invalid=[...f.querySelectorAll('input,textarea,select')].find(el=>!el.checkValidity());if(invalid){setReportStep(Number(invalid.closest('[data-step]').dataset.step),false);invalid.reportValidity();return;}
            delete b.zone_id; if(f.elements.zone_id.value)b.zone_id=f.elements.zone_id.value;
            b.occurred_at = Date.parse(b.occurred_at + ':00+06:00');
            const file = f.elements.photo.files[0];
            delete b.photo;
            if (file) {
                if (file.size > 5 * 1024 * 1024)
                    throw Error('Choose a photo smaller than 5 MB.');
                b.photo = await new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsDataURL(file); });
            }
            const created=await api('/reports', b);
            sessionStorage.removeItem('beacon-report-draft');state.reportType=null;
            await refresh();
            await show('report-detail',created.report.id);
            toast('Report published. Your public card is ready.');
        }
        if (f.id === 'claim-form') {
            await api('/claims', { found_id: f.dataset.found, lost_id: b.lost_id });
            await show('activity');
        }
        if (f.id === 'sighting-form') {
            if(!b.zone_id)delete b.zone_id;
            await api('/sightings', { ...b, report_id: f.dataset.report });
            await refresh();
            await show('places');
        }
        if (f.dataset.form === 'verify') {
            const r = await api(`/claims/${path(id)}/verify`, b);
            f.reset();
            await show('activity');
            await timeline();
            toast(r.passed ? 'Verification passed. Human review is still required.' : `Verification unavailable or unsuccessful. ${r.remaining} attempts remain. Request manual review if needed.`);
            return;
        }
        if (f.dataset.form === 'review') {
            await api(`/claims/${path(id)}/review`, { ...b, state: e.submitter.value });
            await refresh();
            await show('activity');
        }
        if (f.dataset.form === 'message') {
            await api('/messages', { ...b, claim_id: id });
            await show(state.view==='inbox'?'inbox':'activity');
        }
        if (f.dataset.form === 'decide') {
            await api(`/disputes/${path(id)}/state`, { ...b, state: 'decided' });
            await show('activity');
        }
        if (f.dataset.form === 'complete-token') {
            await api(`/handovers/${path(id)}/complete`, b);
            await refresh();
            await show('activity');
        }
        await timeline();
        toast('Update recorded.');
    });
});
(async () => {
    state.busy = true;
    const requested = location.hash.slice(1);
    try {
        // Paint the stable discovery layout before session and timeline requests.
        await show('home');
        const theme = document.documentElement.dataset.theme || 'light';
        document.documentElement.dataset.theme = theme;
        $('theme').textContent = theme === 'dark' ? 'Light theme' : 'Dark theme';
        await loadSession();
        if (state.session.demoEnabled) {
            const existing = state.session.actor;
            if (existing && existing.space !== 'live') {
                state.scenario = existing.space.replace('demo-', '');
                state.persona = existing.id.split(':').at(-1);
                $('scenario').value = state.scenario;
                $('persona').value = state.persona;
            }
            else
                await persona('owner');
        }
        await refresh();
        if (state.session.demoEnabled) { await script(); await timeline(); }
        await show(['home', 'places', 'reports', 'matches', 'activity', 'inbox', 'architecture','simulation'].includes(requested) ? requested : 'home');
    }
    catch (e) {
        $('screen').innerHTML = empty('The network could not load.', e.message);
    } finally { state.busy = false; }
})();
```

## `public/tokens.css` (full source snapshot; 33 lines)

```css
@font-face{font-family:'Bricolage Grotesque';font-style:normal;font-weight:200 800;font-display:swap;src:url('/fonts/bricolage-grotesque-latin.woff2') format('woff2')}
@font-face{font-family:'Instrument Sans';font-style:normal;font-weight:400 700;font-display:swap;src:url('/fonts/instrument-sans-latin.woff2') format('woff2')}
@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:400 600;font-display:swap;src:url('/fonts/jetbrains-mono-latin.woff2') format('woff2')}
@font-face{font-family:'Noto Sans Bengali';font-style:normal;font-weight:400 600;font-display:swap;src:url('/fonts/noto-sans-bengali.woff2') format('woff2');unicode-range:U+0951-0952,U+0964-0965,U+0980-09FE,U+1CD0,U+1CD2,U+1CD5-1CD6,U+1CD8,U+1CE1,U+1CEA,U+1CED,U+1CF2,U+1CF5-1CF7,U+200C-200D,U+20B9,U+25CC,U+A8F1,U+11DF0-11DF1}
:root{
 color-scheme:light;
 --bg:#F6F3EE;--surface:#FFFFFF;--surface-raised:#FBF9F5;--border:#E2DCD2;--text:#14181D;--text-muted:#5B6672;
 --lost:#A85400;--found:#08786E;--sighting:#1A62C2;--match:#3F6B0A;--danger:#C62828;--focus:#1A62C2;
 --primary:var(--text);--primary-text:var(--surface);--control-border:#7B817F;--map-line:#A3ACA4;--map-water:#E7EDE8;
 --shadow-1:0 4px 16px #14181D0A;--shadow-2:0 12px 32px #14181D14;
 --ink:var(--text);--muted:var(--text-muted);--line:var(--border);--tint:var(--surface-raised);--accent:var(--found);--accent-ink:var(--primary-text);--warm:var(--lost);--shadow:var(--shadow-1);
 --font-display:'Bricolage Grotesque','Noto Sans Bengali',sans-serif;--font-body:'Instrument Sans','Noto Sans Bengali',sans-serif;--font-data:'JetBrains Mono','Noto Sans Bengali',monospace;
 --text-xs:12px;--text-sm:14px;--text-base:16px;--text-lg:18px;--text-xl:22px;--text-2xl:28px;--text-3xl:36px;--text-4xl:52px;--text-5xl:72px;
 --line-xs:16px;--line-sm:20px;--line-base:24px;--line-lg:26px;--line-xl:28px;--line-2xl:34px;--line-3xl:42px;--line-4xl:56px;--line-5xl:76px;
 --weight-normal:400;--weight-medium:500;--weight-semibold:600;--weight-bold:700;--tracking-display:-.03em;--tracking-label:.08em;
 --s-1:4px;--s-2:8px;--s-3:12px;--s-4:16px;--s-5:24px;--s-6:32px;--s-7:48px;--s-8:64px;--s-9:96px;
 --r-sm:4px;--r-md:8px;--r-lg:14px;--r-pill:999px;--stroke:1px;--stroke-strong:2px;--icon-stroke:1.5px;--focus-offset:2px;
 --tap:44px;--icon-sm:16px;--icon-md:20px;--icon-lg:24px;--content-width:1280px;--gutter:24px;
 --d-fast:120ms;--d-base:200ms;--d-slow:320ms;--d-scene:600ms;--d-ping:1200ms;--d-stagger:80ms;
 --ease-out:cubic-bezier(.16,1,.3,1);--ease-inout:cubic-bezier(.65,0,.35,1);
 --masthead-height:80px;--nav-height:64px;--brand-mark:48px;--hero-map-height:400px;--map-height:480px;--map-height-mobile:280px;
 --feed-rail:224px;--feed-row:320px;--detail-image-height:520px;--thumb-height:96px;--strip-width:280px;--strip-image-height:200px;--preview-image-height:240px;
 --script-width:224px;--event-width:280px;--timeline-height:384px;--desk-row:40px;--score-size:52px;--modal-width:768px;--popover-width:640px;
 --venue-height:520px;--venue-height-mobile:360px;--venue-list-height:640px;--venue-label-width:160px;--venue-marker-size:24px;--venue-map-label:2px;--venue-map-title:3px;
 --z-nav:10;--z-popover:30;--z-demo:40;--z-toast:50;--z-modal:60;
}
html[data-theme=dark]{
 color-scheme:dark;
 --bg:#0B0F14;--surface:#121820;--surface-raised:#19212B;--border:#263140;--text:#E8EEF5;--text-muted:#8FA0B3;
 --lost:#FF9F1C;--found:#2EC4B6;--sighting:#5AA9FF;--match:#B8F25B;--danger:#FF5C5C;--focus:#FFD166;
 --primary:var(--lost);--primary-text:var(--bg);--control-border:#708197;--map-line:#425468;--map-water:#111D27;--shadow-1:none;--shadow-2:none;
}
@media(max-width:700px){:root{--gutter:16px;--text-4xl:40px;--line-4xl:44px;--text-5xl:52px;--line-5xl:56px;--hero-map-height:280px;--map-height:360px;--detail-image-height:360px;--feed-row:280px}}
```

