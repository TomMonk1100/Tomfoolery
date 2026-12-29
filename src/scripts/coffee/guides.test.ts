import { describe, expect, it } from 'vitest';
import { DEMOS, STEPS, finished, lift, move, press, progress, startGuide, statusFor, type Guide, type Order, type Point, type Tool } from './guides';

/** One stroke along a path, sixty moves a second. */
function stroke(g: Guide, tool: Tool, path: (u: number) => Point, secs: number): Guide {
  g = press(g, path(0)[0]);
  const n = Math.max(1, Math.round(secs * 60));
  for (let i = 1; i <= n; i++) g = move(g, tool, ...path(i / n), secs / n);
  return lift(g);
}
const at = (x: number, y: number) => (): Point => [x, y];
const down = (from: number, to: number, x = 0.5) => (u: number): Point => [x, from + (to - from) * u];

describe('guides', () => {
  it.each(['heart', 'tulip', 'rosetta', 'bear', 'flower'] as Order[])('the %s demo finishes its guide', (order) => {
    let g = startGuide(order);
    for (const m of DEMOS[order]) {
      if (m.kind === 'aim') continue;
      const path = m.kind !== 'cut' ? m.path : down(m.from[1], m.to[1]);
      // A pour that carries on keeps the stroke it was in.
      if (m.kind === 'pour' && !m.press) continue;
      g = stroke(g, m.kind, path, m.secs);
    }
    expect(finished(g)).toBe(true);
  });

  it('fills the ring as milk is held on it, over more than one press', () => {
    let g = stroke(startGuide('heart'), 'pour', at(0.52, 0.46), 0.6);
    expect(g.step).toBe(0);
    expect(progress(g)).toBeCloseTo(0.4, 1);
    g = stroke(g, 'pour', at(0.5, 0.47), 0.9);
    expect(g.step).toBe(1);
  });

  it('ignores milk poured well away from the target', () => {
    expect(stroke(startGuide('heart'), 'pour', at(0.2, 0.2), 3).step).toBe(0);
  });

  it('moves a tulip on only when the hand lifts', () => {
    let g = press(startGuide('tulip'), 0.5);
    for (let i = 0; i < 120; i++) g = move(g, 'pour', 0.5, 0.64, 1 / 60);
    expect(g.step).toBe(0);
    expect(lift(g).step).toBe(1);
  });

  it('counts a cut or a fresh downward pour as the arrow, but not the pour that filled the ring', () => {
    const arrowed = stroke(startGuide('heart'), 'pour', at(0.5, 0.47), 1.6);
    expect(finished(stroke(arrowed, 'cut', down(0.2, 0.75), 0.5))).toBe(true);
    expect(finished(stroke(arrowed, 'pour', down(0.2, 0.75), 0.5))).toBe(true);
    let g = press(startGuide('heart'), 0.5);
    for (let i = 0; i < 100; i++) g = move(g, 'pour', 0.5, 0.45, 1 / 60);
    for (let i = 0; i <= 30; i++) g = move(g, 'pour', 0.5, 0.45 + i / 100, 1 / 60);
    expect(lift(g).step).toBe(1);
  });

  it('jumps to the arrow when the hand starts it early', () => {
    const g = stroke(startGuide('tulip'), 'pour', at(0.5, 0.64), 0.8);
    expect(finished(stroke(g, 'cut', down(0.2, 0.8), 0.5))).toBe(true);
    expect(stroke(g, 'cut', (u) => [0.2 + u * 0.6, 0.5], 0.5).step).toBe(1);
  });

  it('accepts a rosetta that stops short of the top, and keeps a lazy line waiting', () => {
    const short = (u: number): Point => [0.5 + Math.sin(u * 6 * Math.PI) * 0.1, 0.66 - u * 0.27];
    expect(stroke(startGuide('rosetta'), 'pour', short, 2.5).step).toBe(1);
    expect(stroke(startGuide('rosetta'), 'pour', down(0.68, 0.55), 2).step).toBe(0);
  });

  it('says one sentence for each step, and nothing is left over', () => {
    for (const order of ['heart', 'tulip', 'rosetta', 'bear', 'flower'] as Order[]) {
      const lines = STEPS[order].map((_, step) => statusFor({ ...startGuide(order), step }));
      expect(new Set(lines).size).toBe(lines.length);
      expect(statusFor({ ...startGuide(order), step: lines.length })).toContain('Serve');
    }
  });

  it('keeps each lesson short, with a numbered line for each step', () => {
    for (const order of ['heart', 'tulip', 'rosetta', 'bear', 'flower'] as Order[]) {
      const secs = DEMOS[order].reduce((all, m) => all + m.secs, 0);
      expect(secs).toBeGreaterThanOrEqual(5);
      expect(secs).toBeLessThanOrEqual(order === 'bear' ? 13 : order === 'flower' ? 8 : 6.2);
      const lines = DEMOS[order].flatMap((m) => (m.kind === 'aim' ? [m.say] : []));
      expect(lines.map((line) => Number.parseInt(line, 10))).toEqual(lines.map((_, i) => i + 1));
    }
    expect(DEMOS.tulip.filter((m) => m.kind === 'aim')).toHaveLength(4);
  });
});

import { practiceSteps, correction } from './guides';

it('hands off at each actual lesson boundary, including the connected rosetta', () => {
  for (const order of Object.keys(STEPS) as Order[]) {
    const lessons = practiceSteps(order);
    expect(lessons).toHaveLength(STEPS[order].length);
    for (const {index,label} of lessons) {
      expect(label).toBeTruthy();
      expect(DEMOS[order][index].kind).toBe('aim');
    }
  }
  expect(practiceSteps('rosetta')[1].index).toBe(3);
});
it('distinguishes misplaced pours, high pours and short holds', () => {
  const g = startGuide('heart');
  expect(correction(g,'pour',10,.2,.42)).toContain('right');
  expect(correction(g,'pour',75,.5,.42)).toContain('sinking');
  expect(correction({...g,poured:.2},'pour',10,.5,.42)).toContain('ring fills');
});
