/**
 * Photorealistic WebGL2 optical surface shaders for the Tomfoolery latte art simulator.
 *
 * Coordinate convention:
 * - Vertex shader emits a fullscreen triangle from gl_VertexID (no VBO required)
 *   with v_uv in [0, 1] y-down so (0, 0) is top-left of the cup, matching milk.ts.
 * - Tangent space matches v_uv: +X right, +Y down, +Z out toward the camera.
 *   Upper-left key light has negative X, negative Y, positive Z.
 */

export const LATTE_VERT_SHADER = `#version 300 es
precision highp float;

out vec2 v_uv;

void main() {
  vec2 pos = vec2(
    float((gl_VertexID & 1) << 2) - 1.0,
    float((gl_VertexID & 2) << 1) - 1.0
  );
  vec2 uv = pos * 0.5 + 0.5;
  v_uv = vec2(uv.x, 1.0 - uv.y);
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

export const LATTE_FRAG_SHADER = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;

in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_foamTex;
uniform sampler2D u_flowTex;
uniform sampler2D u_waveTex;
uniform int u_packed8;
uniform float u_foamSize;
uniform float u_showInk;
uniform int u_sceneMode;
uniform vec2 u_jugPos;
uniform float u_jugHigh;
uniform float u_jugAlpha;
uniform float u_time;

const float PI = 3.14159265359;

float sq(float x) {
  return x * x;
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float sum = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    sum += amp * valueNoise(p);
    p = rot * p * 2.03 + vec2(17.1, 31.7);
    amp *= 0.5;
  }
  return sum;
}

vec4 sampleFlow(vec2 uv) {
  vec4 f = texture(u_flowTex, clamp(uv, vec2(0.0), vec2(1.0)));
  if (u_packed8 == 1) {
    f.rg = f.rg * 2.0 - 1.0;
  }
  return f;
}

vec4 sampleWave(vec2 uv) {
  vec4 w = texture(u_waveTex, clamp(uv, vec2(0.0), vec2(1.0)));
  if (u_packed8 == 1) {
    w.r = (w.r - 0.5) * 0.5;
    w.gb = w.gb * 2.0 - 1.0;
  }
  return w;
}

vec4 catmullWeights(float t) {
  float t2 = t * t;
  float t3 = t2 * t;
  return 0.5 * vec4(
    -t + 2.0 * t2 - t3,
    2.0 - 5.0 * t2 + 3.0 * t3,
    t + 4.0 * t2 - 3.0 * t3,
    -t2 + t3
  );
}

/** Clamped 16-tap Catmull-Rom sampler for razor-smooth foam & ink contours. */
vec4 sampleFoamBicubic(vec2 uv) {
  float sz = max(u_foamSize, 16.0);
  int maxIdx = int(sz) - 1;
  vec2 tc = clamp(uv * sz - 0.5, vec2(0.0), vec2(sz - 1.001));
  ivec2 i0 = ivec2(floor(tc));
  vec2 f = tc - vec2(i0);

  vec4 wx = catmullWeights(f.x);
  vec4 wy = catmullWeights(f.y);

  int x0 = clamp(i0.x - 1, 0, maxIdx);
  int x1 = clamp(i0.x, 0, maxIdx);
  int x2 = clamp(i0.x + 1, 0, maxIdx);
  int x3 = clamp(i0.x + 2, 0, maxIdx);

  vec4 s00 = vec4(0.0);
  vec4 s10 = vec4(0.0);
  vec4 s01 = vec4(0.0);
  vec4 s11 = vec4(0.0);
  vec4 accum = vec4(0.0);
  for (int j = -1; j <= 2; j++) {
    float wj = (j == -1) ? wy.x : (j == 0) ? wy.y : (j == 1) ? wy.z : wy.w;
    int cy = clamp(i0.y + j, 0, maxIdx);
    vec4 t0 = texelFetch(u_foamTex, ivec2(x0, cy), 0);
    vec4 t1 = texelFetch(u_foamTex, ivec2(x1, cy), 0);
    vec4 t2 = texelFetch(u_foamTex, ivec2(x2, cy), 0);
    vec4 t3 = texelFetch(u_foamTex, ivec2(x3, cy), 0);
    if (j == 0) {
      s00 = t1;
      s10 = t2;
    } else if (j == 1) {
      s01 = t1;
      s11 = t2;
    }
    vec4 row = t0 * wx.x + t1 * wx.y + t2 * wx.z + t3 * wx.w;
    accum += row * wj;
  }
  vec4 lo = min(min(s00, s10), min(s01, s11));
  vec4 hi = max(max(s00, s10), max(s01, s11));
  return clamp(accum, lo, hi);
}

/** Multi-scale organic crema-vein detector across fine & broad pour layer boundaries. */
vec4 analyzeCremaVein(vec2 uv, vec2 matP) {
  vec2 nOff = vec2(fbm(matP * 14.0 + vec2(3.7, 1.9)), fbm(matP * 14.0 + vec2(11.3, 8.4))) - 0.5;
  vec2 wuv = uv + nOff * 0.0036;
  float r1 = 0.0048 * mix(0.84, 1.20, nOff.x + 0.5);
  float r2 = 0.0155 * mix(0.84, 1.20, nOff.y + 0.5);

  vec3 c0 = texture(u_foamTex, clamp(wuv, vec2(0.0), vec2(1.0))).rgb;
  vec3 fine = c0 * 1.15;

  fine += texture(u_foamTex, clamp(wuv + vec2(r1, 0.0), vec2(0.0), vec2(1.0))).rgb;
  fine += texture(u_foamTex, clamp(wuv + vec2(-r1, 0.0), vec2(0.0), vec2(1.0))).rgb;
  fine += texture(u_foamTex, clamp(wuv + vec2(0.0, r1), vec2(0.0), vec2(1.0))).rgb;
  fine += texture(u_foamTex, clamp(wuv + vec2(0.0, -r1), vec2(0.0), vec2(1.0))).rgb;

  float d1 = r1 * 0.7071;
  fine += texture(u_foamTex, clamp(wuv + vec2(d1, d1), vec2(0.0), vec2(1.0))).rgb;
  fine += texture(u_foamTex, clamp(wuv + vec2(-d1, d1), vec2(0.0), vec2(1.0))).rgb;
  fine += texture(u_foamTex, clamp(wuv + vec2(d1, -d1), vec2(0.0), vec2(1.0))).rgb;
  fine += texture(u_foamTex, clamp(wuv + vec2(-d1, -d1), vec2(0.0), vec2(1.0))).rgb;

  float fineSecond = (fine.r + fine.g + fine.b) - max(fine.r, max(fine.g, fine.b)) - min(fine.r, min(fine.g, fine.b));

  float d2 = r2 * 0.7071;
  vec3 outer =
    texture(u_foamTex, clamp(wuv + vec2(r2, 0.0), vec2(0.0), vec2(1.0))).rgb +
    texture(u_foamTex, clamp(wuv + vec2(-r2, 0.0), vec2(0.0), vec2(1.0))).rgb +
    texture(u_foamTex, clamp(wuv + vec2(0.0, r2), vec2(0.0), vec2(1.0))).rgb +
    texture(u_foamTex, clamp(wuv + vec2(0.0, -r2), vec2(0.0), vec2(1.0))).rgb +
    texture(u_foamTex, clamp(wuv + vec2(d2, d2), vec2(0.0), vec2(1.0))).rgb +
    texture(u_foamTex, clamp(wuv + vec2(-d2, d2), vec2(0.0), vec2(1.0))).rgb +
    texture(u_foamTex, clamp(wuv + vec2(d2, -d2), vec2(0.0), vec2(1.0))).rgb +
    texture(u_foamTex, clamp(wuv + vec2(-d2, -d2), vec2(0.0), vec2(1.0))).rgb;

  vec3 broad = fine * 0.42 + outer * 0.58;
  float broadSecond = (broad.r + broad.g + broad.b) - max(broad.r, max(broad.g, broad.b)) - min(broad.r, min(broad.g, broad.b));
  if (fineSecond <= 1e-4 && broadSecond <= 1e-4) {
    return vec4(0.0);
  }
  float thirdCrowding = min(outer.r, min(outer.g, outer.b));
  float outerMilk = clamp((outer.r + outer.g + outer.b) * 0.125, 0.0, 1.0);

  float r3 = 0.036;
  float d3 = r3 * 0.7071;
  vec3 far =
    texture(u_foamTex, clamp(wuv + vec2(r3, 0.0), vec2(0.0), vec2(1.0))).rgb +
    texture(u_foamTex, clamp(wuv + vec2(-r3, 0.0), vec2(0.0), vec2(1.0))).rgb +
    texture(u_foamTex, clamp(wuv + vec2(0.0, r3), vec2(0.0), vec2(1.0))).rgb +
    texture(u_foamTex, clamp(wuv + vec2(0.0, -r3), vec2(0.0), vec2(1.0))).rgb +
    texture(u_foamTex, clamp(wuv + vec2(d3, d3), vec2(0.0), vec2(1.0))).rgb +
    texture(u_foamTex, clamp(wuv + vec2(-d3, d3), vec2(0.0), vec2(1.0))).rgb +
    texture(u_foamTex, clamp(wuv + vec2(d3, -d3), vec2(0.0), vec2(1.0))).rgb +
    texture(u_foamTex, clamp(wuv + vec2(-d3, -d3), vec2(0.0), vec2(1.0))).rgb;
  float farMilk = clamp((far.r + far.g + far.b) * 0.125, 0.0, 1.0);
  float cremaReach = 1.0 - smoothstep(0.50, 0.98, farMilk);
  float nearCrema = 1.0 - smoothstep(0.45, 0.95, outerMilk);
  float edgeOpen = clamp(nearCrema * 0.72 + cremaReach * 0.55, 0.0, 1.0);

  return vec4(fineSecond, broadSecond, thirdCrowding, edgeOpen);
}

/** Analytical & low-tap 3D liquid + microfoam surface gradient for normals. */
vec2 surfaceGradient(vec2 uv, vec2 cp, float r, float mC, float eps) {
  // Cup wall capillary meniscus analytical derivative rising gently near the rim.
  vec2 gradMeniscus = vec2(0.0);
  if (r > 0.88) {
    float dmdr = 0.33 * pow(max(r - 0.88, 1e-5) / 0.12, 1.2);
    gradMeniscus = dmdr * (cp / max(r, 1e-5)) * 2.0;
  }

  // Pillowy low-pass raised microfoam dome gradient directly from 4 +-o1 + 4 +-o2 taps.
  float o1 = 0.012;
  float d2 = 0.025 * 0.7071;
  float mXp = clamp(dot(texture(u_foamTex, clamp(uv + vec2(o1, 0.0), vec2(0.0), vec2(1.0))).rgb, vec3(1.0)), 0.0, 1.0);
  float mXn = clamp(dot(texture(u_foamTex, clamp(uv - vec2(o1, 0.0), vec2(0.0), vec2(1.0))).rgb, vec3(1.0)), 0.0, 1.0);
  float mYp = clamp(dot(texture(u_foamTex, clamp(uv + vec2(0.0, o1), vec2(0.0), vec2(1.0))).rgb, vec3(1.0)), 0.0, 1.0);
  float mYn = clamp(dot(texture(u_foamTex, clamp(uv - vec2(0.0, o1), vec2(0.0), vec2(1.0))).rgb, vec3(1.0)), 0.0, 1.0);
  vec2 gradNear = vec2(mXp - mXn, mYp - mYn) / (2.0 * o1);

  float mPP = clamp(dot(texture(u_foamTex, clamp(uv + vec2(d2, d2), vec2(0.0), vec2(1.0))).rgb, vec3(1.0)), 0.0, 1.0);
  float mNP = clamp(dot(texture(u_foamTex, clamp(uv + vec2(-d2, d2), vec2(0.0), vec2(1.0))).rgb, vec3(1.0)), 0.0, 1.0);
  float mPN = clamp(dot(texture(u_foamTex, clamp(uv + vec2(d2, -d2), vec2(0.0), vec2(1.0))).rgb, vec3(1.0)), 0.0, 1.0);
  float mNN = clamp(dot(texture(u_foamTex, clamp(uv + vec2(-d2, -d2), vec2(0.0), vec2(1.0))).rgb, vec3(1.0)), 0.0, 1.0);
  vec2 gradBroad = vec2(mPP - mNP + mPN - mNN, mPP + mNP - mPN - mNN) / (4.0 * d2);
  vec2 gradFoam = gradNear * 0.0044 + gradBroad * 0.0020;

  // Satin micro-bubble perturbation gradient (silky wet steamed milk, smoother gloss on crema).
  float satinAmp = mix(0.00028, 0.00046, smoothstep(0.18, 0.72, mC));
  float sXp = valueNoise((uv + vec2(eps, 0.0)) * 185.0) * 0.62 + valueNoise((uv + vec2(eps, 0.0)) * 350.0) * 0.38;
  float sXn = valueNoise((uv - vec2(eps, 0.0)) * 185.0) * 0.62 + valueNoise((uv - vec2(eps, 0.0)) * 350.0) * 0.38;
  float sYp = valueNoise((uv + vec2(0.0, eps)) * 185.0) * 0.62 + valueNoise((uv + vec2(0.0, eps)) * 350.0) * 0.38;
  float sYn = valueNoise((uv - vec2(0.0, eps)) * 185.0) * 0.62 + valueNoise((uv - vec2(0.0, eps)) * 350.0) * 0.38;
  vec2 gradSatin = vec2(sXp - sXn, sYp - sYn) * (satinAmp / (2.0 * eps));

  // Slight cocoa/toothpick etching trough indentation gradient.
  vec2 gradInk = vec2(0.0);
  if (u_showInk > 0.001) {
    float iXp = texture(u_foamTex, clamp(uv + vec2(eps, 0.0), vec2(0.0), vec2(1.0))).a;
    float iXn = texture(u_foamTex, clamp(uv - vec2(eps, 0.0), vec2(0.0), vec2(1.0))).a;
    float iYp = texture(u_foamTex, clamp(uv + vec2(0.0, eps), vec2(0.0), vec2(1.0))).a;
    float iYn = texture(u_foamTex, clamp(uv - vec2(0.0, eps), vec2(0.0), vec2(1.0))).a;
    gradInk = vec2(iXp - iXn, iYp - iYn) * (-u_showInk * 0.0022 / (2.0 * eps));
  }

  // Critically-damped surface meniscus & pour stream dimple wave gradient.
  float wXp = sampleWave(uv + vec2(eps, 0.0)).r;
  float wXn = sampleWave(uv - vec2(eps, 0.0)).r;
  float wYp = sampleWave(uv + vec2(0.0, eps)).r;
  float wYn = sampleWave(uv - vec2(0.0, eps)).r;
  vec2 gradWave = vec2(wXp - wXn, wYp - wYn) * (0.022 / (2.0 * eps));

  return gradMeniscus + gradFoam + gradSatin + gradInk + gradWave;
}

float dGgx(float nDotH, float rough) {
  float a = rough * rough;
  float a2 = a * a;
  float denom = nDotH * nDotH * (a2 - 1.0) + 1.0;
  return a2 / max(PI * denom * denom, 1e-5);
}

float gSchlickGgx(float nDotX, float rough) {
  float r = rough + 1.0;
  float k = (r * r) / 8.0;
  return nDotX / max(nDotX * (1.0 - k) + k, 1e-5);
}

float gSmith(float nDotV, float nDotL, float rough) {
  return gSchlickGgx(nDotV, rough) * gSchlickGgx(nDotL, rough);
}

vec3 fSchlick(float cosTheta, vec3 f0) {
  float m = clamp(1.0 - cosTheta, 0.0, 1.0);
  return f0 + (1.0 - f0) * pow(max(m, 1e-5), 5.0);
}

/** Soft rounded-rectangle overhead window reflection lobe. */
float windowReflection(vec3 R, vec2 center, vec2 halfExt, float rough) {
  if (R.z <= 0.05) return 0.0;
  vec2 proj = R.xy / max(R.z, 0.15);
  vec2 d = abs(proj - center) - halfExt;
  float boxDist = length(max(d, vec2(0.0))) + min(max(d.x, d.y), 0.0);
  float feather = 0.13 + rough * 0.90;
  return 1.0 - smoothstep(-feather * 0.25, feather, boxDist);
}

/** Crisp, round procedural meniscus micro-bubbles. */
vec2 bubbleLayer(vec2 uv, float scale, float densityCutoff, float seedOffset) {
  vec2 g = uv * scale;
  vec2 id = floor(g);
  vec2 lc = fract(g);
  vec2 rnd = hash22(id + seedOffset);
  float keep = hash12(id * 1.37 + seedOffset * 7.1);
  if (keep < densityCutoff) return vec2(0.0);

  vec2 center = mix(vec2(0.26), vec2(0.74), rnd);
  float radius = mix(0.11, 0.22, hash12(id + 41.3 + seedOffset));
  float dist = length(lc - center) / max(radius, 1e-5);
  if (dist > 1.25) return vec2(0.0);

  // Dark amber ring + pinpoint upper-left specular catchlight.
  float ring = (1.0 - smoothstep(0.68, 1.15, dist)) * smoothstep(0.32, 0.78, dist);
  float capDist = length(lc - (center + vec2(-0.26, -0.30) * radius)) / max(radius, 1e-5);
  float glint = 1.0 - smoothstep(0.16, 0.44, capDist);
  return vec2(ring, glint);
}

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h);
}

float pitcherShadowMask(vec2 uv) {
  if (u_jugAlpha <= 0.001) return 0.0;
  float h = clamp(u_jugHigh, 0.0, 1.0);

  // Light is upper-left -> shadow casts down-right (+x, +y).
  vec2 castShift = vec2(0.06 + 0.095 * h, 0.03 + 0.08 * h);
  vec2 bodyOffset = vec2(0.135, 0.035);
  vec2 bodyCenter = u_jugPos + castShift + bodyOffset;

  vec2 q = uv - bodyCenter;
  float ang = 0.26;
  float cs = cos(ang);
  float sn = sin(ang);
  vec2 rq = vec2(cs * q.x + sn * q.y, -sn * q.x + cs * q.y);
  vec2 radii = vec2(0.125 + 0.015 * h, 0.092 + 0.015 * h);
  float dBody = (length(rq / radii) - 1.0) * min(radii.x, radii.y);

  // Spout neck extending toward the pour stream shadow anchor.
  vec2 spoutTip = u_jugPos + castShift * 0.72;
  float dSpout = sdSegment(uv, spoutTip, bodyCenter - vec2(0.06, 0.015)) - (0.022 + 0.008 * h);

  float d = min(dBody, dSpout);
  float penumbra = 0.042 + 0.078 * h;
  float mask = 1.0 - smoothstep(-0.01, penumbra, d);
  return mask * clamp(u_jugAlpha, 0.0, 1.0) * mix(0.46, 0.24, h);
}

vec3 srgbToLinear(vec3 c) {
  return pow(max(c, vec3(1e-5)), vec3(2.2));
}

vec3 linearToSrgb(vec3 c) {
  return pow(max(c, vec3(1e-5)), vec3(1.0 / 2.2));
}

/** C1-continuous highlight shoulder rolloff preserving calibrated midtones. */
vec3 filmicShoulder(vec3 x) {
  x = max(x, vec3(0.0));
  vec3 hi = 1.0 - 0.15 * exp(-(x - 0.85) / 0.15);
  vec3 mask = step(vec3(0.85), x);
  return mix(x, hi, mask);
}

void main() {
  vec2 p = v_uv * 2.0 - 1.0;
  float r = length(p);
  float aa = clamp(fwidth(r), 0.0015, 0.025);
  float discAlpha = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
  if (discAlpha <= 0.001) discard;

  // 1. Sample advection, blending, veil & waves.
  vec4 flow = sampleFlow(v_uv);
  vec2 disp = flow.rg;
  vec2 matP = (v_uv + disp) * 2.0 - 1.0;
  float matR = length(matP);
  if (matR > 0.992) {
    matP *= 0.992 / max(matR, 1e-5);
  }

  // 2. Domain-warped swirled espresso crema.
  float mr = length(matP);
  float ma = mr > 1e-5 ? atan(matP.y, matP.x) : 0.0;
  vec2 qWarp = vec2(fbm(matP * 4.2 + vec2(1.7, 9.2)), fbm(matP * 4.2 + vec2(8.3, 2.8)));
  float turn = ma + mr * 1.9 + (qWarp.x - 0.5) * 1.35;
  vec2 swirlVec = vec2(cos(turn), sin(turn));
  vec2 tigerCoord = matP * 3.6 + swirlVec * (0.95 + mr * 1.45) + (qWarp - 0.5) * 2.4 +
    vec2(fbm(matP * 7.2 + 3.1), fbm(matP * 7.2 + 11.7)) * 0.95;

  float tiger = fbm(tigerCoord * vec2(1.38, 0.92));
  float fleckDetail = fbm(matP * 24.0 + fbm(matP * 10.0) * 1.6);
  float tigerMix = tiger * 0.72 + fleckDetail * 0.28;

  float darkTiger = smoothstep(0.51, 0.77, tigerMix) * smoothstep(0.04, 0.28, mr);
  float honeyStreak = (1.0 - smoothstep(0.24, 0.48, tiger)) * 0.85 +
    smoothstep(0.56, 0.82, fbm(matP * 8.5 + vec2(5.2, 1.7))) * 0.35;

  vec3 cremaBase = vec3(0.73, 0.44, 0.19);
  vec3 cremaMahogany = vec3(0.32, 0.14, 0.05);
  vec3 cremaHoney = vec3(0.89, 0.62, 0.31);

  vec3 cremaSrgb = mix(cremaBase, cremaHoney, clamp(honeyStreak * 0.68, 0.0, 1.0));
  cremaSrgb = mix(cremaSrgb, cremaMahogany, clamp(darkTiger * 0.78, 0.0, 1.0));
  cremaSrgb += (fleckDetail - 0.5) * vec3(0.065, 0.042, 0.020);

  // High-pour subsurface cafe-au-lait marbling.
  float marbNoise = fbm(matP * 7.2 + vec2(2.3, 8.1));
  float highBlend = clamp(flow.b, 0.0, 1.0);
  float wisp = clamp(highBlend * (0.60 + 0.62 * marbNoise) + smoothstep(0.35, 0.88, highBlend) * 0.24, 0.0, 1.0);
  vec3 auLaitSrgb = mix(vec3(0.82, 0.59, 0.35), vec3(0.90, 0.73, 0.50), marbNoise);
  cremaSrgb = mix(cremaSrgb, auLaitSrgb, smoothstep(0.04, 0.90, wisp) * 0.86);

  // 3. Bicubic microfoam layers + organic veil + rosetta/tulip crema veins.
  vec4 foam = sampleFoamBicubic(v_uv);
  float m = clamp(foam.r + foam.g + foam.b, 0.0, 1.0);

  float microGrain = valueNoise(v_uv * 165.0) * 0.6 + valueNoise(v_uv * 320.0) * 0.4;
  float edgeJitter = (microGrain - 0.5) * 0.06 * smoothstep(0.02, 0.25, m) * (1.0 - smoothstep(0.55, 0.85, m));
  float mEdge = clamp(m + edgeJitter, 0.0, 1.0);
  vec3 goldEdgeSrgb = mix(vec3(0.86, 0.65, 0.38), cremaSrgb * 1.12, 0.24);
  vec3 milkIvorySrgb = vec3(0.99, 0.968, 0.935) - vec3(0.011, 0.015, 0.020) * (1.0 - microGrain);

  vec3 surfSrgb = mix(cremaSrgb, goldEdgeSrgb, smoothstep(0.02, 0.42, mEdge) * 0.92);
  surfSrgb = mix(surfSrgb, milkIvorySrgb, smoothstep(0.24, 0.84, mEdge));

  // Delicate monotonic leading-edge caramel blush driven by veil.
  float veilNoise = fbm(matP * 9.5 + vec2(14.2, 4.7));
  float veilAmount = clamp(flow.a * (0.38 + 0.62 * veilNoise), 0.0, 1.0) *
    smoothstep(0.24, 0.84, m) * 0.30;
  surfSrgb = mix(surfSrgb, mix(cremaSrgb, vec3(0.86, 0.62, 0.35), 0.45), veilAmount);

  vec4 waveData = sampleWave(v_uv);
  float entrained = clamp(waveData.a, 0.0, 1.0);

  // Tapered rosetta & tulip crema folds along entrained layer boundaries.
  if (m > 0.14) {
    vec4 vein = analyzeCremaVein(v_uv, matP);
    if (vein.x > 1e-4 || vein.y > 1e-4) {
      float rimFade = 1.0 - 0.86 * smoothstep(0.76, 0.95, r);
      float veinOrganic = mix(0.72, 1.16, fbm(matP * 11.5 + vec2(3.1, 7.4)));
      float crowdingFade = 1.0 - 0.88 * smoothstep(0.14, 0.95, vein.z);
      float foldMask = smoothstep(0.08, 0.62, entrained);
      float showBase = smoothstep(0.18, 0.58, m) * rimFade;

      // Smooth peaked bell curves (zero flat-topped noodle plateaus!).
      float fineNorm = clamp(vein.x / 3.9, 0.0, 1.0);
      float broadNorm = clamp(vein.y / 3.6, 0.0, 1.0);
      float fineBell = pow(max(fineNorm, 1e-5), 1.55);
      float broadBell = pow(max(broadNorm, 1e-5), 1.15);

      // Taper strongly: wide & rich where crema funnels in from outside, feathery whisper deep inside foam.
      float edgeTaper = mix(0.28, 1.18, vein.w);

      // Layer A: wide, buttery vanilla-latte shoulder blending softly into leaf ivory.
      float creamyHalo = broadBell * showBase * (0.20 + 0.58 * foldMask) * mix(0.65, 1.15, vein.w);
      vec3 vanillaCreamSrgb = mix(vec3(0.94, 0.83, 0.67), cremaSrgb * 1.16, 0.28);
      surfSrgb = mix(surfSrgb, vanillaCreamSrgb, clamp(creamyHalo * 0.66, 0.0, 1.0));

      // Layer B: soft feathered golden-caramel crema ribbon (no abrupt wall).
      float veinShow = showBase * foldMask * crowdingFade * veinOrganic * edgeTaper;
      float cremaChannel = fineBell * veinShow;
      vec3 caramelVeinSrgb = mix(vec3(0.84, 0.61, 0.35), cremaSrgb * 1.08, 0.42);
      surfSrgb = mix(surfSrgb, caramelVeinSrgb, clamp(cremaChannel * 0.72, 0.0, 1.0));

      // Layer C: rich toasted-amber espresso depth ONLY along open-flank / fresh-press folds.
      float deepMask = smoothstep(0.35, 0.90, entrained) * mix(0.22, 1.0, vein.w);
      float cremaCore = pow(max(fineBell, 1e-5), 1.75) * veinShow * deepMask;
      vec3 espressoFoldSrgb = mix(vec3(0.62, 0.36, 0.17), cremaSrgb * 0.84, 0.50);
      surfSrgb = mix(surfSrgb, espressoFoldSrgb, clamp(cremaCore * 0.58, 0.0, 1.0));
    }
  }

  // 4. Capillary-diffused cocoa / toothpick ink.
  float ink = foam.a * clamp(u_showInk, 0.0, 1.0);
  if (ink > 0.005) {
    float inkGrain = (fleckDetail - 0.5) * 0.14 + (microGrain - 0.5) * 0.08;
    float haloCover = smoothstep(0.02, 0.55, ink) * 0.95;
    float coreCover = smoothstep(0.30, 0.92, ink);
    vec3 haloCol = vec3(0.68, 0.41, 0.18) + vec3(0.09, 0.06, 0.03) * inkGrain;
    vec3 coreCol = vec3(0.28, 0.12, 0.045) + vec3(0.06, 0.04, 0.02) * inkGrain;
    surfSrgb = mix(surfSrgb, clamp(mix(haloCol, coreCol, coreCover), 0.0, 1.0), haloCover);
  }

  // 5. Analytical 3D normal map from liquid/foam heightfield.
  float eps = 1.0 / max(u_foamSize, 64.0);
  vec2 gradH = surfaceGradient(v_uv, p, r, m, eps);
  vec3 N = normalize(vec3(-gradH.x, -gradH.y, 1.0));
  vec3 V = normalize(vec3(-p.x * 0.34, -p.y * 0.34, 1.0));
  float nDotV = max(dot(N, V), 1e-4);

  // 6. Scene-aware PBR lighting, window softbox, & bokeh reflections.
  vec3 keyDir;
  vec3 keyColor;
  vec3 ambientTop;
  vec3 ambientWarm;
  vec2 winCenter;
  vec2 winExt;
  float winStrength;

  if (u_sceneMode == 1) {
    // Desk daylight: bright upper-left window + warm wooden desk bounce.
    keyDir = normalize(vec3(-0.60, -0.54, 0.59));
    keyColor = vec3(1.12, 1.06, 0.98);
    ambientTop = vec3(0.34, 0.35, 0.38);
    ambientWarm = vec3(0.28, 0.21, 0.14);
    winCenter = vec2(-0.26, -0.24);
    winExt = vec2(0.19, 0.13);
    winStrength = 0.27;
  } else if (u_sceneMode == 2) {
    // Night cozy desk: indigo twilight + warm amber desk lamp + fairy bokeh + cyan bounce.
    keyDir = normalize(vec3(-0.46, -0.58, 0.67));
    keyColor = vec3(1.02, 0.72, 0.42);
    ambientTop = vec3(0.15, 0.17, 0.28);
    ambientWarm = vec3(0.19, 0.12, 0.08);
    winCenter = vec2(-0.22, -0.25);
    winExt = vec2(0.14, 0.10);
    winStrength = 0.12;
  } else if (u_sceneMode == 3) {
    // Portrait / Tom's indoor desk lamp.
    keyDir = normalize(vec3(-0.56, -0.48, 0.67));
    keyColor = vec3(1.10, 0.90, 0.68);
    ambientTop = vec3(0.27, 0.24, 0.21);
    ambientWarm = vec3(0.26, 0.18, 0.12);
    winCenter = vec2(-0.24, -0.22);
    winExt = vec2(0.17, 0.12);
    winStrength = 0.22;
  } else {
    // Mode 0: live / classic studio daylight tabletop.
    keyDir = normalize(vec3(-0.52, -0.58, 0.63));
    keyColor = vec3(1.06, 1.00, 0.92);
    ambientTop = vec3(0.32, 0.34, 0.38);
    ambientWarm = vec3(0.25, 0.19, 0.13);
    winCenter = vec2(-0.24, -0.26);
    winExt = vec2(0.18, 0.12);
    winStrength = 0.24;
  }

  // Crisp un-stretched meniscus micro-bubbles (masked off white microfoam).
  float bubbleVis = (1.0 - smoothstep(0.28, 0.68, m)) *
    smoothstep(0.15, 0.94, r) * (1.0 - smoothstep(0.982, 0.998, r));
  float rimCluster = smoothstep(0.83, 0.96, r);
  float cutA = mix(0.965, 0.48, rimCluster);
  float cutB = mix(0.975, 0.58, rimCluster);
  vec2 bA = bubbleLayer(v_uv, 128.0, cutA, 0.0);
  vec2 bB = bubbleLayer(v_uv, 204.0, cutB, 19.3);
  float bubbleRing = clamp((bA.x + bB.x) * bubbleVis, 0.0, 1.0);
  float bubbleGlint = clamp((bA.y + bB.y) * bubbleVis, 0.0, 1.0);
  surfSrgb = mix(surfSrgb, vec3(0.22, 0.09, 0.03), bubbleRing * 0.65);

  vec3 albedo = srgbToLinear(surfSrgb);

  // Roughness: glossy wet crema (0.13), wet-paint satin microfoam (0.21), wet meniscus (0.09).
  float rough = mix(0.13, 0.21, smoothstep(0.18, 0.72, m));
  rough = mix(rough, 0.09, smoothstep(0.86, 0.985, r));

  // Pitcher shadow mask attenuates direct key & specular.
  float jugShadow = pitcherShadowMask(v_uv);
  float directVis = 1.0 - jugShadow;

  vec3 H = normalize(keyDir + V);
  float nDotL = max(dot(N, keyDir), 0.0);
  float nDotH = max(dot(N, H), 0.0);
  float hDotV = max(dot(H, V), 0.0);

  vec3 F0 = vec3(0.03);
  vec3 F = fSchlick(hDotV, F0);
  float D = dGgx(nDotH, rough);
  float G = gSmith(nDotV, max(nDotL, 1e-4), rough);
  vec3 specKey = (D * G * F) / max(4.0 * nDotV * max(nDotL, 1e-4), 1e-4);

  vec3 kD = (1.0 - F);
  vec3 diffuseKey = kD * albedo * nDotL;
  vec3 directLight = (diffuseKey + specKey * 0.58) * keyColor * directVis;

  // Ambient sky + warm espresso/table bounce.
  float hemi = N.z * 0.5 + 0.5;
  vec3 ambient = albedo * mix(ambientWarm, ambientTop, hemi);

  // Broad window softbox dome reflection.
  vec3 R = reflect(-V, N);
  float winLobe = windowReflection(R, winCenter, winExt, rough);
  vec3 F0_env = vec3(0.048);
  vec3 Fview = fSchlick(nDotV, F0_env);
  vec3 envSpec = Fview * winLobe * winStrength * keyColor * (1.0 - jugShadow * 0.85);

  // Night mode: warm amber fairy-light bokeh reflections + subtle cyan keyboard bounce.
  if (u_sceneMode == 2) {
    vec2 rProj = R.xy / max(R.z, 0.18);
    float shimmer = 0.92 + 0.08 * sin(u_time * 1.4 + rProj.x * 5.0);
    vec3 bokeh = vec3(0.0);
    for (int k = 0; k < 5; k++) {
      float fk = float(k);
      vec2 bulb = vec2(-0.28 + fk * 0.14, -0.32 + 0.04 * sq(fk - 2.0) * 0.25);
      float bd = length(rProj - bulb);
      float glow = 1.0 - smoothstep(0.015, 0.09 + rough * 0.16, bd);
      bokeh += vec3(1.0, 0.68, 0.24) * glow * 0.36;
    }
    envSpec += bokeh * shimmer * (0.35 + 1.8 * Fview) * smoothstep(0.30, 0.94, r) * directVis;

    // Subtle cyan keyboard edge bounce on lower-right.
    vec3 cyanDir = normalize(vec3(0.74, 0.62, 0.26));
    float cyanRim = max(dot(N, cyanDir), 0.0) * smoothstep(0.25, 0.95, p.x * 0.55 + p.y * 0.55 + 0.2);
    vec3 cyanBounce = vec3(0.10, 0.72, 0.86) * (0.14 * albedo + 0.18 * Fview) * cyanRim;
    ambient += cyanBounce;
  }

  // Subtle warm subsurface espresso glow under thin/medium foam.
  float sssMask = smoothstep(0.03, 0.24, m) * (1.0 - smoothstep(0.32, 0.68, m));
  vec3 sss = vec3(0.55, 0.22, 0.05) * sssMask * (0.065 + 0.075 * nDotL * directVis);

  // Pinpoint wet bubble catchlights.
  vec3 bubbleSpec = keyColor * bubbleGlint * 0.55 * directVis;

  vec3 color = ambient + directLight + envSpec + sss + bubbleSpec;

  // Directional curved ceramic wall cast shadow + delicate inner meniscus catchlight.
  float lightSide = dot(normalize(p + vec2(1e-5)), normalize(keyDir.xy));
  float shadowWidth = mix(0.055, 0.155, lightSide * 0.5 + 0.5);
  float wallShadow = 1.0 - 0.58 * smoothstep(1.0 - shadowWidth, 1.0, r);
  color *= wallShadow;

  float rimCatch = smoothstep(0.955, 0.985, r) * (1.0 - smoothstep(0.988, 1.0, r));
  float lowerRight = smoothstep(-0.2, 0.85, p.x * 0.68 + p.y * 0.73);
  color += vec3(0.98, 0.76, 0.44) * rimCatch * (0.08 + 0.24 * lowerRight) * directVis;

  vec3 mapped = filmicShoulder(color);
  vec3 outSrgb = linearToSrgb(mapped);
  fragColor = vec4(clamp(outSrgb, 0.0, 1.0), discAlpha);
}
`;
