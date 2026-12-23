# Research Supervisor Review — Step 5 (Testing + bug fixes) — FINAL

Reviewer role: strict, separate reviewer. No praise. Scope checked against
`docs/PRD.md` Step 5 done criteria: *tests pass; main founder and roaster
flows work end to end* — plus the PRD quality bar and the Step 4 review's
remaining-issues list.

**Deploy is judged separately and is NOT done.** Live hosting (Step 4
criterion) remains blocked on Daksh: Neon + Render + Cloudflare accounts,
Google/GitHub OAuth apps, env values per `docs/DEPLOY.md`. Nothing in
this review should be read as "live" or "launch-ready". The verdict
below is for **code completeness against the PRD MVP**.

## Verification actually performed (23 Dec 2026)

- Backend: `cargo fmt --check` clean, `cargo clippy --all-targets
  -D warnings` clean, `cargo test` against real local **PostgreSQL
  16.16**: **19/19 unit tests** (validation incl. unicode/boundaries,
  HP rule, handles, CSRF derivation, cookie parsing, cursor round-trip
  + garbage, rate-limit exhaustion) and **12/12 API integration tests**
  (`backend/tests/api.rs`, router driven in-process against the real DB,
  session fixtures inserted as rows). Integration coverage: auth-required
  401s, bogus session, `/auth/me` shape, CSRF missing/wrong 403, logout
  invalidation + cookie clearing, give-to-get locked/1-attack/unlocked/
  waived, own-startup attack 403, validation field errors (startup/
  attack/vote/report/tab/cursor/malformed JSON), voting uniqueness +
  idempotent toggle + Funny/Useful independence + own-vote 403 + ghost
  404, HP crossing 100→95 at 3rd Useful and back on toggle-off,
  owner-only updates, non-admin 403s, hidden exclusion (feed/detail/
  profile) + admin visibility, profile-stats regression, reports
  duplicate 409/self 403/ghost 404/resolve/re-resolve 409/re-report
  after resolve, Boss single-invariant + hidden-Boss 422 + hide-clears-
  Boss, feed tab ordering + cursor pagination without overlap, CORS
  allowed/evil origin, security headers, error-envelope shape, attack
  rate-limit exhaustion (11th → 429 + Retry-After), OAuth
  not-configured 503 / unknown provider 404, audit-log contents.
  This supersedes Step 4's ad-hoc 55 curl checks with repeatable tests.
  (One mid-run rerun also passed 12/12 on an embedded Postgres 19 after
  the VM temporarily lost its system Postgres; the recorded numbers are
  the PG16 run.)
- E2E: `scripts/e2e_flow.py` against the **running backend binary** +
  PG16, **19/19 checks**: health, host submits ×2, founder locked by
  give-to-get, founder attacks ×2, founder submits (HP 100), sensei
  attacks, feed/detail visibility, 3 Useful votes → HP 95, comeback
  update, report → admin queue → hide → HP recomputed 100 + attack
  excluded, audit log entry, profile stats consistent. Sessions are DB
  fixtures (real OAuth impossible without credentials) — labelled in
  the script. **Browser/UI E2E was not done and is not claimed**: no
  browser exists in the build VM, Playwright was not installed.
- Frontend: Vitest **19/19** (`validation.ts` incl. URL attack strings,
  `errorMessage` mapping, `giveToGetMet`, HP clamp/tone, share-card
  text + SVG XML-escaping). `npm run build` (tsc + vite) clean,
  JS 206 kB / gzip 63 kB; CSP present in `dist/_headers`.
- Feed latency spot-check (debug build, local, tiny dataset): ~5 ms
  warm. That says nothing about Render/Neon cold or scaled behaviour;
  the PRD's <2 s bar is unproven in production conditions.
- Security checks: secret-pattern grep clean (only labelled dummy
  test/CI/compose-dev credentials; no `.env` files in tree);
  `dangerouslySetInnerHTML`/`innerHTML`/`eval` absent; all SQL
  parameterized (string-format SQL concatenates only constant SELECT
  fragments; live SQLi strings in handle/tab params returned clean
  404/422); stored `<script>` startup name round-trips as inert JSON
  (React escaping + tested SVG escaping are the render-side defence);
  security headers verified live (`nosniff`, referrer-policy,
  `no-store`); strict single-origin CORS with credentials (evil origin
  never granted); session cookie HttpOnly/SameSite, Secure on https
  config, CSRF on every mutation, per-user rate limits; **no
  server-side fetching of user-supplied URLs** — screenshot/avatar load
  client-side only, the only outbound server calls are the four fixed
  OAuth provider endpoints, so the PRD SSRF clause has no surface yet;
  error envelope leaks no internals (asserted in tests).
- Dependency audits: **not run** — `npm audit` is blocked by the build
  VM's registry policy (403 policy_denied) and `cargo audit` is not
  installed there. CI runs `npm audit --audit-level=high` report-only.
  Do not read this review as an audit pass.
- CI: `.github/workflows/ci.yml` added (frontend test+build; backend
  fmt/clippy/build/test with Postgres 16 service; E2E script against
  the binary). YAML parses. **It has never run** — first push is its
  first execution; treat a red first run as likely, not shocking.

## Bugs fixed in Step 5

1. **Audit log transactional with the admin action** (Step 4 #4): all
   six admin mutations (resolve, hide/unhide startup, hide/unhide
   attack, Boss, waiver) now commit/roll back together with their
   `admin_audit_log` row.
2. **Profile stats inconsistency** (Step 4 #9): `attacks_given` now
   uses the same visibility rule as the profile attack list and vote
   totals (non-hidden attack on non-hidden startup). Give-to-get credit
   deliberately unchanged — a sensei keeps submit credit if a startup
   they attacked is later hidden. Regression-tested both ways.
3. **CSP header added** (Step 4 #7): Pages `_headers` + nginx.
   Scripts `'self'` only; `'unsafe-inline'` styles-only (React style
   attributes + Google Fonts); img-src allows external screenshot/
   avatar hosts by design; `connect-src https:` is knowingly broad
   until the Render origin exists — tightening step added to
   `docs/DEPLOY.md` smoke checklist. Build verified; **not**
   browser-verified, so a CSP breakage would only show on first deploy
   smoke test.
4. **E2E script psql parsing**: `-q` added so the `INSERT 0 1` command
   tag cannot pollute `RETURNING` output (found by running it).
5. README `<redacted>` artifact in the backend run commands removed;
   status section rewritten to the honest Step 5 state table.

Refactor (no behaviour change): router construction moved to
`backend/src/lib.rs` so integration tests drive the real app;
`shareText`/`shareCardSvg`/`clampHp`/`hpTone` made pure/exported for
unit tests.

## 1. Overall product score: 7.5/10 (code completeness)

Per-step recap: Step 1 Frontend A 7.5 PASS · Step 2 Frontend B 7.5
PASS · Step 3 Backend A 7.5 PASS · Step 4 Backend B 7.5 PASS (code
readiness; deploy blocked) · Step 5 Testing — this review.

Reasons for the score: the full PRD MVP is implemented end-to-end in
code with server-side enforcement of every rule that matters
(give-to-get, voting uniqueness, HP derivation, moderation, Boss
invariant), and Step 5 replaced ad-hoc verification with repeatable
tests at three levels (unit, API integration on real Postgres, E2E
flow) that a future change can actually regress against. Docked for:
zero browser-level verification of the entire UI across five steps,
OAuth never exercised against a real provider, `docker compose up`
never run, CI never run, dependency audits never run, in-memory rate
limits that reset on Render sleep/wake, and the sybil-voting exposure
below. The code is complete; the *evidence* about production behaviour
is thin, and the score reflects that.

## 2. Bugs / security risks / missing items remaining

1. **No browser verification, ever.** Layout, mobile view, share-card
   modal, admin screen, optimistic voting, CSP — all code-level only.
   First real browser session is Daksh's deploy smoke test. This is
   the single largest unknown.
2. **Real OAuth unverified.** Start/callback/upsert/session-creation
   code paths have never run against Google/GitHub. The 503/404 paths
   are tested; the success path is not. Expect at least one fix round
   at deploy (redirect URI, cookie SameSite=None behaviour, avatar
   URL shapes are the usual suspects).
3. **Sybil voting** (Step 4 #5, unchanged): free OAuth accounts +
   60 votes/h/account bound HP draining only loosely. No account-age
   or reputation weighting (PRD puts rankings in "later"). Launch
   monitoring item, not a PRD defect.
4. **In-memory rate limits** reset on restart/sleep; Render free tier
   sleeps after 15 min idle, so limits are soft in production.
   Documented since Step 3; still true.
5. **Screenshot/avatar URL privacy** (Step 4 #8, unchanged): viewer IP
   leaks to founder-chosen hosts; tracking pixels possible. Mitigated
   (scheme re-check, `referrerPolicy=no-referrer`, lazy, fallback),
   not eliminated. CSP img-src necessarily allows these hosts.
6. **CSP connect-src broad** until deploy-time tightening (above).
7. **CSRF token in `/auth/me` JSON** (Step 4 #7): acceptable design
   given cross-site hosting + strict CORS + no raw-HTML rendering;
   CSP now reduces the XSS leg. Residual risk accepted, not zero.
8. **Feed performance at scale unproven**: derived HP/counts are
   correlated subqueries per row. Fine at launch scale; the Hottest
   tab recomputes hot_score in the WHERE clause. No load test exists.
9. **`docker compose up` unproven** (Step 3 criterion, still): no
   Docker in the build VM across all five steps. Compose file,
   Dockerfiles and seed profile are written, never executed.
10. **Name availability unchecked**: "RoastArena" domain/trademark/
    handles — pre-launch, Daksh's call.
11. Report queue has no auto-hide (deliberate — brigading weapon) and
    no admin notification; abuse response time depends on Daksh
    checking `#/admin`. Operational, not code.

### MVP checklist (PRD feature → state → evidence)

| Feature | State | Evidence |
| --- | --- | --- |
| Login (Google/GitHub OAuth, only to post/vote) | Partial | Code complete; visitor reads verified; OAuth success path unverified (no creds), 503 path tested |
| Arena feed (Boss, New/Hottest/Needs Attacks) | Done | Integration test: ordering, filter, pagination, Boss payload |
| Submit (URL/name/pitch/screenshot/roast level) | Done | Validation + give-to-get integration tests; UI unbrowsered |
| Startup page (pitch, HP bar, attacks, visit link) | Done | Detail integration tests; HP crossing tested |
| Attack (burn/problem/power-up) | Done | Create + validation + own-startup 403 tested |
| Voting (Funny/Useful separate, one each) | Done | Uniqueness/toggle/independence/own-vote tested |
| Give-to-get (2 attacks, admin waiver) | Done | Locked/unlocked/waived tested end-to-end |
| Comeback arc | Done | Owner-only 201/403 tested; E2E flow |
| Share card (manga image + link) | Done (SVG) | SVG generation + escaping unit-tested; PNG is backlog; modal unbrowsered |
| Safety (report, rate limits, admin hide) | Done | Report lifecycle, 429 exhaustion, hide exclusion tested |
| HP rule (100, −5 @ 3+ Useful, min 0) | Done | Unit + integration crossing both directions |
| Screens (Arena/Startup/Submit/Profile/Login/Admin) | Done in code | All exist; none browser-verified |
| Design (colours/fonts/manga/cat mascot/responsive/keyboard/reduced-motion) | Done in code | Code-level only since Step 1 |
| Tables + endpoints per PRD | Done | Migrations + contract; extra admin/profile endpoints flagged in contract |
| Free-tier deploy (Pages/Render/Neon) | **Missing — blocked** | Prep + DEPLOY.md done; needs Daksh's accounts |
| CI (GitHub Actions) | Partial | Workflow written + YAML-valid; never run |
| Quality bar: validation, no raw HTML, secure cookies, CSRF, strict CORS, rate limits | Done | Tested/grepped as above |
| Quality bar: feed < 2 s awake | Unproven in prod | ~5 ms local debug, tiny data |
| Quality bar: tests cover auth/give-to-get/voting/HP/permissions | Done | 19 unit + 12 integration + 19 frontend + 19 E2E checks |

## 3. UX problems a first-time Gen Z user would hit

- Cold start: Render + Neon wake-up on first load; "waking the arena"
  copy sets expectation but a 30–60 s first paint still reads as broken
  to a first-timer. Nothing more is available on free tiers.
- Voting while logged out: disabled buttons with a note, no
  tap-to-login journey (Step 4 item, still open).
- Give-to-get wall: a founder arriving from a share link who wants to
  submit immediately must first write 2 quality attacks. That is the
  PRD's design, but expect drop-off; the waiver path is admin-manual.
- Attack composer has no draft autosave; accidental navigation loses
  up to 500 chars (backlog idea since Step 3).
- Empty-arena cold start: launch supply depends on Daksh seeding real
  startups and recruiting senseis himself; empty states help, they do
  not create content.
- Share card downloads SVG, which WhatsApp/Instagram do not unfurl;
  copy-text works, the image mostly does not travel (backlog: PNG+OG).
- Report flow expands inline and pushes content on mobile (Step 4).

## 4. Three launch ideas (unapproved → BACKLOG.md)

1. **Starving-startup admin queue** — startups by age with <3 attacks,
   oldest first, so the 24h/3-attacks launch goal is operable.
   Benefit (guess): Daksh can rescue starving startups manually.
   Effort S. Test: % reaching 3 attacks within 24h, before/after.
2. **PNG share card + per-startup OG tags** — rasterize the card and
   unfurl shared links with the roast. Benefit (guess): shares render
   in WhatsApp/X/Discord previews. Effort M. Test: share-link CTR.
3. **Founding sensei invite wave** — invite codes, waived give-to-get,
   founding badge for first ~20 senseis. Benefit (guess): attack
   supply exists before founder demand arrives. Effort M.
   Test: attacks/startup in week 1 vs open-launch baseline.

All benefits are guesses; no research claims are made.

## 5. Verdict: PASS (code completeness) — deploy explicitly separate

Step 5 done criteria are met: tests pass at unit/API/frontend/E2E
levels with exact counts above, and the main founder + roaster flows
work end to end at API level against real Postgres. Step 4's fixable
remainders (transactional audit, profile stats, CSP) are done and
regression-tested. No FIX round required for code.

**Launch blockers, all Daksh-side or first-deploy discoveries:**
Neon/Render/Cloudflare accounts + OAuth apps + env per DEPLOY.md;
first CI run green; deploy smoke checklist incl. CSP tightening and
real OAuth login; name availability check; first-admin SQL; seeding
the arena. Until those happen this is a complete, tested codebase —
not a live product.
