import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, mock, test } from "node:test";
import nodemailer from "nodemailer";
import sharp from "sharp";

const cwd = process.cwd();
const root = mkdtempSync(path.join(process.env.CAMPUSFIND_TEST_TMP || tmpdir(), "campusfind-rescore-"));
process.chdir(root);
Object.assign(process.env, {
  NODE_ENV: "test", DOTENV_CONFIG_PATH: path.join(root, "no-dotenv"), DATABASE_URL: "file:./rescore.db",
  DATABASE_AUTH_TOKEN: "", AI_PROVIDER: "lexical", STORAGE_MODE: "db", JWT_SECRET: randomBytes(32).toString("hex"),
  ALLOWED_EMAIL_DOMAIN: "", SMTP_HOST: "127.0.0.1", SMTP_USER: "fixture", SMTP_PASS: "fixture", VERCEL: "",
});
let emails = 0;
mock.method(nodemailer, "createTransport", () => ({ sendMail: async () => { emails++; } }));
const { default: app } = await import("../src/app");
const { client } = await import("../src/db");
const { getEmbeddingProvider } = await import("../src/ai/provider");
let owner = "", finder = "", observer = "", staff = "";

async function request(method: string, url: string, cookie = "", body?: Record<string, unknown> | FormData) {
  const form = body instanceof FormData;
  const response = await app.request(url, {
    method, headers: { Cookie: cookie, ...(body && !form ? { "Content-Type": "application/json" } : {}) },
    body: form ? body : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json(), cookie: response.headers.get("set-cookie")?.split(";")[0] };
}

before(async () => {
  staff = (await request("POST", "/api/auth/login", "", { email: "desk@diu.edu.bd", password: "demo1234" })).cookie!;
  assert.ok(staff);
  for (const name of ["Owner", "Finder", "Observer"]) {
    const result = await request("POST", "/api/auth/register", "", { name, email: `rescore-${name}@diu.edu.bd`, password: "fixture-password" });
    assert.equal(result.status, 201);
    assert.ok(result.cookie);
    if (name === "Owner") owner = result.cookie;
    else if (name === "Finder") finder = result.cookie;
    else observer = result.cookie;
  }
});

test("feed supports explicit newest and oldest ordering", async () => {
  const older = await publish("LOST", owner, { title: "Sort contract older", category: "SortTestCategory", zone: "SortTestZone" });
  const newer = await publish("LOST", owner, { title: "Sort contract newer", category: "SortTestCategory", zone: "SortTestZone" });
  await client.execute({ sql: "UPDATE items SET created_at = ? WHERE id = ?", args: [1_000, older.id] });
  await client.execute({ sql: "UPDATE items SET created_at = ? WHERE id = ?", args: [2_000, newer.id] });

  const newest = await request("GET", "/api/items?type=LOST&category=SortTestCategory&zone=SortTestZone&sort=newest", observer);
  const oldest = await request("GET", "/api/items?type=LOST&category=SortTestCategory&zone=SortTestZone&sort=oldest", observer);
  assert.deepEqual(newest.data.items.map((item: any) => item.id), [newer.id, older.id]);
  assert.deepEqual(oldest.data.items.map((item: any) => item.id), [older.id, newer.id]);
});

after(() => { client.close(); process.chdir(cwd); mock.restoreAll(); });

const samplePhoto = new File([await sharp({ create: { width: 16, height: 16, channels: 3, background: "#31516f" } }).png().toBuffer()], "sample.png", { type: "image/png" });
function formOf(fields: Record<string, string>, photo?: File) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  if (photo) form.set("photo", photo);
  return form;
}

async function publish(type: "LOST" | "FOUND", cookie: string, fields: Record<string, string>) {
  const body = { ...fields, type };
  const res = await request("POST", "/api/items", cookie, type === "FOUND" ? formOf(body, samplePhoto) : body);
  assert.equal(res.status, 201);
  return res.data.item;
}

async function dashboardPair(lost: string, found: string) {
  const res = await request("GET", "/api/items/matches", staff);
  assert.equal(res.status, 200);
  return res.data.matches.find((m: any) => m.lostReport.id === lost && m.foundCandidate.id === found);
}

async function deliveryCounts() {
  return [Number((await client.execute("SELECT count(*) AS n FROM notifications WHERE title = 'Possible match'")).rows[0].n), emails];
}

for (const url of ["/api/items/preview-matches", "/api/items"]) {
  for (const multipart of [false, true]) {
    test(`${url} rejects explicit invalid occurrence times (${multipart ? "multipart" : "JSON"})`, async () => {
      const before = (await client.execute("SELECT COUNT(*) AS n FROM items")).rows;
      for (const occurredAt of ["not a date", "2025-02-29", "2024-04-31T11:30+06:00", "2026-01-01T24:00Z", "2024-06-01T12:00+09:67"]) {
        const fields = { type: "LOST", title: "Calendar check", occurredAt };
        const result = await request("POST", url, owner, multipart ? formOf(fields) : fields);
        assert.equal(result.status, 400, occurredAt);
        assert.match(result.data.error, /date|time|occurredAt/i);
      }
      if (!multipart) {
        for (const occurredAt of [null, false, {}, 9e15]) {
          assert.equal((await request("POST", url, owner, { type: "LOST", title: "Calendar check", occurredAt })).status, 400);
        }
        if (url.endsWith("preview-matches")) assert.equal((await request("POST", url, owner, { type: "LOST", occurredAt: "2026-02-30" })).status, 400);
      }
      assert.deepEqual((await client.execute("SELECT COUNT(*) AS n FROM items")).rows, before);
    });
  }
}

test("preview and publication share trimmed public fields and campus, offset and optional time handling", async () => {
  const fields = { title: "Claret fountain pen", description: "Engraved copper nib", category: "Accessories", zone: "AB4", locationDetail: "Desk 6" };
  const anchor = await request("POST", "/api/items", finder, formOf({ ...fields, type: "FOUND", occurredAt: "2024-02-29" }, samplePhoto));
  assert.equal(anchor.status, 201);
  const padded = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, `  ${v}  `]));
  const times = [
    ["2024-02-29", "2024-02-28T18:00:00Z"], ["2024-02-29T01:15", "2024-02-28T19:15:00Z"],
    [" 2024-02-28T23:45:30.125-03:30 ", "2024-02-29T03:15:30.125Z"], ["2024-02-29T01:15Z", "2024-02-29T01:15:00Z"],
    ["   ", null], [undefined, null],
  ] as const;
  for (const multipart of [false, true]) {
    for (const [occurredAt, expected] of times) {
      const draft = { ...padded, type: "LOST", ...(occurredAt === undefined ? {} : { occurredAt }) };
      const preview = await request("POST", "/api/items/preview-matches", owner, multipart ? formOf(draft) : draft);
      assert.equal(preview.status, 200);
      const candidate = preview.data.candidates.find((c: any) => c.id === anchor.data.item.id);
      assert.ok(candidate, "preview includes the matching published report");
      const saved = await request("POST", "/api/items", owner, multipart ? formOf(draft) : draft);
      assert.equal(saved.status, 201);
      const item = saved.data.item;
      for (const [key, value] of Object.entries(fields)) assert.equal(item[key], value, key);
      assert.equal(item.occurredAt, expected ? Date.parse(expected) : 0);
      const published = await dashboardPair(item.id, anchor.data.item.id);
      assert.equal(candidate.score, published.score);
      assert.deepEqual(candidate.reasons, published.reasons);
    }
  }
  assert.equal((await request("POST", "/api/items", owner, { ...fields, type: "LOST", occurredAt: 0 })).data.item.occurredAt, 0);
  const malformed = await request("POST", "/api/items/preview-matches", owner, { ...fields, title: { text: fields.title }, type: "LOST" });
  assert.deepEqual(malformed.data.candidates, [], "a malformed preview must not be ranked as text");
});

test("rescore hides weak suggestions without replacing IDs, reviving dismissals or replaying alerts", async () => {
  const title = "Blue silk scarf";
  const found = (await publish("FOUND", finder, { title })).id;
  const lost = (await request("POST", "/api/items", owner, { type: "LOST", title })).data.item.id;
  const dashboard = async (cookie: string) => (await request("GET", "/api/items/matches", cookie)).data.matches as any[];
  const match = (await dashboard(finder)).find((m) => m.lostReport.id === lost && m.foundCandidate.id === found);
  assert.ok(match);
  assert.deepEqual(await dashboard(observer), [], "unrelated accounts cannot browse other people’s leads");
  const visible = async (cookie: string) => (await dashboard(cookie)).find((m) => m.id === match.id);
  const refresh = async () => assert.equal((await request("POST", "/api/items/matches/rescore", finder)).status, 200);
  const retained = async () => Promise.all(["match_dismissals", "claims", "notifications"].map(async (table) => (await client.execute(`SELECT * FROM ${table} ORDER BY rowid`)).rows));
  assert.equal((await request("POST", "/api/claims", owner, { itemId: found, lostItemId: lost, proofText: "Fixture stitching detail" })).status, 201);
  assert.equal((await request("PATCH", `/api/items/matches/${match.id}/dismiss`, owner, { dismissed: true })).status, 200);
  const history = await retained(), mailCount = emails;
  assert.ok(mailCount > 0);
  await client.execute({ sql: "UPDATE matches SET score = 55, reasons_json = '[]' WHERE id = ?", args: [match.id] });
  assert.equal((await visible(finder)).score, 55, "the published cutoff is inclusive");
  await refresh();
  assert.deepEqual((await visible(finder)).reasons, match.reasons);
  assert.equal((await visible(finder)).score, match.score);
  assert.ok(!(await visible(owner)));

  await client.execute({ sql: "UPDATE items SET title = 'Red silk scarf' WHERE id = ?", args: [found] });
  await refresh();
  const row = (await client.execute({ sql: "SELECT score FROM matches WHERE id = ?", args: [match.id] })).rows[0];
  assert.ok(row && Number(row.score) < 55, "weak row is rescored in place");
  assert.ok(!(await visible(finder)), "weak row must not be served to the finder");
  assert.ok(!(await visible(finder)));

  await client.execute({ sql: "UPDATE items SET title = ? WHERE id = ?", args: [title, found] });
  await refresh();
  assert.equal((await visible(finder)).score, match.score);
  assert.ok(!(await visible(owner)), "dismissal survives requalification");
  assert.deepEqual(await retained(), history);
  assert.equal(emails, mailCount);
});

test("new match alerts label the ranking rather than implying proof of ownership", async () => {
  const title = "Silver pocket compass";
  const found = (await publish("FOUND", finder, { title })).id;
  const before = await deliveryCounts();
  const lost = (await request("POST", "/api/items", owner, { type: "LOST", title })).data.item.id;
  const stored = (await client.execute({ sql: "SELECT score FROM matches WHERE lost_item_id = ? AND found_item_id = ?", args: [lost, found] })).rows[0];
  const alert = (await request("GET", "/api/auth/notifications", owner)).data.notifications.find((n: any) => n.itemId === found && n.title.includes(title));
  assert.equal(alert?.title, `Possible match for “${title}”`);
  assert.ok(stored && Number(stored.score) >= 55);
  assert.match(alert.message, /not proof of ownership/i);
  assert.deepEqual(await deliveryCounts(), before.map((n) => n + 1));
});

test("unknown fields stay unknown in storage and evidence; preview and dashboard compare the same public sides", async () => {
  const a = { title: "White earbuds in a black case", category: "   ", zone: "", occurredAt: " ", locationDetail: "Window seat", privateVerificationDetail: "fixture-private", verifyPrompt: "fixture-prompt" };
  const b = { title: "Black earbuds in a white case", description: "Cloth sleeve", category: "Electronics", zone: "Annex", locationDetail: "Rear bench", occurredAt: "2025-07-01" };
  const lost = await publish("LOST", owner, a);
  const row = (await client.execute({ sql: "SELECT category, zone, occurred_at FROM items WHERE id = ?", args: [lost.id] })).rows[0];
  assert.deepEqual([row.category, row.zone, row.occurred_at, lost.location], ["", "", 0, "Window seat"]);
  const empty = await publish("LOST", owner, { title: "Locationless parcel" });
  assert.match(empty.location, /not specified|not provided|unknown/i);
  const draft = await request("POST", "/api/items/preview-matches", finder, { ...b, type: "FOUND" });
  const candidate = draft.data.candidates.find((c: any) => c.id === lost.id);
  assert.match(candidate.location, /not specified|not provided|unknown/i);
  const found = await publish("FOUND", finder, b);
  const published = await dashboardPair(lost.id, found.id);
  const e = published.evidence;
  assert.deepEqual(candidate.evidence, e);
  assert.equal(e.method, "lexical");
  assert.ok(e.shared.some((s: string) => /earbud/i.test(s)));
  const sideBySide = e.different.find((s: string) => s.includes(a.title) && s.includes(b.title));
  assert.ok(sideBySide, "quote the opposing titles rather than assigning colors to the object or case");
  assert.deepEqual(e.fields.find((field: any) => field.key === "locationDetail"), { key: "locationDetail", state: "missing", lost: null, found: null });
  assert.doesNotMatch(e.shared.join(" "), /black|white|zone|category|time/i);
  assert.doesNotMatch(e.different.join(" "), /category|zone|occurrence|sleeve/i);
  for (const name of ["category", "zone", "time", "description"]) assert.match(e.missing.join(" "), new RegExp(name, "i"));
  assert.doesNotMatch(JSON.stringify({ candidate, published }), /Window seat|Rear bench|fixture-private|fixture-prompt/);
  assert.doesNotMatch(JSON.stringify(e), /1970|no additional public/i);
});

test("private location cannot retrieve a report through public search", async () => {
  const secret = "qzxvCabinet918734";
  const report = await publish("LOST", owner, { title: "Purple accordion folder", zone: "Bashundhara City", publicSubplace: "North bookshop", locationDetail: secret });
  for (const cookie of ["", observer, finder]) {
    const result = await request("GET", `/api/items?q=${secret}`, cookie);
    assert.equal(result.status, 200);
    assert.ok(!result.data.items.some((item: any) => item.id === report.id));
  }
  assert.ok((await request("GET", "/api/items?q=North%20bookshop", observer)).data.items.some((item: any) => item.id === report.id));
});

test("42 is previewable, 41 is not, and neither is published; embeddings receive only supplied public fields", async (t) => {
  const inputs: string[] = [];
  t.mock.method(getEmbeddingProvider(), "embedText", async (text: string) => {
    inputs.push(text);
    return text === "Carryall" ? [1, 0.25] : [1, 0];
  });
  const at = await publish("FOUND", finder, { title: "Satchel" });
  const below = await publish("FOUND", finder, { title: "Carryall" });
  const draft = { type: "LOST", title: "Rucksack", privateVerificationDetail: "fixture-proof", verifyPrompt: "fixture-prompt" };
  const preview = (await request("POST", "/api/items/preview-matches", owner, draft)).data.candidates;
  assert.equal(preview.find((c: any) => c.id === at.id)?.score, 42);
  assert.ok(!preview.some((c: any) => c.id === below.id));
  const before = await deliveryCounts();
  const lost = await publish("LOST", owner, draft);
  assert.ok(!await dashboardPair(lost.id, at.id));
  assert.ok(!await dashboardPair(lost.id, below.id));
  assert.deepEqual(await deliveryCounts(), before);
  assert.deepEqual(inputs, ["Satchel", "Carryall", "Rucksack", "Rucksack"]);
});

test("the API reports the scoring method at write time, not today's vectors, reason prose or configured provider", async (t) => {
  const fields = { title: "Green enamel trombone", category: "Brass", zone: "Rehearsal room" };
  t.mock.method(getEmbeddingProvider(), "embedText", async () => [1, 0]);
  const found = await publish("FOUND", finder, fields);
  const preview = await request("POST", "/api/items/preview-matches", owner, { ...fields, type: "LOST" });
  assert.equal(preview.data.candidates.find((c: any) => c.id === found.id)?.evidence?.method, "neural-assisted");
  const lost = await publish("LOST", owner, fields);
  const read = () => dashboardPair(lost.id, found.id);
  const original = await read();
  assert.equal(original.evidence.method, "neural-assisted");
  assert.deepEqual(original.reasons, ["Semantic match (100%)", "Same zone (Rehearsal room)", "Same category (Brass)"]);
  await client.execute({ sql: "UPDATE items SET embedding_json = '[1,0,0]' WHERE id = ?", args: [found.id] });
  assert.equal((await read()).evidence.method, "neural-assisted", "a GET cannot rewrite scoring history");
  const before = await deliveryCounts();
  assert.equal((await request("POST", "/api/items/matches/rescore", owner)).status, 200);
  assert.equal((await read()).evidence.method, "lexical", "incompatible dimensions actually fall back");
  await client.execute({ sql: "UPDATE matches SET reasons_json = ? WHERE id = ?", args: [JSON.stringify(["Semantic match (91%)"]), original.id] });
  const legacy = await read();
  assert.equal(legacy.evidence.method, "unrecorded");
  assert.deepEqual(legacy.reasons, ["Semantic match (91%)"]);
  assert.equal((await request("PATCH", `/api/items/${found.id}`, finder, fields)).status, 200);
  const edited = await read();
  assert.equal(edited.id, original.id);
  assert.equal(edited.evidence.method, "neural-assisted");
  assert.deepEqual(await deliveryCounts(), before, "neither rescore nor edit sends notices or mail");
});

for (const type of ["LOST", "FOUND"] as const) {
  test(`${type} publication stores all qualifying pairs but notifies only for a distinct leader`, async () => {
    const other = type === "LOST" ? "FOUND" : "LOST";
    const poster = type === "LOST" ? owner : finder, counterpart = type === "LOST" ? finder : owner;
    const title = type === "LOST" ? "Bronze knurled caliper" : "Gold lacquer pendulum";
    const fields = { title, zone: `Bench ${type}`, category: "Instruments", occurredAt: "2024-11-20" };
    const weak = await publish(other, counterpart, { title });
    const strong = await publish(other, counterpart, fields);
    const before = await deliveryCounts();
    const incoming = await publish(type, poster, fields);
    for (const candidate of [weak, strong]) {
      assert.ok(await dashboardPair(type === "LOST" ? incoming.id : candidate.id, type === "FOUND" ? incoming.id : candidate.id));
    }
    const notices = (await request("GET", "/api/auth/notifications", owner)).data.notifications;
    assert.ok(notices.some((n: any) => n.itemId === (type === "LOST" ? strong.id : incoming.id) && n.title.startsWith("Possible match for")));
    assert.deepEqual(await deliveryCounts(), before.map((n) => n + 1));
  });
}

test("a close preview-only runner-up can veto a publication alert without hiding the leading match", async () => {
  const strong = await publish("FOUND", finder, { title: "Yellow fluted sextant" });
  const runner = await publish("FOUND", finder, { title: "Yellow brass sextant" });
  const fields = { type: "LOST", title: strong.title };
  const preview = (await request("POST", "/api/items/preview-matches", owner, fields)).data.candidates;
  assert.equal(preview.find((c: any) => c.id === runner.id)?.score, 50);
  const before = await deliveryCounts();
  const incoming = await publish("LOST", owner, fields);
  assert.equal((await dashboardPair(incoming.id, strong.id)).score, 57);
  assert.ok(!await dashboardPair(incoming.id, runner.id));
  assert.deepEqual(await deliveryCounts(), before);
});

for (const scenario of ["tie", "generic", "self", "claimed", "unrelated"] as const) {
  test(`${scenario} publication does not alert`, async () => {
    const title = { tie: "Pink carved shuttle", generic: "Black leather wallet", self: "Orange folded sextant", claimed: "Purple etched thimble", unrelated: "Red wallet" }[scenario];
    const fields = { title, zone: `Bench ${scenario}`, category: `Fixture ${scenario}`, occurredAt: "2023-01-09" };
    const candidate = await publish("FOUND", scenario === "self" ? owner : finder, fields);
    const second = scenario === "tie" ? await publish("FOUND", finder, fields) : undefined;
    if (scenario === "claimed") await client.execute({ sql: "UPDATE items SET status = 'CLAIMED', step = 3 WHERE id = ?", args: [candidate.id] });
    const before = await deliveryCounts();
    const incoming = await publish("LOST", owner, { ...fields, title: scenario === "unrelated" ? "Green umbrella" : title });
    assert.equal(Boolean(await dashboardPair(incoming.id, candidate.id)), scenario !== "unrelated");
    if (second) assert.ok(await dashboardPair(incoming.id, second.id));
    assert.deepEqual(await deliveryCounts(), before);
  });
}

test("filtered feed shares one lazy query embedding, including an unavailable result", async (t) => {
  const fields = { zone: "Optics lab", category: "Feed fixtures" };
  const a = await publish("FOUND", finder, { ...fields, title: "Scope north" });
  const b = await publish("FOUND", finder, { ...fields, title: "Scope south" });
  await publish("LOST", owner, { ...fields, title: "Scope west" });
  await publish("FOUND", finder, { ...fields, zone: "Annex", title: "Scope east" });
  await client.execute({ sql: "UPDATE items SET embedding_json = '[1,0]' WHERE category = ?", args: [fields.category] });
  let vector: number[] | null = [1, 0];
  const embed = t.mock.method(getEmbeddingProvider(), "embedText", async () => vector);
  const feed = async (q: string, zone = fields.zone) => (await request("GET", `/api/items?${new URLSearchParams({ ...fields, type: "FOUND", zone, q })}`)).data.items;
  const ids = (rows: any[]) => rows.map((r) => r.id).sort();
  for (const q of ["", "scope"]) assert.deepEqual(ids(await feed(q)), [a.id, b.id].sort());
  assert.deepEqual(await feed("prism", "Not listed"), []);
  assert.equal(embed.mock.callCount(), 0);
  assert.deepEqual(ids(await feed("prism")), [a.id, b.id].sort());
  assert.equal(embed.mock.callCount(), 1);
  vector = null;
  assert.deepEqual(await feed("prism"), []);
  assert.equal(embed.mock.callCount(), 2, "a failed embedding is shared but not cached across requests");
  await client.execute({ sql: "UPDATE items SET embedding_json = NULL WHERE category = ?", args: [fields.category] });
  assert.deepEqual(await feed("prism"), []);
  assert.equal(embed.mock.callCount(), 2, "no stored vectors to compare");
});

test("an interrupted refresh does not expose partially updated scores", async () => {
  for (const title of ["Cobalt pencil", "Amber teapot"]) {
    const fields = { title, category: "Fixture", zone: "Desk" };
    await publish("FOUND", finder, fields);
    await publish("LOST", owner, fields);
  }
  await client.execute("UPDATE matches SET score = 56, reasons_json = '[]'");
  const snapshot = async () => (await client.execute("SELECT id, score, reasons_json FROM matches ORDER BY id")).rows;
  const before = await snapshot();
  assert.ok(before.length >= 2);
  await client.execute(`CREATE TRIGGER fail_second_score BEFORE UPDATE ON matches
    WHEN EXISTS (SELECT 1 FROM matches WHERE score != 56 OR reasons_json != '[]')
    BEGIN SELECT RAISE(ABORT, 'interrupted refresh'); END`);
  try {
    assert.equal((await request("POST", "/api/items/matches/rescore", finder)).status, 500);
    assert.deepEqual(await snapshot(), before);
  } finally { await client.execute("DROP TRIGGER fail_second_score"); }
});
