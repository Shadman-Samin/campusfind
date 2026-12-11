import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "../db";
import { items, savedSearches, watchlists } from "../db/schema";
import { canonicalKey } from "../domain/authorization";
import { emitNotificationEvent } from "./notification-events";

export type SavedSearchInput = {
  name?: string;
  q?: string;
  type?: string;
  category?: string;
  zone?: string;
  colour?: string;
  since?: string;
  sort?: string;
  timeWindowDays?: number | null;
};

export type CanonicalSavedSearch = {
  name: string;
  q: string;
  type: "ALL" | "LOST" | "FOUND";
  category: string;
  zone: string;
  colour: string;
  since: string;
  sort: "newest" | "oldest";
  timeWindowDays: number | null;
};

function normalize(value: unknown) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

export function canonicalizeSavedSearch(input: SavedSearchInput): CanonicalSavedSearch {
  const type = normalize(input.type).toUpperCase();
  const sort = normalize(input.sort).toLowerCase();
  const days = Number(input.timeWindowDays);
  return {
    name: normalize(input.name) || "Campus search",
    q: normalize(input.q).toLowerCase(),
    type: type === "LOST" || type === "FOUND" ? type : "ALL",
    category: normalize(input.category),
    zone: normalize(input.zone),
    colour: normalize(input.colour).toLowerCase(),
    since: /^\d{4}-\d{2}-\d{2}$/.test(input.since || '') ? input.since! : '',
    sort: sort === "oldest" ? "oldest" : "newest",
    timeWindowDays: Number.isInteger(days) && days > 0 && days <= 365 ? days : null,
  };
}

function queryHash(query: CanonicalSavedSearch) {
  return crypto.createHash("sha256").update(JSON.stringify({ q: query.q, type: query.type, category: query.category, zone: query.zone, sort: query.sort, timeWindowDays: query.timeWindowDays,
    ...(query.colour ? { colour: query.colour } : {}), ...(query.since ? { since: query.since } : {}) })).digest("hex");
}

export function matchesSavedSearch(item: { type: string; title: string; description: string; category: string; zone: string; publicSubplace?: string; occurredAt: number; createdAt?: number }, query: CanonicalSavedSearch, now = Date.now()) {
  if (query.type !== "ALL" && item.type !== query.type) return false;
  if (query.category && item.category !== query.category) return false;
  if (query.zone && item.zone !== query.zone) return false;
  if (query.timeWindowDays && item.occurredAt > 0 && item.occurredAt < now - query.timeWindowDays * 86400000) return false;
  if (query.colour && !`${item.title} ${item.description}`.toLowerCase().includes(query.colour)) return false;
  if (query.since && (item.occurredAt || item.createdAt || 0) < Date.parse(query.since + 'T00:00:00+06:00')) return false;
  if (!query.q) return true;
  const haystack = `${item.title} ${item.description} ${item.category} ${item.zone} ${item.publicSubplace || ""}`.toLowerCase();
  return query.q.split(/\s+/).every((token) => haystack.includes(token));
}

export async function createSavedSearch(userId: string, input: SavedSearchInput) {
  const query = canonicalizeSavedSearch(input);
  const hash = queryHash(query);
  const now = Date.now();
  const id = `search-${crypto.randomUUID()}`;
  const inserted = await db.insert(savedSearches).values({ id, userId, name: query.name, queryJson: JSON.stringify(query), queryHash: hash, active: true, createdAt: now, updatedAt: now }).onConflictDoNothing().returning();
  return inserted[0] ?? null;
}

export async function addWatchlistEntry(userId: string, itemId: string) {
  const [item] = await db.select({ id: items.id, title: items.title, userId: items.userId, type: items.type }).from(items).where(eq(items.id, itemId));
  if (!item) return { error: "Item not found." as const };
  if (item.userId === userId) return { error: "You cannot watch your own report." as const };
  const now = Date.now();
  const id = `watch-${crypto.randomUUID()}`;
  const inserted = await db.insert(watchlists).values({ id, userId, itemId, active: true, createdAt: now, updatedAt: now }).onConflictDoNothing().returning();
  if (!inserted.length) {
    await db.update(watchlists).set({ active: true, updatedAt: now }).where(and(eq(watchlists.userId, userId), eq(watchlists.itemId, itemId)));
  }
  await emitNotificationEvent(db, {
    recipientId: userId,
    type: "WATCHLIST_MATCH",
    aggregateType: "item",
    aggregateId: item.id,
    dedupeKey: canonicalKey(["watchlist", userId, item.id, "initial"]),
    payload: { title: "Report saved to watchlist", message: `You are now watching “${item.title}”. New updates will appear in your inbox.`, itemId: item.id },
  });
  return { entry: inserted[0] ?? (await db.select().from(watchlists).where(and(eq(watchlists.userId, userId), eq(watchlists.itemId, itemId))))[0] };
}

export async function evaluateWatchersForReport(reportId: string) {
  const [item] = await db.select({ id: items.id, userId: items.userId, title: items.title, type: items.type, category: items.category, zone: items.zone, publicSubplace: items.publicSubplace, description: items.description, occurredAt: items.occurredAt, updatedAt: items.updatedAt, createdAt: items.createdAt }).from(items).where(eq(items.id, reportId));
  if (!item) return { notified: 0 };
  const searches = await db.select().from(savedSearches).where(eq(savedSearches.active, true));
  let notified = 0;
  for (const search of searches) {
    if (search.userId === item.userId) continue;
    let query: CanonicalSavedSearch;
    try { query = JSON.parse(search.queryJson) as CanonicalSavedSearch; } catch { continue; }
    if (!matchesSavedSearch(item, query)) continue;
    const result = await emitNotificationEvent(db, {
      recipientId: search.userId,
      type: "WATCHLIST_MATCH",
      aggregateType: "saved_search",
      aggregateId: search.id,
      dedupeKey: canonicalKey(["saved-search", search.id, item.id, String(item.updatedAt || item.createdAt)]),
      payload: { title: "Saved search found a report", message: `“${item.title}” matches your saved campus search. Review the public details.`, itemId: item.id },
    });
    if (result.created) notified++;
  }
  const watches = await db.select().from(watchlists).where(and(eq(watchlists.itemId, item.id), eq(watchlists.active, true)));
  for (const watch of watches) {
    if (watch.userId === item.userId) continue;
    const result = await emitNotificationEvent(db, {
      recipientId: watch.userId,
      type: "WATCHLIST_MATCH",
      aggregateType: "item",
      aggregateId: item.id,
      dedupeKey: canonicalKey(["watchlist", watch.userId, item.id, String(item.updatedAt || item.createdAt)]),
      payload: { title: "Watched report updated", message: `The watched report “${item.title}” has a new update.`, itemId: item.id },
    });
    if (result.created) notified++;
  }
  return { notified };
}
