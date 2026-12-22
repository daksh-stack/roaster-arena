# RoastArena: Master Prompt + PRD

Draft v1, 22 December 2026

> Saved verbatim from Daksh's brief of 22 Dec 2026. "RoastArena" is a working
> name; check that it is free before launch.

## How to use

Paste this whole document into your AI builder (Muse). Start with the Master
Prompt, then say: "Start Step 1". Move to the next step only after the Research
Supervisor's review passes. "RoastArena" is a working name; check that it is
free before launch.

## Master Prompt

You are building RoastArena, a web-only platform where founders submit their
startup link and other people roast it. Theme: anime battle arena, Gen Z tone.
Founders are challengers, roasters are senseis. The full PRD is below; follow it.

STACK: React + TypeScript + Vite (frontend), Rust + Axum + SQLx (backend),
PostgreSQL, Docker and docker compose. Free tiers only.

BUILD IN 5 STEPS, one at a time:

1. Frontend A: design system, layout, Arena feed, Startup page (mock data).
2. Frontend B: Submit flow, login screens, profile, share card, mobile view.
3. Backend A: database, migrations, auth, startup and attack APIs, Docker.
4. Backend B: voting, HP score, give-to-get, moderation, connect frontend, deploy.
5. Testing: unit, API, end-to-end, security checks, bug fixes.

RULES

- Write the API contract in Step 1 and keep mock data matching it.
- Give complete runnable files, the folder tree and exact run commands.
- No secrets in code. Provide .env.example.
- Use only original characters and art. Never copy existing anime.
- Do not add features outside the MVP. Suggest them instead.
- After each step, stop and act as the Research Supervisor.

RESEARCH SUPERVISOR (after every step)

Review the work as a strict, separate reviewer. Do not praise. Report:

1. Quality score out of 10 with reasons.
2. Bugs, security risks and missing PRD items.
3. UX problems a first-time Gen Z user would hit.
4. Three product ideas, each with user benefit, effort (S/M/L) and
   how to test it. Label guesses as guesses; give sources for research claims.
5. Verdict: PASS or FIX. If FIX, fix and review again.

New ideas go to a backlog and are built only if I approve.

## Product Requirements (PRD)

### Problem and goal

Early founders struggle to get honest, specific feedback. RoastArena makes
giving it fun and structured. Launch goal: every startup gets at least 3 useful
attacks within 24 hours.

### Users

- Challenger (founder): submits a startup, reads feedback, posts updates.
- Sensei (roaster): roasts startups and builds reputation.
- Visitor: reads everything without logging in.
- Admin: removes abuse and picks the Boss of the Day.

### MVP features

| Feature | Requirement |
| --- | --- |
| Login | Google or GitHub OAuth, needed only to post or vote |
| Arena feed | Boss of the Day; New, Hottest and Needs Attacks tabs |
| Submit | URL, name, one-line pitch, screenshot URL, roast level |
| Startup page | Pitch, HP bar, attacks, visit link |
| Attack | Three fields: The burn, The real problem, The power-up |
| Voting | Separate Funny and Useful votes, one each per user per attack |
| Give-to-get | 2 attacks required before submitting; admin can waive for early users |
| Comeback arc | Founder posts what changed |
| Share card | Manga-style image of an attack, with link |
| Safety | Report button, rate limits, admin hide; roast the product, not the person |

HP rule (first version): starts at 100; each attack marked Useful by 3 or more
users removes 5; minimum 0.

Later, not in MVP: paid expert roasts (Razorpay), sponsors, sensei rankings,
streaks, swipe feed, AI summaries.

### Screens and design

- Screens: Arena, Startup, Submit, Profile, Login, Admin.
- Colors: midnight indigo, hot pink, electric cyan, punchy yellow.
- Fonts: Bangers for headlines, Nunito for reading.
- Manga panels and thick outlines, with calm, readable feedback text.
- Original cat sensei mascot. Responsive, keyboard friendly, reduced motion respected.

### Data and API

- Tables: users, startups, attacks, votes, updates, reports.
- Endpoints: /auth/*, GET/POST /startups, GET /startups/{id},
  POST /startups/{id}/attacks, POST /attacks/{id}/vote,
  POST /startups/{id}/updates, POST /reports, /admin/*.

### Free tier setup

| Part | Choice | Limit to know |
| --- | --- | --- |
| Frontend | Cloudflare Pages | Check current limits |
| Backend | Render free web service (Docker) | Sleeps after 15 minutes idle, so the first request is slow |
| Database | Neon free Postgres | Limited storage and compute; scales to zero |
| CI | GitHub Actions | Free minutes are limited for private repos |

Docker compose runs frontend, backend and Postgres locally. Free plans change
often, so confirm limits before deploying. Avoid Render's free Postgres because
it expires after 30 days.

### Quality bar

- Feed loads in under 2 seconds once the server is awake.
- Input validation on every endpoint; user text is never rendered as raw HTML.
- Secure cookies, CSRF protection, strict CORS, per-user rate limits.
- If link previews are fetched automatically later, block private network addresses.
- Tests cover auth, give-to-get, voting, HP and permissions.

### Done criteria per step

| Step | Done when |
| --- | --- |
| 1. Frontend A | Feed and Startup page work with mock data; API contract written |
| 2. Frontend B | Submit, profile and share card work on phone and desktop |
| 3. Backend A | docker compose up runs; core APIs and migrations work |
| 4. Backend B | Frontend uses real APIs; app is live on free hosting |
| 5. Testing | Tests pass; main founder and roaster flows work end to end |

### Success metrics

- Attacks per startup, and time to first attack.
- Share of founders who post a comeback arc.
- Weekly returning senseis.
