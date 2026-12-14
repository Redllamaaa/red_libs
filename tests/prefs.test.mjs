import test from "node:test";
import assert from "node:assert/strict";
import { formatDate, isLocale, isTimeZone, themeCookie } from "../src/prefs.ts";

test("time zones and locales are validated", () => {
  assert.ok(isTimeZone("Europe/London"));
  assert.ok(!isTimeZone("Mars/Base"));
  assert.ok(isLocale("en-GB") && !isLocale("xx-XX"));
});

test("formatDate honours locale and time zone", () => {
  const d = "2026-12-14T23:30:00Z";
  assert.equal(formatDate(d, { locale: "en-US", timeZone: "UTC" }, { dateStyle: "short" }), "12/14/26");
  assert.equal(formatDate(d, { locale: "en-GB", timeZone: "Asia/Tokyo" }, { dateStyle: "short" }), "15/12/2026");
});

test("theme cookie is domain-scoped only on redllamaaa.uk", () => {
  assert.ok(themeCookie("dark", "watch.redllamaaa.uk").includes("domain=.redllamaaa.uk"));
  assert.ok(!themeCookie("dark", "localhost").includes("domain"));
});
