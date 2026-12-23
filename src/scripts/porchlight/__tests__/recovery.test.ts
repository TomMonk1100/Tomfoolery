import { describe, expect, it } from 'vitest';
import { createMemoryBus, createMemoryLocks } from '../save/bus';
import { serializeSave, parseSaveExport } from '../save/export';
import { createMemoryBackend, type MemoryBackend } from '../save/idb';
import { createTabCoordinator } from '../save/tabs';
import { advance, apply, createInitialState } from '../sim/engine';
import { createTestClock } from '../sim/clock';
import type { PorchlightState } from '../sim/types';
import demo from './fixtures/layer-b-demo-v1.json';

const HOUR = 3_600_000;
const home = (name: string, now = 0) => createInitialState({ now, movedIn: true, name, seed: 5 });
const at = (state: PorchlightState, revision: number) => ({ ...state, header: { ...state.header, revision } });

async function tab(backend: MemoryBackend, id = 'a', locks = createMemoryLocks(), bus = createMemoryBus(), clock = createTestClock(0)) {
  const view = createTabCoordinator({ backend, clock, viewId: id, locks, channel: bus.connect(id) });
  await view.start();
  return view;
}

describe('Porchlight recovery', () => {
  it('keeps the home an import replaced, through later saves, and swaps back both ways', async () => {
    const backend = createMemoryBackend({ latest: at(home('June'), 40) });
    const view = await tab(backend);
    expect((await view.importState(home('Pat'))).ok).toBe(true);
    for (let i = 1; i < 6; i++) {
      const res = await view.commit({ type: 'update_look', actionId: `x${i}`, now: i, cardiganColor: i % 2 ? 'mesquite' : 'peach' } as never);
      expect(res.reason === undefined || res.reason !== 'stale_revision').toBe(true);
      await view.tickVisible(1000);
    }
    expect(view.getKept()?.name).toBe('June');
    await view.close();

    const later = await tab(backend, 'b');
    expect(later.getKept()?.name).toBe('June');
    const back = await later.restoreKept();
    expect(back.ok && back.state.resident.name).toBe('June');
    expect(later.getKept()?.name).toBe('Pat');
    expect((await later.restoreKept()).state.resident.name).toBe('Pat');
  });

  it('shows an import with an older revision in every open tab', async () => {
    const backend = createMemoryBackend({ latest: at(home('June'), 40) });
    const locks = createMemoryLocks();
    const bus = createMemoryBus();
    const a = await tab(backend, 'a', locks, bus);
    const b = await tab(backend, 'b', locks, bus);
    expect(b.getRole()).toBe('mirror');
    expect((await b.importState(home('Nope'))).ok).toBe(false);
    await a.importState(home('Pat'));
    expect(b.getState().resident.name).toBe('Pat');
    expect(b.getState().header.revision).toBeGreaterThan(40);
  });

  it('sets a damaged home aside before anything is written over it', async () => {
    const broken = { header: { schemaVersion: 1 }, resident: 'smudged' };
    const backend = createMemoryBackend({ latest: broken, previous: 'also bad' });
    const view = await tab(backend);
    expect(view.getStatus().notice).toMatch(/could not be read/);
    expect(view.getKept()).toMatchObject({ name: null, raw: broken });
    expect((await view.restoreKept()).ok).toBe(false);
    expect((await view.importState(home('Pat'))).ok).toBe(true);
    await view.tickVisible(1000);
    expect(backend.peekRaw().kept?.state).toEqual(broken);
  });

  it('never replaces a readable home with a rejected file', async () => {
    const backend = createMemoryBackend({ latest: home('June') });
    const before = JSON.stringify(backend.peekRaw());
    for (const text of ['', '{', '[]', 'null', '{"format":"porchlight.save.v1"}', serializeSave(home('Pat'), 0).replace(/"schemaVersion":\d+/g, '"schemaVersion":999')]) {
      expect(parseSaveExport(text).ok).toBe(false);
    }
    expect(JSON.stringify(backend.peekRaw())).toBe(before);
  });

  it('opens the older demo save, and an abrupt close leaves the last whole save', async () => {
    const parsed = parseSaveExport(JSON.stringify(demo));
    const start = parsed.ok ? parsed.state : (demo as unknown as PorchlightState);
    const backend = createMemoryBackend({ latest: start });
    const view = await tab(backend);
    expect(view.getStatus().mode).toBe('persisted');
    backend.failNextWrite(new Error('tab killed'));
    const lost = await view.importState(home('Pat'));
    expect(lost.ok).toBe(false);
    const next = await tab(backend, 'z');
    expect(next.getState().resident.name).toBe(view.getState().resident.name);
  });

  it('pays an errand once across a clock change, a clock set back, and a wildly wrong clock', () => {
    // 2026-11-01 06:00Z, an hour before Central time falls back.
    const start = Date.UTC(2026, 10, 1, 6);
    const begun = apply(home('June', start), { type: 'start_errand', actionId: 'e', now: start, expectedRevision: 0, trade: 'baker', mode: 'away' } as never);
    expect(begun.ok).toBe(true);
    const base = begun.state;
    const honest = advance(base, start + 2 * HOUR, 0).state;
    expect(honest.coins).toBeGreaterThan(base.coins);

    let s = advance(base, start - 5 * HOUR, 0).state;
    expect(s.coins).toBe(base.coins);
    s = advance(s, start + 2 * HOUR, 0).state;
    s = advance(s, start - HOUR, 0).state;
    s = advance(s, start + 3 * HOUR, 0).state;
    expect(s.coins).toBe(honest.coins);

    const far = advance(base, start + 50 * 365 * 24 * HOUR, 0).state;
    expect(far.coins).toBe(honest.coins);
    expect(advance(far, start + 4 * HOUR, 0).state.coins).toBe(honest.coins);
  });
});
