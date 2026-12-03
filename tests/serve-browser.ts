import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";

const workspace = fileURLToPath(new URL("../", import.meta.url));
const root = fs.mkdtempSync(path.join(process.env.CAMPUSFIND_TEST_TMP || os.tmpdir(), "campusfind-browser-"));
process.chdir(root);
process.env.DATABASE_URL = "file:./browser.db";
process.env.AI_PROVIDER = process.env.CAMPUSFIND_BROWSER_AI || "lexical";
process.env.STORAGE_MODE = "db";
process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
process.env.HANDOVER_KEY = crypto.randomBytes(32).toString("hex");
process.env.NODE_ENV = "test";
process.env.DEMO_MODE = 'true';
process.env.DATABASE_AUTH_TOKEN = "";
process.env.SMTP_HOST = "";
process.env.GEMINI_API_KEY = "";
process.env.OPENAI_API_KEY = "";
process.env.ALLOWED_EMAIL_DOMAIN = "";
process.env.DOTENV_CONFIG_PATH = path.join(root, "missing-dotenv");
delete process.env.VERCEL;
delete process.env.RENDER;

if (process.env.CAMPUSFIND_BROWSER_AI !== 'local') {
 const originalFetch=globalThis.fetch;
 globalThis.fetch=((input: any,init: any)=>{const u=new URL(typeof input==='string'||input instanceof URL?String(input):input.url);if(!['127.0.0.1','localhost','[::1]'].includes(u.hostname))throw new Error('Outbound internet blocked in browser verification');return originalFetch(input,init);}) as typeof fetch;
}
const { default: app } = await import("../src/app");
const { ensureDbReady } = await import("../src/db/init");
const { client } = await import("../src/db");
await ensureDbReady(false);
const { seedShowcase } = await import("../src/db/showcase");
await seedShowcase();
// These diagnostic routes exist only in this disposable, loopback-bound test server.
app.get("/__test__/snapshot", async (c) => {
  const reports = (await client.execute("SELECT embedding_json FROM items")).rows;
  const vectors = reports.map((row) => row.embedding_json ? JSON.parse(String(row.embedding_json)) : null).filter(Array.isArray);
  return c.json({ reports: reports.length, embeddedReports: vectors.length,
    dimensions: [...new Set(vectors.map((vector) => vector.length))],
    finite: vectors.every((vector) => vector.length > 0 && vector.every((value: unknown) => typeof value === "number" && Number.isFinite(value))),
    nonZero: vectors.every((vector) => vector.some((value: unknown) => typeof value === "number" && value !== 0)),
  });
});
app.post("/__test__/shutdown", (c) => {
  setImmediate(() => {
    server.close(async () => {
      client.close();
      process.chdir(workspace);
      global.gc?.();
      await new Promise<void>((resolve) => setImmediate(resolve));
      for (const entry of await fs.promises.readdir(root)) {
        await fs.promises.rm(path.join(root, entry), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      }
      console.log(`Disposable test server stopped: ${root}`);
      process.exit(0);
    });
    server.closeIdleConnections();
  });
  return c.json({ ok: true });
});
app.use("/*", serveStatic({ root: path.join(workspace, "public") }));
const port = Number(process.env.CAMPUSFIND_TEST_PORT || 3100);
const server = serve({ fetch: app.fetch, hostname: "127.0.0.1", port }, () => {
  console.log(JSON.stringify({ url: `http://127.0.0.1:${port}`, databaseRoot: root, provider: process.env.AI_PROVIDER }));
});
