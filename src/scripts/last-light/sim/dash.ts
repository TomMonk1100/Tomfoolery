// The dash. The charge comes back on any landing, with any kill it makes, or after 5 s. A dash card adds to it.
import { hurtFoe, sizeOf } from './foes';
import { groundAt } from './ground';
import { ceiling, DT } from './physics';
import { bolts, hole, lv, might } from './powers';
import { FRAME } from './ship';
import type { Flight, Foe, Input } from './types';

export const DASH_TIME = 0.28;
const DASH = 110, UPRIGHT = 0.12, LEAVE = [70, 120], RECHARGE = 5;
/** The strike: how hard, how wide, and how far and how far off the lean it will find a Hush by itself. */
const STRIKE = { damage: 42, width: 24, seek: 170, cone: 1.25, past: 35 };

export const dashes = (f: Flight) => (FRAME[f.gear.frame]?.dashes ?? 1) + lv(f, 'spare');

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

function start(f: Flight, input: Input): void {
  const { ship } = f;
  let a = Math.abs(ship.angle) <= UPRIGHT ? 0 : ship.angle, cone = STRIKE.cone, distance = DASH;
  // The easier flying styles barely lean: there it goes the way that is held, or to whoever is nearest.
  if (f.style !== 'classic') {
    const way = Number(input.right) - Number(input.left);
    a = way * 1.35;
    if (!way) cone = Math.PI;
  }
  const foe = prey(f, a, STRIKE.seek, cone);
  if (foe) { a = Math.atan2(foe.x - ship.x, ship.y - foe.y); distance = Math.max(distance, Math.hypot(foe.x - ship.x, foe.y - ship.y) + STRIKE.past); }
  struck.set(f, []);
  f.dash = { x: ship.x, y: ship.y, vx: ship.vx, vy: ship.vy };
  ship.flicker = DASH_TIME;
  ship.flickerX = Math.sin(a) * (distance / DASH_TIME);
  ship.flickerY = -Math.cos(a) * (distance / DASH_TIME);
  ship.vx = ship.vy = 0; // the dash moves the ship itself
  const pit = lv(f, 'blink');
  if (pit) hole(f, ship.x, ship.y, 115 + 15 * pit, 0.9, 30 * (0.6 + 0.4 * pit) * might(f));
}

/** One step of a dash: along its line, but never into the ground. A slope is slid up; a wall stops it. */
function dash(f: Flight, dt: number): void {
  const { ship, stats } = f, t = Math.min(dt, ship.flicker), px = ship.x, py = ship.y;
  ship.vx = ship.vy = 0;
  let x = Math.max(stats.halfWidth, Math.min(f.width - stats.halfWidth, ship.x + ship.flickerX * t));
  let floor = groundAt(f.ground, x) - stats.feet - 1;
  const y = Math.max(ceiling(f), ship.y + ship.flickerY * t);
  if (y - floor > 2 * Math.hypot(ship.flickerX, ship.flickerY) * t + 1) { x = ship.x; floor = groundAt(f.ground, x) - stats.feet - 1; }
  ship.x = x;
  ship.y = Math.min(y, floor);
  ship.flicker -= t;
  strike(f, px, py);
  const comet = lv(f, 'comet'), last = f.zones[f.zones.length - 1];
  if (comet && (last?.kind !== 'fire' || Math.hypot(last.x - ship.x, last.y - ship.y) > 22)) f.zones.push({ kind: 'fire', x: ship.x, y: ship.y, r: 24, life: 2.6, damage: 12 * comet * might(f) * (1 + f.spec.act * 0.5) });
  if (ship.flicker > 1e-9) return;
  ship.flicker = 0;
  const came = f.dash!;
  // Out at a calm speed, mostly the way of the dash and a little the old way, upright and hard to hurt for a moment.
  const speed = Math.hypot(came.vx, came.vy), d = Math.hypot(ship.flickerX, ship.flickerY);
  const ux = (2 * ship.flickerX) / d + came.vx / (speed || 1), uy = (2 * ship.flickerY) / d + came.vy / (speed || 1);
  const k = Math.max(LEAVE[0], Math.min(LEAVE[1], speed)) / (Math.hypot(ux, uy) || 1);
  ship.vx = ux * k;
  ship.vy = Math.min(40, uy * k);
  ship.omega = 0;
  ship.angle = Math.max(-0.35, Math.min(0.35, ship.angle));
  ship.safe = Math.max(ship.safe, 0.25);
  if (lv(f, 'livewire')) bolts(f, 2 + lv(f, 'livewire'), 24 * (0.6 + 0.4 * lv(f, 'livewire')) * might(f), 0, 210);
  if (lv(f, 'skip')) f.slow = Math.max(f.slow, 0.5 + 0.5 * lv(f, 'skip'));
  if (lv(f, 'umbrella')) {
    ship.safe = Math.max(ship.safe, 0.7 + 0.3 * lv(f, 'umbrella'));
    for (let i = f.shots.length - 1; i >= 0; i--) if (Math.hypot(f.shots[i].x - ship.x, f.shots[i].y - ship.y) < 130) f.shots.splice(i, 1);
    f.events.push({ type: 'shield', x: ship.x, y: ship.y });
  }
}

const struck = new WeakMap<Flight, number[]>(); // who this dash has already hit
/** Cuts whatever this step of the dash went through. A kill gives the charge back, so dashes chain. */
function strike(f: Flight, px: number, py: number): void {
  const { ship } = f, done = struck.get(f) ?? [];
  for (const foe of f.foes) {
    if (foe.mode === 'dead' || done.includes(foe.id)) continue;
    if (fromLine(foe, px, py, ship.x, ship.y) > STRIKE.width + sizeOf(foe)) continue;
    done.push(foe.id);
    f.dashing = true;
    hurtFoe(f, foe, STRIKE.damage * (1 + f.spec.act * 0.8) * might(f));
    f.dashing = false;
    if ((foe.mode as string) !== 'dead') continue;
    ship.charge = Math.max(ship.charge, 1); ship.recharge = 0;
  }
}

function fromLine(p: { x: number; y: number }, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - ax - dx * t, p.y - ay - dy * t);
}

export function setup(f: Flight): void { f.ship.charge = dashes(f); }

/** How much of the way back the next dash is, 0 to 1. For the button. */
export const dashBack = (f: Flight) => (f.ship.charge > 0 ? 1 : 1 - f.ship.recharge / RECHARGE);

export function system(f: Flight, input: Input, dt: number): void {
  const { ship } = f, pressed = input.ability && !f.abilityHeld;
  f.abilityHeld = input.ability;
  if (ship.landed !== null) {
    ship.flicker = 0;
    ship.charge = Math.max(ship.charge, dashes(f));
    return;
  }
  if (ship.charge < dashes(f)) {
    if (ship.recharge <= 0) ship.recharge = RECHARGE;
    ship.recharge -= DT * (f.boil > 0 ? 2 : 1);
    if (ship.recharge <= 1e-9) { ship.charge++; ship.recharge = 0; }
  }
  if (pressed && ship.charge > 0 && ship.flicker <= 0) {
    start(f, input);
    ship.charge--;
    f.events.push({ type: 'ability', id: 'dash' });
  }
  if (ship.flicker > 0) dash(f, dt);
}
