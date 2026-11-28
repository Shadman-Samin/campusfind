import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { config } from "../config";
import * as schema from "./schema";

if (config.databaseUrl.startsWith("file:")) {
  const filePath = config.databaseUrl.startsWith("file://") ? fileURLToPath(config.databaseUrl) : config.databaseUrl.slice(5);
  const dir = path.dirname(filePath);
  if (dir && dir !== "." && !fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export const client = createClient({
  url: config.databaseUrl,
  authToken: config.databaseAuthToken,
});

export const db = drizzle(client, { schema });
