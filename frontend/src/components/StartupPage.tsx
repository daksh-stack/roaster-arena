import { useState } from 'react';
import type { Attack, Startup, StartupUpdate, VoteKind } from '../types';
import HpBar from './HpBar';
import { ROAST_LABELS, ScreenshotPlaceholder } from './StartupCard';
import ShareCardModal from './ShareCard';
import { computeHp } from '../data/mock';

type LocalVotes = Record<string, Record<VoteKind, boolean>>;

function AttackCard({
  attack,
  localVotes,
  onToggle,
  onShare,
}: {
  attack: Attack;
  localVotes: Record<VoteKind, boolean>;
  onToggle: (attackId: string, kind: VoteKind) => void;
  onShare: (attack: Attack) => void;
}) {
  const toggle = (kind: VoteKind) => onToggle(attack.id, kind);

  return (
    <article className="attack">
      <header className="attack-head">
        <span className="attack-sensei">
          🥋 <a href={`#/profile/${attack.sensei_handle}`}>@{attack.sensei_handle}</a>
        </span>
        <time dateTime={attack.created_at}>
          {new Date(attack.created_at).toLocaleDateString('en-IN', {
            day: 'numeric', month: 'short', year: 'numeric',
          })}
        </time>
      </header>
      <div className="attack-fields">
        <div className="field field-burn">
          <h4>🔥 The burn</h4>
          <p>{attack.burn}</p>
        </div>
        <div className="field field-problem">
          <h4>🎯 The real problem</h4>
          <p>{attack.real_problem}</p>
        </div>
        <div className="field field-powerup">
          <h4>⚡ The power-up</h4>
          <p>{attack.power_up}</p>
        </div>
      </div>
      <footer className="attack-votes">
        <button
          type="button"
          className={`vote vote-funny ${localVotes.funny ? 'vote-on' : ''}`}
          aria-pressed={localVotes.funny}
          onClick={() => toggle('funny')}
        >
          😂 Funny · {attack.funny_votes + (localVotes.funny ? 1 : 0)}
        </button>
        <button
          type="button"
          className={`vote vote-useful ${localVotes.useful ? 'vote-on' : ''}`}
          aria-pressed={localVotes.useful}
          onClick={() => toggle('useful')}
        >
          🧠 Useful · {attack.useful_votes + (localVotes.useful ? 1 : 0)}
        </button>
        <button type="button" className="vote vote-share" onClick={() => onShare(attack)}>
          📣 Share
        </button>
        <span className="mock-note">Mock preview — votes are local only, not saved (real voting: Step 4)</span>
      </footer>
    </article>
  );
}

export default function StartupPage({
  startup,
  attacks,
  updates,
}: {
  startup: Startup;
  attacks: Attack[];
  updates: StartupUpdate[];
}) {
  // Step 1 mock preview: votes toggle locally only, nothing is saved or sent.
  // HP is still derived with the real PRD rule, so crossing the 3-Useful
  // threshold visibly drops HP exactly as the explainer says.
  const [localVotes, setLocalVotes] = useState<LocalVotes>({});
  const [sharing, setSharing] = useState<Attack | null>(null);
  const toggleVote = (attackId: string, kind: VoteKind) =>
    setLocalVotes((all) => ({
      ...all,
      [attackId]: {
        funny: all[attackId]?.funny ?? false,
        useful: all[attackId]?.useful ?? false,
        [kind]: !(all[attackId]?.[kind] ?? false),
      },
    }));
  const displayHp = computeHp(
    attacks.map((a) => ({
      ...a,
      useful_votes: a.useful_votes + (localVotes[a.id]?.useful ? 1 : 0),
    })),
  );

  const sortedAttacks = [...attacks].sort(
    (a, b) => b.useful_votes - a.useful_votes || b.funny_votes - a.funny_votes,
  );

  return (
    <>
      <p><a className="back-link" href="#/">← Back to the Arena</a></p>

      <section className="startup-hero" aria-labelledby="startup-name">
        <ScreenshotPlaceholder seed={startup.id} />
        <div className="startup-copy">
          <div className="card-top">
            <h1 id="startup-name" className="startup-name">{startup.name}</h1>
            <span className={`badge badge-${startup.roast_level}`}>{ROAST_LABELS[startup.roast_level]}</span>
            {startup.is_boss_of_day && <span className="badge badge-boss">👑 Boss of the Day</span>}
          </div>
          <p className="startup-pitch">{startup.pitch}</p>
          <p className="card-meta">
            <span>
              Challenger: <a href={`#/profile/${startup.challenger_handle}`}>@{startup.challenger_handle}</a>
            </span>
            <span aria-hidden="true">·</span>
            <span>⚔️ {startup.attack_count} {startup.attack_count === 1 ? 'attack' : 'attacks'}</span>
          </p>
          <HpBar hp={displayHp} large />
          <p className="hp-explainer">
            How HP works: every startup starts at <strong>100 HP</strong>. Each attack marked
            <strong> Useful by 3 or more people</strong> removes <strong>5 HP</strong> (minimum 0).
            Low HP = lots of real problems found — and a bigger comeback arc waiting.
          </p>
          <p className="startup-actions">
            <a className="btn btn-primary" href={startup.url} target="_blank" rel="noopener noreferrer">
              Visit startup ↗
            </a>
            <span className="mock-note">Sample link (example.com) — not a real startup</span>
          </p>
          <p>
            <button type="button" className="btn btn-ghost" disabled aria-describedby="report-note">
              🚩 Report
            </button>{' '}
            <span id="report-note" className="mock-note">Reporting switches on in Step 4 — not functional in this preview.</span>
          </p>
        </div>
      </section>

      {updates.length > 0 && (
        <section aria-labelledby="comeback-heading" className="comeback">
          <h2 id="comeback-heading" className="section-title">🌅 Comeback arc</h2>
          {updates.map((u) => (
            <article key={u.id} className="update">
              <h3>{u.title}</h3>
              <p>{u.body}</p>
              <p className="card-meta">
                <span><a href={`#/profile/${u.challenger_handle}`}>@{u.challenger_handle}</a></span>
                <span aria-hidden="true">·</span>
                <time dateTime={u.created_at}>
                  {new Date(u.created_at).toLocaleDateString('en-IN', {
                    day: 'numeric', month: 'short', year: 'numeric',
                  })}
                </time>
              </p>
            </article>
          ))}
        </section>
      )}

      <section aria-labelledby="attacks-heading">
        <h2 id="attacks-heading" className="section-title">
          ⚔️ Attacks ({attacks.length})
        </h2>
        <p className="feed-hint">
          Sorted by Useful votes. Posting an attack needs login + the backend (Steps 3–4) — the
          attack composer is deliberately not faked in this preview.
        </p>
        {sortedAttacks.length === 0 ? (
          <p className="empty">
            No attacks yet. This challenger is standing in an empty arena, full HP, waiting.
            First sensei to strike gets the glory.
          </p>
        ) : (
          sortedAttacks.map((a) => (
            <AttackCard
              key={a.id}
              attack={a}
              localVotes={localVotes[a.id] ?? { funny: false, useful: false }}
              onToggle={toggleVote}
              onShare={setSharing}
            />
          ))
        )}
      </section>

      {sharing && (
        <ShareCardModal
          attack={{
            ...sharing,
            funny_votes: sharing.funny_votes + (localVotes[sharing.id]?.funny ? 1 : 0),
            useful_votes: sharing.useful_votes + (localVotes[sharing.id]?.useful ? 1 : 0),
          }}
          startup={{ ...startup, hp: displayHp }}
          onClose={() => setSharing(null)}
        />
      )}
    </>
  );
}
