// The Last Hour: a clock the size of a house. Two hands sweep the sky, twelve numbers guard the face, and every so often it strikes.
import { hurtShip } from '../damage';
import { stream } from '../rng';
import type { Flight, Foe } from '../types';
import { type FoeDef, hullRadius, make, setMode, tell } from './common';
import { summon } from './boss';

export const FACE = 84, HANDS = [300, 205] as const;
const TURN = [0.34, -0.21], WARN = 1.1, EVERY = 5.2;

/** `a` and `b` are the hands' angles, clockwise from upright; `c` which way they turn; `n` how many times it has struck. */
function step(f: Flight, foe: Foe, dt: number): void {
  const { ship } = f, gone = 1 - foe.hp / foe.max!, pace = (1 + gone * 0.7) * (f.spec.hour >= 6 ? 1.2 : 1);
  if (foe.mode === 'wake') { if (foe.t > 2) setMode(foe, 'idle'); return; } // it lets you look first
  foe.a = foe.a! + TURN[0] * foe.c! * pace * dt;
  foe.b = foe.b! + TURN[1] * foe.c! * pace * dt;
  for (const [i, angle] of [foe.a, foe.b].entries()) {
    const ux = Math.sin(angle), uy = -Math.cos(angle), along = Math.max(FACE * 0.6, Math.min(HANDS[i], (ship.x - foe.x) * ux + (ship.y - foe.y) * uy));
    const x = foe.x + ux * along, y = foe.y + uy * along;
    if (Math.hypot(ship.x - x, ship.y - y) < hullRadius(f) * 0.7 + 3) hurtShip(f, x, y, 'Out of time');
  }
  if (foe.mode === 'idle') { if (foe.t > EVERY / pace) tell(f, foe); return; }
  if (foe.t < WARN) return;
  // It strikes: a ring of sparks with a gap in it, and below half, the hands turn round.
  setMode(foe, 'idle');
  foe.n = (foe.n ?? 0) + 1;
  const rand = stream(f.spec.seed, `strike:${foe.n}`), gap = Math.floor(rand() * 14);
  for (let i = 0; i < 14; i++) {
    if ((i - gap + 14) % 14 < 4) continue;
    const a = (i / 14) * Math.PI * 2;
    f.shots.push({ x: foe.x + Math.cos(a) * FACE, y: foe.y + Math.sin(a) * FACE, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, mine: false, life: 6 });
  }
  if (gone > 0.5) foe.c = -foe.c!;
  if (foe.n % 2 === 0) summon(f, 'gnat', foe.x, foe.y - FACE, 5 + Math.round(gone * 4));
  f.events.push({ type: 'boss', what: 'strike' });
}

/** A number on the face. Only there to be shot off. */
function sit(f: Flight, foe: Foe): void {
  const face = f.foes.find((e) => e.id === foe.of);
  if (!face || face.mode === 'dead') { foe.hp = 0; return; }
  const a = ((foe.n! + 1) / 12) * Math.PI * 2;
  foe.x = face.x + Math.sin(a) * FACE; foe.y = face.y - Math.cos(a) * FACE;
}

export const lasthour: FoeDef = { kind: 'lasthour', cost: 99, act: 2, hp: 9000, r: 40, step, spawn: (f) => ({ ...make('lasthour', f.width / 2, 345, 'wake'), a: 0, b: 0, c: 1 }) };
export const numeral: FoeDef = { kind: 'numeral', cost: 99, act: 2, hp: 540, r: 13, step: sit, spawn: () => null };
