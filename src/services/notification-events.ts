import crypto from "node:crypto";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "../db";
import { notificationEvents, notificationPreferences, notifications } from "../db/schema";

export const NOTIFICATION_EVENT_TYPES = [
  "MATCH_SUGGESTION",
  "CLAIM_CREATED",
  "CLAIM_REVIEWED",
  "PICKUP_READY",
  "HANDOVER_COMPLETED",
  "CUSTODY_UPDATED",
  "REPORT_REMINDER",
  "WATCHLIST_MATCH",
] as const;

export type NotificationEventType = typeof NOTIFICATION_EVENT_TYPES[number];
export type SafeNotificationPayload = {
  title: string;
  message: string;
  itemId?: string;
};
export type NotificationEventInput = {
  recipientId: string;
  type: NotificationEventType;
  aggregateType: string;
  aggregateId: string;
  dedupeKey: string;
  payload: SafeNotificationPayload;
  requiredInApp?: boolean;
};
export type NotificationPreferences = Record<NotificationEventType, { inApp: boolean; email: boolean }>;
export type NotificationPreferencePatch = Partial<Record<NotificationEventType, { inApp?: boolean; email?: boolean }>>;

type Executor = Pick<typeof db, "insert" | "select" | "update">;

const requiredInApp = new Set<NotificationEventType>([
  "CLAIM_CREATED", "CLAIM_REVIEWED", "PICKUP_READY", "HANDOVER_COMPLETED", "CUSTODY_UPDATED",
]);

function defaults(): NotificationPreferences {
  return Object.fromEntries(NOTIFICATION_EVENT_TYPES.map((type) => [type, { inApp: true, email: false }])) as NotificationPreferences;
}

export async function getNotificationPreferences(executor: Executor, userId: string): Promise<NotificationPreferences> {
  const result = defaults();
  const rows = await executor.select().from(notificationPreferences).where(eq(notificationPreferences.userId, userId));
  for (const row of rows) result[row.eventType as NotificationEventType] = { inApp: row.inApp, email: row.email };
  return result;
}

export async function updateNotificationPreferences(executor: Executor, userId: string, patch: NotificationPreferencePatch): Promise<NotificationPreferences> {
  const current = await getNotificationPreferences(executor, userId);
  const now = Date.now();
  for (const type of NOTIFICATION_EVENT_TYPES) {
    if (!patch[type]) continue;
    const next = { ...current[type], ...patch[type] };
    await executor.insert(notificationPreferences).values({ userId, eventType: type, inApp: next.inApp, email: next.email, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({ target: [notificationPreferences.userId, notificationPreferences.eventType], set: { inApp: next.inApp, email: next.email, updatedAt: now } });
    current[type] = next;
  }
  return current;
}

export async function emitNotificationEvent(executor: Executor, input: NotificationEventInput): Promise<{ created: boolean; eventId: string; notificationId: string | null }> {
  const eventId = `evt-${crypto.randomUUID()}`;
  const notificationId = `notif-${crypto.randomUUID()}`;
  const preferences = await getNotificationPreferences(executor, input.recipientId);
  const inserted = await executor.insert(notificationEvents).values({
    id: eventId,
    recipientId: input.recipientId,
    eventType: input.type,
    aggregateType: input.aggregateType,
    aggregateId: input.aggregateId,
    dedupeKey: input.dedupeKey,
    payloadJson: JSON.stringify(input.payload),
    notificationId,
    createdAt: Date.now(),
  }).onConflictDoNothing().returning({ id: notificationEvents.id });
  if (!inserted.length) return { created: false, eventId, notificationId: null };

  const shouldInsertInApp = input.requiredInApp ?? (requiredInApp.has(input.type) || preferences[input.type].inApp);
  if (shouldInsertInApp) {
    await executor.insert(notifications).values({
      id: notificationId,
      userId: input.recipientId,
      title: input.payload.title,
      message: input.payload.message,
      itemId: input.payload.itemId,
      read: false,
      createdAt: Date.now(),
    });
  }
  return { created: true, eventId, notificationId: shouldInsertInApp ? notificationId : null };
}

export async function listNotifications(executor: Executor, userId: string) {
  return executor.select({ id: notifications.id, title: notifications.title, message: notifications.message, itemId: notifications.itemId, read: notifications.read, createdAt: notifications.createdAt })
    .from(notifications).where(eq(notifications.userId, userId))
    .orderBy(asc(notifications.read), desc(notifications.createdAt), desc(notifications.id)).limit(50);
}

export async function markNotificationsRead(executor: Executor, userId: string, ids: string[]) {
  if (!ids.length) return;
  await executor.update(notifications).set({ read: true }).where(and(eq(notifications.userId, userId), inArray(notifications.id, ids)));
}
