import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import sharp from "sharp";

const previous = process.cwd();
const root = mkdtempSync(path.join(process.env.CAMPUSFIND_TEST_TMP || tmpdir(), "campusfind-identity-"));
process.chdir(root);
Object.assign(process.env, {
  NODE_ENV: "test", DEMO_MODE: "true", DOTENV_CONFIG_PATH: path.join(root, "missing-dotenv"),
  DATABASE_URL: "file:./identity.db", DATABASE_AUTH_TOKEN: "", AI_PROVIDER: "lexical", STORAGE_MODE: "db",
  JWT_SECRET: randomBytes(32).toString("hex"), HANDOVER_KEY: randomBytes(32).toString("hex"),
  SMTP_HOST: "", ALLOWED_EMAIL_DOMAIN: "", VERCEL: "", RENDER: "",
});
const { default: app } = await import("../src/app");
const { client } = await import("../src/db");

async function request(method: string, url: string, cookie = "", body?: unknown) {
  const form = body instanceof FormData;
  const response = await app.request(url, {
    method, headers: { Cookie: cookie, ...(!form && body !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: form ? body : body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json(), cookie: response.headers.get("set-cookie")?.split(";")[0] || "" };
}

let owner = "", finder = "", staff = "", ownerId = "", finderId = "";
const fields = { title: "Violet canvas backpack with a yellow fox patch", category: "Backpack", zone: "DIU Library", description: "Canvas backpack with yellow fox patch and bronze buckles", occurredAt: "2026-11-29T12:00+06:00" };
before(async () => {
  for (const [name, email, studentId] of [["Private Owner", "private-owner@example.test", "O-IDENTITY-17"], ["Private Finder", "private-finder@example.test", "F-IDENTITY-23"]]) {
    const result = await request("POST", "/api/auth/register", "", { name, email, password: "fixture-password", studentId });
    assert.equal(result.status, 201);
    if (name === "Private Owner") { owner = result.cookie; ownerId = result.data.user.id; }
    else { finder = result.cookie; finderId = result.data.user.id; }
    await client.execute({ sql: "UPDATE users SET student_id=? WHERE email=?", args: [studentId, email] });
  }
  staff = (await request("POST", "/api/auth/login", "", { email: "desk@diu.edu.bd", password: "demo1234" })).cookie;
});
after(() => { client.close(); process.chdir(previous); });

function assertHidden(row: any) {
  assert.equal(row.anonymous, true);
  assert.equal(row.reporter, null);
  assert.equal(row.isOwn, false);
  assert.ok(!("userId" in row));
  assert.doesNotMatch(JSON.stringify(row), /Private Owner|Private Finder|private-owner|private-finder|IDENTITY-/);
  assert.ok(!JSON.stringify(row).includes(ownerId));
  assert.ok(!JSON.stringify(row).includes(finderId));
}

test("named reports show a name while anonymity is persisted and enforced on every report view", async () => {
  const created = await request("POST", "/api/items", owner, { ...fields, type: "LOST", privateVerificationDetail: "Hidden violet lining" });
  assert.equal(created.status, 201);
  const id = created.data.item.id;
  const named = (await request("GET", `/api/items/${id}`)).data.item;
  assert.equal(named.anonymous, false);
  assert.deepEqual(named.reporter, { name: "Private Owner" });
  assert.doesNotMatch(JSON.stringify(named), /example.test|IDENTITY-/);

  for (const anonymous of ["no", 1, null])
    assert.equal((await request("PATCH", `/api/items/${id}`, owner, { anonymous })).status, 400);
  const edited = await request("PATCH", `/api/items/${id}`, owner, { anonymous: true });
  assert.equal(edited.status, 200);
  assert.equal(edited.data.item.anonymous, true);
  assert.equal(edited.data.item.isOwn, true);
  assert.equal(edited.data.item.userId, ownerId);
  assert.equal((await request("PATCH", `/api/items/${id}`, owner, { description: fields.description })).data.item.anonymous, true);
  for (const cookie of ["", finder]) {
    assertHidden((await request("GET", `/api/items/${id}`, cookie)).data.item);
    assertHidden((await request("GET", "/api/items", cookie)).data.items.find((r: any) => r.id === id));
    assertHidden((await request("GET", "/api/items?q=violet", cookie)).data.items.find((r: any) => r.id === id));
    assertHidden((await request("GET", "/api/ui/places/diu/activity", cookie)).data.reports.find((r: any) => r.id === id));
    const zones = (await request("GET", "/api/ui/places/diu/zone-activity", cookie)).data;
    assertHidden([...zones.zones.flatMap((z: any) => z.items), ...zones.unspecified.items].find((r: any) => r.id === id));
  }
  for (const url of [`/api/items/${id}`, "/api/items", "/api/ui/places/diu/activity", "/api/ui/places/diu/zone-activity", "/api/claims/my-activity"]) {
    const data = (await request("GET", url, staff)).data;
    const row = data.item || [...(data.items || []), ...(data.reports || []), ...(data.myReports || []), ...(data.zones || []).flatMap((z: any) => z.items), ...(data.unspecified?.items || [])].find((r: any) => r.id === id);
    assert.equal(row.anonymous, true);
    assert.deepEqual(row.reporter, { id: ownerId, name: "Private Owner", email: "private-owner@example.test", studentId: "O-IDENTITY-17" });
  }
  const preview = await request("POST", "/api/items/preview-matches", finder, { ...fields, type: "FOUND" });
  assertHidden(preview.data.candidates.find((r: any) => r.id === id));

  const photo = new FormData();
  for (const [key, value] of Object.entries({ ...fields, type: "FOUND", anonymous: "true", privateVerificationDetail: "Hidden violet lining" })) photo.set(key, value);
  photo.set("photo", new File([await sharp({ create: { width: 16, height: 16, channels: 3, background: "#786397" } }).png().toBuffer()], "bag.png", { type: "image/png" }));
  const found = await request("POST", "/api/items", finder, photo);
  assert.equal(found.status, 201);
  const foundId = found.data.item.id;
  const pairs = (await request("GET", "/api/items/matches", owner)).data.matches;
  const pair = pairs.find((m: any) => m.lostReport.id === id && m.foundCandidate.id === foundId);
  assert.ok(pair);
  assert.equal(pair.lostReport.isOwn, true);
  assertHidden(pair.foundCandidate);
  const staffPair = (await request("GET", "/api/items/matches", staff)).data.matches.find((m: any) => m.id === pair.id);
  assert.equal(staffPair.foundCandidate.reporter.email, "private-finder@example.test");

  const claim = await request("POST", "/api/claims", owner, { itemId: foundId, lostItemId: id, proofText: "Hidden violet lining" });
  assert.equal(claim.status, 201);
  const incoming = (await request("GET", "/api/claims/my-activity", finder)).data.incomingClaims.find((c: any) => c.id === claim.data.claimId);
  assert.equal(incoming.claimantAnonymous, true);
  assert.equal(incoming.claimantName, "Anonymous");
  assert.ok(!("claimantId" in incoming));
  assert.equal(incoming.claimantEmail, "");
  assert.equal(incoming.claimantStudentId, "");
  assert.equal((await request("PATCH", `/api/claims/${claim.data.claimId}/review`, finder, { decision: "APPROVED" })).status, 200);
  const outgoing = (await request("GET", "/api/claims/my-activity", owner)).data.outgoingClaims.find((c: any) => c.id === claim.data.claimId);
  assert.equal(outgoing.contactEmail, null);
  assertHidden(outgoing);
  const staffClaim = (await request("GET", "/api/claims/my-activity", staff)).data.incomingClaims.find((c: any) => c.id === claim.data.claimId);
  assert.equal(staffClaim.claimantName, "Private Owner");
  assert.equal(staffClaim.claimantEmail, "private-owner@example.test");
});

test("a report can return to named posting while omitted edits preserve the choice", async () => {
  const created = await request("POST", "/api/items", owner, { ...fields, type: "LOST", anonymous: true });
  assert.equal(created.status, 201);
  const id = created.data.item.id;
  assertHidden((await request("GET", `/api/items/${id}`)).data.item);
  const form = new FormData();
  form.set("anonymous", "false");
  assert.equal((await request("PATCH", `/api/items/${id}`, owner, form)).status, 200);
  assert.deepEqual((await request("GET", `/api/items/${id}`)).data.item.reporter, { name: "Private Owner" });
});
