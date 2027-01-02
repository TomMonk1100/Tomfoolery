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
  ember: { value: new T.Vector3() }, emberPower: { value: 0 }, boomAt: { value: new T.Vector3() }, boom: { value: hex('#000000') }, haze: { value: hex('#34105A') }, shade: { value: hex('#33176B') }, airTop: { value: hex('#07030F') }, airMid: { value: hex('#2B0A45') }, airLow: { value: hex('#B3324F') }, lip: { value: hex('#27F5E6') }, res: { value: new T.Vector2(1, 1) } };

/** Every shader starts with this. Real graphics cards turn `pow` of a tiny negative number, or `normalize` of nothing, into a broken
 *  number (NaN), and the bloom then smears one broken pixel over the whole picture as black. Software renderers hide it. So: `unit` for
 *  `normalize`, `ease` for `smoothstep` (which is undefined when its edges run backwards), and `max(0.0, ...)` inside every `pow`. */
export const SAFE = /* glsl */`
  vec2 unit(vec2 v) { return v / max(length(v), 1e-5); }
  vec3 unit(vec3 v) { return v / max(length(v), 1e-5); }
  float ease(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
  `;

/** The colour of the air at a height on the screen. The sky and everything far away use this same line, so distance melts into sky. */
const AIR = /* glsl */`uniform vec3 airTop, airMid, airLow;
  vec3 airAt(float y) { return mix(airMid, airTop, ease(0.18, 0.95, y)) + airLow * ease(0.66, 0.02, y) * 0.42; }`;
const NOISE = /* glsl */`
  float h(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }`;

const SWAY = /* glsl */`
  attribute float wag; uniform float time;
  #ifdef USE_INSTANCING
    attribute vec4 state;
    #define PHASE state.y
  #else
    #define PHASE 0.0
  #endif
  vec3 swayed(vec3 p) { p.y += sin(time * 26.0 + PHASE) * wag; return p; }`;

/** Three tones with a clean edge between them, a bounce of the air from below and one sharp highlight. Shadows go to the act's own dark,
 *  never black. Two neon rims. `glow` > 0 is light, and blooms. `fade` is distance: 1 is all air. */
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
    fragmentShader: /* glsl */`${SAFE}${AIR}
      uniform vec3 key, rimA, rimB, ember, haze, shade, boomAt, boom; uniform vec2 res; uniform float emberPower, fade, lit, rims, bright; varying vec4 vPaint; varying vec3 vN, vW, vV; varying float vFlash;
      void main() {
        vec3 n = unit(vN), base = vPaint.rgb * bright; float l = dot(n, key);
        float tone = 0.27 + 0.45 * ease(0.07, 0.17, l) + 0.50 * ease(0.55, 0.65, l) + 0.10 * l;
        vec3 c = base * tone * mix(shade * 4.2, vec3(1.0, 0.95, 0.88), ease(0.3, 0.8, tone)) + base * shade * 0.9;
        c += (base * 0.8 + 0.02) * (airLow * 0.6 + airMid) * ease(0.15, -0.9, n.y) * 0.8; // what the horizon throws up from below
        // The ship's own flame, and whatever just went off, light what they are near.
        vec3 d = ember - vW; float near = emberPower * max(0.0, dot(n, unit(d)) + 0.35) / (1.0 + dot(d, d) * 0.05);
        c += (base + 0.06) * vec3(1.0, 0.55, 0.16) * (ease(0.10, 0.5, near) * 0.5 + ease(0.36, 0.5, near) * 0.6);
        d = boomAt - vW; near = max(0.0, dot(n, unit(d)) + 0.5) / (1.0 + dot(d, d) * 0.012);
        c += (base + 0.05) * boom * ease(0.05, 0.6, near);
        float shine = pow(max(0.0, dot(n, unit(key + vV))), 42.0); c += mix(base, vec3(1.0, 0.96, 0.9), 0.45) * ease(0.35, 0.6, shine) * 0.55 * rims;
        float rim = 1.0 - max(0.0, dot(n, vV)), edge = ease(0.60, 0.72, rim) * step(abs(n.y), 0.86); // floors and roofs never catch a rim
        c += edge * (n.x < 0.0 ? rimA : rimB) * rims * (1.0 - fade);
        vec3 air = airAt(gl_FragCoord.y / max(res.y, 1.0)) * 0.92 + haze * 0.16; c = mix(c, air, fade);
        c = mix(c, vPaint.rgb * mix(0.35, 1.0 + vPaint.a * 2.2, lit), step(0.01, vPaint.a) * (1.0 - fade * 0.82));
        c = mix(c * (1.0 + vFlash * 2.5), vec3(2.2, 2.0, 1.7), vFlash * vFlash);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

/** The land's cut face. `deep` is how far under the surface a corner is; the surface itself, going back, has -1.
 *  The edge's own light soaks into the rock, and so does the ship's. */
export function rockMaterial(rock, cut, vein) {
  return new T.ShaderMaterial({ uniforms: { ...shared, rock: { value: hex(rock) }, cut: { value: hex(cut) }, vein: { value: hex(vein) } },
    vertexShader: 'attribute float deep; varying float vD; varying vec3 vW; void main() { vD = deep; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`${SAFE}${AIR}${NOISE}
      uniform vec3 rock, cut, vein, lip, ember, boomAt, boom, shade; uniform vec2 res; uniform float time, emberPower; varying float vD; varying vec3 vW;
      // Rock is broken slabs: each cell leans its own way, so the light picks it out or misses it.
      vec3 slab(vec2 p) { vec2 i = floor(p), f = fract(p), id = vec2(0.0); float a = 9.0, b = 9.0;
        for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(float(x), float(y)), o = g + 0.5 + (vec2(h(i + g + 300.0), h(i + g + 517.0)) - 0.5) * 0.9 - f; float d = dot(o, o); if (d < a) { b = a; a = d; id = i + g; } else if (d < b) b = d; }
        return vec3(h(id + 411.0), h(id + 633.0), sqrt(b) - sqrt(a)); }
      void main() {
        vec3 air = airAt(gl_FragCoord.y / max(res.y, 1.0)); vec3 d = ember - vW; float fire = emberPower / (1.0 + dot(d, d) * 0.022), bang; d = boomAt - vW; bang = 1.0 / (1.0 + dot(d, d) * 0.012); vec3 c;
        if (vD < -0.5) { // the ground you would walk on, going back into the haze
          float back = ease(1.5, -17.0, vW.z); c = mix(rock * 1.15 + lip * 0.16, air * 0.8 + rock * 0.45, back); c *= 0.9 + 0.2 * step(0.55, n(vec2(vW.x * 0.35, vW.z * 0.9)));
          c += (rock + 0.05) * vec3(1.0, 0.55, 0.16) * fire * 2.6 + (rock + 0.04) * boom * bang * 1.6;
        } else {
          vec2 p = vec2(vW.x * 0.21, vW.y * 0.33) + (n(vW.xy * 0.4 + 90.0) - 0.5) * 0.35; vec3 s = slab(p + 500.0), t = slab(p * 2.7 + 900.0);
          float lean = (s.x * 0.72 + t.x * 0.28), down = ease(0.0, 15.0, vD), px = max(fwidth(vD), 0.002);
          vec3 body = mix(rock, cut, ease(0.2, 6.0, vD)); body = mix(body, mix(cut, airTop, 0.6) * 0.55, down);
          c = body * (0.52 + 0.34 * ease(0.34, 0.40, lean) + 0.42 * ease(0.62, 0.68, lean)) + shade * 0.10 * s.y * (1.0 - down);
          c *= 1.0 - 0.5 * ease(0.07, 0.0, s.z) - 0.16 * ease(0.06, 0.0, t.z) * (1.0 - down);
          float band = vW.y * 0.62 + n(vec2(vW.x * 0.09, 40.0)) * 3.0 + n(vec2(vW.x * 0.5, 70.0)) * 0.35; c *= 0.90 + 0.14 * step(0.5, fract(band * 0.5)) ; // beds of older ground
          c += vein * ease(0.05, 0.0, s.z) * step(0.80, s.y) * (0.35 + 0.25 * sin(time * 0.8 + s.x * 40.0)) * ease(12.0, 2.0, vD) * 0.5; // something still warm in the cracks
          float soak = exp(-vD * 0.85) * 0.34 + exp(-vD * 3.2) * 0.5; c += lip * soak * (0.55 + 0.6 * lean);
          c += (body * 1.6 + 0.045) * vec3(1.0, 0.52, 0.15) * fire * (0.7 + 1.1 * lean) * 1.5 + (body + 0.04) * boom * bang * (0.5 + lean);
        }
        gl_FragColor = vec4(c, 1.0);
      }` });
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
  const u = { time: shared.time, aspect: { value: 1.6 }, hole: { value: new T.Vector3(0.69, 0.66, 0.15) }, lit: { value: 0.3 }, drift: { value: new T.Vector2() }, day: { value: 0 }, airTop: shared.airTop, airMid: shared.airMid, airLow: shared.airLow };
  for (const k of ['cloudA', 'cloudB', 'ringA', 'ringB']) u[k] = { value: hex('#000') };
  return new T.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: u,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: /* glsl */`${SAFE}${AIR}${NOISE}
      varying vec2 vUv; uniform float time, aspect, lit, day; uniform vec3 hole, cloudA, cloudB, ringA, ringB; uniform vec2 drift;
      float fbm(vec2 p) { return n(p) * 0.52 + n(p * 2.1 + 7.0) * 0.26 + n(p * 4.3 + 3.0) * 0.14 + n(p * 9.1 + 13.0) * 0.08; }
      float cloud(vec2 s) { return fbm(vec2(s.x * 1.3 + time * 0.005, s.y * 3.3) + n(s * 1.8 + 20.0) * 0.9 + 11.0); }
      void main() {
        vec2 p = vec2(vUv.x * aspect, vUv.y), s = p + drift, q = p - vec2(hole.x * aspect, hole.y) + drift * 0.25; q = mat2(0.987, -0.16, 0.16, 0.987) * q; vec2 u = q / hole.z; float r = length(u);
        vec3 c = airAt(vUv.y); c += ringB * exp(-r * 0.62) * 0.20; // the hole is the only lamp up here
        // Painted cloud: one big soft shape, lit on the side that faces the fire.
        float f = cloud(s), g = cloud(s - unit(q + 1e-4) * 0.045), body = ease(0.44, 0.64, f), side = ease(-0.02, 0.10, f - g), low = ease(1.0, 0.25, vUv.y);
        c = mix(c, mix(airTop, cloudA, 0.55 + 0.25 * low), body * 0.50); c += (cloudB * (0.35 + 0.65 * low) + ringA * exp(-r * 0.7) * 0.5) * side * ease(0.40, 0.56, f) * 0.26;
        // Stars. Only \`lit\` of them are still burning.
        float gone = (1.0 - body * 0.8) * ease(0.34, 0.6, vUv.y) * step(1.25, r);
        vec2 k2 = s * 42.0 + 90.0, id = floor(k2); float k = h(id); vec2 o = fract(k2) - 0.5 - (vec2(h(id + 3.0), h(id + 5.0)) - 0.5) * 0.7;
        float star = step(0.92, k) * step(h(id + 9.0), lit), arm = max(0.0, 1.0 - min(abs(o.x) * 34.0 + abs(o.y) * 5.0, abs(o.y) * 34.0 + abs(o.x) * 5.0));
        c += star * vec3(1.0, 0.92, 0.8) * (arm * 1.3 + ease(0.12, 0.0, length(o))) * (0.7 + 0.3 * sin(time * 2.0 + k * 90.0)) * gone;
        k2 = s * 120.0 + 300.0; id = floor(k2); k = h(id); o = fract(k2) - 0.5; c += step(0.965, k) * ease(0.16, 0.0, length(o)) * mix(vec3(0.6, 0.7, 1.0), vec3(1.0, 0.8, 0.6), h(id + 2.0)) * (0.2 + lit * 0.5) * gone;
        // The hole. Its disc seen almost edge on, and the far side of that disc bent over the top of it.
        float hot = 0.62 + 0.55 * ease(1.6, -1.8, u.x), a = atan(u.y, u.x);
        float halo = ease(1.0, 1.06, r) * pow(max(0.0, 1.0 - clamp((r - 1.04) / 0.62, 0.0, 1.0)), 2.2), grain = 0.72 + 0.4 * n(vec2(r * 30.0 + 40.0, a * 1.3 + 9.0));
        c *= ease(0.96, 2.0, r) * 0.75 + 0.25; c = mix(c, airTop * 0.12, ease(1.035, 1.0, r));
        c += mix(ringB, ringA, halo) * halo * grain * hot * 0.85 + mix(ringA, vec3(1.0, 0.93, 0.8), 0.6) * ease(0.035, 0.0, abs(r - 1.045)) * hot * 1.1;
        vec2 e = vec2(u.x, u.y * 7.0); float er = length(e), turn = atan(e.y, e.x), disc = ease(1.12, 1.5, er) * pow(max(0.0, 1.0 - clamp((er - 1.3) / 2.5, 0.0, 1.0)), 1.5);
        float lane = 0.50 + 0.38 * n(vec2(er * 11.0, turn * 1.1 + time * 0.22 + 60.0)) + 0.30 * n(vec2(er * 34.0 + 9.0, turn * 0.8 + time * 0.3 + 80.0));
        float seen = max(step(1.0, r), ease(0.01, -0.02, u.y)); vec3 fire = mix(ringB, mix(ringA, vec3(1.0, 0.92, 0.78), ease(1.9, 1.15, er) * 0.6), ease(3.4, 1.4, er));
        c = mix(c, fire * lane * hot * 1.15, clamp(disc * 1.15, 0.0, 1.0) * seen * 0.88);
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
  const bloom = q.bloom ? new UnrealBloomPass(new T.Vector2(w / q.bloom, h / q.bloom), 0.42, 0.72, 0.95) : null;
  if (bloom) composer.addPass(bloom);
  const grade = new ShaderPass(new T.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, time: shared.time, res: { value: new T.Vector2(w, h) }, split: { value: 0.0011 }, invert: { value: 0 }, dots: { value: q.dots }, still: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`${SAFE}varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec2 res; uniform float time, split, invert, dots, still;
      float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
      void main() {
        vec2 d = vUv - 0.5; float e = dot(d, d) * 2.2; vec3 c = vec3(texture2D(tDiffuse, vUv + d * split * e * 6.0).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - d * split * e * 6.0).b);
        c = 1.0 - exp(-c * 1.5); c = pow(max(c, 0.0), vec3(1.38)) * 1.12; c = mix(vec3(lum(c)), c, 1.14 - still * 0.84); // film curve, deep blacks, then push the colour back in
        vec2 g = mat2(0.7071, -0.7071, 0.7071, 0.7071) * vUv * res / (res.y / 130.0); float dotty = length(fract(g) - 0.5), dark = 1.0 - ease(0.02, 0.20, lum(c));
        c += vec3(0.10, 0.03, 0.19) * step(dotty, 0.26 * dark) * 0.1 * dots;          // halftone, only in the shadows
        c *= 1.0 - e * 0.34; c = mix(c, vec3(1.0) - c, invert);
        c = pow(max(c, 0.0), vec3(1.0 / 2.2)); c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 190.0; gl_FragColor = vec4(c, 1.0); } // a grain too fine to see, so dark gradients never show bands
      `,
  }));
  composer.addPass(grade);
  return { composer, grade, bloom, dispose() { target.dispose(); bloom?.dispose(); clean?.material.dispose(); clean?.dispose(); grade.material.dispose(); composer.dispose(); } };
}
