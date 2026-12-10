/**
 * Isotropic 1:1 Panorama Camera, Skyline Headroom Guard, Sky Projection,
 * and HUD Exclusion Box Helpers for the Breckenridge 360° Sky Window.
 */

import {
  PANO_DEFAULT_H,
  PANO_DEFAULT_W,
  PANO_HORIZON_FRAC,
  clamp,
  lerp,
  smoothstep,
  wrap180,
  wrap360,
  type LabelBox,
  type SkyCameraMetrics,
} from './types';

const PANO_PX_PER_DEG_PER_H = PANO_DEFAULT_W / 360 / PANO_DEFAULT_H;
const BURCH_TOP_FRAC = 0.048;

/**
 * Computes isotropic 1:1 panorama and sky dome camera metrics with adaptive
 * aspect framing, skyline headroom safety clamping, and optical zoom.
 */
export function computeSkyCamera(
  width: number,
  height: number,
  dpr: number,
  zoom = 1
): SkyCameraMetrics {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const safeZoom = clamp(Number.isFinite(zoom) ? zoom : 1, 0.85, 1.85);
  const aspect = w / h;

  const baseHorizonRatio =
    aspect < 1.0
      ? lerp(0.71, 0.635, smoothstep(0.55, 1.0, aspect))
      : lerp(0.635, 0.608, smoothstep(1.75, 3.0, aspect));

  const bottomCropFrac = lerp(0.0, 0.055, smoothstep(1.85, 3.1, aspect));
  const visibleBottomFrac = 1 - PANO_HORIZON_FRAC - bottomCropFrac;

  let horizonY = h * baseHorizonRatio;
  let baseStripDrawH = (h - horizonY) / visibleBottomFrac;

  // Skyline headroom safety clamp at base zoom = 1 so the Burch Hotel spire stays visible
  const topClearance = Math.max(h * 0.075, Math.min(44, h * 0.14));
  const burchTopY = horizonY - (PANO_HORIZON_FRAC - BURCH_TOP_FRAC) * baseStripDrawH;
  if (burchTopY < topClearance) {
    const maxSafeH = (h - topClearance) / (1 - BURCH_TOP_FRAC);
    baseStripDrawH = Math.min(baseStripDrawH, maxSafeH);
    horizonY = Math.min(
      h * 0.72,
      topClearance + (PANO_HORIZON_FRAC - BURCH_TOP_FRAC) * baseStripDrawH
    );
    if (horizonY + (1 - PANO_HORIZON_FRAC) * baseStripDrawH < h) {
      baseStripDrawH = (h - horizonY) / (1 - PANO_HORIZON_FRAC);
    }
  }

  // Apply optical zoom isotropically around the horizon
  let stripDrawH = baseStripDrawH * safeZoom;
  const minStripDrawHForBottom = (h - horizonY) / (1 - PANO_HORIZON_FRAC);
  if (stripDrawH < minStripDrawHForBottom) {
    stripDrawH = minStripDrawHForBottom;
  }

  let pxPerDeg = stripDrawH * PANO_PX_PER_DEG_PER_H;
  let fovDeg = w / pxPerDeg;

  // Extreme ribbon / narrow-portrait FOV guards preserving 1:1 square pixels and full bottom fill
  if (fovDeg > 172) {
    fovDeg = 172;
    pxPerDeg = w / fovDeg;
    stripDrawH = pxPerDeg / PANO_PX_PER_DEG_PER_H;
  } else if (fovDeg < 26) {
    fovDeg = 26;
    pxPerDeg = w / fovDeg;
    stripDrawH = pxPerDeg / PANO_PX_PER_DEG_PER_H;
  }

  const bottomExtent = stripDrawH * (1 - PANO_HORIZON_FRAC);
  if (horizonY + bottomExtent < h) {
    horizonY = h - bottomExtent;
  }

  const stripTopY = horizonY - PANO_HORIZON_FRAC * stripDrawH;
  const finalHorizonRatio = horizonY / h;
  const usableSky = Math.max(40, (horizonY - 26) * safeZoom);
  const uiScale = clamp(Math.min(w / 760, h / 460), 0.88, 1.85);
  const panoScale = Math.max(0.65, stripDrawH / 360);

  return {
    width: w,
    height: h,
    dpr,
    aspect,
    zoom: safeZoom,
    horizonRatio: finalHorizonRatio,
    horizonY,
    usableSky,
    stripTopY,
    stripDrawH,
    pxPerDeg,
    fovDeg,
    uiScale,
    panoScale,
  };
}

/**
 * Projects sky altitude (degrees above horizon) to canvas Y pixels.
 */
export function projectAltY(altDeg: number, camera: SkyCameraMetrics): number {
  if (altDeg <= 0) {
    return camera.horizonY - (altDeg / 90) * camera.usableSky;
  }
  const norm = Math.min(1, altDeg / 90);
  return camera.horizonY - Math.pow(norm, 0.78) * camera.usableSky;
}

/**
 * Projects an azimuth/altitude sky coordinate to screen (x, y) and wrapped deltaAz.
 */
export function projectSkyPoint(
  az: number,
  alt: number,
  viewAz: number,
  camera: SkyCameraMetrics
): { x: number; y: number; deltaAz: number } {
  const deltaAz = wrap180(az - viewAz);
  const x = camera.width * 0.5 + deltaAz * camera.pxPerDeg;
  const y = projectAltY(alt, camera);
  return { x, y, deltaAz };
}

/**
 * Vertical pixel clearance above the horizon occupied by skyline landmarks at `azDeg`,
 * scaled strictly proportionally to `camera.stripDrawH`.
 */
export function skylineClearancePx(azDeg: number, camera: SkyCameraMetrics): number {
  const az = wrap360(azDeg);
  // Burch Hotel tower + neon B sign (236°-264°)
  if (az >= 236 && az <= 264) return camera.stripDrawH * 0.64;
  // Stephens County Courthouse & downtown roofs (264°-281°)
  if (az > 264 && az < 281) return camera.stripDrawH * 0.40;
  // Oil Derrick & Breckenridge Water Tower (281°-312°)
  if (az >= 281 && az <= 312) return camera.stripDrawH * 0.52;
  // North Ranch Barn & Windmill (352°-18°)
  if (az >= 352 || az <= 18) return camera.stripDrawH * 0.27;
  // South Oak Meadow live-oak canopy (184°-218°)
  if (az >= 184 && az <= 218) return camera.stripDrawH * 0.24;
  return camera.stripDrawH * 0.12;
}

/**
 * Builds screen-space exclusion boxes for the top-left and top-right HUD chrome
 * so sky labels never collide with overlay controls or status pills.
 */
export function buildHudOccupiedBoxes(camera: SkyCameraMetrics, isExpanded: boolean): LabelBox[] {
  return [
    {
      x1: 0,
      y1: 0,
      x2: Math.min(camera.width * 0.48, 224 * camera.uiScale),
      y2: Math.round(74 * camera.uiScale),
    },
    {
      x1: Math.max(0, camera.width - (isExpanded ? 260 : 205) * camera.uiScale),
      y1: 0,
      x2: camera.width,
      y2: Math.round(52 * camera.uiScale),
    },
  ];
}
