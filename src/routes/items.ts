import crypto from "node:crypto";
import { and, asc, desc, eq, getTableColumns, gte, ne, or, sql } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { db } from "../db";
import { claims, itemPhotos, items, matchColumns, matchDismissals, matches, notifications, users } from "../db/schema";
import { buildItemText, computeMatch, describeMatch, getEmbedding, PUBLISHED_MATCH_SCORE, scoreSearchQuery, selectAlertCandidate } from "../ai/matcher";
import { getSessionUser } from "../services/auth";
import { cleanupUploadedImage, processUploadedImages, uploadedPhotos } from "../services/media";
import { sendAlertEmail } from "../services/email";
import { assertReportEditable, disposeOldGallery, isReportEditable, prepareEditGallery, reconcileMatchesForItem, reportEditDeadline } from "../services/report-edit";
import { config } from "../config";
import { can } from "../domain/authorization";
import { privateLocation } from "../services/location";
import { publicMapLocation as resolvePublicMapLocation } from "../services/map-location";
import { evaluateWatchersForReport } from "../services/watchlists";
import { reporterFields, reporterIdentity } from "../services/report-identity";

export const itemRoutes = new Hono();

const jpegPrefix = "data:image/jpeg;base64,";
// Don't pull the private original or an inline JPEG for each listing into the application.
const { privateImageUrl: _original, privateLocationDetail: _exactLocation, ...columns } = getTableColumns(items);
const reportColumns = { ...columns, ...reporterFields, publicImageUrl: sql<string | null>`CASE WHEN ${items.publicImageUrl} LIKE 'data:image/jpeg;base64,%' THEN '/api/items/' || ${items.id} || '/thumbnail?v=' || ${items.updatedAt} ELSE ${items.publicImageUrl} END` };
const feedColumns = { ...reportColumns, embeddingJson: sql<string | null>`NULL` };
const CAMPUS_UTC_OFFSET = "+06:00";
const visualMap: Record<string, string> = {
  "ID Card": "id-card",
  Electronics: "airpods",
  Wallet: "wallet",
  Keys: "keys",
  Accessories: "watch",
};
const isoDateTime = z.iso.datetime({ offset: true });
const textField = z.string().trim().default("");
const publicFields = z.object({
  type: textField, title: textField, description: textField, locationDetail: textField,
  category: textField, zone: textField,
  publicSubplace: z.string().trim().max(120).default(""),
  anonymous: z.union([z.boolean(), z.enum(["true", "false"])]).transform(value => value === true || value === "true").default(false),
  mapLatitude: z.union([z.number(), z.string()]).optional(),
  mapLongitude: z.union([z.number(), z.string()]).optional(),
  mapPrecision: z.union([z.enum(["exact", "approximate"]), z.literal("")]).transform(value => value || undefined).optional(),
  mapRadiusMeters: z.union([z.number(), z.string()]).optional(),
});

function parsedNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const number = typeof value === "number" ? value : Number(String(value).trim());
  return Number.isFinite(number) ? number : NaN;
}

export function normalizeMapLocation(input: { mapLatitude?: unknown; mapLongitude?: unknown; mapPrecision?: unknown; mapRadiusMeters?: unknown }, previous?: { mapLatitude?: number | null; mapLongitude?: number | null; mapPrecision?: string | null; mapRadiusMeters?: number | null; mapLocationHidden?: boolean | null }, clear = false) {
  if (clear) return { mapLatitude: null, mapLongitude: null, mapPrecision: null, mapRadiusMeters: null, mapLocationHidden: true };
  const supplied = [input.mapLatitude, input.mapLongitude, input.mapPrecision, input.mapRadiusMeters].some(value => value !== undefined && value !== null && value !== "");
  if (!supplied && previous) return { mapLatitude: previous.mapLatitude ?? null, mapLongitude: previous.mapLongitude ?? null, mapPrecision: previous.mapPrecision ?? null, mapRadiusMeters: previous.mapRadiusMeters ?? null, mapLocationHidden: previous.mapLocationHidden ?? false };
  if (!supplied) return { mapLatitude: null, mapLongitude: null, mapPrecision: null, mapRadiusMeters: null, mapLocationHidden: false };
  const lat = parsedNumber(input.mapLatitude), lng = parsedNumber(input.mapLongitude);
  if (lat === undefined || lng === undefined || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) throw new HTTPException(400, { message: "Choose a valid map location." });
  const precision = input.mapPrecision === "approximate" ? "approximate" : input.mapPrecision === "exact" ? "exact" : null;
  if (!precision) throw new HTTPException(400, { message: "Choose whether the map location is exact or approximate." });
  const rawRadius = parsedNumber(input.mapRadiusMeters);
  const radius = precision === "exact" ? 0 : Math.round(rawRadius ?? 100);
  if (precision === "approximate" && ![100, 250, 500].includes(radius)) throw new HTTPException(400, { message: "Choose an approximate area of 100, 250 or 500 metres." });
  // Approximate coordinates are snapped before persistence so the original click is never retained.
  const latitudeGrid = precision === "approximate" ? radius / 111_320 : 0;
  const longitudeGrid = precision === "approximate" ? radius / Math.max(1, 111_320 * Math.cos(lat * Math.PI / 180)) : 0;
  return { mapLatitude: latitudeGrid ? Number((Math.round(lat / latitudeGrid) * latitudeGrid).toFixed(6)) : lat,
    mapLongitude: longitudeGrid ? Number((Math.round(lng / longitudeGrid) * longitudeGrid).toFixed(6)) : lng,
    mapPrecision: precision, mapRadiusMeters: radius, mapLocationHidden: false };
}

function publicMapLocation(item: { mapLatitude?: number | null; mapLongitude?: number | null; mapPrecision?: string | null; mapRadiusMeters?: number | null }) {
  if (!Number.isFinite(item.mapLatitude) || !Number.isFinite(item.mapLongitude) || !item.mapPrecision) return null;
  return { lat: Number(item.mapLatitude), lng: Number(item.mapLongitude), precision: item.mapPrecision === "exact" ? "exact" : "approximate", radiusMeters: item.mapPrecision === "exact" ? 0 : Number(item.mapRadiusMeters || 100), source: "report" };
}

// Campus times are entered in Asia/Dhaka (UTC+06:00). Date-only and zone-less
// values are treated as campus local time; explicit Z/offset values are honored.
export function parseCampusDateTime(input: unknown): number | null {
  if (typeof input === "number") return Number.isInteger(input) && Number.isFinite(new Date(input).getTime()) ? input : null;
  if (typeof input !== "string") return null;
  const value = input.trim().toUpperCase().replace(" ", "T");
  if (!value) return null;
  const hasZone = /(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(value);
  const normalized = hasZone
    ? value
    : /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? `${value}T00:00:00${CAMPUS_UTC_OFFSET}`
      : `${value}${CAMPUS_UTC_OFFSET}`;
  // Date.parse alone rolls impossible dates (e.g. February 30) into the next month.
  const iso = normalized.replace(/(T\d{2}:\d{2})(?=Z|[+-])/, "$1:00").replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
  if (!isoDateTime.safeParse(iso).success) return null;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? null : parsed;
}

async function readReport(c: Context, previous?: typeof items.$inferSelect) {
  const multipart = c.req.header("content-type")?.includes("multipart/form-data");
  const body = await (multipart ? c.req.parseBody({ all: true }) : c.req.json()).catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new HTTPException(400, { message: "Invalid report form." });
  const raw = body.occurredAt === undefined ? previous?.occurredAt : body.occurredAt;
  // Non-null storage: empty category/zone and occurrence timestamp 0 mean unknown, not a match signal.
  const occurredAt = raw === undefined || (typeof raw === "string" && !raw.trim()) ? 0 : parseCampusDateTime(raw);
  if (occurredAt === null) throw new HTTPException(400, { message: "Enter a valid occurrence date and time." });
  const parsed = publicFields.safeParse(previous ? {
     type: previous.type, title: previous.title, description: previous.description, category: previous.category,
     anonymous: previous.anonymous, zone: previous.zone, publicSubplace: previous.publicSubplace, locationDetail: previous.privateLocationDetail || previous.locationDetail,
     mapLatitude: previous.mapLatitude ?? undefined, mapLongitude: previous.mapLongitude ?? undefined, mapPrecision: previous.mapPrecision ?? undefined,
     mapRadiusMeters: previous.mapRadiusMeters ?? undefined, ...body,
   } : body);
  return { body, multipart, occurredAt, fields: parsed.success ? parsed.data : null };
}

function publicLocation(item: { zone: string; publicSubplace?: string; locationDetail?: string }): string {
  return [item.zone.trim(), item.publicSubplace?.trim(), item.locationDetail?.trim()].filter(Boolean).join(" · ") || "Location not specified";
}

function describePublicMatch(lost: Parameters<typeof describeMatch>[0], found: Parameters<typeof describeMatch>[1], reasons: string[]) {
  return describeMatch({ ...lost, locationDetail: "" }, { ...found, locationDetail: "" }, reasons);
}

function publicThumbnail(item: Pick<typeof items.$inferSelect, "id" | "publicImageUrl" | "updatedAt">) {
  return item.publicImageUrl?.startsWith(jpegPrefix)
    ? `/api/items/${encodeURIComponent(item.id)}/thumbnail?v=${item.updatedAt}`
    : item.publicImageUrl;
}

function publicGallery(item: Pick<typeof items.$inferSelect, "id" | "publicImageUrl" | "updatedAt">, photos: Pick<typeof itemPhotos.$inferSelect, "position" | "publicImageUrl">[]) {
  return [publicThumbnail(item), ...photos.map(photo => photo.publicImageUrl?.startsWith(jpegPrefix)
    ? `/api/items/${encodeURIComponent(item.id)}/photos/${photo.position}?v=${item.updatedAt}`
    : photo.publicImageUrl)].filter((url): url is string => Boolean(url));
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
async function saveExtraPhotos(tx: Transaction, id: string, photos: { publicImageUrl: string | null; privateImageUrl: string | null }[]) {
  await tx.delete(itemPhotos).where(eq(itemPhotos.itemId, id));
  if (photos.length > 1) await tx.insert(itemPhotos).values(photos.slice(1).map((photo, index) => ({ itemId: id, position: index + 1, ...photo })));
}

type PublicItemRow = Omit<typeof items.$inferSelect, "privateImageUrl" | "locationDetail" | "privateLocationDetail">
  & Partial<Pick<typeof items.$inferSelect, "locationDetail" | "privateLocationDetail">>
  & { reporterName?: string | null; reporterEmail?: string | null; reporterStudentId?: string | null };

export function sanitizePublicItem(item: PublicItemRow, viewerId?: string | null, viewerRole?: string) {
  const canSeePrivate = Boolean(viewerId && (viewerId === item.userId || viewerRole === "staff"));
  const exact = canSeePrivate ? (item.locationDetail || item.privateLocationDetail || "").trim() : "";
  const visibleLocation = { zone: item.zone, publicSubplace: item.publicSubplace, ...(canSeePrivate ? { locationDetail: exact } : {}) };
  return {
    id: item.id,
    ...reporterIdentity(item, viewerId, viewerRole),
    title: item.title,
    type: item.type,
    category: item.category,
    zone: item.zone,
    publicSubplace: item.publicSubplace,
    location: publicLocation(visibleLocation),
    description: item.description,
    custody: item.custody,
    sensitive: item.sensitive,
    publicImageUrl: publicThumbnail(item),
    visualType: item.visualType,
    step: item.step,
    status: item.status,
    occurredAt: item.occurredAt,
    mapLocation: item.mapLocationHidden ? null : publicMapLocation(item) ?? resolvePublicMapLocation(item),
    createdAt: item.createdAt,
    // Private verification answer is ONLY visible to the poster or campus staff
     ...(canSeePrivate ? {
       privateVerificationDetail: item.privateVerificationDetail,
       ...(exact ? { locationDetail: exact } : {}),
     } : {}),
  };
}

// UI labels describe existing evidence; they never alter the stored ranking.
function matchPresentation(lost: Parameters<typeof computeMatch>[0], found: Parameters<typeof computeMatch>[1], score: number) {
  const distinctive = computeMatch(lost, found).alertEvidence;
  const plainReasons = [
    "The public descriptions have details in common.",
    ...(lost.category && lost.category.toLowerCase() === found.category.toLowerCase() ? ["Both reports describe the same kind of item."] : []),
    ...(lost.zone && lost.zone.toLowerCase() === found.zone.toLowerCase() ? ["Both reports are from the same place."] : []),
    ...(lost.occurredAt && found.occurredAt && Math.abs(lost.occurredAt - found.occurredAt) < 172800000 ? ["The reported times are close together."] : []),
    ...(distinctive ? ["The reports share a distinctive public detail."] : []),
  ];
  return { distinctive, band: score < PUBLISHED_MATCH_SCORE ? "Weak" : distinctive ? "Strong lead" : "Possible match", plainReasons };
}

// GET /api/items (Live Feed + Hybrid Bilingual Semantic Search)
itemRoutes.get("/", async (c) => {
  const q = (c.req.query("q") || "").trim();
  const type = c.req.query("type") || "ALL";
  const category = c.req.query("category") || "ALL";
  const zone = c.req.query("zone") || "ALL";
  const sort = c.req.query("sort") === "oldest" ? "oldest" : "newest";
  const user = await getSessionUser(c);

  const filtered = await db.select(q ? reportColumns : feedColumns).from(items).leftJoin(users, eq(users.id, items.userId)).where(and(
    ne(items.status, "WITHDRAWN"),
    type === "ALL" ? undefined : eq(items.type, type),
    category === "ALL" ? undefined : eq(items.category, category),
    zone === "ALL" ? undefined : eq(items.zone, zone),
  )).orderBy(sort === "oldest" ? asc(items.createdAt) : desc(items.createdAt));

  if (q) {
    let embedding: ReturnType<typeof getEmbedding> | undefined;
    const queryEmbedding = () => embedding ??= getEmbedding(q);
    const scored = await Promise.all(
      filtered.map(async (item) => {
        const res = await scoreSearchQuery(q, { ...item, locationDetail: "" }, queryEmbedding);
        return { item, searchScore: res.score, searchReason: res.reason };
      })
    );

    const matched = scored
      .filter((x) => x.searchScore > 0)
      .sort((a, b) => b.searchScore - a.searchScore);

    return c.json({
      items: matched.map((x) => ({
        ...sanitizePublicItem(x.item, user?.id, user?.role),
        searchReason: x.searchReason,
      })),
    });
  }

  return c.json({
    items: filtered.map((item) => sanitizePublicItem(item, user?.id, user?.role)),
  });
});

// POST /api/items/preview-matches (Live AI Match Preview while typing)
itemRoutes.post("/preview-matches", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Sign in to preview matches." }, 401);
  const { fields, occurredAt } = await readReport(c);
  if (!fields) return c.json({ candidates: [] });
  const { type, title, description, category, zone, locationDetail } = fields;
  if ((type !== "LOST" && type !== "FOUND") || (!title && !description)) return c.json({ candidates: [] });
  const oppositeType = type === "LOST" ? "FOUND" : "LOST";
  const candidates = await db.select({ ...matchColumns, anonymous: items.anonymous, ...reporterFields, publicImageUrl: reportColumns.publicImageUrl, updatedAt: items.updatedAt, sensitive: items.sensitive })
    .from(items).leftJoin(users, eq(users.id, items.userId)).where(and(eq(items.type, oppositeType), ne(items.status, "RETURNED"), ne(items.status, "WITHDRAWN")));

  const draftEmbedding = candidates.some((i) => i.embeddingJson) ? await getEmbedding(buildItemText(fields)) : null;
  const draftItem = {
    title,
    description,
    category,
    zone,
    locationDetail,
    occurredAt,
    embedding: draftEmbedding,
  };

  const ranked = candidates
    .map((candidate) => ({ candidate, ...computeMatch(draftItem, candidate) }))
    .filter((x) => x.score >= 42)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ candidate, score, reasons }) => ({
      ...reporterIdentity(candidate, user.id, user.role),
      id: candidate.id, title: candidate.title, type: candidate.type, category: candidate.category, zone: candidate.zone,
      publicSubplace: candidate.publicSubplace,
      location: publicLocation({ zone: candidate.zone, publicSubplace: candidate.publicSubplace }), createdAt: candidate.createdAt, score,
      publicImageUrl: publicThumbnail(candidate), sensitive: candidate.sensitive,
      ...describePublicMatch(type === "LOST" ? draftItem : candidate, type === "FOUND" ? draftItem : candidate, reasons),
      ...matchPresentation(type === "LOST" ? draftItem : candidate, type === "FOUND" ? draftItem : candidate, score),
    }));

  return c.json({ candidates: ranked });
});

// GET /api/items/matches (AI Match Suggestions Dashboard)
itemRoutes.get("/matches", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Sign in to view matches." }, 401);
  const allMatches = await db.select().from(matches).where(gte(matches.score, PUBLISHED_MATCH_SCORE)).orderBy(desc(matches.score));
  const allItems = await db.select(reportColumns).from(items).leftJoin(users, eq(users.id, items.userId));
  const itemMap = new Map(allItems.map((i) => [i.id, i]));
  const personalDismissals = await db.select().from(matchDismissals).where(eq(matchDismissals.userId, user.id));
  const dismissedIds = new Set(personalDismissals.map((dismissal) => dismissal.matchId));

  const hydrated = allMatches
    .filter((m) => !dismissedIds.has(m.id))
    .map((m) => {
      const lost = itemMap.get(m.lostItemId);
      const found = itemMap.get(m.foundItemId);
      if (!lost || !found || ["RETURNED", "WITHDRAWN"].includes(lost.status) || ["RETURNED", "WITHDRAWN"].includes(found.status)) return null;
      if (user.role !== "staff" && lost.userId !== user.id && found.userId !== user.id) return null;
      return {
        id: m.id,
        score: m.score,
        ...describePublicMatch(lost, found, JSON.parse(m.reasonsJson) as string[]),
        ...matchPresentation(lost, found, m.score),
        lostReport: { ...sanitizePublicItem(lost), ...reporterIdentity(lost, user.id, user.role) },
        foundCandidate: { ...sanitizePublicItem(found), ...reporterIdentity(found, user.id, user.role) },
      };
    })
    .filter(Boolean);

  return c.json({ matches: hydrated });
});

// PATCH /api/items/matches/:id/dismiss
itemRoutes.patch("/matches/:id/dismiss", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Sign in to dismiss a suggestion for your account." }, 401);
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => ({}));
  const parsed = z.object({ dismissed: z.boolean().optional().default(true) }).safeParse(body);
  if (!parsed.success) return c.json({ error: "Invalid dismissal value." }, 400);
  const [match] = await db.select().from(matches).where(eq(matches.id, id));
  if (!match) return c.json({ error: "Match not found." }, 404);
  const pair = await db.select({ userId: items.userId }).from(items).where(or(eq(items.id, match.lostItemId), eq(items.id, match.foundItemId)));
  if (user.role !== "staff" && !pair.some((item) => item.userId === user.id)) return c.json({ error: "You can only update possible matches for your own reports." }, 403);
  const dismissed = parsed.data.dismissed;
  if (dismissed) {
    await db.insert(matchDismissals).values({ matchId: id, userId: user.id }).onConflictDoNothing();
  } else {
    await db.delete(matchDismissals).where(and(eq(matchDismissals.matchId, id), eq(matchDismissals.userId, user.id)));
  }
  return c.json({ ok: true, id, dismissed });
});

// POST /api/items/matches/rescore (Explicit refresh; no polling, no alert replay)
itemRoutes.post("/matches/rescore", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Sign in to refresh match scores." }, 401);

  const updated = await db.transaction(async (tx) => {
    const allMatches = await tx.select().from(matches);
    const itemMap = new Map((await tx.select({ ...matchColumns, userId: items.userId }).from(items)).map((item) => [item.id, item]));
    let count = 0;
    for (const match of allMatches) {
      const lost = itemMap.get(match.lostItemId);
      const found = itemMap.get(match.foundItemId);
      if (!lost || !found || ["RETURNED", "WITHDRAWN"].includes(lost.status) || ["RETURNED", "WITHDRAWN"].includes(found.status)) continue;
      if (user.role !== "staff" && lost.userId !== user.id && found.userId !== user.id) continue;
      const result = computeMatch(lost, found);
      await tx.update(matches).set({ score: result.score, reasonsJson: JSON.stringify(result.reasons) }).where(eq(matches.id, match.id));
      count++;
    }
    return count;
  });
  return c.json({ ok: true, updated });
});

// Verification questions are available only when an authenticated claimant asks.
itemRoutes.get("/:id/claim-question", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Sign in to start an ownership claim." }, 401);
  const [item] = await db.select({ type: items.type, status: items.status, verifyPrompt: items.verifyPrompt })
    .from(items).where(eq(items.id, c.req.param("id")));
  if (!item) return c.json({ error: "This report could not be found." }, 404);
  if (item.type !== "FOUND" || ["RETURNED", "WITHDRAWN"].includes(item.status)) return c.json({ error: "This report is not accepting ownership claims." }, 409);
  return c.json({ question: item.verifyPrompt || "What private detail would help the finder recognise your item?" });
});

itemRoutes.get("/:id/thumbnail", async (c) => {
  const [row] = await db.select({ jpeg: items.publicImageUrl }).from(items).where(eq(items.id, c.req.param("id")));
  if (!row?.jpeg?.startsWith(jpegPrefix)) return c.notFound();
  return c.body(Buffer.from(row.jpeg.slice(jpegPrefix.length), "base64"), 200, { "Content-Type": "image/jpeg" });
});

itemRoutes.get("/:id/photos/:position", async (c) => {
  const position = c.req.param("position");
  if (!/^[1-4]$/.test(position)) return c.notFound();
  const [row] = await db.select({ jpeg: itemPhotos.publicImageUrl }).from(itemPhotos)
    .where(and(eq(itemPhotos.itemId, c.req.param("id")), eq(itemPhotos.position, Number(position))));
  if (!row?.jpeg?.startsWith(jpegPrefix)) return c.notFound();
  return c.body(Buffer.from(row.jpeg.slice(jpegPrefix.length), "base64"), 200, { "Content-Type": "image/jpeg" });
});

// Exact location is private to the report owner and campus staff.
itemRoutes.get("/:id/private-location", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Sign in to view the exact location." }, 401);
  const [item] = await db.select().from(items).where(eq(items.id, c.req.param("id")));
  if (!item) return c.json({ error: "Item not found" }, 404);
  if (!can(user, "report.readPrivate", { ownerId: item.userId })) {
    return c.json({ error: "You do not have access to the exact location." }, 403);
  }
  return c.json(privateLocation(item, user));
});

// PATCH /api/items/:id (Owner edit window)
itemRoutes.patch("/:id", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Sign in to edit this report." }, 401);
  const id = c.req.param("id");
  const [item] = await db.select().from(items).where(eq(items.id, id));
  if (!item) return c.json({ error: "Item not found" }, 404);

  const [[claim]] = await Promise.all([
    db.select({ id: claims.id }).from(claims)
      .where(or(eq(claims.itemId, id), eq(claims.lostItemId, id))).limit(1),
  ]);
  assertReportEditable(item, user.id, Boolean(claim), config.reportEditWindowHours);

  const { body, multipart, occurredAt, fields } = await readReport(c, item);
  const conflict = "The report revision does not match. Refresh the report and review your changes before saving again.";
  const revision = body.expectedUpdatedAt;
  if (revision !== undefined && revision !== item.updatedAt && revision !== String(item.updatedAt)) {
    return c.json({ error: conflict }, 409);
  }
  if (!fields) return c.json({ error: "Invalid public report fields." }, 400);
  const { title, description, category, zone, publicSubplace, locationDetail } = fields;
  const mapInputProvided = ["mapLatitude", "mapLongitude", "mapPrecision", "mapRadiusMeters"].some(key => Object.hasOwn(body, key));
  const mapLocation = normalizeMapLocation(mapInputProvided ? fields : {}, item, body.mapClear === true || String(body.mapClear || "") === "true");
  if (title.length < 2) return c.json({ error: "Item title is required." }, 400);
  const photos = multipart ? uploadedPhotos(body.photo) : [];
  const custody = String(body.custody ?? item.custody).toUpperCase() === "DESK" ? "DESK" : "FINDER";
  const privateVerificationDetail = String(body.privateVerificationDetail ?? item.privateVerificationDetail).trim();
  const requestedSensitive = (body.sensitive === undefined ? item.sensitive : multipart ? body.sensitive === "true" : Boolean(body.sensitive)) || ["id card", "nid", "bank card"].includes(category.toLowerCase());
  const sensitive = photos.length ? requestedSensitive : item.sensitive || requestedSensitive;
  const extras = await db.select().from(itemPhotos).where(eq(itemPhotos.itemId, id)).orderBy(asc(itemPhotos.position));
  const existingGallery = [item, ...extras].map(({ publicImageUrl, privateImageUrl }) => ({ publicImageUrl, privateImageUrl }));
  const media = await prepareEditGallery(existingGallery, photos, item.sensitive, sensitive);
  let persisted = false;
  try {
    const embedding = await getEmbedding(buildItemText({ title, description, category, zone }));
      const result = await db.transaction(async (tx) => {
      const now = Date.now();
      const write = await tx.update(items).set({
        title, description, category, zone, publicSubplace, locationDetail, privateLocationDetail: locationDetail, ...mapLocation, custody,
        privateVerificationDetail, sensitive, anonymous: fields.anonymous, occurredAt, visualType: visualMap[category] || "generic",
        embeddingJson: embedding ? JSON.stringify(embedding) : null, updatedAt: Math.max(now, item.updatedAt + 1),
        ...(media ? media[0] : {}),
      }).where(and(eq(items.id, id), eq(items.updatedAt, item.updatedAt)));
      if (write.rowsAffected !== 1) throw new HTTPException(409, { message: conflict });
      if (media) await saveExtraPhotos(tx, id, media);
      const [afterWrite] = await tx.select().from(items).where(eq(items.id, id));
      const [freshClaim] = await tx.select({ id: claims.id }).from(claims)
        .where(or(eq(claims.itemId, id), eq(claims.lostItemId, id))).limit(1);
      assertReportEditable(afterWrite, user.id, Boolean(freshClaim), config.reportEditWindowHours);
      const matchesUpdated = await reconcileMatchesForItem(tx, afterWrite, embedding, now);
      const step = matchesUpdated > 0 ? 2 : 1;
      await tx.update(items).set({ step }).where(eq(items.id, id));
      return {
        item: { ...sanitizePublicItem({ ...afterWrite, step, reporterName: user.name, reporterEmail: user.email, reporterStudentId: user.studentId }, user.id, user.role),
          publicImageUrls: publicGallery(afterWrite, media ? media.slice(1).map((photo, index) => ({ ...photo, position: index + 1 })) : extras), editedAt: afterWrite.updatedAt },
        matchesUpdated,
      };
    });
    persisted = true;
    if (media) disposeOldGallery(existingGallery, media);
    return c.json({ ok: true, ...result });
  } catch (error) {
    if (media && !persisted) disposeOldGallery(media, existingGallery);
    throw error;
  }
});

// GET /api/items/:id
itemRoutes.get("/:id", async (c) => {
  const id = c.req.param("id");
  const user = await getSessionUser(c);
  const [item] = await db.select({ ...getTableColumns(items), ...reporterFields }).from(items).leftJoin(users, eq(users.id, items.userId)).where(eq(items.id, id));
  if (!item) return c.json({ error: "Item not found" }, 404);
  const extras = await db.select({ position: itemPhotos.position, publicImageUrl: itemPhotos.publicImageUrl })
    .from(itemPhotos).where(eq(itemPhotos.itemId, id)).orderBy(asc(itemPhotos.position));
  const [[claim]] = await Promise.all([
    db.select({ id: claims.id }).from(claims)
      .where(or(eq(claims.itemId, id), eq(claims.lostItemId, id))).limit(1),
  ]);
  return c.json({
    item: {
      ...sanitizePublicItem(item, user?.id, user?.role),
      publicImageUrls: publicGallery(item, extras),
      canEdit: isReportEditable(item, user?.id ?? null, Boolean(claim), config.reportEditWindowHours),
      editDeadline: reportEditDeadline(item.createdAt, config.reportEditWindowHours),
      editedAt: item.updatedAt || null,
    },
  });
});

// POST /api/items (Create report; Found reports require a photo)
itemRoutes.post("/", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Sign in to publish a report." }, 401);

  const { body, multipart, occurredAt, fields } = await readReport(c);
  if (!fields) return c.json({ error: "Invalid public report fields." }, 400);
  const { title, description, category, zone, publicSubplace, locationDetail } = fields;
  const mapLocation = normalizeMapLocation(fields, undefined, String(body.mapClear || "") === "true");
  if (title.length < 2) return c.json({ error: "Item title is required." }, 400);
  const type = fields.type.toUpperCase() === "FOUND" ? "FOUND" : "LOST";
  const privateVerificationDetail = String(body.privateVerificationDetail || "").trim();
  const verifyPrompt = String(body.verifyPrompt || "").trim();
  const custody = String(body.custody || "").toUpperCase() === "DESK" ? "DESK" : "FINDER";
  const sensitive = (multipart ? body.sensitive === "true" : Boolean(body.sensitive)) || ["id card", "nid", "bank card"].includes(category.toLowerCase());
  const photos = multipart ? uploadedPhotos(body.photo) : [];
  if (type === "FOUND" && !photos.length) return c.json({ error: "Choose a non-empty photo of the found item before publishing." }, 400);
  const processed = await processUploadedImages(photos, sensitive);
  let persisted = false;
  try {

  const id = `CF-${crypto.randomUUID()}`;
  const now = Date.now();
  const embedding = await getEmbedding(
    buildItemText({ title, description, category, zone })
  );

  const newItem = {
    id,
    userId: user.id,
    anonymous: fields.anonymous,
    title,
    type,
    category,
     zone,
     publicSubplace,
     ...mapLocation,
     locationDetail,
     privateLocationDetail: locationDetail,
     description: description || "No additional public details provided.",
    privateVerificationDetail,
    verifyPrompt:
      verifyPrompt || "Provide a private identifying detail that only the true owner would know.",
    custody,
    sensitive,
    publicImageUrl: processed[0]?.publicImageUrl ?? null,
    privateImageUrl: processed[0]?.privateImageUrl ?? null,
    visualType: visualMap[category] || "generic",
    embeddingJson: embedding ? JSON.stringify(embedding) : null,
    step: 1,
    status: "OPEN",
    occurredAt,
    createdAt: now,
    updatedAt: 0,
  };

  const result = await db.transaction(async (tx) => {
    await tx.insert(items).values(newItem);
    await saveExtraPhotos(tx, id, processed);
    await tx.insert(notifications).values({ id: `notif-${crypto.randomUUID()}`, userId: user.id, title: "Report published",
      message: `Your ${type.toLowerCase()} report “${title}” is now available for the community to find.`, itemId: id, read: false, createdAt: now });
    const oppositeType = type === "LOST" ? "FOUND" : "LOST";
    const candidates = await tx.select(matchColumns).from(items).where(and(eq(items.type, oppositeType), ne(items.status, "RETURNED"), ne(items.status, "WITHDRAWN")));
    const scoreInput = { ...fields, occurredAt, embedding };
    const comparisons = candidates.map((candidate) => ({ candidate, ...computeMatch(scoreInput, candidate) }));
    let bestMatchScore = 0;
    for (const { candidate, score, reasons } of comparisons) {
      if (score < PUBLISHED_MATCH_SCORE) continue;
      const lost = type === "LOST" ? newItem : candidate;
      const found = type === "FOUND" ? newItem : candidate;
      bestMatchScore = Math.max(bestMatchScore, score);
      await tx.insert(matches).values({ id: `M-${crypto.randomUUID()}`, lostItemId: lost.id, foundItemId: found.id,
        score, reasonsJson: JSON.stringify(reasons), dismissed: false, createdAt: now });
      if (newItem.step < 2) {
        await tx.update(items).set({ step: 2 }).where(eq(items.id, newItem.id));
        newItem.step = 2;
      }
      if (candidate.step < 2) await tx.update(items).set({ step: 2 }).where(eq(items.id, candidate.id));
    }

    const top = selectAlertCandidate(comparisons);
    if (top && top.candidate.status === "OPEN" && top.candidate.userId !== user.id) {
      const lost = type === "LOST" ? newItem : top.candidate;
      const found = type === "FOUND" ? newItem : top.candidate;
      const [lostOwner] = await tx.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, lost.userId));
      if (lostOwner) {
        const label = "Possible match";
        const message = `Your lost report "${lost.title}" is similar to "${found.title}". This ranking is not proof of ownership. Review it: ${config.appUrl}/#matches`;
        await tx.insert(notifications).values({ id: `notif-${crypto.randomUUID()}`, userId: lostOwner.id,
          title: label, message, itemId: found.id, read: false, createdAt: now });
        return { bestMatchScore, alert: { email: lostOwner.email, title: `[CampusFind] ${label} for "${lost.title}"`, message } };
      }
    }
    return { bestMatchScore, alert: null };
  });
   persisted = true;
   await evaluateWatchersForReport(id);
   if (result.alert) await sendAlertEmail(result.alert.email, result.alert.title, result.alert.message);

  return c.json(
    {
      item: { ...sanitizePublicItem({ ...newItem, reporterName: user.name, reporterEmail: user.email, reporterStudentId: user.studentId }, user.id, user.role),
        publicImageUrls: publicGallery(newItem, processed.slice(1).map((photo, index) => ({ ...photo, position: index + 1 }))) },
      matchesCreated: result.bestMatchScore >= PUBLISHED_MATCH_SCORE,
      bestMatchScore: result.bestMatchScore,
    },
    201
  );
  } catch (error) {
    if (!persisted) processed.forEach(cleanupUploadedImage);
    throw error;
  }
});
