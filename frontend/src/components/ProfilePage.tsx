import { useCallback, useEffect, useState } from 'react';
import type { ProfileResponse, User } from '../types';
import { api, ApiFailure, GIVE_TO_GET_REQUIRED, giveToGetMet } from '../api';
import Avatar from './Avatar';
import StartupCard from './StartupCard';
import { AttackFields } from './StartupPage';
import { ErrorState, LoadingState } from './States';

/**
 * Profile (Step 4, real): GET /users/{handle}. Stats come from the API
 * (computed over visible attacks). Sensei rankings/streaks are PRD
 * "later, not in MVP" and deliberately absent.
 */
type ProfileState =
  | { kind: 'loading' }
  | { kind: 'error'; error: unknown }
  | { kind: 'ready'; profile: ProfileResponse };

export default function ProfilePage({
  handle,
  currentUser,
}: {
  handle: string;
  currentUser: User | null;
}) {
  const [state, setState] = useState<ProfileState>({ kind: 'loading' });

  const load = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      const profile = await api.profile(handle);
      setState({ kind: 'ready', profile });
    } catch (error) {
      setState({ kind: 'error', error });
    }
  }, [handle]);

  useEffect(() => {
    void load();
  }, [load]);

  if (state.kind === 'loading') return <LoadingState label="Loading profile…" />;
  if (state.kind === 'error') {
    const notFound = state.error instanceof ApiFailure && state.error.status === 404;
    return notFound ? (
      <section className="empty">
        <h1 className="section-title">404 — no such sensei</h1>
        <p>@{handle} is not in this arena (yet).</p>
        <p><a className="btn btn-primary" href="#/">← Back to the Arena</a></p>
      </section>
    ) : (
      <ErrorState error={state.error} onRetry={() => void load()} title="This profile did not load" />
    );
  }

  const { user, startups, attacks, stats } = state.profile;
  const isOwn = currentUser?.id === user.id;
  const met = giveToGetMet(user);

  return (
    <section aria-labelledby="profile-heading">
      <header className="profile-head">
        <Avatar handle={user.handle} avatarUrl={user.avatar_url} size={88} />
        <div className="profile-id">
          <h1 id="profile-heading" className="profile-name">{user.display_name}</h1>
          <p className="profile-handle">
            @{user.handle}
            {user.role === 'admin' && <span className="badge badge-boss">Admin</span>}
            {user.give_to_get_waived && <span className="badge badge-medium">Give-to-get waived</span>}
            {isOwn && <span className="badge badge-mild">That is you</span>}
          </p>
          <p className="card-meta">
            <span>
              {stats.attacks_given > 0 && stats.startups_submitted > 0
                ? '🥋 Sensei + ⚔️ Challenger'
                : stats.attacks_given > 0
                  ? '🥋 Sensei'
                  : stats.startups_submitted > 0
                    ? '⚔️ Challenger'
                    : '👀 Arena newcomer'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Joined{' '}
              <time dateTime={user.created_at}>
                {new Date(user.created_at).toLocaleDateString('en-IN', {
                  day: 'numeric', month: 'short', year: 'numeric',
                })}
              </time>
            </span>
          </p>
        </div>
      </header>

      <div className="stat-grid" aria-label="Profile stats">
        <div className="stat">
          <span className="stat-value">{stats.attacks_given}</span>
          <span className="stat-label">⚔️ Attacks given</span>
        </div>
        <div className="stat">
          <span className="stat-value">{stats.startups_submitted}</span>
          <span className="stat-label">🚀 Startups submitted</span>
        </div>
        <div className="stat">
          <span className="stat-value">{stats.funny_received}</span>
          <span className="stat-label">😂 Funny received</span>
        </div>
        <div className="stat">
          <span className="stat-value">{stats.useful_received}</span>
          <span className="stat-label">🧠 Useful received</span>
        </div>
      </div>

      <div className={`gate ${met ? 'gate-open' : 'gate-locked'}`}>
        <h2>
          {met ? '🔓' : '🔒'} Give-to-get:{' '}
          {user.give_to_get_waived
            ? 'waived by admin (early user)'
            : `${user.attack_count}/${GIVE_TO_GET_REQUIRED} attacks posted`}
        </h2>
        {!user.give_to_get_waived && (
          <div
            className="gate-progress"
            role="progressbar"
            aria-valuenow={Math.min(user.attack_count, GIVE_TO_GET_REQUIRED)}
            aria-valuemin={0}
            aria-valuemax={GIVE_TO_GET_REQUIRED}
            aria-label={`Give-to-get progress: ${user.attack_count} of ${GIVE_TO_GET_REQUIRED} attacks posted`}
          >
            <div
              className="gate-progress-fill"
              style={{ width: `${Math.min(100, (user.attack_count / GIVE_TO_GET_REQUIRED) * 100)}%` }}
            />
          </div>
        )}
        <p>
          {met
            ? 'Submit is unlocked.'
            : `Post ${GIVE_TO_GET_REQUIRED - user.attack_count} more attack(s) to unlock submitting a startup.`}
        </p>
        {isOwn && (
          <a className="btn btn-secondary" href="#/submit">Go to submit →</a>
        )}
      </div>

      {startups.length > 0 && (
        <>
          <h2 className="section-title">🚀 Challenger entries</h2>
          <div className="grid">
            {startups.map((s) => (
              <StartupCard key={s.id} startup={s} />
            ))}
          </div>
        </>
      )}

      <h2 className="section-title">🥋 Attacks by @{user.handle}</h2>
      {attacks.length === 0 ? (
        <p className="empty">No attacks yet. Every sensei starts with a first strike.</p>
      ) : (
        attacks.map((a) => (
          <article key={a.id} className="attack">
            <header className="attack-head">
              <span className="attack-sensei">
                ⚔️ on{' '}
                <a href={`#/startup/${a.startup_id}`}>{a.startup_name ?? 'a startup'}</a>
              </span>
              <span className="card-meta">
                <span>😂 {a.funny_votes}</span>
                <span aria-hidden="true">·</span>
                <span>🧠 {a.useful_votes}</span>
                <span aria-hidden="true">·</span>
                <time dateTime={a.created_at}>
                  {new Date(a.created_at).toLocaleDateString('en-IN', {
                    day: 'numeric', month: 'short', year: 'numeric',
                  })}
                </time>
              </span>
            </header>
            <AttackFields attack={a} />
          </article>
        ))
      )}
      {stats.attacks_given > attacks.length && (
        <p className="fine-note">Showing the newest {attacks.length} attacks.</p>
      )}
    </section>
  );
}
