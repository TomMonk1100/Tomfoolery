import { describe, expect, it } from 'vitest';
import { DREAMS, makeDreams } from './dreams.js';
import { NEEDS, SLEEP, makeNeeds } from './needs.js';

const dreams = makeDreams as unknown as (saved: any, day: number, keep?: (s: any) => void) => any;
const wait = (n: any, minutes: number, about = { asleep: false, doing: 'sit' }) => { for (let s = 0; s < minutes * 60; s++) n.update(1, about); };

describe('what Theo needs', () => {
  it('leaves him worn out after half an hour awake, and right again after 15 minutes asleep', () => {
    const n = makeNeeds({ v: { rest: 0 } }); wait(n, NEEDS.rest.every); expect(n.v.rest).toBeCloseTo(1, 2); expect(n.spent).toBe(true); expect(n.urgent).toBe('rest'); expect(n.mood).toBe('sleepy');
    wait(n, SLEEP, { asleep: true, doing: 'nap' }); expect(n.v.rest).toBeCloseTo(0, 2); expect(n.napped).toBeCloseTo(15, 0);
  });
  it('counts naps in pieces, and forgets the ones over an hour old', () => {
    const n = makeNeeds(null); for (let i = 0; i < 3; i++) { wait(n, 4, { asleep: true, doing: 'nap' }); wait(n, 5); } expect(n.napped).toBeCloseTo(12, 0); wait(n, 61); expect(n.napped).toBe(0);
  });
  it('makes him want what he is short of', () => {
    const n = makeNeeds({ v: { play: 0.9, comfort: 0.1 } }); expect(n.pull('zoom')).toBeGreaterThan(3); expect(n.pull('wash')).toBeLessThan(1); const was = n.v.play; n.did('zoom', 9); expect(n.v.play).toBeLessThan(was); n.did('zoom', 1); expect(n.v.play).toBeCloseTo(was - 0.45);
  });
  it('stays within bounds and settles while nobody is there', () => {
    const n = makeNeeds({ v: Object.fromEntries(Object.keys(NEEDS).map((k) => [k, 5])) }); n.scare(9); for (const v of Object.values(n.v) as number[]) expect(v).toBeLessThanOrEqual(1); n.away(600); for (const k in NEEDS) expect(n.v[k]).toBeCloseTo((NEEDS as any)[k].home, 2);
  });
});

describe('what Theo wants to be', () => {
  it('changes every day, whatever has come true already', () => {
    let saved: any = null, last = ''; for (let day = 20000; day < 20040; day++) { const d = dreams(saved, day, (s: any) => { saved = JSON.parse(JSON.stringify(s)); }); expect(d.id).not.toBe(last); last = d.id; if (day % 3 === 0) d.win(); }
    expect(saved.won.length).toBe(Object.keys(DREAMS).length);
  });
  it('keeps the same dream all day and remembers how far he got', () => {
    let saved: any = null; const keep = (s: any) => { saved = JSON.parse(JSON.stringify(s)); }, a = dreams(null, 7, keep); expect(a.saw(a.it.clues[0].by[0])).toBe(true); const b = dreams(saved, 7, keep); expect(b.id).toBe(a.id); expect(b.found).toEqual([0]);
  });
  it('comes true after four clues, not all at once', () => {
    const d = dreams(null, 3); expect(d.acted('', 0)).toBe(true); expect(d.acted('', 1)).toBe(false); for (const i of [1, 2, 3]) { d.update(60); expect(d.acted('', i)).toBe(true); } expect(d.takeNews().done).toBe(true); d.win(); expect(d.wear).toBe(d.id); expect(d.change()).toBe(null);
  });
  it('still comes true if he was interrupted, or the page was closed, after the last clue', () => {
    let saved: any = null; const keep = (s: any) => { saved = JSON.parse(JSON.stringify(s)); }, a = dreams(null, 7, keep); for (const i of [0, 1, 2, 3]) { a.update(60); a.acted('', i); } expect(a.takeNews()).toEqual({ done: true }); expect(a.takeNews()).toEqual({ done: true });
    const b = dreams(saved, 7, keep); expect(b.done).toBe(false); expect(b.takeNews()).toEqual({ done: true });
    // The next day he finishes that one first, and only then moves on.
    const c = dreams(saved, 8, keep); expect(c.id).toBe(a.id); expect(c.takeNews()).toEqual({ done: true }); c.win(); expect(c.takeNews()).toBe(null); expect(c.wear).toBe(a.id); expect(c.wake(8)).toBe(false); expect(c.wake(9)).toBe(true); expect(c.id).not.toBe(a.id);
  });
  it('gives every clue a way to be found', () => { for (const d of Object.values(DREAMS) as any[]) { expect(d.clues).toHaveLength(4); for (const c of d.clues) expect(c.by.length && c.try && c.say).toBeTruthy(); } });
  it('another() moves to the next unearned dream on the same day while keeping the hat', () => {
    let saved: any = null; const keep = (s: any) => { saved = JSON.parse(JSON.stringify(s)); };
    const order = Object.keys(DREAMS), d = dreams(null, 0, keep), firstId = d.id;
    for (const i of [0, 1, 2, 3]) { d.update(60); d.acted('', i); }
    d.win(); expect(d.wear).toBe(firstId); expect(d.done).toBe(true);
    const expectedNext = order[(order.indexOf(firstId) + 1) % order.length];
    const nextId = d.another();
    expect(nextId).toBe(expectedNext); expect(d.id).toBe(expectedNext); expect(d.done).toBe(false);
    expect(d.wear).toBe(firstId); expect(saved.wear).toBe(firstId); expect(saved.day).toBe(0);
  });
  it('another(wantId) moves to an explicit dream and preserves partial clues for unearned dreams', () => {
    let saved: any = null; const keep = (s: any) => { saved = JSON.parse(JSON.stringify(s)); };
    const order = Object.keys(DREAMS), d = dreams(null, 2, keep), firstId = d.id;
    d.update(60); expect(d.acted('', 0)).toBe(true); d.update(60); expect(d.acted('', 2)).toBe(true);
    expect(d.found).toEqual([0, 2]);
    const otherId = order.find((x) => x !== firstId)!;
    expect(d.another(otherId)).toBe(otherId); expect(d.id).toBe(otherId); expect(d.found).toEqual([]);
    expect(d.another(firstId)).toBe(firstId); expect(d.id).toBe(firstId); expect(d.found).toEqual([0, 2]);
    expect(saved.replay).toBe(false);
  });
  it('another() enters replay mode for won dreams, collects all 4 clues, and win() exits cleanly without duplicates', () => {
    let saved: any = null; const keep = (s: any) => { saved = JSON.parse(JSON.stringify(s)); };
    const allIds = Object.keys(DREAMS), d = dreams({ won: [...allIds], day: 5, id: 'fly', wear: 'fly' }, 5, keep);
    expect(d.done).toBe(true); expect(d.won).toHaveLength(allIds.length);
    const replayed = d.another();
    expect(replayed).not.toBe('fly'); expect(d.done).toBe(false); expect(d.found).toEqual([]);
    expect(saved.replay).toBe(true); expect(d.wear).toBe('fly');
    for (const i of [0, 1, 2, 3]) { d.update(60); expect(d.acted('', i)).toBe(true); }
    expect(d.found).toEqual([0, 1, 2, 3]); expect(d.takeNews()).toEqual({ done: true });
    d.win();
    expect(d.done).toBe(true); expect(d.wear).toBe(replayed); expect(saved.replay).toBe(false);
    expect(d.won).toHaveLength(allIds.length); expect(new Set(d.won).size).toBe(allIds.length);
  });
  it('another(wonId) enters replay mode even before all dreams are won, and wake(nextDay) resets replay', () => {
    let saved: any = null; const keep = (s: any) => { saved = JSON.parse(JSON.stringify(s)); };
    const d = dreams({ won: ['fly'], day: 5, id: 'chef', wear: 'fly' }, 5, keep);
    expect(d.another('fly')).toBe('fly'); expect(d.done).toBe(false); expect(d.found).toEqual([]);
    expect(saved.replay).toBe(true); expect(d.wear).toBe('fly');
    expect(d.wake(6)).toBe(true);
    expect(saved.replay).toBe(false); expect(d.id).not.toBe('fly'); expect(d.done).toBe(false);

    // Also when all 8 are won, wake(nextDay) resets replay to false.
    const allIds = Object.keys(DREAMS), d2 = dreams({ won: [...allIds], day: 10, id: 'fly', wear: 'fly' }, 10, keep);
    d2.another(); expect(saved.replay).toBe(true); expect(d2.done).toBe(false);
    expect(d2.wake(11)).toBe(true); expect(saved.replay).toBe(false); expect(d2.done).toBe(true);
  });
});

describe('saved-data validation', () => {
  it('sanitizes null, corrupt, out-of-range, and future-dated saved needs', () => {
    const cases: any[] = [
      null,
      'corrupt',
      { at: 'bad', v: { rest: NaN, food: 99, water: -5 } },
      { at: Date.now() + 1e9 },
    ];
    for (const saved of cases) {
      const n = makeNeeds(saved);
      expect(Object.keys(n.v)).toHaveLength(8);
      for (const k of Object.keys(NEEDS)) {
        expect(Number.isFinite(n.v[k])).toBe(true);
        expect(Number.isNaN(n.v[k])).toBe(false);
        expect(n.v[k]).toBeGreaterThanOrEqual(0);
        expect(n.v[k]).toBeLessThanOrEqual(1);
      }
    }
    const clamped = makeNeeds({ at: 'bad', v: { rest: NaN, food: 99, water: -5 } } as any);
    expect(clamped.v.rest).toBe(NEEDS.rest.home);
    expect(clamped.v.food).toBe(1);
    expect(clamped.v.water).toBe(0);
  });

  it('sanitizes corrupt dream saves, filters invalid entries, and preserves valid progress', () => {
    for (const saved of [
      null,
      'corrupt' as any,
      { won: null, found: null, wear: 'nonexistent', id: 'bad', day: NaN },
    ]) {
      const d = dreams(saved, 100);
      expect(Object.keys(DREAMS)).toContain(d.id);
      expect(d.won).toEqual([]);
      expect(d.wear).toBeNull();
      expect(d.found).toEqual([]);
    }

    let kept: any = null;
    const partialSaved = {
      id: 'fly',
      day: 100,
      found: { fly: [-1, 0, 0, 99, 'x'] },
      won: ['fly', 'invalid'],
      wear: 'invalid',
    };
    const d = dreams(partialSaved, 100, (s: any) => { kept = JSON.parse(JSON.stringify(s)); });
    expect(d.id).toBe('fly');
    expect(d.won).toEqual(['fly']);
    expect(d.wear).toBeNull();
    d.put(null);
    expect(kept.found.fly).toEqual([0]);

    const replaying = dreams({ ...partialSaved, replay: true }, 100);
    expect(replaying.won).toEqual(['fly']);
    expect(replaying.wear).toBeNull();
    expect(replaying.found).toEqual([0]);

    expect(DREAMS).toHaveProperty('pioneer');
    expect(DREAMS).not.toHaveProperty('wizard');
    const legacy = dreams({ id: 'wizard', day: 100, found: { wizard: [0, 1] }, won: ['wizard', 'chef'], wear: 'wizard' }, 100);
    expect(legacy.id).not.toBe('wizard');
    expect(Object.keys(DREAMS)).toContain(legacy.id);
    expect(legacy.won).toEqual(['chef']);
    expect(legacy.wear).toBeNull();
  });
});
