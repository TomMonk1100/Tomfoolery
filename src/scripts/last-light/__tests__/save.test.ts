import { describe, expect, it } from 'vitest';
import { STARTING_PARTS, UNLOCK_ORDER } from '../data/stars';
import { DEFAULT_SETTINGS, load, store, unlockedParts } from '../save';
import { PART, PARTS } from '../sim/parts';
import { newRun } from '../sim/run';

function memory(init: Record<string, string> = {}) {
  const data = new Map(Object.entries(init)), written: string[] = [];
  return { data, written, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { written.push(k); data.set(k, v); } };
}
const fresh = { version: 1, stars: [], best: {}, settings: DEFAULT_SETTINGS, seen: [], run: null };

describe('save', () => {
  it('turns broken or foreign data into a fresh save', () => {
    for (const bad of ['', '{', 'null', '7', '"x"', '[]', '{"version":2,"stars":["a"]}', '{"stars":["a"]}'])
      expect(load(memory({ 'last-light-v1': bad }))).toEqual(fresh);
    expect(load(undefined)).toEqual(fresh);
    const blocked = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } };
    expect(load(blocked)).toEqual(fresh);
    expect(() => store(load(blocked), blocked)).not.toThrow();
  });
  it('drops a broken run and keeps the stars', () => {
    const run = newRun({ seed: 1, difficulty: 'pilot', unlocked: STARTING_PARTS });
    for (const bad of [{ version: 1 }, { ...run, build: { parts: [{ part: 'nope', col: 0, row: 0 }] } }, { ...run, map: [] }, { ...run, scrap: 'lots' }]) {
      const s = load(memory({ 'last-light-v1': JSON.stringify({ version: 1, stars: ['scout'], run: bad }) }));
      expect(s.run).toBeNull();
      expect(s.stars).toEqual(['scout']);
    }
  });
  it('reads the old settings and never writes the old keys', () => {
    const m = memory({ 'lander-music-vol': '30', 'lander-sfx-vol': '0', 'lander-touch-layout': 'classic' });
    const s = load(m);
    expect(s.settings).toMatchObject({ music: 0.3, effects: 0, touch: 'classic' });
    store(s, m);
    expect(m.written).toEqual(['last-light-v1']);
    m.data.set('lander-music-vol', '90');
    expect(load(m).settings.music).toBe(0.3);
  });
  it('returns what was stored', () => {
    const m = memory();
    const save = { ...load(m), stars: ['scout'], seen: ['flicker'], best: { pilot: { act: 1, layer: 2, home: 3, won: false } }, run: newRun({ seed: 9, difficulty: 'ace', unlocked: STARTING_PARTS }) };
    store(save, m);
    expect(load(m)).toEqual(save);
  });
  it('unlocks a thing for every second star', () => {
    expect(STARTING_PARTS).toContain('core');
    expect(STARTING_PARTS).toHaveLength(37);
    expect(UNLOCK_ORDER).toHaveLength(18);
    expect(unlockedParts(['a'])).toEqual(STARTING_PARTS);
    expect(unlockedParts(['a', 'a'])).toEqual(STARTING_PARTS);
    expect(unlockedParts(['a', 'b'])).toContain('noodle');
    const six = unlockedParts(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(six).toContain('skate');
    expect(six).not.toContain('longhorn');
    const all = unlockedParts(Array.from({ length: 36 }, (_, i) => `s${i}`));
    expect([...all].sort()).toEqual(PARTS.map((p) => p.id).sort());
    expect(all.every((id) => PART[id])).toBe(true);
  });
});
