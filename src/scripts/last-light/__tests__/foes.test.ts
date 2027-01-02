import { describe, expect, it } from 'vitest';
import { botInput } from '../sim/bot';
import { STARTER } from '../sim/build';
import { createFlight, DT, step } from '../sim/flight';
import { FOES, hurtFoe, SPAWN_CLEAR, system } from '../sim/foes';
import { HEAD_GAP } from '../sim/foes/choir';
import { groundAt } from '../sim/ground';
import { stream } from '../sim/rng';
import type { Difficulty, Flight, FlightSpec, Foe, Input, StopKind } from '../sim/types';

const spec = (seed: number, act: 0 | 1 | 2 = 0, layer = 0, kind: StopKind = 'rescue', difficulty: Difficulty = 'pilot'): FlightSpec => ({ seed, act, layer, kind, difficulty, deeper: 0 });
const make = (s: FlightSpec) => createFlight(s, { build: STARTER, lights: 3, coPilot: 'scout' });
const idle: Input = { left: false, right: false, thrust: false, ability: false };
/** A gnat gives no warning: one alone only steals a little fuel, and a pack is seen coming. */
const KINDS = Object.keys(FOES).filter((k) => k !== 'gnat');

/** A world with one foe of `kind` in it, found by trying seeds. */
function alone(kind: string): { f: Flight; foe: Foe } {
  for (let seed = 1; seed < 200; seed++) {
    const f = make(spec(seed, 2, 3));
    f.foes.length = 0;
    const foe = FOES[kind].spawn(f, stream(seed, 'alone'));
    if (!foe) continue;
    foe.id = 1;
    foe.hp = foe.max = FOES[kind].hp;
    f.foes.push(foe);
    return { f, foe };
  }
  throw new Error(`no room for a ${kind}`);
}

/** Holds the ship in the air at (x, y), upright and still. */
function hold(f: Flight, x: number, y: number, thrust = false): void {
  Object.assign(f.ship, { x, y, vx: 0, vy: 0, angle: 0, landed: null, thrusting: thrust, flicker: 0 });
  f.state = 'flying';
}
/** One step of the foes only. */
function tick(f: Flight): void {
  f.time += DT;
  system(f, idle, DT);
}

/** Where a careless pilot would be. */
const inHarm: Record<string, (f: Flight, foe: Foe) => [number, number]> = {
  moth: (_f, e) => [e.x, e.y - 20],
  mine: (_f, e) => [e.x, e.y - 40],
  needle: (_f, e) => [e.x - 100, e.y],
  snuffer: (_f, e) => [e.x - 60, e.y - 75],
  leech: (f, e) => [e.x, e.y - f.stats.feet - 30],
  ray: (_f, e) => [e.x - Math.sign(e.vx) * 18, e.y],
  choir: (_f, e) => [e.x, e.y],
  echo: (_f, e) => [e.x, e.y],
  clockhand: (_f, e) => [e.x, e.y + 50],
};

describe('the Hush', () => {
  it.each(KINDS)('%s warns at least 0.6 s before it can hurt', (kind) => {
    const { f, foe } = alone(kind);
    let told = -1, hurt = -1;
    let at = inHarm[kind](f, foe);
    for (let i = 0; i < 12 / DT && hurt < 0; i++) {
      // The still ones are waited for; the moving ones are chased.
      if (kind === 'ray' || kind === 'echo') at = inHarm[kind](f, foe);
      hold(f, at[0], at[1]);
      Object.assign(f.ship, { safe: 0, armor: 0, fuel: 50 });
      f.events.length = 0;
      tick(f);
      if (told < 0 && f.events.some((e) => e.type === 'foe-fire')) told = i;
      if (f.ship.fuel < 50 || f.events.some((e) => e.type === 'part-broken' || e.type === 'pip-lost')) hurt = i;
    }
    expect(told).toBeGreaterThanOrEqual(0);
    // The Choir only wards the others; it never hurts anything itself.
    if (kind === 'choir') expect(hurt).toBe(-1);
    else expect((hurt - told) * DT).toBeGreaterThanOrEqual(0.6);
  });

  it.each(KINDS)('%s burns away in about hp / 30 s', (kind) => {
    const { f, foe } = alone(kind);
    let burning = 0;
    for (let i = 0; i < 30 / DT && foe.mode !== 'dead'; i++) {
      const x = kind === 'choir' ? foe.x + (foe.a! - 1) * HEAD_GAP : foe.x;
      hold(f, x, foe.y - f.stats.feet - 30, true);
      f.ship.safe = 1;
      tick(f);
      if (kind !== 'choir' || foe.mode === 'sing' || foe.mode === 'dead') burning += DT;
    }
    expect(foe.mode).toBe('dead');
    expect(Math.abs(burning - FOES[kind].hp / 30)).toBeLessThan(0.15);
    for (let i = 0; i < 0.6 / DT; i++) tick(f);
    expect(f.foes).not.toContain(foe);
  });

  it.each(KINDS)('%s is unharmed with the flame pointing away', (kind) => {
    const { f, foe } = alone(kind);
    for (let i = 0; i < 6 / DT; i++) {
      // Under it, burning downward.
      hold(f, foe.x, foe.y + f.stats.feet + 25, true);
      f.ship.safe = 1;
      tick(f);
    }
    if (foe.mode !== 'dead') expect(foe.hp).toBe(FOES[kind].hp);
    else expect(kind).toBe('mine'); // it went off by itself
  });

  it('lets a clinging moth be burned off by thrusting', () => {
    const { f, foe } = alone('moth');
    const x = foe.x, y = foe.y - 20;
    for (let i = 0; i < 3 / DT && foe.mode !== 'cling'; i++) { hold(f, x, y); tick(f); }
    expect(foe.mode).toBe('cling');
    for (let i = 0; i < 4 / DT && foe.mode !== 'dead'; i++) { hold(f, x, y, true); tick(f); }
    expect(foe.mode).toBe('dead');
  });

  it('opens a hunt\'s Gate once the marked are dead', () => {
    const f = make(spec(6, 1, 2, 'hunt'));
    step(f, idle);
    expect(f.gateOpen).toBe(false);
    for (const e of f.foes) if (e.marked) Object.assign(e, { hp: 0 });
    step(f, idle);
    step(f, idle);
    expect(f.gateOpen).toBe(true);
  });

  it('cannot be worn down behind a Choir', () => {
    const { f, foe: choir } = alone('choir');
    const friend: Foe = { id: 2, kind: 'snuffer', x: choir.x + 100, y: choir.y, vx: 0, vy: 0, hp: 40, t: 0, mode: 'idle', a: 99 };
    f.foes.push(friend);
    for (const mode of ['idle', 'tell']) {
      choir.mode = mode;
      hurtFoe(f, choir, 50);
      expect(choir.hp).toBe(90);
    }
    // A shut mouth does not burn, even while another sings.
    choir.mode = 'sing'; choir.t = 0; choir.a = 0;
    for (let i = 0; i < 1 / DT; i++) { hold(f, choir.x + HEAD_GAP, choir.y - f.stats.feet - 30, true); tick(f); }
    expect(choir.hp).toBe(90);
    hurtFoe(f, friend, 50);
    expect(friend.hp).toBe(40);
    choir.mode = 'idle';
    hurtFoe(f, friend, 5);
    expect(friend.hp).toBe(35);
  });

  it('lets a mine take the Hush beside it', () => {
    const { f, foe } = alone('mine');
    const moth: Foe = { id: 2, kind: 'target', x: foe.x + 50, y: foe.y, vx: 0, vy: 0, hp: 12, t: 0, mode: 'idle' };
    f.foes.push(moth);
    for (let i = 0; i < 1 / DT; i++) { hold(f, foe.x, foe.y - 40); tick(f); }
    expect(moth.mode).not.toBe('idle');
    expect(moth.hp).toBe(0);
  });

  it('stops an orb at the ground', () => {
    const f = make(spec(4));
    const x = f.pads[1].x;
    f.shots.push({ x, y: groundAt(f.ground, x) - 5, vx: 0, vy: 110, mine: false, life: 3 });
    hold(f, x, 150);
    for (let i = 0; i < 0.2 / DT; i++) tick(f);
    expect(f.shots).toHaveLength(0);
  });

  it('opens the first flight with two moths, and a pack soon after lift-off', () => {
    for (let seed = 0; seed < 100; seed++) expect(make(spec(seed)).foes.map((e) => e.kind)).toEqual(['moth', 'moth']);
    const f = make(spec(1));
    for (let i = 0; i < 3 / DT; i++) step(f, botInput(f));
    expect(f.events.some((e) => e.type === 'pack')).toBe(true);
  });

  it('keeps to its budget and out of the quiet places, over 300 seeds', () => {
    const size = { cadet: 0.6, pilot: 1, ace: 1.3 }, ranks = ['cadet', 'pilot', 'ace'] as const;
    for (let seed = 0; seed < 300; seed++) {
      const act = (seed % 3) as 0 | 1 | 2, layer = (seed >> 2) % 4, difficulty = ranks[(seed >> 4) % 3];
      const kind = (['rescue', 'hunt', 'salvage', 'boss'] as const)[(seed >> 1) % 4];
      if (act === 0 && layer === 0 && kind === 'rescue') continue;
      const f = make(spec(seed, act, layer, kind, difficulty)), start = f.pads[0];
      const times = kind === 'boss' ? 3 : kind === 'hunt' ? 2 : 1;
      const budget = Math.round((5 + act * 4 + layer * 1.5) * times * size[difficulty] * (layer === 0 ? 0.6 : 1));
      const spent = f.foes.reduce((sum, e) => sum + FOES[e.kind].cost, 0);
      // A hunt may go a moth or two over, so that there is something to mark.
      expect(spent, `seed ${seed}`).toBeLessThanOrEqual(times > 1 ? budget + 2 : budget);
      expect(spent, `seed ${seed}`).toBeGreaterThanOrEqual(Math.min(budget - 1, 12)); // there is only room for so many of each kind
      for (const e of f.foes) {
        expect(FOES[e.kind].act).toBeLessThanOrEqual(act);
        expect(e.y, `seed ${seed} ${e.kind} in the ground`).toBeLessThan(groundAt(f.ground, e.x));
        expect(Math.hypot(e.x - start.x, e.y - start.y), `seed ${seed} ${e.kind} by the start`).toBeGreaterThanOrEqual(SPAWN_CLEAR);
        if (e.kind === 'leech') continue;
        const over = f.pads.some((p) => Math.abs(e.x - p.x) <= p.half && e.y <= p.y && e.y >= p.y - 200);
        expect(over, `seed ${seed} ${e.kind} over a pad`).toBe(false);
      }
      const marked = f.foes.filter((e) => e.marked);
      if (times === 1) expect(marked).toHaveLength(0);
      else {
        expect(marked.length).toBeGreaterThanOrEqual(2);
        expect(marked.length).toBeLessThanOrEqual(kind === 'boss' ? 5 : 4);
        expect(marked.every((e) => e.kind !== 'mine')).toBe(true);
        expect(f.gateOpen).toBe(false);
      }
    }
  });

  it('lets the bot win 90% of act 1 rescues on pilot', () => {
    let won = 0;
    const flights = 60;
    for (let seed = 0; seed < flights; seed++) {
      const f = make(spec(seed, 0, seed % 4));
      for (let i = 0; i < 300 / DT && f.state !== 'won' && f.state !== 'lost'; i++) { step(f, botInput(f)); f.events.length = 0; }
      if (f.state === 'won') won++;
    }
    expect(won / flights).toBeGreaterThanOrEqual(0.9);
  });
});
