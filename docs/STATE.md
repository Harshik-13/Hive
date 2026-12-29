# Project State

Last updated: 2026-12-29

## Current Status

**Phase 0 & Phase 1 complete and tested.** Stopped awaiting Phase 1 acceptance before proceeding to Phase 2 (Attendance Engine).

| Area | Status | Evidence |
|------|--------|----------|
| Phase 0 (self-registration, restricted onboarding token, Admin/Faculty approval) + CodeRabbit fixes | `TESTED` | `backend/tests/phase0.onboarding.integration.test.ts` — 4/4 passed on PostgreSQL `workspace_test` |
| Phase 1 (`closed_at`, `scan_idempotency_keys`, partial unique index, safe `created` reconciliation, DB URL redaction) | `TESTED` | `backend/tests/phase1.integrity.integration.test.ts` — 5/5 passed on PostgreSQL `workspace_test` |
| Backend build (`tsc`) | `TESTED` | Passed (`BE_BUILD=0`) |
| Frontend build (`tsc -b && vite build`) | `TESTED` | Passed (`FE_BUILD=0`) |
| Frontend unit tests (`vitest run`) | `TESTED` | 3/3 files, 15/15 passed |
| Phase 2–5 (attendance engine, frontend V1 alignment, E2E, Render deploy) | `NOT VERIFIED` | Not started — awaiting Phase 1 acceptance |

## Next Steps

1. Accept Phase 1 and begin **Phase 2 (Attendance Engine)** per `docs/V1_REDESIGN_PLAN.md`.
2. Proceed through Phase 3 (Frontend Alignment), Phase 4 (Security & E2E), and Phase 5 (free Render Docker + external Postgres deployment).
3. Apply new project name once chosen (user-facing strings, manifest, titles, legal pages, docs).

## Open Minor Items

- `FacultyStudentDetailPage.tsx` shows `'-'` for Duration and Today's work (`sessionsStatsApi.live()` does not return `categoryName`/`duration`).
- `backend/src/services/session.ts` `dateTo` uses `' 23:59:59'` instead of an exclusive next-day boundary (scheduled in Phase 2).
- 5 remaining `global.css` rules (lines ~358, 906, 1152, 1517, 1599) still use `text-transform: uppercase` or `box-shadow`.
