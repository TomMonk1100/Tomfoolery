import type { FaceMark, FaceRecipe, SkinUndertone } from '../../sim/appearance';
import { REST_POSE, type MotionPose } from '../../motion';
import { resolveSideCoord, type Facing, type SolvedSkeleton } from './skeleton';

export type ExpressionId = 'calm' | 'warm_smile' | 'surprised' | 'focused' | 'sleepy';
export type LightKey = 'dawn' | 'noon' | 'afternoon' | 'dusk' | 'night';

export interface SkinPalette {
  base: string;
  mid: string;
  shadow: string;
  highlight: string;
  blush: string;
  crease: string;
}

export interface PaintFaceOptions {
  facing?: Facing;
  expression?: ExpressionId;
  lightKey?: LightKey;
  motionPose?: MotionPose;
}

const INK = '#392c36';
const DEFAULT_EYE_HEX = '#4a2a1d';

interface RGB {
  r: number;
  g: number;
  b: number;
}

function finiteOr(v: number | undefined, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function clamp(v: number, lo: number, hi: number): number {
  const n = finiteOr(v, lo);
  return n < lo ? lo : n > hi ? hi : n;
}

function clamp01(v: number, fallback = 0.5): number {
  return clamp(finiteOr(v, fallback), 0, 1);
}

// Optional fine adjustments are centered so older recipes keep their proportions.
function adjustment(value?: number): number {
  return clamp01(finiteOr(value, 0.5)) * 2 - 1;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function sanitizeHex(hex: string | undefined, fallback = DEFAULT_EYE_HEX): string {
  if (typeof hex !== 'string') return fallback;
  const trimmed = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

function parseHex(hex: string): RGB {
  const clean = sanitizeHex(hex, '#c88c64').slice(1);
  const n = parseInt(clean, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function toHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function mixHex(a: string, b: string, t: number): string {
  const w = clamp01(t, 0.5);
  const ca = parseHex(a);
  const cb = parseHex(b);
  return toHex(lerp(ca.r, cb.r, w), lerp(ca.g, cb.g, w), lerp(ca.b, cb.b, w));
}

function scaleLuminance(hex: string, factor: number): string {
  const { r, g, b } = parseHex(hex);
  const f = clamp(factor, 0.5, 1.4);
  return toHex(r * f, g * f, b * f);
}

function rgba(hex: string, alpha: number): string {
  const { r, g, b } = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${clamp01(alpha, 1).toFixed(3)})`;
}

// Calibrated 5-stop skin depth ramps matching Porchlight's 24 skin swatches.
const SKIN_RAMPS: Record<SkinUndertone, readonly [string, string, string, string, string]> = {
  warm: ['#fde6cf', '#f0c193', '#d79662', '#9f6138', '#482a1c'],
  neutral: ['#f6dac0', '#e5b890', '#c78f68', '#8d5b3e', '#4d3023'],
  cool: ['#f8dfd7', '#e8b9a9', '#c98b76', '#925a48', '#56322b'],
  olive: ['#edd3ae', '#dbc08c', '#ba925e', '#7f5b39', '#4a3222'],
};

function sampleRamp(stops: readonly string[], t: number): string {
  const u = clamp01(t, 0.35) * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(u));
  return mixHex(stops[idx], stops[idx + 1], u - idx);
}

/**
 * Resolves a full painterly skin palette from skin depth, undertone, and time-of-day key.
 * Night dimming is capped at <= 14% so face features and likeness remain unmistakably readable.
 */
export function resolveSkinPalette(
  depth: number,
  undertone: SkinUndertone,
  lightKey: LightKey = 'afternoon',
): SkinPalette {
  const d = clamp01(depth, 0.35);
  const ramp = SKIN_RAMPS[undertone] ?? SKIN_RAMPS.neutral;
  const rawBase = sampleRamp(ramp, d);

  // Build harmonious warm-plum / terracotta shadows and golden-peach highlights.
  const shadowAnchor = undertone === 'cool' ? '#3f222a' : undertone === 'olive' ? '#3a2722' : '#462524';
  const rawMid = mixHex(rawBase, shadowAnchor, lerp(0.14, 0.22, d));
  const rawShadow = mixHex(rawBase, shadowAnchor, lerp(0.32, 0.48, d));

  const highlightLift = undertone === 'cool' ? '#fff0ea' : '#ffe6be';
  const rawHighlight = mixHex(rawBase, highlightLift, lerp(0.42, 0.34, d));

  const blushTarget =
    undertone === 'cool' ? '#c86068' : undertone === 'olive' ? '#c46b54' : '#d2634c';
  const rawBlush = mixHex(rawBase, blushTarget, lerp(0.42, 0.56, d));

  const rawCrease = mixHex(rawBase, '#381e27', lerp(0.48, 0.62, d));

  // Subtle light-key tinting; night dims gently (max ~12% luminance reduction <= 14% cap).
  if (lightKey === 'noon') {
    return {
      base: scaleLuminance(rawBase, 1.02),
      mid: scaleLuminance(rawMid, 1.01),
      shadow: rawShadow,
      highlight: scaleLuminance(rawHighlight, 1.03),
      blush: rawBlush,
      crease: rawCrease,
    };
  }
  if (lightKey === 'dawn') {
    const tint = '#e7c9da';
    return {
      base: mixHex(rawBase, tint, 0.08),
      mid: mixHex(rawMid, '#c49cb6', 0.09),
      shadow: mixHex(rawShadow, '#5b4b70', 0.12),
      highlight: mixHex(rawHighlight, '#ffe8e0', 0.14),
      blush: mixHex(rawBlush, '#df7888', 0.12),
      crease: mixHex(rawCrease, '#422c44', 0.10),
    };
  }
  if (lightKey === 'dusk') {
    return {
      base: mixHex(rawBase, '#ffb870', 0.09),
      mid: mixHex(rawMid, '#e0894f', 0.08),
      shadow: mixHex(rawShadow, '#48283c', 0.10),
      highlight: mixHex(rawHighlight, '#ffd68a', 0.18),
      blush: mixHex(rawBlush, '#d96248', 0.14),
      crease: mixHex(rawCrease, '#43232c', 0.08),
    };
  }
  if (lightKey === 'night') {
    // Cool moonlit cast while keeping face darkening strictly capped (~12% dim <= 14% cap).
    const dim = 0.91;
    return {
      base: scaleLuminance(mixHex(rawBase, '#8aa0d6', 0.08), dim),
      mid: scaleLuminance(mixHex(rawMid, '#7488be', 0.09), dim),
      shadow: scaleLuminance(mixHex(rawShadow, '#4a578a', 0.14), 0.93),
      highlight: scaleLuminance(mixHex(rawHighlight, '#b8ccf2', 0.12), 0.92),
      blush: scaleLuminance(mixHex(rawBlush, '#8872a8', 0.10), dim),
      crease: scaleLuminance(mixHex(rawCrease, '#323654', 0.10), 0.95),
    };
  }

  // 'afternoon'
  return {
    base: mixHex(rawBase, '#ffd89e', 0.05),
    mid: rawMid,
    shadow: mixHex(rawShadow, '#4a2934', 0.06),
    highlight: mixHex(rawHighlight, '#ffe8b2', 0.12),
    blush: rawBlush,
    crease: rawCrease,
  };
}

interface ContourSpec {
  rxScale: number;
  ryScale: number;
  crownY: number;
  templeY: number;
  templeW: number;
  cheekY: number;
  cheekW: number;
  jawY: number;
  jawW: number;
  chinY: number;
  chinW: number;
  crownHandle: number;
  jawCornerPull: number;
}

const CONTOUR_SPECS: Record<FaceRecipe['shape'], ContourSpec> = {
  oval: {
    rxScale: 1.0,
    ryScale: 1.0,
    crownY: -1.0,
    templeY: -0.58,
    templeW: 0.90,
    cheekY: 0.02,
    cheekW: 0.99,
    jawY: 0.58,
    jawW: 0.72,
    chinY: 1.0,
    chinW: 0.32,
    crownHandle: 0.56,
    jawCornerPull: 0.16,
  },
  round: {
    rxScale: 1.09,
    ryScale: 0.91,
    crownY: -0.98,
    templeY: -0.54,
    templeW: 0.96,
    cheekY: 0.04,
    cheekW: 1.08,
    jawY: 0.58,
    jawW: 0.92,
    chinY: 0.98,
    chinW: 0.48,
    crownHandle: 0.62,
    jawCornerPull: 0.18,
  },
  square: {
    rxScale: 1.04,
    ryScale: 0.98,
    crownY: -0.98,
    templeY: -0.60,
    templeW: 0.99,
    cheekY: 0.04,
    cheekW: 1.00,
    jawY: 0.72,
    jawW: 0.94,
    chinY: 0.96,
    chinW: 0.56,
    crownHandle: 0.64,
    jawCornerPull: 0.24,
  },
  heart: {
    rxScale: 1.0,
    ryScale: 1.02,
    crownY: -1.0,
    templeY: -0.56,
    templeW: 1.06,
    cheekY: -0.04,
    cheekW: 1.02,
    jawY: 0.54,
    jawW: 0.60,
    chinY: 1.05,
    chinW: 0.14,
    crownHandle: 0.60,
    jawCornerPull: 0.10,
  },
  long: {
    rxScale: 0.88,
    ryScale: 1.14,
    crownY: -1.02,
    templeY: -0.58,
    templeW: 0.92,
    cheekY: 0.02,
    cheekW: 0.93,
    jawY: 0.62,
    jawW: 0.72,
    chinY: 1.04,
    chinW: 0.30,
    crownHandle: 0.52,
    jawCornerPull: 0.15,
  },
  diamond: {
    rxScale: 1.02,
    ryScale: 1.01,
    crownY: -1.0,
    templeY: -0.58,
    templeW: 0.76,
    cheekY: 0.02,
    cheekW: 1.13,
    jawY: 0.58,
    jawW: 0.56,
    chinY: 1.03,
    chinW: 0.16,
    crownHandle: 0.44,
    jawCornerPull: 0.10,
  },
  pear: {
    rxScale: 1.03,
    ryScale: 1.0,
    crownY: -0.99,
    templeY: -0.55,
    templeW: 0.80,
    cheekY: 0.09,
    cheekW: 1.02,
    jawY: 0.53,
    jawW: 0.98,
    chinY: 1.0,
    chinW: 0.44,
    crownHandle: 0.48,
    jawCornerPull: 0.25,
  },
  oblong: {
    rxScale: 0.93,
    ryScale: 1.09,
    crownY: -1.02,
    templeY: -0.63,
    templeW: 0.96,
    cheekY: 0.0,
    cheekW: 0.98,
    jawY: 0.65,
    jawW: 0.87,
    chinY: 1.02,
    chinW: 0.58,
    crownHandle: 0.68,
    jawCornerPull: 0.20,
  },
};

function resolveHeadMetrics(skel: SolvedSkeleton, shape: FaceRecipe['shape'], face?: FaceRecipe) {
  const spec = { ...(CONTOUR_SPECS[shape] ?? CONTOUR_SPECS.oval) };
  const forehead = adjustment(face?.forehead);
  const cheeks = adjustment(face?.cheekFullness);
  const jaw = adjustment(face?.jawAngle);
  spec.crownY -= forehead * 0.075;
  spec.templeW += forehead * 0.08;
  spec.cheekW += cheeks * 0.095;
  spec.cheekY += cheeks * 0.045;
  spec.jawW += jaw * 0.085 + cheeks * 0.035;
  spec.jawY += jaw * 0.055;
  spec.chinY += adjustment(face?.chinLength) * 0.095;
  spec.chinW = clamp(spec.chinW + adjustment(face?.chinWidth) * 0.18, 0.06, spec.jawW - 0.06);
  // Keep the jaw handle above the chin even at the shortest chin and steepest jaw.
  spec.jawCornerPull = clamp(spec.jawCornerPull - jaw * 0.06, 0.045, spec.chinY - spec.jawY);
  const cx = finiteOr(skel?.headCenter?.x, 120);
  const cy = finiteOr(skel?.headCenter?.y, 90);
  const baseRx = Math.max(12, finiteOr(skel?.headRx, 28));
  const baseRy = Math.max(14, finiteOr(skel?.headRy, 33));
  const rx = baseRx * spec.rxScale;
  const ry = baseRy * spec.ryScale;
  return { spec, cx, cy, rx, ry };
}

function profileScale(depth: ReturnType<typeof resolveSideCoord>['depth']) {
  return depth === 'far' ? 0.87 : depth === 'near' ? 1.04 : 1;
}

// Smooth interpolation between the temple, cheek and jaw's vertical tangents.
function profileWidth(spec: ContourSpec, y: number) {
  const upper = y < spec.cheekY;
  const t = upper
    ? clamp01((y - spec.templeY) / (spec.cheekY - spec.templeY))
    : clamp01((y - spec.cheekY) / (spec.jawY - spec.cheekY));
  const u = t * t * (3 - 2 * t);
  return upper ? lerp(spec.templeW, spec.cheekW, u) : lerp(spec.cheekW, spec.jawW, u);
}

/** Shared rig-space anchors for facial details, eyewear and ear accessories. */
export function resolveFaceAnchors(skel: SolvedSkeleton, face: FaceRecipe, facing: Facing) {
  const metrics = resolveHeadMetrics(skel, face.shape, face);
  const { cx, cy, rx, ry, spec } = metrics;
  const turn = facing === 'three_quarter_right' ? 1 : facing === 'three_quarter_left' ? -1 : 0;
  const fx = cx + turn * rx * 0.24;
  const eyeLevel = -0.06 - adjustment(face.eyeHeight) * 0.09;
  const earLevel = 0.08 - adjustment(face.earHeight) * 0.12;
  const size = 1 + adjustment(face.earSize) * 0.32;
  const projection = adjustment(face.earProjection);
  function ear(side: 'left' | 'right') {
    const { depth, dirX } = resolveSideCoord(side, facing);
    const scaleX = depth === 'far' ? 0.58 : depth === 'near' ? 1 : 0.90;
    const width = Math.max(3.2, rx * 0.165 * scaleX * size * (1 + projection * 0.28));
    const edge = rx * profileWidth(spec, earLevel) * profileScale(depth);
    const inset = depth === 'near' ? 0.64 : facing === 'back' ? 0.26 : 0.12;
    return {
      x: cx + dirX * (edge - width * (inset - projection * 0.28)),
      y: cy + ry * earLevel,
      rx: width,
      ry: Math.max(5, ry * 0.22 * size),
    };
  }
  function eyeX(side: 'left' | 'right') {
    const { depth, dirX } = resolveSideCoord(side, facing);
    const spanScale = depth === 'far' ? 0.66 : depth === 'near' ? 0.96 : 1;
    const span = lerp(0.30, 0.44, clamp01(face.eyeSpacing)) * spanScale;
    // Reserve room for the outer lashes on the receding side of a narrow face.
    const edge = profileWidth(spec, eyeLevel) * profileScale(depth) - dirX * turn * 0.24;
    const margin = (0.21 + 0.09 * clamp01(face.eyeSize)) * (depth === 'far' ? 0.72 : 1);
    return fx + dirX * rx * Math.min(span, edge - margin);
  }
  return {
    ...metrics, fx, eyeY: cy + ry * eyeLevel, eyeLX: eyeX('left'), eyeRX: eyeX('right'),
    earL: ear('left'), earR: ear('right'), chinY: cy + spec.chinY * ry,
    mouthY: cy + ry * (0.45 + 0.023 * adjustment(face.chinLength)),
  };
}

type FaceAnchors = ReturnType<typeof resolveFaceAnchors>;

/**
 * Traces a closed cubic Bezier head contour tailored to each FaceShape family
 * and all 4 facings. Returns the Path2D and mirrors the segments onto `ctx` if available.
 */
export function traceFaceContour(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  shape: FaceRecipe['shape'],
  facing: Facing,
  face?: FaceRecipe,
): Path2D {
  const { spec, cx, cy, rx, ry } = resolveHeadMetrics(skel, shape, face);
  const turnSign = facing === 'three_quarter_right' ? 1 : facing === 'three_quarter_left' ? -1 : 0;

  // On 3/4 turns, slightly tuck the far cheek/jaw profile while giving the near side gentle fullness.
  const rightScale = profileScale(resolveSideCoord('left', facing).depth);
  const leftScale = profileScale(resolveSideCoord('right', facing).depth);
  const crownOffsetX = turnSign * rx * -0.04;
  const chinOffsetX = turnSign * rx * 0.08;

  const top = { x: cx + crownOffsetX, y: cy + spec.crownY * ry };
  const rTemple = { x: cx + spec.templeW * rx * rightScale, y: cy + spec.templeY * ry };
  const rCheek = { x: cx + spec.cheekW * rx * rightScale, y: cy + spec.cheekY * ry };
  const rJaw = { x: cx + spec.jawW * rx * rightScale, y: cy + spec.jawY * ry };
  const chin = { x: cx + chinOffsetX, y: cy + spec.chinY * ry };
  const lJaw = { x: cx - spec.jawW * rx * leftScale, y: cy + spec.jawY * ry };
  const lCheek = { x: cx - spec.cheekW * rx * leftScale, y: cy + spec.cheekY * ry };
  const lTemple = { x: cx - spec.templeW * rx * leftScale, y: cy + spec.templeY * ry };

  const cTopSpanR = spec.crownHandle * rx * rightScale;
  const cTopSpanL = spec.crownHandle * rx * leftScale;
  const chinSpanR = spec.chinW * rx * rightScale;
  const chinSpanL = spec.chinW * rx * leftScale;
  const jawPull = spec.jawCornerPull * ry;

  const segments: readonly [number, number, number, number, number, number][] = [
    // Top -> Right Temple
    [top.x + cTopSpanR, top.y, rTemple.x, top.y + 0.14 * ry, rTemple.x, rTemple.y],
    // Right Temple -> Right Cheek
    [rTemple.x + 0.02 * rx, rTemple.y + 0.20 * ry, rCheek.x, rCheek.y - 0.22 * ry, rCheek.x, rCheek.y],
    // Right Cheek -> Right Jaw
    [rCheek.x, rCheek.y + 0.24 * ry, rJaw.x + 0.03 * rx, rJaw.y - jawPull, rJaw.x, rJaw.y],
    // Right Jaw -> Chin
    [rJaw.x - 0.05 * rx, rJaw.y + jawPull * 1.1, chin.x + chinSpanR, chin.y, chin.x, chin.y],
    // Chin -> Left Jaw
    [chin.x - chinSpanL, chin.y, lJaw.x + 0.05 * rx, lJaw.y + jawPull * 1.1, lJaw.x, lJaw.y],
    // Left Jaw -> Left Cheek
    [lJaw.x - 0.03 * rx, lJaw.y - jawPull, lCheek.x, lCheek.y + 0.24 * ry, lCheek.x, lCheek.y],
    // Left Cheek -> Left Temple
    [lCheek.x, lCheek.y - 0.22 * ry, lTemple.x - 0.02 * rx, lTemple.y + 0.20 * ry, lTemple.x, lTemple.y],
    // Left Temple -> Top
    [lTemple.x, top.y + 0.14 * ry, top.x - cTopSpanL, top.y, top.x, top.y],
  ];

  const path = new Path2D();
  path.moveTo(top.x, top.y);
  for (const [c1x, c1y, c2x, c2y, ex, ey] of segments) {
    path.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey);
  }
  path.closePath();

  if (typeof ctx?.beginPath === 'function') {
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    for (const [c1x, c1y, c2x, c2y, ex, ey] of segments) {
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey);
    }
    ctx.closePath();
  }

  return path;
}

function strokeCurve(
  ctx: CanvasRenderingContext2D,
  color: string,
  width: number,
  pts: readonly [number, number, number, number, number, number, number, number],
) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  ctx.bezierCurveTo(pts[2], pts[3], pts[4], pts[5], pts[6], pts[7]);
  ctx.stroke();
}

function fillOval(
  ctx: CanvasRenderingContext2D,
  color: string | CanvasGradient,
  x: number,
  y: number,
  rx: number,
  ry: number,
  angle = 0,
) {
  if (rx <= 0 || ry <= 0) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  ctx.fill();
}

function paintNeck(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  palette: SkinPalette,
  facing: Facing,
) {
  const neckBaseX = finiteOr(skel?.neckBase?.x, cx);
  // The shirt starts at the chest, which moves away from the neck joint
  // on long torsos. Keep the bottom curve tucked inside the neckline.
  const neckBaseY = Math.max(
    finiteOr(skel?.neckBase?.y, cy + ry * 1.15),
    finiteOr(skel?.chest?.y, cy + ry * 1.15) - 8,
  );
  const neckTopY = cy + ry * 0.48;
  const neckHalfW = Math.max(6, rx * 0.36);
  const turnSign = facing === 'three_quarter_right' ? 1 : facing === 'three_quarter_left' ? -1 : 0;
  const neckTopX = cx - turnSign * rx * 0.10;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(neckTopX - neckHalfW * 0.92, neckTopY);
  ctx.quadraticCurveTo(neckTopX - neckHalfW * 0.88, (neckTopY + neckBaseY) * 0.52, neckBaseX - neckHalfW * 1.12, neckBaseY + 5);
  ctx.quadraticCurveTo(neckBaseX, neckBaseY + 12, neckBaseX + neckHalfW * 1.12, neckBaseY + 5);
  ctx.quadraticCurveTo(neckTopX + neckHalfW * 0.88, (neckTopY + neckBaseY) * 0.52, neckTopX + neckHalfW * 0.92, neckTopY);
  ctx.closePath();

  const grad = ctx.createLinearGradient(neckBaseX - neckHalfW, neckTopY, neckBaseX + neckHalfW, neckBaseY);
  grad.addColorStop(0, palette.shadow);
  grad.addColorStop(0.45, palette.mid);
  grad.addColorStop(1, palette.base);
  ctx.fillStyle = grad;
  ctx.fill();

  // Warm chin cast shadow along upper neck (skipped in front-chin style on back, still grounded softly at nape).
  if (facing !== 'back') {
    ctx.save();
    ctx.clip();
    fillOval(ctx, rgba(palette.shadow, 0.72), cx + turnSign * rx * 0.04, cy + ry * 0.96, rx * 0.52, ry * 0.30);
    ctx.restore();
  }

  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.75;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(neckTopX - neckHalfW * 0.92, neckTopY);
  ctx.quadraticCurveTo(neckTopX - neckHalfW * 0.88, (neckTopY + neckBaseY) * 0.52, neckBaseX - neckHalfW * 1.12, neckBaseY + 5);
  ctx.moveTo(neckTopX + neckHalfW * 0.92, neckTopY);
  ctx.quadraticCurveTo(neckTopX + neckHalfW * 0.88, (neckTopY + neckBaseY) * 0.52, neckBaseX + neckHalfW * 1.12, neckBaseY + 5);
  ctx.stroke();
  ctx.restore();
}

function paintEar(
  ctx: CanvasRenderingContext2D,
  side: 'left' | 'right',
  facing: Facing,
  anchors: FaceAnchors,
  palette: SkinPalette,
) {
  const info = resolveSideCoord(side, facing);
  if (!info.visible) return;

  const isBack = facing === 'back';
  const { x: earX, y: earY, rx: earRx, ry: earRy } = side === 'left' ? anchors.earL : anchors.earR;
  const tilt = info.dirX * (info.depth === 'near' ? -0.14 : 0.08);

  ctx.save();
  ctx.translate(earX, earY);
  ctx.rotate(tilt);

  const grad = ctx.createLinearGradient(-earRx * info.dirX, -earRy, earRx * info.dirX, earRy);
  grad.addColorStop(0, palette.mid);
  grad.addColorStop(0.55, palette.base);
  grad.addColorStop(1, palette.highlight);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, earRx, earRy, 0, 0, Math.PI * 2);
  ctx.fill();

  // Stroke outer ear rim (full loop when tucked behind head; outer C-arc only when overlapping near cheek).
  ctx.strokeStyle = INK;
  ctx.lineWidth = info.depth === 'far' ? 1.4 : 1.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (info.depth === 'near') {
    const startAngle = info.dirX > 0 ? -Math.PI * 0.58 : Math.PI * 0.42;
    const endAngle = info.dirX > 0 ? Math.PI * 0.58 : Math.PI * 1.58;
    ctx.ellipse(0, 0, earRx, earRy, 0, startAngle, endAngle);
  } else {
    ctx.ellipse(0, 0, earRx, earRy, 0, 0, Math.PI * 2);
  }
  ctx.stroke();

  if (isBack) {
    // Back-of-ear cartilage shadow fold.
    strokeCurve(ctx, rgba(palette.crease, 0.72), 1.2, [
      -info.dirX * earRx * 0.22,
      -earRy * 0.45,
      -info.dirX * earRx * 0.48,
      0,
      -info.dirX * earRx * 0.40,
      earRy * 0.35,
      -info.dirX * earRx * 0.12,
      earRy * 0.50,
    ]);
  } else {
    // Inner concha curve & sunlit ear rim.
    strokeCurve(ctx, rgba(palette.crease, 0.82), 1.25, [
      -info.dirX * earRx * 0.15,
      -earRy * 0.45,
      info.dirX * earRx * 0.42,
      -earRy * 0.38,
      info.dirX * earRx * 0.38,
      earRy * 0.28,
      -info.dirX * earRx * 0.08,
      earRy * 0.42,
    ]);
    strokeCurve(ctx, rgba(palette.highlight, 0.55), 1.1, [
      info.dirX * earRx * 0.52,
      -earRy * 0.42,
      info.dirX * earRx * 0.68,
      -earRy * 0.08,
      info.dirX * earRx * 0.64,
      earRy * 0.24,
      info.dirX * earRx * 0.38,
      earRy * 0.52,
    ]);
  }

  ctx.restore();
}

function paintFaceMark(
  ctx: CanvasRenderingContext2D,
  mark: FaceMark,
  facing: Facing,
  fx: number,
  cy: number,
  rx: number,
  ry: number,
  palette: SkinPalette,
) {
  const scale = clamp(mark.scale, 0.4, 2.2);
  const normY = clamp(mark.y, -0.82, 0.82);
  const rawMagX = Math.abs(finiteOr(mark.x, 0));
  const angle = clamp(finiteOr(mark.rotation, 0), -180, 180) * Math.PI / 180;
  // Rotate each cluster about its own center. Paired marks remain mirror images.
  function beginMark(x: number, y: number, dir = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(mark.side === 'both' ? angle * dir : angle);
    ctx.translate(-x, -y);
  }

  const sides: readonly ('left' | 'right')[] =
    mark.side === 'left' ? ['left'] : mark.side === 'right' ? ['right'] : ['left', 'right'];

  if (mark.kind === 'freckles') {
    const freckleColor = rgba(mixHex(palette.crease, '#9b4228', 0.45), 0.64);
    const dotBase = Math.max(0.7, rx * 0.024 * scale);

    if (mark.side === 'both' && rawMagX < 0.16) {
      // Nose-bridge freckles spanning lightly across center.
      const bridgeY = cy + normY * ry * 0.72 - ry * 0.04;
      const bridgeOffsets: readonly [number, number, number][] = [
        [-0.08, 0.01, 0.85],
        [-0.02, -0.02, 0.9],
        [0.05, 0.0, 0.85],
        [0.11, 0.02, 0.78],
      ];
      beginMark(fx, bridgeY);
      for (const [ox, oy, rMul] of bridgeOffsets) {
        fillOval(ctx, freckleColor, fx + ox * rx, bridgeY + oy * ry, dotBase * rMul, dotBase * rMul * 0.85);
      }
      ctx.restore();
    }

    for (const s of sides) {
      const info = resolveSideCoord(s, facing);
      const lat = rawMagX < 0.08 ? 0.42 : Math.min(0.84, rawMagX);
      const depthCompression = info.depth === 'far' ? 0.70 : 1.0;
      const cxCheek = fx + info.dirX * lat * rx * 0.78 * depthCompression;
      const cyCheek = cy + normY * ry * 0.76;
      const cluster: readonly [number, number, number][] = [
        [-0.14, -0.04, 0.95],
        [-0.05, 0.02, 1.1],
        [0.03, -0.05, 0.85],
        [0.10, 0.01, 1.0],
        [0.17, -0.02, 0.8],
        [-0.08, 0.08, 0.82],
        [0.04, 0.07, 0.9],
      ];
      beginMark(cxCheek, cyCheek, info.dirX);
      for (const [dx, dy, rMul] of cluster) {
        fillOval(
          ctx,
          freckleColor,
          cxCheek + info.dirX * dx * rx * 0.45 * scale * depthCompression,
          cyCheek + dy * ry * 0.38 * scale,
          dotBase * rMul * depthCompression,
          dotBase * rMul * 0.85,
        );
      }
      ctx.restore();
    }
    return;
  }

  for (const s of sides) {
    const info = resolveSideCoord(s, facing);
    const depthCompression = info.depth === 'far' ? 0.70 : 1.0;
    const defaultLat = mark.kind === 'blush' ? 0.46 : 0.34;
    const magX = rawMagX < 0.04 ? defaultLat : Math.min(0.85, rawMagX);
    const mx = fx + info.dirX * magX * rx * 0.78 * depthCompression;
    const my = cy + normY * ry * 0.78;

    beginMark(mx, my, info.dirX);
    if (mark.kind === 'blush') {
      const brx = rx * 0.25 * scale * depthCompression;
      const bry = ry * 0.13 * scale;
      const g = ctx.createRadialGradient(mx, my, 0, mx, my, Math.max(brx, bry));
      g.addColorStop(0, rgba(palette.blush, 0.42));
      g.addColorStop(0.65, rgba(palette.blush, 0.18));
      g.addColorStop(1, rgba(palette.blush, 0));
      fillOval(ctx, g, mx, my, brx, bry, info.dirX * 0.12);
    } else if (mark.kind === 'mole') {
      const mr = Math.max(1.0, rx * 0.042 * scale);
      fillOval(ctx, INK, mx, my, mr * depthCompression, mr);
      fillOval(ctx, rgba(palette.highlight, 0.45), mx - mr * 0.2, my - mr * 0.25, mr * 0.3, mr * 0.25);
    } else if (mark.kind === 'scar') {
      const len = rx * 0.24 * scale * depthCompression;
      const dy = ry * 0.15 * scale;
      strokeCurve(ctx, rgba(palette.highlight, 0.68), 2.1 * scale, [
        mx - info.dirX * len * 0.5,
        my - dy * 0.45,
        mx - info.dirX * len * 0.1,
        my - dy * 0.08,
        mx + info.dirX * len * 0.2,
        my + dy * 0.25,
        mx + info.dirX * len * 0.5,
        my + dy * 0.55,
      ]);
      strokeCurve(ctx, rgba(palette.crease, 0.72), 1.15 * scale, [
        mx - info.dirX * len * 0.48,
        my - dy * 0.42,
        mx - info.dirX * len * 0.08,
        my - dy * 0.05,
        mx + info.dirX * len * 0.22,
        my + dy * 0.28,
        mx + info.dirX * len * 0.48,
        my + dy * 0.52,
      ]);
    } else if (mark.kind === 'birthmark') {
      const br = rx * 0.16 * scale;
      const patchColor = rgba(mixHex(palette.shadow, palette.blush, 0.45), 0.36);
      fillOval(ctx, patchColor, mx, my, br * depthCompression, br * 0.72, info.dirX * 0.28);
      fillOval(
        ctx,
        patchColor,
        mx + info.dirX * br * 0.45 * depthCompression,
        my + br * 0.25,
        br * 0.62 * depthCompression,
        br * 0.46,
        -info.dirX * 0.2,
      );
    } else if (mark.kind === 'vitiligo') {
      const vr = rx * 0.21 * scale;
      const lightSkin = mixHex(palette.highlight, '#fdf1e2', 0.45);
      const grad = ctx.createRadialGradient(mx, my, vr * 0.15, mx, my, vr * 1.1);
      grad.addColorStop(0, rgba(lightSkin, 0.85));
      grad.addColorStop(0.75, rgba(lightSkin, 0.65));
      grad.addColorStop(1, rgba(palette.base, 0));
      fillOval(ctx, grad, mx, my, vr * depthCompression, vr * 0.78, info.dirX * 0.22);
      fillOval(
        ctx,
        rgba(lightSkin, 0.62),
        mx - info.dirX * vr * 0.52 * depthCompression,
        my - vr * 0.22,
        vr * 0.56 * depthCompression,
        vr * 0.45,
        0,
      );
    }
    ctx.restore();
  }
}

interface ExpressionModifiers {
  browLift: number;
  browFurrow: number;
  eyeOpen: number;
  upperDroop: number;
  lowerSquish: number;
  mouthSmile: number;
  mouthOpen: number;
}

const EXPRESSION_MODIFIERS: Record<ExpressionId, ExpressionModifiers> = {
  calm: {
    browLift: 0,
    browFurrow: 0,
    eyeOpen: 1.0,
    upperDroop: 0,
    lowerSquish: 0,
    mouthSmile: 0.18,
    mouthOpen: 0,
  },
  warm_smile: {
    browLift: 0.22,
    browFurrow: 0,
    eyeOpen: 0.94,
    upperDroop: 0,
    lowerSquish: 0.26,
    mouthSmile: 0.88,
    mouthOpen: 0.16,
  },
  surprised: {
    browLift: 0.78,
    browFurrow: 0,
    eyeOpen: 1.24,
    upperDroop: -0.08,
    lowerSquish: 0,
    mouthSmile: -0.05,
    mouthOpen: 0.66,
  },
  focused: {
    browLift: -0.22,
    browFurrow: 0.58,
    eyeOpen: 0.84,
    upperDroop: 0.18,
    lowerSquish: 0.08,
    mouthSmile: -0.10,
    mouthOpen: 0,
  },
  sleepy: {
    browLift: -0.14,
    browFurrow: 0,
    eyeOpen: 0.52,
    upperDroop: 0.46,
    lowerSquish: 0.12,
    mouthSmile: 0.06,
    mouthOpen: 0,
  },
};

function paintEye(
  ctx: CanvasRenderingContext2D,
  side: 'left' | 'right',
  facing: Facing,
  anchors: FaceAnchors,
  face: FaceRecipe,
  palette: SkinPalette,
  expr: ExpressionModifiers,
  motion: MotionPose,
) {
  const info = resolveSideCoord(side, facing);
  const isFar = info.depth === 'far';
  const eyeScaleX = isFar ? 0.72 : 1.0;

  const { eyeY, rx } = anchors;
  const ex = side === 'left' ? anchors.eyeLX : anchors.eyeRX;

  const sizeFactor = clamp01(face.eyeSize, 0.52);
  let unscaledRx = rx * lerp(0.145, 0.215, sizeFactor);
  let heightRatio = 0.56;

  let cornerLift = 0;
  let innerArc = 1.18;
  let outerArc = 1.18;
  let hasHood = false;
  switch (face.eyeShape) {
    case 'round':
      heightRatio = 0.78;
      break;
    case 'hooded':
      heightRatio = 0.49;
      hasHood = true;
      break;
    case 'upturned':
      heightRatio = 0.54;
      cornerLift = 0.28;
      break;
    case 'downturned':
      heightRatio = 0.59;
      cornerLift = -0.42;
      outerArc = 1.34;
      break;
    case 'monolid':
      unscaledRx *= 1.08;
      heightRatio = 0.46;
      cornerLift = 0.24;
      innerArc = 0.78;
      outerArc = 1.27;
      break;
    case 'deep_set':
      unscaledRx *= 0.93;
      heightRatio = 0.58;
      innerArc = 1.42;
      outerArc = 0.89;
      break;
    case 'sleepy':
      heightRatio = 0.47;
      cornerLift = -0.18;
      innerArc = 0.45;
      outerArc = 0.56;
      break;
    case 'wide':
      unscaledRx *= 1.12;
      heightRatio = 0.72;
      break;
    case 'narrow':
      unscaledRx *= 1.06;
      heightRatio = 0.37;
      break;
    case 'almond':
    default:
      heightRatio = 0.56;
      break;
  }

  const eyeRx = unscaledRx * eyeScaleX;
  const eyeRy = unscaledRx * heightRatio * expr.eyeOpen;
  const lid = adjustment(face.lid);
  const tilt = clamp(side === 'left' ? face.eyeTiltL : face.eyeTiltR, -1, 1);
  const eyeAngle = info.dirX * (-tilt * 0.28);

  const blink = clamp01(motion.blink, 0);
  const gazeX = clamp(motion.eyeX, -1, 1) * eyeRx * 0.22;
  const gazeY = clamp(motion.eyeY, -1, 1) * eyeRy * 0.18;
  const irisHex = sanitizeHex(side === 'left' ? face.eyeColor : face.eyeColorRight, DEFAULT_EYE_HEX);

  ctx.save();
  ctx.translate(ex, eyeY);
  ctx.rotate(eyeAngle);

  const innerX = -info.dirX * eyeRx;
  const outerX = info.dirX * eyeRx;
  const outerY = -eyeRy * cornerLift;

  if (face.eyeShape === 'deep_set') {
    const socket = ctx.createRadialGradient(0, 0, eyeRx * 0.4, 0, 0, eyeRx * 1.55);
    socket.addColorStop(0, rgba(palette.crease, 0.48));
    socket.addColorStop(1, rgba(palette.shadow, 0));
    fillOval(ctx, socket, 0, -eyeRy * 0.28, eyeRx * 1.55, eyeRy * 1.95);
  }

  // Soft upper eyelid crease (stronger overhang on hooded eyes).
  if (face.eyeShape !== 'monolid') {
    const creaseLift = eyeRy * ((hasHood ? 0.92 : 1.16) - lid * 0.20);
    strokeCurve(ctx, rgba(palette.crease, hasHood ? 0.85 : 0.60), hasHood ? 1.45 : 1.05, [
      innerX * 0.84,
      -creaseLift * 0.58,
      innerX * 0.2,
      -creaseLift * 1.1,
      outerX * 0.35,
      -creaseLift * 1.08 + outerY * 0.6,
      outerX * 0.96,
      -creaseLift * 0.45 + outerY * 0.8,
    ]);
  }

  if (blink >= 0.78) {
    // Full resting blink curve.
    strokeCurve(ctx, INK, isFar ? 2.1 : 2.5, [
      innerX * 0.95,
      eyeRy * 0.18,
      innerX * 0.25,
      eyeRy * 0.65,
      outerX * 0.35,
      eyeRy * 0.62 + outerY * 0.4,
      outerX * 0.98,
      eyeRy * 0.12 + outerY * 0.5,
    ]);
    ctx.restore();
    return;
  }

  // Sclera contour (with lower cheek-squish on warm_smile).
  const lowerBottom = eyeRy * (1.0 - expr.lowerSquish * 0.48);
  const upperTop = -eyeRy * (1.0 - Math.max(0, expr.upperDroop) * 0.35 - lid * 0.45);

  const eyeAperture = new Path2D();
  eyeAperture.moveTo(innerX, 0);
  eyeAperture.bezierCurveTo(
    innerX * 0.45,
    upperTop * innerArc,
    outerX * 0.45,
    upperTop * outerArc + outerY * 0.7,
    outerX,
    outerY,
  );
  eyeAperture.bezierCurveTo(
    outerX * 0.45,
    lowerBottom * 1.12 + outerY * 0.5,
    innerX * 0.45,
    lowerBottom * 1.12,
    innerX,
    0,
  );
  eyeAperture.closePath();

  // Warm cream sclera.
  ctx.fillStyle = '#fff5e4';
  ctx.fill(eyeAperture);

  // Clipped iris, pupil, upper shadow, descending blink / sleepy lid.
  ctx.save();
  ctx.clip(eyeAperture);

  // Subtle sclera cast shadow along upper edge.
  fillOval(ctx, rgba('#7e5762', 0.16), 0, upperTop * 0.95, eyeRx * 1.1, eyeRy * 0.48);

  const irisBase = Math.min(unscaledRx * 0.56, eyeRy * 0.94 + unscaledRx * 0.16);
  const irisR = Math.max(2.2, irisBase) * (1 + adjustment(face.irisSize) * 0.32);
  const irisX = gazeX + info.dirX * eyeRx * (facing === 'front' ? 0 : 0.08);
  const irisY = gazeY + eyeRy * 0.04;

  // Outer limbal ring.
  fillOval(ctx, mixHex(irisHex, '#201015', 0.58), irisX, irisY, irisR * eyeScaleX, irisR);
  // Rich iris body.
  fillOval(ctx, irisHex, irisX, irisY, irisR * 0.86 * eyeScaleX, irisR * 0.86);
  // Warm lower iris bounce crescent.
  fillOval(
    ctx,
    mixHex(irisHex, '#ffc98a', 0.34),
    irisX,
    irisY + irisR * 0.28,
    irisR * 0.60 * eyeScaleX,
    irisR * 0.42,
  );
  // Pupil.
  fillOval(ctx, '#1e1015', irisX, irisY, irisR * 0.46 * eyeScaleX, irisR * 0.48);
  // Primary & secondary catchlights.
  fillOval(
    ctx,
    '#fff9dc',
    irisX - irisR * 0.28 * eyeScaleX,
    irisY - irisR * 0.32,
    Math.max(0.85, irisR * 0.25 * eyeScaleX),
    Math.max(0.85, irisR * 0.25),
  );
  fillOval(
    ctx,
    'rgba(255, 249, 220, 0.78)',
    irisX + irisR * 0.24 * eyeScaleX,
    irisY + irisR * 0.28,
    Math.max(0.55, irisR * 0.12 * eyeScaleX),
    Math.max(0.55, irisR * 0.12),
  );

  // Descending eyelid (sleepy expression droop + active motionPose.blink).
  const lidCoverage = clamp01(Math.max(blink, Math.max(0, expr.upperDroop)));
  if (lidCoverage > 0.02) {
    const lidBottomY = lerp(upperTop * 1.15, lowerBottom * 1.15, lidCoverage);
    ctx.fillStyle = palette.base;
    ctx.beginPath();
    ctx.rect(-eyeRx * 1.3, -eyeRy * 1.6, eyeRx * 2.6, lidBottomY + eyeRy * 1.6);
    ctx.fill();

    // Subtle lid shadow band along descending fold.
    ctx.fillStyle = rgba(palette.mid, 0.65);
    ctx.fillRect(-eyeRx * 1.3, lidBottomY - eyeRy * 0.28, eyeRx * 2.6, eyeRy * 0.28);
  }
  ctx.restore();

  // Upper lash line (drops cleanly with blink/droop).
  const lidDropOffset = lidCoverage * (lowerBottom - upperTop) * 0.78;
  const lashW = isFar ? 2.1 : 2.6;
  strokeCurve(ctx, INK, lashW, [
    innerX * 1.02,
    lidDropOffset * 0.32,
    innerX * 0.42,
    upperTop * (innerArc - 0.03) + lidDropOffset,
    outerX * 0.42,
    upperTop * (outerArc - 0.03) + outerY * 0.7 + lidDropOffset,
    outerX * 1.05,
    outerY + lidDropOffset * 0.28,
  ]);

  // Subtle wing lash flick on open eyes.
  if (lidCoverage < 0.55) {
    strokeCurve(ctx, INK, lashW * 0.65, [
      outerX * 0.90,
      outerY + lidDropOffset * 0.22,
      outerX * 1.04,
      outerY - eyeRy * 0.14 + lidDropOffset * 0.15,
      outerX * 1.12,
      outerY - eyeRy * 0.22 + lidDropOffset * 0.1,
      outerX * 1.16,
      outerY - eyeRy * 0.26 + lidDropOffset * 0.08,
    ]);
  }

  // Delicate lower lash edge.
  strokeCurve(ctx, rgba(palette.crease, 0.65), 1.0, [
    innerX * 0.85,
    eyeRy * 0.22,
    innerX * 0.25,
    lowerBottom * 1.05,
    outerX * 0.35,
    lowerBottom * 1.05 + outerY * 0.4,
    outerX * 0.88,
    outerY + eyeRy * 0.20,
  ]);

  ctx.restore();
}

function paintBrow(
  ctx: CanvasRenderingContext2D,
  side: 'left' | 'right',
  facing: Facing,
  anchors: FaceAnchors,
  face: FaceRecipe,
  expr: ExpressionModifiers,
) {
  const info = resolveSideCoord(side, facing);
  const isFar = info.depth === 'far';
  const scaleX = isFar ? 0.72 : 1.0;

  const { rx, ry, eyeY, cx, cy, spec } = anchors;
  const bx = side === 'left' ? anchors.eyeLX : anchors.eyeRX;

  const offset = clamp(side === 'left' ? face.browOffsetL : face.browOffsetR, -1, 1);
  const arch = adjustment(face.browArch) * ry * 0.085;
  const clearance = 0.12 + Math.max(0, clamp01(face.eyeSize) - 0.5) * 0.10;
  const browBaseY = eyeY - ry * Math.max(clearance, 0.24 + offset * 0.12 + expr.browLift * 0.10);
  const temple = rx * profileWidth(spec, (browBaseY - cy) / ry) * profileScale(info.depth);
  const halfLen = Math.min(rx * 0.21 * scaleX, Math.max(rx * 0.09, temple - Math.abs(bx - cx) - rx * 0.06));
  const thick = lerp(1.7, 4.2, clamp01(face.browThickness, 0.55)) * (isFar ? 0.85 : 1.0);

  const innerX = bx - info.dirX * halfLen * 0.95;
  const outerX = bx + info.dirX * halfLen * 1.05;
  const furrowDrop = expr.browFurrow * ry * 0.085;

  let p0y = browBaseY + furrowDrop;
  let c1x = bx - info.dirX * halfLen * 0.30;
  let c1y = browBaseY - ry * 0.07;
  let c2x = bx + info.dirX * halfLen * 0.42;
  let c2y = browBaseY - ry * 0.08;
  let p3y = browBaseY + ry * 0.02;
  let strokeW = thick;

  switch (face.browShape) {
    case 'straight':
      p0y = browBaseY + furrowDrop * 0.85;
      c1y = browBaseY + furrowDrop * 0.3;
      c2y = browBaseY;
      p3y = browBaseY + ry * 0.015;
      break;
    case 'full':
      strokeW = thick * 1.42;
      p0y = browBaseY + furrowDrop * 0.7;
      c1y = browBaseY - ry * 0.08;
      c2y = browBaseY - ry * 0.07;
      p3y = browBaseY + ry * 0.03;
      break;
    case 'high_arch':
      p0y = browBaseY + ry * 0.03 + furrowDrop;
      c1y = browBaseY - ry * 0.15;
      c2x = bx + info.dirX * halfLen * 0.35;
      c2y = browBaseY - ry * 0.16;
      p3y = browBaseY + ry * 0.06;
      break;
    case 'angled':
      // Crisp geometric peak around 65% outward.
      p0y = browBaseY + ry * 0.03 + furrowDrop;
      p3y = browBaseY + ry * 0.06;
      break;
    case 'feathered':
      strokeW *= 0.78;
      c2y -= ry * 0.045;
      p3y -= ry * 0.05;
      break;
    case 'tapered':
      strokeW *= 1.32;
      c1y = browBaseY - ry * 0.03;
      c2y = browBaseY - ry * 0.09;
      p3y = browBaseY - ry * 0.025;
      break;
    case 'rounded':
      c1x = innerX;
      c2x = outerX;
      c1y = c2y = browBaseY - ry * 0.15;
      p0y += ry * 0.035;
      p3y += ry * 0.015;
      break;
    case 'flat_full':
      strokeW *= 1.65;
      c1y = browBaseY + furrowDrop * 0.55;
      c2y = p3y = browBaseY;
      break;
    case 'arched_tail':
      strokeW *= 1.18;
      c1x = bx + info.dirX * halfLen * 0.66;
      c2x = bx + info.dirX * halfLen * 0.80;
      c1y = browBaseY - ry * 0.15;
      c2y = browBaseY - ry * 0.135;
      p3y += ry * 0.065;
      break;
    case 'soft_arch':
    default:
      break;
  }
  c1y -= arch;
  c2y -= arch;

  if (face.browShape === 'angled') {
    const peakX = bx + info.dirX * halfLen * 0.36;
    const peakY = browBaseY - ry * 0.095 - arch;
    ctx.strokeStyle = INK;
    ctx.lineWidth = strokeW;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(innerX, p0y);
    ctx.lineTo(peakX, peakY);
    ctx.lineTo(outerX, p3y);
    ctx.stroke();
  } else if (face.browShape === 'tapered' || face.browShape === 'arched_tail') {
    const r = strokeW * 0.5;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.moveTo(innerX, p0y - r);
    ctx.bezierCurveTo(c1x, c1y - r, c2x, c2y - r * 0.6, outerX, p3y);
    ctx.bezierCurveTo(c2x, c2y + r * 0.6, c1x, c1y + r, innerX, p0y + r);
    ctx.quadraticCurveTo(innerX - info.dirX * r, p0y, innerX, p0y - r);
    ctx.fill();
  } else {
    strokeCurve(ctx, INK, strokeW, [innerX, p0y, c1x, c1y, c2x, c2y, outerX, p3y]);
    if (face.browShape === 'feathered') {
      for (let i = 0; i < 4; i++) {
        const t = i * 0.13;
        const x = lerp(innerX, outerX, t);
        const y = lerp(p0y, c1y, t * 1.8);
        const dx = info.dirX * halfLen * (0.15 + t);
        strokeCurve(ctx, INK, strokeW * 0.48, [
          x, y, x, y - ry * 0.035, x + dx * 0.4, y - ry * 0.05, x + dx, y - ry * 0.075,
        ]);
      }
    }
  }
}

function paintNose(
  ctx: CanvasRenderingContext2D,
  facing: Facing,
  anchors: FaceAnchors,
  face: FaceRecipe,
  palette: SkinPalette,
) {
  const { fx, ry } = anchors;
  const shape = face.noseShape;
  const rx = anchors.rx * (1 + adjustment(face.noseWidth) * 0.35);
  const cy = anchors.cy - ry * adjustment(face.noseHeight) * 0.055;
  const bridge = adjustment(face.noseBridge);
  const tip = adjustment(face.noseTip);
  const turnSign = facing === 'three_quarter_right' ? 1 : facing === 'three_quarter_left' ? -1 : 0;
  const dir = turnSign || 1;
  const bridgeTopY = cy - ry * (0.10 + bridge * 0.075 - (shape === 'petite' ? 0.10 : 0));
  const tipY = cy + ry * (0.18 - tip * 0.045);
  const tipX = fx + turnSign * anchors.rx * (0.09 + tip * 0.04);
  const bridgeMidX = fx + turnSign * anchors.rx * 0.04 + dir * rx * bridge * 0.035;

  // Crisp sunlit bridge highlight.
  const bridgeCurveX = shape === 'aquiline' ? bridgeMidX + turnSign * rx * 0.045 : shape === 'upturned' ? bridgeMidX - turnSign * rx * 0.03 : bridgeMidX;
  strokeCurve(ctx, rgba(palette.highlight, 0.84), (shape === 'broad' ? 2.4 : 1.85) + bridge * 0.42, [
    fx + turnSign * rx * 0.01,
    bridgeTopY,
    bridgeCurveX,
    cy + ry * 0.01,
    bridgeCurveX + turnSign * rx * 0.02,
    cy + ry * 0.10,
    tipX,
    tipY - ry * 0.02,
  ]);

  const inkCol = rgba(palette.crease, 0.86);
  const softShadow = rgba(palette.shadow, 0.34);

  if (shape === 'button') {
    fillOval(ctx, softShadow, tipX, tipY + ry * 0.01, rx * 0.11, ry * 0.055);
    strokeCurve(ctx, inkCol, 1.35, [
      tipX - rx * 0.09,
      tipY - ry * 0.01,
      tipX - rx * 0.04,
      tipY + ry * 0.05,
      tipX + rx * 0.04,
      tipY + ry * 0.05,
      tipX + rx * 0.09,
      tipY - ry * 0.01,
    ]);
    fillOval(ctx, rgba(palette.highlight, 0.72), tipX - rx * 0.01, tipY - ry * 0.035, rx * 0.04, ry * 0.025);
  } else if (shape === 'straight') {
    // Defined straight bridge line + neat base.
    strokeCurve(ctx, rgba(palette.crease, 0.56), 1.1, [
      fx + turnSign * rx * 0.01,
      bridgeTopY + ry * 0.02,
      bridgeMidX + (turnSign || 1) * rx * 0.03,
      cy + ry * 0.04,
      tipX + (turnSign || 1) * rx * 0.04,
      tipY - ry * 0.03,
      tipX + (turnSign || 1) * rx * 0.03,
      tipY + ry * 0.01,
    ]);
    fillOval(ctx, softShadow, tipX, tipY + ry * 0.02, rx * 0.11, ry * 0.045);
    strokeCurve(ctx, inkCol, 1.3, [
      tipX - rx * 0.10,
      tipY + ry * 0.01,
      tipX - rx * 0.04,
      tipY + ry * 0.045,
      tipX + rx * 0.04,
      tipY + ry * 0.045,
      tipX + rx * 0.10,
      tipY + ry * 0.01,
    ]);
  } else if (shape === 'aquiline') {
    // Sculpted arched bridge + refined hooked tip.
    fillOval(ctx, softShadow, tipX, tipY + ry * 0.03, rx * 0.11, ry * 0.05);
    strokeCurve(ctx, inkCol, 1.4, [
      fx + dir * rx * 0.01,
      bridgeTopY + ry * 0.01,
      bridgeMidX + dir * rx * 0.09,
      cy + ry * 0.02,
      tipX + dir * rx * 0.08,
      tipY - ry * 0.01,
      tipX - dir * rx * 0.03,
      tipY + ry * 0.055,
    ]);
    strokeCurve(ctx, rgba(palette.crease, 0.68), 1.15, [
      tipX - rx * 0.09,
      tipY + ry * 0.01,
      tipX - rx * 0.03,
      tipY + ry * 0.055,
      tipX + rx * 0.03,
      tipY + ry * 0.055,
      tipX + rx * 0.08,
      tipY + ry * 0.01,
    ]);
  } else if (shape === 'broad') {
    // Wider rounded bridge & generous nasal wings.
    fillOval(ctx, softShadow, tipX, tipY + ry * 0.015, rx * 0.17, ry * 0.06);
    strokeCurve(ctx, inkCol, 1.4, [
      tipX - rx * 0.16,
      tipY - ry * 0.02,
      tipX - rx * 0.11,
      tipY + ry * 0.055,
      tipX + rx * 0.11,
      tipY + ry * 0.055,
      tipX + rx * 0.16,
      tipY - ry * 0.02,
    ]);
    fillOval(ctx, rgba(palette.crease, 0.72), tipX - rx * 0.09, tipY + ry * 0.02, rx * 0.026, ry * 0.018);
    fillOval(ctx, rgba(palette.crease, 0.72), tipX + rx * 0.09, tipY + ry * 0.02, rx * 0.026, ry * 0.018);
  } else if (shape === 'roman') {
    // Strong convex ridge, broad base and low tip.
    fillOval(ctx, softShadow, tipX, tipY + ry * 0.025, rx * 0.135, ry * 0.047);
    strokeCurve(ctx, inkCol, 1.5, [
      fx + dir * rx * 0.035, bridgeTopY,
      bridgeMidX + dir * rx * 0.14, cy + ry * 0.005,
      tipX + dir * rx * 0.09, tipY - ry * 0.065,
      tipX + dir * rx * 0.10, tipY + ry * 0.01,
    ]);
    strokeCurve(ctx, inkCol, 1.35, [
      tipX + dir * rx * 0.10, tipY + ry * 0.01,
      tipX + dir * rx * 0.04, tipY + ry * 0.075,
      tipX - dir * rx * 0.06, tipY + ry * 0.04,
      tipX - dir * rx * 0.13, tipY,
    ]);
  } else if (shape === 'petite') {
    fillOval(ctx, softShadow, tipX, tipY, rx * 0.072, ry * 0.032);
    strokeCurve(ctx, inkCol, 1.2, [
      tipX - rx * 0.055, tipY, tipX - rx * 0.025, tipY + ry * 0.028,
      tipX + rx * 0.03, tipY + ry * 0.025, tipX + rx * 0.055, tipY,
    ]);
  } else if (shape === 'rounded') {
    fillOval(ctx, softShadow, tipX, tipY, rx * 0.14, ry * 0.086);
    fillOval(ctx, rgba(palette.base, 0.85), tipX, tipY - ry * 0.022, rx * 0.117, ry * 0.075);
    fillOval(ctx, rgba(palette.highlight, 0.85), tipX - dir * rx * 0.03, tipY - ry * 0.05, rx * 0.051, ry * 0.03);
    strokeCurve(ctx, inkCol, 1.3, [
      tipX - rx * 0.12, tipY, tipX - rx * 0.10, tipY + ry * 0.085,
      tipX + rx * 0.10, tipY + ry * 0.085, tipX + rx * 0.12, tipY,
    ]);
  } else {
    // 'upturned': gentle scooped bridge + perky tilted tip.
    const upY = tipY - ry * 0.02;
    fillOval(ctx, softShadow, tipX, upY + ry * 0.02, rx * 0.11, ry * 0.045);
    strokeCurve(ctx, inkCol, 1.35, [
      tipX - rx * 0.10,
      upY + ry * 0.015,
      tipX - rx * 0.04,
      upY - ry * 0.035,
      tipX + rx * 0.04,
      upY - ry * 0.035,
      tipX + rx * 0.10,
      upY + ry * 0.015,
    ]);
    fillOval(ctx, rgba(palette.highlight, 0.85), tipX, upY - ry * 0.03, rx * 0.045, ry * 0.026);
  }
}

function paintMouth(
  ctx: CanvasRenderingContext2D,
  facing: Facing,
  anchors: FaceAnchors,
  face: FaceRecipe,
  palette: SkinPalette,
  expr: ExpressionModifiers,
) {
  const { fx, rx, ry, mouthY: my } = anchors;
  const shape = face.mouthShape;
  const turnSign = facing === 'three_quarter_right' ? 1 : facing === 'three_quarter_left' ? -1 : 0;
  const mx = fx + turnSign * rx * 0.04;

  const farScale = turnSign === 0 ? 1.0 : 0.74;
  const leftScale = turnSign === -1 ? farScale : 1.0;
  const rightScale = turnSign === 1 ? farScale : 1.0;

  let baseHalfW = rx * 0.24;
  if (shape === 'wide') baseHalfW = rx * 0.31;
  else if (shape === 'gentle') baseHalfW = rx * 0.19;
  else if (shape === 'full') baseHalfW = rx * 0.25;
  else if (shape === 'pout') baseHalfW = rx * 0.175;
  else if (shape === 'bow') baseHalfW = rx * 0.215;
  else if (shape === 'crooked') baseHalfW = rx * 0.265;

  const lipColor = mixHex(palette.blush, '#9e4742', 0.48);
  const lipShade = mixHex(palette.crease, '#762e32', 0.45);
  const lineInk = mixHex(INK, '#5c282b', 0.55);
  const showTeeth = face.upperTeeth || face.gapTooth;
  const fullness = 1 + adjustment(face.lipFullness) * 0.45;

  function paintTeeth(width: number, top: number, height: number) {
    const left = mx - width * leftScale;
    const right = mx + width * rightScale;
    ctx.fillStyle = '#fff3dc';
    ctx.beginPath();
    ctx.moveTo(left, top);
    ctx.quadraticCurveTo(mx, top + height * 0.24, right, top);
    ctx.quadraticCurveTo(mx, top + height * 1.92, left, top);
    ctx.fill();
    if (face.gapTooth) {
      const halfGap = Math.max(0.65, width * 0.10);
      ctx.fillStyle = '#4f2027';
      ctx.beginPath();
      ctx.moveTo(mx, top);
      ctx.lineTo(mx - halfGap, top + height);
      ctx.lineTo(mx + halfGap, top + height);
      ctx.fill();
    }
  }

  if (expr.mouthOpen >= 0.45) {
    // Surprised soft rounded 'O' mouth.
    const orx = baseHalfW * 0.42;
    const ory = ry * 0.10 * expr.mouthOpen;
    fillOval(ctx, '#4f2027', mx, my + ry * 0.02, orx, ory);
    fillOval(ctx, rgba(lipColor, 0.65), mx, my + ry * 0.02 + ory * 0.78, orx * 0.75, ory * 0.32 * fullness);
    if (showTeeth) paintTeeth(orx * 0.8, my + ry * 0.02 - ory * 0.60, ory * 0.68);
    ctx.strokeStyle = lineInk;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.ellipse(mx, my + ry * 0.02, orx, ory, 0, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }

  const lx = mx - baseHalfW * leftScale;
  const rxPos = mx + baseHalfW * rightScale;

  const lift = expr.mouthSmile * ry * 0.075 + adjustment(face.smile) * ry * 0.085;
  let smileLiftL = lift;
  let smileLiftR = lift;
  if (shape === 'warm_smile') {
    smileLiftL += ry * 0.028;
    smileLiftR += ry * 0.028;
  } else if (shape === 'smirk') {
    // Intentional asymmetric lift on one corner.
    const liftSide = turnSign === -1 ? -1 : 1;
    if (liftSide === 1) {
      smileLiftR += ry * 0.075;
      smileLiftL -= ry * 0.015;
    } else {
      smileLiftL += ry * 0.075;
      smileLiftR -= ry * 0.015;
    }
  } else if (shape === 'gentle') {
    smileLiftL *= 0.72;
    smileLiftR *= 0.72;
  } else if (shape === 'crooked') {
    smileLiftL += ry * 0.045;
    smileLiftR -= ry * 0.035;
  } else if (shape === 'pout') {
    smileLiftL -= ry * 0.05;
    smileLiftR -= ry * 0.05;
  }

  const centerDip = expr.mouthSmile > 0.3 ? ry * 0.032 : ry * 0.01;
  const openGap = showTeeth ? ry * 0.065 : expr.mouthOpen > 0.05 ? ry * 0.045 * expr.mouthOpen : 0;

  const plump = shape === 'full' || shape === 'pout';
  const lipPlump = (plump ? 1.45 : shape === 'gentle' ? 0.72 : 1.0) * fullness;
  const peak = ry * (shape === 'bow' ? 0.115 : 0.045) * lipPlump;
  const centerX = shape === 'crooked' ? mx + baseHalfW * 0.2 : mx;
  ctx.fillStyle = rgba(lipColor, plump || shape === 'bow' ? 0.76 : 0.44);
  ctx.beginPath();
  ctx.moveTo(lx, my - smileLiftL);
  ctx.quadraticCurveTo(mx - baseHalfW * 0.35 * leftScale, my - peak, centerX, my - ry * 0.02 * lipPlump);
  ctx.quadraticCurveTo(mx + baseHalfW * 0.35 * rightScale, my - peak, rxPos, my - smileLiftR);
  ctx.quadraticCurveTo(centerX, my + ry * 0.095 * lipPlump + openGap, lx, my - smileLiftL);
  ctx.closePath();
  ctx.fill();

  if (showTeeth) {
    const top = my + centerDip * 0.75 - (smileLiftL + smileLiftR) * 0.125;
    fillOval(ctx, '#4f2027', mx, top + openGap * 0.42, baseHalfW * 0.77, openGap * 0.72);
    paintTeeth(baseHalfW * 0.73, top - openGap * 0.16, openGap * 1.10);
  }

  // Main expressive mouth line.
  strokeCurve(ctx, lineInk, shape === 'gentle' ? 1.55 : 1.85, [
    lx,
    my - smileLiftL,
    centerX - baseHalfW * 0.35 * leftScale,
    my + centerDip + (shape === 'crooked' ? ry * 0.05 : 0),
    centerX + baseHalfW * 0.35 * rightScale,
    my + centerDip - (shape === 'crooked' ? ry * 0.04 : 0),
    rxPos,
    my - smileLiftR,
  ]);

  // Soft shadow tuck beneath lower lip.
  strokeCurve(ctx, rgba(lipShade, 0.52), 1.15, [
    mx - baseHalfW * 0.42 * leftScale,
    my + ry * 0.075 * lipPlump + openGap,
    mx - baseHalfW * 0.14 * leftScale,
    my + ry * 0.095 * lipPlump + openGap,
    mx + baseHalfW * 0.14 * rightScale,
    my + ry * 0.095 * lipPlump + openGap,
    mx + baseHalfW * 0.42 * rightScale,
    my + ry * 0.075 * lipPlump + openGap,
  ]);

  // Soft highlight dab on lower lip.
  fillOval(
    ctx,
    rgba(palette.highlight, shape === 'full' ? 0.58 : 0.36),
    mx,
    my + ry * 0.055 * lipPlump + openGap * 0.5,
    baseHalfW * 0.28,
    ry * 0.022 * lipPlump,
  );
}

function paintAgeDetails(
  ctx: CanvasRenderingContext2D,
  facing: Facing,
  anchors: FaceAnchors,
  face: FaceRecipe,
  palette: SkinPalette,
) {
  const { fx, cy, rx, ry, eyeY } = anchors;
  const age = clamp01(face.age, 0.15);
  const ageFactor = clamp01((age - 0.35) / 0.65);
  const lines = clamp01(finiteOr(face.smileLines, age), age);
  if (ageFactor === 0 && lines === 0) return;
  const creaseAlpha = lerp(0.20, 0.54, ageFactor);
  const creaseColor = rgba(palette.crease, lines * 0.54);
  const turnSign = facing === 'three_quarter_right' ? 1 : facing === 'three_quarter_left' ? -1 : 0;

  // Delicate smile lines (nasolabial folds) framing nose wings to mouth corners.
  for (const side of ['left', 'right'] as const) {
    const info = resolveSideCoord(side, facing);
    const scaleX = info.depth === 'far' ? 0.62 : 1.0;
    const xStart = fx + info.dirX * rx * 0.16 * scaleX + turnSign * rx * 0.05;
    const yStart = cy + ry * (0.21 - adjustment(face.noseHeight) * 0.055);
    const xEnd = fx + info.dirX * rx * 0.30 * scaleX + turnSign * rx * 0.03;
    const yEnd = anchors.mouthY + ry * 0.02;
    strokeCurve(ctx, creaseColor, lerp(0.65, 1.35, lines), [
      xStart,
      yStart,
      xStart + info.dirX * rx * 0.11 * scaleX,
      yStart + ry * 0.08,
      xEnd + info.dirX * rx * 0.04 * scaleX,
      yEnd - ry * 0.07,
      xEnd,
      yEnd,
    ]);

    // Gentle under-eye warmth & subtle outer crow's-feet.
    if (ageFactor === 0) continue;
    const ex = side === 'left' ? anchors.eyeLX : anchors.eyeRX;
    fillOval(
      ctx,
      rgba(mixHex(palette.shadow, palette.blush, 0.35), lerp(0.08, 0.20, ageFactor)),
      ex,
      eyeY + ry * 0.11,
      rx * 0.14 * scaleX,
      ry * 0.045,
      info.dirX * 0.08,
    );
    if (ageFactor > 0.3) {
      const crowX = ex + info.dirX * rx * 0.20 * scaleX;
      strokeCurve(ctx, rgba(palette.crease, creaseAlpha * 0.72), 0.85, [
        crowX,
        eyeY + ry * 0.01,
        crowX + info.dirX * rx * 0.05 * scaleX,
        eyeY - ry * 0.01,
        crowX + info.dirX * rx * 0.08 * scaleX,
        eyeY - ry * 0.02,
        crowX + info.dirX * rx * 0.11 * scaleX,
        eyeY - ry * 0.04,
      ]);
    }
  }

  // Subtle forehead crease lines.
  if (ageFactor === 0) return;
  const fhY = cy - ry * 0.56;
  strokeCurve(ctx, rgba(palette.crease, creaseAlpha * 0.76), 0.95, [
    fx - rx * 0.34,
    fhY,
    fx - rx * 0.12,
    fhY - ry * 0.025,
    fx + rx * 0.12,
    fhY - ry * 0.025,
    fx + rx * 0.34,
    fhY,
  ]);
  if (ageFactor > 0.45) {
    strokeCurve(ctx, rgba(palette.crease, creaseAlpha * 0.55), 0.85, [
      fx - rx * 0.25,
      fhY - ry * 0.11,
      fx - rx * 0.08,
      fhY - ry * 0.13,
      fx + rx * 0.08,
      fhY - ry * 0.13,
      fx + rx * 0.25,
      fhY - ry * 0.11,
    ]);
  }
}

/**
 * Paints the complete Porchlight 2.5D illustrated head, neck, ears, skin shading,
 * clipped marks, eyes, brows, nose, mouth, and age details onto `ctx`.
 */
export function paintFace(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  face: FaceRecipe,
  options: PaintFaceOptions = {},
): void {
  const facing: Facing = options.facing ?? skel?.facing ?? 'front';
  const expression: ExpressionId = options.expression ?? 'calm';
  const lightKey: LightKey = options.lightKey ?? 'afternoon';
  const motion: MotionPose = options.motionPose ?? REST_POSE;

  const palette = resolveSkinPalette(face.skinDepth, face.undertone, lightKey);
  const anchors = resolveFaceAnchors(skel, face, facing);
  const { cx, cy, rx, ry, fx } = anchors;
  const expr = EXPRESSION_MODIFIERS[expression] ?? EXPRESSION_MODIFIERS.calm;

  // 1. Neck behind head contour.
  paintNeck(ctx, skel, cx, cy, rx, ry, palette, facing);

  // 2. Far ear behind head on 3/4 turns; both ears alongside back-of-head on back view.
  if (facing === 'three_quarter_right') {
    paintEar(ctx, 'left', facing, anchors, palette);
  } else if (facing === 'three_quarter_left') {
    paintEar(ctx, 'right', facing, anchors, palette);
  } else {
    paintEar(ctx, 'left', facing, anchors, palette);
    paintEar(ctx, 'right', facing, anchors, palette);
  }

  // 3. Closed head silhouette & painterly multi-pass skin shading.
  const headPath = traceFaceContour(ctx, skel, face.shape, facing, face);

  ctx.save();
  ctx.fillStyle = palette.base;
  ctx.fill(headPath);

  ctx.clip(headPath);
  const turnSign = facing === 'three_quarter_right' ? 1 : facing === 'three_quarter_left' ? -1 : 0;
  const lightDir = turnSign === -1 ? -1 : 1;

  // Linear directional skin wash (warm shadow to sunlit highlight).
  const linearWash = ctx.createLinearGradient(
    cx - lightDir * rx,
    cy + ry * 0.45,
    cx + lightDir * rx,
    cy - ry * 0.55,
  );
  linearWash.addColorStop(0, palette.shadow);
  linearWash.addColorStop(0.32, palette.mid);
  linearWash.addColorStop(0.72, palette.base);
  linearWash.addColorStop(1, palette.highlight);
  ctx.fillStyle = linearWash;
  ctx.fill(headPath);

  if (facing === 'back') {
    // Soft cranial volume & nape shadow on back of head; skip front features cleanly.
    fillOval(ctx, rgba(palette.shadow, 0.38), cx, cy + ry * 0.72, rx * 0.9, ry * 0.48);
    fillOval(ctx, rgba(palette.highlight, 0.25), cx + rx * 0.18, cy - ry * 0.42, rx * 0.55, ry * 0.40);
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
    ctx.stroke(headPath);
    return;
  }

  // Soft painterly radial cheek volume & jawline shadow.
  const sunlitCheekX = fx + lightDir * rx * 0.36 * (turnSign === 0 ? 1 : 0.72);
  const sunlitCheekY = cy + ry * 0.16;

  const cheekGlow = ctx.createRadialGradient(sunlitCheekX, sunlitCheekY, 0, sunlitCheekX, sunlitCheekY, rx * 0.55);
  cheekGlow.addColorStop(0, rgba(palette.highlight, 0.46));
  cheekGlow.addColorStop(0.65, rgba(palette.highlight, 0.12));
  cheekGlow.addColorStop(1, rgba(palette.highlight, 0));
  ctx.fillStyle = cheekGlow;
  ctx.fillRect(cx - rx * 1.4, cy - ry * 1.3, rx * 2.8, ry * 2.6);

  // Subtle ambient jaw/chin warmth shadow.
  fillOval(ctx, rgba(palette.shadow, 0.28), cx - lightDir * rx * 0.15, cy + ry * 0.88, rx * 0.82, ry * 0.28);

  // Subtle natural cheek warmth (before explicit FaceMark items).
  for (const s of ['left', 'right'] as const) {
    const info = resolveSideCoord(s, facing);
    const scaleX = info.depth === 'far' ? 0.68 : 1.0;
    const bx = fx + info.dirX * rx * 0.42 * scaleX;
    const by = cy + ry * 0.22;
    const bRad = rx * 0.20 * scaleX;
    const bGrad = ctx.createRadialGradient(bx, by, 0, bx, by, bRad);
    bGrad.addColorStop(0, rgba(palette.blush, 0.22));
    bGrad.addColorStop(1, rgba(palette.blush, 0));
    fillOval(ctx, bGrad, bx, by, bRad, bRad * 0.62);
  }

  // Crisp highlight on sunlit cheek.
  fillOval(
    ctx,
    rgba(palette.highlight, 0.72),
    sunlitCheekX + lightDir * rx * 0.04,
    sunlitCheekY - ry * 0.04,
    rx * 0.09,
    ry * 0.045,
    lightDir * -0.22,
  );

  // 4. Movable face marks clipped cleanly inside traceFaceContour.
  const marks = Array.isArray(face.marks) ? face.marks : [];
  for (const mark of marks) {
    if (mark) paintFaceMark(ctx, mark, facing, fx, cy, rx, ry, palette);
  }

  // 5. Age details (smile lines, forehead crease, gentle under-eye warmth).
  paintAgeDetails(ctx, facing, anchors, face, palette);

  // 6. Eyes, brows, nose, mouth.
  paintEye(ctx, 'left', facing, anchors, face, palette, expr, motion);
  paintEye(ctx, 'right', facing, anchors, face, palette, expr, motion);
  paintBrow(ctx, 'left', facing, anchors, face, expr);
  paintBrow(ctx, 'right', facing, anchors, face, expr);
  paintNose(ctx, facing, anchors, face, palette);
  paintMouth(ctx, facing, anchors, face, palette, expr);

  ctx.restore();

  // Warm black-plum contour ink outline.
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.9;
  ctx.lineJoin = 'round';
  ctx.stroke(headPath);

  // 7. Near ear overlapping temple-jaw seam cleanly on 3/4 turns.
  if (facing === 'three_quarter_right') {
    paintEar(ctx, 'right', facing, anchors, palette);
  } else if (facing === 'three_quarter_left') {
    paintEar(ctx, 'left', facing, anchors, palette);
  }
}
