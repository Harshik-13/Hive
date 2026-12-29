# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased] — 2026-12-29

### Phase 5 — Deployment & Private Pilot Configuration
- **Multi-stage `Dockerfile` & `.dockerignore`**: mirrors Beru's single-origin free Render Docker deployment (`node:22-alpine`), builds `frontend/` PWA + `backend/` API, installs production-only backend deps, runs as non-root `node` user, and exposes a `HEALTHCHECK` against `/api/health`.
- **`render.yaml`**: free-tier Render Docker Blueprint (`plan: free`, `region: singapore`, `healthCheckPath: /api/health`, `autoDeploy: true`, auto-generated `JWT_SECRET`, required secrets marked `sync: false`, fixed single-backslash `STUDENT_ROLL_REGEX`).
- **Single-origin SPA serving** (`backend/src/app.ts`): returns JSON `404` for unknown `/api/*` routes and serves built `frontend/dist` + `index.html` (with `Cache-Control: no-cache`) for client-side PWA routes.
- **Verification**: `BE_BUILD=0`, `HEALTH_TEST=0` (3/3 passed), `RENDER_YAML_OK`. Local `docker build` was not run (`DOCKER_ABSENT`); live Render deploy & HTTPS PWA install remain pending user setup.

### Full V1 CodeRabbit Fixes (4 minor)
- **Horizontal safe-area insets** (`frontend/src/styles/global.css`): added `env(safe-area-inset-left)` / `env(safe-area-inset-right)` to `.hive-header`, `.hive-scroll`, and `.hive-bottom-nav` to match `viewport-fit=cover` on landscape notched devices.
- **HTML-only SW navigation caching** (`frontend/public/sw.js`): guarded `/index.html` cache updates with `content-type` containing `text/html` so direct navigation to binary assets (e.g. PNG icons) never replaces the offline app shell.
- **Scanner manual input & ARIA semantics** (`frontend/src/hooks/useScanner.ts`, `frontend/src/pages/Scanner.tsx`): returned `ScanResult | null` from `handleScan` and cleared `manualRoll` only after a successful scan; replaced `role="tablist"` / `role="tab"` / `aria-selected` on the mode selector with `role="group"` and `aria-pressed`.
- **Verification**: `SW=0`, `FE_BUILD=0`, `FE_TEST=0` (3/3 files, 15/15 passed).

### Strict Full-Stack Audit & Fixes (Backend, Frontend, PWA)
- **Eliminated remaining unsafe pool-level transactions** (`backend/src/services/profile.ts`, `backend/src/services/student.ts`):
  - Migrated `updateProfile`, `createStudent`, `suspendStudent`, and `departStudent` from `db.query('BEGIN'/'COMMIT'/'ROLLBACK')` to `withTransaction(PoolClient)` with row locking (`FOR UPDATE`) and atomic `logAuditTx`.
  - Fixed normalized uniqueness checks in `createStudent` (`UPPER(TRIM(roll))`, `LOWER(TRIM(email))`).
- **Removed remaining V0 backend leftovers** (`profile.ts`, `routes/profile.ts`, `student.ts`, `category.ts`, `dashboard.ts`, `notification.ts`, `push.ts`):
  - Removed `hostel` read/write from profile service & route (eliminating dynamic SQL interpolation too).
  - Removed `'created'` and `'awaiting_summary'` from active-session checks in `student.ts`, `category.ts`, and `dashboard.ts`.
  - Removed dead `summary_required` branches in `notification.ts` and `push.ts`; fixed push URLs (`/` instead of non-existent `/dashboard`) and icons (`/icon-192.png`).
- **Frontend & PWA responsiveness fixes** (`frontend/index.html`, `frontend/src/styles/global.css`, `frontend/src/pages/PrivacyPolicy.tsx`, `frontend/src/services/apiService.ts`):
  - Added `viewport-fit=cover` so `env(safe-area-inset-bottom)` applies on notched mobile PWAs.
  - Made mobile `.hive-bottom-nav` horizontally scrollable (`min-width: 58px`, `white-space: nowrap`, hidden scrollbar) so 6–7 tab bars do not crush labels on narrow screens.
  - Removed `hostel` from `PrivacyPolicy.tsx` and `apiService.ts`.
- **Verification**: `BE_BUILD=0`, `BE_TEST=0` (15/15 files, 192/192 passed), `FE_BUILD=0`, `FE_TEST=0` (3/3 files, 15/15 passed). Only `pg-adapter.ts` calls `BEGIN`/`COMMIT`/`ROLLBACK`.

### Complete Studio Logbook Redesign Pass (Stitch Parity)
- **Exact Stitch tokens & shell** (`frontend/src/styles/global.css`, `frontend/src/components/common/Layout.tsx`):
  - Matched Stitch `tailwind.config.js` tokens: `#f7f7f5` warm canvas, `#f2f2ef` sidebar rail (`248px` on desktop), `#f0f0ec` raised active nav state, `#171717` ink, `#1d4ed8` Decision Blue, `rgba(23,23,23,0.08)` hairlines, `Inter` + `JetBrains Mono`, flat buttons (`6px` radius).
  - Replaced filled blue polygon logo with Stitch's minimalist double-hexagon line-art SVG.
- **Auth & onboarding** (`Login.tsx`, `OnboardingPage.tsx`, `PendingApprovalPage.tsx`): flat full-height hairline sheet with double-hexagon mark, mono step/status labels (`Step 1 of 1`, `Onboarding`), and clean actions.
- **Student screens** (`StudentDashboard.tsx`, `StudentStats.tsx`, `AttendanceHistory.tsx`): removed hardcoded purple/gold strokes and gradients; flat session ring (`#107937`), monochrome streak hex ring, and V1 status chips (`Active`, `Completed`, `Archived`, `Exit not recorded`).
- **Faculty & Admin screens** (`FacultyDashboard.tsx`, `AdminDashboard.tsx`, `FacultyReportsPage.tsx`): flat hairline KPI cards with mono `tabular-nums`, crisp `Live Floor` / `Overview` headers with `Open scanner` / `Approvals` / `All sessions` actions, and replaced the last hardcoded `#1C1832` toast color.
- **Verification**: `FE_BUILD=0` (`tsc -b && vite build`), `FE_TEST=0` (3/3 files, 15/15 passed). Zero legacy purple/gold hex codes left in `frontend/src`.

### Stitch Studio Logbook Adoption (`/design-to-code`)
- **Theme tokens** (`frontend/src/styles/global.css`, `frontend/src/utils/sessionStatus.ts`): aligned root CSS variables with Stitch `DESIGN.md` (*Studio Logbook* — Decision Blue `#2563EB`, Workbench Gray `#F9FAFB`/`#F3F4F6`, Logbook Ink `#111827`, Hairline Gray `#E5E7EB`, Live Green `#059669`, Pending Amber `#D97706`, Error Red `#DC2626`, flat `--shadow-card: none`, modest 6/8/12px radii). Matches PWA `#2563EB` theme color.
- **Pending Approval screen** (`frontend/src/pages/PendingApprovalPage.tsx`): adopted flat Studio Logbook sheet with Hive mark, One-Tint status chip (`Pending approval` / `Approved` / `Rejected`), full submitted profile card (including college email), and `Check status` / `Sign out` actions.
- **Approvals Queue screen** (`frontend/src/pages/RegistrationsPage.tsx`): added page header with status count, One-Tint status chips, `Active` tab naming, structured rejection-reason card with accessible label, and clean approve/reject/suspend/reinstate actions.
- **Verification**: `FE_BUILD=0` (`tsc -b && vite build`), `FE_TEST=0` (3/3 files, 15/15 passed).

### PWA Blockers Fixed (Pre-Phase 5)
- **Service worker SyntaxError & cache strategy** (`frontend/public/sw.js`):
  - Removed TypeScript type annotations (`NotificationOptions`, parameter type annotation) that caused `sw.js` to fail registration in browsers.
  - Bumped cache to `hive-v2`, skipped cross-origin requests (Google Sign-In scripts, fonts), kept `/api/*` network-only (`503` JSON when offline), switched navigation/`index.html` to **network-first** so new deploys serve fresh HTML, and cached same-origin static assets cache-first.
  - Updated push notification default icon/badge to `/icon-192.png`.
- **PWA icons & iOS meta tags** (`frontend/public/manifest.json`, `frontend/index.html`, `frontend/public/*.png`):
  - Generated `icon-192.png`, `icon-512.png`, `icon-maskable-192.png`, `icon-maskable-512.png`, and `apple-touch-icon.png` from `favicon.svg` via `sharp`.
  - Split manifest icons into separate `"any"` and `"maskable"` PNG entries (plus SVG fallback) and updated shortcut icons to PNG.
  - Added `apple-touch-icon`, `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style`, and `apple-mobile-web-app-title` in `frontend/index.html`.
- **Verification**: `node --check frontend/public/sw.js` (`SW_EXIT=0`), `ICONS_OK`, `FE_BUILD=0`. Runtime SW install/push testing pending live HTTPS deployment in Phase 5.

### Dead Code & Stale File Cleanup
- Removed unreferenced tracked source files: `frontend/src/services/offlineQueue.ts` (offline scan sync disabled in V1) and `frontend/src/pages/StudentsPage.tsx` (superseded by `AdminStudentsPage.tsx` / `FacultyStudentsPage.tsx`).
- Removed untracked leftover empty root directories (`passport/`, `scripts/`, `tests/`) and stale `.playwright-mcp/` debug logs/snapshots.
- Verified `FE_BUILD=0` and `FE_TEST=0` (3/3 files, 15/15 passed).

### Phase 3–4 CodeRabbit Fixes
- **Camera re-arming on resume** (`frontend/src/components/scanner/CameraScanner.tsx`): restarted the `1,200ms` absence timer when decoding resumes if `lastScanRef` is still set, preventing a card removed during processing from being suppressed on its next return.
- **UUID fallback generation** (`frontend/src/components/scanner/CameraScanner.tsx`, `frontend/src/hooks/useScanner.ts`): replaced `evt_...` fallback IDs with RFC 4122 v4 UUID generation (`crypto.getRandomValues` with `Math.random` fallback).
- **Reactive offline notice** (`frontend/src/pages/Scanner.tsx`): subscribed to `online` / `offline` window events with cleanup so the offline notice updates while the page is idle.
- **Sessions list race & keyboard guard** (`frontend/src/pages/SessionsPage.tsx`): added `requestIdRef` cancellation to prevent obsolete responses from overwriting current rows/pagination/loading/error state, and guarded row `onKeyDown` with `e.target !== e.currentTarget` so Enter/Space on the Archive button does not navigate.
- **Session detail safety & archived terminal state** (`frontend/src/pages/SessionDetailPage.tsx`, `backend/src/services/session.ts`):
  - Only include `categoryId` in enrichment saves when changed, and skip the backend active-category check when `categoryId` is unchanged (fixes summary-only edits on archived categories).
  - Tracked current route `id` in `currentIdRef` so late enrichment save responses do not overwrite another session after navigation.
  - Handled terminal `archived` / `completed` sessions with `exitTime === null` without showing `"In progress"` or live duration (distinguishing auto-closed rows via `closedAt`).
- **Verification**: `FE_BUILD=0`, `FE_TEST=0` (3/3 files, 15/15 passed), `BE_BUILD=0`, `phase2.attendance.integration.test.ts` (6/6 passed).

### Phase 4 — Security & Verification Hardening
- **Migration concurrency safety** (`backend/src/db/migrate.ts`): guarded `users_status_check` and `students_academic_year_check` inside `DO $$` blocks with `pg_advisory_xact_lock` and `pg_constraint` existence/definition checks to prevent `42710` duplicate-constraint races.
- **Test DB setup ordering** (`backend/tests/helpers/setupDb.ts`): wrapped `initDb`/`migrate`/`seed` inside `beforeAll(..., 30000)` so Vitest awaits setup before running tests or closing the pool (eliminates the `health.test.ts` unhandled pool-closed rejection).
- **Aligned legacy integration tests to V1 contract** (`helpers/googleOAuth.ts`, `scan.integration.test.ts`, `domain.integration.test.ts`, `domain-extended.integration.test.ts`, `googleAuth.integration.test.ts`):
  - Upserted `stu001@vnrvjiet.in` as an approved active student (`approved_at = NOW()`) so `studentToken` carries `scope: 'app'`.
  - Updated scan assertions to V1 (`active → completed`, explicit `action: 'entry' | 'exit'`, immediate re-entry allowed, `400 INVALID_BARCODE` on whitespace/special chars).
  - Updated session assertions (`POST /api/sessions` starts `'active'`, `PATCH /exit` & `/complete` return `410 GONE`, `manual-exit` transitions directly to `'completed'`, `/start` rejects already-active session with `409`).
  - Updated `googleAuth` assertions for Phase 0 roll-regex validation (`400 INVALID_ACADEMIC_EMAIL`), `tokenScope: 'onboarding'`, `academicYear`, `status: 'pending_approval'`, and active student profile edit behavior.
- **Verification**: `BE_BUILD=0`; full suite 14/15 files (191/192) passed, then `googleAuth.integration.test.ts` 30/30 passed after fixing the final onboarding assertion (0 unhandled errors); static secret & XSS pattern scan clean. Live desktop/mobile E2E remains `NOT VERIFIED`.

### Phase 3 — Frontend Workflow Alignment
- **Scanner & camera re-arming** (`frontend/src/components/scanner/CameraScanner.tsx`, `frontend/src/hooks/useScanner.ts`, `frontend/src/pages/Scanner.tsx`, `frontend/src/services/scanService.ts`, `frontend/src/services/index.ts`):
  - Replaced timed 2s pause with frame-absence re-arming (`ABSENCE_REARM_MS = 1200`) and emitted `(barcode, clientEventId)`.
  - Added `Auto / Entry / Exit` mode toggle (`action?: 'entry' | 'exit'`) and UUID `clientEventId` generation.
  - Removed `offlineQueue` usage and re-export (returns explicit `OFFLINE` state when `!navigator.onLine`), removed `SUMMARY_REQUIRED` / Force Exit modal, and surfaced `ALREADY_ACTIVE`, `NO_ACTIVE_SESSION`, `IDEMPOTENCY_CONFLICT`, `DUPLICATE_SCAN`, and `idempotentReplay` states.
- **API client** (`frontend/src/services/apiService.ts`): added `sessionsApi.updateEnrichment(id, { categoryId?, summary? })`, added `closedAt` to `SessionWithDetails` and `verifiedSessions`/`unverifiedSessionCount` to `SessionStats`; removed deprecated `complete`/`review`/`updateCategory`.
- **Passive student & session history UI** (`StudentDashboard.tsx`, `SessionDetailPage.tsx`, `SessionsPage.tsx`):
  - Removed student category pre-selection, `"End session"` button, mandatory summary form, faculty review UI, and `Hostel` label.
  - Added optional `"Work details (optional)"` card (`categoryId` + `summary`, max 500 chars) calling `updateEnrichment`.
  - Displayed `"Exit not recorded (auto-closed)"` + `closedAt` when `exitTime === null`.
- **Verification**: `FE_BUILD=0` (`tsc -b && vite build`), `FE_TEST=0` (3/3 files, 15/15 passed).

### Phase 1–2 CodeRabbit Fixes
- **Idempotency race lock** (`backend/src/services/scan.ts`): acquires `pg_advisory_xact_lock(hashtext('scan_idem:' || actorId || ':' || clientEventId))` before checking `scan_idempotency_keys` so concurrent identical event IDs serialize cleanly.
- **Rejection idempotency** (`backend/src/services/scan.ts`): `STUDENT_NOT_FOUND` and `ACCOUNT_INACTIVE` rejections are now persisted via `saveIdempotency` so retries replay the recorded rejection and mismatched payloads conflict.
- **Wall-clock timestamps** (`backend/src/services/scan.ts`, `backend/src/services/session.ts`): switched entry/exit SQL timestamps from `NOW()` to `clock_timestamp()` after acquiring the student lock so delayed exit transactions cannot precede entry time.
- **Strict query param validation** (`backend/src/routes/sessions.ts`): invalid `?studentId=` values now return `400 VALIDATION_ERROR` instead of silently dropping the filter.
- *Deferred to Phase 3:* frontend callers of the 4 deprecated `410 GONE` endpoints (`/complete`, `/review`, `/exit`, `/category`) will be migrated/removed in Phase 3 (Frontend Workflow Alignment).

### Phase 2 — Attendance Engine
- **Canonical barcode identity** (`backend/src/services/student.ts`, `backend/src/services/scan.ts`): removed `parseInt` internal-ID fallback from `lookupStudent()` and `parseBarcode()`. Barcode lookups match strictly by `UPPER(TRIM(roll))`; `getStudent()` now includes `onboarded`.
- **V1 scan engine** (`backend/src/services/scan.ts`, `backend/src/routes/scan.ts`):
  - Runs inside `withTransaction` with `pg_advisory_xact_lock(student.id)`, row locking, and atomic `logAuditTx`.
  - Exit scan transitions directly `active → completed` (`completion_reason = 'normal'`).
  - Actor-scoped `clientEventId` idempotency (`scan_idempotency_keys`) with SHA-256 `request_fingerprint` (replays return cached response with `idempotentReplay: true`; payload mismatch returns `409 IDEMPOTENCY_CONFLICT`).
  - Optional `action?: 'entry' | 'exit'` bypasses Auto-mode-only `2,000ms` glitch suppression and returns `409 ALREADY_ACTIVE` / `409 NO_ACTIVE_SESSION` on conflicting concurrent scans.
  - Admin allowed as backup scanner alongside Faculty (`requireRole('admin', 'faculty')`); Student denied (`403`).
  - Passive DB `notifications` dispatched best-effort strictly outside the transaction.
- **Rate limiter middleware ordering** (`backend/src/middleware/rateLimiter.ts`, `routes/scan.ts`, `routes/sessions.ts`): added `userScanLimiter` and `userAdminLimiter` keyed by `user:${req.user.userId}` and mounted strictly **after** `requireAuth` + `requireRole`.
- **Session lifecycle & enrichment** (`backend/src/services/session.ts`, `backend/src/routes/sessions.ts`, `backend/src/services/reminder.ts`):
  - Added `PATCH /api/sessions/:id/enrichment` (own `completed` sessions only, strict whitelist `categoryId`/`summary` max `500` chars, atomic `logAuditTx`).
  - `manualExitSession` transitions `active → completed` directly with atomic audit.
  - `autoCompleteSessions()` preserves `exit_time = NULL`, records system closure in `closed_at`, writes `SESSION_AUTO_CLOSED` audit rows, and prunes expired `scan_idempotency_keys` (>24h).
  - `getStudentStats()` excludes `exit_time IS NULL` from duration totals/averages and returns `unverifiedSessionCount`.
  - `listSessions()` fixes `dateTo` with exclusive next-day boundary (`< dateTo::date + 1 day`).
  - Deprecated `/complete`, `/review`, `/exit`, `/category` (`410 GONE`).
  - Silenced mandatory category/summary reminders in `reminder.ts`.
  - Validated positive-integer `:id` on all session routes.
- **Tests**: added `backend/tests/phase2.attendance.integration.test.ts` (6/6 passed).
- **Verification**: `BE_BUILD=0`; `phase0` (4/4) + `phase1` (5/5) + `phase2` (6/6) = **15/15 passed**.

### Phase 1 — Database Integrity & Transaction Foundation
- **DB URL password redaction** (`backend/src/index.ts`): startup log now outputs only `protocol//host/database`, never credentials.
- **Schema integrity & migration** (`backend/src/db/migrate.ts`):
  - Added nullable `workspace_sessions.closed_at` for system auto-closure (never fabricates physical `exit_time`).
  - Added `scan_idempotency_keys` table with composite PK `(actor_id, client_event_id)` and `request_fingerprint`.
  - Added diagnostic-first transactional reconciliation for legacy `'awaiting_summary'` and `'created'` rows (preserves `exit_time = NULL` on stale `>24h` auto-closes; aborts loudly with conflicting IDs on duplicate open sessions).
  - Added partial unique index `idx_sessions_one_active_per_student` (`WHERE status = 'active'`).
- **Docs cleanup** (`README.md`): removed remaining stale `SMTP_*` env rows and documented `STUDENT_ROLL_REGEX`.
- **Tests**: added `backend/tests/phase1.integrity.integration.test.ts` (5/5 passed).
- **Verification**: `BE_BUILD=0`, `phase0` (4/4) + `phase1` (5/5) = **9/9 passed** on PostgreSQL `workspace_test`.

### Repo Cleanup
- Removed superseded `ui_sketches/` (6 old static HTML mockups) and `AUTH_MIGRATION_GOOGLE_OAUTH.md` (completed legacy-to-OAuth migration blueprint, superseded by Phase 0 and `docs/V1_REDESIGN_PLAN.md`).

### Phase 0 CodeRabbit Fixes
- **Fail-closed token scope** (`backend/src/middleware/auth.ts`): tokens without a recognized `scope` (`'app'` or `'onboarding'`) are now rejected with `401 INVALID_TOKEN` (prevents pre-change student tokens from bypassing pilot approval).
- **Reject blocks scanning** (`backend/src/routes/registrations.ts`): rejecting a pending registration also downgrades any linked `'enrolled'` student row to `'invited'` inside the same transaction.
- **Reinstate guards profile completeness** (`backend/src/routes/registrations.ts`): reinstating a suspended student checks `branch`/`section`/`academic_year` before setting `'active'` vs `'profile_incomplete'`.
- **Conflict audit persistence** (`backend/src/services/googleAuth.ts`): `IDENTITY_CONFLICT_MANUAL_REVIEW` is written via `logAudit` outside the rolled-back transaction so the event survives.
- **Locked user reload on login** (`backend/src/services/googleAuth.ts`): `finalizeExistingUserLogin` reloads and locks the `users` row with `FOR UPDATE` inside `withTransaction` and guards demotion with `AND status = 'active'`.
- **Registrations pagination & race guard** (`frontend/src/pages/RegistrationsPage.tsx`): added `page`/`totalPages`/`Previous`/`Next` controls and `requestIdRef` cancellation so stale tab responses cannot overwrite active results.
- **Accessibility & session safety** (`OnboardingPage.tsx`, `AuthContext.tsx`): linked all labels with `htmlFor`/`id`; guarded `markPendingApproval` against updating state after logout.
- **Test assertion** (`backend/tests/phase0.onboarding.integration.test.ts`): asserted HTTP 200 and updated profile fields on reused student onboarding.
- **Verification**: `BE_BUILD=0`, `P0_TEST=0` (4/4), `FE_BUILD=0`, `FE_TEST=0` (15/15).

### Phase 0 — Student Identity, Self-Registration, Restricted Onboarding Token & Approval
- **Added `withTransaction(fn)`** (`backend/src/db/pg-adapter.ts`, re-exported from `backend/src/db/index.ts`) using a dedicated `PoolClient`.
- **Added `logAuditTx(client, entry)`** (`backend/src/services/audit.ts`) so critical audit rows commit/roll back atomically inside transactions.
- **Schema migration** (`backend/src/db/migrate.ts`): expanded `users.status` CHECK (`profile_incomplete`, `pending_approval`, `invited`, `active`, `rejected`, `suspended`, `deactivated`), added `approved_by`, `approved_at`, `rejected_by`, `rejected_at`, `rejection_reason` on `users`, added `academic_year` (1–4) and `profile_completed_at` on `students`, and added normalized unique indexes `idx_users_email_lower`, `idx_students_roll_upper`, `idx_students_email_lower`.
- **Auth & Google OAuth** (`backend/src/config/index.ts`, `backend/src/services/auth.ts`, `backend/src/middleware/auth.ts`, `backend/src/services/googleAuth.ts`, `backend/src/routes/auth.ts`):
  - Existing users (`google_sub`, then `LOWER(email)`) resolved before student roll-regex validation so Admin/Faculty are unaffected.
  - Previously auto-provisioned student accounts without `approved_at` cannot bypass pilot approval.
  - Configurable `STUDENT_ROLL_REGEX` validates student email local-parts (rejecting invalid formats with `400 INVALID_ACADEMIC_EMAIL`).
  - Existing student records reused under `FOR UPDATE` without overwriting valid historical fields; conflicting roll/email rows return `409 IDENTITY_CONFLICT`.
  - Restricted onboarding JWT (`scope: 'onboarding'`, `1h` TTL) rejected by `requireAuth` (`403`) on all non-onboarding endpoints.
  - Onboarding submission updates `users.name` and `students.name` atomically with `branch`, `section`, `academic_year`, `profile_completed_at`, and `logAuditTx`; immutable fields (`roll`, `email`, `status`) cannot be modified.
- **Registration management API** (`backend/src/routes/registrations.ts`, mounted in `backend/src/app.ts`):
  - `GET /api/registrations`, `PATCH /api/registrations/:userId/approve`, `PATCH /api/registrations/:userId/reject` (reason required) accessible to **Admin and Faculty** with `FOR UPDATE` row locking (`409` on stale/conflicting transitions) and atomic `logAuditTx`.
  - `PATCH /api/registrations/:userId/suspend` and `PATCH /api/registrations/:userId/reinstate` restricted to **Admin only**.
- **Frontend UI** (`AuthContext.tsx`, `ProtectedRoute.tsx`, `Login.tsx`, `OnboardingPage.tsx`, `PendingApprovalPage.tsx`, `RegistrationsPage.tsx`, `App.tsx`, `Layout.tsx`):
  - Full `tokenScope` handling, onboarding form with editable name + read-only roll/email + academic year (1–4) (no `Hostel`), pending approval status screen, and shared **Approvals** queue for Admin & Faculty showing decision actor and status.
- **Tests**: added `backend/tests/phase0.onboarding.integration.test.ts` (4/4 passed on PostgreSQL `workspace_test`).
- **Verification**: `BE_BUILD=0`, `FE_BUILD=0`, `FE_TEST=0` (15/15 passed), `P0_TEST=0` (4/4 passed).
- **Plan**: `docs/V1_REDESIGN_PLAN.md` saved.

### Task / Why
Stabilize the broken working tree, remove dead/legacy code, resolve CodeRabbit and independent code-review findings, fix empty student views (2,198 DB rows hidden by `onboarded` filter and `limit: 100` cap), fix login routing and 404 links, add responsive desktop sidebar layout, run `/unslop` UI polish pass, and adopt Beru-style `AGENTS.md` discipline.

### Added
- `frontend/src/pages/AdminStudentsPage.tsx`, `AdminFacultyPage.tsx`, `AdminAddFacultyPage.tsx`, `AdminFacultyDetailPage.tsx`, `AdminReportsPage.tsx`, `AdminSettingsPage.tsx` (untracked pages reconciled and fixed).
- `frontend/src/pages/FacultyStudentsPage.tsx`, `FacultyStudentDetailPage.tsx`, `FacultyAttendanceByDate.tsx`, `FacultyReportsPage.tsx`, `FacultySettingsPage.tsx`.
- `studentsApi.get(id)` in `frontend/src/services/apiService.ts` wired to existing `GET /api/students/:id`.
- Responsive desktop sidebar shell (`>= 900px` 2-column CSS grid, `240px` left nav, `1040px` max content width, 4-column stat grid) in `frontend/src/styles/global.css`.
- Framed login card in `frontend/src/pages/Login.tsx` and `frontend/src/styles/global.css`.
- Optional `BOOTSTRAP_ADMIN_EMAIL` / `BOOTSTRAP_ADMIN_NAME` support in `backend/src/db/seed.ts`.
- `docs/STATE.md` tracking live repository state with evidence-based status tags.

### Changed
- **Routing & auth flow**: `Login.tsx` guards post-OAuth redirect with `signingInRef` and routes to `/` (or `/onboarding`); `/dashboard` redirects to `/` in `App.tsx`; `OnboardingPage.tsx` and `Forbidden.tsx` route to `/`; `/settings` renders `SettingsPage` for students and `AdminSettingsPage` for admins; `/faculty-*` routes wrapped with `<RoleRoute roles={['faculty', 'admin']}>`.
- **Student pagination & filters**: `AdminStudentsPage.tsx` and `FacultyStudentsPage.tsx` switched to server-side search and pagination (`50/page`), showing all 2,198 students with subtle `Signed in` / `Not signed in` status labels instead of hiding `!onboarded` rows. `FacultyStudentDetailPage.tsx` uses direct `studentsApi.get(id)`. `FacultyAttendanceByDate.tsx` removed the 22-request mount loop in favor of paginated `All students` + `studentsApi.list(1, 1)` count + cancellation inside the loop. `SessionsPage.tsx` reads `?studentId=` from `useSearchParams()`.
- **Backend security**: Added `requireRole('admin', 'faculty')` to `GET /api/students`, `/lookup`, `/search`, and `GET /api/sessions/live`. Added positive-integer validation to `GET /api/students/:id`. Removed the `session.studentId !== req.user!.userId` shortcut in `GET /api/sessions/:id` so student ownership always uses case-insensitive email join.
- **Student `onboarded` query**: `backend/src/services/student.ts` switched to `EXISTS (...)` to avoid duplicate rows on case-variant emails.
- **Admin/Faculty cleanup**: `AdminAddFacultyPage.tsx` removed discarded form fields; `AdminReportsPage.tsx` uses local calendar date, accurate today exit counts, real route links, and static today badge; `AdminSettingsPage.tsx` removed *"Meal Time Settings"*, *"Change Password"*, *"Workspace Info"*, *"Sync Now"* and linked Categories/Sessions/Activity Logs/Profile/Privacy; `FacultySettingsPage.tsx` removed *"Change Password"*; `SettingsPage.tsx` replaced *"Hostel"* label with *"Section"*; `Scanner.tsx` prevented child-control event bubbling and added *"Stop camera"*; `Layout.tsx` added faculty `/notifications` back header.
- **UI polish (`/unslop`)**: Removed hue gradients, radial blob, colored drop shadows, looping pulse animation, `transition: all`, and uppercase tracked labels on core classes and `ProfilePage.tsx`. Added `tabular-nums`.
- **Legacy removal**: Deleted `backend/src/services/email.ts`, `backend/src/services/studentImport.ts`, `backend/src/routes/studentImport.ts`, `backend/scripts/run-import.mjs`, `frontend/src/pages/FacultyManagementPage.tsx`, `AdminScannerPage.tsx`, `FacultyFeedbackPage.tsx`, stray root file `ecret`. Removed SMTP env vars from `backend/.env.example`.
- **Process**: Updated `AGENTS.md` to enforce Beru's mandatory post-task loop, status vocabulary, doc sync, and commit rule.

### Verification
- `backend` `npm run build` (`tsc`): **passed** (`BE_BUILD=0`) — `TESTED`
- `frontend` `npm run build` (`tsc -b && vite build`): **passed** (`FE_BUILD=0`) — `TESTED`
- `frontend` `npm run test` (`vitest run`): **3/3 files, 15/15 passed** — `TESTED`
- PostgreSQL row counts verified live (`2,198` students, `8` users, `3` with `google_sub`, `1` onboarded student, `1` session) — `RUNTIME_VERIFIED`
- Login page visual check via Obscura CLI — `RUNTIME_VERIFIED`
- Signed-in Student/Faculty/Admin E2E and backend `vitest` (`workspace_test`) — `NOT VERIFIED`

### Remaining Limitations
- Project rename from **Hive** to new name is deferred until the user picks the name.
- Free **Render Docker + `render.yaml`** deployment setup (mirroring Beru) is not yet added.
- Minor items: `FacultyStudentDetailPage` shows `'-'` for Duration/Today's work (`sessionsStatsApi.live()` omits those fields); `backend/src/services/session.ts` `dateTo` appends `' 23:59:59'`; `Login.tsx` shows a generic error string instead of backend reason.

## [ReadyVersion-1.4] — 2026-08-14

### Added

- **Dev login accounts** — Two approved Gmail accounts added for development/testing: one permanent admin, one temporary faculty. Configured via `ALLOWED_EMAIL_DOMAINS` env var (now accepts `@vnrvjiet.in,@gmail.com`).
- **AttendanceHistory page** — New dedicated page at `/stats/history` with back-row header, chip filters (All/Present/Absent), session rows, and pagination.
- **PrivacyPolicy page** — Placeholder at `/privacy` linked from login legal text.
- **TermsOfService page** — Placeholder at `/terms` linked from login legal text.
- **Settings page** — New `/settings` route accessible from profile gear icon; shows account info (roll, branch, hostel) and log out.

### Fixed

- **Misleading statistics removed** — "Consistency %" on stats page always showed 100% due to a no-op calculation; replaced with streak-based ring showing current streak days. "Present Days" tile showed the same value as "Total Sessions"; replaced with "This week" tile using `stats.thisWeek`.
- **Non-functional settings toggles removed** — "Push notifications" and "Session reminders" toggles on Settings page had no backend persistence and did nothing when toggled; removed the entire Preferences section.
- **Notification type labels humanized** — Raw enum values (`session_started`, `summary_pending`, etc.) exposed to users; replaced with readable labels ("Session Started", "Summary Required", "Session Completed", "Summary Approved").

### Changed

- **Home screen focused** — Removed "My attendance" section and "View more" button from student dashboard that duplicated the attendance history page. Home now shows only: greeting + active session card (or "no active session" with link to history).
- **Navigation standardized** — Both links to attendance history now use consistent "View attendance history" label.
- **Design system alignment** — Replaced `box-shadow` with `border: 1px solid var(--line)` on `.hive-card`, `.hive-stat-tile`, `.hive-hive-ring-card` per DESIGN.md's "Hairline Over Shadow Rule". Cards are now flat with hairline borders as the design doctrine requires.
- **Inline styles extracted to CSS** — Added reusable classes: `.hive-select`, `.hive-alert-error`, `.hive-alert-success`, `.hive-loading`. Applied across StudentDashboard, SessionDetailPage, NotificationsPage, ProfilePage, AttendanceHistory, StudentStats.

## [ReadyVersion-1.3] — 2026-08-11

### Changed

- **Branding** — product renamed from "8Hour Workspace" to **Hive** ("Where Ideas Work Together."). User-facing only: browser title, PWA manifest, auth-page headings, top-bar wordmark, favicon, push notification title, email subject lines, SMTP display name, and docs. No database, API, env, route, or logic changes — `8hattendance@gmail.com` and internal identifiers kept.

## Phase 5 — Faculty/Admin Google Sub Binding (2026-08-12)

- **Objective:** Bind `google_sub` for existing faculty/admin users on first Google login; reject identity-conflict logins (google_sub already bound to another account); never auto-create admins.
- **Files affected (backend):** `services/googleAuth.ts` (primary `google_sub` lookup + conflict guard, email-fallback-only-when-null); `provisionStudentUser` helper (ON CONFLICT guard + identity guard); `completeOnboarding` export.
- **Files affected (frontend):** none — login flow already works identically.
- **Risks:** Admin lockout if every admin is bound and Google fails — mitigated by binding all existing admins/faculty during this phase (a backfill script that pre-binds known emails is explicitly forbidden: binding requires a verified token; instead keep password fallback until Phase 6).
- **Rollback:** Keep legacy login active; no account-level changes beyond the nullable `google_sub` write.
- **Audit:** Every Google login attempt (success, failure, domain rejection, conflict) is audited with the same `activity_logs` pattern (`GOOGLE_LOGIN`, `GOOGLE_LOGIN_FAILED`, `GOOGLE_LOGIN_REJECTED_DOMAIN`, `IDENTITY_CONFLICT`).

### Conflict guard details:
- **Primary match:** `users.google_sub = token.sub` (unique constraint).
- **Email fallback:** Only when `google_sub IS NULL` on the found user; otherwise `IDENTITY_CONFLICT` error thrown (HTTP 401), audit `GOOGLE_LOGIN_FAILED` reason `identity_conflict`.
- **Identity conflict:** If user found by email AND `google_sub IS NOT NULL && google_sub != claims.sub` → reject; ensures a Google account cannot claim a user whose `sub` is already bound.

## Phase 6 — Removal of legacy authentication

### Phase 7 — Regression testing

### Changed

- **Branding** — product renamed from "8Hour Workspace" to **Hive** ("Where Ideas Work Together."). User-facing only: browser title, PWA manifest, auth-page headings, top-bar wordmark, favicon, push notification title, email subject lines, SMTP display name, and docs. No database, API, env, route, or logic changes — `8hattendance@gmail.com` and internal identifiers kept.

### Security

- **Server-side verification only.** The backend verifies the Google ID token itself (cryptographic verification via Google's JWKS public keys). The client never sends "profile data"; it sends the token. Trust nothing else.
- **Never trust client profile data.** Name, email, picture, and domain come exclusively from the verified token claims.
- **Validate the token:**
  - `iss` — must be Google's issuer (`https://accounts.google.com`).
  - `aud` — must equal this application's OAuth client ID.
  - `exp`/`iat` — reject expired/not-yet-valid tokens.
  - `email_verified === true` — reject unverified accounts.
- **Domain allowlist.** Reject every account whose verified email is not `@vnrvjiet.in` (`hd` must also match when present). Log the rejection (`GOOGLE_LOGIN_REJECTED_DOMAIN`).
- **Identity matching:**
  - Primary match: `users.google_sub = token.sub` (unique constraint).
  - First-login fallback: match by email only when `google_sub` is null — then **permanently bind** `google_sub`. After binding, email lookup is never used again for that user.
  - A `google_sub` already bound to another account is an identity conflict → reject.
- **Privilege escalation prevention.** Role is never taken from Google. Role is determined by the existing `users.role_id` (faculty/admin) or assigned as `student` during student auto-provision. No endpoint accepts a role from a client during login or onboarding.
- **No unauthorized role assignment.** Admin/faculty never auto-create; the domain gate plus roster lookup ensures only known faculty/admins gain those roles. Students always get `student` — nothing they send can change it.
- **Suspended/deactivated accounts** are rejected at login regardless of Google validity.
- **Rate limiting** — the new Google login endpoint inherits the same `authLimiter` protection as `/auth/login` today.
- **Audit** — every Google login attempt (success, failure, domain rejection, conflict) is audited with the same `activity_logs` pattern.

---
*Boundary statement: this document intentionally changes only the authentication subsystem. Attendance, scanning, session lifecycle, notifications, push, profile, dashboards, analytics, audit, and roles are frozen contracts of this migration.*

### Added

- **Google OAuth Phase 2 — backend** — `services/googleAuth.ts`: `verifyGoogleIdToken` (cryptographic verification against Google JWKS via jwks-rsa + jsonwebtoken RS256: issuer, audience, exp/iat, `email_verified === true`, domain allowlist with `hd` check) and `loginWithGoogleToken` (email+`hd` domain gate, inactive-account rejection, `GOOGLE_LOGIN`/`GOOGLE_LOGIN_FAILED`/`GOOGLE_LOGIN_REJECTED_DOMAIN` audit). New `POST /api/auth/google` endpoint behind the auth rate limiter. `signToken` exported and shared `buildLoginResponse` helper extracted in `services/auth.ts` (password login refactored onto it — behavior identical).
- **Google OAuth Phase 2 — frontend** — "Continue with Google" button (Google Identity Services) + "or sign in with email" divider on `Login.tsx`, rendered only when `VITE_GOOGLE_CLIENT_ID` is set; `AuthContext.loginWithGoogle` and `authApi.googleLogin` (same session handling as login). Email/password path untouched — **both login paths work during Phase 2**.
- **Google OAuth Phase 3 — database migration** — `users.google_sub TEXT` (nullable) + unique index `idx_users_google_sub` in `db/migrate.ts` (idempotent; legacy rows unaffected — all `google_sub` NULL). Pre-migration dump: `backend/backups/workspace-pre-google-sub-*.dump`.
- **Tests** — `tests/googleAuth.integration.test.ts` (19 tests: faculty/admin success, invalid domain, unverified email, wrong aud/iss, expired/future/tampered tokens, suspended/unknown accounts, audit trail) and `tests/migration.integration.test.ts` (4 tests: column, unique index, idempotency, NULL + duplicate rejection).

### Changed

- **Config** — `config.googleAuth` block (`clientId`, `jwksUri` overridable via `GOOGLE_JWKS_URI` for tests, `allowedDomains` from `ALLOWED_EMAIL_DOMAINS`); `rateLimit.authMax` from `AUTH_RATE_LIMIT_MAX`.
- **Shared constants** — new error codes `DOMAIN_NOT_ALLOWED`, `ACCOUNT_NOT_FOUND_OR_INACTIVE`, `IDENTITY_CONFLICT`.
- **Test count** — backend suite 160 → 183 tests across 13 suites.

### Security

- Google ID token verified **server-side only** (JWKS signature, `iss`, `aud`, `exp`, `iat`, `email_verified`, domain). Client never supplies profile data.
- Domain gate rejects every account outside `@vnrvjiet.in` with `DOMAIN_NOT_ALLOWED` (audited as `GOOGLE_LOGIN_REJECTED_DOMAIN`).
- `/api/auth/google` inherits the same `authLimiter` protection as `/auth/login`.

### Verified (E2E, live Google account)

- Real OAuth client + authorized JS origin `http://localhost:5173`; full Google sign-in (2FA + consent) posts a real ID token; backend cryptographically verifies it and rejects `@gmail.com` with `DOMAIN_NOT_ALLOWED`; UI shows "Only @vnrvjiet.in accounts can sign in."; audit row written.

## [ReadyVersion-1.1] — 2026-07-26

### Fixed

- **CRITICAL — Scan network error**: `submitScan` in `scanService.ts` was using `fetch('/api/scan', ...)` with a relative URL, making it dependent on the Vite dev proxy. Replaced with the centralized `api()` client from `api.ts` which uses `VITE_API_BASE_URL` for absolute URLs and inherits retry logic (2 retries on `TypeError`) and shared auth token management.

### Removed

- **Stale design docs and legacy code**: Removed `docs/` (67 design-phase artifacts), `passport/` (68 legacy files), `PHASES.md`, and `ROADMAP.md` from the repo.

### Changed

- **Installation guide**: `create-db.js`/`create-test-db.js` now read `DATABASE_URL` from env instead of hardcoded password. Quick Start steps fixed to run scripts from `backend/`. Added frontend `.env` setup step.

## [ReadyVersion-1.0] — 2026-07-26

### Added

- **Change Password** (`PATCH /api/profile/change-password`) — Authenticated users can change their password with bcrypt verification, password policy enforcement (8+ chars, uppercase, lowercase, digit, special), and session invalidation via `password_changed_at` mechanism
- **Forgot Password** (`POST /api/auth/forgot-password`) — Email-based password reset with SHA-256 hashed tokens, 15-minute expiry, anti-enumeration (always returns same message), and rate limiting
- **Reset Password** (`POST /api/auth/reset-password`) — Token-based password reset with single-use tokens, atomic transaction (password update + token invalidation + session invalidation), and reuse of `password_changed_at` mechanism
- **Password Reset Tokens table** — `password_reset_tokens` with bcrypt-free SHA-256 hashing, opportunistic cleanup of stale/used tokens, and automatic invalidation of previous unused tokens on new request
- **Frontend Security section** — Change Password form in Profile page with show/hide toggle
- **Forgot Password page** — Email input with consistent response message
- **Reset Password page** — Token-based form with show/hide password toggle and redirect to login
- **"Forgot password?" link** on Login page

### Security

- Reset tokens use SHA-256 with `crypto.timingSafeEqual` (constant-time comparison)
- Existing unused tokens are deleted before creating new ones
- Expired/used tokens cleaned up opportunistically
- All existing sessions invalidated on password change/reset via `password_changed_at` JWT claim verification

## [working-mvp-v-0-1-with-student-side-updation] — 2026-07-26

### Fixed

- **CRITICAL — Notification identity mismatch**: notification routes (`GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`) were querying with `users.id` instead of `students.id`. Added `resolveStudentId()` helper in `services/student.ts` that resolves `users.id` → `students.id` via the `JOIN students s ON s.email = u.email` pattern already used by the IDOR middleware. Student dashboard now correctly shows live notifications and unread counts after entry/exit scans.

### Changed

- Pre-existing TypeScript build errors fixed: `getDb` import added to `routes/sessions.ts`, `req.params` type coercion in `middleware/auth.ts`

## [production-mvp-1] — 2026-07-25

### Added

- **Session Statistics Endpoint** (`GET /sessions/stats/:studentId`) — total sessions, total duration, category breakdown, streak calculation
- **Duration tracking** — `durationSeconds` field in all session responses for real-time elapsed time display
- **Paginated Student History** (`getStudentHistory()`) with `page`, `limit`, `total`, `totalPages`
- **Faculty Review Endpoint** (`POST /sessions/:id/review`) — faculty can approve/reject sessions with feedback, includes audit logging
- **Notification calls** in `startSession`, `exitSession`, `manualExitSession` (formerly only in scan route)
- **Force-exit dialog** in Scanner — "Force Exit" button appears on `SUMMARY_REQUIRED`/`DUPLICATE_SCAN` errors, calls `manualExit` with reason
- **Camera tab-visibility handling** — pauses scanner when tab hidden, resumes when visible

### Changed

- **StudentDashboard** — stats cards with `formatDuration()`, paginated history table, stats fetched every 60s instead of 5s
- **FacultyDashboard** — date range/status filters, paginated historical sessions, paginated student history with duration column, category filter support
- **Scanner.tsx** — replaced state-based scanner instance with ref-based `scannerInstanceRef` + `mountedRef` guard to prevent duplicate camera streams
- **scanService.ts error parsing** — now handles all 4xx status codes and preserves `details` from backend
- **Backend scan route errors** — responses now include `message` and `details` for force-exit dialog

### Security

- **CRITICAL — User/Student ID mismatch resolved**: `authenticate()` now queries `SELECT id FROM students WHERE email = $1` for student users; returns `studentId` in auth response; frontend `AuthContext` updated to use `user.studentId ?? user.id`
- **HIGH — IDOR protection**: new `requireOwnStudentResource` middleware resolves student ownership via email join; applied to `GET /students/:id`, `GET /students/:id/history`, `GET /sessions/active/:studentId`, `GET /sessions/stats/:studentId`; inline checks for `GET /sessions` and `GET /sessions/:id`
- **HIGH — Race condition fix**: `transition()` now uses `SELECT ... FOR UPDATE` row lock + checks `rowCount` on update to prevent concurrent transitions from overwriting each other
- **MEDIUM — Search limit**: `searchStudents()` limited to 20 rows to prevent unbounded queries
- **MEDIUM — Graceful shutdown**: `SIGTERM`/`SIGINT` handlers call `closeDb()` before exit
- **MEDIUM — Stats polling frequency**: reduced from 5s to 60s to reduce server load

## [0.4.0] — 2026-07-24

### Added

- **Secure Student Account Activation** — multi-step OTP-based activation flow
- `activation_otps` database table with OTP hash, expiry, attempts counter, activation token
- `services/email.ts` — Email service for OTP delivery (console-logged, SMTP-ready)
- `services/activation.ts` — Full activation business logic: start, verify OTP, set password, resend
- 5 endpoints under `/api/activation`: `start`, `verify-otp`, `set-password`, `resend-otp`, `status`
- OTP security: bcrypt hashed, 10min expiry, max 5 attempts, 30s cooldown, single-use
- Server-side email derivation: `roll@vnrvjiet.in` (configurable via `STUDENT_EMAIL_DOMAIN`)
- Login now supports roll number → auto-derives college email
- Frontend `ActivatePage.tsx` — 3-step wizard: Roll → OTP → Password
- Resend cooldown with visual countdown timer
- "Activate your account" link on Login page
- 15 integration tests covering all security requirements
- Configurable via env vars: `STUDENT_EMAIL_DOMAIN`, `OTP_EXPIRY_MINUTES`, `OTP_MAX_ATTEMPTS`, `ACTIVATION_COOLDOWN_SECONDS`

### Security

- OTP hashed with bcrypt (10 rounds) — never stored in plaintext
- Activation token is a cryptographic random 32-byte hex string
- Multiple rate limit layers: global (100/min), per-endpoint, OTP attempt limit (5), cooldown (30s)
- Password set endpoint is gated behind OTP verification — never accessible with roll number alone
- Existing login flow unchanged: admin/faculty/student email+password login continues to work identically

## [0.3.0] — 2026-07-24

### Added

- Notification system: `services/notification.ts` with `createNotification`, `getNotifications`, `getUnreadCount`, `markAsRead`, `markAllAsRead`
- 4 notification endpoints: `GET /api/notifications`, `GET /api/notifications/unread-count`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`
- Auto-notifications on scan entry (`"Entry recorded..."`), scan exit (`"Session exited — submit summary"`), session complete, session archive
- Student can now call `PATCH /api/sessions/:id/complete` on own sessions (with `requireOwnership` middleware)
- `NotificationsPage.tsx` — full notification center with mark-read, mark-all-read, session links
- `SessionDetailPage.tsx` — session detail view + summary submission form for `awaiting_summary` status
- Student dashboard rewrite — 3-card grid: active session, pending summaries, recent notifications widget
- Notification bell with live unread badge in Layout header (30s auto-poll)
- `notificationsApi` in frontend API service layer

### Changed

- `PATCH /api/sessions/:id/complete` now accepts `student` role with ownership verification
- `StudentDashboard.tsx` now shows pending summaries and recent notifications alongside active session
- `Layout.tsx` — notification bell icon + nav link for student role
- `App.tsx` — new routes: `/notifications`, `/sessions/:id`

### Fixed

- N/A (all changes are additive)

## [0.2.0] — 2026-07-24

### Added

- API service layer (`apiService.ts`) with typed wrappers for all 23 backend endpoints
- 7 new frontend pages: StudentDashboard, FacultyDashboard, AdminDashboard, StudentsPage, CategoriesPage, SessionsPage, ActivityLogsPage
- Role-based navigation in Layout (student/faculty/admin each see different nav items)
- RoleRoute guard component for role-gated pages
- Dashboard dispatcher that renders role-appropriate dashboard
- Admin dashboard with live stats (students, categories, sessions counts)
- Student dashboard with active session status + session history table
- Faculty dashboard with active/pending sessions overview + scanner link
- Students management page: paginated list, status filter, create form, suspend/depart actions
- Categories management page: list with inline edit, create form, archive action
- Sessions management page: status filter, complete-with-summary modal, archive action
- Activity Logs page: actor-type filter, paginated audit trail table

### Fixed

- Activity log snake_case→camelCase conversion (`created_at`→`createdAt`, `actor_type`→`actorType`, etc.)
- Session list snake_case→camelCase conversion (`student_roll`→`studentRoll`, `student_name`→`studentName`)
- Student history snake_case→camelCase conversion (`category_name`→`categoryName`)
- AuthContext null token TypeScript error (`saved.token!` assertion)

## [0.1.1] — 2026-07-24

### Fixed

- Login response contract: `user.type` → `user.role` in `services/auth.ts`, shared types, test assertions
- Auth test assertions updated to match `role` field
- `closeDb()` in `sqljs-adapter.ts` now nulls the `db` variable to prevent stale closed-DB reuse
- Session restoration: `AuthContext` now verifies stored tokens via `GET /api/auth/me` on page load

### Added

- Test DB auto-setup: `tests/helpers/setupDb.ts` runs migration + seed in-memory per worker
- `vitest.config.ts` env vars: `NODE_ENV=test`, `JWT_SECRET`, `DATABASE_PATH` for test isolation
- `skipClose` option on `migrate()` and `seed()` for programmatic usage without closing DB
- `SqlJsDatabase | null` typing on `db` variable for proper nullability

### Changed

- `migrate.ts` and `seed.ts` export their functions; auto-execution gated by `require.main === module`

### Removed

- Redundant `process.env.JWT_SECRET` overrides in all 4 integration test files

## [0.1.0] — 2026-07-22

### Added

- Project foundation established
- Architecture document (ARCHITECTURE.md)
- Engineering principles (PRINCIPLES.md)
- Development phases (PHASES.md)
- Implementation roadmap (ROADMAP.md)
- AI agent conventions (AGENTS.md)
- Repository structure design (docs/repository-structure.md)
- Coding standards (docs/coding-standards.md)
- Git branching strategy (docs/git-strategy.md)
- Environment strategy (docs/environment-strategy.md)
- CI/CD pipeline design (docs/ci-cd.md)
- Dependency management policy (docs/dependency-management.md)
- Documentation standards (docs/documentation-standards.md)
- Logging and error handling standards (docs/logging-error-handling.md)
- Configuration conventions (docs/configuration.md)
- Security baseline requirements (docs/security-baseline.md)
- Testing standards (docs/testing-standards.md)
- Definition of Done checklist (docs/definition-of-done.md)
- Contributing guide (CONTRIBUTING.md)
- Security policy (SECURITY.md)
