# Research Supervisor Review — Step 1 (Frontend A)

Reviewer role: strict, separate reviewer. No praise. Scope checked against
`docs/PRD.md` Step 1 done criteria: *Feed and Startup page work with mock data;
API contract written.* Visual/browser rendering was **not** screenshot-verified
(build + `vite preview` + curl smoke check only) — layout claims below are
code-level, not pixel-level.

## Round 1 — 22 Dec 2026

### 1. Quality score: 6/10

Reasons: scope is complete and honestly labelled (sample banner, disabled
Step 2/4 placeholders, `example.com` links), types/mock/contract agree, build
passes. Docked for: accessibility defects a keyboard user hits immediately
(below), mock voting that contradicts the HP explainer on the same page, no
tests for the sort/HP logic, and a 166 kB JS bundle (53 kB gzip) to render six
sample cards.

### 2. Bugs, security risks, missing PRD items

Bugs / defects:

1. **Skip link fights the hash router.** `href="#main"` changes the hash, the
   router treats it as a route change and scrolls to top — the skip link does
   the opposite of its job for keyboard users.
2. **Incomplete tab pattern.** `role="tablist"`/`role="tab"` with no
   `tabpanel`, no arrow-key handling, no `aria-controls`. Screen readers will
   announce a tab interface that does not behave like one. Either implement
   the full pattern or use toggle buttons.
3. **Mock votes contradict the HP rule.** Toggling Useful on an attack sitting
   at 2 Useful votes should cross the 3-vote threshold and drop HP by 5 per
   the explainer directly above — HP does not move. A first-time user learning
   the mechanic from this page learns it wrong, mock label or not.
4. **Contradictory ARIA in screenshot placeholder.** Container is
   `aria-hidden="true"` but contains an `.sr-only` label — the label can never
   be announced. Dead code that looks like accessibility.
5. **No focus management on route change.** Navigating Arena → Startup scrolls
   to top but focus stays on a now-unmounted link; keyboard/SR users lose
   their place.
6. **`tsconfig.tsbuildinfo` generated in repo tree** and not gitignored.

Security: no user input exists yet; `grep` confirms no
`dangerouslySetInnerHTML`/`innerHTML` in `frontend/src`. External links use
`rel="noopener noreferrer"`. Residual risks are forward-looking: Google Fonts
is a third-party runtime dependency (privacy + offline failure; fallbacks
exist), and hash routing gives weak share previews/SEO for Step 4 unless
revisited. API contract covers auth cookie flags, CSRF, CORS, rate limits,
SSRF guard for future link fetching — adequate for Step 1, unverifiable until
Step 3/4.

Missing PRD items for Step 1: none against Step 1 scope. Explicitly out of
scope and correctly absent (not faked): Submit, Login, Profile, share card
(Step 2); backend, real voting/reporting (Steps 3–4); tests (Step 5 — but see
score: sort/HP logic is pure and could have had a cheap unit test already).

### 3. UX problems a first-time Gen Z user would hit

- Boss of the Day appears twice (hero panel + again in the feed grid) — reads
  like a duplicate/bug, even though the contract defines it that way.
- Disabled Submit/Login in the nav: honest, but the two things a founder
  wants first are dead ends with only a tiny "Step 2" tag explaining why.
- Vote buttons respond but nothing else changes (no HP movement, no saved
  state) — the mock label is small grey text under every attack; easy to miss,
  and repetition makes it wallpaper.
- Roast-level badge text on hot pink (`extra_spicy`, white on `#ff2e88`) is
  low-contrast for small text — likely below WCAG AA; unverified visually.
- Emoji-heavy labels (🌶🌶🌶, ⚔️, 🥋) render inconsistently across platforms;
  the triple-chilli badge may wrap or balloon on some Android fonts.

### 4. Three product ideas (unapproved → BACKLOG.md)

1. **"First Strike" badge** for the first attack on a startup. Benefit
   (guess): gives senseis a reason to pick an empty Needs-Attacks arena over
   the Boss, serving the PRD launch goal (3 useful attacks in 24h). Effort: S.
   Test: time-to-first-attack before/after shipping it post-launch.
2. **HP-drop comeback prompt** to the challenger when HP falls. Benefit
   (guess): converts HP from a passive number into comeback-arc updates, a
   PRD success metric. Effort: M (needs in-app inbox/notifications, Step 4+).
   Test: % of HP drops followed by an update within 7 days, prompt vs none.
3. **Attack-composer quality meter** (Step 2) nudging a strong burn with a
   weak power-up. Benefit (guess): more Useful votes, which is what makes
   attacks valuable to founders. Effort: S (client heuristics, no AI). Test:
   Useful-vote rate on attacks written with vs without the meter.

All benefits above are guesses; no research claims are made.

### 5. Verdict: FIX

Fix items 1–6 in section 2 (skip link, tab pattern, mock HP consistency,
placeholder ARIA, focus management, gitignore), rebuild, re-review.
Contrast and duplicate-Boss are recorded as known issues for Step 2 polish,
not Step 1 blockers.

## Round 2 — 22 Dec 2026 (after fixes)

Fixes verified in code + rebuild (`tsc -b && vite build` passes;
`vite preview` serves HTTP 200):

1. Skip link now focuses/scrolls to `<main>` without touching the hash.
2. Feed tabs are now a `role="group"` of `aria-pressed` toggle buttons — an
   honest pattern for a sort control.
3. Mock votes are lifted to the Startup page; HP is derived with the real PRD
   rule, so toggling Useful across the 3-vote threshold drops HP by 5 live.
   Still labelled mock/local, nothing saved.
4. Dead `.sr-only` label removed from the `aria-hidden` placeholder.
5. Focus moves to `<main>` on route change (not on first load).
6. `*.tsbuildinfo` gitignored and the generated file removed.

### Revised quality score: 7.5/10

Remaining deductions, none blocking Step 1: no unit tests yet (PRD puts
testing in Step 5, but sort/HP logic is pure and cheap to cover — do it in
Step 2 at the latest), no screenshot/visual verification of layout or
contrast, Boss duplicated in feed grid, hot-pink badge contrast unverified,
React-baseline bundle size, Google Fonts runtime dependency.

### Verdict: PASS

Step 1 done criteria met: Arena feed (Boss of the Day + New/Hottest/Needs
Attacks re-sorting mock data) and Startup page (pitch, HP + explainer,
three-field attacks, comeback arc display) work on clearly-labelled sample
data; API contract written and mirrored by `types.ts`/mock. Stop here — Step 2
starts only on Daksh's go-ahead. The 3 ideas from Round 1 are in `BACKLOG.md`
as unapproved.
