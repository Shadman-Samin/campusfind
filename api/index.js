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
    IS_PRODUCTION = process.env.NODE_ENV === "production" || managedHost || !databaseUrl.startsWith("file:");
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
      appUrl,
      jwtSecret,
      handoverKey: suppliedKey || createHash("sha256").update(`local-pickup:${jwtSecret}`).digest("hex"),
      databaseUrl,
      databaseAuthToken: process.env.DATABASE_AUTH_TOKEN || void 0,
      aiProvider: (process.env.AI_PROVIDER || "auto").toLowerCase(),
      geminiApiKey: process.env.GEMINI_API_KEY || "",
      openaiApiKey: process.env.OPENAI_API_KEY || "",
      storageMode,
      maxPhotoBytes: (IS_VERCEL ? 4 : 5) * 1024 * 1024,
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
import path4 from "node:path";
import { Hono as Hono4 } from "hono";
import { HTTPException as HTTPException5 } from "hono/http-exception";
import { bodyLimit } from "hono/body-limit";

// src/db/init.ts
import bcrypt from "bcryptjs";
import { createHmac } from "node:crypto";
import { and, count, eq, isNull, notInArray, sql as sql2 } from "drizzle-orm";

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
  claims: () => claims,
  items: () => items,
  matchColumns: () => matchColumns,
  matchDismissals: () => matchDismissals,
  matches: () => matches,
  notifications: () => notifications,
  users: () => users
});
import { sql } from "drizzle-orm";
import { sqliteTable, text, integer, primaryKey, uniqueIndex } from "drizzle-orm/sqlite-core";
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
  title: text("title").notNull(),
  type: text("type").notNull(),
  // "LOST" | "FOUND"
  category: text("category").notNull(),
  zone: text("zone").notNull(),
  locationDetail: text("location_detail").notNull().default(""),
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
  locationDetail: items.locationDetail,
  occurredAt: items.occurredAt,
  embeddingJson: items.embeddingJson,
  status: items.status,
  step: items.step,
  createdAt: items.createdAt
};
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
function isNegated(text2, start, end) {
  const before = text2.slice(Math.max(0, start - 90), start);
  const clauseBreak = Math.max(
    before.lastIndexOf(","),
    before.lastIndexOf("."),
    before.lastIndexOf(";"),
    before.lastIndexOf("\n")
  );
  const clause = before.slice(clauseBreak + 1);
  if (NEGATOR_BEFORE.test(clause)) return true;
  const after = text2.slice(end, end + 24);
  return NEGATOR_AFTER.test(after);
}
function collectMatches(text2, compiled) {
  const affirmative = /* @__PURE__ */ new Set();
  const negated = /* @__PURE__ */ new Set();
  for (const entry of compiled) {
    entry.regex.lastIndex = 0;
    let match;
    while ((match = entry.regex.exec(text2)) !== null) {
      const start = match.index + match[1].length;
      const end = start + match[2].length;
      if (isNegated(text2, start, end)) negated.add(entry.key);
      else affirmative.add(entry.key);
      if (match[0].length === 0) entry.regex.lastIndex++;
    }
  }
  return { affirmative, negated };
}
function hasBanglaScript(text2) {
  return /[\u0980-\u09FF]/.test(text2);
}
function extractKinds(text2) {
  return Array.from(collectMatches(text2, COMPILED_KINDS).affirmative);
}
function analyzeText(text2) {
  const { affirmative, negated } = collectMatches(text2, COMPILED_CONCEPTS);
  const models = /* @__PURE__ */ new Set();
  MODEL_PATTERN.lastIndex = 0;
  let match;
  while ((match = MODEL_PATTERN.exec(text2)) !== null) {
    models.add(match[0].toUpperCase().replace(/[^A-Z0-9]/g, ""));
  }
  const concepts = Array.from(affirmative);
  return {
    concepts,
    negated: Array.from(negated),
    negatedOnly: Array.from(negated).filter((concept) => !affirmative.has(concept)),
    colors: concepts.filter((concept) => COLOR_CONCEPTS.has(concept)),
    colorAmbiguous: AMBIGUOUS_COLOR.test(text2),
    kinds: extractKinds(text2),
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
  sentence: for (const text2 of `${title}
${description}`.toLowerCase().split(/[.!?;\r\n\u0964\u0965\u2028\u2029]+/u)) {
    for (const clause of text2.split(/[^\p{L}\p{M}\p{N}\p{Zs}\t]+/u)) {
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
function extractEmbeddingConcepts(text2) {
  const lower = text2.toLowerCase();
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
function extractConcepts(text2) {
  return analyzeText(text2).concepts;
}
function normalizeForEmbedding(text2) {
  const concepts = extractEmbeddingConcepts(text2);
  if (concepts.length === 0) return text2.trim();
  return `${text2.trim()} [concepts: ${concepts.join(", ")}]`;
}
function tokenizeNormalized(text2, concepts = extractConcepts(text2)) {
  const cleaned = text2.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/).filter((t) => t.length > 1);
  const tokens = new Set(cleaned);
  for (const concept of concepts) {
    tokens.add(`concept:${concept}`);
  }
  return tokens;
}

// src/ai/provider.ts
init_config();
var GeminiEmbeddingProvider = class {
  name = "gemini";
  apiKey;
  constructor(apiKey) {
    this.apiKey = apiKey;
  }
  async embedText(text2) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${this.apiKey}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "models/text-embedding-004",
          content: { parts: [{ text: normalizeForEmbedding(text2) }] }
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
  apiKey;
  constructor(apiKey) {
    this.apiKey = apiKey;
  }
  async embedText(text2) {
    try {
      const res = await fetch("https://api.openai.com/v1/embeddings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`
        },
        body: JSON.stringify({
          model: "text-embedding-3-small",
          input: normalizeForEmbedding(text2)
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
  async getExtractor() {
    if (this.failed) return null;
    if (!this.extractorPromise) {
      this.extractorPromise = (async () => {
        try {
          const { pipeline } = await import("@huggingface/transformers");
          return await pipeline(
            "feature-extraction",
            "Xenova/paraphrase-multilingual-MiniLM-L12-v2",
            { dtype: "q8" }
          );
        } catch (err) {
          console.warn("[AI] Local Transformers.js unavailable, falling back to cross-lingual lexical scorer.");
          this.failed = true;
          return null;
        }
      })();
    }
    return this.extractorPromise;
  }
  async embedText(text2) {
    const extractor = await this.getExtractor();
    if (!extractor) return null;
    try {
      const output = await extractor(normalizeForEmbedding(text2), {
        pooling: "mean",
        normalize: true
      });
      return Array.from(output.data);
    } catch {
      return null;
    }
  }
};
var LexicalOnlyProvider = class {
  name = "lexical-crosslingual";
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
function extractAttributeBindings(text2, analysis) {
  if (analysis.colorAmbiguous) return /* @__PURE__ */ new Set();
  const words = text2.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/u).filter(Boolean);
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
async function getEmbedding(text2) {
  try {
    const provider = getEmbeddingProvider();
    const vector = await provider.embedText(text2);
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
function comparisonValue(item, key2) {
  if (key2 === "occurredAt") return item.occurredAt && Number.isFinite(new Date(item.occurredAt).getTime()) ? item.occurredAt : null;
  const value = item[key2]?.trim();
  if (key2 === "description" && /^no additional public details provided\.?$/i.test(value || "")) return null;
  return value || null;
}
function summaryQuote(value) {
  if (value === null) return "not specified";
  const text2 = typeof value === "number" ? new Date(value).toISOString() : value;
  return JSON.stringify(text2.length > 120 ? `${text2.slice(0, 117)}...` : text2);
}
function describeMatch(lost, found, storedReasons) {
  const tag = storedReasons.at(-1);
  const method = tag === NEURAL_RECORD ? "neural-assisted" : tag === LEXICAL_RECORD ? "lexical" : "unrecorded";
  const shared = [], different = [], missing = [];
  const foundKinds = extractKinds(comparableText(found));
  const sharedKinds = extractKinds(comparableText(lost)).filter((kind) => foundKinds.includes(kind)).map((kind) => kind.replace(/_/g, " "));
  if (sharedKinds.length) shared.push(`Both texts mention: ${sharedKinds.join(", ")}`);
  const fields = publicComparisonFields.map(([key2, label]) => {
    const a = comparisonValue(lost, key2), b = comparisonValue(found, key2);
    const same = typeof a === "string" && typeof b === "string" ? sameField(a, b) : a === b;
    const state = a === null || b === null ? "missing" : same ? "shared" : "different";
    if (state === "shared") shared.push(`${label}: ${summaryQuote(a)}`);
    else if (a === null && b === null) missing.push(`${label}: neither report specified it`);
    else (state === "different" ? different : missing).push(`${label}: lost ${summaryQuote(a)}; found ${summaryQuote(b)}`);
    return { key: key2, state, lost: a, found: b };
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
  const alertEvidence = anchors.size > 0 && Array.from(foundAnchors).some((key2) => anchors.has(key2)) || distinctiveBindings.length >= 2 || distinctiveBindings.length > 0 && sharedDistinctiveConcept;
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
  const haystack = `${item.title} ${item.description} ${item.zone} ${item.locationDetail || ""} ${item.category}`.toLowerCase();
  if (haystack.includes(qLower)) {
    return { score: 1, reason: null };
  }
  const lex = lexicalSimilarity(query, `${item.title} ${item.description} ${item.zone} ${item.category}`);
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
import path3 from "node:path";
import crypto from "node:crypto";
import { HTTPException } from "hono/http-exception";
var PUBLIC_UPLOAD_DIR = path3.resolve("uploads/public");
var PRIVATE_UPLOAD_DIR = path3.resolve("uploads/private");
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
    fs2.writeFileSync(path3.join(PUBLIC_UPLOAD_DIR, publicFilename), publicOut);
    fs2.writeFileSync(path3.join(PRIVATE_UPLOAD_DIR, privateFilename), originalOut);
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
      fs2.unlinkSync(path3.join(directory, match[1]));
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
    return fs2.readFileSync(path3.join(PRIVATE_UPLOAD_DIR, match[1]));
  } catch {
    return null;
  }
}

// src/db/fixture-photo.ts
async function fixturePhoto(name, sensitive) {
  const bytes = await readFile(new URL(`./photos/${name}.jpg`, import.meta.url));
  return processUploadedImage(bytes, sensitive, "db");
}

// src/db/init.ts
var schemaPromise = null;
var seedPromise = null;
var seedRequested = false;
async function createTables() {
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
    )`
  ];
  for (const sql4 of statements) {
    await client.execute(sql4);
  }
  const tx = await client.transaction("write");
  try {
    if (IS_PRODUCTION) {
      const diskMedia = await tx.execute("SELECT 1 FROM items WHERE public_image_url LIKE '/api/uploads/%' OR private_image_url LIKE '/api/uploads/%' LIMIT 1");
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
    if (!itemColumns.has("updated_at")) {
      await tx.execute("ALTER TABLE items ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0");
    }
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
  const demoHash = await bcrypt.hash("demo1234", 10);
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
    await db.insert(items).values({
      ...item,
      embeddingJson: embedding ? JSON.stringify(embedding) : null
    });
    insertedItems.push({ ...item, embedding });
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
async function ensureDbReady(seedDefault = !IS_PRODUCTION) {
  if (IS_PRODUCTION && seedDefault) throw new Error("Demo seeding is disabled in production.");
  seedRequested ||= seedDefault;
  if (!schemaPromise) {
    schemaPromise = createTables().catch((error) => {
      schemaPromise = null;
      throw error;
    });
  }
  await schemaPromise;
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
import bcrypt2 from "bcryptjs";
import { and as and2, asc, count as count2, desc, eq as eq3, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";

// src/services/auth.ts
init_config();
import { SignJWT, jwtVerify } from "jose";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { eq as eq2 } from "drizzle-orm";
var COOKIE_NAME = "campusfind_session";
var secretKey = new TextEncoder().encode(config.jwtSecret);
async function createSessionToken(user) {
  return new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject(user.id).setIssuer("campusfind").setAudience(config.appUrl).setIssuedAt().setExpirationTime("7d").sign(secretKey);
}
async function setSessionCookie(c, user) {
  const token = await createSessionToken(user);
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
  const [user] = await db.select({ id: users.id, name: users.name, email: users.email, studentId: users.studentId, role: users.role }).from(users).where(eq2(users.id, id));
  return user ?? null;
}

// src/services/auth-limit.ts
import { createHmac as createHmac2 } from "node:crypto";
init_config();
var WINDOW_MS = 15 * 60 * 1e3;
async function takeAuthSlot(scope, subject, max, now = Date.now()) {
  const bucket = createHmac2("sha256", config.jwtSecret).update(`${scope}\0${subject}`).digest("hex");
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
  const [row] = await db.select({ n: count2() }).from(notifications).where(and2(eq3(notifications.userId, userId), eq3(notifications.read, false)));
  return row.n;
}
authRoutes.get("/me", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ user: null, unreadNotifications: 0, demoEnabled: !IS_PRODUCTION });
  return c.json({ user, unreadNotifications: await unreadCount(user.id), demoEnabled: !IS_PRODUCTION });
});
authRoutes.post("/register", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues.find((issue) => issue.path[0] === "password")?.message || "Enter a valid email address and a name of at least two characters." }, 400);
  }
  const email = parsed.data.email.trim().toLowerCase();
  const retry = await takeAuthSlot("register:account", email, 5);
  if (retry) return throttled(c, retry);
  if (IS_PRODUCTION && ["student@diu.edu.bd", "finder@diu.edu.bd", "desk@diu.edu.bd"].includes(email)) {
    return c.json({ error: "This address is reserved for local demonstrations." }, 400);
  }
  if (config.allowedEmailDomain && !email.endsWith(`@${config.allowedEmailDomain}`)) {
    return c.json({ error: `Please use your @${config.allowedEmailDomain} email address.` }, 400);
  }
  const existing = await db.select().from(users).where(eq3(users.email, email));
  if (existing.length > 0) {
    return c.json({ error: "An account with this email already exists." }, 409);
  }
  const id = `usr-${crypto3.randomUUID()}`;
  const passwordHash = await bcrypt2.hash(parsed.data.password, 10);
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
  const body = await c.req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Valid email and password are required." }, 400);
  }
  const email = parsed.data.email.trim().toLowerCase();
  const retry = await takeAuthSlot("login:account", email, 10);
  if (retry) return throttled(c, retry);
  const [user] = await db.select().from(users).where(eq3(users.email, email));
  if (!user) {
    return c.json({ error: "Invalid email or password." }, 401);
  }
  const ok = await bcrypt2.compare(parsed.data.password, user.passwordHash);
  if (!ok) {
    return c.json({ error: "Invalid email or password." }, 401);
  }
  const sessionUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    studentId: user.studentId,
    role: user.role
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
  const list = await db.select({
    id: notifications.id,
    title: notifications.title,
    itemId: notifications.itemId,
    read: notifications.read,
    createdAt: notifications.createdAt,
    reportTitle: items.title
  }).from(notifications).leftJoin(items, eq3(items.id, notifications.itemId)).where(eq3(notifications.userId, user.id)).orderBy(asc(notifications.read), desc(notifications.createdAt), desc(notifications.id)).limit(20);
  return c.json({ notifications: list.map(({ title, reportTitle, ...row }) => {
    if (/match/i.test(title)) return {
      ...row,
      title: /^Match score: \d{1,2}\/100$/.test(title) ? title : "Possible match",
      message: `Compare ${reportTitle ? `the public report "${reportTitle}"` : "the two reports"}. This ranking is not proof of ownership.`
    };
    const summary = /reject|not approved/i.test(title) ? "Verification Claim Rejected" : /complet|returned/i.test(title) ? "Handover Completed" : /approv|renew/i.test(title) ? "Pickup approved" : /code|pickup/i.test(title) ? "Pickup update" : /claim|review|proof/i.test(title) ? "Ownership claim to review" : "Report update";
    return { ...row, title: summary, message: "Open the related report or My Activity for current details." };
  }) });
});
authRoutes.post("/notifications/read", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  const body = z.object({ ids: z.array(z.string().min(1).max(128)).min(1).max(20) }).safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: "Select the displayed notifications to mark as read." }, 400);
  await db.update(notifications).set({ read: true }).where(and2(eq3(notifications.userId, user.id), inArray(notifications.id, body.data.ids)));
  return c.json({ ok: true, unreadNotifications: await unreadCount(user.id) });
});

// src/routes/items.ts
import crypto5 from "node:crypto";
import { and as and3, desc as desc2, eq as eq5, getTableColumns, gte, ne, or as or2, sql as sql3 } from "drizzle-orm";
import { Hono as Hono2 } from "hono";
import { HTTPException as HTTPException3 } from "hono/http-exception";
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
async function sendAlertEmail(to, subject, text2) {
  const mailer = getTransporter();
  if (!mailer) return false;
  try {
    await mailer.sendMail({
      from: config.smtp.from,
      to,
      subject,
      text: text2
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
import { eq as eq4, or } from "drizzle-orm";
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
  const candidates = await tx.select(matchColumns).from(items).where(eq4(items.type, oppositeType));
  const existing = await tx.select().from(matches).where(or(eq4(matches.lostItemId, edited.id), eq4(matches.foundItemId, edited.id)));
  const byPair = new Map(existing.map((match) => [`${match.lostItemId}:${match.foundItemId}`, match]));
  const candidateById = new Map(candidates.map((candidate) => [candidate.id, candidate]));
  const affected = /* @__PURE__ */ new Set();
  let active = 0;
  for (const candidate of candidates) {
    if (candidate.status === "RETURNED") continue;
    const lost = edited.type === "LOST" ? edited : candidate;
    const found = edited.type === "FOUND" ? edited : candidate;
    const result = computeMatch({ ...edited, embedding }, candidate);
    const key2 = `${lost.id}:${found.id}`;
    const previous = byPair.get(key2);
    byPair.delete(key2);
    if (result.score < PUBLISHED_MATCH_SCORE) {
      if (previous) {
        affected.add(lost.id === edited.id ? found.id : lost.id);
        await tx.delete(matchDismissals).where(eq4(matchDismissals.matchId, previous.id));
        await tx.delete(matches).where(eq4(matches.id, previous.id));
      }
      continue;
    }
    active++;
    if (previous) {
      await tx.update(matches).set({ score: result.score, reasonsJson: JSON.stringify(result.reasons) }).where(eq4(matches.id, previous.id));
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
    await tx.delete(matchDismissals).where(eq4(matchDismissals.matchId, stale.id));
    await tx.delete(matches).where(eq4(matches.id, stale.id));
  }
  for (const id of affected) {
    const candidate = candidateById.get(id);
    if (!candidate || candidate.step >= 3) continue;
    const remaining = await tx.select({ id: matches.id }).from(matches).where(or(eq4(matches.lostItemId, id), eq4(matches.foundItemId, id)));
    await tx.update(items).set({ step: remaining.length > 0 ? 2 : 1 }).where(eq4(items.id, id));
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

// src/routes/items.ts
init_config();
var itemRoutes = new Hono2();
var jpegPrefix = "data:image/jpeg;base64,";
var { privateImageUrl: _original, ...columns } = getTableColumns(items);
var reportColumns = { ...columns, publicImageUrl: sql3`CASE WHEN ${items.publicImageUrl} LIKE 'data:image/jpeg;base64,%' THEN ${jpegPrefix} ELSE ${items.publicImageUrl} END` };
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
  zone: textField
});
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
  const body = await (multipart ? c.req.parseBody() : c.req.json()).catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new HTTPException3(400, { message: "Invalid report form." });
  const raw = body.occurredAt === void 0 ? previous?.occurredAt : body.occurredAt;
  const occurredAt = raw === void 0 || typeof raw === "string" && !raw.trim() ? 0 : parseCampusDateTime(raw);
  if (occurredAt === null) throw new HTTPException3(400, { message: "Enter a valid occurrence date and time." });
  const parsed = publicFields.safeParse(previous ? {
    type: previous.type,
    title: previous.title,
    description: previous.description,
    category: previous.category,
    zone: previous.zone,
    locationDetail: previous.locationDetail,
    ...body
  } : body);
  return { body, multipart, occurredAt, fields: parsed.success ? parsed.data : null };
}
function publicLocation(item) {
  return [item.zone.trim(), item.locationDetail.trim()].filter(Boolean).join(" \xB7 ") || "Location not specified";
}
function publicThumbnail(item) {
  return item.publicImageUrl?.startsWith(jpegPrefix) ? `/api/items/${encodeURIComponent(item.id)}/thumbnail?v=${item.updatedAt}` : item.publicImageUrl;
}
function sanitizePublicItem(item, viewerId, viewerRole) {
  const canSeePrivate = Boolean(viewerId && (viewerId === item.userId || viewerRole === "staff"));
  return {
    id: item.id,
    userId: item.userId,
    title: item.title,
    type: item.type,
    category: item.category,
    zone: item.zone,
    locationDetail: item.locationDetail,
    location: publicLocation(item),
    description: item.description,
    verifyPrompt: item.verifyPrompt || "Provide a private identifying detail that only the true owner would know.",
    custody: item.custody,
    sensitive: item.sensitive,
    publicImageUrl: publicThumbnail(item),
    visualType: item.visualType,
    step: item.step,
    status: item.status,
    occurredAt: item.occurredAt,
    createdAt: item.createdAt,
    // Private verification answer is ONLY visible to the poster or campus staff
    ...canSeePrivate ? { privateVerificationDetail: item.privateVerificationDetail } : {}
  };
}
itemRoutes.get("/", async (c) => {
  const q = (c.req.query("q") || "").trim();
  const type = c.req.query("type") || "ALL";
  const category = c.req.query("category") || "ALL";
  const zone = c.req.query("zone") || "ALL";
  const user = await getSessionUser(c);
  const filtered = await db.select(reportColumns).from(items).where(and3(
    type === "ALL" ? void 0 : eq5(items.type, type),
    category === "ALL" ? void 0 : eq5(items.category, category),
    zone === "ALL" ? void 0 : eq5(items.zone, zone)
  )).orderBy(desc2(items.createdAt));
  if (q) {
    let embedding;
    const queryEmbedding = () => embedding ??= getEmbedding(q);
    const scored = await Promise.all(
      filtered.map(async (item) => {
        const res = await scoreSearchQuery(q, item, queryEmbedding);
        return { item, searchScore: res.score, searchReason: res.reason };
      })
    );
    const matched = scored.filter((x) => x.searchScore > 0).sort((a, b) => b.searchScore - a.searchScore);
    return c.json({
      items: matched.map((x) => ({
        ...sanitizePublicItem(x.item, user?.id, user?.role),
        searchReason: x.searchReason
      }))
    });
  }
  return c.json({
    items: filtered.map((item) => sanitizePublicItem(item, user?.id, user?.role))
  });
});
itemRoutes.post("/preview-matches", async (c) => {
  if (!await getSessionUser(c)) return c.json({ error: "Sign in to preview matches." }, 401);
  const { fields, occurredAt } = await readReport(c);
  if (!fields) return c.json({ candidates: [] });
  const { type, title, description, category, zone, locationDetail } = fields;
  if (type !== "LOST" && type !== "FOUND" || !title && !description) return c.json({ candidates: [] });
  const oppositeType = type === "LOST" ? "FOUND" : "LOST";
  const candidates = await db.select({ ...matchColumns, publicImageUrl: reportColumns.publicImageUrl, updatedAt: items.updatedAt, sensitive: items.sensitive }).from(items).where(and3(eq5(items.type, oppositeType), ne(items.status, "RETURNED")));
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
    id: candidate.id,
    title: candidate.title,
    type: candidate.type,
    category: candidate.category,
    zone: candidate.zone,
    location: publicLocation(candidate),
    createdAt: candidate.createdAt,
    score,
    publicImageUrl: publicThumbnail(candidate),
    sensitive: candidate.sensitive,
    ...describeMatch(type === "LOST" ? draftItem : candidate, type === "FOUND" ? draftItem : candidate, reasons)
  }));
  return c.json({ candidates: ranked });
});
itemRoutes.get("/matches", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Sign in to view matches." }, 401);
  const allMatches = await db.select().from(matches).where(gte(matches.score, PUBLISHED_MATCH_SCORE)).orderBy(desc2(matches.score));
  const allItems = await db.select(reportColumns).from(items);
  const itemMap = new Map(allItems.map((i) => [i.id, i]));
  const personalDismissals = await db.select().from(matchDismissals).where(eq5(matchDismissals.userId, user.id));
  const dismissedIds = new Set(personalDismissals.map((dismissal) => dismissal.matchId));
  const hydrated = allMatches.filter((m) => !dismissedIds.has(m.id)).map((m) => {
    const lost = itemMap.get(m.lostItemId);
    const found = itemMap.get(m.foundItemId);
    if (!lost || !found || lost.status === "RETURNED" || found.status === "RETURNED") return null;
    return {
      id: m.id,
      score: m.score,
      ...describeMatch(lost, found, JSON.parse(m.reasonsJson)),
      lostReport: sanitizePublicItem(lost),
      foundCandidate: sanitizePublicItem(found)
    };
  }).filter(Boolean);
  return c.json({ matches: hydrated });
});
itemRoutes.patch("/matches/:id/dismiss", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Sign in to dismiss a suggestion for your account." }, 401);
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => ({}));
  const parsed = z2.object({ dismissed: z2.boolean().optional().default(true) }).safeParse(body);
  if (!parsed.success) return c.json({ error: "Invalid dismissal value." }, 400);
  const [match] = await db.select().from(matches).where(eq5(matches.id, id));
  if (!match) return c.json({ error: "Match not found." }, 404);
  const dismissed = parsed.data.dismissed;
  if (dismissed) {
    await db.insert(matchDismissals).values({ matchId: id, userId: user.id }).onConflictDoNothing();
  } else {
    await db.delete(matchDismissals).where(and3(eq5(matchDismissals.matchId, id), eq5(matchDismissals.userId, user.id)));
  }
  return c.json({ ok: true, id, dismissed });
});
itemRoutes.post("/matches/rescore", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Sign in to refresh match scores." }, 401);
  const updated = await db.transaction(async (tx) => {
    const allMatches = await tx.select().from(matches);
    const itemMap = new Map((await tx.select(matchColumns).from(items)).map((item) => [item.id, item]));
    let count3 = 0;
    for (const match of allMatches) {
      const lost = itemMap.get(match.lostItemId);
      const found = itemMap.get(match.foundItemId);
      if (!lost || !found || lost.status === "RETURNED" || found.status === "RETURNED") continue;
      const result = computeMatch(lost, found);
      await tx.update(matches).set({ score: result.score, reasonsJson: JSON.stringify(result.reasons) }).where(eq5(matches.id, match.id));
      count3++;
    }
    return count3;
  });
  return c.json({ ok: true, updated });
});
itemRoutes.get("/:id/thumbnail", async (c) => {
  const [row] = await db.select({ jpeg: items.publicImageUrl }).from(items).where(eq5(items.id, c.req.param("id")));
  if (!row?.jpeg?.startsWith(jpegPrefix)) return c.notFound();
  return c.body(Buffer.from(row.jpeg.slice(jpegPrefix.length), "base64"), 200, { "Content-Type": "image/jpeg" });
});
itemRoutes.patch("/:id", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Sign in to edit this report." }, 401);
  const id = c.req.param("id");
  const [item] = await db.select().from(items).where(eq5(items.id, id));
  if (!item) return c.json({ error: "Item not found" }, 404);
  const [[claim]] = await Promise.all([
    db.select({ id: claims.id }).from(claims).where(or2(eq5(claims.itemId, id), eq5(claims.lostItemId, id))).limit(1)
  ]);
  assertReportEditable(item, user.id, Boolean(claim), config.reportEditWindowHours);
  const { body, multipart, occurredAt, fields } = await readReport(c, item);
  const conflict = "The report revision does not match. Refresh the report and review your changes before saving again.";
  const revision = body.expectedUpdatedAt;
  if (revision !== void 0 && revision !== item.updatedAt && revision !== String(item.updatedAt)) {
    return c.json({ error: conflict }, 409);
  }
  if (!fields) return c.json({ error: "Invalid public report fields." }, 400);
  const { title, description, category, zone, locationDetail } = fields;
  if (title.length < 2) return c.json({ error: "Item title is required." }, 400);
  if (multipart && body.photo instanceof File && body.photo.size > config.maxPhotoBytes) {
    return c.json({ error: `Images must be at most ${config.maxPhotoBytes / 1048576} MiB.` }, 400);
  }
  const custody = String(body.custody ?? item.custody).toUpperCase() === "DESK" ? "DESK" : "FINDER";
  const privateVerificationDetail = String(body.privateVerificationDetail ?? item.privateVerificationDetail).trim();
  const requestedSensitive = (body.sensitive === void 0 ? item.sensitive : multipart ? body.sensitive === "true" : Boolean(body.sensitive)) || ["id card", "nid", "bank card"].includes(category.toLowerCase());
  const uploaded = multipart && body.photo instanceof File ? body.photo : null;
  const sensitive = uploaded ? requestedSensitive : item.sensitive || requestedSensitive;
  const media = await prepareEditMedia(item, uploaded, sensitive);
  let persisted = false;
  try {
    const embedding = await getEmbedding(buildItemText({ title, description, category, zone, locationDetail }));
    const result = await db.transaction(async (tx) => {
      const now = Date.now();
      const write = await tx.update(items).set({
        title,
        description,
        category,
        zone,
        locationDetail,
        custody,
        privateVerificationDetail,
        sensitive,
        occurredAt,
        visualType: visualMap[category] || "generic",
        embeddingJson: embedding ? JSON.stringify(embedding) : null,
        updatedAt: Math.max(now, item.updatedAt + 1),
        ...media
      }).where(and3(eq5(items.id, id), eq5(items.updatedAt, item.updatedAt)));
      if (write.rowsAffected !== 1) throw new HTTPException3(409, { message: conflict });
      const [afterWrite] = await tx.select().from(items).where(eq5(items.id, id));
      const [freshClaim] = await tx.select({ id: claims.id }).from(claims).where(or2(eq5(claims.itemId, id), eq5(claims.lostItemId, id))).limit(1);
      assertReportEditable(afterWrite, user.id, Boolean(freshClaim), config.reportEditWindowHours);
      const matchesUpdated = await reconcileMatchesForItem(tx, afterWrite, embedding, now);
      const step = matchesUpdated > 0 ? 2 : 1;
      await tx.update(items).set({ step }).where(eq5(items.id, id));
      return {
        item: { ...sanitizePublicItem({ ...afterWrite, step }, user.id, user.role), editedAt: afterWrite.updatedAt },
        matchesUpdated
      };
    });
    persisted = true;
    if (media) disposeOldMedia(item, media);
    return c.json({ ok: true, ...result });
  } catch (error) {
    if (media && !persisted) disposeOldMedia(media, item);
    throw error;
  }
});
itemRoutes.get("/:id", async (c) => {
  const id = c.req.param("id");
  const user = await getSessionUser(c);
  const [item] = await db.select(reportColumns).from(items).where(eq5(items.id, id));
  if (!item) return c.json({ error: "Item not found" }, 404);
  const [[claim]] = await Promise.all([
    db.select({ id: claims.id }).from(claims).where(or2(eq5(claims.itemId, id), eq5(claims.lostItemId, id))).limit(1)
  ]);
  return c.json({
    item: {
      ...sanitizePublicItem(item, user?.id, user?.role),
      canEdit: isReportEditable(item, user?.id ?? null, Boolean(claim), config.reportEditWindowHours),
      editDeadline: reportEditDeadline(item.createdAt, config.reportEditWindowHours),
      editedAt: item.updatedAt || null
    }
  });
});
itemRoutes.post("/", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Sign in to publish a report." }, 401);
  const { body, multipart, occurredAt, fields } = await readReport(c);
  if (!fields) return c.json({ error: "Invalid public report fields." }, 400);
  const { title, description, category, zone, locationDetail } = fields;
  if (title.length < 2) return c.json({ error: "Item title is required." }, 400);
  const type = fields.type.toUpperCase() === "FOUND" ? "FOUND" : "LOST";
  const privateVerificationDetail = String(body.privateVerificationDetail || "").trim();
  const verifyPrompt = String(body.verifyPrompt || "").trim();
  const custody = String(body.custody || "").toUpperCase() === "DESK" ? "DESK" : "FINDER";
  const sensitive = (multipart ? body.sensitive === "true" : Boolean(body.sensitive)) || ["id card", "nid", "bank card"].includes(category.toLowerCase());
  const photo = multipart && body.photo instanceof File ? body.photo : null;
  if (type === "FOUND" && !photo?.size) return c.json({ error: "Choose a non-empty photo of the found item before publishing." }, 400);
  if (photo && photo.size > config.maxPhotoBytes) return c.json({ error: `Images must be at most ${config.maxPhotoBytes / 1048576} MiB.` }, 400);
  const processed = photo ? await processUploadedImage(Buffer.from(await photo.arrayBuffer()), sensitive) : null;
  let persisted = false;
  try {
    const id = `CF-${crypto5.randomUUID()}`;
    const now = Date.now();
    const embedding = await getEmbedding(
      buildItemText({ title, description, category, zone, locationDetail })
    );
    const newItem = {
      id,
      userId: user.id,
      title,
      type,
      category,
      zone,
      locationDetail,
      description: description || "No additional public details provided.",
      privateVerificationDetail,
      verifyPrompt: verifyPrompt || "Provide a private identifying detail that only the true owner would know.",
      custody,
      sensitive,
      publicImageUrl: processed?.publicImageUrl ?? null,
      privateImageUrl: processed?.privateImageUrl ?? null,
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
      const oppositeType = type === "LOST" ? "FOUND" : "LOST";
      const candidates = await tx.select(matchColumns).from(items).where(and3(eq5(items.type, oppositeType), ne(items.status, "RETURNED")));
      const scoreInput = { ...fields, occurredAt, embedding };
      const comparisons = candidates.map((candidate) => ({ candidate, ...computeMatch(scoreInput, candidate) }));
      let bestMatchScore = 0;
      for (const { candidate, score, reasons } of comparisons) {
        if (score < PUBLISHED_MATCH_SCORE) continue;
        const lost = type === "LOST" ? newItem : candidate;
        const found = type === "FOUND" ? newItem : candidate;
        bestMatchScore = Math.max(bestMatchScore, score);
        await tx.insert(matches).values({
          id: `M-${crypto5.randomUUID()}`,
          lostItemId: lost.id,
          foundItemId: found.id,
          score,
          reasonsJson: JSON.stringify(reasons),
          dismissed: false,
          createdAt: now
        });
        if (newItem.step < 2) {
          await tx.update(items).set({ step: 2 }).where(eq5(items.id, newItem.id));
          newItem.step = 2;
        }
        if (candidate.step < 2) await tx.update(items).set({ step: 2 }).where(eq5(items.id, candidate.id));
      }
      const top = selectAlertCandidate(comparisons);
      if (top && top.candidate.status === "OPEN" && top.candidate.userId !== user.id) {
        const lost = type === "LOST" ? newItem : top.candidate;
        const found = type === "FOUND" ? newItem : top.candidate;
        const [lostOwner] = await tx.select({ id: users.id, email: users.email }).from(users).where(eq5(users.id, lost.userId));
        if (lostOwner) {
          const label = `Match score: ${top.score}/100`;
          const message = `Your lost report "${lost.title}" is similar to "${found.title}". This ranking is not proof of ownership. Review it: ${config.appUrl}/#matches`;
          await tx.insert(notifications).values({
            id: `notif-${crypto5.randomUUID()}`,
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
    if (result.alert) await sendAlertEmail(result.alert.email, result.alert.title, result.alert.message);
    return c.json(
      {
        item: sanitizePublicItem(newItem, user.id, user.role),
        matchesCreated: result.bestMatchScore >= PUBLISHED_MATCH_SCORE,
        bestMatchScore: result.bestMatchScore
      },
      201
    );
  } catch (error) {
    if (processed && !persisted) cleanupUploadedImage(processed);
    throw error;
  }
});

// src/routes/claims.ts
import crypto6 from "node:crypto";
import { and as and4, desc as desc3, eq as eq6, inArray as inArray2, or as or3 } from "drizzle-orm";
import { Hono as Hono3 } from "hono";
import { HTTPException as HTTPException4 } from "hono/http-exception";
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
  const activeClaims = await tx.select().from(claims).where(and4(
    inArray2(claims.status, ["PENDING", "APPROVED"]),
    or3(inArray2(claims.itemId, ids), inArray2(claims.lostItemId, ids))
  ));
  const linkedMatches = await tx.select().from(matches).where(or3(inArray2(matches.lostItemId, ids), inArray2(matches.foundItemId, ids)));
  for (const id of ids) {
    if (!reportMap.has(id) || reportMap.get(id).status === "RETURNED") continue;
    const claimed = activeClaims.some((claim) => claim.itemId === id || claim.lostItemId === id);
    const matched = linkedMatches.some(
      (match) => (match.lostItemId === id || match.foundItemId === id) && reportMap.get(match.lostItemId)?.status !== "RETURNED" && reportMap.get(match.foundItemId)?.status !== "RETURNED"
    );
    await tx.update(items).set({ status: claimed ? "CLAIMED" : "OPEN", step: claimed ? 3 : matched ? 2 : 1 }).where(eq6(items.id, id));
  }
}
claimRoutes.post("/", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Please sign in to submit an ownership claim." }, 401);
  const body = await c.req.json().catch(() => null);
  const parsed = createClaimSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Select your LOST report and provide a clear ownership proof." }, 400);
  const result = await db.transaction(async (tx) => {
    const [item] = await tx.select().from(items).where(eq6(items.id, parsed.data.itemId));
    if (!item) throw new HTTPException4(404, { message: "Item not found." });
    if (item.type !== "FOUND") throw new HTTPException4(400, { message: "Ownership claims must target a FOUND report." });
    if (item.userId === user.id) throw new HTTPException4(400, { message: "You cannot submit a claim on your own report." });
    if (item.status === "RETURNED") throw new HTTPException4(409, { message: "This item has already been returned." });
    const [lost] = await tx.select().from(items).where(eq6(items.id, parsed.data.lostItemId));
    if (!lost || lost.type !== "LOST") throw new HTTPException4(400, { message: "Select a valid LOST report." });
    if (lost.userId !== user.id) throw new HTTPException4(403, { message: "The LOST report must belong to you." });
    if (lost.status === "RETURNED") throw new HTTPException4(409, { message: "Your LOST report is already resolved." });
    const winners = await tx.select().from(claims).where(and4(
      inArray2(claims.status, ["APPROVED", "COMPLETED"]),
      or3(eq6(claims.itemId, item.id), eq6(claims.lostItemId, lost.id))
    ));
    if (winners.length) throw new HTTPException4(409, { message: "One of these reports already has an approved ownership claim." });
    const duplicate = await tx.select().from(claims).where(and4(eq6(claims.itemId, item.id), eq6(claims.claimantId, user.id), inArray2(claims.status, ["PENDING", "APPROVED"])));
    if (duplicate.length) throw new HTTPException4(409, { message: "You already have an active claim for this item." });
    const now = Date.now();
    const claimId = `CLM-${crypto6.randomUUID()}`;
    await tx.insert(claims).values({
      id: claimId,
      itemId: item.id,
      lostItemId: lost.id,
      claimantId: user.id,
      proofText: parsed.data.proofText,
      status: "PENDING",
      createdAt: now,
      updatedAt: now
    });
    await tx.update(items).set({ step: 3, status: "CLAIMED" }).where(inArray2(items.id, [item.id, lost.id]));
    const [poster] = await tx.select({ id: users.id, email: users.email }).from(users).where(eq6(users.id, item.userId));
    if (poster) await tx.insert(notifications).values({
      id: `notif-${crypto6.randomUUID()}`,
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
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  const allItems = await db.select({
    id: items.id,
    userId: items.userId,
    title: items.title,
    type: items.type,
    status: items.status,
    step: items.step,
    zone: items.zone,
    locationDetail: items.locationDetail,
    category: items.category,
    custody: items.custody,
    privateVerificationDetail: items.privateVerificationDetail,
    createdAt: items.createdAt
  }).from(items).orderBy(desc3(items.createdAt));
  const allClaims = await db.select().from(claims).orderBy(desc3(claims.createdAt));
  const allUsers = await db.select({ id: users.id, name: users.name, email: users.email, studentId: users.studentId }).from(users);
  const itemMap = new Map(allItems.map((i) => [i.id, i]));
  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const myReports = allItems.filter((i) => i.userId === user.id || user.role === "staff").map((i) => ({
    id: i.id,
    title: i.title,
    type: i.type,
    category: i.category,
    zone: i.zone,
    location: [i.zone, i.locationDetail].filter(Boolean).join(" \xB7 ") || "Location not specified",
    custody: i.custody,
    step: i.step,
    status: i.status,
    privateVerificationDetail: i.privateVerificationDetail,
    createdAt: i.createdAt
  }));
  const outgoingClaims = allClaims.filter((cl) => cl.claimantId === user.id).map((cl) => {
    const item = itemMap.get(cl.itemId);
    const poster = item ? userMap.get(item.userId) : null;
    const expired = !cl.handoverCodeExpiresAt || cl.handoverCodeExpiresAt <= Date.now();
    const locked = cl.handoverAttempts >= MAX_CODE_ATTEMPTS;
    return {
      id: cl.id,
      itemId: cl.itemId,
      lostItemId: cl.lostItemId,
      lostItemTitle: cl.lostItemId ? itemMap.get(cl.lostItemId)?.title : null,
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
      contactEmail: cl.status === "APPROVED" ? poster?.email : null,
      reviewerNote: cl.reviewerNote,
      createdAt: cl.createdAt
    };
  });
  const incomingClaims = allClaims.filter((cl) => {
    const item = itemMap.get(cl.itemId);
    if (!item) return false;
    return item.userId === user.id || user.role === "staff";
  }).map((cl) => {
    const item = itemMap.get(cl.itemId);
    const claimant = userMap.get(cl.claimantId);
    return {
      id: cl.id,
      itemId: cl.itemId,
      itemStatus: item.status,
      lostItemId: cl.lostItemId,
      lostItemTitle: cl.lostItemId ? itemMap.get(cl.lostItemId)?.title : null,
      claimantId: cl.claimantId,
      eligibleLostReports: cl.lostItemId ? [] : allItems.filter((report) => report.type === "LOST" && report.userId === cl.claimantId && report.status !== "RETURNED").map((report) => ({ id: report.id, title: report.title })),
      itemTitle: item.title,
      itemType: item.type,
      privateVerificationDetail: item.privateVerificationDetail || "(None provided)",
      claimantName: claimant?.name || "Student",
      claimantEmail: claimant?.email || "",
      claimantStudentId: claimant?.studentId || "",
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
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  const parsed = reviewClaimSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Invalid review decision." }, 400);
  const result = await db.transaction(async (tx) => {
    const [claim] = await tx.select().from(claims).where(eq6(claims.id, id));
    if (!claim) throw new HTTPException4(404, { message: "Claim not found." });
    const [item] = await tx.select().from(items).where(eq6(items.id, claim.itemId));
    if (!item) throw new HTTPException4(404, { message: "Item not found." });
    if (item.userId !== user.id && user.role !== "staff") throw new HTTPException4(403, { message: "Only the reporter or campus desk can review this claim." });
    if (claim.status === "COMPLETED" || item.status === "RETURNED") throw new HTTPException4(409, { message: "This handover is already completed." });
    if (claim.status === "REJECTED") {
      if (parsed.data.decision === "REJECTED") return { status: claim.status };
      throw new HTTPException4(409, { message: "A rejected claim cannot be approved. Submit a new claim." });
    }
    if (claim.status === "APPROVED" && parsed.data.decision === "REJECTED") throw new HTTPException4(409, { message: "An approved claim cannot be reversed through claim review." });
    const now = Date.now();
    let lostItemId = claim.lostItemId;
    let storedCode = null;
    if (parsed.data.decision === "APPROVED") {
      lostItemId ||= parsed.data.lostItemId || null;
      if (!lostItemId) throw new HTTPException4(400, { message: "Select the corresponding claimant-owned LOST report before approval." });
      if (claim.lostItemId && parsed.data.lostItemId && claim.lostItemId !== parsed.data.lostItemId) throw new HTTPException4(400, { message: "An existing report association cannot be changed." });
      const [lost] = await tx.select().from(items).where(eq6(items.id, lostItemId));
      if (!lost || lost.type !== "LOST" || lost.userId !== claim.claimantId || item.type !== "FOUND") throw new HTTPException4(400, { message: "The LOST and FOUND association is invalid." });
      if (lost.status === "RETURNED") throw new HTTPException4(409, { message: "The LOST report has already been resolved." });
      const winners = await tx.select().from(claims).where(and4(inArray2(claims.status, ["APPROVED", "COMPLETED"]), or3(eq6(claims.itemId, item.id), eq6(claims.lostItemId, lostItemId))));
      if (winners.some((winner) => winner.id !== id)) throw new HTTPException4(409, { message: "Another claim is already approved for one of these reports." });
      if (claim.status === "APPROVED" && !parsed.data.reissue) {
        if (!claim.lostItemId) {
          await tx.update(claims).set({ lostItemId }).where(eq6(claims.id, id));
          await updateReportState(tx, [item.id, lostItemId]);
        }
        return { status: claim.status };
      }
      if (claim.status === "APPROVED" && claim.handoverCodeExpiresAt && claim.handoverCodeExpiresAt > now && claim.handoverAttempts < MAX_CODE_ATTEMPTS) throw new HTTPException4(409, { message: "The pickup code is still active. Renew only an expired or locked code." });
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
    }).where(eq6(claims.id, id));
    await updateReportState(tx, [item.id, lostItemId]);
    const [claimant] = await tx.select({ id: users.id, email: users.email }).from(users).where(eq6(users.id, claim.claimantId));
    if (claimant) await tx.insert(notifications).values({
      id: `notif-${crypto6.randomUUID()}`,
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
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  const parsed = handoverSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Enter the 6-digit handover code." }, 400);
  const result = await db.transaction(async (tx) => {
    const [claim] = await tx.select().from(claims).where(eq6(claims.id, id));
    if (!claim) throw new HTTPException4(404, { message: "Claim not found." });
    const [item] = await tx.select().from(items).where(eq6(items.id, claim.itemId));
    if (!item) throw new HTTPException4(404, { message: "Item not found." });
    if (item.userId !== user.id && user.role !== "staff") throw new HTTPException4(403, { message: "Only the finder or campus desk can complete handover." });
    if (claim.status === "COMPLETED") return { ok: true };
    if (claim.status !== "APPROVED") throw new HTTPException4(409, { message: "This claim is not approved for pickup." });
    const now = Date.now();
    if (!claim.handoverCodeExpiresAt || claim.handoverCodeExpiresAt <= now) return { ok: false, status: 400, error: "The handover code has expired. Renew it before pickup." };
    if (claim.handoverAttempts >= MAX_CODE_ATTEMPTS) return { ok: false, status: 429, error: "The handover code is locked after five incorrect attempts. Renew it before pickup." };
    if (!matchesPickupCode(id, claim.handoverCode, parsed.data.handoverCode)) {
      await tx.update(claims).set({ handoverAttempts: claim.handoverAttempts + 1, updatedAt: now }).where(eq6(claims.id, id));
      return { ok: false, status: 400, error: "Invalid handover code." };
    }
    const [lost] = claim.lostItemId ? await tx.select().from(items).where(eq6(items.id, claim.lostItemId)) : [];
    if (!lost || lost.type !== "LOST" || lost.userId !== claim.claimantId || item.type !== "FOUND") throw new HTTPException4(409, { message: "Link the corresponding claimant-owned LOST report before handover." });
    if (item.status === "RETURNED" || lost.status === "RETURNED") throw new HTTPException4(409, { message: "One of these reports is already resolved." });
    const competing = await tx.select().from(claims).where(and4(eq6(claims.status, "PENDING"), or3(eq6(claims.itemId, item.id), eq6(claims.lostItemId, lost.id))));
    await tx.update(claims).set({ status: "COMPLETED", handoverCode: null, handoverCodeExpiresAt: null, updatedAt: now }).where(eq6(claims.id, id));
    await tx.update(items).set({ step: 4, status: "RETURNED" }).where(inArray2(items.id, [item.id, lost.id]));
    if (competing.length) {
      await tx.update(claims).set({
        status: "REJECTED",
        handoverCode: null,
        handoverCodeExpiresAt: null,
        reviewerNote: "Another ownership claim completed the handover.",
        updatedAt: now
      }).where(inArray2(claims.id, competing.map((other) => other.id)));
      await updateReportState(tx, competing.flatMap((other) => [other.itemId, other.lostItemId]));
      await tx.insert(notifications).values(competing.map((other) => ({
        id: `notif-${crypto6.randomUUID()}`,
        userId: other.claimantId,
        title: "Verification Claim Rejected",
        message: "An associated item was returned through another ownership claim.",
        itemId: other.itemId,
        read: false,
        createdAt: now
      })));
    }
    await tx.insert(notifications).values([.../* @__PURE__ */ new Set([claim.claimantId, item.userId])].map((userId) => ({
      id: `notif-${crypto6.randomUUID()}`,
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

// src/app.ts
var app = new Hono4();
app.onError((error, c) => {
  if (error instanceof HTTPException5) return c.json({ error: error.message }, error.status);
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
  return (upload ? formLimit : textLimit)(c, next);
});
var checking;
app.get("/api/health", async (c) => {
  checking ??= ensureDbReady().then(() => client.execute("SELECT 1")).then(() => true, () => false).finally(() => {
    checking = void 0;
  });
  let timer;
  try {
    const ready = await Promise.race([checking, new Promise((resolve) => {
      timer = setTimeout(() => resolve(false), IS_PRODUCTION ? 15e3 : 6e4);
    })]);
    if (!ready) return c.json({ ok: false }, 503);
    return c.json({ ok: true, aiProvider: getEmbeddingProvider().name, mail: isMailEnabled() ? "ready" : "disabled", maxPhotoBytes: config.maxPhotoBytes, timestamp: (/* @__PURE__ */ new Date()).toISOString() });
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
  if (filename !== path4.basename(filename) || !filename.endsWith(".jpg")) return c.notFound();
  const fullPath = path4.resolve("uploads/public", filename);
  if (!fs3.existsSync(fullPath)) return c.notFound();
  const { rows } = await client.execute("SELECT 1 FROM items WHERE public_image_url = ? LIMIT 1", [`/api/uploads/public/${filename}`]);
  if (!rows.length) return c.notFound();
  try {
    return c.body(fs3.readFileSync(fullPath), 200, { "Content-Type": "image/jpeg" });
  } catch (error) {
    if (error.code === "ENOENT") return c.notFound();
    throw error;
  }
});
app.route("/api/auth", authRoutes);
app.route("/api/items", itemRoutes);
app.route("/api/claims", claimRoutes);
var app_default = app;

// api/hono.ts
var hono_default = app_default;
export {
  hono_default as default
};
