// Terrain-aware flight controller. Valkyrie Autopilot flies with it in the
// game, and the route tests fly every level with it to prove that an
// un-upgraded ship can finish on the fuel it is given.
import { CEILING } from './levels';

export interface SteerInput {
  ship: { x: number; y: number; vx: number; vy: number };
  target: { x: number; y: number };
  groundAt: (x: number) => number;
  gravity: number;
  wind: number; // current sideways push, to lean against
}

const CLEARANCE = 80;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** The attitude to hold and whether to burn, right now. */
export function steer({ ship, target, groundAt, gravity, wind }: SteerInput): { angle: number; thrust: boolean } {
  const dx = target.x - ship.x;
  const far = Math.abs(dx) > 60;
  let wantX: number, wantY: number;
  if (far) {
    const dir = Math.sign(dx);
    const reach = Math.min(Math.abs(dx), 300);
    let summit = Infinity;
    for (let d = -20; d <= reach; d += 15) summit = Math.min(summit, groundAt(ship.x + dir * d));
    const cruise = Math.max(CEILING + 12, summit - CLEARANCE);
    wantX = dir * Math.min(110, Math.sqrt(Math.abs(dx) * 36)); // what it can still brake from
    // Gain height before closing on a wall.
    wantX *= clamp(1 - (ship.y - cruise - 30) / 80, 0.04, 1);
    wantY = clamp((cruise - ship.y) * 0.8, -85, 55);
  } else {
    wantX = dx * 0.6;
    wantY = clamp((target.y - ship.y) * 0.5, 20, 70);
  }
  const low = target.y - ship.y < 45 && !far;
  const ax = clamp((wantX - ship.vx) * 1.4 - wind, -70, 70);
  const ay = Math.max(gravity * 0.8, gravity + (ship.vy - wantY) * 3);
  const limit = low ? 0.2 : 0.55;
  const braking = !low && (wantX - ship.vx) * Math.sign(ship.vx) < -14 && ship.vy > -25;
  return { angle: clamp(Math.atan2(ax, ay), -limit, limit), thrust: ship.vy > wantY || braking };
}
