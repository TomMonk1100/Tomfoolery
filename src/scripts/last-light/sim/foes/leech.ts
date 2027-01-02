// Leech: sleeps on a pad and jumps at a ship that comes close. Let your guns clean the pad first.
import { hurtShip } from '../damage';
import { groundAt } from '../ground';
import type { Flight, Foe } from '../types';
import { type FoeDef, make, setMode, shipDistance, tell, touches } from './common';

// It never jumps at a ship that has settled on the pad: getting down clean is the win.
const TRIP = 50, TELL = 0.6, LEAP = 0.45, FALL = 220, CRAWL = 60, SIT = 6, REST = 3;

/** `pad` is its bed, `a` its rest after a jump, `b` how far along the pad it lies. */
function step(f: Flight, foe: Foe, dt: number): void {
  const { ship, stats } = f, pad = f.pads[foe.pad!], bed = pad.x + foe.b!;
  foe.a = Math.max(0, (foe.a ?? 0) - dt);
  if (foe.mode === 'idle' || foe.mode === 'tell') {
    foe.x = bed; foe.y = pad.y - SIT;
    if (foe.mode === 'idle') {
      if (foe.a === 0 && ship.landed === null && Math.hypot(ship.x - foe.x, ship.y + stats.feet - foe.y) <= TRIP) tell(f, foe);
    } else if (foe.t >= TELL) {
      // Aimed where the ship is now, if it is still anywhere near.
      if (shipDistance(f, foe.x, foe.y) > 130) { setMode(foe, 'idle'); return; }
      foe.vx = Math.max(-150, Math.min(150, (ship.x - foe.x) / LEAP));
      foe.vy = Math.max(-220, Math.min(-60, (ship.y - foe.y) / LEAP - (FALL * LEAP) / 2));
      setMode(foe, 'jump');
    }
    return;
  }
  if (foe.mode === 'jump') {
    foe.vy += FALL * dt;
    foe.x += foe.vx * dt; foe.y += foe.vy * dt;
    if (touches(f, foe.x, foe.y, 9) && hurtShip(f, foe.x, foe.y, 'A leech got you')) {
      foe.vx = -foe.vx * 0.4; foe.vy = 0;
      setMode(foe, 'back');
    }
    const ground = groundAt(f.ground, foe.x) - SIT;
    if (foe.vy > 0 && foe.y >= ground) { foe.y = ground; setMode(foe, 'back'); }
    return;
  }
  // Back to bed, over whatever is in the way.
  const dx = bed - foe.x, dy = pad.y - SIT - foe.y, d = Math.hypot(dx, dy);
  if (d <= CRAWL * dt) { foe.vx = foe.vy = 0; foe.a = REST; setMode(foe, 'idle'); return; }
  foe.vx = (dx / d) * CRAWL; foe.vy = (dy / d) * CRAWL;
  foe.x += foe.vx * dt;
  foe.y = Math.min(groundAt(f.ground, foe.x) - SIT, foe.y + foe.vy * dt);
}

export const leech: FoeDef = {
  kind: 'leech', cost: 2, act: 1, hp: 20, r: 11, step,
  spawn(f, rand) {
    const free: number[] = [];
    for (let i = 1; i < f.pads.length; i++) if (!f.foes.some((e) => e.pad === i)) free.push(i);
    if (!free.length) return null;
    const i = free[Math.floor(rand() * free.length)], pad = f.pads[i], off = (rand() - 0.5) * pad.half;
    return { ...make('leech', pad.x + off, pad.y - SIT), pad: i, b: off };
  },
};
