import { describe, expect, it } from 'vitest';
import { ATT_PRIORITY, makeAttention, stageWeights } from './attention.js';

describe('stageWeights', () => {
  it('orders ear > eyes > head > shoulders during ramp-up and settles to 1', () => {
    const w08 = stageWeights(0.08);
    expect(w08.ear).toBeGreaterThan(w08.eyes);
    expect(w08.eyes).toBeGreaterThan(w08.head);
    expect(w08.head).toBe(0);
    expect(w08.shoulders).toBe(0);

    const w15 = stageWeights(0.15);
    expect(w15.ear).toBeGreaterThan(w15.eyes);
    expect(w15.eyes).toBeGreaterThan(w15.head);
    expect(w15.head).toBeGreaterThan(w15.shoulders);
    expect(w15.shoulders).toBe(0);

    const w60 = stageWeights(0.6);
    expect(w60).toEqual({ ear: 1, eyes: 1, head: 1, shoulders: 1 });
  });
});

describe('makeAttention', () => {
  const posA = { x: 1, y: 0.5, z: 2 };
  const posB = { x: -1, y: 0.5, z: 2 };

  it('rejects targets without pos', () => {
    const att = makeAttention();
    expect(att.set({ id: 'bad', kind: 'toy', pos: null }, 1)).toBe(false);
    expect(att.current).toBeNull();
    expect(att.weights(1)).toEqual({ ear: 0, eyes: 0, head: 0, shoulders: 0 });
  });

  it('direct input preempts curiosity and activity immediately, bypassing hold', () => {
    const att = makeAttention({ holdSec: 0.65 });
    expect(att.set({ id: 'curio', kind: 'window', pos: posA, priority: ATT_PRIORITY.CURIOSITY }, 10)).toBe(true);
    expect(att.set({ id: 'act', kind: 'ball', pos: posA, priority: ATT_PRIORITY.ACTIVITY }, 10.05)).toBe(true);
    expect(att.current?.id).toBe('act');

    expect(att.set({ id: 'tap', kind: 'pointer', pos: posB, priority: ATT_PRIORITY.DIRECT }, 10.1)).toBe(true);
    expect(att.current?.id).toBe('tap');
    expect(att.current?.setAt).toBe(10.1);
  });

  it('prevents rapid equal-priority switching within holdSec and allows after holdSec', () => {
    const att = makeAttention({ holdSec: 0.65 });
    expect(att.set({ id: 'a', kind: 'curio', pos: posA, priority: ATT_PRIORITY.CURIOSITY }, 5)).toBe(true);
    expect(att.set({ id: 'b', kind: 'curio', pos: posB, priority: ATT_PRIORITY.CURIOSITY }, 5.3)).toBe(false);
    expect(att.current?.id).toBe('a');

    expect(att.set({ id: 'b', kind: 'curio', pos: posB, priority: ATT_PRIORITY.CURIOSITY }, 5.65)).toBe(true);
    expect(att.current?.id).toBe('b');
  });

  it('preserves setAt and holdUntil on same-id update while updating pos, ttl, and higher priority', () => {
    const att = makeAttention({ holdSec: 0.65 });
    att.set({ id: 'ball', kind: 'toy', pos: posA, priority: ATT_PRIORITY.CURIOSITY, ttl: 2, reason: 'saw' }, 1);
    const initialSetAt = att.current?.setAt;
    const initialHoldUntil = att.current?.holdUntil;

    expect(att.set({ id: 'ball', kind: 'toy', pos: posB, priority: ATT_PRIORITY.ACTIVITY, ttl: 4, reason: 'moving' }, 1.2)).toBe(true);
    expect(att.current?.setAt).toBe(initialSetAt);
    expect(att.current?.holdUntil).toBe(initialHoldUntil);
    expect(att.current?.pos).toEqual(posB);
    expect(att.current?.expiresAt).toBeCloseTo(5.2);
    expect(att.current?.priority).toBe(ATT_PRIORITY.ACTIVITY);
    expect(att.current?.reason).toBe('moving');

    // Lower priority on same id does not downgrade priority
    att.set({ id: 'ball', kind: 'toy', pos: posB, priority: ATT_PRIORITY.CURIOSITY, ttl: 4 }, 1.3);
    expect(att.current?.priority).toBe(ATT_PRIORITY.ACTIVITY);
    expect(att.weights(1.6).head).toBe(1);
  });

  it('release() clears matching id or kind immediately and update() expires past ttl', () => {
    const att = makeAttention();
    att.set({ id: 't1', kind: 'pointer', pos: posA, priority: ATT_PRIORITY.DIRECT, ttl: 3 }, 2);
    att.release('other');
    expect(att.current?.id).toBe('t1');
    att.release('pointer');
    expect(att.current).toBeNull();

    att.set({ id: 't2', kind: 'toy', pos: posA, priority: ATT_PRIORITY.ACTIVITY, ttl: 3 }, 4);
    expect(att.update(6.99)?.id).toBe('t2');
    expect(att.update(7)).toBeNull();
    expect(att.current).toBeNull();

    att.set({ id: 't3', kind: 'toy', pos: posA }, 8);
    att.clear();
    expect(att.current).toBeNull();
  });
});
