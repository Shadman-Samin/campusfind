import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, mock, test } from "node:test";
import sharp from "sharp";

const originalCwd = process.cwd();
const root = fs.mkdtempSync(path.join(process.env.CAMPUSFIND_TEST_TMP || os.tmpdir(), "campusfind-workflow-"));
process.chdir(root);
process.env.DATABASE_URL = "file:./workflow.db";
process.env.AI_PROVIDER = "lexical";
process.env.STORAGE_MODE = "disk";
process.env.JWT_SECRET = "isolated-workflow-test-secret-not-for-deployment";
process.env.SMTP_HOST = "";
delete process.env.ALLOWED_EMAIL_DOMAIN;
delete process.env.VERCEL;
mock.method(console, "log", () => {});

const { default: app } = await import("../src/app");
const { client } = await import("../src/db");
let student = "";
let finder = "";
let other = "";
let sequence = 0;

async function request(method: string, url: string, cookie = "", body?: unknown) {
  const multipart = body instanceof FormData;
  const response = await app.request(url, {
    method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(!multipart && body !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: body === undefined ? undefined : multipart ? body : JSON.stringify(body),
  });
  const text = await response.text();
  let data: any;
  try { data = JSON.parse(text); } catch { data = { error: text }; }
  return { status: response.status, data, headers: response.headers, cookie: response.headers.get("set-cookie")?.split(";")[0] || "" };
}

const walletPhoto = new File([await sharp({ create: { width: 32, height: 32, channels: 3, background: "#31516f" } }).png().toBuffer()], "wallet.png", { type: "image/png" });
function withPhoto(fields: Record<string, string>) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  form.set("photo", walletPhoto);
  return form;
}

async function publish(type: "LOST" | "FOUND", cookie: string, title: string) {
  const fields = {
    type, title, category: "Wallet", zone: "AB4", locationDetail: "Room 504",
    description: `${title}. Black leather wallet with a scratch on the back.`,
    privateVerificationDetail: `${type}-PRIVATE-${title}`,
  };
  const response = await request("POST", "/api/items", cookie, type === "FOUND" ? withPhoto(fields) : fields);
  assert.equal(response.status, 201, JSON.stringify(response.data));
  return response.data.item;
}

async function pair() {
  const title = `Test ${++sequence} black leather wallet`;
  const found = await publish("FOUND", finder, title);
  const lost = await publish("LOST", student, title);
  return { found, lost, title };
}

async function claim(foundId: string, lostId: string, cookie = student) {
  const response = await request("POST", "/api/claims", cookie, { itemId: foundId, lostItemId: lostId, proofText: `Private proof for ${foundId}` });
  assert.equal(response.status, 201, JSON.stringify(response.data));
  return response.data.claimId as string;
}

async function activity(cookie: string) {
  const response = await request("GET", "/api/claims/my-activity", cookie);
  assert.equal(response.status, 200);
  return response.data;
}

async function approve(id: string, extra: Record<string, unknown> = {}) {
  return request("PATCH", `/api/claims/${id}/review`, finder, { decision: "APPROVED", ...extra });
}

async function pickupCode(id: string) {
  const row = (await activity(student)).outgoingClaims.find((value: any) => value.id === id);
  assert.match(row.handoverCode, /^\d{6}$/);
  return row.handoverCode as string;
}

function mediaFiles() {
  return ["public", "private"].flatMap((folder) => {
    const dir = path.join(root, "uploads", folder);
    return fs.existsSync(dir) ? fs.readdirSync(dir).map((file) => `${folder}/${file}`).sort() : [];
  });
}

before(async () => {
  assert.equal((await request("GET", "/api/health")).status, 200);
  student = (await request("POST", "/api/auth/login", "", { email: "student@diu.edu.bd", password: "demo1234" })).cookie;
  finder = (await request("POST", "/api/auth/login", "", { email: "finder@diu.edu.bd", password: "demo1234" })).cookie;
  other = (await request("POST", "/api/auth/register", "", { name: "Other Student", email: "other@diu.edu.bd", password: "test-password" })).cookie;
  assert.ok(student && finder && other);
});

after(() => {
  client.close();
  process.chdir(originalCwd);
  mock.restoreAll();
});

for (const [method, url, body] of [
  ["GET", "/api/items/matches"],
  ["POST", "/api/items/preview-matches", { type: "FOUND", title: "Black wallet" }],
  ["POST", "/api/items", { type: "FOUND", title: "Black wallet" }],
] as const) {
  test(`guest requests to ${method} ${url} stop before report work`, async (t) => {
    const queries = t.mock.method(client, "execute");
    const response = await request(method, url, "", body);
    assert.equal(response.status, 401);
    assert.deepEqual(Object.keys(response.data), ["error"]);
    assert.match(response.data.error, /sign in/i);
    assert.doesNotMatch(response.data.error, /campus|diu\.edu/i);
    assert.match(response.headers.get("cache-control") || "", /\bno-store\b/i);
    assert.equal(queries.mock.callCount(), 0);
  });
}

test("guest draft validation never runs before the session check", async () => {
  const response = await request("POST", "/api/items/preview-matches", "", { type: "FOUND", occurredAt: "not a date" });
  assert.equal(response.status, 401);
});

test("guest account operations cannot read or change activity", async () => {
  for (const [method, url] of [
    ["GET", "/api/claims/my-activity"], ["POST", "/api/claims"],
    ["GET", "/api/auth/notifications"], ["POST", "/api/auth/notifications/read"],
    ["POST", "/api/items/matches/rescore"], ["PATCH", "/api/items/matches/unknown/dismiss"],
  ]) {
    const response = await request(method, url);
    assert.equal(response.status, 401, url);
    assert.deepEqual(Object.keys(response.data), ["error"], url);
  }
});

test("open registration accepts both email domains with the same ordinary role and neutral validation", async () => {
  const register = (email: string) => request("POST", "/api/auth/register", "", { name: "New member", email, password: "fixture-password" });
  for (const email of ["new-member@example.test", "new-member@diu.edu.bd"]) {
    const registered = await register(email);
    assert.equal(registered.status, 201);
    assert.ok(registered.cookie);
    assert.equal(registered.data.user.role, "student");
    assert.equal((await request("GET", "/api/auth/me", registered.cookie)).data.user.role, "student");
  }
  const invalid = await register("not-an-email");
  assert.equal(invalid.status, 400);
  assert.match(invalid.data.error, /email/i);
  assert.doesNotMatch(invalid.data.error, /campus|institutional|diu\.edu/i);
});

test("new Found reports reject missing, fake, empty, undecodable and oversized photos without side effects", async () => {
  const fields = { type: "FOUND", title: "Photo policy wallet" };
  const form = (photo?: string | File) => {
    const body = new FormData();
    for (const [key, value] of Object.entries(fields)) body.set(key, value);
    if (photo !== undefined) body.set("photo", photo);
    return body;
  };
  const counts = async () => (await client.execute(`SELECT (SELECT count(*) FROM items) AS items,
    (SELECT count(*) FROM matches) AS matches, (SELECT count(*) FROM notifications) AS notices`)).rows;
  const before = await counts(), files = mediaFiles();
  for (const [label, body, message] of [
    ["JSON", fields, /photo|image/i],
    ["client image reference", { ...fields, photo: "wallet.png", publicImageUrl: "/wallet.png" }, /photo|image/i],
    ["missing file", form(), /photo|image/i],
    ["text field", form("wallet.png"), /photo|image/i],
    ["empty file", form(new File([], "wallet.png", { type: "image/png" })), /photo|image/i],
    ["invalid bytes", form(new File(["not an image"], "wallet.png", { type: "image/png" })), /valid (photo|image)/i],
    ["oversized file", form(new File([Buffer.alloc(5 * 1024 * 1024 + 1)], "wallet.png", { type: "image/png" })), /MiB|large/i],
  ] as const) {
    const response = await request("POST", "/api/items", finder, body);
    assert.equal(response.status, 400, label);
    assert.match(response.data.error, message, label);
    assert.match(response.headers.get("cache-control") || "", /\bno-store\b/i, label);
  }
  const tooLarge = await request("POST", "/api/items", finder, form(new File([Buffer.alloc(6 * 1024 * 1024)], "oversized.png")));
  assert.equal(tooLarge.status, 413);
  assert.match(tooLarge.data.error, /large/i);
  assert.deepEqual(await counts(), before);
  assert.deepEqual(mediaFiles(), files);
});

test("malformed report multipart receives a helpful client error", async () => {
  const response = await app.request("/api/items", { method: "POST", headers: { Cookie: finder, "Content-Type": "multipart/form-data" }, body: "incomplete form" });
  assert.equal(response.status, 400);
  assert.match((await response.json() as { error: string }).error, /form|upload/i);
});

test("reading displayed notices leaves a later delivery and other accounts unread", async () => {
  const me = async (cookie: string) => (await request("GET", "/api/auth/me", cookie)).data;
  const [{ user: owner }, { user: peer }] = await Promise.all([me(other), me(finder)]);
  const prefix = "notice-window-";
  const insert = (id: string, userId: string, at: number) => client.execute({
    sql: "INSERT INTO notifications (id, user_id, title, message, read, created_at) VALUES (?, ?, 'Notice', 'Fixture', 0, ?)",
    args: [prefix + id, userId, at],
  });
  for (let i = 0; i < 21; i++) await insert(String(i), owner.id, i + 1);
  const list = (await request("GET", "/api/auth/notifications", other)).data.notifications;
  assert.equal(list.length, 20);
  assert.equal(list[0].id, prefix + "20");
  await insert("late", owner.id, 22);
  await insert("peer", peer.id, 23);
  const ids = list.slice(0, 19).map((n: { id: string }) => n.id);
  assert.equal((await request("POST", "/api/auth/notifications/read", other, { ids: [...ids, prefix + "peer"] })).status, 200);
  assert.equal((await me(other)).unreadNotifications, 3);
  const next = (await request("GET", "/api/auth/notifications", other)).data.notifications;
  assert.deepEqual(next.slice(0, 3).map((n: { id: string }) => n.id), [prefix + "late", prefix + "1", prefix + "0"]);
  const peerRead = await client.execute({ sql: "SELECT read FROM notifications WHERE id = ?", args: [prefix + "peer"] });
  assert.equal(Number(peerRead.rows[0].read), 0);
  assert.equal((await request("POST", "/api/auth/notifications/read", other, {})).status, 400);
  assert.equal((await me(other)).unreadNotifications, 3);
});

test("new report IDs do not depend on the small Math.random ID space", async (t) => {
  t.mock.method(Math, "random", () => 0);
  const first = await publish("FOUND", finder, "First regression ID wallet");
  const second = await publish("FOUND", finder, "Second regression ID wallet");
  assert.notEqual(first.id, second.id);
});

test("legacy pickup notices provide an inbox link without forwarding stored private text", async () => {
  const { user } = (await request("GET", "/api/auth/me", other)).data;
  await client.execute({
    sql: "INSERT INTO notifications (id, user_id, title, message, read, created_at) VALUES (?, ?, ?, ?, 0, ?)",
    args: ["legacy-pickup-summary", user.id, "Old pickup code: private-marker", "Old private pickup instructions", Date.now()],
  });
  const inbox = (await request("GET", "/api/auth/notifications", other)).data.notifications;
  const notice = inbox.find((n: { id: string }) => n.id === "legacy-pickup-summary");
  assert.ok(notice);
  assert.doesNotMatch(JSON.stringify(notice), /private-marker|Old private/);
  assert.match(notice.title, /pickup/i);
});

test("claims retain the claimant-owned LOST and FOUND association", async () => {
  const { found, lost } = await pair();
  const id = await claim(found.id, lost.id);
  const outgoing = (await activity(student)).outgoingClaims.find((row: any) => row.id === id);
  const incoming = (await activity(finder)).incomingClaims.find((row: any) => row.id === id);
  assert.equal(outgoing.lostItemId, lost.id);
  assert.equal(incoming.lostItemId, lost.id);
  assert.equal(outgoing.handoverCode, null);
  for (const item of [found, lost]) {
    const current = (await request("GET", `/api/items/${item.id}`)).data.item;
    assert.equal(current.status, "CLAIMED");
    assert.equal(current.step, 3);
  }
});

test("correct handover resolves both reports, hides suggestions and spent codes, and notifies both users once", async () => {
  const { found, lost } = await pair();
  const id = await claim(found.id, lost.id);
  assert.equal((await approve(id)).status, 200);
  const code = await pickupCode(id);
  const wrong = code === "111111" ? "222222" : "111111";
  assert.equal((await request("POST", `/api/claims/${id}/complete-handover`, finder, { handoverCode: wrong })).status, 400);
  const banglaCode = code.replace(/\d/g, (digit) => String.fromCharCode(0x09e6 + Number(digit)));
  assert.equal((await request("POST", `/api/claims/${id}/complete-handover`, finder, { handoverCode: banglaCode })).status, 200);
  for (const item of [found, lost]) {
    const current = (await request("GET", `/api/items/${item.id}`)).data.item;
    assert.equal(current.status, "RETURNED");
    assert.equal(current.step, 4);
  }
  const suggestions = (await request("GET", "/api/items/matches", student)).data.matches;
  assert.ok(!suggestions.some((row: any) => [found.id, lost.id].includes(row.foundCandidate.id) || [found.id, lost.id].includes(row.lostReport.id)));
  const completed = (await activity(student)).outgoingClaims.find((row: any) => row.id === id);
  assert.equal(completed.status, "COMPLETED");
  assert.equal(completed.handoverCode, null);
  for (const cookie of [student, finder]) {
    const notifications = (await request("GET", "/api/auth/notifications", cookie)).data.notifications;
    assert.equal(notifications.filter((row: any) => row.itemId === found.id && row.title === "Handover Completed").length, 1);
  }
  assert.equal((await request("POST", `/api/claims/${id}/complete-handover`, finder, { handoverCode: code })).status, 200);
  assert.equal((await request("PATCH", `/api/claims/${id}/review`, finder, { decision: "REJECTED" })).status, 409);
  const repeated = (await request("GET", "/api/auth/notifications", finder)).data.notifications;
  assert.equal(repeated.filter((row: any) => row.itemId === found.id && row.title === "Handover Completed").length, 1);
});

test("rejecting a competing claim does not reopen an approved item", async () => {
  const { found, lost, title } = await pair();
  const competingLost = await publish("LOST", other, title);
  const winner = await claim(found.id, lost.id);
  const loser = await claim(found.id, competingLost.id, other);
  assert.equal((await approve(winner)).status, 200);
  assert.equal((await request("PATCH", `/api/claims/${loser}/review`, finder, { decision: "REJECTED" })).status, 200);
  assert.equal((await request("GET", `/api/items/${found.id}`)).data.item.status, "CLAIMED");
  assert.equal((await request("GET", `/api/items/${lost.id}`)).data.item.status, "CLAIMED");
  assert.equal((await request("GET", `/api/items/${competingLost.id}`)).data.item.status, "OPEN");
  assert.equal((await activity(other)).outgoingClaims.find((row: any) => row.id === loser).status, "REJECTED");
});

test("concurrent approval requests have only one winner", async () => {
  const { found, lost, title } = await pair();
  const competingLost = await publish("LOST", other, title);
  const a = await claim(found.id, lost.id);
  const b = await claim(found.id, competingLost.id, other);
  const responses = await Promise.all([approve(a), approve(b)]);
  assert.deepEqual(responses.map((row) => row.status).sort(), [200, 409]);
  const result = await client.execute({ sql: "SELECT COUNT(*) AS count FROM claims WHERE item_id = ? AND status = 'APPROVED'", args: [found.id] });
  assert.equal(Number(result.rows[0].count), 1);
});

test("database constraints also prevent a second winning claim", async () => {
  const { found, lost, title } = await pair();
  const competingLost = await publish("LOST", other, title);
  const a = await claim(found.id, lost.id);
  const b = await claim(found.id, competingLost.id, other);
  assert.equal((await approve(a)).status, 200);
  await assert.rejects(client.execute({ sql: "UPDATE claims SET status = 'APPROVED' WHERE id = ?", args: [b] }));
});

test("one LOST report cannot be approved against two FOUND reports", async () => {
  const { found, lost, title } = await pair();
  const secondFound = await publish("FOUND", finder, title);
  const a = await claim(found.id, lost.id);
  const b = await claim(secondFound.id, lost.id);
  assert.equal((await approve(a)).status, 200);
  assert.equal((await approve(b)).status, 409);
  const code = await pickupCode(a);
  assert.equal((await request("POST", `/api/claims/${a}/complete-handover`, finder, { handoverCode: code })).status, 200);
  assert.equal((await activity(student)).outgoingClaims.find((row: any) => row.id === b).status, "REJECTED");
  assert.equal((await request("GET", `/api/items/${secondFound.id}`)).data.item.status, "OPEN");
});

test("duplicate active submissions and invalid report associations are rejected", async () => {
  const { found, lost, title } = await pair();
  await claim(found.id, lost.id);
  const body = { itemId: found.id, lostItemId: lost.id, proofText: "A real identifying detail" };
  assert.equal((await request("POST", "/api/claims", student, body)).status, 409);
  assert.equal((await request("POST", "/api/claims", student, { ...body, itemId: lost.id })).status, 400);
  const othersLost = await publish("LOST", other, title);
  assert.equal((await request("POST", "/api/claims", student, { ...body, lostItemId: othersLost.id })).status, 403);
  assert.equal((await request("POST", "/api/claims", student, { ...body, proofText: "   " })).status, 400);
});

test("approval retries preserve the code and do not duplicate notifications", async () => {
  const { found, lost } = await pair();
  const id = await claim(found.id, lost.id);
  assert.equal((await approve(id)).status, 200);
  const code = await pickupCode(id);
  const before = (await request("GET", "/api/auth/notifications", student)).data.notifications.filter((row: any) => row.itemId === found.id).length;
  assert.equal((await approve(id)).status, 200);
  assert.equal(await pickupCode(id), code);
  const after = (await request("GET", "/api/auth/notifications", student)).data.notifications.filter((row: any) => row.itemId === found.id).length;
  assert.equal(after, before);
});

test("expired handover codes fail and the finder can explicitly renew them", async (t) => {
  const { found, lost } = await pair();
  const id = await claim(found.id, lost.id);
  assert.equal((await approve(id)).status, 200);
  const oldCode = await pickupCode(id);
  const future = Date.now() + 25 * 3600 * 1000;
  t.mock.method(Date, "now", () => future);
  const expired = await request("POST", `/api/claims/${id}/complete-handover`, finder, { handoverCode: oldCode });
  assert.equal(expired.status, 400);
  assert.match(expired.data.error, /expired/i);
  assert.equal((await approve(id, { reissue: true })).status, 200);
  const newCode = await pickupCode(id);
  assert.notEqual(newCode, oldCode);
  assert.equal((await request("POST", `/api/claims/${id}/complete-handover`, finder, { handoverCode: newCode })).status, 200);
});

test("five failed attempts are persisted, block the code, and permit explicit renewal", async () => {
  const { found, lost } = await pair();
  const id = await claim(found.id, lost.id);
  assert.equal((await approve(id)).status, 200);
  const code = await pickupCode(id);
  const wrong = code === "111111" ? "222222" : "111111";
  for (let attempt = 0; attempt < 5; attempt++) {
    assert.equal((await request("POST", `/api/claims/${id}/complete-handover`, finder, { handoverCode: wrong })).status, 400);
  }
  const row = (await activity(student)).outgoingClaims.find((value: any) => value.id === id);
  assert.equal(row.handoverAttempts, 5);
  assert.equal(row.handoverCode, null);
  assert.equal((await request("POST", `/api/claims/${id}/complete-handover`, finder, { handoverCode: code })).status, 429);
  assert.equal((await approve(id, { reissue: true })).status, 200);
  assert.equal((await request("POST", `/api/claims/${id}/complete-handover`, finder, { handoverCode: await pickupCode(id) })).status, 200);
});

test("public and unrelated-user APIs do not expose private proof or pickup codes", async () => {
  const { found, lost } = await pair();
  const id = await claim(found.id, lost.id);
  assert.equal((await approve(id)).status, 200);
  const proof = `Private proof for ${found.id}`;
  const code = await pickupCode(id);
  for (const url of ["/api/items", "/api/items/matches", `/api/items/${found.id}`]) {
    const response = await request("GET", url, other);
    const json = JSON.stringify(response.data);
    assert.ok(!json.includes(found.privateVerificationDetail));
    assert.ok(!json.includes(proof));
    assert.ok(!json.includes(`"${code}"`));
  }
  const unrelated = JSON.stringify(await activity(other));
  assert.ok(!unrelated.includes(proof));
  assert.ok(!unrelated.includes(found.privateVerificationDetail));
  assert.equal((await request("PATCH", `/api/claims/${id}/review`, other, { decision: "APPROVED" })).status, 403);
  assert.equal((await request("POST", `/api/claims/${id}/complete-handover`, student, { handoverCode: code })).status, 403);
  const incoming = (await activity(finder)).incomingClaims.find((row: any) => row.id === id);
  assert.equal(incoming.handoverCode, undefined);
  assert.equal(incoming.proofText, proof);
});

test("dismissal and undo belong only to the authenticated user", async () => {
  const { found, lost } = await pair();
  const suggestions = (await request("GET", "/api/items/matches", student)).data.matches;
  const match = suggestions.find((row: any) => row.lostReport.id === lost.id && row.foundCandidate.id === found.id);
  assert.ok(match);
  assert.equal((await request("PATCH", `/api/items/matches/${match.id}/dismiss`, student, { dismissed: true })).status, 200);
  assert.ok(!(await request("GET", "/api/items/matches", student)).data.matches.some((row: any) => row.id === match.id));
  assert.ok((await request("GET", "/api/items/matches", finder)).data.matches.some((row: any) => row.id === match.id));
  assert.equal((await request("PATCH", `/api/items/matches/${match.id}/dismiss`, "", { dismissed: true })).status, 401);
  assert.equal((await request("PATCH", `/api/items/matches/${match.id}/dismiss`, student, { dismissed: false })).status, 200);
  assert.ok((await request("GET", "/api/items/matches", student)).data.matches.some((row: any) => row.id === match.id));
});

test("failed claim notification rolls back claim creation and item state", async () => {
  const { found, lost } = await pair();
  await client.execute("CREATE TRIGGER fail_claim_notification BEFORE INSERT ON notifications BEGIN SELECT RAISE(ABORT, 'test notification failure'); END");
  try {
    assert.equal((await request("POST", "/api/claims", student, { itemId: found.id, lostItemId: lost.id, proofText: "Rollback proof" })).status, 500);
    const result = await client.execute({ sql: "SELECT COUNT(*) AS count FROM claims WHERE item_id = ?", args: [found.id] });
    assert.equal(Number(result.rows[0].count), 0);
    assert.equal((await request("GET", `/api/items/${found.id}`)).data.item.status, "OPEN");
  } finally { await client.execute("DROP TRIGGER fail_claim_notification"); }
});

test("handover rollback preserves both items and the approved claim", async () => {
  const { found, lost } = await pair();
  const id = await claim(found.id, lost.id);
  assert.equal((await approve(id)).status, 200);
  const code = await pickupCode(id);
  await client.execute("CREATE TRIGGER fail_lost_resolution BEFORE UPDATE ON items WHEN NEW.type = 'LOST' AND NEW.status = 'RETURNED' BEGIN SELECT RAISE(ABORT, 'test resolution failure'); END");
  try {
    assert.equal((await request("POST", `/api/claims/${id}/complete-handover`, finder, { handoverCode: code })).status, 500);
    assert.equal((await activity(student)).outgoingClaims.find((row: any) => row.id === id).status, "APPROVED");
    for (const item of [found, lost]) assert.equal((await request("GET", `/api/items/${item.id}`)).data.item.status, "CLAIMED");
  } finally { await client.execute("DROP TRIGGER fail_lost_resolution"); }
});

for (const type of ["LOST", "FOUND"] as const) {
  test(`${type} report rollback removes uploaded media and does not leave a partially published item`, async () => {
    const title = `Rollback ${++sequence} black leather wallet`;
    await publish(type === "LOST" ? "FOUND" : "LOST", type === "LOST" ? finder : student, title);
    const form = withPhoto({ title, type, category: "Wallet", zone: "AB4", description: `${title}. Black leather wallet with a scratch on the back.` });
    const before = mediaFiles();
    await client.execute("CREATE TRIGGER fail_match_insert BEFORE INSERT ON matches BEGIN SELECT RAISE(ABORT, 'test match failure'); END");
    try {
      assert.equal((await request("POST", "/api/items", type === "LOST" ? student : finder, form)).status, 500);
      const result = await client.execute("SELECT COUNT(*) AS count FROM items WHERE title = ? AND type = ?", [title, type]);
      assert.equal(Number(result.rows[0].count), 0);
      assert.deepEqual(mediaFiles(), before);
    } finally { await client.execute("DROP TRIGGER fail_match_insert"); }
  });
}

test("invalid report fields are rejected before producing image files", async () => {
  const form = withPhoto({ title: " " });
  const before = mediaFiles();
  assert.equal((await request("POST", "/api/items", student, form)).status, 400);
  assert.deepEqual(mediaFiles(), before);
});
