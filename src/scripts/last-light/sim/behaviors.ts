// What a part does that numbers can't say, the co-pilots' gifts and the pairs. A table by id: a
// trailing '+' on the id in stats.behaviors means the part runs hot. Active parts are in abilities.ts.
import { computeStats } from './build';
import { groundAt } from './ground';
import { DT } from './physics';
import type { Flight, Input, Point } from './types';
import { copies, paired, pay, PILE, power, SOFT, zap } from './behaviors/power';
import * as weapons from './behaviors/weapons';

export { power, PILE, SOFT, type Power, type Bolt, type Fx } from './behaviors/power';
export { beeCount, beeX, beeY } from './behaviors/weapons';

type Grade = 'S' | 'A' | 'B';
interface Handler {
  setup?: (f: Flight, hot: boolean) => void;
  step?: (f: Flight, hot: boolean, slot: number, dt: number) => void;
  land?: (f: Flight, hot: boolean, pad: number, grade: Grade) => void;
  board?: (f: Flight, hot: boolean) => void;
  /** About to crash. True means the ship was saved. */
  crash?: (f: Flight, hot: boolean) => boolean;
  lastLight?: (f: Flight, hot: boolean) => boolean;
}

const LIFT = 14, SKATE = 2, SLOPE = 0.35, DIG = 20;
const DEPOSIT = 2.5, REACH = 150, TALLEST = 8;
const NOTICE_LATE = 0.18; // 30% of a 0.6 s warning
const PICKUP = 20, CHEESE = 15, EGG = 8, HOT_EGG = 14, ROYAL = 4;
const MAGNET = 160, WINCH = 30, WINCH_REACH = 100, FALL = 2.5, FALL_STEP = 0.1;

/** True until this pad has paid: hopping up and down on one pad farms nothing. */
function first(paid: number, pad: number): boolean {
  return (paid & (1 << pad)) === 0;
}

const HANDLERS: Record<string, Handler> = {
  noodles: {
    // The exhaust lands on the ground below and stays there.
    step(f, _hot, _slot, dt) {
      const { ship, stats } = f, up = Math.cos(ship.angle);
      if (!ship.thrusting || ship.landed !== null || up < 0.4) return;
      const drop = groundAt(f.ground, ship.x) - (ship.y + stats.feet);
      if (drop > REACH) return;
      const x = ship.x - Math.tan(ship.angle) * Math.max(0, drop), p = power(f);
      const piles = (p.piles ??= new Float32Array(Math.ceil(f.width / PILE) + 1));
      const i = Math.max(0, Math.min(piles.length - 1, Math.floor(x / PILE)));
      const add = DEPOSIT * (paired(f, 'carb') ? 2 : 1) * dt;
      for (let k = i - 1; k <= i + 1; k++) if (k >= 0 && k < piles.length) piles[k] = Math.min(TALLEST, piles[k] + (k === i ? add : add / 2));
    },
  },
  'free-below-quarter': {
    // flight.ts has just burned this step's fuel: give it back.
    step(f) {
      const { ship, stats } = f, quarter = stats.maxFuel / 4;
      if (ship.thrusting && ship.landed === null && ship.fuel > 0 && ship.fuel < quarter) ship.fuel = Math.min(quarter, ship.fuel + stats.burn * DT);
    },
  },
  skate: {}, // judged in skates()
  gecko: {}, // judged in onGround()
  diner: {
    board(f, hot) { f.ship.fuel = Math.min(f.stats.maxFuel, f.ship.fuel + (hot ? PICKUP * 2 : PICKUP)); },
  },
  pepper: { step: weapons.pepper },
  arc: { step: weapons.arc },
  rocket: { step: weapons.rocket },
  ram: {}, // read by abilities.ts
  spring: {}, // read by abilities.ts
  coil: {}, // read by abilities.ts
  furnace: {}, // read by fight.ts
  rivet: { step: weapons.rivet },
  bees: { step: weapons.bees },
  tesla: { step: weapons.tesla },
  bell: {
    land(f, hot, pad, grade) { weapons.ring(f, 1 + Number(hot && grade === 'S') + Number(f.pads[pad].kind === 'camp' && paired(f, 'breakfast'))); },
  },
  bubble: {
    crash(f, hot) {
      const p = power(f), { ship } = f;
      if (p.bounces >= copies(f, 'bubble')) return false;
      p.bounces++;
      ship.vy = -60; ship.vx *= -0.5; ship.safe = 1; // back off a wall, not into it
      zap(f, 'bubble', ship, ship);
      return true;
    },
  },
  deflector: { step: weapons.deflector },
  sextant: {}, // fallPath(), drawn by the view
  magnet: {
    // The only loose scrap is what waits at the camps.
    step(f) {
      for (const pad of f.pads) {
        if (pad.kind !== 'camp' || pad.scrap <= 0 || Math.hypot(pad.x - f.ship.x, pad.y - f.ship.y) > MAGNET) continue;
        zap(f, 'magnet', pad, f.ship);
        pay(f, Math.round(pad.scrap * f.stats.scrapX), pad.x, pad.y);
        pad.scrap = 0;
      }
    },
  },
  winch: {
    step(f, hot, _slot, dt) {
      const { ship } = f;
      if (ship.landed !== null || power(f).perched) return;
      for (const pad of f.pads) {
        const dx = pad.x - ship.x;
        if (ship.y >= pad.y || Math.abs(dx) < 2 || Math.hypot(dx, pad.y - ship.y) > WINCH_REACH * (hot ? 2 : 1)) continue;
        ship.vx += Math.max(-1, Math.min(1, (dx * 1.2 - ship.vx) / 8)) * WINCH * dt; // slows as it nears the middle, so it never throws the ship across
        return;
      }
    },
  },
  radio: {}, // gift() reads it
  cheese: {
    land(f, hot, pad) {
      const p = power(f);
      if (!first(p.drills, pad)) return;
      p.drills |= 1 << pad;
      f.ship.fuel = Math.min(f.stats.maxFuel, f.ship.fuel + (hot ? CHEESE * 2 : CHEESE));
    },
  },
  clock: {
    setup(f, hot) { f.darkStart += hot ? 20 : 10; },
  },
  goose: {
    land(f, hot, pad) {
      const p = power(f);
      if (!first(p.eggs, pad)) return;
      p.eggs |= 1 << pad;
      pay(f, (hot ? HOT_EGG : EGG) + (paired(f, 'nest') ? ROYAL : 0), f.pads[pad].x, f.pads[pad].y);
    },
  },
  phoenix: {
    lastLight(f) {
      if (f.build.parts.some((q) => q.spent)) return false;
      const egg = f.build.parts.find((q) => q.part === 'phoenix' && !q.broken);
      if (!egg) return false;
      egg.spent = true;
      f.ship.pips = 1;
      zap(f, 'phoenix', f.ship, f.ship);
      return true;
    },
  },
};
export const HANDLED: readonly string[] = Object.keys(HANDLERS);

// Both spellings of each id, so that a step never has to cut the string.
const ENTRY = new Map<string, { h: Handler; hot: boolean }>(
  HANDLED.flatMap((id) => [[id, { h: HANDLERS[id], hot: false }], [`${id}+`, { h: HANDLERS[id], hot: true }]]),
);

/** How much of a co-pilot's gift applies: 0, 1, or 2 with a working Tin Radio. */
export function gift(f: Flight, who: string): number {
  return f.gear.coPilot !== who ? 0 : copies(f, 'radio', 1) ? 2 : 1;
}

export function setup(f: Flight): void {
  power(f);
  for (const b of f.stats.behaviors) { const e = ENTRY.get(b); e?.h.setup?.(f, e.hot); }
  // The co-pilots' gifts (section 8). Theo's and Dusty's are paid out in run.ts.
  for (const pad of f.pads) pad.half += 8 * gift(f, 'scout');
  f.thawX = 1 + gift(f, 'pip');
  f.lanternX = 1 + gift(f, 'juno');
  f.flameX = 1 + 0.2 * gift(f, 'okra');
  const calm = 1 - 0.3 * gift(f, 'wren');
  f.wind *= calm; f.gust *= calm;
  f.darkStart += 5 * gift(f, 'tansy');
  if (f.spec.kind === 'boss') f.ship.armor += gift(f, 'biscuit');
}

export function system(f: Flight, _input: Input, dt: number): void {
  const p = power(f), { behaviors } = f.stats, { ship } = f;
  for (let i = 0; i < behaviors.length; i++) { const e = ENTRY.get(behaviors[i]); e?.h.step?.(f, e.hot, i, dt); }
  weapons.flyBolts(f, dt);
  weapons.ringing(f, dt);
  for (let i = p.fx.length - 1; i >= 0; i--) if (f.time - p.fx[i].born > p.fx[i].life) p.fx.splice(i, 1);

  if (ship.landed === null && !ship.thrusting && !p.perched) {
    const moss = gift(f, 'moss');
    if (moss) ship.fuel = Math.min(f.stats.maxFuel, ship.fuel + 0.5 * moss * DT);
  }
  cinder(f);
  if (p.boost > 0) p.boost -= dt;
  if (p.pairs.has('texmex')) f.flameX = (1 + 0.2 * gift(f, 'okra')) * (p.boost > 0 ? 2 : 1);
  // Borrowed Time: the Dark's clock does not move while time is slow.
  if (f.slow > 0 && p.pairs.has('borrowed')) f.darkStart += DT;
}

/** Cinder: a Hush that has just noticed you takes 30% longer about it. */
function cinder(f: Flight): void {
  const g = gift(f, 'cinder');
  if (g) for (const foe of f.foes) if (foe.mode === 'tell' && foe.t === 0) foe.t = -NOTICE_LATE * g;
}

/** Vesper mends one broken part per flight, at the next pad. */
function vesper(f: Flight): void {
  const p = power(f);
  while (p.mends < gift(f, 'vesper')) {
    const part = f.build.parts.find((q) => q.broken);
    if (!part) return;
    part.broken = false;
    p.mends++;
    f.stats = computeStats(f.build);
  }
}

/** Called from flight.ts and damage.ts at these moments. */
export function onLand(f: Flight, pad: number, grade: Grade): void {
  vesper(f);
  for (const b of f.stats.behaviors) { const e = ENTRY.get(b); e?.h.land?.(f, e.hot, pad, grade); }
}

export function onBoard(f: Flight, _crew: string): void {
  for (const b of f.stats.behaviors) { const e = ENTRY.get(b); e?.h.board?.(f, e.hot); }
  if (paired(f, 'texmex')) power(f).boost = 5;
}

/** A crash is about to cost a light. True means something saved the ship. */
export function onCrash(f: Flight): boolean {
  for (const b of f.stats.behaviors) { const e = ENTRY.get(b); if (e?.h.crash?.(f, e.hot)) return true; }
  return false;
}

/** The last light just went out. True means it came back. */
export function onLastLight(f: Flight): boolean {
  for (const b of f.stats.behaviors) { const e = ENTRY.get(b); if (e?.h.lastLight?.(f, e.hot)) return true; }
  return false;
}

/** Rocket Skate: too fast for a pad but level enough to slide to a stop instead. */
export function skates(f: Flight, speed: number): boolean {
  const { stats, ship } = f;
  return copies(f, 'skate') > 0 && speed < SKATE * stats.speedTol && Math.abs(ship.angle) < stats.angleTol / 2;
}

/**
 * The ship has met bare ground at x; (x0, y0) is where it was last clear. Gecko Foot stands and digs,
 * a deep enough noodle pile bounces. True means it was not a crash.
 */
export function onGround(f: Flight, x: number, x0: number, y0: number, speed: number): boolean {
  const { ship, stats } = f, p = power(f);
  if (Math.abs(ship.angle) >= stats.angleTol) return false;
  const slope = Math.atan(Math.abs(groundAt(f.ground, x + 8) - groundAt(f.ground, x - 8)) / 16);
  if (speed < stats.speedTol && slope <= SLOPE && p.digs < copies(f, 'gecko')) {
    p.digs++;
    ship.x = x; ship.y = groundAt(f.ground, x) - stats.feet;
    ship.vx = ship.vy = ship.omega = ship.angle = 0;
    ship.charge = 1; ship.recharge = 0;
    p.perched = { x: ship.x, y: ship.y };
    pay(f, Math.round(DIG * stats.scrapX * (p.pairs.has('soft') ? 2 : 1)), x, ship.y + stats.feet);
    return true;
  }
  if (speed < 1.6 * stats.speedTol && (p.piles?.[Math.floor(x / PILE)] ?? 0) >= SOFT) {
    ship.x = x0; ship.y = y0;
    ship.vy = -Math.max(40, Math.abs(ship.vy) * 0.5); ship.vx *= -0.5;
    zap(f, 'noodles', { x, y: y0 + stats.feet }, { x, y: y0 + stats.feet });
    return true;
  }
  return false;
}

/** True while the ship stands dug in on bare ground. Thrust, or anything that moves it, ends that. */
export function perched(f: Flight, input: Input): boolean {
  const p = f.power, at = p?.perched, { ship } = f;
  if (!p || !at) return false;
  const moved = ship.x !== at.x || ship.y !== at.y || ship.vx !== 0 || ship.vy !== 0;
  if (!input.thrust && !moved) { ship.thrusting = false; return true; }
  p.perched = null;
  if (!moved) { ship.vy = -LIFT; f.leftAt = f.track.length; }
  return false;
}

/** Where the ship will be with the engine off, every 0.1 s for 2.5 s or until the ground. The array is reused. */
export function fallPath(f: Flight): Point[] {
  const p = power(f), { ship, stats } = f, out = p.path;
  let { x, y, vx, vy } = ship;
  out.length = 0;
  for (let i = 0; i < FALL / FALL_STEP; i++) {
    vy += f.gravity * FALL_STEP;
    vx += (f.wind + f.gust * Math.sin((f.time + i * FALL_STEP) * 0.6)) * stats.windX * FALL_STEP;
    x += vx * FALL_STEP; y += vy * FALL_STEP;
    const at = (p.pool[i] ??= { x: 0, y: 0 });
    at.x = x; at.y = y;
    out.push(at);
    if (y + stats.feet > groundAt(f.ground, x)) break;
  }
  return out;
}
