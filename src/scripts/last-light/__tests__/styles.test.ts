import { describe, expect, it } from 'vitest';
import { createFlight, DT, step } from '../sim/flight';
import type { Flight, FlightSpec, FlyStyle, Input } from '../sim/types';
import { fly, idle } from './pilot';

const EASY: FlyStyle[] = ['smooth', 'hover'];
const spec = (seed: number, more: Partial<FlightSpec> = {}): FlightSpec => ({ seed, act: 0, layer: 1, kind: 'rescue', difficulty: 'pilot', hour: 0, ...more });
const make = (style: FlyStyle, s = spec(3)) => createFlight(s, { frame: 'kettle', cards: { pilot: 1 }, lights: 3, maxLights: 5, coPilot: null, perks: [], unlocked: ['overclock', 'tinder'], friends: [], style });
function air(style: FlyStyle): Flight {
  const f = make(style);
  f.foes.length = 0;
  f.sent = Infinity;
  f.wind = f.gust = 0;
  Object.assign(f.ship, { landed: null, x: 480, y: 250, armor: 0 });
  f.state = 'flying';
  return f;
}
const hold = (f: Flight, seconds: number, keys: Partial<Input>) => { for (let i = 0; i < seconds / DT; i++) step(f, { ...idle, ...keys }); };

describe.each(EASY)('the %s style', (style) => {
  it('goes the way it is told without the engine, and stops when let go', () => {
    const f = air(style);
    hold(f, 0.5, { right: true });
    expect(f.ship.vx).toBeGreaterThan(90);
    hold(f, 1.5, {});
    expect(Math.abs(f.ship.vx)).toBeLessThan(12);
    expect(Math.abs(f.ship.angle)).toBeLessThan(0.03);
  });

  it('comes down onto a pad unhurt with no buttons at all', () => {
    const f = air(style), pad = f.pads[1];
    f.ship.x = pad.x;
    hold(f, 9, {});
    expect([f.ship.landed, f.ship.pips]).toEqual([1, 3]);
  });

  it('turns a gentle brush with the ground into a bump', () => {
    const f = air(style);
    f.ship.x = f.pads[0].x + f.pads[0].half + 60;
    for (let i = 0; i < 9 / DT && !f.events.some((e) => e.type === 'bump'); i++) step(f, idle);
    expect(f.events.some((e) => e.type === 'bump')).toBe(true);
    expect([f.ship.pips, f.rewind]).toEqual([3, 0]);
  });

  it('forgives a clumsy pilot in act 1, whatever the stop asks', () => {
    for (const kind of ['rescue', 'beacon', 'starfall', 'vigil'] as const) {
      let won = 0;
      for (let seed = 1; seed <= 8; seed++) won += Number(fly(make(style, spec(seed, { kind, layer: 1 })), seed, { clumsy: 0.08 }).state === 'won');
      expect(won, kind).toBeGreaterThanOrEqual(5);
    }
  });
});

it('dashes toward the held side, or to whoever is nearest', () => {
  for (const [keys, dx] of [[{ right: true }, 110], [{}, -110]] as const) {
    const f = air('smooth');
    const foe = { id: 1, kind: 'target', x: f.ship.x + dx, y: f.ship.y + 20, vx: 0, vy: 0, hp: 20, max: 20, t: 0, mode: 'idle' };
    f.foes.push(foe);
    step(f, { ...idle, ...keys, ability: true });
    hold(f, 0.3, {});
    expect(foe.mode).toBe('dead');
  }
});
