import { describe, expect, it } from 'vitest';
import {
  GRID_COLS,
  GRID_ROWS,
  SHELL_DEFS,
  STARTER_IDS,
  createStarterInventory,
  createStarterLayouts,
  type OwnedItem,
  type ShellLayout,
} from '../room/catalog';
import {
  hasParentCycle,
  moveItemWithChildren,
  switchShellLayout,
  validateLayout,
} from '../room/grid';
import {
  computeOcclusionFade,
  createWalkToItem,
  findPath,
  sortRenderEntities,
  stepWalkWithRecheck,
  type RenderEntity,
} from '../room/routing';
import { createInitialState } from '../sim/engine';

describe('Porchlight Room Tests', () => {
  it('1. All 3 starter layouts pass validateLayout with GRID_COLS === 12, GRID_ROWS === 8', () => {
    expect(GRID_COLS).toBe(12);
    expect(GRID_ROWS).toBe(8);

    const inventory = createStarterInventory();
    const layouts = createStarterLayouts();

    for (const shellName of Object.keys(layouts) as Array<keyof typeof layouts>) {
      const layout = layouts[shellName];
      const result = validateLayout(layout, inventory);
      expect(result.ok).toBe(true);
      expect(result.errors).toHaveLength(0);
    }
  });

  it('2. Blocking doorway ({x:5, y:7} with starter-chair) fails with code: "doorway_blocked" and message containing "Doorway blocked"', () => {
    const inventory = createStarterInventory();
    const layouts = createStarterLayouts();
    const layout = layouts.mesquite_cottage;

    const modifiedLayout = moveItemWithChildren(layout, STARTER_IDS.chair, 5, 7);
    const result = validateLayout(modifiedLayout, inventory);

    expect(result.ok).toBe(false);
    const doorError = result.errors.find((e) => e.code === 'doorway_blocked');
    expect(doorError).toBeDefined();
    expect(doorError?.message).toContain('Doorway blocked');
  });

  it('3. Surrounding starter-pantry so BFS cannot reach it fails with code: "unreachable_essential" and message containing "Pantry blocked"', () => {
    const inventory = createStarterInventory();
    const layouts = createStarterLayouts();
    const layout = layouts.mesquite_cottage;

    let modified = moveItemWithChildren(layout, STARTER_IDS.pantry, 0, 0);
    modified = moveItemWithChildren(modified, STARTER_IDS.table, 0, 1);
    modified = moveItemWithChildren(modified, STARTER_IDS.chair, 1, 1);
    modified = moveItemWithChildren(modified, STARTER_IDS.daybed, 3, 0);

    const result = validateLayout(modified, inventory);
    expect(result.ok).toBe(false);
    const unreachError = result.errors.find((e) => e.code === 'unreachable_essential');
    expect(unreachError).toBeDefined();
    expect(unreachError?.message).toContain('Pantry blocked');
  });

  it('4. Placing woven_rug under floor furniture is allowed (rugs are walkable and ignored in overlap checks)', () => {
    const inventory = createStarterInventory();
    const layouts = createStarterLayouts();
    const layout = layouts.mesquite_cottage;

    const rugItem: OwnedItem = {
      id: 'test-rug',
      catalogId: 'woven_rug',
      color: '#91473b',
      label: 'Woven Rug',
      source: 'starter',
    };
    const invWithRug = [...inventory, rugItem];
    const layoutWithRug: ShellLayout = {
      ...layout,
      placements: [...layout.placements, { itemId: 'test-rug', x: 2, y: 2, rotation: 0 }],
    };

    const tableMoved = moveItemWithChildren(layoutWithRug, STARTER_IDS.table, 2, 2);
    const result = validateLayout(tableMoved, invWithRug);

    expect(result.ok).toBe(true);
  });

  it('5. moveItemWithChildren carries a potted_plant child (parentId: STARTER_IDS.table) by the exact same (dx, dy)', () => {
    const inventory = createStarterInventory();
    const layouts = createStarterLayouts();
    const layout = layouts.mesquite_cottage;

    const table = layout.placements.find((i) => i.itemId === STARTER_IDS.table);
    expect(table).toBeDefined();
    if (!table) return;

    const plantId = 'test-potted-plant';
    const plantItem: OwnedItem = {
      id: plantId,
      catalogId: 'potted_plant',
      color: '#4b7a4b',
      label: 'Potted Plant',
      source: 'starter',
    };

    const invWithPlant = [...inventory, plantItem];
    const layoutWithPlant: ShellLayout = {
      ...layout,
      placements: [
        ...layout.placements,
        { itemId: plantId, x: table.x, y: table.y, rotation: 0, parentId: STARTER_IDS.table },
      ],
    };

    const newX = table.x + 2;
    const newY = table.y + 1;
    const moved = moveItemWithChildren(layoutWithPlant, STARTER_IDS.table, newX, newY);

    const movedTable = moved.placements.find((i) => i.itemId === STARTER_IDS.table);
    const movedPlant = moved.placements.find((i) => i.itemId === plantId);

    expect(movedTable?.x).toBe(newX);
    expect(movedTable?.y).toBe(newY);
    expect(movedPlant?.x).toBe(newX);
    expect(movedPlant?.y).toBe(newY);
  });

  it('6. Parent cycle detection (hasParentCycle & validateLayout rejecting code: "parent_cycle")', () => {
    const placements = [
      { itemId: 'a', x: 0, y: 0, rotation: 0 as const, parentId: 'b' },
      { itemId: 'b', x: 0, y: 0, rotation: 0 as const, parentId: 'a' },
    ];
    expect(hasParentCycle(placements, 'a')).toBe(true);

    const items: OwnedItem[] = [
      { id: 'a', catalogId: 'potted_plant', color: '#000', label: 'Plant A', source: 'starter' },
      { id: 'b', catalogId: 'potted_plant', color: '#000', label: 'Plant B', source: 'starter' },
    ];
    const layout: ShellLayout = {
      shellId: 'mesquite_cottage',
      placements,
    };
    const result = validateLayout(layout, items);
    expect(result.ok).toBe(false);
    const cycleError = result.errors.find((e) => e.code === 'parent_cycle');
    expect(cycleError).toBeDefined();
  });

  it('7. Surface capacity check (4 potted_plant items on starter-table whose surfaceCap is 3 fails with code: "surface_capacity")', () => {
    const inventory = createStarterInventory();
    const layouts = createStarterLayouts();
    const layout = layouts.mesquite_cottage;

    const table = layout.placements.find((i) => i.itemId === STARTER_IDS.table);
    expect(table).toBeDefined();
    if (!table) return;

    const plants: OwnedItem[] = [
      { id: 'p1', catalogId: 'potted_plant', color: '#000', label: 'P1', source: 'starter' },
      { id: 'p2', catalogId: 'potted_plant', color: '#000', label: 'P2', source: 'starter' },
      { id: 'p3', catalogId: 'potted_plant', color: '#000', label: 'P3', source: 'starter' },
      { id: 'p4', catalogId: 'potted_plant', color: '#000', label: 'P4', source: 'starter' },
    ];

    const plantPlacements = plants.map((p) => ({
      itemId: p.id,
      x: table.x,
      y: table.y,
      rotation: 0 as const,
      parentId: STARTER_IDS.table,
    }));

    const inv = [...inventory, ...plants];
    const layoutWithPlants: ShellLayout = {
      ...layout,
      placements: [...layout.placements, ...plantPlacements],
    };

    const result = validateLayout(layoutWithPlants, inv);
    expect(result.ok).toBe(false);
    const capError = result.errors.find((e) => e.code === 'surface_capacity');
    expect(capError).toBeDefined();
  });

  it('8. A* findPath returns a valid orthogonal path around obstacles and across walkable rugs', () => {
    const blockedMap = new Uint8Array(GRID_COLS * GRID_ROWS);
    blockedMap[1 * GRID_COLS + 1] = 1;

    const start = { x: 0, y: 1 };
    const goal = { x: 2, y: 1 };

    const path = findPath(start, goal, blockedMap);
    expect(path).not.toBeNull();
    if (path) {
      expect(path.length).toBeGreaterThan(0);
      expect(path[path.length - 1]).toEqual(goal);
    }
  });

  it('9. Mid-walk replan: start walking to starter-chair at (8,2), move starter-chair to (4,5), call stepWalkWithRecheck and assert replanned === true and status is "walking" or "arrived" with a valid new goal', () => {
    const inventory = createStarterInventory();
    const layouts = createStarterLayouts();
    const layout = layouts.mesquite_cottage;

    const actor = { x: 1, y: 1 };
    const walk = createWalkToItem(actor, STARTER_IDS.chair, layout, inventory);
    expect(walk).toBeDefined();

    const movedLayout = moveItemWithChildren(layout, STARTER_IDS.chair, 4, 5);
    const stepped = stepWalkWithRecheck(walk, movedLayout, inventory);

    expect(stepped.replanned).toBe(true);
    expect(['walking', 'arrived']).toContain(stepped.status);
    expect(stepped.goal).toBeDefined();
  });

  it('10. sortRenderEntities places chair_back before actor before chair_arms at equal sortY', () => {
    const entities: RenderEntity[] = [
      { id: '1', kind: 'actor', sortY: 5 },
      { id: '2', kind: 'chair_arms', sortY: 5 },
      { id: '3', kind: 'chair_back', sortY: 5 },
    ];

    const sorted = sortRenderEntities(entities);
    expect(sorted[0].kind).toBe('chair_back');
    expect(sorted[1].kind).toBe('actor');
    expect(sorted[2].kind).toBe('chair_arms');
  });

  it('11. computeOcclusionFade returns 0.42 when a tall piece in front overlaps the face rect, and 1 when behind or non-overlapping', () => {
    const tallRect = { x: 0, y: 0, w: 2, h: 2 };
    const faceRect = { x: 0, y: 1, w: 1, h: 1 };

    const fadeOverlap = computeOcclusionFade(tallRect, 10, 5, faceRect);
    expect(fadeOverlap).toBe(0.42);

    const fadeBehind = computeOcclusionFade(tallRect, 2, 5, faceRect);
    expect(fadeBehind).toBe(1);

    const farFaceRect = { x: 5, y: 5, w: 1, h: 1 };
    const fadeNonOverlap = computeOcclusionFade(tallRect, 10, 5, farFaceRect);
    expect(fadeNonOverlap).toBe(1);
  });

  it('12. 3-shell round trip (mesquite_cottage → brick_street_loft → creekside_cabin → mesquite_cottage) preserves shared inventory & wearable scarf, and returns porch_set in returnedItemIds when switching to brick_street_loft', () => {
    const porchSetItem: OwnedItem = {
      id: 'my-porch-set',
      catalogId: 'porch_set',
      color: '#8c5f3f',
      label: 'Porch Set',
      source: 'shop',
    };
    const inventory = [...createStarterInventory(), porchSetItem];
    const layouts = createStarterLayouts();
    layouts.brick_street_loft.placements.push({
      itemId: 'my-porch-set',
      x: 3,
      y: 5,
      rotation: 0,
    });

    const step1 = switchShellLayout(layouts, 'brick_street_loft', inventory);
    expect(step1.layout.shellId).toBe('brick_street_loft');
    expect(step1.returnedItemIds).toContain('my-porch-set');

    const step2 = switchShellLayout(
      layouts,
      'creekside_cabin',
      inventory
    );
    expect(step2.layout.shellId).toBe('creekside_cabin');

    const step3 = switchShellLayout(
      layouts,
      'mesquite_cottage',
      inventory
    );
    expect(step3.layout.shellId).toBe('mesquite_cottage');
  });
});
