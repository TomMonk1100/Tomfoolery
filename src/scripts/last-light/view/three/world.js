// The three places, built once for each flight from its own ground. Real depth does the parallax.
import * as T from 'three';
import { Build, seeded } from './kit.js';
import { ACTS, INK, beamMaterial, inkMaterial, outlineMaterial, rockMaterial, shared, SAFE } from './look.js';
import { groundAt } from '../../sim/ground';

const TAU = Math.PI * 2, NEON = [INK.cyan, INK.magenta, INK.acid, INK.ember], WARM = '#FFC36B';
const pick = (r, list) => list[Math.floor(r() * list.length)];

/** Windows on a grid, some dark: a building someone lived in. */
function windows(b, r, x, lo, hi, w, z, { cols = 3, color = WARM, glow = 0.03, on = 0.14, size = 1 } = {}) {
  const step = (w * 0.84) / cols, high = step * 1.35, rows = Math.min(11, Math.floor((hi - lo) / high));
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) if (r() < on) b.slab(step * 0.5 * size, high * 0.42 * size, 0.12, { at: [x + (j - (cols - 1) / 2) * step, hi - (i + 0.8) * high, z], color, glow: glow * (0.5 + r() * 0.8) });
}
/** A sign in an alphabet nobody reads any more. */
function sign(b, r, x, y, z, s, n, color, tall = true) {
  const u = s * 0.34;
  b.slab(tall ? s * 1.3 : n * s * 1.2 + s * 0.2, tall ? n * s * 1.2 + s * 0.2 : s * 1.3, 0.3, { at: [x, y, z], color: '#160A28' });
  for (let i = 0; i < n; i++) {
    const cx = tall ? x : x + (i - (n - 1) / 2) * s * 1.2, cy = tall ? y - (i - (n - 1) / 2) * s * 1.2 : y;
    for (let k = 0; k < 4; k++) { const flat = r() > 0.5, a = Math.floor(r() * 3) - 1, e = Math.floor(r() * 2) - 0.5; b.slab(flat ? u * 1.5 : s * 0.1, flat ? s * 0.1 : u * 1.5, 0.2, { at: [cx + (flat ? e : a) * u, cy + (flat ? a : e) * u, z + 0.22], color, glow: 0.3 }); }
  }
}

// Each takes: the build, a random, x, where the land is, how high it may go, a size and a depth.
const RUST = {
  tower(b, r, x, lo, hi, k, z) {
    const w = (2.6 + r() * 2.4) * k, mid = lo + (hi - lo) * (0.55 + r() * 0.25);
    b.slab(w, mid - lo + 30, w, { at: [x, (mid + lo - 30) / 2, z], color: '#3A2468' }).slab(w * 0.66, hi - mid, w * 0.66, { at: [x - w * 0.1, (hi + mid) / 2, z], color: '#452A72' }).slab(w * 1.08, 0.35 * k, w * 1.08, { at: [x, mid, z], color: INK.copper });
    windows(b, r, x, lo, mid - 0.6 * k, w, z + w / 2 + 0.05, { cols: 4 });
    if (r() > 0.8) sign(b, r, x + w * 0.62, mid - 2.4 * k, z + w * 0.5, 0.95 * k, 3 + Math.floor(r() * 2), pick(r, NEON));
    b.slab(0.12 * k, 2.4 * k, 0.12 * k, { at: [x, hi + 1.2 * k, z], color: INK.iron }).slab(0.3 * k, 0.3 * k, 0.3 * k, { at: [x, hi + 2.4 * k, z], color: INK.magenta, glow: 0.9 });
  },
  chimney(b, r, x, lo, hi, k, z) {
    for (const [dx, h] of [[0, 1], [1.7 * k, 0.8]]) {
      const top = lo + (hi - lo) * h;
      b.cyl(0.5 * k, 0.85 * k, top - lo + 30, { at: [x + dx, (top + lo - 30) / 2, z], color: '#5A2C4E', sides: 9 }).cyl(0.68 * k, 0.68 * k, 0.5 * k, { at: [x + dx, top, z], color: INK.copper, sides: 9 }).cyl(0.42 * k, 0.42 * k, 0.1, { at: [x + dx, top + 0.3 * k, z], color: INK.ember, glow: 0.8, sides: 9 });
      for (let i = 1; i < 4; i++) b.cyl(0.72 * k, 0.72 * k, 0.22 * k, { at: [x + dx, top - i * 2.1 * k, z], color: i % 2 ? '#8A4052' : INK.copper, sides: 9 });
    }
  },
  crane(b, r, x, lo, hi, k, z) {
    const s = r() > 0.5 ? 1 : -1, c = '#C2703A', d = 0.18 * k, w = 0.75 * k;
    for (const e of [-1, 1]) b.slab(d, hi - lo + 30, d, { at: [x + e * w, (hi + lo - 30) / 2, z], color: c });
    for (let y = lo, i = 0; y < hi - 1; y += w * 2, i++) b.slab(d * 0.7, w * 2.8, d * 0.7, { at: [x, y + w, z], turn: [0, 0, i % 2 ? 0.78 : -0.78], color: INK.copper });
    b.slab(1.9 * k, 1.5 * k, 1.5 * k, { at: [x + s * 0.3 * k, hi + 0.5 * k, z], color: '#7A3A46' }).slab(0.9 * k, 0.5 * k, 0.1, { at: [x + s * 0.5 * k, hi + 0.6 * k, z + 0.8 * k], color: WARM, glow: 0.5 });
    b.slab(11 * k, 0.5 * k, 0.5 * k, { at: [x + s * 3.6 * k, hi + 1.6 * k, z], turn: [0, 0, s * 0.06], color: c }).slab(0.1 * k, 3.4 * k, 0.1 * k, { at: [x, hi + 3 * k, z], color: c });
    for (const e of [2.6, 7.4]) b.pipe([[x, hi + 4.5 * k, z], [x + s * e * k, hi + 1.9 * k, z]], 0.05 * k, { color: INK.iron, sides: 3, steps: 1 });
    const hx = x + s * 7.6 * k, len = (2 + r() * 4) * k; b.slab(0.07 * k, len, 0.07 * k, { at: [hx, hi + 1.8 * k - len / 2, z], color: INK.iron }).coin(0.8 * k, 0.5 * k, { at: [hx, hi + 1.2 * k - len, z], color: '#7A3A46', sides: 10 });
    b.slab(0.3 * k, 0.3 * k, 0.3 * k, { at: [x + s * 9 * k, hi + 2.3 * k, z], color: INK.magenta, glow: 0.9 });
  },
  /** A sun nobody finished, in the cradle it was being built in. */
  cradle(b, r, x, lo, hi, k, z) {
    const R = 4.2 * k, cy = Math.min(hi - R * 0.6, lo + R * 1.7);
    b.ball(R, { at: [x, cy, z], color: '#7A2F3A', sides: 18, rings: 10 });
    for (let i = 0; i < 5; i++) b.ring(R * 1.01, 0.12 * k, { at: [x, cy, z], turn: [0, (i / 5) * Math.PI, 0], color: i % 2 ? INK.ember : INK.brass, glow: i % 2 ? 0.1 : 0, sides: 30, tubes: 4 });
    for (let i = 0; i < 3; i++) { const a = -0.5 + i * 0.9; b.slab(1.5 * k, 1.1 * k, 0.2, { at: [x + Math.cos(a) * R * 0.5, cy + Math.sin(a) * R * 0.45, z + R * 0.84], turn: [-Math.sin(a) * 0.5, Math.cos(a) * 0.5, 0], color: INK.ember, glow: 0.12 }); }
    b.ring(R * 1.3, 0.34 * k, { at: [x, cy, z], turn: [0, 0, Math.PI], color: INK.copper, arc: Math.PI, sides: 24 });
    for (const s of [-1, 1]) b.slab(0.8 * k, cy - lo + 30, 0.8 * k, { at: [x + s * R * 1.3, (cy + lo - 30) / 2, z], color: '#7A3A46' }).slab(1.5 * k, 0.7 * k, 1.5 * k, { at: [x + s * R * 1.3, cy, z], color: INK.brass });
  },
  works(b, r, x, lo, hi, k, z) {
    const w = 8 * k, top = lo + (hi - lo) * 0.42;
    b.slab(w, top - lo + 30, 3 * k, { at: [x, (top + lo - 30) / 2, z], color: '#34205E' });
    for (let i = 0; i < 4; i++) { const u = x - w / 2 + i * 2 * k; b.plate([[u, top], [u + 2 * k, top], [u + 2 * k, top + 1.5 * k]], 3 * k, { at: [0, 0, z], color: '#5A2C5E' }).slab(0.1, 1.1 * k, 2.4 * k, { at: [u + 1.99 * k, top + 0.7 * k, z + 0.5 * k], color: WARM, glow: 0.4 }); }
    windows(b, r, x, lo, top - 0.2, w, z + 1.55 * k, { cols: 7, on: 0.42, color: INK.ember, glow: 0.35 });
    b.cyl(1.3 * k, 1.3 * k, 2.6 * k, { at: [x + w * 0.62, top - 1.2 * k, z + k], color: '#8A4A3A', sides: 12 }).ball(1.3 * k, { at: [x + w * 0.62, top + 0.1 * k, z + k], color: INK.brass, arc: Math.PI / 2, sides: 12, rings: 5 });
  },
};
const DROWNED = {
  /** It fell up: these hang from wherever up is now. */
  hanging(b, r, x, lo, hi, k, z, sky) {
    const w = (2.4 + r() * 2.2) * k, tip = hi + (sky - hi) * (0.1 + r() * 0.35), step = (sky - tip) * 0.42;
    b.slab(w, sky - tip + 30, w, { at: [x, (sky + tip + 30) / 2, z], color: '#12384F' }).slab(w * 0.68, step * 0.5, w * 0.68, { at: [x, tip - step * 0.2, z], color: '#1A4A5E' }).slab(w * 1.1, 0.3 * k, w * 1.1, { at: [x, tip, z], color: '#C26A8E' });
    b.cyl(0.3 * k, 0, 3 * k, { at: [x, tip - step * 0.45 - 1.5 * k, z], color: INK.copper, sides: 6 }).slab(0.3 * k, 0.3 * k, 0.3 * k, { at: [x, tip - step * 0.45 - 3 * k, z], color: INK.cyan, glow: 1 });
    windows(b, r, x, tip + 0.6 * k, Math.min(sky, tip + 22 * k), w, z + w / 2 + 0.05, { cols: 4, color: pick(r, ['#FF9BC8', '#FFD08A', '#7DF5E6']), glow: 0.28 });
    if (r() > 0.78) sign(b, r, x - w * 0.64, tip + 3.4 * k, z + w * 0.5, k, 4, pick(r, [INK.cyan, '#FF5BA5']));
  },
  tower(b, r, x, lo, hi, k, z) {
    const w = (2.8 + r() * 2) * k, a = (r() - 0.5) * 0.22;
    b.slab(w, hi - lo + 30, w, { at: [x, (hi + lo - 30) / 2, z], turn: [0, 0, a], color: '#164058' }).ball(w * 0.62, { at: [x - Math.sin(a) * (hi - lo) * 0.62, hi, z], color: '#2A7A80', arc: Math.PI / 2, sides: 10, rings: 5 });
    windows(b, r, x - Math.sin(a) * (hi - lo) * 0.3, lo + (hi - lo) * 0.3, hi - 1.2 * k, w * 0.8, z + w / 2 + 0.25, { cols: 3, color: '#FF9BC8' });
  },
  tram(b, r, x, lo, hi, k, z) {
    const y = lo + (hi - lo) * (0.35 + r() * 0.4), L = 15 * k, pts = []; for (let i = 0; i <= 6; i++) pts.push([x + (i / 6 - 0.5) * L * 2, y + Math.sin(i * 1.3 + x) * 1.7 * k, z]);
    for (const dz of [0, 0.8 * k]) b.pipe(pts.map((p) => [p[0], p[1], p[2] + dz]), 0.13 * k, { color: '#C26A8E', sides: 4, steps: 3 });
    const [cx, cy] = pts[3], t = Math.atan2(pts[4][1] - pts[2][1], pts[4][0] - pts[2][0]);
    b.at(cx, cy, z + 0.4 * k, t).slab(5.4 * k, 1.9 * k, 1.4 * k, { at: [0, 1.2 * k, 0], color: '#B34A5E' }).slab(5.6 * k, 0.3 * k, 1.6 * k, { at: [0, 2.25 * k, 0], color: INK.brass });
    for (let i = 0; i < 5; i++) b.slab(0.7 * k, 0.8 * k, 0.1, { at: [(i - 2) * k, 1.45 * k, 0.75 * k], color: '#FFE2A8', glow: 0.5 });
    b.home(); for (const i of [1, 5]) b.slab(0.3 * k, pts[i][1] - lo + 30, 0.3 * k, { at: [pts[i][0], (pts[i][1] + lo - 30) / 2, z], color: '#1C4A5C' });
  },
  /** Glass houses, still growing something. */
  dome(b, r, x, lo, hi, k, z) {
    const R = (3 + r() * 1.4) * k, y = lo + (hi - lo) * 0.12;
    b.ball(R, { at: [x, y, z], color: '#1E6A70', arc: Math.PI / 2, sides: 14, rings: 6 }).slab(R * 2.1, 30, R, { at: [x, y - 15, z], color: '#123A50' });
    for (let i = 0; i < 4; i++) b.ring(R * 1.01, 0.1 * k, { at: [x, y, z], turn: [0, (i / 4) * Math.PI, 0], color: '#7DF5E6', glow: 0.3, arc: Math.PI, sides: 16, tubes: 4 });
    for (let i = 0; i < 3; i++) b.ball(R * 0.24, { at: [x + (i - 1) * R * 0.5, y + R * 0.3, z + R * 0.72], color: i % 2 ? '#FF7AB5' : '#8CF0A0', glow: 0.3, sides: 7, rings: 5 });
  },
  /** Something that moved in since. */
  jelly(b, r, x, lo, hi, k, z) {
    const y = lo + (hi - lo) * (0.7 + r() * 0.9), R = (1.1 + r()) * k;
    b.ball(R, { at: [x, y, z], color: '#FF7AB5', glow: 0.18, arc: Math.PI / 2, sides: 12, rings: 5 }).ring(R, 0.1 * k, { at: [x, y, z], turn: [Math.PI / 2, 0, 0], color: '#FFC2DC', glow: 0.5, sides: 14, tubes: 4 });
    for (let i = 0; i < 5; i++) { const u = (i - 2) * R * 0.38; b.pipe([[x + u, y, z], [x + u + 0.3 * k, y - R * 1.3, z], [x + u - 0.2 * k, y - R * (2 + r()), z]], 0.05 * k, { color: '#FF9BC8', glow: 0.25, sides: 3, steps: 3 }); }
  },
};
const EDGE = {
  shard(b, r, x, lo, hi, k, z) {
    for (let i = 0; i < 3; i++) { const h = (hi - lo) * (0.55 + r() * 0.5), w = (0.9 + r()) * k; b.gem(1, { at: [x + (i - 1) * 2.2 * k, lo + h * 0.3, z - i], size: [w, h * 0.72, w], turn: [0, r() * 2, (r() - 0.5) * 0.5], color: i === 1 ? '#3E3540' : '#2C2632' }); }
  },
  gear(b, r, x, lo, hi, k, z) {
    const R = (3.4 + r() * 3) * k, y = lo + (hi - lo) * (0.25 + r() * 0.4);
    b.gear(R, 16, 0.9 * k, { at: [x, y, z], turn: [0, (r() - 0.5) * 0.7, r()], hole: 0.58, color: '#8A6238' }).ring(R * 0.3, 0.2 * k, { at: [x, y, z], color: INK.ember, glow: 0.45, sides: 16 });
    for (let i = 0; i < 3; i++) b.slab(R * 1.2, 0.5 * k, 0.5 * k, { at: [x, y, z], turn: [0, 0, r() + (i * Math.PI) / 3], color: '#6A4A34' });
  },
  /** One of the clock's own numbers, where it landed. */
  face(b, r, x, lo, hi, k, z) {
    const R = (4 + r() * 2) * k, y = lo + (hi - lo) * 0.45, t = (r() - 0.5) * 0.5;
    b.at(x, y, z, t, 1, (r() - 0.5) * 0.8).coin(R, 0.8 * k, { color: '#4A3F46', sides: 28 }).ring(R, 0.36 * k, { color: '#A8875A', sides: 30 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; b.slab(0.24 * k, (i % 3 ? 0.7 : 1.3) * k, 0.2, { at: [Math.sin(a) * R * 0.8, Math.cos(a) * R * 0.8, 0.5 * k], turn: [0, 0, -a], color: INK.bone, glow: i % 3 ? 0 : 0.2 }); }
    b.slab(0.34 * k, R * 0.72, 0.2, { at: [R * 0.14, R * 0.25, 0.6 * k], turn: [0, 0, -0.5], color: INK.ember, glow: 0.6 }).slab(0.34 * k, R * 0.5, 0.2, { at: [-R * 0.2, 0.05, 0.6 * k], turn: [0, 0, 1.4], color: INK.ember, glow: 0.6 }).home();
  },
  bridge(b, r, x, lo, hi, k, z) {
    const y = lo + (hi - lo) * 0.5;
    for (let i = 0; i < 3; i++) { const u = x + (i - 1) * 6 * k; b.slab(1.1 * k, y - lo + 30, 1.4 * k, { at: [u, (y + lo - 30) / 2, z], color: '#3A323A' }).ring(2.5 * k, 0.45 * k, { at: [u + 3 * k, y - 2.5 * k, z], color: '#4A3F42', arc: i < 2 ? Math.PI : 1.1, turn: i < 2 ? [0, 0, 0] : [0, 0, Math.PI - 1.1], sides: 12, tubes: 4 }); }
    b.slab(13.5 * k, 0.8 * k, 1.8 * k, { at: [x - 0.6 * k, y + 0.4 * k, z], color: '#5A4C48' });
    for (let i = 0; i < 6; i++) b.slab(0.2 * k, 1.2 * k, 0.2 * k, { at: [x + (i - 3) * 2.2 * k, y + 1.3 * k, z + 0.8 * k], color: '#5A4C48' }).slab(0.36 * k, 0.36 * k, 0.36 * k, { at: [x + (i - 3) * 2.2 * k, y + 2 * k, z + 0.8 * k], color: INK.ember, glow: i % 2 ? 0.8 : 0.02 });
    for (let i = 0; i < 4; i++) b.slab((1.4 - i * 0.2) * k, 0.7 * k, 1.4 * k, { at: [x + (8 + i * 1.9) * k, y + (0.4 + i * 0.9 + r()) * k, z], turn: [0, 0, r()], color: '#4A3F42' });
  },
  glass(b, r, x, lo, hi, k, z) { // an hourglass, run out
    const R = 2.3 * k, y = lo + (hi - lo) * 0.42;
    for (const s of [-1, 1]) b.cyl(s > 0 ? R : 0.3 * k, s > 0 ? 0.3 * k : R, 3.6 * k, { at: [x, y + s * 1.8 * k, z], color: s > 0 ? '#2A2430' : '#7A5A34', sides: 10 }).cyl(R * 1.25, R * 1.25, 0.6 * k, { at: [x, y + s * 3.8 * k, z], color: '#8A6238', sides: 10 });
    for (const s of [-1, 1]) b.slab(0.34 * k, 7.6 * k, 0.34 * k, { at: [x + s * R * 1.08, y, z], color: '#A8875A' }); b.slab(R * 2.6, 30, R, { at: [x, y - 19 * k, z], color: '#2C2632' });
  },
};
const CITIES = [
  [['tower', 3], ['chimney', 2], ['crane', 3], ['works', 2], ['cradle', 0.5]], [['hanging', 4], ['tower', 2], ['tram', 1.3], ['dome', 1.4], ['jelly', 2]], [['shard', 4], ['gear', 2], ['face', 1], ['bridge', 1.3], ['glass', 1]],
].map((list, i) => list.map(([name, w]) => [[RUST, DROWNED, EDGE][i][name], w]));

// Quiet on purpose: few things, far back, mostly the colour of the air. The ship, the Hush and the ground come first.
const LAYERS = [
  { z: -34, fade: 0.66, gap: 25, k: 1.15, low: -15, high: [-9, 3] },
  { z: -78, fade: 0.80, gap: 24, k: 2.1, low: -25, high: [-4, 14] },
  { z: -150, fade: 0.90, gap: 34, k: 3.8, low: -40, high: [0, 30] },
];

/** Streaks that fall, rise or drift, all in the one draw call. The video card does the moving. */
function weather(act, n) {
  const g = new T.InstancedBufferGeometry(), r = seeded(act + 5), seed = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) seed[i] = r();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, -1, 0, 0, 0, -1, 0], 3));
  g.setAttribute('seed', new T.InstancedBufferAttribute(seed, 3)); g.instanceCount = n;
  const kind = [{ v: [-1.6, -7, 0], size: [0.045, 0.34], a: INK.ember, b: '#FFD27A', w: 1.4 }, { v: [1.4, 21, 0], size: [0.028, 1.15], a: '#FF7AB5', b: '#7DF5E6', w: 0.2 }, { v: [7, 2.4, 0], size: [0.06, 0.3], a: '#F2E3C6', b: INK.ember, w: 1.1 }][act];
  const mesh = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    uniforms: { time: shared.time, v: { value: new T.Vector3(...kind.v) }, size: { value: new T.Vector2(...kind.size) }, a: { value: new T.Color(kind.a) }, b: { value: new T.Color(kind.b) }, w: { value: kind.w }, box: { value: new T.Vector3(150, 74, 46) } },
    vertexShader: /* glsl */`${SAFE}attribute vec3 seed; uniform float time, w; uniform vec3 v, box; uniform vec2 size; varying float vK; varying vec2 vS;
      void main() { vec3 c = vec3(cameraPosition.xy, -14.0), p = seed * box + v * time * (0.6 + seed.x * 0.8); p.x += sin(time * 1.3 + seed.y * 40.0) * w;
        p = mod(p - c, box) - box * 0.5 + c; vec2 d = unit(v.xy + vec2(cos(time * 1.3 + seed.y * 40.0) * w * 1.3, 0.0)), q = vec2(-d.y, d.x) * position.x * size.x + d * position.y * size.y; vK = position.y; vS = seed.xy;
        gl_Position = projectionMatrix * viewMatrix * vec4(p + vec3(q * (0.6 + seed.z), 0.0), 1.0); }`,
    fragmentShader: 'uniform vec3 a, b; uniform float time; varying float vK; varying vec2 vS; void main() { gl_FragColor = vec4(mix(a, b, step(0.5, vS.y)) * (1.0 - abs(vK)) * (0.9 + 0.5 * sin(time * 6.0 + vS.x * 50.0)), 1.0); }' }));
  mesh.frustumCulled = false;
  return mesh;
}

/** The land: what the sim flies over, with a lit edge, and what is buried under it. */
function land(points, width, act, line) {
  const pal = ACTS[act], r = seeded(Math.round(width) + act), b = new Build(), lip = new Build(), Z = 1.5, BACK = -17;
  const pts = [{ x: -700, y: points[0].y }, { x: -320, y: points[0].y }, ...points, { x: width + 320, y: points[points.length - 1].y }, { x: width + 700, y: points[points.length - 1].y }].map((p) => [p.x / 10, -p.y / 10]);
  // The sim's ground is straight lines. The picture takes only the corners off them, so nothing you touch has moved.
  const run = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [p, c, q] = [pts[i - 1], pts[i], pts[i + 1]], cut = (o) => { const d = Math.hypot(o[0] - c[0], o[1] - c[1]) || 1, k = Math.min(0.48, 1.5 / d); return [c[0] + (o[0] - c[0]) * k, c[1] + (o[1] - c[1]) * k]; }, a = cut(p), e = cut(q);
    for (const t of [0, 0.25, 0.5, 0.75, 1]) { const m = (1 - t) ** 2, n = 2 * t * (1 - t); run.push([m * a[0] + n * c[0] + t * t * e[0], m * a[1] + n * c[1] + t * t * e[1]]); }
  }
  run.push(pts[pts.length - 1]);
  const face = [], deep = [], ROWS = [0, 0.7, 2.5, 7, 16, 130], put = (x, y, z, d) => { face.push(x, y, z); deep.push(d); };
  const cell = (A, B, C, D) => { for (const v of [A, B, C, A, C, D]) put(...v); };
  const edge = [], tint = new T.Color(pal.lip), side = run.map((p, i) => { const a = run[Math.max(0, i - 1)], c = run[Math.min(run.length - 1, i + 1)], d = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [-(c[1] - a[1]) / d, (c[0] - a[0]) / d]; });
  for (let i = 0; i < run.length - 1; i++) {
    const [ax, ay] = run[i], [bx, by] = run[i + 1]; if (bx - ax < 1e-4) continue;
    cell([ax, ay, Z, -1], [bx, by, Z, -1], [bx, by, BACK, -1], [ax, ay, BACK, -1]);
    for (let k = 0; k < ROWS.length - 1; k++) { const t = ROWS[k], u = ROWS[k + 1]; cell([ax, ay - u, Z, u], [bx, by - u, Z, u], [bx, by - t, Z, t], [ax, ay - t, Z, t]); }
    const o = 0.05, w = 0.13, [n1, m1] = side[i], [n2, m2] = side[i + 1]; edge.push(ax - n1 * w, ay - m1 * w, Z + 0.06, bx - n2 * w, by - m2 * w, Z + 0.06, bx + n2 * o, by + m2 * o, Z + 0.06, ax - n1 * w, ay - m1 * w, Z + 0.06, bx + n2 * o, by + m2 * o, Z + 0.06, ax + n1 * o, ay + m1 * o, Z + 0.06);
  }
  const cliff = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(face, 3)).setAttribute('deep', new T.Float32BufferAttribute(deep, 1));
  { const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(edge, 3)); g.computeVertexNormals(); lip.add(g, { color: '#' + tint.getHexString(), glow: act === 2 ? 0.28 : 0.42 }); g.dispose(); }
  // Set into the cut face, so nothing floats: each thing has its own hollow, with a rim.
  const at = (x) => -groundAt(points, x * 10) / 10;
  for (let x = -24; x < width / 10 + 24; x += 30 + r() * 34) {
    const row = r() < 0.3 ? 1 : 0, y = at(x) - 3.4 - r() * 0.5 - row * (4 + r() * 5), z = Z + 0.16 + row * 0.6, k = Math.floor(r() * 4);
    if (act === 0) {
      if (k === 0) { b.coin(0.95, 0.3, { at: [x, y, z], color: '#0E0820', sides: 16 }).ring(0.95, 0.16, { at: [x, y, z + 0.15], color: INK.copper, sides: 18 }).coin(0.55, 0.34, { at: [x, y, z], color: INK.ember, glow: 0.3, sides: 12 }); for (let i = -1; i < 2; i++) b.slab(0.1, 1.2, 0.1, { at: [x + i * 0.32, y, z + 0.25], color: INK.iron }); }
      else if (k === 1) { b.cyl(0.32, 0.32, 5, { at: [x, y, z + 0.1], turn: [0, 0, Math.PI / 2], color: INK.copper, sides: 9 }); for (const s of [-1, 1]) b.cyl(0.46, 0.46, 0.34, { at: [x + s * 1.7, y, z + 0.1], turn: [0, 0, Math.PI / 2], color: INK.brass, sides: 9 }); }
      else if (k === 2) b.gear(1.15, 10, 0.3, { at: [x, y, z + 0.1], hole: 0.35, color: '#7A4A3A' });
      else b.slab(2.6, 1.3, 0.2, { at: [x, y, z], color: '#2E1E58' }).slab(0.9, 0.5, 0.1, { at: [x - 0.6, y, z + 0.15], color: INK.cyan, glow: 0.12 }).slab(0.25, 0.25, 0.1, { at: [x + 0.7, y, z + 0.15], color: INK.acid, glow: 0.5 });
    } else if (act === 1) { // the streets that didn't fall: windows, doors, pipes with something living in them
      if (k < 2) { b.slab(3.4, 2, 0.2, { at: [x, y, z], color: '#173C52' }); for (let i = 0; i < 3; i++) b.slab(0.66, 0.95, 0.1, { at: [x + (i - 1) * 1.05, y, z + 0.15], color: i === k ? '#FF9BC8' : '#0C2235', glow: i === k ? 0.4 : 0 }); b.slab(3.7, 0.2, 0.5, { at: [x, y + 1.05, z + 0.1], color: '#C26A8E' }); }
      else if (k === 2) { b.ring(0.95, 0.2, { at: [x, y, z + 0.1], color: '#3A7A80', sides: 16 }).coin(0.85, 0.2, { at: [x, y, z], color: '#06101C', sides: 14 }); for (const s of [-1, 1]) b.slab(0.18, 0.26, 0.1, { at: [x + s * 0.24, y, z + 0.15], color: '#3DFFD6', glow: 0.8 }); }
      else for (let i = 0; i < 3; i++) b.ball(0.3 + r() * 0.3, { at: [x + (i - 1) * 0.8, y + r() * 0.8, z], color: i % 2 ? '#FF7AB5' : '#3DFFD6', glow: 0.22, sides: 8, rings: 5 });
    } else if (k === 0) b.gear(1.3, 12, 0.3, { at: [x, y, z + 0.1], hole: 0.5, color: '#7A5A38', turn: [0, 0, r()] });
    else if (k === 1) b.gem(0.9, { at: [x, y, z - 0.2], size: [0.7, 1.3, 0.8], turn: [0, 0, r()], color: '#FFB25A', glow: 0.14 });
    else if (k === 2) for (let i = 0; i < 4; i++) b.slab(0.24, 1.9 - i * 0.3, 0.3, { at: [x + i * 0.6, y, z], turn: [0, 0, 0.2], color: INK.bone }); // ribs of something
    else b.ring(1, 0.14, { at: [x, y, z + 0.05], color: '#A8875A', sides: 18 }).slab(0.1, 0.8, 0.1, { at: [x, y + 0.3, z + 0.1], color: INK.bone }).slab(0.1, 0.6, 0.1, { at: [x + 0.25, y, z + 0.1], turn: [0, 0, 1.6], color: INK.bone });
  }
  return { cliff, rock: b.parts.length ? b.done(false) : null, lip: lip.done(false) };
}

/** Things that stand on the ground near the path, so the land has a human size. */
function litter(points, pads, width, act, seed) {
  const b = new Build(), r = seeded(seed + 3);
  for (let x = 60; x < width - 40; x += 120 + r() * 150) {
    const gy = groundAt(points, x), slope = Math.abs(groundAt(points, x + 18) - groundAt(points, x - 18));
    if (slope > 16 || pads.some((p) => Math.abs(p.x - x) < p.half + (p.range ?? 0) + 46)) continue;
    const X = x / 10, Y = -gy / 10, z = -3 - r() * 9, k = Math.floor(r() * 4), s = 1.1 + r() * 0.5;
    if (act === 0) {
      if (k === 0) b.slab(0.16, 3.6 * s, 0.16, { at: [X, Y + 1.8 * s, z], color: INK.copper }).slab(1.5, 0.14, 0.14, { at: [X + 0.6, Y + 3.6 * s, z], color: INK.copper }).coin(0.26, 0.5, { at: [X + 1.2, Y + 3.25 * s, z], color: INK.ember, glow: 0.9, sides: 8 });
      else if (k === 1) for (let i = 0; i < 3; i++) b.box(2, 0.95, 1.2, { at: [X + (i === 2 ? 0.5 : i * 2.1), Y + (i === 2 ? 1.45 : 0.48), z], color: ['#7A3352', '#2E6F86', '#8A5A2E'][i] });
      else if (k === 2) b.cyl(0.9, 0.9, 1.7, { at: [X, Y + 0.85, z], color: '#5A3A78', sides: 12 }).ring(0.92, 0.1, { at: [X, Y + 1.2, z], turn: [Math.PI / 2, 0, 0], color: INK.brass, sides: 14 }).slab(0.5, 0.3, 0.1, { at: [X, Y + 0.8, z + 0.92], color: INK.cyan, glow: 0.5 });
      else b.ring(1.5, 0.22, { at: [X, Y + 0.2, z], color: INK.copper, arc: Math.PI, sides: 14 }).ring(1.5, 0.1, { at: [X, Y + 0.2, z + 0.2], color: INK.ember, glow: 0.5, arc: 1.4, sides: 10 });
    } else if (act === 1) {
      if (k === 0) { b.pipe([[X, Y, z], [X + 0.3, Y + 1.6 * s, z], [X - 0.2, Y + 3.2 * s, z]], 0.12, { color: '#2A7A80', sides: 5 }).ball(0.42, { at: [X - 0.2, Y + 3.3 * s, z], color: '#FF7AB5', glow: 0.55, sides: 9, rings: 6 }); }
      else if (k === 1) sign(b, r, X, Y + 1.9, z, 0.8, 3, pick(r, ['#FF5BA5', INK.cyan]));
      else if (k === 2) b.box(1.3, 2.5, 1.1, { at: [X, Y + 1.25, z], color: '#B34A5E' }).slab(0.95, 1.3, 0.1, { at: [X, Y + 1.5, z + 0.57], color: '#FFE2A8', glow: 0.4 }).box(1.5, 0.24, 1.3, { at: [X, Y + 2.55, z], color: INK.brass }); // a phone box
      else for (let i = 0; i < 4; i++) b.cyl(0, 0.3, 1.2 + r() * 1.6, { at: [X + i * 0.5, Y + 0.7, z + r()], turn: [0, 0, (i - 1.5) * -0.2], color: '#2A8A84', sides: 5 });
    } else if (k === 0) for (let i = 0; i < 3; i++) b.gem(1, { at: [X + i * 0.8, Y + 0.6, z], size: [0.4, 1.2 + r() * 1.4, 0.4], turn: [0, r(), (i - 1) * -0.25], color: '#4A4048' });
    else if (k === 1) b.gear(1.5, 12, 0.4, { at: [X, Y + 0.8, z], turn: [0, 0.5, 0.3], hole: 0.5, color: '#8A6238' });
    else if (k === 2) b.cyl(0.55, 0.65, 2.8 * s, { at: [X, Y + 1.4 * s, z], color: '#5A4C4A', sides: 8 }).box(1.7, 0.4, 1.7, { at: [X, Y + 2.8 * s, z], color: '#6A5A54' }).coin(0.3, 0.4, { at: [X, Y + 3.3 * s, z], color: INK.ember, glow: 0.9, sides: 8 });
    else for (let i = 0; i < 2; i++) b.slab(0.9, 0.6, 0.9, { at: [X + i, Y + 2.2 + i * 1.3, z], turn: [0.4, i, 0.5], color: '#4A3F42' });
  }
  return b.parts.length ? b.done() : null;
}

/** The whole place. `mats` are shared by everything; `own` holds what has to be thrown away. */
export function buildWorld(f, kit, q) {
  const act = f.spec.act, group = new T.Group(), own = [], r = seeded(f.spec.seed % 9973 + act * 7), base = -f.ground[0].y / 10, W = f.width / 10;
  const mesh = (geo, mat) => { const m = new T.Mesh(geo, mat); own.push(geo); group.add(m); return m; };
  const put = (g, line = kit.line) => { mesh(g.body, kit.ink); if (g.line) mesh(g.line, line); };
  const pal = ACTS[act]; shared.haze.value.set(pal.haze); shared.shade.value.set(pal.shade); shared.rimA.value.set(pal.rimA); shared.rimB.value.set(pal.rimB);

  const ground = land(f.ground, f.width, act); const stone = rockMaterial(pal.rock, pal.cut, [INK.ember, '#FF5BA5', '#FF9A1F'][act]); own.push(stone); mesh(ground.cliff, stone); if (ground.rock) mesh(ground.rock.body, kit.soil); put(ground.lip);
  const bits = litter(f.ground, f.pads, f.width, act, f.spec.seed % 997); if (bits) put(bits);

  const layers = q.bloom ? LAYERS : LAYERS.slice(0, 2), sky = base + 40;
  layers.forEach((L, n) => {
    const b = new Build(), from = -50 + L.z * 0.75, to = W + 50 - L.z * 0.75, list = CITIES[act], total = list.reduce((s, c) => s + c[1], 0); let last = null;
    for (let x = from; x < to; x += L.gap * (0.7 + r() * 0.7)) {
      let c; do { let k = r() * total; c = list.find((e) => (k -= e[1]) < 0) ?? list[0]; } while (c === last && r() < 0.8); last = c;
      // Nearest the middle of the screen it stays low, so the sky and the fight are clear.
      c[0](b, r, x, base + L.low, base + L.high[0] + 8 + r() ** 1.6 * (L.high[1] - L.high[0]), L.k, L.z - r() * 5 * L.k, sky + n * 12);
    }
    const mat = inkMaterial({ fade: L.fade, rims: 0.3 }); own.push(mat); const g = b.done(false); mesh(g.body, mat);
    const mist = beamMaterial(pal.mist, 3, 0.5 - n * 0.06); own.push(mist); const plane = mesh(new T.PlaneGeometry(to - from + 80, 26 + n * 12), mist); plane.position.set(W / 2, base + 2 - n * 4, L.z + 9 + n * 4);
  });
  if (act === 0) { // what is left of the moon
    const b = new Build(); b.ball(13, { color: '#B9A6C8', sides: 20, rings: 14 }); for (const [x, y, s] of [[-4, 4, 2.6], [3, -2, 2], [-2, -5, 1.6]]) b.coin(s, 0.6, { at: [x, y, Math.sqrt(Math.max(1, 169 - x * x - y * y)) - 0.2], color: '#8E7BA8', sides: 12 });
    for (let i = 0; i < 9; i++) b.gem(1.4 + r() * 1.6, { at: [11 + r() * 12, 4 + r() * 14, r() * 6], turn: [r(), r(), r()], color: '#A08DB8' });
    const mat = inkMaterial({ fade: 0.35, rims: 0.5 }); own.push(mat); const m = mesh(b.done(false).body, mat); m.position.set(W * 0.22 - 40, base + 74, -230);
  }
  const drops = weather(act, q.bloom ? 90 : 45); own.push(drops.geometry, drops.material); group.add(drops);
  return { group, dispose() { for (const o of own) o.dispose(); } };
}
