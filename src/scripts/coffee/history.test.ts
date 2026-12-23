import { describe, expect, it } from 'vitest';
import { pileOn, STEPS_BACK, WHOLE_CUPS } from './history';
import { createCup, CUP_PX, type CupSnapshot, type InkSnapshot } from './milk';

describe('undo', () => {
  it('goes back through cuts and toothpick lines in the order they were made', () => {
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
    const pile: { snap?: CupSnapshot; ink?: InkSnapshot }[] = [];
    const seen: Buffer[] = [];
    const line = (y: number) => {
      seen.push(look());
      pileOn(pile, { ink: cup.inkSnapshot() });
      cup.inkTo(0.42, y, 0.58, y, 0.0045, 0.0045, 1);
    };
    line(0.42);
    line(0.46);
    seen.push(look());
    pileOn(pile, { snap: cup.snapshot() });
    cup.cutTo(0.5, 0.3, 0.5, 0.7, 0);
    rest();
    line(0.58);
    while (pile.length) {
      const back = pile.pop()!;
      if (back.snap) cup.restore(back.snap);
      else cup.inkRestore(back.ink!);
      expect(look().equals(seen.pop()!)).toBe(true);
    }
  });

  it('keeps thirty lines and more, but only so many whole cups', () => {
    const pile: { snap?: number; n: number }[] = [];
    for (let n = 0; n < 35; n++) pileOn(pile, { n });
    expect(pile).toHaveLength(35);
    for (let n = 35; n < 100; n++) pileOn(pile, { n });
    expect(pile).toHaveLength(STEPS_BACK);
    for (let n = 100; n < 100 + WHOLE_CUPS + 3; n++) pileOn(pile, { n, snap: n });
    expect(pile.filter((each) => each.snap)).toHaveLength(WHOLE_CUPS);
    expect(pile.map((each) => each.n)).toEqual(pile.map((_, i) => pile[0].n + i));
  });
});
