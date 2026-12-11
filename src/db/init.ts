import bcrypt from "bcryptjs";
import { createHmac } from "node:crypto";
import { and, count, eq, isNull, notInArray, or, sql } from "drizzle-orm";
import { client, db } from "./index";
import { items, matches, notifications, users } from "./schema";
import { buildItemText, computeMatch, getEmbedding } from "../ai/matcher";
import { config, IS_PRODUCTION } from "../config";
import { fixturePhoto } from "./fixture-photo";
import { refreshBundledDemoPhotos } from "./demo-media";
import { ensureSchemaVersion } from "./migrations";
import { ensureShowcaseAccounts } from "./showcase-accounts";

let schemaPromise: Promise<void> | null = null;
let seedPromise: Promise<void> | null = null;
let seedRequested = false;
let showcasePromise: Promise<void> | null = null;
const SCHEMA_READY_VERSION = "3";

async function schemaIsReady(): Promise<boolean> {
  let state;
  try {
    [state] = (await client.execute(`SELECT
      (SELECT value FROM application_meta WHERE meta_key = 'schema_ready') AS ready,
      EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'deployment_keys') AS has_deployment_keys`)).rows;
  } catch (error) {
    if (/no such table:\s*application_meta/i.test(String((error as Error).message))) return false;
    throw error;
  }
  if (String(state?.ready ?? "") !== SCHEMA_READY_VERSION) return false;
  const hasDeploymentKeys = Number(state.has_deployment_keys) === 1;
  if (!IS_PRODUCTION) {
    if (hasDeploymentKeys) throw new Error("Development refuses a production database. Select a separate local database.");
    return true;
  }
  // A database created locally may already have the schema marker. Let the
  // regular migration path pin the production key before taking the fast path.
  if (!hasDeploymentKeys) return false;
  const fingerprint = createHmac("sha256", Buffer.from(config.handoverKey, "hex")).update("campusfind:pickup-key:v1").digest("hex");
  const { rows } = await client.execute({
    sql: `SELECT
      EXISTS(SELECT 1 FROM users WHERE id IN ('usr-student','usr-finder','usr-desk','showcase-student','showcase-finder','showcase-desk')) AS has_demo,
      EXISTS(SELECT 1 FROM items WHERE public_image_url LIKE '/api/uploads/%' OR private_image_url LIKE '/api/uploads/%'
        UNION ALL SELECT 1 FROM item_photos WHERE public_image_url LIKE '/api/uploads/%' OR private_image_url LIKE '/api/uploads/%') AS has_disk_media,
      (SELECT fingerprint FROM deployment_keys WHERE purpose = 'pickup') AS fingerprint`,
    args: [],
  });
  const [checks] = rows;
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
    )`,
  ];

  await client.batch(statements.map((sql) => ({ sql })), "write");

  await ensureSchemaVersion(client, [
    {
      version: 1,
      statements: [
        "CREATE INDEX IF NOT EXISTS items_created_at_idx ON items(created_at)",
        "CREATE INDEX IF NOT EXISTS notifications_user_read_idx ON notifications(user_id, read, created_at)",
      ],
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
        )`,
      ],
    },
    {
      version: 3,
      statements: [
        "ALTER TABLE items ADD COLUMN map_latitude REAL",
        "ALTER TABLE items ADD COLUMN map_longitude REAL",
        "ALTER TABLE items ADD COLUMN map_precision TEXT",
        "ALTER TABLE items ADD COLUMN map_radius_meters INTEGER",
        "ALTER TABLE items ADD COLUMN map_location_hidden INTEGER NOT NULL DEFAULT 0",
      ],
    },
  ]);

  const tx = await client.transaction("write");
  try {
    if (IS_PRODUCTION) {
      const diskMedia = await tx.execute("SELECT 1 FROM items WHERE public_image_url LIKE '/api/uploads/%' OR private_image_url LIKE '/api/uploads/%' UNION ALL SELECT 1 FROM item_photos WHERE public_image_url LIKE '/api/uploads/%' OR private_image_url LIKE '/api/uploads/%' LIMIT 1");
      if (diskMedia.rows.length) throw new Error("Production database contains disk-backed media. Migrate both image variants before cutover.");
      // Pin the first writer's key even when no pickup has been issued yet.
      const fingerprint = createHmac("sha256", Buffer.from(config.handoverKey, "hex")).update("campusfind:pickup-key:v1").digest("hex");
      await tx.execute("CREATE TABLE IF NOT EXISTS deployment_keys (purpose TEXT PRIMARY KEY, fingerprint TEXT NOT NULL)");
      await tx.execute({ sql: "INSERT INTO deployment_keys VALUES ('pickup', ?) ON CONFLICT(purpose) DO NOTHING", args: [fingerprint] });
      const stored = await tx.execute("SELECT fingerprint FROM deployment_keys WHERE purpose = 'pickup'");
      if (stored.rows[0]?.fingerprint !== fingerprint) throw new Error("HANDOVER_KEY does not match this production database.");
    }
    const foundConflicts = await tx.execute("SELECT item_id FROM claims WHERE status IN ('APPROVED', 'COMPLETED') GROUP BY item_id HAVING COUNT(*) > 1");
    if (foundConflicts.rows.length) throw new Error("Conflicting approved claims exist. Resolve them before migrating; no winner was selected automatically.");

    const columns = new Set((await tx.execute("PRAGMA table_info(claims)")).rows.map((row) => String(row.name)));
    for (const [name, definition] of [
      ["lost_item_id", "TEXT REFERENCES items(id)"],
      ["handover_code_expires_at", "INTEGER"],
      ["handover_attempts", "INTEGER NOT NULL DEFAULT 0"],
    ]) {
      if (!columns.has(name)) await tx.execute(`ALTER TABLE claims ADD COLUMN ${name} ${definition}`);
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

    // Legacy claims have no pair ID: link only an unambiguous, claimant-owned match.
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

    // Repair historical handovers that returned only the FOUND half of a known pair.
    const completedPairs = await tx.execute(`SELECT c.item_id, c.lost_item_id FROM claims c
      JOIN items f ON f.id = c.item_id JOIN items l ON l.id = c.lost_item_id
      WHERE c.status = 'COMPLETED' AND f.type = 'FOUND' AND l.type = 'LOST' AND l.user_id = c.claimant_id
      AND (f.status <> 'RETURNED' OR l.status <> 'RETURNED')`);
    const completedIds = [...new Set(completedPairs.rows.flatMap((row) => [String(row.item_id), String(row.lost_item_id)]))];
    if (completedIds.length) {
      const placeholders = completedIds.map(() => "?").join(",");
      const cancelled = await tx.execute({
        sql: `SELECT item_id, lost_item_id FROM claims WHERE status = 'PENDING' AND (item_id IN (${placeholders}) OR lost_item_id IN (${placeholders}))`,
        args: [...completedIds, ...completedIds],
      });
      await tx.execute({ sql: `UPDATE items SET status = 'RETURNED', step = 4 WHERE id IN (${placeholders})`, args: completedIds });
      await tx.execute({
        sql: `UPDATE claims SET status = 'REJECTED', handover_code = NULL, handover_code_expires_at = NULL, reviewer_note = 'An associated legacy handover was completed.', updated_at = ?
          WHERE status = 'PENDING' AND (item_id IN (${placeholders}) OR lost_item_id IN (${placeholders}))`,
        args: [Date.now(), ...completedIds, ...completedIds],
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
    if (!columns.has("handover_code_expires_at")) {
      await tx.execute({ sql: "UPDATE claims SET handover_code_expires_at = ? WHERE status = 'APPROVED' AND handover_code IS NOT NULL", args: [Date.now() + 24 * 3600 * 1000] });
    }
    // Keep even expired or locked approvals recoverable so renewal cannot repeat their digits.
    const approvals = await tx.execute("SELECT id, handover_code FROM claims WHERE status = 'APPROVED' AND handover_code IS NOT NULL");
    if (approvals.rows.length) {
      const { sealPickupCode, openPickupCode } = await import("../services/pickup-code");
      for (const row of approvals.rows) {
        const code = String(row.handover_code);
        if (/^\d{6}$/.test(code)) {
          await tx.execute({ sql: "UPDATE claims SET handover_code = ? WHERE id = ?", args: [sealPickupCode(String(row.id), code), row.id] });
        } else {
          try { openPickupCode(String(row.id), code); }
          catch { throw new Error("Cannot read an approved pickup record. Check HANDOVER_KEY against the database backup."); }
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
      args: [SCHEMA_READY_VERSION],
    });
    await tx.commit();
  } catch (error) {
    await tx.rollback();
    throw error;
  }
}

function ordinaryReports(now: number) {
  const hour = 3600 * 1000;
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
      description:
        "Found near the 2nd floor elevator lobby in Knowledge Tower with a blue lanyard. Personal details and photo are automatically masked until ownership is verified.",
      privateVerificationDetail: "Last 3 digits: 892, Dept: CSE, Name: Tanvir Ahmed",
      verifyPrompt: "Enter the last 3 digits of your Student ID and your department name.",
      custody: "DESK",
      sensitive: true,
      visualType: "id-card",
      step: 1,
      status: "OPEN",
      occurredAt: now - 35 * 60 * 1000,
      createdAt: now - 35 * 60 * 1000,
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
      description:
        "Found on the back desk after the 11:30 AM Algorithms lecture in AB4 Room 504. Textured matte black protective shell with both white earbuds inside.",
      privateVerificationDetail: "Small penguin sticker inside lid, Bluetooth name: Samin AirPods",
      verifyPrompt: "Describe the sticker or distinguishing mark inside the lid, or share the Bluetooth device name.",
      custody: "FINDER",
      sensitive: false,
      visualType: "airpods",
      step: 2,
      status: "OPEN",
      occurredAt: now - 90 * 60 * 1000,
      createdAt: now - 90 * 60 * 1000,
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
      description:
        "Lost my wireless earbuds case after class in AB4 5th floor. The earbuds are white; the case has a textured matte black cover.",
      privateVerificationDetail: "Small penguin sticker inside lid",
      verifyPrompt: "Confirm any distinguishing mark on the case.",
      custody: "FINDER",
      sensitive: false,
      visualType: "airpods",
      step: 2,
      status: "OPEN",
      occurredAt: now - 2 * hour,
      createdAt: now - 2 * hour,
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
      description:
        "Found a brown leather wallet on a table near the south counter of the Main Cafeteria. Contains some cash and university cards.",
      privateVerificationDetail: "Contains a Dutch-Bangla Nexus card and a metro rail Rapid Pass",
      verifyPrompt: "Mention one card name or specific item kept inside the wallet (English or Bangla).",
      custody: "DESK",
      sensitive: false,
      visualType: "wallet",
      step: 2,
      status: "OPEN",
      occurredAt: now - 3 * hour,
      createdAt: now - 3 * hour,
    },
    {
      id: "CF-1044",
      photo: "wallet-back",
      userId: "usr-student",
      title: "বাদামী চামড়ার মানিব্যাগ হারিয়েছে",
      type: "LOST",
      category: "Wallet",
      zone: "Cafeteria",
      locationDetail: "Main Cafeteria",
      description:
        "দুপুরে ক্যাফেটেরিয়ায় খেতে গিয়ে আমার বাদামী চামড়ার মানিব্যাগটি হারিয়ে ফেলেছি। ভেতরে কার্ড আছে।",
      privateVerificationDetail: "Dutch-Bangla card and Rapid Pass inside",
      verifyPrompt: "ভেতরের কোনো কার্ডের নাম বলুন।",
      custody: "FINDER",
      sensitive: false,
      visualType: "wallet",
      step: 2,
      status: "OPEN",
      occurredAt: now - 4 * hour,
      createdAt: now - 4 * hour,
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
      description:
        "Classic black resin Casio F-91W digital watch left beside workstation #14 in the Innovation Lab.",
      privateVerificationDetail: "Small diagonal scratch near the top-right corner of the glass",
      verifyPrompt: "Describe any scratch on the glass or the exact strap notch wear.",
      custody: "FINDER",
      sensitive: false,
      visualType: "watch",
      step: 1,
      status: "OPEN",
      occurredAt: now - 5 * hour,
      createdAt: now - 5 * hour,
    },
    {
      id: "CF-1038",
      photo: "bike-key",
      userId: "usr-student",
      title: "Bike Key with Blue Metal Tag",
      type: "LOST",
      category: "Keys",
      zone: "Transport / Bus",
      locationDetail: "Transport Bay · Bus #4",
      description:
        "Dropped while boarding Bus #4 at the main Transport Bay. Single motorcycle key attached to an anodized blue metal tag.",
      privateVerificationDetail: "Yamaha logo engraved on the blue tag",
      verifyPrompt: "What brand name or text is printed on the blue metal tag?",
      custody: "FINDER",
      sensitive: false,
      visualType: "keys",
      step: 1,
      status: "OPEN",
      occurredAt: now - 6 * hour,
      createdAt: now - 6 * hour,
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
      description:
        "Dark grey Anker PowerCore 10,000mAh found plugged into a study desk outlet on the quiet reading floor.",
      privateVerificationDetail: "Short braided red USB-C cable attached",
      verifyPrompt: "Was a cable attached to it? If yes, specify the cable color and connector type.",
      custody: "DESK",
      sensitive: false,
      visualType: "powerbank",
      step: 1,
      status: "OPEN",
      occurredAt: now - 24 * hour,
      createdAt: now - 24 * hour,
    },
    {
      id: "CF-1045",
      photo: "casio-f91w",
      userId: "usr-finder",
      title: "Black Digital Watch at Uttara Center",
      type: "FOUND",
      category: "Accessories",
      zone: "Uttara Center Metro Area · Concourse",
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
      createdAt: now - 8 * hour,
    },
    {
      id: "CF-1046",
      photo: "travel-wallet",
      userId: "usr-finder",
      title: "Grey Zip Wallet at Bashundhara City",
      type: "FOUND",
      category: "Wallet",
      zone: "Bashundhara City · Information desks",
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
      createdAt: now - 6 * hour,
    },
    {
      id: "CF-1047",
      photo: "keys-on-ring",
      userId: "usr-desk",
      title: "Small Key Set at Dhaka Medical College Hospital",
      type: "FOUND",
      category: "Keys",
      zone: "Dhaka Medical College Hospital · Outpatient public area",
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
      createdAt: now - 5 * hour,
    },
    {
      id: "CF-1048",
      photo: "backpack",
      userId: "usr-finder",
      title: "Sage-green Canvas Backpack at Farmgate",
      type: "FOUND",
      category: "Backpack",
      zone: "Farmgate Metro Station · Concourse",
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
      createdAt: now - 7 * hour,
    },
    {
      id: "CF-1049",
      photo: "light-powerbank",
      userId: "usr-desk",
      title: "Anker PowerCore at Agargaon Metro Station",
      type: "FOUND",
      category: "Electronics",
      zone: "Agargaon Metro Station · Concourse",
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
      createdAt: now - 4 * hour,
    },
  ];
}

export async function seedIfEmpty() {
  if (IS_PRODUCTION) throw new Error("Demo seeding is disabled in production.");
  const [{ value: userCount }] = await db.select({ value: count() }).from(users);
  if (userCount > 0) return;

  const now = Date.now();
  const hour = 3600 * 1000;
  // Finish loading all assets before inserting the first demo account.
  const seedItems = await Promise.all(ordinaryReports(now).map(async ({ photo, ...item }) => ({
    ...item, ...await fixturePhoto(photo, item.sensitive),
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
      createdAt: now - 48 * hour,
    },
    {
      id: "usr-finder",
      name: "Nusrat Jahan",
      email: "finder@diu.edu.bd",
      studentId: "251-35-418",
      passwordHash: demoHash,
      role: "student",
      createdAt: now - 48 * hour,
    },
    {
      id: "usr-desk",
      name: "Campus Security Desk",
      email: "desk@diu.edu.bd",
      studentId: "STAFF-01",
      passwordHash: demoHash,
      role: "staff",
      createdAt: now - 48 * hour,
    },
  ]);

  const insertedItems: Array<typeof seedItems[number] & { embedding: number[] | null }> = [];
  for (const item of seedItems) {
    const embedding = await getEmbedding(buildItemText(item));
    const storedItem = {
      ...item,
      privateLocationDetail: item.locationDetail,
      embeddingJson: embedding ? JSON.stringify(embedding) : null,
    };
    await db.insert(items).values(storedItem);
    insertedItems.push({ ...storedItem, embedding });
  }

  // Generate initial cross-type AI matches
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
          createdAt: now - 15 * 60 * 1000,
        });
      }
    }
  }

  await db.insert(notifications).values([
    {
      id: "notif-1",
      userId: "usr-student",
      title: "High-Confidence AI Match Found",
      message: "Your lost report 'বাদামী চামড়ার মানিব্যাগ হারিয়েছে' matched 'Brown Leather Wallet' in Cafeteria.",
      itemId: "CF-1040",
      read: false,
      createdAt: now - 20 * 60 * 1000,
    },
  ]);
}

// Explicit CLI operation only. Never migrate, seed, reset workflow state, or replace a photo.
export async function addMissingDemoPhotos() {
  if (IS_PRODUCTION) throw new Error("Demo photos cannot be added in production.");
  const fixtures = ordinaryReports(0);
  return db.transaction(async (tx) => {
    if ((await tx.all(sql`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'deployment_keys'`)).length) {
      throw new Error("Not an ordinary demo database.");
    }
    const accounts = await tx.select({ id: users.id, email: users.email }).from(users).limit(4);
    const extra = await tx.select({ id: items.id }).from(items).where(notInArray(items.id, fixtures.map((f) => f.id))).limit(1);
    if (extra.length || accounts.length !== 3 || !["student", "finder", "desk"].every((key) => accounts.some((u) => u.id === `usr-${key}` && u.email === `${key}@diu.edu.bd`))) {
      throw new Error("Not an ordinary demo database.");
    }
    let updated = 0;
    for (const f of fixtures) {
      const untouched = and(eq(items.id, f.id), eq(items.userId, f.userId), eq(items.type, f.type),
        eq(items.category, f.category), eq(items.sensitive, f.sensitive), eq(items.visualType, f.visualType),
         eq(items.zone, f.zone), or(eq(items.privateLocationDetail, f.locationDetail), eq(items.locationDetail, f.locationDetail)), eq(items.updatedAt, 0),
        isNull(items.publicImageUrl), isNull(items.privateImageUrl));
      const [row] = await tx.select({ title: items.title, description: items.description }).from(items).where(untouched);
      if (!row) continue;
      const original = (f.id === "CF-1043" && row.title === "Black Wireless Earbuds" && row.description === "Lost my black wireless earbuds case after class in AB4 5th floor. Has a matte silicone cover.") ||
        (f.id === "CF-1041" && row.title === f.title && row.description === "Found on the back desk after the 11:30 AM Algorithms lecture in AB4 Room 504. Silicone matte black protective shell with both earbuds inside.");
      if (!original && (row.title !== f.title || row.description !== f.description)) continue;
      const result = await tx.update(items).set(await fixturePhoto(f.photo, f.sensitive)).where(untouched);
      updated += result.rowsAffected;
    }
    return updated;
  });
}

/**
 * Initializes the database. Pass `false` to create/migrate the schema only
 * (used by the fresh-database showcase) without inserting the default demo set.
 */
export async function ensureDbReady(seedDefault = !IS_PRODUCTION && process.env.DEMO_MODE === 'true') {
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
