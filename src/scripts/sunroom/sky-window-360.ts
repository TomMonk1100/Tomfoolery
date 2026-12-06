/**
 * Sky Window v4 — 360° WebGL2 Atmospheric Sky Dome, Real Ephemeris Planets,
 * Big Named Stars & Constellations, Clean ISS-Only Tracker, and Seamless
 * Illustrated Breckenridge Panorama with Real-Time 24h Relighting & Night Lights
 * for Breckenridge, TX (32.7557° N, 98.9023° W).
 */

import {
  moonIllumination,
  moonPhaseName,
  moonPosition,
  sunPosition,
} from '../sky/astro';
import {
  projectPlanets,
  type PlanetId,
  type ProjectedPlanet,
} from '../sky/planets';
import {
  FALLBACK_SATELLITES,
  findUpcomingVisiblePasses,
  getActiveSatelliteTracks,
  loadSatelliteCatalog,
  type OrbitalElement,
  type SatelliteCatalogState,
  type SatellitePoint,
  type SatelliteTrack,
  type VisiblePass,
} from '../sky/satellites';
import {
  projectStarCatalog,
  type ProjectedConstellation,
  type ProjectedStar,
} from '../sky/stars';
import { computeSolarState, type SolarState } from '../solar-engine';

// ---------------------------------------------------------------------------
// Public API Types (Locked Contract)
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
  getIssPasses(): VisiblePass[];
  getVisiblePlanets(): ProjectedPlanet[];
  destroy(): void;
}

// ---------------------------------------------------------------------------
// Constants & Geometry
// ---------------------------------------------------------------------------

const BRECKENRIDGE_LAT = 32.7557;
const BRECKENRIDGE_LON = -98.9023;
let FOV_DEG = 88;
const HORIZON_RATIO = 0.64;

function computeHorizonRatio(height: number): number {
  if (height <= 720) return HORIZON_RATIO;
  return lerp(HORIZON_RATIO, 0.695, smoothstep(720, 1650, height));
}

function computeAspectFov(width: number, height: number, horizonRatio = computeHorizonRatio(height)): number {
  const horizonY = height * horizonRatio;
  const stripDrawH = (height - horizonY) / (1 - PANO_HORIZON_FRAC);
  const naturalPxPerDeg = (stripDrawH / PANO_DEFAULT_H) * (PANO_DEFAULT_W / 360);
  if (!Number.isFinite(naturalPxPerDeg) || naturalPxPerDeg <= 0.1) return 84;
  return clamp(width / naturalPxPerDeg, 76, 102);
}

function computeUiScale(metrics: ViewportMetrics): number {
  return clamp(Math.min(metrics.width / 740, metrics.height / 450), 0.94, 1.85);
}

const COMPASS_LABELS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

const PANO_IMAGE_SRC = '/images/sunroom/breckenridge-360.webp';
const PANO_UHD_IMAGE_SRC = '/images/sunroom/breckenridge-360-uhd.webp';
const PANO_DEFAULT_W = 3600;
const PANO_DEFAULT_H = 508;
const PANO_HORIZON_FRAC = 296 / 508; // 0.582677...

const SAT_HIT_RADIUS_PX = 26;
const PLANET_HIT_RADIUS_PX = 22;
const SUN_HIT_RADIUS_PX = 24;
const MOON_HIT_RADIUS_PX = 24;
const STAR_HIT_RADIUS_PX = 18;
const WILDLIFE_HIT_RADIUS_PX = 22;
const POLARIS_HIP_ID = 11767;
const PLANET_FOCUS_DURATION_MS = 3800;

type RGB = readonly [number, number, number];

interface ViewportMetrics {
  width: number;
  height: number;
  dpr: number;
  horizonY: number;
  horizonRatio: number;
}

interface ScreenBeacon {
  track: SatelliteTrack;
  x: number;
  y: number;
}

interface ScreenPlanet {
  planet: ProjectedPlanet;
  x: number;
  y: number;
}

interface ScreenSun {
  x: number;
  y: number;
  alt: number;
  az: number;
}

interface ScreenMoon {
  x: number;
  y: number;
  alt: number;
  az: number;
  fraction: number;
  waxing: boolean;
}

interface ScreenStar {
  star: ProjectedStar;
  x: number;
  y: number;
}

interface ScreenWildlife {
  name: string;
  detail: string;
  x: number;
  y: number;
}

interface CelestialSample {
  az: number;
  alt: number;
  tMs: number;
}

interface CelestialCrossing {
  az: number;
  alt: number;
  timeLabel: string;
}

interface DailyCelestialPaths {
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

interface MeteorState {
  startAz: number;
  startAlt: number;
  endAz: number;
  endAlt: number;
  age: number;
  duration: number;
}

interface LabelBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface SkyLighting {
  sunAlt: number;
  sunAz: number;
  dayFactor: number;
  goldenFactor: number;
  nightFactor: number;
  moonFrac: number;
  moonAlt: number;
  moonAz: number;
}

type PrecipKind = 'none' | 'drizzle' | 'rain' | 'heavy-rain' | 'snow';

interface ResolvedSkyWeather {
  cloudCover: number;
  weatherCode: number;
  windSpeedMph: number;
  windDirectionDeg: number;
  overcastFactor: number;
  stormFactor: number;
  precipKind: PrecipKind;
  isThunderstorm: boolean;
}

const DEFAULT_SKY_WEATHER: ResolvedSkyWeather = {
  cloudCover: 28,
  weatherCode: 1,
  windSpeedMph: 8,
  windDirectionDeg: 180,
  overcastFactor: 0,
  stormFactor: 0,
  precipKind: 'none',
  isThunderstorm: false,
};

function resolveSkyWeather(state: SkyWeatherState | null): ResolvedSkyWeather {
  if (!state) return DEFAULT_SKY_WEATHER;
  const cloudCover = clamp(Number.isFinite(state.cloudCover) ? state.cloudCover : 28, 0, 100);
  const weatherCode = clamp(Math.round(Number.isFinite(state.weatherCode) ? state.weatherCode : 1), 0, 99);
  const windSpeedMph = clamp(Number.isFinite(state.windSpeedMph) ? state.windSpeedMph : 8, 0, 150);
  const windDirectionDeg = wrap360(Number.isFinite(state.windDirectionDeg ?? 180) ? (state.windDirectionDeg ?? 180) : 180);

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

interface LitWindow {
  az: number;
  yFrac: number;
  wDeg: number;
  hFrac: number;
  tint: string;
  alpha: number;
  phase: number;
}

interface BridgeVehicle {
  t0: number;
  speedTPerSec: number; // fraction of bridge length per sec (signed)
  laneOffsetFrac: number;
  kind: 'pickup' | 'sedan';
  bodyRgb: RGB;
}

interface FarmRoadVehicle {
  t0: number;
  speedTPerSec: number; // + approaching foreground, - receding to hills
  kind: 'pickup' | 'sedan';
  bodyRgb: RGB;
}

// ---------------------------------------------------------------------------
// Math & Color Helpers
// ---------------------------------------------------------------------------

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function wrap360(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

function wrap180(deg: number): number {
  const m = (((deg + 180) % 360) + 360) % 360 - 180;
  return m === -180 ? 180 : m;
}

function compassFromAzimuth(az: number): string {
  const idx = Math.round(wrap360(az) / 45) % 8;
  return COMPASS_LABELS[idx];
}

function landmarkFromAzimuth(az: number): string {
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

function lerpRgb(a: RGB, b: RGB, t: number): RGB {
  const k = clamp01(t);
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

function rgbStr(c: RGB, alpha = 1): string {
  if (alpha >= 0.999) return `rgb(${c[0]},${c[1]},${c[2]})`;
  return `rgba(${c[0]},${c[1]},${c[2]},${alpha.toFixed(3)})`;
}

function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [248, 249, 255];
  const n = parseInt(clean, 16);
  if (!Number.isFinite(n)) return [248, 249, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function seededRand(seed: number): () => number {
  let s = seed | 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 100000) / 100000;
  };
}

function formatMagnitude(mag: number): string {
  return mag < 0 ? `−${Math.abs(mag).toFixed(1)}` : mag.toFixed(1);
}

function formatSignedDeg(deg: number): string {
  const r = Math.round(deg);
  return r >= 0 ? `+${r}°` : `${r}°`;
}

function capitalizeFirst(text: string): string {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function computeSkyLighting(date: Date, solar: SolarState): SkyLighting {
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

function projectAltY(altDeg: number, horizonY: number): number {
  const usableSky = Math.max(40, horizonY - 26);
  if (altDeg <= 0) {
    return horizonY - (altDeg / 90) * usableSky;
  }
  const norm = Math.min(1, altDeg / 90);
  return horizonY - Math.pow(norm, 0.78) * usableSky;
}

function projectSkyPoint(
  az: number,
  alt: number,
  viewAz: number,
  metrics: ViewportMetrics
): { x: number; y: number; deltaAz: number } {
  const deltaAz = wrap180(az - viewAz);
  const x = metrics.width * (0.5 + deltaAz / FOV_DEG);
  const y = projectAltY(alt, metrics.horizonY);
  return { x, y, deltaAz };
}

function gmstRadians(date: Date): number {
  const d = date.valueOf() / 86400000 - 0.5 + 2440588 - 2451545;
  const t = d / 36525;
  const deg = 280.46061837 + 360.98564736629 * d + 0.000387933 * t * t - (t * t * t) / 38710000;
  return wrap360(deg) * (Math.PI / 180);
}

function boxOverlaps(a: LabelBox, b: LabelBox, padX = 5, padY = 3): boolean {
  return !(
    a.x2 < b.x1 - padX ||
    a.x1 > b.x2 + padX ||
    a.y2 < b.y1 - padY ||
    a.y1 > b.y2 + padY
  );
}

function tryReserveLabelBox(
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

// ---------------------------------------------------------------------------
// Layer 1: WebGL2 360° Atmospheric Sky Dome + Canvas 2D Fallback
// ---------------------------------------------------------------------------

const SKY_VERT_SRC = `#version 300 es
precision highp float;
in vec2 a_pos;
out vec2 v_uv;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
}
`;

const SKY_FRAG_SRC = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_resolution;
uniform float u_viewAz;
uniform float u_sunAz;
uniform float u_sunAlt;
uniform float u_moonAz;
uniform float u_moonAlt;
uniform float u_moonFrac;
uniform float u_cloudTime;
uniform float u_lstRad;
uniform float u_horizonRatio;
uniform float u_fovDeg;
uniform float u_cloudCover;
uniform float u_overcast;
uniform float u_storm;
uniform float u_lightning;
uniform float u_lightningAz;

const float PI = 3.14159265359;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm4(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    v += amp * noise2(p);
    p = rot * p * 2.03 + vec2(17.1, 31.7);
    amp *= 0.5;
  }
  return v;
}

vec3 dirFromAzAlt(float azDeg, float altDeg) {
  float az = radians(azDeg);
  float alt = radians(altDeg);
  float ca = cos(alt);
  return vec3(ca * sin(az), sin(alt), ca * cos(az));
}

void main() {
  float h = max(u_resolution.y, 1.0);
  float horizonY = h * u_horizonRatio;
  float yPx = v_uv.y * h;

  float az = u_viewAz + (v_uv.x - 0.5) * u_fovDeg;
  float usableSky = max(horizonY - 26.0, 40.0);
  float skyFrac = (horizonY - yPx) / usableSky;
  float alt = skyFrac <= 0.0
    ? skyFrac * 90.0
    : 90.0 * pow(min(skyFrac, 1.35), 1.0 / 0.78);
  float altClamped = max(alt, -12.0);

  vec3 viewDir = dirFromAzAlt(az, max(altClamped, 0.0));
  vec3 sunDir = dirFromAzAlt(u_sunAz, u_sunAlt);
  vec3 moonDir = dirFromAzAlt(u_moonAz, u_moonAlt);

  float cosSun = dot(viewDir, sunDir);
  float cosSunPos = max(cosSun, 0.0);

  float azRad = radians(az);
  float sunAzRad = radians(u_sunAz);
  float horizAlign = cos(azRad - sunAzRad);
  float sunward = smoothstep(-0.25, 1.0, horizAlign);
  float antiSun = smoothstep(0.1, -1.0, horizAlign);

  float altNorm = clamp(altClamped / 82.0, 0.0, 1.0);
  float horizonBand = exp(-max(altClamped, 0.0) * 0.085);

  // Solar altitude regime weights
  float dayW = smoothstep(-2.0, 22.0, u_sunAlt);
  float goldenUp = smoothstep(-6.0, 2.0, u_sunAlt);
  float goldenDown = 1.0 - smoothstep(6.0, 24.0, u_sunAlt);
  float goldenW = clamp(goldenUp * goldenDown * 1.25, 0.0, 1.0);
  float twilightW = smoothstep(-13.0, -3.5, u_sunAlt) * (1.0 - smoothstep(-3.0, 6.0, u_sunAlt));
  float nightW = smoothstep(1.0, -9.5, u_sunAlt);

  // 1. Midday West Texas cerulean -> pale limestone horizon
  vec3 dayZenith = vec3(0.133, 0.384, 0.659);
  vec3 dayMid = vec3(0.285, 0.535, 0.785);
  vec3 dayHorizon = vec3(0.788, 0.875, 0.941);
  vec3 daySky = mix(dayMid, dayZenith, pow(altNorm, 0.72));
  daySky = mix(daySky, dayHorizon, pow(1.0 - altNorm, 2.45));
  daySky += vec3(0.14, 0.12, 0.08) * horizonBand * (0.35 + 0.65 * sunward);

  // 2. Golden Hour / Dawn directional gradient + Belt of Venus anti-solar arch
  vec3 goldZenith = mix(vec3(0.145, 0.255, 0.485), vec3(0.105, 0.165, 0.365), antiSun * 0.65);
  vec3 goldSunMid = vec3(0.847, 0.549, 0.510);
  vec3 goldSunHor = vec3(0.992, 0.698, 0.355);
  vec3 goldTerracotta = vec3(0.945, 0.470, 0.270);
  vec3 goldAntiHor = vec3(0.210, 0.285, 0.475);
  vec3 beltVenus = vec3(0.785, 0.535, 0.655);

  vec3 goldHorizon = mix(goldAntiHor, mix(goldTerracotta, goldSunHor, sunward), sunward);
  vec3 goldMid = mix(vec3(0.275, 0.375, 0.585), goldSunMid, sunward * 0.9);
  vec3 goldSky = mix(goldMid, goldZenith, smoothstep(0.08, 0.85, altNorm));
  goldSky = mix(goldSky, goldHorizon, pow(1.0 - altNorm, 2.1));

  float venusArch = exp(-pow((altClamped - 7.5) / 6.2, 2.0)) * antiSun;
  goldSky = mix(goldSky, beltVenus, venusArch * 0.48);

  // 3. Twilight bridge
  vec3 twiZenith = vec3(0.055, 0.095, 0.215);
  vec3 twiHor = mix(vec3(0.145, 0.210, 0.365), vec3(0.680, 0.365, 0.245), pow(sunward, 1.8));
  vec3 twiSky = mix(twiHor, twiZenith, smoothstep(0.0, 0.68, altNorm));

  // 4. Bortle-3 Night sky + Milky Way + WNW Breckenridge skyglow
  vec3 nightZenith = vec3(0.024, 0.043, 0.086);
  vec3 nightHorizon = vec3(0.078, 0.125, 0.220);
  vec3 nightSky = mix(nightHorizon, nightZenith, smoothstep(0.0, 0.62, altNorm));

  float wnwAlign = max(cos(azRad - radians(270.0)), 0.0);
  float townGlow = pow(wnwAlign, 4.0) * exp(-max(altClamped, 0.0) * 0.14);
  nightSky += vec3(0.21, 0.13, 0.07) * townGlow * 0.62;

  float galTilt = 0.52;
  vec3 galDir = viewDir;
  float cs = cos(u_lstRad * 0.35 + 0.8);
  float sn = sin(u_lstRad * 0.35 + 0.8);
  vec3 galRot = vec3(galDir.x * cs - galDir.z * sn, galDir.y, galDir.x * sn + galDir.z * cs);
  float galLat = galRot.y * cos(galTilt) - galRot.x * sin(galTilt);
  float mwBand = exp(-pow(galLat / 0.23, 2.0)) * smoothstep(2.0, 20.0, altClamped);
  float mwCloud = fbm4(vec2(galRot.z * 3.8 + 2.0, galLat * 7.5 + 4.0));
  float mwFine = fbm4(vec2(galRot.z * 9.2 - 1.4, galLat * 14.0 + 2.6));
  float mwRift = 1.0 - 0.62 * exp(-pow((galLat - 0.024 * (mwCloud - 0.5)) / 0.052, 2.0));
  vec3 mwOuter = vec3(0.20, 0.27, 0.44);
  vec3 mwCore = vec3(0.34, 0.32, 0.42);
  vec3 mwColor = mix(mwOuter, mwCore, smoothstep(0.45, 0.85, mwCloud)) * mwBand * (0.48 + 0.85 * mwCloud + 0.32 * mwFine) * mwRift;
  float mwCloudAtten = 1.0 - smoothstep(0.35, 0.95, u_cloudCover) * 0.85;
  nightSky += mwColor * nightW * mwCloudAtten * 1.25;

  // Procedural Bortle-3 background pinpoint starfield (two crisp scales with spectral tint)
  if (nightW > 0.04 && altClamped > 1.5) {
    float azWrap = mod(az, 360.0);
    float starSharp = clamp(u_resolution.y / 540.0, 1.0, 2.15);
    vec2 skyGridA = vec2(azWrap * 1.45, altClamped * 1.45);
    vec2 cellA = floor(skyGridA);
    vec2 fA = fract(skyGridA);
    float seedA = hash21(cellA + vec2(19.3, 7.1));
    if (seedA > 0.83) {
      vec2 jitterA = vec2(hash21(cellA + vec2(3.7, 11.2)), hash21(cellA + vec2(17.9, 5.4))) * 0.72 + 0.14;
      float dA = length(fA - jitterA);
      float coreA = smoothstep(0.11 / starSharp, 0.015 / starSharp, dA);
      float twA = 0.78 + 0.22 * sin(u_cloudTime * (1.1 + seedA * 2.4) + seedA * 62.0);
      vec3 tintA = mix(vec3(0.76, 0.86, 1.0), vec3(1.0, 0.91, 0.78), hash21(cellA + vec2(29.1, 41.3)));
      float hFadeA = smoothstep(1.5, 11.0, altClamped);
      nightSky += tintA * coreA * twA * hFadeA * (0.42 + 0.52 * (seedA - 0.83) / 0.17) * nightW * mwCloudAtten;
    }

    vec2 skyGridB = vec2(azWrap * 2.85, altClamped * 2.85);
    vec2 cellB = floor(skyGridB);
    vec2 fB = fract(skyGridB);
    float seedB = hash21(cellB + vec2(71.2, 43.8));
    if (seedB > 0.86) {
      vec2 jitterB = vec2(hash21(cellB + vec2(9.1, 23.4)), hash21(cellB + vec2(31.7, 13.6))) * 0.72 + 0.14;
      float dB = length(fB - jitterB);
      float coreB = smoothstep(0.12 / starSharp, 0.02 / starSharp, dB);
      float hFadeB = smoothstep(3.0, 15.0, altClamped);
      float mwBoost = 1.0 + mwBand * 0.9;
      nightSky += vec3(0.84, 0.90, 1.0) * coreB * hFadeB * 0.34 * mwBoost * nightW * mwCloudAtten;
    }
  }

  float totalW = dayW + goldenW + twilightW + nightW + 0.0001;
  vec3 sky = (daySky * dayW + goldSky * goldenW + twiSky * twilightW + nightSky * nightW) / totalW;

  // Overcast atmospheric wash
  if (u_overcast > 0.005) {
    vec3 overcastDay = vec3(0.62, 0.67, 0.74);
    vec3 overcastGold = vec3(0.46, 0.40, 0.44);
    vec3 overcastNight = vec3(0.05, 0.07, 0.12);
    vec3 overcastCol = (overcastDay * dayW + overcastGold * (goldenW + twilightW * 0.75) + overcastNight * nightW) / totalW;
    sky = mix(sky, overcastCol, u_overcast * 0.46);
  }

  // Mie forward solar aureole
  float sunVisible = smoothstep(-6.0, 4.0, u_sunAlt) * (1.0 - u_overcast * 0.68);
  float mieWide = pow(cosSunPos, 6.0) * 0.26 + pow(cosSunPos, 22.0) * 0.42;
  float mieCore = pow(cosSunPos, 110.0) * 0.65;
  vec3 mieColor = mix(vec3(1.0, 0.66, 0.32), vec3(1.0, 0.95, 0.84), dayW);
  sky += mieColor * (mieWide + mieCore) * sunVisible * (0.55 + 0.75 * goldenW + 0.25 * dayW);

  // Subtle lunar glow at night
  float moonVis = smoothstep(-2.0, 8.0, u_moonAlt) * nightW * (0.25 + 0.75 * u_moonFrac) * (1.0 - u_overcast * 0.6);
  float cosMoon = max(dot(viewDir, moonDir), 0.0);
  sky += vec3(0.32, 0.40, 0.56) * pow(cosMoon, 36.0) * 0.28 * moonVis;

  // 5. Richer, luminous drifting West Texas cumulus & high cirrus streaks
  if (altClamped > 0.2) {
    vec2 cloudPlane = viewDir.xz / (max(viewDir.y, 0.04) + 0.18);
    vec2 wind = vec2(u_cloudTime * 0.016, u_cloudTime * 0.005);
    float cover = clamp(u_cloudCover + u_storm * 0.25, 0.0, 1.0);
    float covOpacity = smoothstep(0.02, 0.22, cover) * mix(0.45, 1.0, cover);

    // Layer A: High wispy cirrus streaks (delicate West Texas whisper even on clear days)
    vec2 cirrusUv = vec2(cloudPlane.x * 0.65 + cloudPlane.y * 0.35, cloudPlane.y * 2.15 - cloudPlane.x * 0.45);
    float ciWarp = fbm4(cirrusUv * 0.9 + wind * 0.4);
    float cirrusRaw = fbm4(cirrusUv * 1.65 + vec2(ciWarp * 0.65, -ciWarp * 0.4) + wind * 0.8);
    float cirrusFade = smoothstep(3.5, 19.0, altClamped);
    float clearSkyWhisper = (1.0 - nightW * 0.72) * 0.36;
    float cirrusOpacity = max(covOpacity, clearSkyWhisper);
    float cirrusAlpha = smoothstep(mix(0.58, 0.36, cover), mix(0.81, 0.66, cover), cirrusRaw) * cirrusFade * 0.50 * cirrusOpacity;

    // Layer B: Sculpted fair-weather cumulus puffs with billow detail
    float c1 = fbm4(cloudPlane * 0.95 + wind);
    float c2 = fbm4(cloudPlane * 2.15 - wind * 0.55 + vec2(5.2, 1.9));
    float c3 = fbm4(cloudPlane * 4.30 + wind * 1.15 + vec2(11.4, 3.7));
    float densityRaw = c1 * 0.60 + c2 * 0.28 + c3 * 0.12;
    float horizonFade = smoothstep(0.6, 10.5, altClamped);
    float cloudAlpha = smoothstep(mix(0.66, 0.24, cover), mix(0.84, 0.56, cover), densityRaw) * horizonFade * 0.92 * covOpacity;

    vec2 sunStep = normalize(sunDir.xz + vec2(0.0001)) * 0.095;
    float densitySun = fbm4((cloudPlane + sunStep) * 0.95 + wind) * 0.60 + c2 * 0.28 + c3 * 0.12;
    float rimLit = clamp((densityRaw - densitySun) * 4.6 + 0.54, 0.0, 1.0);
    float topHighlight = smoothstep(0.48, 0.76, densityRaw) * smoothstep(2.0, 26.0, altClamped);
    float forwardScatter = pow(cosSunPos, 4.5) * sunVisible;

    vec3 dayCloudBase = vec3(0.66, 0.73, 0.84);
    vec3 dayCloudRim = vec3(1.00, 0.98, 0.94);
    vec3 goldCloudBase = vec3(0.54, 0.35, 0.45);
    vec3 goldCloudCoral = vec3(0.96, 0.56, 0.42);
    vec3 goldCloudRim = vec3(1.00, 0.83, 0.50);
    vec3 nightCloudBase = vec3(0.07, 0.11, 0.19);
    vec3 nightCloudRim = vec3(0.26, 0.34, 0.49);

    vec3 cGold = mix(goldCloudCoral, goldCloudRim, clamp(rimLit * 0.8 + forwardScatter * 0.45, 0.0, 1.0));
    vec3 cBase = (dayCloudBase * dayW + goldCloudBase * (goldenW + twilightW * 0.75) + nightCloudBase * nightW) / totalW;
    vec3 cRim = (dayCloudRim * dayW + cGold * (goldenW + twilightW * 0.75) + nightCloudRim * nightW) / totalW;

    if (u_storm > 0.01) {
      vec3 stormBase = mix(vec3(0.14, 0.17, 0.24), vec3(0.05, 0.07, 0.12), nightW);
      vec3 stormRim = mix(vec3(0.32, 0.37, 0.47), vec3(0.14, 0.18, 0.26), nightW);
      cBase = mix(cBase, stormBase, u_storm * 0.86);
      cRim = mix(cRim, stormRim, u_storm * 0.82);
    }

    float nightCloudAtten = mix(1.0, 0.30 + 0.42 * u_moonFrac + u_storm * 0.22, nightW);
    vec3 cirrusCol = mix(cBase, cRim, 0.82);
    sky = mix(sky, cirrusCol, cirrusAlpha * nightCloudAtten * 0.85);

    vec3 cloudCol = mix(cBase, cRim, clamp(rimLit * 0.82 + topHighlight * 0.22 + forwardScatter * 0.52, 0.0, 1.0));
    sky = mix(sky, cloudCol, cloudAlpha * nightCloudAtten);

    if (u_lightning > 0.005) {
      float flashAlign = pow(max(cos(azRad - radians(u_lightningAz)), 0.0), 3.0);
      float flashAlt = smoothstep(0.5, 24.0, altClamped) * (1.0 - smoothstep(42.0, 78.0, altClamped));
      sky += vec3(0.72, 0.82, 1.0) * u_lightning * (0.28 + 0.55 * flashAlign) * (0.35 + 0.65 * cloudAlpha) * flashAlt;
    }
  }

  if (alt < 0.0) {
    float subFade = smoothstep(0.0, -14.0, alt);
    sky = mix(sky, sky * 0.45 + vec3(0.02, 0.03, 0.05), subFade * 0.7);
  }

  // Subtle screen-space dithering prevents 8-bit sky gradient banding on large 4K displays
  float dither = (hash21(gl_FragCoord.xy + vec2(fract(u_cloudTime * 3.17) * 19.0)) - 0.5) / 255.0;
  fragColor = vec4(clamp(sky + vec3(dither), 0.0, 1.0), 1.0);
}
`;

interface SkyDomeRenderer {
  render(
    metrics: ViewportMetrics,
    viewAz: number,
    lighting: SkyLighting,
    cloudTime: number,
    lstRad: number,
    weather: ResolvedSkyWeather,
    lightningPulse: number,
    lightningAz: number,
    sceneFallbackCtx?: CanvasRenderingContext2D | null
  ): void;
  destroy(): void;
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createSkyDomeRenderer(
  canvas: HTMLCanvasElement,
  signal: AbortSignal
): SkyDomeRenderer {
  let gl: WebGL2RenderingContext | null = null;
  let program: WebGLProgram | null = null;
  let vao: WebGLVertexArrayObject | null = null;
  let vbo: WebGLBuffer | null = null;
  let loseExt: WEBGL_lose_context | null = null;
  let contextLost = false;
  let fallbackCtx: CanvasRenderingContext2D | null = null;

  let uRes: WebGLUniformLocation | null = null;
  let uViewAz: WebGLUniformLocation | null = null;
  let uSunAz: WebGLUniformLocation | null = null;
  let uSunAlt: WebGLUniformLocation | null = null;
  let uMoonAz: WebGLUniformLocation | null = null;
  let uMoonAlt: WebGLUniformLocation | null = null;
  let uMoonFrac: WebGLUniformLocation | null = null;
  let uCloudTime: WebGLUniformLocation | null = null;
  let uLstRad: WebGLUniformLocation | null = null;
  let uHorizonRatio: WebGLUniformLocation | null = null;
  let uFovDeg: WebGLUniformLocation | null = null;
  let uCloudCover: WebGLUniformLocation | null = null;
  let uOvercast: WebGLUniformLocation | null = null;
  let uStorm: WebGLUniformLocation | null = null;
  let uLightning: WebGLUniformLocation | null = null;
  let uLightningAz: WebGLUniformLocation | null = null;

  const initWebGL = (): boolean => {
    try {
      const ctx = canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'low-power',
      });
      if (!ctx) return false;
      gl = ctx;
      loseExt = gl.getExtension('WEBGL_lose_context');

      const vs = compileShader(gl, gl.VERTEX_SHADER, SKY_VERT_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, SKY_FRAG_SRC);
      if (!vs || !fs) {
        if (vs) gl.deleteShader(vs);
        if (fs) gl.deleteShader(fs);
        return false;
      }

      const prog = gl.createProgram();
      if (!prog) return false;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);

      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.deleteProgram(prog);
        return false;
      }
      program = prog;

      vao = gl.createVertexArray();
      vbo = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
        gl.STATIC_DRAW
      );
      const posLoc = gl.getAttribLocation(prog, 'a_pos');
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);

      uRes = gl.getUniformLocation(prog, 'u_resolution');
      uViewAz = gl.getUniformLocation(prog, 'u_viewAz');
      uSunAz = gl.getUniformLocation(prog, 'u_sunAz');
      uSunAlt = gl.getUniformLocation(prog, 'u_sunAlt');
      uMoonAz = gl.getUniformLocation(prog, 'u_moonAz');
      uMoonAlt = gl.getUniformLocation(prog, 'u_moonAlt');
      uMoonFrac = gl.getUniformLocation(prog, 'u_moonFrac');
      uCloudTime = gl.getUniformLocation(prog, 'u_cloudTime');
      uLstRad = gl.getUniformLocation(prog, 'u_lstRad');
      uHorizonRatio = gl.getUniformLocation(prog, 'u_horizonRatio');
      uFovDeg = gl.getUniformLocation(prog, 'u_fovDeg');
      uCloudCover = gl.getUniformLocation(prog, 'u_cloudCover');
      uOvercast = gl.getUniformLocation(prog, 'u_overcast');
      uStorm = gl.getUniformLocation(prog, 'u_storm');
      uLightning = gl.getUniformLocation(prog, 'u_lightning');
      uLightningAz = gl.getUniformLocation(prog, 'u_lightningAz');
      return true;
    } catch {
      return false;
    }
  };

  const hasWebGL = initWebGL();
  if (!hasWebGL) {
    gl = null;
    fallbackCtx = canvas.getContext('2d');
  }

  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault();
      contextLost = true;
      if (!fallbackCtx) {
        fallbackCtx = canvas.getContext('2d');
      }
    },
    { signal }
  );

  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      contextLost = false;
      if (!initWebGL()) {
        gl = null;
        if (!fallbackCtx) fallbackCtx = canvas.getContext('2d');
      }
    },
    { signal }
  );

  const renderFallback2D = (
    ctx: CanvasRenderingContext2D,
    metrics: ViewportMetrics,
    viewAz: number,
    lighting: SkyLighting,
    cloudTime: number,
    weather: ResolvedSkyWeather,
    lightningPulse: number,
    lightningAz: number
  ) => {
    const { width, height, dpr, horizonY } = metrics;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const { sunAlt, sunAz, dayFactor, goldenFactor, nightFactor } = lighting;
    const sunDelta = Math.abs(wrap180(viewAz - sunAz));
    const sunward = clamp01(1 - sunDelta / 120);
    const coverNorm = clamp01(weather.cloudCover / 100);

    const zenithDay: RGB = [34, 98, 168];
    const zenithGold: RGB = [34, 58, 118];
    const zenithNight: RGB = [6, 11, 22];
    const zenith = lerpRgb(
      lerpRgb(zenithNight, zenithGold, clamp01(goldenFactor + dayFactor * 0.4)),
      zenithDay,
      dayFactor
    );

    const horDay: RGB = [201, 223, 240];
    const horGold: RGB = lerpRgb([58, 74, 122], [250, 174, 92], sunward);
    const horNight: RGB = [20, 32, 56];
    const horizonCol = lerpRgb(
      lerpRgb(horNight, horGold, clamp01(goldenFactor + smoothstep(-10, 0, sunAlt) * 0.5)),
      horDay,
      dayFactor
    );

    const grad = ctx.createLinearGradient(0, 0, 0, horizonY + 30);
    grad.addColorStop(0, rgbStr(zenith));
    if (goldenFactor > 0.15) {
      const midCol = lerpRgb([72, 92, 145], [216, 140, 130], sunward);
      grad.addColorStop(0.55, rgbStr(midCol));
    }
    grad.addColorStop(1, rgbStr(horizonCol));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    if (weather.overcastFactor > 0.01) {
      const washCol = lerpRgb(
        lerpRgb([14, 19, 32], [116, 102, 112], goldenFactor),
        [158, 171, 189],
        dayFactor
      );
      ctx.fillStyle = rgbStr(washCol, weather.overcastFactor * 0.45);
      ctx.fillRect(0, 0, width, height);
    }

    if (sunAlt > -5) {
      const sunProj = projectSkyPoint(sunAz, Math.max(sunAlt, -2), viewAz, metrics);
      const glowR = Math.max(width, height) * 0.55;
      const sunGlow = ctx.createRadialGradient(
        sunProj.x,
        sunProj.y,
        4,
        sunProj.x,
        sunProj.y,
        glowR
      );
      const glowCol: RGB = goldenFactor > 0.35 ? [255, 178, 92] : [255, 242, 210];
      sunGlow.addColorStop(
        0,
        rgbStr(glowCol, 0.48 * smoothstep(-5, 6, sunAlt) * (1 - weather.overcastFactor * 0.65))
      );
      sunGlow.addColorStop(1, rgbStr(glowCol, 0));
      ctx.fillStyle = sunGlow;
      ctx.fillRect(0, 0, width, horizonY + 20);
    }

    if (nightFactor > 0.25 && coverNorm < 0.9) {
      ctx.save();
      ctx.translate(width * 0.5, horizonY * 0.45);
      ctx.rotate(-0.48);
      const mwGrad = ctx.createLinearGradient(0, -90, 0, 90);
      mwGrad.addColorStop(0, 'rgba(62,78,122,0)');
      mwGrad.addColorStop(
        0.5,
        `rgba(62,78,122,${(0.22 * nightFactor * (1 - coverNorm * 0.85)).toFixed(3)})`
      );
      mwGrad.addColorStop(1, 'rgba(62,78,122,0)');
      ctx.fillStyle = mwGrad;
      ctx.fillRect(-width, -90, width * 2, 180);
      ctx.restore();
    }

    let cloudShadowCol: RGB = lerpRgb(
      lerpRgb([22, 34, 58], [148, 92, 114], goldenFactor),
      [168, 184, 212],
      dayFactor
    );
    let cloudLitCol: RGB = lerpRgb(
      lerpRgb([68, 88, 126], [255, 198, 120], goldenFactor),
      [255, 251, 242],
      dayFactor
    );
    if (weather.stormFactor > 0.01) {
      const stormBase = lerpRgb([14, 18, 30], [36, 44, 60], dayFactor);
      const stormRim = lerpRgb([38, 48, 70], [82, 95, 120], dayFactor);
      cloudShadowCol = lerpRgb(cloudShadowCol, stormBase, weather.stormFactor * 0.85);
      cloudLitCol = lerpRgb(cloudLitCol, stormRim, weather.stormFactor * 0.8);
    }

    const nightCloudScale = lerp(1.0, 0.32 + 0.38 * lighting.moonFrac + weather.stormFactor * 0.2, nightFactor);
    const covOpacity = smoothstep(0.02, 0.25, coverNorm) * lerp(0.45, 1.15, coverNorm);

    // High wispy cirrus streaks wrapping 360°
    const cirrusAlpha = lerp(0.14, 0.28, dayFactor + goldenFactor * 0.65) * nightCloudScale * covOpacity;
    const cirrusCount = Math.round(lerp(2, 12, coverNorm));
    for (let i = 0; i < cirrusCount; i++) {
      const baseAz = wrap360(i * (360 / Math.max(1, cirrusCount)) + 11 + cloudTime * 0.45);
      const dAz = wrap180(baseAz - viewAz);
      if (Math.abs(dAz) > 80) continue;
      const cx = width * (0.5 + dAz / FOV_DEG);
      const cy = horizonY * (0.14 + ((i * 29) % 100) / 310);
      const rw = 115 + (i % 3) * 42;
      const rh = 7 + (i % 2) * 4;
      const cg = ctx.createRadialGradient(cx, cy, 1, cx, cy, rw);
      cg.addColorStop(0, rgbStr(cloudLitCol, cirrusAlpha));
      cg.addColorStop(1, rgbStr(cloudLitCol, 0));
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.08 + (i % 3) * 0.04);
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Layered multi-puff West Texas cumulus banks wrapping 360°
    const cumulusAlpha = clamp01(lerp(0.28, 0.56, dayFactor + goldenFactor * 0.6) * nightCloudScale * covOpacity);
    const bankCount = Math.round(lerp(0, 18, clamp01(coverNorm + weather.stormFactor * 0.25)));
    for (let i = 0; i < bankCount; i++) {
      const baseAz = wrap360(i * (360 / Math.max(1, bankCount)) + cloudTime * 0.72 + (i % 3) * 5);
      const dAz = wrap180(baseAz - viewAz);
      if (Math.abs(dAz) > 82) continue;
      const cx = width * (0.5 + dAz / FOV_DEG);
      const cy = horizonY * (0.28 + ((i * 41) % 100) / 215);
      const span = (56 + (i % 4) * 20) * lerp(0.85, 1.32, coverNorm);
      const sunShift = Math.sin(((sunAz - baseAz) * Math.PI) / 180) * 8;

      const puffs: ReadonlyArray<readonly [number, number, number, number, boolean]> = [
        [-span * 0.44, 4, span * 0.42, 12, false],
        [span * 0.42, 5, span * 0.38, 11, false],
        [0, 3, span * 0.54, 15, false],
        [-span * 0.22 + sunShift * 0.4, -5, span * 0.36, 13, true],
        [span * 0.16 + sunShift * 0.5, -7, span * 0.40, 15, true],
      ];

      for (const [ox, oy, rx, ry, isTop] of puffs) {
        const px = cx + ox;
        const py = cy + oy;
        const col = isTop ? cloudLitCol : cloudShadowCol;
        const a = isTop ? cumulusAlpha : cumulusAlpha * 0.76;
        const pg = ctx.createRadialGradient(px, py - ry * 0.25, ry * 0.15, px, py, rx);
        pg.addColorStop(0, rgbStr(col, a));
        pg.addColorStop(0.58, rgbStr(col, a * 0.55));
        pg.addColorStop(1, rgbStr(col, 0));
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (lightningPulse > 0.01) {
      const dAz = wrap180(lightningAz - viewAz);
      const cx = width * (0.5 + dAz / FOV_DEG);
      const flashGrad = ctx.createRadialGradient(cx, horizonY * 0.45, 8, cx, horizonY * 0.45, width * 0.75);
      flashGrad.addColorStop(0, `rgba(205, 224, 255, ${(lightningPulse * 0.48).toFixed(3)})`);
      flashGrad.addColorStop(1, `rgba(180, 205, 255, ${(lightningPulse * 0.12).toFixed(3)})`);
      ctx.fillStyle = flashGrad;
      ctx.fillRect(0, 0, width, horizonY);
    }

    ctx.restore();
  };

  return {
    render(metrics, viewAz, lighting, cloudTime, lstRad, weather, lightningPulse, lightningAz, sceneFallbackCtx) {
      if (gl && program && vao && !contextLost) {
        const w = Math.max(1, Math.round(metrics.width * metrics.dpr));
        const h = Math.max(1, Math.round(metrics.height * metrics.dpr));
        gl.viewport(0, 0, w, h);
        gl.useProgram(program);
        gl.bindVertexArray(vao);
        gl.uniform2f(uRes, metrics.width, metrics.height);
        gl.uniform1f(uViewAz, viewAz);
        gl.uniform1f(uSunAz, lighting.sunAz);
        gl.uniform1f(uSunAlt, lighting.sunAlt);
        gl.uniform1f(uMoonAz, lighting.moonAz);
        gl.uniform1f(uMoonAlt, lighting.moonAlt);
        gl.uniform1f(uMoonFrac, lighting.moonFrac);
        gl.uniform1f(uCloudTime, cloudTime);
        gl.uniform1f(uLstRad, lstRad);
        gl.uniform1f(uHorizonRatio, metrics.horizonRatio);
        gl.uniform1f(uFovDeg, FOV_DEG);
        gl.uniform1f(uCloudCover, clamp01(weather.cloudCover / 100));
        gl.uniform1f(uOvercast, weather.overcastFactor);
        gl.uniform1f(uStorm, weather.stormFactor);
        gl.uniform1f(uLightning, lightningPulse);
        gl.uniform1f(uLightningAz, lightningAz);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.bindVertexArray(null);
      } else {
        const targetCtx = fallbackCtx ?? sceneFallbackCtx ?? null;
        if (targetCtx) {
          renderFallback2D(
            targetCtx,
            metrics,
            viewAz,
            lighting,
            cloudTime,
            weather,
            lightningPulse,
            lightningAz
          );
        }
      }
    },

    destroy() {
      if (gl) {
        if (program) gl.deleteProgram(program);
        if (vbo) gl.deleteBuffer(vbo);
        if (vao) gl.deleteVertexArray(vao);
        loseExt?.loseContext();
      }
      gl = null;
      program = null;
      vao = null;
      vbo = null;
      loseExt = null;
      fallbackCtx = null;
    },
  };
}

// ---------------------------------------------------------------------------
// Layer 2A: Astronomical Sky (24h Paths, Stars, Constellations, Meteor, Planets, Sun, Moon)
// ---------------------------------------------------------------------------

const CHICAGO_DAY_FMT =
  typeof Intl !== 'undefined'
    ? new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Chicago',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      })
    : null;

const CHICAGO_TIME_FMT =
  typeof Intl !== 'undefined'
    ? new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Chicago',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      })
    : null;

function getBreckenridgeDayInfo(date: Date): { dayKey: string; midnightMs: number } {
  if (CHICAGO_DAY_FMT) {
    try {
      const parts = CHICAGO_DAY_FMT.formatToParts(date);
      const getNum = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? NaN);
      const getStr = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
      const y = getStr('year');
      const m = getStr('month');
      const d = getStr('day');
      const hh = getNum('hour');
      const mm = getNum('minute');
      const ss = getNum('second');
      if (y && m && d && Number.isFinite(hh) && Number.isFinite(mm) && Number.isFinite(ss)) {
        const elapsedMs = ((hh % 24) * 3600 + mm * 60 + ss) * 1000;
        const midnightMs = Math.round((date.valueOf() - elapsedMs) / 60_000) * 60_000;
        return { dayKey: `${y}-${m}-${d}`, midnightMs };
      }
    } catch {
      // Fallback below
    }
  }
  const offsetMs = 6 * 3600 * 1000;
  const shifted = new Date(date.valueOf() - offsetMs);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  const midnightMs =
    Date.UTC(y, shifted.getUTCMonth(), shifted.getUTCDate(), 0, 0, 0) + offsetMs;
  return { dayKey: `${y}-${m}-${d}`, midnightMs };
}

function formatLocalShortTime(tMs: number): string {
  const dt = new Date(tMs);
  if (CHICAGO_TIME_FMT) {
    try {
      return CHICAGO_TIME_FMT.format(dt)
        .replace(/\s*AM$/i, 'a')
        .replace(/\s*PM$/i, 'p');
    } catch {
      // Fallback below
    }
  }
  const h24 = dt.getHours();
  const ap = h24 >= 12 ? 'p' : 'a';
  const h12 = h24 % 12 || 12;
  const min = String(dt.getMinutes()).padStart(2, '0');
  return `${h12}:${min}${ap}`;
}

function buildDailyCelestialPaths(date: Date): DailyCelestialPaths {
  const { dayKey, midnightMs } = getBreckenridgeDayInfo(date);
  const stepMs = 15 * 60_000;
  const count = 97; // 24 hours in 15-minute intervals

  const sunSamples: CelestialSample[] = [];
  const moonSamples: CelestialSample[] = [];

  for (let i = 0; i < count; i++) {
    const tMs = midnightMs + i * stepMs;
    const sampleDate = new Date(tMs);
    const sp = sunPosition(sampleDate, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    const mp = moonPosition(sampleDate, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    sunSamples.push({ az: wrap360(sp.azimuth), alt: sp.altitude, tMs });
    moonSamples.push({ az: wrap360(mp.azimuth), alt: mp.altitude, tMs });
  }

  const analyze = (samples: readonly CelestialSample[]) => {
    let rise: CelestialCrossing | null = null;
    let set: CelestialCrossing | null = null;
    let peak: CelestialCrossing | null = null;
    let maxAlt = -90;

    for (let i = 0; i < samples.length; i++) {
      const cur = samples[i];
      if (cur.alt > maxAlt) {
        maxAlt = cur.alt;
        if (cur.alt > 0) {
          peak = { az: cur.az, alt: cur.alt, timeLabel: formatLocalShortTime(cur.tMs) };
        }
      }
      if (i === 0) continue;
      const prev = samples[i - 1];
      if (!rise && prev.alt < 0 && cur.alt >= 0) {
        const frac = (0 - prev.alt) / Math.max(1e-5, cur.alt - prev.alt);
        const az = wrap360(prev.az + wrap180(cur.az - prev.az) * frac);
        const tMs = prev.tMs + (cur.tMs - prev.tMs) * frac;
        rise = { az, alt: 0, timeLabel: formatLocalShortTime(tMs) };
      } else if (!set && prev.alt >= 0 && cur.alt < 0) {
        const frac = (0 - prev.alt) / Math.min(-1e-5, cur.alt - prev.alt);
        const az = wrap360(prev.az + wrap180(cur.az - prev.az) * frac);
        const tMs = prev.tMs + (cur.tMs - prev.tMs) * frac;
        set = { az, alt: 0, timeLabel: formatLocalShortTime(tMs) };
      }
    }

    return { rise, set, peak };
  };

  const sunMeta = analyze(sunSamples);
  const moonMeta = analyze(moonSamples);

  return {
    dayKey,
    sunSamples,
    moonSamples,
    sunrise: sunMeta.rise,
    solarNoon: sunMeta.peak,
    sunset: sunMeta.set,
    moonrise: moonMeta.rise,
    moonPeak: moonMeta.peak,
    moonset: moonMeta.set,
  };
}

function drawAboveHorizonPath(
  ctx: CanvasRenderingContext2D,
  samples: readonly CelestialSample[],
  viewAz: number,
  metrics: ViewportMetrics,
  strokeStyle: string,
  lineWidth: number,
  dash: number[]
): void {
  if (samples.length < 2) return;

  ctx.save();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.setLineDash(dash);

  const visiblePoints: Array<{ az: number; alt: number } | null> = [];
  for (let i = 0; i < samples.length; i++) {
    const cur = samples[i];
    if (i > 0) {
      const prev = samples[i - 1];
      if (prev.alt < 0 && cur.alt >= 0) {
        const frac = (0 - prev.alt) / Math.max(1e-5, cur.alt - prev.alt);
        visiblePoints.push({
          az: wrap360(prev.az + wrap180(cur.az - prev.az) * frac),
          alt: 0,
        });
      } else if (prev.alt >= 0 && cur.alt < 0) {
        const frac = (0 - prev.alt) / Math.min(-1e-5, cur.alt - prev.alt);
        visiblePoints.push({
          az: wrap360(prev.az + wrap180(cur.az - prev.az) * frac),
          alt: 0,
        });
        visiblePoints.push(null);
      }
    }
    if (cur.alt >= 0) {
      visiblePoints.push({ az: cur.az, alt: cur.alt });
    } else if (visiblePoints.length > 0 && visiblePoints[visiblePoints.length - 1] !== null) {
      visiblePoints.push(null);
    }
  }

  ctx.beginPath();
  let penDown = false;
  let prevX = 0;

  for (const pt of visiblePoints) {
    if (!pt) {
      penDown = false;
      continue;
    }
    const proj = projectSkyPoint(pt.az, pt.alt, viewAz, metrics);
    if (!penDown || Math.abs(proj.x - prevX) > metrics.width * 0.45) {
      ctx.moveTo(proj.x, proj.y);
    } else {
      ctx.lineTo(proj.x, proj.y);
    }
    prevX = proj.x;
    penDown = true;
  }
  ctx.stroke();
  ctx.restore();
}

function drawCelestialPathArcs(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number,
  lighting: SkyLighting,
  paths: DailyCelestialPaths
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, metrics.width, metrics.horizonY + 4);
  ctx.clip();

  const sunAlpha = lerp(0.18, 0.46, smoothstep(-8, 4, lighting.sunAlt));
  drawAboveHorizonPath(
    ctx,
    paths.sunSamples,
    viewAz,
    metrics,
    `rgba(255, 220, 145, ${sunAlpha.toFixed(3)})`,
    1.25,
    [2, 5]
  );

  const moonAlpha = lerp(0.20, 0.48, smoothstep(6, -6, lighting.sunAlt));
  drawAboveHorizonPath(
    ctx,
    paths.moonSamples,
    viewAz,
    metrics,
    `rgba(198, 214, 248, ${moonAlpha.toFixed(3)})`,
    1.15,
    [2, 6]
  );

  ctx.restore();
}

function skylineClearancePx(azDeg: number, metrics: ViewportMetrics): number {
  const az = wrap360(azDeg);
  const stripDrawH = (metrics.height - metrics.horizonY) / (1 - PANO_HORIZON_FRAC);
  // Burch Hotel tower + neon B sign (236°-264°)
  if (az >= 236 && az <= 264) return Math.max(92, stripDrawH * 0.58);
  // Stephens County Courthouse & downtown roofs (264°-281°)
  if (az > 264 && az < 281) return Math.max(64, stripDrawH * 0.36);
  // Oil Derrick & Breckenridge Water Tower (281°-312°)
  if (az >= 281 && az <= 312) return Math.max(84, stripDrawH * 0.48);
  // North Ranch Barn & Windmill (352°-18°)
  if (az >= 352 || az <= 18) return Math.max(44, stripDrawH * 0.25);
  // South Oak Meadow live-oak canopy (184°-218°)
  if (az >= 184 && az <= 218) return Math.max(42, stripDrawH * 0.23);
  return Math.max(24, stripDrawH * 0.12);
}

function drawCelestialPathLabels(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number,
  lighting: SkyLighting,
  paths: DailyCelestialPaths,
  occupied: LabelBox[]
): void {
  const sunAlpha = lerp(0.58, 0.92, smoothstep(-10, 4, lighting.sunAlt));
  const moonAlpha = lerp(0.62, 0.92, smoothstep(8, -6, lighting.sunAlt));
  const uiScale = computeUiScale(metrics);
  const fontSize = Math.round(9.5 * uiScale * 10) / 10;
  const maxY = metrics.horizonY - 8;
  const topSafeY = Math.round(52 * uiScale);

  // Reserve HUD pill zones so canvas celestial labels never collide with top-left/top-right HTML badges
  occupied.push(
    { x1: 0, y1: 0, x2: Math.min(metrics.width * 0.56, 300 * uiScale), y2: Math.round(84 * uiScale) },
    { x1: Math.max(0, metrics.width - 210 * uiScale), y1: 0, x2: metrics.width, y2: Math.round(48 * uiScale) }
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, metrics.width, metrics.horizonY + 4);
  ctx.clip();
  ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const markers: Array<{
    crossing: CelestialCrossing | null;
    prefix: string;
    color: string;
    border: string;
    alpha: number;
    isPeak: boolean;
  }> = [
    { crossing: paths.sunrise, prefix: 'RISE', color: '#ffe5a3', border: 'rgba(255, 214, 128, 0.38)', alpha: sunAlpha, isPeak: false },
    { crossing: paths.solarNoon, prefix: 'NOON', color: '#ffebb8', border: 'rgba(255, 224, 152, 0.38)', alpha: sunAlpha, isPeak: true },
    { crossing: paths.sunset, prefix: 'SET', color: '#ffd792', border: 'rgba(255, 188, 110, 0.38)', alpha: sunAlpha, isPeak: false },
    { crossing: paths.moonrise, prefix: 'MOONRISE', color: '#d8e6ff', border: 'rgba(182, 206, 250, 0.38)', alpha: moonAlpha, isPeak: false },
    { crossing: paths.moonset, prefix: 'MOONSET', color: '#d8e6ff', border: 'rgba(182, 206, 250, 0.38)', alpha: moonAlpha, isPeak: false },
  ];

  for (const m of markers) {
    if (!m.crossing) continue;
    const proj = projectSkyPoint(m.crossing.az, m.crossing.alt, viewAz, metrics);
    if (Math.abs(proj.deltaAz) > FOV_DEG * 0.46) continue;

    const clearance = skylineClearancePx(m.crossing.az, metrics);
    const text = `${m.prefix} ${m.crossing.timeLabel}`;
    const tw = ctx.measureText(text).width;
    const padX = Math.round(6 * uiScale);
    const pw = tw + padX * 2;
    const ph = Math.round(16 * uiScale);
    const baseY = m.isPeak
      ? Math.max(topSafeY, proj.y - Math.round(16 * uiScale))
      : Math.max(topSafeY, metrics.horizonY - clearance);
    const shiftX = Math.round(12 * uiScale);
    const candidates: LabelBox[] = [
      { x1: proj.x - pw * 0.5, y1: baseY - ph * 0.5, x2: proj.x + pw * 0.5, y2: baseY + ph * 0.5 },
      { x1: proj.x - pw * 0.5, y1: baseY - ph * 1.9, x2: proj.x + pw * 0.5, y2: baseY - ph * 0.9 },
      { x1: proj.x + shiftX, y1: baseY - ph * 0.5, x2: proj.x + shiftX + pw, y2: baseY + ph * 0.5 },
      { x1: proj.x - shiftX - pw, y1: baseY - ph * 0.5, x2: proj.x - shiftX, y2: baseY + ph * 0.5 },
      { x1: proj.x + shiftX, y1: baseY - ph * 1.9, x2: proj.x + shiftX + pw, y2: baseY - ph * 0.9 },
      { x1: proj.x - shiftX - pw, y1: baseY - ph * 1.9, x2: proj.x - shiftX, y2: baseY - ph * 0.9 },
    ];
    const placed = tryReserveLabelBox(occupied, candidates, metrics.width, maxY);
    if (!placed) continue;

    // Subtle tick / leader line from pill to horizon or peak dot
    ctx.globalAlpha = m.alpha * 0.72;
    ctx.strokeStyle = m.color;
    ctx.lineWidth = Math.max(1, 1.05 * uiScale);
    ctx.beginPath();
    if (m.isPeak) {
      ctx.arc(proj.x, proj.y, 2.3 * uiScale, 0, Math.PI * 2);
    } else if (clearance <= 28) {
      ctx.moveTo(proj.x, placed.y2 + 2);
      ctx.lineTo(proj.x, metrics.horizonY - 1);
    } else {
      ctx.setLineDash([2 * uiScale, 3 * uiScale]);
      ctx.moveTo(proj.x, placed.y2 + 2);
      ctx.lineTo(proj.x, Math.min(metrics.horizonY - 2, placed.y2 + 16 * uiScale));
    }
    ctx.stroke();
    ctx.setLineDash([]);

    const rx = placed.x1;
    const ry = placed.y1;
    const cy = (placed.y1 + placed.y2) * 0.5;
    const radius = Math.round(5 * uiScale);

    ctx.globalAlpha = m.alpha;
    ctx.beginPath();
    ctx.roundRect(rx, ry, pw, ph, radius);
    ctx.fillStyle = 'rgba(10, 15, 26, 0.78)';
    ctx.fill();
    ctx.strokeStyle = m.border;
    ctx.lineWidth = Math.max(0.85, 0.85 * uiScale);
    ctx.stroke();

    ctx.fillStyle = m.color;
    ctx.fillText(text, rx + padX, cy + 0.5);
  }

  ctx.restore();
}

function drawMeteor(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number,
  meteor: MeteorState | null
): void {
  if (!meteor) return;
  const p = clamp01(meteor.age / meteor.duration);
  const fade = smoothstep(0, 0.16, p) * (1 - smoothstep(0.55, 1, p));
  if (fade <= 0.01) return;

  const azSpan = wrap180(meteor.endAz - meteor.startAz);
  const headAz = meteor.startAz + azSpan * p;
  const headAlt = lerp(meteor.startAlt, meteor.endAlt, p);
  const tailP = Math.max(0, p - 0.30);
  const tailAz = meteor.startAz + azSpan * tailP;
  const tailAlt = lerp(meteor.startAlt, meteor.endAlt, tailP);

  const head = projectSkyPoint(headAz, headAlt, viewAz, metrics);
  const tail = projectSkyPoint(tailAz, tailAlt, viewAz, metrics);
  if (Math.abs(head.deltaAz) > FOV_DEG * 0.6 && Math.abs(tail.deltaAz) > FOV_DEG * 0.6) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, metrics.width, metrics.horizonY);
  ctx.clip();

  const grad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
  grad.addColorStop(0, 'rgba(214, 232, 255, 0)');
  grad.addColorStop(0.65, `rgba(255, 240, 205, ${(0.55 * fade).toFixed(3)})`);
  grad.addColorStop(1, `rgba(255, 255, 255, ${(0.95 * fade).toFixed(3)})`);

  ctx.strokeStyle = grad;
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(tail.x, tail.y);
  ctx.lineTo(head.x, head.y);
  ctx.stroke();

  ctx.fillStyle = `rgba(255, 255, 255, ${(0.95 * fade).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(head.x, head.y, 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawStarsAndConstellations(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number,
  starAlpha: number,
  deepNightBoost: number,
  animTime: number,
  prefersReducedMotion: boolean,
  stars: ProjectedStar[],
  constellations: ProjectedConstellation[],
  hoveredStarId: number | null
): {
  majorStarCandidates: Array<{ star: ProjectedStar; x: number; y: number; alpha: number }>;
  constellationCandidates: Array<{ name: string; x: number; y: number; alpha: number }>;
  hoverableStars: ScreenStar[];
} {
  const majorStarCandidates: Array<{ star: ProjectedStar; x: number; y: number; alpha: number }> = [];
  const constellationCandidates: Array<{ name: string; x: number; y: number; alpha: number }> = [];
  const hoverableStars: ScreenStar[] = [];

  if (starAlpha <= 0.01) {
    return { majorStarCandidates, constellationCandidates, hoverableStars };
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, metrics.width, metrics.horizonY + 8);
  ctx.clip();

  // 1. Delicate constellation guide lines (shown cleanly when >= 3 stars visible)
  ctx.lineWidth = 1.05;
  ctx.setLineDash([2.5, 3]);
  ctx.strokeStyle = `rgba(186, 212, 250, ${((0.23 + 0.13 * deepNightBoost) * starAlpha).toFixed(3)})`;
  for (const constellation of constellations) {
    const visibleVertices = new Map<number, { x: number; y: number }>();
    for (const seg of constellation.segments) {
      for (const st of [seg.from, seg.to]) {
        if (st.altitude <= 1 || visibleVertices.has(st.id)) continue;
        const p = projectSkyPoint(st.azimuth, st.altitude, viewAz, metrics);
        if (Math.abs(p.deltaAz) <= FOV_DEG * 0.54) {
          visibleVertices.set(st.id, { x: p.x, y: p.y });
        }
      }
    }
    if (visibleVertices.size < 3) continue;

    ctx.beginPath();
    for (const seg of constellation.segments) {
      if (seg.from.altitude < -4 && seg.to.altitude < -4) continue;
      const p1 = projectSkyPoint(seg.from.azimuth, seg.from.altitude, viewAz, metrics);
      const p2 = projectSkyPoint(seg.to.azimuth, seg.to.altitude, viewAz, metrics);
      const constCullDeg = FOV_DEG * 0.56 + 12;
      if (Math.abs(p1.deltaAz) > constCullDeg && Math.abs(p2.deltaAz) > constCullDeg) continue;
      if (Math.abs(p1.deltaAz - p2.deltaAz) > 110) continue;
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
    }
    ctx.stroke();

    // Centroid for faint constellation tag
    let sumX = 0;
    let sumY = 0;
    for (const v of visibleVertices.values()) {
      sumX += v.x;
      sumY += v.y;
    }
    const cx = sumX / visibleVertices.size;
    const cy = sumY / visibleVertices.size;
    const centroidAz = wrap360(viewAz + (cx / Math.max(1, metrics.width) - 0.5) * FOV_DEG);
    const maxConstY = metrics.horizonY - skylineClearancePx(centroidAz, metrics) - 8;
    if (cx >= 28 && cx <= metrics.width - 28 && cy >= 24 && cy <= maxConstY) {
      constellationCandidates.push({
        name: constellation.name.toUpperCase(),
        x: cx,
        y: cy,
        alpha: starAlpha,
      });
    }
  }
  ctx.setLineDash([]);

  // 2. Real Hipparcos stars with B-V spectral color + jewel-like major star diffraction spikes
  for (const star of stars) {
    if (star.altitude <= 0.3) continue;
    const pos = projectSkyPoint(star.azimuth, star.altitude, viewAz, metrics);
    if (Math.abs(pos.deltaAz) > FOV_DEG * 0.56) continue;

    const twinkle = prefersReducedMotion
      ? 1.0
      : 0.85 + 0.15 * Math.sin(animTime * 2.2 + star.id * 0.37);
    const horizonFade = smoothstep(0.3, 8.0, star.altitude);
    const magNorm = clamp01((3.4 - star.mag) / 4.8);
    const isMajorStar = (star.mag <= 1.35 || star.id === POLARIS_HIP_ID) && Boolean(star.name);
    const radius = isMajorStar ? 1.55 + magNorm * 1.45 : 0.85 + magNorm * 1.45;
    const alpha = clamp01(
      starAlpha * horizonFade * twinkle * (0.52 + 0.48 * magNorm + 0.08 * deepNightBoost)
    );

    if (isMajorStar) {
      const [sr, sg, sb] = hexToRgb(star.color);
      // Crisp, jewel-like radial star halo (tightened so bright stars never bloom into giant discs)
      const haloR = radius * (3.6 + 0.45 * deepNightBoost);
      const halo = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, haloR);
      halo.addColorStop(0, `rgba(255, 255, 255, ${(Math.min(1, alpha * 0.95)).toFixed(3)})`);
      halo.addColorStop(0.24, `rgba(${sr}, ${sg}, ${sb}, ${(alpha * 0.44).toFixed(3)})`);
      halo.addColorStop(1, `rgba(${sr}, ${sg}, ${sb}, 0)`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Delicate tapered 4-point diffraction spikes
      const spikeLen = radius * (star.mag < 0.3 ? 4.8 : 3.8);
      const drawSpike = (dx: number, dy: number) => {
        const sgGrad = ctx.createLinearGradient(
          pos.x - dx * spikeLen,
          pos.y - dy * spikeLen,
          pos.x + dx * spikeLen,
          pos.y + dy * spikeLen
        );
        sgGrad.addColorStop(0, `rgba(${sr}, ${sg}, ${sb}, 0)`);
        sgGrad.addColorStop(0.5, `rgba(248, 252, 255, ${(Math.min(1, alpha * 0.78)).toFixed(3)})`);
        sgGrad.addColorStop(1, `rgba(${sr}, ${sg}, ${sb}, 0)`);
        ctx.strokeStyle = sgGrad;
        ctx.lineWidth = star.mag < 0.3 ? 1.0 : 0.8;
        ctx.beginPath();
        ctx.moveTo(pos.x - dx * spikeLen, pos.y - dy * spikeLen);
        ctx.lineTo(pos.x + dx * spikeLen, pos.y + dy * spikeLen);
        ctx.stroke();
      };
      drawSpike(1, 0);
      drawSpike(0, 1);

      const starClearY = metrics.horizonY - skylineClearancePx(star.azimuth, metrics) - 4;
      if (star.altitude > 6.5 && pos.y <= starClearY && Math.abs(pos.deltaAz) <= FOV_DEG * 0.47) {
        majorStarCandidates.push({ star, x: pos.x, y: pos.y, alpha });
      }
    }

    if (
      starAlpha > 0.12 &&
      star.name &&
      (star.mag <= 1.45 || star.id === POLARIS_HIP_ID) &&
      star.altitude > 3 &&
      Math.abs(pos.deltaAz) <= FOV_DEG * 0.54
    ) {
      hoverableStars.push({ star, x: pos.x, y: pos.y });
    }

    ctx.globalAlpha = alpha;
    ctx.fillStyle = isMajorStar ? '#ffffff' : star.color;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
    ctx.fill();

    if (isMajorStar) {
      ctx.globalAlpha = clamp01(alpha * 0.9);
      ctx.strokeStyle = star.color;
      ctx.lineWidth = 0.95;
      ctx.stroke();
    }

    if (hoveredStarId === star.id) {
      ctx.globalAlpha = clamp01(0.45 + alpha * 0.5);
      ctx.strokeStyle = '#e8f1ff';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, Math.max(10, radius * 3.4), 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  ctx.restore();
  return { majorStarCandidates, constellationCandidates, hoverableStars };
}

function drawSunAndCrepuscularRays(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number,
  lighting: SkyLighting,
  isHovered: boolean
): ScreenSun | null {
  if (lighting.sunAlt <= -4) return null;
  const pos = projectSkyPoint(lighting.sunAz, lighting.sunAlt, viewAz, metrics);
  if (Math.abs(pos.deltaAz) > FOV_DEG * 0.56 + 12) return null;

  const vis = smoothstep(-4, 3, lighting.sunAlt);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, metrics.width, metrics.horizonY + 18);
  ctx.clip();

  if (lighting.sunAlt > -3) {
    const rayAngles = [-0.42, -0.22, -0.04, 0.14, 0.34];
    const rayLength = metrics.height * 0.85;
    for (let i = 0; i < rayAngles.length; i++) {
      const ang = Math.PI * 0.5 + rayAngles[i];
      const spread = 0.055 + (i % 2) * 0.025;
      const x1 = pos.x + Math.cos(ang - spread) * rayLength;
      const y1 = pos.y + Math.sin(ang - spread) * rayLength;
      const x2 = pos.x + Math.cos(ang + spread) * rayLength;
      const y2 = pos.y + Math.sin(ang + spread) * rayLength;

      const grad = ctx.createLinearGradient(pos.x, pos.y, (x1 + x2) * 0.5, (y1 + y2) * 0.5);
      const rayAlpha = vis * (0.045 + lighting.goldenFactor * 0.055);
      grad.addColorStop(0, `rgba(255, 224, 162, ${(rayAlpha * 1.4).toFixed(3)})`);
      grad.addColorStop(0.5, `rgba(255, 206, 136, ${(rayAlpha * 0.5).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 206, 136, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.closePath();
      ctx.fill();
    }
  }

  const glowR = lerp(84, 58, lighting.dayFactor);
  const glow = ctx.createRadialGradient(pos.x, pos.y, 4, pos.x, pos.y, glowR);
  const coreCol: RGB = lerpRgb([255, 198, 118], [255, 252, 236], lighting.dayFactor);
  glow.addColorStop(0, rgbStr(coreCol, 0.95 * vis));
  glow.addColorStop(0.24, rgbStr([255, 212, 138], 0.55 * vis));
  glow.addColorStop(0.6, rgbStr([255, 178, 102], 0.18 * vis));
  glow.addColorStop(1, 'rgba(255,178,102,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, glowR, 0, Math.PI * 2);
  ctx.fill();

  const discR = lerp(12.5, 9.5, lighting.dayFactor);
  ctx.fillStyle = rgbStr(coreCol, vis);
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, discR, 0, Math.PI * 2);
  ctx.fill();

  if (isHovered && lighting.sunAlt >= -2) {
    ctx.strokeStyle = 'rgba(255, 240, 190, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, discR + 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
  if (lighting.sunAlt >= -2 && Math.abs(pos.deltaAz) <= FOV_DEG * 0.54) {
    return { x: pos.x, y: pos.y, alt: lighting.sunAlt, az: lighting.sunAz };
  }
  return null;
}

function drawMoon(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number,
  date: Date,
  lighting: SkyLighting,
  isHovered: boolean
): ScreenMoon | null {
  if (lighting.moonAlt <= -2) return null;
  const pos = projectSkyPoint(lighting.moonAz, lighting.moonAlt, viewAz, metrics);
  if (Math.abs(pos.deltaAz) > FOV_DEG * 0.56) return null;

  const { fraction, waxing } = moonIllumination(date);
  const altFade = smoothstep(-2, 4, lighting.moonAlt);
  const dayWash = lerp(1, 0.42, lighting.dayFactor);
  const alpha = clamp01(altFade * dayWash);
  const r = 9.5;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, metrics.width, metrics.horizonY + 12);
  ctx.clip();

  const haloR = r * 4.4;
  const halo = ctx.createRadialGradient(pos.x, pos.y, r * 0.6, pos.x, pos.y, haloR);
  halo.addColorStop(0, `rgba(222, 234, 255, ${(0.34 * alpha * (0.3 + 0.7 * fraction)).toFixed(3)})`);
  halo.addColorStop(1, 'rgba(222, 234, 255, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, haloR, 0, Math.PI * 2);
  ctx.fill();

  if (isHovered) {
    ctx.strokeStyle = 'rgba(224, 236, 255, 0.88)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r + 5.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = `rgba(28, 38, 59, ${(0.88 * alpha).toFixed(3)})`;
  ctx.fillRect(pos.x - r - 1, pos.y - r - 1, r * 2 + 2, r * 2 + 2);

  const litColor = lighting.moonAlt < 10 ? '#f6ebd4' : '#edf2ff';
  ctx.fillStyle = litColor;
  ctx.globalAlpha = alpha;

  if (fraction > 0.01) {
    const rx = Math.abs(1 - 2 * fraction) * r;
    const gibbous = fraction > 0.5;
    ctx.beginPath();
    if (waxing) {
      ctx.arc(pos.x, pos.y, r, -Math.PI / 2, Math.PI / 2, false);
      ctx.ellipse(pos.x, pos.y, rx, r, 0, Math.PI / 2, -Math.PI / 2, !gibbous);
    } else {
      ctx.arc(pos.x, pos.y, r, Math.PI / 2, (Math.PI * 3) / 2, false);
      ctx.ellipse(pos.x, pos.y, rx, r, 0, -Math.PI / 2, Math.PI / 2, !gibbous);
    }
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
  if (Math.abs(pos.deltaAz) <= FOV_DEG * 0.54) {
    return {
      x: pos.x,
      y: pos.y,
      alt: lighting.moonAlt,
      az: lighting.moonAz,
      fraction,
      waxing,
    };
  }
  return null;
}

function planetVisibilityAlpha(planet: ProjectedPlanet, sunAlt: number): number {
  if (planet.altitude <= 1 || planet.elongationDeg <= 7) return 0;
  const horizonFade = smoothstep(1, 5.5, planet.altitude);
  // Venus & Jupiter shine through bright dusk (sunAlt up to ~9 deg); others emerge below ~5 deg
  const isBrightDuskPlanet = planet.id === 'venus' || planet.id === 'jupiter';
  const twilightFade = isBrightDuskPlanet
    ? smoothstep(9.5, 1.5, sunAlt) * 0.48 + smoothstep(3.5, -5, sunAlt) * 0.52
    : smoothstep(5, -4.5, sunAlt);
  return clamp01(horizonFade * twilightFade);
}

function drawPlanets(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number,
  lighting: SkyLighting,
  planets: readonly ProjectedPlanet[],
  hoveredPlanetId: PlanetId | null,
  focusedPlanetId: PlanetId | null,
  focusRingAlpha: number,
  animTime: number
): {
  screenPlanets: ScreenPlanet[];
  planetLabels: Array<{ planet: ProjectedPlanet; x: number; y: number; alpha: number }>;
} {
  const screenPlanets: ScreenPlanet[] = [];
  const planetLabels: Array<{ planet: ProjectedPlanet; x: number; y: number; alpha: number }> = [];

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, metrics.width, metrics.horizonY + 8);
  ctx.clip();

  for (const planet of planets) {
    const alpha = planetVisibilityAlpha(planet, lighting.sunAlt);
    if (alpha <= 0.02) continue;

    const pos = projectSkyPoint(planet.azimuth, planet.altitude, viewAz, metrics);
    if (Math.abs(pos.deltaAz) > FOV_DEG * 0.55) continue;

    screenPlanets.push({ planet, x: pos.x, y: pos.y });
    planetLabels.push({ planet, x: pos.x, y: pos.y, alpha });

    const isHovered = hoveredPlanetId === planet.id;
    const isFocused = focusedPlanetId === planet.id && focusRingAlpha > 0.02;
    const [pr, pg, pb] = hexToRgb(planet.color);
    const magBoost = clamp01((2.0 - planet.magnitude) / 6.5);
    const coreR = (3.2 + magBoost * 1.8) * (isHovered ? 1.15 : 1);

    // Multi-layered luminous planetary aura (14-22 px)
    const outerHaloR = (14 + magBoost * 8) * (isHovered ? 1.18 : 1);
    const outerHalo = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, outerHaloR);
    outerHalo.addColorStop(0, `rgba(255, 255, 255, ${(alpha * 0.85).toFixed(3)})`);
    outerHalo.addColorStop(0.25, `rgba(${pr}, ${pg}, ${pb}, ${(alpha * 0.54).toFixed(3)})`);
    outerHalo.addColorStop(0.6, `rgba(${pr}, ${pg}, ${pb}, ${(alpha * 0.20).toFixed(3)})`);
    outerHalo.addColorStop(1, `rgba(${pr}, ${pg}, ${pb}, 0)`);
    ctx.fillStyle = outerHalo;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, outerHaloR, 0, Math.PI * 2);
    ctx.fill();

    // Saturn tilted elliptical rings (back arc, disc, front arc)
    const ringRx = 10 * (isHovered ? 1.12 : 1);
    const ringRy = 3.4 * (isHovered ? 1.12 : 1);
    const ringTilt = -0.38;
    if (planet.hasRings) {
      ctx.save();
      ctx.globalAlpha = alpha * 0.90;
      ctx.strokeStyle = '#f7e4a8';
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, ringRx, ringRy, ringTilt, Math.PI, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = alpha * 0.52;
      ctx.strokeStyle = '#fff4d2';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, ringRx * 0.78, ringRy * 0.78, ringTilt, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Crisp bright planet disc core
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = planet.color;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, coreR, 0, Math.PI * 2);
    ctx.fill();

    // Specular bright inner core
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.arc(pos.x - coreR * 0.15, pos.y - coreR * 0.15, coreR * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (planet.hasRings) {
      ctx.save();
      ctx.globalAlpha = alpha * 0.96;
      ctx.strokeStyle = '#f7e4a8';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, ringRx, ringRy, ringTilt, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
    }

    // Soft golden highlight ring when focusPlanet() is active
    if (isFocused) {
      const ringPulse = 1 + 0.1 * Math.sin(animTime * 4.5);
      const ringR = Math.max(coreR * 3.6 + 5, 17) * ringPulse;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 217, 125, ${(0.88 * focusRingAlpha * alpha).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
  return { screenPlanets, planetLabels };
}

interface PlacedPlanetLabel {
  planet: ProjectedPlanet;
  x: number;
  y: number;
  alpha: number;
  label: string;
  placed: LabelBox;
  pw: number;
  ph: number;
}

function drawSkyLabelsNonOverlapping(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  occupied: LabelBox[],
  deepNightBoost: number,
  planetLabels: ReadonlyArray<{ planet: ProjectedPlanet; x: number; y: number; alpha: number }>,
  majorStars: ReadonlyArray<{ star: ProjectedStar; x: number; y: number; alpha: number }>,
  constellations: ReadonlyArray<{ name: string; x: number; y: number; alpha: number }>
): PlacedPlanetLabel[] {
  const placedPlanets: PlacedPlanetLabel[] = [];
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, metrics.width, metrics.horizonY + 4);
  ctx.clip();
  ctx.lineJoin = 'round';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const maxY = metrics.horizonY - 6;

  // 1. Reserve planet pill boxes first (highest priority after ISS);
  // actual pills are painted in a foreground pass above the Breckenridge skyline
  // so planet titles never get stuck behind tall buildings or trees.
  ctx.font = '600 11px system-ui, -apple-system, sans-serif';
  for (const item of planetLabels) {
    const label = `${item.planet.name} · ${Math.round(item.planet.altitude)}°`;
    const tw = ctx.measureText(label).width;
    const pw = tw + 12;
    const ph = 17;
    const ox = item.planet.hasRings ? 14 : 11;
    const candidates: LabelBox[] = [
      { x1: item.x + ox, y1: item.y - ph * 0.5, x2: item.x + ox + pw, y2: item.y + ph * 0.5 },
      { x1: item.x - ox - pw, y1: item.y - ph * 0.5, x2: item.x - ox, y2: item.y + ph * 0.5 },
      { x1: item.x - pw * 0.5, y1: item.y - 24, x2: item.x + pw * 0.5, y2: item.y - 7 },
      { x1: item.x - pw * 0.5, y1: item.y + 9, x2: item.x + pw * 0.5, y2: item.y + 26 },
    ];
    const placed = tryReserveLabelBox(occupied, candidates, metrics.width, maxY);
    if (!placed) continue;

    placedPlanets.push({
      planet: item.planet,
      x: item.x,
      y: item.y,
      alpha: item.alpha,
      label,
      placed,
      pw,
      ph,
    });
  }

  // 2. Major bright star names (sorted brightest first, Polaris prioritized)
  const sortedStars = majorStars.slice().sort((a, b) => {
    if (a.star.id === POLARIS_HIP_ID) return -1;
    if (b.star.id === POLARIS_HIP_ID) return 1;
    return a.star.mag - b.star.mag;
  });

  ctx.font = '500 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
  for (const item of sortedStars) {
    const label = item.star.name;
    if (!label) continue;
    const tw = ctx.measureText(label).width;
    const h = 13;
    const candidates: LabelBox[] = [
      { x1: item.x + 9, y1: item.y - h * 0.5, x2: item.x + 9 + tw, y2: item.y + h * 0.5 },
      { x1: item.x - 9 - tw, y1: item.y - h * 0.5, x2: item.x - 9, y2: item.y + h * 0.5 },
      { x1: item.x - tw * 0.5, y1: item.y - 18, x2: item.x + tw * 0.5, y2: item.y - 5 },
    ];
    const placed = tryReserveLabelBox(occupied, candidates, metrics.width, maxY);
    if (!placed) continue;

    const cy = (placed.y1 + placed.y2) * 0.5;
    ctx.globalAlpha = clamp01(item.alpha * (0.88 + 0.12 * deepNightBoost));
    ctx.strokeStyle = 'rgba(6, 10, 20, 0.86)';
    ctx.lineWidth = 3.0;
    ctx.strokeText(label, placed.x1, cy);
    ctx.fillStyle = item.star.id === POLARIS_HIP_ID ? '#e6efff' : item.star.color;
    ctx.fillText(label, placed.x1, cy);
  }

  // 3. Faint constellation name tags
  ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
  for (const c of constellations) {
    const tw = ctx.measureText(c.name).width;
    const h = 12;
    const candidates: LabelBox[] = [
      { x1: c.x - tw * 0.5, y1: c.y - h * 0.5, x2: c.x + tw * 0.5, y2: c.y + h * 0.5 },
      { x1: c.x - tw * 0.5, y1: c.y - 18, x2: c.x + tw * 0.5, y2: c.y - 6 },
    ];
    const placed = tryReserveLabelBox(occupied, candidates, metrics.width, maxY);
    if (!placed) continue;

    const cy = (placed.y1 + placed.y2) * 0.5;
    ctx.globalAlpha = clamp01(c.alpha * (0.60 + 0.16 * deepNightBoost));
    ctx.strokeStyle = 'rgba(6, 10, 20, 0.78)';
    ctx.lineWidth = 2.6;
    ctx.strokeText(c.name, placed.x1, cy);
    ctx.fillStyle = '#bdd4f8';
    ctx.fillText(c.name, placed.x1, cy);
  }

  ctx.restore();
  return placedPlanets;
}

function drawPlanetLabelsForeground(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  placedPlanets: ReadonlyArray<PlacedPlanetLabel>
): void {
  if (placedPlanets.length === 0) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, metrics.width, metrics.horizonY + 8);
  ctx.clip();
  ctx.lineJoin = 'round';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '600 11px system-ui, -apple-system, sans-serif';

  for (const item of placedPlanets) {
    const [pr, pg, pb] = hexToRgb(item.planet.color);
    const pillAlpha = clamp01(0.48 + item.alpha * 0.52);
    const cy = (item.placed.y1 + item.placed.y2) * 0.5;

    // Subtle translucent ring at the planet's sky coordinate so when a planet sits
    // behind a tall building or oak silhouette, its exact position still reads cleanly.
    ctx.save();
    ctx.globalAlpha = pillAlpha * 0.34;
    ctx.strokeStyle = `rgba(${pr}, ${pg}, ${pb}, 0.85)`;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.arc(item.x, item.y, item.planet.hasRings ? 8 : 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Foreground frosted-glass pill floating cleanly in front of buildings
    ctx.save();
    ctx.globalAlpha = pillAlpha;
    ctx.shadowColor = 'rgba(4, 8, 18, 0.55)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 1;
    ctx.fillStyle = 'rgba(8, 13, 24, 0.84)';
    ctx.strokeStyle = `rgba(${pr}, ${pg}, ${pb}, 0.55)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(item.placed.x1, item.placed.y1, item.pw, item.ph, 8);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = pillAlpha;
    ctx.fillStyle = item.planet.color;
    ctx.fillText(item.label, item.placed.x1 + 6, cy + 0.5);
    ctx.restore();
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Layer 2B: Clean ISS-Only Trajectory & Beacon Renderer
// ---------------------------------------------------------------------------

const ISS_COLOR = '#ffd97d';

function splitWrapSegments(
  points: readonly SatellitePoint[],
  viewAz: number,
  metrics: ViewportMetrics
): Array<Array<{ x: number; y: number; alt: number; sunlit: boolean }>> {
  const segments: Array<Array<{ x: number; y: number; alt: number; sunlit: boolean }>> = [];
  let current: Array<{ x: number; y: number; alt: number; sunlit: boolean }> = [];
  let prevDeltaAz: number | null = null;

  for (const pt of points) {
    const proj = projectSkyPoint(pt.az, pt.alt, viewAz, metrics);
    if (prevDeltaAz !== null && Math.abs(proj.deltaAz - prevDeltaAz) > 120) {
      if (current.length > 1) segments.push(current);
      current = [];
    }
    current.push({ x: proj.x, y: proj.y, alt: pt.alt, sunlit: pt.sunlit });
    prevDeltaAz = proj.deltaAz;
  }
  if (current.length > 1) segments.push(current);
  return segments;
}

function drawIssTrajectory(
  ctx: CanvasRenderingContext2D,
  points: readonly SatellitePoint[],
  viewAz: number,
  metrics: ViewportMetrics,
  highlighted: boolean
): void {
  const segments = splitWrapSegments(points, viewAz, metrics);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, metrics.width, metrics.horizonY + 4);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const seg of segments) {
    let idx = 0;
    while (idx < seg.length - 1) {
      const runSunlit = seg[idx].sunlit;
      let endIdx = idx + 1;
      while (endIdx < seg.length && seg[endIdx].sunlit === runSunlit) {
        endIdx++;
      }
      const sliceEnd = Math.min(endIdx, seg.length - 1);

      ctx.beginPath();
      ctx.moveTo(seg[idx].x, seg[idx].y);
      for (let k = idx + 1; k <= sliceEnd; k++) {
        ctx.lineTo(seg[k].x, seg[k].y);
      }

      if (runSunlit) {
        ctx.setLineDash([]);
        ctx.shadowColor = ISS_COLOR;
        ctx.shadowBlur = highlighted ? 14 : 8;
        ctx.strokeStyle = ISS_COLOR;
        ctx.globalAlpha = highlighted ? 0.96 : 0.72;
        ctx.lineWidth = highlighted ? 2.6 : 1.75;
        ctx.stroke();
      } else {
        ctx.setLineDash([4, 5]);
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(148, 168, 200, 0.56)';
        ctx.globalAlpha = highlighted ? 0.8 : 0.5;
        ctx.lineWidth = highlighted ? 1.6 : 1.2;
        ctx.stroke();
      }

      idx = sliceEnd;
    }

    // Directional travel chevrons along the arc
    ctx.setLineDash([]);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = ISS_COLOR;
    ctx.globalAlpha = highlighted ? 0.92 : 0.65;
    ctx.lineWidth = 1.3;
    const step = Math.max(4, Math.floor(seg.length / 4));
    for (let i = step; i < seg.length - 1; i += step) {
      const a = seg[i - 1];
      const b = seg[i];
      if (b.x < -20 || b.x > metrics.width + 20) continue;
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const len = highlighted ? 6.5 : 5;
      ctx.beginPath();
      ctx.moveTo(b.x - Math.cos(ang - 0.52) * len, b.y - Math.sin(ang - 0.52) * len);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(b.x - Math.cos(ang + 0.52) * len, b.y - Math.sin(ang + 0.52) * len);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawFocusedPassBadges(
  ctx: CanvasRenderingContext2D,
  pass: VisiblePass,
  viewAz: number,
  metrics: ViewportMetrics,
  suppressPeakLabel: boolean,
  occupiedBoxes: LabelBox[]
): void {
  const riseProj = projectSkyPoint(pass.riseAz, 0, viewAz, metrics);
  const setProj = projectSkyPoint(pass.setAz, 0, viewAz, metrics);
  const peakProj = projectSkyPoint(pass.peakAz, pass.peakAlt, viewAz, metrics);

  ctx.save();
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textBaseline = 'middle';

  const drawTick = (x: number, label: string) => {
    if (x < 12 || x > metrics.width - 12) return;
    ctx.strokeStyle = ISS_COLOR;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, metrics.horizonY - 7);
    ctx.lineTo(x, metrics.horizonY + 4);
    ctx.stroke();

    ctx.fillStyle = 'rgba(10, 16, 28, 0.82)';
    const w = ctx.measureText(label).width + 10;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, metrics.horizonY - 24, w, 15, 4);
    ctx.fill();

    ctx.fillStyle = ISS_COLOR;
    ctx.textAlign = 'center';
    ctx.fillText(label, x, metrics.horizonY - 16.5);
  };

  drawTick(riseProj.x, 'RISE');
  drawTick(setProj.x, 'SET');

  if (!suppressPeakLabel && peakProj.x >= 16 && peakProj.x <= metrics.width - 16) {
    const badge = `ISS · ${Math.round(pass.peakAlt)}° Peak`;
    const bw = ctx.measureText(badge).width + 14;
    const bx = clamp(peakProj.x - bw / 2, 8, metrics.width - bw - 8);
    const by = peakProj.y < 34 ? peakProj.y + 10 : peakProj.y - 26;

    occupiedBoxes.push({ x1: bx, y1: by, x2: bx + bw, y2: by + 19 });

    ctx.fillStyle = ISS_COLOR;
    ctx.beginPath();
    ctx.arc(peakProj.x, peakProj.y, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(10, 16, 28, 0.88)';
    ctx.strokeStyle = ISS_COLOR;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, 19, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fbff';
    ctx.textAlign = 'center';
    ctx.fillText(badge, bx + bw / 2, by + 9.5);
  }

  ctx.restore();
}

function drawIssBackArcs(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number,
  tracks: readonly SatelliteTrack[],
  focusedPass: VisiblePass | null,
  isHovered: boolean,
  occupiedBoxes: LabelBox[]
): { combinedPeakSatId: number | null } {
  let combinedPeakSatId: number | null = null;

  if (focusedPass) {
    const peakProj = projectSkyPoint(focusedPass.peakAz, focusedPass.peakAlt, viewAz, metrics);
    for (const track of tracks) {
      if (track.sat.id !== focusedPass.sat.id || track.current.alt <= -0.5) continue;
      const pos = projectSkyPoint(track.current.az, track.current.alt, viewAz, metrics);
      if (Math.hypot(pos.x - peakProj.x, pos.y - peakProj.y) <= 40) {
        combinedPeakSatId = track.sat.id;
        break;
      }
    }

    drawIssTrajectory(ctx, focusedPass.points, viewAz, metrics, true);
  }

  for (const track of tracks) {
    const isSameAsFocused = focusedPass?.sat.id === track.sat.id;
    if (!isSameAsFocused) {
      drawIssTrajectory(ctx, track.points, viewAz, metrics, isHovered);
    }

    if (track.current.alt <= -0.5) continue;
    const pos = projectSkyPoint(track.current.az, track.current.alt, viewAz, metrics);
    if (pos.x < -16 || pos.x > metrics.width + 16 || pos.y > metrics.horizonY + 6) continue;

    // Reserve ISS pill box ahead of planet/star/constellation label placement
    const isCombinedPeak = combinedPeakSatId === track.sat.id;
    const text = isCombinedPeak
      ? `ISS · ${Math.round(track.current.alt)}° Peak`
      : `ISS · ${Math.round(track.current.alt)}°`;
    ctx.save();
    ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
    const tw = ctx.measureText(text).width;
    ctx.restore();
    const pw = tw + 14;
    const ph = 18;
    const lx = clamp(pos.x + 10, 6, metrics.width - pw - 6);
    const ly = clamp(pos.y - ph * 0.5, 8, metrics.horizonY - ph - 6);
    occupiedBoxes.push({ x1: lx, y1: ly, x2: lx + pw, y2: ly + ph });
  }

  return { combinedPeakSatId };
}

function drawIssForegroundOverlay(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number,
  tracks: readonly SatelliteTrack[],
  focusedPass: VisiblePass | null,
  combinedPeakSatId: number | null,
  isHovered: boolean,
  animTime: number,
  prefersReducedMotion: boolean,
  occupiedBoxes: LabelBox[]
): ScreenBeacon[] {
  const beacons: ScreenBeacon[] = [];

  // 1. Subtle dashed golden ghost trace over the panorama so path remains traceable behind tall buildings
  const drawGhostArc = (points: readonly SatellitePoint[], alpha: number) => {
    const segments = splitWrapSegments(points, viewAz, metrics);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, metrics.width, metrics.horizonY + 4);
    ctx.clip();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = ISS_COLOR;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1.25;

    for (const seg of segments) {
      ctx.beginPath();
      ctx.moveTo(seg[0].x, seg[0].y);
      for (let i = 1; i < seg.length; i++) {
        ctx.lineTo(seg[i].x, seg[i].y);
      }
      ctx.stroke();
    }
    ctx.restore();
  };

  if (focusedPass) {
    drawGhostArc(focusedPass.points, 0.36);
  }
  for (const track of tracks) {
    if (focusedPass?.sat.id === track.sat.id) continue;
    drawGhostArc(track.points, isHovered ? 0.35 : 0.28);
  }

  // 2. Crisp moving ISS beacon, halo, and pill above the panorama
  for (const track of tracks) {
    if (track.current.alt <= -0.5) continue;
    const pos = projectSkyPoint(track.current.az, track.current.alt, viewAz, metrics);
    if (pos.x < -16 || pos.x > metrics.width + 16 || pos.y > metrics.horizonY + 6) continue;

    beacons.push({ track, x: pos.x, y: pos.y });

    const pulse = prefersReducedMotion ? 1 : 1 + 0.28 * Math.sin(animTime * 3.4);
    const baseR = 4.4;

    ctx.save();
    const glowR = baseR * (isHovered ? 5.2 : 3.8) * pulse;
    const glow = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, glowR);
    glow.addColorStop(0, ISS_COLOR);
    glow.addColorStop(0.35, track.current.sunlit ? ISS_COLOR : 'rgba(148,166,196,0.4)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = track.current.sunlit ? 0.72 : 0.35;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, glowR, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.fillStyle = track.current.sunlit ? '#ffffff' : '#96a6bf';
    ctx.strokeStyle = ISS_COLOR;
    ctx.lineWidth = isHovered ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, baseR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const isCombinedPeak = combinedPeakSatId === track.sat.id;
    const text = isCombinedPeak
      ? `ISS · ${Math.round(track.current.alt)}° Peak`
      : `ISS · ${Math.round(track.current.alt)}°`;
    ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
    const tw = ctx.measureText(text).width;
    const pw = tw + 14;
    const ph = 18;
    const lx = clamp(pos.x + 10, 6, metrics.width - pw - 6);
    const ly = clamp(pos.y - ph * 0.5, 8, metrics.horizonY - ph - 6);

    ctx.fillStyle = isHovered || isCombinedPeak ? 'rgba(18, 28, 46, 0.92)' : 'rgba(10, 16, 28, 0.84)';
    ctx.strokeStyle = isHovered || isCombinedPeak ? ISS_COLOR : 'rgba(255, 217, 125, 0.45)';
    ctx.lineWidth = isHovered || isCombinedPeak ? 1.3 : 1;
    ctx.beginPath();
    ctx.roundRect(lx, ly, pw, ph, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = track.current.sunlit || isCombinedPeak ? ISS_COLOR : '#b6c4da';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, lx + 7, ly + ph * 0.5 + 0.5);

    ctx.restore();
  }

  // 3. Focused pass RISE / Peak / SET badges crisp above panorama
  if (focusedPass) {
    drawFocusedPassBadges(
      ctx,
      focusedPass,
      viewAz,
      metrics,
      combinedPeakSatId !== null,
      occupiedBoxes
    );
  }

  return beacons;
}

// ---------------------------------------------------------------------------
// Layer 2C: Seamless 360° Breckenridge Illustrated Panorama + Night Lights
// ---------------------------------------------------------------------------

const QUIET_TOWN_WINDOWS: readonly LitWindow[] = [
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

const COURTHOUSE_STREETLAMP = {
  az: 265.70,
  yFrac: 0.6102,
} as const;

const BARN_LANTERN = {
  az: 9.0,
  yFrac: 0.61,
} as const;

const BRIDGE_VEHICLES: readonly BridgeVehicle[] = [
  { t0: 0.08, speedTPerSec: 0.022, laneOffsetFrac: 0.0025, kind: 'pickup', bodyRgb: [224, 226, 230] },
  { t0: 0.25, speedTPerSec: -0.026, laneOffsetFrac: -0.0025, kind: 'sedan', bodyRgb: [72, 92, 118] },
  { t0: 0.43, speedTPerSec: 0.031, laneOffsetFrac: 0.0025, kind: 'sedan', bodyRgb: [158, 66, 56] },
  { t0: 0.69, speedTPerSec: -0.034, laneOffsetFrac: -0.0025, kind: 'pickup', bodyRgb: [194, 168, 128] },
  { t0: 0.81, speedTPerSec: 0.026, laneOffsetFrac: 0.0025, kind: 'pickup', bodyRgb: [58, 66, 78] },
];

const FARM_ROAD_WAYPOINTS: ReadonlyArray<readonly [number, number]> = [
  [345.0, 0.680],
  [341.4, 0.738],
  [336.7, 0.787],
  [330.8, 0.837],
  [324.6, 0.945],
  [322.0, 0.995],
];

const FARM_ROAD_VEHICLES: readonly FarmRoadVehicle[] = [
  { t0: 0.18, speedTPerSec: 0.044, kind: 'pickup', bodyRgb: [162, 68, 56] },
  { t0: 0.68, speedTPerSec: -0.040, kind: 'sedan', bodyRgb: [208, 206, 198] },
];

interface PanoramaGeometry {
  stripTopY: number;
  stripDrawH: number;
  imgW: number;
  imgH: number;
}

function getPanoramaGeometry(
  metrics: ViewportMetrics,
  imgW: number,
  imgH: number
): PanoramaGeometry {
  const stripDrawH = (metrics.height - metrics.horizonY) / (1 - PANO_HORIZON_FRAC);
  const stripTopY = metrics.height - stripDrawH;
  return { stripTopY, stripDrawH, imgW, imgH };
}

function drawHorizonHazeRibbon(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number,
  lighting: SkyLighting
): void {
  const { width, horizonY } = metrics;
  const sunDelta = Math.abs(wrap180(viewAz - lighting.sunAz));
  const sunward = smoothstep(-0.25, 1.0, Math.cos((sunDelta * Math.PI) / 180));

  const dayHor: RGB = [201, 223, 240];
  const goldHor: RGB = lerpRgb([54, 73, 121], [250, 174, 92], sunward);
  const nightHor: RGB = [20, 32, 56];

  const baseHaze = lerpRgb(
    lerpRgb(nightHor, goldHor, clamp01(lighting.goldenFactor + smoothstep(-10, 0, lighting.sunAlt) * 0.45)),
    dayHor,
    lighting.dayFactor
  );
  const peakAlpha = lerp(0.18, 0.24, lighting.goldenFactor + lighting.dayFactor * 0.4);

  const grad = ctx.createLinearGradient(0, horizonY - 14, 0, horizonY + 18);
  grad.addColorStop(0, rgbStr(baseHaze, 0));
  grad.addColorStop(0.45, rgbStr(baseHaze, peakAlpha));
  grad.addColorStop(1, rgbStr(baseHaze, 0));

  ctx.save();
  ctx.fillStyle = grad;
  ctx.fillRect(0, horizonY - 14, width, 32);
  ctx.restore();
}

function drawRecessedTownWindows(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  geom: PanoramaGeometry,
  viewAz: number,
  lightsAlpha: number,
  animTime: number,
  prefersReducedMotion: boolean,
  windows: readonly LitWindow[]
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';

  for (const w of windows) {
    const deltaAz = wrap180(w.az - viewAz);
    if (Math.abs(deltaAz) > FOV_DEG * 0.58) continue;

    const cx = metrics.width * (0.5 + deltaAz / FOV_DEG);
    const cy = geom.stripTopY + w.yFrac * geom.stripDrawH;
    const rw = Math.max(2.4, (w.wDeg / FOV_DEG) * metrics.width);
    const rh = Math.max(3.0, w.hFrac * geom.stripDrawH);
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

    // 2. Crisp 1px dark recessed frame inset (top, left, right inner edges) + hairline crossbar
    ctx.strokeStyle = `rgba(18, 16, 22, ${(0.62 * strength).toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x0 + 0.5, y0 + rh);
    ctx.lineTo(x0 + 0.5, y0 + 0.5);
    ctx.lineTo(x0 + rw - 0.5, y0 + 0.5);
    ctx.lineTo(x0 + rw - 0.5, y0 + rh);
    ctx.stroke();

    ctx.strokeStyle = `rgba(36, 28, 22, ${(0.35 * strength).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(x0 + 0.8, cy);
    ctx.lineTo(x0 + rw - 0.8, cy);
    ctx.stroke();

    // 3. Whisper-thin warm bottom sill reflection (zero fuzzy halos)
    ctx.strokeStyle = `rgba(255, 206, 120, ${(0.24 * strength).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(x0 - 0.5, y0 + rh + 0.8);
    ctx.lineTo(x0 + rw + 0.5, y0 + rh + 0.8);
    ctx.stroke();
  }

  ctx.restore();
}

function drawWestTexasBirds(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number,
  lighting: SkyLighting,
  animTime: number,
  prefersReducedMotion: boolean
): void {
  const t = prefersReducedMotion ? 0 : animTime;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, metrics.width, metrics.horizonY + 6);
  ctx.clip();

  // 1. Daytime & Golden Hour: 2 lazy soaring West Texas red-tailed hawks + 6 distant lake birds
  if (lighting.sunAlt > -0.5) {
    const dayBirdAlpha = smoothstep(-0.5, 3.0, lighting.sunAlt);
    const birdCol = lerpRgb([46, 36, 32], [28, 30, 38], lighting.dayFactor);

    // 2 Soaring Hawks over North ranch hills & South oak meadow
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
      const proj = projectSkyPoint(az, alt, viewAz, metrics);
      if (Math.abs(proj.deltaAz) > FOV_DEG * 0.56) continue;

      const vx = Math.cos(ang);
      const bankTilt = clamp(vx * 0.28, -0.32, 0.32);
      const lazyFlap = Math.sin(t * 1.9 + h.phase) * 0.18 + 0.12;
      const w = h.spanPx * 0.5;

      ctx.save();
      ctx.translate(proj.x, proj.y);
      ctx.rotate(bankTilt);
      ctx.strokeStyle = rgbStr(birdCol, 0.78 * dayBirdAlpha);
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-w, -w * 0.28 * (1 + lazyFlap));
      ctx.quadraticCurveTo(-w * 0.46, -w * 0.42 * (1 + lazyFlap), 0, 0);
      ctx.quadraticCurveTo(w * 0.46, -w * 0.42 * (1 + lazyFlap), w, -w * 0.28 * (1 + lazyFlap));
      ctx.stroke();
      ctx.restore();
    }

    // Loose flock of 6 distant lake birds drifting across Hubbard Creek Reservoir & Lake Daniel (az 52..165, alt 5..15)
    const LAKE_AZ_MIN = 52;
    const LAKE_AZ_MAX = 165;
    const LAKE_SPAN = LAKE_AZ_MAX - LAKE_AZ_MIN;
    for (let i = 0; i < 6; i++) {
      const rawU = (0.12 + i * 0.145 + t * (0.011 + (i % 2) * 0.003)) % 1;
      const az = LAKE_AZ_MIN + rawU * LAKE_SPAN;
      const alt = 7.2 + (i % 3) * 2.5 + Math.sin(t * 0.7 + i * 1.3) * 1.1;
      const proj = projectSkyPoint(az, alt, viewAz, metrics);
      if (Math.abs(proj.deltaAz) > FOV_DEG * 0.56) continue;

      const edgeFade = smoothstep(0, 0.08, rawU) * smoothstep(1, 0.92, rawU);
      const flap = Math.sin(t * 4.4 + i * 1.45);
      const wingY = -2.2 * flap;
      const halfSpan = 3.8 + (i % 2) * 1.1;

      ctx.strokeStyle = rgbStr(birdCol, 0.62 * dayBirdAlpha * edgeFade);
      ctx.lineWidth = 1.15;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(proj.x - halfSpan, proj.y + wingY);
      ctx.quadraticCurveTo(proj.x - halfSpan * 0.45, proj.y - Math.abs(wingY) * 0.4 - 1.2, proj.x, proj.y);
      ctx.quadraticCurveTo(proj.x + halfSpan * 0.45, proj.y - Math.abs(wingY) * 0.4 - 1.2, proj.x + halfSpan, proj.y + wingY);
      ctx.stroke();
    }
  }

  // 2. Dusk Twilight (sunAlt between -5 and +2.5): 5-6 agile dusk swifts / bats above South oak meadow (az 145..215, alt 4..14)
  if (lighting.sunAlt > -5.2 && lighting.sunAlt < 2.8) {
    const swiftAlpha =
      smoothstep(-5.2, -2.5, lighting.sunAlt) * (1 - smoothstep(0.2, 2.8, lighting.sunAlt));
    if (swiftAlpha > 0.02) {
      for (let i = 0; i < 6; i++) {
        const phase = i * 1.25;
        const az = 178.0 + Math.sin(t * (0.42 + (i % 3) * 0.09) + phase) * 28;
        const alt = 8.8 + Math.sin(t * (0.95 + (i % 2) * 0.3) + phase * 1.7) * 4.2;
        const proj = projectSkyPoint(az, alt, viewAz, metrics);
        if (Math.abs(proj.deltaAz) > FOV_DEG * 0.56) continue;

        const flap = Math.sin(t * 11.5 + i * 2.1);
        const wingY = -2.4 * flap;
        const halfSpan = 3.6 + (i % 2) * 0.8;
        const tilt = Math.cos(t * 0.45 + phase) * 0.25;

        ctx.save();
        ctx.translate(proj.x, proj.y);
        ctx.rotate(tilt);
        ctx.strokeStyle = `rgba(18, 22, 36, ${(0.76 * swiftAlpha).toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-halfSpan, wingY);
        ctx.quadraticCurveTo(-halfSpan * 0.45, -1.6, 0, 0);
        ctx.quadraticCurveTo(halfSpan * 0.45, -1.6, halfSpan, wingY);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  ctx.restore();
}

const EXACT_GREEN_B_BULBS: readonly { az: number; yFrac: number; phase: number }[] = [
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

interface WaterGlintSeed {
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

const WATER_GLINT_SEEDS = buildWaterGlints();

function drawWaterShimmer(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  geom: PanoramaGeometry,
  viewAz: number,
  lighting: SkyLighting,
  animTime: number,
  prefersReducedMotion: boolean
): void {
  const sunMode = lighting.sunAlt > -4;
  const moonMode = !sunMode && lighting.moonAlt > 2 && lighting.moonFrac > 0.12;

  const reflectorAz = sunMode ? lighting.sunAz : lighting.moonAz;
  const modeStrength = sunMode
    ? smoothstep(-4, 6, lighting.sunAlt)
    : moonMode
      ? smoothstep(-4, -9, lighting.sunAlt) *
        smoothstep(2, 10, lighting.moonAlt) *
        (0.28 + 0.72 * lighting.moonFrac) *
        0.72
      : 0.10;

  if (modeStrength <= 0.02) return;

  const glintColor: RGB = sunMode
    ? lerpRgb([255, 198, 122], [255, 246, 214], lighting.dayFactor)
    : moonMode
      ? [218, 232, 255]
      : [148, 174, 218];

  const vpScale = clamp(metrics.width / 860, 0.72, 1.35);
  const t = prefersReducedMotion ? 0 : animTime;

  ctx.save();
  for (const g of WATER_GLINT_SEEDS) {
    const delta = wrap180(g.az - viewAz);
    if (Math.abs(delta) > FOV_DEG * 0.56) continue;

    const angDiff = Math.abs(wrap180(g.az - reflectorAz));
    const colBoost = Math.exp(-(angDiff * angDiff) / (2 * 24 * 24));
    const intensity = modeStrength * (0.18 + 0.82 * colBoost);

    const rippleX = prefersReducedMotion ? 0 : Math.sin(t * g.speed + g.phase) * 3.4;
    const twinkle = prefersReducedMotion
      ? 0.88
      : 0.58 + 0.42 * Math.sin(t * (g.speed * 1.45) + g.phase * 1.7);

    const x = metrics.width * (0.5 + delta / FOV_DEG) + rippleX;
    const y = geom.stripTopY + g.yFrac * geom.stripDrawH;
    const w = clamp(g.baseW * (0.65 + 0.55 * colBoost) * vpScale, 4, 22);
    const h = lerp(1.0, 1.75, colBoost);
    const a = clamp01(intensity * twinkle * 0.54);
    if (a <= 0.015) continue;

    ctx.fillStyle = rgbStr(glintColor, a);
    ctx.beginPath();
    ctx.roundRect(x - w * 0.5, y - h * 0.5, w, h, h * 0.5);
    ctx.fill();
  }
  ctx.restore();
}

function drawBreckenridgeNightLights(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  geom: PanoramaGeometry,
  viewAz: number,
  lighting: SkyLighting,
  animTime: number,
  prefersReducedMotion: boolean
): void {
  if (lighting.sunAlt >= 3) return;
  const lightsAlpha = smoothstep(3, -5, lighting.sunAlt);
  if (lightsAlpha <= 0.01) return;

  ctx.save();

  // 1. Quiet-Town Sunk-In Architectural Windows (8 measured panes, zero floating glow blobs)
  drawRecessedTownWindows(
    ctx,
    metrics,
    geom,
    viewAz,
    lightsAlpha,
    animTime,
    prefersReducedMotion,
    QUIET_TOWN_WINDOWS
  );

  // 1B. 16 Individual Vintage Green Marquee Bulbs inside Burch Hotel "B" (az 246.9..248.5)
  if (lighting.nightFactor > 0.05) {
    const centerDelta = wrap180(247.7 - viewAz);
    if (Math.abs(centerDelta) <= FOV_DEG * 0.58) {
      const bStrength = smoothstep(0.05, 0.55, lighting.nightFactor);
      const bulbScale = clamp(metrics.height / 420, 0.78, 1.35);

      // Subtle warm-emerald ambient rooftop spill behind the sign
      const spillX = metrics.width * (0.5 + centerDelta / FOV_DEG);
      const spillY = geom.stripTopY + 0.084 * geom.stripDrawH;
      const spillR = Math.max(18, 0.085 * geom.stripDrawH);
      const roofSpill = ctx.createRadialGradient(spillX, spillY, 1, spillX, spillY, spillR);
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
        if (Math.abs(delta) > FOV_DEG * 0.56) continue;
        const bx = metrics.width * (0.5 + delta / FOV_DEG);
        const by = geom.stripTopY + bulb.yFrac * geom.stripDrawH;
        const twinkle = prefersReducedMotion
          ? 1
          : 0.90 + 0.10 * Math.sin(animTime * 2.1 + bulb.phase);
        const a = clamp01(bStrength * twinkle);

        const haloR = 6.5 * bulbScale;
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
        ctx.arc(bx, by, 1.8 * bulbScale, 0, Math.PI * 2);
        ctx.fill();

        // Incandescent mint-white filament pinpoint
        ctx.fillStyle = `rgba(236, 253, 245, ${(0.96 * a).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(bx, by, 0.75 * bulbScale, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 2. Antique Courthouse Streetlamp Globe (az 265.70, yFrac 0.6102)
  {
    const lampDelta = wrap180(COURTHOUSE_STREETLAMP.az - viewAz);
    if (Math.abs(lampDelta) <= FOV_DEG * 0.56) {
      const lx = metrics.width * (0.5 + lampDelta / FOV_DEG);
      const ly = geom.stripTopY + COURTHOUSE_STREETLAMP.yFrac * geom.stripDrawH;
      const haloR = 9;
      const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, haloR);
      glow.addColorStop(0, `rgba(255, 226, 156, ${(0.22 * lightsAlpha).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(255, 204, 118, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, haloR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 242, 207, ${(0.94 * lightsAlpha).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(lx, ly, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. 1920s Steel Oil Derrick (az 296.40, yFrac 0.1693) — pulsing red aviation beacon
  {
    const delta = wrap180(296.40 - viewAz);
    if (Math.abs(delta) <= FOV_DEG * 0.56) {
      const bx = metrics.width * (0.5 + delta / FOV_DEG);
      const by = geom.stripTopY + 0.1693 * geom.stripDrawH;
      const pulse = prefersReducedMotion
        ? 0.85
        : 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(animTime * 2.2), 1.4);

      const outerR = 14 * (0.75 + 0.45 * pulse);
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
      ctx.arc(bx, by, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 4. Red Ranch Barn (az 97..104, yFrac 0.61) — warm doorway lantern spill
  {
    const delta = wrap180(BARN_LANTERN.az - viewAz);
    if (Math.abs(delta) <= FOV_DEG * 0.58) {
      const lx = metrics.width * (0.5 + delta / FOV_DEG);
      const ly = geom.stripTopY + BARN_LANTERN.yFrac * geom.stripDrawH;
      const spillH = Math.max(10, 0.065 * geom.stripDrawH);
      const spillW = Math.max(8, (2.4 / FOV_DEG) * metrics.width);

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
      ctx.arc(lx, ly, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 5. South Meadow Oil Lantern on the fencepost (az ~166.9°) naturally lighting Theo & Scout + 4 sparse meadow fireflies
  {
    const lanternAz = 166.9;
    const meadowCenterAz = 174.2;
    const meadowDelta = wrap180(meadowCenterAz - viewAz);
    if (Math.abs(meadowDelta) <= FOV_DEG * 0.64) {
      const scale = clamp(metrics.height / 420, 0.78, 1.35);
      const lDelta = wrap180(lanternAz - viewAz);
      const lx = metrics.width * (0.5 + lDelta / FOV_DEG);
      const ly = geom.stripTopY + 0.772 * geom.stripDrawH;
      const centerX = metrics.width * (0.5 + meadowDelta / FOV_DEG);
      const centerY = geom.stripTopY + 0.835 * geom.stripDrawH;

      // Gentle oil-flame flicker
      const flicker = prefersReducedMotion
        ? 0.94
        : 0.90 + 0.06 * Math.sin(animTime * 5.7) + 0.04 * Math.sin(animTime * 11.3 + 1.2);

      // Warm directional oil-lantern light pool spilling across Theo's limestone rock & Scout
      const poolRx = Math.max(58, (13.5 / FOV_DEG) * metrics.width);
      const poolRy = Math.max(30, 0.155 * geom.stripDrawH);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(centerX, centerY);
      ctx.scale(1, poolRy / poolRx);
      const poolGrad = ctx.createRadialGradient(-poolRx * 0.25, -poolRx * 0.15, 2, 0, 0, poolRx);
      poolGrad.addColorStop(0, `rgba(255, 198, 108, ${(0.24 * lightsAlpha * flicker).toFixed(3)})`);
      poolGrad.addColorStop(0.45, `rgba(246, 166, 78, ${(0.12 * lightsAlpha * flicker).toFixed(3)})`);
      poolGrad.addColorStop(1, 'rgba(232, 140, 56, 0)');
      ctx.fillStyle = poolGrad;
      ctx.beginPath();
      ctx.arc(0, 0, poolRx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Warm glass globe bloom & flickering flame halo at the oil lantern
      if (Math.abs(lDelta) <= FOV_DEG * 0.56) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const glowR = 26 * scale * (0.94 + 0.08 * flicker);
        const lg = ctx.createRadialGradient(lx, ly, 0.5, lx, ly, glowR);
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

      // Just 4 sparse, subtle meadow fireflies drifting softly out in the grass (never crowding Scout & Theo)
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
        if (Math.abs(dAz) > FOV_DEG * 0.56) continue;

        const fx = metrics.width * (0.5 + dAz / FOV_DEG);
        const fy = geom.stripTopY + yNowFrac * geom.stripDrawH;

        // Gentle, intermittent natural firefly blink
        const blink = prefersReducedMotion
          ? 0.55
          : Math.pow(Math.max(0, Math.sin(animTime * ff.flashRate + ff.phase * 2.1)), 3.2);
        const a = clamp01(lightsAlpha * blink * 0.78);
        if (a <= 0.03) continue;

        const haloR = 5.5 * ff.size * scale * (0.85 + 0.25 * blink);
        const halo = ctx.createRadialGradient(fx, fy, 0, fx, fy, haloR);
        halo.addColorStop(0, `rgba(255, 246, 176, ${(0.52 * a).toFixed(3)})`);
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
  alpha: number
): void {
  const w = Math.max(3, widthPx);
  const h = w * (kind === 'pickup' ? 0.44 : 0.40);

  const sunlit = lerpRgb(bodyRgb, [214, 152, 98], lighting.goldenFactor * 0.42);
  const bodyCol = lerpRgb(sunlit, [14, 20, 34], lighting.nightFactor * 0.84);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tiltRad);
  ctx.scale(dirX, 1);

  // Subtle road contact shadow
  ctx.fillStyle = `rgba(6, 10, 18, ${(0.45 * alpha).toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(0, h * 0.34, w * 0.56, Math.max(0.8, h * 0.14), 0, 0, Math.PI * 2);
  ctx.fill();

  // Crisp truck / sedan body silhouette
  if (lighting.nightFactor < 0.88) {
    ctx.fillStyle = rgbStr(bodyCol, alpha);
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

    // Subtle cab window glint in daytime/golden hour
    if (w >= 5.5 && lightsStrength < 0.7) {
      ctx.fillStyle = `rgba(186, 214, 240, ${(0.45 * alpha * (1 - lightsStrength)).toFixed(3)})`;
      if (kind === 'pickup') {
        ctx.fillRect(w * 0.04, -h * 0.42, w * 0.20, h * 0.22);
      } else {
        ctx.fillRect(-w * 0.12, -h * 0.38, w * 0.28, h * 0.20);
      }
    }

    // Tiny wheels
    if (w >= 5) {
      const wheelR = Math.max(0.9, w * 0.11);
      ctx.fillStyle = rgbStr([14, 16, 22], alpha);
      ctx.beginPath();
      ctx.arc(-w * 0.29, h * 0.24, wheelR, 0, Math.PI * 2);
      ctx.arc(w * 0.29, h * 0.24, wheelR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Warm directional headlight beams + ruby-red taillights at dusk/night
  if (lightsStrength > 0.02) {
    const la = lightsStrength * alpha;
    const headX = w * 0.49;
    const headY = h * 0.04;
    const beamLen = Math.max(10, w * 2.2);

    const beam = ctx.createLinearGradient(headX, headY, headX + beamLen, headY + h * 0.2);
    beam.addColorStop(0, `rgba(255, 246, 210, ${(0.38 * la).toFixed(3)})`);
    beam.addColorStop(0.55, `rgba(255, 228, 168, ${(0.12 * la).toFixed(3)})`);
    beam.addColorStop(1, 'rgba(255, 228, 168, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(headX, headY - h * 0.14);
    ctx.lineTo(headX + beamLen, headY - h * 0.55);
    ctx.lineTo(headX + beamLen, headY + h * 0.85);
    ctx.lineTo(headX, headY + h * 0.18);
    ctx.closePath();
    ctx.fill();

    const headR = Math.max(4.5, w * 0.68);
    const headGlow = ctx.createRadialGradient(headX, headY, 0, headX, headY, headR);
    headGlow.addColorStop(0, `rgba(255, 250, 228, ${(0.92 * la).toFixed(3)})`);
    headGlow.addColorStop(0.45, `rgba(255, 226, 166, ${(0.34 * la).toFixed(3)})`);
    headGlow.addColorStop(1, 'rgba(255, 226, 166, 0)');
    ctx.fillStyle = headGlow;
    ctx.beginPath();
    ctx.arc(headX, headY, headR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(255, 252, 236, ${(0.96 * la).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(headX, headY, Math.max(0.9, w * 0.12), 0, Math.PI * 2);
    ctx.fill();

    const tailX = -w * 0.49;
    const tailY = h * 0.02;
    const tailR = Math.max(3.6, w * 0.52);
    const tailGlow = ctx.createRadialGradient(tailX, tailY, 0, tailX, tailY, tailR);
    tailGlow.addColorStop(0, `rgba(255, 62, 50, ${(0.82 * la).toFixed(3)})`);
    tailGlow.addColorStop(1, 'rgba(255, 62, 50, 0)');
    ctx.fillStyle = tailGlow;
    ctx.beginPath();
    ctx.arc(tailX, tailY, tailR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(255, 82, 68, ${(0.94 * la).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(tailX, tailY, Math.max(0.8, w * 0.10), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function sampleCatmullRomPoint(
  pts: ReadonlyArray<readonly [number, number]>,
  u: number
): { az: number; yFrac: number; dAz: number; dY: number } {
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
    ((-v0 + v2) +
      2 * (2 * v0 - 5 * v1 + 4 * v2 - v3) * t +
      3 * (-v0 + 3 * v1 - 3 * v2 + v3) * t2);

  return {
    az: interp(p0[0], p1[0], p2[0], p3[0]),
    yFrac: interp(p0[1], p1[1], p2[1], p3[1]),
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
  kind: 'pickup' | 'sedan',
  bodyRgb: RGB,
  lighting: SkyLighting,
  lightsStrength: number,
  alpha: number
): void {
  const w = Math.max(5.5, widthPx);
  const h = w * (kind === 'pickup' ? 0.78 : 0.68);
  const sunlit = lerpRgb(bodyRgb, [214, 152, 98], lighting.goldenFactor * 0.42);
  const bodyCol = lerpRgb(sunlit, [18, 25, 42], lighting.nightFactor * 0.80);
  const roofCol = lerpRgb(bodyCol, [245, 236, 218], 0.18 * (1 - lighting.nightFactor * 0.7));
  const darkCol = lerpRgb(bodyCol, [10, 14, 24], 0.52);

  ctx.save();
  ctx.translate(x, y);

  // Grounded contact shadow directly beneath tires
  ctx.fillStyle = `rgba(6, 10, 18, ${(0.48 * alpha).toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(0, h * 0.34, w * 0.56, Math.max(1.5, h * 0.16), 0, 0, Math.PI * 2);
  ctx.fill();

  // Tire silhouettes (left & right)
  const tireW = Math.max(1.6, w * 0.18);
  const tireH = Math.max(2.0, h * 0.28);
  ctx.fillStyle = rgbStr([16, 18, 24], alpha);
  ctx.fillRect(-w * 0.46, h * 0.08, tireW, tireH);
  ctx.fillRect(w * 0.46 - tireW, h * 0.08, tireW, tireH);

  // Lower body / bumper / fender block
  ctx.fillStyle = rgbStr(bodyCol, alpha);
  ctx.beginPath();
  ctx.roundRect(-w * 0.48, -h * 0.18, w * 0.96, h * 0.38, Math.max(1.5, w * 0.08));
  ctx.fill();

  // Subtle lower bumper trim
  ctx.fillStyle = rgbStr(darkCol, alpha);
  ctx.fillRect(-w * 0.46, h * 0.09, w * 0.92, Math.max(1.2, h * 0.10));

  // Upper cab / roof
  const cabTopW = kind === 'pickup' ? w * 0.72 : w * 0.66;
  const cabBotW = kind === 'pickup' ? w * 0.82 : w * 0.80;
  const cabTopY = kind === 'pickup' ? -h * 0.56 : -h * 0.50;
  ctx.fillStyle = rgbStr(roofCol, alpha);
  ctx.beginPath();
  ctx.moveTo(-cabBotW * 0.5, -h * 0.16);
  ctx.lineTo(-cabTopW * 0.5, cabTopY);
  ctx.lineTo(cabTopW * 0.5, cabTopY);
  ctx.lineTo(cabBotW * 0.5, -h * 0.16);
  ctx.closePath();
  ctx.fill();

  // Windshield (approaching) or rear window (receding)
  const glassCol = lerpRgb([46, 60, 76], [14, 20, 32], lighting.nightFactor * 0.75);
  ctx.fillStyle = rgbStr(glassCol, alpha * 0.92);
  ctx.beginPath();
  ctx.moveTo(-cabBotW * 0.42, -h * 0.18);
  ctx.lineTo(-cabTopW * 0.41, cabTopY + h * 0.08);
  ctx.lineTo(cabTopW * 0.41, cabTopY + h * 0.08);
  ctx.lineTo(cabBotW * 0.42, -h * 0.18);
  ctx.closePath();
  ctx.fill();

  if (approaching) {
    // Front grille
    ctx.fillStyle = rgbStr([26, 28, 34], alpha * 0.85);
    ctx.fillRect(-w * 0.24, -h * 0.09, w * 0.48, h * 0.15);

    // Twin headlights (warm daytime lens + glowing beams at dusk/night)
    const lx = w * 0.34;
    const ly = -h * 0.02;
    if (lightsStrength > 0.04) {
      const la = lightsStrength * alpha;
      const beamH = Math.max(14, w * 1.35);
      const beamSpread = w * 0.42;
      for (const side of [-1, 1] as const) {
        const hx = side * lx;
        const beam = ctx.createLinearGradient(hx, ly, hx + side * beamSpread * 0.3, ly + beamH);
        beam.addColorStop(0, `rgba(255, 246, 210, ${(0.34 * la).toFixed(3)})`);
        beam.addColorStop(0.6, `rgba(255, 226, 160, ${(0.10 * la).toFixed(3)})`);
        beam.addColorStop(1, 'rgba(255, 226, 160, 0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(hx - w * 0.06, ly);
        ctx.lineTo(hx + w * 0.06, ly);
        ctx.lineTo(hx + beamSpread * 0.65, ly + beamH);
        ctx.lineTo(hx - beamSpread * 0.65, ly + beamH);
        ctx.closePath();
        ctx.fill();

        const rGlow = Math.max(4, w * 0.24);
        const glow = ctx.createRadialGradient(hx, ly, 0, hx, ly, rGlow);
        glow.addColorStop(0, `rgba(255, 252, 234, ${(0.95 * la).toFixed(3)})`);
        glow.addColorStop(1, 'rgba(255, 224, 154, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(hx, ly, rGlow, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = `rgba(255, 248, 220, ${(0.88 * alpha).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(-lx, ly, Math.max(1.2, w * 0.07), 0, Math.PI * 2);
    ctx.arc(lx, ly, Math.max(1.2, w * 0.07), 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Receding rear view: subtle tailgate seam & twin ruby taillights
    const tx = w * 0.36;
    const ty = -h * 0.03;
    if (lightsStrength > 0.04) {
      const la = lightsStrength * alpha;
      const rGlow = Math.max(3.5, w * 0.22);
      for (const side of [-1, 1] as const) {
        const glow = ctx.createRadialGradient(side * tx, ty, 0, side * tx, ty, rGlow);
        glow.addColorStop(0, `rgba(255, 68, 56, ${(0.88 * la).toFixed(3)})`);
        glow.addColorStop(1, 'rgba(255, 52, 42, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(side * tx, ty, rGlow, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = `rgba(232, 54, 46, ${(0.92 * alpha).toFixed(3)})`;
    ctx.fillRect(-tx - w * 0.07, ty - h * 0.06, Math.max(1.8, w * 0.12), Math.max(1.4, h * 0.12));
    ctx.fillRect(tx - w * 0.05, ty - h * 0.06, Math.max(1.8, w * 0.12), Math.max(1.4, h * 0.12));
  }

  ctx.restore();
}

function drawBreckenridgeTraffic(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  geom: PanoramaGeometry,
  viewAz: number,
  lighting: SkyLighting,
  animTime: number,
  prefersReducedMotion: boolean
): void {
  const tAnim = prefersReducedMotion ? 0 : animTime;
  const lightsStrength = clamp01((lighting.nightFactor - 0.12) / 0.55);
  const panoScale = clamp(geom.stripDrawH / 320, 0.78, 1.85);

  // 1. Mile-Long Bridge (US-180) over Hubbard Creek Reservoir (East): (63.0, 0.695) -> (127.0, 0.660)
  // Depth-sorted far lane before near lane so eastbound & westbound traffic never overlap awkwardly.
  {
    const BRIDGE_AZ_START = 63.0;
    const BRIDGE_AZ_END = 127.0;
    const BRIDGE_SPAN = BRIDGE_AZ_END - BRIDGE_AZ_START;
    const bridgeSlope = Math.atan2(
      (0.660 - 0.695) * geom.stripDrawH,
      (BRIDGE_SPAN / FOV_DEG) * metrics.width
    );

    const bridgeDrawList: Array<{
      vIdx: number;
      car: BridgeVehicle;
      t: number;
      carX: number;
      carY: number;
      wPx: number;
      dirX: number;
      edgeFade: number;
    }> = [];

    for (let vIdx = 0; vIdx < BRIDGE_VEHICLES.length; vIdx++) {
      const car = BRIDGE_VEHICLES[vIdx];
      const rawT = car.t0 + tAnim * car.speedTPerSec;
      const t = ((rawT % 1) + 1) % 1;
      const carAz = BRIDGE_AZ_START + t * BRIDGE_SPAN;
      const delta = wrap180(carAz - viewAz);
      if (Math.abs(delta) > FOV_DEG * 0.58) continue;

      const edgeFade = smoothstep(0, 0.04, t) * smoothstep(1, 0.96, t);
      if (edgeFade <= 0.01) continue;

      const dirX = car.speedTPerSec >= 0 ? 1 : -1;
      const carX = metrics.width * (0.5 + delta / FOV_DEG);
      const laneSep = lerp(0.007, 0.0035, t);
      const laneSign = car.speedTPerSec >= 0 ? 1 : -1;
      const roadYFrac = lerp(0.695, 0.660, t) + laneSign * laneSep;
      const carY = geom.stripTopY + roadYFrac * geom.stripDrawH;
      const baseW = car.kind === 'pickup' ? lerp(15.0, 10.0, t) : lerp(13.0, 8.5, t);
      const wPx = baseW * panoScale;

      bridgeDrawList.push({ vIdx, car, t, carX, carY, wPx, dirX, edgeFade });
    }

    bridgeDrawList.sort((a, b) => a.carY - b.carY);

    for (const item of bridgeDrawList) {
      drawVehicleOnRoad(
        ctx,
        item.carX,
        item.carY,
        item.wPx,
        item.dirX,
        bridgeSlope,
        item.car.kind,
        item.car.bodyRgb,
        lighting,
        lightsStrength,
        item.edgeFade
      );

      // Delicate vertical headlight/taillight reflections shimmering on Hubbard Creek Reservoir below
      if (lightsStrength > 0.05) {
        const headX = item.carX + item.dirX * item.wPx * 0.48;
        const tailX = item.carX - item.dirX * item.wPx * 0.48;
        const reflTop = item.carY + 5;
        const reflSpan = clamp(metrics.height - reflTop - 16, 8, 22);
        for (let row = 0; row < 5; row++) {
          const uRow = row / 4;
          const ry = reflTop + uRow * reflSpan;
          const ripple = prefersReducedMotion
            ? 0
            : Math.sin(animTime * 2.8 + item.vIdx * 2.1 + row * 1.45) * (1.1 + uRow * 1.3);
          const rw = lerp(3.0, 5.8, uRow);
          const ra = lightsStrength * item.edgeFade * (1 - uRow * 0.65) * 0.40;

          ctx.fillStyle = `rgba(255, 236, 194, ${ra.toFixed(3)})`;
          ctx.fillRect(headX + ripple - rw * 0.5, ry, rw, 1.1);

          ctx.fillStyle = `rgba(255, 86, 70, ${(ra * 0.72).toFixed(3)})`;
          ctx.fillRect(tailX - ripple * 0.7 - rw * 0.35, ry + 0.6, rw * 0.7, 1.0);
        }
      }
    }
  }

  // 2. North FM Country Road: calibrated to painted double-yellow centerline,
  // US right-hand lanes (-travelSign), 3/4 front/rear perspective vehicles, sorted far-to-near.
  {
    const farmDrawList: Array<{
      car: FarmRoadVehicle;
      x: number;
      y: number;
      wPx: number;
      approaching: boolean;
      edgeFade: number;
    }> = [];

    for (const car of FARM_ROAD_VEHICLES) {
      const rawU = car.t0 + tAnim * car.speedTPerSec;
      const u = ((rawU % 1) + 1) % 1;
      const sample = sampleCatmullRomPoint(FARM_ROAD_WAYPOINTS, u);
      const delta = wrap180(sample.az - viewAz);
      if (Math.abs(delta) > FOV_DEG * 0.58) continue;

      const edgeFade = smoothstep(0, 0.06, u) * smoothstep(1, 0.94, u);
      if (edgeFade <= 0.01) continue;

      const perspT = clamp01((sample.yFrac - 0.680) / (0.995 - 0.680));
      const approaching = car.speedTPerSec >= 0;
      // US right-hand traffic: approaching car is in viewer's LEFT lane (-X), receding is in RIGHT lane (+X)
      const laneSign = approaching ? -1 : 1;
      const laneOffsetPx = laneSign * lerp(5.5, 38.0, perspT) * panoScale;
      const x = metrics.width * (0.5 + delta / FOV_DEG) + laneOffsetPx;
      const y = geom.stripTopY + sample.yFrac * geom.stripDrawH;

      const nearWidth = car.kind === 'pickup' ? 52 : 46;
      const wPx = lerp(6.5, nearWidth, Math.pow(perspT, 1.35)) * panoScale;

      farmDrawList.push({ car, x, y, wPx, approaching, edgeFade });
    }

    farmDrawList.sort((a, b) => a.y - b.y);

    for (const item of farmDrawList) {
      drawPerspectiveVehicle(
        ctx,
        item.x,
        item.y,
        item.wPx,
        item.approaching,
        item.car.kind,
        item.car.bodyRgb,
        lighting,
        lightsStrength,
        item.edgeFade
      );
    }
  }
}

function evalWildlifePatrol(u: number): {
  progress: number;
  isMoving: boolean;
  sniffAmt: number;
} {
  if (u < 0.32) {
    const t = smoothstep(0, 0.32, u);
    return { progress: 0.36 * t, isMoving: true, sniffAmt: 0 };
  }
  if (u < 0.46) {
    const local = (u - 0.32) / 0.14;
    return { progress: 0.36, isMoving: false, sniffAmt: Math.sin(local * Math.PI) };
  }
  if (u < 0.72) {
    const t = smoothstep(0.46, 0.72, u);
    return { progress: 0.36 + 0.36 * t, isMoving: true, sniffAmt: 0 };
  }
  if (u < 0.84) {
    const local = (u - 0.72) / 0.12;
    return { progress: 0.72, isMoving: false, sniffAmt: Math.sin(local * Math.PI) };
  }
  const t = smoothstep(0.84, 1.0, u);
  return { progress: 0.72 + 0.28 * t, isMoving: true, sniffAmt: 0 };
}

function drawArmadillo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  facing: 1 | -1,
  isMoving: boolean,
  sniffAmt: number,
  animTime: number,
  lighting: SkyLighting,
  alpha: number,
  isHovered: boolean
): void {
  const warmMix = smoothstep(-2, 12, lighting.sunAlt);
  const duskMix = smoothstep(14, -2, lighting.sunAlt);
  const shellBase = lerpRgb([118, 92, 68], [136, 108, 80], warmMix);
  const shellLight = lerpRgb([162, 134, 102], [188, 154, 114], warmMix);
  const shellDark = lerpRgb([74, 56, 42], [86, 65, 48], warmMix);
  const rimTint: RGB = lerpRgb([244, 224, 186], [248, 194, 132], duskMix * 0.65);

  const stride = isMoving ? Math.sin(animTime * 9.5) : 0;
  const bobY = isMoving ? Math.abs(Math.sin(animTime * 9.5)) * 0.9 * scale : 0;
  const headNod = isMoving
    ? Math.sin(animTime * 4.5) * 0.04
    : 0.16 + Math.sin(animTime * 8.2) * 0.09 * sniffAmt;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y - bobY);

  if (isHovered) {
    ctx.strokeStyle = 'rgba(244, 218, 160, 0.55)';
    ctx.lineWidth = 1.25;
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

  // Four short scuttling legs (back pair darker, front pair slightly brighter)
  const legPairs: ReadonlyArray<{ lx: number; phase: number; dark: boolean }> = [
    { lx: -6.2, phase: stride * 2.1, dark: true },
    { lx: 4.5, phase: -stride * 2.1, dark: true },
    { lx: -4.4, phase: -stride * 2.1, dark: false },
    { lx: 6.2, phase: stride * 2.1, dark: false },
  ];
  for (const leg of legPairs) {
    ctx.fillStyle = rgbStr(leg.dark ? shellDark : shellBase, 0.96);
    ctx.beginPath();
    ctx.roundRect(leg.lx + leg.phase - 1.2, -3.2, 2.5, 4.6, 1.1);
    ctx.fill();
  }

  // Armored carapace dome (painterly warm ochre/brown gradient)
  const carapaceGrad = ctx.createLinearGradient(-10, -11, 10, -1);
  carapaceGrad.addColorStop(0, rgbStr(shellBase, 1));
  carapaceGrad.addColorStop(0.45, rgbStr(shellLight, 1));
  carapaceGrad.addColorStop(1, rgbStr(shellDark, 1));
  ctx.fillStyle = carapaceGrad;
  ctx.beginPath();
  ctx.moveTo(-10.5, -2.5);
  ctx.bezierCurveTo(-10.2, -9.8, -4.5, -11.4, 0.5, -11.1);
  ctx.bezierCurveTo(6.2, -10.8, 9.6, -7.8, 10.1, -2.4);
  ctx.quadraticCurveTo(0, -1.5, -10.5, -2.5);
  ctx.closePath();
  ctx.fill();

  // Subtle sunlit top rim on carapace
  ctx.strokeStyle = rgbStr(rimTint, 0.42);
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-8.4, -5.8);
  ctx.bezierCurveTo(-5.2, -10.2, 3.8, -10.5, 8.2, -6.0);
  ctx.stroke();

  // Nine-band curved armor ridges across mid-shell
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

  // Twin leathery upright ears
  ctx.fillStyle = rgbStr(shellDark, 0.96);
  ctx.beginPath();
  ctx.ellipse(-0.3, -3.5, 1.3, 3.1, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = rgbStr(shellBase, 0.98);
  ctx.beginPath();
  ctx.ellipse(0.9, -3.2, 1.25, 2.9, -0.08, 0, Math.PI * 2);
  ctx.fill();

  // Pointed head/snout
  ctx.fillStyle = rgbStr(shellLight, 0.98);
  ctx.beginPath();
  ctx.moveTo(-1.2, -2.2);
  ctx.quadraticCurveTo(3.4, -2.0, 7.6, -0.2);
  ctx.quadraticCurveTo(7.8, 0.7, 6.9, 1.1);
  ctx.quadraticCurveTo(2.4, 1.9, -1.2, 1.7);
  ctx.closePath();
  ctx.fill();

  // Dark beady eye & snout tip
  ctx.fillStyle = '#241a12';
  ctx.beginPath();
  ctx.arc(2.6, -0.6, 0.75, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#473425';
  ctx.beginPath();
  ctx.arc(7.3, 0.4, 0.75, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle foreground grass tufts around feet so it sits embedded in the lawn
  ctx.strokeStyle = 'rgba(72, 86, 46, 0.65)';
  ctx.lineWidth = 1.0;
  for (const gx of [-11, -3, 5, 11]) {
    ctx.beginPath();
    ctx.moveTo(gx, 2.1);
    ctx.lineTo(gx - 0.9, -0.8);
    ctx.stroke();
  }

  ctx.restore();
}

function drawOpossum(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  facing: 1 | -1,
  isMoving: boolean,
  sniffAmt: number,
  animTime: number,
  alpha: number,
  isHovered: boolean
): void {
  const stride = isMoving ? Math.sin(animTime * 7.8) : 0;
  const bobY = isMoving ? Math.abs(Math.sin(animTime * 7.8)) * 0.7 * scale : 0;
  const headPitch = isMoving
    ? Math.sin(animTime * 3.8) * 0.03
    : 0.08 + Math.sin(animTime * 6.5) * 0.07 * sniffAmt;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y - bobY);

  if (isHovered) {
    ctx.strokeStyle = 'rgba(218, 232, 255, 0.58)';
    ctx.lineWidth = 1.25;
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

  // Long slim curving pinkish-gray prehensile tail
  ctx.strokeStyle = 'rgba(202, 166, 174, 0.9)';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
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
    ctx.fillStyle = foot.dark ? '#383d48' : '#4a505e';
    ctx.beginPath();
    ctx.roundRect(foot.lx + foot.phase - 1.15, -3.4, 2.3, 4.7, 1.1);
    ctx.fill();
  }

  // Shaggy silvery-gray fur body (moonlit cool top highlight, charcoal-gray lower flank)
  const furGrad = ctx.createLinearGradient(-10, -10.5, 9, -1.5);
  furGrad.addColorStop(0, '#cfd4dd');
  furGrad.addColorStop(0.55, '#9ea5b2');
  furGrad.addColorStop(1, '#6c727f');
  ctx.fillStyle = furGrad;
  ctx.beginPath();
  ctx.moveTo(-10.0, -2.8);
  ctx.bezierCurveTo(-9.8, -9.2, -4.0, -10.4, 1.0, -9.8);
  ctx.bezierCurveTo(6.2, -9.2, 8.8, -6.5, 9.2, -2.5);
  ctx.quadraticCurveTo(0, -1.5, -10.0, -2.8);
  ctx.closePath();
  ctx.fill();

  // Subtle shaggy fur wisps along back
  ctx.strokeStyle = 'rgba(232, 238, 248, 0.48)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(-7.2, -7.2);
  ctx.lineTo(-5.0, -9.2);
  ctx.lineTo(-2.5, -9.8);
  ctx.lineTo(0.8, -9.7);
  ctx.lineTo(4.0, -8.8);
  ctx.stroke();

  // Pale whitish pointed opossum head, dark rounded ears, pink nose & eye glint
  ctx.save();
  ctx.translate(8.4, -4.6);
  ctx.rotate(headPitch);

  // Dark rounded ears with pale tip highlights
  ctx.fillStyle = '#2e333e';
  ctx.beginPath();
  ctx.ellipse(-0.4, -2.9, 1.5, 2.0, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#383d48';
  ctx.beginPath();
  ctx.ellipse(1.1, -2.7, 1.45, 1.95, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(222, 228, 238, 0.72)';
  ctx.beginPath();
  ctx.arc(1.2, -4.1, 0.55, 0, Math.PI * 2);
  ctx.fill();

  // Pale silvery-white pointed face
  ctx.fillStyle = '#e7ebf2';
  ctx.beginPath();
  ctx.moveTo(-1.2, -2.2);
  ctx.quadraticCurveTo(3.2, -1.9, 6.9, -0.1);
  ctx.quadraticCurveTo(7.1, 0.7, 6.2, 1.2);
  ctx.quadraticCurveTo(2.4, 2.0, -1.0, 1.6);
  ctx.closePath();
  ctx.fill();

  // Muted-pink nose tip
  ctx.fillStyle = '#e299a7';
  ctx.beginPath();
  ctx.arc(6.6, 0.4, 0.85, 0, Math.PI * 2);
  ctx.fill();

  // Dark eye + tiny moonlit catchlight glint
  ctx.fillStyle = '#191d24';
  ctx.beginPath();
  ctx.arc(2.5, -0.5, 0.85, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(248, 250, 255, 0.9)';
  ctx.beginPath();
  ctx.arc(2.75, -0.75, 0.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Moonlit foreground grass tips
  ctx.strokeStyle = 'rgba(42, 54, 48, 0.72)';
  ctx.lineWidth = 1.0;
  for (const gx of [-10, -2, 5, 10]) {
    ctx.beginPath();
    ctx.moveTo(gx, 2.1);
    ctx.lineTo(gx - 0.8, -0.8);
    ctx.stroke();
  }

  ctx.restore();
}

function drawTexasWildlife(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  geom: PanoramaGeometry,
  viewAz: number,
  lighting: SkyLighting,
  animTime: number,
  prefersReducedMotion: boolean,
  isHovered: boolean
): ScreenWildlife | null {
  const isDaytime = lighting.sunAlt > -2;
  const scale = clamp(geom.stripDrawH / 362, 0.85, 1.3);

  let az = 0;
  let yFrac = 0.895;
  let facing: 1 | -1 = 1;
  let isMoving = false;
  let sniffAmt = 0.6;
  let alpha = 1;

  if (prefersReducedMotion) {
    az = isDaytime ? 198 : 250;
    yFrac = 0.895;
    facing = isDaytime ? 1 : -1;
    isMoving = false;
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
    isMoving = patrol.isMoving;
    sniffAmt = patrol.sniffAmt;
    alpha = smoothstep(0, 0.9, cycleT) * smoothstep(activeSec, activeSec - 0.9, cycleT);
  }

  if (alpha <= 0.02) return null;

  const delta = wrap180(az - viewAz);
  if (Math.abs(delta) > FOV_DEG * 0.56) return null;

  const x = metrics.width * (0.5 + delta / FOV_DEG);
  const y = geom.stripTopY + yFrac * geom.stripDrawH;
  if (y > metrics.height + 16 || y < geom.stripTopY) return null;

  if (isDaytime) {
    drawArmadillo(ctx, x, y, scale, facing, isMoving, sniffAmt, animTime, lighting, alpha, isHovered);
    return {
      name: 'Nine-Banded Armadillo',
      detail: 'Daytime patrol · Sniffing the Breckenridge grass',
      x,
      y: y - 4 * scale,
    };
  }

  drawOpossum(ctx, x, y, scale, facing, isMoving, sniffAmt, animTime, alpha, isHovered);
  return {
    name: 'Virginia Opossum',
    detail: 'Nighttime visitor · Midnight Breckenridge patrol',
    x,
    y: y - 4 * scale,
  };
}

function drawWeatherEffects(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number,
  lighting: SkyLighting,
  animTime: number,
  weather: ResolvedSkyWeather,
  lightningPulse: number,
  lightningAz: number,
  prefersReducedMotion: boolean
): void {
  const { width, height, horizonY } = metrics;

  // Distant forked storm lightning bolt on active flash
  if (weather.isThunderstorm && lightningPulse > 0.08 && !prefersReducedMotion) {
    const dAz = wrap180(lightningAz - viewAz);
    if (Math.abs(dAz) < FOV_DEG * 0.6) {
      const bx = width * (0.5 + dAz / FOV_DEG);
      const startY = horizonY * 0.14;
      const endY = horizonY * 0.78;
      ctx.save();
      ctx.strokeStyle = `rgba(224, 236, 255, ${(lightningPulse * 0.85).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(180, 210, 255, 0.9)';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(bx, startY);
      const segs = 6;
      let cx = bx;
      let cy = startY;
      for (let i = 1; i <= segs; i++) {
        const t = i / segs;
        const jitter = ((i % 2 === 0 ? 1 : -1) * (5 + ((i * 7) % 6))) * (1 - t * 0.3);
        cx += jitter;
        cy = lerp(startY, endY, t);
        ctx.lineTo(cx, cy);
        if (i === 3) {
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + 12, cy + 20);
          ctx.moveTo(cx, cy);
        }
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  if (weather.precipKind === 'none') return;

  const t = prefersReducedMotion ? 0 : animTime;
  const isSnow = weather.precipKind === 'snow';
  const count =
    weather.precipKind === 'heavy-rain'
      ? 110
      : weather.precipKind === 'rain'
        ? 72
        : weather.precipKind === 'snow'
          ? 52
          : 38;

  const speedY = isSnow
    ? 44
    : weather.precipKind === 'heavy-rain'
      ? 680
      : weather.precipKind === 'rain'
        ? 520
        : 360;
  const windSlant = clamp(0.14 + weather.windSpeedMph * 0.012, 0.14, 0.55);
  const streakLen = isSnow
    ? 3
    : weather.precipKind === 'heavy-rain'
      ? 22
      : weather.precipKind === 'rain'
        ? 16
        : 10;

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
    ctx.fillStyle = rgbStr(rainRgb, baseAlpha);
    for (let i = 0; i < count; i++) {
      const seedX = ((i * 73.17) % 1);
      const seedY = ((i * 37.91) % 1);
      const drift = Math.sin(t * 1.4 + i) * 14 + t * speedY * windSlant;
      const x = (((seedX * (width + 60) + drift) % (width + 60)) + (width + 60)) % (width + 60) - 30;
      const y = ((seedY * (height + 40) + t * speedY * (0.85 + (i % 3) * 0.12)) % (height + 40)) - 20;
      ctx.beginPath();
      ctx.arc(x, y, 1.4 + (i % 2) * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.lineCap = 'round';
    ctx.lineWidth = weather.precipKind === 'heavy-rain' ? 1.25 : 1.0;
    ctx.strokeStyle = rgbStr(rainRgb, baseAlpha);
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const seedX = ((i * 61.37) % 1);
      const seedY = ((i * 29.73) % 1);
      const depthScale = 0.78 + (i % 4) * 0.14;
      const fall = t * speedY * depthScale;
      const y = ((seedY * (height + 80) + fall) % (height + 80)) - 40;
      const x =
        (((seedX * (width + 120) - fall * windSlant) % (width + 120)) + (width + 120)) %
          (width + 120) -
        60;
      const len = streakLen * depthScale;
      ctx.moveTo(x, y);
      ctx.lineTo(x - len * windSlant, y + len);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawCompassStrip(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number
): void {
  const { width, height } = metrics;
  const uiScale = computeUiScale(metrics);
  const stripY = height - Math.round(24 * uiScale);

  ctx.save();
  const bg = ctx.createLinearGradient(0, stripY - 12 * uiScale, 0, height);
  bg.addColorStop(0, 'rgba(6, 10, 18, 0)');
  bg.addColorStop(0.55, 'rgba(6, 10, 18, 0.44)');
  bg.addColorStop(1, 'rgba(6, 10, 18, 0.76)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, stripY - 12 * uiScale, width, 36 * uiScale);

  ctx.font = `600 ${Math.round(10 * uiScale * 10) / 10}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.lineJoin = 'round';

  const startTick = Math.floor((viewAz - FOV_DEG * 0.55) / 15) * 15;
  const endTick = viewAz + FOV_DEG * 0.55;
  const rightSafe = width > 820 ? width - 156 : width - 108;

  for (let deg = startTick; deg <= endTick; deg += 15) {
    const az = wrap360(deg);
    const delta = deg - viewAz;
    const x = width * (0.5 + delta / FOV_DEG);
    if (x < 28 || x > width - 28) continue;

    const isCardinal45 = az % 45 === 0;
    const isMajor90 = az % 90 === 0;

    ctx.strokeStyle = isMajor90
      ? 'rgba(248, 250, 255, 0.85)'
      : isCardinal45
        ? 'rgba(235, 242, 255, 0.58)'
        : 'rgba(220, 230, 248, 0.30)';
    ctx.lineWidth = isMajor90 ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(x, height);
    ctx.lineTo(x, height - (isCardinal45 ? 7 : 4));
    ctx.stroke();

    if (isCardinal45 && x <= rightSafe) {
      const label = compassFromAzimuth(az);
      ctx.strokeStyle = 'rgba(6, 10, 18, 0.85)';
      ctx.lineWidth = 2.8;
      ctx.strokeText(label, x, height - 8);
      ctx.fillStyle = isMajor90 ? 'rgba(255, 252, 244, 0.96)' : 'rgba(228, 236, 250, 0.82)';
      ctx.fillText(label, x, height - 8);
    }
  }
  ctx.restore();
}

function drawSeamAtmosphereAndLivingForeground(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  panoGeom: PanoramaGeometry,
  viewAz: number,
  lighting: SkyLighting,
  animTime: number,
  prefersReducedMotion: boolean
): void {
  const { width, height, horizonY } = metrics;
  ctx.save();

  // 1. Subtle horizon-hugging atmospheric mist at inter-cardinal seams (45°, 135°, 225°, 315°)
  // Strictly low-contrast, feathered haze along the distant horizon band (zero hard shapes)
  const seamMistColor: RGB = lighting.nightFactor > 0.5
    ? [18, 28, 48]
    : lighting.goldenFactor > 0.25
      ? [206, 152, 126]
      : [204, 218, 226];
  const seamMistAlpha = lighting.nightFactor > 0.5 ? 0.20 : lighting.goldenFactor > 0.25 ? 0.22 : 0.20;
  const seamHalfW = Math.max(56, (12.0 / FOV_DEG) * width);

  for (const seamAz of [45, 135, 225, 315]) {
    const dAz = wrap180(seamAz - viewAz);
    if (Math.abs(dAz) > FOV_DEG * 0.62) continue;
    const sx = width * (0.5 + dAz / FOV_DEG);
    const bandTop = horizonY - 14;
    const bandH = Math.max(24, (height - horizonY) * 0.48);

    // Feathered elliptical horizon-haze whisper (concentrated along the distant ridge line)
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
  // Rendered in all lighting regimes so it sits naturally on the fencepost day and night
  {
    const lanternAz = 166.9;
    const lDelta = wrap180(lanternAz - viewAz);
    if (Math.abs(lDelta) <= FOV_DEG * 0.56) {
      const ls = clamp(panoGeom.stripDrawH / 260, 0.72, 1.42);
      const lx = width * (0.5 + lDelta / FOV_DEG);
      const ly = panoGeom.stripTopY + 0.772 * panoGeom.stripDrawH;
      const postBaseY = panoGeom.stripTopY + 0.905 * panoGeom.stripDrawH;
      const hookX = lx - 4.5 * ls;

      const ironCol = lighting.nightFactor > 0.5
        ? 'rgba(20, 24, 34, 0.92)'
        : lighting.goldenFactor > 0.25
          ? 'rgba(46, 34, 28, 0.92)'
          : 'rgba(54, 48, 42, 0.88)';
      const postCol = lighting.nightFactor > 0.5
        ? 'rgba(30, 26, 24, 0.92)'
        : lighting.goldenFactor > 0.25
          ? 'rgba(78, 56, 42, 0.92)'
          : 'rgba(104, 82, 62, 0.90)';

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

      // Lantern hood & base
      ctx.fillStyle = ironCol;
      ctx.beginPath();
      ctx.moveTo(lx - 4.2 * ls, ly - 4.2 * ls);
      ctx.lineTo(lx, ly - 7.2 * ls);
      ctx.lineTo(lx + 4.2 * ls, ly - 4.2 * ls);
      ctx.closePath();
      ctx.fill();

      // Glass chimney globe (warm amber glow at dusk/night, soft translucent glass in daylight)
      const lampOn = smoothstep(3.5, -4.0, lighting.sunAlt);
      ctx.fillStyle = lampOn > 0.05
        ? `rgba(255, 224, 142, ${(0.35 + 0.62 * lampOn).toFixed(3)})`
        : 'rgba(232, 238, 242, 0.52)';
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
  // (organically softens foreground texture seams & adds gentle breeze motion)
  const grassPalette: readonly RGB[] = lighting.nightFactor > 0.45
    ? [[14, 21, 34], [20, 29, 44], [10, 16, 26]]
    : lighting.goldenFactor > 0.25
      ? [[92, 62, 34], [64, 48, 28], [126, 86, 44]]
      : [[148, 126, 68], [102, 100, 56], [72, 74, 44]];
  const grassAlpha = lighting.nightFactor > 0.45 ? 0.62 : lighting.goldenFactor > 0.25 ? 0.56 : 0.52;
  const bladeCount = Math.min(64, Math.max(28, Math.floor(width / 20)));
  const swayT = prefersReducedMotion ? 0 : animTime * 1.35;
  ctx.lineCap = 'round';
  for (let i = 0; i < bladeCount; i++) {
    const phase = (i * 19.37) % 1;
    const worldDeg = ((i / bladeCount) * 360 + phase * 8) % 360;
    const dAz = wrap180(worldDeg - viewAz);
    if (Math.abs(dAz) > FOV_DEG * 0.55) continue;
    const bx = width * (0.5 + dAz / FOV_DEG);
    // Slightly taller, fuller asymmetric bluestem cluster across West foreground (260°-282°)
    const inWestCluster = worldDeg >= 260 && worldDeg <= 282;
    const bh = (inWestCluster ? 16 : 9) + ((i * 7) % (inWestCluster ? 18 : 13));
    const lean = Math.sin(swayT + i * 0.85) * 3.4 + (((i % 5) - 2) * (inWestCluster ? 2.1 : 1.4));
    ctx.strokeStyle = rgbStr(grassPalette[i % grassPalette.length], grassAlpha);
    ctx.lineWidth = (inWestCluster ? 1.55 : 1.15) + (i % 3) * 0.35;
    ctx.beginPath();
    ctx.moveTo(bx, height);
    ctx.quadraticCurveTo(bx + lean * 0.45, height - bh * 0.55, bx + lean, height - bh);
    ctx.stroke();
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
// Controller Factory
// ---------------------------------------------------------------------------

export function createSkyWindow360(options: SkyWindow360Options): SkyWindow360Controller {
  const {
    skyCanvas,
    sceneCanvas,
    initialAzimuth = 180,
    onStateChange,
    onIssPassesLoaded,
  } = options;

  const sceneCtx = sceneCanvas.getContext('2d');
  const abortController = new AbortController();
  const { signal } = abortController;

  const skyDome = createSkyDomeRenderer(skyCanvas, signal);

  // Offscreen reusable buffer for source-atop 24-hour landscape relighting
  const panoBuffer =
    typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const panoBufferCtx = panoBuffer?.getContext('2d') ?? null;
  let meadowRevealCanvas: HTMLCanvasElement | null = null;
  let meadowRevealCtx: CanvasRenderingContext2D | null = null;

  let panoImg: HTMLImageElement | null = null;
  let panoLoaded = false;

  // Reduced motion preference
  const motionQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
  let prefersReducedMotion = motionQuery?.matches ?? false;

  // Viewport sizing
  const initH = Math.max(1, sceneCanvas.clientHeight || 420);
  const initRatio = computeHorizonRatio(initH);
  let metrics: ViewportMetrics = {
    width: Math.max(1, sceneCanvas.clientWidth || 800),
    height: initH,
    dpr: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1,
    horizonY: Math.round(initH * initRatio),
    horizonRatio: initRatio,
  };

  let panoUhdRequested = false;
  const maybeUpgradePanoramaToUhd = () => {
    if (panoUhdRequested || typeof Image === 'undefined') return;
    if (metrics.width * metrics.dpr < 1400 && metrics.height < 680) return;
    panoUhdRequested = true;
    const uhd = new Image();
    uhd.decoding = 'async';
    uhd.onload = () => {
      if (destroyed) return;
      panoImg = uhd;
      panoLoaded = true;
      needsStaticRedraw = true;
      scheduleFrame();
    };
    uhd.src = PANO_UHD_IMAGE_SRC;
  };

  const syncCanvasDimensions = () => {
    const paneRect = skyCanvas.parentElement?.getBoundingClientRect();
    const sceneRect = sceneCanvas.getBoundingClientRect();
    const rectW = sceneRect.width || paneRect?.width || sceneCanvas.clientWidth || 800;
    const rectH = sceneRect.height || paneRect?.height || sceneCanvas.clientHeight || 420;
    const w = Math.max(1, Math.round(rectW));
    const h = Math.max(1, Math.round(rectH));
    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const horizonRatio = computeHorizonRatio(h);

    metrics = {
      width: w,
      height: h,
      dpr,
      horizonY: Math.round(h * horizonRatio),
      horizonRatio,
    };
    FOV_DEG = computeAspectFov(w, h, horizonRatio);

    const backingW = Math.round(w * dpr);
    const backingH = Math.round(h * dpr);

    skyCanvas.style.width = '100%';
    skyCanvas.style.height = '100%';
    if (skyCanvas.width !== backingW || skyCanvas.height !== backingH) {
      skyCanvas.width = backingW;
      skyCanvas.height = backingH;
    }
    if (sceneCanvas.width !== backingW || sceneCanvas.height !== backingH) {
      sceneCanvas.width = backingW;
      sceneCanvas.height = backingH;
    }
    if (panoBuffer && (panoBuffer.width !== backingW || panoBuffer.height !== backingH)) {
      panoBuffer.width = backingW;
      panoBuffer.height = backingH;
    }
    maybeUpgradePanoramaToUhd();
  };
  syncCanvasDimensions();

  // State
  let viewAzimuth = wrap360(initialAzimuth);
  let targetAzimuth: number | null = null;
  let velocityDegPerSec = 0;
  let isDragging = false;
  let dragLastX = 0;
  let dragLastTs = 0;

  let currentDate = new Date();
  const initSun = sunPosition(currentDate, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
  let currentSolar: SolarState = {
    altitude: initSun.altitude,
    azimuth: wrap360(initSun.azimuth),
    resolved: initSun.altitude < -4 ? 'night' : initSun.altitude <= 10 ? 'golden' : 'paper',
    phaseLabel: 'Breckenridge Sky',
    shadowX: 0,
    shadowY: 16,
    shadowBlur: 20,
    beamAngle: 0,
    beamOpacity: 0.14,
    isPreviewOverride: false,
  };
  let isLiveMode = true;

  // Strictly ISS-only satellite catalog & upcoming passes
  let catalog: readonly OrbitalElement[] = FALLBACK_SATELLITES;
  let focusedPass: VisiblePass | null = null;
  let passes: VisiblePass[] = findUpcomingVisiblePasses(
    catalog,
    currentDate,
    BRECKENRIDGE_LAT,
    BRECKENRIDGE_LON,
    { hoursAhead: 24, minPeakAlt: 10, maxPasses: 16, issOnly: true, includeDaylightIss: true }
  );

  // Cached astronomical & ISS data
  let lastStarDateMs = -Infinity;
  let cachedStars: ProjectedStar[] = [];
  let cachedConstellations: ProjectedConstellation[] = [];

  let lastPlanetDateMs = -Infinity;
  let cachedPlanets: ProjectedPlanet[] = [];
  let visiblePlanets: ProjectedPlanet[] = [];

  let focusedPlanetId: PlanetId | null = null;
  let focusedPlanetUntilMs = 0;

  let lastTrackDateMs = -Infinity;
  let activeTracks: SatelliteTrack[] = [];
  let screenBeacons: ScreenBeacon[] = [];
  let screenPlanets: ScreenPlanet[] = [];
  let screenSun: ScreenSun | null = null;
  let screenMoon: ScreenMoon | null = null;
  let screenStars: ScreenStar[] = [];
  let screenWildlife: ScreenWildlife | null = null;
  let lastPanoGeom: PanoramaGeometry | null = null;
  let lastSunAlt = 0;
  const petReactions: Array<{ az: number; yFrac: number; text: string; color: string; bornAt: number }> = [];

  let showCelestialPaths = true;
  let cachedPaths: DailyCelestialPaths = buildDailyCelestialPaths(currentDate);

  let activeMeteor: MeteorState | null = null;
  let meteorCooldownSec = 6.5;
  const meteorRand = seededRand(42019);

  let resolvedWeather: ResolvedSkyWeather = DEFAULT_SKY_WEATHER;
  let cloudTime = 0;
  let lightningCooldownSec = 3.2;
  let lightningAgeSec = -1;
  let lightningAz = 250;
  const lightningRand = seededRand(8191);

  // Pointer hover state
  let pointerX: number | null = null;
  let pointerY: number | null = null;
  let hoveredTarget: SkyWindow360State['hoveredTarget'] = null;
  let hoveredIss = false;
  let hoveredPlanetId: PlanetId | null = null;
  let hoveredSun = false;
  let hoveredMoon = false;
  let hoveredStarId: number | null = null;
  let hoveredWildlife = false;

  // State emission deduplication
  let lastNotifiedAz = -999;
  let lastNotifiedCompass = '';
  let lastNotifiedLandmark = '';
  let lastNotifiedIssOverhead: boolean | null = null;
  let lastNotifiedHoverKey = '';
  let lastNotifiedPlanetsKey = '';

  const emitStateIfChanged = (force = false) => {
    if (!onStateChange) return;
    const roundedAz = wrap360(Number(viewAzimuth.toFixed(1)));
    const compassLabel = compassFromAzimuth(roundedAz);
    const landmarkLabel = landmarkFromAzimuth(roundedAz);
    const issOverhead = activeTracks.some((t) => t.isAboveHorizon);
    const hoverKey = hoveredTarget ? `${hoveredTarget.name}|${hoveredTarget.detail}` : '';
    const planetsKey = visiblePlanets
      .map((p) => `${p.id}:${Math.round(p.altitude)}:${Math.round(p.azimuth)}`)
      .join(',');

    const changed =
      force ||
      Math.abs(wrap180(roundedAz - lastNotifiedAz)) >= 0.1 ||
      compassLabel !== lastNotifiedCompass ||
      landmarkLabel !== lastNotifiedLandmark ||
      issOverhead !== lastNotifiedIssOverhead ||
      hoverKey !== lastNotifiedHoverKey ||
      planetsKey !== lastNotifiedPlanetsKey;

    if (!changed) return;

    lastNotifiedAz = roundedAz;
    lastNotifiedCompass = compassLabel;
    lastNotifiedLandmark = landmarkLabel;
    lastNotifiedIssOverhead = issOverhead;
    lastNotifiedHoverKey = hoverKey;
    lastNotifiedPlanetsKey = planetsKey;

    onStateChange({
      viewAzimuth: roundedAz,
      compassLabel,
      landmarkLabel,
      issOverhead,
      hoveredTarget: hoveredTarget ? { ...hoveredTarget } : null,
      visiblePlanets: visiblePlanets.map((p) => ({ ...p })),
    });
  };

  const refreshTracks = (force = false) => {
    const nowMs = currentDate.valueOf();
    if (!force && Math.abs(nowMs - lastTrackDateMs) < 500) {
      return;
    }
    lastTrackDateMs = nowMs;
    activeTracks = getActiveSatelliteTracks(
      catalog,
      currentDate,
      BRECKENRIDGE_LAT,
      BRECKENRIDGE_LON,
      { issOnly: true, windowMinutes: 6, stepSeconds: 15 }
    );
  };

  const refreshStars = (force = false) => {
    const nowMs = currentDate.valueOf();
    if (!force && Math.abs(nowMs - lastStarDateMs) < 10_000 && cachedStars.length > 0) {
      return;
    }
    lastStarDateMs = nowMs;
    const projected = projectStarCatalog(currentDate, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    cachedStars = projected.stars;
    cachedConstellations = projected.constellations;
  };

  const refreshPlanets = (force = false) => {
    const nowMs = currentDate.valueOf();
    if (!force && Math.abs(nowMs - lastPlanetDateMs) < 10_000 && cachedPlanets.length > 0) {
      return;
    }
    lastPlanetDateMs = nowMs;
    cachedPlanets = projectPlanets(currentDate, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    visiblePlanets = cachedPlanets.filter((p) => p.altitude > 1 && p.elongationDeg > 7);
  };

  const refreshCelestialPaths = () => {
    const { dayKey } = getBreckenridgeDayInfo(currentDate);
    if (cachedPaths.dayKey !== dayKey) {
      cachedPaths = buildDailyCelestialPaths(currentDate);
    }
  };

  const updateHoverHitTest = () => {
    if (pointerX === null || pointerY === null || isDragging) {
      if (
        hoveredTarget !== null ||
        hoveredIss ||
        hoveredPlanetId !== null ||
        hoveredSun ||
        hoveredMoon ||
        hoveredStarId !== null ||
        hoveredWildlife
      ) {
        hoveredTarget = null;
        hoveredIss = false;
        hoveredPlanetId = null;
        hoveredSun = false;
        hoveredMoon = false;
        hoveredStarId = null;
        hoveredWildlife = false;
        sceneCanvas.style.cursor = isDragging ? 'grabbing' : 'grab';
        emitStateIfChanged();
      }
      return;
    }

    let nextTarget: SkyWindow360State['hoveredTarget'] = null;
    let nextIss = false;
    let nextPlanetId: PlanetId | null = null;
    let nextSun = false;
    let nextMoon = false;
    let nextStarId: number | null = null;
    let nextWildlife = false;

    // 1. ISS beacon (highest priority)
    let bestIssDist = SAT_HIT_RADIUS_PX;
    for (const b of screenBeacons) {
      const d = Math.hypot(b.x - pointerX, b.y - pointerY);
      if (d <= bestIssDist) {
        bestIssDist = d;
        nextIss = true;
        const alt = Math.round(b.track.current.alt);
        const az = Math.round(b.track.current.az);
        const status = b.track.current.sunlit ? 'Sunlit' : 'Shadow';
        nextTarget = {
          name: b.track.label,
          detail: `Alt ${alt}° · Az ${az}° ${compassFromAzimuth(az)} · ${status} · ${Math.round(b.track.current.rangeKm)} km`,
        };
      }
    }

    // 2. Visible planets
    if (!nextTarget) {
      let bestPlanetDist = PLANET_HIT_RADIUS_PX;
      for (const sp of screenPlanets) {
        const d = Math.hypot(sp.x - pointerX, sp.y - pointerY);
        if (d <= bestPlanetDist) {
          bestPlanetDist = d;
          nextPlanetId = sp.planet.id;
          const alt = Math.round(sp.planet.altitude);
          const az = Math.round(sp.planet.azimuth);
          nextTarget = {
            name: sp.planet.name,
            detail: `Alt ${alt}° · Az ${az}° ${compassFromAzimuth(az)} · Mag ${formatMagnitude(sp.planet.magnitude)}`,
          };
        }
      }
    }

    // 3. The Sun
    if (!nextTarget && screenSun) {
      const d = Math.hypot(screenSun.x - pointerX, screenSun.y - pointerY);
      if (d <= SUN_HIT_RADIUS_PX) {
        nextSun = true;
        const az = Math.round(screenSun.az);
        nextTarget = {
          name: 'The Sun',
          detail: `Alt ${formatSignedDeg(screenSun.alt)} · Az ${az}° (${compassFromAzimuth(az)}) · ${currentSolar.phaseLabel}`,
        };
      }
    }

    // 4. The Moon
    if (!nextTarget && screenMoon) {
      const d = Math.hypot(screenMoon.x - pointerX, screenMoon.y - pointerY);
      if (d <= MOON_HIT_RADIUS_PX) {
        nextMoon = true;
        const pct = Math.round(screenMoon.fraction * 100);
        const phase = capitalizeFirst(moonPhaseName(screenMoon.fraction, screenMoon.waxing));
        const az = Math.round(screenMoon.az);
        nextTarget = {
          name: 'The Moon',
          detail: `${phase} (${pct}% lit) · Alt ${formatSignedDeg(screenMoon.alt)} · Az ${az}°`,
        };
      }
    }

    // 5. Major named stars
    if (!nextTarget) {
      let bestStarDist = STAR_HIT_RADIUS_PX;
      for (const ss of screenStars) {
        const d = Math.hypot(ss.x - pointerX, ss.y - pointerY);
        if (d <= bestStarDist && ss.star.name) {
          bestStarDist = d;
          nextStarId = ss.star.id;
          const az = Math.round(ss.star.azimuth);
          const northNote = ss.star.id === POLARIS_HIP_ID ? ' · North Star' : '';
          nextTarget = {
            name: ss.star.name,
            detail: `Mag ${formatMagnitude(ss.star.mag)} · Alt ${formatSignedDeg(ss.star.altitude)} · Az ${az}° (${compassFromAzimuth(az)})${northNote}`,
          };
        }
      }
    }

    // 6. Foreground Breckenridge Texas wildlife Easter Eggs
    if (!nextTarget && screenWildlife) {
      const d = Math.hypot(screenWildlife.x - pointerX, screenWildlife.y - pointerY);
      if (d <= WILDLIFE_HIT_RADIUS_PX) {
        nextWildlife = true;
        nextTarget = {
          name: screenWildlife.name,
          detail: screenWildlife.detail,
        };
      }
    }

    // 7. Scout & Theo in the South Oak Meadow (hoverable & pettable!)
    if (!nextTarget && lastPanoGeom) {
      const pets: ReadonlyArray<{ az: number; yFrac: number; r: number; name: string; detail: string }> = [
        { az: 179.0, yFrac: 0.815, r: 34, name: 'Scout', detail: 'Sweet 14-year-old girl on meadow patrol · click to pet 🐾' },
        { az: 171.4, yFrac: 0.848, r: 26, name: 'Theo', detail: 'Black cat curled on the warm limestone · click to pet 🐈‍⬛' },
      ];
      for (const pet of pets) {
        const dAz = wrap180(pet.az - viewAzimuth);
        if (Math.abs(dAz) > FOV_DEG * 0.54) continue;
        const px = metrics.width * (0.5 + dAz / FOV_DEG);
        const py = lastPanoGeom.stripTopY + pet.yFrac * lastPanoGeom.stripDrawH;
        if (Math.hypot(px - pointerX, py - pointerY) <= pet.r) {
          nextTarget = { name: pet.name, detail: pet.detail };
          break;
        }
      }
    }

    const changed =
      nextIss !== hoveredIss ||
      nextPlanetId !== hoveredPlanetId ||
      nextSun !== hoveredSun ||
      nextMoon !== hoveredMoon ||
      nextStarId !== hoveredStarId ||
      nextWildlife !== hoveredWildlife ||
      nextTarget?.name !== hoveredTarget?.name ||
      nextTarget?.detail !== hoveredTarget?.detail;

    if (changed) {
      hoveredTarget = nextTarget;
      hoveredIss = nextIss;
      hoveredPlanetId = nextPlanetId;
      hoveredSun = nextSun;
      hoveredMoon = nextMoon;
      hoveredStarId = nextStarId;
      hoveredWildlife = nextWildlife;
      sceneCanvas.style.cursor = nextTarget ? 'pointer' : 'grab';
      emitStateIfChanged();
    }
  };

  const renderBreckenridgePanorama = (
    ctx: CanvasRenderingContext2D,
    lighting: SkyLighting
  ): PanoramaGeometry | null => {
    if (!panoLoaded || !panoImg) return null;

    const imgW = panoImg.naturalWidth || PANO_DEFAULT_W;
    const imgH = panoImg.naturalHeight || PANO_DEFAULT_H;
    const geom = getPanoramaGeometry(metrics, imgW, imgH);
    const { width, height, dpr } = metrics;

    const pxPerDeg = imgW / 360;
    const srcTotalW = FOV_DEG * pxPerDeg;
    const startAz = wrap360(viewAzimuth - FOV_DEG * 0.5);
    const srcXStart = (startAz / 360) * imgW;

    const drawSlices = (targetCtx: CanvasRenderingContext2D) => {
      targetCtx.imageSmoothingEnabled = true;
      targetCtx.imageSmoothingQuality = 'high';
      if (srcXStart + srcTotalW <= imgW) {
        targetCtx.drawImage(
          panoImg!,
          srcXStart,
          0,
          srcTotalW,
          imgH,
          0,
          geom.stripTopY,
          width,
          geom.stripDrawH
        );
      } else {
        const slice1SrcW = imgW - srcXStart;
        const slice2SrcW = srcTotalW - slice1SrcW;
        const slice1DestW = (slice1SrcW / srcTotalW) * width;
        const slice2DestW = width - slice1DestW;

        targetCtx.drawImage(
          panoImg!,
          srcXStart,
          0,
          slice1SrcW,
          imgH,
          0,
          geom.stripTopY,
          slice1DestW + 0.6,
          geom.stripDrawH
        );
        targetCtx.drawImage(
          panoImg!,
          0,
          0,
          slice2SrcW,
          imgH,
          slice1DestW,
          geom.stripTopY,
          slice2DestW,
          geom.stripDrawH
        );
      }
    };

    if (panoBuffer && panoBufferCtx) {
      const backingW = panoBuffer.width;
      const backingH = panoBuffer.height;

      panoBufferCtx.save();
      panoBufferCtx.setTransform(1, 0, 0, 1, 0, 0);
      panoBufferCtx.clearRect(0, 0, backingW, backingH);
      panoBufferCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      panoBufferCtx.globalCompositeOperation = 'source-over';
      panoBufferCtx.globalAlpha = 1;

      drawSlices(panoBufferCtx);

      // Composite source-atop 24-hour atmospheric relighting so transparent sky stays 100% untouched
      panoBufferCtx.globalCompositeOperation = 'source-atop';

      // 1. Day sunlight crispness (sunAlt > 18)
      if (lighting.dayFactor > 0.04) {
        const dayGrad = panoBufferCtx.createLinearGradient(0, 0, width, 0);
        for (const u of [0, 0.25, 0.5, 0.75, 1]) {
          const az = viewAzimuth + (u - 0.5) * FOV_DEG;
          const sunward = 0.5 + 0.5 * Math.cos(((az - lighting.sunAz) * Math.PI) / 180);
          dayGrad.addColorStop(
            u,
            `rgba(255, 242, 206, ${(lighting.dayFactor * (0.03 + 0.06 * sunward)).toFixed(3)})`
          );
        }
        panoBufferCtx.fillStyle = dayGrad;
        panoBufferCtx.fillRect(0, 0, width, height);
      }

      // 2. Golden Hour / Dawn directional amber-terracotta vs cool indigo dusk shadow
      // Keep glaze subtle (0.14–0.22) so dark ink outlines & foliage stay rich and crisp instead of milky/faded.
      if (lighting.goldenFactor > 0.02) {
        const goldGrad = panoBufferCtx.createLinearGradient(0, 0, width, 0);
        for (const u of [0, 0.25, 0.5, 0.75, 1]) {
          const az = viewAzimuth + (u - 0.5) * FOV_DEG;
          const sunward = clamp01(0.5 + 0.5 * Math.cos(((az - lighting.sunAz) * Math.PI) / 180));
          const col = lerpRgb([34, 44, 92], [218, 102, 32], sunward);
          const alpha = lighting.goldenFactor * lerp(0.14, 0.22, sunward);
          goldGrad.addColorStop(u, rgbStr(col, alpha));
        }
        panoBufferCtx.fillStyle = goldGrad;
        panoBufferCtx.fillRect(0, 0, width, height);

        // Subtle warm low-horizon bounce & grounded foreground shadow
        const rimGrad = panoBufferCtx.createLinearGradient(0, metrics.horizonY - 12, 0, height);
        rimGrad.addColorStop(0, `rgba(242, 138, 68, ${(0.10 * lighting.goldenFactor).toFixed(3)})`);
        rimGrad.addColorStop(0.32, `rgba(176, 86, 60, ${(0.04 * lighting.goldenFactor).toFixed(3)})`);
        rimGrad.addColorStop(1, `rgba(18, 12, 22, ${(0.22 * lighting.goldenFactor).toFixed(3)})`);
        panoBufferCtx.fillStyle = rimGrad;
        panoBufferCtx.fillRect(0, metrics.horizonY - 12, width, height - (metrics.horizonY - 12));
      }

      // 3. Twilight -> Bortle-3 Night (#0a1122 up to ~0.78 dark tint so daytime yellow grass turns moonlit dark)
      const nightTintStrength = smoothstep(3, -10.5, lighting.sunAlt);
      if (nightTintStrength > 0.01) {
        const moonRelief = lighting.moonAlt > 2 ? 0.04 * lighting.moonFrac * lighting.nightFactor : 0;
        const topAlpha = clamp01(nightTintStrength * 0.72 - moonRelief);
        const midAlpha = clamp01(nightTintStrength * 0.78 - moonRelief * 0.6);
        const botAlpha = clamp01(nightTintStrength * 0.84 - moonRelief * 0.3);

        const nightGrad = panoBufferCtx.createLinearGradient(0, geom.stripTopY, 0, height);
        nightGrad.addColorStop(0, `rgba(10, 17, 34, ${topAlpha.toFixed(3)})`);
        nightGrad.addColorStop(PANO_HORIZON_FRAC, `rgba(10, 17, 34, ${midAlpha.toFixed(3)})`);
        nightGrad.addColorStop(1, `rgba(8, 14, 28, ${botAlpha.toFixed(3)})`);
        panoBufferCtx.fillStyle = nightGrad;
        panoBufferCtx.fillRect(0, 0, width, height);
      }

      panoBufferCtx.restore();

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(panoBuffer, 0, 0);
      ctx.restore();

      // Local feathered warm oil-lantern illumination reveal for Scout & Theo in the South Meadow
      // so Scout's warm ginger-tan coat and the pale limestone rock behind Theo glow naturally by lantern light.
      if (nightTintStrength > 0.04) {
        const meadowDelta = wrap180(173.8 - viewAzimuth);
        if (Math.abs(meadowDelta) <= FOV_DEG * 0.64) {
          if (!meadowRevealCanvas && typeof document !== 'undefined') {
            meadowRevealCanvas = document.createElement('canvas');
            meadowRevealCtx = meadowRevealCanvas.getContext('2d');
          }
          if (meadowRevealCanvas && meadowRevealCtx) {
            const centerX = width * (0.5 + meadowDelta / FOV_DEG);
            const centerY = geom.stripTopY + 0.825 * geom.stripDrawH;
            const rx = Math.max(62, (13.2 / FOV_DEG) * width);
            const ry = Math.max(36, 0.175 * geom.stripDrawH);
            const boxX = Math.floor(centerX - rx);
            const boxY = Math.floor(centerY - ry);
            const boxW = Math.max(16, Math.ceil(rx * 2));
            const boxH = Math.max(16, Math.ceil(ry * 2));

            const backingBoxW = Math.max(16, Math.ceil(boxW * dpr));
            const backingBoxH = Math.max(16, Math.ceil(boxH * dpr));
            if (meadowRevealCanvas.width !== backingBoxW || meadowRevealCanvas.height !== backingBoxH) {
              meadowRevealCanvas.width = backingBoxW;
              meadowRevealCanvas.height = backingBoxH;
            }

            meadowRevealCtx.save();
            meadowRevealCtx.setTransform(1, 0, 0, 1, 0, 0);
            meadowRevealCtx.clearRect(0, 0, backingBoxW, backingBoxH);
            meadowRevealCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
            meadowRevealCtx.globalCompositeOperation = 'source-over';
            meadowRevealCtx.globalAlpha = 1;
            meadowRevealCtx.translate(-boxX, -boxY);
            drawSlices(meadowRevealCtx);

            // Warm kerosene oil-lantern amber grading on the lit meadow patch
            meadowRevealCtx.globalCompositeOperation = 'source-atop';
            meadowRevealCtx.fillStyle = `rgba(255, 186, 98, ${(0.28 * nightTintStrength).toFixed(3)})`;
            meadowRevealCtx.fillRect(boxX, boxY, boxW, boxH);

            // Soft radial feather mask
            meadowRevealCtx.globalCompositeOperation = 'destination-in';
            meadowRevealCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
            meadowRevealCtx.translate(boxW * 0.5, boxH * 0.5);
            meadowRevealCtx.scale(1, ry / rx);
            const maskGrad = meadowRevealCtx.createRadialGradient(0, 0, rx * 0.14, 0, 0, rx);
            maskGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
            maskGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.62)');
            maskGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
            meadowRevealCtx.fillStyle = maskGrad;
            meadowRevealCtx.beginPath();
            meadowRevealCtx.arc(0, 0, rx, 0, Math.PI * 2);
            meadowRevealCtx.fill();
            meadowRevealCtx.restore();

            ctx.save();
            ctx.globalAlpha = clamp01(0.54 * nightTintStrength);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(meadowRevealCanvas, boxX, boxY, boxW, boxH);
            ctx.restore();
          }
        }
      }
    } else {
      ctx.save();
      drawSlices(ctx);
      ctx.restore();
    }

    return geom;
  };

  // Load Breckenridge 360° illustrated panorama (1x immediate + UHD 2x auto-upgrade for HiDPI/4K)
  if (typeof Image !== 'undefined') {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (destroyed) return;
      if (!panoImg || panoImg === img) {
        panoImg = img;
        panoLoaded = true;
        needsStaticRedraw = true;
        scheduleFrame();
      }
      maybeUpgradePanoramaToUhd();
    };
    img.onerror = () => {
      panoLoaded = false;
    };
    img.src = PANO_IMAGE_SRC;
    panoImg = img;
  }

  // Load live ISS orbital catalog asynchronously
  let destroyed = false;
  void loadSatelliteCatalog().then((catState) => {
    if (destroyed) return;
    catalog = catState.satellites;
    passes = findUpcomingVisiblePasses(
      catalog,
      currentDate,
      BRECKENRIDGE_LAT,
      BRECKENRIDGE_LON,
      { hoursAhead: 24, minPeakAlt: 10, maxPasses: 16, issOnly: true, includeDaylightIss: true }
    );
    refreshTracks(true);
    onIssPassesLoaded?.(passes, catState.source);
    emitStateIfChanged(true);
    scheduleFrame();
  });

  // -------------------------------------------------------------------------
  // Animation Loop & Visibility Management
  // -------------------------------------------------------------------------

  let rafId = 0;
  let lastFrameTs = 0;
  let animTime = 0;
  let isDocumentHidden = typeof document !== 'undefined' ? document.hidden : false;
  let isInViewport = true;
  let needsStaticRedraw = true;

  const renderFrame = (ts: number) => {
    rafId = 0;
    if (destroyed || isDocumentHidden || !isInViewport) return;

    const dt = lastFrameTs > 0 ? Math.min(0.08, (ts - lastFrameTs) / 1000) : 0.016;
    lastFrameTs = ts;

    if (!prefersReducedMotion) {
      animTime += dt;
      const windDriftScale = clamp(0.35 + resolvedWeather.windSpeedMph / 12, 0.35, 3.2);
      cloudTime += dt * windDriftScale;
    }

    let lightningPulse = 0;
    if (resolvedWeather.isThunderstorm && !prefersReducedMotion) {
      if (lightningAgeSec >= 0) {
        lightningAgeSec += dt;
        const duration = 0.36;
        if (lightningAgeSec >= duration) {
          lightningAgeSec = -1;
          lightningCooldownSec = 5.5 + lightningRand() * 8.0;
        } else {
          const p1 = Math.exp(-lightningAgeSec * 14);
          const p2 = 0.78 * Math.exp(-Math.abs(lightningAgeSec - 0.14) * 26);
          lightningPulse = clamp01(p1 + p2);
        }
      } else {
        lightningCooldownSec -= dt;
        if (lightningCooldownSec <= 0) {
          lightningAgeSec = 0;
          lightningAz = wrap360(viewAzimuth + (lightningRand() - 0.5) * 70);
          lightningPulse = 1;
        }
      }
    } else {
      lightningAgeSec = -1;
    }

    // Programmatic smooth pan tween
    if (targetAzimuth !== null) {
      const diff = wrap180(targetAzimuth - viewAzimuth);
      if (prefersReducedMotion || Math.abs(diff) < 0.2) {
        viewAzimuth = wrap360(targetAzimuth);
        targetAzimuth = null;
      } else {
        viewAzimuth = wrap360(viewAzimuth + diff * Math.min(1, dt * 12.0));
      }
      emitStateIfChanged();
    } else if (!isDragging && Math.abs(velocityDegPerSec) > 0.4) {
      if (prefersReducedMotion) {
        velocityDegPerSec = 0;
      } else {
        viewAzimuth = wrap360(viewAzimuth + velocityDegPerSec * dt);
        velocityDegPerSec *= Math.exp(-5.2 * dt);
        if (Math.abs(velocityDegPerSec) <= 0.4) velocityDegPerSec = 0;
        emitStateIfChanged();
      }
    }

    // Advance live clock gently if in live mode without external ticks
    if (isLiveMode && !currentSolar.isPreviewOverride) {
      const now = Date.now();
      if (Math.abs(now - currentDate.valueOf()) > 2000) {
        currentDate = new Date(now);
        currentSolar = computeSolarState(currentDate);
      }
    }

    const lighting = computeSkyLighting(currentDate, currentSolar);
    const lstRad = gmstRadians(currentDate) + BRECKENRIDGE_LON * (Math.PI / 180);

    // Layer 2 Prep
    if (sceneCtx) {
      sceneCtx.save();
      sceneCtx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);
      sceneCtx.clearRect(0, 0, metrics.width, metrics.height);
      sceneCtx.restore();
    }

    // Layer 1: WebGL2 / Fallback Sky Dome
    skyDome.render(
      metrics,
      viewAzimuth,
      lighting,
      cloudTime,
      lstRad,
      resolvedWeather,
      lightningPulse,
      lightningAz,
      sceneCtx
    );

    // Layer 2: Astronomical Sky, Planets, ISS, Illustrated Panorama & Night Lights
    if (sceneCtx) {
      sceneCtx.save();
      sceneCtx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);

      const starCloudAtten = 1 - smoothstep(35, 95, resolvedWeather.cloudCover) * 0.88;
      const starAlpha = smoothstep(2, -9.5, lighting.sunAlt) * starCloudAtten;
      const deepNightBoost = smoothstep(-5, -11, lighting.sunAlt) * starCloudAtten;
      refreshStars();
      const { majorStarCandidates, constellationCandidates, hoverableStars } =
        drawStarsAndConstellations(
          sceneCtx,
          metrics,
          viewAzimuth,
          starAlpha,
          deepNightBoost,
          animTime,
          prefersReducedMotion,
          cachedStars,
          cachedConstellations,
          hoveredStarId
        );
      screenStars = hoverableStars;

      // Subtle Bortle-3 Shooting Star (click-spawned renders during twilight sunAlt < -2; auto-spawns in deep night sunAlt < -12)
      if (lighting.sunAlt < -2 && !prefersReducedMotion) {
        if (activeMeteor) {
          activeMeteor.age += dt;
          if (activeMeteor.age >= activeMeteor.duration) {
            activeMeteor = null;
          }
        } else if (lighting.sunAlt < -12) {
          meteorCooldownSec -= dt;
          if (meteorCooldownSec <= 0) {
            const dirSign = meteorRand() > 0.5 ? 1 : -1;
            const startAz = wrap360(viewAzimuth + (meteorRand() - 0.5) * 66);
            const startAlt = 34 + meteorRand() * 38;
            const spanAz = (14 + meteorRand() * 10) * dirSign;
            const dropAlt = 8 + meteorRand() * 7;
            activeMeteor = {
              startAz,
              startAlt,
              endAz: startAz + spanAz,
              endAlt: Math.max(16, startAlt - dropAlt),
              age: 0,
              duration: 0.65,
            };
            meteorCooldownSec = 18 + meteorRand() * 8;
          }
        }
        drawMeteor(sceneCtx, metrics, viewAzimuth, activeMeteor);
      } else {
        activeMeteor = null;
      }

      if (showCelestialPaths) {
        refreshCelestialPaths();
        drawCelestialPathArcs(sceneCtx, metrics, viewAzimuth, lighting, cachedPaths);
      }

      screenSun = drawSunAndCrepuscularRays(sceneCtx, metrics, viewAzimuth, lighting, hoveredSun);
      screenMoon = drawMoon(sceneCtx, metrics, viewAzimuth, currentDate, lighting, hoveredMoon);
      drawWestTexasBirds(
        sceneCtx,
        metrics,
        viewAzimuth,
        lighting,
        animTime,
        prefersReducedMotion
      );

      refreshPlanets();
      const nowMs = Date.now();
      const focusRemain = focusedPlanetId ? Math.max(0, focusedPlanetUntilMs - nowMs) : 0;
      if (focusRemain === 0) focusedPlanetId = null;
      const focusRingAlpha =
        focusRemain > 0 ? (prefersReducedMotion ? 0.9 : clamp01(focusRemain / 900)) : 0;

      const { screenPlanets: nextScreenPlanets, planetLabels } = drawPlanets(
        sceneCtx,
        metrics,
        viewAzimuth,
        lighting,
        cachedPlanets,
        hoveredPlanetId,
        focusedPlanetId,
        focusRingAlpha,
        animTime
      );
      screenPlanets = nextScreenPlanets;

      refreshTracks();
      // Reserve top-left HUD pills & top-right heading/action pills so sky labels never collide with UI chrome
      const occupiedBoxes: LabelBox[] = [
        { x1: 0, y1: 0, x2: Math.min(metrics.width * 0.48, 256), y2: 78 },
        { x1: Math.max(0, metrics.width - 196), y1: 0, x2: metrics.width, y2: 46 },
      ];
      const { combinedPeakSatId } = drawIssBackArcs(
        sceneCtx,
        metrics,
        viewAzimuth,
        activeTracks,
        focusedPass,
        hoveredIss,
        occupiedBoxes
      );

      // Reserve peak badge box before placing planet & star labels so nothing overlaps
      if (focusedPass && combinedPeakSatId === null) {
        const peakProj = projectSkyPoint(focusedPass.peakAz, focusedPass.peakAlt, viewAzimuth, metrics);
        if (peakProj.x >= 16 && peakProj.x <= metrics.width - 16) {
          sceneCtx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
          const badge = `ISS · ${Math.round(focusedPass.peakAlt)}° Peak`;
          const bw = sceneCtx.measureText(badge).width + 14;
          const bx = clamp(peakProj.x - bw / 2, 8, metrics.width - bw - 8);
          const by = peakProj.y < 34 ? peakProj.y + 10 : peakProj.y - 26;
          occupiedBoxes.push({ x1: bx, y1: by, x2: bx + bw, y2: by + 19 });
        }
      }

      const placedPlanetLabels = drawSkyLabelsNonOverlapping(
        sceneCtx,
        metrics,
        occupiedBoxes,
        deepNightBoost,
        planetLabels,
        majorStarCandidates,
        constellationCandidates
      );

      // Seamless 360° Breckenridge Illustrated Panorama + Horizon Haze + Water Shimmer + Night Lights + Traffic
      drawHorizonHazeRibbon(sceneCtx, metrics, viewAzimuth, lighting);
      const panoGeom = renderBreckenridgePanorama(sceneCtx, lighting);
      lastPanoGeom = panoGeom;
      lastSunAlt = lighting.sunAlt;
      if (panoGeom) {
        drawWaterShimmer(
          sceneCtx,
          metrics,
          panoGeom,
          viewAzimuth,
          lighting,
          animTime,
          prefersReducedMotion
        );
        drawBreckenridgeNightLights(
          sceneCtx,
          metrics,
          panoGeom,
          viewAzimuth,
          lighting,
          animTime,
          prefersReducedMotion
        );
        drawBreckenridgeTraffic(
          sceneCtx,
          metrics,
          panoGeom,
          viewAzimuth,
          lighting,
          animTime,
          prefersReducedMotion
        );
        screenWildlife = drawTexasWildlife(
          sceneCtx,
          metrics,
          panoGeom,
          viewAzimuth,
          lighting,
          animTime,
          prefersReducedMotion,
          hoveredWildlife
        );
        drawSeamAtmosphereAndLivingForeground(
          sceneCtx,
          metrics,
          panoGeom,
          viewAzimuth,
          lighting,
          animTime,
          prefersReducedMotion
        );
      } else {
        screenWildlife = null;
      }

      // Foreground celestial rise/set/noon observatory micro-pills (legible above horizon ridge)
      if (showCelestialPaths) {
        drawCelestialPathLabels(
          sceneCtx,
          metrics,
          viewAzimuth,
          lighting,
          cachedPaths,
          occupiedBoxes
        );
      }

      // Foreground ISS ghost trace, moving beacon & RISE/Peak/SET pills above panorama
      screenBeacons = drawIssForegroundOverlay(
        sceneCtx,
        metrics,
        viewAzimuth,
        activeTracks,
        focusedPass,
        combinedPeakSatId,
        hoveredIss,
        animTime,
        prefersReducedMotion,
        occupiedBoxes
      );

      // Foreground planet title pills floating cleanly in front of Breckenridge buildings & trees
      drawPlanetLabelsForeground(sceneCtx, metrics, placedPlanetLabels);

      // Floating Scout & Theo pet reaction bubbles
      if (petReactions.length > 0 && panoGeom) {
        sceneCtx.save();
        sceneCtx.font = '600 12px system-ui, -apple-system, sans-serif';
        sceneCtx.textAlign = 'center';
        sceneCtx.textBaseline = 'middle';
        for (let i = petReactions.length - 1; i >= 0; i--) {
          const r = petReactions[i];
          const age = (performance.now() - r.bornAt) / 1000;
          if (age >= 1.9) {
            petReactions.splice(i, 1);
            continue;
          }
          const dAz = wrap180(r.az - viewAzimuth);
          if (Math.abs(dAz) > FOV_DEG * 0.56) continue;
          const rx = metrics.width * (0.5 + dAz / FOV_DEG);
          const ry = panoGeom.stripTopY + r.yFrac * panoGeom.stripDrawH - 18 - age * 22;
          const alpha = clamp01(Math.min(age * 5, 1) * (1 - Math.max(0, (age - 1.1) / 0.8)));
          sceneCtx.globalAlpha = alpha;
          sceneCtx.shadowColor = 'rgba(6, 10, 18, 0.75)';
          sceneCtx.shadowBlur = 5;
          sceneCtx.fillStyle = r.color;
          sceneCtx.fillText(r.text, rx, ry);
        }
        sceneCtx.restore();
      }

      drawWeatherEffects(
        sceneCtx,
        metrics,
        viewAzimuth,
        lighting,
        animTime,
        resolvedWeather,
        lightningPulse,
        lightningAz,
        prefersReducedMotion
      );

      drawCompassStrip(sceneCtx, metrics, viewAzimuth);
      sceneCtx.restore();
    }

    updateHoverHitTest();
    emitStateIfChanged();
    needsStaticRedraw = false;

    const keepAnimating =
      !prefersReducedMotion ||
      targetAzimuth !== null ||
      Math.abs(velocityDegPerSec) > 0.4 ||
      isDragging ||
      petReactions.length > 0;

    if (keepAnimating) {
      rafId = requestAnimationFrame(renderFrame);
    }
  };

  function scheduleFrame() {
    if (destroyed || isDocumentHidden || !isInViewport) return;
    if (rafId === 0) {
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  // Observers & Event Listeners
  const resizeObserver =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          syncCanvasDimensions();
          needsStaticRedraw = true;
          scheduleFrame();
        })
      : null;
  resizeObserver?.observe(sceneCanvas);
  if (skyCanvas.parentElement) {
    resizeObserver?.observe(skyCanvas.parentElement);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener(
      'resize',
      () => {
        syncCanvasDimensions();
        needsStaticRedraw = true;
        scheduleFrame();
      },
      { signal }
    );
  }

  const intersectionObserver =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(
          (entries) => {
            const visible = entries.some((e) => e.isIntersecting);
            isInViewport = visible;
            if (visible) {
              lastFrameTs = 0;
              scheduleFrame();
            } else if (rafId !== 0) {
              cancelAnimationFrame(rafId);
              rafId = 0;
            }
          },
          { threshold: 0.02 }
        )
      : null;
  intersectionObserver?.observe(sceneCanvas);

  if (typeof document !== 'undefined') {
    document.addEventListener(
      'visibilitychange',
      () => {
        isDocumentHidden = document.hidden;
        if (!isDocumentHidden && isInViewport) {
          lastFrameTs = 0;
          scheduleFrame();
        } else if (isDocumentHidden && rafId !== 0) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      },
      { signal }
    );
  }

  motionQuery?.addEventListener(
    'change',
    (e) => {
      prefersReducedMotion = e.matches;
      if (prefersReducedMotion) {
        velocityDegPerSec = 0;
      }
      scheduleFrame();
    },
    { signal }
  );

  // Pointer drag + hover interaction on sceneCanvas
  sceneCanvas.style.cursor = 'grab';
  sceneCanvas.style.touchAction = 'pan-y';

  let dragStartX = 0;
  let dragStartY = 0;
  let activePointerId: number | null = null;

  sceneCanvas.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (isDragging && activePointerId !== null && activePointerId !== e.pointerId) return;
      isDragging = true;
      activePointerId = e.pointerId;
      targetAzimuth = null;
      velocityDegPerSec = 0;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      dragLastX = e.clientX;
      dragLastTs = performance.now();
      sceneCanvas.style.cursor = 'grabbing';
      try {
        sceneCanvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }
      scheduleFrame();
    },
    { signal }
  );

  sceneCanvas.addEventListener(
    'pointermove',
    (e) => {
      if (isDragging && activePointerId !== null && e.pointerId !== activePointerId) return;
      const rect = sceneCanvas.getBoundingClientRect();
      pointerX = e.clientX - rect.left;
      pointerY = e.clientY - rect.top;

      if (isDragging) {
        const now = performance.now();
        const dx = e.clientX - dragLastX;
        const dtSec = Math.max(0.004, (now - dragLastTs) / 1000);
        const dAz = -(dx / Math.max(1, metrics.width)) * FOV_DEG;
        viewAzimuth = wrap360(viewAzimuth + dAz);
        velocityDegPerSec = clamp(dAz / dtSec, -220, 220);
        dragLastX = e.clientX;
        dragLastTs = now;
        emitStateIfChanged();
        scheduleFrame();
      } else {
        updateHoverHitTest();
        if (needsStaticRedraw || prefersReducedMotion) {
          scheduleFrame();
        }
      }
    },
    { signal }
  );

  const endDrag = (e: PointerEvent) => {
    if (!isDragging) return;
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    isDragging = false;
    activePointerId = null;
    sceneCanvas.style.cursor = hoveredTarget ? 'pointer' : 'grab';
    try {
      if (sceneCanvas.hasPointerCapture(e.pointerId)) {
        sceneCanvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    if (prefersReducedMotion || Math.abs(velocityDegPerSec) < 8) {
      velocityDegPerSec = 0;
    }

    // Short click (not a pan drag): pet Scout/Theo or launch a night-sky shooting star!
    if (e.type === 'pointerup' && Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) < 6) {
      const rect = sceneCanvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      let petted = false;
      if (lastPanoGeom) {
        const scoutDelta = wrap180(179.0 - viewAzimuth);
        const scoutX = metrics.width * (0.5 + scoutDelta / FOV_DEG);
        const scoutY = lastPanoGeom.stripTopY + 0.815 * lastPanoGeom.stripDrawH;
        const theoDelta = wrap180(171.4 - viewAzimuth);
        const theoX = metrics.width * (0.5 + theoDelta / FOV_DEG);
        const theoY = lastPanoGeom.stripTopY + 0.848 * lastPanoGeom.stripDrawH;
        if (Math.abs(scoutDelta) <= FOV_DEG * 0.54 && Math.hypot(cx - scoutX, cy - scoutY) <= 36) {
          petReactions.push({ az: 179.0, yFrac: 0.75, text: '♥ good girl, Scout!', color: '#ffd97d', bornAt: performance.now() });
          petted = true;
        } else if (Math.abs(theoDelta) <= FOV_DEG * 0.54 && Math.hypot(cx - theoX, cy - theoY) <= 28) {
          petReactions.push({ az: 171.4, yFrac: 0.80, text: '✨ purr...', color: '#e8f57a', bornAt: performance.now() });
          petted = true;
        }
      }

      if (!petted && !prefersReducedMotion && lastSunAlt < -2 && cy < metrics.horizonY - 14) {
        const clickAz = wrap360(viewAzimuth + (cx / Math.max(1, metrics.width) - 0.5) * FOV_DEG);
        const clickAlt = clamp(((metrics.horizonY - cy) / Math.max(1, metrics.horizonY)) * 80, 10, 74);
        const dir = meteorRand() < 0.5 ? 1 : -1;
        activeMeteor = {
          startAz: clickAz,
          startAlt: clickAlt,
          endAz: clickAz + dir * (14 + meteorRand() * 12),
          endAlt: Math.max(4, clickAlt - (10 + meteorRand() * 10)),
          age: 0,
          duration: 0.65 + meteorRand() * 0.35,
        };
      }
    }

    scheduleFrame();
  };

  sceneCanvas.addEventListener('pointerup', endDrag, { signal });
  sceneCanvas.addEventListener('pointercancel', endDrag, { signal });
  sceneCanvas.addEventListener(
    'pointerleave',
    () => {
      pointerX = null;
      pointerY = null;
      if (!isDragging && hoveredTarget !== null) {
        hoveredTarget = null;
        hoveredIss = false;
        hoveredPlanetId = null;
        hoveredSun = false;
        hoveredMoon = false;
        hoveredStarId = null;
        hoveredWildlife = false;
        sceneCanvas.style.cursor = 'grab';
        emitStateIfChanged();
        if (prefersReducedMotion) scheduleFrame();
      }
    },
    { signal }
  );

  // Horizontal trackpad wheel gently pans without hijacking vertical page scroll
  sceneCanvas.addEventListener(
    'wheel',
    (e) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.15 && Math.abs(e.deltaX) > 0.5) {
        e.preventDefault();
        targetAzimuth = null;
        velocityDegPerSec = 0;
        const dAz = (e.deltaX / Math.max(1, metrics.width)) * FOV_DEG * 0.65;
        viewAzimuth = wrap360(viewAzimuth + dAz);
        emitStateIfChanged();
        scheduleFrame();
      }
    },
    { passive: false, signal }
  );

  // Keyboard 360° panning when canvas is focused
  sceneCanvas.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const step = e.shiftKey ? 22 : 8;
        const dir = e.key === 'ArrowLeft' ? -1 : 1;
        targetAzimuth = null;
        velocityDegPerSec = 0;
        viewAzimuth = wrap360(viewAzimuth + dir * step);
        emitStateIfChanged();
        scheduleFrame();
      }
    },
    { signal }
  );

  // Initial synchronous projection & render
  refreshStars(true);
  refreshPlanets(true);
  refreshTracks(true);
  emitStateIfChanged(true);
  scheduleFrame();

  return {
    setSolarContext(date: Date, solar: SolarState, isLiveOrPreview: boolean): void {
      currentDate = new Date(date.valueOf());
      currentSolar = solar;
      isLiveMode = isLiveOrPreview;
      refreshStars();
      refreshPlanets();
      refreshTracks();
      needsStaticRedraw = true;
      emitStateIfChanged();
      scheduleFrame();
    },

    setWeather(state: SkyWeatherState | null): void {
      resolvedWeather = resolveSkyWeather(state);
      if (!resolvedWeather.isThunderstorm) {
        lightningAgeSec = -1;
      }
      needsStaticRedraw = true;
      scheduleFrame();
    },

    setViewAzimuth(azimuthDeg: number, animate = false): void {
      const normalized = wrap360(azimuthDeg);
      velocityDegPerSec = 0;
      if (animate && !prefersReducedMotion) {
        targetAzimuth = normalized;
      } else {
        targetAzimuth = null;
        viewAzimuth = normalized;
        emitStateIfChanged();
      }
      scheduleFrame();
    },

    faceSun(animate = true): void {
      this.setViewAzimuth(currentSolar.azimuth, animate);
    },

    focusPass(pass: VisiblePass): void {
      focusedPass = pass;
      this.setViewAzimuth(pass.peakAz, true);
    },

    clearFocusedPass(): void {
      if (!focusedPass) return;
      focusedPass = null;
      needsStaticRedraw = true;
      scheduleFrame();
    },

    focusPlanet(planetId: PlanetId): ProjectedPlanet | null {
      refreshPlanets();
      const target = cachedPlanets.find((p) => p.id === planetId) ?? null;
      if (!target) return null;
      focusedPlanetId = target.id;
      focusedPlanetUntilMs = Date.now() + PLANET_FOCUS_DURATION_MS;
      this.setViewAzimuth(target.azimuth, true);
      return { ...target };
    },

    setShowCelestialPaths(show: boolean): void {
      if (showCelestialPaths === show) return;
      showCelestialPaths = show;
      needsStaticRedraw = true;
      scheduleFrame();
    },

    getShowCelestialPaths(): boolean {
      return showCelestialPaths;
    },

    getViewAzimuth(): number {
      return wrap360(viewAzimuth);
    },

    getIssPasses(): VisiblePass[] {
      return passes.slice();
    },

    getVisiblePlanets(): ProjectedPlanet[] {
      refreshPlanets();
      return visiblePlanets.map((p) => ({ ...p }));
    },

    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      abortController.abort();
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      skyDome.destroy();
      if (panoImg) {
        panoImg.onload = null;
        panoImg.onerror = null;
        panoImg = null;
      }
      screenBeacons = [];
      screenPlanets = [];
      screenSun = null;
      screenMoon = null;
      screenStars = [];
      screenWildlife = null;
      activeTracks = [];
      cachedStars = [];
      cachedConstellations = [];
      cachedPlanets = [];
      visiblePlanets = [];
    },
  };
}
