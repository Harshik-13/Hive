# Project State

Last updated: 2026-12-29

## Current Status

**Phase 0, Phase 1, and Phase 2 (backend Attendance Engine) complete and tested.** Stopped right after Phase 2 for review before starting Phase 3 (Frontend Workflow Alignment).

| Area | Status | Evidence |
|------|--------|----------|
| Phase 0 (self-registration, restricted onboarding token, Admin/Faculty approval) + CodeRabbit fixes | `TESTED` | `backend/tests/phase0.onboarding.integration.test.ts` — 4/4 passed |
| Phase 1 (`closed_at`, `scan_idempotency_keys`, partial unique index, safe `created` reconciliation, DB URL redaction) | `TESTED` | `backend/tests/phase1.integrity.integration.test.ts` — 5/5 passed |
| Phase 2 (canonical roll lookup, V1 scan engine, idempotency, advisory locks, `enrichment`, honest auto-complete, 410 deprecations, per-user limiters) | `TESTED` | `backend/tests/phase2.attendance.integration.test.ts` — 6/6 passed |
| Backend build (`tsc`) | `TESTED` | Passed (`BE_BUILD=0`) |
| Frontend build (`tsc -b && vite build`) | `TESTED` | Passed (`FE_BUILD=0`, prior to Phase 3 UI updates) |
| Frontend unit tests (`vitest run`) | `TESTED` | 3/3 files, 15/15 passed |
| Phase 3–5 (Frontend V1 alignment, Security & E2E, Render deploy) | `NOT VERIFIED` | Not started — paused after Phase 2 for review |

## Next Steps

1. Review Phase 2 changes (optional CodeRabbit review).
2. Begin **Phase 3 (Frontend Workflow Alignment)** per `docs/V1_REDESIGN_PLAN.md` (camera frame-absence re-arming, `clientEventId`, `Auto/Entry/Exit` toggle, passive student dashboard, optional enrichment card, remove offline queue & deprecated UI).
3. Proceed through Phase 4 (Security & E2E) and Phase 5 (free Render Docker + external Postgres deployment).

## Open Minor Items

- `FacultyStudentDetailPage.tsx` shows `'-'` for Duration and Today's work (`sessionsStatsApi.live()` does not return `categoryName`/`duration`).
- 5 remaining `global.css` rules (lines ~358, 906, 1152, 1517, 1599) still use `text-transform: uppercase` or `box-shadow`.
