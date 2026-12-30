import { describe, expect, it } from 'vitest';
import { SCENES, THINGS, TOM } from '../../data/heights';
import { CM, count, fit, fromHash, read, say, ticks, toHash, verdict, versus } from './measure';

describe('reading a height', () => {
  it.each([
    [`5'6"`, 66], ['5’6”', 66], ['5 6', 66], ['5ft 6', 66], ['5 ft 6 in', 66], ['5 foot 6', 66], ['5-6', 66],
    [`5'`, 60], ['5.5 ft', 66], ['66 in', 66], ['66', 66], ['6', 72], [`5' 10.5"`, 70.5], [`6'8''`, 80],
  ])('%s', (text, inches) => expect(read(text, 'ft')).toBeCloseTo(inches));
  it.each([['168 cm', 'ft'], ['168', 'cm'], ['1.68 m', 'ft'], ['1.68', 'cm'], ['1,68', 'cm'], ['168', 'ft']] as const)('%s in %s', (text, unit) =>
    expect(read(text, unit)! * CM).toBeCloseTo(168));
  it.each(['', 'tall', '5 ft 14', '5 6 7'])('says no to "%s"', (text) => expect(read(text, 'ft')).toBeNull());
  it('reads back everything it writes', () => {
    for (let inches = 12; inches <= 108; inches++) {
      expect(read(say(inches, 'ft'), 'ft')).toBe(inches);
      expect(read(say(inches, 'ft', true), 'ft')).toBe(inches);
      expect(Math.abs(read(say(inches, 'cm'), 'cm')! - inches)).toBeLessThan(0.25);
    }
  });
});

describe('what it says', () => {
  it('compares you with Tom', () => {
    expect(verdict(66, 'ft')).toBe('You’re 14 inches shorter than me. You come up to my shoulders.');
    expect(verdict(79, 'ft')).toContain('1 inch shorter');
    expect(verdict(40, 'ft')).toContain('3 ft 4 in shorter');
    expect(verdict(82, 'ft')).toContain('2 inches taller');
    expect(verdict(TOM, 'cm')).toContain('same height');
  });
  it('has something to say about every thing', () => {
    for (const { id } of THINGS) expect(versus(id, 66)).toMatch(/^[A-Z].+\.$/);
    expect(versus('door', 66)).toContain('exactly as tall');
    expect(versus('giraffe', 72)).toBe('A tall giraffe is 2.7 of me, or 3 of you.');
    expect(versus('goliath', 66)).toContain('2 ft 10 in more than me');
    expect(versus('ark', 66, 'cm')).toContain('133.4 m');
    expect(versus('card', 66)).toContain('≈22.9 Pokémon cards');
  });
});

describe('fitting', () => {
  it('fills the height when there is room, and the width when there is not', () => {
    expect(fit([{ tall: 80, wide: 34, least: 60 }, { tall: 66, wide: 23, least: 60 }], 1000, 400, 10)).toBe(5);
    const crowd = Array.from({ length: 6 }, () => ({ tall: 80, wide: 40, least: 50 }));
    const scale = fit(crowd, 500, 400, 10);
    expect(scale * 40 * 6 + 50).toBeCloseTo(500, 0);
  });
  it('keeps the ruler to a few round steps', () => {
    for (const unit of ['ft', 'cm'] as const) for (const { tall } of THINGS) {
      const marks = ticks(Math.max(tall, TOM), unit);
      expect(marks.length).toBeGreaterThan(1);
      expect(marks.length).toBeLessThanOrEqual(8);
    }
  });
});

describe('ready-made lineups', () => {
  it('only ask for things there are', () => {
    const ids = THINGS.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const { things } of SCENES) for (const id of things) expect(ids).toContain(id);
  });
});

describe('stacks', () => {
  it('counts full and fractional pieces for both people', () => {
    expect(versus('apple', 66)).toBe('I’m 26⅔ apples tall. You’re 22.');
    expect(versus('mouse', 67)).toBe('I’m 40 mice tall. You’re 33½.');
    expect(count(12, 16)).toBe('¾');
    expect(count(80, 4)).toBe('20');
  });
  it('preserves the target and metric heights when sharing', () => {
    const lineup = { you: 171 / CM, unit: 'cm' as const, things: ['mouse', 'apple'], friends: [], stacks: ['mouse', 'apple'], target: 'you' as const };
    expect(fromHash(toHash(lineup), 4)).toEqual(lineup);
  });
  it('supports old mug links and limits stacks to eligible items in view', () => {
    expect(fromHash('#with=mug&stack=1', 4).stacks).toEqual(['mug']);
    expect(fromHash('#with=apple.cart.letter.watchtower&stack=apple.cart.mouse', 4)).toEqual({ things: ['apple', 'cart'], stacks: ['apple'], friends: [] });
  });
});

describe('links', () => {
  it('come back as they left', () => {
    const lineup = { you: 63, unit: 'cm' as const, things: ['door', 'giraffe'], friends: [{ name: 'Sam & Jo', tall: 50 }] };
    expect(fromHash(toHash(lineup), 4)).toEqual(lineup);
  });
  it('ignore nonsense', () => {
    expect(fromHash('#you=9000&with=door.door.bogus&and=x&unit=miles', 4)).toEqual({ things: ['door'], friends: [] });
    expect(fromHash('', 4)).toEqual({});
  });
});

describe('metric min rounding tolerance', () => {
  it('accepts rounded metric lower bounds and clamps them inside [low, high]', async () => {
    const { clampInput } = await import('./stage');
    const { SHORTEST, TALLEST } = await import('./measure');
    expect(clampInput(read('30 cm', 'cm'), 'cm', SHORTEST, TALLEST)).toBe(SHORTEST);
    expect(clampInput(read('2.5 cm', 'cm'), 'cm', 1, 5000)).toBe(1);
    expect(clampInput(read('29 cm', 'cm'), 'cm', SHORTEST, TALLEST)).toBeNull();
    expect(clampInput(read('2.4 cm', 'cm'), 'cm', 1, 5000)).toBeNull();
    expect(clampInput(read('274.5 cm', 'cm'), 'cm', SHORTEST, TALLEST)).toBe(TALLEST);
    expect(clampInput(read('11.9 in', 'ft'), 'ft', SHORTEST, TALLEST)).toBeNull();
  });
});
