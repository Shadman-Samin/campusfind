import type { Client } from '@libsql/client';
import { HTTPException } from 'hono/http-exception';
import sceneAreas from '../../public/scene-areas.json';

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

// The two public venue scenes are orientation aids, not measured floor plans.
export const venueZonesByPlace = {
    bashundhara: [
        { id: 'public-entry', name: 'Public entrances', type: 'entrance', level: 0, x: -14, z: 9, width: 8, depth: 6 },
        { id: 'shopping-floors', name: 'Shopping floors', type: 'building', level: 0, x: 0, z: 0, width: 28, depth: 20 },
        { id: 'information-desk', name: 'Information desks', type: 'service', level: 0, x: 13, z: -5, width: 7, depth: 5 },
        { id: 'public-pickup', name: 'Public pickup area', type: 'pickup', level: 0, x: 14, z: 10, width: 8, depth: 6 },
        { id: 'outside-walkway', name: 'Outside walkway', type: 'outdoor', level: 0, x: -13, z: -10, width: 12, depth: 5 },
    ],
    hospital: [
        { id: 'public-entry', name: 'Public entrances', type: 'entrance', level: 0, x: -14, z: 9, width: 8, depth: 6 },
        { id: 'outpatient-area', name: 'Outpatient public area', type: 'building', level: 0, x: 0, z: 0, width: 28, depth: 20 },
        { id: 'information-desk', name: 'Information desk', type: 'service', level: 0, x: 13, z: -5, width: 7, depth: 5 },
        { id: 'public-pickup', name: 'Public pickup area', type: 'pickup', level: 0, x: 14, z: 10, width: 8, depth: 6 },
        { id: 'outside-walkway', name: 'Outside walkway', type: 'outdoor', level: 0, x: -13, z: -10, width: 12, depth: 5 },
        ...sceneAreas.hospital.filter(zone => !['public-entry', 'outpatient-area'].includes(zone.id)),
    ],
} as const;

export function zonesForPlace(placeId: string) {
    if (placeId === 'diu') return diuZones;
    if (placeId.startsWith('metro-')) return metroZones;
    return venueZonesByPlace[placeId as keyof typeof venueZonesByPlace] ?? [];
}

const knowledgeTowerPoint = { latitude: 23.8768, longitude: 90.31998 };
function mappedDiuPoint(latitude: number, longitude: number) {
    const latitudeScale = 111_320;
    const longitudeScale = latitudeScale * Math.cos(knowledgeTowerPoint.latitude * Math.PI / 180);
    const unitsPerMetre = 0.1;
    return {
        x: -12 + (longitude - knowledgeTowerPoint.longitude) * longitudeScale * unitsPerMetre,
        z: -(latitude - knowledgeTowerPoint.latitude) * latitudeScale * unitsPerMetre,
    };
}

// Relative campus positions are schematic scene coordinates (not latitude/
// longitude). Sizes describe clickable display areas, not building footprints.
// Keep provenance beside the data instead of embedding it in the renderer.
const legacyDiuZones = [
    { id: 'diu-campus-grounds', name: 'DIU Permanent Campus', type: 'campus', level: 0, x: 0, z: 0, width: 60, depth: 48, spatial_confidence: 'illustrative', geometry_confidence: 'illustrative', floor_verified: false, spatial_source: 'DIU Student Handbook 2024, permanent-campus aerial map: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf', spatial_basis: 'Illustrative extent only; no site boundary is established. Schematic scene units, not GPS coordinates.' },
    { id: 'ab4-knowledge-tower', name: 'Knowledge Tower / AB-4', type: 'academic-building', level: 0, x: -12, z: 0, width: 10, depth: 8, spatial_confidence: 'aerial-interpreted', geometry_confidence: 'illustrative', spatial_source: 'DIU Student Handbook 2024 aerial; OSM feature way 587826212 mapped point https://mapcarta.com/W587826212', spatial_basis: 'Western side of the central academic area; scene position is schematic and separate from the mapped source point.' },
    { id: 'ab1-inspiration', name: 'Inspiration Building / AB-1', type: 'academic-building', level: 0, x: 13, z: 0, width: 10, depth: 8, spatial_confidence: 'aerial-interpreted', geometry_confidence: 'illustrative', spatial_source: 'DIU Student Handbook 2024, permanent-campus aerial map: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf', spatial_basis: 'Eastern side of the central academic area; schematic position only.' },
    { id: 'diu-cafeteria', name: 'DIU Cafeteria', type: 'food-service', level: 0, ...mappedDiuPoint(23.87512, 90.32146), width: 8, depth: 6, spatial_confidence: 'mapped', geometry_confidence: 'illustrative', spatial_source: 'OSM way 587817464 mapped point https://mapcarta.com/W587817464', spatial_basis: 'Scene position is derived from the mapped point relative to the Knowledge Tower mapped point, then scaled for this schematic. Footprint and marker spacing are illustrative.' },
    { id: 'basketball-ground', name: 'Basketball Ground', type: 'sports-ground', level: 0, ...mappedDiuPoint(23.87554, 90.3211), width: 8, depth: 6, spatial_confidence: 'mapped', geometry_confidence: 'illustrative', spatial_source: 'OSM way 587820832 mapped point https://mapcarta.com/W587820832', spatial_basis: 'Scene position is derived from the mapped point relative to the Knowledge Tower mapped point, then scaled for this schematic. Court boundary and marker spacing are illustrative.' },
    { id: 'engineering-complex', name: 'Engineering Campus', type: 'academic-area', level: 0, x: -23, z: 5, width: 12, depth: 10, spatial_confidence: 'aerial-interpreted', geometry_confidence: 'illustrative', spatial_source: 'DIU Student Handbook 2024, permanent-campus aerial map: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf', spatial_basis: 'Western side of the central campus area; schematic position only.' },
    { id: 'central-field', name: 'Central playground', type: 'playground', level: 0, x: 0, z: 7, width: 15, depth: 11, spatial_confidence: 'aerial-interpreted', geometry_confidence: 'illustrative', spatial_source: 'DIU Student Handbook 2024, permanent-campus aerial map: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf', spatial_basis: 'Central landmark between the academic areas; schematic position only.' },
    { id: 'central-mosque', name: 'Mosque', type: 'facility', level: 0, x: 19, z: 12, width: 7, depth: 6, spatial_confidence: 'aerial-interpreted', geometry_confidence: 'illustrative', spatial_source: 'DIU Student Handbook 2024, permanent-campus aerial map: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf', spatial_basis: 'Approximate landmark placement; schematic scene units only.' },
    { id: 'residential-areas', name: 'Residential areas', type: 'residential', level: 0, x: -20, z: 16, width: 13, depth: 9, spatial_confidence: 'aerial-interpreted', geometry_confidence: 'illustrative', spatial_source: 'DIU Student Handbook 2024, permanent-campus aerial map: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf', spatial_basis: 'Approximate residential cluster area; not a building or unit locator.' },
    { id: 'bonomaya-lake', name: 'Bonomaya', type: 'facility', level: 0, x: -7, z: -20, width: 8, depth: 6, spatial_confidence: 'illustrative', geometry_confidence: 'illustrative', spatial_source: 'DIU Student Handbook 2024, permanent-campus aerial map: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf', spatial_basis: 'Name appears on the map; its exact northern position is not georeferenced.' },
    { id: 'lake-side-facilities', name: 'Lake-side facilities', type: 'facility-area', level: 0, x: 10, z: -20, width: 13, depth: 8, spatial_confidence: 'illustrative', geometry_confidence: 'illustrative', spatial_source: 'DIU Student Handbook 2024, permanent-campus aerial map: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf', spatial_basis: 'Illustrative northern area only; no facility is individually located.' },
    { id: 'gate-4', name: 'Gate 04', type: 'gate', level: 0, x: -18, z: 28, width: 5, depth: 4, spatial_confidence: 'aerial-interpreted', geometry_confidence: 'illustrative', spatial_source: 'DIU Student Handbook 2024, permanent-campus map frontage: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf', spatial_basis: 'Frontage order Gate 04, 03, 02, 01; schematic position only, not surveyed.' },
    { id: 'gate-3', name: 'Gate 03', type: 'gate', level: 0, x: -6, z: 28, width: 5, depth: 4, spatial_confidence: 'aerial-interpreted', geometry_confidence: 'illustrative', spatial_source: 'DIU Student Handbook 2024, permanent-campus map frontage: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf', spatial_basis: 'Frontage order Gate 04, 03, 02, 01; schematic position only, not surveyed.' },
    { id: 'gate-2-3', name: 'Gate 02', type: 'gate', level: 0, x: 6, z: 28, width: 5, depth: 4, spatial_confidence: 'aerial-interpreted', geometry_confidence: 'illustrative', spatial_source: 'DIU Student Handbook 2024, permanent-campus map frontage: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf', spatial_basis: 'Frontage order Gate 04, 03, 02, 01; schematic position only, not surveyed.' },
    { id: 'gate-1', name: 'Gate 01', type: 'gate', level: 0, x: 18, z: 28, width: 5, depth: 4, spatial_confidence: 'aerial-interpreted', geometry_confidence: 'illustrative', spatial_source: 'DIU Student Handbook 2024, permanent-campus map frontage: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf', spatial_basis: 'Frontage order Gate 04, 03, 02, 01; schematic position only, not surveyed.' },
] as const;

export const diuZones = [
    ...legacyDiuZones,
    ...sceneAreas.diu.filter(zone => !legacyDiuZones.some(existing => existing.id === zone.id)).map(zone => ({
        ...zone, spatial_confidence: 'illustrative', geometry_confidence: 'illustrative',
        spatial_source: 'Supplied diuCampus.html campus orientation model.',
        spatial_basis: 'Schematic model coordinates only; no surveyed building position or interior is asserted.',
    })),
];

const beaconZoneAliases = new Map([
    ...diuZones.map(zone => [zone.name.toLocaleLowerCase(), zone.id] as const),
    ...sceneAreas.diu.flatMap(zone => zone.label ? [[zone.label.toLocaleLowerCase(), zone.id] as const] : []),
    ['ab4', 'ab4-knowledge-tower'],
    ['knowledge tower', 'ab4-knowledge-tower'],
    ['central library', 'diu-campus-grounds'],
    ['diu central library', 'diu-campus-grounds'],
    ['cafeteria', 'diu-cafeteria'],
]);

export function beaconZoneFor(value: string) {
    return beaconZoneAliases.get(value.trim().toLocaleLowerCase()) ?? null;
}

const spatialMetadata = new Map<string, { spatial_confidence: string; geometry_confidence: string; floor_verified: boolean; level_semantics: string; spatial_source: string; spatial_basis: string }>([
    ...diuZones.map(({ id, spatial_confidence = 'illustrative', geometry_confidence = 'illustrative', spatial_source = 'DIU campus orientation model.', spatial_basis = 'Schematic scene coordinates only.' }) => [id, { spatial_confidence, geometry_confidence, floor_verified: false, level_semantics: 'schematic-display-layer', spatial_source, spatial_basis }] as const),
    ...metroZones.map(({ id }) => [id, { spatial_confidence: 'illustrative', geometry_confidence: 'illustrative', floor_verified: false, level_semantics: 'schematic-display-layer', spatial_source: 'Community orientation scene; no surveyed station plan is asserted.', spatial_basis: 'Schematic scene coordinates only.' }] as const),
    ...Object.values(venueZonesByPlace).flat().map(({ id }) => [id, { spatial_confidence: 'illustrative', geometry_confidence: 'illustrative', floor_verified: false, level_semantics: 'schematic-display-layer', spatial_source: 'Community orientation scene; no surveyed venue plan is asserted.', spatial_basis: 'Schematic scene coordinates only.' }] as const),
]);

export function zoneSpatialMetadata(id: string, placeId?: string) {
    const metadata = spatialMetadata.get(id);
    const modelAreas = placeId === 'diu' ? sceneAreas.diu : placeId === 'hospital' ? sceneAreas.hospital : [];
    const label = modelAreas.find(zone => zone.id === id)?.label;
    return metadata ? { ...metadata, ...(label ? { model_label: label } : {}) } : null;
}

export async function initializeZones(client: Client) {
    await client.execute('CREATE TABLE IF NOT EXISTS network_zones (id TEXT NOT NULL, place_id TEXT NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, level INTEGER NOT NULL, x REAL NOT NULL, z REAL NOT NULL, width REAL NOT NULL, depth REAL NOT NULL, PRIMARY KEY(place_id,id))');
    const tables = [
        ['network_reports', [['zone_id', 'TEXT']]],
        ['network_sightings', [['zone_id', 'TEXT'], ['created_at', 'INTEGER NOT NULL DEFAULT 0']]],
    ] as const;
    const currentColumns = await Promise.all(tables.map(async ([table]) =>
        (await client.execute(`PRAGMA table_info(${table})`)).rows.map(c => String(c.name))));
    for (const [[table, definitions], columns] of tables.map((entry, index) => [entry, currentColumns[index]] as const)) {
        for (const [name, definition] of definitions) {
            if (columns.includes(name)) continue;
            try {
                await client.execute(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
            } catch (error) {
                // Concurrent Vercel instances can both observe an old schema;
                // the first ALTER wins and the second safely observes that result.
                if (!/duplicate column name/i.test(String((error as Error).message))) throw error;
            }
        }
    }
    const placeZoneRows = [
        ...['metro-farmgate', 'metro-agargaon', 'metro-uttara-center'].flatMap(place_id => metroZones.map(zone => ({ ...zone, place_id }))),
        ...Object.entries(venueZonesByPlace).flatMap(([place_id, definitions]) => definitions.map(zone => ({ ...zone, place_id }))),
        ...diuZones.map(zone => ({ ...zone, place_id: 'diu' })),
    ];
    await client.batch(placeZoneRows.map(zone => ({
        sql: 'INSERT OR IGNORE INTO network_zones(id,place_id,name,type,level,x,z,width,depth) VALUES(?,?,?,?,?,?,?,?,?)',
        args: [zone.id, zone.place_id, zone.name, zone.type, zone.level, zone.x, zone.z, zone.width, zone.depth],
    })), 'write');
    // SQLite cannot add a composite foreign key with ALTER TABLE. These checks
    // preserve existing rows while enforcing the same invariant on every write.
    await client.batch(['network_reports', 'network_sightings'].flatMap(table => ['INSERT', 'UPDATE'].map(operation => ({
        sql: `CREATE TRIGGER IF NOT EXISTS ${table}_zone_${operation.toLowerCase()} BEFORE ${operation} ON ${table} WHEN NEW.zone_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM network_zones WHERE id=NEW.zone_id AND place_id=NEW.place_id) BEGIN SELECT RAISE(ABORT,'Zone does not belong to this place'); END`,
    }))), 'write');
}

export async function validateZone(client: Pick<Client, 'execute'>, place: string, zone: unknown): Promise<string | null> {
    if (zone === null || zone === undefined || zone === '') return null;
    if (typeof zone !== 'string' || !(await client.execute({ sql: 'SELECT 1 FROM network_zones WHERE id=? AND place_id=?', args: [zone, place] })).rows.length)
        throw new HTTPException(400, { message: 'Choose a zone belonging to this place.' });
    return zone;
}
