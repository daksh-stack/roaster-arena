import { useMemo, useState } from 'react';
import type { FeedTab, Startup } from '../types';
import StartupCard, { ROAST_LABELS, ScreenshotPlaceholder } from './StartupCard';
import HpBar from './HpBar';
import CatSensei from './CatSensei';

const TABS: { id: FeedTab; label: string; hint: string }[] = [
  { id: 'new', label: '🆕 New', hint: 'Fresh challengers, newest first' },
  { id: 'hottest', label: '🔥 Hottest', hint: 'Most attacks + votes' },
  { id: 'needs_attacks', label: '🎯 Needs Attacks', hint: 'Under 3 attacks — go be useful' },
];

/**
 * Tab definitions (Step 1, mirrored in docs/API_CONTRACT.md):
 * - new: created_at descending
 * - hottest: (attack_count * 10 + total votes) descending
 * - needs_attacks: attack_count < 3, oldest first (longest-waiting first)
 */
export function sortForTab(startups: Startup[], tab: FeedTab): Startup[] {
  const list = [...startups];
  switch (tab) {
    case 'new':
      return list.sort((a, b) => b.created_at.localeCompare(a.created_at));
    case 'hottest':
      return list.sort(
        (a, b) =>
          b.attack_count * 10 + b.total_funny_votes + b.total_useful_votes -
          (a.attack_count * 10 + a.total_funny_votes + a.total_useful_votes),
      );
    case 'needs_attacks':
      return list
        .filter((s) => s.attack_count < 3)
        .sort((a, b) => a.created_at.localeCompare(b.created_at));
  }
}

export default function ArenaFeed({ startups }: { startups: Startup[] }) {
  const [tab, setTab] = useState<FeedTab>('new');
  const boss = startups.find((s) => s.is_boss_of_day);
  // Step 2 polish: the Boss has its own panel above, so it is deduped out of
  // the grid (Step 1 review known issue). The API still returns it in tab
  // order — this is a display choice, noted in docs/API_CONTRACT.md.
  const visible = useMemo(
    () => sortForTab(startups, tab).filter((s) => !s.is_boss_of_day),
    [startups, tab],
  );
  const activeHint = TABS.find((t) => t.id === tab)?.hint;

  return (
    <>
      <section className="hero" aria-labelledby="hero-heading">
        <div className="hero-copy">
          <p className="hero-kicker">Founders enter. Senseis attack. Startups level up.</p>
          <h1 id="hero-heading" className="hero-title">
            Your startup.<br />
            <span className="hero-title-accent">Roasted properly.</span>
          </h1>
          <p className="hero-sub">
            Every attack has three moves: <strong>the burn</strong>, <strong>the real problem</strong>,
            and <strong>the power-up</strong>. Funny gets votes. Useful drains HP. Founders post a
            comeback arc when they fix it.
          </p>
          <p className="hero-note">
            Step 2 preview — submit, login &amp; profiles are mock UI. Everything below is sample data.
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
            <span className="boss-banner-note">Picked by admin · sample pick</span>
          </div>
          <div className="boss-body">
            <ScreenshotPlaceholder seed={boss.id} />
            <div className="boss-copy">
              <h2 className="boss-name">
                <a href={`#/startup/${boss.id}`}>{boss.name}</a>
              </h2>
              <p className="card-pitch">{boss.pitch}</p>
              <p className="card-meta">
                <span className={`badge badge-${boss.roast_level}`}>{ROAST_LABELS[boss.roast_level]}</span>
                <span>⚔️ {boss.attack_count} attacks</span>
                <span>by <a href={`#/profile/${boss.challenger_handle}`}>@{boss.challenger_handle}</a></span>
              </p>
              <HpBar hp={boss.hp} large />
              <a className="btn btn-primary" href={`#/startup/${boss.id}`}>
                Challenge the boss →
              </a>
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
        {visible.length === 0 ? (
          <p className="empty">No challengers here yet. (Sample data — real ones arrive after launch.)</p>
        ) : (
          <div className="grid">
            {visible.map((s) => (
              <StartupCard key={s.id} startup={s} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
