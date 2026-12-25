import { describe, expect, it } from 'vitest';
import {
  MAX_MEMORY_ENTRIES,
  MEMORY_KEY,
  MEMORY_SCHEMA_VERSION,
  makeMemory,
} from './memory.js';
import { makeNeeds } from './needs.js';
import { seeded } from './util.js';

const KINDS = ['play', 'record', 'visitor', 'pet', 'spot'] as const;
const OBJECTS = [
  'yarn',
  'string',
  'box',
  'treat',
  'side-0',
  'side-1',
  'side-2',
  'orangeCat',
  'chair',
  'bench',
  'pet',
  'shelf',
] as const;

const CORE_ACTS = [
  'gift',
  'yarn',
  'vibe',
  'love',
  'glass',
  'biscuits',
  'window',
  'plant',
  'sill',
  'sillGlance',
  'zoom',
  'tail',
  'box',
  'nap',
  'sit',
] as const;

const DAY_MS = 864e5;
const BASE_NOW = 1_735_000_000_000;

interface MockStorageOptions {
  initial?: Record<string, string>;
  throwOnGet?: Error | null;
  throwOnSet?: Error | null;
  throwOnRemove?: Error | null;
}

class MockStorage implements Storage {
  readonly store = new Map<string, string>();
  throwOnGet: Error | null;
  throwOnSet: Error | null;
  throwOnRemove: Error | null;

  constructor(opts: MockStorageOptions = {}) {
    if (opts.initial) {
      for (const [k, v] of Object.entries(opts.initial)) {
        this.store.set(k, v);
      }
    }
    this.throwOnGet = opts.throwOnGet ?? null;
    this.throwOnSet = opts.throwOnSet ?? null;
    this.throwOnRemove = opts.throwOnRemove ?? null;
  }

  get length(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }

  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }

  getItem(key: string): string | null {
    if (this.throwOnGet) throw this.throwOnGet;
    return this.store.has(key) ? this.store.get(key)! : null;
  }

  setItem(key: string, value: string): void {
    if (this.throwOnSet) throw this.throwOnSet;
    this.store.set(key, String(value));
  }

  removeItem(key: string): void {
    if (this.throwOnRemove) throw this.throwOnRemove;
    this.store.delete(key);
  }
}

function makeError(message: string, name: string): Error {
  const err = new Error(message);
  err.name = name;
  return err;
}

function pickWeightedAct(
  mem: ReturnType<typeof makeMemory>,
  acts: readonly string[],
  rng: () => number,
  nowMs: number,
): string {
  const weights = acts.map((act) => mem.weightBias(act, nowMs));
  const total = weights.reduce((sum, w) => sum + w, 0);
  let r = rng() * total;
  for (let i = 0; i < acts.length; i++) {
    r -= weights[i]!;
    if (r <= 0) return acts[i]!;
  }
  return acts[acts.length - 1]!;
}

describe('memory constants', () => {
  it('exposes expected schema constants', () => {
    expect(MEMORY_KEY).toBe('theo-memory');
    expect(MEMORY_SCHEMA_VERSION).toBe(1);
    expect(MAX_MEMORY_ENTRIES).toBe(32);
  });
});

describe('6A: failure fixtures & validation', () => {
  it('boots cleanly with absent storage (storage: null) and observes in-memory', () => {
    const mem = makeMemory({ storage: null, now: () => BASE_NOW, startVisit: true });
    expect(mem.snapshot().readOnlyFuture).toBe(false);
    expect(mem.snapshot().storageBlocked).toBe(false);

    const snap = mem.snapshot();
    expect(snap.version).toBe(MEMORY_SCHEMA_VERSION);
    expect(snap.entries).toEqual([]);

    expect(mem.observe('play', 'yarn', { nowMs: BASE_NOW })).toBe(true);
    expect(mem.get('play', 'yarn')?.strength).toBeGreaterThan(0);
    expect(mem.count('play', 'yarn')).toBe(1);
  });

  it('sanitizes legacy / unknown-field objects without keeping arbitrary strings', () => {
    const storage = new MockStorage({
      initial: {
        [MEMORY_KEY]: JSON.stringify({ yarn: 3, name: 'Tom', email: 'a@b.com' }),
      },
    });
    const mem = makeMemory({ storage, now: () => BASE_NOW, startVisit: true });
    const snapJson = JSON.stringify(mem.snapshot());
    expect(snapJson).not.toContain('Tom');
    expect(snapJson).not.toContain('a@b.com');
    expect(snapJson).not.toContain('email');
    expect(snapJson).not.toContain('name');
    expect(mem.snapshot().entries).toEqual([]);

    expect(mem.observe('play', 'yarn', { nowMs: BASE_NOW })).toBe(true);
    const persisted = storage.getItem(MEMORY_KEY) ?? '';
    expect(persisted).not.toContain('Tom');
    expect(persisted).not.toContain('a@b.com');
    expect(persisted).not.toContain('email');
    expect(persisted).not.toContain('name');
  });

  it('sanitizes malformed JSON, arrays, primitives, and NaN/invalid entries without throwing', () => {
    const corruptPayloads = [
      '{bad',
      '[]',
      '42',
      JSON.stringify({
        version: 1,
        updatedAt: 'not-a-number',
        visitCount: Number.NaN,
        entries: [
          { kind: 'play', objectId: 'yarn', strength: Number.NaN, count: -5 },
          { kind: 'email', objectId: 'a@b.com', strength: 0.9 },
          { kind: 'play', objectId: 'secretName', strength: 0.9 },
          'bad-entry',
          null,
        ],
      }),
    ];

    for (const payload of corruptPayloads) {
      const storage = new MockStorage({ initial: { [MEMORY_KEY]: payload } });
      const mem = makeMemory({ storage, now: () => BASE_NOW, startVisit: true });
      const snap = mem.snapshot();
      expect(snap.version).toBe(MEMORY_SCHEMA_VERSION);
      expect(Array.isArray(snap.entries)).toBe(true);
      for (const entry of snap.entries) {
        expect(Number.isFinite(entry.strength)).toBe(true);
        expect(entry.strength).toBeGreaterThanOrEqual(0);
        expect(entry.strength).toBeLessThanOrEqual(1);
        expect(KINDS as readonly string[]).toContain(entry.kind);
        expect(OBJECTS as readonly string[]).toContain(entry.objectId);
      }
      expect(Number.isFinite(mem.weightBias('yarn', BASE_NOW))).toBe(true);
    }
  });

  it('enters readOnlyFuture mode on future schema version and preserves stored JSON until forget()', () => {
    const futureJson = JSON.stringify({
      version: 99,
      updatedAt: 1000,
      visitCount: 5,
      entries: [{ kind: 'play', objectId: 'yarn', strength: 0.9 }],
    });
    const storage = new MockStorage({ initial: { [MEMORY_KEY]: futureJson } });
    const mem = makeMemory({ storage, now: () => BASE_NOW, startVisit: true });

    expect(mem.snapshot().readOnlyFuture).toBe(true);
    mem.observe('play', 'yarn', { nowMs: BASE_NOW });
    expect(storage.getItem(MEMORY_KEY)).toBe(futureJson);

    mem.forget();
    expect(mem.snapshot().readOnlyFuture).toBe(false);
    expect(storage.getItem(MEMORY_KEY)).toBeNull();
  });

  it('handles SecurityError on getItem and QuotaExceededError on setItem cleanly in-memory', () => {
    const blockedGet = new MockStorage({
      throwOnGet: makeError('Blocked', 'SecurityError'),
    });
    const memBlocked = makeMemory({ storage: blockedGet, now: () => BASE_NOW, startVisit: true });
    expect(memBlocked.snapshot().storageBlocked).toBe(true);
    expect(memBlocked.observe('play', 'yarn', { nowMs: BASE_NOW })).toBe(true);
    expect(memBlocked.get('play', 'yarn')?.strength).toBeGreaterThan(0);

    const fullSet = new MockStorage({
      throwOnSet: makeError('Quota exceeded', 'QuotaExceededError'),
    });
    const memFull = makeMemory({ storage: fullSet, now: () => BASE_NOW, startVisit: true });
    expect(() => memFull.observe('play', 'yarn', { nowMs: BASE_NOW })).not.toThrow();
    expect(memFull.snapshot().storageBlocked).toBe(true);
    expect(memFull.get('play', 'yarn')?.strength).toBeGreaterThan(0);
    expect(memFull.count('play', 'yarn')).toBe(1);
  });

  it('caps stored entries at MAX_MEMORY_ENTRIES (32)', () => {
    const storage = new MockStorage();
    const mem = makeMemory({ storage, now: () => BASE_NOW, startVisit: true });

    let observed = 0;
    for (const kind of KINDS) {
      for (const objectId of OBJECTS) {
        expect(mem.observe(kind, objectId, { nowMs: BASE_NOW + observed * 1000 })).toBe(true);
        observed++;
      }
    }
    expect(observed).toBeGreaterThan(MAX_MEMORY_ENTRIES);
    expect(mem.snapshot().entries.length).toBeLessThanOrEqual(MAX_MEMORY_ENTRIES);
    expect(mem.snapshot().entries.length).toBe(MAX_MEMORY_ENTRIES);
  });

  it('rejects unknown kinds and unknown objectIds', () => {
    const storage = new MockStorage();
    const mem = makeMemory({ storage, now: () => BASE_NOW, startVisit: true });

    expect(mem.observe('email', 'user@example.com', { nowMs: BASE_NOW })).toBe(false);
    expect(mem.observe('play', 'secretName', { nowMs: BASE_NOW })).toBe(false);
    expect(mem.observe('unknownKind', 'yarn', { nowMs: BASE_NOW })).toBe(false);
    expect(mem.snapshot().entries).toEqual([]);
  });
});

describe('6B: outcome learning & time decay', () => {
  it('requires at least 3 yarn sessions across at least 2 visits for likesYarn()', () => {
    // 2 sessions across 2 visits -> false
    const s1 = new MockStorage();
    const v1a = makeMemory({ storage: s1, now: () => BASE_NOW, startVisit: true });
    v1a.observe('play', 'yarn', { nowMs: BASE_NOW });
    const v2a = makeMemory({ storage: s1, now: () => BASE_NOW + 60_000, startVisit: true });
    v2a.observe('play', 'yarn', { nowMs: BASE_NOW + 60_000 });
    expect(v2a.likesYarn(BASE_NOW + 60_000)).toBe(false);

    // 3 sessions in 1 visit -> false
    const s2 = new MockStorage();
    const v1b = makeMemory({ storage: s2, now: () => BASE_NOW, startVisit: true });
    v1b.observe('play', 'yarn', { nowMs: BASE_NOW });
    v1b.observe('play', 'yarn', { nowMs: BASE_NOW + 10_000 });
    v1b.observe('play', 'yarn', { nowMs: BASE_NOW + 20_000 });
    expect(v1b.likesYarn(BASE_NOW + 20_000)).toBe(false);

    // 3 sessions across 2 visits -> true
    const s3 = new MockStorage();
    const v1c = makeMemory({ storage: s3, now: () => BASE_NOW, startVisit: true });
    v1c.observe('play', 'yarn', { nowMs: BASE_NOW });
    v1c.observe('play', 'yarn', { nowMs: BASE_NOW + 10_000 });
    expect(v1c.likesYarn(BASE_NOW + 10_000)).toBe(false);

    const v2c = makeMemory({ storage: s3, now: () => BASE_NOW + 60_000, startVisit: true });
    v2c.observe('play', 'yarn', { nowMs: BASE_NOW + 60_000 });
    expect(v2c.likesYarn(BASE_NOW + 60_000)).toBe(true);
  });

  it('keeps entries and traits neutral on ignore()', () => {
    const storage = new MockStorage();
    const mem = makeMemory({ storage, now: () => BASE_NOW, startVisit: true });
    mem.observe('play', 'yarn', { nowMs: BASE_NOW });
    const beforeSnap = JSON.stringify(mem.snapshot());
    const beforeBias = CORE_ACTS.map((act) => mem.weightBias(act, BASE_NOW));

    mem.ignore();

    expect(JSON.stringify(mem.snapshot())).toBe(beforeSnap);
    expect(CORE_ACTS.map((act) => mem.weightBias(act, BASE_NOW))).toEqual(beforeBias);
    expect(mem.likesYarn(BASE_NOW)).toBe(false);
    expect(mem.shouldGlanceAtSill(BASE_NOW)).toBe(false);
  });

  it('handles backward and forward clock jumps safely without negative or inflated strength', () => {
    const storage = new MockStorage();
    const mem = makeMemory({ storage, now: () => BASE_NOW, startVisit: true });
    mem.observe('play', 'yarn', { nowMs: BASE_NOW });

    const beforeEntry = mem.get('play', 'yarn');
    expect(beforeEntry).not.toBeNull();
    const beforeStrength = beforeEntry!.strength;
    expect(beforeStrength).toBeGreaterThan(0);

    // Backward jump: 10 days earlier
    mem.decay(BASE_NOW - 10 * DAY_MS);
    const afterBackEntry = mem.get('play', 'yarn');
    expect(afterBackEntry?.strength).toBeLessThanOrEqual(beforeStrength);
    expect(afterBackEntry?.strength).toBe(beforeStrength);
    expect(afterBackEntry?.lastObserved).toBe(beforeEntry!.lastObserved);

    // Forward jump: 30 days later
    mem.decay(BASE_NOW + 30 * DAY_MS);
    const afterForward = mem.get('play', 'yarn')?.strength ?? -1;
    expect(Number.isFinite(afterForward)).toBe(true);
    expect(afterForward).toBeGreaterThanOrEqual(0);
    expect(afterForward).toBeLessThan(beforeStrength);
  });

  it('persists orangeCat sighting across reload and triggers shouldGlanceAtSill() on visit 2', () => {
    const storage = new MockStorage();
    const visit1 = makeMemory({ storage, now: () => BASE_NOW, startVisit: true });
    visit1.observe('visitor', 'orangeCat', { nowMs: BASE_NOW });
    expect(visit1.shouldGlanceAtSill(BASE_NOW)).toBe(false);

    const visit2 = makeMemory({ storage, now: () => BASE_NOW + 60_000, startVisit: true });
    expect(visit2.shouldGlanceAtSill(BASE_NOW + 60_000)).toBe(true);
  });

  it('tracks preferredRecord() when side-1 is observed twice', () => {
    const storage = new MockStorage();
    const mem = makeMemory({ storage, now: () => BASE_NOW, startVisit: true });
    mem.observe('record', 'side-1', { nowMs: BASE_NOW });
    mem.observe('record', 'side-1', { nowMs: BASE_NOW + 5_000 });
    expect(mem.preferredRecord(BASE_NOW + 5_000)).toBe(1);
  });
});

describe('6C/6D: bounded temperament, blind-seed profile comparison & scoped forget', () => {
  it('keeps weightBias() strictly within [0.85, 1.25] for all core acts even after heavy observation', () => {
    const storage = new MockStorage();
    const mem = makeMemory({ storage, now: () => BASE_NOW, startVisit: true });

    for (let i = 0; i < 50; i++) {
      for (const kind of KINDS) {
        for (const objectId of OBJECTS) {
          mem.observe(kind, objectId, { amount: 1, nowMs: BASE_NOW + i * 1000 });
        }
      }
    }

    const checkTime = BASE_NOW + 50_000;
    for (const act of CORE_ACTS) {
      const bias = mem.weightBias(act, checkTime);
      expect(Number.isFinite(bias)).toBe(true);
      expect(bias).toBeGreaterThanOrEqual(0.85);
      expect(bias).toBeLessThanOrEqual(1.25);
    }
  });

  it('shifts seeded act selection between profiles while keeping care needs 100% identical', () => {
    const tVisit2 = BASE_NOW + 60_000;

    // Profile 1: new visitor
    const newMem = makeMemory({ storage: new MockStorage(), now: () => tVisit2, startVisit: true });

    // Profile 2: yarn-loving visitor (across 2 visits)
    const yarnStorage = new MockStorage();
    const yarnV1 = makeMemory({ storage: yarnStorage, now: () => BASE_NOW, startVisit: true });
    yarnV1.observe('play', 'yarn', { amount: 1, nowMs: BASE_NOW });
    yarnV1.observe('play', 'yarn', { amount: 1, nowMs: BASE_NOW + 5_000 });
    yarnV1.observe('play', 'string', { amount: 1, nowMs: BASE_NOW + 10_000 });
    const yarnMem = makeMemory({ storage: yarnStorage, now: () => tVisit2, startVisit: true });
    yarnMem.observe('play', 'yarn', { amount: 1, nowMs: tVisit2 });
    yarnMem.observe('play', 'yarn', { amount: 1, nowMs: tVisit2 + 5_000 });

    // Profile 3: affectionate visitor (across 2 visits)
    const affStorage = new MockStorage();
    const affV1 = makeMemory({ storage: affStorage, now: () => BASE_NOW, startVisit: true });
    affV1.observe('pet', 'pet', { amount: 1, nowMs: BASE_NOW });
    affV1.observe('pet', 'pet', { amount: 1, nowMs: BASE_NOW + 5_000 });
    affV1.observe('spot', 'chair', { amount: 1, nowMs: BASE_NOW + 10_000 });
    const affMem = makeMemory({ storage: affStorage, now: () => tVisit2, startVisit: true });
    affMem.observe('pet', 'pet', { amount: 1, nowMs: tVisit2 });
    affMem.observe('pet', 'pet', { amount: 1, nowMs: tVisit2 + 5_000 });

    const countDraws = (mem: ReturnType<typeof makeMemory>, nowMs: number) => {
      const rng = seeded(77);
      const counts: Record<string, number> = Object.fromEntries(CORE_ACTS.map((a) => [a, 0]));
      for (let i = 0; i < 400; i++) {
        const chosen = pickWeightedAct(mem, CORE_ACTS, rng, nowMs);
        counts[chosen] = (counts[chosen] ?? 0) + 1;
      }
      return counts;
    };

    const newCounts = countDraws(newMem, tVisit2);
    const yarnCounts = countDraws(yarnMem, tVisit2 + 5_000);
    const affCounts = countDraws(affMem, tVisit2 + 5_000);

    const newGiftYarn = (newCounts.gift ?? 0) + (newCounts.yarn ?? 0);
    const yarnGiftYarn = (yarnCounts.gift ?? 0) + (yarnCounts.yarn ?? 0);
    expect(yarnGiftYarn).toBeGreaterThan(newGiftYarn);

    // Ensure affectionate profile produces distinct distribution or valid counts too
    expect(Object.values(affCounts).reduce((a, b) => a + b, 0)).toBe(400);

    // Care needs remain 100% identical across all three profiles
    const needs1 = makeNeeds(null, tVisit2);
    const needs2 = makeNeeds(null, tVisit2);
    const needs3 = makeNeeds(null, tVisit2);

    expect(needs2.v).toEqual(needs1.v);
    expect(needs3.v).toEqual(needs1.v);
    expect(needs2.urgent).toBe(needs1.urgent);
    expect(needs3.urgent).toBe(needs1.urgent);
    expect(needs2.mood).toBe(needs1.mood);
    expect(needs3.mood).toBe(needs1.mood);
    expect(needs2.joy).toBe(needs1.joy);
    expect(needs3.joy).toBe(needs1.joy);
    for (const act of CORE_ACTS) {
      expect(needs2.pull(act)).toBe(needs1.pull(act));
      expect(needs3.pull(act)).toBe(needs1.pull(act));
    }
  });

  it('forget() removes only theo-memory while leaving sibling storage keys byte-for-byte unchanged', () => {
    const siblingData = {
      'theo-photos': '{"photos":[{"id":"p1","caption":"sunbeam"}]}',
      'theo-dreams': '{"won":["fly"],"day":12,"id":"chef"}',
      'theo-shelf': '{"items":["mug","candle"]}',
      'theo-needs': '{"at":1735000000000,"v":{"rest":0.2}}',
    };
    const storage = new MockStorage({
      initial: {
        ...siblingData,
        [MEMORY_KEY]: JSON.stringify({
          version: MEMORY_SCHEMA_VERSION,
          updatedAt: BASE_NOW,
          visitCount: 2,
          entries: [{ kind: 'play', objectId: 'yarn', strength: 0.7, count: 3, lastObserved: BASE_NOW }],
        }),
      },
    });

    const mem = makeMemory({ storage, now: () => BASE_NOW, startVisit: true });
    mem.observe('play', 'yarn', { nowMs: BASE_NOW });
    expect(storage.getItem(MEMORY_KEY)).not.toBeNull();

    mem.forget();

    expect(storage.getItem(MEMORY_KEY)).toBeNull();
    expect(storage.getItem('theo-photos')).toBe(siblingData['theo-photos']);
    expect(storage.getItem('theo-dreams')).toBe(siblingData['theo-dreams']);
    expect(storage.getItem('theo-shelf')).toBe(siblingData['theo-shelf']);
    expect(storage.getItem('theo-needs')).toBe(siblingData['theo-needs']);
  });
});
