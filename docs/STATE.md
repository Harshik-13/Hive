# Project State

Last updated: 2026-12-29

## Current Status

**Phase 0, Phase 1, Phase 2 (backend Attendance Engine), and Phase 3 (Frontend Workflow Alignment) complete and tested.** Ready for Phase 4 (Security & E2E Verification) and Phase 5 (Deployment & Private Pilot).

| Area | Status | Evidence |
|------|--------|----------|
| Phase 0 (self-registration, restricted onboarding token, Admin/Faculty approval) + CodeRabbit fixes | `TESTED` | `backend/tests/phase0.onboarding.integration.test.ts` — 4/4 passed |
| Phase 1 (`closed_at`, `scan_idempotency_keys`, partial unique index, safe `created` reconciliation, DB URL redaction) | `TESTED` | `backend/tests/phase1.integrity.integration.test.ts` — 5/5 passed |
| Phase 2 (canonical roll lookup, V1 scan engine, idempotency, advisory locks, `enrichment`, honest auto-complete, 410 deprecations, per-user limiters) | `TESTED` | `backend/tests/phase2.attendance.integration.test.ts` — 6/6 passed |
| Phase 3 (frame-absence re-arming, `Auto/Entry/Exit` toggle, `clientEventId`, passive student dashboard, optional enrichment card, offline queue & deprecated UI removed) | `TESTED` | `FE_BUILD=0` (`tsc -b && vite build`), `FE_TEST=0` (3/3 files, 15/15 passed) |
| Backend build (`tsc`) | `TESTED` | Passed (`BE_BUILD=0`) |
| Frontend build (`tsc -b && vite build`) | `TESTED` | Passed (`FE_BUILD=0`) |
| Frontend unit tests (`vitest run`) | `TESTED` | 3/3 files, 15/15 passed |
| Phase 4–5 (Security & E2E, Render deploy) | `NOT VERIFIED` | Not started |

## Next Steps

1. Begin **Phase 4 (Security & E2E Verification)** per `docs/V1_REDESIGN_PLAN.md`:
   - Guard `students_academic_year_check` in `backend/src/db/migrate.ts` with `pg_constraint` check for parallel test runs.
   - Run full backend integration suite and live desktop/mobile verification.
2. Proceed to **Phase 5 (Deployment & Private Pilot)** — free Render Docker + external Postgres deployment.

## Open Minor Items

- `FacultyStudentDetailPage.tsx` shows `'-'` for Duration and Today's work (`sessionsStatsApi.live()` does not return `categoryName`/`duration`).
- 5 remaining `global.css` rules (lines ~358, 906, 1152, 1517, 1599) still use `text-transform: uppercase` or `box-shadow`.
