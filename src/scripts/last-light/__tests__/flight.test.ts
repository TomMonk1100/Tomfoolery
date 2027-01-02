import { describe, expect, it } from 'vitest';
import { botInput } from '../sim/bot';
import { STARTER } from '../sim/build';
import { createFlight, DT, resultOf, step } from '../sim/flight';
import { groundAt } from '../sim/ground';
import { stream } from '../sim/rng';
import type { Difficulty, Flight, FlightSpec, Input } from '../sim/types';

const spec = (seed: number, act: 0 | 1 | 2 = 0, layer = 0, difficulty: Difficulty = 'pilot'): FlightSpec => ({ seed, act, layer, kind: 'rescue', difficulty, deeper: 0 });
const make = (s: FlightSpec = spec(1)) => createFlight(s, { build: STARTER, lights: 3, coPilot: 'scout' });
const idle: Input = { left: false, right: false, thrust: false, ability: false };
const burn: Input = { ...idle, thrust: true };

/** Puts the ship a hair above pad `i`, coming down at `speed`. */
function approach(f: Flight, i: number, speed: number, angle = 0, off = 0) {
  const pad = f.pads[i];
  Object.assign(f.ship, { armor: f.ship.armor > 1 ? 1 : f.ship.armor, safe: 0, landed: null, x: pad.x + off, y: pad.y - f.stats.feet - 0.01, vx: 0, vy: speed, angle, omega: 0 });
  f.state = 'flying';
  step(f, idle);
}
/** The bot flies the route alone: whether it can be flown, not whether a bare starter ship survives act 3. */
const fly = (f: Flight) => {
  f.sent = Infinity;
  for (let i = 0; i < 300 / DT && f.state !== 'won' && f.state !== 'lost'; i++) { f.foes.length = 0; step(f, botInput(f)); }
};

describe('flight', () => {
  it('is the same twice from the same seed and inputs', () => {
    const run = () => {
      const f = make(spec(9, 2, 3)), r = stream(5, 'keys');
      let keys = idle;
      for (let i = 0; i < 4000; i++) {
        if (i % 30 === 0) keys = { left: r() < 0.25, right: r() < 0.25, thrust: r() < 0.6, ability: false };
        step(f, keys);
        f.events.length = 0;
      }
      return f;
    };
    expect(run()).toEqual(run());
  });

  it('makes the first flight flat, with Theo at the one camp', () => {
    const f = make(spec(3));
    expect(f.pads.map((p) => p.kind)).toEqual(['start', 'camp', 'gate']);
    expect(f.pads[1].crew).toBe('theo');
    expect(new Set(f.pads.map((p) => p.y)).size).toBe(1);
  });

  it('never repeats a person in a flight', () => {
    for (let seed = 0; seed < 100; seed++) {
      const crew = createFlight(spec(seed, 2, 2), { build: STARTER, lights: 3, coPilot: null, extraCamp: true }).pads.flatMap((p) => p.crew ?? []);
      expect(crew.length).toBeGreaterThanOrEqual(3);
      expect(new Set(crew).size).toBe(crew.length);
    }
  });

  it('lands safely, graded by speed and centring', () => {
    for (const [speed, off, grade, scrap] of [[0.2, 0, 'S', 6], [0.2, 0.5, 'A', 3], [0.5, 0, 'A', 3], [0.9, 0, 'B', 0]] as const) {
      const f = make();
      f.pads[1].scrap = 0;
      approach(f, 1, f.stats.speedTol * speed, 0, f.pads[1].half * off);
      expect(f.state).toBe('landed');
      expect(f.events.find((e) => e.type === 'land')).toMatchObject({ pad: 1, grade });
      expect(f.scrap).toBe(scrap);
    }
  });

  it('breaks the lowest part on a hard landing', () => {
    const f = make();
    f.ship.armor = 0; // the starter's hot cot would take it
    approach(f, 1, f.stats.speedTol * 1.3);
    expect(f.state).toBe('landed');
    expect(f.ship.pips).toBe(3);
    expect(f.build.parts.filter((p) => p.broken).map((p) => p.part)).toEqual(['stub']);
    expect(STARTER.parts.some((p) => p.broken)).toBe(false);
  });

  it('crashes when too fast, too steep or off the pad, then rewinds', () => {
    const cases: [(f: Flight) => void, RegExp][] = [
      [(f) => approach(f, 1, f.stats.speedTol * 1.7), /^Too fast: \d+, limit \d+$/],
      [(f) => approach(f, 1, 10, f.stats.angleTol + 0.1), /^Too steep$/],
      [(f) => approach(f, 1, 10, 0, f.pads[1].half + 5), /^Missed the pad$/],
    ];
    for (const [go, why] of cases) {
      const f = make();
      f.ship.fuel = 5;
      f.ship.armor = 0;
      go(f);
      expect(f.why).toMatch(why);
      expect(f.ship.pips).toBe(2);
      const where = f.ship.x, time = f.time;
      for (let i = 0; i < 0.85 / DT; i++) step(f, burn);
      expect([f.ship.x, f.time]).toEqual([where, time]);
      for (let i = 0; i < 0.1 / DT; i++) step(f, idle);
      expect(f.state).toBe('landed');
      expect(f.ship.x).toBe(f.pads[0].x);
      expect(f.ship.fuel).toBeCloseTo(f.stats.maxFuel);
    }
  });

  it('bounces off armor, and loses the run with the last light', () => {
    const f = make();
    f.ship.armor = 1;
    approach(f, 1, 200);
    expect([f.ship.pips, f.ship.vy, f.rewind]).toEqual([3, -60, 0]);
    f.ship.pips = 1;
    approach(f, 1, 200);
    expect(f.state).toBe('lost');
    expect(f.events.at(-1)).toEqual({ type: 'lost' });
    expect(resultOf(f)).toMatchObject({ won: false, lights: 0, home: [] });
  });

  it('boards, refuels and wins with passengers', () => {
    const f = make();
    f.ship.fuel = 10;
    approach(f, 1, 5);
    for (let i = 0; i < 2 / DT; i++) step(f, idle);
    expect(f.ship.aboard).toEqual(['theo']);
    expect(f.ship.fuel).toBeCloseTo(70, 0);
    approach(f, 2, 5);
    expect(resultOf(f)).toMatchObject({ won: true, home: ['theo'] });
  });

  it('says when there is no seat, and why the Gate is shut', () => {
    const f = make();
    f.ship.aboard = ['a', 'b'];
    approach(f, 1, 5);
    expect(f.events).toContainEqual({ type: 'say', text: 'No seat. Theo is not giving up his.' });
    f.gateOpen = false;
    f.need = 'Light the lanterns';
    approach(f, 2, 5);
    expect(f.state).toBe('landed');
    expect(f.events).toContainEqual({ type: 'say', text: 'Light the lanterns' });
    f.gateOpen = true;
    step(f, idle);
    expect(f.state).toBe('won');
  });

  it('burns the Ember on an empty tank, then a light', () => {
    const f = make();
    approach(f, 1, 5);
    f.ship.fuel = 0;
    f.pads[1].fuel = 0;
    step(f, burn);
    Object.assign(f.ship, { y: 200 });
    for (let i = 0; i < 2 / DT; i++) { step(f, burn); f.ship.y = 200; f.ship.vy = 0; }
    expect(f.ship.ember).toBeCloseTo(3, 1);
    expect(f.events).toContainEqual({ type: 'say', text: 'Burning the Ember' });
    for (let i = 0; i < 3.1 / DT; i++) { step(f, burn); f.ship.y = 200; f.ship.vy = 0; }
    expect(f.ship.pips).toBe(2);
    expect(f.ship.ember).toBeGreaterThan(4.5);
    expect(f.rewind).toBe(0);
  });

  it('never lets a 900 u/s fall through the ground', () => {
    for (let seed = 0; seed < 20; seed++) {
      const f = make(spec(seed, 2, 2));
      for (let x = 40; x < f.width - 40; x += 97) {
        Object.assign(f.ship, { armor: f.ship.armor > 1 ? 1 : f.ship.armor, safe: 0, landed: null, x, y: 130, vx: 0, vy: 900, pips: 3 });
        f.ship.armor = 0;
        f.state = 'flying';
        f.rewind = 0;
        for (let i = 0; i < 200 && f.ship.landed === null && f.rewind === 0; i++) {
          step(f, idle);
          expect(f.ship.y + f.stats.feet).toBeLessThanOrEqual(groundAt(f.ground, f.ship.x) + 1e-3);
        }
        expect(f.why).not.toBe('');
      }
    }
  });

  for (const difficulty of ['cadet', 'pilot'] as const) for (const act of [0, 1, 2] as const) {
    it(`is flown by the bot over 12 seeds: act ${act + 1}, ${difficulty}`, () => {
      const failed: string[] = [];
      for (let seed = 0; seed < 12; seed++) {
        const f = make(spec(seed * 31 + act, act, seed % 4, difficulty));
        fly(f);
        if (f.state !== 'won') failed.push(`seed ${seed}: ${f.state} ${f.why}`);
      }
      expect(failed).toEqual([]);
    });
  }
});
