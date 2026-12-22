import { useEffect, useMemo, useRef, useState } from 'react';
import type { RoastLevel, Startup, User } from '../types';
import { api, ApiFailure, errorMessage, GIVE_TO_GET_REQUIRED, giveToGetMet } from '../api';
import {
  LIMITS,
  validateStartupForm,
  toCreateStartupRequest,
  type StartupFormErrors,
  type StartupFormValues,
} from '../validation';
import StartupCard, { ROAST_LABELS } from './StartupCard';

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
  authLoading,
}: {
  currentUser: User | null;
  authLoading: boolean;
}) {
  const [values, setValues] = useState<StartupFormValues>(EMPTY);
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  const [submitted, setSubmitted] = useState<Startup | null>(null);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverFields, setServerFields] = useState<StartupFormErrors>({});
  const errorSummaryRef = useRef<HTMLDivElement>(null);
  const [submitAttempts, setSubmitAttempts] = useState(0);

  const errors = useMemo(
    () => ({ ...validateStartupForm(values), ...serverFields }),
    [values, serverFields],
  );
  const errorCount = Object.keys(errors).length;
  const unlocked = currentUser !== null && giveToGetMet(currentUser);

  const set = (field: keyof StartupFormValues, value: string) => {
    setValues((v) => ({ ...v, [field]: value }));
    setServerFields((f) => ({ ...f, [field]: undefined }));
  };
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

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlocked || busy) return;
    setTouched({ name: true, url: true, pitch: true, screenshot_url: true, roast_level: true });
    if (Object.keys(validateStartupForm(values)).length > 0) {
      setSubmitAttempts((n) => n + 1);
      return;
    }
    setBusy(true);
    setServerError(null);
    try {
      const created = await api.createStartup(toCreateStartupRequest(values));
      setSubmitted(created);
      window.scrollTo({ top: 0 });
    } catch (err) {
      if (err instanceof ApiFailure && err.fields) {
        setServerFields(err.fields as StartupFormErrors);
        setSubmitAttempts((n) => n + 1);
      }
      setServerError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (submitAttempts > 0 && errorCount > 0) errorSummaryRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submitAttempts]);

  if (submitted) {
    return (
      <section aria-labelledby="submit-success-heading" className="page-narrow">
        <h1 id="submit-success-heading" className="section-title">⚔️ Challenger entered the arena!</h1>
        <div className="callout" role="note">
          <strong>{submitted.name} is live in the arena</strong> at 100 HP. Share the link,
          take the attacks, post the comeback arc.
        </div>
        <div className="preview-wrap">
          <StartupCard startup={submitted} />
        </div>
        <p className="feed-hint">
          {submitted.name} entered at <strong>100 HP</strong>, roast level{' '}
          {ROAST_LABELS[submitted.roast_level]}, waiting for its first 3 attacks.
        </p>
        <p className="share-actions">
          <a className="btn btn-primary" href={`#/startup/${submitted.id}`}>
            See your startup in the arena →
          </a>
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

      {/* Give-to-get gate */}
      <div className={`gate ${unlocked ? 'gate-open' : 'gate-locked'}`} aria-live="polite">
        {authLoading ? (
          <>
            <h2>🥋 Checking your login…</h2>
            <p>One moment while Sensei Miso checks the roster.</p>
          </>
        ) : !currentUser ? (
          <>
            <h2>🔒 Login needed to submit</h2>
            <p>
              Visitors read everything free. Submitting (and attacking/voting) needs an account.
            </p>
            <a className="btn btn-secondary" href="#/login">Login with Google / GitHub →</a>
          </>
        ) : unlocked ? (
          <>
            <h2>🔓 Give-to-get: unlocked</h2>
            <p>
              {currentUser.give_to_get_waived
                ? `@${currentUser.handle} has an admin waiver (early user) — no attacks required before submitting.`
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
              the submit button unlocks after attack #{GIVE_TO_GET_REQUIRED}.
            </p>
            <a className="btn btn-secondary" href="#/">Find startups that need attacks →</a>
          </>
        )}
      </div>

      <div className="submit-layout">
        <form className="form" onSubmit={onSubmit} noValidate>
          {serverError && (
            <div className="error-summary" role="alert">
              {serverError}
            </div>
          )}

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
                Founder-provided image link, shown on your card. Direct image URL works best.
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

          <button type="submit" className="btn btn-primary btn-submit" disabled={!unlocked || busy}>
            {busy
              ? 'Entering the arena…'
              : !currentUser
                ? '🔒 Login to submit'
                : unlocked
                  ? '⚔️ Enter the arena'
                  : `🔒 Post ${GIVE_TO_GET_REQUIRED - (currentUser?.attack_count ?? 0)} more attack(s) to unlock`}
          </button>
          <p className="fine-note">
            By entering you accept the arena rule: roast the product, not the person — and senseis will.
          </p>
        </form>

        <aside className="submit-preview" aria-label="Live preview of your arena card">
          <h2 className="preview-title">Live preview</h2>
          <StartupCard startup={preview} preview />
          <p className="fine-note">
            This is how your card will look in the feed. Preview links are inert until you submit.
          </p>
        </aside>
      </div>
    </section>
  );
}
