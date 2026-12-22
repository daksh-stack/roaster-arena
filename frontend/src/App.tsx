import { useEffect, useRef, useState } from 'react';
import ArenaFeed from './components/ArenaFeed';
import StartupPage from './components/StartupPage';
import SubmitPage from './components/SubmitPage';
import LoginPage from './components/LoginPage';
import ProfilePage from './components/ProfilePage';
import CatSensei from './components/CatSensei';
import { MOCK_STARTUPS, attacksFor, updatesFor, userByHandle } from './data/mock';
import type { User } from './types';

/**
 * Hash routing (no router lib): #/ Arena, #/startup/<id>, #/submit,
 * #/login, #/profile, #/profile/<handle>.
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

  // Step 2 mock preview user (NOT a login — OAuth is Step 3). Lifted here so
  // the give-to-get/profile state is consistent across Submit/Login/Profile.
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const onMockUserChange = (handle: string) =>
    setCurrentUser(handle === 'visitor' ? null : (userByHandle(handle) ?? null));

  // Move focus to the new page on route change (not on first load), so
  // keyboard / screen-reader users are not stranded on an unmounted link.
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
  const isOwnProfile = hash === '#/profile';
  const isArena = hash === '#/' || hash === '#' || hash === '';

  const startup = startupMatch
    ? MOCK_STARTUPS.find((s) => s.id === decodeURIComponent(startupMatch[1]))
    : undefined;
  const profileUser = profileMatch
    ? userByHandle(decodeURIComponent(profileMatch[1]))
    : isOwnProfile
      ? (currentUser ?? userByHandle('priya_pm'))
      : undefined;

  const navCurrent = isArena
    ? 'arena'
    : isSubmit
      ? 'submit'
      : isLogin
        ? 'login'
        : isOwnProfile || profileMatch
          ? 'profile'
          : undefined;

  return (
    <div className="app">
      {/* Not href="#main": that would change the hash and fight the router. */}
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

      <div className="sample-banner" role="note">
        🧪 SAMPLE DATA — Step 2 mock preview. Every startup, person and vote is fictional; nothing is saved.
      </div>

      <header className="site-header">
        <a className="logo" href="#/" aria-label="RoastArena — home">
          <CatSensei size={44} />
          <span className="logo-text">Roast<span className="logo-accent">Arena</span></span>
        </a>
        <nav className="site-nav" aria-label="Main">
          <a href="#/" aria-current={navCurrent === 'arena' ? 'page' : undefined}>Arena</a>
          <a href="#/submit" aria-current={navCurrent === 'submit' ? 'page' : undefined}>Submit</a>
          <a href="#/profile" aria-current={navCurrent === 'profile' ? 'page' : undefined}>
            {currentUser ? `@${currentUser.handle}` : 'Profile'}
          </a>
          <a href="#/login" aria-current={navCurrent === 'login' ? 'page' : undefined}>
            {currentUser ? 'Mock user' : 'Login'}
          </a>
        </nav>
      </header>

      <main id="main" ref={mainRef} className="container" tabIndex={-1}>
        {isArena ? (
          <ArenaFeed startups={MOCK_STARTUPS} />
        ) : isSubmit ? (
          <SubmitPage currentUser={currentUser} onMockUserChange={onMockUserChange} />
        ) : isLogin ? (
          <LoginPage currentUser={currentUser} onMockUserChange={onMockUserChange} />
        ) : startupMatch && startup ? (
          <StartupPage
            startup={startup}
            attacks={attacksFor(startup.id)}
            updates={updatesFor(startup.id)}
          />
        ) : (isOwnProfile || profileMatch) && profileUser ? (
          <ProfilePage
            user={profileUser}
            currentUser={currentUser}
            onMockUserChange={onMockUserChange}
            isOwnPreview={isOwnProfile}
          />
        ) : (
          <section className="empty">
            <h1 className="section-title">404 — not in this arena</h1>
            <p>
              {profileMatch
                ? 'That sensei/challenger is not in the sample data.'
                : startupMatch
                  ? 'That startup is not in this (sample) arena. The link may be from a future step.'
                  : 'That page does not exist in this preview.'}
            </p>
            <p><a className="btn btn-primary" href="#/">← Back to the Arena</a></p>
          </section>
        )}
      </main>

      <footer className="site-footer">
        <p className="footer-rule">🥋 Arena rule: <strong>roast the product, not the person.</strong></p>
        <p>
          RoastArena is a working name (availability not yet checked). Step 2 of 5 — submit, login,
          profile and share card as mock UI on sample data. No real accounts, nothing is saved.
        </p>
      </footer>
    </div>
  );
}
