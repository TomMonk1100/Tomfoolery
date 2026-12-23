export const CYCLE_SECONDS = 45;

export interface MotionPose {
  eyeX: number;
  eyeY: number;
  blink: number;
  headTilt: number;
  headShiftY: number;
  ribbonLag: number;
  torsoSettle: number;
  towelRelease: number;
  catEarLeft: number;
  catEarRight: number;
  catBreath: number;
  curtainSway: number;
}

export const REST_POSE: MotionPose = {
  eyeX: 0,
  eyeY: 0,
  blink: 0,
  headTilt: 0,
  headShiftY: 0,
  ribbonLag: 0,
  torsoSettle: 0,
  towelRelease: 0,
  catEarLeft: 0,
  catEarRight: 0,
  catBreath: 0,
  curtainSway: 0,
};

export type StillPoseId = 'rest' | 'glance' | 'release' | 'breeze';

export const STILL_POSES: Record<StillPoseId, { label: string; time: number; pose: MotionPose }> = {
  rest: {
    label: 'Study',
    time: 0,
    pose: REST_POSE,
  },
  glance: {
    label: 'Glance',
    time: 11.5,
    pose: {
      ...REST_POSE,
      eyeX: 1,
      eyeY: 0.45,
      headTilt: 0.92,
      headShiftY: 0.7,
      ribbonLag: 0.35,
      catBreath: 0.25,
    },
  },
  release: {
    label: 'Settle',
    time: 24.0,
    pose: {
      ...REST_POSE,
      eyeX: 0.65,
      eyeY: 0.35,
      headTilt: 0.65,
      headShiftY: 0.85,
      ribbonLag: 0.12,
      torsoSettle: 1,
      towelRelease: 1,
      catBreath: 0.45,
    },
  },
  breeze: {
    label: 'Breeze',
    time: 31.2,
    pose: {
      ...REST_POSE,
      eyeX: 0.55,
      eyeY: 0.2,
      headTilt: 0.5,
      headShiftY: 0.7,
      torsoSettle: 0.85,
      towelRelease: 0.8,
      catBreath: 0.75,
      curtainSway: 1,
    },
  },
};

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function smooth(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

/** Smooth trapezoid envelope: 0 -> 1 (rise), hold at 1, 1 -> 0 (fall). */
function hold(t: number, start: number, riseEnd: number, fallStart: number, end: number): number {
  if (t <= start || t >= end) return 0;
  if (t < riseEnd) return smooth((t - start) / (riseEnd - start));
  if (t <= fallStart) return 1;
  return 1 - smooth((t - fallStart) / (end - fallStart));
}

function pulse(t: number, start: number, peak: number, end: number): number {
  if (t <= start || t >= end) return 0;
  if (t < peak) return smooth((t - start) / (peak - start));
  return 1 - smooth((t - peak) / (end - peak));
}

function doubleFlick(t: number, start: number): number {
  return Math.max(
    pulse(t, start, start + 0.09, start + 0.24),
    pulse(t, start + 0.28, start + 0.37, start + 0.54) * 0.7,
  );
}

/**
 * Samples the quiet 45-second kitchen loop with long still holds (>45% idle),
 * eyes leading head (~0.55s ahead), subtle sleeping cat breath, crisp ear flicks,
 * relaxed towel release, and a gentle inward evening curtain breeze.
 * Wraps seamlessly at t = 0 and t = 45.
 */
export function sampleMotion(seconds: number): MotionPose {
  const raw = Number.isFinite(seconds) ? seconds % CYCLE_SECONDS : 0;
  const t = raw < 0 ? raw + CYCLE_SECONDS : raw;

  // Exact rest pose during opening/closing holds for zero unnecessary work and seamless wrap.
  if (t <= 0.0001 || t >= 39.8) {
    return { ...REST_POSE };
  }

  // Eyes lead the head turn by ~0.55s at entry (8.5s -> 9.05s) and ~0.55s on return (34.4s -> 35.0s).
  const eyeX = hold(t, 8.5, 9.1, 34.4, 35.4) * 1.0 - hold(t, 20.5, 22.0, 29.0, 33.5) * 0.35;
  const eyeY = hold(t, 8.5, 9.1, 34.4, 35.4) * 0.45 - hold(t, 28.5, 30.2, 33.0, 34.4) * 0.15;

  // Soft natural blinks during gaze shift and before returning to rest.
  const blink = Math.max(
    pulse(t, 8.75, 8.88, 9.08),
    pulse(t, 34.15, 34.28, 34.48),
  );

  // Head follows eyes smoothly with gentle tilt and tiny downward settle.
  const headTilt = hold(t, 9.05, 10.35, 35.0, 37.0) * 0.92 - hold(t, 20.6, 22.4, 31.8, 34.8) * 0.25;
  const headShiftY = hold(t, 9.05, 10.35, 35.0, 37.0) * 0.7 + hold(t, 20.5, 22.4, 35.4, 37.8) * 0.25;

  // Damped secondary lag on the hair ribbon swallowtails during head movement.
  const ribbonLag =
    pulse(t, 9.25, 10.6, 12.6) * 0.45 -
    pulse(t, 35.2, 36.4, 38.6) * 0.38;

  // Weight settles slightly into Robin's hips/shoulders (boots remain 100% locked!).
  const torsoSettle = hold(t, 20.5, 22.4, 35.2, 38.2);

  // Hands ease back and striped linen relaxes subtly over the loaf.
  const towelRelease = hold(t, 21.2, 23.8, 34.6, 37.8);

  // Crisp isolated ear flicks on the sleeping tabby.
  const catEarRight = doubleFlick(t, 16.2);
  const catEarLeft = doubleFlick(t, 32.8);

  // Very gentle, slow sleeping breath (fades neatly to 0 at loop ends).
  const breathWindow = hold(t, 1.5, 5.0, 36.0, 39.6);
  const catBreath = breathWindow * (0.5 - 0.5 * Math.cos(((t - 1.5) / 7.6) * Math.PI * 2));

  // Curtain breathes slowly inward on an evening breeze, then settles completely still.
  const curtainSway =
    hold(t, 28.5, 30.8, 31.7, 34.6) * 0.85 +
    pulse(t, 30.2, 31.2, 32.6) * 0.15;

  return {
    eyeX,
    eyeY,
    blink,
    headTilt,
    headShiftY,
    ribbonLag,
    torsoSettle,
    towelRelease,
    catEarLeft,
    catEarRight,
    catBreath,
    curtainSway,
  };
}

export function poseChanged(a: MotionPose, b: MotionPose, eps = 0.002): boolean {
  return (
    Math.abs(a.eyeX - b.eyeX) > eps ||
    Math.abs(a.eyeY - b.eyeY) > eps ||
    Math.abs(a.blink - b.blink) > eps ||
    Math.abs(a.headTilt - b.headTilt) > eps ||
    Math.abs(a.headShiftY - b.headShiftY) > eps ||
    Math.abs(a.ribbonLag - b.ribbonLag) > eps ||
    Math.abs(a.torsoSettle - b.torsoSettle) > eps ||
    Math.abs(a.towelRelease - b.towelRelease) > eps ||
    Math.abs(a.catEarLeft - b.catEarLeft) > eps ||
    Math.abs(a.catEarRight - b.catEarRight) > eps ||
    Math.abs(a.catBreath - b.catBreath) > eps ||
    Math.abs(a.curtainSway - b.curtainSway) > eps
  );
}
