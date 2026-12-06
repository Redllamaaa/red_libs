import test from "node:test";
import assert from "node:assert/strict";
import {
  createPasswordHash,
  getOrCreateBootstrapUser,
  safeEqual,
  isCrossSiteRequest,
  isSessionVersionCurrent,
  verifyPasswordHash,
} from "../src/core.ts";

test("password hashes verify only with the right password", () => {
  const hash = createPasswordHash("secret");
  assert.equal(verifyPasswordHash("secret", hash), true);
  assert.equal(verifyPasswordHash("wrong", hash), false);
  assert.equal(verifyPasswordHash("secret", "malformed"), false);
});

test("session version invalidates tokens after a password reset", () => {
  assert.equal(isSessionVersionCurrent(4, 4), true);
  assert.equal(isSessionVersionCurrent(3, 4), false);
  assert.equal(isSessionVersionCurrent(undefined, 4), false);
  assert.equal(isSessionVersionCurrent("4", 4), false);
});

const owner = {
  id: "owner",
  email: "owner@example.com",
  role: "admin",
  sessionVersion: 0,
  passwordHash: createPasswordHash("secret"),
};
const claims = { id: "owner", email: "owner@example.com", role: "admin", sessionVersion: 0 };

test("bootstrap owner creation returns the newly inserted user", async () => {
  const user = await getOrCreateBootstrapUser(
    owner.email,
    "secret",
    async () => owner,
    async () => assert.fail("should not look up when insert succeeds"),
  );
  assert.deepEqual(user, claims);
});

test("bootstrap login accepts a concurrent insert only with the same password", async () => {
  const lost = () => Promise.resolve(null);
  assert.deepEqual(
    await getOrCreateBootstrapUser(owner.email, "secret", lost, async (e) =>
      e === owner.email ? owner : null,
    ),
    claims,
  );
  assert.equal(await getOrCreateBootstrapUser(owner.email, "wrong", lost, async () => owner), null);
  assert.equal(await getOrCreateBootstrapUser(owner.email, "secret", lost, lost), null);
});

test("only same-origin or header-less requests count as same-site", () => {
  const req = (h) => new Headers({ host: "dashboard.redllamaaa.uk", ...h });
  const cross = (h) => isCrossSiteRequest(req(h));

  assert.equal(cross({}), false); // curl / server-to-server
  assert.equal(cross({ "sec-fetch-site": "same-origin" }), false);
  assert.equal(cross({ "sec-fetch-site": "none" }), false);
  assert.equal(cross({ "sec-fetch-site": "same-site" }), true); // sibling subdomain
  assert.equal(cross({ "sec-fetch-site": "cross-site" }), true);
  // Sec-Fetch-Site wins over a matching Origin.
  assert.equal(cross({ "sec-fetch-site": "same-site", origin: "https://dashboard.redllamaaa.uk" }), true);

  // Older browsers: fall back to Origin vs Host.
  assert.equal(cross({ origin: "https://dashboard.redllamaaa.uk" }), false);
  assert.equal(cross({ origin: "https://watchlist.redllamaaa.uk" }), true);
  assert.equal(cross({ origin: "null" }), true);
});

test("safeEqual compares strings of any length", () => {
  assert.equal(safeEqual("secret", "secret"), true);
  assert.equal(safeEqual("secret", "secrets"), false);
  assert.equal(safeEqual("", "x"), false);
});
