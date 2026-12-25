import { expect, it } from 'vitest';
import { makeSway, spring } from './sway.js';

const at = { turn: 0, x: 0, z: 0, up: 0, nod: 0, look: 0, high: 0 };
const bend = (s: any) => s.tail.reduce((n: number, j: any) => n + j.w.x, 0);
/** Turn him right round to 90 degrees in under half a second, then let him stand. */
function turnRound(fps: number, after: number) { const s = makeSway(7) as any; let far = 0, back = 0; for (let i = 0; i <= (0.4 + after) * fps; i++) { s.update(1 / fps, { ...at, turn: Math.min(90, (i / fps / 0.4) * 90) }); far = Math.max(far, bend(s)); back = Math.min(back, bend(s)); } return { s, far, back }; }

it('leaves the tail behind in a turn, swings past, and comes to rest', () => {
  const { s, far, back } = turnRound(60, 4); expect(far).toBeGreaterThan(10); expect(back).toBeLessThan(-2); expect(Math.abs(bend(s))).toBeLessThan(0.5);
});
it('moves the same on a slow phone and a fast screen', () => {
  const a = turnRound(30, 0.2), b = turnRound(120, 0.2); expect(Math.abs(a.far - b.far)).toBeLessThan(4); const s = spring(25, 0.24, 10) as any; s.pull(5); s.step(3); expect(Math.abs(s.x)).toBeLessThan(0.01);
});
it('does not swing when he is put somewhere else', () => {
  const s = makeSway(7) as any; s.update(0.016, at); s.update(0.016, { ...at, x: 4, turn: 180 }); expect(bend(s)).toBe(0);
});
it('swivels target-side ear more than opposite ear on earAim and resets on still()', () => {
  const s = makeSway(7) as any;
  for (let i = 0; i < 30; i++) {
    s.update(1 / 60, { ...at, earAim: { yaw: 40, pitch: 20, weight: 1 } });
  }
  expect(s.ears[0].aimY).toBeGreaterThan(s.ears[1].aimY);
  expect(s.ears[1].aimY).toBeGreaterThan(0);
  expect(s.ears[0].aimP).toBeGreaterThan(0);

  s.still();
  expect(s.ears[0].aimY).toBe(0);
  expect(s.ears[0].aimP).toBe(0);
  expect(s.ears[1].aimY).toBe(0);
  expect(s.ears[1].aimP).toBe(0);

  for (let i = 0; i < 30; i++) {
    s.update(1 / 60, { ...at, earAim: { yaw: -40, pitch: -20, weight: 1 } });
  }
  expect(Math.abs(s.ears[1].aimY)).toBeGreaterThan(Math.abs(s.ears[0].aimY));
  expect(s.ears[1].aimY).toBeLessThan(0);
  expect(s.ears[1].aimP).toBeLessThan(0);

  for (let i = 0; i < 60; i++) {
    s.update(1 / 60, { ...at, earAim: null });
  }
  expect(Math.abs(s.ears[0].aimY)).toBeLessThan(0.01);
  expect(Math.abs(s.ears[1].aimY)).toBeLessThan(0.01);
});
it('keeps 30/120fps parity for earAim', () => {
  const sim = (fps: number) => {
    const s = makeSway(7) as any;
    const steps = Math.round(0.2 * fps);
    for (let i = 0; i < steps; i++) {
      s.update(1 / fps, { ...at, earAim: { yaw: 50, pitch: 15, weight: 0.8 } });
    }
    return { y0: s.ears[0].aimY, y1: s.ears[1].aimY, p0: s.ears[0].aimP };
  };
  const a = sim(30), b = sim(120);
  expect(Math.abs(a.y0 - b.y0)).toBeLessThan(0.001);
  expect(Math.abs(a.y1 - b.y1)).toBeLessThan(0.001);
  expect(Math.abs(a.p0 - b.p0)).toBeLessThan(0.001);
});
