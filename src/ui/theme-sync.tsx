"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import { THEME_COOKIE, THEMES, themeCookie } from "../prefs";

// next-themes keeps the choice in per-origin localStorage; this mirrors it to a
// cookie on the parent domain so the choice follows the user across sites.
// Render once inside <ThemeProvider>.
export function ThemeSync() {
  const { theme, setTheme } = useTheme();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      const saved = document.cookie.match(new RegExp(`(?:^|; )${THEME_COOKIE}=(\\w+)`))?.[1];
      if (saved && saved !== theme && (THEMES as readonly string[]).includes(saved)) {
        setTheme(saved);
        return;
      }
    }
    if (!theme) return;
    document.cookie = themeCookie(theme, location.hostname);
  }, [theme, setTheme]);

  return null;
}
