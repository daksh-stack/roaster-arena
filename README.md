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

## Status: Step 2 of 5 (Frontend B)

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

**Mock vs real — read this:** everything in the UI is **sample data**
(fictional startups/people/votes, `example.com` links, CSS placeholder panels
instead of screenshots), labelled with a banner in the app. The "mock preview
as" switcher is NOT a login — real Google/GitHub OAuth is Step 3. Submit,
votes and share links are mock/local only; nothing is saved or sent. Report
is disabled until Step 4; the attack composer is deliberately not faked.
There is no backend yet.

Roadmap (one step at a time, Research Supervisor review gates each step):

1. **Frontend A** — design system, Arena feed, Startup page, mock data, API contract. ✅
2. **Frontend B** — Submit flow, login screens, profile, share card, mobile view. ← *you are here*
3. Backend A — Rust + Axum + SQLx + PostgreSQL, migrations, auth, startup/attack APIs, Docker.
4. Backend B — voting, HP, give-to-get, moderation, connect frontend, deploy (free tiers).
5. Testing — unit, API, end-to-end, security checks, bug fixes.

Supervisor reviews live in `docs/STEP*_REVIEW.md`; unapproved ideas in `BACKLOG.md`.

## Run it (Step 2)

Requires Node.js 18+ and npm.

```bash
cd frontend
npm install
npm run dev        # dev server, http://localhost:5173
```

Production build + local preview:

```bash
cd frontend
npm run build      # tsc type-check + vite build → frontend/dist/
npm run preview    # serve the built app locally
```

No environment variables are needed for Step 2 (the mock UI calls no API).
`.env.example` documents `VITE_API_BASE_URL` for Step 4 and backend variable
names for Step 3+. Never commit real secrets.

## Folder tree

```
roastarena/
├── README.md                  # this file
├── BACKLOG.md                 # supervisor ideas — unapproved, not built
├── .env.example               # variable names only, no secrets
├── docs/
│   ├── PRD.md                 # Daksh's PRD v1 (22 Dec 2026)
│   ├── API_CONTRACT.md        # full API contract (written in Step 1)
│   ├── STEP1_REVIEW.md        # Research Supervisor review of Step 1
│   └── STEP2_REVIEW.md        # Research Supervisor review of Step 2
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
