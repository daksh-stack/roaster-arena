import type { User } from '../types';
import { api } from '../api';
import CatSensei from './CatSensei';

/**
 * Login screen (Step 4, real): buttons go to the backend OAuth start,
 * which redirects to Google/GitHub and back with a session cookie.
 * No passwords, no fake sign-in. ?auth_error=1 from a failed callback
 * is surfaced here (App reads the flag).
 */
export default function LoginPage({
  currentUser,
  authLoading,
  authError,
  onLogout,
}: {
  currentUser: User | null;
  authLoading: boolean;
  authError: boolean;
  onLogout: () => void;
}) {
  return (
    <section aria-labelledby="login-heading" className="page-narrow">
      <div className="login-card">
        <div className="login-mascot">
          <CatSensei size={96} />
        </div>
        <h1 id="login-heading" className="section-title login-title">Enter the arena</h1>
        <p className="login-sub">
          Reading is free forever — no account needed to watch the roasts.
          Login is only for <strong>posting</strong> (startups, attacks, comeback arcs)
          and <strong>voting</strong>.
        </p>

        {authError && !currentUser && (
          <div className="error-summary" role="alert">
            Login did not complete — the provider round-trip failed or was cancelled.
            Try again; nothing was saved.
          </div>
        )}

        {authLoading ? (
          <p className="fine-note" role="status">Checking your login…</p>
        ) : currentUser ? (
          <>
            <p className="login-sub">
              You are in as <strong>@{currentUser.handle}</strong>
              {currentUser.role === 'admin' ? ' (admin)' : ''}. Sensei Miso approves.
            </p>
            <div className="login-buttons">
              <a className="btn btn-primary" href={`#/profile/${currentUser.handle}`}>
                Your profile →
              </a>
              <a className="btn btn-secondary" href="#/submit">Submit a startup →</a>
              <button type="button" className="btn btn-oauth" onClick={onLogout}>
                Log out
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="login-buttons">
              <a className="btn btn-oauth" href={api.oauthUrl('google')}>
                <span className="oauth-mark" aria-hidden="true">G</span> Continue with Google
              </a>
              <a className="btn btn-oauth" href={api.oauthUrl('github')}>
                <span className="oauth-mark oauth-mark-text" aria-hidden="true">GH</span> Continue with GitHub
              </a>
            </div>
            <p className="fine-note">
              OAuth only — no password to leak. If a provider is not configured on the
              server yet, its button returns an honest error instead of a fake login.
            </p>
          </>
        )}

        <ul className="login-perks">
          <li>🥋 <strong>Senseis</strong> attack startups and build a reputation.</li>
          <li>⚔️ <strong>Challengers</strong> submit after posting 2 attacks (give-to-get).</li>
          <li>👀 <strong>Visitors</strong> read everything, no login, no wall.</li>
        </ul>
      </div>
    </section>
  );
}
