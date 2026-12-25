import { describe, expect, it, vi } from 'vitest';
import { pickVisitor, visitorClock } from './garden.js';

function setup() {
  const guests = Object.fromEntries(['bird','butterfly','lights','lizard','squirrel','cat'].map(name => [name, { visible: false }]));
  const animate = vi.fn((kind) => kind === 'bird' ? 'perch' : null);
  const play = vi.fn();
  const clock = visitorClock({ guests, animate }, { play }, false);
  return { clock, guests, play };
}
const clear = { wet: false, now: { snow: 0, storm: 0 } };

describe('outside Theo’s window', () => {
  it('keeps the first arrival unpredictable and shares a long rest between visitors', () => {
    const { clock, guests, play } = setup();
    expect(clock.next).toBeGreaterThanOrEqual(85);
    expect(clock.next).toBeLessThanOrEqual(200);
    clock.update(clock.next - 1, 1, clear);
    expect(clock.kind).toBeNull();
    clock.update(1, 1, clear);
    expect(Object.values(guests).filter(g => g.visible)).toHaveLength(1);
    for (let i = 0; i < 16; i++) clock.update(1, 1, clear);
    expect(play.mock.calls.length).toBeLessThanOrEqual(1);
    expect(clock.kind).toBeNull();
    expect(clock.next).toBeGreaterThan(190);
    expect(clock.next).toBeLessThanOrEqual(420);
    clock.next = 0;
    expect(clock.update(.1, 0, clear)).toBeNull();
    expect(guests.lights.visible || guests.cat.visible).toBe(true);
    expect(guests.bird.visible || guests.butterfly.visible).toBe(false);
  });

  it('uses one existing slot per clear active hour across day and night', () => {
    const { clock } = setup();
    for (const day of [1, 0, 1, 0]) {
      let cats = 0;
      for (let second = 0; second < 3600; second++) {
        const before = clock.kind;
        clock.update(1, day, clear);
        if (!before && clock.kind === 'cat') cats++;
      }
      expect(cats).toBe(1);
    }
  });

  it('preserves the daytime lizard and squirrel weights', () => {
    const rolls = Array.from({ length: 1000 }, (_, i) => (i + .5) / 1000);
    const visits = rolls.map(r => pickVisitor(1, false, r));
    expect(visits.filter(k => k === 'lizard')).toHaveLength(180);
    expect(visits.filter(k => k === 'squirrel')).toHaveLength(115);
  });

  it('defers arrivals in rain, snow and storms', () => {
    const { clock } = setup();
    for (const weather of [{ ...clear, wet: true }, { wet: false, now: { snow: 1, storm: 0 } }, { wet: false, now: { snow: 0, storm: 1 } }]) {
      clock.next = 0;
      clock.update(.1, 1, weather);
      expect(clock.kind).toBeNull();
      expect(clock.next).toBeGreaterThan(0);
    }
  });
});
