import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import "./hooks.mjs";

// The shared counter is "down" here, so these also prove alerts still go out without a database.
globalThis.testDb = new Proxy({}, { get: () => { throw new Error("db down"); } });
const { decide, installAlerts, memoryLimiter, requestErrorReporter, resilient } = await import("../src/alerts.ts");

const { workAsyncStorage } = await import("next/dist/server/app-render/work-async-storage.external");

const HOOK = "https://discord.com/api/webhooks/1/tok";
const context = { routePath: "/invite/[token]" };
const settle = () => new Promise((r) => setTimeout(r, 80));
let sent = [];
const printed = [];
const real = console.error;
console.error = (...a) => printed.push(a);
installAlerts("Website");
installAlerts("Website"); // a second call must not wrap twice
const report = requestErrorReporter("Website");

beforeEach(() => {
  sent = [];
  printed.length = 0;
  process.env.DISCORD_ALERT_WEBHOOK = HOOK;
  globalThis.fetch = async (_url, init) => (sent.push(JSON.parse(init.body)), new Response(null, { status: 204 }));
});
test.after(() => { console.error = real; });

test("posts once, pings at the 10th, then stays quiet", async () => {
  const limited = memoryLimiter();
  const got = [];
  for (let i = 0; i < 12; i++) got.push(await decide("k", "quiet", limited));
  assert.deepEqual(got, ["post", ...Array(8).fill("skip"), "ping", "skip", "skip"]);
});

test("serious errors ping once, ignored ones never", async () => {
  const limited = memoryLimiter();
  assert.equal(await decide("k", "ping", limited), "ping");
  for (let i = 0; i < 11; i++) assert.equal(await decide("k", "ping", limited), "skip");
  assert.equal(await decide("other", "ignore", limited), "skip");
});

test("still decides when the database is down or hangs", async () => {
  assert.equal(await decide("a", "ping", resilient(async () => { throw new Error("down"); })), "ping");
  assert.equal(await decide("b", "ping", resilient(() => new Promise(() => {}), 20)), "ping");
});

test("console.error still prints, and sends one alert", async () => {
  console.error("TMDb failed:", new Error("one"));
  await settle();
  assert.equal(printed.length, 1);
  assert.equal(sent.length, 1);
  assert.match(sent[0].embeds[0].title, /TMDb failed: Error: one/);
});

test("nothing is sent without a webhook", async () => {
  delete process.env.DISCORD_ALERT_WEBHOOK;
  console.error("quiet please");
  await report(new Error("quiet too"), {}, context);
  await settle();
  assert.equal(sent.length, 0);
});

test("the same error through both hooks sends one alert, with the route pattern only", async () => {
  const err = new Error("two");
  console.error(err); // Next's order
  await report(err, { path: "/invite/SECRET" }, context);
  console.error(err);
  await settle();
  assert.equal(sent.length, 1);
  assert.match(JSON.stringify(sent), /\/invite\/\[token\]/);
  assert.doesNotMatch(JSON.stringify(sent), /SECRET/);
});

test("errors logged while sending don't loop", async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; console.error("discord unreachable"); throw new Error("x"); };
  console.error("three");
  await settle();
  assert.equal(calls, 1);
});

const on = async (route, message) => {
  workAsyncStorage.run({ route }, () => console.error(message));
  await settle();
  return sent.at(-1).embeds[0];
};

test("a logged error links to the page it happened on", async () => {
  const embed = await on("/launcher", "location one");
  assert.equal(embed.url, "https://redllamaaa.uk/launcher");
  assert.equal(embed.description, "Page: https://redllamaaa.uk/launcher");
});

test("routes that can't be opened are named, not linked", async () => {
  const page = await on("/invite/[token]", "location two");
  assert.equal(page.url, undefined);
  assert.equal(page.description, "Page: redllamaaa.uk/invite/[token]");
  const api = await on("/api/auth/reset-password", "location three");
  assert.equal(api.url, undefined);
  assert.equal(api.description, "Page: redllamaaa.uk/api/auth/reset-password");
});

test("an uncaught error's file path becomes its address", async () => {
  await report(new Error("location four"), {}, { routePath: "/(site)/settings/page" });
  assert.equal(sent[0].embeds[0].url, "https://redllamaaa.uk/settings");
});

test("a stream of different errors is capped", async () => {
  for (let i = 0; i < 40; i++) console.error(`flood ${String.fromCharCode(97 + (i % 26)).repeat(i + 1)}`);
  await settle();
  assert.ok(sent.length >= 10 && sent.length <= 20, String(sent.length));
});
