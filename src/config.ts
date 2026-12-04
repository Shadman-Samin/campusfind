import "dotenv/config";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const IS_VERCEL = Boolean(process.env.VERCEL);
const managedHost = IS_VERCEL || process.env.RENDER === "true";
const databaseUrl = process.env.DATABASE_URL || "file:./data/campusfind.db";
export const IS_PRODUCTION = process.env.ENV === "production" || process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production" || managedHost || !databaseUrl.startsWith("file:");
if (process.env.DEMO_MODE === 'true' && (IS_PRODUCTION || process.env.ENV === 'production' || process.env.VERCEL_ENV === 'production')) throw new Error('DEMO_MODE is prohibited in production.');
const jwtSecret = process.env.JWT_SECRET || "campusfind-dev-secret-change-in-prod";
const hexKey = /^[0-9a-f]{64}$/i;
const suppliedKey = process.env.HANDOVER_KEY;
const appUrl = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
const requestedStorage = (process.env.STORAGE_MODE || "auto").toLowerCase();
const storageMode = requestedStorage === "auto" ? (IS_PRODUCTION ? "db" : "disk") : requestedStorage;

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

const reportEditWindowHours = Number(process.env.REPORT_EDIT_WINDOW_HOURS ?? "3");
if (!Number.isInteger(reportEditWindowHours) || reportEditWindowHours < 0) {
  throw new Error("REPORT_EDIT_WINDOW_HOURS must be a non-negative integer.");
}
const smtpPort = Number(process.env.SMTP_PORT || 587);
if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
  throw new Error("SMTP_PORT must be a valid TCP port.");
}

export const config = {
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || (IS_PRODUCTION ? "0.0.0.0" : "127.0.0.1"),
  nodeEnv: process.env.NODE_ENV || "development",
  showcaseMode: IS_PRODUCTION && process.env.SHOWCASE_MODE === "true",
  demoAccountsEnabled: IS_PRODUCTION ? process.env.SHOWCASE_MODE === "true" : process.env.DEMO_MODE === "true",
  appUrl,
  jwtSecret,
  handoverKey: suppliedKey || createHash("sha256").update(`local-pickup:${jwtSecret}`).digest("hex"),
  databaseUrl,
  databaseAuthToken: process.env.DATABASE_AUTH_TOKEN || undefined,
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
    from: process.env.SMTP_FROM || "CampusFind Alerts <alerts@campusfind.edu>",
  },
};
