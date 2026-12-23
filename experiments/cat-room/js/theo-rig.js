/**
 * Theo's skeleton. A pose is a flat list of numbers; every number is on its own
 * spring, so any pose melts into any other. Walking, breathing, looking and
 * wagging are added on top each frame.
 */
import * as T from './three.js';
import { BIND, BONES, FACE, TAIL, TAIL_LEN, buildTheo } from './theo-shape.js';
import { TOUCHES, coat } from './theo-fur.js';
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
  sit: { hy: 0.27, hz: -0.2, hp: 58, cy: 0.59, cz: 0.07, cp: 62, my: -0.02, mz: -0.06, ...paws(0.095, 0.07, 0.24), ...feet(0.2, 0.065, 0.1), qo: 0.05, qy: -0.07, qz: 0.11, qs: 1.16, kx: 0, ky: 1.03, kz: 0.2, tp: -38, tw: 38, tc: 7, ts: 21, wa: 5, ws: 1.1 },
  loaf: { hy: 0.27, hz: -0.27, hp: -4, cy: 0.3, cz: 0.17, cp: 6, my: 0.015, fat: 1.13, ...paws(0.09, 0.09, 0.27), ...feet(0.17, 0.065, -0.2), qo: 0.04, qy: 0.03, qs: 1.08, kx: 0, ky: 0.66, kz: 0.38, tp: -42, tw: 48, tc: 8, ts: 20, wa: 3, ws: 0.8, ol: 0.72, or: 0.72 },
  sleep: { hx: 0.2, hy: 0.21, hz: -0.1, hp: -4, hw: 112, hr: 8, cx: -0.2, cy: 0.22, cz: -0.06, cp: 0, cw: 34, cr: -6, mx: -0.02, my: 0.0, mz: -0.17, fat: 1.08, flx: 0.02, fly: 0.07, flz: 0.34, frx: -0.2, fry: 0.07, frz: 0.3, llx: 0.16, lly: 0.07, llz: 0.2, lrx: 0.3, lry: 0.07, lrz: 0.14, qo: 0.02, qs: 1.1, kx: -0.08, ky: 0.35, kz: 0.32, kp: -10, kw: 26, kr: 10, look: 0, tp: -10, tw: -8, tc: 0, ts: -21, wa: 1.5, ws: 0.4, ol: 0, or: 0, er: 0.12 },
  crouch: { hy: 0.35, hz: -0.32, hp: -8, cy: 0.26, cz: 0.26, cp: -4, ...paws(0.14, 0.07, 0.42), ...feet(0.18, 0.07, -0.26), qy: 0.0, qs: 1.05, ky: 0.47, kz: 0.58, tp: -8, tc: 2, wa: 16, ws: 4.5, pu: 1, ef: 0.6 },
  stalk: { hy: 0.36, hz: -0.32, cy: 0.33, cz: 0.27, ky: 0.55, kz: 0.62, tp: -10, tc: 2, wa: 7, ws: 2.4, pu: 0.95, ef: 0.6 },
  stretch: { hy: 0.53, hz: -0.32, hp: -22, cy: 0.23, cz: 0.2, cp: -14, my: -0.05, ...paws(0.14, 0.06, 0.68), ...feet(0.16, 0.07, -0.36), ky: 0.55, kz: 0.48, kp: 24, look: 0.2, tp: 62, tc: 9, wa: 3, ol: 0, or: 0, sm: 1, er: 0.45 },
  arch: { hy: 0.58, cy: 0.56, my: 0.13, hp: 24, cp: -20, ky: 0.85, kz: 0.48, tp: 78, tc: 4, wa: 3 },
  flop: { hx: -0.02, hy: 0.21, hz: -0.3, hr: 82, cx: 0.0, cy: 0.21, cz: 0.26, cr: 78, fat: 1.08, flx: 0.4, fly: 0.32, flz: 0.32, frx: 0.42, fry: 0.13, frz: 0.44, llx: 0.42, lly: 0.3, llz: -0.3, lrx: 0.44, lry: 0.1, lrz: -0.42, kx: 0.06, ky: 0.27, kz: 0.55, kr: 66, kp: 4, look: 0.45, tp: -4, tw: -20, tc: 0, ts: -8, wa: 14, ws: 2 },
  belly: { hx: 0, hy: 0.24, hz: -0.27, hr: 168, hp: 4, cx: 0, cy: 0.24, cz: 0.26, cr: 170, cp: 4, fat: 1.1, flx: -0.13, fly: 0.56, flz: 0.32, frx: 0.15, fry: 0.53, frz: 0.36, llx: -0.22, lly: 0.5, llz: -0.3, lrx: 0.22, lry: 0.48, lrz: -0.34, kx: 0.05, ky: 0.27, kz: 0.58, kr: 128, kp: 0, look: 0.3, tp: 0, tw: 15, tc: 0, ts: 7, wa: 15, ws: 2, sm: 1, ol: 0.0, or: 0.0 },
  grab: { hx: 0, hy: 0.24, hz: -0.27, hr: 150, cx: 0, cy: 0.26, cz: 0.24, cr: 150, my: -0.03, fat: 1.06, flx: -0.02, fly: 0.55, flz: 0.56, frx: 0.14, fry: 0.56, frz: 0.6, llx: -0.06, lly: 0.55, llz: 0.02, lrx: 0.2, lry: 0.55, lrz: 0.0, kx: 0.02, ky: 0.4, kz: 0.62, kr: 118, kp: 20, look: 0, tp: 0, ts: 7, wa: 30, ws: 5, pu: 1, ol: 1, or: 1, er: 0.8 },
  rear: { hy: 0.36, hz: -0.14, hp: 72, cy: 0.88, cz: 0.02, cp: 76, ...paws(0.13, 1.05, 0.38), ...feet(0.18, 0.07, 0.02), qy: -0.05, qz: 0.05, ky: 1.32, kz: 0.14, kp: 22, tp: -40, tc: 9, wa: 14, ws: 3, pu: 1, ef: 0.5 },
  air: { hy: 0.5, hz: -0.42, hp: 4, cy: 0.56, cz: 0.36, cp: 6, ...paws(0.12, 0.5, 0.74), ...feet(0.13, 0.26, -0.78), ky: 0.88, kz: 0.66, look: 0.4, tp: 16, tc: 2, wa: 2, pu: 1, er: 0.35 },

};
for (const k in POSES) POSES[k] = { ...STAND, ...POSES[k] };
const KEYS = Object.keys(STAND);
/** Things that must be quick no matter how lazy the body is. */
const FAST = { ol: 26, or: 26, mo: 18, to: 14, er: 18, ef: 16, pu: 7, sm: 20, sq: 14 };

const HAND = V();

/** Eyes are painted by a shader on a little dome, lids and all. */
function eyeMaterial(side) {
  return new T.ShaderMaterial({
    uniforms: { uOpen: { value: 1 }, uSmile: { value: -1 }, uPupil: { value: 0.5 }, uGaze: { value: new T.Vector2() }, uLight: { value: new T.Color(1, 1, 1) }, uGlow: { value: 0 }, uSide: { value: side }, uLid: { value: new T.Color(0.0085, 0.0065, 0.011) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec3 vP; uniform float uOpen, uSmile, uPupil, uGlow, uSide; uniform vec2 uGaze; uniform vec3 uLight, uLid;
      void main(){
        vec2 p = vP.xy; vec2 q = p - uGaze * 0.2;
        float r = length(q);
        vec3 col = mix(vec3(0.95, 0.80, 0.22), vec3(0.50, 0.66, 0.16), smoothstep(0.85, 0.25, r));
        col = mix(col, vec3(1.0, 0.95, 0.55), smoothstep(0.1, -0.75, q.y) * 0.55 * smoothstep(0.95, 0.6, r));
        float streak = 0.5 + 0.5 * sin(atan(q.y, q.x) * 26.0); col *= 0.93 + 0.1 * streak * smoothstep(0.9, 0.4, r);
        col *= mix(1.0, 0.45, smoothstep(0.2, 1.0, p.y));
        col = mix(col, vec3(0.03, 0.02, 0.03), smoothstep(0.84, 0.95, length(p)));
        vec2 pr = vec2(mix(0.13, 0.66, uPupil), mix(0.66, 0.74, uPupil));
        float pu = length(q / pr);
        col = mix(vec3(0.012, 0.01, 0.022), col, smoothstep(0.93, 1.03, pu));
        col *= uLight; col += vec3(0.7, 0.9, 0.25) * uGlow * smoothstep(1.0, 0.7, r) * 0.6;
        col += vec3(1.0) * (0.35 + 0.65 * uLight.g) * (smoothstep(0.25, 0.2, length(p - vec2(-0.27, 0.36))) + 0.7 * smoothstep(0.12, 0.08, length(p - vec2(0.3, -0.28))));
        // Lids: straight for sleepy, curved up when he is pleased.
        float o = clamp(uOpen, 0.0, 1.0), x2 = p.x * p.x;
        float top = mix(-0.12, 1.15, o) - x2 * mix(0.0, 0.35, o) + p.x * uSide * 0.22 * (1.0 - o) * step(0.02, o);
        float bot = mix(-0.12, -1.15, smoothstep(0.0, 0.55, o)) + x2 * 0.3 * o;
        float curve = uSmile > 0.0 ? 0.16 - x2 * 0.62 : -0.22 + x2 * 0.42;
        float shut = 1.0 - smoothstep(0.03, 0.14, o);
        float lid = max(smoothstep(top - 0.03, top + 0.03, p.y), smoothstep(bot + 0.03, bot - 0.03, p.y));
        vec3 lc = uLid * uLight * 1.5;
        float ln = smoothstep(0.13, 0.07, abs(p.y - curve)) * smoothstep(0.92, 0.8, abs(p.x));
        vec3 closed = mix(lc, vec3(0.42, 0.32, 0.37) * (uLight * 0.6 + 0.1), ln);
        col = mix(col, lc, lid); col = mix(col, closed, shut);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

export function makeTheo({ ramp, detail = 1, shells = 18 }) {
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
  const flat = (c, o = {}) => new T.MeshToonMaterial({ color: c, gradientMap: ramp, ...o });
  const face = new T.Group(); B.head.add(face);
  const dome = new T.SphereGeometry(1, 28, 20, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2);
  const eyes = [1, -1].map((s) => { const m = new T.Mesh(dome, eyeMaterial(s)); m.position.set(FACE.eye[0] * s, FACE.eye[1], FACE.eye[2]); m.rotation.set(-0.06, 0.42 * s, -0.1 * s, 'YXZ'); m.scale.set(0.094, 0.101, 0.05); face.add(m); return m; });
  const nose = new T.Mesh(new T.SphereGeometry(1, 14, 10), flat(0x9a5f6e)); nose.scale.set(0.034, 0.022, 0.018); nose.position.set(0, -0.052, 0.3); face.add(nose);
  const lipMat = flat(0x8d7482);
  const lip = (s) => new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([V(0, -0.072, 0.311), V(0.004 * s, -0.096, 0.314), V(0.03 * s, -0.113, 0.311), V(0.062 * s, -0.098, 0.296)]), 14, 0.0052, 6), lipMat);
  face.add(lip(1), lip(-1));
  const jaw = new T.Group(); jaw.position.set(0, -0.112, 0.282); face.add(jaw);
  const maw = new T.Mesh(new T.SphereGeometry(1, 20, 14), flat(0x5e1f33)); jaw.add(maw);
  const inTongue = new T.Mesh(new T.SphereGeometry(1, 16, 12), flat(0xf0838f)); jaw.add(inTongue);
  const fangs = [1, -1].map((s) => { const m = new T.Mesh(new T.ConeGeometry(0.009, 0.03, 8).rotateX(Math.PI), flat(0xfff8ea)); m.position.set(0.03 * s, -0.012, 0.028); jaw.add(m); return m; });
  // The blep.
  const tg = new T.SphereGeometry(1, 18, 14); { const p = tg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, p.getZ(i) * (1 - 0.35 * Math.max(0, 1 - Math.abs(p.getX(i)) * 3)) + 0.5 * Math.max(0, -y) ** 2); } tg.computeVertexNormals(); }
  const tongue = new T.Mesh(tg, flat(0xff8794)); face.add(tongue);
  const wm = flat(0xe9e2ee, { transparent: true, opacity: 0.75 });
  const whiskers = [1, -1].flatMap((s) => [0, 1, 2].map((i) => {
    const c = new T.QuadraticBezierCurve3(V(0, 0, 0), V(0.15 * s, 0.022 - i * 0.022, 0.0), V(0.3 * s, 0.01 - i * 0.05, -0.05));
    const m = new T.Mesh(new T.TubeGeometry(c, 10, 0.0028, 4), wm); m.position.set(0.085 * s, -0.085 - i * 0.016, 0.285); face.add(m); return { m, s, i };
  }));
  // Collar and bell.
  const collar = new T.Group(); root.add(collar);
  const band = new T.Mesh(new T.TorusGeometry(0.225, 0.03, 10, 40).rotateX(Math.PI / 2), flat(0xd9573f)); band.scale.set(1, 1.3, 0.95);
  const bell = new T.Mesh(new T.SphereGeometry(0.052, 16, 12), flat(0xffc84a)); bell.position.set(0, -0.045, 0.262);
  const slit = new T.Mesh(new T.BoxGeometry(0.052, 0.008, 0.02), flat(0x6d4320)); slit.position.set(0, -0.012, 0.036); bell.add(slit);
  collar.add(band, bell); band.castShadow = bell.castShadow = true;

  // ---- state
  const at = { ...STAND }, vel = Object.fromEntries(KEYS.map((k) => [k, 0]));
  let goal = POSES.sit;
  Object.assign(at, goal);
  const touches = []; let nextTouch = 0;
  for (let i = 0; i < TOUCHES; i++) touches.push({ life: 0 });

  const me = {
    root, bones: B, skin: mats.u, eyes,
    pos: V(0, 0, 0), yaw: 0, speed: 0, run: false, phase: 0,
    pose: 'sit', rate: 9,
    /** Overrides laid over the pose: expressions, a raised paw. Null lets go. */
    face: {}, limbs: {},
    /** World point to look at, or null. */
    gaze: null, tilt: 0, wiggle: 0, purr: 0, kick: 0, startle: 0, blink: 0, lean: V(), light: 1, dark: 0, puff: 0, lick: 0, chatter: 0, knead: 0, tip: 0,
    head: V(), chest: V(), hips: V(), nose: V(), tailTip: V(),
    set(pose, rate = 9) { me.pose = pose; me.rate = rate; goal = POSES[pose]; },
    snap() { Object.assign(at, goal, me.face); for (const k of KEYS) vel[k] = 0; },
    touch(p, d, w) { const i = nextTouch++ % TOUCHES; touches[i].life = w; mats.u.uTouch.value[i].set(p.x, p.y, p.z, w); mats.u.uPush.value[i].copy(d); },
    update,
  };

  const q = {}, tmp = V(), tmp2 = V(), eul = new T.Euler(), qa = Q(), qb = Q(), DOWN = V(0, -1, 0), BACK = V(0, 0, -1);
  const look = { w: 0, p: 0, vw: 0, vp: 0 };
  let t = 0, nextBlink = 2, blinkT = -1, earT = 0, earSide = 0, lastHead = 0, bellSwing = 0, bellV = 0;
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
      const cycle = me.run ? 1.55 : 0.62; me.phase = (me.phase + (v * dt) / cycle) % 1;
      const amp = (cycle / 4) * gait, lift = (me.run ? 0.16 : 0.085) * gait;
      const step = (ph, kz, ky, kp) => { const f = (me.phase + ph) % 1; let z, y = 0; if (f < 0.5) z = 1 - f * 4; else { const s = (f - 0.5) * 2; z = -1 + 2 * smooth(0, 1, s); y = Math.sin(s * Math.PI); } q[kz] += z * amp; q[ky] += y * lift; q[kp] += y * -34 * gait; };
      const o = me.run ? [0, 0.1, 0.5, 0.6] : [0, 0.5, 0.75, 0.25];
      step(o[0], 'flz', 'fly', 'flp'); step(o[1], 'frz', 'fry', 'frp'); step(o[2], 'llz', 'lly', 'llp'); step(o[3], 'lrz', 'lry', 'lrp');
      const s1 = Math.sin(me.phase * TAU), s2 = Math.sin(me.phase * TAU * 2);
      if (me.run) { q.hp += s1 * 13; q.cp -= s1 * 11; q.my += s1 * 0.05; q.hy += 0.05 + s1 * 0.05; q.cy += 0.05 - s1 * 0.05; q.ky += 0.04 - s1 * 0.03; }
      else { q.hy += s2 * 0.012 * gait; q.cy -= s2 * 0.01 * gait; q.hx += s1 * 0.022 * gait; q.hr += s1 * 5 * gait; q.cr -= s1 * 4 * gait; q.hw += s1 * 6 * gait; q.kx += s1 * 0.006; q.ky += s2 * 0.008; }
    }
    // Breath, purr, wiggle.
    const asleep = me.pose === 'sleep', br = Math.sin(t * (asleep ? 1.5 : 2.5)) * (asleep ? 0.026 : 0.013);
    q.fat += br; q.my += br * 0.35; q.ky += br * 0.22;
    if (me.purr > 0.01) { const p = Math.sin(t * 150) * 0.0022 * me.purr; q.my += p; q.ky += p; }
    if (me.wiggle) { const w = Math.sin(t * 17) * me.wiggle; q.hx += w * 0.05; q.hw += w * 9; q.hr += w * 7; }
    if (me.kick) { const k = Math.sin(t * 26); q.llz += k * 0.14 * me.kick; q.lrz -= k * 0.14 * me.kick; q.lly += Math.cos(t * 26) * 0.06; }
    if (me.knead) { const k = Math.sin(t * 4.2); q.fly += Math.max(0, k) * 0.07 * me.knead; q.fry += Math.max(0, -k) * 0.07 * me.knead; q.cr += k * 3 * me.knead; }
    if (me.lick) { const k = Math.sin(t * 11); q.kp += k * 7 * me.lick; q.to = Math.max(q.to, (0.5 + 0.5 * k) * me.lick); }
    if (me.chatter) { q.mo = Math.max(q.mo, (Math.sin(t * 58) > 0 ? 0.42 : 0.1) * me.chatter); q.kr += Math.sin(t * 40) * me.chatter; }
    if (me.startle > 0) me.startle = Math.max(0, me.startle - dt * 1.8);
    q.my += me.startle * 0.12; q.er = Math.max(q.er, me.startle * 0.8); q.pu = Math.max(q.pu, me.startle);

    // Looking. The head turns first, the eyes make up the rest.
    root.position.copy(me.pos); root.rotation.set(-me.tip, me.yaw, 0, 'YXZ'); root.updateMatrixWorld();
    let tw = 0, tp = 0;
    if (me.gaze) {
      root.worldToLocal(tmp.copy(me.gaze)); tmp.sub(tmp2.set(q.kx, q.ky, q.kz));
      const w = Math.atan2(tmp.x, tmp.z) / RAD, p = Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z)) / RAD;
      if (Math.abs(w) < 140) { tw = clamp(w, -78, 78); tp = clamp(p, -48, 46); }
    }
    look.w += (tw * q.look - look.w) * ease(8, dt); look.p += (tp * q.look - look.p) * ease(8, dt);
    const gx = clamp((tw - look.w) / 40, -1, 1), gy = clamp((tp - look.p) / 40, -1, 1);

    // Torso.
    put(B.hips, q.hx, q.hy, q.hz); rot(B.hips.quaternion, q.hp, q.hw, q.hr); B.hips.scale.set(q.fat, 1, 1);
    put(B.chest, q.cx, q.cy, q.cz); rot(B.chest.quaternion, q.cp, q.cw + look.w * 0.1, q.cr); B.chest.scale.set(lerp(1, q.fat, 0.7), 1, 1);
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
    collar.position.copy(B.neck.position); collar.quaternion.slerpQuaternions(B.chest.quaternion, B.head.quaternion, 0.6);
    { const w = look.w + q.ky * 60; bellV += ((w - lastHead) * 2 - bellSwing * 60 - bellV * 3) * dt; bellSwing += bellV * dt; lastHead = lerp(lastHead, w, ease(10, dt)); bell.rotation.z = clamp(bellSwing, -0.7, 0.7); }

    // Ears: flicks when he is only half listening.
    earT -= dt; if (earT < -4 - earSide * 3) { earT = 0.22; earSide = Math.random(); }
    for (const [b, s, i] of [[B.earL, 1, 0], [B.earR, -1, 1]]) {
      tmp.set(0.2 * s, 0.18, -0.03).applyQuaternion(B.head.quaternion).add(B.head.position); b.position.copy(tmp);
      const flick = earT > 0 && (earSide > 0.5) === (i === 0) ? Math.sin(earT * 45) * 16 : 0;
      rot(qa, q.ef * 12 - q.er * 12, -q.er * 42 * s + flick * s, -q.er * 46 * s - q.ef * -6 * s); b.quaternion.copy(B.head.quaternion).multiply(qa);
    }

    // Legs.
    for (const [n, s, k] of [['L', 1, 'fl'], ['R', -1, 'fr']]) {
      tmp2.set(0.13 * s, -0.1, 0.03).applyQuaternion(B.chest.quaternion).add(B.chest.position);
      HAND.set(q[k + 'x'], q[k + 'y'], q[k + 'z']);
      const paw = B['pawF' + n]; paw.position.copy(HAND); 
      limb(B['arm' + n], tmp2.clone(), HAND, 0.33);
      rot(paw.quaternion, q[k + 'p'], 0, 0);
      // A paw in the air follows its arm.
      const up = smooth(0.14, 0.34, q[k + 'y'] - (me.speed > 0.05 ? 0.15 : 0)); if (up > 0) { tmp.copy(HAND).sub(tmp2).normalize(); qb.setFromUnitVectors(DOWN, tmp); paw.quaternion.slerp(qb, up * 0.85); }
    }
    for (const [n, s, k] of [['L', 1, 'll'], ['R', -1, 'lr']]) {
      const ha = B['ha' + n];
      tmp2.set((0.15 + q.qo) * s, -0.1 + q.qy, -0.01 + q.qz).applyQuaternion(B.hips.quaternion).add(B.hips.position);
      ha.position.copy(tmp2); ha.quaternion.copy(B.hips.quaternion); ha.scale.setScalar(q.qs);
      HAND.set(q[k + 'x'], q[k + 'y'], q[k + 'z']);
      tmp2.set(0.01 * s, -0.04, -0.04).applyQuaternion(ha.quaternion).add(ha.position);
      limb(B['shin' + n], tmp2.clone(), HAND, 0.25);
      const paw = B['pawH' + n]; paw.position.copy(HAND); rot(paw.quaternion, q[k + 'p'], 0, 0);
      const up = smooth(0.16, 0.4, q[k + 'y'] - (me.speed > 0.05 ? 0.15 : 0)); if (up > 0) { tmp.copy(HAND).sub(tmp2).normalize(); qb.setFromUnitVectors(DOWN, tmp); paw.quaternion.slerp(qb, up * 0.8); }
    }

    // Tail: one long lazy S.
    tmp.set(0, 0.1, -0.18).applyQuaternion(B.hips.quaternion).add(B.hips.position);
    let p = q.tp, w = q.tw + (Math.abs(q.hw) > 90 ? q.hw : q.hw * 0.6);
    for (let i = 0; i < TAIL; i++) {
      const b = B['t' + i], f = i / (TAIL - 1);
      const wave = Math.sin(t * q.ws * TAU * 0.5 - i * 0.62) * q.wa * (0.35 + f);
      p += q.tc + (Math.abs(q.tp) < 30 ? Math.sin(t * 1.1 - i * 0.7) * 1.5 : 0) + me.startle * 3; w += q.ts + wave;
      const cp = Math.cos(p * RAD); tmp2.set(Math.sin(w * RAD) * cp, Math.sin(p * RAD), -Math.cos(w * RAD) * cp);
      const floor = 0.068; if (tmp.y + tmp2.y * TAIL_LEN < floor) { tmp2.y = (floor - tmp.y) / TAIL_LEN; const h = Math.hypot(tmp2.x, tmp2.z) || 1, r = Math.sqrt(Math.max(0.05, 1 - tmp2.y ** 2)); tmp2.x *= r / h; tmp2.z *= r / h; }
      tmp2.normalize();
      b.position.copy(tmp); b.quaternion.setFromUnitVectors(BACK, tmp2); b.scale.setScalar(1 + me.puff * 0.7); b.scale.z = 1;
      tmp.addScaledVector(tmp2, TAIL_LEN);
    }
    me.tailTip.copy(tmp).applyMatrix4(root.matrixWorld);

    // Eyes.
    nextBlink -= dt; if (nextBlink < 0) { blinkT = 0.16; nextBlink = 2 + Math.random() * 4.5; }
    blinkT -= dt; const bl = Math.max(blinkT > 0 ? Math.sin((blinkT / 0.16) * Math.PI) : 0, me.blink);
    const pupil = clamp(q.pu + me.dark * 0.4, 0.05, 1);
    eyes.forEach((e, i) => {
      const u = e.material.uniforms; u.uOpen.value = clamp(at[i ? 'or' : 'ol'] * (1 - bl)); u.uSmile.value = q.sm; u.uPupil.value += (pupil - u.uPupil.value) * ease(9, dt);
      u.uGaze.value.set(gx, gy); u.uLight.value.setScalar(lerp(0.5, 1.12, me.light)); u.uGlow.value = me.dark * 0.8;
    });
    // Mouth.
    const mo = clamp(q.mo); jaw.visible = mo > 0.03; maw.scale.set(0.046 + mo * 0.014, 0.008 + mo * 0.062, 0.034); maw.position.y = -mo * 0.05;
    inTongue.scale.set(0.034, 0.006 + mo * 0.022, 0.022); inTongue.position.set(0, -mo * 0.082, 0.018); for (const f of fangs) f.visible = mo > 0.35;
    const to = clamp(q.to); tongue.visible = to > 0.04; tongue.scale.set(0.033, 0.012 + to * 0.036, 0.013); tongue.position.set(0.012, -0.112 - to * 0.03, 0.322);
    for (const k of whiskers) k.m.rotation.z = k.s * (Math.sin(t * 2 + k.i) * 0.03 + q.ef * 0.12 + mo * 0.1);

    // Fur.
    touches.forEach((x, i) => { x.life *= Math.exp(-dt * 1.5); mats.u.uTouch.value[i].w = x.life; });
    mats.u.uTime.value = t; mats.u.uPuff.value = 1 + me.puff * 0.7;
    root.updateMatrixWorld(true);
    me.head.setFromMatrixPosition(B.head.matrixWorld); me.chest.setFromMatrixPosition(B.mid.matrixWorld).lerp(tmp.setFromMatrixPosition(B.chest.matrixWorld), 0.6); me.hips.setFromMatrixPosition(B.hips.matrixWorld);
    me.nose.set(0, -0.05, 0.32).applyMatrix4(B.head.matrixWorld);
  }
  return me;
}
