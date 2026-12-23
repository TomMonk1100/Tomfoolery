import { mulberry32 } from '../../../lander/rng';
import { STUDY } from '../../composition';
import type { LightState } from '../../lighting';
import {
  GRID_COLS, GRID_ROWS, ITEM_CATALOG, STARTER_IDS, createStarterLayouts,
  type ItemCatalogId, type OwnedItem, type PlacedItem, type ShellLayout,
} from '../../room/catalog';
import { rotatedSize } from '../../room/grid';
import { computeOcclusionFade } from '../../room/routing';
import { rug as starterRug } from '../rug';
import { paintWindowTreatment } from '../shells';
import { dim, lit, makePen, paintModel, type Model, type Project } from './kit';
import { MODELS, hasModel } from './models';
import type { RoomDressing } from './walls';

export type FurnitureDepth = 'back' | 'front';

const AUTHORED = createStarterLayouts();
/** Where the chair menu can put the starter chair without a new drawing. */
const CHAIR_SPOTS = [[8, 2], [5, 5]] as const;

/** Floor squares to room pixels. The corners follow the painted boards. */
export function floorPoint(gx: number, gy: number) {
  const u = gx / GRID_COLS, v = gy / GRID_ROWS;
  const back = [300 + 1260 * u, 575 - 40 * u], front = [40 + 1600 * u, 880 + 20 * u];
  return { x: back[0] + (front[0] - back[0]) * v, y: back[1] + (front[1] - back[1]) * v, scale: 0.86 + 0.3 * v };
}

/** Room pixels back to floor squares. */
export function gridPoint(x: number, y: number) {
  let u = 0.5, v = 0.5;
  for (let i = 0; i < 8; i++) {
    v = (y - 575 + 40 * u) / (305 + 60 * u);
    u = (x - 300 + 260 * v) / (1260 + 340 * v);
  }
  return { x: u * GRID_COLS, y: v * GRID_ROWS };
}

/** Whether a piece centred here shows in the picture, clear of Robin, the table and the painted chair. */
export function showsInPicture(gx: number, gy: number, chairHere = true): boolean {
  const { x, y } = floorPoint(gx, gy);
  if (x > 1570) return false;
  if (x < 880) return x > 790 && y > 800;
  return !(chairHere && x > 1120 && x < 1500 && y < 680);
}

/** True while a starter piece still stands where the room was painted for it. */
export function isPaintedIn(layout: ShellLayout, itemId: string): boolean {
  const p = layout.placements.find((q) => q.itemId === itemId);
  if (!p || p.rotation !== 0) return false;
  const home = AUTHORED[layout.shellId].placements.find((q) => q.itemId === itemId);
  if (home && home.x === p.x && home.y === p.y) return true;
  return itemId === STARTER_IDS.chair && CHAIR_SPOTS.some(([x, y]) => x === p.x && y === p.y);
}

export function roomDressing(layout: ShellLayout | null | undefined, inventory: readonly OwnedItem[] = []): RoomDressing {
  if (!layout) return {};
  const owned = new Map(inventory.map((i) => [i.id, i]));
  const finish = layout.placements.map((p) => owned.get(p.itemId)).find((i) => i && ITEM_CATALOG[i.catalogId].category === 'finish');
  return { finish: finish ?? null, rugAway: !isPaintedIn(layout, STARTER_IDS.rug) };
}

function paintRug(ctx: CanvasRenderingContext2D, id: ItemCatalogId, tone: string, p: PlacedItem, w: number, h: number) {
  const pen = makePen(ctx);
  const random = mulberry32(STUDY.seed + 933);
  const at = (u: number, v: number) => { const q = floorPoint(p.x + u * w, p.y + v * h); return [q.x, q.y] as const; };
  if (id === 'woven_rug') {
    const mid = floorPoint(p.x + w / 2, p.y + h / 2);
    ctx.save();
    ctx.translate(mid.x, mid.y); ctx.scale(mid.scale * 0.92, mid.scale * 0.92); ctx.translate(-1122, -757);
    starterRug(ctx);
    ctx.restore();
    return;
  }
  const colors = [tone, '#e2c59a', dim(tone, 0.3), '#5d7a78', lit(tone, 0.3), '#c58a4e', '#6d5a72'];
  if (id === 'braided_rug') {
    const ring = (r: number) => {
      let path = '';
      for (let i = 0; i < 48; i++) {
        const a = i * Math.PI / 24, [x, y] = at(0.5 + r * 0.5 * Math.cos(a), 0.5 + r * 0.46 * Math.sin(a));
        path += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      return path + 'Z';
    };
    ctx.save(); ctx.translate(-4, 6); pen.fill('#2a1a2c66', ring(0.98)); ctx.restore();
    for (let i = 13; i > 0; i--) {
      const r = i / 13;
      pen.fill(colors[(i * 3) % 7], ring(r));
      const steps = Math.round(20 + 74 * r);
      for (let k = 0; k < steps; k++) {
        const a = k / steps * Math.PI * 2, [x, y] = at(0.5 + (r - 0.038) * 0.5 * Math.cos(a), 0.5 + (r - 0.038) * 0.46 * Math.sin(a));
        pen.oval(k % 2 ? '#fff0c840' : '#26172940', x, y, 4.6, 2.2, a + 0.9);
      }
      pen.line('#33203277', 1.3, ring(r));
    }
    pen.grain(ring(1), 0.3);
    return;
  }
  // The stripes keep a bend, like the creek.
  const edge = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)];
  const shape = 'M' + edge.map((q) => q.join(' ')).join('L') + 'Z';
  ctx.save(); ctx.translate(-3, 5); pen.fill('#2a1a2c66', shape); ctx.restore();
  pen.fill(tone, shape);
  ctx.save(); ctx.clip(new Path2D(shape));
  [['#e2c59a', 0.12, 7], [dim(tone, 0.4), 0.27, 10], ['#c58a4e', 0.44, 5], [lit(tone, 0.5), 0.56, 10], ['#e2c59a', 0.72, 4], [dim(tone, 0.35), 0.87, 8]].forEach(([color, v, width]) => {
    let path = '';
    for (let i = 0; i <= 40; i++) { const u = i / 40, [x, y] = at(u, Number(v) + 0.07 * Math.sin(u * 11)); path += `${i ? 'L' : 'M'}${x} ${y}`; }
    pen.line(String(color), Number(width), path);
  });
  for (let i = 0; i < 420; i++) { const [x, y] = at(random(), random()); pen.oval(i % 2 ? '#fff0c838' : '#26172938', x, y, 5, 1.3, 0.05); }
  ctx.restore();
  pen.grain(shape, 0.32); pen.line('#392c36aa', 1.6, shape);
  for (let i = 0; i <= 16; i++) for (const u of [0, 1]) {
    const [x, y] = at(u, i / 16), d = u ? 1 : -1;
    pen.ink('#e6c79c', 2.6, [x, y, x + d * 5, y + 1, x + d * 10, y + 1, x + d * (14 + random() * 5), y + 3]);
  }
}

/** Small things keep their real size wherever they are set down. */
const TABLE_SLOTS = [[352, 536], [452, 510], [250, 566]] as const;
const CUPBOARD_SLOTS = [[266, 388], [556, 362]] as const;

/** Free patches of wall. Pieces that share one hang in a column. */
function wallSpot(x: number, taken: Map<number, number>) {
  const [key, u, v] = x < 3 ? [0, 138, 452] : x < 4 ? [1, 726, 336] : x < 9 ? [2, 846, 210] : [3, 1466, 408];
  const n = taken.get(key) ?? 0;
  taken.set(key, n + 1);
  return { x: u, y: v + n * 138 };
}

export function paintFurniture(
  ctx: CanvasRenderingContext2D,
  layout: ShellLayout,
  inventory: readonly OwnedItem[],
  light: LightState,
  depth: FurnitureDepth,
  /** Only pieces standing nearer than this point, for painting over someone behind them. */
  nearerThan?: { x: number; y: number },
): void {
  const items = new Map(inventory.map((i) => [i.id, i]));
  const modelOf = (item: OwnedItem): Model | null => (hasModel(item.catalogId) ? MODELS[item.catalogId](item.color) : null);
  const childrenOf = (id: string) => layout.placements.filter((p) => p.parentId === id);
  const small = (p: PlacedItem, x: number, y: number, scale: number) => {
    const item = items.get(p.itemId), model = item && modelOf(item);
    if (!model) return;
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
    if (!['candle_jar', 'enamel_teapot'].includes(item.catalogId)) makePen(ctx).contact(-2, 3, model.w * 0.62, model.d * 0.32 + 4, 0.05, 0.5);
    paintModel(ctx, model, p.rotation);
    ctx.restore();
  };

  const floor: { p: PlacedItem; item: OwnedItem; x: number; y: number; scale: number }[] = [];
  const walls = new Map<number, number>();
  for (const p of layout.placements) {
    const item = items.get(p.itemId);
    if (!item || p.parentId) continue;
    if (nearerThan && !['floor', 'surface'].includes(ITEM_CATALOG[item.catalogId].category)) continue;
    const def = ITEM_CATALOG[item.catalogId];
    if (item.source === 'starter') {
      // The worktable, pantry and window belong to the painted room.
      if (item.id === STARTER_IDS.table || item.id === STARTER_IDS.pantry || item.id === STARTER_IDS.window) continue;
      if (isPaintedIn(layout, item.id)) continue;
    }
    const size = rotatedSize(def.w, def.h, p.rotation);
    if (def.category === 'rug') {
      if (depth === 'back') paintRug(ctx, item.catalogId, item.color, p, size.w, size.h);
    } else if (def.category === 'wall') {
      if (depth !== 'back') continue;
      if (item.catalogId === 'window_treatment') paintWindowTreatment(ctx, item.color, light);
      else if (item.catalogId === 'sill_box') small({ ...p, rotation: 0 }, 1076, 372, 1.06);
      else { const spot = wallSpot(p.x, walls); small({ ...p, rotation: 0 }, spot.x, spot.y, 0.86); }
    } else if (def.category === 'floor' || def.category === 'surface') {
      floor.push({ p, item, ...floorPoint(p.x + size.w / 2, p.y + size.h / 2) });
    }
  }

  // Nearer than the table, or nearer than the chair beside it.
  const near = (f: { x: number; y: number }) => f.y > 762 || (f.x > 930 && f.y > 652);
  floor.sort((a, b) => a.y - b.y || a.p.itemId.localeCompare(b.p.itemId));
  for (const f of floor) {
    if (near(f) !== (depth === 'front')) continue;
    if (nearerThan && (f.y <= nearerThan.y || Math.abs(f.x - nearerThan.x) > 420)) continue;
    const model = modelOf(f.item);
    if (!model) continue;
    const tall = ITEM_CATALOG[f.item.catalogId].tall;
    const high = Math.max(...model.solids.map((s) => s.z + s.h)) * f.scale;
    ctx.save();
    if (tall) {
      ctx.globalAlpha = computeOcclusionFade(
        { x: f.x - model.w * f.scale / 2, y: f.y - high, w: model.w * f.scale, h: high },
        depth === 'front' ? 1 : 0, 0.5, { x: 668, y: 185, w: 150, h: 145 },
      );
    }
    ctx.translate(f.x, f.y); ctx.scale(f.scale, f.scale);
    const at: Project = paintModel(ctx, model, f.p.rotation, !nearerThan);
    const kids = childrenOf(f.p.itemId);
    kids.forEach((kid, i) => {
      const spot = model.surface ?? [model.w * (i + 1) / (kids.length + 1), model.d * 0.6] as const;
      const [x, y] = at(spot[0], spot[1], model.top ?? 0);
      small(kid, x, y, 0.78);
    });
    ctx.restore();
  }

  if (nearerThan) return;
  if (depth === 'front') childrenOf(STARTER_IDS.table).forEach((p, i) => { const [x, y] = TABLE_SLOTS[i % 3]; small(p, x, y, 0.95); });
  else childrenOf(STARTER_IDS.pantry).forEach((p, i) => { const [x, y] = CUPBOARD_SLOTS[i % 2]; small(p, x, y, 0.8); });
}
