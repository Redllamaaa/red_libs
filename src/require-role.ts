// require-role.ts: page guards (redirect to /login, 403 on failed check)
import type { Session } from "next-auth";
import { forbidden, redirect } from "next/navigation";
import { auth } from "./next";
import type { PublicUser, UserRole } from "./types";

export async function requireUser(
  check: (user: PublicUser) => boolean,
): Promise<Session> {
  const session = await auth();

  if (!session?.user) redirect("/login");
  if (!check(session.user)) forbidden();

  return session;
}

export const requireRole = (check: (role: UserRole) => boolean) =>
  requireUser((user) => check(user.role));
