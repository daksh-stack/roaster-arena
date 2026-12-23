import { useCallback, useEffect, useRef, useState } from 'react';
import ArenaFeed from './components/ArenaFeed';
import StartupPage from './components/StartupPage';
import SubmitPage from './components/SubmitPage';
import LoginPage from './components/LoginPage';
import ProfilePage from './components/ProfilePage';
import AdminPage from './components/AdminPage';
import CatSensei from './components/CatSensei';
import { api, ApiFailure } from './api';
import type { User } from './types';

/**
 * Hash routing (no router lib): #/ Arena, #/startup/<id>, #/submit,
 * #/login, #/profile, #/profile/<handle>, #/admin.
 * Auth state is real (GET /auth/me, Step 4) — the mock user switcher
 * and sample data are deleted; production path uses real APIs only.
 */
function useHashRoute(): string {
  const [hash, setHash] = useState(() => window.location.hash || '#/');
  useEffect(() => {
    const onChange = () => {
      setHash(window.location.hash || '#/');
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return hash;
}

export default function App() {
  const hash = useHashRoute();
  const mainRef = useRef<HTMLElement>(null);
  const firstRender = useRef(true);

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError] = useState(
    () => new URLSearchParams(window.location.search).get('auth_error') === '1',
  );

  const refreshAuth = useCallback(async () => {
    try {
      const me = await api.me();
      setCurrentUser(me);
    } catch (err) {
      // 401 = visitor (normal). Anything else (backend down/sleeping) also
      // leaves us as visitor; pages surface their own honest error states.
      if (!(err instanceof ApiFailure) || err.status !== 401) {
        console.warn('auth check failed', err);
      }
      setCurrentUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
    // Clean the one-shot auth_error flag from the URL after reading it.
    if (window.location.search.includes('auth_error')) {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.hash}`,
      );
    }
  }, [refreshAuth]);

  const onLogout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      /* session may already be gone; clear locally either way */
    }
    setCurrentUser(null);
    window.location.hash = '#/';
  }, []);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    mainRef.current?.focus({ preventScroll: true });
  }, [hash]);

  const startupMatch = hash.match(/^#\/startup\/(.+)$/);
  const profileMatch = hash.match(/^#\/profile\/(.+)$/);
  const isSubmit = hash === '#/submit';
  const isLogin = hash === '#/login';
  const isAdmin = hash === '#/admin';
  const isOwnProfile = hash === '#/profile';
  const isArena = hash === '#/' || hash === '#' || hash === '';

  const navCurrent = isArena
    ? 'arena'
    : isSubmit
      ? 'submit'
      : isLogin
        ? 'login'
        : isAdmin
          ? 'admin'
          : isOwnProfile || profileMatch
            ? 'profile'
            : undefined;

  return (
    <div className="app">
      <a
        className="skip-link"
        href="#/"
        onClick={(e) => {
          e.preventDefault();
          mainRef.current?.focus();
          mainRef.current?.scrollIntoView();
        }}
      >
        Skip to content
      </a>

      <header className="site-header">
        <a className="logo" href="#/" aria-label="Roast My Startup by Zelo — home">
          <CatSensei size={44} />
          <span className="logo-text">Roast My <span className="logo-accent">Startup</span></span>
        </a>
        <nav className="site-nav" aria-label="Main">
          <a href="#/" aria-current={navCurrent === 'arena' ? 'page' : undefined}>Arena</a>
          <a href="#/submit" aria-current={navCurrent === 'submit' ? 'page' : undefined}>Submit</a>
          <a href="#/profile" aria-current={navCurrent === 'profile' ? 'page' : undefined}>
            {currentUser ? `@${currentUser.handle}` : 'Profile'}
          </a>
          {currentUser?.role === 'admin' && (
            <a href="#/admin" aria-current={navCurrent === 'admin' ? 'page' : undefined}>
              Admin
            </a>
          )}
          {currentUser ? (
            <button type="button" className="nav-button" onClick={() => void onLogout()}>
              Log out
            </button>
          ) : (
            <a href="#/login" aria-current={navCurrent === 'login' ? 'page' : undefined}>
              Login
            </a>
          )}
        </nav>
      </header>

      <main id="main" ref={mainRef} className="container" tabIndex={-1}>
        {isArena ? (
          <ArenaFeed />
        ) : isSubmit ? (
          <SubmitPage currentUser={currentUser} authLoading={authLoading} />
        ) : isLogin ? (
          <LoginPage
            currentUser={currentUser}
            authLoading={authLoading}
            authError={authError}
            onLogout={() => void onLogout()}
          />
        ) : isAdmin ? (
          <AdminPage currentUser={currentUser} authLoading={authLoading} />
        ) : startupMatch ? (
          <StartupPage
            key={decodeURIComponent(startupMatch[1])}
            startupId={decodeURIComponent(startupMatch[1])}
            currentUser={currentUser}
            onAuthChanged={() => void refreshAuth()}
          />
        ) : profileMatch ? (
          <ProfilePage
            key={decodeURIComponent(profileMatch[1])}
            handle={decodeURIComponent(profileMatch[1])}
            currentUser={currentUser}
          />
        ) : isOwnProfile ? (
          authLoading ? (
            <p className="empty" role="status">Checking your login…</p>
          ) : currentUser ? (
            <ProfilePage handle={currentUser.handle} currentUser={currentUser} />
          ) : (
            <section className="empty">
              <h1 className="section-title">🥋 Your profile needs a login</h1>
              <p>Visitors read everything free; profiles belong to senseis and challengers.</p>
              <p><a className="btn btn-primary" href="#/login">Login with Google / GitHub</a></p>
            </section>
          )
        ) : (
          <section className="empty">
            <h1 className="section-title">404 — not in this arena</h1>
            <p>That page does not exist.</p>
            <p><a className="btn btn-primary" href="#/">← Back to the Arena</a></p>
          </section>
        )}
      </main>

      <footer className="site-footer">
        <p className="footer-rule">🥋 Arena rule: <strong>roast the product, not the person.</strong></p>
        <p>
          <strong>Roast My Startup</strong> by{' '}
          <a href="https://www.zelo.co.in" target="_blank" rel="noreferrer">Zelo</a>.
          Founders are challengers, roasters are senseis — funny gets votes,
          useful drains HP.
        </p>
      </footer>
    </div>
  );
}
