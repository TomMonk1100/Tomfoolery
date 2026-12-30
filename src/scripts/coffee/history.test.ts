import { describe, expect, it } from 'vitest';
import { openCup, packCup, pileOn, STEPS_BACK, type PackedCup } from './history';
import { createCup, CUP_PX } from './milk';
import { createToothpick } from './toothpick';

describe('undo', () => {
  it('goes back through cuts and toothpick strokes exactly, in the order they were made', () => {
    const cup = createCup();
    cup.press(0.5, 0.5);
    for (let i = 0; i < 120; i++) cup.pourTo(0.5, 0.5, 1 / 60);
    const rest = () => {
      while (cup.settle(0.25));
    };
    rest();
    const look = () => {
      const out = new Uint8ClampedArray(CUP_PX * CUP_PX * 4);
      cup.paint(out);
      return Buffer.from(out);
    };
    const pick = createToothpick(cup);
    const pile: PackedCup[] = [];
    const seen: Buffer[] = [];
    const keep = () => {
      seen.push(look());
      pileOn(pile, packCup(cup.snapshot()));
    };
    const line = (y: number) => {
      keep();
      pick.press([0.42, y]);
      for (let x = 0.43; x < 0.58; x += 0.01) pick.move([x, y], 1 / 60);
      pick.lift();
    };
    pick.press([0.06, 0.5]);
    pick.lift();
    line(0.42);
    line(0.46);
    keep();
    cup.cutTo(0.5, 0.3, 0.5, 0.7, 0);
    rest();
    line(0.58);
    expect(look().equals(seen[3])).toBe(false);
    while (pile.length) {
      cup.restore(openCup(pile.pop()!));
      expect(look().equals(seen.pop()!)).toBe(true);
    }
  });

  it('keeps a cup small, and lets the oldest go', () => {
    const cup = createCup();
    cup.press(0.5, 0.5);
    for (let i = 0; i < 180; i++) cup.pourTo(0.5, 0.5, 1 / 60);
    const packed = packCup(cup.snapshot());
    expect(packed.fields.reduce((sum, f) => sum + f.values.byteLength, 0)).toBeLessThan(900_000);
    const pile: number[] = [];
    for (let n = 0; n < STEPS_BACK + 5; n++) pileOn(pile, n);
    expect(pile).toHaveLength(STEPS_BACK);
    expect(pile[0]).toBe(5);
  });

  it('packs directly from snapshotView() with the same restored image as snapshot()', () => {
    const cup = createCup();
    cup.press(0.5, 0.5);
    for (let i = 0; i < 60; i++) cup.pourTo(0.5, 0.5, 1 / 60);
    const expected = new Uint8ClampedArray(CUP_PX * CUP_PX * 4);
    cup.paint(expected);

    const view = cup.snapshotView();
    const packed = packCup(view);
    cup.reset();
    cup.restore(openCup(packed));

    const actual = new Uint8ClampedArray(CUP_PX * CUP_PX * 4);
    cup.paint(actual);
    expect(Buffer.from(actual).equals(Buffer.from(expected))).toBe(true);
  });
});
