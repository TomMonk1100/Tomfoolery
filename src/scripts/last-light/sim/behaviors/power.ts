// What the part behaviors remember during one flight, and small things they share.
import { pairsIn } from '../../data/pairs';
import type { Flight, Point, ShipStats } from '../types';

/** A shot of the ship's own, or a Hush shot sent back. */
export interface Bolt extends Point { kind: 'pepper' | 'rivet' | 'rocket' | 'back'; vx: number; vy: number; life: number; damage: number; pierce: boolean; hit: number[] }
/** Something to draw for a moment. A ring's `x2` is its radius. */
export interface Fx { kind: string; x: number; y: number; x2: number; y2: number; born: number; life: number }

export interface Power {
  stats: ShipStats | null; pairs: Set<string>;       // pairs of `stats`, worked out again when a part breaks
  timers: number[];                                  // one per entry of stats.behaviors
  digs: number; bounces: number; mends: number;      // used this flight
  eggs: number; drills: number;                      // a bit per pad that has paid
  perched: Point | null;                             // standing on bare ground, dug in
  boost: number;                                     // seconds of Tex-Mex flame left
  piles: Float32Array | null;                        // noodle height, one per PILE of ground
  beeBlock: number[]; beeSting: number[];            // seconds until each bee can again
  rings: { wait: number }[];                         // Dinner Bell rings still to ring
  bolts: Bolt[]; fx: Fx[];
  path: Point[]; pool: Point[];                      // the Sextant's line
}

declare module '../types' {
  interface Flight { power?: Power }
  interface Placed { spent?: boolean }               // a Phoenix Egg that has hatched
}

export const PILE = 20, SOFT = 4;

export function power(f: Flight): Power {
  const p = (f.power ??= {
    stats: null, pairs: new Set(), timers: [], digs: 0, bounces: 0, mends: 0, eggs: 0, drills: 0, perched: null, boost: 0,
    piles: null, beeBlock: [], beeSting: [], rings: [], bolts: [], fx: [], path: [], pool: [],
  });
  if (p.stats !== f.stats) {
    p.stats = f.stats;
    p.pairs = new Set(pairsIn(f.build).map((pair) => pair.id));
  }
  return p;
}

export const paired = (f: Flight, id: string) => power(f).pairs.has(id);

/** How many of a behavior the ship has working, a hot one counting `hot` times. */
export function copies(f: Flight, id: string, hot = 2): number {
  let n = 0;
  for (const b of f.stats.behaviors) {
    if (b === id) n++;
    else if (b.length === id.length + 1 && b.startsWith(id) && b.endsWith('+')) n += hot;
  }
  return n;
}

export function draw(f: Flight, kind: string, x: number, y: number, x2: number, y2: number, life: number): void {
  power(f).fx.push({ kind, x, y, x2, y2, born: f.time, life });
}

/** Lightning, a pull or a flash: told to the view and the sound, and drawn for a moment. */
export function zap(f: Flight, id: string, from: Point, to: Point): void {
  f.events.push({ type: 'zap', from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y }, id });
  draw(f, id, from.x, from.y, to.x, to.y, 0.18);
}

export function pay(f: Flight, amount: number, x: number, y: number): void {
  if (amount <= 0) return;
  f.scrap += amount;
  f.events.push({ type: 'scrap', amount, x, y });
}
