import type { User } from '../types';
import {
  GIVE_TO_GET_REQUIRED,
  MOCK_STARTUPS,
  attacksByUser,
  giveToGetMet,
  startupsByUser,
} from '../data/mock';
import Avatar from './Avatar';
import StartupCard from './StartupCard';
import MockUserSwitcher from './MockUserSwitcher';

/**
 * Profile (Step 2, mock). Every number is derived from the sample attacks /
 * startups — no separate invented stats. Sensei rankings/streaks are PRD
 * "later, not in MVP" and are deliberately absent.
 */
export default function ProfilePage({
  user,
  currentUser,
  onMockUserChange,
  isOwnPreview,
}: {
  user: User;
  currentUser: User | null;
  onMockUserChange: (handle: string) => void;
  isOwnPreview: boolean;
}) {
  const attacks = attacksByUser(user.id);
  const startups = startupsByUser(user.id);
  const funnyReceived = attacks.reduce((sum, a) => sum + a.funny_votes, 0);
  const usefulReceived = attacks.reduce((sum, a) => sum + a.useful_votes, 0);
  const startupName = (id: string) => MOCK_STARTUPS.find((s) => s.id === id)?.name ?? 'a startup';
  const met = giveToGetMet(user);

  return (
    <section aria-labelledby="profile-heading">
      {isOwnPreview && (
        <MockUserSwitcher currentUser={currentUser} onChange={onMockUserChange} id="mock-user-profile" />
      )}
      {isOwnPreview && currentUser?.handle !== user.handle && (
        <div className="mock-callout" role="note">
          👀 You are previewing as a visitor, so this page shows{' '}
          <strong>@{user.handle}</strong>&rsquo;s sample profile. Pick a mock user above to
          preview their own profile state. (Not a real login — OAuth is Step 3.)
        </div>
      )}

      <header className="profile-head">
        <Avatar handle={user.handle} size={88} />
        <div className="profile-id">
          <h1 id="profile-heading" className="profile-name">{user.display_name}</h1>
          <p className="profile-handle">
            @{user.handle}
            {user.role === 'admin' && <span className="badge badge-boss">Admin</span>}
            {user.give_to_get_waived && <span className="badge badge-medium">Give-to-get waived</span>}
          </p>
          <p className="card-meta">
            <span>
              {attacks.length > 0 && startups.length > 0
                ? '🥋 Sensei + ⚔️ Challenger'
                : attacks.length > 0
                  ? '🥋 Sensei'
                  : startups.length > 0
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
              </time>{' '}
              (sample)
            </span>
          </p>
        </div>
      </header>

      <div className="stat-grid" aria-label="Sample profile stats">
        <div className="stat">
          <span className="stat-value">{attacks.length}</span>
          <span className="stat-label">⚔️ Attacks given</span>
        </div>
        <div className="stat">
          <span className="stat-value">{startups.length}</span>
          <span className="stat-label">🚀 Startups submitted</span>
        </div>
        <div className="stat">
          <span className="stat-value">{funnyReceived}</span>
          <span className="stat-label">😂 Funny received</span>
        </div>
        <div className="stat">
          <span className="stat-value">{usefulReceived}</span>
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
            ? 'Submit is unlocked for this sample user.'
            : `Post ${GIVE_TO_GET_REQUIRED - user.attack_count} more attack(s) to unlock submitting a startup.`}
        </p>
        {isOwnPreview && (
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
        <p className="empty">
          No attacks yet in the sample data. Every sensei starts with a first strike.
        </p>
      ) : (
        attacks.map((a) => (
          <article key={a.id} className="attack">
            <header className="attack-head">
              <span className="attack-sensei">
                ⚔️ on <a href={`#/startup/${a.startup_id}`}>{startupName(a.startup_id)}</a>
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
            <div className="attack-fields">
              <div className="field field-burn">
                <h4>🔥 The burn</h4>
                <p>{a.burn}</p>
              </div>
              <div className="field field-problem">
                <h4>🎯 The real problem</h4>
                <p>{a.real_problem}</p>
              </div>
              <div className="field field-powerup">
                <h4>⚡ The power-up</h4>
                <p>{a.power_up}</p>
              </div>
            </div>
          </article>
        ))
      )}
      <p className="mock-note">Sample profile — every stat above is derived from the fictional sample data.</p>
    </section>
  );
}
