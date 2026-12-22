import { describe, expect, it } from 'vitest';
import { sunPosition } from '../../sky/astro';
import { BRECKENRIDGE_LAT, BRECKENRIDGE_LON, resolveLocalWallTimeToUtcMs } from '../../sky/observer';
import { nextSun } from '../hours';

const altitude = (ms: number) => sunPosition(new Date(ms), BRECKENRIDGE_LAT, BRECKENRIDGE_LON).altitude;

describe('nextSun', () => {
  // Every three hours, on the solstices, an equinox, and both days the clocks change.
  const starts = [[2026, 6, 21], [2026, 12, 21], [2026, 9, 22], [2027, 3, 14], [2026, 11, 1]]
    .flatMap(([y, m, d]) => [0, 3, 6, 9, 12, 15, 18, 21].map((hour) => resolveLocalWallTimeToUtcMs(y, m, d, hour, 10)));

  it.each([[4.5, true], [1.2, false], [-16, false]] as const)('finds the sun at %f degrees within a day', (degrees, rising) => {
    for (const now of starts) {
      const then = nextSun(now, degrees, rising);
      expect(then).toBeGreaterThanOrEqual(now);
      expect(then - now).toBeLessThan(25 * 3600_000);
      expect(altitude(then)).toBeCloseTo(degrees, 1);
      expect(altitude(then + 60_000) > altitude(then)).toBe(rising);
    }
  });
});
