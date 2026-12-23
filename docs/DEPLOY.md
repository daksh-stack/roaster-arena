# Roast My Startup deploy guide — live at roast-my-startup.zelo.co.in

Renamed 2026-12-23 from the working name "RoastArena" (roastarena.com was
taken) to **Roast My Startup by Zelo**, hosted on Daksh's domain as
`https://roast-my-startup.zelo.co.in`. Internal identifiers (repo
`roaster-arena`, backend service `roastarena-backend`) are unchanged.

Free-tier stack per PRD: **Cloudflare Pages** (frontend) + **Render** free
Docker web service (backend) + **Neon** free Postgres. Status
2026-12-23: Neon + Render backend live (`/health` ok, migrations ran),
Pages project `roast-my-startup-1fz.pages.dev` created; custom domain +
OAuth in progress. This doc is the click-by-click.

> **Confirm free-tier limits at deploy time.** Plans change often.
> Known from the PRD (re-verify): Render free web services sleep after
> ~15 minutes idle, so the first request is slow (the frontend shows a
> "waking the arena" state); Render's free Postgres expires (30 days per
> PRD) — that's why the DB is Neon, whose free tier has limited
> storage/compute and scales to zero. GitHub Actions free minutes are
> limited for private repos.

Order matters: Neon → Render → Cloudflare Pages → OAuth apps → env fixups
(each step needs a URL from the previous one).

## 1. Neon (database)

1. Create a Neon account/project (free plan). Name it e.g. `roastarena`.
2. Create a database (default `neondb` is fine) and copy the connection
   string. It looks like
   `postgresql://USER:PASSWORD@HOST/DB?sslmode=require` — keep
   `sslmode=require` (the backend uses rustls; Neon requires TLS).
3. Keep this string private; it goes into Render as `DATABASE_URL` only.
   Migrations run automatically at backend boot (`RUN_MIGRATIONS=true`).

## 2. Render (backend)

1. Create a Render account, connect GitHub, and give it access to the
   `daksh-stack/roaster-arena` repo.
2. **New → Blueprint**, pick the repo — Render reads `render.yaml` at the
   repo root (Docker web service, free plan, health check `/health`).
   Alternatively **New → Web Service** → Docker, Dockerfile path
   `./backend/Dockerfile`, context `./backend`, plan Free,
   health check path `/health`.
3. Fill the env vars Render asks for (`sync: false` in `render.yaml`):
   - `DATABASE_URL` — Neon string from step 1.
   - `SESSION_SECRET` — generate locally: `openssl rand -hex 32`.
   - `FRONTEND_ORIGIN` — `https://roast-my-startup.zelo.co.in` (final
     custom domain, known up front). Exact origin, no trailing slash.
   - `OAUTH_REDIRECT_BASE_URL` — this service's own URL, known after
     creation, e.g. `https://roastarena-backend.onrender.com`.
   - OAuth ids/secrets — from step 4 (can deploy first; unset providers
     return honest `503 oauth_not_configured`).
   - `COOKIE_SECURE=true`, `COOKIE_SAMESITE=none` are preset in
     `render.yaml` (cross-site frontend/backend; Lax would silently drop
     the session cookie on fetch).
4. Deploy. First boot runs migrations against Neon. Check
   `https://<backend>/health` → `{"status":"ok"}` (first hit may take a
   while if the service was asleep).

## 3. Cloudflare Pages (frontend)

1. Create a Cloudflare account → **Workers & Pages → Create → Pages →
   Connect to Git**, pick `daksh-stack/roaster-arena`.
2. Build settings:
   - Root directory: `frontend`
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Environment variable: `VITE_API_BASE_URL` =
     `https://<backend>.onrender.com` (no trailing slash). This is baked
     in at build time — changing it later needs a redeploy.
3. Deploy. Hash routing (`#/startup/…`) means no SPA rewrite rules are
   needed; `frontend/public/_headers` adds security headers. Note the
   default Pages URL (e.g. `https://<project>.pages.dev`) — needed for DNS.
4. **Custom domain:** Pages project → **Custom domains** → **Set up a
   custom domain** → `roast-my-startup.zelo.co.in`. Cloudflare shows the
   DNS target. At wherever `zelo.co.in` DNS is managed (registrar /
   Cloudflare / Vercel DNS), add ONE record:
   `CNAME  roast-my-startup  →  <project>.pages.dev`
   ⚠️ Do NOT touch the `@` or `www` records — the live Zelo site
   (www.zelo.co.in) depends on them. SSL for the subdomain is issued
   automatically once DNS propagates.
5. Confirm Render `FRONTEND_ORIGIN=https://roast-my-startup.zelo.co.in`
   (set in step 2) and redeploy/restart the backend if you changed it.
   CORS and post-login redirects use exactly this origin. The
   `.pages.dev` URL will also serve the site, but login/CORS only work
   from the custom domain — always share the custom domain.

## 4. OAuth apps (login)

Redirect URIs use the **backend** URL:

- **Google**: Google Cloud Console → APIs & Services → Credentials →
  Create OAuth client ID (Web application).
  Authorized redirect URI: `https://<backend>.onrender.com/auth/google/callback`.
  Put the id/secret in Render as `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.
- **GitHub**: GitHub → Settings → Developer settings → OAuth Apps → New.
  Homepage URL: `https://roast-my-startup.zelo.co.in`.
  Authorization callback URL: `https://<backend>.onrender.com/auth/github/callback`.
  Put the id/secret in Render as `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`.

Also set `OAUTH_REDIRECT_BASE_URL=https://<backend>.onrender.com` on
Render if you haven't, then redeploy the backend.

## 5. First admin

1. Open https://roast-my-startup.zelo.co.in, log in once (creates your user).
2. In the Neon SQL editor (or psql with `DATABASE_URL`):

   ```sql
   UPDATE users SET role = 'admin' WHERE handle = '<your-handle>';
   ```

3. Reload the site — an **Admin** link appears in the nav (`#/admin`):
   reports queue, hide/unhide, Boss of the Day, give-to-get waivers,
   audit log.

## 6. Smoke checklist after deploy

- [ ] `GET https://<backend>/health` → `{"status":"ok"}`.
- [ ] https://roast-my-startup.zelo.co.in loads (valid SSL); Arena shows the empty state (fresh DB, no sample
      data — seed is dev-only, never run it in prod).
- [ ] Login with Google and with GitHub; nav shows `@yourhandle`;
      logout works.
- [ ] Submit is locked until 2 attacks (give-to-get) or an admin waiver.
- [ ] Post an attack on someone else's startup (needs a second account
      or a waived first startup); vote Funny/Useful; 3 Useful votes from
      3 users drop HP by 5.
- [ ] Report an attack; as admin, see it in `#/admin`, hide it, confirm
      it vanishes from the public page, unhide it.
- [ ] Set Boss of the Day; confirm the Boss panel on the Arena.
- [ ] Post a comeback arc as the startup owner.
- [ ] Wait ~20 min, reload: first load shows "waking the arena", then works.
- [ ] Tighten the CSP in `frontend/public/_headers`: replace
      `connect-src 'self' https: http://localhost:8080` with
      `connect-src 'self' https://<backend>.onrender.com`, redeploy Pages,
      and confirm the site still loads data (Step 5 shipped it broad
      because the backend origin did not exist yet).
- [ ] Confirm the GitHub Actions CI run for the deploy commit is green
      (workflow added in Step 5; its first run is the first verification).
- [ ] Confirm branding reads "Roast My Startup by Zelo" everywhere
      (renamed 2026-12-23; roastarena.com was already taken).

## Env reference (prod)

| Where | Variable | Value |
| --- | --- | --- |
| Render | `DATABASE_URL` | Neon string with `?sslmode=require` |
| Render | `SESSION_SECRET` | `openssl rand -hex 32` output |
| Render | `FRONTEND_ORIGIN` | `https://roast-my-startup.zelo.co.in` exact origin |
| Render | `OAUTH_REDIRECT_BASE_URL` | `https://<backend>.onrender.com` |
| Render | `COOKIE_SECURE` | `true` |
| Render | `COOKIE_SAMESITE` | `none` (cross-site prod) |
| Render | `GOOGLE_CLIENT_ID/SECRET` | Google OAuth app |
| Render | `GITHUB_CLIENT_ID/SECRET` | GitHub OAuth app |
| Pages | `VITE_API_BASE_URL` | `https://<backend>.onrender.com` |

No secrets in git, ever. `.env.example` files list names only.
