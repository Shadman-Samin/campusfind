import { sql } from "drizzle-orm";
import { sqliteTable, text, integer, real, primaryKey, uniqueIndex } from "drizzle-orm/sqlite-core";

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
  anonymous: integer("anonymous", { mode: "boolean" }).notNull().default(false),
  title: text("title").notNull(),
  type: text("type").notNull(), // "LOST" | "FOUND"
  category: text("category").notNull(),
  zone: text("zone").notNull(),
  publicSubplace: text("public_subplace").notNull().default(""),
  mapLatitude: real("map_latitude"),
  mapLongitude: real("map_longitude"),
  mapPrecision: text("map_precision"),
  mapRadiusMeters: integer("map_radius_meters"),
  mapLocationHidden: integer("map_location_hidden", { mode: "boolean" }).notNull().default(false),
  // Legacy storage retained only for additive migration/backfill compatibility.
  locationDetail: text("location_detail").notNull().default(""),
  privateLocationDetail: text("private_location_detail").notNull().default(""),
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
  category: items.category, zone: items.zone, publicSubplace: items.publicSubplace, locationDetail: items.locationDetail, occurredAt: items.occurredAt,
  embeddingJson: items.embeddingJson, status: items.status, step: items.step, createdAt: items.createdAt,
};

// Position zero remains in items for existing reports and their cover thumbnails.
export const itemPhotos = sqliteTable("item_photos", {
  itemId: text("item_id").notNull().references(() => items.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  publicImageUrl: text("public_image_url"),
  privateImageUrl: text("private_image_url"),
}, (table) => [primaryKey({ columns: [table.itemId, table.position] })]);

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

export const notificationPreferences = sqliteTable("notification_preferences", {
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  eventType: text("event_type").notNull(),
  inApp: integer("in_app", { mode: "boolean" }).notNull().default(true),
  email: integer("email", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
}, (table) => [primaryKey({ columns: [table.userId, table.eventType] })]);

export const notificationEvents = sqliteTable("notification_events", {
  id: text("id").primaryKey(),
  recipientId: text("recipient_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  eventType: text("event_type").notNull(),
  aggregateType: text("aggregate_type").notNull(),
  aggregateId: text("aggregate_id").notNull(),
  dedupeKey: text("dedupe_key").notNull(),
  payloadJson: text("payload_json").notNull(),
  notificationId: text("notification_id"),
  createdAt: integer("created_at").notNull(),
}, (table) => [uniqueIndex("notification_events_recipient_dedupe").on(table.recipientId, table.dedupeKey)]);

export const savedSearches = sqliteTable("saved_searches", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  queryJson: text("query_json").notNull(),
  queryHash: text("query_hash").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
}, (table) => [uniqueIndex("saved_searches_user_hash").on(table.userId, table.queryHash)]);

export const watchlists = sqliteTable("watchlists", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  itemId: text("item_id").notNull().references(() => items.id, { onDelete: "cascade" }),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
}, (table) => [uniqueIndex("watchlists_user_item").on(table.userId, table.itemId)]);

export const auditEvents = sqliteTable("audit_events", {
  id: text("id").primaryKey(),
  actorId: text("actor_id").references(() => users.id),
  eventType: text("event_type").notNull(),
  aggregateType: text("aggregate_type").notNull(),
  aggregateId: text("aggregate_id").notNull(),
  previousState: text("previous_state"),
  nextState: text("next_state"),
  metadataJson: text("metadata_json").notNull().default("{}"),
  requestId: text("request_id"),
  createdAt: integer("created_at").notNull(),
});

export const custodyRecords = sqliteTable("custody_records", {
  itemId: text("item_id").primaryKey().references(() => items.id, { onDelete: "cascade" }),
  state: text("state").notNull().default("REPORTER_HELD"),
  deskLocation: text("desk_location").notNull().default(""),
  assignedStaffId: text("assigned_staff_id").references(() => users.id),
  version: integer("version").notNull().default(0),
  requestedAt: integer("requested_at"),
  receivedAt: integer("received_at"),
  readyAt: integer("ready_at"),
  releasedAt: integer("released_at"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const custodyEvents = sqliteTable("custody_events", {
  id: text("id").primaryKey(),
  itemId: text("item_id").notNull().references(() => items.id, { onDelete: "cascade" }),
  actorId: text("actor_id").notNull().references(() => users.id),
  previousState: text("previous_state").notNull(),
  nextState: text("next_state").notNull(),
  deskLocation: text("desk_location").notNull().default(""),
  note: text("note").notNull().default(""),
  idempotencyKey: text("idempotency_key").notNull(),
  createdAt: integer("created_at").notNull(),
}, (table) => [uniqueIndex("custody_events_item_idempotency").on(table.itemId, table.idempotencyKey)]);

export const scheduledJobs = sqliteTable("scheduled_jobs", {
  id: text("id").primaryKey(),
  kind: text("kind").notNull(),
  dedupeKey: text("dedupe_key").notNull(),
  payloadJson: text("payload_json").notNull().default("{}"),
  status: text("status").notNull().default("PENDING"),
  runAt: integer("run_at").notNull(),
  attempts: integer("attempts").notNull().default(0),
  leaseUntil: integer("lease_until"),
  workerId: text("worker_id"),
  lastError: text("last_error"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
}, (table) => [uniqueIndex("scheduled_jobs_dedupe").on(table.kind, table.dedupeKey)]);

export const imageIndexes = sqliteTable("image_indexes", {
  itemId: text("item_id").primaryKey().references(() => items.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(),
  version: text("version").notNull(),
  status: text("status").notNull(),
  fingerprint: text("fingerprint"),
  vectorJson: text("vector_json"),
  error: text("error"),
  updatedAt: integer("updated_at").notNull(),
});

export type User = typeof users.$inferSelect;
export type Item = typeof items.$inferSelect;
export type MatchRow = typeof matches.$inferSelect;
export type Claim = typeof claims.$inferSelect;
export type NotificationEvent = typeof notificationEvents.$inferSelect;
export type SavedSearch = typeof savedSearches.$inferSelect;
export type Watchlist = typeof watchlists.$inferSelect;
export type AuditEvent = typeof auditEvents.$inferSelect;
export type CustodyRecord = typeof custodyRecords.$inferSelect;
export type CustodyEvent = typeof custodyEvents.$inferSelect;
export type ScheduledJob = typeof scheduledJobs.$inferSelect;
export type ImageIndex = typeof imageIndexes.$inferSelect;
