/** The upstairs room: everything that stands still, and the few things that don't quite. */
import { makeGarden } from './garden.js';
import * as T from './three.js';
import { blob, canvas, cloth, css, planks, plaster, rug, monstera, strokes, texture, town, wood } from './paint.js';
import { RAD, TAU, clamp, ease, lerp, seeded, smooth } from './util.js';
import { townTime } from './light.js';
import { fuse } from './fuse.js';

/** Where the walls are. The camera looks towards -z. */
export const ROOM = { left: -3.9, right: 4.1, back: -2.7, top: 7.5 };
/** Places he can jump up to: where he lands, how high, and where he jumps from. */
export const PERCH = {
  bench: { x: -0.35, z: -2.16, y: 0.84, from: [-0.25, -0.92], yaw: 0 },
  chair: { x: 2.62, z: -1.02, y: 0.88, from: [1.6, 0.1], yaw: -0.6 },
  table: { x: -3.0, z: -0.24, y: 0.98, from: [-1.85, 0.25], yaw: 0.6 },
};
export const MUG_HOME = [-2.62, 0.98, 0.34];
/** Where the record crate sits, beside the armchair on the right side of the room. */
export const CRATE = { x: 3.45, z: 0.25, ry: -0.78 };
/** Where he may walk, and what is in the way: circles [x, z, radius] and boxes [x0, x1, z0, z1]. */
export const FLOOR = { x: [-2.2, 3.0], z: [-1.1, 2.5] };
export const BLOCKS = [
  [2.75, -1.12, 0.96],
  [CRATE.x, CRATE.z, 0.46],
  [-3.0, -1.85, 0.42],
  [1.0, -1.0, 0.3],
  [2.68, 1.44, 0.28],
  [3.72, -2.0, 0.26],
];
export const BOX_BLOCKS = [
  [-3.82, -2.42, -0.98, 1.08],
  [-2.3, 1.6, -2.75, -1.66],
];

export function softRamp() {
  const n = 64, a = new Uint8Array(n);
  for (let i = 0; i < n; i++) a[i] = 255 * smooth(0.42, 0.64, i / (n - 1));
  const t = new T.DataTexture(a, n, 1, T.RedFormat);
  t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true;
  return t;
}

export function buildRoom(ramp, now, { phone = false } = {}) {
  const g = new T.Group(), r = seeded(77);
  const tex = { wood: wood(), wall: plaster(), floor: planks(), rug: rug(), rust: cloth(0xb5512f, 0x8c3528, 0xd97a48), rustSeat: cloth(0xb5512f, 0x8c3528, 0xd97a48, { hollow: true }), cream: cloth(0xeedfc0, 0xd8c09a, 0xfff6e2), teal: cloth(0x3f7f80, 0x2c6068, 0x5fa39a), linen: cloth(0xf4e6d2, 0xe2cbb0, 0xffffff) };
  const mat = (color, map, o) => new T.MeshToonMaterial({ color, map: map ?? null, gradientMap: ramp, ...o });
  const M = { oak: mat(0xb0754c, tex.wood), dark: mat(0x7d4c3c, tex.wood), trim: mat(0xc89468, tex.wood), green: mat(0x3f7468, tex.wood), clay: mat(0xc76b45), white: mat(0xf7ecd8), ink: mat(0x3a3048), leaf: mat(0x5c9650), leaf2: mat(0x3f7a4c), brass: mat(0xe5b04e) };

  /** A box with its corners worn soft. */
  const rbox = (w, h, d, rad = 0.04, seg = 3) => {
    const b = new T.BoxGeometry(w, h, d, seg * 2, seg * 2, seg * 2), p = b.attributes.position, n = b.attributes.normal, v = new T.Vector3(), c = new T.Vector3();
    rad = Math.min(rad, w / 2, h / 2, d / 2);
    // Pull the subdivisions out to the corners so the round part is round.
    const edge = (x, half) => { const t = Math.abs(x) / half, k = 1 - rad / half; const s = t < 1 / seg - 1e-6 ? t * seg * k * 0 : k + (1 - k) * ((t - 1 / seg) / (1 - 1 / seg)); return Math.sign(x) * half * (t < 1e-6 ? 0 : s); };
    for (let i = 0; i < p.count; i++) {
      v.set(edge(p.getX(i), w / 2), edge(p.getY(i), h / 2), edge(p.getZ(i), d / 2));
      c.set(clamp(v.x, -w / 2 + rad, w / 2 - rad), clamp(v.y, -h / 2 + rad, h / 2 - rad), clamp(v.z, -d / 2 + rad, d / 2 - rad));
      v.sub(c); const l = v.length(); if (l > 1e-6) { v.multiplyScalar(1 / l); n.setXYZ(i, v.x, v.y, v.z); c.addScaledVector(v, rad); } else c.add(v);
      p.setXYZ(i, c.x, c.y, c.z);
    }
    return b;
  };
  const add = (geo, m, x = 0, y = 0, z = 0, o = {}) => {
    const k = new T.Mesh(geo, m); k.position.set(x, y, z); if (o.r) k.rotation.set(...o.r); if (o.s) k.scale.set(...[].concat(o.s, o.s, o.s).slice(0, 3));
    k.castShadow = o.cast ?? true; k.receiveShadow = o.take ?? true; (o.to ?? g).add(k); return k;
  };
  const box = (w, h, d, m, x, y, z, o = {}) => add(rbox(w, h, d, o.rad ?? 0.03), m, x, y, z, o);
  const cyl = (a, b, h, m, x, y, z, o = {}) => add(new T.CylinderGeometry(a, b, h, o.seg ?? 20), m, x, y, z, o);
  const blobT = blob();
  /** Where something rests, the light doesn't reach. */
  const contact = (x, z, w, d, a = 0.5, y = 0.012) => { const k = new T.Mesh(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x1a0c1c, alphaMap: blobT, transparent: true, opacity: a, depthWrite: false })); k.position.set(x, y, z); k.renderOrder = 1; g.add(k); return k; };

  // ---- shell
  const floor = add(new T.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), mat(0xf0d8cc, tex.floor), 0, 0, 4.2, { cast: false });
  tex.floor.repeat.set(1.6, 1.6); tex.floor.wrapS = tex.floor.wrapT = T.RepeatWrapping;
  const wallM = mat(0xffffff, tex.wall), hide = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const { left, right, back, top } = ROOM;
  /** A wall with a hole for a window, given as a list of rectangles. */
  const wall = (rects, place) => rects.forEach(([x0, x1, y0, y1]) => {
    const q = new T.BoxGeometry(x1 - x0 + 0.02, y1 - y0 + 0.02, 0.24), uv = q.attributes.uv, p = q.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) + (x0 + x1) / 2) / 5, (p.getY(i) + (y0 + y1) / 2) / 5);
    const k = add(q, wallM); k.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0); place(k);
  });
  const bw = { x0: -1.9, x1: 1.2, y0: 1.18, y1: 3.75 }, lw = { z0: -1.7, z1: 0.75, y0: 1.3, y1: 3.6 };
  wall([[left - 0.3, bw.x0, 0, top], [bw.x1, right + 2, 0, top], [bw.x0, bw.x1, 0, bw.y0], [bw.x0, bw.x1, bw.y1, top]], (k) => { k.position.z = back - 0.12; });
  wall([[back, lw.z0, 0, top], [lw.z1, 11, 0, top], [lw.z0, lw.z1, 0, lw.y0], [lw.z0, lw.z1, lw.y1, top]], (k) => { const z = k.position.x; k.position.set(left - 0.12, k.position.y, z); k.rotation.y = -Math.PI / 2; });
  wall([[back, 11, 0, top]], (k) => { const z = k.position.x; k.position.set(right + 0.95, k.position.y, z); k.rotation.y = -Math.PI / 2; });
  // Unseen lid and side, so the sun only comes in where there is glass.
  for (const [w, h, d, x, y, z] of [[13, 0.2, 14, 0, top, 4], [0.2, top, 14, right + 1.2, top / 2, 4], [14, top, 0.2, 0, top / 2, 10.5]]) { const k = add(new T.BoxGeometry(w, h, d), hide, x, y, z, { take: false }); k.renderOrder = -5; }
  box(9.6, 0.26, 0.07, M.trim, 0.2, 0.13, back + 0.02, { cast: false }); box(0.07, 0.26, 13, M.trim, left + 0.02, 0.13, 3.8, { cast: false });
  box(0.3, top, 0.3, M.dark, left + 0.06, top / 2, back + 0.06, { rad: 0.02 });
  box(10, 0.3, 0.34, M.dark, 0.2, 4.1, back + 0.08, { rad: 0.03 }); box(0.34, 0.3, 13, M.dark, left + 0.08, 4.1, 3.8, { rad: 0.03 });
  contact(0.2, back + 0.05, 10, 1.1, 0.42); contact(left + 0.05, 3.5, 1.1, 14, 0.42);

  // ---- windows
  const frame = (w, h, cols, rows, to) => {
    const t = 0.1, d = 0.16, o = { to, rad: 0.018 };
    box(w + 0.3, 0.16, 0.26, M.trim, 0, h / 2 + 0.06, 0, o); box(0.15, h, 0.24, M.trim, -w / 2 - 0.05, 0, 0, o); box(0.15, h, 0.24, M.trim, w / 2 + 0.05, 0, 0, o); box(w + 0.44, 0.1, 0.44, M.trim, 0, -h / 2 - 0.03, 0.1, o);
    for (let i = 1; i < cols; i++) box(i === cols / 2 ? t : t * 0.55, h, d * 0.7, M.trim, -w / 2 + (w * i) / cols, 0, -0.06, o);
    for (let i = 1; i < rows; i++) box(w, i === 1 ? t : t * 0.55, d * 0.7, M.trim, 0, h / 2 - (h * i) / rows, -0.06, o);
  };
  const wb = new T.Group(); wb.position.set((bw.x0 + bw.x1) / 2, (bw.y0 + bw.y1) / 2, back); g.add(wb); frame(bw.x1 - bw.x0, bw.y1 - bw.y0, 4, 3, wb);
  const wl = new T.Group(); wl.position.set(left, (lw.y0 + lw.y1) / 2, (lw.z0 + lw.z1) / 2); wl.rotation.y = Math.PI / 2; g.add(wl); frame(lw.z1 - lw.z0, lw.y1 - lw.y0, 3, 3, wl);

  // ---- curtains
  const curtains = [], curtainU = { uTime: { value: 0 }, uGust: { value: 0 } };
  const curtainM = mat(0xfff2de, tex.linen, { side: T.DoubleSide, transparent: true, opacity: 0.93 });
  curtainM.onBeforeCompile = (s) => {
    s.uniforms.uTime = curtainU.uTime; s.uniforms.uGust = curtainU.uGust;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSide;\nattribute float aDrop;\nuniform float uTime, uGust;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat _d2 = aDrop * aDrop; transformed.x -= aSide * _d2 * 0.05 * uGust; transformed.z += _d2 * (0.09 * uGust + 0.05 * sin(uTime * 0.9 + position.x * 3.0 + aSide));');
  };
  curtainM.customProgramCacheKey = () => 'curtain-wind';
  const curtain = (x, w, h, y, to, side) => {
    const q = new T.PlaneGeometry(w, h, 26, 14), p = q.attributes.position, aSide = new Float32Array(p.count), aDrop = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i), vy = p.getY(i), d = 0.5 - vy / h, f = Math.sin((vx / w) * 26) * 0.045;
      p.setX(i, vx * (1 + 0.1 * d)); p.setZ(i, f * (0.6 + 0.5 * d));
      aSide[i] = side; aDrop[i] = d;
    }
    q.setAttribute('aSide', new T.BufferAttribute(aSide, 1));
    q.setAttribute('aDrop', new T.BufferAttribute(aDrop, 1));
    q.computeVertexNormals();
    curtains.push(add(q, curtainM, x, y, 0.2, { to }));
  };
  curtain(-1.78, 0.62, 2.95, -0.06, wb, -1); curtain(1.78, 0.62, 2.95, -0.06, wb, 1); curtain(1.42, 0.5, 2.6, -0.05, wl, 1); curtain(-1.42, 0.5, 2.6, -0.05, wl, -1);
  const rod = (w, to, y) => { cyl(0.028, 0.028, w, M.brass, 0, y, 0.22, { to, r: [0, 0, Math.PI / 2] }); for (const s of [-1, 1]) add(new T.SphereGeometry(0.06, 14, 10), M.brass, (s * w) / 2, y, 0.22, { to }); };
  rod(4.3, wb, 1.44); rod(3.4, wl, 1.28);

  // ---- window seat
  box(3.7, 0.62, 0.92, M.green, -0.35, 0.33, back + 0.5); box(3.84, 0.07, 1.0, M.trim, -0.35, 0.665, back + 0.51);
  for (let i = 0; i < 4; i++) { box(0.8, 0.42, 0.03, mat(0x4d877a, tex.wood), -1.74 + i * 0.925, 0.34, back + 0.965, { rad: 0.012 }); add(new T.SphereGeometry(0.032, 12, 8), M.brass, -1.74 + i * 0.925, 0.46, back + 1.0); }
  const pad = box(3.6, 0.17, 0.84, mat(0xffffff, tex.rust), -0.35, 0.76, back + 0.51, { rad: 0.08 });
  const pillow = (x, y, z, m, rx, ry, rz, s = 1) => { const q = new T.SphereGeometry(0.36, 24, 18), p = q.attributes.position; for (let i = 0; i < p.count; i++) { let [a, b, c] = [p.getX(i) / 0.36, p.getY(i) / 0.36, p.getZ(i) / 0.36]; const e = 0.52; a = Math.sign(a) * Math.abs(a) ** e; b = Math.sign(b) * Math.abs(b) ** e; const k = 1 - 0.4 * Math.max(Math.abs(a), Math.abs(b)) ** 3; p.setXYZ(i, a * 0.31, b * 0.29, c * 0.15 * k); } q.computeVertexNormals(); return add(q, m, x, y, z, { r: [rx, ry, rz], s }); };
  pillow(-1.86, 1.1, back + 0.4, mat(0xffffff, tex.cream), -0.3, 0.5, 0.08); pillow(-1.5, 1.07, back + 0.36, mat(0xffffff, tex.teal), -0.35, 0.1, -0.12, 0.92); pillow(1.16, 1.1, back + 0.42, mat(0xf0b04a, tex.linen), -0.3, -0.5, 0.1);
  contact(-0.35, back + 1.05, 4.3, 0.8, 0.55);

  // ---- rug
  add(rbox(4.5, 0.035, 2.75, 0.015), mat(0xffffff), 0.15, 0.012, 0.95, { cast: false }).material = [mat(0xb3483a), mat(0xb3483a), mat(0xffffff, tex.rug), mat(0xb3483a), mat(0xb3483a), mat(0xb3483a)];
  { const fr = new T.InstancedMesh(new T.CapsuleGeometry(0.011, 0.12, 3, 6).rotateX(Math.PI / 2).rotateY(Math.PI / 2), mat(0xf3e2c2), 130), m4 = new T.Matrix4(), e = new T.Euler(); for (let i = 0; i < 130; i++) { const s = i < 65 ? -1 : 1; m4.makeRotationFromEuler(e.set(0, (r() - 0.5) * 0.7, 0)); m4.setPosition(0.15 + s * (2.31 + r() * 0.02), 0.02, 0.95 - 1.33 + ((i % 65) / 64) * 2.66); fr.setMatrixAt(i, m4); } fr.receiveShadow = true; g.add(fr); }

  // ---- table under the left window, with the mug nobody should leave there
  const tb = [-3.12, 0.05];
  box(1.36, 0.1, 2.0, M.oak, tb[0], 0.93, tb[1], { rad: 0.035 }); box(1.16, 0.14, 1.8, M.dark, tb[0], 0.82, tb[1]);
  for (const [a, b] of [[-0.52, -0.84], [0.52, -0.84], [-0.52, 0.84], [0.52, 0.84]]) { cyl(0.06, 0.045, 0.78, M.oak, tb[0] + a, 0.39, tb[1] + b); add(new T.SphereGeometry(0.075, 14, 10), M.oak, tb[0] + a, 0.62, tb[1] + b, { s: [1, 0.7, 1] }); }
  contact(tb[0], tb[1], 2.0, 2.7, 0.6);
  const bookC = [0x3f7f82, 0xd9573f, 0xf0b04a, 0x5a4a78, 0xf3e6cc, 0x6b8e4e];
  for (let i = 0; i < 3; i++) box(0.5 - i * 0.05, 0.075, 0.36, mat(bookC[i]), -3.42 + i * 0.02, 1.02 + i * 0.077, 0.72, { r: [0, 0.2 - i * 0.25, 0], rad: 0.015 });
  // Pour-over stand: Tom's site is run on coffee.
  const pour = new T.Group(); pour.position.set(-3.5, 0.98, 0.18); g.add(pour);
  const glass = mat(0xdcecf0, null, { transparent: true, opacity: 0.42 });
  add(new T.LatheGeometry([[0.0, 0], [0.15, 0], [0.17, 0.05], [0.14, 0.2], [0.045, 0.3], [0.05, 0.33], [0.15, 0.5]].map(([a, b]) => new T.Vector2(a, b)), 28), glass, 0, 0, 0, { to: pour, cast: false });
  add(new T.LatheGeometry([[0, 0.012], [0.145, 0.012], [0.16, 0.05], [0.148, 0.13], [0, 0.13]].map(([a, b]) => new T.Vector2(a, b)), 28), mat(0x5b2f1d), 0, 0, 0, { to: pour }); cyl(0.058, 0.058, 0.1, M.trim, 0, 0.3, 0, { to: pour }); add(new T.ConeGeometry(0.14, 0.17, 24, 1, true).rotateX(Math.PI), mat(0xfffaf0, null, { side: T.DoubleSide }), 0, 0.45, 0, { to: pour });
  // A yellow paper note on the corner of the table.
  const [noteC, noteX] = canvas(256, 256), noteTex = new T.CanvasTexture(noteC);
  noteTex.colorSpace = T.SRGBColorSpace; noteTex.anisotropy = 4;
  let noteKey = '';
  function writeDreamNote(goalText = '', foundCount = 0, done = false) {
    const key = `${goalText}|${foundCount}|${done}`;
    if (key === noteKey) return;
    noteKey = key;
    noteX.fillStyle = '#f9e37c'; noteX.fillRect(0, 0, 256, 256);
    const sh = noteX.createLinearGradient(0, 212, 0, 256);
    sh.addColorStop(0, 'rgba(175,118,40,0)'); sh.addColorStop(1, 'rgba(175,118,40,0.22)');
    noteX.fillStyle = sh; noteX.fillRect(0, 212, 256, 44);
    noteX.fillStyle = '#4b3544'; noteX.textAlign = 'left'; noteX.textBaseline = 'top';
    noteX.font = '600 20px "Shantell Sans Variable", sans-serif';
    noteX.fillText('today:', 22, 22);
    noteX.font = '600 22px "Shantell Sans Variable", sans-serif';
    const words = String(goalText ?? '').trim().split(/\s+/).filter(Boolean), lines = [];
    let line = '';
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (noteX.measureText(next).width > 212 && line) { lines.push(line); line = w; }
      else line = next;
    }
    if (line) lines.push(line);
    let y = 56;
    for (const ln of lines.slice(0, 4)) { noteX.fillText(ln, 22, y); y += 29; }
    for (let i = 0; i < 4; i++) {
      const cx = 34 + i * 38, cy = 218;
      noteX.beginPath(); noteX.arc(cx, cy, 10, 0, TAU);
      if (i < foundCount) {
        noteX.fillStyle = '#2f7a80'; noteX.fill();
        noteX.strokeStyle = '#fff8ea'; noteX.lineWidth = 2.4; noteX.lineCap = 'round'; noteX.lineJoin = 'round';
        noteX.beginPath(); noteX.moveTo(cx - 4.5, cy); noteX.lineTo(cx - 1.2, cy + 3.5); noteX.lineTo(cx + 5, cy - 3.5); noteX.stroke();
      } else {
        noteX.strokeStyle = '#4b3544'; noteX.lineWidth = 2.2; noteX.stroke();
      }
    }
    if (done) {
      const sx = 214, sy = 218;
      noteX.fillStyle = '#d9573f'; noteX.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 ? 5.5 : 13, a = (i / 10) * TAU - Math.PI / 2;
        noteX[i ? 'lineTo' : 'moveTo'](sx + Math.cos(a) * rr, sy + Math.sin(a) * rr);
      }
      noteX.closePath(); noteX.fill();
    }
    noteTex.needsUpdate = true;
  }
  writeDreamNote('', 0, false);
  const noteGeo = new T.PlaneGeometry(0.28, 0.28, 4, 4).rotateX(-Math.PI / 2);
  {
    const p = noteGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = clamp(p.getX(i) / 0.28 + 0.5, 0, 1), v = clamp(p.getZ(i) / 0.28 + 0.5, 0, 1);
      p.setY(i, Math.max(0, (u + v - 1.1) / 0.9) ** 2 * 0.022);
    }
    noteGeo.computeVertexNormals();
  }
  const notePad = add(noteGeo, mat(0xffffff, noteTex, { side: T.DoubleSide }), -2.52, 0.986, 0.88, { r: [0, 0.28, 0], cast: false, take: true });

  // ---- armchair
  const ch = new T.Group(); ch.position.set(2.75, 0, -1.12); ch.rotation.y = -0.62; g.add(ch);
  const rust = mat(0xffffff, tex.rust), o = { to: ch };
  box(1.5, 0.3, 1.24, rust, 0, 0.42, 0, { ...o, rad: 0.12 });
  const chairSeat = box(1.08, 0.24, 1.12, mat(0xffffff, tex.rustSeat), 0, 0.72, 0.1, { ...o, rad: 0.11 });
  box(1.42, 1.3, 0.34, rust, 0, 1.12, -0.52, { ...o, rad: 0.16, r: [-0.14, 0, 0] });
  for (const s of [-1, 1]) { box(0.32, 0.62, 1.24, rust, s * 0.7, 0.76, 0.02, { ...o, rad: 0.15 }); for (const z of [-0.45, 0.48]) cyl(0.05, 0.035, 0.28, M.dark, s * 0.6, 0.14, z, o); }
  // Scratched front-left arm corner & a single loose frayed thread.
  {
    const snagM = mat(0x5e231a), snagG = new T.BoxGeometry(0.065, 0.008, 0.004);
    for (const [sx, sy, sz, ry, rz] of [[-0.73, 0.695, 0.642, -0.18, 0.42], [-0.70, 0.675, 0.644, -0.12, 0.36], [-0.67, 0.655, 0.643, -0.08, 0.48]]) {
      add(snagG, snagM, sx, sy, sz, { ...o, r: [0, ry, rz], cast: false });
    }
    const threadWay = new T.CatmullRomCurve3([new T.Vector3(-0.71, 0.675, 0.642), new T.Vector3(-0.74, 0.655, 0.672), new T.Vector3(-0.755, 0.618, 0.682), new T.Vector3(-0.735, 0.585, 0.665)]);
    add(new T.TubeGeometry(threadWay, 10, 0.0045, 5), mat(0xe8cba4), 0, 0, 0, { ...o, cast: false });
  }
  // A knitted blanket thrown over one arm.
  { const q = new T.PlaneGeometry(0.72, 1.7, 8, 30), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i) / 0.85, a = clamp(v * 1.25, -1, 1) * (Math.PI / 2), rr = 0.185; const dn = Math.max(0, Math.abs(v) - 0.8) * 0.95 + (Math.abs(v) > 0.35 ? (Math.abs(v) - 0.35) * 0.55 : 0); p.setXYZ(i, 0.7 + Math.sin(a) * rr + Math.sin(u * 14 + v) * 0.006, 0.9 + Math.cos(a) * rr - dn, u + 0.12 + Math.sin(v * 5) * 0.012); } q.computeVertexNormals(); add(q, mat(0xffffff, tex.cream, { side: T.DoubleSide }), 0, 0, 0, o); }
  contact(2.75, -1.05, 2.5, 2.2, 0.62);

  // ---- cushion compression & window nose smudges
  const seatLoad = { chair: 0, bench: 0 };
  function setSeatLoad(seatName, dt = 0.016) {
    const tc = seatName === 'chair' ? 1 : 0, tb = seatName === 'bench' ? 1 : 0;
    seatLoad.chair = lerp(seatLoad.chair, tc, ease(tc > seatLoad.chair ? 4.5 : 1.1, dt));
    seatLoad.bench = lerp(seatLoad.bench, tb, ease(tb > seatLoad.bench ? 4.5 : 1.1, dt));
    chairSeat.scale.y = 1 - seatLoad.chair * 0.11;
    chairSeat.position.y = 0.72 - seatLoad.chair * 0.014;
    pad.scale.y = 1 - seatLoad.bench * 0.08;
    pad.position.y = 0.76 - seatLoad.bench * 0.007;
  }
  const seatSink = (seatName) => (seatName === 'chair' ? seatLoad.chair * 0.022 : seatName === 'bench' ? seatLoad.bench * 0.013 : 0);

  const smudgeGeo = new T.PlaneGeometry(0.11, 0.11);
  const smudges = Array.from({ length: 6 }, () => {
    const mesh = new T.Mesh(smudgeGeo, new T.MeshBasicMaterial({ color: 0xeaf4ff, alphaMap: blobT, transparent: true, opacity: 0, depthWrite: false }));
    mesh.renderOrder = 3;
    mesh.visible = false;
    g.add(mesh);
    return { mesh, life: 0 };
  });
  let smudgeIdx = 0;
  function addSmudge(worldPos) {
    if (!worldPos) return;
    const wx = worldPos.x ?? worldPos[0] ?? 0, wy = worldPos.y ?? worldPos[1] ?? 1.5, wz = worldPos.z ?? worldPos[2] ?? 0;
    const bx = clamp(wx, bw.x0 + 0.1, bw.x1 - 0.1), by = clamp(wy, bw.y0 + 0.1, bw.y1 - 0.1), bz = back - 0.04;
    const lx = left - 0.04, ly = clamp(wy, lw.y0 + 0.1, lw.y1 - 0.1), lz = clamp(wz, lw.z0 + 0.1, lw.z1 - 0.1);
    const db = (wx - bx) ** 2 + (wy - by) ** 2 + (wz - bz) ** 2;
    const dl = (wx - lx) ** 2 + (wy - ly) ** 2 + (wz - lz) ** 2;
    const slot = smudges[smudgeIdx];
    smudgeIdx = (smudgeIdx + 1) % smudges.length;
    slot.life = 180;
    slot.mesh.visible = true;
    slot.mesh.material.opacity = 0.15;
    if (db <= dl) { slot.mesh.position.set(bx, by, bz); slot.mesh.rotation.set(0, 0, 0); }
    else { slot.mesh.position.set(lx, ly, lz); slot.mesh.rotation.set(0, Math.PI / 2, 0); }
  }
  const smudgeCount = () => smudges.filter((s) => s.life > 0).length;

  // ---- floor lamp
  const lamp = new T.Group(); lamp.position.set(3.72, 0, -2.0); g.add(lamp);
  cyl(0.2, 0.24, 0.06, M.dark, 0, 0.03, 0, { to: lamp }); cyl(0.024, 0.024, 2.3, M.brass, 0, 1.15, 0, { to: lamp });
  const shadeM = new T.MeshToonMaterial({ color: 0xf6dfb4, map: tex.linen, gradientMap: ramp, side: T.DoubleSide, emissive: 0xffa040, emissiveIntensity: 0 });
  add(new T.CylinderGeometry(0.26, 0.44, 0.48, 32, 1, true), shadeM, 0, 2.42, 0, { to: lamp, cast: false });
  const bulb = add(new T.SphereGeometry(0.09, 14, 10), new T.MeshBasicMaterial({ color: 0xffe0a0 }), 0, 2.36, 0, { to: lamp, cast: false });

  // ---- shelf, clock, pictures
  box(2.2, 0.07, 0.36, M.oak, 2.98, 2.62, back + 0.2); for (const x of [2.05, 2.98, 3.88]) box(0.06, 0.22, 0.24, M.oak, x, 2.48, back + 0.14);
  // Tucked onto the far left end of the shelf: a silver-gray New World Translation Bible.
  {
    const nwt = new T.Group(); nwt.position.set(1.915, 2.655, back + 0.16); nwt.rotation.set(0, -0.18, 0.03); g.add(nwt);
    const [spC, spX] = canvas(128, 512);
    spX.fillStyle = '#828990'; spX.fillRect(0, 0, 128, 512);
    spX.fillStyle = '#70777e'; spX.fillRect(0, 0, 12, 512); spX.fillRect(116, 0, 12, 512);
    spX.fillStyle = '#e8edf2'; spX.fillRect(20, 88, 88, 3); spX.fillRect(20, 422, 88, 3);
    spX.save(); spX.translate(64, 256); spX.rotate(Math.PI / 2); spX.fillStyle = '#f4f7fa'; spX.textAlign = 'center'; spX.textBaseline = 'middle';
    spX.font = '700 22px sans-serif'; spX.fillText('NEW WORLD TRANSLATION', 0, -14);
    spX.font = '600 14px sans-serif'; spX.fillText('OF THE HOLY SCRIPTURES', 0, 14);
    spX.restore();
    const [cvC, cvX] = canvas(256, 384);
    cvX.fillStyle = '#848b92'; cvX.fillRect(0, 0, 256, 384);
    cvX.strokeStyle = '#717880'; cvX.lineWidth = 6; cvX.strokeRect(10, 10, 236, 364);
    cvX.fillStyle = '#f4f7fa'; cvX.textAlign = 'center'; cvX.textBaseline = 'middle';
    cvX.font = '700 26px sans-serif'; cvX.fillText('NEW WORLD', 128, 120); cvX.fillText('TRANSLATION', 128, 152);
    cvX.font = 'italic 16px serif'; cvX.fillText('of the', 128, 182);
    cvX.font = '700 20px sans-serif'; cvX.fillText('HOLY SCRIPTURES', 128, 212);
    const coverM = mat(0x848b92), silverM = mat(0xe6eaef), spineM = mat(0xffffff, texture(spC)), frontM = mat(0xffffff, texture(cvC));
    // Two soft gray cover boards, rounded spine facing out, gleaming silver-edged page block, and a tiny gray ribbon.
    box(0.009, 0.31, 0.22, coverM, -0.031, 0.155, 0, { to: nwt, rad: 0.003 });
    box(0.009, 0.31, 0.22, coverM, 0.031, 0.155, 0, { to: nwt, rad: 0.003 });
    box(0.071, 0.31, 0.014, coverM, 0, 0.155, 0.105, { to: nwt, rad: 0.005 });
    box(0.053, 0.298, 0.206, silverM, 0, 0.155, -0.002, { to: nwt, rad: 0.002, cast: false });
    add(new T.PlaneGeometry(0.066, 0.302), spineM, 0, 0.155, 0.113, { to: nwt, cast: false });
    add(new T.PlaneGeometry(0.212, 0.302), frontM, -0.0365, 0.155, 0, { to: nwt, r: [0, -Math.PI / 2, 0], cast: false });
    add(new T.PlaneGeometry(0.011, 0.055), mat(0x6c737a, null, { side: T.DoubleSide }), -0.004, 0.014, 0.125, { to: nwt, r: [-1.05, -0.1, 0], cast: false });
  }
  // A second shelf, higher up, for my drawings.
  box(1.76, 0.05, 0.3, M.oak, 3.2, 3.197, back + 0.17); for (const x of [2.6, 3.82]) box(0.05, 0.16, 0.2, M.oak, x, 3.1, back + 0.12);
  const pot = (x, y, z, s, c, to) => { add(new T.LatheGeometry([[0, 0], [0.12, 0], [0.16, 0.2], [0.18, 0.21], [0.18, 0.26], [0.15, 0.26], [0.14, 0.22], [0, 0.22]].map(([a, b]) => new T.Vector2(a, b)), 26), mat(c), x, y, z, { s, to }); };
  const leafG = (() => { const q = new T.PlaneGeometry(0.16, 0.3, 4, 8), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const v = p.getY(i) / 0.3 + 0.5, u = p.getX(i) / 0.08; p.setXYZ(i, u * 0.09 * Math.sin(Math.PI * Math.min(1, v * 0.92 + 0.08)) ** 0.8, v * 0.3, Math.abs(u) * 0.025 - v * v * 0.08); } q.computeVertexNormals(); return q; })();
  const leafD = mat(0x6aa355, null, { side: T.DoubleSide }), leafE = mat(0x4a8a50, null, { side: T.DoubleSide });
  // A trailing plant on a bracket of its own, mounted on the right wall.
  const vine = new T.Group(); vine.position.set(right + 0.66, 2.75, -1.95); vine.rotation.y = -Math.PI / 2; g.add(vine); box(0.46, 0.045, 0.34, M.oak, 0, -0.022, 0, { to: vine }); box(0.05, 0.18, 0.2, M.oak, 0, -0.12, -0.06, { to: vine });
  pot(0, 0, 0, 0.95, 0xd98a5a, vine); for (let i = 0; i < 34; i++) { const a = r() * TAU, k = i / 34, trail = i > 14; add(leafG, i % 2 ? leafD : leafE, (trail ? 0.12 + Math.sin(i * 2) * 0.09 : Math.cos(a) * 0.1), trail ? 0.205 - (k - 0.4) * 1.5 : 0.225 + r() * 0.08, 0.03 + (trail ? 0.12 + r() * 0.05 : Math.sin(a) * 0.09), { r: [trail ? 2.3 + r() * 0.5 : 0.9 * Math.sin(a), trail ? r() * 2 - 1 : a, trail ? r() - 0.5 : 0], s: 0.52 + r() * 0.2, to: vine }); }

  const clock = new T.Group(); clock.position.set(1.93, 3.42, back + 0.05); g.add(clock);
  cyl(0.36, 0.36, 0.09, M.oak, 0, 0, 0, { to: clock, r: [Math.PI / 2, 0, 0], seg: 40 });
  { const [c, x] = canvas(256, 256); x.fillStyle = '#fff6e2'; x.beginPath(); x.arc(128, 128, 126, 0, TAU); x.fill(); x.strokeStyle = '#3a3048'; x.lineCap = 'round'; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; x.lineWidth = i % 3 ? 5 : 10; x.beginPath(); x.moveTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108); x.lineTo(128 + Math.cos(a) * (i % 3 ? 98 : 90), 128 + Math.sin(a) * (i % 3 ? 98 : 90)); x.stroke(); } const f = add(new T.CircleGeometry(0.31, 40), mat(0xffffff, texture(c)), 0, 0, 0.048, { to: clock, cast: false }); f.name = 'face'; }
  const hand = (l, w, m, z) => { const k = new T.Group(); k.position.z = z; clock.add(k); add(new T.BoxGeometry(w, l, 0.008), m, 0, l / 2 - 0.02, 0, { to: k, cast: false }); return k; };
  const hands = { h: hand(0.17, 0.024, M.ink, 0.056), m: hand(0.25, 0.016, M.ink, 0.064), s: hand(0.25, 0.007, M.clay, 0.071) };
  const focusHand = new T.Group(); focusHand.position.z = 0.051; focusHand.visible = false; clock.add(focusHand);
  add(new T.ConeGeometry(0.024, 0.07, 4), M.brass, 0, 0.255, 0, { to: focusHand, cast: false, r: [0, 0, Math.PI], s: [1, 1, 0.25] });
  function setFocusTarget(minutesFromNowOrNull, date = new Date()) {
    if (minutesFromNowOrNull == null || minutesFromNowOrNull <= 0) { focusHand.visible = false; return; }
    const tt = townTime(date), targetMinutes = tt.minute + (tt.second ?? 0) / 60 + minutesFromNowOrNull;
    focusHand.rotation.z = -(targetMinutes / 60) * TAU; focusHand.visible = true;
  }

  // A small painting of the lake, and a portrait of the landlord.
  const pic = (w, h, draw, x, y, z, ry, m = M.dark) => { const [c, k] = canvas(512, Math.round((512 * h) / w)); draw(k, 512, c.height); const p = new T.Group(); p.position.set(x, y, z); p.rotation.y = ry; g.add(p); box(w + 0.13, h + 0.13, 0.05, m, 0, 0, 0, { to: p, rad: 0.015 }); add(new T.PlaneGeometry(w, h), mat(0xffffff, texture(c)), 0, 0, 0.028, { to: p, cast: false }); return p; };
  const lake = (x, W, H) => { const s = x.createLinearGradient(0, 0, 0, H); s.addColorStop(0, '#f6b27a'); s.addColorStop(0.5, '#fbe0a8'); s.addColorStop(0.5, '#5d92a8'); s.addColorStop(1, '#2f5f7c'); x.fillStyle = s; x.fillRect(0, 0, W, H); x.fillStyle = '#7a6a88'; x.beginPath(); x.moveTo(0, H * 0.5); for (let i = 0; i <= 10; i++) x.lineTo((i / 10) * W, H * (0.42 + 0.05 * Math.sin(i * 1.7))); x.lineTo(W, H * 0.5); x.fill(); x.fillStyle = '#fff2cc'; x.beginPath(); x.arc(W * 0.66, H * 0.3, H * 0.09, 0, TAU); x.fill(); strokes(x, W, H, seeded(4), { colors: [0xffe8b8, 0x3a6a88, 0xd88a78], n: 160, len: 50, wide: 7, alpha: 0.2, spread: 0.1, tile: false }); };
  const portrait = (x, W, H) => { x.fillStyle = '#d9a441'; x.fillRect(0, 0, W, H); strokes(x, W, H, seeded(6), { colors: [0xf2c464, 0xb97f34], n: 160, len: 90, wide: 26, alpha: 0.25, spread: 5, tile: false }); const cx = W / 2, cy = H * 0.46, s = W * 0.27; x.fillStyle = '#2a2430'; x.beginPath(); x.ellipse(cx, H * 1.02, s * 1.35, H * 0.4, 0, 0, TAU); x.fill(); x.beginPath(); x.ellipse(cx, cy, s, s * 0.84, 0, 0, TAU); x.fill(); for (const k of [-1, 1]) { x.beginPath(); x.moveTo(cx + k * s * 0.95, cy - s * 0.15); x.lineTo(cx + k * s * 0.82, cy - s * 1.35); x.lineTo(cx + k * s * 0.2, cy - s * 0.7); x.fill(); x.fillStyle = '#e8d34a'; x.beginPath(); x.ellipse(cx + k * s * 0.42, cy, s * 0.22, s * 0.2, 0, 0, TAU); x.fill(); x.fillStyle = '#15101a'; x.beginPath(); x.ellipse(cx + k * s * 0.42, cy, s * 0.07, s * 0.18, 0, 0, TAU); x.fill(); x.fillStyle = '#2a2430'; x.fillRect(cx + k * s * 0.42 - s * 0.3, cy - s * 0.3, s * 0.6, s * 0.2); } x.fillStyle = '#c98494'; x.beginPath(); x.ellipse(cx, cy + s * 0.3, s * 0.07, s * 0.05, 0, 0, TAU); x.fill(); x.fillStyle = '#f3ecdc'; x.beginPath(); x.moveTo(cx - s * 0.7, H * 0.8); x.lineTo(cx, H * 0.88); x.lineTo(cx + s * 0.7, H * 0.8); x.lineTo(cx + s * 0.5, H * 0.97); x.lineTo(cx, H * 0.88); x.lineTo(cx - s * 0.5, H * 0.97); x.fill(); };
  const theoPic = pic(0.62, 0.78, portrait, 3.2, 1.95, back + 0.03, 0, M.brass); pic(0.7, 0.5, lake, left + 0.03, 2.5, 1.75, Math.PI / 2);

  // ---- corner: a monstera, which he considers a jungle
  const corner = new T.Group(); corner.position.set(-3.0, 0, -1.85); g.add(corner);
  pot(0, 0, 0, 2.1, 0xc9683f, corner); cyl(0.29, 0.29, 0.03, M.dark, 0, 0.44, 0, { to: corner, cast: false });
  const split = [monstera(3), monstera(11)].map((c) => mat(0xffffff, texture(c), { side: T.DoubleSide, alphaTest: 0.5 }));
  // One leaf: a painted sheet, folded a little along the rib and drooping at the tip. The stem joins at the notch.
  const bigLeaf = (() => { const q = new T.PlaneGeometry(1, 1, 10, 12), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i) + 0.5 - 0.2; p.setXYZ(i, u, v, Math.abs(u) * 0.24 - Math.max(0, v) ** 2 * 0.42 - Math.abs(u) ** 2 * 0.3); } q.computeVertexNormals(); return q; })();
  let nudge = 0; const stemM = mat(0x5f9450), leaves = [];
  for (const [i, [a, out, h, s, lean]] of [[0.35, 0.62, 1.05, 0.72, 0.95], [1.5, 0.5, 0.86, 0.6, 1.2], [-0.35, 0.66, 1.55, 0.8, 0.75], [0.95, 0.58, 1.72, 0.84, 0.7], [1.9, 0.42, 1.42, 0.66, 0.8], [0.45, 0.4, 2.18, 0.86, 0.5], [1.35, 0.3, 2.42, 0.7, 0.35], [-0.9, 0.36, 2.02, 0.68, 0.6], [2.6, 0.34, 1.95, 0.6, 0.6]].entries()) {
    // `a` is which way it leans: 0 is into the room along x, growing towards the window seat's side, PI/2 is towards you.
    const x = Math.cos(a) * out, z = Math.sin(a) * out, top = new T.Vector3(x, h, z), way = new T.CatmullRomCurve3([new T.Vector3(x * 0.1, 0.4, z * 0.1), new T.Vector3(x * 0.3, h * 0.62, z * 0.3), new T.Vector3(x * 0.72, h * 0.98, z * 0.72), top]);
    const arm = new T.Group(); corner.add(arm); add(new T.TubeGeometry(way, 18, 0.017, 6), stemM, 0, 0, 0, { to: arm });
    const leaf = add(bigLeaf, split[i % 2], x, h, z, { to: arm, s }); leaf.rotation.set(-lean, Math.PI / 2 - a + (i % 2 ? 0.25 : -0.2), Math.PI, 'YXZ'); leaves.push({ arm, i });
  }
  contact(corner.position.x, corner.position.z, 1.6, 1.6, 0.55);
  // Little warm bulbs looped over the big window.
  const lights = [], bulbs = new T.InstancedMesh(new T.SphereGeometry(0.03, 10, 8), new T.MeshBasicMaterial(), 26), bulbC = new T.Color(); g.add(bulbs);
  const light = (x, y, z, i, c) => { bulbs.setMatrixAt(i, new T.Matrix4().makeTranslation(x, y, z)); bulbs.setColorAt(i, bulbC.set(c)); lights.push({ c: new T.Color(c), i }); };
  for (let i = 0; i < 26; i++) { const k = i / 25, x = lerp(-2.1, 1.4, k), sag = Math.abs(Math.sin(k * Math.PI * 3)) * 0.2; light(x, 3.74 - sag, back + 0.3, i, i % 2 ? 0xffc860 : 0xffe9b0); }
  { const pts = Array.from({ length: 76 }, (_, i) => { const k = i / 75; return new T.Vector3(lerp(-2.1, 1.4, k), 3.78 - Math.abs(Math.sin(k * Math.PI * 3)) * 0.2, back + 0.3); }); add(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 150, 0.007, 5), M.ink, 0, 0, 0, { cast: false }); }

  // Somebody small who glows in the dark, somewhere different every day.
  const glow = new T.Group(); g.add(glow);
  { const day = Math.floor(now.valueOf() / 86400000), spots = [[-0.55, 0.69, back + 0.95, 0.15], [-1.05, 0.69, back + 0.92, 0.3], [-2.95, 0.98, 0.86, 0.9], [1.45, 0, -1.3, -0.2], [3.65, 0, 1.02, -0.8]], s = spots[day % spots.length]; glow.position.set(s[0], s[1], s[2]); glow.rotation.y = s[3]; }

  // ---- outside
  const out = new T.Group(); g.add(out);
  const skyU = { top: { value: new T.Color() }, mid: { value: new T.Color() }, low: { value: new T.Color() }, cloud: { value: new T.Color() }, disc: { value: new T.Vector3() }, sunC: { value: new T.Color() }, time: { value: 0 }, night: { value: 0 }, moon: { value: 0 }, phase: { value: 0.5 }, grey: { value: 0 }, flash: { value: 0 } };
  const sky = new T.Mesh(new T.SphereGeometry(70, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: skyU, vertexShader: 'varying vec3 vD; void main(){ vD = (modelMatrix * vec4(position,1.0)).xyz - cameraPosition; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: `
    varying vec3 vD; uniform vec3 top, mid, low, cloud, disc, sunC; uniform float time, night, moon, phase, grey, flash;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
    void main(){
      vec3 d = normalize(vD); float y = asin(clamp(d.y, -1.0, 1.0)) * 57.3; float x = atan(d.x, -d.z) * 57.3;
      vec3 c = mix(low, mid, smoothstep(-1.0, 5.0, y)); c = mix(c, top, smoothstep(4.0, 17.0, y));
      vec3 dd = normalize(disc); float a = acos(clamp(dot(d, dd), -1.0, 1.0)) * 57.3;
      float cl = fbm(vec2(x * 0.16 + time * 0.012, y * 0.42 - 3.0)); float puff = smoothstep(0.50 - 0.5 * grey, 0.66 - 0.36 * grey, cl + 0.05 * sin(x * 0.1));
      float under = smoothstep(0.52, 0.8, fbm(vec2(x * 0.16 + time * 0.012, y * 0.42 - 2.6)));
      if (moon < 0.5) { c += sunC * (0.55 * exp(-a * 0.42) + 0.12 * exp(-a * 0.09)); c = mix(c, vec3(1.6, 1.35, 0.95), smoothstep(1.45, 1.2, a)); }
      else {
        vec2 gp = vec2(x, y) * 3.1; vec2 id = floor(gp); vec2 sp = fract(gp) - 0.5 - (vec2(h(id), h(id + 9.0)) - 0.5) * 0.7; float tw = 0.6 + 0.4 * sin(time * (1.0 + 2.0 * h(id + 3.0)) + h(id) * 20.0);
        c += vec3(1.0, 0.95, 0.8) * step(0.72, h(id + 5.0)) * smoothstep(0.09, 0.02, length(sp)) * tw * night * (1.0 - puff);
        vec2 m = vec2(x - atan(dd.x, -dd.z) * 57.3, y - asin(dd.y) * 57.3) / 1.25; float r2 = length(m);
        if (r2 < 1.0) { float z = sqrt(1.0 - r2 * r2); float an = phase * 6.2832; float lit = smoothstep(-0.05, 0.1, m.x * sin(an) - z * cos(an)); c = mix(c, vec3(1.15, 1.08, 0.88) * (0.86 + 0.14 * n(m * 3.0 + 4.0)), smoothstep(1.0, 0.94, r2) * (0.07 + 0.93 * lit)); }
        c += vec3(0.5, 0.55, 0.8) * 0.16 * exp(-a * 0.4);
      }
      c = mix(c, mix(cloud, low, under * 0.45), puff * mix(mix(0.82, 0.5, night), 0.94, grey)); c += vec3(0.75, 0.8, 1.0) * flash * (0.5 + 0.8 * cl);
      gl_FragColor = vec4(c, 1.0);
    }` }));
  sky.renderOrder = -10; out.add(sky);
  const art = town(), townU = { map: { value: art.map }, glow: { value: art.glow }, tint: { value: new T.Color() }, haze: { value: new T.Color() }, h: { value: 0.2 }, night: { value: 0 }, uTime: { value: 0 } };
  const cards = new T.ShaderMaterial({ uniforms: townU, transparent: true, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: `varying vec2 vU; uniform sampler2D map, glow; uniform vec3 tint, haze; uniform float h, night, uTime; void main(){ vec4 t = texture2D(map, vU); if (t.a < 0.02) discard; vec3 c = mix(t.rgb * tint, haze, h * smoothstep(0.1, 0.75, vU.y)); vec2 cell = floor(vU * vec2(44.0, 22.0)); float ch = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453); float slowWave = 0.5 + 0.5 * sin(uTime * (0.025 + ch * 0.035) + ch * 62.83); float winLit = mix(1.0, smoothstep(0.18, 0.42, slowWave), step(0.68, ch)); float beacon = step(0.62, vU.x) * step(vU.x, 0.67) * step(0.84, vU.y); float beaconPulse = 0.55 + 0.45 * sin(uTime * 1.4); c += texture2D(glow, vU).rgb * night * 1.5 * mix(winLit, beaconPulse, beacon); gl_FragColor = vec4(c, t.a); }` });
  const downtown = new T.Mesh(new T.PlaneGeometry(26, 13), cards); downtown.position.set(-4.6, 0.75, -25); out.add(downtown);
  // Hills, and a pumpjack that never stops nodding.
  const hillM = new T.MeshBasicMaterial({ color: 0xffffff }); { const s = new T.Shape(); s.moveTo(-40, -12); for (let i = 0; i <= 60; i++) { const x = -40 + (i / 60) * 80; s.lineTo(x, 3.1 + Math.sin(x * 0.21) * 0.6 + Math.sin(x * 0.53 + 2) * 0.28); } s.lineTo(40, -12); const k = new T.Mesh(new T.ShapeGeometry(s), hillM); k.position.z = -44; out.add(k); }
  const jackM = new T.MeshBasicMaterial({ color: 0x222233 }), jack = new T.Group(); jack.position.set(6.3, 3.9, -43); out.add(jack);
  const jb = (w, h, x, y, rz, to) => { const k = new T.Mesh(new T.BoxGeometry(w, h, 0.05), jackM); k.position.set(x, y, 0); k.rotation.z = rz; to.add(k); return k; };
  jb(0.09, 1.3, -0.2, 0.3, -0.28, jack); jb(0.09, 1.3, 0.2, 0.3, 0.28, jack); const beam = new T.Group(); beam.position.y = 0.92; jack.add(beam); jb(2.1, 0.11, 0, 0, 0, beam); jb(0.22, 0.6, -1.1, -0.1, 0.12, beam); jb(0.34, 0.34, 0.95, -0.05, 0, beam); jb(0.05, 1.4, -1.1, -0.9, 0, jack);
  const garden = makeGarden(out, back, mat, leafG);
  const { branch, bird } = garden;

  // ---- sun shafts and dust
  const shaftU = { dir: { value: new T.Vector3() }, col: { value: new T.Color() }, amt: { value: 0 }, time: { value: 0 } };
  const shaftM = new T.ShaderMaterial({ uniforms: shaftU, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: `
      attribute vec3 wdir; uniform vec3 dir; varying float vT, vV; varying vec3 vP;
      void main(){ vec3 p = position; vT = uv.x; vV = uv.y; float len = min(p.y / max(dir.y, 0.05), 9.0); p -= dir * len * uv.x; vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`, fragmentShader: `
      varying float vT, vV; varying vec3 vP; uniform vec3 col; uniform float amt, time;
      void main(){ float e = smoothstep(0.0, 0.22, vV) * smoothstep(1.0, 0.8, vV); float w = 0.75 + 0.25 * sin(vP.x * 5.0 + vP.y * 3.0 + time * 0.22); gl_FragColor = vec4(col * amt * e * w * smoothstep(0.0, 0.05, vT) * (1.0 - vT * 0.75), 1.0); }` });
  const shafts = (corner0, across, N) => { const pos = [], uv = [], idx = []; for (let i = 0; i < N; i++) { const u = (i + 0.5) / N; for (const [t, v] of [[0, 0], [0, 1], [1, 0], [1, 1]]) { pos.push(corner0[0] + across[0] * u, corner0[1] + v * across[1], corner0[2] + across[2] * u); uv.push(t, v); } const b = i * 4; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); q.setIndex(idx); const k = new T.Mesh(q, shaftM); k.frustumCulled = false; k.renderOrder = 5; g.add(k); return k; };
  const sb = shafts([bw.x0, bw.y0, back], [bw.x1 - bw.x0, bw.y1 - bw.y0, 0], 56), sl = shafts([left, lw.y0, lw.z0], [0, lw.y1 - lw.y0, lw.z1 - lw.z0], 44);
  const N = 150, dp = new Float32Array(N * 3); for (let i = 0; i < N; i++) dp.set([lerp(-3.4, 3.4, r()), r() * 3.4, lerp(-2.2, 3, r())], i * 3);
  const dustG = new T.BufferGeometry(); dustG.setAttribute('position', new T.BufferAttribute(dp, 3));
  const dustU = { time: { value: 0 }, dir: { value: new T.Vector3() }, col: { value: new T.Color() }, amt: { value: 0 }, px: { value: 1 } };
  const dust = new T.Points(dustG, new T.ShaderMaterial({ uniforms: dustU, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: `uniform float time, px; uniform vec3 dir; varying float vA; void main(){ vec3 p = position; float s = position.x * 7.0; p.x += sin(time * 0.13 + s) * 0.35; p.y = mod(p.y + time * 0.018 + sin(time * 0.2 + s) * 0.12, 3.4); p.z += cos(time * 0.11 + s * 1.3) * 0.35;
      // Only the motes in a beam can be seen.
      float t = (p.z - (${back.toFixed(2)})) / min(dir.z, -0.05); vec3 q = p - dir * t; float b = step(0.05, -dir.z) * step(${bw.x0.toFixed(2)}, q.x) * step(q.x, ${bw.x1.toFixed(2)}) * step(${bw.y0.toFixed(2)}, q.y) * step(q.y, ${bw.y1.toFixed(2)});
      float t2 = (p.x - (${left.toFixed(2)})) / min(dir.x, -0.05); vec3 q2 = p - dir * t2; float b2 = step(0.05, -dir.x) * step(${lw.z0.toFixed(2)}, q2.z) * step(q2.z, ${lw.z1.toFixed(2)}) * step(${lw.y0.toFixed(2)}, q2.y) * step(q2.y, ${lw.y1.toFixed(2)});
      vA = max(b, b2) * (0.5 + 0.5 * sin(time * 0.9 + s * 3.0)); vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = px * (2.0 + fract(s) * 3.0) * 8.0 / -mv.z; }`, fragmentShader: 'varying float vA; uniform vec3 col; uniform float amt; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(col * amt * vA * smoothstep(0.5, 0.0, d), 1.0); }' })); dust.frustumCulled = false; dust.renderOrder = 6; g.add(dust);

  // ---- light
  const sunMap = phone ? 1024 : 2048, lampMap = phone ? 512 : 1024;
  const sun = new T.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.set(sunMap, sunMap); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 6.5, bottom: -6.5, near: 1, far: 34 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2.2; g.add(sun, sun.target); sun.target.position.set(0, 1.2, 1.2);
  const hemi = new T.HemisphereLight(0xffffff, 0x888888, 1); g.add(hemi);
  const lampL = new T.SpotLight(0xffb066, 0, 14, 1.18, 0.75, 1.05); lampL.position.set(3.55, 2.5, -1.75); lampL.target.position.set(0.4, 0, 0.9); lampL.castShadow = true; lampL.shadow.mapSize.set(lampMap, lampMap); lampL.shadow.camera.near = 0.3; lampL.shadow.camera.far = 12; lampL.shadow.bias = -0.0015; lampL.shadow.normalBias = 0.03; lampL.shadow.radius = 2; g.add(lampL, lampL.target);
  const lampP = new T.PointLight(0xffa858, 0, 7, 1.3); lampP.position.set(3.6, 2.7, -1.8); g.add(lampP);
  const cornerP = new T.PointLight(0xffa060, 0, 6, 1.2); cornerP.position.set(-2.3, 1.7, -1.0); g.add(cornerP);
  const bounce = new T.PointLight(0xffb080, 0, 5, 1.4); g.add(bounce);

  let gust = 0, bright = 1;
  /** Lightning: everything at once, for a moment. */
  const flash = (f) => { hemi.intensity = bright * (1 + f * 1.7); skyU.flash.value = f; };
  /** Paints one moment of light onto everything. */
  /** How lit the room is, 0 to 1, for whatever shines in it. */
  let lightLevel = 1;
  function relight(L, beamSpot) {
    lightLevel = clamp(Math.max(L.day, L.lamp * 0.62));
    const c = (u, v, k = 1) => u.setRGB(v[0] * k, v[1] * k, v[2] * k);
    c(sun.color, L.sun); sun.intensity = L.si; sun.position.set(L.dir[0] * 14, 1.2 + L.dir[1] * 14, 1.2 + L.dir[2] * 14);
    c(hemi.color, L.sky); c(hemi.groundColor, L.gnd); hemi.intensity = bright = L.hi * 2.05; skyU.grey.value = L.grey ?? 0;
    lampL.intensity = L.lamp * 30; lampL.castShadow = L.lamp > 0.3; lampP.intensity = L.lamp * 5; shadeM.emissiveIntensity = L.lamp * 1.5; bulb.material.color.setRGB(1 + L.lamp, 0.85 + L.lamp * 0.5, 0.55 + L.lamp * 0.1); cornerP.intensity = 1.2 * L.lamp;
    for (const [k, v] of [['top', L.top], ['mid', L.mid], ['low', L.low], ['cloud', L.cloud]]) c(skyU[k].value, v);
    c(skyU.sunC.value, L.sun); skyU.disc.value.set(...L.disc); skyU.night.value = L.night; skyU.moon.value = L.moon ? 1 : 0; skyU.phase.value = L.phase;
    // The town is lit by the same sky.
    townU.tint.value.setRGB(L.sky[0] * 1.35 + L.sun[0] * L.si * 0.07, L.sky[1] * 1.2 + L.sun[1] * L.si * 0.07, L.sky[2] * 1.2 + L.sun[2] * L.si * 0.07).multiplyScalar(lerp(0.42, 1.05, L.day)); c(townU.haze.value, L.low); townU.h.value = lerp(0.16, 0.42, L.day); townU.night.value = smooth(0.25, 0.8, L.night);
    hillM.color.setRGB(lerp(L.low[0], L.mid[0] * 0.5, 0.5), lerp(L.low[1], L.mid[1] * 0.55, 0.5), lerp(L.low[2], L.mid[2] * 0.75, 0.5)); jackM.color.copy(hillM.color).multiplyScalar(0.45);
    shaftU.dir.value.set(...L.dir); c(shaftU.col.value, L.sun); shaftU.amt.value = L.beam * 0.034; dustU.dir.value.set(...L.dir); c(dustU.col.value, L.sun); dustU.amt.value = L.beam * 4;
    const hasBeam = L.beam > 0.005;
    sb.visible = hasBeam && L.dir[2] < -0.08; sl.visible = hasBeam && L.dir[0] < -0.08; dust.visible = hasBeam;
    c(bounce.color, L.sun); if (beamSpot) bounce.position.set(beamSpot.x, 0.5, beamSpot.z); bounce.intensity = beamSpot ? L.day * 1.6 : 0;
  }

  let bulbDt = 1;
  function update(dt, t, date, wind = 0.3) {
    skyU.time.value = t; shaftU.time.value = t; dustU.time.value = t; townU.uTime.value = t;
    gust = lerp(gust, (0.25 + wind * 0.95) * (0.55 + 0.45 * Math.sin(t * 0.27) * Math.sin(t * 0.11 + 1)), ease(1.2, dt));
    curtainU.uTime.value = t; curtainU.uGust.value = gust;
    beam.rotation.z = Math.sin(t * 0.85) * 0.24;
    branch.rotation.z = Math.sin(t * 0.7) * 0.016 + gust * 0.028; branch.rotation.x = Math.sin(t * 0.53) * 0.02;
    const tt = townTime(date); hands.h.rotation.z = -((tt.hour % 12) + tt.minute / 60) * (TAU / 12); hands.m.rotation.z = -(tt.minute + tt.second / 60) * (TAU / 60); hands.s.rotation.z = -tt.second * (TAU / 60);
    bulbDt += dt;
    if (bulbDt >= 0.05) {
      bulbDt = 0;
      const n = clamp(skyU.night.value * 1.2 + 0.25); for (const l of lights) { const k = (0.55 + 1.5 * n) * (0.8 + 0.2 * Math.sin(t * 1.3 + l.i * 1.7)); bulbs.setColorAt(l.i, bulbC.copy(l.c).multiplyScalar(k)); } bulbs.instanceColor.needsUpdate = true;
    }
    nudge = Math.max(0, nudge - dt * 0.5);
    const leafSway = 0.006 + gust * 0.014;
    for (const l of leaves) {
      l.arm.rotation.z = Math.sin(t * 0.5 + l.i * 1.9) * leafSway + gust * 0.01 + Math.sin(t * 7 + l.i) * nudge * 0.035;
      l.arm.rotation.x = Math.sin(t * 0.43 + l.i * 2.7) * leafSway + Math.sin(t * 6 + l.i * 2) * nudge * 0.03;
    }
    for (const s of smudges) {
      if (s.life <= 0) continue;
      s.life = Math.max(0, s.life - dt);
      if (s.life <= 0) { s.mesh.visible = false; s.mesh.material.opacity = 0; }
      else s.mesh.material.opacity = 0.15 * clamp(s.life / 45, 0, 1);
    }
  }
  // ---- photo album, resting beside the record crate
  const albumBook = new T.Group(); albumBook.position.set(3.12, 0.03, 0.88); albumBook.rotation.y = -0.45; g.add(albumBook);
  box(0.36, 0.055, 0.44, mat(0xffffff, tex.rust), 0, 0, 0, { to: albumBook, rad: 0.01 });
  box(0.33, 0.042, 0.41, M.white, 0.012, 0, 0, { to: albumBook, rad: 0.006 });
  box(0.03, 0.06, 0.44, M.brass, -0.175, 0, 0, { to: albumBook, rad: 0.008 });
  contact(3.12, 0.88, 0.56, 0.62, 0.42);

  fuse(corner, leaves.map((l) => l.arm)); fuse(clock, [...Object.values(hands), focusHand]); fuse(lamp); fuse(ch, [chairSeat]); fuse(g, [corner, clock, lamp, glow, out, ...curtains, notePad, ch, pad, albumBook, ...smudges.map((s) => s.mesh)]);
  return { group: g, plant: corner, rustle: () => { nudge = 1; }, mat, M, add, box, cyl, rbox, blobT, contact, relight, get lightLevel() { return lightLevel; }, flash, update, clock, glow, garden, bird, branch, pour, pad, floor, dustU, sun, lampL, theoPic, notePad, albumBook, writeDreamNote, setFocusTarget, windows: { back: bw, left: lw }, chairSeat, setSeatLoad, seatSink, addSmudge, smudgeCount };
}
