// The run between flights. Every function is pure; a refused action returns the run it was given.
import { SIGNALS } from '../data/signals';
import { HULLS, cells, problem, COLS, ROWS } from './build';
import { makeMap } from './map';
import { PART } from './parts';
import { STOP_SCRAP, atLeast, draw, forgePrice, offers, pool, sellPrice } from './rewards';
import { stream } from './rng';
import { HOLD, type Run, type RunApi, type Stop } from './run-types';
import type { Build, Difficulty, FlightGear, PartDef, Placed } from './types';

const LIGHTS: Record<Difficulty, number> = { cadet: 4, pilot: 3, ace: 2 };
const maxLights = (d: Difficulty, deeper: number) => LIGHTS[d] - (deeper >= 8 ? 1 : 0);
const MEND = 10;
declare module './run-types' { interface Run { phoenixUsed?: boolean } }

/** How much of a co-pilot's gift applies: a working Tin Radio counts it twice. */
const gift = (coPilot: string | null, who: string, b: Build) =>
  coPilot !== who ? 0 : b.parts.some((p) => p.part === 'radio' && !p.broken) ? 2 : 1;

/** A generator for this draw only, so a loaded run continues exactly as it would have. */
const random = (run: Run, purpose: string): [() => number, Run] =>
  [stream(run.seed, `${purpose}:${run.rolls}`), { ...run, rolls: run.rolls + 1 }];
const copy = (b: Build): Build => ({ parts: b.parts.map((p) => ({ ...p })) });
const whole = (p: Placed): Placed => ({ part: p.part, col: p.col, row: p.row, ...(p.spent && { spent: true }) });
const stopAt = (run: Run, layer: number, lane: number): Stop => run.map[layer].find((s) => s.lane === lane)!;
const has = <T>(list: readonly T[], i: number) => Number.isInteger(i) && i >= 0 && i < list.length;

/** Into the hold, or sold if there is no room. */
function gain(run: Run, part: string): Run {
  return run.hold.length < HOLD ? { ...run, hold: [...run.hold, { part, col: 0, row: 0 }] } : { ...run, scrap: run.scrap + sellPrice(part) };
}

function newRun(o: Parameters<RunApi['newRun']>[0]): Run {
  const deeper = o.deeper ?? 0, seed = o.seed >>> 0, hull = o.hull && Object.hasOwn(HULLS, o.hull) ? o.hull : 'hearthwood';
  let run: Run = {
    version: 1, seed, difficulty: o.difficulty, deeper, daily: o.daily ?? null, hull,
    act: 0, layer: -1, lane: 1, map: makeMap(seed, 0), build: copy(HULLS[hull].build), hold: [],
    scrap: 0, lights: maxLights(o.difficulty, deeper), coPilot: o.coPilot ?? null, home: [], signalsUsed: [],
    rolls: 0, phase: { at: 'map' }, flights: 0, time: 0, next: {}, actDarkDelay: 0, echo: null,
  };
  if (deeper >= 7) {
    const [rng, after] = random(run, 'broken');
    const spare = run.build.parts.filter((p) => p.part !== 'core'), unlucky = spare[Math.floor(rng() * spare.length)];
    run = { ...after, build: { parts: after.build.parts.map((p) => (p === unlucky ? { ...p, broken: true } : p)) } };
  }
  return run;
}

function reachable(run: Run): { layer: number; lane: number }[] {
  if (run.phase.at !== 'map') return [];
  const layer = run.layer + 1;
  const lanes = run.layer < 0 ? run.map[0].map((s) => s.lane) : stopAt(run, run.layer, run.lane).next;
  return lanes.map((lane) => ({ layer, lane }));
}

function enter(run: Run, lane: number, unlocked: readonly string[]): Run {
  const to = reachable(run).find((s) => s.lane === lane);
  if (!to) return run;
  const { kind } = stopAt(run, to.layer, lane);
  if (kind === 'forge') {
    const [shelf, after] = shelve({ ...run, ...to }, unlocked);
    return { ...after, phase: { at: 'forge', offers: shelf, restocks: 0 } };
  }
  if (kind === 'signal') {
    const [rng, after] = random({ ...run, ...to }, 'signal');
    const fresh = SIGNALS.filter((s) => !run.signalsUsed.includes(s.id)), from = fresh.length ? fresh : SIGNALS;
    const { id } = from[Math.floor(rng() * from.length)];
    return { ...after, signalsUsed: [...run.signalsUsed, id], phase: { at: 'signal', id } };
  }
  return { ...run, phase: { at: 'flying', ...to } };
}

function shelve(run: Run, unlocked: readonly string[]) {
  const [rng, after] = random(run, 'forge');
  const shelf = offers(rng, 5, run.act, unlocked).map(({ part }) => ({ part, price: forgePrice(part, run.act, run.deeper) }));
  return [shelf, after] as const;
}

function flightFor(run: Run): ReturnType<RunApi['flightFor']> {
  const { layer, lane } = run.phase.at === 'flying' ? run.phase : { layer: Math.max(0, run.layer), lane: run.lane };
  const { act, difficulty, deeper, next } = run, { kind } = stopAt(run, layer, lane);
  const seed = Math.floor(stream(run.seed, `flight:${act}:${layer}:${lane}`)() * 2 ** 32);
  const gear: FlightGear = { build: copy(run.build), lights: run.lights, coPilot: run.coPilot };
  // One hatching a run, whichever egg it was.
  if (run.phoenixUsed) for (const p of gear.build.parts) if (p.part === 'phoenix') p.spent = true;
  if (run.actDarkDelay) gear.darkDelay = run.actDarkDelay;
  if (next.extraCamp) gear.extraCamp = true;
  if (next.foeHealthX && (kind === 'hunt' || kind === 'boss')) gear.foeHealthX = next.foeHealthX;
  if (run.echo) gear.echo = run.echo.map((p) => ({ ...p }));
  return { spec: { seed, act, layer, kind, difficulty, deeper }, gear };
}

function finish(run: Run, result: Parameters<RunApi['finish']>[1], unlocked: readonly string[]): Run {
  if (run.phase.at !== 'flying') return run;
  const { layer, lane } = run.phase, { kind, reward } = stopAt(run, layer, lane);
  const flown: Run = { ...run, layer, lane, flights: run.flights + 1, time: run.time + result.time, lights: result.lights, build: copy(result.build) };
  if (!result.won) return { ...flown, echo: result.track.map((p) => ({ ...p })), phase: { at: 'over', won: false, why: result.why } };

  const big = kind === 'hunt' || kind === 'boss', next = { ...run.next };
  delete next.extraCamp;
  if (big) { delete next.payX; delete next.foeHealthX; }
  const dusty = 1 + 0.2 * gift(run.coPilot, 'dusty', result.build);
  const pay = STOP_SCRAP[kind] * (big ? run.next.payX ?? 1 : 1) * dusty;
  const won: Run = {
    ...flown, next, phoenixUsed: run.phoenixUsed || result.build.parts.some((p) => p.spent), scrap: run.scrap + Math.round(result.scrap * dusty) + Math.round(pay), home: [...new Set([...run.home, ...result.home])],
    lights: kind === 'boss' ? Math.min(maxLights(run.difficulty, run.deeper), result.lights + 1) : result.lights,
  };
  if (kind === 'boss' && run.act === 2) return { ...won, phase: { at: 'over', won: true, why: '' } };
  const [rng, after] = random(won, 'pick');
  // A second copy of an active part could never be fitted.
  const owned = new Set([...result.build.parts, ...run.hold].map((p) => p.part));
  const fresh = unlocked.filter((id) => !(owned.has(id) && PART[id]?.class === 'active'));
  return { ...after, phase: { at: 'pick', offers: offers(rng, 3 + gift(run.coPilot, 'theo', result.build), run.act, fresh, kind, reward) } };
}

function pick(run: Run, index: number | 'scrap'): Run {
  if (run.phase.at !== 'pick') return run;
  if (index === 'scrap') return { ...run, scrap: run.scrap + 20, phase: { at: 'yard' } };
  if (!has(run.phase.offers, index)) return run;
  return { ...gain(run, run.phase.offers[index].part), phase: { at: 'yard' } };
}

function buy(run: Run, index: number): Run {
  const { phase } = run;
  if (phase.at !== 'forge' || !has(phase.offers, index)) return run;
  const offer = phase.offers[index];
  if (!offer || run.scrap < offer.price || run.hold.length >= HOLD) return run;
  return { ...gain(run, offer.part), scrap: run.scrap - offer.price, phase: { ...phase, offers: phase.offers.map((o, i) => (i === index ? null : o)) } };
}

const restockPrice = (run: Run) => 10 * (run.phase.at === 'forge' ? run.phase.restocks + 1 : 1);

function restock(run: Run, unlocked: readonly string[]): Run {
  const price = restockPrice(run);
  if (run.phase.at !== 'forge' || run.scrap < price) return run;
  const [shelf, after] = shelve(run, unlocked);
  return { ...after, scrap: run.scrap - price, phase: { at: 'forge', offers: shelf, restocks: run.phase.restocks + 1 } };
}

/** The lowest engine becomes another, wherever in its old cells that still leaves a ship that can fly. */
function swapEngine(run: Run, rng: () => number, unlocked: readonly string[]): Run {
  const engines = run.build.parts.filter((p) => PART[p.part].class === 'engine').sort((a, b) => a.row - b.row);
  const old = engines[0], rare = pool(unlocked, 'engine').filter((p) => p.rarity === 'rare' && p.id !== old?.part);
  if (!old || !rare.length) return run;
  const part = rare[Math.floor(rng() * rare.length)].id;
  for (const [col, row] of cells(old)) {
    const build = { parts: run.build.parts.map((p) => (p === old ? { part, col, row } : p)) };
    if (!problem(build)) return { ...run, build };
  }
  return gain(run, part); // it fits nowhere there: keep the old one and carry the new one
}

function answer(run: Run, choice: 0 | 1, unlocked: readonly string[]): Run {
  if (run.phase.at !== 'signal' || (choice !== 0 && choice !== 1)) return run;
  const { id } = run.phase, first = choice === 0;
  if (first && ((id === 'boiler' && run.scrap < 30) || (id === 'time' && run.scrap < 40))) return run;
  const done: Run = { ...run, phase: { at: 'map' } };
  const scrap = (n: number): Run => ({ ...done, scrap: done.scrap + n });
  const random1 = (from: (p: PartDef[]) => PartDef[], base: Run): Run => {
    const [rng, after] = random(base, 'gift'), part = draw(rng, from(pool(unlocked)), base.act);
    return part ? gain(after, part.id) : after;
  };
  switch (id) {
    case 'boiler': return first ? gain(scrap(-30), 'tall-boiler') : scrap(15);
    case 'door': return first ? random1((p) => atLeast(p.filter((d) => d.rarity !== 'legendary'), 'epic'), { ...done, lights: Math.max(1, done.lights - 1) }) : done;
    case 'recording': return first ? { ...done, next: { ...done.next, extraCamp: true } } : scrap(20);
    case 'goose': return first ? random1((p) => p.filter((d) => d.class === 'oddity'), done) : done;
    case 'time': return first ? { ...scrap(-40), actDarkDelay: done.actDarkDelay + 15 } : done;
    case 'voice': return first ? { ...done, next: { ...done.next, payX: 2, foeHealthX: 1.25 } } : done;
    case 'engines': {
      if (!first) return scrap(35);
      const [rng, after] = random(done, 'engine');
      return swapEngine(after, rng, unlocked);
    }
    case 'theo': return first ? { ...done, build: { parts: done.build.parts.map(whole) }, hold: done.hold.map(whole) } : scrap(10);
    default: return done;
  }
}

const editing = (run: Run) => run.phase.at === 'yard' || run.phase.at === 'forge';

/** Inside the frame and on nothing else. `skip` is the part being moved. */
function fits(run: Run, p: Placed, skip = -1): boolean {
  const taken = new Set(run.build.parts.flatMap((q, i) => (i === skip ? [] : cells(q).map(String))));
  return cells(p).every(([x, y]) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < COLS && y < ROWS && !taken.has(String([x, y])));
}

function place(run: Run, holdIndex: number, col: number, row: number): Run {
  if (!editing(run) || !has(run.hold, holdIndex)) return run;
  const p: Placed = { ...run.hold[holdIndex], col, row };
  if (!fits(run, p)) return run;
  return { ...run, hold: run.hold.filter((_, i) => i !== holdIndex), build: { parts: [...run.build.parts, p] } };
}

function move(run: Run, partIndex: number, col: number, row: number): Run {
  if (!editing(run) || !has(run.build.parts, partIndex)) return run;
  const old = run.build.parts[partIndex], p: Placed = { ...old, col, row };
  if (old.part === 'core' || (old.col === col && old.row === row) || !fits(run, p, partIndex)) return run;
  return { ...run, build: { parts: run.build.parts.map((q, i) => (i === partIndex ? p : q)) } };
}

const without = (run: Run, partIndex: number): Build => ({ parts: run.build.parts.filter((_, i) => i !== partIndex) });

function stow(run: Run, partIndex: number): Run {
  if (!editing(run) || !has(run.build.parts, partIndex) || run.hold.length >= HOLD) return run;
  const p = run.build.parts[partIndex];
  if (p.part === 'core') return run;
  return { ...run, build: without(run, partIndex), hold: [...run.hold, { ...p, col: 0, row: 0 }] };
}

function sell(run: Run, from: 'hold' | 'build', index: number): Run {
  const list = from === 'hold' ? run.hold : run.build.parts;
  if (!editing(run) || !has(list, index) || list[index].part === 'core') return run;
  const sold = { ...run, scrap: run.scrap + sellPrice(list[index].part) };
  return from === 'hold' ? { ...sold, hold: run.hold.filter((_, i) => i !== index) } : { ...sold, build: without(run, index) };
}

function mend(run: Run, partIndex: number): Run {
  const price = run.phase.at === 'forge' ? 0 : MEND;
  if (!editing(run) || !has(run.build.parts, partIndex) || !run.build.parts[partIndex].broken || run.scrap < price) return run;
  return { ...run, scrap: run.scrap - price, build: { parts: run.build.parts.map((p, i) => (i === partIndex ? whole(p) : p)) } };
}

/** Swap who rides along: only at a Forge, for Scout or anyone brought home. */
export function setCoPilot(run: Run, id: string | null): Run {
  if (run.phase.at !== 'forge' || id === run.coPilot || (id !== null && id !== 'scout' && !run.home.includes(id))) return run;
  return { ...run, coPilot: id };
}

function leave(run: Run): Run {
  if (!editing(run) || problem(run.build)) return run;
  if (run.layer < 4) return { ...run, phase: { at: 'map' } };
  const act = (run.act + 1) as Run['act'];
  return { ...run, act, layer: -1, lane: 1, map: makeMap(run.seed, act), actDarkDelay: 0, phase: { at: 'map' } };
}

({ newRun, reachable, enter, flightFor, finish, pick, buy, restock, restockPrice, answer, place, move, stow, sell, mend, leave }) satisfies RunApi; // fails to compile if we drift from the contract
export { newRun, reachable, enter, flightFor, finish, pick, buy, restock, restockPrice, answer, place, move, stow, sell, mend, leave };
