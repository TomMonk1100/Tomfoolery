import { SCENE_VIEW_CENTERS, type SceneViewId } from './landmarks';

export const WINDOW_CENTERS = SCENE_VIEW_CENTERS;
export type TravelMode = 'stay' | 'wander' | 'day';
export const WANDER_DWELL_MS = 20 * 60_000;
const WANDER_ORDER: readonly SceneViewId[] = ['ranch', 'homestead', 'town', 'bridge-study'];

function offset(from: number, to: number) {
  return ((to - from + 180) % 360 + 360) % 360 - 180;
}

export function windowForAzimuth(az: number): SceneViewId {
  const ids = Object.keys(WINDOW_CENTERS) as SceneViewId[];
  const distance = (id: SceneViewId) => Math.abs(offset(WINDOW_CENTERS[id], az));
  return ids.reduce((a, b) => distance(a) <= distance(b) ? a : b);
}

export function clampWindowYaw(id: SceneViewId, yaw: number, hFovDeg: number) {
  const center = WINDOW_CENTERS[id];
  const limit = Math.max(0, 90 - hFovDeg / 2 - 0.25);
  const delta = Math.min(limit, Math.max(-limit, offset(center, yaw)));
  return (center + delta + 360) % 360;
}

// Solar altitude makes the evening handoffs follow the seasons in Breckenridge.
export function scheduledWindow(mode: TravelMode, elapsedMs: number, sunAltDeg: number,
  hour24: number, current: SceneViewId): SceneViewId {
  if (mode === 'stay') return current;
  if (mode === 'wander') {
    if (elapsedMs < WANDER_DWELL_MS) return current;
    return WANDER_ORDER[(WANDER_ORDER.indexOf(current) + 1) % WANDER_ORDER.length];
  }
  if (hour24 < 12) return sunAltDeg < -6 ? 'ranch' : sunAltDeg < 18 ? 'homestead' : 'town';
  if (sunAltDeg < -15) return 'ranch';
  if (sunAltDeg < -3) return 'town';
  if (sunAltDeg < 14) return 'bridge-study';
  return 'town';
}

// The canvas, shader and interactive details share one undistorted cover crop.
// Favor the lower part of the painting on ultrawide screens to keep the porch
// steps and the base of the bank visible.
export function paintingFrame(width: number, height: number, viewId?: SceneViewId) {
  const w = Math.max(width, height * 16 / 9);
  const h = w * 9 / 16;
  // Keep the bank, rooftop B and the 200 block shops in the portrait crop of Walker Street.
  if (viewId === 'town') return { x: (width - w) * .87, y: (height - h) * .45, w, h };
  return { x: (width - w) / 2, y: (height - h) * .63, w, h };
}

/** The painting on the stage, in CSS pixels, and how much of it shows. */
export interface Painting {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly opacity: number;
}

/** Looking up slides the painting down the stage and fades it out. */
export function lookedUpFrom(frame: Omit<Painting, 'opacity'>, height: number, lookUp: number): Painting {
  return {
    ...frame,
    y: frame.y + lookUp * height * 0.48,
    opacity: Math.max(0, 1 - Math.max(0, (lookUp - 0.15) / 0.75)),
  };
}
