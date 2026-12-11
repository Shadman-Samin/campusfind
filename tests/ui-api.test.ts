import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { before, after, test } from "node:test";
import sharp from "sharp";

const previous = process.cwd();
const root = mkdtempSync(path.join(process.env.CAMPUSFIND_TEST_TMP || tmpdir(), "campusfind-ui-api-"));
process.chdir(root);
Object.assign(process.env, { NODE_ENV: "test", DEMO_MODE: "true", DOTENV_CONFIG_PATH: path.join(root, "missing-dotenv"),
  DATABASE_URL: "file:./ui.db", DATABASE_AUTH_TOKEN: "", AI_PROVIDER: "lexical", STORAGE_MODE: "db",
  JWT_SECRET: randomBytes(32).toString("hex"), HANDOVER_KEY: randomBytes(32).toString("hex"),
  SMTP_HOST: "", ALLOWED_EMAIL_DOMAIN: "", VERCEL: "", RENDER: "" });
const { default: app } = await import("../src/app");
const { client } = await import("../src/db");

async function request(method: string, url: string, cookie = "", body?: unknown) {
  const form = body instanceof FormData;
  const result = await app.request(url, { method, headers: { Cookie: cookie, ...(!form && body !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: form ? body : body === undefined ? undefined : JSON.stringify(body) });
  return { status: result.status, data: await result.json(), cookie: result.headers.get("set-cookie")?.split(";")[0] || "" };
}
let owner = "", finder = "", stranger = "", staff = "", lostId = "", foundId = "";
before(async () => {
  assert.equal((await request("GET", "/api/health")).status, 200);
  for (const name of ["Owner", "Finder", "Stranger"]) {
    const result = await request("POST", "/api/auth/register", "", { name, email: `ui-${name}@example.test`, password: "fixture-password" });
    assert.equal(result.status, 201);
    if (name === "Owner") owner = result.cookie;
    else if (name === "Finder") finder = result.cookie;
    else stranger = result.cookie;
  }
  staff = (await request("POST", "/api/auth/login", "", { email: "desk@diu.edu.bd", password: "demo1234" })).cookie;
  const fields = { title: "Grey canvas backpack with a daffodil patch", category: "Bag", zone: "Farmgate", description: "Canvas backpack with a yellow daffodil patch", occurredAt: "2026-11-29T12:00+06:00" };
  lostId = (await request("POST", "/api/items", owner, { ...fields, type: "LOST", privateVerificationDetail: "Private lining detail" })).data.item.id;
  const form = new FormData();
  for (const [key, value] of Object.entries({ ...fields, type: "FOUND", verifyPrompt: "Describe the hidden lining.", privateVerificationDetail: "Private lining detail" })) form.set(key, value);
  form.set("photo", new File([await sharp({ create: { width: 16, height: 16, channels: 3, background: "#53785b" } }).png().toBuffer()], "bag.png", { type: "image/png" }));
  const found = await request("POST", "/api/items", finder, form);
  assert.equal(found.status, 201);
  foundId = found.data.item.id;
});
after(() => { client.close(); process.chdir(previous); });

test("saved searches retain colour and a Dhaka start date for restoration and notifications", async () => {
  const { matchesSavedSearch } = await import("../src/services/watchlists");
  const search = { name: "Turquoise bottles", category: "Bottle", colour: "  Turquoise  ", since: "2026-11-29" };
  const created = await request("POST", "/api/watchlists/searches", stranger, search);
  assert.equal(created.status, 201);
  const saved = (await request("GET", "/api/watchlists", stranger)).data.searches.find((row: any) => row.id === created.data.search.id);
  const query = JSON.parse(saved.queryJson);
  assert.equal(query.colour, "turquoise");
  assert.equal(query.since, "2026-11-29");
  assert.equal((await request("POST", "/api/watchlists/searches", stranger, { ...search, colour: "TURQUOISE" })).status, 409);
  assert.equal((await request("POST", "/api/watchlists/searches", stranger, { ...search, colour: "blue" })).status, 201);
  assert.equal((await request("POST", "/api/watchlists/searches", stranger, { ...search, since: "2026-02-30" })).status, 400);
  const report = { type: "FOUND", category: "Bottle", title: "Turquoise insulated bottle", description: "Copper cap", zone: "Farmgate", occurredAt: Date.parse("2026-11-29T00:00:00+06:00") };
  assert.equal(matchesSavedSearch(report, query), true);
  assert.equal(matchesSavedSearch({ ...report, occurredAt: report.occurredAt - 1 }, query), false);
  assert.equal(matchesSavedSearch({ ...report, title: "Blue insulated bottle" }, query), false);
  assert.equal(matchesSavedSearch({ ...report, occurredAt: 0, createdAt: report.occurredAt }, query), true);
  assert.equal((await request("POST", "/api/watchlists/searches", stranger, { q: "polish compatibility" })).status, 201);
  assert.equal((await request("POST", "/api/watchlists/searches", stranger, { q: "polish compatibility", colour: "", since: "" })).status, 409, "empty added filters keep existing saved-search identity");
});

test("verification questions never appear in public listings or details", async () => {
  for (const cookie of ["", owner, finder, staff]) {
    const detail = (await request("GET", `/api/items/${foundId}`, cookie)).data.item;
    assert.ok(!("verifyPrompt" in detail));
    const feed = (await request("GET", "/api/items", cookie)).data.items;
    assert.ok(feed.every((row: any) => !("verifyPrompt" in row)));
  }
});

test("claim questions require sign in and are only offered for available found reports", async () => {
  assert.equal((await request("GET", `/api/items/${foundId}/claim-question`)).status, 401);
  const question = await request("GET", `/api/items/${foundId}/claim-question`, owner);
  assert.equal(question.status, 200);
  assert.equal(question.data.question, "Describe the hidden lining.");
  assert.equal((await request("GET", `/api/items/${lostId}/claim-question`, owner)).status, 409);
});

test("possible matches are scoped to either report owner; staff retain the review view", async () => {
  const pair = (rows: any[]) => rows.find(row => row.lostReport.id === lostId && row.foundCandidate.id === foundId);
  for (const cookie of [owner, finder, staff]) assert.ok(pair((await request("GET", "/api/items/matches", cookie)).data.matches));
  assert.deepEqual((await request("GET", "/api/items/matches", stranger)).data.matches, []);
  const match = pair((await request("GET", "/api/items/matches", owner)).data.matches);
  assert.equal((await request("PATCH", `/api/items/matches/${match.id}/dismiss`, stranger, { dismissed: true })).status, 403);
});

test("unrelated rescore cannot alter another person's stored pair", async () => {
  await client.execute({ sql: "UPDATE matches SET score=56 WHERE lost_item_id=? AND found_item_id=?", args: [lostId, foundId] });
  assert.equal((await request("POST", "/api/items/matches/rescore", stranger)).data.updated, 0);
  const score = () => client.execute({ sql: "SELECT score FROM matches WHERE lost_item_id=? AND found_item_id=?", args: [lostId, foundId] });
  assert.equal((await score()).rows[0].score, 56);
  assert.ok((await request("POST", "/api/items/matches/rescore", owner)).data.updated > 0);
  assert.notEqual((await score()).rows[0].score, 56);
});

test("bands derive from existing distinctive evidence, never a high score alone", async () => {
  const rows = (await request("GET", "/api/items/matches", owner)).data.matches;
  for (const row of rows) {
    assert.ok(["Strong lead", "Possible match"].includes(row.band));
    assert.equal(row.band === "Strong lead", row.distinctive);
    assert.ok(row.plainReasons.length > 0);
    assert.doesNotMatch(row.plainReasons.join(" "), /semantic|lexical|NLP|weight|contribution|\b100\b/i);
  }
});

test("profile updates only the current display name and reject privileged fields", async () => {
  assert.equal((await request("PATCH", "/api/auth/me", "", { name: "Changed" })).status, 401);
  for (const body of [{ name: "X" }, { name: "Changed", role: "staff" }, { name: "Changed", email: "replacement@example.test" }])
    assert.equal((await request("PATCH", "/api/auth/me", owner, body)).status, 400);
  const saved = await request("PATCH", "/api/auth/me", owner, { name: "  Ayesha Rahman  " });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.user.name, "Ayesha Rahman");
  const current = (await request("GET", "/api/auth/me", owner)).data.user;
  assert.equal(current.name, "Ayesha Rahman");
  assert.equal(current.email, "ui-owner@example.test");
  assert.equal(current.role, "student");
});

test("place read adapters use the campus report IDs and never expose private proof", async () => {
  const list = await request("GET", "/api/ui/places");
  assert.equal(list.status, 200);
  assert.ok(list.data.places.find((place: any) => place.id === "metro-farmgate").reportCount >= 2);
  const placeIds = list.data.places.map((place: any) => place.id);
  const { campusPlaceFor } = await import("../src/routes/ui");
  const expected = new Map(placeIds.map((id: string) => [id, { lost: 0, found: 0, returned: 0, sightings: 0, reportCount: 0 }]));
  const reports = (await client.execute("SELECT type, zone, status FROM items WHERE status != 'WITHDRAWN'")).rows;
  for (const report of reports) {
    const counts = expected.get(campusPlaceFor(String(report.zone)))!;
    counts.reportCount++;
    if (report.status === "RETURNED") counts.returned++;
    else if (report.type === "LOST") counts.lost++;
    else if (report.type === "FOUND") counts.found++;
  }
  const sightings = (await client.execute("SELECT i.zone FROM ui_case_notes n JOIN items i ON i.id = n.item_id WHERE n.kind = 'sighting' AND i.status != 'WITHDRAWN'")).rows;
  for (const sighting of sightings) expected.get(campusPlaceFor(String(sighting.zone)))!.sightings++;
  for (const place of list.data.places) assert.deepEqual({ ...place.counts, reportCount: place.reportCount }, expected.get(place.id));
  assert.ok(placeIds.includes("metro-uttara-center"));
  assert.ok(!placeIds.includes("diu-library"));
  assert.ok(list.data.places.every((place: any) => place.has_zones), "every listed place has an explorer scene");
  for (const id of placeIds) assert.ok((await request("GET", `/api/ui/places/${id}/zones`)).data.zones.length > 0, `${id} has selectable scene zones`);
  const activity = await request("GET", "/api/ui/places/metro-farmgate/activity");
  assert.equal(activity.status, 200);
  for (const id of [lostId, foundId]) assert.ok(activity.data.reports.some((row: any) => row.id === id));
  assert.doesNotMatch(JSON.stringify(activity.data), /Private lining detail|Describe the hidden lining/);
  const zones = await request("GET", "/api/ui/places/metro-farmgate/zone-activity", stranger);
  assert.equal(zones.status, 200);
  assert.deepEqual(zones.data.matches, []);
  assert.ok(zones.data.unspecified.items.some((row: any) => row.id === foundId));
  assert.ok((await request("GET", "/api/ui/places/metro-farmgate/zones")).data.zones.length >= 8);
});

test("explorer area names project back to supported venue markers without leaking private proof", async () => {
  const cases = [
    { place: "diu", zone: "AB4 · Inspiration Building / AB-1", marker: "ab1-inspiration" },
    { place: "diu", zone: "AB4 · Basketball Ground", marker: "basketball-ground" },
    { place: "diu", zone: "AB4 · Gate 02", marker: "gate-2-3" },
    { place: "metro-farmgate", zone: "Farmgate Metro Station · North entrance", marker: "entrance-north" },
    { place: "metro-farmgate", zone: "Farmgate Metro Station · Stairs and lifts", marker: "stairs-lifts" },
    { place: "diu", zone: "AB4 · cafeteria", marker: "diu-cafeteria" },
    { place: "diu", zone: "AB4", marker: "ab4-knowledge-tower" },
    { place: "diu", zone: "DIU Central Library", marker: "diu-campus-grounds" },
    { place: "metro-farmgate", zone: "Farmgate entrance north", marker: "entrance-north" },
    { place: "diu", zone: "AB4 · North entrance", marker: null },
    { place: "metro-farmgate", zone: "Farmgate Metro Station · Basketball Ground", marker: null },
  ];
  for (const [index, { place, zone, marker }] of cases.entries()) {
    const created = await request("POST", "/api/items", owner, {
      type: "LOST", title: `Grey compass case ${index + 1}`, category: "Other", zone,
      privateVerificationDetail: "A hidden inscription that must stay private",
    });
    assert.equal(created.status, 201);
    const activity = await request("GET", `/api/ui/places/${place}/zone-activity`);
    assert.equal(activity.status, 200);
    const group = marker ? activity.data.zones.find((row: any) => row.id === marker) : activity.data.unspecified;
    assert.ok(group, `supported area ${marker}`);
    const report = group.items.find((row: any) => row.id === created.data.item.id);
    assert.ok(report, `${zone} should project to ${marker || "the broad place"}`);
    assert.equal(report.zone_id, marker);
    assert.doesNotMatch(JSON.stringify(activity.data), /hidden inscription|privateVerificationDetail|verifyPrompt/);
  }
});

test("every explorer area survives reporting through its full venue and area name", async () => {
  const places = (await request("GET", "/api/ui/places")).data.places;
  let id = "";
  try {
    for (const place of places) {
      const zones = (await request("GET", `/api/ui/places/${place.id}/zones`)).data.zones;
      for (const area of zones) {
        const zone = `${place.name} · ${area.name}`;
        const saved = id
          ? await request("PATCH", `/api/items/${id}`, owner, { zone })
          : await request("POST", "/api/items", owner, { type: "LOST", title: "Small orange stationery pouch", category: "Other", zone,
              privateVerificationDetail: "A concealed violet stitch" });
        assert.equal(saved.status, id ? 200 : 201, `${place.id}: ${area.name} can be reported`);
        id ||= saved.data.item.id;
        const { data } = await request("GET", `/api/ui/places/${place.id}/zone-activity`);
        const group = data.zones.find((entry: any) => entry.id === area.id);
        assert.ok(group?.items.some((entry: any) => entry.id === id && entry.zone_id === area.id), `${zone} maps back to its own area`);
        assert.ok(!data.unspecified.items.some((entry: any) => entry.id === id), `${zone} does not fall back to unspecified`);
        assert.doesNotMatch(JSON.stringify(data), /concealed violet stitch|privateVerificationDetail|privateLocationDetail/);
      }
    }
  } finally {
    if (id) assert.equal((await request("POST", `/api/ui/items/${id}/withdraw`, owner, {})).status, 200);
  }
});

test("sightings protect contact details and notify the report owner", async () => {
  assert.equal((await request("POST", `/api/ui/items/${lostId}/sightings`, "", { text: "Near the ticket counter" })).status, 401);
  const sent = await request("POST", `/api/ui/items/${lostId}/sightings`, stranger, { text: "Near the ticket counter. Call ০১৭১২৩৪৫৬৭৮ or person@example.test" });
  assert.equal(sent.status, 201);
  const rows = (await request("GET", `/api/ui/items/${lostId}/sightings`)).data.sightings;
  assert.ok(rows.some((row: any) => row.id === sent.data.sighting.id));
  assert.doesNotMatch(JSON.stringify(rows), /০১৭১২৩৪৫৬৭৮|01712345678|person@example.test/);
  assert.match(JSON.stringify(rows), /contact detail protected/);
  assert.ok((await request("GET", "/api/auth/notifications", owner)).data.notifications.some((row: any) => row.itemId === lostId));
});

test("protected conversations and problems are limited to case participants and desk", async () => {
  const created = await request("POST", "/api/claims", owner, { itemId: foundId, lostItemId: lostId, proofText: "A private lining detail" });
  assert.equal(created.status, 201);
  const id = created.data.claimId;
  assert.equal((await request("GET", `/api/ui/claims/${id}/messages`, stranger)).status, 403);
  assert.equal((await request("POST", `/api/ui/claims/${id}/messages`, stranger, { text: "I should not see this" })).status, 403);
  assert.equal((await request("POST", `/api/ui/claims/${id}/messages`, owner, { text: "Meet at the library desk. Contact me at private@example.test" })).status, 201);
  const conversation = await request("GET", `/api/ui/claims/${id}/messages`, finder);
  assert.equal(conversation.status, 200);
  assert.equal(conversation.data.messages.length, 1);
  assert.equal(conversation.data.messages[0].mine, false);
  assert.doesNotMatch(JSON.stringify(conversation.data), /private@example.test/);
  assert.equal((await request("POST", `/api/ui/claims/${id}/problem`, stranger, { text: "Not my case" })).status, 403);
  assert.equal((await request("POST", `/api/ui/claims/${id}/problem`, owner, { text: "I need help arranging the handover" })).status, 201);
  assert.equal((await request("GET", "/api/ui/problems", stranger)).status, 403);
  const problems = (await request("GET", "/api/ui/problems", staff)).data.problems;
  const concern = problems.find((row: any) => row.claimId === id);
  assert.ok(concern);
  assert.equal((await request("POST", `/api/ui/problems/${concern.id}/resolve`, owner)).status, 403);
  assert.equal((await request("POST", `/api/ui/problems/${concern.id}/resolve`, staff)).status, 200);
  assert.equal((await request("GET", "/api/ui/problems", staff)).data.problems.find((row: any) => row.id === concern.id).state, "resolved");
  assert.equal((await request("POST", `/api/ui/items/${lostId}/withdraw`, owner)).status, 409, "active claims protect the recovery history");
});

test("withdrawal keeps history but prevents public listing, matching and new claims", async () => {
  const report = await request("POST", "/api/items", owner, { type: "LOST", title: "Copper telescope case", category: "Other", zone: "Farmgate" });
  const id = report.data.item.id;
  assert.equal((await request("POST", `/api/ui/items/${id}/withdraw`, stranger)).status, 403);
  assert.equal((await request("POST", `/api/ui/items/${id}/withdraw`, owner)).status, 200);
  assert.equal((await request("GET", `/api/items/${id}`, owner)).data.item.status, "WITHDRAWN");
  assert.ok(!(await request("GET", "/api/items")).data.items.some((row: any) => row.id === id));
  assert.ok(!(await request("GET", "/api/ui/places/metro-farmgate/activity")).data.reports.some((row: any) => row.id === id));
  assert.equal((await request("POST", "/api/claims", owner, { itemId: foundId, lostItemId: id, proofText: "I know the private detail" })).status, 409);
});

test("an unselected native file input keeps a lost report photo optional on create and edit", async () => {
  const form = new FormData();
  form.set("type", "LOST");
  form.set("title", "Umbrella with a curved handle");
  form.set("photo", new File([], "", { type: "application/octet-stream" }));
  const created = await request("POST", "/api/items", owner, form);
  assert.equal(created.status, 201);
  assert.equal(created.data.item.publicImageUrl, null);
  assert.ok((await request("GET", "/api/notifications", owner)).data.notifications.some((row: any) => row.itemId === created.data.item.id && row.title.startsWith("Report published:")));
  form.set("title", "Blue umbrella with a curved handle");
  const edited = await request("PATCH", `/api/items/${created.data.item.id}`, owner, form);
  assert.equal(edited.status, 200);
  assert.equal(edited.data.item.title, "Blue umbrella with a curved handle");
  assert.equal(edited.data.item.publicImageUrl, null);
  form.set("type", "FOUND");
  assert.equal((await request("POST", "/api/items", finder, form)).status, 400, "a found report still needs a non-empty photograph");
});

test("desk safe keeping records received, stored and released without changing ownership", async () => {
  assert.equal((await request("GET", "/api/ui/custody", stranger)).status, 403);
  assert.equal((await request("POST", `/api/ui/items/${foundId}/custody`, owner, { state: "intake" })).status, 403);
  assert.equal((await request("POST", `/api/ui/items/${foundId}/custody`, staff, { state: "stored" })).status, 409);
  for (const state of ["intake", "stored", "released"]) {
    assert.equal((await request("POST", `/api/ui/items/${foundId}/custody`, staff, { state })).status, 200);
    const register = (await request("GET", "/api/ui/custody", staff)).data.custody;
    assert.equal(register.find((item: any) => item.id === foundId).state, state);
  }
  const item = (await request("GET", `/api/items/${foundId}`)).data.item;
  assert.equal(item.custody, "FINDER");
  assert.equal(item.status, "CLAIMED");
});

test("both inbox paths replace historical private bodies with public report updates", async () => {
  const current = (await request("GET", "/api/auth/me", owner)).data.user;
  await client.execute({ sql: "INSERT INTO notifications(id,user_id,title,message,item_id,read,created_at) VALUES(?,?,?,?,?,0,?)",
    args: ["historical-private-note", current.id, "Pickup Code Ready", "Private historical pickup 654321 and hidden proof marker", foundId, Date.now()] });
  for (const url of ["/api/notifications", "/api/auth/notifications"]) {
    const response = await request("GET", url, owner);
    assert.equal(response.status, 200);
    const note = response.data.notifications.find((row: any) => row.id === "historical-private-note");
    assert.ok(note);
    assert.doesNotMatch(JSON.stringify(note), /654321|hidden proof marker/);
    assert.match(note.title, /Pickup update/);
  }
});

test("public subplaces support free text, search, saved searches and edits without exposing private locations", async () => {
  assert.equal((await request("POST", "/api/watchlists/searches", stranger, { q: "library courtyard 7", zone: "Bashundhara City" })).status, 201);
  const fields = { type: "LOST", title: "Turquoise insulated bottle with a copper cap", description: "Turquoise insulated bottle with a copper cap and a crescent decal",
    category: "Bottle", zone: "Bashundhara City", publicSubplace: "  Library courtyard 7  ", locationDetail: "Private cabinet 9283" };
  const created = await request("POST", "/api/items", owner, fields);
  assert.equal(created.status, 201);
  const id = created.data.item.id;
  for (const cookie of ["", stranger]) {
    const detail = (await request("GET", `/api/items/${id}`, cookie)).data.item;
    assert.equal(detail.publicSubplace, "Library courtyard 7");
    assert.equal(detail.location, "Bashundhara City · Library courtyard 7");
    assert.equal(detail.locationDetail, undefined);
  }
  assert.ok((await request("GET", "/api/items?q=library%20courtyard%207")).data.items.some((row: any) => row.id === id));
  assert.ok((await request("GET", "/api/notifications", stranger)).data.notifications.some((row: any) => row.itemId === id));
  const atMall = (await request("GET", "/api/ui/places/bashundhara/activity")).data.reports.find((row: any) => row.id === id);
  assert.equal(atMall.place_id, "bashundhara");
  assert.equal(atMall.publicSubplace, "Library courtyard 7");
  assert.equal(atMall.zone_id, null, "custom text is not mistaken for a mapped area");
  const around = (await request("GET", "/api/ui/places/bashundhara/zone-activity")).data.unspecified.items.find((row: any) => row.id === id);
  assert.equal(around.public_subplace, "Library courtyard 7");
  assert.doesNotMatch(JSON.stringify(around), /Private cabinet/);

  const preview = await request("POST", "/api/items/preview-matches", finder, { ...fields, type: "FOUND" });
  const candidate = preview.data.candidates.find((row: any) => row.id === id);
  assert.ok(candidate);
  assert.equal(candidate.publicSubplace, "Library courtyard 7");
  assert.equal(candidate.location, "Bashundhara City · Library courtyard 7");

  const edit = new FormData();
  edit.set("publicSubplace", "Bookshop beside the east escalator");
  assert.equal((await request("PATCH", `/api/items/${id}`, owner, edit)).status, 200);
  assert.equal((await request("GET", `/api/items/${id}`)).data.item.publicSubplace, "Bookshop beside the east escalator");
  assert.equal((await request("PATCH", `/api/items/${id}`, owner, { description: fields.description })).data.item.publicSubplace, "Bookshop beside the east escalator", "omitted subplace is retained");
  assert.equal((await request("PATCH", `/api/items/${id}`, owner, { publicSubplace: "x".repeat(121) })).status, 400);
  assert.equal((await request("POST", "/api/items", owner, { ...fields, publicSubplace: "x".repeat(121) })).status, 400);
  assert.equal((await request("PATCH", `/api/items/${id}`, owner, { publicSubplace: "" })).data.item.publicSubplace, "");
});

test("report map pins are explicit, approximate pins are snapped, edits retain or clear, and nearby filters safely", async () => {
  const exact = await request("POST", "/api/items", owner, {
    type: "LOST", title: "Map exact point item", category: "Other", zone: "Farmgate Metro Station",
    mapLatitude: 23.75849, mapLongitude: 90.39049, mapPrecision: "exact", mapRadiusMeters: 500,
    locationDetail: "Private stairwell code 9842",
  });
  assert.equal(exact.status, 201);
  assert.deepEqual(exact.data.item.mapLocation, { lat: 23.75849, lng: 90.39049, precision: "exact", radiusMeters: 0, source: "report" });
  assert.equal((await request("GET", `/api/items/${exact.data.item.id}`, stranger)).data.item.locationDetail, undefined);
  const exactRow = (await client.execute({ sql: "SELECT map_latitude, map_longitude, map_precision, map_radius_meters FROM items WHERE id=?", args: [exact.data.item.id] })).rows[0];
  assert.equal(exactRow.map_radius_meters, 0);

  const approximate = await request("POST", "/api/items", owner, {
    type: "LOST", title: "Map approximate point item", category: "Other", zone: "Farmgate Metro Station",
    mapLatitude: 23.75849, mapLongitude: 90.39049, mapPrecision: "approximate", mapRadiusMeters: 250,
    locationDetail: "Private locker code 7319",
  });
  assert.equal(approximate.status, 201);
  assert.deepEqual(approximate.data.item.mapLocation, { lat: 23.758085, lng: 90.390391, precision: "approximate", radiusMeters: 250, source: "report" });
  const publicFeed = JSON.stringify((await request("GET", "/api/items")).data);
  assert.match(publicFeed, /23\.75849|90\.39049/, "an exact point is public only after the explicit exact choice");
  assert.doesNotMatch(publicFeed, /7319|9842/, "private written location details remain hidden");
  const stored = (await client.execute({ sql: "SELECT map_latitude, map_longitude, map_precision, map_radius_meters FROM items WHERE id=?", args: [approximate.data.item.id] })).rows[0];
  assert.equal(stored.map_latitude, 23.758085);
  assert.equal(stored.map_longitude, 90.390391);

  const retained = await request("PATCH", `/api/items/${approximate.data.item.id}`, owner, { title: "Map point retained" });
  assert.equal(retained.status, 200);
  assert.deepEqual(retained.data.item.mapLocation, approximate.data.item.mapLocation);
  const cleared = await request("PATCH", `/api/items/${approximate.data.item.id}`, owner, { mapClear: true });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.data.item.mapLocation, null);

  for (const pin of [
    { mapLatitude: 91, mapLongitude: 10, mapPrecision: "exact" },
    { mapLatitude: 23, mapPrecision: "exact" },
    { mapLatitude: 23, mapLongitude: 90, mapPrecision: "approximate", mapRadiusMeters: 140 },
  ]) assert.equal((await request("POST", "/api/items", owner, { type: "LOST", title: "Invalid map pin", ...pin })).status, 400);

  const nearby = await request("GET", "/api/ui/nearby?lat=23.758&lng=90.39&radius=250");
  assert.equal(nearby.status, 200);
  assert.ok(nearby.data.results.some((row: any) => row.id === foundId), "a mapped legacy venue report appears within its venue estimate");
  assert.ok(nearby.data.results.every((row: any) => row.type === "FOUND" && ["OPEN", "CLAIMED"].includes(row.status)));
  assert.ok(nearby.data.results.every((row: any) => row.locationDetail === undefined && row.privateLocationDetail === undefined));
  assert.ok(nearby.data.results.every((row: any) => row.id !== exact.data.item.id));
  assert.equal((await request("GET", "/api/ui/nearby?lat=91&lng=90")).status, 400);
  assert.equal((await request("GET", "/api/ui/nearby?lat=23&lng=90&radius=750")).status, 400);
  assert.equal((await request("GET", "/api/ui/nearby?lat=23&lng=90&originRadius=501")).status, 400);
  const excluded = await request("GET", `/api/ui/nearby?lat=23.758&lng=90.39&radius=250&excludeId=${foundId}`);
  assert.equal(excluded.status, 200);
  assert.ok(!excluded.data.results.some((row: any) => row.id === foundId));
});

test("venue grouping uses the parent place even when an area names another venue", async () => {
  const { campusPlaceFor } = await import("../src/routes/ui");
  assert.equal(campusPlaceFor("Daffodil International University · Hospital Gate"), "diu");
  assert.equal(campusPlaceFor("Bashundhara City · Library"), "bashundhara");
  for (const [zone, publicSubplace, place] of [["Daffodil International University", "Hospital Gate", "diu"], ["Bashundhara City", "Library", "bashundhara"]]) {
    const created = await request("POST", "/api/items", owner, { type: "LOST", title: "Orange sketchbook", category: "Book / notebook", zone, publicSubplace });
    assert.equal(created.status, 201);
    const reports = (await request("GET", `/api/ui/places/${place}/activity`)).data.reports;
    assert.ok(reports.some((row: any) => row.id === created.data.item.id));
  }
  const known = await request("POST", "/api/items", owner, { type: "LOST", title: "Small brass compass", zone: "Bashundhara City", publicSubplace: "Shopping floors" });
  const activity = (await request("GET", "/api/ui/places/bashundhara/zone-activity")).data;
  assert.ok(activity.zones.find((zone: any) => zone.id === "shopping-floors").items.some((row: any) => row.id === known.data.item.id));
  const custom = await request("POST", "/api/items", owner, { type: "LOST", title: "Green travel journal", zone: "Farmgate Metro Station", publicSubplace: "North entrance bookshop" });
  const metro = (await request("GET", "/api/ui/places/metro-farmgate/zone-activity")).data;
  assert.ok(metro.unspecified.items.some((row: any) => row.id === custom.data.item.id), "custom names require an exact listed name before receiving a scene marker");
});
