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

## Status: Step 3 of 5 (Backend A)

Done in Step 1: design system, Arena feed (Boss of the Day + New / Hottest /
Needs Attacks), Startup page, API contract (`docs/API_CONTRACT.md`) mirrored
by `frontend/src/types.ts`.

Done in Step 2:

- **Submit** (`#/submit`): URL, name, one-line pitch, screenshot URL, roast
  level — client validation mirroring the contract limits (inline errors,
  character counters), live preview card, and the give-to-get gate UI
  (locked 1/2, unlocked, and admin-waived states via a clearly-labelled mock
  user switcher). Mock success state only — nothing is saved.
- **Login** (`#/login`): Google/GitHub OAuth buttons disabled and labelled
  "Step 3" (no fake sign-in); explains visitors read free, login is only to
  post/vote.
- **Profile** (`#/profile`, `#/profile/<handle>`): sample sensei/challenger
  profile — original SVG avatar, attacks given, startups submitted,
  Funny/Useful totals received, give-to-get progress. Every number derived
  from the sample data.
- **Share card**: "Share" on any attack opens a manga-style card (burn /
  problem / power-up, startup, HP, sensei, branding, link) with copy-link,
  copy-text and SVG download. PNG export is backlog.
- **Mobile**: nav wraps to full-width tap targets (≥44px), tabs scroll
  horizontally, forms single-column, share card fits 360px. Step 1 leftovers
  fixed: Boss deduped out of the feed grid; hot-pink badge/button darkened
  to `#c4005a` (white text 3.5:1 → 6.0:1, WCAG AA).

Routes (hash routing, no router lib): `#/` Arena · `#/startup/<id>` ·
`#/submit` · `#/login` · `#/profile` · `#/profile/<handle>`.

Done in Step 3 (backend, not yet wired to the frontend):

- **Rust + Axum + SQLx + PostgreSQL** in `backend/`: migrations for users,
  sessions, startups, attacks, votes, updates, reports (all tables now;
  vote uniqueness, single-Boss index, contract length checks in the DB).
- **Auth**: Google + GitHub OAuth authorization-code flow (state check,
  Google PKCE), DB-backed sessions (only HMAC hashes stored), httpOnly
  session cookie + CSRF double-submit header on every mutation, logout,
  `GET /auth/me`. Unconfigured provider → honest `503 oauth_not_configured`,
  never a fake login.
- **Core APIs** per `docs/API_CONTRACT.md`: `GET /startups` (new / hottest /
  needs_attacks, cursor pagination), `POST /startups` (give-to-get enforced
  server-side — the contract requires it on this endpoint), `GET
  /startups/{id}` (attacks + updates, HP derived from useful votes),
  `POST /startups/{id}/attacks`, `GET /health`. Basic per-user rate limits
  (attacks 10/h, submissions 3/day, in-memory/single-instance).
- **Step 4 endpoints** (vote, updates, reports, admin) return honest
  `501 not_implemented` — present in the contract, not half-faked.
- **Docker**: `docker-compose.yml` runs frontend + backend + Postgres with
  healthchecks; optional SAMPLE seed behind a compose profile (dev only).

**Mock vs real — read this:** the *frontend* is still sample data (banner in
the app, mock user switcher, nothing saved) until Step 4 wires it to the API.
The *backend* is real code against real Postgres, verified locally against
PostgreSQL 16 (migrations, seed, feed sorts, HP=95 derivation, 401/403/422/
give-to-get/own-attack flows, OAuth redirect shapes with dummy creds).
**Docker itself was not available in the build VM, so `docker compose up`
has NOT been run yet** — compose/Dockerfiles are written and YAML-checked
only. Real OAuth login is unverified until Daksh provides Google/GitHub
OAuth app credentials (setup below).

Roadmap (one step at a time, Research Supervisor review gates each step):

1. **Frontend A** — design system, Arena feed, Startup page, mock data, API contract. ✅
2. **Frontend B** — Submit flow, login screens, profile, share card, mobile view. ✅
3. **Backend A** — Rust + Axum + SQLx + PostgreSQL, migrations, auth, startup/attack APIs, Docker. ← *you are here*
4. Backend B — voting, HP, give-to-get UI wiring, moderation, connect frontend, deploy (free tiers).
5. Testing — unit, API, end-to-end, security checks, bug fixes.

Supervisor reviews live in `docs/STEP*_REVIEW.md`; unapproved ideas in `BACKLOG.md`.

## Run it (Step 3)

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

### Frontend only (mock UI, as in Step 2)

```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173
npm run build               # tsc + vite build
```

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
├── docs/
│   ├── PRD.md                 # Daksh's PRD v1 (22 Dec 2026)
│   ├── API_CONTRACT.md        # full API contract (written in Step 1)
│   ├── STEP1_REVIEW.md        # Research Supervisor review of Step 1
│   ├── STEP2_REVIEW.md        # Research Supervisor review of Step 2
│   └── STEP3_REVIEW.md        # Research Supervisor review of Step 3
├── backend/                   # Rust + Axum + SQLx
│   ├── Cargo.toml
│   ├── Dockerfile             # multi-stage, non-root
│   ├── .env.example
│   ├── migrations/            # SQLx migrations (run at boot)
│   ├── seed/dev_seed.sql      # SAMPLE dev data, manual/profile only
│   └── src/
│       ├── main.rs            # router, CORS, security headers
│       ├── config.rs          # env config, fail-fast
│       ├── auth.rs            # OAuth, sessions, CSRF
│       ├── routes.rs          # feed/startups/attacks, rate limits
│       ├── models.rs          # contract response shapes + SQL
│       ├── validation.rs      # contract limits + unit tests
│       └── error.rs           # contract error envelope
└── frontend/                  # React + TypeScript + Vite
    ├── index.html
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    ├── .env.example
    └── src/
        ├── main.tsx
        ├── App.tsx            # layout, hash routing, mock-user state
        ├── types.ts           # API types — mirror of docs/API_CONTRACT.md
        ├── validation.ts      # client validation mirroring contract limits
        ├── styles.css         # design system
        ├── data/
        │   └── mock.ts        # SAMPLE data only (fictional, example.com)
        └── components/
            ├── ArenaFeed.tsx  # hero, Boss of the Day, tabs, feed grid
            ├── StartupPage.tsx# startup detail, attacks, comeback arc, share
            ├── SubmitPage.tsx # submit form, give-to-get gate, live preview
            ├── LoginPage.tsx  # OAuth screen (mock, Step 3 wires it)
            ├── ProfilePage.tsx# sensei/challenger profile (derived stats)
            ├── ShareCard.tsx  # manga share card modal + SVG download
            ├── MockUserSwitcher.tsx # labelled preview-state switcher
            ├── Avatar.tsx     # original SVG avatar
            ├── StartupCard.tsx
            ├── HpBar.tsx
            └── CatSensei.tsx  # original mascot, inline SVG

## Stack (full build)

React + TypeScript + Vite · Rust + Axum + SQLx · PostgreSQL · Docker /
docker compose · free tiers only (Cloudflare Pages, Render, Neon — limits to
be re-confirmed before deploying in Step 4).

Arena rule, everywhere: **roast the product, not the person.**
