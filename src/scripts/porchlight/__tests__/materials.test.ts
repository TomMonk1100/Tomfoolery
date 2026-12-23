import { describe, expect, it } from 'vitest';
import { paperPixels, taperedEdges } from '../art/materials';
import { frame, STUDY } from '../composition';

describe('painted surfaces', () => {
  it('keeps the grain independent of framing and other seeds', () => {
    const original = paperPixels(STUDY.seed);
    frame(360, 420);
    expect(paperPixels(STUDY.seed + 1).some((v, i) => v !== original[i])).toBe(true);
    frame(1600, 900);
    expect(paperPixels(STUDY.seed).every((v, i) => v === original[i])).toBe(true);
    expect(original.some((v, i) => i % 4 === 3 && v > 128)).toBe(true);
  });

  it('joins both edges at the tips and reaches the chosen width in the middle', () => {
    expect(taperedEdges([0, 0, 10, 0, 20, 0, 30, 0], 3))
      .toEqual([[10, 2, 20, 2, 30, 0], [20, -2, 10, -2, 0, 0]]);
    expect(taperedEdges([4, 8, 4, 8, 4, 8, 4, 8], 2).flat().every(Number.isFinite)).toBe(true);
  });
});
