// Preference values shared by the settings page, the session and the apps.
export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export const WATCHLIST_SORTS = ["added", "title", "newest", "oldest"] as const;
export type WatchlistSort = (typeof WATCHLIST_SORTS)[number];

export const WATCHLIST_STATUS_FILTERS = [
  "all",
  "watching",
  "completed",
  "on_hold",
  "dropped",
  "plan_to_watch",
] as const;
export type WatchlistStatusFilter = (typeof WATCHLIST_STATUS_FILTERS)[number];

// Short list on purpose: one entry per language/region people actually pick.
export const LOCALES = [
  ["en-GB", "English (UK) · 14/12/2026"],
  ["en-US", "English (US) · 12/14/2026"],
  ["en-CA", "English (Canada) · 2026-12-14"],
  ["de-DE", "Deutsch · 14.12.2026"],
  ["fr-FR", "Français · 14/12/2026"],
  ["es-ES", "Español · 14/12/2026"],
  ["nl-NL", "Nederlands · 14-12-2026"],
  ["sv-SE", "Svenska · 2026-12-14"],
  ["ja-JP", "日本語 · 2026/12/14"],
] as const;

export const THEME_COOKIE = "red-theme";

// Cookie string for the theme; scoped to the parent domain in production.
export function themeCookie(theme: string, hostname: string) {
  const domain = hostname.endsWith(".redllamaaa.uk") ? ";domain=.redllamaaa.uk" : "";
  return `${THEME_COOKIE}=${theme};path=/;max-age=31536000;samesite=lax${domain}`;
}

export function isTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function isLocale(l: string) {
  return LOCALES.some(([code]) => code === l);
}

// Null locale = en-GB, null timeZone = UTC (pages render on the server, so no device default).
export function formatDate(
  date: Date | string | number,
  prefs: { locale?: string | null; timeZone?: string | null } = {},
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
) {
  return new Intl.DateTimeFormat(prefs.locale ?? "en-GB", {
    ...options,
    timeZone: prefs.timeZone ?? "UTC",
  }).format(new Date(date));
}

export function formatDateTime(
  date: Date | string | number,
  prefs: { locale?: string | null; timeZone?: string | null } = {},
) {
  return formatDate(date, prefs, { dateStyle: "medium", timeStyle: "short" });
}
