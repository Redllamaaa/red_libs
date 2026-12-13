import test from "node:test";
import assert from "node:assert/strict";
import { SECTIONS, PRESETS, can, parsePermissions } from "../src/permissions.ts";

const user = (role, permissions = {}) => ({ role, permissions });

test("admin can do anything in every section", () => {
  for (const s of Object.keys(SECTIONS)) {
    assert.equal(can(user("admin"), s, "view"), true);
    assert.equal(can(user("admin"), s, "edit"), true);
  }
});

test("missing key means none; edit implies view; view does not imply edit", () => {
  assert.equal(can(user("viewer"), "bot", "view"), false);
  assert.equal(can(user("viewer", { bot: "view" }), "bot", "view"), true);
  assert.equal(can(user("viewer", { bot: "view" }), "bot", "edit"), false);
  assert.equal(can(user("viewer", { bot: "edit" }), "bot", "view"), true);
  assert.equal(can(user("viewer", { bot: "edit" }), "bot", "edit"), true);
  assert.equal(can(user("editor", { bot: "edit" }), "cdn", "view"), false);
});

test("presets only use real sections and valid levels", () => {
  for (const p of Object.values(PRESETS)) {
    assert.deepEqual(parsePermissions(p), p);
  }
});

test("parsePermissions rejects unknown sections, bad levels and non-objects", () => {
  assert.equal(parsePermissions({ nope: "view" }), null);
  assert.equal(parsePermissions({ bot: "admin" }), null);
  assert.equal(parsePermissions(null), null);
  assert.equal(parsePermissions([]), null);
  assert.deepEqual(parsePermissions({}), {});
});

test("parsePermissions rejects inherited object keys, not just unknown names", () => {
  assert.equal(parsePermissions({ toString: "view" }), null);
  assert.equal(parsePermissions({ constructor: "edit" }), null);
  assert.equal(parsePermissions(JSON.parse('{"__proto__":"view"}')), null);
});
