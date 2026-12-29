# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Students** — workspace participants at VNR VJIET (10–30 student private pilot across Years 1–4). They self-register with their college Google account, complete a minimal profile (name, branch, section, academic year), await Admin/Faculty approval, remain passive during entry/exit scans, and can later view history/stats or optionally add work category and description.
- **Faculty** — primary attendance operators who scan student roll-number barcodes at entry/exit, approve/reject pending student registrations, monitor live occupancy, search students, and inspect session history.
- **Admin** — system administrators who manage students, faculty, categories, registrations (approve/reject/suspend/reinstate), sessions (archive/override/manual-exit), activity logs, and act as backup scanners alongside Faculty.

## Product Purpose

A role-based platform that records student attendance and optional daily work activity inside a college startup workspace (currently named "Hive"; final name pending).

## Operating Context (Hive V1 — see `docs/V1_REDESIGN_PLAN.md`)

- **Onboarding (Phase 0 — Implemented & Tested):** Students sign in with `@vnrvjiet.in` Google accounts → receive a restricted `scope: 'onboarding'` token → submit name, branch, section, and academic year (1–4) → Admin or Faculty approves/rejects → approved student gets full `scope: 'app'` JWT on sign-in.
- **Attendance (Phases 1–4 — Implemented & Tested):** Faculty or Admin scans student roll-number barcode → `ACTIVE` session created on entry, immediately `COMPLETED` on exit. No mandatory work summary, no faculty summary approval, no offline scan sync in V1. Phase 5 (deployment & private pilot) is pending.
- **Optional enrichment:** Students may optionally attach or edit a work category and short description (`<= 500` chars) on their own completed sessions.

## Constraints

- **Stack locked:** React 18 + TypeScript + Vite PWA, Express + TypeScript REST API, PostgreSQL (`pg`).
- **Pilot security:** Domain-gated Google OAuth + validated `STUDENT_ROLL_REGEX`, restricted onboarding JWT, fail-closed `scope` check, atomic `PoolClient` transactions + `logAuditTx`, canonical `UPPER(TRIM(roll))` barcode identity.
- **Terminology:** Workspace/session-based only — no hostel/meal concepts.
- **No unnecessary infrastructure:** No microservices, no `.xlsx` import, no SMTP email service.

## Canonical Docs

- `docs/V1_REDESIGN_PLAN.md` — Authoritative V1 redesign plan (Phases 0–5)
- `docs/STATE.md` — Live evidence-based status
- `docs/ARCHITECTURE.md` — Architecture & API surface
- `docs/PRINCIPLES.md` — Engineering & security principles
- `docs/CHANGELOG.md` — Version history
