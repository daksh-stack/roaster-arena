import { describe, expect, it } from 'vitest';
import {
  toCreateStartupRequest,
  validateAttackForm,
  validateStartupForm,
  validateUpdateForm,
  validateUrl,
  type StartupFormValues,
} from '../validation';

const goodStartup: StartupFormValues = {
  name: 'PromptPantry',
  url: 'https://example.com',
  pitch: 'AI meal plans from whatever is in your fridge.',
  screenshot_url: '',
  roast_level: 'medium',
};

describe('validateUrl (contract URL rule)', () => {
  it('accepts http/https with a real domain and localhost', () => {
    expect(validateUrl('https://example.com/x', 'URL')).toBeUndefined();
    expect(validateUrl('http://localhost:3000', 'URL')).toBeUndefined();
  });

  it('rejects dangerous schemes, credentials, spaces, missing domain', () => {
    expect(validateUrl('javascript:alert(1)', 'URL')).toMatch(/http/);
    expect(validateUrl('data:text/html;base64,PHNjcmlwdD4=', 'URL')).toMatch(/http/);
    expect(validateUrl('https://user:pass@example.com', 'URL')).toMatch(/username or password/);
    expect(validateUrl('https://exa mple.com', 'URL')).toMatch(/spaces/);
    expect(validateUrl('example.com', 'URL')).toMatch(/valid URL/);
    expect(validateUrl('https://nodot', 'URL')).toMatch(/real domain/);
    expect(validateUrl('', 'URL')).toMatch(/required/);
  });

  it('rejects URLs over 2048 chars', () => {
    expect(validateUrl(`https://example.com/${'a'.repeat(2048)}`, 'URL')).toMatch(/2048/);
  });
});

describe('validateStartupForm', () => {
  it('passes a good form', () => {
    expect(validateStartupForm(goodStartup)).toEqual({});
  });

  it('flags every bad field at once', () => {
    const errors = validateStartupForm({
      name: 'x',
      url: 'nope',
      pitch: 'short',
      screenshot_url: 'also nope',
      roast_level: 'medium',
    });
    expect(Object.keys(errors).sort()).toEqual(['name', 'pitch', 'screenshot_url', 'url']);
  });

  it('enforces max lengths at the boundary', () => {
    expect(validateStartupForm({ ...goodStartup, name: 'n'.repeat(60) })).toEqual({});
    expect(validateStartupForm({ ...goodStartup, name: 'n'.repeat(61) }).name).toBeTruthy();
    expect(validateStartupForm({ ...goodStartup, pitch: 'p'.repeat(140) })).toEqual({});
    expect(validateStartupForm({ ...goodStartup, pitch: 'p'.repeat(141) }).pitch).toBeTruthy();
  });

  it('trims before measuring', () => {
    expect(validateStartupForm({ ...goodStartup, name: '  ab  ' })).toEqual({});
    expect(validateStartupForm({ ...goodStartup, pitch: '   short   ' }).pitch).toBeTruthy();
  });
});

describe('toCreateStartupRequest', () => {
  it('trims fields and maps empty screenshot to null', () => {
    expect(
      toCreateStartupRequest({ ...goodStartup, name: '  PromptPantry ', screenshot_url: '  ' }),
    ).toEqual({
      name: 'PromptPantry',
      url: 'https://example.com',
      pitch: goodStartup.pitch,
      screenshot_url: null,
      roast_level: 'medium',
    });
  });
});

describe('validateAttackForm / validateUpdateForm', () => {
  it('attack minimums and maximums', () => {
    expect(
      validateAttackForm({
        burn: 'b'.repeat(10),
        real_problem: 'p'.repeat(500),
        power_up: 'u'.repeat(10),
      }),
    ).toEqual({});
    const errors = validateAttackForm({
      burn: 'short',
      real_problem: 'p'.repeat(501),
      power_up: 'u'.repeat(281),
    });
    // power_up max is 500, so 281 is fine; burn + real_problem fail.
    expect(Object.keys(errors).sort()).toEqual(['burn', 'real_problem']);
    expect(validateAttackForm({ burn: 'b'.repeat(281), real_problem: 'p'.repeat(10), power_up: 'u'.repeat(10) }).burn).toBeTruthy();
  });

  it('update minimums and maximums', () => {
    expect(validateUpdateForm({ title: 'Fixed it', body: 'We changed the thing properly.' })).toEqual({});
    expect(Object.keys(validateUpdateForm({ title: 'no', body: 'short' })).sort()).toEqual(['body', 'title']);
    expect(validateUpdateForm({ title: 't'.repeat(121), body: 'b'.repeat(1001) }).title).toBeTruthy();
  });
});
