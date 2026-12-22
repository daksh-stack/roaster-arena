import type { CreateStartupRequest, RoastLevel } from './types';

/**
 * Client-side validation mirroring docs/API_CONTRACT.md limits exactly.
 * This is a UX courtesy only — the backend re-validates everything in
 * Step 3/4 and is the authority. If a limit changes, change the contract,
 * this file, and the backend in the same commit.
 */

export const LIMITS = {
  name: { min: 2, max: 60 },
  pitch: { min: 10, max: 140 },
  url: { max: 2048 },
} as const;

export const ROAST_LEVELS: RoastLevel[] = ['mild', 'medium', 'extra_spicy'];

export type StartupFormValues = {
  name: string;
  url: string;
  pitch: string;
  screenshot_url: string;
  roast_level: RoastLevel;
};

export type StartupFormErrors = Partial<
  Record<'name' | 'url' | 'pitch' | 'screenshot_url' | 'roast_level', string>
>;

/** Contract URL rule: http/https only, max 2048 chars, no credentials. */
export function validateUrl(raw: string, label: string): string | undefined {
  const value = raw.trim();
  if (!value) return `${label} is required.`;
  if (value.length > LIMITS.url.max) return `${label} must be ${LIMITS.url.max} characters or fewer.`;
  if (/\s/.test(value)) return `${label} cannot contain spaces.`;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return `${label} does not look like a valid URL — include https:// at the start.`;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return `${label} must start with http:// or https://.`;
  }
  if (parsed.username || parsed.password) {
    return `${label} cannot contain a username or password.`;
  }
  if (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost') {
    return `${label} needs a real domain, e.g. https://yourstartup.example`;
  }
  return undefined;
}

export function validateStartupForm(values: StartupFormValues): StartupFormErrors {
  const errors: StartupFormErrors = {};

  const name = values.name.trim();
  if (name.length < LIMITS.name.min) errors.name = `Name needs at least ${LIMITS.name.min} characters.`;
  else if (name.length > LIMITS.name.max) errors.name = `Name must be ${LIMITS.name.max} characters or fewer.`;

  const urlError = validateUrl(values.url, 'Startup URL');
  if (urlError) errors.url = urlError;

  const pitch = values.pitch.trim();
  if (pitch.length < LIMITS.pitch.min) errors.pitch = `Pitch needs at least ${LIMITS.pitch.min} characters — one honest line.`;
  else if (pitch.length > LIMITS.pitch.max) errors.pitch = `Pitch must be ${LIMITS.pitch.max} characters or fewer.`;

  if (values.screenshot_url.trim()) {
    const shotError = validateUrl(values.screenshot_url, 'Screenshot URL');
    if (shotError) errors.screenshot_url = shotError;
  }

  if (!ROAST_LEVELS.includes(values.roast_level)) {
    errors.roast_level = 'Pick a roast level.';
  }

  return errors;
}

/** Trimmed request body exactly as POST /startups will receive it (Step 4). */
export function toCreateStartupRequest(values: StartupFormValues): CreateStartupRequest {
  return {
    name: values.name.trim(),
    url: values.url.trim(),
    pitch: values.pitch.trim(),
    screenshot_url: values.screenshot_url.trim() ? values.screenshot_url.trim() : null,
    roast_level: values.roast_level,
  };
}

export const ATTACK_LIMITS = {
  burn: { min: 10, max: 280 },
  real_problem: { min: 10, max: 500 },
  power_up: { min: 10, max: 500 },
} as const;

export type AttackFormValues = { burn: string; real_problem: string; power_up: string };
export type AttackFormErrors = Partial<Record<keyof AttackFormValues, string>>;

const ATTACK_LABELS: Record<keyof AttackFormValues, string> = {
  burn: 'The burn',
  real_problem: 'The real problem',
  power_up: 'The power-up',
};

export function validateAttackForm(values: AttackFormValues): AttackFormErrors {
  const errors: AttackFormErrors = {};
  (Object.keys(ATTACK_LIMITS) as (keyof AttackFormValues)[]).forEach((field) => {
    const len = values[field].trim().length;
    const { min, max } = ATTACK_LIMITS[field];
    if (len < min) errors[field] = `${ATTACK_LABELS[field]} needs at least ${min} characters.`;
    else if (len > max) errors[field] = `${ATTACK_LABELS[field]} must be ${max} characters or fewer.`;
  });
  return errors;
}

export const UPDATE_LIMITS = {
  title: { min: 3, max: 120 },
  body: { min: 10, max: 1000 },
} as const;

export function validateUpdateForm(values: { title: string; body: string }) {
  const errors: Partial<Record<'title' | 'body', string>> = {};
  const title = values.title.trim().length;
  const body = values.body.trim().length;
  if (title < UPDATE_LIMITS.title.min)
    errors.title = `Title needs at least ${UPDATE_LIMITS.title.min} characters.`;
  else if (title > UPDATE_LIMITS.title.max)
    errors.title = `Title must be ${UPDATE_LIMITS.title.max} characters or fewer.`;
  if (body < UPDATE_LIMITS.body.min)
    errors.body = `Update needs at least ${UPDATE_LIMITS.body.min} characters — what actually changed?`;
  else if (body > UPDATE_LIMITS.body.max)
    errors.body = `Update must be ${UPDATE_LIMITS.body.max} characters or fewer.`;
  return errors;
}
