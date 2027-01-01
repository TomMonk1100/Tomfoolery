// Clockhand: a long blade round a hub, once every 5 s. Time it. Landing on the hub stops it and pays.
import { hurtShip } from '../damage';
import { groundAt } from '../ground';
import type { Flight, Foe } from '../types';
import { airSite, die, type FoeDef, hullRadius, make, mayAppear, setMode, tell } from './common';

export const BLADE = 70, HUB = 10;
const REST = 0.4, TELL = 0.8, SWEEP = 3.8, PRIZE = 20;

/** `a` is the blade's angle, clockwise from upright. It waits pointing down, so the hub is clear above. */
function step(f: Flight, foe: Foe): void {
  const { ship, stats } = f;
  if (foe.mode === 'idle') {
    if (foe.t >= REST) tell(f, foe);
  } else if (foe.mode === 'tell') {
    if (foe.t >= TELL) setMode(foe, 'sweep');
  } else if (foe.t >= SWEEP) {
    setMode(foe, 'idle');
    foe.a = Math.PI;
  } else foe.a = Math.PI + (foe.t / SWEEP) * Math.PI * 2;

  const under = ship.y + stats.feet - (foe.y - HUB);
  if (ship.landed === null && ship.vy >= 0 && Math.abs(ship.x - foe.x) <= 14 && Math.abs(under) <= 4
    && Math.hypot(ship.vx, ship.vy) < stats.speedTol && Math.abs(ship.angle) < stats.angleTol) {
    const amount = Math.round(PRIZE * stats.scrapX);
    f.scrap += amount;
    f.events.push({ type: 'scrap', amount, x: foe.x, y: foe.y });
    die(f, foe);
    return;
  }
  if (foe.mode !== 'sweep') return;
  // The nearest point of the blade to the ship.
  const ux = Math.sin(foe.a!), uy = -Math.cos(foe.a!);
  const along = Math.max(0, Math.min(BLADE, (ship.x - foe.x) * ux + (ship.y - foe.y) * uy));
  const x = foe.x + ux * along, y = foe.y + uy * along;
  if (Math.hypot(ship.x - x, ship.y - y) < hullRadius(f) + 3) hurtShip(f, x, y, 'The clockhand got you');
}

export const clockhand: FoeDef = {
  kind: 'clockhand', cost: 4, act: 2, hp: 70, r: 12, step,
  spawn(f, rand) {
    for (let i = 0; i < 20; i++) {
      const at = airSite(f, rand, BLADE + 25, BLADE + 80);
      if (!at) return null;
      // The whole circle stays off the quiet places, and clear of the ground below the hub.
      if (at.y + BLADE < groundAt(f.ground, at.x) - 4 && mayAppear(f, at.x - BLADE, at.y) && mayAppear(f, at.x + BLADE, at.y)) {
        return { ...make('clockhand', at.x, at.y), a: Math.PI, t: 0 };
      }
    }
    return null;
  },
};
