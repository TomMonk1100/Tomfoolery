// Needle: hangs back, shows the line it will fly, then flies it. Step off the line, or dash straight through.
import { hurtShip } from '../damage';
import { groundAt } from '../ground';
import { CEILING } from '../physics';
import type { Flight, Foe } from '../types';
import { airSite, type FoeDef, make, setMode, shipDistance, tell, touches } from './common';

const RANGE = 190, PACE = 85, TELL = 0.75, FAST = 430, DASH = 0.85, REST = 1.1, LOCK = 0.6, LEAD = 0.55;

function move(f: Flight, foe: Foe, wx: number, wy: number, dt: number, steer: number): void {
  const k = 1 - Math.exp(-steer * dt);
  foe.vx += (wx - foe.vx) * k; foe.vy += (wy - foe.vy) * k;
  foe.x = Math.max(5, Math.min(f.width - 5, foe.x + foe.vx * dt));
  foe.y = Math.max(CEILING - 20, Math.min(groundAt(f.ground, foe.x) - 10, foe.y + foe.vy * dt));
}

/** `a` is the angle it will fly at, as the view draws it. */
function step(f: Flight, foe: Foe, dt: number): void {
  const { ship } = f, d = shipDistance(f, foe.x, foe.y) || 1;
  const toward = Math.atan2(ship.y + ship.vy * LEAD - foe.y, ship.x + ship.vx * LEAD - foe.x);
  switch (foe.mode) {
    case 'tell':
      // It follows you at first, then it is set: the last moment belongs to the player.
      if (foe.t < TELL * LOCK) foe.a = toward;
      move(f, foe, 0, 0, dt, 6);
      if (foe.t >= TELL) { setMode(foe, 'dash'); foe.vx = Math.cos(foe.a!) * FAST; foe.vy = Math.sin(foe.a!) * FAST; }
      return;
    case 'dash': {
      foe.x += foe.vx * dt; foe.y += foe.vy * dt;
      if (touches(f, foe.x, foe.y, 3)) hurtShip(f, foe.x, foe.y, 'A needle found you');
      if (foe.t < DASH && foe.y < groundAt(f.ground, foe.x) - 8 && foe.y > CEILING - 40 && foe.x > 5 && foe.x < f.width - 5) return;
      foe.y = Math.min(foe.y, groundAt(f.ground, foe.x) - 10);
      foe.vx *= 0.15; foe.vy *= 0.15;
      setMode(foe, 'rest');
      return;
    }
    case 'rest':
      move(f, foe, 0, -20, dt, 3);
      if (foe.t >= REST) setMode(foe, 'idle');
      return;
    default: {
      foe.a = toward;
      // Takes a place to one side and a little above.
      const side = foe.x < ship.x ? -1 : 1, wx = ship.x + side * 140 - foe.x, wy = ship.y - 45 - (foe.id % 3) * 22 - foe.y, far = Math.hypot(wx, wy) || 1;
      const pace = Math.min(PACE * (d > 260 ? 1.8 : 1), far * 2);
      move(f, foe, (wx / far) * pace, (wy / far) * pace, dt, 3);
      if (foe.t > 0.8 - 0.25 * f.spec.act + (foe.id % 4) * 0.3 && d < RANGE && ship.landed === null && ship.safe <= 0) tell(f, foe);
    }
  }
}

export const needle: FoeDef = {
  kind: 'needle', cost: 1.5, act: 0, hp: 16, r: 9, step,
  spawn(f, rand) { const at = airSite(f, rand, 70, 200); return at && make('needle', at.x, at.y); },
};
