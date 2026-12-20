/**
 * Shared constants, public/internal types, and pure math/color/sky helpers
 * for the Breckenridge 360° Sky Window modules.
 */

import { moonIllumination, moonPosition } from '../../sky/astro';
import type { PlanetId, ProjectedPlanet } from '../../sky/planets';
import type { SatelliteCatalogState, SatelliteTrack, VisiblePass } from '../../sky/satellites';
import type { ProjectedStar } from '../../sky/stars';
import type { SolarState } from '../../solar-engine';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

import { BRECKENRIDGE_LAT, BRECKENRIDGE_LON } from '../../sky/observer';
export { BRECKENRIDGE_LAT, BRECKENRIDGE_LON };

export const PANO_IMAGE_SRC = '/images/sunroom/breckenridge-360.webp';
export const PANO_UHD_IMAGE_SRC = '/images/sunroom/breckenridge-360-uhd.webp';
export const PANO_DEFAULT_W = 3600;
export const PANO_DEFAULT_H = 508;
export const PANO_HORIZON_FRAC = 296 / 508; // 0.582677...

export const COMPASS_LABELS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

export const POLARIS_HIP_ID = 11767;
export const SAT_HIT_RADIUS_PX = 26;
export const PLANET_HIT_RADIUS_PX = 22;
export const SUN_HIT_RADIUS_PX = 24;
export const MOON_HIT_RADIUS_PX = 24;
export const STAR_HIT_RADIUS_PX = 18;
export const WILDLIFE_HIT_RADIUS_PX = 22;
export const PLANET_FOCUS_DURATION_MS = 3800;

// ---------------------------------------------------------------------------
// Public API Types
// ---------------------------------------------------------------------------

export interface SkyWindow360State {
  viewAzimuth: number;
  compassLabel: string;
  landmarkLabel: string;
  issOverhead: boolean;
  hoveredTarget: {
    name: string;
    detail: string;
  } | null;
  visiblePlanets: ProjectedPlanet[];
  zoom?: number;
}

export interface SkyWindow360Options {
  skyCanvas: HTMLCanvasElement;
  sceneCanvas: HTMLCanvasElement;
  initialAzimuth?: number; // default 180 (South) or 0 (North)
  onStateChange?: (state: SkyWindow360State) => void;
  onIssPassesLoaded?: (passes: VisiblePass[], source: SatelliteCatalogState['source']) => void;
}

export interface SkyWeatherState {
  cloudCover: number; // 0..100
  weatherCode: number; // WMO weather code (0..99)
  windSpeedMph: number; // mph
  windDirectionDeg?: number; // 0..360
  temperatureF?: number;
  isOffline?: boolean;
}

export interface SkyWindow360Controller {
  setSolarContext(date: Date, solar: SolarState, isLiveOrPreview: boolean): void;
  setWeather(state: SkyWeatherState | null): void;
  setViewAzimuth(azimuthDeg: number, animate?: boolean): void;
  faceSun(animate?: boolean): void;
  focusPass(pass: VisiblePass): void;
  clearFocusedPass(): void;
  focusPlanet(planetId: PlanetId): ProjectedPlanet | null;
  setShowCelestialPaths(show: boolean): void;
  getShowCelestialPaths(): boolean;
  getViewAzimuth(): number;
  setZoom(zoom: number, animate?: boolean): void;
  getZoom(): number;
  resetZoom(animate?: boolean): void;
  getIssPasses(): VisiblePass[];
  getVisiblePlanets(): ProjectedPlanet[];
  destroy(): void;
}

// ---------------------------------------------------------------------------
// Camera & Internal Scene Types
// ---------------------------------------------------------------------------

export interface SkyCameraMetrics {
  width: number;
  height: number;
  dpr: number;
  aspect: number;
  zoom: number;
  horizonRatio: number;
  horizonY: number;
  usableSky: number;
  stripTopY: number;
  stripDrawH: number;
  pxPerDeg: number;
  fovDeg: number;
  uiScale: number;
  panoScale: number;
}

export type RGB = readonly [number, number, number];

export interface ScreenBeacon {
  track: SatelliteTrack;
  x: number;
  y: number;
}

export interface ScreenPlanet {
  planet: ProjectedPlanet;
  x: number;
  y: number;
}

export interface ScreenSun {
  x: number;
  y: number;
  alt: number;
  az: number;
}

export interface ScreenMoon {
  x: number;
  y: number;
  alt: number;
  az: number;
  fraction: number;
  waxing: boolean;
}

export interface ScreenStar {
  star: ProjectedStar;
  x: number;
  y: number;
}

export interface ScreenWildlife {
  name: string;
  detail: string;
  x: number;
  y: number;
}

export interface CelestialSample {
  az: number;
  alt: number;
  tMs: number;
}

export interface CelestialCrossing {
  az: number;
  alt: number;
  timeLabel: string;
}

export interface DailyCelestialPaths {
  dayKey: string;
  sunSamples: CelestialSample[];
  moonSamples: CelestialSample[];
  sunrise: CelestialCrossing | null;
  solarNoon: CelestialCrossing | null;
  sunset: CelestialCrossing | null;
  moonrise: CelestialCrossing | null;
  moonPeak: CelestialCrossing | null;
  moonset: CelestialCrossing | null;
}

export interface MeteorState {
  startAz: number;
  startAlt: number;
  endAz: number;
  endAlt: number;
  age: number;
  duration: number;
}

export interface LabelBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface SkyLighting {
  sunAlt: number;
  sunAz: number;
  dayFactor: number;
  goldenFactor: number;
  nightFactor: number;
  moonFrac: number;
  moonAlt: number;
  moonAz: number;
}

export type PrecipKind = 'none' | 'drizzle' | 'rain' | 'heavy-rain' | 'snow';

export interface ResolvedSkyWeather {
  cloudCover: number;
  weatherCode: number;
  windSpeedMph: number;
  windDirectionDeg: number;
  overcastFactor: number;
  stormFactor: number;
  precipKind: PrecipKind;
  isThunderstorm: boolean;
}

export const DEFAULT_SKY_WEATHER: ResolvedSkyWeather = {
  cloudCover: 28,
  weatherCode: 1,
  windSpeedMph: 8,
  windDirectionDeg: 180,
  overcastFactor: 0,
  stormFactor: 0,
  precipKind: 'none',
  isThunderstorm: false,
};

export function resolveSkyWeather(state: SkyWeatherState | null): ResolvedSkyWeather {
  if (!state) return DEFAULT_SKY_WEATHER;
  const cloudCover = clamp(Number.isFinite(state.cloudCover) ? state.cloudCover : 28, 0, 100);
  const weatherCode = clamp(Math.round(Number.isFinite(state.weatherCode) ? state.weatherCode : 1), 0, 99);
  const windSpeedMph = clamp(Number.isFinite(state.windSpeedMph) ? state.windSpeedMph : 8, 0, 150);
  const windDirectionDeg = wrap360(
    Number.isFinite(state.windDirectionDeg ?? 180) ? (state.windDirectionDeg ?? 180) : 180
  );

  let precipKind: PrecipKind = 'none';
  if (weatherCode >= 51 && weatherCode <= 57) {
    precipKind = 'drizzle';
  } else if (weatherCode === 65 || weatherCode === 67 || weatherCode === 82 || weatherCode >= 95) {
    precipKind = 'heavy-rain';
  } else if ((weatherCode >= 61 && weatherCode <= 66) || (weatherCode >= 80 && weatherCode <= 81)) {
    precipKind = 'rain';
  } else if ((weatherCode >= 71 && weatherCode <= 77) || weatherCode === 85 || weatherCode === 86) {
    precipKind = 'snow';
  }

  const isThunderstorm = weatherCode === 95 || weatherCode === 96 || weatherCode === 99;
  const stormFactor = isThunderstorm
    ? 1.0
    : precipKind === 'heavy-rain'
      ? 0.55
      : precipKind === 'rain'
        ? 0.25
        : 0;
  const codeOvercast =
    weatherCode === 3 || weatherCode === 45 || weatherCode === 48 || precipKind !== 'none'
      ? 0.35
      : 0;
  const overcastFactor = clamp01(smoothstep(52, 95, cloudCover) * 0.7 + codeOvercast);

  return {
    cloudCover,
    weatherCode,
    windSpeedMph,
    windDirectionDeg,
    overcastFactor,
    stormFactor,
    precipKind,
    isThunderstorm,
  };
}

export interface LitWindow {
  az: number;
  yFrac: number;
  wDeg: number;
  hFrac: number;
  tint: string;
  alpha: number;
  phase: number;
}

export interface BridgeVehicle {
  t0: number;
  speedTPerSec: number; // fraction of bridge length per sec (signed)
  laneOffsetFrac: number;
  kind: 'pickup' | 'sedan';
  bodyRgb: RGB;
}

export interface FarmRoadVehicle {
  t0: number;
  speedTPerSec: number; // + approaching foreground, - receding to hills
  kind: 'pickup' | 'sedan';
  bodyRgb: RGB;
}

// ---------------------------------------------------------------------------
// Math, Color & Sky Helpers
// ---------------------------------------------------------------------------

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function wrap360(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

export function wrap180(deg: number): number {
  const m = (((deg + 180) % 360) + 360) % 360 - 180;
  return m === -180 ? 180 : m;
}

export function compassFromAzimuth(az: number): string {
  const idx = Math.round(wrap360(az) / 45) % 8;
  return COMPASS_LABELS[idx];
}

export function landmarkFromAzimuth(az: number): string {
  const w = wrap360(az);
  if (w >= 315 || w < 45) {
    return 'Stephens County Ranch Road · Longhorns, Windmill & Pumpjack';
  }
  if (w >= 45 && w < 135) {
    return 'Hubbard Creek Reservoir · The Mile-Long Bridge (US-180)';
  }
  if (w >= 135 && w < 225) {
    return 'Oak Country Meadow · Scout, Theo & Lake Daniel';
  }
  return 'Downtown Breckenridge · Burch Hotel, Courthouse & Oil Derrick';
}

export function lerpRgb(a: RGB, b: RGB, t: number): RGB {
  const k = clamp01(t);
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

export function rgbStr(c: RGB, alpha = 1): string {
  if (alpha >= 0.999) return `rgb(${c[0]},${c[1]},${c[2]})`;
  return `rgba(${c[0]},${c[1]},${c[2]},${alpha.toFixed(3)})`;
}

export function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [248, 249, 255];
  const n = parseInt(clean, 16);
  if (!Number.isFinite(n)) return [248, 249, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function seededRand(seed: number): () => number {
  let s = seed | 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 100000) / 100000;
  };
}

export function formatMagnitude(mag: number): string {
  return mag < 0 ? `−${Math.abs(mag).toFixed(1)}` : mag.toFixed(1);
}

export function formatSignedDeg(deg: number): string {
  const r = Math.round(deg);
  return r >= 0 ? `+${r}°` : `${r}°`;
}

export function capitalizeFirst(text: string): string {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function computeSkyLighting(date: Date, solar: SolarState): SkyLighting {
  const sunAlt = solar.altitude;
  const sunAz = wrap360(solar.azimuth);
  const dayFactor = smoothstep(-3, 22, sunAlt);
  const nightFactor = smoothstep(2, -10, sunAlt);
  const goldenUp = smoothstep(-5, 3, sunAlt);
  const goldenDown = 1 - smoothstep(7, 22, sunAlt);
  const goldenFactor = clamp01(goldenUp * goldenDown * 1.25);

  const moonPos = moonPosition(date, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
  const moonIllum = moonIllumination(date);

  return {
    sunAlt,
    sunAz,
    dayFactor,
    goldenFactor,
    nightFactor,
    moonFrac: moonIllum.fraction,
    moonAlt: moonPos.altitude,
    moonAz: wrap360(moonPos.azimuth),
  };
}

export function gmstRadians(date: Date): number {
  const d = date.valueOf() / 86400000 - 0.5 + 2440588 - 2451545;
  const t = d / 36525;
  const deg = 280.46061837 + 360.98564736629 * d + 0.000387933 * t * t - (t * t * t) / 38710000;
  return wrap360(deg) * (Math.PI / 180);
}

export function boxOverlaps(a: LabelBox, b: LabelBox, padX = 5, padY = 3): boolean {
  return !(
    a.x2 < b.x1 - padX ||
    a.x1 > b.x2 + padX ||
    a.y2 < b.y1 - padY ||
    a.y1 > b.y2 + padY
  );
}

export function tryReserveLabelBox(
  occupied: LabelBox[],
  candidates: readonly LabelBox[],
  width: number,
  maxY: number
): LabelBox | null {
  for (const cand of candidates) {
    if (cand.x1 < 6 || cand.x2 > width - 6 || cand.y1 < 6 || cand.y2 > maxY) {
      continue;
    }
    if (!occupied.some((b) => boxOverlaps(cand, b))) {
      occupied.push(cand);
      return cand;
    }
  }
  return null;
}
