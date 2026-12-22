# Research Supervisor Review — Step 3 (Backend A)

Reviewer role: strict, separate reviewer. No praise. Scope checked against
`docs/PRD.md` Step 3 done criteria: *docker compose up runs; core APIs and
migrations work* — and `docs/API_CONTRACT.md` as law.

**Verification actually performed:** Rust toolchain installed in-VM
(cargo/rustc 1.100.1); `cargo build` pass, `cargo test` 5/5 pass,
`cargo clippy --all-targets` clean after fixes, `cargo fmt` applied.
**Docker is NOT installed in this VM** — `docker compose up` was **not run**;
compose YAML parses, Dockerfiles are unbuilt. Instead the backend binary was
run against a real local **PostgreSQL 16.16**: migrations applied at boot,
SAMPLE seed loaded, and curl-smoked: health 200, empty+seeded feed, all three
tab sorts, cursor pagination (limit=1 → next page), detail with HP derived
95 (3 useful votes), 404 shape, `/auth/me` 401, unconfigured OAuth 503,
bad provider 404, vote 501, unknown route 404 JSON, CORS allow-origin exactly
the frontend origin (evil origin gets no matching allow-origin), session
auth via DB-inserted session (me 200), missing CSRF 403, give-to-get 403
(1 of 2), validation 422 with field map, waived submit 201, own-attack 403,
attack 201, unauthenticated attack 401, logout 204 → me 401, OAuth callback
bad-state → frontend error redirect, Google/GitHub authorize redirect shapes
with dummy creds (state + Google PKCE challenge present), config fail-fast
(short SESSION_SECRET → exit 2). Frontend `npm run build` still passes.
**Not verified:** docker compose, real Google/GitHub login (no credentials),
production cookie behaviour cross-site, load/performance.

## Round 1 — 23 Dec 2026

### 1. Quality score: 6.5/10

Reasons: contract implemented faithfully where implemented (shapes, error
envelope, limits, sorts, HP rule, give-to-get, own-attack ban all verified
live against Postgres, not just compiled); auth is real (state, PKCE,
hashed DB sessions, CSRF double-submit, no fake login path); Step 4
endpoints are honest 501s. Docked for: compose unverified (a Step 3 done
criterion, even if the VM is the cause), the SameSite cross-site trap below
that would have silently broken Step 4 prod login, in-memory rate limits,
correlated-subquery feed, and only 5 unit tests (no API integration tests —
Step 5 per PRD, but auth/session logic is exactly where they pay).

### 2. Bugs, security risks, missing PRD items

1. **SameSite=Lax session cookie breaks cross-site prod.** Planned hosting
   (Cloudflare Pages frontend + Render backend) is cross-site; browsers will
   not send a Lax cookie on `fetch()`, so login would appear to succeed and
   every write would 401. Must be configurable (`None; Secure`) before Step 4.
2. **Compose ships dev-default secrets + exposed Postgres port.** Fine for
   local `up`, dangerous if copy-pasted to a VPS. Needs loud labelling
   (present in README; compose comments partial).
3. **Rate limits are per-process memory** — reset on restart, wrong if scaled
   beyond one instance. Acceptable free-tier MVP, must be documented (is, in
   code) and revisited Step 5.
4. **Feed query cost**: HP/counts/hot-score are correlated subqueries per
   row, hottest sort recomputes score; fine at MVP scale, will hurt before
   it helps. No index can fix the derived score; Step 5 should measure.
5. **Google `email_verified` ignored; GitHub private email = null.** No
   account linking exists, so impact is low, but email must never become an
   identity key without verification.
6. **Reports.target_id has no FK** (polymorphic) — Step 4 must validate
   target existence or reports will point at ghosts.
7. **No admin bootstrap path in-app** (SQL UPDATE only, now documented) and
   no audit log table yet (contract promises admin audit-logging — Step 4).
8. **Unsigned pagination cursor** — tampering only moves your own page
   window; no authz impact. Noted, not a vuln.
9. SQL injection: none found — all queries bound parameters; the only
   string-built SQL is static SELECT fragments + fixed tab clauses.
   Validation mirrors contract incl. URL credential/scheme rules; body cap
   64 KB; strict single-origin CORS with credentials; security headers set;
   secrets env-only, fail-fast config. Session tokens 256-bit random,
   HMAC-hashed at rest, constant-time CSRF/state compare.

Missing vs PRD Step 3: docker compose *run* (unverified, see above).
Correctly absent (Step 4, honest 501): voting, updates POST, reports,
admin/moderation, frontend wiring, deploy. Give-to-get enforced early
because the contract's POST /startups spec requires it — flagged in contract
status notes, not a silent scope change.

### 3. UX problems a first-time Gen Z user would hit

- Nothing user-facing changed: frontend is still mock with a fake user
  switcher. If this backend were deployed as-is, users would see sample data
  while a real API sits unused — Step 4 must remove the switcher (Step 2
  review already flagged it as a fake-identity hole once real auth exists;
  real auth now exists).
- Login failure lands on `/?auth_error=1#/login` — the mock login page does
  not read that flag, so a failed OAuth round-trip shows no explanation.
  Step 4 wiring must surface it.
- 501s are developer-honest but user-hostile if any UI path reaches them;
  report/vote buttons must stay disabled until Step 4 endpoints land.
- Cold-start (Render sleep) still unhandled in UI — backlog idea 1.

### 4. Three product ideas (unapproved → BACKLOG.md)

1. **"Waking the arena" cold-start state** — benefit (guess): fewer bounces
   on Render's slow first request. Effort S. Test: bounce on >3s first calls.
2. **Attack draft autosave** — benefit (guess): more completed attacks.
   Effort S. Test: composer completion rate.
3. **Needs-Attacks rescue slot for idle senseis** — benefit (guess): starving
   startups reach 3 attacks in 24h. Effort M. Test: rescue rate >12h cohort.

### 5. Verdict: FIX

Fix SameSite configurability (#1) and compose secret labelling (#2), then
re-review. Docker-unverified is a reported verification limit, not code FIX.

## Round 2 — 23 Dec 2026 (after fixes)

Fixes applied: `COOKIE_SAMESITE=lax|none` config (none requires Secure,
fail-fast otherwise), cookie builder honours it, documented in README env
table + contract status notes + `.env.example` files + compose; compose
dev-secret warning strengthened in README. Rebuilt: `cargo test` 5/5,
clippy clean, fmt applied. Backend re-smoke was not repeated after this
config-only change beyond build/test (cookie attribute path is covered by
code inspection; live re-check belongs with Step 4 wiring).

### Score: 7.5/10 — Verdict: PASS

Remaining known issues (non-blocking, owned by later steps): docker compose
never run (no Docker in VM — first Step 4 task on a Docker-capable machine
or Daksh's laptop); real OAuth unverified (needs Daksh's Google/GitHub app
credentials); in-memory rate limits; feed subquery cost; no API integration
tests until Step 5; mock frontend + switcher still in place until Step 4
wiring; admin audit log + report target validation are Step 4 obligations.
