/**
 * What Theo wears once a dream has come true (dreams.js), and Pom, who comes
 * with one of them. Each hat is made the first time it is needed and sits on
 * the bone of his head, so it goes where he looks.
 */
import * as T from './three.js';
import { canvas, texture } from './paint.js';
import { TAU, clamp, ease, lerp, rnd } from './util.js';

const V = (...a) => new T.Vector3(...a);
const lathe = (pts, n = 48) => new T.LatheGeometry(new T.CatmullRomCurve3(pts.map(([a, b]) => V(a, b, 0))).getPoints(48).map((p) => new T.Vector2(Math.max(0, p.x), p.y)), n);
const dome = (r, h, n = 36) => new T.SphereGeometry(r, n, 18, 0, TAU, 0, Math.PI / 2).scale(1, h / r, 1);
function star(r, k = 0.45, deep = 0.012) { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + Math.PI / 2, q = i % 2 ? r * k : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } return new T.ExtrudeGeometry(s, { depth: deep, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 }); }
function dots(base, spots, draw) { const [c, x] = canvas(512, 256); x.fillStyle = base; x.fillRect(0, 0, 512, 256); draw(x, spots); const t = texture(c); t.wrapS = T.RepeatWrapping; return t; }

export function makeHats(cat, room, sound, vinyl) {
  const holder = new T.Group(), made = {}, shiny = []; cat.bones.head.add(holder); let on = null, size = 0, t = 0, whirl = 0.6;
  const gloss = (color, o = {}) => { const m = new T.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.6, envMap: vinyl.env, envMapIntensity: 0.6, side: T.DoubleSide, ...o }); shiny.push(m); return m; }, cloth = (color, map) => { const m = room.mat(color, map); m.side = T.DoubleSide; return m; };
  const add = (g, geo, m, x = 0, y = 0, z = 0, o = {}) => { const k = new T.Mesh(geo, m); k.position.set(x, y, z); if (o.r) k.rotation.set(...o.r); if (o.s) k.scale.set(...o.s); k.castShadow = o.cast ?? true; k.receiveShadow = true; g.add(k); return k; };

  /** Zero is the top of his head, between the ears. */
  const MAKE = {
    fly(g) {
      const cap = add(g, dome(0.2, 0.15), cloth(0xffffff, dots('#d9573f', 6, (x, n) => { for (let i = 0; i < n; i++) { x.fillStyle = ['#d9573f', '#f3c24f', '#2f7a80'][i % 3]; x.fillRect((i * 512) / n, 0, 512 / n + 1, 256); } })), 0, -0.02, 0); cap.scale.z = 0.95;
      add(g, new T.TorusGeometry(0.198, 0.014, 10, 60).rotateX(Math.PI / 2), cloth(0x2f7a80), 0, -0.015, 0, { s: [1, 1, 0.95] }); add(g, new T.CylinderGeometry(0.007, 0.007, 0.1, 10), gloss(0xe5b04e), 0, 0.17, 0); add(g, new T.SphereGeometry(0.018, 14, 10), gloss(0xe5b04e), 0, 0.225, 0);
      g.blades = new T.Group(); g.blades.position.y = 0.215; g.add(g.blades); for (const s of [1, -1]) { const b = new T.Shape(); b.moveTo(0, -0.012); b.bezierCurveTo(0.08, -0.045, 0.2, -0.04, 0.21, 0); b.bezierCurveTo(0.2, 0.03, 0.08, 0.02, 0, 0.012); add(g.blades, new T.ExtrudeGeometry(b, { depth: 0.007, bevelEnabled: false, curveSegments: 10 }), gloss(s > 0 ? 0xf3c24f : 0x3c8b8f), 0, 0, 0, { r: [Math.PI / 2 + 0.3 * s, 0, s > 0 ? 0 : Math.PI] }); }
    },
    chef(g) {
      const w = cloth(0xfffaf0); add(g, lathe([[0.165, -0.03], [0.17, 0.05], [0.168, 0.12]]), w); const puff = lathe([[0.166, 0.11], [0.235, 0.15], [0.262, 0.215], [0.215, 0.275], [0.1, 0.29], [0, 0.283]], 96), p = puff.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = 1 + Math.sin(Math.atan2(z, x) * 11) * 0.045 * clamp((p.getY(i) - 0.11) * 14); p.setX(i, x * k); p.setZ(i, z * k); } puff.computeVertexNormals(); add(g, puff, w); g.rotation.z = -0.1;
    },
    trainer(g) {
      const teal = cloth(0x2c8c86), sun = cloth(0xffc24a); add(g, dome(0.205, 0.165), teal, 0, -0.03, -0.01, { s: [1, 1, 0.98] }); const f = new T.Mesh(new T.SphereGeometry(0.2075, 30, 16, Math.PI * 0.26, Math.PI * 0.48, 0.12, Math.PI / 2 - 0.12).scale(1, 0.165 / 0.205, 1), sun); f.position.set(0, -0.029, -0.008); g.add(f);
      const s = new T.Shape(); s.absellipse(0, 0, 0.165, 0.17, 0, Math.PI, false); const brim = new T.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 28 }).rotateX(Math.PI / 2 - 0.05), q = brim.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) - q.getX(i) ** 2 * 1.3); brim.computeVertexNormals(); add(g, brim, teal, 0, -0.002, 0.165);
      // A paw, because it is his gym.
      const ink = cloth(0x1d4f57); for (const [x, y, r] of [[0, 0, 0.024], [-0.028, 0.026, 0.0105], [-0.01, 0.039, 0.011], [0.01, 0.039, 0.011], [0.028, 0.026, 0.0105]]) add(g, new T.SphereGeometry(r, 14, 10), ink, x, 0.045 + y * 0.85, 0.176 - y * 0.75, { s: [1, 0.85, 0.35], r: [-0.5, 0, 0], cast: false }); add(g, new T.SphereGeometry(0.016, 14, 10), sun, 0, 0.137, -0.01);
    },
    moon(g) {
      const glass = new T.MeshPhysicalMaterial({ color: 0xdff3ff, roughness: 0.03, transparent: true, opacity: 0.06, envMap: vinyl.env, envMapIntensity: 1.6, clearcoat: 1, depthWrite: false }); shiny.push(glass); const b = add(g, new T.SphereGeometry(0.53, 48, 32), glass, 0, -0.17, 0.02, { cast: false }); b.renderOrder = 5; b.receiveShadow = false;
      add(g, new T.TorusGeometry(0.37, 0.036, 14, 72).rotateX(Math.PI / 2), gloss(0xf2f2ee), 0, -0.55, 0); add(g, new T.TorusGeometry(0.372, 0.013, 10, 72).rotateX(Math.PI / 2), gloss(0xe0713f), 0, -0.522, 0); const a = add(g, new T.CylinderGeometry(0.005, 0.005, 0.13, 8), gloss(0xd8d8d4), 0.24, 0.32, 0); a.rotation.z = -0.35; g.lamp = add(g, new T.SphereGeometry(0.021, 14, 10), new T.MeshBasicMaterial({ color: 0xff7a55 }), 0.262, 0.385, 0, { cast: false });
    },
    wizard(g) {
      const night = cloth(0xffffff, dots('#43358a', 0, (x) => { for (let i = 0; i < 26; i++) { const a = (i * 197) % 512, b = 24 + ((i * 89) % 210), r = 5 + (i % 4) * 3; x.fillStyle = i % 3 ? '#ffd76a' : '#cbbcff'; x.beginPath(); for (let k = 0; k < 10; k++) { const h = (k / 10) * TAU, q = k % 2 ? r * 0.42 : r; x.lineTo(a + Math.sin(h) * q, b + Math.cos(h) * q); } x.fill(); } })), cone = new T.CylinderGeometry(0.012, 0.185, 0.46, 48, 24, true).translate(0, 0.22, 0), p = cone.attributes.position; for (let i = 0; i < p.count; i++) { const y = clamp(p.getY(i) / 0.45), wr = 1 + Math.sin(y * 24) * 0.045 * y; p.setX(i, p.getX(i) * wr + y ** 2.6 * 0.15); p.setZ(i, p.getZ(i) * wr - y * y * 0.05); p.setY(i, p.getY(i) - y ** 4 * 0.05); } cone.computeVertexNormals(); add(g, cone, night);
      add(g, lathe([[0.17, 0.004], [0.24, -0.008], [0.315, 0.012]], 64), cloth(0x43358a), 0, -0.002, 0); add(g, new T.TorusGeometry(0.183, 0.017, 10, 60).rotateX(Math.PI / 2), cloth(0xe5b04e), 0, 0.02, 0); g.rotation.x = -0.12;
    },
    star(g) {
      // Sunglasses, shaped like you would expect.
      const rim = gloss(0xff5fa0), dark = gloss(0x2a1838, { roughness: 0.06, envMapIntensity: 1.4 }); for (const s of [-1, 1]) { add(g, star(0.115, 0.56, 0.014), rim, s * 0.142, -0.293, 0.36, { r: [-0.08, s * 0.3, s * 0.1] }); add(g, star(0.084, 0.56, 0.02), dark, s * 0.143, -0.292, 0.361, { r: [-0.08, s * 0.3, s * 0.1], cast: false }); add(g, new T.CylinderGeometry(0.007, 0.007, 0.34, 8), rim, s * 0.3, -0.275, 0.17, { r: [Math.PI / 2, 0, s * 0.33] }); } add(g, new T.CylinderGeometry(0.009, 0.009, 0.09, 8), rim, 0, -0.283, 0.385, { r: [0, 0, Math.PI / 2] });
    },
    king(g) {
      const gold = gloss(0xf2bb3f, { metalness: 0.75, roughness: 0.24, envMapIntensity: 1.2 }), band = new T.CylinderGeometry(0.188, 0.162, 0.17, 80, 12, true), p = band.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 0.085, a = Math.atan2(p.getZ(i), p.getX(i)), up = 0.45 + 0.55 * (1 - Math.abs(((a / TAU) * 6 + 6) % 1 - 0.5) * 2) ** 0.8; p.setY(i, y * up); } band.computeVertexNormals(); add(g, band, gold, 0, -0.02, 0); add(g, new T.TorusGeometry(0.164, 0.014, 12, 70).rotateX(Math.PI / 2), gold, 0, -0.015, 0); add(g, dome(0.157, 0.08), cloth(0xa52c4c), 0, 0, 0);
      const gem = [0xe0455f, 0x3c8bd8, 0x49b675].map((c) => gloss(c, { roughness: 0.05 })); for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * TAU; add(g, new T.SphereGeometry(0.017, 16, 12), gold, Math.cos(a) * 0.189, 0.152, Math.sin(a) * 0.189); add(g, new T.SphereGeometry(0.0165, 16, 12), gem[i % 3], Math.cos(a) * 0.175, 0.03, Math.sin(a) * 0.175, { s: [1, 1.2, 1] }); } g.rotation.z = 0.12;
    },
    cowboy(g) {
      const felt = cloth(0xa8683a), crown = lathe([[0.17, -0.02], [0.165, 0.07], [0.142, 0.15], [0.09, 0.185], [0, 0.178]], 64), p = crown.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = clamp((y - 0.07) / 0.11); p.setY(i, y - k * Math.exp(-((x / 0.045) ** 2)) * 0.055); p.setX(i, x * (1 - k * 0.2 * clamp(z / 0.12))); p.setZ(i, z * 1.08); } crown.computeVertexNormals(); add(g, crown, felt);
      const brim = new T.RingGeometry(0.15, 0.345, 80, 10).rotateX(-Math.PI / 2), q = brim.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i), r = clamp((Math.hypot(x, z) - 0.17) / 0.17); q.setY(i, r ** 1.6 * (0.15 * (x / Math.hypot(x, z)) ** 2 - 0.045 * (z / Math.hypot(x, z)) ** 2)); q.setZ(i, z * 1.06); q.setX(i, x * 0.92); } brim.computeVertexNormals(); add(g, brim, felt, 0, -0.018, 0); add(g, new T.CylinderGeometry(0.1725, 0.174, 0.036, 60, 1, true), cloth(0x5a2f22), 0, 0.012, 0, { s: [1, 1, 1.08] }); add(g, star(0.03), gloss(0xe9c163, { metalness: 0.7, roughness: 0.25 }), 0, 0.014, 0.186);
    },
  };
  function build(id) { if (made[id]) return made[id]; const g = new T.Group(); MAKE[id](g); g.position.set(0, id === 'moon' || id === 'star' ? 0.3 : 0.292, id === 'moon' || id === 'star' ? 0 : 0.015); g.visible = false; holder.add(g); return (made[id] = g); }

  // ---- Pom: round, fond of him, nobody else's idea
  let pom = null; const at = V(0.6, 0, 2), vel = V();
  function makePom() {
    pom = new T.Group(); const fluff = cloth(0x8fd6c2), pale = cloth(0xfdf3dc), ink = gloss(0x2a1d30), body = new T.Group(); pom.add(body); pom.body = body; add(body, new T.IcosahedronGeometry(0.115, 5), fluff, 0, 0.115, 0); add(body, new T.SphereGeometry(0.075, 24, 18), pale, 0, 0.095, 0.05); for (const s of [-1, 1]) { add(body, new T.SphereGeometry(0.0145, 14, 10), ink, s * 0.042, 0.138, 0.104, { cast: false }); add(body, new T.SphereGeometry(0.014, 12, 8), cloth(0xf4a08e), s * 0.07, 0.108, 0.093, { s: [1, 0.6, 0.5], cast: false }); add(body, new T.SphereGeometry(0.034, 14, 10), fluff, s * 0.06, 0.012, 0.03, { s: [1, 0.5, 1.3] }); const leaf = add(body, new T.SphereGeometry(0.05, 16, 10), cloth(0x5c9650), s * 0.045, 0.262, 0, { s: [0.95, 0.24, 0.5], r: [0, 0, s * 0.55] }); leaf.name = 'leaf'; } add(body, new T.CylinderGeometry(0.006, 0.008, 0.06, 8), cloth(0x5c9650), 0, 0.236, 0);
    pom.spot = room.contact(0, 0, 0.32, 0.32, 0.5, 0.052); pom.scale.setScalar(1.25); room.group.add(pom);
  }

  // ---- stars, for when something goes right
  const bits = Array.from({ length: 26 }, (_, i) => { const m = new T.Mesh(star(0.022 + (i % 3) * 0.008, 0.45, 0.004), new T.MeshBasicMaterial({ color: [0xffd76a, 0xff9fc0, 0x9fe6d2, 0xfff4d8][i % 4] })); m.visible = false; room.group.add(m); return { m, v: V(), life: 0 }; }); let next = 0;

  const me = {
    get on() { return on; }, pom: { get at() { return at; }, hop: 0, busy: false },
    /** Put one on, or `null` for a bare head. */
    wear(id, pop = true) { if (on === id) return; if (on) made[on].visible = false; on = id; if (!id) return; build(id).visible = true; size = pop ? 0.01 : 1; if (pop) { sound.play('pop'); me.sparkle(cat.head, 10); } if (id === 'trainer') { if (!pom) makePom(); at.set(clamp(cat.pos.x + 0.8, -1.9, 2.4), 0, clamp(cat.pos.z + 0.3, 0, 2.8)); } },
    sparkle(p, n = 8, up = 1) { for (let i = 0; i < n; i++) { const b = bits[next++ % bits.length]; b.m.position.set(p.x + rnd(-0.25, 0.25), p.y + rnd(0, 0.35), p.z + rnd(-0.1, 0.3)); b.v.set(rnd(-0.9, 0.9), rnd(0.8, 2.1) * up, rnd(-0.2, 0.8)); b.life = rnd(0.7, 1.4); b.m.visible = true; } },
    whirl(v) { whirl = v; },
    update(dt, cam) {
      t += dt; const k = clamp(room.lightLevel ?? 1, 0.3, 1); for (const m of shiny) m.envMapIntensity = lerp(0.35, 1, k) * (m.transparent ? 0.8 : m.metalness ? 1.2 : 0.6);
      if (on) { const g = made[on]; size += (1 - size) * ease(7, dt); const s = size * (1 + Math.sin(Math.min(1, size) * Math.PI) * 0.25); g.scale.setScalar(s); if (g.blades) g.blades.rotation.y += dt * (whirl * 6 + cat.speed * 9); if (g.lamp) g.lamp.material.color.setHex(Math.sin(t * 4) > 0.4 ? 0xff7a55 : 0x7a3a30); }
      for (const b of bits) if (b.life > 0) { b.life -= dt; b.v.y -= 3.4 * dt; b.m.position.addScaledVector(b.v, dt); b.m.quaternion.copy(cam.quaternion); b.m.rotateZ(b.life * 5); b.m.scale.setScalar(clamp(b.life * 2.4)); if (b.life <= 0) b.m.visible = false; }
      if (pom) {
        pom.visible = pom.spot.visible = on === 'trainer'; if (!pom.visible) return; const side = cat.pos.x > 1.2 ? -1 : 1;
        // He keeps beside Theo, a hop at a time.
        const gx = clamp(cat.pos.x + side * 0.85, -1.95, 2.0), gz = clamp(cat.pos.z + 0.35, 0.05, 2.9), dx = gx - at.x, dz = gz - at.z, d = Math.hypot(dx, dz), moving = !me.pom.busy && d > 0.3; vel.lerp(V(moving ? dx / d : 0, 0, moving ? dz / d : 0).multiplyScalar(Math.min(1.5, d * 1.6)), ease(6, dt)); if (!me.pom.busy) at.addScaledVector(vel, dt);
        me.pom.hop = Math.max(0, me.pom.hop - dt * 1.7); const h = (moving ? Math.abs(Math.sin(t * 8)) * 0.13 : Math.abs(Math.sin(t * 2.2)) * 0.012) + Math.sin(me.pom.hop * Math.PI) * 0.5; pom.position.set(at.x, 0.05 + h, at.z); pom.spot.position.set(at.x, 0.052, at.z); pom.spot.material.opacity = 0.5 * clamp(1 - h * 1.5); const sq = 1 + Math.cos(t * (moving ? 16 : 4.4)) * 0.035; pom.body.scale.set(1 / sq, sq, 1 / sq); pom.rotation.y = lerp(pom.rotation.y, moving ? Math.atan2(vel.x, vel.z) : Math.atan2(cat.pos.x - at.x, 2.4) * 0.6, ease(6, dt));
      }
    },
  };
  return me;
}
