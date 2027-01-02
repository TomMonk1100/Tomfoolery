// The run between flights. Every function is pure: it returns a new Run, or the one it was given if the action isn't allowed.
import { SIGNALS } from '../data/signals';
import { CARD, maxLevel, offer, withCard } from './cards';
import { makeMap } from './map';
import { stream } from './rng';
import type { Run, Stop } from './run-types';
import { FRAME, FRAMES } from './ship';
import type { Cards, Difficulty, FlightGear, FlightResult, FlightSpec, StopKind } from './types';

export const LIGHTS: Record<Difficulty, number> = { cadet: 7, pilot: 5 };
export const PAY: Record<StopKind, number> = { rescue: 15, hunt: 30, beacon: 20, starfall: 10, vigil: 20, boss: 60, signal: 0, forge: 0, engine: 0 };
/** Starlight on top of what was caught: for each boss, and for the First Engine. */
const BOSS_STARS = 5, WIN_STARS = 15;
export const PRICE = { card: 60, sharpen: 75, light: 40, lightMore: 20, restock: 10, instead: 30 };

/** A generator for this draw only, so a loaded run continues exactly as it would have. */
const random = (run: Run, purpose: string): [() => number, Run] => [stream(run.seed, `${purpose}:${run.rolls}`), { ...run, rolls: run.rolls + 1 }];
const stopAt = (run: Run, layer: number, lane: number): Stop | undefined => run.map[layer]?.find((s) => s.lane === lane);
const light = (run: Run, n: number): Run => ({ ...run, lights: Math.max(1, Math.min(run.maxLights, run.lights + n)) });

export interface NewRun { seed: number; difficulty: Difficulty; frame?: string; coPilot?: string | null; hour?: number; perks?: readonly string[]; unlocked: readonly string[] }
export function newRun(o: NewRun): Run {
  const frame = FRAME[o.frame ?? ''] ? o.frame! : FRAMES[0].id, hour = o.hour ?? 0, perks = [...(o.perks ?? [])], has = (id: string) => perks.includes(id);
  const lights = Math.max(1, LIGHTS[o.difficulty] + FRAME[frame].lights + Number(has('light1')) + Number(has('light2')) - Number(hour >= 4));
  const run: Run = {
    version: 2, seed: o.seed >>> 0, difficulty: o.difficulty, hour, frame, perks, act: 0, layer: -1, lane: 1, map: makeMap(o.seed >>> 0, 0), path: [],
    cards: { ...FRAME[frame].cards }, shuffles: Number(has('again1')) + 2 * Number(has('again2')), scrap: 0, stars: 0, lights, maxLights: lights,
    coPilot: o.coPilot ?? null, home: [], signalsUsed: [], rolls: 0, phase: { at: 'map' }, flights: 0, kills: 0, time: 0, chairUsed: false, next: {}, actDarkDelay: 0, echo: null,
  };
  if (!has('head')) return run;
  const [rng, after] = random(run, 'head');
  return { ...after, phase: { at: 'pick', cards: offer(rng, 3, run.cards, o.unlocked), takes: 1 } };
}

export function reachable(run: Run): { layer: number; lane: number }[] {
  if (run.phase.at !== 'map') return [];
  const layer = run.layer + 1, lanes = run.layer < 0 ? run.map[0].map((s) => s.lane) : stopAt(run, run.layer, run.lane)!.next;
  return lanes.map((lane) => ({ layer, lane }));
}

/** Goes to a stop: 'flying' for stops you fly, 'forge' or 'signal' otherwise. */
export function enter(run: Run, lane: number, unlocked: readonly string[]): Run {
  const to = reachable(run).find((s) => s.lane === lane);
  if (!to) return run;
  const { kind } = stopAt(run, to.layer, lane)!, here: Run = { ...run, ...to, path: [...run.path, `${to.layer}:${lane}`] };
  if (kind === 'forge') {
    const [rng, after] = random(here, 'forge');
    return { ...after, phase: { at: 'forge', shelf: offer(rng, 3, run.cards, unlocked), restocks: 0, lights: 0 } };
  }
  if (kind === 'signal') {
    const [rng, after] = random(here, 'signal');
    const fresh = SIGNALS.filter((s) => !run.signalsUsed.includes(s.id)), from = fresh.length ? fresh : SIGNALS;
    const { id } = from[Math.floor(rng() * from.length)];
    return { ...after, signalsUsed: [...run.signalsUsed, id], phase: { at: 'signal', id } };
  }
  return { ...run, phase: { at: 'flying', ...to } };
}

export function flightFor(run: Run, unlocked: readonly string[]): { spec: FlightSpec; gear: FlightGear } {
  const { layer, lane } = run.phase.at === 'flying' ? run.phase : { layer: Math.max(0, run.layer), lane: run.lane };
  const { act, difficulty, hour, next } = run, kind = layer === 5 ? 'engine' : stopAt(run, layer, lane)!.kind;
  const seed = Math.floor(stream(run.seed, `flight:${act}:${layer}:${lane}`)() * 2 ** 32);
  const gear: FlightGear = { frame: run.frame, cards: { ...run.cards }, lights: run.lights, maxLights: run.maxLights, coPilot: run.coPilot, perks: run.perks, unlocked, friends: run.home, chairUsed: run.chairUsed };
  if (run.actDarkDelay) gear.darkDelay = run.actDarkDelay;
  if (next.extraCamp) gear.extraCamp = true;
  if (next.dare && (kind === 'hunt' || kind === 'boss')) gear.foeHealthX = 1.25;
  if (run.echo) gear.echo = run.echo;
  return { spec: { seed, act, layer: Math.min(4, layer), kind, difficulty, hour }, gear };
}

export function finish(run: Run, result: FlightResult, unlocked: readonly string[]): Run {
  if (run.phase.at !== 'flying') return run;
  const { layer, lane } = run.phase, engine = layer === 5, stop = engine ? undefined : stopAt(run, layer, lane)!, kind = stop?.kind ?? 'engine';
  const flown: Run = { ...run, layer, lane, path: [...run.path, `${layer}:${lane}`], flights: run.flights + 1, kills: run.kills + result.kills, time: run.time + result.time, lights: result.lights, cards: result.cards, stars: run.stars + result.stars, chairUsed: result.chairUsed };
  if (!result.won) return { ...flown, echo: result.track.map((p) => ({ ...p })), phase: { at: 'over', won: false, why: result.why } };
  if (engine) return { ...flown, stars: flown.stars + WIN_STARS + 2 * run.hour, phase: { at: 'over', won: true, why: '' } };

  const next = { ...run.next }, boss = kind === 'boss', dared = next.dare && (boss || kind === 'hunt');
  delete next.extraCamp;
  if (dared) delete next.dare;
  const dusty = run.coPilot === 'dusty' ? 4 / 3 : 1, back = boss && run.hour < 10 ? 2 + Number(run.coPilot === 'vesper') : 0;
  const won = light({ ...flown, next, scrap: run.scrap + Math.round((result.scrap + PAY[kind]) * dusty), stars: flown.stars + (boss ? BOSS_STARS : 0), home: [...new Set([...run.home, ...result.home])] }, back);
  const [rng, after] = random(won, 'pick'), count = 3 + Number(run.perks.includes('fourth')) - Number(run.hour >= 9) + Number(boss);
  return dealt({ ...after, phase: { at: 'pick', cards: offer(rng, count, won.cards, unlocked, stop?.gives), takes: 1 + Number(boss) + Number(!!dared) } });
}

/** Where a pick leads once it is over: the chart, the next act, or the First Engine. */
function onward(run: Run): Run {
  if (run.layer < 4) return { ...run, phase: { at: 'map' } };
  if (run.act === 2) return { ...run, phase: { at: 'flying', layer: 5, lane: 1 } };
  const act = (run.act + 1) as Run['act'];
  return { ...run, act, layer: -1, lane: 1, path: [], map: makeMap(run.seed, act), actDarkDelay: 0, phase: { at: 'map' } };
}
const dealt = (run: Run): Run => (run.phase.at === 'pick' && !run.phase.cards.length ? onward(run) : run);

export function pick(run: Run, index: number | 'scrap'): Run {
  if (run.phase.at !== 'pick') return run;
  const { cards, takes } = run.phase;
  if (index === 'scrap') return onward({ ...run, scrap: run.scrap + PRICE.instead });
  const id = cards[index];
  if (!id) return run;
  const taken: Run = { ...run, cards: withCard(run.cards, id), phase: { at: 'pick', cards: cards.filter((_, i) => i !== index), takes: takes - 1 } };
  return takes > 1 ? dealt(taken) : onward(taken);
}
/** Deals the cards again. */
export function shuffle(run: Run, unlocked: readonly string[]): Run {
  if (run.phase.at !== 'pick' || run.shuffles < 1) return run;
  const [rng, after] = random(run, 'shuffle'), gives = run.layer >= 0 ? stopAt(run, run.layer, run.lane)?.gives : undefined;
  const cards = offer(rng, run.phase.cards.length, run.cards, unlocked, gives);
  return cards.length ? { ...after, shuffles: run.shuffles - 1, phase: { ...run.phase, cards } } : run;
}

// ---- The Night Market -------------------------------------------------------
export function buy(run: Run, index: number): Run {
  const { phase } = run, id = phase.at === 'forge' ? phase.shelf[index] : null;
  if (phase.at !== 'forge' || !id || run.scrap < PRICE.card) return run;
  return { ...run, scrap: run.scrap - PRICE.card, cards: withCard(run.cards, id), phase: { ...phase, shelf: phase.shelf.map((c, i) => (i === index ? null : c)) } };
}
/** One more level on a card already held. */
export function sharpen(run: Run, id: string): Run {
  if (run.phase.at !== 'forge' || !run.cards[id] || run.cards[id] >= maxLevel(id) || run.scrap < PRICE.sharpen) return run;
  return { ...run, scrap: run.scrap - PRICE.sharpen, cards: withCard(run.cards, id) };
}
export const lightPrice = (run: Run) => PRICE.light + PRICE.lightMore * (run.phase.at === 'forge' ? run.phase.lights : 0);
export function mend(run: Run): Run {
  if (run.phase.at !== 'forge' || run.lights >= run.maxLights || run.scrap < lightPrice(run)) return run;
  return light({ ...run, scrap: run.scrap - lightPrice(run), phase: { ...run.phase, lights: run.phase.lights + 1 } }, 1);
}
export const restockPrice = (run: Run) => PRICE.restock * (run.phase.at === 'forge' ? run.phase.restocks + 1 : 1);
export function restock(run: Run, unlocked: readonly string[]): Run {
  const price = restockPrice(run);
  if (run.phase.at !== 'forge' || run.scrap < price) return run;
  const [rng, after] = random(run, 'forge');
  return { ...after, scrap: run.scrap - price, phase: { ...run.phase, shelf: offer(rng, 3, run.cards, unlocked), restocks: run.phase.restocks + 1 } };
}
export const leave = (run: Run): Run => (run.phase.at === 'forge' ? { ...run, phase: { at: 'map' } } : run);

// ---- Signals ----------------------------------------------------------------
export function answer(run: Run, choice: 0 | 1, unlocked: readonly string[]): Run {
  if (run.phase.at !== 'signal' || (choice !== 0 && choice !== 1)) return run;
  const { id } = run.phase, first = choice === 0, done: Run = { ...run, phase: { at: 'map' } };
  const scrap = (n: number): Run => ({ ...done, scrap: done.scrap + n });
  const deal = (base: Run, takes = 1): Run => { const [rng, after] = random(base, 'gift'); return { ...after, phase: { at: 'pick', cards: offer(rng, 2 + takes, base.cards, unlocked), takes } }; };
  switch (id) {
    case 'knock': return first ? (run.lights > 1 ? dealt(deal(light(done, -1))) : run) : scrap(20);
    case 'vending': return first ? (run.scrap < 35 ? run : light(scrap(-35), 2)) : scrap(25);
    case 'song': {
      if (!first) return { ...done, actDarkDelay: done.actDarkDelay + 8 };
      const can = Object.keys(run.cards).filter((c) => run.cards[c] < maxLevel(c));
      if (!can.length) return done;
      const [rng, after] = random(done, 'song');
      return { ...after, cards: withCard(after.cards, can[Math.floor(rng() * can.length)]) };
    }
    case 'older': {
      if (!first) return light(done, 1);
      const spare = Object.keys(run.cards).filter((c) => CARD[c].slot !== 'gun');
      if (!spare.length) return run;
      const [rng, after] = random(done, 'older'), cards: Cards = { ...after.cards };
      delete cards[spare[Math.floor(rng() * spare.length)]];
      return dealt(deal({ ...after, cards }, 2));
    }
    case 'fountain': return first ? (run.lights > 1 ? light({ ...done, stars: done.stars + 8 }, -1) : run) : run.scrap < 30 ? run : dealt(deal(scrap(-30)));
    case 'voice': return first ? { ...done, next: { ...done.next, dare: true } } : done;
    case 'recording': return first ? { ...done, next: { ...done.next, extraCamp: true } } : scrap(20);
    case 'nap': return first ? light(done, 1) : scrap(15);
    default: return done;
  }
}
