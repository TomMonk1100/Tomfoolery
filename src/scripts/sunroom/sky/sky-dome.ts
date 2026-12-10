/**
 * AAA WebGL2 Atmospheric Sky Dome + Canvas 2D Fallback Renderer
 * for the Breckenridge 360° Sky Window.
 *
 * Features:
 * - Exact camera metric alignment (`u_horizonY`, `u_usableSky`, `u_fovDeg`)
 * - Rayleigh + Henyey-Greenstein Mie solar aureole & corona
 * - Belt of Venus anti-solar arch & Earth's shadow wedge
 * - Bortle-3 midnight with 270° WNW Breckenridge skyglow
 * - True equatorial 3D cube-sphere procedural starfield (zero polar pinching,
 *   full 1.0x sidereal rotation, spectral tint, low-altitude scintillation)
 * - J2000-aligned Milky Way band, Great Rift dust lane, and Sagittarius core bulge
 * - Multi-layer clouds: domain-warped cirrus, Beer-Lambert + dual-lobe HG cumulus,
 *   2°..10° distant horizon cloud-bank mist, and localized lightning flash illumination
 * - Upgraded Canvas 2D fallback using dynamic `camera` projection & `uiScale`
 */

import { projectAltY, projectSkyPoint } from './camera';
import {
  BRECKENRIDGE_LAT,
  clamp,
  clamp01,
  lerp,
  lerpRgb,
  rgbStr,
  smoothstep,
  wrap180,
  wrap360,
  type RGB,
  type ResolvedSkyWeather,
  type SkyCameraMetrics,
  type SkyLighting,
} from './types';

const DEG2RAD = Math.PI / 180;
const LAT_RAD = BRECKENRIDGE_LAT * DEG2RAD;
const WNW_AZ_RAD = 270 * DEG2RAD;

export interface SkyDomeRenderer {
  render(
    camera: SkyCameraMetrics,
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
uniform float u_horizonY;
uniform float u_usableSky;
uniform float u_fovDeg;
uniform float u_windDirRad;
uniform float u_latRad;
uniform float u_cloudCover;
uniform float u_overcast;
uniform float u_storm;
uniform float u_lightning;
uniform float u_lightningAz;

const float PI = 3.14159265359;
const float FOUR_PI = 12.56637061436;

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

float fbm5(vec2 p) {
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

float hgPhase(float cosTheta, float g) {
  float g2 = g * g;
  float denom = max(1.0 + g2 - 2.0 * g * cosTheta, 0.0015);
  return (1.0 - g2) / (FOUR_PI * pow(denom, 1.5));
}

vec3 dirFromAzAlt(float azDeg, float altDeg) {
  float az = radians(azDeg);
  float alt = radians(altDeg);
  float ca = cos(alt);
  return vec3(ca * sin(az), sin(alt), ca * cos(az));
}

/**
 * Transforms horizon frame (x=East, y=Up, z=North) into J2000-style equatorial
 * Cartesian coordinates using observer latitude and full 1.0x local sidereal time.
 */
vec3 horizonToEquatorial(vec3 hDir, float latRad, float lstRad) {
  float sp = sin(latRad);
  float cp = cos(latRad);
  float uH = cp * hDir.y - sp * hDir.z;
  float vH = -hDir.x;
  float wH = sp * hDir.y + cp * hDir.z;

  float cl = cos(lstRad);
  float sl = sin(lstRad);
  return normalize(vec3(cl * uH + sl * vH, sl * uH - cl * vH, wH));
}

/**
 * Evaluates one layer of the 3D equiangular cube-sphere procedural starfield
 * with zero polar or zenith pinching, spectral B-V tint, and low-altitude scintillation.
 */
vec3 evalCubeStarLayer(
  vec3 eqDir,
  float cellsPerFace,
  float seedOffset,
  float densityThreshold,
  float pxPerDeg,
  float altDeg,
  float timeSec,
  float mwBoost
) {
  vec3 a = abs(eqDir);
  float faceId = 0.0;
  vec2 faceProj = vec2(0.0);
  float major = 1.0;

  if (a.x >= a.y && a.x >= a.z) {
    major = max(a.x, 1e-5);
    faceId = eqDir.x >= 0.0 ? 0.0 : 1.0;
    faceProj = vec2(eqDir.z * (eqDir.x >= 0.0 ? -1.0 : 1.0), eqDir.y);
  } else if (a.y >= a.x && a.y >= a.z) {
    major = max(a.y, 1e-5);
    faceId = eqDir.y >= 0.0 ? 2.0 : 3.0;
    faceProj = vec2(eqDir.x, eqDir.z * (eqDir.y >= 0.0 ? -1.0 : 1.0));
  } else {
    major = max(a.z, 1e-5);
    faceId = eqDir.z >= 0.0 ? 4.0 : 5.0;
    faceProj = vec2(eqDir.x * (eqDir.z >= 0.0 ? 1.0 : -1.0), eqDir.y);
  }

  vec2 equiang = atan(faceProj, vec2(major)) / (PI * 0.25);
  vec2 faceUv = clamp(equiang * 0.5 + 0.5, 0.0, 0.99999);
  vec2 grid = faceUv * cellsPerFace;
  vec2 cell = floor(grid);
  vec2 f = fract(grid);

  vec2 seedCoord = cell + vec2(faceId * 193.7 + seedOffset, faceId * 71.3 + seedOffset * 0.61);
  float seed = hash21(seedCoord);
  if (seed <= densityThreshold) {
    return vec3(0.0);
  }

  // Keep star centers strictly inside [0.18, 0.82] so disks never clip cube edges
  vec2 jitter = vec2(
    hash21(seedCoord + vec2(3.7, 11.2)),
    hash21(seedCoord + vec2(17.9, 5.4))
  ) * 0.64 + 0.18;

  float cellPx = (90.0 / cellsPerFace) * max(pxPerDeg, 1.0);
  float outerR = clamp(1.30 / cellPx, 0.045, 0.165);
  float innerR = outerR * 0.22;
  float dist = length(f - jitter);
  float core = smoothstep(outerR, innerR, dist);
  if (core <= 0.001) {
    return vec3(0.0);
  }

  float airmass = 1.0 - smoothstep(1.5, 28.0, altDeg);
  float twAmp = mix(0.07, 0.34, airmass);
  float tw = (1.0 - twAmp) + twAmp * sin(timeSec * (1.35 + seed * 3.1) + seed * 62.8318);

  float tempRand = hash21(seedCoord + vec2(29.1, 41.3));
  vec3 tint = mix(vec3(0.74, 0.85, 1.0), vec3(1.0, 0.89, 0.74), tempRand);
  float magNorm = clamp((seed - densityThreshold) / max(1.0 - densityThreshold, 0.001), 0.0, 1.0);
  float lum = mix(0.28, 1.0, pow(magNorm, 1.35)) * mwBoost;

  return tint * core * tw * lum;
}

void main() {
  float h = max(u_resolution.y, 1.0);
  float w = max(u_resolution.x, 1.0);
  float yPx = v_uv.y * h;

  float az = u_viewAz + (v_uv.x - 0.5) * u_fovDeg;
  float skyFrac = (u_horizonY - yPx) / max(u_usableSky, 40.0);
  float alt = skyFrac <= 0.0
    ? skyFrac * 90.0
    : 90.0 * pow(min(skyFrac, 1.35), 1.0 / 0.78);
  float altClamped = max(alt, -12.0);
  float altAbove = max(altClamped, 0.0);

  vec3 viewDir = dirFromAzAlt(az, altAbove);
  vec3 sunDir = dirFromAzAlt(u_sunAz, u_sunAlt);
  vec3 moonDir = dirFromAzAlt(u_moonAz, u_moonAlt);

  float cosSun = dot(viewDir, sunDir);
  float cosSunPos = max(cosSun, 0.0);

  float azRad = radians(az);
  float sunAzRad = radians(u_sunAz);
  float horizAlign = cos(azRad - sunAzRad);
  float sunward = smoothstep(-0.25, 1.0, horizAlign);
  float antiSun = smoothstep(0.1, -1.0, horizAlign);

  float altNorm = clamp(altAbove / 82.0, 0.0, 1.0);
  float horizonBand = exp(-altAbove * 0.085);

  // Solar altitude regime weights
  float dayW = smoothstep(-2.0, 22.0, u_sunAlt);
  float goldenUp = smoothstep(-6.0, 2.0, u_sunAlt);
  float goldenDown = 1.0 - smoothstep(6.0, 24.0, u_sunAlt);
  float goldenW = clamp(goldenUp * goldenDown * 1.25, 0.0, 1.0);
  float twilightW = smoothstep(-13.0, -3.5, u_sunAlt) * (1.0 - smoothstep(-3.0, 6.0, u_sunAlt));
  float nightW = smoothstep(1.0, -9.5, u_sunAlt);

  // 1. Midday West Texas cerulean -> pale limestone horizon
  vec3 dayZenith = vec3(0.118, 0.372, 0.665);
  vec3 dayMid = vec3(0.275, 0.530, 0.790);
  vec3 dayHorizon = vec3(0.795, 0.875, 0.938);
  vec3 daySky = mix(dayMid, dayZenith, pow(altNorm, 0.72));
  daySky = mix(daySky, dayHorizon, pow(max(1.0 - altNorm, 0.0), 2.45));
  daySky += vec3(0.14, 0.12, 0.08) * horizonBand * (0.35 + 0.65 * sunward);

  // 2. Golden Hour / Dawn directional gradient + Belt of Venus + Earth's shadow wedge
  vec3 goldZenith = mix(vec3(0.140, 0.250, 0.485), vec3(0.098, 0.158, 0.355), antiSun * 0.65);
  vec3 goldSunMid = vec3(0.855, 0.545, 0.495);
  vec3 goldSunHor = vec3(0.992, 0.702, 0.352);
  vec3 goldTerracotta = vec3(0.942, 0.468, 0.268);
  vec3 goldAntiHor = vec3(0.205, 0.280, 0.470);
  vec3 beltVenus = vec3(0.805, 0.535, 0.665);
  vec3 earthShadowCol = vec3(0.112, 0.162, 0.308);

  vec3 goldHorizon = mix(goldAntiHor, mix(goldTerracotta, goldSunHor, sunward), sunward);
  vec3 goldMid = mix(vec3(0.270, 0.370, 0.580), goldSunMid, sunward * 0.90);
  vec3 goldSky = mix(goldMid, goldZenith, smoothstep(0.08, 0.85, altNorm));
  goldSky = mix(goldSky, goldHorizon, pow(max(1.0 - altNorm, 0.0), 2.1));

  float venusArch = exp(-pow((altAbove - 7.5) / 5.8, 2.0)) * antiSun;
  goldSky = mix(goldSky, beltVenus, venusArch * 0.50);

  float earthShadowWedge = smoothstep(5.2, 0.0, altAbove) * antiSun;
  goldSky = mix(goldSky, earthShadowCol, earthShadowWedge * 0.36);

  // 3. Twilight cobalt bridge (with lingering Belt of Venus at higher solar depression)
  vec3 twiZenith = vec3(0.052, 0.092, 0.212);
  vec3 twiHor = mix(vec3(0.138, 0.205, 0.360), vec3(0.685, 0.360, 0.242), pow(sunward, 1.8));
  vec3 twiSky = mix(twiHor, twiZenith, smoothstep(0.0, 0.68, altNorm));
  twiSky = mix(twiSky, beltVenus * 0.72, venusArch * 0.26);
  twiSky = mix(twiSky, earthShadowCol * 0.82, earthShadowWedge * 0.24);

  // 4. Bortle-3 Night sky + Equatorial Milky Way + 270° WNW Breckenridge skyglow
  vec3 nightZenith = vec3(0.020, 0.038, 0.080);
  vec3 nightHorizon = vec3(0.072, 0.118, 0.210);
  vec3 nightSky = mix(nightHorizon, nightZenith, smoothstep(0.0, 0.62, altNorm));

  float wnwAlign = max(cos(azRad - radians(270.0)), 0.0);
  float townGlow = pow(wnwAlign, 4.0) * exp(-altAbove * 0.14);
  nightSky += vec3(0.21, 0.13, 0.07) * townGlow * 0.62;

  float cloudSkyAtten = 1.0 - smoothstep(0.32, 0.95, u_cloudCover) * 0.86;
  float pxPerDeg = w / max(u_fovDeg, 10.0);

  if (nightW > 0.025 && altClamped > 0.5) {
    vec3 eqDir = horizonToEquatorial(viewDir, u_latRad, u_lstRad);

    // J2000 Galactic coordinate frame in equatorial Cartesian space
    const vec3 galNorth = vec3(-0.86760, -0.19808, 0.45598);
    const vec3 galCenter = vec3(-0.05488, -0.87344, -0.48384);
    const vec3 galEast = vec3(0.49411, -0.44483, 0.74698);

    float galB = asin(clamp(dot(eqDir, galNorth), -1.0, 1.0));
    float galL = atan(dot(eqDir, galEast), dot(eqDir, galCenter) + 1e-6);
    float galAzWrap = galL;

    float mwBand = exp(-pow(galB / 0.24, 2.0)) * smoothstep(1.5, 19.0, altClamped);
    float coreBulge = exp(-pow(galAzWrap / 0.56, 2.0)) * exp(-pow(galB / 0.34, 2.0));

    // Seamless noise coordinates using cos/sin(galL) so there is zero ±PI seam
    vec2 mwCoordA = vec2(cos(galL) * 2.8 + sin(galL) * 1.3, galB * 7.5 + sin(galL) * 0.9);
    vec2 mwCoordB = vec2(sin(galL) * 6.4 - cos(galL) * 3.1, galB * 14.5 + 2.6);
    float mwCloud = fbm5(mwCoordA + vec2(2.0, 4.0));
    float mwFine = fbm5(mwCoordB + vec2(-1.4, 2.6));

    // Great Rift dark dust lane running from Centaurus through Sagittarius into Cygnus
    float riftStrength = smoothstep(-0.55, 0.05, galL) * (1.0 - smoothstep(1.35, 2.15, galL));
    float riftOffset = 0.026 * (mwCloud - 0.5) + 0.014 * sin(galL * 3.0);
    float mwRift = 1.0 - (0.36 + 0.38 * riftStrength) * exp(-pow((galB - riftOffset) / 0.054, 2.0));

    vec3 mwOuter = vec3(0.18, 0.25, 0.43);
    vec3 mwCoreCol = vec3(0.39, 0.33, 0.41);
    vec3 mwTint = mix(mwOuter, mwCoreCol, clamp(smoothstep(0.42, 0.85, mwCloud) * 0.65 + coreBulge * 0.75, 0.0, 1.0));
    float mwProfile = mwBand * (0.45 + 0.82 * mwCloud + 0.30 * mwFine) + coreBulge * 0.55 * smoothstep(2.0, 16.0, altClamped);
    vec3 mwColor = mwTint * mwProfile * mwRift;

    nightSky += mwColor * nightW * cloudSkyAtten * 1.18;

    // Two-scale 3D cube-sphere starfield (zero pinching anywhere on celestial sphere)
    if (altClamped > 1.5) {
      float hFadeA = smoothstep(1.5, 11.5, altClamped);
      float hFadeB = smoothstep(3.0, 16.0, altClamped);
      vec3 starsA = evalCubeStarLayer(eqDir, 120.0, 19.3, 0.83, pxPerDeg, altClamped, u_cloudTime, 1.0 + mwBand * 0.45);
      vec3 starsB = evalCubeStarLayer(eqDir, 240.0, 71.2, 0.86, pxPerDeg, altClamped, u_cloudTime, 0.42 * (1.0 + mwBand * 0.95));
      nightSky += (starsA * hFadeA + starsB * hFadeB) * nightW * cloudSkyAtten;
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

  // Henyey-Greenstein solar aureole & corona (attenuated by u_overcast and u_cloudCover)
  float cloudSunAtten = 1.0 - smoothstep(0.35, 1.0, u_cloudCover) * 0.58;
  float sunVisible = smoothstep(-6.0, 4.0, u_sunAlt) * (1.0 - u_overcast * 0.76) * cloudSunAtten;
  float hgAureole = hgPhase(cosSun, 0.68) * 0.28 + hgPhase(cosSun, 0.86) * 0.055;
  float hgCorona = hgPhase(cosSun, 0.945) * 0.016;
  vec3 mieColor = mix(vec3(1.0, 0.66, 0.32), vec3(1.0, 0.95, 0.85), dayW);
  sky += mieColor * (hgAureole + hgCorona) * sunVisible * (0.48 + 0.72 * goldenW + 0.22 * dayW);

  // Subtle lunar HG glow at night
  float moonVis = smoothstep(-2.0, 8.0, u_moonAlt) * nightW * (0.25 + 0.75 * u_moonFrac) * (1.0 - u_overcast * 0.65) * (1.0 - smoothstep(0.45, 1.0, u_cloudCover) * 0.5);
  float cosMoon = dot(viewDir, moonDir);
  float moonGlow = hgPhase(cosMoon, 0.82) * 0.036;
  sky += vec3(0.34, 0.42, 0.58) * moonGlow * moonVis;

  // 5. Volumetric-Feeling Multi-Layer Clouds
  if (altClamped > 0.2) {
    vec2 cloudPlane = viewDir.xz / (max(viewDir.y, 0.04) + 0.18);
    vec2 windVec = vec2(sin(u_windDirRad), cos(u_windDirRad));
    vec2 windPerp = vec2(-windVec.y, windVec.x);
    vec2 wind = windVec * u_cloudTime * 0.016;

    float cover = clamp(u_cloudCover + u_storm * 0.25, 0.0, 1.0);
    float covOpacity = smoothstep(0.02, 0.22, cover) * mix(0.45, 1.0, cover);

    // Layer A: Domain-warped high wispy cirrus streaks aligned with upper wind
    vec2 cirrusCoord = vec2(dot(cloudPlane, windVec) * 0.55, dot(cloudPlane, windPerp) * 2.25);
    float ciWarp = fbm5(cirrusCoord * 0.85 + wind * 0.35);
    float ciWarp2 = fbm5(cirrusCoord * 1.45 - vec2(ciWarp * 0.7, -ciWarp * 0.45) + wind * 0.65);
    float cirrusRaw = fbm5(cirrusCoord * 1.75 + vec2(ciWarp * 0.55, ciWarp2 * 0.45) + wind * 0.9);
    float cirrusFade = smoothstep(3.5, 19.0, altClamped);
    float clearSkyWhisper = (1.0 - nightW * 0.72) * 0.34;
    float cirrusOpacity = max(covOpacity, clearSkyWhisper);
    float cirrusAlpha = smoothstep(mix(0.58, 0.36, cover), mix(0.82, 0.66, cover), cirrusRaw) * cirrusFade * 0.48 * cirrusOpacity;

    // Layer B: Sculpted West Texas cumulus with Beer-Lambert absorption & dual-lobe HG silver-lining
    float c1 = fbm5(cloudPlane * 0.95 + wind);
    float c2 = fbm5(cloudPlane * 2.15 - wind * 0.55 + vec2(5.2, 1.9));
    float c3 = fbm5(cloudPlane * 4.35 + wind * 1.15 + vec2(11.4, 3.7));
    float densityRaw = c1 * 0.58 + c2 * 0.29 + c3 * 0.13;
    float horizonFade = smoothstep(0.6, 10.5, altClamped);

    float cloudThreshLow = mix(0.65, 0.23, cover);
    float cloudThreshHigh = mix(0.84, 0.56, cover);
    float cloudDensity = smoothstep(cloudThreshLow, cloudThreshHigh, densityRaw) * covOpacity;
    float opticalDepth = cloudDensity * mix(1.4, 3.2, cover + u_storm * 0.35);
    float beerAlpha = (1.0 - exp(-opticalDepth * 1.55)) * horizonFade * 0.95;

    // Directional shadow march toward sun for lit tops & shadowed undersides
    vec2 sunHorizDir = normalize(sunDir.xz + vec2(1e-5, 2e-5));
    float densitySun = fbm5((cloudPlane + sunHorizDir * 0.105) * 0.95 + wind) * 0.58 + c2 * 0.29 + c3 * 0.13;
    float sunOptical = max(densitySun - cloudThreshLow, 0.0) * 3.4;
    float beerLight = exp(-sunOptical * 1.15);
    float rimLit = clamp((densityRaw - densitySun) * 4.2 + 0.52, 0.0, 1.0);
    float topHighlight = smoothstep(0.48, 0.76, densityRaw) * smoothstep(2.0, 26.0, altClamped);

    // Dual-lobe Henyey-Greenstein scattering (crisp forward silver-lining + soft back-scatter)
    float hgDual = hgPhase(cosSun, 0.74) * 0.45 + hgPhase(cosSun, -0.22) * 0.55;
    float silverLining = clamp(hgDual * 0.38, 0.0, 1.45) * (1.0 - cloudDensity * 0.55) * smoothstep(-5.0, 6.0, u_sunAlt) * (1.0 - u_overcast * 0.65);
    float moonSilver = clamp(hgPhase(cosMoon, 0.76) * 0.18, 0.0, 0.75) * moonVis * (1.0 - cloudDensity * 0.5);

    vec3 dayCloudBase = vec3(0.60, 0.68, 0.80);
    vec3 dayCloudRim = vec3(1.00, 0.98, 0.94);
    vec3 goldCloudBase = vec3(0.48, 0.31, 0.43);
    vec3 goldCloudCoral = vec3(0.96, 0.55, 0.40);
    vec3 goldCloudRim = vec3(1.00, 0.84, 0.52);
    vec3 nightCloudBase = vec3(0.055, 0.088, 0.155);
    vec3 nightCloudRim = vec3(0.24, 0.32, 0.48);

    vec3 cGold = mix(goldCloudCoral, goldCloudRim, clamp(rimLit * 0.75 + silverLining * 0.55, 0.0, 1.0));
    vec3 cBase = (dayCloudBase * dayW + goldCloudBase * (goldenW + twilightW * 0.75) + nightCloudBase * nightW) / totalW;
    vec3 cRim = (dayCloudRim * dayW + cGold * (goldenW + twilightW * 0.75) + nightCloudRim * nightW) / totalW;

    if (u_storm > 0.01) {
      vec3 stormBase = mix(vec3(0.12, 0.15, 0.22), vec3(0.04, 0.06, 0.11), nightW);
      vec3 stormRim = mix(vec3(0.30, 0.35, 0.45), vec3(0.13, 0.17, 0.25), nightW);
      cBase = mix(cBase, stormBase, u_storm * 0.86);
      cRim = mix(cRim, stormRim, u_storm * 0.82);
    }

    float nightCloudAtten = mix(1.0, 0.28 + 0.44 * u_moonFrac + u_storm * 0.22, nightW);

    // Layer C: Distant horizon cloud-bank mist hugging 2°..10° altitude
    float mistBand = smoothstep(0.4, 2.8, altClamped) * (1.0 - smoothstep(7.2, 13.0, altClamped));
    float mistNoise = fbm5(vec2(azRad * 3.8 + u_cloudTime * 0.008 * sin(u_windDirRad), altClamped * 0.35));
    float mistAlpha = mistBand * smoothstep(0.30, 0.76, mistNoise) * (0.14 + 0.34 * cover) * (1.0 - nightW * 0.45);
    vec3 mistCol = mix(cBase, cRim, 0.42 + 0.35 * sunward);
    sky = mix(sky, mistCol, mistAlpha * nightCloudAtten);

    // Composite Layer A (Cirrus)
    vec3 cirrusCol = mix(cBase, cRim, 0.84);
    sky = mix(sky, cirrusCol, cirrusAlpha * nightCloudAtten * 0.85);

    // Composite Layer B (Cumulus)
    float litFactor = clamp(rimLit * 0.62 * beerLight + topHighlight * 0.26 + silverLining * 0.55 + moonSilver * 0.45, 0.0, 1.0);
    vec3 cloudCol = mix(cBase, cRim, litFactor);
    cloudCol += mix(vec3(1.0, 0.76, 0.45), vec3(1.0, 0.96, 0.88), dayW) * silverLining * 0.24;
    cloudCol += vec3(0.42, 0.52, 0.72) * moonSilver * 0.22;
    sky = mix(sky, cloudCol, beerAlpha * nightCloudAtten);

    // Localized thunderstorm lightning cloud-flash glow
    if (u_lightning > 0.005) {
      float flashAlign = pow(max(cos(azRad - radians(u_lightningAz)), 0.0), 3.0);
      float flashAlt = smoothstep(0.5, 22.0, altClamped) * (1.0 - smoothstep(42.0, 78.0, altClamped));
      float flashCloud = 0.28 + 0.72 * max(beerAlpha, mistAlpha);
      sky += vec3(0.74, 0.84, 1.0) * u_lightning * (0.28 + 0.60 * flashAlign) * flashCloud * flashAlt;
    }
  }

  if (alt < 0.0) {
    float subFade = smoothstep(0.0, -14.0, alt);
    sky = mix(sky, sky * 0.45 + vec3(0.02, 0.03, 0.05), subFade * 0.7);
  }

  // Screen-space dithering eliminates 8-bit sky gradient banding on 4K displays
  float dither = (hash21(gl_FragCoord.xy + vec2(fract(u_cloudTime * 3.17) * 19.0)) - 0.5) / 255.0;
  fragColor = vec4(clamp(sky + vec3(dither), 0.0, 1.0), 1.0);
}
`;

function hgPhaseJS(cosTheta: number, g: number): number {
  const g2 = g * g;
  const denom = Math.max(1 + g2 - 2 * g * cosTheta, 0.0015);
  return (1 - g2) / (4 * Math.PI * Math.pow(denom, 1.5));
}

function mix3(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number
): [number, number, number] {
  const k = clamp01(t);
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

/**
 * Computes the atmospheric horizon RGB color (0..255) at `azDeg`, matching
 * the WebGL2 sky dome shader at `alt = 0°` so `panorama-relight.ts` and
 * `living-world.ts` stay seamlessly unified with the sky horizon.
 */
export function sampleHorizonRgb(
  azDeg: number,
  lighting: SkyLighting,
  weather: ResolvedSkyWeather
): RGB {
  const { sunAlt, sunAz } = lighting;
  const azRad = wrap360(azDeg) * DEG2RAD;
  const sunAzRad = wrap360(sunAz) * DEG2RAD;
  const sunAltRad = sunAlt * DEG2RAD;

  const horizAlign = Math.cos(azRad - sunAzRad);
  const sunward = smoothstep(-0.25, 1.0, horizAlign);
  const antiSun = smoothstep(0.1, -1.0, horizAlign);

  const dayW = smoothstep(-2.0, 22.0, sunAlt);
  const goldenUp = smoothstep(-6.0, 2.0, sunAlt);
  const goldenDown = 1.0 - smoothstep(6.0, 24.0, sunAlt);
  const goldenW = clamp01(goldenUp * goldenDown * 1.25);
  const twilightW = smoothstep(-13.0, -3.5, sunAlt) * (1.0 - smoothstep(-3.0, 6.0, sunAlt));
  const nightW = smoothstep(1.0, -9.5, sunAlt);
  const totalW = dayW + goldenW + twilightW + nightW + 0.0001;

  // 1. Midday horizon
  const dayWarm = 0.35 + 0.65 * sunward;
  const daySky: [number, number, number] = [
    0.795 + 0.14 * dayWarm,
    0.875 + 0.12 * dayWarm,
    0.938 + 0.08 * dayWarm,
  ];

  // 2. Golden hour / dawn horizon + Belt of Venus tail + Earth's shadow wedge
  const goldSunHor: [number, number, number] = [0.992, 0.702, 0.352];
  const goldTerracotta: [number, number, number] = [0.942, 0.468, 0.268];
  const goldAntiHor: [number, number, number] = [0.205, 0.280, 0.470];
  const beltVenus: [number, number, number] = [0.805, 0.535, 0.665];
  const earthShadowCol: [number, number, number] = [0.112, 0.162, 0.308];

  let goldSky = mix3(goldAntiHor, mix3(goldTerracotta, goldSunHor, sunward), sunward);
  const venusAtHor = Math.exp(-Math.pow(-7.5 / 5.8, 2)) * antiSun;
  goldSky = mix3(goldSky, beltVenus, venusAtHor * 0.50);
  goldSky = mix3(goldSky, earthShadowCol, antiSun * 0.36);

  // 3. Twilight bridge horizon
  let twiSky = mix3([0.138, 0.205, 0.360], [0.685, 0.360, 0.242], Math.pow(sunward, 1.8));
  twiSky = mix3(twiSky, [beltVenus[0] * 0.72, beltVenus[1] * 0.72, beltVenus[2] * 0.72], venusAtHor * 0.26);
  twiSky = mix3(twiSky, [earthShadowCol[0] * 0.82, earthShadowCol[1] * 0.82, earthShadowCol[2] * 0.82], antiSun * 0.24);

  // 4. Bortle-3 night horizon + 270° WNW Breckenridge skyglow
  const wnwAlign = Math.max(Math.cos(azRad - WNW_AZ_RAD), 0);
  const townGlow = Math.pow(wnwAlign, 4.0);
  const nightSky: [number, number, number] = [
    0.072 + 0.21 * townGlow * 0.62,
    0.118 + 0.13 * townGlow * 0.62,
    0.210 + 0.07 * townGlow * 0.62,
  ];

  let r = (daySky[0] * dayW + goldSky[0] * goldenW + twiSky[0] * twilightW + nightSky[0] * nightW) / totalW;
  let g = (daySky[1] * dayW + goldSky[1] * goldenW + twiSky[1] * twilightW + nightSky[1] * nightW) / totalW;
  let b = (daySky[2] * dayW + goldSky[2] * goldenW + twiSky[2] * twilightW + nightSky[2] * nightW) / totalW;

  // Overcast atmospheric wash
  if (weather.overcastFactor > 0.005) {
    const ocGoldWeight = goldenW + twilightW * 0.75;
    const ocR = (0.62 * dayW + 0.46 * ocGoldWeight + 0.05 * nightW) / totalW;
    const ocG = (0.67 * dayW + 0.40 * ocGoldWeight + 0.07 * nightW) / totalW;
    const ocB = (0.74 * dayW + 0.44 * ocGoldWeight + 0.12 * nightW) / totalW;
    const k = weather.overcastFactor * 0.46;
    r = lerp(r, ocR, k);
    g = lerp(g, ocG, k);
    b = lerp(b, ocB, k);
  }

  // Henyey-Greenstein solar aureole & corona contribution along horizon
  const cloudCoverNorm = clamp01(weather.cloudCover / 100);
  const cloudSunAtten = 1 - smoothstep(0.35, 1.0, cloudCoverNorm) * 0.58;
  const sunVisible = smoothstep(-6.0, 4.0, sunAlt) * (1 - weather.overcastFactor * 0.76) * cloudSunAtten;
  if (sunVisible > 0.001) {
    const cosSun = horizAlign * Math.cos(sunAltRad);
    const hgAureole = hgPhaseJS(cosSun, 0.68) * 0.28 + hgPhaseJS(cosSun, 0.86) * 0.055;
    const hgCorona = hgPhaseJS(cosSun, 0.945) * 0.016;
    const mieWeight = (hgAureole + hgCorona) * sunVisible * (0.48 + 0.72 * goldenW + 0.22 * dayW);
    r += lerp(1.0, 1.0, dayW) * mieWeight;
    g += lerp(0.66, 0.95, dayW) * mieWeight;
    b += lerp(0.32, 0.85, dayW) * mieWeight;
  }

  return [
    Math.round(clamp01(r) * 255),
    Math.round(clamp01(g) * 255),
    Math.round(clamp01(b) * 255),
  ];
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

export function createSkyDomeRenderer(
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
  let uHorizonY: WebGLUniformLocation | null = null;
  let uUsableSky: WebGLUniformLocation | null = null;
  let uFovDeg: WebGLUniformLocation | null = null;
  let uWindDirRad: WebGLUniformLocation | null = null;
  let uLatRad: WebGLUniformLocation | null = null;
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
      if (!prog) {
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        return false;
      }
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
      uHorizonY = gl.getUniformLocation(prog, 'u_horizonY');
      uUsableSky = gl.getUniformLocation(prog, 'u_usableSky');
      uFovDeg = gl.getUniformLocation(prog, 'u_fovDeg');
      uWindDirRad = gl.getUniformLocation(prog, 'u_windDirRad');
      uLatRad = gl.getUniformLocation(prog, 'u_latRad');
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
    camera: SkyCameraMetrics,
    viewAz: number,
    lighting: SkyLighting,
    cloudTime: number,
    lstRad: number,
    weather: ResolvedSkyWeather,
    lightningPulse: number,
    lightningAz: number
  ) => {
    const { width, height, dpr, horizonY, usableSky, fovDeg, uiScale, pxPerDeg } = camera;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const { sunAlt, sunAz, dayFactor, goldenFactor, nightFactor } = lighting;
    const sunDelta = Math.abs(wrap180(viewAz - sunAz));
    const sunward = clamp01(1 - sunDelta / 120);
    const antiSun = smoothstep(100, 175, sunDelta);
    const coverNorm = clamp01(weather.cloudCover / 100);
    const halfFovMargin = fovDeg * 0.5 + 24;

    // Vertical sky gradient
    const zenithDay: RGB = [30, 95, 170];
    const zenithGold: RGB = [32, 56, 116];
    const zenithNight: RGB = [5, 10, 20];
    const zenith = lerpRgb(
      lerpRgb(zenithNight, zenithGold, clamp01(goldenFactor + dayFactor * 0.4)),
      zenithDay,
      dayFactor
    );

    const horCenter = sampleHorizonRgb(viewAz, lighting, weather);
    const grad = ctx.createLinearGradient(0, 0, 0, horizonY + Math.round(28 * uiScale));
    grad.addColorStop(0, rgbStr(zenith));
    if (goldenFactor > 0.15) {
      const midCol = lerpRgb([69, 94, 148], [218, 139, 126], sunward);
      grad.addColorStop(0.55, rgbStr(midCol));
    }
    grad.addColorStop(1, rgbStr(horCenter));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Horizontal sunward / anti-solar horizon color sweep across FOV (smoothly blended)
    const leftHor = sampleHorizonRgb(viewAz - fovDeg * 0.45, lighting, weather);
    const rightHor = sampleHorizonRgb(viewAz + fovDeg * 0.45, lighting, weather);
    const hBandTop = projectAltY(20, camera);
    const bandH = Math.max(20 * uiScale, horizonY - hBandTop);
    const bandRx = Math.max(width * 0.56, 120 * uiScale);

    const drawHorEdgeSweep = (xEdge: number, edgeCol: RGB) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width, horizonY);
      ctx.clip();
      ctx.translate(xEdge, horizonY);
      ctx.scale(1, bandH / bandRx);
      const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, bandRx);
      rg.addColorStop(0, rgbStr(edgeCol, 0.78));
      rg.addColorStop(0.55, rgbStr(edgeCol, 0.34));
      rg.addColorStop(1, rgbStr(edgeCol, 0));
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, bandRx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    drawHorEdgeSweep(0, leftHor);
    drawHorEdgeSweep(width, rightHor);

    if (height > horizonY) {
      const subGrad = ctx.createLinearGradient(0, horizonY, width, horizonY);
      subGrad.addColorStop(0, rgbStr(leftHor));
      subGrad.addColorStop(0.5, rgbStr(horCenter));
      subGrad.addColorStop(1, rgbStr(rightHor));
      ctx.fillStyle = subGrad;
      ctx.fillRect(0, horizonY, width, height - horizonY);
    }

    // Belt of Venus anti-solar tint & subtle Earth's shadow wedge during dawn/dusk
    if (goldenFactor > 0.08) {
      const antiAz = wrap360(sunAz + 180);
      const antiProj = projectSkyPoint(antiAz, 7.5, viewAz, camera);
      if (Math.abs(antiProj.deltaAz) <= halfFovMargin + 50) {
        const venusSpan = Math.max(width * 0.55, fovDeg * 0.45 * pxPerDeg);
        const venusH = Math.max(24 * uiScale, usableSky * 0.14);
        const vg = ctx.createRadialGradient(
          antiProj.x,
          antiProj.y,
          venusH * 0.15,
          antiProj.x,
          antiProj.y,
          venusSpan
        );
        const vAlpha = 0.42 * goldenFactor * (1 - weather.overcastFactor * 0.7);
        vg.addColorStop(0, `rgba(205,136,170,${vAlpha.toFixed(3)})`);
        vg.addColorStop(0.6, `rgba(180,122,158,${(vAlpha * 0.4).toFixed(3)})`);
        vg.addColorStop(1, 'rgba(180,122,158,0)');
        ctx.fillStyle = vg;
        ctx.fillRect(0, Math.max(0, antiProj.y - venusH * 1.4), width, venusH * 2.8);

        if (antiSun > 0.05) {
          const shadowTop = projectAltY(5.2, camera);
          const sg = ctx.createLinearGradient(0, shadowTop, 0, horizonY);
          sg.addColorStop(0, 'rgba(28,41,78,0)');
          sg.addColorStop(1, `rgba(28,41,78,${(0.32 * goldenFactor * antiSun).toFixed(3)})`);
          ctx.fillStyle = sg;
          ctx.fillRect(0, shadowTop, width, horizonY - shadowTop);
        }
      }
    }

    if (weather.overcastFactor > 0.01) {
      const washCol = lerpRgb(
        lerpRgb([14, 19, 32], [116, 102, 112], goldenFactor),
        [158, 171, 189],
        dayFactor
      );
      ctx.fillStyle = rgbStr(washCol, weather.overcastFactor * 0.45);
      ctx.fillRect(0, 0, width, height);
    }

    // Solar aureole glow
    if (sunAlt > -6) {
      const sunProj = projectSkyPoint(sunAz, Math.max(sunAlt, -2), viewAz, camera);
      const glowR = Math.max(width, height) * 0.55;
      const sunGlow = ctx.createRadialGradient(
        sunProj.x,
        sunProj.y,
        4 * uiScale,
        sunProj.x,
        sunProj.y,
        glowR
      );
      const glowCol: RGB = goldenFactor > 0.35 ? [255, 178, 92] : [255, 242, 210];
      const atten = (1 - weather.overcastFactor * 0.72) * (1 - smoothstep(0.35, 1, coverNorm) * 0.55);
      sunGlow.addColorStop(0, rgbStr(glowCol, 0.5 * smoothstep(-6, 6, sunAlt) * atten));
      sunGlow.addColorStop(1, rgbStr(glowCol, 0));
      ctx.fillStyle = sunGlow;
      ctx.fillRect(0, 0, width, horizonY + Math.round(20 * uiScale));
    }

    // Rotated Milky Way band aligned to sidereal time in 2D fallback
    if (nightFactor > 0.2 && coverNorm < 0.9) {
      const gcRa = 266.405 * DEG2RAD;
      const gcDec = -28.936 * DEG2RAD;
      const hAngle = lstRad - gcRa;
      const sinAlt =
        Math.sin(LAT_RAD) * Math.sin(gcDec) +
        Math.cos(LAT_RAD) * Math.cos(gcDec) * Math.cos(hAngle);
      const gcAlt = Math.asin(clamp(sinAlt, -1, 1)) / DEG2RAD;
      const gcAz = wrap360(
        Math.atan2(
          -Math.cos(gcDec) * Math.sin(hAngle),
          Math.sin(gcDec) * Math.cos(LAT_RAD) - Math.cos(gcDec) * Math.sin(LAT_RAD) * Math.cos(hAngle)
        ) / DEG2RAD
      );

      const bandAz = wrap360(gcAz + 15 * Math.sin(lstRad * 0.5));
      const bandProj = projectSkyPoint(bandAz, clamp(gcAlt + 28, 18, 65), viewAz, camera);
      const mwHalfH = Math.max(42 * uiScale, usableSky * 0.22);
      const mwAlpha = 0.22 * nightFactor * (1 - coverNorm * 0.85);
      const bandTilt = -0.45 - 0.25 * Math.sin(lstRad);

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width, horizonY);
      ctx.clip();
      ctx.translate(clamp(bandProj.x, -width * 0.35, width * 1.35), bandProj.y);
      ctx.rotate(bandTilt);
      const mwGrad = ctx.createLinearGradient(0, -mwHalfH, 0, mwHalfH);
      mwGrad.addColorStop(0, 'rgba(62,78,122,0)');
      mwGrad.addColorStop(0.5, `rgba(74,90,136,${mwAlpha.toFixed(3)})`);
      mwGrad.addColorStop(1, 'rgba(62,78,122,0)');
      ctx.fillStyle = mwGrad;
      ctx.fillRect(-width * 1.5, -mwHalfH, width * 3, mwHalfH * 2);
      ctx.restore();
    }

    let cloudShadowCol: RGB = lerpRgb(
      lerpRgb([18, 28, 48], [138, 86, 110], goldenFactor),
      [154, 174, 204],
      dayFactor
    );
    let cloudLitCol: RGB = lerpRgb(
      lerpRgb([64, 84, 124], [255, 198, 122], goldenFactor),
      [255, 251, 242],
      dayFactor
    );
    if (weather.stormFactor > 0.01) {
      const stormBase = lerpRgb([14, 18, 30], [34, 42, 58], dayFactor);
      const stormRim = lerpRgb([36, 46, 68], [80, 94, 118], dayFactor);
      cloudShadowCol = lerpRgb(cloudShadowCol, stormBase, weather.stormFactor * 0.85);
      cloudLitCol = lerpRgb(cloudLitCol, stormRim, weather.stormFactor * 0.8);
    }

    const nightCloudScale = lerp(
      1.0,
      0.30 + 0.40 * lighting.moonFrac + weather.stormFactor * 0.22,
      nightFactor
    );
    const covOpacity = smoothstep(0.02, 0.25, coverNorm) * lerp(0.45, 1.12, coverNorm);
    const windSign = Math.sin(weather.windDirectionDeg * DEG2RAD) >= 0 ? 1 : -1;

    // Distant horizon cloud-bank mist hugging 2°..10° altitude
    const mistTop = projectAltY(10, camera);
    const mistBot = projectAltY(1, camera);
    const mistAlpha = (0.12 + 0.28 * coverNorm) * nightCloudScale;
    if (mistAlpha > 0.01 && mistBot > mistTop) {
      const mistGrad = ctx.createLinearGradient(0, mistTop, 0, mistBot);
      const mistCol = lerpRgb(cloudShadowCol, cloudLitCol, 0.45);
      mistGrad.addColorStop(0, rgbStr(mistCol, 0));
      mistGrad.addColorStop(0.55, rgbStr(mistCol, mistAlpha));
      mistGrad.addColorStop(1, rgbStr(mistCol, 0));
      ctx.fillStyle = mistGrad;
      ctx.fillRect(0, mistTop, width, mistBot - mistTop);
    }

    // High wispy cirrus streaks scaled by uiScale and projected via projectSkyPoint
    const cirrusAlpha =
      lerp(0.14, 0.28, dayFactor + goldenFactor * 0.65) * nightCloudScale * Math.max(covOpacity, 0.25);
    const cirrusCount = Math.round(lerp(3, 12, coverNorm));
    for (let i = 0; i < cirrusCount; i++) {
      const baseAz = wrap360(
        i * (360 / Math.max(1, cirrusCount)) + 11 + windSign * cloudTime * 0.45
      );
      const altDeg = 22 + ((i * 29) % 44);
      const proj = projectSkyPoint(baseAz, altDeg, viewAz, camera);
      if (Math.abs(proj.deltaAz) > halfFovMargin) continue;

      const rw = (72 + (i % 3) * 28) * uiScale;
      const rh = (5.5 + (i % 2) * 3.5) * uiScale;
      const cg = ctx.createRadialGradient(0, 0, Math.max(1, uiScale), 0, 0, rw);
      cg.addColorStop(0, rgbStr(cloudLitCol, cirrusAlpha));
      cg.addColorStop(1, rgbStr(cloudLitCol, 0));

      ctx.save();
      ctx.translate(proj.x, proj.y);
      ctx.rotate(-0.08 + (i % 3) * 0.04);
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Layered multi-puff West Texas cumulus banks scaled by uiScale & projected via projectSkyPoint
    const cumulusAlpha = clamp01(
      lerp(0.28, 0.56, dayFactor + goldenFactor * 0.6) * nightCloudScale * covOpacity
    );
    const bankCount = Math.round(lerp(0, 18, clamp01(coverNorm + weather.stormFactor * 0.25)));
    for (let i = 0; i < bankCount; i++) {
      const baseAz = wrap360(
        i * (360 / Math.max(1, bankCount)) + windSign * cloudTime * 0.72 + (i % 3) * 5
      );
      const altDeg = 9 + ((i * 37) % 34);
      const proj = projectSkyPoint(baseAz, altDeg, viewAz, camera);
      if (Math.abs(proj.deltaAz) > halfFovMargin) continue;

      const span = (48 + (i % 4) * 18) * lerp(0.85, 1.32, coverNorm) * uiScale;
      const sunShift = Math.sin((sunAz - baseAz) * DEG2RAD) * 7 * uiScale;
      const hScale = uiScale;

      const puffs: ReadonlyArray<readonly [number, number, number, number, boolean]> = [
        [-span * 0.44, 4 * hScale, span * 0.42, 11 * hScale, false],
        [span * 0.42, 5 * hScale, span * 0.38, 10 * hScale, false],
        [0, 3 * hScale, span * 0.54, 14 * hScale, false],
        [-span * 0.22 + sunShift * 0.4, -5 * hScale, span * 0.36, 12 * hScale, true],
        [span * 0.16 + sunShift * 0.5, -7 * hScale, span * 0.40, 14 * hScale, true],
      ];

      for (const [ox, oy, rx, ry, isTop] of puffs) {
        const px = proj.x + ox;
        const py = proj.y + oy;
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
      const flashProj = projectSkyPoint(lightningAz, 22, viewAz, camera);
      const flashGrad = ctx.createRadialGradient(
        flashProj.x,
        flashProj.y,
        8 * uiScale,
        flashProj.x,
        flashProj.y,
        Math.max(width, height) * 0.75
      );
      flashGrad.addColorStop(0, `rgba(205, 224, 255, ${(lightningPulse * 0.48).toFixed(3)})`);
      flashGrad.addColorStop(1, `rgba(180, 205, 255, ${(lightningPulse * 0.12).toFixed(3)})`);
      ctx.fillStyle = flashGrad;
      ctx.fillRect(0, 0, width, horizonY);
    }

    ctx.restore();
  };

  return {
    render(
      camera,
      viewAz,
      lighting,
      cloudTime,
      lstRad,
      weather,
      lightningPulse,
      lightningAz,
      sceneFallbackCtx
    ) {
      if (gl && program && vao && !contextLost) {
        const w = Math.max(1, Math.round(camera.width * camera.dpr));
        const h = Math.max(1, Math.round(camera.height * camera.dpr));
        gl.viewport(0, 0, w, h);
        gl.useProgram(program);
        gl.bindVertexArray(vao);
        gl.uniform2f(uRes, camera.width, camera.height);
        gl.uniform1f(uViewAz, viewAz);
        gl.uniform1f(uSunAz, lighting.sunAz);
        gl.uniform1f(uSunAlt, lighting.sunAlt);
        gl.uniform1f(uMoonAz, lighting.moonAz);
        gl.uniform1f(uMoonAlt, lighting.moonAlt);
        gl.uniform1f(uMoonFrac, lighting.moonFrac);
        gl.uniform1f(uCloudTime, cloudTime);
        gl.uniform1f(uLstRad, lstRad);
        gl.uniform1f(uHorizonY, camera.horizonY);
        gl.uniform1f(uUsableSky, camera.usableSky);
        gl.uniform1f(uFovDeg, camera.fovDeg);
        gl.uniform1f(uWindDirRad, weather.windDirectionDeg * DEG2RAD);
        gl.uniform1f(uLatRad, LAT_RAD);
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
            camera,
            viewAz,
            lighting,
            cloudTime,
            lstRad,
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
