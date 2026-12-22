import { useEffect, useMemo, useRef, useState } from 'react';
import type { RoastLevel, Startup, User } from '../types';
import { GIVE_TO_GET_REQUIRED, giveToGetMet } from '../data/mock';
import {
  LIMITS,
  validateStartupForm,
  toCreateStartupRequest,
  type StartupFormErrors,
  type StartupFormValues,
} from '../validation';
import StartupCard, { ROAST_LABELS } from './StartupCard';
import MockUserSwitcher from './MockUserSwitcher';

const ROAST_HINTS: Record<RoastLevel, string> = {
  mild: 'Gentle. Still honest, less blood.',
  medium: 'The standard arena treatment.',
  extra_spicy: 'No mercy. You asked for this.',
};

const EMPTY: StartupFormValues = {
  name: '',
  url: '',
  pitch: '',
  screenshot_url: '',
  roast_level: 'medium',
};

type FieldName = keyof StartupFormErrors;

export default function SubmitPage({
  currentUser,
  onMockUserChange,
}: {
  currentUser: User | null;
  onMockUserChange: (handle: string) => void;
}) {
  const [values, setValues] = useState<StartupFormValues>(EMPTY);
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  const [submitted, setSubmitted] = useState<Startup | null>(null);
  const errorSummaryRef = useRef<HTMLDivElement>(null);
  const [submitAttempts, setSubmitAttempts] = useState(0);

  const errors = useMemo(() => validateStartupForm(values), [values]);
  const errorCount = Object.keys(errors).length;
  const unlocked = currentUser !== null && giveToGetMet(currentUser);

  const set = (field: keyof StartupFormValues, value: string) =>
    setValues((v) => ({ ...v, [field]: value }));
  const touch = (field: FieldName) => setTouched((t) => ({ ...t, [field]: true }));
  const showError = (field: FieldName) => (touched[field] ? errors[field] : undefined);

  // Live preview card — same Startup shape the API returns (HP 100, 0 attacks).
  const preview: Startup = {
    id: 'preview-not-saved',
    challenger_id: currentUser?.id ?? 'preview-visitor',
    challenger_handle: currentUser?.handle ?? 'you',
    name: values.name.trim() || 'Your Startup',
    url: values.url.trim() || 'https://example.com/your-startup',
    pitch: values.pitch.trim() || 'Your one-line pitch appears here as you type.',
    screenshot_url: values.screenshot_url.trim() || null,
    roast_level: values.roast_level,
    hp: 100,
    attack_count: 0,
    total_funny_votes: 0,
    total_useful_votes: 0,
    is_boss_of_day: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlocked) return;
    setTouched({ name: true, url: true, pitch: true, screenshot_url: true, roast_level: true });
    if (errorCount > 0) {
      // Focus after render: the summary may not be in the DOM yet this tick.
      setSubmitAttempts((n) => n + 1);
      return;
    }
    const req = toCreateStartupRequest(values);
    // MOCK ONLY: nothing is sent or saved. Real POST /startups is Step 4.
    setSubmitted({ ...preview, ...req, id: 'mock-preview-not-saved' });
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    if (submitAttempts > 0 && errorCount > 0) errorSummaryRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submitAttempts]);

  if (submitted) {
    return (
      <section aria-labelledby="submit-success-heading" className="page-narrow">
        <h1 id="submit-success-heading" className="section-title">⚔️ Challenger entered… in preview</h1>
        <div className="mock-callout" role="note">
          <strong>Mock preview — not saved.</strong> Real submit (POST /startups) lands in Step 4
          with the backend. Nothing was sent anywhere; refreshing loses this card.
        </div>
        <div className="preview-wrap">
          <StartupCard startup={submitted} preview />
        </div>
        <p className="feed-hint">
          {submitted.name} would enter the arena at <strong>100 HP</strong>, roast level{' '}
          {ROAST_LABELS[submitted.roast_level]}, waiting for its first 3 attacks.
        </p>
        <p className="share-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setSubmitted(null);
              setValues(EMPTY);
              setTouched({});
            }}
          >
            Preview another submission
          </button>
          <a className="btn btn-secondary" href="#/">← Back to the Arena</a>
        </p>
      </section>
    );
  }

  return (
    <section aria-labelledby="submit-heading">
      <h1 id="submit-heading" className="section-title">⚔️ Enter your startup</h1>
      <p className="feed-hint">
        Founders are challengers here. Pick a roast level, take the attacks, post the comeback arc.
      </p>

      <MockUserSwitcher currentUser={currentUser} onChange={onMockUserChange} id="mock-user-submit" />

      {/* Give-to-get gate */}
      <div className={`gate ${unlocked ? 'gate-open' : 'gate-locked'}`} aria-live="polite">
        {!currentUser ? (
          <>
            <h2>🔒 Login needed to submit</h2>
            <p>
              Visitors read everything free. Submitting (and attacking/voting) needs an account —
              Google/GitHub login is Step 3. Use the mock switcher above to preview the signed-in states.
            </p>
            <a className="btn btn-secondary" href="#/login">See the login screen →</a>
          </>
        ) : unlocked ? (
          <>
            <h2>🔓 Give-to-get: unlocked</h2>
            <p>
              {currentUser.give_to_get_waived
                ? `@${currentUser.handle} has an admin waiver (early user, sample) — no attacks required before submitting.`
                : `@${currentUser.handle} has posted ${currentUser.attack_count} attacks (need ${GIVE_TO_GET_REQUIRED}) — you may enter a challenger.`}
            </p>
          </>
        ) : (
          <>
            <h2>🔒 Give-to-get: {currentUser.attack_count}/{GIVE_TO_GET_REQUIRED} attacks</h2>
            <div
              className="gate-progress"
              role="progressbar"
              aria-valuenow={currentUser.attack_count}
              aria-valuemin={0}
              aria-valuemax={GIVE_TO_GET_REQUIRED}
              aria-label={`Give-to-get progress: ${currentUser.attack_count} of ${GIVE_TO_GET_REQUIRED} attacks posted`}
            >
              <div
                className="gate-progress-fill"
                style={{ width: `${Math.min(100, (currentUser.attack_count / GIVE_TO_GET_REQUIRED) * 100)}%` }}
              />
            </div>
            <p>
              Arena law: post <strong>{GIVE_TO_GET_REQUIRED} attacks</strong> on other startups before
              submitting your own — it keeps the feedback flowing. You can draft your submission below;
              the submit button unlocks after attack #{GIVE_TO_GET_REQUIRED}. (Attack posting itself
              arrives with the backend; this gate is a mock preview.)
            </p>
            <a className="btn btn-secondary" href="#/">Find startups that need attacks →</a>
          </>
        )}
      </div>

      <div className="submit-layout">
        <form className="form" onSubmit={onSubmit} noValidate aria-describedby="submit-mock-note">
          <p id="submit-mock-note" className="mock-note">
            Mock preview form — validation matches the API contract, but nothing is saved (Step 4).
          </p>

          {errorCount > 0 && submitAttempts > 0 && (
            <div className="error-summary" role="alert" tabIndex={-1} ref={errorSummaryRef}>
              Fix {errorCount} {errorCount === 1 ? 'field' : 'fields'} below, then submit again.
            </div>
          )}

          <div className="form-field">
            <label htmlFor="f-name">
              Startup name <span className="counter">{values.name.trim().length}/{LIMITS.name.max}</span>
            </label>
            <input
              id="f-name"
              type="text"
              autoComplete="organization"
              placeholder="e.g. PromptPantry"
              value={values.name}
              maxLength={LIMITS.name.max + 20}
              aria-invalid={!!showError('name')}
              aria-describedby={showError('name') ? 'f-name-error' : undefined}
              onChange={(e) => set('name', e.target.value)}
              onBlur={() => touch('name')}
            />
            {showError('name') && <p className="field-error" id="f-name-error">{errors.name}</p>}
          </div>

          <div className="form-field">
            <label htmlFor="f-url">Startup URL</label>
            <input
              id="f-url"
              type="url"
              inputMode="url"
              autoComplete="url"
              placeholder="https://yourstartup.example"
              value={values.url}
              aria-invalid={!!showError('url')}
              aria-describedby={showError('url') ? 'f-url-error' : 'f-url-hint'}
              onChange={(e) => set('url', e.target.value)}
              onBlur={() => touch('url')}
            />
            {showError('url') ? (
              <p className="field-error" id="f-url-error">{errors.url}</p>
            ) : (
              <p className="field-hint" id="f-url-hint">Senseis will visit this link before attacking. http/https only.</p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="f-pitch">
              One-line pitch <span className="counter">{values.pitch.trim().length}/{LIMITS.pitch.max}</span>
            </label>
            <textarea
              id="f-pitch"
              rows={2}
              placeholder="What it does, for whom, in one line. No buzzword soup."
              value={values.pitch}
              maxLength={LIMITS.pitch.max + 40}
              aria-invalid={!!showError('pitch')}
              aria-describedby={showError('pitch') ? 'f-pitch-error' : 'f-pitch-hint'}
              onChange={(e) => set('pitch', e.target.value)}
              onBlur={() => touch('pitch')}
            />
            {showError('pitch') ? (
              <p className="field-error" id="f-pitch-error">{errors.pitch}</p>
            ) : (
              <p className="field-hint" id="f-pitch-hint">{LIMITS.pitch.min}–{LIMITS.pitch.max} characters. This is what senseis judge first.</p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="f-shot">Screenshot URL <span className="field-optional">(optional)</span></label>
            <input
              id="f-shot"
              type="url"
              inputMode="url"
              placeholder="https://…/screenshot.png"
              value={values.screenshot_url}
              aria-invalid={!!showError('screenshot_url')}
              aria-describedby={showError('screenshot_url') ? 'f-shot-error' : 'f-shot-hint'}
              onChange={(e) => set('screenshot_url', e.target.value)}
              onBlur={() => touch('screenshot_url')}
            />
            {showError('screenshot_url') ? (
              <p className="field-error" id="f-shot-error">{errors.screenshot_url}</p>
            ) : (
              <p className="field-hint" id="f-shot-hint">
                Founder-provided image link. In this mock preview it is validated but never fetched or shown.
              </p>
            )}
          </div>

          <fieldset className="form-field roast-fieldset">
            <legend>Roast level</legend>
            <div className="roast-options">
              {(Object.keys(ROAST_LABELS) as RoastLevel[]).map((level) => (
                <label key={level} className={`roast-option ${values.roast_level === level ? 'roast-option-on' : ''}`}>
                  <input
                    type="radio"
                    name="roast_level"
                    value={level}
                    checked={values.roast_level === level}
                    onChange={() => set('roast_level', level)}
                  />
                  <span className="roast-option-label">{ROAST_LABELS[level]}</span>
                  <span className="roast-option-hint">{ROAST_HINTS[level]}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <button type="submit" className="btn btn-primary btn-submit" disabled={!unlocked}>
            {!currentUser
              ? '🔒 Login to submit (Step 3)'
              : unlocked
                ? '⚔️ Enter the arena (mock preview)'
                : `🔒 Post ${GIVE_TO_GET_REQUIRED - (currentUser?.attack_count ?? 0)} more attack(s) to unlock`}
          </button>
          <p className="mock-note">
            By entering you accept the arena rule: roast the product, not the person — and senseis will.
          </p>
        </form>

        <aside className="submit-preview" aria-label="Live preview of your arena card">
          <h2 className="preview-title">Live preview</h2>
          <StartupCard startup={preview} preview />
          <p className="mock-note">
            This is how your card will look in the feed (sample panel instead of a screenshot).
            Preview links are inert in the mock.
          </p>
        </aside>
      </div>
    </section>
  );
}
