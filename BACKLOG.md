# Roast My Startup Backlog

Ideas from Research Supervisor reviews and elsewhere. **Nothing here is
approved or built.** An idea moves into a step only if Daksh approves it.
PRD "later, not in MVP" items (paid expert roasts via Razorpay, sponsors,
sensei rankings, streaks, swipe feed, AI summaries) also live here by
reference — see `docs/PRD.md`.

## From Step 1 review (22 Dec 2026) — unapproved

1. **"First attack" bounty badge** — the first sensei to attack a startup
   (especially one in Needs Attacks) gets a visible "First Strike" badge on
   that attack. User benefit (guess): attacks the launch goal directly —
   every startup getting 3 useful attacks in 24h needs a reason to pick an
   empty arena over the Boss. Effort: S (derived from existing attack
   timestamps; no new table). Test: after launch, compare time-to-first-attack
   for startups before/after the badge ships; if it does not move, drop it.
2. **HP-drop moment / comeback prompt** — when a startup's HP drops, the
   challenger gets a nudge to post a comeback arc ("you lost 5 HP to
   @sensei — fixed it yet?"). User benefit (guess): turns the HP mechanic
   into the comeback-arc metric the PRD tracks, instead of HP being a passive
   number. Effort: M (needs notifications or at least an in-app inbox in
   Step 4+). Test: % of HP drops followed by an update within 7 days, with vs
   without the prompt.
3. **Attack quality meter while writing** — live hint in the attack composer
   (Step 2) flagging a burn with an empty/weak power-up ("great burn — now the
   fix?"), since the three-field structure is the product's core promise.
   User benefit (guess): fewer joke-only attacks, more Useful votes, which is
   what drains HP and helps founders. Effort: S (client-side heuristics only;
   no AI needed). Test: Useful-vote rate on attacks written with the meter vs
   before it.

## Pre-launch checks (not features)

- ~~Check "RoastArena" name availability~~ — DONE 2026-12-23: roastarena.com
  was taken; renamed to **Roast My Startup by Zelo**
  (roast-my-startup.zelo.co.in). Social handles for the new name still
  worth claiming.
- Re-confirm free-tier limits (Cloudflare Pages, Render, Neon) before Step 4 deploy.

## From Step 2 build (22 Dec 2026) — noted, unapproved

- **Attack composer UI** — deliberately NOT built in Step 2 (not in its done
  criteria; posting needs login + backend, Steps 3–4). The Startup page says
  so instead of faking a composer. Build it with the real POST
  /startups/{id}/attacks wiring, with the Step 1 quality-meter idea above.
- **PNG share-card export** — Step 2 ships copy-link / copy-text / SVG
  download (dependency-light). PNG (for platforms that reject SVG) needs a
  canvas/html-to-image approach; revisit in Step 4 with real share URLs.

## From Step 2 review (22 Dec 2026) — unapproved

1. **"Needs 1 more attack" rescue slot on Submit** — when a challenger is
   give-to-get locked, show one specific Needs-Attacks startup inline with a
   direct attack CTA instead of a generic arena link. User benefit (guess):
   locked founders convert to senseis instead of bouncing, feeding the
   3-attacks-in-24h launch goal. Effort: S (data already in feed response).
   Test: % of locked submitters who post an attack within a session, before
   vs after.
2. **Share-card HP stamp variants** — card headline changes with HP band
   ("FULL HP — untouched" / "HP CRITICAL — comeback arc loading"). User
   benefit (guess): more shareable drama, more click-through to the startup
   page. Effort: S (copy variants only). Test: share-link click-through rate
   by variant once real URLs exist (Step 4+).
3. **Profile "best attack" pin** — sensei pins one attack to the top of
   their profile. User benefit (guess): profiles become a portfolio senseis
   link elsewhere, bringing return visits (PRD weekly-returning-senseis
   metric). Effort: M (needs a pinned_attack_id field + API + UI). Test:
   profile shares / return visits for senseis with vs without a pin.

All benefits above are guesses; no research claims are made.

## From Step 3 review (23 Dec 2026) — unapproved

1. **"Waking the arena" cold-start state + feed skeleton** — Render free tier
   sleeps; first feed load in Step 4 should show a cat-sensei waking animation
   instead of a spinner/blank. Benefit (guess): fewer bounces on the slow
   first request the PRD already predicts. Effort: S (frontend state only).
   Test: bounce rate on sessions whose first API call takes >3s, before/after.
2. **Attack draft autosave (localStorage)** — senseis writing a 500-char
   power-up lose it on accidental navigation/login redirect. Benefit (guess):
   more completed attacks, feeding the 3-in-24h goal. Effort: S. Test:
   composer completion rate with vs without draft restore.
3. **Needs-Attacks push to idle senseis (in-app only)** — when a startup has
   waited >12h with <3 attacks, surface it on the profile of senseis who
   attacked recently. Benefit (guess): rescues starving startups without
   email/push infra. Effort: M (query + profile slot; no notifications).
   Test: % of >12h starving startups reaching 3 attacks within 24h.

All benefits above are guesses; no research claims are made.

## From Step 4 review (23 Dec 2026) — unapproved

1. **"Re-roast me" button after a comeback arc** — challenger flags the
   startup for a fresh round after posting an update; prior senseis see
   it surfaced. Benefit (guess): comeback arcs get verified, feeding the
   PRD comeback metric. Effort: S. Test: % of comeback updates followed
   by a new attack within 7 days, with vs without the flag.
2. **HP-drop share prompt** — when a vote crosses the 3-Useful threshold,
   offer the share card immediately ("you just drained 5 HP"). Benefit
   (guess): the most dramatic moment becomes the share moment. Effort: S
   (vote response already returns HP). Test: share-card opens per
   HP-drop event.
3. **First-attack in-app notification for challengers** — inbox row when
   a startup gets its first attack / hits 3 attacks. Benefit (guess):
   founders return to read feedback, feeding comeback arcs. Effort: M
   (notifications table + header badge; no email/push). Test: founder
   return rate within 48h of first attack, before/after.

All benefits above are guesses; no research claims are made.

## From Step 5 final review (23 Dec 2026) — launch ideas, unapproved

1. **Starving-startup admin queue** — admin view of startups by age with
   <3 attacks, oldest first, so Daksh can personally recruit senseis
   before the PRD's 24h/3-attacks goal is missed. Benefit (guess): the
   launch goal becomes operable instead of aspirational. Effort: S
   (query + admin list; needs-attacks tab logic already exists).
   Test: % of startups reaching 3 attacks within 24h, before/after.
2. **PNG share card + per-startup OG tags** — rasterize the manga card
   (currently SVG download) and serve Open Graph meta so shared links
   unfurl with the roast. Benefit (guess): shares actually render in
   WhatsApp/X/Discord previews, where Gen Z sharing happens. Effort: M
   (canvas rasterization client-side is S; OG needs a tiny prerender/
   edge function on Pages). Test: share-link clickthrough rate.
3. **Founding sensei invite wave** — invite-code onboarding for the
   first ~20 senseis with give-to-get waived and a "founding sensei"
   profile badge. Benefit (guess): solves cold-start supply (attacks)
   before demand (founders) arrives. Effort: M (codes table + badge).
   Test: attacks per startup in week 1 vs an open-launch baseline guess.

All benefits above are guesses; no research claims are made.
