// What hurts the ship: a shield goes first, then a light. No lights left is the end of the run.
import type { Flight } from './types';

const REWIND = 0.9, SAFE = 1.3;

export function loseLight(f: Flight, why: string): void {
  const { ship } = f;
  if (f.state === 'lost' || f.state === 'won') return;
  f.why = why;
  ship.pips = Math.max(f.spec.kind === 'engine' ? 1 : 0, ship.pips - 1); // nobody loses the last flight
  ship.safe = Math.max(ship.safe, SAFE);
  f.events.push({ type: 'pip-lost', left: ship.pips });
  if (ship.pips > 0) return;
  if (f.cards.chair && !f.chairUsed) { // The Empty Chair
    f.chairUsed = true;
    ship.pips = 2; ship.safe = 3;
    f.events.push({ type: 'light', left: 2 }, { type: 'say', text: 'Somebody gives up their chair.' });
    return;
  }
  f.state = 'lost';
  f.events.push({ type: 'lost' });
}

export function gainLight(f: Flight, n = 1): void {
  const was = f.ship.pips;
  f.ship.pips = Math.max(was, Math.min(f.gear.maxLights, was + n));
  if (f.ship.pips > was) f.events.push({ type: 'light', left: f.ship.pips });
}
export function gainShield(f: Flight, n = 1): void {
  f.ship.armor = Math.min(5, f.ship.armor + n);
  f.events.push({ type: 'shield', x: f.ship.x, y: f.ship.y });
}

/** Do Over: the hit did not happen, and everything holds still a moment. */
function again(f: Flight): boolean {
  const used = f.timers.mulligan ?? 0;
  if (used >= (f.cards.mulligan ?? 0)) return false;
  f.timers.mulligan = used + 1;
  f.ship.safe = 2.2;
  f.frozen = Math.max(f.frozen, 1.5);
  f.events.push({ type: 'say', text: 'Do over.' });
  return true;
}

/** True when it did hurt: not while dashing, just hit, or safe for some other reason. */
export function hurtShip(f: Flight, x: number, y: number, why: string): boolean {
  const { ship } = f;
  if (f.state === 'lost' || f.state === 'won' || f.rewind > 0 || ship.safe > 0 || ship.flicker > 0) return false;
  f.events.push({ type: 'hurt', x, y });
  if (ship.armor > 0) { ship.armor--; ship.safe = SAFE; } else if (!again(f)) loseLight(f, why);
  return true;
}

/** Flying into the ground. The caller has put the ship back above it. */
export function crash(f: Flight, why: string): void {
  const { ship } = f;
  f.why = why;
  f.events.push({ type: 'crash', why });
  if (ship.armor > 0 || again(f)) {
    if (ship.safe < 2) { ship.armor--; ship.safe = SAFE; }
    ship.vy = -60; ship.vx *= 0.5;
    return;
  }
  loseLight(f, why);
  if ((f.state as string) === 'lost') return;
  f.rewind = REWIND;
  ship.vx = ship.vy = ship.omega = 0;
  ship.thrusting = false;
  f.events.push({ type: 'rewind' });
}
