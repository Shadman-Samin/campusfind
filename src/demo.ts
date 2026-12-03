import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

async function main() {
  if (process.env.NODE_ENV === 'production' || process.env.ENV === 'production' || process.env.VERCEL_ENV === 'production' || process.env.VERCEL || process.env.RENDER === 'true') throw new Error('Demo cannot run in production.');
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--prepare-only")) {
    console.error("Usage: tsx src/demo.ts [--prepare-only]");
    process.exitCode = 1;
    return;
  }
  const port = Number(process.env.CAMPUSFIND_DEMO_PORT || 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535 || port === 3000) {
    console.error("CAMPUSFIND_DEMO_PORT must be an integer from 1 to 65535, excluding the real server port 3000.");
    process.exitCode = 1;
    return;
  }
  const workspace = fileURLToPath(new URL("../", import.meta.url));
  const parent = path.resolve(process.env.CAMPUSFIND_TEST_TMP || os.tmpdir());
  fs.mkdirSync(parent, { recursive: true });
  if (!fs.statSync(parent).isDirectory()) throw new Error("Invalid demo temporary directory.");
  const directory = fs.mkdtempSync(path.join(parent, "campusfind-demo-"));
  const databasePath = path.join(directory, "showcase.db");
  // Exclusive creation prevents a pre-existing target from ever being reused.
  fs.closeSync(fs.openSync(databasePath, "wx", 0o600));
  const databaseUrl = pathToFileURL(databasePath).href;
  Object.assign(process.env, {
    DEMO_MODE: 'true', DATABASE_URL: databaseUrl, STORAGE_MODE: "db", JWT_SECRET: crypto.randomBytes(32).toString("hex"), HANDOVER_KEY: crypto.randomBytes(32).toString("hex"),
    DOTENV_CONFIG_PATH: path.join(directory, "missing-dotenv-config"), DATABASE_AUTH_TOKEN: "",
    SMTP_HOST: "", SMTP_PORT: "", SMTP_USER: "", SMTP_PASS: "", SMTP_FROM: "",
    GEMINI_API_KEY: "", OPENAI_API_KEY: "", VERCEL: "", RENDER: "", ALLOWED_EMAIL_DOMAIN: "",
    NODE_ENV: "development", PORT: String(port), APP_URL: `http://localhost:${port}`,
    AI_PROVIDER: process.env.AI_PROVIDER?.toLowerCase() === "local" ? "local" : "lexical",
  });
  process.chdir(workspace);
  const { client } = await import("./db");
  let serving = false;
  try {
    const { ensureDbReady } = await import("./db/init");
    await ensureDbReady(false);
    const { seedShowcase } = await import("./db/showcase");
    const result = await seedShowcase();
    const { config } = await import("./config");
    const { getEmbeddingProvider } = await import("./ai/provider");
    console.log(JSON.stringify({ databasePath, databaseUrl, port, ...result, storageMode: config.storageMode, aiProvider: getEmbeddingProvider().name }));
    if (args.includes("--prepare-only")) return;

    const { default: app } = await import("./app");
    const { serve } = await import("@hono/node-server");
    const { serveStatic } = await import("@hono/node-server/serve-static");
    app.use("/*", serveStatic({ root: "./public" }));
    const server = serve({ fetch: app.fetch, hostname: "127.0.0.1", port }, (info) => {
      console.log(`CampusFind fresh showcase: http://localhost:${info.port}/#home`);
      console.log("Demo accounts (password: demo1234): student@diu.edu.bd | finder@diu.edu.bd | desk@diu.edu.bd");
    });
    serving = true;
    server.once("close", () => client.close());
    server.once("error", () => {
      console.error("CampusFind demo could not listen on CAMPUSFIND_DEMO_PORT; no existing server was changed.");
      client.close();
      process.exitCode = 1;
    });
    for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => server.close());
  } finally {
    if (!serving) client.close();
  }
}

await main().catch((error: unknown) => {
  if ((error as { code?: string })?.code === "SHOWCASE_NOT_EMPTY") {
    console.error("Showcase requires a fresh, empty database. Check that ensureDbReady(false) skips the original seed; no existing data was reset.");
  } else {
    // SQL/native error messages can contain private insert parameters.
    console.error("CampusFind demo preparation failed. Check the temporary directory and schema-only ensureDbReady(false) hook; no existing data was reset.");
  }
  process.exitCode = 1;
});
