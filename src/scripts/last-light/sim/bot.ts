// A pilot with no eyes for danger: the old game's autopilot, flying camps then the Gate.
import { accel } from './build';
import { nozzles } from './flame';
import { groundAt } from './ground';
import { CEILING } from './physics';
import type { Flight, Input, Pad } from './types';

// Fly low and brake late: every second in the air costs fuel.
const CLEARANCE = 35;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// How far above a thing the nozzle hovers, and above a foe.
const HOVER = 32;
const spot: Pad = { x: 0, y: 0, half: 0, kind: 'camp', scrap: 0, fuel: 0, done: false };

/**
 * The next pad, or a point to hover at (`spot`): a lantern or a marked foe. Camps and
 * lanterns are taken left to right. Crates are left alone.
 */
function targetOf(f: Flight): Pad {
  const full = f.ship.aboard.length >= f.stats.seats;
  const camp = f.pads.find((p) => p.kind === 'camp' && !p.done && !full);
  let x = Infinity, y = 0;
  for (const t of f.things) if (t.kind === 'lantern' && !t.done && t.x < x) { x = t.x; y = t.y; }
  if (f.spec.kind === 'hunt' || f.spec.kind === 'boss') for (const e of f.foes) if (e.marked && e.hp > 0 && e.x < x) { x = e.x; y = e.y; }
  if (x === Infinity || camp && camp.x < x) return camp ?? f.pads[f.pads.length - 1];
  spot.x = x;
  spot.y = y - HOVER - nozzles(f)[1] + f.stats.feet; // `steer` aims the feet at the pad's height
  return spot;
}

/** The attitude to hold and whether to burn, right now. */
function steer(f: Flight, pad: Pad): { angle: number; thrust: boolean; wantX: number; wantY: number } {
  const { ship, stats } = f, padV = pad.vx ?? 0;
  const hover = pad === spot;
  const dx = pad.x - ship.x, top = pad.y - stats.feet, far = Math.abs(dx) > (hover ? 25 : Math.min(60, pad.half * 0.8));
  const power = accel(stats, f.gravity), spare = power - f.gravity;
  let wantX: number, wantY: number;
  if (far) {
    const dir = Math.sign(dx), reach = Math.min(Math.abs(dx), 300);
    let summit = Infinity;
    for (let d = -20; d <= reach; d += 15) summit = Math.min(summit, groundAt(f.ground, ship.x + dir * d));
    const cruise = Math.max(CEILING + 12, summit - CLEARANCE - stats.feet);
    wantX = dir * Math.min(120, Math.sqrt(Math.abs(dx) * 25)); // what it can still brake from
    wantX *= clamp(1 - (ship.y - cruise - 30) / 80, 0.04, 1); // gain height before closing on a wall
    wantY = clamp((cruise - ship.y) * 0.8, -85, 90);
  } else if (hover) {
    wantX = dx * 0.9;
    wantY = clamp((top - ship.y) * 1.5, -60, 35);
  } else {
    wantX = dx * 0.6 + padV;
    wantY = clamp((top - ship.y) * 1.2, Math.min(35, stats.speedTol * 0.6), Math.max(Math.min(70, stats.speedTol * 0.8), Math.sqrt(Math.min(160, spare * 1.4) * Math.max(0, top - ship.y - 30))));
  }
  const low = top - ship.y < 45 && !far && !hover;
  const wind = (f.wind + f.gust * Math.sin(f.time * 0.6)) * stats.windX;
  const ax = clamp((wantX - ship.vx) * 1.4 - wind, -120, 120);
  const ay = Math.max(f.gravity * 0.8, f.gravity + (ship.vy - wantY) * 3);
  const limit = hover && !far ? 0.2 : low ? Math.min(0.2, stats.angleTol * 0.7) : Math.min(0.75, Math.acos(Math.min(1, (f.gravity * 1.12) / power))); // a lean it can still climb at
  const braking = !low && (wantX - ship.vx) * Math.sign(ship.vx) < -14 && ship.vy > -25;
  // Under a strong engine a short burst is a big kick, so wait for the error to show.
  const slack = Math.max(0, spare - f.gravity) * 0.02;
  return { angle: clamp(Math.atan2(ax, ay), -limit, limit), thrust: ship.vy > wantY + slack || braking, wantX, wantY };
}

const input: Input = { left: false, right: false, thrust: false, ability: false };

/** The same object every call; read it at once. */
export function botInput(f: Flight): Input {
  const pad = targetOf(f), { ship } = f;
  input.left = input.right = false;
  if (ship.landed !== null) {
    const here = f.pads[ship.landed];
    const waiting = here.kind === 'camp' && (here.fuel > 0 && ship.fuel < f.stats.maxFuel || !here.done && ship.aboard.length < f.stats.seats);
    input.thrust = !waiting && here !== pad;
    return input;
  }
  if (f.style !== 'classic') {
    const { wantX, wantY } = steer(f, pad);
    input.left = ship.vx > wantX + 9;
    input.right = ship.vx < wantX - 9;
    // Right over a pad the ship comes down softly by itself.
    const down = pad !== spot && Math.abs(pad.x - ship.x) < pad.half * 0.8 && ship.vy < 0.9 * f.stats.speedTol;
    input.thrust = !down && ship.vy > wantY + 4;
    return input;
  }
  const want = steer(f, pad), err = want.angle - ship.angle;
  input.left = err < -0.03;
  input.right = err > 0.03;
  input.thrust = want.thrust;
  return input;
}
