import test from "node:test";
import assert from "node:assert/strict";
import { NOT_BY_INVITE, PAGES, SECTIONS, PRESETS, can, parsePermissions, sectionPages, parseInvitePermissions } from "../src/permissions.ts";

const user = (role, permissions = {}) => ({ role, permissions });
const pageIds = Object.keys(PAGES);

test("registry has the 18 dashboard pages, each in a known section", () => {
  assert.equal(pageIds.length, 18);
  for (const p of Object.values(PAGES)) assert.ok(Object.hasOwn(SECTIONS, p.section));
  assert.deepEqual(sectionPages("bot").sort(), pageIds.filter((id) => id.startsWith("bot.")).sort());
});

test("admin can do anything on every page and the watchlist app", () => {
  for (const k of [...pageIds, "watchlist"]) {
    assert.equal(can(user("admin"), k, "view"), true);
    assert.equal(can(user("admin"), k, "edit"), true);
  }
});

test("missing key means none; edit implies view; view does not imply edit", () => {
  assert.equal(can(user("viewer"), "bot.reminders", "view"), false);
  assert.equal(can(user("viewer", { "bot.reminders": "view" }), "bot.reminders", "view"), true);
  assert.equal(can(user("viewer", { "bot.reminders": "view" }), "bot.reminders", "edit"), false);
  assert.equal(can(user("viewer", { "bot.reminders": "edit" }), "bot.reminders", "view"), true);
});

test("a grant on one page does not leak to siblings or other sections", () => {
  const u = user("editor", { "bot.reminders": "edit" });
  assert.equal(can(u, "bot.guilds", "view"), false);
  assert.equal(can(u, "cdn.objects", "view"), false);
  assert.equal(can(u, "watchlist", "view"), false);
});

test("legacy section keys no longer grant anything", () => {
  assert.equal(can(user("editor", { bot: "edit" }), "bot.status", "view"), false);
});

test("presets only use registry keys and valid levels, and cover whole sections", () => {
  for (const p of Object.values(PRESETS)) assert.deepEqual(parsePermissions(p), p);
  assert.deepEqual(Object.keys(PRESETS["Bot viewer"]).sort(), sectionPages("bot").sort());
  assert.ok(Object.values(PRESETS["Bot viewer"]).every((l) => l === "view"));
  assert.deepEqual(PRESETS["Watchlist editor"], { watchlist: "edit" });
});

test("parsePermissions accepts page ids and watchlist, rejects everything else", () => {
  assert.deepEqual(parsePermissions({ "bot.status": "view", watchlist: "edit" }), { "bot.status": "view", watchlist: "edit" });
  assert.equal(parsePermissions({ bot: "view" }), null); // section key, not a page
  assert.equal(parsePermissions({ nope: "view" }), null);
  assert.equal(parsePermissions({ "bot.status": "admin" }), null);
  assert.equal(parsePermissions(null), null);
  assert.equal(parsePermissions([]), null);
  assert.deepEqual(parsePermissions({}), {});
});

test("parsePermissions rejects inherited object keys, not just unknown names", () => {
  assert.equal(parsePermissions({ toString: "view" }), null);
  assert.equal(parsePermissions({ constructor: "edit" }), null);
  assert.equal(parsePermissions(JSON.parse('{"__proto__":"view"}')), null);
});

test("no preset grants console commands or the mod list", () => {
  assert.deepEqual(NOT_BY_INVITE, ["launcher.console", "launcher.distribution"]);
  for (const [name, preset] of Object.entries(PRESETS)) assert.ok(!NOT_BY_INVITE.some((key) => key in preset), name);
  assert.equal(PRESETS["Minecraft editor"]["launcher.restart"], "edit");
});

test("invites can grant pages but never console commands or the mod list", () => {
  assert.deepEqual(parseInvitePermissions({ watchlist: "edit", "bot.status": "view" }), { watchlist: "edit", "bot.status": "view" });
  assert.deepEqual(parseInvitePermissions({}), {});
  for (const key of NOT_BY_INVITE) for (const level of ["view", "edit"]) assert.equal(parseInvitePermissions({ [key]: level }), null, key);
  assert.deepEqual(parseInvitePermissions(PRESETS["Minecraft editor"]), PRESETS["Minecraft editor"]);
  assert.equal(parseInvitePermissions({ management: "edit" }), null);
  assert.equal(parseInvitePermissions(null), null);
});
