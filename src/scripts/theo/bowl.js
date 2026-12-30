/**
 * Theo's water. A stoneware bowl with his name on it, real enough water to
 * ripple when he drinks, and a jug that comes round when you ask.
 */
import * as T from './three.js';
import { canvas, texture } from './paint.js';
import { TAU, clamp, ease, lerp, rnd } from './util.js';

const V = (...a) => new T.Vector3(...a), RINGS = 6;
/** Middle of the bowl on the floor, and how high its water comes. */
export const BOWL = { x: 1.0, z: -1.0, r: 0.25, low: 0.035, high: 0.108 };
const lathe = (pts, n = 72) => new T.LatheGeometry(new T.SplineCurve(pts.map(([a, b]) => new T.Vector2(a, b))).getPoints(70), n);

function lettering() {
  const [c, x] = canvas(2048, 256); x.clearRect(0, 0, 2048, 256); x.font = '800 176px "Shantell Sans Variable", "Comic Sans MS", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#1f6470';
  for (const u of [512, 1536]) x.fillText('THEO', u, 140);
  // A fish either side of him.
  for (const u of [0, 1024, 2048]) { x.save(); x.translate(u, 132); x.lineWidth = 13; x.lineJoin = x.lineCap = 'round'; x.strokeStyle = '#d9573f'; x.beginPath(); x.moveTo(84, -34); x.quadraticCurveTo(-10, -84, -76, 0); x.quadraticCurveTo(-10, 84, 84, 34); x.moveTo(84, -34); x.quadraticCurveTo(60, 0, 84, 34); x.stroke(); x.fillStyle = '#d9573f'; x.beginPath(); x.arc(-32, -12, 9, 0, TAU); x.fill(); x.restore(); }
  const t = texture(c); t.anisotropy = 8; return t;
}
function speckle() {
  const [c, x] = canvas(512, 512); x.fillStyle = '#f3ead7'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 620; i++) { const r = 0.5 + ((i * 37) % 11) / 6; x.fillStyle = `rgba(${i % 4 ? '96,70,52' : '176,120,72'},${0.18 + ((i * 13) % 10) / 24})`; x.beginPath(); x.arc((i * 211) % 512, (i * 337 + i * i) % 512, r, 0, TAU); x.fill(); }
  const t = texture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(3, 1); return t;
}

export function makeBowl(room, sound, vinyl) {
  const g = new T.Group(), glaze = (o) => new T.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 0.85, clearcoatRoughness: 0.12, envMap: vinyl.env, envMapIntensity: 0.5, ...o }), clay = glaze({ map: speckle(), side: T.DoubleSide }), teal = glaze({ color: 0x1f6470 }), mats = [clay, teal]; g.position.set(BOWL.x, 0.0, BOWL.z); g.rotation.y = -0.12; room.group.add(g);
  vinyl.onEnv?.((e) => { for (const m of mats) { m.envMap = e; m.needsUpdate = true; } wet.envMap = e; wet.needsUpdate = true; });
  const put = (geo, mat, o = {}) => { const m = new T.Mesh(geo, mat); m.castShadow = o.cast ?? true; m.receiveShadow = true; (o.to ?? g).add(m); return m; };
  // A round mat, woven, for the drips.
  { const [c, x] = canvas(512, 512); x.fillStyle = '#d9b98a'; x.fillRect(0, 0, 512, 512); for (let r = 250, i = 0; r > 4; r -= 11, i++) { for (let a = 0; a < TAU; a += 10 / r) { x.fillStyle = i % 8 === 1 || i % 8 === 2 ? (Math.round(a * r / 10) % 2 ? '#2f7a80' : '#3c8b8f') : Math.round(a * r / 10) % 2 ? '#e4c99c' : '#c9a272'; x.save(); x.translate(256 + Math.cos(a) * r, 256 + Math.sin(a) * r); x.rotate(a + 0.5); x.fillRect(-5, -4, 10, 8); x.restore(); } } const t = texture(c); t.anisotropy = 8; const m = put(new T.CylinderGeometry(0.4, 0.405, 0.014, 64), room.mat(0xffffff, t), { cast: false }); m.position.y = 0.007; }
  put(lathe([[0.02, 0.014], [0.17, 0.014], [0.205, 0.026], [0.238, 0.07], [0.262, 0.13], [0.262, 0.142], [0.252, 0.143], [0.24, 0.12], [0.212, 0.06], [0.16, 0.034], [0.02, 0.03]]), clay);
  { const lip = put(new T.TorusGeometry(0.2575, 0.0085, 14, 90).rotateX(Math.PI / 2), teal); lip.position.y = 0.142; }
  { const name = put(new T.CylinderGeometry(0.2615, 0.226, 0.088, 96, 1, true), glaze({ map: lettering(), transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }), { cast: false }); name.position.y = 0.081; name.rotation.y = -Math.PI / 2; name.material.alphaTest = 0.02; mats.push(name.material); }
  const shade = room.contact(0, 0, 0.72, 0.72, 0.5, 0.016); shade.position.set(BOWL.x, 0.0165, BOWL.z);

  const u = { t: { value: 0 }, rings: { value: Array.from({ length: RINGS }, () => new T.Vector4(0, 0, -9, 0)) }, sky: { value: new T.Color() }, sun: { value: V(0, 1, 0) }, sunC: { value: new T.Color() }, light: { value: 1 }, deep: { value: 1 }, R: { value: 0.23 } };
  const water = put(new T.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    uniforms: u, transparent: true,
    vertexShader: 'varying vec3 w; varying vec2 q; uniform float R; void main(){ q = position.xz * R; vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `varying vec3 w; varying vec2 q; uniform float t, light, deep, R; uniform vec4 rings[${RINGS}]; uniform vec3 sky, sun, sunC;
      vec2 slope(vec2 p){
        vec2 s = 0.010 * vec2(cos(p.x * 31.0 + t * 1.3) + cos(p.y * 23.0 - t), sin(p.y * 29.0 + t * 1.1) + cos(p.x * 19.0 + t * 0.8));
        for (int i = 0; i < ${RINGS}; i++) { vec2 d = p - rings[i].xy; float r = length(d) + 1e-4, a = t - rings[i].z, f = r - a * 0.34; s += d / r * rings[i].w * sin(f * 105.0) * exp(-f * f * 420.0) * exp(-a * 2.1) * step(0.0, a);
          // and back again off the side of the bowl
          float g = (2.0 * R - r) - a * 0.34; s -= d / r * rings[i].w * 0.5 * sin(g * 105.0) * exp(-g * g * 420.0) * exp(-a * 2.1) * step(0.0, a); }
        return s; }
      void main(){
        vec2 s = slope(q); vec3 n = normalize(vec3(-s.x, 1.0, -s.y)), v = normalize(cameraPosition - w);
        float fr = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 5.0), edge = length(q) / R;
        vec2 b = q + s * 0.05; float ca = pow(0.5 + 0.5 * sin(b.x * 62.0 + sin(b.y * 47.0 + t * 1.2) * 1.6 + t * 0.7), 6.0) * pow(0.5 + 0.5 * sin(b.y * 55.0 + sin(b.x * 41.0 - t) * 1.5), 3.0);
        vec3 bowl = mix(vec3(0.44, 0.66, 0.66), vec3(0.13, 0.40, 0.46), deep * (1.0 - edge * edge * 0.75)); bowl += sunC * ca * 0.35; bowl *= light;
        vec3 r = reflect(-v, n); float win = smoothstep(0.25, 0.4, r.y) * smoothstep(0.95, 0.75, r.y) * smoothstep(0.55, 0.42, abs(r.x + 0.1)) * step(r.z, 0.0);
        vec3 c = mix(bowl, sky * 1.3, clamp(fr * 1.6 + win * 0.30, 0.0, 0.85));
        c += sunC * pow(max(dot(r, sun), 0.0), 220.0) * 3.0 + sky * smoothstep(0.05, 0.22, length(s)) * 0.55;
        c += sky * smoothstep(0.965, 0.99, edge) * 0.35;
        gl_FragColor = vec4(c, mix(0.80, 0.97, fr)); }`,
  }), { cast: false }); water.renderOrder = 1;

  // ---- drips
  const wet = new T.MeshPhysicalMaterial({ color: 0xcfeaf0, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.75, envMap: vinyl.env, envMapIntensity: 0.9 }), bead = new T.SphereGeometry(0.0105, 10, 8), drops = Array.from({ length: 14 }, () => { const m = new T.Mesh(bead, wet); m.visible = false; room.group.add(m); return { m, v: V() }; }); let nd = 0, nr = 0;

  // ---- the jug
  const jug = new T.Group(), body = new T.Group(); jug.visible = false; room.group.add(jug); jug.add(body);
  { const white = glaze({ color: 0xf7f1e4, side: T.DoubleSide }), blue = glaze({ color: 0x2c6d86 }); mats.push(white, blue); const pot = lathe([[0.01, 0], [0.12, 0], [0.135, 0.02], [0.15, 0.12], [0.125, 0.24], [0.098, 0.31], [0.115, 0.37], [0.11, 0.37], [0.092, 0.31], [0.118, 0.24], [0.14, 0.12], [0.12, 0.02], [0.01, 0.015]]), p = pot.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), x = p.getX(i), k = clamp((y - 0.29) / 0.08) * clamp(-x / 0.09) ** 3; p.setX(i, x - k * 0.075); p.setZ(i, p.getZ(i) * (1 - k * 0.45)); p.setY(i, y + k * 0.018); } pot.computeVertexNormals(); put(pot, white, { to: body }); put(new T.TubeGeometry(new T.CatmullRomCurve3([V(0.1, 0.33, 0), V(0.2, 0.33, 0), V(0.225, 0.22, 0), V(0.18, 0.11, 0), V(0.138, 0.08, 0)]), 40, 0.0155, 12), blue, { to: body }); const foot = put(new T.TorusGeometry(0.131, 0.008, 10, 60).rotateX(Math.PI / 2), blue, { to: body }); foot.position.y = 0.012; }
  const stream = new T.Mesh(new T.CylinderGeometry(0.014, 0.0085, 1, 14, 1, true).translate(0, -0.5, 0), wet); stream.visible = false; room.group.add(stream);

  let pour = 0, was = -9, ev = 0; const tip = V();
  const me = {
    group: g, level: 0.8, at: V(BOWL.x, 0.1, BOWL.z), get pouring() { return pour > 0; }, get low() { return me.level < 0.16; },
    /** Where the top of the water is. */
    get y() { return lerp(BOWL.low, BOWL.high, me.level); },
    ring(x, z, k = 0.2) { nr = (nr + 1) % RINGS; const a = -g.rotation.y, dx = x - BOWL.x, dz = z - BOWL.z; u.rings.value[nr].set(dx * Math.cos(a) + dz * Math.sin(a), -dx * Math.sin(a) + dz * Math.cos(a), u.t.value, k); },
    drip(p, v = 0) { const d = drops[nd++ % drops.length]; d.m.position.copy(p); d.m.visible = true; d.v.set(rnd(-v, v), rnd(0, v), rnd(-v, v)); },
    /** One lap of the tongue. */
    lap(x, z) { me.level = Math.max(0.03, me.level - 0.0075); me.ring(x, z, 0.2); sound.play('lap'); },
    fill() { if (pour > 0) return false; pour = 3.1; jug.visible = true; return true; },
    update(dt, t, L, lamp) {
      u.t.value += dt; const R = lerp(0.168, 0.234, clamp(me.level ** 0.7)); u.R.value = R; water.scale.set(R, 1, R); water.position.y = me.y; u.deep.value = 0.35 + 0.65 * me.level;
      const k = clamp(Math.max(L.day, lamp * 0.55), 0.24); u.light.value = k; u.sky.value.setRGB(...L.mid).multiplyScalar(lerp(1.1, 0.75, L.day)).lerp(ev = ev || new T.Color(1, 0.62, 0.3), lamp * 0.25); u.sun.value.set(...L.dir); u.sunC.value.setRGB(...L.sun).multiplyScalar(L.moon ? 0.25 : clamp(L.si / 4)); for (const m of mats) m.envMapIntensity = 0.5 * lerp(0.45, 1, k);
      if (Math.random() < dt * 0.12 && !me.busy) me.ring(BOWL.x + rnd(-0.1, 0.1), BOWL.z + rnd(-0.1, 0.1), 0.03);
      for (const d of drops) { if (!d.m.visible) continue; d.v.y -= 7 * dt; d.m.position.addScaledVector(d.v, dt); const p = d.m.position, near = Math.hypot(p.x - BOWL.x, p.z - BOWL.z) < 0.23; if (p.y < (near ? me.y : 0.012)) { d.m.visible = false; if (near) { me.ring(p.x, p.z, 0.16); sound.play('drip', 0.7); } } }
      if (pour > 0) {
        // In from the right, over, and out again.
        pour -= dt; const s = 3.1 - pour, come = 1 - (1 - clamp(s / 0.7)) ** 3, go = clamp((s - 2.5) / 0.6) ** 2, tilt = clamp((s - 0.55) / 0.45) * (1 - clamp((s - 2.15) / 0.35));
        jug.position.set(BOWL.x + 0.36 + (1 - come) * 0.9 + go * 1.1, 0.5 + (1 - come) * 0.7 + go * 0.8 + Math.sin(s * 5) * 0.004, BOWL.z + 0.02); body.rotation.z = tilt * 1.42 * (tilt * (2 - tilt)); jug.updateMatrixWorld(true); tip.set(-0.18, 0.385, 0).applyMatrix4(body.matrixWorld);
        const run = tilt > 0.72; stream.visible = run; if (run) { stream.position.copy(tip); stream.scale.set(1 + Math.sin(s * 40) * 0.08, tip.y - me.y, 1); me.level = Math.min(1, me.level + dt * 0.95); if (s - was > 0.09) { was = s; me.ring(tip.x + rnd(-0.02, 0.02), tip.z + rnd(-0.02, 0.02), 0.32); sound.play('pour', 1); } } else was = -9;
        if (pour <= 0) { jug.visible = stream.visible = false; }
      }
    },
  };
  return me;
}
