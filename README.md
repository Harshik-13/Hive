# Hive — Where Ideas Work Together.

Role-based platform that records student attendance and daily work activity inside the startup workspace.

![Status](https://img.shields.io/badge/status-phases--0--4--complete-blue)
![Plan](https://img.shields.io/badge/plan-V1--redesign-indigo)

---

## Features

- **Role-based access** — Admin, Faculty, and Student dashboards with role-specific views and responsive desktop sidebar / mobile bottom nav
- **Student self-registration & approval (Phase 0)** — Google OAuth with validated `STUDENT_ROLL_REGEX`, restricted onboarding JWT (`scope: 'onboarding'`), minimal profile (name, branch, section, academic year 1–4), and shared Admin/Faculty **Approvals** queue
- **QR/Barcode scanning** — Camera-based entry/exit scanning via `html5-qrcode` (Faculty & Admin)
- **Session lifecycle (V1 — implemented)** — `ACTIVE → COMPLETED` with optional post-session category & description (no mandatory summary or faculty approval; see `docs/V1_REDESIGN_PLAN.md`)
- **Notifications** — Web push (VAPID) and in-app notifications
- **Student stats & history** — Duration, streaks, and paginated history
- **Management** — Server-side paginated students, faculty, categories, sessions, activity logs
- **Security** — Server-side RS256 JWKS Google OAuth, fail-closed JWT `scope` check, `withTransaction` + atomic `logAuditTx`, IDOR protection, rate limiting

---

## Quick Start

### Prerequisites

- **PostgreSQL 15+** running on `localhost:5432`
- **Node.js 18+**

### Backend Setup

```bash
cd backend
cp .env.example .env        # edit DATABASE_URL if your PG password differs
npm install
node scripts/create-db.js   # creates 'workspace' database
node scripts/create-test-db.js  # creates 'workspace_test' database
npm run build
npm run dev                 # starts on port 8080 (auto migrate + seed)
```

### Frontend Setup

```bash
cd frontend
cp .env.example .env
npm install
npm run dev                 # starts on port 5173
```

### Default Credentials

Google OAuth is the only login method. Two login domains are allowed:

- **`@vnrvjiet.in`** — College email accounts
- **`@gmail.com`** — Approved dev/test accounts (configured via `ALLOWED_EMAIL_DOMAINS`)

Dev accounts are pre-provisioned in the database with admin and faculty roles. New students self-register via Google OAuth, submit their profile (branch, section, academic year 1–4), and receive restricted onboarding access until approved by Admin or Faculty.

### Run Tests

```bash
cd backend
npm test    # 192 tests across 15 suites (frontend: 15 tests across 3 suites)
```

---

## Tech Stack

- **Frontend**: React 18 + TypeScript + Vite
- **Backend**: Node.js + Express
- **Auth**: Google OAuth (`/api/auth/google`) + JWT session tokens
- **Scanning**: html5-qrcode (camera-based QR/barcode)
- **Database**: PostgreSQL (node-postgres)
- **Push**: web-push (VAPID)
- **Testing**: Vitest + Supertest

---

## Core Workflow (V1)

1. **Student self-registers** with `@vnrvjiet.in` Google account → completes profile → waits in **Approvals** queue
2. **Admin or Faculty approves** registration → student gets full access on sign-in
3. **Faculty or Admin scans** student barcode → creates `ACTIVE` session on entry, immediately `COMPLETED` on exit
4. **Student** optionally adds a work category and short description later (never blocks attendance)

---

## Project Structure

```
├── backend/           # REST API server (Express + PostgreSQL)
│   ├── src/
│   │   ├── config/    # App configuration
│   │   ├── db/        # Database setup, migrations, seeds
│   │   ├── middleware/ # Auth, rate limiting, logging, security
│   │   ├── routes/    # API route handlers
│   │   ├── services/  # Business logic
│   │   └── utils/     # Validation, errors, pagination, logger
│   └── tests/         # Integration and unit tests
├── frontend/          # Single React PWA
│   └── src/
│       ├── components/# Reusable UI components
│       ├── pages/     # Route pages (Dashboard, Stats, Profile, Settings, etc.)
│       ├── services/  # API client
│       ├── store/     # Auth context
│       └── styles/    # Global CSS (design system tokens)
├── shared/            # Shared types, constants, validators
```

---

## Student Pages

| Route | Page | Description |
|-------|------|-------------|
| `/` | StudentDashboard | Active session card, greeting |
| `/stats` | StudentStats | Hive ring animation, stat tiles |
| `/stats/history` | AttendanceHistory | Session list with filters and pagination |
| `/notifications` | NotificationsPage | Notification center with mark-read |
| `/profile` | ProfilePage | Profile hero, info rows, edit, logout |
| `/settings` | SettingsPage | Account info, preferences, logout |
| `/sessions/:id` | SessionDetailPage | Session details, optional work details |

---

## Documentation

| File | Purpose |
|------|---------|
| `docs/ARCHITECTURE.md` | System architecture and domain model |
| `docs/DESIGN.md` | Design system tokens, components, and rules |
| `docs/PRINCIPLES.md` | Engineering principles and security |
| `AGENTS.md` | Conventions for AI agents |
| `docs/V1_REDESIGN_PLAN.md` | Hive V1 redesign & phased implementation plan |
| `docs/STATE.md` | Live project status (evidence-based) |
| `docs/CHANGELOG.md` | Version history and notable changes |

---

## Environment Variables

Copy `backend/.env.example` to `backend/.env` and edit:

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | `postgresql://postgres:password@localhost:5432/workspace` | Main database |
| `JWT_SECRET` | `change-me-in-production` | Token signing key |
| `JWT_EXPIRY_HOURS` | `12` | Token lifetime |
| `CORS_ORIGINS` | `http://localhost:5173` | Allowed origins |
| `VAPID_PUBLIC_KEY` | — | Push notification public key |
| `VAPID_PRIVATE_KEY` | — | Push notification private key |
| `FRONTEND_URL` | `http://localhost:5173` | Frontend origin |
| `STUDENT_EMAIL_DOMAIN` | `@vnrvjiet.in` | Student email domain |
| `STUDENT_ROLL_REGEX` | `^\d{2}07\d[A-Za-z]\d{2}[A-Za-z0-9]{2}$` | Institutional roll regex for self-registration |
| `GOOGLE_CLIENT_ID` | — | Google OAuth client ID (enables `/api/auth/google`) |
| `GOOGLE_JWKS_URI` | `https://www.googleapis.com/oauth2/v3/certs` | Google public keys (override for testing) |
| `ALLOWED_EMAIL_DOMAINS` | `@vnrvjiet.in,@gmail.com` | Comma-separated domain allowlist for Google login |
| `AUTH_RATE_LIMIT_MAX` | `10` | Login attempts per window on auth endpoints |

Frontend env (`frontend/.env`): `VITE_API_BASE_URL`, `VITE_GOOGLE_CLIENT_ID` (must match `GOOGLE_CLIENT_ID` for the Google button to render).

---

## Google OAuth Setup

1. **Create an OAuth client** in [Google Cloud Console](https://console.cloud.google.com/apis/credentials) → Create Credentials → OAuth client ID → **Web application**.
2. **Authorized JavaScript origins** — add exactly `http://localhost:5173` (no trailing slash; add your production origin later).
3. **OAuth consent screen** — in *Testing* mode, add the accounts that should sign in as **Test users** (or publish the app).
4. **Env vars** — set the same client ID in both files, then restart both dev servers:

   ```bash
   # backend/.env
   GOOGLE_CLIENT_ID=xxxxxxxx.apps.googleusercontent.com
   ALLOWED_EMAIL_DOMAINS=@vnrvjiet.in,@gmail.com

   # frontend/.env
   VITE_GOOGLE_CLIENT_ID=xxxxxxxx.apps.googleusercontent.com
   ```

Approved domains pass the server-side domain gate (configurable via `ALLOWED_EMAIL_DOMAINS`). The Google button appears on the login page only when `VITE_GOOGLE_CLIENT_ID` is set.
