// The Undertow: something very long, swimming through the air. Its coils guard it. Break them and it gets faster, and the head can be hurt.
import { hurtShip } from '../damage';
import { groundAt } from '../ground';
import { CEILING } from '../physics';
import type { Flight, Foe } from '../types';
import { type FoeDef, make, setMode, tell, touches } from './common';

export const COILS = 9, GAP = 30;
const SWIM = 125, CHARGE = 360, WARN = 0.95;

const coilsOf = (f: Flight, foe: Foe) => f.foes.filter((e) => e.of === foe.id && e.mode !== 'dead');

/** `a` is where it is headed, `path` where its head has been, newest first; `c` is when it last spat. */
function step(f: Flight, foe: Foe, dt: number): void {
  const { ship } = f, left = coilsOf(f, foe).length, pace = (1 + (1 - left / COILS) * 0.5) * (f.spec.hour >= 6 ? 1.2 : 1);
  foe.n = left;
  const floor = groundAt(f.ground, foe.x) - 40;
  if (foe.mode === 'tell') {
    if (foe.t < WARN * 0.55) foe.a = Math.atan2(ship.y - foe.y, ship.x - foe.x);
    foe.vx *= 0.96; foe.vy *= 0.96;
    if (foe.t >= WARN) { setMode(foe, 'charge'); foe.vx = Math.cos(foe.a!) * CHARGE; foe.vy = Math.sin(foe.a!) * CHARGE; }
  } else if (foe.mode === 'charge') {
    if (foe.t > 1.15 || foe.y > floor || foe.y < CEILING - 20 || foe.x < 40 || foe.x > f.width - 40) setMode(foe, 'idle');
  } else {
    // A long lazy eight around the sky, leaning toward the ship.
    const mid = f.width / 2, u = f.time * 0.55 * pace;
    const tx = mid + Math.sin(u) * f.width * 0.38 + (ship.x - mid) * 0.25, ty = 330 + Math.sin(u * 2) * 130;
    const way = Math.atan2(ty - foe.y, tx - foe.x), k = 1 - Math.exp(-2.2 * dt);
    foe.vx += (Math.cos(way) * SWIM * pace - foe.vx) * k; foe.vy += (Math.sin(way) * SWIM * pace - foe.vy) * k;
    if (foe.t > 3.4 / pace && ship.landed === null) { foe.a = way; tell(f, foe); }
  }
  foe.x = Math.max(30, Math.min(f.width - 30, foe.x + foe.vx * dt));
  foe.y = Math.max(CEILING - 30, Math.min(floor + 10, foe.y + foe.vy * dt));
  const path = foe.path!, last = path[0];
  if (!last || Math.hypot(last.x - foe.x, last.y - foe.y) > 5) { path.unshift({ x: foe.x, y: foe.y }); if (path.length > (COILS + 2) * (GAP / 5)) path.pop(); }
  if (touches(f, foe.x, foe.y, 15)) hurtShip(f, foe.x, foe.y, 'The Undertow pulled you under');
}

/** A coil follows the head's path. Every so often one lets go a slow bubble. */
function trail(f: Flight, foe: Foe, dt: number): void {
  const head = f.foes.find((e) => e.id === foe.of);
  if (!head || head.mode === 'dead') { foe.hp = 0; return; }
  const at = head.path![Math.min(head.path!.length - 1, Math.round(((foe.n! + 1) * GAP) / 5))];
  if (at) { foe.vx = at.x - foe.x; foe.vy = at.y - foe.y; foe.x = at.x; foe.y = at.y; }
  foe.a = (foe.a ?? 3) - dt;
  if (foe.a <= 0) {
    foe.a = 7 + foe.n! * 0.4;
    const d = Math.hypot(f.ship.x - foe.x, f.ship.y - foe.y) || 1;
    if (d > 90 && d < 420) f.shots.push({ x: foe.x, y: foe.y, vx: ((f.ship.x - foe.x) / d) * 75, vy: ((f.ship.y - foe.y) / d) * 75, mine: false, life: 6 });
  }
  if (touches(f, foe.x, foe.y, 7)) hurtShip(f, foe.x, foe.y, 'The Undertow pulled you under');
}

export const undertow: FoeDef = { kind: 'undertow', cost: 99, act: 1, hp: 3300, r: 20, step, spawn: (f) => ({ ...make('undertow', f.width * 0.85, 260), path: [], a: Math.PI }) };
export const coil: FoeDef = { kind: 'coil', cost: 99, act: 1, hp: 430, r: 15, step: trail, spawn: () => null };
