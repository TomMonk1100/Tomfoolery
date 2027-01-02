// The dash. The skill button is in skills.ts. The charge comes back on any landing,
// with any kill it makes, or after 5 s.
import { FOES, hurtFoe } from './foes';
import { groundAt } from './ground';
import { CEILING, DT } from './physics';
import { copies } from './behaviors/power';
import type { Flight, Foe, Input } from './types';

export const DASH_TIME = 0.28;
const DASH = 100, UPRIGHT = 0.12, LEAVE = [70, 120], RECHARGE = 5;
/** The strike: how hard, how wide, and how far and how far off the lean it will find a Hush by itself. */
const STRIKE = { damage: 40, width: 24, seek: 170, cone: 1.25, past: 35 };

const charges = (f: Flight) => 1 + copies(f, 'spring');

/** The nearest Hush roughly where the ship leans. The dash goes to it and a little past. */
function prey(f: Flight, lean: number, reach: number, cone: number): Foe | null {
  const { ship } = f;
  let best: Foe | null = null, near = reach;
  for (const foe of f.foes) {
    if (foe.mode === 'dead') continue;
    const dx = foe.x - ship.x, dy = foe.y - ship.y, d = Math.hypot(dx, dy);
    if (d >= near || foe.y > groundAt(f.ground, foe.x) - 14 && d > 60) continue;
    let off = Math.atan2(dx, -dy) - lean;
    if (off > Math.PI) off -= Math.PI * 2; else if (off < -Math.PI) off += Math.PI * 2;
    if (Math.abs(off) <= cone) { best = foe; near = d; }
  }
  return best;
}

function flicker(f: Flight, distance: number, input: Input): void {
  const { ship } = f;
  let a = Math.abs(ship.angle) <= UPRIGHT ? 0 : ship.angle, cone = STRIKE.cone;
  // The easier flying styles barely lean: there it goes the way that is held, or to whoever is nearest.
  if (f.style !== 'classic') {
    const way = Number(input.right) - Number(input.left);
    a = way * 1.35;
    if (!way) cone = Math.PI;
  }
  const foe = prey(f, a, STRIKE.seek + distance - DASH, cone);
  if (foe) { a = Math.atan2(foe.x - ship.x, ship.y - foe.y); distance = Math.max(distance, Math.hypot(foe.x - ship.x, foe.y - ship.y) + STRIKE.past); }
  struck.set(f, []);
  f.dash = { x: ship.x, y: ship.y, vx: ship.vx, vy: ship.vy };
  ship.flicker = DASH_TIME;
  ship.flickerX = Math.sin(a) * (distance / DASH_TIME);
  ship.flickerY = -Math.cos(a) * (distance / DASH_TIME);
  ship.vx = ship.vy = 0; // the dash moves the ship itself
}

/** One step of a dash: along its line, but never into the ground. A slope is slid up; a wall stops it. */
function dash(f: Flight, dt: number, hot: boolean): void {
  const { ship, stats } = f, t = Math.min(dt, ship.flicker), px = ship.x, py = ship.y;
  ship.vx = ship.vy = 0;
  let x = Math.max(stats.halfWidth, Math.min(f.width - stats.halfWidth, ship.x + ship.flickerX * t));
  let floor = groundAt(f.ground, x) - stats.feet - 1;
  let y = Math.max(CEILING, ship.y + ship.flickerY * t);
  if (y - floor > 2 * Math.hypot(ship.flickerX, ship.flickerY) * t + 1) { x = ship.x; floor = groundAt(f.ground, x) - stats.feet - 1; }
  ship.x = x;
  ship.y = Math.min(y, floor);
  ship.flicker -= t;
  strike(f, px, py, hot);
  if (ship.flicker > 1e-9) return;
  ship.flicker = 0;
  const came = f.dash!;
  // Out at a calm speed, mostly the way of the dash and a little the old way, upright and hard to hurt for a moment.
  const speed = Math.hypot(came.vx, came.vy), d = Math.hypot(ship.flickerX, ship.flickerY);
  const ux = (2 * ship.flickerX) / d + came.vx / (speed || 1), uy = (2 * ship.flickerY) / d + came.vy / (speed || 1);
  const k = Math.max(LEAVE[0], Math.min(LEAVE[1], speed)) / Math.hypot(ux, uy);
  ship.vx = ux * k;
  ship.vy = Math.min(40, uy * k);
  ship.omega = 0;
  ship.angle = Math.max(-0.35, Math.min(0.35, ship.angle));
  ship.safe = Math.max(ship.safe, 0.25);
}

const struck = new WeakMap<Flight, number[]>(); // who this dash has already hit
/** Cuts whatever this step of the dash went through. A kill gives the charge back, so dashes chain. */
function strike(f: Flight, px: number, py: number, hot: boolean): void {
  const { ship } = f, done = struck.get(f) ?? [];
  for (const foe of f.foes) {
    if (foe.mode === 'dead' || done.includes(foe.id)) continue;
    const r = Object.hasOwn(FOES, foe.kind) ? FOES[foe.kind].r : 10;
    if (fromLine(foe, px, py, ship.x, ship.y) > STRIKE.width + r) continue;
    done.push(foe.id);
    f.dashing = true;
    hurtFoe(f, foe, STRIKE.damage * (copies(f, 'ram', 1) ? 2 : 1) * (hot ? 1.5 : 1));
    f.dashing = false;
    if ((foe.mode as string) !== 'dead') continue;
    ship.charge = Math.max(ship.charge, 1); ship.recharge = 0;
  }
}

function fromLine(p: { x: number; y: number }, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - ax - dx * t, p.y - ay - dy * t);
}

export function setup(_f: Flight): void {}

export function system(f: Flight, input: Input, dt: number): void {
  const { ship } = f, pressed = input.ability && !f.abilityHeld;
  f.abilityHeld = input.ability;
  if (ship.landed !== null) {
    ship.flicker = 0;
    ship.charge = Math.max(ship.charge, charges(f));
    return;
  }
  if (ship.charge < charges(f)) {
    if (ship.recharge <= 0) ship.recharge = RECHARGE;
    ship.recharge -= DT * (f.boil > 0 ? 2 : 1);
    if (ship.recharge <= 1e-9) { ship.charge++; ship.recharge = 0; }
  }
  if (pressed && ship.charge > 0 && ship.flicker <= 0 && f.reel === undefined) {
    flicker(f, DASH * (copies(f, 'coil') ? 2 : 1), input);
    ship.charge--;
    f.events.push({ type: 'ability', id: 'flicker' });
  }
  if (ship.flicker > 0) dash(f, dt, f.stats.behaviors.includes('coil+'));
}
