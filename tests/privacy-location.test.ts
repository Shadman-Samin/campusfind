import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";

const root = fs.mkdtempSync(path.join(process.env.CAMPUSFIND_TEST_TMP || os.tmpdir(), "campusfind-location-"));
process.chdir(root);
process.env.DATABASE_URL = "file:./location.db";
process.env.AI_PROVIDER = "lexical";
process.env.STORAGE_MODE = "db";
process.env.JWT_SECRET = "isolated-location-test-secret-not-for-deployment";
process.env.HANDOVER_KEY = "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef";
process.env.SMTP_HOST = "";
process.env.DOTENV_CONFIG_PATH = path.join(root, "missing-dotenv");

const { default: app } = await import("../src/app");
const { client } = await import("../src/db");

async function request(method: string, url: string, cookie = "", body?: unknown) {
  const response = await app.request(url, {
    method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json().catch(() => ({})), cookie: response.headers.get("set-cookie")?.split(";")[0] || "" };
}

let owner = "";
let staff = "";
let unrelated = "";

before(async () => {
  assert.equal((await request("GET", "/api/health")).status, 200);
  owner = (await request("POST", "/api/auth/login", "", { email: "student@diu.edu.bd", password: "demo1234" })).cookie;
  staff = (await request("POST", "/api/auth/login", "", { email: "desk@diu.edu.bd", password: "demo1234" })).cookie;
  unrelated = (await request("POST", "/api/auth/register", "", { name: "Unrelated Student", email: "location-unrelated@example.test", password: "test-password-123" })).cookie;
  assert.ok(owner && staff && unrelated);
});

after(() => client.close());

test("public item projection excludes exact location", async () => {
  const response = await request("GET", "/api/items/CF-1043");
  assert.equal(response.status, 200);
  assert.equal(response.data.item.zone, "AB4");
  assert.equal(response.data.item.locationDetail, undefined);
  assert.equal(response.data.item.location, "AB4");
});

test("report owner and staff can read exact location through a private endpoint", async () => {
  const ownerResponse = await request("GET", "/api/items/CF-1043/private-location", owner);
  const staffResponse = await request("GET", "/api/items/CF-1043/private-location", staff);
  assert.equal(ownerResponse.status, 200);
  assert.equal(staffResponse.status, 200);
  assert.equal(ownerResponse.data.locationDetail, "5th Floor");
});

test("unrelated student cannot read exact location", async () => {
  const response = await request("GET", "/api/items/CF-1043/private-location", unrelated);
  assert.equal(response.status, 403);
});
