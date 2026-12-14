import "next-auth";
import "next-auth/jwt";
import type { Permissions } from "./permissions";
import type { Theme, WatchlistSort, WatchlistStatusFilter } from "./prefs";

export type UserRole = "admin" | "editor" | "viewer";

export type LandingApp = "home" | "watchlist" | "dashboard";

export type PublicUser = {
  id: string;
  email: string;
  role: UserRole;
  permissions: Permissions;
  avatarUrl: string;
  displayName: string | null;
  landingApp: LandingApp | null;
  theme: Theme | null;
  locale: string | null;
  timeZone: string | null;
  watchlistSort: WatchlistSort | null;
  watchlistStatus: WatchlistStatusFilter | null;
};

declare module "next-auth" {
  interface Session {
    user: PublicUser;
    // user_sessions.id of this device.
    sessionId?: string;
  }

  interface User {
    role: UserRole;
    permissions: Permissions;
    sessionVersion: number;
    sid: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role?: UserRole;
    permissions?: Permissions;
    sessionVersion?: number;
    sid?: string;
    displayName?: string | null;
    landingApp?: LandingApp | null;
    theme?: Theme | null;
    locale?: string | null;
    timeZone?: string | null;
    watchlistSort?: WatchlistSort | null;
    watchlistStatus?: WatchlistStatusFilter | null;
  }
}
