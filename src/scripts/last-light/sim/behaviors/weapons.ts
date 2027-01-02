// The weapons fire on their own. No aiming, no fire button: the player flies, the guns fight.
import { FOES, hurtFoe } from '../foes';
import { groundAt } from '../ground';
import type { Flight, Foe, Point, ShipStats } from '../types';
import { type Bolt, copies, draw, paired, power, zap } from './power';

const TAU = Math.PI * 2;
const PEPPER = { damage: 7, every: 0.27, hot: 0.15, range: 210, speed: 560 };
const ARC = { damage: 16, every: 0.95, range: 140 };
const RIVET = { damage: 42, every: 1.5, speed: 640, range: 330, life: 0.9 };
const ROCKET = { damage: 15, every: 2.4, count: 3, hot: 5, range: 340, speed: 300, turn: 7, blast: 42, life: 2.2 };
const BEE = { radius: 34, damage: 11, block: 3, sting: 0.4, spin: 3.6 };
const TESLA = { damage: 17, every: 1.5, range: 170, jump: 110, jumps: 2, more: 3 };
const BELL = { damage: 45, range: 190, gap: 0.3 };
const BEND = { pull: 120, range: 90, back: 10 };

/** How big a Hush is to a bee or a rivet. */
const size = (foe: Foe) => (Object.hasOwn(FOES, foe.kind) ? FOES[foe.kind].r : 10);
const dead = (foe: Foe) => foe.mode === 'dead';

// These walk f.foes rather than liveFoes(f), which makes an array: a weapon looks on every step.
/** The nearest live Hush within `range` of a point, not in `skip`. */
function nearest(f: Flight, at: Point, range: number, skip?: readonly number[]): Foe | null {
  let best: Foe | null = null, near = range;
  for (const foe of f.foes) {
    if (dead(foe)) continue;
    const d = Math.hypot(foe.x - at.x, foe.y - at.y);
    if (d <= near && !skip?.includes(foe.id)) { best = foe; near = d; }
  }
  return best;
}

export function arc(f: Flight, hot: boolean, slot: number, dt: number): void {
  if (!ready(f, slot, dt)) return;
  const t = power(f).timers;
  const foe = nearest(f, f.ship, ARC.range * (paired(f, 'night') ? 2 : 1));
  if (!foe) return;
  zap(f, 'arc', f.ship, foe);
  hurtFoe(f, foe, ARC.damage * might(f));
  t[slot] = hot ? ARC.every / 2 : ARC.every;
}

/** No shooting through a hill: a few looks along the line are enough. */
function clear(f: Flight, foe: Foe): boolean {
  const { x, y } = f.ship;
  for (let u = 0.2; u < 0.95; u += 0.15) if (y + (foe.y - y) * u > groundAt(f.ground, x + (foe.x - x) * u) + 2) return false;
  return true;
}
/** The best Hush in range that can be seen: the nearest, or the toughest. */
function aim(f: Flight, range: number, toughest = false): Foe | null {
  let best: Foe | null = null, score = Infinity;
  for (const foe of f.foes) {
    if (dead(foe)) continue;
    const d = Math.hypot(foe.x - f.ship.x, foe.y - f.ship.y);
    if (d > range) continue;
    const v = toughest ? d - foe.hp * 20 : d;
    if (v < score && clear(f, foe)) { best = foe; score = v; }
  }
  return best;
}
/** One shot from the ship, led so that a moving Hush flies into it. */
function fire(f: Flight, kind: Bolt['kind'], foe: Foe, o: { speed: number; damage: number; life: number; pierce?: boolean; spread?: number }): void {
  const { x, y } = f.ship, t = Math.hypot(foe.x - x, foe.y - y) / o.speed;
  const angle = Math.atan2(foe.y + foe.vy * t - y, foe.x + foe.vx * t - x) + (o.spread ?? 0), c = Math.cos(angle), n = Math.sin(angle);
  power(f).bolts.push({ kind, x: x + c * 12, y: y + n * 12, vx: c * o.speed, vy: n * o.speed, life: o.life, damage: o.damage, pierce: !!o.pierce, hit: [] });
  f.events.push({ type: 'gun', id: kind, x: x + c * 12, y: y + n * 12, angle });
}
/** What every gun's damage is multiplied by: parts, the cook, the afterburner. */
const might = (f: Flight) => f.stats.dmgX * (f.flameX ?? 1);
/** Counts a gun down. True when it may fire now. */
function ready(f: Flight, slot: number, dt: number): boolean {
  const t = power(f).timers;
  t[slot] = Math.max(0, (t[slot] ?? 0) - dt * f.stats.gunX * (f.boil > 0 ? 2 : 1));
  return t[slot] === 0;
}

export function pepper(f: Flight, hot: boolean, slot: number, dt: number): void {
  if (!ready(f, slot, dt)) return;
  const foe = aim(f, PEPPER.range);
  if (!foe) return;
  fire(f, 'pepper', foe, { speed: PEPPER.speed, damage: PEPPER.damage * might(f), life: (PEPPER.range * 1.3) / PEPPER.speed });
  power(f).timers[slot] = hot ? PEPPER.hot : PEPPER.every;
}

export function rivet(f: Flight, hot: boolean, slot: number, dt: number): void {
  if (!ready(f, slot, dt)) return;
  const foe = aim(f, RIVET.range, true);
  if (!foe) return;
  fire(f, 'rivet', foe, { speed: RIVET.speed, damage: RIVET.damage * might(f), life: RIVET.life, pierce: hot });
  power(f).timers[slot] = RIVET.every;
}

export function rocket(f: Flight, hot: boolean, slot: number, dt: number): void {
  if (!ready(f, slot, dt)) return;
  const foe = aim(f, ROCKET.range);
  if (!foe) return;
  const n = hot ? ROCKET.hot : ROCKET.count;
  for (let i = 0; i < n; i++) fire(f, 'rocket', foe, { speed: ROCKET.speed, damage: ROCKET.damage * might(f), life: ROCKET.life, spread: (i - (n - 1) / 2) * 0.5 });
  power(f).timers[slot] = ROCKET.every;
}

/** The Firework Crate: rockets all round, each finding its own way. */
export function rocketRing(f: Flight, n: number): void {
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n;
    power(f).bolts.push({ kind: 'rocket', x: f.ship.x + Math.cos(a) * 14, y: f.ship.y + Math.sin(a) * 14, vx: Math.cos(a) * ROCKET.speed, vy: Math.sin(a) * ROCKET.speed, life: ROCKET.life, damage: ROCKET.damage * 1.5 * might(f), pierce: false, hit: [] });
  }
  f.events.push({ type: 'gun', id: 'rocket', x: f.ship.x, y: f.ship.y, angle: -Math.PI / 2 });
}

/** A rocket turns toward the nearest Hush that is ahead of it or beside it. */
function chase(f: Flight, b: Bolt, dt: number): void {
  const foe = nearest(f, b, 260);
  if (!foe) return;
  const now = Math.atan2(b.vy, b.vx);
  let off = Math.atan2(foe.y - b.y, foe.x - b.x) - now;
  if (off > Math.PI) off -= TAU; else if (off < -Math.PI) off += TAU;
  const a = now + Math.max(-ROCKET.turn * dt, Math.min(ROCKET.turn * dt, off)), v = Math.hypot(b.vx, b.vy);
  b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v;
}
function burst(f: Flight, b: Bolt): void {
  draw(f, 'block', b.x, b.y, ROCKET.blast, 0, 0.25);
  for (const foe of f.foes) if (!dead(foe) && Math.hypot(foe.x - b.x, foe.y - b.y) < ROCKET.blast) hurtFoe(f, foe, b.damage);
}

/** Damage a second with everything firing at one Hush, for the yard. */
export function firepower(stats: ShipStats): number {
  let sum = 0, each = 0;
  for (const b of stats.behaviors) {
    const hot = b.endsWith('+');
    switch (hot ? b.slice(0, -1) : b) {
      case 'pepper': sum += PEPPER.damage / (hot ? PEPPER.hot : PEPPER.every); break;
      case 'arc': sum += ARC.damage / (hot ? ARC.every / 2 : ARC.every); break;
      case 'rivet': sum += RIVET.damage / RIVET.every; break;
      case 'rocket': sum += (ROCKET.damage * (hot ? ROCKET.hot : ROCKET.count)) / ROCKET.every; break;
      case 'tesla': sum += TESLA.damage / TESLA.every; break;
      case 'bees': each += (BEE.damage * (hot ? 4 : 2)) / 2; break; // a bee is on target about a fifth of the time
    }
  }
  return sum * stats.gunX * stats.dmgX + each * stats.dmgX * 0.5;
}

/** Rivets and returned shots fly on, whatever has happened to the part that sent them. */
export function flyBolts(f: Flight, dt: number): void {
  const { bolts } = power(f);
  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i];
    if (b.kind === 'rocket') chase(f, b, dt);
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    let spent = b.life <= 0 || b.x < 0 || b.x > f.width || b.y > groundAt(f.ground, b.x);
    if (!spent) for (const foe of f.foes) {
      if (dead(foe) || Math.hypot(foe.x - b.x, foe.y - b.y) > size(foe) + 5 || b.hit.includes(foe.id)) continue;
      if (b.kind === 'rocket') { spent = true; break; }
      b.hit.push(foe.id);
      hurtFoe(f, foe, b.damage);
      if (!b.pierce) { spent = true; break; }
    }
    if (!spent) continue;
    if (b.kind === 'rocket') burst(f, b);
    bolts.splice(i, 1);
  }
}

export const beeCount = (f: Flight) => {
  const n = copies(f, 'bees') * 2;
  return n && paired(f, 'hive') ? n + 1 : n;
};
/** Where bee `i` of `n` is now. */
export const beeX = (f: Flight, i: number, n: number) => f.ship.x + Math.cos(f.time * BEE.spin + (i * TAU) / n) * BEE.radius;
export const beeY = (f: Flight, i: number, n: number) => f.ship.y + Math.sin(f.time * BEE.spin + (i * TAU) / n) * BEE.radius;

export function bees(f: Flight, _hot: boolean, slot: number, dt: number): void {
  // One swarm, however many hives.
  if (f.stats.behaviors.findIndex(isBees) !== slot) return;
  const p = power(f), n = beeCount(f);
  for (let i = 0; i < n; i++) {
    const x = beeX(f, i, n), y = beeY(f, i, n);
    p.beeBlock[i] = Math.max(0, (p.beeBlock[i] ?? 0) - dt);
    p.beeSting[i] = Math.max(0, (p.beeSting[i] ?? 0) - dt);
    if (!p.beeBlock[i]) for (let s = f.shots.length - 1; s >= 0; s--) {
      const shot = f.shots[s];
      if (shot.mine || Math.hypot(shot.x - x, shot.y - y) > 10) continue;
      f.shots.splice(s, 1);
      p.beeBlock[i] = BEE.block;
      draw(f, 'block', x, y, 9, 0, 0.25);
      break;
    }
    if (!p.beeSting[i]) for (const foe of f.foes) {
      if (dead(foe) || Math.hypot(foe.x - x, foe.y - y) > size(foe) + 4) continue;
      hurtFoe(f, foe, BEE.damage * might(f));
      p.beeSting[i] = BEE.sting;
      draw(f, 'block', x, y, 6, 0, 0.2);
      break;
    }
  }
}
const isBees = (b: string) => b === 'bees' || b === 'bees+';

export function tesla(f: Flight, hot: boolean, slot: number, dt: number): void {
  if (!ready(f, slot, dt)) return;
  const t = power(f).timers;
  let foe = nearest(f, f.ship, TESLA.range);
  if (!foe) return;
  const done: number[] = [];
  let from: Point = f.ship;
  for (let i = 0; foe && i <= TESLA.jumps + (hot ? TESLA.more : 0); i++) {
    done.push(foe.id);
    const at = { x: foe.x, y: foe.y };
    zap(f, 'tesla', from, at);
    hurtFoe(f, foe, TESLA.damage * might(f));
    from = at;
    foe = nearest(f, at, TESLA.jump, done);
  }
  t[slot] = TESLA.every;
}

/** Queues the rings a landing is worth. */
export function ring(f: Flight, count: number): void {
  for (let i = 0; i < count; i++) power(f).rings.push({ wait: i * BELL.gap });
}

export function ringing(f: Flight, dt: number): void {
  const { rings } = power(f);
  for (let i = rings.length - 1; i >= 0; i--) {
    if ((rings[i].wait -= dt) > 0) continue;
    rings.splice(i, 1);
    draw(f, 'ring', f.ship.x, f.ship.y, BELL.range, 0, 0.5);
    zap(f, 'bell', f.ship, f.ship);
    for (const foe of f.foes) if (Math.hypot(foe.x - f.ship.x, foe.y - f.ship.y) <= BELL.range) hurtFoe(f, foe, BELL.damage * might(f));
  }
}

/** Lodestone: shots curve away; hot, they go back at whoever is nearest to where they came from. */
export function deflector(f: Flight, hot: boolean, _slot: number, dt: number): void {
  const { ship } = f;
  for (let i = f.shots.length - 1; i >= 0; i--) {
    const s = f.shots[i], d = Math.hypot(s.x - ship.x, s.y - ship.y);
    if (s.mine || d > BEND.range || d === 0) continue;
    if (hot) {
      // The firer is the Hush closest to the line the shot came in along.
      const speed = Math.hypot(s.vx, s.vy) || 1, firer = firedBy(f, s, -s.vx / speed, -s.vy / speed);
      const ux = firer ? firer.x - s.x : -s.vx, uy = firer ? firer.y - s.y : -s.vy, k = (speed * 1.5) / (Math.hypot(ux, uy) || 1);
      power(f).bolts.push({ kind: 'back', x: s.x, y: s.y, vx: ux * k, vy: uy * k, life: 2, damage: BEND.back, pierce: false, hit: [] });
      zap(f, 'deflector', ship, s);
      f.shots.splice(i, 1);
    } else {
      s.vx += ((s.x - ship.x) / d) * BEND.pull * dt;
      s.vy += ((s.y - ship.y) / d) * BEND.pull * dt;
    }
  }
}

function firedBy(f: Flight, from: Point, ux: number, uy: number): Foe | null {
  let best: Foe | null = null, off = Infinity;
  for (const foe of f.foes) {
    if (dead(foe)) continue;
    const dx = foe.x - from.x, dy = foe.y - from.y;
    const miss = dx * ux + dy * uy > 0 ? Math.abs(dx * uy - dy * ux) : Infinity;
    if (miss < off) { best = foe; off = miss; }
  }
  return best;
}
