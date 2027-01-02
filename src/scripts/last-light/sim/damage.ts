import { CELL, cells, computeStats } from './build';
import { onCrash, onLastLight } from './behaviors';
import { PART } from './parts';
import type { Flight, Point } from './types';

const REWIND = 0.9, SAFE = 1;

/** The centre of mass, in grid cells. `ship.x, y` is this point. */
export function centerOfMass(f: Flight): Point {
  let mass = 0, x = 0, low = Infinity;
  for (const p of f.build.parts) {
    const d = PART[p.part];
    mass += d.mass; x += d.mass * (p.col + d.w / 2); low = Math.min(low, p.row);
  }
  return { x: x / mass, y: low + f.stats.feet / CELL };
}

/** A grid position (cells) in world units, leaning with the ship. */
function toWorld(f: Flight, com: Point, col: number, row: number): Point {
  const x = (col - com.x) * CELL, y = (com.y - row) * CELL, c = Math.cos(f.ship.angle), s = Math.sin(f.ship.angle);
  return { x: f.ship.x + x * c - y * s, y: f.ship.y + x * s + y * c };
}

export function partCenter(f: Flight, index: number): Point {
  const p = f.build.parts[index], d = PART[p.part];
  return toWorld(f, centerOfMass(f), p.col + d.w / 2, p.row + d.h / 2);
}

export function loseLight(f: Flight, why: string): void {
  if (f.state === 'lost') return;
  f.why = why;
  f.ship.pips = Math.max(0, f.ship.pips - 1);
  f.ship.safe = SAFE;
  f.events.push({ type: 'pip-lost', left: f.ship.pips });
  if (f.ship.pips === 0 && !onLastLight(f)) { f.state = 'lost'; f.events.push({ type: 'lost' }); }
}

/** Armor, then the part nearest (x, y), then a light. Returns the part broken, -1 for armor or a light, null for nothing. */
export function hitShip(f: Flight, x: number, y: number, why: string): number | null {
  const { ship } = f;
  if (f.state === 'lost' || f.state === 'won' || f.rewind > 0 || ship.safe > 0 || ship.flicker > 0) return null;
  f.events.push({ type: 'hurt', x, y });
  if (ship.armor > 0) { ship.armor--; ship.safe = SAFE; return -1; }
  const com = centerOfMass(f);
  let best = 0, near = Infinity;
  f.build.parts.forEach((p, i) => {
    for (const [cx, cy] of cells(p)) {
      const at = toWorld(f, com, cx + 0.5, cy + 0.5), d = Math.hypot(at.x - x, at.y - y);
      if (d < near) { near = d; best = i; }
    }
  });
  const part = f.build.parts[best];
  if (part.broken || part.part === 'core') { loseLight(f, why); return -1; }
  part.broken = true;
  f.stats = computeStats(f.build);
  ship.fuel = Math.min(ship.fuel, f.stats.maxFuel);
  ship.safe = SAFE;
  f.events.push({ type: 'part-broken', part: best });
  return best;
}

export function hurtShip(f: Flight, x: number, y: number, why: string): boolean {
  return hitShip(f, x, y, why) !== null;
}

/** Flying into the ground: armor bounces, otherwise a light and a rewind. The caller has put the ship back above ground. */
export function crash(f: Flight, why: string): void {
  const { ship } = f;
  f.why = why;
  f.events.push({ type: 'crash', why });
  if (ship.armor > 0) {
    ship.armor--; ship.safe = SAFE;
    ship.vy = -60; ship.vx *= 0.5;
    return;
  }
  if (onCrash(f)) return;
  loseLight(f, why);
  if (f.ship.pips === 0) return;
  f.rewind = REWIND;
  ship.vx = ship.vy = ship.omega = 0;
  ship.thrusting = false;
  f.events.push({ type: 'rewind' });
}
