// require-access-api.ts: route-handler guard for a section (401/403 JSON)
import { NextResponse } from "next/server";
import { requireRoleApi } from "./require-role-api";
import { can, type Level, type SectionId } from "./permissions";

export async function requireAccessApi(section: SectionId, level: Level) {
  // Cross-site and signed-in checks live in requireRoleApi; add the section check.
  const result = await requireRoleApi(() => true);
  if (result.response) return result;

  if (!can(result.session.user, section, level)) {
    return {
      session: null,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    } as const;
  }

  return result;
}
