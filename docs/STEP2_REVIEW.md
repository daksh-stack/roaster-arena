# Research Supervisor Review — Step 2 (Frontend B)

Reviewer role: strict, separate reviewer. No praise. Scope checked against
`docs/PRD.md` Step 2 done criteria: *Submit, profile and share card work on
phone and desktop.* Visual/browser rendering was **not** screenshot-verified
(build + `vite preview` + curl smoke + bundle string checks only) — mobile
claims below are code-level (breakpoints, min-heights, overflow rules), not
pixel-level. No phone was used.

## Round 1 — 22 Dec 2026

### 1. Quality score: 6.5/10

Reasons: scope is complete and honestly labelled (mock switcher is explicitly
"not a real login", OAuth buttons disabled with Step 3 tags, submit success
says "not saved", profile stats derived from sample data rather than invented
separately, give-to-get counts derived from the attack list so gate/profile/
feed cannot disagree). Docked for the accessibility and UX defects below, no
tests again (validation + give-to-get are pure logic, cheap to cover — this
was already flagged in Step 1), and a 196 kB JS bundle (61 kB gzip).

### 2. Bugs, security risks, missing PRD items

Bugs / defects found in review:

1. **Share modal breaks its `aria-modal` promise.** Tab escapes the dialog
   into the page behind it, and closing drops focus to `<body>` instead of
   returning it to the Share button.
2. **Submit error summary focus race.** On submit with errors, the code
   focuses the error summary in the same tick it makes it render — the ref
   is still null, so keyboard/SR users get no announcement. The summary also
   appears merely from touching every field, before any submit attempt.
3. **`#/profile` as visitor silently shows @priya_pm.** The switcher says
   "Visitor" while the page shows someone else's profile with no explanation
   — reads as a bug or a fake login.
4. **Client URL rule stricter than the contract.** Requiring a dot in the
   hostname rejects `https://localhost:3000`, which the contract allows.
   Client and contract must not diverge.
5. **Share-card SVG truncates long attacks.** 4 wrapped lines max cuts a
   contract-legal 500-char power-up mid-thought with only an ellipsis.
6. **GitHub login mark is a `⌥` glyph** — meaningless, renders inconsistently.

Security: user-typed screenshot URL is validated but **never fetched or
rendered** in the mock (no tracking-pixel/SSRF surface); preview card links
are inert spans, so a typed URL cannot become a live link in the preview;
`grep` confirms no `dangerouslySetInnerHTML`/`innerHTML`; share SVG escapes
XML in all interpolated text; clipboard uses the async API with a legacy
fallback and reports failure honestly. Forward risks unchanged from Step 1:
Google Fonts runtime dependency, hash routing gives weak share previews/SEO
for the Step 4 real share URLs. The mock user switcher is a preview control
only — it must be removed when real OAuth lands (Step 3), or it becomes a
fake-identity hole in the UI even with server-side auth.

Missing PRD items for Step 2: none against Step 2 scope. Correctly absent
(not faked): attack composer (posting needs backend, Steps 3–4; noted in
BACKLOG), real OAuth (Step 3), real submit/voting/reporting (Step 4), PNG
share export (backlog; SVG + copy shipped), sensei rankings/streaks (PRD
"later, not in MVP").

### 3. UX problems a first-time Gen Z user would hit

- **Give-to-get locked is a dead end in the mock:** @rookie_ria is told to
  post 1 more attack, but there is no attack composer to post it with — the
  only way "through" is the mock switcher. Honest, but the loop cannot be
  felt end-to-end until Step 4.
- The mock switcher is doing heavy explanatory work on three pages; a real
  user would read it as a weird account picker. It must not survive Step 3.
- Boss dedupe means the feed grid no longer shows every startup; nothing on
  the page explains the Boss is excluded from the grid (it is visible above,
  so this is minor).
- Share link copied from the mock points at a localhost/sample hash URL —
  labelled, but a user who shares it anyway sends a dead link.
- Emoji labels (🌶🌶🌶, ⚔️, 🥋) still render inconsistently across platforms;
  carried over from Step 1, unaddressed.

### 4. Three product ideas (unapproved → BACKLOG.md)

1. **"Needs 1 more attack" rescue slot on Submit** — locked challengers see
   one specific Needs-Attacks startup inline with a direct attack CTA.
   Benefit (guess): converts locked founders into senseis instead of
   bouncing, serving the 3-attacks-in-24h launch goal. Effort: S. Test: %
   of locked submitters who post an attack within the session, before/after.
2. **Share-card HP stamp variants** — headline copy changes with HP band
   ("FULL HP — untouched" / "HP CRITICAL — comeback arc loading"). Benefit
   (guess): more shareable drama, higher click-through. Effort: S. Test:
   share-link click-through by variant once real URLs exist (Step 4+).
3. **Profile "best attack" pin** — sensei pins one attack atop their
   profile. Benefit (guess): profiles become a portfolio senseis link
   elsewhere, feeding weekly-returning-senseis. Effort: M (new field + API
   + UI). Test: profile shares/return visits, pin vs no pin.

All benefits above are guesses; no research claims are made.

### 5. Verdict: FIX

Fix items 1–6 in section 2 (modal focus trap + focus return, error-summary
focus after render and only post-submit, visitor-profile explanation,
localhost URL parity with contract, SVG line budget, GitHub mark), rebuild,
re-review.

## Round 2 — 22 Dec 2026 (after fixes)

Fixes verified in code + rebuild (`tsc -b && vite build` passes;
`vite preview` serves HTTP 200; new-route strings present in bundle):

1. Share modal traps Tab within the dialog, Esc closes, focus returns to the
   Share button on close.
2. Error summary renders only after a submit attempt and is focused via
   effect after render.
3. `#/profile` as visitor carries an explicit callout naming whose sample
   profile is shown and that it is not a login.
4. URL validation allows `localhost`; dot required otherwise (contract
   parity for the cases the contract specifies).
5. Share SVG wraps up to 8 lines per field — covers contract-length text
   for realistic attacks; extreme 500-char fields can still ellipsis.
6. GitHub button mark is now a "GH" badge.

Also verified this round: Step 1 leftovers closed — Boss deduped from the
feed grid (contract notes it is display-only), badge/primary-button pink
darkened to `#c4005a` with computed contrast white-on-pink 3.5:1 → 6.0:1
(WCAG AA for small text; computed, not screenshot-measured). Give-to-get
states check out against the data: @rookie_ria 1 attack (locked), @priya_pm
4 (unlocked), @meera_builds waived. Tap targets ≥44px in CSS for nav, tabs,
votes, buttons, form inputs (48px); tabs scroll horizontally on mobile;
forms/share card single-column under 820/760px. All code-level, not
device-verified.

### Revised quality score: 7.5/10

Remaining deductions, none blocking Step 2: no unit tests yet (validation,
give-to-get, sort/HP — Step 5 per PRD, but the debt is now two steps old),
no screenshot/device verification of mobile layout or contrast, locked
give-to-get loop cannot complete in the mock (no composer until Step 4),
mock switcher confusion risk until Step 3 removes it, SVG share card uses
Arial instead of Bangers (portability trade-off) and can still truncate
extreme-length fields, bundle size, Google Fonts dependency.

### Verdict: PASS

Step 2 done criteria met at mock level: Submit (contract-mirrored
validation, live preview, give-to-get locked/unlocked/waived), Login screen
(disabled OAuth, no fake sign-in), Profile (derived stats), share card
(copy link/text + SVG download) all work in the built app with responsive
CSS for phone and desktop, on clearly-labelled sample data. No API contract
fields changed. The 3 ideas from Round 1 are in `BACKLOG.md` as unapproved.
Next: Step 3 (Backend A) — and the mock switcher dies there.
