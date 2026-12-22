import { describe, expect, it } from 'vitest';
import { CUES, shotAt } from '../dive';

const O = { x: 280, y: 330, r: 58 };
const SIZES = [[1440, 900], [1920, 1080], [768, 1024], [390, 844], [375, 667]] as const;

describe('shotAt', () => {
  it('starts with the cup sitting in the letter it jumps out of', () => {
    const { cup, bloom, flood } = shotAt(0, O, 1440, 900);
    expect(cup.x).toBeCloseTo(O.x);
    expect(cup.y).toBeCloseTo(O.y);
    expect(cup.r * 330).toBeCloseTo(O.r);
    expect([bloom.r, flood]).toEqual([0, 0]);
  });
  it.each(SIZES)('never jumps from one step to the next at %i by %i', (w, h) => {
    for (let p = 0; p < 1; p += 0.002) {
      const [a, b] = [shotAt(p, O, w, h), shotAt(p + 0.002, O, w, h)];
      for (const part of ['cup', 'pup'] as const) {
        expect(Math.hypot(b[part].x - a[part].x, b[part].y - a[part].y)).toBeLessThan(Math.max(w, h) * 0.05);
      }
      expect(Math.hypot(b.bloom.x - a.bloom.x, b.bloom.y - a.bloom.y)).toBeLessThan(Math.max(w, h) * 0.03);
    }
  });
  it.each(SIZES)('covers the window in pink before the camera backs out at %i by %i', (w, h) => {
    expect(shotAt(CUES.flood[1], O, w, h).flood).toBeGreaterThan(Math.hypot(w, h));
  });
});
