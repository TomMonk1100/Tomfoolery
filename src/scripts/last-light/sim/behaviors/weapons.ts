// The weapons fire on their own. Numbers are from Appendix B.
import { FOES, hurtFoe } from '../foes';
import { groundAt } from '../ground';
import type { Flight, Foe, Point } from '../types';
import { copies, draw, paired, power, zap } from './power';

const TAU = Math.PI * 2;
const ARC = { damage: 6, every: 1.2, range: 120 };
const RIVET = { damage: 18, every: 1.5, speed: 260, sight: 300, life: 2 };
const BEE = { radius: 34, damage: 4, block: 6, sting: 0.6, spin: 3 };
const TESLA = { damage: 10, every: 2, range: 150, jump: 90, jumps: 2, more: 3 };
const BELL = { damage: 25, range: 130, gap: 0.3 };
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
  const t = power(f).timers, wait = (t[slot] ?? 0) - dt;
  t[slot] = Math.max(0, wait);
  if (wait > 0) return;
  const foe = nearest(f, f.ship, ARC.range * (paired(f, 'night') ? 2 : 1));
  if (!foe) return;
  zap(f, 'arc', f.ship, foe);
  hurtFoe(f, foe, ARC.damage);
  t[slot] = hot ? ARC.every / 2 : ARC.every;
}

/** Fires level with the ship, to the side it is travelling: it is aimed by flying. */
export function rivet(f: Flight, hot: boolean, slot: number, dt: number): void {
  const p = power(f), t = p.timers, wait = (t[slot] ?? 0) - dt;
  t[slot] = Math.max(0, wait);
  if (wait > 0 || f.ship.landed !== null || !nearest(f, f.ship, RIVET.sight)) return;
  const { x, y, vx, angle } = f.ship, side = vx < -5 ? -1 : 1;
  p.bolts.push({ x, y, vx: Math.cos(angle) * RIVET.speed * side, vy: Math.sin(angle) * RIVET.speed * side, life: RIVET.life, damage: RIVET.damage, pierce: hot, hit: [] });
  t[slot] = RIVET.every;
}

/** Rivets and returned shots fly on, whatever has happened to the part that sent them. */
export function flyBolts(f: Flight, dt: number): void {
  const { bolts } = power(f);
  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i];
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    let spent = b.life <= 0 || b.x < 0 || b.x > f.width || b.y > groundAt(f.ground, b.x);
    if (!spent) for (const foe of f.foes) {
      if (dead(foe) || Math.hypot(foe.x - b.x, foe.y - b.y) > size(foe) + 4 || b.hit.includes(foe.id)) continue;
      b.hit.push(foe.id);
      hurtFoe(f, foe, b.damage);
      if (!b.pierce) { spent = true; break; }
    }
    if (spent) bolts.splice(i, 1);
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
      hurtFoe(f, foe, BEE.damage);
      p.beeSting[i] = BEE.sting;
      draw(f, 'block', x, y, 6, 0, 0.2);
      break;
    }
  }
}
const isBees = (b: string) => b === 'bees' || b === 'bees+';

export function tesla(f: Flight, hot: boolean, slot: number, dt: number): void {
  const t = power(f).timers, wait = (t[slot] ?? 0) - dt;
  t[slot] = Math.max(0, wait);
  if (wait > 0) return;
  let foe = nearest(f, f.ship, TESLA.range);
  if (!foe) return;
  const done: number[] = [];
  let from: Point = f.ship;
  for (let i = 0; foe && i <= TESLA.jumps + (hot ? TESLA.more : 0); i++) {
    done.push(foe.id);
    const at = { x: foe.x, y: foe.y };
    zap(f, 'tesla', from, at);
    hurtFoe(f, foe, TESLA.damage);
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
    for (const foe of f.foes) if (Math.hypot(foe.x - f.ship.x, foe.y - f.ship.y) <= BELL.range) hurtFoe(f, foe, BELL.damage);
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
      power(f).bolts.push({ x: s.x, y: s.y, vx: ux * k, vy: uy * k, life: 2, damage: BEND.back, pierce: false, hit: [] });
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
