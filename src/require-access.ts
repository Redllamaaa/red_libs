// require-access.ts: page guard for a page id or the watchlist key (redirects to /login, 403 without access)
import { requireUser } from "./require-role";
import { can, type Level, type PermissionKey } from "./permissions";

export const requireAccess = (key: PermissionKey, level: Level) =>
  requireUser((user) => can(user, key, level));
