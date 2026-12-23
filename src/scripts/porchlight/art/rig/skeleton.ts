import type { BuildRecipe, MannerismRecipe, PostureKind, WardrobeRecipe } from '../../sim/appearance';
import { REST_POSE, type MotionPose } from '../../motion';

export const RIG_WIDTH = 240;
export const RIG_HEIGHT = 320;
export const RIG_CENTER_X = 120;
export const RIG_GROUND_Y = 304;

export type Facing = 'front' | 'three_quarter_right' | 'three_quarter_left' | 'back';
export type PoseKind = 'standing' | 'seated' | 'walking' | 'reaching' | 'greeting';

export interface Vec2 {
  x: number;
  y: number;
}

export interface ReachTarget {
  x: number;
  y: number;
  side?: 'left' | 'right' | 'both';
}

export interface IKResult {
  elbow: Vec2;
  hand: Vec2;
  reached: boolean;
  clampedDist: number;
}

export interface SideInfo {
  /** Screen horizontal direction (-1 left of midline, +1 right of midline). */
  dirX: -1 | 1;
  /** Depth order relative to the camera. */
  depth: 'near' | 'far' | 'side';
  /** Anatomical visibility factor (1 = fully visible, 0 = tucked far away). */
  scale: number;
  visible: boolean;
}

export interface PrintRect {
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
  /** Prints never mirror text horizontally across facing changes. */
  flipped: false;
}

export interface SolvedSkeleton {
  facing: Facing;
  pose: PoseKind;
  stepOffsetX: number;
  torsoLean: number; // radians
  // Core joints
  pelvis: Vec2;
  waist: Vec2;
  chest: Vec2;
  neckBase: Vec2;
  headCenter: Vec2;
  // Dimensions
  headRx: number;
  headRy: number;
  shoulderHalfW: number;
  chestEase: number;
  limbScale: number;
  handScale: number;
  footScale: number;
  waistHalfW: number;
  hipHalfW: number;
  bellyDepth: number;
  torsoH: number;
  upperArmLen: number;
  lowerArmLen: number;
  upperLegLen: number;
  lowerLegLen: number;
  // Limbs (anatomical left / right)
  shoulderL: Vec2;
  elbowL: Vec2;
  handL: Vec2;
  shoulderR: Vec2;
  elbowR: Vec2;
  handR: Vec2;
  hipL: Vec2;
  kneeL: Vec2;
  footL: Vec2;
  hipR: Vec2;
  kneeR: Vec2;
  footR: Vec2;
  // Garment-space print regions
  chestPrintRect: PrintRect;
  pocketPatchRect: PrintRect;
  // Reach diagnostics
  reachedLeft: boolean;
  reachedRight: boolean;
}

function clamp01(v: number, fallback = 0.5): number {
  if (!Number.isFinite(v)) return fallback;
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Exact two-bone analytical IK solver (law of cosines).
 * Guarantees finite coordinates and exact bone lengths (zero rubber-arm stretching).
 */
export function solveTwoBoneIK(
  shoulder: Vec2,
  target: Vec2,
  upperLen: number,
  lowerLen: number,
  bendDir: 1 | -1 = 1,
): IKResult {
  const sx = Number.isFinite(shoulder.x) ? shoulder.x : RIG_CENTER_X;
  const sy = Number.isFinite(shoulder.y) ? shoulder.y : RIG_GROUND_Y - 120;
  const tx = Number.isFinite(target.x) ? target.x : sx;
  const ty = Number.isFinite(target.y) ? target.y : sy + 40;
  const u = Math.max(1, Number.isFinite(upperLen) ? upperLen : 32);
  const l = Math.max(1, Number.isFinite(lowerLen) ? lowerLen : 30);

  const dx = tx - sx;
  const dy = ty - sy;
  const rawDist = Math.hypot(dx, dy);
  const maxReach = u + l;
  const minReach = Math.abs(u - l) + 0.01;
  const clampedDist = Math.max(minReach, Math.min(maxReach - 0.001, rawDist || minReach));
  const reached = rawDist <= maxReach && rawDist >= minReach;

  const baseAngle = rawDist > 1e-4 ? Math.atan2(dy, dx) : Math.PI / 2;
  const cosAngle = Math.max(
    -1,
    Math.min(1, (u * u + clampedDist * clampedDist - l * l) / (2 * u * clampedDist)),
  );
  const shoulderAngle = baseAngle + bendDir * Math.acos(cosAngle);

  const elbow: Vec2 = {
    x: sx + Math.cos(shoulderAngle) * u,
    y: sy + Math.sin(shoulderAngle) * u,
  };
  const hand: Vec2 = {
    x: sx + Math.cos(baseAngle) * clampedDist,
    y: sy + Math.sin(baseAngle) * clampedDist,
  };
  return { elbow, hand, reached, clampedDist };
}

/**
 * Resolves anatomical `'left'` / `'right'` to screen side & depth across all 4 facings.
 * Ensures side-specific details (e.g. left hearing aid, cheek mark) stay on the true side.
 */
export function resolveSideCoord(side: 'left' | 'right', facing: Facing): SideInfo {
  // Anatomical left is the character's own left side:
  // - facing 'front' (looking at viewer): viewer's RIGHT (+1)
  // - facing 'back' (away from viewer): viewer's LEFT (-1)
  // - facing 'three_quarter_right' (character faces viewer's right): left side is FAR (+0.55)
  // - facing 'three_quarter_left' (character faces viewer's left): left side is NEAR (+1), still on the viewer’s right
  if (facing === 'front') {
    return { dirX: side === 'left' ? 1 : -1, depth: 'side', scale: 1, visible: true };
  }
  if (facing === 'back') {
    return { dirX: side === 'left' ? -1 : 1, depth: 'side', scale: 1, visible: true };
  }
  if (facing === 'three_quarter_right') {
    return side === 'left'
      ? { dirX: 1, depth: 'far', scale: 0.62, visible: true }
      : { dirX: -1, depth: 'near', scale: 1.0, visible: true };
  }
  // three_quarter_left
  return side === 'left'
    ? { dirX: 1, depth: 'near', scale: 1.0, visible: true }
    : { dirX: -1, depth: 'far', scale: 0.62, visible: true };
}

export interface SolveSkeletonOptions {
  facing?: Facing;
  pose?: PoseKind;
  posture?: PostureKind;
  mannerism?: MannerismRecipe;
  reachTarget?: ReachTarget | null;
  walkPhase?: number;
  seatSocket?: Vec2;
  motionPose?: MotionPose;
  wardrobe?: Pick<WardrobeRecipe, 'outerwear' | 'outerwearOpen' | 'chestPrint' | 'pocketPatch'>;
}

export function solveSkeleton(
  rawBuild: BuildRecipe,
  options: SolveSkeletonOptions = {},
): SolvedSkeleton {
  const height = clamp01(rawBuild?.height, 0.5);
  const width = clamp01(rawBuild?.width, 0.5);
  const belly = clamp01(rawBuild?.belly, 0.25);
  const limbLength = clamp01(rawBuild?.limbLength, 0.5);
  const headScale = clamp01(rawBuild?.headScale, 0.5);
  const hipWidth = clamp01(rawBuild?.hipWidth, 0.5);

  const facing: Facing = options.facing ?? 'front';
  const pose: PoseKind = options.pose ?? 'standing';
  const posture: PostureKind = options.posture ?? 'relaxed';
  const motion = options.motionPose ?? REST_POSE;
  const cadence = options.mannerism?.cadence;
  const rate = cadence === 'stroll' ? 0.72 : cadence === 'brisk' ? 1.36 : 1;
  const walkPhase = Number.isFinite(options.walkPhase) ? (options.walkPhase as number) * rate : 0;
  const tuning = (value?: number) => clamp01(value ?? 0.5) - 0.5;
  const chestEase = 9 * tuning(rawBuild?.chest);
  const limbScale = 1 + 0.44 * tuning(rawBuild?.limbFullness);
  const handScale = 1 + 0.48 * tuning(rawBuild?.handSize);
  const footScale = 1 + 0.42 * tuning(rawBuild?.footSize);

  // Normalized proportions spanning short-round to tall-broad to slim-long-limbed.
  const totalHeight = lerp(178, 254, height);
  const headRy = lerp(28, 39, headScale) * lerp(0.92, 1.06, height * 0.4);
  const headRx = headRy * lerp(0.84, 0.98, width * 0.6);
  const legLen = lerp(60, 108, limbLength) * lerp(0.88, 1.06, height);
  const upperLegLen = legLen * 0.5;
  const lowerLegLen = legLen * 0.5;
  const torsoH = Math.max(54, totalHeight - headRy * 2.05 - legLen * 0.88) + 17 * tuning(rawBuild?.torsoLength);
  const upperArmLen = lerp(26, 46, limbLength) * lerp(0.92, 1.05, height);
  const lowerArmLen = lerp(24, 42, limbLength) * lerp(0.92, 1.05, height);

  const shoulderHalfW = lerp(22, 42, width);
  const waistHalfW = lerp(18, 36, width) + lerp(0, 14, belly) + 10 * tuning(rawBuild?.waist);
  const hipHalfW = lerp(20, 38, hipWidth) + lerp(0, 8, belly * 0.5);
  const bellyDepth = lerp(0, 22, belly);

  const postureLean = posture === 'leaning' ? 0.08 : posture === 'upright' ? -0.02 : 0.02;
  const facingSign = facing === 'three_quarter_right' ? 1 : facing === 'three_quarter_left' ? -1 : 0;
  let torsoLean = postureLean * (facingSign || 0.35);
  let stepOffsetX = 0;

  const isSeated = pose === 'seated';
  const baseSeat: Vec2 = options.seatSocket ?? {
    x: RIG_CENTER_X,
    y: RIG_GROUND_Y - lowerLegLen * 0.92,
  };

  // Initial anchor before checking unreachable reach targets.
  const basePelvisY = isSeated
    ? baseSeat.y
    : RIG_GROUND_Y - legLen + (pose === 'walking' ? Math.abs(Math.sin(walkPhase)) * 4 : 0);
  const settleY = motion.torsoSettle * 2.2;

  // Estimate shoulder height to check if a reach target needs a step or lean.
  const maxSingleArm = upperArmLen + lowerArmLen;
  const reachTarget = options.reachTarget ?? null;
  if (reachTarget && !isSeated) {
    const estShoulderY = basePelvisY - torsoH * 0.92;
    const dx = reachTarget.x - (RIG_CENTER_X + facingSign * 6);
    const dy = reachTarget.y - estShoulderY;
    const dist = Math.hypot(dx, dy);
    if (dist > maxSingleArm * 0.94) {
      const overshoot = dist - maxSingleArm * 0.9;
      const dir = dx >= 0 ? 1 : -1;
      stepOffsetX = dir * Math.min(34, overshoot * 0.55);
      torsoLean += dir * Math.min(0.24, overshoot * 0.008);
    }
  } else if (reachTarget && isSeated) {
    const estShoulderY = basePelvisY - torsoH * 0.92;
    const dx = reachTarget.x - baseSeat.x;
    const dy = reachTarget.y - estShoulderY;
    const dist = Math.hypot(dx, dy);
    if (dist > maxSingleArm * 0.94) {
      const overshoot = dist - maxSingleArm * 0.9;
      const dir = dx >= 0 ? 1 : -1;
      torsoLean += dir * Math.min(0.28, overshoot * 0.01);
    }
  }

  const pelvis: Vec2 = isSeated
    ? { x: baseSeat.x, y: baseSeat.y + settleY * 0.4 }
    : { x: RIG_CENTER_X + stepOffsetX, y: basePelvisY + settleY };

  const sinL = Math.sin(torsoLean);
  const cosL = Math.cos(torsoLean);

  const waist: Vec2 = {
    x: pelvis.x + sinL * torsoH * 0.36,
    y: pelvis.y - cosL * torsoH * 0.36,
  };
  const chest: Vec2 = {
    x: pelvis.x + sinL * torsoH * 0.78,
    y: pelvis.y - cosL * torsoH * 0.78,
  };
  const neckBase: Vec2 = {
    x: pelvis.x + sinL * torsoH,
    y: pelvis.y - cosL * torsoH,
  };
  const headCenter: Vec2 = {
    x: neckBase.x + sinL * (headRy * 0.92),
    y: neckBase.y - cosL * (headRy * 0.92) + motion.headShiftY * 1.1,
  };

  // Shoulders compress horizontally on 3/4 turns using resolveSideCoord.
  const turnShrink = facing === 'front' || facing === 'back' ? 1 : 0.78;
  const sideL = resolveSideCoord('left', facing);
  const sideR = resolveSideCoord('right', facing);

  const shoulderL: Vec2 = {
    x: chest.x + sideL.dirX * shoulderHalfW * (sideL.depth === 'far' ? 0.62 : turnShrink),
    y: chest.y - 3,
  };
  const shoulderR: Vec2 = {
    x: chest.x + sideR.dirX * shoulderHalfW * (sideR.depth === 'far' ? 0.62 : turnShrink),
    y: chest.y - 3,
  };

  // Legs & pinned feet
  const hipL: Vec2 = {
    x: pelvis.x + sideL.dirX * hipHalfW * 0.48 * turnShrink,
    y: pelvis.y + 2,
  };
  const hipR: Vec2 = {
    x: pelvis.x + sideR.dirX * hipHalfW * 0.48 * turnShrink,
    y: pelvis.y + 2,
  };

  let kneeL: Vec2;
  let footL: Vec2;
  let kneeR: Vec2;
  let footR: Vec2;

  if (isSeated) {
    const forwardDir = facing === 'three_quarter_left' ? -1 : 1;
    const kneeSpread = facing === 'front' || facing === 'back' ? 1 : 0.55;
    kneeL = {
      x: hipL.x + (facing === 'front' || facing === 'back' ? sideL.dirX * 4 : forwardDir * upperLegLen * 0.78),
      y: hipL.y + 8 * kneeSpread,
    };
    kneeR = {
      x: hipR.x + (facing === 'front' || facing === 'back' ? sideR.dirX * 4 : forwardDir * upperLegLen * 0.82),
      y: hipR.y + 10 * kneeSpread,
    };
    footL = { x: kneeL.x + (facing === 'front' || facing === 'back' ? 0 : forwardDir * 4), y: RIG_GROUND_Y };
    footR = { x: kneeR.x + (facing === 'front' || facing === 'back' ? 0 : forwardDir * 6), y: RIG_GROUND_Y };
  } else if (pose === 'walking') {
    const stride = Math.sin(walkPhase) * Math.min(22, legLen * 0.25);
    const liftL = Math.max(0, Math.sin(walkPhase)) * 10;
    const liftR = Math.max(0, -Math.sin(walkPhase)) * 10;
    footL = { x: hipL.x + stride, y: RIG_GROUND_Y - liftL };
    footR = { x: hipR.x - stride, y: RIG_GROUND_Y - liftR };
    const legBend: 1 | -1 = facing === 'three_quarter_left' ? 1 : -1;
    kneeL = solveTwoBoneIK(hipL, footL, upperLegLen, lowerLegLen, legBend).elbow;
    kneeR = solveTwoBoneIK(hipR, footR, upperLegLen, lowerLegLen, legBend).elbow;
  } else {
    // Feet strictly pinned to RIG_GROUND_Y on standing, reaching, and greeting.
    const stanceSpread = facing === 'front' || facing === 'back' ? 1 : 0.72;
    footL = {
      x: RIG_CENTER_X + stepOffsetX * 0.75 + sideL.dirX * hipHalfW * 0.48 * stanceSpread,
      y: RIG_GROUND_Y,
    };
    footR = {
      x: RIG_CENTER_X + stepOffsetX * 0.75 + sideR.dirX * hipHalfW * 0.48 * stanceSpread,
      y: RIG_GROUND_Y,
    };
    kneeL = { x: lerp(hipL.x, footL.x, 0.5), y: lerp(hipL.y, footL.y, 0.5) };
    kneeR = { x: lerp(hipR.x, footR.x, 0.5), y: lerp(hipR.y, footR.y, 0.5) };
  }

  // Arms solved via two-bone IK
  // Keep the resting hand on its own side of the shirt. A reach leads
  // with one arm while the other steadies the imaginary tray at waist level.
  function restingTarget(shoulder: Vec2, side: SideInfo, knee: Vec2, swing: number): Vec2 {
    const dir = side.dirX;
    if (pose === 'reaching' && dir === (facingSign || 1)) {
      return { x: shoulder.x + dir * maxSingleArm * 0.65, y: shoulder.y + maxSingleArm * 0.61 };
    }
    if (pose === 'seated' || pose === 'reaching') {
      const offset = pose === 'seated' ? Math.max(12, dir * (knee.x - chest.x)) : shoulderHalfW * 0.65;
      return {
        x: chest.x + dir * offset,
        y: Math.min(knee.y - 5, shoulder.y + maxSingleArm * 0.86),
      };
    }
    const sway = pose === 'walking' ? Math.sin(walkPhase) * swing : 0;
    return {
      x: shoulder.x + dir * 5 + sway * 12,
      y: shoulder.y + maxSingleArm * (0.97 - Math.abs(sway) * 0.08),
    };
  }
  function handTarget(shoulder: Vec2, side: SideInfo, knee: Vec2, hand: 'left' | 'right') {
    const greeting = options.mannerism?.greeting ?? 'wave';
    if (pose === 'greeting') {
      if (greeting === 'open_arms') return { x: shoulder.x + side.dirX * maxSingleArm * 0.68, y: shoulder.y + 12 };
      if (hand === (options.mannerism?.dominantHand ?? 'left')) {
        const salute = greeting === 'salute';
        return {
          x: salute ? headCenter.x + side.dirX * headRx : shoulder.x + side.dirX * 20,
          y: salute ? headCenter.y - headRy * 0.3 : shoulder.y - upperArmLen * 0.75,
        };
      }
    }
    return restingTarget(shoulder, side, knee, hand === 'left' ? -1 : 1);
  }
  const defaultTargetL = handTarget(shoulderL, sideL, kneeL, 'left');
  const defaultTargetR = handTarget(shoulderR, sideR, kneeR, 'right');

  const targetL: Vec2 =
    reachTarget && (reachTarget.side === 'left' || reachTarget.side === 'both' || !reachTarget.side)
      ? { x: reachTarget.x - (reachTarget.side === 'both' ? 12 : 0), y: reachTarget.y }
      : defaultTargetL;
  const targetR: Vec2 =
    reachTarget && (reachTarget.side === 'right' || reachTarget.side === 'both' || !reachTarget.side)
      ? { x: reachTarget.x + (reachTarget.side === 'both' ? 12 : 0), y: reachTarget.y }
      : defaultTargetR;

  const bend = (side: SideInfo) => pose === 'reaching' && side.dirX === (facingSign || 1)
    ? side.dirX : side.dirX === 1 ? -1 : 1;
  const bendL = targetL.y < shoulderL.y ? sideL.dirX : bend(sideL);
  const bendR = targetR.y < shoulderR.y ? sideR.dirX : bend(sideR);

  const ikL = solveTwoBoneIK(shoulderL, targetL, upperArmLen, lowerArmLen, bendL);
  const ikR = solveTwoBoneIK(shoulderR, targetR, upperArmLen, lowerArmLen, bendR);

  // Garment-space print boxes derived directly from solved torso seams.
  const closedCoat =
    (options.wardrobe?.outerwear === 'layered_coat' || options.wardrobe?.outerwear === 'raincoat') && !options.wardrobe.outerwearOpen;
  const chestVisible = facing !== 'back' && !closedCoat;
  const chestPrintW = Math.min(34, shoulderHalfW * 0.92 * turnShrink);
  const chestPrintH = chestPrintW * 0.85;
  const chestPrintRect: PrintRect = {
    x: chest.x + facingSign * 4 - chestPrintW / 2,
    y: chest.y + 6,
    width: chestPrintW,
    height: chestPrintH,
    visible: chestVisible,
    flipped: false,
  };

  const pocketW = Math.min(20, hipHalfW * 0.56);
  const pocketH = pocketW;
  const pocketPatchRect: PrintRect = {
    x: pelvis.x + facingSign * 6 + sideL.dirX * hipHalfW * 0.28 - pocketW / 2,
    y: pelvis.y - 2,
    width: pocketW,
    height: pocketH,
    visible: facing !== 'back',
    flipped: false,
  };

  return {
    facing,
    pose,
    stepOffsetX,
    torsoLean,
    pelvis,
    waist,
    chest,
    neckBase,
    headCenter,
    headRx,
    headRy,
    shoulderHalfW,
    chestEase, limbScale, handScale, footScale,
    waistHalfW,
    hipHalfW,
    bellyDepth,
    torsoH,
    upperArmLen,
    lowerArmLen,
    upperLegLen,
    lowerLegLen,
    shoulderL,
    elbowL: ikL.elbow,
    handL: ikL.hand,
    shoulderR,
    elbowR: ikR.elbow,
    handR: ikR.hand,
    hipL,
    kneeL,
    footL,
    hipR,
    kneeR,
    footR,
    chestPrintRect,
    pocketPatchRect,
    reachedLeft: ikL.reached,
    reachedRight: ikR.reached,
  };
}
