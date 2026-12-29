# Project State

Last updated: 2026-12-29

## Current Status

Stabilized working prototype in progress (still branded **Hive** pending rename decision).

| Area | Status | Evidence |
|------|--------|----------|
| Backend build (`tsc`) | `TESTED` | Passed (`BE_BUILD=0`) |
| Frontend build (`tsc -b && vite build`) | `TESTED` | Passed (`FE_BUILD=0`) |
| Frontend unit tests (`vitest run`) | `TESTED` | 3/3 files, 15/15 passed |
| Local PostgreSQL DB | `RUNTIME_VERIFIED` | 2,198 students, 8 users (3 `google_sub`), 1 onboarded student, 1 session |
| Login page card & framing | `RUNTIME_VERIFIED` | Inspected via Obscura CLI screenshot |
| Student list pagination & search | `IMPLEMENTED` | Server-side `50/page`, shows all 2,198 rows |
| Student detail lookup (`studentsApi.get`) | `IMPLEMENTED` | Wired to `GET /api/students/:id` with ID validation |
| Backend RBAC & IDOR fixes | `IMPLEMENTED` | Role guards on student list/lookup/search & `/sessions/live`; email-join ownership on `/sessions/:id` |
| Responsive desktop sidebar (`>= 900px`) | `IMPLEMENTED` | CSS Grid 240px sidebar + mobile bottom nav `< 900px` |
| `/unslop` UI polish pass | `IMPLEMENTED` | Flat solid surfaces, hairline borders, sentence-case labels, no pulse/transition-all |
| Signed-in E2E (Student/Faculty/Admin) | `NOT VERIFIED` | Needs live manual verification after server restart |
| Backend integration tests (`workspace_test`) | `NOT VERIFIED` | Not executed in this session |
| Production deployment (Render Docker) | `NOT VERIFIED` | `Dockerfile` / `render.yaml` not yet created |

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
