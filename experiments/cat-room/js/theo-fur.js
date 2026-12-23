/** Theo's coat: thin shells of skin stacked outwards, each showing less hair than the last. */
import * as T from './three.js';
import { seeded } from './util.js';

/** Touches bend the fur: xyz is where, w is how hard. */
export const TOUCHES = 8;

/** Each pixel says how tall the hair is there. */
function hair() {
  const S = 256, cells = 46, a = new Uint8Array(S * S * 4), r = seeded(9), pts = [];
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) pts.push([(i + 0.15 + r() * 0.7) / cells, (j + 0.15 + r() * 0.7) / cells, 0.55 + r() * 0.45, r()]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x + 0.5) / S, v = (y + 0.5) / S, ci = Math.floor(u * cells), cj = Math.floor(v * cells);
    let best = 0, tone = 0;
    for (let dj = -1; dj < 2; dj++) for (let di = -1; di < 2; di++) {
      const p = pts[((cj + dj + cells) % cells) * cells + ((ci + di + cells) % cells)];
      let dx = Math.abs(p[0] - u), dy = Math.abs(p[1] - v); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy);
      const q = p[2] * (1 - ((dx * dx + dy * dy) * cells * cells) / 0.62);
      if (q > best) { best = q; tone = p[3]; }
    }
    const o = (y * S + x) * 4;
    a[o] = best * 255; a[o + 1] = tone * 255; a[o + 3] = 255;
  }
  const t = new T.DataTexture(a, S, S);
  t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true;
  return t;
}

export function coat(ramp, shells) {
  const u = {
    uHair: { value: hair() }, uShells: { value: shells }, uTime: { value: 0 }, uPuff: { value: 1 },
    uTouch: { value: Array.from({ length: TOUCHES }, () => new T.Vector4(0, -9, 0, 0)) },
    uPush: { value: Array.from({ length: TOUCHES }, () => new T.Vector3()) },
    uRim: { value: new T.Color(1, 0.8, 0.5) }, uSun: { value: new T.Vector3(0, 1, 0) }, uRimAmt: { value: 1 },
  };
  const make = (shell) => {
    const m = new T.MeshToonMaterial({ gradientMap: ramp, color: 0xffffff });
    if (shell) m.alphaToCoverage = true;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute float aFur; attribute vec3 aComb; attribute float aTint;
        uniform float uShells, uTime, uPuff; uniform vec4 uTouch[${TOUCHES}]; uniform vec3 uPush[${TOUCHES}];
        varying float vH, vTint, vFur; varying vec3 vB, vBN, vW;`)
        .replace('#include <skinning_vertex>', `#include <skinning_vertex>
        vB = position; vBN = normal; vTint = aTint; vFur = aFur;
        ${shell ? `vH = (float(gl_InstanceID) + 1.0) / uShells;` : 'vH = 0.0;'}
        ${shell ? `{
          vec3 n0 = normalize(objectNormal);
          vec3 cb = (bindMatrixInverse * skinMatrix * bindMatrix * vec4(aComb, 0.0)).xyz;
          vec3 w0 = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vec3 bend = cb * 0.85 + vec3(0.0, -0.22, 0.0);
          float flat_ = 0.0;
          for (int i = 0; i < ${TOUCHES}; i++) { vec3 d = w0 - uTouch[i].xyz; float f = uTouch[i].w * exp(-dot(d, d) * 55.0); bend += (transpose(mat3(modelMatrix)) * uPush[i]) * f * 2.6; flat_ += f; }
          bend += 0.05 * vec3(sin(uTime * 1.7 + w0.x * 9.0), 0.0, cos(uTime * 1.3 + w0.z * 8.0));
          vec3 dir = normalize(n0 + bend * vH * 0.95);
          transformed += dir * aFur * uPuff * vH * (1.0 - 0.6 * clamp(flat_, 0.0, 1.0));
        }` : ''}
        vW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D uHair; uniform vec3 uRim, uSun; uniform float uRimAmt;
        varying float vH, vTint, vFur; varying vec3 vB, vBN, vW;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 an = abs(vBN);
        vec2 huv = an.x > an.y && an.x > an.z ? vB.zy : an.y > an.z ? vB.xz : vB.xy;
        vec4 hr = texture2D(uHair, huv * 1.9);
        ${shell ? `if (vFur < 0.004) discard;
        float cover = smoothstep(vH - 0.10, vH + 0.10, hr.r * 1.12 - 0.04);
        if (cover < 0.12) discard;` : ''}
        // Black, but the brown and plum kind that shows up in the sun.
        vec3 root = vec3(0.012, 0.009, 0.016), tip = mix(vec3(0.026, 0.021, 0.033), vec3(0.037, 0.028, 0.036), hr.g);
        vec3 fc = mix(root, tip, ${shell ? '0.25 + 0.75 * vH' : '0.2'});
        diffuseColor.rgb = mix(fc, vec3(0.36, 0.17, 0.21), vTint * 0.85);
        ${shell ? 'diffuseColor.a = cover;' : ''}`)
        .replace('#include <opaque_fragment>', `
        vec3 vv = normalize(cameraPosition - vW), nn = inverseTransformDirection(normal, viewMatrix);
        float fr = pow(1.0 - clamp(dot(nn, vv), 0.0, 1.0), 3.0) * (0.8 + 0.2 * hr.g);
        float back = 0.35 + 0.65 * clamp(dot(nn, uSun) * 0.6 + 0.5, 0.0, 1.0);
        outgoingLight += uRim * uRimAmt * fr * back * ${shell ? '(0.3 + 0.4 * vH)' : '0.2'};
        // A soft sheen down the back, the way short black fur shines.
        float sheen = pow(clamp(dot(nn, normalize(uSun + vv)), 0.0, 1.0), 7.0);
        outgoingLight += uRim * uRimAmt * sheen * 0.055 * (1.0 - vTint);
        ${shell ? 'gl_FragColor = vec4(outgoingLight, diffuseColor.a);' : '#include <opaque_fragment>'}`);
    };
    m.customProgramCacheKey = () => 'theo' + shell;
    return m;
  };
  return { base: make(false), fur: make(true), u };
}
