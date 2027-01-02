// What makes a fight go on: kills chain and drop sparks, sparks fill the overdrive bar, and someone always comes.
import { gainShield } from './damage';
import { groundAt } from './ground';
import { CEILING, DT } from './physics';
import { might, nearest, zap } from './powers';
import { stream } from './rng';
import type { Flight, Foe, Input, Pad } from './types';

export const CHAIN = 4, BOIL = 6;
/** What fills the overdrive bar: sparks, a shot that just missed, and a good landing. */
const HEAT = { spark: 0.036, miss: 0.07, S: 0.3, A: 0.12, cool: 0.004 };
const SPARK = { pull: 170, near: 18, speed: 440, fall: 45, life: 9 };
const MISS = 32, CROWN = 3;
/** Seconds without a Hush near before a pack comes, and the most packs one flight gets. */
const QUIET = { cadet: 3, pilot: 1.7 }, PACKS = 9, NEAR = 330;

const boilTime = (f: Flight) => BOIL + 2 * (f.cards.furnace ?? 0);

/** Called once for every Hush the player ends, however it ended. */
export function killed(f: Flight, foe: Foe): void {
  f.kills++;
  f.chain = f.chainT > 0 ? f.chain + 1 : 1;
  f.chainT = CHAIN;
  f.bestChain = Math.max(f.bestChain, f.chain);
  const dash = !!f.dashing;
  f.events.push({ type: 'foe-dead', foe: foe.id, kind: foe.kind, x: foe.x, y: foe.y, chain: f.chain, dash });
  // Small ones leave one spark, big ones a shower. Every third kill of a chain adds another, and the edge doubles them all.
  const big = foe.crown || foe.marked, n = Math.min(big ? 8 : 4, (foe.kind === 'gnat' ? 1 : 2) + Number(f.chain % 3 === 0) + Number(dash) + (big ? 5 : 0)) * (f.edge ? 2 : 1);
  for (let i = 0; i < n; i++) {
    const a = foe.id * 2.4 + i * 2.1, out = 60 + 12 * i;
    f.sparks.push({ x: foe.x, y: foe.y, vx: Math.cos(a) * out, vy: Math.sin(a) * out - 30, life: SPARK.life, scrap: i === 0 && (foe.kind !== 'gnat' || f.kills % 3 === 0) ? 1 : 0, pulled: false });
  }
  if (foe.crown) { f.stars += CROWN; f.events.push({ type: 'star', x: foe.x, y: foe.y, worth: CROWN }); }
  if (foe.marked && f.spec.kind === 'boss') {
    // The rest go with it.
    for (const e of f.foes) if (e !== foe && e.mode !== 'dead') e.hp = 0;
    f.shots.length = 0;
    f.events.push({ type: 'boss', what: 'dead' });
  }
}

function warm(f: Flight, heat: number): void {
  heat *= f.gear.coPilot === 'moss' ? 1.2 : 1;
  if (f.boil > 0) { f.boil = Math.min(boilTime(f), f.boil + heat * 2); return; } // kills keep it going
  f.heat = Math.min(1, f.heat + heat);
  if (f.heat < 1) return;
  f.heat = 0;
  f.boil = boilTime(f);
  if (f.cards.hearth) gainShield(f);
  f.events.push({ type: 'boil', on: true });
}

const grazed = new WeakMap<Flight, WeakSet<object>>();
/** A shot that came close and did not hit. Each counts once. */
function misses(f: Flight): void {
  if (f.ship.landed !== null || f.ship.safe > 0) return;
  let seen = grazed.get(f);
  for (const s of f.shots) {
    if (Math.hypot(s.x - f.ship.x, s.y - f.ship.y) > MISS || seen?.has(s)) continue;
    // Only once it is on its way out.
    if ((s.x - f.ship.x) * s.vx + (s.y - f.ship.y) * s.vy < 0) continue;
    if (!seen) grazed.set(f, (seen = new WeakSet()));
    seen.add(s);
    warm(f, HEAT.miss);
    f.events.push({ type: 'near-miss', x: s.x, y: s.y });
    const sign = f.cards.sign ?? 0, foe = sign ? nearest(f, f.ship, 420) : null;
    if (foe) zap(f, f.ship, foe, 34 * (0.5 + 0.5 * sign) * might(f));
  }
}

function sparks(f: Flight, dt: number): void {
  const { ship } = f, reach = SPARK.pull * (f.boil > 0 ? 2 : 1);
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
      warm(f, HEAT.spark);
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
export const sendTo: Send = (f, kind, x, y) => send(f, kind, x, y);

/** What may come, by act. The first flight of a run only gets the small ones. */
const KINDS = [['needle', 'needle', 'spitter', 'moth'], ['needle', 'spitter', 'needle', 'moth'], ['needle', 'spitter']];
/** A pack arrives from just out of sight: usually ahead, now and then behind. */
function pack(f: Flight): void {
  const { spec, ship } = f, rand = stream(spec.seed, `pack:${f.sent}`), first = spec.act === 0 && spec.layer === 0 && spec.kind === 'rescue';
  f.sent++;
  const gate = f.pads[f.pads.length - 1], way = Math.sign(gate.x - ship.x) || 1, side = rand() < 0.78 ? way : -way;
  let x = ship.x + side * (350 + rand() * 60);
  if (x < 40 || x > f.width - 40) x = ship.x - side * 360;
  x = Math.max(20, Math.min(f.width - 20, x));
  const y = Math.max(CEILING + 20, Math.min(groundAt(f.ground, x) - 50, ship.y - 70 + rand() * 90));
  const n = Math.min(13, (first ? 3 : 5) + Math.floor(rand() * 2) + spec.act * 2 + Math.floor(f.sent / 3) + (spec.hour >= 3 ? 2 : 0));
  for (let i = 0; i < n; i++) send(f, 'gnat', x + (rand() - 0.5) * 70, y + (rand() - 0.5) * 60);
  const kinds = spec.act === 0 && spec.layer < 2 ? ['needle', 'needle', 'moth'] : KINDS[spec.act]; // nobody shoots at you in the first two stops
  const big = first ? 0 : Number(f.sent % 2 === 0) + Number(spec.layer > 0) + spec.act;
  for (let i = 0; i < big; i++) send(f, kinds[Math.floor(rand() * kinds.length)], x - side * 30, y - 20 - i * 35);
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
  for (let i = 0; i < 3; i++) send(f, 'gnat', Math.max(5, f.darkX - 8), Math.max(CEILING, y + i * 22));
}

export function setup(_f: Flight): void {}

/** A good landing fills the bar, but not twice on one pad in 15 s. Called from flight.ts. */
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
  const { ship, spec } = f;
  if (spec.kind === 'boss' || spec.kind === 'engine') return;
  spit(f);

  // Nobody sits waiting on the start pad, and nobody is jumped while someone climbs aboard.
  const vigil = spec.kind === 'vigil' && !f.gateOpen;
  if (ship.landed !== null || f.sent >= (PACKS + spec.act * 3) * (vigil ? 2 : 1)) return;
  let near = 0;
  for (const e of f.foes) if (e.mode !== 'dead' && e.kind !== 'mine' && Math.hypot(e.x - ship.x, e.y - ship.y) < NEAR) near++;
  f.quiet = near > (spec.act + spec.layer === 0 ? 0 : 1 + spec.act + Number(vigil || f.edge)) ? 0 : f.quiet + dt;
  if (f.quiet < (f.sent ? QUIET[spec.difficulty] : 1.2)) return;
  f.quiet = 0;
  pack(f);
}
