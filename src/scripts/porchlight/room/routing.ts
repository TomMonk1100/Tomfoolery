import { ITEM_CATALOG, type GridPoint, type OwnedItem, type ShellLayout } from './catalog';
import {
  buildBlockedMap,
  cellIndex,
  getApproachCells,
  getPlacementFootprint,
  inBounds,
} from './grid';

const DIRS: readonly GridPoint[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

function manhattan(a: GridPoint, b: GridPoint): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

/**
 * Deterministic 4-directional A* pathfinder with stable tie-breaking (f, h, y, x).
 * Walkable rugs do not block movement.
 */
export function findPath(
  start: GridPoint,
  goal: GridPoint,
  blockedMap: Uint8Array,
): GridPoint[] | null {
  if (!inBounds(start.x, start.y) || !inBounds(goal.x, goal.y)) return null;
  if (start.x === goal.x && start.y === goal.y) return [{ x: start.x, y: start.y }];

  const startIdx = cellIndex(start.x, start.y);
  const goalIdx = cellIndex(goal.x, goal.y);
  if (blockedMap[goalIdx] === 1) return null;

  interface Node {
    x: number;
    y: number;
    idx: number;
    g: number;
    h: number;
    f: number;
  }

  const open: Node[] = [
    {
      x: start.x,
      y: start.y,
      idx: startIdx,
      g: 0,
      h: manhattan(start, goal),
      f: manhattan(start, goal),
    },
  ];
  const gScore = new Map<number, number>([[startIdx, 0]]);
  const cameFrom = new Map<number, number>();
  const closed = new Set<number>();

  while (open.length > 0) {
    open.sort((a, b) => a.f - b.f || a.h - b.h || a.y - b.y || a.x - b.x);
    const current = open.shift()!;
    if (current.idx === goalIdx) {
      const path: GridPoint[] = [];
      let trace: number | undefined = goalIdx;
      while (trace !== undefined) {
        const y = Math.floor(trace / 12);
        const x = trace - y * 12;
        path.push({ x, y });
        trace = cameFrom.get(trace);
      }
      path.reverse();
      return path;
    }
    closed.add(current.idx);

    for (const d of DIRS) {
      const nx = current.x + d.x;
      const ny = current.y + d.y;
      if (!inBounds(nx, ny)) continue;
      const nIdx = cellIndex(nx, ny);
      if (closed.has(nIdx) || blockedMap[nIdx] === 1) continue;
      const tentativeG = current.g + 1;
      const prevG = gScore.get(nIdx);
      if (prevG === undefined || tentativeG < prevG) {
        cameFrom.set(nIdx, current.idx);
        gScore.set(nIdx, tentativeG);
        const h = manhattan({ x: nx, y: ny }, goal);
        const existing = open.find((n) => n.idx === nIdx);
        if (existing) {
          existing.g = tentativeG;
          existing.h = h;
          existing.f = tentativeG + h;
        } else {
          open.push({ x: nx, y: ny, idx: nIdx, g: tentativeG, h, f: tentativeG + h });
        }
      }
    }
  }
  return null;
}

export interface WalkState {
  targetItemId: string;
  current: GridPoint;
  goal: GridPoint | null;
  path: GridPoint[];
  status: 'walking' | 'arrived' | 'unreachable';
  replanned: boolean;
}

function chooseBestApproachPath(
  from: GridPoint,
  targetItemId: string,
  layout: ShellLayout,
  inventory: readonly OwnedItem[],
): { goal: GridPoint; path: GridPoint[] } | null {
  const placement = layout.placements.find((p) => p.itemId === targetItemId);
  if (!placement) return null;
  const invMap = new Map(inventory.map((item) => [item.id, item]));
  const blockedMap = buildBlockedMap(layout, inventory);
  const approaches = getApproachCells(placement, invMap, blockedMap);
  if (approaches.length === 0) return null;

  let best: { goal: GridPoint; path: GridPoint[] } | null = null;
  for (const goal of approaches) {
    const path = findPath(from, goal, blockedMap);
    if (!path) continue;
    if (
      !best ||
      path.length < best.path.length ||
      (path.length === best.path.length &&
        (goal.y < best.goal.y || (goal.y === best.goal.y && goal.x < best.goal.x)))
    ) {
      best = { goal, path };
    }
  }
  return best;
}

export function createWalkToItem(
  from: GridPoint,
  targetItemId: string,
  layout: ShellLayout,
  inventory: readonly OwnedItem[],
): WalkState {
  const best = chooseBestApproachPath(from, targetItemId, layout, inventory);
  if (!best) {
    return {
      targetItemId,
      current: { ...from },
      goal: null,
      path: [],
      status: 'unreachable',
      replanned: false,
    };
  }
  if (best.path.length <= 1) {
    return {
      targetItemId,
      current: { ...from },
      goal: best.goal,
      path: [],
      status: 'arrived',
      replanned: false,
    };
  }
  return {
    targetItemId,
    current: { ...from },
    goal: best.goal,
    path: best.path.slice(1),
    status: 'walking',
    replanned: false,
  };
}

/**
 * Advances one tile along `walk`, re-checking approach cells and replanning cleanly
 * if the target item or obstacles moved mid-walk.
 */
export function stepWalkWithRecheck(
  walk: WalkState,
  layout: ShellLayout,
  inventory: readonly OwnedItem[],
): WalkState {
  if (walk.status !== 'walking') return walk;

  const placement = layout.placements.find((p) => p.itemId === walk.targetItemId);
  if (!placement) {
    return { ...walk, status: 'unreachable', path: [], goal: null };
  }

  const invMap = new Map(inventory.map((item) => [item.id, item]));
  const blockedMap = buildBlockedMap(layout, inventory);
  const currentApproaches = getApproachCells(placement, invMap, blockedMap);
  const goalStillValid =
    walk.goal !== null &&
    currentApproaches.some((c) => c.x === walk.goal!.x && c.y === walk.goal!.y);
  const nextStep = walk.path[0];
  const pathClear =
    walk.path.length > 0 &&
    walk.path.every((step) => inBounds(step.x, step.y) && blockedMap[cellIndex(step.x, step.y)] === 0);

  let workingPath = walk.path;
  let workingGoal = walk.goal;
  let replanned = false;

  if (!goalStillValid || !pathClear || !nextStep) {
    const recomputed = chooseBestApproachPath(walk.current, walk.targetItemId, layout, inventory);
    if (!recomputed) {
      return { ...walk, status: 'unreachable', path: [], goal: null, replanned: true };
    }
    if (recomputed.path.length <= 1) {
      return {
        ...walk,
        current: { ...walk.current },
        goal: recomputed.goal,
        path: [],
        status: 'arrived',
        replanned: true,
      };
    }
    workingGoal = recomputed.goal;
    workingPath = recomputed.path.slice(1);
    replanned = true;
  }

  const [step, ...rest] = workingPath;
  return {
    targetItemId: walk.targetItemId,
    current: { ...step },
    goal: workingGoal,
    path: rest,
    status: rest.length === 0 ? 'arrived' : 'walking',
    replanned,
  };
}

export type RenderEntityKind = 'rug' | 'chair_back' | 'furniture' | 'actor' | 'chair_arms' | 'foreground';

export interface RenderEntity {
  id: string;
  kind: RenderEntityKind;
  sortY: number;
  x?: number;
}

const KIND_ORDER: Record<RenderEntityKind, number> = {
  rug: 0,
  chair_back: 1,
  furniture: 2,
  actor: 3,
  chair_arms: 4,
  foreground: 5,
};

/**
 * Splits seated chairs cleanly around the actor: `chair_back < actor < chair_arms`.
 */
export function sortRenderEntities(entities: readonly RenderEntity[]): RenderEntity[] {
  return [...entities].sort((a, b) => {
    if (a.sortY !== b.sortY) return a.sortY - b.sortY;
    const ka = KIND_ORDER[a.kind];
    const kb = KIND_ORDER[b.kind];
    if (ka !== kb) return ka - kb;
    return a.id.localeCompare(b.id);
  });
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/**
 * Returns opacity `0.42` when a tall foreground piece overlaps Robin's face box, else `1`.
 */
export function computeOcclusionFade(
  tallPieceRect: Rect,
  tallPieceSortY: number,
  actorSortY: number,
  actorFaceRect: Rect,
): number {
  if (tallPieceSortY <= actorSortY) return 1;
  return rectsOverlap(tallPieceRect, actorFaceRect) ? 0.42 : 1;
}

export function getItemCatalogCenter(
  layout: ShellLayout,
  inventory: readonly OwnedItem[],
  itemId: string,
): GridPoint | null {
  const p = layout.placements.find((x) => x.itemId === itemId);
  if (!p) return null;
  const invMap = new Map(inventory.map((i) => [i.id, i]));
  const fp = getPlacementFootprint(p, invMap);
  if (!fp) return null;
  return { x: p.x + fp.w / 2, y: p.y + fp.h / 2 };
}

export function isTallPlacement(
  itemId: string,
  inventory: readonly OwnedItem[],
): boolean {
  const item = inventory.find((i) => i.id === itemId);
  if (!item) return false;
  return ITEM_CATALOG[item.catalogId].tall;
}
