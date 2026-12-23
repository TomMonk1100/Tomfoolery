import { describe, expect, it } from 'vitest';
import {
  GRID_COLS, GRID_ROWS, ITEM_CATALOG, SHELL_ORDER, SHOP_CATALOG, STARTER_IDS, cloneShellLayout, createStarterInventory,
  createStarterLayouts, type ItemCatalogId, type OwnedItem, type PlacedItem, type RotationQuarter, type ShellLayout,
} from '../room/catalog';
import { MIN_OPEN_FLOOR, canStandBeside, moveItemWithChildren, validateLayout } from '../room/grid';
import { FUNCTIONAL_FAMILIES } from '../room/pieces';
import type { Model } from '../art/furniture/kit';
import { MODELS, hasModel } from '../art/furniture/models';
import { isPaintedIn, roomDressing } from '../art/furniture/place';
import { apply, createInitialState } from '../sim/engine';
import { scoreRoutines, type RoutineKind } from '../sim/life';
import { mulberry32 } from '../../lander/rng';

const all = Object.keys(ITEM_CATALOG) as ItemCatalogId[];
const usable = all.filter((id) => ITEM_CATALOG[id].moment);
const owned = (catalogId: ItemCatalogId, n = 0): OwnedItem => ({
  id: `t-${catalogId}-${n}`, catalogId, color: ITEM_CATALOG[catalogId].defaultColor, label: ITEM_CATALOG[catalogId].label, source: 'shop',
});
const routineOf: Record<string, RoutineKind> = {
  table: 'use_table', seating: 'read_chair', bed: 'rest_daybed', pantry: 'visit_pantry', mirror: 'use_mirror', window: 'check_window',
};

/** Written apart from grid.ts on purpose, so the two can disagree. */
function oracle(layout: ShellLayout, inventory: readonly OwnedItem[]) {
  const items = new Map(inventory.map((i) => [i.id, i]));
  const grid = Array.from({ length: GRID_ROWS }, () => Array<string>(GRID_COLS).fill(''));
  const spans: { id: string; kind: string; cells: [number, number][]; usable: boolean }[] = [];
  const seen = new Set<string>();
  for (const p of layout.placements) {
    const item = items.get(p.itemId);
    if (!item || seen.has(p.itemId)) return 'ownership';
    seen.add(p.itemId);
    if (p.parentId) continue;
    const def = ITEM_CATALOG[item.catalogId];
    if (def.category === 'finish') continue;
    const [w, h] = p.rotation % 180 ? [def.h, def.w] : [def.w, def.h];
    const cells: [number, number][] = [];
    for (let i = 0; i < w * h; i++) cells.push([p.x + (i % w), p.y + Math.floor(i / w)]);
    spans.push({ id: p.itemId, kind: def.category, cells, usable: Boolean(def.moment) });
    if (cells.some(([x, y]) => x < 0 || y < 0 || x >= GRID_COLS || y >= GRID_ROWS)) return 'bounds';
    if (def.walkable) continue;
    for (const [x, y] of cells) {
      if (grid[y][x]) return 'overlap';
      if (y === 7 && x > 4 && x < 8) return 'door';
      grid[y][x] = p.itemId;
    }
  }
  const open = new Set<string>();
  const walk = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= GRID_COLS || y >= GRID_ROWS || grid[y][x] || open.has(`${x},${y}`)) return;
    open.add(`${x},${y}`);
    walk(x + 1, y); walk(x - 1, y); walk(x, y + 1); walk(x, y - 1);
  };
  walk(6, 7);
  for (const s of spans.filter((q) => q.usable)) {
    const stand = s.kind === 'wall'
      ? s.cells.some(([x]) => [0, 1, 2].some((y) => open.has(`${x},${y}`)))
      : s.cells.some(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => open.has(`${x + i},${y + j}`)));
    if (!stand) return 'access';
  }
  return open.size < 24 ? 'crowded' : 'ok';
}

describe('Porchlight furniture', () => {
  it('has 36 different pieces in six families, six or more in each', () => {
    const shapes = new Set<string>();
    for (const family of FUNCTIONAL_FAMILIES) {
      const list = usable.filter((id) => ITEM_CATALOG[id].family === family);
      expect(list.length, family).toBeGreaterThanOrEqual(6);
      list.forEach((id) => shapes.add(ITEM_CATALOG[id].label));
    }
    expect(shapes.size).toBeGreaterThanOrEqual(36);
    expect(new Set(usable.map((id) => ITEM_CATALOG[id].moment)).size).toBe(usable.length);
    expect(all.filter((id) => ITEM_CATALOG[id].category === 'rug').length).toBe(3);
    expect(all.filter((id) => ITEM_CATALOG[id].category === 'finish').length).toBe(3);
  });

  it('keeps the six published prices and can draw everything it sells for the room', () => {
    expect(SHOP_CATALOG.slice(0, 6).map((s) => [s.catalogId, s.price])).toEqual([
      ['potted_plant', 6], ['scarf', 12], ['patterned_shirt', 18], ['reading_armchair', 36], ['window_treatment', 54], ['porch_set', 90],
    ]);
    const other = ['scarf', 'patterned_shirt', 'window_treatment', 'braided_rug', 'river_runner', 'beadboard', 'sprig_paper', 'stencil_border'];
    for (const { catalogId } of SHOP_CATALOG) expect(hasModel(catalogId) || other.includes(catalogId), catalogId).toBe(true);
    for (const id of Object.keys(MODELS) as ItemCatalogId[]) {
      const def = ITEM_CATALOG[id];
      if (!hasModel(id) || def.category !== 'floor') continue;
      // Drawn footprints fit the squares they claim, with elbow room for wheels and arms.
      const model: Model = MODELS[id](def.defaultColor);
      expect(model.w, id).toBeLessThanOrEqual(def.w * 100);
      expect(model.d, id).toBeLessThanOrEqual(def.h * 100 + 5);
      if (def.surfaceCap) expect(model.top, id).toBeGreaterThan(0);
    }
  });

  it('changes a routine with every usable piece', () => {
    for (const id of usable) {
      const state = createInitialState({ now: 0, movedIn: true, seed: 4 });
      const layout = state.home.layouts.mesquite_cottage;
      const family = ITEM_CATALOG[id].family;
      const items = state.home.inventory;
      layout.placements = layout.placements.filter((p) => ITEM_CATALOG[items.find((i) => i.id === p.itemId)!.catalogId].family !== family);
      state.home.inventory = [...items, owned(id)];
      const labels = (s: typeof state) => Array.from({ length: 12 }, (_, seed) =>
        scoreRoutines(s, 'dusk', seed + 1).find((r) => r.kind === routineOf[family])?.label);
      expect(labels(state).every((l) => l === undefined), id).toBe(true);
      layout.placements.push({ itemId: `t-${id}-0`, x: 5, y: 2, rotation: 0 });
      expect(labels(state), id).toContain(ITEM_CATALOG[id].moment);
    }
  });

  it('keeps access and ownership through 1,000 seeded edits', () => {
    let kept = 0;
    const turnedDown = new Map<string, number>();
    const placedOnce = new Set<string>();
    for (const [home, shellId] of SHELL_ORDER.entries()) {
      const random = mulberry32(9100 + home);
      const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)];
      const inventory = [
        ...createStarterInventory(),
        ...all.filter((id) => ITEM_CATALOG[id].category !== 'wearable' && !ITEM_CATALOG[id].essential).map((id) => owned(id)),
      ];
      let layout = createStarterLayouts()[shellId];
      const edits = home === 0 ? 334 : 333;
      for (let i = 0; i < edits; i++) {
        let next = cloneShellLayout(layout);
        const roll = random();
        const spot = () => ({ x: Math.floor(random() * GRID_COLS), y: Math.floor(random() * GRID_ROWS), rotation: pick([0, 90, 180, 270]) as RotationQuarter });
        const placed = new Set(next.placements.map((p) => p.itemId));
        const stored = inventory.filter((it) => !placed.has(it.id));
        if (roll < 0.45 && stored.length) {
          const it = pick(stored), def = ITEM_CATALOG[it.catalogId];
          const tops = next.placements.filter((p) => ITEM_CATALOG[inventory.find((q) => q.id === p.itemId)!.catalogId].surfaceCap);
          const parent = def.category === 'surface' && tops.length ? pick(tops) : null;
          const at = spot();
          next.placements.push({ itemId: it.id, ...at, ...(def.category === 'wall' ? { y: 0, rotation: 0 as const } : {}), ...(parent ? { x: parent.x, y: parent.y, parentId: parent.itemId } : {}) } as PlacedItem);
        } else if (roll < 0.8) {
          const p = pick(next.placements), at = spot();
          next = moveItemWithChildren(next, p.itemId, at.x, at.y, at.rotation);
        } else {
          const p = pick(next.placements);
          next.placements = next.placements.filter((q) => q !== p && q.parentId !== p.itemId);
        }
        const check = validateLayout(next, inventory);
        if (check.ok) {
          expect(oracle(next, inventory), `${shellId} edit ${i}`).toBe('ok');
          layout = next;
          kept++;
          next.placements.forEach((p) => placedOnce.add(p.itemId));
        } else {
          for (const e of check.errors) turnedDown.set(e.code, (turnedDown.get(e.code) ?? 0) + 1);
        }
        // Whatever was attempted, the room on screen stays livable.
        expect(oracle(layout, inventory)).toBe('ok');
        const map = new Map(inventory.map((it) => [it.id, it]));
        const now = validateLayout(layout, inventory);
        expect(now.reachableMap.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(MIN_OPEN_FLOOR);
        for (const p of layout.placements) {
          if (!p.parentId && ITEM_CATALOG[map.get(p.itemId)!.catalogId].moment) expect(canStandBeside(p, map, now.blockedMap, now.reachableMap)).toBe(true);
        }
      }
    }
    expect(kept).toBeGreaterThan(200);
    expect(placedOnce.size).toBeGreaterThan(35);
    expect([...turnedDown.keys()]).toEqual(expect.arrayContaining(['overlap', 'doorway_blocked', 'unreachable_item']));
    console.info(`1000 edits: ${kept} kept, ${placedOnce.size} pieces used, refused ${JSON.stringify(Object.fromEntries(turnedDown))}`);
  });

  it('refuses a crowded room and a second wall finish, and lets the window wear both dressings', () => {
    const inventory = [...createStarterInventory(), ...Array.from({ length: 60 }, (_, i) => owned('tea_trolley', i)), owned('beadboard'), owned('sprig_paper'), owned('window_treatment'), owned('sill_box')];
    const base = createStarterLayouts().mesquite_cottage;
    const add = (...more: PlacedItem[]) => validateLayout({ ...base, placements: [...base.placements, ...more] }, inventory);
    // Leaves a path to everything, but nowhere to simply be.
    const fill: PlacedItem[] = [];
    for (let y = 1, n = 0; y < 8; y++) for (let x = 0; x < 12; x++) {
      const trial = { itemId: `t-tea_trolley-${n}`, x, y, rotation: 0 as const };
      const check = add(...fill, trial);
      if (check.ok) { fill.push(trial); n++; }
    }
    expect(add(...fill).reachableMap.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(MIN_OPEN_FLOOR);
    expect(fill.length).toBeGreaterThan(8);
    const wall = (id: ItemCatalogId, x = 0): PlacedItem => ({ itemId: `t-${id}-0`, x, y: 0, rotation: 0 });
    expect(add(wall('beadboard')).ok).toBe(true);
    expect(add(wall('beadboard'), wall('sprig_paper')).errors.map((e) => e.code)).toContain('duplicate_finish');
    expect(add(wall('window_treatment', 7), wall('sill_box', 7)).ok).toBe(true);
  });

  it('rolls up the painted chair and rug when they are packed or moved', () => {
    const layout = createStarterLayouts().mesquite_cottage;
    expect(isPaintedIn(layout, STARTER_IDS.chair)).toBe(true);
    expect(roomDressing(layout, []).rugAway).toBe(false);
    expect(isPaintedIn(moveItemWithChildren(layout, STARTER_IDS.chair, 5, 5), STARTER_IDS.chair)).toBe(true);
    expect(isPaintedIn(moveItemWithChildren(layout, STARTER_IDS.chair, 6, 4), STARTER_IDS.chair)).toBe(false);
    layout.placements = layout.placements.filter((p) => p.itemId !== STARTER_IDS.rug);
    expect(roomDressing(layout, []).rugAway).toBe(true);
  });

  it('recolors for free, only with colors the piece comes in', () => {
    const state = createInitialState({ now: 0, movedIn: true, seed: 2 });
    state.home.inventory.push(owned('wingback'));
    const color = ITEM_CATALOG.wingback.colors[2];
    const res = apply(state, { type: 'recolor_item', actionId: 'c1', now: 0, expectedRevision: state.header.revision, itemId: 't-wingback-0', color });
    expect(res.ok).toBe(true);
    expect(res.state.coins).toBe(state.coins);
    expect(res.state.home.inventory.at(-1)?.color).toBe(color);
    expect(apply(state, { type: 'recolor_item', actionId: 'c2', now: 0, expectedRevision: state.header.revision, itemId: 't-wingback-0', color: '#00ff00' }).ok).toBe(false);
  });
});
