// require-access.ts: page guard for a page id or the watchlist key (redirects to /login, 403 without access)
import type { Session } from "next-auth";
import { forbidden, redirect } from "next/navigation";
import { auth } from "./next";
import { can, type Level, type PermissionKey } from "./permissions";

export async function requireAccess(
  key: PermissionKey,
  level: Level,
): Promise<Session> {
  const session = await auth();

  if (!session?.user) redirect("/login");
  if (!can(session.user, key, level)) forbidden();

  return session;
}
