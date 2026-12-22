# RoastArena Backlog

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

- Check "RoastArena" name availability (domain, trademark, social handles)
  before launch — currently a working name only.
- Re-confirm free-tier limits (Cloudflare Pages, Render, Neon) before Step 4 deploy.
