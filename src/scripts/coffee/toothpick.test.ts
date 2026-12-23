import { describe, expect, it } from 'vitest';
import { createToothpick, DIP } from './toothpick';

/** Foam from x = 0.2 rightwards, crema to the left, noting what is drawn. */
function rig() {
  const marks: { length: number; radius: number; strength: number }[] = [];
  const pushes: number[] = [];
  const pick = createToothpick({
    nudgeTo: (_x0, _y0, _x1, _y1, touch) => pushes.push(touch),
    foamAt: (x) => (x < 0.2 ? 0 : 1),
    inkTo: (x0, y0, x1, y1, _r, radius, strength) => marks.push({ length: Math.hypot(x1 - x0, y1 - y0), radius, strength }),
  });
  const dip = () => {
    pick.press([0.1, 0.5]);
    pick.lift();
  };
  /** Back and forth over the foam for about this far. */
  const draw = (far: number) => {
    pick.press([0.3, 0.5]);
    for (let i = 1; i <= far * 100; i++) pick.move([i % 40 < 20 ? 0.3 + (i % 20) / 100 : 0.5 - (i % 20) / 100, 0.5], 1 / 60);
    pick.lift();
  };
  const drawn = () => marks.reduce((sum, m) => sum + m.length, 0);
  return { pick, marks, pushes, dip, draw, drawn };
}

describe('toothpick', () => {
  it('is dry until dipped, and dips on crema', () => {
    const { pick, marks, dip, draw } = rig();
    draw(0.1);
    expect(marks).toHaveLength(0);
    expect(pick.ranDry()).toBe(true);
    dip();
    expect(pick.load()).toBe(1);
    pick.press([0.5, 0.5], true);
    expect(pick.load()).toBe(1);
  });

  it('runs out after about a dip of line, thinning at the end, and refills', () => {
    const { pick, marks, dip, draw, drawn } = rig();
    dip();
    draw(2);
    expect(pick.load()).toBe(0);
    expect(pick.ranDry()).toBe(true);
    expect(drawn()).toBeGreaterThan(DIP * 0.9);
    expect(drawn()).toBeLessThan(DIP * 1.1);
    const last = marks[marks.length - 1];
    expect(last.radius).toBeLessThan(marks[1].radius * 0.7);
    expect(last.strength).toBeLessThan(0.6);
    dip();
    expect(pick.load()).toBe(1);
  });

  it('dots on a tap, swells a held dot to a limit, and pays for it', () => {
    const { pick, marks, dip } = rig();
    dip();
    pick.press([0.5, 0.5]);
    pick.lift();
    const tap = marks[marks.length - 1].radius;
    expect(tap).toBeGreaterThan(0.009);
    expect(pick.load()).toBeLessThan(1);
    pick.press([0.6, 0.5]);
    for (let i = 0; i < 300; i++) pick.move([0.6, 0.5], 1 / 60);
    pick.lift();
    const held = marks[marks.length - 1].radius;
    expect(held).toBeGreaterThan(tap * 1.4);
    expect(held).toBeLessThan(0.02);
    expect(pick.load()).toBeGreaterThan(0.7);
  });

  it('draws on from the crema into the foam', () => {
    const { pick, marks } = rig();
    pick.press([0.1, 0.5]);
    for (let i = 1; i <= 30; i++) pick.move([0.1 + i / 100, 0.5], 1 / 60);
    pick.lift();
    expect(marks.length).toBeGreaterThan(5);
    expect(pick.marked()).toBe(true);
  });

  it('picks up a bigger blot the longer it is held in the crema', () => {
    const { pick, marks, dip, draw, drawn } = rig();
    dip();
    draw(1);
    const [thin, short] = [marks[1].radius, drawn()];
    pick.press([0.1, 0.5]);
    for (let i = 0; i < 90; i++) pick.move([0.1, 0.5], 1 / 60);
    pick.lift();
    expect(pick.blot()).toBe(1);
    const before = marks.length;
    draw(1);
    expect(marks[before + 1].radius).toBeGreaterThan(thin * 2);
    expect(drawn() - short).toBeGreaterThan(short * 1.3);
    dip();
    expect(pick.blot()).toBe(0);
  });

  it('moves the surface, more firmly once it is dry', () => {
    const { pick, pushes, dip, draw } = rig();
    draw(0.1);
    expect(pick.marked()).toBe(true);
    const dry = pushes[0];
    dip();
    pushes.length = 0;
    draw(0.1);
    expect(pushes[0]).toBeLessThan(dry / 2);
  });
});
