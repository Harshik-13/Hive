# Hive V1 — Product Flow Redesign & Implementation Plan (Revision 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> **Status:** PLANNING ONLY (Revision 3 — self-registration + approval lifecycle + Phase 0–5 reordering) — awaiting architectural approval before modifying any code, schema, dependency, configuration, or Git history.

**Goal:** Redesign Hive V1 around **self-service, Admin-approved student onboarding** across all four academic years, followed by a concurrency-safe, passive attendance flow (`active → completed`) with optional post-session enrichment.

**Architecture:** Preserve React + TypeScript + Vite, Express + TypeScript, and PostgreSQL. Gate Google OAuth self-registration with **validated institutional email parsing** + a **restricted onboarding JWT (`scope: 'onboarding'`)** that cannot access any attendance endpoint until an Admin approves the student. Reuse existing `users.status` and minimal `students` columns (`academic_year`, `profile_completed_at`). Layer `PoolClient` transactions (`withTransaction`), atomic `logAuditTx`, canonical `UPPER(TRIM(roll))` barcode lookup, frame-absence camera re-arming, `clientEventId` idempotency, and honest `exit_time = NULL` auto-completion underneath.

**Tech Stack:** React 18, TypeScript, Vite, Express 4, PostgreSQL (`pg`), `jsonwebtoken`, `jwks-rsa`, `html5-qrcode`, Vitest, Supertest.

**Spec:** User-supplied *Hive V1 — Product Flow Redesign*, *Revision 2 Findings (1–8)*, and *Revision 3 Planning Amendments*.

---

## Status Classification

- **Confirmed product decisions:**
  - VNR VJIET audience; 10–30 student private pilot; 1 Admin + 1–3 Faculty.
  - Students **self-register** via VNR VJIET academic Google accounts.
  - Minimal profile: **Branch**, **Section**, **Current academic year (1st–4th)**, optional student correction of Google profile **Name** (audited). No hostel or unnecessary PII.
  - Registration lifecycle: `GOOGLE_VERIFIED → PROFILE_INCOMPLETE → PENDING_APPROVAL → ACTIVE` (plus `rejected` and `suspended`).
  - Verified college email does **not** automatically grant attendance access. Pending students receive **only a restricted onboarding token**.
  - Existing 1st-year student records & session history must be preserved and reused on first login.
  - Faculty-led entry/exit scans; passive student attendance; `ACTIVE → COMPLETED`; optional post-session work category & description; no mandatory summary or faculty approval.
  - Implementation starts with **Phase 0 (Student Identity & Profile Onboarding)**.
  - React, Express, TypeScript, PostgreSQL; no offline scan sync in V1; no unnecessary new infrastructure.
- **Recommended architecture (technical design choices in this plan):**
  - Reuse `users.status` (`'profile_incomplete'`, `'pending_approval'`, `'active'`, `'rejected'`, `'suspended'`, `'deactivated'`) + add `students.academic_year` and `students.profile_completed_at` (no new programme-enrollment table).
  - Issue restricted onboarding JWT (`type: 'student', scope: 'onboarding'`) with short TTL (`1h`) accepted *only* by onboarding/profile endpoints.
  - `withTransaction(PoolClient)` + atomic `logAuditTx(client, entry)` + `scan_idempotency_keys` + `idx_sessions_one_active_per_student` + `idx_students_roll_upper`.
  - Frame-absence camera re-arming (`1,200ms`) + `clientEventId` UUID idempotency + short technical glitch window (`2,000ms`) + optional `Auto / Entry / Exit` mode toggle.
  - Preserve `exit_time = NULL` on 24h auto-completion with separate `closed_at` timestamp and `unverifiedSessionCount` in stats.
  - Canonical barcode identity: `UPPER(TRIM(roll))`, zero `students.id` fallback.
  - Middleware order: IP limiter → `requireAuth` → `requireRole(...)` → per-user limiter.
- **Unresolved business decisions:** Listed at the end of this document (requiring explicit approval before Phase 0 starts).

---

## Evidence Snapshot from Current Database (Verified Read-Only)

| Check | Result | Implication |
|-------|--------|-------------|
| Total `students` rows | `2,198` | `2,194` rows share prefix `2507` (`25071A0101`..`25071A7764`) — **1st-year cohort only**. |
| 2nd / 3rd / 4th year rows | `0` | **No evidence in DB** for other years' email formats (e.g., lateral-entry `5A` codes or older intakes). Do **not** assume one narrow regex covers all years until verified. |
| Non-VNR test/seed rows | `4` | `ADMIN.GOOGLE`, `FACULTY.GOOGLE`, `DEMO001`, `STU001` — surface in diagnostic report before reconciliation. |
| `email` local-part ≠ `roll` | `1` row | Reconciliation must check both `LOWER(email)` and `UPPER(TRIM(roll))` and halt on conflict. |
| Existing `workspace_sessions` | `1` row | Preserved during migration. |

---

## Deliverable 1 — Registration, Authentication & Approval Lifecycle

### Separating the Four Concepts

| Concept | Where It Lives | Meaning |
|---------|----------------|---------|
| **Google identity verification** | RS256 JWKS check + `users.google_sub` | Proves caller owns a verified `@vnrvjiet.in` (or dev-allowlisted) Google account. Never grants app access by itself. |
| **Profile completion** | `students.profile_completed_at` (`TIMESTAMP NULL`) + `branch`, `section`, `academic_year` | Tracks whether minimal required profile fields were submitted. |
| **Pilot access approval** | `users.status` | `'profile_incomplete'` → `'pending_approval'` → `'active'` (or `'rejected'` / `'suspended'`). Only `'active'` receives a full app JWT. |
| **Institutional student status** | `students.status` | `'invited'` / `'enrolled'` / `'suspended'` / `'departed'`. Attendance scanning requires `students.status = 'enrolled'`. |

### Lifecycle State Diagram

```mermaid
stateDiagram-v2
    [*] --> GOOGLE_VERIFIED : Valid Google ID token (verified email + domain + valid roll format)
    GOOGLE_VERIFIED --> PROFILE_INCOMPLETE : First-time user OR missing branch/section/academic_year
    PROFILE_INCOMPLETE --> PENDING_APPROVAL : Student submits onboarding form (uses onboarding JWT)
    PENDING_APPROVAL --> ACTIVE : Admin approves (users.status='active', students.status='enrolled')
    PENDING_APPROVAL --> REJECTED : Admin rejects (users.status='rejected', reason audited)
    ACTIVE --> SUSPENDED : Admin suspends (users.status='suspended', students.status='suspended')
    SUSPENDED --> ACTIVE : Admin reinstates
    REJECTED --> PENDING_APPROVAL : (Optional) Admin re-opens / deferred
```

### Validated Roll-Number Derivation (No Unverified Assumptions)

1. Verify Google ID token signature, `iss`, `aud`, `exp`, `iat`, `email_verified === true`, and `ALLOWED_EMAIL_DOMAINS` + `hd`.
2. Extract `email = claims.email.trim().toLowerCase()` and `localPart = email.split('@')[0]`.
3. **Validate `localPart` against a configurable institutional pattern** (`STUDENT_ROLL_REGEX` env var — **Open Decision #1**):
   - Evidence from current DB confirms 1st-year format matches `^\d{2}07\d[A-Za-z]\d{2}[A-Za-z0-9]{2}$` (e.g., `25071A0101`, `25071A7764`), which also accommodates lateral-entry `5A` codes.
   - Do **not** hardcode `25071A`. Validate against the broader agreed institutional regex (to be confirmed with real 2nd/3rd/4th-year sample emails before Phase 0 ships).
   - If `email` ends with `@vnrvjiet.in` (student domain) and `localPart` **fails** `STUDENT_ROLL_REGEX`: reject with `422 INVALID_ACADEMIC_EMAIL` and audit `GOOGLE_LOGIN_REJECTED_FORMAT`.
4. Normalize canonical roll: `canonicalRoll = localPart.toUpperCase()`. Never derive or fall back to `students.id`.

### Restricted Onboarding Token vs Full Application Token

| Token Type | JWT Claims | TTL | Accepted Endpoints | Rejected Endpoints |
|------------|------------|-----|--------------------|--------------------|
| **Onboarding token** (`scope: 'onboarding'`) | `{ sub: userId, type: 'student', scope: 'onboarding' }` | `1h` | `GET /api/auth/onboarding/status`, `POST /api/auth/onboarding`, `POST /api/auth/logout` | **Every** other `/api/*` endpoint (`requireFullAccess` middleware rejects with `403 ONBOARDING_RESTRICTED`) |
| **Full app token** (`scope: 'app'`) | `{ sub: userId, type: role, scope: 'app' }` | `12h` (`JWT_EXPIRY_HOURS`) | All routes permitted for `role` | — |

- When `users.status === 'pending_approval'`, login returns `{ token: onboardingToken, status: 'pending_approval' }` (restricted!) so the student can only see their pending status and log out — **never** a full app token.
- When `users.status === 'rejected'`, `'suspended'`, or `'deactivated'`, login rejects with `403` and **issues no token at all**.
- Existing `requireAuth` checks `scope === 'app'` by default (fail-closed!); only onboarding routes opt into `requireOnboardingOrAppAuth`.
- **Re-auth after Admin approval:** Once Admin approves (`users.status = 'active'`), the student signs in again (or clicks *"Check approval status"* on the pending screen calling `GET /api/auth/onboarding/status` with the onboarding token) — when approved, they are prompted to refresh/sign in to receive a full `scope: 'app'` JWT (or exchange is explicitly audited). *Recommended simplest flow:* pending page polls/checks status and displays *"Approved — please sign in again"* (or silently re-authenticates via Google).

### Existing Student Record Reconciliation (On First Google Login)

Inside `withTransaction(client)`:
1. Primary lookup: `users.google_sub = claims.sub`.
   - If found → route based on `users.status` (`active` → full JWT; `profile_incomplete`/`pending_approval` → onboarding JWT; `rejected`/`suspended`/`deactivated` → `403`).
2. Existing user email fallback (only when `google_sub IS NULL`): `LOWER(users.email) = $1`.
   - Preserves pre-provisioned Faculty/Admin accounts unchanged.
   - If `google_sub` is bound to a different `sub` → `401 IDENTITY_CONFLICT` + audit.
   - Otherwise bind `google_sub = claims.sub` atomically + `logAuditTx`.
3. New user login — resolve existing `students` record by **validated canonical roll** OR **email**:
   - Query: `SELECT * FROM students WHERE UPPER(TRIM(roll)) = $1 OR LOWER(email) = $2 FOR UPDATE`.
   - **Conflict check:** If roll matches student A and email matches student B (`A.id !== B.id`) → abort with `409 IDENTITY_CONFLICT` + audit (never merge or overwrite!).
   - **Matched existing student (e.g., 1st-year imported row):** **Reuse `student.id`** (all historical `workspace_sessions` survive untouched!). Only fill missing `email` if `NULL`. **Never overwrite existing non-null historical fields** (`name`, `branch`, `section`). If `branch && section && academic_year` are all present, set `profile_completed_at = COALESCE(profile_completed_at, NOW())` and `users.status = 'pending_approval'`; else `users.status = 'profile_incomplete'`.
   - **No matching student (e.g., 2nd/3rd/4th-year or new student):** Insert minimal `students` row (`roll = canonicalRoll`, `name = claims.name || canonicalRoll`, `email`, `status = 'invited'`) + `users` row (`role_id = 'student'`, `status = 'profile_incomplete'`, `google_sub = claims.sub`).
   - Issue **restricted onboarding token** (`scope: 'onboarding'`).

### Immutable Fields on Profile Editing

Students may update: `name` (optional correction of Google display name, audited with before/after in `activity_logs`), `branch`, `section`, `academicYear` (`1 | 2 | 3 | 4`).
Students may **never** modify: `roll`, `email`, `google_sub`, `users.status`, `students.status`, `role_id`, `id`. Strict server-side field whitelist ignores/rejects them.

---

## Deliverable 2 — V1 Attendance Flow & Scan Semantics (Preserved from Revision 2)

- **Faculty** is the primary attendance operator (`POST /api/scan` default `requireRole('faculty')`). **Admin** retains administrative/emergency actions (`manual-exit`, `archive`, `override`, student approval/suspension).
- **Lifecycle:** `active → completed` (immediate completion on exit scan; no `awaiting_summary`, no mandatory summary, no faculty approval).
- **Canonical barcode identity:** `UPPER(TRIM(roll))` backed by `idx_students_roll_upper`. Zero `parseInt` / `students.id` fallback.
- **No arbitrary 60s/120s lockouts:** Protected by (1) camera frame-absence re-arming (`>= 1,200ms` absent before re-arming), (2) per-event `clientEventId` UUID idempotency (`scan_idempotency_keys`), and (3) short `2,000ms` technical glitch dedup window inside `pg_advisory_xact_lock(student.id)` + optional `Auto / Entry / Exit` mode hint.
- **No fabricated physical exit times:** 24h `autoCompleteSessions()` keeps `exit_time = NULL`, records `closed_at = NOW()`, and `getStudentStats()` excludes `exit_time IS NULL` from duration totals/averages while returning `unverifiedSessionCount`.
- **Atomic audit logging:** `logAuditTx(client, entry)` commits/rolls back inside `withTransaction(client)`. External web push stays strictly outside the transaction; passive DB `notifications` rows remain best-effort post-commit.
- **Optional post-session enrichment:** Reuses `workspace_sessions.category_id` and `summary` via `PATCH /api/sessions/:id/enrichment` (student's own `completed` sessions only, `summary` max `500` chars, editable/clearable, audited atomically).

---

## Deliverable 3 — Database Model Changes

### Minimal Additions to Existing Tables (No Programme-Enrollment Table)

1. **`users.status` CHECK constraint expansion:**
   ```sql
   -- Allow onboarding & approval states while keeping legacy values for safe rollback
   CHECK (status IN ('profile_incomplete', 'pending_approval', 'invited', 'active', 'rejected', 'suspended', 'deactivated'))
   ```
   *(Also add `users.approved_by INTEGER REFERENCES users(id)`, `users.approved_at TIMESTAMP WITH TIME ZONE`, `users.rejection_reason TEXT` — minimal audit columns on the existing `users` table.)*
2. **`students` additions:**
   - `academic_year SMALLINT CHECK (academic_year BETWEEN 1 AND 4)` (nullable for legacy rows until completed).
   - `profile_completed_at TIMESTAMP WITH TIME ZONE NULL`.
   - Functional unique index: `CREATE UNIQUE INDEX IF NOT EXISTS idx_students_roll_upper ON students (UPPER(TRIM(roll)));`
3. **`workspace_sessions` additions:**
   - `closed_at TIMESTAMP WITH TIME ZONE NULL` (system closure timestamp for `auto_completed` sessions).
   - Partial unique index: `CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_one_active_per_student ON workspace_sessions (student_id) WHERE status = 'active';`
4. **`scan_idempotency_keys` table (Phase 1):**
   `client_event_id TEXT PRIMARY KEY`, `actor_id INTEGER NOT NULL REFERENCES users(id)`, `status_code INTEGER NOT NULL`, `response_json TEXT NOT NULL`, `created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP`.

---

## Deliverable 4 — API Change Matrix

| Method & Endpoint | Status | Auth / Limiter Order | Key V1 Behavior |
|-------------------|--------|----------------------|-----------------|
| `POST /api/auth/google` | **CHANGE** | `authIpLimiter` | Verifies ID token + roll regex; reconciles existing student (no duplicate) or creates `profile_incomplete`; issues `scope: 'onboarding'` JWT until `users.status === 'active'`. Rejects `rejected`/`suspended`/`deactivated` with `403`. |
| `GET /api/auth/onboarding/status` | **NEW / CHANGE** | `globalIpLimiter` → `requireOnboardingOrAppAuth` | Returns `{ status, profile: { name, roll, email, branch, section, academicYear, profileCompletedAt } }`. |
| `POST /api/auth/onboarding` | **CHANGE** | `globalIpLimiter` → `requireOnboardingOrAppAuth` | Accepts `{ name?, branch, section, academicYear }`. Whitelist only (ignores `roll`, `email`, `status`, `google_sub`). Sets `profile_completed_at = NOW()`, transitions `users.status → 'pending_approval'`. Atomic `logAuditTx`. |
| `GET /api/admin/registrations` | **NEW** | `globalIpLimiter` → `requireAuth` → `requireRole('admin')` | Paginated list of `pending_approval` (filterable by `rejected`/`suspended`/`active`) with submitted profile + `roll` + `email`. |
| `PATCH /api/admin/registrations/:userId/approve` | **NEW** | `globalIpLimiter` → `requireAuth` → `requireRole('admin')` → `userAdminLimiter` | Inside `withTransaction`: sets `users.status = 'active'`, `approved_by`, `approved_at`, `students.status = 'enrolled'`, atomic `logAuditTx`. |
| `PATCH /api/admin/registrations/:userId/reject` | **NEW** | `globalIpLimiter` → `requireAuth` → `requireRole('admin')` → `userAdminLimiter` | Inside `withTransaction`: sets `users.status = 'rejected'`, `rejection_reason`, atomic `logAuditTx`. |
| `PATCH /api/admin/registrations/:userId/suspend` | **NEW** | `globalIpLimiter` → `requireAuth` → `requireRole('admin')` → `userAdminLimiter` | Inside `withTransaction`: sets `users.status = 'suspended'`, `students.status = 'suspended'`, atomic `logAuditTx`. |
| `PATCH /api/profile` | **CHANGE** | `globalIpLimiter` → `requireAuth` | Allows correcting `name`, `branch`, `section`, `academicYear` (removes `hostel` from UI). Never allows `roll`, `email`, `google_sub`, `status`. Atomic `logAuditTx`. |
| `POST /api/scan` | **CHANGE** | `globalIpLimiter` → `requireAuth` → `requireRole('faculty')` → `userScanLimiter` | Canonical `UPPER(TRIM(roll))`, `clientEventId` idempotency, optional `action`, 2s glitch dedup, `active → completed`, atomic `logAuditTx`. |
| `PATCH /api/sessions/:id/enrichment` | **NEW** | `globalIpLimiter` → `requireAuth` → `userAdminLimiter` | Own `completed` session only; `categoryId` + `summary` (`<= 500`, nullable); atomic `logAuditTx`. |
| `PATCH /api/sessions/:id/manual-exit` | **CHANGE** | `globalIpLimiter` → `requireAuth` → `requireRole('admin', 'faculty')` → `userAdminLimiter` | `active → completed`, `exit_time = NOW()`, `manual_exit_reason`, atomic `logAuditTx`. |
| `PATCH /api/sessions/:id/archive`, `/override` | **CHANGE** (harden) | `globalIpLimiter` → `requireAuth` → `requireRole('admin')` → `userAdminLimiter` | `withTransaction` + `logAuditTx`. |
| `GET /api/sessions/stats/:studentId` | **CHANGE** | `globalIpLimiter` → `requireAuth` → `requireOwnStudentResource` | Excludes `exit_time IS NULL` from duration avg/total; returns `unverifiedSessionCount`. |
| `PATCH /api/sessions/:id/complete`, `POST /review`, `PATCH /exit`, `PATCH /category` | **DEPRECATE** | `globalIpLimiter` → `requireAuth` | Return `410 GONE`. |

---

## Deliverable 5 — Frontend Change Matrix

| File | Required Change |
|------|-----------------|
| `frontend/src/store/AuthContext.tsx` | Track `tokenScope: 'onboarding' \| 'app'` and `registrationStatus` (`profile_incomplete`, `pending_approval`). Store restricted onboarding token cleanly without unlocking full routes. |
| `frontend/src/components/common/ProtectedRoute.tsx` | Block `scope === 'onboarding'` users from all app routes — redirect to `/onboarding` or `/pending-approval`. |
| `frontend/src/pages/OnboardingPage.tsx` | Replace `Hostel` with **Academic year (1st–4th)**; add editable **Display name** pre-filled from Google profile; display read-only **Roll number** & **Email**. Submit → redirect to `/pending-approval`. |
| `frontend/src/pages/PendingApprovalPage.tsx` (**NEW**) | Calm status card showing submitted name, roll, branch, section, year, `"Check status"` button, and `"Log out"`. No access to stats/history/dashboard. |
| `frontend/src/pages/AdminRegistrationsPage.tsx` (**NEW**) | Admin queue for **Pending / Rejected / Suspended / Approved** registrations: inspect details, Approve, Reject (with reason), Suspend. Linked from Admin nav/settings. |
| `frontend/src/pages/Login.tsx` | Route `profile_incomplete` → `/onboarding`, `pending_approval` → `/pending-approval`, `active` → `/`. Surface clear messages for `INVALID_ACADEMIC_EMAIL`, `IDENTITY_CONFLICT`, `ACCOUNT_REJECTED`, `ACCOUNT_SUSPENDED`. |
| `frontend/src/components/scanner/CameraScanner.tsx`, `useScanner.ts`, `scanService.ts`, `Scanner.tsx` | Frame-absence re-arming (`1,200ms`), `clientEventId` UUID per detection, optional `Auto / Entry / Exit` toggle, remove offline queue. |
| `frontend/src/pages/StudentDashboard.tsx`, `SessionDetailPage.tsx`, `SessionsPage.tsx` | Passive student dashboard; optional enrichment card on `completed`; remove `"End session"`, `Hostel`, summary/review controls; show `"Exit not recorded (auto-closed)"` when `exitTime === null`. |

---

## Deliverable 6 — Security & Threat Model (Key Updates for Rev 3)

| Threat | Mitigation | Verification |
|--------|------------|--------------|
| **Privilege escalation via onboarding token** | `scope: 'onboarding'` JWT rejected by `requireAuth` (fail-closed) on every non-onboarding route with `403 ONBOARDING_RESTRICTED`. | Pending user calling `/api/sessions`, `/api/students`, `/api/profile` → `403`. |
| **Roll/email spoofing on self-registration** | `roll` derived server-side from verified Google token `email` after `STUDENT_ROLL_REGEX` validation; `POST /api/auth/onboarding` & `PATCH /api/profile` strictly ignore `roll`, `email`, `google_sub`, `status`. | Attempted overwrite in request body leaves DB unchanged. |
| **Identity hijack / duplicate student creation** | `FOR UPDATE` check matching `UPPER(TRIM(roll))` OR `LOWER(email)` inside `withTransaction`; abort on cross-row conflict (`409 IDENTITY_CONFLICT`). | Roll matches A, email matches B → `409`, no merge. |
| **Unverified institutional email format** | Configurable `STUDENT_ROLL_REGEX` fails closed (`422 INVALID_ACADEMIC_EMAIL`) instead of blindly accepting any local-part. | Non-matching `@vnrvjiet.in` email → `422`. |
| **Numeric roll vs DB ID collision** | Canonical `UPPER(TRIM(roll))` lookup only; zero `students.id` fallback in scanning. | Scan `'10'` with student A `id=10` & student B `roll='10'` → resolves to B. |
| **Race condition / audit inconsistency** | `withTransaction(PoolClient)` + `pg_advisory_xact_lock(student.id)` + `idx_sessions_one_active_per_student` + non-swallowing `logAuditTx`. | Concurrent scans & injected audit failure tests. |
| **NAT rate-limit self-DoS / `req.user` ordering bug** | `globalIpLimiter` before `requireAuth`; `userScanLimiter`/`userAdminLimiter` after `requireAuth` keyed by `req.user.userId`. | Two faculty on same IP have independent quotas. |
| **Startup password leak** | Redact password from `DATABASE_URL` log in `backend/src/index.ts`. | Inspect startup log. |

---

## Deliverable 7 — Existing Database Diagnostic & Migration Plan

### Diagnostic Queries (Read-Only Before Phase 0/1 Migration)
1. **Conflicting roll/email pairs:** `SELECT UPPER(TRIM(roll)), COUNT(*), ARRAY_AGG(id) FROM students GROUP BY 1 HAVING COUNT(*) > 1;`
2. **Roll vs email local-part mismatches (already found 1 in local DB):** `SELECT id, roll, email, status FROM students WHERE email IS NOT NULL AND LOWER(SPLIT_PART(email, '@', 1)) != LOWER(roll);`
3. **Legacy non-VNR test/seed rows (already found 4):** `ADMIN.GOOGLE`, `FACULTY.GOOGLE`, `DEMO001`, `STU001`.
4. **Ambiguous `'created'` / duplicate open sessions:** Inspect `status = 'created'` grouped by `exit_time IS NULL` and `age > 24h`, and halt migration if any `student_id` has `> 1` open row.

### Non-Destructive Schema Steps
- **Phase 0 migration:** Expand `users.status` CHECK constraint; add `users.approved_by`, `approved_at`, `rejection_reason`; add `students.academic_year`, `profile_completed_at`; create `idx_students_roll_upper` after duplicate check passes.
- **Phase 1 migration:** Add `workspace_sessions.closed_at`, `scan_idempotency_keys`, reconcile `'created'`/`'awaiting_summary'` safely (abort on ambiguity), create `idx_sessions_one_active_per_student`.
- Legacy `CHECK` values retained for instant rollback.

---

## Deliverable 8 — Test & Acceptance Criteria

### Phase 0 — Onboarding & Approval (All 12 Required Tests)
1. **First-year self-registration** (`2507...`) → `profile_incomplete` → completes form → `pending_approval`.
2. **Second-year self-registration** (confirmed 2nd-year sample format) → same flow.
3. **Third-year self-registration** (confirmed 3rd-year sample format) → same flow.
4. **Fourth-year self-registration** (confirmed 4th-year sample format) → same flow.
5. **Invalid academic email format** (e.g., `club.events@vnrvjiet.in`) → `422 INVALID_ACADEMIC_EMAIL`, no rows created.
6. **Existing student record reuse** (1st-year imported row) → same `students.id` reused, historical sessions untouched, non-null fields preserved.
7. **Duplicate registration prevention** (same roll/email or concurrent first login) → single `students` row and single `users` row.
8. **Pending user blocked from attendance** → onboarding JWT gets `403 ONBOARDING_RESTRICTED` on `/api/sessions`, `/api/students`, `/api/profile`.
9. **Admin approval activates correct account** → `users.status = 'active'`, `students.status = 'enrolled'`, `approved_by`/`approved_at` recorded; user can obtain full JWT.
10. **Suspended/rejected users remain blocked** → `403` at Google login and `422 ACCOUNT_INACTIVE` at scan.
11. **Existing session history survives profile updates** → updating `name`, `branch`, `section`, `academicYear` preserves `workspace_sessions.student_id` links and session data.
12. **Immutable identity fields** → profile edit payload containing `roll`, `email`, `google_sub`, or `status` cannot mutate them.

### Phase 1–4 — Integrity, Attendance & Security (Carried from Revision 2)
13. Valid quick exit (e.g., +10s after entry) succeeds with distinct `clientEventId`.
14. Legitimate quick re-entry (+15s after exit) succeeds with new `workspace_sessions` row.
15. Held barcode does not re-fire until absent from frame `>= 1,200ms`.
16. Idempotent replay of same `clientEventId` returns cached result with 1 DB row.
17. Simultaneous 2-device scan (`Auto`, `Entry`, `Exit` modes) creates at most 1 `active` row.
18. Injected `logAuditTx` failure rolls back both session mutation and audit row.
19. Ambiguous `created` rows reconcile safely or abort loudly listing IDs.
20. Numeric roll colliding with internal `students.id` resolves strictly by `UPPER(TRIM(roll))`.
21. Auto-completed session preserves `exit_time = NULL`, sets `closed_at`, excluded from duration avg, counted in `unverifiedSessionCount`.
22. Rate limiter ordering gives two faculty users on the same IP independent quotas.
23. Optional enrichment allows own `completed` updates/clears, blocks `active`/`archived` and cross-student IDOR.
24. Admin calling `POST /api/scan` returns `403` (pending Open Decision #2).

---

## Deliverable 9 — Reordered Implementation Phases & Dependencies

```mermaid
flowchart LR
    P0["Phase 0: Identity, Onboarding & Approval"] --> P1["Phase 1: DB Integrity & Transactions"]
    P1 --> P2["Phase 2: Attendance Engine"]
    P2 --> P3["Phase 3: Frontend Workflow Alignment"]
    P3 --> P4["Phase 4: Security & E2E Verification"]
    P4 --> P5["Phase 5: Deployment & Private Pilot"]
```

### Phase 0 — Student Identity & Profile Onboarding *(FIRST)*
- **Files:** `backend/src/db/pg-adapter.ts` (minimal `withTransaction` needed by onboarding reconciliation), `backend/src/services/audit.ts` (`logAuditTx`), `backend/src/db/migrate.ts` (onboarding columns/statuses + `idx_students_roll_upper`), `backend/src/config/index.ts` (`STUDENT_ROLL_REGEX`), `backend/src/services/googleAuth.ts`, `backend/src/middleware/auth.ts` (`scope` enforcement), `backend/src/routes/auth.ts`, `backend/src/routes/adminRegistrations.ts` (or in `students.ts`), `backend/src/services/profile.ts`, `frontend/src/store/AuthContext.tsx`, `ProtectedRoute.tsx`, `OnboardingPage.tsx`, `PendingApprovalPage.tsx`, `AdminRegistrationsPage.tsx`, `Login.tsx`, `shared/types/index.ts`, `shared/constants/index.ts`.
- **Note:** Introduce minimal `withTransaction` + `logAuditTx` in Phase 0 so onboarding reconciliation and Admin approval are atomic from day one; Phase 1 completes the full transaction rollout across all session/scan tables and legacy migration.
- **Definition of Done:** A student from any academic year (1st–4th, per confirmed `STUDENT_ROLL_REGEX`) can register with Google, complete their profile (branch, section, year, optional name fix), receive only a restricted onboarding token while pending, be approved/rejected/suspended by Admin, and gain full access after approval. Existing 1st-year rows & session history survive intact. All 12 Phase 0 tests pass.

### Phase 1 — Database Integrity & Transaction Foundation
- **Files:** `backend/src/db/pg-adapter.ts`, `backend/src/db/migrate.ts`, `backend/src/index.ts` (redact `DATABASE_URL` password), `backend/tests/migration.integration.test.ts`.
- **Tasks:** Add `closed_at`, `scan_idempotency_keys`, partial unique index `idx_sessions_one_active_per_student`; run diagnostic-first legacy `'created'`/`'awaiting_summary'` reconciliation (abort on ambiguity); ensure secret redaction in logs.
- **Dependencies:** Phase 0.

### Phase 2 — Attendance Engine
- **Files:** `backend/src/services/student.ts`, `scan.ts`, `session.ts`, `reminder.ts`, `dashboard.ts`, `backend/src/routes/scan.ts`, `sessions.ts`, `students.ts`, `backend/src/middleware/rateLimiter.ts`.
- **Tasks:** Canonical `UPPER(TRIM(roll))` barcode lookup; Faculty-only scan permissions (pending Decision #2); `ACTIVE → COMPLETED` with `clientEventId` idempotency, optional `action` hint, `2,000ms` glitch dedup, atomic `logAuditTx`; honest auto-completion (`exit_time = NULL`, `closed_at = NOW()`); `PATCH /api/sessions/:id/enrichment`; deprecate old endpoints (`410 GONE`); fix auth-before-limiter ordering; fix `dateTo` exclusive bound.
- **Dependencies:** Phase 1.

### Phase 3 — Frontend Workflow Alignment
- **Files:** `CameraScanner.tsx`, `useScanner.ts`, `scanService.ts`, `apiService.ts`, `Scanner.tsx`, `StudentDashboard.tsx`, `SessionDetailPage.tsx`, `SessionsPage.tsx`, `Layout.tsx`, `sessionStatus.ts`, `AdminStudentsPage.tsx`, `FacultyStudentsPage.tsx`.
- **Tasks:** Frame-absence camera re-arming (`1,200ms`), `clientEventId` UUID, optional `Auto/Entry/Exit` selector, remove offline queue, passive student dashboard, optional enrichment card (remove `"End session"`, `Hostel`, summary/review UI), display `"Exit not recorded (auto-closed)"` for `exitTime === null`.
- **Dependencies:** Phase 2.

### Phase 4 — Security & E2E Verification
- **Tasks:** Full backend integration suite (`workspace_test`), frontend tests + build, IDOR/OAuth/concurrent scan/enrichment/migration tests, desktop & mobile live walkthrough. Reconcile `ARCHITECTURE.md`, `README.md`, `docs/STATE.md`, `CHANGELOG.md`.
- **Dependencies:** Phase 3.

### Phase 5 — Deployment & Private Pilot
- **Files:** `Dockerfile`, `.dockerignore`, `render.yaml`, `backend/src/app.ts` (static SPA serving).
- **Tasks:** Mirror Beru's free Render Docker setup + persistent external PostgreSQL; configure HTTPS + Google OAuth Authorized JavaScript Origins + env vars; verify DB backup/restore; launch 10–30 student pilot.
- **Dependencies:** Phase 4.

---

## Remaining Unresolved Decisions Requiring Your Approval

1. **Institutional email / roll-number regex across ALL 4 years:** Please provide **one real example format** (masked digits OK) for 2nd-, 3rd-, and 4th-year (plus lateral-entry if applicable) `@vnrvjiet.in` email addresses so we confirm `STUDENT_ROLL_REGEX` with real evidence rather than assuming `^\d{2}07\d[A-Za-z]\d{2}[A-Za-z0-9]{2}$`.
2. **Admin scanner access:** Strictly **Faculty-only** (`requireRole('faculty')`) or also allow Admin as backup scanner for the 10–30 student pilot?
3. **Technical glitch dedup window:** Confirm `2,000ms` backend dedup window + `1,200ms` camera frame-absence re-arming + `clientEventId` idempotency.
4. **Optional `Auto / Entry / Exit` mode toggle** in `Scanner.tsx` (`Auto` default)?
5. **Can a `rejected` student re-apply?** (Recommended: keep blocked in V1; Admin can manually flip status if rejected in error.)
6. **Fresh production pilot DB vs migrating local DB (2,198 rows):** Confirm whether production starts clean (only self-registered pilot students) or imports the 2,194 1st-year rows.
7. **Execution approach once approved:** **Native** (recommended) or **Subagent-driven**.

---

*Planning only — no application source code, database schemas, migrations, dependencies, configuration, or Git history were modified.*
