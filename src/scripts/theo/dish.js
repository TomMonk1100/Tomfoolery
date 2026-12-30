/** Theo's dinner. A dish of fish biscuits, and the box they come out of. */
import * as T from './three.js';
import { canvas, texture } from './paint.js';
import { TAU, clamp, rnd, seeded } from './util.js';

const V = (...a) => new T.Vector3(...a), MANY = 74;
/** Middle of the dish on the floor. Away from the water, which is how cats like it. */
export const DISH = { x: 2.68, z: 1.44 };
const lathe = (pts, n = 64) => new T.LatheGeometry(new T.SplineCurve(pts.map(([a, b]) => new T.Vector2(a, b))).getPoints(60), n);

function front() {
  const [c, x] = canvas(512, 640); x.fillStyle = '#2f7a80'; x.fillRect(0, 0, 512, 640); x.fillStyle = '#f7e6c4'; x.beginPath(); x.ellipse(256, 372, 196, 150, 0, 0, TAU); x.fill();
  x.fillStyle = '#e0713f'; x.beginPath(); x.moveTo(108, 372); x.bezierCurveTo(170, 268, 290, 270, 338, 360); x.lineTo(404, 306); x.lineTo(404, 440); x.lineTo(338, 384); x.bezierCurveTo(290, 474, 170, 476, 108, 372); x.fill(); x.fillStyle = '#2a1d30'; x.beginPath(); x.arc(172, 352, 12, 0, TAU); x.fill();
  x.fillStyle = '#fff2d8'; x.textAlign = 'center'; x.font = '800 118px "Shantell Sans Variable", "Comic Sans MS", sans-serif'; x.fillText('CRUNCH', 256, 156); x.font = '700 46px "Shantell Sans Variable", "Comic Sans MS", sans-serif'; x.fillText('for one (1) cat', 256, 590); const t = texture(c); t.anisotropy = 8; return t;
}

export function makeDish(room, sound, vinyl) {
  const g = new T.Group(), glaze = (o) => new T.MeshPhysicalMaterial({ roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.15, envMap: vinyl.env, envMapIntensity: 0.5, ...o }), red = glaze({ color: 0xc95338, side: T.DoubleSide }), cream = glaze({ color: 0xf3e6cd }); g.position.set(DISH.x, 0, DISH.z); room.group.add(g);
  vinyl.onEnv?.((e) => { red.envMap = cream.envMap = e; red.needsUpdate = cream.needsUpdate = true; });
  const put = (geo, mat, y = 0, to = g) => { const m = new T.Mesh(geo, mat); m.position.y = y; m.castShadow = m.receiveShadow = true; to.add(m); return m; };
  put(lathe([[0.02, 0.01], [0.17, 0.01], [0.2, 0.022], [0.226, 0.06], [0.246, 0.108], [0.246, 0.118], [0.236, 0.118], [0.222, 0.094], [0.196, 0.05], [0.15, 0.03], [0.02, 0.028]]), red); put(new T.TorusGeometry(0.2415, 0.0075, 12, 80).rotateX(Math.PI / 2), cream, 0.118);
  const shade = room.contact(DISH.x, DISH.z, 0.68, 0.68, 0.5, 0.012);

  // Biscuits, in the shape everything good is.
  const s = new T.Shape(); s.moveTo(-0.034, 0); s.quadraticCurveTo(-0.008, 0.027, 0.018, 0.003); s.lineTo(0.036, 0.018); s.lineTo(0.036, -0.018); s.lineTo(0.018, -0.003); s.quadraticCurveTo(-0.008, -0.027, -0.034, 0);
  const bit = new T.InstancedMesh(new T.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 6 }), room.mat(0xffffff), MANY), r = seeded(41), rest = [], o = new T.Object3D(); bit.castShadow = bit.receiveShadow = true; bit.frustumCulled = false; g.add(bit);
  for (let i = 0; i < MANY; i++) { const k = i / MANY, R = 0.195 * Math.sqrt(r()) * (1 - k * 0.5), a = r() * TAU; rest.push({ p: V(Math.cos(a) * R, 0.045 + k * 0.075 + (1 - R / 0.2) * k * 0.035, Math.sin(a) * R), r: [r() * 0.9 - Math.PI / 2 - 0.45, r() * 0.8 - 0.4, r() * TAU], y: 0, v: 0 }); bit.setColorAt(i, new T.Color([0xd9863c, 0xc9742f, 0xe39a4b, 0xb96a35][i % 4])); }
  const set = (i) => { const b = rest[i]; o.position.copy(b.p); o.position.y += b.y; o.rotation.set(b.r[0] + b.y * 7, b.r[1], b.r[2] + b.y * 5); o.updateMatrix(); bit.setMatrixAt(i, o.matrix); bit.instanceMatrix.needsUpdate = true; };
  for (let i = 0; i < MANY; i++) set(i);

  const pack = new T.Group(), body = new T.Group(), side = room.mat(0x2a6a70); pack.visible = false; pack.add(body); room.group.add(pack); { const m = put(new T.BoxGeometry(0.26, 0.34, 0.1), [side, side, room.mat(0x1f5157), side, room.mat(0xffffff, front()), side], 0.17, body); m.castShadow = true; }
  let shown = 0, pour = 0, due = 0;
  const me = {
    group: g, at: V(DISH.x, 0.1, DISH.z), level: 0.7, get low() { return me.level < 0.12; }, get pouring() { return pour > 0; },
    /** One mouthful. */
    bite() { me.level = Math.max(0, me.level - 0.022); sound.play('crunch', 0.8); },
    fill() { if (pour > 0) return false; pour = 2.7; pack.visible = true; return true; },
    update(dt) {
      const k = clamp(room.lightLevel ?? 1, 0.3, 1); red.envMapIntensity = cream.envMapIntensity = 0.5 * k;
      if (pour > 0) {
        pour -= dt; const t = 2.7 - pour, come = 1 - (1 - clamp(t / 0.6)) ** 3, go = clamp((t - 2.15) / 0.55) ** 2, tip = clamp((t - 0.5) / 0.35) * (1 - clamp((t - 1.85) / 0.3));
        pack.position.set(DISH.x + 0.24 + (1 - come) * 0.8 + go, 0.34 + (1 - come) * 0.7 + go * 0.8 + Math.abs(Math.sin(t * 16)) * 0.025 * tip, DISH.z - 0.02); body.rotation.z = tip * 1.95; if (tip > 0.85) { me.level = Math.min(1, me.level + dt * 0.95); due -= dt; if (due < 0) { due = 0.07; sound.play('rattle', 1); } } if (pour <= 0) pack.visible = false;
      }
      const want = Math.round(clamp(me.level) * MANY); while (shown < want) { const b = rest[shown]; b.y = pour > 0 ? 0.24 + rnd(0.1) : 0; b.v = 0; set(shown++); } if (shown > want) shown = want; bit.count = shown;
      for (let i = 0; i < shown; i++) { const b = rest[i]; if (b.y > 0) { b.v += 8 * dt; b.y = Math.max(0, b.y - b.v * dt); set(i); } }
      shade.visible = true;
    },
  };
  return me;
}
