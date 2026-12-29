# Project State

Last updated: 2026-12-29

## Current Status

**Phase 0, Phase 1, Phase 2 (pushed to `origin/main` at `36ac4c3`), Phase 3 (local), and Phase 4 backend verification (local) complete and tested.** Paused after Phase 4 for review before Phase 5 (Deployment & Private Pilot).

| Area | Status | Evidence |
|------|--------|----------|
| Phase 0 (self-registration, restricted onboarding token, Admin/Faculty approval) + CodeRabbit fixes | `TESTED` | `backend/tests/phase0.onboarding.integration.test.ts` — 4/4 passed (pushed) |
| Phase 1 (`closed_at`, `scan_idempotency_keys`, partial unique index, safe `created` reconciliation, DB URL redaction) | `TESTED` | `backend/tests/phase1.integrity.integration.test.ts` — 5/5 passed (pushed) |
| Phase 2 (canonical roll lookup, V1 scan engine, idempotency, advisory locks, `enrichment`, honest auto-complete, 410 deprecations, per-user limiters) | `TESTED` | `backend/tests/phase2.attendance.integration.test.ts` — 6/6 passed (pushed) |
| Phase 3 (frame-absence re-arming, `Auto/Entry/Exit` toggle, `clientEventId`, passive student dashboard, optional enrichment card, offline queue & deprecated UI removed) + CodeRabbit fixes | `TESTED` | `FE_BUILD=0`, `FE_TEST=0` — 3/3 files, 15/15 passed (local) |
| Phase 4 (migration constraint advisory locks, `setupDb.ts` `beforeAll`, legacy integration tests aligned to V1, static secret/XSS scan) + CodeRabbit fixes | `TESTED` | Full backend suite: 14/15 files (191/192) + `googleAuth.integration.test.ts` 30/30 passed + `phase2` 6/6 passed after enrichment fix; zero hardcoded secrets or dangerous DOM sinks |
| Phase 4 live desktop/mobile E2E | `NOT VERIFIED` | Not yet run — paused for review |
| Backend build (`tsc`) | `TESTED` | Passed (`BE_BUILD=0`) |
| Frontend build (`tsc -b && vite build`) | `TESTED` | Passed (`FE_BUILD=0`) |
| Phase 5 (Render free Docker + external Postgres deployment) | `NOT VERIFIED` | Not started |

## Next Steps

1. Review Phase 3 and Phase 4 changes (optional CodeRabbit review).
2. Run live desktop/mobile E2E smoke check (optional).
3. Push Phase 3–4 commits to `origin/main` when approved.
4. Proceed to **Phase 5 (Deployment & Private Pilot)** — free Render Docker + external Postgres deployment.

## Open Minor Items

- `FacultyStudentDetailPage.tsx` shows `'-'` for Duration and Today's work (`sessionsStatsApi.live()` does not return `categoryName`/`duration`).
- 5 remaining `global.css` rules (lines ~358, 906, 1152, 1517, 1599) still use `text-transform: uppercase` or `box-shadow`.
