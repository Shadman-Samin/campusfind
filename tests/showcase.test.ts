import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { after, before, describe, test } from "node:test";
import { createClient } from "@libsql/client";
import bcrypt from "bcryptjs";
import sharp from "sharp";

const workspace = fileURLToPath(new URL("../", import.meta.url));
const parent = process.env.CAMPUSFIND_TEST_TMP || os.tmpdir();
assert.ok(fs.statSync(parent).isDirectory());
const root = fs.mkdtempSync(path.join(parent, "campusfind-showcase-"));
const fixtureUrl = (file: string) => pathToFileURL(file).href;

process.env.DATABASE_URL = fixtureUrl(path.join(root, "fixture.db"));
process.env.DOTENV_CONFIG_PATH = path.join(root, "missing-dotenv-config");
process.env.AI_PROVIDER = "lexical";
process.env.STORAGE_MODE = "db";
process.env.JWT_SECRET = "isolated-showcase-test-secret-not-for-deployment";
process.env.DATABASE_AUTH_TOKEN = "";
process.env.GEMINI_API_KEY = "";
process.env.OPENAI_API_KEY = "";
process.env.SMTP_HOST = "";
process.env.SMTP_USER = "";
process.env.SMTP_PASS = "";
process.env.VERCEL = "";

const { client, db } = await import("../src/db");
const { users, items, matches, claims, notifications } = await import("../src/db/schema");
const { ensureDbReady } = await import("../src/db/init");
const { buildItemText, computeMatch } = await import("../src/ai/matcher");
const { getEmbeddingProvider } = await import("../src/ai/provider");
const { campusPlaceFor } = await import("../src/routes/ui");
const { places } = await import("../src/network/places");
const { publicMapLocation } = await import("../src/services/map-location");

after(() => {
  client.close();
  // tests/run.cjs removes fixtures only after this worker releases native handles.
});

async function counts() {
  const result: Record<string, number> = {};
  for (const table of ["users", "items", "matches", "claims", "notifications"]) {
    result[table] = Number((await client.execute(`SELECT COUNT(*) AS count FROM ${table}`)).rows[0].count);
  }
  return result;
}

function imageBytes(url: string | null) {
  assert.ok(url && url.startsWith("data:image/jpeg;base64,"));
  return Buffer.from(url.split(",")[1], "base64");
}

const photoReports = {
  "blank-badge": ["CF-1042", "CF-DEMO-ID-L", "CF-DEMO-ID-F"],
  "airpods-case": ["CF-1041", "CF-1043"],
  "wallet-front": ["CF-1040", "CF-DEMO-WALLET-F"],
  "wallet-back": ["CF-1044", "CF-DEMO-WALLET-L"],
  "casio-f91w": ["CF-1039", "CF-1045", "CF-DEMO-UTTARA-WATCH"], "bike-key": ["CF-1038"], "anker-powercore": ["CF-1037"],
  "keys-on-stone": ["CF-DEMO-KEYS-L"], "keys-on-ring": ["CF-DEMO-KEYS-F", "CF-1047", "CF-DEMO-HOSPITAL-KEYS"],
  "earbuds-and-case": ["CF-DEMO-EARBUDS-L"], "earbuds-case": ["CF-DEMO-EARBUDS-F"],
  "backpack": ["CF-1048", "CF-DEMO-BACKPACK-L", "CF-DEMO-BACKPACK-F"],
  "travel-wallet": ["CF-DEMO-NYLON-WALLET", "CF-1046", "CF-DEMO-BASHUNDHARA-WALLET"], "light-powerbank": ["CF-DEMO-POWERBANK", "CF-1049"], "house-key": ["CF-DEMO-HOUSE-KEY"],
};

async function assertBundledPhoto(id: string, privateUrl: string | null) {
  const name = Object.entries(photoReports).find(([, ids]) => ids.includes(id))?.[0];
  assert.ok(name, `unexpected fixture ${id}`);
  const bytes = imageBytes(privateUrl);
  const file = path.join(workspace, "src/db/photos", `${name}.jpg`);
  assert.ok(fs.existsSync(file), `missing bundled photograph: ${name}`);
  const expected = await sharp(file).rotate().resize(800, 600, { fit: "cover" }).jpeg({ quality: 82 }).toBuffer();
  assert.ok(bytes.equals(expected), `${id} must use the processed ${name} photograph`);
}

function digest(value: unknown) {
  return crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

async function fixtureCode(id: string, stored: string) {
  assert.ok(!/^\d{6}$/.test(stored), "showcase stored raw pickup digits");
  const { openPickupCode } = await import("../src/services/pickup-code");
  const code = openPickupCode(id, stored);
  assert.ok(/^\d{6}$/.test(code), "the fixture must retain a usable previous pickup code");
  return code;
}

const families = [
  ["FARMGATE", "Backpack", "OPEN", 2, null],
  ["WALLET", "Wallet", "OPEN", 2, null],
  ["ID", "ID Card", "CLAIMED", 3, "APPROVED"],
  ["KEYS", "Keys", "CLAIMED", 3, "PENDING"],
  ["EARBUDS", "Electronics", "OPEN", 2, null],
  ["BACKPACK", "Backpack", "RETURNED", 4, "COMPLETED"],
] as const;

describe("showcase fresh-database seed", { concurrency: false }, () => {
  let showcase: typeof import("../src/db/showcase");
  let report: Awaited<ReturnType<typeof import("../src/db/showcase").seedShowcase>>;
  const embeddingInputs: string[] = [];

  before(async () => {
    await ensureDbReady(false);
    await assert.doesNotReject(async () => { showcase = await import("../src/db/showcase"); });
  });

  test("schema-only initialization leaves out the ordinary demo reports", async () => {
    assert.deepEqual(await counts(), { users: 0, items: 0, matches: 0, claims: 0, notifications: 0 });
  });

  test("showcase inserts roll back together when the final notification write fails", async () => {
    await client.execute("CREATE TRIGGER fail_showcase_notification BEFORE INSERT ON notifications BEGIN SELECT RAISE(ABORT, 'synthetic showcase notification failure'); END");
    try {
      let reachedNotification = false;
      try {
        await showcase.seedShowcase();
      } catch (error) {
        const failure = error as Error & { cause?: Error };
        reachedNotification = /synthetic showcase notification failure/.test(`${failure.message} ${failure.cause?.message || ""}`);
      }
      assert.ok(reachedNotification, "the failure must come from the final notification write, not an earlier seed error");
      assert.deepEqual(await counts(), { users: 0, items: 0, matches: 0, claims: 0, notifications: 0 });
    } finally {
      await client.execute("DROP TRIGGER fail_showcase_notification");
    }
  });

  test("showcase seeds three working generic accounts and reports actual inserted counts", async (t) => {
    const provider = getEmbeddingProvider();
    const realEmbed = provider.embedText.bind(provider);
    t.mock.method(provider, "embedText", async (text: string) => {
      embeddingInputs.push(text);
      return realEmbed(text);
    });
    report = await showcase.seedShowcase();
    assert.equal(report.fresh, true);
    assert.deepEqual(report.inserted, { users: 3, items: 120, matches: 6, claims: 3, notifications: 7 });
    assert.deepEqual(await counts(), report.inserted);
    const accounts = await db.select().from(users);
    assert.deepEqual(accounts.map((row) => [row.name, row.email, row.role]).sort(), [
      ["Demo Campus Desk", "desk@diu.edu.bd", "staff"],
      ["Demo Finder", "finder@diu.edu.bd", "student"],
      ["Demo Student", "student@diu.edu.bd", "student"],
    ]);
    for (const account of accounts) {
      assert.equal(account.studentId, "");
      assert.ok(await bcrypt.compare("demo1234", account.passwordHash));
      assert.notEqual(account.passwordHash, "demo1234");
    }
  });

  test("showcase places reports in every listed location", async () => {
    const reports = await db.select({ zone: items.zone }).from(items);
    assert.deepEqual(
      [...new Set(reports.map((row) => campusPlaceFor(row.zone)))].sort(),
      places.map((place) => place.id).sort(),
    );
  });

  test("every place has nearby radius boundaries, overlapping pins and privacy controls", async () => {
    const { default: app } = await import("../src/app");
    const stored = await db.select().from(items);
    for (const place of places) {
      const prefix = `CF-DEMO-MAP-${place.id.toUpperCase()}-`;
      const examples = stored.filter(row => row.id.startsWith(prefix));
      assert.equal(examples.length, 17, place.name);
      assert.ok(examples.some(row => row.type === "LOST"));
      const center = publicMapLocation({ zone: place.name })!;
      const nearby = async (radius: number, extra = "") => {
        const response = await app.request(`/api/ui/nearby?lat=${center.lat}&lng=${center.lng}&radius=${radius}${extra}`);
        assert.equal(response.status, 200);
        return (await response.json()).results.filter((row: { id: string }) => row.id.startsWith(prefix));
      };
      for (const radius of [250, 500, 1000]) {
        const rows = await nearby(radius);
        const ids = new Set(rows.map((row: { id: string }) => row.id));
        for (const key of ["CENTER", "COLOCATED", "CLOSE", `INSIDE-${radius}`, "NO-PIN"]) assert.ok(ids.has(prefix + key), `${place.name}: missing ${key} within ${radius}m`);
        for (const key of [`OUTSIDE-${radius}`, "LOST", "RETURNED", "WITHDRAWN", "HIDDEN"]) assert.ok(!ids.has(prefix + key), `${place.name}: unexpected ${key} within ${radius}m`);
        assert.deepEqual(rows.slice(0, 2).map((row: { id: string }) => row.id), [prefix + "CENTER", prefix + "COLOCATED"]);
        assert.ok(rows.slice(0, 2).every((row: { distanceMeters: number }) => row.distanceMeters === 0));
        assert.ok(rows.every((row: { type: string; status: string }) => row.type === "FOUND" && ["OPEN", "CLAIMED"].includes(row.status)));
      }
      const broad = await nearby(1000);
      for (const radius of [100, 250, 500]) {
        const row = broad.find((row: { id: string }) => row.id === `${prefix}APPROX-${radius}`);
        assert.ok(row, `${place.name}: missing approximate ${radius}m area`);
        assert.equal(row.mapLocation.precision, "approximate");
        assert.equal(row.mapLocation.radiusMeters, radius);
        assert.equal(row.mapLocation.source, "report");
      }
      const fallback = broad.find((row: { id: string }) => row.id === prefix + "NO-PIN");
      assert.equal(fallback.mapLocation.source, "venue");
      assert.equal(fallback.mapLocation.radiusMeters, 500);
      const hidden = await app.request(`/api/items/${prefix}HIDDEN`);
      assert.equal((await hidden.json()).item.mapLocation, null);
      const uncertain = await nearby(1000, "&originRadius=100");
      assert.ok(uncertain.some((row: { id: string }) => row.id === prefix + "OUTSIDE-1000"), "origin uncertainty includes the adjacent boundary report");
      const excluded = await nearby(250, `&excludeId=${prefix}CENTER`);
      assert.ok(!excluded.some((row: { id: string }) => row.id === prefix + "CENTER"));
      assert.ok(excluded.some((row: { id: string }) => row.id === prefix + "COLOCATED"), "excluding one report preserves another at the same point");
    }
    const empty = await app.request("/api/ui/nearby?lat=0&lng=0&radius=1000");
    assert.deepEqual((await empty.json()).results, []);
  });

  test("showcase has six distinct typed pairs with valid claim owners and checkpoint states", async () => {
    const reports = await db.select().from(items);
    const links = await db.select().from(matches);
    const ownershipClaims = await db.select().from(claims);
    const accounts = new Map((await db.select().from(users)).map((user) => [user.id, user]));
    for (const [family, category, status, step, claimStatus] of families) {
      const lost = reports.find((row) => row.id === `CF-DEMO-${family}-L`);
      const found = reports.find((row) => row.id === `CF-DEMO-${family}-F`);
      assert.ok(lost && found, `missing ${family} pair`);
      assert.equal(lost.type, "LOST");
      assert.equal(found.type, "FOUND");
      assert.equal(accounts.get(lost.userId)?.email, "student@diu.edu.bd");
      assert.notEqual(lost.userId, found.userId);
      for (const item of [lost, found]) {
        assert.ok(accounts.has(item.userId));
        assert.equal(item.category, category);
        assert.equal(item.status, status);
        assert.equal(item.step, step);
      }
      const match = links.find((row) => row.id === `M-DEMO-${family}`);
      assert.ok(match);
      assert.equal(match.lostItemId, lost.id);
      assert.equal(match.foundItemId, found.id);
      assert.ok(match.score >= 55 && match.score <= 98);
      const actual = computeMatch(lost, found);
      assert.equal(match.score, actual.score);
      assert.deepEqual(JSON.parse(match.reasonsJson), actual.reasons);
      const claim = ownershipClaims.find((row) => row.itemId === found.id);
      if (claimStatus) {
        assert.ok(claim);
        assert.equal(claim.id, `CLM-DEMO-${family}`);
        assert.equal(claim.lostItemId, lost.id);
        assert.equal(claim.claimantId, lost.userId);
        assert.equal(claim.status, claimStatus);
        assert.equal(claim.handoverAttempts, 0);
      } else {
        assert.equal(claim, undefined);
      }
    }
    const unrelated = reports.filter((row) => !row.id.startsWith("CF-DEMO-MAP-") && !/-[LF]$/.test(row.id));
    assert.equal(unrelated.length, 6);
    assert.equal(new Set(unrelated.map((row) => row.title)).size, 6);
    assert.ok(unrelated.every((row) => row.status === "OPEN" && row.step === 1));
    assert.ok(!links.some((link) => unrelated.some((row) => row.id === link.lostItemId || row.id === link.foundItemId)));
    const bilingual = links.find((row) => row.id === "M-DEMO-EARBUDS");
    assert.ok(JSON.parse(bilingual!.reasonsJson).some((reason: string) => /cross-lingual/i.test(reason)));
  });

  test("showcase expired approval uses a 24-hour code lifetime and completed history has no code", async () => {
    const rows = await db.select().from(claims);
    const approved = rows.find((row) => row.id === "CLM-DEMO-ID");
    assert.ok(approved?.handoverCode && approved.handoverCodeExpiresAt);
    await fixtureCode(approved.id, approved.handoverCode);
    assert.ok(approved.handoverCodeExpiresAt < Date.now());
    assert.equal(approved.handoverCodeExpiresAt - approved.updatedAt, 24 * 3600 * 1000);
    for (const id of ["CLM-DEMO-KEYS", "CLM-DEMO-BACKPACK"]) {
      const claim = rows.find((row) => row.id === id);
      assert.ok(claim);
      assert.equal(claim.handoverCode, null);
      assert.equal(claim.handoverCodeExpiresAt, null);
    }
  });

  test("showcase uses real, meaningful JPEGs and the actual sensitive-ID masking pipeline", async () => {
    const rows = await db.select().from(items);
    const familyImages = new Set<string>();
    for (const row of rows) {
      if (row.id.startsWith("CF-DEMO-MAP-")) {
        assert.equal(row.publicImageUrl, null, "map examples use category artwork instead of unrelated photographs");
        assert.equal(row.privateImageUrl, null);
        continue;
      }
      if (row.id.startsWith("CF-DEMO-FARMGATE-")) {
        assert.equal(row.publicImageUrl, null, "original category illustration is used instead of an unrelated photograph");
        assert.equal(row.privateImageUrl, null);
        assert.equal(row.visualType, "backpack");
        continue;
      }
      await assertBundledPhoto(row.id, row.privateImageUrl);
      const publicBytes = imageBytes(row.publicImageUrl);
      const privateBytes = imageBytes(row.privateImageUrl);
      const metadata = await sharp(publicBytes).metadata();
      assert.equal(metadata.format, "jpeg");
      assert.equal(metadata.width, 800);
      assert.equal(metadata.height, 600);
      assert.ok((await sharp(privateBytes).stats()).channels.some((channel) => channel.stdev > 25));
      if (row.category === "ID Card") {
        assert.equal(row.sensitive, true);
        const expectedMask = await sharp(privateBytes).blur(20).modulate({ brightness: 0.92 }).jpeg({ quality: 72 }).toBuffer();
        assert.ok(publicBytes.equals(expectedMask), "the public ID must be generated by the existing real mask");
        assert.ok(!publicBytes.equals(privateBytes));
      } else {
        assert.equal(row.sensitive, false);
        assert.ok(publicBytes.equals(privateBytes));
      }
      if (/-L$/.test(row.id)) familyImages.add(crypto.createHash("sha256").update(privateBytes).digest("hex"));
    }
    assert.equal(familyImages.size, 5);
    assert.deepEqual(fs.readdirSync(root).filter((entry) => !entry.startsWith("fixture.db")), []);
  });

  test("showcase private identifiers never enter public fields, notifications or actual embedding inputs", async () => {
    const rows = await db.select().from(items);
    const ownershipClaims = await db.select().from(claims);
    const alerts = await db.select().from(notifications);
    assert.equal(embeddingInputs.length, 120);
    assert.equal(new Set(embeddingInputs).size, 120);
    for (const row of rows) assert.ok(embeddingInputs.includes(buildItemText(row)));
    const publicProjection = rows.map(({ title, description, category, zone, locationDetail, verifyPrompt }) => ({ title, description, category, zone, locationDetail, verifyPrompt }));
    const publicText = JSON.stringify([publicProjection, alerts.map(({ title, message }) => ({ title, message })), embeddingInputs, report]);
    const privateValues = [...rows.map((row) => row.privateVerificationDetail), ...ownershipClaims.map((row) => row.proofText)];
    for (const fragment of ["violet library membership card", "637", "Software Engineering", "PALASH", "Rainy Afternoon", "comet sticker", "Meet me under the old banyan tree", "orange paper ticket", "parallel scratches", "embossed crescent", "pressed shiuli flower"]) {
      assert.ok(!publicText.includes(fragment), "a private identifying fragment entered public text");
    }
    for (const value of privateValues) {
      assert.ok(!publicText.includes(value), "a private fixture value entered public text");
      for (const row of rows) {
        assert.ok(!row.publicImageUrl || !imageBytes(row.publicImageUrl).includes(Buffer.from(value)), "a private value entered image bytes");
      }
    }
    for (const claim of ownershipClaims) {
      if (!claim.handoverCode) continue;
      assert.ok(!publicText.includes(await fixtureCode(claim.id, claim.handoverCode)), "pickup digits entered public text");
      assert.ok(!publicText.includes(claim.handoverCode), "a stored pickup record entered public text");
    }
    assert.ok(rows.every((row) => row.embeddingJson === null));
  });

  test("showcase public APIs expose the fixtures without private answers or historical pickup codes", async () => {
    const { default: app } = await import("../src/app");
    const stored = await db.select().from(items);
    const privateValues = stored.map((row) => row.privateVerificationDetail).filter(Boolean);
    const urls = ["/api/items", ...stored.map((row) => `/api/items/${row.id}`)];
    for (const url of urls) {
      const response = await app.request(url);
      assert.equal(response.status, 200);
      const text = await response.text();
      assert.ok(!text.includes("privateVerificationDetail"));
      assert.ok(!text.includes("privateImageUrl"));
      assert.ok(!text.includes("handoverCode"));
      for (const value of privateValues) assert.ok(!text.includes(value), "a private answer reached a public API");
    }
    assert.equal((await app.request("/api/items/matches")).status, 401, "guest match browsing must require sign-in");
    const login = await app.request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "student@diu.edu.bd", password: "demo1234" }),
    });
    assert.equal(login.status, 200);
    const cookie = login.headers.get("set-cookie")?.split(";")[0];
    assert.ok(cookie, "demo login must set a session cookie");
    const response = await app.request("/api/items/matches", { headers: { Cookie: cookie! } });
    assert.equal(response.status, 200);
    const text = await response.text();
    assert.ok(!text.includes("privateVerificationDetail"));
    assert.ok(!text.includes("privateImageUrl"));
    assert.ok(!text.includes("handoverCode"));
    for (const value of privateValues) assert.ok(!text.includes(value), "a private answer reached the matches API");
    const suggestions = (JSON.parse(text) as { matches: Array<{ id: string }> }).matches;
    assert.equal(suggestions.length, 5);
    assert.ok(suggestions.some((row) => row.id === "M-DEMO-FARMGATE"));
    assert.ok(!suggestions.some((row) => row.id === "M-DEMO-BACKPACK"));
  });

  test("showcase refuses re-seeding a progressed database without wiping or resetting any row", async () => {
    await client.execute("UPDATE claims SET status = 'REJECTED', reviewer_note = 'Live demo decision' WHERE id = 'CLM-DEMO-KEYS'");
    await client.execute("UPDATE items SET status = 'OPEN', step = 2 WHERE id IN ('CF-DEMO-KEYS-L', 'CF-DEMO-KEYS-F')");
    await client.execute("INSERT INTO match_dismissals (match_id, user_id) SELECT 'M-DEMO-WALLET', id FROM users WHERE email = 'student@diu.edu.bd'");
    const snapshot = async () => {
      const rows = [];
      for (const table of ["users", "items", "matches", "claims", "notifications", "match_dismissals"]) {
        rows.push((await client.execute(`SELECT * FROM ${table}`)).rows);
      }
      return digest(rows);
    };
    const beforeSeed = await snapshot();
    await assert.rejects(showcase.seedShowcase(), /fresh|empty|existing/i);
    assert.equal(await snapshot(), beforeSeed);
    assert.deepEqual(await counts(), report.inserted);
  });
});

function runDemo(env: Record<string, string>, script?: string) {
  return spawnSync(process.execPath, ["--import", "tsx", ...(script
    ? ["--input-type=module", "-e", script]
    : [path.join(workspace, "src", "demo.ts"), "--prepare-only"])], {
    cwd: workspace, encoding: "utf8", timeout: 45000,
    env: { ...process.env, CAMPUSFIND_TEST_TMP: root, AI_PROVIDER: "lexical", ...env },
  });
}

function runSeed(url: string, ...args: string[]) {
  return spawnSync(process.execPath, ["--import", import.meta.resolve("tsx"), path.join(workspace, "src/db/seed-cli.ts"), ...args], {
    cwd: root, encoding: "utf8", timeout: 45000, env: { ...process.env, DATABASE_URL: url, STORAGE_MODE: "disk" },
  });
}

test("ordinary demo seeds reports for every place, even with disk upload storage", async () => {
  const url = fixtureUrl(path.join(root, "ordinary photos.db"));
  const seeded = runSeed(url);
  assert.equal(seeded.status, 0, seeded.stderr);
  const fixture = createClient({ url });
  try {
    const rows = (await fixture.execute("SELECT id, zone, public_image_url, private_image_url FROM items")).rows;
    assert.equal(rows.length, 13);
    assert.deepEqual(
      [...new Set(rows.map((row) => campusPlaceFor(String(row.zone))))].sort(),
      places.map((place) => place.id).sort(),
    );
    for (const row of rows) {
      await assertBundledPhoto(String(row.id), row.private_image_url as string | null);
      const privateBytes = imageBytes(row.private_image_url as string);
      const expected = row.id === "CF-1042" ? await sharp(privateBytes).blur(20).modulate({ brightness: 0.92 }).jpeg({ quality: 72 }).toBuffer() : privateBytes;
      assert.ok(imageBytes(row.public_image_url as string).equals(expected), `wrong public variant for ${row.id}`);
    }
    assert.equal(fs.existsSync(path.join(root, "uploads")), false);
  } finally { fixture.close(); }
});

test("startup media refresh preserves custom uploads, partial pairs, current artwork and report history", async () => {
  const url = fixtureUrl(path.join(root, "preserve demo media.db"));
  assert.equal(runSeed(url).status, 0);
  const fixture = createClient({ url });
  try {
    await fixture.execute("UPDATE items SET public_image_url='custom-public-upload',private_image_url='custom-private-upload',updated_at=1 WHERE id='CF-1041'");
    await fixture.execute("UPDATE items SET public_image_url=NULL WHERE id='CF-1042'");
    await fixture.execute("UPDATE items SET status='RETURNED',step=4 WHERE id='CF-1040'");
    const before = digest((await fixture.execute("SELECT * FROM items ORDER BY id")).rows);
    await fixture.execute("CREATE TRIGGER protect_demo_media BEFORE UPDATE ON items BEGIN SELECT RAISE(ABORT,'unexpected media replacement'); END");
    const restarted = runSeed(url);
    assert.equal(restarted.status, 0, restarted.stderr);
    assert.equal(digest((await fixture.execute("SELECT * FROM items ORDER BY id")).rows), before);
  } finally { fixture.close(); }
});

test("photo-only CLI updates missing ordinary fixture media explicitly, never edited or student data", async () => {
  const filename = path.join(root, "old ordinary demo.db");
  const url = fixtureUrl(filename);
  const ignored = path.join(root, "must not open.db");
  const refresh = (...args: string[]) => runSeed(fixtureUrl(ignored), "--photos-only", ...args);
  assert.equal(runSeed(url).status, 0);
  const fixture = createClient({ url });
  const photoCount = async () => Number((await fixture.execute("SELECT COUNT(*) AS n FROM items WHERE public_image_url IS NOT NULL")).rows[0].n);
  try {
    await fixture.execute("UPDATE items SET public_image_url=NULL, private_image_url=NULL");
    await fixture.execute("UPDATE items SET title='Black Wireless Earbuds', description='Lost my black wireless earbuds case after class in AB4 5th floor. Has a matte silicone cover.' WHERE id='CF-1043'");
    await fixture.execute("UPDATE items SET description='Found on the back desk after the 11:30 AM Algorithms lecture in AB4 Room 504. Silicone matte black protective shell with both earbuds inside.' WHERE id='CF-1041'");
    await fixture.execute("UPDATE items SET private_image_url='private-photo-to-keep' WHERE id='CF-1039'");
    await fixture.execute("UPDATE items SET title='My edited report', updated_at=5 WHERE id='CF-1038'");
    await fixture.execute("UPDATE items SET status='RETURNED', step=4 WHERE id='CF-1040'");
    assert.equal(runSeed(url).status, 0);
    assert.equal(await photoCount(), 0, "ordinary initialization must not backfill existing rows");
    const snapshot = async () => {
      const data = [(await fixture.execute("SELECT id,user_id,title,description,status,step,updated_at,embedding_json FROM items ORDER BY id")).rows];
      for (const table of ["users", "claims", "matches", "notifications"]) data.push((await fixture.execute(`SELECT * FROM ${table} ORDER BY id`)).rows);
      return digest(data);
    };
    const before = await snapshot();
    const result = refresh(filename);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(await photoCount(), 11, "only untouched demo fixtures missing both photos should change");
    assert.equal((await fixture.execute("SELECT private_image_url FROM items WHERE id='CF-1039'")).rows[0].private_image_url, "private-photo-to-keep");
    assert.equal((await fixture.execute("SELECT public_image_url FROM items WHERE id='CF-1038'")).rows[0].public_image_url, null);
    const refreshed = (await fixture.execute("SELECT * FROM items WHERE id='CF-1042'")).rows[0];
    await assertBundledPhoto("CF-1042", refreshed.private_image_url as string);
    assert.notEqual(refreshed.public_image_url, refreshed.private_image_url);
    assert.equal(await snapshot(), before);
    await fixture.execute("CREATE TRIGGER no_photo_updates BEFORE UPDATE ON items BEGIN SELECT RAISE(ABORT, 'unexpected write'); END");
    assert.equal(refresh(filename).status, 0, "repeat must not rewrite existing photos");
    await fixture.execute("DROP TRIGGER no_photo_updates");
    await fixture.execute("UPDATE items SET public_image_url=NULL, private_image_url=NULL WHERE id='CF-1042'");
    await fixture.execute("CREATE TABLE deployment_keys (purpose TEXT PRIMARY KEY, fingerprint TEXT NOT NULL)");
    assert.notEqual(refresh(filename).status, 0, "refuse a production-marked database");
    assert.equal(await photoCount(), 10);
    await fixture.execute("DROP TABLE deployment_keys");
    await fixture.execute("INSERT INTO items (id,user_id,title,type,category,zone,description,occurred_at,created_at) VALUES ('other','usr-student','New report','LOST','Keys','AB4','Not a fixture',1,1)");
    assert.notEqual(refresh(filename).status, 0, "refuse a database with reports outside the fixture IDs");
    assert.equal(await photoCount(), 10);
    await fixture.execute("DELETE FROM items WHERE id='other'");
    await fixture.execute("INSERT INTO users (id,name,email,password_hash,created_at) VALUES ('unrelated','Student','student@example.test','test',1)");
    assert.notEqual(refresh(filename).status, 0, "refuse a mixed/student database");
    assert.equal(await photoCount(), 10);
    const missing = path.join(root, "must not create.db");
    assert.notEqual(refresh(missing).status, 0);
    assert.equal(fs.existsSync(missing), false);
    assert.notEqual(refresh().status, 0, "never fall back to DATABASE_URL for this operation");
    assert.equal(fs.existsSync(ignored), false);
  } finally { fixture.close(); }
});

test("showcase prepare-only CLI creates different fresh databases and ignores an inherited original target", async () => {
  const originalPath = path.join(root, "original-fixture.db");
  const original = createClient({ url: fixtureUrl(originalPath) });
  const presentation = fs.mkdtempSync(path.join(root, "demo space #"));
  try {
    await original.execute("CREATE TABLE sentinel (value TEXT NOT NULL)");
    await original.execute("INSERT INTO sentinel VALUES ('keep existing fixture data')");
    const launches: Array<{ databasePath: string; databaseUrl: string; fresh: boolean; inserted: Record<string, number>; port: number }> = [];
    for (let run = 0; run < 2; run++) {
      const result = runDemo({ DATABASE_URL: fixtureUrl(originalPath), CAMPUSFIND_TEST_TMP: presentation, CAMPUSFIND_DEMO_PORT: "3107", PORT: "3000" });
      assert.equal(result.status, 0, result.stderr);
      const output = JSON.parse(result.stdout.trim());
      assert.equal(output.fresh, true);
      assert.equal(output.port, 3107);
      assert.deepEqual(output.inserted, { users: 3, items: 120, matches: 6, claims: 3, notifications: 7 });
      assert.notEqual(output.databasePath, originalPath);
      assert.ok(path.relative(presentation, output.databasePath).startsWith("campusfind-demo-"));
      assert.equal(output.databaseUrl, fixtureUrl(output.databasePath));
      assert.ok(fs.existsSync(output.databasePath));
      const prepared = createClient({ url: output.databaseUrl });
      try {
        assert.equal(Number((await prepared.execute("SELECT COUNT(*) AS count FROM items")).rows[0].count), 120);
        const rows = (await prepared.execute("SELECT private_verification_detail FROM items")).rows;
        for (const row of rows) assert.ok(!result.stdout.includes(String(row.private_verification_detail)), "CLI printed a private answer");
        const codes = (await prepared.execute("SELECT handover_code FROM claims WHERE handover_code IS NOT NULL")).rows;
        for (const row of codes) assert.ok(!result.stdout.includes(String(row.handover_code)), "CLI printed a stored pickup record");
        const { databasePath, databaseUrl, ...metadata } = output;
        assert.ok(!/\d{6}/.test(JSON.stringify(metadata)), "CLI metadata contained pickup digits");
      } finally { prepared.close(); }
      launches.push(output);
    }
    assert.notEqual(launches[0].databasePath, launches[1].databasePath);
    assert.notEqual(path.dirname(launches[0].databasePath), path.dirname(launches[1].databasePath));
    assert.equal((await original.execute("SELECT value FROM sentinel")).rows[0].value, "keep existing fixture data");
  } finally { original.close(); }
});

test("showcase CLI isolates config before imports, uses a random JWT secret and disables dotenv/cloud/mail", () => {
  const script = `
    import assert from 'node:assert/strict';
    import fs from 'node:fs';
    process.argv = [process.execPath, 'src/demo.ts', '--prepare-only'];
    await import(${JSON.stringify(new URL("../src/demo.ts", import.meta.url).href)});
    if (process.exitCode) process.exit(process.exitCode);
    const { config } = await import(${JSON.stringify(new URL("../src/config.ts", import.meta.url).href)});
    assert.equal(config.storageMode, 'db');
    assert.equal(config.port, 3001);
    assert.equal(config.appUrl, 'http://localhost:3001');
    assert.equal(config.databaseAuthToken, undefined);
    assert.equal(config.geminiApiKey, '');
    assert.equal(config.openaiApiKey, '');
    assert.equal(config.smtp.host, '');
    assert.equal(config.smtp.user, '');
    assert.equal(config.smtp.pass, '');
    assert.notEqual(config.jwtSecret, 'inherited-secret');
    assert.ok(/^[0-9a-f]{64}$/.test(config.jwtSecret));
    assert.ok(!fs.existsSync(process.env.DOTENV_CONFIG_PATH));
    assert.equal(process.env.VERCEL, '');
    const { sendAlertEmail } = await import(${JSON.stringify(new URL("../src/services/email.ts", import.meta.url).href)});
    await sendAlertEmail('student@diu.edu.bd', 'Synthetic demo alert', 'synthetic-private-pickup-marker');
  `;
  const result = runDemo({ CAMPUSFIND_DEMO_PORT: "", PORT: "3000", APP_URL: "http://inherited.invalid", JWT_SECRET: "inherited-secret", STORAGE_MODE: "disk", DATABASE_AUTH_TOKEN: "dummy-cloud-token", GEMINI_API_KEY: "dummy-gemini-key", OPENAI_API_KEY: "dummy-openai-key", SMTP_HOST: "smtp.invalid", SMTP_USER: "dummy-user", SMTP_PASS: "dummy-pass", VERCEL: "" }, script);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(!result.stdout.includes("synthetic-private-pickup-marker"), "the demo printed a simulated private email body");
  assert.equal(JSON.parse(result.stdout.trim()).fresh, true);
});

test("showcase CLI refuses port 3000 and invalid ports before creating any database", () => {
  const beforeEntries = fs.readdirSync(root).sort();
  for (const port of ["3000", "0", "65536", "not-a-port"]) {
    const result = runDemo({ CAMPUSFIND_DEMO_PORT: port });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /CAMPUSFIND_DEMO_PORT/);
    assert.equal(result.stdout, "");
  }
  assert.deepEqual(fs.readdirSync(root).sort(), beforeEntries);
});
