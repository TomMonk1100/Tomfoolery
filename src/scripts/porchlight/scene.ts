import { ROOM } from './composition';
import { resolveLight, type LightState, type PropOffsets } from './lighting';
import { REST_POSE, type MotionPose } from './motion';
import type { AppearanceRecipe } from './sim/appearance';
import type { MotifId } from './sim/drawer';
import type { OwnedItem, ShellLayout } from './room/catalog';
import type { PetState, PorchLightChapterState, SavedBloomDesign } from './sim/life';
import type {
  ActivityMode,
  CardiganColor,
  ExtraPlateState,
  HomeShellId,
  LoafRecipe,
  TradeId,
} from './sim/types';

export interface SceneDecor {
  wallArt?: CanvasImageSource | null;
  fridgeArt?: CanvasImageSource | null;
  wearableArt?: CanvasImageSource | null;
  catReaction?: MotifId | null;
}

export interface SceneLifeContext {
  pet?: PetState | null;
  vaseBloom?: SavedBloomDesign | null;
  porchLight?: PorchLightChapterState | null;
  rainEnabled?: boolean;
  rainTime?: number;
  reducedMotion?: boolean;
}

export interface SceneRoomContext {
  shellId: HomeShellId;
  layout?: ShellLayout | null;
  inventory?: readonly OwnedItem[];
  activeWork?: { trade: TradeId; mode: ActivityMode } | null;
  life?: SceneLifeContext | null;
}

import { cupboard } from './art/cupboard';
import { leaves } from './art/foreground';
import { furnishings, stool } from './art/furnishings';
import { paintAtmosphere, paintRoomLight } from './art/light';
import {
  paintFictionalRain,
  paintPetCompanion,
  paintPorchLightGlow,
  paintVaseBloom,
} from './art/lifeOverlay';
import { room } from './art/room';
import type { Paint } from './art/shapes';
import { isPaintedIn, paintFurniture, roomDressing } from './art/furniture/place';
import { paintWorkVignette } from './art/shells';
import { STARTER_IDS } from './room/catalog';
import { armsAndBread, catLayer, chair, robin } from './art/subjects';
import { table } from './art/table';
import { town } from './art/town';
import { curtain, sashFrame } from './art/window';

export type PlaneId =
  | 'room'
  | 'town'
  | 'sash'
  | 'curtain'
  | 'stool'
  | 'furnishings'
  | 'cupboard'
  | 'furnitureBack'
  | 'chair'
  | 'cat'
  | 'robin'
  | 'table'
  | 'armsAndBread'
  | 'furnitureFront'
  | 'leaves'
  | 'atmosphere';

export type Plane = [paint: Paint, x: number, y: number, width: number, height: number, id: PlaneId];

export interface PaintedLayer {
  surface: HTMLCanvasElement;
  x: number;
  y: number;
  paint: Paint;
  id: PlaneId;
  width: number;
  height: number;
}

const ANIMATED_IDS = new Set<PlaneId>(['curtain', 'cat', 'robin', 'armsAndBread']);

function usesCustomPetOnChair(pet: PetState | null | undefined): pet is PetState {
  if (!pet) return false;
  return (
    pet.favoriteSpot === 'window_chair' &&
    (pet.status === 'just_us' || pet.species === 'dog' || pet.coat !== 'tabby')
  );
}

function usesOffChairPet(pet: PetState | null | undefined): pet is PetState {
  if (!pet) return false;
  return pet.status !== 'just_us' && pet.favoriteSpot !== 'window_chair';
}

/** The starter chair is only on its own plane while it stands where it was painted. */
export function chairInPlace(roomCtx: SceneRoomContext | null | undefined): boolean {
  return !roomCtx?.layout || isPaintedIn(roomCtx.layout, STARTER_IDS.chair);
}

/** With the chair packed away, a pet that liked it settles on the rug instead. */
export function settledPet(roomCtx: SceneRoomContext | null | undefined): PetState | null {
  const pet = roomCtx?.life?.pet ?? null;
  return pet && pet.favoriteSpot === 'window_chair' && !chairInPlace(roomCtx)
    ? { ...pet, favoriteSpot: 'rug' }
    : pet;
}

/** Pure scene builder (no PixiJS dependency) shared by WebGL mount and Node verification checks. */
export function buildPlanes(
  light: LightState = resolveLight(),
  props: PropOffsets = {},
  pose: MotionPose = REST_POSE,
  cardiganColor: CardiganColor = 'mesquite',
  latestLoaf: LoafRecipe | null = null,
  extraPlate: ExtraPlateState | null = null,
  appearance: AppearanceRecipe | null = null,
  decor: SceneDecor | null = null,
  roomCtx: SceneRoomContext | null = null,
): Plane[] {
  const sx = props.stool?.x ?? 0;
  const sy = props.stool?.y ?? 0;
  const shellId: HomeShellId = roomCtx?.shellId ?? 'mesquite_cottage';
  const life = roomCtx?.life ?? null;
  const pet = settledPet(roomCtx);
  const furnitureLayer = (depth: 'back' | 'front'): Paint => (ctx) => {
    if (roomCtx?.layout && roomCtx.inventory) {
      paintFurniture(ctx, roomCtx.layout, roomCtx.inventory, light, depth);
    }
  };

  const townLayer: Paint = (ctx) => town(ctx, light);
  const sashLayer: Paint = (ctx) => sashFrame(ctx, light);
  const curtainLayer: Paint = (ctx) => curtain(ctx, light, pose.curtainSway);
  const stoolLayer: Paint = (ctx) => {
    ctx.save();
    ctx.translate(sx, sy);
    stool(ctx);
    ctx.restore();
  };
  const roomLayer: Paint = (ctx) => {
    room(ctx, decor?.wallArt ?? null, shellId, roomDressing(roomCtx?.layout, roomCtx?.inventory));
    // Same canvas as the boards, so the sunlight can brighten them.
    paintRoomLight(ctx, light, props);
  };
  const cupboardLayer: Paint = (ctx) => cupboard(ctx, decor?.fridgeArt ?? null);
  const chairLayer: Paint = (ctx) => {
    if (chairInPlace(roomCtx)) chair(ctx, light);
  };
  const catSprite: Paint = (ctx) => {
    if (usesOffChairPet(pet)) {
      return;
    }
    if (usesCustomPetOnChair(pet)) {
      paintPetCompanion(
        ctx,
        pet,
        light,
        shellId,
        pose.catBreath,
        pose.catEarLeft,
        pose.catEarRight,
      );
      return;
    }
    catLayer(ctx, pose, decor?.catReaction ?? null);
  };
  const robinSprite: Paint = (ctx) =>
    robin(ctx, pose, cardiganColor, appearance, light.key, latestLoaf, decor?.wearableArt ?? null);
  const tableLayer: Paint = (ctx) => table(ctx, light, props, extraPlate);
  const armsLayer: Paint = (ctx) =>
    armsAndBread(ctx, pose, cardiganColor, latestLoaf, appearance, light.key);
  const leavesLayer: Paint = (ctx) => leaves(ctx, light);
  const atmosphereLayer: Paint = (ctx) => {
    if (life?.rainEnabled) {
      paintFictionalRain(ctx, true, light, life.rainTime ?? 0, Boolean(life.reducedMotion));
    }
    if (life?.vaseBloom) {
      paintVaseBloom(ctx, life.vaseBloom, light);
    }
    if (usesOffChairPet(pet)) {
      paintPetCompanion(
        ctx,
        pet,
        light,
        shellId,
        pose.catBreath,
        pose.catEarLeft,
        pose.catEarRight,
      );
    }
    if (roomCtx?.activeWork) {
      paintWorkVignette(ctx, roomCtx.activeWork.trade, light, roomCtx.activeWork.mode);
    }
    paintAtmosphere(ctx, light);
    // Glow stays crisp & warm after the night tint veil.
    if (life?.porchLight?.unlocked) {
      paintPorchLightGlow(ctx, true, life.porchLight.projectedMotifId, light);
    }
  };

  return [
    [roomLayer, 0, 0, ROOM.width, ROOM.height, 'room'],
    [townLayer, 940, 50, 420, 315, 'town'],
    [sashLayer, 861, 20, 609, 400, 'sash'],
    [curtainLayer, 1200, 20, 270, 400, 'curtain'],
    [stoolLayer, Math.round(780 + sx), Math.round(385 + sy), 180, 175, 'stool'],
    [furnishings, 1400, 92, 200, 608, 'furnishings'],
    [cupboardLayer, 26, 0, 630, 640, 'cupboard'],
    [furnitureLayer('back'), 0, 0, ROOM.width, ROOM.height, 'furnitureBack'],
    [chairLayer, 935, 300, 570, 390, 'chair'],
    [catSprite, 1165, 418, 180, 112, 'cat'],
    [robinSprite, 410, 24, 500, 780, 'robin'],
    [tableLayer, 0, 365, 790, 535, 'table'],
    [armsLayer, 425, 280, 475, 320, 'armsAndBread'],
    [furnitureLayer('front'), 0, 0, ROOM.width, ROOM.height, 'furnitureFront'],
    [leavesLayer, -12, -12, 752, 924, 'leaves'],
    [atmosphereLayer, 0, 0, ROOM.width, ROOM.height, 'atmosphere'],
  ];
}

/** Softens only the nearest silhouette, before texture upload. Leaves the context as it found it. */
function defocus(ctx: CanvasRenderingContext2D, surface: HTMLCanvasElement) {
  if (!('filter' in ctx)) return;
  ctx.save();
  ctx.resetTransform();
  ctx.filter = 'blur(2.6px)';
  ctx.globalCompositeOperation = 'copy';
  ctx.drawImage(surface, 0, 0);
  ctx.restore();
}

export function paintPlane([paint, x, y, width, height, id]: Plane): PaintedLayer {
  const surface = document.createElement('canvas');
  surface.width = width;
  surface.height = height;
  const ctx = surface.getContext('2d')!;
  ctx.translate(-x, -y);
  paint(ctx);
  if (id === 'leaves') defocus(ctx, surface);
  return { surface, x, y, paint, id, width, height };
}

/**
 * Repaints only the animated sub-planes that actually changed between `prev` and `next`.
 * Static room textures (`room`, `town`, `sash`, `armchair`, `table`, etc.) are untouched.
 */
export function repaintAnimated(
  layers: PaintedLayer[],
  light: LightState,
  next: MotionPose,
  prev: MotionPose,
  cardiganColor: CardiganColor = 'mesquite',
  latestLoaf: LoafRecipe | null = null,
  appearance: AppearanceRecipe | null = null,
  decor: SceneDecor | null = null,
  pet: PetState | null = null,
  shellId: HomeShellId = 'mesquite_cottage',
): PlaneId[] {
  const dirty: PlaneId[] = [];
  const eps = 0.002;

  const curtainDirty = Math.abs(next.curtainSway - prev.curtainSway) > eps;
  const catDirty =
    Math.abs(next.catBreath - prev.catBreath) > eps ||
    Math.abs(next.catEarLeft - prev.catEarLeft) > eps ||
    Math.abs(next.catEarRight - prev.catEarRight) > eps;
  const robinDirty =
    Math.abs(next.eyeX - prev.eyeX) > eps ||
    Math.abs(next.eyeY - prev.eyeY) > eps ||
    Math.abs(next.blink - prev.blink) > eps ||
    Math.abs(next.headTilt - prev.headTilt) > eps ||
    Math.abs(next.headShiftY - prev.headShiftY) > eps ||
    Math.abs(next.ribbonLag - prev.ribbonLag) > eps ||
    Math.abs(next.torsoSettle - prev.torsoSettle) > eps;
  const armsDirty =
    Math.abs(next.towelRelease - prev.towelRelease) > eps ||
    Math.abs(next.torsoSettle - prev.torsoSettle) > eps;

  for (const layer of layers) {
    if (!ANIMATED_IDS.has(layer.id)) continue;
    let paintFn: Paint | null = null;
    if (layer.id === 'curtain' && curtainDirty) {
      paintFn = (ctx) => curtain(ctx, light, next.curtainSway);
    } else if (layer.id === 'cat' && catDirty) {
      if (usesOffChairPet(pet)) {
        continue;
      }
      if (usesCustomPetOnChair(pet)) {
        paintFn = (ctx) =>
          paintPetCompanion(ctx, pet, light, shellId, next.catBreath, next.catEarLeft, next.catEarRight);
      } else {
        paintFn = (ctx) => catLayer(ctx, next, decor?.catReaction ?? null);
      }
    } else if (layer.id === 'robin' && robinDirty) {
      paintFn = (ctx) =>
        robin(ctx, next, cardiganColor, appearance, light.key, latestLoaf, decor?.wearableArt ?? null);
    } else if (layer.id === 'armsAndBread' && armsDirty) {
      paintFn = (ctx) => armsAndBread(ctx, next, cardiganColor, latestLoaf, appearance, light.key);
    }
    if (!paintFn) continue;

    const ctx = layer.surface.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, layer.width, layer.height);
    ctx.translate(-layer.x, -layer.y);
    paintFn(ctx);
    dirty.push(layer.id);
  }
  return dirty;
}

/** Repaints Robin's cardigan bodice and sleeves immediately without touching room textures. */
export function repaintCardigan(
  layers: PaintedLayer[],
  pose: MotionPose,
  cardiganColor: CardiganColor,
  latestLoaf: LoafRecipe | null = null,
  appearance: AppearanceRecipe | null = null,
  light: LightState = resolveLight(),
  wearableArt: CanvasImageSource | null = null,
): PlaneId[] {
  const dirty: PlaneId[] = [];
  for (const layer of layers) {
    if (layer.id !== 'robin' && layer.id !== 'armsAndBread') continue;
    const ctx = layer.surface.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, layer.width, layer.height);
    ctx.translate(-layer.x, -layer.y);
    if (layer.id === 'robin') {
      robin(ctx, pose, cardiganColor, appearance, light.key, latestLoaf, wearableArt);
    } else {
      armsAndBread(ctx, pose, cardiganColor, latestLoaf, appearance, light.key);
    }
    dirty.push(layer.id);
  }
  return dirty;
}

/** Repaints only the loaf/arms plane when a new loaf recipe is baked or imported. */
export function repaintLoaf(
  layers: PaintedLayer[],
  pose: MotionPose,
  cardiganColor: CardiganColor,
  latestLoaf: LoafRecipe | null,
  appearance: AppearanceRecipe | null = null,
  light: LightState = resolveLight(),
): PlaneId[] {
  const dirty: PlaneId[] = [];
  for (const layer of layers) {
    if (layer.id !== 'armsAndBread') continue;
    const ctx = layer.surface.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, layer.width, layer.height);
    ctx.translate(-layer.x, -layer.y);
    armsAndBread(ctx, pose, cardiganColor, latestLoaf, appearance, light.key);
    dirty.push(layer.id);
  }
  return dirty;
}

/** Repaints both resident layers when appearance changes in the Mirror. */
export function repaintResident(
  layers: PaintedLayer[],
  pose: MotionPose,
  cardiganColor: CardiganColor,
  latestLoaf: LoafRecipe | null,
  appearance: AppearanceRecipe | null,
  light: LightState,
  wearableArt: CanvasImageSource | null = null,
): PlaneId[] {
  return repaintCardigan(layers, pose, cardiganColor, latestLoaf, appearance, light, wearableArt);
}

/** Repaints only the table plane when the extra plate appears or updates. */
export function repaintTable(
  layers: PaintedLayer[],
  light: LightState,
  props: PropOffsets,
  extraPlate: ExtraPlateState | null,
): PlaneId[] {
  const dirty: PlaneId[] = [];
  for (const layer of layers) {
    if (layer.id !== 'table') continue;
    const ctx = layer.surface.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, layer.width, layer.height);
    ctx.translate(-layer.x, -layer.y);
    table(ctx, light, props, extraPlate);
    dirty.push(layer.id);
  }
  return dirty;
}

/** Repaints the named planes from a fresh description of the scene. */
function repaintIds(layers: PaintedLayer[], ids: readonly PlaneId[], fresh: readonly Plane[]): PlaneId[] {
  const paintById = new Map<PlaneId, Paint>(fresh.map(([p, , , , , id]) => [id, p]));
  const dirty: PlaneId[] = [];
  for (const layer of layers) {
    const paintFn = ids.includes(layer.id) ? paintById.get(layer.id) : undefined;
    if (!paintFn) continue;
    const ctx = layer.surface.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, layer.width, layer.height);
    ctx.translate(-layer.x, -layer.y);
    paintFn(ctx);
    dirty.push(layer.id);
  }
  return dirty;
}

/** Repaints only Junk Drawer decor planes (`room`, `cupboard`, `cat`, `robin`). */
export function repaintDecor(
  layers: PaintedLayer[],
  light: LightState,
  pose: MotionPose,
  cardiganColor: CardiganColor,
  latestLoaf: LoafRecipe | null,
  appearance: AppearanceRecipe | null,
  decor: SceneDecor | null,
  roomCtx: SceneRoomContext | null = null,
): PlaneId[] {
  return repaintIds(
    layers,
    ['room', 'cupboard', 'cat', 'robin'],
    buildPlanes(light, {}, pose, cardiganColor, latestLoaf, null, appearance, decor, roomCtx),
  );
}

export const ROOM_PLANES: readonly PlaneId[] = [
  'room', 'furnitureBack', 'chair', 'cat', 'furnitureFront', 'atmosphere',
];

/** Repaints the shell, furniture, pet and overlays, or only the planes asked for. */
export function repaintShellAndWork(
  layers: PaintedLayer[],
  light: LightState,
  decor: SceneDecor | null,
  roomCtx: SceneRoomContext,
  pose: MotionPose = REST_POSE,
  ids: readonly PlaneId[] = ROOM_PLANES,
): PlaneId[] {
  return repaintIds(
    layers,
    ids,
    buildPlanes(light, {}, pose, 'mesquite', null, null, null, decor, roomCtx),
  );
}

/** Repaints all light-sensitive planes in place when held/live light changes (zero camera move). */
export function repaintLighting(
  layers: PaintedLayer[],
  light: LightState,
  props: PropOffsets,
  pose: MotionPose,
  cardiganColor: CardiganColor,
  latestLoaf: LoafRecipe | null,
  extraPlate: ExtraPlateState | null,
  appearance: AppearanceRecipe | null,
  decor: SceneDecor | null,
  roomCtx: SceneRoomContext,
): PlaneId[] {
  const fresh = buildPlanes(
    light,
    props,
    pose,
    cardiganColor,
    latestLoaf,
    extraPlate,
    appearance,
    decor,
    roomCtx,
  );
  const paintById = new Map<PlaneId, Paint>(fresh.map(([p, , , , , id]) => [id, p]));
  const dirty: PlaneId[] = [];
  for (const layer of layers) {
    const paintFn = paintById.get(layer.id);
    if (!paintFn) continue;
    const ctx = layer.surface.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, layer.width, layer.height);
    ctx.translate(-layer.x, -layer.y);
    paintFn(ctx);
    if (layer.id === 'leaves') defocus(ctx, layer.surface);
    dirty.push(layer.id);
  }
  return dirty;
}

export const planes: Plane[] = buildPlanes();
export { room, town, sashFrame, curtain, furnishings, cupboard, chair, catLayer, robin, table, armsAndBread, leaves, stool };
