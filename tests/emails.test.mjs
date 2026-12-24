import test from "node:test";
import assert from "node:assert/strict";
import "./hooks.mjs";

const { sendPasswordResetEmail } = await import("../src/password-reset-email.ts");
const { sendInviteEmail } = await import("../src/invite-email.ts");
const { sendEmailChangeVerifyEmail, sendEmailChangedEmail } = await import("../src/notice-emails.ts");

process.env.RESEND_API_KEY = "test";
// Catches what would go to Resend.
let sent;
globalThis.fetch = async (_url, init) => {
  sent = JSON.parse(init.body);
  return Response.json({ id: "1" });
};

test("the plain-text version has the link and UK time, and no HTML", async () => {
  const expiresAt = new Date("2026-07-01T23:30:00Z"); // 00:30 the next day in the UK
  await sendPasswordResetEmail({ email: "a@example.test", token: "abc", expiresAt });
  assert.match(sent.text, /^Reset Password:\nhttps:\/\/redllamaaa\.uk\/reset-password\?token=abc$/m);
  for (const part of [sent.text, sent.html]) assert.match(part, /2 July 2026 at 00:30/);
  assert.doesNotMatch(sent.text, /[<>]|&#/);

  await sendInviteEmail({ email: "a@example.test", role: "viewer", token: "abc", expiresAt });
  assert.match(sent.text, /redllamaaa\.uk\/invite\/abc\n/);
  await sendEmailChangeVerifyEmail("a@example.test", "abc", expiresAt);
  assert.match(sent.text, /redllamaaa\.uk\/verify-email\?token=abc\n/);
});

test("an address with odd characters stays escaped in HTML and readable in text", async () => {
  await sendEmailChangedEmail("old@example.test", "o'neil&<b>@example.test");
  assert.ok(sent.text.includes("o'neil&<b>@example.test"));
  assert.ok(!sent.html.includes("&<b>@"));
});
