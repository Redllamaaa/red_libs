import test from "node:test";
import assert from "node:assert/strict";
import { passwordProblem } from "../src/password-rules.ts";

test("passwords are 12 to 128 characters", () => {
  for (const n of [12, 128]) assert.equal(passwordProblem("a".repeat(n)), null);
  for (const n of [0, 11, 129]) assert.match(passwordProblem("a".repeat(n)), /12 to 128/);
});
