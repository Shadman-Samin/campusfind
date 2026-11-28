import { createHmac } from "node:crypto";
import { client } from "../db";
import { config } from "../config";

const WINDOW_MS = 15 * 60 * 1000;

// One shared, atomic budget per window, including across restarts and replicas.
export async function takeAuthSlot(scope: string, subject: string, max: number, now = Date.now()): Promise<number> {
  const bucket = createHmac("sha256", config.jwtSecret).update(`${scope}\0${subject}`).digest("hex");
  const expiresAt = now - now % WINDOW_MS + WINDOW_MS;
  const [, slot] = await client.batch([
    { sql: "DELETE FROM auth_limits WHERE expires_at <= ?", args: [now] },
    { sql: `INSERT INTO auth_limits (bucket, expires_at, attempts) VALUES (?, ?, 1)
        ON CONFLICT(bucket) DO UPDATE SET attempts = attempts + 1 WHERE attempts < ? RETURNING attempts`, args: [bucket, expiresAt, max] },
  ], "write");
  return slot.rows.length ? 0 : Math.ceil((expiresAt - now) / 1000);
}
