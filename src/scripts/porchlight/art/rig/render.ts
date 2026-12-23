import type { AppearanceRecipe } from '../../sim/appearance';
import type { LoafRecipe } from '../../sim/types';
import { REST_POSE, type MotionPose } from '../../motion';
import { tools } from '../materials';
import { paintFace, type ExpressionId, type LightKey } from './face';
import { paintHairBack, paintHairFrontAndDetails } from './hair';
import {
  RIG_CENTER_X,
  RIG_GROUND_Y,
  solveSkeleton,
  solveTwoBoneIK,
  type Vec2,
  type Facing,
  type PoseKind,
  type ReachTarget,
  type SolvedSkeleton,
} from './skeleton';
import { paintCollar, paintSleevesAndHands, paintWardrobeBack, paintWardrobeFront } from './wardrobe';

export interface RenderCharacterOptions {
  facing?: Facing;
  pose?: PoseKind;
  expression?: ExpressionId;
  lightKey?: LightKey;
  motionPose?: MotionPose;
  reachTarget?: ReachTarget | null;
  walkPhase?: number;
  loafMark?: LoafRecipe | null;
  wearableArt?: CanvasImageSource | null;
}

/** Unified 240×320 procedural character renderer shared by Mirror studio and kitchen scene. */
export function renderCharacter(
  ctx: CanvasRenderingContext2D,
  appearance: AppearanceRecipe,
  options: RenderCharacterOptions = {},
): SolvedSkeleton {
  const facing: Facing = options.facing ?? 'front';
  const pose: PoseKind = options.pose ?? 'standing';
  const lightKey: LightKey = options.lightKey ?? 'afternoon';
  const expression: ExpressionId = options.expression ?? 'warm_smile';
  const motionPose = options.motionPose ?? REST_POSE;

  const skel = solveSkeleton(appearance.build, {
    facing,
    pose,
    posture: appearance.mannerism.posture,
    mannerism: appearance.mannerism,
    reachTarget: options.reachTarget,
    walkPhase: options.walkPhase,
    motionPose,
    wardrobe: appearance.wardrobe,
  });

  // Back layers
  paintHairBack(ctx, skel, appearance.hair, facing, lightKey);
  paintWardrobeBack(ctx, skel, appearance.wardrobe, facing);

  // Body & face
  paintWardrobeFront(ctx, skel, appearance.wardrobe, facing, {
    loafMark: options.loafMark,
    wearableArt: options.wearableArt,
  });
  paintFace(ctx, skel, appearance.face, { facing, expression, lightKey, motionPose });
  paintCollar(ctx, skel, appearance.wardrobe, facing, options.wearableArt);

  // Front hair, eyewear, hearing aid and hats
  paintHairFrontAndDetails(ctx, skel, appearance.hair, facing, lightKey, appearance.face);
  // Both hands are in front of the clothes. The far sleeve goes first.
  paintSleevesAndHands(ctx, skel, appearance, facing, lightKey);

  return skel;
}

const kitchenFacing = 'three_quarter_left';
const floorY = 766;

/** Both sides of the table use the same rest anchors. A shift in the cloth
 * changes the hands, never the feet. Solve in rig space to keep limb lengths. */
export function solveKitchenPose(appearance: AppearanceRecipe, motion: MotionPose = REST_POSE) {
  const skel = solveSkeleton(appearance.build, {
    facing: kitchenFacing, pose: 'reaching', posture: appearance.mannerism.posture,
    motionPose: motion, wardrobe: appearance.wardrobe,
  });
  const restShoulder = skel.shoulderL.y - motion.torsoSettle * 2.2;
  const rise = RIG_GROUND_Y - restShoulder;
  const arm = skel.upperArmLen + skel.lowerArmLen;
  const left = { x: 548, y: 483 };
  const right = { x: 657, y: 511 };
  // Leave reach in reserve on a long torso. Bring shorter residents to
  // counter height on a small step instead of lengthening their forearms.
  const scale = Math.min(2.4, (floorY - right.y) / Math.max(1, rise - arm * 0.73));
  const counterY = Math.max(405, right.y - arm * scale * 0.86);
  const stepHeight = floorY - (counterY + rise * scale);
  const ground = stepHeight > 5 ? floorY - stepHeight : floorY;
  const ty = ground - RIG_GROUND_Y * scale;
  const limit = (shoulder: Vec2, hand: Vec2) => {
    const dy = hand.y - (ty + restShoulder * scale);
    const dx = Math.sqrt(Math.max(0, (arm * scale * 0.91) ** 2 - dy ** 2));
    return hand.x + dx - (shoulder.x - RIG_CENTER_X) * scale;
  };
  const footX = Math.min(728, limit(skel.shoulderR, left), limit(skel.shoulderL, right));
  const tx = footX - RIG_CENTER_X * scale;
  // The arm beyond the loaf points into the room. Project both bones
  // together so the elbow stays relaxed instead of folding across the bib.
  const reach = (shoulder: Vec2, hand: Vec2, beyondLoaf: boolean) => {
    const target = {
      x: (hand.x - 1.2 * motion.towelRelease - tx) / scale,
      y: (hand.y - 2.8 * motion.towelRelease - ty) / scale,
    };
    const distance = Math.hypot((hand.x - tx) / scale - shoulder.x, (hand.y - ty) / scale - restShoulder);
    const projection = beyondLoaf ? Math.min(1, distance / (arm * 0.95)) : 1;
    const bend = beyondLoaf && shoulder.x - (hand.x - tx) / scale < distance * 0.36 ? 1 : -1;
    return solveTwoBoneIK(shoulder, target, skel.upperArmLen * projection, skel.lowerArmLen * projection, bend);
  };
  const l = reach(skel.shoulderL, right, false);
  const r = reach(skel.shoulderR, left, true);
  skel.elbowL = l.elbow;
  skel.elbowR = r.elbow;
  skel.handL = l.hand;
  skel.handR = r.hand;
  skel.reachedLeft = l.reached;
  skel.reachedRight = r.reached;
  return { skel, tx, ty, scale, footX, ground };
}

function paintStep(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  const h = floorY - y;
  const { ink, dryBrush, contact, grain } = tools(ctx);
  contact(-22, h + 2, 127, 20, -0.07, 0.58);
  const wood = ctx.createLinearGradient(-70, 0, 74, 0);
  wood.addColorStop(0, '#38202c');
  wood.addColorStop(0.76, '#78402a');
  wood.addColorStop(1, '#ab5a30');
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#3e252c';
  const panel = `M-65 0H68V${h}L-65 ${h + 4}Z`;
  ctx.fillStyle = wood;
  ctx.fill(new Path2D(panel));
  ctx.stroke(new Path2D(panel));
  ctx.fillStyle = '#351a266b';
  ctx.fillRect(-65, 4, 132, h * 0.19);
  dryBrush(807, '#ffa85938', -24, h * 0.64, 87, Math.min(19, h * 0.28), -0.035);
  grain(panel, 0.19);
  const top = 'M-76 -2L-56 -16L75 -16L65 0L-76 3Z';
  ctx.fillStyle = '#c88143';
  ctx.fill(new Path2D(top));
  ctx.stroke(new Path2D(top));
  const edge = new Path2D('M-76 -2L64 -5L75 -16V-6L65 6L-76 9Z');
  ctx.fillStyle = '#88482e';
  ctx.fill(edge);
  ctx.stroke(edge);
  ink('#ffcc73', 2.6, [-32, -2, 5, -3, 55, -3, 65, -5]);
  ink('#ffd378', 2, [64, -4, 66, -7, 72, -13, 74, -15]);
  for (const dir of [-1, 1]) {
    ctx.fillStyle = '#3e272d';
    ctx.beginPath();
    ctx.ellipse(56 * dir, h * 0.55, 2.6, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ink('#e49b55', 1.5, [56 * dir - 2, h * 0.55 + 1, 56 * dir, h * 0.55 + 3,
      56 * dir + 2, h * 0.55 + 3, 56 * dir + 3, h * 0.55]);
  }
  ctx.restore();
}

/** Torso stays behind the table. Both sleeves and hands are painted after
 * the linen, on the independently refreshed armsAndBread plane. */
export function renderKitchenResidentBody(
  ctx: CanvasRenderingContext2D,
  appearance: AppearanceRecipe,
  motionPose: MotionPose,
  lightKey: LightKey,
  loafMark?: LoafRecipe | null,
  wearableArt?: CanvasImageSource | null,
): SolvedSkeleton {
  const { skel, tx, ty, scale, footX, ground } = solveKitchenPose(appearance, motionPose);
  if (floorY - ground > 5) paintStep(ctx, footX, ground);
  ctx.save();
  ctx.translate(tx, ty);
  ctx.scale(scale, scale);
  const { contact, grain } = tools(ctx);
  contact(RIG_CENTER_X - 6, RIG_GROUND_Y + 2, 46, 9, -0.05, 0.66);
  for (const foot of [skel.footL, skel.footR]) contact(foot.x - 3, foot.y + 1, 21, 4, 0, 0.8);
  paintHairBack(ctx, skel, appearance.hair, kitchenFacing, lightKey);
  paintWardrobeBack(ctx, skel, appearance.wardrobe, kitchenFacing);
  paintWardrobeFront(ctx, skel, appearance.wardrobe, kitchenFacing, { loafMark, wearableArt });
  paintFace(ctx, skel, appearance.face, { facing: kitchenFacing, expression: 'warm_smile', lightKey, motionPose });
  paintCollar(ctx, skel, appearance.wardrobe, kitchenFacing, wearableArt);
  paintHairFrontAndDetails(ctx, skel, appearance.hair, kitchenFacing, lightKey, appearance.face);
  // Only this isolated plane has transparent surroundings. Bind the kitchen
  // paper to the silhouette without filling the clear space around it.
  ctx.globalCompositeOperation = 'source-atop';
  grain('M0 0H240V308H0Z', 0.085);
  ctx.restore();
  return skel;
}

export function renderKitchenResidentArms(
  ctx: CanvasRenderingContext2D,
  appearance: AppearanceRecipe,
  motionPose: MotionPose,
  lightKey: LightKey,
): void {
  const { skel, tx, ty, scale } = solveKitchenPose(appearance, motionPose);
  ctx.save();
  ctx.translate(tx, ty);
  ctx.scale(scale, scale);
  paintSleevesAndHands(ctx, skel, appearance, kitchenFacing, lightKey);
  ctx.restore();
}
