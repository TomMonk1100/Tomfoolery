/**
 * Theo's body. There is no model file: he is a pile of soft shapes melted
 * together (a signed distance field), turned into one smooth skin at load.
 * Built standing, facing +z, feet on y = 0.
 */
import * as T from './three.js';

export const BONES = ['hips', 'mid', 'chest', 'neck', 'head', 'earL', 'earR', 'armL', 'armR', 'pawFL', 'pawFR', 'haL', 'haR', 'shinL', 'shinR', 'pawHL', 'pawHR', 't0', 't1', 't2', 't3', 't4', 't5', 't6'];
export const TAIL = 7, TAIL_LEN = 0.115;
/** Where each bone sits while he is being built. L is +x. */
export const BIND = {
  hips: [0, 0.46, -0.32], mid: [0, 0.47, -0.03], chest: [0, 0.5, 0.26], neck: [0, 0.68, 0.38], head: [0, 0.92, 0.46],
  earL: [0.2, 1.1, 0.43], earR: [-0.2, 1.1, 0.43],
  armL: [0.13, 0.4, 0.29], armR: [-0.13, 0.4, 0.29], pawFL: [0.13, 0.07, 0.29], pawFR: [-0.13, 0.07, 0.29],
  haL: [0.15, 0.36, -0.33], haR: [-0.15, 0.36, -0.33], shinL: [0.16, 0.32, -0.37], shinR: [-0.16, 0.32, -0.37], pawHL: [0.16, 0.07, -0.37], pawHR: [-0.16, 0.07, -0.37],
};
for (let i = 0; i < TAIL; i++) BIND['t' + i] = [0, 0.56, -0.5 - i * TAIL_LEN];

const ell = (bone, c, r) => ({ bone, d: (x, y, z) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], e = (z - c[2]) / r[2]; const k = Math.hypot(a, b, e), g = Math.hypot(a / r[0], b / r[1], e / r[2]); return g < 1e-6 ? -Math.min(...r) : (k * (k - 1)) / g; } });
const cap = (bone, a, b, ra, rb) => { const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], n = v[0] ** 2 + v[1] ** 2 + v[2] ** 2; return { bone, d: (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2]; const t = Math.max(0, Math.min(1, (px * v[0] + py * v[1] + pz * v[2]) / n)); return Math.hypot(px - v[0] * t, py - v[1] * t, pz - v[2] * t) - (ra + (rb - ra) * t); } }; };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const both = (f) => [f(1, 'L'), f(-1, 'R')].flat();
const body = [
  ell('hips', [0, 0.45, -0.31], [0.235, 0.235, 0.25]),
  ell('mid', [0, 0.45, -0.03], [0.245, 0.235, 0.36]),
  ell('chest', [0, 0.49, 0.24], [0.215, 0.235, 0.23]),
  cap('neck', [0, 0.56, 0.31], [0, 0.78, 0.42], 0.17, 0.15),
  ...both((s, n) => [
    cap('arm' + n, [0.13 * s, 0.4, 0.28], [0.13 * s, 0.1, 0.29], 0.092, 0.07),
    ell('pawF' + n, [0.13 * s, 0.062, 0.325], [0.088, 0.064, 0.115]),
    ell('ha' + n, [0.14 * s, 0.36, -0.32], [0.125, 0.18, 0.17]),
    cap('shin' + n, [0.16 * s, 0.3, -0.37], [0.16 * s, 0.1, -0.38], 0.085, 0.066),
    ell('pawH' + n, [0.16 * s, 0.062, -0.335], [0.086, 0.064, 0.125]),
  ]),
  ...Array.from({ length: TAIL }, (_, i) => cap('t' + i, [0, 0.56, -0.5 - i * TAIL_LEN], [0, 0.56, -0.5 - (i + 1) * TAIL_LEN], 0.062 - i * 0.0015, 0.0605 - i * 0.0015)),
];

const H = BIND.head;
const skull = [
  ell('head', [0, 0, 0], [0.345, 0.285, 0.275]),
  ...both((s) => [ell('head', [0.17 * s, -0.09, 0.06], [0.175, 0.155, 0.18]), ell('head', [0.052 * s, -0.105, 0.235], [0.074, 0.062, 0.075])]),
  ell('head', [0, -0.15, 0.19], [0.075, 0.055, 0.08]),
  ell('head', [0, -0.02, 0.215], [0.06, 0.075, 0.065]),
];
/** A flat soft triangle with a scoop out of the front. */
const ear = (s) => {
  const a = [0.205 * s, 0.17, -0.03], b = [0.255 * s, 0.435, -0.05];
  const cone = cap('', a, b, 0.128, 0.018), scoop = cap('', [a[0], a[1] + 0.05, 0], [b[0], b[1] - 0.05, 0], 0.085, 0.004);
  return { bone: s > 0 ? 'earL' : 'earR', in: (p) => scoop.d(p[0], p[1], (p[2] - 0.035) * 1.9), d: (x, y, z) => { const q = a[2] + (z - a[2]) * 2.3; const c = cone.d(x, y, q); const i = scoop.d(x, y, (z - 0.035) * 1.9); return Math.max(c, -i) * 0.5; } };
};
const ears = [ear(1), ear(-1)];

function field(prims, k) {
  return (x, y, z) => { let d = prims[0].d(x, y, z); for (let i = 1; i < prims.length; i++) d = smin(d, prims[i].d(x, y, z), k); return d; };
}

/** Naive surface nets: one point per cell the skin passes through. */
function skin(f, lo, hi, h) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 1), [nx, ny, nz] = n, at = (i, j, k) => i + nx * (j + ny * k);
  const v = new Float32Array(nx * ny * nz), filled = new Uint8Array(v.length), id = new Int32Array(v.length).fill(-1), pos = [], idx = [];
  const thr = h * 3.6;
  for (let k = 0; k < nz; k += 2) for (let j = 0; j < ny; j += 2) for (let i = 0; i < nx; i += 2) {
    const o = at(i, j, k);
    v[o] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
    filled[o] = 1;
  }
  for (let k = 0; k + 2 < nz; k += 2) for (let j = 0; j + 2 < ny; j += 2) for (let i = 0; i + 2 < nx; i += 2) {
    const c000 = v[at(i, j, k)], c100 = v[at(i + 2, j, k)], c010 = v[at(i, j + 2, k)], c110 = v[at(i + 2, j + 2, k)];
    const c001 = v[at(i, j, k + 2)], c101 = v[at(i + 2, j, k + 2)], c011 = v[at(i, j + 2, k + 2)], c111 = v[at(i + 2, j + 2, k + 2)];
    const s = c000 < 0;
    const sameSign = (c100 < 0) === s && (c010 < 0) === s && (c110 < 0) === s && (c001 < 0) === s && (c101 < 0) === s && (c011 < 0) === s && (c111 < 0) === s;
    if (sameSign && Math.abs(c000) > thr && Math.abs(c100) > thr && Math.abs(c010) > thr && Math.abs(c110) > thr && Math.abs(c001) > thr && Math.abs(c101) > thr && Math.abs(c011) > thr && Math.abs(c111) > thr) {
      for (let dk = 0; dk < 3; dk++) for (let dj = 0; dj < 3; dj++) for (let di = 0; di < 3; di++) {
        const o = at(i + di, j + dj, k + dk);
        if (!filled[o]) { v[o] = c000; filled[o] = 2; }
      }
    } else {
      for (let dk = 0; dk < 3; dk++) for (let dj = 0; dj < 3; dj++) for (let di = 0; di < 3; di++) {
        const o = at(i + di, j + dj, k + dk);
        if (filled[o] !== 1) { v[o] = f(lo[0] + (i + di) * h, lo[1] + (j + dj) * h, lo[2] + (k + dk) * h); filled[o] = 1; }
      }
    }
  }
  if ((nx - 1) & 1) { const i = nx - 1; for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) { const o = at(i, j, k); if (filled[o] !== 1) { v[o] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h); filled[o] = 1; } } }
  if ((ny - 1) & 1) { const j = ny - 1; for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const o = at(i, j, k); if (filled[o] !== 1) { v[o] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h); filled[o] = 1; } } }
  if ((nz - 1) & 1) { const k = nz - 1; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = at(i, j, k); if (filled[o] !== 1) { v[o] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h); filled[o] = 1; } } }
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o0 = at(i, j, k), s0 = v[o0] < 0;
    if ((v[o0 + 1] < 0) === s0 && (v[o0 + nx] < 0) === s0 && (v[o0 + nx + 1] < 0) === s0 && (v[o0 + nx * ny] < 0) === s0 && (v[o0 + nx * ny + 1] < 0) === s0 && (v[o0 + nx * ny + nx] < 0) === s0 && (v[o0 + nx * ny + nx + 1] < 0) === s0) continue;
    let sx = 0, sy = 0, sz = 0, c = 0;
    const edge = (a, b, ax) => { const p = v[at(i + a[0], j + a[1], k + a[2])], q = v[at(i + b[0], j + b[1], k + b[2])]; if (p < 0 === q < 0) return; const t = p / (p - q), e = [a[0], a[1], a[2]]; e[ax] += t; sx += e[0]; sy += e[1]; sz += e[2]; c++; };
    for (let ax = 0; ax < 3; ax++) for (let u = 0; u < 2; u++) for (let w = 0; w < 2; w++) { const a = [0, 0, 0]; a[(ax + 1) % 3] = u; a[(ax + 2) % 3] = w; const b = a.slice(); b[ax] = 1; edge(a, b, ax); }
    if (c) { id[o0] = pos.length / 3; pos.push(lo[0] + (i + sx / c) * h, lo[1] + (j + sy / c) * h, lo[2] + (k + sz / c) * h); }
  }
  const step = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = at(i, j, k), a = v[o] < 0;
    for (let ax = 0; ax < 3; ax++) {
      if (a === v[o + step[ax]] < 0) continue;
      const u = step[(ax + 1) % 3], w = step[(ax + 2) % 3], q = [id[o], id[o - u], id[o - u - w], id[o - w]];
      if (a) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  }
  const e = 0.004, nor = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) for (let pass = 0; pass < 3; pass++) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
    const g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], l = Math.hypot(...g) || 1;
    for (let q = 0; q < 3; q++) nor[i + q] = g[q] / l;
    if (pass < 2) { const d = Math.max(-h * 0.5, Math.min(h * 0.5, f(x, y, z))); for (let q = 0; q < 3; q++) pos[i + q] -= (g[q] / l) * d; }
  }
  return { pos, nor, idx };
}

const FUR = { hips: 0.075, mid: 0.075, chest: 0.08, neck: 0.06, head: 0.05, earL: 0.022, earR: 0.022, arm: 0.036, paw: 0.02, ha: 0.066, shin: 0.036 };
const furOf = (b) => (b[0] === 't' ? 0.066 : FUR[b] ?? FUR[b.replace(/[FH]?[LR]$/, '')]);
const prepPrims = (prims) => {
  for (let i = 0; i < prims.length; i++) {
    const q = prims[i];
    if (q.boneIndex === undefined) { q.boneIndex = BONES.indexOf(q.bone); q.furLen = furOf(q.bone); }
  }
  return prims;
};
prepPrims(body);

/** Where the collar sits: the middle of the neck, the way the neck points, and half the strap's width. */
const COLLAR = { at: [0, 0.585, 0.33], up: [0, 0.822, 0.57], half: 0.027 };
const alongNeck = (p) => (p[0] - COLLAR.at[0]) * COLLAR.up[0] + (p[1] - COLLAR.at[1]) * COLLAR.up[1] + (p[2] - COLLAR.at[2]) * COLLAR.up[2];

const nearDist = new Float64Array(32), nearIdx = new Int32Array(32);
const boneW = new Float64Array(BONES.length), seenB = new Int32Array(BONES.length);
const topB = new Int32Array(4), topW = new Float64Array(4);

function nearest(prims, x, y, z) {
  const n = prims.length;
  for (let i = 0; i < n; i++) {
    const d = prims[i].d(x, y, z);
    let j = i;
    while (j > 0 && nearDist[j - 1] > d) {
      nearDist[j] = nearDist[j - 1];
      nearIdx[j] = nearIdx[j - 1];
      j--;
    }
    nearDist[j] = d;
    nearIdx[j] = i;
  }
  return n;
}

/** Which bones pull on a point, and how hard. The skin and the collar share this, so they move as one. */
function pull(prims, n, soft) {
  const d0 = nearDist[0];
  let seen = 0, fl = 0, tot = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.exp(-(nearDist[i] - d0) / soft);
    if (w < 0.01) break;
    const q = prims[nearIdx[i]], b = q.boneIndex;
    if (boneW[b] === 0) seenB[seen++] = b;
    boneW[b] += w;
    fl += w * q.furLen;
    tot += w;
  }
  topB.fill(0); topW.fill(0);
  let k = 0;
  for (let i = 0; i < seen; i++) {
    const b = seenB[i], w = boneW[b];
    boneW[b] = 0;
    if (k < 4 || w > topW[3]) {
      let j = k < 4 ? k++ : 3;
      while (j > 0 && topW[j - 1] < w) {
        topW[j] = topW[j - 1];
        topB[j] = topB[j - 1];
        j--;
      }
      topW[j] = w;
      topB[j] = b;
    }
  }
  const s = topW[0] + topW[1] + topW[2] + topW[3];
  for (let i = 0; i < 4; i++) topW[i] /= s;
  return fl / tot;
}

/** A strap cut to fit: laid on the skin all the way round, and skinned with the same bones, so it can't slide through him. */
export function buildCollar() {
  const N = 72, f = field(body, 0.09), up = new T.Vector3(...COLLAR.up).normalize(), front = new T.Vector3(1, 0, 0).cross(up).normalize(), side = new T.Vector3(1, 0, 0), c = new T.Vector3(...COLLAR.at), d = new T.Vector3(), p = new T.Vector3();
  const radius = (h, a) => { d.copy(front).multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)); let r = 0.05; for (let i = 0; i < 40; i++) { p.copy(c).addScaledVector(up, h).addScaledVector(d, r); const v = f(p.x, p.y, p.z); if (Math.abs(v) < 5e-4) break; r -= v * 0.8; } return r; };
  // Round the strap: out from the skin, and up from its middle. Corners are softened.
  const H = COLLAR.half, prof = [[0.002, -H], [0.011, -H], [0.0175, -H * 0.75], [0.0205, 0], [0.0175, H * 0.75], [0.011, H], [0.002, H]], pos = [], uv = [], si = [], sw = [], idx = [];
  let mid = null;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2, r = (radius(-H, a) + radius(0, a) + radius(H, a)) / 3, tilt = (radius(H, a) - radius(-H, a)) / (2 * H);
    prof.forEach(([o, h], j) => {
      radius(0, a); p.copy(c).addScaledVector(up, h).addScaledVector(d, r + tilt * h + o); pos.push(p.x, p.y, p.z); uv.push((i / N) * 22, j / (prof.length - 1));
      pull(body, nearest(body, p.x, p.y, p.z), 0.055);
      for (let b = 0; b < 4; b++) { si.push(topB[b]); sw.push(topW[b]); }
      if (!i && j === 3) mid = p.clone();
      if (i < N && j < prof.length - 1) { const q = i * prof.length + j, n = q + prof.length; idx.push(q, n, q + 1, q + 1, n, n + 1); }
    });
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(sw, 4)); g.setIndex(idx); g.computeVertexNormals();
  g.boundingSphere = new T.Sphere(new T.Vector3(0, 0.6, 0), 3);
  pull(body, nearest(body, mid.x, mid.y, mid.z), 0.055);
  return { geo: g, front: mid, pull: [0, 1, 2, 3].map((b) => [topB[b], topW[b]]), out: front };
}

export const FACE = { eye: [0.142, 0.012, 0.238], nose: [0, -0.052, 0.298] };

export function buildTheo(detail = 1) {
  const pos = [], nor = [], idx = [], si = [], sw = [], fur = [], comb = [], tint = [], lid = [];
  const add = (prims, m, soft, off, extra) => {
    const base = pos.length / 3, p = [0, 0, 0], n = [0, 0, 0];
    for (let i = 0; i < m.pos.length; i += 3) {
      p[0] = m.pos[i]; p[1] = m.pos[i + 1]; p[2] = m.pos[i + 2];
      n[0] = m.nor[i]; n[1] = m.nor[i + 1]; n[2] = m.nor[i + 2];
      const nNear = nearest(prims, p[0], p[1], p[2]);
      const furLen = pull(prims, nNear, soft);
      for (let b = 0; b < 4; b++) { si.push(topB[b]); sw.push(topW[b]); }
      pos.push(p[0] + off[0], p[1] + off[1], p[2] + off[2]); nor.push(n[0], n[1], n[2]);
      const e = extra(p, n, prims[nearIdx[0]].bone);
      fur.push(furLen * (e.fur ?? 1)); tint.push(e.tint ?? 0); comb.push(e.comb[0], e.comb[1], e.comb[2]);
      if (e.lid) lid.push(e.lid[0], e.lid[1]); else lid.push(0, 0);
    }
    for (const q of m.idx) idx.push(q + base);
  };
  const h = 0.024 / detail;
  add(body, skin(field(body, 0.09), [-0.36, -0.04, -1.42], [0.36, 1.02, 0.62], h), 0.055, [0, 0, 0], (p, n, b) => {
    const leg = /arm|shin|paw/.test(b);
    // Toe beans.
    // A bib, breeches and a soft stomach.
    const bib = b === 'neck' || b === 'chest' ? Math.max(0, n[2]) * Math.max(0, 1 - Math.abs(p[1] - 0.52) / 0.24) : 0, seat = b.startsWith('ha') ? Math.max(0, -n[2]) : 0, under = b === 'mid' ? Math.max(0, -n[1]) : 0, wisp = b[0] === 't' && b[1] >= '0' && b[1] <= '9' ? +b[1] * 0.035 : 0;
    // Flat under the collar, and lying over its edges.
    const along = alongNeck(p), strap = b === 'neck' || b === 'chest' || b === 'mid' ? Math.max(smooth(0.024, 0.12, along), smooth(-0.026, -0.058, along), smooth(0.3, 0.42, Math.hypot(p[0], p[1] - 0.6, p[2] - 0.33))) : 1, bell = 0.3 + 0.7 * smooth(0.05, 0.13, Math.hypot(p[0], p[1] - 0.435, p[2] - 0.46));
    return { comb: leg ? [0, -0.8, 0.1] : bib > 0.1 ? [p[0] * 0.8, -0.95, 0.12] : [0, -0.25, -0.9], fur: leg && n[1] < -0.6 && p[1] < 0.05 ? 0.1 : (1 + bib * 0.75 + seat * 0.35 + under * 0.3 + wisp) * strap * bell, tint: leg && n[1] < -0.35 && p[1] < 0.05 ? 1 : 0 };
  });
  const headAll = prepPrims([...skull, ...ears]), sk = field(skull, 0.075);
  const hf = (x, y, z) => smin(sk(x, y, z), Math.min(ears[0].d(x, y, z), ears[1].d(x, y, z)), 0.045);
  const hm = skin(hf, [-0.42, -0.34, -0.36], [0.42, 0.56, 0.4], h * 0.84);
  add(headAll, hm, 0.03, H, (p, n, b) => {
    const eye = Math.min(Math.hypot(p[0] - FACE.eye[0], p[1] - FACE.eye[1], (p[2] - FACE.eye[2]) * 0.6), Math.hypot(p[0] + FACE.eye[0], p[1] - FACE.eye[1], (p[2] - FACE.eye[2]) * 0.6));
    const nose = Math.hypot(p[0], p[1] - FACE.nose[1], p[2] - FACE.nose[2]), mouth = Math.hypot(p[0], (p[1] + 0.145) * 0.85, p[2] - 0.27);
    const s = smooth;
    const face = s(0.08, 0.17, eye) * Math.max(0.15 * s(0.028, 0.05, nose), s(0.03, 0.14, nose) * (0.12 + 0.88 * s(0.055, 0.17, mouth)));
    const inner = n[2] > 0.1 && p[1] > 0.2 && Math.min(ears[0].in(p), ears[1].in(p)) < 0.028 ? 1 : 0;
    const out = [p[0], p[1] + 0.03, (p[2] - 0.32) * 0.7], l = Math.hypot(...out) || 1;
    // Cheeks: longest low on the sides, combed out and down.
    const cheek = s(0.17, 0.33, Math.abs(p[0])) * s(0.12, -0.08, p[1]) * s(0.22, 0.02, p[2]), side = Math.sign(p[0]);
    // Ear fluff grows from the inner edge, across the opening.
    // The pink stops short of the skull, which stays put when an ear folds back.
    const root = inner && s(0.012, 0.05, sk(...p));
    if (root > 0) return { fur: 0.35 + 1.5 * s(0.4, 0.2, p[1]) * s(0.24, 0.17, Math.abs(p[0])), tint: root, comb: [side * 0.7, 0.7, 0.25] };
    // Eyelids: fur that only grows in as an eye shuts. How much, and how far down the eye it is.
    const lid = [s(0.125, 0.085, eye), (p[1] - FACE.eye[1]) / 0.1];
    return { fur: face * (1 + cheek * 0.95), tint: 0, lid, comb: b.startsWith('ear') ? [0, 0.8, 0] : out.map((v, i) => (v / l) * 0.9 * (1 - cheek) + [side * 0.75, -0.8, -0.15][i] * cheek) };
  });
  const g = new T.BufferGeometry();
  const f = (n, a, s) => g.setAttribute(n, new T.Float32BufferAttribute(a, s));
  f('position', pos, 3); f('normal', nor, 3); f('skinWeight', sw, 4); f('aFur', fur, 1); f('aComb', comb, 3); f('aTint', tint, 1); f('aLid', lid, 2);
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4));
  g.setIndex(idx);
  g.boundingSphere = new T.Sphere(new T.Vector3(0, 0.6, 0), 3);
  return g;
}
