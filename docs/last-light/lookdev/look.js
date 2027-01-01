// The look: one ink-and-neon material, one outline, one sky, one finishing pass.
import * as T from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export const INK = { void: '#07040F', ink: '#120A24', dusk: '#2A1450', violet: '#5B2BA8', brass: '#C98A3A', copper: '#9A4B2C', iron: '#3A3550', bone: '#F2E3C6',
  ember: '#FF9A1F', acid: '#F6FF3D', cyan: '#27F5E6', magenta: '#FF2E88', ice: '#9FE8FF' };

export const shared = { time: { value: 0 }, key: { value: new T.Vector3(-0.55, 0.7, 0.6).normalize() }, rimA: { value: new T.Color(INK.cyan) }, rimB: { value: new T.Color(INK.magenta) },
  ember: { value: new T.Vector3() }, emberPower: { value: 0 }, haze: { value: new T.Color('#34105A') } };

/** Three hard tones. Shadows go violet, never black. Two neon rims. `glow` > 0 is light, and blooms. */
export function inkMaterial(opts = {}) {
  return new T.ShaderMaterial({
    uniforms: { ...shared, fade: { value: opts.fade ?? 0 } }, side: opts.side ?? T.FrontSide,
    vertexShader: /* glsl */`
      attribute vec4 paint; varying vec4 vPaint; varying vec3 vN, vW, vV;
      void main() {
        vPaint = paint; mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = modelMatrix * instanceMatrix;
        #endif
        vec4 w = m * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(m) * normal); vV = normalize(cameraPosition - w.xyz);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 key, rimA, rimB, ember, haze; uniform float emberPower, fade; varying vec4 vPaint; varying vec3 vN, vW, vV;
      void main() {
        vec3 n = normalize(vN), base = vPaint.rgb; float l = dot(n, key);
        float tone = l > 0.55 ? 1.2 : l > 0.05 ? 0.7 : 0.26;
        vec3 shade = mix(vec3(0.20, 0.09, 0.42), vec3(1.0, 0.95, 0.9), smoothstep(0.3, 0.8, tone));
        vec3 c = base * tone * shade + base * vec3(0.10, 0.04, 0.22);
        // The ship's own flame lights whatever it is near, in two hard steps.
        vec3 d = ember - vW; float near = emberPower * max(0.0, dot(n, normalize(d)) + 0.35) / (1.0 + dot(d, d) * 0.06);
        c += (base + 0.08) * vec3(1.0, 0.55, 0.16) * (near > 0.42 ? 1.15 : near > 0.14 ? 0.5 : 0.0);
        float rim = 1.0 - max(0.0, dot(n, vV)); float edge = step(0.66, rim) * step(abs(n.y), 0.86); // floors and roofs never catch a rim
        c += edge * (n.x < 0.0 ? rimA : rimB) * 0.7 * (1.0 - fade);
        c = mix(c, haze, fade);
        c = mix(c, vPaint.rgb * (1.0 + vPaint.a * 2.2), step(0.01, vPaint.a) * (1.0 - fade * 0.55));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

/** The ink line: the same shape pushed out a constant number of pixels, drawn inside out. */
export function outlineMaterial(pixels = 2, color = INK.void) {
  return new T.ShaderMaterial({
    side: T.BackSide, uniforms: { px: { value: pixels }, res: { value: new T.Vector2(1, 1) }, color: { value: new T.Color(color) } },
    vertexShader: /* glsl */`uniform float px; uniform vec2 res; void main() {
      vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vec2 d = (projectionMatrix * vec4(normalize(normalMatrix * normal), 0.0)).xy;
      p.xy += normalize(d + 1e-5) * px * 2.0 / res * p.w; gl_Position = p; }`,
    fragmentShader: 'uniform vec3 color; void main() { gl_FragColor = vec4(color, 1.0); }',
  });
}

/** What is left of the sky: a dying star falling into the hole, and clouds cut from flat colour. */
export function skyMaterial() {
  return new T.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { time: shared.time, aspect: { value: 1.6 }, hole: { value: new T.Vector3(0.69, 0.66, 0.15) }, lit: { value: 0.3 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: /* glsl */`
      varying vec2 vUv; uniform float time, aspect, lit; uniform vec3 hole;
      float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
      float fbm(vec2 p) { return n(p) * 0.55 + n(p * 2.1 + 7.0) * 0.28 + n(p * 4.3 + 3.0) * 0.17; }
      void main() {
        vec2 p = vec2(vUv.x * aspect, vUv.y), q = p - vec2(hole.x * aspect, hole.y); float r = length(q) / hole.z, a = atan(q.y, q.x);
        vec3 c = mix(vec3(0.19, 0.03, 0.27), vec3(0.018, 0.010, 0.05), smoothstep(0.1, 0.85, vUv.y));
        c += vec3(0.55, 0.06, 0.30) * smoothstep(0.52, 0.12, vUv.y) * 0.55;
        // Flat-cut clouds, two tones, like painted cels.
        float f = fbm(vec2(p.x * 1.6 + time * 0.006, p.y * 4.2) + fbm(p * 2.0) * 0.8);
        c = mix(c, vec3(0.30, 0.07, 0.46), step(0.56, f) * 0.55); c = mix(c, vec3(0.62, 0.10, 0.50), step(0.66, f) * 0.45 * smoothstep(0.95, 0.3, vUv.y));
        // Stars. Only lit of them are still burning.
        vec2 g = p * 46.0, id = floor(g); float s = h(id); vec2 o = fract(g) - 0.5 - (vec2(h(id + 3.0), h(id + 5.0)) - 0.5) * 0.7;
        float star = step(0.90, s) * step(h(id + 9.0), lit + 0.12); float arm = max(0.0, 1.0 - min(abs(o.x) * 30.0 + abs(o.y) * 5.0, abs(o.y) * 30.0 + abs(o.x) * 5.0));
        c += star * vec3(1.0, 0.9, 0.75) * (arm * 1.4 + smoothstep(0.1, 0.0, length(o))) * (0.7 + 0.3 * sin(time * 2.0 + s * 90.0)) * smoothstep(0.3, 0.55, vUv.y) * step(1.9, r);
        // The hole: a lensed ring, and a disc seen edge on.
        float ring = smoothstep(0.16, 0.0, abs(r - 1.08)); float streak = 0.55 + 0.45 * step(0.45, n(vec2(a * 3.0 - time * 0.25, r * 9.0)));
        vec2 e = vec2(q.x, (q.y + q.x * 0.16) * 6.2) / hole.z; float er = length(e), disc = smoothstep(1.15, 1.35, er) * smoothstep(3.6, 1.5, er);
        float band = step(0.38, n(vec2(er * 7.0, atan(e.y, e.x) * 1.5 + time * 0.35)));
        c *= smoothstep(0.96, 1.5, r) * 0.9 + 0.1; if (r < 1.0) c = vec3(0.004, 0.0, 0.012);
        c += vec3(1.0, 0.38, 0.08) * ring * 2.2 * streak + vec3(1.0, 0.25, 0.35) * smoothstep(2.1, 1.0, r) * step(1.0, r) * 0.28;
        if (q.y + q.x * 0.16 < 0.012 || r > 1.0) c = mix(c, mix(vec3(1.0, 0.16, 0.34), vec3(1.0, 0.72, 0.22), smoothstep(2.9, 1.3, er)) * (0.75 + band * 0.9), disc * 0.92);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

/** A beam or flame: additive, hard-edged steps, no texture. kind 0 = light column, 1 = engine plume. */
export function beamMaterial(color, kind = 0) {
  return new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { time: shared.time, color: { value: new T.Color(color) }, kind: { value: kind }, power: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`varying vec2 vUv; uniform float time, kind, power; uniform vec3 color;
      void main() { float x = abs(vUv.x - 0.5) * 2.0, y = vUv.y;
        if (kind < 0.5) { float a = pow(1.0 - y, 1.6) * (x < 0.35 ? 0.42 : 0.2) * step(x, 1.0); a *= 0.85 + 0.15 * step(0.5, fract(y * 9.0 - time * 0.8)); gl_FragColor = vec4(color * a * power, a); return; }
        float t = 1.0 - y, w = mix(0.50, 1.0, smoothstep(0.0, 0.22, t)) * (1.0 - pow(t, 1.7)) + 0.03 * sin(t * 38.0 - time * 46.0);
        if (x > w) discard; float core = step(x, w * 0.42 * (1.0 - t * 0.9)), mid = step(x, w * 0.74 * (1.0 - t * 0.35)), shock = step(0.72, fract(t * 5.0 - time * 9.0)) * core;
        vec3 c = mix(vec3(1.0, 0.16, 0.42), color, mid); c = mix(c, vec3(1.0, 0.97, 0.80), core); gl_FragColor = vec4(c * (0.9 + core * 1.7 + shock * 1.2) * power, 1.0); }`,
  });
}

export function finish(renderer, scene, camera, w, h, { bloom = 0.62 } = {}) {
  const target = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: 4 }), composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new T.Vector2(w / 2, h / 2), bloom, 0.55, 1.0));
  const grade = new ShaderPass(new T.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, time: shared.time, res: { value: new T.Vector2(w, h) }, split: { value: 0.0011 }, flash: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec2 res; uniform float time, split, flash;
      float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
      void main() {
        vec2 d = vUv - 0.5; float e = dot(d, d) * 2.2; vec3 c = vec3(texture2D(tDiffuse, vUv + d * split * e * 6.0).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - d * split * e * 6.0).b);
        c = 1.0 - exp(-c * 1.5); c = pow(c, vec3(1.38)) * 1.12; c = mix(vec3(lum(c)), c, 1.2); // film curve, deep blacks, then push the colour back in
        vec2 g = mat2(0.7071, -0.7071, 0.7071, 0.7071) * vUv * res / (res.y / 190.0); float dotty = length(fract(g) - 0.5), dark = 1.0 - smoothstep(0.02, 0.20, lum(c));
        c += vec3(0.10, 0.03, 0.19) * step(dotty, 0.30 * dark) * 0.42;                // halftone, only in the shadows
        c *= 1.0 - e * 0.55; c = mix(c, 1.0 - c, flash);
        gl_FragColor = vec4(pow(max(c, 0.0), vec3(1.0 / 2.2)), 1.0); }`,
  }));
  composer.addPass(grade);
  return { composer, grade };
}
