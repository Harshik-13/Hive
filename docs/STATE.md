# Project State

Last updated: 2026-12-29

## Current Status

**Phases 0–4 complete, tested, CodeRabbit-reviewed, and pushed to `origin/main` at `603349c`.** Holding before Phase 5 (Deployment & Private Pilot).

| Area | Status | Evidence |
|------|--------|----------|
| Phase 0 (self-registration, restricted onboarding token, Admin/Faculty approval) + CodeRabbit fixes | `TESTED` | `backend/tests/phase0.onboarding.integration.test.ts` — 4/4 passed (pushed) |
| Phase 1 (`closed_at`, `scan_idempotency_keys`, partial unique index, safe `created` reconciliation, DB URL redaction) | `TESTED` | `backend/tests/phase1.integrity.integration.test.ts` — 5/5 passed (pushed) |
| Phase 2 (canonical roll lookup, V1 scan engine, idempotency, advisory locks, `enrichment`, honest auto-complete, 410 deprecations, per-user limiters) | `TESTED` | `backend/tests/phase2.attendance.integration.test.ts` — 6/6 passed (pushed) |
| Phase 3 (frame-absence re-arming, `Auto/Entry/Exit` toggle, `clientEventId`, passive student dashboard, optional enrichment card, offline queue & deprecated UI removed) + CodeRabbit fixes | `TESTED` | `FE_BUILD=0`, `FE_TEST=0` — 3/3 files, 15/15 passed (pushed) |
| Phase 4 (migration constraint advisory locks, `setupDb.ts` `beforeAll`, legacy integration tests aligned to V1, static secret/XSS scan) + CodeRabbit fixes | `TESTED` | Full backend suite: 14/15 files (191/192) + `googleAuth.integration.test.ts` 30/30 passed + `phase2` 6/6 passed; zero hardcoded secrets or dangerous DOM sinks (pushed) |
| Phase 4 live desktop/mobile E2E | `NOT VERIFIED` | Not yet run — holding after push |
| PWA blockers (`sw.js` TS syntax fix, network-first nav, cross-origin skip, PNG/maskable/iOS icons) | `TESTED` | `node --check frontend/public/sw.js` (`0`), `ICONS_OK`, `FE_BUILD=0`; live install/push `NOT VERIFIED` until HTTPS deploy |
| Stitch Studio Logbook redesign (`global.css`, `Layout`, `Login`, `Onboarding`, `PendingApproval`, `Registrations`, `StudentDashboard`, `StudentStats`, `AttendanceHistory`, `FacultyDashboard`, `AdminDashboard`, `FacultyReports`) | `TESTED` | `FE_BUILD=0`, `FE_TEST=0` — 3/3 files, 15/15 passed; zero legacy purple/gold hexes remaining |
| Strict full-stack audit fixes (`withTransaction` in `profile.ts`/`student.ts`, V0 cleanup, PWA `viewport-fit=cover` + scrollable mobile nav) | `TESTED` | `BE_BUILD=0`, `BE_TEST=0` (15/15, 192/192), `FE_BUILD=0`, `FE_TEST=0` (3/3, 15/15); only `pg-adapter.ts` issues `BEGIN`/`COMMIT`/`ROLLBACK` |
| Local DB `workspace` cleanup (Option 2: fresh V1 slate) | `RUNTIME_VERIFIED` | Cleared all legacy/test rows (`students=0`, `sessions=0`, `notifications=0`, `activity_logs=0`, `activation_otps=0`, `password_reset_tokens=0`); preserved `roles=3`, `categories=5`, and real Admin/Faculty accounts (`jagirapuharshik13@gmail.com`, `jagirapuvinnu@gmail.com`) |
| Frontend build (`tsc -b && vite build`) | `TESTED` | Passed (`FE_BUILD=0`) |
| Phase 5 (`Dockerfile`, `.dockerignore`, `render.yaml`, SPA static serving in `backend/src/app.ts`) | `IMPLEMENTED` | `BE_BUILD=0`, `HEALTH_TEST=0` (3/3), `RENDER_YAML_OK`; `docker build` `NOT VERIFIED` (`DOCKER_ABSENT`); live Render deploy & HTTPS PWA install pending |

## Next Steps

1. Run live desktop/mobile E2E smoke check (optional).
2. Proceed to **Phase 5 (Deployment & Private Pilot)** — free Render Docker + external Postgres deployment.

## Open Minor Items

- `FacultyStudentDetailPage.tsx` shows `'-'` for Duration and Today's work (`sessionsStatsApi.live()` does not return `categoryName`/`duration`).
- 5 remaining `global.css` rules (lines ~358, 906, 1152, 1517, 1599) still use `text-transform: uppercase` or `box-shadow`.
