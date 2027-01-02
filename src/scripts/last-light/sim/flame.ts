// The flame: a cone from the lowest engine, straight back along the ship. It hurts what it touches, as a bonus.
// Crates and lanterns only need the ship close by: nothing asks the player to aim the engine. This file also knows what it must do before a Gate opens.
import { CELL } from './build';
import { centerOfMass } from './damage';
import { groundAt } from './ground';
import { PART } from './parts';
import { stream } from './rng';
import type { Flight, Input, ShipStats, Thing } from './types';

export const FLAME_DPS = 30;
const LENGTH = 70, MOUTH = 8, SPREAD = 0.25;
const THAW = 0.5, LIGHT = 0.8;
/** How close the ship has to be to open a crate or light a lantern. The view draws it. */
export const NEARBY = { crate: 85, lantern: 105 };
/** Half the height of a crate, and the height of a lantern's post. */
export const CRATE = 9, POST = 18;

export const flameReach = (_f: Flight) => LENGTH;
export const flameWidth = (along: number) => MOUTH + SPREAD * along;
export const flameDps = (f: Flight) => FLAME_DPS * f.stats.plumeX * (f.flameX ?? 1);

// Nozzle places, from the centre of mass, upright: x, y pairs. Stats are new whenever a part breaks.
const cache = new WeakMap<ShipStats, number[]>();
export function nozzles(f: Flight): number[] {
  let out = cache.get(f.stats);
  if (out) return out;
  const com = centerOfMass(f), engines = f.build.parts.filter((p) => PART[p.part].class === 'engine');
  const working = engines.filter((p) => !p.broken), use = working.length ? working : engines;
  const low = Math.min(...use.map((p) => p.row));
  out = use.filter((p) => p.row === low).flatMap((p) => [(p.col + PART[p.part].w / 2 - com.x) * CELL, (com.y - p.row) * CELL]);
  cache.set(f.stats, out);
  return out;
}

/** Whether a circle of radius r at (x, y) is in the flame right now. */
export function inFlame(f: Flight, x: number, y: number, r = 0): boolean {
  const s = f.ship;
  if (!s.thrusting || s.landed !== null || f.rewind > 0) return false;
  const c = Math.cos(s.angle), n = Math.sin(s.angle), at = nozzles(f), reach = flameReach(f);
  for (let i = 0; i < at.length; i += 2) {
    const dx = x - (s.x + at[i] * c - at[i + 1] * n), dy = y - (s.y + at[i] * n + at[i + 1] * c);
    const along = dy * c - dx * n, across = dx * c + dy * n;
    if (along >= -r && along <= reach + r && Math.abs(across) <= flameWidth(Math.max(0, along)) + r) return true;
  }
  return false;
}

/** Crates on open ground and lanterns on hills, all away from the pads. */
function place(f: Flight): void {
  const { spec, ground } = f, rand = stream(spec.seed, 'things');
  const first = spec.act === 0 && spec.layer === 0;
  const crates = spec.kind === 'salvage' ? 5 : spec.kind === 'rescue' && !first ? Math.floor(rand() * 3) : 0;
  const from = f.pads[0].x, to = f.pads[f.pads.length - 1].x;
  const clear = (x: number, gap: number) => f.pads.every((p) => Math.abs(x - p.x) > p.half + (p.range ?? 0) + gap)
    && f.things.every((t) => Math.abs(x - t.x) > 60);
  const add = (kind: Thing['kind'], x: number) => {
    const id = f.things.length;
    f.things.push({ id, kind, x, y: groundAt(ground, x) - (kind === 'crate' ? CRATE : POST), heat: 0, done: false, ...(kind === 'crate' && { pays: 10 + Math.floor(rand() * 11) }) });
  };

  if (spec.kind === 'beacon') for (let i = 0; i < 3; i++) {
    // The highest clear ground in this third of the route.
    const a = from + ((to - from) * i) / 3, b = from + ((to - from) * (i + 1)) / 3;
    let best = -1, top = Infinity;
    for (const gap of [40, 12]) {
      for (let x = a; x <= b; x += 6) if (clear(x, gap) && groundAt(ground, x) < top) { top = groundAt(ground, x); best = x; }
      if (best >= 0) break;
    }
    add('lantern', best >= 0 ? best : (a + b) / 2);
  }

  for (let i = 0; i < crates; i++) {
    // Flat enough to sit on, with no wall right beside it. Looser if the map is all walls.
    for (let tries = 0; tries < 400; tries++) {
      const x = 60 + rand() * (f.width - 120), y = groundAt(ground, x), loose = tries > 200;
      const flat = Math.abs(groundAt(ground, x - 10) - groundAt(ground, x + 10)) < (loose ? 30 : 10);
      const open = groundAt(ground, x - 45) > y - 45 && groundAt(ground, x + 45) > y - 45;
      if (!clear(x, loose ? 8 : 30) || (tries < 380 && (!flat || (!loose && !open)))) continue;
      add('crate', x);
      break;
    }
  }
}

const hunts = (f: Flight) => f.spec.kind === 'hunt' || f.spec.kind === 'boss';

/** Keeps the Gate and its reason up to date. Says 'gate-open' when a shut Gate opens. */
export function updateGate(f: Flight): void {
  const lamps = f.spec.kind === 'beacon';
  if (!lamps && !hunts(f)) return;
  let left = 0;
  if (lamps) { for (const t of f.things) if (t.kind === 'lantern' && !t.done) left++; }
  else for (const foe of f.foes) if (foe.marked && foe.hp > 0) left++;
  if (left === f.gateLeft) return;
  const was = f.gateLeft;
  f.gateLeft = left;
  f.gateOpen = left === 0;
  f.need = !left ? '' : lamps ? `Light the lanterns: ${3 - left} of 3` : `Bring down the marked Hush: ${left} left`;
  if (!left && was) f.events.push({ type: 'gate-open' });
}

export function setup(f: Flight): void {
  place(f);
  updateGate(f);
}

export function system(f: Flight, _input: Input, dt: number): void {
  for (const t of f.things) {
    if (t.done || f.ship.landed === 0 || Math.hypot(f.ship.x - t.x, f.ship.y - t.y) > NEARBY[t.kind]) continue;
    t.heat += t.kind === 'crate' ? (dt / THAW) * (f.thawX ?? 1) : (dt / LIGHT) * (f.lanternX ?? 1);
    if (t.heat < 1 - 1e-9) continue;
    t.heat = 1;
    t.done = true;
    f.events.push({ type: t.kind === 'crate' ? 'thaw' : 'lantern', thing: t.id });
    if (t.kind !== 'crate') continue;
    const amount = Math.round((t.pays ?? 10) * f.stats.scrapX);
    f.scrap += amount;
    f.events.push({ type: 'scrap', amount, x: t.x, y: t.y });
  }
  updateGate(f);
}
