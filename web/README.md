# Snapdeft — website, API and admin dashboard

Next.js 16 (App Router, Cache Components) + Tailwind 4 + Firebase.

```bash
npm install            # also copies pdf.js / MediaPipe assets into public/vendor
cp .env.example .env.local
npm run dev            # http://localhost:3000
```

For local work without Firebase set `SNAPDEFT_DEV_AUTH=1` and `NEXT_PUBLIC_SNAPDEFT_DEV_AUTH=1`
in `.env.local`: sign-in then takes any email (no password) and data lives in memory.
It is ignored in production builds.

| Script | What it does |
| --- | --- |
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint |
| `npm test` | Unit + API tests (Vitest) |
| `npm run test:e2e` | Browser tests (Playwright; uses Microsoft Edge locally, Chromium in CI) |
| `npm run build` | Production build |

Where things are:

- `src/app/(site)` — public website (home, tools, My files, account, legal)
- `src/app/manage` + `src/components/admin` — admin dashboard at `/manage` (not linked anywhere; bookmark it)
- `src/app/api/v1` — API used by the website and the iOS/Android apps (see `../docs/API.md`)
- `src/app/api/admin` — admin API (owners and admins only)
- `src/lib/server` — auth, admin access, encrypted keys, store (Firestore / memory), AI providers
- `src/lib/client` — theme, auth, browser file storage (IndexedDB)

Setup for production: `../docs/SETUP.md`.
