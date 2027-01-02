// The Lamplighter, who used to light the lamps and now puts them out. He walks. He cannot stand a lit lamp:
// light all three and he is blind for a while, and everything hits him five times as hard.
import { hurtShip } from '../damage';
import { groundAt } from '../ground';
import type { Flight, Foe } from '../types';
import { type FoeDef, hullRadius, make, setMode, shipDistance, tell } from './common';
import { summon } from './boss';

export const TALL = 190, REACH = 185, WEDGE = 0.75;
const WALK = 26, REST = 1.5, WARN = 1.05, SWING = 0.3, BLIND = 7;

/** `n` counts attacks, `a` is the way the pole will swing, `b` marks which attack is coming. */
function step(f: Flight, foe: Foe, dt: number): void {
  const { ship } = f, pace = 1 + 0.25 * Number(f.spec.hour >= 6);
  const gone = 1 - foe.hp / foe.max!;
  foe.y = groundAt(f.ground, foe.x) - TALL;
  const lamps = f.things.filter((t) => t.kind === 'lantern');
  if (foe.mode !== 'blind' && lamps.length && lamps.every((t) => t.done)) {
    setMode(foe, 'blind');
    f.events.push({ type: 'boss', what: 'stagger' }, { type: 'say', text: 'He can’t see. Now.' });
  }
  switch (foe.mode) {
    case 'blind':
      foe.vx = 0;
      if (foe.t < BLIND) return;
      for (const t of lamps) { t.done = false; t.heat = 0; }
      f.events.push({ type: 'say', text: 'He puts the lamps out.' });
      setMode(foe, 'idle');
      return;
    case 'tell':
      foe.vx = 0;
      if (foe.b === 0 && foe.t < WARN * 0.5) foe.a = Math.atan2(ship.y - foe.y, ship.x - foe.x);
      if (foe.t < WARN / pace) return;
      if (foe.b === 0) { setMode(foe, 'swing'); return; }
      if (foe.b === 1) { // a handful of dead lamps, fanned out, with room between them
        const way = Math.atan2(ship.y - foe.y, ship.x - foe.x), n = 3 + 2 * Number(gone > 0.5);
        for (let i = 0; i < n; i++) { const a = way + (i - (n - 1) / 2) * 0.42; f.shots.push({ x: foe.x, y: foe.y, vx: Math.cos(a) * 105, vy: Math.sin(a) * 105, mine: false, life: 6 }); }
      } else summon(f, 'gnat', foe.x, foe.y - 20, 4 + Math.round(gone * 4));
      setMode(foe, 'idle');
      return;
    case 'swing': {
      const off = Math.atan2(ship.y - foe.y, ship.x - foe.x) - foe.a!, bent = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
      if (shipDistance(f, foe.x, foe.y) < REACH + hullRadius(f) * 0.5 && bent < WEDGE) hurtShip(f, ship.x, ship.y, 'The Lamplighter put you out');
      if (foe.t >= SWING) setMode(foe, 'idle');
      return;
    }
    default: {
      foe.vx = Math.sign(ship.x - foe.x) * WALK * pace * (1 + gone * 0.6);
      if (Math.abs(ship.x - foe.x) > 30) foe.x = Math.max(90, Math.min(f.width - 90, foe.x + foe.vx * dt));
      if (foe.t < (REST - gone * 0.5) / pace || ship.landed === 0 && !f.kills && f.time < 4) return;
      foe.n = (foe.n ?? 0) + 1;
      foe.b = shipDistance(f, foe.x, foe.y) < REACH + 20 && foe.n % 3 !== 0 ? 0 : 1 + (foe.n % 2);
      tell(f, foe);
    }
  }
}

export const lamplighter: FoeDef = { kind: 'lamplighter', cost: 99, act: 0, hp: 2600, r: 26, step, spawn: (f) => make('lamplighter', f.width * 0.62, 0) };
