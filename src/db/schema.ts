import { sql } from "drizzle-orm";
import { sqliteTable, text, integer, primaryKey, uniqueIndex } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  studentId: text("student_id").notNull().default(""),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("student"), // "student" | "staff"
  createdAt: integer("created_at").notNull(),
});

export const items = sqliteTable("items", {
  id: text("id").primaryKey(), // e.g., CF-1042
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  title: text("title").notNull(),
  type: text("type").notNull(), // "LOST" | "FOUND"
  category: text("category").notNull(),
  zone: text("zone").notNull(),
  locationDetail: text("location_detail").notNull().default(""),
  description: text("description").notNull(),
  privateVerificationDetail: text("private_verification_detail").notNull().default(""),
  verifyPrompt: text("verify_prompt").notNull().default(""),
  custody: text("custody").notNull().default("FINDER"), // "FINDER" | "DESK"
  sensitive: integer("sensitive", { mode: "boolean" }).notNull().default(false),
  publicImageUrl: text("public_image_url"),
  privateImageUrl: text("private_image_url"),
  visualType: text("visual_type").notNull().default("generic"),
  embeddingJson: text("embedding_json"),
  step: integer("step").notNull().default(1), // 1: Reported, 2: Match Found, 3: Verification Pending, 4: Returned
  status: text("status").notNull().default("OPEN"), // "OPEN" | "CLAIMED" | "RETURNED"
  occurredAt: integer("occurred_at").notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull().default(0),
});

// Match scans do not need either JPEG, the verification prompt, or a private answer.
export const matchColumns = {
  id: items.id, userId: items.userId, type: items.type, title: items.title, description: items.description,
  category: items.category, zone: items.zone, locationDetail: items.locationDetail, occurredAt: items.occurredAt,
  embeddingJson: items.embeddingJson, status: items.status, step: items.step, createdAt: items.createdAt,
};

export const matches = sqliteTable("matches", {
  id: text("id").primaryKey(),
  lostItemId: text("lost_item_id")
    .notNull()
    .references(() => items.id),
  foundItemId: text("found_item_id")
    .notNull()
    .references(() => items.id),
  score: integer("score").notNull(),
  reasonsJson: text("reasons_json").notNull(),
  dismissed: integer("dismissed", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull(),
});

export const matchDismissals = sqliteTable("match_dismissals", {
  matchId: text("match_id").notNull().references(() => matches.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
}, (table) => [primaryKey({ columns: [table.matchId, table.userId] })]);

export const claims = sqliteTable("claims", {
  id: text("id").primaryKey(),
  itemId: text("item_id")
    .notNull()
    .references(() => items.id),
  lostItemId: text("lost_item_id").references(() => items.id),
  claimantId: text("claimant_id")
    .notNull()
    .references(() => users.id),
  proofText: text("proof_text").notNull(),
  status: text("status").notNull().default("PENDING"), // "PENDING" | "APPROVED" | "REJECTED" | "COMPLETED"
  handoverCode: text("handover_code"),
  handoverCodeExpiresAt: integer("handover_code_expires_at"),
  handoverAttempts: integer("handover_attempts").notNull().default(0),
  reviewerNote: text("reviewer_note").notNull().default(""),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
}, (table) => [
  uniqueIndex("claims_found_winner").on(table.itemId).where(sql`${table.status} IN ('APPROVED', 'COMPLETED')`),
  uniqueIndex("claims_lost_winner").on(table.lostItemId).where(sql`${table.lostItemId} IS NOT NULL AND ${table.status} IN ('APPROVED', 'COMPLETED')`),
  uniqueIndex("claims_active_submission").on(table.itemId, table.claimantId).where(sql`${table.status} IN ('PENDING', 'APPROVED')`),
]);

export const notifications = sqliteTable("notifications", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  title: text("title").notNull(),
  message: text("message").notNull(),
  itemId: text("item_id"),
  read: integer("read", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull(),
});

export type User = typeof users.$inferSelect;
export type Item = typeof items.$inferSelect;
export type MatchRow = typeof matches.$inferSelect;
export type Claim = typeof claims.$inferSelect;
