import type { User } from '../types';
import { GIVE_TO_GET_REQUIRED, giveToGetMet } from '../data/mock';

/**
 * Step 2 preview control — NOT a login. Real Google/GitHub OAuth lands in
 * Step 3; until then this switcher lets Daksh preview the signed-in states
 * (give-to-get locked / unlocked / waived / visitor) honestly labelled.
 * It changes nothing outside this browser tab and is never sent anywhere.
 */
export interface MockUserOption {
  /** handle, or 'visitor' for logged-out. */
  value: string;
  label: string;
}

export const MOCK_USER_OPTIONS: MockUserOption[] = [
  { value: 'visitor', label: '👀 Visitor (logged out)' },
  { value: 'rookie_ria', label: '🥋 @rookie_ria — 1 attack (give-to-get locked)' },
  { value: 'priya_pm', label: '🥋 @priya_pm — 4 attacks (unlocked)' },
  { value: 'meera_builds', label: '👑 @meera_builds — waiver (early user)' },
];

export default function MockUserSwitcher({
  currentUser,
  onChange,
  id = 'mock-user',
}: {
  currentUser: User | null;
  onChange: (handle: string) => void;
  id?: string;
}) {
  const value = currentUser ? currentUser.handle : 'visitor';
  return (
    <div className="mock-switcher">
      <label htmlFor={id}>
        🧪 Mock preview as{' '}
        <span className="mock-switcher-note">(not a real login — OAuth is Step 3)</span>
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {MOCK_USER_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
        {currentUser && !MOCK_USER_OPTIONS.some((o) => o.value === currentUser.handle) && (
          <option value={currentUser.handle}>@{currentUser.handle}</option>
        )}
      </select>
      <p className="mock-switcher-state" aria-live="polite">
        {!currentUser
          ? 'Visitor state: reading is free; posting/voting will need login.'
          : currentUser.give_to_get_waived
            ? `@${currentUser.handle}: give-to-get waived by admin (sample) — submit unlocked.`
            : giveToGetMet(currentUser)
              ? `@${currentUser.handle}: ${currentUser.attack_count}/${GIVE_TO_GET_REQUIRED} attacks — submit unlocked.`
              : `@${currentUser.handle}: ${currentUser.attack_count}/${GIVE_TO_GET_REQUIRED} attacks — submit still locked.`}
      </p>
    </div>
  );
}
