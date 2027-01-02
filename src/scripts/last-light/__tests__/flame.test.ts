import { describe, expect, it } from 'vitest';
import { SKILLS, skillOf } from '../sim/skills';
import { botInput } from '../sim/bot';
import { STARTER, computeStats } from '../sim/build';
import { hurtShip } from '../sim/damage';
import { flameReach, flameWidth, inFlame, nozzles } from '../sim/flame';
import { createFlight, DT, step } from '../sim/flight';
import { groundAt } from '../sim/ground';
import type { Build, Difficulty, Flight, FlightSpec, Input, StopKind } from '../sim/types';

const spec = (seed: number, kind: StopKind = 'rescue', layer = 1, difficulty: Difficulty = 'pilot'): FlightSpec => ({ seed, act: 0, layer, kind, difficulty, deeper: 0 });
const make = (s: FlightSpec = spec(1), build: Build = STARTER) => {
  const f = createFlight(s, { build, lights: 3, coPilot: null });
  f.foes.length = 0; // these tests are about the flame and the Dark, not what lives in them
  return f;
};
const idle: Input = { left: false, right: false, thrust: false, ability: false };
const burn: Input = { ...idle, thrust: true };
const press: Input = { ...idle, ability: true };
const secs = (s: number) => Math.round(s / DT);

/** In the air at (x, y), at rest and upright. */
function put(f: Flight, x = 500, y = 250, angle = 0) {
  Object.assign(f.ship, { landed: null, x, y, vx: 0, vy: 0, angle, omega: 0, safe: 0 });
  f.state = 'flying';
}
/** Steps with the ship pinned where it is. */
function hold(f: Flight, n: number, keys: Input) {
  const { x, y, angle } = f.ship;
  for (let i = 0; i < n; i++) { step(f, keys); put(f, x, y, angle); }
}
/** A point `along` the flame and `across` it, for the ship as it is. */
function at(f: Flight, along: number, across = 0): [number, number] {
  const s = f.ship, c = Math.cos(s.angle), n = Math.sin(s.angle), [nx, ny] = nozzles(f);
  return [s.x + nx * c - ny * n - n * along + c * across, s.y + nx * n + ny * c + c * along + n * across];
}

describe('the flame', () => {
  it('is a cone behind the ship at any lean, and nothing else', () => {
    const f = make();
    for (const angle of [0, 0.9, -Math.PI / 2, Math.PI]) {
      put(f, 500, 300, angle);
      f.ship.thrusting = true;
      const reach = flameReach(f);
      expect(reach).toBe(70);
      for (const d of [1, 35, 69]) for (const side of [-1, 0, 1]) expect(inFlame(f, ...at(f, d, side * (flameWidth(d) - 0.5)))).toBe(true);
      for (const [along, across] of [[-3, 0], [72, 0], [35, flameWidth(35) + 1], [35, -flameWidth(35) - 1], [-40, 0]]) expect(inFlame(f, ...at(f, along, across))).toBe(false);
      expect(inFlame(f, ...at(f, 74), 5)).toBe(true);
      // Straight ahead of the ship is never in it.
      expect(inFlame(f, f.ship.x + Math.sin(angle) * 30, f.ship.y - Math.cos(angle) * 30)).toBe(false);
    }
    f.ship.thrusting = false;
    expect(inFlame(f, ...at(f, 30))).toBe(false);
  });

  it('opens a crate when the ship has been close for half a second, with the engine off', () => {
    const f = make(spec(4, 'salvage')), t = f.things[0];
    put(f, t.x - 50, t.y - 50);
    hold(f, secs(0.25), idle);
    expect(t.heat).toBeCloseTo(0.5, 2);
    put(f, t.x - 200, t.y - 50);
    hold(f, secs(1), idle);
    expect(t.heat).toBeCloseTo(0.5, 2); // kept, not lost
    put(f, t.x + 40, t.y - 60);
    hold(f, secs(0.25) + 1, idle);
    expect(t.done).toBe(true);
    expect(f.events).toContainEqual({ type: 'thaw', thing: t.id });
    expect(f.events).toContainEqual({ type: 'scrap', amount: Math.round(t.pays! * f.stats.scrapX), x: t.x, y: t.y });
    expect(t.pays).toBeGreaterThanOrEqual(10);
    expect(t.pays).toBeLessThanOrEqual(20);
  });

  it('lights a lantern in one pass through its ring, and opens the Gate after three', () => {
    const f = make(spec(2, 'beacon'));
    expect([f.gateOpen, f.need]).toEqual([false, 'Light the lanterns: 0 of 3']);
    f.things.forEach((t, i) => {
      // Straight through at 110 u/s, well above it, never stopping.
      for (let x = -130; x <= 130; x += 110 * DT) { put(f, t.x + x, t.y - 45); step(f, idle); }
      expect(t.done).toBe(true);
      expect(f.need).toBe(i < 2 ? `Light the lanterns: ${i + 1} of 3` : '');
    });
    expect(f.gateOpen).toBe(true);
    expect(f.events.filter((e) => e.type === 'gate-open')).toHaveLength(1);
  });

  it('shuts a hunt until the marked Hush are dead', () => {
    const f = make(spec(2, 'hunt'));
    const foe = (id: number) => ({ id, kind: 'test', x: -500, y: -500, vx: 0, vy: 0, hp: 5, t: 0, mode: 'idle', marked: true });
    f.foes.push(foe(901), foe(902));
    step(f, idle);
    expect([f.gateOpen, f.need]).toEqual([false, 'Bring down the marked Hush: 2 left']);
    f.foes[0].hp = 0;
    step(f, idle);
    expect(f.need).toBe('Bring down the marked Hush: 1 left');
    f.foes.length = 0;
    step(f, idle);
    step(f, idle);
    expect(f.gateOpen).toBe(true);
    expect(f.events.filter((e) => e.type === 'gate-open')).toHaveLength(1);
  });

  it('puts crates and lanterns on the ground, away from pads', () => {
    for (let seed = 0; seed < 60; seed++) for (const kind of ['salvage', 'beacon', 'rescue'] as const) {
      const f = createFlight({ ...spec(seed, kind), act: (seed % 3) as 0 | 1 | 2 }, { build: STARTER, lights: 3, coPilot: null });
      if (kind === 'salvage') expect(f.things.filter((t) => t.kind === 'crate'), `seed ${seed}`).toHaveLength(5);
      if (kind === 'beacon') expect(f.things.filter((t) => t.kind === 'lantern'), `seed ${seed}`).toHaveLength(3);
      if (kind === 'rescue') expect(f.things.length).toBeLessThanOrEqual(2);
      for (const t of f.things) {
        expect(t.y).toBeCloseTo(groundAt(f.ground, t.x) - (t.kind === 'crate' ? 9 : 18));
        for (const p of f.pads) expect(Math.abs(t.x - p.x), `seed ${seed} ${kind}`).toBeGreaterThan(p.half);
      }
    }
    expect(make(spec(1, 'rescue', 0)).things).toEqual([]);
  });
});

describe('Flicker', () => {
  const dash = (f: Flight) => { step(f, press); for (let i = 0; i < 40 && f.ship.flicker > 0; i++) step(f, idle); };

  it('moves 100 u the way the ship leans, straight up when nearly upright', () => {
    for (const [angle, want] of [[0, 0], [0.1, 0], [0.6, 0.6], [-1.2, -1.2]]) {
      const f = make();
      f.foes.length = 0;
      put(f, 500, 300, angle);
      const { x, y } = f.ship;
      step(f, press);
      let steps = 1;
      while (f.ship.flicker > 0) { step(f, idle); steps++; }
      expect(steps * DT).toBeCloseTo(0.28, 1);
      expect(Math.hypot(f.ship.x - x, f.ship.y - y)).toBeCloseTo(100, 0);
      expect(Math.atan2(f.ship.x - x, y - f.ship.y)).toBeCloseTo(want, 1);
      expect(f.events).toContainEqual({ type: 'ability', id: 'flicker' });
    }
  });

  it('comes out at about the speed it went in with', () => {
    const f = make();
    put(f, 500, 250);
    f.ship.vy = 100;
    dash(f);
    expect(f.ship.vy).toBeLessThan(-80);
    expect(Math.hypot(f.ship.vx, f.ship.vy)).toBeCloseTo(100, -1);
  });

  it('cannot be hurt during it', () => {
    const f = make();
    put(f);
    step(f, press);
    expect(hurtShip(f, f.ship.x, f.ship.y, 'test')).toBe(false);
    f.darkX = 1e4; f.darkStart = 0; f.darkTime = 100; f.inDark = 3.999;
    step(f, idle);
    expect(f.ship.pips).toBe(3);
  });

  it('never goes through the ground, and works just after lift-off', () => {
    for (let seed = 0; seed < 30; seed++) {
      const f = make({ ...spec(seed), act: 2 });
      for (let x = 60; x < f.width - 60; x += 130) for (const angle of [-2.8, -1.5, 1.5, 2.8]) {
        put(f, x, groundAt(f.ground, x) - f.stats.feet - 4, angle);
        Object.assign(f.ship, { charge: 1, flicker: 0 });
        f.abilityHeld = false;
        step(f, press);
        while (f.ship.flicker > 0) {
          step(f, idle);
          expect(f.ship.y + f.stats.feet).toBeLessThan(groundAt(f.ground, f.ship.x));
        }
        expect(f.rewind).toBe(0);
      }
    }
    const f = make();
    step(f, burn);
    const y = f.ship.y;
    step(f, { ...burn, ability: true });
    while (f.ship.flicker > 0) step(f, burn);
    expect(y - f.ship.y).toBeGreaterThan(88);
  });

  it('does nothing while landed, takes one press, and refills after 5 s or a landing', () => {
    const f = make();
    step(f, press);
    expect([f.ship.flicker, f.ship.charge]).toEqual([0, 1]);
    step(f, idle);
    put(f);
    hold(f, 1, press);
    hold(f, secs(1), press); // held down: no second dash
    expect(f.ship.charge).toBe(0);
    hold(f, secs(3.9), idle);
    expect(f.ship.charge).toBe(0);
    hold(f, secs(0.2), idle);
    expect(f.ship.charge).toBe(1);
    hold(f, 1, press);
    expect(f.ship.charge).toBe(0);
    const pad = f.pads[1];
    put(f, pad.x, pad.y - f.stats.feet - 0.01);
    f.ship.vy = 5;
    step(f, idle);
    expect([f.ship.landed, f.ship.charge]).toEqual([1, 1]);
  });
});

describe('skills', () => {
  const use: Input = { ...idle, skill: true };
  const withPart = (part: string, hot = false) => {
    // Beside the boiler for the hot effect, on top of the cot for the plain one.
    const parts = STARTER.parts.filter((p) => !(hot && p.part === 'cot'));
    const f = make(spec(7), { parts: [...parts, { part, col: 3, row: hot ? 1 : 2 }] });
    f.foes.length = 0;
    f.sent = Infinity;
    return f;
  };
  const target = (f: Flight, dx: number) => { const e = { id: 900 + f.foes.length, kind: 'target', x: f.ship.x + dx, y: f.ship.y, vx: 0, vy: 0, hp: 30, max: 30, t: 0, mode: 'idle' }; f.foes.push(e); return e; };

  it('is Steam Burst without a part, or with a broken one', () => {
    const f = withPart('hourglass');
    expect(skillOf(f)).toEqual({ id: 'hourglass', hot: false });
    f.build.parts.at(-1)!.broken = true;
    f.stats = computeStats(f.build);
    expect(skillOf(f)).toEqual({ id: 'burst', hot: false });
  });

  it('bursts what is near, clears shots, catches a fall, and leaves the dash alone', () => {
    const f = make(spec(7));
    f.foes.length = 0;
    f.sent = Infinity;
    put(f);
    f.ship.vy = 90;
    const near = target(f, 80), far = target(f, 240);
    f.shots.push({ x: f.ship.x + 60, y: f.ship.y, vx: 0, vy: 0, mine: false, life: 3 });
    step(f, use);
    expect([near.mode, far.mode, f.shots.length]).toEqual(['dead', 'idle', 0]);
    expect(f.ship.vy).toBeLessThan(-50);
    expect(f.ship.charge).toBe(1);
    expect(f.events).toContainEqual({ type: 'ability', id: 'burst' });
  });

  it('comes back with time, and sooner with kills', () => {
    const f = make(spec(7));
    f.foes.length = 0;
    f.sent = Infinity;
    put(f);
    step(f, use);
    expect(f.skillWait).toBeCloseTo(SKILLS.burst.wait);
    step(f, idle);
    f.kills += 4;
    step(f, idle);
    expect(f.skillWait).toBeCloseTo(SKILLS.burst.wait - 2, 1);
    step(f, use);
    expect(f.events.filter((e) => e.type === 'ability')).toHaveLength(1);
  });

  it('slows time for 3 s, or 5 hot', () => {
    for (const hot of [false, true]) {
      const f = withPart('hourglass', hot);
      put(f);
      step(f, use);
      expect(f.slow).toBeCloseTo(hot ? 5 : 3, 1);
    }
  });

  it('shells, overdrives and fires rockets', () => {
    const shell = withPart('shell'), red = withPart('overload'), crate = withPart('firework');
    for (const f of [shell, red, crate]) { put(f); step(f, use); }
    expect(shell.ship.safe).toBeGreaterThan(2.9);
    expect(red.boil).toBeGreaterThan(5);
    expect(crate.power!.bolts.filter((b) => b.kind === 'rocket')).toHaveLength(8);
  });

  it('hooks the nearest pad and sets the ship down on it', () => {
    const f = withPart('hook'), pad = f.pads[1];
    put(f, pad.x - 150, pad.y - 120);
    step(f, use);
    for (let i = 0; i < secs(8) && f.ship.landed === null && !f.rewind; i++) step(f, idle);
    expect([f.ship.landed, f.why]).toEqual([1, '']);
  });

  it('steps through the door to 120 u above the next pad, at rest', () => {
    const f = withPart('door'), pad = f.pads[1];
    put(f, f.pads[0].x + 100, 200);
    f.ship.vx = 50;
    step(f, use);
    expect([f.ship.x, f.ship.y, f.ship.vx, f.ship.vy]).toEqual([pad.x, pad.y - 120 - f.stats.feet, 0, 0]);
  });

  it('dashes twice as far with the Long Dash', () => {
    const f = withPart('coil');
    put(f, 500, 380);
    const y = f.ship.y;
    step(f, press);
    while (f.ship.flicker > 0) step(f, idle);
    expect(y - f.ship.y).toBeCloseTo(200, 0);
  });
});

describe('the Dark', () => {
  /** Runs with the ship parked on the start pad until the Dark gets to x. */
  function reaches(f: Flight, x: number): number {
    let t = 0;
    f.ship.pips = 99;
    while (f.darkX < x && t < 400) { step(f, idle); t += DT; }
    return t;
  }

  it('reaches the Gate at par * k, and later by any delay', () => {
    for (const [difficulty, k] of [['cadet', 1.9], ['pilot', 1.4], ['ace', 1.15]] as const) for (const kind of ['rescue', 'beacon'] as const) for (const darkDelay of [0, 10]) {
      const f = createFlight(spec(3, kind, 1, difficulty), { build: STARTER, lights: 3, coPilot: null, darkDelay });
      f.foes.length = 0;
      expect(Math.abs(reaches(f, f.pads.at(-1)!.x) - (f.par * k + darkDelay))).toBeLessThan(0.1);
    }
    const f = make();
    expect(f.par).toBe(13 * (f.pads.length - 1) + 5 * (f.pads.length - 2));
  });

  it('waits 20 s, or 10 at a beacon', () => {
    const a = make(), b = make(spec(1, 'beacon'));
    hold(a, secs(19.9), idle);
    hold(b, secs(9.9), idle);
    expect(b.darkX).toBe(0);
    hold(b, secs(0.2), idle);
    expect(a.darkX).toBe(0);
    expect(b.darkX).toBeGreaterThan(0);
  });

  it('is not slowed by slow time', () => {
    const a = make(), b = make();
    for (let i = 0; i < secs(30); i++) { b.slow = 1; step(a, idle); step(b, idle); }
    expect(b.time).toBeLessThan(a.time * 0.4);
    expect(b.darkX).toBeCloseTo(a.darkX, 6);
  });

  it('drains 12 fuel a second and takes a light every 4 s', () => {
    const f = make();
    put(f, 300, 300);
    Object.assign(f, { darkStart: 0, darkTime: 100 });
    f.ship.fuel = 60;
    f.stats.regen = 0;
    hold(f, secs(1), idle);
    expect(f.ship.fuel).toBeCloseTo(48, 1);
    hold(f, secs(2.9), idle);
    expect(f.ship.pips).toBe(3);
    hold(f, secs(0.2), idle);
    expect(f.ship.pips).toBe(2);
    hold(f, secs(3), idle); // 3 s built up, then out for 2: one fades away
    f.darkSpeed = 0.1; // the Dark falls back to x = 10
    hold(f, secs(2), idle);
    expect(f.inDark).toBeCloseTo(2.1, 1);
  });

  it('warns once per approach, and leaves the Gate alone', () => {
    const f = make();
    Object.assign(f, { darkStart: 0, darkSpeed: 1 });
    const near = (gap: number) => { f.darkTime = 100; put(f, 100 + gap, 300); step(f, idle); };
    for (const gap of [260, 240, 200, 270, 240, 320, 240]) near(gap);
    expect(f.events.filter((e) => e.type === 'dark-near')).toHaveLength(2);
    const g = make(), gate = g.pads.at(-1)!;
    g.gateOpen = false;
    g.need = 'shut';
    put(g, gate.x, gate.y - g.stats.feet - 0.01);
    g.ship.vy = 5;
    step(g, idle);
    Object.assign(g, { darkStart: 0, darkTime: 500 });
    for (let i = 0; i < secs(6); i++) step(g, idle);
    expect([g.ship.landed, g.ship.pips]).toEqual([g.pads.length - 1, 3]);
  });
});

describe('the bot at a beacon', () => {
  it('lights all three and wins 10 of 12 in act 1 on pilot', () => {
    const failed: string[] = [];
    for (let seed = 0; seed < 12; seed++) {
      const f = createFlight(spec(seed * 31, 'beacon', 1 + (seed % 3)), { build: STARTER, lights: 3, coPilot: null });
      for (let i = 0; i < secs(200) && f.state !== 'won' && f.state !== 'lost'; i++) { step(f, botInput(f)); f.events.length = 0; }
      if (f.state !== 'won') failed.push(`seed ${seed}: ${f.state} ${f.why} ${f.need}`);
    }
    expect(failed.length, failed.join('; ')).toBeLessThanOrEqual(2);
  });
});
