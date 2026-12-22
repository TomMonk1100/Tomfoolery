/**
 * Continuous 24-Hour oklch() Solar Engine for Breckenridge, TX (32.76° N, 98.90° W).
 *
 * Computes real solar altitude/azimuth from src/scripts/sky/astro.ts, derives
 * directional raking shadow & sunbeam geometry, interpolates continuous oklch()
 * color tokens across two guaranteed-WCAG-AA regimes (Light/Twilight vs Dark Sky),
 * and verifies contrast mathematically via OKLCH -> OKLab -> linear sRGB luminance.
 */
import type { ResolvedSkyTheme } from './atmosphere';
import { sunPosition } from './sky/astro';

import { BRECKENRIDGE_LAT, BRECKENRIDGE_LON, BRECKENRIDGE_TZ } from './sky/observer';

export interface SolarState {
  altitude: number;
  azimuth: number;
  resolved: ResolvedSkyTheme;
  phaseLabel: string;
  shadowX: number;
  shadowY: number;
  shadowBlur: number;
  beamAngle: number;
  beamOpacity: number;
  isPreviewOverride: boolean;
}

export interface SolarPalette {
  canvas: string;
  surface: string;
  surface2: string;
  ink: string;
  muted: string;
  faint: string;
  line: string;
  accent: string;
  accentMid: string;
  accent2: string;
  accentInk: string;
  goldInk: string;
  mossInk: string;
  signalInk: string;
  glassNavBg: string;
  themeColorHex: string;
}

interface OklchColor {
  l: number;
  c: number;
  h: number;
  a?: number;
}

interface PaletteSpec {
  canvas: OklchColor;
  surface: OklchColor;
  surface2: OklchColor;
  ink: OklchColor;
  muted: OklchColor;
  faint: OklchColor;
  line: OklchColor;
  accent: OklchColor;
  accentMid: OklchColor;
  accent2: OklchColor;
  accentInk: OklchColor;
  goldInk: OklchColor;
  mossInk: OklchColor;
  signalInk: OklchColor;
  glassNavBg: OklchColor;
}

const CANONICAL_FORCED_GEOMETRY: Record<ResolvedSkyTheme, { altitude: number; azimuth: number }> = {
  paper: { altitude: 44, azimuth: 152 },
  golden: { altitude: 5, azimuth: 256 },
  night: { altitude: -28, azimuth: 340 },
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function normalizeAzimuth(az: number): number {
  const mod = az % 360;
  return mod < 0 ? mod + 360 : mod;
}

/** Blend through OKLab, so warm dawn and blue noon meet in pale light instead of passing through green. */
function lerpOklch(a: OklchColor, b: OklchColor, t: number): OklchColor {
  const rad = Math.PI / 180;
  const labA = lerp(a.c * Math.cos(a.h * rad), b.c * Math.cos(b.h * rad), t);
  const labB = lerp(a.c * Math.sin(a.h * rad), b.c * Math.sin(b.h * rad), t);
  const hasAlpha = a.a !== undefined || b.a !== undefined;
  return {
    l: lerp(a.l, b.l, t),
    c: Math.hypot(labA, labB),
    h: normalizeAzimuth(Math.atan2(labB, labA) / rad),
    ...(hasAlpha ? { a: lerp(a.a ?? 1, b.a ?? 1, t) } : {}),
  };
}

function formatOklch(color: OklchColor): string {
  const l = roundTo(clamp01(color.l), 4);
  const c = roundTo(Math.max(0, color.c), 4);
  const h = roundTo(normalizeAzimuth(color.h), 2);
  if (color.a !== undefined && color.a < 1) {
    return `oklch(${l} ${c} ${h} / ${roundTo(clamp01(color.a), 3)})`;
  }
  return `oklch(${l} ${c} ${h})`;
}

function parseOklch(oklchStr: string): OklchColor {
  const match = oklchStr
    .trim()
    .match(/^oklch\(\s*([^\s/]+)\s+([^\s/]+)\s+([^\s/)]+)(?:\s*\/\s*([^\s)]+))?\s*\)$/i);
  if (!match) {
    throw new Error(`Invalid oklch() color string: "${oklchStr}"`);
  }

  const parseChannel = (raw: string, percentScale: number): number => {
    const trimmed = raw.trim();
    if (trimmed.endsWith('%')) {
      return (parseFloat(trimmed.slice(0, -1)) / 100) * percentScale;
    }
    return parseFloat(trimmed);
  };

  const l = parseChannel(match[1], 1);
  const c = parseChannel(match[2], 0.4);
  const hRaw = match[3].trim().replace(/deg$/i, '');
  const h = parseFloat(hRaw);
  const a = match[4] !== undefined ? parseChannel(match[4], 1) : undefined;

  if (!Number.isFinite(l) || !Number.isFinite(c) || !Number.isFinite(h)) {
    throw new Error(`Non-finite oklch() component in: "${oklchStr}"`);
  }
  return { l, c, h, ...(a !== undefined && Number.isFinite(a) ? { a } : {}) };
}

function oklchToLinearSrgb(color: OklchColor): [number, number, number] {
  const rad = (color.h * Math.PI) / 180;
  const a = color.c * Math.cos(rad);
  const b = color.c * Math.sin(rad);

  const l_ = color.l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = color.l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = color.l - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const rLin = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const gLin = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bLin = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

  return [clamp01(rLin), clamp01(gLin), clamp01(bLin)];
}

function linearSrgbToHex(rLin: number, gLin: number, bLin: number): string {
  const toByte = (v: number): string => {
    const c = clamp01(v);
    const srgb = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
    return Math.round(clamp01(srgb) * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${toByte(rLin)}${toByte(gLin)}${toByte(bLin)}`;
}

export function oklchToRelativeLuminance(oklchStr: string): number {
  const parsed = parseOklch(oklchStr);
  const [r, g, b] = oklchToLinearSrgb(parsed);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatioOklch(fgOklch: string, bgOklch: string): number {
  const l1 = oklchToRelativeLuminance(fgOklch);
  const l2 = oklchToRelativeLuminance(bgOklch);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function resolvePhaseLabel(altitude: number, azimuth: number): string {
  if (altitude < -12) return 'Bortle-3 Dark Sky';
  if (altitude < -4) return 'Astronomical Twilight';
  if (altitude <= 12) {
    return azimuth < 180 ? 'Limestone Dawn' : 'Terracotta Dusk';
  }
  const distFromMeridian = Math.abs((((azimuth - 180) % 360) + 540) % 360 - 180);
  if (altitude >= 38 || (altitude >= 25 && distFromMeridian <= 24)) return 'West Texas Noon';
  return azimuth < 180 ? 'Morning Paper' : 'Late Afternoon';
}

export function computeSolarState(
  date: Date = new Date(),
  options?: { forcedTheme?: ResolvedSkyTheme; isPreviewOverride?: boolean }
): SolarState {
  const isPreviewOverride = Boolean(options?.isPreviewOverride);
  const forcedTheme = options?.forcedTheme;

  let altitude: number;
  let azimuth: number;
  let resolved: ResolvedSkyTheme;

  if (forcedTheme) {
    const canonical = CANONICAL_FORCED_GEOMETRY[forcedTheme];
    altitude = canonical.altitude;
    azimuth = canonical.azimuth;
    resolved = forcedTheme;
  } else {
    const pos = sunPosition(date, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    altitude = pos.altitude;
    azimuth = normalizeAzimuth(pos.azimuth);
    resolved = altitude < -4 ? 'night' : altitude <= 10 ? 'golden' : 'paper';
  }

  const phaseLabel = resolvePhaseLabel(altitude, azimuth);
  const azRad = (azimuth * Math.PI) / 180;
  const sinAz = Math.sin(azRad);

  const clampedAlt = clamp(altitude, -30, 80);
  const lowSunFactor = 1 - Math.max(0, clampedAlt) / 95;

  const shadowX = roundTo(clamp(-sinAz * (6 + 14 * lowSunFactor), -20, 20), 2);
  const shadowY = roundTo(
    altitude >= 0
      ? lerp(24, 8, clamp01(altitude / 75))
      : lerp(24, 14, clamp01(-altitude / 28)),
    2
  );
  const shadowBlur = roundTo(
    clamp(
      altitude >= 0
        ? lerp(28, 16, clamp01(altitude / 70))
        : lerp(28, 32, clamp01(-altitude / 28)),
      14,
      32
    ),
    2
  );

  const beamAngle = roundTo(clamp(-sinAz * 38, -40, 40), 2);

  let beamOpacity: number;
  if (altitude <= -12) {
    beamOpacity = 0.04;
  } else if (altitude < -4) {
    beamOpacity = lerp(0.04, 0.18, (altitude + 12) / 8);
  } else if (altitude <= 10) {
    beamOpacity = 0.18 + 0.20 * Math.sin(((altitude + 4) / 14) * Math.PI);
  } else {
    beamOpacity = lerp(0.18, 0.12, clamp01((altitude - 10) / 50));
  }
  beamOpacity = roundTo(clamp(beamOpacity, 0.04, 0.38), 3);

  return {
    altitude: roundTo(altitude, 2),
    azimuth: roundTo(azimuth, 2),
    resolved,
    phaseLabel,
    shadowX,
    shadowY,
    shadowBlur,
    beamAngle,
    beamOpacity,
    isPreviewOverride,
  };
}

// --- Daylight anchors: the page is painted in the colour of the Breckenridge sky ---
// Rose at the horizon, peach at golden hour, clear blue once the sun is well up.
const LIGHT_DAWN_DUSK_ANCHOR: PaletteSpec = {
  canvas: { l: 0.86, c: 0.062, h: 18 },
  surface: { l: 0.958, c: 0.022, h: 32 },
  surface2: { l: 0.905, c: 0.044, h: 24 },
  ink: { l: 0.25, c: 0.085, h: 312 },
  muted: { l: 0.4, c: 0.085, h: 328 },
  faint: { l: 0.56, c: 0.07, h: 340 },
  line: { l: 0.78, c: 0.07, h: 14 },
  accent: { l: 0.53, c: 0.185, h: 27 },
  accentMid: { l: 0.76, c: 0.15, h: 66 },
  accent2: { l: 0.44, c: 0.095, h: 164 },
  accentInk: { l: 0.42, c: 0.15, h: 24 },
  goldInk: { l: 0.41, c: 0.1, h: 56 },
  mossInk: { l: 0.38, c: 0.08, h: 166 },
  signalInk: { l: 0.39, c: 0.09, h: 158 },
  glassNavBg: { l: 0.86, c: 0.062, h: 18, a: 0.94 },
};

const LIGHT_GOLDEN_ANCHOR: PaletteSpec = {
  canvas: { l: 0.918, c: 0.05, h: 62 },
  surface: { l: 0.982, c: 0.016, h: 74 },
  surface2: { l: 0.945, c: 0.036, h: 66 },
  ink: { l: 0.26, c: 0.08, h: 320 },
  muted: { l: 0.43, c: 0.075, h: 340 },
  faint: { l: 0.58, c: 0.06, h: 350 },
  line: { l: 0.84, c: 0.062, h: 56 },
  accent: { l: 0.55, c: 0.185, h: 29 },
  accentMid: { l: 0.78, c: 0.155, h: 72 },
  accent2: { l: 0.45, c: 0.1, h: 163 },
  accentInk: { l: 0.44, c: 0.155, h: 27 },
  goldInk: { l: 0.43, c: 0.1, h: 64 },
  mossInk: { l: 0.4, c: 0.085, h: 165 },
  signalInk: { l: 0.41, c: 0.095, h: 157 },
  glassNavBg: { l: 0.918, c: 0.05, h: 62, a: 0.94 },
};

const LIGHT_NOON_ANCHOR: PaletteSpec = {
  canvas: { l: 0.932, c: 0.032, h: 234 },
  surface: { l: 0.992, c: 0.005, h: 234 },
  surface2: { l: 0.962, c: 0.018, h: 234 },
  ink: { l: 0.265, c: 0.088, h: 274 },
  muted: { l: 0.44, c: 0.075, h: 268 },
  faint: { l: 0.6, c: 0.055, h: 258 },
  line: { l: 0.845, c: 0.042, h: 238 },
  accent: { l: 0.545, c: 0.185, h: 29 },
  accentMid: { l: 0.8, c: 0.155, h: 80 },
  accent2: { l: 0.46, c: 0.1, h: 163 },
  accentInk: { l: 0.46, c: 0.16, h: 28 },
  goldInk: { l: 0.44, c: 0.1, h: 72 },
  mossInk: { l: 0.41, c: 0.088, h: 163 },
  signalInk: { l: 0.42, c: 0.1, h: 156 },
  glassNavBg: { l: 0.932, c: 0.032, h: 234, a: 0.94 },
};

// --- Night anchors: violet dusk into deep indigo ---
const NIGHT_TWILIGHT_ANCHOR: PaletteSpec = {
  canvas: { l: 0.262, c: 0.088, h: 286 },
  surface: { l: 0.318, c: 0.092, h: 283 },
  surface2: { l: 0.362, c: 0.095, h: 281 },
  ink: { l: 0.95, c: 0.028, h: 84 },
  muted: { l: 0.79, c: 0.05, h: 300 },
  faint: { l: 0.62, c: 0.075, h: 288 },
  line: { l: 0.42, c: 0.095, h: 283 },
  accent: { l: 0.73, c: 0.155, h: 40 },
  accentMid: { l: 0.86, c: 0.145, h: 86 },
  accent2: { l: 0.8, c: 0.14, h: 160 },
  accentInk: { l: 0.79, c: 0.115, h: 42 },
  goldInk: { l: 0.86, c: 0.125, h: 86 },
  mossInk: { l: 0.83, c: 0.12, h: 162 },
  signalInk: { l: 0.87, c: 0.17, h: 155 },
  glassNavBg: { l: 0.262, c: 0.088, h: 286, a: 0.92 },
};

const NIGHT_DEEP_ANCHOR: PaletteSpec = {
  canvas: { l: 0.2, c: 0.066, h: 272 },
  surface: { l: 0.252, c: 0.077, h: 272 },
  surface2: { l: 0.298, c: 0.084, h: 272 },
  ink: { l: 0.955, c: 0.026, h: 86 },
  muted: { l: 0.79, c: 0.045, h: 278 },
  faint: { l: 0.62, c: 0.07, h: 274 },
  line: { l: 0.368, c: 0.088, h: 272 },
  accent: { l: 0.73, c: 0.155, h: 40 },
  accentMid: { l: 0.86, c: 0.145, h: 86 },
  accent2: { l: 0.8, c: 0.14, h: 160 },
  accentInk: { l: 0.79, c: 0.115, h: 42 },
  goldInk: { l: 0.86, c: 0.125, h: 86 },
  mossInk: { l: 0.83, c: 0.12, h: 162 },
  signalInk: { l: 0.87, c: 0.17, h: 155 },
  glassNavBg: { l: 0.2, c: 0.066, h: 272, a: 0.92 },
};

function interpolateSpec(a: PaletteSpec, b: PaletteSpec, t: number): PaletteSpec {
  return {
    canvas: lerpOklch(a.canvas, b.canvas, t),
    surface: lerpOklch(a.surface, b.surface, t),
    surface2: lerpOklch(a.surface2, b.surface2, t),
    ink: lerpOklch(a.ink, b.ink, t),
    muted: lerpOklch(a.muted, b.muted, t),
    faint: lerpOklch(a.faint, b.faint, t),
    line: lerpOklch(a.line, b.line, t),
    accent: lerpOklch(a.accent, b.accent, t),
    accentMid: lerpOklch(a.accentMid, b.accentMid, t),
    accent2: lerpOklch(a.accent2, b.accent2, t),
    accentInk: lerpOklch(a.accentInk, b.accentInk, t),
    goldInk: lerpOklch(a.goldInk, b.goldInk, t),
    mossInk: lerpOklch(a.mossInk, b.mossInk, t),
    signalInk: lerpOklch(a.signalInk, b.signalInk, t),
    glassNavBg: lerpOklch(a.glassNavBg, b.glassNavBg, t),
  };
}

function enforceContrastFloor(
  fg: OklchColor,
  canvasStr: string,
  surfaceStr: string,
  isDark: boolean,
  minRatio = 4.5,
  minL = 0.05,
  maxL = 0.98
): OklchColor {
  const adjusted: OklchColor = { ...fg };
  const step = isDark ? 0.01 : -0.01;
  for (let i = 0; i < 40; i++) {
    const fgStr = formatOklch(adjusted);
    const ratioCanvas = contrastRatioOklch(fgStr, canvasStr);
    const ratioSurface = contrastRatioOklch(fgStr, surfaceStr);
    if (ratioCanvas >= minRatio && ratioSurface >= minRatio) {
      return adjusted;
    }
    const nextL = clamp(adjusted.l + step, minL, maxL);
    if (nextL === adjusted.l) break;
    adjusted.l = nextL;
  }
  return adjusted;
}

export function computeSolarPalette(state: SolarState): SolarPalette {
  const isNight = state.resolved === 'night';
  let spec: PaletteSpec;

  if (isNight) {
    // Smooth transition from Astronomical Twilight (-4°) into Deep Bortle-3 Dark Sky (-18° and below)
    const t = clamp01((-4 - state.altitude) / 14);
    spec = interpolateSpec(NIGHT_TWILIGHT_ANCHOR, NIGHT_DEEP_ANCHOR, t);
  } else if (state.altitude <= 10) {
    // Dawn/Dusk regime (-4° .. +10°)
    const t = clamp01((state.altitude + 4) / 14);
    spec = interpolateSpec(LIGHT_DAWN_DUSK_ANCHOR, LIGHT_GOLDEN_ANCHOR, t);
  } else {
    // Morning and afternoon (+10° .. +30°+). The December sun only reaches about 34°.
    const t = clamp01((state.altitude - 10) / 20);
    spec = interpolateSpec(LIGHT_GOLDEN_ANCHOR, LIGHT_NOON_ANCHOR, t);
  }


  const canvasStr = formatOklch(spec.canvas);
  const surfaceStr = formatOklch(spec.surface);

  const ink = enforceContrastFloor(
    spec.ink,
    canvasStr,
    surfaceStr,
    isNight,
    4.5,
    isNight ? 0.925 : 0.16,
    isNight ? 0.97 : 0.28
  );
  const muted = enforceContrastFloor(
    spec.muted,
    canvasStr,
    surfaceStr,
    isNight,
    4.5,
    isNight ? 0.74 : 0.34,
    isNight ? 0.88 : 0.45
  );
  const accentInk = enforceContrastFloor(
    spec.accentInk,
    canvasStr,
    surfaceStr,
    isNight,
    4.5,
    isNight ? 0.75 : 0.3,
    isNight ? 0.9 : 0.47
  );
  const goldInk = enforceContrastFloor(
    spec.goldInk,
    canvasStr,
    surfaceStr,
    isNight,
    4.5,
    isNight ? 0.75 : 0.3,
    isNight ? 0.9 : 0.47
  );
  const mossInk = enforceContrastFloor(
    spec.mossInk,
    canvasStr,
    surfaceStr,
    isNight,
    4.5,
    isNight ? 0.75 : 0.3,
    isNight ? 0.9 : 0.47
  );
  const signalInk = enforceContrastFloor(
    spec.signalInk,
    canvasStr,
    surfaceStr,
    isNight,
    4.5,
    isNight ? 0.75 : 0.3,
    isNight ? 0.9 : 0.47
  );

  const [rLin, gLin, bLin] = oklchToLinearSrgb(spec.canvas);
  const themeColorHex = linearSrgbToHex(rLin, gLin, bLin);

  return {
    canvas: canvasStr,
    surface: surfaceStr,
    surface2: formatOklch(spec.surface2),
    ink: formatOklch(ink),
    muted: formatOklch(muted),
    faint: formatOklch(spec.faint),
    line: formatOklch(spec.line),
    accent: formatOklch(spec.accent),
    accentMid: formatOklch(spec.accentMid),
    accent2: formatOklch(spec.accent2),
    accentInk: formatOklch(accentInk),
    goldInk: formatOklch(goldInk),
    mossInk: formatOklch(mossInk),
    signalInk: formatOklch(signalInk),
    glassNavBg: formatOklch(spec.glassNavBg),
    themeColorHex,
  };
}

function getZoneParts(date: Date, timeZone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  const hour = get('hour') % 24;
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour,
    minute: get('minute'),
  };
}

export function dateForBreckenridgeHour(hour: number, baseDate: Date = new Date()): Date {
  const clampedHour = clamp(hour, 0, 24);
  const wholeHours = Math.floor(clampedHour);
  const minutes = Math.round((clampedHour - wholeHours) * 60);

  try {
    const baseParts = getZoneParts(baseDate, BRECKENRIDGE_TZ);
    const targetUtcAsWall = Date.UTC(
      baseParts.year,
      baseParts.month - 1,
      baseParts.day,
      wholeHours,
      minutes,
      0,
      0
    );

    // Initial guess assuming CST (UTC-6), then refine twice against Intl Chicago wall clock.
    let candidate = targetUtcAsWall + 6 * 3600_000;
    for (let i = 0; i < 2; i++) {
      const actual = getZoneParts(new Date(candidate), BRECKENRIDGE_TZ);
      const actualUtcAsWall = Date.UTC(
        actual.year,
        actual.month - 1,
        actual.day,
        actual.hour,
        actual.minute,
        0,
        0
      );
      const deltaMs = targetUtcAsWall - actualUtcAsWall;
      if (deltaMs === 0) break;
      candidate += deltaMs;
    }
    return new Date(candidate);
  } catch {
    // Fallback to fixed CST (UTC-6) if Intl timeZone is unavailable.
    const utcMidnight = Date.UTC(
      baseDate.getUTCFullYear(),
      baseDate.getUTCMonth(),
      baseDate.getUTCDate(),
      wholeHours + 6,
      minutes,
      0,
      0
    );
    return new Date(utcMidnight);
  }
}

export function applySolarTokens(
  root: HTMLElement,
  state: SolarState,
  palette: SolarPalette
): void {
  const style = root.style;
  style.setProperty('--solar-altitude', String(state.altitude));
  style.setProperty('--solar-azimuth', `${state.azimuth}deg`);
  style.setProperty('--shadow-x', `${state.shadowX}px`);
  style.setProperty('--shadow-y', `${state.shadowY}px`);
  style.setProperty('--shadow-blur', `${state.shadowBlur}px`);
  style.setProperty('--sun-beam-angle', `${state.beamAngle}deg`);
  style.setProperty('--sun-beam-opacity', String(state.beamOpacity));

  style.setProperty('--color-canvas', palette.canvas);
  style.setProperty('--color-surface', palette.surface);
  style.setProperty('--color-surface-2', palette.surface2);
  style.setProperty('--color-ink', palette.ink);
  style.setProperty('--color-muted', palette.muted);
  style.setProperty('--color-faint', palette.faint);
  style.setProperty('--color-line', palette.line);
  style.setProperty('--color-accent', palette.accent);
  style.setProperty('--color-accent-mid', palette.accentMid);
  style.setProperty('--color-accent-2', palette.accent2);
  style.setProperty('--color-accent-ink', palette.accentInk);
  style.setProperty('--color-gold-ink', palette.goldInk);
  style.setProperty('--color-moss-ink', palette.mossInk);
  style.setProperty('--color-signal-ink', palette.signalInk);
  style.setProperty('--glass-nav-bg', palette.glassNavBg);
}
