import { mulberry32 } from '../../lander/rng';
import { MAX_LOAF_STROKES, STENCILS, clampToLoafEllipse, simplifyStroke } from '../sim/loaf';
import type {
  LoafBakeColor,
  LoafDoughColor,
  LoafRecipe,
  LoafShape,
  LoafStroke,
  NormPoint,
  StrokeDepth,
} from '../sim/types';

export interface PaintLoafOptions {
  baked?: boolean;
  showPreview?: boolean;
  showFlour?: boolean;
  expansion?: number;
  marksOnly?: boolean;
}

export interface BreadBenchHooks {
  onBake(recipe: LoafRecipe, eatNow: boolean): void | Promise<void>;
  onClose(): void;
  reducedMotion?: boolean;
  initialRecipe?: LoafRecipe | null;
}

export interface BreadBenchHandle {
  dispose(): void;
}

const CANVAS_WIDTH = 320;
const CANVAS_HEIGHT = 220;
const LOAF_CX = CANVAS_WIDTH / 2;
const LOAF_CY = CANVAS_HEIGHT / 2;
const LOAF_RX = 112;
const LOAF_RY = 76;
const BAKE_DURATION_MS = 450;
const KEY_STEP = 0.12;
const INK_COLOR = '#392c36';
const EAR_HIGHLIGHT_COLOR = '#ffe8ab';
const EAR_SHEEN_COLOR = '#fff4d0';
const CHALLENGE_HINT = 'Try three ears that open without crossing.';

const SHAPE_OPTIONS: readonly { value: LoafShape; label: string }[] = [
  { value: 'round', label: 'Round' },
  { value: 'long', label: 'Long' },
];

const DOUGH_OPTIONS: readonly { value: LoafDoughColor; label: string }[] = [
  { value: 'honey', label: 'Honey' },
  { value: 'rye', label: 'Rye' },
  { value: 'oat', label: 'Oat' },
];

const BAKE_OPTIONS: readonly { value: LoafBakeColor; label: string }[] = [
  { value: 'golden', label: 'Golden' },
  { value: 'deep', label: 'Deep' },
  { value: 'pale', label: 'Pale' },
];

const DEPTH_OPTIONS: readonly { value: StrokeDepth; label: string }[] = [
  { value: 'deep', label: 'Deep' },
  { value: 'shallow', label: 'Shallow' },
];

interface DoughPalette {
  light: string;
  mid: string;
  dark: string;
  crumbLight: string;
  crumbMid: string;
  rawEdge: string;
}

const DOUGH_PALETTES: Record<LoafDoughColor, DoughPalette> = {
  honey: {
    light: '#f3cb84',
    mid: '#d7924b',
    dark: '#b6682f',
    crumbLight: '#f6d48a',
    crumbMid: '#dfa04a',
    rawEdge: '#9b744e',
  },
  rye: {
    light: '#b88862',
    mid: '#8a5b3b',
    dark: '#5e3824',
    crumbLight: '#d8b489',
    crumbMid: '#a7744b',
    rawEdge: '#6d4b37',
  },
  oat: {
    light: '#f7e2b5',
    mid: '#d9b173',
    dark: '#b8864f',
    crumbLight: '#fbf0cf',
    crumbMid: '#e2bd7c',
    rawEdge: '#9c7e58',
  },
};

interface BakePalette {
  rim: string;
  crownAlpha: number;
  bounceColor: string;
  baseShadow: string;
  innerShadow: string;
  crease: string;
  earRim: string;
  earSheen: string;
  crustBlend: number;
}

const BAKE_PALETTES: Record<LoafBakeColor, BakePalette> = {
  pale: {
    rim: '#a66b41',
    crownAlpha: 0.44,
    bounceColor: 'rgba(244, 184, 118, 0.42)',
    baseShadow: 'rgba(116, 62, 30, 0.36)',
    innerShadow: '#8c4424',
    crease: 'rgba(148, 86, 46, 0.65)',
    earRim: '#fff4d0',
    earSheen: '#fff9e6',
    crustBlend: 0.72,
  },
  golden: {
    rim: '#7a321e',
    crownAlpha: 0.42,
    bounceColor: 'rgba(242, 154, 75, 0.50)',
    baseShadow: 'rgba(90, 32, 18, 0.52)',
    innerShadow: '#722d17',
    crease: 'rgba(156, 73, 35, 0.72)',
    earRim: EAR_HIGHLIGHT_COLOR,
    earSheen: EAR_SHEEN_COLOR,
    crustBlend: 1,
  },
  deep: {
    rim: '#5a2216',
    crownAlpha: 0.34,
    bounceColor: 'rgba(202, 102, 50, 0.44)',
    baseShadow: 'rgba(58, 18, 12, 0.68)',
    innerShadow: '#541c12',
    crease: 'rgba(114, 42, 22, 0.80)',
    earRim: EAR_HIGHLIGHT_COLOR,
    earSheen: EAR_SHEEN_COLOR,
    crustBlend: 1.15,
  },
};

let recipeSequence = 0;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function resolveLoafRadii(shape: LoafShape, rx: number, ry: number): [number, number] {
  if (shape === 'long') {
    return [rx * 1.12, ry * 0.78];
  }
  return [rx, ry];
}

function traceLoafPath(
  ctx: CanvasRenderingContext2D,
  shape: LoafShape,
  cx: number,
  cy: number,
  erx: number,
  ery: number,
): void {
  ctx.beginPath();
  if (shape === 'long') {
    // Gently tapered batard silhouette with softly narrowed tips.
    ctx.moveTo(cx - erx, cy);
    ctx.bezierCurveTo(
      cx - erx,
      cy - ery * 0.38,
      cx - erx * 0.56,
      cy - ery,
      cx,
      cy - ery,
    );
    ctx.bezierCurveTo(
      cx + erx * 0.56,
      cy - ery,
      cx + erx,
      cy - ery * 0.38,
      cx + erx,
      cy,
    );
    ctx.bezierCurveTo(
      cx + erx,
      cy + ery * 0.38,
      cx + erx * 0.56,
      cy + ery,
      cx,
      cy + ery,
    );
    ctx.bezierCurveTo(
      cx - erx * 0.56,
      cy + ery,
      cx - erx,
      cy + ery * 0.38,
      cx - erx,
      cy,
    );
    ctx.closePath();
    return;
  }
  ctx.ellipse(cx, cy, erx, ery, 0, 0, Math.PI * 2);
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(a: string, b: string, t: number): string {
  const k = clamp(t, 0, 1);
  const [ar, ag, ab] = parseHexRgb(a);
  const [br, bg, bb] = parseHexRgb(b);
  const r = Math.round(ar + (br - ar) * k);
  const g = Math.round(ag + (bg - ag) * k);
  const bl = Math.round(ab + (bb - ab) * k);
  return `rgb(${r}, ${g}, ${bl})`;
}

function hashRecipe(recipe: LoafRecipe): number {
  let h = 2166136261;
  const mix = (str: string) => {
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
  };
  mix(recipe.id || 'loaf');
  mix(recipe.shape);
  mix(recipe.doughColor);
  mix(recipe.bakeColor);
  for (const stroke of recipe.strokes) {
    mix(stroke.depth);
    for (const [x, y] of stroke.points) {
      h ^= Math.round(x * 1000) & 0xffff;
      h = Math.imul(h, 16777619);
      h ^= Math.round(y * 1000) & 0xffff;
      h = Math.imul(h, 16777619);
    }
  }
  return (h >>> 0) || 1;
}

/**
 * Resamples a polyline so even 2-point straight cuts expand smoothly along normals
 * with a natural lens-shaped bloom taper.
 */
function resamplePolyline(points: readonly [number, number][], minSamples = 14): [number, number][] {
  if (points.length === 0) return [];
  if (points.length === 1) {
    const [x, y] = points[0];
    return [
      [x - 1, y],
      [x, y],
      [x + 1, y],
    ];
  }

  const segLengths: number[] = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const len = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    segLengths.push(len);
    total += len;
  }

  if (total < 0.5) {
    const [x, y] = points[0];
    return [
      [x - 1, y],
      [x, y],
      [x + 1, y],
    ];
  }

  const count = Math.max(minSamples, points.length * 3);
  const out: [number, number][] = [];
  for (let s = 0; s <= count; s++) {
    const target = (s / count) * total;
    let acc = 0;
    let placed = false;
    for (let i = 0; i < segLengths.length; i++) {
      const seg = segLengths[i];
      if (acc + seg >= target || i === segLengths.length - 1) {
        const localT = seg > 0 ? clamp((target - acc) / seg, 0, 1) : 0;
        const a = points[i];
        const b = points[i + 1];
        out.push([a[0] + (b[0] - a[0]) * localT, a[1] + (b[1] - a[1]) * localT]);
        placed = true;
        break;
      }
      acc += seg;
    }
    if (!placed) {
      out.push(points[points.length - 1]);
    }
  }
  return out;
}

interface ExpandedStrokeGeometry {
  upperEdge: [number, number][];
  lowerEdge: [number, number][];
  centerline: [number, number][];
  maxHalfWidth: number;
}

function buildExpandedStroke(
  points: readonly NormPoint[],
  cx: number,
  cy: number,
  erx: number,
  ery: number,
  fullWidth: number,
): ExpandedStrokeGeometry | null {
  if (points.length === 0) return null;
  const raw: [number, number][] = points.map(([nx, ny]) => [cx + nx * erx, cy + ny * ery]);
  const centerline = resamplePolyline(raw, 16);
  const n = centerline.length;
  if (n < 2) return null;

  const cumDist: number[] = [0];
  for (let i = 1; i < n; i++) {
    const d = Math.hypot(
      centerline[i][0] - centerline[i - 1][0],
      centerline[i][1] - centerline[i - 1][1],
    );
    cumDist.push(cumDist[i - 1] + d);
  }
  const totalDist = cumDist[n - 1] || 1;

  const normals: [number, number][] = [];
  let sumNx = 0;
  let sumNy = 0;
  for (let i = 0; i < n; i++) {
    const prev = centerline[Math.max(0, i - 1)];
    const next = centerline[Math.min(n - 1, i + 1)];
    const tx = next[0] - prev[0];
    const ty = next[1] - prev[1];
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;
    normals.push([nx, ny]);
    sumNx += nx;
    sumNy += ny;
  }

  // Align the primary ear ridge with the upper-left kitchen light direction.
  const lightDot = sumNx * -0.4 + sumNy * -0.9;
  const sign = lightDot >= 0 ? 1 : -1;
  const halfWidth = fullWidth * 0.5;

  const upperEdge: [number, number][] = [];
  const lowerEdge: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const u = cumDist[i] / totalDist;
    const taper = Math.pow(Math.sin(Math.PI * u), 0.78);
    const offset = halfWidth * taper;
    const [px, py] = centerline[i];
    const nx = normals[i][0] * sign;
    const ny = normals[i][1] * sign;
    upperEdge.push([px + nx * offset, py + ny * offset]);
    lowerEdge.push([px - nx * offset, py - ny * offset]);
  }

  return { upperEdge, lowerEdge, centerline, maxHalfWidth: halfWidth };
}

function traceClosedRibbon(
  ctx: CanvasRenderingContext2D,
  upperEdge: readonly [number, number][],
  lowerEdge: readonly [number, number][],
): void {
  ctx.beginPath();
  ctx.moveTo(upperEdge[0][0], upperEdge[0][1]);
  for (let i = 1; i < upperEdge.length; i++) {
    ctx.lineTo(upperEdge[i][0], upperEdge[i][1]);
  }
  for (let i = lowerEdge.length - 1; i >= 0; i--) {
    ctx.lineTo(lowerEdge[i][0], lowerEdge[i][1]);
  }
  ctx.closePath();
}

function tracePolyline(ctx: CanvasRenderingContext2D, pts: readonly [number, number][]): void {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
}

function paintLoafDome(
  ctx: CanvasRenderingContext2D,
  recipe: LoafRecipe,
  cx: number,
  cy: number,
  erx: number,
  ery: number,
  bakeFactor: number,
): void {
  const dough = DOUGH_PALETTES[recipe.doughColor] ?? DOUGH_PALETTES.honey;
  const bake = BAKE_PALETTES[recipe.bakeColor] ?? BAKE_PALETTES.golden;
  const toast = clamp(bakeFactor * bake.crustBlend, 0, 1);

  // Soft contact shadow underneath the loaf.
  ctx.save();
  ctx.fillStyle = 'rgba(36, 20, 24, 0.34)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + ery * 0.86, erx * 0.96, ery * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(36, 20, 24, 0.22)';
  ctx.beginPath();
  ctx.ellipse(cx + erx * 0.04, cy + ery * 0.88, erx * 0.72, ery * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Outer crust / dough rim before the inner dome wash.
  const rimColor = mixHex(dough.rawEdge, bake.rim, bakeFactor);
  ctx.save();
  traceLoafPath(ctx, recipe.shape, cx, cy, erx, ery);
  ctx.fillStyle = rimColor;
  ctx.fill();

  // Inner dome clipped cleanly inside the loaf silhouette.
  ctx.clip();

  const lightStop = mixHex(dough.light, bake.rim, toast * 0.14);
  const midStop = mixHex(dough.mid, bake.rim, toast * 0.26);
  const darkStop = mixHex(dough.dark, bake.rim, toast * 0.62);

  const domeGrad = ctx.createRadialGradient(
    cx - erx * 0.14,
    cy - ery * 0.24,
    Math.min(erx, ery) * 0.12,
    cx,
    cy + ery * 0.08,
    Math.max(erx, ery) * 1.08,
  );
  domeGrad.addColorStop(0, lightStop);
  domeGrad.addColorStop(0.55, midStop);
  domeGrad.addColorStop(0.88, darkStop);
  domeGrad.addColorStop(1, rimColor);

  ctx.fillStyle = domeGrad;
  ctx.fillRect(cx - erx - 2, cy - ery - 2, erx * 2 + 4, ery * 2 + 4);

  // Warm upper crown highlight.
  ctx.fillStyle = `rgba(255, 224, 158, ${(bake.crownAlpha * (0.65 + 0.35 * bakeFactor)).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(cx - erx * 0.05, cy - ery * 0.42, erx * 0.66, ery * 0.28, -0.06, 0, Math.PI * 2);
  ctx.fill();

  // Warm terracotta bottom-right bounce.
  if (bakeFactor > 0.05) {
    ctx.save();
    ctx.globalAlpha *= bakeFactor;
    ctx.fillStyle = bake.bounceColor;
    ctx.beginPath();
    ctx.ellipse(cx + erx * 0.24, cy + ery * 0.56, erx * 0.46, ery * 0.22, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Roasted base shadow along the bottom contact edge.
  const baseGrad = ctx.createLinearGradient(cx, cy + ery * 0.36, cx, cy + ery);
  baseGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  baseGrad.addColorStop(1, bakeFactor > 0.05 ? bake.baseShadow : 'rgba(92, 66, 48, 0.24)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(cx - erx - 2, cy + ery * 0.34, erx * 2 + 4, ery * 0.7);

  ctx.restore();

  // Dark ink rim contour matching Porchlight illustration linework.
  ctx.save();
  traceLoafPath(ctx, recipe.shape, cx, cy, erx, ery);
  ctx.strokeStyle = INK_COLOR;
  ctx.lineWidth = clamp(Math.min(erx, ery) * 0.05, 1.4, 2.8);
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function paintScoreMarks(
  ctx: CanvasRenderingContext2D,
  recipe: LoafRecipe,
  cx: number,
  cy: number,
  rx: number,
  erx: number,
  ery: number,
  expansion: number,
  showPreview: boolean,
): void {
  if (!recipe.strokes || recipe.strokes.length === 0) return;

  const dough = DOUGH_PALETTES[recipe.doughColor] ?? DOUGH_PALETTES.honey;
  const bake = BAKE_PALETTES[recipe.bakeColor] ?? BAKE_PALETTES.golden;

  for (const stroke of recipe.strokes) {
    if (!stroke.points || stroke.points.length === 0) continue;

    const targetWidth = stroke.depth === 'deep' ? rx * 0.14 : rx * 0.06;

    if (showPreview && expansion < 1) {
      const previewGeom = buildExpandedStroke(stroke.points, cx, cy, erx, ery, targetWidth);
      if (previewGeom) {
        ctx.save();
        traceClosedRibbon(ctx, previewGeom.upperEdge, previewGeom.lowerEdge);
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = 'rgba(255, 240, 200, 0.56)';
        ctx.lineWidth = 1.25;
        ctx.stroke();
        ctx.restore();
      }
    }

    if (expansion <= 0) {
      const rawPts = resamplePolyline(
        stroke.points.map(([nx, ny]) => [cx + nx * erx, cy + ny * ery] as [number, number]),
        10,
      );
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      tracePolyline(ctx, rawPts);
      ctx.strokeStyle = 'rgba(88, 56, 36, 0.52)';
      ctx.lineWidth = stroke.depth === 'deep' ? Math.max(2, rx * 0.028) : Math.max(1.2, rx * 0.016);
      ctx.stroke();

      ctx.translate(-0.75, -0.75);
      tracePolyline(ctx, rawPts);
      ctx.strokeStyle = 'rgba(255, 244, 218, 0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
      continue;
    }

    const geom = buildExpandedStroke(
      stroke.points,
      cx,
      cy,
      erx,
      ery,
      targetWidth * expansion,
    );
    if (!geom) continue;

    const { upperEdge, lowerEdge, centerline } = geom;

    if (stroke.depth === 'deep') {
      // Recessed warm crumb fill.
      const first = upperEdge[0];
      const last = upperEdge[upperEdge.length - 1];
      const midIdx = Math.floor(centerline.length / 2);
      const midUpper = upperEdge[midIdx];
      const midLower = lowerEdge[midIdx];
      const crumbGrad = ctx.createLinearGradient(
        midUpper[0],
        midUpper[1],
        midLower[0],
        midLower[1],
      );
      crumbGrad.addColorStop(0, bake.innerShadow);
      crumbGrad.addColorStop(0.32, dough.crumbMid);
      crumbGrad.addColorStop(0.85, dough.crumbLight);
      crumbGrad.addColorStop(1, EAR_HIGHLIGHT_COLOR);

      ctx.save();
      traceClosedRibbon(ctx, upperEdge, lowerEdge);
      ctx.fillStyle = crumbGrad;
      ctx.fill();

      // Inner shadow edge tucked beneath the lifted crust ear.
      ctx.clip();
      tracePolyline(ctx, upperEdge);
      ctx.strokeStyle = bake.innerShadow;
      ctx.lineWidth = Math.max(1.4, targetWidth * expansion * 0.34);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Subtle central fissure crease.
      tracePolyline(ctx, centerline);
      ctx.strokeStyle = bake.crease;
      ctx.lineWidth = Math.max(0.9, rx * 0.015 * expansion);
      ctx.stroke();
      ctx.restore();

      // Crisp toasted ear highlight along the lifted rim.
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      tracePolyline(ctx, upperEdge);
      ctx.strokeStyle = bake.earRim;
      ctx.lineWidth = Math.max(1.5, rx * 0.036 * expansion);
      ctx.stroke();

      tracePolyline(ctx, upperEdge);
      ctx.strokeStyle = bake.earSheen;
      ctx.lineWidth = Math.max(0.8, rx * 0.018 * expansion);
      ctx.stroke();

      // Subtle shadow anchor at stroke tips.
      ctx.fillStyle = bake.innerShadow;
      ctx.beginPath();
      ctx.arc(first[0], first[1], Math.max(0.8, rx * 0.012), 0, Math.PI * 2);
      ctx.arc(last[0], last[1], Math.max(0.8, rx * 0.012), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      // Narrower shallow split with delicate pale crumb.
      ctx.save();
      traceClosedRibbon(ctx, upperEdge, lowerEdge);
      ctx.fillStyle = dough.crumbLight;
      ctx.fill();
      ctx.strokeStyle = bake.crease;
      ctx.lineWidth = Math.max(0.8, rx * 0.012);
      ctx.stroke();

      tracePolyline(ctx, upperEdge);
      ctx.strokeStyle = bake.earSheen;
      ctx.lineWidth = Math.max(0.8, rx * 0.016 * expansion);
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }
  }
}

function paintFlourAndBlisters(
  ctx: CanvasRenderingContext2D,
  recipe: LoafRecipe,
  cx: number,
  cy: number,
  rx: number,
  erx: number,
  ery: number,
  bakedIntensity: number,
): void {
  const rng = mulberry32(hashRecipe(recipe));
  const scale = clamp(rx / 56, 0.45, 2.2);

  // Tiny crust blisters.
  const blisterCount = 16;
  for (let i = 0; i < blisterCount; i++) {
    const angle = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * 0.86;
    const bx = cx + Math.cos(angle) * rad * erx;
    const by = cy + Math.sin(angle) * rad * ery;
    const br = (0.9 + rng() * 1.6) * scale;
    const rot = rng() * Math.PI;
    ctx.fillStyle =
      i % 2 === 0
        ? `rgba(128, 48, 24, ${(0.12 + 0.16 * bakedIntensity).toFixed(2)})`
        : `rgba(255, 214, 140, ${(0.16 + 0.14 * bakedIntensity).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(bx, by, br * 1.25, br * 0.8, rot, 0, Math.PI * 2);
    ctx.fill();
  }

  // Seeded flour stippling across the upper crust.
  const flourCount = 40;
  for (let i = 0; i < flourCount; i++) {
    const angle = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * 0.88;
    const fx = cx + Math.cos(angle) * rad * erx;
    const fy = cy + Math.sin(angle) * rad * ery - ery * 0.05;
    const fr = (0.65 + rng() * 1.35) * scale;
    const alpha = 0.22 + rng() * 0.28;
    ctx.fillStyle = `rgba(255, 246, 224, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(fx, fy, fr * 1.2, fr * 0.85, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Paints a sourdough loaf (unbaked preview, animated bloom, or baked loaf) centered at `(cx, cy)`.
 */
export function paintBakedLoaf(
  ctx: CanvasRenderingContext2D,
  recipe: LoafRecipe,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  options?: PaintLoafOptions,
): void {
  const [erx, ery] = resolveLoafRadii(recipe.shape, rx, ry);
  const expansion = clamp(options?.expansion ?? (options?.baked ? 1 : 0), 0, 1.25);
  const bakeFactor = options?.baked ? 1 : clamp(expansion, 0, 1);

  if (!options?.marksOnly) {
    paintLoafDome(ctx, recipe, cx, cy, erx, ery, bakeFactor);
  }

  ctx.save();
  traceLoafPath(ctx, recipe.shape, cx, cy, erx, ery);
  ctx.clip();

  paintScoreMarks(
    ctx,
    recipe,
    cx,
    cy,
    rx,
    erx,
    ery,
    expansion,
    Boolean(options?.showPreview && expansion < 1),
  );

  if (options?.showFlour !== false) {
    paintFlourAndBlisters(ctx, recipe, cx, cy, rx, erx, ery, bakeFactor);
  }

  ctx.restore();
}

function makeButton(label: string, classes: string): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = classes;
  btn.textContent = label;
  return btn;
}

function cloneStrokes(strokes: readonly LoafStroke[] | undefined): LoafStroke[] {
  if (!strokes || !Array.isArray(strokes)) return [];
  return strokes.slice(0, MAX_LOAF_STROKES).map((s: LoafStroke) => ({
    depth: s.depth === 'shallow' ? 'shallow' : 'deep',
    points: s.points.map((p: NormPoint) => clampToLoafEllipse([p[0], p[1]])),
  }));
}

function strokesMatchStencil(strokes: readonly LoafStroke[], stencilStrokes: readonly LoafStroke[]): boolean {
  if (strokes.length !== stencilStrokes.length) return false;
  for (let i = 0; i < strokes.length; i++) {
    const a = strokes[i];
    const b = stencilStrokes[i];
    if (a.depth !== b.depth || a.points.length !== b.points.length) return false;
    for (let j = 0; j < a.points.length; j++) {
      if (
        Math.abs(a.points[j][0] - b.points[j][0]) > 0.002 ||
        Math.abs(a.points[j][1] - b.points[j][1]) > 0.002
      ) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Mounts the Bread Bench sourdough scoring station inside `root`.
 */
export function mountBreadBench(root: HTMLElement, hooks: BreadBenchHooks): BreadBenchHandle {
  const cleanups: Array<() => void> = [];
  let disposed = false;
  let rafId = 0;

  let shape: LoafShape = hooks.initialRecipe?.shape ?? 'round';
  let doughColor: LoafDoughColor = hooks.initialRecipe?.doughColor ?? 'honey';
  let bakeColor: LoafBakeColor = hooks.initialRecipe?.bakeColor ?? 'golden';
  let activeDepth: StrokeDepth = 'deep';
  let strokes: LoafStroke[] = cloneStrokes(hooks.initialRecipe?.strokes);
  let cursor: NormPoint = [0, 0];
  let pendingStart: NormPoint | null = null;
  let isBaking = false;
  let bakeExpansion = 0;

  // Pointer drag state
  let dragging = false;
  let activePointerId: number | null = null;
  let dragStartClient: [number, number] = [0, 0];
  let dragMoved = false;
  let rawDragPoints: NormPoint[] = [];

  function listen<K extends keyof HTMLElementEventMap>(
    target: HTMLElement,
    type: K,
    handler: (event: HTMLElementEventMap[K]) => void,
  ): void {
    target.addEventListener(type, handler);
    cleanups.push(() => target.removeEventListener(type, handler));
  }

  // --- DOM assembly (pure createElement, no innerHTML) ---
  const benchEl = document.createElement('section');
  benchEl.className = 'pl-bench';
  benchEl.setAttribute('aria-label', 'Bread bench scoring station');

  function makeChipGroup<T extends string>(
    labelText: string,
    options: readonly { value: T; label: string }[],
    onSelect: (value: T) => void,
  ): { group: HTMLDivElement; buttons: Map<T, HTMLButtonElement> } {
    const group = document.createElement('div');
    group.className = 'pl-bench-group';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', labelText);

    const label = document.createElement('span');
    label.className = 'pl-bench-label';
    label.textContent = labelText;
    group.append(label);

    const buttons = new Map<T, HTMLButtonElement>();
    for (const opt of options) {
      const btn = makeButton(opt.label, 'pl-btn pl-btn-small');
      btn.setAttribute('aria-pressed', 'false');
      listen(btn, 'click', () => {
        if (isBaking || disposed) return;
        onSelect(opt.value);
      });
      buttons.set(opt.value, btn);
      group.append(btn);
    }
    return { group, buttons };
  }

  const shapeGroup = makeChipGroup('Shape', SHAPE_OPTIONS, (v) => {
    shape = v;
    syncAndRender();
  });
  const doughGroup = makeChipGroup('Dough', DOUGH_OPTIONS, (v) => {
    doughColor = v;
    syncAndRender();
  });
  const bakeGroup = makeChipGroup('Bake', BAKE_OPTIONS, (v) => {
    bakeColor = v;
    syncAndRender();
  });
  const depthGroup = makeChipGroup('Depth', DEPTH_OPTIONS, (v) => {
    activeDepth = v;
    syncAndRender();
  });

  const topControlsRow = document.createElement('div');
  topControlsRow.className = 'pl-bench-row';
  topControlsRow.append(shapeGroup.group, doughGroup.group);

  const midControlsRow = document.createElement('div');
  midControlsRow.className = 'pl-bench-row';
  midControlsRow.append(bakeGroup.group, depthGroup.group);

  const stencilGroup = document.createElement('div');
  stencilGroup.className = 'pl-bench-group';
  stencilGroup.setAttribute('role', 'group');
  stencilGroup.setAttribute('aria-label', 'Stencils');
  const stencilLabel = document.createElement('span');
  stencilLabel.className = 'pl-bench-label';
  stencilLabel.textContent = 'Stencils';
  stencilGroup.append(stencilLabel);

  const stencilButtons = new Map<string, HTMLButtonElement>();
  for (const stencil of STENCILS) {
    const btn = makeButton(stencil.label, 'pl-btn pl-btn-small');
    btn.setAttribute('aria-pressed', 'false');
    listen(btn, 'click', () => {
      if (isBaking || disposed) return;
      strokes = cloneStrokes(stencil.strokes);
      pendingStart = null;
      syncAndRender();
    });
    stencilButtons.set(stencil.id, btn);
    stencilGroup.append(btn);
  }

  const stencilRow = document.createElement('div');
  stencilRow.className = 'pl-bench-row';
  stencilRow.append(stencilGroup);

  const canvas = document.createElement('canvas');
  canvas.className = 'pl-bench-canvas';
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  canvas.setAttribute(
    'aria-label',
    'Sourdough scoring canvas. Drag to draw, click start and end, or use arrow keys and Enter.',
  );

  const statusEl = document.createElement('p');
  statusEl.className = 'pl-bench-status';
  statusEl.setAttribute('role', 'status');
  statusEl.setAttribute('aria-live', 'polite');

  const actionsRow = document.createElement('div');
  actionsRow.className = 'pl-bench-actions';

  const undoBtn = makeButton('Undo stroke', 'pl-btn pl-btn-small');
  const clearBtn = makeButton('Clear', 'pl-btn pl-btn-small');
  const skipBtn = makeButton('Skip to preset', 'pl-btn pl-btn-small');
  const bakeEatBtn = makeButton('Bake & eat slice', 'pl-btn pl-btn-small pl-btn-primary');
  const bakeSaveBtn = makeButton('Bake & save', 'pl-btn pl-btn-small');
  const closeBtn = makeButton('Close', 'pl-btn pl-btn-small');

  actionsRow.append(undoBtn, clearBtn, skipBtn, bakeEatBtn, bakeSaveBtn, closeBtn);

  benchEl.append(
    topControlsRow,
    midControlsRow,
    stencilRow,
    canvas,
    statusEl,
    actionsRow,
  );
  root.append(benchEl);

  function buildDraftRecipe(): LoafRecipe {
    return {
      id: `draft-${shape}-${doughColor}-${bakeColor}`,
      shape,
      doughColor,
      bakeColor,
      strokes: cloneStrokes(strokes),
      bakedAt: 0,
    };
  }

  function toNormPoint(clientX: number, clientY: number): NormPoint {
    const rect = canvas.getBoundingClientRect();
    const width = rect.width > 0 ? rect.width : CANVAS_WIDTH;
    const height = rect.height > 0 ? rect.height : CANVAS_HEIGHT;
    const canvasX = ((clientX - rect.left) / width) * CANVAS_WIDTH;
    const canvasY = ((clientY - rect.top) / height) * CANVAS_HEIGHT;
    const [erx, ery] = resolveLoafRadii(shape, LOAF_RX, LOAF_RY);
    return clampToLoafEllipse([(canvasX - LOAF_CX) / erx, (canvasY - LOAF_CY) / ery]);
  }

  function commitCut(rawPoints: readonly NormPoint[], depth: StrokeDepth): void {
    if (strokes.length >= MAX_LOAF_STROKES) return;
    const simplified = simplifyStroke(rawPoints);
    if (simplified.length >= 2) {
      strokes.push({ depth, points: simplified });
    }
  }

  function renderCanvas(): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Warm wood bread-bench backdrop.
    const bgGrad = ctx.createRadialGradient(
      LOAF_CX,
      LOAF_CY - 12,
      20,
      LOAF_CX,
      LOAF_CY,
      190,
    );
    bgGrad.addColorStop(0, '#4d383e');
    bgGrad.addColorStop(1, '#2b1e23');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    const recipe = buildDraftRecipe();
    paintBakedLoaf(ctx, recipe, LOAF_CX, LOAF_CY, LOAF_RX, LOAF_RY, {
      baked: isBaking,
      expansion: bakeExpansion,
      showPreview: !isBaking,
      showFlour: true,
    });

    if (isBaking) return;

    const [erx, ery] = resolveLoafRadii(shape, LOAF_RX, LOAF_RY);

    // Live in-progress drag path.
    if (rawDragPoints.length >= 2) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(LOAF_CX + rawDragPoints[0][0] * erx, LOAF_CY + rawDragPoints[0][1] * ery);
      for (let i = 1; i < rawDragPoints.length; i++) {
        ctx.lineTo(LOAF_CX + rawDragPoints[i][0] * erx, LOAF_CY + rawDragPoints[i][1] * ery);
      }
      ctx.strokeStyle = 'rgba(255, 244, 214, 0.85)';
      ctx.lineWidth = activeDepth === 'deep' ? 3 : 1.8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    }

    // Pending start dot + dashed guide line to current cursor.
    if (pendingStart !== null) {
      const sx = LOAF_CX + pendingStart[0] * erx;
      const sy = LOAF_CY + pendingStart[1] * ery;
      const tx = LOAF_CX + cursor[0] * erx;
      const ty = LOAF_CY + cursor[1] * ery;

      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(255, 224, 154, 0.78)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#ffc077';
      ctx.strokeStyle = INK_COLOR;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Scoring crosshair cursor.
    const cxPos = LOAF_CX + cursor[0] * erx;
    const cyPos = LOAF_CY + cursor[1] * ery;
    ctx.save();
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cxPos - 7, cyPos);
    ctx.lineTo(cxPos + 7, cyPos);
    ctx.moveTo(cxPos, cyPos - 7);
    ctx.lineTo(cxPos, cyPos + 7);
    ctx.stroke();

    ctx.strokeStyle = '#fff1d1';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cxPos - 6, cyPos);
    ctx.lineTo(cxPos + 6, cyPos);
    ctx.moveTo(cxPos, cyPos - 6);
    ctx.lineTo(cxPos, cyPos + 6);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cxPos, cyPos, 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function syncControls(): void {
    for (const [val, btn] of shapeGroup.buttons) {
      btn.setAttribute('aria-pressed', String(val === shape));
      btn.disabled = isBaking;
    }
    for (const [val, btn] of doughGroup.buttons) {
      btn.setAttribute('aria-pressed', String(val === doughColor));
      btn.disabled = isBaking;
    }
    for (const [val, btn] of bakeGroup.buttons) {
      btn.setAttribute('aria-pressed', String(val === bakeColor));
      btn.disabled = isBaking;
    }
    for (const [val, btn] of depthGroup.buttons) {
      btn.setAttribute('aria-pressed', String(val === activeDepth));
      btn.disabled = isBaking;
    }
    for (const stencil of STENCILS) {
      const btn = stencilButtons.get(stencil.id);
      if (btn) {
        btn.setAttribute('aria-pressed', String(strokesMatchStencil(strokes, stencil.strokes)));
        btn.disabled = isBaking;
      }
    }

    undoBtn.disabled = isBaking || (strokes.length === 0 && pendingStart === null);
    clearBtn.disabled = isBaking || (strokes.length === 0 && pendingStart === null);
    skipBtn.disabled = isBaking;
    bakeEatBtn.disabled = isBaking;
    bakeSaveBtn.disabled = isBaking;
    closeBtn.disabled = isBaking;

    const countText = `${strokes.length} / ${MAX_LOAF_STROKES} cuts`;
    const cursorHint = pendingStart
      ? `Start placed at (${pendingStart[0].toFixed(2)}, ${pendingStart[1].toFixed(2)}) — click end or press Enter (Esc cancels)`
      : strokes.length >= MAX_LOAF_STROKES
        ? 'Maximum cuts reached — undo or bake'
        : `Depth: ${activeDepth} · Cursor (${cursor[0].toFixed(2)}, ${cursor[1].toFixed(2)})`;
    statusEl.textContent = `${countText} · ${cursorHint} · ${CHALLENGE_HINT}`;
  }

  function syncAndRender(): void {
    syncControls();
    renderCanvas();
  }

  function triggerBake(eatNow: boolean): void {
    if (isBaking || disposed) return;
    pendingStart = null;
    rawDragPoints = [];
    dragging = false;

    const recipe: LoafRecipe = {
      id: `loaf-${Date.now().toString(36)}-${++recipeSequence}`,
      shape,
      doughColor,
      bakeColor,
      strokes: cloneStrokes(strokes),
      bakedAt: Date.now(),
    };

    if (hooks.reducedMotion) {
      bakeExpansion = 1;
      renderCanvas();
      void hooks.onBake(recipe, eatNow);
      return;
    }

    isBaking = true;
    bakeExpansion = 0;
    syncAndRender();

    const getNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const startAt = getNow();

    const step = (ts: number) => {
      if (disposed) return;
      const now = ts > 0 ? ts : getNow();
      const progress = clamp((now - startAt) / BAKE_DURATION_MS, 0, 1);
      bakeExpansion = 1 - Math.pow(1 - progress, 3);
      renderCanvas();

      if (progress < 1) {
        rafId = requestAnimationFrame(step);
        return;
      }

      rafId = 0;
      bakeExpansion = 1;
      isBaking = false;
      syncAndRender();
      void hooks.onBake(recipe, eatNow);
    };

    rafId = requestAnimationFrame(step);
  }

  // --- Pointer drawing & click start/end ---
  listen(canvas, 'pointerdown', (e) => {
    if (isBaking || disposed) return;
    if (e.button !== undefined && e.button !== 0) return;

    canvas.focus();
    const pt = toNormPoint(e.clientX, e.clientY);
    cursor = pt;
    dragging = true;
    activePointerId = e.pointerId;
    dragStartClient = [e.clientX, e.clientY];
    dragMoved = false;
    rawDragPoints = [pt];

    try {
      canvas.setPointerCapture?.(e.pointerId);
    } catch {
      // Synthetic events in tests may not map to an active pointer id.
    }
    syncAndRender();
  });

  listen(canvas, 'pointermove', (e) => {
    if (!dragging || e.pointerId !== activePointerId || isBaking || disposed) return;
    const pt = toNormPoint(e.clientX, e.clientY);
    cursor = pt;

    const clientDist = Math.hypot(e.clientX - dragStartClient[0], e.clientY - dragStartClient[1]);
    const normDist = Math.hypot(pt[0] - rawDragPoints[0][0], pt[1] - rawDragPoints[0][1]);
    if (clientDist >= 6 || normDist >= 0.04) {
      dragMoved = true;
    }

    const last = rawDragPoints[rawDragPoints.length - 1];
    if (!last || Math.hypot(pt[0] - last[0], pt[1] - last[1]) > 0.015) {
      rawDragPoints.push(pt);
    }
    renderCanvas();
  });

  const finishPointer = (e: PointerEvent, canceled: boolean) => {
    if (!dragging || e.pointerId !== activePointerId) return;
    dragging = false;
    activePointerId = null;

    try {
      if (canvas.hasPointerCapture?.(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore synthetic pointer release errors.
    }

    if (canceled || isBaking || disposed) {
      rawDragPoints = [];
      syncAndRender();
      return;
    }

    const pt = toNormPoint(e.clientX, e.clientY);
    cursor = pt;

    if (dragMoved) {
      rawDragPoints.push(pt);
      commitCut(rawDragPoints, activeDepth);
      pendingStart = null;
    } else if (strokes.length < MAX_LOAF_STROKES) {
      if (pendingStart === null) {
        pendingStart = pt;
      } else {
        commitCut([pendingStart, pt], activeDepth);
        pendingStart = null;
      }
    }

    rawDragPoints = [];
    syncAndRender();
  };

  listen(canvas, 'pointerup', (e) => finishPointer(e, false));
  listen(canvas, 'pointercancel', (e) => finishPointer(e, true));

  // --- Keyboard crosshair scoring ---
  listen(canvas, 'keydown', (e) => {
    if (isBaking || disposed) return;

    switch (e.key) {
      case 'ArrowLeft':
        e.preventDefault();
        cursor = clampToLoafEllipse([cursor[0] - KEY_STEP, cursor[1]]);
        syncAndRender();
        break;
      case 'ArrowRight':
        e.preventDefault();
        cursor = clampToLoafEllipse([cursor[0] + KEY_STEP, cursor[1]]);
        syncAndRender();
        break;
      case 'ArrowUp':
        e.preventDefault();
        cursor = clampToLoafEllipse([cursor[0], cursor[1] - KEY_STEP]);
        syncAndRender();
        break;
      case 'ArrowDown':
        e.preventDefault();
        cursor = clampToLoafEllipse([cursor[0], cursor[1] + KEY_STEP]);
        syncAndRender();
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (strokes.length < MAX_LOAF_STROKES) {
          if (pendingStart === null) {
            pendingStart = [cursor[0], cursor[1]];
          } else {
            commitCut([pendingStart, cursor], activeDepth);
            pendingStart = null;
          }
          syncAndRender();
        }
        break;
      case 'd':
      case 'D':
        e.preventDefault();
        activeDepth = activeDepth === 'deep' ? 'shallow' : 'deep';
        syncAndRender();
        break;
      case 'Escape':
        if (pendingStart !== null) {
          e.preventDefault();
          pendingStart = null;
          syncAndRender();
        }
        break;
    }
  });

  // --- Action buttons ---
  listen(undoBtn, 'click', () => {
    if (isBaking || disposed) return;
    if (pendingStart !== null) {
      pendingStart = null;
    } else if (strokes.length > 0) {
      strokes.pop();
    }
    syncAndRender();
  });

  listen(clearBtn, 'click', () => {
    if (isBaking || disposed) return;
    strokes = [];
    pendingStart = null;
    rawDragPoints = [];
    syncAndRender();
  });

  listen(skipBtn, 'click', () => {
    if (isBaking || disposed) return;
    const preset = STENCILS.find((s) => s.id === 'three_ray_sun') ?? STENCILS[0];
    strokes = cloneStrokes(preset.strokes);
    pendingStart = null;
    syncAndRender();
    bakeEatBtn.focus();
  });

  listen(bakeEatBtn, 'click', () => triggerBake(true));
  listen(bakeSaveBtn, 'click', () => triggerBake(false));
  listen(closeBtn, 'click', () => {
    if (isBaking || disposed) return;
    hooks.onClose();
  });

  syncAndRender();

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      for (const cleanup of cleanups.splice(0)) {
        cleanup();
      }
      benchEl.remove();
    },
  };
}
