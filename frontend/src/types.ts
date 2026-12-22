/**
 * RoastArena API types — field-for-field mirror of docs/API_CONTRACT.md.
 * If a field changes here, change the contract in the same commit (and vice versa).
 * All timestamps are ISO 8601 UTC strings. All ids are opaque strings (UUIDs in prod).
 */

export type RoastLevel = 'mild' | 'medium' | 'extra_spicy';
export type VoteKind = 'funny' | 'useful';
export type UserRole = 'user' | 'admin';
export type FeedTab = 'new' | 'hottest' | 'needs_attacks';
export type ReportTargetType = 'startup' | 'attack';
export type ReportStatus = 'open' | 'actioned' | 'dismissed';

export interface User {
  id: string;
  handle: string;
  display_name: string;
  avatar_url: string | null;
  role: UserRole;
  /** Attacks this user has posted. Drives the give-to-get rule (>= 2 to submit). */
  attack_count: number;
  /** True when an admin waived give-to-get for this (early) user. */
  give_to_get_waived: boolean;
  created_at: string;
}

export interface Startup {
  id: string;
  challenger_id: string;
  challenger_handle: string;
  name: string;
  /** Founder-submitted product URL (http/https only, validated server-side). */
  url: string;
  /** One-line pitch, max 140 chars. */
  pitch: string;
  screenshot_url: string | null;
  roast_level: RoastLevel;
  /** 0..100. Starts at 100; -5 per attack with >= 3 Useful votes; min 0. */
  hp: number;
  attack_count: number;
  total_funny_votes: number;
  total_useful_votes: number;
  is_boss_of_day: boolean;
  created_at: string;
  updated_at: string;
}

export interface Attack {
  id: string;
  startup_id: string;
  sensei_id: string;
  sensei_handle: string;
  /** The burn — max 280 chars. Roast the product, not the person. */
  burn: string;
  /** The real problem — max 500 chars. */
  real_problem: string;
  /** The power-up (concrete fix) — max 500 chars. */
  power_up: string;
  funny_votes: number;
  useful_votes: number;
  /** Current viewer's own votes; null/absent when logged out. Step 4+. */
  viewer_votes?: VoteKind[];
  created_at: string;
}

export interface StartupUpdate {
  id: string;
  startup_id: string;
  challenger_handle: string;
  /** Comeback-arc headline, max 120 chars. */
  title: string;
  /** What changed, max 1000 chars. */
  body: string;
  created_at: string;
}

/** GET /startups/{id} response body. */
export interface StartupDetail {
  startup: Startup;
  attacks: Attack[];
  updates: StartupUpdate[];
}

export interface Report {
  id: string;
  reporter_id: string;
  target_type: ReportTargetType;
  target_id: string;
  reason: string;
  status: ReportStatus;
  created_at: string;
}

/** Every list endpoint returns this envelope. Cursor = opaque string. */
export interface Paginated<T> {
  data: T[];
  next_cursor: string | null;
}

/** Uniform error envelope for every non-2xx response. */
export interface ApiError {
  error: {
    code: string;
    message: string;
    /** Field-level validation messages, keyed by field name, when applicable. */
    fields?: Record<string, string>;
  };
}

// ---- Request bodies (see docs/API_CONTRACT.md) ----

export interface CreateStartupRequest {
  name: string;
  url: string;
  pitch: string;
  screenshot_url?: string | null;
  roast_level: RoastLevel;
}

export interface CreateAttackRequest {
  burn: string;
  real_problem: string;
  power_up: string;
}

export interface VoteRequest {
  kind: VoteKind;
  /** true = add vote, false = remove vote. One vote per user per attack per kind. */
  active: boolean;
}

export interface VoteResponse {
  attack_id: string;
  funny_votes: number;
  useful_votes: number;
  viewer_votes: VoteKind[];
  /** Startup HP after this vote (may drop when an attack crosses 3 Useful). */
  startup_hp: number;
}

export interface CreateUpdateRequest {
  title: string;
  body: string;
}

export interface CreateReportRequest {
  target_type: ReportTargetType;
  target_id: string;
  reason: string;
}
