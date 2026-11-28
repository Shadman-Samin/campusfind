import { createClient, type Row } from "@libsql/client";
import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

const sourceUrl = required("SOURCE_DATABASE_URL");
const targetUrl = required("TARGET_DATABASE_URL");
const targetToken = process.env.TARGET_DATABASE_AUTH_TOKEN || undefined;
const uploadsDir = required("UPLOADS_DIR");

const source = createClient({ url: sourceUrl });
const target = createClient({ url: targetUrl, authToken: targetToken });

function text(row: Row, key: string): string {
  return String(row[key] ?? "");
}

function nullable(row: Row, key: string): string | null {
  const value = row[key];
  return value === null || value === undefined ? null : String(value);
}

function integer(row: Row, key: string, fallback = 0): number {
  const value = row[key];
  return value === null || value === undefined ? fallback : Number(value);
}

async function inlineMedia(value: unknown): Promise<string | null> {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") throw new Error("Unexpected media value in source database");
  if (!value.startsWith("/api/uploads/")) return value;
  const parts = value.split("/");
  const kind = parts[2];
  if (kind !== "public" && kind !== "private") throw new Error(`Unsupported media path: ${value}`);
  const filename = basename(parts[3] ?? "");
  if (!filename.endsWith(".jpg")) throw new Error(`Unsupported media filename: ${filename}`);
  const bytes = await readFile(join(uploadsDir, kind, filename));
  return `data:image/jpeg;base64,${bytes.toString("base64")}`;
}

const tables = ["users", "items", "matches", "match_dismissals", "claims", "notifications"] as const;
const existingTables = (await target.execute("SELECT name FROM sqlite_master WHERE type = 'table'")).rows.map((row) => String(row.name));
for (const table of tables) {
  if (!existingTables.includes(table)) throw new Error(`Target schema is missing ${table}; initialize the app before seeding.`);
  const occupied = await target.execute(`SELECT 1 FROM ${table} LIMIT 1`);
  if (occupied.rows.length) throw new Error(`Target ${table} is not empty; refusing to mix demo data with live data.`);
}

const userRows = (await source.execute("SELECT id, name, email, student_id, password_hash, role, created_at FROM users ORDER BY created_at, id")).rows;
const itemRows = (await source.execute("SELECT id, user_id, title, type, category, zone, location_detail, description, private_verification_detail, verify_prompt, custody, sensitive, public_image_url, private_image_url, visual_type, embedding_json, step, status, occurred_at, created_at, updated_at FROM items ORDER BY id")).rows;
const matchRows = (await source.execute("SELECT id, lost_item_id, found_item_id, score, reasons_json, dismissed, created_at FROM matches ORDER BY id")).rows;
const dismissalRows = (await source.execute("SELECT match_id, user_id FROM match_dismissals")).rows;
const claimRows = (await source.execute("SELECT id, item_id, lost_item_id, claimant_id, proof_text, status, handover_code, handover_code_expires_at, handover_attempts, reviewer_note, created_at, updated_at FROM claims ORDER BY id")).rows;
const notificationRows = (await source.execute("SELECT id, user_id, title, message, item_id, read, created_at FROM notifications ORDER BY id")).rows;

const demoIds = new Map([
  ["usr-student", "pub-demo-student"],
  ["usr-finder", "pub-demo-finder"],
  ["usr-desk", "pub-demo-desk"],
]);
const userId = (id: string): string => {
  if (demoIds.has(id)) return demoIds.get(id)!;
  if (id.startsWith("usr-")) return `pub-${id.slice(4)}`;
  throw new Error(`Unexpected user id in source database: ${id}`);
};

const tx = await target.transaction("write");
try {
  for (const row of userRows) {
    await tx.execute({
      sql: "INSERT INTO users (id, name, email, student_id, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      args: [userId(text(row, "id")), text(row, "name"), text(row, "email"), text(row, "student_id"), text(row, "password_hash"), text(row, "role"), integer(row, "created_at")],
    });
  }
  for (const row of itemRows) {
    await tx.execute({
      sql: "INSERT INTO items (id, user_id, title, type, category, zone, location_detail, description, private_verification_detail, verify_prompt, custody, sensitive, public_image_url, private_image_url, visual_type, embedding_json, step, status, occurred_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      args: [
        text(row, "id"), userId(text(row, "user_id")), text(row, "title"), text(row, "type"), text(row, "category"), text(row, "zone"),
        text(row, "location_detail"), text(row, "description"), text(row, "private_verification_detail"), text(row, "verify_prompt"),
        text(row, "custody"), integer(row, "sensitive"), await inlineMedia(row.public_image_url), await inlineMedia(row.private_image_url),
        text(row, "visual_type"), nullable(row, "embedding_json"), integer(row, "step"), text(row, "status"),
        integer(row, "occurred_at"), integer(row, "created_at"), integer(row, "updated_at"),
      ],
    });
  }
  for (const row of matchRows) {
    await tx.execute({
      sql: "INSERT INTO matches (id, lost_item_id, found_item_id, score, reasons_json, dismissed, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      args: [text(row, "id"), text(row, "lost_item_id"), text(row, "found_item_id"), integer(row, "score"), text(row, "reasons_json"), integer(row, "dismissed"), integer(row, "created_at")],
    });
  }
  for (const row of dismissalRows) {
    await tx.execute({
      sql: "INSERT INTO match_dismissals (match_id, user_id) VALUES (?, ?)",
      args: [text(row, "match_id"), userId(text(row, "user_id"))],
    });
  }
  for (const row of claimRows) {
    await tx.execute({
      sql: "INSERT INTO claims (id, item_id, lost_item_id, claimant_id, proof_text, status, handover_code, handover_code_expires_at, handover_attempts, reviewer_note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      args: [
        text(row, "id"), text(row, "item_id"), nullable(row, "lost_item_id"), userId(text(row, "claimant_id")), text(row, "proof_text"),
        text(row, "status"), nullable(row, "handover_code"), integer(row, "handover_code_expires_at", -1) === -1 ? null : integer(row, "handover_code_expires_at"),
        integer(row, "handover_attempts"), text(row, "reviewer_note"), integer(row, "created_at"), integer(row, "updated_at"),
      ],
    });
  }
  for (const row of notificationRows) {
    await tx.execute({
      sql: "INSERT INTO notifications (id, user_id, title, message, item_id, read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      args: [text(row, "id"), userId(text(row, "user_id")), text(row, "title"), text(row, "message"), nullable(row, "item_id"), integer(row, "read"), integer(row, "created_at")],
    });
  }
  await tx.commit();
} catch (error) {
  await tx.rollback();
  throw error;
}

console.log(JSON.stringify({
  users: userRows.length,
  items: itemRows.length,
  matches: matchRows.length,
  claims: claimRows.length,
  notifications: notificationRows.length,
  diskMediaConverted: itemRows.filter((row) => String(row.public_image_url ?? "").startsWith("/api/uploads/") || String(row.private_image_url ?? "").startsWith("/api/uploads/")).length,
}));
