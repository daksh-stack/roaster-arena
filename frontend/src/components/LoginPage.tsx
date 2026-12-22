import type { User } from '../types';
import CatSensei from './CatSensei';
import MockUserSwitcher from './MockUserSwitcher';

/**
 * Login screen (Step 2 UI, mock). Real Google/GitHub OAuth + session cookie
 * land in Step 3 (docs/API_CONTRACT.md /auth/*). Buttons are disabled and
 * labelled — no fake login success anywhere on this page.
 */
export default function LoginPage({
  currentUser,
  onMockUserChange,
}: {
  currentUser: User | null;
  onMockUserChange: (handle: string) => void;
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

        <div className="login-buttons">
          <button type="button" className="btn btn-oauth" disabled aria-describedby="oauth-note">
            <span className="oauth-mark" aria-hidden="true">G</span> Continue with Google
            <span className="step-tag">Step 3</span>
          </button>
          <button type="button" className="btn btn-oauth" disabled aria-describedby="oauth-note">
            <span className="oauth-mark oauth-mark-text" aria-hidden="true">GH</span> Continue with GitHub
            <span className="step-tag">Step 3</span>
          </button>
        </div>
        <p id="oauth-note" className="mock-note">
          Mock preview — OAuth is not wired yet (Step 3: Google/GitHub, secure session cookie,
          no passwords). These buttons do nothing on purpose; there is no fake sign-in.
        </p>

        <ul className="login-perks">
          <li>🥋 <strong>Senseis</strong> attack startups and build a reputation.</li>
          <li>⚔️ <strong>Challengers</strong> submit after posting 2 attacks (give-to-get).</li>
          <li>👀 <strong>Visitors</strong> read everything, no login, no wall.</li>
        </ul>

        <MockUserSwitcher currentUser={currentUser} onChange={onMockUserChange} id="mock-user-login" />

        {currentUser && (
          <p className="share-actions">
            <a className="btn btn-primary" href={`#/profile/${currentUser.handle}`}>
              Preview @{currentUser.handle}&rsquo;s profile →
            </a>
            <a className="btn btn-secondary" href="#/submit">Preview submit →</a>
          </p>
        )}
      </div>
    </section>
  );
}
