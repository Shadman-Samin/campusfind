import type { Client } from '@libsql/client';
import { HTTPException } from 'hono/http-exception';

// Scene metres, deliberately illustrative rather than a surveyed station layout.
export const metroZones = [
    { id: 'entrance-north', name: 'North entrance', type: 'entrance', level: 0, x: -24, z: -10, width: 8, depth: 6 },
    { id: 'entrance-south', name: 'South entrance', type: 'entrance', level: 0, x: 24, z: 10, width: 8, depth: 6 },
    { id: 'ticketing', name: 'Ticketing', type: 'ticketing', level: 0, x: -12, z: 0, width: 10, depth: 8 },
    { id: 'gates', name: 'Fare gates', type: 'gates', level: 0, x: 0, z: 0, width: 6, depth: 10 },
    { id: 'concourse', name: 'Concourse', type: 'concourse', level: 0, x: 10, z: 0, width: 14, depth: 14 },
    { id: 'stairs-lifts', name: 'Stairs and lifts', type: 'access', level: 0, x: 18, z: -8, width: 5, depth: 5 },
    { id: 'platform-1', name: 'Platform 1', type: 'platform', level: 1, x: 0, z: -4, width: 40, depth: 5 },
    { id: 'platform-2', name: 'Platform 2', type: 'platform', level: 1, x: 0, z: 4, width: 40, depth: 5 },
];

export async function initializeZones(client: Client) {
    await client.execute('CREATE TABLE IF NOT EXISTS network_zones (id TEXT NOT NULL, place_id TEXT NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, level INTEGER NOT NULL, x REAL NOT NULL, z REAL NOT NULL, width REAL NOT NULL, depth REAL NOT NULL, PRIMARY KEY(place_id,id))');
    for (const [table, definitions] of [
        ['network_reports', [['zone_id', 'TEXT']]],
        ['network_sightings', [['zone_id', 'TEXT'], ['created_at', 'INTEGER NOT NULL DEFAULT 0']]],
    ] as const) {
        const columns = (await client.execute(`PRAGMA table_info(${table})`)).rows.map(c => c.name);
        for (const [name, definition] of definitions)
            if (!columns.includes(name)) await client.execute(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
    }
    await client.batch(metroZones.map(zone => ({
        sql: 'INSERT OR IGNORE INTO network_zones(id,place_id,name,type,level,x,z,width,depth) VALUES(?,?,?,?,?,?,?,?,?)',
        args: [zone.id, 'metro-farmgate', zone.name, zone.type, zone.level, zone.x, zone.z, zone.width, zone.depth],
    })), 'write');
    // SQLite cannot add a composite foreign key with ALTER TABLE. These checks
    // preserve existing rows while enforcing the same invariant on every write.
    for (const table of ['network_reports', 'network_sightings']) {
        for (const operation of ['INSERT', 'UPDATE']) {
            await client.execute(`CREATE TRIGGER IF NOT EXISTS ${table}_zone_${operation.toLowerCase()} BEFORE ${operation} ON ${table} WHEN NEW.zone_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM network_zones WHERE id=NEW.zone_id AND place_id=NEW.place_id) BEGIN SELECT RAISE(ABORT,'Zone does not belong to this place'); END`);
        }
    }
}

export async function validateZone(client: Pick<Client, 'execute'>, place: string, zone: unknown): Promise<string | null> {
    if (zone === null || zone === undefined || zone === '') return null;
    if (typeof zone !== 'string' || !(await client.execute({ sql: 'SELECT 1 FROM network_zones WHERE id=? AND place_id=?', args: [zone, place] })).rows.length)
        throw new HTTPException(400, { message: 'Choose a zone belonging to this place.' });
    return zone;
}
