export type LandingReason = 'safe' | 'off-pad' | 'vertical-speed' | 'horizontal-speed' | 'combined-speed' | 'tilt' | 'hazard';

export interface LandingEvaluationInput {
  vx: number;
  vy: number;
  angle: number;
  onPad: boolean;
  speedTolerance: number;
  angleTolerance: number;
  padVelocity?: { vx: number; vy: number };
}

export interface LandingEvaluation {
  safe: boolean;
  reason: LandingReason;
  totalSpeed: number;
  verticalSpeed: number;
  horizontalSpeed: number;
  angle: number;
}

export function normalizedAngle(angle: number): number {
  let value = (angle + Math.PI) % (Math.PI * 2);
  if (value < 0) value += Math.PI * 2;
  return value - Math.PI;
}

/** Pure collision/HUD landing rule. Velocities are relative to a moving pad. */
export function evaluateLanding(input: LandingEvaluationInput): LandingEvaluation {
  const padVelocity = input.padVelocity ?? { vx: 0, vy: 0 };
  const vx = input.vx - padVelocity.vx;
  const vy = input.vy - padVelocity.vy;
  const horizontalSpeed = Math.abs(vx);
  const verticalSpeed = Math.abs(vy);
  const totalSpeed = Math.hypot(vx, vy);
  const angle = Math.abs(normalizedAngle(input.angle));
  if (!input.onPad) return { safe: false, reason: 'off-pad', totalSpeed, verticalSpeed, horizontalSpeed, angle };
  if (verticalSpeed >= input.speedTolerance) return { safe: false, reason: 'vertical-speed', totalSpeed, verticalSpeed, horizontalSpeed, angle };
  if (horizontalSpeed >= input.speedTolerance) return { safe: false, reason: 'horizontal-speed', totalSpeed, verticalSpeed, horizontalSpeed, angle };
  if (totalSpeed >= input.speedTolerance) return { safe: false, reason: 'combined-speed', totalSpeed, verticalSpeed, horizontalSpeed, angle };
  if (angle >= input.angleTolerance) return { safe: false, reason: 'tilt', totalSpeed, verticalSpeed, horizontalSpeed, angle };
  return { safe: true, reason: 'safe', totalSpeed, verticalSpeed, horizontalSpeed, angle };
}

type ApproachStats = Pick<import('./types').ShipStats,
  'padBonus' | 'landingSpeedTol' | 'landingAngleTol' | 'stickyPadStacks' | 'slideLanding' | 'slideLandingMult'>;
type ApproachTerrain = Pick<import('./types').Terrain, 'pad' | 'camps' | 'start'>;

/** The same pad bounds, upgrades and relative velocity drive the instruments and contact. */
export function assessApproach(
  ship: { x: number; vx: number; vy: number; angle: number },
  terrain: ApproachTerrain, stats: ApproachStats
) {
  const covers = (p: { xStart: number; xEnd: number }) => {
    if (stats.slideLanding > 0) {
      const mid = (p.xStart + p.xEnd) / 2;
      const half = ((p.xEnd - p.xStart + stats.padBonus) * 0.9) / 2;
      return ship.x > mid - half && ship.x < mid + half;
    }
    return ship.x > p.xStart - stats.padBonus / 2 && ship.x < p.xEnd + stats.padBonus / 2;
  };
  const onPad = covers(terrain.pad);
  const camp = terrain.camps.find(covers);
  const onStart = covers(terrain.start);
  const aligned = onPad || !!camp || onStart;
  // Nearest pad: what the ship would be aiming for from here.
  const away = (p: { xStart: number; xEnd: number }) => Math.abs((p.xStart + p.xEnd) / 2 - ship.x);
  const target = [terrain.pad, ...terrain.camps, terrain.start].reduce((a, b) => (away(b) < away(a) ? b : a));
  const relativeX = ship.vx - (onPad ? terrain.pad.vx : 0);
  let limit = stats.landingSpeedTol;
  if (aligned && stats.stickyPadStacks > 0) limit *= 1.2 ** stats.stickyPadStacks;
  const canSlide = aligned && stats.slideLanding > 0 &&
    Math.abs(normalizedAngle(ship.angle)) < stats.landingAngleTol / 2;
  if (canSlide) limit *= stats.slideLandingMult;
  const sliding = canSlide && Math.hypot(relativeX, ship.vy) < limit;
  const landing = evaluateLanding({
    vx: relativeX, vy: ship.vy, angle: ship.angle, onPad: aligned,
    speedTolerance: limit, angleTolerance: stats.landingAngleTol,
  });
  return { onPad, camp, onStart, target, sliding, limit, relativeX, landing };
}
