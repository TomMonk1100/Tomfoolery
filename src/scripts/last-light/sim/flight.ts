// One flight: createFlight, then step at 120 Hz. The order in step() is section 4 of the plan.
import { accel, computeStats } from './build';
import { onBoard, onGround, onLand, perched, skates } from './behaviors';
import { crash, hitShip, loseLight } from './damage';
import { landed } from './fight';
import { makeGround } from './ground';
import { CEILING, DT, sweptGround } from './physics';
import { setups, systems } from './systems';
import type { Flight, FlightGear, FlightResult, FlightSpec, Input, Pad } from './types';

export { DT } from './physics';

const EMBER = 5, SLOW = 0.35, LIFT = 14, BOARD = 1.2, REFUEL = 40, TURN_RATE = 36;
/** How fast the ship stands itself up when no one turns it. */
const LEVEL = { cadet: 4.5, pilot: 3, ace: 1.2 };
/** Above this speed the air pushes back, so the ship never runs away from the player. */
const CRUISE = 150, DRAG = 2.2;
const DARK_K = { cadet: 1.9, pilot: 1.4, ace: 1.15 }, DARK_WAIT = 20;
/** Seconds of par for the work a stop asks on top of the flying. */
const WORK: Partial<Record<FlightSpec['kind'], number>> = { hunt: 25, salvage: 15, beacon: 15 };
const PAY = { S: 6, A: 3, B: 0 };
const NO_SEAT = 'No seat. Theo is not giving up his.';

export function createFlight(spec: FlightSpec, gear: FlightGear): Flight {
  const build = { parts: gear.build.parts.map((p) => ({ ...p })) };
  const stats = computeStats(build);
  const world = makeGround(spec, gear, stats);
  const start = world.pads[0], gate = world.pads[world.pads.length - 1];
  const camps = world.pads.length - 2, par = 13 * (camps + 1) + 5 * camps + (WORK[spec.kind] ?? 0);
  const f: Flight = {
    spec, time: 0, ...world, build, stats,
    ship: {
      x: start.x, y: start.y - stats.feet, vx: 0, vy: 0, angle: 0, omega: 0, fuel: stats.maxFuel, ember: EMBER,
      pips: gear.lights, armor: stats.armor, thrusting: false, landed: 0, flicker: 0, flickerX: 0, flickerY: 0,
      charge: 1, recharge: 0, safe: 0, aboard: [], boarding: 0,
    },
    foes: [], shots: [], things: [], darkX: 0, scrap: 0, slow: 0, gear, par,
    // Wait plus travel is par * k. A beacon gets no 20 s wait, so its Dark has further to spread that time over.
    darkStart: (spec.kind === 'beacon' ? 0 : DARK_WAIT) + (gear.darkDelay ?? 0),
    darkSpeed: (gate.x / (par * DARK_K[spec.difficulty] - (spec.kind === 'beacon' ? 0 : DARK_WAIT))) * (spec.deeper >= 1 ? 1.1 : 1),
    darkTime: 0, gateOpen: true, need: '', lastPad: 0, rewind: 0, track: [], why: '',
    state: 'landed', events: [], sparks: [], kills: 0, chain: 0, chainT: 0, bestChain: 0, heat: 0, boil: 0, quiet: 0, sent: 0, landedFuel: stats.maxFuel, burning: false, leftAt: 0,
  };
  for (const setup of setups) setup(f);
  return f;
}

export function resultOf(f: Flight): FlightResult {
  const won = f.state === 'won';
  return { won, build: f.build, lights: f.ship.pips, scrap: f.scrap, home: won ? [...f.ship.aboard] : [], time: f.time, track: f.track, why: f.why };
}

export function step(f: Flight, input: Input): void {
  if (f.state === 'lost' || f.state === 'won') return;
  if (f.rewind > 0) {
    f.rewind -= DT;
    if (f.rewind <= 1e-9) restore(f);
    return;
  }
  const { ship } = f;
  let dt = DT;
  if (f.slow > 0) { f.slow -= DT; dt = DT * SLOW; }
  f.time += dt;
  ship.safe = Math.max(0, ship.safe - dt);
  movePads(f, dt);

  if (ship.landed !== null) {
    onPad(f, f.pads[ship.landed], input, dt);
  } else {
    fly(f, input, dt);
  }
  // A crash or the last light ends the step.
  if (f.rewind > 0 || over(f)) return;
  for (const system of systems) system(f, input, dt);
  if (!over(f) && ship.landed !== null && f.gateOpen && isGate(f.pads[ship.landed])) {
    f.state = 'won';
    f.events.push({ type: 'won' });
  }
}

const over = (f: Flight) => f.state === 'lost' || f.state === 'won';
const isGate = (p: Pad) => p.kind === 'gate' || p.kind === 'boss';

function movePads(f: Flight, dt: number): void {
  for (let i = 0; i < f.pads.length; i++) {
    const p = f.pads[i];
    if (!p.vx || !p.range) continue;
    const was = p.x, base = p.baseX!;
    p.x += p.vx * dt;
    if (Math.abs(p.x - base) > p.range) { p.x = base + Math.sign(p.x - base) * p.range; p.vx = -p.vx; }
    if (f.ship.landed === i) f.ship.x += p.x - was;
  }
}

function onPad(f: Flight, pad: Pad, input: Input, dt: number): void {
  const { ship, stats } = f;
  ship.y = pad.y - stats.feet;
  if (pad.fuel > 0 && ship.fuel < stats.maxFuel) {
    const got = Math.min(REFUEL * DT, pad.fuel, stats.maxFuel - ship.fuel);
    pad.fuel -= got; ship.fuel += got;
  }
  if (pad.crew && !pad.done && ship.aboard.length < stats.seats) {
    ship.boarding += dt;
    if (ship.boarding >= BOARD) {
      ship.aboard.push(pad.crew);
      pad.done = true;
      ship.boarding = 0;
      f.events.push({ type: 'board', crew: pad.crew });
      onBoard(f, pad.crew);
    }
  }
  ship.thrusting = input.thrust;
  if (!input.thrust) return;
  ship.landed = null;
  ship.vy = -LIFT;
  ship.vx = pad.vx ?? 0;
  ship.boarding = 0;
  f.state = 'flying';
  f.leftAt = f.track.length;
}

function fly(f: Flight, input: Input, dt: number): void {
  const { ship, stats, spec } = f;
  if (perched(f, input)) return; // dug in on bare ground
  // Turning
  const turn = Number(input.right) - Number(input.left);
  ship.omega += (turn * stats.turn - ship.omega) * (1 - Math.exp(-TURN_RATE * dt));
  ship.angle += ship.omega * dt;
  if (!input.left && !input.right) ship.angle *= Math.exp(-LEVEL[spec.difficulty] * dt);
  if (input.thrust) ship.angle += stats.drift * dt;
  if (ship.angle > Math.PI) ship.angle -= Math.PI * 2;
  else if (ship.angle < -Math.PI) ship.angle += Math.PI * 2;
  // Gravity and wind
  ship.vy += f.gravity * dt;
  ship.vx += (f.wind + f.gust * Math.sin(f.time * 0.6)) * stats.windX * dt;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > CRUISE) {
    const k = (CRUISE + (speed - CRUISE) * Math.exp(-DRAG * dt)) / speed;
    ship.vx *= k; ship.vy *= k;
  }
  // Thrust
  ship.thrusting = input.thrust;
  const ember = input.thrust && ship.fuel <= 0 && f.boil <= 0;
  if (ember && !f.burning) f.events.push({ type: 'say', text: 'Burning the Ember' });
  f.burning = ember;
  if (input.thrust) {
    const a = ember ? f.gravity * 1.35 : accel(stats, f.gravity);
    ship.vx += Math.sin(ship.angle) * a * dt;
    ship.vy -= Math.cos(ship.angle) * a * dt;
    if (ember) {
      ship.ember -= DT;
      if (ship.ember <= 0) { ship.ember = EMBER; loseLight(f, 'The Ember burned low'); }
    } else if (f.boil <= 0) ship.fuel = Math.max(0, ship.fuel - stats.burn * DT); // overdrive is free
  } else ship.fuel = Math.min(stats.maxFuel, ship.fuel + stats.regen * DT);
  if (over(f)) return;

  // Move
  const x0 = ship.x, y0 = ship.y;
  let x = x0 + ship.vx * dt, y = y0 + ship.vy * dt;
  if (y < CEILING) { y = CEILING; ship.vy = 0; }
  if (x < stats.halfWidth) { x = stats.halfWidth; ship.vx = Math.abs(ship.vx) * 0.5; }
  else if (x > f.width - stats.halfWidth) { x = f.width - stats.halfWidth; ship.vx = -Math.abs(ship.vx) * 0.5; }
  const t = sweptGround(f.ground, x0, y0 + stats.feet, x, y + stats.feet);
  if (t < 0) {
    ship.x = x; ship.y = y;
    if (Math.floor(f.time * 30) > Math.floor((f.time - dt) * 30)) f.track.push({ x, y });
    return;
  }
  touch(f, x0 + (x - x0) * t, x0, y0);
}

/** The ship has met the ground at x: a landing, a hard landing or a crash. */
function touch(f: Flight, x: number, x0: number, y0: number): void {
  const { ship, stats } = f;
  let index = -1;
  for (let i = 0; i < f.pads.length; i++) if (Math.abs(x - f.pads[i].x) <= f.pads[i].half) index = i;
  const pad = index < 0 ? null : f.pads[index];
  const speed = Math.hypot(ship.vx - (pad?.vx ?? 0), ship.vy), tol = stats.speedTol;
  if (!pad && onGround(f, x, x0, y0, speed)) return;
  const slid = !!pad && speed >= tol && skates(f, speed); // Rocket Skate
  const why = !pad ? 'Missed the pad'
    : Math.abs(ship.angle) >= stats.angleTol ? 'Too steep'
    : speed >= 1.6 * tol && !slid ? `Too fast: ${Math.round(speed)}, limit ${Math.round(tol)}`
    : null;
  if (!pad || why) {
    ship.x = x0; ship.y = y0; // the last place that was clear of the ground
    crash(f, why!);
    return;
  }
  ship.x = x; ship.y = pad.y - stats.feet;
  const hard = speed >= tol && !slid;
  if (slid) ship.x = x = Math.max(pad.x - pad.half, Math.min(pad.x + pad.half, x + (ship.vx - (pad.vx ?? 0)) * 0.15));
  const centred = Math.abs(x - pad.x) <= pad.half * 0.2;
  const grade = speed < 0.35 * tol && centred ? 'S' : speed < 0.65 * tol ? 'A' : 'B';
  ship.vx = pad.vx ?? 0; ship.vy = 0; ship.angle = 0; ship.omega = 0;
  ship.landed = index; ship.boarding = 0; ship.charge = 1; ship.recharge = 0;
  f.state = 'landed'; f.lastPad = index; f.landedFuel = ship.fuel; f.burning = false;
  f.events.push({ type: 'land', pad: index, speed, grade });
  if (hard) {
    // Aimed far below, so the lowest row is hit first and the contact side decides within it.
    const part = hitShip(f, x, pad.y + 1e4, `Too fast: ${Math.round(speed)}, limit ${Math.round(tol)}`);
    if (part !== null) f.events.push({ type: 'hard-landing', part });
    if (over(f)) return;
  }
  onLand(f, index, grade);
  landed(f, pad, grade);
  if (!pad.paid) { pad.paid = true; pay(f, pad, PAY[grade]); }
  if (pad.scrap > 0) { pay(f, pad, Math.round(pad.scrap * stats.scrapX)); pad.scrap = 0; }
  if (pad.crew && !pad.done && ship.aboard.length >= stats.seats) f.events.push({ type: 'say', text: NO_SEAT });
  if (isGate(pad) && !f.gateOpen) f.events.push({ type: 'say', text: f.need });
}

function pay(f: Flight, pad: Pad, amount: number): void {
  if (amount <= 0) return;
  f.scrap += amount;
  f.events.push({ type: 'scrap', amount, x: pad.x, y: pad.y });
}

/** The end of a rewind: back on the last pad. */
function restore(f: Flight): void {
  const { ship, stats } = f, pad = f.pads[f.lastPad];
  f.rewind = 0;
  ship.x = pad.x; ship.y = pad.y - stats.feet;
  ship.vx = pad.vx ?? 0; ship.vy = 0; ship.angle = 0; ship.omega = 0;
  ship.landed = f.lastPad; ship.charge = 1; ship.recharge = 0; ship.boarding = 0;
  ship.fuel = Math.min(stats.maxFuel, Math.max((f.landedFuel ?? 0) + 20, stats.maxFuel * 0.45));
  f.state = 'landed'; f.burning = false;
}
