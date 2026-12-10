/**
 * Living World, Traffic, Wildlife, Weather, Foreground & Compass Renderers
 * for the Breckenridge 360° Sky Window.
 *
 * Uses isotropic `SkyCameraMetrics` (`pxPerDeg`, `stripTopY`, `stripDrawH`,
 * `panoScale`, `uiScale`) across every panorama-anchored and HUD layer.
 */

import { projectSkyPoint } from './camera';
import {
  DEFAULT_SKY_WEATHER,
  clamp,
  clamp01,
  compassFromAzimuth,
  hexToRgb,
  lerp,
  lerpRgb,
  rgbStr,
  seededRand,
  smoothstep,
  wrap180,
  wrap360,
  type BridgeVehicle,
  type FarmRoadVehicle,
  type LitWindow,
  type RGB,
  type ResolvedSkyWeather,
  type ScreenWildlife,
  type SkyCameraMetrics,
  type SkyLighting,
} from './types';

// ---------------------------------------------------------------------------
// Calibrated Panorama Landmark & Traffic Coordinates
// ---------------------------------------------------------------------------

export const QUIET_TOWN_WINDOWS: readonly LitWindow[] = [
  // Burch Hotel (5 tastefully sparse rooms across left & right facades — quiet Texas night)
  { az: 245.75, yFrac: 0.2707, wDeg: 0.48, hFrac: 0.0210, tint: '#f7c978', alpha: 0.88, phase: 0.4 },
  { az: 245.05, yFrac: 0.4144, wDeg: 0.48, hFrac: 0.0210, tint: '#f2ba68', alpha: 0.84, phase: 1.7 },
  { az: 248.30, yFrac: 0.2736, wDeg: 0.40, hFrac: 0.0195, tint: '#f9d48c', alpha: 0.86, phase: 2.9 },
  { az: 254.90, yFrac: 0.3337, wDeg: 0.40, hFrac: 0.0175, tint: '#efc070', alpha: 0.78, phase: 4.1 },
  { az: 249.50, yFrac: 0.4173, wDeg: 0.40, hFrac: 0.0195, tint: '#f5c474', alpha: 0.85, phase: 5.2 },
  // Stephens County Courthouse (2 tall recessed east-wing windows)
  { az: 280.00, yFrac: 0.4970, wDeg: 0.40, hFrac: 0.0290, tint: '#f6ca7c', alpha: 0.84, phase: 0.9 },
  { az: 280.90, yFrac: 0.5010, wDeg: 0.40, hFrac: 0.0290, tint: '#eec070', alpha: 0.76, phase: 3.3 },
  // Walker Street Brick Shop (1 cozy upstairs lamp)
  { az: 255.20, yFrac: 0.5581, wDeg: 0.55, hFrac: 0.0210, tint: '#f4be6a', alpha: 0.82, phase: 2.2 },
];

export const COURTHOUSE_STREETLAMP = {
  az: 265.70,
  yFrac: 0.6102,
} as const;

export const BARN_LANTERN = {
  az: 9.0,
  yFrac: 0.61,
} as const;

export const BRIDGE_VEHICLES: readonly BridgeVehicle[] = [
  { t0: 4, speedTPerSec: 1 / 30, laneOffsetFrac: 1, kind: 'pickup', bodyRgb: [96, 118, 138] },
  { t0: 12, speedTPerSec: -1 / 35, laneOffsetFrac: -1, kind: 'sedan', bodyRgb: [186, 174, 152] },
];

interface BridgeScheduleEntry {
  car: BridgeVehicle;
  cycleSec: number;
  startSec: number;
  durationSec: number;
}

const BRIDGE_SCHEDULE: readonly BridgeScheduleEntry[] = [
  { car: BRIDGE_VEHICLES[0], cycleSec: 52, startSec: 4, durationSec: 30 },
  { car: BRIDGE_VEHICLES[1], cycleSec: 67, startSec: 12, durationSec: 35 },
];

export const FARM_APPROACHING_LANE: ReadonlyArray<readonly [number, number, number]> = [
  [350.5, 0.669, 1.4],
  [343.7, 0.709, 2.4],
  [340.0, 0.748, 3.5],
  [336.6, 0.787, 4.6],
  [332.5, 0.827, 5.7],
  [327.5, 0.866, 6.8],
  [322.1, 0.906, 8.0],
  [317.1, 0.945, 9.0],
  [312.0, 0.984, 10.0],
];

export const FARM_RECEDING_LANE: ReadonlyArray<readonly [number, number, number]> = [
  [351.9, 0.669, 1.4],
  [346.1, 0.709, 2.4],
  [343.5, 0.748, 3.5],
  [341.2, 0.787, 4.6],
  [338.2, 0.827, 5.7],
  [334.5, 0.866, 6.8],
  [330.2, 0.906, 8.0],
  [325.8, 0.945, 9.0],
  [321.5, 0.984, 10.0],
];

export const FARM_ROAD_WAYPOINTS: ReadonlyArray<readonly [number, number]> =
  FARM_APPROACHING_LANE.map(([az, yFrac]) => [az, yFrac] as const);

export const FARM_ROAD_VEHICLES: readonly FarmRoadVehicle[] = [
  { t0: 6, speedTPerSec: -1 / 18, kind: 'pickup', bodyRgb: [152, 74, 62] },
  { t0: 38, speedTPerSec: 1 / 17, kind: 'sedan', bodyRgb: [196, 194, 184] },
];

export const EXACT_GREEN_B_BULBS: readonly { az: number; yFrac: number; phase: number }[] = [
  { az: 246.9, yFrac: 0.0602, phase: 0.0 },
  { az: 246.9, yFrac: 0.0698, phase: 0.4 },
  { az: 246.9, yFrac: 0.0794, phase: 0.8 },
  { az: 246.9, yFrac: 0.0893, phase: 1.2 },
  { az: 246.9, yFrac: 0.0992, phase: 1.6 },
  { az: 246.9, yFrac: 0.1089, phase: 2.0 },
  { az: 247.4, yFrac: 0.0598, phase: 2.4 },
  { az: 247.9, yFrac: 0.0602, phase: 2.8 },
  { az: 248.4, yFrac: 0.0648, phase: 3.2 },
  { az: 248.4, yFrac: 0.0736, phase: 3.6 },
  { az: 247.9, yFrac: 0.0813, phase: 4.0 },
  { az: 247.4, yFrac: 0.0823, phase: 4.4 },
  { az: 248.5, yFrac: 0.0900, phase: 4.8 },
  { az: 248.5, yFrac: 0.0996, phase: 5.2 },
  { az: 248.1, yFrac: 0.1085, phase: 5.6 },
  { az: 247.6, yFrac: 0.1092, phase: 6.0 },
];

export interface WaterGlintSeed {
  az: number;
  yFrac: number;
  baseW: number;
  phase: number;
  speed: number;
}

function buildWaterGlints(): WaterGlintSeed[] {
  const rand = seededRand(76424);
  const glints: WaterGlintSeed[] = [];
  // Hubbard Creek Reservoir (East): az 56..130, yFrac 0.715..0.895
  for (let i = 0; i < 24; i++) {
    glints.push({
      az: lerp(57, 129, (i + rand() * 0.75) / 24),
      yFrac: lerp(0.718, 0.890, rand()),
      baseW: 5 + rand() * 14,
      phase: rand() * Math.PI * 2,
      speed: 1.4 + rand() * 1.4,
    });
  }
  // Lake Daniel (South): az 135..172, yFrac 0.645..0.725
  for (let i = 0; i < 10; i++) {
    glints.push({
      az: lerp(137, 170, (i + rand() * 0.7) / 10),
      yFrac: lerp(0.648, 0.722, rand()),
      baseW: 4 + rand() * 10,
      phase: rand() * Math.PI * 2,
      speed: 1.3 + rand() * 1.3,
    });
  }
  return glints;
}

export const WATER_GLINT_SEEDS: readonly WaterGlintSeed[] = buildWaterGlints();

// ---------------------------------------------------------------------------
// Preallocated Traffic Draw Pools (zero per-frame heap churn)
// ---------------------------------------------------------------------------

interface BridgeDrawItem {
  vIdx: number;
  car: BridgeVehicle;
  t: number;
  carX: number;
  carY: number;
  wPx: number;
  dirX: number;
  edgeFade: number;
}

interface FarmDrawItem {
  car: FarmRoadVehicle;
  x: number;
  y: number;
  wPx: number;
  approaching: boolean;
  tiltRad: number;
  edgeFade: number;
}

const BRIDGE_ITEM_POOL: BridgeDrawItem[] = BRIDGE_VEHICLES.map((car, vIdx) => ({
  vIdx,
  car,
  t: 0,
  carX: 0,
  carY: 0,
  wPx: 0,
  dirX: 1,
  edgeFade: 0,
}));

const FARM_ITEM_POOL: FarmDrawItem[] = FARM_ROAD_VEHICLES.map((car) => ({
  car,
  x: 0,
  y: 0,
  wPx: 0,
  approaching: true,
  tiltRad: 0,
  edgeFade: 0,
}));

const bridgeDrawList: BridgeDrawItem[] = [];
const farmDrawList: FarmDrawItem[] = [];

// ---------------------------------------------------------------------------
// Shared Projection & Continuous Lighting Helpers
// ---------------------------------------------------------------------------

function panoScreenX(deltaAz: number, camera: SkyCameraMetrics): number {
  return camera.width * 0.5 + deltaAz * camera.pxPerDeg;
}

function panoScreenY(yFrac: number, camera: SkyCameraMetrics): number {
  return camera.stripTopY + yFrac * camera.stripDrawH;
}

function computeLanternOnFactor(sunAlt: number): number {
  return smoothstep(3.5, -4.5, sunAlt);
}

/**
 * Continuously interpolates a material/atmosphere RGB color across day,
 * golden-hour, night, and overcast sky regimes without discrete jumps.
 */
function blendContinuousRgb(
  dayRgb: RGB,
  goldenRgb: RGB,
  nightRgb: RGB,
  overcastDayRgb: RGB,
  overcastNightRgb: RGB,
  lighting: SkyLighting,
  overcastFactor: number
): RGB {
  const baseDayNight = lerpRgb(nightRgb, dayRgb, lighting.dayFactor);
  const goldenMix = clamp01(lighting.goldenFactor * (1 - overcastFactor * 0.65));
  const withGolden = lerpRgb(baseDayNight, goldenRgb, goldenMix);
  const overcastTarget = lerpRgb(overcastNightRgb, overcastDayRgb, lighting.dayFactor);
  return lerpRgb(withGolden, overcastTarget, clamp01(overcastFactor * 0.65));
}

/**
 * Asymmetric Texas firefly bioluminescent pulse: quick attack, softer fade,
 * followed by a natural dark rest interval.
 */
function fireflyPulse(animTime: number, rate: number, phase: number): number {
  const period = 4.6 / Math.max(0.4, rate);
  const raw = (animTime + phase * 1.7) % period;
  const u = (raw < 0 ? raw + period : raw) / period;
  if (u > 0.22) return 0;
  const rise = smoothstep(0, 0.045, u);
  const fall = 1 - smoothstep(0.045, 0.22, u);
  return rise * fall * fall;
}

// ---------------------------------------------------------------------------
// Horizon Haze Ribbon
// ---------------------------------------------------------------------------

/**
 * Renders the sun-directional horizon haze band seamlessly bridging sky dome
 * and panorama horizon line.
 */
export function drawHorizonHazeRibbon(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  viewAz: number,
  lighting: SkyLighting,
  weather: ResolvedSkyWeather = DEFAULT_SKY_WEATHER
): void {
  const { width, horizonY, panoScale } = camera;
  const sunDelta = Math.abs(wrap180(viewAz - lighting.sunAz));
  const sunward = smoothstep(-0.25, 1.0, Math.cos((sunDelta * Math.PI) / 180));

  const dayHor: RGB = [201, 223, 240];
  const goldHor: RGB = lerpRgb([54, 73, 121], [250, 174, 92], sunward);
  const nightHor: RGB = [20, 32, 56];

  const clearHaze = lerpRgb(
    lerpRgb(nightHor, goldHor, clamp01(lighting.goldenFactor + smoothstep(-10, 0, lighting.sunAlt) * 0.45)),
    dayHor,
    lighting.dayFactor
  );
  const overcastHaze = lerpRgb([24, 34, 52], [176, 188, 200], lighting.dayFactor);
  const baseHaze = lerpRgb(clearHaze, overcastHaze, clamp01(weather.overcastFactor * 0.7));
  const peakAlpha =
    lerp(0.18, 0.24, clamp01(lighting.goldenFactor + lighting.dayFactor * 0.4)) +
    weather.overcastFactor * 0.08;

  const topSpan = 14 * panoScale;
  const botSpan = 18 * panoScale;
  const grad = ctx.createLinearGradient(0, horizonY - topSpan, 0, horizonY + botSpan);
  grad.addColorStop(0, rgbStr(baseHaze, 0));
  grad.addColorStop(0.45, rgbStr(baseHaze, peakAlpha));
  grad.addColorStop(1, rgbStr(baseHaze, 0));

  ctx.save();
  ctx.fillStyle = grad;
  ctx.fillRect(0, horizonY - topSpan, width, topSpan + botSpan);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// West Texas Birds (Hawks, Lake Birds, Dusk Swifts)
// ---------------------------------------------------------------------------

/**
 * Renders soaring West Texas red-tailed hawks, distant reservoir birds, and
 * twilight swifts above the panorama horizon.
 */
export function drawWestTexasBirds(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  viewAz: number,
  lighting: SkyLighting,
  animTime: number,
  prefersReducedMotion: boolean,
  weather: ResolvedSkyWeather = DEFAULT_SKY_WEATHER
): void {
  const stormAtten = 1 - weather.stormFactor * 0.78;
  if (stormAtten <= 0.04) return;

  const t = prefersReducedMotion ? 0 : animTime;
  const scale = camera.uiScale;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, camera.width, camera.horizonY + 6 * camera.panoScale);
  ctx.clip();

  // 1. Daytime & Golden Hour: soaring West Texas red-tailed hawks + distant lake birds
  if (lighting.sunAlt > -0.5) {
    const dayBirdAlpha = smoothstep(-0.5, 3.0, lighting.sunAlt) * stormAtten;
    const birdCol = lerpRgb([46, 36, 32], [28, 30, 38], lighting.dayFactor);

    const hawks: ReadonlyArray<{
      centerAz: number;
      centerAlt: number;
      rxDeg: number;
      ryDeg: number;
      speed: number;
      phase: number;
      spanPx: number;
    }> = [
      { centerAz: 22, centerAlt: 25, rxDeg: 16, ryDeg: 5.0, speed: 0.14, phase: 0.4, spanPx: 14 },
      { centerAz: 180, centerAlt: 21, rxDeg: 14, ryDeg: 4.2, speed: 0.11, phase: 2.7, spanPx: 12 },
      { centerAz: 274, centerAlt: 27, rxDeg: 15, ryDeg: 4.5, speed: 0.12, phase: 1.5, spanPx: 13 },
    ];

    for (const h of hawks) {
      const ang = t * h.speed + h.phase;
      const az = wrap360(h.centerAz + Math.sin(ang) * h.rxDeg);
      const alt = h.centerAlt + Math.sin(ang * 2) * h.ryDeg;
      const proj = projectSkyPoint(az, alt, viewAz, camera);
      if (Math.abs(proj.deltaAz) > camera.fovDeg * 0.56) continue;

      const vx = Math.cos(ang);
      const bankTilt = clamp(vx * 0.28, -0.32, 0.32);
      const lazyFlap = Math.sin(t * 1.9 + h.phase) * 0.18 + 0.12;
      const w = h.spanPx * 0.56 * scale;
      const tipLift = -w * 0.24 * (1 + lazyFlap * 1.25);
      const wristLift = -w * 0.30 * (1 + lazyFlap * 0.6);
      const bodyLen = w * 0.38;
      const bodyW = Math.max(1.0 * scale, w * 0.095);
      const tailW = Math.max(1.4 * scale, w * 0.16);
      const dirSign = vx >= 0 ? 1 : -1;

      ctx.save();
      ctx.translate(proj.x, proj.y);
      ctx.rotate(bankTilt);
      ctx.scale(dirSign, 1);

      // Tapered gliding raptor silhouette (swept wings, primary-tip flex, fanned tail wedge)
      ctx.fillStyle = rgbStr(birdCol, 0.82 * dayBirdAlpha);
      ctx.strokeStyle = rgbStr(birdCol, 0.55 * dayBirdAlpha);
      ctx.lineWidth = 0.65 * scale;
      ctx.lineJoin = 'round';

      ctx.beginPath();
      // Head/beak leading tip
      ctx.moveTo(0, -bodyLen * 0.55);
      ctx.quadraticCurveTo(bodyW * 0.85, -bodyLen * 0.32, bodyW * 0.9, -bodyLen * 0.12);
      // Right swept wing leading edge -> primary tip
      ctx.quadraticCurveTo(w * 0.42, wristLift - bodyW * 0.65, w, tipLift);
      // Right outer primary feather curve -> scalloped trailing edge
      ctx.quadraticCurveTo(w * 0.72, tipLift + bodyW * 1.25, w * 0.44, wristLift + bodyW * 1.1);
      ctx.quadraticCurveTo(w * 0.18, bodyW * 0.55, bodyW * 0.7, bodyLen * 0.18);
      // Gently fanned tail wedge
      ctx.lineTo(tailW, bodyLen * 0.68);
      ctx.quadraticCurveTo(0, bodyLen * 0.78, -tailW, bodyLen * 0.68);
      ctx.lineTo(-bodyW * 0.7, bodyLen * 0.18);
      // Left trailing edge -> primary tip
      ctx.quadraticCurveTo(-w * 0.18, bodyW * 0.55, -w * 0.44, wristLift + bodyW * 1.1);
      ctx.quadraticCurveTo(-w * 0.72, tipLift + bodyW * 1.25, -w, tipLift);
      // Left swept leading edge -> head
      ctx.quadraticCurveTo(-w * 0.42, wristLift - bodyW * 0.65, -bodyW * 0.9, -bodyLen * 0.12);
      ctx.quadraticCurveTo(-bodyW * 0.85, -bodyLen * 0.32, 0, -bodyLen * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }

    // Loose flock of 6 distant lake birds drifting across Hubbard Creek Reservoir & Lake Daniel
    const LAKE_AZ_MIN = 52;
    const LAKE_AZ_MAX = 165;
    const LAKE_SPAN = LAKE_AZ_MAX - LAKE_AZ_MIN;
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.15 * scale;
    for (let i = 0; i < 6; i++) {
      const rawU = (0.12 + i * 0.145 + t * (0.011 + (i % 2) * 0.003)) % 1;
      const az = LAKE_AZ_MIN + rawU * LAKE_SPAN;
      const alt = 7.2 + (i % 3) * 2.5 + Math.sin(t * 0.7 + i * 1.3) * 1.1;
      const proj = projectSkyPoint(az, alt, viewAz, camera);
      if (Math.abs(proj.deltaAz) > camera.fovDeg * 0.56) continue;

      const edgeFade = smoothstep(0, 0.08, rawU) * smoothstep(1, 0.92, rawU);
      const flap = Math.sin(t * 4.4 + i * 1.45);
      const wingY = -2.2 * flap * scale;
      const halfSpan = (3.8 + (i % 2) * 1.1) * scale;

      ctx.strokeStyle = rgbStr(birdCol, 0.62 * dayBirdAlpha * edgeFade);
      ctx.beginPath();
      ctx.moveTo(proj.x - halfSpan, proj.y + wingY);
      ctx.quadraticCurveTo(
        proj.x - halfSpan * 0.45,
        proj.y - Math.abs(wingY) * 0.4 - 1.2 * scale,
        proj.x,
        proj.y
      );
      ctx.quadraticCurveTo(
        proj.x + halfSpan * 0.45,
        proj.y - Math.abs(wingY) * 0.4 - 1.2 * scale,
        proj.x + halfSpan,
        proj.y + wingY
      );
      ctx.stroke();
    }
  }

  // 2. Dusk Twilight: agile dusk swifts / bats above South oak meadow
  if (lighting.sunAlt > -5.2 && lighting.sunAlt < 2.8) {
    const swiftAlpha =
      smoothstep(-5.2, -2.5, lighting.sunAlt) * (1 - smoothstep(0.2, 2.8, lighting.sunAlt)) * stormAtten;
    if (swiftAlpha > 0.02) {
      for (let i = 0; i < 6; i++) {
        const phase = i * 1.25;
        const az = 178.0 + Math.sin(t * (0.42 + (i % 3) * 0.09) + phase) * 28;
        const alt = 8.8 + Math.sin(t * (0.95 + (i % 2) * 0.3) + phase * 1.7) * 4.2;
        const proj = projectSkyPoint(az, alt, viewAz, camera);
        if (Math.abs(proj.deltaAz) > camera.fovDeg * 0.56) continue;

        const flap = Math.sin(t * 11.5 + i * 2.1);
        const wingY = -2.4 * flap * scale;
        const halfSpan = (3.6 + (i % 2) * 0.8) * scale;
        const tilt = Math.cos(t * 0.45 + phase) * 0.25;

        ctx.save();
        ctx.translate(proj.x, proj.y);
        ctx.rotate(tilt);
        ctx.strokeStyle = `rgba(18, 22, 36, ${(0.76 * swiftAlpha).toFixed(3)})`;
        ctx.lineWidth = 1.2 * scale;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-halfSpan, wingY);
        ctx.quadraticCurveTo(-halfSpan * 0.45, -1.6 * scale, 0, 0);
        ctx.quadraticCurveTo(halfSpan * 0.45, -1.6 * scale, halfSpan, wingY);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Water Shimmer (Hubbard Creek Reservoir & Lake Daniel)
// ---------------------------------------------------------------------------

/**
 * Renders animated sun/moon specular glints across Hubbard Creek Reservoir
 * and Lake Daniel, scaled proportionally with `camera.panoScale`.
 */
export function drawWaterShimmer(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  viewAz: number,
  lighting: SkyLighting,
  animTime: number,
  prefersReducedMotion: boolean,
  weather: ResolvedSkyWeather = DEFAULT_SKY_WEATHER
): void {
  const sunMode = lighting.sunAlt > -4;
  const moonMode = !sunMode && lighting.moonAlt > 2 && lighting.moonFrac > 0.12;

  const reflectorAz = sunMode ? lighting.sunAz : lighting.moonAz;
  const clearAtten = 1 - weather.overcastFactor * 0.65;
  const modeStrength =
    (sunMode
      ? smoothstep(-4, 6, lighting.sunAlt)
      : moonMode
        ? smoothstep(-4, -9, lighting.sunAlt) *
          smoothstep(2, 10, lighting.moonAlt) *
          (0.28 + 0.72 * lighting.moonFrac) *
          0.72
        : 0.10) * clearAtten;

  if (modeStrength <= 0.02) return;

  const glintColor: RGB = sunMode
    ? lerpRgb([255, 198, 122], [255, 246, 214], lighting.dayFactor)
    : moonMode
      ? [218, 232, 255]
      : [148, 174, 218];

  const scale = camera.panoScale;
  const t = prefersReducedMotion ? 0 : animTime;

  ctx.save();
  for (const g of WATER_GLINT_SEEDS) {
    const delta = wrap180(g.az - viewAz);
    if (Math.abs(delta) > camera.fovDeg * 0.56) continue;

    const angDiff = Math.abs(wrap180(g.az - reflectorAz));
    const colBoost = Math.exp(-(angDiff * angDiff) / (2 * 24 * 24));
    const intensity = modeStrength * (0.18 + 0.82 * colBoost);

    const rippleX = prefersReducedMotion ? 0 : Math.sin(t * g.speed + g.phase) * 3.4 * scale;
    const twinkle = prefersReducedMotion
      ? 0.88
      : 0.58 + 0.42 * Math.sin(t * (g.speed * 1.45) + g.phase * 1.7);

    const x = panoScreenX(delta, camera) + rippleX;
    const y = panoScreenY(g.yFrac, camera);
    const w = Math.max(3.5 * scale, g.baseW * (0.65 + 0.55 * colBoost) * scale);
    const h = lerp(1.0, 1.75, colBoost) * scale;
    const a = clamp01(intensity * twinkle * 0.54);
    if (a <= 0.015) continue;

    ctx.fillStyle = rgbStr(glintColor, a);
    ctx.beginPath();
    ctx.roundRect(x - w * 0.5, y - h * 0.5, w, h, h * 0.5);
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Breckenridge Night Lights (Windows, Burch "B", Streetlamp, Beacon, Lantern, Fireflies)
// ---------------------------------------------------------------------------

function drawRecessedTownWindows(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  viewAz: number,
  lightsAlpha: number,
  animTime: number,
  prefersReducedMotion: boolean,
  windows: readonly LitWindow[]
): void {
  const scale = camera.panoScale;
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';

  for (const w of windows) {
    const deltaAz = wrap180(w.az - viewAz);
    if (Math.abs(deltaAz) > camera.fovDeg * 0.58) continue;

    const cx = panoScreenX(deltaAz, camera);
    const cy = panoScreenY(w.yFrac, camera);
    const rw = Math.max(2.2 * scale, w.wDeg * camera.pxPerDeg);
    const rh = Math.max(2.8 * scale, w.hFrac * camera.stripDrawH);
    const x0 = cx - rw * 0.5;
    const y0 = cy - rh * 0.5;

    const shimmer = prefersReducedMotion
      ? 1
      : 0.95 + 0.05 * Math.sin(animTime * 1.1 + w.phase);
    const strength = clamp01(lightsAlpha * w.alpha * shimmer);

    const [tr, tg, tb] = hexToRgb(w.tint);

    // 1. Vertical interior gradient: deeper warm amber top -> cozy incandescent lower 60%
    const intGrad = ctx.createLinearGradient(0, y0, 0, y0 + rh);
    intGrad.addColorStop(0, `rgba(190, 128, 56, ${(0.72 * strength).toFixed(3)})`);
    intGrad.addColorStop(0.4, `rgba(${tr}, ${tg}, ${tb}, ${(0.84 * strength).toFixed(3)})`);
    intGrad.addColorStop(1, `rgba(255, 214, 132, ${(0.92 * strength).toFixed(3)})`);
    ctx.fillStyle = intGrad;
    ctx.fillRect(x0, y0, rw, rh);

    // 2. Crisp dark recessed frame inset (top, left, right inner edges) + hairline crossbar
    const strokeW = Math.max(0.8, 0.95 * scale);
    const inset = strokeW * 0.5;
    ctx.strokeStyle = `rgba(18, 16, 22, ${(0.62 * strength).toFixed(3)})`;
    ctx.lineWidth = strokeW;
    ctx.beginPath();
    ctx.moveTo(x0 + inset, y0 + rh);
    ctx.lineTo(x0 + inset, y0 + inset);
    ctx.lineTo(x0 + rw - inset, y0 + inset);
    ctx.lineTo(x0 + rw - inset, y0 + rh);
    ctx.stroke();

    ctx.strokeStyle = `rgba(36, 28, 22, ${(0.35 * strength).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(x0 + inset, cy);
    ctx.lineTo(x0 + rw - inset, cy);
    ctx.stroke();

    // 3. Whisper-thin warm bottom sill reflection
    ctx.strokeStyle = `rgba(255, 206, 120, ${(0.24 * strength).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(x0 - inset, y0 + rh + 0.8 * scale);
    ctx.lineTo(x0 + rw + inset, y0 + rh + 0.8 * scale);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Renders Breckenridge's dusk and night illumination: recessed town windows,
 * Burch Hotel green marquee bulbs, courthouse streetlamp, oil derrick red
 * aviation beacon, barn doorway lantern, South Meadow fencepost oil lantern
 * glow, and natural pulsing meadow fireflies.
 */
export function drawBreckenridgeNightLights(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  viewAz: number,
  lighting: SkyLighting,
  animTime: number,
  prefersReducedMotion: boolean
): void {
  const lightsAlpha = computeLanternOnFactor(lighting.sunAlt);
  if (lightsAlpha <= 0.01) return;

  const scale = camera.panoScale;
  ctx.save();

  // 1. Quiet-Town Sunk-In Architectural Windows
  drawRecessedTownWindows(
    ctx,
    camera,
    viewAz,
    lightsAlpha,
    animTime,
    prefersReducedMotion,
    QUIET_TOWN_WINDOWS
  );

  // 1B. 16 Individual Vintage Green Marquee Bulbs inside Burch Hotel "B" (az 246.9..248.5)
  if (lighting.nightFactor > 0.05) {
    const centerDelta = wrap180(247.7 - viewAz);
    if (Math.abs(centerDelta) <= camera.fovDeg * 0.58) {
      const bStrength = smoothstep(0.05, 0.55, lighting.nightFactor);

      // Subtle warm-emerald ambient rooftop spill behind the sign
      const spillX = panoScreenX(centerDelta, camera);
      const spillY = panoScreenY(0.084, camera);
      const spillR = Math.max(16 * scale, 0.085 * camera.stripDrawH);
      const roofSpill = ctx.createRadialGradient(spillX, spillY, scale, spillX, spillY, spillR);
      roofSpill.addColorStop(0, `rgba(34, 224, 112, ${(0.14 * bStrength).toFixed(3)})`);
      roofSpill.addColorStop(1, 'rgba(34, 224, 112, 0)');
      ctx.fillStyle = roofSpill;
      ctx.beginPath();
      ctx.arc(spillX, spillY, spillR, 0, Math.PI * 2);
      ctx.fill();

      // 16 individual bulbs traced cleanly with 'lighter' blend mode
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const bulb of EXACT_GREEN_B_BULBS) {
        const delta = wrap180(bulb.az - viewAz);
        if (Math.abs(delta) > camera.fovDeg * 0.56) continue;
        const bx = panoScreenX(delta, camera);
        const by = panoScreenY(bulb.yFrac, camera);
        const twinkle = prefersReducedMotion
          ? 1
          : 0.90 + 0.10 * Math.sin(animTime * 2.1 + bulb.phase);
        const a = clamp01(bStrength * twinkle);

        const haloR = 6.5 * scale;
        const halo = ctx.createRadialGradient(bx, by, 0, bx, by, haloR);
        halo.addColorStop(0, `rgba(34, 212, 108, ${(0.38 * a).toFixed(3)})`);
        halo.addColorStop(0.55, `rgba(34, 197, 94, ${(0.15 * a).toFixed(3)})`);
        halo.addColorStop(1, 'rgba(34, 197, 94, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(bx, by, haloR, 0, Math.PI * 2);
        ctx.fill();

        // Crisp green glass bulb core
        ctx.fillStyle = `rgba(74, 222, 128, ${(0.92 * a).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(bx, by, 1.8 * scale, 0, Math.PI * 2);
        ctx.fill();

        // Incandescent mint-white filament pinpoint
        ctx.fillStyle = `rgba(236, 253, 245, ${(0.96 * a).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(bx, by, 0.75 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 2. Antique Courthouse Streetlamp Globe (az 265.70, yFrac 0.6102)
  {
    const lampDelta = wrap180(COURTHOUSE_STREETLAMP.az - viewAz);
    if (Math.abs(lampDelta) <= camera.fovDeg * 0.56) {
      const lx = panoScreenX(lampDelta, camera);
      const ly = panoScreenY(COURTHOUSE_STREETLAMP.yFrac, camera);
      const haloR = 9 * scale;
      const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, haloR);
      glow.addColorStop(0, `rgba(255, 226, 156, ${(0.22 * lightsAlpha).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(255, 204, 118, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, haloR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 242, 207, ${(0.94 * lightsAlpha).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(lx, ly, 2.2 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. 1920s Steel Oil Derrick (az 296.40, yFrac 0.1693) — pulsing red aviation beacon
  {
    const delta = wrap180(296.40 - viewAz);
    if (Math.abs(delta) <= camera.fovDeg * 0.56) {
      const bx = panoScreenX(delta, camera);
      const by = panoScreenY(0.1693, camera);
      const pulse = prefersReducedMotion
        ? 0.85
        : 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(animTime * 2.2), 1.4);

      const outerR = 14 * scale * (0.75 + 0.45 * pulse);
      const redGlow = ctx.createRadialGradient(bx, by, 0, bx, by, outerR);
      redGlow.addColorStop(0, `rgba(255, 76, 56, ${(0.88 * lightsAlpha * pulse).toFixed(3)})`);
      redGlow.addColorStop(0.38, `rgba(255, 48, 36, ${(0.36 * lightsAlpha * pulse).toFixed(3)})`);
      redGlow.addColorStop(1, 'rgba(255, 48, 36, 0)');
      ctx.fillStyle = redGlow;
      ctx.beginPath();
      ctx.arc(bx, by, outerR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 212, 200, ${(0.95 * lightsAlpha * pulse).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(bx, by, 1.8 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 4. Red Ranch Barn (az 9.0, yFrac 0.61) — warm doorway lantern spill
  {
    const delta = wrap180(BARN_LANTERN.az - viewAz);
    if (Math.abs(delta) <= camera.fovDeg * 0.58) {
      const lx = panoScreenX(delta, camera);
      const ly = panoScreenY(BARN_LANTERN.yFrac, camera);
      const spillH = Math.max(9 * scale, 0.065 * camera.stripDrawH);
      const spillW = Math.max(7 * scale, 2.4 * camera.pxPerDeg);

      const spill = ctx.createLinearGradient(lx, ly, lx, ly + spillH);
      spill.addColorStop(0, `rgba(255, 206, 118, ${(0.52 * lightsAlpha).toFixed(3)})`);
      spill.addColorStop(1, 'rgba(255, 174, 72, 0)');
      ctx.fillStyle = spill;
      ctx.beginPath();
      ctx.moveTo(lx - spillW * 0.35, ly);
      ctx.lineTo(lx + spillW * 0.35, ly);
      ctx.lineTo(lx + spillW * 0.85, ly + spillH);
      ctx.lineTo(lx - spillW * 0.85, ly + spillH);
      ctx.closePath();
      ctx.fill();

      const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, spillW * 0.9);
      glow.addColorStop(0, `rgba(255, 224, 148, ${(0.88 * lightsAlpha).toFixed(3)})`);
      glow.addColorStop(0.45, `rgba(255, 174, 76, ${(0.35 * lightsAlpha).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(255, 174, 76, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, spillW * 0.9, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 242, 204, ${(0.95 * lightsAlpha).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(lx, ly, 1.7 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 5. South Meadow Oil Lantern on the fencepost (az 166.9°) lighting Theo & Scout + 4 meadow fireflies
  {
    const lanternAz = 166.9;
    const meadowCenterAz = 174.2;
    const meadowDelta = wrap180(meadowCenterAz - viewAz);
    if (Math.abs(meadowDelta) <= camera.fovDeg * 0.64) {
      const lDelta = wrap180(lanternAz - viewAz);
      const lx = panoScreenX(lDelta, camera);
      const ly = panoScreenY(0.772, camera);
      const centerX = panoScreenX(meadowDelta, camera);
      const centerY = panoScreenY(0.835, camera);

      const flicker = prefersReducedMotion
        ? 0.94
        : 0.90 + 0.06 * Math.sin(animTime * 5.7) + 0.04 * Math.sin(animTime * 11.3 + 1.2);

      // Warm directional oil-lantern light pool spilling across Theo's limestone rock & Scout
      const poolRx = Math.max(48 * scale, 13.5 * camera.pxPerDeg);
      const poolRy = Math.max(25 * scale, 0.155 * camera.stripDrawH);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(centerX, centerY);
      ctx.scale(1, poolRy / poolRx);
      const poolGrad = ctx.createRadialGradient(-poolRx * 0.25, -poolRx * 0.15, 2 * scale, 0, 0, poolRx);
      poolGrad.addColorStop(0, `rgba(255, 198, 108, ${(0.24 * lightsAlpha * flicker).toFixed(3)})`);
      poolGrad.addColorStop(0.45, `rgba(246, 166, 78, ${(0.12 * lightsAlpha * flicker).toFixed(3)})`);
      poolGrad.addColorStop(1, 'rgba(232, 140, 56, 0)');
      ctx.fillStyle = poolGrad;
      ctx.beginPath();
      ctx.arc(0, 0, poolRx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Warm glass globe bloom & flickering flame halo anchored at exact lantern scale
      if (Math.abs(lDelta) <= camera.fovDeg * 0.56) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const glowR = 26 * scale * (0.94 + 0.08 * flicker);
        const lg = ctx.createRadialGradient(lx, ly, 0.5 * scale, lx, ly, glowR);
        lg.addColorStop(0, `rgba(255, 248, 210, ${(0.88 * lightsAlpha * flicker).toFixed(3)})`);
        lg.addColorStop(0.22, `rgba(255, 196, 92, ${(0.56 * lightsAlpha * flicker).toFixed(3)})`);
        lg.addColorStop(0.55, `rgba(238, 134, 48, ${(0.20 * lightsAlpha * flicker).toFixed(3)})`);
        lg.addColorStop(1, 'rgba(220, 110, 32, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lx, ly, glowR, 0, Math.PI * 2);
        ctx.fill();

        // Crisp inner flame teardrop
        ctx.fillStyle = `rgba(255, 252, 228, ${(0.96 * lightsAlpha).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(lx, ly, 1.5 * scale, 2.3 * scale * flicker, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 4 sparse meadow fireflies with asymmetric quick bioluminescent flash + dark rest interval
      const fireflies: ReadonlyArray<{
        az: number;
        yFrac: number;
        driftAz: number;
        driftY: number;
        speed: number;
        flashRate: number;
        phase: number;
        size: number;
      }> = [
        { az: 160.8, yFrac: 0.812, driftAz: 1.3, driftY: 0.018, speed: 0.36, flashRate: 0.85, phase: 0.5, size: 0.78 },
        { az: 164.2, yFrac: 0.758, driftAz: 1.1, driftY: 0.020, speed: 0.32, flashRate: 0.72, phase: 2.6, size: 0.72 },
        { az: 185.8, yFrac: 0.785, driftAz: 1.4, driftY: 0.020, speed: 0.38, flashRate: 0.92, phase: 4.1, size: 0.80 },
        { az: 191.4, yFrac: 0.828, driftAz: 1.2, driftY: 0.016, speed: 0.34, flashRate: 0.78, phase: 1.7, size: 0.74 },
      ];

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const ff of fireflies) {
        const azNow = prefersReducedMotion
          ? ff.az
          : ff.az + Math.sin(animTime * ff.speed + ff.phase) * ff.driftAz;
        const yNowFrac = prefersReducedMotion
          ? ff.yFrac
          : ff.yFrac + Math.cos(animTime * ff.speed * 0.8 + ff.phase * 1.3) * ff.driftY;

        const dAz = wrap180(azNow - viewAz);
        if (Math.abs(dAz) > camera.fovDeg * 0.56) continue;

        const fx = panoScreenX(dAz, camera);
        const fy = panoScreenY(yNowFrac, camera);

        const blink = prefersReducedMotion ? 0.55 : fireflyPulse(animTime, ff.flashRate, ff.phase);
        const a = clamp01(lightsAlpha * blink * 0.82);
        if (a <= 0.025) continue;

        const haloR = 5.5 * ff.size * scale * (0.85 + 0.25 * blink);
        const halo = ctx.createRadialGradient(fx, fy, 0, fx, fy, haloR);
        halo.addColorStop(0, `rgba(255, 246, 176, ${(0.54 * a).toFixed(3)})`);
        halo.addColorStop(0.45, `rgba(220, 238, 118, ${(0.18 * a).toFixed(3)})`);
        halo.addColorStop(1, 'rgba(210, 232, 96, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(fx, fy, haloR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(255, 252, 224, ${(0.92 * a).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(fx, fy, 0.95 * ff.size * scale, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Breckenridge Traffic (Mile-Long US-180 Bridge & North FM Country Road)
// ---------------------------------------------------------------------------

function drawVehicleOnRoad(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  widthPx: number,
  dirX: number,
  tiltRad: number,
  kind: 'pickup' | 'sedan',
  bodyRgb: RGB,
  lighting: SkyLighting,
  lightsStrength: number,
  alpha: number,
  scale: number
): void {
  const w = Math.max(2.6, widthPx);
  const h = w * (kind === 'pickup' ? 0.44 : 0.40);

  const sunlit = lerpRgb(bodyRgb, [214, 152, 98], lighting.goldenFactor * 0.40);
  const bodyCol = lerpRgb(sunlit, [16, 22, 36], lighting.nightFactor * 0.84);
  const roofHighlight = lerpRgb(bodyCol, [242, 234, 218], 0.16 * (1 - lighting.nightFactor * 0.75));
  const inkStroke = `rgba(28, 22, 18, ${(0.82 * alpha).toFixed(3)})`;
  const inkW = clamp(w * 0.07, 0.5, 1.2);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tiltRad);
  ctx.scale(dirX, 1);

  // Feathered road contact shadow
  ctx.fillStyle = `rgba(10, 12, 18, ${(0.36 * alpha).toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(0, h * 0.34, w * 0.54, Math.max(0.65, h * 0.13), 0, 0, Math.PI * 2);
  ctx.fill();

  // Painterly truck / sedan body silhouette with hand-inked outline
  ctx.fillStyle = rgbStr(bodyCol, alpha);
  ctx.strokeStyle = inkStroke;
  ctx.lineWidth = inkW;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (kind === 'pickup') {
    ctx.moveTo(-w * 0.5, h * 0.25);
    ctx.lineTo(-w * 0.5, -h * 0.14);
    ctx.lineTo(-w * 0.04, -h * 0.14);
    ctx.lineTo(0, -h * 0.52);
    ctx.lineTo(w * 0.28, -h * 0.52);
    ctx.lineTo(w * 0.36, -h * 0.18);
    ctx.lineTo(w * 0.5, -h * 0.12);
    ctx.lineTo(w * 0.5, h * 0.25);
  } else {
    ctx.moveTo(-w * 0.5, h * 0.25);
    ctx.lineTo(-w * 0.48, -h * 0.12);
    ctx.lineTo(-w * 0.28, -h * 0.16);
    ctx.lineTo(-w * 0.14, -h * 0.48);
    ctx.lineTo(w * 0.16, -h * 0.48);
    ctx.lineTo(w * 0.32, -h * 0.16);
    ctx.lineTo(w * 0.5, -h * 0.10);
    ctx.lineTo(w * 0.5, h * 0.25);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle sunlit roof & cab window glint
  if (lighting.nightFactor < 0.85) {
    ctx.strokeStyle = rgbStr(roofHighlight, 0.55 * alpha);
    ctx.lineWidth = Math.max(0.45, inkW * 0.7);
    ctx.beginPath();
    if (kind === 'pickup') {
      ctx.moveTo(w * 0.01, -h * 0.50);
      ctx.lineTo(w * 0.27, -h * 0.50);
    } else {
      ctx.moveTo(-w * 0.13, -h * 0.46);
      ctx.lineTo(w * 0.15, -h * 0.46);
    }
    ctx.stroke();

    if (w >= 4.8 && lightsStrength < 0.75) {
      ctx.fillStyle = `rgba(176, 206, 232, ${(0.48 * alpha * (1 - lightsStrength)).toFixed(3)})`;
      if (kind === 'pickup') {
        ctx.fillRect(w * 0.04, -h * 0.42, w * 0.20, h * 0.22);
      } else {
        ctx.fillRect(-w * 0.12, -h * 0.38, w * 0.28, h * 0.20);
      }
    }
  }

  // Dark rubber wheels
  if (w >= 4.0) {
    const wheelR = Math.max(0.7, w * 0.11);
    ctx.fillStyle = rgbStr([20, 18, 18], alpha);
    ctx.beginPath();
    ctx.arc(-w * 0.29, h * 0.24, wheelR, 0, Math.PI * 2);
    ctx.arc(w * 0.29, h * 0.24, wheelR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Restrained headlight halo + forward asphalt streak & crisp pinpoint ruby taillight
  if (lightsStrength > 0.02) {
    const la = lightsStrength * alpha;
    const headX = w * 0.49;
    const headY = h * 0.06;
    const streakLen = w * 1.45;

    const streak = ctx.createLinearGradient(headX, headY + h * 0.10, headX + streakLen, headY + h * 0.18);
    streak.addColorStop(0, `rgba(255, 240, 198, ${(0.24 * la).toFixed(3)})`);
    streak.addColorStop(0.65, `rgba(255, 224, 158, ${(0.07 * la).toFixed(3)})`);
    streak.addColorStop(1, 'rgba(255, 224, 158, 0)');
    ctx.fillStyle = streak;
    ctx.beginPath();
    ctx.moveTo(headX, headY);
    ctx.lineTo(headX + streakLen, headY - h * 0.12);
    ctx.lineTo(headX + streakLen, headY + h * 0.36);
    ctx.lineTo(headX, headY + h * 0.22);
    ctx.closePath();
    ctx.fill();

    const headR = Math.min(2.6 * scale, Math.max(1.2 * scale, w * 0.28));
    const headGlow = ctx.createRadialGradient(headX, headY, 0, headX, headY, headR);
    headGlow.addColorStop(0, `rgba(255, 250, 224, ${(0.78 * la).toFixed(3)})`);
    headGlow.addColorStop(0.5, `rgba(255, 224, 160, ${(0.22 * la).toFixed(3)})`);
    headGlow.addColorStop(1, 'rgba(255, 224, 160, 0)');
    ctx.fillStyle = headGlow;
    ctx.beginPath();
    ctx.arc(headX, headY, headR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(255, 252, 234, ${(0.95 * la).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(headX, headY, Math.max(0.65, w * 0.085), 0, Math.PI * 2);
    ctx.fill();

    const tailX = -w * 0.49;
    const tailY = h * 0.03;
    const tailR = Math.min(2.0 * scale, Math.max(1.0 * scale, w * 0.22));
    const tailGlow = ctx.createRadialGradient(tailX, tailY, 0, tailX, tailY, tailR);
    tailGlow.addColorStop(0, `rgba(248, 60, 48, ${(0.64 * la).toFixed(3)})`);
    tailGlow.addColorStop(1, 'rgba(248, 60, 48, 0)');
    ctx.fillStyle = tailGlow;
    ctx.beginPath();
    ctx.arc(tailX, tailY, tailR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(255, 76, 62, ${(0.95 * la).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(tailX, tailY, Math.max(0.6, w * 0.075), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function sampleLaneSplinePoint(
  pts: ReadonlyArray<readonly [number, number, number]>,
  u: number
): { az: number; yFrac: number; laneWidthDeg: number; dAz: number; dY: number } {
  const n = pts.length - 1;
  const scaled = clamp(u, 0, 1) * n;
  const seg = Math.min(n - 1, Math.floor(scaled));
  const t = scaled - seg;
  const t2 = t * t;
  const t3 = t2 * t;

  const p0 = pts[Math.max(0, seg - 1)];
  const p1 = pts[seg];
  const p2 = pts[seg + 1];
  const p3 = pts[Math.min(n, seg + 2)];

  const interp = (v0: number, v1: number, v2: number, v3: number) =>
    0.5 *
    (2 * v1 +
      (-v0 + v2) * t +
      (2 * v0 - 5 * v1 + 4 * v2 - v3) * t2 +
      (-v0 + 3 * v1 - 3 * v2 + v3) * t3);

  const deriv = (v0: number, v1: number, v2: number, v3: number) =>
    0.5 *
    (-v0 +
      v2 +
      2 * (2 * v0 - 5 * v1 + 4 * v2 - v3) * t +
      3 * (-v0 + 3 * v1 - 3 * v2 + v3) * t2);

  return {
    az: interp(p0[0], p1[0], p2[0], p3[0]),
    yFrac: interp(p0[1], p1[1], p2[1], p3[1]),
    laneWidthDeg: interp(p0[2], p1[2], p2[2], p3[2]),
    dAz: deriv(p0[0], p1[0], p2[0], p3[0]),
    dY: deriv(p0[1], p1[1], p2[1], p3[1]),
  };
}

function drawPerspectiveVehicle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  widthPx: number,
  approaching: boolean,
  tiltRad: number,
  kind: 'pickup' | 'sedan',
  bodyRgb: RGB,
  lighting: SkyLighting,
  lightsStrength: number,
  alpha: number
): void {
  const w = Math.max(3.6, widthPx);
  const h = w * (kind === 'pickup' ? 0.78 : 0.66);
  const sunlit = lerpRgb(bodyRgb, [212, 154, 102], lighting.goldenFactor * 0.40);
  const bodyCol = lerpRgb(sunlit, [20, 26, 40], lighting.nightFactor * 0.78);
  const roofCol = lerpRgb(bodyCol, [244, 236, 218], 0.18 * (1 - lighting.nightFactor * 0.7));
  const shadeCol = lerpRgb(bodyCol, [24, 20, 18], 0.36);
  const darkCol = lerpRgb(bodyCol, [14, 14, 18], 0.58);
  const inkStroke = `rgba(28, 22, 18, ${(0.82 * alpha).toFixed(3)})`;
  const inkW = clamp(w * 0.032, 0.7, 1.6);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tiltRad);

  // Feathered road contact shadow beneath tires
  const shadowGrad = ctx.createRadialGradient(0, h * 0.34, w * 0.12, 0, h * 0.34, w * 0.56);
  shadowGrad.addColorStop(0, `rgba(14, 14, 16, ${(0.44 * alpha).toFixed(3)})`);
  shadowGrad.addColorStop(0.65, `rgba(14, 14, 16, ${(0.20 * alpha).toFixed(3)})`);
  shadowGrad.addColorStop(1, 'rgba(14, 14, 16, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(0, h * 0.34, w * 0.56, Math.max(1.1, h * 0.17), 0, 0, Math.PI * 2);
  ctx.fill();

  // Dark rubber tires seated firmly on the contact shadow
  const tireW = Math.max(1.2, w * 0.17);
  const tireH = Math.max(1.5, h * 0.26);
  ctx.fillStyle = rgbStr([22, 20, 20], alpha);
  ctx.strokeStyle = inkStroke;
  ctx.lineWidth = Math.max(0.55, inkW * 0.75);
  ctx.beginPath();
  ctx.roundRect(-w * 0.46, h * 0.09, tireW, tireH, Math.max(0.6, w * 0.035));
  ctx.roundRect(w * 0.46 - tireW, h * 0.09, tireW, tireH, Math.max(0.6, w * 0.035));
  ctx.fill();
  ctx.stroke();

  // Side mirrors protruding gently from cab A-pillars
  const cabBotW = kind === 'pickup' ? w * 0.80 : w * 0.78;
  const cabTopW = kind === 'pickup' ? w * 0.68 : w * 0.62;
  const cabTopY = kind === 'pickup' ? -h * 0.55 : -h * 0.49;
  const mirrorW = w * 0.075;
  const mirrorH = h * 0.075;
  ctx.fillStyle = rgbStr(shadeCol, alpha);
  ctx.strokeStyle = inkStroke;
  ctx.lineWidth = Math.max(0.5, inkW * 0.7);
  ctx.beginPath();
  ctx.roundRect(-cabBotW * 0.5 - mirrorW * 0.85, -h * 0.25, mirrorW, mirrorH, 0.8);
  ctx.roundRect(cabBotW * 0.5 - mirrorW * 0.15, -h * 0.25, mirrorW, mirrorH, 0.8);
  ctx.fill();
  ctx.stroke();

  // Lower body with tapered fenders & wheel-arch step
  const bodyGrad = ctx.createLinearGradient(0, -h * 0.20, 0, h * 0.22);
  bodyGrad.addColorStop(0, rgbStr(roofCol, alpha));
  bodyGrad.addColorStop(0.55, rgbStr(bodyCol, alpha));
  bodyGrad.addColorStop(1, rgbStr(shadeCol, alpha));
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = inkStroke;
  ctx.lineWidth = inkW;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-w * 0.44, -h * 0.18);
  ctx.lineTo(w * 0.44, -h * 0.18);
  ctx.quadraticCurveTo(w * 0.49, -h * 0.15, w * 0.48, h * 0.08);
  ctx.lineTo(w * 0.46, h * 0.17);
  ctx.lineTo(-w * 0.46, h * 0.17);
  ctx.lineTo(-w * 0.48, h * 0.08);
  ctx.quadraticCurveTo(-w * 0.49, -h * 0.15, -w * 0.44, -h * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle wheel-arch fender flares & lower bumper trim
  ctx.fillStyle = rgbStr(darkCol, alpha * 0.92);
  ctx.fillRect(-w * 0.44, h * 0.11, w * 0.88, Math.max(0.9, h * 0.08));
  ctx.strokeStyle = inkStroke;
  ctx.lineWidth = Math.max(0.5, inkW * 0.65);
  ctx.beginPath();
  ctx.arc(-w * 0.37, h * 0.11, w * 0.09, Math.PI, 0);
  ctx.moveTo(w * 0.28, h * 0.11);
  ctx.arc(w * 0.37, h * 0.11, w * 0.09, Math.PI, 0);
  ctx.stroke();

  // Tapered upper cab / greenhouse roof with hand-inked outline
  ctx.fillStyle = rgbStr(roofCol, alpha);
  ctx.strokeStyle = inkStroke;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.moveTo(-cabBotW * 0.5, -h * 0.17);
  ctx.lineTo(-cabTopW * 0.5, cabTopY);
  ctx.quadraticCurveTo(0, cabTopY - h * 0.04, cabTopW * 0.5, cabTopY);
  ctx.lineTo(cabBotW * 0.5, -h * 0.17);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cab/trunk or pickup-bed step crease
  ctx.strokeStyle = `rgba(28, 22, 18, ${(0.42 * alpha).toFixed(3)})`;
  ctx.lineWidth = Math.max(0.5, inkW * 0.65);
  ctx.beginPath();
  if (kind === 'pickup') {
    ctx.moveTo(-w * 0.38, -h * 0.10);
    ctx.lineTo(w * 0.38, -h * 0.10);
  } else {
    ctx.moveTo(-w * 0.34, -h * 0.12);
    ctx.lineTo(w * 0.34, -h * 0.12);
  }
  ctx.stroke();

  // Sky-tinted curved glass reflection (windshield or rear window)
  const skyGlassDay = lerpRgb([144, 176, 206], [216, 174, 134], lighting.goldenFactor * 0.65);
  const glassCol = lerpRgb(skyGlassDay, [24, 34, 52], lighting.nightFactor * 0.82);
  ctx.fillStyle = rgbStr(glassCol, alpha * 0.94);
  ctx.strokeStyle = inkStroke;
  ctx.lineWidth = Math.max(0.45, inkW * 0.6);
  ctx.beginPath();
  ctx.moveTo(-cabBotW * 0.41, -h * 0.19);
  ctx.lineTo(-cabTopW * 0.39, cabTopY + h * 0.08);
  ctx.quadraticCurveTo(0, cabTopY + h * 0.05, cabTopW * 0.39, cabTopY + h * 0.08);
  ctx.lineTo(cabBotW * 0.41, -h * 0.19);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Curved sky sheen across glass
  if (w >= 7 && lighting.nightFactor < 0.78) {
    ctx.strokeStyle = `rgba(244, 248, 255, ${(0.34 * alpha * (1 - lighting.nightFactor)).toFixed(3)})`;
    ctx.lineWidth = Math.max(0.6, w * 0.025);
    ctx.beginPath();
    ctx.moveTo(-cabTopW * 0.24, cabTopY + h * 0.11);
    ctx.quadraticCurveTo(-cabTopW * 0.04, cabTopY + h * 0.16, cabBotW * 0.12, -h * 0.22);
    ctx.stroke();
  }

  if (approaching) {
    // Grille & front bumper accent
    ctx.fillStyle = rgbStr([36, 34, 32], alpha * 0.85);
    ctx.beginPath();
    ctx.roundRect(-w * 0.22, -h * 0.08, w * 0.44, h * 0.13, Math.max(0.6, w * 0.02));
    ctx.fill();

    const lx = w * 0.34;
    const ly = -h * 0.02;
    if (lightsStrength > 0.04) {
      const la = lightsStrength * alpha;
      // Subtle low-slung warm road-asphalt light wash ahead of tires (max 0.22 * la)
      const washRx = w * 0.52;
      const washRy = h * 0.26;
      const washY = h * 0.38;
      const roadWash = ctx.createRadialGradient(0, washY, w * 0.08, 0, washY, washRx);
      roadWash.addColorStop(0, `rgba(255, 228, 168, ${(0.22 * la).toFixed(3)})`);
      roadWash.addColorStop(0.55, `rgba(255, 214, 140, ${(0.09 * la).toFixed(3)})`);
      roadWash.addColorStop(1, 'rgba(255, 214, 140, 0)');
      ctx.save();
      ctx.translate(0, washY);
      ctx.scale(1, washRy / washRx);
      ctx.fillStyle = roadWash;
      ctx.beginPath();
      ctx.arc(0, 0, washRx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      for (const side of [-1, 1] as const) {
        const hx = side * lx;
        const rGlow = Math.max(1.8, w * 0.15);
        const glow = ctx.createRadialGradient(hx, ly, 0, hx, ly, rGlow);
        glow.addColorStop(0, `rgba(255, 250, 228, ${(0.88 * la).toFixed(3)})`);
        glow.addColorStop(0.5, `rgba(255, 224, 158, ${(0.28 * la).toFixed(3)})`);
        glow.addColorStop(1, 'rgba(255, 224, 158, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(hx, ly, rGlow, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Crisp small warm headlight lens pinpoints
    ctx.fillStyle = `rgba(255, 248, 222, ${(0.90 * alpha).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(-lx, ly, Math.max(0.75, w * 0.055), 0, Math.PI * 2);
    ctx.arc(lx, ly, Math.max(0.75, w * 0.055), 0, Math.PI * 2);
    ctx.fill();
  } else {
    const tx = w * 0.36;
    const ty = -h * 0.03;
    if (lightsStrength > 0.04) {
      const la = lightsStrength * alpha;
      const rGlow = Math.max(1.6, w * 0.14);
      for (const side of [-1, 1] as const) {
        const glow = ctx.createRadialGradient(side * tx, ty, 0, side * tx, ty, rGlow);
        glow.addColorStop(0, `rgba(248, 62, 50, ${(0.72 * la).toFixed(3)})`);
        glow.addColorStop(0.5, `rgba(232, 48, 38, ${(0.24 * la).toFixed(3)})`);
        glow.addColorStop(1, 'rgba(232, 48, 38, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(side * tx, ty, rGlow, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Compact ruby taillight dots
    const tlW = Math.max(1.0, w * 0.09);
    const tlH = Math.max(0.85, h * 0.08);
    ctx.fillStyle = `rgba(232, 54, 46, ${(0.92 * alpha).toFixed(3)})`;
    ctx.fillRect(-tx - tlW * 0.5, ty - tlH * 0.5, tlW, tlH);
    ctx.fillRect(tx - tlW * 0.5, ty - tlH * 0.5, tlW, tlH);
  }

  ctx.restore();
}

/**
 * Renders sparse, pixel-calibrated small-town traffic across the Mile-Long
 * US-180 Bridge (with water reflections on Hubbard Creek Reservoir) and the
 * winding North FM Country Road.
 */
export function drawBreckenridgeTraffic(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  viewAz: number,
  lighting: SkyLighting,
  animTime: number,
  prefersReducedMotion: boolean,
  weather: ResolvedSkyWeather = DEFAULT_SKY_WEATHER
): void {
  const tAnim = prefersReducedMotion ? 0 : animTime;
  const baseLightsStrength = clamp01((lighting.nightFactor - 0.12) / 0.55);
  const lightsStrength = clamp01(
    Math.max(baseLightsStrength, weather.stormFactor * 0.85, weather.overcastFactor * 0.45)
  );
  const scale = camera.panoScale;

  // 1. Mile-Long Bridge (US-180) over Hubbard Creek Reservoir (East): az 63.0 -> 127.0
  {
    const BRIDGE_AZ_START = 63.0;
    const BRIDGE_AZ_END = 127.0;
    const BRIDGE_SPAN = BRIDGE_AZ_END - BRIDGE_AZ_START;
    const eastSlope = Math.atan2(
      (0.655 - 0.708) * camera.stripDrawH,
      BRIDGE_SPAN * camera.pxPerDeg
    );
    const westSlope = Math.atan2(
      (0.651 - 0.702) * camera.stripDrawH,
      BRIDGE_SPAN * camera.pxPerDeg
    );

    bridgeDrawList.length = 0;

    for (let vIdx = 0; vIdx < BRIDGE_SCHEDULE.length; vIdx++) {
      const entry = BRIDGE_SCHEDULE[vIdx];
      const car = entry.car;
      let t = -1;

      if (prefersReducedMotion) {
        if (vIdx === 0) t = 0.36;
      } else {
        const tCycle = ((tAnim % entry.cycleSec) + entry.cycleSec) % entry.cycleSec;
        const endSec = entry.startSec + entry.durationSec;
        if (tCycle >= entry.startSec && tCycle <= endSec) {
          const u = (tCycle - entry.startSec) / entry.durationSec;
          t = car.speedTPerSec >= 0 ? u : 1 - u;
        }
      }

      if (t < 0 || t > 1) continue;

      const carAz = BRIDGE_AZ_START + t * BRIDGE_SPAN;
      const delta = wrap180(carAz - viewAz);
      if (Math.abs(delta) > camera.fovDeg * 0.58) continue;

      const edgeFade = smoothstep(0, 0.04, t) * smoothstep(1, 0.96, t);
      if (edgeFade <= 0.01) continue;

      const eastbound = car.speedTPerSec >= 0;
      const dirX = eastbound ? 1 : -1;
      const carX = panoScreenX(delta, camera);
      const roadYFrac = eastbound ? lerp(0.708, 0.655, t) : lerp(0.702, 0.651, t);
      const carY = panoScreenY(roadYFrac, camera);
      const baseW = (car.kind === 'pickup' ? lerp(9.4, 5.8, t) : lerp(8.2, 5.0, t)) * scale;

      const slot = BRIDGE_ITEM_POOL[vIdx];
      slot.vIdx = vIdx;
      slot.car = car;
      slot.t = t;
      slot.carX = carX;
      slot.carY = carY;
      slot.wPx = baseW;
      slot.dirX = dirX;
      slot.edgeFade = edgeFade;
      bridgeDrawList.push(slot);
    }

    bridgeDrawList.sort((a, b) => a.carY - b.carY);

    for (let i = 0; i < bridgeDrawList.length; i++) {
      const item = bridgeDrawList[i];
      const slope = item.dirX >= 0 ? eastSlope : westSlope;
      drawVehicleOnRoad(
        ctx,
        item.carX,
        item.carY,
        item.wPx,
        item.dirX,
        slope,
        item.car.kind,
        item.car.bodyRgb,
        lighting,
        lightsStrength,
        item.edgeFade,
        scale
      );

      // Delicate vertical headlight/taillight reflections on reservoir water below bridge piers
      if (lightsStrength > 0.05) {
        const headX = item.carX + item.dirX * item.wPx * 0.46;
        const tailX = item.carX - item.dirX * item.wPx * 0.46;
        const reflTop = Math.max(
          item.carY + 5 * scale,
          panoScreenY(lerp(0.728, 0.672, item.t), camera)
        );
        const reflSpan = clamp(camera.height - reflTop - 16 * scale, 7 * scale, 18 * scale);
        for (let row = 0; row < 5; row++) {
          const uRow = row / 4;
          const ry = reflTop + uRow * reflSpan;
          const ripple = prefersReducedMotion
            ? 0
            : Math.sin(animTime * 2.6 + item.vIdx * 2.1 + row * 1.45) *
              (0.85 + uRow * 1.05) *
              scale;
          const rw = lerp(1.8, 3.6, uRow) * scale;
          const ra = lightsStrength * item.edgeFade * (1 - uRow * 0.65) * 0.28;

          ctx.fillStyle = `rgba(255, 236, 194, ${ra.toFixed(3)})`;
          ctx.fillRect(headX + ripple - rw * 0.5, ry, rw, 0.9 * scale);

          ctx.fillStyle = `rgba(255, 86, 70, ${(ra * 0.68).toFixed(3)})`;
          ctx.fillRect(tailX - ripple * 0.7 - rw * 0.35, ry + 0.5 * scale, rw * 0.7, 0.85 * scale);
        }
      }
    }
  }

  // 2. North FM Country Road: 64s small-town staggered schedule on exact US right-hand lane splines
  {
    const FARM_CYCLE_SEC = 64;
    const tCycle = ((tAnim % FARM_CYCLE_SEC) + FARM_CYCLE_SEC) % FARM_CYCLE_SEC;
    farmDrawList.length = 0;

    for (let fIdx = 0; fIdx < FARM_ROAD_VEHICLES.length; fIdx++) {
      const car = FARM_ROAD_VEHICLES[fIdx];
      const approaching = fIdx === 1;
      let u = -1;

      if (prefersReducedMotion) {
        if (fIdx === 0) u = 0.55;
      } else if (fIdx === 0) {
        // Vehicle 1: dusty clay-red pickup receding up RIGHT lane [6s..24s]
        if (tCycle >= 6 && tCycle <= 24) {
          u = 1 - (tCycle - 6) / 18;
        }
      } else {
        // Vehicle 2: warm limestone/silver sedan approaching down LEFT lane [38s..55s]
        if (tCycle >= 38 && tCycle <= 55) {
          u = (tCycle - 38) / 17;
        }
      }

      if (u < 0 || u > 1) continue;

      const lane = approaching ? FARM_APPROACHING_LANE : FARM_RECEDING_LANE;
      const sample = sampleLaneSplinePoint(lane, u);
      const delta = wrap180(sample.az - viewAz);
      if (Math.abs(delta) > camera.fovDeg * 0.58) continue;

      const edgeFade = smoothstep(0.0, 0.14, u) * smoothstep(1.0, 0.92, u);
      if (edgeFade <= 0.01) continue;

      const x = panoScreenX(delta, camera);
      const y = panoScreenY(sample.yFrac, camera);
      const wPx = sample.laneWidthDeg * camera.pxPerDeg * (car.kind === 'pickup' ? 0.56 : 0.50);

      // Subtle road-curve yaw/tilt from Catmull-Rom screen-space tangent (dAz, dY)
      const dxScreen = sample.dAz * camera.pxPerDeg;
      const dyScreen = Math.max(1, sample.dY * camera.stripDrawH);
      const roadAngle = Math.atan2(-dxScreen, dyScreen);
      const tiltRad = clamp(roadAngle * 0.22, -0.16, 0.16);

      const slot = FARM_ITEM_POOL[fIdx];
      slot.car = car;
      slot.x = x;
      slot.y = y;
      slot.wPx = wPx;
      slot.approaching = approaching;
      slot.tiltRad = tiltRad;
      slot.edgeFade = edgeFade;
      farmDrawList.push(slot);
    }

    farmDrawList.sort((a, b) => a.y - b.y);

    for (let i = 0; i < farmDrawList.length; i++) {
      const item = farmDrawList[i];
      drawPerspectiveVehicle(
        ctx,
        item.x,
        item.y,
        item.wPx,
        item.approaching,
        item.tiltRad,
        item.car.kind,
        item.car.bodyRgb,
        lighting,
        lightsStrength,
        item.edgeFade
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Mechanical Landmarks & Intermittent Ranch Details
// ---------------------------------------------------------------------------

/**
 * Renders animated West Texas mechanical landmarks and subtle ranch details:
 * North Ranch 18-blade windmill wheel, North Ranch pumpjack 4-bar linkage,
 * 1920s steel oil derrick crown pulley & hoisting cable, and intermittent
 * Longhorn cow tail flicks.
 */
export function drawMechanicalLandmarks(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  viewAz: number,
  lighting: SkyLighting,
  animTime: number,
  weather: ResolvedSkyWeather,
  prefersReducedMotion: boolean
): void {
  const inkStroke = 'rgba(22, 20, 18, 0.82)';
  const scale = camera.panoScale;
  const ov = weather.overcastFactor;

  const steelMid = blendContinuousRgb(
    [138, 146, 152],
    [156, 134, 114],
    [42, 52, 68],
    [118, 124, 130],
    [36, 44, 58],
    lighting,
    ov
  );
  const steelHi = blendContinuousRgb(
    [214, 222, 228],
    [244, 198, 142],
    [82, 98, 128],
    [176, 182, 188],
    [68, 80, 104],
    lighting,
    ov
  );
  const steelDark = blendContinuousRgb(
    [64, 68, 72],
    [76, 62, 54],
    [22, 28, 38],
    [58, 62, 66],
    [20, 24, 34],
    lighting,
    ov
  );

  // A. North Ranch 18-Blade Windmill Wheel (az = 6.10°, yFrac = 0.4272)
  {
    const dAz = wrap180(6.10 - viewAz);
    if (Math.abs(dAz) <= camera.fovDeg * 0.58) {
      const cx = panoScreenX(dAz, camera);
      const cy = panoScreenY(0.4272, camera);
      const r = 0.0453 * camera.stripDrawH;
      const windSpeed = clamp(0.35 + weather.windSpeedMph * 0.14, 0.35, 3.2);
      const angle = prefersReducedMotion ? 0.3 : animTime * windSpeed;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(0.95, 1);
      ctx.rotate(angle);

      const rInner = r * 0.34;
      const rMidRing = r * 0.62;
      const rOuter = r * 0.98;
      const bladeCount = 18;
      const bladeStep = (Math.PI * 2) / bladeCount;

      // 18 tapered galvanized-steel blades with sunlit top-left highlights
      ctx.lineWidth = clamp(r * 0.032, 0.55, 1.25);
      ctx.lineJoin = 'round';
      for (let i = 0; i < bladeCount; i++) {
        const a = i * bladeStep;
        const worldAng = angle + a;
        // Top-left (-0.707, -0.707) catch-light factor
        const sunFacing = clamp01(0.5 - 0.5 * (Math.cos(worldAng) * 0.707 + Math.sin(worldAng) * 0.707));
        const bladeCol = lerpRgb(steelMid, steelHi, sunFacing * (0.45 + 0.55 * (1 - lighting.nightFactor)));

        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = rgbStr(bladeCol, 0.92);
        ctx.strokeStyle = inkStroke;
        ctx.beginPath();
        ctx.moveTo(rInner, -r * 0.038);
        ctx.lineTo(rOuter, -r * 0.115);
        ctx.lineTo(rOuter, r * 0.055);
        ctx.lineTo(rInner, r * 0.028);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Concentric outer & inner support rings + 6 radial spoke struts
      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = clamp(r * 0.045, 0.8, 1.8);
      ctx.beginPath();
      ctx.arc(0, 0, rOuter, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, rMidRing, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = rgbStr(steelHi, 0.55);
      ctx.lineWidth = clamp(r * 0.022, 0.5, 1.0);
      ctx.beginPath();
      ctx.arc(0, 0, rOuter - r * 0.02, Math.PI * 0.85, Math.PI * 1.72);
      ctx.stroke();

      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = clamp(r * 0.035, 0.65, 1.3);
      for (let s = 0; s < 6; s++) {
        const sa = (s * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(sa) * rOuter, Math.sin(sa) * rOuter);
        ctx.stroke();
      }

      // Hub cap
      ctx.fillStyle = rgbStr(steelDark, 0.96);
      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = clamp(r * 0.04, 0.7, 1.5);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }
  }

  // B. North Ranch Pumpjack 4-Bar Linkage
  // Pivot: az = 35.90°, yFrac = 0.5472 | Wellhead cable: az = 32.45° (yFrac 0.6358) | Gearbox: az = 38.15°, yFrac = 0.6457
  {
    const dAzCenter = wrap180(35.5 - viewAz);
    if (Math.abs(dAzCenter) <= camera.fovDeg * 0.60) {
      const px = panoScreenX(wrap180(35.90 - viewAz), camera);
      const py = panoScreenY(0.5472, camera);
      const gx = panoScreenX(wrap180(38.15 - viewAz), camera);
      const gy = panoScreenY(0.6457, camera);
      const wellheadX = panoScreenX(wrap180(32.45 - viewAz), camera);
      const stuffingBoxY = panoScreenY(0.6358, camera);

      const theta = prefersReducedMotion ? -0.18 : Math.sin(animTime * 0.78) * 0.24 - 0.10;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const fx = px - 2.20 * camera.pxPerDeg * cosT;
      const fy = py - 2.20 * camera.pxPerDeg * sinT;
      const tx = px + 2.25 * camera.pxPerDeg * cosT;
      const ty = py + 2.25 * camera.pxPerDeg * sinT;

      const crankPhase = (prefersReducedMotion ? 0 : animTime * 0.78) + Math.PI * 0.5;
      const crankR = 0.62 * camera.pxPerDeg;
      const crankPinX = gx + crankR * Math.cos(crankPhase);
      const crankPinY = gy + crankR * Math.sin(crankPhase);

      const beamOlive = blendContinuousRgb(
        [62, 68, 52],
        [74, 62, 42],
        [24, 28, 34],
        [56, 60, 50],
        [20, 24, 30],
        lighting,
        ov
      );
      const flangeHi = blendContinuousRgb(
        [118, 124, 96],
        [146, 114, 72],
        [44, 52, 66],
        [98, 104, 88],
        [38, 44, 58],
        lighting,
        ov
      );
      const weatheredSteel = blendContinuousRgb(
        [84, 86, 82],
        [96, 80, 64],
        [30, 34, 44],
        [76, 78, 76],
        [26, 30, 38],
        lighting,
        ov
      );
      const pjLineW = clamp(0.14 * camera.pxPerDeg, 0.8, 1.8);

      // 1. Vertical steel bridle wire + carrier bar + reciprocating polished rod at az = 32.45°
      const bridleTopY = fy - 0.52 * camera.pxPerDeg;
      const carrierY = Math.min(stuffingBoxY - 0.55 * camera.pxPerDeg, fy + 1.55 * camera.pxPerDeg);
      const rodW = clamp(0.10 * camera.pxPerDeg, 0.7, 1.4);

      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = rodW * 1.45;
      ctx.beginPath();
      ctx.moveTo(wellheadX, bridleTopY);
      ctx.lineTo(wellheadX, stuffingBoxY);
      ctx.stroke();

      ctx.strokeStyle = rgbStr(steelHi, 0.85);
      ctx.lineWidth = rodW * 0.75;
      ctx.beginPath();
      ctx.moveTo(wellheadX, bridleTopY);
      ctx.lineTo(wellheadX, stuffingBoxY);
      ctx.stroke();

      // Carrier bar & stuffing box collar
      const barHalfW = 0.28 * camera.pxPerDeg;
      ctx.fillStyle = rgbStr(weatheredSteel, 0.96);
      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = pjLineW * 0.8;
      ctx.beginPath();
      ctx.roundRect(wellheadX - barHalfW, carrierY - 0.10 * camera.pxPerDeg, barHalfW * 2, 0.20 * camera.pxPerDeg, 0.8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = rgbStr(steelDark, 0.96);
      ctx.beginPath();
      ctx.roundRect(wellheadX - barHalfW * 0.85, stuffingBoxY - 0.14 * camera.pxPerDeg, barHalfW * 1.7, 0.28 * camera.pxPerDeg, 0.8);
      ctx.fill();
      ctx.stroke();

      // 2. Counterweight crank arm & rotating weight at gearbox (gx, gy)
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(crankPhase);
      ctx.fillStyle = rgbStr(weatheredSteel, 0.95);
      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = pjLineW;
      // Crank arm extending to crank pin
      ctx.beginPath();
      ctx.roundRect(-crankR * 0.25, -0.14 * camera.pxPerDeg, crankR * 1.35, 0.28 * camera.pxPerDeg, 1.2);
      ctx.fill();
      ctx.stroke();

      // Heavy counterweight fan on opposite side
      ctx.fillStyle = rgbStr(beamOlive, 0.96);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, crankR * 1.55, Math.PI - 0.48, Math.PI + 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Gearbox axle cap
      ctx.fillStyle = rgbStr(steelDark, 0.98);
      ctx.beginPath();
      ctx.arc(0, 0, 0.18 * camera.pxPerDeg, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 3. Rear equalizer bar + dual pitman rods connecting (tx, ty) to crank pin
      const eqHalf = 0.20 * camera.pxPerDeg;
      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = clamp(0.16 * camera.pxPerDeg, 1.0, 2.0);
      ctx.beginPath();
      ctx.moveTo(tx - eqHalf, ty);
      ctx.lineTo(crankPinX - eqHalf * 0.55, crankPinY);
      ctx.moveTo(tx + eqHalf, ty);
      ctx.lineTo(crankPinX + eqHalf * 0.55, crankPinY);
      ctx.stroke();

      ctx.strokeStyle = rgbStr(weatheredSteel, 0.9);
      ctx.lineWidth = clamp(0.08 * camera.pxPerDeg, 0.6, 1.2);
      ctx.beginPath();
      ctx.moveTo(tx - eqHalf, ty);
      ctx.lineTo(crankPinX - eqHalf * 0.55, crankPinY);
      ctx.moveTo(tx + eqHalf, ty);
      ctx.lineTo(crankPinX + eqHalf * 0.55, crankPinY);
      ctx.stroke();

      // Equalizer cross-bar & crank pin joint
      ctx.fillStyle = rgbStr(steelDark, 0.96);
      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = pjLineW * 0.75;
      ctx.beginPath();
      ctx.roundRect(tx - eqHalf * 1.25, ty - 0.10 * camera.pxPerDeg, eqHalf * 2.5, 0.20 * camera.pxPerDeg, 0.8);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(crankPinX, crankPinY, 0.12 * camera.pxPerDeg, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 4. Walking beam (tapered I-beam profile) + center saddle bearing cap over (px, py)
      const beamHalfFront = 2.20 * camera.pxPerDeg;
      const beamHalfTail = 2.25 * camera.pxPerDeg;
      const centerH = 0.46 * camera.pxPerDeg;
      const endH = 0.24 * camera.pxPerDeg;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(theta);

      ctx.fillStyle = rgbStr(beamOlive, 0.97);
      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = pjLineW;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-beamHalfFront, -endH * 0.5);
      ctx.lineTo(0, -centerH * 0.5);
      ctx.lineTo(beamHalfTail, -endH * 0.5);
      ctx.lineTo(beamHalfTail, endH * 0.5);
      ctx.lineTo(0, centerH * 0.5);
      ctx.lineTo(-beamHalfFront, endH * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Sunlit upper I-beam flange highlight
      ctx.strokeStyle = rgbStr(flangeHi, 0.85);
      ctx.lineWidth = clamp(0.10 * camera.pxPerDeg, 0.65, 1.4);
      ctx.beginPath();
      ctx.moveTo(-beamHalfFront + 0.1 * camera.pxPerDeg, -endH * 0.42);
      ctx.lineTo(0, -centerH * 0.42);
      ctx.lineTo(beamHalfTail - 0.1 * camera.pxPerDeg, -endH * 0.42);
      ctx.stroke();

      // Center saddle bearing cap
      ctx.fillStyle = rgbStr(steelDark, 0.98);
      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = pjLineW * 0.85;
      ctx.beginPath();
      ctx.roundRect(-0.34 * camera.pxPerDeg, -centerH * 0.65, 0.68 * camera.pxPerDeg, centerH * 1.15, 1.0);
      ctx.fill();
      ctx.stroke();

      // 5. Curved horsehead bolted onto front neck (fx, fy)
      const horseR = 1.35 * camera.pxPerDeg;
      const hx = -beamHalfFront;
      ctx.fillStyle = rgbStr(weatheredSteel, 0.96);
      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = pjLineW;
      ctx.beginPath();
      ctx.moveTo(hx, -0.58 * camera.pxPerDeg);
      ctx.quadraticCurveTo(hx - horseR * 0.96, -0.58 * camera.pxPerDeg, hx - horseR * 0.94, 0.10 * camera.pxPerDeg);
      ctx.quadraticCurveTo(hx - horseR * 0.90, 0.72 * camera.pxPerDeg, hx - horseR * 0.42, 0.96 * camera.pxPerDeg);
      ctx.lineTo(hx + 0.08 * camera.pxPerDeg, 0.12 * camera.pxPerDeg);
      ctx.lineTo(hx + 0.08 * camera.pxPerDeg, -0.18 * camera.pxPerDeg);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Horsehead outer rim highlight
      ctx.strokeStyle = rgbStr(flangeHi, 0.65);
      ctx.lineWidth = clamp(0.07 * camera.pxPerDeg, 0.5, 1.0);
      ctx.beginPath();
      ctx.moveTo(hx - 0.1 * camera.pxPerDeg, -0.52 * camera.pxPerDeg);
      ctx.quadraticCurveTo(hx - horseR * 0.88, -0.52 * camera.pxPerDeg, hx - horseR * 0.88, 0.06 * camera.pxPerDeg);
      ctx.stroke();

      ctx.restore();
    }
  }

  // C. Downtown 1920s Steel Oil Derrick Crown Pulley (az = 296.40°, yFrac = 0.188)
  {
    const dAz = wrap180(296.40 - viewAz);
    if (Math.abs(dAz) <= camera.fovDeg * 0.56) {
      const dx = panoScreenX(dAz, camera);
      const dy = panoScreenY(0.188, camera);
      const r = 0.009 * camera.stripDrawH;
      const pulleyAngle = prefersReducedMotion ? 0.2 : animTime * 0.72;

      // Faint glinting vertical hoisting cable inside the steel lattice (yFrac = 0.195..0.50)
      const cableTopY = panoScreenY(0.195, camera);
      const cableBotY = panoScreenY(0.50, camera);
      const glint = prefersReducedMotion ? 0.5 : 0.45 + 0.55 * Math.sin(animTime * 1.4);
      const cableCol = lerpRgb(steelMid, steelHi, 0.45 + 0.40 * glint);

      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = clamp(1.1 * scale, 0.7, 1.5);
      ctx.beginPath();
      ctx.moveTo(dx, cableTopY);
      ctx.lineTo(dx, cableBotY);
      ctx.stroke();

      ctx.strokeStyle = rgbStr(cableCol, 0.42 + 0.28 * glint);
      ctx.lineWidth = clamp(0.65 * scale, 0.45, 0.95);
      ctx.beginPath();
      ctx.moveTo(dx, cableTopY);
      ctx.lineTo(dx, cableBotY);
      ctx.stroke();

      // Rotating crown-block sheave wheel
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(pulleyAngle);

      ctx.fillStyle = rgbStr(steelMid, 0.88);
      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = clamp(r * 0.22, 0.7, 1.4);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      for (let s = 0; s < 3; s++) {
        const sa = (s * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(-Math.cos(sa) * r * 0.85, -Math.sin(sa) * r * 0.85);
        ctx.lineTo(Math.cos(sa) * r * 0.85, Math.sin(sa) * r * 0.85);
        ctx.stroke();
      }

      ctx.fillStyle = rgbStr(steelDark, 0.96);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // D. Subtle Intermittent Longhorn Cow Tail Flicks (Cow 2 az=10.1°, Hero Cow 3 az=19.3°)
  {
    const cowTails: ReadonlyArray<{ az: number; yFrac: number; cycleSec: number; offsetSec: number; lenPx: number }> = [
      { az: 10.1, yFrac: 0.745, cycleSec: 9.2, offsetSec: 1.4, lenPx: 12.5 },
      { az: 19.3, yFrac: 0.775, cycleSec: 10.0, offsetSec: 5.7, lenPx: 16.5 },
    ];
    const tailBaseCol = blendContinuousRgb(
      [112, 74, 48],
      [126, 78, 46],
      [28, 28, 36],
      [94, 68, 48],
      [24, 24, 32],
      lighting,
      ov
    );
    const tailTipCol = blendContinuousRgb(
      [48, 34, 26],
      [56, 36, 26],
      [16, 18, 24],
      [42, 32, 26],
      [14, 16, 22],
      lighting,
      ov
    );

    for (const cow of cowTails) {
      const dAz = wrap180(cow.az - viewAz);
      if (Math.abs(dAz) > camera.fovDeg * 0.56) continue;

      if (prefersReducedMotion) continue;
      const tMod = ((animTime + cow.offsetSec) % cow.cycleSec + cow.cycleSec) % cow.cycleSec;
      const flickDur = 1.2;
      if (tMod >= flickDur) continue;

      const u = tMod / flickDur;
      const envelope = Math.sin(u * Math.PI);
      if (envelope <= 0.02) continue;

      // Lazy 2-beat fly-swish flick
      const swish = Math.sin(u * Math.PI * 4) * envelope;
      const cx = panoScreenX(dAz, camera);
      const cy = panoScreenY(cow.yFrac, camera);
      const len = cow.lenPx * scale;
      const tipX = cx + swish * len * 0.42;
      const tipY = cy + len * (1 - Math.abs(swish) * 0.14);
      const ctrlX = cx + swish * len * 0.18;
      const ctrlY = cy + len * 0.54;
      const tailAlpha = clamp01(envelope * 0.92);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(22, 20, 18, ${(0.72 * tailAlpha).toFixed(3)})`;
      ctx.lineWidth = clamp(2.1 * scale, 1.1, 3.0);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
      ctx.stroke();

      ctx.strokeStyle = rgbStr(tailBaseCol, tailAlpha);
      ctx.lineWidth = clamp(1.35 * scale, 0.75, 2.0);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
      ctx.stroke();

      // Switch tuft at tip
      ctx.fillStyle = rgbStr(tailTipCol, tailAlpha);
      ctx.beginPath();
      ctx.ellipse(tipX, tipY + 1.1 * scale, 1.15 * scale, 2.0 * scale, -swish * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

// ---------------------------------------------------------------------------
// Texas Wildlife Patrol (Nine-Banded Armadillo & Virginia Opossum)
// ---------------------------------------------------------------------------

function evalWildlifePatrol(u: number): {
  progress: number;
  moveEnvelope: number;
  sniffAmt: number;
} {
  if (u < 0.32) {
    const t = smoothstep(0, 0.32, u);
    const moveEnvelope = smoothstep(0, 0.05, u) * (1 - smoothstep(0.26, 0.32, u));
    return { progress: 0.36 * t, moveEnvelope, sniffAmt: 0 };
  }
  if (u < 0.46) {
    const local = (u - 0.32) / 0.14;
    return { progress: 0.36, moveEnvelope: 0, sniffAmt: Math.sin(local * Math.PI) };
  }
  if (u < 0.72) {
    const t = smoothstep(0.46, 0.72, u);
    const moveEnvelope = smoothstep(0.46, 0.51, u) * (1 - smoothstep(0.67, 0.72, u));
    return { progress: 0.36 + 0.36 * t, moveEnvelope, sniffAmt: 0 };
  }
  if (u < 0.84) {
    const local = (u - 0.72) / 0.12;
    return { progress: 0.72, moveEnvelope: 0, sniffAmt: Math.sin(local * Math.PI) };
  }
  const t = smoothstep(0.84, 1.0, u);
  const moveEnvelope = smoothstep(0.84, 0.89, u) * (1 - smoothstep(0.95, 1.0, u));
  return { progress: 0.72 + 0.28 * t, moveEnvelope, sniffAmt: 0 };
}

function drawWildlifeTufts(
  ctx: CanvasRenderingContext2D,
  offsets: readonly number[],
  lighting: SkyLighting,
  overcastFactor: number,
  lanternWarmth: number
): void {
  const baseTuft = blendContinuousRgb(
    [72, 86, 46],
    [92, 76, 40],
    [28, 38, 34],
    [64, 74, 48],
    [26, 34, 32],
    lighting,
    overcastFactor
  );
  const tuftCol = lerpRgb(baseTuft, [118, 92, 50], clamp01(lanternWarmth * 0.55));
  const tuftAlpha = lerp(0.65, 0.72, lighting.nightFactor);

  ctx.strokeStyle = rgbStr(tuftCol, tuftAlpha);
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  for (const gx of offsets) {
    ctx.moveTo(gx, 2.1);
    ctx.lineTo(gx - 0.9, -0.8);
  }
  ctx.stroke();
}

function drawArmadillo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  facing: 1 | -1,
  moveEnvelope: number,
  sniffAmt: number,
  animTime: number,
  lighting: SkyLighting,
  overcastFactor: number,
  lanternWarmth: number,
  alpha: number,
  isHovered: boolean
): void {
  const shellBase = lerpRgb(
    blendContinuousRgb(
      [136, 108, 80],
      [148, 110, 74],
      [92, 74, 58],
      [118, 98, 76],
      [78, 64, 52],
      lighting,
      overcastFactor
    ),
    [168, 124, 76],
    lanternWarmth * 0.4
  );
  const shellLight = lerpRgb(
    blendContinuousRgb(
      [188, 154, 114],
      [204, 156, 102],
      [126, 104, 82],
      [158, 134, 104],
      [108, 90, 72],
      lighting,
      overcastFactor
    ),
    [224, 174, 108],
    lanternWarmth * 0.45
  );
  const shellDark = blendContinuousRgb(
    [86, 65, 48],
    [92, 66, 44],
    [54, 42, 34],
    [74, 58, 45],
    [48, 38, 32],
    lighting,
    overcastFactor
  );
  const rimTint = lerpRgb(
    blendContinuousRgb(
      [244, 224, 186],
      [250, 194, 128],
      [176, 192, 220],
      [212, 210, 198],
      [150, 166, 192],
      lighting,
      overcastFactor
    ),
    [255, 212, 136],
    lanternWarmth * 0.6
  );

  const stride = Math.sin(animTime * 9.5) * moveEnvelope;
  const bobY = Math.abs(Math.sin(animTime * 9.5)) * 0.9 * scale * moveEnvelope;
  const headNod =
    Math.sin(animTime * 4.5) * 0.04 * moveEnvelope +
    (0.16 + Math.sin(animTime * 8.2) * 0.09) * sniffAmt;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y - bobY);

  if (isHovered) {
    ctx.strokeStyle = 'rgba(244, 218, 160, 0.55)';
    ctx.lineWidth = 1.25 * scale;
    ctx.beginPath();
    ctx.ellipse(0, -4 * scale, 18 * scale, 11 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Soft grass contact shadow
  ctx.fillStyle = 'rgba(18, 22, 14, 0.36)';
  ctx.beginPath();
  ctx.ellipse(0, 1.8 * scale, 13.5 * scale, 3.1 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.scale(facing * scale, scale);

  const inkContour = `rgba(28, 22, 18, ${lerp(0.72, 0.80, lighting.nightFactor).toFixed(3)})`;

  // Segmented armored tail trailing behind
  ctx.strokeStyle = rgbStr(shellDark, 0.95);
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-9.5, -3.2);
  ctx.quadraticCurveTo(-14.5, -1.4, -18.2, 0.5);
  ctx.stroke();
  ctx.strokeStyle = rgbStr(shellBase, 0.9);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-9.8, -3.4);
  ctx.quadraticCurveTo(-14.3, -1.7, -17.8, 0.2);
  ctx.stroke();

  // Four short scuttling legs
  const legPairs: ReadonlyArray<{ lx: number; phase: number; dark: boolean }> = [
    { lx: -6.2, phase: stride * 2.1, dark: true },
    { lx: 4.5, phase: -stride * 2.1, dark: true },
    { lx: -4.4, phase: -stride * 2.1, dark: false },
    { lx: 6.2, phase: stride * 2.1, dark: false },
  ];
  for (const leg of legPairs) {
    ctx.fillStyle = rgbStr(leg.dark ? shellDark : shellBase, 0.96);
    ctx.strokeStyle = inkContour;
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.roundRect(leg.lx + leg.phase - 1.2, -3.2, 2.5, 4.6, 1.1);
    ctx.fill();
    ctx.stroke();
  }

  // Armored carapace dome with subtle sepia-charcoal ink contour
  const carapaceGrad = ctx.createLinearGradient(-10, -11, 10, -1);
  carapaceGrad.addColorStop(0, rgbStr(shellBase, 1));
  carapaceGrad.addColorStop(0.45, rgbStr(shellLight, 1));
  carapaceGrad.addColorStop(1, rgbStr(shellDark, 1));
  ctx.fillStyle = carapaceGrad;
  ctx.strokeStyle = inkContour;
  ctx.lineWidth = 0.85;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-10.5, -2.5);
  ctx.bezierCurveTo(-10.2, -9.8, -4.5, -11.4, 0.5, -11.1);
  ctx.bezierCurveTo(6.2, -10.8, 9.6, -7.8, 10.1, -2.4);
  ctx.quadraticCurveTo(0, -1.5, -10.5, -2.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sunlit/golden/moonlit top rim on carapace
  const rimAlpha = clamp01(0.46 + lighting.goldenFactor * 0.24 + lighting.nightFactor * 0.14);
  ctx.strokeStyle = rgbStr(rimTint, rimAlpha);
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.moveTo(-8.4, -5.8);
  ctx.bezierCurveTo(-5.2, -10.2, 3.8, -10.5, 8.2, -6.0);
  ctx.stroke();

  // Nine-band curved armor ridges
  ctx.strokeStyle = rgbStr(shellDark, 0.72);
  ctx.lineWidth = 0.85;
  for (let b = -3.8; b <= 3.6; b += 1.48) {
    ctx.beginPath();
    ctx.moveTo(b - 0.9, -2.2);
    ctx.quadraticCurveTo(b - 0.1, -6.9, b + 1.0, -10.4);
    ctx.stroke();
  }

  // Pointed armored head & sniffing snout + tall alert ears
  ctx.save();
  ctx.translate(8.8, -4.4);
  ctx.rotate(headNod);

  ctx.fillStyle = rgbStr(shellDark, 0.96);
  ctx.strokeStyle = inkContour;
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.ellipse(-0.3, -3.5, 1.3, 3.1, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = rgbStr(shellBase, 0.98);
  ctx.beginPath();
  ctx.ellipse(0.9, -3.2, 1.25, 2.9, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = rgbStr(shellLight, 0.98);
  ctx.strokeStyle = inkContour;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-1.2, -2.2);
  ctx.quadraticCurveTo(3.4, -2.0, 7.6, -0.2);
  ctx.quadraticCurveTo(7.8, 0.7, 6.9, 1.1);
  ctx.quadraticCurveTo(2.4, 1.9, -1.2, 1.7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle rim highlight along snout ridge
  ctx.strokeStyle = rgbStr(rimTint, rimAlpha * 0.78);
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(-0.4, -1.9);
  ctx.quadraticCurveTo(3.4, -1.6, 6.8, -0.2);
  ctx.stroke();

  ctx.fillStyle = '#241a12';
  ctx.beginPath();
  ctx.arc(2.6, -0.6, 0.75, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#473425';
  ctx.beginPath();
  ctx.arc(7.3, 0.4, 0.75, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawWildlifeTufts(ctx, [-11, -3, 5, 11], lighting, overcastFactor, lanternWarmth);

  ctx.restore();
}

function drawOpossum(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  facing: 1 | -1,
  moveEnvelope: number,
  sniffAmt: number,
  animTime: number,
  lighting: SkyLighting,
  overcastFactor: number,
  lanternWarmth: number,
  alpha: number,
  isHovered: boolean
): void {
  const stride = Math.sin(animTime * 7.8) * moveEnvelope;
  const bobY = Math.abs(Math.sin(animTime * 7.8)) * 0.7 * scale * moveEnvelope;
  const headPitch =
    Math.sin(animTime * 3.8) * 0.03 * moveEnvelope +
    (0.08 + Math.sin(animTime * 6.5) * 0.07) * sniffAmt;

  const furTop = lerpRgb(
    blendContinuousRgb(
      [196, 200, 210],
      [204, 186, 174],
      [64, 72, 88],
      [172, 178, 188],
      [52, 60, 74],
      lighting,
      overcastFactor
    ),
    [224, 196, 152],
    lanternWarmth * 0.35
  );
  const furMid = lerpRgb(
    blendContinuousRgb(
      [142, 148, 160],
      [148, 134, 124],
      [40, 47, 60],
      [126, 132, 142],
      [34, 40, 52],
      lighting,
      overcastFactor
    ),
    [172, 148, 120],
    lanternWarmth * 0.3
  );
  const furBot = blendContinuousRgb(
    [96, 102, 114],
    [98, 90, 86],
    [22, 28, 38],
    [88, 92, 102],
    [20, 24, 34],
    lighting,
    overcastFactor
  );
  const faceCol = lerpRgb(
    blendContinuousRgb(
      [218, 222, 230],
      [222, 208, 196],
      [82, 90, 106],
      [198, 202, 210],
      [70, 78, 92],
      lighting,
      overcastFactor
    ),
    [232, 210, 174],
    lanternWarmth * 0.35
  );
  const footDark = blendContinuousRgb(
    [54, 58, 68],
    [56, 52, 54],
    [18, 22, 30],
    [48, 52, 60],
    [16, 20, 28],
    lighting,
    overcastFactor
  );
  const footLight = blendContinuousRgb(
    [72, 78, 90],
    [74, 68, 72],
    [26, 32, 42],
    [64, 68, 78],
    [24, 28, 38],
    lighting,
    overcastFactor
  );
  const tailCol = lerpRgb(
    blendContinuousRgb(
      [194, 158, 166],
      [198, 152, 148],
      [66, 58, 70],
      [172, 144, 150],
      [56, 50, 62],
      lighting,
      overcastFactor
    ),
    [214, 174, 152],
    lanternWarmth * 0.35
  );
  const moonRim = lerpRgb(
    [110, 128, 158],
    [234, 212, 170],
    clamp01(lanternWarmth * 0.65)
  );
  const opossumInk = 'rgba(18, 20, 28, 0.78)';

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y - bobY);

  if (isHovered) {
    ctx.strokeStyle = 'rgba(218, 232, 255, 0.58)';
    ctx.lineWidth = 1.25 * scale;
    ctx.beginPath();
    ctx.ellipse(0, -4 * scale, 18 * scale, 11 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Soft moonlit contact shadow
  ctx.fillStyle = 'rgba(6, 10, 18, 0.48)';
  ctx.beginPath();
  ctx.ellipse(0, 1.8 * scale, 13.5 * scale, 3.0 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.scale(facing * scale, scale);

  // Long slim curving prehensile tail with subtle ink edge
  ctx.strokeStyle = opossumInk;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-9.2, -3.2);
  ctx.bezierCurveTo(-13.8, -2.8, -16.8, -0.4, -19.2, -2.0);
  ctx.stroke();

  ctx.strokeStyle = rgbStr(tailCol, 0.92);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-9.2, -3.2);
  ctx.bezierCurveTo(-13.8, -2.8, -16.8, -0.4, -19.2, -2.0);
  ctx.stroke();

  // Four dark charcoal-gray opossum feet/legs
  const feet: ReadonlyArray<{ lx: number; phase: number; dark: boolean }> = [
    { lx: -6.0, phase: stride * 1.9, dark: true },
    { lx: 4.4, phase: -stride * 1.9, dark: true },
    { lx: -4.2, phase: -stride * 1.9, dark: false },
    { lx: 6.0, phase: stride * 1.9, dark: false },
  ];
  for (const foot of feet) {
    ctx.fillStyle = rgbStr(foot.dark ? footDark : footLight, 0.98);
    ctx.strokeStyle = opossumInk;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.roundRect(foot.lx + foot.phase - 1.15, -3.4, 2.3, 4.7, 1.1);
    ctx.fill();
    ctx.stroke();
  }

  // Shaggy moonlit slate-indigo fur body + crisp ink outline
  const furGrad = ctx.createLinearGradient(-10, -10.5, 9, -1.5);
  furGrad.addColorStop(0, rgbStr(furTop, 1));
  furGrad.addColorStop(0.55, rgbStr(furMid, 1));
  furGrad.addColorStop(1, rgbStr(furBot, 1));
  ctx.fillStyle = furGrad;
  ctx.strokeStyle = opossumInk;
  ctx.lineWidth = 0.85;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-10.0, -2.8);
  ctx.bezierCurveTo(-9.8, -9.2, -4.0, -10.4, 1.0, -9.8);
  ctx.bezierCurveTo(6.2, -9.2, 8.8, -6.5, 9.2, -2.5);
  ctx.quadraticCurveTo(0, -1.5, -10.0, -2.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle moonlit rim highlight + shaggy fur wisps along back
  ctx.strokeStyle = rgbStr(moonRim, 0.45);
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-8.2, -6.8);
  ctx.bezierCurveTo(-4.6, -9.7, 3.2, -9.8, 7.2, -6.4);
  ctx.stroke();

  ctx.strokeStyle = rgbStr(furTop, 0.52);
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-7.2, -7.2);
  ctx.lineTo(-5.0, -9.2);
  ctx.lineTo(-2.5, -9.8);
  ctx.lineTo(0.8, -9.7);
  ctx.lineTo(4.0, -8.8);
  ctx.stroke();

  // Pointed opossum head, dark rounded ears, muted rose nose & eye glint
  ctx.save();
  ctx.translate(8.4, -4.6);
  ctx.rotate(headPitch);

  ctx.fillStyle = '#222632';
  ctx.strokeStyle = opossumInk;
  ctx.lineWidth = 0.65;
  ctx.beginPath();
  ctx.ellipse(-0.4, -2.9, 1.5, 2.0, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2a2f3c';
  ctx.beginPath();
  ctx.ellipse(1.1, -2.7, 1.45, 1.95, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = rgbStr(moonRim, 0.56);
  ctx.beginPath();
  ctx.arc(1.2, -4.1, 0.55, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = rgbStr(faceCol, 1);
  ctx.strokeStyle = opossumInk;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-1.2, -2.2);
  ctx.quadraticCurveTo(3.2, -1.9, 6.9, -0.1);
  ctx.quadraticCurveTo(7.1, 0.7, 6.2, 1.2);
  ctx.quadraticCurveTo(2.4, 2.0, -1.0, 1.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = rgbStr(moonRim, 0.42);
  ctx.lineWidth = 0.65;
  ctx.beginPath();
  ctx.moveTo(-0.4, -2.0);
  ctx.quadraticCurveTo(3.2, -1.7, 6.3, -0.2);
  ctx.stroke();

  const noseCol = lerpRgb([226, 153, 167], [156, 110, 126], lighting.nightFactor * 0.75);
  ctx.fillStyle = rgbStr(noseCol, 0.96);
  ctx.beginPath();
  ctx.arc(6.6, 0.4, 0.85, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#151820';
  ctx.beginPath();
  ctx.arc(2.5, -0.5, 0.85, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(232, 240, 255, 0.85)';
  ctx.beginPath();
  ctx.arc(2.75, -0.75, 0.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  drawWildlifeTufts(ctx, [-10, -2, 5, 10], lighting, overcastFactor, lanternWarmth);

  ctx.restore();
}

/**
 * Renders the daytime Nine-Banded Armadillo or nighttime Virginia Opossum
 * patrolling the meadow grass, returning hit-target coordinates when visible.
 */
export function drawTexasWildlife(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  viewAz: number,
  lighting: SkyLighting,
  animTime: number,
  prefersReducedMotion: boolean,
  isHovered: boolean,
  weather: ResolvedSkyWeather = DEFAULT_SKY_WEATHER
): ScreenWildlife | null {
  const isDaytime = lighting.sunAlt > -2;
  const scale = camera.panoScale;

  let az = 0;
  let yFrac = 0.895;
  let facing: 1 | -1 = 1;
  let moveEnvelope = 0;
  let sniffAmt = 0.6;
  let alpha = 1;

  if (prefersReducedMotion) {
    az = isDaytime ? 198 : 250;
    yFrac = 0.895;
    facing = isDaytime ? 1 : -1;
    moveEnvelope = 0;
    sniffAmt = 0.5;
    alpha = 1;
  } else {
    const cycleSec = 23;
    const activeSec = 18;
    const cycleIdx = Math.floor(animTime / cycleSec);
    const cycleT = animTime % cycleSec;
    if (cycleT >= activeSec) {
      return null;
    }

    const zoneIdx = cycleIdx % 2;
    const dirForward = Math.floor(cycleIdx / 2) % 2 === 0;
    facing = dirForward ? 1 : -1;

    const zones: readonly [number, number][] = isDaytime
      ? [
          [186, 214], // South Meadow
          [332, 358], // North Ranch
        ]
      : [
          [235, 262], // West Downtown grass edge
          [184, 210], // South Meadow
        ];

    const [zMin, zMax] = zones[zoneIdx];
    const startAz = dirForward ? zMin : zMax;
    const endAz = dirForward ? zMax : zMin;
    const patrol = evalWildlifePatrol(cycleT / activeSec);
    az = lerp(startAz, endAz, patrol.progress);
    yFrac = 0.895 + Math.sin(patrol.progress * Math.PI * 2 + zoneIdx * 1.3) * 0.004;
    moveEnvelope = patrol.moveEnvelope;
    sniffAmt = patrol.sniffAmt;
    alpha = smoothstep(0, 0.9, cycleT) * smoothstep(activeSec, activeSec - 0.9, cycleT);
  }

  if (alpha <= 0.02) return null;

  const delta = wrap180(az - viewAz);
  if (Math.abs(delta) > camera.fovDeg * 0.56) return null;

  const x = panoScreenX(delta, camera);
  const y = panoScreenY(yFrac, camera);
  if (y > camera.height + 16 * scale || y < camera.stripTopY) return null;

  const lanternDist = Math.abs(wrap180(az - 166.9));
  const lanternWarmth =
    computeLanternOnFactor(lighting.sunAlt) * Math.exp(-(lanternDist * lanternDist) / (2 * 14 * 14));

  if (isDaytime) {
    drawArmadillo(
      ctx,
      x,
      y,
      scale,
      facing,
      moveEnvelope,
      sniffAmt,
      animTime,
      lighting,
      weather.overcastFactor,
      lanternWarmth,
      alpha,
      isHovered
    );
    return {
      name: 'Nine-Banded Armadillo',
      detail: 'Daytime patrol · Sniffing the Breckenridge grass',
      x,
      y: y - 4 * scale,
    };
  }

  drawOpossum(
    ctx,
    x,
    y,
    scale,
    facing,
    moveEnvelope,
    sniffAmt,
    animTime,
    lighting,
    weather.overcastFactor,
    lanternWarmth,
    alpha,
    isHovered
  );
  return {
    name: 'Virginia Opossum',
    detail: 'Nighttime visitor · Midnight Breckenridge patrol',
    x,
    y: y - 4 * scale,
  };
}

// ---------------------------------------------------------------------------
// Weather Effects (Procedural Forked Lightning, Rain, Drizzle & Layered Snow)
// ---------------------------------------------------------------------------

function buildLightningBoltPath(
  bx: number,
  horizonY: number,
  uiScale: number,
  lightningAz: number
): Path2D {
  const rng = seededRand(Math.round(lightningAz * 1000) + 17);
  const startY = horizonY * (0.22 + rng() * 0.12);
  const endY = horizonY * (0.76 + rng() * 0.14);
  const segs = 7;

  const path = new Path2D();
  path.moveTo(bx, startY);
  let cx = bx;
  let cy = startY;

  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const stepJitter = (rng() - 0.5) * 26 * uiScale * (1 - t * 0.25);
    cx += stepJitter;
    cy = lerp(startY, endY, t);
    path.lineTo(cx, cy);

    // Procedural secondary forks from mid-segments
    if (i === 2 || i === 4 || (i === 5 && rng() > 0.45)) {
      const forkDir = rng() > 0.5 ? 1 : -1;
      let fx = cx;
      let fy = cy;
      const forkSegs = 2 + Math.floor(rng() * 2);
      for (let f = 1; f <= forkSegs; f++) {
        fx += forkDir * (6 + rng() * 10) * uiScale;
        fy += (10 + rng() * 14) * uiScale;
        path.lineTo(fx, fy);
      }
      path.moveTo(cx, cy);
    }
  }

  return path;
}

/**
 * Renders procedural storm lightning (zero `shadowBlur`, double-pass wide glow
 * + white core) and area-scaled, crosswind-oriented precipitation.
 */
export function drawWeatherEffects(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  viewAz: number,
  lighting: SkyLighting,
  animTime: number,
  weather: ResolvedSkyWeather,
  lightningPulse: number,
  lightningAz: number,
  prefersReducedMotion: boolean
): void {
  const { width, height, horizonY, uiScale, fovDeg } = camera;

  // 1. Seeded procedural forked storm lightning from cloud base (no ctx.shadowBlur)
  if (weather.isThunderstorm && lightningPulse > 0.08 && !prefersReducedMotion) {
    const dAz = wrap180(lightningAz - viewAz);
    if (Math.abs(dAz) < fovDeg * 0.6) {
      const bx = panoScreenX(dAz, camera);
      const boltPath = buildLightningBoltPath(bx, horizonY, uiScale, lightningAz);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Pass 1: wide outer atmospheric glow stroke
      ctx.strokeStyle = `rgba(156, 198, 255, ${(lightningPulse * 0.34).toFixed(3)})`;
      ctx.lineWidth = 6.5 * uiScale;
      ctx.stroke(boltPath);

      // Pass 2: bright electric white core stroke
      ctx.strokeStyle = `rgba(242, 248, 255, ${(lightningPulse * 0.92).toFixed(3)})`;
      ctx.lineWidth = 1.7 * uiScale;
      ctx.stroke(boltPath);

      ctx.restore();
    }
  }

  if (weather.precipKind === 'none') return;

  const t = prefersReducedMotion ? 0 : animTime;
  const isSnow = weather.precipKind === 'snow';
  const area = width * height;
  const count =
    weather.precipKind === 'heavy-rain'
      ? clamp(Math.round(area / 6500), 65, 260)
      : weather.precipKind === 'rain'
        ? clamp(Math.round(area / 9500), 42, 180)
        : weather.precipKind === 'snow'
          ? clamp(Math.round(area / 12000), 32, 140)
          : clamp(Math.round(area / 16000), 24, 100);

  const heightScale = height / 540;
  const speedY =
    (isSnow
      ? 44
      : weather.precipKind === 'heavy-rain'
        ? 680
        : weather.precipKind === 'rain'
          ? 520
          : 360) * heightScale;

  // Apparent crosswind slant reverses naturally when panning 180°
  const windSlant =
    Math.sin(((weather.windDirectionDeg - viewAz) * Math.PI) / 180) *
    clamp(weather.windSpeedMph * 0.018, 0.08, 0.52);

  const streakLen =
    (isSnow
      ? 3
      : weather.precipKind === 'heavy-rain'
        ? 22
        : weather.precipKind === 'rain'
          ? 16
          : 10) * uiScale;

  const rainRgb: RGB = lerpRgb(
    lerpRgb([175, 195, 224], [242, 206, 178], lighting.goldenFactor),
    [226, 236, 248],
    lighting.dayFactor
  );
  const baseAlpha =
    (weather.precipKind === 'heavy-rain'
      ? 0.42
      : weather.precipKind === 'rain'
        ? 0.34
        : weather.precipKind === 'snow'
          ? 0.58
          : 0.25) * (prefersReducedMotion ? 0.65 : 1);

  ctx.save();
  if (isSnow) {
    const padX = 36 * uiScale;
    const padY = 24 * uiScale;
    const wrapW = width + padX * 2;
    const wrapH = height + padY * 2;

    // Two batched opacity passes (far/soft layer 0, near/bright layer 1)
    for (let layer = 0; layer < 2; layer++) {
      const layerAlpha = layer === 0 ? baseAlpha * 0.56 : baseAlpha;
      const speedMul = layer === 0 ? 0.78 : 1.04;
      ctx.fillStyle = rgbStr(rainRgb, layerAlpha);
      ctx.beginPath();
      for (let i = layer; i < count; i += 2) {
        const seedX = (i * 73.17) % 1;
        const seedY = (i * 37.91) % 1;
        const drift = Math.sin(t * 1.4 + i) * 14 * uiScale - t * speedY * speedMul * windSlant;
        const x = (((seedX * wrapW + drift) % wrapW) + wrapW) % wrapW - padX;
        const y = ((seedY * wrapH + t * speedY * speedMul * (0.88 + (i % 3) * 0.10)) % wrapH) - padY;
        const r =
          (layer === 0 ? 1.15 + (i % 3) * 0.25 : 1.75 + (i % 3) * 0.35) * uiScale;
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  } else {
    const padX = 72 * uiScale;
    const padY = 44 * uiScale;
    const wrapW = width + padX * 2;
    const wrapH = height + padY * 2;

    ctx.lineCap = 'round';
    ctx.lineWidth = (weather.precipKind === 'heavy-rain' ? 1.25 : 1.0) * uiScale;
    ctx.strokeStyle = rgbStr(rainRgb, baseAlpha);
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const seedX = (i * 61.37) % 1;
      const seedY = (i * 29.73) % 1;
      const depthScale = 0.78 + (i % 4) * 0.14;
      const fall = t * speedY * depthScale;
      const y = ((seedY * wrapH + fall) % wrapH) - padY;
      const x = (((seedX * wrapW - fall * windSlant) % wrapW) + wrapW) % wrapW - padX;
      const len = streakLen * depthScale;
      ctx.moveTo(x, y);
      ctx.lineTo(x - len * windSlant, y + len);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Seam Atmosphere, Fencepost Oil Lantern & Living Foreground Bluestem Grass
// ---------------------------------------------------------------------------

/**
 * Renders horizon seam mist at inter-cardinal transitions, the weathered
 * South Meadow fencepost oil lantern structure, wind-coupled tapered bluestem
 * foreground grass, and a subtle architectural window depth vignette.
 */
export function drawSeamAtmosphereAndLivingForeground(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  viewAz: number,
  lighting: SkyLighting,
  animTime: number,
  prefersReducedMotion: boolean,
  weather: ResolvedSkyWeather = DEFAULT_SKY_WEATHER
): void {
  const { width, height, horizonY, panoScale } = camera;
  ctx.save();

  // 1. Continuous horizon-hugging atmospheric mist at inter-cardinal seams (45°, 135°, 225°, 315°)
  const seamMistColor = blendContinuousRgb(
    [204, 218, 226],
    [206, 152, 126],
    [18, 28, 48],
    [176, 186, 198],
    [22, 30, 46],
    lighting,
    weather.overcastFactor
  );
  const seamMistAlpha =
    lerp(0.20, 0.22, lighting.goldenFactor) + weather.overcastFactor * 0.06;
  const seamHalfW = Math.max(52 * panoScale, 12.0 * camera.pxPerDeg);

  for (const seamAz of [45, 135, 225, 315]) {
    const dAz = wrap180(seamAz - viewAz);
    if (Math.abs(dAz) > camera.fovDeg * 0.62) continue;
    const sx = panoScreenX(dAz, camera);
    const bandTop = horizonY - 14 * panoScale;
    const bandH = Math.max(24 * panoScale, (height - horizonY) * 0.48);

    ctx.save();
    ctx.translate(sx, bandTop + bandH * 0.45);
    ctx.scale(1, (bandH * 0.58) / seamHalfW);
    const mg = ctx.createRadialGradient(0, 0, seamHalfW * 0.08, 0, 0, seamHalfW);
    mg.addColorStop(0, rgbStr(seamMistColor, seamMistAlpha));
    mg.addColorStop(0.5, rgbStr(seamMistColor, seamMistAlpha * 0.42));
    mg.addColorStop(1, rgbStr(seamMistColor, 0));
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(0, 0, seamHalfW, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 2. Vintage West Texas wooden-post oil lantern beside Theo & Scout (az 166.9°)
  // Exact same `camera.panoScale` as its warm glass/flame glow in `drawBreckenridgeNightLights`
  {
    const lanternAz = 166.9;
    const lDelta = wrap180(lanternAz - viewAz);
    if (Math.abs(lDelta) <= camera.fovDeg * 0.56) {
      const ls = panoScale;
      const lx = panoScreenX(lDelta, camera);
      const ly = panoScreenY(0.772, camera);
      const postBaseY = panoScreenY(0.905, camera);
      const hookX = lx - 4.5 * ls;

      const ironRgb = blendContinuousRgb(
        [54, 48, 42],
        [46, 34, 28],
        [20, 24, 34],
        [48, 46, 46],
        [18, 22, 32],
        lighting,
        weather.overcastFactor
      );
      const postRgb = blendContinuousRgb(
        [104, 82, 62],
        [78, 56, 42],
        [30, 26, 24],
        [84, 72, 60],
        [26, 24, 24],
        lighting,
        weather.overcastFactor
      );
      const ironAlpha = lerp(0.88, 0.92, clamp01(lighting.nightFactor + lighting.goldenFactor));
      const postAlpha = lerp(0.90, 0.92, clamp01(lighting.nightFactor + lighting.goldenFactor));
      const ironCol = rgbStr(ironRgb, ironAlpha);
      const postCol = rgbStr(postRgb, postAlpha);

      // Slender weathered cedar lantern post + wrought-iron shepherd's hook
      ctx.strokeStyle = postCol;
      ctx.lineWidth = 2.6 * ls;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hookX, postBaseY);
      ctx.lineTo(hookX, ly - 10 * ls);
      ctx.stroke();

      ctx.strokeStyle = ironCol;
      ctx.lineWidth = 1.45 * ls;
      ctx.beginPath();
      ctx.moveTo(hookX, ly - 10 * ls);
      ctx.quadraticCurveTo(hookX + 2.5 * ls, ly - 15 * ls, lx, ly - 9.5 * ls);
      ctx.lineTo(lx, ly - 5.5 * ls);
      ctx.stroke();

      // Lantern hood & cap
      ctx.fillStyle = ironCol;
      ctx.beginPath();
      ctx.moveTo(lx - 4.2 * ls, ly - 4.2 * ls);
      ctx.lineTo(lx, ly - 7.2 * ls);
      ctx.lineTo(lx + 4.2 * ls, ly - 4.2 * ls);
      ctx.closePath();
      ctx.fill();

      // Glass chimney globe aligned to `computeLanternOnFactor` (`smoothstep(3.5, -4.5, sunAlt)`)
      const lampOn = computeLanternOnFactor(lighting.sunAlt);
      const dayGlassRgb = lerpRgb([232, 238, 242], [198, 206, 214], weather.overcastFactor * 0.6);
      const glassRgb = lerpRgb(dayGlassRgb, [255, 224, 142], lampOn);
      const glassAlpha = lerp(0.52, 0.97, lampOn);
      ctx.fillStyle = rgbStr(glassRgb, glassAlpha);
      ctx.beginPath();
      ctx.roundRect(lx - 2.9 * ls, ly - 4.0 * ls, 5.8 * ls, 7.6 * ls, 2.2 * ls);
      ctx.fill();

      // Lantern brass oil reservoir base & side guards
      ctx.fillStyle = ironCol;
      ctx.beginPath();
      ctx.roundRect(lx - 3.8 * ls, ly + 3.4 * ls, 7.6 * ls, 2.6 * ls, 1.1 * ls);
      ctx.fill();
      ctx.strokeStyle = ironCol;
      ctx.lineWidth = 0.85 * ls;
      ctx.beginPath();
      ctx.moveTo(lx - 3.3 * ls, ly - 4.0 * ls);
      ctx.lineTo(lx - 3.3 * ls, ly + 3.6 * ls);
      ctx.moveTo(lx + 3.3 * ls, ly - 4.0 * ls);
      ctx.lineTo(lx + 3.3 * ls, ly + 3.6 * ls);
      ctx.stroke();
    }
  }

  // 3. Asymmetric painterly West Texas bluestem foreground grass along bottom edge
  // Wind-coupled sway, scaled by camera width & panoScale, tapered blades batched by color
  {
    const dayGrass: readonly RGB[] = [
      [148, 126, 68],
      [102, 100, 56],
      [72, 74, 44],
    ];
    const goldGrass: readonly RGB[] = [
      [126, 86, 44],
      [92, 62, 34],
      [64, 48, 28],
    ];
    const nightGrass: readonly RGB[] = [
      [14, 21, 34],
      [20, 29, 44],
      [10, 16, 26],
    ];
    const overcastDayGrass: readonly RGB[] = [
      [112, 106, 72],
      [82, 84, 58],
      [58, 62, 44],
    ];
    const overcastNightGrass: readonly RGB[] = [
      [14, 20, 30],
      [18, 26, 38],
      [11, 16, 24],
    ];

    const grassAlpha = lerp(
      lerp(0.52, 0.56, lighting.goldenFactor),
      0.62,
      lighting.nightFactor
    );
    const bladeCount = clamp(Math.round(width / 16), 36, 180);
    const windNorm = clamp01(weather.windSpeedMph / 32);
    const swaySpeed = lerp(1.1, 3.4, windNorm);
    const swayAmp = lerp(2.2, 8.5, windNorm) * panoScale;
    const crossWind = Math.sin(((weather.windDirectionDeg - viewAz) * Math.PI) / 180);
    const windBias = -crossWind * windNorm * 4.5 * panoScale;
    const swayT = prefersReducedMotion ? 0 : animTime * swaySpeed;

    for (let p = 0; p < 3; p++) {
      const col = blendContinuousRgb(
        dayGrass[p],
        goldGrass[p],
        nightGrass[p],
        overcastDayGrass[p],
        overcastNightGrass[p],
        lighting,
        weather.overcastFactor
      );
      ctx.fillStyle = rgbStr(col, grassAlpha);
      ctx.beginPath();

      for (let i = p; i < bladeCount; i += 3) {
        const phase = (i * 19.37) % 1;
        const worldDeg = ((i / bladeCount) * 360 + phase * 8) % 360;
        const dAz = wrap180(worldDeg - viewAz);
        if (Math.abs(dAz) > camera.fovDeg * 0.55) continue;

        const bx = panoScreenX(dAz, camera);
        const inWestCluster = worldDeg >= 260 && worldDeg <= 282;
        const bh = ((inWestCluster ? 16 : 9) + ((i * 7) % (inWestCluster ? 18 : 13))) * panoScale;
        const baseHalfW = ((inWestCluster ? 1.05 : 0.80) + (i % 3) * 0.22) * panoScale;
        const staticLean = ((i % 5) - 2) * (inWestCluster ? 2.1 : 1.4) * panoScale;
        const animLean = prefersReducedMotion ? 0 : Math.sin(swayT + i * 0.85) * swayAmp;
        const lean = animLean + windBias + staticLean;

        const tipX = bx + lean;
        const tipY = height - bh;
        const ctrlX = bx + lean * 0.45;
        const ctrlY = height - bh * 0.55;

        ctx.moveTo(bx - baseHalfW, height + 1);
        ctx.quadraticCurveTo(ctrlX - baseHalfW * 0.35, ctrlY, tipX, tipY);
        ctx.quadraticCurveTo(ctrlX + baseHalfW * 0.35, ctrlY, bx + baseHalfW, height + 1);
        ctx.closePath();
      }
      ctx.fill();
    }
  }

  // 3B. Golden-hour floating sunlit dust motes drifting across sunlit lower sky/meadow
  if (lighting.goldenFactor > 0.15 && !prefersReducedMotion) {
    const goldenEnv = smoothstep(0.15, 0.45, lighting.goldenFactor) * (1 - weather.overcastFactor * 0.65);
    if (goldenEnv > 0.02) {
      const uiS = camera.uiScale;
      const moteCount = 14;
      const bandTop = Math.max(0, horizonY - 34 * panoScale);
      const bandBot = Math.max(bandTop + 20, height - 16 * panoScale);
      for (let i = 0; i < moteCount; i++) {
        const seedX = ((i * 73.13 + 17.3) % 100) / 100;
        const seedY = ((i * 39.71 + 29.1) % 100) / 100;
        const seedR = ((i * 53.97 + 7.7) % 100) / 100;
        const phase = i * 1.37;
        const driftVx = (5.0 + (i % 4) * 2.4) * uiS * (i % 2 === 0 ? 1 : -0.75);
        const mx = (((seedX * width + animTime * driftVx - viewAz * camera.pxPerDeg * 0.85) % width) + width) % width;
        const my =
          lerp(bandTop, bandBot, seedY) +
          Math.sin(animTime * (0.42 + (i % 3) * 0.14) + phase) * 9 * uiS;
        const r = (1.0 + seedR * 1.1) * uiS;
        const twinkle = 0.5 + 0.5 * Math.sin(animTime * (0.95 + (i % 3) * 0.25) + phase * 1.6);
        const moteAlpha = lerp(0.14, 0.34, twinkle) * goldenEnv;

        const bokeh = ctx.createRadialGradient(mx, my, 0, mx, my, r * 2.1);
        bokeh.addColorStop(0, `rgba(255, 240, 194, ${moteAlpha.toFixed(3)})`);
        bokeh.addColorStop(0.5, `rgba(255, 214, 134, ${(moteAlpha * 0.48).toFixed(3)})`);
        bokeh.addColorStop(1, 'rgba(255, 214, 134, 0)');
        ctx.fillStyle = bokeh;
        ctx.beginPath();
        ctx.arc(mx, my, r * 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 4. Ultra-subtle architectural window depth vignette
  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    Math.min(width, height) * 0.36,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72
  );
  vig.addColorStop(0, 'rgba(6, 10, 18, 0)');
  vig.addColorStop(1, 'rgba(6, 10, 18, 0.18)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Bottom Azimuth Compass Strip
// ---------------------------------------------------------------------------

/**
 * Renders the bottom azimuth degree tick & cardinal/intercardinal compass
 * strip scaled cleanly with `camera.uiScale` and soft viewport-edge fades.
 */
export function drawCompassStrip(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  viewAz: number
): void {
  const { width, height, uiScale, fovDeg } = camera;
  const stripTop = height - Math.round(36 * uiScale);
  const stripH = height - stripTop;

  ctx.save();
  const bg = ctx.createLinearGradient(0, stripTop, 0, height);
  bg.addColorStop(0, 'rgba(6, 10, 18, 0)');
  bg.addColorStop(0.55, 'rgba(6, 10, 18, 0.44)');
  bg.addColorStop(1, 'rgba(6, 10, 18, 0.76)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, stripTop, width, stripH);

  ctx.font = `600 ${Math.round(10 * uiScale * 10) / 10}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.lineJoin = 'round';

  const startTick = Math.floor((viewAz - fovDeg * 0.55) / 15) * 15;
  const endTick = viewAz + fovDeg * 0.55;
  const rightSafe = width > 820 ? width - 165 * uiScale : width - 115 * uiScale;
  const fadeMargin = 48 * uiScale;
  const labelY = height - Math.round(10 * uiScale);

  for (let deg = startTick; deg <= endTick; deg += 15) {
    const az = wrap360(deg);
    const delta = deg - viewAz;
    const x = panoScreenX(delta, camera);
    const edgeAlpha =
      smoothstep(0, fadeMargin, x) * smoothstep(width, width - fadeMargin, x);
    if (edgeAlpha <= 0.01) continue;

    const isCardinal45 = az % 45 === 0;
    const isMajor90 = az % 90 === 0;
    const tickAlpha = (isMajor90 ? 0.85 : isCardinal45 ? 0.58 : 0.30) * edgeAlpha;
    const tickH = (isCardinal45 ? 7 : 4) * uiScale;

    ctx.strokeStyle = isMajor90
      ? `rgba(248, 250, 255, ${tickAlpha.toFixed(3)})`
      : isCardinal45
        ? `rgba(235, 242, 255, ${tickAlpha.toFixed(3)})`
        : `rgba(220, 230, 248, ${tickAlpha.toFixed(3)})`;
    ctx.lineWidth = (isMajor90 ? 1.5 : 1.0) * uiScale;
    ctx.beginPath();
    ctx.moveTo(x, height);
    ctx.lineTo(x, height - tickH);
    ctx.stroke();

    if (isCardinal45 && x <= rightSafe) {
      const label = compassFromAzimuth(az);
      ctx.strokeStyle = `rgba(6, 10, 18, ${(0.85 * edgeAlpha).toFixed(3)})`;
      ctx.lineWidth = 2.8 * uiScale;
      ctx.strokeText(label, x, labelY);
      ctx.fillStyle = isMajor90
        ? `rgba(255, 252, 244, ${(0.96 * edgeAlpha).toFixed(3)})`
        : `rgba(228, 236, 250, ${(0.82 * edgeAlpha).toFixed(3)})`;
      ctx.fillText(label, x, labelY);
    }
  }
  ctx.restore();
}
