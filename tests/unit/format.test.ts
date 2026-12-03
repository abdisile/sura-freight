import { describe, expect, it } from 'vitest';

import { fallbackErrorKey, isNetworkError } from '../../packages/shared/src/errors';
import { elapsedSince, formatDay, formatEthiopianDay, formatMoment } from '../../packages/shared/src/format';

describe('dates and times (D-47)', () => {
  it('shows moments in Ethiopian time (UTC+3), whatever the device time zone', () => {
    expect(formatMoment('2026-11-28T09:05:00Z', 'en')).toBe('28 Nov 2026, 12:05 pm');
    expect(formatMoment('2026-11-28T22:30:00Z', 'en')).toBe('29 Nov 2026, 1:30 am');
  });

  it('shows a calendar date exactly as written (no day shift)', () => {
    expect(formatDay('2026-12-02', 'en')).toBe('2 Dec 2026');
    expect(formatDay('2026-12-02T23:59:00Z', 'en')).toBe('2 Dec 2026');
  });

  it('translates month names and keeps Western digits', () => {
    expect(formatDay('2026-11-28', 'am')).toMatch(/28/);
    expect(formatDay('2026-11-28', 'am')).not.toMatch(/Nov/);
    expect(formatDay('2026-11-28', 'om')).toMatch(/Sad/);
    expect(formatMoment('2026-11-28T09:05:00Z', 'am')).toMatch(/12:05/);
  });

  it('turns elapsed minutes into hours and days (312 min = 5 h 12 min)', () => {
    const now = Date.parse('2026-12-03T12:00:00Z');
    expect(elapsedSince('2026-12-03T06:48:00Z', now)).toEqual({ days: 0, hours: 5, minutes: 12 });
    expect(elapsedSince('2026-12-03T11:55:00Z', now)).toEqual({ days: 0, hours: 0, minutes: 5 });
    expect(elapsedSince('2026-12-01T09:00:00Z', now)).toEqual({ days: 2, hours: 3, minutes: 0 });
  });

  it('can show the Ethiopian calendar date alongside', () => {
    expect(formatEthiopianDay('2026-11-28', 'am')).toMatch(/2019/);
  });
});

describe('error messages (M7.1)', () => {
  it('says "no connection" only when the request never reached the server', () => {
    expect(fallbackErrorKey({ message: 'TypeError: Failed to fetch', code: '' })).toBe('errors.network');
    expect(fallbackErrorKey({ message: 'Load failed' })).toBe('errors.network');
    expect(fallbackErrorKey({ message: 'Network request failed' })).toBe('errors.network');
    expect(fallbackErrorKey({ message: 'fetch failed', code: 'ECONNREFUSED' })).toBe('errors.network');
    expect(isNetworkError({ status: 0, message: '' })).toBe(true);
  });

  it('says "something went wrong" when the server answered', () => {
    expect(fallbackErrorKey({ code: '23514', message: 'new row violates check constraint' })).toBe('errors.unknown');
    expect(fallbackErrorKey({ code: 'PGRST116', message: 'JSON object requested' })).toBe('errors.unknown');
    expect(fallbackErrorKey({ code: 'P0001', message: 'network of drivers is busy' })).toBe('errors.unknown');
    expect(fallbackErrorKey(null)).toBe('errors.unknown');
  });
});
