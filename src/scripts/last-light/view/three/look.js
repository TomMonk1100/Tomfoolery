// The look: one ink-and-neon material, one outline, one sky, one finishing pass.
import * as T from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export const INK = { void: '#07040F', ink: '#120A24', dusk: '#2A1450', violet: '#5B2BA8', brass: '#C98A3A', copper: '#9A4B2C', iron: '#3A3550', bone: '#F2E3C6', gold: '#FFD23F',
  ember: '#FF9A1F', acid: '#F6FF3D', cyan: '#27F5E6', magenta: '#FF2E88', ice: '#9FE8FF' };

/** Each act is the same palette, moved. `lip` is the ground's lit edge and is never dim. */
export const ACTS = [
  { top: '#07030F', mid: '#2B0A45', low: '#B3324F', cloudA: '#4A1670', cloudB: '#A32A78', ringA: '#FF7A1F', ringB: '#FF2E55', hole: [0.70, 0.68, 0.11], haze: '#3A1560', mist: '#FF6A3A', rimA: '#27F5E6', rimB: '#FF2E88', shade: '#33176B', rock: '#3A2570', cut: '#2A1B55', lip: '#27F5E6' },
  { top: '#020B14', mid: '#06303F', low: '#C23A86', cloudA: '#0E5564', cloudB: '#B4468F', ringA: '#FF5BA5', ringB: '#27F5E6', hole: [0.34, 0.70, 0.15], haze: '#0F4256', mist: '#FF5BA5', rimA: '#FF5BA5', rimB: '#27F5E6', shade: '#0C2F58', rock: '#1C4A68', cut: '#123049', lip: '#3DFFD6' },
  { top: '#020103', mid: '#120B12', low: '#4A1E1C', cloudA: '#221A26', cloudB: '#4E3438', ringA: '#F2C58A', ringB: '#C23E1A', hole: [0.63, 0.70, 0.25], haze: '#241C24', mist: '#FF7A2A', rimA: '#F2E3C6', rimB: '#FF9A1F', shade: '#1E1526', rock: '#3C323C', cut: '#262028', lip: '#F2E3C6' },
];

const hex = (c) => new T.Color(c);
export const shared = { time: { value: 0 }, key: { value: new T.Vector3(-0.5, 0.72, 0.62).normalize() }, rimA: { value: hex(INK.cyan) }, rimB: { value: hex(INK.magenta) },
  ember: { value: new T.Vector3() }, emberPower: { value: 0 }, boomAt: { value: new T.Vector3() }, boom: { value: hex('#000000') }, haze: { value: hex('#34105A') }, shade: { value: hex('#33176B') }, res: { value: new T.Vector2(1, 1) } };

/** Every shader starts with this. Real graphics cards turn `pow` of a tiny negative number, or `normalize` of nothing, into a broken
 *  number (NaN), and the bloom then smears one broken pixel over the whole picture as black. Software renderers hide it. So: `unit` for
 *  `normalize`, `ease` for `smoothstep` (which is undefined when its edges run backwards), and `max(0.0, ...)` inside every `pow`. */
export const SAFE = /* glsl */`
  vec2 unit(vec2 v) { return v / max(length(v), 1e-5); }
  vec3 unit(vec3 v) { return v / max(length(v), 1e-5); }
  float ease(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
  `;

const SWAY = /* glsl */`
  attribute float wag; uniform float time;
  #ifdef USE_INSTANCING
    attribute vec4 state;
    #define PHASE state.y
  #else
    #define PHASE 0.0
  #endif
  vec3 swayed(vec3 p) { p.y += sin(time * 26.0 + PHASE) * wag; return p; }`;

/** Three hard tones. Shadows go to the act's own dark, never black. Two neon rims. `glow` > 0 is light, and blooms. */
export function inkMaterial(opts = {}) {
  return new T.ShaderMaterial({
    uniforms: { ...shared, fade: { value: opts.fade ?? 0 }, flash: { value: 0 }, lit: { value: opts.lit ?? 1 }, rims: { value: opts.rims ?? 0.7 }, bright: { value: opts.bright ?? 1 } }, side: opts.side ?? T.FrontSide,
    vertexShader: /* glsl */`${SAFE}
      attribute vec4 paint; varying vec4 vPaint; varying vec3 vN, vW, vV; varying float vFlash; uniform float flash; ${SWAY}
      void main() {
        vPaint = paint; mat4 m = modelMatrix; vFlash = flash;
        #ifdef USE_INSTANCING
          m = modelMatrix * instanceMatrix; vFlash = state.x;
        #endif
        vec4 w = m * vec4(swayed(position), 1.0); vW = w.xyz; vN = unit(mat3(m) * normal); vV = unit(cameraPosition - w.xyz);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`${SAFE}
      uniform vec3 key, rimA, rimB, ember, haze, shade, boomAt, boom; uniform float emberPower, fade, lit, rims, bright; varying vec4 vPaint; varying vec3 vN, vW, vV; varying float vFlash;
      void main() {
        vec3 n = unit(vN), base = vPaint.rgb * bright; float l = dot(n, key);
        float tone = l > 0.62 ? 1.35 : l > 0.12 ? 0.74 : 0.27;
        vec3 c = base * tone * mix(shade * 4.2, vec3(1.0, 0.95, 0.88), ease(0.3, 0.8, tone)) + base * shade * 0.9;
        // The ship's own flame, and whatever just went off, light what they are near in hard steps.
        vec3 d = ember - vW; float near = emberPower * (rims > 0.0 ? 1.0 : ease(0.2, 0.5, n.y)) * max(0.0, dot(n, unit(d)) + 0.35) / (1.0 + dot(d, d) * 0.05);
        c += (base + 0.06) * vec3(1.0, 0.55, 0.16) * (near > 0.42 ? 1.1 : near > 0.14 ? 0.45 : 0.0);
        d = boomAt - vW; near = max(0.0, dot(n, unit(d)) + 0.5) / (1.0 + dot(d, d) * 0.012);
        c += (base + 0.05) * boom * (near > 0.5 ? 1.0 : near > 0.2 ? 0.45 : 0.0);
        float rim = 1.0 - max(0.0, dot(n, vV)), edge = step(0.66, rim) * step(abs(n.y), 0.86); // floors and roofs never catch a rim
        c += edge * (n.x < 0.0 ? rimA : rimB) * rims * (1.0 - fade);
        c = mix(c, haze, fade);
        c = mix(c, vPaint.rgb * mix(0.35, 1.0 + vPaint.a * 2.2, lit), step(0.01, vPaint.a) * (1.0 - fade * 0.5));
        c = mix(c, vec3(2.2, 2.0, 1.7), vFlash);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

/** The ink line: the same shape pushed out a constant number of pixels, drawn inside out. */
export function outlineMaterial(pixels = 2, color = INK.void, hot = 1) {
  return new T.ShaderMaterial({
    side: T.BackSide, uniforms: { px: { value: pixels }, res: shared.res, time: shared.time, color: { value: hex(color).multiplyScalar(hot) }, flash: { value: 0 } },
    vertexShader: /* glsl */`${SAFE}uniform float px; uniform vec2 res; ${SWAY} void main() {
      mat4 m = modelViewMatrix;
      #ifdef USE_INSTANCING
        m = modelViewMatrix * instanceMatrix;
      #endif
      vec4 p = projectionMatrix * m * vec4(swayed(position), 1.0); vec2 d = (projectionMatrix * vec4(unit(mat3(m) * normal), 0.0)).xy;
      p.xy += unit(d + 1e-5) * px * (res.y / 900.0 + 0.35) * 2.0 / res * p.w; gl_Position = p; }`,
    fragmentShader: 'uniform vec3 color; void main() { gl_FragColor = vec4(color, 1.0); }',
  });
}

/** What is left of the sky: a dying star falling into the hole, and clouds cut from flat colour. */
export function skyMaterial() {
  const u = { time: shared.time, aspect: { value: 1.6 }, hole: { value: new T.Vector3(0.69, 0.66, 0.15) }, lit: { value: 0.3 }, drift: { value: new T.Vector2() }, day: { value: 0 } };
  for (const k of ['top', 'mid', 'low', 'cloudA', 'cloudB', 'ringA', 'ringB']) u[k] = { value: hex('#000') };
  return new T.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: u,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: /* glsl */`${SAFE}
      varying vec2 vUv; uniform float time, aspect, lit, day; uniform vec3 hole, top, mid, low, cloudA, cloudB, ringA, ringB; uniform vec2 drift;
      float h(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
      float fbm(vec2 p) { return n(p) * 0.55 + n(p * 2.1 + 7.0) * 0.28 + n(p * 4.3 + 3.0) * 0.17; }
      void main() {
        vec2 p = vec2(vUv.x * aspect, vUv.y), s = p + drift, q = p - vec2(hole.x * aspect, hole.y) + drift * 0.25; float r = length(q) / hole.z, a = atan(q.y, q.x);
        vec3 c = mix(mid, top, ease(0.25, 0.95, vUv.y)) + low * ease(0.62, 0.10, vUv.y) * 0.75;
        // Flat-cut clouds in three tones, like painted cels, each with a lit edge.
        float f = fbm(vec2(s.x * 1.5 + time * 0.006, s.y * 4.0) + fbm(s * 2.0 + 20.0) * 0.8 + 11.0);
        float high = ease(1.0, 0.3, vUv.y);
        c = mix(c, cloudA, step(0.52, f) * 0.55); c = mix(c, cloudB, step(0.62, f) * 0.5 * high); c += cloudB * (step(0.515, f) - step(0.525, f)) * 0.6 * high;
        // Stars. Only \`lit\` of them are still burning.
        vec2 g = s * 42.0 + 90.0, id = floor(g); float k = h(id); vec2 o = fract(g) - 0.5 - (vec2(h(id + 3.0), h(id + 5.0)) - 0.5) * 0.7;
        float star = step(0.90, k) * step(h(id + 9.0), lit), arm = max(0.0, 1.0 - min(abs(o.x) * 30.0 + abs(o.y) * 5.0, abs(o.y) * 30.0 + abs(o.x) * 5.0));
        c += star * vec3(1.0, 0.9, 0.75) * (arm * 1.5 + ease(0.1, 0.0, length(o))) * (0.7 + 0.3 * sin(time * 2.0 + k * 90.0)) * ease(0.3, 0.5, vUv.y) * step(1.9, r);
        // The hole: a lensed ring, and a disc seen edge on.
        float ring = ease(0.14, 0.0, abs(r - 1.07)), streak = 0.55 + 0.45 * step(0.45, n(vec2(a * 3.0 - time * 0.25, r * 9.0) + 40.0));
        vec2 e = vec2(q.x, (q.y + q.x * 0.16) * 6.2) / hole.z; float er = length(e), disc = ease(1.15, 1.35, er) * ease(3.6, 1.5, er);
        float band = step(0.38, n(vec2(er * 7.0, atan(e.y, e.x) * 1.5 + time * 0.35) + 60.0));
        c *= ease(0.96, 1.5, r) * 0.9 + 0.1; if (r < 1.0) c = top * 0.3;
        c += ringA * ring * 1.5 * streak + ringB * ease(2.3, 1.0, r) * step(1.0, r) * 0.22;
        if (q.y + q.x * 0.16 < 0.012 || r > 1.0) c = mix(c, mix(ringB, ringA, ease(2.9, 1.3, er)) * (0.6 + band * 0.75), disc * 0.9);
        c = mix(c, mix(vec3(1.0, 0.72, 0.40), vec3(0.45, 0.72, 1.0), ease(0.1, 0.9, vUv.y)) * 1.15, day);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

/** Light without a shape: 0 a column, 1 an engine's plume, 2 a soft round glow, 3 mist lying on the ground. */
export function beamMaterial(color, kind = 0, power = 1) {
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { time: shared.time, color: { value: hex(color) }, kind: { value: kind }, power: { value: power } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`${SAFE}varying vec2 vUv; uniform float time, kind, power; uniform vec3 color;
      void main() { float x = abs(vUv.x - 0.5) * 2.0, y = vUv.y;
        if (kind < 0.5) { float a = pow(max(0.0, 1.0 - y), 1.6) * (x < 0.35 ? 0.36 : 0.18) * step(x, 1.0); a *= 0.85 + 0.15 * step(0.5, fract(y * 9.0 - time * 0.8)); gl_FragColor = vec4(color * a * power, a); return; }
        if (kind > 2.5) { float a = ease(0.0, 0.35, y) * pow(max(0.0, 1.0 - y), 1.5); gl_FragColor = vec4(color * a * power, a); return; }
        if (kind > 1.5) { float a = pow(max(0.0, 1.0 - length(vUv - 0.5) * 2.0), 2.2); gl_FragColor = vec4(color * a * power, a); return; }
        float t = clamp(1.0 - y, 0.0, 1.0), w = mix(0.50, 1.0, ease(0.0, 0.22, t)) * (1.0 - pow(t, 1.7)) + 0.03 * sin(t * 38.0 - time * 46.0);
        if (x > w) discard; float core = step(x, w * 0.42 * (1.0 - t * 0.9)), mid = step(x, w * 0.74 * (1.0 - t * 0.35)), shock = step(0.72, fract(t * 5.0 - time * 9.0)) * core;
        vec3 c = mix(vec3(1.0, 0.16, 0.42), color, mid); c = mix(c, vec3(1.0, 0.97, 0.80), core); gl_FragColor = vec4(c * (0.9 + core * 1.7 + shock * 1.2) * power, 1.0); }`,
  });
}

/** What the picture costs. Phones start at medium; a slow one steps down by itself. */
export const QUALITY = { high: { dpr: 2, bloom: 2, samples: 4, dots: 0 }, medium: { dpr: 1.5, bloom: 3, samples: 2, dots: 0 }, low: { dpr: 1, bloom: 0, samples: 0, dots: 0 } };

export function finish(renderer, scene, camera, w, h, q) {
  const target = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: q.samples }), composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  // Nothing broken gets as far as the bloom. It looks at the bits, because a compiler may assume NaN never happens and drop a plain test.
  const clean = q.bloom ? new ShaderPass(new T.ShaderMaterial({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`uniform highp sampler2D tDiffuse;
      float ok(float v) { return (floatBitsToUint(v) & 0x7f800000u) == 0x7f800000u ? 0.0 : clamp(v, 0.0, 40.0); }
      void main() { vec3 c = texelFetch(tDiffuse, ivec2(gl_FragCoord.xy), 0).rgb; gl_FragColor = vec4(ok(c.r), ok(c.g), ok(c.b), 1.0); }` })) : null;
  if (clean) composer.addPass(clean);
  const bloom = q.bloom ? new UnrealBloomPass(new T.Vector2(w / q.bloom, h / q.bloom), 0.5, 0.5, 1.0) : null;
  if (bloom) composer.addPass(bloom);
  const grade = new ShaderPass(new T.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, time: shared.time, res: { value: new T.Vector2(w, h) }, split: { value: 0.0011 }, invert: { value: 0 }, dots: { value: q.dots }, still: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`${SAFE}varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec2 res; uniform float time, split, invert, dots, still;
      float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
      void main() {
        vec2 d = vUv - 0.5; float e = dot(d, d) * 2.2; vec3 c = vec3(texture2D(tDiffuse, vUv + d * split * e * 6.0).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - d * split * e * 6.0).b);
        c = 1.0 - exp(-c * 1.5); c = pow(max(c, 0.0), vec3(1.38)) * 1.12; c = mix(vec3(lum(c)), c, 1.2 - still * 0.9); // film curve, deep blacks, then push the colour back in
        vec2 g = mat2(0.7071, -0.7071, 0.7071, 0.7071) * vUv * res / (res.y / 130.0); float dotty = length(fract(g) - 0.5), dark = 1.0 - ease(0.02, 0.20, lum(c));
        c += vec3(0.10, 0.03, 0.19) * step(dotty, 0.26 * dark) * 0.1 * dots;          // halftone, only in the shadows
        c *= 1.0 - e * 0.5; c = mix(c, vec3(1.0) - c, invert);
        gl_FragColor = vec4(pow(max(c, 0.0), vec3(1.0 / 2.2)), 1.0); }`,
  }));
  composer.addPass(grade);
  return { composer, grade, bloom, dispose() { target.dispose(); bloom?.dispose(); clean?.material.dispose(); clean?.dispose(); grade.material.dispose(); composer.dispose(); } };
}
