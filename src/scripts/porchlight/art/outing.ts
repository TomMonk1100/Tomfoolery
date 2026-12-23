import type { LightState } from '../lighting';
import { REST_POSE, type MotionPose } from '../motion';
import { ITEM_CATALOG, STARTER_IDS, type ItemCatalogId, type OwnedItem, type PlacedItem, type ShellLayout } from '../room/catalog';
import { buildBlockedMap, getApproachCells, rotatedSize } from '../room/grid';
import { findPath } from '../room/routing';
import type { AppearanceRecipe } from '../sim/appearance';
import type { ActiveRoutine } from '../sim/life';
import { floorPoint, isPaintedIn, paintFurniture } from './furniture/place';
import { makePen } from './furniture/kit';
import { MODELS, hasModel } from './furniture/models';
import { armchairFrontArms } from './armchair';
import type { ExpressionId } from './rig/face';
import { renderCharacter } from './rig/render';
import { RIG_CENTER_X, RIG_GROUND_Y, type Facing, type PoseKind } from './rig/skeleton';

/** A trip from the bread to a piece of furniture and back. Pure data, sampled by time. */
export interface Outing {
  steps: { x: number; y: number }[];
  /** Milliseconds from the table to each step. */
  times: number[];
  stay: { x: number; y: number; facing: Facing; pose: PoseKind; scale: number; expression: ExpressionId; front: boolean };
  itemId: string;
  stayMs: number;
  /** The starter chair slides toward the middle on narrow screens. Follow it. */
  withChair: boolean;
  lap: boolean;
}

export interface Whereabouts {
  x: number;
  y: number;
  scale: number;
  facing: Facing;
  pose: PoseKind;
  expression: ExpressionId;
  walkPhase: number;
  /** Which furniture the resident stands between. */
  depth: 'behind_chair' | 'middle' | 'front';
  arrived: boolean;
  /** 0 to 1, how much of the chair’s own shift applies here. */
  withChair: number;
  lap: boolean;
}

export const WALKER_BOX = { width: 620, height: 860, footX: 310, footY: 820 };
const WORK_SPOT = { x: 738, y: 766 };
const SPEED = 150; // Room pixels a second. An unhurried crossing takes a few seconds.
const SITTABLE = new Set<ItemCatalogId>([
  'reading_armchair', 'rocking_chair', 'loveseat', 'church_pew', 'wingback', 'floor_cushions', 'porch_set', 'window_seat',
  'cot_daybed', 'iron_bedstead', 'hammock', 'floor_bed', 'sleigh_bed',
]);

/** Someone across the room is smaller than someone at the table. */
export const residentScale = (y: number) => Math.max(1.42, Math.min(2.35, 1.5 + (y - 610) * 0.0044));

function squareAt(p: { x: number; y: number }) {
  let best = { x: 5, y: 5 }, least = Infinity;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 12; x++) {
    const q = floorPoint(x + 0.5, y + 0.5), d = Math.hypot(q.x - p.x, (q.y - p.y) * 1.6);
    if (d < least) { least = d; best = { x, y }; }
  }
  return best;
}

export function planOuting(
  layout: ShellLayout,
  inventory: readonly OwnedItem[],
  routine: ActiveRoutine,
  chairTaken: boolean,
  stayMs: number,
  chairShift = { x: 0, y: 0 },
): Outing | null {
  const owned = new Map(inventory.map((i) => [i.id, i]));
  const target = routine.catalogId && layout.placements.find((p) => owned.get(p.itemId)?.catalogId === routine.catalogId);
  const at = target ? target.parentId ? layout.placements.find((p) => p.itemId === target.parentId) : target : null;
  if (!at || at.itemId === STARTER_IDS.table) return null;
  const item = owned.get(at.itemId);
  if (!item) return null;
  // These two were never drawn where the starter plan has them.
  if ((at.itemId === STARTER_IDS.daybed || at.itemId === STARTER_IDS.mirror) && isPaintedIn(layout, at.itemId)) return null;

  const blocked = buildBlockedMap(layout, inventory);
  const from = squareAt(WORK_SPOT);
  const def = ITEM_CATALOG[item.catalogId];
  const size = rotatedSize(def.w, def.h, at.rotation);
  const middle = { x: at.x + size.w / 2, y: at.y + size.h / 2 };
  // Stand where the picture can see them: in front if possible, then beside.
  const options = getApproachCells(at, owned, blocked)
    .map((cell) => ({ cell, path: findPath(from, cell, blocked) }))
    .filter((o): o is { cell: { x: number; y: number }; path: { x: number; y: number }[] } => Boolean(o.path))
    .sort((a, b) => (b.cell.y - a.cell.y) || Math.abs(a.cell.x + 0.5 - middle.x) - Math.abs(b.cell.x + 0.5 - middle.x));
  const chosen = options[0];
  if (!chosen) return null;

  const painted = at.itemId === STARTER_IDS.chair && isPaintedIn(layout, at.itemId);
  const sits = SITTABLE.has(item.catalogId) && at.rotation === 0 && !painted;
  const stand = floorPoint(chosen.cell.x + 0.5, chosen.cell.y + 0.5);
  const centre = floorPoint(middle.x, middle.y);
  let stay: Outing['stay'];
  const lap = painted && !chairTaken;
  if (lap) {
    stay = { x: 1262 + chairShift.x, y: 672 + chairShift.y, facing: 'front', pose: 'seated', scale: 1.5, expression: 'calm', front: false };
  } else if (sits && hasModel(item.catalogId)) {
    const model = MODELS[item.catalogId](item.color);
    const forward = model.d / 2 - 8;
    const y = centre.y + forward * 0.4 * centre.scale;
    stay = {
      x: centre.x - forward * 0.42 * centre.scale, y: y + 12, facing: 'front', pose: 'seated', scale: Math.min(1.58, residentScale(y) * 0.96),
      expression: def.family === 'bed' ? 'sleepy' : 'calm', front: centre.y > 762 || (centre.x > 930 && centre.y > 652),
    };
  } else {
    const beside = Math.abs(chosen.cell.x + 0.5 - middle.x) > size.w / 2;
    stay = {
      x: stand.x, y: stand.y, scale: residentScale(stand.y), expression: chairTaken && painted ? 'warm_smile' : 'focused',
      facing: beside ? (middle.x > chosen.cell.x + 0.5 ? 'three_quarter_right' : 'three_quarter_left') : chosen.cell.y >= at.y + size.h ? 'back' : 'front',
      pose: painted ? 'greeting' : 'standing', front: false,
    };
  }

  const steps = [WORK_SPOT, ...chosen.path.slice(1).map((c) => { const p = floorPoint(c.x + 0.5, c.y + 0.5); return { x: p.x, y: p.y }; }), { x: stay.x, y: stay.y }];
  const times = [0];
  for (let i = 1; i < steps.length; i++) times.push(times[i - 1] + (Math.hypot(steps[i].x - steps[i - 1].x, (steps[i].y - steps[i - 1].y) * 1.7) / SPEED) * 1000);
  return { steps, times, stay, itemId: at.itemId, stayMs, withChair: painted, lap };
}

/** Out the front of the picture, toward the door. */
export function planLeaving(): Outing {
  const steps = [WORK_SPOT, { x: 860, y: 850 }, { x: 900, y: 1560 }];
  return {
    steps, times: [0, 900, 4300], stayMs: Number.MAX_SAFE_INTEGER / 4, itemId: 'door', withChair: false, lap: false,
    stay: { x: 900, y: 1560, facing: 'front', pose: 'standing', scale: 2.35, expression: 'calm', front: true },
  };
}

export const outingLength = (o: Outing) => o.times.at(-1)! * 2 + o.stayMs;

/** Null before it begins and once they are back at the table. */
export function sampleOuting(o: Outing, elapsed: number, still = false): Whereabouts | null {
  const walk = o.times.at(-1)!;
  if (elapsed < 0 || elapsed >= walk * 2 + o.stayMs) return null;
  const home = elapsed > walk + o.stayMs;
  const t = home ? walk * 2 + o.stayMs - elapsed : elapsed;
  if (still || t >= walk) {
    const { front, ...stay } = o.stay;
    return {
      ...stay, walkPhase: 0, arrived: true, withChair: o.withChair ? 1 : 0, lap: o.lap,
      depth: front ? 'front' : o.withChair ? 'middle' : depthAt(stay.x, stay.y),
    };
  }
  let i = 1;
  while (i < o.times.length - 1 && o.times[i] < t) i++;
  const a = o.steps[i - 1], b = o.steps[i], part = (t - o.times[i - 1]) / Math.max(1, o.times[i] - o.times[i - 1]);
  const x = a.x + (b.x - a.x) * part, y = a.y + (b.y - a.y) * part;
  const dir = home ? -1 : 1, dx = (b.x - a.x) * dir, dy = (b.y - a.y) * dir;
  return {
    x, y, scale: residentScale(y), pose: 'walking', expression: 'calm', walkPhase: (t / 1000) * 6.4, arrived: false,
    facing: Math.abs(dx) > Math.abs(dy) * 0.8 ? (dx > 0 ? 'three_quarter_right' : 'three_quarter_left') : dy < 0 ? 'back' : 'front',
    depth: depthAt(x, y), withChair: o.withChair ? t / walk : 0, lap: false,
  };
}

function depthAt(x: number, y: number): Whereabouts['depth'] {
  return y > 772 ? 'front' : x > 1010 && y < 646 ? 'behind_chair' : 'middle';
}

/** Robin's painted clothes, cut for a body that can walk away from the table. */
export function walkingClothes(appearance: AppearanceRecipe): AppearanceRecipe {
  if (appearance.customized || appearance.presetId !== 'robin') return appearance;
  return {
    ...appearance,
    hair: { ...appearance.hair, backStyle: 'short_taper' },
    wardrobe: { ...appearance.wardrobe, top: 'blouse', topColor: '#2c5d4c', outerwear: 'apron', outerwearColor: '#eedabd', outerwearOpen: false, bottomColor: '#4d2b35' },
  };
}

export function paintResidentAway(
  ctx: CanvasRenderingContext2D,
  who: Whereabouts,
  appearance: AppearanceRecipe,
  light: LightState,
  room: { layout: ShellLayout; inventory: readonly OwnedItem[] },
  motion: MotionPose = REST_POSE,
) {
  const x = WALKER_BOX.footX, y = WALKER_BOX.footY;
  ctx.save();
  if (who.pose !== 'seated') makePen(ctx).contact(x - 6, y + 4, 62 * who.scale / 1.6, 13 * who.scale / 1.6, -0.05, 0.62);
  ctx.translate(x - RIG_CENTER_X * who.scale, y - RIG_GROUND_Y * who.scale);
  ctx.scale(who.scale, who.scale);
  renderCharacter(ctx, walkingClothes(appearance), {
    pose: who.pose, facing: who.facing, expression: who.expression, lightKey: light.key, walkPhase: who.walkPhase, motionPose: motion,
  });
  ctx.restore();
  if (who.lap) {
    ctx.save();
    ctx.translate(x - 1262, y - 672);
    armchairFrontArms(ctx);
    ctx.restore();
  }
  // Furniture nearer than their feet covers them again.
  ctx.save();
  ctx.translate(x - who.x, y - who.y);
  paintFurniture(ctx, room.layout, room.inventory, light, 'back', { x: who.x, y: who.y + (who.pose === 'seated' ? 40 : 6) });
  ctx.restore();
}

/** Says what the picture shows when the cat got there first. */
export function outingLine(name: string, routine: ActiveRoutine, placement: PlacedItem | undefined, chairTaken: string | null): string {
  if (chairTaken && placement?.itemId === STARTER_IDS.chair) return `${name} goes for the armchair. ${chairTaken} has it, and is keeping it.`;
  const line = routine.label.charAt(0).toLowerCase() + routine.label.slice(1);
  return `${name} ${line}.`;
}
