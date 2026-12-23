import { ROOM } from './composition';
import { resolveLight, type LightState, type PropOffsets } from './lighting';
import type { OwnedItem, ShellLayout } from './room/catalog';
import { STARTER_IDS } from './room/catalog';
import type { PorchLightChapterState, SavedBloomDesign } from './sim/life';
import type { ExtraPlateState, HomeShellId, LoafRecipe } from './sim/types';
import { armchair } from './art/armchair';
import { breadAlone } from './art/loafOnTable';
import { cupboard } from './art/cupboard';
import { leaves } from './art/foreground';
import { furnishings, stool } from './art/furnishings';
import { isPaintedIn, paintFurniture, roomDressing } from './art/furniture/place';
import { paintAtmosphere, paintRoomLight } from './art/light';
import { paintFictionalRain, paintPorchLightGlow, paintVaseBloom } from './art/lifeOverlay';
import { room } from './art/room';
import type { Paint } from './art/shapes';
import { table } from './art/table';
import { town } from './art/town';
import { curtain, sashFrame } from './art/window';

/** Everything about the room that a plane may need. People and pets are the cast's business. */
export interface SceneContext {
  light: LightState;
  props?: PropOffsets;
  shellId: HomeShellId;
  layout?: ShellLayout | null;
  inventory?: readonly OwnedItem[];
  loaf?: LoafRecipe | null;
  extraPlate?: ExtraPlateState | null;
  wallArt?: CanvasImageSource | null;
  fridgeArt?: CanvasImageSource | null;
  vaseBloom?: SavedBloomDesign | null;
  porchLight?: PorchLightChapterState | null;
  rain?: boolean;
  rainTime?: number;
  sway?: number;
  still?: boolean;
}

export type PlaneId =
  | 'room' | 'town' | 'sash' | 'curtain' | 'stool' | 'furnishings' | 'cupboard' | 'furnitureBack'
  | 'chair' | 'table' | 'loaf' | 'furnitureFront' | 'leaves' | 'atmosphere';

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

/** The poster hangs on the bare boards beside the window, where every screen can see it. */
export const POSTER = { x: 668, y: 208, w: 118, h: 134 } as const;

/** The starter chair is only on its own plane while it stands where it was painted. */
export const chairInPlace = (layout: ShellLayout | null | undefined) => !layout || isPaintedIn(layout, STARTER_IDS.chair);

function poster(ctx: CanvasRenderingContext2D, art: CanvasImageSource) {
  const { x, y, w, h } = POSTER;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.transform(1, 0.02, -0.02, 1, 0, 0);
  ctx.fillStyle = '#1f122655';
  ctx.fillRect(-w / 2 + 3, -h / 2 + 6, w + 6, h + 4);
  ctx.fillStyle = '#5b3428';
  ctx.fillRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12);
  ctx.fillStyle = '#c98a55';
  ctx.fillRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8);
  ctx.drawImage(art, -w / 2, -h / 2, w, h);
  ctx.restore();
}

/** Pure scene builder (no PixiJS dependency) shared by the page and the picture checks. */
export function buildPlanes(scene: SceneContext = { light: resolveLight(), shellId: 'mesquite_cottage' }): Plane[] {
  const { light, props = {}, layout = null, inventory = [], shellId } = scene;
  const sx = props.stool?.x ?? 0, sy = props.stool?.y ?? 0;
  const furniture = (depth: 'back' | 'front'): Paint => (ctx) => {
    if (depth === 'back' && scene.wallArt) poster(ctx, scene.wallArt);
    if (layout) paintFurniture(ctx, layout, inventory, light, depth);
  };
  return [
    [(ctx) => {
      room(ctx, null, shellId, roomDressing(layout, inventory));
      // Same canvas as the boards, so the sunlight can brighten them.
      paintRoomLight(ctx, light, props);
    }, 0, 0, ROOM.width, ROOM.height, 'room'],
    [(ctx) => town(ctx, light), 940, 50, 420, 315, 'town'],
    [(ctx) => sashFrame(ctx, light), 861, 20, 609, 400, 'sash'],
    [(ctx) => curtain(ctx, light, scene.sway ?? 0), 1200, 20, 270, 400, 'curtain'],
    [(ctx) => { ctx.save(); ctx.translate(sx, sy); stool(ctx); ctx.restore(); }, Math.round(780 + sx), Math.round(385 + sy), 180, 175, 'stool'],
    [furnishings, 1400, 92, 200, 608, 'furnishings'],
    [(ctx) => cupboard(ctx, scene.fridgeArt ?? null), 26, 0, 630, 640, 'cupboard'],
    [furniture('back'), 0, 0, ROOM.width, ROOM.height, 'furnitureBack'],
    [(ctx) => { if (chairInPlace(layout)) armchair(ctx, light); }, 935, 300, 570, 390, 'chair'],
    [(ctx) => table(ctx, light, props, scene.extraPlate ?? null), 0, 365, 790, 535, 'table'],
    [(ctx) => breadAlone(ctx, scene.loaf ?? null), 425, 280, 475, 320, 'loaf'],
    [furniture('front'), 0, 0, ROOM.width, ROOM.height, 'furnitureFront'],
    [(ctx) => leaves(ctx, light), -12, -12, 752, 924, 'leaves'],
    [(ctx) => {
      if (scene.rain) paintFictionalRain(ctx, true, light, scene.rainTime ?? 0, Boolean(scene.still));
      if (scene.vaseBloom) paintVaseBloom(ctx, scene.vaseBloom, light);
      paintAtmosphere(ctx, light);
      // Glow stays crisp and warm after the night tint veil.
      if (scene.porchLight?.unlocked) paintPorchLightGlow(ctx, true, scene.porchLight.projectedMotifId, light);
    }, 0, 0, ROOM.width, ROOM.height, 'atmosphere'],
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

/** Repaints the named planes in place, or every plane, and says which ones changed. */
export function repaint(layers: readonly PaintedLayer[], scene: SceneContext, ids?: readonly PlaneId[]): PlaneId[] {
  const fresh = new Map(buildPlanes(scene).map((plane) => [plane[5], plane[0]]));
  const dirty: PlaneId[] = [];
  for (const layer of layers) {
    if (ids && !ids.includes(layer.id)) continue;
    const ctx = layer.surface.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, layer.width, layer.height);
    ctx.translate(-layer.x, -layer.y);
    fresh.get(layer.id)!(ctx);
    if (layer.id === 'leaves') defocus(ctx, layer.surface);
    dirty.push(layer.id);
  }
  return dirty;
}
