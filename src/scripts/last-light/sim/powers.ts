// What the cards do in flight: guns that aim themselves, fire, holes, trains and lightning. Nothing here asks the player to aim.
import { gainLight, gainShield } from './damage';
import { hurtFoe, sizeOf } from './foes';
import { groundAt } from './ground';
import { stream } from './rng';
import type { Bolt, Flight, Foe, Fx, Input, Point } from './types';

const TAU = Math.PI * 2;
/** Damage at levels 1, 2 and 3, as a share of the first. */
const UP = [0, 1, 1.55, 2.2];
const PILOT = { damage: 7.5, every: 0.26, range: 235, speed: 580 };
const SUN = { damage: 24, every: 1.7, range: 300, speed: 300, blast: 58 };
const LASH = { dps: 30, range: 185, tick: 0.12 };
export const HAND = { length: 92, more: 16, spin: 3.3, damage: 17 };
const TRAIN = { damage: 52, every: 6, speed: 900, run: 1150, half: 30 };
const SWALLOW = { damage: 42, every: 3.1, range: 300, speed: 125, pull: 105, life: 1.7 };
const WINDOWS = { damage: 6, every: 0.5, range: 260 };
const LAMP = { damage: 9, every: 0.45, range: 300 };
const BURN = { time: 3.2, dps: 7 };
const FLAME = { dps: 34, half: 24, long: 78 };
const SLAM = { damage: 26, reach: 78 };
/** Faster than this is flying fast, for Slipstream. */
export const FAST = 105;
export const EDGE = 300;

export const lv = (f: Flight, id: string) => f.cards[id] ?? 0;
const dead = (foe: Foe) => foe.mode === 'dead';
const clock = (f: Flight, id: string, every: number, dt: number) => {
  const left = (f.timers[id] ?? 0) - dt;
  f.timers[id] = left <= 0 ? Math.max(0, left) : left;
  if (left > 0) return false;
  f.timers[id] = every;
  return true;
};
/** Like `clock`, but stays ready until something is there to shoot. */
const ready = (f: Flight, id: string, dt: number) => (f.timers[id] = Math.max(0, (f.timers[id] ?? 0) - dt * rate(f))) === 0;

/** What all damage is multiplied by. */
export function might(f: Flight): number {
  const lost = Math.max(0, f.gear.maxLights - f.ship.pips);
  return (1 + 0.1 * lv(f, 'fullhouse') * riders(f)) * (1 + 0.12 * lv(f, 'nothing') * lost) * (f.edge ? 1 + 0.4 * lv(f, 'edgewalker') : 1) * (f.gear.coPilot === 'clove' ? 1.15 : 1);
}
/** What all guns' speed is multiplied by. */
export function rate(f: Flight): number {
  return (1 + 0.15 * lv(f, 'overclock')) * (1 + 0.02 * lv(f, 'streak') * Math.min(25, f.chain)) * (f.boil > 0 ? 2 : 1) * (Math.hypot(f.ship.vx, f.ship.vy) > FAST ? 1 + 0.2 * lv(f, 'slipstream') : 1) * (lv(f, 'round') && (f.slow > 0 || f.frozen > 0) ? 2 : 1);
}
/** Everyone leaning out of a window: you are flying, so not you. */
export const riders = (f: Flight) => f.ship.aboard.length + (f.gear.frame === 'ferry' ? 2 : 0);

export function draw(f: Flight, kind: Fx['kind'], x: number, y: number, x2: number, y2: number, life: number): void { f.fx.push({ kind, x, y, x2, y2, born: f.time, life }); }
export function zap(f: Flight, from: Point, foe: Foe, damage: number, id = 'volt'): void {
  f.events.push({ type: 'zap', from: { x: from.x, y: from.y }, to: { x: foe.x, y: foe.y }, id });
  draw(f, 'zap', from.x, from.y, foe.x, foe.y, 0.2);
  if (lv(f, 'plasma')) ignite(f, foe);
  hurtFoe(f, foe, damage);
}
export function ignite(f: Flight, foe: Foe, x = 1): void {
  foe.burn = BURN.time;
  foe.burnBy = Math.max(foe.burnBy ?? 0, BURN.dps * x * might(f) * (1 + f.spec.act * 0.5));
}

/** The nearest live Hush to a point. */
export function nearest(f: Flight, at: Point, range: number, skip?: readonly number[]): Foe | null {
  let best: Foe | null = null, near = range;
  for (const foe of f.foes) {
    if (dead(foe) || skip?.includes(foe.id)) continue;
    const d = Math.hypot(foe.x - at.x, foe.y - at.y) - sizeOf(foe);
    if (d <= near) { best = foe; near = d; }
  }
  return best;
}
/** No shooting through a hill: a few looks along the line are enough. */
function clear(f: Flight, at: Point, foe: Foe): boolean {
  for (let u = 0.2; u < 0.95; u += 0.15) if (at.y + (foe.y - at.y) * u > groundAt(f.ground, at.x + (foe.x - at.x) * u) + 2) return false;
  return true;
}
function aim(f: Flight, at: Point, range: number): Foe | null {
  const skip: number[] = [];
  for (let i = 0; i < 4; i++) { const foe = nearest(f, at, range, skip); if (!foe) return null; if (clear(f, at, foe)) return foe; skip.push(foe.id); }
  return null;
}
function fire(f: Flight, kind: Bolt['kind'], from: Point, foe: Foe, o: { speed: number; damage: number; life: number; spread?: number }): void {
  const t = Math.hypot(foe.x - from.x, foe.y - from.y) / o.speed;
  const a = Math.atan2(foe.y + foe.vy * t - from.y, foe.x + foe.vx * t - from.x) + (o.spread ?? 0), c = Math.cos(a), n = Math.sin(a);
  f.bolts.push({ kind, x: from.x + c * 12, y: from.y + n * 12, vx: c * o.speed, vy: n * o.speed, life: o.life, damage: o.damage, hit: [] });
  f.events.push({ type: 'gun', id: kind, x: from.x + c * 12, y: from.y + n * 12, angle: a });
}
/** A gun's hit, with everything the charms add to one. */
function strike(f: Flight, foe: Foe, damage: number): void {
  const twice = lv(f, 'deja') && f.luck() < 0.07 + 0.06 * lv(f, 'deja');
  if (lv(f, 'tinder')) ignite(f, foe, 0.6 + 0.5 * lv(f, 'tinder'));
  hurtFoe(f, foe, damage * (twice ? 2 : 1));
  const jump = lv(f, 'static');
  if (!jump || ++f.hits % [8, 8, 6, 4][jump]) return;
  const done = [foe.id];
  for (let i = 0; i < 2; i++) { const next = nearest(f, foe, 150, done); if (!next) break; done.push(next.id); zap(f, foe, next, 14 * might(f)); }
}
/** Hurts everything in a circle. */
export function blast(f: Flight, x: number, y: number, r: number, damage: number, hot = false): void {
  for (const foe of f.foes) {
    if (dead(foe) || Math.hypot(foe.x - x, foe.y - y) > r + sizeOf(foe) * 0.6) continue;
    if (hot) ignite(f, foe);
    hurtFoe(f, foe, damage);
  }
}
/** Lightning from above on the nearest `n`. */
export function bolts(f: Flight, n: number, damage: number, stun = 0, reach = 520): void {
  const done: number[] = [];
  for (let i = 0; i < n; i++) {
    const foe = nearest(f, f.ship, reach, done);
    if (!foe) break;
    done.push(foe.id);
    if (stun && !foe.marked) foe.stun = Math.max(foe.stun ?? 0, stun);
    zap(f, { x: foe.x + (i % 2 ? 40 : -40), y: foe.y - 190 }, foe, damage);
  }
}
/** Not everything can be dragged about: bosses, and what sits on the ground or on a boss. */
const heavy = (foe: Foe) => foe.of !== undefined || ['snuffer', 'leech', 'clockhand', 'lamplighter', 'undertow', 'lasthour'].includes(foe.kind);
export function pull(f: Flight, x: number, y: number, r: number, force: number, dt: number): void {
  for (const foe of f.foes) {
    const dx = x - foe.x, dy = y - foe.y, d = Math.hypot(dx, dy) || 1;
    if (dead(foe) || heavy(foe) || d > r) continue;
    const go = Math.min(d, force * (1.2 - d / r) * dt);
    foe.x += (dx / d) * go; foe.y += (dy / d) * go;
  }
  for (let i = f.shots.length - 1; i >= 0; i--) if (Math.hypot(f.shots[i].x - x, f.shots[i].y - y) < r * 0.5) f.shots.splice(i, 1);
}
export function hole(f: Flight, x: number, y: number, r: number, life: number, damage: number): void { f.zones.push({ kind: 'hole', x, y, r, life, damage }); }

/** Meteor Legs: the harder the ship comes down, the harder it hits everything around it. */
export function slam(f: Flight, speed: number): void {
  const legs = lv(f, 'meteor');
  if (!legs || speed < 30) return;
  const r = SLAM.reach + 14 * legs, y = f.ship.y + f.stats.feet;
  draw(f, 'ring', f.ship.x, y, r, 0, 0.4);
  blast(f, f.ship.x, y, r, SLAM.damage * UP[legs] * Math.min(2.5, speed / 60) * might(f) * (1 + f.spec.act * 0.6));
  f.events.push({ type: 'burst', x: f.ship.x, y });
}
function guns(f: Flight, dt: number): void {
  const { ship } = f, m = might(f);
  const flame = lv(f, 'afterburner');
  if (flame && ship.thrusting && ship.landed === null) for (const foe of f.foes) {
    const long = FLAME.long + 12 * flame;
    if (dead(foe) || foe.y < ship.y || foe.y > ship.y + long || Math.abs(foe.x - ship.x) > FLAME.half + sizeOf(foe)) continue;
    ignite(f, foe);
    hurtFoe(f, foe, FLAME.dps * UP[flame] * m * (1 + f.spec.act * 0.5) * dt, true);
  }
  const pilot = lv(f, 'pilot');
  if (pilot && ready(f, 'pilot', dt)) {
    const foe = aim(f, ship, PILOT.range);
    if (foe) { fire(f, 'pilot', ship, foe, { speed: PILOT.speed, damage: PILOT.damage * UP[pilot] * m, life: 0.55 }); f.timers.pilot = PILOT.every; }
  }
  const sun = lv(f, 'sunspitter');
  if (sun && ready(f, 'sunspitter', dt)) {
    const foe = aim(f, ship, SUN.range);
    if (foe) { fire(f, 'sun', ship, foe, { speed: SUN.speed, damage: SUN.damage * UP[sun] * m, life: 1.4 }); f.timers.sunspitter = SUN.every; }
  }
  const swallow = lv(f, 'swallow');
  if (swallow && ready(f, 'swallow', dt)) {
    const foe = aim(f, ship, SWALLOW.range);
    if (foe) { fire(f, 'swallow', ship, foe, { speed: SWALLOW.speed, damage: SWALLOW.damage * UP[swallow] * m, life: SWALLOW.life }); f.timers.swallow = SWALLOW.every; }
  }
  const windows = lv(f, 'windows'), crew = riders(f) + 1;
  if (windows && ready(f, 'windows', dt)) {
    const seen: number[] = [];
    for (let i = 0; i < Math.min(6, crew); i++) {
      const foe = nearest(f, ship, WINDOWS.range, seen) ?? nearest(f, ship, WINDOWS.range);
      if (!foe || !clear(f, ship, foe)) break;
      seen.push(foe.id);
      fire(f, 'friend', { x: ship.x, y: ship.y - 8 + (i % 3) * 8 }, foe, { speed: PILOT.speed, damage: WINDOWS.damage * UP[windows] * m, life: 0.6 });
      f.timers.windows = WINDOWS.every;
    }
  }
  const lash = lv(f, 'lash');
  f.lash.length = 0;
  if (lash) {
    let from: Point = ship;
    for (let i = 0; i < lash; i++) { const foe = nearest(f, from, i ? 130 : LASH.range, f.lash); if (!foe) break; f.lash.push(foe.id); from = foe; }
    if (f.lash.length && ready(f, 'lash', dt)) {
      f.timers.lash = LASH.tick;
      for (const id of f.lash) { const foe = f.foes.find((e) => e.id === id)!; if (lv(f, 'plasma')) ignite(f, foe); strike(f, foe, LASH.dps * LASH.tick * (0.8 + 0.2 * lash) * m); }
    }
  }
  const hand = lv(f, 'secondhand');
  if (hand) {
    const was = handAngle(f), by = HAND.spin * rate(f) * dt, long = HAND.length + HAND.more * (hand - 1);
    f.timers.hand = (f.timers.hand ?? 0) + by;
    for (const foe of f.foes) {
      if (dead(foe)) continue;
      const d = Math.hypot(foe.x - ship.x, foe.y - ship.y);
      if (d > long + sizeOf(foe)) continue;
      const off = (((Math.atan2(foe.y - ship.y, foe.x - ship.x) - was) % TAU) + TAU) % TAU;
      if (off >= by) continue;
      foe.slowed = Math.max(foe.slowed ?? 0, 1.2);
      strike(f, foe, HAND.damage * UP[hand] * m);
    }
  }
  const train = lv(f, 'train');
  if (train && ready(f, 'train', dt)) {
    const foe = nearest(f, ship, 420);
    if (foe) {
      const way = foe.x >= ship.x ? 1 : -1;
      f.trains.push({ x: ship.x - way * 420, y: foe.y, way, left: TRAIN.run, damage: TRAIN.damage * UP[train] * m, hit: [] });
      f.timers.train = TRAIN.every - (train - 1);
      f.events.push({ type: 'gun', id: 'train', x: ship.x, y: foe.y, angle: way > 0 ? 0 : Math.PI });
    }
  }
  const lamps = lv(f, 'lamps');
  if (lamps) for (const pad of f.pads) {
    if (pad.lamp === undefined || (pad.lamp -= dt) > 0) continue;
    const at = { x: pad.x, y: pad.y - 26 }, foe = aim(f, at, LAMP.range);
    pad.lamp = foe ? LAMP.every : 0.1;
    if (foe) fire(f, 'friend', at, foe, { speed: 480, damage: LAMP.damage * UP[lamps] * m, life: 0.8 });
  }
}
/** Where the Second Hand points, in radians. */
export const handAngle = (f: Flight) => f.timers.hand ?? 0;
export const handLength = (f: Flight) => HAND.length + HAND.more * (lv(f, 'secondhand') - 1);

function flyBolts(f: Flight, dt: number): void {
  for (let i = f.bolts.length - 1; i >= 0; i--) {
    const b = f.bolts[i];
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    let spent = b.life <= 0 || b.x < 0 || b.x > f.width || b.y > groundAt(f.ground, b.x);
    if (b.kind === 'swallow') { pull(f, b.x, b.y, SWALLOW.pull + 18 * (lv(f, 'swallow') - 1), 190, dt); if (spent) { shut(f, b.x, b.y, 78, b.damage); f.bolts.splice(i, 1); } continue; }
    if (!spent) for (const foe of f.foes) {
      if (dead(foe) || Math.hypot(foe.x - b.x, foe.y - b.y) > sizeOf(foe) + 5) continue;
      spent = true;
      if (b.kind !== 'sun') strike(f, foe, b.damage);
      break;
    }
    if (!spent) continue;
    if (b.kind === 'sun') { const r = SUN.blast + 12 * (lv(f, 'sunspitter') - 1); draw(f, 'sun', b.x, b.y, r, 0, 0.35); blast(f, b.x, b.y, r, b.damage, true); f.events.push({ type: 'burst', x: b.x, y: b.y }); }
    f.bolts.splice(i, 1);
  }
}
/** A hole closes on whatever is in it. */
function shut(f: Flight, x: number, y: number, r: number, damage: number): void {
  const sun = lv(f, 'blacksun');
  draw(f, 'pop', x, y, r, 0, 0.35);
  blast(f, x, y, r, damage * (sun ? 2 : 1), !!sun);
  f.events.push({ type: 'burst', x, y });
}
function zones(f: Flight, dt: number): void {
  for (let i = f.zones.length - 1; i >= 0; i--) {
    const z = f.zones[i];
    z.life -= dt;
    if (z.kind === 'fire') {
      for (const foe of f.foes) if (!dead(foe) && Math.hypot(foe.x - z.x, foe.y - z.y) < z.r + sizeOf(foe)) { foe.burn = BURN.time; foe.burnBy = Math.max(foe.burnBy ?? 0, z.damage); }
    } else {
      pull(f, z.x, z.y, z.r, 260, dt);
      if (lv(f, 'blacksun')) blast(f, z.x, z.y, z.r * 0.5, 0, true);
      if (z.life <= 0) shut(f, z.x, z.y, z.r * 0.75, z.damage);
    }
    if (z.life <= 0) f.zones.splice(i, 1);
  }
}
function trains(f: Flight, dt: number): void {
  for (let i = f.trains.length - 1; i >= 0; i--) {
    const t = f.trains[i], go = TRAIN.speed * dt;
    t.x += t.way * go; t.left -= go;
    for (const foe of f.foes) {
      if (dead(foe) || t.hit.includes(foe.id) || Math.abs(foe.y - t.y) > TRAIN.half + sizeOf(foe) || Math.abs(foe.x - t.x) > 40) continue;
      t.hit.push(foe.id);
      strike(f, foe, t.damage);
    }
    if (t.left <= 0) f.trains.splice(i, 1);
  }
}
/** What a death sets off, once each. Only a Hush the player ended: `killed` in fight.ts has counted it. */
function reap(f: Flight): void {
  for (const foe of [...f.foes]) {
    if (!dead(foe) || foe.reaped) continue;
    foe.reaped = true;
    const kindling = lv(f, 'kindling'), collapse = lv(f, 'collapse');
    if (kindling && foe.burn) { draw(f, 'sun', foe.x, foe.y, 44 + 12 * kindling, 0, 0.3); blast(f, foe.x, foe.y, 44 + 12 * kindling, 11 * UP[kindling] * might(f), true); }
    if (collapse) { draw(f, 'pop', foe.x, foe.y, 70, 0, 0.25); pull(f, foe.x, foe.y, 95, 900, 0.03); blast(f, foe.x, foe.y, 75, 8 * UP[collapse] * might(f)); }
  }
  const feast = lv(f, 'feast');
  if (feast && f.kills - f.fed >= [0, 30, 24, 18][feast]) { f.fed = f.kills; gainShield(f); }
}

export function setup(f: Flight): void {
  f.luck = stream(f.spec.seed, 'luck');
  f.ship.armor += lv(f, 'porchlight') + Number(f.spec.kind === 'boss' && f.gear.coPilot === 'biscuit');
  f.darkStart += 6 * lv(f, 'borrowed') + 5 * Number(f.gear.coPilot === 'tansy');
  if (f.gear.coPilot === 'wren') { f.wind *= 0.5; f.gust *= 0.5; }
}
export function system(f: Flight, _input: Input, dt: number): void {
  if (f.spec.kind !== 'engine') guns(f, dt);
  flyBolts(f, dt);
  zones(f, dt);
  trains(f, dt);
  reap(f);
  if (f.edge && lv(f, 'storm') && clock(f, 'storm', 0.5, dt)) bolts(f, 1, 26 * might(f));
  for (let i = f.fx.length - 1; i >= 0; i--) if (f.time - f.fx[i].born > f.fx[i].life) f.fx.splice(i, 1);
}

/** Called once for each person who climbs aboard; `n` counts them over the whole run. */
export function boarded(f: Flight, n: number): void {
  const soup = lv(f, 'soup');
  if (soup && n % [0, 3, 2, 1][soup] === 0) gainLight(f);
  if (lv(f, 'switchboard')) bolts(f, 8, 45 * might(f));
}
/** A card taken in flight that acts at once. */
export function taken(f: Flight, id: string): void {
  if (id === 'porchlight') gainShield(f);
  if (id === 'borrowed') f.darkStart += 6;
  if (id === 'spare') f.ship.charge++;
}
/** Damage a second with everything firing at one Hush: for the tests and the balance notes. */
export function firepower(cards: Record<string, number>): number {
  const u = (id: string) => UP[cards[id] ?? 0];
  return (PILOT.damage / PILOT.every) * u('pilot') + (SUN.damage / SUN.every) * u('sunspitter') + LASH.dps * Math.min(1, cards.lash ?? 0) + (HAND.damage * HAND.spin / TAU) * u('secondhand')
    + (TRAIN.damage / TRAIN.every) * u('train') + (SWALLOW.damage / SWALLOW.every) * u('swallow') + (WINDOWS.damage / WINDOWS.every) * u('windows');
}
