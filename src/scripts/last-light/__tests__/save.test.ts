import { describe, expect, it } from 'vitest';
import { FIRST_CARDS } from '../data/sky';
import { load, store } from '../save';
import { newRun } from '../sim/run';

const box = (start: Record<string, string> = {}) => { const data = { ...start }; return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v; } }; };
describe('the save', () => {
  it('comes back as it was, run and all', () => {
    const at = box(), save = load(at);
    Object.assign(save, { starlight: 42, lit: ['light1'], hour: 3, people: ['marlow'], run: newRun({ seed: 1, difficulty: 'pilot', unlocked: FIRST_CARDS }) });
    store(save, at);
    expect(load(at)).toEqual(save);
  });
  it('survives nonsense', () => {
    for (const bad of ['', '{', '[]', 'null', '{"version":2,"hour":"x","lit":7,"run":{"version":2}}', '{"version":2,"hour":99,"starlight":-5,"lit":["nope"],"people":["nobody"]}']) {
      const s = load(box({ 'last-light-v2': bad }));
      expect(s.hour).toBeLessThanOrEqual(12);
      expect([s.starlight, s.lit, s.people, s.run]).toEqual([0, [], [], null]);
    }
    expect(load(undefined).hour).toBe(0);
  });
  it('keeps the chosen ship and the run through the ships’ new names', () => {
    const at = box(), run = { ...newRun({ seed: 1, difficulty: 'pilot', unlocked: FIRST_CARDS }), frame: 'grandpa' };
    store({ ...load(at), frame: 'bus', run }, at);
    expect([load(at).frame, load(at).run?.frame]).toEqual(['ferry', 'guard']);
  });
  it('brings over the first playtests, and leaves their save and the old game’s alone', () => {
    const old = { 'last-light-v1': JSON.stringify({ version: 1, stars: ['a', 'b'], seen: ['home:theo', 'taught'], best: { pilot: { won: true } } }), 'lander-sfx-vol': '30' };
    const at = box(old), s = load(at);
    expect([s.starlight, s.hour, s.people, s.settings.effects]).toEqual([6, 1, ['marlow'], 0.3]);
    store(s, at);
    expect(at.data).toMatchObject(old);
  });
});
