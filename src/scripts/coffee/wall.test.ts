import { describe, expect, it } from 'vitest';
import { layoutCups } from './wall';

const favourites = new Set([1, 2, 14, 27, 40, 53, 66, 79, 92]);

describe('layoutCups', () => {
  it('places every cup once, never overlapping or leaving the counter', () => {
    for (let cols = 3; cols <= 8; cols += 1) {
      for (let count = 0; count <= 100; count += 1) {
        const spots = layoutCups(Array.from({ length: count }, (_, i) => favourites.has(i)), cols);
        expect(spots.filter(Boolean)).toHaveLength(count);
        const taken = new Set<string>();
        for (const { col, row, big } of spots) {
          const size = big ? 2 : 1;
          expect(col).toBeGreaterThanOrEqual(1);
          expect(col + size * 2 - 1).toBeLessThanOrEqual(cols * 2);
          for (let r = row; r < row + size; r += 1) {
            for (let c = col; c < col + size * 2; c += 1) {
              expect(taken.has(`${r}:${c}`)).toBe(false);
              taken.add(`${r}:${c}`);
            }
          }
        }
      }
    }
  });

  it('centres a short last row', () => {
    const spots = layoutCups(new Array(2).fill(false), 8);
    expect(spots.map((spot) => spot.col)).toEqual([7, 9]);
  });

  it('never ends on a few stragglers or a favourite on its own', () => {
    for (let cols = 3; cols <= 8; cols += 1) {
      for (let count = cols; count <= 100; count += 1) {
        const spots = layoutCups(Array.from({ length: count }, (_, i) => favourites.has(i) || i === count - 1), cols);
        const bottom = Math.max(...spots.map((spot) => spot.row + (spot.big ? 1 : 0)));
        const last = spots.filter((spot) => spot.row + (spot.big ? 1 : 0) === bottom);
        const width = last.reduce((sum, spot) => sum + (spot.big ? 2 : 1), 0);
        expect(width, `${count} cups, ${cols} across`).toBeGreaterThanOrEqual(cols / 2);
        expect(last.every((spot) => spot.big)).toBe(false);
      }
    }
  });

  it('gives a lone favourite the middle', () => {
    expect(layoutCups([true], 8)).toEqual([{ col: 7, row: 1, big: true }]);
  });
});
