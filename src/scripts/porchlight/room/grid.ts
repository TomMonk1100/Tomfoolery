import type { HomeShellId } from '../sim/types';
import {
  GRID_COLS,
  GRID_ROWS,
  ITEM_CATALOG,
  SHELL_DEFS,
  cloneShellLayout,
  type GridPoint,
  type OwnedItem,
  type PlacedItem,
  type RotationQuarter,
  type ShellLayout,
} from './catalog';

export interface CellFootprint {
  w: number;
  h: number;
  cells: GridPoint[];
}

export interface LayoutValidationError {
  code:
    | 'unowned_item'
    | 'duplicate_placement'
    | 'out_of_bounds'
    | 'doorway_blocked'
    | 'blocked_cell'
    | 'overlap'
    | 'parent_missing'
    | 'parent_cycle'
    | 'surface_capacity'
    | 'incompatible_shell'
    | 'missing_essential'
    | 'unreachable_essential'
    | 'unreachable_item'
    | 'crowded_room'
    | 'duplicate_finish'
    | 'invalid_wall_socket';
  itemId?: string;
  message: string;
}

export type LayoutValidationResult =
  | { ok: true; errors: []; blockedMap: Uint8Array; reachableMap: Uint8Array }
  | { ok: false; errors: LayoutValidationError[]; blockedMap: Uint8Array; reachableMap: Uint8Array };

const DIRS: readonly GridPoint[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

export function cellIndex(x: number, y: number): number {
  return y * GRID_COLS + x;
}

export function inBounds(x: number, y: number): boolean {
  return x >= 0 && x < GRID_COLS && y >= 0 && y < GRID_ROWS;
}

export function rotatedSize(w: number, h: number, rotation: RotationQuarter): { w: number; h: number } {
  if (rotation === 90 || rotation === 270) {
    return { w: h, h: w };
  }
  return { w, h };
}

export function getPlacementFootprint(
  placement: PlacedItem,
  inventoryMap: ReadonlyMap<string, OwnedItem>,
): CellFootprint | null {
  const owned = inventoryMap.get(placement.itemId);
  if (!owned) return null;
  const def = ITEM_CATALOG[owned.catalogId];
  const { w, h } = rotatedSize(def.w, def.h, placement.rotation);
  const cells: GridPoint[] = [];
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      cells.push({ x: placement.x + dx, y: placement.y + dy });
    }
  }
  return { w, h, cells };
}

export function hasParentCycle(placements: readonly PlacedItem[], itemId: string): boolean {
  const byId = new Map<string, PlacedItem>();
  for (const p of placements) byId.set(p.itemId, p);
  const visited = new Set<string>();
  let current: string | undefined = itemId;
  while (current !== undefined) {
    if (visited.has(current)) return true;
    visited.add(current);
    const node = byId.get(current);
    current = node?.parentId;
  }
  return false;
}

/**
 * Returns orthogonal floor cells adjacent to an item's footprint that are walkable.
 */
export function getApproachCells(
  placement: PlacedItem,
  inventoryMap: ReadonlyMap<string, OwnedItem>,
  blockedMap: Uint8Array,
): GridPoint[] {
  const fp = getPlacementFootprint(placement, inventoryMap);
  if (!fp) return [];
  const seen = new Set<number>();
  const out: GridPoint[] = [];
  for (const c of fp.cells) {
    for (const d of DIRS) {
      const nx = c.x + d.x;
      const ny = c.y + d.y;
      if (!inBounds(nx, ny)) continue;
      const idx = cellIndex(nx, ny);
      if (blockedMap[idx] === 1 || seen.has(idx)) continue;
      seen.add(idx);
      out.push({ x: nx, y: ny });
    }
  }
  return out;
}

export function buildBlockedMap(
  layout: ShellLayout,
  inventory: readonly OwnedItem[],
): Uint8Array {
  const map = new Uint8Array(GRID_COLS * GRID_ROWS);
  const shell = SHELL_DEFS[layout.shellId];
  for (const c of shell.blockedCells) {
    if (inBounds(c.x, c.y)) map[cellIndex(c.x, c.y)] = 1;
  }
  const invMap = new Map(inventory.map((item) => [item.id, item]));
  for (const p of layout.placements) {
    if (p.parentId) continue; // surface children sit on parent
    const owned = invMap.get(p.itemId);
    if (!owned) continue;
    const def = ITEM_CATALOG[owned.catalogId];
    if (def.walkable) continue;
    const fp = getPlacementFootprint(p, invMap);
    if (!fp) continue;
    for (const c of fp.cells) {
      if (inBounds(c.x, c.y)) map[cellIndex(c.x, c.y)] = 1;
    }
  }
  return map;
}

export function computeReachableFromDoor(
  doorCell: GridPoint,
  blockedMap: Uint8Array,
): Uint8Array {
  const reachable = new Uint8Array(GRID_COLS * GRID_ROWS);
  if (!inBounds(doorCell.x, doorCell.y)) return reachable;
  const startIdx = cellIndex(doorCell.x, doorCell.y);
  if (blockedMap[startIdx] === 1) return reachable;

  const queue: GridPoint[] = [{ x: doorCell.x, y: doorCell.y }];
  reachable[startIdx] = 1;
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    for (const d of DIRS) {
      const nx = cur.x + d.x;
      const ny = cur.y + d.y;
      if (!inBounds(nx, ny)) continue;
      const idx = cellIndex(nx, ny);
      if (reachable[idx] === 1 || blockedMap[idx] === 1) continue;
      reachable[idx] = 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return reachable;
}

/** A quarter of the 96 squares stays open and connected to the door. */
export const MIN_OPEN_FLOOR = 24;

/** Wall pieces are used from the floor below them, over one low piece at most. */
export function canStandBeside(
  placement: PlacedItem,
  inventoryMap: ReadonlyMap<string, OwnedItem>,
  blockedMap: Uint8Array,
  reachableMap: Uint8Array,
): boolean {
  const owned = inventoryMap.get(placement.itemId);
  if (!owned) return false;
  if (ITEM_CATALOG[owned.catalogId].category === 'wall') {
    const fp = getPlacementFootprint(placement, inventoryMap);
    return Boolean(
      fp?.cells.some((c) =>
        [0, 1, 2].some((y) => inBounds(c.x, y) && reachableMap[cellIndex(c.x, y)] === 1),
      ),
    );
  }
  return getApproachCells(placement, inventoryMap, blockedMap).some(
    (c) => reachableMap[cellIndex(c.x, c.y)] === 1,
  );
}

/**
 * Validates ownership, bounds, doorway clearances, shell compatibility,
 * wall sockets, non-walkable overlap (ignoring rugs), surface parent capacity & cycles,
 * essential item presence, and 4-directional BFS reachability from the door.
 */
export function validateLayout(
  layout: ShellLayout,
  inventory: readonly OwnedItem[],
): LayoutValidationResult {
  const errors: LayoutValidationError[] = [];
  const shell = SHELL_DEFS[layout.shellId];
  const invMap = new Map(inventory.map((item) => [item.id, item]));
  const placedById = new Map<string, PlacedItem>();
  const childCounts = new Map<string, number>();

  const doorClearSet = new Set(shell.doorClearance.map((c) => cellIndex(c.x, c.y)));
  const shellBlockedSet = new Set(shell.blockedCells.map((c) => cellIndex(c.x, c.y)));
  const occupiedSolid = new Map<number, string>(); // cell index -> itemId
  const occupiedWall = new Map<number, string>(); // cell index -> itemId
  const occupiedDressing = new Map<string, string>(); // one of each kind on the window
  let finishId: string | null = null;

  for (const p of layout.placements) {
    if (placedById.has(p.itemId)) {
      errors.push({
        code: 'duplicate_placement',
        itemId: p.itemId,
        message: `Item ${p.itemId} is placed more than once.`,
      });
      continue;
    }
    placedById.set(p.itemId, p);
  }

  for (const p of layout.placements) {
    const owned = invMap.get(p.itemId);
    if (!owned) {
      errors.push({
        code: 'unowned_item',
        itemId: p.itemId,
        message: `Cannot place unowned item (${p.itemId}).`,
      });
      continue;
    }
    const def = ITEM_CATALOG[owned.catalogId];
    if (def.incompatibleShells.includes(layout.shellId)) {
      errors.push({
        code: 'incompatible_shell',
        itemId: p.itemId,
        message: `${def.label} does not fit in ${shell.label}.`,
      });
    }

    if (p.parentId !== undefined) {
      if (hasParentCycle(layout.placements, p.itemId)) {
        errors.push({
          code: 'parent_cycle',
          itemId: p.itemId,
          message: `${def.label} cannot be stacked in a loop.`,
        });
        continue;
      }
      const parentPlacement = placedById.get(p.parentId);
      const parentOwned = parentPlacement ? invMap.get(parentPlacement.itemId) : undefined;
      if (!parentPlacement || !parentOwned) {
        errors.push({
          code: 'parent_missing',
          itemId: p.itemId,
          message: `${def.label} needs its surface placed first.`,
        });
        continue;
      }
      const parentDef = ITEM_CATALOG[parentOwned.catalogId];
      const count = (childCounts.get(p.parentId) ?? 0) + 1;
      childCounts.set(p.parentId, count);
      if (count > parentDef.surfaceCap) {
        errors.push({
          code: 'surface_capacity',
          itemId: p.itemId,
          message: `${parentDef.label} can only hold ${parentDef.surfaceCap} item${parentDef.surfaceCap === 1 ? '' : 's'}.`,
        });
      }
      continue;
    }

    // A finish covers every wall, so it has no footprint. One at a time.
    if (def.category === 'finish') {
      if (finishId) {
        errors.push({
          code: 'duplicate_finish',
          itemId: p.itemId,
          message: 'The walls can wear one finish at a time.',
        });
      }
      finishId = p.itemId;
      continue;
    }

    const fp = getPlacementFootprint(p, invMap);
    if (!fp) continue;

    if (def.dressing) {
      if (occupiedDressing.has(owned.catalogId)) {
        errors.push({
          code: 'overlap',
          itemId: p.itemId,
          message: `The window already has a ${def.label.toLowerCase()}.`,
        });
      }
      occupiedDressing.set(owned.catalogId, p.itemId);
    }

    if (def.category === 'wall' && p.y !== 0) {
      errors.push({
        code: 'invalid_wall_socket',
        itemId: p.itemId,
        message: `${def.label} must sit along the back wall.`,
      });
    }

    for (const c of fp.cells) {
      if (!inBounds(c.x, c.y)) {
        errors.push({
          code: 'out_of_bounds',
          itemId: p.itemId,
          message: `${def.label} extends outside the room.`,
        });
        continue;
      }
      const idx = cellIndex(c.x, c.y);

      if (def.category === 'wall') {
        if (def.dressing) continue;
        const other = occupiedWall.get(idx);
        if (other && other !== p.itemId) {
          errors.push({
            code: 'overlap',
            itemId: p.itemId,
            message: `${def.label} overlaps another wall fixture.`,
          });
        } else {
          occupiedWall.set(idx, p.itemId);
        }
        continue;
      }

      if (def.category === 'rug') {
        // Rugs are walkable and allowed beneath floor furniture.
        continue;
      }

      if (shellBlockedSet.has(idx)) {
        errors.push({
          code: 'blocked_cell',
          itemId: p.itemId,
          message: `${def.label} cannot sit inside a wall or column.`,
        });
      }

      if (doorClearSet.has(idx)) {
        errors.push({
          code: 'doorway_blocked',
          itemId: p.itemId,
          message: `Doorway blocked — keep the entry clear for leaving.`,
        });
      }

      const other = occupiedSolid.get(idx);
      if (other && other !== p.itemId) {
        const otherLabel = ITEM_CATALOG[invMap.get(other)!.catalogId].label;
        errors.push({
          code: 'overlap',
          itemId: p.itemId,
          message: `${def.label} overlaps ${otherLabel}.`,
        });
      } else {
        occupiedSolid.set(idx, p.itemId);
      }
    }
  }

  const blockedMap = buildBlockedMap(layout, inventory);
  const reachableMap = computeReachableFromDoor(shell.doorCell, blockedMap);

  // Check essential items are placed and reachable from the doorway via 4-dir BFS.
  const essentialCatalogIds = (Object.keys(ITEM_CATALOG) as Array<keyof typeof ITEM_CATALOG>).filter(
    (id) => ITEM_CATALOG[id].essential,
  );
  for (const essId of essentialCatalogIds) {
    const matching = layout.placements.filter((p) => {
      const owned = invMap.get(p.itemId);
      return owned?.catalogId === essId;
    });
    if (matching.length === 0) {
      errors.push({
        code: 'missing_essential',
        message: `${ITEM_CATALOG[essId].label} must stay in the room.`,
      });
      continue;
    }
    const target = matching[0];
    const approaches = getApproachCells(target, invMap, blockedMap);
    const canReach = approaches.some((c) => reachableMap[cellIndex(c.x, c.y)] === 1);
    if (!canReach) {
      const label =
        essId === 'pantry_cupboard'
          ? 'Pantry blocked — leave a path from the door.'
          : `${ITEM_CATALOG[essId].label} blocked — leave a path from the door.`;
      errors.push({
        code: 'unreachable_essential',
        itemId: target.itemId,
        message: label,
      });
    }
  }

  // Anything the resident uses needs one place to stand.
  for (const p of layout.placements) {
    const owned = invMap.get(p.itemId);
    if (!owned || p.parentId) continue;
    const def = ITEM_CATALOG[owned.catalogId];
    if (!def.moment || def.essential) continue;
    if (!canStandBeside(p, invMap, blockedMap, reachableMap)) {
      errors.push({
        code: 'unreachable_item',
        itemId: p.itemId,
        message: `${def.label} needs one open spot beside it, on a path from the door.`,
      });
    }
  }

  const openFloor = reachableMap.reduce((sum, cell) => sum + cell, 0);
  if (openFloor < MIN_OPEN_FLOOR) {
    errors.push({
      code: 'crowded_room',
      message: `Leave a little quiet floor. This plan has ${openFloor} open squares and needs ${MIN_OPEN_FLOOR}.`,
    });
  }

  // Deduplicate identical messages so banners stay concise.
  const seenMsg = new Set<string>();
  const uniqueErrors = errors.filter((e) => {
    if (seenMsg.has(e.message)) return false;
    seenMsg.add(e.message);
    return true;
  });

  if (uniqueErrors.length > 0) {
    return { ok: false, errors: uniqueErrors, blockedMap, reachableMap };
  }
  return { ok: true, errors: [], blockedMap, reachableMap };
}

/**
 * Moves a parent item to (newX, newY) and carries any child surface items by the same delta.
 */
export function moveItemWithChildren(
  layout: ShellLayout,
  itemId: string,
  newX: number,
  newY: number,
  rotation?: RotationQuarter,
): ShellLayout {
  const next = cloneShellLayout(layout);
  const target = next.placements.find((p) => p.itemId === itemId);
  if (!target) return next;
  const dx = newX - target.x;
  const dy = newY - target.y;
  target.x = newX;
  target.y = newY;
  if (rotation !== undefined) {
    target.rotation = rotation;
  }
  // Collect all descendants safely without looping on malformed cycles.
  const visited = new Set<string>([itemId]);
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const p of next.placements) {
      if (p.parentId && visited.has(p.parentId) && !visited.has(p.itemId)) {
        visited.add(p.itemId);
        p.x += dx;
        p.y += dy;
        expanded = true;
      }
    }
  }
  return next;
}

/**
 * Switches to `targetShell`, keeping shared inventory untouched (including wearables)
 * and returning any props incompatible with the target shell back to storage.
 */
export function switchShellLayout(
  layouts: Record<HomeShellId, ShellLayout>,
  targetShell: HomeShellId,
  inventory: readonly OwnedItem[],
): { layout: ShellLayout; returnedItemIds: string[] } {
  const invMap = new Map(inventory.map((item) => [item.id, item]));
  const raw = cloneShellLayout(layouts[targetShell]);
  const returnedItemIds: string[] = [];
  const kept: PlacedItem[] = [];

  for (const p of raw.placements) {
    const owned = invMap.get(p.itemId);
    if (!owned) {
      returnedItemIds.push(p.itemId);
      continue;
    }
    const def = ITEM_CATALOG[owned.catalogId];
    if (def.incompatibleShells.includes(targetShell)) {
      returnedItemIds.push(p.itemId);
      continue;
    }
    kept.push(p);
  }

  // Drop orphaned surface children if their parent was returned.
  const keptIds = new Set(kept.map((p) => p.itemId));
  const finalPlacements = kept.filter((p) => {
    if (p.parentId && !keptIds.has(p.parentId)) {
      returnedItemIds.push(p.itemId);
      return false;
    }
    return true;
  });

  return {
    layout: { shellId: targetShell, placements: finalPlacements },
    returnedItemIds,
  };
}
