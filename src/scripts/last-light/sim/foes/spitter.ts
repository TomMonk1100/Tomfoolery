// Spitter: keeps its distance, swells up, and spits slow shots you can fly between. One at a time in the first sky, three in a fan after.
import { groundAt } from '../ground';
import { CEILING } from '../physics';
import type { Flight, Foe } from '../types';
import { airSite, type FoeDef, make, setMode, shipDistance, tell } from './common';

const KEEP = 190, PACE = 70, RANGE = 330, TELL = 0.7, EVERY = 3.3, FAST = [95, 110, 125];

function step(f: Flight, foe: Foe, dt: number): void {
  const { ship } = f, side = foe.x < ship.x ? -1 : 1, telling = foe.mode === 'tell';
  const wx = ship.x + side * KEEP - foe.x, wy = ship.y - 60 - (foe.id % 4) * 26 + Math.sin(f.time * 1.6 + foe.id) * 22 - foe.y, far = Math.hypot(wx, wy) || 1;
  const pace = telling ? 0 : Math.min(PACE * (far > 260 ? 1.8 : 1), far * 2), k = 1 - Math.exp(-3 * dt);
  foe.vx += ((wx / far) * pace - foe.vx) * k; foe.vy += ((wy / far) * pace - foe.vy) * k;
  foe.x = Math.max(5, Math.min(f.width - 5, foe.x + foe.vx * dt));
  foe.y = Math.max(CEILING - 20, Math.min(groundAt(f.ground, foe.x) - 24, foe.y + foe.vy * dt));
  if (!telling) { if (foe.t > EVERY - 0.3 * f.spec.act + (foe.id % 5) * 0.25 && ship.landed === null && shipDistance(f, foe.x, foe.y) < RANGE) tell(f, foe); return; }
  if (foe.t < TELL) return;
  setMode(foe, 'idle');
  const a = Math.atan2(ship.y - foe.y, ship.x - foe.x), n = f.spec.act ? 3 : 1, v = FAST[f.spec.act];
  for (let i = 0; i < n; i++) { const b = a + (i - (n - 1) / 2) * 0.42; f.shots.push({ x: foe.x, y: foe.y, vx: Math.cos(b) * v, vy: Math.sin(b) * v, mine: false, life: 4 }); }
}

export const spitter: FoeDef = {
  kind: 'spitter', cost: 2, act: 0, hp: 14, r: 11, step,
  spawn(f, rand) { const at = airSite(f, rand, 90, 220); return at && { ...make('spitter', at.x, at.y), t: rand() }; },
};
