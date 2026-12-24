import test from "node:test";
import assert from "node:assert/strict";
import { buildChangelog, nextVersion, parseBlocks, parseChangelog, parseInline, prependSection } from "../src/changelog.ts";

test("reads both generated and hand-written version headings", () => {
  const md = "# Changelog\n\n## 1.2.0 (2026-12-09)\n\n### Fixes\n\n- a\n\n## v1.1.0 - 01/12/2026\n\n- b\n";
  assert.deepEqual(parseChangelog(md).map((e) => [e.version, e.date]), [["1.2.0", "2026-12-09"], ["1.1.0", "01/12/2026"]]);
});

test("splits headings, lists and paragraphs", () => {
  assert.deepEqual(parseBlocks("### Features\n\n- one\n- two\n  wrapped\n\nSome\ntext\n### Next\n- three"), [
    { kind: "heading", lines: ["Features"] },
    { kind: "list", lines: ["one", "two wrapped"] },
    { kind: "text", lines: ["Some", "text"] },
    { kind: "heading", lines: ["Next"] },
    { kind: "list", lines: ["three"] },
  ]);
});

test("inline marks lose their symbols, names with underscores keep them", () => {
  assert.deepEqual(parseInline("**ui:** crash in red_bot_x"), [{ kind: "strong", text: "ui:" }, { kind: "text", text: " crash in red_bot_x" }]);
  assert.deepEqual(parseInline("_No user-facing changes._"), [{ kind: "em", text: "No user-facing changes." }]);
  assert.deepEqual(parseInline("<b>hi</b>"), [{ kind: "text", text: "<b>hi</b>" }]);
});

test("groups conventional commits and drops noise", () => {
  const md = buildChangelog("1.2.0", "2026-12-09", [
    "feat(ui): crash dialog",
    "fix: repair button",
    "refactor!: new config format",
    "chore: bump deps",
    "random subject",
  ]);
  assert.match(md, /^## 1\.2\.0 \(2026-12-09\)/);
  assert.match(md, /### Breaking changes\n\n- new config format/);
  assert.match(md, /### Features\n\n- \*\*ui:\*\* crash dialog/);
  assert.match(md, /### Fixes\n\n- repair button/);
  assert.doesNotMatch(md, /bump deps|random/);
});

test("prepends under one heading", () => {
  const out = prependSection("# Changelog\n\n## 1.0.0 (x)\n\n- a\n", "## 1.1.0 (y)\n\n- b\n");
  assert.equal(out, "# Changelog\n\n## 1.1.0 (y)\n\n- b\n\n## 1.0.0 (x)\n\n- a\n");
  assert.equal(prependSection("", "## 1.0.0 (x)\n").startsWith("# Changelog\n\n## 1.0.0"), true);
});

test("suggests the next patch version from a release tag only", () => {
  assert.equal(nextVersion("v1.0.25"), "1.0.26");
  assert.equal(nextVersion("1.9.9"), "1.9.10");
  for (const t of [null, "", "abc1234", "v1.0", "v1.0.0-beta"]) assert.equal(nextVersion(t), null);
});

test("a generated section is one the launcher page can show", () => {
  const [entry, ...rest] = parseChangelog(buildChangelog("1.0.26", "2026-12-22", ["feat: a", "fix(ui): b"]));
  assert.equal(rest.length, 0);
  assert.deepEqual([entry.version, entry.date], ["1.0.26", "2026-12-22"]);
  assert.deepEqual(parseBlocks(entry.body).map((b) => b.lines[0]), ["Features", "a", "Fixes", "**ui:** b"]);
});
