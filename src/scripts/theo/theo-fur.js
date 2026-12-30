/** Theo's coat: thin shells of skin stacked outwards, each showing less hair than the last. */
import * as T from './three.js';
import { seeded } from './util.js';

/** Touches bend the fur: xyz is where, w is how hard. */
export const TOUCHES = 8;

/**
 * Each pixel says how tall the hair is there (red) and which hair it is (green).
 * Two coats, like a real cat: long guard hairs, with fine down between them.
 */
function hair() {
  const S = 512, a = new Uint8Array(S * S * 4);
  for (let i = 3; i < a.length; i += 4) a[i] = 255;
  strands(a, S, 58, 9, 1, 0.5); strands(a, S, 104, 5, 0.66, 0.62);
  const t = new T.DataTexture(a, S, S);
  t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true;
  return t;
}
function strands(a, S, cells, seed, tall, thick) {
  const r = seeded(seed), pts = [];
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) pts.push([(i + 0.15 + r() * 0.7) / cells, (j + 0.15 + r() * 0.7) / cells, 0.55 + r() * 0.45, r()]);
  const bestBuf = new Float32Array(S * S), toneBuf = new Float32Array(S * S);
  const radius = Math.ceil((Math.sqrt(thick) / cells) * S) + 1;
  for (let k = 0; k < pts.length; k++) {
    const p = pts[k], px = p[0], py = p[1], h = p[2], pTone = p[3];
    const cx = Math.floor(px * S), cy = Math.floor(py * S);
    for (let sy = cy - radius; sy <= cy + radius; sy++) {
      const y = ((sy % S) + S) % S, v = (y + 0.5) / S;
      let dy = Math.abs(py - v); dy = Math.min(dy, 1 - dy);
      const dy2 = dy * dy;
      if (dy2 * cells * cells >= thick) continue;
      const row = y * S;
      for (let sx = cx - radius; sx <= cx + radius; sx++) {
        const x = ((sx % S) + S) % S, u = (x + 0.5) / S;
        let dx = Math.abs(px - u); dx = Math.min(dx, 1 - dx);
        const q = h * tall * (1 - ((dx * dx + dy2) * cells * cells) / thick);
        const idx = row + x;
        if (q > bestBuf[idx]) { bestBuf[idx] = q; toneBuf[idx] = pTone; }
      }
    }
  }
  for (let idx = 0, o = 0; idx < S * S; idx++, o += 4) {
    if (bestBuf[idx] * 255 > a[o]) { a[o] = bestBuf[idx] * 255; a[o + 1] = toneBuf[idx] * 255; }
  }
}

export function coat(ramp, shells) {
  const u = {
    uHair: { value: hair() }, uShells: { value: shells }, uTime: { value: 0 }, uPuff: { value: 1 },
    uTouch: { value: Array.from({ length: TOUCHES }, () => new T.Vector4(0, -9, 0, 0)) },
    uPush: { value: Array.from({ length: TOUCHES }, () => new T.Vector3()) },
    uTouchOn: { value: 0 },
    uRim: { value: new T.Color(1, 0.8, 0.5) }, uSun: { value: new T.Vector3(0, 1, 0) }, uRimAmt: { value: 1 },
    /** How shut each eye is, his left first. */
    uShut: { value: new T.Vector2() },
  };
  const make = (shell) => {
    const m = new T.MeshToonMaterial({ gradientMap: ramp, color: 0xffffff });
    if (shell) m.alphaToCoverage = true;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute float aFur; attribute vec3 aComb; attribute float aTint; attribute vec2 aLid; uniform vec2 uShut;
        uniform float uShells, uTime, uPuff, uTouchOn; uniform vec4 uTouch[${TOUCHES}]; uniform vec3 uPush[${TOUCHES}];
        varying float vH, vTint, vFur; varying vec3 vB, vBN, vW, vT;`)
        .replace('#include <skinning_vertex>', `#include <skinning_vertex>
        vB = position; vBN = normal; vTint = aTint;
        float shut = position.x > 0.0 ? uShut.x : uShut.y, lid = aLid.x * smoothstep(0.85, 1.15, shut * 1.5 + aLid.y * 0.5 + 0.15), long_ = max(aFur, lid * 0.03); vFur = long_;
        ${shell ? '' : 'vT = normalize((bindMatrixInverse * skinMatrix * bindMatrix * vec4(aComb + normal * 0.35, 0.0)).xyz); vT = normalize(mat3(modelMatrix) * vT);'}
        ${shell ? `vH = (float(gl_InstanceID) + 1.0) / uShells;` : 'vH = 0.0;'}
        ${shell ? `{
          vec3 n0 = normalize(objectNormal);
          vec3 cb = (bindMatrixInverse * skinMatrix * bindMatrix * vec4(aComb, 0.0)).xyz;
          vec3 w0 = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vec3 bend = cb * 0.85 + vec3(0.0, -0.22, 0.0);
          float flat_ = 0.0;
          if (uTouchOn > 0.5) {
            mat3 invM = transpose(mat3(modelMatrix));
            for (int i = 0; i < ${TOUCHES}; i++) {
              if (uTouch[i].w > 0.001) { vec3 d = w0 - uTouch[i].xyz; float f = uTouch[i].w * exp(-dot(d, d) * 55.0); bend += (invM * uPush[i]) * f * 2.6; flat_ += f; }
            }
          }
          bend += 0.05 * vec3(sin(uTime * 1.7 + w0.x * 9.0), 0.0, cos(uTime * 1.3 + w0.z * 8.0));
          // Real fur falls in locks, not one hair at a time.
          vec3 k = position * 34.0; bend += 0.3 * vec3(sin(k.y * 1.3 + sin(k.z)), sin(k.z * 1.1 + sin(k.x * 1.2)) * 0.6, sin(k.x * 1.2 + sin(k.y * 0.9)));
          vec3 dir = normalize(n0 + bend * vH * 0.95);
          vT = normalize(mat3(modelMatrix) * (dir + bend * 0.6));
          transformed += dir * long_ * uPuff * vH * (0.9 + 0.16 * sin(k.x * 0.8 + 1.7 * sin(k.y * 0.7 + k.z * 0.5))) * (1.0 - 0.6 * clamp(flat_, 0.0, 1.0));
        }` : ''}
        vW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D uHair; uniform vec3 uRim, uSun; uniform float uRimAmt;
        varying float vH, vTint, vFur; varying vec3 vB, vBN, vW, vT;
        // Under each paw: one big pad and four small ones, by where they are when he stands still.
        float pad(vec2 p, vec2 at, vec2 r) { return smoothstep(1.12, 0.88, length((p - at) / r)); }
        float beans(vec3 p) { if (p.y > 0.1) return 1.0; vec2 q = vec2(abs(p.x), p.z) - (p.z > 0.0 ? vec2(0.13, 0.325) : vec2(0.16, -0.335)); vec2 m = vec2(abs(q.x), q.y); return max(max(pad(q, vec2(0.0, -0.018), vec2(0.037, 0.030)), pad(m, vec2(0.021, -0.034), vec2(0.022, 0.020))), max(pad(m, vec2(0.0175, 0.058), vec2(0.0150, 0.022)), pad(m, vec2(0.049, 0.032), vec2(0.0140, 0.021)))); }
        float strand(vec3 t, vec3 h, float n) { float d = dot(t, h); return pow(max(0.0, 1.0 - d * d), n); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 an = abs(vBN);
        vec2 huv = an.x > an.y && an.x > an.z ? vB.zy : an.y > an.z ? vB.xz : vB.xy;
        vec4 hr = texture2D(uHair, huv * 1.9);
        ${shell ? `if (vFur < 0.0015) discard;
        float cover = smoothstep(vH - 0.08, vH + 0.08, hr.r * 1.12 - 0.04);
        if (cover < 0.12) discard;` : ''}
        // Black, but the brown and plum kind that shows up in the sun.
        vec3 root = vec3(0.006, 0.0045, 0.009), tip = mix(vec3(0.021, 0.017, 0.027), vec3(0.040, 0.029, 0.035), hr.g * hr.g);
        vec3 fc = mix(root, tip, ${shell ? '0.25 + 0.75 * vH' : '0.2'});
        diffuseColor.rgb = mix(fc, mix(vec3(0.42, 0.19, 0.23), vec3(0.10, 0.06, 0.085), ${shell ? 'vH * 0.9' : '0.0'}), vTint * 0.85 * beans(vB));
        // The lines between his toes.
        if (vB.y < 0.115 && vB.z > -0.62) { float cx = abs(vB.x) - (vB.z > 0.0 ? 0.13 : 0.16), fz = vB.z - (vB.z > 0.0 ? 0.36 : -0.29); float line = min(abs(cx), abs(abs(cx) - 0.043)); diffuseColor.rgb *= 1.0 - 0.85 * (1.0 - smoothstep(0.002, 0.009, line)) * smoothstep(-0.01, 0.035, fz) * (1.0 - smoothstep(0.075, 0.105, vB.y)); }
        ${shell ? 'diffuseColor.a = cover;' : ''}`)
        .replace('#include <opaque_fragment>', `
        vec3 vv = normalize(cameraPosition - vW), nn = inverseTransformDirection(normal, viewMatrix);
        float fr = pow(1.0 - clamp(dot(nn, vv), 0.0, 1.0), 3.0) * (0.8 + 0.2 * hr.g);
        // The nape sits in the shade of his head, so no sun catches its edge.
        fr *= 1.0 - 0.85 * smoothstep(0.17, 0.05, abs(dot(vB - vec3(0.0, 0.585, 0.33), vec3(0.0, 0.822, 0.57)) - 0.07));
        float back = 0.35 + 0.65 * clamp(dot(nn, uSun) * 0.6 + 0.5, 0.0, 1.0);
        outgoingLight += uRim * uRimAmt * fr * back * ${shell ? '(0.3 + 0.4 * vH)' : '0.2'};
        // Every hair is a tiny cylinder, so light runs across the coat in bands (Kajiya and Kay):
        // one sharp and the colour of the light, one wide and the colour of the fur.
        vec3 hv = normalize(uSun + vv), tt = normalize(vT); float facing = smoothstep(-0.25, 0.55, dot(nn, uSun)), jit = (hr.g - 0.5) * 0.5;
        float s1 = strand(normalize(tt + nn * (0.12 + jit)), hv, 70.0), s2 = strand(normalize(tt - nn * (0.18 - jit)), hv, 14.0);
        float up = clamp(nn.y * 0.6 + 0.4, 0.0, 1.0);
        outgoingLight += (uRim * s1 * (0.35 + hr.g) * 0.075 + uRim * vec3(1.0, 0.72, 0.66) * s2 * 0.026) * uRimAmt * facing * ${shell ? '(0.15 + 0.85 * vH * vH)' : '0.1'} * (1.0 - vTint * beans(vB));
        // And a little cool sky from above, which is what makes black look like black and not like a hole.
        outgoingLight += vec3(0.30, 0.36, 0.52) * up * up * strand(tt, normalize(vec3(0.0, 1.0, 0.25) + vv), 10.0) * 0.018 * uRimAmt * ${shell ? 'vH' : '0.1'};
        ${shell ? 'gl_FragColor = vec4(outgoingLight, diffuseColor.a);' : '#include <opaque_fragment>'}`);
    };
    m.customProgramCacheKey = () => 'theo' + shell;
    return m;
  };
  return { base: make(false), fur: make(true), u };
}
