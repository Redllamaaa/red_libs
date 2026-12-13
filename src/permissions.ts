// Per-section access levels. Framework-free so it can be unit tested and
// imported from client code. `management` is deliberately not a section:
// it stays admin-only (isAdminRole).
import type { UserRole } from "./types";

export const SECTIONS = {
  launcher: { label: "Launcher / distribution" },
  bot: { label: "Bot" },
  cdn: { label: "CDN" },
  github: { label: "GitHub" },
  root: { label: "Root site content" },
  watchlist: { label: "Watchlist" },
} as const;

export type SectionId = keyof typeof SECTIONS;
export type Level = "view" | "edit";
export type Permissions = Partial<Record<SectionId, Level>>;

export const PRESETS: Record<string, Permissions> = {
  "Watchlist viewer": { watchlist: "view" },
  "Watchlist editor": { watchlist: "edit" },
  "Launcher editor": { launcher: "edit" },
  "Bot viewer": { bot: "view" },
};

export function can(
  user: { role: UserRole; permissions: Permissions },
  section: SectionId,
  level: Level,
): boolean {
  if (user.role === "admin") return true;
  const have = user.permissions[section];
  return have === "edit" || (have === "view" && level === "view");
}

// Validates an untrusted payload; returns null if anything is unknown.
export function parsePermissions(input: unknown): Permissions | null {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return null;
  const out: Permissions = {};
  for (const [key, value] of Object.entries(input)) {
    if (!Object.hasOwn(SECTIONS, key) || (value !== "view" && value !== "edit")) return null;
    out[key as SectionId] = value;
  }
  return out;
}
