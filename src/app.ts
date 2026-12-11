import fs from "node:fs";
import path from "node:path";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { bodyLimit } from "hono/body-limit";
import { config, IS_PRODUCTION } from "./config";
import { ensureDbReady } from "./db/init";
import { client } from "./db";
import { getEmbeddingProviderStatus } from "./ai/provider";
import { authRoutes } from "./routes/auth";
import { itemRoutes } from "./routes/items";
import { claimRoutes } from "./routes/claims";
import { notificationRoutes } from "./routes/notifications";
import { watchlistRoutes } from "./routes/watchlists";
import { uiRoutes } from "./routes/ui";
import { isMailEnabled } from "./services/email";

import { networkRoutes } from './network/routes';
import { ZodError } from 'zod';
const app = new Hono();

app.onError((error, c) => {
  if (error instanceof ZodError) return c.json({error:'Check the form fields and try again.'},400);
  if (error instanceof HTTPException) return c.json({ error: error.message }, error.status);
  const cause = (error as Error & { cause?: { code?: string; extendedCode?: string } }).cause;
  const code = cause?.code || (error as Error & { code?: string }).code;
  const extendedCode = cause?.extendedCode || (error as Error & { extendedCode?: string }).extendedCode;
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
    if ((origin !== undefined && origin !== config.appUrl) || c.req.header("Sec-Fetch-Site") === "cross-site") {
      return c.json({ error: "This request must come from the application." }, 403);
    }
  }
  await next();
});
const formLimit = bodyLimit({ maxSize: config.maxPhotoBytes + 128 * 1024, onError: (c) => c.json({ error: "Report upload is too large." }, 413) });
const textLimit = bodyLimit({ maxSize: 32 * 1024, onError: (c) => c.json({ error: "Request is too large." }, 413) });
app.use("/api/*", (c, next) => {
  const upload = /^multipart\/form-data\b/i.test(c.req.header("Content-Type") ?? "") && (
    (c.req.method === "POST" && /^\/api\/items\/?$/.test(c.req.path)) ||
    (c.req.method === "PATCH" && /^\/api\/items\/[^/]+$/.test(c.req.path))
  );
  if (c.req.method === 'POST' && c.req.path === '/api/network/reports') return bodyLimit({ maxSize: 8 * 1024 * 1024, onError: c => c.json({error:'Photo is too large.'},413) })(c,next);
  return (upload ? formLimit : textLimit)(c, next);
});

let checking: Promise<boolean> | undefined;
app.get("/api/health", async (c) => {
  // Coalesce probes so a stalled upstream cannot accumulate new DB queries.
  checking ??= ensureDbReady().then(() => client.execute("SELECT 1")).then(() => true, () => false).finally(() => { checking = undefined; });
  let timer: NodeJS.Timeout | undefined;
  try {
    const ready = await Promise.race([checking, new Promise<boolean>((resolve) => { timer = setTimeout(() => resolve(false), IS_PRODUCTION ? 15000 : 60000); })]);
    if (!ready) return c.json({ ok: false }, 503);
    const ai = getEmbeddingProviderStatus();
    return c.json({ ok: true, aiProvider: ai.provider, aiStatus: ai.status, mail: isMailEnabled() ? "ready" : "disabled", maxPhotoBytes: config.maxPhotoBytes, maxItemPhotos: config.maxItemPhotos, timestamp: new Date().toISOString() });
  } finally { clearTimeout(timer); }
});

// Ensure SQLite/libSQL tables & seed data are initialized before any API request
app.use("/api/*", async (_c, next) => {
  await ensureDbReady();
  await next();
});

// A staged or retired file can still exist on disk; only a committed public reference publishes it.
app.get("/api/uploads/public/:filename", async (c) => {
  const filename = c.req.param("filename");
  if (filename !== path.basename(filename) || !filename.endsWith(".jpg")) return c.notFound();
  const fullPath = path.resolve("uploads/public", filename);
  if (!fs.existsSync(fullPath)) return c.notFound();
  const url = `/api/uploads/public/${filename}`;
  const { rows } = await client.execute("SELECT 1 FROM items WHERE public_image_url = ? UNION ALL SELECT 1 FROM item_photos WHERE public_image_url = ? LIMIT 1", [url, url]);
  if (!rows.length) return c.notFound();
  try {
    return c.body(fs.readFileSync(fullPath), 200, { "Content-Type": "image/jpeg" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return c.notFound();
    throw error;
  }
});

app.route('/api/network', networkRoutes);
app.route("/api/auth", authRoutes);
app.route("/api/items", itemRoutes);
app.route("/api/claims", claimRoutes);
app.route("/api/notifications", notificationRoutes);
app.route("/api/watchlists", watchlistRoutes);
app.route('/api/ui', uiRoutes);
app.get('/index.html', c => c.redirect('/' + new URL(c.req.url).search));

export default app;
