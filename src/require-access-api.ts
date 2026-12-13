// require-access-api.ts: route-handler guard for a page id or the watchlist key (401/403 JSON)
import { NextResponse } from "next/server";
import { requireRoleApi } from "./require-role-api";
import { can, type Level, type PermissionKey } from "./permissions";

export async function requireAccessApi(key: PermissionKey, level: Level) {
  // Cross-site and signed-in checks live in requireRoleApi; add the section check.
  const result = await requireRoleApi(() => true);
  if (result.response) return result;

  if (!can(result.session.user, key, level)) {
    return {
      session: null,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    } as const;
  }

  return result;
}
