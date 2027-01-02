// The Hush: who appears (section 7's budget), what they do each step, fire and frost on them, and their shots.
import { hurtShip } from '../damage';
import { sender } from '../fight';
import { groundAt } from '../ground';
import { stream } from '../rng';
import type { Flight, Foe, Input, Shot } from '../types';
import { choir } from './choir';
import { clockhand } from './clockhand';
import { die, type FoeDef, gone, make, hullRadius, hurtFoe, shipDistance } from './common';
import { echo } from './echo';
import { gnat } from './gnat';
import { lamplighter } from './lamplighter';
import { lasthour, numeral } from './lasthour';
import { leech } from './leech';
import { mine, pop } from './mine';
import { moth } from './moth';
import { needle } from './needle';
import { ray } from './ray';
import { snuffer } from './snuffer';
import { spitter } from './spitter';
import { coil, COILS, undertow } from './undertow';

export { BOSSES, hurtFoe, liveFoes, SPAWN_CLEAR } from './common';

export const FOES: Record<string, FoeDef> = { gnat, needle, spitter, moth, mine, snuffer, leech, ray, choir, echo, clockhand, lamplighter, undertow, coil, lasthour, numeral };
const BOSS = [lamplighter, undertow, lasthour];
export const sizeOf = (foe: Foe) => (Object.hasOwn(FOES, foe.kind) ? FOES[foe.kind].r : 10) * (foe.crown ? 1.5 : 1);

const SIZE = { cadet: 0.6, pilot: 1 };
/** How much tougher each act's Hush are: the ship gets about this much stronger. */
const TOUGH = [1.35, 4, 10], CROWN = 4;
/** The most of one kind in a flight, so no budget is spent on a wall of it. */
const MOST: Record<string, number> = { needle: 4, spitter: 3, moth: 5, mine: 6, snuffer: 4, leech: 3, ray: 2, choir: 1, echo: 1, clockhand: 2 };
const ORB = 4;

function add(f: Flight, def: FoeDef, rand: () => number, at?: Foe): Foe | null {
  const foe = at ?? def.spawn(f, rand);
  if (!foe) return null;
  const { spec, gear } = f, boss = spec.kind === 'boss' && def.cost === 99;
  foe.id = f.foes.reduce((most, e) => Math.max(most, e.id), 0) + 1;
  // A boss's own health is already its act's.
  foe.hp = foe.max = def.hp * (boss ? [1.3, 1, 1.25][spec.act] : TOUGH[spec.act] * (1 + spec.layer * 0.12)) * (spec.difficulty === 'cadet' ? 0.75 : 1)
    * (gear.foeHealthX ?? 1) * (spec.hour >= 2 ? 1.2 : 1) * (spec.hour >= 11 ? 1.25 : 1);
  f.foes.push(foe);
  return foe;
}

/** Packs, what the Dark throws, and what a boss calls. */
sender((f, kind, x, y) => { add(f, FOES[kind], () => 0, { ...make(kind, x, y), home: { x, y } }); });

function populate(f: Flight): void {
  const { spec } = f, rand = stream(spec.seed, 'foes');
  if (spec.kind === 'engine') return;
  if (spec.kind === 'boss') {
    const boss = add(f, BOSS[spec.act], rand)!;
    boss.marked = true;
    const [def, n] = spec.act === 1 ? [coil, COILS] as const : [numeral, 12] as const;
    if (spec.act) for (let i = 0; i < n; i++) add(f, def, rand, { ...make(def.kind, boss.x, boss.y), of: boss.id, n: i, a: 2 + i });
    return;
  }
  // The first flight of a run: two moths, and the packs.
  if (spec.act === 0 && spec.layer === 0 && spec.kind === 'rescue') { add(f, moth, rand); add(f, moth, rand); return; }
  let left = Math.round((5 + spec.act * 5 + spec.layer * 1.5) * (spec.kind === 'hunt' ? 2 : 1) * SIZE[spec.difficulty] * (spec.layer === 0 ? 0.6 : 1));
  const pool = Object.values(FOES).filter((d) => d.act <= spec.act && MOST[d.kind] && (d !== spitter || spec.act + spec.layer > 1)), twice = spec.kind === 'hunt' ? 2 : 1;
  const count: Record<string, number> = {};
  while (pool.length) {
    const i = Math.floor(rand() * pool.length), def = pool[i];
    if (def.cost > left || (count[def.kind] ?? 0) >= MOST[def.kind] * twice || !add(f, def, rand)) { pool.splice(i, 1); continue; }
    count[def.kind] = (count[def.kind] ?? 0) + 1;
    left -= def.cost;
  }
  // Crowned Hush: tough, and worth stars.
  if (spec.layer === 0 && spec.act === 0) return;
  const crowns = f.foes.filter((e) => ['needle', 'moth', 'spitter', 'snuffer', 'ray'].includes(e.kind));
  for (let n = spec.hour >= 5 ? 2 : 1; n > 0; n--) {
    const foe = crowns.length ? crowns.splice(Math.floor(rand() * crowns.length), 1)[0] : add(f, needle, rand);
    if (foe) { foe.crown = true; foe.hp = foe.max = foe.max! * CROWN; }
  }
}

/** Gold marks on 2 to 4 that can be killed. A mine can kill itself, so it is never marked. */
function mark(f: Flight): void {
  const rand = stream(f.spec.seed, 'marks');
  const killable = f.foes.filter((e) => e.kind !== 'mine');
  while (killable.length < 2 && add(f, moth, rand)) killable.push(f.foes[f.foes.length - 1]);
  for (let n = 4; n > 0 && killable.length; n--) killable.splice(Math.floor(rand() * killable.length), 1)[0].marked = true;
}

export function setup(f: Flight): void {
  populate(f);
  if (f.spec.kind === 'hunt') mark(f);
}

/** An orb stops at the ground or in the ship. */
function spent(f: Flight, s: Shot): boolean {
  if (s.life <= 0 || s.y >= groundAt(f.ground, s.x)) return true;
  // A ship that is dashing or just hit lets it through.
  return shipDistance(f, s.x, s.y) < ORB + hullRadius(f) * 0.8 && hurtShip(f, s.x, s.y, 'You flew into that one');
}

/** How fast time goes for this Hush. */
function pace(f: Flight, foe: Foe): number {
  if (foe.stun) return 0;
  let k = foe.slowed ? 0.5 : 1;
  if (f.cards.molasses && shipDistance(f, foe.x, foe.y) < 190) k *= 1 - 0.15 * f.cards.molasses;
  return foe.kind === 'coil' || foe.kind === 'numeral' ? 1 : foe.of || foe.marked && f.spec.kind === 'boss' ? Math.max(0.7, k) : k;
}
const WARN = { usual: 1, cinder: 0.77, hour: 1.2 };

export function system(f: Flight, _input: Input, dt: number): void {
  const warn = (f.gear.coPilot === 'cinder' ? WARN.cinder : 1) * (f.spec.hour >= 8 ? WARN.hour : 1);
  for (let i = 0; i < f.foes.length; i++) {
    const foe = f.foes[i];
    if (foe.mode === 'dead') {
      foe.t += dt;
      if (foe.kind === 'mine' && !foe.b) pop(f, foe);
      if (gone(foe) && foe.reaped) f.foes.splice(i--, 1);
      continue;
    }
    if (foe.burn) {
      if (!f.cards.summer) foe.burn = Math.max(0, foe.burn - dt);
      hurtFoe(f, foe, (foe.burnBy ?? 0) * dt, true);
    }
    if (foe.hp <= 0) { die(f, foe); continue; }
    if (f.frozen > 0) continue;
    const way = dt * pace(f, foe) * (foe.mode === 'tell' ? warn : 1);
    if (foe.stun) foe.stun = Math.max(0, foe.stun - dt);
    if (foe.slowed) foe.slowed = Math.max(0, foe.slowed - dt);
    if (way <= 0) continue;
    foe.t += way;
    // Targets that tests put here have no def.
    if (Object.hasOwn(FOES, foe.kind)) FOES[foe.kind].step(f, foe, way);
  }
  if (f.frozen > 0) return;
  for (let i = f.shots.length - 1; i >= 0; i--) {
    const s = f.shots[i];
    s.life -= dt;
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (spent(f, s)) f.shots.splice(i, 1);
  }
}
