/**
 * Sky Window v3 — 360° WebGL2 Atmospheric Sky Dome, Astronomical Sky,
 * Live Satellite Tracker, and 4-Plane Painterly Rim-Lit West Texas Horizon
 * for Breckenridge, TX (32.7557° N, 98.9023° W).
 */

import { moonIllumination, moonPosition, sunPosition } from '../sky/astro';
import {
  FALLBACK_SATELLITES,
  findUpcomingVisiblePasses,
  getActiveSatelliteTracks,
  loadSatelliteCatalog,
  type OrbitalElement,
  type SatelliteCatalogState,
  type SatelliteCategory,
  type SatellitePoint,
  type SatelliteTrack,
  type VisiblePass,
} from '../sky/satellites';
import {
  projectStarCatalog,
  type ProjectedConstellation,
  type ProjectedStar,
} from '../sky/stars';
import type { SolarState } from '../solar-engine';

// ---------------------------------------------------------------------------
// Public API Types
// ---------------------------------------------------------------------------

export type SatelliteFilterMode = 'all' | 'iss';

export interface SkyWindow360State {
  viewAzimuth: number;       // 0..360 deg (0 = N, 90 = E, 180 = S, 270 = W)
  compassLabel: string;      // 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW'
  activeSatCount: number;
  hoveredSat: {
    name: string;
    category: SatelliteCategory;
    altitude: number;
    azimuth: number;
    rangeKm: number;
    sunlit: boolean;
  } | null;
}

export interface SkyWindow360Options {
  skyCanvas: HTMLCanvasElement;
  sceneCanvas: HTMLCanvasElement;
  initialAzimuth?: number;   // default 180 (South)
  onStateChange?: (state: SkyWindow360State) => void;
  onPassesLoaded?: (passes: VisiblePass[], source: SatelliteCatalogState['source']) => void;
}

export interface SkyWindow360Controller {
  setSolarContext(date: Date, solar: SolarState, isLiveOrPreview: boolean): void;
  setViewAzimuth(azimuthDeg: number, animate?: boolean): void;
  faceSun(animate?: boolean): void;
  setSatelliteFilter(mode: SatelliteFilterMode): void;
  focusPass(pass: VisiblePass): void;
  clearFocusedPass(): void;
  getViewAzimuth(): number;
  getPasses(): VisiblePass[];
  destroy(): void;
}

// ---------------------------------------------------------------------------
// Constants & Geometry
// ---------------------------------------------------------------------------

const BRECKENRIDGE_LAT = 32.7557;
const BRECKENRIDGE_LON = -98.9023;
const FOV_DEG = 108;
const MAX_ALT_DEG = 66;
const HORIZON_RATIO = 0.68;
const TOP_PAD_PX = 12;
const COMPASS_LABELS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
const SAT_HIT_RADIUS_PX = 26;

type RGB = readonly [number, number, number];

interface ViewportMetrics {
  width: number;
  height: number;
  dpr: number;
  horizonY: number;
}

interface ScreenBeacon {
  track: SatelliteTrack;
  x: number;
  y: number;
}

interface LabelBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface OakTuft {
  dx: number;   // fraction of crownW
  dy: number;   // fraction of crownH
  rx: number;   // fraction of crownW
  ry: number;   // fraction of crownH
  rot: number;  // radians
  alpha: number;
  layer: 'shadow' | 'mid' | 'rim';
}

interface TreeBranch {
  cx: number;
  cy: number;
  ex: number;
  ey: number;
  width: number;
  twigs: ReadonlyArray<readonly [number, number]>;
}

interface TreeSeed {
  az: number;
  scale: number;
  kind: 'live-oak' | 'mesquite';
  lean: number;
  depthOffset: number;
  crownW: number;
  crownH: number;
  trunkH: number;
  branches: TreeBranch[];
  tufts: OakTuft[];
}

interface RanchLight {
  az: number;
  altOffset: number;
  phase: number;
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
  const m = ((deg + 180) % 360 + 360) % 360 - 180;
  return m === -180 ? 180 : m;
}

function compassFromAzimuth(az: number): string {
  const idx = Math.round(wrap360(az) / 45) % 8;
  return COMPASS_LABELS[idx];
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

function seededRand(seed: number): () => number {
  let s = seed | 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 100000) / 100000;
  };
}

function computeSkyLighting(date: Date, solar: SolarState): SkyLighting {
  const sunAlt = solar.altitude;
  const sunAz = wrap360(solar.azimuth);
  const dayFactor = smoothstep(-3, 22, sunAlt);
  const nightFactor = smoothstep(2, -10, sunAlt);
  // Peaks in dawn/dusk band (-3 .. +16 deg)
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

function projectSkyPoint(
  az: number,
  alt: number,
  viewAz: number,
  metrics: ViewportMetrics
): { x: number; y: number; deltaAz: number } {
  const deltaAz = wrap180(az - viewAz);
  const x = metrics.width * (0.5 + deltaAz / FOV_DEG);
  const y = metrics.horizonY - (alt / MAX_ALT_DEG) * (metrics.horizonY - TOP_PAD_PX);
  return { x, y, deltaAz };
}

function projectParallaxX(
  worldAz: number,
  viewAz: number,
  parallax: number,
  width: number
): { x: number; deltaAz: number } {
  const deltaAz = wrap180(worldAz - viewAz);
  const x = width * (0.5 + (deltaAz * parallax) / FOV_DEG);
  return { x, deltaAz };
}

function gmstRadians(date: Date): number {
  const d = date.valueOf() / 86400000 - 0.5 + 2440588 - 2451545;
  const t = d / 36525;
  const deg = 280.46061837 + 360.98564736629 * d + 0.000387933 * t * t - (t * t * t) / 38710000;
  return wrap360(deg) * (Math.PI / 180);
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

const float PI = 3.14159265359;
const float FOV_DEG = 108.0;
const float MAX_ALT_DEG = 66.0;
const float TOP_PAD = 12.0;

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
  for (int i = 0; i < 4; i++) {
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

  float az = u_viewAz + (v_uv.x - 0.5) * FOV_DEG;
  float alt = ((horizonY - yPx) / max(horizonY - TOP_PAD, 1.0)) * MAX_ALT_DEG;
  float altClamped = max(alt, -12.0);

  vec3 viewDir = dirFromAzAlt(az, max(altClamped, 0.0));
  vec3 sunDir = dirFromAzAlt(u_sunAz, u_sunAlt);
  vec3 moonDir = dirFromAzAlt(u_moonAz, u_moonAlt);

  float cosSun = dot(viewDir, sunDir);
  float cosSunPos = max(cosSun, 0.0);

  // Horizontal directional alignment relative to sun azimuth
  float azRad = radians(az);
  float sunAzRad = radians(u_sunAz);
  float horizAlign = cos(azRad - sunAzRad);
  float sunward = smoothstep(-0.25, 1.0, horizAlign);
  float antiSun = smoothstep(0.1, -1.0, horizAlign);

  float altNorm = clamp(altClamped / 66.0, 0.0, 1.0);
  float horizonBand = exp(-max(altClamped, 0.0) * 0.085);
  float lowBand = exp(-max(altClamped, 0.0) * 0.042);

  // Solar altitude regime weights
  float dayW = smoothstep(-2.0, 22.0, u_sunAlt);
  float goldenUp = smoothstep(-6.0, 2.0, u_sunAlt);
  float goldenDown = 1.0 - smoothstep(6.0, 24.0, u_sunAlt);
  float goldenW = clamp(goldenUp * goldenDown * 1.25, 0.0, 1.0);
  float twilightW = smoothstep(-13.0, -3.5, u_sunAlt) * (1.0 - smoothstep(-3.0, 6.0, u_sunAlt));
  float nightW = smoothstep(1.0, -9.5, u_sunAlt);

  // 1. Midday West Texas cerulean -> limestone horizon
  vec3 dayZenith = vec3(0.133, 0.384, 0.659);   // #2262a8
  vec3 dayMid = vec3(0.285, 0.535, 0.785);
  vec3 dayHorizon = vec3(0.788, 0.875, 0.941);  // #c9dff0
  vec3 daySky = mix(dayMid, dayZenith, pow(altNorm, 0.72));
  daySky = mix(daySky, dayHorizon, pow(1.0 - altNorm, 2.45));
  daySky += vec3(0.14, 0.12, 0.08) * horizonBand * (0.35 + 0.65 * sunward);

  // 2. Golden Hour / Dawn directional gradient + Belt of Venus anti-solar arch
  vec3 goldZenith = mix(vec3(0.145, 0.255, 0.485), vec3(0.105, 0.165, 0.365), antiSun * 0.65);
  vec3 goldSunMid = vec3(0.847, 0.549, 0.510);  // dusty rose-peach
  vec3 goldSunHor = vec3(0.992, 0.698, 0.355);  // apricot/gold glow
  vec3 goldTerracotta = vec3(0.945, 0.470, 0.270);
  vec3 goldAntiHor = vec3(0.210, 0.285, 0.475); // cool twilight cobalt opposite sun
  vec3 beltVenus = vec3(0.785, 0.535, 0.655);   // anti-solar rose-violet arch

  vec3 goldHorizon = mix(goldAntiHor, mix(goldTerracotta, goldSunHor, sunward), sunward);
  vec3 goldMid = mix(vec3(0.275, 0.375, 0.585), goldSunMid, sunward * 0.9);
  vec3 goldSky = mix(goldMid, goldZenith, smoothstep(0.08, 0.85, altNorm));
  goldSky = mix(goldSky, goldHorizon, pow(1.0 - altNorm, 2.1));

  // Belt of Venus band peaking ~4-14 deg opposite the sun
  float venusArch = exp(-pow((altClamped - 7.5) / 6.2, 2.0)) * antiSun;
  goldSky = mix(goldSky, beltVenus, venusArch * 0.48);

  // 3. Twilight bridge
  vec3 twiZenith = vec3(0.055, 0.095, 0.215);
  vec3 twiHor = mix(vec3(0.145, 0.210, 0.365), vec3(0.680, 0.365, 0.245), pow(sunward, 1.8));
  vec3 twiSky = mix(twiHor, twiZenith, smoothstep(0.0, 0.68, altNorm));

  // 4. Bortle-3 Night sky + Milky Way + WNW Breckenridge skyglow
  vec3 nightZenith = vec3(0.024, 0.043, 0.086); // #060b16
  vec3 nightHorizon = vec3(0.078, 0.125, 0.220); // #142038
  vec3 nightSky = mix(nightHorizon, nightZenith, smoothstep(0.0, 0.62, altNorm));

  // Subtle WNW Breckenridge town skyglow (~315 deg)
  float wnwAlign = max(cos(azRad - radians(316.0)), 0.0);
  float townGlow = pow(wnwAlign, 4.0) * exp(-max(altClamped, 0.0) * 0.14);
  nightSky += vec3(0.21, 0.13, 0.07) * townGlow * 0.62;

  // Tilted diagonal Milky Way galactic dust band
  float galTilt = 0.52;
  vec3 galDir = viewDir;
  float cs = cos(u_lstRad * 0.35 + 0.8);
  float sn = sin(u_lstRad * 0.35 + 0.8);
  vec3 galRot = vec3(galDir.x * cs - galDir.z * sn, galDir.y, galDir.x * sn + galDir.z * cs);
  float galLat = galRot.y * cos(galTilt) - galRot.x * sin(galTilt);
  float mwBand = exp(-pow(galLat / 0.24, 2.0)) * smoothstep(2.0, 22.0, altClamped);
  float mwCloud = fbm4(vec2(galRot.z * 3.8 + 2.0, galLat * 7.5 + 4.0));
  float mwRift = 1.0 - 0.55 * exp(-pow((galLat - 0.02 * (mwCloud - 0.5)) / 0.055, 2.0));
  vec3 mwColor = vec3(0.18, 0.23, 0.36) * mwBand * (0.45 + 0.9 * mwCloud) * mwRift;
  nightSky += mwColor * nightW;

  // Blend sky regimes cleanly
  float totalW = dayW + goldenW + twilightW + nightW + 0.0001;
  vec3 sky = (daySky * dayW + goldSky * goldenW + twiSky * twilightW + nightSky * nightW) / totalW;

  // Mie forward solar aureole
  float sunVisible = smoothstep(-6.0, 4.0, u_sunAlt);
  float mieWide = pow(cosSunPos, 6.0) * 0.26 + pow(cosSunPos, 22.0) * 0.42;
  float mieCore = pow(cosSunPos, 110.0) * 0.65;
  vec3 mieColor = mix(vec3(1.0, 0.66, 0.32), vec3(1.0, 0.95, 0.84), dayW);
  sky += mieColor * (mieWide + mieCore) * sunVisible * (0.55 + 0.75 * goldenW + 0.25 * dayW);

  // Subtle lunar glow at night
  float moonVis = smoothstep(-2.0, 8.0, u_moonAlt) * nightW * (0.25 + 0.75 * u_moonFrac);
  float cosMoon = max(dot(viewDir, moonDir), 0.0);
  sky += vec3(0.32, 0.40, 0.56) * pow(cosMoon, 36.0) * 0.28 * moonVis;

  // 5. Drifting volumetric-lit clouds (4-octave FBM in spherical sky coordinates)
  if (altClamped > 0.2) {
    vec2 cloudPlane = viewDir.xz / (max(viewDir.y, 0.03) + 0.16);
    vec2 wind = vec2(u_cloudTime * 0.018, u_cloudTime * 0.006);
    float c1 = fbm4(cloudPlane * 1.15 + wind);
    float c2 = fbm4(cloudPlane * 2.45 - wind * 0.6 + vec2(5.2, 1.9));
    float densityRaw = c1 * 0.72 + c2 * 0.28;
    float horizonFade = smoothstep(0.5, 9.5, altClamped);
    float cloudAlpha = smoothstep(0.50, 0.78, densityRaw) * horizonFade * 0.74;

    // Sample offset toward sun for self-shadowing & sunlit rims
    vec2 sunStep = normalize(sunDir.xz + vec2(0.0001)) * 0.085;
    float densitySun = fbm4((cloudPlane + sunStep) * 1.15 + wind) * 0.72 + c2 * 0.28;
    float rimLit = clamp((densityRaw - densitySun) * 4.2 + 0.58, 0.0, 1.0);
    float forwardScatter = pow(cosSunPos, 5.0) * sunVisible;

    vec3 dayCloudBase = vec3(0.60, 0.68, 0.79);
    vec3 dayCloudRim = vec3(1.00, 0.98, 0.94);
    vec3 goldCloudBase = vec3(0.56, 0.36, 0.42);
    vec3 goldCloudRim = vec3(1.00, 0.80, 0.52);
    vec3 nightCloudBase = vec3(0.07, 0.10, 0.17);
    vec3 nightCloudRim = vec3(0.20, 0.27, 0.40);

    vec3 cBase = (dayCloudBase * dayW + goldCloudBase * (goldenW + twilightW * 0.7) + nightCloudBase * nightW) / totalW;
    vec3 cRim = (dayCloudRim * dayW + goldCloudRim * (goldenW + twilightW * 0.7) + nightCloudRim * nightW) / totalW;

    vec3 cloudCol = mix(cBase, cRim, clamp(rimLit + forwardScatter * 0.55, 0.0, 1.0));
    float nightCloudAtten = mix(1.0, 0.42 + 0.45 * u_moonFrac, nightW);
    sky = mix(sky, cloudCol, cloudAlpha * nightCloudAtten);
  }

  // Below horizon extension (under terrain planes / Lake Daniel basin)
  if (alt < 0.0) {
    float subFade = smoothstep(0.0, -14.0, alt);
    sky = mix(sky, sky * 0.45 + vec3(0.02, 0.03, 0.05), subFade * 0.7);
  }

  fragColor = vec4(clamp(sky, 0.0, 1.0), 1.0);
}
`;

interface SkyDomeRenderer {
  render(
    metrics: ViewportMetrics,
    viewAz: number,
    lighting: SkyLighting,
    cloudTime: number,
    lstRad: number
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
      initWebGL();
    },
    { signal }
  );

  const renderFallback2D = (
    metrics: ViewportMetrics,
    viewAz: number,
    lighting: SkyLighting,
    cloudTime: number
  ) => {
    const ctx = fallbackCtx;
    if (!ctx) return;
    const { width, height, dpr, horizonY } = metrics;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const { sunAlt, sunAz, dayFactor, goldenFactor, nightFactor } = lighting;
    const sunDelta = Math.abs(wrap180(viewAz - sunAz));
    const sunward = clamp01(1 - sunDelta / 120);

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

    // Directional solar glow in 2D fallback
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
      sunGlow.addColorStop(0, rgbStr(glowCol, 0.48 * smoothstep(-5, 6, sunAlt)));
      sunGlow.addColorStop(1, rgbStr(glowCol, 0));
      ctx.fillStyle = sunGlow;
      ctx.fillRect(0, 0, width, horizonY + 20);
    }

    // Subtle Milky Way diagonal band at night
    if (nightFactor > 0.25) {
      ctx.save();
      ctx.translate(width * 0.5, horizonY * 0.45);
      ctx.rotate(-0.48);
      const mwGrad = ctx.createLinearGradient(0, -90, 0, 90);
      mwGrad.addColorStop(0, 'rgba(62,78,122,0)');
      mwGrad.addColorStop(0.5, `rgba(62,78,122,${(0.22 * nightFactor).toFixed(3)})`);
      mwGrad.addColorStop(1, 'rgba(62,78,122,0)');
      ctx.fillStyle = mwGrad;
      ctx.fillRect(-width, -90, width * 2, 180);
      ctx.restore();
    }

    // Soft layered 2D clouds wrapping 360 deg
    const cloudBase: RGB = lerpRgb(
      lerpRgb([22, 32, 52], [185, 118, 112], goldenFactor),
      [252, 250, 244],
      dayFactor
    );
    const cloudAlpha = lerp(0.14, 0.26, dayFactor + goldenFactor * 0.5);
    for (let i = 0; i < 14; i++) {
      const baseAz = wrap360(i * 27.5 + cloudTime * 0.8 + (i % 3) * 7);
      const dAz = wrap180(baseAz - viewAz);
      if (Math.abs(dAz) > 75) continue;
      const cx = width * (0.5 + dAz / FOV_DEG);
      const cy = horizonY * (0.24 + ((i * 37) % 100) / 210);
      const rw = 85 + (i % 4) * 38;
      const rh = 16 + (i % 3) * 8;
      const cg = ctx.createRadialGradient(cx, cy - rh * 0.2, rh * 0.2, cx, cy, rw);
      cg.addColorStop(0, rgbStr(cloudBase, cloudAlpha));
      cg.addColorStop(1, rgbStr(cloudBase, 0));
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  return {
    render(metrics, viewAz, lighting, cloudTime, lstRad) {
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
        gl.uniform1f(uHorizonRatio, HORIZON_RATIO);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.bindVertexArray(null);
      } else {
        renderFallback2D(metrics, viewAz, lighting, cloudTime);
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
    },
  };
}

// ---------------------------------------------------------------------------
// Layer 2A: Astronomical Sky (Stars, Constellations, Sun, Moon)
// ---------------------------------------------------------------------------

function drawStarsAndConstellations(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number,
  starAlpha: number,
  animTime: number,
  stars: ProjectedStar[],
  constellations: ProjectedConstellation[]
): void {
  if (starAlpha <= 0.01) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, metrics.width, metrics.horizonY + 8);
  ctx.clip();

  // Whisper-subtle constellation lines
  ctx.lineWidth = 1;
  ctx.strokeStyle = `rgba(195, 215, 248, ${(0.16 * starAlpha).toFixed(3)})`;
  for (const constellation of constellations) {
    ctx.beginPath();
    for (const seg of constellation.segments) {
      if (seg.from.altitude < -4 && seg.to.altitude < -4) continue;
      const p1 = projectSkyPoint(seg.from.azimuth, seg.from.altitude, viewAz, metrics);
      const p2 = projectSkyPoint(seg.to.azimuth, seg.to.altitude, viewAz, metrics);
      if (Math.abs(p1.deltaAz) > 76 && Math.abs(p2.deltaAz) > 76) continue;
      if (Math.abs(p1.deltaAz - p2.deltaAz) > 120) continue;
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
    }
    ctx.stroke();
  }

  // Real Hipparcos stars
  for (const star of stars) {
    if (star.altitude <= 0.2) continue;
    const pos = projectSkyPoint(star.azimuth, star.altitude, viewAz, metrics);
    if (Math.abs(pos.deltaAz) > FOV_DEG * 0.56) continue;

    // Gentle deterministic twinkle
    const twinkle = 0.85 + 0.15 * Math.sin(animTime * 2.1 + star.id * 0.37);
    const horizonFade = smoothstep(0.2, 7.5, star.altitude);
    const magNorm = clamp01((3.4 - star.mag) / 4.8);
    const radius = 0.9 + magNorm * 1.9;
    const alpha = clamp01(starAlpha * horizonFade * twinkle * (0.45 + 0.55 * magNorm));

    if (star.mag < 1.2) {
      // Soft diffraction halo + subtle 4-point cross flare
      const haloR = radius * 5.2;
      const halo = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, haloR);
      halo.addColorStop(0, `rgba(255,255,255,${(alpha * 0.55).toFixed(3)})`);
      halo.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, haloR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(235, 244, 255, ${(alpha * 0.42).toFixed(3)})`;
      ctx.lineWidth = 0.8;
      const flare = radius * 3.8;
      ctx.beginPath();
      ctx.moveTo(pos.x - flare, pos.y);
      ctx.lineTo(pos.x + flare, pos.y);
      ctx.moveTo(pos.x, pos.y - flare);
      ctx.lineTo(pos.x, pos.y + flare);
      ctx.stroke();
    }

    ctx.globalAlpha = alpha;
    ctx.fillStyle = star.color;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Refined Polaris label when in view
    if (star.id === 11767 && Math.abs(pos.deltaAz) < FOV_DEG * 0.49) {
      ctx.globalAlpha = clamp01(starAlpha * 0.78);
      ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = '#dce8ff';
      ctx.textBaseline = 'middle';
      ctx.fillText('Polaris', pos.x + 7, pos.y - 1);
    }
  }

  ctx.restore();
}

function drawSunAndCrepuscularRays(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number,
  lighting: SkyLighting
): void {
  if (lighting.sunAlt <= -4) return;
  const pos = projectSkyPoint(lighting.sunAz, lighting.sunAlt, viewAz, metrics);
  if (Math.abs(pos.deltaAz) > 74) return;

  const vis = smoothstep(-4, 3, lighting.sunAlt);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, metrics.width, metrics.horizonY + 18);
  ctx.clip();

  // Diagonal crepuscular sunbeam shafts when Sun is inside/near FOV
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

  // Layered warm atmospheric glow + crisp solar disc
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

  ctx.restore();
}

function drawMoon(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number,
  date: Date,
  lighting: SkyLighting
): void {
  if (lighting.moonAlt <= -2) return;
  const pos = projectSkyPoint(lighting.moonAz, lighting.moonAlt, viewAz, metrics);
  if (Math.abs(pos.deltaAz) > 65) return;

  const { fraction, waxing } = moonIllumination(date);
  const altFade = smoothstep(-2, 4, lighting.moonAlt);
  const dayWash = lerp(1, 0.42, lighting.dayFactor);
  const alpha = clamp01(altFade * dayWash);
  const r = 9.5;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, metrics.width, metrics.horizonY + 12);
  ctx.clip();

  // Silver lunar halo
  const haloR = r * 4.4;
  const halo = ctx.createRadialGradient(pos.x, pos.y, r * 0.6, pos.x, pos.y, haloR);
  halo.addColorStop(0, `rgba(222, 234, 255, ${(0.34 * alpha * (0.3 + 0.7 * fraction)).toFixed(3)})`);
  halo.addColorStop(1, 'rgba(222, 234, 255, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, haloR, 0, Math.PI * 2);
  ctx.fill();

  // Clip to moon disc for accurate lit/dark terminator
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
  ctx.clip();

  // Subtle earthshine base
  ctx.fillStyle = `rgba(28, 38, 59, ${(0.88 * alpha).toFixed(3)})`;
  ctx.fillRect(pos.x - r - 1, pos.y - r - 1, r * 2 + 2, r * 2 + 2);

  // Lit crescent / gibbous face
  const litColor = lighting.moonAlt < 10 ? '#f6ebd4' : '#edf2ff';
  ctx.fillStyle = litColor;
  ctx.globalAlpha = alpha;

  if (fraction > 0.01) {
    const rx = Math.abs(1 - 2 * fraction) * r;
    const gibbous = fraction > 0.5;
    ctx.beginPath();
    // Northern hemisphere: waxing is lit on the right (angles -PI/2 .. +PI/2)
    if (waxing) {
      ctx.arc(pos.x, pos.y, r, -Math.PI / 2, Math.PI / 2, false);
      ctx.ellipse(
        pos.x,
        pos.y,
        rx,
        r,
        0,
        Math.PI / 2,
        -Math.PI / 2,
        gibbous ? false : true
      );
    } else {
      ctx.arc(pos.x, pos.y, r, Math.PI / 2, (Math.PI * 3) / 2, false);
      ctx.ellipse(
        pos.x,
        pos.y,
        rx,
        r,
        0,
        -Math.PI / 2,
        Math.PI / 2,
        gibbous ? false : true
      );
    }
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Layer 2B: Satellites & Passes Renderer
// ---------------------------------------------------------------------------

function satelliteColor(category: SatelliteCategory): string {
  switch (category) {
    case 'iss':
      return '#ffd97d';
    case 'station':
      return '#7ef2d4';
    case 'telescope':
      return '#8ec8ff';
    default:
      return '#e6edf7';
  }
}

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

function drawSatelliteTrajectory(
  ctx: CanvasRenderingContext2D,
  points: readonly SatellitePoint[],
  category: SatelliteCategory,
  viewAz: number,
  metrics: ViewportMetrics,
  highlighted: boolean
): void {
  const color = satelliteColor(category);
  const segments = splitWrapSegments(points, viewAz, metrics);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, metrics.width, metrics.horizonY + 4);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const seg of segments) {
    // Draw sunlit & eclipsed runs cleanly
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
        ctx.shadowColor = color;
        ctx.shadowBlur = highlighted ? 12 : 6;
        ctx.strokeStyle = color;
        ctx.globalAlpha = highlighted ? 0.95 : 0.62;
        ctx.lineWidth = highlighted ? 2.4 : 1.5;
        ctx.stroke();
      } else {
        ctx.setLineDash([4, 5]);
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(138, 156, 186, 0.45)';
        ctx.globalAlpha = highlighted ? 0.78 : 0.45;
        ctx.lineWidth = highlighted ? 1.6 : 1.1;
        ctx.stroke();
      }

      idx = sliceEnd;
    }

    // Subtle direction arrowheads along the arc
    ctx.setLineDash([]);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = color;
    ctx.globalAlpha = highlighted ? 0.9 : 0.55;
    ctx.lineWidth = 1.2;
    const step = Math.max(4, Math.floor(seg.length / 4));
    for (let i = step; i < seg.length - 1; i += step) {
      const a = seg[i - 1];
      const b = seg[i];
      if (b.x < -20 || b.x > metrics.width + 20) continue;
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const len = highlighted ? 6 : 4.5;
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
  suppressPeakLabel: boolean
): void {
  const color = satelliteColor(pass.sat.category);
  const riseProj = projectSkyPoint(pass.riseAz, 0, viewAz, metrics);
  const setProj = projectSkyPoint(pass.setAz, 0, viewAz, metrics);
  const peakProj = projectSkyPoint(pass.peakAz, pass.peakAlt, viewAz, metrics);

  ctx.save();
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textBaseline = 'middle';

  const drawTick = (x: number, label: string) => {
    if (x < 12 || x > metrics.width - 12) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, metrics.horizonY - 7);
    ctx.lineTo(x, metrics.horizonY + 4);
    ctx.stroke();

    ctx.fillStyle = 'rgba(10, 16, 28, 0.78)';
    const w = ctx.measureText(label).width + 10;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, metrics.horizonY - 24, w, 15, 4);
    ctx.fill();

    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.fillText(label, x, metrics.horizonY - 16.5);
  };

  drawTick(riseProj.x, 'RISE');
  drawTick(setProj.x, 'SET');

  // Peak elevation badge (omitted if active beacon is within 40px and renders combined pill)
  if (!suppressPeakLabel && peakProj.x >= 16 && peakProj.x <= metrics.width - 16) {
    const badge = `${pass.label} Peak · ${Math.round(pass.peakAlt)}°`;
    const bw = ctx.measureText(badge).width + 14;
    const bx = clamp(peakProj.x - bw / 2, 8, metrics.width - bw - 8);
    const by = Math.max(10, peakProj.y - 26);

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(peakProj.x, peakProj.y, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(10, 16, 28, 0.85)';
    ctx.strokeStyle = color;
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

function drawSatellites(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number,
  tracks: readonly SatelliteTrack[],
  focusedPass: VisiblePass | null,
  hoveredSatName: string | null,
  animTime: number
): ScreenBeacon[] {
  const beacons: ScreenBeacon[] = [];
  const occupiedBoxes: LabelBox[] = [];

  // Check if an active satellite beacon is within 40px of the focused pass's peak marker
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
  }

  if (focusedPass) {
    drawSatelliteTrajectory(
      ctx,
      focusedPass.points,
      focusedPass.sat.category,
      viewAz,
      metrics,
      true
    );
    drawFocusedPassBadges(ctx, focusedPass, viewAz, metrics, combinedPeakSatId !== null);
  }

  for (const track of tracks) {
    const isHovered = hoveredSatName === track.sat.name;
    const isSameAsFocused = focusedPass?.sat.id === track.sat.id;
    if (!isSameAsFocused) {
      drawSatelliteTrajectory(
        ctx,
        track.points,
        track.category,
        viewAz,
        metrics,
        isHovered
      );
    }

    if (track.current.alt <= -0.5) continue;
    const pos = projectSkyPoint(track.current.az, track.current.alt, viewAz, metrics);
    if (pos.x < -16 || pos.x > metrics.width + 16 || pos.y > metrics.horizonY + 6) continue;

    beacons.push({ track, x: pos.x, y: pos.y });

    const color = satelliteColor(track.category);
    const pulse = 1 + 0.28 * Math.sin(animTime * 3.4 + track.sat.id);
    const baseR = track.category === 'iss' ? 4.2 : 3.2;

    ctx.save();
    // Beacon glow
    const glowR = baseR * (isHovered ? 4.8 : 3.4) * pulse;
    const glow = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, glowR);
    glow.addColorStop(0, color);
    glow.addColorStop(0.35, track.current.sunlit ? color : 'rgba(148,166,196,0.4)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = track.current.sunlit ? 0.65 : 0.35;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Crisp beacon core
    ctx.globalAlpha = 1;
    ctx.fillStyle = track.current.sunlit ? '#ffffff' : '#96a6bf';
    ctx.strokeStyle = color;
    ctx.lineWidth = isHovered ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, baseR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // High-contrast pill label with vertical collision avoidance
    const isCombinedPeak = combinedPeakSatId === track.sat.id;
    const showLabel =
      isCombinedPeak ||
      isHovered ||
      track.category === 'iss' ||
      track.category === 'station' ||
      track.category === 'telescope' ||
      track.isBright;

    if (showLabel) {
      const text = isCombinedPeak
        ? `${track.label} · ${Math.round(track.current.alt)}° Peak`
        : `${track.label} · ${Math.round(track.current.alt)}°`;
      ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
      const tw = ctx.measureText(text).width;
      const pw = tw + 14;
      const ph = 18;
      const lx = clamp(pos.x + 10, 6, metrics.width - pw - 6);
      let ly = clamp(pos.y - ph * 0.5, 8, metrics.horizonY - ph - 6);

      // Push vertically if colliding with an existing pill
      for (let attempt = 0; attempt < 5; attempt++) {
        const box: LabelBox = { x1: lx, y1: ly, x2: lx + pw, y2: ly + ph };
        const collides = occupiedBoxes.some(
          (b) => !(box.x2 < b.x1 - 4 || box.x1 > b.x2 + 4 || box.y2 < b.y1 - 3 || box.y1 > b.y2 + 3)
        );
        if (!collides) break;
        ly = ly - ph - 4;
        if (ly < 8) ly = pos.y + 12 + attempt * (ph + 4);
      }
      occupiedBoxes.push({ x1: lx, y1: ly, x2: lx + pw, y2: ly + ph });

      ctx.fillStyle = isHovered || isCombinedPeak ? 'rgba(18, 28, 46, 0.92)' : 'rgba(10, 16, 28, 0.78)';
      ctx.strokeStyle = isHovered || isCombinedPeak ? color : 'rgba(255,255,255,0.18)';
      ctx.lineWidth = isHovered || isCombinedPeak ? 1.25 : 1;
      ctx.beginPath();
      ctx.roundRect(lx, ly, pw, ph, 9);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = track.current.sunlit || isCombinedPeak ? color : '#b6c4da';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, lx + 7, ly + ph * 0.5 + 0.5);
    }

    ctx.restore();
  }

  return beacons;
}

// ---------------------------------------------------------------------------
// Layer 2C: 4-Plane Painterly Rim-Lit 360° West Texas Breckenridge Horizon
// ---------------------------------------------------------------------------

function buildTreeCatalog(): TreeSeed[] {
  const rand = seededRand(20261130);
  const trees: TreeSeed[] = [];

  // Keep sightlines open over Lake Daniel (196..232), Windmill (72..82), Water Tower (304..330)
  const isClearSightline = (az: number): boolean => {
    if (az >= 195 && az <= 233) return true; // Lake Daniel
    if (az >= 70 && az <= 85) return true;   // Ranch Windmill
    if (az >= 303 && az <= 331) return true; // Water Tower & Town
    if (az >= 122 && az <= 138) return true; // Prairie vista gap SE
    return false;
  };

  // Non-uniform natural motte + solitary specimen placement around 360 deg
  const candidateAzimuths: number[] = [];
  let cursor = 6;
  while (cursor < 358) {
    candidateAzimuths.push(wrap360(cursor));
    // Alternate between tight mottes (7..11 deg) and breathing prairie gaps (14..22 deg)
    const isMotte = rand() > 0.56;
    cursor += isMotte ? 6.5 + rand() * 5.0 : 13.5 + rand() * 9.5;
  }

  for (const baseAz of candidateAzimuths) {
    const az = wrap360(baseAz + (rand() - 0.5) * 2.5);
    if (isClearSightline(az)) continue;

    const kind: 'live-oak' | 'mesquite' = rand() > 0.30 ? 'live-oak' : 'mesquite';
    const scale = 0.62 + rand() * 0.68;
    const crownW = (kind === 'live-oak' ? 56 : 44) * scale * (0.86 + rand() * 0.28);
    const crownH = (kind === 'live-oak' ? 28 : 20) * scale * (0.84 + rand() * 0.28);
    const trunkH = (kind === 'live-oak' ? 21 : 17) * scale * (0.82 + rand() * 0.32);
    const lean = (rand() - 0.5) * 0.42;
    const depthOffset = (rand() - 0.35) * 14;

    // 3 asymmetrical primary limbs forking organically into distinct canopy lobes
    const limbCount = kind === 'live-oak' ? 3 : 2 + (rand() > 0.5 ? 1 : 0);
    const branches: TreeBranch[] = [];
    const lobeCenters: Array<{ lx: number; ly: number; spreadX: number; spreadY: number }> = [];

    for (let b = 0; b < limbCount; b++) {
      const frac = limbCount === 1 ? 0 : (b / (limbCount - 1)) * 2 - 1;
      const ex = frac * (0.44 + rand() * 0.16) + lean * 0.22;
      const ey = -0.34 - (1 - Math.abs(frac)) * 0.22 - rand() * 0.14;
      const cx = ex * 0.48 + (rand() - 0.5) * 0.14;
      const cy = ey * 0.35 - 0.08;
      const twigA: readonly [number, number] = [ex - 0.16 - rand() * 0.1, ey - 0.14 - rand() * 0.08];
      const twigB: readonly [number, number] = [ex + 0.16 + rand() * 0.1, ey - 0.10 - rand() * 0.08];
      branches.push({
        cx,
        cy,
        ex,
        ey,
        width: (kind === 'live-oak' ? 2.5 : 1.9) * scale * (1 - Math.abs(frac) * 0.18),
        twigs: [twigA, twigB],
      });
      lobeCenters.push({
        lx: ex * 0.95,
        ly: ey * 1.15 - 0.08,
        spreadX: 0.34 + rand() * 0.10,
        spreadY: 0.36 + rand() * 0.12,
      });
    }

    // 42-54 small multi-scale stippled botanical tufts clustered around branch lobes
    const tufts: OakTuft[] = [];
    const tuftTotal = kind === 'live-oak' ? 44 + Math.floor(rand() * 11) : 36 + Math.floor(rand() * 9);
    for (let t = 0; t < tuftTotal; t++) {
      const lobe = lobeCenters[t % lobeCenters.length];
      const ang = rand() * Math.PI * 2;
      // Bias density inside lobe while leaving organic airy gaps near perimeter
      const rad = Math.pow(rand(), 0.72);
      const dx = lobe.lx + Math.cos(ang) * rad * lobe.spreadX;
      const dy = lobe.ly + Math.sin(ang) * rad * lobe.spreadY;

      const isOuter = rad > 0.72;
      const rx = (isOuter ? 0.085 : 0.115) + rand() * 0.075;
      const ry = (isOuter ? 0.095 : 0.125) + rand() * 0.085;
      const rot = (rand() - 0.5) * 1.2;

      const layer: OakTuft['layer'] =
        dy > -0.14 ? 'shadow' : dy < -0.42 || (isOuter && dy < -0.22) ? 'rim' : 'mid';
      const alpha = isOuter ? 0.56 + rand() * 0.28 : 0.78 + rand() * 0.18;
      tufts.push({ dx, dy, rx, ry, rot, alpha, layer });
    }

    // Painter's order: deep under-canopy shadows -> mid foliage -> delicate outer rim tufts
    const order: Record<OakTuft['layer'], number> = { shadow: 0, mid: 1, rim: 2 };
    tufts.sort((a, b) => order[a.layer] - order[b.layer] || b.dy - a.dy);

    trees.push({
      az,
      scale,
      kind,
      lean,
      depthOffset,
      crownW,
      crownH,
      trunkH,
      branches,
      tufts,
    });
  }
  return trees;
}

const BRECKENRIDGE_TREES = buildTreeCatalog();

const RANCH_LIGHTS: readonly RanchLight[] = [
  { az: 306.5, altOffset: 5, phase: 0.2 },
  { az: 311.8, altOffset: 7, phase: 1.4 },
  { az: 316.2, altOffset: 4, phase: 2.7 },
  { az: 322.5, altOffset: 6, phase: 4.1 },
  { az: 326.8, altOffset: 8, phase: 5.3 },
];

/** Periodic continuous elevation profile for Plane 1 Cross Timbers Limestone Mesas. */
function mesaElevationPx(worldAzDeg: number): number {
  const a = (worldAzDeg * Math.PI) / 180;
  // Base gentle Cross Timbers undulation
  let h =
    18 +
    9.5 * Math.sin(a * 2 + 0.6) +
    6.2 * Math.sin(a * 5 - 1.1) +
    3.5 * Math.cos(a * 9 + 0.4) +
    1.8 * Math.sin(a * 14 + 2.2);

  // Flat-topped West Texas limestone mesa shoulders at specific bearings
  const mesaPeak = (centerDeg: number, halfWidth: number, plateau: number) => {
    const d = Math.abs(wrap180(worldAzDeg - centerDeg));
    if (d >= halfWidth) return 0;
    const t = 1 - d / halfWidth;
    return plateau * smoothstep(0.0, 0.48, t);
  };

  h += mesaPeak(46, 22, 16);
  h += mesaPeak(162, 26, 13);
  h += mesaPeak(274, 24, 18);
  return h;
}

/** Periodic continuous elevation profile for Plane 2 Mid-Ground West Texas Savanna. */
function savannaElevationPx(worldAzDeg: number): number {
  const a = (worldAzDeg * Math.PI) / 180;
  let h =
    10 +
    6.4 * Math.sin(a * 3 - 0.4) +
    4.0 * Math.cos(a * 7 + 1.3) +
    2.1 * Math.sin(a * 11 - 0.7);

  // Carve a natural basin around Lake Daniel (SSW 196..232)
  const lakeDist = Math.abs(wrap180(worldAzDeg - 214));
  if (lakeDist < 22) {
    h *= lerp(0.18, 1.0, smoothstep(7, 22, lakeDist));
  }
  return h;
}

function drawLakeDaniel(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number,
  lighting: SkyLighting,
  animTime: number
): void {
  const { deltaAz: lakeCenterDelta } = projectParallaxX(214, viewAz, 0.86, metrics.width);
  if (Math.abs(lakeCenterDelta) > FOV_DEG * 0.85) return;

  const { x: xL } = projectParallaxX(194, viewAz, 0.86, metrics.width);
  const { x: xR } = projectParallaxX(234, viewAz, 0.86, metrics.width);
  const lakeW = Math.max(20, xR - xL);
  const lakeTop = metrics.horizonY + 6;
  const lakeBot = Math.min(metrics.height - 22, metrics.horizonY + 40);
  const midX = (xL + xR) * 0.5;
  const midY = (lakeTop + lakeBot) * 0.5;

  // Organic curved lake cove tucked behind rolling prairie banks (feathered left & right coves)
  const buildShorePath = () => {
    ctx.beginPath();
    ctx.moveTo(xL, midY - 2);
    ctx.bezierCurveTo(
      xL + lakeW * 0.16,
      lakeTop - 2,
      xL + lakeW * 0.36,
      lakeTop + 3,
      midX,
      lakeTop + 1
    );
    ctx.bezierCurveTo(
      xL + lakeW * 0.68,
      lakeTop - 1,
      xR - lakeW * 0.14,
      lakeTop + 4,
      xR,
      midY - 1
    );
    ctx.bezierCurveTo(
      xR - lakeW * 0.12,
      lakeBot - 2,
      xL + lakeW * 0.66,
      lakeBot + 4,
      midX + lakeW * 0.04,
      lakeBot + 1
    );
    ctx.bezierCurveTo(
      xL + lakeW * 0.32,
      lakeBot - 3,
      xL + lakeW * 0.14,
      lakeBot + 2,
      xL,
      midY - 2
    );
    ctx.closePath();
  };

  ctx.save();
  buildShorePath();
  ctx.clip();

  // Live sky-reflection gradient across the water
  const waterSkyDay: RGB = [118, 158, 194];
  const waterSkyGold: RGB = [212, 138, 102];
  const waterSkyNight: RGB = [20, 32, 56];
  const topWater = lerpRgb(
    lerpRgb(waterSkyNight, waterSkyGold, lighting.goldenFactor),
    waterSkyDay,
    lighting.dayFactor
  );
  const midWater = lerpRgb(
    lerpRgb([14, 24, 44], [148, 96, 82], lighting.goldenFactor),
    [68, 114, 154],
    lighting.dayFactor
  );
  const deepWater = lerpRgb(midWater, [10, 18, 32], 0.45);

  const wg = ctx.createLinearGradient(0, lakeTop, 0, lakeBot);
  wg.addColorStop(0, rgbStr(topWater, 0.94));
  wg.addColorStop(0.45, rgbStr(midWater, 0.96));
  wg.addColorStop(1, rgbStr(deepWater, 0.98));
  ctx.fillStyle = wg;
  ctx.fillRect(xL - 8, lakeTop - 6, lakeW + 16, lakeBot - lakeTop + 14);

  // Tapered horizontal water shimmer ripples (soft diamond-lens strokes, brighter along sun/moon column)
  const reflectorAz = lighting.sunAlt > -3 ? lighting.sunAz : lighting.moonAz;
  const reflAlpha =
    lighting.sunAlt > -3
      ? smoothstep(-3, 8, lighting.sunAlt) * 0.52
      : lighting.moonAlt > 0
        ? lighting.moonFrac * 0.34
        : 0.10;
  const { x: rawReflX } = projectParallaxX(reflectorAz, viewAz, 0.86, metrics.width);
  const reflX = clamp(rawReflX, xL + lakeW * 0.16, xR - lakeW * 0.16);
  const shimCol: RGB =
    lighting.sunAlt > -3
      ? lerpRgb([255, 208, 134], [255, 250, 234], lighting.dayFactor)
      : [215, 228, 255];

  for (let row = 0; row < 16; row++) {
    const t = row / 15;
    const y = lerp(lakeTop + 4, lakeBot - 4, t);
    const wave = Math.sin(animTime * 1.9 + row * 1.7) * 5;
    const halfW = lerp(10, 26, t) + Math.cos(animTime * 1.4 + row * 1.1) * 3.5;
    const halfH = lerp(0.55, 1.05, t);
    const cx = reflX + wave + Math.sin(row * 2.9) * 6;
    const a = reflAlpha * (0.28 + 0.55 * (1 - t * 0.45));

    ctx.fillStyle = rgbStr(shimCol, a);
    ctx.beginPath();
    ctx.moveTo(cx - halfW, y);
    ctx.quadraticCurveTo(cx, y - halfH, cx + halfW, y);
    ctx.quadraticCurveTo(cx, y + halfH, cx - halfW, y);
    ctx.closePath();
    ctx.fill();

    // Subtle secondary ambient sky glints across the cove
    if (row % 2 === 0) {
      const glintX = lerp(xL + lakeW * 0.22, xR - lakeW * 0.22, ((row * 37) % 100) / 100);
      const gw = 10 + (row % 3) * 5;
      ctx.fillStyle = rgbStr(shimCol, a * 0.32);
      ctx.beginPath();
      ctx.moveTo(glintX - gw, y + 1);
      ctx.quadraticCurveTo(glintX, y + 0.4, glintX + gw, y + 1);
      ctx.quadraticCurveTo(glintX, y + 1.6, glintX - gw, y + 1);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // Feathered soft prairie banks & shoreline reeds overlapping both ends and near edge
  const bankCol = lerpRgb(
    lerpRgb([12, 18, 28], [58, 44, 32], lighting.goldenFactor),
    [104, 86, 52],
    lighting.dayFactor
  );
  const reedCol = lerpRgb(bankCol, [168, 144, 86], 0.38 * lighting.dayFactor + 0.3 * lighting.goldenFactor);

  ctx.save();
  // Soft left & right shoreline bank feathering
  for (const [edgeX, dir] of [
    [xL + 8, 1],
    [xR - 8, -1],
  ] as const) {
    const fg = ctx.createRadialGradient(edgeX, midY, 2, edgeX + dir * 16, midY, 34);
    fg.addColorStop(0, rgbStr(bankCol, 0.85));
    fg.addColorStop(1, rgbStr(bankCol, 0));
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.ellipse(edgeX + dir * 8, midY + 2, 34, 18, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft shoreline edge stroke & scattered tiny lakeside reeds
  ctx.strokeStyle = rgbStr(bankCol, 0.42);
  ctx.lineWidth = 2.2;
  buildShorePath();
  ctx.stroke();

  ctx.strokeStyle = rgbStr(reedCol, 0.72);
  ctx.lineWidth = 1;
  ctx.lineCap = 'round';
  for (let i = 0; i < 18; i++) {
    const u = i / 17;
    const rx = lerp(xL + 10, xR - 10, u);
    const ry = lakeBot - 2 + Math.sin(u * Math.PI * 3) * 3;
    if (u > 0.24 && u < 0.76 && i % 2 === 1) continue; // Keep center vista open
    const sway = Math.sin(animTime * 1.4 + i) * 1.5;
    for (let s = -1; s <= 1; s += 2) {
      ctx.beginPath();
      ctx.moveTo(rx + s * 2, ry + 3);
      ctx.quadraticCurveTo(rx + s * 3 + sway * 0.5, ry - 4, rx + s * 4 + sway, ry - 8 - (i % 3) * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawRanchWindmill(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number,
  lighting: SkyLighting,
  animTime: number
): void {
  const { x, deltaAz } = projectParallaxX(77, viewAz, 0.86, metrics.width);
  if (Math.abs(deltaAz) > FOV_DEG * 0.72) return;

  const groundY = metrics.horizonY - savannaElevationPx(77) + 4;
  const towerH = 38;
  const topY = groundY - towerH;

  const silCol = lerpRgb(
    lerpRgb([14, 20, 34], [52, 42, 34], lighting.goldenFactor),
    [46, 48, 42],
    lighting.dayFactor
  );
  const rimCol = lerpRgb(
    lerpRgb([48, 66, 98], [224, 152, 92], lighting.goldenFactor),
    [182, 194, 180],
    lighting.dayFactor
  );

  ctx.save();
  ctx.strokeStyle = rgbStr(silCol, 0.92);
  ctx.lineWidth = 1.25;

  // 4-leg tapered lattice tower
  ctx.beginPath();
  ctx.moveTo(x - 7, groundY);
  ctx.lineTo(x - 1.5, topY);
  ctx.moveTo(x + 7, groundY);
  ctx.lineTo(x + 1.5, topY);
  // Cross braces
  for (let i = 1; i <= 3; i++) {
    const f0 = (i - 1) / 3;
    const f1 = i / 3;
    const y0 = lerp(groundY, topY, f0);
    const y1 = lerp(groundY, topY, f1);
    const w0 = lerp(6.8, 1.8, f0);
    const w1 = lerp(6.8, 1.8, f1);
    ctx.moveTo(x - w0, y0);
    ctx.lineTo(x + w1, y1);
    ctx.moveTo(x + w0, y0);
    ctx.lineTo(x - w1, y1);
    ctx.moveTo(x - w1, y1);
    ctx.lineTo(x + w1, y1);
  }
  ctx.stroke();

  // Tail vane
  ctx.fillStyle = rgbStr(silCol, 0.92);
  ctx.beginPath();
  ctx.moveTo(x + 2, topY - 1);
  ctx.lineTo(x + 12, topY - 4);
  ctx.lineTo(x + 13, topY + 2);
  ctx.closePath();
  ctx.fill();

  // Slowly rotating 10-blade West Texas Aermotor wheel
  const wheelR = 11.5;
  const spin = animTime * 0.9;
  ctx.strokeStyle = rgbStr(rimCol, 0.72);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, topY - 1, wheelR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, topY - 1, wheelR * 0.45, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = rgbStr(silCol, 0.95);
  ctx.lineWidth = 1.1;
  for (let b = 0; b < 10; b++) {
    const a = spin + (b / 10) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * 2, topY - 1 + Math.sin(a) * 2);
    ctx.lineTo(x + Math.cos(a) * wheelR, topY - 1 + Math.sin(a) * wheelR);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWaterTowerAndTownLights(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number,
  lighting: SkyLighting,
  animTime: number
): void {
  // Elevated Breckenridge water tower at WNW ~316 deg (Plane 2, 0.86x parallax)
  const { x: towerX, deltaAz: towerDelta } = projectParallaxX(316, viewAz, 0.86, metrics.width);
  if (Math.abs(towerDelta) <= FOV_DEG * 0.72) {
    const x = towerX;
    const groundY = metrics.horizonY - savannaElevationPx(316) + 5;
    const tankW = 16;
    const tankH = 12;
    const legH = 22;
    const tankTop = groundY - legH - tankH;

    const silCol = lerpRgb(
      lerpRgb([14, 21, 35], [58, 46, 42], lighting.goldenFactor),
      [58, 66, 74],
      lighting.dayFactor
    );

    ctx.save();
    ctx.strokeStyle = rgbStr(silCol, 0.88);
    ctx.lineWidth = 1.2;
    // Braced legs + riser pipe
    ctx.beginPath();
    ctx.moveTo(x - 7, groundY);
    ctx.lineTo(x - 5, tankTop + tankH);
    ctx.moveTo(x + 7, groundY);
    ctx.lineTo(x + 5, tankTop + tankH);
    ctx.moveTo(x, groundY);
    ctx.lineTo(x, tankTop + tankH);
    ctx.moveTo(x - 6, groundY - legH * 0.5);
    ctx.lineTo(x + 6, groundY - legH * 0.5);
    ctx.stroke();

    // Tank body + conical cap
    ctx.fillStyle = rgbStr(silCol, 0.92);
    ctx.beginPath();
    ctx.roundRect(x - tankW * 0.5, tankTop, tankW, tankH, 3);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - tankW * 0.52, tankTop + 1);
    ctx.lineTo(x, tankTop - 5.5);
    ctx.lineTo(x + tankW * 0.52, tankTop + 1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Warm amber ranch porch lights glowing when sunAlt < 4 deg
  if (lighting.sunAlt < 4) {
    const glowVis = smoothstep(4, -4, lighting.sunAlt);
    for (const light of RANCH_LIGHTS) {
      const { x: lx, deltaAz: lDelta } = projectParallaxX(light.az, viewAz, 0.86, metrics.width);
      if (Math.abs(lDelta) > FOV_DEG * 0.7) continue;
      const ly = metrics.horizonY - savannaElevationPx(light.az) + light.altOffset;
      const flicker = 0.86 + 0.14 * Math.sin(animTime * 2.6 + light.phase);
      const a = glowVis * flicker;

      const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, 8);
      g.addColorStop(0, `rgba(255, 208, 128, ${(0.95 * a).toFixed(3)})`);
      g.addColorStop(0.35, `rgba(255, 166, 76, ${(0.45 * a).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255, 166, 76, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lx, ly, 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawOakOrMesquite(
  ctx: CanvasRenderingContext2D,
  tree: TreeSeed,
  x: number,
  groundY: number,
  lighting: SkyLighting
): void {
  const { sunAz, dayFactor, goldenFactor } = lighting;
  // Relative horizontal sun direction for rim-lighting (-1 left, +1 right)
  const sunSide = Math.sin(((sunAz - tree.az) * Math.PI) / 180);
  const sunFacing = clamp01(0.5 + 0.5 * Math.cos(((sunAz - tree.az) * Math.PI) / 180));

  const trunkBase: RGB = lerpRgb(
    lerpRgb([8, 12, 20], [34, 24, 19], goldenFactor),
    [46, 35, 26],
    dayFactor
  );
  const trunkRim: RGB = lerpRgb(
    lerpRgb([28, 40, 62], [142, 92, 52], goldenFactor),
    [94, 76, 56],
    dayFactor
  );
  const shadowLeaf: RGB = lerpRgb(
    lerpRgb([6, 10, 17], [17, 23, 16], goldenFactor),
    [26, 36, 21],
    dayFactor
  );
  const midLeaf: RGB = lerpRgb(
    lerpRgb([11, 17, 28], [34, 45, 28], goldenFactor),
    [50, 66, 36],
    dayFactor
  );
  const rimLeaf: RGB = lerpRgb(
    lerpRgb([25, 38, 58], [168, 115, 60], goldenFactor),
    [92, 114, 58],
    dayFactor
  );

  const trunkTopY = groundY - tree.trunkH;
  const forkX = x + tree.lean * tree.trunkH * 0.85;
  const crownCenterY = trunkTopY - tree.crownH * 0.16;

  ctx.save();

  // 1. Tapered twisted bark trunk with subtle root flare (filled organic polygon)
  const baseHalfW = Math.max(1.8, 3.6 * tree.scale);
  const topHalfW = Math.max(0.9, 1.6 * tree.scale);
  const ctrlX = x + tree.lean * tree.trunkH * 0.25;
  const ctrlY = groundY - tree.trunkH * 0.52;

  ctx.fillStyle = rgbStr(trunkBase);
  ctx.beginPath();
  ctx.moveTo(x - baseHalfW * 1.45, groundY + 4);
  ctx.quadraticCurveTo(ctrlX - baseHalfW * 0.65, ctrlY, forkX - topHalfW, trunkTopY);
  ctx.lineTo(forkX + topHalfW, trunkTopY);
  ctx.quadraticCurveTo(ctrlX + baseHalfW * 0.65, ctrlY, x + baseHalfW * 1.45, groundY + 4);
  ctx.closePath();
  ctx.fill();

  // Delicate bark sun-rim edge
  if (dayFactor > 0.08 || goldenFactor > 0.12) {
    const rimSide = sunSide >= 0 ? 1 : -1;
    ctx.strokeStyle = rgbStr(trunkRim, 0.45 * (0.4 + 0.6 * sunFacing));
    ctx.lineWidth = Math.max(0.8, 1.2 * tree.scale);
    ctx.beginPath();
    ctx.moveTo(x + rimSide * baseHalfW * 1.15, groundY + 3);
    ctx.quadraticCurveTo(
      ctrlX + rimSide * baseHalfW * 0.55,
      ctrlY,
      forkX + rimSide * topHalfW * 0.9,
      trunkTopY
    );
    ctx.stroke();
  }

  // 2. Spreading gnarled primary limbs + crooked secondary twigs reaching into lobes
  ctx.strokeStyle = rgbStr(trunkBase);
  ctx.lineCap = 'round';
  for (const br of tree.branches) {
    const bx1 = forkX + br.cx * tree.crownW;
    const by1 = trunkTopY + br.cy * tree.crownH;
    const bex = forkX + br.ex * tree.crownW;
    const bey = crownCenterY + br.ey * tree.crownH;

    ctx.lineWidth = Math.max(1.2, br.width);
    ctx.beginPath();
    ctx.moveTo(forkX, trunkTopY + 1.5);
    ctx.quadraticCurveTo(bx1, by1, bex, bey);
    ctx.stroke();

    ctx.lineWidth = Math.max(0.8, br.width * 0.55);
    for (const [tx, ty] of br.twigs) {
      ctx.beginPath();
      ctx.moveTo(bex, bey);
      ctx.quadraticCurveTo(
        (bex + forkX + tx * tree.crownW) * 0.5,
        (bey + crownCenterY + ty * tree.crownH) * 0.5 - 2,
        forkX + tx * tree.crownW,
        crownCenterY + ty * tree.crownH
      );
      ctx.stroke();
    }
  }

  // 3. Multi-scale stippled botanical foliage tufts (36-54 delicate tufts, zero pancake cap)
  for (const tuft of tree.tufts) {
    const cx = forkX + tuft.dx * tree.crownW;
    const cy = crownCenterY + tuft.dy * tree.crownH;
    const rx = Math.max(2.6, tuft.rx * tree.crownW);
    const ry = Math.max(2.0, tuft.ry * tree.crownH);
    const sunAlign = clamp01(0.5 + 0.5 * tuft.dx * sunSide);

    let col: RGB;
    let alpha = tuft.alpha;
    if (tuft.layer === 'shadow') {
      col = lerpRgb(shadowLeaf, midLeaf, sunAlign * 0.25);
    } else if (tuft.layer === 'mid') {
      const lit = clamp01(0.15 + sunAlign * 0.45 * sunFacing);
      col = lerpRgb(midLeaf, rimLeaf, lit * 0.52);
    } else {
      // Soft-feathered sunlit rim tufts (blended olive-gold, never flat solid yellow)
      const rimWeight = clamp01(0.32 + 0.68 * sunAlign * (0.35 + 0.65 * sunFacing));
      col = lerpRgb(midLeaf, rimLeaf, rimWeight);
      alpha *= lerp(0.76, 0.92, rimWeight);
    }

    ctx.fillStyle = rgbStr(col, alpha);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, tuft.rot, 0, Math.PI * 2);
    ctx.fill();

    // Subtle feathered outer highlight glint only on upper sunward tufts
    if (tuft.layer === 'rim' && sunAlign > 0.58 && (dayFactor > 0.15 || goldenFactor > 0.15)) {
      const glintAlpha = clamp01((dayFactor * 0.28 + goldenFactor * 0.42) * (sunAlign - 0.5) * 1.4);
      ctx.fillStyle = rgbStr(lerpRgb(rimLeaf, [224, 174, 98], goldenFactor), glintAlpha);
      ctx.beginPath();
      ctx.ellipse(
        cx + sunSide * rx * 0.14,
        cy - ry * 0.14,
        rx * 0.62,
        ry * 0.52,
        tuft.rot,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawCedarFence(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number,
  lighting: SkyLighting
): void {
  const postCol = lerpRgb(
    lerpRgb([10, 14, 22], [44, 34, 28], lighting.goldenFactor),
    [76, 61, 46],
    lighting.dayFactor
  );
  const wireCol = lerpRgb(postCol, [180, 165, 145], 0.35);

  const postStepDeg = 4.5;
  const startAz = Math.floor((viewAz - FOV_DEG * 0.6) / postStepDeg) * postStepDeg;
  const endAz = viewAz + FOV_DEG * 0.6;
  const posts: Array<{ x: number; y: number }> = [];

  for (let az = startAz; az <= endAz; az += postStepDeg) {
    const wAz = wrap360(az);
    // Skip fence across Lake Daniel inlet & open vista gap
    if ((wAz >= 195 && wAz <= 233) || (wAz >= 122 && wAz <= 136)) {
      if (posts.length > 1) {
        drawFenceRun(ctx, posts, postCol, wireCol);
      }
      posts.length = 0;
      continue;
    }
    const delta = az - viewAz;
    const x = metrics.width * (0.5 + delta / FOV_DEG);
    const y = metrics.horizonY + 26 + 4 * Math.sin((wAz * Math.PI) / 180 * 3);
    posts.push({ x, y });
  }
  if (posts.length > 1) {
    drawFenceRun(ctx, posts, postCol, wireCol);
  }
}

function drawFenceRun(
  ctx: CanvasRenderingContext2D,
  posts: Array<{ x: number; y: number }>,
  postCol: RGB,
  wireCol: RGB
): void {
  ctx.save();
  // Wire rails
  ctx.strokeStyle = rgbStr(wireCol, 0.45);
  ctx.lineWidth = 0.8;
  for (const offset of [4, 9, 14]) {
    ctx.beginPath();
    ctx.moveTo(posts[0].x, posts[0].y - offset);
    for (let i = 1; i < posts.length; i++) {
      ctx.lineTo(posts[i].x, posts[i].y - offset);
    }
    ctx.stroke();
  }
  // Weathered cedar posts
  ctx.strokeStyle = rgbStr(postCol, 0.9);
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  for (const p of posts) {
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + 4);
    ctx.lineTo(p.x, p.y - 17);
    ctx.stroke();
  }
  ctx.restore();
}

interface GrassBladeSeed {
  offsetPx: number;
  heightRatio: number;
  curveLean: number;
  width: number;
  isCulm: boolean;
  phase: number;
}

interface GrassClumpSeed {
  az: number;
  density: number;
  blades: GrassBladeSeed[];
}

function buildGrassClumps(): GrassClumpSeed[] {
  const rand = seededRand(989023);
  const clumps: GrassClumpSeed[] = [];
  let azCursor = 1.5;
  while (azCursor < 359) {
    const az = wrap360(azCursor);
    const density = 0.55 + rand() * 0.75;
    const bladeCount = 4 + Math.floor(rand() * 5);
    const blades: GrassBladeSeed[] = [];
    for (let b = 0; b < bladeCount; b++) {
      const isCulm = b < 2 && rand() > 0.35;
      blades.push({
        offsetPx: (rand() - 0.5) * 14,
        heightRatio: isCulm ? 0.068 + rand() * 0.042 : 0.030 + rand() * 0.036,
        curveLean: (rand() - 0.38) * (isCulm ? 15 : 10),
        width: isCulm ? 0.95 + rand() * 0.35 : 1.05 + rand() * 0.55,
        isCulm,
        phase: rand() * Math.PI * 2,
      });
    }
    clumps.push({ az, density, blades });
    // Irregular natural spacing: tight clusters alternating with open prairie dirt patches
    azCursor += rand() > 0.45 ? 1.8 + rand() * 2.2 : 3.8 + rand() * 4.4;
  }
  return clumps;
}

const PRAIRIE_GRASS_CLUMPS = buildGrassClumps();

function drawFourPlaneBreckenridgeLandscape(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number,
  lighting: SkyLighting,
  animTime: number
): void {
  const { width, height, horizonY } = metrics;
  const { dayFactor, goldenFactor, sunAz } = lighting;

  // --- PLANE 1 (0.72x parallax): Distant Cross Timbers Limestone Mesas ---
  {
    const ridgeColTop = lerpRgb(
      lerpRgb([25, 36, 58], [142, 96, 88], goldenFactor),
      [118, 142, 168],
      dayFactor
    );
    const ridgeColBot = lerpRgb(
      lerpRgb([14, 22, 38], [66, 62, 82], goldenFactor),
      [108, 128, 150],
      dayFactor
    );
    const rimHighlight = lerpRgb(
      lerpRgb([48, 66, 98], [238, 166, 108], goldenFactor),
      [196, 212, 226],
      dayFactor
    );

    const pGrad = ctx.createLinearGradient(0, horizonY - 46, 0, horizonY + 18);
    pGrad.addColorStop(0, rgbStr(ridgeColTop));
    pGrad.addColorStop(1, rgbStr(ridgeColBot));

    ctx.save();
    ctx.beginPath();
    const stepPx = 6;
    for (let x = 0; x <= width + stepPx; x += stepPx) {
      const worldAz = wrap360(viewAz + ((x / width - 0.5) * FOV_DEG) / 0.72);
      const y = horizonY - mesaElevationPx(worldAz);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineTo(width + stepPx, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fillStyle = pGrad;
    ctx.fill();

    // Subtle sunlit upper limestone ledge stroke
    const sunFacing = 0.35 + 0.65 * Math.max(0, Math.cos(((viewAz - sunAz) * Math.PI) / 180));
    ctx.strokeStyle = rgbStr(rimHighlight, 0.42 * sunFacing);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let x = 0; x <= width + stepPx; x += stepPx) {
      const worldAz = wrap360(viewAz + ((x / width - 0.5) * FOV_DEG) / 0.72);
      const y = horizonY - mesaElevationPx(worldAz);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // --- PLANE 2 (0.86x parallax): Mid-Ground West Texas Savanna + Landmarks ---
  {
    const savTop = lerpRgb(
      lerpRgb([16, 23, 36], [96, 68, 48], goldenFactor),
      [168, 135, 78],
      dayFactor
    );
    const savBot = lerpRgb(
      lerpRgb([10, 15, 25], [46, 36, 28], goldenFactor),
      [96, 82, 48],
      dayFactor
    );

    const sGrad = ctx.createLinearGradient(0, horizonY - 22, 0, height);
    sGrad.addColorStop(0, rgbStr(savTop));
    sGrad.addColorStop(0.45, rgbStr(savBot));
    sGrad.addColorStop(1, rgbStr(lerpRgb(savBot, [8, 12, 18], 0.45)));

    ctx.save();
    ctx.beginPath();
    const stepPx = 6;
    for (let x = 0; x <= width + stepPx; x += stepPx) {
      const worldAz = wrap360(viewAz + ((x / width - 0.5) * FOV_DEG) / 0.86);
      const y = horizonY - savannaElevationPx(worldAz);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineTo(width + stepPx, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fillStyle = sGrad;
    ctx.fill();

    // Soft painterly grass-sweep strata
    ctx.strokeStyle = rgbStr(lerpRgb(savTop, [224, 186, 112], goldenFactor * 0.5 + dayFactor * 0.2), 0.22);
    ctx.lineWidth = 1.2;
    for (let s = 1; s <= 3; s++) {
      ctx.beginPath();
      for (let x = 0; x <= width + stepPx; x += stepPx) {
        const worldAz = wrap360(viewAz + ((x / width - 0.5) * FOV_DEG) / 0.86);
        const y = horizonY - savannaElevationPx(worldAz) + s * 14 + Math.sin(worldAz * 0.14 + s) * 3;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Landmarks nestled in Plane 2
    drawLakeDaniel(ctx, metrics, viewAz, lighting, animTime);
    drawRanchWindmill(ctx, metrics, viewAz, lighting, animTime);
    drawWaterTowerAndTownLights(ctx, metrics, viewAz, lighting, animTime);
  }

  // --- PLANE 3 (1.0x parallax): Live Oaks, Mesquite Canopies & Cedar Ranch Fence ---
  drawCedarFence(ctx, metrics, viewAz, lighting);
  const visibleTrees: Array<{ tree: TreeSeed; x: number; groundY: number }> = [];
  for (const tree of BRECKENRIDGE_TREES) {
    const delta = wrap180(tree.az - viewAz);
    if (Math.abs(delta) > FOV_DEG * 0.64) continue;
    const x = width * (0.5 + delta / FOV_DEG);
    const groundY = horizonY + 18 + tree.depthOffset + Math.sin((tree.az * Math.PI) / 180 * 4) * 4;
    visibleTrees.push({ tree, x, groundY });
  }
  visibleTrees.sort((a, b) => a.groundY - b.groundY);
  for (const item of visibleTrees) {
    drawOakOrMesquite(ctx, item.tree, item.x, item.groundY, lighting);
  }

  // --- PLANE 4 (1.14x parallax): Foreground Wind-Swept Prairie Bluestem Clumps ---
  {
    const sillGroundCol = lerpRgb(
      lerpRgb([10, 14, 22], [48, 35, 22], goldenFactor),
      [78, 60, 34],
      dayFactor
    );
    const grassBase = lerpRgb(
      lerpRgb([9, 13, 21], [58, 42, 24], goldenFactor),
      [104, 82, 40],
      dayFactor
    );
    const grassTip = lerpRgb(
      lerpRgb([24, 34, 52], [228, 158, 76], goldenFactor),
      [204, 174, 96],
      dayFactor
    );
    const seedCol = lerpRgb(
      lerpRgb([30, 42, 64], [244, 184, 98], goldenFactor),
      [226, 198, 124],
      dayFactor
    );
    const grassFloorY = height;

    ctx.save();
    // Low warm golden-brown ground-cover wash blending into bottom window sill
    const bankGrad = ctx.createLinearGradient(0, height - 28, 0, height);
    bankGrad.addColorStop(0, rgbStr(sillGroundCol, 0));
    bankGrad.addColorStop(0.55, rgbStr(sillGroundCol, 0.36));
    bankGrad.addColorStop(1, rgbStr(lerpRgb(sillGroundCol, [12, 10, 8], 0.55), 0.92));
    ctx.fillStyle = bankGrad;
    ctx.fillRect(0, height - 28, width, 28);

    ctx.lineCap = 'round';
    for (const clump of PRAIRIE_GRASS_CLUMPS) {
      const { x: cx, deltaAz } = projectParallaxX(clump.az, viewAz, 1.14, width);
      if (Math.abs(deltaAz) > FOV_DEG * 0.58 || cx < -24 || cx > width + 24) continue;

      const sunTrans = clamp01(0.35 + 0.65 * Math.cos(((sunAz - clump.az) * Math.PI) / 180));
      const litFactor = sunTrans * (0.32 + goldenFactor * 0.62 + dayFactor * 0.38);

      // Subtle dark root-mound shadow at clump base
      ctx.fillStyle = rgbStr(lerpRgb(sillGroundCol, [6, 8, 12], 0.6), 0.42);
      ctx.beginPath();
      ctx.ellipse(cx, grassFloorY - 1, 10 * clump.density, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();

      for (const blade of clump.blades) {
        const bx = cx + blade.offsetPx;
        const bladeH = height * blade.heightRatio * clump.density;
        const windWave =
          Math.sin(animTime * 1.45 + clump.az * 0.12 + blade.phase) *
          (blade.isCulm ? 5.2 : 3.2);
        const lean = blade.curveLean + windWave;
        const tipX = bx + lean;
        const tipY = grassFloorY - bladeH;
        const ctrlX = bx + lean * 0.35;
        const ctrlY = grassFloorY - bladeH * 0.56;

        const bladeCol = lerpRgb(grassBase, grassTip, litFactor * (blade.isCulm ? 0.95 : 0.72));
        ctx.strokeStyle = rgbStr(bladeCol, blade.isCulm ? 0.78 : 0.86);
        ctx.lineWidth = blade.width;
        ctx.beginPath();
        ctx.moveTo(bx, grassFloorY);
        ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
        ctx.stroke();

        // Feathered bluestem seed-head spikes near arching culm tips
        if (blade.isCulm && bladeH > 14) {
          const tipAngle = Math.atan2(tipY - ctrlY, tipX - ctrlX);
          ctx.strokeStyle = rgbStr(seedCol, clamp01(0.45 + litFactor * 0.45));
          ctx.lineWidth = 0.85;
          for (let sp = 0; sp < 3; sp++) {
            const tPos = 0.78 + sp * 0.085;
            const sx = (1 - tPos) * (1 - tPos) * bx + 2 * (1 - tPos) * tPos * ctrlX + tPos * tPos * tipX;
            const sy = (1 - tPos) * (1 - tPos) * grassFloorY + 2 * (1 - tPos) * tPos * ctrlY + tPos * tPos * tipY;
            const sSide = sp % 2 === 0 ? 1 : -1;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(
              sx + Math.cos(tipAngle + sSide * 0.52) * 3.8,
              sy + Math.sin(tipAngle + sSide * 0.52) * 3.8
            );
            ctx.stroke();
          }
        }
      }
    }
    ctx.restore();
  }
}

function drawCompassStrip(
  ctx: CanvasRenderingContext2D,
  metrics: ViewportMetrics,
  viewAz: number
): void {
  const { width, height } = metrics;
  const stripY = height - 20;

  ctx.save();
  const bg = ctx.createLinearGradient(0, stripY - 6, 0, height);
  bg.addColorStop(0, 'rgba(6, 10, 18, 0)');
  bg.addColorStop(1, 'rgba(6, 10, 18, 0.52)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, stripY - 6, width, 26);

  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';

  const startTick = Math.floor((viewAz - FOV_DEG * 0.55) / 15) * 15;
  const endTick = viewAz + FOV_DEG * 0.55;

  for (let deg = startTick; deg <= endTick; deg += 15) {
    const az = wrap360(deg);
    const delta = deg - viewAz;
    const x = width * (0.5 + delta / FOV_DEG);
    if (x < 8 || x > width - 8) continue;

    const isCardinal45 = az % 45 === 0;
    const isMajor90 = az % 90 === 0;

    ctx.strokeStyle = isMajor90
      ? 'rgba(244, 248, 255, 0.72)'
      : isCardinal45
        ? 'rgba(235, 242, 255, 0.48)'
        : 'rgba(220, 230, 248, 0.26)';
    ctx.lineWidth = isMajor90 ? 1.4 : 1;
    ctx.beginPath();
    ctx.moveTo(x, height);
    ctx.lineTo(x, height - (isCardinal45 ? 7 : 4));
    ctx.stroke();

    if (isCardinal45) {
      const label = compassFromAzimuth(az);
      ctx.fillStyle = isMajor90 ? 'rgba(248, 250, 255, 0.88)' : 'rgba(224, 232, 248, 0.68)';
      ctx.fillText(label, x, height - 8);
    }
  }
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
    onPassesLoaded,
  } = options;

  const sceneCtx = sceneCanvas.getContext('2d');
  const abortController = new AbortController();
  const { signal } = abortController;

  const skyDome = createSkyDomeRenderer(skyCanvas, signal);

  // Reduced motion preference
  const motionQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
  let prefersReducedMotion = motionQuery?.matches ?? false;

  // Viewport sizing
  let metrics: ViewportMetrics = {
    width: Math.max(1, sceneCanvas.clientWidth || 800),
    height: Math.max(1, sceneCanvas.clientHeight || 420),
    dpr: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1,
    horizonY: Math.round((sceneCanvas.clientHeight || 420) * HORIZON_RATIO),
  };

  const syncCanvasDimensions = () => {
    const rect = sceneCanvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || sceneCanvas.clientWidth || 800));
    const h = Math.max(1, Math.round(rect.height || sceneCanvas.clientHeight || 420));
    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;

    metrics = {
      width: w,
      height: h,
      dpr,
      horizonY: Math.round(h * HORIZON_RATIO),
    };

    const backingW = Math.round(w * dpr);
    const backingH = Math.round(h * dpr);
    if (skyCanvas.width !== backingW || skyCanvas.height !== backingH) {
      skyCanvas.width = backingW;
      skyCanvas.height = backingH;
    }
    if (sceneCanvas.width !== backingW || sceneCanvas.height !== backingH) {
      sceneCanvas.width = backingW;
      sceneCanvas.height = backingH;
    }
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

  let filterMode: SatelliteFilterMode = 'all';
  let catalog: readonly OrbitalElement[] = FALLBACK_SATELLITES;
  let focusedPass: VisiblePass | null = null;
  let passes: VisiblePass[] = findUpcomingVisiblePasses(
    catalog,
    currentDate,
    BRECKENRIDGE_LAT,
    BRECKENRIDGE_LON,
    { hoursAhead: 24, minPeakAlt: 10, maxPasses: 24, includeDaylightIss: true }
  );

  // Cached astronomical & track data
  let lastStarDateMs = -Infinity;
  let cachedStars: ProjectedStar[] = [];
  let cachedConstellations: ProjectedConstellation[] = [];

  let lastTrackDateMs = -Infinity;
  let lastTrackFilter: SatelliteFilterMode | null = null;
  let activeTracks: SatelliteTrack[] = [];
  let screenBeacons: ScreenBeacon[] = [];

  // Pointer hover state
  let pointerX: number | null = null;
  let pointerY: number | null = null;
  let hoveredSat: SkyWindow360State['hoveredSat'] = null;

  // State emission deduplication
  let lastNotifiedAz = -999;
  let lastNotifiedCompass = '';
  let lastNotifiedSatCount = -1;
  let lastNotifiedHoverName: string | null = null;
  let lastNotifiedHoverAlt = -999;

  const emitStateIfChanged = (force = false) => {
    if (!onStateChange) return;
    const roundedAz = wrap360(Number(viewAzimuth.toFixed(1)));
    const label = compassFromAzimuth(roundedAz);
    const satCount = activeTracks.length;
    const hoverName = hoveredSat?.name ?? null;
    const hoverAlt = hoveredSat ? Math.round(hoveredSat.altitude) : -999;

    const changed =
      force ||
      Math.abs(wrap180(roundedAz - lastNotifiedAz)) >= 0.1 ||
      label !== lastNotifiedCompass ||
      satCount !== lastNotifiedSatCount ||
      hoverName !== lastNotifiedHoverName ||
      hoverAlt !== lastNotifiedHoverAlt;

    if (!changed) return;

    lastNotifiedAz = roundedAz;
    lastNotifiedCompass = label;
    lastNotifiedSatCount = satCount;
    lastNotifiedHoverName = hoverName;
    lastNotifiedHoverAlt = hoverAlt;

    onStateChange({
      viewAzimuth: roundedAz,
      compassLabel: label,
      activeSatCount: satCount,
      hoveredSat: hoveredSat ? { ...hoveredSat } : null,
    });
  };

  const refreshTracks = (force = false) => {
    const nowMs = currentDate.valueOf();
    if (!force && lastTrackFilter === filterMode && Math.abs(nowMs - lastTrackDateMs) < 500) {
      return;
    }
    lastTrackDateMs = nowMs;
    lastTrackFilter = filterMode;
    activeTracks = getActiveSatelliteTracks(
      catalog,
      currentDate,
      BRECKENRIDGE_LAT,
      BRECKENRIDGE_LON,
      { issOnly: filterMode === 'iss', windowMinutes: 6, stepSeconds: 15 }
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

  const updateHoverHitTest = () => {
    if (pointerX === null || pointerY === null || isDragging) {
      if (hoveredSat !== null) {
        hoveredSat = null;
        emitStateIfChanged();
      }
      return;
    }

    let best: ScreenBeacon | null = null;
    let bestDist = SAT_HIT_RADIUS_PX;
    for (const b of screenBeacons) {
      const d = Math.hypot(b.x - pointerX, b.y - pointerY);
      if (d <= bestDist) {
        bestDist = d;
        best = b;
      }
    }

    if (best) {
      const nextHover = {
        name: best.track.label,
        category: best.track.category,
        altitude: Math.round(best.track.current.alt * 10) / 10,
        azimuth: Math.round(best.track.current.az * 10) / 10,
        rangeKm: Math.round(best.track.current.rangeKm),
        sunlit: best.track.current.sunlit,
      };
      if (
        !hoveredSat ||
        hoveredSat.name !== nextHover.name ||
        Math.abs(hoveredSat.altitude - nextHover.altitude) > 0.2
      ) {
        hoveredSat = nextHover;
        sceneCanvas.style.cursor = 'pointer';
        emitStateIfChanged();
      }
    } else if (hoveredSat !== null) {
      hoveredSat = null;
      sceneCanvas.style.cursor = 'grab';
      emitStateIfChanged();
    }
  };

  // Load live satellite catalog asynchronously
  let destroyed = false;
  void loadSatelliteCatalog().then((catState) => {
    if (destroyed) return;
    catalog = catState.satellites;
    passes = findUpcomingVisiblePasses(
      catalog,
      currentDate,
      BRECKENRIDGE_LAT,
      BRECKENRIDGE_LON,
      { hoursAhead: 24, minPeakAlt: 10, maxPasses: 24, includeDaylightIss: true }
    );
    refreshTracks(true);
    onPassesLoaded?.(passes, catState.source);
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
    }

    // Programmatic smooth pan tween
    if (targetAzimuth !== null) {
      const diff = wrap180(targetAzimuth - viewAzimuth);
      if (prefersReducedMotion || Math.abs(diff) < 0.08) {
        viewAzimuth = wrap360(targetAzimuth);
        targetAzimuth = null;
      } else {
        viewAzimuth = wrap360(viewAzimuth + diff * Math.min(1, dt * 8.5));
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
      // Keep date fresh if caller isn't pushing every frame
      const now = Date.now();
      if (Math.abs(now - currentDate.valueOf()) > 2000 && Math.abs(now - currentDate.valueOf()) < 60_000) {
        currentDate = new Date(now);
      }
    }

    const lighting = computeSkyLighting(currentDate, currentSolar);
    const lstRad = gmstRadians(currentDate) + BRECKENRIDGE_LON * (Math.PI / 180);

    // Layer 1: WebGL2 / Fallback Sky Dome
    skyDome.render(metrics, viewAzimuth, lighting, animTime, lstRad);

    // Layer 2: Scene Canvas
    if (sceneCtx) {
      sceneCtx.save();
      sceneCtx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);
      sceneCtx.clearRect(0, 0, metrics.width, metrics.height);

      const starAlpha = smoothstep(3, -10, lighting.sunAlt);
      if (starAlpha > 0.01) {
        refreshStars();
        drawStarsAndConstellations(
          sceneCtx,
          metrics,
          viewAzimuth,
          starAlpha,
          animTime,
          cachedStars,
          cachedConstellations
        );
      }

      drawSunAndCrepuscularRays(sceneCtx, metrics, viewAzimuth, lighting);
      drawMoon(sceneCtx, metrics, viewAzimuth, currentDate, lighting);

      refreshTracks();
      screenBeacons = drawSatellites(
        sceneCtx,
        metrics,
        viewAzimuth,
        activeTracks,
        focusedPass,
        hoveredSat?.name ?? null,
        animTime
      );

      drawFourPlaneBreckenridgeLandscape(sceneCtx, metrics, viewAzimuth, lighting, animTime);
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
      isDragging;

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

  sceneCanvas.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      isDragging = true;
      targetAzimuth = null;
      velocityDegPerSec = 0;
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
    isDragging = false;
    sceneCanvas.style.cursor = hoveredSat ? 'pointer' : 'grab';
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
    scheduleFrame();
  };

  sceneCanvas.addEventListener('pointerup', endDrag, { signal });
  sceneCanvas.addEventListener('pointercancel', endDrag, { signal });
  sceneCanvas.addEventListener(
    'pointerleave',
    () => {
      pointerX = null;
      pointerY = null;
      if (!isDragging && hoveredSat !== null) {
        hoveredSat = null;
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

  // Initial synchronous render & state notification
  refreshTracks(true);
  emitStateIfChanged(true);
  scheduleFrame();

  return {
    setSolarContext(date: Date, solar: SolarState, isLiveOrPreview: boolean): void {
      currentDate = new Date(date.valueOf());
      currentSolar = solar;
      isLiveMode = isLiveOrPreview;
      refreshStars();
      refreshTracks();
      needsStaticRedraw = true;
      emitStateIfChanged();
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

    setSatelliteFilter(mode: SatelliteFilterMode): void {
      if (filterMode === mode) return;
      filterMode = mode;
      refreshTracks(true);
      needsStaticRedraw = true;
      emitStateIfChanged(true);
      scheduleFrame();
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

    getViewAzimuth(): number {
      return wrap360(viewAzimuth);
    },

    getPasses(): VisiblePass[] {
      return passes.slice();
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
      screenBeacons = [];
      activeTracks = [];
    },
  };
}
