import { describe, expect, it } from 'vitest';
import { ITEM_CATALOG, createStarterInventory, createStarterLayouts, type ItemCatalogId } from '../room/catalog';
import { outingLength, outingLine, planLeaving, planOuting, sampleOuting } from '../art/outing';
import { advance, apply, createInitialState } from '../sim/engine';
import { ALL_ROUTINES, type RoutineKind } from '../sim/life';
import { describeRoom, returnLine } from '../room/describe';
import { parseSaveExport, serializeSave } from '../save/export';

const routine = (kind: RoutineKind, catalogId?: ItemCatalogId) => ({ kind, startedAt: 0, label: 'Settles in', catalogId });
const HOUR = 3_600_000;

describe('Porchlight life in the room', () => {
  it('walks to the window and comes back to the table without a jump', () => {
    const layout = createStarterLayouts().mesquite_cottage;
    const o = planOuting(layout, createStarterInventory(), routine('check_window', 'bay_window'), true, 5000)!;
    expect(o).toBeTruthy();
    let last = sampleOuting(o, 0)!;
    let arrived = false;
    for (let t = 33; t < outingLength(o); t += 33) {
      const now = sampleOuting(o, t)!;
      expect(Math.hypot(now.x - last.x, now.y - last.y)).toBeLessThan(12);
      expect(Number.isFinite(now.scale)).toBe(true);
      arrived ||= now.arrived;
      last = now;
    }
    expect(arrived).toBe(true);
    expect(Math.hypot(last.x - 738, last.y - 766)).toBeLessThan(12);
    expect(sampleOuting(o, outingLength(o))).toBeNull();
  });

  it('sits in the armchair only when no one else has it', () => {
    const layout = createStarterLayouts().mesquite_cottage;
    const plan = (taken: boolean) => planOuting(layout, createStarterInventory(), routine('read_chair', 'reading_armchair'), taken, 5000)!;
    expect(plan(false).stay.pose).toBe('seated');
    expect(plan(true).stay.pose).toBe('greeting');
    const chair = layout.placements.find((p) => p.itemId === 'starter-chair');
    expect(outingLine('June', routine('read_chair'), chair, 'Marmalade')).toContain('Marmalade has it');
    expect(outingLine('June', routine('read_chair'), chair, null)).toBe('June settles in.');
  });

  it('reaches or politely skips every piece in every home, and leaves by the front', () => {
    for (const layout of Object.values(createStarterLayouts())) {
      for (const id of Object.keys(ITEM_CATALOG) as ItemCatalogId[]) {
        if (!ITEM_CATALOG[id].moment) continue;
        const inventory = [...createStarterInventory(), { id: 'x', catalogId: id, color: ITEM_CATALOG[id].defaultColor, label: id, source: 'shop' as const }];
        const trial = { ...layout, placements: [...layout.placements, { itemId: 'x', x: 5, y: ITEM_CATALOG[id].category === 'wall' ? 0 : 1, rotation: 0 as const }] };
        const o = planOuting(trial, inventory, routine('greet', id), false, 1000);
        if (o) for (const t of [0, 900, outingLength(o) / 2, outingLength(o) - 1]) expect(sampleOuting(o, t)).toBeTruthy();
      }
    }
    expect(sampleOuting(planLeaving(), 4400)!.y).toBeGreaterThan(1500);
  });

  it('keeps choosing without spending, repeating or growing over eight simulated hours', () => {
    let state = createInitialState({ now: 0, movedIn: true, seed: 12 });
    const kinds: string[] = [];
    let size = 0;
    for (let minute = 1; minute <= 480; minute++) {
      state = advance(state, minute * 60_000, 60_000).state;
      if (minute % 6) continue;
      const res = apply(state, { type: 'step_routine', actionId: `r${minute}`, now: minute * 60_000, expectedRevision: state.header.revision, lightKey: 'afternoon' });
      expect(res.ok).toBe(true);
      state = res.state;
      kinds.push(state.home.life.currentRoutine!.kind);
      if (minute === 60) size = JSON.stringify(state).length;
    }
    expect(kinds.every((k, i) => i === 0 || k !== kinds[i - 1])).toBe(true);
    expect(new Set(kinds).size).toBeGreaterThan(4);
    expect(kinds.every((k) => (ALL_ROUTINES as readonly string[]).includes(k))).toBe(true);
    expect(state.coins).toBe(createInitialState({ now: 0 }).coins);
    expect(JSON.stringify(state).length).toBeLessThan(size * 1.2);
  });

  it('comes back from 30 simulated days with one payout and no harm done', () => {
    let state = createInitialState({ now: 0, movedIn: true, seed: 3 });
    const started = apply(state, { type: 'start_errand', actionId: 'job', now: 0, expectedRevision: 0, trade: 'baker', mode: 'away' } as never);
    const before = state.coins;
    expect(started.ok).toBe(true);
    state = started.state;
    state = advance(state, 30 * 24 * HOUR, 0).state;
    const once = state.coins;
    state = advance(state, 31 * 24 * HOUR, 0).state;
    expect(state.coins).toBe(once);
    expect(once).toBeGreaterThan(before);
    expect(state.resident.meters.fullness).toBeGreaterThanOrEqual(0);
    expect(returnLine(state)).toMatch(/home|plate/);
  });

  it('describes everything in the room, and a saved routine survives export', () => {
    const state = createInitialState({ now: 0, movedIn: true, seed: 3 });
    const ids = describeRoom(state).map((e) => e.id);
    for (const p of state.home.layouts.mesquite_cottage.placements) expect(ids).toContain(p.itemId);
    state.home.life.currentRoutine = routine('use_mirror', 'wall_mirror');
    const parsed = parseSaveExport(serializeSave(state, 0));
    expect(parsed.ok && parsed.state.home.life.currentRoutine?.catalogId).toBe('wall_mirror');
  });
});
