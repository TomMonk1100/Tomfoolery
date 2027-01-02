import { describe, expect, it } from 'vitest';
import { botInput } from '../sim/bot';
import { computeStats, STARTER } from '../sim/build';
import { firepower } from '../sim/behaviors/weapons';
import { createFlight, DT, step } from '../sim/flight';
import { hurtFoe } from '../sim/foes';
import type { Flight, FlightSpec, Foe, Input, Placed } from '../sim/types';

const idle: Input = { left: false, right: false, thrust: false, ability: false };
const spec = (seed: number, more: Partial<FlightSpec> = {}): FlightSpec => ({ seed, act: 0, layer: 0, kind: 'rescue', difficulty: 'pilot', deeper: 0, ...more });
const make = (extra: Placed[] = [], s = spec(3)) => createFlight(s, { build: { parts: [...STARTER.parts, ...extra] }, lights: 3, coPilot: null });
/** In the air, still, with nobody else there. */
function air(extra: Placed[] = []): Flight {
  const f = make(extra);
  f.foes.length = 0;
  f.sent = Infinity;
  Object.assign(f.ship, { landed: null, x: 500, y: 350, vx: 0, vy: 0 });
  f.state = 'flying';
  return f;
}
function foe(f: Flight, dx: number, dy: number, hp = 10): Foe {
  const e: Foe = { id: f.foes.length + 1, kind: 'target', x: f.ship.x + dx, y: f.ship.y + dy, vx: 0, vy: 0, hp, max: hp, t: 0, mode: 'idle' };
  f.foes.push(e);
  return e;
}
/** Holds the ship where it is for `seconds`. */
function wait(f: Flight, seconds: number, keys = idle): void {
  for (let i = 0; i < seconds / DT; i++) { Object.assign(f.ship, { y: 350, vy: 0 }); step(f, keys); }
}

describe('the fight', () => {
  it('starts every ship with a gun that kills without being aimed', () => {
    const f = air(), e = foe(f, 120, -40, 40);
    wait(f, 2.5);
    expect(f.foes).not.toContain(e);
    expect(f.kills).toBe(1);
    expect(f.events.some((v) => v.type === 'gun')).toBe(true);
  });

  it('counts a chain, and ends it after 4 s', () => {
    const f = air();
    for (let i = 0; i < 3; i++) { const e = foe(f, 900, 0); hurtFoe(f, e, 99); wait(f, 1); }
    expect([f.chain, f.bestChain]).toEqual([3, 3]);
    wait(f, 3.2);
    expect([f.chain, f.bestChain, f.kills]).toEqual([0, 3, 3]);
  });

  it('boils over after enough kills: free thrust and guns twice as fast', () => {
    const f = air();
    for (let i = 0; i < 20 && f.boil === 0; i++) hurtFoe(f, foe(f, 900, 0), 99);
    expect(f.boil).toBeGreaterThan(5);
    f.sparks.length = 0;
    f.ship.fuel = 50;
    wait(f, 1, { ...idle, thrust: true });
    expect(f.ship.fuel).toBe(50);
    const shots = (boil: number) => { const g = air(); g.boil = boil; foe(g, 100, 0, 1e6); wait(g, 2); return g.events.filter((e) => e.type === 'gun').length; };
    expect(shots(9) / shots(0)).toBeGreaterThan(1.8);
  });

  it('drops sparks that fly to the ship and fill the tank', () => {
    const f = air();
    f.ship.fuel = 20;
    hurtFoe(f, foe(f, 100, 0, 60), 99);
    expect(f.sparks.length).toBeGreaterThan(2);
    wait(f, 2);
    expect(f.sparks).toHaveLength(0);
    expect(f.ship.fuel).toBeGreaterThan(25);
  });

  it('dashes to a Hush near the lean, kills it and gets the dash back', () => {
    const f = air(), e = foe(f, 130, -60, 30), far = foe(f, -100, 0, 30);
    f.ship.angle = 0.6;
    f.ship.safe = 0;
    step(f, { ...idle, ability: true });
    while (f.ship.flicker > 0) step(f, idle);
    expect(e.mode).toBe('dead');
    expect(far.mode).toBe('idle');
    expect(f.ship.charge).toBe(1);
    expect(Math.hypot(f.ship.vx, f.ship.vy)).toBeLessThanOrEqual(125);
    expect(Math.abs(f.ship.angle)).toBeLessThan(0.4);
  });

  it('keeps the charge spent when a dash kills nothing', () => {
    const f = air();
    foe(f, 90, 0, 500);
    f.ship.angle = 1.2;
    step(f, { ...idle, ability: true });
    while (f.ship.flicker > 0) step(f, idle);
    expect(f.ship.charge).toBe(0);
  });

  it('makes a hot gun and a belt count', () => {
    const cold = firepower(computeStats(STARTER));
    const hot = firepower(computeStats({ parts: STARTER.parts.map((p) => (p.part === 'pepper' ? { ...p, col: 1, row: 2 } : p.part === 'tank' ? { ...p, col: 0 } : p.part === 'boiler' ? { ...p, col: 1 } : p)) }));
    expect(cold).toBeGreaterThan(20);
    expect(hot).toBeGreaterThan(cold * 1.5);
    expect(firepower(computeStats({ parts: [...STARTER.parts, { part: 'belt', col: 2, row: 4 }] }))).toBeCloseTo(cold * 1.25);
  });

  it('leaves no long quiet stretch in act 1', () => {
    for (const layer of [0, 1, 2, 3]) for (let seed = 1; seed <= 8; seed++) {
      const f = make([], spec(seed, { layer }));
      let last = 0, quiet = 0;
      for (let i = 0; i < 90 / DT && f.state !== 'won' && f.state !== 'lost'; i++) {
        step(f, botInput(f));
        if (f.events.some((e) => e.type === 'foe-dead' || e.type === 'foe-fire' || e.type === 'hurt' || e.type === 'bite' || e.type === 'pack')) { quiet = Math.max(quiet, f.time - last); last = f.time; }
        f.events.length = 0;
      }
      expect(quiet, `layer ${layer}, seed ${seed}`).toBeLessThan(10);
      expect(f.kills).toBeGreaterThanOrEqual(5);
    }
  });
});
