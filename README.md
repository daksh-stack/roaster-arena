# Roast My Startup by Zelo

A web-only platform where founders submit their startup link and other people
roast it — anime battle arena theme, Gen Z tone. Founders are **challengers**,
roasters are **senseis**. Every attack has three moves: **the burn**,
**the real problem**, and **the power-up**. Funny/Useful votes, an HP bar
(100 − 5 per attack marked Useful by 3+ people), give-to-get (2 attacks before
you may submit), and comeback-arc updates when founders fix things.

> **Renamed 2026-12-23:** formerly the working name "RoastArena" —
> roastarena.com was already taken by an existing roast platform, so the
> product is **Roast My Startup by Zelo**, hosted at
> https://roast-my-startup.zelo.co.in (subdomain of Daksh's zelo.co.in).
> Internal identifiers (repo, crate, service names) keep the old name.

Full spec: [`docs/PRD.md`](docs/PRD.md) · API: [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md)

## Status: Step 5 of 5 (Testing + security + bug fixes) — code complete, deploy pending Daksh

All 5 PRD steps are built and supervisor-reviewed (`docs/STEP*_REVIEW.md`).
**The app is not live yet**: live deploy is blocked on Daksh's accounts/
credentials (Neon, Render, Cloudflare, Google/GitHub OAuth apps) — the
click-by-click is [`docs/DEPLOY.md`](docs/DEPLOY.md), and free-tier limits
must be re-confirmed at deploy time.

| Area | State |
| --- | --- |
| Arena feed (Boss + New/Hottest/Needs Attacks), startup page, HP | ✅ real API |
| Submit + give-to-get (2 attacks or admin waiver) | ✅ enforced server-side |
| Attacks (burn / real problem / power-up), Funny+Useful voting | ✅ toggle, own-vote blocked |
| Comeback-arc updates (owner only) | ✅ |
| Share card (manga SVG download + copy text/link) | ✅ PNG export is backlog |
| Reports, admin hide/unhide, Boss picker, waiver, audit log | ✅ audit transactional with action (Step 5) |
| Profile (`GET /users/{handle}`) | ✅ stats visibility-aligned (Step 5) |
| OAuth login (Google/GitHub) | ⚠️ code complete, **unverified** — no provider credentials exist yet; unconfigured providers return honest 503 |
| Tests | ✅ backend 19 unit + 12 API integration (real Postgres), frontend 19 Vitest, E2E flow script 19/19 checks — see "Run the tests" |
| CI (GitHub Actions) | ⚠️ workflow added Step 5, **unverified until first push runs it** |
| Browser/UI end-to-end | ❌ **not verified** — no browser in the build VM; API-level E2E only |
| `docker compose up` | ❌ **never run** — no Docker in the build VM; compose/Dockerfiles are written but unproven |
| Live deploy (Pages + Render + Neon) | ❌ blocked on Daksh's accounts — see DEPLOY.md |
| Dependency audits | ⚠️ `npm audit` blocked by the build VM's registry policy; `cargo audit` not installed there. CI runs `npm audit` report-only |

Step 5 security pass: secret-pattern grep clean (only labelled dummy
test/CI/dev credentials), no `dangerouslySetInnerHTML`/`innerHTML`
anywhere, all SQL parameterized (string-format SQL only concatenates
constant SELECT fragments), CSP added to Pages `_headers` + nginx
(connect-src must be tightened to the real backend origin at deploy —
see DEPLOY.md), security headers + strict single-origin CORS verified
live, session cookie HttpOnly + SameSite + Secure-on-https, CSRF on
every mutation, per-user rate limits, no server-side fetching of user
URLs (screenshot/avatar render client-side only — SSRF surface is the
fixed OAuth provider endpoints), error envelope leaks no internals.
Full detail: [`docs/STEP5_REVIEW.md`](docs/STEP5_REVIEW.md).

Roadmap (one step at a time, Research Supervisor review gates each step):

1. **Frontend A** — design system, Arena feed, Startup page, mock data, API contract. ✅
2. **Frontend B** — Submit flow, login screens, profile, share card, mobile view. ✅
3. **Backend A** — Rust + Axum + SQLx + PostgreSQL, migrations, auth, startup/attack APIs, Docker. ✅
4. **Backend B** — voting, HP, give-to-get, moderation, connect frontend, deploy prep. ✅ (live deploy pending Daksh's accounts)
5. **Testing** — unit, API integration, E2E flow, security checks, bug fixes, CI. ✅ ← *you are here*

Supervisor reviews live in `docs/STEP*_REVIEW.md`; unapproved ideas in `BACKLOG.md`.

## Run it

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

### Run the tests (Step 5)

```bash
# Backend unit tests (no DB needed). API integration tests need a
# DISPOSABLE Postgres database — they truncate all tables:
createdb roastarena_test
cd backend
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/roastarena_test cargo test
#   19 unit + 12 API integration tests. Without TEST_DATABASE_URL the
#   integration tests print SKIP and pass (CI always sets it).

# Frontend unit tests (Vitest):
cd frontend && npm test          # 19 tests

# End-to-end founder/roaster flow against a RUNNING backend + its DB
# (disposable DB — truncates; needs psql on PATH; sessions are DB
# fixtures because real OAuth needs provider credentials):
DATABASE_URL=postgres://postgres:postgres@localhost:5432/roastarena_test \
SESSION_SECRET=<same secret the backend runs with> \
API_BASE=http://localhost:8080 \
python3 scripts/e2e_flow.py      # 19 checks
```

CI (`.github/workflows/ci.yml`, unverified until first push): frontend
test+build, backend fmt/clippy/build/test with a Postgres 16 service,
then the E2E script against the built binary.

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
├── .github/workflows/ci.yml   # CI: frontend + backend tests, Postgres service, E2E (Step 5)
├── scripts/e2e_flow.py        # API-level E2E founder/roaster flow (Step 5)
├── docs/
│   ├── PRD.md                 # Daksh's PRD v1 (22 Dec 2026)
│   ├── API_CONTRACT.md        # full API contract (written in Step 1)
│   ├── STEP1_REVIEW.md        # Research Supervisor review of Step 1
│   ├── STEP2_REVIEW.md        # Research Supervisor review of Step 2
│   ├── STEP3_REVIEW.md        # Research Supervisor review of Step 3
│   ├── STEP4_REVIEW.md        # Research Supervisor review of Step 4
│   ├── STEP5_REVIEW.md        # Research Supervisor final review (Step 5)
│   └── DEPLOY.md              # free-tier deploy click-by-click (not yet deployed)
├── backend/                   # Rust + Axum + SQLx
│   ├── Cargo.toml
│   ├── Dockerfile             # multi-stage, non-root
│   ├── .env.example
│   ├── migrations/            # SQLx migrations (run at boot; incl. admin audit log)
│   ├── seed/dev_seed.sql      # SAMPLE dev data, manual/profile only
│   ├── tests/api.rs           # API integration tests vs real Postgres (Step 5)
│   └── src/
│       ├── lib.rs             # router construction (shared by binary + tests)
│       ├── main.rs            # binary entry: config, pool, migrations, serve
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
