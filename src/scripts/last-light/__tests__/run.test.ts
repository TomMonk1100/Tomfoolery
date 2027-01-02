import { describe, expect, it } from 'vitest';
import { HOURS } from '../data/hours';
import { canLight, FIRST_CARDS, STARS, unlockedCards } from '../data/sky';
import { createFlight, step } from '../sim/flight';
import { buy, enter, finish, flightFor, newRun, pick, PRICE, reachable, sharpen } from '../sim/run';
import type { Run } from '../sim/run-types';
import type { FlightResult, FlightSpec } from '../sim/types';
import { fly, idle, play } from './pilot';

const start = (more: Partial<Parameters<typeof newRun>[0]> = {}) => newRun({ seed: 7, difficulty: 'pilot', unlocked: FIRST_CARDS, ...more });
const result = (run: Run, more: Partial<FlightResult> = {}): FlightResult => ({ won: true, cards: run.cards, lights: run.lights, scrap: 5, stars: 2, home: [], time: 30, kills: 9, track: [], why: '', chairUsed: false, ...more });
/** Plays a run on paper: every flight won, the first card taken. */
function paper(run: Run, won = (_r: Run) => true) {
  for (let n = 0; n < 300 && run.phase.at !== 'over'; n++) {
    if (run.phase.at === 'map') run = enter(run, reachable(run)[0].lane, FIRST_CARDS);
    else if (run.phase.at === 'flying') run = finish(run, result(run, { won: won(run) }), FIRST_CARDS);
    else if (run.phase.at === 'pick') run = pick(run, 0);
    else run = { ...run, phase: { at: 'map' } };
  }
  return run;
}

describe('a run', () => {
  it('goes through three skies, then the First Engine, and keeps its starlight', () => {
    const kinds: string[] = [];
    const end = paper(start(), (r) => { kinds.push(`${r.act}:${flightFor(r, FIRST_CARDS).spec.kind}`); return true; });
    expect(end.phase).toMatchObject({ at: 'over', won: true });
    expect(kinds.filter((k) => k.endsWith(':boss'))).toEqual(['0:boss', '1:boss', '2:boss']);
    expect(kinds.at(-1)).toBe('2:engine');
    expect(end.stars).toBeGreaterThanOrEqual(kinds.length * 2);
  });
  it('ends at the first lost flight, and still pays starlight', () => {
    let n = 0;
    const end = paper(start(), () => ++n < 3);
    expect(end.phase).toMatchObject({ at: 'over', won: false });
    expect(end.stars).toBeGreaterThan(0);
  });
  it('never charges for what it does not sell', () => {
    const shop: Run = { ...start(), scrap: PRICE.card - 1, phase: { at: 'forge', shelf: ['overclock', null, 'tinder'], lights: 0, restocks: 0 } };
    expect(buy(shop, 0)).toBe(shop);
    expect(buy({ ...shop, scrap: 500 }, 1).scrap).toBe(500);
    const paid = buy({ ...shop, scrap: PRICE.card }, 0);
    expect([paid.scrap, paid.cards.overclock]).toEqual([0, 1]);
    const full: Run = { ...shop, scrap: 500, cards: { pilot: 3 } };
    expect(sharpen(full, 'pilot')).toBe(full);
  });
  it('is the same run twice', () => {
    const o = { seed: 99, difficulty: 'pilot' as const, unlocked: FIRST_CARDS };
    expect(play(o, 3)).toEqual(play(o, 3));
  }, 60000);
  it('can be won by a clumsy pilot from midnight, and not always', () => {
    let won = 0;
    for (let s = 1; s <= 12; s++) { const { phase } = play({ seed: s * 7919, difficulty: 'pilot', unlocked: FIRST_CARDS }, s); won += Number(phase.at === 'over' && phase.won); }
    expect(won).toBeGreaterThanOrEqual(3);
    expect(won).toBeLessThanOrEqual(11);
  }, 120000);
  it('can still be won in the last hour, with the sky lit', () => {
    const lit = STARS.map((s) => s.id), unlocked = unlockedCards(lit);
    let won = 0;
    for (let s = 1; s <= 20; s++) { const { phase } = play({ seed: s * 7919, difficulty: 'pilot', hour: HOURS.length - 1, perks: lit, unlocked }, s); won += Number(phase.at === 'over' && phase.won); }
    expect(won).toBeGreaterThanOrEqual(1);
  }, 120000);
});

describe('the three bosses', () => {
  const spec = (act: 0 | 1 | 2): FlightSpec => ({ seed: 5, act, layer: 4, kind: 'boss', difficulty: 'pilot', hour: 0 });
  const make = (act: 0 | 1 | 2, cards: Record<string, number>) => createFlight(spec(act), { frame: 'kettle', cards, lights: 5, maxLights: 5, coPilot: null, perks: [], unlocked: FIRST_CARDS, friends: [], style: 'smooth' });
  it.each([0, 1, 2] as const)('number %i hurts a ship that only hovers, and keeps the Gate shut', (act) => {
    const f = make(act, { pilot: 1 });
    for (let n = 0; n < 120 * 60 && f.state !== 'lost'; n++) { step(f, { ...idle, thrust: f.ship.y > 420 }); f.events.length = 0; }
    expect(f.ship.pips).toBeLessThan(5);
    expect(f.gateOpen).toBe(false);
  });
  // What a ship usually carries by then: about 9, 19 and 28 levels.
  const SHIPS: Record<string, number>[] = [{ pilot: 3, lash: 2, overclock: 2, tinder: 2 }, { pilot: 3, lash: 3, secondhand: 3, overclock: 3, tinder: 3, porchlight: 2, mulligan: 2 }, { pilot: 3, lash: 3, secondhand: 3, sunspitter: 3, overclock: 3, tinder: 3, porchlight: 3, mulligan: 3, streak: 3, molasses: 1 }];
  it.each([0, 1, 2] as const)('number %i goes down to a good ship, and opens the Gate', (act) => {
    const ok = [1, 2, 3, 4].some((s) => fly(make(act, SHIPS[act]), s).state === 'won');
    expect(ok).toBe(true);
  }, 30000);
});

describe('the sky', () => {
  it('opens one star at a time', () => {
    expect(canLight([], 'light1')).toBe(true);
    expect(canLight([], 'again1')).toBe(false);
    expect(canLight(['light1'], 'again1')).toBe(true);
    expect(canLight(['light1'], 'light1')).toBe(false);
  });
});
