import { describe, expect, it } from 'vitest';
import { PEOPLE } from '../data/people';
import { SIGNALS } from '../data/signals';
import { STARTING_PARTS } from '../data/stars';
import { load, store } from '../save';
import { STARTER, problem } from '../sim/build';
import { makeMap } from '../sim/map';
import { PART, PARTS } from '../sim/parts';
import { draw, offers, pool, rarityWeight, RARITIES, REWARD } from '../sim/rewards';
import { stream } from '../sim/rng';
import * as R from '../sim/run';
import { HOLD, type Reward, type Run } from '../sim/run-types';
import type { FlightResult, StopKind } from '../sim/types';

const U = STARTING_PARTS, ALL = PARTS.map((p) => p.id);
const DOORS: Reward[] = ['guns', 'engine', 'hull', 'odd'];
const FLOWN: StopKind[] = ['rescue', 'salvage', 'hunt', 'beacon'];
const start = (o: Partial<Parameters<typeof R.newRun>[0]> = {}) => R.newRun({ seed: 7, difficulty: 'pilot', unlocked: U, ...o });
const won = (run: Run, o: Partial<FlightResult> = {}): FlightResult =>
  ({ won: true, build: run.build, lights: run.lights, scrap: 0, home: [], time: 60, track: [{ x: 1, y: 2 }], why: '', ...o });
function freeze<T>(v: T): T {
  if (v && typeof v === 'object') { Object.values(v).forEach(freeze); Object.freeze(v); }
  return v;
}
/** A run standing on its first stop, made into the kind asked for. */
function at(kind: StopKind, o: Partial<Run> = {}, unlocked: readonly string[] = U): Run {
  const run = { ...start(), ...o };
  const map = run.map.map((l, i) => (i ? l : l.map((s) => ({ ...s, kind }))));
  return R.enter({ ...run, map }, 1, unlocked);
}
const signal = (id: string, o: Partial<Run> = {}): Run => ({ ...start(), layer: 0, phase: { at: 'signal', id }, ...o });
const yard = (o: Partial<Run> = {}): Run => ({ ...start(), layer: 0, phase: { at: 'yard' }, ...o });
const held = (part: string) => ({ part, col: 0, row: 0 });

/** One sensible choice for whatever the run is waiting on. */
function step(run: Run): Run {
  switch (run.phase.at) {
    case 'map': { const to = R.reachable(run); return R.enter(run, to[(run.rolls + run.flights) % to.length].lane, U); }
    case 'flying': return R.finish(run, won(run, { scrap: 20, home: ['theo'] }), U);
    case 'pick': return R.pick(run, run.flights % 3);
    case 'forge': { const b = R.restock(R.buy(run, 0), U); return R.leave(b); }
    case 'signal': { const a = R.answer(run, 0, U); return a === run ? R.answer(run, 1, U) : a; }
    case 'yard': return R.leave(run);
    default: return run;
  }
}

describe('map', () => {
  it('follows the layer rules and reaches every stop over 1,000 seeds', () => {
    for (let seed = 0; seed < 1000; seed++) for (let act = 0; act < 3; act++) {
      const map = makeMap(seed, act);
      expect(map.map((l) => l.length)).toEqual([3, 3, 3, 3, 1]);
      expect(map[0].map((s) => s.kind).sort()).toEqual(['hunt', 'rescue', 'rescue']);
      for (const l of [map[1], map[2]]) {
        expect(new Set(l.map((s) => s.kind)).size).toBeGreaterThan(1);
        expect(l.some((s) => s.kind === 'forge' || s.kind === 'boss')).toBe(false);
        expect(l.filter((s) => s.kind === 'signal').length).toBeLessThan(2);
      }
      expect(map[3].map((s) => s.kind)).toEqual(['forge', 'beacon', 'forge']);
      expect(map[4][0]).toMatchObject({ kind: 'boss', lane: 1 });
      let from = new Set([0, 1, 2]);
      for (let l = 0; l < 4; l++) {
        const to = new Set<number>();
        for (const s of map[l]) {
          expect(from.has(s.lane)).toBe(true);
          expect(s.next.length).toBeGreaterThan(0);
          for (const n of s.next) { expect(map[l + 1].some((t) => t.lane === n)).toBe(true); expect(Math.abs(n - s.lane) <= 1 || l === 3).toBe(true); to.add(n); }
        }
        from = to;
      }
    }
  });
  it('puts a different reward on every flown stop, with guns on every road', () => {
    const hunts = new Set<number>(), beacons = new Set<string>();
    for (let seed = 0; seed < 1000; seed++) for (let act = 0; act < 3; act++) {
      const map = makeMap(seed, act);
      expect(makeMap(seed, act)).toEqual(map);
      for (const s of map.flat()) expect(s.reward !== undefined).toBe(FLOWN.includes(s.kind));
      for (const l of map.slice(0, 4)) {
        const gives = l.flatMap((s) => (s.reward ? [s.reward] : []));
        expect(new Set(gives).size).toBe(gives.length);
      }
      for (const l of map.slice(0, 3)) expect(l.filter((s) => s.reward === 'guns')).toHaveLength(1);
      for (const a of map[0]) expect(a.next.flatMap((n) => map[1][n].next).some((n) => map[2][n].reward === 'guns')).toBe(true);
      hunts.add(map[0].find((s) => s.kind === 'hunt')!.lane);
      beacons.add(map[3][1].reward!);
    }
    expect(hunts.size).toBe(3);
    expect(beacons.size).toBe(4);
  });
});

describe('rewards', () => {
  it('draws rarities within 10% of their weights', () => {
    for (let act = 0; act < 3; act++) {
      const rng = stream(1, `w${act}`), n = 60000, count: Record<string, number> = {};
      for (let i = 0; i < n; i++) { const r = draw(rng, pool(ALL), act)!.rarity; count[r] = (count[r] ?? 0) + 1; }
      const total = RARITIES.reduce((s, r) => s + rarityWeight(r, act), 0);
      for (const r of RARITIES) expect(Math.abs(count[r] / n / (rarityWeight(r, act) / total) - 1)).toBeLessThan(0.1);
    }
  });
  it('never offers a locked part, the core or a double, and keeps its promises', () => {
    const min = { hunt: 1, beacon: 2, boss: 3 } as const;
    for (let i = 0; i < 1500; i++) for (const unlocked of [U, ALL]) {
      const kind = (['hunt', 'beacon', 'boss'] as const)[i % 3];
      const got = offers(stream(i, 'o'), 5, i % 3, unlocked, kind).map((o) => o.part);
      expect(new Set(got).size).toBe(5);
      expect(got.every((id) => id !== 'core' && unlocked.includes(id))).toBe(true);
      const best = Math.max(...got.map((id) => RARITIES.indexOf(PART[id].rarity)));
      expect(best).toBeGreaterThanOrEqual(unlocked === U ? Math.min(2, min[kind]) : min[kind]); // nothing epic is unlocked at first
    }
  });
});

describe('reward doors', () => {
  it('sorts every part but the Bell into exactly one class', () => {
    expect(DOORS.flatMap((r) => REWARD[r]).sort()).toEqual(ALL.filter((id) => id !== 'core').sort());
  });
  it('draws from the class, with one wild card and a real gun behind the guns door', () => {
    for (let i = 0; i < 2000; i++) for (const unlocked of [U, ALL]) {
      const reward = DOORS[i % 4], kind = (['rescue', 'hunt', 'beacon'] as const)[i % 3], count = 3 + (i % 2);
      const got = offers(stream(i, 'd'), count, i % 3, unlocked, kind, reward).map((o) => o.part);
      expect(new Set(got).size).toBe(count);
      expect(got.every((id) => unlocked.includes(id) && id !== 'core')).toBe(true);
      expect(got.slice(0, -1).every((id) => REWARD[reward].includes(id))).toBe(true);
      expect(REWARD[reward]).not.toContain(got.at(-1));
      if (reward === 'guns') expect(got.some((id) => PART[id].class === 'weapon')).toBe(true);
      const best = Math.max(...got.map((id) => RARITIES.indexOf(PART[id].rarity)));
      if (kind !== 'rescue') expect(best).toBeGreaterThanOrEqual(kind === 'hunt' ? 1 : 2);
      expect(offers(stream(i, 'd'), count, i % 3, unlocked, kind, reward).map((o) => o.part)).toEqual(got);
    }
  });
  it('falls back to anything unlocked when a class runs dry', () => {
    const got = offers(stream(1, 'dry'), 3, 0, ['leg', 'cot', 'arc'], 'rescue', 'guns').map((o) => o.part);
    expect(got.sort()).toEqual(['arc', 'cot', 'leg']);
  });
  it('pays out from the stop that was flown, and never a second of your active part', () => {
    for (let seed = 0; seed < 40; seed++) {
      const run = at('rescue', { seed }), reward = run.map[0][1].reward!, done = R.finish(run, won(run), U);
      const got = done.phase.at === 'pick' ? done.phase.offers.map((o) => o.part) : [];
      expect(got.slice(0, -1).every((id) => REWARD[reward].includes(id))).toBe(true);
      const holding = R.finish({ ...run, hold: [held('shell')] }, won(run), ALL);
      expect(holding.phase.at === 'pick' && holding.phase.offers.some((o) => o.part === 'shell')).toBe(false);
    }
  });
  it('finishes a flight from an old save that has no rewards', () => {
    const run = at('hunt'), old = { ...run, map: run.map.map((l) => l.map(({ reward: _, ...s }) => s)) };
    const done = R.finish(old, won(old), U);
    expect(done.phase.at === 'pick' && done.phase.offers).toHaveLength(3);
  });
});

describe('run', () => {
  it('starts as asked', () => {
    expect(start()).toMatchObject({ act: 0, layer: -1, lights: 3, phase: { at: 'map' }, build: STARTER, hull: 'hearthwood', coPilot: null });
    expect(start({ difficulty: 'cadet' }).lights).toBe(4);
    expect(start({ difficulty: 'ace', deeper: 8 }).lights).toBe(1);
    expect(start({ deeper: 7 }).build.parts.filter((p) => p.broken)).toHaveLength(1);
    expect(start({ hull: 'toString' }).hull).toBe('hearthwood');
  });
  it('goes to a stop and hands the flight what it needs', () => {
    const run = at('hunt', { next: { extraCamp: true, foeHealthX: 1.25 }, actDarkDelay: 15, echo: [{ x: 1, y: 1 }] });
    expect(run.phase).toEqual({ at: 'flying', layer: 0, lane: 1 });
    expect(run.layer).toBe(-1);
    const { spec, gear } = R.flightFor(run);
    expect(spec).toMatchObject({ act: 0, layer: 0, kind: 'hunt', difficulty: 'pilot', deeper: 0 });
    expect(gear).toMatchObject({ lights: 3, darkDelay: 15, extraCamp: true, foeHealthX: 1.25, echo: [{ x: 1, y: 1 }] });
    expect(gear.build).not.toBe(run.build);
    expect(R.flightFor(at('rescue', { next: { foeHealthX: 1.25 } })).gear.foeHealthX).toBeUndefined();
  });
  it('pays for a win and offers parts', () => {
    const run = at('rescue', { home: ['theo'] }), done = R.finish(run, won(run, { scrap: 12, lights: 2, home: ['theo', 'pip'] }), U);
    expect(done).toMatchObject({ layer: 0, lane: 1, scrap: 37, lights: 2, home: ['theo', 'pip'], flights: 1, time: 60 });
    expect(done.phase.at === 'pick' && done.phase.offers.map((o) => o.price)).toEqual([0, 0, 0]);
    const theo = at('salvage', { coPilot: 'theo' }), four = R.finish(theo, won(theo), U);
    expect(four.phase.at === 'pick' && four.phase.offers.length).toBe(4);
    expect(four.scrap).toBe(0);
    const dusty = at('hunt', { coPilot: 'dusty' });
    expect(R.finish(dusty, won(dusty), U).scrap).toBe(48);
  });
  it('spends the promises of a signal on the right flights', () => {
    const next = { extraCamp: true, payX: 2, foeHealthX: 1.25 };
    const calm = at('rescue', { next }), hunt = at('hunt', { next });
    expect(R.finish(calm, won(calm), U)).toMatchObject({ scrap: 25, next: { payX: 2, foeHealthX: 1.25 } });
    expect(R.finish(calm, won(calm), U).next.extraCamp).toBeUndefined();
    expect(R.finish(hunt, won(hunt), U)).toMatchObject({ scrap: 80, next: {} });
  });
  it('ends on a loss and keeps the track', () => {
    const run = at('rescue'), done = R.finish(run, won(run, { won: false, lights: 0, why: 'Too steep', home: ['pip'] }), U);
    expect(done).toMatchObject({ phase: { at: 'over', won: false, why: 'Too steep' }, echo: [{ x: 1, y: 2 }], home: [] });
  });
  it('gives a light after a boss and moves to the next act, then wins', () => {
    const boss = (act: 0 | 1 | 2, lights: number): Run => ({ ...start(), act, map: makeMap(7, act), layer: 3, lights, actDarkDelay: 15, phase: { at: 'flying', layer: 4, lane: 1 } });
    const b = boss(0, 2), done = R.finish(b, won(b), U);
    expect(done).toMatchObject({ lights: 3, scrap: 80, layer: 4 });
    const next = R.leave(R.pick(done, 'scrap'));
    expect(next).toMatchObject({ act: 1, layer: -1, scrap: 100, actDarkDelay: 0, map: makeMap(7, 1), phase: { at: 'map' } });
    const full = boss(0, 3);
    expect(R.finish(full, won(full), U).lights).toBe(3);
    const last = boss(2, 1);
    expect(R.finish(last, won(last), U).phase).toEqual({ at: 'over', won: true, why: '' });
  });
  it('plays whole runs to the end', () => {
    for (let seed = 0; seed < 100; seed++) {
      let run = start({ seed });
      for (let i = 0; i < 100 && run.phase.at !== 'over'; i++) {
        const next = step(freeze(run));
        expect(next).not.toBe(run);
        run = next;
      }
      expect(run).toMatchObject({ act: 2, phase: { at: 'over', won: true } });
      expect(new Set(run.signalsUsed).size).toBe(run.signalsUsed.length);
    }
  });
  it('continues the same after a save and load at every point', () => {
    const data = new Map<string, string>(), disk = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    const reload = (run: Run) => { store({ ...load(disk), run }, disk); return load(disk).run!; };
    for (let seed = 0; seed < 10; seed++) {
      let a = start({ seed }), b = start({ seed });
      for (let i = 0; i < 100 && a.phase.at !== 'over'; i++) {
        a = step(a);
        const back = reload(b = step(b));
        // mid-flight loads onto the map; going there again gives the same flight
        if (b.phase.at === 'flying') { const again = R.enter(back, b.phase.lane, U); expect(R.flightFor(again)).toEqual(R.flightFor(b)); b = again; } else b = back;
        expect(b).toEqual(a);
      }
    }
  });
});

describe('forge', () => {
  const forge = () => at('forge', { scrap: 1000 });
  it('sells five, restocks at a rising price and mends free', () => {
    let run = forge();
    if (run.phase.at !== 'forge') throw new Error('no forge');
    const offer = run.phase.offers[2]!;
    expect(run.phase.offers).toHaveLength(5);
    expect(offer.price).toBe(PART[offer.part].cost);
    run = R.buy(run, 2);
    expect(run).toMatchObject({ scrap: 1000 - offer.price, hold: [held(offer.part)] });
    expect(run.phase.at === 'forge' && run.phase.offers[2]).toBeNull();
    for (const price of [10, 20, 30]) {
      expect(R.restockPrice(run)).toBe(price);
      const next = R.restock(run, U);
      expect(next.scrap).toBe(run.scrap - price);
      run = next;
    }
    const broken = { ...run, scrap: 0, build: { parts: run.build.parts.map((p) => ({ ...p, broken: true })) } };
    expect(R.mend(broken, 1)).toMatchObject({ scrap: 0 });
    expect(R.mend(broken, 1).build.parts[1].broken).toBeUndefined();
    expect(R.leave(run).phase).toEqual({ at: 'map' });
    const late = at('forge', { act: 2, deeper: 3 });
    const first = late.phase.at === 'forge' ? late.phase.offers[0]! : null;
    expect(first!.price).toBe(Math.round(PART[first!.part].cost * 1.3 * 1.2));
  });
  it('refuses what it should', () => {
    const run = forge(), poor = { ...run, scrap: 0 }, full = { ...run, hold: Array(HOLD).fill(held('leg')) };
    const bought = R.buy(run, 0);
    for (const [r, f] of [[poor, () => R.buy(poor, 0)], [full, () => R.buy(full, 0)], [run, () => R.buy(run, 9)], [bought, () => R.buy(bought, 0)], [poor, () => R.restock(poor, U)]] as const) expect(f()).toBe(r);
    const map = start();
    expect(R.buy(map, 0)).toBe(map);
    expect(R.restock(map, U)).toBe(map);
  });
});

describe('signals', () => {
  const rich = (id: string) => signal(id, { scrap: 100 });
  it('does what the table says and goes back to the map', () => {
    expect(SIGNALS).toHaveLength(8);
    for (const s of SIGNALS) for (const c of [0, 1] as const) expect(R.answer(freeze(rich(s.id)), c, U).phase).toEqual({ at: 'map' });
    expect(R.answer(rich('boiler'), 0, U)).toMatchObject({ scrap: 70, hold: [held('tall-boiler')] });
    expect(R.answer(rich('boiler'), 1, U).scrap).toBe(115);
    const door = R.answer(rich('door'), 0, ALL);
    expect(door.lights).toBe(2);
    expect(PART[door.hold[0].part].rarity).toBe('epic');
    expect(R.answer(signal('door', { lights: 1 }), 0, U).lights).toBe(1);
    expect(R.answer(rich('recording'), 0, U).next).toEqual({ extraCamp: true });
    expect(R.answer(rich('recording'), 1, U).scrap).toBe(120);
    expect(PART[R.answer(rich('goose'), 0, U).hold[0].part].class).toBe('oddity');
    expect(R.answer(rich('time'), 0, U)).toMatchObject({ scrap: 60, actDarkDelay: 15 });
    expect(R.answer(rich('voice'), 0, U).next).toEqual({ payX: 2, foeHealthX: 1.25 });
    expect(R.answer(rich('engines'), 1, U).scrap).toBe(135);
    expect(R.answer(signal('theo', { build: { parts: STARTER.parts.map((p) => ({ ...p, broken: true })) } }), 0, U).build).toEqual(STARTER);
    expect(R.answer(rich('theo'), 1, U).scrap).toBe(110);
  });
  it('swaps the lowest engine and leaves a ship that flies', () => {
    const run = R.answer(rich('engines'), 0, U);
    expect(run.build.parts.find((p) => PART[p.part].class === 'engine')!.part).toBe('jalapeno');
    for (const hull of ['longhorn', 'jackrabbit', 'espresso']) expect(problem(R.answer(signal('engines', { build: start({ hull }).build }), 0, ALL).build)).toBeNull();
  });
  it('sells a gift when the hold is full', () => {
    const run = R.answer(signal('boiler', { scrap: 30, hold: Array(HOLD).fill(held('leg')) }), 0, U);
    expect(run.hold).toHaveLength(HOLD);
    expect(run.scrap).toBe(34);
  });
  it('refuses what you cannot pay for', () => {
    for (const id of ['boiler', 'time']) { const run = signal(id, { scrap: 29 }); expect(R.answer(run, 0, U)).toBe(run); }
    const map = start();
    expect(R.answer(map, 0, U)).toBe(map);
    const run = rich('door');
    expect(R.answer(run, 2 as 0, U)).toBe(run);
  });
  it('does not repeat', () => {
    const used = SIGNALS.slice(0, 7).map((s) => s.id);
    for (let seed = 0; seed < 20; seed++) expect(at('signal', { seed, signalsUsed: used }).phase).toEqual({ at: 'signal', id: 'theo' });
  });
});

describe('refusals', () => {
  it('off the map and out of turn', () => {
    const map = start(), flying = at('rescue'), second = { ...map, layer: 0, lane: 0 };
    expect(R.reachable(second)).toEqual([{ layer: 1, lane: 0 }, { layer: 1, lane: 1 }]);
    expect(R.reachable(flying)).toEqual([]);
    expect(R.enter(second, 2, U)).toBe(second);
    expect(R.enter(flying, 1, U)).toBe(flying);
    expect(R.finish(map, won(map), U)).toBe(map);
    expect(R.pick(map, 0)).toBe(map);
    expect(R.leave(map)).toBe(map);
    const picking = R.finish(flying, won(flying), U);
    expect(R.pick(picking, 3)).toBe(picking);
    expect(R.pick(picking, -1)).toBe(picking);
    const full = R.pick({ ...picking, hold: Array(HOLD).fill(held('leg')) }, 0);
    expect(full.hold).toHaveLength(HOLD);
    expect(full.scrap).toBeGreaterThan(picking.scrap);
  });
  it('in the yard', () => {
    const run = yard({ hold: [held('arc'), held('twin')] });
    const refused = (r: Run, f: (r: Run) => Run) => expect(f(freeze(r))).toBe(r);
    refused(run, (r) => R.place(r, 0, 2, 2));  // taken
    refused(run, (r) => R.place(r, 0, 5, 0));  // outside
    refused(run, (r) => R.place(r, 1, 4, 3));  // half outside
    refused(run, (r) => R.place(r, 0, 0.5, 3));
    refused(run, (r) => R.place(r, 2, 0, 3));
    refused(run, (r) => R.move(r, 0, 0, 5));   // the Bell
    refused(run, (r) => R.move(r, 1, 2, 2));
    refused(run, (r) => R.move(r, 1, -1, 0));
    refused(run, (r) => R.move(r, 1, 1, 1));
    refused(run, (r) => R.stow(r, 0));
    refused(run, (r) => R.stow(r, 99));
    refused(run, (r) => R.sell(r, 'build', 0));
    refused(run, (r) => R.sell(r, 'hold', 2));
    refused(run, (r) => R.mend(r, 1));         // not broken
    refused(yard({ build: { parts: STARTER.parts.map((p) => ({ ...p, broken: true })) } }), (r) => R.mend(r, 1)); // no scrap
    refused(yard({ hold: Array(HOLD).fill(held('leg')) }), (r) => R.stow(r, 1));
    refused(yard({ build: { parts: STARTER.parts.filter((p) => p.part !== 'stub') } }), R.leave);
    const map = { ...run, phase: { at: 'map' as const } };
    for (const f of [(r: Run) => R.place(r, 0, 0, 3), (r: Run) => R.move(r, 1, 0, 3), (r: Run) => R.stow(r, 1), (r: Run) => R.sell(r, 'hold', 0), (r: Run) => R.mend(r, 1)]) refused(map, f);
  });
  it('edits without changing what it was given', () => {
    const run = freeze(yard({ hold: [held('arc')], scrap: 10 }));
    const placed = R.place(run, 0, 0, 3);
    expect(placed.hold).toEqual([]);
    expect(placed.build.parts.at(-1)).toEqual({ part: 'arc', col: 0, row: 3 });
    expect(R.move(run, 1, 0, 1).build.parts[1]).toMatchObject({ col: 0, row: 1 });
    expect(R.stow(run, 1).hold).toEqual([held('arc'), held('tank')]);
    expect(R.sell(run, 'hold', 0).scrap).toBe(30);
    expect(R.sell(run, 'build', 1).scrap).toBe(24);
    const hurt = freeze(yard({ scrap: 10, build: { parts: STARTER.parts.map((p) => ({ ...p, broken: true })) } }));
    expect(R.mend(hurt, 1).scrap).toBe(0);
    expect(R.leave(run).phase).toEqual({ at: 'map' });
  });
});

describe('people', () => {
  it('are the twelve', () => {
    expect(PEOPLE.map((p) => p.id)).toEqual(['scout', 'theo', 'pip', 'juno', 'moss', 'wren', 'okra', 'dusty', 'vesper', 'tansy', 'biscuit', 'cinder']);
  });
});
