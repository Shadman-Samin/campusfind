// Inbox copy is rebuilt from public report facts so historical notification
// messages cannot reveal private proof or expired handover codes.
// Both inbox API paths use this projection and keep read state unchanged.
import { asc, desc, eq } from "drizzle-orm";
import { db } from "../db";
import { items, notifications } from "../db/schema";

export async function publicNotifications(userId: string, limit = 50) {
  const list = await db.select({ id: notifications.id, title: notifications.title, itemId: notifications.itemId,
    read: notifications.read, createdAt: notifications.createdAt, reportTitle: items.title, place: items.zone })
    .from(notifications).leftJoin(items, eq(items.id, notifications.itemId))
    .where(eq(notifications.userId, userId))
    .orderBy(asc(notifications.read), desc(notifications.createdAt), desc(notifications.id)).limit(limit);
  return list.map(({ title, reportTitle, place, ...row }) => {
    const item = reportTitle ? `“${reportTitle}”` : "your report";
    if (/match/i.test(title)) return { ...row, title: `Possible match for ${item}`,
      message: `A report${place ? ` at ${place}` : ""} shares familiar public details. Compare the details before starting a claim. This ranking is not proof of ownership.` };
    if (/sighting/i.test(title)) return { ...row, title: `New sighting of ${item}`, message: "Someone shared where they saw this item. Open the report to see their public update." };
    if (/published/i.test(title)) return { ...row, title: `Report published: ${item}`, message: `Your report${place ? ` at ${place}` : ""} is available for the community to find. You can follow the next step in My Recovery.` };
    const summary = /reject|not approved/i.test(title) ? "Ownership claim not approved" : /complet|returned/i.test(title) ? "Item returned"
      : /approv|renew/i.test(title) ? "Pickup approved" : /code|pickup/i.test(title) ? "Pickup update"
      : /claim|review|proof/i.test(title) ? "Ownership claim to review" : "Report update";
    return { ...row, title: `${summary}: ${item}`, message: /reject|not approved/i.test(title) ? "The reviewer could not confirm ownership. You can review the details in My Recovery."
      : /complet|returned/i.test(title) ? "The handover is complete. Thank you for helping this item find its way home."
      : /approv|renew/i.test(title) ? "Your ownership claim has been approved. Open My Recovery to arrange the handover."
      : /claim|review|proof/i.test(title) ? "Someone has shared private ownership proof. Open My Recovery to review their answer."
      : "There is an update to this report. Open My Recovery for the next step." };
  });
}
