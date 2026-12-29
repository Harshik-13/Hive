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

1. Accept Phase 0 and begin **Phase 1 (Database Integrity & Transaction Foundation)** per `docs/V1_REDESIGN_PLAN.md`.
2. Proceed through Phase 2 (Attendance Engine), Phase 3 (Frontend Alignment), Phase 4 (Security & E2E), and Phase 5 (free Render Docker + external Postgres deployment).
3. Apply new project name once chosen (user-facing strings, manifest, titles, legal pages, docs).

## Open Minor Items

- `FacultyStudentDetailPage.tsx` shows `'-'` for Duration and Today's work (`sessionsStatsApi.live()` does not return `categoryName`/`duration`).
- `backend/src/services/session.ts` `dateTo` uses `' 23:59:59'` instead of an exclusive next-day boundary (scheduled in Phase 2).
- `backend/src/index.ts` logs raw `DATABASE_URL` password on startup (scheduled for redaction in Phase 1).
- 5 remaining `global.css` rules (lines ~358, 906, 1152, 1517, 1599) still use `text-transform: uppercase` or `box-shadow`.
