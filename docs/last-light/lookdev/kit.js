// The whole modelling kit: every ship part, building and creature is a list of
// painted primitives poured into ONE geometry with colour and glow per vertex.
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler();

/** new Build().box(...).cyl(...).done() -> { body, line } geometries. Units: 1 = ten sim units. */
export class Build {
  parts = [];
  add(geo, { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1], color = '#888888', glow = 0 } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(M.compose(new T.Vector3(...at), Q.setFromEuler(E.set(...turn)), new T.Vector3(...size)));
    const n = g.attributes.position.count, c = new T.Color(color), paint = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) paint.set([c.r, c.g, c.b, glow], i * 4);
    g.setAttribute('paint', new T.BufferAttribute(paint, 4));
    this.parts.push(g);
    return this;
  }
  /** A box with its edges shaved, so light catches them. */
  box(w, h, d, o = {}) {
    const b = Math.min(w, h, d) * (o.bevel ?? 0.16), s = new T.Shape(), x = w / 2 - b, y = h / 2 - b;
    s.moveTo(-x, -h / 2).lineTo(x, -h / 2).lineTo(w / 2, -y).lineTo(w / 2, y).lineTo(x, h / 2).lineTo(-x, h / 2).lineTo(-w / 2, y).lineTo(-w / 2, -y);
    const g = new T.ExtrudeGeometry(s, { depth: d - b * 2, bevelSize: b * 0.6, bevelThickness: b, bevelSegments: 1, bevelOffset: -b * 0.6 });
    return this.add(g.translate(0, 0, -(d - b * 2) / 2), o);
  }
  cyl(top, bottom, h, o = {}) { return this.add(new T.CylinderGeometry(top, bottom, h, o.sides ?? 14, 1, o.open ?? false), o); }
  ball(r, o = {}) { return this.add(new T.SphereGeometry(r, o.sides ?? 16, o.rings ?? 10, 0, Math.PI * 2, 0, o.arc ?? Math.PI), o); }
  ring(r, tube, o = {}) { return this.add(new T.TorusGeometry(r, tube, 6, o.sides ?? 18, o.arc ?? Math.PI * 2), o); }
  /** A pipe through points, for brass plumbing. */
  pipe(points, r, o = {}) { return this.add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), false, 'catmullrom', 0.1), points.length * 6, r, 7), o); }
  done() {
    const body = mergeGeometries(this.parts);
    return { body, line: smoothed(body) };
  }
}

/** Same triangles, but neighbours share a normal, so the ink outline has no gaps at hard edges. */
function smoothed(geo) {
  const g = new T.BufferGeometry().setAttribute('position', geo.attributes.position), p = geo.attributes.position, n = geo.attributes.normal;
  const sum = new Map(), key = (i) => `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`;
  for (let i = 0; i < p.count; i++) { const v = sum.get(key(i)) ?? sum.set(key(i), new T.Vector3()).get(key(i)); v.add(new T.Vector3().fromBufferAttribute(n, i)); }
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const v = sum.get(key(i)).clone().normalize(); out.set([v.x, v.y, v.z], i * 3); }
  return g.setAttribute('normal', new T.BufferAttribute(out, 3));
}
