# RoastArena API Contract

Version: v1 (written in Step 1, 22 Dec 2026 — before any backend exists).
Frontend types in `frontend/src/types.ts` mirror this document field-for-field.
Mock data in `frontend/src/data/mock.ts` conforms to these shapes.
If a field changes, update this doc, `types.ts`, and the backend in the same change.

Base URL: `VITE_API_BASE_URL` on the frontend (e.g. `http://localhost:8080` locally).
All paths below are relative to the API base. All bodies are JSON
(`Content-Type: application/json`). All timestamps are ISO 8601 UTC.
All ids are opaque strings (UUID v4 in production; mock ids are readable).

## Conventions

### Auth

- Google or GitHub OAuth only. No passwords.
- On OAuth callback the backend sets a **session cookie**:
  `HttpOnly; Secure; SameSite=Lax; Path=/` (plus a CSRF token cookie/header
  pair for state-changing requests — see Security).
- Visitors can read everything without logging in. Login is required only to
  post (startup, attack, update, report) or vote, and for `/admin/*` (admin role).
- Unauthenticated write → `401` with code `unauthenticated`.
  Authenticated but not allowed (e.g. non-admin on `/admin/*`, non-owner posting
  an update) → `403` with code `forbidden`.

### Error format (every non-2xx)

```json
{
  "error": {
    "code": "validation_failed",
    "message": "Human-readable summary, safe to show in the UI.",
    "fields": { "pitch": "Pitch must be 140 characters or fewer." }
  }
}
```

`fields` is present only for field-level validation errors.
Known codes: `unauthenticated` (401), `forbidden` (403), `not_found` (404),
`validation_failed` (422), `give_to_get_required` (403), `rate_limited` (429),
`conflict` (409), `internal` (500, message never leaks internals).

### Pagination

List endpoints accept `?limit=` (default 20, max 50) and `?cursor=` (opaque).
Response envelope:

```json
{ "data": [ /* items */ ], "next_cursor": "opaque-or-null" }
```

### Validation limits (enforced server-side on every endpoint)

| Field | Rule |
| --- | --- |
| `name` | 2–60 chars, trimmed |
| `url`, `screenshot_url` | http/https only, max 2048 chars, no credentials in URL |
| `pitch` | 10–140 chars |
| `roast_level` | one of `mild`, `medium`, `extra_spicy` |
| `burn` | 10–280 chars |
| `real_problem` | 10–500 chars |
| `power_up` | 10–500 chars |
| update `title` | 3–120 chars |
| update `body` | 10–1000 chars |
| report `reason` | 3–500 chars |
| `handle` | derived from OAuth profile, unique, `[a-z0-9_]{3,30}` |

User text is stored as plain text and **never rendered as raw HTML**
(React escapes by default; no `dangerouslySetInnerHTML` anywhere).

### Core rules

- **HP:** a startup starts at 100. Each attack with **3 or more Useful votes**
  removes **5 HP**. Minimum 0. HP is recomputed server-side on every vote
  change and returned in startup/vote responses; clients never compute it
  authoritatively (Step 1 mock derives it the same way for display only).
- **Voting:** Funny and Useful are separate. One vote per user per attack per
  kind (a user may give both a Funny and a Useful to the same attack).
  Voting is idempotent: setting `active: true` twice counts once.
  A sensei cannot vote on their own attack (`403 forbidden`).
- **Give-to-get:** a user must have posted **2 attacks** before submitting a
  startup, unless `give_to_get_waived` is true (admin waiver for early users).
  Violation → `403` code `give_to_get_required`, message states attacks posted
  vs required. The check is server-side; the UI hint is only a courtesy.
- **Rate limits (per user, Step 4 tuning):** attacks 10/hour, votes 60/hour,
  reports 10/hour, startup submissions 3/day. Exceeding → `429 rate_limited`
  with `Retry-After` header.
- **Moderation:** admin can hide a startup or attack (`hidden` content returns
  `404` to non-admins and is excluded from feeds/counts). Reports are queued
  for admin review. Rule everywhere: roast the product, not the person.

## Resource shapes

### User

```json
{
  "id": "uuid",
  "handle": "meera_builds",
  "display_name": "Meera",
  "avatar_url": "https://… or null",
  "role": "user | admin",
  "attack_count": 3,
  "give_to_get_waived": false,
  "created_at": "2026-12-22T04:30:00.000Z"
}
```

### Startup

```json
{
  "id": "uuid",
  "challenger_id": "uuid",
  "challenger_handle": "meera_builds",
  "name": "PromptPantry",
  "url": "https://example.com/promptpantry",
  "pitch": "AI meal plans from whatever is left in your fridge.",
  "screenshot_url": null,
  "roast_level": "extra_spicy",
  "hp": 85,
  "attack_count": 4,
  "total_funny_votes": 37,
  "total_useful_votes": 23,
  "is_boss_of_day": true,
  "created_at": "2026-12-22T04:30:00.000Z",
  "updated_at": "2026-12-22T04:30:00.000Z"
}
```

### Attack

```json
{
  "id": "uuid",
  "startup_id": "uuid",
  "sensei_id": "uuid",
  "sensei_handle": "sensei_rohan",
  "burn": "…",
  "real_problem": "…",
  "power_up": "…",
  "funny_votes": 14,
  "useful_votes": 9,
  "viewer_votes": ["useful"],
  "created_at": "2026-12-22T05:10:00.000Z"
}
```

`viewer_votes` is included only for a logged-in viewer (their own active votes
on this attack); omitted for visitors.

### StartupUpdate (comeback arc)

```json
{
  "id": "uuid",
  "startup_id": "uuid",
  "challenger_handle": "meera_builds",
  "title": "Comeback arc: no more invented truffle",
  "body": "…",
  "created_at": "2026-12-22T09:00:00.000Z"
}
```

### Report

```json
{
  "id": "uuid",
  "reporter_id": "uuid",
  "target_type": "startup | attack",
  "target_id": "uuid",
  "reason": "…",
  "status": "open | actioned | dismissed",
  "created_at": "2026-12-22T09:00:00.000Z"
}
```

## Endpoints

### Auth

| Method & path | Auth | Description |
| --- | --- | --- |
| `GET /auth/google` | — | Redirect to Google OAuth consent. |
| `GET /auth/google/callback` | — | OAuth callback; creates/fetches user, sets session cookie, redirects to frontend. |
| `GET /auth/github` | — | Redirect to GitHub OAuth consent. |
| `GET /auth/github/callback` | — | OAuth callback; same behaviour as Google. |
| `GET /auth/me` | session | `200` → `User`. `401` when logged out. |
| `POST /auth/logout` | session + CSRF | Clears session cookie. `204`. |

OAuth state parameter is validated; redirect targets are allow-listed
(frontend origin only — no open redirects).

### Arena feed & startups

`GET /startups?tab=new|hottest|needs_attacks&limit=&cursor=` — public.
Tab definitions (same as Step 1 mock):

- `new`: `created_at` descending.
- `hottest`: `(attack_count * 10 + total_funny_votes + total_useful_votes)` descending.
- `needs_attacks`: `attack_count < 3`, `created_at` ascending (longest-waiting first).

Response: `Paginated<Startup>`. The Boss of the Day is the startup with
`is_boss_of_day: true` (at most one; also appears in its tab position in the
API response). The frontend dedupes it out of the feed grid when it renders
its own Boss panel above the grid (Step 2 display choice, not an API rule).

`POST /startups` — session + CSRF + give-to-get. Body:

```json
{ "name": "…", "url": "https://…", "pitch": "…", "screenshot_url": null, "roast_level": "medium" }
```

`201` → `Startup`. Errors: `401`, `403 give_to_get_required`, `422`, `429`.

`GET /startups/{id}` — public. Response:

```json
{ "startup": { /* Startup */ }, "attacks": [ /* Attack, Useful desc then Funny desc */ ], "updates": [ /* StartupUpdate, newest first */ ] }
```

`404` for unknown or hidden startups (non-admin).

### Attacks

`POST /startups/{id}/attacks` — session + CSRF. Body:

```json
{ "burn": "…", "real_problem": "…", "power_up": "…" }
```

`201` → `Attack`. A challenger cannot attack their own startup (`403`).
Errors: `401`, `403`, `404`, `422`, `429`.

### Voting

`POST /attacks/{id}/vote` — session + CSRF. Body:

```json
{ "kind": "funny | useful", "active": true }
```

`200` →

```json
{
  "attack_id": "uuid",
  "funny_votes": 14,
  "useful_votes": 10,
  "viewer_votes": ["funny", "useful"],
  "startup_hp": 85
}
```

Idempotent per (user, attack, kind). Own-attack vote → `403`.
Errors: `401`, `403`, `404`, `422`, `429`.

### Comeback arc updates

`POST /startups/{id}/updates` — session + CSRF, **owner only** (the challenger).
Body: `{ "title": "…", "body": "…" }` → `201` `StartupUpdate`.
Non-owner → `403`. Errors: `401`, `403`, `404`, `422`, `429`.

### Reports

`POST /reports` — session + CSRF. Body:

```json
{ "target_type": "startup | attack", "target_id": "uuid", "reason": "…" }
```

`201` → `Report` (status `open`). Duplicate open report by same user on same
target → `409 conflict`. Errors: `401`, `404`, `409`, `422`, `429`.

### Admin (`role: admin` only, session + CSRF)

| Method & path | Description |
| --- | --- |
| `GET /admin/reports?status=open` | `Paginated<Report>`, newest first. |
| `POST /admin/reports/{id}/resolve` | Body `{ "status": "actioned" \| "dismissed" }` → `Report`. |
| `POST /admin/startups/{id}/hide` | Hide startup (and its attacks from public view). `200` → `Startup`. |
| `POST /admin/attacks/{id}/hide` | Hide one attack; counts/HP recomputed. `200` → `Attack`. |
| `POST /admin/boss-of-day` | Body `{ "startup_id": "uuid" }` — sets the single Boss of the Day. `200` → `Startup`. |
| `POST /admin/users/{id}/waive-give-to-get` | Body `{ "waived": true }` → `User`. |

Non-admin → `403 forbidden`. Admin actions are audit-logged server-side.

## Security requirements (from PRD quality bar)

- Secure session cookie (`HttpOnly; Secure; SameSite=Lax`), CSRF token required
  on every state-changing request, strict CORS (frontend origin allow-list only,
  credentials allowed only for that origin).
- Input validation on every endpoint (table above); user text never rendered as raw HTML.
- Per-user rate limits (above); `429` + `Retry-After`.
- No secrets in code or repo; configuration via environment (`.env.example`
  documents names only).
- If link previews / screenshot fetching are added later: block private-network
  addresses (SSRF guard), cap response size/time, allow only http/https.
  Not in MVP — screenshot is a founder-provided URL only.
- Feed performance target: < 2s once the server is awake (Render free tier
  sleeps after ~15 min idle; first request will be slow — frontend should show
  a "waking the arena" state in Step 4).

## Step mapping

- Step 1 (this doc + mock UI): contract written; mock data conforms.
- Step 2 (done, mock): Submit / Login / Profile / share-card UI against this contract. No contract fields changed; client validation in `frontend/src/validation.ts` mirrors the limits table above.
- Step 3 (done): Rust + Axum + SQLx + Postgres implementing auth, startups,
  attacks; Docker. Status notes (no shape changes):
  - HP is derived at read time from votes (same rule), not stored.
  - Give-to-get is already enforced on POST /startups (this contract requires
    it there), ahead of the PRD step split; Step 4 wires the UI to it.
  - Step 4 endpoints (vote/updates/reports/admin) return `501` with code
    `not_implemented` (new code, flagged here) until Step 4.
  - Unconfigured OAuth provider returns `503` code `oauth_not_configured`
    (new code, flagged here); provider failure redirects to frontend
    `/?auth_error=1#/login`.
  - `GET /health` added (ops only, `{status:"ok"}`, checks DB).
  - Sessions are DB-backed; CSRF token travels in a readable `roast_csrf`
    cookie and must be echoed as `x-csrf-token` header. Cross-site prod
    (separate frontend/backend origins) needs SameSite=None + Secure
    (`COOKIE_SAMESITE=none`), else browsers drop the session cookie on fetch.
- Step 4: voting, HP, give-to-get, moderation, frontend wired to real API, deploy.
- Step 5: tests for auth, give-to-get, voting, HP, permissions; security checks.
