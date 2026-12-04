import { client } from '../db';
import type { Transaction } from '@libsql/client';
import { createHash, randomUUID } from 'node:crypto';
import { HTTPException } from 'hono/http-exception';
import { initializeZones } from './zones';
export const DEMO_CLOCK = Date.parse('2026-11-29T06:00:00Z');
export { places } from './places';
let ready: Promise<void> | undefined;
export function ensureNetwork() {
    return ready ??= initialize().catch(e => { ready = undefined; throw e; });
}
async function initialize() {
    await client.execute("PRAGMA foreign_keys=ON");
    try {
        const [state] = await rows(client, "SELECT version FROM network_schema_state WHERE id='ready'");
        if (Number(state?.version) === 1) return;
    } catch (error) {
        if (!/no such table:\s*network_schema_state/i.test(String((error as Error).message))) throw error;
    }
    const common = 'id TEXT PRIMARY KEY, space TEXT NOT NULL REFERENCES network_spaces(id) ON DELETE CASCADE';
    await client.batch([
        'CREATE TABLE IF NOT EXISTS network_schema_state (id TEXT PRIMARY KEY, version INTEGER NOT NULL)',
        'CREATE TABLE IF NOT EXISTS network_spaces (id TEXT PRIMARY KEY, generation INTEGER NOT NULL DEFAULT 1, clock INTEGER NOT NULL)',
        'CREATE TABLE IF NOT EXISTS network_runs (space TEXT PRIMARY KEY REFERENCES network_spaces(id) ON DELETE CASCADE, cursor INTEGER NOT NULL)',
        `CREATE TABLE IF NOT EXISTS network_people (${common}, name TEXT NOT NULL, role TEXT NOT NULL, org TEXT NOT NULL DEFAULT '')`,
        `CREATE TABLE IF NOT EXISTS network_reports (${common}, actor TEXT NOT NULL, type TEXT NOT NULL CHECK(type IN ('lost','found')), state TEXT NOT NULL DEFAULT 'open', title TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL, place_id TEXT NOT NULL, color TEXT NOT NULL DEFAULT '', brand TEXT NOT NULL DEFAULT '', model TEXT NOT NULL DEFAULT '', size TEXT NOT NULL DEFAULT '', answer_hash TEXT NOT NULL, photo TEXT, image_feature TEXT NOT NULL DEFAULT '', occurred_at INTEGER NOT NULL, created_at INTEGER NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS network_candidates (${common}, lost_id TEXT NOT NULL REFERENCES network_reports(id) ON DELETE CASCADE, found_id TEXT NOT NULL REFERENCES network_reports(id) ON DELETE CASCADE, state TEXT NOT NULL DEFAULT 'suggested', evidence TEXT NOT NULL, UNIQUE(lost_id,found_id))`,
        `CREATE TABLE IF NOT EXISTS network_claims (${common}, found_id TEXT NOT NULL REFERENCES network_reports(id) ON DELETE CASCADE, lost_id TEXT NOT NULL REFERENCES network_reports(id) ON DELETE CASCADE, actor TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'submitted', attempts INTEGER NOT NULL DEFAULT 0, next_attempt INTEGER NOT NULL DEFAULT 0, decision TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL)`,
        "CREATE UNIQUE INDEX IF NOT EXISTS network_one_winner ON network_claims(found_id) WHERE state = 'approved'",
        "CREATE UNIQUE INDEX IF NOT EXISTS network_one_lost_winner ON network_claims(lost_id) WHERE state = 'approved'",
        "CREATE UNIQUE INDEX IF NOT EXISTS network_one_claim ON network_claims(found_id, actor) WHERE state NOT IN ('rejected','withdrawn')",
        `CREATE TABLE IF NOT EXISTS network_custody (${common}, report_id TEXT NOT NULL UNIQUE REFERENCES network_reports(id) ON DELETE CASCADE, state TEXT NOT NULL, org TEXT NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS network_handovers (${common}, claim_id TEXT NOT NULL REFERENCES network_claims(id) ON DELETE CASCADE, found_id TEXT NOT NULL REFERENCES network_reports(id) ON DELETE CASCADE, state TEXT NOT NULL, token_hash TEXT, expires_at INTEGER)`,
        "CREATE UNIQUE INDEX IF NOT EXISTS network_handover_found ON network_handovers(found_id) WHERE state IN ('approved','token_issued','completed')",
        "CREATE UNIQUE INDEX IF NOT EXISTS network_handover_claim ON network_handovers(claim_id) WHERE state IN ('approved','token_issued','completed')",
        `CREATE TABLE IF NOT EXISTS network_sightings (${common}, report_id TEXT NOT NULL REFERENCES network_reports(id) ON DELETE CASCADE, actor TEXT NOT NULL, place_id TEXT NOT NULL, text TEXT NOT NULL, state TEXT NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS network_disputes (${common}, claim_id TEXT NOT NULL REFERENCES network_claims(id) ON DELETE CASCADE, state TEXT NOT NULL, decision TEXT NOT NULL DEFAULT '')`,
        `CREATE TABLE IF NOT EXISTS network_messages (${common}, claim_id TEXT NOT NULL REFERENCES network_claims(id) ON DELETE CASCADE, actor TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS network_notifications (${common}, actor TEXT NOT NULL, type TEXT NOT NULL, entity TEXT NOT NULL, read INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, UNIQUE(space,actor,type,entity))`,
        `CREATE TABLE IF NOT EXISTS network_preferences (space TEXT NOT NULL REFERENCES network_spaces(id) ON DELETE CASCADE, actor TEXT NOT NULL, type TEXT NOT NULL, enabled INTEGER NOT NULL, PRIMARY KEY(space,actor,type))`,
        `CREATE TABLE IF NOT EXISTS network_follows (space TEXT NOT NULL REFERENCES network_spaces(id) ON DELETE CASCADE, actor TEXT NOT NULL, place_id TEXT NOT NULL, PRIMARY KEY(space,actor,place_id))`,
        `CREATE TABLE IF NOT EXISTS network_events (${common}, actor TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, from_state TEXT, to_state TEXT NOT NULL, created_at INTEGER NOT NULL, seq INTEGER NOT NULL)`,
        "CREATE TRIGGER IF NOT EXISTS network_events_immutable_update BEFORE UPDATE ON network_events BEGIN SELECT RAISE(ABORT,'Events are immutable'); END",
        "CREATE TRIGGER IF NOT EXISTS network_events_immutable_delete BEFORE DELETE ON network_events WHEN EXISTS(SELECT 1 FROM network_spaces WHERE id=old.space) BEGIN SELECT RAISE(ABORT,'Events are immutable'); END",
        "INSERT OR IGNORE INTO network_spaces(id,clock) VALUES('live',0)",
    ], 'write');
    await initializeZones(client);
    await client.execute("INSERT INTO network_schema_state(id,version) VALUES('ready',1) ON CONFLICT(id) DO UPDATE SET version=excluded.version");
}
export type Executor = Pick<Transaction, 'execute'>;
export type Actor = {
    id: string;
    name: string;
    role: string;
    org: string;
    space: string;
    generation?: number;
};
export async function rows(q: Executor, sql: string, args: any[] = []): Promise<any[]> { return (await q.execute({ sql, args })).rows as any[]; }
export async function one(q: Executor, table: string, id: string, space: string) {
    const [r] = await rows(q, `SELECT * FROM ${table} WHERE id=? AND space=?`, [id, space]);
    if (!r)
        throw new HTTPException(404, { message: 'Record not found.' });
    return r;
}
export function assert(ok: unknown, status: 400 | 401 | 403 | 404 | 409 | 429, message = 'Action is not allowed.') {
    if (!ok)
        throw new HTTPException(status, { message });
}
export async function atomic<T>(fn: (tx: Transaction) => Promise<T>) {
    const tx = await client.transaction('write');
    try {
        const result = await fn(tx);
        await tx.commit();
        return result;
    }
    catch (e) {
        await tx.rollback();
        throw e;
    }
}
export function digest(value: string) { return createHash('sha256').update(value.normalize('NFKC').trim().toLocaleLowerCase('en').replace(/\s+/g, ' ')).digest('hex'); }
export async function clock(q: Executor, space: string) { return space === 'live' ? Date.now() : Number((await rows(q, 'SELECT clock FROM network_spaces WHERE id=?', [space]))[0].clock); }
export async function nextId(q: Executor, table: string, space: string) { const [r] = await rows(q, `SELECT COUNT(*) AS n FROM ${table} WHERE space=?`, [space]); return space === 'live' ? randomUUID() : `${space}:${table.replace('network_', '')}:${Number(r.n) + 1}`; }
export async function event(q: Executor, a: Actor, type: string, id: string, from: string | null, to: string) {
    const [r] = await rows(q, 'SELECT COALESCE(MAX(seq),0)+1 n FROM network_events WHERE space=?', [a.space]);
    await q.execute({ sql: 'INSERT INTO network_events VALUES(?,?,?,?,?,?,?,?,?)', args: [await nextId(q, 'network_events', a.space), a.space, a.id, type, id, from, to, await clock(q, a.space), Number(r.n)] });
}
export async function notice(q: Executor, a: Actor, recipient: string, type: string, entity: string) {
    const [pref] = await rows(q, 'SELECT enabled FROM network_preferences WHERE space=? AND actor=? AND type=?', [a.space, recipient, type]);
    if (pref?.enabled === 0 && ['match', 'sighting', 'message'].includes(type))
        return;
    const result = await q.execute({ sql: 'INSERT OR IGNORE INTO network_notifications VALUES(?,?,?,?,?,?,?)', args: [await nextId(q, 'network_notifications', a.space), a.space, recipient, type, entity, 0, await clock(q, a.space)] });
    if (result.rowsAffected)
        await event(q, a, 'notification', entity, null, 'persisted');
}
export const machines: Record<string, Record<string, string[]>> = {
    report: { open: ['closed', 'withdrawn', 'flagged', 'returned'], flagged: ['open', 'closed'], closed: [], withdrawn: [], returned: [] },
    candidate: { suggested: ['viewed', 'dismissed', 'claim_linked', 'rejected'], viewed: ['dismissed', 'claim_linked', 'rejected'], dismissed: ['suggested'], claim_linked: ['confirmed_by_humans', 'rejected'], confirmed_by_humans: [], rejected: [] },
    claim: { submitted: ['verification_pending', 'withdrawn', 'rejected', 'disputed'], verification_pending: ['verification_passed', 'verification_failed', 'under_review', 'withdrawn', 'rejected', 'disputed'], verification_failed: ['verification_pending', 'under_review', 'rejected', 'disputed'], verification_passed: ['under_review', 'approved', 'rejected', 'disputed', 'withdrawn'], under_review: ['approved', 'rejected', 'disputed', 'withdrawn'], approved: ['disputed', 'rejected'], disputed: ['under_review', 'rejected'], rejected: [], withdrawn: [] },
    custody: { received: ['stored', 'released'], stored: ['released', 'disposed'], released: [], disposed: [] },
    handover: { approved: ['token_issued', 'completed', 'cancelled'], token_issued: ['completed', 'expired', 'cancelled'], expired: ['cancelled'], cancelled: [], completed: [] },
    sighting: { submitted: ['visible', 'removed'], visible: ['flagged', 'removed'], flagged: ['visible', 'removed'], removed: [] },
    dispute: { open: ['evidence_review'], evidence_review: ['decided'], decided: ['closed'], closed: [] },
};
export function legal(type: string, from: string, to: string) { assert(machines[type]?.[from]?.includes(to), 409, 'Illegal state transition.'); }
export async function move(q: Executor, a: Actor, type: string, r: any, to: string) {
    legal(type, r.state, to);
    const table = `network_${({ report: 'reports', candidate: 'candidates', claim: 'claims', custody: 'custody', handover: 'handovers', sighting: 'sightings', dispute: 'disputes' } as Record<string, string>)[type]}`;
    const changed = await q.execute({ sql: `UPDATE ${table} SET state=? WHERE id=? AND space=? AND state=?`, args: [to, r.id, a.space, r.state] });
    assert(changed.rowsAffected, 409, 'State changed. Refresh and retry.');
    await event(q, a, type, r.id, r.state, to);
    r.state = to;
}
export function reportView(r: any) { const { answer_hash, photo, image_feature, ...safe } = r; return { ...safe, has_photo: Boolean(photo), photo_url: photo ? `/api/network/reports/${encodeURIComponent(r.id)}/photo` : null }; }
export function orgFor(place: string) { return ['diu', 'diu-library'].includes(place) ? 'diu' : ''; }
export function isStaff(a: Actor, r: any) { return ['org_staff', 'org_admin'].includes(a.role) && Boolean(a.org) && a.org === orgFor(r.place_id); }
export function reviewer(a: Actor, r: any) { return orgFor(r.place_id) ? isStaff(a, r) : a.id === r.actor; }
