import "next-auth";
import "next-auth/jwt";
import type { Permissions } from "./permissions";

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
};

declare module "next-auth" {
  interface Session {
    user: PublicUser;
  }

  interface User {
    role: UserRole;
    permissions: Permissions;
    sessionVersion: number;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role?: UserRole;
    permissions?: Permissions;
    sessionVersion?: number;
    displayName?: string | null;
    landingApp?: LandingApp | null;
  }
}
