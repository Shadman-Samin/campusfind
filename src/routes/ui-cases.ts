/** Small additions keep coordination on the campus recovery case.
 * Claim messages and problems are private to participants and the staff desk.
 * Sightings contain only public details; withdrawing never deletes history.
 */
import { randomUUID } from "node:crypto";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { client, db } from "../db";
import { claims, items, notifications } from "../db/schema";
import { getSessionUser } from "../services/auth";

export const uiCaseRoutes = new Hono();
let ready: Promise<unknown> | undefined;
uiCaseRoutes.use("*", async (_c, next) => {
  ready ??= client.execute(`CREATE TABLE IF NOT EXISTS ui_case_notes (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL, item_id TEXT REFERENCES items(id),
    claim_id TEXT REFERENCES claims(id), actor_id TEXT NOT NULL REFERENCES users(id),
    text TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'open', created_at INTEGER NOT NULL)`)
    .catch(error => { ready = undefined; throw error; });
  await ready;
  await next();
});
const protect = (value: string) => value.replace(/[০-৯]/g, c => String(c.charCodeAt(0) - 0x09e6))
  .replace(/(?:\+?\d[\d ()-]{7,}\d)|(?:[\w.+-]+@[\w.-]+\.[a-z]{2,})/gi, "[contact detail protected]");
async function signedIn(c: Context) {
  const user = await getSessionUser(c);
  if (!user) throw new HTTPException(401, { message: "Sign in to continue." });
  return user;
}
async function caseFor(c: Context) {
  const user = await signedIn(c);
  const [claim] = await db.select().from(claims).where(eq(claims.id, c.req.param("id")!));
  if (!claim) throw new HTTPException(404, { message: "This recovery case could not be found." });
  const [item] = await db.select().from(items).where(eq(items.id, claim.itemId));
  if (!item || user.role !== "staff" && user.id !== claim.claimantId && user.id !== item.userId)
    throw new HTTPException(403, { message: "Only the people in this recovery case and the campus desk can open it." });
  return { user, claim, item };
}
async function noteText(c: Context) {
  const input = z.object({ text: z.string().trim().min(3).max(1000) }).safeParse(await c.req.json().catch(() => null));
  if (!input.success) throw new HTTPException(400, { message: "Write between 3 and 1000 characters, then try again." });
  return protect(input.data.text);
}
async function addNote(kind: string, itemId: string, claimId: string | null, actorId: string, text: string) {
  const id = `note-${randomUUID()}`, createdAt = Date.now();
  await client.execute({ sql: "INSERT INTO ui_case_notes(id,kind,item_id,claim_id,actor_id,text,created_at) VALUES(?,?,?,?,?,?,?)",
    args: [id, kind, itemId, claimId, actorId, text, createdAt] });
  return { id, text, createdAt };
}

uiCaseRoutes.get("/claims/:id/messages", async (c) => {
  const { user, claim } = await caseFor(c);
  const rows = (await client.execute({ sql: "SELECT id,actor_id,text,created_at FROM ui_case_notes WHERE claim_id=? AND kind='message' ORDER BY created_at,id", args: [claim.id] })).rows;
  return c.json({ messages: rows.map(row => ({ id: row.id, mine: row.actor_id === user.id, text: row.text, createdAt: row.created_at })) });
});
uiCaseRoutes.post("/claims/:id/messages", async (c) => {
  const { user, claim, item } = await caseFor(c);
  if (!["PENDING", "APPROVED"].includes(claim.status)) return c.json({ error: "This conversation is closed. Ask the campus desk if you need help." }, 409);
  const message = await addNote("message", item.id, claim.id, user.id, await noteText(c));
  return c.json({ message: { ...message, mine: true } }, 201);
});
uiCaseRoutes.post("/claims/:id/problem", async (c) => {
  const { user, claim, item } = await caseFor(c);
  const problem = await addNote("problem", item.id, claim.id, user.id, await noteText(c));
  return c.json({ problem, message: "The campus desk can now review your concern." }, 201);
});
uiCaseRoutes.get("/problems", async (c) => {
  const user = await signedIn(c);
  if (user.role !== "staff") return c.json({ error: "Only the campus desk can open the review queue." }, 403);
  const problems = (await client.execute("SELECT n.id,n.claim_id AS claimId,n.item_id AS itemId,n.text,n.state,n.created_at AS createdAt,i.title FROM ui_case_notes n JOIN items i ON i.id=n.item_id WHERE kind='problem' ORDER BY n.created_at DESC,n.id")).rows;
  return c.json({ problems });
});
uiCaseRoutes.post("/problems/:id/resolve", async (c) => {
  const user = await signedIn(c);
  if (user.role !== "staff") return c.json({ error: "Only the campus desk can close a concern." }, 403);
  const result = await client.execute({ sql: "UPDATE ui_case_notes SET state='resolved' WHERE id=? AND kind='problem'", args: [c.req.param("id")] });
  if (!result.rowsAffected) return c.json({ error: "This concern could not be found." }, 404);
  return c.json({ ok: true });
});
uiCaseRoutes.get("/items/:id/sightings", async (c) => {
  const [item] = await db.select({ id: items.id }).from(items).where(eq(items.id, c.req.param("id")));
  if (!item) return c.json({ error: "This report could not be found." }, 404);
  const sightings = (await client.execute({ sql: "SELECT id,text,created_at AS createdAt FROM ui_case_notes WHERE item_id=? AND kind='sighting' ORDER BY created_at DESC,id", args: [item.id] })).rows;
  return c.json({ sightings });
});
uiCaseRoutes.post("/items/:id/sightings", async (c) => {
  const user = await signedIn(c);
  const [item] = await db.select().from(items).where(eq(items.id, c.req.param("id")));
  if (!item) return c.json({ error: "This report could not be found." }, 404);
  if (item.type !== "LOST" || item.status !== "OPEN") return c.json({ error: "This report is no longer accepting sightings." }, 409);
  const sighting = await addNote("sighting", item.id, null, user.id, await noteText(c));
  await db.insert(notifications).values({ id: `notif-${randomUUID()}`, userId: item.userId, title: "New sighting", message: `Someone shared a public sighting of “${item.title}”.`, itemId: item.id, createdAt: Date.now(), read: false });
  return c.json({ sighting }, 201);
});
uiCaseRoutes.post("/items/:id/withdraw", async (c) => {
  const user = await signedIn(c);
  const id = c.req.param("id");
  await db.transaction(async tx => {
    const [item] = await tx.select().from(items).where(eq(items.id, id));
    if (!item) throw new HTTPException(404, { message: "This report could not be found." });
    if (item.userId !== user.id) throw new HTTPException(403, { message: "Only the reporter can withdraw this report." });
    if (item.status === "WITHDRAWN") return;
    if (item.status !== "OPEN") throw new HTTPException(409, { message: "This report has an active recovery. Ask the campus desk for help." });
    const active = await tx.select({ id: claims.id }).from(claims).where(and(inArray(claims.status, ["PENDING", "APPROVED", "COMPLETED"]), or(eq(claims.itemId, id), eq(claims.lostItemId, id))));
    if (active.length) throw new HTTPException(409, { message: "An ownership claim is active. Ask the campus desk before withdrawing." });
    await tx.update(items).set({ status: "WITHDRAWN", updatedAt: Math.max(Date.now(), item.updatedAt + 1) }).where(eq(items.id, id));
  });
  return c.json({ ok: true });
});

uiCaseRoutes.get("/custody", async (c) => {
  const user = await signedIn(c);
  if (user.role !== "staff") return c.json({ error: "Only the campus desk can open the safe keeping register." }, 403);
  const reports = await db.select({ id: items.id, type: items.type, title: items.title, category: items.category, zone: items.zone, custody: items.custody, status: items.status }).from(items);
  const notes = (await client.execute("SELECT item_id,state,created_at FROM ui_case_notes WHERE kind='custody' ORDER BY created_at DESC,id DESC")).rows;
  return c.json({ custody: reports.filter(item => item.type !== "LOST" && item.status !== "WITHDRAWN").map(item => ({ ...item,
    state: notes.find(note => note.item_id === item.id)?.state || (item.custody === "DESK" ? "stored" : "finder") })) });
});
uiCaseRoutes.post("/items/:id/custody", async (c) => {
  const user = await signedIn(c);
  if (user.role !== "staff") return c.json({ error: "Only the campus desk can change safe keeping." }, 403);
  const input = z.object({ state: z.enum(["intake", "stored", "released"]) }).safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({ error: "Choose whether the desk received, stored or released the item." }, 400);
  const id = c.req.param("id");
  await db.transaction(async tx => {
    const [item] = await tx.select().from(items).where(eq(items.id, id));
    if (!item) throw new HTTPException(404, { message: "This report could not be found." });
    if (item.type !== "FOUND" || ["RETURNED", "WITHDRAWN"].includes(item.status)) throw new HTTPException(409, { message: "This report is no longer available for desk safe keeping." });
    if (input.data.state === "intake" && item.custody === "DESK") throw new HTTPException(409, { message: "This item is already held at the desk." });
    if (input.data.state !== "intake" && item.custody !== "DESK") throw new HTTPException(409, { message: "Receive the item at the desk before updating its storage." });
    await tx.update(items).set({ custody: input.data.state === "released" ? "FINDER" : "DESK" }).where(eq(items.id, id));
    const text = input.data.state === "intake" ? "Received at the campus desk" : input.data.state === "stored" ? "Safely stored at the campus desk" : "Released from the campus desk";
    await tx.run(sql`INSERT INTO ui_case_notes(id,kind,item_id,actor_id,text,state,created_at) VALUES(${`note-${randomUUID()}`},'custody',${id},${user.id},${text},${input.data.state},${Date.now()})`);
  });
  return c.json({ ok: true, state: input.data.state });
});
