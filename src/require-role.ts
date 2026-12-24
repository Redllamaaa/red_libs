// require-role.ts: page guards (login form in place via unauthorized.tsx, 403 on failed check)
import type { Session } from "next-auth";
import { forbidden, unauthorized } from "next/navigation";
import { auth } from "./next";
import type { PublicUser, UserRole } from "./types";

export async function requireUser(
  check: (user: PublicUser) => boolean,
): Promise<Session> {
  const session = await auth();

  // Shows the app's unauthorized.tsx at the same address, so signing in lands on the page they asked for.
  if (!session?.user) unauthorized();
  if (!check(session.user)) forbidden();

  return session;
}

export const requireRole = (check: (role: UserRole) => boolean) =>
  requireUser((user) => check(user.role));
