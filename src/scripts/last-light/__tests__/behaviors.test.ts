import { describe, expect, it } from 'vitest';
import { PAIRS, pairsIn } from '../data/pairs';
import { STARTING_PARTS } from '../data/stars';
import { beeCount, beeX, beeY, fallPath, HANDLED, onBoard, onLand, PILE, SOFT, system } from '../sim/behaviors';
import { STARTER } from '../sim/build';
import { loseLight } from '../sim/damage';
import { createFlight, DT, step } from '../sim/flight';
import { groundAt } from '../sim/ground';
import { PART, PARTS } from '../sim/parts';
import * as R from '../sim/run';
import { SKILLS } from '../sim/skills';
import type { Build, Flight, Foe, Input, Placed } from '../sim/types';

const idle: Input = { left: false, right: false, thrust: false, ability: false };
const burn: Input = { ...idle, thrust: true };

/** A small ship carrying `id`, with a boiler against it when hot, and anything extra on top. */
function ship(id: string, hot = false, extra: Placed[] = []): Build {
  const d = PART[id], warm = hot ? 'boiler' : 'gyro';
  const at = (part: string, col: number, row: number) => ({ part, col, row });
  const base = [at('core', 2, 2), at('leg', 1, 0), at('tank', 1, 1)];
  if (d.class === 'engine') base.push(at(id, 2, 0), at(warm, 2, d.h), at('leg', 4, 0));
  else if (d.class === 'leg') base.push(at('stub', 2, 0), at('tank', 2, 1), at(id, 3, 0), at(warm, 3, 1));
  else base.push(at('stub', 2, 0), at('leg', 3, 0), at(warm, 2, 1), at(id, 3, 1));
  return { parts: [...base, ...extra] };
}
function make(build: Build, coPilot: string | null = null, layer = 1): Flight {
  const f = createFlight({ seed: 5, act: 0, layer, kind: 'rescue', difficulty: 'pilot', deeper: 0 }, { build, lights: 3, coPilot });
  f.foes.length = 0;
  f.ship.armor = 0;
  return f;
}
/** In the air, at rest and upright, well away from everything. */
function air(f: Flight, x = 500, y = 250): Flight {
  Object.assign(f.ship, { landed: null, x, y, vx: 0, vy: 0, angle: 0, omega: 0, safe: 0 });
  f.state = 'flying';
  f.rewind = 0;
  return f;
}
/** Runs the behaviors alone, for `seconds`. */
function run(f: Flight, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) { f.time += DT; system(f, idle, DT); }
}
function foe(f: Flight, dx: number, dy = 0): Foe {
  const e: Foe = { id: f.foes.length + 1, kind: 'target', x: f.ship.x + dx, y: f.ship.y + dy, vx: 0, vy: 0, hp: 1000, t: 0, mode: 'idle' };
  f.foes.push(e);
  return e;
}
const lost = (e: Foe) => 1000 - e.hp;
const shot = (f: Flight, dx: number, dy: number, vx = 0) => { const s = { x: f.ship.x + dx, y: f.ship.y + dy, vx, vy: 0, mine: false, life: 3 }; f.shots.push(s); return s; };
/** Arrives at x, just above what is there, at a given speed straight down. */
function drop(f: Flight, x: number, speed: number, floor = groundAt(f.ground, x)): void {
  air(f, x, floor - f.stats.feet - 0.01);
  f.ship.vy = speed;
  step(f, idle);
}
const bare = (f: Flight) => f.pads[0].x + f.pads[0].half + 6;
const hover = (f: Flight, seconds: number) => {
  const x = f.pads[0].x + 150, y = groundAt(f.ground, x) - f.stats.feet - 40;
  for (let i = 0; i < seconds / DT; i++) { air(f, x, y); f.ship.thrusting = true; f.time += DT; system(f, burn, DT); }
  return x;
};
const pile = (f: Flight, x: number) => f.power!.piles?.[Math.floor(x / PILE)] ?? 0;
const pad = (f: Flight) => 1 + f.pads.slice(1).findIndex((p) => p.kind === 'camp');

describe('behaviors', () => {
  it('has a handler for every behavior a part names', () => {
    const missing = PARTS.filter((p) => p.behavior && !HANDLED.includes(p.behavior) && !Object.hasOwn(SKILLS, p.behavior));
    expect(missing.map((p) => p.id)).toEqual([]);
  });

  for (const hot of [false, true]) describe(hot ? 'hot' : 'cold', () => {
    const of = (id: string, extra?: Placed[]) => {
      const f = make(ship(id, hot, extra)), name = PART[id].behavior!;
      expect(f.stats.behaviors).toContain(hot ? `${name}+` : name);
      return f;
    };

    it('noodles pile under the exhaust and turn a crash into a bounce', () => {
      const f = of('noodle'), x = hover(f, 2);
      expect(pile(f, x)).toBeGreaterThanOrEqual(SOFT);
      expect(f.stats.thrust).toBe(hot ? 3100 : 2600);
      drop(f, x, f.stats.speedTol * 1.3);
      expect([f.ship.pips, f.rewind, f.ship.vy < 0]).toEqual([3, 0, true]);
      drop(f, x, f.stats.speedTol * 1.7);
      expect(f.ship.pips).toBe(2);
    });

    it('the Pocket Black Hole burns nothing below a quarter tank', () => {
      const f = of('hole'), quarter = f.stats.maxFuel / 4;
      expect(f.stats.thrust).toBe(hot ? 6400 : 5200);
      for (const [start, spent] of [[quarter - 1, false], [f.stats.maxFuel, true]] as const) {
        air(f).ship.fuel = start;
        for (let i = 0; i < 12; i++) { step(f, burn); f.ship.y = 250; f.ship.vy = 0; }
        expect(f.ship.fuel < start - 0.5).toBe(spent);
      }
    });

    it('the Rocket Skate slides off speed that would have broken something', () => {
      const f = of('skate'), p = f.pads[pad(f)], speed = f.stats.speedTol * 1.8;
      drop(f, p.x, speed, p.y);
      expect([f.state, f.ship.pips, f.rewind]).toEqual(['landed', 3, 0]);
      expect(f.build.parts.some((q) => q.broken)).toBe(false);
      air(f).ship.angle = f.stats.angleTol * 0.75; // not level enough to slide
      Object.assign(f.ship, { x: p.x, y: p.y - f.stats.feet - 0.01, vy: speed });
      step(f, idle);
      expect(f.ship.pips).toBe(2);
    });

    it('the Gecko Foot digs on bare ground, and lifts off again', () => {
      const f = make(ship('gecko', hot), null, 0), x = bare(f), dig = Math.round(20 * f.stats.scrapX);
      drop(f, x, 10);
      expect([f.ship.pips, f.rewind, f.scrap]).toEqual([3, 0, dig]);
      const y = f.ship.y;
      for (let i = 0; i < 60; i++) step(f, idle);
      expect(f.ship.y).toBe(y);
      for (let i = 0; i < 30; i++) step(f, burn);
      expect(f.ship.y).toBeLessThan(y);
      drop(f, x, 10);
      expect([f.ship.pips, f.scrap]).toEqual(hot ? [3, dig * 2] : [2, dig]);
    });

    it('the Diner Booth fills the tank at every pickup', () => {
      const f = of('diner');
      f.ship.fuel = 5;
      onBoard(f, 'pip');
      expect(f.ship.fuel).toBe(hot ? 45 : 25);
    });

    it('the Arc Lamp zaps the nearest Hush', () => {
      const f = air(of('arc')), near = foe(f, 60), far = foe(f, 90);
      run(f, 0.9);
      expect([lost(near), lost(far)]).toEqual([hot ? 32 : 16, 0]);
      expect(f.events).toContainEqual(expect.objectContaining({ type: 'zap', id: 'arc' }));
    });

    it('the Rivet Gun hits the toughest Hush in sight, and hot rivets go through', () => {
      const f = air(of('rivet')), a = foe(f, 60), b = foe(f, 120);
      run(f, 1);
      expect([lost(a), lost(b)]).toEqual([42, hot ? 42 : 0]);
    });

    it('Brass Bees sting, and block a shot each', () => {
      const f = air(of('bees')), n = beeCount(f);
      expect(n).toBe(hot ? 4 : 2);
      const e = foe(f, 0);
      f.time += DT;
      Object.assign(e, { x: beeX(f, 0, n), y: beeY(f, 0, n) });
      system(f, idle, DT);
      expect(lost(e)).toBe(11);
      f.foes.length = 0;
      for (let i = 0; i < 2; i++) { f.shots.push({ x: beeX(f, 0, n), y: beeY(f, 0, n), vx: 0, vy: 0, mine: false, life: 3 }); system(f, idle, DT); }
      expect(f.shots.length).toBe(1); // that bee needs 6 s
    });

    it('the Chain Coil jumps between Hush', () => {
      const f = air(of('tesla')), row = [100, 180, 260, 340, 420, 500, 580].map((x) => foe(f, x));
      run(f, 0.1);
      expect(row.filter((e) => lost(e) === 17).length).toBe(hot ? 6 : 3);
    });

    it('the Dinner Bell rings on landing', () => {
      const f = of('bell'), e = foe(f, 100), far = foe(f, 240);
      onLand(f, pad(f), 'S');
      run(f, 1);
      expect([lost(e), lost(far)]).toEqual([hot ? 90 : 45, 0]);
    });

    it('Bubble Wrap bounces a crash', () => {
      const f = of('bubble');
      for (let i = 0; i < 3; i++) drop(f, bare(f) + 40, 300);
      expect(f.ship.pips).toBe(hot ? 2 : 1); // after three crashes
    });

    it('the Lodestone bends shots, and hot sends them back', () => {
      const f = air(of('deflector')), firer = foe(f, 200), s = shot(f, 60, 0, -110);
      run(f, 0.1);
      if (!hot) { expect(s.vx).toBeCloseTo(-98, 0); return; }
      expect(f.shots).toEqual([]);
      run(f, 1.5);
      expect(lost(firer)).toBe(10);
    });

    it('the Sextant draws the fall, as far as the ground', () => {
      const f = air(of('sextant')), path = fallPath(f);
      expect(path.length).toBeGreaterThan(5);
      expect(path.at(-1)!.y).toBeGreaterThan(f.ship.y);
      expect(path.length).toBeLessThanOrEqual(25);
      expect(f.stats.scrapX).toBeCloseTo(hot ? 1.15 : 1);
    });

    it('the Junk Magnet takes camp scrap from 160 u off', () => {
      const f = of('magnet'), p = f.pads[pad(f)];
      p.scrap = 10;
      air(f, p.x, p.y - 170);
      run(f, DT);
      expect(f.scrap).toBe(0);
      air(f, p.x, p.y - 150);
      run(f, DT);
      expect([f.scrap, p.scrap]).toEqual([Math.round(10 * f.stats.scrapX), 0]);
    });

    it('the Pad Winch reels toward the middle', () => {
      const f = of('winch'), p = f.pads[pad(f)];
      air(f, p.x - 30, p.y - 60);
      run(f, 1);
      expect(f.ship.vx).toBeGreaterThan(12);
      expect(f.ship.vx).toBeLessThan(30);
      air(f, p.x - 30, p.y - 150);
      run(f, 1);
      if (hot) expect(f.ship.vx).toBeGreaterThan(12); else expect(f.ship.vx).toBeCloseTo(0, 1);
    });

    it('the Tin Radio counts a gift twice', () => {
      const plain = make(STARTER, 'scout'), f = make(ship('radio', hot), 'scout');
      expect(f.pads[1].half - plain.pads[1].half).toBeCloseTo(8, 0);
      expect(f.stats.armor).toBe(hot ? 1 : 0);
    });

    it('the Cheese Drill brings up fuel, once a pad', () => {
      const f = of('cheese');
      f.ship.fuel = 5;
      onLand(f, 1, 'B');
      onLand(f, 1, 'B');
      expect(f.ship.fuel).toBe(hot ? 35 : 20);
    });

    it('the Grandfather Clock holds the Dark back', () => {
      expect(of('clock').darkStart).toBe(hot ? 40 : 30);
    });

    it('the Golden Goose lays once a pad', () => {
      const f = of('goose');
      onLand(f, 1, 'B');
      onLand(f, 1, 'B');
      expect(f.scrap).toBe(hot ? 14 : 8);
    });

    it('the Phoenix Egg gives the last light back once', () => {
      const f = of('phoenix');
      expect(f.stats.armor).toBe(hot ? 1 : 0);
      f.ship.pips = 1;
      drop(f, bare(f), 300);
      expect([f.ship.pips, f.state, f.rewind > 0]).toEqual([1, 'flying', true]);
      loseLight(f, 'again');
      expect(f.state).toBe('lost');
    });
  });

  it('hatches only once a run, mended or not', () => {
    const base = R.newRun({ seed: 3, difficulty: 'pilot', unlocked: STARTING_PARTS });
    const flying = R.enter({ ...base, build: ship('phoenix') }, 1, STARTING_PARTS);
    const used = R.flightFor(flying).gear.build;
    used.parts.at(-1)!.spent = true;
    const after = R.finish(flying, { won: true, build: used, lights: 1, scrap: 0, home: [], time: 1, track: [], why: '' }, STARTING_PARTS);
    const again = { ...after, build: ship('phoenix'), phase: flying.phase };
    const f = createFlight(R.flightFor(again).spec, R.flightFor(again).gear);
    f.ship.pips = 1;
    loseLight(f, 'last');
    expect(f.state).toBe('lost');
  });
});

describe('the co-pilots', () => {
  const radio = ship('radio');
  /** What a number is with the gift, then with a radio too. */
  const both = (who: string, read: (f: Flight) => number) => [read(make(STARTER, who)), read(make(radio, who))];

  it('Scout widens the pads', () => {
    const none = make(STARTER).pads[1].half;
    expect(make(STARTER, 'scout').pads[1].half).toBe(none + 8);
  });
  it('Pip thaws and Juno lights faster, Okra makes guns hit harder', () => {
    expect(both('pip', (f) => f.thawX!)).toEqual([2, 3]);
    expect(both('juno', (f) => f.lanternX!)).toEqual([2, 3]);
    expect(both('okra', (f) => f.flameX!)).toEqual([1.2, 1.4]);
  });
  it('Moss grows fuel while coasting', () => {
    const f = air(make(STARTER, 'moss'));
    f.ship.fuel = 10;
    run(f, 2);
    expect(f.ship.fuel).toBeCloseTo(11, 5);
  });
  it('Wren calms the wind and Tansy holds the Dark', () => {
    const none = make(STARTER);
    expect(make(STARTER, 'wren').wind).toBeCloseTo(none.wind * 0.7);
    expect(both('tansy', (f) => f.darkStart - none.darkStart)).toEqual([5, 10]);
  });
  it('Vesper mends one part at a pad', () => {
    const f = make({ parts: STARTER.parts.map((p) => ({ ...p, broken: p.part === 'leg' })) }, 'vesper');
    onLand(f, 1, 'B');
    onLand(f, 1, 'B');
    expect(f.build.parts.filter((p) => p.broken).length).toBe(1);
  });
  it('Biscuit takes a hit at a boss', () => {
    const gear = { build: STARTER, lights: 3, coPilot: 'biscuit' };
    const at = (kind: 'boss' | 'rescue') => createFlight({ seed: 1, act: 0, layer: 4, kind, difficulty: 'pilot', deeper: 0 }, gear).ship.armor;
    expect(at('boss')).toBe(at('rescue') + 1);
  });
  it('Cinder makes the Hush slow to notice', () => {
    for (const [who, t] of [[null, 0], ['cinder', -0.18]] as const) {
      const f = air(make(STARTER, who)), e = foe(f, 300);
      e.mode = 'tell';
      system(f, idle, DT);
      expect(e.t).toBeCloseTo(t);
    }
  });
  it('Theo adds a choice and Dusty adds scrap, twice with a radio', () => {
    for (const [build, n, x] of [[STARTER, 4, 1.2], [radio, 5, 1.4]] as const) {
      const done = (coPilot: string) => {
        const start = R.newRun({ seed: 3, difficulty: 'pilot', coPilot, unlocked: STARTING_PARTS });
        // A lane that is a rescue, which pays 25.
        const flying = R.enter({ ...start, build }, start.map[0].find((s) => s.kind === 'rescue')!.lane, STARTING_PARTS);
        return R.finish(flying, { won: true, build, lights: 3, scrap: 10, home: [], time: 1, track: [], why: '' }, STARTING_PARTS);
      };
      const theo = done('theo').phase;
      expect(theo.at === 'pick' && theo.offers.length).toBe(n);
      expect(done('dusty').scrap).toBe(Math.round(10 * x) + Math.round(25 * x));
    }
  });
  it('is swapped at a Forge, for Scout or someone brought home', () => {
    const base = R.newRun({ seed: 3, difficulty: 'pilot', unlocked: STARTING_PARTS });
    const forge = { ...base, home: ['pip'], phase: { at: 'forge' as const, offers: [], restocks: 0 } };
    expect(R.setCoPilot(forge, 'pip').coPilot).toBe('pip');
    expect(R.setCoPilot(forge, 'scout').coPilot).toBe('scout');
    expect(R.setCoPilot(forge, 'juno')).toBe(forge);
    expect(R.setCoPilot(base, 'scout')).toBe(base);
  });
});

describe('pairs', () => {
  /** A flight with both halves of a pair (placement is not checked by the sim). */
  const pair = (id: string, extra: Placed[] = []) => {
    const [a, b] = PAIRS.find((p) => p.id === id)!.parts;
    return make({ parts: [...STARTER.parts.filter((p) => p.part !== 'pepper'), { part: a, col: 0, row: 3 }, { part: b, col: 2, row: 3 }, ...extra] });
  };
  it('lists the eight, only with both halves working', () => {
    expect(PAIRS.length).toBe(8);
    for (const p of PAIRS) {
      const parts = p.parts.map((part) => ({ part, col: 0, row: 0 }));
      expect(pairsIn({ parts }).map((q) => q.id)).toContain(p.id);
      expect(pairsIn({ parts: parts.slice(1) })).toEqual([]);
      expect(pairsIn({ parts: parts.map((q, i) => ({ ...q, broken: i === 0 })) })).toEqual([]);
    }
  });
  it('Tex-Mex: a pickup doubles the guns and the flame for 5 s', () => {
    const f = air(pair('texmex'));
    onBoard(f, 'pip');
    run(f, 1);
    expect(f.flameX).toBe(2);
    run(f, 4.1);
    expect(f.flameX).toBe(1);
  });
  it('Carb Overload: noodles pile twice as fast', () => {
    const a = make(ship('noodle')), b = make(ship('noodle', false, [{ part: 'twin', col: 0, row: 4 }]));
    const xa = hover(a, 0.5), xb = hover(b, 0.5);
    expect(pile(b, xb)).toBeCloseTo(pile(a, xa) * 2, 1);
  });
  it('Breakfast Rush: camp landings ring twice', () => {
    const f = pair('breakfast'), e = foe(f, 50);
    onLand(f, pad(f), 'B');
    run(f, 1);
    expect(lost(e)).toBe(90);
  });
  it('Royal Nest: eggs are worth 4 more', () => {
    const f = pair('nest');
    onLand(f, 1, 'B');
    expect(f.scrap).toBe(12);
  });
  it('Night Shift: the lamp reaches twice as far', () => {
    const f = air(pair('night')), e = foe(f, 220);
    run(f, 0.1);
    expect(lost(e)).toBe(16);
  });
  it('Borrowed Time: the Dark stops in slow time', () => {
    const f = air(pair('borrowed')), before = f.darkTime - f.darkStart;
    f.slow = 1;
    for (let i = 0; i < 60; i++) { step(f, idle); f.ship.y = 250; f.ship.vy = 0; }
    expect(f.darkTime - f.darkStart).toBeCloseTo(before);
  });
  it('Hive Mind: one more bee', () => {
    expect(beeCount(pair('hive'))).toBe(3);
  });
  it('Soft Landing: digs give double scrap', () => {
    const f = make({ parts: [...STARTER.parts, { part: 'noodle', col: 0, row: 3 }, { part: 'gecko', col: 4, row: 0 }] }, null, 0);
    drop(f, bare(f), 10);
    expect(f.scrap).toBe(Math.round(40 * f.stats.scrapX));
  });
});
