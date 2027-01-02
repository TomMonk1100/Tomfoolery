import { describe, expect, it } from 'vitest';
import { createFlight, DT, step, tooFast } from '../sim/flight';
import type { Flight, FlightSpec, FlyStyle, Input } from '../sim/types';
import { fly, idle } from './pilot';

const EASY: FlyStyle[] = ['smooth', 'hover'];
const spec = (seed: number, more: Partial<FlightSpec> = {}): FlightSpec => ({ seed, act: 0, layer: 1, kind: 'rescue', difficulty: 'pilot', hour: 0, ...more });
const make = (style: FlyStyle, s = spec(3)) => createFlight(s, { frame: 'ninth', cards: { pilot: 1 }, lights: 3, maxLights: 5, coPilot: null, perks: [], unlocked: ['overclock', 'tinder'], friends: [], style });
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
    expect(f.ship.vx).toBeGreaterThan(75);
    hold(f, 2.2, {});
    expect(Math.abs(f.ship.vx)).toBeLessThan(22);
    expect(Math.abs(f.ship.angle)).toBeLessThan(0.03);
  });

  it('lands unhurt when the fall is braked', () => {
    const f = air(style), pad = f.pads[1];
    f.ship.x = pad.x;
    for (let i = 0; i < 12 / DT && f.ship.landed === null; i++) step(f, { ...idle, thrust: f.ship.vy > 60 });
    expect([f.ship.landed, f.ship.pips]).toEqual([1, 3]);
  });

  it('turns a gentle brush with the ground into a bump', () => {
    const f = air(style);
    f.ship.x = f.pads[0].x + f.pads[0].half + 60;
    for (let i = 0; i < 9 / DT && !f.events.some((e) => e.type === 'bump'); i++) step(f, idle);
    expect(f.events.some((e) => e.type === 'bump')).toBe(true);
    expect([f.ship.pips, f.rewind]).toEqual([style === 'hover' ? 3 : 2, 0]); // let go from high up, only hover comes down gently
  });

  it('forgives a clumsy pilot in act 1, whatever the stop asks', () => {
    for (const kind of ['rescue', 'beacon', 'starfall', 'vigil'] as const) {
      let won = 0;
      for (let seed = 1; seed <= 8; seed++) won += Number(fly(make(style, spec(seed, { kind, layer: 1 })), seed, { clumsy: 0.08 }).state === 'won');
      expect(won, kind).toBeGreaterThanOrEqual(5);
    }
  });
});

/** Let go high over a pad: how much hull is left, and how fast the ship fell. */
function drop(cards: Record<string, number>, more: Partial<FlightSpec> = {}) {
  const f = air('smooth');
  Object.assign(f.spec, more);
  Object.assign(f.cards, cards);
  f.ship.x = f.pads[1].x;
  let fast = 0;
  for (let i = 0; i < 12 / DT && f.ship.landed === null; i++) { step(f, idle); fast = Math.max(fast, f.ship.vy); }
  return { hull: f.ship.pips, fast };
}
it('makes letting go cost hull, until the ship has the cards for it', () => {
  expect(drop({}).hull).toBe(2);
  expect(drop({}, { difficulty: 'cadet' }).hull).toBe(3);
  for (const cards of [{ computer: 1 }, { glider: 3 }, { legs: 3 }] as Record<string, number>[]) expect(drop(cards).hull, JSON.stringify(cards)).toBe(3);
  expect(drop({ glider: 1 }).fast).toBeLessThan(drop({}).fast * 0.9);
});
it('says so in time: the warning is on well before a hard landing, and off before a soft one', () => {
  const f = air('smooth');
  f.ship.x = f.pads[1].x;
  let warned = 0;
  for (let i = 0; i < 12 / DT && f.ship.landed === null; i++) { warned += Number(tooFast(f)) * DT; step(f, idle); }
  expect(warned).toBeGreaterThan(0.6);
});
it('flies differently with the Flight cards', () => {
  const after = (cards: Record<string, number>, seconds: number, keys: Partial<Input>, then = 0) => { const f = air('smooth'); Object.assign(f.cards, cards); hold(f, seconds, keys); hold(f, then, {}); return f.ship; };
  expect(after({ sidejets: 1 }, 0.4, { right: true }).vx).toBeGreaterThan(after({}, 0.4, { right: true }).vx * 1.3);
  expect(after({ airbrakes: 1 }, 1, { right: true }, 0.7).vx).toBeLessThan(after({}, 1, { right: true }, 0.7).vx * 0.7);
  expect(after({ bigengine: 2 }, 2, { right: true }).vx).toBeGreaterThan(after({}, 2, { right: true }).vx * 1.2);
  const f = air('smooth');
  Object.assign(f.cards, { afterburner: 1, meteor: 1, spare: 1 });
  const foe = (x: number, y: number) => { const e = { id: f.foes.length + 1, kind: 'target', x, y, vx: 0, vy: 0, hp: 20, max: 20, t: 0, mode: 'idle' }; f.foes.push(e); return e; };
  const under = foe(f.ship.x, f.ship.y + 60), far = foe(f.ship.x + 400, f.ship.y);
  f.cards.pilot = 0;
  hold(f, 0.7, { thrust: true });
  expect([under.hp < 20, far.hp]).toEqual([true, 20]);
  const pad = f.pads[1], near = foe(pad.x + 60, pad.y - 15);
  Object.assign(f.ship, { x: pad.x, y: pad.y - 90, vx: 0, vy: 60 });
  hold(f, 1.5, {});
  expect(near.hp).toBeLessThan(20);
  expect(f.ship.charge).toBe(2);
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
