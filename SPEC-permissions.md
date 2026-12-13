# Spec: Per-section permissions — V1

Status: draft, awaiting review

## Objective

Let the owner (an `admin`) give each invited user a **none / view / edit** level per section of the dashboard and for the watchlist. Presets such as "Launcher editor" or "Bot viewer" are shortcuts that fill in those levels. They are not a separate role system.

- Users: the owner, granting access to invited friends and family (about 5-10 people), and the odd co-admin.
- Why now: today access is blanket. Dashboard pages and API routes are `admin`-only, and the watchlist only distinguishes `editor` (write) from `viewer` (read).
- Success criteria are at the bottom.

## Assumptions (correct me now)

1. `role = admin` stays the owner role. It has edit access to every section, implicitly, and it is the only role that can manage users, invites, passwords and permissions.
2. The existing `editor` / `viewer` roles remain in the enum for now. They are not removed in V1. Their only job is the migration backfill below, and after it nothing reads them for access decisions except the `admin` check.
3. Permission changes are made only in the dashboard (`/management/users`). The audit log therefore stays in `red_dashboard` (`audit_log` table, `logAudit`) and is not moved into libs.
4. Sessions already re-read the user on every request (`red_libs/src/next.ts`, jwt callback), so a permission change applies on the user's next request. No forced logout is needed.
5. Adding a section means adding one entry to a registry in code. No migration.

## Design

### Data

New column `users.permissions jsonb not null default '{}'`: a map of `sectionId -> "view" | "edit"`. A missing key means none. `edit` implies `view`.

A new file `red_libs/src/permissions.ts` (framework-free, unit-testable) holds:

```ts
export const SECTIONS = {
  launcher:  { label: "Launcher / distribution" },
  bot:       { label: "Bot" },
  cdn:       { label: "CDN" },
  github:    { label: "GitHub" },
  root:      { label: "Root site content" },
  watchlist: { label: "Watchlist" },
} as const;
export type SectionId = keyof typeof SECTIONS;
export type Level = "view" | "edit";
export type Permissions = Partial<Record<SectionId, Level>>;

export const PRESETS: Record<string, Permissions> = { /* e.g. "Launcher editor": { launcher: "edit" } */ };

export function can(user: { role: UserRole; permissions: Permissions }, section: SectionId, level: Level): boolean;
```

`management` (users, invites, passwords, emails, database, audit) is deliberately not a section. It is checked with `isAdminRole` as it is today.

### Enforcement (server-side, every entry point)

- `requireAccess(section, level)` for pages, next to `require-role.ts`. It redirects to `/login` when signed out and calls `forbidden()` otherwise.
- `requireAccessApi(section, level)` for route handlers, next to `require-role-api.ts`. It keeps the existing cross-site check and the 401/403 JSON responses.
- Each page and route currently using `requireRole(isAdminRole)` / `requireRoleApi(isAdminRole)` moves to the matching section guard, except the `management/*` ones, which stay admin-only. This covers every `app/api` route in the dashboard. The audit-page gotcha says page guards do not protect API routes.
- Watchlist write routes move from `isAuthorized` to `requireAccessApi("watchlist", "edit")`. Reads that need a signed-in user use `"view"`.
- The UI hides what a user cannot reach (sidebar entries, edit buttons), but hiding is cosmetic and the guards are the enforcement.

### Admin UI

On `/management/users`, a per-user editor shows one none / view / edit control per section, plus a preset picker that fills the controls. The change is saved by an admin-only API route.

### Audit log

Every permission change calls `logAudit(session, "user.permissions.update", targetEmail, { before, after })`. Page views and ordinary edits are not logged.

### Migration and rollout

- Migration `ALTER TABLE users ADD COLUMN permissions jsonb NOT NULL DEFAULT '{}'`, generated with drizzle-kit and committed in each app. It is applied by hand before deploy.
- Backfill: `editor` -> `{"watchlist":"edit"}`, `viewer` -> `{"watchlist":"view"}`, `admin` -> `{}` (implicit all). No one loses access they have today.
- Ship order: (1) libs change, bump the version and tag. (2) Bump the `#vX.Y.Z` ref in `red_root`, `red_dashboard` and `red_watchlist` (the `libs-release` workflow). (3) Apply the migration. (4) Deploy dashboard and watchlist.
- Note: `red_root` auto-deploys on push to main, so do not push it before the migration is applied.

## Tech stack

Next.js 16 App Router, React 19, Auth.js v5 beta, Drizzle + Neon, pnpm. Dashboard and root run on Cloudflare Workers (no Node-only APIs). Watchlist runs on Vercel. No new dependencies.

## Commands

```
red_libs:       pnpm typecheck ; pnpm test
red_dashboard:  pnpm lint ; npx tsc --noEmit ; pnpm build ; pnpm preview
red_watchlist:  pnpm lint ; npx tsc --noEmit ; pnpm build ; pnpm test
red_root:       pnpm lint ; npx tsc --noEmit ; pnpm build ; pnpm test
Migration:      npx drizzle-kit generate   (never push/migrate unless asked)
```

## Project structure

```
red_libs/src/permissions.ts          registry, presets, can()
red_libs/src/require-access.ts       page guard
red_libs/src/require-access-api.ts   route guard
red_libs/src/schema.ts               users.permissions column
red_libs/src/next.ts                 jwt/session carries permissions
red_libs/tests/permissions.test.mjs  unit tests for can(), presets, backfill mapping
red_dashboard/app/management/users   permission editor UI
red_dashboard/app/api/management/users/permissions/route.ts
```

## Code style

Follow the existing guards: small, framework-free helpers in libs, thin wrappers for Next. Follow Conventional Commits (`feat: add per-section permissions`).

## Testing strategy

- Unit (node test runner in red_libs): `can()` truth table (none/view/edit x admin/non-admin x missing key), presets only reference real sections and valid levels, `edit` implies `view`.
- Per app: typecheck, lint and build. For dashboard routes, a manual `pnpm preview` check that a view-only user gets 403 on a write route and an editor gets 200, and that a user with no access gets 403 on the page and its API route.
- No E2E framework is added.

## Boundaries

- Always: check access server-side on every page and every `app/api` route. Validate the permissions payload (known section ids and levels only). Log every permission change.
- Ask first: the `users` schema change (it affects all three apps), the libs version bump, and applying the migration to any real database.
- Never: touch `.env*`, production DBs or bindings. Delegate `management/*`. Read `role` for access decisions outside the `admin` check. Add dependencies.

## Success criteria

1. The owner can set none/view/edit per section for any user in `/management/users`, and can apply a preset.
2. A user with `launcher: edit, bot: view` can edit launcher pages and use their write routes, can open bot pages read-only, and gets 403 on bot write routes and on every other section, for both pages and API.
3. No user other than an `admin` can reach any `/management/*` page or API route.
4. A permission change takes effect on that user's next request.
5. Each permission change appears in the audit log with actor, target and before/after.
6. Adding a new section needs only a registry entry and guard calls, with no migration.
7. After the backfill, every existing user has the same effective access as before.
8. `pnpm test` (libs) passes, and lint, typecheck and build pass in all three apps.

## Out of scope (deferred)

- Custom role builder: presets cover it.
- Per-item permissions (for example per watchlist entry): not needed for a small circle.
- Logging page views or ordinary edits: only permission changes are logged.
- Delegating user, invite or password management: it stays owner-only.
- Removing the `editor` / `viewer` enum values: a cleanup for after rollout.
- Moving `audit_log` into libs so other apps can write to it: only needed if watchlist or root gain permission-changing UI.
- Section access for `red_root` content beyond the dashboard's `root` editor.

## Open questions

1. Is the section list right? I took it from the dashboard's folders: launcher, bot, cdn, github, root, watchlist. Should any be merged or split (for example CDN uploads vs browsing)?
2. Which presets do you want at launch? I'd suggest "Watchlist viewer", "Watchlist editor", "Launcher editor", "Bot viewer".
3. The dashboard has its own `/watchlist` section (stats). Should it fall under the `watchlist` permission, or be separate?
