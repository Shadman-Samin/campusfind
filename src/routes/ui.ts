/** Read adapters place campus reports into the existing venue catalogue.
 * Campus reports and recovery remain the only source of truth for this UI.
 * No reports are copied, and a return is visible immediately in every view.
 */
import { desc, eq, gte, getTableColumns } from "drizzle-orm";
import { Hono } from "hono";
import { db, client } from "../db";
import { items, matches, matchDismissals, users } from "../db/schema";
import { places } from "../network/places";
import { beaconZoneFor, zonesForPlace, zoneSpatialMetadata } from "../network/zones";
import { getSessionUser } from "../services/auth";
import { PUBLISHED_MATCH_SCORE } from "../ai/matcher";
import { sanitizePublicItem } from "./items";
import { reporterFields, reporterIdentity } from "../services/report-identity";
import { uiCaseRoutes } from "./ui-cases";
import { ensureNetwork } from "../network/store";

export const uiRoutes = new Hono();
uiRoutes.use("*", async (_c, next) => { await ensureNetwork(); await next(); });
uiRoutes.route("/", uiCaseRoutes);

export function campusPlaceFor(zone: string) {
  const name = zone.split("·", 1)[0].trim().toLowerCase();
  if (/farmgate/.test(name)) return "metro-farmgate";
  if (/agargaon/.test(name)) return "metro-agargaon";
  if (/uttara/.test(name)) return "metro-uttara-center";
  if (/bashundhara|panthapath/.test(name)) return "bashundhara";
  if (/medical|hospital/.test(name)) return "hospital";
  if (/library/.test(name)) return "diu";
  return "diu";
}

function placeExpression(zone: string) {
  const name = `lower(trim(CASE WHEN instr(${zone}, '·') > 0 THEN substr(${zone}, 1, instr(${zone}, '·') - 1) ELSE ${zone} END))`;
  return `CASE
    WHEN ${name} LIKE '%farmgate%' THEN 'metro-farmgate'
    WHEN ${name} LIKE '%agargaon%' THEN 'metro-agargaon'
    WHEN ${name} LIKE '%uttara%' THEN 'metro-uttara-center'
    WHEN ${name} LIKE '%bashundhara%' OR ${name} LIKE '%panthapath%' THEN 'bashundhara'
    WHEN ${name} LIKE '%medical%' OR ${name} LIKE '%hospital%' THEN 'hospital'
    ELSE 'diu'
  END`;
}

function venueZone(zone: string, placeId: string, publicSubplace = "") {
  const selectedName = zone.split("·").at(-1)!.trim().toLocaleLowerCase();
  const supported = zonesForPlace(placeId);
  const subplace = publicSubplace.trim().toLocaleLowerCase();
  const knownSubplace = supported.find(entry => [entry.name.toLocaleLowerCase(), entry.id].includes(subplace));
  if (knownSubplace) return knownSubplace.id;
  const normalized = zone.trim().toLocaleLowerCase();
  const selected = supported.find(entry => [entry.name.toLocaleLowerCase(), entry.id].some(name => normalized === name || normalized.endsWith(` · ${name}`)));
  if (selected) return selected.id;
  if (placeId === "diu") return beaconZoneFor(zone) || beaconZoneFor(selectedName) || (/gate\s*(?:0?([1-4]))/i.exec(zone)?.[1] ? `gate-${/gate\s*0?([1-4])/i.exec(zone)![1]}` : null);
  if (placeId.startsWith("metro-")) {
    const match = /entrance[- ]north|entrance[- ]south|ticketing|gates|concourse|stairs[- ]lifts|platform[- ]1|platform[- ]2/i.exec(zone);
    return match?.[0].toLowerCase().replace(/ /g, "-") || null;
  }
  return null;
}

async function reportsAt(placeId?: string) {
  const rows = await db.select({ ...getTableColumns(items), ...reporterFields }).from(items).leftJoin(users, eq(users.id, items.userId)).orderBy(desc(items.createdAt));
  return rows.filter(item => item.status !== "WITHDRAWN" && (!placeId || campusPlaceFor(item.zone) === placeId));
}

uiRoutes.get("/places", async (c) => {
  const rows = (await client.execute(`
    SELECT place_id, SUM(lost) AS lost, SUM(found) AS found, SUM(returned) AS returned,
      SUM(sightings) AS sightings, SUM(report_count) AS report_count
    FROM (
      SELECT ${placeExpression("zone")} AS place_id,
        SUM(CASE WHEN type = 'LOST' AND status != 'RETURNED' THEN 1 ELSE 0 END) AS lost,
        SUM(CASE WHEN type = 'FOUND' AND status != 'RETURNED' THEN 1 ELSE 0 END) AS found,
        SUM(CASE WHEN status = 'RETURNED' THEN 1 ELSE 0 END) AS returned,
        0 AS sightings, COUNT(*) AS report_count
      FROM items WHERE status != 'WITHDRAWN' GROUP BY place_id
      UNION ALL
      SELECT ${placeExpression("i.zone")} AS place_id, 0, 0, 0, COUNT(*), 0
      FROM ui_case_notes n JOIN items i ON i.id = n.item_id
      WHERE n.kind = 'sighting' AND i.status != 'WITHDRAWN' GROUP BY place_id
    ) GROUP BY place_id
  `)).rows;
  const byPlace = new Map(rows.map(row => [String(row.place_id), row]));
  return c.json({ places: places.map(place => {
    const row = byPlace.get(place.id);
    return { ...place, has_zones: Boolean(place.scene), counts: { lost: Number(row?.lost || 0), found: Number(row?.found || 0), returned: Number(row?.returned || 0), sightings: Number(row?.sightings || 0) },
      reportCount: Number(row?.report_count || 0), policy: "Arrange collection in a public place. Private proof and a human decision protect every return." };
  }).sort((a, b) => b.reportCount - a.reportCount) });
});

uiRoutes.get("/places/:id/activity", async (c) => {
  const place = places.find(p => p.id === c.req.param("id"));
  if (!place) return c.json({ error: "This place could not be found." }, 404);
  const user = await getSessionUser(c);
  const reports = await reportsAt(place.id), ids = new Set(reports.map(row => row.id));
  const sightings = (await client.execute("SELECT id,item_id AS itemId,text,created_at AS createdAt FROM ui_case_notes WHERE kind='sighting' ORDER BY created_at DESC,id")).rows.filter(row => ids.has(String(row.itemId)));
  return c.json({ place: { ...place, has_zones: Boolean(place.scene) }, reports: reports.map(row => ({ ...sanitizePublicItem(row), ...reporterIdentity(row, user?.id, user?.role), place_id: campusPlaceFor(row.zone), zone_id: venueZone(row.zone, place.id, row.publicSubplace) })), sightings });
});

uiRoutes.get("/places/:id/zones", async (c) => {
  const placeId = c.req.param("id");
  if (!places.some(p => p.id === placeId)) return c.json({ error: "This place could not be found." }, 404);
  const zones = (await client.execute({ sql: "SELECT * FROM network_zones WHERE place_id=? ORDER BY level,id", args: [placeId] })).rows;
  return c.json({ place_id: placeId, zones: zones.map(zone => ({ ...zone, ...(zoneSpatialMetadata(String(zone.id), placeId) || {}) })) });
});

uiRoutes.get("/places/:id/zone-activity", async (c) => {
  const placeId = c.req.param("id");
  if (!places.some(p => p.id === placeId)) return c.json({ error: "This place could not be found." }, 404);
  const zones = (await client.execute({ sql: "SELECT * FROM network_zones WHERE place_id=? ORDER BY level,id", args: [placeId] })).rows;
  const reports = await reportsAt(placeId);
  const user = await getSessionUser(c);
  const activity = reports.map(row => {
    const publicRow = sanitizePublicItem(row);
    return { ...reporterIdentity(row, user?.id, user?.role), id: row.id, report_id: row.id, source: "campus", type: row.type.toLowerCase(), state: row.status.toLowerCase(), title: row.title,
      description: row.description, category: row.category, place_id: placeId, zone_id: venueZone(row.zone, placeId, row.publicSubplace), source_zone: row.zone, public_subplace: row.publicSubplace,
      created_at: row.createdAt, occurred_at: row.occurredAt || row.createdAt, photo_url: publicRow.publicImageUrl, has_photo: Boolean(publicRow.publicImageUrl) };
  });
  const sightings = (await client.execute("SELECT id,item_id,text,created_at FROM ui_case_notes WHERE kind='sighting' ORDER BY created_at DESC,id")).rows;
  for (const sighting of sightings) {
    const report = activity.find(row => row.id === sighting.item_id);
    if (report) activity.push({ ...report, id: String(sighting.id), type: "sighting", state: "visible", description: String(sighting.text), created_at: Number(sighting.created_at), occurred_at: Number(sighting.created_at) });
  }
  const group = (zoneId: string | null) => {
    const grouped = activity.filter(item => item.zone_id === zoneId || zoneId === null && !zones.some(zone => zone.id === item.zone_id));
    return { items: grouped, counts: { lost: grouped.filter(i => i.type === "lost").length, found: grouped.filter(i => i.type === "found").length, sighting: grouped.filter(i => i.type === "sighting").length } };
  };
  let leads: unknown[] = [];
  if (user) {
    const own = new Set(reports.filter(row => user.role === "staff" || row.userId === user.id).map(row => row.id));
    const ids = new Set(reports.filter(row => row.status !== "RETURNED").map(row => row.id));
    const dismissed = new Set((await db.select().from(matchDismissals).where(eq(matchDismissals.userId, user.id))).map(row => row.matchId));
    leads = (await db.select().from(matches).where(gte(matches.score, PUBLISHED_MATCH_SCORE)))
      .filter(row => !dismissed.has(row.id) && ids.has(row.lostItemId) && ids.has(row.foundItemId) && (own.has(row.lostItemId) || own.has(row.foundItemId)))
      .map(row => ({ id: row.id, match_id: row.id, source: "campus", lost_id: row.lostItemId, found_id: row.foundItemId,
        lost_title: reports.find(r => r.id === row.lostItemId)!.title, found_title: reports.find(r => r.id === row.foundItemId)!.title, evidence: { score: row.score } }));
  }
  return c.json({ place_id: placeId, zones: zones.map(zone => ({ ...zone, ...(zoneSpatialMetadata(String(zone.id), placeId) || {}), ...group(String(zone.id)) })),
    unspecified: { id: null, name: "Around this place", ...group(null) }, matches: leads, beacon_matches: leads, beacon_matches_locked: !user, clock: Date.now() });
});
