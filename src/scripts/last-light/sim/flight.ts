// One flight: createFlight, then step at 120 Hz. The order in step() is section 4 of the plan.
import { offerFor, withCard } from './cards';
import { crash, gainLight, hurtShip } from './damage';
import { dashes } from './dash';
import { landed } from './fight';
import { groundAt, makeGround } from './ground';
import { ceiling, DT, sweptGround } from './physics';
import { boarded, lv, slam, taken } from './powers';
import { FRAME, FRAMES } from './ship';
import { setups, systems } from './systems';
import type { Flight, FlightGear, FlightResult, FlightSpec, Input, Pad } from './types';

export { DT } from './physics';

const SLOW = 0.35, LIFT = 14, BOARD = 1, TURN_RATE = 36;
/** How fast the ship stands itself up when no one turns it. */
const LEVEL = { cadet: 4.5, pilot: 3 };
/** Above this speed the air pushes back, so the ship never runs away from the player. */
const CRUISE = 150, DRAG = 2.2;
const DARK_K = { cadet: 2, pilot: 1.4 }, DARK_WAIT = { usual: 18, beacon: 10 };
/**
 * The easy styles: side jets, and a ship that levels itself. Smooth has weight: it takes most of a second to turn
 * round, and let go it falls too fast to land on. The Flight cards buy that back. Hover still comes down by itself.
 */
const EASY = {
  smooth: { side: 145, push: 225, brake: 1.15, lean: 0.55, sink: 138, fall: 1.25, settle: 2.6, lift: 235, climb: 135 },
  hover: { side: 130, push: 380, brake: 3.5, lean: 0.4, sink: 40, fall: 1, settle: 5, lift: 300, climb: 130 },
};
/** The fall onto a pad for a ship that brakes by itself, as a share of what its legs can take. */
const SOFT = 0.8;
/** The easy styles forgive a firm landing: this much over the legs' own limit. */
const FIRM = 1.35;
/** Meet the ground faster than this and it costs hull. The HUD and the pads' lights show it too. */
export const hardAt = (f: Flight) => f.stats.speedTol * (f.style === 'classic' ? 1 : FIRM) * (1 + 0.25 * lv(f, 'legs'));
/** True while letting things go on as they are would end in a hard landing. */
export function tooFast(f: Flight): boolean {
  const { ship, stats } = f;
  if (ship.landed !== null || f.state !== 'flying' || ship.flicker > 0) return false;
  const high = groundAt(f.ground, ship.x) - ship.y - stats.feet, pad = f.pads.find((p) => Math.abs(p.x - ship.x) < p.half);
  return high < 150 && ship.vy > 20 && Math.hypot(ship.vx - (pad?.vx ?? 0), ship.vy) >= hardAt(f) * 0.96;
}
/** Seconds of par for the work a stop asks on top of the flying. */
const WORK: Partial<Record<FlightSpec['kind'], number>> = { hunt: 20, starfall: 30, beacon: 12, vigil: 24 };
const PAY = { S: 6, A: 3, B: 0 };

export function createFlight(spec: FlightSpec, gear: FlightGear): Flight {
  const frame = FRAME[gear.frame] ?? FRAMES[0], stats = { ...frame.stats };
  if (gear.coPilot === 'bramble') { stats.speedTol += 10; stats.angleTol += 0.08; }
  const world = makeGround(spec, gear, stats);
  const start = world.pads[0], gate = world.pads[world.pads.length - 1];
  const camps = world.pads.length - 2, par = 13 * (camps + 1) + 6 * camps + (WORK[spec.kind] ?? 0);
  const wait = (spec.kind === 'beacon' ? DARK_WAIT.beacon : DARK_WAIT.usual) - (spec.hour >= 7 ? 7 : 0);
  const f: Flight = {
    spec, style: gear.style ?? 'classic', time: 0, ...world, stats,
    ship: {
      x: start.x, y: start.y - stats.feet, vx: 0, vy: 0, angle: 0, omega: 0,
      pips: gear.lights, armor: 0, thrusting: false, landed: 0, flicker: 0, flickerX: 0, flickerY: 0,
      charge: 1, recharge: 0, safe: 0, aboard: [], boarding: 0,
    },
    foes: [], shots: [], things: [], darkX: 0, scrap: 0, stars: 0, slow: 0, frozen: 0, cards: { ...gear.cards }, gift: null, gifts: 0, gear, par,
    // Wait plus travel is par * k. At a beacon the Dark sets out sooner and comes slower.
    darkStart: wait + (gear.darkDelay ?? 0),
    darkSpeed: (gate.x / (par * DARK_K[spec.difficulty] - wait)) * (spec.hour >= 1 ? 1.15 : 1),
    darkTime: 0, edge: false, gateOpen: true, need: '', goal: null, lastPad: 0, rewind: 0, track: [], why: '',
    state: 'landed', events: [], sparks: [], kills: 0, chain: 0, chainT: 0, bestChain: 0, heat: 0, boil: 0, quiet: 0, sent: 0, nextStar: 1, leftAt: 0, landedFor: 0,
    skillWait: 0, skillKills: 0, chairUsed: !!gear.chairUsed, timers: {}, bolts: [], zones: [], trains: [], fx: [], lash: [], hits: 0, fed: 0, luck: () => 0.5,
  };
  if (spec.kind === 'engine') { f.darkStart = 4; f.darkSpeed = gate.x / 46; } // the last flight: nobody to fight, and the Dark right behind
  for (const setup of setups) setup(f);
  if (spec.kind === 'boss') f.events.push({ type: 'boss', what: 'start' });
  return f;
}

export function resultOf(f: Flight): FlightResult {
  const won = f.state === 'won';
  return { won, cards: { ...f.cards }, lights: f.ship.pips, scrap: f.scrap, stars: f.stars, home: won ? [...f.ship.aboard] : [], time: f.time, kills: f.kills, track: f.track, why: f.why, chairUsed: f.chairUsed };
}

/** Takes one of the cards a camp offers, and the flight goes on. */
export function choose(f: Flight, index: number): void {
  const id = f.gift?.[index];
  if (!id) return;
  f.gift = null;
  f.cards = withCard(f.cards, id);
  taken(f, id);
}

export function step(f: Flight, input: Input): void {
  if (f.state === 'lost' || f.state === 'won' || f.gift) return;
  if (f.rewind > 0) {
    f.rewind -= DT;
    if (f.rewind <= 1e-9) restore(f);
    return;
  }
  const { ship } = f;
  let dt = DT;
  if (f.slow > 0) { f.slow -= DT; dt = DT * SLOW; }
  if (f.frozen > 0) f.frozen = Math.max(0, f.frozen - DT);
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
const isGate = (p: Pad) => p.kind === 'gate' || p.kind === 'engine';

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
  f.landedFor += dt;
  if (pad.crew && !pad.done) {
    ship.boarding += dt;
    if (ship.boarding >= BOARD) {
      ship.aboard.push(pad.crew);
      pad.done = true;
      ship.boarding = 0;
      f.events.push({ type: 'board', crew: pad.crew });
      boarded(f, f.gear.friends.length + ship.aboard.length);
      // Nobody climbs aboard empty-handed.
      const cards = offerFor(f.spec.seed, `gift:${f.gifts++}`, f.gear.coPilot === 'marlow' ? 3 : 2, f.cards, f.gear.unlocked);
      if (cards.length) { f.gift = cards; f.events.push({ type: 'gift' }); }
    }
  }
  // Still braking as it touched down: that is not asking to leave. Let go first, or hold on a good while.
  if (!input.thrust) f.braked = false;
  ship.thrusting = input.thrust && !(f.braked && f.landedFor < 0.9);
  if (!ship.thrusting) return;
  ship.landed = null;
  ship.vy = -LIFT;
  ship.vx = pad.vx ?? 0;
  ship.boarding = 0;
  f.state = 'flying';
  f.leftAt = f.track.length;
}

function fly(f: Flight, input: Input, dt: number): void {
  const { ship, stats, spec } = f;
  if (f.style !== 'classic') { easy(f, EASY[f.style], input, dt); if (!over(f)) move(f, dt); return; }
  // Turning
  const turn = Number(input.right) - Number(input.left);
  ship.omega += (turn * stats.turn - ship.omega) * (1 - Math.exp(-TURN_RATE * dt));
  ship.angle += ship.omega * dt;
  if (!input.left && !input.right) ship.angle *= Math.exp(-LEVEL[spec.difficulty] * dt);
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
  if (input.thrust) {
    const a = Math.max(stats.power, f.gravity * 1.35);
    ship.vx += Math.sin(ship.angle) * a * dt;
    ship.vy -= Math.cos(ship.angle) * a * dt;
  }
  if (!over(f)) move(f, dt);
}

/** Smooth and hover: left and right push the ship that way, thrust lifts it, and letting go settles it. */
function easy(f: Flight, s: (typeof EASY)['smooth'], input: Input, dt: number): void {
  const { ship, stats } = f, way = Number(input.right) - Number(input.left);
  const engine = 1 + 0.14 * lv(f, 'bigengine'), quick = stats.quick * engine, side0 = s.side * Math.sqrt(stats.quick) * engine;
  const push = s.push * stats.quick * (1 + 0.45 * lv(f, 'sidejets')), brake = s.brake + 0.95 * lv(f, 'airbrakes'), wings = [1, 0.8, 0.65, 0.52][lv(f, 'glider')];
  // The lean is for show, and goes near the ground so that it never spoils a landing.
  const high = groundAt(f.ground, ship.x) - ship.y - stats.feet;
  const lean = way * s.lean * Math.max(0.15, Math.min(1, high / 70));
  ship.omega = 0;
  ship.angle += (lean - ship.angle) * (1 - Math.exp(-7 * (stats.turn / 3.4) * dt));
  // Low over a pad it steers finer. A gentle night, the hover style and the Landing Computer also slow the fall there.
  const near = f.pads.some((p) => Math.abs(p.x - ship.x) < p.half * 1.25) ? Math.max(0, Math.min(1, (170 - high) / 110)) : 0;
  const computer = lv(f, 'computer'), soft = f.style === 'hover' || f.spec.difficulty === 'cadet' ? SOFT : computer ? [0, 1.1, 0.85, 0.6][computer] : 0;
  const side = side0 * (1 - 0.4 * near), deep = (s.sink + f.spec.act * 10 + Math.min(20, Math.max(0, high - 90) * 0.2)) * wings;
  const sink = soft ? deep - Math.max(0, deep - soft * stats.speedTol) * near : deep;
  const towards = (v: number, to: number, by: number) => v + Math.max(-by, Math.min(by, to - v));
  if (way) { ship.vx = towards(ship.vx, way * side, (ship.vx * way > side ? 120 : push * (1 - 0.3 * near)) * dt); }
  else ship.vx *= Math.exp(-brake * (1 + 1.2 * near) * dt);
  ship.vx += ((f.wind + f.gust * Math.sin(f.time * 0.6)) * stats.windX) * dt;
  ship.thrusting = input.thrust;
  if (input.thrust) ship.vy = towards(ship.vy, -s.climb * Math.sqrt(stats.quick) * engine, s.lift * quick * dt);
  else {
    if (ship.vy < 0) ship.vy *= Math.exp(-s.settle * dt); // let go and it stops climbing: a stray tap costs nothing
    ship.vy += f.gravity * s.fall * wings * dt;
    if (ship.vy > sink) ship.vy += (sink - ship.vy) * (1 - Math.exp(-9 * dt));
  }
  const speed = Math.hypot(ship.vx, ship.vy);
  const most = CRUISE * 1.15 * engine;
  if (speed > most) { const k = 1 - (1 - most / speed) * (1 - Math.exp(-DRAG * dt)); ship.vx *= k; ship.vy *= k; }
}

function move(f: Flight, dt: number): void {
  const { ship, stats } = f;
  const x0 = ship.x, y0 = ship.y;
  let x = x0 + ship.vx * dt, y = y0 + ship.vy * dt;
  if (y < ceiling(f)) { y = ceiling(f); ship.vy = 0; }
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
  // In the easy styles bare ground is a bump, not a crash. A fast one costs hull.
  if (!pad && f.style !== 'classic') {
    ship.x = x0; ship.y = y0;
    const slope = groundAt(f.ground, x + 6) - groundAt(f.ground, x - 6); // pushed off down the hill
    ship.vy = -60; ship.vx = ship.vx * -0.25 + Math.sign(slope) * Math.min(50, Math.abs(slope) * 6);
    f.events.push({ type: 'bump', x, y: y0 + stats.feet });
    slam(f, speed);
    if (speed >= hardAt(f)) hurtShip(f, x, y0 + stats.feet, 'Hit the ground too fast');
    return;
  }
  const why = !pad ? 'Missed the pad'
    : Math.abs(ship.angle) >= stats.angleTol ? 'Too steep'
    : f.style === 'classic' && speed >= 1.6 * tol ? `Too fast: ${Math.round(speed)}, limit ${Math.round(tol)}`
    : null;
  if (!pad || why) {
    ship.x = x0; ship.y = y0; // the last place that was clear of the ground
    crash(f, why!);
    return;
  }
  ship.x = x; ship.y = pad.y - stats.feet;
  const hard = speed >= hardAt(f);
  const centred = Math.abs(x - pad.x) <= pad.half * 0.2;
  const grade = speed < 0.35 * tol && centred ? 'S' : speed < 0.65 * tol ? 'A' : 'B';
  ship.vx = pad.vx ?? 0; ship.vy = 0; ship.angle = 0; ship.omega = 0;
  ship.landed = index; ship.boarding = 0; ship.charge = dashes(f); ship.recharge = 0;
  f.state = 'landed'; f.lastPad = index; f.landedFor = 0; f.braked = true;
  if (f.cards.lamps && pad.kind !== 'start') pad.lamp ??= 0;
  f.events.push({ type: 'land', pad: index, speed, grade });
  slam(f, speed);
  if (hard) { hurtShip(f, x, pad.y, 'Landed too fast'); if (over(f)) return; }
  landed(f, pad, grade);
  // A soft landing on the Gate mends the ship: flying well is how a run is kept going.
  if (pad.kind === 'gate' && grade !== 'B' && f.ship.pips < f.gear.maxLights) { gainLight(f); f.events.push({ type: 'say', text: 'Soft landing. 1 hull mended.' }); }
  if (isGate(pad) && f.spec.kind === 'engine') { f.state = 'won'; f.events.push({ type: 'won' }); return; }
  if (!pad.paid) { pad.paid = true; pay(f, pad, PAY[grade]); }
  if (pad.scrap > 0) { pay(f, pad, pad.scrap); pad.scrap = 0; }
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
  ship.landed = f.lastPad; ship.charge = dashes(f); ship.recharge = 0; ship.boarding = 0;
  f.state = 'landed';
}
