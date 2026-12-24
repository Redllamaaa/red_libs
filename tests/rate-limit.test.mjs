import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { drizzle } from "drizzle-orm/pg-proxy";
import "./hooks.mjs";

// The real query, run on SQLite: close enough to Postgres for this one upsert, and nothing to install.
const sqlite = new DatabaseSync(":memory:");
sqlite.exec("create table rate_limit_buckets (key text primary key, count integer not null, window_started_at text not null)");
globalThis.testDb = drizzle(async (query, params) => {
  const named = Object.fromEntries(params.map((v, i) => [`$${i + 1}`, v instanceof Date ? v.toISOString() : v]));
  return { rows: sqlite.prepare(query).all(named).map(Object.values) };
});

const { isRateLimited, rateLimitedByIp, clientIp } = await import("../src/rate-limit.ts");

const MINUTE = 60_000;
const age = (ms) => sqlite.prepare("update rate_limit_buckets set window_started_at = ?").run(new Date(Date.now() - ms).toISOString());
const hits = async (n, keys, limit = 3) => {
  const out = [];
  for (let i = 0; i < n; i++) out.push(await isRateLimited(keys, limit, 15 * MINUTE));
  return out;
};

beforeEach(() => sqlite.exec("delete from rate_limit_buckets"));

test("allows up to the limit, then blocks", async () => {
  assert.deepEqual(await hits(5, ["login:a"]), [false, false, false, true, true]);
});

test("starts again once the window has passed, and not before", async () => {
  await hits(4, ["login:a"]);
  age(14 * MINUTE);
  assert.deepEqual(await hits(1, ["login:a"]), [true]);
  age(16 * MINUTE);
  assert.deepEqual(await hits(4, ["login:a"]), [false, false, false, true]);
});

test("one key over its limit is enough to block, and others are counted separately", async () => {
  await hits(3, ["ip:1"]);
  assert.deepEqual(await hits(1, ["email:new", "ip:1"]), [true]);
  assert.deepEqual(await hits(1, ["email:other"]), [false]);
});

test("stores no raw email or IP", async () => {
  await hits(1, ["email:sam@example.test"]);
  assert.match(sqlite.prepare("select key from rate_limit_buckets").get().key, /^[0-9a-f]{64}$/);
});

test("clears out counters over a day old", async (t) => {
  await hits(1, ["old"]);
  age(25 * 60 * MINUTE);
  t.mock.method(Math, "random", () => 0); // the cleanup runs on 1 call in 100
  await hits(1, ["new"]);
  assert.equal(sqlite.prepare("select count(*) as n from rate_limit_buckets").get().n, 1);
});

test("the IP comes from Cloudflare first, then the first forwarded address", () => {
  const ip = (h) => clientIp(new Headers(h));
  assert.equal(ip({ "cf-connecting-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" }), "1.1.1.1");
  assert.equal(ip({ "x-forwarded-for": "2.2.2.2, 3.3.3.3" }), "2.2.2.2");
  assert.equal(ip({}), null);
});

test("with no IP it blocks in production and allows in development", async (t) => {
  const before = process.env.NODE_ENV;
  t.after(() => (before === undefined ? delete process.env.NODE_ENV : (process.env.NODE_ENV = before)));
  process.env.NODE_ENV = "production";
  assert.equal(await rateLimitedByIp("reset", new Headers(), 10, MINUTE), true);
  process.env.NODE_ENV = "development";
  assert.equal(await rateLimitedByIp("reset", new Headers(), 10, MINUTE), false);
});
