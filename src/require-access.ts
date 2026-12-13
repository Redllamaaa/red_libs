// require-access.ts: page guard for a section (redirects to /login, 403 without access)
import type { Session } from "next-auth";
import { forbidden, redirect } from "next/navigation";
import { auth } from "./next";
import { can, type Level, type SectionId } from "./permissions";

export async function requireAccess(
  section: SectionId,
  level: Level,
): Promise<Session> {
  const session = await auth();

  if (!session?.user) redirect("/login");
  if (!can(session.user, section, level)) forbidden();

  return session;
}
