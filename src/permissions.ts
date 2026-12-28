// Per-page access levels for the dashboard, plus one app-level `watchlist` key
// for the watchlist app. Framework-free so it can be unit tested and imported
// from client code. `management` is deliberately not a page: it stays
// admin-only (isAdminRole).
import type { UserRole } from "./types";

// Groups for the admin UI and presets only; a section key grants nothing.
export const SECTIONS = {
  overview: { label: "Overview" },
  bot: { label: "Bot" },
  github: { label: "GitHub" },
  launcher: { label: "Minecraft" },
  cdn: { label: "CDN" },
  root: { label: "Root site" },
  stats: { label: "Watchlist stats" },
} as const;

export type SectionId = keyof typeof SECTIONS;

// One entry per dashboard page; adding a page is one line here plus its guard.
export const PAGES = {
  "overview.home": { section: "overview", label: "Overview" },
  "bot.status": { section: "bot", label: "Status & logs" },
  "bot.reminders": { section: "bot", label: "Reminders" },
  "bot.guilds": { section: "bot", label: "Servers" },
  "bot.birthdays": { section: "bot", label: "Birthdays" },
  "bot.data": { section: "bot", label: "Other data" },
  "github.commits": { section: "github", label: "Commits" },
  "github.public": { section: "github", label: "Public repos" },
  "launcher.server": { section: "launcher", label: "Server status" },
  // Gates only the restart button on the server page.
  "launcher.restart": { section: "launcher", label: "Restart server" },
  // Gates running RCON commands from the console on the server page. Equivalent to operator access: grant sparingly.
  "launcher.console": { section: "launcher", label: "Server console commands" },
  // The launcher runs the mods this names on players' PCs, and so does the game server: grant sparingly.
  "launcher.distribution": { section: "launcher", label: "Distribution" },
  "launcher.changelog": { section: "launcher", label: "Changelog" },
  "launcher.backgrounds": { section: "launcher", label: "Backgrounds" },
  "cdn.objects": { section: "cdn", label: "R2 objects" },
  "cdn.upload": { section: "cdn", label: "Upload files" },
  "root.object-editor": { section: "root", label: "Home page" },
  "stats.watchlist": { section: "stats", label: "Watchlist stats" },
} as const satisfies Record<string, { section: SectionId; label: string }>;

export type PageId = keyof typeof PAGES;
// `watchlist` is the watchlist app's own single level.
export type PermissionKey = PageId | "watchlist";
export type Level = "view" | "edit";
export type Permissions = Partial<Record<PermissionKey, Level>>;

export function sectionPages(section: SectionId): PageId[] {
  return (Object.keys(PAGES) as PageId[]).filter((id) => PAGES[id].section === section);
}

// Every page of a section at one level; used by presets and the UI quick-set.
function fillSection(section: SectionId, level: Level): Permissions {
  return Object.fromEntries(sectionPages(section).map((id) => [id, level]));
}

// Never granted by an invite (whoever holds the link can claim it) or a preset: these run commands on the
// server or code on players' PCs. An admin gives them by hand on the Users page.
export const NOT_BY_INVITE: PermissionKey[] = ["launcher.console", "launcher.distribution"];

export const PRESETS: Record<string, Permissions> = {
  "Watchlist viewer": { watchlist: "view" },
  "Watchlist editor": { watchlist: "edit" },
  "Minecraft editor": Object.fromEntries(Object.entries(fillSection("launcher", "edit")).filter(([id]) => !NOT_BY_INVITE.includes(id as PageId))),
  "Bot viewer": fillSection("bot", "view"),
};

export function can(
  user: { role: UserRole; permissions: Permissions },
  key: PermissionKey,
  level: Level,
): boolean {
  if (user.role === "admin") return true;
  const have = user.permissions[key];
  return have === "edit" || (have === "view" && level === "view");
}

// Validates an untrusted payload; returns null if anything is unknown.
export function parsePermissions(input: unknown): Permissions | null {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return null;
  const out: Permissions = {};
  for (const [key, value] of Object.entries(input)) {
    if (!(Object.hasOwn(PAGES, key) || key === "watchlist") || (value !== "view" && value !== "edit")) return null;
    out[key as PermissionKey] = value;
  }
  return out;
}

// parsePermissions for an invite; also null if it asks for anything in NOT_BY_INVITE.
export function parseInvitePermissions(input: unknown): Permissions | null {
  const permissions = parsePermissions(input);
  return permissions && !NOT_BY_INVITE.some((key) => key in permissions) ? permissions : null;
}
