// Gnat: worth little alone, never alone. A cloud of them rushes the ship; each that gets there bites a piece out of your overdrive bar. With nothing left to bite, it bites you.
import { groundAt } from '../ground';
import { CEILING } from '../physics';
import type { Flight, Foe } from '../types';
import { hurtShip } from '../damage';
import { airSite, die, type FoeDef, make, onStartPad, touches } from './common';

const PACE = 105, STEER = 2.6, APART = 22, BITE = 0.13;

function step(f: Flight, foe: Foe, dt: number): void {
  const { ship } = f;
  let dx = ship.x - foe.x, dy = ship.y - foe.y;
  const d = Math.hypot(dx, dy) || 1, calm = onStartPad(f) ? 0.15 : 1;
  // Each weaves its own way in, wider when far out.
  const weave = Math.sin(f.time * 4 + foe.id * 2.1) * Math.min(1, d / 120) * 0.9;
  dx /= d; dy /= d;
  let wx = (dx - dy * weave) * PACE * calm, wy = (dy + dx * weave) * PACE * calm;
  for (const o of f.foes) {
    if (o === foe || o.kind !== 'gnat' || o.mode === 'dead') continue;
    const ax = foe.x - o.x, ay = foe.y - o.y, a = Math.hypot(ax, ay);
    if (a < APART && a > 0) { wx += (ax / a) * 70; wy += (ay / a) * 70; }
  }
  const k = 1 - Math.exp(-STEER * dt);
  foe.vx += (wx - foe.vx) * k; foe.vy += (wy - foe.vy) * k;
  foe.x += foe.vx * dt;
  foe.y = Math.max(CEILING - 20, Math.min(groundAt(f.ground, foe.x) - 8, foe.y + foe.vy * dt));
  if (!touches(f, foe.x, foe.y, 2) || ship.flicker > 0) return;
  if (ship.safe <= 0 && ship.landed === null) {
    if (f.boil > 0 || f.heat > 0) { f.heat = Math.max(0, f.heat - BITE); f.events.push({ type: 'bite', x: foe.x, y: foe.y }); }
    else hurtShip(f, foe.x, foe.y, 'Eaten by gnats');
  }
  die(f, foe, false);
}

export const gnat: FoeDef = {
  kind: 'gnat', cost: 0.5, act: 0, hp: 6, r: 7, step,
  spawn(f, rand) { const at = airSite(f, rand, 60, 200); return at && make('gnat', at.x, at.y); },
};
