import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import fs, { existsSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, mock, test, type TestContext } from "node:test";
import nodemailer from "nodemailer";
import sharp from "sharp";

const cwd = process.cwd();
const root = mkdtempSync(path.join(process.env.CAMPUSFIND_TEST_TMP || tmpdir(), "campusfind-item-edit-"));
process.chdir(root);
Object.assign(process.env, {
  NODE_ENV: "test", DOTENV_CONFIG_PATH: path.join(root, "no-dotenv"), DATABASE_URL: "file:./item-edit.db",
  DATABASE_AUTH_TOKEN: "", AI_PROVIDER: "lexical", STORAGE_MODE: "db", JWT_SECRET: randomBytes(32).toString("hex"),
  ALLOWED_EMAIL_DOMAIN: "", SMTP_HOST: "127.0.0.1", SMTP_USER: "fixture", SMTP_PASS: "fixture", VERCEL: "",
});
mock.method(nodemailer, "createTransport", () => ({ sendMail: async () => {} }));
const { isReportEditable, reportEditDeadline } = await import("../src/services/report-edit");
const { config } = await import("../src/config");
const { getEmbeddingProvider } = await import("../src/ai/provider");
const { default: app } = await import("../src/app");
const { client } = await import("../src/db");
let owner = "", finder = "", ownerId = "";

async function request(method: string, url: string, cookie = "", body?: Record<string, unknown> | FormData) {
  const form = body instanceof FormData;
  const response = await app.request(url, {
    method, headers: { Cookie: cookie, ...(body && !form ? { "Content-Type": "application/json" } : {}) },
    body: form ? body : JSON.stringify(body),
  });
  const text = await response.text();
  let data: any = text;
  try { data = text ? JSON.parse(text) : {}; } catch { /* non-JSON error body */ }
  return { status: response.status, data, cookie: response.headers.get("set-cookie")?.split(";")[0] };
}

function formOf(fields: Record<string, string>) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return form;
}

async function photoForm(fields: Record<string, string>) {
  const bytes = await sharp({ create: { width: 32, height: 32, channels: 3, background: "#31516f" } }).png().toBuffer();
  const form = formOf(fields);
  form.set("photo", new File([bytes], "sample.png", { type: "image/png" }));
  return form;
}

function useDisk(t: TestContext) {
  const previous = config.storageMode;
  config.storageMode = "disk";
  t.after(() => { config.storageMode = previous; });
}

before(async () => {
  for (const [name, email] of [["Owner", "edit-owner@diu.edu.bd"], ["Finder", "edit-finder@diu.edu.bd"]] as const) {
    const result = await request("POST", "/api/auth/register", "", { name, email, password: "fixture-password" });
    assert.equal(result.status, 201);
    assert.ok(result.cookie);
    if (name === "Owner") owner = result.cookie; else finder = result.cookie;
  }
  const [row] = (await client.execute("SELECT id FROM users WHERE email = ?", ["edit-owner@diu.edu.bd"])).rows;
  ownerId = String(row.id);
});

after(() => { client.close(); process.chdir(cwd); mock.restoreAll(); });

test("report edit eligibility follows the fixed window and claim/status/owner gates", () => {
  const item = { userId: "u1", status: "OPEN", createdAt: 1_000 };
  assert.equal(reportEditDeadline(1_000, 3), 1_000 + 3 * 3_600_000);
  assert.equal(isReportEditable(item, "u1", false, 3, 1_000), true);
  assert.equal(isReportEditable(item, "u2", false, 3, 1_000), false);
  assert.equal(isReportEditable(item, null, false, 3, 1_000), false);
  assert.equal(isReportEditable({ ...item, status: "CLAIMED" }, "u1", false, 3, 1_000), false);
  assert.equal(isReportEditable(item, "u1", true, 3, 1_000), false);
  assert.equal(isReportEditable(item, "u1", false, 0, 1_000), false);
  assert.equal(isReportEditable(item, "u1", false, 3, 1_000 + 3 * 3_600_000), false);
});

test("owner can edit report details and detail exposes edit eligibility", async () => {
  const created = await request("POST", "/api/items", owner, formOf({
    type: "LOST", title: "Blue backpack", category: "Accessories", zone: "AB4",
  }));
  assert.equal(created.status, 201);
  const id = created.data.item.id;

  const detail = await request("GET", `/api/items/${id}`, owner);
  assert.equal(detail.data.item.canEdit, true);
  assert.ok(detail.data.item.editDeadline > detail.data.item.createdAt);
  assert.equal((await request("GET", `/api/items/${id}`, finder)).data.item.canEdit, false);

  const edited = await request("PATCH", `/api/items/${id}`, owner, formOf({
    type: "LOST", title: "Blue backpack with red strap", category: "Accessories", zone: "AB4",
    status: "RETURNED", userId: "hacker",
  }));
  assert.equal(edited.status, 200);
  assert.equal(edited.data.item.title, "Blue backpack with red strap");
  assert.equal(edited.data.item.type, "LOST");
  assert.equal(edited.data.item.status, "OPEN");
  assert.equal(edited.data.item.userId, ownerId);
  assert.ok(edited.data.item.editedAt > 0);
});

test("a partial title correction preserves omitted public details, custody and private proof", async () => {
  const fields = { title: "Reported notebook", zone: "Annex", category: "Stationery", description: "Lined pages", locationDetail: "Shelf", occurredAt: 1234567890000, custody: "DESK", privateVerificationDetail: "Synthetic cover mark" };
  const created = await request("POST", "/api/items", owner, await photoForm({ ...fields, type: "FOUND", occurredAt: new Date(fields.occurredAt).toISOString() }));
  assert.equal(created.status, 201);
  const url = `/api/items/${created.data.item.id}`;
  const edited = await request("PATCH", url, owner, { title: "Blue notebook" });
  assert.equal(edited.status, 200);
  for (const [key, value] of Object.entries(fields)) assert.equal(edited.data.item[key], key === "title" ? "Blue notebook" : value, key);
  const unknown = await request("PATCH", url, owner, formOf({ zone: "", occurredAt: "" }));
  assert.equal(unknown.status, 200);
  assert.equal(unknown.data.item.zone, "");
  assert.equal(unknown.data.item.occurredAt, 0);
  assert.equal(unknown.data.item.title, "Blue notebook");
});

test("an existing photo-less Found report stays readable and editable without a replacement", async () => {
  const id = "legacy-no-photo";
  await client.execute(`INSERT INTO items (id, user_id, title, type, category, zone, description, occurred_at, created_at)
    VALUES (?, ?, 'Old notebook', 'FOUND', '', '', '', 0, ?)`, [id, ownerId, Date.now()]);
  const url = `/api/items/${id}`;
  const detail = await request("GET", url);
  assert.equal(detail.status, 200);
  assert.equal(detail.data.item.publicImageUrl, null);
  const edited = await request("PATCH", url, owner, { title: "Corrected notebook" });
  assert.equal(edited.status, 200);
  assert.equal(edited.data.item.title, "Corrected notebook");
  assert.equal(edited.data.item.publicImageUrl, null);
});

test("edit gates reject anonymous, non-owner, claimed and non-open reports", async () => {
  const created = await request("POST", "/api/items", owner, formOf({
    type: "LOST", title: "Gate check umbrella", category: "Accessories", zone: "AB4",
  }));
  assert.equal(created.status, 201);
  const id = created.data.item.id;
  const body = formOf({ title: "Should not save" });

  assert.equal((await request("PATCH", `/api/items/${id}`, "", body)).status, 401);
  assert.equal((await request("PATCH", `/api/items/${id}`, finder, body)).status, 403);

  await client.execute({
    sql: "INSERT INTO claims (id, item_id, claimant_id, proof_text, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'PENDING', ?, ?)",
    args: ["claim-freeze-edit", id, ownerId, "proof", Date.now(), Date.now()],
  });
  assert.equal((await request("PATCH", `/api/items/${id}`, owner, body)).status, 409);

  const other = await request("POST", "/api/items", owner, formOf({
    type: "LOST", title: "Status check notebook", category: "Accessories", zone: "AB4",
  }));
  await client.execute({ sql: "UPDATE items SET status = 'CLAIMED' WHERE id = ?", args: [other.data.item.id] });
  assert.equal((await request("PATCH", `/api/items/${other.data.item.id}`, owner, body)).status, 409);
});

test("edit is rejected after the configured window closes", async () => {
  const created = await request("POST", "/api/items", owner, formOf({
    type: "LOST", title: "Expired window umbrella", category: "Accessories", zone: "AB4",
  }));
  assert.equal(created.status, 201);
  const id = created.data.item.id;
  await client.execute({ sql: "UPDATE items SET created_at = ? WHERE id = ?", args: [Date.now() - 4 * 3_600_000, id] });
  const edited = await request("PATCH", `/api/items/${id}`, owner, formOf({ title: "Too late" }));
  assert.equal(edited.status, 410);
});

test("a claim appearing during the edit transaction blocks the save", async () => {
  const created = await request("POST", "/api/items", owner, formOf({
    type: "LOST", title: "Race check backpack", category: "Accessories", zone: "AB4",
  }));
  assert.equal(created.status, 201);
  const id = created.data.item.id;
  await client.execute(`CREATE TRIGGER race_claim BEFORE UPDATE ON items BEGIN
    INSERT INTO claims (id, item_id, claimant_id, proof_text, status, created_at, updated_at)
    VALUES ('race-' || NEW.id, NEW.id, '${ownerId}', 'proof', 'PENDING', 1, 1)
    ON CONFLICT(id) DO NOTHING;
  END`);
  try {
    const edited = await request("PATCH", `/api/items/${id}`, owner, formOf({
      title: "Should not save after a claim appears",
    }));
    assert.equal(edited.status, 409, `A claim created mid-edit must block the write: ${JSON.stringify(edited.data)}`);
    const [row] = (await client.execute("SELECT title FROM items WHERE id = ?", [id])).rows;
    assert.equal(String(row.title), "Race check backpack");
    const claims = (await client.execute("SELECT id FROM claims WHERE item_id = ?", [id])).rows;
    assert.equal(claims.length, 0, 'The aborted edit rolls back the raced claim with it');
  } finally {
    await client.execute("DROP TRIGGER race_claim");
  }
});

test("edit rejects invalid occurrence times and oversized photos", async () => {
  const created = await request("POST", "/api/items", owner, await photoForm({
    type: "FOUND", title: "Validation check wallet", category: "Wallet", zone: "AB4",
  }));
  const id = created.data.item.id;

  assert.equal((await request("PATCH", `/api/items/${id}`, owner, formOf({
    title: "Validation check wallet", occurredAt: "2025-02-29",
  }))).status, 400);

  const oversized = formOf({ title: "Validation check wallet" });
  oversized.set("photo", new File([Buffer.alloc(5 * 1024 * 1024 + 1_024)], "big.png", { type: "image/png" }));
  assert.equal((await request("PATCH", `/api/items/${id}`, owner, oversized)).status, 413);
});

test("editing re-embeds and preserves match identity and dismissal", async () => {
  const fields = {
    type: "LOST", title: "Blue backpack", category: "Accessories", zone: "AB4",
    occurredAt: "2024-06-01T10:00",
  };
  const lost = await request("POST", "/api/items", owner, formOf(fields));
  const found = await request("POST", "/api/items", finder, await photoForm({ ...fields, type: "FOUND", occurredAt: "2024-06-01T10:05" }));
  assert.equal(lost.status, 201);
  assert.equal(found.status, 201);

  const beforeRows = (await client.execute("SELECT * FROM matches WHERE lost_item_id = ? OR found_item_id = ?", [lost.data.item.id, found.data.item.id])).rows;
  assert.ok(beforeRows.length > 0);
  const before = beforeRows[0];
  await client.execute({ sql: "INSERT INTO match_dismissals (match_id, user_id) VALUES (?, ?)", args: [String(before.id), ownerId] });

  const edit = await request("PATCH", `/api/items/${lost.data.item.id}`, owner, formOf({
    ...fields, title: "Blue backpack with bright red strap",
  }));
  assert.equal(edit.status, 200);
  assert.equal(edit.data.item.title, "Blue backpack with bright red strap");
  assert.ok(Number(edit.data.matchesUpdated) > 0);

  const [after] = (await client.execute("SELECT * FROM matches WHERE id = ?", [String(before.id)])).rows;
  assert.equal(String(after.id), String(before.id));
  const dismissal = (await client.execute("SELECT * FROM match_dismissals WHERE match_id = ?", [String(before.id)])).rows;
  assert.equal(dismissal.length, 1);
});

test("editing can create a newly qualifying match without touching other pairs", async () => {
  const lost = await request("POST", "/api/items", owner, formOf({
    type: "LOST", title: "Green umbrella", category: "Accessories", zone: "AB4", occurredAt: "2024-03-01T09:00",
  }));
  const other = await request("POST", "/api/items", finder, await photoForm({
    type: "FOUND", title: "Orchid fountain pen", category: "Wallet", zone: "Knowledge Tower", occurredAt: "2025-03-01T09:00",
  }));
  assert.equal(lost.status, 201);
  assert.equal(other.status, 201);
  const countSql = "SELECT COUNT(*) AS n FROM matches WHERE lost_item_id = ? OR found_item_id = ?";
  assert.equal(Number((await client.execute(countSql, [lost.data.item.id, lost.data.item.id])).rows[0].n), 0);

  const edit = await request("PATCH", `/api/items/${lost.data.item.id}`, owner, formOf({
    type: "LOST", title: "Orchid fountain pen", category: "Wallet", zone: "Knowledge Tower", occurredAt: "2025-03-01T09:00",
  }));
  assert.equal(edit.status, 200);
  assert.equal(Number((await client.execute(countSql, [lost.data.item.id, lost.data.item.id])).rows[0].n), 1);
});

test("editing below the published threshold removes stale matches and dismissals", async () => {
  const fields = {
    type: "LOST", title: "Red leather wallet", category: "Wallet", zone: "AB4", occurredAt: "2024-08-01T10:00",
  };
  const lost = await request("POST", "/api/items", owner, formOf(fields));
  const found = await request("POST", "/api/items", finder, await photoForm({ ...fields, type: "FOUND", occurredAt: "2024-08-01T10:05" }));
  const before = (await client.execute("SELECT * FROM matches WHERE lost_item_id = ? OR found_item_id = ?", [lost.data.item.id, found.data.item.id])).rows;
  assert.ok(before.length > 0);
  await client.execute({ sql: "INSERT INTO match_dismissals (match_id, user_id) VALUES (?, ?)", args: [String(before[0].id), ownerId] });

  const edit = await request("PATCH", `/api/items/${lost.data.item.id}`, owner, formOf({
    type: "LOST", title: "Astrophysics textbook", category: "Electronics", zone: "Central Library", occurredAt: "2025-08-01T10:00",
  }));
  assert.equal(edit.status, 200);
  const remaining = (await client.execute("SELECT * FROM matches WHERE lost_item_id = ? OR found_item_id = ?", [lost.data.item.id, found.data.item.id])).rows;
  assert.equal(remaining.length, 0);
  const dismissals = (await client.execute("SELECT * FROM match_dismissals WHERE match_id = ?", [String(before[0].id)])).rows;
  assert.equal(dismissals.length, 0);
});

test("editing updates the match-found step on both sides of a pair", async () => {
  const lost = await request("POST", "/api/items", owner, formOf({
    type: "LOST", title: "Green scarf", category: "Accessories", zone: "AB4", occurredAt: "2024-04-01T09:00",
  }));
  const found = await request("POST", "/api/items", finder, await photoForm({
    type: "FOUND", title: "Orchid scarf", category: "Wallet", zone: "Knowledge Tower", occurredAt: "2025-04-01T09:00",
  }));
  assert.equal(lost.status, 201);
  assert.equal(found.status, 201);
  const stepOf = async (id: string) => Number((await client.execute("SELECT step FROM items WHERE id = ?", [id])).rows[0].step);
  assert.equal(await stepOf(lost.data.item.id), 1);
  assert.equal(await stepOf(found.data.item.id), 1);

  const matched = await request("PATCH", `/api/items/${lost.data.item.id}`, owner, formOf({
    type: "LOST", title: "Orchid scarf", category: "Wallet", zone: "Knowledge Tower", occurredAt: "2025-04-01T09:00",
  }));
  assert.equal(matched.status, 200);
  assert.equal(await stepOf(lost.data.item.id), 2);
  assert.equal(await stepOf(found.data.item.id), 2, 'The opposite report must reflect the new match');

  const unmatched = await request("PATCH", `/api/items/${lost.data.item.id}`, owner, formOf({
    type: "LOST", title: "Green scarf", category: "Accessories", zone: "AB4", occurredAt: "2024-04-01T09:00",
  }));
  assert.equal(unmatched.status, 200);
  assert.equal(await stepOf(lost.data.item.id), 1);
  assert.equal(await stepOf(found.data.item.id), 1, 'The opposite report must no longer claim a match');
});

test("sensitive toggle without a new photo regenerates the public derivative", async () => {
  const bytes = await sharp({ create: { width: 32, height: 32, channels: 3, background: "#31516f" } }).png().toBuffer();
  const form = formOf({
    type: "FOUND", title: "Blue lanyard photo", category: "Accessories", zone: "AB4",
  });
  form.set("photo", new File([bytes], "lanyard.png", { type: "image/png" }));
  const created = await request("POST", "/api/items", owner, form);
  assert.equal(created.status, 201);
  const id = created.data.item.id;
  const [before] = (await client.execute("SELECT public_image_url, private_image_url FROM items WHERE id = ?", [id])).rows;
  assert.ok(String(before.public_image_url).startsWith("data:image/jpeg;base64,"));

  const edited = await request("PATCH", `/api/items/${id}`, owner, formOf({
    title: "Blue lanyard photo", category: "Accessories", zone: "AB4", sensitive: "true",
  }));
  assert.equal(edited.status, 200);
  assert.ok(edited.data.item.publicImageUrl.endsWith(`?v=${edited.data.item.editedAt}`), 'Thumbnail URL must change when the derivative changes');
  assert.notEqual(edited.data.item.publicImageUrl, before.public_image_url);
  const [after] = (await client.execute("SELECT public_image_url, private_image_url FROM items WHERE id = ?", [id])).rows;
  assert.notEqual(after.public_image_url, before.public_image_url);
  assert.ok(String(after.public_image_url).startsWith("data:image/jpeg;base64,"));
});

test("forced sensitive masking survives a category change without a new photo", async () => {
  const bytes = await sharp({ create: { width: 32, height: 32, channels: 3, background: "#31516f" } }).png().toBuffer();
  const createForm = formOf({ type: "FOUND", title: "Student ID on lanyard", category: "ID Card", zone: "AB4" });
  createForm.set("photo", new File([bytes], "id.png", { type: "image/png" }));
  const created = await request("POST", "/api/items", owner, createForm);
  assert.equal(created.status, 201);
  assert.equal(created.data.item.sensitive, true);
  const id = created.data.item.id;
  const [before] = (await client.execute("SELECT public_image_url, private_image_url FROM items WHERE id = ?", [id])).rows;

  const edited = await request("PATCH", `/api/items/${id}`, owner, formOf({
    title: "Student ID on lanyard", category: "Wallet", zone: "AB4", sensitive: "false",
  }));
  assert.equal(edited.status, 200);
  assert.equal(edited.data.item.sensitive, true, 'A masked private original stays masked until it is replaced');
  const [after] = (await client.execute("SELECT public_image_url, private_image_url FROM items WHERE id = ?", [id])).rows;
  assert.equal(after.public_image_url, before.public_image_url);
  assert.equal(after.private_image_url, before.private_image_url);
});

test("editing with a new photo replaces both public and private images", async () => {
  const first = await sharp({ create: { width: 32, height: 32, channels: 3, background: "#31516f" } }).png().toBuffer();
  const createForm = formOf({ type: "FOUND", title: "Camera strap", category: "Accessories", zone: "AB4" });
  createForm.set("photo", new File([first], "first.png", { type: "image/png" }));
  const created = await request("POST", "/api/items", owner, createForm);
  const id = created.data.item.id;
  const [before] = (await client.execute("SELECT public_image_url, private_image_url FROM items WHERE id = ?", [id])).rows;

  const second = await sharp({ create: { width: 32, height: 32, channels: 3, background: "#6f5131" } }).png().toBuffer();
  const editForm = formOf({ title: "Camera strap", category: "Accessories", zone: "AB4" });
  editForm.set("photo", new File([second], "second.png", { type: "image/png" }));
  const edited = await request("PATCH", `/api/items/${id}`, owner, editForm);
  assert.equal(edited.status, 200);
  const [after] = (await client.execute("SELECT public_image_url, private_image_url FROM items WHERE id = ?", [id])).rows;
  assert.notEqual(after.public_image_url, before.public_image_url);
  assert.notEqual(after.private_image_url, before.private_image_url);
});

const unreadableJpeg = `data:image/jpeg;base64,${Buffer.from("unavailable fixture photo").toString("base64")}`;
for (const [label, original, flagged] of [
  ["missing private file", "/api/uploads/private/4ba7bc10-6aed-4f18-87a0-4827de66ea70_orig.jpg", 0],
  ["undecodable private photo", unreadableJpeg, 0],
  ["undecodable private photo on an already sensitive report", unreadableJpeg, 1],
] as const) {
  test(`sensitive edit hides the old thumbnail: ${label}`, async () => {
    const created = await request("POST", "/api/items", owner, await photoForm({ title: "Fixture notebook" }));
    assert.equal(created.status, 201);
    const { id, publicImageUrl } = created.data.item;
    const url = `/api/items/${id}`;
    assert.equal((await app.request(publicImageUrl)).status, 200);
    await client.execute("UPDATE items SET private_image_url = ?, sensitive = ? WHERE id = ?", [original, flagged, id]);

    const edited = await request("PATCH", url, owner, formOf({ title: "Fixture notebook", category: "ID Card" }));
    assert.equal(edited.status, 200);
    assert.equal(edited.data.item.sensitive, true);
    assert.equal(edited.data.item.publicImageUrl, null);
    const detail = await request("GET", url);
    assert.equal(detail.data.item.publicImageUrl, null);
    assert.doesNotMatch(JSON.stringify([edited.data, detail.data]), /privateImageUrl|data:image|\/uploads\/private\//);
    assert.equal((await app.request(publicImageUrl)).status, 404);
  });
}

test("a committed sensitive edit removes an owned disk photo with no private path and allows replacement", async (t) => {
  useDisk(t);
  const created = await request("POST", "/api/items", owner, await photoForm({ title: "Fixture folder" }));
  assert.equal(created.status, 201);
  const { id, publicImageUrl } = created.data.item;
  const url = `/api/items/${id}`;
  assert.equal((await app.request(publicImageUrl)).status, 200);
  await client.execute("UPDATE items SET private_image_url = NULL, sensitive = 1 WHERE id = ?", [id]);
  const edited = await request("PATCH", url, owner, formOf({ title: "Folder with card" }));
  assert.equal(edited.status, 200);
  assert.equal(edited.data.item.publicImageUrl, null);
  assert.equal((await app.request(publicImageUrl)).status, 404);
  assert.equal(existsSync(path.join(root, "uploads/public", path.basename(publicImageUrl))), false);

  const replaced = await request("PATCH", url, owner, await photoForm({ title: "Replacement folder photo", category: "ID Card" }));
  assert.equal(replaced.status, 200);
  assert.equal(replaced.data.item.sensitive, true);
  assert.match(replaced.data.item.publicImageUrl, /_masked\.jpg$/);
  assert.doesNotMatch(JSON.stringify(replaced.data), /privateImageUrl|data:image|\/uploads\/private\//);
  assert.equal((await app.request(replaced.data.item.publicImageUrl)).status, 200);
});

test("a retired disk thumbnail is not served even if cleanup cannot unlink it", async (t) => {
  useDisk(t);
  const created = await request("POST", "/api/items", owner, await photoForm({ title: "Folder artwork" }));
  assert.equal(created.status, 201);
  const { id, publicImageUrl } = created.data.item;
  assert.equal((await app.request(publicImageUrl)).status, 200);
  const oldFile = path.join(root, "uploads/public", path.basename(publicImageUrl));
  const unlink = fs.unlinkSync;
  t.mock.method(fs, "unlinkSync", (file: fs.PathLike) => {
    if (file === oldFile) throw new Error("Fixture thumbnail is in use");
    unlink(file);
  });

  const saved = await request("PATCH", `/api/items/${id}`, owner, formOf({ title: "Folder artwork", sensitive: "true" }));
  assert.equal(saved.status, 200);
  assert.equal((await app.request(saved.data.item.publicImageUrl)).status, 200);
  assert.equal(existsSync(oldFile), true, "the old public file is still on disk");
  assert.equal((await app.request(publicImageUrl)).status, 404);
});

for (const mode of ["db", "disk"]) {
  test(`thumbnail responses do not store a clear image across a privacy edit (${mode})`, async (t) => {
    if (mode === "disk") useDisk(t);
    const created = await request("POST", "/api/items", owner, await photoForm({ title: "Art print" }));
    assert.equal(created.status, 201);
    const clear = await app.request(created.data.item.publicImageUrl);
    assert.equal(clear.status, 200);
    assert.match(clear.headers.get("cache-control") ?? "", /\bno-store\b/i);
    const edited = await request("PATCH", `/api/items/${created.data.item.id}`, owner, formOf({ title: "Art print", sensitive: "true" }));
    assert.equal(edited.status, 200);
    const current = await app.request(edited.data.item.publicImageUrl);
    assert.equal(current.status, 200);
    assert.equal(current.headers.get("content-type"), "image/jpeg");
    assert.match(current.headers.get("cache-control") ?? "", /\bno-store\b/i);
  });

  test(`editing regenerates a legacy derivative from the private artwork, not its mask label (${mode})`, async (t) => {
    if (mode === "disk") useDisk(t);
    const pixels = Buffer.alloc(800 * 600);
    pixels.fill(255, pixels.length / 2);
    const art = await sharp(pixels, { raw: { width: 800, height: 600, channels: 1 } }).png().toBuffer();
    const form = formOf({ title: "Two-tone art print", sensitive: "true" });
    form.set("photo", new File([art], "print.png", { type: "image/png" }));
    const created = await request("POST", "/api/items", owner, form);
    assert.equal(created.status, 201);
    const { id, publicImageUrl } = created.data.item;
    const [before] = (await client.execute("SELECT private_image_url FROM items WHERE id = ?", [id])).rows;

    // Legacy fixture: a distinct JPEG encoding of the same sharp black/white edge.
    const legacy = await sharp(art).jpeg({ quality: 55 }).toBuffer();
    if (mode === "disk") {
      fs.writeFileSync(path.join(root, "uploads/public", path.basename(publicImageUrl)), legacy);
    } else {
      const jpeg = `data:image/jpeg;base64,${legacy.toString("base64")}`;
      assert.notEqual(jpeg, before.private_image_url);
      await client.execute("UPDATE items SET public_image_url = ? WHERE id = ?", [jpeg, id]);
    }
    const edited = await request("PATCH", `/api/items/${id}`, owner, formOf({ title: "Updated art print" }));
    assert.equal(edited.status, 200);
    const thumbnail = await app.request(edited.data.item.publicImageUrl);
    assert.equal(thumbnail.status, 200);
    const column = await sharp(Buffer.from(await thumbnail.arrayBuffer()))
      .extract({ left: 400, top: 0, width: 1, height: 600 }).greyscale().raw().toBuffer();
    assert.ok(column[292] > column[150] + 20 && column[308] < column[450] - 20, "a fresh mask softens both sides of the edge");
    const [after] = (await client.execute("SELECT private_image_url FROM items WHERE id = ?", [id])).rows;
    assert.equal(after.private_image_url, before.private_image_url, "editing without a replacement preserves the private original");
  });
}

for (const mode of ["db", "disk"]) {
  test(`a readable original repairs a previously flagged clear photo (${mode})`, async (t) => {
    if (mode === "disk") useDisk(t);
    const created = await request("POST", "/api/items", owner, await photoForm({ title: "Fixture card holder" }));
    assert.equal(created.status, 201);
    const { id, publicImageUrl } = created.data.item;
    const clear = Buffer.from(await (await app.request(publicImageUrl)).arrayBuffer());
    await client.execute("UPDATE items SET sensitive = 1 WHERE id = ?", [id]);

    const edited = await request("PATCH", `/api/items/${id}`, owner, formOf({ title: "Updated card holder" }));
    assert.equal(edited.status, 200);
    assert.equal(edited.data.item.sensitive, true);
    const thumbnail = await app.request(edited.data.item.publicImageUrl);
    assert.equal(thumbnail.status, 200);
    assert.equal(clear.equals(Buffer.from(await thumbnail.arrayBuffer())), false, "the old clear JPEG must not be relabeled as masked");
  });
}

test("a form opened before a save is rejected until the reporter refreshes its revision", async () => {
  const created = await request("POST", "/api/items", owner, { title: "Original title" });
  const url = `/api/items/${created.data.item.id}`;
  const detail = await request("GET", url, owner);
  const initial = String(detail.data.item.editedAt || 0);
  const olderForm = formOf({ title: "Older form", expectedUpdatedAt: initial });
  const saved = await request("PATCH", url, owner, formOf({ title: "Saved title", expectedUpdatedAt: initial }));
  assert.equal(saved.status, 200);
  const stale = await request("PATCH", url, owner, olderForm);
  assert.equal(stale.status, 409);
  assert.match(stale.data.error, /refresh|reload/i);
  const refreshed = (await request("GET", url, owner)).data.item;
  assert.equal(refreshed.title, "Saved title");
  assert.equal(refreshed.editedAt, saved.data.item.editedAt);
  olderForm.set("expectedUpdatedAt", String(refreshed.editedAt));
  assert.equal((await request("PATCH", url, owner, olderForm)).status, 200);
});

test("a malformed provided revision is not treated as zero or omitted", async () => {
  const created = await request("POST", "/api/items", owner, { title: "Original title" });
  const url = `/api/items/${created.data.item.id}`;
  for (const value of ["", " 0", "0.0", "-1", "not a revision", "9007199254740992"]) {
    const edited = await request("PATCH", url, owner, formOf({ title: "Invalid revision", expectedUpdatedAt: value }));
    assert.equal(edited.status, 409, JSON.stringify(value));
    assert.match(edited.data.error, /refresh|reload/i);
  }
  assert.equal((await request("PATCH", url, owner, { title: "Null revision", expectedUpdatedAt: null })).status, 409);
  assert.equal((await request("GET", url, owner)).data.item.editedAt, null);
});

test("a successful save advances the stored revision even when the clock is behind it", async () => {
  const created = await request("POST", "/api/items", owner, { title: "Fixture clock" });
  const id = created.data.item.id;
  const revision = Date.now() + 60_000;
  await client.execute("UPDATE items SET updated_at = ? WHERE id = ?", [revision, id]);
  const edited = await request("PATCH", `/api/items/${id}`, owner, { title: "New title", expectedUpdatedAt: revision });
  assert.equal(edited.status, 200);
  assert.ok(edited.data.item.editedAt > revision, "a revision must strictly increase");
});

for (const replacement of [false, true]) {
  test(`an overlapping legacy save cannot revert another edit's mask (replacement=${replacement})`, async (t) => {
    useDisk(t);
    const files = () => ["public", "private"].flatMap((kind) => {
      const dir = path.join(root, "uploads", kind);
      return existsSync(dir) ? readdirSync(dir).map((name) => `${kind}/${name}`) : [];
    }).sort();
    const before = files();
    const created = await request("POST", "/api/items", owner, await photoForm({ title: "Original photo" }));
    assert.equal(created.status, 201);
    const { id, publicImageUrl } = created.data.item;
    const url = `/api/items/${id}`;

    // Finish the second save while the first is preparing its embedding, without timing sleeps.
    let winner: Awaited<ReturnType<typeof request>> | undefined;
    t.mock.method(getEmbeddingProvider(), "embedText", async (text: string) => {
      if (text.startsWith("Earlier draft")) {
        winner = await request("PATCH", url, owner, formOf({ title: "Saved card", category: "ID Card" }));
      }
      return null;
    });
    const fields = { title: "Earlier draft" };
    const late = await request("PATCH", url, owner, replacement ? await photoForm(fields) : formOf(fields));
    assert.equal(winner?.status, 200);
    assert.equal(late.status, 409);
    assert.match(late.data.error, /refresh|reload/i);
    const detail = (await request("GET", url)).data.item;
    assert.equal(detail.title, "Saved card");
    assert.equal(detail.sensitive, true);
    assert.equal(detail.publicImageUrl, winner.data.item.publicImageUrl);
    assert.equal((await app.request(publicImageUrl)).status, 404);
    const [row] = (await client.execute("SELECT private_image_url FROM items WHERE id = ?", [id])).rows;
    assert.deepEqual(files(), [...before, `public/${path.basename(detail.publicImageUrl)}`, `private/${path.basename(String(row.private_image_url))}`].sort());
  });
}


async function galleryForm(fields: Record<string, string>, colors: string[]) {
  const form = formOf(fields);
  for (const [index, background] of colors.entries()) {
    const bytes = await sharp({ create: { width: 32, height: 32, channels: 3, background } }).png().toBuffer();
    form.append("photo", new File([bytes], `photo-${index}.png`, { type: "image/png" }));
  }
  return form;
}

async function galleryBytes(urls: string[]): Promise<Buffer[]> {
  const bytes = [];
  for (const url of urls) {
    const response = await app.request(url);
    assert.equal(response.status, 200, url);
    assert.equal(response.headers.get("content-type"), "image/jpeg");
    assert.match(response.headers.get("cache-control") ?? "", /\bno-store\b/i);
    bytes.push(Buffer.from(await response.arrayBuffer()));
  }
  return bytes;
}

function storedGallery(id: string) {
  return client.execute({ sql: `SELECT 0 AS position, public_image_url, private_image_url FROM items WHERE id = ?
    UNION ALL SELECT position, public_image_url, private_image_url FROM item_photos WHERE item_id = ? ORDER BY position`, args: [id, id] });
}

test("five photos publish in order, with a compatible cover and only public gallery URLs", async () => {
  const colors = ["#cc1111", "#11cc11", "#1111cc", "#cccc11", "#cc11cc"];
  const created = await request("POST", "/api/items", owner, await galleryForm({
    type: "FOUND", title: "Five views of a camera", category: "Electronics", sensitive: "false",
  }, colors));
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const item = created.data.item;
  assert.equal(item.publicImageUrls.length, 5);
  assert.equal(item.publicImageUrl, item.publicImageUrls[0]);
  assert.equal(new Set(item.publicImageUrls).size, 5);
  const detail = await request("GET", `/api/items/${item.id}`);
  assert.deepEqual(detail.data.item.publicImageUrls, item.publicImageUrls);
  assert.doesNotMatch(JSON.stringify([created.data, detail.data]), /privateImageUrl|private_image_url|data:image|\/uploads\/private\//);
  const bytes = await galleryBytes(detail.data.item.publicImageUrls);
  for (const [index, image] of bytes.entries()) {
    const { channels } = await sharp(image).stats();
    const rgb = colors[index].slice(1).match(/../g)!.map(value => parseInt(value, 16));
    channels.slice(0, 3).forEach((channel, i) => assert.ok(Math.abs(channel.mean - rgb[i]) < 6, `Photo ${index} keeps its upload order`));
  }
  assert.equal((await app.request(`/api/items/${item.id}/photos/5`)).status, 404);
  assert.equal((await app.request(`/api/items/${item.id}/photos/-1`)).status, 404);
});

test("legacy single-photo and photo-less reports expose usable gallery arrays", async () => {
  const created = await request("POST", "/api/items", owner, await photoForm({ title: "Single photo notebook" }));
  assert.equal(created.status, 201);
  const [cover] = (await client.execute("SELECT public_image_url, private_image_url FROM items WHERE id = ?", [created.data.item.id])).rows;
  await client.execute(`INSERT INTO items (id, user_id, title, type, category, zone, description, public_image_url, private_image_url, occurred_at, created_at)
    VALUES ('legacy-single-gallery', ?, 'Legacy photo notebook', 'LOST', 'Stationery', 'AB4', '', ?, ?, 0, ?)`, [ownerId, cover.public_image_url, cover.private_image_url, Date.now()]);
  const legacy = (await request("GET", "/api/items/legacy-single-gallery")).data.item;
  assert.deepEqual(legacy.publicImageUrls, [legacy.publicImageUrl]);
  await galleryBytes(legacy.publicImageUrls);
  const empty = await request("POST", "/api/items", owner, { title: "No photo notebook" });
  assert.equal(empty.status, 201);
  assert.deepEqual((await request("GET", `/api/items/${empty.data.item.id}`)).data.item.publicImageUrls, []);
});

test("photo count and every file's size and format are checked on create and edit", async () => {
  const created = await request("POST", "/api/items", owner, await galleryForm({ title: "Validation gallery" }, ["#cc1111", "#11cc11"]));
  assert.equal(created.status, 201);
  const url = `/api/items/${created.data.item.id}`;
  const before = (await request("GET", url)).data.item;
  for (const method of ["POST", "PATCH"]) {
    const target = method === "POST" ? "/api/items" : url;
    const excess = await galleryForm({ title: "Rejected six-photo gallery" }, Array(6).fill("#31516f"));
    const tooMany = await request(method, target, owner, excess);
    assert.equal(tooMany.status, 400, JSON.stringify(tooMany.data));
    assert.match(tooMany.data.error, /5/);
    for (const [name, bytes, type] of [
      ["large.png", Buffer.alloc(4 * 1024 * 1024 + 1), "image/png"],
      ["corrupt.png", Buffer.from("not an image"), "image/png"],
      ["document.txt", Buffer.from("text file"), "text/plain"],
    ] as const) {
      const invalid = await galleryForm({ title: "Rejected second photo" }, ["#31516f"]);
      invalid.append("photo", new File([bytes], name, { type }));
      const result = await request(method, target, owner, invalid);
      assert.equal(result.status, 400, `${method} ${name}: ${JSON.stringify(result.data)}`);
    }
  }
  const after = (await request("GET", url)).data.item;
  assert.equal(after.title, before.title);
  assert.deepEqual(after.publicImageUrls, before.publicImageUrls);
  assert.equal(Number((await client.execute("SELECT COUNT(*) AS n FROM items WHERE title LIKE 'Rejected %'")).rows[0].n), 0);
});

test("the combined photo size is checked before publishing or replacing a gallery", async () => {
  const created = await request("POST", "/api/items", owner, await galleryForm({ title: "Keep the size-limited gallery" }, ["#cc1111", "#11cc11"]));
  assert.equal(created.status, 201);
  const url = `/api/items/${created.data.item.id}`;
  const before = (await storedGallery(created.data.item.id)).rows;
  const count = (await client.execute("SELECT COUNT(*) AS n FROM items")).rows[0].n;
  for (const method of ["POST", "PATCH"]) {
    const form = formOf({ title: "Reject the oversized gallery" });
    for (let i = 0; i < 2; i++) {
      form.append("photo", new File([Buffer.alloc(config.maxPhotoBytes / 2 + 512)], `photo-${i}.png`, { type: "image/png" }));
    }
    const rejected = await request(method, method === "POST" ? "/api/items" : url, owner, form);
    assert.equal(rejected.status, 400, JSON.stringify(rejected.data));
    assert.match(rejected.data.error, /total at most 4 MiB/);
  }
  assert.equal((await client.execute("SELECT COUNT(*) AS n FROM items")).rows[0].n, count);
  assert.deepEqual((await storedGallery(created.data.item.id)).rows, before);
  assert.equal((await request("GET", url)).data.item.title, "Keep the size-limited gallery");
});

test("edits preserve the whole gallery without uploads and replace it when new photos are supplied", async () => {
  const created = await request("POST", "/api/items", owner, await galleryForm({ title: "Camera gallery" }, ["#cc1111", "#11cc11", "#1111cc"]));
  assert.equal(created.status, 201);
  const url = `/api/items/${created.data.item.id}`;
  const original = await galleryBytes(created.data.item.publicImageUrls);
  const renamed = await request("PATCH", url, owner, { title: "Camera gallery, title corrected" });
  assert.equal(renamed.status, 200, JSON.stringify(renamed.data));
  assert.equal(renamed.data.item.publicImageUrls.length, 3);
  assert.deepEqual(await galleryBytes(renamed.data.item.publicImageUrls), original);
  const replaced = await request("PATCH", url, owner, await galleryForm({ title: "Camera with replacement photos" }, ["#cccc11", "#cc11cc"]));
  assert.equal(replaced.status, 200, JSON.stringify(replaced.data));
  assert.equal(replaced.data.item.publicImageUrls.length, 2);
  assert.equal(replaced.data.item.publicImageUrl, replaced.data.item.publicImageUrls[0]);
  assert.equal((await storedGallery(created.data.item.id)).rows.length, 2);
  assert.equal((await app.request(`${url}/photos/2`)).status, 404, "An old extra photo cannot remain published after replacement");
  assert.deepEqual((await request("GET", url)).data.item.publicImageUrls, replaced.data.item.publicImageUrls);
});

for (const mode of ["db", "disk"]) {
  test(`privacy edits mask every gallery image and preserve all private originals (${mode})`, async (t) => {
    if (mode === "disk") useDisk(t);
    const created = await request("POST", "/api/items", owner, await galleryForm({ title: "Gallery privacy check", category: "Accessories", sensitive: "false" }, ["#cc1111", "#11cc11", "#1111cc"]));
    assert.equal(created.status, 201);
    const { id, publicImageUrls } = created.data.item;
    const clear = await galleryBytes(publicImageUrls);
    const before = (await storedGallery(id)).rows;
    const edited = await request("PATCH", `/api/items/${id}`, owner, { title: "Masked gallery", sensitive: true });
    assert.equal(edited.status, 200, JSON.stringify(edited.data));
    assert.equal(edited.data.item.publicImageUrls.length, 3);
    assert.equal(edited.data.item.sensitive, true);
    const masked = await galleryBytes(edited.data.item.publicImageUrls);
    masked.forEach((bytes, i) => assert.equal(bytes.equals(clear[i]), false, `Photo ${i} must receive its own public mask`));
    const after = (await storedGallery(id)).rows;
    assert.deepEqual(after.map(row => row.private_image_url), before.map(row => row.private_image_url));
    assert.ok(after.every(row => row.public_image_url !== row.private_image_url));
    assert.doesNotMatch(JSON.stringify(edited.data), /privateImageUrl|private_image_url|data:image|\/uploads\/private\//);
    if (mode === "disk") for (const url of publicImageUrls) assert.equal((await app.request(url)).status, 404, "Retired clear disk photos cannot be fetched");
  });
}

test("an invalid later upload leaves no staged disk files and does not damage the previous gallery", async (t) => {
  useDisk(t);
  const files = () => ["public", "private"].flatMap(folder => {
    const directory = path.join(root, "uploads", folder);
    return existsSync(directory) ? readdirSync(directory).map(name => `${folder}/${name}`) : [];
  }).sort();
  const created = await request("POST", "/api/items", owner, await galleryForm({ title: "Keep the existing gallery" }, ["#cc1111", "#11cc11"]));
  assert.equal(created.status, 201);
  const url = `/api/items/${created.data.item.id}`;
  const beforeFiles = files();
  const beforeImages = await galleryBytes(created.data.item.publicImageUrls);
  for (const method of ["POST", "PATCH"]) {
    const invalid = await galleryForm({ title: "Reject the broken batch" }, ["#1111cc", "#cccc11"]);
    invalid.append("photo", new File([Buffer.from("broken third image")], "corrupt.png", { type: "image/png" }));
    const rejected = await request(method, method === "POST" ? "/api/items" : url, owner, invalid);
    assert.equal(rejected.status, 400, JSON.stringify(rejected.data));
    assert.deepEqual(files(), beforeFiles, "Every staged image from the rejected batch is cleaned up");
  }
  const current = (await request("GET", url)).data.item;
  assert.equal(current.title, "Keep the existing gallery");
  assert.deepEqual(await galleryBytes(current.publicImageUrls), beforeImages);
});
