import { useCallback, useEffect, useRef, useState } from 'react';
import type { FeedTab, Startup } from '../types';
import { api } from '../api';
import StartupCard, { ROAST_LABELS, Screenshot } from './StartupCard';
import HpBar from './HpBar';
import CatSensei from './CatSensei';
import { EmptyState, ErrorState, LoadingState } from './States';

const TABS: { id: FeedTab; label: string; hint: string }[] = [
  { id: 'new', label: '🆕 New', hint: 'Fresh challengers, newest first' },
  { id: 'hottest', label: '🔥 Hottest', hint: 'Most attacks + votes' },
  { id: 'needs_attacks', label: '🎯 Needs Attacks', hint: 'Under 3 attacks — go be useful' },
];

type FeedState =
  | { kind: 'loading' }
  | { kind: 'error'; error: unknown }
  | { kind: 'ready'; startups: Startup[]; boss: Startup | null; nextCursor: string | null };

/** Arena feed wired to GET /startups (Step 4). Tabs + cursor load-more. */
export default function ArenaFeed() {
  const [tab, setTab] = useState<FeedTab>('new');
  const [state, setState] = useState<FeedState>({ kind: 'loading' });
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<unknown>(null);
  const requestSeq = useRef(0);

  const load = useCallback(async (forTab: FeedTab) => {
    const seq = ++requestSeq.current;
    setState({ kind: 'loading' });
    setMoreError(null);
    try {
      const page = await api.feed(forTab);
      if (requestSeq.current !== seq) return;
      setState({ kind: 'ready', startups: page.data, boss: page.boss, nextCursor: page.next_cursor });
    } catch (error) {
      if (requestSeq.current !== seq) return;
      setState({ kind: 'error', error });
    }
  }, []);

  useEffect(() => {
    void load(tab);
  }, [tab, load]);

  const loadMore = async () => {
    if (state.kind !== 'ready' || !state.nextCursor || loadingMore) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await api.feed(tab, state.nextCursor);
      setState((prev) => {
        if (prev.kind !== 'ready') return prev;
        const seen = new Set(prev.startups.map((s) => s.id));
        return {
          ...prev,
          startups: [...prev.startups, ...page.data.filter((s) => !seen.has(s.id))],
          boss: page.boss ?? prev.boss,
          nextCursor: page.next_cursor,
        };
      });
    } catch (error) {
      setMoreError(error);
    } finally {
      setLoadingMore(false);
    }
  };

  const boss = state.kind === 'ready' ? state.boss : null;
  const visible = state.kind === 'ready' ? state.startups.filter((s) => s.id !== boss?.id) : [];
  const activeHint = TABS.find((t) => t.id === tab)?.hint;

  return (
    <>
      <section className="hero" aria-labelledby="hero-heading">
        <div className="hero-copy">
          <p className="hero-kicker">Roast My Startup by Zelo — founders enter, senseis attack, startups level up.</p>
          <h1 id="hero-heading" className="hero-title">
            Your startup.<br />
            <span className="hero-title-accent">Roasted properly.</span>
          </h1>
          <p className="hero-sub">
            Every attack has three moves: <strong>the burn</strong>, <strong>the real problem</strong>,
            and <strong>the power-up</strong>. Funny gets votes. Useful drains HP. Founders post a
            comeback arc when they fix it.
          </p>
          <p className="hero-actions">
            <a className="btn btn-primary" href="#/submit">⚔️ Submit your startup</a>
            <a className="btn btn-secondary" href="#/login">🥋 Become a sensei</a>
          </p>
        </div>
        <div className="hero-mascot">
          <CatSensei size={150} />
          <p className="hero-mascot-caption">Sensei Miso, arena referee.<br />Roast the product, not the person.</p>
        </div>
      </section>

      {boss && (
        <section className="boss" aria-labelledby="boss-heading">
          <div className="boss-banner">
            <span id="boss-heading">👑 Boss of the Day</span>
            <span className="boss-banner-note">Picked by admin</span>
          </div>
          <div className="boss-body">
            <Screenshot startup={boss} />
            <div className="boss-copy">
              <h2 className="boss-name"><a href={`#/startup/${boss.id}`}>{boss.name}</a></h2>
              <p className="card-pitch">{boss.pitch}</p>
              <p className="card-meta">
                <span className={`badge badge-${boss.roast_level}`}>{ROAST_LABELS[boss.roast_level]}</span>
                <span>⚔️ {boss.attack_count} attacks</span>
                <span>by <a href={`#/profile/${boss.challenger_handle}`}>@{boss.challenger_handle}</a></span>
              </p>
              <HpBar hp={boss.hp} large />
              <a className="btn btn-primary" href={`#/startup/${boss.id}`}>Challenge the boss →</a>
            </div>
          </div>
        </section>
      )}

      <section aria-labelledby="feed-heading">
        <div className="feed-head">
          <h2 id="feed-heading" className="feed-title">The Arena</h2>
          <p className="feed-hint" aria-live="polite">{activeHint}</p>
        </div>
        <div className="tabs" role="group" aria-label="Arena feed sorting">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tab === t.id}
              className={`tab ${tab === t.id ? 'tab-active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {state.kind === 'loading' ? (
          <LoadingState />
        ) : state.kind === 'error' ? (
          <ErrorState error={state.error} onRetry={() => void load(tab)} title="The arena did not load" />
        ) : visible.length === 0 && !boss ? (
          <EmptyState title="The arena is empty — for now">
            <p>
              {tab === 'needs_attacks'
                ? 'Every challenger here already has 3+ attacks. Senseis are doing their job.'
                : 'No startups have entered yet. First challenger gets the whole arena to themselves.'}
            </p>
            <p><a className="btn btn-primary" href="#/submit">⚔️ Be the first challenger</a></p>
          </EmptyState>
        ) : (
          <>
            {visible.length === 0 ? (
              <p className="empty">Only the Boss is in this tab right now. Challenge them above, or switch tabs.</p>
            ) : (
              <div className="grid">
                {visible.map((s) => (
                  <StartupCard key={s.id} startup={s} />
                ))}
              </div>
            )}
            {moreError !== null && (
              <ErrorState error={moreError} onRetry={() => void loadMore()} title="More challengers did not load" />
            )}
            {state.nextCursor && (
              <p className="load-more">
                <button type="button" className="btn btn-secondary" onClick={() => void loadMore()} disabled={loadingMore}>
                  {loadingMore ? 'Loading…' : 'Load more challengers'}
                </button>
              </p>
            )}
          </>
        )}
      </section>
    </>
  );
}
