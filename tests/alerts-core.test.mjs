import test from "node:test";
import assert from "node:assert/strict";
import { buildMessage, classify, describe, fingerprint, redact } from "../src/alerts-core.ts";

test("query parameters never leave", () => {
  const out = redact("Failed query: select * from users where email = $1\nparams: a@b.com,scrypt$32768$8$3$aa$bb");
  assert.match(out, /Failed query/);
  assert.doesNotMatch(out, /a@b\.com|scrypt|params/);
});

test("the reason for a failed query survives its parameters", () => {
  const text = describe([new Error("Failed query: select 1\nparams: a@b.com,line one\nsecond line", { cause: new Error("Error connecting to database: fetch failed") })]);
  assert.equal(classify(text), "ping");
  assert.match(redact(text), /Error connecting to database/);
  assert.doesNotMatch(redact(text), /a@b\.com|params|second line/);
});

test("secrets and personal data are removed", () => {
  const hex = "a".repeat(64);
  const out = redact(
    `x@y.co 81.2.69.142 2a00:23c7:1:2:3:4:5:6 Bearer abc.def postgres://u:pw@h/db https://a.uk/p?token=1 https://discord.com/api/webhooks/1/tok ${hex}`,
  );
  for (const s of ["x@y.co", "81.2.69.142", "2a00:23c7", "abc.def", "pw", "token=1", "/tok", hex]) assert.ok(!out.includes(s), s);
});

test("severity", () => {
  const is = (text, want) => assert.equal(classify(text), want, text);
  is("Failed query: select 1 Error connecting to database: fetch failed", "ping");
  is("DATABASE_URL is not set", "ping");
  is("Resend failed: { statusCode: 401 }", "ping");
  is("Missing RESEND_API_KEY environment variable", "ping");
  is("\x1b[31m[auth][error]\x1b[0m CallbackRouteError: boom", "ping");
  is("\x1b[31m[auth][error]\x1b[0m CredentialsSignin: Read more", "ignore");
  is("[auth][details]: {}", "ignore");
  is("    at foo (file.js:1:1)", "ignore");
  is("\x1b[31m[auth][error]\x1b[0m JWTSessionError: Read more at https://errors.authjs.dev", "ignore"); // its cause is logged next
  is("\x1b[31m[auth][cause]\x1b[0m: az: Invalid Compact JWE", "quiet");
  is("Failed query: select nope column does not exist", "quiet");
  is("TMDb search failed: 500", "quiet");
  // Neon down for someone signed in: Auth.js logs only the failed query's stack, not its cause.
  is("\x1b[31m[auth][cause]\x1b[0m: Error: Failed query: select 1", "ping");
  is("NeonDbError: Server error (HTTP status 500): x", "ping");
  // Anyone can trigger these from outside.
  is("[auth][error] UnknownAction: Cannot parse action at /api/auth/xa", "ignore");
  is("[auth][error] MissingCSRF: CSRF token was missing", "ignore");
  is("[auth][error] InvalidProvider: Callback for provider type (credentials) is not supported", "ignore");
});

test("the same error with different ids groups together", () => {
  assert.equal(fingerprint("Bot", "Failed reminder 12"), fingerprint("Bot", "Failed reminder 99"));
  assert.notEqual(fingerprint("Bot", "x"), fingerprint("Website", "x"));
});

test("a database outage is one alert per site, whichever query fails", () => {
  const down = (q) => fingerprint("Website", `Failed query: ${q} Error connecting to database: fetch failed`);
  assert.equal(down("select a"), down("select b"));
});

test("query values inside logged objects are dropped", () => {
  const err = Object.assign(new Error("Failed query: x\nparams: Smith"), { params: ["Smith"] });
  const text = describe(["x", { error: err, params: ["Smith"] }]);
  assert.match(text, /Failed query/);
  assert.doesNotMatch(text, /Smith/);
});

test("short IPv6 is removed, times are kept, and huge text is quick", () => {
  assert.equal(redact("from 2a00:23c7::1 at 12:30:45"), "from [ip] at 12:30:45");
  const started = performance.now();
  redact("a".repeat(200_000));
  assert.ok(performance.now() - started < 1000);
});

test("only pings mention, and only the given user", () => {
  const base = { source: "Watchlist", title: "@everyone sam@example.test", tone: "bad" };
  const loud = buildMessage({ ...base, ping: true }, "42");
  assert.equal(loud.username, "Watchlist");
  assert.equal(loud.content, "<@42>");
  assert.deepEqual(loud.allowed_mentions, { users: ["42"] });
  assert.doesNotMatch(JSON.stringify(loud), /sam@example/);
  const quiet = buildMessage({ ...base, ping: false }, "42");
  assert.ok(!quiet.content);
  assert.deepEqual(quiet.allowed_mentions, { parse: [] });
});

test("the title isn't repeated in the message", () => {
  const body = (title, detail) => buildMessage({ source: "Website", title, detail, ping: false, tone: "warn" }).embeds[0].description;
  assert.equal(body("failed: x", "failed: x"), undefined);
  assert.equal(body("failed: x", "/route\nfailed: x\ncause"), "/route\ncause");
  assert.equal(body("10 times in 10 minutes: failed: x", "failed: x"), undefined);
  const long = "word ".repeat(80).trim(); // cut in the title, so the message keeps it whole
  assert.equal(body(long, long), long);
});
