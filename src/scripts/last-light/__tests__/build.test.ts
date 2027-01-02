import { describe, expect, it } from 'vitest';
import { accel, cells, COLS, computeStats, HULLS, LIMITS, problem, ROWS, STARTER } from '../sim/build';
import { hurtShip, partCenter } from '../sim/damage';
import { createFlight, step } from '../sim/flight';
import { PART, PARTS } from '../sim/parts';
import { mulberry32 } from '../sim/rng';
import type { Build } from '../sim/types';
import { randomBuild } from './random-ships';

const ship = (...list: [string, number, number][]): Build => ({ parts: list.map(([part, col, row]) => ({ part, col, row })) });
const heated = (b: Build) => b.parts.filter((_, i) => computeStats(b).hot[i]).map((p) => p.part);
const flight = (build: Build) => createFlight({ seed: 1, act: 0, layer: 1, kind: 'rescue', difficulty: 'pilot', deeper: 0 }, { build, lights: 3, coPilot: null });

describe('build', () => {
  it('names each problem', () => {
    const base: [string, number, number][] = [['core', 2, 1], ['stub', 2, 0]];
    expect(problem(ship(...base))).toBeNull();
    expect(problem(ship(...base, ['bunks', 4, 1]))).toBe('That part is outside the frame.');
    expect(problem(ship(...base, ['tank', 2, 1]))).toBe('Two parts are in the same place.');
    expect(problem(ship(['stub', 2, 0]))).toBe('A ship needs its Bell.');
    expect(problem(ship(['core', 2, 0]))).toBe('A ship needs an engine.');
    expect(problem(ship(...base, ['shell', 1, 1], ['hook', 3, 1]))).toBe('Only one active part fits.');
    expect(problem(ship(['core', 2, 2], ['stub', 2, 1], ['tank', 2, 0]))).toBe('Nothing can sit below the Stub Engine.');
    expect(problem(ship(...base, ['leg', 1, 1], ['tank', 1, 0]))).toBe('Nothing can sit below the Spring Leg.');
    expect(problem(ship(...base, ['tank', 4, 4]))).toBe('Every part has to connect to the Bell.');
  });

  it('has four legal hulls', () => {
    for (const h of Object.values(HULLS)) expect(problem(h.build)).toBeNull();
  });

  it('only counts legs that reach the ground', () => {
    const b = ship(['core', 2, 1], ['stub', 2, 0], ['leg', 1, 1]);
    expect(computeStats(b).speedTol).toBe(44);
    expect(computeStats(ship(['core', 2, 1], ['stub', 2, 0], ['leg', 1, 0])).speedTol).toBe(52);
  });

  it('heats the neighbours of a boiler, and corners only for the Captive Star', () => {
    const around: [string, number, number][] = [['tank', 1, 2], ['cot', 3, 2], ['gyro', 2, 3], ['fins', 2, 1], ['plate', 3, 3], ['scoop', 0, 2]];
    expect(heated(ship(['boiler', 2, 2], ...around))).toEqual(['tank', 'cot', 'gyro', 'fins']);
    expect(heated(ship(['star-boiler', 2, 2], ...around))).toEqual(['tank', 'cot', 'gyro', 'fins', 'plate']);
  });

  it('does not wrap from column 4 to column 0', () => {
    expect(heated(ship(['boiler', 4, 1], ['tank', 0, 2]))).toEqual([]);
    expect(problem(ship(['core', 4, 1], ['stub', 4, 0], ['tank', 0, 2]))).toBe('Every part has to connect to the Bell.');
  });

  it('leans right with an engine left of centre', () => {
    const left = computeStats(ship(['core', 2, 1], ['stub', 1, 1], ['tank', 3, 1]));
    expect(left.drift).toBeGreaterThan(0);
    expect(computeStats(STARTER).drift).toBeCloseTo(0, 1);
    const f = flight(HULLS.longhorn.build);
    for (let i = 0; i < 60; i++) step(f, { left: false, right: false, thrust: true, ability: false });
    expect(Math.sign(f.ship.angle)).toBe(Math.sign(f.stats.drift));
  });

  it('gets half the push from a broken engine', () => {
    const b: Build = { parts: STARTER.parts.map((p) => ({ ...p, broken: p.part === 'stub' })) };
    const whole = computeStats(STARTER), broken = computeStats(b);
    expect(broken.thrust).toBe((PART.stub.mods.thrust ?? 0) * 0.5);
    expect(broken.thrust).toBeLessThan(whole.thrust);
  });

  it('takes a hit on armor, then the nearest part, then a light', () => {
    const f = flight(STARTER);
    f.ship.armor = 1;
    const tank = f.build.parts.findIndex((p) => p.part === 'tank'), at = partCenter(f, tank), full = f.stats.maxFuel;
    expect(hurtShip(f, at.x, at.y, 'shot')).toBe(true);
    expect([f.ship.armor, f.build.parts[tank].broken]).toEqual([0, undefined]);
    expect(hurtShip(f, at.x, at.y, 'shot')).toBe(false); // safe for a second
    f.ship.safe = 0;
    expect(hurtShip(f, at.x, at.y, 'shot')).toBe(true);
    expect(f.build.parts[tank].broken).toBe(true);
    expect(f.stats.maxFuel).toBeLessThan(full);
    expect(f.ship.fuel).toBeLessThanOrEqual(f.stats.maxFuel);
    f.ship.safe = 0;
    hurtShip(f, at.x, at.y, 'shot');
    expect([f.ship.pips, f.rewind]).toEqual([2, 0]);
    f.ship.safe = 0;
    f.ship.flicker = 0.1;
    expect(hurtShip(f, at.x, at.y, 'shot')).toBe(false);
  });

  it('turns part positions with the ship', () => {
    const f = flight(STARTER), core = 0, upright = partCenter(f, core);
    expect(upright.y).toBeLessThan(f.ship.y);
    f.ship.angle = Math.PI / 2;
    expect(partCenter(f, core).x).toBeGreaterThan(f.ship.x);
  });

  const r = mulberry32(2027), builds = Array.from({ length: 1000 }, () => randomBuild(r));

  it('keeps 1,000 random legal ships inside the limits', () => {
    const inside = (v: number, [lo, hi]: readonly number[]) => v >= lo && v <= hi;
    for (const b of builds) {
      expect(problem(b)).toBeNull();
      const s = computeStats(b), g = 143;
      for (const v of Object.values(s)) if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
      expect(inside(s.turn, LIMITS.turn) && inside(s.speedTol, LIMITS.speedTol) && inside(s.angleTol, LIMITS.angleTol) && inside(s.windX, LIMITS.windX)).toBe(true);
      expect(Math.abs(s.drift)).toBeLessThanOrEqual(LIMITS.drift);
      expect(s.burn).toBeGreaterThanOrEqual(LIMITS.minBurn);
      expect(inside(accel(s, g), [g * LIMITS.minTwr, LIMITS.maxAccel])).toBe(true);
      expect(b.parts.flatMap(cells).length).toBeLessThanOrEqual(COLS * ROWS);
    }
  });
});
