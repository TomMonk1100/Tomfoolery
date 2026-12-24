/** The mug, the box and the string: things that move because somebody moved them. */
import * as T from './three.js';
import { canvas, cardboard, strokes, texture } from './paint.js';
import { MUG_HOME } from './room.js';
import { TAU, clamp, ease, lerp, seeded } from './util.js';

const V = (...a) => new T.Vector3(...a);

export function makeMug(room, sound) {
  const g = new T.Group(); room.group.add(g);
  const blue = room.mat(0xf6e3bd, null, { side: T.DoubleSide }), at = { to: g };
  room.add(new T.LatheGeometry([[0, 0], [0.1, 0], [0.115, 0.02], [0.118, 0.2], [0.106, 0.2], [0.1, 0.03], [0, 0.03]].map(([a, b]) => new T.Vector2(a, b)), 30), blue, 0, 0, 0, at);
  room.add(new T.TorusGeometry(0.062, 0.018, 10, 22), blue, 0.13, 0.1, 0, at);
  const dot = room.mat(0xd9573f);
  for (let i = 0; i < 3; i++) room.add(new T.SphereGeometry(0.014, 8, 6), dot, -0.05 + i * 0.05, 0.11, 0.108 - Math.abs(i - 1) * 0.012, { ...at, cast: false });
  g.scale.setScalar(1.28);
  const brew = room.add(new T.CircleGeometry(0.104, 26).rotateX(-Math.PI / 2), room.mat(0x6b3a22), 0, 0.165, 0, { ...at, cast: false });
  const stain = new T.Mesh(new T.PlaneGeometry(0.9, 0.62).rotateX(-Math.PI / 2), new T.MeshToonMaterial({ color: 0x4a2414, transparent: true, opacity: 0, depthWrite: false, alphaMap: room.blobT }));
  stain.position.y = 0.045; stain.renderOrder = 2; room.group.add(stain);
  // Steam, only while there is coffee.
  const steam = new T.Mesh(new T.PlaneGeometry(0.22, 0.55, 1, 12), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { t: { value: 0 }, a: { value: 1 } }, vertexShader: 'varying vec2 u; uniform float t; void main(){ u = uv; vec3 p = position; p.x += sin(uv.y * 7.0 - t * 1.6) * 0.035 * uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }', fragmentShader: 'varying vec2 u; uniform float t, a; void main(){ float b = abs(u.x - 0.5 - sin(u.y * 9.0 - t * 1.2) * 0.12); gl_FragColor = vec4(1.0, 0.97, 0.92, a * 0.3 * smoothstep(0.32, 0.0, b) * smoothstep(0.0, 0.15, u.y) * smoothstep(1.0, 0.4, u.y)); }' }));
  steam.position.y = 0.44; g.add(steam);
  const m = {
    group: g, state: 'home', vel: V(), spin: V(), knocks: 0, away: 0, slid: 0,
    home() { m.state = 'home'; g.position.set(...MUG_HOME); g.rotation.set(0, -0.7, 0); brew.visible = steam.visible = true; m.slid = 0; m.away = 0; m.drop = 0.5; },
    /** One small shove towards the edge. Returns true when it goes over. */
    shove(d) { m.slid += d; g.position.x += d; sound.play('slide'); if (m.slid > 0.3) { m.state = 'fall'; m.vel.set(0.9, 0.3, 0.35); m.spin.set(1.5, 1, -7); brew.visible = steam.visible = false; m.knocks++; return true; } return false; },
    /** Batted along the floor. */
    roll(x, z, v) { m.push = V(x * v, 0, z * v); },
    /** Already on the floor, as found. */
    fallen() { m.state = 'floor'; g.position.set(-1.6, 0.155, 0.75); g.rotation.set(0, 0.6, -Math.PI / 2); brew.visible = steam.visible = false; stain.position.set(-1.85, 0.045, 0.62); stain.material.opacity = 0.75; },
    update(dt, t, cam) {
      steam.material.uniforms.t.value = t; steam.rotation.y = Math.atan2(cam.x - g.position.x, cam.z - g.position.z) - g.rotation.y;
      if (m.drop > 0) { m.drop = Math.max(0, m.drop - dt * 2.2); g.position.y = MUG_HOME[1] + m.drop * m.drop * 1.6; if (!m.drop) sound.play('clink', 0.4); }
      if (m.state === 'fall') {
        m.vel.y -= 9 * dt; g.position.addScaledVector(m.vel, dt); g.rotation.x += m.spin.x * dt; g.rotation.z += m.spin.z * dt; g.rotation.y += m.spin.y * dt;
        if (g.position.y < 0.155 && m.vel.y < 0) { const v = -m.vel.y; g.position.y = 0.155; if (!m.hit) { m.hit = true; sound.play('crash'); stain.position.set(g.position.x + 0.12, 0.045, g.position.z); m.spill = 1; } else sound.play('clink', clamp(v / 4)); m.vel.y = v * 0.38; m.vel.x *= 0.72; m.vel.z *= 0.72; m.spin.multiplyScalar(0.6); if (v < 0.9) { m.state = 'floor'; m.hit = false; } }
      }
      if (m.state === 'floor') { m.away += dt; if (m.push) { g.position.x = clamp(g.position.x + m.push.x * dt, -1.9, 2.9); g.position.z = clamp(g.position.z + m.push.z * dt, -0.9, 3.2); g.rotation.y += m.push.length() * dt * 1.5; m.push.multiplyScalar(Math.exp(-dt * 2.5)); if (m.push.length() < 0.03) m.push = null; } const z = Math.round((g.rotation.z + Math.PI / 2) / TAU) * TAU - Math.PI / 2; g.rotation.z += (z - g.rotation.z) * ease(6, dt); g.rotation.x += (0 - (g.rotation.x % TAU)) * ease(6, dt); g.position.y = 0.155; }
      stain.material.opacity += ((m.state === 'home' ? 0 : m.spill || stain.material.opacity > 0.1 ? 0.75 : 0) - stain.material.opacity) * ease(m.state === 'home' ? 2 : 5, dt); if (m.state === 'home') m.spill = 0;
    },
  };
  m.home(); m.drop = 0; g.position.y = MUG_HOME[1];
  return m;
}

/** Three boxes. Theo has opinions about all of them. */
export const BOXES = [
  { kind: 'box', w: 1.0, d: 1.02, h: 0.46, says: 'BOOKS' },
  { kind: 'small', w: 0.6, d: 0.6, h: 0.24, says: 'CAT BED (XL)' },
  { kind: 'huge', w: 1.36, d: 1.2, h: 0.99, says: 'ONE SPOON' },
];

function label(says) {
  const [c, x] = canvas(512, 256); x.fillStyle = '#d0a06a'; x.fillRect(0, 0, 512, 256);
  strokes(x, 512, 256, seeded(says.length), { colors: [0xb98450, 0xe6bd88], n: 260, len: 90, wide: 14, alpha: 0.18, spread: 0.3 });
  x.fillStyle = 'rgba(70,36,34,.86)'; x.textAlign = 'center'; x.textBaseline = 'middle'; let s = 84; do x.font = `800 ${--s}px "Shantell Sans", "Comic Sans MS", sans-serif`; while (x.measureText(says).width > 420); x.save(); x.translate(256, 134); x.rotate(-0.035); x.fillText(says, 0, 0); x.restore();
  return texture(c);
}

export function boxModel(room, b, to) {
  const g = new T.Group(); (to ?? room.group).add(g);
  room.cardT ??= cardboard();
  const m = room.mat(0xffffff, room.cardT, { side: T.DoubleSide }), t = 0.026, o = { to: g }, front = room.mat(0xffffff, label(b.says));
  room.add(new T.BoxGeometry(b.w, t, b.d), m, 0, t / 2 + 0.01, 0, o);
  for (const s of [-1, 1]) { room.add(new T.BoxGeometry(t, b.h, b.d), m, (s * b.w) / 2, b.h / 2, 0, o); room.add(new T.BoxGeometry(b.w, b.h, t), s > 0 ? [m, m, m, m, front, m] : m, 0, b.h / 2, (s * b.d) / 2, o); }
  const flap = (w, l, x, z, ry, a) => { const f = new T.Group(); f.position.set(x, b.h, z); f.rotation.y = ry; g.add(f); const q = new T.Group(); f.add(q); room.add(new T.BoxGeometry(w * 0.98, t * 0.8, l), m, 0, 0, l / 2, { to: q }); q.rotation.x = a; return { q, a }; };
  const l = Math.min(0.34, b.h * 0.7 + 0.08);
  g.userData.flaps = [flap(b.w, l * 0.8, 0, b.d / 2, 0, 0.1), flap(b.w, l * 0.8, 0, -b.d / 2, Math.PI, -0.25), flap(b.d, l, b.w / 2, 0, Math.PI / 2, 0.35), flap(b.d, l, -b.w / 2, 0, -Math.PI / 2, 0.55)];
  return g;
}

export function makeBox(room, sound) {
  let next = 0, g = null;
  const m = {
    here: false, spec: null, pos: V(), vel: V(), y: 0, vy: 0, yaw: 0, held: false, squash: 0, wob: 0, age: 0,
    get group() { return g; },
    give(x, z) { m.take(); m.spec = BOXES[next++ % BOXES.length]; g = boxModel(room, m.spec); m.here = true; m.pos.set(x, 0, z); m.vel.set(0, 0, 0); m.y = 3.4; m.vy = 0; m.yaw = (Math.random() - 0.5) * 0.5; m.landed = false; m.age = 0; m.spot ??= room.contact(0, 0, 1, 1, 0.5, 0.05); m.spot.scale.set(m.spec.w * 1.7, 1, m.spec.d * 1.7); m.spot.visible = true; place(); },
    take() { if (g) { room.group.remove(g); g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); } }); } g = null; m.here = false; m.held = false; if (m.spot) m.spot.visible = false; },
    bump(v = 1) { m.wob = Math.max(m.wob, v); },
    update(dt, t) {
      if (!g) return; m.age += dt;
      if (m.y > 0 || m.vy) { m.vy -= 15 * dt; m.y += m.vy * dt; if (m.y <= 0) { m.y = 0; sound.play('card', 1); m.wob = 1; if (m.vy < -2) m.vy *= -0.24; else m.vy = 0; m.landed = true; } }
      if (!m.held) { m.vel.multiplyScalar(Math.exp(-dt * 7)); m.pos.addScaledVector(m.vel, dt); }
      m.pos.x = clamp(m.pos.x, -1.95, 2.35); m.pos.z = clamp(m.pos.z, -0.85, 2.7); m.wob *= Math.exp(-dt * 4); place(t);
    },
  };
  function place(t = 0) { const w = Math.sin(t * 24) * m.wob; g.position.set(m.pos.x, m.y + 0.03, m.pos.z); g.rotation.set(clamp(-m.vel.z * 0.03, -0.12, 0.12) + w * 0.02, m.yaw, clamp(m.vel.x * 0.03, -0.12, 0.12) + w * 0.035); g.scale.set(1 + m.squash * 0.1, 1 - m.squash * 0.12 - w * 0.02, 1 + m.squash * 0.1); g.userData.flaps.forEach((f, i) => { f.q.rotation.x = f.a + Math.sin(t * 15 + i) * m.wob * 0.25 + m.squash * 0.25; }); m.spot.position.set(m.pos.x, 0.05, m.pos.z); m.spot.material.opacity = 0.55 / (1 + m.y * 2); }
  return m;
}

export function wandModel(room, to) {
  const g = new T.Group(); to.add(g);
  const f = new T.Group(); g.add(f); const cols = [0xf06a4a, 0xffc04a, 0x3f9f98, 0xf7ecd8];
  const q = new T.PlaneGeometry(0.1, 0.36, 4, 10), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const v = 0.5 - p.getY(i) / 0.36, u = p.getX(i) / 0.05; p.setXYZ(i, u * 0.055 * Math.sin(Math.PI * clamp(v * 0.9 + 0.1)) ** 0.7, -v * 0.34, v * v * 0.09 + Math.abs(u) * 0.012); } q.computeVertexNormals();
  cols.forEach((c, i) => room.add(q, room.mat(c, null, { side: T.DoubleSide }), 0, 0, 0, { to: f, r: [0.1, (i / 4) * TAU, 0.25] }));
  room.add(new T.SphereGeometry(0.05, 16, 12), room.M.brass, 0, 0.01, 0, { to: f });
  return { group: g, lure: f };
}

/** A stick, a string and some feathers. The string is a chain of points that only know their neighbours. */
export function makeString(room, sound) {
  const N = 11, LEN = 1.05, seg = LEN / (N - 1), pts = Array.from({ length: N }, () => ({ p: V(), o: V() }));
  const { group: g, lure } = wandModel(room, room.group); g.visible = false;
  const rod = room.cyl(0.014, 0.028, 1, room.M.oak, 0, 0, 0, { to: g }), up = V(0, 1, 0), d = V();
  const line = new T.Line(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(N * 3), 3)), new T.LineBasicMaterial({ color: 0xfff0d8 })); line.frustumCulled = false; g.add(line);
  const m = {
    on: false, target: V(0, 0.4, 1), tip: V(0, 2, 1), lure: V(), vel: V(), held: null, slack: 0, speed: 0,
    pick(from) { m.on = true; g.visible = true; m.held = null; m.tip.copy(from).y += 1; pts.forEach((q, i) => { q.p.copy(m.tip); q.p.y -= i * seg; q.o.copy(q.p); }); },
    /** Something bats the feathers. */
    hit(x, y, z) { const q = pts[N - 1]; q.o.set(q.p.x - x / 180, q.p.y - y / 180, q.p.z - z / 180); sound.play('jingle', 0.8, 0.12); },
    drop() { m.on = false; g.visible = false; m.held = null; },
    update(dt, cam) {
      if (!m.on || dt <= 0) return;
      d.copy(m.target); d.y += LEN * 0.92; m.tip.lerp(d, ease(13, dt));
      const before = m.lure.clone(), n = 3, h = dt / n;
      for (let s = 0; s < n; s++) {
        for (let i = 1; i < N; i++) { const q = pts[i], k = i === N - 1 ? 0.988 : 0.97; const vx = (q.p.x - q.o.x) * k, vy = (q.p.y - q.o.y) * k, vz = (q.p.z - q.o.z) * k; q.o.copy(q.p); q.p.x += vx; q.p.y += vy - 9 * h * h; q.p.z += vz; }
        for (let it = 0; it < 7; it++) { pts[0].p.copy(m.tip); if (m.held) pts[N - 1].p.copy(m.held); for (let i = 1; i < N; i++) { const a = pts[i - 1].p, b = pts[i].p; d.copy(b).sub(a); const l = d.length() || 1e-5; if (l <= seg) continue; d.multiplyScalar((l - seg) / l); const wa = i === 1 ? 0 : 0.5, wb = m.held && i === N - 1 ? 0 : 1 - wa; a.addScaledVector(d, wa); b.addScaledVector(d, -wb); } for (let i = 1; i < N; i++) if (pts[i].p.y < 0.07) { pts[i].p.y = 0.07; pts[i].o.x = lerp(pts[i].o.x, pts[i].p.x, 0.12); pts[i].o.z = lerp(pts[i].o.z, pts[i].p.z, 0.12); } }
      }
      m.lure.copy(pts[N - 1].p); m.vel.copy(m.lure).sub(before).multiplyScalar(1 / dt); m.speed = lerp(m.speed, m.vel.length(), ease(8, dt));
      m.pull = m.held ? Math.max(0, m.tip.distanceTo(m.held) - LEN) : 0;
      if (m.speed > 3) sound.play('swish', 1, 0.35);
      const a = line.geometry.attributes.position; pts.forEach((q, i) => a.setXYZ(i, q.p.x, q.p.y, q.p.z)); a.needsUpdate = true;
      lure.position.copy(m.lure); d.copy(pts[N - 3].p).sub(m.lure).normalize(); lure.quaternion.setFromUnitVectors(up, d);
      // The stick goes back towards whoever is holding it.
      d.copy(cam.position).add(V(1.3, -1.6, 0)).sub(m.tip); const l = d.length(); rod.scale.y = l; rod.position.copy(m.tip).addScaledVector(d, 0.5); rod.quaternion.setFromUnitVectors(up, d.multiplyScalar(-1 / l));
    },
  };
  return m;
}

/** A ball of yarn: throw it and he will bring it to justice. */
export function makeYarn(room, sound) {
  const R = 0.135, g = new T.Group(); room.group.add(g); const r = seeded(9), wool = [0xe0607a, 0xd24e6c, 0xf07a90].map((c) => room.mat(c));
  room.add(new T.SphereGeometry(R * 0.95, 26, 20), wool[1], 0, 0, 0, { to: g });
  for (let i = 0; i < 26; i++) { const a = r() * 0.8, k = new T.TorusGeometry(Math.cos(a) * R * 0.97, 0.0095, 5, 30); k.translate(0, 0, Math.sin(a) * R * 0.97 * (i % 2 ? 1 : -1)); room.add(k, wool[i % 3], 0, 0, 0, { to: g, cast: false, r: [r() * TAU, r() * TAU, r() * TAU] }); }
  const spot = room.contact(0, 0, 0.36, 0.36, 0.5, 0.05), axis = V(), q = new T.Quaternion();
  const m = {
    group: g, R, pos: V(1.2, R + 0.03, 1.9), vel: V(), held: false, carried: null, still: 9,
    push(x, z, y = 0.5) { m.vel.set(x, y, z); m.still = 0; sound.play('soft', clamp(Math.hypot(x, z) / 4, 0.3)); },
    get speed() { return Math.hypot(m.vel.x, m.vel.z); },
    update(dt, box) {
      const p = m.pos, low = R + 0.03;
      if (m.carried) { p.copy(m.carried()); m.vel.set(0, 0, 0); m.still = 0; }
      else if (m.held) { m.still = 0; p.y += (low + 0.12 - p.y) * ease(12, dt); }
      else {
        m.vel.y -= 11 * dt; p.addScaledVector(m.vel, dt); const drag = Math.exp(-dt * (p.y > low + 0.01 ? 0.2 : 1.35)); m.vel.x *= drag; m.vel.z *= drag;
        if (p.y < low) { p.y = low; if (m.vel.y < -0.7) { sound.play('soft', clamp(-m.vel.y / 4)); m.vel.y *= -0.45; } else m.vel.y = 0; }
        for (const [k, a, b] of [['x', -2.15, 3.1], ['z', -1.45, 3.7]]) if (p[k] < a || p[k] > b) { p[k] = clamp(p[k], a, b); if (Math.abs(m.vel[k]) > 0.5) sound.play('soft', 0.5); m.vel[k] *= -0.55; }
        const away = (x, z, d) => { const ex = p.x - x, ez = p.z - z, e = Math.hypot(ex, ez) || 1; if (e < d) { p.x = x + (ex / e) * d; p.z = z + (ez / e) * d; const n = (m.vel.x * ex + m.vel.z * ez) / e; if (n < 0) { m.vel.x -= (1.5 * n * ex) / e; m.vel.z -= (1.5 * n * ez) / e; } } }; away(2.75, -1.1, 1.0); away(-1.78, -1.36, 0.42 + R); if (box.here && p.y < box.spec.h) away(box.pos.x, box.pos.z, box.spec.w * 0.62 + R);
        m.still = m.speed < 0.12 ? m.still + dt : 0;
      }
      d3.copy(p).sub(g.position); const l = Math.hypot(d3.x, d3.z); if (l > 1e-5 && !m.carried) { axis.set(d3.z / l, 0, -d3.x / l); g.quaternion.premultiply(q.setFromAxisAngle(axis, l / R)); } g.position.copy(p); spot.position.set(p.x, 0.05, p.z); spot.material.opacity = 0.55 * clamp(1 - (p.y - low) * 1.4);
    },
  };
  g.position.copy(m.pos); return m;
}
const d3 = V();

/** A fish-shaped biscuit. */
export const fishShape = () => { const s = new T.Shape(); s.moveTo(0.075, 0); s.bezierCurveTo(0.05, 0.05, -0.02, 0.045, -0.045, 0.008); s.lineTo(-0.085, 0.04); s.lineTo(-0.078, 0); s.lineTo(-0.085, -0.04); s.lineTo(-0.045, -0.008); s.bezierCurveTo(-0.02, -0.045, 0.05, -0.05, 0.075, 0); return new T.ExtrudeGeometry(s, { depth: 0.022, bevelSize: 0.007, bevelThickness: 0.007, bevelSegments: 2, curveSegments: 8 }).center(); };
export function makeTreats(room, sound) {
  const geo = fishShape(), m = room.mat(0xe0913f), list = [];
  return {
    list,
    /** From your hand to the floor, by way of the air. */
    toss(from, x, z) { if (list.length > 4) return false; const o = room.add(geo, m, from.x, from.y, from.z, { s: 1.25 }), T1 = 0.75; list.push({ o, v: V((x - from.x) / T1, (0.06 - from.y + 0.5 * 9 * T1 * T1) / T1, (z - from.z) / T1), w: V(Math.random() * 9, 5, 6), down: false }); sound.play('swish', 0.6); return true; },
    eat(k) { const i = list.indexOf(k); if (i >= 0) { list.splice(i, 1); room.group.remove(k.o); } },
    update(dt) { for (const k of list) { if (k.down) continue; k.v.y -= 9 * dt; const p = k.o.position; p.addScaledVector(k.v, dt); k.o.rotation.x += k.w.x * dt; k.o.rotation.y += k.w.y * dt; k.o.rotation.z += k.w.z * dt; if (p.y < 0.065 && k.v.y < 0) { p.y = 0.065; sound.play('tap', clamp(-k.v.y / 5)); if (k.v.y > -1.2) { k.down = true; k.o.rotation.set(-Math.PI / 2, 0, k.o.rotation.z); } else { k.v.y *= -0.3; k.v.x *= 0.45; k.v.z *= 0.45; } } } },
  };
}
/** The jar they come in, for the edge of the screen. */
export function jarModel(room, to) {
  const glass = room.mat(0xdcecf0, null, { transparent: true, opacity: 0.35, depthWrite: false }), geo = fishShape(), m = room.mat(0xe0913f), r = seeded(4);
  for (let i = 0; i < 17; i++) { const a = r() * TAU, k = Math.sqrt(r()) * 0.13; room.add(geo, m, Math.cos(a) * k, 0.06 + i * 0.019, Math.sin(a) * k, { to, r: [r() * 3, r() * 3, r() * 3], s: 1.05 }); }
  room.add(new T.LatheGeometry([[0, 0], [0.2, 0], [0.225, 0.04], [0.225, 0.4], [0.17, 0.48], [0.17, 0.52]].map(([a, b]) => new T.Vector2(a, b)), 30), glass, 0, 0, 0, { to }); room.cyl(0.19, 0.19, 0.08, room.M.clay, 0, 0.55, 0, { to, seg: 28 }); room.add(new T.SphereGeometry(0.045, 14, 10), room.M.brass, 0, 0.61, 0, { to });
  const [c, x] = canvas(256, 128); x.fillStyle = '#fff6e2'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#c8402f'; x.fillRect(0, 0, 256, 12); x.fillRect(0, 116, 256, 12); x.fillStyle = '#3a2c3c'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '800 62px "Shantell Sans Variable", "Comic Sans MS", sans-serif'; x.fillText('BRIBES', 128, 68);
  room.add(new T.CylinderGeometry(0.229, 0.229, 0.15, 24, 1, true, -0.62, 1.24), room.mat(0xffffff, texture(c)), 0, 0.22, 0, { to });
}
