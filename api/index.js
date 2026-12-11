var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/config.ts
import "dotenv/config";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
var IS_VERCEL, managedHost, databaseUrl, IS_PRODUCTION, jwtSecret, hexKey, suppliedKey, appUrl, requestedStorage, storageMode, reportEditWindowHours, smtpPort, config;
var init_config = __esm({
  "src/config.ts"() {
    "use strict";
    IS_VERCEL = Boolean(process.env.VERCEL);
    managedHost = IS_VERCEL || process.env.RENDER === "true";
    databaseUrl = process.env.DATABASE_URL || "file:./data/campusfind.db";
    IS_PRODUCTION = process.env.ENV === "production" || process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production" || managedHost || !databaseUrl.startsWith("file:");
    if (process.env.DEMO_MODE === "true" && (IS_PRODUCTION || process.env.ENV === "production" || process.env.VERCEL_ENV === "production")) throw new Error("DEMO_MODE is prohibited in production.");
    jwtSecret = process.env.JWT_SECRET || "campusfind-dev-secret-change-in-prod";
    hexKey = /^[0-9a-f]{64}$/i;
    suppliedKey = process.env.HANDOVER_KEY;
    appUrl = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
    requestedStorage = (process.env.STORAGE_MODE || "auto").toLowerCase();
    storageMode = requestedStorage === "auto" ? IS_PRODUCTION ? "db" : "disk" : requestedStorage;
    if (IS_PRODUCTION) {
      if (!hexKey.test(jwtSecret) || /^(.)\1+$/i.test(jwtSecret)) throw new Error("JWT_SECRET must be a random 32-byte hex key in production.");
      if (!suppliedKey || !hexKey.test(suppliedKey) || /^(.)\1+$/i.test(suppliedKey) || suppliedKey.toLowerCase() === jwtSecret.toLowerCase()) {
        throw new Error("HANDOVER_KEY must be an independent random 32-byte hex key in production.");
      }
      if (!URL.canParse(appUrl) || new URL(appUrl).protocol !== "https:" || new URL(appUrl).origin !== appUrl) {
        throw new Error("APP_URL must be the public HTTPS origin, without a path, in production.");
      }
      const url = URL.canParse(databaseUrl) ? new URL(databaseUrl) : null;
      if (!process.env.DATABASE_URL || !url || url.search || url.hash || url.username || url.password) throw new Error("Set an explicit durable DATABASE_URL with no embedded credentials or query parameters.");
      if (url.protocol === "file:") {
        if (managedHost || url.host || !databaseUrl.startsWith("file:///") || url.pathname.endsWith("/")) {
          throw new Error("DATABASE_URL must target managed libSQL on hosted platforms, or an absolute file:/// database on a mounted local volume.");
        }
        const relative = path.relative(path.resolve("public"), fileURLToPath(url));
        if (!path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(`..${path.sep}`)) throw new Error("DATABASE_URL must be outside the public directory.");
      } else if (!["libsql:", "https:"].includes(url.protocol) || !url.hostname || !process.env.DATABASE_AUTH_TOKEN?.trim()) {
        throw new Error("Remote DATABASE_URL requires TLS and DATABASE_AUTH_TOKEN.");
      }
      if (storageMode !== "db") throw new Error("Production requires STORAGE_MODE=db so media persists with reports.");
    }
    if (suppliedKey && !hexKey.test(suppliedKey)) throw new Error("HANDOVER_KEY must contain 64 hex characters.");
    reportEditWindowHours = Number(process.env.REPORT_EDIT_WINDOW_HOURS ?? "3");
    if (!Number.isInteger(reportEditWindowHours) || reportEditWindowHours < 0) {
      throw new Error("REPORT_EDIT_WINDOW_HOURS must be a non-negative integer.");
    }
    smtpPort = Number(process.env.SMTP_PORT || 587);
    if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
      throw new Error("SMTP_PORT must be a valid TCP port.");
    }
    config = {
      port: Number(process.env.PORT || 3e3),
      host: process.env.HOST || (IS_PRODUCTION ? "0.0.0.0" : "127.0.0.1"),
      nodeEnv: process.env.NODE_ENV || "development",
      showcaseMode: IS_PRODUCTION && process.env.SHOWCASE_MODE === "true",
      demoAccountsEnabled: IS_PRODUCTION ? process.env.SHOWCASE_MODE === "true" : process.env.DEMO_MODE === "true",
      appUrl,
      jwtSecret,
      handoverKey: suppliedKey || createHash("sha256").update(`local-pickup:${jwtSecret}`).digest("hex"),
      databaseUrl,
      databaseAuthToken: process.env.DATABASE_AUTH_TOKEN || void 0,
      aiProvider: (process.env.AI_PROVIDER || "auto").toLowerCase(),
      geminiApiKey: process.env.GEMINI_API_KEY || "",
      openaiApiKey: process.env.OPENAI_API_KEY || "",
      storageMode,
      maxPhotoBytes: 4 * 1024 * 1024,
      maxItemPhotos: 5,
      reportEditWindowHours,
      allowedEmailDomain: (process.env.ALLOWED_EMAIL_DOMAIN || "").trim().toLowerCase(),
      smtp: {
        host: process.env.SMTP_HOST || "",
        port: smtpPort,
        user: process.env.SMTP_USER || "",
        pass: process.env.SMTP_PASS || "",
        from: process.env.SMTP_FROM || "CampusFind Alerts <alerts@campusfind.edu>"
      }
    };
  }
});

// src/services/pickup-code.ts
var pickup_code_exports = {};
__export(pickup_code_exports, {
  issuePickupCode: () => issuePickupCode,
  matchesPickupCode: () => matchesPickupCode,
  openPickupCode: () => openPickupCode,
  sealPickupCode: () => sealPickupCode
});
import crypto2 from "node:crypto";
function sealPickupCode(claimId, code) {
  if (!digits.test(code)) throw new Error("Invalid pickup code.");
  const nonce = crypto2.randomBytes(12);
  const cipher = crypto2.createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(Buffer.from(claimId));
  const ciphertext = Buffer.concat([cipher.update(code, "utf8"), cipher.final()]);
  return `v1:${Buffer.concat([nonce, ciphertext, cipher.getAuthTag()]).toString("hex")}`;
}
function openPickupCode(claimId, stored) {
  if (!/^v1:[0-9a-f]{68}$/.test(stored)) throw new Error("Invalid pickup record.");
  const bytes = Buffer.from(stored.slice(3), "hex");
  const decipher = crypto2.createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12), { authTagLength: 16 });
  decipher.setAAD(Buffer.from(claimId));
  decipher.setAuthTag(bytes.subarray(18));
  const code = Buffer.concat([decipher.update(bytes.subarray(12, 18)), decipher.final()]).toString("utf8");
  if (!digits.test(code)) throw new Error("Invalid pickup record.");
  return code;
}
function sameCode(left, right) {
  return crypto2.timingSafeEqual(Buffer.from(left), Buffer.from(right));
}
function issuePickupCode(claimId, previous = null) {
  const prior = previous === null ? null : openPickupCode(claimId, previous);
  let code;
  do {
    code = String(crypto2.randomInt(1e5, 1e6));
  } while (prior !== null && sameCode(code, prior));
  return sealPickupCode(claimId, code);
}
function matchesPickupCode(claimId, stored, candidate) {
  return stored !== null && digits.test(candidate) && sameCode(openPickupCode(claimId, stored), candidate);
}
var key, digits;
var init_pickup_code = __esm({
  "src/services/pickup-code.ts"() {
    "use strict";
    init_config();
    key = Buffer.from(config.handoverKey, "hex");
    digits = /^\d{6}$/;
  }
});

// src/app.ts
init_config();
import fs3 from "node:fs";
import path5 from "node:path";
import { Hono as Hono9 } from "hono";
import { HTTPException as HTTPException8 } from "hono/http-exception";
import { bodyLimit } from "hono/body-limit";

// src/db/init.ts
import bcrypt2 from "bcryptjs";
import { createHmac } from "node:crypto";
import { and, count, eq, isNull, notInArray, or, sql as sql2 } from "drizzle-orm";

// src/db/index.ts
init_config();
import fs from "node:fs";
import path2 from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";

// src/db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  auditEvents: () => auditEvents,
  claims: () => claims,
  custodyEvents: () => custodyEvents,
  custodyRecords: () => custodyRecords,
  imageIndexes: () => imageIndexes,
  itemPhotos: () => itemPhotos,
  items: () => items,
  matchColumns: () => matchColumns,
  matchDismissals: () => matchDismissals,
  matches: () => matches,
  notificationEvents: () => notificationEvents,
  notificationPreferences: () => notificationPreferences,
  notifications: () => notifications,
  savedSearches: () => savedSearches,
  scheduledJobs: () => scheduledJobs,
  users: () => users,
  watchlists: () => watchlists
});
import { sql } from "drizzle-orm";
import { sqliteTable, text, integer, real, primaryKey, uniqueIndex } from "drizzle-orm/sqlite-core";
var users = sqliteTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  studentId: text("student_id").notNull().default(""),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("student"),
  // "student" | "staff"
  createdAt: integer("created_at").notNull()
});
var items = sqliteTable("items", {
  id: text("id").primaryKey(),
  // e.g., CF-1042
  userId: text("user_id").notNull().references(() => users.id),
  anonymous: integer("anonymous", { mode: "boolean" }).notNull().default(false),
  title: text("title").notNull(),
  type: text("type").notNull(),
  // "LOST" | "FOUND"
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
  custody: text("custody").notNull().default("FINDER"),
  // "FINDER" | "DESK"
  sensitive: integer("sensitive", { mode: "boolean" }).notNull().default(false),
  publicImageUrl: text("public_image_url"),
  privateImageUrl: text("private_image_url"),
  visualType: text("visual_type").notNull().default("generic"),
  embeddingJson: text("embedding_json"),
  step: integer("step").notNull().default(1),
  // 1: Reported, 2: Match Found, 3: Verification Pending, 4: Returned
  status: text("status").notNull().default("OPEN"),
  // "OPEN" | "CLAIMED" | "RETURNED"
  occurredAt: integer("occurred_at").notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull().default(0)
});
var matchColumns = {
  id: items.id,
  userId: items.userId,
  type: items.type,
  title: items.title,
  description: items.description,
  category: items.category,
  zone: items.zone,
  publicSubplace: items.publicSubplace,
  locationDetail: items.locationDetail,
  occurredAt: items.occurredAt,
  embeddingJson: items.embeddingJson,
  status: items.status,
  step: items.step,
  createdAt: items.createdAt
};
var itemPhotos = sqliteTable("item_photos", {
  itemId: text("item_id").notNull().references(() => items.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  publicImageUrl: text("public_image_url"),
  privateImageUrl: text("private_image_url")
}, (table) => [primaryKey({ columns: [table.itemId, table.position] })]);
var matches = sqliteTable("matches", {
  id: text("id").primaryKey(),
  lostItemId: text("lost_item_id").notNull().references(() => items.id),
  foundItemId: text("found_item_id").notNull().references(() => items.id),
  score: integer("score").notNull(),
  reasonsJson: text("reasons_json").notNull(),
  dismissed: integer("dismissed", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull()
});
var matchDismissals = sqliteTable("match_dismissals", {
  matchId: text("match_id").notNull().references(() => matches.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" })
}, (table) => [primaryKey({ columns: [table.matchId, table.userId] })]);
var claims = sqliteTable("claims", {
  id: text("id").primaryKey(),
  itemId: text("item_id").notNull().references(() => items.id),
  lostItemId: text("lost_item_id").references(() => items.id),
  claimantId: text("claimant_id").notNull().references(() => users.id),
  proofText: text("proof_text").notNull(),
  status: text("status").notNull().default("PENDING"),
  // "PENDING" | "APPROVED" | "REJECTED" | "COMPLETED"
  handoverCode: text("handover_code"),
  handoverCodeExpiresAt: integer("handover_code_expires_at"),
  handoverAttempts: integer("handover_attempts").notNull().default(0),
  reviewerNote: text("reviewer_note").notNull().default(""),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull()
}, (table) => [
  uniqueIndex("claims_found_winner").on(table.itemId).where(sql`${table.status} IN ('APPROVED', 'COMPLETED')`),
  uniqueIndex("claims_lost_winner").on(table.lostItemId).where(sql`${table.lostItemId} IS NOT NULL AND ${table.status} IN ('APPROVED', 'COMPLETED')`),
  uniqueIndex("claims_active_submission").on(table.itemId, table.claimantId).where(sql`${table.status} IN ('PENDING', 'APPROVED')`)
]);
var notifications = sqliteTable("notifications", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id),
  title: text("title").notNull(),
  message: text("message").notNull(),
  itemId: text("item_id"),
  read: integer("read", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull()
});
var notificationPreferences = sqliteTable("notification_preferences", {
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  eventType: text("event_type").notNull(),
  inApp: integer("in_app", { mode: "boolean" }).notNull().default(true),
  email: integer("email", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull()
}, (table) => [primaryKey({ columns: [table.userId, table.eventType] })]);
var notificationEvents = sqliteTable("notification_events", {
  id: text("id").primaryKey(),
  recipientId: text("recipient_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  eventType: text("event_type").notNull(),
  aggregateType: text("aggregate_type").notNull(),
  aggregateId: text("aggregate_id").notNull(),
  dedupeKey: text("dedupe_key").notNull(),
  payloadJson: text("payload_json").notNull(),
  notificationId: text("notification_id"),
  createdAt: integer("created_at").notNull()
}, (table) => [uniqueIndex("notification_events_recipient_dedupe").on(table.recipientId, table.dedupeKey)]);
var savedSearches = sqliteTable("saved_searches", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  queryJson: text("query_json").notNull(),
  queryHash: text("query_hash").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull()
}, (table) => [uniqueIndex("saved_searches_user_hash").on(table.userId, table.queryHash)]);
var watchlists = sqliteTable("watchlists", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  itemId: text("item_id").notNull().references(() => items.id, { onDelete: "cascade" }),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull()
}, (table) => [uniqueIndex("watchlists_user_item").on(table.userId, table.itemId)]);
var auditEvents = sqliteTable("audit_events", {
  id: text("id").primaryKey(),
  actorId: text("actor_id").references(() => users.id),
  eventType: text("event_type").notNull(),
  aggregateType: text("aggregate_type").notNull(),
  aggregateId: text("aggregate_id").notNull(),
  previousState: text("previous_state"),
  nextState: text("next_state"),
  metadataJson: text("metadata_json").notNull().default("{}"),
  requestId: text("request_id"),
  createdAt: integer("created_at").notNull()
});
var custodyRecords = sqliteTable("custody_records", {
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
  updatedAt: integer("updated_at").notNull()
});
var custodyEvents = sqliteTable("custody_events", {
  id: text("id").primaryKey(),
  itemId: text("item_id").notNull().references(() => items.id, { onDelete: "cascade" }),
  actorId: text("actor_id").notNull().references(() => users.id),
  previousState: text("previous_state").notNull(),
  nextState: text("next_state").notNull(),
  deskLocation: text("desk_location").notNull().default(""),
  note: text("note").notNull().default(""),
  idempotencyKey: text("idempotency_key").notNull(),
  createdAt: integer("created_at").notNull()
}, (table) => [uniqueIndex("custody_events_item_idempotency").on(table.itemId, table.idempotencyKey)]);
var scheduledJobs = sqliteTable("scheduled_jobs", {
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
  updatedAt: integer("updated_at").notNull()
}, (table) => [uniqueIndex("scheduled_jobs_dedupe").on(table.kind, table.dedupeKey)]);
var imageIndexes = sqliteTable("image_indexes", {
  itemId: text("item_id").primaryKey().references(() => items.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(),
  version: text("version").notNull(),
  status: text("status").notNull(),
  fingerprint: text("fingerprint"),
  vectorJson: text("vector_json"),
  error: text("error"),
  updatedAt: integer("updated_at").notNull()
});

// src/db/index.ts
if (config.databaseUrl.startsWith("file:")) {
  const filePath = config.databaseUrl.startsWith("file://") ? fileURLToPath2(config.databaseUrl) : config.databaseUrl.slice(5);
  const dir = path2.dirname(filePath);
  if (dir && dir !== "." && !fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}
var client = createClient({
  url: config.databaseUrl,
  authToken: config.databaseAuthToken
});
var db = drizzle(client, { schema: schema_exports });

// src/ai/banglish.ts
var CONCEPT_GROUPS = [
  {
    canonical: "wallet",
    terms: ["wallet", "purse", "moneybag", "manibag", "money bag", "\u09AE\u09BE\u09A8\u09BF\u09AC\u09CD\u09AF\u09BE\u0997", "\u09AA\u09BE\u09B0\u09CD\u09B8", "\u0993\u09DF\u09BE\u09B2\u09C7\u099F"]
  },
  {
    canonical: "earbuds",
    terms: ["earbuds", "airpods", "earphone", "earphones", "headphone", "headphones", "pods", "tws", "\u0987\u09DF\u09BE\u09B0\u09AC\u09BE\u09A1\u09B8", "\u0987\u09DF\u09BE\u09B0\u09AB\u09CB\u09A8", "\u09B9\u09C7\u09A1\u09AB\u09CB\u09A8", "\u098F\u09DF\u09BE\u09B0\u09AA\u09A1\u09B8"]
  },
  {
    canonical: "id_card",
    terms: ["id card", "student id", "id", "lanyard", "\u0986\u0987\u09A1\u09BF", "\u0986\u0987\u09A1\u09BF \u0995\u09BE\u09B0\u09CD\u09A1", "\u0995\u09BE\u09B0\u09CD\u09A1", "\u09AA\u09B0\u09BF\u099A\u09DF\u09AA\u09A4\u09CD\u09B0"]
  },
  {
    canonical: "watch",
    terms: ["watch", "casio", "smartwatch", "ghori", "ghari", "\u0998\u09DC\u09BF", "\u09B9\u09BE\u09A4\u0998\u09DC\u09BF"]
  },
  {
    canonical: "keys",
    terms: ["key", "keys", "keychain", "bike key", "chabi", "chaby", "\u099A\u09BE\u09AC\u09BF", "\u09AC\u09BE\u0987\u0995\u09C7\u09B0 \u099A\u09BE\u09AC\u09BF"]
  },
  {
    canonical: "powerbank",
    terms: ["powerbank", "power bank", "anker", "charger", "\u09AA\u09BE\u0993\u09DF\u09BE\u09B0 \u09AC\u09CD\u09AF\u09BE\u0982\u0995", "\u09AA\u09BE\u0993\u09DF\u09BE\u09B0\u09AC\u09CD\u09AF\u09BE\u0982\u0995", "\u099A\u09BE\u09B0\u09CD\u099C\u09BE\u09B0"]
  },
  {
    canonical: "phone",
    terms: ["phone", "mobile", "smartphone", "iphone", "samsung", "\u09AB\u09CB\u09A8", "\u09AE\u09CB\u09AC\u09BE\u0987\u09B2"]
  },
  {
    canonical: "laptop",
    terms: ["laptop", "macbook", "notebook", "\u09B2\u09CD\u09AF\u09BE\u09AA\u099F\u09AA"]
  },
  {
    canonical: "glasses",
    terms: ["glasses", "spectacles", "sunglasses", "choshma", "chosma", "\u099A\u09B6\u09AE\u09BE"]
  },
  {
    canonical: "bag",
    terms: ["bag", "backpack", "schoolbag", "\u09AC\u09CD\u09AF\u09BE\u0997", "\u09AC\u09CD\u09AF\u09BE\u0995\u09AA\u09CD\u09AF\u09BE\u0995"]
  },
  {
    canonical: "umbrella",
    terms: ["umbrella", "chata", "chhata", "\u099B\u09BE\u09A4\u09BE"]
  },
  {
    canonical: "water_bottle",
    terms: ["bottle", "flask", "botol", "\u09AC\u09CB\u09A4\u09B2", "\u09AA\u09BE\u09A8\u09BF\u09B0 \u09AC\u09CB\u09A4\u09B2"]
  },
  {
    canonical: "closure_cap",
    terms: ["cap", "lid", "screw cap", "screw-on lid", "\u09A2\u09BE\u0995\u09A8\u09BE", "\u0995\u09CD\u09AF\u09BE\u09AA"]
  },
  {
    canonical: "crescent_mark",
    terms: ["crescent", "moon", "moon-like", "chander", "\u099A\u09BE\u0981\u09A6", "\u099A\u09A8\u09CD\u09A6\u09CD\u09B0"]
  },
  {
    canonical: "black",
    terms: ["black", "kalo", "\u0995\u09BE\u09B2\u09CB", "\u09AE\u09CD\u09AF\u09BE\u099F \u09AC\u09CD\u09B2\u09CD\u09AF\u09BE\u0995"]
  },
  {
    canonical: "brown",
    terms: ["brown", "badami", "\u09AC\u09BE\u09A6\u09BE\u09AE\u09C0", "\u09AC\u09BE\u09A6\u09BE\u09AE\u09BF", "\u0996\u09DF\u09C7\u09B0\u09BF"]
  },
  {
    canonical: "blue",
    terms: ["blue", "nil", "neel", "\u09A8\u09C0\u09B2"]
  },
  {
    canonical: "red",
    terms: ["red", "lal", "\u09B2\u09BE\u09B2"]
  },
  {
    canonical: "white",
    terms: ["white", "sada", "shada", "\u09B8\u09BE\u09A6\u09BE"]
  },
  {
    canonical: "leather",
    terms: ["leather", "chamra", "\u099A\u09BE\u09AE\u09DC\u09BE", "\u099A\u09BE\u09AE\u09DC\u09BE\u09B0"]
  },
  {
    canonical: "cafeteria",
    terms: ["cafeteria", "canteen", "\u0995\u09CD\u09AF\u09BE\u09AB\u09C7\u099F\u09C7\u09B0\u09BF\u09DF\u09BE", "\u0995\u09CD\u09AF\u09BE\u09AB\u09C7\u099F\u09C7\u09B0\u09BF\u09AF\u09BC\u09BE", "\u0995\u09CD\u09AF\u09BE\u09A8\u09CD\u099F\u09BF\u09A8"]
  },
  {
    canonical: "library",
    terms: ["library", "\u09B2\u09BE\u0987\u09AC\u09CD\u09B0\u09C7\u09B0\u09BF", "\u09B2\u09BE\u0987\u09AC\u09CD\u09B0\u09C7\u09B0\u09C0"]
  },
  {
    canonical: "bus",
    terms: ["bus", "transport", "\u09AC\u09BE\u09B8", "\u099F\u09CD\u09B0\u09BE\u09A8\u09CD\u09B8\u09AA\u09CB\u09B0\u09CD\u099F"]
  }
];
var EXTRA_MATCH_GROUPS = [
  { canonical: "green", terms: ["green", "shobuj", "sobuj", "\u09B8\u09AC\u09C1\u099C"] },
  { canonical: "green", terms: ["olive", "\u099C\u09B2\u09AA\u09BE\u0987", "\u0985\u09B2\u09BF\u09AD"] },
  { canonical: "green", terms: ["mint", "\u09AE\u09BF\u09A8\u09CD\u099F", "\u09AA\u09C1\u09A6\u09BF\u09A8\u09BE"] },
  { canonical: "green", terms: ["teal", "\u099F\u09BF\u09B2"] },
  { canonical: "yellow", terms: ["yellow", "holud", "\u09B9\u09B2\u09C1\u09A6"] },
  { canonical: "orange", terms: ["orange", "komola", "\u0995\u09AE\u09B2\u09BE"] },
  { canonical: "purple", terms: ["purple", "beguni", "\u09AC\u09C7\u0997\u09C1\u09A8\u09BF", "\u09AC\u09C7\u0997\u09C1\u09A8\u09C0"] },
  { canonical: "purple", terms: ["lavender", "\u09B2\u09CD\u09AF\u09BE\u09AD\u09C7\u09A8\u09CD\u09A1\u09BE\u09B0"] },
  { canonical: "blue", terms: ["navy", "\u09A8\u09C7\u09AD\u09BF"] },
  { canonical: "brown", terms: ["tan"] },
  { canonical: "grey", terms: ["grey", "gray", "\u09A7\u09C2\u09B8\u09B0"] },
  { canonical: "silver", terms: ["silver", "rupali", "\u09B0\u09C1\u09AA\u09BE\u09B2\u09BF", "\u09B0\u09C2\u09AA\u09BE\u09B2\u09BF"] },
  { canonical: "gold", terms: ["gold", "sonali", "\u09B8\u09CB\u09A8\u09BE\u09B2\u09BF"] },
  { canonical: "bronze", terms: ["bronze", "\u09AC\u09CD\u09B0\u09CB\u099E\u09CD\u099C"] },
  { canonical: "pink", terms: ["pink", "golapi", "\u0997\u09CB\u09B2\u09BE\u09AA\u09BF"] },
  { canonical: "remote", terms: ["remote", "\u09B0\u09BF\u09AE\u09CB\u099F"] },
  { canonical: "wired", terms: ["wired", "\u09A4\u09BE\u09B0\u0993\u09AF\u09BC\u09BE\u09B2\u09BE", "\u09A4\u09BE\u09B0\u0993\u09DF\u09BE\u09B2\u09BE", "\u09A4\u09BE\u09B0\u09AF\u09C1\u0995\u09CD\u09A4"] },
  { canonical: "wireless", terms: ["wireless", "\u09A4\u09BE\u09B0\u09AC\u09BF\u09B9\u09C0\u09A8", "\u0993\u09AF\u09BC\u09CD\u09AF\u09BE\u09B0\u09B2\u09C7\u09B8", "\u0993\u09DF\u09CD\u09AF\u09BE\u09B0\u09B2\u09C7\u09B8"] }
];
var COLOR_CONCEPTS = /* @__PURE__ */ new Set([
  "black",
  "brown",
  "blue",
  "red",
  "white",
  "green",
  "yellow",
  "orange",
  "purple",
  "grey",
  "silver",
  "gold",
  "bronze",
  "pink"
]);
var KIND_TERMS = [
  { kind: "wallet", terms: ["wallet", "purse", "moneybag", "manibag", "money bag", "\u09AE\u09BE\u09A8\u09BF\u09AC\u09CD\u09AF\u09BE\u0997", "\u09AA\u09BE\u09B0\u09CD\u09B8", "\u0993\u09DF\u09BE\u09B2\u09C7\u099F"] },
  { kind: "earbuds", terms: ["earbuds", "airpods", "earphone", "earphones", "pods", "tws", "\u0987\u09DF\u09BE\u09B0\u09AC\u09BE\u09A1\u09B8", "\u0987\u09DF\u09BE\u09B0\u09AB\u09CB\u09A8", "\u098F\u09DF\u09BE\u09B0\u09AA\u09A1\u09B8"] },
  { kind: "headphones", terms: ["headphone", "headphones", "headset", "\u09B9\u09C7\u09A1\u09AB\u09CB\u09A8"] },
  { kind: "id_card", terms: ["id card", "student id", "lanyard", "\u0986\u0987\u09A1\u09BF", "\u0986\u0987\u09A1\u09BF \u0995\u09BE\u09B0\u09CD\u09A1", "\u09AA\u09B0\u09BF\u099A\u09DF\u09AA\u09A4\u09CD\u09B0"] },
  { kind: "watch", terms: ["watch", "smartwatch", "ghori", "ghari", "\u0998\u09DC\u09BF", "\u09B9\u09BE\u09A4\u0998\u09DC\u09BF"] },
  { kind: "keys", terms: ["key", "keys", "keychain", "bike key", "chabi", "chaby", "\u099A\u09BE\u09AC\u09BF"] },
  { kind: "powerbank", terms: ["powerbank", "power bank", "anker", "\u09AA\u09BE\u0993\u09DF\u09BE\u09B0 \u09AC\u09CD\u09AF\u09BE\u0982\u0995", "\u09AA\u09BE\u0993\u09DF\u09BE\u09B0\u09AC\u09CD\u09AF\u09BE\u0982\u0995"] },
  { kind: "charger", terms: ["charger", "\u099A\u09BE\u09B0\u09CD\u099C\u09BE\u09B0"] },
  { kind: "mouse", terms: ["mouse", "\u09AE\u09BE\u0989\u09B8"] },
  { kind: "phone", terms: ["phone", "mobile", "smartphone", "iphone", "\u09AB\u09CB\u09A8", "\u09AE\u09CB\u09AC\u09BE\u0987\u09B2"] },
  { kind: "laptop", terms: ["laptop", "macbook", "notebook", "\u09B2\u09CD\u09AF\u09BE\u09AA\u099F\u09AA"] },
  { kind: "glasses", terms: ["glasses", "spectacles", "sunglasses", "choshma", "chosma", "\u099A\u09B6\u09AE\u09BE"] },
  { kind: "bag", terms: ["bag", "backpack", "schoolbag", "\u09AC\u09CD\u09AF\u09BE\u0997", "\u09AC\u09CD\u09AF\u09BE\u0995\u09AA\u09CD\u09AF\u09BE\u0995"] },
  { kind: "umbrella", terms: ["umbrella", "chata", "chhata", "\u099B\u09BE\u09A4\u09BE"] },
  { kind: "water_bottle", terms: ["bottle", "flask", "botol", "\u09AC\u09CB\u09A4\u09B2"] },
  { kind: "remote", terms: ["remote", "\u09B0\u09BF\u09AE\u09CB\u099F"] }
];
var AMBIGUOUS_COLOR = /(?:uncertain|unknown|unsure|multicolou?red?|multi[- ]?colou?red?|various colou?rs?|different colou?rs?|any colou?r|shade uncertain|probabl[ey]|maybe|perhaps)|(?:নিশ্চিত\s*নয়|নিশ্চিত\s*না|বহু\s*রঙ|নানা\s*রঙ)|(?:rong\s+(?:ta\s+)?nishchit\s+(?:na|noy))/iu;
var MODEL_PATTERN = /\b[A-Za-z]{1,6}-?\d{1,6}[A-Za-z]{0,4}\b/g;
function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function termRegex(term) {
  return new RegExp(`(^|[^\\p{L}\\p{M}\\p{N}])(${escapeRegExp(term)})(?=$|[^\\p{L}\\p{M}\\p{N}])`, "giu");
}
function compileGroups(groups) {
  return groups.flatMap(
    (group) => group.terms.map((term) => ({ key: group.canonical, term, regex: termRegex(term) }))
  );
}
var COMPILED_CONCEPTS = compileGroups(CONCEPT_GROUPS).filter((entry) => entry.term !== "samsung").concat(compileGroups(EXTRA_MATCH_GROUPS));
var COMPILED_KINDS = KIND_TERMS.flatMap(
  (group) => group.terms.map((term) => ({ key: group.kind, regex: termRegex(term) }))
);
var ITEM_WORDS = new Set([...KIND_TERMS, ...[...CONCEPT_GROUPS, ...EXTRA_MATCH_GROUPS].filter(({ canonical }) => COLOR_CONCEPTS.has(canonical) || canonical === "leather")].flatMap(({ terms }) => terms.flatMap((term) => term.split(" "))));
var REPORT_WORDS = new Set("the and but for from has have had with without this that was were not near outside inside lost found missing please left picked campus library cafeteria room floor item object thing student anyone someone small large plain usual common wireless charging case cover strap color colour \u0986\u09AE\u09BE\u09B0 \u098F\u0995\u099F\u09BF \u098F\u0995\u099F\u09BE \u09B8\u09BE\u09A5\u09C7 \u099B\u09BF\u09B2 \u09AA\u09BE\u0993\u09DF\u09BE \u09B9\u09BE\u09B0\u09BE\u09A8\u09CB".split(" "));
var HANDLING_WORDS = new Set("contact call email message notify collect claim pickup retrieve return visit ask reach bring reception desk counter \u09AF\u09CB\u0997\u09BE\u09AF\u09CB\u0997 \u09B8\u0982\u0997\u09CD\u09B0\u09B9 \u09AB\u09C7\u09B0\u09A4 \u09AF\u09CB\u0997\u09BE\u09AF\u09CB\u0997\u09C7\u09B0 jogajog".split(" "));
var NEGATOR_BEFORE = /(?:^|[^\p{L}\p{M}\p{N}])(?:not|no|without|never|except|isn['’]?t|wasn['’]?t|aren['’]?t)(?:\s+\S+){0,6}\s*$/iu;
var NEGATOR_AFTER = /^\s*(?:not|no|nei|nai|noy|na|নয়|নয়|নেই|নাই|নয\u09BC|ন\u09AF\u09BC)(?=$|[^\p{L}\p{M}\p{N}])/iu;
function isNegated(text3, start, end) {
  const before = text3.slice(Math.max(0, start - 90), start);
  const clauseBreak = Math.max(
    before.lastIndexOf(","),
    before.lastIndexOf("."),
    before.lastIndexOf(";"),
    before.lastIndexOf("\n")
  );
  const clause = before.slice(clauseBreak + 1);
  if (NEGATOR_BEFORE.test(clause)) return true;
  const after = text3.slice(end, end + 24);
  return NEGATOR_AFTER.test(after);
}
function collectMatches(text3, compiled) {
  const affirmative = /* @__PURE__ */ new Set();
  const negated = /* @__PURE__ */ new Set();
  for (const entry of compiled) {
    entry.regex.lastIndex = 0;
    let match;
    while ((match = entry.regex.exec(text3)) !== null) {
      const start = match.index + match[1].length;
      const end = start + match[2].length;
      if (isNegated(text3, start, end)) negated.add(entry.key);
      else affirmative.add(entry.key);
      if (match[0].length === 0) entry.regex.lastIndex++;
    }
  }
  return { affirmative, negated };
}
function hasBanglaScript(text3) {
  return /[\u0980-\u09FF]/.test(text3);
}
function extractKinds(text3) {
  return Array.from(collectMatches(text3, COMPILED_KINDS).affirmative);
}
function analyzeText(text3) {
  const { affirmative, negated } = collectMatches(text3, COMPILED_CONCEPTS);
  const models = /* @__PURE__ */ new Set();
  MODEL_PATTERN.lastIndex = 0;
  let match;
  while ((match = MODEL_PATTERN.exec(text3)) !== null) {
    models.add(match[0].toUpperCase().replace(/[^A-Z0-9]/g, ""));
  }
  const concepts = Array.from(affirmative);
  return {
    concepts,
    negated: Array.from(negated),
    negatedOnly: Array.from(negated).filter((concept) => !affirmative.has(concept)),
    colors: concepts.filter((concept) => COLOR_CONCEPTS.has(concept)),
    colorAmbiguous: AMBIGUOUS_COLOR.test(text3),
    kinds: extractKinds(text3),
    models: Array.from(models).filter(Boolean)
  };
}
function extractAlertAnchors(title, description, analysis) {
  const anchors = /* @__PURE__ */ new Set();
  if (analysis.negated.length || analysis.colorAmbiguous) return anchors;
  for (const match of title.matchAll(MODEL_PATTERN)) {
    const code = match[0], prefix = title.slice(0, match.index);
    if (!/\d{2}/.test(code) || !/[a-z]$/i.test(code) && !/\bmodel\s*[:#-]?\s*$/i.test(prefix)) continue;
    if (/(?:^|[^\p{L}\p{M}\p{N}])(?:room|building|block|gate|hall|floor|desk|zone|near|at|in|রুম|কক্ষ|ভবন|গেট)\s*[:#-]?\s*$/iu.test(prefix)) continue;
    for (const kind of analysis.kinds) anchors.add(`model:${kind}:${code.toUpperCase().replace(/-/g, "")}`);
  }
  sentence: for (const text3 of `${title}
${description}`.toLowerCase().split(/[.!?;\r\n\u0964\u0965\u2028\u2029]+/u)) {
    for (const clause of text3.split(/[^\p{L}\p{M}\p{N}\p{Zs}\t]+/u)) {
      const words = clause.trim().split(/\s+/u);
      for (let i = 0; i < words.length; i++) {
        if (HANDLING_WORDS.has(words[i]) || words[i] === "pick" && words[i + 1] === "up") continue sentence;
        if (i < 2) continue;
        const phrase = words.slice(i - 2, i + 1);
        if (phrase.some((w) => w.length < 3 || REPORT_WORDS.has(w) || !/^[\p{L}\p{M}]+$/u.test(w))) continue;
        if (new Set(phrase).size === 3 && phrase.filter((w) => ITEM_WORDS.has(w)).length === 1) anchors.add(phrase.join(" "));
      }
    }
  }
  return anchors;
}
function extractEmbeddingConcepts(text3) {
  const lower = text3.toLowerCase();
  const found = /* @__PURE__ */ new Set();
  for (const group of CONCEPT_GROUPS) {
    for (const term of group.terms) {
      const matched = hasBanglaScript(term) ? termRegex(term).test(lower) : lower.includes(term);
      if (matched) {
        found.add(group.canonical);
        break;
      }
    }
  }
  return Array.from(found);
}
function extractConcepts(text3) {
  return analyzeText(text3).concepts;
}
function normalizeForEmbedding(text3) {
  const concepts = extractEmbeddingConcepts(text3);
  if (concepts.length === 0) return text3.trim();
  return `${text3.trim()} [concepts: ${concepts.join(", ")}]`;
}
function tokenizeNormalized(text3, concepts = extractConcepts(text3)) {
  const cleaned = text3.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/).filter((t) => t.length > 1);
  const tokens = new Set(cleaned);
  for (const concept of concepts) {
    tokens.add(`concept:${concept}`);
  }
  return tokens;
}

// src/ai/provider.ts
init_config();
import os from "node:os";
import path3 from "node:path";
var GeminiEmbeddingProvider = class {
  name = "gemini";
  status = "configured";
  apiKey;
  constructor(apiKey) {
    this.apiKey = apiKey;
  }
  async embedText(text3) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${this.apiKey}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "models/text-embedding-004",
          content: { parts: [{ text: normalizeForEmbedding(text3) }] }
        })
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data.embedding?.values ?? null;
    } catch {
      return null;
    }
  }
};
var OpenAIEmbeddingProvider = class {
  name = "openai";
  status = "configured";
  apiKey;
  constructor(apiKey) {
    this.apiKey = apiKey;
  }
  async embedText(text3) {
    try {
      const res = await fetch("https://api.openai.com/v1/embeddings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`
        },
        body: JSON.stringify({
          model: "text-embedding-3-small",
          input: normalizeForEmbedding(text3)
        })
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data.data?.[0]?.embedding ?? null;
    } catch {
      return null;
    }
  }
};
var LocalTransformersProvider = class {
  name = "local-onnx";
  extractorPromise = null;
  failed = false;
  loaded = false;
  get status() {
    if (this.failed) return "unavailable";
    if (this.loaded) return "ready";
    return this.extractorPromise ? "loading" : "idle";
  }
  async getExtractor() {
    if (this.failed) return null;
    if (!this.extractorPromise) {
      this.extractorPromise = (async () => {
        try {
          const { env, pipeline } = await import("@huggingface/transformers");
          if (IS_VERCEL) env.cacheDir = path3.join(os.tmpdir(), "campusfind-model-cache");
          const extractor = await pipeline(
            "feature-extraction",
            "Xenova/paraphrase-multilingual-MiniLM-L12-v2",
            { dtype: "q8" }
          );
          this.loaded = true;
          return extractor;
        } catch {
          console.warn("[AI] Local inference unavailable; matching is using the lexical fallback.");
          this.failed = true;
          return null;
        }
      })();
    }
    return this.extractorPromise;
  }
  async embedText(text3) {
    const extractor = await this.getExtractor();
    if (!extractor) return null;
    try {
      const output = await extractor(normalizeForEmbedding(text3), {
        pooling: "mean",
        normalize: true
      });
      return Array.from(output.data);
    } catch {
      this.failed = true;
      console.warn("[AI] Local inference failed; matching is using the lexical fallback.");
      return null;
    }
  }
};
var LexicalOnlyProvider = class {
  name = "lexical-crosslingual";
  status = "fallback";
  async embedText() {
    return null;
  }
};
var cachedProvider = null;
function getEmbeddingProvider() {
  if (cachedProvider) return cachedProvider;
  const mode = config.aiProvider;
  if (mode === "gemini" && config.geminiApiKey) {
    cachedProvider = new GeminiEmbeddingProvider(config.geminiApiKey);
  } else if (mode === "openai" && config.openaiApiKey) {
    cachedProvider = new OpenAIEmbeddingProvider(config.openaiApiKey);
  } else if (mode === "local") {
    cachedProvider = new LocalTransformersProvider();
  } else if (mode === "lexical") {
    cachedProvider = new LexicalOnlyProvider();
  } else {
    if (config.geminiApiKey) {
      cachedProvider = new GeminiEmbeddingProvider(config.geminiApiKey);
    } else if (config.openaiApiKey) {
      cachedProvider = new OpenAIEmbeddingProvider(config.openaiApiKey);
    } else if (!IS_VERCEL) {
      cachedProvider = new LocalTransformersProvider();
    } else {
      cachedProvider = new LexicalOnlyProvider();
    }
  }
  return cachedProvider;
}
function getEmbeddingProviderStatus() {
  const provider = getEmbeddingProvider();
  return { provider: provider.name, status: provider.status };
}

// src/ai/matcher.ts
var BOILERPLATE_DESCRIPTION = /no additional public details provided\.?/gi;
var PUBLISHED_MATCH_SCORE = 55;
var LEXICAL_RECORD = "[campusfind:scorer:v1:lexical]";
var NEURAL_RECORD = "[campusfind:scorer:v1:neural-assisted]";
function publicDescription(description) {
  return description.replace(BOILERPLATE_DESCRIPTION, " ").trim();
}
function comparableText(item) {
  return `${item.title} ${item.description}`.replace(BOILERPLATE_DESCRIPTION, " ").replace(/\s+/g, " ").trim();
}
function isValidVector(vector) {
  if (!Array.isArray(vector) || vector.length === 0) return false;
  if (!vector.every((value) => typeof value === "number" && Number.isFinite(value))) return false;
  return vector.some((value) => value !== 0);
}
var DETAIL_PARTS = /* @__PURE__ */ new Set([
  "body",
  "wallet",
  "purse",
  "zipper",
  "handle",
  "cap",
  "lid",
  "wheel",
  "case",
  "cover",
  "sleeve",
  "strap",
  "tag",
  "sticker",
  "panel",
  "panels",
  "kapor",
  "cloth",
  "zip",
  "pull",
  "jack",
  "receiver",
  "leaf",
  "star",
  "panda",
  "bottle",
  "mouse",
  "key",
  "keys",
  "glasses",
  "choshma",
  "\u09B9\u09BE\u09A4\u09B2",
  "\u09A2\u09BE\u0995\u09A8\u09BE",
  "\u0995\u09CD\u09AF\u09BE\u09AA",
  "\u099A\u09BE\u0995\u09BE",
  "\u0995\u09C7\u09B8",
  "\u09B8\u09CD\u099F\u09BF\u0995\u09BE\u09B0",
  "\u09AA\u09BE\u09A4\u09BE",
  "\u09AA\u09CD\u09AF\u09BE\u09A8\u09C7\u09B2",
  "\u0995\u09BE\u09AA\u09A1\u09BC",
  "\u0995\u09BE\u09AA\u09DC",
  "\u09B9\u09C1\u0987\u09B2",
  "closure"
]);
var DETAIL_PART_ALIASES = /* @__PURE__ */ new Map([
  ["panels", "panel"],
  ["kapor", "panel"],
  ["cloth", "panel"],
  ["\u09AA\u09CD\u09AF\u09BE\u09A8\u09C7\u09B2", "panel"],
  ["\u0995\u09BE\u09AA\u09A1\u09BC", "panel"],
  ["\u0995\u09BE\u09AA\u09DC", "panel"],
  ["zip", "zipper"],
  ["pull", "zipper"],
  ["cap", "closure"],
  ["lid", "closure"],
  ["\u09B9\u09C1\u0987\u09B2", "wheel"]
]);
var CONFLICT_PARTS = /* @__PURE__ */ new Set(["body", "zipper", "handle", "closure", "cap", "lid", "wheel", "panel", "panels", "key", "keys", "\u09AA\u09CD\u09AF\u09BE\u09A8\u09C7\u09B2", "\u0995\u09BE\u09AA\u09A1\u09BC", "\u0995\u09BE\u09AA\u09DC"]);
var ATTRIBUTE_ALIASES = /* @__PURE__ */ new Map([
  ["black", "black"],
  ["kalo", "black"],
  ["\u0995\u09BE\u09B2\u09CB", "black"],
  ["brown", "brown"],
  ["badami", "brown"],
  ["\u09AC\u09BE\u09A6\u09BE\u09AE\u09C0", "brown"],
  ["\u09AC\u09BE\u09A6\u09BE\u09AE\u09BF", "brown"],
  ["blue", "blue"],
  ["nil", "blue"],
  ["neel", "blue"],
  ["\u09A8\u09C0\u09B2", "blue"],
  ["cobalt", "blue"],
  ["navy", "blue"],
  ["red", "red"],
  ["lal", "red"],
  ["\u09B2\u09BE\u09B2", "red"],
  ["white", "white"],
  ["sada", "white"],
  ["shada", "white"],
  ["\u09B8\u09BE\u09A6\u09BE", "white"],
  ["green", "green"],
  ["shobuj", "green"],
  ["sobuj", "green"],
  ["\u09B8\u09AC\u09C1\u099C", "green"],
  ["yellow", "yellow"],
  ["holud", "yellow"],
  ["\u09B9\u09B2\u09C1\u09A6", "yellow"],
  ["grey", "grey"],
  ["gray", "grey"],
  ["\u09A7\u09C2\u09B8\u09B0", "grey"],
  ["silver", "silver"],
  ["rupali", "silver"],
  ["\u09B0\u09C1\u09AA\u09BE\u09B2\u09BF", "silver"],
  ["\u09B0\u09C2\u09AA\u09BE\u09B2\u09BF", "silver"],
  ["brass", "brass"],
  ["\u09AA\u09BF\u09A4\u09B2", "brass"]
]);
var GENERIC_DETAIL_WORDS = new Set(
  "a an the and or but with this that was were lost found missing item object thing wallet purse bag backpack bottle water earbuds earbud earphones headphones key keys glasses umbrella mouse black brown blue red white green yellow grey gray silver brass leather".split(" ")
);
var DISTINCTIVE_CONCEPTS = /* @__PURE__ */ new Set(["closure_cap", "crescent_mark", "wired", "wireless"]);
function extractAttributeBindings(text3, analysis) {
  if (analysis.colorAmbiguous) return /* @__PURE__ */ new Set();
  const words = text3.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/u).filter(Boolean);
  const bindings = /* @__PURE__ */ new Set();
  const partName = (word) => {
    const stem = word.replace(/(?:ের|টা|টি|টা)$/u, "");
    return DETAIL_PART_ALIASES.get(stem) ?? stem;
  };
  const addBinding = (attribute, word) => {
    const part = partName(word);
    if (DETAIL_PARTS.has(word) || DETAIL_PARTS.has(part)) bindings.add(`${attribute}:${part}`);
  };
  for (let i = 0; i < words.length; i++) {
    const attribute = ATTRIBUTE_ALIASES.get(words[i]);
    if (!attribute || !analysis.colors.includes(attribute) && attribute !== "brass") continue;
    for (let j = i + 1; j <= Math.min(i + 4, words.length - 1); j++) {
      addBinding(attribute, words[j]);
    }
    for (let j = Math.max(0, i - 4); j < i; j++) {
      addBinding(attribute, words[j]);
    }
  }
  return bindings;
}
function conflictingBindings(a, b) {
  const attributesByPart = (bindings) => {
    const parts = /* @__PURE__ */ new Map();
    for (const binding of bindings) {
      const separator = binding.indexOf(":");
      const attribute = binding.slice(0, separator), part = binding.slice(separator + 1);
      const values = parts.get(part) ?? /* @__PURE__ */ new Set();
      values.add(attribute);
      parts.set(part, values);
    }
    return parts;
  };
  const partsA = attributesByPart(a), partsB = attributesByPart(b);
  for (const [part, attributesA] of partsA) {
    const attributesB = partsB.get(part);
    if (!attributesB || !CONFLICT_PARTS.has(part)) continue;
    if (![...attributesA].some((attribute) => attributesB.has(attribute))) return true;
  }
  return false;
}
function detectConflict(a, b, bindingsA = /* @__PURE__ */ new Set(), bindingsB = /* @__PURE__ */ new Set()) {
  if (a.kinds.length > 0 && b.kinds.length > 0 && !a.kinds.some((kind) => b.kinds.includes(kind))) {
    return `Incompatible item type (${a.kinds[0].replace(/_/g, " ")} vs ${b.kinds[0].replace(/_/g, " ")})`;
  }
  if (a.models.length > 0 && b.models.length > 0 && !a.models.some((model) => b.models.includes(model))) {
    return `Conflicting model details (${a.models[0]} vs ${b.models[0]})`;
  }
  const contradiction = a.negatedOnly.find((concept) => b.concepts.includes(concept)) ?? b.negatedOnly.find((concept) => a.concepts.includes(concept));
  if (contradiction) {
    return `Contradicting details (${contradiction.replace(/_/g, " ")})`;
  }
  if (a.concepts.includes("wired") && b.concepts.includes("wireless") || a.concepts.includes("wireless") && b.concepts.includes("wired")) {
    return "Contradicting details (wired vs wireless)";
  }
  if (!a.colorAmbiguous && !b.colorAmbiguous && a.colors.length > 0 && b.colors.length > 0) {
    if (!a.colors.some((color) => b.colors.includes(color))) {
      return `Different color details (${a.colors[0]} vs ${b.colors[0]})`;
    }
  }
  if (conflictingBindings(bindingsA, bindingsB)) return "Conflicting part details";
  return null;
}
function buildItemText(item) {
  return [item.title, publicDescription(item.description), item.category, item.zone, item.locationDetail || ""].map((field) => field.trim()).filter(Boolean).join(" \xB7 ");
}
async function getEmbedding(text3) {
  try {
    const provider = getEmbeddingProvider();
    const vector = await provider.embedText(text3);
    return isValidVector(vector) ? vector : null;
  } catch {
    return null;
  }
}
function parseEmbedding(item) {
  if (isValidVector(item.embedding)) return item.embedding;
  if (!item.embeddingJson) return null;
  try {
    const parsed = JSON.parse(item.embeddingJson);
    return isValidVector(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    if (!Number.isFinite(a[i]) || !Number.isFinite(b[i])) return 0;
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return Math.max(0, Math.min(1, dot / denom));
}
function lexicalSimilarity(textA, textB, a = analyzeText(textA), b = analyzeText(textB)) {
  const tokensA = tokenizeNormalized(textA, a.concepts);
  const tokensB = tokenizeNormalized(textB, b.concepts);
  const sharedConcepts = a.concepts.filter((c) => b.concepts.includes(c));
  let overlap = 0;
  for (const tok of tokensA) {
    if (tokensB.has(tok)) {
      overlap += tok.startsWith("concept:") ? 2.2 : 1;
    }
  }
  const denom = Math.max(1, Math.min(tokensA.size, tokensB.size) + 1.5);
  const tokenScore = Math.min(1, overlap / denom);
  const conceptBoost = sharedConcepts.length > 0 ? Math.min(0.45, 0.25 + sharedConcepts.length * 0.12) : 0;
  return {
    score: Math.min(1, Math.max(tokenScore, tokenScore * 0.65 + conceptBoost)),
    sharedConcepts
  };
}
function computeTimeScore(timeA, timeB) {
  if (!timeA || !timeB || !Number.isFinite(timeA) || !Number.isFinite(timeB)) return { score: 0, label: null };
  const diffHours = Math.abs(timeA - timeB) / (3600 * 1e3);
  if (diffHours === 0) return { score: 1, label: "Same occurrence time" };
  if (diffHours < 1) return { score: 1, label: "Reported less than 1h apart" };
  if (diffHours <= 3) return { score: 1, label: `Reported ${Math.round(diffHours)}h apart` };
  if (diffHours <= 12) return { score: 0.8, label: `Reported ${Math.round(diffHours)}h apart` };
  if (diffHours <= 48) return { score: 0.55, label: "Reported within 2 days" };
  if (diffHours <= 168) return { score: 0.3, label: null };
  return { score: 0.1, label: null };
}
function sameField(a, b) {
  return Boolean(a.trim()) && a.trim().toLowerCase() === b.trim().toLowerCase();
}
var publicComparisonFields = [
  ["title", "Title"],
  ["description", "Description"],
  ["category", "Category"],
  ["zone", "Zone"],
  ["locationDetail", "Location detail"],
  ["occurredAt", "Occurrence time (UTC)"]
];
function comparisonValue(item, key3) {
  if (key3 === "occurredAt") return item.occurredAt && Number.isFinite(new Date(item.occurredAt).getTime()) ? item.occurredAt : null;
  const value = item[key3]?.trim();
  if (key3 === "description" && /^no additional public details provided\.?$/i.test(value || "")) return null;
  return value || null;
}
function summaryQuote(value) {
  if (value === null) return "not specified";
  const text3 = typeof value === "number" ? new Date(value).toISOString() : value;
  return JSON.stringify(text3.length > 120 ? `${text3.slice(0, 117)}...` : text3);
}
function describeMatch(lost, found, storedReasons) {
  const tag = storedReasons.at(-1);
  const method = tag === NEURAL_RECORD ? "neural-assisted" : tag === LEXICAL_RECORD ? "lexical" : "unrecorded";
  const shared = [], different = [], missing = [];
  const foundKinds = extractKinds(comparableText(found));
  const sharedKinds = extractKinds(comparableText(lost)).filter((kind) => foundKinds.includes(kind)).map((kind) => kind.replace(/_/g, " "));
  if (sharedKinds.length) shared.push(`Both texts mention: ${sharedKinds.join(", ")}`);
  const fields = publicComparisonFields.map(([key3, label]) => {
    const a = comparisonValue(lost, key3), b = comparisonValue(found, key3);
    const same = typeof a === "string" && typeof b === "string" ? sameField(a, b) : a === b;
    const state = a === null || b === null ? "missing" : same ? "shared" : "different";
    if (state === "shared") shared.push(`${label}: ${summaryQuote(a)}`);
    else if (a === null && b === null) missing.push(`${label}: neither report specified it`);
    else (state === "different" ? different : missing).push(`${label}: lost ${summaryQuote(a)}; found ${summaryQuote(b)}`);
    return { key: key3, state, lost: a, found: b };
  });
  return { reasons: method === "unrecorded" ? storedReasons : storedReasons.slice(0, -1), evidence: { method, shared, different, missing, fields, sharedKinds } };
}
function selectAlertCandidate(rankedOrUnsorted) {
  let best;
  let runnerUp = -Infinity;
  for (const candidate of rankedOrUnsorted) {
    if (!best || candidate.score > best.score) {
      runnerUp = best?.score ?? -Infinity;
      best = candidate;
    } else runnerUp = Math.max(runnerUp, candidate.score);
  }
  return best && best.alertEvidence && best.score >= PUBLISHED_MATCH_SCORE && best.score - runnerUp >= 10 ? best : void 0;
}
function computeMatch(a, b) {
  const textA = comparableText(a);
  const textB = comparableText(b);
  const aText = analyzeText(textA), bText = analyzeText(textB);
  const bindingsA = extractAttributeBindings(textA, aText);
  const bindingsB = extractAttributeBindings(textB, bText);
  const conflict = detectConflict(aText, bText, bindingsA, bindingsB);
  if (conflict || !textA || !textB) {
    return {
      score: 0,
      reasons: conflict ? [conflict, LEXICAL_RECORD] : [LEXICAL_RECORD],
      alertEvidence: false,
      breakdown: { text: 0, zone: 0, category: 0, time: 0 }
    };
  }
  const embA = parseEmbedding(a);
  const embB = parseEmbedding(b);
  const lex = lexicalSimilarity(textA, textB, aText, bText);
  const tokensA = tokenizeNormalized(textA, aText.concepts);
  const tokensB = tokenizeNormalized(textB, bText.concepts);
  const sharedSpecific = new Set(
    [...tokensA].filter((token) => !token.startsWith("concept:") && !GENERIC_DETAIL_WORDS.has(token) && tokensB.has(token))
  );
  const sharedModels = aText.models.filter((model) => bText.models.includes(model));
  const matchingBindings = [...bindingsA].filter((binding) => bindingsB.has(binding));
  const distinctiveBindings = matchingBindings.filter((binding) => CONFLICT_PARTS.has(binding.slice(binding.indexOf(":") + 1)));
  const sharedConceptCount = lex.sharedConcepts.length;
  const detailEvidence = sharedModels.length > 0 || distinctiveBindings.length > 1 || distinctiveBindings.length > 0 && sharedConceptCount >= 3;
  let textScore = lex.score;
  let usedNeural = false;
  if (embA && embB && embA.length === embB.length) {
    const neural = cosineSimilarity(embA, embB);
    const blended = 0.72 * neural + 0.28 * lex.score;
    textScore = detailEvidence ? Math.max(blended, lex.score) : blended;
    usedNeural = true;
  }
  const detailBoost = detailEvidence ? Math.min(0.16, distinctiveBindings.length * 0.06 + Math.min(0.08, sharedSpecific.size * 0.035)) : 0;
  textScore = Math.min(1, textScore + detailBoost);
  if (textScore <= 0) {
    return {
      score: 0,
      reasons: [usedNeural ? NEURAL_RECORD : LEXICAL_RECORD],
      alertEvidence: false,
      breakdown: { text: 0, zone: 0, category: 0, time: 0 }
    };
  }
  const sameZone = sameField(a.zone, b.zone);
  const zoneScore = sameZone ? 1 : 0;
  const sameCategory = sameField(a.category, b.category);
  const categoryScore = sameCategory ? 1 : 0;
  const time = computeTimeScore(a.occurredAt, b.occurredAt);
  const sharedKind = aText.kinds.some((kind) => bText.kinds.includes(kind));
  const metadataScale = sharedKind && sharedConceptCount <= 1 && lex.score < 0.55 && !detailEvidence ? 0.35 : 1;
  const rawScore = 0.58 * textScore + metadataScale * (0.18 * zoneScore + 0.14 * categoryScore + 0.1 * time.score);
  const finalScore = textScore < 0.12 && a.category.trim() && b.category.trim() && !sameCategory ? Math.round(rawScore * 55) : Math.min(98, Math.round(rawScore * 100) + (detailEvidence ? Math.min(10, sharedModels.length * 6 + distinctiveBindings.length * 4 + Math.min(4, sharedSpecific.size * 2)) : 0));
  const reasons = [];
  const isCrossLingual = hasBanglaScript(textA) !== hasBanglaScript(textB);
  if (isCrossLingual && textScore >= 0.35) {
    reasons.push("Cross-lingual NLP (BN\u2194EN)");
  } else if (textScore >= 0.4) {
    reasons.push(
      usedNeural ? `Semantic match (${Math.round(textScore * 100)}%)` : lex.sharedConcepts.length > 0 ? `Matched: ${lex.sharedConcepts.slice(0, 2).join(", ").replace(/_/g, " ")}` : "Strong text match"
    );
  }
  if (sameZone) reasons.push(`Same zone (${a.zone})`);
  if (sameCategory) reasons.push(`Same category (${a.category})`);
  if (time.label) reasons.push(time.label);
  const anchors = extractAlertAnchors(a.title, publicDescription(a.description), aText);
  const foundAnchors = extractAlertAnchors(b.title, publicDescription(b.description), bText);
  const sharedDistinctiveConcept = lex.sharedConcepts.some((concept) => DISTINCTIVE_CONCEPTS.has(concept));
  const alertEvidence = anchors.size > 0 && Array.from(foundAnchors).some((key3) => anchors.has(key3)) || distinctiveBindings.length >= 2 || distinctiveBindings.length > 0 && sharedDistinctiveConcept;
  return {
    score: finalScore,
    reasons: [...reasons.slice(0, 4), usedNeural ? NEURAL_RECORD : LEXICAL_RECORD],
    alertEvidence,
    breakdown: {
      text: Math.round(textScore * 100),
      zone: Math.round(zoneScore * 100),
      category: Math.round(categoryScore * 100),
      time: Math.round(time.score * 100)
    }
  };
}
async function scoreSearchQuery(query, item, queryEmbedding) {
  const qLower = query.trim().toLowerCase();
  const haystack = `${item.title} ${item.description} ${item.zone} ${item.publicSubplace || ""} ${item.locationDetail || ""} ${item.category}`.toLowerCase();
  if (haystack.includes(qLower)) {
    return { score: 1, reason: null };
  }
  const lex = lexicalSimilarity(query, `${item.title} ${item.description} ${item.zone} ${item.publicSubplace || ""} ${item.category}`);
  const crossLingual = hasBanglaScript(query) !== hasBanglaScript(`${item.title} ${item.description}`);
  const itemEmb = parseEmbedding(item);
  if (itemEmb) {
    const qEmb = await queryEmbedding();
    if (qEmb && qEmb.length === itemEmb.length) {
      const neural = cosineSimilarity(qEmb, itemEmb);
      const blended = 0.68 * neural + 0.32 * lex.score;
      if (blended >= 0.38) {
        return {
          score: blended,
          reason: crossLingual ? "Matched via BN\u2194EN AI" : `Semantic ${Math.round(blended * 100)}%`
        };
      }
    }
  }
  if (lex.score >= 0.3) {
    return {
      score: lex.score,
      reason: crossLingual ? "Matched via BN\u2194EN" : "Concept match"
    };
  }
  return { score: 0, reason: null };
}

// src/db/init.ts
init_config();

// src/db/fixture-photo.ts
import { readFile } from "node:fs/promises";

// src/services/media.ts
init_config();
import fs2 from "node:fs";
import path4 from "node:path";
import crypto from "node:crypto";
import { HTTPException } from "hono/http-exception";
function uploadedPhotos(value) {
  const selected = Array.isArray(value) ? value : value === void 0 ? [] : [value];
  const photos = selected.filter((value2) => value2 !== "" && !(value2 instanceof File && value2.size === 0 && !value2.name));
  if (photos.length > config.maxItemPhotos) throw new HTTPException(400, { message: `Choose at most ${config.maxItemPhotos} photos per item.` });
  let totalBytes = 0;
  for (const photo of photos) {
    if (!(photo instanceof File) || !photo.size) throw new HTTPException(400, { message: "Choose a non-empty photo of the item." });
    if (photo.size > config.maxPhotoBytes) throw new HTTPException(400, { message: `Images must be at most ${config.maxPhotoBytes / 1048576} MiB each.` });
    if (!["image/jpeg", "image/png", "image/webp"].includes(photo.type)) throw new HTTPException(400, { message: "Use JPEG, PNG or WebP photos." });
    totalBytes += photo.size;
  }
  if (totalBytes > config.maxPhotoBytes) throw new HTTPException(400, { message: `Photos must total at most ${config.maxPhotoBytes / 1048576} MiB.` });
  return photos;
}
async function processUploadedImages(photos, sensitive) {
  const processed = [];
  try {
    for (const photo of photos) processed.push(await processUploadedImage(Buffer.from(await photo.arrayBuffer()), sensitive));
    return processed;
  } catch (error) {
    processed.forEach(cleanupUploadedImage);
    throw error;
  }
}
var PUBLIC_UPLOAD_DIR = path4.resolve("uploads/public");
var PRIVATE_UPLOAD_DIR = path4.resolve("uploads/private");
function ensureUploadDirs() {
  if (!fs2.existsSync(PUBLIC_UPLOAD_DIR)) fs2.mkdirSync(PUBLIC_UPLOAD_DIR, { recursive: true });
  if (!fs2.existsSync(PRIVATE_UPLOAD_DIR)) fs2.mkdirSync(PRIVATE_UPLOAD_DIR, { recursive: true });
}
async function processUploadedImage(buffer, sensitive, storage = config.storageMode) {
  const id = crypto.randomUUID();
  let originalOut;
  let publicOut;
  try {
    const sharpMod = await import("sharp");
    const sharp = sharpMod.default;
    originalOut = await sharp(buffer).rotate().resize(800, 600, { fit: "cover" }).jpeg({ quality: 82 }).toBuffer();
    if (sensitive) {
      publicOut = await sharp(originalOut).blur(20).modulate({ brightness: 0.92 }).jpeg({ quality: 72 }).toBuffer();
    } else {
      publicOut = originalOut;
    }
  } catch (cause) {
    throw new HTTPException(400, {
      message: "Unable to process image. Please upload a valid image.",
      cause
    });
  }
  if (storage === "db") {
    return {
      publicImageUrl: `data:image/jpeg;base64,${publicOut.toString("base64")}`,
      privateImageUrl: `data:image/jpeg;base64,${originalOut.toString("base64")}`
    };
  }
  ensureUploadDirs();
  const publicFilename = `${id}${sensitive ? "_masked" : ""}.jpg`;
  const privateFilename = `${id}_orig.jpg`;
  const media = {
    publicImageUrl: `/api/uploads/public/${publicFilename}`,
    privateImageUrl: `/api/uploads/private/${privateFilename}`
  };
  try {
    fs2.writeFileSync(path4.join(PUBLIC_UPLOAD_DIR, publicFilename), publicOut);
    fs2.writeFileSync(path4.join(PRIVATE_UPLOAD_DIR, privateFilename), originalOut);
  } catch (error) {
    cleanupUploadedImage(media);
    throw error;
  }
  return media;
}
function cleanupUploadedImage(media) {
  for (const [url, directory, pattern] of [
    [media.publicImageUrl, PUBLIC_UPLOAD_DIR, /^\/api\/uploads\/public\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}(?:_masked)?\.jpg)$/],
    [media.privateImageUrl, PRIVATE_UPLOAD_DIR, /^\/api\/uploads\/private\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}_orig\.jpg)$/]
  ]) {
    if (!url) continue;
    const match = pattern.exec(url);
    if (!match || match[0] !== url) continue;
    try {
      fs2.unlinkSync(path4.join(directory, match[1]));
    } catch {
    }
  }
}
async function readPrivateImage(url) {
  if (!url) return null;
  if (url.startsWith("data:image/jpeg;base64,")) {
    return Buffer.from(url.slice("data:image/jpeg;base64,".length), "base64");
  }
  const match = /^\/api\/uploads\/private\/([0-9a-f-]+_orig\.jpg)$/.exec(url);
  if (!match || match[0] !== url) return null;
  try {
    return fs2.readFileSync(path4.join(PRIVATE_UPLOAD_DIR, match[1]));
  } catch {
    return null;
  }
}

// src/db/fixture-photo.ts
async function fixturePhoto(name, sensitive) {
  const bytes = await readFile(new URL(`./photos/${name}.jpg`, import.meta.url));
  return processUploadedImage(bytes, sensitive, "db");
}

// src/db/demo-media.ts
import { createHash as createHash2 } from "node:crypto";
var legacyPhotos = [
  { name: "blank-badge", ids: ["CF-1042", "CF-DEMO-ID-L", "CF-DEMO-ID-F"], sensitive: true, digest: "2a03e0290d8a0106e8ec26fefac67dcad3ffac55c97ad3b60bd8c0b75fb1caf7" },
  { name: "airpods-case", ids: ["CF-1041", "CF-1043"], sensitive: false, digest: "f0d98a7828d271e72abb548dabdacb77b6569d8cba5b6c7ef7c9cff83056caa5" },
  { name: "wallet-front", ids: ["CF-1040", "CF-DEMO-WALLET-F"], sensitive: false, digest: "50b2cd5eea7c6eb7d47871277ff0be7a7a9a57e8c075a7e90518cd082e5670e3" },
  { name: "wallet-back", ids: ["CF-1044", "CF-DEMO-WALLET-L"], sensitive: false, digest: "9cb62dbbeebfbf75935b75fff35d8934ac9bd3f3bbb2e5a398470e34f7ca8025" },
  { name: "casio-f91w", ids: ["CF-1039"], sensitive: false, digest: "96061cc61948ebb2b7a806b31c6d0d3548cbe1bece0124a9e88de06bd47896a3" },
  { name: "bike-key", ids: ["CF-1038"], sensitive: false, digest: "8ff7ad3de5ca0a0d87cf97c340b9e4187be31e1f9a344f7199567d4b84c3f498" },
  { name: "anker-powercore", ids: ["CF-1037"], sensitive: false, digest: "47267f9d0d8a563a8bc09643d2e66e93720e5d17d515ab85108ed29aef507d29" },
  { name: "keys-on-stone", ids: ["CF-DEMO-KEYS-L"], sensitive: false, digest: "ed70bae98505f32dd87366fad4116b277b3fb26099877a9d5b8f2445f52a0447" },
  { name: "keys-on-ring", ids: ["CF-DEMO-KEYS-F"], sensitive: false, digest: "2ba002d784db5de0a7ef72413f01ad2c124be572716a2167bbdc162bc54a779f" },
  { name: "earbuds-and-case", ids: ["CF-DEMO-EARBUDS-L"], sensitive: false, digest: "53830b18e207ca6c77e316d25c1d200b10bafd1c57e78b0988dd1af3a2b5420f" },
  { name: "earbuds-case", ids: ["CF-DEMO-EARBUDS-F"], sensitive: false, digest: "3568d591fcbfdf3990a18a715d994e2595b8df5b2390ba78e047e3d38f5c72c5" },
  { name: "backpack", ids: ["CF-DEMO-BACKPACK-L", "CF-DEMO-BACKPACK-F"], sensitive: false, digest: "e01faa986657b569801015c0a41f67197d0bb7da91a6c30b4aa36a5630ccbd93" },
  { name: "travel-wallet", ids: ["CF-DEMO-NYLON-WALLET"], sensitive: false, digest: "442d2e86cacafccc9ba7fcdd59b1b9d52b64448f7f963b4c6e2f1ae1df38f7c9" },
  { name: "light-powerbank", ids: ["CF-DEMO-POWERBANK"], sensitive: false, digest: "55d2f4b27d69d9623a59cb7cc5d1da0adf1df5dda0d4559e07bee433c0f796a2" },
  { name: "house-key", ids: ["CF-DEMO-HOUSE-KEY"], sensitive: false, digest: "ffc62589f9a0c95993456d35716a7600a07ca65186871a8989b7a07e7538d689" }
];
async function refreshBundledDemoPhotos(q) {
  const ids = legacyPhotos.flatMap((photo) => photo.ids);
  const { rows: rows2 } = await q.execute({
    sql: "SELECT id,user_id,sensitive,public_image_url,private_image_url FROM items WHERE id IN (" + ids.map(() => "?").join(",") + ")",
    args: ids
  });
  let updated = 0;
  for (const row of rows2) {
    if (!["usr-student", "usr-finder", "usr-desk", "showcase-student", "showcase-finder", "showcase-desk"].includes(String(row.user_id))) continue;
    const legacy = legacyPhotos.find((photo) => photo.ids.includes(String(row.id)));
    if (!legacy || Boolean(row.sensitive) !== legacy.sensitive || !row.public_image_url || !row.private_image_url) continue;
    const digest2 = createHash2("sha256").update(String(row.public_image_url) + "\n" + String(row.private_image_url)).digest("hex");
    if (digest2 !== legacy.digest) continue;
    const media = await fixturePhoto(legacy.name, legacy.sensitive);
    const result = await q.execute({
      sql: "UPDATE items SET public_image_url=?,private_image_url=? WHERE id=? AND public_image_url=? AND private_image_url=?",
      args: [media.publicImageUrl, media.privateImageUrl, row.id, row.public_image_url, row.private_image_url]
    });
    updated += result.rowsAffected;
  }
  return updated;
}

// src/db/migrations.ts
var MIGRATIONS_TABLE = `CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at INTEGER NOT NULL
)`;
async function ensureSchemaVersion(client2, migrations) {
  await client2.execute(MIGRATIONS_TABLE);
  const applied = new Set(
    (await client2.execute("SELECT version FROM schema_migrations ORDER BY version")).rows.map((row) => Number(row.version))
  );
  for (const migration of migrations) {
    if (applied.has(migration.version)) continue;
    const tx = await client2.transaction("write");
    try {
      await tx.batch([
        ...migration.statements.map((sql5) => ({ sql: sql5 })),
        {
          sql: "INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)",
          args: [migration.version, Date.now()]
        }
      ]);
      await tx.commit();
    } catch (error) {
      await tx.rollback();
      throw error;
    }
  }
}

// src/db/showcase-accounts.ts
init_config();
import bcrypt from "bcryptjs";
var DEMO_EMAILS = ["student@diu.edu.bd", "finder@diu.edu.bd", "desk@diu.edu.bd"];
async function ensureShowcaseAccounts() {
  if (!config.showcaseMode) throw new Error("SHOWCASE_MODE must be enabled to provision showcase accounts.");
  const passwordHash = await bcrypt.hash("demo1234", 10);
  const now = Date.now();
  await client.batch([
    ["student", "Shadman Samin", "251-35-536", "student"],
    ["finder", "Nusrat Jahan", "251-35-418", "student"],
    ["desk", "Campus Security Desk", "STAFF-01", "staff"]
  ].map(([key3, name, studentId, role]) => ({
    sql: "INSERT OR IGNORE INTO users (id, name, email, student_id, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    args: [`pub-demo-${key3}`, name, `${key3}@diu.edu.bd`, studentId, passwordHash, role, now]
  })), "write");
}

// src/db/init.ts
var schemaPromise = null;
var seedPromise = null;
var seedRequested = false;
var showcasePromise = null;
var SCHEMA_READY_VERSION = "3";
async function schemaIsReady() {
  let state;
  try {
    [state] = (await client.execute(`SELECT
      (SELECT value FROM application_meta WHERE meta_key = 'schema_ready') AS ready,
      EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'deployment_keys') AS has_deployment_keys`)).rows;
  } catch (error) {
    if (/no such table:\s*application_meta/i.test(String(error.message))) return false;
    throw error;
  }
  if (String(state?.ready ?? "") !== SCHEMA_READY_VERSION) return false;
  const hasDeploymentKeys = Number(state.has_deployment_keys) === 1;
  if (!IS_PRODUCTION) {
    if (hasDeploymentKeys) throw new Error("Development refuses a production database. Select a separate local database.");
    return true;
  }
  if (!hasDeploymentKeys) return false;
  const fingerprint = createHmac("sha256", Buffer.from(config.handoverKey, "hex")).update("campusfind:pickup-key:v1").digest("hex");
  const { rows: rows2 } = await client.execute({
    sql: `SELECT
      EXISTS(SELECT 1 FROM users WHERE id IN ('usr-student','usr-finder','usr-desk','showcase-student','showcase-finder','showcase-desk')) AS has_demo,
      EXISTS(SELECT 1 FROM items WHERE public_image_url LIKE '/api/uploads/%' OR private_image_url LIKE '/api/uploads/%'
        UNION ALL SELECT 1 FROM item_photos WHERE public_image_url LIKE '/api/uploads/%' OR private_image_url LIKE '/api/uploads/%') AS has_disk_media,
      (SELECT fingerprint FROM deployment_keys WHERE purpose = 'pickup') AS fingerprint`,
    args: []
  });
  const [checks] = rows2;
  if (Number(checks.has_demo)) throw new Error("Production refuses a demo database. Select a separate production database; no fixture rows were changed.");
  if (Number(checks.has_disk_media)) throw new Error("Production database contains disk-backed media. Migrate both image variants before cutover.");
  if (checks.fingerprint !== fingerprint) throw new Error("HANDOVER_KEY does not match this production database.");
  return true;
}
async function createTables() {
  if (await schemaIsReady()) return;
  if (!IS_PRODUCTION && (await client.execute("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'deployment_keys'")).rows.length) {
    throw new Error("Development refuses a production database. Select a separate local database.");
  }
  if (IS_PRODUCTION && (await client.execute("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'users'")).rows.length) {
    const demo = await client.execute("SELECT 1 FROM users WHERE id IN ('usr-student','usr-finder','usr-desk','showcase-student','showcase-finder','showcase-desk') LIMIT 1");
    if (demo.rows.length) throw new Error("Production refuses a demo database. Select a separate production database; no fixture rows were changed.");
  }
  const statements = [
    `CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      student_id TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'student',
      created_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS items (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      type TEXT NOT NULL,
      category TEXT NOT NULL,
       zone TEXT NOT NULL,
       location_detail TEXT NOT NULL DEFAULT '',
       private_location_detail TEXT NOT NULL DEFAULT '',
       description TEXT NOT NULL,
      private_verification_detail TEXT NOT NULL DEFAULT '',
      verify_prompt TEXT NOT NULL DEFAULT '',
      custody TEXT NOT NULL DEFAULT 'FINDER',
      sensitive INTEGER NOT NULL DEFAULT 0,
      public_image_url TEXT,
      private_image_url TEXT,
      visual_type TEXT NOT NULL DEFAULT 'generic',
      embedding_json TEXT,
      step INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'OPEN',
      occurred_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      lost_item_id TEXT NOT NULL REFERENCES items(id),
      found_item_id TEXT NOT NULL REFERENCES items(id),
      score INTEGER NOT NULL,
      reasons_json TEXT NOT NULL,
      dismissed INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS claims (
      id TEXT PRIMARY KEY,
      item_id TEXT NOT NULL REFERENCES items(id),
      lost_item_id TEXT REFERENCES items(id),
      claimant_id TEXT NOT NULL REFERENCES users(id),
      proof_text TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING',
      handover_code TEXT,
      handover_code_expires_at INTEGER,
      handover_attempts INTEGER NOT NULL DEFAULT 0,
      reviewer_note TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      item_id TEXT,
      read INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS notification_preferences (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL,
      in_app INTEGER NOT NULL DEFAULT 1,
      email INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, event_type)
    )`,
    `CREATE TABLE IF NOT EXISTS notification_events (
      id TEXT PRIMARY KEY,
      recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL,
      aggregate_type TEXT NOT NULL,
      aggregate_id TEXT NOT NULL,
      dedupe_key TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      notification_id TEXT,
      created_at INTEGER NOT NULL,
      UNIQUE (recipient_id, dedupe_key)
    )`,
    `CREATE TABLE IF NOT EXISTS saved_searches (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      query_json TEXT NOT NULL,
      query_hash TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE (user_id, query_hash)
    )`,
    `CREATE TABLE IF NOT EXISTS watchlists (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
      active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE (user_id, item_id)
    )`,
    `CREATE TABLE IF NOT EXISTS audit_events (
      id TEXT PRIMARY KEY,
      actor_id TEXT REFERENCES users(id),
      event_type TEXT NOT NULL,
      aggregate_type TEXT NOT NULL,
      aggregate_id TEXT NOT NULL,
      previous_state TEXT,
      next_state TEXT,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      request_id TEXT,
      created_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS custody_records (
      item_id TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
      state TEXT NOT NULL DEFAULT 'REPORTER_HELD',
      desk_location TEXT NOT NULL DEFAULT '',
      assigned_staff_id TEXT REFERENCES users(id),
      version INTEGER NOT NULL DEFAULT 0,
      requested_at INTEGER,
      received_at INTEGER,
      ready_at INTEGER,
      released_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS custody_events (
      id TEXT PRIMARY KEY,
      item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
      actor_id TEXT NOT NULL REFERENCES users(id),
      previous_state TEXT NOT NULL,
      next_state TEXT NOT NULL,
      desk_location TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      idempotency_key TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      UNIQUE (item_id, idempotency_key)
    )`,
    `CREATE TABLE IF NOT EXISTS scheduled_jobs (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      dedupe_key TEXT NOT NULL,
      payload_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'PENDING',
      run_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      lease_until INTEGER,
      worker_id TEXT,
      last_error TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE (kind, dedupe_key)
    )`,
    `CREATE TABLE IF NOT EXISTS image_indexes (
      item_id TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
      provider TEXT NOT NULL,
      version TEXT NOT NULL,
      status TEXT NOT NULL,
      fingerprint TEXT,
      vector_json TEXT,
      error TEXT,
      updated_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS application_meta (
      meta_key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )`
  ];
  await client.batch(statements.map((sql5) => ({ sql: sql5 })), "write");
  await ensureSchemaVersion(client, [
    {
      version: 1,
      statements: [
        "CREATE INDEX IF NOT EXISTS items_created_at_idx ON items(created_at)",
        "CREATE INDEX IF NOT EXISTS notifications_user_read_idx ON notifications(user_id, read, created_at)"
      ]
    },
    {
      version: 2,
      statements: [
        `CREATE TABLE IF NOT EXISTS item_photos (
          item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
          position INTEGER NOT NULL CHECK(position BETWEEN 1 AND 4),
          public_image_url TEXT,
          private_image_url TEXT,
          PRIMARY KEY (item_id, position)
        )`
      ]
    },
    {
      version: 3,
      statements: [
        "ALTER TABLE items ADD COLUMN map_latitude REAL",
        "ALTER TABLE items ADD COLUMN map_longitude REAL",
        "ALTER TABLE items ADD COLUMN map_precision TEXT",
        "ALTER TABLE items ADD COLUMN map_radius_meters INTEGER",
        "ALTER TABLE items ADD COLUMN map_location_hidden INTEGER NOT NULL DEFAULT 0"
      ]
    }
  ]);
  const tx = await client.transaction("write");
  try {
    if (IS_PRODUCTION) {
      const diskMedia = await tx.execute("SELECT 1 FROM items WHERE public_image_url LIKE '/api/uploads/%' OR private_image_url LIKE '/api/uploads/%' UNION ALL SELECT 1 FROM item_photos WHERE public_image_url LIKE '/api/uploads/%' OR private_image_url LIKE '/api/uploads/%' LIMIT 1");
      if (diskMedia.rows.length) throw new Error("Production database contains disk-backed media. Migrate both image variants before cutover.");
      const fingerprint = createHmac("sha256", Buffer.from(config.handoverKey, "hex")).update("campusfind:pickup-key:v1").digest("hex");
      await tx.execute("CREATE TABLE IF NOT EXISTS deployment_keys (purpose TEXT PRIMARY KEY, fingerprint TEXT NOT NULL)");
      await tx.execute({ sql: "INSERT INTO deployment_keys VALUES ('pickup', ?) ON CONFLICT(purpose) DO NOTHING", args: [fingerprint] });
      const stored = await tx.execute("SELECT fingerprint FROM deployment_keys WHERE purpose = 'pickup'");
      if (stored.rows[0]?.fingerprint !== fingerprint) throw new Error("HANDOVER_KEY does not match this production database.");
    }
    const foundConflicts = await tx.execute("SELECT item_id FROM claims WHERE status IN ('APPROVED', 'COMPLETED') GROUP BY item_id HAVING COUNT(*) > 1");
    if (foundConflicts.rows.length) throw new Error("Conflicting approved claims exist. Resolve them before migrating; no winner was selected automatically.");
    const columns2 = new Set((await tx.execute("PRAGMA table_info(claims)")).rows.map((row) => String(row.name)));
    for (const [name, definition] of [
      ["lost_item_id", "TEXT REFERENCES items(id)"],
      ["handover_code_expires_at", "INTEGER"],
      ["handover_attempts", "INTEGER NOT NULL DEFAULT 0"]
    ]) {
      if (!columns2.has(name)) await tx.execute(`ALTER TABLE claims ADD COLUMN ${name} ${definition}`);
    }
    const itemColumns = new Set((await tx.execute("PRAGMA table_info(items)")).rows.map((row) => String(row.name)));
    if (!itemColumns.has("public_subplace")) {
      await tx.execute("ALTER TABLE items ADD COLUMN public_subplace TEXT NOT NULL DEFAULT ''");
    }
    if (!itemColumns.has("anonymous")) {
      await tx.execute("ALTER TABLE items ADD COLUMN anonymous INTEGER NOT NULL DEFAULT 0");
    }
    if (!itemColumns.has("updated_at")) {
      await tx.execute("ALTER TABLE items ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0");
    }
    if (!itemColumns.has("private_location_detail")) {
      await tx.execute("ALTER TABLE items ADD COLUMN private_location_detail TEXT NOT NULL DEFAULT ''");
    }
    await tx.execute("UPDATE items SET private_location_detail = location_detail WHERE TRIM(private_location_detail) = '' AND TRIM(location_detail) <> ''");
    const legacyLinks = await tx.execute(`SELECT c.id, MIN(m.lost_item_id) AS lost_id
      FROM claims c JOIN matches m ON m.found_item_id = c.item_id
      JOIN items l ON l.id = m.lost_item_id JOIN items f ON f.id = c.item_id
      WHERE c.lost_item_id IS NULL AND l.user_id = c.claimant_id AND l.type = 'LOST' AND f.type = 'FOUND'
      AND (l.status <> 'RETURNED' OR c.status = 'COMPLETED')
      GROUP BY c.id HAVING COUNT(DISTINCT m.lost_item_id) = 1`);
    for (const row of legacyLinks.rows) {
      await tx.execute({ sql: "UPDATE claims SET lost_item_id = ? WHERE id = ?", args: [row.lost_id, row.id] });
    }
    const lostConflicts = await tx.execute("SELECT lost_item_id FROM claims WHERE lost_item_id IS NOT NULL AND status IN ('APPROVED', 'COMPLETED') GROUP BY lost_item_id HAVING COUNT(*) > 1");
    if (lostConflicts.rows.length) throw new Error("Conflicting approved claims exist for a LOST report. Resolve them before migrating.");
    const duplicateSubmissions = await tx.execute("SELECT item_id FROM claims WHERE status IN ('PENDING', 'APPROVED') GROUP BY item_id, claimant_id HAVING COUNT(*) > 1");
    if (duplicateSubmissions.rows.length) throw new Error("Conflicting active claims exist for the same claimant. Resolve them before migrating.");
    const completedPairs = await tx.execute(`SELECT c.item_id, c.lost_item_id FROM claims c
      JOIN items f ON f.id = c.item_id JOIN items l ON l.id = c.lost_item_id
      WHERE c.status = 'COMPLETED' AND f.type = 'FOUND' AND l.type = 'LOST' AND l.user_id = c.claimant_id
      AND (f.status <> 'RETURNED' OR l.status <> 'RETURNED')`);
    const completedIds = [...new Set(completedPairs.rows.flatMap((row) => [String(row.item_id), String(row.lost_item_id)]))];
    if (completedIds.length) {
      const placeholders = completedIds.map(() => "?").join(",");
      const cancelled = await tx.execute({
        sql: `SELECT item_id, lost_item_id FROM claims WHERE status = 'PENDING' AND (item_id IN (${placeholders}) OR lost_item_id IN (${placeholders}))`,
        args: [...completedIds, ...completedIds]
      });
      await tx.execute({ sql: `UPDATE items SET status = 'RETURNED', step = 4 WHERE id IN (${placeholders})`, args: completedIds });
      await tx.execute({
        sql: `UPDATE claims SET status = 'REJECTED', handover_code = NULL, handover_code_expires_at = NULL, reviewer_note = 'An associated legacy handover was completed.', updated_at = ?
          WHERE status = 'PENDING' AND (item_id IN (${placeholders}) OR lost_item_id IN (${placeholders}))`,
        args: [Date.now(), ...completedIds, ...completedIds]
      });
      const affectedIds = [...new Set(cancelled.rows.flatMap((row) => [row.item_id, row.lost_item_id]).filter((id) => id !== null).map(String))];
      for (const id of affectedIds) {
        const activeClaim = "EXISTS (SELECT 1 FROM claims c WHERE c.status IN ('PENDING', 'APPROVED') AND (c.item_id = items.id OR c.lost_item_id = items.id))";
        const activeMatch = "EXISTS (SELECT 1 FROM matches m JOIN items l ON l.id = m.lost_item_id JOIN items f ON f.id = m.found_item_id WHERE l.status <> 'RETURNED' AND f.status <> 'RETURNED' AND (m.lost_item_id = items.id OR m.found_item_id = items.id))";
        await tx.execute({ sql: `UPDATE items SET status = CASE WHEN ${activeClaim} THEN 'CLAIMED' ELSE 'OPEN' END,
          step = CASE WHEN ${activeClaim} THEN 3 WHEN ${activeMatch} THEN 2 ELSE 1 END WHERE id = ? AND status <> 'RETURNED'`, args: [id] });
      }
    }
    await tx.execute(`UPDATE claims SET handover_code = NULL, handover_code_expires_at = NULL
      WHERE status <> 'APPROVED' AND (handover_code IS NOT NULL OR handover_code_expires_at IS NOT NULL)`);
    if (!columns2.has("handover_code_expires_at")) {
      await tx.execute({ sql: "UPDATE claims SET handover_code_expires_at = ? WHERE status = 'APPROVED' AND handover_code IS NOT NULL", args: [Date.now() + 24 * 3600 * 1e3] });
    }
    const approvals = await tx.execute("SELECT id, handover_code FROM claims WHERE status = 'APPROVED' AND handover_code IS NOT NULL");
    if (approvals.rows.length) {
      const { sealPickupCode: sealPickupCode2, openPickupCode: openPickupCode2 } = await Promise.resolve().then(() => (init_pickup_code(), pickup_code_exports));
      for (const row of approvals.rows) {
        const code = String(row.handover_code);
        if (/^\d{6}$/.test(code)) {
          await tx.execute({ sql: "UPDATE claims SET handover_code = ? WHERE id = ?", args: [sealPickupCode2(String(row.id), code), row.id] });
        } else {
          try {
            openPickupCode2(String(row.id), code);
          } catch {
            throw new Error("Cannot read an approved pickup record. Check HANDOVER_KEY against the database backup.");
          }
        }
      }
    }
    await tx.execute("CREATE UNIQUE INDEX IF NOT EXISTS claims_found_winner ON claims(item_id) WHERE status IN ('APPROVED', 'COMPLETED')");
    await tx.execute("CREATE UNIQUE INDEX IF NOT EXISTS claims_lost_winner ON claims(lost_item_id) WHERE lost_item_id IS NOT NULL AND status IN ('APPROVED', 'COMPLETED')");
    await tx.execute("CREATE UNIQUE INDEX IF NOT EXISTS claims_active_submission ON claims(item_id, claimant_id) WHERE status IN ('PENDING', 'APPROVED')");
    await tx.execute(`CREATE TABLE IF NOT EXISTS match_dismissals (
      match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (match_id, user_id)
    )`);
    await tx.execute("CREATE TABLE IF NOT EXISTS auth_limits (bucket TEXT PRIMARY KEY, expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL)");
    await tx.execute("CREATE INDEX IF NOT EXISTS auth_limits_expiry ON auth_limits(expires_at)");
    if (!IS_PRODUCTION) await refreshBundledDemoPhotos(tx);
    await tx.execute({
      sql: "INSERT INTO application_meta (meta_key, value) VALUES ('schema_ready', ?) ON CONFLICT(meta_key) DO UPDATE SET value = excluded.value",
      args: [SCHEMA_READY_VERSION]
    });
    await tx.commit();
  } catch (error) {
    await tx.rollback();
    throw error;
  }
}
function ordinaryReports(now) {
  const hour = 3600 * 1e3;
  return [
    {
      id: "CF-1042",
      photo: "blank-badge",
      userId: "usr-desk",
      title: "DIU Student ID Card",
      type: "FOUND",
      category: "ID Card",
      zone: "Knowledge Tower",
      locationDetail: "2nd Floor Elevator Lobby",
      description: "Found near the 2nd floor elevator lobby in Knowledge Tower with a blue lanyard. Personal details and photo are automatically masked until ownership is verified.",
      privateVerificationDetail: "Last 3 digits: 892, Dept: CSE, Name: Tanvir Ahmed",
      verifyPrompt: "Enter the last 3 digits of your Student ID and your department name.",
      custody: "DESK",
      sensitive: true,
      visualType: "id-card",
      step: 1,
      status: "OPEN",
      occurredAt: now - 35 * 60 * 1e3,
      createdAt: now - 35 * 60 * 1e3
    },
    {
      id: "CF-1041",
      photo: "airpods-case",
      userId: "usr-finder",
      title: "Matte Black AirPods Pro Case",
      type: "FOUND",
      category: "Electronics",
      zone: "AB4",
      locationDetail: "Room 504",
      description: "Found on the back desk after the 11:30 AM Algorithms lecture in AB4 Room 504. Textured matte black protective shell with both white earbuds inside.",
      privateVerificationDetail: "Small penguin sticker inside lid, Bluetooth name: Samin AirPods",
      verifyPrompt: "Describe the sticker or distinguishing mark inside the lid, or share the Bluetooth device name.",
      custody: "FINDER",
      sensitive: false,
      visualType: "airpods",
      step: 2,
      status: "OPEN",
      occurredAt: now - 90 * 60 * 1e3,
      createdAt: now - 90 * 60 * 1e3
    },
    {
      id: "CF-1043",
      photo: "airpods-case",
      userId: "usr-student",
      title: "Wireless Earbuds in a Black Case",
      type: "LOST",
      category: "Electronics",
      zone: "AB4",
      locationDetail: "5th Floor",
      description: "Lost my wireless earbuds case after class in AB4 5th floor. The earbuds are white; the case has a textured matte black cover.",
      privateVerificationDetail: "Small penguin sticker inside lid",
      verifyPrompt: "Confirm any distinguishing mark on the case.",
      custody: "FINDER",
      sensitive: false,
      visualType: "airpods",
      step: 2,
      status: "OPEN",
      occurredAt: now - 2 * hour,
      createdAt: now - 2 * hour
    },
    {
      id: "CF-1040",
      photo: "wallet-front",
      userId: "usr-finder",
      title: "Brown Leather Wallet",
      type: "FOUND",
      category: "Wallet",
      zone: "Cafeteria",
      locationDetail: "South Counter Table",
      description: "Found a brown leather wallet on a table near the south counter of the Main Cafeteria. Contains some cash and university cards.",
      privateVerificationDetail: "Contains a Dutch-Bangla Nexus card and a metro rail Rapid Pass",
      verifyPrompt: "Mention one card name or specific item kept inside the wallet (English or Bangla).",
      custody: "DESK",
      sensitive: false,
      visualType: "wallet",
      step: 2,
      status: "OPEN",
      occurredAt: now - 3 * hour,
      createdAt: now - 3 * hour
    },
    {
      id: "CF-1044",
      photo: "wallet-back",
      userId: "usr-student",
      title: "\u09AC\u09BE\u09A6\u09BE\u09AE\u09C0 \u099A\u09BE\u09AE\u09DC\u09BE\u09B0 \u09AE\u09BE\u09A8\u09BF\u09AC\u09CD\u09AF\u09BE\u0997 \u09B9\u09BE\u09B0\u09BF\u09DF\u09C7\u099B\u09C7",
      type: "LOST",
      category: "Wallet",
      zone: "Cafeteria",
      locationDetail: "Main Cafeteria",
      description: "\u09A6\u09C1\u09AA\u09C1\u09B0\u09C7 \u0995\u09CD\u09AF\u09BE\u09AB\u09C7\u099F\u09C7\u09B0\u09BF\u09DF\u09BE\u09DF \u0996\u09C7\u09A4\u09C7 \u0997\u09BF\u09DF\u09C7 \u0986\u09AE\u09BE\u09B0 \u09AC\u09BE\u09A6\u09BE\u09AE\u09C0 \u099A\u09BE\u09AE\u09DC\u09BE\u09B0 \u09AE\u09BE\u09A8\u09BF\u09AC\u09CD\u09AF\u09BE\u0997\u099F\u09BF \u09B9\u09BE\u09B0\u09BF\u09DF\u09C7 \u09AB\u09C7\u09B2\u09C7\u099B\u09BF\u0964 \u09AD\u09C7\u09A4\u09B0\u09C7 \u0995\u09BE\u09B0\u09CD\u09A1 \u0986\u099B\u09C7\u0964",
      privateVerificationDetail: "Dutch-Bangla card and Rapid Pass inside",
      verifyPrompt: "\u09AD\u09C7\u09A4\u09B0\u09C7\u09B0 \u0995\u09CB\u09A8\u09CB \u0995\u09BE\u09B0\u09CD\u09A1\u09C7\u09B0 \u09A8\u09BE\u09AE \u09AC\u09B2\u09C1\u09A8\u0964",
      custody: "FINDER",
      sensitive: false,
      visualType: "wallet",
      step: 2,
      status: "OPEN",
      occurredAt: now - 4 * hour,
      createdAt: now - 4 * hour
    },
    {
      id: "CF-1039",
      photo: "casio-f91w",
      userId: "usr-finder",
      title: "Casio F-91W Digital Watch",
      type: "FOUND",
      category: "Accessories",
      zone: "Innovation Lab",
      locationDetail: "Workstation #14",
      description: "Classic black resin Casio F-91W digital watch left beside workstation #14 in the Innovation Lab.",
      privateVerificationDetail: "Small diagonal scratch near the top-right corner of the glass",
      verifyPrompt: "Describe any scratch on the glass or the exact strap notch wear.",
      custody: "FINDER",
      sensitive: false,
      visualType: "watch",
      step: 1,
      status: "OPEN",
      occurredAt: now - 5 * hour,
      createdAt: now - 5 * hour
    },
    {
      id: "CF-1038",
      photo: "bike-key",
      userId: "usr-student",
      title: "Bike Key with Blue Metal Tag",
      type: "LOST",
      category: "Keys",
      zone: "Transport / Bus",
      locationDetail: "Transport Bay \xB7 Bus #4",
      description: "Dropped while boarding Bus #4 at the main Transport Bay. Single motorcycle key attached to an anodized blue metal tag.",
      privateVerificationDetail: "Yamaha logo engraved on the blue tag",
      verifyPrompt: "What brand name or text is printed on the blue metal tag?",
      custody: "FINDER",
      sensitive: false,
      visualType: "keys",
      step: 1,
      status: "OPEN",
      occurredAt: now - 6 * hour,
      createdAt: now - 6 * hour
    },
    {
      id: "CF-1037",
      photo: "anker-powercore",
      userId: "usr-desk",
      title: "Anker 10,000mAh Power Bank",
      type: "FOUND",
      category: "Electronics",
      zone: "Central Library",
      locationDetail: "Quiet Reading Floor",
      description: "Dark grey Anker PowerCore 10,000mAh found plugged into a study desk outlet on the quiet reading floor.",
      privateVerificationDetail: "Short braided red USB-C cable attached",
      verifyPrompt: "Was a cable attached to it? If yes, specify the cable color and connector type.",
      custody: "DESK",
      sensitive: false,
      visualType: "powerbank",
      step: 1,
      status: "OPEN",
      occurredAt: now - 24 * hour,
      createdAt: now - 24 * hour
    },
    {
      id: "CF-1045",
      photo: "casio-f91w",
      userId: "usr-finder",
      title: "Black Digital Watch at Uttara Center",
      type: "FOUND",
      category: "Accessories",
      zone: "Uttara Center Metro Area \xB7 Concourse",
      locationDetail: "Public bench beside the concourse",
      description: "Found a black resin digital watch on a public bench near the concourse at Uttara Center Metro Station.",
      privateVerificationDetail: "A small nick sits beside the third adjustment hole on the strap.",
      verifyPrompt: "Describe a small distinguishing mark on the strap privately.",
      custody: "FINDER",
      sensitive: false,
      visualType: "watch",
      step: 1,
      status: "OPEN",
      occurredAt: now - 8 * hour,
      createdAt: now - 8 * hour
    },
    {
      id: "CF-1046",
      photo: "travel-wallet",
      userId: "usr-finder",
      title: "Grey Zip Wallet at Bashundhara City",
      type: "FOUND",
      category: "Wallet",
      zone: "Bashundhara City \xB7 Information desks",
      locationDetail: "Public seating near the information desk",
      description: "Found a slim grey nylon wallet with a wrist loop on public seating near an information desk at Bashundhara City.",
      privateVerificationDetail: "A folded grocery receipt is tucked behind the clear card window.",
      verifyPrompt: "Describe something inside the wallet privately.",
      custody: "FINDER",
      sensitive: false,
      visualType: "wallet",
      step: 1,
      status: "OPEN",
      occurredAt: now - 6 * hour,
      createdAt: now - 6 * hour
    },
    {
      id: "CF-1047",
      photo: "keys-on-ring",
      userId: "usr-desk",
      title: "Small Key Set at Dhaka Medical College Hospital",
      type: "FOUND",
      category: "Keys",
      zone: "Dhaka Medical College Hospital \xB7 Outpatient public area",
      locationDetail: "Public waiting area near the information desk",
      description: "A small set of keys on a green fabric loop was handed in from the public outpatient waiting area at Dhaka Medical College Hospital.",
      privateVerificationDetail: "A tiny blue thread is knotted around the inside of the green loop.",
      verifyPrompt: "Describe a concealed detail on the key loop privately.",
      custody: "DESK",
      sensitive: false,
      visualType: "keys",
      step: 1,
      status: "OPEN",
      occurredAt: now - 5 * hour,
      createdAt: now - 5 * hour
    },
    {
      id: "CF-1048",
      photo: "backpack",
      userId: "usr-finder",
      title: "Sage-green Canvas Backpack at Farmgate",
      type: "FOUND",
      category: "Backpack",
      zone: "Farmgate Metro Station \xB7 Concourse",
      locationDetail: "Public seating beside the ticketing area",
      description: "Found a sage-green canvas backpack with a front zip pocket on public seating near the concourse at Farmgate Metro Station.",
      privateVerificationDetail: "A folded timetable with a red pen mark is inside the front pocket.",
      verifyPrompt: "Describe a concealed item inside the backpack privately.",
      custody: "FINDER",
      sensitive: false,
      visualType: "backpack",
      step: 1,
      status: "OPEN",
      occurredAt: now - 7 * hour,
      createdAt: now - 7 * hour
    },
    {
      id: "CF-1049",
      photo: "light-powerbank",
      userId: "usr-desk",
      title: "Anker PowerCore at Agargaon Metro Station",
      type: "FOUND",
      category: "Electronics",
      zone: "Agargaon Metro Station \xB7 Concourse",
      locationDetail: "Public bench near the concourse",
      description: "A dark grey Anker PowerCore power bank was handed in after being found on a public bench at Agargaon Metro Station.",
      privateVerificationDetail: "A short braided red USB-C cable was connected when it was found.",
      verifyPrompt: "Describe what was attached to the power bank privately.",
      custody: "DESK",
      sensitive: false,
      visualType: "powerbank",
      step: 1,
      status: "OPEN",
      occurredAt: now - 4 * hour,
      createdAt: now - 4 * hour
    }
  ];
}
async function seedIfEmpty() {
  if (IS_PRODUCTION) throw new Error("Demo seeding is disabled in production.");
  const [{ value: userCount }] = await db.select({ value: count() }).from(users);
  if (userCount > 0) return;
  const now = Date.now();
  const hour = 3600 * 1e3;
  const seedItems = await Promise.all(ordinaryReports(now).map(async ({ photo, ...item }) => ({
    ...item,
    ...await fixturePhoto(photo, item.sensitive)
  })));
  const demoHash = await bcrypt2.hash("demo1234", 10);
  await db.insert(users).values([
    {
      id: "usr-student",
      name: "Shadman Samin",
      email: "student@diu.edu.bd",
      studentId: "251-35-536",
      passwordHash: demoHash,
      role: "student",
      createdAt: now - 48 * hour
    },
    {
      id: "usr-finder",
      name: "Nusrat Jahan",
      email: "finder@diu.edu.bd",
      studentId: "251-35-418",
      passwordHash: demoHash,
      role: "student",
      createdAt: now - 48 * hour
    },
    {
      id: "usr-desk",
      name: "Campus Security Desk",
      email: "desk@diu.edu.bd",
      studentId: "STAFF-01",
      passwordHash: demoHash,
      role: "staff",
      createdAt: now - 48 * hour
    }
  ]);
  const insertedItems = [];
  for (const item of seedItems) {
    const embedding = await getEmbedding(buildItemText(item));
    const storedItem = {
      ...item,
      privateLocationDetail: item.locationDetail,
      embeddingJson: embedding ? JSON.stringify(embedding) : null
    };
    await db.insert(items).values(storedItem);
    insertedItems.push({ ...storedItem, embedding });
  }
  const lostItems = insertedItems.filter((i) => i.type === "LOST");
  const foundItems = insertedItems.filter((i) => i.type === "FOUND");
  let matchIdx = 1;
  for (const lost of lostItems) {
    for (const found of foundItems) {
      const result = computeMatch(lost, found);
      if (result.score >= 55) {
        await db.insert(matches).values({
          id: `M-${matchIdx++}`,
          lostItemId: lost.id,
          foundItemId: found.id,
          score: result.score,
          reasonsJson: JSON.stringify(result.reasons),
          dismissed: false,
          createdAt: now - 15 * 60 * 1e3
        });
      }
    }
  }
  await db.insert(notifications).values([
    {
      id: "notif-1",
      userId: "usr-student",
      title: "High-Confidence AI Match Found",
      message: "Your lost report '\u09AC\u09BE\u09A6\u09BE\u09AE\u09C0 \u099A\u09BE\u09AE\u09DC\u09BE\u09B0 \u09AE\u09BE\u09A8\u09BF\u09AC\u09CD\u09AF\u09BE\u0997 \u09B9\u09BE\u09B0\u09BF\u09DF\u09C7\u099B\u09C7' matched 'Brown Leather Wallet' in Cafeteria.",
      itemId: "CF-1040",
      read: false,
      createdAt: now - 20 * 60 * 1e3
    }
  ]);
}
async function ensureDbReady(seedDefault = !IS_PRODUCTION && process.env.DEMO_MODE === "true") {
  if (IS_PRODUCTION && seedDefault) throw new Error("Demo seeding is disabled in production.");
  seedRequested ||= seedDefault;
  if (!schemaPromise) {
    schemaPromise = createTables().catch((error) => {
      schemaPromise = null;
      throw error;
    });
  }
  await schemaPromise;
  if (config.showcaseMode) {
    showcasePromise ??= (async () => {
      await ensureShowcaseAccounts();
    })().catch((error) => {
      showcasePromise = null;
      throw error;
    });
    await showcasePromise;
  }
  if (seedRequested && !seedPromise) {
    seedPromise = seedIfEmpty().catch((error) => {
      seedPromise = null;
      throw error;
    });
  }
  if (seedPromise) await seedPromise;
}

// src/routes/auth.ts
init_config();
import crypto3 from "node:crypto";
import bcrypt3 from "bcryptjs";
import { and as and2, count as count2, eq as eq4, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";

// src/services/auth.ts
init_config();
import { SignJWT, jwtVerify } from "jose";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { eq as eq2 } from "drizzle-orm";
var COOKIE_NAME = "campusfind_session";
var secretKey = new TextEncoder().encode(config.jwtSecret);
async function createSessionToken(user2) {
  return new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject(user2.id).setIssuer("campusfind").setAudience(config.appUrl).setIssuedAt().setExpirationTime("7d").sign(secretKey);
}
async function setSessionCookie(c, user2) {
  const token = await createSessionToken(user2);
  setCookie(c, COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "Lax",
    secure: IS_PRODUCTION,
    path: "/",
    maxAge: 60 * 60 * 24 * 7
  });
}
function clearSessionCookie(c) {
  deleteCookie(c, COOKIE_NAME, { path: "/", httpOnly: true, sameSite: "Lax", secure: IS_PRODUCTION });
}
async function getSessionUser(c) {
  const token = getCookie(c, COOKIE_NAME);
  if (!token) return null;
  let id;
  try {
    const { payload } = await jwtVerify(token, secretKey, { algorithms: ["HS256"], issuer: "campusfind", audience: config.appUrl, requiredClaims: ["sub", "exp", "iat"] });
    if (typeof payload.sub !== "string" || !payload.sub) return null;
    id = payload.sub;
  } catch {
    return null;
  }
  const [user2] = await db.select({ id: users.id, name: users.name, email: users.email, studentId: users.studentId, role: users.role }).from(users).where(eq2(users.id, id));
  if (user2 && !config.demoAccountsEnabled && DEMO_EMAILS.includes(user2.email)) return null;
  return user2 ?? null;
}

// src/services/public-notifications.ts
import { asc, desc, eq as eq3 } from "drizzle-orm";
async function publicNotifications(userId, limit = 50) {
  const list = await db.select({
    id: notifications.id,
    title: notifications.title,
    itemId: notifications.itemId,
    read: notifications.read,
    createdAt: notifications.createdAt,
    reportTitle: items.title,
    place: items.zone
  }).from(notifications).leftJoin(items, eq3(items.id, notifications.itemId)).where(eq3(notifications.userId, userId)).orderBy(asc(notifications.read), desc(notifications.createdAt), desc(notifications.id)).limit(limit);
  return list.map(({ title, reportTitle, place, ...row }) => {
    const item = reportTitle ? `\u201C${reportTitle}\u201D` : "your report";
    if (/match/i.test(title)) return {
      ...row,
      title: `Possible match for ${item}`,
      message: `A report${place ? ` at ${place}` : ""} shares familiar public details. Compare the details before starting a claim. This ranking is not proof of ownership.`
    };
    if (/sighting/i.test(title)) return { ...row, title: `New sighting of ${item}`, message: "Someone shared where they saw this item. Open the report to see their public update." };
    if (/published/i.test(title)) return { ...row, title: `Report published: ${item}`, message: `Your report${place ? ` at ${place}` : ""} is available for the community to find. You can follow the next step in My Recovery.` };
    const summary = /reject|not approved/i.test(title) ? "Ownership claim not approved" : /complet|returned/i.test(title) ? "Item returned" : /approv|renew/i.test(title) ? "Pickup approved" : /code|pickup/i.test(title) ? "Pickup update" : /claim|review|proof/i.test(title) ? "Ownership claim to review" : "Report update";
    return { ...row, title: `${summary}: ${item}`, message: /reject|not approved/i.test(title) ? "The reviewer could not confirm ownership. You can review the details in My Recovery." : /complet|returned/i.test(title) ? "The handover is complete. Thank you for helping this item find its way home." : /approv|renew/i.test(title) ? "Your ownership claim has been approved. Open My Recovery to arrange the handover." : /claim|review|proof/i.test(title) ? "Someone has shared private ownership proof. Open My Recovery to review their answer." : "There is an update to this report. Open My Recovery for the next step." };
  });
}

// src/services/auth-limit.ts
import { createHmac as createHmac2 } from "node:crypto";
init_config();
var WINDOW_MS = 15 * 60 * 1e3;
async function takeAuthSlot(scope2, subject, max, now = Date.now()) {
  const bucket = createHmac2("sha256", config.jwtSecret).update(`${scope2}\0${subject}`).digest("hex");
  const expiresAt = now - now % WINDOW_MS + WINDOW_MS;
  const [, slot] = await client.batch([
    { sql: "DELETE FROM auth_limits WHERE expires_at <= ?", args: [now] },
    { sql: `INSERT INTO auth_limits (bucket, expires_at, attempts) VALUES (?, ?, 1)
        ON CONFLICT(bucket) DO UPDATE SET attempts = attempts + 1 WHERE attempts < ? RETURNING attempts`, args: [bucket, expiresAt, max] }
  ], "write");
  return slot.rows.length ? 0 : Math.ceil((expiresAt - now) / 1e3);
}

// src/routes/auth.ts
var authRoutes = new Hono();
var registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().max(254).email(),
  studentId: z.string().max(32).optional().default(""),
  password: z.string().min(12, "Use a password with at least 12 characters.").refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Use a password of at most 72 UTF-8 bytes.")
});
var loginSchema = z.object({
  email: z.string().trim().max(254).email(),
  password: z.string().min(1).max(100)
});
function throttled(c, retry) {
  c.header("Retry-After", String(retry));
  return c.json({ error: "Too many authentication requests. Try again after the indicated wait." }, 429);
}
for (const action of ["login", "register"]) {
  authRoutes.use(`/${action}`, async (c, next) => {
    if (c.req.method === "POST") {
      const peer = c.env?.incoming?.socket?.remoteAddress || "shared-peer";
      const retry = await takeAuthSlot(`${action}:peer`, peer, action === "login" ? 600 : 120);
      if (retry) return throttled(c, retry);
    }
    await next();
  });
}
async function unreadCount(userId) {
  const [row] = await db.select({ n: count2() }).from(notifications).where(and2(eq4(notifications.userId, userId), eq4(notifications.read, false)));
  return row.n;
}
authRoutes.get("/me", async (c) => {
  const user2 = await getSessionUser(c);
  if (!user2) return c.json({ user: null, unreadNotifications: 0, allowedEmailDomain: config.allowedEmailDomain || null, demoEnabled: config.demoAccountsEnabled });
  return c.json({ user: user2, unreadNotifications: await unreadCount(user2.id), allowedEmailDomain: config.allowedEmailDomain || null, demoEnabled: config.demoAccountsEnabled });
});
authRoutes.patch("/me", async (c) => {
  const user2 = await getSessionUser(c);
  if (!user2) return c.json({ error: "Sign in to update your profile." }, 401);
  const parsed = z.object({ name: z.string().trim().min(2).max(80) }).strict().safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Use a display name between 2 and 80 characters. Only your name can be changed here." }, 400);
  await db.update(users).set({ name: parsed.data.name }).where(eq4(users.id, user2.id));
  return c.json({ user: { ...user2, name: parsed.data.name } });
});
authRoutes.post("/register", async (c) => {
  const body2 = await c.req.json().catch(() => null);
  const parsed = registerSchema.safeParse(body2);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues.find((issue) => issue.path[0] === "password")?.message || "Enter a valid email address and a name of at least two characters." }, 400);
  }
  const email = parsed.data.email.trim().toLowerCase();
  if (IS_PRODUCTION && DEMO_EMAILS.includes(email)) {
    return c.json({ error: "This address is reserved for demonstrations." }, 400);
  }
  if (!config.demoAccountsEnabled && DEMO_EMAILS.includes(email)) return c.json({ error: "Demo accounts are disabled." }, 401);
  const retry = await takeAuthSlot("register:account", email, 5);
  if (retry) return throttled(c, retry);
  if (config.allowedEmailDomain && !email.endsWith(`@${config.allowedEmailDomain}`)) {
    return c.json({ error: `Please use your @${config.allowedEmailDomain} email address.` }, 400);
  }
  const existing = await db.select().from(users).where(eq4(users.email, email));
  if (existing.length > 0) {
    return c.json({ error: "An account with this email already exists." }, 409);
  }
  const id = `usr-${crypto3.randomUUID()}`;
  const passwordHash = await bcrypt3.hash(parsed.data.password, 10);
  await db.insert(users).values({
    id,
    name: parsed.data.name.trim(),
    email,
    studentId: parsed.data.studentId.trim(),
    passwordHash,
    role: "student",
    createdAt: Date.now()
  });
  const sessionUser = {
    id,
    name: parsed.data.name.trim(),
    email,
    studentId: parsed.data.studentId.trim(),
    role: "student"
  };
  await setSessionCookie(c, sessionUser);
  return c.json({ user: sessionUser }, 201);
});
authRoutes.post("/login", async (c) => {
  const body2 = await c.req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body2);
  if (!parsed.success) {
    return c.json({ error: "Valid email and password are required." }, 400);
  }
  const email = parsed.data.email.trim().toLowerCase();
  if (!config.demoAccountsEnabled && DEMO_EMAILS.includes(email)) return c.json({ error: "Demo accounts are disabled." }, 401);
  const retry = await takeAuthSlot("login:account", email, 10);
  if (retry) return throttled(c, retry);
  const [user2] = await db.select().from(users).where(eq4(users.email, email));
  if (!user2) {
    return c.json({ error: "Invalid email or password." }, 401);
  }
  const ok = await bcrypt3.compare(parsed.data.password, user2.passwordHash);
  if (!ok) {
    return c.json({ error: "Invalid email or password." }, 401);
  }
  const sessionUser = {
    id: user2.id,
    name: user2.name,
    email: user2.email,
    studentId: user2.studentId,
    role: user2.role
  };
  await setSessionCookie(c, sessionUser);
  return c.json({ user: sessionUser });
});
authRoutes.post("/logout", (c) => {
  clearSessionCookie(c);
  return c.json({ ok: true });
});
authRoutes.get("/notifications", async (c) => {
  const user2 = await getSessionUser(c);
  if (!user2) return c.json({ error: "Unauthorized" }, 401);
  return c.json({ notifications: await publicNotifications(user2.id, 20) });
});
authRoutes.post("/notifications/read", async (c) => {
  const user2 = await getSessionUser(c);
  if (!user2) return c.json({ error: "Unauthorized" }, 401);
  const body2 = z.object({ ids: z.array(z.string().min(1).max(128)).min(1).max(20) }).safeParse(await c.req.json().catch(() => null));
  if (!body2.success) return c.json({ error: "Select the displayed notifications to mark as read." }, 400);
  await db.update(notifications).set({ read: true }).where(and2(eq4(notifications.userId, user2.id), inArray(notifications.id, body2.data.ids)));
  return c.json({ ok: true, unreadNotifications: await unreadCount(user2.id) });
});

// src/routes/items.ts
import crypto7 from "node:crypto";
import { and as and5, asc as asc3, desc as desc3, eq as eq8, getTableColumns, gte, ne, or as or3, sql as sql3 } from "drizzle-orm";
import { Hono as Hono2 } from "hono";
import { HTTPException as HTTPException4 } from "hono/http-exception";
import { z as z2 } from "zod";

// src/services/email.ts
init_config();
import nodemailer from "nodemailer";
var transporter = null;
function isMailEnabled() {
  return Boolean(config.smtp.host && config.smtp.user && config.smtp.pass);
}
function getTransporter() {
  if (!isMailEnabled()) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: {
        user: config.smtp.user,
        pass: config.smtp.pass
      },
      connectionTimeout: 5e3,
      greetingTimeout: 5e3,
      socketTimeout: 1e4
    });
  }
  return transporter;
}
async function sendAlertEmail(to, subject, text3) {
  const mailer = getTransporter();
  if (!mailer) return false;
  try {
    await mailer.sendMail({
      from: config.smtp.from,
      to,
      subject,
      text: text3
    });
    return true;
  } catch (error) {
    const code = error.code;
    console.error("[Email Alert] Delivery failed.", typeof code === "string" ? code : "UNKNOWN");
    return false;
  }
}

// src/services/report-edit.ts
import crypto4 from "node:crypto";
import { eq as eq5, or as or2 } from "drizzle-orm";
import { HTTPException as HTTPException2 } from "hono/http-exception";
function reportEditDeadline(createdAt, windowHours) {
  return createdAt + windowHours * 36e5;
}
function isReportEditable(item, viewerId, hasClaim, windowHours, now = Date.now()) {
  return Boolean(
    viewerId && viewerId === item.userId && item.status === "OPEN" && !hasClaim && windowHours > 0 && now < reportEditDeadline(item.createdAt, windowHours)
  );
}
function assertReportEditable(item, viewerId, hasClaim, windowHours, now = Date.now()) {
  if (!viewerId) throw new HTTPException2(401, { message: "Sign in to edit this report." });
  if (viewerId !== item.userId) throw new HTTPException2(403, { message: "Only the reporter can edit this report." });
  if (item.status !== "OPEN") throw new HTTPException2(409, { message: "This report can no longer be edited." });
  if (hasClaim) throw new HTTPException2(409, { message: "Editing closed because a claim was submitted." });
  if (windowHours <= 0 || now >= reportEditDeadline(item.createdAt, windowHours)) {
    throw new HTTPException2(410, { message: `The ${windowHours}-hour editing window has ended.` });
  }
}
async function reconcileMatchesForItem(tx, edited, embedding, now) {
  const oppositeType = edited.type === "LOST" ? "FOUND" : "LOST";
  const candidates = await tx.select(matchColumns).from(items).where(eq5(items.type, oppositeType));
  const existing = await tx.select().from(matches).where(or2(eq5(matches.lostItemId, edited.id), eq5(matches.foundItemId, edited.id)));
  const byPair = new Map(existing.map((match) => [`${match.lostItemId}:${match.foundItemId}`, match]));
  const candidateById = new Map(candidates.map((candidate) => [candidate.id, candidate]));
  const affected = /* @__PURE__ */ new Set();
  let active = 0;
  for (const candidate of candidates) {
    if (["RETURNED", "WITHDRAWN"].includes(candidate.status)) continue;
    const lost = edited.type === "LOST" ? edited : candidate;
    const found = edited.type === "FOUND" ? edited : candidate;
    const result = computeMatch({ ...edited, embedding }, candidate);
    const key3 = `${lost.id}:${found.id}`;
    const previous = byPair.get(key3);
    byPair.delete(key3);
    if (result.score < PUBLISHED_MATCH_SCORE) {
      if (previous) {
        affected.add(lost.id === edited.id ? found.id : lost.id);
        await tx.delete(matchDismissals).where(eq5(matchDismissals.matchId, previous.id));
        await tx.delete(matches).where(eq5(matches.id, previous.id));
      }
      continue;
    }
    active++;
    if (previous) {
      await tx.update(matches).set({ score: result.score, reasonsJson: JSON.stringify(result.reasons) }).where(eq5(matches.id, previous.id));
    } else {
      affected.add(lost.id === edited.id ? found.id : lost.id);
      await tx.insert(matches).values({
        id: `M-${crypto4.randomUUID()}`,
        lostItemId: lost.id,
        foundItemId: found.id,
        score: result.score,
        reasonsJson: JSON.stringify(result.reasons),
        dismissed: false,
        createdAt: now
      });
    }
  }
  for (const stale of byPair.values()) {
    affected.add(stale.lostItemId === edited.id ? stale.foundItemId : stale.lostItemId);
    await tx.delete(matchDismissals).where(eq5(matchDismissals.matchId, stale.id));
    await tx.delete(matches).where(eq5(matches.id, stale.id));
  }
  for (const id of affected) {
    const candidate = candidateById.get(id);
    if (!candidate || candidate.step >= 3) continue;
    const remaining = await tx.select({ id: matches.id }).from(matches).where(or2(eq5(matches.lostItemId, id), eq5(matches.foundItemId, id)));
    await tx.update(items).set({ step: remaining.length > 0 ? 2 : 1 }).where(eq5(items.id, id));
  }
  return active;
}
async function prepareEditMedia(existing, uploaded, sensitive) {
  if (uploaded) return processUploadedImage(Buffer.from(await uploaded.arrayBuffer()), sensitive);
  if (!sensitive || existing.sensitive && !existing.publicImageUrl) return null;
  const { privateImageUrl } = existing;
  const hidden = { publicImageUrl: null, privateImageUrl };
  const original = await readPrivateImage(privateImageUrl);
  if (!original) return hidden;
  try {
    const regenerated = await processUploadedImage(original, true);
    const next = { publicImageUrl: regenerated.publicImageUrl, privateImageUrl };
    disposeOldMedia(regenerated, next);
    return next;
  } catch (error) {
    if (error instanceof HTTPException2 && error.status === 400) return hidden;
    throw error;
  }
}
function disposeOldMedia(old, next) {
  cleanupUploadedImage({
    publicImageUrl: old.publicImageUrl !== next.publicImageUrl ? old.publicImageUrl : null,
    privateImageUrl: old.privateImageUrl !== next.privateImageUrl ? old.privateImageUrl : null
  });
}
async function prepareEditGallery(existing, uploaded, wasSensitive, sensitive) {
  if (uploaded.length) return processUploadedImages(uploaded, sensitive);
  if (!sensitive) return null;
  const next = [];
  try {
    for (const photo of existing) next.push(await prepareEditMedia({ ...photo, sensitive: wasSensitive }, null, sensitive) || photo);
    return next;
  } catch (error) {
    disposeOldGallery(next, existing);
    throw error;
  }
}
function disposeOldGallery(old, next) {
  const retained = new Set(next.flatMap((photo) => [photo.publicImageUrl, photo.privateImageUrl]));
  for (const photo of old) cleanupUploadedImage({
    publicImageUrl: retained.has(photo.publicImageUrl) ? null : photo.publicImageUrl,
    privateImageUrl: retained.has(photo.privateImageUrl) ? null : photo.privateImageUrl
  });
}

// src/routes/items.ts
init_config();

// src/domain/authorization.ts
function canonicalKey(parts) {
  return parts.map((part) => encodeURIComponent(part.trim())).join(":");
}
function can(user2, capability, context = {}) {
  if (!user2) return false;
  if (user2.role === "staff") return true;
  if (capability === "report.readPrivate") return Boolean(context.ownerId && context.ownerId === user2.id);
  return false;
}
function requireCapability(user2, capability, context = {}) {
  if (!can(user2, capability, context)) throw new Error("Forbidden");
}

// src/services/location.ts
function privateLocation(item, viewer) {
  requireCapability(viewer, "report.readPrivate", { ownerId: item.userId });
  return {
    id: item.id,
    zone: item.zone,
    locationDetail: item.privateLocationDetail || item.locationDetail
  };
}

// src/network/places.ts
var places = [
  { id: "metro-farmgate", name: "Farmgate Metro Station", category: "Metro", area: "Dhaka", mode: "Community", partnership: "Community-listed location", scene: "station", lat: 23.758, lng: 90.39, parent: "dhaka", x: 130, y: 200 },
  { id: "metro-agargaon", name: "Agargaon Metro Station", category: "Metro", area: "Dhaka", mode: "Community", partnership: "Community-listed location", scene: "station", lat: 23.779, lng: 90.38, parent: "dhaka", x: 110, y: 100 },
  { id: "metro-uttara-center", name: "Uttara Center Metro Area", category: "Metro", area: "Uttara, Dhaka", mode: "Community", partnership: "Community-listed location", scene: "station", lat: 23.875, lng: 90.398, parent: "dhaka", x: 90, y: 40 },
  { id: "diu", name: "Daffodil International University", category: "Campus", area: "Daffodil Smart City, Birulia, Savar", mode: "Community", partnership: "Community-listed location", scene: "campus", parent: "dhaka", x: 50, y: 45 },
  { id: "bashundhara", name: "Bashundhara City", category: "Mall", area: "Panthapath", mode: "Community", partnership: "Community-listed location", scene: "venue", lat: 23.751, lng: 90.39, parent: "dhaka", x: 240, y: 220 },
  { id: "hospital", name: "Dhaka Medical College Hospital", category: "Hospital", area: "Bakshibazar", mode: "Community", partnership: "Community-listed location", scene: "venue", lat: 23.726, lng: 90.397, parent: "dhaka", x: 240, y: 300 }
];
function locationRelevance(a, b) {
  if (!a || !b)
    return 0;
  if (a === b)
    return 1;
  const ancestry = (id) => {
    const result = [];
    for (let i = 0; id && i < 5; i++) {
      result.push(id);
      id = places.find((p) => p.id === id)?.parent || "";
    }
    return result;
  };
  const x = ancestry(a), y = ancestry(b);
  if (x.includes(b) || y.includes(a))
    return 0.75;
  return x.some((id) => y.includes(id)) ? 0.25 : 0;
}

// src/network/zones.ts
import { HTTPException as HTTPException3 } from "hono/http-exception";

// public/scene-areas.json
var scene_areas_default = {
  diu: [
    { id: "ab4-knowledge-tower", model_id: "knowledge", name: "Knowledge Tower / AB-4", label: "Knowledge Tower", type: "academic-building", level: 0, x: -111, y: 36, z: 8, width: 60, depth: 41 },
    { id: "engineering-complex", model_id: "engineering", name: "Engineering Campus", type: "academic-area", level: 0, x: -4, y: 21, z: -102, width: 77, depth: 40 },
    { id: "ab1-inspiration", model_id: "inspiration", name: "Inspiration Building / AB-1", label: "Inspiration Building", type: "academic-building", level: 0, x: 116, y: 28, z: 72, width: 51, depth: 34 },
    { id: "scholars-home", model_id: "scholar", name: "Scholar's Home", type: "residential", level: 0, x: -166, y: 27, z: -55, width: 36, depth: 32 },
    { id: "residential-areas", model_id: "yksg", name: "Residential areas", label: "YKSG 02 \xB7 Block A/B", type: "residential", level: 0, x: 145, y: 33, z: -70, width: 48, depth: 35 },
    { id: "rasg-01", model_id: "rasg1", name: "RASG 01", type: "residential", level: 0, x: 177, y: 30, z: -15, width: 33, depth: 30 },
    { id: "rasg-02", model_id: "rasg2", name: "RASG 02", type: "residential", level: 0, x: -39, y: 27, z: -34, width: 34, depth: 28 },
    { id: "rasg-01-extension", model_id: "rasgExtension", name: "RASG 01 \xB7 Extension", type: "residential", level: 0, x: -169, y: 24, z: -115, width: 39, depth: 28 },
    { id: "falcon-building", model_id: "falcon", name: "Falcon Building", type: "academic-building", level: 0, x: 170, y: 21, z: 91, width: 28, depth: 26 },
    { id: "shadhinota-sommelon-kendra", model_id: "auditorium", name: "Shadhinota Sommelon Kendra", type: "auditorium", level: 0, x: 40, y: 18, z: -133, width: 60, depth: 37 },
    { id: "central-field", model_id: "field", name: "Central playground", label: "Central Playground", type: "playground", level: 0, x: 8, y: 0.5, z: 55, width: 142, depth: 88 },
    { id: "swimming-pool", model_id: "pool", name: "Swimming Pool", type: "sports-ground", level: 0, x: -112, y: 1.5, z: 91, width: 48, depth: 29 },
    { id: "golf-court", model_id: "golf", name: "Golf Court", type: "sports-ground", level: 0, x: -165, y: 0.5, z: 111, width: 42, depth: 30 },
    { id: "basketball-ground", model_id: "basketball", name: "Basketball Ground", type: "sports-ground", level: 0, x: 130, y: 0.5, z: 140, width: 45, depth: 29 },
    { id: "gymnasium", model_id: "gym", name: "Gymnasium", type: "sports-building", level: 0, x: 68, y: 16, z: -82, width: 31, depth: 27 },
    { id: "lake-side-facilities", model_id: "lake", name: "Lake-side facilities", label: "DSC Lake", type: "facility-area", level: 0, x: 112, y: 0.5, z: -119, width: 75, depth: 65 },
    { id: "bonomaya-lake", model_id: "bonomaya", name: "Bonomaya", type: "facility", level: 0, x: 111, y: 5, z: 7, width: 24, depth: 16 },
    { id: "bonomaya-2", model_id: "bonomaya2", name: "Bonomaya 2", type: "facility", level: 0, x: 135, y: 5, z: -1, width: 21, depth: 15 },
    { id: "diu-cafeteria", model_id: "greenGarden", name: "DIU Cafeteria", label: "Green Garden", type: "food-service", level: 0, x: 153, y: 5, z: 129, width: 27, depth: 20 },
    { id: "amar-food-lab", model_id: "foodlab", name: "Amar Food Lab", type: "food-service", level: 0, x: -180, y: 15, z: 52, width: 30, depth: 24 },
    { id: "innovation-lab", model_id: "innovation", name: "Innovation Lab", type: "academic-building", level: 0, x: 83, y: 18, z: 17, width: 32, depth: 26 },
    { id: "central-mosque", model_id: "mosque", name: "Mosque", type: "facility", level: 0, x: 91, y: 17, z: 113, width: 32, depth: 22 },
    { id: "knowledge-valley", model_id: "knowledgeValley", name: "Knowledge Valley", type: "facility", level: 0, x: -105, y: 5, z: 60, width: 27, depth: 17 },
    { id: "student-lounge", model_id: "studentLounge", name: "Student Lounge", type: "facility", level: 0, x: -70, y: 5, z: 89, width: 28, depth: 18 },
    { id: "admission-office", model_id: "admission", name: "Admission Office", type: "service", level: 0, x: 8, y: 5, z: 119, width: 26, depth: 17 },
    { id: "school", model_id: "school", name: "School", type: "academic-building", level: 0, x: 194, y: 18, z: 128, width: 30, depth: 25 },
    { id: "transport-shed", model_id: "transport", name: "Transport Shed", type: "service", level: 0, x: -126, y: 12, z: -103, width: 35, depth: 21 },
    { id: "gate-1", model_id: "gate01", name: "Gate 01", type: "gate", level: 0, x: 194, y: 7, z: 141, width: 20, depth: 8 },
    { id: "gate-2-3", model_id: "gate02", name: "Gate 02", type: "gate", level: 0, x: 42, y: 7, z: 143, width: 20, depth: 8 },
    { id: "gate-3", model_id: "gate03", name: "Gate 03", type: "gate", level: 0, x: -76, y: 7, z: 141, width: 20, depth: 8 },
    { id: "gate-4", model_id: "gate04", name: "Gate 04", type: "gate", level: 0, x: -193, y: 7, z: 8, width: 8, depth: 20 }
  ],
  hospital: [
    { id: "public-entry", model_id: "Main Hospital Entrance", name: "Public entrances", label: "Main Hospital Entrance", type: "entrance", level: 0, x: 0, y: 14, z: 132, width: 36, depth: 9 },
    { id: "historic-main-hospital", model_id: "Historic Main Hospital Building", name: "Historic Main Hospital Building", type: "hospital-building", level: 0, x: 48, y: 44, z: -5, width: 104, depth: 28 },
    { id: "dmch-2", model_id: "New DMCH-2 Hospital Block", name: "New DMCH-2 Hospital Block", type: "hospital-building", level: 0, x: 131, y: 46, z: -37, width: 43, depth: 27 },
    { id: "emergency-casualty", model_id: "Emergency & Casualty Block", name: "Emergency & Casualty Block", type: "hospital-building", level: 0, x: 125, y: 30, z: 25, width: 37, depth: 26 },
    { id: "burn-plastic-surgery", model_id: "Burn & Plastic Surgery Unit", name: "Burn & Plastic Surgery Unit", type: "hospital-building", level: 0, x: 127, y: 34, z: 82, width: 40, depth: 27 },
    { id: "outpatient-area", model_id: "Outpatient Department", name: "Outpatient public area", label: "Outpatient Department", type: "building", level: 0, x: 66, y: 22, z: 75, width: 43, depth: 22 },
    { id: "nuclear-medicine", model_id: "Nuclear Medicine Centre", name: "Nuclear Medicine Centre", type: "hospital-building", level: 0, x: 163, y: 22, z: 78, width: 23, depth: 18 },
    { id: "main-academic", model_id: "Main Academic Building", name: "Main Academic Building", type: "academic-building", level: 0, x: -42, y: 22, z: 4, width: 59, depth: 25 },
    { id: "new-academic", model_id: "New Academic Building", name: "New Academic Building", type: "academic-building", level: 0, x: 10, y: 30, z: -64, width: 42, depth: 24 },
    { id: "anatomy-pathology", model_id: "Anatomy & Pathology Extension", name: "Anatomy & Pathology Extension", type: "academic-building", level: 0, x: -31, y: 11, z: 52, width: 29, depth: 18 },
    { id: "alim-chowdhury-hall", model_id: "Shaheed Prof. Dr. Abdul Alim Chowdhury Hall", name: "Shaheed Prof. Dr. Abdul Alim Chowdhury Hall", type: "residential", level: 0, x: -70, y: 22, z: -48, width: 35, depth: 20 },
    { id: "milon-female-hall", model_id: "Shaheed Dr. Shamsul Alam Khan Milon Hall", name: "Shaheed Dr. Shamsul Alam Khan Milon Hall", type: "residential", level: 0, x: -25, y: 26, z: -48, width: 33, depth: 21 },
    { id: "new-female-hostel", model_id: "New Female Hostel Block", name: "New Female Hostel Block", type: "residential", level: 0, x: 15, y: 22, z: -48, width: 29, depth: 19 },
    { id: "fazle-rabbi-hall", model_id: "Shaheed Dr. Fazle Rabbi Hall", name: "Shaheed Dr. Fazle Rabbi Hall", type: "residential", level: 0, x: -147, y: 22, z: -58, width: 36, depth: 22 },
    { id: "fazle-rabbi-residential", model_id: "Fazle Rabbi Hall \u2014 Residential Blocks", name: "Fazle Rabbi Hall \u2014 Residential Blocks", type: "residential", level: 0, x: -111, y: 22, z: -60, width: 25, depth: 18 },
    { id: "milon-intern-hostel", model_id: "Shaheed Dr. Milon Intern Hostel", name: "Shaheed Dr. Milon Intern Hostel", type: "residential", level: 0, x: -151, y: 26, z: 5, width: 32, depth: 19 },
    { id: "student-sports-ground", model_id: "Student Sports Ground", name: "Student Sports Ground", type: "sports-ground", level: 0, x: -112, y: 0.5, z: -116, width: 76, depth: 53 },
    { id: "nursing-college", model_id: "Nursing College / Institute", name: "Nursing College / Institute", type: "academic-building", level: 0, x: -139, y: 22, z: 92, width: 39, depth: 22 },
    { id: "nursing-hostel", model_id: "Nursing Students\u2019 Hostel", name: "Nursing Students\u2019 Hostel", type: "residential", level: 0, x: -91, y: 22, z: 92, width: 30, depth: 19 },
    { id: "milon-auditorium", model_id: "Shaheed Dr. Shamsul Alam Khan Milon Auditorium", name: "Shaheed Dr. Shamsul Alam Khan Milon Auditorium", type: "auditorium", level: 0, x: -112, y: 13, z: -13, width: 42, depth: 32 },
    { id: "pond-green-court", model_id: "Campus Pond & Green Court", name: "Campus Pond & Green Court", type: "outdoor", level: 0, x: 38, y: 1.5, z: 112, width: 25, depth: 17 },
    { id: "administrative-annex", model_id: "Administrative / Service Annex", name: "Administrative / Service Annex", type: "service", level: 0, x: 175, y: 15, z: -92, width: 20, depth: 16 },
    { id: "staff-intern-service", model_id: "Staff & Intern Service Block", name: "Staff & Intern Service Block", type: "service", level: 0, x: 85, y: 15, z: -104, width: 28, depth: 17 },
    { id: "shaheed-minar", model_id: "Central Shaheed Minar \u2014 North Edge Context", name: "Central Shaheed Minar \u2014 North Edge Context", type: "neighbouring-landmark", level: 0, x: 6, y: 20, z: -155, width: 34, depth: 20 }
  ]
};

// src/network/zones.ts
var metroZones = [
  { id: "entrance-north", name: "North entrance", type: "entrance", level: 0, x: -24, z: -10, width: 8, depth: 6 },
  { id: "entrance-south", name: "South entrance", type: "entrance", level: 0, x: 24, z: 10, width: 8, depth: 6 },
  { id: "ticketing", name: "Ticketing", type: "ticketing", level: 0, x: -12, z: 0, width: 10, depth: 8 },
  { id: "gates", name: "Fare gates", type: "gates", level: 0, x: 0, z: 0, width: 6, depth: 10 },
  { id: "concourse", name: "Concourse", type: "concourse", level: 0, x: 10, z: 0, width: 14, depth: 14 },
  { id: "stairs-lifts", name: "Stairs and lifts", type: "access", level: 0, x: 18, z: -8, width: 5, depth: 5 },
  { id: "platform-1", name: "Platform 1", type: "platform", level: 1, x: 0, z: -4, width: 40, depth: 5 },
  { id: "platform-2", name: "Platform 2", type: "platform", level: 1, x: 0, z: 4, width: 40, depth: 5 }
];
var venueZonesByPlace = {
  bashundhara: [
    { id: "public-entry", name: "Public entrances", type: "entrance", level: 0, x: -14, z: 9, width: 8, depth: 6 },
    { id: "shopping-floors", name: "Shopping floors", type: "building", level: 0, x: 0, z: 0, width: 28, depth: 20 },
    { id: "information-desk", name: "Information desks", type: "service", level: 0, x: 13, z: -5, width: 7, depth: 5 },
    { id: "public-pickup", name: "Public pickup area", type: "pickup", level: 0, x: 14, z: 10, width: 8, depth: 6 },
    { id: "outside-walkway", name: "Outside walkway", type: "outdoor", level: 0, x: -13, z: -10, width: 12, depth: 5 }
  ],
  hospital: [
    { id: "public-entry", name: "Public entrances", type: "entrance", level: 0, x: -14, z: 9, width: 8, depth: 6 },
    { id: "outpatient-area", name: "Outpatient public area", type: "building", level: 0, x: 0, z: 0, width: 28, depth: 20 },
    { id: "information-desk", name: "Information desk", type: "service", level: 0, x: 13, z: -5, width: 7, depth: 5 },
    { id: "public-pickup", name: "Public pickup area", type: "pickup", level: 0, x: 14, z: 10, width: 8, depth: 6 },
    { id: "outside-walkway", name: "Outside walkway", type: "outdoor", level: 0, x: -13, z: -10, width: 12, depth: 5 },
    ...scene_areas_default.hospital.filter((zone) => !["public-entry", "outpatient-area"].includes(zone.id))
  ]
};
function zonesForPlace(placeId) {
  if (placeId === "diu") return diuZones;
  if (placeId.startsWith("metro-")) return metroZones;
  return venueZonesByPlace[placeId] ?? [];
}
var knowledgeTowerPoint = { latitude: 23.8768, longitude: 90.31998 };
function mappedDiuPoint(latitude, longitude) {
  const latitudeScale = 111320;
  const longitudeScale = latitudeScale * Math.cos(knowledgeTowerPoint.latitude * Math.PI / 180);
  const unitsPerMetre = 0.1;
  return {
    x: -12 + (longitude - knowledgeTowerPoint.longitude) * longitudeScale * unitsPerMetre,
    z: -(latitude - knowledgeTowerPoint.latitude) * latitudeScale * unitsPerMetre
  };
}
var legacyDiuZones = [
  { id: "diu-campus-grounds", name: "DIU Permanent Campus", type: "campus", level: 0, x: 0, z: 0, width: 60, depth: 48, spatial_confidence: "illustrative", geometry_confidence: "illustrative", floor_verified: false, spatial_source: "DIU Student Handbook 2024, permanent-campus aerial map: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf", spatial_basis: "Illustrative extent only; no site boundary is established. Schematic scene units, not GPS coordinates." },
  { id: "ab4-knowledge-tower", name: "Knowledge Tower / AB-4", type: "academic-building", level: 0, x: -12, z: 0, width: 10, depth: 8, spatial_confidence: "aerial-interpreted", geometry_confidence: "illustrative", spatial_source: "DIU Student Handbook 2024 aerial; OSM feature way 587826212 mapped point https://mapcarta.com/W587826212", spatial_basis: "Western side of the central academic area; scene position is schematic and separate from the mapped source point." },
  { id: "ab1-inspiration", name: "Inspiration Building / AB-1", type: "academic-building", level: 0, x: 13, z: 0, width: 10, depth: 8, spatial_confidence: "aerial-interpreted", geometry_confidence: "illustrative", spatial_source: "DIU Student Handbook 2024, permanent-campus aerial map: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf", spatial_basis: "Eastern side of the central academic area; schematic position only." },
  { id: "diu-cafeteria", name: "DIU Cafeteria", type: "food-service", level: 0, ...mappedDiuPoint(23.87512, 90.32146), width: 8, depth: 6, spatial_confidence: "mapped", geometry_confidence: "illustrative", spatial_source: "OSM way 587817464 mapped point https://mapcarta.com/W587817464", spatial_basis: "Scene position is derived from the mapped point relative to the Knowledge Tower mapped point, then scaled for this schematic. Footprint and marker spacing are illustrative." },
  { id: "basketball-ground", name: "Basketball Ground", type: "sports-ground", level: 0, ...mappedDiuPoint(23.87554, 90.3211), width: 8, depth: 6, spatial_confidence: "mapped", geometry_confidence: "illustrative", spatial_source: "OSM way 587820832 mapped point https://mapcarta.com/W587820832", spatial_basis: "Scene position is derived from the mapped point relative to the Knowledge Tower mapped point, then scaled for this schematic. Court boundary and marker spacing are illustrative." },
  { id: "engineering-complex", name: "Engineering Campus", type: "academic-area", level: 0, x: -23, z: 5, width: 12, depth: 10, spatial_confidence: "aerial-interpreted", geometry_confidence: "illustrative", spatial_source: "DIU Student Handbook 2024, permanent-campus aerial map: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf", spatial_basis: "Western side of the central campus area; schematic position only." },
  { id: "central-field", name: "Central playground", type: "playground", level: 0, x: 0, z: 7, width: 15, depth: 11, spatial_confidence: "aerial-interpreted", geometry_confidence: "illustrative", spatial_source: "DIU Student Handbook 2024, permanent-campus aerial map: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf", spatial_basis: "Central landmark between the academic areas; schematic position only." },
  { id: "central-mosque", name: "Mosque", type: "facility", level: 0, x: 19, z: 12, width: 7, depth: 6, spatial_confidence: "aerial-interpreted", geometry_confidence: "illustrative", spatial_source: "DIU Student Handbook 2024, permanent-campus aerial map: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf", spatial_basis: "Approximate landmark placement; schematic scene units only." },
  { id: "residential-areas", name: "Residential areas", type: "residential", level: 0, x: -20, z: 16, width: 13, depth: 9, spatial_confidence: "aerial-interpreted", geometry_confidence: "illustrative", spatial_source: "DIU Student Handbook 2024, permanent-campus aerial map: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf", spatial_basis: "Approximate residential cluster area; not a building or unit locator." },
  { id: "bonomaya-lake", name: "Bonomaya", type: "facility", level: 0, x: -7, z: -20, width: 8, depth: 6, spatial_confidence: "illustrative", geometry_confidence: "illustrative", spatial_source: "DIU Student Handbook 2024, permanent-campus aerial map: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf", spatial_basis: "Name appears on the map; its exact northern position is not georeferenced." },
  { id: "lake-side-facilities", name: "Lake-side facilities", type: "facility-area", level: 0, x: 10, z: -20, width: 13, depth: 8, spatial_confidence: "illustrative", geometry_confidence: "illustrative", spatial_source: "DIU Student Handbook 2024, permanent-campus aerial map: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf", spatial_basis: "Illustrative northern area only; no facility is individually located." },
  { id: "gate-4", name: "Gate 04", type: "gate", level: 0, x: -18, z: 28, width: 5, depth: 4, spatial_confidence: "aerial-interpreted", geometry_confidence: "illustrative", spatial_source: "DIU Student Handbook 2024, permanent-campus map frontage: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf", spatial_basis: "Frontage order Gate 04, 03, 02, 01; schematic position only, not surveyed." },
  { id: "gate-3", name: "Gate 03", type: "gate", level: 0, x: -6, z: 28, width: 5, depth: 4, spatial_confidence: "aerial-interpreted", geometry_confidence: "illustrative", spatial_source: "DIU Student Handbook 2024, permanent-campus map frontage: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf", spatial_basis: "Frontage order Gate 04, 03, 02, 01; schematic position only, not surveyed." },
  { id: "gate-2-3", name: "Gate 02", type: "gate", level: 0, x: 6, z: 28, width: 5, depth: 4, spatial_confidence: "aerial-interpreted", geometry_confidence: "illustrative", spatial_source: "DIU Student Handbook 2024, permanent-campus map frontage: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf", spatial_basis: "Frontage order Gate 04, 03, 02, 01; schematic position only, not surveyed." },
  { id: "gate-1", name: "Gate 01", type: "gate", level: 0, x: 18, z: 28, width: 5, depth: 4, spatial_confidence: "aerial-interpreted", geometry_confidence: "illustrative", spatial_source: "DIU Student Handbook 2024, permanent-campus map frontage: https://webbackend.daffodilvarsity.edu.bd/brochure/student-handbook2024/PDF.pdf", spatial_basis: "Frontage order Gate 04, 03, 02, 01; schematic position only, not surveyed." }
];
var diuZones = [
  ...legacyDiuZones,
  ...scene_areas_default.diu.filter((zone) => !legacyDiuZones.some((existing) => existing.id === zone.id)).map((zone) => ({
    ...zone,
    spatial_confidence: "illustrative",
    geometry_confidence: "illustrative",
    spatial_source: "Supplied diuCampus.html campus orientation model.",
    spatial_basis: "Schematic model coordinates only; no surveyed building position or interior is asserted."
  }))
];
var beaconZoneAliases = new Map([
  ...diuZones.map((zone) => [zone.name.toLocaleLowerCase(), zone.id]),
  ...scene_areas_default.diu.flatMap((zone) => zone.label ? [[zone.label.toLocaleLowerCase(), zone.id]] : []),
  ["ab4", "ab4-knowledge-tower"],
  ["knowledge tower", "ab4-knowledge-tower"],
  ["central library", "diu-campus-grounds"],
  ["diu central library", "diu-campus-grounds"],
  ["cafeteria", "diu-cafeteria"]
]);
function beaconZoneFor(value) {
  return beaconZoneAliases.get(value.trim().toLocaleLowerCase()) ?? null;
}
var spatialMetadata = new Map([
  ...diuZones.map(({ id, spatial_confidence = "illustrative", geometry_confidence = "illustrative", spatial_source = "DIU campus orientation model.", spatial_basis = "Schematic scene coordinates only." }) => [id, { spatial_confidence, geometry_confidence, floor_verified: false, level_semantics: "schematic-display-layer", spatial_source, spatial_basis }]),
  ...metroZones.map(({ id }) => [id, { spatial_confidence: "illustrative", geometry_confidence: "illustrative", floor_verified: false, level_semantics: "schematic-display-layer", spatial_source: "Community orientation scene; no surveyed station plan is asserted.", spatial_basis: "Schematic scene coordinates only." }]),
  ...Object.values(venueZonesByPlace).flat().map(({ id }) => [id, { spatial_confidence: "illustrative", geometry_confidence: "illustrative", floor_verified: false, level_semantics: "schematic-display-layer", spatial_source: "Community orientation scene; no surveyed venue plan is asserted.", spatial_basis: "Schematic scene coordinates only." }])
]);
function zoneSpatialMetadata(id, placeId) {
  const metadata = spatialMetadata.get(id);
  const modelAreas = placeId === "diu" ? scene_areas_default.diu : placeId === "hospital" ? scene_areas_default.hospital : [];
  const label = modelAreas.find((zone) => zone.id === id)?.label;
  return metadata ? { ...metadata, ...label ? { model_label: label } : {} } : null;
}
async function initializeZones(client2) {
  await client2.execute("CREATE TABLE IF NOT EXISTS network_zones (id TEXT NOT NULL, place_id TEXT NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, level INTEGER NOT NULL, x REAL NOT NULL, z REAL NOT NULL, width REAL NOT NULL, depth REAL NOT NULL, PRIMARY KEY(place_id,id))");
  const tables = [
    ["network_reports", [["zone_id", "TEXT"]]],
    ["network_sightings", [["zone_id", "TEXT"], ["created_at", "INTEGER NOT NULL DEFAULT 0"]]]
  ];
  const currentColumns = await Promise.all(tables.map(async ([table]) => (await client2.execute(`PRAGMA table_info(${table})`)).rows.map((c) => String(c.name))));
  for (const [[table, definitions], columns2] of tables.map((entry, index) => [entry, currentColumns[index]])) {
    for (const [name, definition] of definitions) {
      if (columns2.includes(name)) continue;
      try {
        await client2.execute(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
      } catch (error) {
        if (!/duplicate column name/i.test(String(error.message))) throw error;
      }
    }
  }
  const placeZoneRows = [
    ...["metro-farmgate", "metro-agargaon", "metro-uttara-center"].flatMap((place_id) => metroZones.map((zone) => ({ ...zone, place_id }))),
    ...Object.entries(venueZonesByPlace).flatMap(([place_id, definitions]) => definitions.map((zone) => ({ ...zone, place_id }))),
    ...diuZones.map((zone) => ({ ...zone, place_id: "diu" }))
  ];
  await client2.batch(placeZoneRows.map((zone) => ({
    sql: "INSERT OR IGNORE INTO network_zones(id,place_id,name,type,level,x,z,width,depth) VALUES(?,?,?,?,?,?,?,?,?)",
    args: [zone.id, zone.place_id, zone.name, zone.type, zone.level, zone.x, zone.z, zone.width, zone.depth]
  })), "write");
  await client2.batch(["network_reports", "network_sightings"].flatMap((table) => ["INSERT", "UPDATE"].map((operation) => ({
    sql: `CREATE TRIGGER IF NOT EXISTS ${table}_zone_${operation.toLowerCase()} BEFORE ${operation} ON ${table} WHEN NEW.zone_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM network_zones WHERE id=NEW.zone_id AND place_id=NEW.place_id) BEGIN SELECT RAISE(ABORT,'Zone does not belong to this place'); END`
  }))), "write");
}
async function validateZone(client2, place, zone) {
  if (zone === null || zone === void 0 || zone === "") return null;
  if (typeof zone !== "string" || !(await client2.execute({ sql: "SELECT 1 FROM network_zones WHERE id=? AND place_id=?", args: [zone, place] })).rows.length)
    throw new HTTPException3(400, { message: "Choose a zone belonging to this place." });
  return zone;
}

// src/services/map-location.ts
var venueAliases = {
  "farmgate": "metro-farmgate",
  "farmgate metro": "metro-farmgate",
  "farmgate metro station": "metro-farmgate",
  "agargaon": "metro-agargaon",
  "agargaon metro": "metro-agargaon",
  "agargaon metro station": "metro-agargaon",
  "uttara center": "metro-uttara-center",
  "uttara center metro area": "metro-uttara-center",
  "bashundhara city": "bashundhara",
  "dhaka medical college hospital": "hospital",
  "diu": "diu",
  "daffodil international university": "diu",
  "daffodil smart city": "diu",
  "ab4": "diu"
};
var zonePoints = {
  "diu-cafeteria": { lat: 23.87512, lng: 90.32146, aliases: ["diu cafeteria", "cafeteria"] },
  "basketball-ground": { lat: 23.87554, lng: 90.3211, aliases: ["basketball ground", "basketball"] },
  "ab4-knowledge-tower": { lat: 23.8768, lng: 90.31998, aliases: ["knowledge tower", "knowledge tower / ab-4", "ab4-knowledge-tower"] }
};
var areaCenter = {
  "metro-farmgate": { lat: 23.758, lng: 90.39 },
  "metro-agargaon": { lat: 23.779, lng: 90.38 },
  "metro-uttara-center": { lat: 23.875, lng: 90.398 },
  bashundhara: { lat: 23.751, lng: 90.39 },
  hospital: { lat: 23.726, lng: 90.397 },
  diu: { lat: 23.8768, lng: 90.31998 }
};
function norm(value) {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, " ");
}
function publicMapLocation(item) {
  if (item.mapLocationHidden) return null;
  if (Number.isFinite(item.mapLatitude) && Number.isFinite(item.mapLongitude) && (item.mapPrecision === "exact" || item.mapPrecision === "approximate")) {
    return { lat: Number(item.mapLatitude), lng: Number(item.mapLongitude), precision: item.mapPrecision, radiusMeters: item.mapPrecision === "exact" ? 0 : Number(item.mapRadiusMeters || 100), source: "report" };
  }
  const full = norm(item.zone);
  const standaloneZone = Object.values(zonePoints).find((point2) => point2.aliases.some((alias) => norm(alias) === full));
  if (standaloneZone) return { lat: standaloneZone.lat, lng: standaloneZone.lng, precision: "approximate", radiusMeters: 100, source: "zone" };
  const [parent, ...areaParts] = full.split("\xB7");
  const placeId = venueAliases[parent.trim()];
  if (!placeId) return null;
  const area = areaParts.join("\xB7").trim();
  const supported = zonesForPlace(placeId);
  const knownZone = supported.find((zone) => [norm(zone.name), norm(zone.id)].includes(area)) || (placeId === "diu" ? beaconZoneFor(area) && supported.find((zone) => zone.id === beaconZoneFor(area)) : void 0);
  const point = knownZone ? zonePoints[knownZone.id] : void 0;
  if (point) return { lat: point.lat, lng: point.lng, precision: "approximate", radiusMeters: 100, source: "zone" };
  const center = areaCenter[placeId];
  if (!center) return null;
  return { ...center, precision: "approximate", radiusMeters: 500, source: "venue" };
}
function distanceMeters(a, b) {
  const radians = (value) => value * Math.PI / 180;
  const dLat = radians(b.lat - a.lat), dLng = radians(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371e3 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

// src/services/watchlists.ts
import crypto6 from "node:crypto";
import { and as and4, eq as eq7 } from "drizzle-orm";

// src/services/notification-events.ts
import crypto5 from "node:crypto";
import { and as and3, asc as asc2, desc as desc2, eq as eq6, inArray as inArray2 } from "drizzle-orm";
var NOTIFICATION_EVENT_TYPES = [
  "MATCH_SUGGESTION",
  "CLAIM_CREATED",
  "CLAIM_REVIEWED",
  "PICKUP_READY",
  "HANDOVER_COMPLETED",
  "CUSTODY_UPDATED",
  "REPORT_REMINDER",
  "WATCHLIST_MATCH"
];
var requiredInApp = /* @__PURE__ */ new Set([
  "CLAIM_CREATED",
  "CLAIM_REVIEWED",
  "PICKUP_READY",
  "HANDOVER_COMPLETED",
  "CUSTODY_UPDATED"
]);
function defaults() {
  return Object.fromEntries(NOTIFICATION_EVENT_TYPES.map((type) => [type, { inApp: true, email: false }]));
}
async function getNotificationPreferences(executor, userId) {
  const result = defaults();
  const rows2 = await executor.select().from(notificationPreferences).where(eq6(notificationPreferences.userId, userId));
  for (const row of rows2) result[row.eventType] = { inApp: row.inApp, email: row.email };
  return result;
}
async function updateNotificationPreferences(executor, userId, patch) {
  const current = await getNotificationPreferences(executor, userId);
  const now = Date.now();
  for (const type of NOTIFICATION_EVENT_TYPES) {
    if (!patch[type]) continue;
    const next = { ...current[type], ...patch[type] };
    await executor.insert(notificationPreferences).values({ userId, eventType: type, inApp: next.inApp, email: next.email, createdAt: now, updatedAt: now }).onConflictDoUpdate({ target: [notificationPreferences.userId, notificationPreferences.eventType], set: { inApp: next.inApp, email: next.email, updatedAt: now } });
    current[type] = next;
  }
  return current;
}
async function emitNotificationEvent(executor, input) {
  const eventId = `evt-${crypto5.randomUUID()}`;
  const notificationId = `notif-${crypto5.randomUUID()}`;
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
    createdAt: Date.now()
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
      createdAt: Date.now()
    });
  }
  return { created: true, eventId, notificationId: shouldInsertInApp ? notificationId : null };
}
async function markNotificationsRead(executor, userId, ids) {
  if (!ids.length) return;
  await executor.update(notifications).set({ read: true }).where(and3(eq6(notifications.userId, userId), inArray2(notifications.id, ids)));
}

// src/services/watchlists.ts
function normalize(value) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}
function canonicalizeSavedSearch(input) {
  const type = normalize(input.type).toUpperCase();
  const sort = normalize(input.sort).toLowerCase();
  const days = Number(input.timeWindowDays);
  return {
    name: normalize(input.name) || "Campus search",
    q: normalize(input.q).toLowerCase(),
    type: type === "LOST" || type === "FOUND" ? type : "ALL",
    category: normalize(input.category),
    zone: normalize(input.zone),
    colour: normalize(input.colour).toLowerCase(),
    since: /^\d{4}-\d{2}-\d{2}$/.test(input.since || "") ? input.since : "",
    sort: sort === "oldest" ? "oldest" : "newest",
    timeWindowDays: Number.isInteger(days) && days > 0 && days <= 365 ? days : null
  };
}
function queryHash(query) {
  return crypto6.createHash("sha256").update(JSON.stringify({
    q: query.q,
    type: query.type,
    category: query.category,
    zone: query.zone,
    sort: query.sort,
    timeWindowDays: query.timeWindowDays,
    ...query.colour ? { colour: query.colour } : {},
    ...query.since ? { since: query.since } : {}
  })).digest("hex");
}
function matchesSavedSearch(item, query, now = Date.now()) {
  if (query.type !== "ALL" && item.type !== query.type) return false;
  if (query.category && item.category !== query.category) return false;
  if (query.zone && item.zone !== query.zone) return false;
  if (query.timeWindowDays && item.occurredAt > 0 && item.occurredAt < now - query.timeWindowDays * 864e5) return false;
  if (query.colour && !`${item.title} ${item.description}`.toLowerCase().includes(query.colour)) return false;
  if (query.since && (item.occurredAt || item.createdAt || 0) < Date.parse(query.since + "T00:00:00+06:00")) return false;
  if (!query.q) return true;
  const haystack = `${item.title} ${item.description} ${item.category} ${item.zone} ${item.publicSubplace || ""}`.toLowerCase();
  return query.q.split(/\s+/).every((token) => haystack.includes(token));
}
async function createSavedSearch(userId, input) {
  const query = canonicalizeSavedSearch(input);
  const hash = queryHash(query);
  const now = Date.now();
  const id = `search-${crypto6.randomUUID()}`;
  const inserted = await db.insert(savedSearches).values({ id, userId, name: query.name, queryJson: JSON.stringify(query), queryHash: hash, active: true, createdAt: now, updatedAt: now }).onConflictDoNothing().returning();
  return inserted[0] ?? null;
}
async function addWatchlistEntry(userId, itemId) {
  const [item] = await db.select({ id: items.id, title: items.title, userId: items.userId, type: items.type }).from(items).where(eq7(items.id, itemId));
  if (!item) return { error: "Item not found." };
  if (item.userId === userId) return { error: "You cannot watch your own report." };
  const now = Date.now();
  const id = `watch-${crypto6.randomUUID()}`;
  const inserted = await db.insert(watchlists).values({ id, userId, itemId, active: true, createdAt: now, updatedAt: now }).onConflictDoNothing().returning();
  if (!inserted.length) {
    await db.update(watchlists).set({ active: true, updatedAt: now }).where(and4(eq7(watchlists.userId, userId), eq7(watchlists.itemId, itemId)));
  }
  await emitNotificationEvent(db, {
    recipientId: userId,
    type: "WATCHLIST_MATCH",
    aggregateType: "item",
    aggregateId: item.id,
    dedupeKey: canonicalKey(["watchlist", userId, item.id, "initial"]),
    payload: { title: "Report saved to watchlist", message: `You are now watching \u201C${item.title}\u201D. New updates will appear in your inbox.`, itemId: item.id }
  });
  return { entry: inserted[0] ?? (await db.select().from(watchlists).where(and4(eq7(watchlists.userId, userId), eq7(watchlists.itemId, itemId))))[0] };
}
async function evaluateWatchersForReport(reportId) {
  const [item] = await db.select({ id: items.id, userId: items.userId, title: items.title, type: items.type, category: items.category, zone: items.zone, publicSubplace: items.publicSubplace, description: items.description, occurredAt: items.occurredAt, updatedAt: items.updatedAt, createdAt: items.createdAt }).from(items).where(eq7(items.id, reportId));
  if (!item) return { notified: 0 };
  const searches = await db.select().from(savedSearches).where(eq7(savedSearches.active, true));
  let notified = 0;
  for (const search of searches) {
    if (search.userId === item.userId) continue;
    let query;
    try {
      query = JSON.parse(search.queryJson);
    } catch {
      continue;
    }
    if (!matchesSavedSearch(item, query)) continue;
    const result = await emitNotificationEvent(db, {
      recipientId: search.userId,
      type: "WATCHLIST_MATCH",
      aggregateType: "saved_search",
      aggregateId: search.id,
      dedupeKey: canonicalKey(["saved-search", search.id, item.id, String(item.updatedAt || item.createdAt)]),
      payload: { title: "Saved search found a report", message: `\u201C${item.title}\u201D matches your saved campus search. Review the public details.`, itemId: item.id }
    });
    if (result.created) notified++;
  }
  const watches = await db.select().from(watchlists).where(and4(eq7(watchlists.itemId, item.id), eq7(watchlists.active, true)));
  for (const watch of watches) {
    if (watch.userId === item.userId) continue;
    const result = await emitNotificationEvent(db, {
      recipientId: watch.userId,
      type: "WATCHLIST_MATCH",
      aggregateType: "item",
      aggregateId: item.id,
      dedupeKey: canonicalKey(["watchlist", watch.userId, item.id, String(item.updatedAt || item.createdAt)]),
      payload: { title: "Watched report updated", message: `The watched report \u201C${item.title}\u201D has a new update.`, itemId: item.id }
    });
    if (result.created) notified++;
  }
  return { notified };
}

// src/services/report-identity.ts
var reporterFields = {
  reporterName: users.name,
  reporterEmail: users.email,
  reporterStudentId: users.studentId
};
function reporterIdentity(item, viewerId, viewerRole) {
  const staff = Boolean(viewerId && viewerRole === "staff");
  const isOwn = Boolean(viewerId && viewerId === item.userId);
  return {
    anonymous: Boolean(item.anonymous),
    isOwn,
    userId: !item.anonymous || isOwn || staff ? item.userId : void 0,
    reporter: item.anonymous && !staff ? null : {
      name: item.reporterName || "Campus member",
      ...staff ? { id: item.userId, email: item.reporterEmail || "", studentId: item.reporterStudentId || "" } : {}
    }
  };
}

// src/routes/items.ts
var itemRoutes = new Hono2();
var jpegPrefix = "data:image/jpeg;base64,";
var { privateImageUrl: _original, privateLocationDetail: _exactLocation, ...columns } = getTableColumns(items);
var reportColumns = { ...columns, ...reporterFields, publicImageUrl: sql3`CASE WHEN ${items.publicImageUrl} LIKE 'data:image/jpeg;base64,%' THEN '/api/items/' || ${items.id} || '/thumbnail?v=' || ${items.updatedAt} ELSE ${items.publicImageUrl} END` };
var feedColumns = { ...reportColumns, embeddingJson: sql3`NULL` };
var CAMPUS_UTC_OFFSET = "+06:00";
var visualMap = {
  "ID Card": "id-card",
  Electronics: "airpods",
  Wallet: "wallet",
  Keys: "keys",
  Accessories: "watch"
};
var isoDateTime = z2.iso.datetime({ offset: true });
var textField = z2.string().trim().default("");
var publicFields = z2.object({
  type: textField,
  title: textField,
  description: textField,
  locationDetail: textField,
  category: textField,
  zone: textField,
  publicSubplace: z2.string().trim().max(120).default(""),
  anonymous: z2.union([z2.boolean(), z2.enum(["true", "false"])]).transform((value) => value === true || value === "true").default(false),
  mapLatitude: z2.union([z2.number(), z2.string()]).optional(),
  mapLongitude: z2.union([z2.number(), z2.string()]).optional(),
  mapPrecision: z2.union([z2.enum(["exact", "approximate"]), z2.literal("")]).transform((value) => value || void 0).optional(),
  mapRadiusMeters: z2.union([z2.number(), z2.string()]).optional()
});
function parsedNumber(value) {
  if (value === void 0 || value === null || value === "") return void 0;
  const number = typeof value === "number" ? value : Number(String(value).trim());
  return Number.isFinite(number) ? number : NaN;
}
function normalizeMapLocation(input, previous, clear = false) {
  if (clear) return { mapLatitude: null, mapLongitude: null, mapPrecision: null, mapRadiusMeters: null, mapLocationHidden: true };
  const supplied = [input.mapLatitude, input.mapLongitude, input.mapPrecision, input.mapRadiusMeters].some((value) => value !== void 0 && value !== null && value !== "");
  if (!supplied && previous) return { mapLatitude: previous.mapLatitude ?? null, mapLongitude: previous.mapLongitude ?? null, mapPrecision: previous.mapPrecision ?? null, mapRadiusMeters: previous.mapRadiusMeters ?? null, mapLocationHidden: previous.mapLocationHidden ?? false };
  if (!supplied) return { mapLatitude: null, mapLongitude: null, mapPrecision: null, mapRadiusMeters: null, mapLocationHidden: false };
  const lat = parsedNumber(input.mapLatitude), lng = parsedNumber(input.mapLongitude);
  if (lat === void 0 || lng === void 0 || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) throw new HTTPException4(400, { message: "Choose a valid map location." });
  const precision = input.mapPrecision === "approximate" ? "approximate" : input.mapPrecision === "exact" ? "exact" : null;
  if (!precision) throw new HTTPException4(400, { message: "Choose whether the map location is exact or approximate." });
  const rawRadius = parsedNumber(input.mapRadiusMeters);
  const radius = precision === "exact" ? 0 : Math.round(rawRadius ?? 100);
  if (precision === "approximate" && ![100, 250, 500].includes(radius)) throw new HTTPException4(400, { message: "Choose an approximate area of 100, 250 or 500 metres." });
  const latitudeGrid = precision === "approximate" ? radius / 111320 : 0;
  const longitudeGrid = precision === "approximate" ? radius / Math.max(1, 111320 * Math.cos(lat * Math.PI / 180)) : 0;
  return {
    mapLatitude: latitudeGrid ? Number((Math.round(lat / latitudeGrid) * latitudeGrid).toFixed(6)) : lat,
    mapLongitude: longitudeGrid ? Number((Math.round(lng / longitudeGrid) * longitudeGrid).toFixed(6)) : lng,
    mapPrecision: precision,
    mapRadiusMeters: radius,
    mapLocationHidden: false
  };
}
function publicMapLocation2(item) {
  if (!Number.isFinite(item.mapLatitude) || !Number.isFinite(item.mapLongitude) || !item.mapPrecision) return null;
  return { lat: Number(item.mapLatitude), lng: Number(item.mapLongitude), precision: item.mapPrecision === "exact" ? "exact" : "approximate", radiusMeters: item.mapPrecision === "exact" ? 0 : Number(item.mapRadiusMeters || 100), source: "report" };
}
function parseCampusDateTime(input) {
  if (typeof input === "number") return Number.isInteger(input) && Number.isFinite(new Date(input).getTime()) ? input : null;
  if (typeof input !== "string") return null;
  const value = input.trim().toUpperCase().replace(" ", "T");
  if (!value) return null;
  const hasZone = /(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(value);
  const normalized = hasZone ? value : /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00${CAMPUS_UTC_OFFSET}` : `${value}${CAMPUS_UTC_OFFSET}`;
  const iso = normalized.replace(/(T\d{2}:\d{2})(?=Z|[+-])/, "$1:00").replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
  if (!isoDateTime.safeParse(iso).success) return null;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? null : parsed;
}
async function readReport(c, previous) {
  const multipart = c.req.header("content-type")?.includes("multipart/form-data");
  const body2 = await (multipart ? c.req.parseBody({ all: true }) : c.req.json()).catch(() => null);
  if (!body2 || typeof body2 !== "object" || Array.isArray(body2)) throw new HTTPException4(400, { message: "Invalid report form." });
  const raw = body2.occurredAt === void 0 ? previous?.occurredAt : body2.occurredAt;
  const occurredAt = raw === void 0 || typeof raw === "string" && !raw.trim() ? 0 : parseCampusDateTime(raw);
  if (occurredAt === null) throw new HTTPException4(400, { message: "Enter a valid occurrence date and time." });
  const parsed = publicFields.safeParse(previous ? {
    type: previous.type,
    title: previous.title,
    description: previous.description,
    category: previous.category,
    anonymous: previous.anonymous,
    zone: previous.zone,
    publicSubplace: previous.publicSubplace,
    locationDetail: previous.privateLocationDetail || previous.locationDetail,
    mapLatitude: previous.mapLatitude ?? void 0,
    mapLongitude: previous.mapLongitude ?? void 0,
    mapPrecision: previous.mapPrecision ?? void 0,
    mapRadiusMeters: previous.mapRadiusMeters ?? void 0,
    ...body2
  } : body2);
  return { body: body2, multipart, occurredAt, fields: parsed.success ? parsed.data : null };
}
function publicLocation(item) {
  return [item.zone.trim(), item.publicSubplace?.trim(), item.locationDetail?.trim()].filter(Boolean).join(" \xB7 ") || "Location not specified";
}
function describePublicMatch(lost, found, reasons) {
  return describeMatch({ ...lost, locationDetail: "" }, { ...found, locationDetail: "" }, reasons);
}
function publicThumbnail(item) {
  return item.publicImageUrl?.startsWith(jpegPrefix) ? `/api/items/${encodeURIComponent(item.id)}/thumbnail?v=${item.updatedAt}` : item.publicImageUrl;
}
function publicGallery(item, photos) {
  return [publicThumbnail(item), ...photos.map((photo) => photo.publicImageUrl?.startsWith(jpegPrefix) ? `/api/items/${encodeURIComponent(item.id)}/photos/${photo.position}?v=${item.updatedAt}` : photo.publicImageUrl)].filter((url) => Boolean(url));
}
async function saveExtraPhotos(tx, id, photos) {
  await tx.delete(itemPhotos).where(eq8(itemPhotos.itemId, id));
  if (photos.length > 1) await tx.insert(itemPhotos).values(photos.slice(1).map((photo, index) => ({ itemId: id, position: index + 1, ...photo })));
}
function sanitizePublicItem(item, viewerId, viewerRole) {
  const canSeePrivate = Boolean(viewerId && (viewerId === item.userId || viewerRole === "staff"));
  const exact = canSeePrivate ? (item.locationDetail || item.privateLocationDetail || "").trim() : "";
  const visibleLocation = { zone: item.zone, publicSubplace: item.publicSubplace, ...canSeePrivate ? { locationDetail: exact } : {} };
  return {
    id: item.id,
    ...reporterIdentity(item, viewerId, viewerRole),
    title: item.title,
    type: item.type,
    category: item.category,
    zone: item.zone,
    publicSubplace: item.publicSubplace,
    location: publicLocation(visibleLocation),
    description: item.description,
    custody: item.custody,
    sensitive: item.sensitive,
    publicImageUrl: publicThumbnail(item),
    visualType: item.visualType,
    step: item.step,
    status: item.status,
    occurredAt: item.occurredAt,
    mapLocation: item.mapLocationHidden ? null : publicMapLocation2(item) ?? publicMapLocation(item),
    createdAt: item.createdAt,
    // Private verification answer is ONLY visible to the poster or campus staff
    ...canSeePrivate ? {
      privateVerificationDetail: item.privateVerificationDetail,
      ...exact ? { locationDetail: exact } : {}
    } : {}
  };
}
function matchPresentation(lost, found, score) {
  const distinctive = computeMatch(lost, found).alertEvidence;
  const plainReasons = [
    "The public descriptions have details in common.",
    ...lost.category && lost.category.toLowerCase() === found.category.toLowerCase() ? ["Both reports describe the same kind of item."] : [],
    ...lost.zone && lost.zone.toLowerCase() === found.zone.toLowerCase() ? ["Both reports are from the same place."] : [],
    ...lost.occurredAt && found.occurredAt && Math.abs(lost.occurredAt - found.occurredAt) < 1728e5 ? ["The reported times are close together."] : [],
    ...distinctive ? ["The reports share a distinctive public detail."] : []
  ];
  return { distinctive, band: score < PUBLISHED_MATCH_SCORE ? "Weak" : distinctive ? "Strong lead" : "Possible match", plainReasons };
}
itemRoutes.get("/", async (c) => {
  const q = (c.req.query("q") || "").trim();
  const type = c.req.query("type") || "ALL";
  const category = c.req.query("category") || "ALL";
  const zone = c.req.query("zone") || "ALL";
  const sort = c.req.query("sort") === "oldest" ? "oldest" : "newest";
  const user2 = await getSessionUser(c);
  const filtered = await db.select(q ? reportColumns : feedColumns).from(items).leftJoin(users, eq8(users.id, items.userId)).where(and5(
    ne(items.status, "WITHDRAWN"),
    type === "ALL" ? void 0 : eq8(items.type, type),
    category === "ALL" ? void 0 : eq8(items.category, category),
    zone === "ALL" ? void 0 : eq8(items.zone, zone)
  )).orderBy(sort === "oldest" ? asc3(items.createdAt) : desc3(items.createdAt));
  if (q) {
    let embedding;
    const queryEmbedding = () => embedding ??= getEmbedding(q);
    const scored = await Promise.all(
      filtered.map(async (item) => {
        const res = await scoreSearchQuery(q, { ...item, locationDetail: "" }, queryEmbedding);
        return { item, searchScore: res.score, searchReason: res.reason };
      })
    );
    const matched = scored.filter((x) => x.searchScore > 0).sort((a, b) => b.searchScore - a.searchScore);
    return c.json({
      items: matched.map((x) => ({
        ...sanitizePublicItem(x.item, user2?.id, user2?.role),
        searchReason: x.searchReason
      }))
    });
  }
  return c.json({
    items: filtered.map((item) => sanitizePublicItem(item, user2?.id, user2?.role))
  });
});
itemRoutes.post("/preview-matches", async (c) => {
  const user2 = await getSessionUser(c);
  if (!user2) return c.json({ error: "Sign in to preview matches." }, 401);
  const { fields, occurredAt } = await readReport(c);
  if (!fields) return c.json({ candidates: [] });
  const { type, title, description, category, zone, locationDetail } = fields;
  if (type !== "LOST" && type !== "FOUND" || !title && !description) return c.json({ candidates: [] });
  const oppositeType = type === "LOST" ? "FOUND" : "LOST";
  const candidates = await db.select({ ...matchColumns, anonymous: items.anonymous, ...reporterFields, publicImageUrl: reportColumns.publicImageUrl, updatedAt: items.updatedAt, sensitive: items.sensitive }).from(items).leftJoin(users, eq8(users.id, items.userId)).where(and5(eq8(items.type, oppositeType), ne(items.status, "RETURNED"), ne(items.status, "WITHDRAWN")));
  const draftEmbedding = candidates.some((i) => i.embeddingJson) ? await getEmbedding(buildItemText(fields)) : null;
  const draftItem = {
    title,
    description,
    category,
    zone,
    locationDetail,
    occurredAt,
    embedding: draftEmbedding
  };
  const ranked = candidates.map((candidate) => ({ candidate, ...computeMatch(draftItem, candidate) })).filter((x) => x.score >= 42).sort((a, b) => b.score - a.score).slice(0, 3).map(({ candidate, score, reasons }) => ({
    ...reporterIdentity(candidate, user2.id, user2.role),
    id: candidate.id,
    title: candidate.title,
    type: candidate.type,
    category: candidate.category,
    zone: candidate.zone,
    publicSubplace: candidate.publicSubplace,
    location: publicLocation({ zone: candidate.zone, publicSubplace: candidate.publicSubplace }),
    createdAt: candidate.createdAt,
    score,
    publicImageUrl: publicThumbnail(candidate),
    sensitive: candidate.sensitive,
    ...describePublicMatch(type === "LOST" ? draftItem : candidate, type === "FOUND" ? draftItem : candidate, reasons),
    ...matchPresentation(type === "LOST" ? draftItem : candidate, type === "FOUND" ? draftItem : candidate, score)
  }));
  return c.json({ candidates: ranked });
});
itemRoutes.get("/matches", async (c) => {
  const user2 = await getSessionUser(c);
  if (!user2) return c.json({ error: "Sign in to view matches." }, 401);
  const allMatches = await db.select().from(matches).where(gte(matches.score, PUBLISHED_MATCH_SCORE)).orderBy(desc3(matches.score));
  const allItems = await db.select(reportColumns).from(items).leftJoin(users, eq8(users.id, items.userId));
  const itemMap = new Map(allItems.map((i) => [i.id, i]));
  const personalDismissals = await db.select().from(matchDismissals).where(eq8(matchDismissals.userId, user2.id));
  const dismissedIds = new Set(personalDismissals.map((dismissal) => dismissal.matchId));
  const hydrated = allMatches.filter((m) => !dismissedIds.has(m.id)).map((m) => {
    const lost = itemMap.get(m.lostItemId);
    const found = itemMap.get(m.foundItemId);
    if (!lost || !found || ["RETURNED", "WITHDRAWN"].includes(lost.status) || ["RETURNED", "WITHDRAWN"].includes(found.status)) return null;
    if (user2.role !== "staff" && lost.userId !== user2.id && found.userId !== user2.id) return null;
    return {
      id: m.id,
      score: m.score,
      ...describePublicMatch(lost, found, JSON.parse(m.reasonsJson)),
      ...matchPresentation(lost, found, m.score),
      lostReport: { ...sanitizePublicItem(lost), ...reporterIdentity(lost, user2.id, user2.role) },
      foundCandidate: { ...sanitizePublicItem(found), ...reporterIdentity(found, user2.id, user2.role) }
    };
  }).filter(Boolean);
  return c.json({ matches: hydrated });
});
itemRoutes.patch("/matches/:id/dismiss", async (c) => {
  const user2 = await getSessionUser(c);
  if (!user2) return c.json({ error: "Sign in to dismiss a suggestion for your account." }, 401);
  const id = c.req.param("id");
  const body2 = await c.req.json().catch(() => ({}));
  const parsed = z2.object({ dismissed: z2.boolean().optional().default(true) }).safeParse(body2);
  if (!parsed.success) return c.json({ error: "Invalid dismissal value." }, 400);
  const [match] = await db.select().from(matches).where(eq8(matches.id, id));
  if (!match) return c.json({ error: "Match not found." }, 404);
  const pair = await db.select({ userId: items.userId }).from(items).where(or3(eq8(items.id, match.lostItemId), eq8(items.id, match.foundItemId)));
  if (user2.role !== "staff" && !pair.some((item) => item.userId === user2.id)) return c.json({ error: "You can only update possible matches for your own reports." }, 403);
  const dismissed = parsed.data.dismissed;
  if (dismissed) {
    await db.insert(matchDismissals).values({ matchId: id, userId: user2.id }).onConflictDoNothing();
  } else {
    await db.delete(matchDismissals).where(and5(eq8(matchDismissals.matchId, id), eq8(matchDismissals.userId, user2.id)));
  }
  return c.json({ ok: true, id, dismissed });
});
itemRoutes.post("/matches/rescore", async (c) => {
  const user2 = await getSessionUser(c);
  if (!user2) return c.json({ error: "Sign in to refresh match scores." }, 401);
  const updated = await db.transaction(async (tx) => {
    const allMatches = await tx.select().from(matches);
    const itemMap = new Map((await tx.select({ ...matchColumns, userId: items.userId }).from(items)).map((item) => [item.id, item]));
    let count3 = 0;
    for (const match of allMatches) {
      const lost = itemMap.get(match.lostItemId);
      const found = itemMap.get(match.foundItemId);
      if (!lost || !found || ["RETURNED", "WITHDRAWN"].includes(lost.status) || ["RETURNED", "WITHDRAWN"].includes(found.status)) continue;
      if (user2.role !== "staff" && lost.userId !== user2.id && found.userId !== user2.id) continue;
      const result = computeMatch(lost, found);
      await tx.update(matches).set({ score: result.score, reasonsJson: JSON.stringify(result.reasons) }).where(eq8(matches.id, match.id));
      count3++;
    }
    return count3;
  });
  return c.json({ ok: true, updated });
});
itemRoutes.get("/:id/claim-question", async (c) => {
  const user2 = await getSessionUser(c);
  if (!user2) return c.json({ error: "Sign in to start an ownership claim." }, 401);
  const [item] = await db.select({ type: items.type, status: items.status, verifyPrompt: items.verifyPrompt }).from(items).where(eq8(items.id, c.req.param("id")));
  if (!item) return c.json({ error: "This report could not be found." }, 404);
  if (item.type !== "FOUND" || ["RETURNED", "WITHDRAWN"].includes(item.status)) return c.json({ error: "This report is not accepting ownership claims." }, 409);
  return c.json({ question: item.verifyPrompt || "What private detail would help the finder recognise your item?" });
});
itemRoutes.get("/:id/thumbnail", async (c) => {
  const [row] = await db.select({ jpeg: items.publicImageUrl }).from(items).where(eq8(items.id, c.req.param("id")));
  if (!row?.jpeg?.startsWith(jpegPrefix)) return c.notFound();
  return c.body(Buffer.from(row.jpeg.slice(jpegPrefix.length), "base64"), 200, { "Content-Type": "image/jpeg" });
});
itemRoutes.get("/:id/photos/:position", async (c) => {
  const position = c.req.param("position");
  if (!/^[1-4]$/.test(position)) return c.notFound();
  const [row] = await db.select({ jpeg: itemPhotos.publicImageUrl }).from(itemPhotos).where(and5(eq8(itemPhotos.itemId, c.req.param("id")), eq8(itemPhotos.position, Number(position))));
  if (!row?.jpeg?.startsWith(jpegPrefix)) return c.notFound();
  return c.body(Buffer.from(row.jpeg.slice(jpegPrefix.length), "base64"), 200, { "Content-Type": "image/jpeg" });
});
itemRoutes.get("/:id/private-location", async (c) => {
  const user2 = await getSessionUser(c);
  if (!user2) return c.json({ error: "Sign in to view the exact location." }, 401);
  const [item] = await db.select().from(items).where(eq8(items.id, c.req.param("id")));
  if (!item) return c.json({ error: "Item not found" }, 404);
  if (!can(user2, "report.readPrivate", { ownerId: item.userId })) {
    return c.json({ error: "You do not have access to the exact location." }, 403);
  }
  return c.json(privateLocation(item, user2));
});
itemRoutes.patch("/:id", async (c) => {
  const user2 = await getSessionUser(c);
  if (!user2) return c.json({ error: "Sign in to edit this report." }, 401);
  const id = c.req.param("id");
  const [item] = await db.select().from(items).where(eq8(items.id, id));
  if (!item) return c.json({ error: "Item not found" }, 404);
  const [[claim]] = await Promise.all([
    db.select({ id: claims.id }).from(claims).where(or3(eq8(claims.itemId, id), eq8(claims.lostItemId, id))).limit(1)
  ]);
  assertReportEditable(item, user2.id, Boolean(claim), config.reportEditWindowHours);
  const { body: body2, multipart, occurredAt, fields } = await readReport(c, item);
  const conflict = "The report revision does not match. Refresh the report and review your changes before saving again.";
  const revision = body2.expectedUpdatedAt;
  if (revision !== void 0 && revision !== item.updatedAt && revision !== String(item.updatedAt)) {
    return c.json({ error: conflict }, 409);
  }
  if (!fields) return c.json({ error: "Invalid public report fields." }, 400);
  const { title, description, category, zone, publicSubplace, locationDetail } = fields;
  const mapInputProvided = ["mapLatitude", "mapLongitude", "mapPrecision", "mapRadiusMeters"].some((key3) => Object.hasOwn(body2, key3));
  const mapLocation = normalizeMapLocation(mapInputProvided ? fields : {}, item, body2.mapClear === true || String(body2.mapClear || "") === "true");
  if (title.length < 2) return c.json({ error: "Item title is required." }, 400);
  const photos = multipart ? uploadedPhotos(body2.photo) : [];
  const custody = String(body2.custody ?? item.custody).toUpperCase() === "DESK" ? "DESK" : "FINDER";
  const privateVerificationDetail = String(body2.privateVerificationDetail ?? item.privateVerificationDetail).trim();
  const requestedSensitive = (body2.sensitive === void 0 ? item.sensitive : multipart ? body2.sensitive === "true" : Boolean(body2.sensitive)) || ["id card", "nid", "bank card"].includes(category.toLowerCase());
  const sensitive = photos.length ? requestedSensitive : item.sensitive || requestedSensitive;
  const extras = await db.select().from(itemPhotos).where(eq8(itemPhotos.itemId, id)).orderBy(asc3(itemPhotos.position));
  const existingGallery = [item, ...extras].map(({ publicImageUrl, privateImageUrl }) => ({ publicImageUrl, privateImageUrl }));
  const media = await prepareEditGallery(existingGallery, photos, item.sensitive, sensitive);
  let persisted = false;
  try {
    const embedding = await getEmbedding(buildItemText({ title, description, category, zone }));
    const result = await db.transaction(async (tx) => {
      const now = Date.now();
      const write = await tx.update(items).set({
        title,
        description,
        category,
        zone,
        publicSubplace,
        locationDetail,
        privateLocationDetail: locationDetail,
        ...mapLocation,
        custody,
        privateVerificationDetail,
        sensitive,
        anonymous: fields.anonymous,
        occurredAt,
        visualType: visualMap[category] || "generic",
        embeddingJson: embedding ? JSON.stringify(embedding) : null,
        updatedAt: Math.max(now, item.updatedAt + 1),
        ...media ? media[0] : {}
      }).where(and5(eq8(items.id, id), eq8(items.updatedAt, item.updatedAt)));
      if (write.rowsAffected !== 1) throw new HTTPException4(409, { message: conflict });
      if (media) await saveExtraPhotos(tx, id, media);
      const [afterWrite] = await tx.select().from(items).where(eq8(items.id, id));
      const [freshClaim] = await tx.select({ id: claims.id }).from(claims).where(or3(eq8(claims.itemId, id), eq8(claims.lostItemId, id))).limit(1);
      assertReportEditable(afterWrite, user2.id, Boolean(freshClaim), config.reportEditWindowHours);
      const matchesUpdated = await reconcileMatchesForItem(tx, afterWrite, embedding, now);
      const step = matchesUpdated > 0 ? 2 : 1;
      await tx.update(items).set({ step }).where(eq8(items.id, id));
      return {
        item: {
          ...sanitizePublicItem({ ...afterWrite, step, reporterName: user2.name, reporterEmail: user2.email, reporterStudentId: user2.studentId }, user2.id, user2.role),
          publicImageUrls: publicGallery(afterWrite, media ? media.slice(1).map((photo, index) => ({ ...photo, position: index + 1 })) : extras),
          editedAt: afterWrite.updatedAt
        },
        matchesUpdated
      };
    });
    persisted = true;
    if (media) disposeOldGallery(existingGallery, media);
    return c.json({ ok: true, ...result });
  } catch (error) {
    if (media && !persisted) disposeOldGallery(media, existingGallery);
    throw error;
  }
});
itemRoutes.get("/:id", async (c) => {
  const id = c.req.param("id");
  const user2 = await getSessionUser(c);
  const [item] = await db.select({ ...getTableColumns(items), ...reporterFields }).from(items).leftJoin(users, eq8(users.id, items.userId)).where(eq8(items.id, id));
  if (!item) return c.json({ error: "Item not found" }, 404);
  const extras = await db.select({ position: itemPhotos.position, publicImageUrl: itemPhotos.publicImageUrl }).from(itemPhotos).where(eq8(itemPhotos.itemId, id)).orderBy(asc3(itemPhotos.position));
  const [[claim]] = await Promise.all([
    db.select({ id: claims.id }).from(claims).where(or3(eq8(claims.itemId, id), eq8(claims.lostItemId, id))).limit(1)
  ]);
  return c.json({
    item: {
      ...sanitizePublicItem(item, user2?.id, user2?.role),
      publicImageUrls: publicGallery(item, extras),
      canEdit: isReportEditable(item, user2?.id ?? null, Boolean(claim), config.reportEditWindowHours),
      editDeadline: reportEditDeadline(item.createdAt, config.reportEditWindowHours),
      editedAt: item.updatedAt || null
    }
  });
});
itemRoutes.post("/", async (c) => {
  const user2 = await getSessionUser(c);
  if (!user2) return c.json({ error: "Sign in to publish a report." }, 401);
  const { body: body2, multipart, occurredAt, fields } = await readReport(c);
  if (!fields) return c.json({ error: "Invalid public report fields." }, 400);
  const { title, description, category, zone, publicSubplace, locationDetail } = fields;
  const mapLocation = normalizeMapLocation(fields, void 0, String(body2.mapClear || "") === "true");
  if (title.length < 2) return c.json({ error: "Item title is required." }, 400);
  const type = fields.type.toUpperCase() === "FOUND" ? "FOUND" : "LOST";
  const privateVerificationDetail = String(body2.privateVerificationDetail || "").trim();
  const verifyPrompt = String(body2.verifyPrompt || "").trim();
  const custody = String(body2.custody || "").toUpperCase() === "DESK" ? "DESK" : "FINDER";
  const sensitive = (multipart ? body2.sensitive === "true" : Boolean(body2.sensitive)) || ["id card", "nid", "bank card"].includes(category.toLowerCase());
  const photos = multipart ? uploadedPhotos(body2.photo) : [];
  if (type === "FOUND" && !photos.length) return c.json({ error: "Choose a non-empty photo of the found item before publishing." }, 400);
  const processed = await processUploadedImages(photos, sensitive);
  let persisted = false;
  try {
    const id = `CF-${crypto7.randomUUID()}`;
    const now = Date.now();
    const embedding = await getEmbedding(
      buildItemText({ title, description, category, zone })
    );
    const newItem = {
      id,
      userId: user2.id,
      anonymous: fields.anonymous,
      title,
      type,
      category,
      zone,
      publicSubplace,
      ...mapLocation,
      locationDetail,
      privateLocationDetail: locationDetail,
      description: description || "No additional public details provided.",
      privateVerificationDetail,
      verifyPrompt: verifyPrompt || "Provide a private identifying detail that only the true owner would know.",
      custody,
      sensitive,
      publicImageUrl: processed[0]?.publicImageUrl ?? null,
      privateImageUrl: processed[0]?.privateImageUrl ?? null,
      visualType: visualMap[category] || "generic",
      embeddingJson: embedding ? JSON.stringify(embedding) : null,
      step: 1,
      status: "OPEN",
      occurredAt,
      createdAt: now,
      updatedAt: 0
    };
    const result = await db.transaction(async (tx) => {
      await tx.insert(items).values(newItem);
      await saveExtraPhotos(tx, id, processed);
      await tx.insert(notifications).values({
        id: `notif-${crypto7.randomUUID()}`,
        userId: user2.id,
        title: "Report published",
        message: `Your ${type.toLowerCase()} report \u201C${title}\u201D is now available for the community to find.`,
        itemId: id,
        read: false,
        createdAt: now
      });
      const oppositeType = type === "LOST" ? "FOUND" : "LOST";
      const candidates = await tx.select(matchColumns).from(items).where(and5(eq8(items.type, oppositeType), ne(items.status, "RETURNED"), ne(items.status, "WITHDRAWN")));
      const scoreInput = { ...fields, occurredAt, embedding };
      const comparisons = candidates.map((candidate) => ({ candidate, ...computeMatch(scoreInput, candidate) }));
      let bestMatchScore = 0;
      for (const { candidate, score, reasons } of comparisons) {
        if (score < PUBLISHED_MATCH_SCORE) continue;
        const lost = type === "LOST" ? newItem : candidate;
        const found = type === "FOUND" ? newItem : candidate;
        bestMatchScore = Math.max(bestMatchScore, score);
        await tx.insert(matches).values({
          id: `M-${crypto7.randomUUID()}`,
          lostItemId: lost.id,
          foundItemId: found.id,
          score,
          reasonsJson: JSON.stringify(reasons),
          dismissed: false,
          createdAt: now
        });
        if (newItem.step < 2) {
          await tx.update(items).set({ step: 2 }).where(eq8(items.id, newItem.id));
          newItem.step = 2;
        }
        if (candidate.step < 2) await tx.update(items).set({ step: 2 }).where(eq8(items.id, candidate.id));
      }
      const top = selectAlertCandidate(comparisons);
      if (top && top.candidate.status === "OPEN" && top.candidate.userId !== user2.id) {
        const lost = type === "LOST" ? newItem : top.candidate;
        const found = type === "FOUND" ? newItem : top.candidate;
        const [lostOwner] = await tx.select({ id: users.id, email: users.email }).from(users).where(eq8(users.id, lost.userId));
        if (lostOwner) {
          const label = "Possible match";
          const message = `Your lost report "${lost.title}" is similar to "${found.title}". This ranking is not proof of ownership. Review it: ${config.appUrl}/#matches`;
          await tx.insert(notifications).values({
            id: `notif-${crypto7.randomUUID()}`,
            userId: lostOwner.id,
            title: label,
            message,
            itemId: found.id,
            read: false,
            createdAt: now
          });
          return { bestMatchScore, alert: { email: lostOwner.email, title: `[CampusFind] ${label} for "${lost.title}"`, message } };
        }
      }
      return { bestMatchScore, alert: null };
    });
    persisted = true;
    await evaluateWatchersForReport(id);
    if (result.alert) await sendAlertEmail(result.alert.email, result.alert.title, result.alert.message);
    return c.json(
      {
        item: {
          ...sanitizePublicItem({ ...newItem, reporterName: user2.name, reporterEmail: user2.email, reporterStudentId: user2.studentId }, user2.id, user2.role),
          publicImageUrls: publicGallery(newItem, processed.slice(1).map((photo, index) => ({ ...photo, position: index + 1 })))
        },
        matchesCreated: result.bestMatchScore >= PUBLISHED_MATCH_SCORE,
        bestMatchScore: result.bestMatchScore
      },
      201
    );
  } catch (error) {
    if (!persisted) processed.forEach(cleanupUploadedImage);
    throw error;
  }
});

// src/routes/claims.ts
import crypto8 from "node:crypto";
import { and as and6, desc as desc4, eq as eq9, inArray as inArray3, or as or4 } from "drizzle-orm";
import { Hono as Hono3 } from "hono";
import { HTTPException as HTTPException5 } from "hono/http-exception";
import { z as z3 } from "zod";
init_pickup_code();
init_config();
var claimRoutes = new Hono3();
var createClaimSchema = z3.object({
  itemId: z3.string().trim().min(1),
  lostItemId: z3.string().trim().min(1),
  proofText: z3.string().trim().min(3).max(1e3)
});
var reviewClaimSchema = z3.object({
  decision: z3.enum(["APPROVED", "REJECTED"]),
  reviewerNote: z3.string().max(500).optional().default(""),
  lostItemId: z3.string().trim().min(1).optional(),
  reissue: z3.boolean().optional().default(false)
});
var handoverSchema = z3.object({
  handoverCode: z3.string().transform((s) => s.replace(/[\u09e6-\u09ef]/g, (d) => String(d.charCodeAt(0) - 2534))).pipe(z3.string().regex(/^\d{6}$/))
});
var CODE_TTL = 24 * 3600 * 1e3;
var MAX_CODE_ATTEMPTS = 5;
async function updateReportState(tx, itemIds) {
  const ids = [...new Set(itemIds.filter((id) => Boolean(id)))];
  if (!ids.length) return;
  const reports = await tx.select({ id: items.id, status: items.status }).from(items);
  const reportMap = new Map(reports.map((item) => [item.id, item]));
  const activeClaims = await tx.select().from(claims).where(and6(
    inArray3(claims.status, ["PENDING", "APPROVED"]),
    or4(inArray3(claims.itemId, ids), inArray3(claims.lostItemId, ids))
  ));
  const linkedMatches = await tx.select().from(matches).where(or4(inArray3(matches.lostItemId, ids), inArray3(matches.foundItemId, ids)));
  for (const id of ids) {
    if (!reportMap.has(id) || ["RETURNED", "WITHDRAWN"].includes(reportMap.get(id).status)) continue;
    const claimed = activeClaims.some((claim) => claim.itemId === id || claim.lostItemId === id);
    const matched = linkedMatches.some(
      (match) => (match.lostItemId === id || match.foundItemId === id) && reportMap.get(match.lostItemId)?.status !== "RETURNED" && reportMap.get(match.foundItemId)?.status !== "RETURNED"
    );
    await tx.update(items).set({ status: claimed ? "CLAIMED" : "OPEN", step: claimed ? 3 : matched ? 2 : 1 }).where(eq9(items.id, id));
  }
}
claimRoutes.post("/", async (c) => {
  const user2 = await getSessionUser(c);
  if (!user2) return c.json({ error: "Please sign in to submit an ownership claim." }, 401);
  const body2 = await c.req.json().catch(() => null);
  const parsed = createClaimSchema.safeParse(body2);
  if (!parsed.success) return c.json({ error: "Select your LOST report and provide a clear ownership proof." }, 400);
  const result = await db.transaction(async (tx) => {
    const [item] = await tx.select().from(items).where(eq9(items.id, parsed.data.itemId));
    if (!item) throw new HTTPException5(404, { message: "Item not found." });
    if (item.type !== "FOUND") throw new HTTPException5(400, { message: "Ownership claims must target a FOUND report." });
    if (item.userId === user2.id) throw new HTTPException5(400, { message: "You cannot submit a claim on your own report." });
    if (["RETURNED", "WITHDRAWN"].includes(item.status)) throw new HTTPException5(409, { message: "This item has already been returned." });
    const [lost] = await tx.select().from(items).where(eq9(items.id, parsed.data.lostItemId));
    if (!lost || lost.type !== "LOST") throw new HTTPException5(400, { message: "Select a valid LOST report." });
    if (lost.userId !== user2.id) throw new HTTPException5(403, { message: "The LOST report must belong to you." });
    if (["RETURNED", "WITHDRAWN"].includes(lost.status)) throw new HTTPException5(409, { message: "Your LOST report is already resolved." });
    const winners = await tx.select().from(claims).where(and6(
      inArray3(claims.status, ["APPROVED", "COMPLETED"]),
      or4(eq9(claims.itemId, item.id), eq9(claims.lostItemId, lost.id))
    ));
    if (winners.length) throw new HTTPException5(409, { message: "One of these reports already has an approved ownership claim." });
    const duplicate = await tx.select().from(claims).where(and6(eq9(claims.itemId, item.id), eq9(claims.claimantId, user2.id), inArray3(claims.status, ["PENDING", "APPROVED"])));
    if (duplicate.length) throw new HTTPException5(409, { message: "You already have an active claim for this item." });
    const now = Date.now();
    const claimId = `CLM-${crypto8.randomUUID()}`;
    await tx.insert(claims).values({
      id: claimId,
      itemId: item.id,
      lostItemId: lost.id,
      claimantId: user2.id,
      proofText: parsed.data.proofText,
      status: "PENDING",
      createdAt: now,
      updatedAt: now
    });
    await tx.update(items).set({ step: 3, status: "CLAIMED" }).where(inArray3(items.id, [item.id, lost.id]));
    const [poster] = await tx.select({ id: users.id, email: users.email }).from(users).where(eq9(users.id, item.userId));
    if (poster) await tx.insert(notifications).values({
      id: `notif-${crypto8.randomUUID()}`,
      userId: poster.id,
      title: "New Ownership Verification Claim",
      message: "Ownership proof was submitted for your report. Review it in My Activity.",
      itemId: item.id,
      read: false,
      createdAt: now
    });
    return { claimId, poster };
  });
  if (result.poster) {
    await sendAlertEmail(
      result.poster.email,
      "[CampusFind] Ownership claim submitted",
      `Ownership proof was submitted for your report. Sign in to review it in My Activity: ${config.appUrl}/#activity`
    );
  }
  return c.json({ ok: true, claimId: result.claimId }, 201);
});
claimRoutes.get("/my-activity", async (c) => {
  const user2 = await getSessionUser(c);
  if (!user2) return c.json({ error: "Unauthorized" }, 401);
  const allItems = await db.select({
    id: items.id,
    userId: items.userId,
    anonymous: items.anonymous,
    title: items.title,
    type: items.type,
    status: items.status,
    step: items.step,
    zone: items.zone,
    category: items.category,
    custody: items.custody,
    privateVerificationDetail: items.privateVerificationDetail,
    createdAt: items.createdAt
  }).from(items).orderBy(desc4(items.createdAt));
  const allClaims = await db.select().from(claims).orderBy(desc4(claims.createdAt));
  const allUsers = await db.select({ id: users.id, name: users.name, email: users.email, studentId: users.studentId }).from(users);
  const itemMap = new Map(allItems.map((i) => [i.id, i]));
  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const myReports = allItems.filter((i) => i.userId === user2.id || user2.role === "staff").map((i) => ({
    ...reporterIdentity({ ...i, reporterName: userMap.get(i.userId)?.name, reporterEmail: userMap.get(i.userId)?.email, reporterStudentId: userMap.get(i.userId)?.studentId }, user2.id, user2.role),
    id: i.id,
    title: i.title,
    type: i.type,
    category: i.category,
    zone: i.zone,
    location: i.zone || "Location not specified",
    custody: i.custody,
    step: i.step,
    status: i.status,
    privateVerificationDetail: i.privateVerificationDetail,
    createdAt: i.createdAt
  }));
  const outgoingClaims = allClaims.filter((cl) => cl.claimantId === user2.id).map((cl) => {
    const item = itemMap.get(cl.itemId);
    const poster = item ? userMap.get(item.userId) : null;
    const expired = !cl.handoverCodeExpiresAt || cl.handoverCodeExpiresAt <= Date.now();
    const locked = cl.handoverAttempts >= MAX_CODE_ATTEMPTS;
    return {
      id: cl.id,
      itemId: cl.itemId,
      lostItemId: cl.lostItemId,
      lostItemTitle: cl.lostItemId ? itemMap.get(cl.lostItemId)?.title : null,
      ...item ? reporterIdentity({ ...item, reporterName: poster?.name, reporterEmail: poster?.email, reporterStudentId: poster?.studentId }, user2.id, user2.role) : {},
      itemTitle: item?.title || "Unknown Item",
      itemZone: item?.zone || "",
      custody: item?.custody || "FINDER",
      proofText: cl.proofText,
      status: cl.status,
      // Claimant sees handover code & finder contact ONLY after approval
      handoverCode: cl.status === "APPROVED" && !expired && !locked && cl.handoverCode !== null ? openPickupCode(cl.id, cl.handoverCode) : null,
      handoverCodeExpiresAt: cl.handoverCodeExpiresAt,
      handoverAttempts: cl.handoverAttempts,
      handoverExpired: cl.status === "APPROVED" && expired,
      handoverLocked: cl.status === "APPROVED" && locked,
      contactEmail: cl.status === "APPROVED" && (!item?.anonymous || user2.role === "staff") ? poster?.email : null,
      reviewerNote: cl.reviewerNote,
      createdAt: cl.createdAt
    };
  });
  const incomingClaims = allClaims.filter((cl) => {
    const item = itemMap.get(cl.itemId);
    if (!item) return false;
    return item.userId === user2.id || user2.role === "staff";
  }).map((cl) => {
    const item = itemMap.get(cl.itemId);
    const claimant = userMap.get(cl.claimantId);
    const anonymousClaimant = Boolean(cl.lostItemId && itemMap.get(cl.lostItemId)?.anonymous && user2.role !== "staff");
    return {
      id: cl.id,
      itemId: cl.itemId,
      itemStatus: item.status,
      lostItemId: cl.lostItemId,
      lostItemTitle: cl.lostItemId ? itemMap.get(cl.lostItemId)?.title : null,
      claimantAnonymous: anonymousClaimant,
      claimantId: anonymousClaimant ? void 0 : cl.claimantId,
      eligibleLostReports: cl.lostItemId ? [] : allItems.filter((report) => report.type === "LOST" && report.userId === cl.claimantId && !["RETURNED", "WITHDRAWN"].includes(report.status)).map((report) => ({ id: report.id, title: report.title })),
      itemTitle: item.title,
      itemType: item.type,
      privateVerificationDetail: item.privateVerificationDetail || "(None provided)",
      claimantName: anonymousClaimant ? "Anonymous" : claimant?.name || "Student",
      claimantEmail: anonymousClaimant ? "" : claimant?.email || "",
      claimantStudentId: anonymousClaimant ? "" : claimant?.studentId || "",
      proofText: cl.proofText,
      status: cl.status,
      handoverCodeExpiresAt: cl.handoverCodeExpiresAt,
      handoverAttempts: cl.handoverAttempts,
      handoverExpired: cl.status === "APPROVED" && (!cl.handoverCodeExpiresAt || cl.handoverCodeExpiresAt <= Date.now()),
      handoverLocked: cl.status === "APPROVED" && cl.handoverAttempts >= MAX_CODE_ATTEMPTS,
      reviewerNote: cl.reviewerNote,
      createdAt: cl.createdAt
    };
  });
  return c.json({ myReports, outgoingClaims, incomingClaims });
});
claimRoutes.patch("/:id/review", async (c) => {
  const user2 = await getSessionUser(c);
  if (!user2) return c.json({ error: "Unauthorized" }, 401);
  const id = c.req.param("id");
  const body2 = await c.req.json().catch(() => null);
  const parsed = reviewClaimSchema.safeParse(body2);
  if (!parsed.success) return c.json({ error: "Invalid review decision." }, 400);
  const result = await db.transaction(async (tx) => {
    const [claim] = await tx.select().from(claims).where(eq9(claims.id, id));
    if (!claim) throw new HTTPException5(404, { message: "Claim not found." });
    const [item] = await tx.select().from(items).where(eq9(items.id, claim.itemId));
    if (!item) throw new HTTPException5(404, { message: "Item not found." });
    if (item.userId !== user2.id && user2.role !== "staff") throw new HTTPException5(403, { message: "Only the reporter or campus desk can review this claim." });
    if (claim.status === "COMPLETED" || item.status === "RETURNED") throw new HTTPException5(409, { message: "This handover is already completed." });
    if (claim.status === "REJECTED") {
      if (parsed.data.decision === "REJECTED") return { status: claim.status };
      throw new HTTPException5(409, { message: "A rejected claim cannot be approved. Submit a new claim." });
    }
    if (claim.status === "APPROVED" && parsed.data.decision === "REJECTED") throw new HTTPException5(409, { message: "An approved claim cannot be reversed through claim review." });
    const now = Date.now();
    let lostItemId = claim.lostItemId;
    let storedCode = null;
    if (parsed.data.decision === "APPROVED") {
      lostItemId ||= parsed.data.lostItemId || null;
      if (!lostItemId) throw new HTTPException5(400, { message: "Select the corresponding claimant-owned LOST report before approval." });
      if (claim.lostItemId && parsed.data.lostItemId && claim.lostItemId !== parsed.data.lostItemId) throw new HTTPException5(400, { message: "An existing report association cannot be changed." });
      const [lost] = await tx.select().from(items).where(eq9(items.id, lostItemId));
      if (!lost || lost.type !== "LOST" || lost.userId !== claim.claimantId || item.type !== "FOUND") throw new HTTPException5(400, { message: "The LOST and FOUND association is invalid." });
      if (["RETURNED", "WITHDRAWN"].includes(lost.status)) throw new HTTPException5(409, { message: "The LOST report has already been resolved." });
      const winners = await tx.select().from(claims).where(and6(inArray3(claims.status, ["APPROVED", "COMPLETED"]), or4(eq9(claims.itemId, item.id), eq9(claims.lostItemId, lostItemId))));
      if (winners.some((winner) => winner.id !== id)) throw new HTTPException5(409, { message: "Another claim is already approved for one of these reports." });
      if (claim.status === "APPROVED" && !parsed.data.reissue) {
        if (!claim.lostItemId) {
          await tx.update(claims).set({ lostItemId }).where(eq9(claims.id, id));
          await updateReportState(tx, [item.id, lostItemId]);
        }
        return { status: claim.status };
      }
      if (claim.status === "APPROVED" && claim.handoverCodeExpiresAt && claim.handoverCodeExpiresAt > now && claim.handoverAttempts < MAX_CODE_ATTEMPTS) throw new HTTPException5(409, { message: "The pickup code is still active. Renew only an expired or locked code." });
      storedCode = issuePickupCode(id, claim.handoverCode);
    }
    await tx.update(claims).set({
      status: parsed.data.decision,
      lostItemId,
      handoverCode: storedCode,
      handoverCodeExpiresAt: storedCode ? now + CODE_TTL : null,
      handoverAttempts: 0,
      reviewerNote: parsed.data.reviewerNote,
      updatedAt: now
    }).where(eq9(claims.id, id));
    await updateReportState(tx, [item.id, lostItemId]);
    const [claimant] = await tx.select({ id: users.id, email: users.email }).from(users).where(eq9(users.id, claim.claimantId));
    if (claimant) await tx.insert(notifications).values({
      id: `notif-${crypto8.randomUUID()}`,
      userId: claimant.id,
      title: storedCode ? parsed.data.reissue ? "Pickup Code Renewed" : "Ownership Approved - Handover Code Ready" : "Verification Claim Rejected",
      message: storedCode ? "Your claim was approved. View your pickup code in My Activity." : "Your claim was not approved. View the review in My Activity.",
      itemId: item.id,
      read: false,
      createdAt: now
    });
    return { status: parsed.data.decision, claimant };
  });
  if ("claimant" in result && result.claimant) await sendAlertEmail(
    result.claimant.email,
    "[CampusFind] Ownership claim update",
    result.status === "APPROVED" ? `Your claim was approved. Sign in to view your pickup code in My Activity: ${config.appUrl}/#activity` : `Your ownership claim was rejected. View My Activity for details: ${config.appUrl}/#activity`
  );
  return c.json({ ok: true, status: result.status });
});
claimRoutes.post("/:id/complete-handover", async (c) => {
  const user2 = await getSessionUser(c);
  if (!user2) return c.json({ error: "Unauthorized" }, 401);
  const id = c.req.param("id");
  const body2 = await c.req.json().catch(() => null);
  const parsed = handoverSchema.safeParse(body2);
  if (!parsed.success) return c.json({ error: "Enter the 6-digit handover code." }, 400);
  const result = await db.transaction(async (tx) => {
    const [claim] = await tx.select().from(claims).where(eq9(claims.id, id));
    if (!claim) throw new HTTPException5(404, { message: "Claim not found." });
    const [item] = await tx.select().from(items).where(eq9(items.id, claim.itemId));
    if (!item) throw new HTTPException5(404, { message: "Item not found." });
    if (item.userId !== user2.id && user2.role !== "staff") throw new HTTPException5(403, { message: "Only the finder or campus desk can complete handover." });
    if (claim.status === "COMPLETED") return { ok: true };
    if (claim.status !== "APPROVED") throw new HTTPException5(409, { message: "This claim is not approved for pickup." });
    const now = Date.now();
    if (!claim.handoverCodeExpiresAt || claim.handoverCodeExpiresAt <= now) return { ok: false, status: 400, error: "The handover code has expired. Renew it before pickup." };
    if (claim.handoverAttempts >= MAX_CODE_ATTEMPTS) return { ok: false, status: 429, error: "The handover code is locked after five incorrect attempts. Renew it before pickup." };
    if (!matchesPickupCode(id, claim.handoverCode, parsed.data.handoverCode)) {
      await tx.update(claims).set({ handoverAttempts: claim.handoverAttempts + 1, updatedAt: now }).where(eq9(claims.id, id));
      return { ok: false, status: 400, error: "Invalid handover code." };
    }
    const [lost] = claim.lostItemId ? await tx.select().from(items).where(eq9(items.id, claim.lostItemId)) : [];
    if (!lost || lost.type !== "LOST" || lost.userId !== claim.claimantId || item.type !== "FOUND") throw new HTTPException5(409, { message: "Link the corresponding claimant-owned LOST report before handover." });
    if (item.status === "RETURNED" || lost.status === "RETURNED") throw new HTTPException5(409, { message: "One of these reports is already resolved." });
    const competing = await tx.select().from(claims).where(and6(eq9(claims.status, "PENDING"), or4(eq9(claims.itemId, item.id), eq9(claims.lostItemId, lost.id))));
    await tx.update(claims).set({ status: "COMPLETED", handoverCode: null, handoverCodeExpiresAt: null, updatedAt: now }).where(eq9(claims.id, id));
    await tx.update(items).set({ step: 4, status: "RETURNED" }).where(inArray3(items.id, [item.id, lost.id]));
    if (competing.length) {
      await tx.update(claims).set({
        status: "REJECTED",
        handoverCode: null,
        handoverCodeExpiresAt: null,
        reviewerNote: "Another ownership claim completed the handover.",
        updatedAt: now
      }).where(inArray3(claims.id, competing.map((other) => other.id)));
      await updateReportState(tx, competing.flatMap((other) => [other.itemId, other.lostItemId]));
      await tx.insert(notifications).values(competing.map((other) => ({
        id: `notif-${crypto8.randomUUID()}`,
        userId: other.claimantId,
        title: "Verification Claim Rejected",
        message: "An associated item was returned through another ownership claim.",
        itemId: other.itemId,
        read: false,
        createdAt: now
      })));
    }
    await tx.insert(notifications).values([.../* @__PURE__ */ new Set([claim.claimantId, item.userId])].map((userId) => ({
      id: `notif-${crypto8.randomUUID()}`,
      userId,
      title: "Handover Completed",
      message: "The item was returned. Both associated reports are now resolved.",
      itemId: item.id,
      read: false,
      createdAt: now
    })));
    return { ok: true };
  });
  if (!result.ok) return c.json({ error: result.error }, result.status);
  return c.json({ ok: true, status: "RETURNED" });
});

// src/routes/notifications.ts
import { Hono as Hono4 } from "hono";
import { z as z4 } from "zod";
var notificationRoutes = new Hono4();
notificationRoutes.get("/", async (c) => {
  const user2 = await getSessionUser(c);
  if (!user2) return c.json({ error: "Unauthorized" }, 401);
  return c.json({ notifications: await publicNotifications(user2.id) });
});
notificationRoutes.post("/read", async (c) => {
  const user2 = await getSessionUser(c);
  if (!user2) return c.json({ error: "Unauthorized" }, 401);
  const parsed = z4.object({ ids: z4.array(z4.string().min(1).max(160)).min(1).max(50) }).safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Select the displayed notifications to mark as read." }, 400);
  await markNotificationsRead(db, user2.id, parsed.data.ids);
  return c.json({ ok: true });
});
notificationRoutes.get("/preferences", async (c) => {
  const user2 = await getSessionUser(c);
  if (!user2) return c.json({ error: "Unauthorized" }, 401);
  return c.json({ eventTypes: NOTIFICATION_EVENT_TYPES, preferences: await getNotificationPreferences(db, user2.id) });
});
notificationRoutes.patch("/preferences", async (c) => {
  const user2 = await getSessionUser(c);
  if (!user2) return c.json({ error: "Unauthorized" }, 401);
  const input = await c.req.json().catch(() => null);
  const parsed = z4.record(z4.enum(NOTIFICATION_EVENT_TYPES), z4.object({ inApp: z4.boolean().optional(), email: z4.boolean().optional() })).safeParse(input);
  if (!parsed.success) return c.json({ error: "Invalid notification preferences." }, 400);
  return c.json({ preferences: await updateNotificationPreferences(db, user2.id, parsed.data) });
});

// src/routes/watchlists.ts
import { and as and7, desc as desc5, eq as eq10 } from "drizzle-orm";
import { Hono as Hono5 } from "hono";
import { z as z5 } from "zod";
var watchlistRoutes = new Hono5();
var searchInput = z5.object({ name: z5.string().trim().max(80).optional(), q: z5.string().max(120).optional(), type: z5.enum(["ALL", "LOST", "FOUND"]).optional(), category: z5.string().max(80).optional(), zone: z5.string().max(120).optional(), colour: z5.string().trim().max(80).optional(), since: z5.union([z5.literal(""), z5.iso.date()]).optional(), sort: z5.enum(["newest", "oldest"]).optional(), timeWindowDays: z5.number().int().positive().max(365).nullable().optional() });
async function user(c) {
  return getSessionUser(c);
}
watchlistRoutes.get("/", async (c) => {
  const current = await user(c);
  if (!current) return c.json({ error: "Unauthorized" }, 401);
  const searches = await db.select().from(savedSearches).where(eq10(savedSearches.userId, current.id)).orderBy(desc5(savedSearches.updatedAt));
  const watched = await db.select({ id: watchlists.id, itemId: watchlists.itemId, active: watchlists.active, updatedAt: watchlists.updatedAt, title: items.title, type: items.type, zone: items.zone }).from(watchlists).innerJoin(items, eq10(items.id, watchlists.itemId)).where(eq10(watchlists.userId, current.id)).orderBy(desc5(watchlists.updatedAt));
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
  const parsed = z5.object({ active: z5.boolean().optional(), name: z5.string().trim().min(1).max(80).optional() }).safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid saved search update." }, 400);
  const [row] = await db.update(savedSearches).set({ ...parsed.data, updatedAt: Date.now() }).where(and7(eq10(savedSearches.id, c.req.param("id")), eq10(savedSearches.userId, current.id))).returning();
  return row ? c.json({ search: row }) : c.json({ error: "Saved search not found." }, 404);
});
watchlistRoutes.delete("/searches/:id", async (c) => {
  const current = await user(c);
  if (!current) return c.json({ error: "Unauthorized" }, 401);
  await db.delete(savedSearches).where(and7(eq10(savedSearches.id, c.req.param("id")), eq10(savedSearches.userId, current.id)));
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
  const parsed = z5.object({ active: z5.boolean() }).safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid watchlist update." }, 400);
  const [row] = await db.update(watchlists).set({ active: parsed.data.active, updatedAt: Date.now() }).where(and7(eq10(watchlists.itemId, c.req.param("itemId")), eq10(watchlists.userId, current.id))).returning();
  return row ? c.json({ watchlist: row }) : c.json({ error: "Watchlist entry not found." }, 404);
});
watchlistRoutes.delete("/items/:itemId", async (c) => {
  const current = await user(c);
  if (!current) return c.json({ error: "Unauthorized" }, 401);
  await db.delete(watchlists).where(and7(eq10(watchlists.itemId, c.req.param("itemId")), eq10(watchlists.userId, current.id)));
  return c.json({ ok: true });
});

// src/routes/ui.ts
import { and as and9, desc as desc6, eq as eq12, getTableColumns as getTableColumns2, gte as gte2, inArray as inArray5, ne as ne2 } from "drizzle-orm";
import { Hono as Hono7 } from "hono";

// src/routes/ui-cases.ts
import { randomUUID } from "node:crypto";
import { and as and8, eq as eq11, inArray as inArray4, or as or5, sql as sql4 } from "drizzle-orm";
import { Hono as Hono6 } from "hono";
import { HTTPException as HTTPException6 } from "hono/http-exception";
import { z as z6 } from "zod";
var uiCaseRoutes = new Hono6();
var ready;
uiCaseRoutes.use("*", async (_c, next) => {
  ready ??= client.execute(`CREATE TABLE IF NOT EXISTS ui_case_notes (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL, item_id TEXT REFERENCES items(id),
    claim_id TEXT REFERENCES claims(id), actor_id TEXT NOT NULL REFERENCES users(id),
    text TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'open', created_at INTEGER NOT NULL)`).catch((error) => {
    ready = void 0;
    throw error;
  });
  await ready;
  await next();
});
var protect = (value) => value.replace(/[০-৯]/g, (c) => String(c.charCodeAt(0) - 2534)).replace(/(?:\+?\d[\d ()-]{7,}\d)|(?:[\w.+-]+@[\w.-]+\.[a-z]{2,})/gi, "[contact detail protected]");
async function signedIn(c) {
  const user2 = await getSessionUser(c);
  if (!user2) throw new HTTPException6(401, { message: "Sign in to continue." });
  return user2;
}
async function caseFor(c) {
  const user2 = await signedIn(c);
  const [claim] = await db.select().from(claims).where(eq11(claims.id, c.req.param("id")));
  if (!claim) throw new HTTPException6(404, { message: "This recovery case could not be found." });
  const [item] = await db.select().from(items).where(eq11(items.id, claim.itemId));
  if (!item || user2.role !== "staff" && user2.id !== claim.claimantId && user2.id !== item.userId)
    throw new HTTPException6(403, { message: "Only the people in this recovery case and the campus desk can open it." });
  return { user: user2, claim, item };
}
async function noteText(c) {
  const input = z6.object({ text: z6.string().trim().min(3).max(1e3) }).safeParse(await c.req.json().catch(() => null));
  if (!input.success) throw new HTTPException6(400, { message: "Write between 3 and 1000 characters, then try again." });
  return protect(input.data.text);
}
async function addNote(kind, itemId, claimId, actorId, text3) {
  const id = `note-${randomUUID()}`, createdAt = Date.now();
  await client.execute({
    sql: "INSERT INTO ui_case_notes(id,kind,item_id,claim_id,actor_id,text,created_at) VALUES(?,?,?,?,?,?,?)",
    args: [id, kind, itemId, claimId, actorId, text3, createdAt]
  });
  return { id, text: text3, createdAt };
}
uiCaseRoutes.get("/claims/:id/messages", async (c) => {
  const { user: user2, claim } = await caseFor(c);
  const rows2 = (await client.execute({ sql: "SELECT id,actor_id,text,created_at FROM ui_case_notes WHERE claim_id=? AND kind='message' ORDER BY created_at,id", args: [claim.id] })).rows;
  return c.json({ messages: rows2.map((row) => ({ id: row.id, mine: row.actor_id === user2.id, text: row.text, createdAt: row.created_at })) });
});
uiCaseRoutes.post("/claims/:id/messages", async (c) => {
  const { user: user2, claim, item } = await caseFor(c);
  if (!["PENDING", "APPROVED"].includes(claim.status)) return c.json({ error: "This conversation is closed. Ask the campus desk if you need help." }, 409);
  const message = await addNote("message", item.id, claim.id, user2.id, await noteText(c));
  return c.json({ message: { ...message, mine: true } }, 201);
});
uiCaseRoutes.post("/claims/:id/problem", async (c) => {
  const { user: user2, claim, item } = await caseFor(c);
  const problem = await addNote("problem", item.id, claim.id, user2.id, await noteText(c));
  return c.json({ problem, message: "The campus desk can now review your concern." }, 201);
});
uiCaseRoutes.get("/problems", async (c) => {
  const user2 = await signedIn(c);
  if (user2.role !== "staff") return c.json({ error: "Only the campus desk can open the review queue." }, 403);
  const problems = (await client.execute("SELECT n.id,n.claim_id AS claimId,n.item_id AS itemId,n.text,n.state,n.created_at AS createdAt,i.title FROM ui_case_notes n JOIN items i ON i.id=n.item_id WHERE kind='problem' ORDER BY n.created_at DESC,n.id")).rows;
  return c.json({ problems });
});
uiCaseRoutes.post("/problems/:id/resolve", async (c) => {
  const user2 = await signedIn(c);
  if (user2.role !== "staff") return c.json({ error: "Only the campus desk can close a concern." }, 403);
  const result = await client.execute({ sql: "UPDATE ui_case_notes SET state='resolved' WHERE id=? AND kind='problem'", args: [c.req.param("id")] });
  if (!result.rowsAffected) return c.json({ error: "This concern could not be found." }, 404);
  return c.json({ ok: true });
});
uiCaseRoutes.get("/items/:id/sightings", async (c) => {
  const [item] = await db.select({ id: items.id }).from(items).where(eq11(items.id, c.req.param("id")));
  if (!item) return c.json({ error: "This report could not be found." }, 404);
  const sightings = (await client.execute({ sql: "SELECT id,text,created_at AS createdAt FROM ui_case_notes WHERE item_id=? AND kind='sighting' ORDER BY created_at DESC,id", args: [item.id] })).rows;
  return c.json({ sightings });
});
uiCaseRoutes.post("/items/:id/sightings", async (c) => {
  const user2 = await signedIn(c);
  const [item] = await db.select().from(items).where(eq11(items.id, c.req.param("id")));
  if (!item) return c.json({ error: "This report could not be found." }, 404);
  if (item.type !== "LOST" || item.status !== "OPEN") return c.json({ error: "This report is no longer accepting sightings." }, 409);
  const sighting = await addNote("sighting", item.id, null, user2.id, await noteText(c));
  await db.insert(notifications).values({ id: `notif-${randomUUID()}`, userId: item.userId, title: "New sighting", message: `Someone shared a public sighting of \u201C${item.title}\u201D.`, itemId: item.id, createdAt: Date.now(), read: false });
  return c.json({ sighting }, 201);
});
uiCaseRoutes.post("/items/:id/withdraw", async (c) => {
  const user2 = await signedIn(c);
  const id = c.req.param("id");
  await db.transaction(async (tx) => {
    const [item] = await tx.select().from(items).where(eq11(items.id, id));
    if (!item) throw new HTTPException6(404, { message: "This report could not be found." });
    if (item.userId !== user2.id) throw new HTTPException6(403, { message: "Only the reporter can withdraw this report." });
    if (item.status === "WITHDRAWN") return;
    if (item.status !== "OPEN") throw new HTTPException6(409, { message: "This report has an active recovery. Ask the campus desk for help." });
    const active = await tx.select({ id: claims.id }).from(claims).where(and8(inArray4(claims.status, ["PENDING", "APPROVED", "COMPLETED"]), or5(eq11(claims.itemId, id), eq11(claims.lostItemId, id))));
    if (active.length) throw new HTTPException6(409, { message: "An ownership claim is active. Ask the campus desk before withdrawing." });
    await tx.update(items).set({ status: "WITHDRAWN", updatedAt: Math.max(Date.now(), item.updatedAt + 1) }).where(eq11(items.id, id));
  });
  return c.json({ ok: true });
});
uiCaseRoutes.get("/custody", async (c) => {
  const user2 = await signedIn(c);
  if (user2.role !== "staff") return c.json({ error: "Only the campus desk can open the safe keeping register." }, 403);
  const reports = await db.select({ id: items.id, type: items.type, title: items.title, category: items.category, zone: items.zone, custody: items.custody, status: items.status }).from(items);
  const notes = (await client.execute("SELECT item_id,state,created_at FROM ui_case_notes WHERE kind='custody' ORDER BY created_at DESC,id DESC")).rows;
  return c.json({ custody: reports.filter((item) => item.type !== "LOST" && item.status !== "WITHDRAWN").map((item) => ({
    ...item,
    state: notes.find((note) => note.item_id === item.id)?.state || (item.custody === "DESK" ? "stored" : "finder")
  })) });
});
uiCaseRoutes.post("/items/:id/custody", async (c) => {
  const user2 = await signedIn(c);
  if (user2.role !== "staff") return c.json({ error: "Only the campus desk can change safe keeping." }, 403);
  const input = z6.object({ state: z6.enum(["intake", "stored", "released"]) }).safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({ error: "Choose whether the desk received, stored or released the item." }, 400);
  const id = c.req.param("id");
  await db.transaction(async (tx) => {
    const [item] = await tx.select().from(items).where(eq11(items.id, id));
    if (!item) throw new HTTPException6(404, { message: "This report could not be found." });
    if (item.type !== "FOUND" || ["RETURNED", "WITHDRAWN"].includes(item.status)) throw new HTTPException6(409, { message: "This report is no longer available for desk safe keeping." });
    if (input.data.state === "intake" && item.custody === "DESK") throw new HTTPException6(409, { message: "This item is already held at the desk." });
    if (input.data.state !== "intake" && item.custody !== "DESK") throw new HTTPException6(409, { message: "Receive the item at the desk before updating its storage." });
    await tx.update(items).set({ custody: input.data.state === "released" ? "FINDER" : "DESK" }).where(eq11(items.id, id));
    const text3 = input.data.state === "intake" ? "Received at the campus desk" : input.data.state === "stored" ? "Safely stored at the campus desk" : "Released from the campus desk";
    await tx.run(sql4`INSERT INTO ui_case_notes(id,kind,item_id,actor_id,text,state,created_at) VALUES(${`note-${randomUUID()}`},'custody',${id},${user2.id},${text3},${input.data.state},${Date.now()})`);
  });
  return c.json({ ok: true, state: input.data.state });
});

// src/network/store.ts
import { createHash as createHash3, randomUUID as randomUUID2 } from "node:crypto";
import { HTTPException as HTTPException7 } from "hono/http-exception";
var DEMO_CLOCK = Date.parse("2026-11-29T06:00:00Z");
var ready2;
function ensureNetwork() {
  return ready2 ??= initialize().catch((e) => {
    ready2 = void 0;
    throw e;
  });
}
async function initialize() {
  await client.execute("PRAGMA foreign_keys=ON");
  try {
    const [state] = await rows(client, "SELECT version FROM network_schema_state WHERE id='ready'");
    if (Number(state?.version) === 1) return;
  } catch (error) {
    if (!/no such table:\s*network_schema_state/i.test(String(error.message))) throw error;
  }
  const common = "id TEXT PRIMARY KEY, space TEXT NOT NULL REFERENCES network_spaces(id) ON DELETE CASCADE";
  await client.batch([
    "CREATE TABLE IF NOT EXISTS network_schema_state (id TEXT PRIMARY KEY, version INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS network_spaces (id TEXT PRIMARY KEY, generation INTEGER NOT NULL DEFAULT 1, clock INTEGER NOT NULL)",
    "CREATE TABLE IF NOT EXISTS network_runs (space TEXT PRIMARY KEY REFERENCES network_spaces(id) ON DELETE CASCADE, cursor INTEGER NOT NULL)",
    `CREATE TABLE IF NOT EXISTS network_people (${common}, name TEXT NOT NULL, role TEXT NOT NULL, org TEXT NOT NULL DEFAULT '')`,
    `CREATE TABLE IF NOT EXISTS network_reports (${common}, actor TEXT NOT NULL, type TEXT NOT NULL CHECK(type IN ('lost','found')), state TEXT NOT NULL DEFAULT 'open', title TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL, place_id TEXT NOT NULL, color TEXT NOT NULL DEFAULT '', brand TEXT NOT NULL DEFAULT '', model TEXT NOT NULL DEFAULT '', size TEXT NOT NULL DEFAULT '', answer_hash TEXT NOT NULL, photo TEXT, image_feature TEXT NOT NULL DEFAULT '', occurred_at INTEGER NOT NULL, created_at INTEGER NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS network_candidates (${common}, lost_id TEXT NOT NULL REFERENCES network_reports(id) ON DELETE CASCADE, found_id TEXT NOT NULL REFERENCES network_reports(id) ON DELETE CASCADE, state TEXT NOT NULL DEFAULT 'suggested', evidence TEXT NOT NULL, UNIQUE(lost_id,found_id))`,
    `CREATE TABLE IF NOT EXISTS network_claims (${common}, found_id TEXT NOT NULL REFERENCES network_reports(id) ON DELETE CASCADE, lost_id TEXT NOT NULL REFERENCES network_reports(id) ON DELETE CASCADE, actor TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'submitted', attempts INTEGER NOT NULL DEFAULT 0, next_attempt INTEGER NOT NULL DEFAULT 0, decision TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL)`,
    "CREATE UNIQUE INDEX IF NOT EXISTS network_one_winner ON network_claims(found_id) WHERE state = 'approved'",
    "CREATE UNIQUE INDEX IF NOT EXISTS network_one_lost_winner ON network_claims(lost_id) WHERE state = 'approved'",
    "CREATE UNIQUE INDEX IF NOT EXISTS network_one_claim ON network_claims(found_id, actor) WHERE state NOT IN ('rejected','withdrawn')",
    `CREATE TABLE IF NOT EXISTS network_custody (${common}, report_id TEXT NOT NULL UNIQUE REFERENCES network_reports(id) ON DELETE CASCADE, state TEXT NOT NULL, org TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS network_handovers (${common}, claim_id TEXT NOT NULL REFERENCES network_claims(id) ON DELETE CASCADE, found_id TEXT NOT NULL REFERENCES network_reports(id) ON DELETE CASCADE, state TEXT NOT NULL, token_hash TEXT, expires_at INTEGER)`,
    "CREATE UNIQUE INDEX IF NOT EXISTS network_handover_found ON network_handovers(found_id) WHERE state IN ('approved','token_issued','completed')",
    "CREATE UNIQUE INDEX IF NOT EXISTS network_handover_claim ON network_handovers(claim_id) WHERE state IN ('approved','token_issued','completed')",
    `CREATE TABLE IF NOT EXISTS network_sightings (${common}, report_id TEXT NOT NULL REFERENCES network_reports(id) ON DELETE CASCADE, actor TEXT NOT NULL, place_id TEXT NOT NULL, text TEXT NOT NULL, state TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS network_disputes (${common}, claim_id TEXT NOT NULL REFERENCES network_claims(id) ON DELETE CASCADE, state TEXT NOT NULL, decision TEXT NOT NULL DEFAULT '')`,
    `CREATE TABLE IF NOT EXISTS network_messages (${common}, claim_id TEXT NOT NULL REFERENCES network_claims(id) ON DELETE CASCADE, actor TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS network_notifications (${common}, actor TEXT NOT NULL, type TEXT NOT NULL, entity TEXT NOT NULL, read INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, UNIQUE(space,actor,type,entity))`,
    `CREATE TABLE IF NOT EXISTS network_preferences (space TEXT NOT NULL REFERENCES network_spaces(id) ON DELETE CASCADE, actor TEXT NOT NULL, type TEXT NOT NULL, enabled INTEGER NOT NULL, PRIMARY KEY(space,actor,type))`,
    `CREATE TABLE IF NOT EXISTS network_follows (space TEXT NOT NULL REFERENCES network_spaces(id) ON DELETE CASCADE, actor TEXT NOT NULL, place_id TEXT NOT NULL, PRIMARY KEY(space,actor,place_id))`,
    `CREATE TABLE IF NOT EXISTS network_events (${common}, actor TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, from_state TEXT, to_state TEXT NOT NULL, created_at INTEGER NOT NULL, seq INTEGER NOT NULL)`,
    "CREATE TRIGGER IF NOT EXISTS network_events_immutable_update BEFORE UPDATE ON network_events BEGIN SELECT RAISE(ABORT,'Events are immutable'); END",
    "CREATE TRIGGER IF NOT EXISTS network_events_immutable_delete BEFORE DELETE ON network_events WHEN EXISTS(SELECT 1 FROM network_spaces WHERE id=old.space) BEGIN SELECT RAISE(ABORT,'Events are immutable'); END",
    "INSERT OR IGNORE INTO network_spaces(id,clock) VALUES('live',0)"
  ], "write");
  await initializeZones(client);
  await client.execute("INSERT INTO network_schema_state(id,version) VALUES('ready',1) ON CONFLICT(id) DO UPDATE SET version=excluded.version");
}
async function rows(q, sql5, args = []) {
  return (await q.execute({ sql: sql5, args })).rows;
}
async function one(q, table, id, space) {
  const [r] = await rows(q, `SELECT * FROM ${table} WHERE id=? AND space=?`, [id, space]);
  if (!r)
    throw new HTTPException7(404, { message: "Record not found." });
  return r;
}
function assert(ok, status, message = "Action is not allowed.") {
  if (!ok)
    throw new HTTPException7(status, { message });
}
async function atomic(fn) {
  const tx = await client.transaction("write");
  try {
    const result = await fn(tx);
    await tx.commit();
    return result;
  } catch (e) {
    await tx.rollback();
    throw e;
  }
}
function digest(value) {
  return createHash3("sha256").update(value.normalize("NFKC").trim().toLocaleLowerCase("en").replace(/\s+/g, " ")).digest("hex");
}
async function clock(q, space) {
  return space === "live" ? Date.now() : Number((await rows(q, "SELECT clock FROM network_spaces WHERE id=?", [space]))[0].clock);
}
async function nextId(q, table, space) {
  const [r] = await rows(q, `SELECT COUNT(*) AS n FROM ${table} WHERE space=?`, [space]);
  return space === "live" ? randomUUID2() : `${space}:${table.replace("network_", "")}:${Number(r.n) + 1}`;
}
async function event(q, a, type, id, from, to) {
  const [r] = await rows(q, "SELECT COALESCE(MAX(seq),0)+1 n FROM network_events WHERE space=?", [a.space]);
  await q.execute({ sql: "INSERT INTO network_events VALUES(?,?,?,?,?,?,?,?,?)", args: [await nextId(q, "network_events", a.space), a.space, a.id, type, id, from, to, await clock(q, a.space), Number(r.n)] });
}
async function notice(q, a, recipient, type, entity) {
  const [pref] = await rows(q, "SELECT enabled FROM network_preferences WHERE space=? AND actor=? AND type=?", [a.space, recipient, type]);
  if (pref?.enabled === 0 && ["match", "sighting", "message"].includes(type))
    return;
  const result = await q.execute({ sql: "INSERT OR IGNORE INTO network_notifications VALUES(?,?,?,?,?,?,?)", args: [await nextId(q, "network_notifications", a.space), a.space, recipient, type, entity, 0, await clock(q, a.space)] });
  if (result.rowsAffected)
    await event(q, a, "notification", entity, null, "persisted");
}
var machines = {
  report: { open: ["closed", "withdrawn", "flagged", "returned"], flagged: ["open", "closed"], closed: [], withdrawn: [], returned: [] },
  candidate: { suggested: ["viewed", "dismissed", "claim_linked", "rejected"], viewed: ["dismissed", "claim_linked", "rejected"], dismissed: ["suggested"], claim_linked: ["confirmed_by_humans", "rejected"], confirmed_by_humans: [], rejected: [] },
  claim: { submitted: ["verification_pending", "withdrawn", "rejected", "disputed"], verification_pending: ["verification_passed", "verification_failed", "under_review", "withdrawn", "rejected", "disputed"], verification_failed: ["verification_pending", "under_review", "rejected", "disputed"], verification_passed: ["under_review", "approved", "rejected", "disputed", "withdrawn"], under_review: ["approved", "rejected", "disputed", "withdrawn"], approved: ["disputed", "rejected"], disputed: ["under_review", "rejected"], rejected: [], withdrawn: [] },
  custody: { received: ["stored", "released"], stored: ["released", "disposed"], released: [], disposed: [] },
  handover: { approved: ["token_issued", "completed", "cancelled"], token_issued: ["completed", "expired", "cancelled"], expired: ["cancelled"], cancelled: [], completed: [] },
  sighting: { submitted: ["visible", "removed"], visible: ["flagged", "removed"], flagged: ["visible", "removed"], removed: [] },
  dispute: { open: ["evidence_review"], evidence_review: ["decided"], decided: ["closed"], closed: [] }
};
function legal(type, from, to) {
  assert(machines[type]?.[from]?.includes(to), 409, "Illegal state transition.");
}
async function move(q, a, type, r, to) {
  legal(type, r.state, to);
  const table = `network_${{ report: "reports", candidate: "candidates", claim: "claims", custody: "custody", handover: "handovers", sighting: "sightings", dispute: "disputes" }[type]}`;
  const changed = await q.execute({ sql: `UPDATE ${table} SET state=? WHERE id=? AND space=? AND state=?`, args: [to, r.id, a.space, r.state] });
  assert(changed.rowsAffected, 409, "State changed. Refresh and retry.");
  await event(q, a, type, r.id, r.state, to);
  r.state = to;
}
function reportView(r) {
  const { answer_hash, photo, image_feature, ...safe } = r;
  return { ...safe, has_photo: Boolean(photo), photo_url: photo ? `/api/network/reports/${encodeURIComponent(r.id)}/photo` : null };
}
function orgFor(place) {
  return ["diu", "diu-library"].includes(place) ? "diu" : "";
}
function isStaff(a, r) {
  return ["org_staff", "org_admin"].includes(a.role) && Boolean(a.org) && a.org === orgFor(r.place_id);
}
function reviewer(a, r) {
  return orgFor(r.place_id) ? isStaff(a, r) : a.id === r.actor;
}

// src/routes/ui.ts
var uiRoutes = new Hono7();
uiRoutes.use("*", async (_c, next) => {
  await ensureNetwork();
  await next();
});
uiRoutes.route("/", uiCaseRoutes);
uiRoutes.get("/nearby", async (c) => {
  const parse = (name) => {
    const raw = c.req.query(name);
    if (raw === void 0 || !raw.trim()) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : NaN;
  };
  const lat = parse("lat"), lng = parse("lng"), requestedRadius = parse("radius");
  const originRadius = parse("originRadius") ?? parse("originRadiusMeters");
  if (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180)
    return c.json({ error: "Choose a valid nearby search point." }, 400);
  const radius = requestedRadius === null ? 500 : requestedRadius;
  if (![250, 500, 1e3].includes(radius)) return c.json({ error: "Choose a search radius of 250, 500 or 1,000 metres." }, 400);
  const uncertainty = originRadius === null ? 0 : originRadius;
  if (!Number.isInteger(uncertainty) || uncertainty < 0 || uncertainty > 500) return c.json({ error: "Invalid origin uncertainty." }, 400);
  const excludeId = c.req.query("excludeId") || "";
  const rows2 = await db.select({ ...getTableColumns2(items), ...reporterFields }).from(items).leftJoin(users, eq12(users.id, items.userId)).where(and9(eq12(items.type, "FOUND"), inArray5(items.status, ["OPEN", "CLAIMED"]), ...excludeId ? [ne2(items.id, excludeId)] : []));
  const origin = { lat, lng };
  const results = rows2.flatMap((row) => {
    const publicItem = sanitizePublicItem(row);
    const mapLocation = publicItem.mapLocation;
    if (!mapLocation) return [];
    const distance = distanceMeters(origin, mapLocation);
    if (distance > radius + uncertainty + mapLocation.radiusMeters) return [];
    return [{ ...publicItem, distanceMeters: Math.round(distance) }];
  }).sort((a, b) => a.distanceMeters - b.distanceMeters || b.createdAt - a.createdAt || a.id.localeCompare(b.id));
  return c.json({
    results: results.slice(0, 100),
    total: results.length,
    hasMore: results.length > 100,
    radius,
    origin: { lat, lng, radiusMeters: uncertainty }
  });
});
function campusPlaceFor(zone) {
  const name = zone.split("\xB7", 1)[0].trim().toLowerCase();
  if (/farmgate/.test(name)) return "metro-farmgate";
  if (/agargaon/.test(name)) return "metro-agargaon";
  if (/uttara/.test(name)) return "metro-uttara-center";
  if (/bashundhara|panthapath/.test(name)) return "bashundhara";
  if (/medical|hospital/.test(name)) return "hospital";
  if (/library/.test(name)) return "diu";
  return "diu";
}
function placeExpression(zone) {
  const name = `lower(trim(CASE WHEN instr(${zone}, '\xB7') > 0 THEN substr(${zone}, 1, instr(${zone}, '\xB7') - 1) ELSE ${zone} END))`;
  return `CASE
    WHEN ${name} LIKE '%farmgate%' THEN 'metro-farmgate'
    WHEN ${name} LIKE '%agargaon%' THEN 'metro-agargaon'
    WHEN ${name} LIKE '%uttara%' THEN 'metro-uttara-center'
    WHEN ${name} LIKE '%bashundhara%' OR ${name} LIKE '%panthapath%' THEN 'bashundhara'
    WHEN ${name} LIKE '%medical%' OR ${name} LIKE '%hospital%' THEN 'hospital'
    ELSE 'diu'
  END`;
}
function venueZone(zone, placeId, publicSubplace = "") {
  const selectedName = zone.split("\xB7").at(-1).trim().toLocaleLowerCase();
  const supported = zonesForPlace(placeId);
  const subplace = publicSubplace.trim().toLocaleLowerCase();
  const knownSubplace = supported.find((entry) => [entry.name.toLocaleLowerCase(), entry.id].includes(subplace));
  if (knownSubplace) return knownSubplace.id;
  const normalized = zone.trim().toLocaleLowerCase();
  const selected = supported.find((entry) => [entry.name.toLocaleLowerCase(), entry.id].some((name) => normalized === name || normalized.endsWith(` \xB7 ${name}`)));
  if (selected) return selected.id;
  if (placeId === "diu") return beaconZoneFor(zone) || beaconZoneFor(selectedName) || (/gate\s*(?:0?([1-4]))/i.exec(zone)?.[1] ? `gate-${/gate\s*0?([1-4])/i.exec(zone)[1]}` : null);
  if (placeId.startsWith("metro-")) {
    const match = /entrance[- ]north|entrance[- ]south|ticketing|gates|concourse|stairs[- ]lifts|platform[- ]1|platform[- ]2/i.exec(zone);
    return match?.[0].toLowerCase().replace(/ /g, "-") || null;
  }
  return null;
}
async function reportsAt(placeId) {
  const rows2 = await db.select({ ...getTableColumns2(items), ...reporterFields }).from(items).leftJoin(users, eq12(users.id, items.userId)).orderBy(desc6(items.createdAt));
  return rows2.filter((item) => item.status !== "WITHDRAWN" && (!placeId || campusPlaceFor(item.zone) === placeId));
}
uiRoutes.get("/places", async (c) => {
  const rows2 = (await client.execute(`
    SELECT place_id, SUM(lost) AS lost, SUM(found) AS found, SUM(returned) AS returned,
      SUM(sightings) AS sightings, SUM(report_count) AS report_count
    FROM (
      SELECT ${placeExpression("zone")} AS place_id,
        SUM(CASE WHEN type = 'LOST' AND status != 'RETURNED' THEN 1 ELSE 0 END) AS lost,
        SUM(CASE WHEN type = 'FOUND' AND status != 'RETURNED' THEN 1 ELSE 0 END) AS found,
        SUM(CASE WHEN status = 'RETURNED' THEN 1 ELSE 0 END) AS returned,
        0 AS sightings, COUNT(*) AS report_count
      FROM items WHERE status != 'WITHDRAWN' GROUP BY place_id
      UNION ALL
      SELECT ${placeExpression("i.zone")} AS place_id, 0, 0, 0, COUNT(*), 0
      FROM ui_case_notes n JOIN items i ON i.id = n.item_id
      WHERE n.kind = 'sighting' AND i.status != 'WITHDRAWN' GROUP BY place_id
    ) GROUP BY place_id
  `)).rows;
  const byPlace = new Map(rows2.map((row) => [String(row.place_id), row]));
  return c.json({ places: places.map((place) => {
    const row = byPlace.get(place.id);
    return {
      ...place,
      has_zones: Boolean(place.scene),
      counts: { lost: Number(row?.lost || 0), found: Number(row?.found || 0), returned: Number(row?.returned || 0), sightings: Number(row?.sightings || 0) },
      reportCount: Number(row?.report_count || 0),
      policy: "Arrange collection in a public place. Private proof and a human decision protect every return."
    };
  }).sort((a, b) => b.reportCount - a.reportCount) });
});
uiRoutes.get("/places/:id/activity", async (c) => {
  const place = places.find((p) => p.id === c.req.param("id"));
  if (!place) return c.json({ error: "This place could not be found." }, 404);
  const user2 = await getSessionUser(c);
  const reports = await reportsAt(place.id), ids = new Set(reports.map((row) => row.id));
  const sightings = (await client.execute("SELECT id,item_id AS itemId,text,created_at AS createdAt FROM ui_case_notes WHERE kind='sighting' ORDER BY created_at DESC,id")).rows.filter((row) => ids.has(String(row.itemId)));
  return c.json({ place: { ...place, has_zones: Boolean(place.scene) }, reports: reports.map((row) => ({ ...sanitizePublicItem(row), ...reporterIdentity(row, user2?.id, user2?.role), place_id: campusPlaceFor(row.zone), zone_id: venueZone(row.zone, place.id, row.publicSubplace) })), sightings });
});
uiRoutes.get("/places/:id/zones", async (c) => {
  const placeId = c.req.param("id");
  if (!places.some((p) => p.id === placeId)) return c.json({ error: "This place could not be found." }, 404);
  const zones = (await client.execute({ sql: "SELECT * FROM network_zones WHERE place_id=? ORDER BY level,id", args: [placeId] })).rows;
  return c.json({ place_id: placeId, zones: zones.map((zone) => ({ ...zone, ...zoneSpatialMetadata(String(zone.id), placeId) || {} })) });
});
uiRoutes.get("/places/:id/zone-activity", async (c) => {
  const placeId = c.req.param("id");
  if (!places.some((p) => p.id === placeId)) return c.json({ error: "This place could not be found." }, 404);
  const zones = (await client.execute({ sql: "SELECT * FROM network_zones WHERE place_id=? ORDER BY level,id", args: [placeId] })).rows;
  const reports = await reportsAt(placeId);
  const user2 = await getSessionUser(c);
  const activity = reports.map((row) => {
    const publicRow = sanitizePublicItem(row);
    return {
      ...reporterIdentity(row, user2?.id, user2?.role),
      id: row.id,
      report_id: row.id,
      source: "campus",
      type: row.type.toLowerCase(),
      state: row.status.toLowerCase(),
      title: row.title,
      description: row.description,
      category: row.category,
      place_id: placeId,
      zone_id: venueZone(row.zone, placeId, row.publicSubplace),
      source_zone: row.zone,
      public_subplace: row.publicSubplace,
      mapLocation: publicRow.mapLocation,
      created_at: row.createdAt,
      occurred_at: row.occurredAt || row.createdAt,
      photo_url: publicRow.publicImageUrl,
      has_photo: Boolean(publicRow.publicImageUrl)
    };
  });
  const sightings = (await client.execute("SELECT id,item_id,text,created_at FROM ui_case_notes WHERE kind='sighting' ORDER BY created_at DESC,id")).rows;
  for (const sighting of sightings) {
    const report = activity.find((row) => row.id === sighting.item_id);
    if (report) activity.push({ ...report, id: String(sighting.id), type: "sighting", state: "visible", description: String(sighting.text), created_at: Number(sighting.created_at), occurred_at: Number(sighting.created_at) });
  }
  const group = (zoneId) => {
    const grouped = activity.filter((item) => item.zone_id === zoneId || zoneId === null && !zones.some((zone) => zone.id === item.zone_id));
    return { items: grouped, counts: { lost: grouped.filter((i) => i.type === "lost").length, found: grouped.filter((i) => i.type === "found").length, sighting: grouped.filter((i) => i.type === "sighting").length } };
  };
  let leads = [];
  if (user2) {
    const own = new Set(reports.filter((row) => user2.role === "staff" || row.userId === user2.id).map((row) => row.id));
    const ids = new Set(reports.filter((row) => row.status !== "RETURNED").map((row) => row.id));
    const dismissed = new Set((await db.select().from(matchDismissals).where(eq12(matchDismissals.userId, user2.id))).map((row) => row.matchId));
    leads = (await db.select().from(matches).where(gte2(matches.score, PUBLISHED_MATCH_SCORE))).filter((row) => !dismissed.has(row.id) && ids.has(row.lostItemId) && ids.has(row.foundItemId) && (own.has(row.lostItemId) || own.has(row.foundItemId))).map((row) => ({
      id: row.id,
      match_id: row.id,
      source: "campus",
      lost_id: row.lostItemId,
      found_id: row.foundItemId,
      lost_title: reports.find((r) => r.id === row.lostItemId).title,
      found_title: reports.find((r) => r.id === row.foundItemId).title,
      evidence: { score: row.score }
    }));
  }
  return c.json({
    place_id: placeId,
    zones: zones.map((zone) => ({ ...zone, ...zoneSpatialMetadata(String(zone.id), placeId) || {}, ...group(String(zone.id)) })),
    unspecified: { id: null, name: "Around this place", ...group(null) },
    matches: leads,
    beacon_matches: leads,
    beacon_matches_locked: !user2,
    clock: Date.now()
  });
});

// src/network/routes.ts
init_config();
import { Hono as Hono8 } from "hono";
import { getCookie as getCookie2, setCookie as setCookie2, deleteCookie as deleteCookie2 } from "hono/cookie";
import { SignJWT as SignJWT2, jwtVerify as jwtVerify2 } from "jose";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { z as z7 } from "zod";
import { eq as eq13, gte as gte3 } from "drizzle-orm";

// src/network/matching.ts
var WEIGHTS = { text: 0.44, attributes: 0.16, location: 0.16, time: 0.14, image: 0.1 };
function evidenceFor(lost, found, options = {}) {
  const project = (r) => ({ title: r.title, description: r.description, category: r.category, zone: r.place_id, occurredAt: r.occurred_at });
  const base = computeMatch(project(lost), project(found));
  const attributes = ["color", "brand", "model", "size"].map((key3) => ({
    key: key3,
    lost: lost[key3],
    found: found[key3],
    status: !lost[key3] || !found[key3] ? "unknown" : lost[key3].toLowerCase() === found[key3].toLowerCase() ? "matched" : "mismatched"
  }));
  const known = attributes.filter((a) => a.status !== "unknown");
  const delta = found.occurred_at - lost.occurred_at;
  const imageAvailable = options.image !== false && /^[01]{64}$/.test(lost.image_feature || "") && /^[01]{64}$/.test(found.image_feature || "");
  const imageScore = imageAvailable ? 1 - [...lost.image_feature].filter((bit, i) => bit !== found.image_feature[i]).length / 64 : 0;
  const raw = {
    text: base.breakdown.text / 100,
    attributes: known.length ? known.filter((a) => a.status === "matched").length / known.length : 0,
    location: locationRelevance(lost.place_id, found.place_id),
    time: delta >= 0 ? Math.exp(-delta / (7 * 864e5)) : 0,
    image: imageScore
  };
  const signals = Object.entries(WEIGHTS).map(([key3, weight]) => ({
    key: key3,
    raw: raw[key3],
    normalized: raw[key3],
    weight,
    contribution: raw[key3] * weight * 100,
    flag: key3 === "image" && !imageAvailable ? "missing public photo or image signal disabled" : key3 === "attributes" && !known.length ? "missing data" : raw[key3] === 0 ? "mismatch or missing data" : null
  }));
  const contradiction = attributes.some((a) => ["color", "model"].includes(a.key) && a.status === "mismatched");
  const score = base.score === 0 || contradiction ? 0 : Math.round(signals.reduce((s, x) => s + x.contribution, 0));
  return {
    version: 1,
    score,
    signals,
    attributes,
    reasons: [lost.place_id === found.place_id ? "Same place" : "Different places", delta < 0 ? "Found before loss: check dates" : "Found after loss", "Public details only"],
    mode: "Deterministic lexical fallback",
    image: imageAvailable ? "Public-photo perceptual fingerprint; not semantic image model inference" : "Image signal unavailable or disabled; contributes zero",
    whyNotHigher: contradiction ? "Public attributes conflict" : imageAvailable ? "A perceptual fingerprint compares appearance, not identity; missing public attributes earn no points" : "Public image signal is missing or disabled; missing attributes earn no points",
    humanVerification: "Possible match. Humans verify ownership."
  };
}

// src/network/scenarios.ts
function scenarioSteps(scenario) {
  const place = scenario === "authority" || scenario === "competing" || scenario === "hybrid" ? "diu" : scenario === "sighting" ? "metro-agargaon" : "metro-farmgate";
  const staff = ["authority", "hybrid", "competing"].includes(scenario), reviewer2 = staff ? "staff" : "finder";
  const report = (type) => ({ type, title: "Light grey canvas backpack", description: "Light grey canvas backpack with red brand patch and front pocket. Public description for comparison.", category: "Bag", place_id: place, zone_id: scenario === "hero" ? type === "lost" ? "concourse" : "gates" : ["authority", "competing"].includes(scenario) ? type === "lost" ? "ab4-knowledge-tower" : "central-field" : null, color: "grey", brand: "", model: "", size: "medium", answer: "violet paper crane", occurred_at: DEMO_CLOCK - (type === "lost" ? 72e5 : 36e5) });
  const base = [
    { label: "Owner publishes a lost backpack", persona: "owner", screen: "reports", path: "/reports", body: report("lost"), save: "lost" }
  ];
  if (scenario === "sighting")
    return [...base, { label: "Community adds a sighting; report stays open", persona: "finder", screen: "places", path: "/sightings", body: (r) => ({ report_id: r.lost.report.id, place_id: place, text: "A similar backpack was seen near the public entrance. This is a sighting, not a found report." }), save: "sighting" }];
  base.push({ label: "Finder publishes a similar backpack", persona: "finder", screen: "reports", path: "/reports", body: report("found"), save: "found" }, { label: "Real matching persists evidence and an inbox alert", persona: "finder", screen: "matches", path: "/matches/compute", body: {} }, { label: "Owner files a claim linked to their lost report", persona: "owner", screen: "activity", path: "/claims", body: (r) => ({ found_id: r.found.report.id, lost_id: r.lost.report.id }), save: "claim" }, { label: "Simulated owner submits a private answer; server returns pass/fail", persona: "owner", screen: "activity", path: (r) => `/claims/${encodeURIComponent(r.claim.claim.id)}/verify`, body: { answer: "violet paper crane" } }, { label: "Owner coordinates a public meeting in protected messages", persona: "owner", screen: "activity", path: "/messages", body: (r) => ({ claim_id: r.claim.claim.id, text: "Let us meet at the public service desk for a human ownership check." }) });
  if (staff)
    base.push({ label: "Authorized DIU staff registers custody", persona: "staff", screen: "activity", path: "/custody", body: (r) => ({ report_id: r.found.report.id }), save: "custody" });
  if (scenario === "competing")
    base.push({ label: "A second claimant publishes their own lost report", persona: "rival", screen: "reports", path: "/reports", body: report("lost"), save: "rivalLost" }, { label: "Second claimant files a separate competing claim", persona: "rival", screen: "activity", path: "/claims", body: (r) => ({ found_id: r.found.report.id, lost_id: r.rivalLost.report.id }), save: "rivalClaim" }, { label: "Second claim enters the dispute queue", persona: "rival", screen: "activity", path: (r) => `/claims/${encodeURIComponent(r.rivalClaim.claim.id)}/dispute`, body: {}, save: "dispute" }, { label: "Staff opens an evidence review", persona: "staff", screen: "activity", path: (r) => `/disputes/${encodeURIComponent(r.dispute.id)}/state`, body: { state: "evidence_review" } }, { label: "Human decision is recorded in the audit trail", persona: "staff", screen: "activity", path: (r) => `/disputes/${encodeURIComponent(r.dispute.id)}/state`, body: { state: "decided", reason: "Private verification and claimant evidence reviewed by the simulated desk." } }, { label: "Staff closes the reviewed dispute", persona: "staff", screen: "activity", path: (r) => `/disputes/${encodeURIComponent(r.dispute.id)}/state`, body: { state: "closed" } });
  base.push({ label: "Human reviewer approves the verified claim", persona: reviewer2, screen: "activity", path: (r) => `/claims/${encodeURIComponent(r.claim.claim.id)}/review`, body: { state: "approved", reason: "Human review of private verification and the item is complete." } }, { label: "Reviewer authorizes an ordinary handover", persona: reviewer2, screen: "activity", path: "/handovers", body: (r) => ({ claim_id: r.claim.claim.id }), save: "handover" }, { label: "Authorized handover completes; both reports become returned", persona: reviewer2, screen: "activity", path: (r) => `/handovers/${encodeURIComponent(r.handover.id)}/complete`, body: { authorized: true } });
  return base;
}
async function playScenario(scenario, count3, send) {
  const photo = (await fixturePhoto("backpack", false)).publicImageUrl;
  const results = {};
  for (const s of scenarioSteps(scenario).slice(0, count3)) {
    const payload = typeof s.body === "function" ? s.body(results) : s.body || {};
    const result = await send(s.persona, typeof s.path === "function" ? s.path(results) : s.path, s.path === "/reports" ? { ...payload, photo } : payload);
    if (s.save)
      results[s.save] = result;
  }
  return results;
}

// src/network/routes.ts
var networkRoutes = new Hono8();
var key2 = new TextEncoder().encode(config.jwtSecret);
var DEMO = process.env.DEMO_MODE === "true";
var scenarios = [
  { id: "hero", name: "A \xB7 Metro peer recovery", place: "metro-farmgate" },
  { id: "authority", name: "B/C \xB7 University desk", place: "diu" },
  { id: "hybrid", name: "C \xB7 Campus hybrid", place: "diu" },
  { id: "sighting", name: "D \xB7 Community sighting", place: "metro-agargaon" },
  { id: "competing", name: "E \xB7 Competing claims", place: "diu" }
];
var personas = [
  { id: "owner", name: "Item owner", role: "owner", org: "" },
  { id: "finder", name: "Community finder", role: "finder", org: "" },
  { id: "staff", name: "DIU desk operator", role: "org_staff", org: "diu" },
  { id: "other-staff", name: "Other organization staff", role: "org_staff", org: "other" },
  { id: "rival", name: "Second claimant", role: "claimant", org: "" },
  { id: "presenter", name: "Demo presenter", role: "presenter", org: "" }
];
async function actor(c, required = true) {
  const cookie = getCookie2(c, "campusfind_network");
  if (cookie && DEMO) {
    try {
      const { payload: p } = await jwtVerify2(cookie, key2, { algorithms: ["HS256"], issuer: "campusfind-network", audience: config.appUrl, requiredClaims: ["sub", "exp", "iat"] });
      const [space] = await rows(client, "SELECT generation FROM network_spaces WHERE id=?", [String(p.space)]);
      if (space && space.generation === p.generation) {
        const [person] = await rows(client, "SELECT * FROM network_people WHERE id=? AND space=?", [String(p.sub), String(p.space)]);
        if (person)
          return { ...person, generation: Number(space.generation) };
      }
    } catch {
    }
  }
  const user2 = await getSessionUser(c);
  if (user2) {
    const [membership] = await rows(client, "SELECT role,org FROM network_people WHERE id=? AND space='live'", [user2.id]);
    return { id: user2.id, name: user2.name, role: membership?.role || "member", org: membership?.org || "", space: "live" };
  }
  assert(!required, 401, "Sign in or select a demo persona.");
  return null;
}
async function session(c, a) {
  const token = await new SignJWT2({ space: a.space, generation: a.generation }).setProtectedHeader({ alg: "HS256" }).setSubject(a.id).setIssuer("campusfind-network").setAudience(config.appUrl).setIssuedAt().setExpirationTime("2h").sign(key2);
  setCookie2(c, "campusfind_network", token, { httpOnly: true, sameSite: "Strict", path: "/api/network", maxAge: 7200 });
}
async function scope(c) {
  return (await actor(c, false))?.space || "live";
}
function text2(value, max = 1e3) {
  return z7.string().trim().min(1).max(max).parse(value);
}
var mask = (value) => value.replace(/(?:\+?\d[\d ()-]{7,}\d)|(?:[\w.+-]+@[\w.-]+\.[a-z]{2,})/gi, "[contact detail protected]");
async function body(c) {
  const b = await c.req.json().catch(() => null);
  assert(b && typeof b === "object" && !Array.isArray(b), 400, "Invalid request.");
  return b;
}
networkRoutes.use("*", async (c, next) => {
  await ensureNetwork();
  await next();
});
networkRoutes.get("/session", async (c) => c.json({ actor: await actor(c, false), clock: await clock(client, await scope(c)), demoEnabled: DEMO, scenarios: DEMO ? scenarios : [], personas: DEMO ? personas : [], matching: "Deterministic lexical fallback", image: "Public-photo perceptual fingerprint; semantic image model unavailable", labels: "Real place names; illustrative schematic; no partnership implied." }));
networkRoutes.post("/logout", (c) => {
  deleteCookie2(c, "campusfind_network", { path: "/api/network" });
  return c.json({ ok: true });
});
async function reset(q, scenario) {
  const space = `demo-${scenario}`;
  const [old] = await rows(q, "SELECT generation FROM network_spaces WHERE id=?", [space]);
  await q.execute({ sql: "DELETE FROM network_spaces WHERE id=?", args: [space] });
  await q.execute({ sql: "INSERT INTO network_spaces VALUES(?,?,?)", args: [space, Number(old?.generation || 0) + 1, DEMO_CLOCK] });
  for (const p of personas)
    await q.execute({ sql: "INSERT INTO network_people VALUES(?,?,?,?,?)", args: [`${space}:${p.id}`, space, p.name, p.role, p.org] });
  return { space, generation: Number(old?.generation || 0) + 1 };
}
networkRoutes.post("/demo/session", async (c) => {
  if (!DEMO)
    return c.notFound();
  const b = await body(c);
  assert(scenarios.some((s2) => s2.id === b.scenario) && personas.some((p2) => p2.id === b.persona), 400, "Choose a seeded scenario and persona.");
  const space = `demo-${b.scenario}`;
  if (!(await rows(client, "SELECT id FROM network_spaces WHERE id=?", [space])).length)
    await atomic((q) => reset(q, b.scenario));
  const [s] = await rows(client, "SELECT generation FROM network_spaces WHERE id=?", [space]);
  const p = await one(client, "network_people", `${space}:${b.persona}`, space);
  const a = { ...p, generation: s.generation };
  await session(c, a);
  return c.json({ actor: a });
});
networkRoutes.post("/demo/reset", async (c) => {
  if (!DEMO)
    return c.notFound();
  const a = await actor(c);
  assert(a.role === "presenter" && a.space !== "live", 403);
  assert(!playing.has(a.space), 409, "A scenario command is in progress.");
  const b = await body(c);
  assert(b.all === true || b.scenario === a.space.replace("demo-", ""), 400, "Reset the active scenario or reset all.");
  const result = await atomic(async (q) => {
    let r;
    for (const s of b.all ? scenarios : scenarios.filter((s2) => s2.id === b.scenario)) {
      const next = await reset(q, s.id);
      if (next.space === a.space)
        r = next;
    }
    return r;
  });
  await session(c, { ...a, ...result });
  return c.json({ ok: true, ...result });
});
networkRoutes.post("/demo/clock", async (c) => {
  if (!DEMO)
    return c.notFound();
  const a = await actor(c);
  assert(a.role === "presenter" && a.space !== "live", 403);
  const b = await body(c);
  const seconds = z7.number().int().min(1).max(86400).parse(b.seconds);
  await client.execute({ sql: "UPDATE network_spaces SET clock=clock+? WHERE id=?", args: [seconds * 1e3, a.space] });
  return c.json({ ok: true });
});
networkRoutes.get("/places", async (c) => {
  const space = await scope(c), query = (c.req.query("q") || "").toLowerCase(), category = c.req.query("category"), itemCategory = c.req.query("itemCategory");
  const reports = await rows(client, "SELECT type,category,place_id,state FROM network_reports WHERE space=?", [space]);
  const sightings = await rows(client, "SELECT place_id FROM network_sightings WHERE space=? AND state='visible'", [space]);
  const zoned = new Set((await rows(client, "SELECT DISTINCT place_id FROM network_zones")).map((z8) => z8.place_id));
  return c.json({ places: places.filter((p) => (!query || `${p.name} ${p.area}`.toLowerCase().includes(query)) && (!category || p.category === category)).map((p) => ({
    ...p,
    has_zones: zoned.has(p.id),
    policy: "Coordinate collection in a public place. Humans verify ownership. Layout is illustrative.",
    counts: { lost: reports.filter((r) => r.place_id === p.id && r.type === "lost" && (!itemCategory || r.category === itemCategory)).length, found: reports.filter((r) => r.place_id === p.id && r.type === "found" && (!itemCategory || r.category === itemCategory)).length, sightings: sightings.filter((r) => r.place_id === p.id).length }
  })) });
});
networkRoutes.get("/places/:id/zones", async (c) => {
  const place = c.req.param("id");
  assert(places.some((p) => p.id === place), 404, "Place not found.");
  const zones = await rows(client, "SELECT * FROM network_zones WHERE place_id=? ORDER BY level,id", [place]);
  return c.json({ place_id: place, zones: zones.map((zone) => ({ ...zone, ...zoneSpatialMetadata(zone.id, place) || {} })) });
});
networkRoutes.get("/places/:id/zone-activity", async (c) => {
  const place = c.req.param("id"), space = await scope(c);
  assert(places.some((p) => p.id === place), 404, "Place not found.");
  const type = c.req.query("type"), sinceText = c.req.query("since");
  assert(!type || ["lost", "found", "sighting"].includes(type), 400, "Choose lost, found or sighting.");
  const since = sinceText === void 0 ? 0 : Number(sinceText);
  assert(Number.isSafeInteger(since) && since >= 0, 400, "Use an epoch-millisecond start time.");
  const zones = await rows(client, "SELECT * FROM network_zones WHERE place_id=? ORDER BY level,id", [place]);
  const reports = (await rows(client, "SELECT * FROM network_reports WHERE space=? AND place_id=? AND state IN ('open','returned','closed') AND created_at>=? ORDER BY created_at DESC,id", [space, place, since])).map((r) => ({ ...reportView(r), report_id: r.id, demo: space !== "live" }));
  const sightings = await rows(client, "SELECT s.*,r.title,r.category,r.photo FROM network_sightings s JOIN network_reports r ON r.id=s.report_id AND r.space=s.space WHERE s.space=? AND s.place_id=? AND s.state='visible' AND s.created_at>=? ORDER BY s.created_at DESC,s.id", [space, place, since]);
  const beaconReports = place === "diu" ? (await db.select({
    id: items.id,
    type: items.type,
    title: items.title,
    description: items.description,
    category: items.category,
    zone: items.zone,
    status: items.status,
    occurredAt: items.occurredAt,
    createdAt: items.createdAt,
    publicImageUrl: items.publicImageUrl,
    updatedAt: items.updatedAt
  }).from(items)).filter((item) => item.createdAt >= since).map((item) => {
    const photo = item.publicImageUrl?.startsWith("data:image/jpeg;base64,") ? `/api/items/${encodeURIComponent(item.id)}/thumbnail?v=${item.updatedAt}` : item.publicImageUrl && !item.publicImageUrl.startsWith("data:") ? item.publicImageUrl : null;
    return {
      id: item.id,
      report_id: item.id,
      source: "beacon",
      type: item.type.toLowerCase(),
      state: item.status.toLowerCase(),
      title: item.title,
      description: item.description,
      category: item.category,
      place_id: "diu",
      zone_id: beaconZoneFor(item.zone),
      source_zone: item.zone || null,
      created_at: item.createdAt,
      occurred_at: item.occurredAt || item.createdAt,
      demo: DEMO,
      has_photo: Boolean(photo),
      photo_url: photo
    };
  }) : [];
  const items2 = [...reports, ...sightings.map((s) => ({ id: s.id, space: s.space, report_id: s.report_id, type: "sighting", state: s.state, title: s.title, description: s.text, category: s.category, place_id: s.place_id, zone_id: s.zone_id, created_at: s.created_at, occurred_at: s.created_at, demo: space !== "live", has_photo: Boolean(s.photo), photo_url: s.photo ? `/api/network/reports/${encodeURIComponent(s.report_id)}/photo` : null })), ...beaconReports].filter((item) => !type || item.type === type);
  const reportMap = new Map(beaconReports.filter((item) => item.zone_id && item.state !== "returned").map((item) => [item.id, item]));
  let beacon_matches = [];
  const user2 = place === "diu" ? await getSessionUser(c) : null;
  if (user2) {
    const dismissedRows = await db.select({ matchId: matchDismissals.matchId }).from(matchDismissals).where(eq13(matchDismissals.userId, user2.id));
    const dismissed = new Set(dismissedRows.map((row) => row.matchId));
    const stored = await db.select({
      id: matches.id,
      lostId: matches.lostItemId,
      foundId: matches.foundItemId,
      score: matches.score
    }).from(matches).where(gte3(matches.score, PUBLISHED_MATCH_SCORE));
    beacon_matches = stored.filter((match) => !dismissed.has(match.id) && reportMap.has(match.lostId) && reportMap.has(match.foundId)).map((match) => ({
      id: `beacon:${match.id}`,
      match_id: match.id,
      source: "beacon",
      lost_id: match.lostId,
      found_id: match.foundId,
      lost_title: reportMap.get(match.lostId).title,
      found_title: reportMap.get(match.foundId).title,
      evidence: { score: match.score }
    }));
  }
  const group = (zone_id) => {
    const grouped = items2.filter((item) => item.zone_id === zone_id);
    return { counts: { lost: grouped.filter((i) => i.type === "lost").length, found: grouped.filter((i) => i.type === "found").length, sighting: grouped.filter((i) => i.type === "sighting").length }, items: grouped };
  };
  return c.json({ place_id: place, zones: zones.map((zone) => ({ ...zone, ...group(zone.id) })), unspecified: { id: null, name: "Unspecified area", ...group(null) }, beacon_matches, beacon_matches_locked: place === "diu" && !user2, clock: await clock(client, space) });
});
networkRoutes.post("/places/:id/follow", async (c) => {
  const a = await actor(c);
  assert(places.some((p) => p.id === c.req.param("id")), 404);
  await client.execute({ sql: "INSERT OR IGNORE INTO network_follows VALUES(?,?,?)", args: [a.space, a.id, c.req.param("id")] });
  return c.json({ ok: true });
});
networkRoutes.get("/reports", async (c) => {
  const a = await actor(c, false), space = a?.space || "live", q = (c.req.query("q") || "").toLowerCase();
  const reports = await rows(client, `SELECT r.*,EXISTS(SELECT 1 FROM network_candidates m WHERE (m.lost_id=r.id OR m.found_id=r.id) AND m.state NOT IN ('dismissed','rejected')) has_candidates,EXISTS(SELECT 1 FROM network_claims cl WHERE (cl.lost_id=r.id OR cl.found_id=r.id) AND cl.state IN ('submitted','verification_pending','verification_failed','verification_passed','under_review','disputed')) has_active_claims FROM network_reports r WHERE r.space=? ORDER BY r.created_at DESC,r.id`, [space]);
  return c.json({ reports: reports.filter((r) => (!c.req.query("place") || r.place_id === c.req.query("place")) && (!q || `${r.title} ${r.description} ${r.category}`.toLowerCase().includes(q))).map(reportView) });
});
networkRoutes.post("/reports", async (c) => {
  const a = await actor(c);
  assert(a.role !== "presenter", 403, "Choose the owner or finder persona.");
  const b = await body(c);
  const parsed = z7.object({ type: z7.enum(["lost", "found"]), title: z7.string().trim().min(3).max(100), description: z7.string().trim().min(5).max(1200), category: z7.enum(["Bag", "Electronics", "Wallet", "Keys", "ID Card", "Other", "Cards"]), place_id: z7.string(), color: z7.string().max(30).default(""), brand: z7.string().max(40).default(""), model: z7.string().max(40).default(""), size: z7.string().max(30).default(""), answer: z7.string().trim().min(3).max(200), occurred_at: z7.number().int().positive(), photo: z7.string().max(8e6).optional() }).parse(b);
  assert(places.some((p) => p.id === parsed.place_id), 400, "Choose a listed place.");
  const zone = await validateZone(client, parsed.place_id, b.zone_id);
  let photo = null;
  let imageFeature = "";
  if (parsed.photo) {
    assert(/^data:image\/(jpeg|png|webp);base64,/.test(parsed.photo), 400, "Use a JPEG, PNG or WebP photo.");
    const bytes = Buffer.from(parsed.photo.split(",")[1], "base64");
    assert(bytes.length <= config.maxPhotoBytes, 400, "Photo is too large.");
    photo = (await processUploadedImage(bytes, ["ID Card", "Wallet", "Cards"].includes(parsed.category), "db")).publicImageUrl;
  }
  if (photo) {
    const sharp = (await import("sharp")).default;
    const pixels = await sharp(Buffer.from(photo.split(",")[1], "base64")).greyscale().resize(9, 8, { fit: "fill" }).raw().toBuffer();
    imageFeature = Array.from({ length: 64 }, (_, i) => pixels[Math.floor(i / 8) * 9 + i % 8] > pixels[Math.floor(i / 8) * 9 + i % 8 + 1] ? "1" : "0").join("");
  }
  return c.json(await atomic(async (q) => {
    const id = await nextId(q, "network_reports", a.space), now = await clock(q, a.space);
    assert(parsed.occurred_at <= now + 6e4, 400, "Occurrence time cannot be in the future.");
    await q.execute({ sql: "INSERT INTO network_reports(id,space,actor,type,title,description,category,place_id,color,brand,model,size,answer_hash,photo,image_feature,occurred_at,created_at,zone_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", args: [id, a.space, a.id, parsed.type, mask(parsed.title), mask(parsed.description), parsed.category, parsed.place_id, mask(parsed.color), mask(parsed.brand), mask(parsed.model), mask(parsed.size), digest(`${id}:${parsed.answer}`), photo, imageFeature, parsed.occurred_at, now, zone] });
    await event(q, a, "report", id, null, "open");
    return { report: reportView(await one(q, "network_reports", id, a.space)) };
  }), 201);
});
networkRoutes.get("/reports/:id/photo", async (c) => {
  const r = await one(client, "network_reports", c.req.param("id"), await scope(c));
  assert(r.photo, 404);
  return c.body(Buffer.from(r.photo.split(",")[1], "base64"), 200, { "Content-Type": "image/jpeg" });
});
networkRoutes.post("/reports/:id/state", async (c) => {
  const a = await actor(c), b = await body(c);
  return c.json(await atomic(async (q) => {
    const r = await one(q, "network_reports", c.req.param("id"), a.space);
    assert(r.actor === a.id || isStaff(a, r), 403);
    assert(["closed", "withdrawn", "flagged", "open"].includes(b.state), 400, "Returns require a completed handover.");
    await move(q, a, "report", r, b.state);
    return { ok: true };
  }));
});
networkRoutes.post("/matches/compute", async (c) => {
  const a = await actor(c);
  assert(a.role !== "presenter", 403);
  return c.json(await atomic(async (q) => {
    const reports = await rows(q, "SELECT * FROM network_reports WHERE space=? AND state='open'", [a.space]);
    for (const l of reports.filter((r) => r.type === "lost"))
      for (const f of reports.filter((r) => r.type === "found")) {
        if (l.actor === f.actor || locationRelevance(l.place_id, f.place_id) === 0 || l.category !== f.category || Math.abs(f.occurred_at - l.occurred_at) > 30 * 864e5)
          continue;
        const evidence = evidenceFor(l, f);
        if (evidence.score < 40)
          continue;
        const id = await nextId(q, "network_candidates", a.space);
        const result = await q.execute({ sql: "INSERT OR IGNORE INTO network_candidates VALUES(?,?,?,?,?,?)", args: [id, a.space, l.id, f.id, "suggested", JSON.stringify(evidence)] });
        if (result.rowsAffected) {
          await event(q, a, "candidate", id, null, "suggested");
          await notice(q, a, l.actor, "match", id);
        }
      }
    return { ok: true };
  }));
});
networkRoutes.get("/matches", async (c) => c.json({ matches: (await rows(client, "SELECT * FROM network_candidates WHERE space=? ORDER BY id", [await scope(c)])).map((r) => ({ ...r, evidence: JSON.parse(r.evidence) })).sort((a, b) => b.evidence.score - a.evidence.score || a.id.localeCompare(b.id)) }));
networkRoutes.post("/matches/:id/state", async (c) => {
  const a = await actor(c), b = await body(c);
  return c.json(await atomic(async (q) => {
    const m = await one(q, "network_candidates", c.req.param("id"), a.space), l = await one(q, "network_reports", m.lost_id, a.space);
    assert(l.actor === a.id, 403);
    assert(["viewed", "dismissed", "suggested"].includes(b.state), 400);
    await move(q, a, "candidate", m, b.state);
    return { ok: true };
  }));
});
networkRoutes.post("/sightings", async (c) => {
  const a = await actor(c), b = await body(c);
  return c.json(await atomic(async (q) => {
    const r = await one(q, "network_reports", text2(b.report_id), a.space);
    assert(r.type === "lost" && r.state === "open", 409);
    assert(places.some((p) => p.id === b.place_id), 400);
    const zone = await validateZone(q, b.place_id, b.zone_id);
    const id = await nextId(q, "network_sightings", a.space);
    await q.execute({ sql: "INSERT INTO network_sightings(id,space,report_id,actor,place_id,text,state,zone_id,created_at) VALUES(?,?,?,?,?,?,?,?,?)", args: [id, a.space, r.id, a.id, b.place_id, mask(text2(b.text)), "submitted", zone, await clock(q, a.space)] });
    await event(q, a, "sighting", id, null, "submitted");
    const s = await one(q, "network_sightings", id, a.space);
    await move(q, a, "sighting", s, "visible");
    await notice(q, a, r.actor, "sighting", id);
    for (const f of await rows(q, "SELECT actor FROM network_follows WHERE space=? AND place_id=?", [a.space, b.place_id]))
      await notice(q, a, f.actor, "sighting", id);
    return { id };
  }), 201);
});
networkRoutes.get("/sightings", async (c) => c.json({ sightings: await rows(client, "SELECT * FROM network_sightings WHERE space=? AND state='visible'", [await scope(c)]) }));
networkRoutes.post("/sightings/:id/state", async (c) => {
  const a = await actor(c), b = await body(c);
  return c.json(await atomic(async (q) => {
    const s = await one(q, "network_sightings", c.req.param("id"), a.space), r = await one(q, "network_reports", s.report_id, a.space);
    assert(b.state === "flagged" || s.actor === a.id || isStaff(a, r), 403);
    await move(q, a, "sighting", s, text2(b.state));
    return { ok: true };
  }));
});
networkRoutes.post("/claims", async (c) => {
  const a = await actor(c), b = await body(c);
  return c.json(await atomic(async (q) => {
    const f = await one(q, "network_reports", text2(b.found_id), a.space), l = await one(q, "network_reports", text2(b.lost_id), a.space);
    assert(f.type === "found" && l.type === "lost" && l.actor === a.id && f.actor !== a.id, 403);
    assert(f.state === "open" && l.state === "open", 409);
    const id = await nextId(q, "network_claims", a.space);
    await q.execute({ sql: "INSERT INTO network_claims(id,space,found_id,lost_id,actor,created_at) VALUES(?,?,?,?,?,?)", args: [id, a.space, f.id, l.id, a.id, await clock(q, a.space)] });
    await event(q, a, "claim", id, null, "submitted");
    const cl = await one(q, "network_claims", id, a.space);
    await move(q, a, "claim", cl, "verification_pending");
    for (const m of await rows(q, "SELECT * FROM network_candidates WHERE space=? AND lost_id=? AND found_id=? AND state IN ('suggested','viewed')", [a.space, l.id, f.id]))
      await move(q, a, "candidate", m, "claim_linked");
    await notice(q, a, f.actor, "claim", id);
    return { claim: cl };
  }), 201);
});
networkRoutes.post("/claims/:id/verify", async (c) => {
  const a = await actor(c), b = await body(c), id = c.req.param("id");
  const cl = await one(client, "network_claims", id, a.space);
  assert(cl.actor === a.id, 403);
  const answer = text2(b.answer, 200), peer = c.env?.incoming?.socket?.remoteAddress || "shared-peer";
  let limited = false;
  for (const [s, v, max] of [["account", a.id, 20], ["claim", id, 6], ["peer", peer, 200]]) {
    if (await takeAuthSlot(`network-verify:${s}`, `${a.space}:${a.generation || 0}:${v}`, max))
      limited = true;
  }
  if (limited) {
    await atomic((q) => event(q, a, "verification", id, null, "rate_limited"));
    return c.json({ error: "Verification unavailable. Try later or request manual review." }, 429);
  }
  const result = await atomic(async (q) => {
    const r = await one(q, "network_claims", id, a.space), now = await clock(q, a.space);
    if (r.attempts >= 3 || r.next_attempt > now || !["verification_pending", "verification_failed"].includes(r.state)) {
      await event(q, a, "verification", id, null, "unavailable");
      return { passed: false, remaining: Math.max(0, 3 - r.attempts) };
    }
    if (r.state === "verification_failed")
      await move(q, a, "claim", r, "verification_pending");
    const f = await one(q, "network_reports", r.found_id, a.space);
    const passed = timingSafeEqual(Buffer.from(f.answer_hash, "hex"), Buffer.from(digest(`${f.id}:${answer}`), "hex"));
    const attempts = r.attempts + 1;
    await q.execute({ sql: "UPDATE network_claims SET attempts=?,next_attempt=? WHERE id=? AND space=?", args: [attempts, passed ? 0 : now + attempts * 3e4, id, a.space] });
    await event(q, a, "verification", id, null, passed ? "passed" : "failed");
    await move(q, a, "claim", r, passed ? "verification_passed" : "verification_failed");
    if (!passed && attempts >= 3)
      await move(q, a, "claim", r, "under_review");
    return { passed, remaining: 3 - attempts };
  });
  return c.json(result);
});
networkRoutes.post("/claims/:id/review", async (c) => {
  const a = await actor(c), b = await body(c), decision = z7.enum(["approved", "rejected", "under_review"]).parse(b.state), reason = mask(text2(b.reason, 400));
  return c.json(await atomic(async (q) => {
    const cl = await one(q, "network_claims", c.req.param("id"), a.space), f = await one(q, "network_reports", cl.found_id, a.space), l = await one(q, "network_reports", cl.lost_id, a.space);
    assert(reviewer(a, f) && cl.actor !== a.id, 403);
    assert(f.state === "open" && l.state === "open", 409, "The reports are no longer open.");
    if (decision === "approved")
      assert(["verification_passed", "under_review"].includes(cl.state), 409, "Verify or complete manual review first.");
    await move(q, a, "claim", cl, decision);
    await q.execute({ sql: "UPDATE network_claims SET decision=? WHERE id=? AND space=?", args: [reason, cl.id, a.space] });
    await notice(q, a, cl.actor, `claim_${decision}`, cl.id);
    return { ok: true };
  }));
});
networkRoutes.post("/claims/:id/withdraw", async (c) => {
  const a = await actor(c);
  return c.json(await atomic(async (q) => {
    const cl = await one(q, "network_claims", c.req.param("id"), a.space);
    assert(cl.actor === a.id, 403);
    await move(q, a, "claim", cl, "withdrawn");
    return { ok: true };
  }));
});
networkRoutes.post("/claims/:id/dispute", async (c) => {
  const a = await actor(c);
  return c.json(await atomic(async (q) => {
    const cl = await one(q, "network_claims", c.req.param("id"), a.space), f = await one(q, "network_reports", cl.found_id, a.space);
    assert(a.id === cl.actor || reviewer(a, f), 403);
    assert(f.state === "open", 409);
    const hs = await rows(q, "SELECT * FROM network_handovers WHERE claim_id=? AND space=?", [cl.id, a.space]);
    for (const h of hs)
      if (["approved", "token_issued"].includes(h.state))
        await move(q, a, "handover", h, "cancelled");
    await move(q, a, "claim", cl, "disputed");
    const id = await nextId(q, "network_disputes", a.space);
    await q.execute({ sql: "INSERT INTO network_disputes VALUES(?,?,?,?,?)", args: [id, a.space, cl.id, "open", ""] });
    await event(q, a, "dispute", id, null, "open");
    return { id };
  }), 201);
});
networkRoutes.post("/disputes/:id/state", async (c) => {
  const a = await actor(c), b = await body(c);
  return c.json(await atomic(async (q) => {
    const d = await one(q, "network_disputes", c.req.param("id"), a.space), cl = await one(q, "network_claims", d.claim_id, a.space), f = await one(q, "network_reports", cl.found_id, a.space);
    assert(reviewer(a, f) && cl.actor !== a.id, 403);
    await move(q, a, "dispute", d, text2(b.state));
    if (b.state === "decided") {
      await q.execute({ sql: "UPDATE network_disputes SET decision=? WHERE id=?", args: [mask(text2(b.reason, 400)), d.id] });
      await move(q, a, "claim", cl, "under_review");
    }
    return { ok: true };
  }));
});
networkRoutes.post("/custody", async (c) => {
  const a = await actor(c), b = await body(c);
  return c.json(await atomic(async (q) => {
    const r = await one(q, "network_reports", text2(b.report_id), a.space);
    assert(isStaff(a, r) && r.type === "found" && r.state === "open", 403);
    const id = await nextId(q, "network_custody", a.space);
    await q.execute({ sql: "INSERT INTO network_custody VALUES(?,?,?,?,?)", args: [id, a.space, r.id, "received", a.org] });
    await event(q, a, "custody", id, null, "received");
    await notice(q, a, r.actor, "organization", id);
    return { id };
  }), 201);
});
networkRoutes.post("/custody/:id/state", async (c) => {
  const a = await actor(c), b = await body(c);
  return c.json(await atomic(async (q) => {
    const cr = await one(q, "network_custody", c.req.param("id"), a.space), r = await one(q, "network_reports", cr.report_id, a.space);
    assert(isStaff(a, r), 403);
    assert(["stored", "disposed"].includes(b.state), 400, "Release requires handover.");
    await move(q, a, "custody", cr, b.state);
    return { ok: true };
  }));
});
networkRoutes.post("/handovers", async (c) => {
  const a = await actor(c), b = await body(c);
  return c.json(await atomic(async (q) => {
    const cl = await one(q, "network_claims", text2(b.claim_id), a.space), f = await one(q, "network_reports", cl.found_id, a.space);
    assert(reviewer(a, f), 403);
    assert(cl.state === "approved" && f.state === "open", 409, "An approved, undisputed claim is required.");
    const id = await nextId(q, "network_handovers", a.space);
    await q.execute({ sql: "INSERT INTO network_handovers VALUES(?,?,?,?,?,?,?)", args: [id, a.space, cl.id, f.id, "approved", null, null] });
    await event(q, a, "handover", id, null, "approved");
    await notice(q, a, cl.actor, "handover", id);
    return { id };
  }), 201);
});
networkRoutes.post("/handovers/:id/token", async (c) => {
  const a = await actor(c);
  return c.json(await atomic(async (q) => {
    const h = await one(q, "network_handovers", c.req.param("id"), a.space), cl = await one(q, "network_claims", h.claim_id, a.space);
    assert(cl.actor === a.id, 403);
    assert(cl.state === "approved", 409);
    const token = randomBytes(24).toString("hex");
    await move(q, a, "handover", h, "token_issued");
    const expires = await clock(q, a.space) + 3e5;
    await q.execute({ sql: "UPDATE network_handovers SET token_hash=?,expires_at=? WHERE id=?", args: [digest(token), expires, h.id] });
    return { token, expires_at: expires };
  }));
});
networkRoutes.post("/handovers/:id/complete", async (c) => {
  const a = await actor(c), b = await body(c);
  const result = await atomic(async (q) => {
    const h = await one(q, "network_handovers", c.req.param("id"), a.space), cl = await one(q, "network_claims", h.claim_id, a.space), f = await one(q, "network_reports", cl.found_id, a.space), l = await one(q, "network_reports", cl.lost_id, a.space);
    assert(reviewer(a, f), 403);
    assert(cl.state === "approved" && f.state === "open" && l.state === "open", 409);
    const disputes = await rows(q, "SELECT 1 FROM network_disputes WHERE claim_id=? AND state NOT IN ('decided','closed')", [cl.id]);
    assert(!disputes.length, 409, "Resolve disputes first.");
    if (h.state === "token_issued") {
      if (h.expires_at <= await clock(q, a.space)) {
        await move(q, a, "handover", h, "expired");
        return { expired: true };
      }
      const supplied = typeof b.token === "string" ? b.token : "";
      assert(timingSafeEqual(Buffer.from(h.token_hash, "hex"), Buffer.from(digest(supplied), "hex")), 403, "Invalid handover token.");
    } else
      assert(h.state === "approved" && b.authorized === true, 409, "Confirm authorized handover.");
    if (orgFor(f.place_id)) {
      const [cr] = await rows(q, "SELECT * FROM network_custody WHERE report_id=? AND space=?", [f.id, a.space]);
      assert(cr && ["received", "stored"].includes(cr.state), 409, "Register custody before release.");
      await move(q, a, "custody", cr, "released");
    }
    await move(q, a, "handover", h, "completed");
    await move(q, a, "report", f, "returned");
    await move(q, a, "report", l, "returned");
    for (const other of await rows(q, "SELECT * FROM network_claims WHERE space=? AND id<>? AND (found_id=? OR lost_id=?) AND state NOT IN ('rejected','withdrawn')", [a.space, cl.id, f.id, l.id])) {
      await move(q, a, "claim", other, "rejected");
      await q.execute({ sql: "UPDATE network_claims SET decision=? WHERE id=?", args: ["Another claim completed an authorized handover.", other.id] });
      await notice(q, a, other.actor, "claim_rejected", other.id);
    }
    for (const m of await rows(q, "SELECT * FROM network_candidates WHERE space=? AND lost_id=? AND found_id=? AND state='claim_linked'", [a.space, l.id, f.id]))
      await move(q, a, "candidate", m, "confirmed_by_humans");
    await notice(q, a, cl.actor, "handover_completed", h.id);
    return { ok: true };
  });
  return result.expired ? c.json({ error: "Handover token expired." }, 409) : c.json(result);
});
networkRoutes.post("/messages", async (c) => {
  const a = await actor(c), b = await body(c);
  return c.json(await atomic(async (q) => {
    const cl = await one(q, "network_claims", text2(b.claim_id), a.space), f = await one(q, "network_reports", cl.found_id, a.space);
    assert(cl.actor === a.id || reviewer(a, f), 403);
    const id = await nextId(q, "network_messages", a.space);
    await q.execute({ sql: "INSERT INTO network_messages VALUES(?,?,?,?,?,?)", args: [id, a.space, cl.id, a.id, mask(text2(b.text)), await clock(q, a.space)] });
    await event(q, a, "message", id, null, "sent");
    await notice(q, a, a.id === cl.actor ? f.actor : cl.actor, "message", id);
    return { id };
  }), 201);
});
networkRoutes.get("/activity", async (c) => {
  const a = await actor(c), reports = await rows(client, "SELECT * FROM network_reports WHERE space=?", [a.space]);
  const visible = (r) => r.actor === a.id || isStaff(a, r), ids = new Set(reports.filter(visible).map((r) => r.id));
  const claims2 = (await rows(client, "SELECT * FROM network_claims WHERE space=?", [a.space])).filter((cl) => cl.actor === a.id || ids.has(cl.found_id));
  const claimIds = new Set(claims2.map((cl) => cl.id));
  return c.json({ reports: reports.filter(visible).map(reportView), claims: claims2, handovers: (await rows(client, "SELECT id,space,claim_id,found_id,state,expires_at FROM network_handovers WHERE space=?", [a.space])).filter((h) => claimIds.has(h.claim_id)), custody: (await rows(client, "SELECT * FROM network_custody WHERE space=?", [a.space])).filter((r) => ids.has(r.report_id)), disputes: (await rows(client, "SELECT * FROM network_disputes WHERE space=?", [a.space])).filter((d) => claimIds.has(d.claim_id)), messages: (await rows(client, "SELECT * FROM network_messages WHERE space=? ORDER BY created_at,id", [a.space])).filter((m) => claimIds.has(m.claim_id)) });
});
networkRoutes.get("/notifications", async (c) => {
  const a = await actor(c);
  return c.json({ notifications: await rows(client, "SELECT * FROM network_notifications WHERE space=? AND actor=? ORDER BY created_at DESC,id", [a.space, a.id]), preferences: await rows(client, "SELECT type,enabled FROM network_preferences WHERE space=? AND actor=?", [a.space, a.id]), emailStatus: a.space === "live" ? "Email delivery is not configured" : "Simulation: email preview" });
});
networkRoutes.post("/notifications/:id/read", async (c) => {
  const a = await actor(c);
  await client.execute({ sql: "UPDATE network_notifications SET read=1 WHERE id=? AND space=? AND actor=?", args: [c.req.param("id"), a.space, a.id] });
  return c.json({ ok: true });
});
networkRoutes.post("/preferences", async (c) => {
  const a = await actor(c), b = await body(c);
  assert(["match", "sighting", "message", "claim", "handover", "organization"].includes(b.type) && typeof b.enabled === "boolean", 400);
  await client.execute({ sql: "INSERT INTO network_preferences VALUES(?,?,?,?) ON CONFLICT(space,actor,type) DO UPDATE SET enabled=excluded.enabled", args: [a.space, a.id, b.type, b.enabled ? 1 : 0] });
  return c.json({ ok: true });
});
networkRoutes.get("/events", async (c) => {
  const a = await actor(c);
  assert(a.role === "presenter" && a.space !== "live", 403);
  return c.json({ events: await rows(client, "SELECT * FROM network_events WHERE space=? ORDER BY created_at,seq", [a.space]) });
});
networkRoutes.get("/architecture", (c) => c.json({ components: [
  { id: "ui", name: "Frontend", status: "Implemented", files: ["public/network.html", "public/network.js", "public/network.css"], tech: "Vanilla JavaScript + HTML + CSS", flow: "Browser \u2192 local Hono API; no external assets" },
  { id: "api", name: "Recovery API", status: "Implemented", files: ["src/network/routes.ts", "src/network/store.ts"], tech: "Hono 4 / TypeScript / Zod", flow: "Authenticated API \u2192 scoped transaction \u2192 persisted events and inbox" },
  { id: "ai", name: "Match intelligence", status: "Implemented", files: ["src/network/matching.ts", "src/ai/matcher.ts", "src/ai/banglish.ts"], tech: "Deterministic bilingual lexical matcher; public structured attributes", flow: "Public reports \u2192 candidate retrieval \u2192 stored weighted evidence; semantic image model unavailable; public-photo fingerprint implemented" },
  { id: "db", name: "Database", status: "Implemented", files: ["src/network/store.ts", "src/db/index.ts"], tech: "libSQL client 0.18 / SQLite locally", flow: "Separate entity tables, unique winning-claim indexes, append-only events" },
  { id: "demo", name: "Scenario fixtures", status: "Simulated", files: ["src/network/routes.ts", "public/scenarios.js"], tech: "Fixed clock and scenario namespaces", flow: "Presenter UI \u2192 ordinary API commands; simulations use real persistence" }
] }));
var playing = /* @__PURE__ */ new Set();
networkRoutes.get("/demo/script", async (c) => {
  if (!DEMO)
    return c.notFound();
  const a = await actor(c);
  assert(a.space !== "live", 403);
  const scenario = a.space.replace("demo-", "");
  const [run] = await rows(client, "SELECT cursor FROM network_runs WHERE space=?", [a.space]);
  return c.json({ cursor: Number(run?.cursor || 0), steps: scenarioSteps(scenario).map(({ label, persona, screen }) => ({ label, persona, screen })) });
});
networkRoutes.post("/demo/play", async (c) => {
  if (!DEMO)
    return c.notFound();
  const a = await actor(c);
  assert(a.role === "presenter" && a.space !== "live", 403);
  assert(!playing.has(a.space), 409, "Scenario is already playing.");
  const b = await body(c), scenario = a.space.replace("demo-", "");
  const count3 = z7.number().int().min(0).max(scenarioSteps(scenario).length).parse(b.count);
  playing.add(a.space);
  try {
    const resetResult = await atomic((q) => reset(q, scenario));
    await playScenario(scenario, count3, async (persona, path6, body2) => {
      const token = await new SignJWT2({ space: a.space, generation: resetResult.generation }).setProtectedHeader({ alg: "HS256" }).setSubject(`${a.space}:${persona}`).setIssuer("campusfind-network").setAudience(config.appUrl).setIssuedAt().setExpirationTime("2h").sign(key2);
      const response = await networkRoutes.request(path6, { method: "POST", headers: { "Content-Type": "application/json", Cookie: `campusfind_network=${token}` }, body: JSON.stringify(body2) });
      assert(response.ok, 409, `Scenario command failed (${response.status}): ${path6.split("/")[1]}.`);
      return response.json();
    });
    await client.execute({ sql: "INSERT INTO network_runs VALUES(?,?) ON CONFLICT(space) DO UPDATE SET cursor=excluded.cursor", args: [a.space, count3] });
    await session(c, { ...a, ...resetResult });
    return c.json({ ok: true, cursor: count3 });
  } finally {
    playing.delete(a.space);
  }
});

// src/app.ts
import { ZodError } from "zod";
var app = new Hono9();
app.onError((error, c) => {
  if (error instanceof ZodError) return c.json({ error: "Check the form fields and try again." }, 400);
  if (error instanceof HTTPException8) return c.json({ error: error.message }, error.status);
  const cause = error.cause;
  const code = cause?.code || error.code;
  const extendedCode = cause?.extendedCode || error.extendedCode;
  if (code === "SQLITE_BUSY" || code === "TRANSACTION_ACTIVE" || extendedCode === "SQLITE_CONSTRAINT_UNIQUE") {
    return c.json({ error: "Another update conflicts with this request. Refresh and try again." }, 409);
  }
  console.error("API request failed:", error.name, code || "INTERNAL_ERROR");
  return c.json({ error: "The request could not be completed. Please try again." }, 500);
});
app.use("*", async (c, next) => {
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "no-referrer");
  c.header("X-Frame-Options", "DENY");
  c.header("Content-Security-Policy", "default-src 'self'; script-src 'self'; script-src-attr 'none'; style-src 'self'; style-src-attr 'none'; img-src 'self' data: blob: https://tile.openstreetmap.org; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  if (IS_PRODUCTION) c.header("Strict-Transport-Security", "max-age=31536000");
  await next();
});
app.use("/api/*", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  if (IS_PRODUCTION && !["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    const origin = c.req.header("Origin");
    if (origin !== void 0 && origin !== config.appUrl || c.req.header("Sec-Fetch-Site") === "cross-site") {
      return c.json({ error: "This request must come from the application." }, 403);
    }
  }
  await next();
});
var formLimit = bodyLimit({ maxSize: config.maxPhotoBytes + 128 * 1024, onError: (c) => c.json({ error: "Report upload is too large." }, 413) });
var textLimit = bodyLimit({ maxSize: 32 * 1024, onError: (c) => c.json({ error: "Request is too large." }, 413) });
app.use("/api/*", (c, next) => {
  const upload = /^multipart\/form-data\b/i.test(c.req.header("Content-Type") ?? "") && (c.req.method === "POST" && /^\/api\/items\/?$/.test(c.req.path) || c.req.method === "PATCH" && /^\/api\/items\/[^/]+$/.test(c.req.path));
  if (c.req.method === "POST" && c.req.path === "/api/network/reports") return bodyLimit({ maxSize: 8 * 1024 * 1024, onError: (c2) => c2.json({ error: "Photo is too large." }, 413) })(c, next);
  return (upload ? formLimit : textLimit)(c, next);
});
var checking;
app.get("/api/health", async (c) => {
  checking ??= ensureDbReady().then(() => client.execute("SELECT 1")).then(() => true, () => false).finally(() => {
    checking = void 0;
  });
  let timer;
  try {
    const ready3 = await Promise.race([checking, new Promise((resolve) => {
      timer = setTimeout(() => resolve(false), IS_PRODUCTION ? 15e3 : 6e4);
    })]);
    if (!ready3) return c.json({ ok: false }, 503);
    const ai = getEmbeddingProviderStatus();
    return c.json({ ok: true, aiProvider: ai.provider, aiStatus: ai.status, mail: isMailEnabled() ? "ready" : "disabled", maxPhotoBytes: config.maxPhotoBytes, maxItemPhotos: config.maxItemPhotos, timestamp: (/* @__PURE__ */ new Date()).toISOString() });
  } finally {
    clearTimeout(timer);
  }
});
app.use("/api/*", async (_c, next) => {
  await ensureDbReady();
  await next();
});
app.get("/api/uploads/public/:filename", async (c) => {
  const filename = c.req.param("filename");
  if (filename !== path5.basename(filename) || !filename.endsWith(".jpg")) return c.notFound();
  const fullPath = path5.resolve("uploads/public", filename);
  if (!fs3.existsSync(fullPath)) return c.notFound();
  const url = `/api/uploads/public/${filename}`;
  const { rows: rows2 } = await client.execute("SELECT 1 FROM items WHERE public_image_url = ? UNION ALL SELECT 1 FROM item_photos WHERE public_image_url = ? LIMIT 1", [url, url]);
  if (!rows2.length) return c.notFound();
  try {
    return c.body(fs3.readFileSync(fullPath), 200, { "Content-Type": "image/jpeg" });
  } catch (error) {
    if (error.code === "ENOENT") return c.notFound();
    throw error;
  }
});
app.route("/api/network", networkRoutes);
app.route("/api/auth", authRoutes);
app.route("/api/items", itemRoutes);
app.route("/api/claims", claimRoutes);
app.route("/api/notifications", notificationRoutes);
app.route("/api/watchlists", watchlistRoutes);
app.route("/api/ui", uiRoutes);
app.get("/index.html", (c) => c.redirect("/" + new URL(c.req.url).search));
var app_default = app;

// api/hono.ts
var hono_default = app_default;
export {
  hono_default as default
};
