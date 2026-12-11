import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { createClient } from "@libsql/client";

const require = createRequire(import.meta.url);
const loader = pathToFileURL(require.resolve("tsx")).href;
const initUrl = new URL("../src/db/init.ts", import.meta.url).href;
const dbUrl = new URL("../src/db/index.ts", import.meta.url).href;
const pickupUrl = new URL("../src/services/pickup-code.ts", import.meta.url).href;

async function legacyDatabase(root: string, status = "PENDING", ambiguous = false, conflicting = false) {
  const client = createClient({ url: pathToFileURL(path.join(root, "legacy.db")).href });
  try {
    await client.executeMultiple(`
      CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
        student_id TEXT NOT NULL DEFAULT '', password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'student', created_at INTEGER NOT NULL);
      CREATE TABLE items (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), title TEXT NOT NULL, type TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Wallet', zone TEXT NOT NULL DEFAULT 'AB4', location_detail TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT 'Legacy dummy wallet', private_verification_detail TEXT NOT NULL DEFAULT '',
        verify_prompt TEXT NOT NULL DEFAULT '', custody TEXT NOT NULL DEFAULT 'FINDER', sensitive INTEGER NOT NULL DEFAULT 0,
        public_image_url TEXT, private_image_url TEXT, visual_type TEXT NOT NULL DEFAULT 'wallet', embedding_json TEXT,
        step INTEGER NOT NULL DEFAULT 2, status TEXT NOT NULL DEFAULT 'OPEN', occurred_at INTEGER NOT NULL, created_at INTEGER NOT NULL);
      CREATE TABLE matches (id TEXT PRIMARY KEY, lost_item_id TEXT NOT NULL REFERENCES items(id), found_item_id TEXT NOT NULL REFERENCES items(id),
        score INTEGER NOT NULL, reasons_json TEXT NOT NULL, dismissed INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
      CREATE TABLE claims (id TEXT PRIMARY KEY, item_id TEXT NOT NULL REFERENCES items(id), claimant_id TEXT NOT NULL REFERENCES users(id),
        proof_text TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'PENDING', handover_code TEXT,
        reviewer_note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
    `);
    for (const id of ["owner", "finder", "other"]) {
      await client.execute({ sql: "INSERT INTO users (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)", args: [id, id, `${id}@example.test`, "dummy-hash-not-used-for-login", 100] });
    }
    for (const [id, userId, type] of [["F1", "finder", "FOUND"], ["L1", "owner", "LOST"], ...(ambiguous || conflicting ? [["L2", ambiguous ? "owner" : "other", "LOST"]] : [])]) {
      await client.execute({ sql: "INSERT INTO items (id, user_id, title, type, occurred_at, created_at) VALUES (?, ?, ?, ?, ?, ?)", args: [id, userId, `Legacy ${id}`, type, 100, 100] });
    }
    await client.execute("INSERT INTO matches VALUES ('M1', 'L1', 'F1', 90, '[]', 1, 100)");
    if (ambiguous || conflicting) await client.execute("INSERT INTO matches VALUES ('M2', 'L2', 'F1', 85, '[]', 0, 100)");
    await client.execute({ sql: "INSERT INTO claims (id, item_id, claimant_id, proof_text, status, handover_code, created_at, updated_at) VALUES ('C1', 'F1', 'owner', 'Legacy dummy private proof', ?, '123456', 100, 100)", args: [status] });
    if (conflicting) await client.execute("INSERT INTO claims (id, item_id, claimant_id, proof_text, status, handover_code, created_at, updated_at) VALUES ('C2', 'F1', 'other', 'Other legacy dummy proof', 'APPROVED', '654321', 100, 100)");
  } finally { client.close(); }
}

function migrate(root: string) {
  const script = `
    import { createHash } from 'node:crypto';
    const { ensureDbReady } = await import(${JSON.stringify(initUrl)});
    const { client } = await import(${JSON.stringify(dbUrl)});
    try {
      await ensureDbReady();
      const columns = (await client.execute('PRAGMA table_info(claims)')).rows.map(row => row.name);
      const itemColumns = (await client.execute('PRAGMA table_info(items)')).rows.map(row => row.name);
      const { handover_code: stored, ...claim } = (await client.execute("SELECT * FROM claims WHERE id = 'C1'")).rows[0];
      let pickup = null;
      if (stored !== null) {
        pickup = /^[0-9]{6}$/.test(stored) ? 'plaintext' : {
          original: (await import(${JSON.stringify(pickupUrl)})).openPickupCode(claim.id, stored) === '123456',
          fingerprint: createHash('sha256').update(stored).digest('hex'),
        };
      }
      const counts = {};
      for (const table of ['users', 'items', 'matches', 'claims']) counts[table] = Number((await client.execute('SELECT COUNT(*) AS count FROM ' + table)).rows[0].count);
      const dismissed = Number((await client.execute("SELECT dismissed FROM matches WHERE id = 'M1'")).rows[0].dismissed);
      const reports = (await client.execute('SELECT id, status, step FROM items ORDER BY id')).rows;
      const claims = (await client.execute('SELECT id, status FROM claims ORDER BY id')).rows;
      const readyVersion = (await client.execute("SELECT value FROM application_meta WHERE meta_key='schema_ready'")).rows[0]?.value;
      console.log(JSON.stringify({ columns, itemColumns, readyVersion, claim, pickup, counts, dismissed, reports, claims }));
    } finally { client.close(); }
  `;
  return spawnSync(process.execPath, ["--import", loader, "--input-type=module", "-e", script], {
    cwd: root, encoding: "utf8", timeout: 30000,
    env: { ...process.env, NODE_ENV: "test", JWT_SECRET: "isolated-migration-test-only", DATABASE_URL: "file:./legacy.db", DATABASE_AUTH_TOKEN: "", AI_PROVIDER: "lexical", STORAGE_MODE: "db", DOTENV_CONFIG_PATH: path.join(root, "missing-dotenv"), VERCEL: "" },
  });
}

async function removeFixture(root: string) {
  global.gc?.();
  await new Promise<void>((resolve) => setImmediate(resolve));
  // The parent runner removes the root after this worker releases its native handles.
  for (const entry of await fs.promises.readdir(root)) {
    await fs.promises.rm(path.join(root, entry), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

for (const status of ["PENDING", "APPROVED", "REJECTED"]) {
  test(`additive migration preserves and links an unambiguous legacy ${status} claim`, async () => {
    const root = fs.mkdtempSync(path.join(process.env.CAMPUSFIND_TEST_TMP || os.tmpdir(), "campusfind-migration-"));
    try {
      await legacyDatabase(root, status);
      const first = migrate(root);
      assert.equal(first.status, 0, first.stderr);
      const data = JSON.parse(first.stdout.trim());
      assert.ok(data.columns.includes("lost_item_id"));
      assert.ok(data.columns.includes("handover_code_expires_at"));
      assert.ok(data.columns.includes("handover_attempts"));
      assert.equal(data.claim.lost_item_id, "L1");
      assert.equal(data.claim.proof_text, "Legacy dummy private proof");
      assert.equal(data.claim.status, status);
      assert.equal(data.claim.handover_attempts, 0);
      assert.equal(data.dismissed, 1);
      assert.deepEqual(data.counts, { users: 3, items: 2, matches: 1, claims: 1 });
      if (status === "APPROVED") {
        assert.ok(data.pickup?.original, "the protected record must recover the original six digits");
        assert.ok(data.claim.handover_code_expires_at > Date.now());
      } else {
        assert.equal(data.pickup, null);
        assert.equal(data.claim.handover_code_expires_at, null);
      }
      const second = migrate(root);
      assert.equal(second.status, 0, second.stderr);
      assert.deepEqual(JSON.parse(second.stdout.trim()), data);
    } finally { await removeFixture(root); }
  });
}

test("migration protects an expired approval without extending its deadline or resetting attempts", async () => {
  const root = fs.mkdtempSync(path.join(process.env.CAMPUSFIND_TEST_TMP || os.tmpdir(), "campusfind-migration-"));
  try {
    await legacyDatabase(root, "APPROVED");
    const client = createClient({ url: pathToFileURL(path.join(root, "legacy.db")).href });
    try {
      await client.executeMultiple(`ALTER TABLE claims ADD COLUMN handover_code_expires_at INTEGER;
        ALTER TABLE claims ADD COLUMN handover_attempts INTEGER NOT NULL DEFAULT 0;
        UPDATE claims SET handover_code_expires_at = 100, handover_attempts = 5;`);
    } finally { client.close(); }
    const result = migrate(root);
    assert.equal(result.status, 0, result.stderr);
    const { claim, pickup } = JSON.parse(result.stdout.trim());
    assert.ok(pickup?.original, "renewal needs the protected previous code");
    assert.equal(claim.status, "APPROVED");
    assert.equal(claim.handover_code_expires_at, 100);
    assert.equal(claim.handover_attempts, 5);
    const modern = createClient({ url: pathToFileURL(path.join(root, "legacy.db")).href });
    try { await modern.execute("UPDATE claims SET handover_code_expires_at = NULL"); } finally { modern.close(); }
    const restart = migrate(root);
    assert.equal(restart.status, 0, restart.stderr);
    const after = JSON.parse(restart.stdout.trim());
    assert.equal(after.claim.handover_code_expires_at, null, "a missing deadline in a modern row already means expired");
    assert.deepEqual(after.pickup, pickup);
  } finally { await removeFixture(root); }
});

test("ready version 2 database receives additive public map columns", async () => {
  const root = fs.mkdtempSync(path.join(process.env.CAMPUSFIND_TEST_TMP || os.tmpdir(), "campusfind-migration-"));
  try {
    await legacyDatabase(root);
    const client = createClient({ url: pathToFileURL(path.join(root, "legacy.db")).href });
    try {
      await client.execute("CREATE TABLE application_meta (meta_key TEXT PRIMARY KEY, value TEXT NOT NULL)");
      await client.execute("INSERT INTO application_meta VALUES ('schema_ready','2')");
    } finally { client.close(); }
    const result = migrate(root);
    assert.equal(result.status, 0, result.stderr);
    const data = JSON.parse(result.stdout.trim());
    for (const column of ["map_latitude", "map_longitude", "map_precision", "map_radius_meters", "map_location_hidden"]) assert.ok(data.itemColumns.includes(column));
    assert.equal(data.readyVersion, "3");
    const restarted = migrate(root);
    assert.equal(restarted.status, 0, restarted.stderr);
    assert.deepEqual(JSON.parse(restarted.stdout.trim()).itemColumns, data.itemColumns);
  } finally { await removeFixture(root); }
});

test("a failed pickup-code write rolls back the legacy schema and claim changes together", async () => {
  const root = fs.mkdtempSync(path.join(process.env.CAMPUSFIND_TEST_TMP || os.tmpdir(), "campusfind-migration-"));
  try {
    await legacyDatabase(root, "APPROVED");
    const client = createClient({ url: pathToFileURL(path.join(root, "legacy.db")).href });
    try {
      await client.execute("CREATE TRIGGER fail_pickup BEFORE UPDATE OF handover_code ON claims BEGIN SELECT RAISE(ABORT, 'synthetic pickup write failure'); END");
      const result = migrate(root);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /synthetic pickup write failure/);
      assert.ok(!(await client.execute("PRAGMA table_info(claims)")).rows.some((row) => row.name === "lost_item_id"));
      assert.equal((await client.execute("SELECT COUNT(*) AS n FROM claims WHERE id = 'C1' AND status = 'APPROVED' AND handover_code = '123456'")).rows[0].n, 1);
    } finally { client.close(); }
  } finally { await removeFixture(root); }
});

test("migration never guesses between multiple claimant-owned LOST reports", async () => {
  const root = fs.mkdtempSync(path.join(process.env.CAMPUSFIND_TEST_TMP || os.tmpdir(), "campusfind-migration-"));
  try {
    await legacyDatabase(root, "PENDING", true);
    const result = migrate(root);
    assert.equal(result.status, 0, result.stderr);
    const data = JSON.parse(result.stdout.trim());
    assert.equal(data.claim.lost_item_id, null);
    assert.equal(data.claim.proof_text, "Legacy dummy private proof");
  } finally { await removeFixture(root); }
});

test("conflicting legacy approvals abort migration without deleting either claim", async () => {
  const root = fs.mkdtempSync(path.join(process.env.CAMPUSFIND_TEST_TMP || os.tmpdir(), "campusfind-migration-"));
  try {
    await legacyDatabase(root, "APPROVED", false, true);
    const result = migrate(root);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /conflicting approved claims/i);
    const client = createClient({ url: pathToFileURL(path.join(root, "legacy.db")).href });
    try {
      assert.equal(Number((await client.execute("SELECT COUNT(*) AS count FROM claims WHERE status = 'APPROVED'")).rows[0].count), 2);
      assert.ok(!(await client.execute("PRAGMA table_info(claims)")).rows.some((row) => row.name === "lost_item_id"));
    } finally { client.close(); }
  } finally { await removeFixture(root); }
});

test("completed legacy handovers resolve the LOST report and close colliding pending claims", async () => {
  const root = fs.mkdtempSync(path.join(process.env.CAMPUSFIND_TEST_TMP || os.tmpdir(), "campusfind-migration-"));
  try {
    await legacyDatabase(root, "COMPLETED");
    const client = createClient({ url: pathToFileURL(path.join(root, "legacy.db")).href });
    try {
      await client.executeMultiple(`
        UPDATE items SET status = 'RETURNED', step = 4 WHERE id = 'F1';
        INSERT INTO items (id, user_id, title, type, status, step, occurred_at, created_at) VALUES ('L2', 'other', 'Other legacy wallet', 'LOST', 'CLAIMED', 3, 100, 100);
        INSERT INTO matches VALUES ('M2', 'L2', 'F1', 85, '[]', 0, 100);
        INSERT INTO claims (id, item_id, claimant_id, proof_text, status, created_at, updated_at) VALUES ('C2', 'F1', 'other', 'Other pending legacy proof', 'PENDING', 100, 100);
      `);
    } finally { client.close(); }
    const result = migrate(root);
    assert.equal(result.status, 0, result.stderr);
    const data = JSON.parse(result.stdout.trim());
    assert.deepEqual(data.reports.find((row: any) => row.id === "L1"), { id: "L1", status: "RETURNED", step: 4 });
    assert.equal(data.claims.find((row: any) => row.id === "C2").status, "REJECTED");
    assert.deepEqual(data.reports.find((row: any) => row.id === "L2"), { id: "L2", status: "OPEN", step: 1 });
    assert.equal(data.claim.status, "COMPLETED");
    assert.equal(data.pickup, null);
    assert.equal(data.claim.handover_code_expires_at, null);
    assert.equal(data.claim.proof_text, "Legacy dummy private proof");
    assert.equal(data.counts.claims, 2);
    const second = migrate(root);
    assert.equal(second.status, 0, second.stderr);
    assert.deepEqual(JSON.parse(second.stdout.trim()), data);
  } finally { await removeFixture(root); }
});
