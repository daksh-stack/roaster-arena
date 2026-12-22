# RoastArena

A web-only platform where founders submit their startup link and other people
roast it — anime battle arena theme, Gen Z tone. Founders are **challengers**,
roasters are **senseis**. Every attack has three moves: **the burn**,
**the real problem**, and **the power-up**. Funny/Useful votes, an HP bar
(100 − 5 per attack marked Useful by 3+ people), give-to-get (2 attacks before
you may submit), and comeback-arc updates when founders fix things.

> **"RoastArena" is a working name.** Availability (domain, trademark, handles)
> has **not** been checked yet — that check is a pre-launch task.

Full spec: [`docs/PRD.md`](docs/PRD.md) · API: [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md)

## Status: Step 4 of 5 (Backend B + frontend wiring + deploy prep)

Steps 1–3 done (design system/feed/startup page; submit/login/profile/
share card; Rust backend with auth + core APIs + Docker files).

Done in Step 4:

- **Voting**: `POST /attacks/{id}/vote` — Funny/Useful separate, one each
  per user per attack, idempotent toggle, own-attack vote 403, HP derived
  (crossing 3 Useful drops HP by 5, verified end-to-end).
- **Comeback arc**: `POST /startups/{id}/updates`, owner only.
- **Moderation**: `POST /reports` (target existence/visibility validated,
  duplicate open report 409, self-report 403), admin endpoints — reports
  queue + resolve, hide/**unhide** startup & attack, Boss of the Day
  (single-Boss transaction; hiding the Boss clears it), give-to-get
  waiver, `GET /admin/startups`, and an `admin_audit_log` table +
  `GET /admin/audit-log`. Hidden content is excluded from feed, detail
  (404), counts, HP and profiles for non-admins.
- **Profile API**: `GET /users/{handle}` (user, visible startups/attacks,
  stats) — added to the contract in Step 4, flagged there.
- **Frontend wired to the real API** (`frontend/src/api.ts`): feed tabs +
  load-more pagination, Boss panel, startup detail, optimistic voting
  with rollback, attack composer, submit with give-to-get state from
  `/auth/me`, comeback composer, report picker, real profile, share card
  from real data, admin screen (`#/admin`, admin-only, honest 403 state),
  loading / "waking the arena" / error-with-retry / empty states.
  **Mock data and the mock user switcher are deleted — no mock mode.**
  Login buttons go to real OAuth; `?auth_error=1` is surfaced on the
  login page. CSRF token comes from `/auth/me` JSON into memory (cross-
  site JS cannot read the backend cookie).
- **Deploy prep (not deployed)**: `render.yaml` (Render free Docker
  service, health check, env list), Cloudflare Pages config
  (`frontend/wrangler.toml`, `frontend/public/_headers`), and
  **[`docs/DEPLOY.md`](docs/DEPLOY.md)** — click-by-click for Neon →
  Render → Pages → OAuth apps → first admin → smoke checklist.
  **Live deploy is blocked on Daksh's accounts/credentials** (Neon,
  Render, Cloudflare, Google/GitHub OAuth apps) — see DEPLOY.md.
  Free-tier limits must be re-confirmed at deploy time.

**Verified in Step 4**: `cargo build/test/clippy/fmt` clean (6 unit
tests); backend run against real local **PostgreSQL 16** with SAMPLE seed
plus admin/voter fixtures — **55/55 curl checks passed** (vote
toggle/idempotent/own-vote/CSRF, HP 95→90 at 3rd Useful and back,
owner-only updates, report create/duplicate/self/ghost, admin
hide/unhide/boss/waive/resolve + non-admin 403 + unauth 401, hidden
excluded + HP recompute, profile, give-to-get + waiver submit, CORS,
logout). Frontend `npm run build` clean; preview serves HTTP 200 with
the API base baked in and zero sample-data strings in the bundle.
**Not verified**: visual/browser rendering and true end-to-end UI flows
(no browser in the build VM — Step 5), `docker compose up` (still no
Docker in VM), real OAuth login and live deploy (need Daksh's accounts).

Roadmap (one step at a time, Research Supervisor review gates each step):

1. **Frontend A** — design system, Arena feed, Startup page, mock data, API contract. ✅
2. **Frontend B** — Submit flow, login screens, profile, share card, mobile view. ✅
3. **Backend A** — Rust + Axum + SQLx + PostgreSQL, migrations, auth, startup/attack APIs, Docker. ✅
4. **Backend B** — voting, HP, give-to-get, moderation, connect frontend, deploy prep. ← *you are here* (live deploy pending Daksh's accounts)
5. Testing — unit, API, end-to-end, security checks, bug fixes.

Supervisor reviews live in `docs/STEP*_REVIEW.md`; unapproved ideas in `BACKLOG.md`.

## Run it (Step 4)

### Full stack with Docker (recommended)

```bash
cp .env.example .env        # set SESSION_SECRET (openssl rand -hex 32)
docker compose up --build   # frontend :5173 · API :8080 · Postgres :5432
docker compose --profile seed run --rm seed   # optional SAMPLE data, dev only
docker compose down         # stop (add -v to wipe the database volume)
```

Compose has dev-only default secrets so it boots out of the box — override
`SESSION_SECRET`/`POSTGRES_PASSWORD` anywhere public, and do not expose the
Postgres port in production.

### Backend without Docker (needs local Postgres 16+)

```bash
createdb roastarena
cd backend
cp .env.example .env        # edit DATABASE_URL + SESSION_SECRET, then export:
set -a; source .env; set +a
cargo run                   # migrations run automatically at boot
cargo test                  # unit tests (validation / HP / handles)
```

### Frontend (real API — backend must be running)

```bash
cd frontend
cp .env.example .env        # VITE_API_BASE_URL=http://localhost:8080
npm install
npm run dev                 # http://localhost:5173
npm run build               # tsc + vite build
```

There is no mock mode anymore: with the backend down the UI shows honest
loading/error states (including the "waking the arena" cold-start note).
For local data, run the SAMPLE seed (dev only, never production):
`psql "$DATABASE_URL" -f backend/seed/dev_seed.sql` or the compose seed
profile. Seeded users have no login — real login needs OAuth apps (below);
admin is granted by SQL after first login.

### Deploy (free tiers, prep done)

See [`docs/DEPLOY.md`](docs/DEPLOY.md): Neon → Render (`render.yaml`) →
Cloudflare Pages → OAuth apps → first-admin SQL → smoke checklist.
Not deployed yet; needs Daksh's accounts.

### Environment variables

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres connection string |
| `SESSION_SECRET` | yes | ≥32 chars, `openssl rand -hex 32` |
| `FRONTEND_ORIGIN` | yes | Exact CORS origin + post-login redirect target |
| `OAUTH_REDIRECT_BASE_URL` | no | Public backend base; default `http://localhost:8080` |
| `PORT` | no | Default 8080 |
| `COOKIE_SECURE` | no | `true` behind https; default follows FRONTEND_ORIGIN scheme |
| `COOKIE_SAMESITE` | no | `lax` local/same-site; `none` (+ Secure) if frontend/backend are cross-site in prod |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | pair | Unset → Google login 503 |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | pair | Unset → GitHub login 503 |
| `RUN_MIGRATIONS` | no | Default true; set `false` to skip boot migrations |
| `VITE_API_BASE_URL` | frontend build | Backend base URL baked into the frontend build |

### OAuth app setup (Daksh, before real login works)

No credentials are in the repo; create both apps and put the values in
`.env` (never commit them):

- **Google**: Google Cloud Console → APIs & Services → Credentials →
  OAuth client ID (Web). Authorized redirect URI:
  `http://localhost:8080/auth/google/callback` (prod: `<backend-url>/auth/google/callback`).
- **GitHub**: GitHub → Settings → Developer settings → OAuth Apps → New.
  Authorization callback URL:
  `http://localhost:8080/auth/github/callback` (prod: `<backend-url>/auth/github/callback`).

First admin (after logging in once):
`UPDATE users SET role='admin' WHERE handle='<your-handle>';`

## Folder tree

```
roastarena/
├── README.md                  # this file
├── BACKLOG.md                 # supervisor ideas — unapproved, not built
├── .env.example               # variable names only, no secrets
├── docker-compose.yml         # frontend + backend + Postgres (+ seed profile)
├── render.yaml                # Render blueprint for the backend (free tier)
├── docs/
│   ├── PRD.md                 # Daksh's PRD v1 (22 Dec 2026)
│   ├── API_CONTRACT.md        # full API contract (written in Step 1)
│   ├── STEP1_REVIEW.md        # Research Supervisor review of Step 1
│   ├── STEP2_REVIEW.md        # Research Supervisor review of Step 2
│   ├── STEP3_REVIEW.md        # Research Supervisor review of Step 3
│   ├── STEP4_REVIEW.md        # Research Supervisor review of Step 4
│   └── DEPLOY.md              # free-tier deploy click-by-click (not yet deployed)
├── backend/                   # Rust + Axum + SQLx
│   ├── Cargo.toml
│   ├── Dockerfile             # multi-stage, non-root
│   ├── .env.example
│   ├── migrations/            # SQLx migrations (run at boot; incl. admin audit log)
│   ├── seed/dev_seed.sql      # SAMPLE dev data, manual/profile only
│   └── src/
│       ├── main.rs            # router, CORS, security headers
│       ├── config.rs          # env config, fail-fast
│       ├── auth.rs            # OAuth, sessions, CSRF (token via /auth/me)
│       ├── routes.rs          # feed/startups/attacks/votes/reports/admin, rate limits
│       ├── models.rs          # contract response shapes + SQL
│       ├── validation.rs      # contract limits + unit tests
│       └── error.rs           # contract error envelope
└── frontend/                  # React + TypeScript + Vite
    ├── index.html
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    ├── wrangler.toml          # Cloudflare Pages build output pin
    ├── public/_headers        # Pages security headers
    ├── .env.example
    └── src/
        ├── main.tsx
        ├── api.ts             # real API client (typed errors, CSRF in memory)
        ├── App.tsx            # layout, hash routing, real auth state
        ├── types.ts           # API types — mirror of docs/API_CONTRACT.md
        ├── validation.ts      # client validation mirroring contract limits
        ├── styles.css         # design system
        └── components/
            ├── ArenaFeed.tsx  # hero, Boss, tabs + load-more (real API)
            ├── StartupPage.tsx# detail, voting, composers, reports, share
            ├── SubmitPage.tsx # real submit + give-to-get gate + preview
            ├── LoginPage.tsx  # real OAuth login screen
            ├── ProfilePage.tsx# real profile from GET /users/{handle}
            ├── AdminPage.tsx  # moderation: reports, hide, Boss, waiver, audit
            ├── ReportButton.tsx # report reason picker
            ├── States.tsx     # loading/waking/error/empty states
            ├── ShareCard.tsx  # manga share card modal + SVG download
            ├── Avatar.tsx     # OAuth avatar or original SVG initial
            ├── StartupCard.tsx# card + screenshot image w/ fallback
            ├── HpBar.tsx
            └── CatSensei.tsx  # original mascot, inline SVG

## Stack (full build)

React + TypeScript + Vite · Rust + Axum + SQLx · PostgreSQL · Docker /
docker compose · free tiers only (Cloudflare Pages, Render, Neon — limits to
be re-confirmed at deploy time; see docs/DEPLOY.md).

Arena rule, everywhere: **roast the product, not the person.**
