/**
 * Canonical GLSL ES 3.00 camera ray & safe math helpers shared across all
 * Sky Window v2 WebGL2 shaders.
 *
 * Guarantees exact CPU <-> GPU parity at integer and fractional DPR:
 *   vec2 uv = gl_FragCoord.xy / u_backingSize;   // bottom-left origin in WebGL
 *   float xCss = uv.x * u_cssSize.x;
 *   float yCss = (1.0 - uv.y) * u_cssSize.y;     // top-left CSS origin, flipped ONCE
 *   vec3 ray = normalize(u_camForward + u_camRight * (xCss - cx)/u_focalPx + u_camUp * (cy - yCss)/u_focalPx);
 *
 * Also avoids GLSL ES 3.00 undefined behavior:
 *   - No descending-edge `smoothstep(high, low, x)` — use `oneMinusSmoothstep(low, high, x)`.
 *   - No `pow(signedValue, 2.0)` — use `sq(x)`.
 */

export const GLSL_CAMERA_AND_MATH = /* glsl */ `
const float PI = 3.14159265359;
const float TWO_PI = 6.28318530718;
const float FOUR_PI = 12.56637061436;
const float DEG2RAD = 0.01745329252;
const float RAD2DEG = 57.2957795131;

uniform vec2 u_cssSize;
uniform vec2 u_backingSize;
uniform float u_focalPx;
uniform vec3 u_camForward;
uniform vec3 u_camRight;
uniform vec3 u_camUp;

float sq(float x) {
  return x * x;
}

float oneMinusSmoothstep(float edgeLow, float edgeHigh, float x) {
  return 1.0 - smoothstep(edgeLow, edgeHigh, x);
}

/** Returns CSS pixel coordinates (top-left origin) matching CPU RectilinearCamera. */
vec2 fragToCssPx(vec2 fragCoord) {
  vec2 uv = fragCoord / max(u_backingSize, vec2(1.0));
  return vec2(uv.x * u_cssSize.x, (1.0 - uv.y) * u_cssSize.y);
}

/** Computes exact world ENU unit ray (x=East, y=Up, z=North) for this fragment. */
vec3 fragToWorldRay(vec2 fragCoord) {
  vec2 css = fragToCssPx(fragCoord);
  vec2 center = u_cssSize * 0.5;
  float rx = (css.x - center.x) / max(u_focalPx, 1.0);
  float ry = (center.y - css.y) / max(u_focalPx, 1.0);
  return normalize(u_camForward + u_camRight * rx + u_camUp * ry);
}

/** Projects a world ENU direction to CSS pixel coordinates; returns z <= 0 in .z if behind camera. */
vec3 projectWorldDirToCss(vec3 dir) {
  float z = dot(dir, u_camForward);
  if (z <= 1e-4) {
    return vec3(-1e6, -1e6, z);
  }
  vec2 center = u_cssSize * 0.5;
  float x = center.x + u_focalPx * dot(dir, u_camRight) / z;
  float y = center.y - u_focalPx * dot(dir, u_camUp) / z;
  return vec3(x, y, z);
}

vec3 dirFromAzAltDeg(float azDeg, float altDeg) {
  float a = azDeg * DEG2RAD;
  float p = altDeg * DEG2RAD;
  float cp = cos(p);
  return vec3(cp * sin(a), sin(p), cp * cos(a));
}

float wrap360(float deg) {
  float m = mod(deg, 360.0);
  return m < 0.0 ? m + 360.0 : m;
}

/** Converts ENU ray to (azDeg, altDeg). Safe near zenith pole. */
vec2 rayToAzAltDeg(vec3 ray) {
  float alt = asin(clamp(ray.y, -1.0, 1.0)) * RAD2DEG;
  float horiz = length(ray.xz);
  float az = horiz < 1e-5 ? 0.0 : wrap360(atan(ray.x, ray.z) * RAD2DEG);
  return vec2(az, alt);
}

/** Linear sRGB -> sRGB transfer (applied strictly ONCE at final output). */
vec3 linearToSrgb(vec3 c) {
  vec3 safe = max(c, vec3(0.0));
  vec3 lo = safe * 12.92;
  vec3 hi = 1.055 * pow(max(safe, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), safe));
}

/** sRGB -> Linear sRGB transfer for sampled art textures. */
vec3 srgbToLinear(vec3 c) {
  vec3 safe = max(c, vec3(0.0));
  vec3 lo = safe / 12.92;
  vec3 hi = pow(max((safe + 0.055) / 1.055, vec3(1e-6)), vec3(2.4));
  return mix(lo, hi, step(vec3(0.04045), safe));
}

/** Static Interleaved Gradient Noise dither (zero temporal shimmer, mobile-safe without sin() banding). */
float staticDither(vec2 fragCoord) {
  float ign = fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
  return (ign - 0.5) / 255.0;
}

/** Restrained ACES-inspired filmic tone curve for linear HDR sky lighting. */
vec3 acesToneMap(vec3 x) {
  vec3 safe = max(x, vec3(0.0));
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((safe * (a * safe + b)) / (safe * (c * safe + d) + e), 0.0, 1.0);
}
`;
