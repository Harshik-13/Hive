# Agent Context File

This file documents conventions and instructions for AI agents working on the Hive (workspace attendance) system.

## Project Identity

This is the **Hive (workspace attendance) system** — NOT a hostel meal attendance system. The domain is workspace attendance for startup environments.

**Status: V1 Redesign — Phases 0–4 Complete (pushed to `main` at `603349c`)** — Phases 0 (onboarding & approval), 1 (DB integrity & transactions), 2 (V1 attendance engine), 3 (frontend workflow alignment), and 4 (migration locks, test suite alignment, static security scan) are implemented, tested, CodeRabbit-reviewed, and pushed. Phase 5 (Deployment & Private Pilot) is pending in `docs/V1_REDESIGN_PLAN.md`.

## Source of Truth

- `docs/V1_REDESIGN_PLAN.md` — Authoritative Hive V1 redesign plan (Phases 0–5)
- `docs/STATE.md` — Live project state (evidence-based)
- `docs/ARCHITECTURE.md` — System architecture & domain model
- `docs/PRINCIPLES.md` — Engineering principles & security
- `docs/CHANGELOG.md` — Engineering history
- `AGENTS.md` — This file: agent conventions

## Key Directives

### Before Implementation

1. Read the existing code first. Understand patterns before changing them.
2. Check if existing components can be reused before creating new ones.

### During Implementation

1. No architectural changes without approval.
2. No product decisions without the architect.
3. Server-side validation is mandatory for all inputs.
4. Authorization checks on every endpoint.
5. Use transactions for session state changes (race condition prevention).
6. Prefer existing patterns over new patterns.

### After Implementation (Beru Discipline)

Mandatory post-task loop — every task, no matter how small:

```
IMPLEMENT → TEST → SECURITY CHECK → RECONCILE ALL AFFECTED MARKDOWN →
UPDATE docs/STATE.md → UPDATE docs/CHANGELOG.md → VERIFY CONSISTENCY → COMMIT
```

1. Verify existing functionality is preserved and run available builds/tests.
2. Check for remaining hostel/meal references.
3. Use evidence-based status vocabulary — never upgrade without evidence:
   - `IMPLEMENTED` — code exists and is wired
   - `TESTED` — tests exist and pass
   - `RUNTIME_VERIFIED` — actually executed and observed
   - `USER_VERIFIED` — explicitly confirmed by user
   - `BLOCKED` / `PARTIAL` / `NOT VERIFIED`
4. Reconcile affected Markdown docs (`docs/STATE.md`, `docs/CHANGELOG.md`, `docs/ARCHITECTURE.md` if architecture changed).
5. Commit completed work and its doc updates together as a single coherent commit (unless the user explicitly says not to). Never commit secrets or `.env` files.

## Common Terms Mapping

| Old (Hostel) | New (Workspace) |
|---|---|
| Hostel | Workspace |
| Meal | Work session |
| Food type | Work category |
| Warden/security | Faculty |
| Scan (meal) | Session entry/exit |
| Breakfast/Lunch/Dinner | Coding/Design/Research/etc |
| Meal time window | Workspace hours |
| Duplicate meal | Double entry/exit prevention |

## Testing Notes

- Tests use PostgreSQL database `workspace_test` (configured in `vitest.config.ts` via `DATABASE_URL`).
- The test suite is **idempotent** — 192 backend tests across 15 suites (plus 15 frontend unit tests across 3 suites) pass against PostgreSQL `workspace_test`.
- Each test file cleans up its own test-specific data in `beforeAll`:
  - `tests/scan.integration.test.ts` — deletes `workspace_sessions`, `notifications`, `activity_logs`, `faculty_notifications`
  - `tests/domain.integration.test.ts` — deletes `workspace_sessions`, `notifications`, `activity_logs`, test-created students
  - `tests/domain-extended.integration.test.ts` — deletes `workspace_sessions`, `notifications`, `activity_logs`, `faculty_notifications`, test-created faculty users
  - `tests/googleAuth.integration.test.ts` — deletes its `*.google@vnrvjiet.in` test users/students in `afterAll`
  - `tests/migration.integration.test.ts` — deletes its test-created users in `afterAll` (verify `google_sub` column + unique index, idempotency)
- Seeded data (students, categories, users) is preserved and reused across test files.
- Run `node scripts/create-test-db.js` from `backend/` to create the test database if missing.

## Google OAuth & Phase 0 Onboarding Notes

- `docs/V1_REDESIGN_PLAN.md` is the **single source of truth** for the V1 auth, onboarding, and attendance redesign.
- Google OAuth is the **only** login method. Existing users (`google_sub`, then `LOWER(TRIM(email))`) are resolved **before** student roll-regex validation so Admin/Faculty are unaffected.
- New students self-register with validated institutional email (`STUDENT_ROLL_REGEX`), complete their profile (`name`, `branch`, `section`, `academicYear`), and receive a **restricted onboarding JWT (`scope: 'onboarding'`, `1h` TTL)** until approved by **Admin or Faculty** (`PATCH /api/registrations/:userId/approve`).
- Tokens without a recognized `scope` (`'app'` or `'onboarding'`) are rejected with `401 INVALID_TOKEN` (fail-closed).
- `users.google_sub` is the permanent Google identity binding (unique, matched before email fallback).
- All Google token verification is **server-side only** (JWKS RS256: `iss`, `aud`, `exp`, `iat`, `email_verified`, domain allowlist + `hd`). Never trust client-supplied profile data.
- `/api/auth/google` stays behind `authLimiter`.

## V1 Attendance Engine Notes (Phases 1–4)

- Canonical barcode lookup matches strictly by `UPPER(TRIM(roll))` — never internal database IDs.
- Scans run inside `withTransaction` with `pg_advisory_xact_lock`, actor-scoped `clientEventId` UUID idempotency (`scan_idempotency_keys` + SHA-256 fingerprint), `clock_timestamp()`, and atomic `logAuditTx`.
- Exit transitions directly `active → completed`. Optional `action: 'entry' | 'exit'` bypasses the Auto-mode-only `2,000ms` glitch guard.
- Auto-completion after 24h preserves `exit_time = NULL` and sets `closed_at = NOW()` — never fabricates physical exit timestamps.
- Deprecated V0 routes (`/exit`, `/complete`, `/review`, `/category`) return `410 GONE`.
- Per-user rate limiters (`userScanLimiter`, `userAdminLimiter`) mount strictly **after** `requireAuth` + `requireRole`.
- Offline scan queueing is disabled in V1; `CameraScanner` uses frame-absence re-arming (`1,200ms`) and restarts the timer on resume.

## Production Hardening Notes

- IDOR protection middleware (`requireOwnStudentResource`) must be applied to all student-scoped endpoints
- Session transitions must use `SELECT ... FOR UPDATE` row locking to prevent race conditions
- All search endpoints must have a `LIMIT` clause (max 20 results)
- Camera scanner must handle tab visibility changes (`visibilitychange` event)
- Graceful shutdown handlers (`SIGTERM`/`SIGINT`) must close HTTP server and DB connections
- Stats polling intervals should be reasonable (no less than 60s)

## Verification Checklist

Before completing any task:
- [ ] Does the code follow existing patterns?
- [ ] Is authorization enforced?
- [ ] Is input validated server-side?
- [ ] Are hostel/meal terms removed?
- [ ] Are race conditions handled?
- [ ] Is IDOR protection applied where needed?
- [ ] Are search queries bounded?
- [ ] Are camera/scanner lifecycle events handled?
- [ ] Are tests passing?
