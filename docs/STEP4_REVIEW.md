# Research Supervisor Review — Step 4 (Backend B + connect frontend + deploy prep)

Reviewer role: strict, separate reviewer. No praise. Scope checked against
`docs/PRD.md` Step 4 done criteria: *frontend uses real APIs; app is live
on free hosting* — and `docs/API_CONTRACT.md` as law.

**Deploy criterion: NOT met, by blocker, not by code.** Live deploy needs
Daksh's Neon/Render/Cloudflare accounts and Google/GitHub OAuth apps; no
credentials exist and none were created. What shipped instead is
everything up to one-click: `render.yaml`, Pages config/headers, and
`docs/DEPLOY.md` click-by-click with env table and smoke checklist.
Code readiness is judged separately below; do not read PASS as "live".

**Verification actually performed:** `cargo build`, `cargo test` 6/6,
`cargo clippy --all-targets` clean, `cargo fmt`. Backend run against real
local **PostgreSQL 16** (fresh DB, migrations incl. new
`admin_audit_log`, SAMPLE seed + admin/voter fixtures, DB-inserted
sessions): **55/55 scripted HTTP checks passed**, twice (before and after
the fix round), plus re-resolve-closed-report → 409. Covered: vote
toggle/idempotent/funny-vs-useful/own-vote 403/no-CSRF 403/unauth 401/
bad-kind 422/ghost 404; HP 95→90 exactly at 3rd Useful, back to 95 on
toggle-off; owner-only comeback updates (201/403/422); attack create +
own-startup 403; reports (201, duplicate 409, ghost 404, self 403,
reason 422); admin (non-admin 403, unauth 401, queue labels, hide/unhide
attack + startup, hidden excluded from feed/detail/profile, HP recompute
on hide, Boss single-invariant + hidden-Boss 422, waiver + waived submit
201, give-to-get 403, resolve, audit log contents); profile shape/stats/
startup_name/404; feed `boss` field + cursor pagination; CORS allow/deny;
logout → me 401. Frontend `npm run build` clean (tsc + vite, JS ~206 kB /
gzip ~63 kB); `vite preview` HTTP 200 with API base baked in, zero
sample-data strings in the bundle.
**Not verified:** visual/browser rendering, true UI end-to-end flows (no
browser in VM — Step 5), `docker compose up` (still no Docker in VM),
real OAuth login, live deploy, Render/Neon/Pages behaviour, rate-limit
exhaustion paths for vote/report/update (same in-memory mechanism as
Step 3's tested limits; not re-exhausted here).

## Round 1 — 23 Dec 2026

### 1. Quality score: 6.5/10

Reasons: every Step 4 endpoint is real and contract-shaped (no 501s left
anywhere), HP/give-to-get/moderation invariants are enforced server-side
and proven against Postgres, mock data and the fake user switcher are
deleted rather than flagged-off, and the cross-site CSRF trap from Step 3
is actually solved (token via `/auth/me` JSON into memory). Docked for:
deploy criterion unmet (blocker, but unmet), the three fixable defects
below, audit writes not transactional with the admin action, in-memory
rate limits, and zero browser-level verification of a large new UI
surface (admin screen, composers, optimistic voting).

### 2. Bugs, security risks, missing PRD items

1. **Optimistic vote double-click race.** Two toggles in flight on one
   attack could interleave snapshot/rollback and leave counts wrong until
   reload. Buttons were not disabled while a vote was pending.
2. **Admin load-more swallowed errors.** Unhandled promise rejection —
   a failed page fetch looked like "nothing happened". Admin notice also
   rendered at page top while the action was far below (invisible result).
3. **Closed reports could be re-resolved** via API (status flip-flop,
   audit noise). UI hid the buttons; API must enforce, not the UI.
4. **Audit log is not transactional with the action.** Action commits,
   then audit insert runs; a DB failure between them returns 500 for an
   action that actually happened, unaudited. Rare, real. Step 5 should
   wrap admin mutations + audit in one transaction.
5. **Vote abuse surface:** one vote per account per kind is enforced, but
   accounts are free (OAuth) — sybil voting to drain HP is only bounded
   by the 60/h per-account limit. No account-age/reputation weighting in
   MVP (PRD rankings are "later"); flag for launch monitoring, not a
   code defect against the PRD.
6. **Report spam:** 10/h per user + duplicate-open 409 + self-report 403
   bound it; a coordinated group can still flood the queue. No auto-hide
   on report count (correctly — that would be a brigading weapon).
7. **CSRF token in `/auth/me` JSON:** necessary cross-site (JS cannot
   read the backend-domain cookie). Exposure requires XSS or the strict
   CORS origin; no `dangerouslySetInnerHTML` anywhere, React escapes
   user text, token is memory-only and derived from the session hash +
   server secret (DB leak alone cannot forge it). Acceptable; CSP header
   still missing on Pages (`_headers` has nosniff/referrer/frame only) —
   add a tested CSP in Step 5 security pass.
8. **Screenshot/avatar URLs** render as external images: viewer IP leaks
   to the founder's host, tracking pixels and oversized images are
   possible. Mitigated (http/https re-check, `referrerPolicy=no-referrer`,
   lazy load, error fallback), not eliminated. Submit preview loads the
   typed screenshot URL live. Documented in code; proxying is post-MVP.
9. **Profile stats inconsistency:** `attacks_given` counts attacks on
   hidden startups; the attacks list and vote totals exclude them. Minor
   number mismatch possible after moderation. Align in Step 5.
10. **Admin authz** is enforced per-endpoint server-side (403/401
    verified), CSRF on every admin POST, audit on every mutation.
    Boss transaction + partial unique index hold the single-Boss rule.
    Hidden content: feed/detail/counts/HP/profile exclusions verified;
    admin detail exposes `hidden` flags only to admins.
11. Rate limits remain per-process memory (reset on restart/sleep-wake;
    Render free sleep makes resets frequent). Documented; Step 5 item.

Missing vs PRD Step 4: **live hosting** (blocked on Daksh — see top).
Everything else in scope is present: voting, HP, give-to-get UI+API,
moderation, frontend on real APIs. Contract additions made in Step 4 are
flagged inline in `docs/API_CONTRACT.md` (profile endpoint, unhide,
admin startups/audit-log, feed `boss`, `/auth/me` csrf_token, self-report
403, updates rate limit) — not silent scope creep, but Daksh should
ratify them.

### 3. UX problems a first-time Gen Z user would hit

- Cold start: first load after idle shows "waking the arena" — honest,
  but if Render+Neon both wake slowly it can still feel broken; the copy
  sets expectation, nothing more can be done on free tier.
- Voting requires login; buttons are disabled with a note instead of a
  tap-to-login prompt. A first-timer tapping Funny gets no journey.
- Report form expands inline and pushes content; on mobile it is a long
  detour from the roast they were reading.
- Attack composer has no draft autosave (Step 3 backlog idea) — a login
  redirect or accidental navigation loses a 500-char power-up.
- Admin screen is functional but dense; notice-at-top fixed in round 2,
  still no per-row confirmation state beyond reload.
- Empty arena (fresh deploy) depends on Daksh seeding the first real
  startups himself; empty-state copy helps, cold-start supply is a
  launch problem, not a code problem.

### 4. Three product ideas (unapproved → BACKLOG.md)

1. **"Re-roast me" button after a comeback arc** — challenger posts an
   update and can flag the startup for a fresh round; senseis who
   attacked before get it surfaced. Benefit (guess): comeback arcs get
   verified instead of ignored, feeding the PRD comeback metric.
   Effort S (flag + feed badge + query). Test: % of comeback updates
   followed by a new attack within 7 days, with vs without the flag.
2. **HP-drop share prompt** — when a vote crosses the 3-Useful threshold,
   the voter is offered the share card immediately ("you just drained
   5 HP — post it"). Benefit (guess): the most dramatic moment becomes
   the share moment. Effort S (vote response already returns HP; detect
   the drop client-side). Test: share-card opens per HP-drop event.
3. **First-attack in-app notification for challengers** — simple inbox
   row when a startup gets its first attack / hits 3 attacks. Benefit
   (guess): founders return to read feedback instead of forgetting the
   submission, feeding comeback arcs. Effort M (notifications table +
   header badge; no email/push). Test: founder return rate within 48h
   of first attack, before/after.

All benefits are guesses; no research claims are made.

### 5. Verdict: FIX

Fix #1 (vote pending guard), #2 (admin load-more errors + notice
visibility), #3 (resolve open-only → 409). #4/#7/#9 are Step 5 items,
recorded, not blockers. Deploy remains blocked on Daksh regardless.

## Round 2 — 23 Dec 2026 (after fixes)

Fixes applied: per-attack vote-pending guard (buttons disabled while a
toggle is in flight, rollback unchanged); admin load-more catches errors
into the notice, admin actions scroll the notice into view;
`POST /admin/reports/{id}/resolve` only resolves `open` reports —
already-resolved → `409 conflict`, unknown → `404` (verified live).
Rebuilt: cargo build/test 6/6/clippy/fmt clean; frontend build clean;
full 55-check HTTP suite re-run green on a fresh database.

### Score: 7.5/10 — Verdict: PASS (code readiness)

The Step 4 **code** scope is complete and verified against real
Postgres. The PRD done-criterion "app is live on free hosting" is
**unmet pending Daksh**: Neon + Render + Cloudflare accounts, Google/
GitHub OAuth apps, env values per `docs/DEPLOY.md`, first-admin SQL,
and the post-deploy smoke checklist. Remaining known issues
(non-blocking, owned by Step 5 / launch): no browser/E2E verification,
docker compose never run, real OAuth unverified, audit-not-transactional,
in-memory rate limits, no CSP yet, profile stats edge inconsistency,
sybil-vote exposure, screenshot-URL privacy tradeoff, "RoastArena" name
availability still unchecked.
