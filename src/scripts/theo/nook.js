/** The corner by the window: a crate of records, something to play them on, a lava lamp and some favourite cards. */
import * as T from './three.js';
import { canvas, texture } from './paint.js';
import { CRATE, ROOM } from './room.js';
import { fuse } from './fuse.js';
import { TAU, clamp, ease, seeded } from './util.js';

export function makeNook(room) {
  const { group: g, M, mat, box, cyl, add } = room, { back } = ROOM, r = seeded(31);
  // ---- crate
  const c = new T.Group(); c.position.set(CRATE.x, 0, CRATE.z); c.rotation.y = CRATE.ry; g.add(c); const o = { to: c, rad: 0.012 };
  box(0.74, 0.035, 0.52, M.oak, 0, 0.05, 0, o); box(0.78, 0.04, 0.56, M.oak, 0, 0.58, 0, o);
  for (const s of [-1, 1]) for (const y of [0.16, 0.32, 0.48]) box(0.03, 0.12, 0.52, M.oak, s * 0.36, y, 0, o);
  for (const y of [0.16, 0.48]) box(0.74, 0.1, 0.025, M.oak, 0, y, -0.25, o);
  const cols = [0xd9573f, 0x3f7f82, 0xf0b04a, 0x5a4a78, 0xf3e6cc, 0x6b8e4e, 0xe88f8f, 0x2c2434];
  for (let i = 0; i < 24; i++) box(0.018, 0.4 + r() * 0.03, 0.42, mat(cols[Math.floor(r() * 8)]), -0.32 + i * 0.0278, 0.28, 0.02 + r() * 0.02, { ...o, rad: 0.003, r: [0, 0, (r() - 0.5) * 0.05] });
  room.contact(CRATE.x, CRATE.z + 0.04, 1.2, 1.0, 0.5);
  // ---- record player
  const p = new T.Group(); p.position.set(0.1, 0.6, 0); c.add(p); const q = { to: p };
  box(0.5, 0.085, 0.4, mat(0x4f8f8a), 0, 0.05, 0, { ...q, rad: 0.02 }); box(0.47, 0.012, 0.37, M.white, 0, 0.096, 0, { ...q, rad: 0.004 });
  for (const s of [-1, 1]) cyl(0.014, 0.014, 0.02, M.brass, 0.12 + s * 0.04, 0.05, 0.205, { ...q, r: [Math.PI / 2, 0, 0], cast: false });
  const disc = new T.Group(); disc.position.set(-0.055, 0.112, 0); p.add(disc); cyl(0.165, 0.165, 0.012, M.ink, 0, 0, 0, { to: disc, seg: 40 });
  const face = (hue) => { const [k, x] = canvas(256, 256); x.fillStyle = '#1c1722'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 9; i++) { x.strokeStyle = `rgba(255,255,255,${0.05 + (i % 3) * 0.03})`; x.lineWidth = 1.5; x.beginPath(); x.arc(128, 128, 56 + i * 8, 0, TAU); x.stroke(); } x.fillStyle = 'rgba(255,255,255,.13)'; for (const a of [0.5, 3.64]) { x.beginPath(); x.moveTo(128, 128); x.arc(128, 128, 124, a, a + 0.34); x.fill(); } x.fillStyle = hue; x.beginPath(); x.arc(128, 128, 45, 0, TAU); x.fill(); x.fillStyle = '#fff6e2'; x.beginPath(); x.arc(128, 104, 9, 0, TAU); x.fill(); x.fillRect(100, 146, 56, 6); x.fillStyle = '#1c1722'; x.beginPath(); x.arc(128, 128, 6, 0, TAU); x.fill(); return texture(k); };
  const faces = ['#d9573f', '#3f7f82', '#f0b04a'].map(face), top = add(new T.CircleGeometry(0.163, 44).rotateX(-Math.PI / 2), mat(0xffffff, faces[0]), 0, 0.0075, 0, { to: disc, cast: false });
  const arm = new T.Group(); arm.position.set(0.19, 0.13, -0.13); p.add(arm); cyl(0.026, 0.03, 0.05, M.brass, 0, -0.012, 0, { to: arm }); cyl(0.0075, 0.0075, 0.25, M.white, 0, 0.012, 0.125, { to: arm, r: [Math.PI / 2, 0, 0] }); box(0.026, 0.02, 0.045, M.ink, 0, 0.004, 0.25, { to: arm, rad: 0.004 });

  fuse(c, [disc, arm]);
  // ---- lava lamp, on the table
  const lava = new T.Group(); lava.position.set(-2.64, 0.98, -0.72); g.add(lava); const u = { t: { value: 0 }, on: { value: 1 } };
  add(new T.LatheGeometry([[0, 0], [0.1, 0], [0.105, 0.02], [0.06, 0.1], [0.075, 0.13], [0, 0.13]].map(([a, b]) => new T.Vector2(a, b)), 26), M.brass, 0, 0, 0, { to: lava });
  add(new T.LatheGeometry([[0.05, 0.55], [0.055, 0.56], [0.035, 0.63], [0, 0.63]].map(([a, b]) => new T.Vector2(a, b)), 22), M.brass, 0, 0, 0, { to: lava });
  add(new T.CylinderGeometry(0.05, 0.078, 0.43, 26, 24, true), new T.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec3 p, n; void main(){ p = position; n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec3 p, n; uniform float t, on; void main(){ float x = p.x, y = p.y / 0.43 + 0.5, f = 0.0;
    for (int i = 0; i < 5; i++) { float k = float(i); vec2 c = vec2(sin(k * 2.4 + t * 0.11) * 0.026, 0.5 + 0.47 * sin(t * (0.1 + k * 0.021) + k * 1.9)); float r = 0.016 + 0.007 * sin(k * 3.1); vec2 d = vec2(x - c.x, (y - c.y) * 0.43); f += r * r / (dot(d, d) + 0.00002); }
    f += smoothstep(0.1, 0.0, y) * 1.2 + smoothstep(0.93, 1.0, y) * 0.8; vec3 c = mix(mix(vec3(0.30, 0.10, 0.30), vec3(0.62, 0.16, 0.30), y), vec3(1.5, 0.62, 0.22), smoothstep(0.75, 1.15, f)); c *= 0.62 + 0.38 * n.z; gl_FragColor = vec4(c * mix(0.22, 1.0, on), 1.0); }` }), 0, 0.345, 0, { to: lava, cast: false });
  let lit = 1; const lavaL = new T.PointLight(0xff7a50, 0, 2.2, 1.6); lavaL.position.set(-2.5, 1.35, -0.6); g.add(lavaL);

  // ---- favourite cards, in frames
  // My photos of them, cropped to the card.
  const loader = new T.TextureLoader(), card = (name, [u0, u1, v0, v1], x, y, tilt) => { const f = new T.Group(); f.position.set(x, y, back + 0.03); f.rotation.z = tilt; g.add(f); box(0.33, 0.43, 0.035, M.trim, 0, 0, 0, { to: f, rad: 0.01 }); const map = loader.load(`/images/cutouts/card-${name}.webp`); map.colorSpace = T.SRGBColorSpace; map.offset.set(u0, v0); map.repeat.set(u1 - u0, v1 - v0); add(new T.PlaneGeometry(0.25, 0.35), mat(0xffffff, map), 0, 0, 0.022, { to: f, cast: false }); return f; };
  const cards = [card('gengar', [0.185, 0.815, 0.15, 0.975], 2.12, 2.24, 0.02), card('meowth', [0.17, 0.825, 0.17, 0.97], 2.08, 1.74, -0.025)];

  let speed = 0, swing = 0;
  return {
    player: p, crate: c, lava, cards, get lavaOn() { return lit > 0; }, toggleLava() { lit = lit ? 0 : 1; },
    show(i) { top.material.map = faces[i % faces.length]; top.material.needsUpdate = true; },
    update(dt, t, playing, night) {
      speed += ((playing ? 3.4 : 0) - speed) * ease(playing ? 2 : 1.4, dt); disc.rotation.y -= speed * dt;
      swing += ((playing ? 1 : 0) - swing) * ease(4, dt); arm.rotation.y = -swing * (0.62 + (t * 0.0012) % 0.12); arm.rotation.x = (1 - clamp(Math.abs(swing - 0.5) * 2)) * -0.12;
      u.t.value += dt * (0.3 + u.on.value); u.on.value += (lit - u.on.value) * ease(2, dt); lavaL.intensity = u.on.value * (0.25 + night * 1.3);
    },
  };
}
