// The ability button: Flicker, or whatever active part replaces it. One charge, back on any landing or after 8 s.
import { hurtFoe } from './foes';
import { groundAt } from './ground';
import { CEILING, DT } from './physics';
import type { Flight, Foe, Input } from './types';

export const DASH_TIME = 0.28;
const DASH = 90, UPRIGHT = 0.12, MOST = 220, RECHARGE = 8;
const REEL = 240, REEL_SPEED = 90, REEL_LIMIT = 6, DOOR_UP = 120, BURN = 30;

const ACTIVE = ['coil', 'hook', 'hourglass', 'door'];
export function abilityOf(f: Flight): { id: string; hot: boolean } {
  for (const b of f.stats.behaviors) {
    const hot = b.endsWith('+'), id = hot ? b.slice(0, -1) : b;
    if (ACTIVE.includes(id)) return { id, hot };
  }
  return { id: 'flicker', hot: false };
}
const charges = (f: Flight) => (f.stats.behaviors.includes('hook+') ? 2 : 1);

const burn = (f: Flight, foe: Foe) => hurtFoe(f, foe, BURN * f.stats.plumeX * (f.flameX ?? 1));

function flicker(f: Flight, distance: number): boolean {
  const { ship } = f, a = Math.abs(ship.angle) <= UPRIGHT ? 0 : ship.angle;
  f.dash = { x: ship.x, y: ship.y, vx: ship.vx, vy: ship.vy };
  ship.flicker = DASH_TIME;
  ship.flickerX = Math.sin(a) * (distance / DASH_TIME);
  ship.flickerY = -Math.cos(a) * (distance / DASH_TIME);
  ship.vx = ship.vy = 0; // the dash moves the ship itself
  return true;
}

/** True means the charge was spent. */
export const abilities: Record<string, (f: Flight, hot: boolean) => boolean> = {
  flicker: (f) => flicker(f, DASH),
  coil: (f) => flicker(f, DASH * 2),
  hourglass: (f, hot) => { f.slow = hot ? 5 : 3; return true; },
  hook: (f) => {
    const { ship } = f;
    let near = REEL;
    let to = -1;
    for (let i = 0; i < f.pads.length; i++) {
      const d = Math.hypot(f.pads[i].x - ship.x, f.pads[i].y - ship.y);
      if (d <= near) { near = d; to = i; }
    }
    if (to < 0) return false;
    f.reel = to;
    f.reelTime = 0;
    return true;
  },
  door: (f, hot) => {
    const { ship, stats } = f;
    const pad = f.pads.find((p) => p.x - p.half > ship.x);
    if (!pad) return false;
    if (hot) for (const foe of f.foes) if (Math.hypot(foe.x - ship.x, foe.y - ship.y) < 60) burn(f, foe);
    ship.x = pad.x;
    ship.y = Math.max(CEILING, pad.y - DOOR_UP - stats.feet);
    ship.vx = ship.vy = ship.omega = 0;
    return true;
  },
};

/** One step of a dash: along its line, but never into the ground. A slope is slid up; a wall stops it. */
function dash(f: Flight, dt: number, hot: boolean): void {
  const { ship, stats } = f, t = Math.min(dt, ship.flicker);
  ship.vx = ship.vy = 0;
  let x = Math.max(stats.halfWidth, Math.min(f.width - stats.halfWidth, ship.x + ship.flickerX * t));
  let floor = groundAt(f.ground, x) - stats.feet - 1;
  let y = Math.max(CEILING, ship.y + ship.flickerY * t);
  if (y - floor > 2 * Math.hypot(ship.flickerX, ship.flickerY) * t + 1) { x = ship.x; floor = groundAt(f.ground, x) - stats.feet - 1; }
  ship.x = x;
  ship.y = Math.min(y, floor);
  ship.flicker -= t;
  if (ship.flicker > 1e-9) return;
  ship.flicker = 0;
  const came = f.dash!;
  if (hot) for (const foe of f.foes) if (fromLine(foe, came.x, came.y, ship.x, ship.y) < 24) burn(f, foe);
  // Out at about the speed it came in with: mostly the way of the dash, a little the old way.
  const speed = Math.hypot(came.vx, came.vy), d = Math.hypot(ship.flickerX, ship.flickerY);
  const ux = (2 * ship.flickerX) / d + came.vx / (speed || 1), uy = (2 * ship.flickerY) / d + came.vy / (speed || 1);
  const k = Math.min(MOST, speed) / Math.hypot(ux, uy);
  ship.vx = ux * k;
  ship.vy = uy * k;
}

function fromLine(p: { x: number; y: number }, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - ax - dx * t, p.y - ay - dy * t);
}

/** Pulls toward a point just over the pad, then lets go to settle on it. */
function reel(f: Flight, dt: number): void {
  const { ship, stats } = f, pad = f.pads[f.reel!];
  f.reelTime = (f.reelTime ?? 0) + dt;
  ship.vx = ship.vy = ship.omega = ship.angle = 0;
  const top = pad.y - stats.feet - 3, dx = pad.x - ship.x, dy = top - ship.y, d = Math.hypot(dx, dy);
  if (d < 2 || f.reelTime > REEL_LIMIT) { f.reel = undefined; ship.vx = pad.vx ?? 0; ship.vy = stats.speedTol * 0.4; return; }
  const step = Math.min(d, REEL_SPEED * dt);
  let x = ship.x + (dx / d) * step, y = ship.y + (dy / d) * step;
  if (Math.abs(x - pad.x) > pad.half * 0.5) {
    // Over the ground between: stay clear, going straight up a wall.
    const floor = groundAt(f.ground, x) - stats.feet - 8;
    if (y > floor) {
      if (floor < ship.y - 2 * step) { x = ship.x; y = ship.y - step; }
      else y = floor;
    }
  }
  ship.x = x;
  ship.y = Math.max(CEILING, y);
}

export function setup(_f: Flight): void {}

export function system(f: Flight, input: Input, dt: number): void {
  const { ship } = f, pressed = input.ability && !f.abilityHeld;
  f.abilityHeld = input.ability;
  if (ship.landed !== null) {
    f.reel = undefined;
    ship.flicker = 0;
    ship.charge = Math.max(ship.charge, charges(f));
    return;
  }
  if (ship.charge < charges(f)) {
    if (ship.recharge <= 0) ship.recharge = RECHARGE;
    ship.recharge -= DT;
    if (ship.recharge <= 1e-9) { ship.charge++; ship.recharge = 0; }
  }
  if (pressed && ship.charge > 0 && ship.flicker <= 0 && f.reel === undefined) {
    const { id, hot } = abilityOf(f);
    if (abilities[id](f, hot)) {
      ship.charge--;
      f.events.push({ type: 'ability', id });
    }
  }
  if (ship.flicker > 0) dash(f, dt, f.stats.behaviors.includes('coil+'));
  else if (f.reel !== undefined) reel(f, dt);
}
