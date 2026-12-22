import { describe, expect, it } from 'vitest';
import { CUES, flightAt } from '../night';
import { CUES as SUN, sunAt } from '../sunset';

const SIZES = [[1440, 900], [1920, 1080], [768, 1024], [390, 844], [375, 667]] as const;

describe.each(SIZES)('at %i by %i', (w, h) => {
  const loft = { x: w * 0.62, y: h * 0.7 };

  it('flies the ship out of the loft and sets it down without a jump', () => {
    const start = flightAt(CUES.launch[0], loft, w, h);
    expect(start.ship.x).toBeCloseTo(loft.x);
    expect(start.ship.y).toBeCloseTo(loft.y);
    for (let p = 0; p < 1; p += 0.002) {
      const [a, b] = [flightAt(p, loft, w, h), flightAt(p + 0.002, loft, w, h)];
      expect(Math.hypot(b.ship.x - a.ship.x, b.ship.y - a.ship.y)).toBeLessThan(Math.max(w, h) * 0.02);
      expect(b.ship.r).toBeGreaterThan(0);
    }
    const end = flightAt(1, loft, w, h);
    expect(end.ship.turn).toBeCloseTo(0);
    expect(end.flame).toBe(0);
    expect(end.ship.y).toBeLessThan(h);
  });

  it('covers the window in gold, then puts the sun under the horizon', () => {
    expect(sunAt(0, w, h).r).toBeGreaterThan(Math.hypot(w, h));
    const up = sunAt(SUN.gather[1], w, h);
    expect(up.y - up.r).toBeGreaterThan(0);
    const down = sunAt(1, w, h);
    expect(down.y).toBeGreaterThan(h * 0.5);
    expect(down.y - down.r).toBeLessThan(h * 0.56);
  });
});
