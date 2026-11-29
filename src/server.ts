import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import app from "./app";
import { config, IS_PRODUCTION } from "./config";
import { client } from "./db";
import { ensureDbReady } from "./db/init";
import { getEmbeddingProvider } from "./ai/provider";
import { isMailEnabled } from "./services/email";

// Serve frontend static assets from ./public when running as a Node.js server
app.use("/*", serveStatic({ root: "./public" }));

async function main() {
  await ensureDbReady();
  const server = serve(
    {
      fetch: app.fetch,
      port: config.port,
      hostname: config.host,
    },
    (info) => {
      console.log(`CampusFind running at http://${info.address}:${info.port}`);
      console.log(`AI Engine: ${getEmbeddingProvider().name} | Storage: ${config.storageMode} | Email: ${isMailEnabled() ? "enabled" : "in-app only"}`);
      if (!IS_PRODUCTION && process.env.DEMO_MODE === "true") console.log("Local demo accounts enabled.");
    }
  );
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => server.close(() => client.close()));
}

main().catch(() => {
  console.error("CampusFind startup failed. Check database access, migrations, the matching HANDOVER_KEY, and that production is not pointed at a demo database.");
  process.exit(1);
});
