import { describe, expect, it, vi } from 'vitest';
import { createMemoryBus, createMemoryLocks } from '../save/bus';
import { createMemoryBackend } from '../save/idb';
import { createTabCoordinator, isQuietMode, LEASE_TTL_MS } from '../save/tabs';
import { createTestClock } from '../sim/clock';
import { createInitialState } from '../sim/engine';

function makeSoundEnabledBackend() {
  const initial = createInitialState({ now: 0, seed: 42 });
  return createMemoryBackend({
    latest: {
      ...initial,
      settings: { ...initial.settings, soundEnabled: true },
    },
  });
}

describe('Card B03: Tab Coordinator & Quiet Mode', () => {
  it('elects one writer with Web Locks + BroadcastChannel and pays, counts time, and plays sound once', async () => {
    const backend = makeSoundEnabledBackend();
    const locks = createMemoryLocks();
    const bus = createMemoryBus();
    const clock = createTestClock(0);

    const soundA = vi.fn();
    const soundB = vi.fn();

    const viewA = createTabCoordinator({
      backend,
      clock,
      viewId: 'view-a',
      locks,
      channel: bus.connect('view-a'),
      onSoundCue: soundA,
    });
    const viewB = createTabCoordinator({
      backend,
      clock,
      viewId: 'view-b',
      locks,
      channel: bus.connect('view-b'),
      onSoundCue: soundB,
    });

    await viewA.start();
    await viewB.start();

    expect(viewA.getRole()).toBe('writer');
    expect(viewB.getRole()).toBe('mirror');

    const startRes = await viewA.commit({
      type: 'start_errand',
      actionId: 'errand-1',
      now: 0,
    });
    expect(startRes.ok).toBe(true);
    expect(viewB.getState().activity?.id).toBe('errand-1');

    clock.advance(120_000);
    await viewA.tickVisible(120_000);
    await viewB.tickVisible(120_000);

    expect(viewA.getState().coins).toBe(36);
    expect(viewB.getState().coins).toBe(36);
    expect(viewA.getVisibleTimeCountedMs() + viewB.getVisibleTimeCountedMs()).toBe(120_000);

    const completedA = soundA.mock.calls.filter((c) => c[0].type === 'activity_completed');
    expect(completedA).toHaveLength(1);
    expect(soundB).not.toHaveBeenCalled();

    await viewA.close();
    await viewB.close();
  });

  it.each(['locks', 'lease'])('keeps a look saved during a clock tick with %s', async (mode) => {
    const backend = createMemoryBackend();
    const clock = createTestClock(0);
    const view = createTabCoordinator({
      backend, clock, viewId: 'view-a', locks: mode === 'locks' ? createMemoryLocks() : null,
    });
    await view.start();
    const { appearance } = view.getState().resident;
    const look = (topColor: string) => ({ ...appearance, wardrobe: { ...appearance.wardrobe, topColor } });
    await view.commit({ type: 'start_errand', actionId: 'errand', now: 0 });
    clock.advance(1000);

    // The tick, the autosave and Save & close all land before the first write settles.
    const [tick, draft, saved] = await Promise.all([
      view.tickVisible(1000),
      view.commit({ type: 'save_mirror_draft', actionId: 'draft', now: 1000, draft: look('#975347') }),
      view.commit({ type: 'update_appearance', actionId: 'look', now: 1000, appearance: look('#38615a') }),
    ]);
    expect([tick.changed, draft.ok, saved.ok, view.getRole()]).toEqual([true, true, true, 'writer']);

    // A last change is still written when the page closes straight away.
    const last = view.commit({ type: 'update_appearance', actionId: 'last', now: 1000, appearance: look('#70638a') });
    const closed = view.close();
    expect((await last).ok).toBe(true);
    await closed;
    expect((await view.commit({ type: 'discard_mirror_draft', actionId: 'late', now: 1000 })).reason).toBe('closed');
    const { latest } = await backend.readBundle();
    expect(latest).toMatchObject({ resident: { appearance: { wardrobe: { topColor: '#70638a' } }, mirrorDraft: null } });
  });

  it('takes over on the next tick when the last writer leaves without a message', async () => {
    const backend = createMemoryBackend();
    const locks = createMemoryLocks();
    const clock = createTestClock(0);
    const make = (viewId: string) => createTabCoordinator({ backend, clock, viewId, locks });
    const old = make('old-page');
    const next = make('reloaded');
    await old.start();
    await next.start();
    await next.tickVisible(1000);
    expect(next.getRole()).toBe('mirror');

    const { appearance } = old.getState().resident;
    const saved = { ...appearance, wardrobe: { ...appearance.wardrobe, topColor: '#70638a' } };
    await old.commit({ type: 'update_appearance', actionId: 'look', now: 0, appearance: saved });
    await old.close();
    await next.tickVisible(1000);
    expect(next.getRole()).toBe('writer');
    expect(next.getState().resident.appearance.wardrobe.topColor).toBe('#70638a');
    expect((await next.commit({ type: 'discard_mirror_draft', actionId: 'now-mine', now: 0 })).ok).toBe(true);
  });

  it('transfers control promptly when the writer hides or closes', async () => {
    const backend = createMemoryBackend();
    const locks = createMemoryLocks();
    const bus = createMemoryBus();
    const clock = createTestClock(0);

    const viewA = createTabCoordinator({
      backend,
      clock,
      viewId: 'view-a',
      locks,
      channel: bus.connect('view-a'),
    });
    const viewB = createTabCoordinator({
      backend,
      clock,
      viewId: 'view-b',
      locks,
      channel: bus.connect('view-b'),
    });

    await viewA.start();
    await viewB.start();
    expect(viewA.getRole()).toBe('writer');
    expect(viewB.getRole()).toBe('mirror');

    await viewA.setVisible(false);
    // Flush microtask triggered by owner_released event.
    await Promise.resolve();
    await viewB.requestControl();

    expect(viewA.getRole()).toBe('mirror');
    expect(viewB.getRole()).toBe('writer');

    const resB = await viewB.commit({
      type: 'play_together',
      actionId: 'play-1',
      now: 0,
    });
    expect(resB.ok).toBe(true);
    expect(viewB.getState().resident.meters.joy).toBe(91);

    await viewB.close();
    await viewA.close();
  });

  it('falls back to a transactional lease when Web Locks are unavailable and rejects stale owners', async () => {
    const backend = createMemoryBackend();
    const bus = createMemoryBus();
    const clock = createTestClock(0);

    const viewA = createTabCoordinator({
      backend,
      clock,
      viewId: 'view-a',
      locks: null,
      channel: bus.connect('view-a'),
    });
    const viewB = createTabCoordinator({
      backend,
      clock,
      viewId: 'view-b',
      locks: null,
      channel: bus.connect('view-b'),
    });

    await viewA.start();
    expect(viewA.getRole()).toBe('writer');
    const errandStart = await viewA.commit({
      type: 'start_errand',
      actionId: 'errand-lease',
      now: 0,
    });
    expect(errandStart.ok).toBe(true);

    // Lease expires; View B takes over ownership.
    clock.advance(LEASE_TTL_MS + 5_000);
    await viewB.start();
    expect(viewB.getRole()).toBe('writer');

    const staleAttempt = await viewA.commit({
      type: 'play_together',
      actionId: 'play-stale',
      now: clock.now(),
    });
    expect(staleAttempt.ok).toBe(false);
    expect(staleAttempt.reason).toBe('stale_owner');
    expect(viewA.getRole()).toBe('stale_readonly');

    // Both finish the 2-minute errand; payout happens only once.
    clock.advance(100_000);
    await viewB.tickVisible(100_000);
    await viewA.tickVisible(100_000);
    expect(viewB.getState().coins).toBe(36);

    const refreshed = await viewA.refreshFromStorage();
    expect(refreshed.coins).toBe(36);
    expect(viewA.getRole()).toBe('mirror');

    await viewA.close();
    await viewB.close();
  });

  it('refreshes mirror state on focus when BroadcastChannel is unavailable', async () => {
    const backend = createMemoryBackend();
    const clock = createTestClock(0);

    const viewA = createTabCoordinator({
      backend,
      clock,
      viewId: 'view-a',
      locks: null,
      channel: null,
    });
    const viewB = createTabCoordinator({
      backend,
      clock,
      viewId: 'view-b',
      locks: null,
      channel: null,
    });

    await viewA.start();
    await viewB.start();

    const commitA = await viewA.commit({
      type: 'play_together',
      actionId: 'play-nofocus',
      now: 0,
    });
    expect(commitA.ok).toBe(true);
    expect(viewB.getState().resident.meters.joy).toBe(75);

    await viewB.onFocus();
    expect(viewB.getState().resident.meters.joy).toBe(91);

    await viewA.close();
    await viewB.close();
  });

  it('detects ?quiet=1 and suppresses sound cues even for a writer with soundEnabled', async () => {
    expect(isQuietMode('?quiet=1')).toBe(true);
    expect(isQuietMode('?foo=1&quiet=1')).toBe(true);
    expect(isQuietMode('?foo=bar')).toBe(false);

    const backend = makeSoundEnabledBackend();
    const clock = createTestClock(0);
    const soundFn = vi.fn();

    const view = createTabCoordinator({
      backend,
      clock,
      viewId: 'view-quiet',
      quiet: true,
      onSoundCue: soundFn,
    });
    await view.start();
    expect(view.canPlaySound()).toBe(false);

    const res = await view.commit({
      type: 'start_errand',
      actionId: 'errand-quiet',
      now: 0,
    });
    expect(res.ok).toBe(true);
    expect(soundFn).not.toHaveBeenCalled();

    await view.close();
  });
});
