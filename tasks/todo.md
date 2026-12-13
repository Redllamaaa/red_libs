# Tasks: per-section permissions

## Phase 1: libs foundation
- [x] Task 1: permissions model (S). `src/permissions.ts` with SECTIONS, PRESETS, `can()`, payload validator; `tests/permissions.test.mjs`.
  - Acceptance: can() truth table (none/view/edit, admin, missing key, edit implies view); presets reference real sections; validator rejects unknown section/level.
  - Verify: `pnpm test` and `pnpm typecheck` in red_libs.
- [x] Task 2: schema + session (M). `users.permissions` jsonb in schema.ts; load it in `next.ts` re-read; add to session user and types; `requireAccess` / `requireAccessApi` guards.
  - Acceptance: session.user.permissions present; guards return 401/403 as the existing ones do, keep the cross-site check.
  - Verify: `pnpm typecheck`; unit-test any pure helper.
  - Depends: 1.

### Checkpoint: libs
- [ ] libs tests and typecheck pass; review the schema diff with the user before continuing.

## Phase 2: dashboard enforcement
- [ ] Task 3: tag libs, bump ref in red_dashboard, generate and commit migration with backfill (S). Do not apply it.
  - Verify: `pnpm install`, `npx tsc --noEmit`; migration SQL reviewed.
  - Depends: 2.
- [ ] Task 4: sidebar + shell hide sections the user cannot view (S-M).
  - Acceptance: user with launcher:edit only sees launcher and not management.
  - Verify: tsc, lint, `pnpm preview` check.
- [ ] Task 5: swap guards for section guards on launcher, bot, cdn, github, root pages and their API routes (L; split per section if >5 files). Pages: view for read, edit for mutation. `management/*` untouched.
  - Acceptance: every `requireRole*` in these areas replaced; write routes require edit.
  - Verify: grep shows no admin guard left outside management; tsc, lint, build.

### Checkpoint: dashboard enforcement
- [ ] build and `pnpm preview`: view-only gets 403 on a write route, editor 200, no-access 403 on page and API.

## Phase 3: admin UI + audit
- [ ] Task 6: admin-only route `management/users/permissions` that validates the payload, saves, and calls `logAudit("user.permissions.update", email, {before, after})` (S).
  - Verify: tsc; manual save writes an audit row visible on /management/audit.
- [ ] Task 7: permission editor UI on /management/users: per-section none/view/edit plus preset picker (M).
  - Verify: lint, tsc, preview: change a user, reload, value persists, change shows in audit.

## Phase 4: watchlist
- [ ] Task 8: bump libs in red_watchlist, move write routes from `isAuthorized` to `requireAccessApi("watchlist","edit")`, reads to view; dashboard `/watchlist` stats page to the `watchlist` section (M).
  - Verify: `pnpm test`, tsc, lint, build.

## Phase 5: rollout
- [ ] Task 9: final sweep (S): grep every guard in all apps, confirm management is admin-only, bump red_root ref.
  - Verify: lint, tsc, build in all three; red_root `pnpm test`.
- [ ] Task 10: release (needs your go-ahead for each step): apply migration by hand, then push; red_root auto-deploys on push so migrate first. Flag auth/schema change for review.

### Checkpoint: complete
- [ ] All spec success criteria met; existing users keep same effective access.
