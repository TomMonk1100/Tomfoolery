import { describe, expect, it } from 'vitest';
import { DAYS_IN_YEAR, dayAt, dayKey, dayName, dayNumber, isDay, parseDay } from '../calendar';

describe('calendar without a year', () => {
  it('numbers every day once and gets it back', () => {
    const seen = new Set<string>();
    for (let n = 1; n <= DAYS_IN_YEAR; n += 1) {
      const day = dayAt(n);
      expect(dayNumber(day)).toBe(n);
      seen.add(dayKey(day));
    }
    expect(seen.size).toBe(DAYS_IN_YEAR);
    expect(seen.has('02-29')).toBe(true);
  });

  it('wraps around New Year in both directions', () => {
    expect(dayName(dayAt(0))).toBe('December 31');
    expect(dayName(dayAt(DAYS_IN_YEAR + 1))).toBe('January 1');
  });

  it('only accepts real days from the address bar', () => {
    expect(parseDay('12-22')).toEqual({ m: 12, d: 22 });
    expect(parseDay('02-29')).toEqual({ m: 2, d: 29 });
    for (const bad of ['02-30', '13-01', '00-10', '1-2', 'soon', '', null]) expect(parseDay(bad)).toBeNull();
    expect(isDay(4, 31)).toBe(false);
  });
});
