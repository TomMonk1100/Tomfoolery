import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEffects } from '../audio/effects';
import { MAX_VOICES } from '../audio/voices';
import type { Flight, SimEvent } from '../sim/types';

const param = () => ({ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), setTargetAtTime: vi.fn() });
const node = () => ({
  connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn(), onended: null,
  gain: param(), frequency: param(), Q: param(), threshold: param(), ratio: param(),
});

let made: FakeContext[] = [];
class FakeContext {
  currentTime = 0; sampleRate = 100; state = 'running'; destination = node();
  nodes: ReturnType<typeof node>[] = [];
  constructor() { made.push(this); }
  make = () => { const n = node(); this.nodes.push(n); return n; };
  createGain = this.make; createOscillator = this.make; createBufferSource = this.make;
  createBiquadFilter = this.make; createDynamicsCompressor = this.make;
  createBuffer = (_c: number, length: number) => ({ getChannelData: () => new Float32Array(length) });
  resume = vi.fn(() => Promise.resolve());
  close = vi.fn(() => Promise.resolve());
}

const at = { x: 10, y: 10 };
/** One of every SimEvent; the type check fails here when a new kind is added. */
const EVENTS: Record<SimEvent['type'], SimEvent[]> = {
  land: [{ type: 'land', pad: 0, speed: 1, grade: 'S' }, { type: 'land', pad: 0, speed: 1, grade: 'A' }, { type: 'land', pad: 0, speed: 1, grade: 'B' }],
  crash: [{ type: 'crash', why: '' }], rewind: [{ type: 'rewind' }],
  gift: [{ type: 'gift' }], star: [{ type: 'star', worth: 1, ...at }], shield: [{ type: 'shield', ...at }], burst: [{ type: 'burst', ...at }], light: [{ type: 'light', left: 2 }],
  boss: (['start', 'phase', 'stagger', 'dead', 'strike'] as const).map((what) => ({ type: 'boss' as const, what })), board: [{ type: 'board', crew: 'marlow' }], scrap: [{ type: 'scrap', amount: 1, ...at }],
  'foe-hit': [{ type: 'foe-hit', foe: 1, damage: 2, ...at }],
  'foe-dead': [{ type: 'foe-dead', foe: 1, kind: 'gnat', chain: 99, dash: true, ...at }],
  gun: ['pilot', 'sun', 'swallow', 'friend', 'train'].map((id) => ({ type: 'gun' as const, id, angle: 0, ...at })),
  spark: [{ type: 'spark', ...at }], 'near-miss': [{ type: 'near-miss', ...at }], boil: [{ type: 'boil', on: true }, { type: 'boil', on: false }],
  pack: [{ type: 'pack', ...at }], hurt: [{ type: 'hurt', ...at }], bump: [{ type: 'bump', ...at }], bite: [{ type: 'bite', ...at }], 'foe-fire': [{ type: 'foe-fire', foe: 1 }],
  ability: ['dash', 'burst', 'sunrise', 'stop', 'blackout', 'horizon', 'cavalry'].map((id) => ({ type: 'ability' as const, id })), 'pip-lost': [{ type: 'pip-lost', left: 1 }], 'dark-near': [{ type: 'dark-near' }],
  lantern: [{ type: 'lantern', thing: 1 }], 'gate-open': [{ type: 'gate-open' }],
  say: [{ type: 'say', text: '' }], won: [{ type: 'won' }], lost: [{ type: 'lost' }], zap: [{ type: 'zap', from: at, to: at, id: 'volt' }],
};
const all = Object.values(EVENTS).flat();
const flight = { foes: [], boil: 3, rewind: 0, state: 'flying', darkX: 100, ship: { x: 200, thrusting: true } } as unknown as Flight;

beforeEach(() => { made = []; vi.stubGlobal('AudioContext', FakeContext); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('effects', () => {
  it('makes nothing before unlock', () => {
    const fx = createEffects({ volume: () => 1 });
    for (const e of all) fx.on(e, flight);
    fx.update(flight, 0.1);
    fx.quiet();
    fx.dispose();
    expect(made).toHaveLength(0);
  });

  it('takes every event and every frame without throwing', () => {
    const fx = createEffects({ volume: () => 0.5 });
    fx.unlock();
    fx.unlock();
    expect(made).toHaveLength(1);
    for (const e of all) { made[0].currentTime += 1; expect(() => fx.on(e, flight)).not.toThrow(); }
    fx.update(flight, 0.1);
    fx.update(null, 0.1);
    fx.quiet();
  });

  it('caps the voices', () => {
    const fx = createEffects({ volume: () => 1 });
    fx.unlock();
    for (let i = 0; i < 20; i++) for (const e of all) fx.on(e, flight);
    expect(fx.voices).toBeGreaterThan(0);
    expect(fx.voices).toBeLessThanOrEqual(MAX_VOICES);
  });

  it('closes and disconnects on dispose', () => {
    const fx = createEffects({ volume: () => 1 });
    fx.unlock();
    for (const e of all) fx.on(e, flight);
    fx.dispose();
    expect(made[0].close).toHaveBeenCalled();
    expect(fx.voices).toBe(0);
    for (const n of made[0].nodes) expect(n.disconnect).toHaveBeenCalled();
  });
});
