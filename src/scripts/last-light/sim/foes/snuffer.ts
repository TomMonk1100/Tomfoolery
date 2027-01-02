// Snuffer: sits on the ground and lobs a slow orb. It cannot fire steeply upward, so hover over it.
import type { Flight, Foe } from '../types';
import { type FoeDef, groundSite, make, setMode, shipDistance, tell } from './common';

const EVERY = 2.6, TELL = 0.7, SPEED = 110, RANGE = 360, OVERHEAD = 0.6, MUZZLE = 8;

const canHit = (f: Flight, foe: Foe) => {
  const dx = f.ship.x - foe.x, up = foe.y - MUZZLE - f.ship.y;
  return shipDistance(f, foe.x, foe.y) < RANGE && Math.abs(Math.atan2(dx, up)) > OVERHEAD && f.ship.landed === null;
};

/** `a` counts down to the next warning, `b` is where the eye looks, from upright. */
function step(f: Flight, foe: Foe, dt: number): void {
  foe.b = Math.atan2(f.ship.x - foe.x, foe.y - f.ship.y);
  if (foe.mode === 'idle') {
    foe.a = Math.max(0, foe.a! - dt);
    if (foe.a === 0 && canHit(f, foe)) tell(f, foe);
    return;
  }
  if (foe.t < TELL) return;
  setMode(foe, 'idle');
  foe.a = EVERY - TELL;
  if (!canHit(f, foe)) return;
  const speed = SPEED + 30 * f.spec.act, x = foe.x, y = foe.y - MUZZLE, dx = f.ship.x - x, dy = f.ship.y - y, d = Math.hypot(dx, dy) || 1;
  f.shots.push({ x, y, vx: (dx / d) * speed, vy: (dy / d) * speed, mine: false, life: (RANGE + 40) / speed });
}

export const snuffer: FoeDef = {
  kind: 'snuffer', cost: 2, act: 0, hp: 40, r: 12, step,
  spawn(f, rand) {
    const at = groundSite(f, rand, 9);
    return at && { ...make('snuffer', at.x, at.y), a: 0.5 + rand() * 1.5 };
  },
};
