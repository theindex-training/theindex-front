import {
  REGISTRATION_SOURCE_KEY,
  cleanSource,
  forgetSource,
  rememberSource,
  storedSource,
} from './registration-source';

const DAY = 24 * 60 * 60 * 1000;

describe('registration source', () => {
  beforeEach(() => localStorage.clear());

  it('keeps the API rule: trimmed, lower case letters, digits and hyphens, up to 60', () => {
    expect(cleanSource(' Lozenets-Reception ')).toBe('lozenets-reception');
    expect(cleanSource('qr2')).toBe('qr2');
    expect(cleanSource('-poster')).toBeNull();
    expect(cleanSource('poster-')).toBeNull();
    expect(cleanSource('gym poster')).toBeNull();
    expect(cleanSource('<script>')).toBeNull();
    expect(cleanSource('a'.repeat(60))).toBe('a'.repeat(60));
    expect(cleanSource('a'.repeat(61))).toBeNull();
    expect(cleanSource(null)).toBeNull();
  });

  it('remembers a valid source and gives it back for 30 days', () => {
    const now = new Date('2026-12-07T10:00:00Z');
    rememberSource(localStorage, 'Instagram', now);
    expect(storedSource(localStorage, now)).toBe('instagram');
    expect(storedSource(localStorage, new Date(now.getTime() + 30 * DAY))).toBe(
      'instagram',
    );
    expect(
      storedSource(localStorage, new Date(now.getTime() + 31 * DAY)),
    ).toBeNull();
    // An expired one is dropped.
    expect(localStorage.getItem(REGISTRATION_SOURCE_KEY)).toBeNull();
  });

  it('keeps the earlier source when the new one is not valid, and forgets on request', () => {
    const now = new Date();
    rememberSource(localStorage, 'lozenets-reception', now);
    rememberSource(localStorage, 'not valid!', now);
    rememberSource(localStorage, null, now);
    expect(storedSource(localStorage, now)).toBe('lozenets-reception');
    forgetSource(localStorage);
    expect(storedSource(localStorage, now)).toBeNull();
  });

  it('ignores a broken stored value', () => {
    localStorage.setItem(REGISTRATION_SOURCE_KEY, '{broken');
    expect(storedSource(localStorage, new Date())).toBeNull();
  });
});
