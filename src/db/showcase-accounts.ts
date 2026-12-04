import bcrypt from "bcryptjs";
import { config } from "../config";
import { buildItemText, getEmbedding } from "../ai/matcher";
import { client, db } from "./index";
import { fixturePhoto } from "./fixture-photo";
import { items } from "./schema";

export const DEMO_EMAILS = ["student@diu.edu.bd", "finder@diu.edu.bd", "desk@diu.edu.bd"];

export async function ensureShowcaseAccounts() {
  if (!config.showcaseMode) throw new Error("SHOWCASE_MODE must be enabled to provision showcase accounts.");
  const passwordHash = await bcrypt.hash("demo1234", 10);
  const now = Date.now();
  // Insert only: a cold start must never reset a password, role, or existing workflow.
  await client.batch([
    ["student", "Shadman Samin", "251-35-536", "student"],
    ["finder", "Nusrat Jahan", "251-35-418", "student"],
    ["desk", "Campus Security Desk", "STAFF-01", "staff"],
  ].map(([key, name, studentId, role]) => ({
    sql: "INSERT OR IGNORE INTO users (id, name, email, student_id, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    args: [`pub-demo-${key}`, name, `${key}@diu.edu.bd`, studentId, passwordHash, role, now],
  })), "write");
}

const publicShowcaseReports = [
  {
    id: "CF-1045", photo: "casio-f91w", userId: "pub-demo-finder", title: "Black Digital Watch at Uttara Center",
    type: "FOUND", category: "Accessories", zone: "Uttara Center Metro Area · Concourse", locationDetail: "Public bench beside the concourse",
    description: "Found a black resin digital watch on a public bench near the concourse at Uttara Center Metro Station.",
    privateVerificationDetail: "A small nick sits beside the third adjustment hole on the strap.", verifyPrompt: "Describe a small distinguishing mark on the strap privately.", custody: "FINDER", visualType: "watch", ageHours: 8,
  },
  {
    id: "CF-1046", photo: "travel-wallet", userId: "pub-demo-finder", title: "Grey Zip Wallet at Bashundhara City",
    type: "FOUND", category: "Wallet", zone: "Bashundhara City · Information desks", locationDetail: "Public seating near the information desk",
    description: "Found a slim grey nylon wallet with a wrist loop on public seating near an information desk at Bashundhara City.",
    privateVerificationDetail: "A folded grocery receipt is tucked behind the clear card window.", verifyPrompt: "Describe something inside the wallet privately.", custody: "FINDER", visualType: "wallet", ageHours: 6,
  },
  {
    id: "CF-1047", photo: "keys-on-ring", userId: "pub-demo-desk", title: "Small Key Set at Dhaka Medical College Hospital",
    type: "FOUND", category: "Keys", zone: "Dhaka Medical College Hospital · Outpatient public area", locationDetail: "Public waiting area near the information desk",
    description: "A small set of keys on a green fabric loop was handed in from the public outpatient waiting area at Dhaka Medical College Hospital.",
    privateVerificationDetail: "A tiny blue thread is knotted around the inside of the green loop.", verifyPrompt: "Describe a concealed detail on the key loop privately.", custody: "DESK", visualType: "keys", ageHours: 5,
  },
  {
    id: "CF-1048", photo: "backpack", userId: "pub-demo-finder", title: "Sage-green Canvas Backpack at Farmgate",
    type: "FOUND", category: "Backpack", zone: "Farmgate Metro Station · Concourse", locationDetail: "Public seating beside the ticketing area",
    description: "Found a sage-green canvas backpack with a front zip pocket on public seating near the concourse at Farmgate Metro Station.",
    privateVerificationDetail: "A folded timetable with a red pen mark is inside the front pocket.", verifyPrompt: "Describe a concealed item inside the backpack privately.", custody: "FINDER", visualType: "backpack", ageHours: 7,
  },
  {
    id: "CF-1049", photo: "light-powerbank", userId: "pub-demo-desk", title: "Anker PowerCore at Agargaon Metro Station",
    type: "FOUND", category: "Electronics", zone: "Agargaon Metro Station · Concourse", locationDetail: "Public bench near the concourse",
    description: "A dark grey Anker PowerCore power bank was handed in after being found on a public bench at Agargaon Metro Station.",
    privateVerificationDetail: "A short braided red USB-C cable was connected when it was found.", verifyPrompt: "Describe what was attached to the power bank privately.", custody: "DESK", visualType: "powerbank", ageHours: 4,
  },
] as const;

export async function ensureShowcaseReports() {
  if (!config.showcaseMode) throw new Error("SHOWCASE_MODE must be enabled to provision showcase reports.");
  const ids = publicShowcaseReports.map((report) => report.id);
  const existing = await client.execute({ sql: `SELECT COUNT(*) AS count FROM items WHERE id IN (${ids.map(() => "?").join(",")})`, args: ids });
  if (Number(existing.rows[0]?.count || 0) === ids.length) return;

  const now = Date.now();
  await db.transaction(async (tx) => {
    for (const report of publicShowcaseReports) {
      const occurredAt = now - report.ageHours * 60 * 60 * 1000;
      const embedding = await getEmbedding(buildItemText(report));
      const media = await fixturePhoto(report.photo, false);
      await tx.insert(items).values({
        id: report.id, userId: report.userId, anonymous: false, title: report.title, type: report.type,
        category: report.category, zone: report.zone, publicSubplace: "", locationDetail: report.locationDetail,
        privateLocationDetail: report.locationDetail, description: report.description,
        privateVerificationDetail: report.privateVerificationDetail, verifyPrompt: report.verifyPrompt,
        custody: report.custody, sensitive: false, ...media, visualType: report.visualType,
        embeddingJson: embedding ? JSON.stringify(embedding) : null, step: 1, status: "OPEN", occurredAt, createdAt: occurredAt, updatedAt: 0,
      }).onConflictDoNothing();
    }
  });
}
