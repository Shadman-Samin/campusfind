import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import { Hono, type Context } from "hono";
import type { HttpBindings } from "@hono/node-server";
import { z } from "zod";
import { config, IS_PRODUCTION } from "../config";
import { db } from "../db";
import { items, notifications, users } from "../db/schema";
import { clearSessionCookie, getSessionUser, setSessionCookie } from "../services/auth";
import { takeAuthSlot } from "../services/auth-limit";

export const authRoutes = new Hono<{ Bindings: Partial<HttpBindings> }>();

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().max(254).email(),
  studentId: z.string().max(32).optional().default(""),
  password: z.string().min(12, "Use a password with at least 12 characters.").refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Use a password of at most 72 UTF-8 bytes."),
});

const loginSchema = z.object({
  email: z.string().trim().max(254).email(),
  password: z.string().min(1).max(100),
});

function throttled(c: Context, retry: number) {
  c.header("Retry-After", String(retry));
  return c.json({ error: "Too many authentication requests. Try again after the indicated wait." }, 429);
}

for (const action of ["login", "register"]) {
  authRoutes.use(`/${action}`, async (c, next) => {
    if (c.req.method === "POST") {
      // Only trust the transport peer. Behind a proxy, requests share its coarse budget.
      const peer = c.env?.incoming?.socket?.remoteAddress || "shared-peer";
      const retry = await takeAuthSlot(`${action}:peer`, peer, action === "login" ? 600 : 120);
      if (retry) return throttled(c, retry);
    }
    await next();
  });
}

async function unreadCount(userId: string) {
  const [row] = await db.select({ n: count() }).from(notifications)
    .where(and(eq(notifications.userId, userId), eq(notifications.read, false)));
  return row.n;
}

authRoutes.get("/me", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ user: null, unreadNotifications: 0, demoEnabled: !IS_PRODUCTION && process.env.DEMO_MODE === 'true' });

  return c.json({ user, unreadNotifications: await unreadCount(user.id), demoEnabled: !IS_PRODUCTION && process.env.DEMO_MODE === 'true' });
});

authRoutes.post("/register", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues.find((issue) => issue.path[0] === "password")?.message || "Enter a valid email address and a name of at least two characters." }, 400);
  }

  const email = parsed.data.email.trim().toLowerCase();
  if (process.env.DEMO_MODE !== 'true' && ['student@diu.edu.bd','finder@diu.edu.bd','desk@diu.edu.bd'].includes(email)) return c.json({error:'Demo accounts are disabled.'},401);
  const retry = await takeAuthSlot("register:account", email, 5);
  if (retry) return throttled(c, retry);
  if (IS_PRODUCTION && ["student@diu.edu.bd", "finder@diu.edu.bd", "desk@diu.edu.bd"].includes(email)) {
    return c.json({ error: "This address is reserved for local demonstrations." }, 400);
  }
  // @diu.edu.bd is an institutional preference, not a signup or role requirement.
  // Only an explicit operator-configured domain restricts registration.
  if (config.allowedEmailDomain && !email.endsWith(`@${config.allowedEmailDomain}`)) {
    return c.json({ error: `Please use your @${config.allowedEmailDomain} email address.` }, 400);
  }

  const existing = await db.select().from(users).where(eq(users.email, email));
  if (existing.length > 0) {
    return c.json({ error: "An account with this email already exists." }, 409);
  }

  const id = `usr-${crypto.randomUUID()}`;
  const passwordHash = await bcrypt.hash(parsed.data.password, 10);

  await db.insert(users).values({
    id,
    name: parsed.data.name.trim(),
    email,
    studentId: parsed.data.studentId.trim(),
    passwordHash,
    role: "student",
    createdAt: Date.now(),
  });

  const sessionUser = {
    id,
    name: parsed.data.name.trim(),
    email,
    studentId: parsed.data.studentId.trim(),
    role: "student",
  };
  await setSessionCookie(c, sessionUser);
  return c.json({ user: sessionUser }, 201);
});

authRoutes.post("/login", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Valid email and password are required." }, 400);
  }

  const email = parsed.data.email.trim().toLowerCase();
  if (process.env.DEMO_MODE !== 'true' && ['student@diu.edu.bd','finder@diu.edu.bd','desk@diu.edu.bd'].includes(email)) return c.json({error:'Demo accounts are disabled.'},401);
  const retry = await takeAuthSlot("login:account", email, 10);
  if (retry) return throttled(c, retry);
  const [user] = await db.select().from(users).where(eq(users.email, email));
  if (!user) {
    return c.json({ error: "Invalid email or password." }, 401);
  }

  const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!ok) {
    return c.json({ error: "Invalid email or password." }, 401);
  }

  const sessionUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    studentId: user.studentId,
    role: user.role,
  };
  await setSessionCookie(c, sessionUser);
  return c.json({ user: sessionUser });
});

authRoutes.post("/logout", (c) => {
  clearSessionCookie(c);
  return c.json({ ok: true });
});

authRoutes.get("/notifications", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);

  const list = await db
    .select({ id: notifications.id, title: notifications.title, itemId: notifications.itemId, read: notifications.read,
      createdAt: notifications.createdAt, reportTitle: items.title })
    .from(notifications).leftJoin(items, eq(items.id, notifications.itemId))
    .where(eq(notifications.userId, user.id))
    .orderBy(asc(notifications.read), desc(notifications.createdAt), desc(notifications.id)).limit(20);
  // Historical notice bodies may contain pickup details. Rebuild inbox text from public facts.
  return c.json({ notifications: list.map(({ title, reportTitle, ...row }) => {
    if (/match/i.test(title)) return { ...row, title: /^Match score: \d{1,2}\/100$/.test(title) ? title : "Possible match",
      message: `Compare ${reportTitle ? `the public report "${reportTitle}"` : "the two reports"}. This ranking is not proof of ownership.` };
    const summary = /reject|not approved/i.test(title) ? "Verification Claim Rejected" : /complet|returned/i.test(title) ? "Handover Completed"
      : /approv|renew/i.test(title) ? "Pickup approved" : /code|pickup/i.test(title) ? "Pickup update"
      : /claim|review|proof/i.test(title) ? "Ownership claim to review" : "Report update";
    return { ...row, title: summary, message: "Open the related report or My Activity for current details." };
  }) });
});

authRoutes.post("/notifications/read", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);

  const body = z.object({ ids: z.array(z.string().min(1).max(128)).min(1).max(20) }).safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: "Select the displayed notifications to mark as read." }, 400);
  await db.update(notifications).set({ read: true })
    .where(and(eq(notifications.userId, user.id), inArray(notifications.id, body.data.ids)));
  return c.json({ ok: true, unreadNotifications: await unreadCount(user.id) });
});
