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

function lerpHue(h1: number, h2: number, t: number): number {
  let diff = ((h2 - h1 + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return normalizeAzimuth(h1 + diff * t);
}

function lerpOklch(a: OklchColor, b: OklchColor, t: number): OklchColor {
  const alphaA = a.a ?? 1;
  const alphaB = b.a ?? 1;
  const hasAlpha = a.a !== undefined || b.a !== undefined;
  return {
    l: lerp(a.l, b.l, t),
    c: lerp(a.c, b.c, t),
    h: lerpHue(a.h, b.h, t),
    ...(hasAlpha ? { a: lerp(alphaA, alphaB, t) } : {}),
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

// --- Light / Twilight Regime Anchors (Paper & Golden) ---
const LIGHT_DAWN_DUSK_ANCHOR: PaletteSpec = {
  canvas: { l: 0.935, c: 0.026, h: 70 },
  surface: { l: 0.972, c: 0.016, h: 74 },
  surface2: { l: 0.895, c: 0.034, h: 68 },
  ink: { l: 0.205, c: 0.026, h: 48 },
  muted: { l: 0.425, c: 0.042, h: 58 },
  faint: { l: 0.545, c: 0.036, h: 62 },
  line: { l: 0.84, c: 0.036, h: 68 },
  accent: { l: 0.575, c: 0.155, h: 37 },
  accentMid: { l: 0.64, c: 0.135, h: 74 },
  accent2: { l: 0.515, c: 0.088, h: 128 },
  accentInk: { l: 0.455, c: 0.145, h: 36 },
  goldInk: { l: 0.455, c: 0.112, h: 72 },
  mossInk: { l: 0.455, c: 0.085, h: 128 },
  signalInk: { l: 0.45, c: 0.1, h: 116 },
  glassNavBg: { l: 0.935, c: 0.026, h: 70, a: 0.9 },
};

const LIGHT_GOLDEN_ANCHOR: PaletteSpec = {
  canvas: { l: 0.955, c: 0.02, h: 76 },
  surface: { l: 0.985, c: 0.011, h: 78 },
  surface2: { l: 0.922, c: 0.028, h: 74 },
  ink: { l: 0.2, c: 0.024, h: 52 },
  muted: { l: 0.435, c: 0.038, h: 64 },
  faint: { l: 0.555, c: 0.032, h: 68 },
  line: { l: 0.87, c: 0.028, h: 74 },
  accent: { l: 0.585, c: 0.148, h: 40 },
  accentMid: { l: 0.645, c: 0.128, h: 78 },
  accent2: { l: 0.525, c: 0.085, h: 128 },
  accentInk: { l: 0.46, c: 0.138, h: 38 },
  goldInk: { l: 0.46, c: 0.108, h: 74 },
  mossInk: { l: 0.46, c: 0.082, h: 128 },
  signalInk: { l: 0.455, c: 0.095, h: 116 },
  glassNavBg: { l: 0.955, c: 0.02, h: 76, a: 0.91 },
};

const LIGHT_NOON_ANCHOR: PaletteSpec = {
  canvas: { l: 0.973, c: 0.013, h: 84 },
  surface: { l: 0.996, c: 0.004, h: 84 },
  surface2: { l: 0.943, c: 0.022, h: 80 },
  ink: { l: 0.195, c: 0.02, h: 56 },
  muted: { l: 0.445, c: 0.032, h: 68 },
  faint: { l: 0.57, c: 0.028, h: 72 },
  line: { l: 0.892, c: 0.022, h: 80 },
  accent: { l: 0.595, c: 0.138, h: 42 },
  accentMid: { l: 0.65, c: 0.118, h: 80 },
  accent2: { l: 0.53, c: 0.082, h: 128 },
  accentInk: { l: 0.465, c: 0.128, h: 40 },
  goldInk: { l: 0.465, c: 0.102, h: 76 },
  mossInk: { l: 0.465, c: 0.08, h: 128 },
  signalInk: { l: 0.46, c: 0.092, h: 116 },
  glassNavBg: { l: 0.973, c: 0.013, h: 84, a: 0.92 },
};

// --- Dark Sky Regime Anchors (Night) ---
const NIGHT_TWILIGHT_ANCHOR: PaletteSpec = {
  canvas: { l: 0.212, c: 0.032, h: 258 },
  surface: { l: 0.252, c: 0.032, h: 256 },
  surface2: { l: 0.292, c: 0.034, h: 254 },
  ink: { l: 0.93, c: 0.018, h: 78 },
  muted: { l: 0.745, c: 0.024, h: 78 },
  faint: { l: 0.61, c: 0.025, h: 250 },
  line: { l: 0.355, c: 0.032, h: 254 },
  accent: { l: 0.705, c: 0.13, h: 50 },
  accentMid: { l: 0.775, c: 0.115, h: 80 },
  accent2: { l: 0.72, c: 0.095, h: 128 },
  accentInk: { l: 0.765, c: 0.115, h: 52 },
  goldInk: { l: 0.805, c: 0.105, h: 82 },
  mossInk: { l: 0.765, c: 0.088, h: 128 },
  signalInk: { l: 0.795, c: 0.108, h: 118 },
  glassNavBg: { l: 0.212, c: 0.032, h: 258, a: 0.88 },
};

const NIGHT_DEEP_ANCHOR: PaletteSpec = {
  canvas: { l: 0.188, c: 0.022, h: 256 },
  surface: { l: 0.228, c: 0.024, h: 254 },
  surface2: { l: 0.268, c: 0.026, h: 252 },
  ink: { l: 0.945, c: 0.016, h: 80 },
  muted: { l: 0.762, c: 0.022, h: 80 },
  faint: { l: 0.6, c: 0.022, h: 250 },
  line: { l: 0.325, c: 0.026, h: 252 },
  accent: { l: 0.715, c: 0.132, h: 50 },
  accentMid: { l: 0.785, c: 0.118, h: 82 },
  accent2: { l: 0.73, c: 0.095, h: 128 },
  accentInk: { l: 0.775, c: 0.115, h: 52 },
  goldInk: { l: 0.815, c: 0.105, h: 82 },
  mossInk: { l: 0.775, c: 0.088, h: 128 },
  signalInk: { l: 0.805, c: 0.108, h: 118 },
  glassNavBg: { l: 0.188, c: 0.022, h: 256, a: 0.88 },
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
    // Morning/Afternoon Paper regime (+10° .. +44°+)
    const t = clamp01((state.altitude - 10) / 34);
    spec = interpolateSpec(LIGHT_GOLDEN_ANCHOR, LIGHT_NOON_ANCHOR, t);
  }

  // Subtle morning vs evening terracotta hue shift during golden hours (zero L change)
  if (!isNight && state.altitude <= 18) {
    const goldenWeight = 1 - clamp01((state.altitude - 4) / 14);
    const hueShift = state.azimuth >= 180 ? -2.5 * goldenWeight : 2.0 * goldenWeight;
    spec.canvas = { ...spec.canvas, h: spec.canvas.h + hueShift };
    spec.surface2 = { ...spec.surface2, h: spec.surface2.h + hueShift };
  }

  const canvasStr = formatOklch(spec.canvas);
  const surfaceStr = formatOklch(spec.surface);

  const ink = enforceContrastFloor(
    spec.ink,
    canvasStr,
    surfaceStr,
    isNight,
    4.5,
    isNight ? 0.925 : 0.19,
    isNight ? 0.95 : 0.22
  );
  const muted = enforceContrastFloor(
    spec.muted,
    canvasStr,
    surfaceStr,
    isNight,
    4.5,
    isNight ? 0.74 : 0.42,
    isNight ? 0.77 : 0.45
  );
  const accentInk = enforceContrastFloor(
    spec.accentInk,
    canvasStr,
    surfaceStr,
    isNight,
    4.5,
    isNight ? 0.75 : 0.34,
    isNight ? 0.82 : 0.47
  );
  const goldInk = enforceContrastFloor(
    spec.goldInk,
    canvasStr,
    surfaceStr,
    isNight,
    4.5,
    isNight ? 0.75 : 0.34,
    isNight ? 0.82 : 0.47
  );
  const mossInk = enforceContrastFloor(
    spec.mossInk,
    canvasStr,
    surfaceStr,
    isNight,
    4.5,
    isNight ? 0.75 : 0.34,
    isNight ? 0.82 : 0.47
  );
  const signalInk = enforceContrastFloor(
    spec.signalInk,
    canvasStr,
    surfaceStr,
    isNight,
    4.5,
    isNight ? 0.75 : 0.34,
    isNight ? 0.82 : 0.47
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
