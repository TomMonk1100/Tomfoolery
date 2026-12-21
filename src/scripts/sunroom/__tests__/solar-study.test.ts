import { describe, expect, it } from 'vitest';
import { sunPosition } from '../../sky/astro';
import { BRECKENRIDGE_LAT, BRECKENRIDGE_LON, formatLocalTime, getLocalDayBounds } from '../../sky/observer';
import { nextSunTransition, solarStudyRange } from '../sky/solar-study';

const minute = 60_000;
const altitude = (ms: number) => sunPosition(new Date(ms), BRECKENRIDGE_LAT, BRECKENRIDGE_LON).altitude;

describe('Breckenridge solar studies', () => {
  it.each([
    '2026-01-15T18:00:00Z',
    '2026-03-08T18:00:00Z',
    '2026-06-21T18:00:00Z',
    '2026-11-01T18:00:00Z',
    '2026-12-21T18:00:00Z',
  ])('brackets both horizon crossings on %s', (date) => {
    const now = Date.parse(date);
    const rise = solarStudyRange(now, 'sunrise');
    const set = solarStudyRange(now, 'sunset');
    const sunrise = rise.from + 45 * minute;
    const sunset = set.from + 50 * minute;
    const bounds = getLocalDayBounds(new Date(now));
    expect(sunrise).toBeGreaterThan(bounds.startMs);
    expect(sunset).toBeLessThan(bounds.endMs);
    expect(rise.to - sunrise).toBe(50 * minute);
    expect(set.to - sunset).toBe(45 * minute);
    expect(altitude(sunrise - 30_000)).toBeLessThan(-0.83);
    expect(altitude(sunrise + 30_000)).toBeGreaterThan(-0.83);
    expect(altitude(sunset - 30_000)).toBeGreaterThan(-0.83);
    expect(altitude(sunset + 30_000)).toBeLessThan(-0.83);
  });

  it('uses the local calendar date even when UTC has advanced', () => {
    const late = Date.parse('2026-06-22T03:00:00Z');
    const sameLocalDay = Date.parse('2026-06-21T18:00:00Z');
    expect(solarStudyRange(late, 'sunrise')).toEqual(solarStudyRange(sameLocalDay, 'sunrise'));
    expect(solarStudyRange(late, 'sunset')).toEqual(solarStudyRange(sameLocalDay, 'sunset'));
  });

  it('labels sunrise, sunset, civil dusk and the following day in order', () => {
    const noon = Date.parse('2026-06-21T18:00:00Z');
    const sunrise = solarStudyRange(noon, 'sunrise').from + 45 * minute;
    const sunset = solarStudyRange(noon, 'sunset').from + 50 * minute;
    expect(nextSunTransition(sunrise - minute)).toBe(`Sunrise ${formatLocalTime(sunrise)}`);
    expect(nextSunTransition(sunrise + minute)).toBe(`Sunset ${formatLocalTime(sunset)}`);
    const duskLabel = nextSunTransition(sunset + minute);
    expect(duskLabel).toMatch(/^Dusk ends \d+:\d\d (AM|PM)$/);
    let lo = sunset;
    let hi = sunset + 120 * minute;
    while (hi - lo > 1000) {
      const mid = (lo + hi) / 2;
      if (altitude(mid) > -6) lo = mid;
      else hi = mid;
    }
    expect(duskLabel).toBe(`Dusk ends ${formatLocalTime((lo + hi) / 2)}`);
    const nextDay = getLocalDayBounds(new Date(noon)).endMs + minute;
    const tomorrow = solarStudyRange(nextDay, 'sunrise').from + 45 * minute;
    expect(tomorrow).toBeGreaterThan(sunset);
    expect(nextSunTransition(sunset + 180 * minute)).toBe(`Sunrise ${formatLocalTime(tomorrow)}`);
  });
});

it('excludes a long pause from the 12 second solar preview', async () => {
  const { SkyWindowEngine } = await import('../sky/engine-v2');
  const { vi } = await import('vitest');
  const now = vi.spyOn(performance, 'now').mockReturnValue(4000);
  try {
    const engine = Object.assign(Object.create(SkyWindowEngine.prototype), {
      timelapseActive: true, timelapseStartMs: 1000, timelapsePausedAtMs: null,
      travelPausedAtMs: null, wanderStartedMs: 0,
      clock: { pause: vi.fn(), resume: vi.fn() },
      scheduler: { setPaused: vi.fn(), invalidate: vi.fn() }, emitUi: vi.fn(),
    });
    engine.setPaused(true);
    now.mockReturnValue(24000);
    engine.setPaused(true);
    engine.setPaused(false);
    expect(engine.timelapseActive).toBe(true);
    expect(performance.now() - engine.timelapseStartMs).toBe(3000);
    expect(engine.timelapsePausedAtMs).toBeNull();
  } finally {
    now.mockRestore();
  }
});
