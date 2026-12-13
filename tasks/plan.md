# Implementation Plan: Per-section permissions

Source spec: SPEC-permissions.md (approved). Tasks: tasks/todo.md.
Plan lives in red_libs because there is no top-level repo. Work spans red_libs, red_dashboard, red_watchlist (red_root only gets the libs bump).

## Overview
Add `users.permissions` (section -> view|edit), a framework-free `can()` plus page/route guards in @red/libs, move every dashboard and watchlist guard onto them, add an admin editor with presets, and log permission changes.

## Architecture decisions
- Permissions are read from the existing per-request user re-read in `next.ts`, so changes apply on the next request.
- `admin` bypasses everything; `management/*` stays `isAdminRole`.
- Audit log stays in red_dashboard (only place permissions change).
- Open questions from the spec are defaulted: sections as listed, presets "Watchlist viewer/editor", "Launcher editor", "Bot viewer", dashboard /watchlist stats under `watchlist`. Change in Task 1 if you disagree.

## Order (bottom-up, vertical slices)
Phase 1 libs foundation -> Checkpoint -> Phase 2 dashboard enforcement -> Phase 3 admin UI + audit -> Phase 4 watchlist -> Phase 5 rollout.

## Risks
| Risk | Impact | Mitigation |
|---|---|---|
| A route keeps an old admin guard, or is missed | High | Task 5 greps every `requireRole*` call and lists each in the task; Task 9 re-greps |
| Migration not applied before deploy (red_root auto-deploys on push) | High | Task 10 orders it: migrate, then push |
| Backfill leaves someone locked out | Med | Backfill from role; admin implicit |
| Session payload grows or stale permissions | Low | Permissions come from the per-request DB re-read |
