/**
 * Theo's skeleton. A pose is a flat list of numbers; every number is on its own
 * spring, so any pose melts into any other. Walking, breathing, looking and
 * wagging are added on top each frame.
 */
import * as T from './three.js';
import { BIND, BONES, FACE, TAIL, TAIL_LEN, buildCollar, buildTheo } from './theo-shape.js';
import { canvas } from './paint.js';
import { TOUCHES, coat } from './theo-fur.js';
import { makeSway } from './sway.js';
import { stageWeights } from './attention.js';
import { RAD, TAU, clamp, ease, lerp, smooth } from './util.js';

const V = (...a) => new T.Vector3(...a);
const Q = () => new T.Quaternion();

/** Standing. Every other pose is written as what differs from this. Degrees and scene units. */
const STAND = {
  hx: 0, hy: 0.46, hz: -0.32, hp: 0, hw: 0, hr: 0, cx: 0, cy: 0.5, cz: 0.26, cp: 0, cw: 0, cr: 0,
  mx: 0, my: 0, mz: 0, fat: 1,
  flx: 0.13, fly: 0.07, flz: 0.29, flp: 0, frx: -0.13, fry: 0.07, frz: 0.29, frp: 0,
  llx: 0.16, lly: 0.07, llz: -0.37, llp: 0, lrx: -0.16, lry: 0.07, lrz: -0.37, lrp: 0,
  qo: 0, qy: 0, qz: 0, qs: 1,
  tp: 35, tw: 0, tc: 9, ts: 0, wa: 9, ws: 1.6,
  kx: 0, ky: 0.93, kz: 0.5, kp: 0, kw: 0, kr: 0, look: 1,
  er: 0, ef: 0, ol: 1, or: 1, sm: -1, pu: 0.45, mo: 0, to: 0, sq: 0,
};
const paws = (x, y, z) => ({ flx: x, fly: y, flz: z, frx: -x, fry: y, frz: z });
const feet = (x, y, z) => ({ llx: x, lly: y, llz: z, lrx: -x, lry: y, lrz: z });

export const POSES = {
  stand: {},
  sit: { hy: 0.27, hz: -0.2, hp: 58, cy: 0.57, cz: 0.07, cp: 62, my: -0.02, mz: -0.06, ...paws(0.095, 0.07, 0.24), ...feet(0.2, 0.065, 0.1), qo: 0.05, qy: -0.07, qz: 0.11, qs: 1.16, kx: 0, ky: 1.05, kz: 0.21, tp: -38, tw: 38, tc: 7, ts: 21, wa: 5, ws: 1.1 },
  loaf: { hy: 0.27, hz: -0.27, hp: -4, cy: 0.3, cz: 0.17, cp: 6, my: 0.015, fat: 1.13, ...paws(0.09, 0.09, 0.27), ...feet(0.17, 0.065, -0.2), qo: 0.04, qy: 0.03, qs: 1.08, kx: 0, ky: 0.66, kz: 0.38, tp: -42, tw: 48, tc: 8, ts: 20, wa: 3, ws: 0.8, ol: 0.72, or: 0.72 },
  sleep: { hx: 0.2, hy: 0.21, hz: -0.1, hp: -4, hw: 112, hr: 8, cx: -0.2, cy: 0.22, cz: -0.06, cp: 0, cw: 34, cr: -6, mx: -0.02, my: 0.0, mz: -0.17, fat: 1.08, flx: 0.02, fly: 0.07, flz: 0.34, frx: -0.2, fry: 0.07, frz: 0.3, llx: 0.16, lly: 0.07, llz: 0.2, lrx: 0.3, lry: 0.07, lrz: 0.14, qo: 0.02, qs: 1.1, kx: -0.08, ky: 0.35, kz: 0.32, kp: -10, kw: 26, kr: 10, look: 0, tp: -10, tw: -8, tc: 0, ts: -21, wa: 1.5, ws: 0.4, ol: 0, or: 0, er: 0.12 },
  crouch: { hy: 0.35, hz: -0.32, hp: -8, cy: 0.26, cz: 0.26, cp: -4, ...paws(0.14, 0.07, 0.42), ...feet(0.18, 0.07, -0.26), qy: 0.0, qs: 1.05, ky: 0.47, kz: 0.58, tp: -8, tc: 2, wa: 16, ws: 4.5, pu: 1, ef: 0.6 },
  stalk: { hy: 0.36, hz: -0.32, cy: 0.33, cz: 0.27, ky: 0.55, kz: 0.62, tp: -10, tc: 2, wa: 7, ws: 2.4, pu: 0.95, ef: 0.6 },
  stretch: { hy: 0.53, hz: -0.32, hp: -22, cy: 0.23, cz: 0.2, cp: -14, my: -0.05, ...paws(0.14, 0.06, 0.68), ...feet(0.16, 0.07, -0.36), ky: 0.55, kz: 0.48, kp: 24, look: 0.2, tp: 62, tc: 9, wa: 3, ol: 0, or: 0, sm: 1, er: 0.45 },
  arch: { hy: 0.58, cy: 0.56, my: 0.13, hp: 24, cp: -20, ky: 0.85, kz: 0.48, tp: 78, tc: 4, wa: 3 },
  flop: { hx: -0.02, hy: 0.21, hz: -0.3, hr: 82, cx: 0.0, cy: 0.21, cz: 0.26, cr: 78, fat: 1.08, flx: 0.4, fly: 0.32, flz: 0.32, frx: 0.42, fry: 0.13, frz: 0.44, llx: 0.42, lly: 0.3, llz: -0.3, lrx: 0.44, lry: 0.1, lrz: -0.42, kx: 0.06, ky: 0.27, kz: 0.55, kr: 66, kp: 4, look: 0.45, tp: -4, tw: -20, tc: 0, ts: -8, wa: 14, ws: 2 },
  belly: { hx: 0, hy: 0.24, hz: -0.27, hr: 168, hp: 4, cx: 0, cy: 0.24, cz: 0.26, cr: 170, cp: 4, fat: 1.1, flx: -0.13, fly: 0.56, flz: 0.32, frx: 0.15, fry: 0.53, frz: 0.36, llx: -0.22, lly: 0.5, llz: -0.3, lrx: 0.22, lry: 0.48, lrz: -0.34, kx: 0.05, ky: 0.27, kz: 0.58, kr: 128, kp: 0, look: 0.3, tp: 0, tw: 15, tc: 0, ts: 7, wa: 15, ws: 2, sm: 1, ol: 0.0, or: 0.0 },
  grab: { hx: 0, hy: 0.24, hz: -0.27, hr: 150, cx: 0, cy: 0.26, cz: 0.24, cr: 150, my: -0.03, fat: 1.06, flx: -0.02, fly: 0.55, flz: 0.56, frx: 0.14, fry: 0.56, frz: 0.6, llx: -0.06, lly: 0.55, llz: 0.02, lrx: 0.2, lry: 0.55, lrz: 0.0, kx: 0.02, ky: 0.4, kz: 0.62, kr: 118, kp: 20, look: 0, tp: 0, ts: 7, wa: 30, ws: 5, pu: 1, ol: 1, or: 1, er: 0.8 },
  drink: { hy: 0.43, hz: -0.32, hp: -10, cy: 0.33, cz: 0.24, cp: -10, ...paws(0.13, 0.07, 0.36), ...feet(0.17, 0.07, -0.3), qs: 1.05, ky: 0.44, kz: 0.6, kp: -36, look: 0, tp: -16, tw: 14, tc: 7, wa: 6, ws: 1.2, ol: 0.55, or: 0.55, pu: 0.6 },
  rear: { hy: 0.36, hz: -0.14, hp: 72, cy: 0.88, cz: 0.02, cp: 76, ...paws(0.13, 1.05, 0.38), ...feet(0.18, 0.07, 0.02), qy: -0.05, qz: 0.05, ky: 1.32, kz: 0.14, kp: 22, tp: -40, tc: 9, wa: 14, ws: 3, pu: 1, ef: 0.5 },
  air: { hy: 0.5, hz: -0.42, hp: 4, cy: 0.56, cz: 0.36, cp: 6, ...paws(0.12, 0.5, 0.74), ...feet(0.13, 0.26, -0.78), ky: 0.88, kz: 0.66, look: 0.4, tp: 16, tc: 2, wa: 2, pu: 1, er: 0.35 },

};
for (const k in POSES) POSES[k] = { ...STAND, ...POSES[k] };
const KEYS = Object.keys(STAND);
/** Things that must be quick no matter how lazy the body is. */
const FAST = { ol: 26, or: 26, mo: 18, to: 14, er: 18, ef: 16, pu: 7, sm: 20, sq: 14 };

const HAND = V(), WHITE = new T.Color(1, 1, 1);

/**
 * An eye: a clear dome with the iris set back inside it, so it shifts as you
 * move, a window shining on the front, and lids.
 */
function eyeMaterial(side) {
  return new T.ShaderMaterial({
    uniforms: { uOpen: { value: 1 }, uSmile: { value: -1 }, uPupil: { value: 0.5 }, uGaze: { value: new T.Vector2() }, uLight: { value: new T.Color(1, 1, 1) }, uGlow: { value: 0 }, uSide: { value: side }, uShine: { value: new T.Color(1, 1, 1) }, uLid: { value: new T.Color(0.0085, 0.0065, 0.011) } },
    vertexShader: 'varying vec3 vP, vE; void main(){ vP = position; vE = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz - position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec3 vP, vE; uniform float uOpen, uSmile, uPupil, uGlow, uSide; uniform vec2 uGaze; uniform vec3 uLight, uLid, uShine;
      float n1(float x){ return fract(sin(x * 127.1) * 43758.5453); }
      float fib(float a, float f){ float x = a * f, i = floor(x), t = fract(x); t = t * t * (3.0 - 2.0 * t); return mix(n1(mod(i, floor(6.2832 * f))), n1(mod(i + 1.0, floor(6.2832 * f))), t); }
      void main(){
        vec2 p = vP.xy; vec3 e = normalize(vE * vec3(1.0, 1.0, 0.5));
        // Looking through the dome at the iris behind it.
        vec2 q = p - uGaze * 0.2 - clamp(e.xy / max(e.z, 0.35), -0.8, 0.8) * 0.17 * max(0.0, 1.0 - dot(p, p));
        float r = length(q), a = atan(q.y, q.x) + 3.14159;
        vec2 pr = vec2(mix(0.13, 0.66, uPupil), mix(0.66, 0.74, uPupil));
        float pu = length(q / pr);
        // Gold at the rim, spring green towards the middle, and threads running between.
        float f1 = fib(a, 14.0), f2 = fib(a + r * 0.35, 38.0), f3 = fib(a - r * 0.2, 85.0), thread = f1 * 0.35 + f2 * 0.4 + f3 * 0.25;
        vec3 gold = vec3(0.93, 0.70, 0.13), lime = vec3(0.60, 0.74, 0.16), deep = vec3(0.30, 0.46, 0.13);
        vec3 col = mix(gold, lime, smoothstep(0.92, 0.45, r + (f1 - 0.5) * 0.3));
        col = mix(col, deep, smoothstep(1.55, 1.0, pu + (f2 - 0.5) * 0.35) * 0.75);
        col *= 0.72 + 0.56 * thread; col = mix(col, vec3(1.0, 0.95, 0.60), smoothstep(0.66, 0.95, f3 * 0.5 + f2 * 0.5) * 0.35 * smoothstep(0.95, 0.5, r));
        // Light that came in at the top pools at the bottom.
        col += vec3(0.75, 0.70, 0.22) * smoothstep(0.15, -0.7, q.y + q.x * 0.25 * uSide) * smoothstep(1.0, 0.72, r) * 0.42 * (0.6 + 0.8 * thread);
        col *= mix(1.0, 0.36, smoothstep(0.05, 0.98, p.y + p.x * p.x * 0.3));
        col = mix(col, vec3(0.10, 0.08, 0.02), smoothstep(0.80, 0.93, length(p) + (f2 - 0.5) * 0.04) * 0.85);
        col = mix(vec3(0.006, 0.005, 0.012), col, smoothstep(0.92, 1.06, pu + (f3 - 0.5) * 0.05));
        // Wet black edge.
        float ed = length(p); col = mix(col, vec3(0.012, 0.008, 0.014), smoothstep(0.88, 0.94, ed));
        col *= uLight; col += vec3(0.7, 0.9, 0.25) * uGlow * smoothstep(1.0, 0.7, r) * 0.55 * mix(0.12, 1.0, smoothstep(0.9, 1.08, pu)) * (0.7 + 0.5 * thread);
        // The window, bent by the curve of the eye.
        vec2 w = (p - vec2(-0.27, 0.37) - e.xy * 0.10) / vec2(0.25, 0.27); w += w * dot(p, p) * 0.18; w.x += w.y * 0.12;
        vec2 aw = abs(w); float pane = smoothstep(1.0, 0.9, max(aw.x, aw.y)) * smoothstep(1.55, 1.42, aw.x + aw.y) * mix(1.0, 0.45, smoothstep(0.10, 0.05, min(aw.x, aw.y)));
        float dot_ = smoothstep(0.115, 0.075, length(p - vec2(0.31, -0.30) - e.xy * 0.05)), rim = smoothstep(0.80, 0.87, ed) * smoothstep(0.95, 0.89, ed) * smoothstep(-0.35, -0.95, p.y);
        float sky = smoothstep(0.35, 0.95, ed) * smoothstep(0.0, 0.8, p.y);
        col += uShine * (0.35 + 0.65 * uLight.g) * (pane * 1.0 + dot_ * 0.6 + rim * 0.35 + sky * 0.05);
        // Lids are fur, so the eye is cut away where they cover it, and only their wet dark edge is drawn.
        float o = clamp(uOpen, 0.0, 1.0), x2 = p.x * p.x, in_ = -p.x * uSide;
        float top = mix(-0.10, 1.2, o) + (0.10 - x2 * 0.42) * (1.0 - o) - x2 * 0.35 * o - in_ * 0.20 * (1.0 - o);
        float bot = mix(-0.20, -1.2, smoothstep(0.0, 0.75, o)) + x2 * mix(-0.05, 0.30, o) + uSmile * (1.0 - o) * 0.12;
        float gap = min(top - p.y, p.y - bot); if (gap < 0.0) discard;
        col *= mix(1.0, smoothstep(0.0, 0.42, top - p.y) * 0.65 + 0.35, 1.0 - o);
        col = mix(vec3(0.016, 0.010, 0.014) * uLight, col, smoothstep(0.045, 0.085, gap));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

/** Cat noses are a soft triangle with a groove down the middle and a comma on each side. */
function noseShape() {
  const g = new T.SphereGeometry(1, 40, 28), p = g.attributes.position, c = [];
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const wide = y > 0 ? 1.06 - 0.12 * y : 1.06 + y * 0.72; x *= wide; y = y > 0 ? y * 0.72 + 0.08 * Math.abs(x) : y * 1.02;
    const groove = Math.exp(-((x / 0.10) ** 2)) * (y < 0.45 ? 0.16 : 0), nx = Math.abs(x) - 0.52, ny = y + 0.16 - nx * 0.5, hole = z > 0 ? Math.exp(-((nx / 0.2) ** 2 + (ny / 0.15) ** 2)) : 0;
    z -= groove + hole * 0.42; p.setXYZ(i, x, y, z); const k = 1 - 0.93 * Math.min(1, hole * 1.15) - groove * 1.5; c.push(k, k, k);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}
/** A hair that ends in nothing. */
function wisker(curve, r) {
  const n = 18, g = new T.TubeGeometry(curve, n, r, 5), p = g.attributes.position, c = V();
  for (let i = 0; i <= n; i++) { curve.getPointAt(i / n, c); const k = (1 - (i / n) ** 1.6) * 0.97 + 0.03; for (let j = 0; j <= 5; j++) { const q = i * 6 + j; p.setXYZ(q, c.x + (p.getX(q) - c.x) * k, c.y + (p.getY(q) - c.y) * k, c.z + (p.getZ(q) - c.z) * k); } } return g;
}

export function makeTheo({ ramp, env, onEnv, detail = 1, shells = 18 }) {
  const root = new T.Group(), skin = buildTheo(detail);
  const bones = BONES.map((n) => { const b = new T.Bone(); b.name = n; root.add(b); return b; });
  const B = Object.fromEntries(BONES.map((n, i) => [n, bones[i]]));
  const inv = BONES.map((n) => new T.Matrix4().makeTranslation(-BIND[n][0], -BIND[n][1], -BIND[n][2]));
  const skel = new T.Skeleton(bones, inv);
  const mats = coat(ramp, shells);
  const base = new T.SkinnedMesh(skin, mats.base);
  base.castShadow = true; base.receiveShadow = true;
  const shellGeo = new T.InstancedBufferGeometry();
  shellGeo.index = skin.index; Object.assign(shellGeo.attributes, skin.attributes); shellGeo.boundingSphere = skin.boundingSphere; shellGeo.instanceCount = shells;
  const furMesh = new T.SkinnedMesh(shellGeo, mats.fur);
  furMesh.receiveShadow = true;
  for (const m of [base, furMesh]) { m.frustumCulled = false; m.bind(skel, new T.Matrix4()); root.add(m); }

  // ---- the face
  const flat = (c, o = {}) => new T.MeshToonMaterial({ color: c, gradientMap: ramp, ...o }), real = (c, o = {}) => new T.MeshPhysicalMaterial({ color: c, envMap: env, envMapIntensity: 0.5, roughness: 0.4, ...o }), shiny = [];
  const face = new T.Group(); B.head.add(face);
  const dome = new T.SphereGeometry(1, 48, 28, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2);
  const eyes = [1, -1].map((s) => { const m = new T.Mesh(dome, eyeMaterial(s)); m.position.set(FACE.eye[0] * s, FACE.eye[1], FACE.eye[2]); m.rotation.set(-0.06, 0.42 * s, -0.1 * s, 'YXZ'); m.scale.set(0.094, 0.101, 0.05); face.add(m); return m; });
  const nose = new T.Mesh(noseShape(), real(0x8a4c5a, { vertexColors: true, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.35 })); nose.scale.set(0.036, 0.03, 0.021); nose.position.set(0, -0.052, 0.301); face.add(nose);
  const lipMat = flat(0x8d7482);
  const lip = (s) => new T.Mesh(wisker(new T.CatmullRomCurve3([V(0, -0.072, 0.318), V(0.004 * s, -0.096, 0.322), V(0.03 * s, -0.113, 0.319), V(0.062 * s, -0.098, 0.304)]), 0.0046), lipMat);
  face.add(lip(1), lip(-1));
  const seamMat = flat(0x6f5a66), SEAM = 0.045;
  const jaw = new T.Group(); jaw.position.set(0, -0.112, 0.282); face.add(jaw);
  const wetPink = real(0xe8687a, { roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.3, emissive: 0x7a1f30, emissiveIntensity: 0.28 }); shiny.push(wetPink);
  const maw = new T.Mesh(new T.SphereGeometry(1, 20, 14), flat(0x5e1f33)); jaw.add(maw);
  const inTongue = new T.Mesh(new T.SphereGeometry(1, 16, 12), wetPink); jaw.add(inTongue);
  const fangs = [1, -1].map((s) => { const m = new T.Mesh(new T.ConeGeometry(0.009, 0.03, 8).rotateX(Math.PI), flat(0xfff8ea)); m.position.set(0.03 * s, -0.012, 0.028); jaw.add(m); return m; });
  // The blep: a soft strip that comes out from under his lip and hangs over it, with a groove down the middle.
  const tongue = new T.Mesh(new T.PlaneGeometry(1, 1, 16, 14), real(0xd9707f, { roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.4, emissive: 0x6a1c2a, emissiveIntensity: 0.06, side: T.DoubleSide })); face.add(tongue); shiny.push(tongue.material);
  const stick = (to) => {
    const p = tongue.geometry.attributes.position, L = 0.026 + to * 0.03;
    for (let j = 0; j <= 14; j++) for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * TAU, v = j / 14, s = v * L, w = 0.0225 * (v < 0.5 ? 1 - 0.06 * v : Math.sqrt(Math.max(0, 1 - ((v - 0.5) / 0.5) ** 2.2)) * 0.97), ca = Math.cos(a), sa = Math.sin(a);
      // Forward over the lip, then down, with the very tip turning in.
      const x = ca * w, y = -0.101 - 0.013 * Math.min(1, Math.abs(x) / 0.03) ** 1.3 * (1 - v) - s * 0.94, z = 0.316 + 0.012 * Math.sin(Math.min(1, v * 1.5) * Math.PI * 0.5) - 0.012 * v * v, thick = 0.0085 * Math.min(1, w / 0.012);
      p.setXYZ(j * 17 + i, x, y, z + sa * thick * (sa > 0 ? 1 - 0.55 * Math.exp(-((ca / 0.2) ** 2)) * v * (1 - v * 0.55) * 1.6 : 0.7));
    }
    p.needsUpdate = true; tongue.geometry.computeVertexNormals();
  };
  {
    // Darker down the groove and where it goes into his mouth.
    const c = []; for (let j = 0; j <= 14; j++) for (let i = 0; i <= 16; i++) { const v = j / 14, k = (0.45 + 0.55 * smooth(0, 0.4, v)) * (1 - 0.38 * Math.exp(-((Math.cos((i / 16) * TAU) / 0.17) ** 2)) * (1 - smooth(0.55, 0.85, v))); c.push(k, k * k, k * k); }
    tongue.geometry.setAttribute('color', new T.Float32BufferAttribute(c, 3)); tongue.material.vertexColors = true;
  }
  stick(1); let stuck = 1;
  // Shut eyes: the seam where the lids meet, drawn as a soft curve lying in the fur.
  const seams = [1, -1].map((s) => {
    const make = (d) => { const c = new T.CatmullRomCurve3([-1, -0.5, 0, 0.5, 1].map((x) => V(x * 0.066, d * (0.5 - x * x) * 0.036 + x * s * 0.007, -x * x * 0.006 - Math.max(0, x * s) * 0.006))), g = new T.TubeGeometry(c, 28, 0.0058, 8), p = g.attributes.position, m = V(); for (let i = 0; i <= 28; i++) { c.getPointAt(i / 28, m); const k = Math.sqrt(Math.max(0.01, 1 - (i / 14 - 1) ** 2)); for (let j = 0; j <= 8; j++) { const q = i * 9 + j; p.setXYZ(q, m.x + (p.getX(q) - m.x) * k, m.y + (p.getY(q) - m.y) * k, m.z + (p.getZ(q) - m.z) * k); } } return g; };
    const g = new T.Group(), happy = new T.Mesh(make(1), seamMat), calm = new T.Mesh(make(-1), seamMat); g.add(happy, calm); g.position.set(FACE.eye[0] * s, FACE.eye[1] - 0.012, FACE.eye[2] + SEAM); g.rotation.set(-0.06, 0.42 * s, 0, 'YXZ'); face.add(g); return { g, happy, calm };
  });
  const wm = flat(0xf0ebf4, { transparent: true, opacity: 0.85 });
  const whiskers = [1, -1].flatMap((s) => [0, 1, 2, 3, 4].map((n) => {
    const i = n * 0.5, long = [0.8, 1, 1.08, 0.95, 0.72][n], c = new T.QuadraticBezierCurve3(V(0, 0, 0), V(0.16 * s * long, 0.03 - i * 0.022, 0.012), V(0.33 * s * long, 0.012 - i * 0.055, -0.06));
    const m = new T.Mesh(wisker(c, 0.0021), wm); m.position.set((0.082 + (n % 2) * 0.014) * s, -0.082 - i * 0.017, 0.287 - (n % 2) * 0.004); face.add(m); return { m, s, i };
  }));
  for (const s of [1, -1]) for (const [a, l] of [[0, 1], [1, 0.8]]) { const m = new T.Mesh(wisker(new T.QuadraticBezierCurve3(V(0, 0, 0), V(0.02 * s, 0.05 * l, 0.03), V((0.055 + a * 0.03) * s, 0.105 * l, 0.03)), 0.0013), wm); m.position.set((0.125 + a * 0.03) * s, 0.128 - a * 0.012, 0.225); face.add(m); }
  // Collar and bell.
  const cut = buildCollar(), strap = canvas(64, 64); { const [c, x] = strap; x.fillStyle = '#b8412c'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#7f2719'; x.fillRect(0, 0, 64, 9); x.fillRect(0, 55, 64, 9); x.fillStyle = '#f0cda0'; for (const y of [15, 45]) { x.beginPath(); x.roundRect(12, y, 40, 4, 2); x.fill(); } }
  const strapMap = new T.CanvasTexture(strap[0]); strapMap.wrapS = T.RepeatWrapping; strapMap.colorSpace = T.SRGBColorSpace; strapMap.anisotropy = 4;
  const band = new T.SkinnedMesh(cut.geo, real(0xffffff, { map: strapMap, roughness: 0.6, clearcoat: 0.2, clearcoatRoughness: 0.45, side: T.DoubleSide })); band.frustumCulled = false; band.bind(skel, new T.Matrix4()); root.add(band);
  const collar = new T.Group(); root.add(collar);
  const brass = real(0xe2a63a, { metalness: 1, roughness: 0.22, envMapIntensity: 1 }), dark = flat(0x2a180c);
  const bell = new T.Mesh(new T.SphereGeometry(0.052, 32, 24), brass); bell.position.set(0, -0.06, 0.045);
  const loop = new T.Mesh(new T.TorusGeometry(0.017, 0.0042, 10, 28), brass); loop.position.set(0, -0.006, 0.026); loop.rotation.y = 0.5;
  const belt = new T.Mesh(new T.TorusGeometry(0.052, 0.005, 10, 40).rotateX(Math.PI / 2), brass); belt.position.y = 0.004; bell.add(belt);
  const slit = new T.Mesh(new T.CapsuleGeometry(0.0042, 0.05, 4, 10).rotateZ(Math.PI / 2), dark); slit.position.set(0, -0.022, 0.0475); bell.add(slit);
  for (const x of [-1, 1]) { const o = new T.Mesh(new T.SphereGeometry(0.0085, 12, 10), dark); o.position.set(0.028 * x, -0.021, 0.0395); bell.add(o); }
  shiny.push(band.material, brass, nose.material);
  onEnv?.((e) => { for (const m of shiny) { m.envMap = e; m.needsUpdate = true; } });
  collar.add(loop, bell); band.receiveShadow = band.castShadow = bell.castShadow = true;

  // ---- state
  const at = { ...STAND }, vel = Object.fromEntries(KEYS.map((k) => [k, 0]));
  let goal = POSES.sit;
  Object.assign(at, goal);
  const touches = []; let nextTouch = 0;
  for (let i = 0; i < TOUCHES; i++) touches.push({ life: 0 });

  let maxShells = shells, lodDist = null;
  const origShells = shells;

  const me = {
    root, bones: B, collar, skin: mats.u, eyes,
    showBell(v) { bell.visible = loop.visible = !!v; },
    pos: V(0, 0, 0), yaw: 0, speed: 0, run: false, phase: 0,
    pose: 'sit', rate: 9,
    /** Overrides laid over the pose: expressions, a raised paw. Null lets go. */
    face: {}, limbs: {},
    /** World point to look at, or null. */
    gaze: null, attentionStage: null, sniff: 0, tilt: 0, cross: 0, wiggle: 0, purr: 0, kick: 0, startle: 0, blink: 0, lean: V(), light: 1, dark: 0, puff: 0, lick: 0, chatter: 0, knead: 0, tip: 0,
    /** 0 to 1. Heavy lids, slow blinks, tail and ears down. */
    tired: 0,
    /** A round thing his tail should go round, not through: x, z, radius, height. */
    bulk: null,
    head: V(), chest: V(), hips: V(), nose: V(), tailTip: V(), bell: V(),
    set(pose, rate = 9) { me.pose = pose; me.rate = rate; goal = POSES[pose]; },
    /** Thinner fur, for a computer that is struggling. */
    thin() {
      const next = Math.max(12, Math.round(maxShells * 0.85));
      if (next !== maxShells) { maxShells = next; lodDist = null; }
      shellGeo.instanceCount = mats.u.uShells.value = Math.min(shellGeo.instanceCount, maxShells);
    },
    /** Restore fur shells up toward the initial quality when headroom returns. */
    thicken() {
      const next = Math.min(origShells, Math.max(maxShells + 2, Math.round(maxShells * 1.15)));
      if (next !== maxShells) {
        maxShells = next;
        lodDist = null;
        shellGeo.instanceCount = mats.u.uShells.value = maxShells;
      }
    },
    /** Distance-based shell LOD with hysteresis to avoid flickering on small camera drift. */
    lod(camDist) {
      if (lodDist !== null && Math.abs(camDist - lodDist) < 0.25) return;
      lodDist = camDist;
      const minShells = Math.max(11, Math.round(maxShells * 0.62));
      shellGeo.instanceCount = mats.u.uShells.value = Math.round(lerp(maxShells, minShells, smooth(4.2, 7.8, camDist)));
    },
    snap() { Object.assign(at, goal, me.face); for (const k of KEYS) vel[k] = 0; sway.still(); },
    touch(p, d, w) { const i = nextTouch++ % TOUCHES; touches[i].life = w; mats.u.uTouch.value[i].set(p.x, p.y, p.z, w); mats.u.uPush.value[i].copy(d); if (w > 0.001) mats.u.uTouchOn.value = 1; },
    update,
    debug: () => ({
      look: { ...look },
      eyeLook: { ...eyeLook },
      exertion,
      gazeAge,
      blink: blLast,
      earAim: sway.ears.map((e) => ({ y: e.aimY ?? 0, p: e.aimP ?? 0 })),
    }),
  };

  const q = {}, tmp = V(), tmp2 = V(), prevDir = V(), eul = new T.Euler(), qa = Q(), qb = Q(), prevQ = Q(), DOWN = V(0, -1, 0), UP = V(0, 1, 0), qm = new T.Matrix4(), BACK = V(0, 0, -1);
  const PAW_Y_KEYS = ['fly', 'fry', 'lly', 'lry'], EAR_PAIRS = [[B.earL, 1, 0], [B.earR, -1, 1]], FRONT_LEGS = [['L', 1, 'fl'], ['R', -1, 'fr']], HIND_LEGS = [['L', 1, 'll'], ['R', -1, 'lr']];
  const sway = makeSway(TAIL), bulkAt = V(), look = { w: 0, p: 0, vw: 0, vp: 0 }, eyeLook = { w: 0, p: 0 };
  let t = 0, tailPhase = 0, nextBlink = 2, blinkT = -1, blLast = 0, earT = 0, earSide = 0, lastHead = 0, bellSwing = 0, bellV = 0;
  let gazeAge = 0, lastGazeW = 0, lastGazeP = 0, hadGaze = false;
  let exertion = 0, breathPhase = 0;
  let microHold = 2.8 + Math.random() * 2.8, microT = 0, microTx = 0, microTy = 0, microX = 0, microY = 0;
  let nextNoseTwitch = 1.5 + Math.random() * 3.0, noseT = 0;
  let nextDip = 9 + Math.random() * 5, dipT = -1;
  const rot = (out, p, w, r) => out.setFromEuler(eul.set(-p * RAD, w * RAD, r * RAD, 'YXZ'));
  const put = (b, x, y, z) => b.position.set(x, y, z);
  /** Point a bone built hanging down from `from` to `to`, stretching to fit. */
  const limb = (b, from, to, len) => { tmp.copy(to).sub(from); const l = tmp.length() || 1e-4; b.position.copy(from); b.quaternion.setFromUnitVectors(DOWN, tmp.multiplyScalar(1 / l)); const s = clamp(l / len, 0.3, 2.2), w = Math.pow(s, -0.28); b.scale.set(w, s, w); };

  function update(dt) {
    t += dt;
    // Springs.
    for (const k of KEYS) {
      const target = me.limbs[k] ?? me.face[k] ?? goal[k], f = FAST[k] ?? me.rate;
      const steps = 2, h = dt / steps, c = FAST[k] ? 1.8 : 1.55;
      for (let i = 0; i < steps; i++) { vel[k] += (f * f * (target - at[k]) - c * f * vel[k]) * h; at[k] += vel[k] * h; }
    }
    Object.assign(q, at);

    // Walking and running.
    const v = me.speed, gait = clamp(v / 0.5);
    if (v > 0.02) {
      const strideScale = clamp(v / 0.42, 0.32, 1);
      const cycle = (me.run ? 1.55 : 0.62) * strideScale;
      me.phase = (me.phase + (v * dt) / cycle) % 1;
      const amp = cycle / 4;
      const lift = (me.run ? 0.16 : 0.085) * gait;
      const step = (ph, kz, ky, kp) => {
        const f = (me.phase + ph) % 1;
        let z, y = 0;
        if (f < 0.55) z = 1 - (f / 0.55) * 2;
        else { const s = (f - 0.55) / 0.45; z = -1 + 2 * smooth(0, 1, s); y = Math.sin(s * Math.PI); }
        q[kz] += z * amp; q[ky] = Math.max(0.07, q[ky] + y * lift); q[kp] += y * -34 * gait;
      };
      const o = me.run ? [0, 0.1, 0.5, 0.6] : [0, 0.5, 0.75, 0.25];
      step(o[0], 'flz', 'fly', 'flp'); step(o[1], 'frz', 'fry', 'frp'); step(o[2], 'llz', 'lly', 'llp'); step(o[3], 'lrz', 'lry', 'lrp');
      const s1 = Math.sin(me.phase * TAU), s2 = Math.sin(me.phase * TAU * 2);
      if (me.run) { q.hp += s1 * 13; q.cp -= s1 * 11; q.my += s1 * 0.05; q.hy += 0.05 + s1 * 0.05; q.cy += 0.05 - s1 * 0.05; q.ky += 0.04 - s1 * 0.03; }
      else { q.hy += s2 * 0.012 * gait; q.cy -= s2 * 0.01 * gait; q.hx += s1 * 0.024 * gait; q.cx += s1 * 0.014 * gait; q.hr += s1 * 5 * gait; q.cr -= s1 * 4 * gait; q.hw += s1 * 6 * gait; q.kx += s1 * 0.006; q.ky += s2 * 0.008; }
    }
    if (me.pose === 'stand') {
      for (const k of PAW_Y_KEYS) {
        if (me.limbs[k] === undefined) q[k] = Math.max(0.07, q[k]);
      }
    }
    // Layered breathing by posture & exertion, purr, wiggle.
    const asleep = me.pose === 'sleep';
    exertion = clamp(exertion + (me.run || me.speed > 1.4 || me.pose === 'air' ? dt * 0.18 : -dt * 0.08));
    const freq = asleep ? 1.45 : (me.pose === 'loaf' || me.pose === 'sit') ? 2.15 + exertion * 1.4 : 2.6 + exertion * 2.1;
    breathPhase += dt * freq;
    const raw = Math.sin(breathPhase);
    const breath = raw > 0 ? Math.pow(raw, 0.85) : -Math.pow(-raw, 1.25);
    const amp = (asleep ? 0.028 : (me.pose === 'loaf' ? 0.015 : 0.012)) + exertion * 0.012;
    q.fat += breath * amp; q.my += breath * amp * 0.34; q.ky += breath * amp * (asleep ? 0.14 : 0.18);
    if (me.purr > 0.01) { const p = Math.sin(t * 150) * 0.0022 * me.purr; q.my += p; q.ky += p; }
    if (me.wiggle) { const w = Math.sin(t * 17) * me.wiggle; q.hx += w * 0.05; q.hw += w * 9; q.hr += w * 7; }
    if (me.kick) { const k = Math.sin(t * 26); q.llz += k * 0.14 * me.kick; q.lrz -= k * 0.14 * me.kick; q.lly += Math.cos(t * 26) * 0.06; }
    if (me.knead) { const k = Math.sin(t * 4.2); q.fly += Math.max(0, k) * 0.07 * me.knead; q.fry += Math.max(0, -k) * 0.07 * me.knead; q.cr += k * 3 * me.knead; }
    if (me.lick) { const k = Math.sin(t * 11); q.kp += k * 7 * me.lick; q.to = Math.max(q.to, (0.5 + 0.5 * k) * me.lick); }
    if (me.chatter) { q.mo = Math.max(q.mo, (Math.sin(t * 58) > 0 ? 0.42 : 0.1) * me.chatter); q.kr += Math.sin(t * 40) * me.chatter; }
    if (me.startle > 0) me.startle = Math.max(0, me.startle - dt * 1.8);
    q.my += me.startle * 0.12; q.er = Math.max(q.er, me.startle * 0.8); q.pu = Math.max(q.pu, me.startle);

    if (me.tired > 0 && !asleep) { const w = me.tired * (1 - me.startle); q.kp += w * 7; q.ky -= w * 0.03; q.er = Math.max(q.er, w * 0.4); q.tp -= w * 10; }
    // Subtle sleepy head dip.
    if (me.tired > 0.65 && !asleep && me.speed < 0.05 && me.startle < 0.1) {
      if (dipT < 0) {
        nextDip -= dt;
        if (nextDip <= 0) { dipT = 0; nextDip = 9 + Math.random() * 5; }
      }
      if (dipT >= 0) {
        dipT += dt;
        let dip = 0;
        if (dipT < 1.4) dip = smooth(0, 1.4, dipT);
        else if (dipT < 1.65) dip = 1 - smooth(1.4, 1.65, dipT);
        else dipT = -1;
        q.kp += dip * 6;
      }
    } else {
      dipT = -1;
    }

    // Staged attention: ear -> eyes -> head -> shoulders.
    root.position.copy(me.pos); root.rotation.set(-me.tip, me.yaw, 0, 'YXZ'); root.updateMatrixWorld();
    let tw = 0, tp = 0;
    if (me.gaze) {
      root.worldToLocal(tmp.copy(me.gaze)); tmp.sub(tmp2.set(q.kx, q.ky, q.kz));
      const w = Math.atan2(tmp.x, tmp.z) / RAD, p = Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z)) / RAD;
      if (Math.abs(w) < 140) { tw = clamp(w, -78, 78); tp = clamp(p, -48, 46); }
      if (!hadGaze || Math.hypot(tw - lastGazeW, tp - lastGazeP) > 12) {
        gazeAge = 0; lastGazeW = tw; lastGazeP = tp;
      } else {
        gazeAge += dt;
      }
      hadGaze = true;
    } else {
      hadGaze = false; gazeAge = 0;
    }
    const st = me.attentionStage ?? (hadGaze ? stageWeights(gazeAge) : { ear: 0, eyes: 1, head: 1, shoulders: 0 });
    eyeLook.w += (tw * q.look * st.eyes - eyeLook.w) * ease(22, dt);
    eyeLook.p += (tp * q.look * st.eyes - eyeLook.p) * ease(22, dt);
    look.w += (tw * q.look * st.head - look.w) * ease(6.8, dt);
    look.p += (tp * q.look * st.head - look.p) * ease(6.8, dt);
    let gx = clamp((eyeLook.w - look.w) / 36, -1, 1), gy = clamp((eyeLook.p - look.p) / 36, -1, 1);

    // Calm occasional micro-glances between long still periods.
    if (!asleep && me.speed < 0.04 && !me.cross && q.look > 0.5) {
      if (microT > 0) {
        microT -= dt;
        if (microT <= 0) microHold = 2.8 + Math.random() * 2.8;
      } else {
        microHold -= dt;
        if (microHold <= 0) {
          microT = 0.45 + Math.random() * 0.4;
          microTx = (Math.random() * 2 - 1) * 0.14;
          microTy = (Math.random() * 2 - 1) * 0.08;
        }
      }
    } else {
      microT = 0;
    }
    microX += ((microT > 0 ? microTx : 0) - microX) * ease(12, dt);
    microY += ((microT > 0 ? microTy : 0) - microY) * ease(12, dt);
    gx = clamp(gx + microX, -1, 1);
    gy = clamp(gy + microY, -1, 1);

    // His tail and ears are the last to hear about it. Only real movement counts, not breathing or purring.
    sway.update(dt, {
      turn: me.yaw / RAD, x: me.pos.x, z: me.pos.z,
      up: me.pos.y + at.hy, nod: at.kp + look.p, look: me.yaw / RAD + at.kw + look.w, high: me.pos.y + at.ky,
      earAim: me.gaze ? { yaw: tw, pitch: tp, weight: st.ear * (1 - clamp(q.er, 0, 1)) } : null,
    });

    // Torso.
    const shYaw = Math.abs(look.w) > 22 ? clamp((Math.abs(look.w) - 22) * Math.sign(look.w) * 0.28, -11, 11) * st.shoulders : 0;
    put(B.hips, q.hx, q.hy, q.hz); rot(B.hips.quaternion, q.hp, q.hw, q.hr); B.hips.scale.set(q.fat, 1, 1);
    put(B.chest, q.cx, q.cy, q.cz); rot(B.chest.quaternion, q.cp, q.cw + shYaw, q.cr); B.chest.scale.set(lerp(1, q.fat, 0.7), 1, 1);
    B.mid.quaternion.slerpQuaternions(B.hips.quaternion, B.chest.quaternion, 0.5);
    put(B.mid, (q.hx + q.cx) / 2 + q.mx, (q.hy + q.cy) / 2 - 0.01 + q.my, (q.hz + q.cz) / 2 + q.mz);
    { const l = Math.hypot(q.hx - q.cx, q.hy - q.cy, q.hz - q.cz) / 0.58; B.mid.scale.set(q.fat, clamp(1 / Math.sqrt(l), 0.92, 1.12), clamp(l, 0.8, 1.25)); }

    // Head.
    const L = me.lean;
    put(B.head, q.kx + L.x, q.ky + L.y, q.kz + L.z);
    rot(B.head.quaternion, q.kp + look.p, q.kw + look.w, q.kr + me.tilt);
    B.head.scale.set(1 + q.sq * 0.08, 1 - q.sq * 0.1, 1);
    tmp.set(0, 0.1, 0.1).applyQuaternion(B.chest.quaternion).add(B.chest.position);
    tmp2.set(0, -0.14, -0.06).applyQuaternion(B.head.quaternion).add(B.head.position);
    B.neck.position.lerpVectors(tmp, tmp2, 0.55); B.neck.quaternion.slerpQuaternions(B.chest.quaternion, B.head.quaternion, 0.45);
    { const w = look.w + q.ky * 60; bellV += ((w - lastHead) * 2 - bellSwing * 60 - bellV * 3) * dt; bellSwing += bellV * dt; lastHead = lerp(lastHead, w, ease(10, dt)); bell.rotation.z = clamp(bellSwing, -0.7, 0.7); }

    // Ears: flicks when he is only half listening.
    earT -= dt; if (earT < -4 - earSide * 3) { earT = 0.22; earSide = Math.random(); }
    for (const [b, s, i] of EAR_PAIRS) {
      tmp.set(0.2 * s, 0.18, -0.03).applyQuaternion(B.head.quaternion).add(B.head.position); b.position.copy(tmp);
      const flick = earT > 0 && (earSide > 0.5) === (i === 0) ? Math.sin(earT * 45) * 16 : 0, e = sway.ears[i];
      rot(qa, q.ef * 12 - q.er * 12 + e.p.x + (e.aimP ?? 0), -q.er * 42 * s + flick * s + (e.aimY ?? 0), -q.er * 46 * s - q.ef * -6 * s - e.r.x); b.quaternion.copy(B.head.quaternion).multiply(qa);
    }

    // Legs.
    for (const [n, s, k] of FRONT_LEGS) {
      tmp2.set(0.13 * s, -0.1, 0.03).applyQuaternion(B.chest.quaternion).add(B.chest.position);
      HAND.set(q[k + 'x'], q[k + 'y'], q[k + 'z']);
      const paw = B['pawF' + n]; paw.position.copy(HAND); 
      limb(B['arm' + n], tmp2, HAND, 0.33);
      rot(paw.quaternion, q[k + 'p'], 0, 0);
      // A paw in the air follows its arm.
      const up = smooth(0.14, 0.34, q[k + 'y'] - (me.speed > 0.05 ? 0.15 : 0)); if (up > 0) { tmp.copy(HAND).sub(tmp2).normalize(); qb.setFromUnitVectors(DOWN, tmp); paw.quaternion.slerp(qb, up * 0.85); }
    }
    for (const [n, s, k] of HIND_LEGS) {
      const ha = B['ha' + n];
      tmp2.set((0.15 + q.qo) * s, -0.1 + q.qy, -0.01 + q.qz).applyQuaternion(B.hips.quaternion).add(B.hips.position);
      ha.position.copy(tmp2); ha.quaternion.copy(B.hips.quaternion); ha.scale.setScalar(q.qs);
      HAND.set(q[k + 'x'], q[k + 'y'], q[k + 'z']);
      tmp2.set(0.01 * s, -0.04, -0.04).applyQuaternion(ha.quaternion).add(ha.position);
      limb(B['shin' + n], tmp2, HAND, 0.25);
      const paw = B['pawH' + n]; paw.position.copy(HAND); rot(paw.quaternion, q[k + 'p'], 0, 0);
      const up = smooth(0.16, 0.4, q[k + 'y'] - (me.speed > 0.05 ? 0.15 : 0)); if (up > 0) { tmp.copy(HAND).sub(tmp2).normalize(); qb.setFromUnitVectors(DOWN, tmp); paw.quaternion.slerp(qb, up * 0.8); }
    }

    // Tail: one long lazy S.
    tmp.set(0, 0.1, -0.18).applyQuaternion(B.hips.quaternion).add(B.hips.position);
    const bulk = me.bulk; if (bulk) root.worldToLocal(bulkAt.set(bulk[0], 0, bulk[1]));
    tailPhase = (tailPhase + dt * q.ws * TAU * 0.5) % TAU;
    const lowBob = 1 - smooth(24, 34, Math.abs(q.tp));
    let lag = 0, p = q.tp, w = q.tw + q.hw * lerp(0.6, 1, smooth(60, 100, Math.abs(q.hw)));
    prevDir.copy(BACK); prevQ.identity();
    for (let i = 0; i < TAIL; i++) {
      const b = B['t' + i], f = i / (TAIL - 1);
      const wave = Math.sin(tailPhase - i * 0.62) * q.wa * (0.35 + f);
      p += q.tc + lowBob * Math.sin(t * 1.1 - i * 0.7) * 1.5 + me.startle * 3 + sway.tail[i].p.x; lag += sway.tail[i].w.x; w += q.ts + wave;
      // Held up, it leans. Held out, it trails.
      const cp = Math.cos(p * RAD), up = 1 - Math.abs(cp); w += sway.tail[i].w.x; tmp2.set(Math.sin(w * RAD) * cp + Math.sin(lag * RAD) * up, Math.sin(p * RAD), -Math.cos(w * RAD) * cp);
      const floor = 0.068; if (tmp.y + tmp2.y * TAIL_LEN < floor) { tmp2.y = (floor - tmp.y) / TAIL_LEN; const h = Math.hypot(tmp2.x, tmp2.z) || 1, r = Math.sqrt(Math.max(0.05, 1 - tmp2.y ** 2)); tmp2.x *= r / h; tmp2.z *= r / h; }
      if (bulk && tmp.y + root.position.y < bulk[3]) { const nx = tmp.x + tmp2.x * TAIL_LEN - bulkAt.x, nz = tmp.z + tmp2.z * TAIL_LEN - bulkAt.z, e = Math.hypot(nx, nz) || 1; if (e < bulk[2]) { tmp2.x += ((nx / e) * (bulk[2] - e)) / TAIL_LEN; tmp2.z += ((nz / e) * (bulk[2] - e)) / TAIL_LEN; } }
      tmp2.normalize();
      qa.setFromUnitVectors(prevDir, tmp2); prevQ.premultiply(qa); prevDir.copy(tmp2);
      b.position.copy(tmp); b.quaternion.copy(prevQ); b.scale.setScalar(1 + me.puff * 0.7); b.scale.z = 1;
      tmp.addScaledVector(tmp2, TAIL_LEN);
    }
    me.tailTip.copy(tmp).applyMatrix4(root.matrixWorld);

    // The bell hangs from wherever the front of the strap has got to.
    collar.position.set(0, 0, 0); tmp2.set(0, 0, 0);
    for (const [i, w] of cut.pull) if (w) { const b = bones[i]; b.updateMatrix(); qm.multiplyMatrices(b.matrix, inv[i]); collar.position.addScaledVector(tmp.copy(cut.front).applyMatrix4(qm), w); tmp2.addScaledVector(tmp.copy(cut.out).transformDirection(qm), w); }
    { const l = Math.hypot(tmp2.x, tmp2.z); if (l > 0.12) collar.quaternion.slerp(qa.setFromAxisAngle(UP, Math.atan2(tmp2.x, tmp2.z)), 0.5); }

    // Eyes.
    const weary = me.tired * (1 - me.startle), LONG = 0.16 + weary * 0.75; nextBlink -= dt; if (nextBlink < 0) { blinkT = LONG; nextBlink = (2 + Math.random() * 4.5) * (1 - weary * 0.4); }
    blinkT -= dt; const bl = Math.max(blinkT > 0 ? Math.sin(clamp(blinkT / LONG) * Math.PI) ** (weary > 0.2 ? 0.6 : 1) : 0, me.blink);
    blLast = bl;
    const pupil = clamp(q.pu + me.dark * 0.4 - Math.max(0, me.light - 0.5) * 0.14 + me.purr * 0.12 + exertion * 0.12, 0.05, 1);
    for (let i = 0; i < eyes.length; i++) {
      const e = eyes[i];
      const u = e.material.uniforms; const o = Math.min(clamp(at[i ? 'or' : 'ol'] * (1 - bl)), 1 - weary * 0.48 + Math.sin(t * 0.7) * 0.05 * weary); u.uOpen.value = o; e.visible = o > 0.05; mats.u.uShut.value[i ? 'y' : 'x'] = 1 - o;
      e.scale.z = 0.05 * (0.55 + 0.45 * smooth(0.05, 0.5, o)); seams[i].g.visible = o < 0.12; seams[i].happy.visible = q.sm > 0.25; seams[i].calm.visible = !seams[i].happy.visible; u.uSmile.value = q.sm; u.uPupil.value += (pupil - u.uPupil.value) * ease(9, dt);
      u.uGaze.value.set(lerp(clamp(gx, -1, 1), i ? 1.5 : -1.5, me.cross), lerp(gy, -0.8, me.cross)); u.uLight.value.setScalar(lerp(0.5, 1.12, me.light)); u.uGlow.value = me.dark * 0.8; u.uShine.value.copy(mats.u.uRim.value).lerp(WHITE, 0.55);
    }
    for (const m of shiny) m.envMapIntensity = (m.metalness ? 1 : 0.5) * lerp(0.35, 1, me.light);
    // Mouth, nose & whiskers.
    const mo = clamp(q.mo); jaw.visible = mo > 0.03; maw.scale.set(0.046 + mo * 0.014, 0.008 + mo * 0.062, 0.034); maw.position.y = -mo * 0.05;
    inTongue.scale.set(0.034, 0.006 + mo * 0.022, 0.022); inTongue.position.set(0, -mo * 0.082, 0.018); for (const f of fangs) f.visible = mo > 0.35;
    const to = clamp(q.to); tongue.visible = to > 0.04; if (tongue.visible && Math.abs(to - stuck) > 0.004) stick(stuck = to);
    const invest = asleep ? 0 : clamp(Math.max(me.sniff, q.ef * 0.75, me.gaze && me.gaze.distanceTo(me.head) < 1.3 ? 0.55 : 0), 0, 1);
    let twitch = 0;
    if (!asleep) {
      nextNoseTwitch -= dt * (1 + invest * 2.2);
      if (nextNoseTwitch <= 0) { noseT = 0.28 + Math.random() * 0.18; nextNoseTwitch = 1.8 + Math.random() * 3.6; }
      if (noseT > 0) { noseT = Math.max(0, noseT - dt); twitch = Math.max(0, Math.sin(noseT * 34)) * Math.sin(clamp(noseT / 0.35) * Math.PI); }
    } else {
      noseT = 0;
    }
    nose.position.y = -0.052 + twitch * 0.0028;
    nose.scale.x = 0.036 * (1 + twitch * 0.045);
    const wAmp = asleep ? 0.003 : 0.012;
    for (const k of whiskers) {
      k.m.rotation.z = k.s * (Math.sin(t * 2 + k.i) * wAmp + q.ef * 0.12 + mo * 0.1);
      k.m.rotation.y = -k.s * invest * 0.14;
    }

    // Fur.
    let anyActive = false;
    for (let i = 0; i < TOUCHES; i++) {
      const x = touches[i];
      x.life *= Math.exp(-dt * 1.5);
      mats.u.uTouch.value[i].w = x.life;
      if (x.life > 0.001) anyActive = true;
    }
    mats.u.uTouchOn.value = anyActive ? 1 : 0;
    mats.u.uTime.value = t; mats.u.uPuff.value = 1 + me.puff * 0.7;
    root.updateMatrixWorld(true);
    me.head.setFromMatrixPosition(B.head.matrixWorld); me.chest.setFromMatrixPosition(B.mid.matrixWorld).lerp(tmp.setFromMatrixPosition(B.chest.matrixWorld), 0.6); me.hips.setFromMatrixPosition(B.hips.matrixWorld);
    me.nose.set(0, -0.05, 0.32).applyMatrix4(B.head.matrixWorld); me.bell.setFromMatrixPosition(bell.matrixWorld);
  }
  return me;
}
