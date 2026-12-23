import { sunPosition } from '../sky/astro';
import { BRECKENRIDGE_LAT, BRECKENRIDGE_LON } from '../sky/observer';
import { STUDY } from './composition';

export type LightKeyName = 'dawn' | 'noon' | 'afternoon' | 'dusk' | 'night';

export interface Point {
  x: number;
  y: number;
}

export interface PropOffsets {
  stool?: Point;
  chair?: Point;
  mug?: Point;
}

export interface Footprint {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  height: number;
}

export const LIGHT_FIXTURES = {
  dusk: STUDY.time,
  dawn: '2026-09-09T07:42:00-05:00',
  noon: '2026-09-09T13:15:00-05:00',
  afternoon: '2026-09-09T16:45:00-05:00',
  night: '2026-09-09T21:40:00-05:00',
} as const;

export interface LightState {
  time: string;
  sun: { altitude: number; azimuth: number };
  key: LightKeyName;
  sunStrength: number;
  nightWeight: number;
  dawnWeight: number;
  duskWeight: number;
  lampStrength: number;
  moonStrength: number;
  sunFill: string;
  sunOverlay: string;
  sunEdge: string;
  bounceColor: string;
  coolFill: string;
  shadowTint: string;
  depthHaze: string;
  lampColor: string;
  skyStops: readonly [string, string, string, string];
  cloudLight: string;
  cloudShadow: string;
  rimColor: string;
  shadowVector: { dx: number; dy: number };
  floorReach: number;
  floorShear: number;
}

export interface ProjectedWindow {
  quad: Point[];
  mullions: Point[][];
  rails: Point[][];
  wallStrips: Point[][];
  tableBars: Point[][];
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function parseHex(hex: string): RGB {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.slice(0, 6), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function toHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function mixHex(a: string, b: string, t: number): string {
  const ca = parseHex(a);
  const cb = parseHex(b);
  return toHex(lerp(ca.r, cb.r, t), lerp(ca.g, cb.g, t), lerp(ca.b, cb.b, t));
}

function rgba(hex: string, alpha: number): string {
  const { r, g, b } = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1).toFixed(3)})`;
}

export function withAlpha(hex: string, alpha: number): string {
  return rgba(hex, alpha);
}

interface KeyPalette {
  sunFill: string;
  sunOverlay: string;
  sunEdge: string;
  bounceColor: string;
  coolFill: string;
  shadowTint: string;
  depthHaze: string;
  lampColor: string;
  skyStops: readonly [string, string, string, string];
  cloudLight: string;
  cloudShadow: string;
  rimColor: string;
}

const KEY_PALETTES: Record<LightKeyName, KeyPalette> = {
  dawn: {
    sunFill: '#f6c398',
    sunOverlay: '#ffd6aa',
    sunEdge: '#ffd09c',
    bounceColor: '#f2b89b',
    coolFill: '#4d5d82',
    shadowTint: '#3b4260',
    depthHaze: '#6b7796',
    lampColor: '#ffd28e',
    skyStops: ['#6d84b0', '#b797b8', '#f0a99d', '#ffe0ad'],
    cloudLight: '#ffe2b8',
    cloudShadow: '#9e85a8',
    rimColor: '#ffdfb0',
  },
  noon: {
    sunFill: '#ffedd0',
    sunOverlay: '#fff5df',
    sunEdge: '#ffe7be',
    bounceColor: '#f4c694',
    coolFill: '#566480',
    shadowTint: '#464158',
    depthHaze: '#7c788e',
    lampColor: '#ffd28e',
    skyStops: ['#6e96c0', '#8bb0d4', '#b9cee0', '#f4e3c6'],
    cloudLight: '#fff3db',
    cloudShadow: '#8ea2bc',
    rimColor: '#fff0cc',
  },
  afternoon: {
    sunFill: '#ffd28c',
    sunOverlay: '#ffda98',
    sunEdge: '#ffc974',
    bounceColor: '#f5a96c',
    coolFill: '#4f4e68',
    shadowTint: '#3c3148',
    depthHaze: '#695c78',
    lampColor: '#ffcb7a',
    skyStops: ['#828eb0', '#c29aa8', '#f5a980', '#ffdc96'],
    cloudLight: '#ffdb99',
    cloudShadow: '#9c7890',
    rimColor: '#ffd282',
  },
  dusk: {
    sunFill: '#ffb572',
    sunOverlay: '#ffc077',
    sunEdge: '#ffcf7c',
    bounceColor: '#ff9753',
    coolFill: '#423c58',
    shadowTint: '#302238',
    depthHaze: '#5c4b68',
    lampColor: '#ffc26d',
    skyStops: ['#a284aa', '#d98ca1', '#ff967a', '#ffd486'],
    cloudLight: '#ffda89',
    cloudShadow: '#b66e90',
    rimColor: '#ffc86e',
  },
  night: {
    sunFill: '#8ca6d6',
    sunOverlay: '#9db4df',
    sunEdge: '#a2bce6',
    bounceColor: '#6b7aa3',
    coolFill: '#1a2038',
    shadowTint: '#14172a',
    depthHaze: '#242946',
    lampColor: '#ffb862',
    skyStops: ['#12182d', '#1c2440', '#2b3254', '#403d62'],
    cloudLight: '#6879a6',
    cloudShadow: '#1b2038',
    rimColor: '#8ba4d4',
  },
};

function blendPalette(a: KeyPalette, b: KeyPalette, t: number): KeyPalette {
  return {
    sunFill: mixHex(a.sunFill, b.sunFill, t),
    sunOverlay: mixHex(a.sunOverlay, b.sunOverlay, t),
    sunEdge: mixHex(a.sunEdge, b.sunEdge, t),
    bounceColor: mixHex(a.bounceColor, b.bounceColor, t),
    coolFill: mixHex(a.coolFill, b.coolFill, t),
    shadowTint: mixHex(a.shadowTint, b.shadowTint, t),
    depthHaze: mixHex(a.depthHaze, b.depthHaze, t),
    lampColor: mixHex(a.lampColor, b.lampColor, t),
    skyStops: [
      mixHex(a.skyStops[0], b.skyStops[0], t),
      mixHex(a.skyStops[1], b.skyStops[1], t),
      mixHex(a.skyStops[2], b.skyStops[2], t),
      mixHex(a.skyStops[3], b.skyStops[3], t),
    ],
    cloudLight: mixHex(a.cloudLight, b.cloudLight, t),
    cloudShadow: mixHex(a.cloudShadow, b.cloudShadow, t),
    rimColor: mixHex(a.rimColor, b.rimColor, t),
  };
}

function classifyKey(altitude: number, azimuth: number): LightKeyName {
  if (altitude <= -2) return 'night';
  if (azimuth < 140) return 'dawn';
  if (altitude >= 46 && azimuth >= 140 && azimuth <= 220) return 'noon';
  if (altitude < 22 && azimuth > 220) return 'dusk';
  return 'afternoon';
}

function computePalette(altitude: number, azimuth: number): KeyPalette {
  // A low winter sun is still midday when it stands in the south.
  const midday = clamp(1 - Math.abs(azimuth - 180) / 45, 0, 1) * clamp((altitude - 12) / 14, 0, 1);
  const byHeight = paletteByHeight(altitude, azimuth);
  return midday > 0 ? blendPalette(byHeight, KEY_PALETTES.noon, Math.min(1, midday * 1.4)) : byHeight;
}

function paletteByHeight(altitude: number, azimuth: number): KeyPalette {
  const isMorning = azimuth < 180;
  if (altitude <= -8) return KEY_PALETTES.night;
  if (altitude < 2) {
    const t = clamp((altitude + 8) / 10, 0, 1);
    return blendPalette(KEY_PALETTES.night, isMorning ? KEY_PALETTES.dawn : KEY_PALETTES.dusk, t);
  }
  if (altitude < 22) {
    const t = clamp((altitude - 2) / 20, 0, 1);
    const low = isMorning ? KEY_PALETTES.dawn : KEY_PALETTES.dusk;
    const mid = isMorning ? KEY_PALETTES.noon : KEY_PALETTES.afternoon;
    // Stay faithful to the study palette near dusk (~11.5°).
    return isMorning ? blendPalette(low, mid, t * 0.65) : blendPalette(low, mid, Math.pow(t, 2.2) * 0.55);
  }
  if (altitude < 48) {
    const t = clamp((altitude - 22) / 26, 0, 1);
    return isMorning
      ? blendPalette(KEY_PALETTES.dawn, KEY_PALETTES.noon, 0.5 + t * 0.5)
      : blendPalette(KEY_PALETTES.afternoon, KEY_PALETTES.noon, t * 0.7);
  }
  return KEY_PALETTES.noon;
}

// Study dusk baseline values for exact match to Porchlight_2.5D.png.
const DUSK_ALT = sunPosition(new Date(STUDY.time), BRECKENRIDGE_LAT, BRECKENRIDGE_LON).altitude;
const DUSK_AZ = sunPosition(new Date(STUDY.time), BRECKENRIDGE_LAT, BRECKENRIDGE_LON).azimuth;
const DUSK_REACH = 143 / Math.tan((DUSK_ALT * Math.PI) / 180); // ~705 px

export function resolveLight(time: string | Date = STUDY.time): LightState {
  const date = typeof time === 'string' ? new Date(time) : time;
  const iso = typeof time === 'string' ? time : date.toISOString();
  const sun = sunPosition(date, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
  const { altitude, azimuth } = sun;

  const key = classifyKey(altitude, azimuth);
  const palette = computePalette(altitude, azimuth);

  const isMorning = azimuth < 180;
  const sunStrength = altitude <= 0 ? 0 : clamp((altitude + 0.5) / 8, 0, 1);
  const nightWeight = altitude <= -8 ? 1 : altitude >= 6 ? 0 : clamp((6 - altitude) / 14, 0, 1);
  const dawnWeight = isMorning && altitude > -4 && altitude < 28 ? clamp(1 - Math.abs(altitude - 5) / 22, 0, 1) : 0;
  const duskWeight = !isMorning && altitude > -4 && altitude < 24 ? clamp(1 - Math.abs(altitude - 11.5) / 16, 0, 1) : 0;
  const lampStrength =
    altitude <= -6 ? 1 : altitude >= 11.5 ? 0 : clamp((11.5 - altitude) / 17.5, 0, 1);
  const moonStrength = nightWeight > 0 ? clamp((nightWeight - 0.1) / 0.9, 0, 1) * 0.85 : 0;

  // Floor reach driven by actual sun altitude (clamped to keep projection sensible inside room).
  // Calibrated so dusk (~11.46°) equals DUSK_REACH (~705px).
  const clampedAlt = clamp(altitude, 6, 68);
  const rawReach = 143 / Math.tan((clampedAlt * Math.PI) / 180);
  const floorReach = clamp(rawReach, 140, 940);

  // Horizontal shear driven by sun azimuth relative to the west-facing study window (268.8°).
  // At dawn (east ~87°), light enters from a noticeably shifted morning angle so the bars move cleanly.
  const azDelta = azimuth - DUSK_AZ;
  const floorShear = clamp(azDelta * 1.45, -280, 180);

  // Directional shadow offset vector (day: cast away from sun; night: cast away from overhead lamp at (620, 480)).
  let dx: number;
  let dy: number;
  if (nightWeight > 0.7) {
    dx = 0.24;
    dy = 0.22;
  } else {
    const reachRatio = clamp(floorReach / DUSK_REACH, 0.35, 1.35);
    if (isMorning) {
      // Morning light enters steeper/more upright from east-ish angle (distinct shadow shift).
      dx = -0.34 * reachRatio;
      dy = 0.28 * reachRatio;
    } else {
      // Afternoon/dusk casts left-forward shadows toward the camera-left corner.
      const azBias = clamp((azimuth - 200) / 70, 0.2, 1.25);
      dx = -0.92 * reachRatio * azBias;
      dy = 0.22 * reachRatio;
    }
  }

  return {
    time: iso,
    sun,
    key,
    sunStrength,
    nightWeight,
    dawnWeight,
    duskWeight,
    lampStrength,
    moonStrength,
    ...palette,
    shadowVector: { dx, dy },
    floorReach,
    floorShear,
  };
}

export function resolveFixture(name?: string | null): LightState {
  if (!name) return resolveLight(STUDY.time);
  const normalized = name.trim().toLowerCase();
  if (normalized in LIGHT_FIXTURES) {
    return resolveLight(LIGHT_FIXTURES[normalized as LightKeyName]);
  }
  const parsed = new Date(name);
  if (!Number.isNaN(parsed.valueOf())) {
    return resolveLight(parsed);
  }
  return resolveLight(STUDY.time);
}

/**
 * Resolves either live Breckenridge sunlight (`override === 'auto'`) via `sunPosition`
 * or a player-held comfort fixture (`dawn` | `noon` | `afternoon` | `dusk` | `night`).
 */
export function resolveLiveLight(
  now: Date = new Date(),
  override: 'auto' | LightKeyName = 'auto',
): LightState {
  if (override !== 'auto') {
    return resolveFixture(override);
  }
  return resolveLight(now);
}

/** Projects the window quadrilateral, mullions, rails, wall strips, and tabletop bars onto room surfaces. */
export function projectWindow(light: LightState): ProjectedWindow {
  const reach = light.floorReach;
  const shear = light.floorShear;
  const scale = reach / DUSK_REACH;

  // Map a point on the baseline dusk floor projection to the current sun angle.
  // Top-right sill edge stays anchored close to the window wall; far bottom edge travels cleanly.
  const mapFloor = (x: number, y: number): Point => {
    const t = clamp((y - 515) / 414, 0, 1);
    const dy = (scale - 1) * 320 * t;
    const dx = -shear * t + (DUSK_REACH - reach) * t * 0.72;
    return {
      x: x + dx,
      y: Math.min(966, y + dy),
    };
  };

  // Dusk baseline floor quad matches the original floor.ts composition exactly.
  const quad: Point[] = [
    mapFloor(975, 529),
    mapFloor(1419, 562),
    // The far edge shortens with the panes, so a high sun leaves a window, not a slab.
    mapFloor(1560 - DUSK_REACH, 966),
    mapFloor(968 - DUSK_REACH, 902),
  ];

  // Unlit vertical mullion gaps spanning the floor quad (evenly spaced from window jambs).
  const mullions: Point[][] = [
    [mapFloor(1080, 515), mapFloor(1099, 516), mapFloor(429, 929), mapFloor(393, 929)],
    [mapFloor(1196, 525), mapFloor(1221, 530), mapFloor(590, 929), mapFloor(547, 929)],
    [mapFloor(1314, 537), mapFloor(1337, 540), mapFloor(742, 929), mapFloor(695, 929)],
  ];

  // Unlit horizontal transom / sash rail gaps crossing the floor quad.
  const rails: Point[][] = [
    [mapFloor(857, 557), mapFloor(1393, 600), mapFloor(1393, 614), mapFloor(857, 571)],
    [mapFloor(705, 623), mapFloor(1332, 680), mapFloor(1332, 701), mapFloor(705, 644)],
    [mapFloor(464, 726), mapFloor(1229, 800), mapFloor(1229, 828), mapFloor(464, 753)],
  ];

  // Wall light strips projected onto the back/left plaster walls (baseline matches room.ts).
  const wyShift = (1 - scale) * 34;
  const wxShift = -shear * 0.14;
  const shiftWall = (x: number, y: number, factor = 1): Point => ({
    x: x + wxShift * factor,
    y: y + wyShift * factor,
  });

  const wallStrips: Point[][] = [
    [shiftWall(907, 118, 0.2), shiftWall(907, 181, 0.2), shiftWall(817, 256, 1), shiftWall(816, 207, 1)],
    [shiftWall(908, 195, 0.2), shiftWall(908, 265, 0.2), shiftWall(830, 333, 1), shiftWall(831, 270, 1)],
    [shiftWall(907, 282, 0.2), shiftWall(907, 341, 0.2), shiftWall(853, 388, 1), shiftWall(853, 330, 1)],
    [shiftWall(12, 408, 1), shiftWall(107, 327, 0.3), shiftWall(112, 357, 0.3), shiftWall(14, 456, 1)],
  ];

  // Tabletop sunlight bars projected onto the wooden slab (baseline matches table.ts).
  const txShift = (DUSK_REACH - reach) * 0.18 - shear * 0.28;
  const shiftTable = (x: number, y: number): Point => ({
    x: x + txShift,
    y: y + wyShift * 0.35,
  });

  const tableBars: Point[][] = [
    [shiftTable(488, 474), shiftTable(570, 478), shiftTable(255, 642), shiftTable(166, 640)],
    [shiftTable(707, 496), shiftTable(798, 496), shiftTable(427, 704), shiftTable(340, 704)],
    [shiftTable(819, 533), shiftTable(846, 546), shiftTable(591, 696), shiftTable(528, 693)],
  ];

  return { quad, mullions, rails, wallStrips, tableBars };
}

/**
 * Computes a grounded directional cast shadow polygon & ellipse center for any prop.
 * Moving the prop via `offset` immediately shifts both the anchor and cast polygon.
 */
export function projectPropShadow(
  footprint: Footprint,
  light: LightState,
  offset: Point = { x: 0, y: 0 },
): { polygon: Point[]; cx: number; cy: number; rx: number; ry: number; opacity: number } {
  const ox = footprint.cx + offset.x;
  const oy = footprint.cy + offset.y;

  // At night shadows radiate away from the overhead evening kitchen lamp at (620, 480).
  let vx = light.shadowVector.dx;
  let vy = light.shadowVector.dy;
  if (light.nightWeight > 0.7) {
    const lx = ox - 620;
    const ly = oy - 480;
    const len = Math.hypot(lx, ly) || 1;
    vx = (lx / len) * 0.34;
    vy = (ly / len) * 0.16;
  }

  const shiftX = vx * footprint.height;
  const shiftY = vy * footprint.height;
  const endX = ox + shiftX;
  const endY = oy + shiftY;

  // Tangent perpendicular to the shadow direction for an anchored trapezoidal hull.
  const len = Math.hypot(shiftX, shiftY) || 1;
  const nx = -shiftY / len;
  const ny = shiftX / len;

  const startW = footprint.rx * 0.92;
  const endW = footprint.rx * 0.84;

  const polygon: Point[] = [
    { x: ox + nx * startW, y: oy + ny * footprint.ry * 0.7 },
    { x: ox - nx * startW, y: oy - ny * footprint.ry * 0.7 },
    { x: endX - nx * endW, y: endY - ny * footprint.ry * 0.65 },
    { x: endX + nx * endW, y: endY + ny * footprint.ry * 0.65 },
  ];

  const opacity = lerp(0.46, 0.30, light.nightWeight) * lerp(0.75, 1, Math.max(light.sunStrength, light.lampStrength));

  return {
    polygon,
    cx: (ox + endX) * 0.5,
    cy: (oy + endY) * 0.5,
    rx: Math.max(footprint.rx, Math.abs(shiftX) * 0.65 + footprint.rx * 0.6),
    ry: Math.max(footprint.ry, Math.abs(shiftY) * 0.55 + footprint.ry * 0.65),
    opacity,
  };
}

export function pointsToPath(points: readonly Point[]): string {
  if (!points.length) return '';
  return `M${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}` +
    points.slice(1).map((p) => `L${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('') + 'Z';
}
