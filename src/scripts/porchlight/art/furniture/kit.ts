import type { RotationQuarter } from '../../room/catalog';
import { palette, tools } from '../materials';
import { shapes } from '../shapes';

/**
 * Furniture is described once as a few solids in its own space, x to the
 * right, y toward the viewer, z up. Turning a piece turns the solids, so all
 * four facings come from the same drawing. One unit is one room pixel at the
 * middle of the floor. One grid square is 100 units.
 */
export type Material = 'wood' | 'paint' | 'cloth' | 'metal' | 'ceramic' | 'wicker';
export type FaceName = 'front' | 'back' | 'left' | 'right' | 'top';
export type FacePainter = (pen: Pen, w: number, h: number) => void;

interface Box { x: number; y: number; z: number; w: number; d: number; h: number }
export interface Solid extends Box {
  kind: 'box' | 'soft' | 'round' | 'free';
  tone: string;
  material: Material;
  faces: Partial<Record<FaceName, FacePainter>>;
  /** Top radius over bottom radius, for pots and lamp bodies. */
  flare: number;
  draw?: (pen: Pen, at: Project) => void;
}
export type Project = (x: number, y: number, z: number) => readonly [number, number];

const AX = [1, 0.1] as const;
const FRONT = [-0.42, 0.4] as const;
const INK = palette.ink;

function rgb(hex: string) {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function mix(a: string, b: string, t: number) {
  const u = rgb(a), v = rgb(b);
  return '#' + u.map((c, i) => Math.round(c + (v[i] - c) * t).toString(16).padStart(2, '0')).join('');
}
export const lit = (tone: string, t = 0.3) => mix(tone, '#ffce86', t);
export const dim = (tone: string, t = 0.35) => mix(tone, '#33202f', t);

export function makePen(ctx: CanvasRenderingContext2D) {
  const { fill, oval, wash } = shapes(ctx);
  const { ink, grain, contact, dryBrush } = tools(ctx);
  const line = (color: string, width: number, path: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.stroke(new Path2D(path));
  };
  /** Filled and outlined together. Most details are this. */
  const cut = (color: string | CanvasGradient, path: string, width = 1.7) => {
    fill(color, path);
    line(INK, width, path);
  };
  const disc = (color: string | CanvasGradient, x: number, y: number, rx: number, ry = rx, width = 1.6) => {
    oval(color, x, y, rx, ry);
    if (!width) return;
    ctx.strokeStyle = INK;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  };
  return { ctx, fill, oval, wash, ink, grain, contact, dryBrush, line, cut, disc };
}
export type Pen = ReturnType<typeof makePen>;

type Extra = Partial<Pick<Solid, 'faces' | 'flare'>>;
const solid = (kind: Solid['kind'], material: Material) =>
  (x: number, y: number, z: number, w: number, d: number, h: number, tone: string, extra: Extra = {}): Solid =>
    ({ kind, material, x, y, z, w, d, h, tone, faces: {}, flare: 1, ...extra });

export const wood = solid('box', 'wood');
export const paint = solid('box', 'paint');
export const metal = solid('box', 'metal');
export const wicker = solid('box', 'wicker');
export const soft = solid('soft', 'cloth');
const cylinder = (material: Material) =>
  (cx: number, cy: number, z: number, r: number, h: number, tone: string, flare = 1): Solid =>
    ({ ...solid('round', material)(cx - r, cy - r, z, 2 * r, 2 * r, h, tone), flare });
export const drum = cylinder('wood');
export const pot = cylinder('ceramic');
export const pipe = cylinder('metal');
export const free = (x: number, y: number, z: number, w: number, d: number, h: number, draw: NonNullable<Solid['draw']>): Solid =>
  ({ ...solid('free', 'paint')(x, y, z, w, d, h, '#000000'), draw });

/** Draws a flat picture standing in the piece, so it narrows and flips as the piece turns. */
export function plate(pen: Pen, at: Project, x: number, y: number, z: number, paint: () => void) {
  const [ox, oy] = at(x, y, z), [ux, uy] = at(x + 1, y, z);
  pen.ctx.save();
  pen.ctx.transform(ux - ox, uy - oy, 0, 1, ox, oy);
  paint();
  pen.ctx.restore();
}
export const frontShows = (at: Project) => at(0, 1, 0)[1] > at(0, 0, 0)[1];

export function legs(w: number, d: number, h: number, t: number, tone: string, inset = 4): Solid[] {
  return [[inset, inset], [w - inset - t, inset], [inset, d - inset - t], [w - inset - t, d - inset - t]]
    .map(([x, y]) => wood(x, y, 0, t, t, h, tone));
}

const turnFaces: Record<RotationQuarter, Record<'front' | 'right', FaceName>> = {
  0: { front: 'front', right: 'right' },
  90: { front: 'left', right: 'front' },
  180: { front: 'back', right: 'left' },
  270: { front: 'right', right: 'back' },
};
function turn(b: Box, W: number, D: number, r: RotationQuarter): Box {
  if (r === 90) return { ...b, x: b.y, y: W - b.x - b.w, w: b.d, d: b.w };
  if (r === 180) return { ...b, x: W - b.x - b.w, y: D - b.y - b.d };
  if (r === 270) return { ...b, x: D - b.y - b.d, y: b.x, w: b.d, d: b.w };
  return b;
}

/** True when a must be painted before b, seen from the front right and above. */
function behind(a: Box, b: Box) {
  const e = 0.01;
  if (a.z + a.h <= b.z + e) return true;
  if (b.z + b.h <= a.z + e) return false;
  if (a.y + a.d <= b.y + e) return true;
  if (b.y + b.d <= a.y + e) return false;
  if (a.x + a.w <= b.x + e) return true;
  return false;
}
/** Solids that touch on screen are ordered in pairs, everything else as listed. */
function order<T extends Box>(items: T[], view: Project): T[] {
  const bounds = items.map((b) => {
    const xs: number[] = [], ys: number[] = [];
    for (const x of [b.x, b.x + b.w]) for (const y of [b.y, b.y + b.d]) for (const z of [b.z, b.z + b.h]) {
      const [u, v] = view(x, y, z); xs.push(u); ys.push(v);
    }
    return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  });
  const meets = (i: number, j: number) => {
    const a = bounds[i], b = bounds[j];
    return a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
  };
  const out: T[] = [];
  const state = new Uint8Array(items.length);
  const visit = (i: number) => {
    if (state[i]) return;
    state[i] = 1;
    for (let j = 0; j < items.length; j++) {
      if (i !== j && !state[j] && meets(i, j) && behind(items[j], items[i]) && !behind(items[i], items[j])) visit(j);
    }
    out.push(items[i]);
  };
  items.forEach((_, i) => visit(i));
  return out;
}

const poly = (points: ReadonlyArray<readonly [number, number]>) =>
  'M' + points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z';

function rounded(points: ReadonlyArray<readonly [number, number]>, r: number) {
  let path = '';
  points.forEach((p, i) => {
    const a = points[(i + points.length - 1) % points.length], b = points[(i + 1) % points.length];
    const step = (q: readonly [number, number]) => {
      const dx = q[0] - p[0], dy = q[1] - p[1], n = Math.hypot(dx, dy) || 1, t = Math.min(r, n / 2) / n;
      return `${(p[0] + dx * t).toFixed(1)} ${(p[1] + dy * t).toFixed(1)}`;
    };
    path += `${i ? 'L' : 'M'}${step(a)}Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${step(b)}`;
  });
  return path + 'Z';
}

function brush(pen: Pen, s: Solid, w: number, h: number, seed: number) {
  const along = w >= h;
  const long = Math.max(w, h), short = Math.min(w, h);
  if (s.material === 'wood' || s.material === 'paint') {
    const strokes = Math.min(26, 2 + Math.round(w * h / 1100));
    for (let i = 0; i < strokes; i++) {
      const a = (i * 0.618 + seed * 0.137) % 1, b = (i * 0.382 + seed * 0.271) % 1;
      const color = i % 3 === 0 ? '#ffd0903a' : s.material === 'wood' ? '#3b1c2b3d' : '#2c1c2b22';
      const x = along ? a * long * 0.8 : b * short, y = along ? b * short : a * long * 0.8;
      pen.dryBrush(seed + i, color, x, y, long * 0.3, Math.min(5, short / 3), along ? 0 : Math.PI / 2);
    }
    if (s.material === 'paint' && short > 14) {
      // Rubbed corners show the timber below.
      for (const [x, y] of [[0, 0], [w, h], [w * 0.7, 0]]) pen.dryBrush(seed + x + y, '#d9995a8c', x - 8, y, 17, 4);
    }
  } else if (s.material === 'wicker') {
    for (let y = 5; y < h; y += 8) for (let x = (y % 16 ? 0 : 7); x < w; x += 14) {
      pen.ink('#4b2d2a88', 2, [x, y, x + 3, y - 3, x + 8, y - 3, x + 12, y]);
      pen.ink('#ffd69a77', 1.4, [x, y - 2, x + 3, y - 5, x + 8, y - 5, x + 12, y - 2]);
    }
  } else if (s.material === 'metal') {
    pen.dryBrush(seed, '#ffe6b04d', w * 0.1, h * 0.25, w * 0.6, Math.min(4, h / 3));
  }
}

function paintBox(pen: Pen, s: Solid, at: Project, r: RotationQuarter, seed: number) {
  const { ctx } = pen;
  const { x, y, z, w, d, h, tone } = s;
  const p = (a: number, b: number, c: number) => at(x + a * w, y + b * d, z + c * h);
  const top = [p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)] as const;
  const front = [top[3], top[2], p(1, 1, 0), p(0, 1, 0)] as const;
  const right = [top[2], top[1], p(1, 0, 0), p(1, 1, 0)] as const;
  const outline = [top[0], top[1], right[2], right[3], front[3], top[3]] as const;
  const isSoft = s.kind === 'soft';
  const radius = isSoft ? Math.min(20, h * 0.48, w * 0.4) : 0;
  const shell = isSoft ? rounded(outline, radius) : poly(outline);
  const map = turnFaces[r];
  const face = (name: 'front' | 'right' | 'top', pts: readonly (readonly [number, number])[], fw: number, fh: number, color: CanvasGradient | string) => {
    pen.fill(color, poly(pts));
    const painter = s.faces[name === 'top' ? 'top' : map[name]];
    const [o, u] = pts, v = pts[3];
    ctx.save();
    ctx.clip(new Path2D(poly(pts)));
    ctx.transform((u[0] - o[0]) / fw, (u[1] - o[1]) / fw, (v[0] - o[0]) / fh, (v[1] - o[1]) / fh, o[0], o[1]);
    brush(pen, s, fw, fh, seed + fw);
    painter?.(pen, fw, fh);
    ctx.restore();
  };
  ctx.save();
  if (isSoft) ctx.clip(new Path2D(shell));
  const [fx, fy] = front[0], gx = front[1][0] - fx;
  if (h > 1) {
    face('front', front, w, h, pen.wash(fx, fy, gx * 0.35, h, lit(tone, 0.1), tone, dim(tone, 0.26)));
    face('right', right, d, h, pen.wash(right[0][0], right[0][1], 12, h, dim(tone, 0.27), dim(tone, 0.5)));
  }
  face('top', top, w, d, pen.wash(fx, fy, gx, -d * 0.4, lit(tone, 0.42), lit(tone, 0.18)));
  ctx.restore();
  pen.grain(shell, isSoft ? 0.34 : 0.2);
  const seam = `M${top[3].join(' ')}L${top[2].join(' ')}L${top[1].join(' ')}`;
  if (isSoft) {
    const mid = p(0.5, 1, 1);
    pen.line(dim(tone, 0.45), 1.5, `M${top[3][0] + radius * 0.4} ${top[3][1] + 3}Q${mid[0]} ${mid[1] + 6} ${top[2][0]} ${top[2][1] + 2}`);
    if (w > 24) pen.ink(lit(tone, 0.72), 2.6, [top[3][0] + 6, top[3][1] - 1, mid[0] - w * 0.2, mid[1] - 1, mid[0], mid[1] - 1, top[2][0] - 10, top[2][1] - 1]);
  } else {
    if (Math.min(w, h) > 5) pen.line(dim(tone, 0.6) + '99', 1.2, seam);
    const q = p(0.45, 1, 1);
    pen.ink(lit(tone, 0.8), Math.min(2.6, 1 + w / 60), [top[3][0] + 1, top[3][1], q[0] - w * 0.2, q[1] - 0.5, q[0], q[1], top[2][0] - 2, top[2][1]]);
  }
  pen.line(INK, Math.min(w, d, h) < 12 ? 1.5 : 2.1, shell);
}

function paintRound(pen: Pen, s: Solid, at: Project) {
  const { x, y, z, w, d, h, tone, flare } = s;
  const [cx, by] = at(x + w / 2, y + d / 2, z), ty = at(x + w / 2, y + d / 2, z + h)[1];
  const rt = w / 2, rb = rt / flare, k = 0.38;
  const body = `M${cx - rt} ${ty}L${cx - rb} ${by}A${rb} ${rb * k} 0 0 0 ${cx + rb} ${by}L${cx + rt} ${ty}A${rt} ${rt * k} 0 0 1 ${cx - rt} ${ty}Z`;
  pen.fill(pen.wash(cx - rt, by, 2 * rt, 0, lit(tone, 0.22), lit(tone, 0.08), dim(tone, 0.18), dim(tone, 0.5)), body);
  pen.grain(body, 0.18);
  if (h > 16 && rt > 5) pen.ink(lit(tone, 0.8), 2.2, [cx - rt * 0.62, ty + 6, cx - rt * 0.66, ty + h * 0.3, cx - rb * 0.62, by - h * 0.3, cx - rb * 0.6, by - 3]);
  pen.line(INK, rt < 7 ? 1.4 : 1.9, body);
  pen.disc(pen.wash(cx - rt, ty, 2 * rt, 4, lit(tone, 0.46), lit(tone, 0.12)), cx, ty, rt, rt * k, rt < 7 ? 1.2 : 1.7);
}

export interface Model { w: number; d: number; solids: Solid[]; /** Height of the usable top. */ top?: number; /** No cast shadow for wall and tabletop pieces. */ flat?: boolean; round?: boolean; /** Where a single tabletop thing goes, if not the middle. */ surface?: readonly [number, number] }

/** Paints a model with the middle of its footprint at the origin. */
export function paintModel(ctx: CanvasRenderingContext2D, model: Model, rotation: RotationQuarter = 0, shadow = true): Project {
  const pen = makePen(ctx);
  const swap = rotation % 180 !== 0;
  const W = swap ? model.d : model.w, D = swap ? model.w : model.d;
  const at: Project = (x, y, z) => [
    (x - W / 2) * AX[0] + (y - D / 2) * FRONT[0],
    (x - W / 2) * AX[1] + (y - D / 2) * FRONT[1] - z,
  ];
  const own: Project = (x, y, z) => {
    const q = turn({ x, y, z, w: 0, d: 0, h: 0 }, model.w, model.d, rotation);
    return at(q.x, q.y, q.z);
  };
  if (shadow && !model.flat) {
    pen.contact(-8, 4, W * 0.58 + D * 0.24, D * 0.24 + W * 0.06 + 8, 0.06, 0.66);
    if (!model.round) pen.fill('#2a1a2c4a', poly([at(-W * 0.09, D * 0.1, 0), at(W * 0.97, 0, 0), at(W, D, 0), at(-W * 0.03, D * 1.2, 0)]));
  }
  const turned = model.solids.map((s) => ({ ...turn(s, model.w, model.d, rotation), s }));
  order(turned, at).forEach(({ s, ...box }, i) => {
    const placed: Solid = { ...s, ...box };
    if (s.kind === 'free') {
      s.draw!(pen, own);
    } else if (s.kind === 'round') paintRound(pen, placed, at);
    else paintBox(pen, placed, at, rotation, 40 + i * 17);
  });
  return own;
}
