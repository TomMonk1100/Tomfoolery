import { describe, expect, it } from 'vitest';
import { sunPosition } from '../../sky/astro';
import { BRECKENRIDGE_LAT, BRECKENRIDGE_LON, getZoneWallParts, resolveLocalWallTimeToUtcMs } from '../../sky/observer';
import { DEFAULT_SKY_WEATHER, wrap180 } from '../../sunroom/sky/types';
import { STOPS, legAt, shoot, timetable } from '../hours';

const sunAt = (ms: number) => sunPosition(new Date(ms), BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
const here = { view: 'town', weather: DEFAULT_SKY_WEATHER, lookUp: 0 } as const;

describe('timetable', () => {
  // Every three hours, on the solstices, an equinox, and both days the clocks change.
  const starts = [[2026, 6, 21], [2026, 12, 21], [2026, 9, 22], [2027, 3, 14], [2026, 11, 1]]
    .flatMap(([y, m, d]) => [0, 3, 6, 9, 12, 15, 18, 21].map((hour) => resolveLocalWallTimeToUtcMs(y, m, d, hour, 10)));

  it('only ever goes forward, and never takes longer than two days', () => {
    for (const now of starts) {
      const times = timetable(now);
      expect(times).toHaveLength(STOPS.length + 1);
      times.slice(1).forEach((time, i) => expect(time).toBeGreaterThan(times[i]));
      expect(times[times.length - 1] - now).toBeLessThan(48 * 3600_000);
    }
  });

  it('puts the sun where each stop needs it', () => {
    for (const now of starts) {
      const [, morning, noon, doodle, golden, evening, late, last] = timetable(now);
      expect(sunAt(morning).altitude).toBeCloseTo(4.5, 1);
      expect(sunAt(morning).azimuth).toBeLessThan(180);
      expect(Math.abs(sunAt(noon).azimuth - 180)).toBeLessThan(2);
      expect(sunAt(golden).altitude).toBeCloseTo(1.2, 1);
      expect(sunAt(golden).azimuth).toBeGreaterThan(180);
      expect(sunAt(evening).altitude).toBeCloseTo(-10, 1);
      expect(getZoneWallParts(new Date(doodle))).toMatchObject({ hour: 15, minute: 30 });
      expect(getZoneWallParts(new Date(late))).toMatchObject({ hour: 1, minute: 15 });
      expect(getZoneWallParts(new Date(last)).hour).toBe(3);
    }
  });
});

describe('legAt', () => {
  it('is at rest on every stop and at the top halfway between them', () => {
    for (let i = 0; i <= STOPS.length; i++) {
      expect(legAt(i)).toMatchObject({ stop: i, lift: 0, sink: 0, still: true });
      if (i < STOPS.length) expect(legAt(i + 0.5)).toMatchObject({ lift: 1, sink: 1, still: false });
    }
  });

  it('changes places only while the title is out of sight', () => {
    let before = legAt(0);
    for (let p = 0.005; p <= STOPS.length; p += 0.005) {
      const leg = legAt(p);
      if (leg.stop !== before.stop) {
        expect(leg.sink).toBe(1);
        expect(leg.lift).toBeGreaterThan(0.99);
      }
      before = leg;
    }
  });
});

describe('shoot', () => {
  const times = timetable(resolveLocalWallTimeToUtcMs(2026, 12, 21, 20, 30));

  it('moves smoothly from the window\'s own controls to the last stop', () => {
    let before = shoot(0, times, here);
    expect(before).toMatchObject({ view: 'town', utcMs: times[0], lookUp: 0, yawDeg: 160, cloudShift: 0 });
    for (let p = 0.01; p <= STOPS.length; p += 0.01) {
      const shot = shoot(p, times, here);
      expect(shot.utcMs).toBeGreaterThan(before.utcMs);
      expect(Math.abs(shot.lookUp - before.lookUp)).toBeLessThan(0.06);
      expect(Math.abs(wrap180(shot.yawDeg - before.yawDeg))).toBeLessThan(6.5);
      before = shot;
    }
    expect(shoot(STOPS.length, times, here)).toMatchObject({ view: 'ranch', utcMs: times[STOPS.length], lookUp: 0.5 });
  });

  it('clears the weather on the way out', () => {
    const storm = { ...here, weather: { ...DEFAULT_SKY_WEATHER, precipKind: 'heavy-rain', stormFactor: 1 } } as const;
    expect(shoot(0, times, storm).weather).toMatchObject({ precipKind: 'heavy-rain', stormFactor: 1 });
    expect(shoot(1, times, storm).weather).toMatchObject({ precipKind: 'none', stormFactor: 0 });
  });
});
