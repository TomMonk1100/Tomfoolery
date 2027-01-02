// The Hush: who appears (section 7's budget), what they do each step, what the flame does to them, and their shots.
import { hurtShip } from '../damage';
import { flameDps, inFlame } from '../flame';
import { sender } from '../fight';
import { groundAt } from '../ground';
import { stream } from '../rng';
import type { Flight, Foe, Input, Shot } from '../types';
import { choir } from './choir';
import { clockhand } from './clockhand';
import { die, type FoeDef, gone, make, hullRadius, hurtFoe, shipDistance } from './common';
import { echo } from './echo';
import { gnat } from './gnat';
import { leech } from './leech';
import { mine, pop } from './mine';
import { moth } from './moth';
import { needle } from './needle';
import { INK_R, ray } from './ray';
import { snuffer } from './snuffer';

export { hurtFoe, liveFoes, SPAWN_CLEAR } from './common';

export const FOES: Record<string, FoeDef> = { gnat, needle, moth, mine, snuffer, leech, ray, choir, echo, clockhand };

const SIZE = { cadet: 0.6, pilot: 1, ace: 1.3 };
/** The most of one kind in a flight, so no budget is spent on a wall of it. */
const MOST: Record<string, number> = { gnat: 0, needle: 4, moth: 5, mine: 6, snuffer: 4, leech: 3, ray: 2, choir: 1, echo: 1, clockhand: 2 };
const ORB = 4;

const hunting = (f: Flight) => f.spec.kind === 'hunt' || f.spec.kind === 'boss';

function add(f: Flight, def: FoeDef, rand: () => number, at?: Foe): boolean {
  const foe = at ?? def.spawn(f, rand);
  if (!foe) return false;
  const { spec, gear } = f;
  foe.id = f.foes.reduce((most, e) => Math.max(most, e.id), 0) + 1;
  foe.hp = foe.max = def.hp * (1 + spec.act * 0.8 + spec.layer * 0.1) * (spec.kind === 'boss' ? 1.4 : 1) * (gear.foeHealthX ?? 1) * (spec.deeper >= 2 ? 1.2 : 1);
  f.foes.push(foe);
  return true;
}

/** Packs, and what the Dark throws. */
sender((f, kind, x, y) => { add(f, FOES[kind], () => 0, { ...make(kind, x, y), home: { x, y } }); });

function populate(f: Flight): void {
  const { spec } = f, rand = stream(spec.seed, 'foes');
  // The first flight of a run: two moths, and the packs.
  if (spec.act === 0 && spec.layer === 0 && spec.kind === 'rescue') { add(f, moth, rand); add(f, moth, rand); return; }
  // Until W11 builds the bosses, a boss stands in as a big hunt, so that an act can be finished.
  const times = spec.kind === 'boss' ? 3 : spec.kind === 'hunt' ? 2 : 1;
  let left = Math.round((5 + spec.act * 4 + spec.layer * 1.5) * times * SIZE[spec.difficulty] * (spec.layer === 0 ? 0.6 : 1));
  const pool = Object.values(FOES).filter((d) => d.act <= spec.act && MOST[d.kind]);
  const count: Record<string, number> = {};
  while (pool.length) {
    const i = Math.floor(rand() * pool.length), def = pool[i];
    if (def.cost > left || (count[def.kind] ?? 0) >= MOST[def.kind] * (times > 1 ? 2 : 1) || !add(f, def, rand)) { pool.splice(i, 1); continue; }
    count[def.kind] = (count[def.kind] ?? 0) + 1;
    left -= def.cost;
  }
}

/** Gold marks on 2 to 4 that can be killed (5 for a boss). A mine can kill itself, so it is never marked. */
function mark(f: Flight): void {
  const rand = stream(f.spec.seed, 'marks');
  const killable = f.foes.filter((e) => e.kind !== 'mine');
  while (killable.length < 2 && add(f, moth, rand)) killable.push(f.foes[f.foes.length - 1]);
  for (let n = f.spec.kind === 'boss' ? 5 : 4; n > 0 && killable.length; n--) {
    killable.splice(Math.floor(rand() * killable.length), 1)[0].marked = true;
  }
}

export function setup(f: Flight): void {
  populate(f);
  if (hunting(f)) mark(f); // the Gate is counted by flame.ts's rule, from dark.ts's setup
}

/** An orb stops at the ground, in a Ray's ink, or in the ship. */
function spent(f: Flight, s: Shot): boolean {
  if (s.life <= 0 || s.y >= groundAt(f.ground, s.x)) return true;
  for (const e of f.foes) {
    if (!e.ink || e.mode === 'dead') continue;
    for (const drop of e.ink) if (drop.life > 0 && Math.hypot(drop.x - s.x, drop.y - s.y) < INK_R + ORB) return true;
  }
  // A ship that is flickering or just hit lets it through.
  return shipDistance(f, s.x, s.y) < ORB + hullRadius(f) && hurtShip(f, s.x, s.y, 'A snuffer got you');
}

export function system(f: Flight, _input: Input, dt: number): void {
  const burn = flameDps(f) * dt;
  for (let i = 0; i < f.foes.length; i++) {
    const foe = f.foes[i];
    foe.t += dt;
    if (foe.mode === 'dead') {
      if (foe.kind === 'mine' && !foe.b) pop(f, foe);
      if (gone(foe)) f.foes.splice(i--, 1);
      continue;
    }
    // Flicker's hot burn and the Door take health directly.
    if (foe.hp <= 0) { die(f, foe); continue; }
    // Targets that other rules put here have no def: they can only burn.
    const def = Object.hasOwn(FOES, foe.kind) ? FOES[foe.kind] : undefined;
    def?.step(f, foe, dt);
    if (foe.mode === 'dead') continue;
    if (def?.burns ? def.burns(f, foe) : inFlame(f, foe.x, foe.y, def?.r ?? 10)) hurtFoe(f, foe, burn);
  }
  for (let i = f.shots.length - 1; i >= 0; i--) {
    const s = f.shots[i];
    if (s.mine) continue;
    s.life -= dt;
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (spent(f, s)) f.shots.splice(i, 1);
  }
}
