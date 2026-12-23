import { resolveLight, type LightState } from '../lighting';
import { REST_POSE, type MotionPose } from '../motion';
import type { AppearanceRecipe } from '../sim/appearance';
import type { MotifId } from '../sim/drawer';
import type { CardiganColor, LoafRecipe } from '../sim/types';
import { armchair, armchairBack, armchairFrontArms } from './armchair';
import { breadAndArms } from './breadAndArms';
import { cat } from './cat';
import type { LightKey } from './rig/face';
import { robinFigure } from './robin';

export const robin = (
  ctx: CanvasRenderingContext2D,
  pose: MotionPose = REST_POSE,
  cardiganColor: CardiganColor = 'mesquite',
  appearance: AppearanceRecipe | null = null,
  lightKey: LightKey = 'dusk',
  loafMark: LoafRecipe | null = null,
  wearableArt: CanvasImageSource | null = null,
) => {
  robinFigure(ctx, pose, cardiganColor, appearance, lightKey, loafMark, wearableArt);
};

export const armsAndBread = (
  ctx: CanvasRenderingContext2D,
  pose: MotionPose = REST_POSE,
  cardiganColor: CardiganColor = 'mesquite',
  latestLoaf: LoafRecipe | null = null,
  appearance: AppearanceRecipe | null = null,
  lightKey: LightKey = 'dusk',
) => {
  breadAndArms(ctx, pose, cardiganColor, latestLoaf, appearance, lightKey);
};

export const chair = (ctx: CanvasRenderingContext2D, light: LightState = resolveLight()) => {
  armchair(ctx, light);
};

export const chairBack = (ctx: CanvasRenderingContext2D, light: LightState = resolveLight()) => {
  armchairBack(ctx, light);
};

export const chairFrontArms = (ctx: CanvasRenderingContext2D) => {
  armchairFrontArms(ctx);
};

export const catLayer = (
  ctx: CanvasRenderingContext2D,
  pose: MotionPose = REST_POSE,
  catReaction: MotifId | null = null,
) => {
  cat(ctx, pose, catReaction);
};
