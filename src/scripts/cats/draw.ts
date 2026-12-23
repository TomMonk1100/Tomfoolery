/**
 * The troupe: four badly behaved cats, drawn here from points so the marker
 * line can wobble. Each call with another seed traces the same cat again, a
 * little differently, which is what makes them boil like a flipbook.
 * Pure strings, no DOM.
 */
export type CatName = 'theo' | 'marmalade' | 'tabby' | 'white';
export const TROUPE: CatName[] = ['theo', 'marmalade', 'tabby', 'white'];

type P = [number, number];
/** A third value of 1 keeps that point sharp: ear tips. */
type K = [number, number, number?];
type Rand = () => number;

function seeded(seed: number): Rand {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const f = (n: number) => Math.round(n * 10) / 10;
const poly = (p: P[], close = true) => `M${p.map((q) => `${f(q[0])} ${f(q[1])}`).join('L')}${close ? 'Z' : ''}`;

/** A smooth curve through the keys, sampled. */
function curve(keys: K[], closed: boolean, step = 7): P[] {
  const n = keys.length;
  const at = (i: number) => (closed ? keys[(i + n) % n] : keys[Math.max(0, Math.min(n - 1, i))]);
  const out: P[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    const m1: P = b[2] ? [(c[0] - b[0]) / 3, (c[1] - b[1]) / 3] : [(c[0] - a[0]) / 6, (c[1] - a[1]) / 6];
    const m2: P = c[2] ? [(c[0] - b[0]) / 3, (c[1] - b[1]) / 3] : [(d[0] - b[0]) / 6, (d[1] - b[1]) / 6];
    const c1: P = [b[0] + m1[0], b[1] + m1[1]], c2: P = [c[0] - m2[0], c[1] - m2[1]];
    const count = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let s = 0; s < count; s++) {
      const t = s / count, u = 1 - t;
      out.push([
        u * u * u * b[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * c[0],
        u * u * u * b[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * c[1],
      ]);
    }
  }
  if (!closed) out.push([keys[n - 1][0], keys[n - 1][1]]);
  return out;
}

const shake = (p: P[], r: Rand, a: number): P[] => p.map(([x, y]) => [x + (r() - 0.5) * a, y + (r() - 0.5) * a]);

/** A marker stroke: thick and thin, tapered at the ends, as a filled shape. */
function ink(pts: P[], w: number, r: Rand, colour: string): string {
  const p = shake(pts, r, w * 0.3);
  const left: P[] = [], right: P[] = [];
  const phase = r() * 6, speed = 0.25 + r() * 0.25;
  for (let i = 0; i < p.length; i++) {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
    const end = Math.min(1, 0.45 + Math.min(i, p.length - 1 - i) * 0.3);
    const half = (w / 2) * end * (1 + 0.38 * Math.sin(phase + i * speed));
    left.push([p[i][0] + nx * half, p[i][1] + ny * half]);
    right.push([p[i][0] - nx * half, p[i][1] - ny * half]);
  }
  return `<path d="${poly([...left, ...right.reverse()])}" fill="${colour}"/>`;
}

const line = (keys: K[], w: number, r: Rand, colour: string) => ink(curve(keys, false, 4), w, r, colour);

/** Round the outline once, from anywhere, and miss the join like a person does. */
function contour(shape: P[], w: number, r: Rand, colour: string): string {
  const n = shape.length;
  const start = Math.floor(r() * n);
  const over = Math.round(n * (r() < 0.25 ? -0.045 : 0.09));
  const path: P[] = [];
  for (let i = 0; i <= n + over; i++) {
    const [x, y] = shape[(start + i) % n];
    const past = Math.max(0, i - n + 2) * 0.5;
    path.push([x + past, y - past * 0.7]);
  }
  return ink(path, w, r, colour);
}

function oval(cx: number, cy: number, rx: number, ry: number, turn = 0): P[] {
  const c = Math.cos(turn), s = Math.sin(turn);
  return curve(Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    const x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    return [cx + x * c - y * s, cy + x * s + y * c] as K;
  }), true, 4);
}

/** A noodle: fat line from shoulder, through a bend, to the end. */
function noodle(a: P, mid: P, b: P, w0: number, w1: number): P[] {
  const c: P = [2 * mid[0] - (a[0] + b[0]) / 2, 2 * mid[1] - (a[1] + b[1]) / 2];
  const left: P[] = [], right: P[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12, u = 1 - t;
    const x = u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], y = u * u * a[1] + 2 * u * t * c[1] + t * t * b[1];
    const dx = u * (c[0] - a[0]) + t * (b[0] - c[0]), dy = u * (c[1] - a[1]) + t * (b[1] - c[1]);
    const len = Math.hypot(dx, dy) || 1, half = (w0 + (w1 - w0) * t) / 2;
    left.push([x - (dy / len) * half, y + (dx / len) * half]);
    right.push([x + (dy / len) * half, y - (dx / len) * half]);
  }
  return [...left, ...right.reverse()];
}

const PINK = '#f48ca0';
/** shy: both eyes still open and the tongue still in. joy: eyes squeezed shut. flat: a long, level stare. */
export type Mood = 'shy' | 'tongue' | 'joy' | 'flat';
interface Coat {
  fur: string; line: string; face: string; stripe?: string; ear: string; eye: string;
  /** head half width and height; body half widths at chest and hips, its height; limb width, leg length */
  head: P; body: [number, number, number]; limb: number; leg: number;
}
const COATS: Record<CatName, Coat> = {
  theo: { fur: '#35303b', line: '#0f0d13', face: '#efe9dc', ear: '#6d4f62', eye: '#f1efb4', head: [52, 41], body: [23, 39, 74], limb: 13, leg: 17 },
  marmalade: { fur: '#f2a044', line: '#3a1d0c', face: '#3a1d0c', stripe: '#c8691c', ear: '#f7b7a6', eye: '#fff8e6', head: [44, 33], body: [42, 62, 80], limb: 19, leg: 9 },
  tabby: { fur: '#a7a9ad', line: '#232326', face: '#232326', stripe: '#5d5f68', ear: '#e7b3b3', eye: '#f6f6e4', head: [37, 32], body: [17, 24, 96], limb: 11, leg: 30 },
  white: { fur: '#fffaf0', line: '#2b2530', face: '#2b2530', ear: '#f7a9b8', eye: '#ffffff', head: [62, 48], body: [17, 27, 46], limb: 10, leg: 14 },
};

/** Where the limbs and head go. Hands are measured from their shoulder, feet from under the hip. */
export interface Pose {
  hip?: number; lean?: number; tilt?: number; crouch?: number;
  l: [P, P]; r: [P, P];
  fl?: P; fr?: P;
  sit?: boolean;
  up?: boolean;
}

export const POSES = {
  /* Dancing: hips go side to side, the head tilts to its own count.
     Raised arms (up) count x outwards from the edge of the head, so nobody
     loses a face behind a paw. */
  d1: { up: true, hip: -13, lean: 8, tilt: 11, l: [[14, 6], [10, -46]], r: [[-6, -34], [0, -70]], fl: [-8, 0], fr: [13, -9] },
  d2: { up: true, hip: -1, lean: -1, tilt: 13, crouch: 9, l: [[-2, 16], [24, -26]], r: [[-2, 16], [24, -26]], fl: [-9, 0], fr: [9, 0] },
  d3: { up: true, hip: 13, lean: -8, tilt: -4, l: [[-6, -34], [0, -70]], r: [[14, 6], [10, -46]], fl: [-13, -9], fr: [8, 0] },
  d4: { up: true, hip: 1, lean: 1, tilt: -13, crouch: 9, l: [[6, -30], [-8, -66]], r: [[8, 22], [20, 30]], fl: [-9, 0], fr: [9, 0] },
  /* Sat down, finished for the day. */
  tired: { sit: true, tilt: 9, l: [[-10, 24], [-4, 47]], r: [[10, 26], [3, 49]] },
  /* Conga, heading right, paws on whoever is in front. */
  c1: { hip: -5, lean: 9, tilt: -7, l: [[10, 14], [58, -2]], r: [[20, -14], [48, -14]], fl: [-4, 0], fr: [-6, 0] },
  c2: { hip: 2, lean: 4, tilt: 6, l: [[14, 18], [56, 6]], r: [[24, -6], [50, -6]], fl: [-19, -10], fr: [4, 0] },
  c3: { hip: -5, lean: 9, tilt: -7, l: [[10, 14], [58, -2]], r: [[20, -14], [48, -14]], fl: [3, 0], fr: [4, 0] },
  kick: { hip: 8, lean: -9, tilt: 11, l: [[8, 8], [54, -18]], r: [[22, -20], [46, -26]], fl: [-4, 0], fr: [32, -30] },
} satisfies Record<string, Pose>;

/** Collects the cut paper (white edge and shadow) apart from the drawing on it. */
function sheet() {
  const cut: string[] = [], art: string[] = [];
  return {
    art,
    part(shape: P[], fill: string, stroke: string, w: number, r: Rand) {
      const s = shake(shape, r, 1.3);
      cut.push(poly(s));
      art.push(`<path d="${poly(s)}" fill="${fill}"/>`, contour(s, w, r, stroke));
    },
    edge(d: string) { cut.push(d); },
    svg(box: string, r: Rand) {
      // Scissors go in straight snips, not curves.
      const snip = cut.map((d) => {
        const pts = d.slice(1).replace('Z', '').split('L').map((q) => q.split(' ').map(Number) as P);
        return pts.length < 8 ? d : poly(shake(pts.filter((_, i) => i % 3 === 0), r, 2.2));
      }).join('');
      const paper = `<path d="${snip}" stroke-width="15" stroke-linejoin="miter" stroke-miterlimit="2.5" stroke-linecap="round"`;
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" overflow="visible" aria-hidden="true" focusable="false"><g transform="translate(5 7)" opacity=".26">${paper} fill="#0b0820" stroke="#0b0820"/></g>${paper} fill="#fffdf4" stroke="#fffdf4"/>${art.join('')}</svg>`;
    },
  };
}

/** Ears, cheeks, and a face that has seen enough. */
function head(sh: ReturnType<typeof sheet>, who: CatName, cx: number, cy: number, tilt: number, r: Rand, mood: Mood = 'tongue') {
  const c = COATS[who];
  const [rx, ry] = c.head;
  const cos = Math.cos((tilt * Math.PI) / 180), sin = Math.sin((tilt * Math.PI) / 180);
  /* Face coordinates: x and y in half heads, turned with the tilt. */
  const at = (x: number, y: number): P => {
    const dx = x * rx, dy = y * ry;
    return [cx + dx * cos - (dy - ry * 0.8) * sin, cy + ry * 0.8 + dx * sin + (dy - ry * 0.8) * cos];
  };
  const keys = (list: number[][]): K[] => list.map(([x, y, sharp]) => [...at(x, y), sharp] as K);
  const skull: Record<CatName, number[][]> = {
    theo: [[-1.04, 0.22], [-0.94, -0.42], [-0.98, -1.5, 1], [-0.34, -0.9, 1], [0.08, -0.98], [0.46, -0.86, 1], [1.12, -1.22, 1], [0.94, -0.36], [1.1, 0.3], [0.72, 0.86], [0, 1], [-0.78, 0.82]],
    marmalade: [[-1.25, 0.42], [-0.92, -0.35], [-0.86, -1.22, 1], [-0.42, -0.86, 1], [0, -0.92], [0.4, -0.9, 1], [0.7, -1.3, 1], [0.92, -0.45], [1.3, 0.38], [0.92, 0.92], [0, 1.05], [-0.95, 0.9]],
    tabby: [[-0.9, 0.2], [-0.9, -0.5], [-1.2, -1.62, 1], [-0.34, -0.94, 1], [0.05, -1.04], [0.4, -0.95, 1], [1.02, -1.75, 1], [0.92, -0.5], [0.94, 0.25], [0.52, 0.9], [-0.05, 1.12], [-0.55, 0.88]],
    white: [[-1.02, 0.12], [-0.9, -0.55], [-0.98, -1.18, 1], [-0.5, -0.88, 1], [0.05, -1], [0.5, -0.86, 1], [1.16, -0.92, 1], [0.98, -0.3], [1.04, 0.34], [0.66, 0.84], [-0.02, 0.98], [-0.72, 0.82]],
  };
  sh.part(curve(keys(skull[who]), true, 6), c.fur, c.line, 4.4, r);
  const s = skull[who];
  for (const i of [2, 6]) {
    const tip = s[i], side = i === 2 ? 1 : -1;
    sh.art.push(`<path d="${poly([at(tip[0] * 0.93 + side * 0.02, tip[1] * 0.93), at(tip[0] * 0.55 - side * 0.02, -0.9), at(tip[0] * 0.86 + side * 0.05, -0.66)])}" fill="${c.ear}"/>`);
  }
  if (c.stripe) {
    for (const [a, b, d] of [[-0.2, -0.16, -0.62], [0.03, 0.05, -0.56], [0.24, 0.2, -0.66]]) sh.art.push(line(keys([[a, -0.92], [b, d]]), 5.5, r, c.stripe));
    for (const side of [-1, 1]) sh.art.push(line(keys([[side * 1.02, 0.14], [side * 0.78, 0.18]]), 4.5, r, c.stripe), line(keys([[side * 1.04, 0.36], [side * 0.76, 0.36]]), 4, r, c.stripe));
  }

  /* One eye is heavy lidded, the other is nearly shut. They do not match. */
  const flip = who === 'tabby' ? -1 : 1;
  const open = (x: number, y: number, ex: number, ey: number, lid: number) => {
    const ring = oval(0, 0, ex * rx, ey * ry).map(([px, py]) => at(x + px / rx, y + py / ry));
    sh.art.push(`<path d="${poly(ring)}" fill="${c.eye}"/>`);
    const pupil = oval(0, 0, rx * 0.066, rx * 0.078).map(([px, py]) => at(x + 0.04 * flip + px / rx, y + ey * (lid + 0.34) + py / ry));
    sh.art.push(`<path d="${poly(pupil)}" fill="#120f16"/>`);
    const span = Math.sqrt(1 - lid * lid);
    const cap: P[] = [];
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI + Math.asin(-lid) + (i / 12) * (Math.PI - 2 * Math.asin(-lid));
      cap.push(at(x + Math.cos(a) * ex * 1.08, y + Math.sin(a) * ey * 1.08));
    }
    sh.art.push(`<path d="${poly(cap)}" fill="${c.fur}"/>`, contour(ring, 2.8, r, c.line === '#0f0d13' ? c.line : c.face));
    sh.art.push(line(keys([[x - ex * span * 1.14, y + ey * (lid - 0.04)], [x, y + ey * (lid + 0.03)], [x + ex * span * 1.14, y + ey * (lid - 0.02)]]), 4.2, r, c.face));
    sh.art.push(line(keys([[x - ex * 0.7, y + ey * 1.32], [x + ex * 0.1, y + ey * 1.52], [x + ex * 0.75, y + ey * 1.28]]), 2, r, c.face));
  };
  const squint = (x: number, y: number, ex: number, up: number) => {
    sh.art.push(line(keys([[x - ex, y + 0.03], [x, y - up], [x + ex * 1.05, y + 0.06]]), 4.6, r, c.face));
    sh.art.push(line(keys([[x - ex * 0.55, y + 0.17], [x + ex * 0.6, y + 0.15]]), 2.2, r, c.face));
  };
  if (mood === 'joy') { squint(-0.44, -0.16, 0.25, 0.17); squint(0.43, -0.18, 0.23, 0.17); }
  else if (mood === 'flat') { open(-0.43, -0.14, 0.24, 0.3, 0.05); open(0.43, -0.14, 0.24, 0.3, 0.05); }
  else if (who === 'theo') { open(-0.44, -0.12, 0.3, 0.37, -0.18); if (mood === 'shy') open(0.43, -0.16, 0.19, 0.25, -0.1); else squint(0.43, -0.18, 0.23, 0.11); }
  else if (who === 'marmalade') { open(-0.4, -0.2, 0.22, 0.29, 0.04); open(0.46, -0.14, 0.17, 0.2, 0.2); }
  else if (who === 'tabby') { squint(-0.44, -0.2, 0.25, -0.04); open(0.43, -0.16, 0.34, 0.4, -0.3); }
  else if (who === 'white') { open(-0.46, -0.08, 0.25, 0.33, -0.55); squint(0.42, -0.08, 0.18, 0.09); }

  const nx = who === 'white' ? -0.04 : 0.05;
  sh.art.push(`<path d="${poly([at(nx - 0.11, 0.17), at(nx + 0.12, 0.15), at(nx + 0.01, 0.3)])}" fill="${PINK}" stroke="${c.face}" stroke-width="2" stroke-linejoin="round"/>`);
  /* The tongue, left out and forgotten. */
  const tx = nx + (who === 'marmalade' ? -0.12 : 0.13);
  const tongue = curve(keys([[tx - 0.14, 0.45, 1], [tx + 0.13, 0.47, 1], [tx + 0.15, 0.7], [tx + 0.03, 0.83], [tx - 0.12, 0.72]]), true, 3);
  const out = mood === 'tongue' || mood === 'joy';
  if (out) sh.art.push(`<path d="${poly(tongue)}" fill="${PINK}"/>`, contour(tongue, 2.6, r, c.line), line(keys([[tx, 0.5], [tx + 0.02, 0.68]]), 1.8, r, '#a63c58'));
  const mouth = mood === 'flat' ? [[nx - 0.3, 0.45], [nx + 0.01, 0.43], [nx + 0.3, 0.45]] : [[nx - 0.34, 0.41], [nx - 0.17, 0.5], [nx + 0.01, 0.32], [nx + 0.15, 0.49], [nx + 0.34, 0.39]];
  sh.art.push(line(keys(mouth), 3.2, r, c.face));

  for (const [side, list] of [[-1, [[0.2, 0.06], [0.38, 0.42], [0.52, 0.66]]], [1, [[0.18, 0.02], [0.4, 0.5]]]] as [number, number[][]][]) {
    for (const [y, end] of list) {
      const k = keys([[side * 0.62, y + 0.04], [side * 1.05, (y + end) / 2 - 0.05], [side * (1.36 + r() * 0.12), end]]);
      const out = curve(keys([[side * 1.02, (y + end) / 2 - 0.04], [side * 1.38, end]]), false, 20);
      sh.edge(`M${out.map((q) => `${f(q[0])} ${f(q[1])}`).join('L')}`);
      sh.art.push(line(k, 2.1, r, c.line === '#0f0d13' ? '#3d3848' : c.line));
    }
  }
}

function paw(sh: ReturnType<typeof sheet>, c: Coat, at: P, size: number, turn: number, r: Rand) {
  sh.part(oval(at[0], at[1], size * 1.08, size * 0.92, turn), c.fur, c.line, 3.4, r);
  for (const dx of [-0.3, 0.3]) sh.art.push(line([[at[0] + dx * size, at[1] - size * 0.85], [at[0] + dx * size * 1.2, at[1] - size * 0.2]], 2.2, r, c.face));
}

/** One whole cat, standing on y = 232 of a 240 by 250 sheet. */
export function cat(who: CatName, pose: Pose, seed: number, mood: Mood = 'tongue'): string {
  const r = seeded(seed * 7919 + who.length * 131);
  const c = COATS[who];
  const sh = sheet();
  const [chest, hips, tall] = c.body;
  const [rx, ry] = c.head;
  const sit = !!pose.sit;
  const cx = 120 + (pose.hip ?? 0);
  const floor = 232;
  const hipY = floor - (sit ? 9 : c.leg) - 2 + (pose.crouch ?? 0) * 0.35;
  const neckX = 120 + (pose.lean ?? 0) * 0.5 - (pose.hip ?? 0) * 0.2;
  const neckY = hipY - tall + (pose.crouch ?? 0) + (sit ? 7 : 0);

  const tail: [P, P, P] = sit
    ? [[cx + hips * 0.8, floor - 10], [cx + hips + 44, floor + 4], [cx + hips + 30, floor - 40]]
    : [[cx + hips * 0.7, hipY - 14], [cx + hips + 36, hipY - 8 - (pose.hip ?? 0)], [cx + hips + 22 - (pose.hip ?? 0) * 1.4, hipY - 62]];
  if (!pose.up && pose.l[1][0] > 40) { tail[0][0] = cx - hips * 0.7; tail[1][0] = cx - hips - 34; tail[2][0] = cx - hips - 18; }
  if (!sit) sh.part(noodle(...tail, c.limb * 1.05, c.limb * 0.6), c.fur, c.line, 3.8, r);

  for (const [side, off] of sit ? [] : ([[-1, pose.fl ?? [0, 0]], [1, pose.fr ?? [0, 0]]] as [number, P][])) {
    const top: P = [cx + side * hips * 0.42, hipY - 8];
    const end: P = [cx + side * hips * 0.5 + off[0], floor - 6 + off[1]];
    sh.part(noodle(top, [(top[0] + end[0]) / 2 + side * 7, (top[1] + end[1]) / 2], end, c.limb, c.limb * 0.8), c.fur, c.line, 3.8, r);
    sh.part(oval(end[0] + side * 4, end[1] + 3, c.limb * 0.72, c.limb * 0.45), c.fur, c.line, 3.4, r);
  }

  const mid = (neckY + hipY) / 2;
  sh.part(curve([
    [neckX - chest * 0.7, neckY - 4], [neckX + chest * 0.7, neckY - 4], [(neckX + cx) / 2 + chest * 1.05, mid - 8],
    [cx + hips, hipY - 18], [cx + hips * 0.72, hipY + 3], [cx, hipY - 1], [cx - hips * 0.74, hipY + 4],
    [cx - hips * 1.02, hipY - 16], [(neckX + cx) / 2 - chest * 0.98, mid - 10],
  ], true), c.fur, c.line, 4.4, r);
  if (who === 'theo') sh.art.push(line([[cx - 9, mid - 6], [cx - 3, mid + 3], [cx + 3, mid - 4], [cx + 9, mid + 2]], 2.4, r, '#6c6479'));
  if (who === 'marmalade') sh.art.push(`<path d="${poly(shake(oval(cx + 2, mid + 12, hips * 0.5, tall * 0.29), r, 2))}" fill="#fbd9a4"/>`, line([[cx - 2, mid + 14], [cx + 3, mid + 19]], 3, r, c.line));
  if (who === 'tabby') for (const dy of [-16, 0, 16]) sh.art.push(line([[cx - hips * 0.9, mid + dy], [cx - hips * 0.25, mid + dy + 5]], 5, r, c.stripe!), line([[cx + hips * 0.9, mid + dy - 3], [cx + hips * 0.3, mid + dy + 4]], 5, r, c.stripe!));
  if (who === 'marmalade') for (const side of [-1, 1]) for (const dy of [-12, 6]) sh.art.push(line([[cx + side * hips * 0.95, mid + dy], [cx + side * hips * 0.6, mid + dy + 4]], 5.5, r, c.stripe!));

  if (sit) {
    for (const side of [-1, 1]) {
      // Haunches, and feet too small for the job, soles to the front.
      sh.part(oval(cx + side * hips * 0.82, hipY - 8, hips * 0.42, 17, side * 0.35), c.fur, c.line, 3.8, r);
      sh.part(oval(cx + side * (hips * 0.95 + 6), floor - 4, c.limb * 0.8, c.limb * 0.66, side * 0.5), c.fur, c.line, 3.4, r);
      sh.art.push(`<path d="${poly(shake(oval(cx + side * (hips * 0.95 + 6), floor - 2, c.limb * 0.32, c.limb * 0.25), r, 1))}" fill="${c.ear}"/>`);
    }
    sh.part(noodle(...tail, c.limb * 1.05, c.limb * 0.65), c.fur, c.line, 3.8, r);
  }

  /** Elbow and hand for one side, in sheet units. */
  const reach = (side: number): [P, P, P] => {
    const top: P = [neckX + side * chest * 0.68, neckY + (sit ? 26 : 20)];
    const pts = (side < 0 ? pose.l : pose.r).map(([x, y]): P => [pose.up ? neckX + side * (rx * 1.08 + x) : top[0] + x, top[1] + y]);
    return [top, pts[0], pts[1]];
  };
  const arms = () => {
    for (const side of [-1, 1]) {
      const [top, mid2, end] = reach(side);
      sh.part(noodle(top, mid2, end, c.limb * 1.05, c.limb * 0.8), c.fur, c.line, 3.6, r);
      if (c.stripe) {
        const dx = end[0] - mid2[0], dy = end[1] - mid2[1], len = Math.hypot(dx, dy) || 1, h = c.limb * 0.4;
        sh.art.push(line([[mid2[0] - (dy / len) * h, mid2[1] + (dx / len) * h], [mid2[0] + (dy / len) * h, mid2[1] - (dx / len) * h]], 4, r, c.stripe));
      }
      paw(sh, c, end, c.limb * 0.72, side * 0.4, r);
    }
  };
  const headY = neckY - ry * 0.7;
  const behind = !!pose.up;
  if (behind) arms(); // raised arms go up from behind that big head
  head(sh, who, neckX + (sit ? 3 : 0), headY + (sit ? 6 : 0), pose.tilt ?? 0, r, mood);
  if (!behind) arms();
  return sh.svg('0 0 240 250', r);
}

/** Theo, from behind a sign: the top of his head and two sets of toes. Edge at y = 120. */
export function peek(seed: number, mood: Mood): { head: string; paws: string } {
  const r = seeded(seed * 3571);
  const c = COATS.theo;
  const top = sheet();
  top.part(oval(100, 150, 38, 50), c.fur, c.line, 4.4, r);
  head(top, 'theo', 100, 86, -6, r, mood);
  const hands = sheet();
  for (const [x, turn] of [[42, -0.15], [157, 0.2]]) {
    hands.part(curve([[x - 17, 119], [x - 15, 107], [x, 102], [x + 16, 108], [x + 18, 119], [x + 13, 132], [x + 6, 127], [x, 136], [x - 6, 128], [x - 13, 133]], true), c.fur, c.line, 3.4, r);
    for (const dx of [-7, 6]) hands.art.push(line([[x + dx, 118], [x + dx + turn * 8, 129]], 2.2, r, c.face));
  }
  return { head: top.svg('0 0 200 150', r), paws: hands.svg('0 0 200 150', r) };
}

export type PoseName = keyof typeof POSES;
export const drawCat = (who: CatName, pose: PoseName, seed = 1, mood: Mood = 'tongue') => cat(who, POSES[pose] as Pose, seed, mood);
