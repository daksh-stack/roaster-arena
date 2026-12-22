import { useEffect, useRef, useState } from 'react';
import ArenaFeed from './components/ArenaFeed';
import StartupPage from './components/StartupPage';
import CatSensei from './components/CatSensei';
import { MOCK_STARTUPS, attacksFor, updatesFor } from './data/mock';

/** Hash routing (Step 1, no router lib): #/ = Arena, #/startup/<id> = Startup page. */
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
  const startup = startupMatch
    ? MOCK_STARTUPS.find((s) => s.id === decodeURIComponent(startupMatch[1]))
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
        🧪 SAMPLE DATA — Step 1 mock preview. Every startup, attack and vote below is fictional.
      </div>

      <header className="site-header">
        <a className="logo" href="#/" aria-label="RoastArena — home">
          <CatSensei size={44} />
          <span className="logo-text">Roast<span className="logo-accent">Arena</span></span>
        </a>
        <nav className="site-nav" aria-label="Main">
          <a href="#/" aria-current={!startupMatch ? 'page' : undefined}>Arena</a>
          <button type="button" className="nav-disabled" disabled title="Submit flow arrives in Step 2">
            Submit <span className="step-tag">Step 2</span>
          </button>
          <button type="button" className="nav-disabled" disabled title="Login arrives in Step 2">
            Login <span className="step-tag">Step 2</span>
          </button>
        </nav>
      </header>

      <main id="main" ref={mainRef} className="container" tabIndex={-1}>
        {startupMatch && !startup ? (
          <section className="empty">
            <h1 className="section-title">404 — challenger not found</h1>
            <p>That startup is not in this (sample) arena. The link may be from a future step.</p>
            <p><a className="btn btn-primary" href="#/">← Back to the Arena</a></p>
          </section>
        ) : startup ? (
          <StartupPage
            startup={startup}
            attacks={attacksFor(startup.id)}
            updates={updatesFor(startup.id)}
          />
        ) : (
          <ArenaFeed startups={MOCK_STARTUPS} />
        )}
      </main>

      <footer className="site-footer">
        <p className="footer-rule">🥋 Arena rule: <strong>roast the product, not the person.</strong></p>
        <p>
          RoastArena is a working name (availability not yet checked). Step 1 of 5 — design system,
          Arena feed and Startup page on sample data. No accounts, no real startups, nothing is saved.
        </p>
      </footer>
    </div>
  );
}
