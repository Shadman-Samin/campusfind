import { and, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { db } from "../db";
import { items, savedSearches, watchlists } from "../db/schema";
import { getSessionUser } from "../services/auth";
import { addWatchlistEntry, canonicalizeSavedSearch, createSavedSearch } from "../services/watchlists";

export const watchlistRoutes = new Hono();
const searchInput = z.object({ name: z.string().trim().max(80).optional(), q: z.string().max(120).optional(), type: z.enum(["ALL", "LOST", "FOUND"]).optional(), category: z.string().max(80).optional(), zone: z.string().max(120).optional(), colour: z.string().trim().max(80).optional(), since: z.union([z.literal(''), z.iso.date()]).optional(), sort: z.enum(["newest", "oldest"]).optional(), timeWindowDays: z.number().int().positive().max(365).nullable().optional() });

async function user(c: Parameters<typeof getSessionUser>[0]) {
  return getSessionUser(c);
}

watchlistRoutes.get("/", async (c) => {
  const current = await user(c);
  if (!current) return c.json({ error: "Unauthorized" }, 401);
  const searches = await db.select().from(savedSearches).where(eq(savedSearches.userId, current.id)).orderBy(desc(savedSearches.updatedAt));
  const watched = await db.select({ id: watchlists.id, itemId: watchlists.itemId, active: watchlists.active, updatedAt: watchlists.updatedAt, title: items.title, type: items.type, zone: items.zone }).from(watchlists).innerJoin(items, eq(items.id, watchlists.itemId)).where(eq(watchlists.userId, current.id)).orderBy(desc(watchlists.updatedAt));
  return c.json({ searches, watchlists: watched });
});

watchlistRoutes.post("/searches", async (c) => {
  const current = await user(c);
  if (!current) return c.json({ error: "Unauthorized" }, 401);
  const parsed = searchInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid saved search." }, 400);
  const created = await createSavedSearch(current.id, parsed.data);
  if (!created) return c.json({ error: "An equivalent saved search already exists." }, 409);
  return c.json({ search: created }, 201);
});

watchlistRoutes.patch("/searches/:id", async (c) => {
  const current = await user(c);
  if (!current) return c.json({ error: "Unauthorized" }, 401);
  const parsed = z.object({ active: z.boolean().optional(), name: z.string().trim().min(1).max(80).optional() }).safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid saved search update." }, 400);
  const [row] = await db.update(savedSearches).set({ ...parsed.data, updatedAt: Date.now() }).where(and(eq(savedSearches.id, c.req.param("id")), eq(savedSearches.userId, current.id))).returning();
  return row ? c.json({ search: row }) : c.json({ error: "Saved search not found." }, 404);
});

watchlistRoutes.delete("/searches/:id", async (c) => {
  const current = await user(c);
  if (!current) return c.json({ error: "Unauthorized" }, 401);
  await db.delete(savedSearches).where(and(eq(savedSearches.id, c.req.param("id")), eq(savedSearches.userId, current.id)));
  return c.json({ ok: true });
});

watchlistRoutes.post("/items/:itemId", async (c) => {
  const current = await user(c);
  if (!current) return c.json({ error: "Unauthorized" }, 401);
  const result = await addWatchlistEntry(current.id, c.req.param("itemId"));
  if ("error" in result) return c.json({ error: result.error }, result.error === "Item not found." ? 404 : 400);
  return c.json({ watchlist: result.entry }, 201);
});

watchlistRoutes.patch("/items/:itemId", async (c) => {
  const current = await user(c);
  if (!current) return c.json({ error: "Unauthorized" }, 401);
  const parsed = z.object({ active: z.boolean() }).safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid watchlist update." }, 400);
  const [row] = await db.update(watchlists).set({ active: parsed.data.active, updatedAt: Date.now() }).where(and(eq(watchlists.itemId, c.req.param("itemId")), eq(watchlists.userId, current.id))).returning();
  return row ? c.json({ watchlist: row }) : c.json({ error: "Watchlist entry not found." }, 404);
});

watchlistRoutes.delete("/items/:itemId", async (c) => {
  const current = await user(c);
  if (!current) return c.json({ error: "Unauthorized" }, 401);
  await db.delete(watchlists).where(and(eq(watchlists.itemId, c.req.param("itemId")), eq(watchlists.userId, current.id)));
  return c.json({ ok: true });
});

export { canonicalizeSavedSearch };
