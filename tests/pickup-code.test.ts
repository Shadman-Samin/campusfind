import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test, type TestContext } from "node:test";
import { format } from "node:util";
import nodemailer from "nodemailer";

const root = fs.mkdtempSync(path.join(process.env.CAMPUSFIND_TEST_TMP || os.tmpdir(), "campusfind-pickup-"));
const cwd = process.cwd();
process.chdir(root);
Object.assign(process.env, {
  DATABASE_URL: "file:./fixture.db", DOTENV_CONFIG_PATH: path.join(root, "missing-dotenv"),
  NODE_ENV: "test", JWT_SECRET: "isolated-pickup-test-only", AI_PROVIDER: "lexical", STORAGE_MODE: "db",
  DATABASE_AUTH_TOKEN: "", VERCEL: "", SMTP_HOST: "", SMTP_USER: "", SMTP_PASS: "",
});
const { client } = await import("../src/db");
const { config } = await import("../src/config");
const { sendAlertEmail } = await import("../src/services/email");
const { default: app } = await import("../src/app");
const transport = nodemailer.createTransport({ jsonTransport: true });
after(() => { client.close(); process.chdir(cwd); });

function captureLogs(t: TestContext) {
  const logs: string[] = [];
  for (const level of ["log", "warn", "error", "info"] as const) {
    t.mock.method(console, level, (...values: unknown[]) => { logs.push(format(...values)); });
  }
  return logs;
}

function offlineSmtp(t: TestContext) {
  t.mock.method(nodemailer, "createTransport", () => transport);
  Object.assign(config.smtp, { host: "offline.invalid", user: "fixture", pass: "fixture" });
  t.after(() => { Object.assign(config.smtp, { host: "", user: "", pass: "" }); });
}

test("the same digits get fresh, claim-bound envelopes", async () => {
  const { sealPickupCode, openPickupCode } = await import("../src/services/pickup-code");
  const first = sealPickupCode("fixture-a", "012345");
  const second = sealPickupCode("fixture-a", "012345");
  assert.ok(first !== second && first.startsWith("v1:"));
  assert.ok(openPickupCode("fixture-a", first) === "012345");
  assert.ok(openPickupCode("fixture-a", second) === "012345");
  assert.throws(() => openPickupCode("fixture-b", first));
  assert.throws(() => openPickupCode("fixture-a", "012345"));
});

test("disabled mail does not log the recipient, subject or body", async (t) => {
  const logs = captureLogs(t);
  await sendAlertEmail("private-recipient@example.test", "private-subject", "private-body");
  assert.ok(!logs.some((line) => /private-recipient|private-subject|private-body/.test(line)), "mail contents reached the fallback log");
});

test("failed mail does not log private transport diagnostics", async (t) => {
  const logs = captureLogs(t);
  offlineSmtp(t);
  const deliver = t.mock.method(transport, "sendMail", async () => { throw new Error("private-transport-detail"); });
  await sendAlertEmail("private-recipient@example.test", "private-subject", "private-body");
  assert.equal(deliver.mock.callCount(), 1);
  assert.ok(!logs.some((line) => line.includes("private-")), "mail or transport details entered logs");
});

test("approvals and renewals only deliver pickup digits to the active claimant", async (t) => {
  offlineSmtp(t);
  const deliver = t.mock.method(transport, "sendMail", async () => ({}));

  async function login(email: string) {
    const result = await app.request("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "demo1234" }) });
    assert.equal(result.status, 200);
    return result.headers.get("set-cookie")!.split(";")[0];
  }
  async function request(url: string, cookie: string, method = "GET", body?: unknown, status = 200) {
    const result = await app.request(`/api/claims${url}`, { method, headers: { Cookie: cookie, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    assert.equal(result.status, status);
    return await result.json() as any;
  }
  const student = await login("student@diu.edu.bd");
  const finder = await login("finder@diu.edu.bd");
  await client.execute("UPDATE items SET title = 'Report with a six-digit identifier 812345' WHERE id = 'CF-1041'");
  const { claimId } = await request("", student, "POST", { itemId: "CF-1041", lostItemId: "CF-1043", proofText: "private ownership marker" }, 201);
  const activity = async () => (await request("/my-activity", student)).outgoingClaims.find((row: { id: string }) => row.id === claimId);
  const stored = async () => (await client.execute({ sql: "SELECT handover_code FROM claims WHERE id = ?", args: [claimId] })).rows[0].handover_code;
  const approve = (reissue = false) => request(`/${claimId}/review`, finder, "PATCH", { decision: "APPROVED", reissue });
  assert.equal(await stored(), null);
  assert.equal((await activity()).handoverCode, null);

  // Force the first renewal draw to match the previous code; random retries must skip it.
  const draws = [345678, 345678, 456789];
  t.mock.method(crypto, "randomInt", () => { assert.ok(draws.length); return draws.shift()!; });
  assert.deepEqual(await approve(), { ok: true, status: "APPROVED" });
  const first = (await activity()).handoverCode;
  assert.ok(first === "345678", "the fixture must exercise a repeated random draw");
  const envelope = await stored();
  const incoming = (await request("/my-activity", finder)).incomingClaims.find((row: { id: string }) => row.id === claimId);
  assert.equal(incoming.handoverCode, undefined);
  await approve();
  assert.equal(await stored(), envelope);
  assert.ok((await activity()).handoverCode === first);
  assert.equal(deliver.mock.callCount(), 2, "only the submission and first approval should have mailed");

  await client.execute({ sql: "UPDATE claims SET handover_code_expires_at = 1 WHERE id = ?", args: [claimId] });
  assert.equal((await activity()).handoverCode, null);
  await approve(true);
  const second = (await activity()).handoverCode;
  assert.ok(typeof second === "string" && /^\d{6}$/.test(second));
  const renewed = await stored();
  await t.test("approval and renewal never persist raw digits", () => {
    assert.ok(typeof envelope === "string" && envelope !== first, "approval stored raw digits");
    assert.ok(typeof renewed === "string" && renewed !== second && renewed !== envelope, "renewal must store a fresh protected record");
  });
  assert.ok(second !== first, "renewal must not repeat the previous digits");
  const alerts = (await client.execute("SELECT title, message FROM notifications WHERE item_id = 'CF-1041'")).rows;
  const mail = deliver.mock.calls.map(({ arguments: [message] }) => message);
  assert.equal(mail.length, 3);
  assert.equal(alerts.length, 3);
  const notices = JSON.stringify([mail, alerts]);
  assert.match(notices, /My Activity/);
  for (const value of [first, second, envelope, renewed, "private ownership marker", "812345"]) {
    assert.ok(!notices.includes(String(value)), "a private value entered mail or notifications");
  }

  await request(`/${claimId}/complete-handover`, finder, "POST", { handoverCode: second });
  assert.equal(await stored(), null);
  await request(`/${claimId}/complete-handover`, finder, "POST", { handoverCode: second });
});
