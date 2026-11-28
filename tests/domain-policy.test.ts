import assert from "node:assert/strict";
import { test } from "node:test";
import { can, canonicalKey, requireCapability } from "../src/domain/authorization";

const student = (id: string) => ({ id, name: "Student", email: `${id}@example.test`, studentId: "S-1", role: "student" });
const staff = (id: string) => ({ id, name: "Desk", email: `${id}@example.test`, studentId: "STAFF-1", role: "staff" });

test("students can read their own private report but not another user's exact location", () => {
  assert.equal(can(student("u1"), "report.readPrivate", { ownerId: "u1" }), true);
  assert.equal(can(student("u1"), "report.readPrivate", { ownerId: "u2" }), false);
});

test("staff keeps current operational capabilities", () => {
  const staffUser = staff("desk-1");
  assert.equal(can(staffUser, "claim.review"), true);
  assert.equal(can(staffUser, "custody.manage"), true);
  assert.equal(can(staffUser, "audit.read"), true);
});

test("canonical keys are stable and safely delimited", () => {
  assert.equal(canonicalKey(["watchlist", "item-1", "u-1"]), "watchlist:item-1:u-1");
  assert.equal(canonicalKey(["watch:list", "item", "u"]), "watch%3Alist:item:u");
});

test("requireCapability throws a stable forbidden error", () => {
  assert.throws(() => requireCapability(student("u1"), "audit.read"), /Forbidden/);
});
