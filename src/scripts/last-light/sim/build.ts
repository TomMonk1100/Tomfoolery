import { PART } from './parts';
import type { Build, Mods, Placed, ShipStats } from './types';

export const COLS = 5, ROWS = 6, CELL = 10;
/** Proven by bot flights: the same pilot lands every early route anywhere inside these. Never widen them without rerunning that test. */
export const LIMITS = { minTwr: 1.35, maxAccel: 420, turn: [1.4, 5.5], drift: 0.9, speedTol: [44, 96], angleTol: [0.16, 0.5], windX: [0.4, 1.6], minBurn: 2 } as const;

export const STARTER: Build = { parts: [
  { part: 'core', col: 2, row: 2 }, { part: 'tank', col: 1, row: 1 }, { part: 'boiler', col: 2, row: 1 }, { part: 'cot', col: 3, row: 1 },
  { part: 'leg', col: 1, row: 0 }, { part: 'stub', col: 2, row: 0 }, { part: 'leg', col: 3, row: 0 }, { part: 'pepper', col: 2, row: 3 },
] };

/** Four ships to start from. The first is free; stars unlock the rest (section 8). */
export const HULLS: Readonly<Record<string, { name: string; text: string; build: Build }>> = {
  hearthwood: { name: 'Hearthwood', text: 'Built on a porch. Does everything a little.', build: STARTER },
  longhorn: { name: 'Longhorn', text: 'Heavy, tough and thirsty. Leans when it pushes.', build: { parts: [
    { part: 'core', col: 2, row: 2 }, { part: 'tank', col: 1, row: 1 }, { part: 'boiler', col: 2, row: 1 }, { part: 'plate', col: 3, row: 1 },
    { part: 'leg', col: 0, row: 0 }, { part: 'twin', col: 1, row: 0 }, { part: 'leg', col: 3, row: 0 }, { part: 'pepper', col: 2, row: 3 }] } },
  jackrabbit: { name: 'Jackrabbit', text: 'Light and quick, with one seat.', build: { parts: [
    { part: 'core', col: 2, row: 2 }, { part: 'tank', col: 1, row: 1 }, { part: 'gyro', col: 2, row: 1 }, { part: 'fins', col: 3, row: 1 },
    { part: 'leg', col: 1, row: 0 }, { part: 'whisper', col: 2, row: 0 }, { part: 'leg', col: 3, row: 0 }, { part: 'pepper', col: 2, row: 3 }] } },
  espresso: { name: 'Espresso', text: 'Runs hot, serves breakfast. Lopsided.', build: { parts: [
    { part: 'core', col: 2, row: 2 }, { part: 'scoop', col: 1, row: 1 }, { part: 'boiler', col: 2, row: 1 }, { part: 'diner', col: 3, row: 1 },
    { part: 'leg', col: 1, row: 0 }, { part: 'stub', col: 2, row: 0 }, { part: 'leg', col: 3, row: 0 }, { part: 'pepper', col: 2, row: 3 }] } },
};

export function cells(p: Placed): [number, number][] {
  const d = PART[p.part], out: [number, number][] = [];
  for (let x = 0; x < d.w; x++) for (let y = 0; y < d.h; y++) out.push([p.col + x, p.row + y]);
  return out;
}
const key = (x: number, y: number) => y * 10 + x;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const, CORNERS = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
function grid(b: Build): Map<number, number> {
  const m = new Map<number, number>();
  b.parts.forEach((p, i) => cells(p).forEach(([x, y]) => m.set(key(x, y), i)));
  return m;
}

/** Why a ship can't fly, in the words the player sees, or null. */
export function problem(b: Build): string | null {
  const g = new Map<number, number>();
  for (const [i, p] of b.parts.entries()) for (const [x, y] of cells(p)) {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return 'That part is outside the frame.';
    if (g.has(key(x, y))) return 'Two parts are in the same place.';
    g.set(key(x, y), i);
  }
  const has = (c: string) => b.parts.filter((p) => PART[p.part].class === c);
  if (b.parts.filter((p) => p.part === 'core').length !== 1) return 'A ship needs its Bell.';
  if (!has('engine').length) return 'A ship needs an engine.';
  if (has('active').length > 1) return 'Only one active part fits.';
  for (const p of b.parts) if (['engine', 'leg'].includes(PART[p.part].class)) for (const [x] of cells(p)) for (let y = p.row - 1; y >= 0; y--) if (g.has(key(x, y))) return `Nothing can sit below the ${PART[p.part].name}.`;
  const seen = new Set<number>([b.parts.findIndex((p) => p.part === 'core')]);
  for (const i of seen) for (const [x, y] of cells(b.parts[i])) for (const [dx, dy] of SIDES) { const n = x + dx < 0 || x + dx >= COLS ? undefined : g.get(key(x + dx, y + dy)); if (n !== undefined) seen.add(n); }
  return seen.size === b.parts.length ? null : 'Every part has to connect to the Bell.';
}

export function computeStats(b: Build): ShipStats {
  const g = grid(b), hot = b.parts.map(() => false);
  b.parts.forEach((p, i) => {
    if (PART[p.part].class !== 'boiler' || p.broken) return;
    for (const [x, y] of cells(p)) for (const [dx, dy] of p.part === 'star-boiler' ? [...SIDES, ...CORNERS] : SIDES) {
      const n = x + dx < 0 || x + dx >= COLS ? undefined : g.get(key(x + dx, y + dy));
      if (n !== undefined && n !== i && PART[b.parts[n].part].hot) hot[n] = true;
    }
  });
  const sum = { thrust: 0, burn: 0, fuel: 0, regen: 0, seats: 0, legs: 0, speedTol: 0, angleTol: 0, armor: 0, turnX: 1, windX: 1, plumeX: 1, scrapX: 1, gunX: 1, dmgX: 1 };
  let mass = 0, mx = 0, my = 0, tx = 0; const behaviors: string[] = [], legX: number[] = [], all = b.parts.flatMap(cells), low = Math.min(...all.map(([, y]) => y));
  b.parts.forEach((p, i) => {
    const d = PART[p.part], cx = p.col + d.w / 2, cy = p.row + d.h / 2;
    mass += d.mass; mx += d.mass * cx; my += d.mass * cy;
    if (p.broken && p.part !== 'core') { if (d.class === 'engine') { sum.thrust += (d.mods.thrust ?? 0) * 0.5; sum.burn += d.mods.burn ?? 0; tx += (d.mods.thrust ?? 0) * 0.5 * cx; } return; } // a broken engine limps
    const list: Mods[] = hot[i] && d.hot ? [d.mods, d.hot] : [d.mods];
    if (d.class === 'leg' && p.row > low) return; // something hangs lower, so this foot never touches
    for (const m of list) for (const k of Object.keys(m) as (keyof Mods)[]) { if (k.endsWith('X')) sum[k] *= m[k]!; else sum[k] += m[k]!; if (k === 'thrust') tx += m.thrust! * cx; }
    if (d.class === 'leg') legX.push(p.col);
    if (d.behavior) behaviors.push(hot[i] ? `${d.behavior}+` : d.behavior);
  });
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v)), cx = mx / mass, stance = legX.length > 1 ? Math.max(...legX) - Math.min(...legX) : 0;
  return {
    mass, thrust: sum.thrust, burn: Math.max(LIMITS.minBurn, sum.burn), maxFuel: sum.fuel, regen: sum.regen, seats: sum.seats,
    turn: clamp(3.6 * Math.sqrt(16 / mass) * sum.turnX, ...LIMITS.turn), drift: clamp((cx - tx / (sum.thrust || 1)) * 0.5, -LIMITS.drift, LIMITS.drift),
    speedTol: clamp(44 + 8 * Math.min(4, sum.legs) + sum.speedTol, ...LIMITS.speedTol), angleTol: clamp(0.16 + 0.06 * stance + sum.angleTol, ...LIMITS.angleTol),
    windX: clamp(sum.windX * Math.sqrt(all.length / 7), ...LIMITS.windX), plumeX: sum.plumeX, scrapX: sum.scrapX, gunX: sum.gunX, dmgX: sum.dmgX, armor: sum.armor,
    feet: (my / mass - low) * CELL, halfWidth: Math.max(...all.map(([x]) => Math.max(Math.abs(x - cx), Math.abs(x + 1 - cx)))) * CELL, hot, behaviors,
  };
}

/** Acceleration under full thrust. The Ember never lets a ship be too heavy to fly. */
export const accel = (s: ShipStats, gravity: number) => Math.min(LIMITS.maxAccel, Math.max(s.thrust / s.mass, gravity * LIMITS.minTwr));
