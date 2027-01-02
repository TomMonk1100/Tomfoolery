// What every Hush shares: how it is hurt and dies, what it touches, and where it may appear.
import { groundAt } from '../ground';
import { CEILING } from '../physics';
import { killed } from '../fight';
import type { Flight, Foe, Point } from '../types';

/** Nothing appears this close to the start pad. */
export const SPAWN_CLEAR = 160;
const PAD_SKY = 200, APART = 50, CHOIR_REACH = 140, HIT_EVERY = 1 / 6, GONE = 0.5;

export interface FoeDef {
  kind: string; cost: number; act: 0 | 1 | 2; hp: number;
  r: number;   // how big it is to a shot
  /** Chooses its own place and returns itself, or null when there is none. Health and id are added after. */
  spawn(f: Flight, rand: () => number): Foe | null;
  step(f: Flight, foe: Foe, dt: number): void;
}

export const make = (kind: string, x: number, y: number, mode = 'idle'): Foe => ({ id: 0, kind, x, y, vx: 0, vy: 0, hp: 0, t: 0, mode });

export function setMode(foe: Foe, mode: string): void { foe.mode = mode; foe.t = 0; }

/** Starts an attack's warning. */
export function tell(f: Flight, foe: Foe): void {
  setMode(foe, 'tell');
  f.events.push({ type: 'foe-fire', foe: foe.id });
}

/** `by` is false for a Hush that ended itself: no drops, no chain. */
export function die(f: Flight, foe: Foe, by = true): void {
  if (foe.mode === 'dead') return;
  foe.hp = 0;
  foe.vx = foe.vy = 0;
  setMode(foe, 'dead');
  if (by) killed(f, foe);
  else f.events.push({ type: 'foe-dead', foe: foe.id, kind: foe.kind, x: foe.x, y: foe.y, chain: 0, dash: false });
}

/** A dead foe stays half a second, to burst. */
export const gone = (foe: Foe) => foe.mode === 'dead' && foe.t >= GONE;
export const liveFoes = (f: Flight): Foe[] => f.foes.filter((e) => e.mode !== 'dead');

/** The share of a hit that gets through. Near a singing Choir nothing else is hurt; a boss with its guards up takes little. */
export function opening(f: Flight, foe: Foe): number {
  if (foe.kind === 'choir') return foe.mode === 'sing' ? 1 : 0.35;
  if (foe.kind === 'lamplighter') return foe.mode === 'blind' ? 3 : 0.6;
  if (foe.kind === 'undertow' || foe.kind === 'lasthour') return f.foes.some((e) => e.of === foe.id && e.mode !== 'dead') ? 0.2 : 1;
  for (const c of f.foes) if (c.kind === 'choir' && c.mode === 'sing' && Math.hypot(c.x - foe.x, c.y - foe.y) <= CHOIR_REACH) return 0.15;
  return 1;
}
export const BOSSES: readonly string[] = ['lamplighter', 'undertow', 'lasthour'];

/** `quiet` is for damage that comes every step: fire. It flashes nothing. */
export function hurtFoe(f: Flight, foe: Foe, damage: number, quiet = false): void {
  if (foe.mode === 'dead' || damage <= 0) return;
  damage *= opening(f, foe) * (foe.burn && f.cards.plasma ? 1.5 : 1);
  foe.hp -= damage;
  if (!quiet && f.time >= (foe.hitAt ?? 0)) {
    foe.hitAt = f.time + HIT_EVERY;
    f.events.push({ type: 'foe-hit', foe: foe.id, x: foe.x, y: foe.y, damage });
  }
  if (foe.hp <= 1e-9) die(f, foe);
}

/** How wide the ship is to the Hush: a little less than it looks, so a near miss is a miss. */
export const hullRadius = (f: Flight) => Math.max(9, Math.min(15, f.stats.halfWidth * 0.8));
export const shipDistance = (f: Flight, x: number, y: number) => Math.hypot(f.ship.x - x, f.ship.y - y);
export const touches = (f: Flight, x: number, y: number, r: number) => shipDistance(f, x, y) < r + hullRadius(f);
export const onStartPad = (f: Flight) => f.ship.landed === 0;

/** Outside the quiet room round the start pad and the sky above every pad. */
export function mayAppear(f: Flight, x: number, y: number): boolean {
  const start = f.pads[0];
  if (Math.hypot(x - start.x, y - start.y) < SPAWN_CLEAR) return false;
  for (const p of f.pads) {
    if (Math.abs(x - p.x) <= p.half + (p.range ?? 0) && y <= p.y && y >= p.y - PAD_SKY) return false;
  }
  return true;
}

const roomy = (f: Flight, x: number, y: number) => f.foes.every((e) => Math.hypot(e.x - x, e.y - y) >= APART);

/** A place in the air, `low` to `high` above the ground. Half the time, beside a Choir if there is one. */
export function airSite(f: Flight, rand: () => number, low: number, high: number): Point | null {
  const from = f.pads[0].x + 120, to = f.width - 60;
  const choir = f.foes.find((e) => e.kind === 'choir');
  for (let i = 0; i < 60; i++) {
    const beside = choir && i < 20 && rand() < 0.5;
    const x = beside ? choir.x + (rand() - 0.5) * 220 : from + rand() * (to - from);
    if (x < from || x > to) continue;
    const ground = groundAt(f.ground, x);
    const y = Math.max(CEILING + 30, ground - low - rand() * (high - low));
    if (y <= ground - low * 0.8 && mayAppear(f, x, y) && roomy(f, x, y)) return { x, y };
  }
  return null;
}

/** A place on the ground, off every pad. */
export function groundSite(f: Flight, rand: () => number, lift: number): Point | null {
  const from = f.pads[0].x + SPAWN_CLEAR, to = f.width - 60;
  for (let i = 0; i < 60; i++) {
    const x = from + rand() * (to - from), y = groundAt(f.ground, x) - lift;
    if (f.pads.every((p) => Math.abs(x - p.x) > p.half + (p.range ?? 0) + 24) && mayAppear(f, x, y) && roomy(f, x, y)) return { x, y };
  }
  return null;
}
