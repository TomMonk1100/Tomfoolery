// The modelling kit. Everything in the game is a list of painted primitives poured into ONE geometry,
// with colour, glow and a little sway per corner. One scene unit is ten of the sim's.
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), S = new T.Vector3();
const boxes = new Map();

/** new Build().box(...).cyl(...).done() gives { body, line } geometries. `wag` makes corners flap: how far, and from what x. */
export class Build {
  parts = [];
  /** Everything added from now on is moved, turned and sized by this first. */
  base = null;
  at(x = 0, y = 0, z = 0, turn = 0, size = 1, turnY = 0) { this.base = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, turnY, turn)), new T.Vector3(size, size, size)); return this; }
  home() { this.base = null; return this; }
  add(geo, { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1], color = '#888888', glow = 0, wag = 0 } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    M.compose(V.set(...at), Q.setFromEuler(E.set(...turn)), S.set(...size));
    if (this.base) M.premultiply(this.base);
    g.applyMatrix4(M);
    const n = g.attributes.position.count, c = new T.Color(color), paint = new Float32Array(n * 4), sway = new Float32Array(n), p = g.attributes.position;
    for (let i = 0; i < n; i++) { paint[i * 4] = c.r; paint[i * 4 + 1] = c.g; paint[i * 4 + 2] = c.b; paint[i * 4 + 3] = glow; sway[i] = wag ? wag * Math.abs(p.getX(i)) : 0; }
    g.setAttribute('paint', new T.BufferAttribute(paint, 4));
    g.setAttribute('wag', new T.BufferAttribute(sway, 1));
    this.parts.push(g);
    return this;
  }
  /** A box with its edges shaved, so light catches them. */
  box(w, h, d, o = {}) {
    const b = Math.min(w, h, d) * (o.bevel ?? 0.16), key = `${w},${h},${d},${b}`;
    let g = boxes.get(key);
    if (!g) {
      const s = new T.Shape(), x = w / 2 - b, y = h / 2 - b;
      s.moveTo(-x, -h / 2).lineTo(x, -h / 2).lineTo(w / 2, -y).lineTo(w / 2, y).lineTo(x, h / 2).lineTo(-x, h / 2).lineTo(-w / 2, y).lineTo(-w / 2, -y);
      g = new T.ExtrudeGeometry(s, { depth: d - b * 2, bevelSize: b * 0.6, bevelThickness: b, bevelSegments: 1, bevelOffset: -b * 0.6 }).translate(0, 0, -(d - b * 2) / 2);
      if (boxes.size < 200) boxes.set(key, g);
    }
    return this.add(g, o);
  }
  /** Twelve triangles, for things far away. */
  slab(w, h, d, o = {}) { return this.add(new T.BoxGeometry(w, h, d), o); }
  cyl(top, bottom, h, o = {}) { return this.add(new T.CylinderGeometry(top, bottom, h, o.sides ?? 14, 1, o.open ?? false), o); }
  /** A disc facing the camera. */
  coin(r, d, o = {}) { const t = o.turn ?? [0, 0, 0]; return this.add(new T.CylinderGeometry(r, r, d, o.sides ?? 20).rotateX(Math.PI / 2), { ...o, turn: t }); }
  ball(r, o = {}) { return this.add(new T.SphereGeometry(r, o.sides ?? 16, o.rings ?? 10, 0, Math.PI * 2, 0, o.arc ?? Math.PI), o); }
  ring(r, tube, o = {}) { return this.add(new T.TorusGeometry(r, tube, o.tubes ?? 6, o.sides ?? 18, o.arc ?? Math.PI * 2), o); }
  gem(r, o = {}) { return this.add(new T.OctahedronGeometry(r, o.more ?? 0), o); }
  /** A flat shape with some depth, from x, y pairs. */
  plate(points, depth, o = {}) {
    const s = new T.Shape(); points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    return this.add(new T.ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2), o);
  }
  gear(r, teeth, depth, o = {}) {
    const pts = []; for (let i = 0; i < teeth * 4; i++) { const a = (i / (teeth * 4)) * Math.PI * 2, d = i % 4 < 2 ? r : r * 0.84; pts.push([Math.cos(a) * d, Math.sin(a) * d]); }
    const s = new T.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    if (o.hole) s.holes.push(new T.Path().absarc(0, 0, r * o.hole, 0, Math.PI * 2, true));
    return this.add(new T.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -depth / 2), o);
  }
  /**
   * A hull along x. Each section is [x, middle y, half depth, up, down]; `round` 2 is an ellipse, more is boxier.
   * The flats stay flat, so the three tones of light read as panels. `belly` paints what faces down.
   */
  loft(sections, { sides = 12, round = 2.4, belly, ...o } = {}) {
    const ring = ([x, y, half, up, down]) => Array.from({ length: sides }, (_, i) => {
      const a = ((i + 0.5) / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / round;
      return [x, y + Math.sign(s) * Math.abs(s) ** e * (s > 0 ? up : down), Math.sign(c) * Math.abs(c) ** e * half];
    });
    const rings = sections.map(ring), skins = [[], []], low = (i) => Number(belly !== undefined && Math.sin(((i + 1) / sides) * Math.PI * 2) < -0.35);
    for (let n = 0; n < rings.length - 1; n++) for (let i = 0; i < sides; i++) { const j = (i + 1) % sides, [a, b, c, d] = [rings[n][i], rings[n + 1][i], rings[n + 1][j], rings[n][j]]; skins[low(i)].push(...a, ...b, ...c, ...a, ...c, ...d); }
    for (const [n, way] of [[0, 1], [rings.length - 1, 0]]) for (let i = 1; i < sides - 1; i++) { const r = rings[n], t = [r[0], r[i], r[i + 1]]; if (!way) t.reverse(); skins[0].push(...t[0], ...t[1], ...t[2]); }
    skins.forEach((list, n) => { if (!list.length) return; const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(list, 3)); g.computeVertexNormals(); this.add(g, { ...o, color: n ? belly : o.color }); g.dispose(); });
    return this;
  }
  /** A pipe through points. */
  pipe(points, r, o = {}) { return this.add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), false, 'catmullrom', o.bend ?? 0.1), (points.length - 1) * (o.steps ?? 6), r, o.sides ?? 7), o); }
  /** `line: false` for what never gets an outline. */
  done(line = true) {
    const body = mergeGeometries(this.parts);
    for (const g of this.parts) g.dispose();
    this.parts = [];
    return { body, line: line ? smoothed(body) : null };
  }
}

/** Same triangles, but neighbours share a normal, so the ink outline has no gaps at hard edges. */
function smoothed(geo) {
  const g = new T.BufferGeometry().setAttribute('position', geo.attributes.position).setAttribute('wag', geo.attributes.wag), p = geo.attributes.position, n = geo.attributes.normal;
  const sum = new Map(), keys = new Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const k = keys[i] = `${Math.round(p.getX(i) * 400)},${Math.round(p.getY(i) * 400)},${Math.round(p.getZ(i) * 400)}`;
    const v = sum.get(k); if (v) { v[0] += n.getX(i); v[1] += n.getY(i); v[2] += n.getZ(i); } else sum.set(k, [n.getX(i), n.getY(i), n.getZ(i)]);
  }
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const v = sum.get(keys[i]), d = Math.hypot(...v) || 1; out[i * 3] = v[0] / d; out[i * 3 + 1] = v[1] / d; out[i * 3 + 2] = v[2] / d; }
  return g.setAttribute('normal', new T.BufferAttribute(out, 3));
}

/** Small repeatable random, so a place looks the same every time. */
export function seeded(seed) { let s = (seed * 48271 + 11) % 2147483647 || 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
