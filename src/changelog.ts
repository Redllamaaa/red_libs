// The launcher's changelog.md: the dashboard writes it, and the public launcher page and the dashboard's preview read it.
// Kept in one file so the two sides can't drift apart. No imports, so client components can use it.
export type Entry = { version: string; date: string; body: string };
export type Block = { kind: "heading" | "list" | "text"; lines: string[] };
export type Span = { kind: "text" | "strong" | "em" | "code"; text: string };

// "## 1.2.0 (2026-12-09)" or "## 1.2.0 - 09/12/2026" starts an entry, newest first.
export function parseChangelog(md: string): Entry[] {
  const entries: Entry[] = [];
  for (const line of md.split(/\r?\n/)) {
    const h = /^## (\S+)\s*[-–]?\s*(.*)$/.exec(line);
    if (h) entries.push({ version: h[1].replace(/^v/, ""), date: h[2].trim().replace(/^\((.*)\)$/, "$1"), body: "" });
    else if (entries.length) entries.at(-1)!.body += line + "\n";
  }
  return entries;
}

export function parseBlocks(md: string): Block[] {
  const blocks: Block[] = [];
  let open: Block | null = null; // the list or paragraph the next line continues
  for (const line of md.split(/\r?\n/)) {
    const heading = /^#{3,6}\s+(.+)$/.exec(line);
    const item = /^\s*[-*] (.+)$/.exec(line);
    if (!line.trim()) open = null;
    else if (heading) {
      blocks.push({ kind: "heading", lines: [heading[1].trim()] });
      open = null;
    } else if (item) {
      if (open?.kind !== "list") blocks.push((open = { kind: "list", lines: [] }));
      open.lines.push(item[1].trim());
    } else if (open?.kind === "list") open.lines[open.lines.length - 1] += ` ${line.trim()}`; // wrapped item
    else {
      if (!open) blocks.push((open = { kind: "text", lines: [] }));
      open.lines.push(line.trim());
    }
  }
  return blocks;
}

// Underscores inside words (red_bot) are not emphasis.
const INLINE = /\*\*(.+?)\*\*|(?<!\w)_([^_]+)_(?!\w)|`([^`]+)`/g;

export function parseInline(text: string): Span[] {
  const spans: Span[] = [];
  let end = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > end) spans.push({ kind: "text", text: text.slice(end, m.index) });
    spans.push(m[1] ? { kind: "strong", text: m[1] } : m[2] ? { kind: "em", text: m[2] } : { kind: "code", text: m[3] });
    end = m.index + m[0].length;
  }
  if (end < text.length) spans.push({ kind: "text", text: text.slice(end) });
  return spans;
}

// Turns conventional-commit subjects into a changelog.md section.
const SECTIONS: [heading: string, types: string[]][] = [
  ["Features", ["feat"]],
  ["Fixes", ["fix"]],
  ["Improvements", ["perf", "refactor"]],
];
const RE = /^(\w+)(?:\(([^)]*)\))?(!)?:\s*(.+)$/;

// ponytail: chore/ci/docs/test/style/build and non-conventional subjects are dropped; widen SECTIONS if you want them.
export function buildChangelog(version: string, date: string, subjects: string[]): string {
  const by = new Map<string, string[]>();
  for (const s of subjects) {
    const m = RE.exec(s.trim());
    if (!m) continue;
    const [, type, scope, breaking, text] = m;
    const heading = breaking ? "Breaking changes" : SECTIONS.find(([, t]) => t.includes(type))?.[0];
    if (!heading) continue;
    by.set(heading, [...(by.get(heading) ?? []), `- ${scope ? `**${scope}:** ` : ""}${text}`]);
  }
  const order = ["Breaking changes", ...SECTIONS.map(([h]) => h)];
  const body = order.filter((h) => by.has(h)).map((h) => `### ${h}\n\n${by.get(h)!.join("\n")}`);
  return `## ${version} (${date})\n\n${body.join("\n\n") || "_No user-facing changes._"}\n`;
}

// The version after a release tag: RedLauncher always goes up by one patch number. Null for anything that isn't x.y.z.
export function nextVersion(tag: string | null): string | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(tag ?? "");
  return m && `${m[1]}.${m[2]}.${Number(m[3]) + 1}`;
}

const HEADER = "# Changelog\n\n";
// Newest section goes first, under a single "# Changelog" heading.
export function prependSection(existing: string, section: string): string {
  return HEADER + section.trim() + "\n\n" + existing.replace(/^# Changelog\s*/, "").trim() + "\n";
}
