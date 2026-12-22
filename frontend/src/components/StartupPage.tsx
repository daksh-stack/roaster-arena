import { useCallback, useEffect, useState } from 'react';
import type { Attack, Startup, StartupDetail, User, VoteKind } from '../types';
import { api, ApiFailure, errorMessage } from '../api';
import {
  ATTACK_LIMITS,
  UPDATE_LIMITS,
  validateAttackForm,
  validateUpdateForm,
  type AttackFormValues,
} from '../validation';
import HpBar from './HpBar';
import { ROAST_LABELS, Screenshot } from './StartupCard';
import ShareCardModal from './ShareCard';
import ReportButton from './ReportButton';
import { ErrorState, LoadingState } from './States';

function AttackFields({ attack }: { attack: Attack }) {
  return (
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
  );
}

export { AttackFields };

function AttackCard({
  attack,
  startup,
  currentUser,
  onVote,
  onShare,
  voteError,
  votePending,
}: {
  attack: Attack;
  startup: Startup;
  currentUser: User | null;
  onVote: (attack: Attack, kind: VoteKind) => void;
  onShare: (attack: Attack) => void;
  voteError: string | null;
  votePending: boolean;
}) {
  const mine = currentUser?.id === attack.sensei_id;
  const voted = (kind: VoteKind) => attack.viewer_votes?.includes(kind) ?? false;
  const voteTitle = !currentUser
    ? 'Login to vote'
    : mine
      ? 'You cannot vote on your own attack'
      : undefined;
  return (
    <article className="attack">
      <header className="attack-head">
        <span className="attack-sensei">
          🥋 <a href={`#/profile/${attack.sensei_handle}`}>@{attack.sensei_handle}</a>
          {attack.hidden && <span className="badge badge-hidden">Hidden by admin</span>}
        </span>
        <time dateTime={attack.created_at}>
          {new Date(attack.created_at).toLocaleDateString('en-IN', {
            day: 'numeric', month: 'short', year: 'numeric',
          })}
        </time>
      </header>
      <AttackFields attack={attack} />
      <footer className="attack-votes">
        <button
          type="button"
          className={`vote vote-funny ${voted('funny') ? 'vote-on' : ''}`}
          aria-pressed={voted('funny')}
          disabled={!currentUser || mine || votePending}
          title={voteTitle}
          onClick={() => onVote(attack, 'funny')}
        >
          😂 Funny · {attack.funny_votes}
        </button>
        <button
          type="button"
          className={`vote vote-useful ${voted('useful') ? 'vote-on' : ''}`}
          aria-pressed={voted('useful')}
          disabled={!currentUser || mine || votePending}
          title={voteTitle}
          onClick={() => onVote(attack, 'useful')}
        >
          🧠 Useful · {attack.useful_votes}
        </button>
        <button type="button" className="vote vote-share" onClick={() => onShare(attack)}>
          📣 Share
        </button>
        {!mine && (
          <ReportButton targetType="attack" targetId={attack.id} currentUser={currentUser} />
        )}
        {!currentUser && <span className="fine-note">Login to vote — reading is free.</span>}
        {mine && <span className="fine-note">Your attack — no voting on your own strike.</span>}
        {voteError && (
          <span className="field-error" role="alert">{voteError}</span>
        )}
        <span className="sr-only">on {startup.name}</span>
      </footer>
    </article>
  );
}

function AttackComposer({
  startup,
  currentUser,
  onPosted,
}: {
  startup: Startup;
  currentUser: User | null;
  onPosted: (attack: Attack) => void;
}) {
  const [values, setValues] = useState<AttackFormValues>({ burn: '', real_problem: '', power_up: '' });
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const errors = validateAttackForm(values);

  if (!currentUser) {
    return (
      <div className="gate gate-locked">
        <h2>🥋 Login to attack</h2>
        <p>Visitors read everything free. Posting an attack needs an account.</p>
        <a className="btn btn-primary" href="#/login">Login with Google / GitHub</a>
      </div>
    );
  }
  if (currentUser.id === startup.challenger_id) {
    return (
      <div className="gate gate-locked">
        <h2>🛡️ Your own challenger</h2>
        <p>
          Challengers cannot attack their own startup. Read the attacks, fix the real
          problems, then post a comeback arc below.
        </p>
      </div>
    );
  }

  const field = (
    name: keyof AttackFormValues,
    label: string,
    placeholder: string,
    rows: number,
  ) => (
    <div className="form-field">
      <label htmlFor={`attack-${name}`}>
        {label}{' '}
        <span className="counter">
          {values[name].trim().length}/{ATTACK_LIMITS[name].max}
        </span>
      </label>
      <textarea
        id={`attack-${name}`}
        rows={rows}
        placeholder={placeholder}
        value={values[name]}
        maxLength={ATTACK_LIMITS[name].max + 40}
        aria-invalid={touched && !!errors[name]}
        aria-describedby={touched && errors[name] ? `attack-${name}-error` : undefined}
        onChange={(e) => setValues((v) => ({ ...v, [name]: e.target.value }))}
      />
      {touched && errors[name] && (
        <p className="field-error" id={`attack-${name}-error`}>{errors[name]}</p>
      )}
    </div>
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (Object.keys(errors).length > 0) return;
    setBusy(true);
    setServerError(null);
    try {
      const attack = await api.createAttack(startup.id, {
        burn: values.burn.trim(),
        real_problem: values.real_problem.trim(),
        power_up: values.power_up.trim(),
      });
      setValues({ burn: '', real_problem: '', power_up: '' });
      setTouched(false);
      onPosted(attack);
    } catch (err) {
      setServerError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form composer" onSubmit={submit} noValidate aria-labelledby="composer-heading">
      <h2 id="composer-heading" className="composer-title">⚔️ Launch your attack</h2>
      <p className="field-hint">
        Three moves, all required. Roast the product, not the person — attacks on the
        founder get reported and hidden.
      </p>
      {field('burn', '🔥 The burn', 'The sharp, funny line. Make it sting, keep it about the product.', 2)}
      {field('real_problem', '🎯 The real problem', 'What is actually broken for users? Be specific.', 3)}
      {field('power_up', '⚡ The power-up', 'The concrete fix you would ship first.', 3)}
      {serverError && (
        <p className="field-error" role="alert">{serverError}</p>
      )}
      <button type="submit" className="btn btn-primary btn-submit" disabled={busy}>
        {busy ? 'Attacking…' : '⚔️ Post attack'}
      </button>
    </form>
  );
}

function UpdateComposer({
  startup,
  onPosted,
}: {
  startup: Startup;
  onPosted: () => void;
}) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const errors = validateUpdateForm({ title, body });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (Object.keys(errors).length > 0) return;
    setBusy(true);
    setServerError(null);
    try {
      await api.createUpdate(startup.id, { title: title.trim(), body: body.trim() });
      setTitle('');
      setBody('');
      setTouched(false);
      onPosted();
    } catch (err) {
      setServerError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form composer" onSubmit={submit} noValidate aria-labelledby="update-heading">
      <h2 id="update-heading" className="composer-title">🌅 Post a comeback arc</h2>
      <p className="field-hint">Tell senseis what you changed because of their attacks.</p>
      <div className="form-field">
        <label htmlFor="update-title">
          Headline <span className="counter">{title.trim().length}/{UPDATE_LIMITS.title.max}</span>
        </label>
        <input
          id="update-title"
          type="text"
          placeholder="e.g. Comeback arc: onboarding is now 3 taps"
          value={title}
          maxLength={UPDATE_LIMITS.title.max + 20}
          aria-invalid={touched && !!errors.title}
          onChange={(e) => setTitle(e.target.value)}
        />
        {touched && errors.title && <p className="field-error">{errors.title}</p>}
      </div>
      <div className="form-field">
        <label htmlFor="update-body">
          What changed <span className="counter">{body.trim().length}/{UPDATE_LIMITS.body.max}</span>
        </label>
        <textarea
          id="update-body"
          rows={4}
          placeholder="What did you fix, what did you ignore, what is next?"
          value={body}
          maxLength={UPDATE_LIMITS.body.max + 40}
          aria-invalid={touched && !!errors.body}
          onChange={(e) => setBody(e.target.value)}
        />
        {touched && errors.body && <p className="field-error">{errors.body}</p>}
      </div>
      {serverError && (
        <p className="field-error" role="alert">{serverError}</p>
      )}
      <button type="submit" className="btn btn-primary btn-submit" disabled={busy}>
        {busy ? 'Posting…' : '🌅 Post comeback arc'}
      </button>
    </form>
  );
}

type DetailState =
  | { kind: 'loading' }
  | { kind: 'error'; error: unknown }
  | { kind: 'ready'; detail: StartupDetail };

export default function StartupPage({
  startupId,
  currentUser,
  onAuthChanged,
}: {
  startupId: string;
  currentUser: User | null;
  /** Called after posting an attack so give-to-get counts refresh. */
  onAuthChanged: () => void;
}) {
  const [state, setState] = useState<DetailState>({ kind: 'loading' });
  const [sharing, setSharing] = useState<Attack | null>(null);
  const [voteErrors, setVoteErrors] = useState<Record<string, string>>({});
  const [votePending, setVotePending] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      const detail = await api.startup(startupId);
      setState({ kind: 'ready', detail });
    } catch (error) {
      setState({ kind: 'error', error });
    }
  }, [startupId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (state.kind === 'loading') return <LoadingState label="Entering the arena…" />;
  if (state.kind === 'error') {
    const notFound = state.error instanceof ApiFailure && state.error.status === 404;
    return (
      <>
        <p><a className="back-link" href="#/">← Back to the Arena</a></p>
        {notFound ? (
          <section className="empty">
            <h1 className="section-title">404 — not in this arena</h1>
            <p>That startup does not exist, or it was hidden by an admin.</p>
            <p><a className="btn btn-primary" href="#/">← Back to the Arena</a></p>
          </section>
        ) : (
          <ErrorState error={state.error} onRetry={() => void load()} title="This startup did not load" />
        )}
      </>
    );
  }

  const { startup, attacks, updates } = state.detail;
  const isOwner = currentUser?.id === startup.challenger_id;

  const applyDetail = (fn: (d: StartupDetail) => StartupDetail) =>
    setState((prev) => (prev.kind === 'ready' ? { kind: 'ready', detail: fn(prev.detail) } : prev));

  /** Optimistic vote toggle with rollback to server truth on error. */
  const onVote = async (attack: Attack, kind: VoteKind) => {
    if (votePending[attack.id]) return; // one in-flight toggle per attack
    setVotePending((p) => ({ ...p, [attack.id]: true }));
    const wasActive = attack.viewer_votes?.includes(kind) ?? false;
    const snapshot = attack;
    setVoteErrors((e) => ({ ...e, [attack.id]: '' }));
    applyDetail((d) => ({
      ...d,
      attacks: d.attacks.map((a) =>
        a.id !== attack.id
          ? a
          : {
              ...a,
              funny_votes: a.funny_votes + (kind === 'funny' ? (wasActive ? -1 : 1) : 0),
              useful_votes: a.useful_votes + (kind === 'useful' ? (wasActive ? -1 : 1) : 0),
              viewer_votes: wasActive
                ? (a.viewer_votes ?? []).filter((k) => k !== kind)
                : [...(a.viewer_votes ?? []), kind],
            },
      ),
    }));
    try {
      const res = await api.vote(attack.id, kind, !wasActive);
      applyDetail((d) => ({
        ...d,
        startup: { ...d.startup, hp: res.startup_hp },
        attacks: d.attacks.map((a) =>
          a.id !== attack.id
            ? a
            : { ...a, funny_votes: res.funny_votes, useful_votes: res.useful_votes, viewer_votes: res.viewer_votes },
        ),
      }));
    } catch (err) {
      applyDetail((d) => ({
        ...d,
        attacks: d.attacks.map((a) => (a.id === attack.id ? snapshot : a)),
      }));
      setVoteErrors((e) => ({ ...e, [attack.id]: errorMessage(err) }));
    } finally {
      setVotePending((p) => ({ ...p, [attack.id]: false }));
    }
  };

  return (
    <>
      <p><a className="back-link" href="#/">← Back to the Arena</a></p>

      <section className="startup-hero" aria-labelledby="startup-name">
        <Screenshot startup={startup} />
        <div className="startup-copy">
          <div className="card-top">
            <h1 id="startup-name" className="startup-name">{startup.name}</h1>
            <span className={`badge badge-${startup.roast_level}`}>{ROAST_LABELS[startup.roast_level]}</span>
            {startup.is_boss_of_day && <span className="badge badge-boss">👑 Boss of the Day</span>}
            {startup.hidden && <span className="badge badge-hidden">Hidden by admin</span>}
          </div>
          <p className="startup-pitch">{startup.pitch}</p>
          <p className="card-meta">
            <span>
              Challenger: <a href={`#/profile/${startup.challenger_handle}`}>@{startup.challenger_handle}</a>
            </span>
            <span aria-hidden="true">·</span>
            <span>⚔️ {startup.attack_count} {startup.attack_count === 1 ? 'attack' : 'attacks'}</span>
          </p>
          <HpBar hp={startup.hp} large />
          <p className="hp-explainer">
            How HP works: every startup starts at <strong>100 HP</strong>. Each attack marked
            <strong> Useful by 3 or more people</strong> removes <strong>5 HP</strong> (minimum 0).
            Low HP = lots of real problems found — and a bigger comeback arc waiting.
          </p>
          <p className="startup-actions">
            <a className="btn btn-primary" href={startup.url} target="_blank" rel="noopener noreferrer">
              Visit startup ↗
            </a>
            {!isOwner && (
              <ReportButton targetType="startup" targetId={startup.id} currentUser={currentUser} />
            )}
          </p>
        </div>
      </section>

      {(updates.length > 0 || isOwner) && (
        <section aria-labelledby="comeback-heading" className="comeback">
          <h2 id="comeback-heading" className="section-title">🌅 Comeback arc</h2>
          {updates.length === 0 && (
            <p className="empty">No comeback arc yet. Fix something the senseis flagged, then tell them.</p>
          )}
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
          {isOwner && <UpdateComposer startup={startup} onPosted={() => void load()} />}
        </section>
      )}

      <section aria-labelledby="attacks-heading">
        <h2 id="attacks-heading" className="section-title">
          ⚔️ Attacks ({attacks.length})
        </h2>
        <p className="feed-hint">Sorted by Useful votes. Funny is fame; Useful drains HP.</p>
        {attacks.length === 0 ? (
          <p className="empty">
            No attacks yet. This challenger is standing in an empty arena, full HP, waiting.
            First sensei to strike gets the glory.
          </p>
        ) : (
          attacks.map((a) => (
            <AttackCard
              key={a.id}
              attack={a}
              startup={startup}
              currentUser={currentUser}
              onVote={(atk, kind) => void onVote(atk, kind)}
              onShare={setSharing}
              voteError={voteErrors[a.id] || null}
              votePending={!!votePending[a.id]}
            />
          ))
        )}
        <AttackComposer
          startup={startup}
          currentUser={currentUser}
          onPosted={(attack) => {
            applyDetail((d) => ({
              ...d,
              startup: { ...d.startup, attack_count: d.startup.attack_count + 1 },
              attacks: [...d.attacks, attack],
            }));
            onAuthChanged();
          }}
        />
      </section>

      {sharing && (
        <ShareCardModal attack={sharing} startup={startup} onClose={() => setSharing(null)} />
      )}
    </>
  );
}
