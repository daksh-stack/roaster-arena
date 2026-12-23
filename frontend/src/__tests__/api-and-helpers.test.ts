import { describe, expect, it } from 'vitest';
import { ApiFailure, errorMessage, giveToGetMet, GIVE_TO_GET_REQUIRED } from '../api';
import { clampHp, hpTone } from '../components/HpBar';
import { shareCardSvg, shareText } from '../components/ShareCard';
import type { Attack, Startup, User } from '../types';

describe('errorMessage mapping', () => {
  it('unreachable backend gets the waking-up copy, not a raw error', () => {
    const err = new ApiFailure({
      status: 0,
      code: 'unreachable',
      message: 'Backend unreachable.',
      unreachable: true,
    });
    expect(errorMessage(err)).toMatch(/unreachable/);
    expect(errorMessage(err)).toMatch(/waking up/);
  });

  it('contract errors surface the server message', () => {
    const err = new ApiFailure({
      status: 403,
      code: 'give_to_get_required',
      message: 'Give before you get: post 2 attacks before submitting (you have 0 of 2).',
    });
    expect(errorMessage(err)).toBe(err.message);
  });

  it('unknown errors get generic copy', () => {
    expect(errorMessage(new Error('boom'))).toBe('Something went wrong. Try again.');
    expect(errorMessage('nope')).toBe('Something went wrong. Try again.');
    expect(errorMessage(null)).toBe('Something went wrong. Try again.');
  });

  it('ApiFailure carries status/code/fields for form mapping', () => {
    const err = new ApiFailure({
      status: 422,
      code: 'validation_failed',
      message: 'Some fields need fixing.',
      fields: { name: 'Name needs at least 2 characters.' },
    });
    expect(err.status).toBe(422);
    expect(err.fields?.name).toMatch(/at least 2/);
    expect(err.unreachable).toBe(false);
  });
});

const user = (attack_count: number, waived: boolean): User => ({
  id: 'u1',
  handle: 'tester',
  display_name: 'Tester',
  avatar_url: null,
  role: 'user',
  attack_count,
  give_to_get_waived: waived,
  created_at: '2026-12-23T00:00:00.000Z',
});

describe('giveToGetMet', () => {
  it('requires 2 attacks unless waived', () => {
    expect(GIVE_TO_GET_REQUIRED).toBe(2);
    expect(giveToGetMet(user(0, false))).toBe(false);
    expect(giveToGetMet(user(1, false))).toBe(false);
    expect(giveToGetMet(user(2, false))).toBe(true);
    expect(giveToGetMet(user(5, false))).toBe(true);
    expect(giveToGetMet(user(0, true))).toBe(true);
  });
});

describe('HP helpers', () => {
  it('clamps to 0..100', () => {
    expect(clampHp(-5)).toBe(0);
    expect(clampHp(0)).toBe(0);
    expect(clampHp(85)).toBe(85);
    expect(clampHp(140)).toBe(100);
  });

  it('tone thresholds', () => {
    expect(hpTone(100)).toBe('hp-high');
    expect(hpTone(71)).toBe('hp-high');
    expect(hpTone(70)).toBe('hp-mid');
    expect(hpTone(41)).toBe('hp-mid');
    expect(hpTone(40)).toBe('hp-low');
    expect(hpTone(0)).toBe('hp-low');
  });
});

const startup: Startup = {
  id: 's1',
  challenger_id: 'u2',
  challenger_handle: 'founder',
  name: 'Evil <script>alert(1)</script> Co',
  url: 'https://example.com',
  pitch: 'A pitch that is long enough.',
  screenshot_url: null,
  roast_level: 'extra_spicy',
  hp: 85,
  attack_count: 4,
  total_funny_votes: 9,
  total_useful_votes: 12,
  is_boss_of_day: false,
  created_at: '2026-12-23T00:00:00.000Z',
  updated_at: '2026-12-23T00:00:00.000Z',
};

const attack: Attack = {
  id: 'a1',
  startup_id: 's1',
  sensei_id: 'u1',
  sensei_handle: 'sensei_x',
  burn: 'Your hero says "synergy" & nothing else <b>at all</b>.',
  real_problem: 'Nobody can tell who this is for or what it costs.',
  power_up: 'One user, one pain, one price — above the fold.',
  funny_votes: 3,
  useful_votes: 5,
  created_at: '2026-12-23T00:00:00.000Z',
};

describe('share card text + SVG', () => {
  it('share text carries burn/problem/power-up, HP and link', () => {
    const text = shareText(attack, startup, 'https://arena.example/#/startup/s1');
    expect(text).toContain('85 HP left');
    expect(text).toContain(attack.burn);
    expect(text).toContain(attack.real_problem);
    expect(text).toContain(attack.power_up);
    expect(text).toContain('@sensei_x');
    expect(text).toContain('https://arena.example/#/startup/s1');
  });

  it('SVG escapes user text (no raw HTML/script injection)', () => {
    const svg = shareCardSvg(attack, startup, 'https://arena.example/#/startup/s1');
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).not.toContain('<script>alert(1)</script>');
    expect(svg).toContain('&lt;script&gt;');
    expect(svg).not.toContain('<b>at all</b>');
    expect(svg).toContain('THE BURN');
    expect(svg).toContain('THE REAL PROBLEM');
    expect(svg).toContain('THE POWER-UP');
    expect(svg).toContain('85 HP left');
  });
});
