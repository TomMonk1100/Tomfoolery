import { describe, expect, it } from 'vitest';
import { frame, STUDY, sun } from '../composition';

describe('frozen kitchen', () => {
  it('locks the seed and low western light to the Texas afternoon', () => {
    expect(STUDY.seed).toBe(17);
    expect(sun.altitude).toBeGreaterThan(0);
    expect(sun.altitude).toBeLessThan(20);
    expect(sun.azimuth).toBeGreaterThan(240);
    expect(sun.azimuth).toBeLessThan(285);
  });

  it('shows the whole room at 16:9 and returns to it after a resize', () => {
    const wide = frame(1280, 720);
    expect(wide.scale).toBe(0.8);
    expect(wide.x).toBeCloseTo(0);
    expect(wide.y).toBeCloseTo(0);
    expect(wide.chairOffset).toBeCloseTo(0);
    frame(360, 420);
    expect(frame(1280, 720)).toEqual(wide);
  });

  it('keeps both ends of the action visible at 360 × 420', () => {
    const { x, scale, chairOffset } = frame(360, 420);
    expect(x + 505 * scale).toBeGreaterThan(0); // linen
    expect(x + (1340 + chairOffset) * scale).toBeLessThan(360); // cat
  });
});
