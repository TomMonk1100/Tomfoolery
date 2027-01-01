// Moth: wants the flame. While it clings it drinks fuel, and it creeps down toward the nozzle.
import { CELL } from '../build';
import { centerOfMass } from '../damage';
import { groundAt } from '../ground';
import { PART } from '../parts';
import { CEILING, DT } from '../physics';
import type { Flight, Foe, Point } from '../types';
import { airSite, type FoeDef, make, onStartPad, setMode, shipDistance, tell } from './common';

const SEEK = 45, COAST = 30, HOVER = 20, NOTICE = 320, NEAR = 34, HOLD = 44, DRAIN = 8, CREEP = 14, TELL = 0.6, SHAKEN = 2;

/** The lowest engine, in the ship's own frame. */
function nozzle(f: Flight): Point {
  const com = centerOfMass(f);
  let x = 0, row = Infinity;
  for (const p of f.build.parts) {
    const d = PART[p.part];
    if (d.class === 'engine' && p.row < row) { row = p.row; x = (p.col + d.w / 2 - com.x) * CELL; }
  }
  return { x, y: row === Infinity ? f.stats.feet : (com.y - row) * CELL };
}

function shake(foe: Foe, away: number) {
  setMode(foe, 'idle');
  foe.a = SHAKEN;
  foe.x += away * 30; foe.y -= 12;
  foe.vx = foe.vy = 0;
}

/** Clinging: `home` is where the nozzle is, `path[0]` where the moth is, both in the ship's frame. */
function cling(f: Flight, foe: Foe, dt: number) {
  const { ship } = f, at = foe.path![0], to = foe.home!;
  // A Flicker throws it off, and a rewind leaves it behind.
  if (ship.flicker > 0 || shipDistance(f, foe.x, foe.y) > 70) { shake(foe, Math.sign(at.x) || 1); foe.home = { x: foe.x, y: foe.y }; return; }
  const dx = to.x - at.x, dy = to.y + 8 - at.y, d = Math.hypot(dx, dy), go = Math.min(d, CREEP * dt);
  if (d > 0) { at.x += (dx / d) * go; at.y += (dy / d) * go; }
  const c = Math.cos(ship.angle), s = Math.sin(ship.angle);
  foe.x = ship.x + at.x * c - at.y * s;
  foe.y = ship.y + at.x * s + at.y * c;
  foe.vx = ship.x - foe.x; foe.vy = ship.y - foe.y; // the pull, for the view
  ship.fuel = Math.max(0, ship.fuel - DRAIN * DT);
}

function step(f: Flight, foe: Foe, dt: number): void {
  const { ship, stats } = f;
  if (foe.mode === 'cling') { cling(f, foe, dt); return; }
  foe.a = Math.max(0, (foe.a ?? 0) - dt);
  const d = shipDistance(f, foe.x, foe.y);
  const keen = d < NOTICE && !onStartPad(f) && foe.a === 0;
  let tx: number, ty: number, speed: number;
  if (keen) {
    const down = ship.thrusting ? stats.feet + 30 : 0;
    tx = ship.x - Math.sin(ship.angle) * down; ty = ship.y + Math.cos(ship.angle) * down;
    speed = foe.mode === 'tell' ? HOVER : ship.thrusting ? SEEK : COAST;
  } else {
    const home = foe.home!;
    tx = home.x + Math.sin(f.time * 0.7 + foe.id) * 40; ty = home.y + Math.sin(f.time * 1.1 + foe.id * 2) * 20;
    speed = HOVER;
  }
  const dx = tx - foe.x, dy = ty - foe.y, far = Math.hypot(dx, dy) || 1, pace = Math.min(speed, far * 4);
  // Never quite straight at it.
  const sway = Math.sin(f.time * 3.1 + foe.id * 1.7) * 18 * Math.min(1, far / 60);
  foe.vx = (dx / far) * pace - (dy / far) * sway;
  foe.vy = (dy / far) * pace + (dx / far) * sway;
  foe.x = Math.max(10, Math.min(f.width - 10, foe.x + foe.vx * dt));
  foe.y = Math.max(CEILING, Math.min(groundAt(f.ground, foe.x) - 8, foe.y + foe.vy * dt));
  if (foe.mode === 'idle') {
    if (keen && d < NEAR && ship.flicker <= 0) tell(f, foe);
  } else if (foe.t >= TELL) {
    if (d > HOLD || ship.flicker > 0 || onStartPad(f)) { setMode(foe, 'idle'); return; }
    const c = Math.cos(ship.angle), s = Math.sin(ship.angle), x = foe.x - ship.x, y = foe.y - ship.y;
    foe.path = [{ x: x * c + y * s, y: y * c - x * s }];
    foe.home = nozzle(f);
    setMode(foe, 'cling');
  }
}

export const moth: FoeDef = {
  kind: 'moth', cost: 1, act: 0, hp: 12, r: 10, step,
  spawn(f, rand) {
    const at = airSite(f, rand, 50, 190);
    return at && { ...make('moth', at.x, at.y), home: at };
  },
};
