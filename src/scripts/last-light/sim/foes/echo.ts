// Echo: your own last failed flight, in ink, flown again along the path you flew.
import { hurtShip } from '../damage';
import { groundAt } from '../ground';
import { CEILING } from '../physics';
import type { Flight, Foe, Point } from '../types';
import { type FoeDef, make, mayAppear, setMode, shipDistance, SPAWN_CLEAR, tell, touches } from './common';

const RATE = 30, TELL = 0.6, WAKE = 100, CALM = 150, R = 11;

/** A wandering loop for a player who has no failed flight yet. */
function wander(f: Flight, rand: () => number): Point[] {
  const cx = f.width * (0.4 + rand() * 0.35), turn = rand() * 6;
  return Array.from({ length: 241 }, (_, i) => {
    const a = (i / 240) * Math.PI * 2, x = cx + Math.sin(a + turn) * 190;
    return { x, y: groundAt(f.ground, x) - 170 - Math.sin(a * 3 + turn) * 70 };
  });
}

/** Where the path is at `i`, kept inside this world. */
function place(f: Flight, foe: Foe, i: number) {
  const path = foe.path!, n = Math.floor(i), p = path[n], q = path[Math.min(path.length - 1, n + 1)], u = i - n;
  foe.x = Math.max(20, Math.min(f.width - 20, p.x + (q.x - p.x) * u));
  foe.y = Math.max(CEILING, Math.min(groundAt(f.ground, foe.x) - 12, p.y + (q.y - p.y) * u));
}

/** `a` is where on the path it is, `b` which way it is going: to the end and back again. */
function step(f: Flight, foe: Foe, dt: number): void {
  const end = foe.path!.length - 1, x = foe.x, y = foe.y;
  let i = foe.a! + foe.b! * RATE * dt;
  if (i >= end) { i = end; foe.b = -1; } else if (i <= 0) { i = 0; foe.b = 1; }
  foe.a = i;
  place(f, foe, i);
  foe.vx = (foe.x - x) / dt; foe.vy = (foe.y - y) / dt;

  // Harmless near the start pad, where every flight of yours began.
  const start = f.pads[0], quiet = Math.hypot(foe.x - start.x, foe.y - start.y) < SPAWN_CLEAR, d = shipDistance(f, foe.x, foe.y);
  if (foe.mode === 'idle') {
    if (!quiet && d < WAKE) tell(f, foe);
  } else if (quiet || d > CALM) setMode(foe, 'idle');
  else if (foe.mode === 'tell') {
    if (foe.t >= TELL) setMode(foe, 'hot');
  } else if (touches(f, foe.x, foe.y, R)) hurtShip(f, foe.x, foe.y, 'Your echo got you');
}

export const echo: FoeDef = {
  kind: 'echo', cost: 4, act: 2, hp: 60, r: 12, step,
  spawn(f, rand) {
    const path = f.gear.echo && f.gear.echo.length > RATE ? f.gear.echo : wander(f, rand);
    const foe: Foe = { ...make('echo', 0, 0), path, b: 1 };
    const from = Math.floor(rand() * path.length);
    for (let k = 0; k < path.length; k += 10) {
      foe.a = (from + k) % path.length;
      place(f, foe, foe.a);
      if (mayAppear(f, foe.x, foe.y)) return foe;
    }
    return null;
  },
};
