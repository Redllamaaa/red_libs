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
  is("\x1b[31m[auth][error]\x1b[0m JWTSessionError: bad cookie", "quiet");
  is("Failed query: select nope column does not exist", "quiet");
  is("TMDb search failed: 500", "quiet");
});

test("the same error with different ids groups together", () => {
  assert.equal(fingerprint("Bot", "Failed reminder 12"), fingerprint("Bot", "Failed reminder 99"));
  assert.notEqual(fingerprint("Bot", "x"), fingerprint("Website", "x"));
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
