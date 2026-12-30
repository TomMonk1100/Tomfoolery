import { CloudDrift } from './cloud-drift';
import type { Painting } from './windows';
/**
 * Single-Context WebGL2 World Renderer (v2) for the Breckenridge Sky Window.
 *
 * Architecture:
 * - Pass 1: Cached 256×128 Hillaire-inspired Sky-View LUT (float16 FBO when supported,
 *           automatic RGBM RGBA8 packed fallback otherwise). Rebuilt only on meaningful
 *           solar/weather changes.
 * - Pass 2: Cached 512×512 zenith-centered hemispherical paraboloid Cloud Map
 *           (high cirrus + Beer-Lambert cumulus + horizon mist). Zero zenith
 *           pinching, zero 0°/360° seam, 100% camera-rotation invariant, updated 6–10 Hz.
 * - Pass 3: Main linear-light world pass (sky LUT, sharp solar disk + Mie corona,
 *           Sun-tangent-oriented Moon with earthshine/maria, subtle Bortle-3 Milky Way
 *           with J2000 precession, instanced screen-round Hipparcos stars occluded by clouds,
 *           clouds composited OVER stars/Moon/Sun, derivative-safe mipmapped art atlas +
 *           data mask [R=emissive, G=water, B=normalX, A=wetness], seamless -89° nadir apron,
 *           and restrained wind-slanted rain).
 * - Single ACES-inspired filmic tone map + linear->sRGB + static IGN dither at final output.
 *
 * Zero GLSL ES 3.00 UB (no reversed smoothstep, no negative pow).
 * Zero `glCanvas.getContext('2d')` trap on context loss.
 */

import { GLSL_CAMERA_AND_MATH } from './glsl-camera';
import type { RectilinearCamera } from './camera-v2';
import type { ResolvedSkyWeather, SkyLighting } from './types';
import type { ProjectedStar } from '../../sky/stars';

export interface PanoramaAtlasSpec {
  /** Minimum azimuth (degrees, 0..360) covered by the atlas (0 for full 360°). */
  azMinDeg: number;
  /** Total azimuth span covered by the atlas (360 for full wrap). */
  azSpanDeg: number;
  /** True when left edge wraps seamlessly into right edge (360°). */
  wraps360: boolean;
  /** Top altitude of atlas image (degrees, positive up). */
  topAltDeg: number;
  /** Bottom altitude of atlas image (degrees, negative down). */
  bottomAltDeg: number;
  /** Optional custom width/height overrides. */
  widthPx: number;
  heightPx: number;
}

export interface SkyRenderFrameState {
  viewId?: import('./landmarks').SceneViewId;
  camera: RectilinearCamera;
  lighting: SkyLighting;
  weather: ResolvedSkyWeather;
  /** Sun altitude/azimuth already in lighting; LST radians for Milky Way precession. */
  lstRad: number;
  /** Years since J2000.0 for gentle equatorial precession (~0.36° at 2026). */
  yearsSinceJ2000: number;
  latRad: number;
  /** Monotonic animation time (seconds) for water ripples & rain. */
  animTimeSec: number;
  /** Wind-scaled cloud evolution time (seconds). */
  cloudTimeSec: number;
  /** Extra distance blown, in the same seconds. Runs backwards too. */
  cloudShift?: number;
  /** Soft distant storm cloud brightening (0..1, no harsh strobe). */
  stormGlow: number;
  stormGlowAzDeg: number;
  /** Optional override for town skyglow azimuth (default 274.5° West Courthouse/Town). */
  townGlowAzDeg?: number;
  /** Stars from catalog (`projectStarCatalog`), rendered as round instanced quads. */
  stars: readonly ProjectedStar[];
  prefersReducedMotion: boolean;
  /** Debug toggle: render raw unlit matte panorama against solid background color (no sky/haze/lighting). */
  rawMatteBg?: readonly [number, number, number] | null;
  /** Disable atmospheric lighting/haze/emissive for clean art review. */
  unlitArtOnly?: boolean;
  /** Override night window warm-up multiplier (0..1). Defaults to smooth dusk curve. */
  emissiveLevel?: number;
  neonPower?: number;
  /** Where the landscape sits on the stage right now. */
  painting: Painting;
  /** Adaptive quality tier used to size and throttle the cloud map FBO. */
  resolvedQuality?: import('./scheduler').ResolvedQuality;
}

type AtlasSource = HTMLImageElement | HTMLCanvasElement | ImageBitmap;

export interface SkyWorldRenderer {
  /** Uploads a landscape ahead of time, so showing it later costs nothing. */
  prepareAtlas(id: string, albedo: AtlasSource, mask: AtlasSource | null, spec: PanoramaAtlasSpec): void;
  /** Shows a landscape, uploading it first if it is new. */
  setAtlasImages(id: string, albedo: AtlasSource, mask: AtlasSource | null, spec: PanoramaAtlasSpec): boolean;
  render(state: SkyRenderFrameState): boolean;
  isContextLost(): boolean;
  getDiagnostics(): {
    floatLutSupported: boolean;
    lutRebuilds: number;
    cloudRebuilds: number;
    atlasUploaded: boolean;
    starCount: number;
    lastDrawMs: number;
  };
  destroy(): void;
}

const FULLSCREEN_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Pass 1: 256×128 Sky-View LUT (Hillaire-inspired Rayleigh + Ozone + Mie + Venus)
// ---------------------------------------------------------------------------
const SKY_LUT_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform float u_sunAltRad;
uniform float u_sunAzRad;
uniform float u_overcast;
uniform float u_cloudCover;
uniform float u_storm;
uniform float u_townGlowAzRad;
uniform int u_useRgbm;

const float PI = 3.14159265359;
const float FOUR_PI = 12.56637061436;

float sq(float x) { return x * x; }
float oneMinusSmoothstep(float a, float b, float x) { return 1.0 - smoothstep(a, b, x); }

float hgPhase(float cosTheta, float g) {
  float g2 = g * g;
  float denom = max(1.0 + g2 - 2.0 * g * cosTheta, 0.002);
  return (1.0 - g2) / (FOUR_PI * pow(denom, 1.5));
}

vec4 packRgbm(vec3 lin) {
  vec3 c = max(lin, vec3(0.0)) / 6.0;
  float m = max(max(c.r, c.g), max(c.b, 1e-6));
  m = clamp(ceil(m * 255.0) / 255.0, 1.0 / 255.0, 1.0);
  return vec4(clamp(c / m, 0.0, 1.0), m);
}

void main() {
  // Non-linear latitude packing gives 4× denser texels near the horizon (0°..20°)
  float s = v_uv.y * 2.0 - 1.0;
  float altNorm = sign(s) * s * s;
  float altRad = altNorm * (PI * 0.5);
  float altDeg = degrees(altRad);
  float relAzRad = (v_uv.x - 0.5) * 2.0 * PI;
  float azRad = u_sunAzRad + relAzRad;

  float ca = cos(altRad);
  vec3 dir = vec3(ca * sin(azRad), sin(altRad), ca * cos(azRad));
  vec3 sunDir = vec3(cos(u_sunAltRad) * sin(u_sunAzRad), sin(u_sunAltRad), cos(u_sunAltRad) * cos(u_sunAzRad));

  float sunAltDeg = degrees(u_sunAltRad);
  float altAbove = max(altDeg, 0.0);
  float altT = clamp(altAbove / 82.0, 0.0, 1.0);
  float horizAlign = cos(relAzRad);
  float sunward = smoothstep(-0.30, 1.0, horizAlign);
  float antiSun = oneMinusSmoothstep(-1.0, 0.12, horizAlign);
  float horizonBand = exp(-altAbove * 0.095);

  // Physically informed regime weights (linear HDR radiance units!)
  float dayW = smoothstep(-1.5, 22.0, sunAltDeg);
  float goldenUp = smoothstep(-6.0, 2.5, sunAltDeg);
  float goldenDown = oneMinusSmoothstep(6.5, 24.0, sunAltDeg);
  float goldenW = clamp(goldenUp * goldenDown * 1.35, 0.0, 1.0);
  float twiW = smoothstep(-13.5, -3.5, sunAltDeg) * oneMinusSmoothstep(-3.0, 6.0, sunAltDeg);
  float nightW = oneMinusSmoothstep(-10.5, 1.5, sunAltDeg);
  float totalW = dayW + goldenW + twiW + nightW + 1e-4;

  // 1. Midday West Texas clear cerulean sky (linear light!)
  vec3 dayZen = vec3(0.022, 0.132, 0.620);
  vec3 dayMid = vec3(0.068, 0.275, 0.745);
  vec3 dayHor = vec3(0.550, 0.755, 0.935);
  vec3 daySky = mix(dayMid, dayZen, pow(max(altT, 1e-5), 0.62));
  daySky = mix(daySky, dayHor, pow(max(1.0 - altT, 1e-5), 2.85));
  daySky += vec3(0.11, 0.09, 0.05) * horizonBand * (0.35 + 0.65 * sunward);

  // 2. Golden hour / sunset / dawn (terracotta -> amber -> deep cobalt -> Belt of Venus -> Earth shadow)
  vec3 goldZen = mix(vec3(0.025, 0.068, 0.285), vec3(0.014, 0.028, 0.155), antiSun * 0.72);
  vec3 goldSunMid = vec3(0.68, 0.21, 0.22);
  vec3 goldSunHor = vec3(1.52, 0.42, 0.09);
  vec3 goldAmberBand = vec3(1.12, 0.19, 0.05);
  vec3 goldAntiHor = vec3(0.068, 0.105, 0.265);
  vec3 venusPink = vec3(0.66, 0.24, 0.44);
  vec3 earthShadow = vec3(0.022, 0.044, 0.145);

  vec3 goldHor = mix(goldAntiHor, mix(goldAmberBand, goldSunHor, sunward), sunward);
  vec3 goldMid = mix(vec3(0.095, 0.155, 0.375), goldSunMid, sunward * 0.92);
  vec3 goldSky = mix(goldMid, goldZen, smoothstep(0.05, 0.72, altT));
  goldSky = mix(goldSky, goldHor, pow(max(1.0 - altT, 1e-5), 2.45));

  float venusArch = exp(-sq((altAbove - 7.8) / 5.6)) * antiSun;
  goldSky = mix(goldSky, venusPink, venusArch * 0.56);
  float shadowWedge = oneMinusSmoothstep(0.0, 5.4, altAbove) * antiSun;
  goldSky = mix(goldSky, earthShadow, shadowWedge * 0.48);

  // 3. Blue hour / civil-nautical twilight bridge
  vec3 twiZen = vec3(0.011, 0.026, 0.092);
  vec3 twiHor = mix(vec3(0.032, 0.062, 0.165), vec3(0.58, 0.165, 0.072), pow(max(sunward, 1e-5), 2.1));
  vec3 twiSky = mix(twiHor, twiZen, smoothstep(0.0, 0.65, altT));
  twiSky = mix(twiSky, venusPink * 0.46, venusArch * 0.30);
  twiSky = mix(twiSky, earthShadow * 0.72, shadowWedge * 0.32);

  // 4. Bortle-3 Texas midnight (subtle warm town dome strictly toward West 274.5°!)
  vec3 nightZen = vec3(0.0022, 0.0046, 0.0135);
  vec3 nightHor = vec3(0.0085, 0.0165, 0.0390);
  vec3 nightSky = mix(nightHor, nightZen, smoothstep(0.0, 0.60, altT));
  float westAlign = max(cos(azRad - u_townGlowAzRad), 0.0);
  float townGlow = pow(max(westAlign, 1e-5), 5.0) * exp(-altAbove * 0.17);
  nightSky += vec3(0.055, 0.029, 0.011) * townGlow * 0.75;

  vec3 sky = (daySky * dayW + goldSky * goldenW + twiSky * twiW + nightSky * nightW) / totalW;

  // Soft Mie broad atmospheric haze (sharp solar disk/corona is added analytically in Pass 3!)
  float cosSun = dot(dir, sunDir);
  float sunVis = smoothstep(-6.0, 4.0, sunAltDeg) * (1.0 - u_overcast * 0.78) * (1.0 - smoothstep(0.45, 1.0, u_cloudCover) * 0.55);
  float broadMie = hgPhase(cosSun, 0.72) * 0.22;
  vec3 mieCol = mix(vec3(1.15, 0.38, 0.10), vec3(0.95, 0.86, 0.70), dayW);
  sky += mieCol * broadMie * sunVis * (0.30 + 0.70 * goldenW + 0.16 * dayW);

  // Overcast & rain wash (muted cool slate-pearl — gorgeous in West Texas rain!)
  if (u_overcast > 0.005 || u_storm > 0.005) {
    float ocAmt = clamp(u_overcast * 0.78 + u_storm * 0.35, 0.0, 0.94);
    vec3 ocDay = mix(vec3(0.46, 0.50, 0.56), vec3(0.20, 0.24, 0.30), u_storm);
    vec3 ocGold = mix(vec3(0.24, 0.19, 0.22), vec3(0.11, 0.12, 0.16), u_storm);
    vec3 ocNight = vec3(0.007, 0.011, 0.022);
    vec3 ocCol = (ocDay * dayW + ocGold * (goldenW + twiW * 0.75) + ocNight * nightW) / totalW;
    ocCol *= mix(0.88, 1.10, smoothstep(-0.2, 0.8, altT));
    sky = mix(sky, ocCol, ocAmt);
  }

  // Softly darken below horizon for LUT continuity
  if (altDeg < 0.0) {
    float sub = oneMinusSmoothstep(-25.0, 0.0, altDeg);
    sky *= mix(1.0, 0.28, sub);
  }

  fragColor = u_useRgbm == 1 ? packRgbm(sky) : vec4(max(sky, vec3(0.0)), 1.0);
}
`;

// ---------------------------------------------------------------------------
// Pass 2: 512×512 Hemispherical Paraboloid Cloud Map (Zero Pinch, World-Locked)
// ---------------------------------------------------------------------------
const CLOUD_MAP_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_cloudTravel;
uniform vec2 u_windDir;
uniform float u_cloudCover;
uniform float u_overcast;
uniform float u_storm;
uniform float u_sunAltRad;
uniform float u_sunAzRad;
uniform float u_moonAltRad;
uniform float u_moonAzRad;
uniform float u_moonFrac;
uniform int u_cloudSqrtPack;

const float FOUR_PI = 12.56637061436;

float sq(float x) { return x * x; }
float oneMinusSmoothstep(float a, float b, float x) { return 1.0 - smoothstep(a, b, x); }

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm5(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    v += amp * noise2(p);
    p = rot * p * 2.02 + vec2(17.1, 31.7);
    amp *= 0.5;
  }
  return v;
}

float hgPhase(float cosTheta, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (FOUR_PI * pow(max(1.0 + g2 - 2.0 * g * cosTheta, 0.002), 1.5));
}

void main() {
  // Inverse zenith-centered paraboloid mapping: p in [-1,1]^2 => hemisphere ray (y >= 0)
  vec2 p = v_uv * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.04) {
    fragColor = vec4(0.0);
    return;
  }
  float denom = max(1.0 + r2, 1.0);
  vec3 viewDir = normalize(vec3(2.0 * p.x / denom, (1.0 - r2) / denom, 2.0 * p.y / denom));
  float altDeg = degrees(asin(clamp(viewDir.y, -1.0, 1.0)));

  vec3 sunDir = vec3(cos(u_sunAltRad) * sin(u_sunAzRad), sin(u_sunAltRad), cos(u_sunAltRad) * cos(u_sunAzRad));
  vec3 moonDir = vec3(cos(u_moonAltRad) * sin(u_moonAzRad), sin(u_moonAltRad), cos(u_moonAltRad) * cos(u_moonAzRad));
  float cosSun = dot(viewDir, sunDir);
  float cosMoon = dot(viewDir, moonDir);

  float sunAltDeg = degrees(u_sunAltRad);
  float dayW = smoothstep(-1.5, 22.0, sunAltDeg);
  float goldenUp = smoothstep(-6.0, 2.5, sunAltDeg);
  float goldenDown = oneMinusSmoothstep(6.5, 24.0, sunAltDeg);
  float goldenW = clamp(goldenUp * goldenDown * 1.35, 0.0, 1.0);
  float twiW = smoothstep(-13.5, -3.5, sunAltDeg) * oneMinusSmoothstep(-3.0, 6.0, sunAltDeg);
  float nightW = oneMinusSmoothstep(-10.5, 1.5, sunAltDeg);
  float totalW = dayW + goldenW + twiW + nightW + 1e-4;

  // Flat sky plane projection with finite horizon clamp so clouds recede naturally toward horizon
  vec2 plane = viewDir.xz / (max(viewDir.y, 0.045) + 0.19);
  vec2 drift = u_cloudTravel * 0.015;
  float cover = clamp(u_cloudCover + u_storm * 0.28, 0.0, 1.0);
  float covOp = smoothstep(0.02, 0.20, cover) * mix(0.48, 1.0, cover);

  // Rotate cirrus streaks smoothly with upper-level flow rather than locking East-West.
  mat2 ciRot = mat2(u_windDir.x, -u_windDir.y, u_windDir.y, u_windDir.x);
  vec2 ciBase = (ciRot * plane) * vec2(0.58, 2.05);
  vec2 ciDrift = -(ciRot * u_cloudTravel) * vec2(0.014, 0.042);
  float ciWarp = fbm5(ciBase * 0.9 + ciDrift * 0.5);
  float ciRaw = fbm5(ciBase * 1.65 + vec2(ciWarp * 0.65, -ciWarp * 0.35) + ciDrift);
  float ciFade = smoothstep(1.8, 14.0, altDeg);
  float ciWhisper = (1.0 - nightW * 0.80) * 0.26 * (1.0 - u_overcast * 0.6);
  float ciAlpha = smoothstep(mix(0.57, 0.32, cover), mix(0.84, 0.64, cover), ciRaw)
    * ciFade * 0.52 * max(covOp, ciWhisper);

  // Layer B: Sculpted West Texas cumulus with billow upper octaves & multi-layer sun march
  float c1 = fbm5(plane * 0.95 - drift);
  float c2Raw = fbm5(plane * 2.10 - drift * 1.25 + vec2(5.2, 1.9));
  float c2 = mix(c2Raw, 1.0 - abs(2.0 * c2Raw - 1.0), 0.28);
  float c3 = fbm5(plane * 4.25 - drift * 1.6 + vec2(11.4, 3.7));
  float densRaw = c1 * 0.56 + c2 * 0.31 + c3 * 0.13;
  // Let overcast and storm decks reach all the way down near the Texas horizon.
  float horFade = smoothstep(0.15, mix(5.5, 2.4, clamp(u_overcast + u_storm * 0.5, 0.0, 1.0)), altDeg);

  float loT = mix(0.62, 0.20, cover);
  float hiT = mix(0.82, 0.54, cover);
  float dens = smoothstep(loT, hiT, densRaw) * covOp;
  float optDepth = dens * mix(1.4, 3.3, cover + u_storm * 0.4);
  float cumAlpha = (1.0 - exp(-optDepth * 1.6)) * horFade * 0.96;

  vec2 sunHoriz = normalize(sunDir.xz + vec2(1e-5, 2e-5));
  float c1Sun = fbm5((plane + sunHoriz * 0.11) * 0.95 - drift);
  float c2SunRaw = fbm5((plane + sunHoriz * 0.065) * 2.10 - drift * 1.25 + vec2(5.2, 1.9));
  float c2Sun = mix(c2SunRaw, 1.0 - abs(2.0 * c2SunRaw - 1.0), 0.28);
  float densSun = c1Sun * 0.56 + c2Sun * 0.31 + c3 * 0.13;
  float sunOpt = max(densSun - loT, 0.0) * 3.5;
  float beerLit = exp(-sunOpt * 1.15);
  float rimLit = clamp((densRaw - densSun) * 4.8 + 0.52, 0.0, 1.0);
  float topHi = smoothstep(0.46, 0.78, densRaw) * smoothstep(2.0, 28.0, altDeg);

  float hgDual = hgPhase(cosSun, 0.72) * 0.48 + hgPhase(cosSun, -0.22) * 0.52;
  float silver = clamp(hgDual * 0.36, 0.0, 1.35) * (1.0 - dens * 0.55) * smoothstep(-5.0, 6.0, sunAltDeg) * (1.0 - u_overcast * 0.65);
  float moonVis = smoothstep(-2.0, 8.0, degrees(u_moonAltRad)) * nightW * (0.25 + 0.75 * u_moonFrac);
  float moonSilver = clamp(hgPhase(cosMoon, 0.76) * 0.18, 0.0, 0.65) * moonVis * (1.0 - dens * 0.5);

  // Linear-light cloud palettes matching the Sky-View LUT!
  vec3 dayBase = vec3(0.40, 0.46, 0.56);
  vec3 dayRim = vec3(1.18, 1.12, 1.02);
  vec3 goldBase = vec3(0.18, 0.10, 0.18);
  vec3 goldCoral = vec3(1.25, 0.36, 0.14);
  vec3 goldRim = vec3(1.85, 0.78, 0.24);
  vec3 nightBase = vec3(0.0055, 0.0095, 0.020);
  vec3 nightRim = vec3(0.032, 0.048, 0.088);

  vec3 gLit = mix(goldCoral, goldRim, clamp(rimLit * 0.72 + silver * 0.55, 0.0, 1.0));
  vec3 cBase = (dayBase * dayW + goldBase * (goldenW + twiW * 0.75) + nightBase * nightW) / totalW;
  vec3 cRim = (dayRim * dayW + gLit * (goldenW + twiW * 0.75) + nightRim * nightW) / totalW;

  if (u_storm > 0.01) {
    vec3 sBase = mix(vec3(0.065, 0.078, 0.108), vec3(0.003, 0.006, 0.014), nightW);
    vec3 sRim = mix(vec3(0.19, 0.22, 0.28), vec3(0.018, 0.024, 0.040), nightW);
    cBase = mix(cBase, sBase, u_storm * 0.85);
    cRim = mix(cRim, sRim, u_storm * 0.80);
  }

  float nightScale = mix(1.0, 0.34 + 0.48 * u_moonFrac + u_storm * 0.22, nightW);

  // Layer C: Soft composite cirrus over background, then cumulus over cirrus
  vec3 ciCol = mix(cBase, cRim, 0.86) * nightScale;
  float ciA = ciAlpha * 0.82;

  float litF = clamp(rimLit * 0.62 * beerLit + topHi * 0.28 + silver * 0.55 + moonSilver * 0.42, 0.0, 1.0);
  vec3 cumCol = mix(cBase, cRim, litF);
  cumCol += mix(vec3(1.2, 0.58, 0.20), vec3(1.1, 1.0, 0.86), dayW) * silver * 0.22;
  cumCol += vec3(0.06, 0.085, 0.145) * moonSilver * 0.25;
  cumCol *= nightScale;

  // Porter-Duff premultiplied composite (cumulus over cirrus)
  vec3 premul = cumCol * cumAlpha + ciCol * ciA * (1.0 - cumAlpha);
  float totalA = cumAlpha + ciA * (1.0 - cumAlpha);

  // Store linear RGB compressed via gentle Reinhard scale; perceptual sqrt() when packed in RGBA8!
  vec3 encoded = clamp(premul / (1.0 + max(premul, vec3(0.0))), 0.0, 1.0);
  if (u_cloudSqrtPack == 1) encoded = sqrt(encoded);
  fragColor = vec4(encoded, clamp(totalA, 0.0, 1.0));
}
`;

// ---------------------------------------------------------------------------
// Pass 3A: Sky LUT + Sun + Moon + Milky Way (behind instanced stars & clouds!)
// ---------------------------------------------------------------------------
const WORLD_SKY_FRAG = `#version 300 es
precision highp float;
out vec4 fragColor;

${GLSL_CAMERA_AND_MATH}

uniform sampler2D u_skyLut;
uniform int u_useRgbm;
uniform float u_sunAltRad;
uniform float u_sunAzRad;
uniform float u_moonAltRad;
uniform float u_moonAzRad;
uniform float u_moonFrac;
uniform float u_cloudCover;
uniform float u_overcast;
uniform float u_storm;
uniform float u_lstRad;
uniform float u_latRad;
uniform float u_precessRad;
uniform int u_unlitMode;
uniform vec3 u_rawMatteBg;
uniform float u_hdrGain;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float fbm4(vec2 p) {
  float v = 0.0, amp = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += amp * noise2(p);
    p = rot * p * 2.03 + vec2(11.3, 27.9);
    amp *= 0.5;
  }
  return v;
}

vec3 sampleSkyLut(vec3 dir) {
  float az = length(dir.xz) < 1e-5 ? 0.0 : atan(dir.x, dir.z);
  float relAz = mod(az - u_sunAzRad + PI, TWO_PI) - PI;
  float u = relAz / TWO_PI + 0.5;
  float altNorm = clamp(asin(clamp(dir.y, -1.0, 1.0)) / (PI * 0.5), -1.0, 1.0);
  float s = sign(altNorm) * sqrt(abs(altNorm));
  float v = clamp(s * 0.5 + 0.5, 0.0, 1.0);
  vec4 t = texture(u_skyLut, vec2(u, v));
  return u_useRgbm == 1 ? t.rgb * t.a * 6.0 : t.rgb;
}

vec3 horizonToEquatorial(vec3 hDir) {
  float sp = sin(u_latRad), cp = cos(u_latRad);
  float uH = cp * hDir.y - sp * hDir.z;
  float vH = -hDir.x;
  float wH = sp * hDir.y + cp * hDir.z;
  // Convert of-date horizon coordinates back to J2000 galactic epoch (subtract RA precession).
  float cl = cos(u_lstRad - u_precessRad);
  float sl = sin(u_lstRad - u_precessRad);
  return normalize(vec3(cl * uH + sl * vH, sl * uH - cl * vH, wH));
}

void main() {
  if (u_unlitMode == 1) {
    fragColor = vec4(srgbToLinear(u_rawMatteBg), 1.0);
    return;
  }

  vec3 ray = fragToWorldRay(gl_FragCoord.xy);
  float altDeg = degrees(asin(clamp(ray.y, -1.0, 1.0)));
  vec3 sky = sampleSkyLut(ray);

  float sunAltDeg = degrees(u_sunAltRad);
  float nightW = oneMinusSmoothstep(-10.5, 1.0, sunAltDeg);
  float dayW = smoothstep(-1.5, 22.0, sunAltDeg);

  // Subtle authentic Bortle-3 J2000 Milky Way + faint equatorial background star dust!
  float mwCloudAtten = oneMinusSmoothstep(0.28, 0.90, u_cloudCover) * (1.0 - u_overcast * 0.85);
  float moonGlareAtten = 1.0 - smoothstep(-2.0, 15.0, degrees(u_moonAltRad)) * u_moonFrac * 0.50;
  if (nightW > 0.02 && altDeg > 1.5 && mwCloudAtten > 0.02) {
    vec3 eq = horizonToEquatorial(ray);
    const vec3 galNorth = vec3(-0.86760, -0.19808, 0.45598);
    const vec3 galCenter = vec3(-0.05488, -0.87344, -0.48384);
    const vec3 galEast = vec3(0.49411, -0.44483, 0.74698);

    float galB = asin(clamp(dot(eq, galNorth), -1.0, 1.0));
    float galL = atan(dot(eq, galEast), dot(eq, galCenter) + 1e-6);

    float band = exp(-sq(galB / 0.36)) * smoothstep(2.0, 22.0, altDeg);
    float bulge = exp(-sq(galL / 0.68)) * exp(-sq(galB / 0.44));
    float m1 = fbm4(vec2(cos(galL) * 2.8 + sin(galL) * 1.4, galB * 7.2) + vec2(2.1, 3.7));
    float m2 = fbm4(vec2(sin(galL) * 5.8, galB * 13.0) + vec2(-1.3, 2.8));

    float riftStr = smoothstep(-0.65, 0.15, galL) * oneMinusSmoothstep(1.30, 2.25, galL);
    float riftOff = 0.032 * (m1 - 0.5) + 0.015 * sin(galL * 3.0);
    float rift = 1.0 - (0.24 + 0.22 * riftStr) * exp(-sq((galB - riftOff) / 0.115));

    // Authentic delicate Bortle-3 star-cloud tones (soft diffused dust, never sharp ribbon!)
    vec3 mwOuter = vec3(0.014, 0.020, 0.038);
    vec3 mwCore = vec3(0.038, 0.033, 0.040);
    vec3 mwCol = mix(mwOuter, mwCore, clamp(m1 * 0.62 + bulge * 0.65, 0.0, 1.0));
    float profile = band * (0.32 + 0.72 * m1 + 0.25 * m2) + bulge * 0.28 * smoothstep(2.0, 18.0, altDeg);
    sky += mwCol * 1.9 * profile * rift * nightW * mwCloudAtten * moonGlareAtten;

    // Delicate faint background starfield (equatorial cube-sphere, strictly round dots, zero streaks!)
    vec3 ae = abs(eq);
    float fId = 0.0; vec2 fP = vec2(0.0); float maj = 1.0;
    if (ae.x >= ae.y && ae.x >= ae.z) { maj = max(ae.x, 1e-5); fId = eq.x >= 0.0 ? 0.0 : 1.0; fP = vec2(eq.z * (eq.x >= 0.0 ? -1.0 : 1.0), eq.y); }
    else if (ae.y >= ae.x && ae.y >= ae.z) { maj = max(ae.y, 1e-5); fId = eq.y >= 0.0 ? 2.0 : 3.0; fP = vec2(eq.x, eq.z * (eq.y >= 0.0 ? -1.0 : 1.0)); }
    else { maj = max(ae.z, 1e-5); fId = eq.z >= 0.0 ? 4.0 : 5.0; fP = vec2(eq.x * (eq.z >= 0.0 ? 1.0 : -1.0), eq.y); }
    vec2 eqUv = clamp((atan(fP, vec2(maj)) / (PI * 0.25)) * 0.5 + 0.5, 0.0, 0.9999);
    float cells = 115.0;
    vec2 cell = floor(eqUv * cells);
    vec2 cellF = fract(eqUv * cells);
    vec2 sc = cell + vec2(fId * 193.7, fId * 71.3);
    float seed = hash21(sc);
    if (seed > 0.79) {
      vec2 jit = vec2(hash21(sc + vec2(3.7, 11.2)), hash21(sc + vec2(17.9, 5.4))) * 0.6 + 0.2;
      float dPx = length(cellF - jit);
      float dotS = oneMinusSmoothstep(0.02, 0.11, dPx);
      float ext = smoothstep(2.0, 18.0, altDeg);
      float lumS = pow(max((seed - 0.79) / 0.21, 1e-5), 2.2) * (0.42 + 0.60 * band) * ext;
      vec3 tintS = mix(vec3(0.76, 0.86, 1.0), vec3(1.0, 0.90, 0.76), hash21(sc + vec2(29.1, 41.3)));
      sky += tintS * dotS * lumS * nightW * mwCloudAtten * 0.80;
    }
  }

  // Sharp analytic Solar Disk + tight Mie corona (chord-length angle avoids float32 acos collapse!)
  vec3 sunDir = normalize(vec3(cos(u_sunAltRad) * sin(u_sunAzRad), sin(u_sunAltRad), cos(u_sunAltRad) * cos(u_sunAzRad)));
  float sunVis = smoothstep(-1.2, 2.0, sunAltDeg) * (1.0 - u_overcast * 0.88);
  if (sunVis > 0.005) {
    float angS = 2.0 * asin(clamp(length(ray - sunDir) * 0.5, 0.0, 1.0));
    float disk = oneMinusSmoothstep(0.0056, 0.0086, angS);
    float corona = exp(-angS * 24.0) * 0.72 + exp(-angS * 6.8) * 0.22;
    vec3 diskCol = mix(vec3(11.5, 4.6, 1.35), vec3(7.0, 6.2, 4.8), dayW);
    vec3 coronaCol = mix(vec3(2.4, 0.86, 0.26), vec3(1.5, 1.3, 0.96), dayW);
    sky += (diskCol * disk + coronaCol * corona) * sunVis;
  }

  // Physically oriented Moon disk with subtle maria & earthshine (Sun-tangent projected!)
  vec3 moonDir = normalize(vec3(cos(u_moonAltRad) * sin(u_moonAzRad), sin(u_moonAltRad), cos(u_moonAltRad) * cos(u_moonAzRad)));
  float moonVis = smoothstep(-1.0, 2.5, degrees(u_moonAltRad)) * (1.0 - u_overcast * 0.82);
  if (moonVis > 0.005) {
    // Chord-length angular distance avoids float32 acos(1 - eps) precision collapse!
    float angM = 2.0 * asin(clamp(length(ray - moonDir) * 0.5, 0.0, 1.0));
    float moonRadiusRad = 0.0175; // gently enlarged (~2× real diameter) for pleasing legibility
    float haloOuter = moonRadiusRad * 5.2;
    // A broad wash around the real Moon, so the sky itself says where it is.
    sky += vec3(0.007, 0.013, 0.028) * (exp(-angM * 2.4) + 0.22) * u_moonFrac * u_moonFrac * nightW * moonVis;
    if (angM < haloOuter) {
      float haloFade = oneMinusSmoothstep(moonRadiusRad * 1.2, haloOuter, angM);
      float halo = exp(-angM * 36.0) * 0.22 * haloFade * (0.2 + 0.8 * u_moonFrac) * nightW;
      sky += vec3(0.22, 0.28, 0.42) * halo * moonVis;
    }
    if (angM < moonRadiusRad * 1.15) {
      // Build tangent plane centered on Moon direction, oriented toward actual Sun!
      vec3 mRef = abs(moonDir.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
      vec3 mRight = normalize(cross(mRef, moonDir));
      vec3 mUp = cross(moonDir, mRight);
      vec2 mp = vec2(dot(ray - moonDir, mRight), dot(ray - moonDir, mUp)) / moonRadiusRad;
      float r2 = dot(mp, mp);
      if (r2 <= 1.02) {
        float edge = oneMinusSmoothstep(0.90, 1.02, sqrt(max(r2, 0.0)));
        float mz = sqrt(max(0.0, 1.0 - r2));
        vec3 nSphere = normalize(mRight * mp.x + mUp * mp.y - moonDir * mz);
        vec3 toSun = normalize(sunDir);
        // Subtle procedural maria texture on sphere surface
        float maria = fbm4(mp * 2.6 + vec2(3.1, -1.7)) * 0.65 + fbm4(mp * 5.8 + vec2(-2.2, 4.3)) * 0.35;
        vec3 albedo = mix(vec3(0.58, 0.56, 0.52), vec3(0.96, 0.92, 0.84), smoothstep(0.30, 0.72, maria));
        float ndl = dot(nSphere, toSun);
        // Smooth physical terminator shading matching true Earth-Moon-Sun geometry.
        // In daylight, add sunlit lunar radiance over blue sky so the unlit limb never punches a dark gray hole.
        float litMask = smoothstep(-0.02, 0.14, ndl);
        vec3 earthshine = vec3(0.055, 0.072, 0.105) * nightW * (1.0 - litMask) * albedo;
        vec3 nightMoon = albedo * (litMask * 1.65) + earthshine;
        vec3 dayMoonAdd = albedo * litMask * 0.72 * (1.0 - nightW * 0.65);
        sky = mix(sky, nightMoon, edge * moonVis * nightW);
        sky += dayMoonAdd * edge * moonVis * (1.0 - nightW);
      }
    }
  }

  fragColor = vec4(max(sky, vec3(0.0)) * (u_unlitMode == 1 ? 1.0 : u_hdrGain), 1.0);
}
`;

// ---------------------------------------------------------------------------
// Pass 3B: Instanced Screen-Round Hipparcos Catalog Stars (occluded by clouds!)
// ---------------------------------------------------------------------------
const STAR_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad; // -1..+1
layout(location = 1) in vec3 a_dir;
layout(location = 2) in vec3 a_color;
layout(location = 3) in float a_mag;
layout(location = 4) in float a_seed;

${GLSL_CAMERA_AND_MATH}

uniform sampler2D u_cloudMap;
uniform float u_animTime;
uniform float u_starVisibility;
uniform float u_hdrGain;

out vec2 v_q;
out vec3 v_col;
out float v_alpha;

void main() {
  vec3 dir = normalize(a_dir);
  if (dir.y <= 0.015 || u_starVisibility <= 0.005) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec3 proj = projectWorldDirToCss(dir);
  if (proj.z <= 1e-4) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }

  // Cloud opacity occlusion directly from hemispherical cloud map!
  vec2 cloudUv = dir.xz / (dir.y + 1.0) * 0.5 + 0.5;
  float cloudA = texture(u_cloudMap, cloudUv).a;
  float cloudPass = clamp(1.0 - cloudA * 1.15, 0.0, 1.0);

  // Atmospheric extinction + low-altitude scintillation
  float altDeg = degrees(asin(clamp(dir.y, -1.0, 1.0)));
  float ext = smoothstep(1.5, 16.0, altDeg);
  float airmass = oneMinusSmoothstep(2.0, 28.0, altDeg);
  float twAmp = mix(0.06, 0.28, airmass);
  float tw = (1.0 - twAmp) + twAmp * sin(u_animTime * (1.2 + a_seed * 2.4) + a_seed * 62.83);

  float bright = clamp(pow(10.0, -0.34 * (a_mag - 0.8)), 0.14, 2.2);
  float radiusCss = clamp((1.80 - a_mag * 0.25) * clamp(u_cssSize.y / 720.0, 0.85, 1.35), 0.9, 3.2);
  float quadPx = radiusCss * 2.4;

  vec2 cssPos = proj.xy + a_quad * quadPx;
  vec2 ndc = vec2((cssPos.x / u_cssSize.x) * 2.0 - 1.0, 1.0 - (cssPos.y / u_cssSize.y) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
  v_q = a_quad;
  v_col = a_color * bright * tw * 1.35 * u_hdrGain;
  v_alpha = u_starVisibility * ext * cloudPass;
}
`;

const STAR_FRAG = `#version 300 es
precision highp float;
in vec2 v_q;
in vec3 v_col;
in float v_alpha;
out vec4 fragColor;
void main() {
  float r = length(v_q);
  if (r > 1.0 || v_alpha <= 0.004) discard;
  float core = 1.0 - smoothstep(0.0, 0.38, r);
  float halo = exp(-r * r * 6.5) * 0.38;
  fragColor = vec4(v_col * (core + halo) * v_alpha, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Pass 3C: Composite Hemispherical Cloud Map OVER Sky + Stars + Moon
// ---------------------------------------------------------------------------
const CLOUD_COMPOSITE_FRAG = `#version 300 es
precision highp float;
out vec4 fragColor;

${GLSL_CAMERA_AND_MATH}
uniform sampler2D u_cloudMap;
uniform int u_cloudSqrtPack;
uniform float u_hdrGain;
uniform float u_stormGlow;
uniform float u_stormGlowAzRad;

void main() {
  vec3 ray = fragToWorldRay(gl_FragCoord.xy);
  if (ray.y <= 0.002) {
    fragColor = vec4(0.0);
    return;
  }
  vec2 uv = ray.xz / (ray.y + 1.0) * 0.5 + 0.5;
  vec4 c = texture(u_cloudMap, uv);
  vec3 rawRgb = u_cloudSqrtPack == 1 ? (c.rgb * c.rgb) : c.rgb;
  // Decode Reinhard-packed linear cloud radiance
  vec3 premulLin = rawRgb / max(vec3(1.0) - rawRgb * 0.999, vec3(0.01));
  // Soft distant storm cloud brightening (never strobe, no 512x512 cloud FBM rebuild!)
  if (u_stormGlow > 0.005 && c.a > 0.001) {
    float viewAz = length(ray.xz) < 1e-5 ? 0.0 : atan(ray.x, ray.z);
    float altDeg = degrees(asin(clamp(ray.y, -1.0, 1.0)));
    float fAlign = pow(max(cos(viewAz - u_stormGlowAzRad), 1e-5), 3.0);
    float fAlt = smoothstep(2.0, 20.0, altDeg) * (1.0 - smoothstep(42.0, 78.0, altDeg));
    premulLin += vec3(0.28, 0.34, 0.48) * u_stormGlow * (0.25 + 0.75 * fAlign) * fAlt * c.a;
  }
  float horSoft = smoothstep(0.0, 0.035, ray.y);
  fragColor = vec4(premulLin * horSoft * u_hdrGain, c.a * horSoft);
}
`;

// ---------------------------------------------------------------------------
// Pass 4: Screen-space illustrated landscape, companion mask and water
// ---------------------------------------------------------------------------
const ATLAS_FRAG = `#version 300 es
precision highp float;
out vec4 fragColor;

${GLSL_CAMERA_AND_MATH}

uniform sampler2D u_atlas;
uniform vec4 u_painting;
uniform sampler2D u_mask;
uniform sampler2D u_skyLut;
uniform int u_useRgbm;
uniform int u_hasMask;
uniform int u_neonMaskEnabled;
uniform float u_landscapeOpacity;
uniform float u_hazeScale;

uniform float u_sunAltRad;
uniform float u_sunAzRad;
uniform float u_moonAltRad;
uniform float u_moonAzRad;
uniform float u_moonFrac;
uniform float u_overcast;
uniform float u_storm;
uniform float u_stormGlow;
uniform float u_stormGlowAzRad;
uniform float u_rainIntensity;
uniform float u_animTime;
uniform float u_cloudCover;
uniform vec2 u_cloudTravel;
uniform float u_emissiveLevel;
uniform float u_neonPower;
uniform int u_unlitMode;
uniform vec3 u_rawMatteBg;
uniform float u_hdrGain;

// Smooth, nonperiodic value noise for small water slopes and broad cloud shadows.
float surfaceHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float surfaceNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(surfaceHash(i), surfaceHash(i + vec2(1.0, 0.0)), f.x),
             mix(surfaceHash(i + vec2(0.0, 1.0)), surfaceHash(i + vec2(1.0)), f.x), f.y);
}

vec3 sampleSkyLutSimple(vec3 dir) {
  float az = length(dir.xz) < 1e-5 ? 0.0 : atan(dir.x, dir.z);
  float relAz = mod(az - u_sunAzRad + PI, TWO_PI) - PI;
  float u = relAz / TWO_PI + 0.5;
  float altNorm = clamp(asin(clamp(dir.y, -1.0, 1.0)) / (PI * 0.5), -1.0, 1.0);
  float s = sign(altNorm) * sqrt(abs(altNorm));
  float v = clamp(s * 0.5 + 0.5, 0.0, 1.0);
  vec4 t = texture(u_skyLut, vec2(u, v));
  return u_useRgbm == 1 ? t.rgb * t.a * 6.0 : t.rgb;
}

void main() {
  vec3 ray = fragToWorldRay(gl_FragCoord.xy);
  vec2 azAlt = rayToAzAltDeg(ray);
  float az = azAlt.x;
  float alt = azAlt.y;

  // Compute mipmap gradients unconditionally before any early return so Look up edge never hits non-uniform LOD UB.
  vec2 artUv = (fragToCssPx(gl_FragCoord.xy) - u_painting.xy) / u_painting.zw;
  vec2 ddx = dFdx(artUv);
  vec2 ddy = dFdy(artUv);
  if (u_landscapeOpacity <= 0.005 || artUv.x < 0.0 || artUv.x > 1.0 || artUv.y < 0.0 || artUv.y > 1.0) {
    fragColor = vec4(0.0);
    return;
  }
  vec4 tex = textureGrad(u_atlas, artUv, ddx, ddy);
  vec4 mask = u_hasMask == 1 ? textureGrad(u_mask, artUv, ddx, ddy) : vec4(0.0, 0.0, 0.5, 0.35);
  vec3 albedo = srgbToLinear(tex.rgb);

  if (tex.a < 0.008) {
    fragColor = vec4(0.0);
    return;
  }

  if (u_unlitMode == 1) {
    // Raw unlit review mode: show exact straight alpha composited over u_rawMatteBg!
    fragColor = vec4(albedo * tex.a, tex.a);
    return;
  }

  float emissiveMask = mask.r;
  float waterMask = mask.g;
  // Relaxed half-res B=0 spatial region gate (strictly below facade normal 78/255 = 0.306)
  // combined with full-res painted green-tube extraction for razor-sharp 1672x940 anti-aliased neon edges.
  float neonRegion = u_neonMaskEnabled == 1
    ? (1.0 - smoothstep(0.06, 0.26, mask.b)) * (1.0 - smoothstep(0.02, 0.08, waterMask))
    : 0.0;
  float atlasGreenTube = smoothstep(0.025, 0.12, tex.g - max(tex.r, tex.b * 0.82));
  float isNeon = neonRegion * atlasGreenTube;
  float normalBias = mix((mask.b - 0.5) * 2.0, 0.0, neonRegion);
  float porosity = mask.a;

  float sunAltDeg = degrees(u_sunAltRad);
  float dayW = smoothstep(-2.0, 22.0, sunAltDeg);
  float goldW = smoothstep(-6.0, 2.5, sunAltDeg) * oneMinusSmoothstep(6.5, 24.0, sunAltDeg);
  float twiW = smoothstep(-12.0, -3.0, sunAltDeg) * oneMinusSmoothstep(-2.5, 6.0, sunAltDeg);
  float nightW = oneMinusSmoothstep(-10.5, 2.0, sunAltDeg);
  float totalW = dayW + goldW + twiW + nightW + 1e-4;

  vec3 sunDir = vec3(cos(u_sunAltRad) * sin(u_sunAzRad), sin(u_sunAltRad), cos(u_sunAltRad) * cos(u_sunAzRad));
  vec3 moonDir = vec3(cos(u_moonAltRad) * sin(u_moonAzRad), sin(u_moonAltRad), cos(u_moonAltRad) * cos(u_moonAzRad));

  float sunHorizAlign = cos(radians(az) - u_sunAzRad);
  float sunSide = 0.5 + 0.5 * sunHorizAlign;
  // Planes facing toward sun azimuth catch warm raking light!
  float faceDot = clamp(0.5 + 0.45 * sin(u_sunAzRad - radians(az)) * normalBias, 0.15, 1.0);
  float moonHorizAlign = cos(radians(az) - u_moonAzRad);
  float moonVis = smoothstep(2.0, 15.0, degrees(u_moonAltRad)) * u_moonFrac;

  vec3 horCol = sampleSkyLutSimple(normalize(vec3(ray.x, 0.02, ray.z)));
  vec4 zt = texture(u_skyLut, vec2(0.5, 1.0));
  vec3 zenCol = u_useRgbm == 1 ? zt.rgb * zt.a * 6.0 : zt.rgb;

  // Linear-light physical ground illumination matched 1:1 to sky LUT!
  vec3 dayLight = mix(vec3(0.84, 0.89, 1.00), vec3(1.16, 1.08, 0.94), sunSide * 0.65 + faceDot * 0.35);
  vec3 goldLight = mix(vec3(0.28, 0.32, 0.54), vec3(1.42, 0.72, 0.32), pow(max(sunSide * 0.72 + faceDot * 0.28, 1e-5), 1.15));
  vec3 twiLight = mix(vec3(0.17, 0.25, 0.46), vec3(0.64, 0.38, 0.30), sunSide * 0.65);
  // Moonlight follows the real Moon: its height, its phase and which side it is on.
  // Without one, starlight alone still keeps the shapes.
  float moonK = smoothstep(-3.0, 22.0, degrees(u_moonAltRad)) * (0.10 + 0.90 * u_moonFrac) * (1.0 - u_overcast * 0.7);
  vec3 nightLight = vec3(0.050, 0.082, 0.165)
    + vec3(0.060, 0.090, 0.160) * moonK * (0.70 + 0.30 * (0.5 + 0.5 * moonHorizAlign));

  vec3 lightCol = (dayLight * dayW + goldLight * goldW + twiLight * twiW + nightLight * nightW) / totalW;

  // Painterly contrast compression under night & overcast so baked midday shadows soften naturally.
  float lum = dot(albedo, vec3(0.2126, 0.7152, 0.0722));
  float softContrast = clamp(nightW * 0.42 + twiW * 0.35 + u_overcast * 0.42, 0.0, 0.88);
  vec3 softAlbedo = pow(max(albedo, vec3(1e-4)), vec3(0.82)) * 0.92;
  albedo = mix(albedo, softAlbedo, softContrast);

  // Overcast cools and softens directional contrast
  float ocDesat = u_overcast * (1.0 - 0.6 * nightW);
  albedo = mix(albedo, vec3(lum * 0.95, lum * 0.98, lum * 1.04), ocDesat * 0.34);
  lightCol *= mix(1.0, 0.66, u_overcast * (0.7 * dayW + 0.45 * goldW));

  // A broad, slowly drifting shadow softens direct daylight under broken cloud.
  // Direction-space coordinates keep the illumination attached to the panorama.
  float brokenCloud = smoothstep(0.04, 0.32, u_cloudCover) * (1.0 - u_overcast);
  if (brokenCloud * dayW > 0.01) {
    vec2 cloudPos = ray.xz * 2.6 + ray.y * vec2(2.1, 1.3);
    float cloudShade = surfaceNoise(cloudPos - u_cloudTravel * 0.012);
    lightCol *= 1.0 - 0.19 * brokenCloud * dayW * smoothstep(0.30, 0.76, cloudShade);
  }

  vec3 col = albedo * lightCol;
  // Golden-hour split-tone: subtle cool cobalt shadow fill + warm amber highlight lift.
  float shadowMask = 1.0 - smoothstep(0.08, 0.42, lum);
  col += vec3(0.016, 0.024, 0.056) * shadowMask * (goldW * 0.65 + twiW * 0.45) * (1.0 - u_overcast * 0.6);
  col += zenCol * 0.16 * shadowMask * nightW;

  // Moonlit night: color drains toward silver, pale things catch the light, and edges against
  // the sky or a darker neighbor get a thin cool rim from the Moon's side. Black stays black.
  float moonShade = nightW + twiW * 0.45 * (1.0 - nightW);
  if (moonShade > 0.01) {
    float glow = 0.40 + 0.60 * moonK;
    col = mix(col, vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.82, 0.98, 1.38), 0.20 * nightW);
    col += vec3(0.010, 0.020, 0.044) * smoothstep(0.10, 0.65, lum) * glow * moonShade;
    float side = clamp(sin(u_moonAzRad - radians(az)) * 2.0, -1.0, 1.0);
    vec4 near = textureGrad(u_atlas, artUv + vec2(0.0016 * side, -0.0032), ddx, ddy);
    float nearLum = dot(srgbToLinear(near.rgb), vec3(0.2126, 0.7152, 0.0722));
    float rim = (1.0 - near.a) * 0.85 + near.a * clamp((lum - nearLum - 0.045) * 2.6, 0.0, 1.0) * 0.42;
    col += vec3(0.070, 0.125, 0.250) * rim * glow * moonShade * (1.0 - waterMask) * (1.0 - u_overcast * 0.6);
  }

  // Gentle warm rim glow on tall silhouettes facing low sunset sun
  float rimFactor = goldW * (1.0 - u_overcast * 0.7) * smoothstep(-2.0, 18.0, alt) * pow(max(sunSide, 1e-5), 1.8);
  col += vec3(0.42, 0.16, 0.04) * rimFactor * smoothstep(0.18, 0.85, lum);

  // Dynamic water shading (NO baked bright noon sparkles!)
  if (waterMask > 0.04) {
    // Project onto a horizontal plane. Two advected noise fields give irregular
    // wavelets without the parallel highlight bands of angular sine waves.
    float grazing = max(-ray.y, 0.10);
    vec2 waterPos = ray.xz / grazing;
    vec2 drift = u_cloudTravel * vec2(0.056, 0.095);
    float slopeX = surfaceNoise(waterPos * vec2(1.8, 4.2) - drift) - 0.5;
    float slopeZ = surfaceNoise(waterPos * vec2(2.6, 5.1) - drift * 1.17 + vec2(9.3, 4.7)) - 0.5;
    float slopeStrength = (0.075 + u_rainIntensity * 0.065) * mix(0.45, 1.0, smoothstep(0.02, 0.22, -ray.y));
    vec3 waterNormal = normalize(vec3(slopeX * slopeStrength, 1.0, slopeZ * slopeStrength));
    vec3 reflDir = reflect(ray, waterNormal);
    reflDir.y = max(reflDir.y, 0.02);
    reflDir = normalize(reflDir);
    vec3 reflCol = sampleSkyLutSimple(reflDir);

    // Schlick Fresnel (gentle at grazing reservoir angle)
    float ndv = clamp(abs(ray.y), 0.0, 1.0);
    float fresnel = clamp(0.16 + 0.76 * pow(max(1.0 - ndv, 1e-5), 3.4), 0.0, 0.88);
    vec3 waterBase = mix(vec3(0.012, 0.026, 0.044), vec3(0.055, 0.125, 0.175), dayW + goldW * 0.4);
    // Keep the painted wavelets and pier shadows under the moving reflection.
    vec3 reflectedSky = mix(waterBase, reflCol * 0.85, fresnel);
    vec3 waterCol = mix(col, reflectedSky, 0.21 + goldW * 0.28 + nightW * 0.18);

    // Short wave crests catch and release light. Vary luminance only, never
    // displace the painting. Project travel onto the due-west lake view (270°).
    vec2 screenDrift = vec2(u_cloudTravel.y, -u_cloudTravel.x);
    float crest = surfaceNoise(artUv * vec2(168.0, 410.0) - screenDrift * vec2(.65, .82));
    float shine = smoothstep(.27, .67, lum);
    float daylight = (dayW + .55 * goldW) * (1.0 - .55 * u_overcast);
    waterCol *= 1.0 + (crest - .5) * (.16 + .54 * shine) * daylight;
    waterCol += vec3(.12, .11, .085) * smoothstep(.76, .98, crest) * daylight * shine;

    // A soft reflection and a restrained glint follow the perturbed normal.
    float sunVisWater = smoothstep(-3.0, 5.0, sunAltDeg) * (1.0 - u_overcast * 0.82);
    vec3 sunRefl = normalize(vec3(sunDir.x, max(0.02, sunDir.y), sunDir.z));
    float sunAlign = max(dot(reflDir, sunRefl), 1e-5);
    float specSun = (pow(sunAlign, 48.0) * 0.34 + pow(sunAlign, 180.0) * 0.26) * sunVisWater;
    waterCol += mix(vec3(1.55, 0.56, 0.14), vec3(1.5, 1.4, 1.15), dayW) * specSun;

    float moonAlign = max(dot(reflDir, normalize(vec3(moonDir.x, max(0.02, moonDir.y), moonDir.z))), 1e-5);
    float moonSpec = (pow(moonAlign, 40.0) * 0.34 + pow(moonAlign, 130.0) * 0.20) * moonVis * nightW * (1.0 - u_overcast * 0.82);
    waterCol += vec3(0.55, 0.68, 0.90) * moonSpec;

    // Moonlight on the water: silver on the wave tops, and a broken path under the Moon
    // when it stands on this side of the sky. It widens toward the near shore.
    if (nightW > 0.01) {
      float moonOn = moonK * nightW;
      waterCol += vec3(0.030, 0.050, 0.098) * smoothstep(0.60, 0.95, crest) * (0.35 * nightW + 0.65 * moonOn);
      float dAz = atan(sin(radians(az) - u_moonAzRad), cos(radians(az) - u_moonAzRad));
      float width = 0.045 + 0.16 * smoothstep(0.0, 0.32, -ray.y);
      float path = exp(-sq(dAz / width)) * (1.0 - 0.65 * smoothstep(30.0, 70.0, degrees(u_moonAltRad)));
      if (path > 0.004) {
        float spark = surfaceNoise(vec2(artUv.x * 190.0, artUv.y * 560.0) - screenDrift * 1.3);
        waterCol += vec3(0.62, 0.74, 0.96) * path * (0.030 + 0.46 * smoothstep(0.60, 0.90, spark)) * moonOn;
      }
    }

    col = mix(col, waterCol, waterMask);
  }

  // Rain darkening on porous limestone, brick & dirt road + grazing Fresnel wet horizon sheen
  if (u_rainIntensity > 0.01) {
    float wet = u_rainIntensity * porosity * (1.0 - waterMask);
    col *= 1.0 - wet * 0.36;
    float roadMask = oneMinusSmoothstep(-28.0, -2.0, alt);
    float grazingFresnel = pow(max(1.0 - abs(ray.y), 1e-5), 3.2);
    col += mix(zenCol, horCol, 0.72) * wet * (0.10 + 0.18 * grazingFresnel) * roadMask;
  }

  // Soft distant horizon aerial haze (attenuated by per-scene depth u_hazeScale so foreground buildings stay crisp!)
  float distHaze = exp(-abs(alt - 0.5) * 0.45) * mix(0.06, 0.28, clamp(u_overcast * 0.7 + u_rainIntensity * 0.45, 0.0, 1.0)) * u_hazeScale;
  distHaze *= (1.0 - emissiveMask * 0.78) * (1.0 - waterMask * 0.45);
  col = mix(col, horCol, clamp(distHaze, 0.0, 0.38));

  // Distant soft storm brightening on silhouetted faces
  if (u_stormGlow > 0.005) {
    float fAlign = 0.35 + 0.65 * (0.5 + 0.5 * cos(radians(az) - u_stormGlowAzRad));
    col += vec3(0.18, 0.24, 0.38) * u_stormGlow * fAlign * (0.25 + 0.75 * smoothstep(0.0, 0.7, lum));
  }

  // Physically calibrated 3-tier nocturnal lighting with zero hard cliff & zero ACES cream blowout:
  // - Tier 1 (0..0.24): Linear amber architectural spill multiplying matte albedo (porch stone, hay, sidewalks, sills).
  // - Tier 2 (0.16..0.86): Linear-light 2100K-2700K transmissive interior glass preserving full-res mullions & displays.
  // - Tier 3 (0.80..1.00): Hot incandescent lantern filament core (Homestead porch bulb & Ranch barn bulb).
  if (emissiveMask > 0.002 && u_emissiveLevel > 0.005) {
    float flick = 0.975 + 0.025 * sin(u_animTime * 1.3 + az * 3.1);
    float roomSeed = surfaceNoise(artUv * vec2(14.0, 14.0));
    // True linear-light incandescent chromaticities so ACES tonemaps to rich amber/gold, never bleached cream.
    vec3 deepAmber = vec3(0.94, 0.24, 0.026);
    vec3 tungsten  = vec3(1.00, 0.36, 0.068);
    vec3 warmGold  = vec3(1.00, 0.48, 0.115);
    vec3 roomHue = roomSeed < 0.50
      ? mix(deepAmber, tungsten, roomSeed / 0.50)
      : mix(tungsten, warmGold, (roomSeed - 0.50) / 0.50);

    // Organic dusk stagger: storefronts wake first at sunset; upper offices drift on through civil twilight.
    float roomDelay = (1.0 - smoothstep(0.68, 0.85, artUv.y)) * 0.22 * roomSeed;
    float roomRamp = smoothstep(roomDelay, min(1.0, roomDelay + 0.58), u_emissiveLevel);
    float roomEmit = roomRamp * roomRamp;
    float globalEmit = u_emissiveLevel * u_emissiveLevel;

    float glassMask = smoothstep(0.16, 0.36, emissiveMask);

    // Tier 1: Smooth architectural light spill onto matte surfaces (attenuates cleanly inside glass panes).
    float spillNorm = clamp(emissiveMask / 0.24, 0.0, 1.0);
    float spillCurve = spillNorm * spillNorm * (3.0 - 2.0 * spillNorm);
    vec3 surfaceAlbedo = max(albedo, vec3(0.05));
    col += surfaceAlbedo * vec3(1.15, 0.44, 0.09)
         * (0.62 * pow(max(spillCurve, 1e-5), 1.45)) * (1.0 - glassMask * 0.85)
         * globalEmit * flick;

    // Tier 2: Transmissive interior glass modulated by full-res painted luminance (keeps mullions & silhouettes crisp).
    if (glassMask > 0.001) {
      float glassStrength = clamp((emissiveMask - 0.16) / 0.64, 0.0, 1.0);
      float paintedDetail = mix(0.28, 0.98, smoothstep(0.012, 0.14, lum))
                          * mix(0.88, 1.04, smoothstep(0.14, 0.45, lum));
      vec3 warmWindow = roomHue * flick * paintedDetail * (0.34 + 0.54 * glassStrength);
      col *= 1.0 - glassMask * roomEmit * 0.72;
      col += warmWindow * glassMask * roomEmit;
    }

    // Tier 3: Hot incandescent bulb filament core (naturally warms toward gold-white under ACES).
    float bulbCore = smoothstep(0.80, 0.98, emissiveMask);
    if (bulbCore > 0.001) {
      col += vec3(1.55, 0.88, 0.34) * (bulbCore * bulbCore) * globalEmit * flick;
    }
  }

  // Vintage emerald neon glass wall + glowing mint-emerald filament core (full-res anti-aliased).
  if (isNeon > 0.002 && u_emissiveLevel > 0.02) {
    float neonOn = smoothstep(0.04, 0.68, u_emissiveLevel);
    float neonCurve = neonOn * neonOn;
    float filament = smoothstep(0.32, 0.74, tex.g);
    vec3 neonCol = vec3(0.025, 1.35, 0.16) + vec3(0.18, 0.90, 0.30) * filament;
    col *= 1.0 - isNeon * (1.0 - u_neonPower) * 0.75;
    col += neonCol * isNeon * neonCurve * u_neonPower;
  }

  float outA = tex.a * u_landscapeOpacity;
  fragColor = vec4(max(col, vec3(0.0)) * outA * u_hdrGain, outA);
}
`;

// ---------------------------------------------------------------------------
// Pass 5: Final Tone-Map + Linear->sRGB + Rain + Static IGN Dither
// ---------------------------------------------------------------------------
const FINAL_POST_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_sceneHdr;
uniform vec2 u_cssSize;
uniform vec2 u_backingSize;
uniform float u_rainIntensity;
uniform vec3 u_rainTint;
uniform float u_windDirRad;
uniform float u_camYawRad;
uniform float u_animTime;
uniform int u_unlitMode;
uniform vec3 u_rawMatteBg;
uniform float u_hdrGain;

float oneMinusSmoothstep(float a, float b, float x) { return 1.0 - smoothstep(a, b, x); }

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float staticDither(vec2 fragCoord) {
  float ign = fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
  return (ign - 0.5) / 255.0;
}

vec3 acesToneMap(vec3 x) {
  vec3 safe = max(x, vec3(0.0));
  return clamp((safe * (2.51 * safe + 0.03)) / (safe * (2.43 * safe + 0.59) + 0.14), 0.0, 1.0);
}

vec3 linearToSrgb(vec3 c) {
  vec3 safe = max(c, vec3(0.0));
  vec3 lo = safe * 12.92;
  vec3 hi = 1.055 * pow(max(safe, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), safe));
}

void main() {
  vec3 hdr = texture(u_sceneHdr, v_uv).rgb;

  // Unlit review mode bypasses tone-mapping so raw matte colors are exact!
  if (u_unlitMode == 1) {
    fragColor = vec4(clamp(linearToSrgb(hdr), 0.0, 1.0), 1.0);
    return;
  }

  hdr /= max(u_hdrGain, 0.05);

  // Restrained atmospheric rain streaks (solar-tinted, float32-wrap-safe for multi-hour sessions!)
  if (u_rainIntensity > 0.02) {
    vec2 css = vec2(v_uv.x * u_cssSize.x, (1.0 - v_uv.y) * u_cssSize.y);
    float rainT = mod(u_animTime, 3600.0);
    float slant = (sin(u_windDirRad - u_camYawRad) * 0.28 + 0.08) * (0.65 + 0.55 * u_rainIntensity);
    vec2 r1 = vec2(css.x + css.y * slant, css.y - rainT * 620.0);
    vec2 cell1 = floor(r1 / vec2(22.0, 86.0));
    vec2 f1 = fract(r1 / vec2(22.0, 86.0));
    float h1 = hash21(cell1);
    float drop1 = oneMinusSmoothstep(0.0, 0.042, abs(f1.x - (0.2 + 0.6 * h1)))
      * smoothstep(0.0, 0.22, f1.y) * oneMinusSmoothstep(0.62, 1.0, f1.y)
      * step(1.0 - u_rainIntensity * 0.62, h1) * (0.65 + 0.35 * fract(h1 * 17.3));

    vec2 r2 = vec2(css.x + css.y * slant * 1.18, css.y - rainT * 860.0);
    vec2 cell2 = floor(r2 / vec2(38.0, 128.0));
    vec2 f2 = fract(r2 / vec2(38.0, 128.0));
    float h2 = hash21(cell2 + vec2(9.1, 3.7));
    float drop2 = oneMinusSmoothstep(0.0, 0.030, abs(f2.x - (0.2 + 0.6 * h2)))
      * smoothstep(0.0, 0.20, f2.y) * oneMinusSmoothstep(0.56, 1.0, f2.y)
      * step(1.0 - u_rainIntensity * 0.50, h2) * (0.6 + 0.4 * fract(h2 * 13.7));

    float rainAlpha = (drop1 * 0.24 + drop2 * 0.32) * u_rainIntensity;
    // Raindrops subtly catch local scene light (windows, lantern, Burch B) even at midnight!
    vec3 dropLight = u_rainTint + hdr * 0.35;
    hdr += dropLight * rainAlpha;
    // Cool storm-afternoon contrast shift during active rain
    hdr *= mix(1.0, 0.78, u_rainIntensity * 0.55);
  }

  vec3 mapped = acesToneMap(hdr * 0.96);
  vec3 srgb = linearToSrgb(mapped);
  float d = staticDither(gl_FragCoord.xy);
  fragColor = vec4(clamp(srgb + vec3(d), 0.0, 1.0), 1.0);
}
`;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.error('[SkyRendererV2] shader compile error:', gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function link(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram | null {
  const vs = compile(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error('[SkyRendererV2] program link error:', gl.getProgramInfoLog(prog));
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function hexToLinearRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  const toLin = (b: number) => {
    const s = b / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  if (!Number.isFinite(n) || clean.length !== 6) return [0.9, 0.9, 1.0];
  return [toLin((n >> 16) & 255), toLin((n >> 8) & 255), toLin(n & 255)];
}

export function createSkyWorldRenderer(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  onContextEvent?: (lost: boolean) => void
): SkyWorldRenderer | null {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;

  // Extensions must be re-queried inside initResources() after any webglcontextrestored!
  let hasFloat = false;
  let hasHalfFloat = false;
  let floatLutSupported = false;
  let anisotropy: EXT_texture_filter_anisotropic | null = null;
  let maxAnisotropy = 1;

  let lost = false;
  let destroyed = false;
  let lutRebuilds = 0;
  let cloudRebuilds = 0;
  let lastDrawMs = 0;

  // Programs
  let skyLutProg: WebGLProgram | null = null;
  let cloudMapProg: WebGLProgram | null = null;
  let worldSkyProg: WebGLProgram | null = null;
  let starProg: WebGLProgram | null = null;
  let cloudCompProg: WebGLProgram | null = null;
  let atlasProg: WebGLProgram | null = null;
  let postProg: WebGLProgram | null = null;

  // Geometry
  let quadVao: WebGLVertexArrayObject | null = null;
  let quadVbo: WebGLBuffer | null = null;
  let starVao: WebGLVertexArrayObject | null = null;
  let starQuadVbo: WebGLBuffer | null = null;
  let starInstVbo: WebGLBuffer | null = null;
  let starCount = 0;
  let cachedStarRef: readonly ProjectedStar[] | null = null;

  // Render targets
  let lutTex: WebGLTexture | null = null;
  let lutFbo: WebGLFramebuffer | null = null;
  let cloudTex: WebGLTexture | null = null;
  let cloudFbo: WebGLFramebuffer | null = null;
  let cloudSize = 512;
  let hdrTex: WebGLTexture | null = null;
  let hdrFbo: WebGLFramebuffer | null = null;
  let hdrW = 0;
  let hdrH = 0;

  // One entry per landscape seen so far. The images stay around so a lost context can upload them again.
  interface Atlas {
    albedo: AtlasSource;
    mask: AtlasSource | null;
    spec: PanoramaAtlasSpec;
    albedoTex: WebGLTexture | null;
    maskTex: WebGLTexture | null;
  }
  const atlases = new Map<string, Atlas>();
  let atlas: Atlas | null = null;

  // Cached uniform maps (ZERO per-frame gl.getUniformLocation lookups!)
  type UniformMap = Record<string, WebGLUniformLocation | null>;
  let uSkyLut: UniformMap = {};
  let uCloudMap: UniformMap = {};
  let uWorldSky: UniformMap = {};
  let uStar: UniformMap = {};
  let uCloudComp: UniformMap = {};
  let uAtlas: UniformMap = {};
  let uPost: UniformMap = {};

  const cacheUniforms = (prog: WebGLProgram, names: readonly string[]): UniformMap => {
    const map: UniformMap = {};
    for (const n of names) map[n] = gl.getUniformLocation(prog, n);
    return map;
  };

  // Dirty-tracking keys
  let lastLutKey = '';
  let lastCloudKey = '';
  const drift = new CloudDrift();
  let lastCloudTime = -1;

  const createFboTarget = (w: number, h: number, useHalfFloat: boolean, wrapS: number = gl.CLAMP_TO_EDGE) => {
    const tex = gl.createTexture();
    if (!tex) return null;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (useHalfFloat && (hasFloat || hasHalfFloat)) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    const fbo = gl.createFramebuffer();
    if (!fbo) {
      gl.deleteTexture(tex);
      return null;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!complete) {
      gl.deleteTexture(tex);
      gl.deleteFramebuffer(fbo);
      return null;
    }
    return { tex, fbo };
  };

  const uploadTexture = (
    img: HTMLImageElement | HTMLCanvasElement | ImageBitmap,
    mipmap: boolean,
    wraps360: boolean
  ) => {
    const tex = gl.createTexture();
    if (!tex) return null;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wraps360 ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      mipmap ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR
    );
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    if (mipmap) {
      if (anisotropy) gl.texParameterf(gl.TEXTURE_2D, anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, maxAnisotropy);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    return tex;
  };

  const uploadAtlas = (a: Atlas) => {
    a.albedoTex ??= uploadTexture(a.albedo, true, a.spec.wraps360);
    a.maskTex ??= a.mask ? uploadTexture(a.mask, false, a.spec.wraps360) : null;
  };

  let lutUsesFloat = false;
  let cloudUsesFloat = false;
  let hdrUsesFloat = false;

  const resetHandles = () => {
    skyLutProg = null;
    cloudMapProg = null;
    worldSkyProg = null;
    starProg = null;
    cloudCompProg = null;
    atlasProg = null;
    postProg = null;
    quadVao = null;
    quadVbo = null;
    starVao = null;
    starQuadVbo = null;
    starInstVbo = null;
    lutTex = null;
    lutFbo = null;
    cloudTex = null;
    cloudFbo = null;
    hdrTex = null;
    hdrFbo = null;
    hdrW = 0;
    hdrH = 0;
    for (const a of atlases.values()) {
      a.albedoTex = null;
      a.maskTex = null;
    }
  };

  const deleteResources = () => {
    const progs = [skyLutProg, cloudMapProg, worldSkyProg, starProg, cloudCompProg, atlasProg, postProg];
    for (const p of progs) if (p) gl.deleteProgram(p);
    if (quadVao) gl.deleteVertexArray(quadVao);
    if (quadVbo) gl.deleteBuffer(quadVbo);
    if (starVao) gl.deleteVertexArray(starVao);
    if (starQuadVbo) gl.deleteBuffer(starQuadVbo);
    if (starInstVbo) gl.deleteBuffer(starInstVbo);
    if (lutTex) gl.deleteTexture(lutTex);
    if (lutFbo) gl.deleteFramebuffer(lutFbo);
    if (cloudTex) gl.deleteTexture(cloudTex);
    if (cloudFbo) gl.deleteFramebuffer(cloudFbo);
    if (hdrTex) gl.deleteTexture(hdrTex);
    if (hdrFbo) gl.deleteFramebuffer(hdrFbo);
    for (const a of atlases.values()) {
      if (a.albedoTex) gl.deleteTexture(a.albedoTex);
      if (a.maskTex) gl.deleteTexture(a.maskTex);
    }
    resetHandles();
  };

  const ensureCloudTarget = (size: number) => {
    if (cloudFbo && cloudTex && cloudSize === size) return true;
    if (cloudTex) {
      gl.deleteTexture(cloudTex);
      cloudTex = null;
    }
    if (cloudFbo) {
      gl.deleteFramebuffer(cloudFbo);
      cloudFbo = null;
    }
    // Cloud map: RGBA16F when supported, else perceptual sqrt() RGBA8 (ZERO cyan-green zenith banding!)
    let cloud = floatLutSupported ? createFboTarget(size, size, true) : null;
    if (cloud) {
      cloudUsesFloat = true;
    } else {
      cloud = createFboTarget(size, size, false);
      cloudUsesFloat = false;
    }
    if (!cloud) return false;
    cloudTex = cloud.tex;
    cloudFbo = cloud.fbo;
    cloudSize = size;
    lastCloudKey = '';
    lastCloudTime = -1;
    return true;
  };

  const initResources = (): boolean => {
    // Reset stale handles from any lost WebGL context so recovery rebuilds EVERYTHING cleanly
    // and partial failure cleanup never deletes handles from a previous context.
    resetHandles();

    try {
      // Re-query WebGL2 extensions on every init/restore per spec so context restore never hits GL_INVALID_ENUM.
      hasFloat = Boolean(gl.getExtension('EXT_color_buffer_float'));
      hasHalfFloat = Boolean(gl.getExtension('EXT_color_buffer_half_float'));
      floatLutSupported = hasFloat || hasHalfFloat;
      anisotropy = gl.getExtension('EXT_texture_filter_anisotropic');
      maxAnisotropy = anisotropy ? Math.min(4, gl.getParameter(anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 1;

      skyLutProg = link(gl, FULLSCREEN_VERT, SKY_LUT_FRAG);
      cloudMapProg = link(gl, FULLSCREEN_VERT, CLOUD_MAP_FRAG);
      worldSkyProg = link(gl, FULLSCREEN_VERT, WORLD_SKY_FRAG);
      starProg = link(gl, STAR_VERT, STAR_FRAG);
      cloudCompProg = link(gl, FULLSCREEN_VERT, CLOUD_COMPOSITE_FRAG);
      atlasProg = link(gl, FULLSCREEN_VERT, ATLAS_FRAG);
      postProg = link(gl, FULLSCREEN_VERT, FINAL_POST_FRAG);
      if (!skyLutProg || !cloudMapProg || !worldSkyProg || !starProg || !cloudCompProg || !atlasProg || !postProg) {
        deleteResources();
        return false;
      }

      const camNames = ['u_cssSize', 'u_backingSize', 'u_focalPx', 'u_camForward', 'u_camRight', 'u_camUp'];
      uSkyLut = cacheUniforms(skyLutProg, [
        'u_sunAltRad', 'u_sunAzRad', 'u_overcast', 'u_cloudCover', 'u_storm', 'u_townGlowAzRad', 'u_useRgbm',
      ]);
      uCloudMap = cacheUniforms(cloudMapProg, [
        'u_cloudTravel', 'u_windDir', 'u_cloudCover', 'u_overcast', 'u_storm',
        'u_sunAltRad', 'u_sunAzRad', 'u_moonAltRad', 'u_moonAzRad', 'u_moonFrac',
        'u_cloudSqrtPack',
      ]);
      uWorldSky = cacheUniforms(worldSkyProg, [
        ...camNames, 'u_skyLut', 'u_useRgbm', 'u_sunAltRad', 'u_sunAzRad',
        'u_moonAltRad', 'u_moonAzRad', 'u_moonFrac', 'u_cloudCover', 'u_overcast',
        'u_storm', 'u_lstRad', 'u_latRad', 'u_precessRad', 'u_unlitMode', 'u_rawMatteBg', 'u_hdrGain',
      ]);
      uStar = cacheUniforms(starProg, [
        ...camNames, 'u_cloudMap', 'u_animTime', 'u_starVisibility', 'u_hdrGain',
      ]);
      uCloudComp = cacheUniforms(cloudCompProg, [
        ...camNames, 'u_cloudMap', 'u_cloudSqrtPack', 'u_hdrGain',
        'u_stormGlow', 'u_stormGlowAzRad',
      ]);
      uAtlas = cacheUniforms(atlasProg, [
        ...camNames, 'u_painting', 'u_atlas', 'u_mask', 'u_skyLut',
        'u_useRgbm', 'u_hasMask', 'u_neonMaskEnabled', 'u_landscapeOpacity', 'u_hazeScale',
        'u_sunAltRad', 'u_sunAzRad', 'u_moonAltRad',
        'u_moonAzRad', 'u_moonFrac', 'u_overcast', 'u_storm', 'u_stormGlow',
        'u_stormGlowAzRad', 'u_rainIntensity', 'u_animTime', 'u_cloudCover', 'u_cloudTravel', 'u_emissiveLevel', 'u_neonPower',
        'u_unlitMode', 'u_rawMatteBg', 'u_hdrGain',
      ]);
      uPost = cacheUniforms(postProg, [
        'u_sceneHdr', 'u_cssSize', 'u_backingSize', 'u_rainIntensity', 'u_rainTint',
        'u_windDirRad', 'u_camYawRad', 'u_animTime', 'u_unlitMode', 'u_rawMatteBg', 'u_hdrGain',
      ]);

      quadVao = gl.createVertexArray();
      quadVbo = gl.createBuffer();
      if (!quadVao || !quadVbo) {
        deleteResources();
        return false;
      }
      gl.bindVertexArray(quadVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);

      starVao = gl.createVertexArray();
      starQuadVbo = gl.createBuffer();
      starInstVbo = gl.createBuffer();
      if (!starVao || !starQuadVbo || !starInstVbo) {
        deleteResources();
        return false;
      }
      gl.bindVertexArray(starVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, starQuadVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      // Instance stride = 8 floats: dir(3), color(3), mag(1), seed(1)
      gl.bindBuffer(gl.ARRAY_BUFFER, starInstVbo);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 0);
      gl.vertexAttribDivisor(1, 1);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 32, 12);
      gl.vertexAttribDivisor(2, 1);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 32, 24);
      gl.vertexAttribDivisor(3, 1);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribPointer(4, 1, gl.FLOAT, false, 32, 28);
      gl.vertexAttribDivisor(4, 1);
      gl.bindVertexArray(null);

      // Sky-View LUT: float16 if available, else automatic RGBM RGBA8; REPEAT wrapS eliminates anti-solar seam!
      let lut = floatLutSupported ? createFboTarget(256, 128, true, gl.REPEAT) : null;
      if (lut) {
        lutUsesFloat = true;
      } else {
        lut = createFboTarget(256, 128, false, gl.REPEAT);
        lutUsesFloat = false;
      }
      if (!lut) {
        deleteResources();
        return false;
      }
      lutTex = lut.tex;
      lutFbo = lut.fbo;

      if (!ensureCloudTarget(cloudSize)) {
        deleteResources();
        return false;
      }

      if (atlas) uploadAtlas(atlas);

      lastLutKey = '';
      lastCloudKey = '';
      lastCloudTime = -1;
      cachedStarRef = null;
      return true;
    } catch (err) {
      console.error('[SkyRendererV2] resource init error:', err);
      deleteResources();
      return false;
    }
  };

  if (!initResources()) {
    return null;
  }

  const ensureHdrTarget = (w: number, h: number) => {
    if (hdrFbo && hdrW === w && hdrH === h) return true;
    if (hdrTex) {
      gl.deleteTexture(hdrTex);
      hdrTex = null;
    }
    if (hdrFbo) {
      gl.deleteFramebuffer(hdrFbo);
      hdrFbo = null;
    }
    let target = floatLutSupported ? createFboTarget(w, h, true) : null;
    if (target) {
      hdrUsesFloat = true;
    } else {
      target = createFboTarget(w, h, false);
      hdrUsesFloat = false;
    }
    if (!target) return false;
    hdrTex = target.tex;
    hdrFbo = target.fbo;
    hdrW = w;
    hdrH = h;
    return true;
  };

  const uploadStars = (stars: readonly ProjectedStar[]) => {
    if (!starInstVbo || stars === cachedStarRef) return;
    cachedStarRef = stars;
    starCount = stars.length;
    const data = new Float32Array(starCount * 8);
    const r = Math.PI / 180;
    for (let i = 0; i < starCount; i++) {
      const s = stars[i];
      const a = s.azimuth * r;
      const p = s.altitude * r;
      const cp = Math.cos(p);
      const rgb = hexToLinearRgb(s.color);
      const off = i * 8;
      data[off] = cp * Math.sin(a);
      data[off + 1] = Math.sin(p);
      data[off + 2] = cp * Math.cos(a);
      data[off + 3] = rgb[0];
      data[off + 4] = rgb[1];
      data[off + 5] = rgb[2];
      data[off + 6] = s.mag;
      data[off + 7] = ((s.id * 2654435761) >>> 0) / 4294967296;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, starInstVbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  };

  const bindCamUniforms = (u: UniformMap, cam: RectilinearCamera) => {
    gl.uniform2f(u.u_cssSize, cam.width, cam.height);
    gl.uniform2f(u.u_backingSize, cam.backingWidth, cam.backingHeight);
    gl.uniform1f(u.u_focalPx, cam.focalPx);
    gl.uniform3f(u.u_camForward, cam.forward.x, cam.forward.y, cam.forward.z);
    gl.uniform3f(u.u_camRight, cam.right.x, cam.right.y, cam.right.z);
    gl.uniform3f(u.u_camUp, cam.up.x, cam.up.y, cam.up.z);
  };

  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault();
      if (destroyed) return;
      lost = true;
      onContextEvent?.(true);
    },
    { signal }
  );
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      if (destroyed) return;
      const ok = initResources();
      lost = !ok;
      onContextEvent?.(!ok);
    },
    { signal }
  );

  return {
    prepareAtlas(id, albedo, mask, spec) {
      if (!atlases.has(id)) atlases.set(id, { albedo, mask, spec: { ...spec }, albedoTex: null, maskTex: null });
      if (!lost && !gl.isContextLost()) uploadAtlas(atlases.get(id)!);
    },

    setAtlasImages(id, albedo, mask, spec) {
      this.prepareAtlas(id, albedo, mask, spec);
      atlas = atlases.get(id)!;
      return Boolean(atlas.albedoTex);
    },

    render(state) {
      if (lost || gl.isContextLost() || !skyLutProg || !cloudMapProg || !worldSkyProg || !starProg || !cloudCompProg || !atlasProg || !postProg || !quadVao) {
        return false;
      }

      const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
      const { camera, lighting, weather } = state;
      const bw = camera.backingWidth;
      const bh = camera.backingHeight;
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
      if (!ensureHdrTarget(bw, bh) || !hdrFbo || !hdrTex) return false;

      const d2r = Math.PI / 180;
      const sunAltRad = lighting.sunAlt * d2r;
      const sunAzRad = lighting.sunAz * d2r;
      const moonAltRad = lighting.moonAlt * d2r;
      const moonAzRad = lighting.moonAz * d2r;
      const windDirRad = weather.windDirectionDeg * d2r;
      const townGlowAzRad = (state.townGlowAzDeg ?? 274.5) * d2r;
      const cloudCoverNorm = Math.max(0, Math.min(1, weather.cloudCover / 100));
      const rainIntensity =
        weather.precipKind === 'heavy-rain'
          ? 1.0
          : weather.precipKind === 'rain'
            ? 0.62
            : weather.precipKind === 'drizzle'
              ? 0.28
              : 0.0;

      // Smooth linear gain keeps non-float RGBA8 fallback from hard-clipping bright skies with zero twilight pop!
      const gainT = Math.max(0, Math.min(1, (lighting.sunAlt + 6) / 6));
      const smoothGainT = gainT * gainT * (3 - 2 * gainT);
      const hdrGain = hdrUsesFloat ? 1.0 : 0.92 + (0.26 - 0.92) * smoothGainT;
      const cloudSqrtPack = cloudUsesFloat ? 0 : 1;

      // 1. Update Sky-View LUT only on meaningful change (>0.08° sun or weather!)
      const lutKey = `${lighting.sunAlt.toFixed(1)}|${lighting.sunAz.toFixed(1)}|${cloudCoverNorm.toFixed(2)}|${weather.overcastFactor.toFixed(2)}|${weather.stormFactor.toFixed(2)}`;
      if (lutKey !== lastLutKey) {
        lastLutKey = lutKey;
        lutRebuilds++;
        gl.bindFramebuffer(gl.FRAMEBUFFER, lutFbo);
        gl.viewport(0, 0, 256, 128);
        gl.disable(gl.BLEND);
        gl.useProgram(skyLutProg);
        gl.uniform1f(uSkyLut.u_sunAltRad, sunAltRad);
        gl.uniform1f(uSkyLut.u_sunAzRad, sunAzRad);
        gl.uniform1f(uSkyLut.u_overcast, weather.overcastFactor);
        gl.uniform1f(uSkyLut.u_cloudCover, cloudCoverNorm);
        gl.uniform1f(uSkyLut.u_storm, weather.stormFactor);
        gl.uniform1f(uSkyLut.u_townGlowAzRad, townGlowAzRad);
        gl.uniform1i(uSkyLut.u_useRgbm, lutUsesFloat ? 0 : 1);
        gl.bindVertexArray(quadVao);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      // 2. Update Hemispherical Cloud Map (256px low / 512px medium-high, throttled by monotonic animTimeSec)
      const desiredCloudSize = state.resolvedQuality === 'low' ? 256 : 512;
      if (!ensureCloudTarget(desiredCloudSize) || !cloudFbo || !cloudTex) return false;
      drift.advance(state.cloudTimeSec, windDirRad, state.prefersReducedMotion);
      const blown = state.cloudShift ?? 0;
      const travelX = drift.x - Math.sin(windDirRad) * blown;
      const travelZ = drift.z - Math.cos(windDirRad) * blown;
      const cloudRebuildIntervalSec = state.resolvedQuality === 'low' ? 0.25 : 0.15;
      const cloudKey = `${lutKey}|${lighting.moonAlt.toFixed(1)}|${lighting.moonAz.toFixed(1)}|${lighting.moonFrac.toFixed(2)}|${weather.windDirectionDeg.toFixed(0)}|${blown.toFixed(1)}`;
      if (cloudKey !== lastCloudKey || (!state.prefersReducedMotion && Math.abs(state.animTimeSec - lastCloudTime) >= cloudRebuildIntervalSec)) {
        lastCloudKey = cloudKey;
        lastCloudTime = state.animTimeSec;
        cloudRebuilds++;
        gl.bindFramebuffer(gl.FRAMEBUFFER, cloudFbo);
        gl.viewport(0, 0, cloudSize, cloudSize);
        gl.disable(gl.BLEND);
        gl.useProgram(cloudMapProg);
        gl.uniform2f(uCloudMap.u_cloudTravel, travelX, travelZ);
        // Gentle prevailing upper-level angle blended subtly with wind direction for organic cirrus flow.
        const ciAngle = 0.55 + Math.sin(windDirRad) * 0.35;
        gl.uniform2f(uCloudMap.u_windDir, Math.cos(ciAngle), Math.sin(ciAngle));
        gl.uniform1f(uCloudMap.u_cloudCover, cloudCoverNorm);
        gl.uniform1f(uCloudMap.u_overcast, weather.overcastFactor);
        gl.uniform1f(uCloudMap.u_storm, weather.stormFactor);
        gl.uniform1f(uCloudMap.u_sunAltRad, sunAltRad);
        gl.uniform1f(uCloudMap.u_sunAzRad, sunAzRad);
        gl.uniform1f(uCloudMap.u_moonAltRad, moonAltRad);
        gl.uniform1f(uCloudMap.u_moonAzRad, moonAzRad);
        gl.uniform1f(uCloudMap.u_moonFrac, lighting.moonFrac);
        gl.uniform1i(uCloudMap.u_cloudSqrtPack, cloudSqrtPack);
        gl.bindVertexArray(quadVao);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      // 3. Render World HDR Scene
      gl.bindFramebuffer(gl.FRAMEBUFFER, hdrFbo);
      gl.viewport(0, 0, bw, bh);
      gl.disable(gl.BLEND);

      const unlit = state.unlitArtOnly ? 1 : 0;
      const bg = state.rawMatteBg ?? [0.06, 0.08, 0.12];

      // 3A. Sky LUT + Milky Way + Sun + Moon
      gl.useProgram(worldSkyProg);
      bindCamUniforms(uWorldSky, camera);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, lutTex);
      gl.uniform1i(uWorldSky.u_skyLut, 0);
      gl.uniform1i(uWorldSky.u_useRgbm, lutUsesFloat ? 0 : 1);
      gl.uniform1f(uWorldSky.u_sunAltRad, sunAltRad);
      gl.uniform1f(uWorldSky.u_sunAzRad, sunAzRad);
      gl.uniform1f(uWorldSky.u_moonAltRad, moonAltRad);
      gl.uniform1f(uWorldSky.u_moonAzRad, moonAzRad);
      gl.uniform1f(uWorldSky.u_moonFrac, lighting.moonFrac);
      gl.uniform1f(uWorldSky.u_cloudCover, cloudCoverNorm);
      gl.uniform1f(uWorldSky.u_overcast, weather.overcastFactor);
      gl.uniform1f(uWorldSky.u_storm, weather.stormFactor);
      gl.uniform1f(uWorldSky.u_lstRad, state.lstRad);
      gl.uniform1f(uWorldSky.u_latRad, state.latRad);
      gl.uniform1f(uWorldSky.u_precessRad, state.yearsSinceJ2000 * 0.000243);
      gl.uniform1i(uWorldSky.u_unlitMode, unlit);
      gl.uniform3f(uWorldSky.u_rawMatteBg, bg[0], bg[1], bg[2]);
      gl.uniform1f(uWorldSky.u_hdrGain, hdrGain);
      gl.bindVertexArray(quadVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      if (!unlit) {
        // 3B. Instanced screen-round catalog stars (additive, occluded by clouds!)
        const starVis =
          Math.max(0, Math.min(1, (-lighting.sunAlt - 1.0) / 10.5)) *
          (1.0 - weather.overcastFactor * 0.85);
        if (starVis > 0.01 && state.stars.length > 0 && starVao) {
          uploadStars(state.stars);
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE);
          gl.useProgram(starProg);
          bindCamUniforms(uStar, camera);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, cloudTex);
          gl.uniform1i(uStar.u_cloudMap, 0);
          gl.uniform1f(uStar.u_animTime, state.prefersReducedMotion ? 0 : state.animTimeSec);
          gl.uniform1f(uStar.u_starVisibility, starVis);
          gl.uniform1f(uStar.u_hdrGain, hdrGain);
          gl.bindVertexArray(starVao);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, starCount);
        }

        // 3C. Composite Hemispherical Cloud Map OVER stars / Moon / Sun
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(cloudCompProg);
        bindCamUniforms(uCloudComp, camera);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, cloudTex);
        gl.uniform1i(uCloudComp.u_cloudMap, 0);
        gl.uniform1i(uCloudComp.u_cloudSqrtPack, cloudSqrtPack);
        gl.uniform1f(uCloudComp.u_hdrGain, hdrGain);
        gl.uniform1f(uCloudComp.u_stormGlow, state.stormGlow);
        gl.uniform1f(uCloudComp.u_stormGlowAzRad, state.stormGlowAzDeg * d2r);
        gl.bindVertexArray(quadVao);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      // 4. Screen-space landscape + data mask + water
      const { painting } = state;
      if (atlas?.albedoTex && painting.opacity > 0.005 && painting.y < camera.height) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(atlasProg);
        bindCamUniforms(uAtlas, camera);
        gl.uniform4f(uAtlas.u_painting, painting.x, painting.y, painting.w, painting.h);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, atlas.albedoTex);
        gl.uniform1i(uAtlas.u_atlas, 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, atlas.maskTex ?? atlas.albedoTex);
        gl.uniform1i(uAtlas.u_mask, 1);
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, lutTex);
        gl.uniform1i(uAtlas.u_skyLut, 2);

        gl.uniform1i(uAtlas.u_useRgbm, lutUsesFloat ? 0 : 1);
        gl.uniform1i(uAtlas.u_hasMask, atlas.maskTex ? 1 : 0);
        gl.uniform1i(uAtlas.u_neonMaskEnabled, state.viewId === 'town' ? 1 : 0);
        gl.uniform1f(uAtlas.u_landscapeOpacity, painting.opacity);
        // Keep aerial horizon haze rich over open ranch/reservoir horizons and light over close buildings.
        const hazeScale = state.viewId === 'town' ? 0.25 : state.viewId === 'homestead' ? 0.42 : 0.92;
        gl.uniform1f(uAtlas.u_hazeScale, hazeScale);
        gl.uniform1f(uAtlas.u_sunAltRad, sunAltRad);
        gl.uniform1f(uAtlas.u_sunAzRad, sunAzRad);
        gl.uniform1f(uAtlas.u_moonAltRad, moonAltRad);
        gl.uniform1f(uAtlas.u_moonAzRad, moonAzRad);
        gl.uniform1f(uAtlas.u_moonFrac, lighting.moonFrac);
        gl.uniform1f(uAtlas.u_overcast, weather.overcastFactor);
        gl.uniform1f(uAtlas.u_storm, weather.stormFactor);
        gl.uniform1f(uAtlas.u_stormGlow, state.stormGlow);
        gl.uniform1f(uAtlas.u_stormGlowAzRad, state.stormGlowAzDeg * d2r);
        gl.uniform1f(uAtlas.u_rainIntensity, rainIntensity);
        gl.uniform1f(uAtlas.u_animTime, state.prefersReducedMotion ? 0 : state.animTimeSec);
        gl.uniform1f(uAtlas.u_cloudCover, cloudCoverNorm);
        gl.uniform2f(uAtlas.u_cloudTravel, travelX, travelZ);

        const eT = Math.max(0, Math.min(1, (2.0 - lighting.sunAlt) / 8.5));
        const defaultEmissive = eT * eT * (3 - 2 * eT);
        gl.uniform1f(uAtlas.u_emissiveLevel, state.emissiveLevel ?? defaultEmissive);
        gl.uniform1f(uAtlas.u_neonPower, state.neonPower ?? 1);
        gl.uniform1i(uAtlas.u_unlitMode, unlit);
        gl.uniform3f(uAtlas.u_rawMatteBg, bg[0], bg[1], bg[2]);
        gl.uniform1f(uAtlas.u_hdrGain, hdrGain);

        gl.bindVertexArray(quadVao);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      // 5. Final ACES Tone-Map + Linear->sRGB + Rain + Static IGN Dither
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, bw, bh);
      gl.disable(gl.BLEND);
      gl.useProgram(postProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, hdrTex);
      gl.uniform1i(uPost.u_sceneHdr, 0);
      gl.uniform2f(uPost.u_cssSize, camera.width, camera.height);
      gl.uniform2f(uPost.u_backingSize, bw, bh);
      gl.uniform1f(uPost.u_rainIntensity, state.prefersReducedMotion ? 0 : rainIntensity);
      // Scale rain streak brightness to solar altitude & moonlight so midnight rain never glares neon-white.
      const dayT = Math.max(0, Math.min(1, (lighting.sunAlt + 3) / 18));
      const goldT = Math.max(0, Math.min(1, (lighting.sunAlt + 5) / 7)) * (1 - Math.max(0, Math.min(1, (lighting.sunAlt - 6) / 14)));
      const moonLift = Math.max(0, Math.min(1, lighting.moonAlt / 25)) * lighting.moonFrac * 0.03;
      const rainR = 0.032 + dayT * 0.36 + goldT * 0.14 + moonLift;
      const rainG = 0.044 + dayT * 0.42 + goldT * 0.07 + moonLift * 1.1;
      const rainB = 0.072 + dayT * 0.48 - goldT * 0.03 + moonLift * 1.3;
      gl.uniform3f(uPost.u_rainTint, rainR, rainG, rainB);
      gl.uniform1f(uPost.u_windDirRad, windDirRad);
      gl.uniform1f(uPost.u_camYawRad, camera.yawDeg * d2r);
      gl.uniform1f(uPost.u_animTime, state.animTimeSec);
      gl.uniform1i(uPost.u_unlitMode, unlit);
      gl.uniform3f(uPost.u_rawMatteBg, bg[0], bg[1], bg[2]);
      gl.uniform1f(uPost.u_hdrGain, hdrGain);
      gl.bindVertexArray(quadVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.bindVertexArray(null);
      if (t0 > 0) lastDrawMs = performance.now() - t0;
      return true;
    },

    isContextLost: () => lost || gl.isContextLost(),
    getDiagnostics: () => ({
      floatLutSupported: lutUsesFloat,
      lutRebuilds,
      cloudRebuilds,
      atlasUploaded: Boolean(atlas?.albedoTex),
      starCount,
      lastDrawMs,
    }),

    destroy() {
      if (destroyed) return;
      destroyed = true;
      deleteResources();
      atlases.clear();
      atlas = null;
      canvas.width = 0;
      canvas.height = 0;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
