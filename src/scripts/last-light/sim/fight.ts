// What makes a fight go on: kills drop sparks, chain and heat the boiler until it blows, and someone always comes.
import { copies } from './behaviors/power';
import { groundAt } from './ground';
import { CEILING, DT } from './physics';
import { stream } from './rng';
import type { Flight, Foe, Input, Pad } from './types';

export const CHAIN = 4, BOIL = 6;
const HEAT = { kill: 0.055, chain: 0.006, miss: 0.05, S: 0.3, A: 0.12, cool: 0.012 };
const SPARK = { fuel: 2, pull: 170, near: 16, speed: 420, fall: 45, life: 9 };
const MISS = 30;
/** Seconds without a Hush near before a pack comes, and the most packs one flight gets. */
const QUIET = { cadet: 3, pilot: 2, ace: 1.4 }, PACKS = 9, NEAR = 330;

/** Called once for every Hush the player ends, however it ended. */
export function killed(f: Flight, foe: Foe): void {
  f.kills++;
  f.chain = f.chainT > 0 ? f.chain + 1 : 1;
  f.chainT = CHAIN;
  f.bestChain = Math.max(f.bestChain, f.chain);
  const dash = !!f.dashing;
  warm(f, (HEAT.kill + Math.min(10, f.chain) * HEAT.chain) * (dash ? 1.5 : 1) * (1 + 0.5 * copies(f, 'furnace')));
  f.events.push({ type: 'foe-dead', foe: foe.id, kind: foe.kind, x: foe.x, y: foe.y, chain: f.chain, dash });
  // Small ones leave one spark, big ones a shower. Every third kill of a chain adds another.
  const n = 1 + Math.floor((foe.max ?? 10) / 16) + Number(f.chain % 3 === 0);
  for (let i = 0; i < Math.min(6, n); i++) {
    const a = foe.id * 2.4 + i * 2.1;
    f.sparks.push({ x: foe.x, y: foe.y, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60 - 30, life: SPARK.life, fuel: SPARK.fuel, scrap: i === 0 && (foe.kind !== 'gnat' || f.kills % 3 === 0) ? 1 : 0, pulled: false });
  }
}

function warm(f: Flight, heat: number): void {
  if (f.boil > 0) { f.boil = Math.min(BOIL, f.boil + heat * 2); return; } // kills keep it going
  f.heat = Math.min(1, f.heat + heat);
  if (f.heat < 1) return;
  boilOver(f);
}
/** Overdrive, from a full boiler or the Red Button. */
export function boilOver(f: Flight): void {
  f.heat = 0;
  if (f.boil <= 0) f.events.push({ type: 'boil', on: true });
  f.boil = BOIL;
}

const grazed = new WeakMap<Flight, WeakSet<object>>();
/** A shot that came close and did not hit. Each counts once. */
function misses(f: Flight): void {
  if (f.ship.landed !== null || f.ship.safe > 0) return;
  let seen = grazed.get(f);
  for (const s of f.shots) {
    if (s.mine || Math.hypot(s.x - f.ship.x, s.y - f.ship.y) > MISS || seen?.has(s)) continue;
    // Only once it is on its way out.
    if ((s.x - f.ship.x) * s.vx + (s.y - f.ship.y) * s.vy < 0) continue;
    if (!seen) grazed.set(f, (seen = new WeakSet()));
    seen.add(s);
    warm(f, HEAT.miss);
    f.events.push({ type: 'near-miss', x: s.x, y: s.y });
  }
}

function sparks(f: Flight, dt: number): void {
  const { ship } = f, reach = SPARK.pull * (f.boil > 0 || copies(f, 'magnet') ? 2 : 1);
  for (let i = f.sparks.length - 1; i >= 0; i--) {
    const s = f.sparks[i], dx = ship.x - s.x, dy = ship.y - s.y, d = Math.hypot(dx, dy) || 1;
    s.life -= dt;
    if (!s.pulled && d < reach && s.life < SPARK.life - 0.3) s.pulled = true;
    if (s.pulled) {
      const k = 1 - Math.exp(-7 * dt);
      s.vx += ((dx / d) * SPARK.speed - s.vx) * k;
      s.vy += ((dy / d) * SPARK.speed - s.vy) * k;
    } else {
      const k = Math.exp(-2.5 * dt);
      s.vx *= k; s.vy = SPARK.fall + (s.vy - SPARK.fall) * k;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (!s.pulled) s.y = Math.min(s.y, groundAt(f.ground, s.x) - 5);
    if (s.pulled && d < SPARK.near) {
      ship.fuel = Math.min(f.stats.maxFuel, ship.fuel + s.fuel);
      f.scrap += s.scrap;
      f.events.push({ type: 'spark', x: s.x, y: s.y });
    } else if (s.life > 0) continue;
    f.sparks.splice(i, 1);
  }
}

type Send = (f: Flight, kind: string, x: number, y: number) => void;
let send: Send = () => {};
/** foes/index.ts hands over how a Hush is made, so the two files need not import each other. */
export const sender = (fn: Send) => { send = fn; };

/** What may come, by act. The first flight of a run only gets the small ones. */
const KINDS = [['needle', 'needle', 'moth'], ['needle', 'needle', 'needle', 'moth'], ['needle', 'needle', 'needle', 'moth']];
/** A pack arrives from just out of sight: usually ahead, now and then behind. */
function pack(f: Flight): void {
  const { spec, ship } = f, rand = stream(spec.seed, `pack:${f.sent}`), first = spec.act === 0 && spec.layer === 0 && spec.kind === 'rescue';
  f.sent++;
  const gate = f.pads[f.pads.length - 1], way = Math.sign(gate.x - ship.x) || 1, side = rand() < 0.78 ? way : -way;
  let x = ship.x + side * (350 + rand() * 60);
  if (x < 40 || x > f.width - 40) x = ship.x - side * 360;
  x = Math.max(20, Math.min(f.width - 20, x));
  const y = Math.max(CEILING + 20, Math.min(groundAt(f.ground, x) - 50, ship.y - 70 + rand() * 90));
  const n = Math.min(10, (first ? 3 : 4) + Math.floor(rand() * 2) + spec.act * 2 + Math.floor(f.sent / 3));
  for (let i = 0; i < n; i++) send(f, 'gnat', x + (rand() - 0.5) * 70, y + (rand() - 0.5) * 60);
  const big = first ? 0 : Number(f.sent % 2 === 0) + Number(spec.layer > 0) + Number(spec.act > 0);
  for (let i = 0; i < big; i++) send(f, KINDS[spec.act][Math.floor(rand() * KINDS[spec.act].length)], x - side * 30, y - 20 - i * 35);
  f.events.push({ type: 'pack', x, y });
}

/** The Dark throws gnats out ahead of itself when it is close. */
const SPIT = { gap: 330, every: 1.6, most: 9 };
function spit(f: Flight): void {
  const gap = f.ship.x - f.darkX;
  if (f.darkX <= 0 || gap > SPIT.gap || gap < 0) return;
  const was = Math.floor((f.darkTime - DT) / SPIT.every), now = Math.floor(f.darkTime / SPIT.every);
  if (was === now || f.foes.filter((e) => e.kind === 'gnat' && e.mode !== 'dead').length >= SPIT.most) return;
  const y = Math.min(groundAt(f.ground, f.darkX) - 30, f.ship.y + Math.sin(now * 2.3) * 90);
  for (let i = 0; i < 2; i++) send(f, 'gnat', Math.max(5, f.darkX - 8), Math.max(CEILING, y + i * 22));
}

export function setup(_f: Flight): void {}

/** A good landing warms the boiler, but not twice on one pad in 15 s. Called from flight.ts. */
export function landed(f: Flight, pad: Pad, grade: 'S' | 'A' | 'B'): void {
  if (grade !== 'B' && f.time - (pad.heatAt ?? -99) > 15) warm(f, HEAT[grade]);
  pad.heatAt = f.time;
}

export function system(f: Flight, _input: Input, dt: number): void {
  if (f.chainT > 0 && (f.chainT -= dt) <= 0) { f.chainT = 0; f.chain = 0; }
  if (f.boil > 0) { if ((f.boil -= dt) <= 0) { f.boil = 0; f.events.push({ type: 'boil', on: false }); } }
  else if (f.chainT === 0) f.heat = Math.max(0, f.heat - HEAT.cool * dt);
  misses(f);
  sparks(f, dt);
  spit(f);

  // Nobody sits waiting on the start pad, and nobody is jumped while someone climbs aboard.
  const { ship } = f;
  if (ship.landed !== null || f.sent >= PACKS + f.spec.act * 3) return;
  let near = false;
  for (const e of f.foes) if (e.mode !== 'dead' && e.kind !== 'mine' && Math.hypot(e.x - ship.x, e.y - ship.y) < NEAR) { near = true; break; }
  f.quiet = near ? 0 : f.quiet + dt;
  if (f.quiet < (f.sent ? QUIET[f.spec.difficulty] : 1.2)) return;
  f.quiet = 0;
  pack(f);
}
