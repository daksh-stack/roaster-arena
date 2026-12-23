/**
 * Roast My Startup API types — field-for-field mirror of docs/API_CONTRACT.md.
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
  /** Admin responses only (Step 4 moderation). Absent for public reads. */
  hidden?: boolean;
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
  /** Current viewer's own votes; absent when logged out. */
  viewer_votes?: VoteKind[];
  created_at: string;
  /** Admin viewers only (Step 4 moderation). */
  hidden?: boolean;
  /** Profile attacks only: name of the startup that was attacked. */
  startup_name?: string;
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
  /** Admin list only. */
  reporter_handle?: string;
  /** Admin list only: startup name or attack burn excerpt. */
  target_label?: string | null;
  /** Admin list only: is the target currently hidden? */
  target_hidden?: boolean | null;
}

/** GET /auth/me: User plus the CSRF token for mutation headers (Step 4).
 *  Keep in memory only — never localStorage. */
export interface MeResponse extends User {
  csrf_token: string;
}

/** GET /startups feed envelope: page + current Boss (or null). */
export interface FeedResponse extends Paginated<Startup> {
  boss: Startup | null;
}

/** GET /users/{handle} public profile (Step 4). */
export interface ProfileResponse {
  user: User;
  startups: Startup[];
  /** Newest 50 visible attacks, each with startup_name. */
  attacks: Attack[];
  stats: {
    attacks_given: number;
    startups_submitted: number;
    funny_received: number;
    useful_received: number;
  };
}

/** GET /admin/audit-log entry. */
export interface AuditEntry {
  id: string;
  admin_id: string;
  admin_handle: string;
  action: string;
  target_type: string;
  target_id: string;
  details: Record<string, unknown>;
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
