import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import "./hooks.mjs";

const { requireAccess } = await import("../src/require-access.ts");
const { requireRole } = await import("../src/require-role.ts");
const { requireAccessApi } = await import("../src/require-access-api.ts");
const { requireRoleApi } = await import("../src/require-role-api.ts");
const { isAdminRole } = await import("../src/core.ts");

const signIn = (role, permissions = {}) => (globalThis.testSession = { user: { id: "u", role, permissions } });
// "ok", or the status the guard answered with.
const page = (guard) => guard.then(() => "ok", (e) => e.message);
const api = (guard) => guard.then((r) => (r.response ? `${r.response.status}` : "ok"));

beforeEach(() => {
  globalThis.testSession = null;
  globalThis.testHeaders = { "sec-fetch-site": "same-origin" };
});

test("signed out: 401 everywhere", async () => {
  assert.equal(await page(requireAccess("bot.status", "view")), "401");
  assert.equal(await page(requireRole(() => true)), "401");
  assert.equal(await api(requireAccessApi("bot.status", "view")), "401");
  assert.equal(await api(requireRoleApi(() => true)), "401");
});

test("a member gets only the pages and level they were given", async () => {
  signIn("viewer", { "bot.status": "view", "bot.reminders": "edit" });
  for (const [key, level, want] of [
    ["bot.status", "view", "ok"],
    ["bot.status", "edit", "403"],
    ["bot.reminders", "edit", "ok"],
    ["cdn.objects", "view", "403"],
    ["watchlist", "view", "403"],
  ]) {
    assert.equal(await page(requireAccess(key, level)), want, `page ${key} ${level}`);
    assert.equal(await api(requireAccessApi(key, level)), want, `api ${key} ${level}`);
  }
});

test("being an editor grants nothing by itself", async () => {
  signIn("editor");
  assert.equal(await page(requireAccess("bot.status", "view")), "403");
  assert.equal(await api(requireAccessApi("bot.status", "view")), "403");
});

test("admin-only guards let in admins and nobody else", async () => {
  signIn("editor", { "bot.status": "edit" });
  assert.equal(await page(requireRole(isAdminRole)), "403");
  assert.equal(await api(requireRoleApi(isAdminRole)), "403");
  signIn("admin");
  assert.equal(await page(requireRole(isAdminRole)), "ok");
  assert.equal(await api(requireRoleApi(isAdminRole)), "ok");
  assert.equal(await api(requireAccessApi("launcher.console", "edit")), "ok");
});

test("requests from another site are refused, even for an admin", async () => {
  signIn("admin");
  globalThis.testHeaders = { "sec-fetch-site": "same-site" };
  assert.equal(await api(requireRoleApi(() => true)), "403");
  assert.equal(await api(requireAccessApi("bot.status", "view")), "403");
});
