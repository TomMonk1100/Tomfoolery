// One flight: createFlight, then step at 120 Hz. The order in step() is section 4 of the plan.
import { offerFor, withCard } from './cards';
import { crash, hurtShip } from './damage';
import { dashes } from './dash';
import { landed } from './fight';
import { groundAt, makeGround } from './ground';
import { ceiling, DT, sweptGround } from './physics';
import { boarded, taken } from './powers';
import { FRAME, FRAMES } from './ship';
import { setups, systems } from './systems';
import type { Flight, FlightGear, FlightResult, FlightSpec, Input, Pad } from './types';

export { DT } from './physics';

const SLOW = 0.35, LIFT = 14, BOARD = 1, TURN_RATE = 36;
/** How fast the ship stands itself up when no one turns it. */
const LEVEL = { cadet: 4.5, pilot: 3 };
/** Above this speed the air pushes back, so the ship never runs away from the player. */
const CRUISE = 150, DRAG = 2.2;
const DARK_K = { cadet: 1.9, pilot: 1.3 }, DARK_WAIT = { usual: 18, beacon: 10 };
/** The easy styles: side jets, a soft fall and a ship that levels itself. `push` and `climb` are u/s². */
const EASY = {
  smooth: { side: 145, push: 330, brake: 2.2, lean: 0.5, sink: 82, fall: 1.3, settle: 3, lift: 260, climb: 140 },
  hover: { side: 130, push: 380, brake: 3.5, lean: 0.4, sink: 40, fall: 1, settle: 5, lift: 300, climb: 130 },
};
/** The fall onto a pad, as a share of what the legs can take. */
const SOFT = 0.8;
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
  const { quick } = stats;
  // The lean is for show, and goes near the ground so that it never spoils a landing.
  const high = groundAt(f.ground, ship.x) - ship.y - stats.feet;
  const lean = way * s.lean * Math.max(0.15, Math.min(1, high / 70));
  ship.omega = 0;
  ship.angle += (lean - ship.angle) * (1 - Math.exp(-7 * (stats.turn / 3.4) * dt));
  // High up it may fall faster, so that coming down never drags.
  // Low over a pad everything gets finer: slower sideways, and a fall it can take.
  const near = f.pads.some((p) => Math.abs(p.x - ship.x) < p.half * 1.25) ? Math.max(0, Math.min(1, (170 - high) / 110)) : 0;
  const side = s.side * (1 - 0.65 * near), deep = s.sink + Math.min(60, Math.max(0, high - 90) * 0.35), sink = deep - Math.max(0, deep - SOFT * stats.speedTol) * near;
  const towards = (v: number, to: number, by: number) => v + Math.max(-by, Math.min(by, to - v));
  if (way) { ship.vx = towards(ship.vx, way * side * Math.sqrt(quick), (ship.vx * way > side * Math.sqrt(quick) ? 120 : s.push * (1 - 0.5 * near) * quick) * dt); }
  else ship.vx *= Math.exp(-s.brake * (1 + 1.5 * near) * dt);
  ship.vx += ((f.wind + f.gust * Math.sin(f.time * 0.6)) * stats.windX) * dt;
  ship.thrusting = input.thrust;
  if (input.thrust) ship.vy = towards(ship.vy, -s.climb * Math.sqrt(quick), s.lift * quick * dt);
  else {
    if (ship.vy < 0) ship.vy *= Math.exp(-s.settle * dt); // let go and it stops climbing: a stray tap costs nothing
    ship.vy += f.gravity * s.fall * dt;
    if (ship.vy > sink) ship.vy += (sink - ship.vy) * (1 - Math.exp(-9 * dt));
  }
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > CRUISE * 1.15) { const k = 1 - (1 - (CRUISE * 1.15) / speed) * (1 - Math.exp(-DRAG * dt)); ship.vx *= k; ship.vy *= k; }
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
  // In the easy styles a gentle brush with bare ground is a bump, not a crash.
  if (!pad && f.style !== 'classic' && speed < 1.7 * tol) {
    ship.x = x0; ship.y = y0;
    const slope = groundAt(f.ground, x + 6) - groundAt(f.ground, x - 6); // pushed off down the hill
    ship.vy = -60; ship.vx = ship.vx * -0.25 + Math.sign(slope) * Math.min(50, Math.abs(slope) * 6);
    f.events.push({ type: 'bump', x, y: y0 + stats.feet });
    return;
  }
  const why = !pad ? 'Missed the pad'
    : Math.abs(ship.angle) >= stats.angleTol ? 'Too steep'
    : speed >= (f.style === 'classic' ? 1.6 : 2.2) * tol ? `Too fast: ${Math.round(speed)}, limit ${Math.round(tol)}`
    : null;
  if (!pad || why) {
    ship.x = x0; ship.y = y0; // the last place that was clear of the ground
    crash(f, why!);
    return;
  }
  ship.x = x; ship.y = pad.y - stats.feet;
  const hard = speed >= tol * (f.style === 'classic' ? 1 : 1.3); // the easy styles forgive a firm one
  const centred = Math.abs(x - pad.x) <= pad.half * 0.2;
  const grade = speed < 0.35 * tol && centred ? 'S' : speed < 0.65 * tol ? 'A' : 'B';
  ship.vx = pad.vx ?? 0; ship.vy = 0; ship.angle = 0; ship.omega = 0;
  ship.landed = index; ship.boarding = 0; ship.charge = dashes(f); ship.recharge = 0;
  f.state = 'landed'; f.lastPad = index; f.landedFor = 0;
  if (f.cards.lamps && pad.kind !== 'start') pad.lamp ??= 0;
  f.events.push({ type: 'land', pad: index, speed, grade });
  if (hard) { hurtShip(f, x, pad.y, `Too fast: ${Math.round(speed)}, limit ${Math.round(tol)}`); if (over(f)) return; }
  landed(f, pad, grade);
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
