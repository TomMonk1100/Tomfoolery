// Ray: glides to and fro, laying ink that stops shots and drinks fuel. Go over it, or burn the trail.
import { inFlame } from '../flame';
import { groundAt } from '../ground';
import { DT } from '../physics';
import type { Flight, Foe } from '../types';
import { airSite, type FoeDef, hullRadius, make, setMode, shipDistance, SPAWN_CLEAR, tell } from './common';

const SPEED = 60, SPAN = 220, GLIDE = 1.8, TELL = 0.7, INK = 3, DROP = 0.15, LIFE = 3, DRAIN = 12, DROPS = 24, HEAR = 500;
export const INK_R = 7;

/** `a` times the drops, `b` is the next one to reuse. */
function step(f: Flight, foe: Foe, dt: number): void {
  const home = foe.home!, quiet = f.pads[0].x + SPAWN_CLEAR;
  foe.x += foe.vx * dt;
  if (foe.x > Math.min(f.width - 30, home.x + SPAN)) foe.vx = -SPEED;
  else if (foe.x < Math.max(quiet, home.x - SPAN)) foe.vx = SPEED;
  const want = Math.min(home.y + Math.sin(f.time * 1.3 + foe.id) * 14, groundAt(f.ground, foe.x) - 30);
  foe.y += Math.max(-70 * dt, Math.min(70 * dt, want - foe.y));

  if (foe.mode === 'idle') {
    if (foe.t >= GLIDE && shipDistance(f, foe.x, foe.y) < HEAR) tell(f, foe);
  } else if (foe.mode === 'tell') {
    if (foe.t >= TELL) { setMode(foe, 'ink'); foe.a = 0; }
  } else {
    foe.a = foe.a! - dt;
    if (foe.a <= 0) {
      foe.a += DROP;
      const drop = foe.ink![foe.b!];
      drop.x = foe.x - Math.sign(foe.vx) * 18; drop.y = foe.y; drop.life = LIFE;
      foe.b = (foe.b! + 1) % DROPS;
    }
    if (foe.t >= INK) setMode(foe, 'idle');
  }

  let wet = false;
  for (const drop of foe.ink!) {
    if (drop.life <= 0) continue;
    drop.life -= dt;
    if (inFlame(f, drop.x, drop.y, INK_R)) drop.life = 0;
    else if (shipDistance(f, drop.x, drop.y) < INK_R + hullRadius(f)) wet = true;
  }
  if (wet && f.ship.flicker <= 0) f.ship.fuel = Math.max(0, f.ship.fuel - DRAIN * DT);
}

export const ray: FoeDef = {
  kind: 'ray', cost: 3, act: 1, hp: 35, r: 16, step,
  spawn(f, rand) {
    const at = airSite(f, rand, 80, 200);
    if (!at) return null;
    const ink = Array.from({ length: DROPS }, () => ({ x: 0, y: 0, life: 0 }));
    return { ...make('ray', at.x, at.y), vx: rand() < 0.5 ? -SPEED : SPEED, home: at, ink, a: 0, b: 0, t: rand() };
  },
};
