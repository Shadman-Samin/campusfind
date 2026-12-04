import bcrypt from "bcryptjs";
import { config } from "../config";
import { client } from "./index";

export const DEMO_EMAILS = ["student@diu.edu.bd", "finder@diu.edu.bd", "desk@diu.edu.bd"];

export async function ensureShowcaseAccounts() {
  if (!config.showcaseMode) throw new Error("SHOWCASE_MODE must be enabled to provision showcase accounts.");
  const passwordHash = await bcrypt.hash("demo1234", 10);
  const now = Date.now();
  // Insert only: a cold start must never reset a password, role, or existing workflow.
  await client.batch([
    ["student", "Shadman Samin", "251-35-536", "student"],
    ["finder", "Nusrat Jahan", "251-35-418", "student"],
    ["desk", "Campus Security Desk", "STAFF-01", "staff"],
  ].map(([key, name, studentId, role]) => ({
    sql: "INSERT OR IGNORE INTO users (id, name, email, student_id, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    args: [`pub-demo-${key}`, name, `${key}@diu.edu.bd`, studentId, passwordHash, role, now],
  })), "write");
}
