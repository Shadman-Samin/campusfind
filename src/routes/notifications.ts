import { Hono } from "hono";
import { z } from "zod";
import { publicNotifications } from "../services/public-notifications";
import { db } from "../db";
import { getSessionUser } from "../services/auth";
import { getNotificationPreferences, markNotificationsRead, NOTIFICATION_EVENT_TYPES, updateNotificationPreferences } from "../services/notification-events";

export const notificationRoutes = new Hono();

notificationRoutes.get("/", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  return c.json({ notifications: await publicNotifications(user.id) });
});

notificationRoutes.post("/read", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  const parsed = z.object({ ids: z.array(z.string().min(1).max(160)).min(1).max(50) }).safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Select the displayed notifications to mark as read." }, 400);
  await markNotificationsRead(db, user.id, parsed.data.ids);
  return c.json({ ok: true });
});

notificationRoutes.get("/preferences", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  return c.json({ eventTypes: NOTIFICATION_EVENT_TYPES, preferences: await getNotificationPreferences(db, user.id) });
});

notificationRoutes.patch("/preferences", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  const input = await c.req.json().catch(() => null);
  const parsed = z.record(z.enum(NOTIFICATION_EVENT_TYPES), z.object({ inApp: z.boolean().optional(), email: z.boolean().optional() })).safeParse(input);
  if (!parsed.success) return c.json({ error: "Invalid notification preferences." }, 400);
  return c.json({ preferences: await updateNotificationPreferences(db, user.id, parsed.data) });
});
