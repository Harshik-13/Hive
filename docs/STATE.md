# Project State

Last updated: 2026-12-29

## Current Status

**Phase 0 (Student Identity, Self-Registration, Restricted Onboarding Token & Approval) implemented and tested.** Stopped awaiting Phase 0 acceptance before proceeding to Phase 1.

| Area | Status | Evidence |
|------|--------|----------|
| Phase 0 backend (`withTransaction`, `logAuditTx`, schema, OAuth, `/api/registrations`) + CodeRabbit fixes | `TESTED` | `backend/tests/phase0.onboarding.integration.test.ts` — 4/4 passed on PostgreSQL `workspace_test`; all 10 CodeRabbit findings fixed |
| Backend build (`tsc`) | `TESTED` | Passed (`BE_BUILD=0`) |
| Frontend build (`tsc -b && vite build`) | `TESTED` | Passed (`FE_BUILD=0`, 2.51s) |
| Frontend unit tests (`vitest run`) | `TESTED` | 3/3 files, 15/15 passed |
| Local PostgreSQL DB conflicts check | `RUNTIME_VERIFIED` | 0 duplicate rolls, 0 duplicate emails, 0 duplicate user emails, 1 demo mismatch (`DEMO001`/`student@workspace.com`) |
| Phase 1–5 (attendance engine, `scan_idempotency_keys`, enrichment, Render deploy) | `NOT VERIFIED` | Not started — awaiting Phase 0 acceptance |

## Next Steps

1. Start servers and manually verify signed-in Student, Faculty, and Admin dashboards on desktop and mobile.
2. Add multi-stage `Dockerfile` and `render.yaml` (free Render web service + external free Postgres, mirroring Beru).
3. Apply new project name once chosen (user-facing strings, manifest, titles, legal pages, docs).
4. Re-run backend integration tests and final review before live demo.

## Open Minor Items

- `FacultyStudentDetailPage.tsx` shows `'-'` for Duration and Today's work (`sessionsStatsApi.live()` does not return `categoryName`/`duration`).
- `backend/src/services/session.ts` `dateTo` uses `' 23:59:59'` instead of end-of-day inclusive millisecond / next-day exclusive bound.
- `Login.tsx` displays a generic error message instead of surfacing `DOMAIN_NOT_ALLOWED` / backend error text.
- 5 remaining `global.css` rules (lines ~358, 906, 1152, 1517, 1599) still use `text-transform: uppercase` or `box-shadow`.
