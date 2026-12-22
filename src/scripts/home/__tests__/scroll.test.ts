import { describe, expect, it } from 'vitest';
import { travel } from '../scroll';

describe('travel', () => {
  it('starts as the scene comes in and settles part way up', () => {
    expect(travel(1000, 800, 3000, 1000)).toEqual({ in: 0, out: 0 });
    expect(travel(700, 800, 3000, 1000).in).toBeCloseTo(0.5);
    expect(travel(400, 800, 3000, 1000).in).toBe(1);
  });
  it('starts from where it is when it already shows before any scrolling', () => {
    expect(travel(700, 800, 700, 1000).in).toBe(0);
    expect(travel(280, 800, 700, 1000).in).toBeCloseTo(1);
    expect(travel(0, 800, 0, 1000)).toEqual({ in: 1, out: 0 });
  });
  it('leaves over its own height', () => {
    expect(travel(-400, 800, 3000, 1000).out).toBe(0.5);
    expect(travel(-900, 800, 3000, 1000).out).toBe(1);
  });
});
