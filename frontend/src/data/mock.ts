import type { Attack, Startup, StartupUpdate, User } from '../types';

/**
 * STEP 1 SAMPLE DATA ONLY.
 * Every startup, person, vote count and URL below is fictional.
 * URLs use example.com on purpose so nothing here looks like a real startup.
 * In Step 4 this file is replaced by real API calls (docs/API_CONTRACT.md).
 *
 * HP, attack_count and vote totals are DERIVED below with the same rule the
 * backend will use (HP: 100 - 5 per attack with >= 3 Useful votes, min 0),
 * so the mock can never disagree with itself.
 */

type StartupSeed = Omit<
  Startup,
  'hp' | 'attack_count' | 'total_funny_votes' | 'total_useful_votes'
>;

const seeds: StartupSeed[] = [
  {
    id: 'sample-startup-promptpantry',
    challenger_id: 'sample-user-meera',
    challenger_handle: 'meera_builds',
    name: 'PromptPantry',
    url: 'https://example.com/promptpantry',
    pitch: 'AI meal plans from whatever is left in your fridge.',
    screenshot_url: null,
    roast_level: 'extra_spicy',
    is_boss_of_day: true,
    created_at: '2026-12-22T04:30:00.000Z',
    updated_at: '2026-12-22T04:30:00.000Z',
  },
  {
    id: 'sample-startup-focusfrog',
    challenger_id: 'sample-user-arjun',
    challenger_handle: 'arjun_ships',
    name: 'FocusFrog',
    url: 'https://example.com/focusfrog',
    pitch: 'A Pomodoro frog that judges you when you open social media.',
    screenshot_url: null,
    roast_level: 'medium',
    is_boss_of_day: false,
    created_at: '2026-12-22T06:15:00.000Z',
    updated_at: '2026-12-22T06:15:00.000Z',
  },
  {
    id: 'sample-startup-napscore',
    challenger_id: 'sample-user-sana',
    challenger_handle: 'sana_sleepy',
    name: 'NapScore',
    url: 'https://example.com/napscore',
    pitch: 'Scores your afternoon nap and tells you if it ruined tonight.',
    screenshot_url: null,
    roast_level: 'mild',
    is_boss_of_day: false,
    created_at: '2026-12-21T09:00:00.000Z',
    updated_at: '2026-12-21T09:00:00.000Z',
  },
  {
    id: 'sample-startup-studysprint',
    challenger_id: 'sample-user-dev',
    challenger_handle: 'dev_does_cs',
    name: 'StudySprint',
    url: 'https://example.com/studysprint',
    pitch: 'Race friends to finish a chapter; loser buys chai.',
    screenshot_url: null,
    roast_level: 'extra_spicy',
    is_boss_of_day: false,
    created_at: '2026-12-20T12:00:00.000Z',
    updated_at: '2026-12-20T12:00:00.000Z',
  },
  {
    id: 'sample-startup-rentradar',
    challenger_id: 'sample-user-kabir',
    challenger_handle: 'kabir_rents',
    name: 'RentRadar',
    url: 'https://example.com/rentradar',
    pitch: 'Flags rental listings that look too good to be true.',
    screenshot_url: null,
    roast_level: 'medium',
    is_boss_of_day: false,
    created_at: '2026-12-19T08:00:00.000Z',
    updated_at: '2026-12-19T08:00:00.000Z',
  },
  {
    id: 'sample-startup-mememenu',
    challenger_id: 'sample-user-isha',
    challenger_handle: 'isha_eats',
    name: 'MemeMenu',
    url: 'https://example.com/mememenu',
    pitch: 'Turns a boring restaurant menu into a meme menu.',
    screenshot_url: null,
    roast_level: 'mild',
    is_boss_of_day: false,
    created_at: '2026-12-18T10:00:00.000Z',
    updated_at: '2026-12-18T10:00:00.000Z',
  },
];

export const MOCK_ATTACKS: Attack[] = [
  // PromptPantry (Boss of the Day)
  {
    id: 'sample-attack-pp1', startup_id: 'sample-startup-promptpantry',
    sensei_id: 'sample-user-rohan', sensei_handle: 'sensei_rohan',
    burn: 'Your fridge has 2 eggs and half a lemon and the AI said "truffle risotto". Bold.',
    real_problem: 'The demo suggests ingredients the user does not have, so the core promise breaks on the first try.',
    power_up: 'Hard-filter recipes to only the listed ingredients, and show a "missing 1 item" badge instead of inventing food.',
    funny_votes: 14, useful_votes: 9, created_at: '2026-12-22T05:10:00.000Z',
  },
  {
    id: 'sample-attack-pp2', startup_id: 'sample-startup-promptpantry',
    sensei_id: 'sample-user-priya', sensei_handle: 'priya_pm',
    burn: 'Landing page says "dinner in 30 seconds" then asks me 14 questions. That is a viva, not dinner.',
    real_problem: 'Signup friction before any value: users must finish onboarding before seeing a single meal plan.',
    power_up: 'Let people type 3 ingredients and see one plan with no account; ask for signup only to save it.',
    funny_votes: 11, useful_votes: 8, created_at: '2026-12-22T05:40:00.000Z',
  },
  {
    id: 'sample-attack-pp3', startup_id: 'sample-startup-promptpantry',
    sensei_id: 'sample-user-vikram', sensei_handle: 'vikram_vc_bait',
    burn: 'Every AI wrapper since 2023 is in this arena. What is your moat, a nicer font?',
    real_problem: 'No visible differentiation: no local grocery tie-in, no dietary data, no retention hook in the pitch.',
    power_up: 'Pick one wedge (e.g. hostel students, Jain/no-onion-garlic households) and own that landing page completely.',
    funny_votes: 7, useful_votes: 4, created_at: '2026-12-22T06:05:00.000Z',
  },
  {
    id: 'sample-attack-pp4', startup_id: 'sample-startup-promptpantry',
    sensei_id: 'sample-user-tara', sensei_handle: 'tara_tests',
    burn: 'The screenshot shows a salad. In this economy? Show me the 11pm maggi use case.',
    real_problem: 'Screenshot does not show the actual product output, so visitors cannot judge quality before clicking.',
    power_up: 'Replace the hero image with a real input-to-plan screenshot, ugly fridge photo included.',
    funny_votes: 5, useful_votes: 2, created_at: '2026-12-22T07:20:00.000Z',
  },
  // FocusFrog — one attack from a rookie sensei (drives the give-to-get
  // locked-state demo in Step 2: rookie_ria has 1 of the 2 required attacks)
  {
    id: 'sample-attack-ff1', startup_id: 'sample-startup-focusfrog',
    sensei_id: 'sample-user-ria', sensei_handle: 'rookie_ria',
    burn: 'A frog judging my screen time. I already have a screen-time report judging me, and it is free.',
    real_problem: 'The judgement is the whole pitch, but there is no stated payoff for staying focused beyond guilt.',
    power_up: 'Show one concrete reward loop: streaks that unlock frog outfits, or a weekly focus report worth screenshotting.',
    funny_votes: 4, useful_votes: 2, created_at: '2026-12-22T08:00:00.000Z',
  },
  // NapScore
  {
    id: 'sample-attack-ns1', startup_id: 'sample-startup-napscore',
    sensei_id: 'sample-user-rohan', sensei_handle: 'sensei_rohan',
    burn: 'An app to tell me my nap was bad. My mother already has this feature, free tier, unlimited.',
    real_problem: 'The score is not explained, so users cannot act on it or trust it.',
    power_up: 'Show the two inputs behind the score (duration + wake time) and one concrete tip per score band.',
    funny_votes: 9, useful_votes: 3, created_at: '2026-12-21T11:00:00.000Z',
  },
  {
    id: 'sample-attack-ns2', startup_id: 'sample-startup-napscore',
    sensei_id: 'sample-user-priya', sensei_handle: 'priya_pm',
    burn: 'It needs my sleep data, location and notifications. Sir, this is a nap.',
    real_problem: 'Permission ask is heavy for a lightweight utility; drop-off risk before first value.',
    power_up: 'Manual mode first: enter nap start/end, get a score. Ask for health permissions only after the first result.',
    funny_votes: 6, useful_votes: 1, created_at: '2026-12-21T13:30:00.000Z',
  },
  // StudySprint
  {
    id: 'sample-attack-ss1', startup_id: 'sample-startup-studysprint',
    sensei_id: 'sample-user-tara', sensei_handle: 'tara_tests',
    burn: 'Racing to finish a chapter is how you get speedrunners who learn nothing. Any% syllabus.',
    real_problem: 'The incentive rewards finishing fast, not understanding, so the learning outcome is undermined.',
    power_up: 'Add a 3-question check at the end; sprint only counts if you pass. Loser still buys chai.',
    funny_votes: 12, useful_votes: 6, created_at: '2026-12-20T14:00:00.000Z',
  },
  {
    id: 'sample-attack-ss2', startup_id: 'sample-startup-studysprint',
    sensei_id: 'sample-user-vikram', sensei_handle: 'vikram_vc_bait',
    burn: 'Needs friends, same chapter, same time. Triple coincidence simulator.',
    real_problem: 'Cold start: a solo user gets no value, and scheduling a race is more work than just studying.',
    power_up: 'Async mode: race a friend\'s recorded time, or race the clock with a personal-best ghost.',
    funny_votes: 8, useful_votes: 5, created_at: '2026-12-20T16:00:00.000Z',
  },
  {
    id: 'sample-attack-ss3', startup_id: 'sample-startup-studysprint',
    sensei_id: 'sample-user-priya', sensei_handle: 'priya_pm',
    burn: 'The chai bet is the best feature and it is not even in the app. It is in the pitch.',
    real_problem: 'The social payoff lives outside the product, so there is no loop bringing users back.',
    power_up: 'In-app streaks + a weekly "chai owed" leaderboard screenshot made for sharing.',
    funny_votes: 10, useful_votes: 3, created_at: '2026-12-20T18:00:00.000Z',
  },
  // RentRadar
  {
    id: 'sample-attack-rr1', startup_id: 'sample-startup-rentradar',
    sensei_id: 'sample-user-tara', sensei_handle: 'tara_tests',
    burn: 'Flags listings "too good to be true" — in this rent market, that is every listing with a window.',
    real_problem: 'No explanation of what signals trigger a flag, so users cannot tell a scam warning from a false alarm.',
    power_up: 'Show the exact red flags per listing (price vs area median, reused photos, advance-payment ask).',
    funny_votes: 13, useful_votes: 7, created_at: '2026-12-19T10:00:00.000Z',
  },
  // MemeMenu
  {
    id: 'sample-attack-mm1', startup_id: 'sample-startup-mememenu',
    sensei_id: 'sample-user-rohan', sensei_handle: 'sensei_rohan',
    burn: 'Funny once. Then I am just a person trying to order dal with extra steps.',
    real_problem: 'Novelty without repeat value: restaurants need orders, not one-time laughs.',
    power_up: 'Sell it as a QR-menu upsell: meme mode for fun, plain mode + "chef\'s pick" that actually lifts order value.',
    funny_votes: 8, useful_votes: 3, created_at: '2026-12-18T12:00:00.000Z',
  },
  {
    id: 'sample-attack-mm2', startup_id: 'sample-startup-mememenu',
    sensei_id: 'sample-user-vikram', sensei_handle: 'vikram_vc_bait',
    burn: 'Who pays for this, the restaurant or the customer? The pitch dodges like it owes rent.',
    real_problem: 'Buyer is unclear, so pricing and sales motion cannot be judged.',
    power_up: 'State the buyer and price on the landing page, even if it is "free for 10 cafes while we test".',
    funny_votes: 4, useful_votes: 4, created_at: '2026-12-18T15:00:00.000Z',
  },
  {
    id: 'sample-attack-mm3', startup_id: 'sample-startup-mememenu',
    sensei_id: 'sample-user-priya', sensei_handle: 'priya_pm',
    burn: 'Allergen info hidden behind a joke is a lawsuit speedrun.',
    real_problem: 'If meme text replaces dish descriptions, allergy/diet info can be lost or unclear.',
    power_up: 'Keep name, price and veg/allergen tags untouched; memes only in the description line.',
    funny_votes: 6, useful_votes: 2, created_at: '2026-12-18T17:00:00.000Z',
  },
];

export const MOCK_UPDATES: StartupUpdate[] = [
  {
    id: 'sample-update-pp1',
    startup_id: 'sample-startup-promptpantry',
    challenger_handle: 'meera_builds',
    title: 'Comeback arc: no more invented truffle',
    body: 'Sample update — recipes now hard-filter to your actual ingredients, with a "missing 1 item" badge. Onboarding questions cut from 14 to 3. Roast the new version, senseis.',
    created_at: '2026-12-22T09:00:00.000Z',
  },
  {
    id: 'sample-update-ss1',
    startup_id: 'sample-startup-studysprint',
    challenger_handle: 'dev_does_cs',
    title: 'Comeback arc: async races shipped',
    body: 'Sample update — you can now race a friend\'s recorded time whenever, plus a 3-question check before a sprint counts. Chai leaderboard is next.',
    created_at: '2026-12-21T08:00:00.000Z',
  },
];

/** PRD HP rule: 100 - 5 per attack marked Useful by 3+ users, minimum 0. */
export function computeHp(attacks: Attack[]): number {
  const qualifying = attacks.filter((a) => a.useful_votes >= 3).length;
  return Math.max(0, 100 - qualifying * 5);
}

export const MOCK_STARTUPS: Startup[] = seeds.map((seed) => {
  const attacks = MOCK_ATTACKS.filter((a) => a.startup_id === seed.id);
  return {
    ...seed,
    hp: computeHp(attacks),
    attack_count: attacks.length,
    total_funny_votes: attacks.reduce((sum, a) => sum + a.funny_votes, 0),
    total_useful_votes: attacks.reduce((sum, a) => sum + a.useful_votes, 0),
  };
});

/**
 * Sample users (Step 2). attack_count is DERIVED from MOCK_ATTACKS so the
 * give-to-get gate, profile stats and attack lists can never disagree.
 * avatar_url is null for everyone: the UI draws original CSS/SVG avatars
 * (no external images in the mock).
 */
type UserSeed = Omit<User, 'attack_count'>;

const userSeeds: UserSeed[] = [
  { id: 'sample-user-meera', handle: 'meera_builds', display_name: 'Meera (sample)', avatar_url: null, role: 'user', give_to_get_waived: true, created_at: '2026-12-18T04:30:00.000Z' },
  { id: 'sample-user-arjun', handle: 'arjun_ships', display_name: 'Arjun (sample)', avatar_url: null, role: 'user', give_to_get_waived: false, created_at: '2026-12-18T05:00:00.000Z' },
  { id: 'sample-user-sana', handle: 'sana_sleepy', display_name: 'Sana (sample)', avatar_url: null, role: 'user', give_to_get_waived: false, created_at: '2026-12-18T06:00:00.000Z' },
  { id: 'sample-user-dev', handle: 'dev_does_cs', display_name: 'Dev (sample)', avatar_url: null, role: 'user', give_to_get_waived: false, created_at: '2026-12-18T07:00:00.000Z' },
  { id: 'sample-user-kabir', handle: 'kabir_rents', display_name: 'Kabir (sample)', avatar_url: null, role: 'user', give_to_get_waived: false, created_at: '2026-12-18T08:00:00.000Z' },
  { id: 'sample-user-isha', handle: 'isha_eats', display_name: 'Isha (sample)', avatar_url: null, role: 'user', give_to_get_waived: false, created_at: '2026-12-18T09:00:00.000Z' },
  { id: 'sample-user-rohan', handle: 'sensei_rohan', display_name: 'Rohan (sample)', avatar_url: null, role: 'user', give_to_get_waived: false, created_at: '2026-12-18T10:00:00.000Z' },
  { id: 'sample-user-priya', handle: 'priya_pm', display_name: 'Priya (sample)', avatar_url: null, role: 'user', give_to_get_waived: false, created_at: '2026-12-18T11:00:00.000Z' },
  { id: 'sample-user-vikram', handle: 'vikram_vc_bait', display_name: 'Vikram (sample)', avatar_url: null, role: 'user', give_to_get_waived: false, created_at: '2026-12-18T12:00:00.000Z' },
  { id: 'sample-user-tara', handle: 'tara_tests', display_name: 'Tara (sample)', avatar_url: null, role: 'user', give_to_get_waived: false, created_at: '2026-12-18T13:00:00.000Z' },
  { id: 'sample-user-ria', handle: 'rookie_ria', display_name: 'Ria (sample)', avatar_url: null, role: 'user', give_to_get_waived: false, created_at: '2026-12-22T07:30:00.000Z' },
];

export const MOCK_USERS: User[] = userSeeds.map((seed) => ({
  ...seed,
  attack_count: MOCK_ATTACKS.filter((a) => a.sensei_id === seed.id).length,
}));

export function userByHandle(handle: string): User | undefined {
  return MOCK_USERS.find((u) => u.handle === handle);
}

/** Attacks a user has given (sensei side), newest first. */
export function attacksByUser(userId: string): Attack[] {
  return MOCK_ATTACKS.filter((a) => a.sensei_id === userId).sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );
}

/** Startups a user has submitted (challenger side), newest first. */
export function startupsByUser(userId: string): Startup[] {
  return MOCK_STARTUPS.filter((s) => s.challenger_id === userId).sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );
}

/** PRD give-to-get: 2 attacks posted before submitting, unless waived. */
export const GIVE_TO_GET_REQUIRED = 2;

export function giveToGetMet(user: User): boolean {
  return user.give_to_get_waived || user.attack_count >= GIVE_TO_GET_REQUIRED;
}

export function attacksFor(startupId: string): Attack[] {
  return MOCK_ATTACKS.filter((a) => a.startup_id === startupId);
}

export function updatesFor(startupId: string): StartupUpdate[] {
  return MOCK_UPDATES.filter((u) => u.startup_id === startupId);
}
