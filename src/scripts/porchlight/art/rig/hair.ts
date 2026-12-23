import type { FaceRecipe, HairAndDetailsRecipe } from '../../sim/appearance';
import { resolveSideCoord, type Facing, type SolvedSkeleton } from './skeleton';
import { resolveFaceAnchors, resolveSkinPalette, type LightKey } from './face';

type FaceAnchors = ReturnType<typeof resolveFaceAnchors>;

const INK = '#392c36';
const SILVER_GRAY = '#cfc9c8';

interface HairPalette {
  base: string;
  mid: string;
  shadow: string;
  deep: string;
  sheen: string;
  rim: string;
  ink: string;
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

// Centered sliders leave older recipes at the original cut and fit.
function adjustment(value?: number): number {
  return Number.isFinite(value) ? clamp(value as number, 0, 1) * 2 - 1 : 0;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function parseHex(hex: string, fallback = '#492925'): RGB {
  const raw = (hex || fallback).trim().replace('#', '');
  const expanded =
    raw.length === 3
      ? raw[0] + raw[0] + raw[1] + raw[1] + raw[2] + raw[2]
      : raw.length >= 6
        ? raw.slice(0, 6)
        : fallback.replace('#', '');
  const n = parseInt(expanded, 16);
  if (!Number.isFinite(n)) return parseHex(fallback, '#492925');
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function toHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function mixHex(a: string, b: string, t: number): string {
  const k = clamp(t, 0, 1);
  const ca = parseHex(a);
  const cb = parseHex(b);
  return toHex(lerp(ca.r, cb.r, k), lerp(ca.g, cb.g, k), lerp(ca.b, cb.b, k));
}

function darken(hex: string, amount: number): string {
  return mixHex(hex, '#261822', clamp(amount, 0, 1));
}

function lighten(hex: string, amount: number, target = '#fff0d4'): string {
  return mixHex(hex, target, clamp(amount, 0, 1));
}

function withAlpha(hex: string, alpha: number): string {
  const { r, g, b } = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1).toFixed(3)})`;
}

function resolveRimColor(lightKey?: LightKey): string {
  const k = (lightKey ?? 'dusk') as string;
  if (k === 'night') return '#a8c0e0';
  if (k === 'dawn') return '#ffc7b0';
  return '#ffcf72';
}

function resolveHairPalette(hair: HairAndDetailsRecipe, lightKey?: LightKey): HairPalette {
  const gray = clamp(hair.gray, 0, 1);
  const base = mixHex(hair.color || '#492925', SILVER_GRAY, gray);
  const isNight = (lightKey as string | undefined) === 'night';
  const rim = resolveRimColor(lightKey);
  return {
    base,
    mid: isNight ? mixHex(base, '#2c3556', 0.14) : base,
    shadow: darken(base, isNight ? 0.44 : 0.34),
    deep: darken(base, 0.56),
    sheen: lighten(base, isNight ? 0.18 : 0.28, isNight ? '#cadcf5' : '#ffe3b3'),
    rim,
    ink: INK,
  };
}

function isCrownSuppressed(covering: HairAndDetailsRecipe['covering']): boolean {
  return covering === 'sun_hat' || covering === 'beanie' || covering === 'headscarf';
}

function getFaceShiftX(facing: Facing, rx: number): number {
  if (facing === 'three_quarter_right') return rx * 0.24;
  if (facing === 'three_quarter_left') return -rx * 0.24;
  return 0;
}

// Tall, broad and high-browed skulls need a larger cap than the oval it was cut for.
function fitCap(ctx: CanvasRenderingContext2D, skel: SolvedSkeleton, anchors?: FaceAnchors): void {
  if (!anchors) return;
  const width = (anchors.spec.templeW * anchors.rx) / skel.headRx;
  const height = (-anchors.spec.crownY * anchors.ry) / skel.headRy;
  const { x, y } = skel.headCenter;
  const pivot = y - skel.headRy * 0.3;
  ctx.translate(x, pivot);
  ctx.scale(Math.max(1, width / 0.95), Math.max(1, (height - 0.26) / 0.78));
  ctx.translate(-x, -pivot);
}

// Sparse hair lets the scalp warm its color. Fading the layers instead would
// show every overlapping outline through the curls.
function thinPalette(pal: HairPalette, density: number, skin?: string): HairPalette {
  const t = Math.max(0, -density) * 0.26;
  if (!t || !skin) return pal;
  return {
    ...pal,
    base: mixHex(pal.base, skin, t),
    mid: mixHex(pal.mid, skin, t),
    shadow: mixHex(pal.shadow, skin, t),
    sheen: mixHex(pal.sheen, skin, t),
  };
}

function getBackShiftX(facing: Facing, rx: number): number {
  if (facing === 'three_quarter_right') return -rx * 0.14;
  if (facing === 'three_quarter_left') return rx * 0.14;
  return 0;
}

function outlineWidth(rx: number, scale = 1): number {
  return Math.max(1.0, rx * 0.052 * scale);
}

function drawCurvedStroke(
  ctx: CanvasRenderingContext2D,
  color: string,
  width: number,
  x0: number,
  y0: number,
  cx1: number,
  cy1: number,
  cx2: number,
  cy2: number,
  x1: number,
  y1: number,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.bezierCurveTo(cx1, cy1, cx2, cy2, x1, y1);
  ctx.stroke();
  ctx.restore();
}

function drawQuadStroke(
  ctx: CanvasRenderingContext2D,
  color: string,
  width: number,
  x0: number,
  y0: number,
  qx: number,
  qy: number,
  x1: number,
  y1: number,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(qx, qy, x1, y1);
  ctx.stroke();
  ctx.restore();
}

function makeHeadGrad(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  pal: HairPalette,
): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, pal.shadow);
  g.addColorStop(0.55, pal.mid);
  g.addColorStop(1, pal.sheen);
  return g;
}

// Keep pigment inside each lock's silhouette. Gradients are head-relative so
// roots and streaks line up across the crown, fringe and individual curls.
function tintLock(
  ctx: CanvasRenderingContext2D,
  hair: HairAndDetailsRecipe,
  pal: HairPalette,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  partX: number,
): void {
  const roots = clamp(hair.roots ?? 0, 0, 1);
  const streak = clamp(hair.streak ?? 0, 0, 1);
  const gray = clamp(hair.templeGray ?? 0, 0, 1);
  if (!(roots || streak || gray)) return;
  ctx.save();
  ctx.clip();
  const wash = (gradient: CanvasGradient) => {
    ctx.fillStyle = gradient;
    ctx.fillRect(cx - 2 * rx, cy - 2 * ry, 4 * rx, 4 * ry);
  };
  const silver = mixHex(SILVER_GRAY, pal.rim, 0.23);
  if (streak) {
    const dir = partX > cx ? -1 : 1;
    const x = partX + dir * rx * 0.15;
    const g = ctx.createLinearGradient(x, cy - ry, x + dir * rx * 0.45, cy - ry * 1.23);
    const width = 0.12 + streak * 0.4;
    g.addColorStop(0, withAlpha(silver, 0));
    g.addColorStop(0.08, withAlpha(silver, streak * 0.74));
    g.addColorStop(width, withAlpha(silver, streak * 0.92));
    g.addColorStop(width + 0.04, withAlpha(silver, 0));
    g.addColorStop(width + 0.11, withAlpha(silver, streak * 0.58));
    g.addColorStop(width + 0.16, withAlpha(silver, 0));
    wash(g);
  }
  if (roots) {
    const g = ctx.createRadialGradient(partX, cy - ry, 0, partX, cy - ry, rx * (0.28 + 0.68 * roots));
    const rootColor = darken(pal.base, 0.9);
    g.addColorStop(0, withAlpha(rootColor, roots));
    g.addColorStop(0.5, withAlpha(rootColor, roots * 0.82));
    g.addColorStop(1, withAlpha(rootColor, 0));
    wash(g);
  }
  if (gray) {
    const g = ctx.createLinearGradient(cx - rx, cy, cx + rx, cy);
    g.addColorStop(0, withAlpha(silver, gray));
    g.addColorStop(0.08 + gray * 0.15, withAlpha(silver, 0));
    g.addColorStop(0.92 - gray * 0.15, withAlpha(silver, 0));
    g.addColorStop(1, withAlpha(silver, gray));
    wash(g);
  }
  ctx.restore();
}

function traceRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5);
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawBraidPlait(
  ctx: CanvasRenderingContext2D,
  topX: number,
  topY: number,
  bottomX: number,
  bottomY: number,
  width: number,
  segments: number,
  pal: HairPalette,
  tieColor: string,
  rimSide: -1 | 1 = 1,
): void {
  const dx = bottomX - topX;
  const dy = bottomY - topY;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const tm = (t0 + t1) * 0.5;
    const taper = 1 - tm * 0.42;
    const segW = width * taper;
    const cx = topX + dx * tm;
    const cy = topY + dy * tm;
    const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
    const lobeX = cx + nx * side * segW * 0.16;
    const lobeY = cy + ny * side * segW * 0.16;

    ctx.save();
    ctx.translate(lobeX, lobeY);
    ctx.rotate(Math.atan2(dy, dx) + side * 0.34);
    ctx.beginPath();
    ctx.ellipse(0, 0, (len / segments) * 0.72, segW * 0.56, 0, 0, Math.PI * 2);
    ctx.fillStyle = side === rimSide ? pal.mid : pal.shadow;
    ctx.fill();
    ctx.lineWidth = Math.max(1.0, width * 0.11);
    ctx.strokeStyle = pal.ink;
    ctx.stroke();

    if (side === rimSide) {
      ctx.beginPath();
      ctx.ellipse(0, -segW * 0.14, (len / segments) * 0.42, segW * 0.18, 0, 0, Math.PI * 2);
      ctx.fillStyle = withAlpha(pal.sheen, 0.55);
      ctx.fill();
    }
    ctx.restore();
  }

  // Cord tie + tapered brush tassel at the tip
  const tieX = topX + dx * 0.9;
  const tieY = topY + dy * 0.9;
  const tipW = width * 0.55;
  ctx.save();
  ctx.translate(tieX, tieY);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.beginPath();
  ctx.moveTo(0, -tipW * 0.55);
  ctx.quadraticCurveTo(len * 0.14, -tipW * 0.25, len * 0.2, 0);
  ctx.quadraticCurveTo(len * 0.14, tipW * 0.25, 0, tipW * 0.55);
  ctx.closePath();
  ctx.fillStyle = pal.mid;
  ctx.fill();
  ctx.lineWidth = Math.max(0.9, width * 0.1);
  ctx.strokeStyle = pal.ink;
  ctx.stroke();

  ctx.beginPath();
  traceRoundRect(ctx, -width * 0.14, -tipW * 0.62, width * 0.28, tipW * 1.24, width * 0.1);
  ctx.fillStyle = tieColor;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function paintRearScalpMass(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  pal: HairPalette,
  suppressedCrown: boolean,
  croppedOnly: boolean,
): void {
  const ow = outlineWidth(rx);
  const topY = suppressedCrown ? cy - ry * 0.46 : cy - ry * 1.03;
  const napeY = cy + ry * (croppedOnly ? 0.86 : 0.96);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - rx * 0.98, cy - ry * 0.1);
  ctx.bezierCurveTo(cx - rx * 1.06, topY - ry * 0.08, cx - rx * 0.52, topY, cx, topY);
  ctx.bezierCurveTo(cx + rx * 0.52, topY, cx + rx * 1.06, topY - ry * 0.08, cx + rx * 0.98, cy - ry * 0.1);
  ctx.bezierCurveTo(cx + rx * 0.98, cy + ry * 0.48, cx + rx * 0.76, napeY, cx + rx * 0.36, napeY);
  ctx.quadraticCurveTo(cx, napeY + ry * 0.06, cx - rx * 0.36, napeY);
  ctx.bezierCurveTo(cx - rx * 0.76, napeY, cx - rx * 0.98, cy + ry * 0.48, cx - rx * 0.98, cy - ry * 0.1);
  ctx.closePath();

  ctx.fillStyle = pal.mid;
  ctx.fill();
  ctx.lineWidth = ow;
  ctx.strokeStyle = pal.ink;
  ctx.stroke();

  // Subtle depth curve and backlit rim along upper-right crown
  drawQuadStroke(
    ctx,
    withAlpha(pal.shadow, 0.42),
    ow * 0.9,
    cx - rx * 0.6,
    cy + ry * 0.15,
    cx,
    cy + ry * 0.42,
    cx + rx * 0.62,
    cy + ry * 0.12,
  );
  if (!suppressedCrown) {
    drawCurvedStroke(
      ctx,
      withAlpha(pal.rim, 0.85),
      ow * 1.15,
      cx + rx * 0.1,
      topY + ry * 0.03,
      cx + rx * 0.56,
      topY + ry * 0.04,
      cx + rx * 0.94,
      cy - ry * 0.54,
      cx + rx * 0.98,
      cy - ry * 0.08,
    );
  }
  ctx.restore();
}

export function paintHairBack(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  hair: HairAndDetailsRecipe,
  facing: Facing,
  lightKey?: LightKey,
  anchors?: FaceAnchors,
): void {
  const pal = resolveHairPalette(hair, lightKey);
  const cx = skel.headCenter.x;
  const cy = skel.headCenter.y;
  const rx = skel.headRx;
  const ry = skel.headRy;
  const ow = outlineWidth(rx);
  const suppressedCrown = isCrownSuppressed(hair.covering);
  const backShift = getBackShiftX(facing, rx);
  const length = adjustment(hair.length);
  const volume = adjustment(hair.volume);
  const thickness = 1 + adjustment(hair.density) * 0.23 + volume * 0.12;
  const tieColor = hair.coveringColor || '#cc4f39';

  // On rear view, cover the head cranium neatly unless fully bare with no hair layers.
  if (facing === 'back') {
    const trulyBare =
      hair.backStyle === 'none' &&
      hair.crownStyle === 'bare' &&
      hair.frontStyle === 'none' &&
      hair.sideStyle === 'none';
    if (!trulyBare) {
      ctx.save();
      fitCap(ctx, skel, anchors);
      paintRearScalpMass(
        ctx,
        cx,
        cy,
        rx,
        ry,
        pal,
        suppressedCrown,
        hair.backStyle === 'short_taper' || hair.backStyle === 'none',
      );
      ctx.restore();
    }
  }

  switch (hair.backStyle) {
    case 'none':
      return;

    case 'short_taper': {
      if (facing === 'back') {
        // Tapered nape feather wisps at the base of the hairline
        for (const s of [-1, 0, 1]) {
          drawQuadStroke(
            ctx,
            pal.deep,
            ow * 0.85,
            cx + s * rx * 0.28,
            cy + ry * 0.62,
            cx + s * rx * 0.24,
            cy + ry * 0.82,
            cx + s * rx * 0.18,
            cy + ry * 0.98,
          );
        }
        return;
      }
      const bx = cx + backShift;
      const nape = cy + ry * (0.96 + 0.23 * length);
      const sideDir = facing === 'three_quarter_right' ? -1 : facing === 'three_quarter_left' ? 1 : 0;
      ctx.save();
      ctx.beginPath();
      if (sideDir === 0) {
        ctx.moveTo(bx - rx * 1.04, cy - ry * 0.2);
        ctx.quadraticCurveTo(bx - rx * 1.08, cy + ry * 0.55, bx - rx * 0.64, nape);
        ctx.lineTo(bx + rx * 0.64, nape);
        ctx.quadraticCurveTo(bx + rx * 1.08, cy + ry * 0.55, bx + rx * 1.04, cy - ry * 0.2);
      } else {
        ctx.moveTo(bx + sideDir * rx * 0.92, cy - ry * 0.5);
        ctx.quadraticCurveTo(bx + sideDir * rx * 1.08, cy + ry * 0.35, bx + sideDir * rx * 0.55, nape - ry * 0.01);
        ctx.lineTo(bx, cy + ry * 0.82);
        ctx.lineTo(bx, cy - ry * 0.5);
      }
      ctx.closePath();
      ctx.fillStyle = pal.shadow;
      ctx.fill();
      ctx.lineWidth = ow;
      ctx.strokeStyle = pal.ink;
      ctx.stroke();
      ctx.restore();
      return;
    }

    case 'bob': {
      const bx = cx + backShift;
      const topY = suppressedCrown ? cy - ry * 0.42 : cy - ry * 0.92;
      const botY = cy + ry * (1.32 + length * 0.52);
      const sideW = rx * (1 + volume * 0.1) * (facing === 'front' || facing === 'back' ? 1.24 : 1.18);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(bx - sideW * 0.82, cy - ry * 0.45);
      ctx.bezierCurveTo(bx - sideW * 0.96, topY, bx + sideW * 0.96, topY, bx + sideW * 0.82, cy - ry * 0.45);
      ctx.bezierCurveTo(bx + sideW * 1.08, cy + ry * 0.22, bx + sideW * 1.04, cy + ry * 0.96, bx + sideW * 0.72, botY);
      ctx.quadraticCurveTo(bx + sideW * 0.32, botY + ry * 0.08, bx, botY - ry * 0.04);
      ctx.quadraticCurveTo(bx - sideW * 0.32, botY + ry * 0.08, bx - sideW * 0.72, botY);
      ctx.bezierCurveTo(bx - sideW * 1.04, cy + ry * 0.96, bx - sideW * 1.08, cy + ry * 0.22, bx - sideW * 0.82, cy - ry * 0.45);
      ctx.closePath();

      ctx.fillStyle = makeHeadGrad(ctx, bx - sideW, cy, bx + sideW, cy - ry * 0.2, pal);
      ctx.fill();
      ctx.lineWidth = ow;
      ctx.strokeStyle = pal.ink;
      ctx.stroke();

      // Soft scalloped inner wave shading & warm right rim
      drawCurvedStroke(
        ctx,
        withAlpha(pal.deep, 0.55),
        ow * 0.9,
        bx - sideW * 0.65,
        cy + ry * 0.6,
        bx - sideW * 0.25,
        cy + ry * 0.92,
        bx + sideW * 0.25,
        cy + ry * 0.92,
        bx + sideW * 0.65,
        cy + ry * 0.6,
      );
      drawCurvedStroke(
        ctx,
        withAlpha(pal.rim, 0.85),
        ow * 1.15,
        bx + sideW * 0.88,
        cy - ry * 0.25,
        bx + sideW * 1.04,
        cy + ry * 0.25,
        bx + sideW * 0.96,
        cy + ry * 0.86,
        bx + sideW * 0.74,
        botY - ry * 0.08,
      );
      ctx.restore();
      return;
    }

    case 'long_braids': {
      const sideL = resolveSideCoord('left', facing);
      const sideR = resolveSideCoord('right', facing);
      const dropY = cy + ry * (2.55 + length * 0.9);
      const braidW = rx * 0.34 * thickness;

      const drawSideBraid = (info: ReturnType<typeof resolveSideCoord>, sideKey: 'left' | 'right') => {
        const spread = info.depth === 'far' ? 0.72 : info.depth === 'near' ? 0.98 : 0.94;
        const startX = cx + info.dirX * rx * spread;
        const startY = cy + ry * 0.22;
        // From behind they hang down the back, between the sleeves drawn later.
        const endX = cx + info.dirX * rx * (facing === 'back' ? 0.46 : spread + 0.16);
        const w = braidW * (0.72 + 0.28 * info.scale);
        drawBraidPlait(
          ctx,
          startX,
          startY,
          endX,
          dropY,
          w,
          Math.round(6 + length * 2),
          pal,
          tieColor,
          sideKey === 'left' ? 1 : -1,
        );
      };

      if (facing === 'three_quarter_right') {
        drawSideBraid(sideL, 'left');
        drawSideBraid(sideR, 'right');
      } else if (facing === 'three_quarter_left') {
        drawSideBraid(sideR, 'right');
        drawSideBraid(sideL, 'left');
      } else {
        drawSideBraid(sideL, 'left');
        drawSideBraid(sideR, 'right');
      }
      return;
    }

    case 'coils_halo': {
      const bx = cx + backShift;
      const puffs: readonly [number, number, number][] = suppressedCrown
        ? [
            [-1.18, 0.08, 0.4],
            [-1.12, 0.56, 0.38],
            [-0.78, 0.92, 0.36],
            [0.78, 0.92, 0.36],
            [1.12, 0.56, 0.38],
            [1.18, 0.08, 0.4],
          ]
        : [
            [-1.12, 0.42, 0.38],
            [-1.22, -0.08, 0.44],
            [-1.02, -0.62, 0.44],
            [-0.56, -1.0, 0.45],
            [0, -1.12, 0.46],
            [0.56, -1.0, 0.45],
            [1.02, -0.62, 0.44],
            [1.22, -0.08, 0.44],
            [1.12, 0.42, 0.38],
            [-0.72, 0.86, 0.34],
            [0.72, 0.86, 0.34],
          ];

      ctx.save();
      ctx.translate(bx, cy);
      ctx.scale(1 + volume * 0.13, 1 + volume * 0.09 + length * 0.07);
      ctx.translate(-bx, -cy);
      // Pass 1: crisp ink silhouette around all coil puffs
      ctx.fillStyle = pal.ink;
      for (const [px, py, pr] of puffs) {
        ctx.beginPath();
        ctx.arc(bx + px * rx, cy + py * ry, rx * pr + ow, 0, Math.PI * 2);
        ctx.fill();
      }
      // Pass 2: shaded body fill (solid mid/base fill on back view so rear coils blend seamlessly)
      ctx.fillStyle = makeHeadGrad(ctx, bx - rx * 1.2, cy + ry * 0.4, bx + rx * 1.2, cy - ry, pal);
      for (const [px, py, pr] of puffs) {
        ctx.beginPath();
        ctx.arc(bx + px * rx, cy + py * ry, rx * pr, 0, Math.PI * 2);
        ctx.fill();
      }
      if (facing === 'back') {
        const innerPuffs: readonly [number, number, number][] = [
          [-0.5, -0.35, 0.4],
          [0.08, -0.42, 0.42],
          [0.54, -0.22, 0.38],
          [-0.36, 0.25, 0.38],
          [0.24, 0.28, 0.4],
        ];
        ctx.fillStyle = pal.mid;
        for (const [px, py, pr] of innerPuffs) {
          ctx.beginPath();
          ctx.arc(bx + px * rx, cy + py * ry, rx * pr, 0, Math.PI * 2);
          ctx.fill();
        }
        for (const [px, py, pr] of innerPuffs) {
          const x = bx + px * rx;
          const y = cy + py * ry;
          const r = rx * pr;
          drawQuadStroke(
            ctx,
            withAlpha(pal.deep, 0.4),
            ow * 0.72,
            x - r * 0.42,
            y + r * 0.15,
            x,
            y - r * 0.34,
            x + r * 0.4,
            y + r * 0.12,
          );
        }
      }
      // Pass 3: springy coil highlights & rim light on sunlit puffs
      for (const [px, py, pr] of puffs) {
        const x = bx + px * rx;
        const y = cy + py * ry;
        const r = rx * pr;
        drawQuadStroke(
          ctx,
          withAlpha(pal.deep, 0.48),
          ow * 0.72,
          x - r * 0.45,
          y + r * 0.15,
          x,
          y - r * 0.38,
          x + r * 0.42,
          y + r * 0.1,
        );
        if (px > 0.2 || py < -0.55) {
          drawQuadStroke(
            ctx,
            withAlpha(pal.rim, 0.75),
            ow * 0.9,
            x - r * 0.2,
            y - r * 0.82,
            x + r * 0.55,
            y - r * 0.65,
            x + r * 0.8,
            y,
          );
        }
      }
      ctx.restore();
      return;
    }

    case 'ponytail': {
      // Root sits high-mid on rear skull, below hat brim when suppressed.
      const rootY = suppressedCrown ? cy + ry * 0.32 : cy - ry * 0.08;
      let rootX = cx;
      let sweepDir = 1;
      if (facing === 'three_quarter_right') {
        rootX = cx - rx * 0.86;
        sweepDir = -1;
      } else if (facing === 'three_quarter_left') {
        rootX = cx + rx * 0.86;
        sweepDir = 1;
      } else if (facing === 'front') {
        rootX = cx + rx * 0.58;
        sweepDir = 1;
      } else {
        rootX = cx;
        sweepDir = 0;
      }

      ctx.save();
      const tailLen = ry * (1.58 + length * 0.88);
      const tailW = rx * 0.46 * thickness;
      ctx.beginPath();
      if (sweepDir === 0) {
        // Centered rear ponytail
        ctx.moveTo(rootX - tailW * 0.32, rootY);
        ctx.bezierCurveTo(
          rootX - tailW * 1.05,
          rootY + tailLen * 0.24,
          rootX - tailW * 0.92,
          rootY + tailLen * 0.76,
          rootX - tailW * 0.12,
          rootY + tailLen,
        );
        ctx.quadraticCurveTo(rootX + tailW * 0.18, rootY + tailLen * 0.94, rootX + tailW * 0.34, rootY + tailLen * 0.78);
        ctx.bezierCurveTo(
          rootX + tailW * 0.95,
          rootY + tailLen * 0.62,
          rootX + tailW * 0.95,
          rootY + tailLen * 0.2,
          rootX + tailW * 0.32,
          rootY,
        );
      } else {
        const s = sweepDir;
        ctx.moveTo(rootX, rootY - ry * 0.12);
        ctx.bezierCurveTo(
          rootX + s * tailW * 1.35,
          rootY - ry * 0.14,
          rootX + s * tailW * 1.55,
          rootY + tailLen * 0.52,
          rootX + s * tailW * 0.78,
          rootY + tailLen,
        );
        ctx.quadraticCurveTo(
          rootX + s * tailW * 0.42,
          rootY + tailLen * 0.8,
          rootX + s * tailW * 0.32,
          rootY + tailLen * 0.52,
        );
        ctx.bezierCurveTo(
          rootX + s * tailW * 0.55,
          rootY + tailLen * 0.28,
          rootX + s * tailW * 0.35,
          rootY + ry * 0.12,
          rootX,
          rootY + ry * 0.1,
        );
      }
      ctx.closePath();
      ctx.fillStyle = makeHeadGrad(ctx, rootX - tailW, rootY, rootX + tailW, rootY + tailLen, pal);
      ctx.fill();
      ctx.lineWidth = ow;
      ctx.strokeStyle = pal.ink;
      ctx.stroke();

      // Internal wave stroke & rim edge
      if (sweepDir === 0) {
        drawCurvedStroke(
          ctx,
          withAlpha(pal.deep, 0.58),
          ow * 0.85,
          rootX - tailW * 0.12,
          rootY + ry * 0.16,
          rootX - tailW * 0.38,
          rootY + tailLen * 0.45,
          rootX + tailW * 0.2,
          rootY + tailLen * 0.7,
          rootX - tailW * 0.05,
          rootY + tailLen * 0.9,
        );
        drawCurvedStroke(
          ctx,
          withAlpha(pal.rim, 0.85),
          ow * 1.0,
          rootX + tailW * 0.36,
          rootY + ry * 0.08,
          rootX + tailW * 0.86,
          rootY + tailLen * 0.28,
          rootX + tailW * 0.82,
          rootY + tailLen * 0.56,
          rootX + tailW * 0.36,
          rootY + tailLen * 0.76,
        );
      } else {
        const s = sweepDir;
        drawCurvedStroke(
          ctx,
          withAlpha(pal.rim, 0.82),
          ow * 1.0,
          rootX + s * tailW * 0.35,
          rootY - ry * 0.08,
          rootX + s * tailW * 1.25,
          rootY - ry * 0.02,
          rootX + s * tailW * 1.38,
          rootY + tailLen * 0.48,
          rootX + s * tailW * 0.82,
          rootY + tailLen * 0.92,
        );
      }

      // Hair tie band at ponytail root
      ctx.beginPath();
      ctx.ellipse(rootX, rootY, rx * 0.17, ry * 0.11, sweepDir * 0.35, 0, Math.PI * 2);
      ctx.fillStyle = tieColor;
      ctx.fill();
      ctx.lineWidth = ow * 0.85;
      ctx.strokeStyle = pal.ink;
      ctx.stroke();
      ctx.restore();
      return;
    }
  }
}

function paintHearingAidSide(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  side: 'left' | 'right',
  facing: Facing,
  ear?: FaceAnchors['earL'],
): void {
  const info = resolveSideCoord(side, facing);
  if (!info.visible) return;

  const cx = skel.headCenter.x;
  const cy = skel.headCenter.y;
  const rx = skel.headRx;
  const ry = skel.headRy;

  const depthFactor =
    info.depth === 'near' ? 0.92 : info.depth === 'far' ? 0.86 : facing === 'back' ? 0.95 : 0.97;
  const earX = ear?.x ?? cx + info.dirX * rx * depthFactor;
  const earY = ear?.y ?? cy + ry * 0.08;
  const s = 0.78 + 0.22 * info.scale;
  const dir = info.dirX; // outward from head center toward ear pinna edge
  const unit = rx * 0.095 * s * (ear ? clamp(ear.ry / (ry * 0.22), 0.74, 1.25) : 1);

  ctx.save();
  ctx.translate(earX, earY);

  // Behind-the-ear sage casing hugging the back curve of the pinna
  ctx.beginPath();
  ctx.ellipse(dir * unit * 0.72, -unit * 0.12, unit * 0.68, unit * 1.25, dir * 0.26, 0, Math.PI * 2);
  ctx.fillStyle = '#6f8f7a';
  ctx.fill();
  ctx.lineWidth = Math.max(1.0, rx * 0.036);
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Crisp bright warm-gold ear hook arching cleanly over top of pinna into ear canal
  ctx.beginPath();
  ctx.moveTo(dir * unit * 0.6, -unit * 1.12);
  ctx.bezierCurveTo(
    dir * unit * 0.1,
    -unit * 1.72,
    -dir * unit * 0.55,
    -unit * 1.32,
    -dir * unit * 0.45,
    -unit * 0.15,
  );
  ctx.lineWidth = Math.max(1.7, unit * 0.52);
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.lineWidth = Math.max(1.15, unit * 0.34);
  ctx.strokeStyle = '#f5c25b';
  ctx.stroke();

  // Small ear mold / receiver bud nested in ear concha
  if (facing !== 'back') {
    ctx.beginPath();
    ctx.arc(-dir * unit * 0.36, unit * 0.18, Math.max(1.8, unit * 0.54), 0, Math.PI * 2);
    ctx.fillStyle = '#92bfa3';
    ctx.fill();
    ctx.lineWidth = Math.max(0.95, rx * 0.03);
    ctx.strokeStyle = INK;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(-dir * unit * 0.42, unit * 0.08, Math.max(0.8, unit * 0.22), 0, Math.PI * 2);
    ctx.fillStyle = '#fff0b8';
    ctx.fill();
  }
  ctx.restore();
}

function paintJewelry(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  hair: HairAndDetailsRecipe,
  facing: Facing,
  pal: HairPalette,
  anchors?: FaceAnchors,
): void {
  const rx = anchors?.rx ?? skel.headRx;
  const ry = anchors?.ry ?? skel.headRy;
  const { x: cx, y: cy } = skel.headCenter;
  const gold = mixHex('#db9348', pal.rim, 0.5);
  const glint = lighten(pal.rim, 0.75);
  if (hair.earrings && hair.earrings !== 'none') {
    for (const side of ['left', 'right'] as const) {
      const { dirX, depth, scale } = resolveSideCoord(side, facing);
      if (depth === 'far') continue;
      const ear = side === 'left' ? anchors?.earL : anchors?.earR;
      const x = ear ? ear.x + dirX * ear.rx * 0.23 : cx + dirX * rx;
      const y = ear ? ear.y + ear.ry * 0.79 : cy + ry * 0.26;
      const w = rx * scale * (facing === 'back' ? 0.064 : 0.08);
      ctx.save();
      ctx.translate(x, y);
      if (hair.earrings === 'hoop') {
        ctx.beginPath();
        ctx.ellipse(0, w * 1.36, w, w * 1.47, -dirX * 0.13, 0, Math.PI * 2);
        ctx.strokeStyle = INK;
        ctx.lineWidth = w * 0.83;
        ctx.stroke();
        ctx.strokeStyle = gold;
        ctx.lineWidth = w * 0.48;
        ctx.stroke();
        drawQuadStroke(ctx, glint, w * 0.34, w, w * 1.6, w, w * 2.5, w * 0.3, w * 2.75);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, w * 0.86, 0, Math.PI * 2);
        ctx.fillStyle = gold;
        ctx.fill();
        ctx.lineWidth = w * 0.39;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(w * 0.2, -w * 0.24, w * 0.36, 0, Math.PI * 2);
        ctx.fillStyle = glint;
        ctx.fill();
      }
      ctx.restore();
    }
  }
  if (!hair.clip || hair.clip === 'none' || isCrownSuppressed(hair.covering)) return;
  if (hair.crownStyle === 'bare' && hair.sideStyle === 'none' && hair.frontStyle === 'none') return;
  // Fasten on the character's left, disappearing as that temple turns away.
  const { dirX, depth } = resolveSideCoord('left', facing);
  if (depth === 'far' || facing === 'back') return;
  const w = rx * 0.16;
  ctx.save();
  ctx.translate(cx + dirX * rx * (depth === 'near' ? 0.69 : 0.77), cy - ry * 0.48);
  ctx.rotate(dirX * 0.36);
  ctx.lineJoin = 'round';
  ctx.lineWidth = w * 0.23;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  if (hair.clip === 'leaf') {
    ctx.moveTo(-w * 1.34, 0);
    ctx.bezierCurveTo(-w * 0.42, -w * 1.17, w * 0.56, -w, w * 1.32, 0);
    ctx.bezierCurveTo(w * 0.56, w * 0.94, -w * 0.42, w, -w * 1.34, 0);
    ctx.fillStyle = mixHex('#7db696', pal.rim, 0.22);
  } else {
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5 - Math.PI / 2;
      const r = i % 2 ? w * 0.54 : w * 1.14;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.fillStyle = gold;
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (hair.clip === 'leaf') {
    drawQuadStroke(ctx, glint, w * 0.2, -w * 0.85, 0, -w * 0.06, -w * 0.25, w * 0.95, 0);
  } else {
    ctx.beginPath();
    ctx.arc(0, -w * 0.12, w * 0.26, 0, Math.PI * 2);
    ctx.fillStyle = glint;
    ctx.fill();
  }
  ctx.restore();
}

function paintFacialHair(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  hair: HairAndDetailsRecipe,
  facing: Facing,
  pal: HairPalette,
  anchors?: FaceAnchors,
): void {
  const coverage = clamp(hair.beardCoverage ?? 1, 0, 1);
  if (facing === 'back' || hair.facialHair === 'none' || !coverage) return;

  const cx = skel.headCenter.x;
  const rx = anchors?.rx ?? skel.headRx;
  const ry = anchors?.ry ?? skel.headRy;
  const cy = anchors ? anchors.mouthY - ry * 0.45 : skel.headCenter.y;
  const fx = cx + getFaceShiftX(facing, rx);
  const length = adjustment(hair.beardLength);
  const chin = anchors ? (anchors.chinY - cy) / ry : 1;
  const hem = chin + length * (length < 0 ? 0.09 : 0.43);
  const fScale = facing === 'front' ? 1 : 0.84;
  const ow = outlineWidth(rx, 0.85);

  ctx.save();
  ctx.globalAlpha *= coverage;
  ctx.lineJoin = 'round';
  switch (hair.facialHair) {
    case 'sideburns':
    case 'chinstrap':
    case 'soul_patch':
    case 'van_dyke':
    case 'mutton_chops':
    case 'horseshoe': {
      // Draw in face coordinates. The lips follow the face turn further
      // than the chin, which stays almost centered between the two ears.
      ctx.translate(fx, cy);
      ctx.scale(rx, ry);
      const offset = (cx - fx) / rx;
      const tip = offset * 0.67;
      const fill = makeHeadGrad(ctx, -0.75, 0.8, 0.75, 0.33, pal);
      const lock = () => {
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = ow / rx * 0.8;
        ctx.stroke();
      };
      if (hair.facialHair === 'sideburns' || hair.facialHair === 'chinstrap') {
        const strap = hair.facialHair === 'chinstrap';
        const end = strap ? hem + 0.05 : 0.5 + length * 0.22;
        for (const dir of [-1, 1]) {
          const near = dir * offset > 0;
          const edge = offset + dir * (facing === 'front' ? 0.88 : near ? 0.9 : 0.8);
          const width = dir * (near ? 0.22 : 0.16) * (0.58 + 0.42 * coverage);
          ctx.beginPath();
          ctx.moveTo(edge, -0.12);
          ctx.quadraticCurveTo(edge + width * 0.48, 0.1, edge, 0.32);
          if (strap) {
            ctx.bezierCurveTo(edge - width * 0.4, 0.7, tip + dir * 0.43, end, tip, end);
            ctx.lineTo(tip, end - 0.14);
            ctx.bezierCurveTo(tip + dir * 0.36, end - 0.14, edge - width, 0.58, edge - width, 0.34);
          } else {
            ctx.quadraticCurveTo(edge, end, edge - width * 1.8, end + 0.06);
            ctx.lineTo(edge - width, 0.25);
          }
          ctx.quadraticCurveTo(edge - width * 0.65, 0.04, edge, -0.12);
          lock();
          drawQuadStroke(ctx, withAlpha(pal.sheen, 0.7), 0.026,
            edge - width * 0.25, 0.17, edge - width * 0.28, 0.28, edge - width * 0.58, 0.36);
        }
        if (strap) {
          // Blend the two halves across the join below the chin.
          drawQuadStroke(ctx, pal.mid, 0.09, tip - 0.08, end - 0.08, tip, end - 0.06, tip + 0.08, end - 0.08);
        }
        break;
      }
      if (hair.facialHair === 'mutton_chops') {
        // Full cheeks meet over the lip and leave the chin bare.
        for (const dir of [-1, 1]) {
          const near = dir * offset > 0;
          const edge = offset + dir * (facing === 'front' ? 0.88 : near ? 0.9 : 0.8);
          const lip = dir * fScale;
          const low = 0.74 + length * 0.13;
          ctx.beginPath();
          ctx.moveTo(edge, -0.12);
          ctx.quadraticCurveTo(edge + dir * 0.07, 0.2, edge - dir * 0.02, 0.44);
          ctx.quadraticCurveTo(edge - dir * 0.12, low, edge - dir * 0.34, low + 0.02);
          ctx.quadraticCurveTo(0.36 * lip, 0.66, 0.33 * lip, 0.45);
          ctx.quadraticCurveTo(0.17 * lip, 0.375, 0, 0.392);
          ctx.lineTo(0, 0.325);
          ctx.quadraticCurveTo(0.24 * lip, 0.26, edge - dir * 0.27, 0.32);
          ctx.quadraticCurveTo(edge - dir * 0.13, 0.12, edge, -0.12);
          lock();
          drawQuadStroke(ctx, withAlpha(pal.sheen, 0.7), 0.026,
            edge - dir * 0.09, 0.22, edge - dir * 0.13, 0.4, edge - dir * 0.27, 0.52);
        }
        break;
      }
      if (hair.facialHair === 'soul_patch' || hair.facialHair === 'van_dyke') {
        const small = hair.facialHair === 'soul_patch';
        const w = (small ? 0.14 : 0.25) * fScale * (0.65 + coverage * 0.35);
        const end = small ? 0.74 + 0.1 * length : hem + 0.17;
        const x = small ? tip * 0.28 : tip;
        ctx.beginPath();
        ctx.moveTo(-w, 0.575);
        ctx.quadraticCurveTo(0, 0.62, w, 0.575);
        ctx.quadraticCurveTo(w + x, end - 0.11, x, end);
        ctx.quadraticCurveTo(x - w, end - 0.11, -w, 0.575);
        lock();
        drawQuadStroke(ctx, withAlpha(pal.sheen, 0.85), 0.025,
          w * 0.56, 0.63, x + w * 0.46, end - 0.09, x, end - 0.045);
        if (small) break;
      }
      // Detached, upswept whiskers or a long horseshoe framing the mouth.
      const curled = hair.facialHair === 'van_dyke';
      for (const dir of [-1, 1]) {
        const w = dir * fScale;
        const end = 0.74 + length * 0.17;
        ctx.beginPath();
        ctx.moveTo(0, 0.388);
        ctx.quadraticCurveTo(0.12 * w, 0.25, 0.28 * w, 0.342);
        if (curled) {
          const reach = w * (0.54 + length * 0.1);
          ctx.quadraticCurveTo(0.46 * w, 0.427, reach, 0.285);
          ctx.bezierCurveTo(0.48 * w, 0.55, 0.21 * w, 0.41, 0, 0.388);
        } else {
          ctx.bezierCurveTo(0.48 * w, 0.4, 0.39 * w, 0.6, 0.48 * w, end);
          ctx.lineTo(0.34 * w, end - 0.025);
          ctx.bezierCurveTo(0.28 * w, 0.59, 0.39 * w, 0.392, 0, 0.388);
        }
        lock();
        drawQuadStroke(ctx, withAlpha(pal.sheen, 0.8), 0.022,
          0.13 * w, 0.35, 0.2 * w, 0.33, 0.29 * w, 0.38);
      }
      break;
    }

    case 'stubble': {
      // Soft jaw shadow wash + neat stipple flecks along chin and lip
      ctx.beginPath();
      ctx.moveTo(fx - rx * 0.68 * fScale, cy + ry * 0.34);
      ctx.quadraticCurveTo(fx - rx * 0.64 * fScale, cy + ry * 0.96, fx, cy + ry * 1.02);
      ctx.quadraticCurveTo(fx + rx * 0.64 * fScale, cy + ry * 0.96, fx + rx * 0.68 * fScale, cy + ry * 0.34);
      ctx.quadraticCurveTo(fx, cy + ry * 0.64, fx - rx * 0.68 * fScale, cy + ry * 0.34);
      ctx.closePath();
      ctx.fillStyle = withAlpha(pal.deep, 0.24);
      ctx.fill();

      ctx.fillStyle = withAlpha(pal.deep, 0.65);
      const dots: readonly [number, number][] = [
        [-0.48, 0.56],
        [-0.36, 0.7],
        [-0.24, 0.82],
        [-0.1, 0.88],
        [0.08, 0.89],
        [0.24, 0.82],
        [0.36, 0.7],
        [0.48, 0.56],
        [-0.18, 0.41],
        [0.18, 0.41],
        [-0.06, 0.4],
        [0.06, 0.4],
        [-0.14, 0.66],
        [0.14, 0.66],
      ];
      for (const [dx, dy] of dots) {
        ctx.beginPath();
        ctx.arc(fx + dx * rx * fScale, cy + dy * ry, Math.max(0.5, rx * (0.024 + length * 0.01)), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'mustache': {
      const my = cy + ry * 0.36;
      const mw = rx * (0.42 + length * 0.12) * fScale;
      ctx.beginPath();
      ctx.moveTo(fx, my - ry * 0.05);
      ctx.bezierCurveTo(fx - mw * 0.45, my - ry * 0.14, fx - mw * 0.95, my + ry * 0.04, fx - mw, my + ry * 0.12);
      ctx.quadraticCurveTo(fx - mw * 0.48, my + ry * 0.14, fx, my + ry * 0.05);
      ctx.quadraticCurveTo(fx + mw * 0.48, my + ry * 0.14, fx + mw, my + ry * 0.12);
      ctx.bezierCurveTo(fx + mw * 0.95, my + ry * 0.04, fx + mw * 0.45, my - ry * 0.14, fx, my - ry * 0.05);
      ctx.closePath();

      ctx.fillStyle = makeHeadGrad(ctx, fx - mw, my, fx + mw, my - ry * 0.05, pal);
      ctx.fill();
      ctx.lineWidth = ow;
      ctx.strokeStyle = pal.ink;
      ctx.stroke();

      drawQuadStroke(
        ctx,
        withAlpha(pal.rim, 0.72),
        ow * 0.68,
        fx + mw * 0.12,
        my - ry * 0.03,
        fx + mw * 0.52,
        my - ry * 0.06,
        fx + mw * 0.86,
        my + ry * 0.06,
      );
      break;
    }

    case 'goatee': {
      const my = cy + ry * 0.36;
      const gw = rx * (0.29 + coverage * 0.05) * fScale;
      // Upper lip mustache + rounded chin beard framing mouth (at cy + ry * 0.45)
      ctx.beginPath();
      ctx.moveTo(fx - gw * 1.05, my + ry * 0.07);
      ctx.quadraticCurveTo(fx, my - ry * 0.12, fx + gw * 1.05, my + ry * 0.07);
      ctx.quadraticCurveTo(fx + gw * 1.08, cy + ry * 0.76, fx + gw * 0.72, cy + ry * (hem - 0.02));
      ctx.quadraticCurveTo(fx, cy + ry * (hem + 0.12), fx - gw * 0.72, cy + ry * (hem - 0.02));
      ctx.quadraticCurveTo(fx - gw * 1.08, cy + ry * 0.76, fx - gw * 1.05, my + ry * 0.07);
      // Inner mouth cutout (evenodd)
      ctx.moveTo(fx - gw * 0.62, cy + ry * 0.44);
      ctx.quadraticCurveTo(fx, cy + ry * 0.38, fx + gw * 0.62, cy + ry * 0.44);
      ctx.quadraticCurveTo(fx, cy + ry * 0.61, fx - gw * 0.62, cy + ry * 0.44);
      ctx.closePath();

      ctx.fillStyle = makeHeadGrad(ctx, fx - gw, cy + ry * 0.5, fx + gw, cy + ry * 0.9, pal);
      ctx.fill('evenodd');
      ctx.lineWidth = ow;
      ctx.strokeStyle = pal.ink;
      ctx.stroke();

      drawQuadStroke(
        ctx,
        withAlpha(pal.deep, 0.52),
        ow * 0.75,
        fx - gw * 0.3,
        cy + ry * 0.74,
        fx,
        cy + ry * (hem - 0.08),
        fx + gw * 0.3,
        cy + ry * 0.74,
      );
      break;
    }

    case 'full_beard': {
      const sideL = resolveSideCoord('left', facing);
      const sideR = resolveSideCoord('right', facing);
      const leftEdge = cx + sideL.dirX * rx * (sideL.depth === 'far' ? 0.66 : 0.88);
      const rightEdge = cx + sideR.dirX * rx * (sideR.depth === 'far' ? 0.66 : 0.88);
      const minX = Math.min(leftEdge, rightEdge);
      const maxX = Math.max(leftEdge, rightEdge);

      ctx.beginPath();
      ctx.moveTo(minX, cy + ry * 0.28);
      ctx.quadraticCurveTo(fx - rx * 0.42 * fScale, cy + ry * 0.48, fx, cy + ry * 0.36);
      ctx.quadraticCurveTo(fx + rx * 0.42 * fScale, cy + ry * 0.48, maxX, cy + ry * 0.28);
      ctx.bezierCurveTo(
        maxX + rx * 0.02,
        cy + ry * 0.72,
        fx + rx * 0.56 * fScale,
        cy + ry * (hem + 0.08),
        fx,
        cy + ry * (hem + 0.1),
      );
      ctx.bezierCurveTo(
        fx - rx * 0.56 * fScale,
        cy + ry * (hem + 0.08),
        minX - rx * 0.02,
        cy + ry * 0.72,
        minX,
        cy + ry * 0.28,
      );
      // Mouth opening so warm smile/lips show through (centered around cy + ry * 0.45)
      ctx.moveTo(fx - rx * 0.26 * fScale, cy + ry * 0.44);
      ctx.quadraticCurveTo(fx, cy + ry * 0.38, fx + rx * 0.26 * fScale, cy + ry * 0.44);
      ctx.quadraticCurveTo(fx, cy + ry * 0.60, fx - rx * 0.26 * fScale, cy + ry * 0.44);
      ctx.closePath();

      ctx.fillStyle = makeHeadGrad(ctx, minX, cy + ry * 0.5, maxX, cy + ry * 0.9, pal);
      ctx.fill('evenodd');
      ctx.lineWidth = ow;
      ctx.strokeStyle = pal.ink;
      ctx.stroke();

      // Sculpted beard texture lines & warm rim
      drawQuadStroke(
        ctx,
        withAlpha(pal.deep, 0.5),
        ow * 0.85,
        fx - rx * 0.42 * fScale,
        cy + ry * 0.68,
        fx,
        cy + ry * (hem - 0.06),
        fx + rx * 0.42 * fScale,
        cy + ry * 0.68,
      );
      drawQuadStroke(
        ctx,
        withAlpha(pal.rim, 0.78),
        ow * 0.95,
        maxX - rx * 0.05,
        cy + ry * 0.36,
        maxX - rx * 0.12,
        cy + ry * 0.82,
        fx + rx * 0.15 * fScale,
        cy + ry * (hem + 0.09),
      );
      break;
    }
  }
  ctx.restore();
}

function paintEyewear(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  hair: HairAndDetailsRecipe,
  facing: Facing,
  lightKey?: LightKey,
  anchors?: FaceAnchors,
): void {
  if (facing === 'back' || hair.eyewear === 'none') return;

  const cx = skel.headCenter.x;
  const cy = skel.headCenter.y;
  const rx = anchors?.rx ?? skel.headRx;
  const ry = anchors?.ry ?? skel.headRy;
  const shift = getFaceShiftX(facing, rx);
  // Reading glasses rest just below the pupils.
  const bridgeFit = adjustment(hair.bridgeFit);
  const eyeY = (anchors?.eyeY ?? cy - ry * 0.06)
    + ry * ((hair.eyewear === 'half_moon' ? 0.105 : 0) - bridgeFit * 0.04);
  const frameColor = hair.eyewearColor || INK;
  const isNight = (lightKey as string | undefined) === 'night';

  const eyeSpread = rx * 0.35;
  let leftX = cx + shift + eyeSpread;
  let rightX = cx + shift - eyeSpread;
  let leftScaleX = 1;
  let rightScaleX = 1;
  let templeSide: -1 | 1 | 0 = 0;

  if (facing === 'three_quarter_right') {
    leftX = cx + shift + eyeSpread * 0.74;
    rightX = cx + shift - eyeSpread * 0.92;
    leftScaleX = 0.78;
    rightScaleX = 1;
    templeSide = -1;
  } else if (facing === 'three_quarter_left') {
    leftX = cx + shift + eyeSpread * 0.92;
    rightX = cx + shift - eyeSpread * 0.74;
    leftScaleX = 1;
    rightScaleX = 0.78;
    templeSide = 1;
  }

  if (anchors) {
    leftX = Math.max(anchors.eyeLX, anchors.eyeRX);
    rightX = Math.min(anchors.eyeLX, anchors.eyeRX);
  }
  // Widen the bridge symmetrically, preserving a small gap even with
  // close-set eyes and the widest possible frame.
  leftX += rx * bridgeFit * 0.035;
  rightX -= rx * bridgeFit * 0.035;
  const maxRadius = (leftX - rightX - 0.065 * rx) / (leftScaleX + rightScaleX);
  const baseR = Math.max(rx * 0.1, Math.min(maxRadius, rx * (0.22 + adjustment(hair.frameWidth) * 0.069)));
  const baseH = ry * 0.18;
  const lensTint = isNight ? 'rgba(182, 206, 245, 0.18)' : 'rgba(255, 246, 224, 0.2)';
  const sheenTint = isNight ? 'rgba(220, 236, 255, 0.45)' : 'rgba(255, 252, 242, 0.5)';
  const strokeW =
    ['round_wire', 'aviator', 'oval', 'browline', 'hexagonal'].includes(hair.eyewear)
      ? Math.max(1.2, rx * 0.046)
      : hair.eyewear === 'half_moon'
        ? Math.max(1.3, rx * 0.05)
        : Math.max(1.7, rx * 0.072);

  const traceLens = (lx: number, scaleX: number, dirToOuter: -1 | 1) => {
    const w = baseR * scaleX;
    const h = baseH;
    ctx.beginPath();
    switch (hair.eyewear) {
      case 'round_wire':
        ctx.ellipse(lx, eyeY, w, h * 1.08, 0, 0, Math.PI * 2);
        break;
      case 'oval':
        ctx.ellipse(lx, eyeY, w, h * 0.72, -dirToOuter * 0.065, 0, Math.PI * 2);
        break;
      case 'aviator': {
        // The broad outer teardrop hangs below the inner nose pad.
        const dx = w * dirToOuter;
        ctx.moveTo(lx - dx, eyeY - h * 0.34);
        ctx.bezierCurveTo(lx - dx, eyeY - h, lx + dx * 0.96, eyeY - h * 1.25, lx + dx, eyeY - h * 0.38);
        ctx.bezierCurveTo(lx + dx * 1.22, eyeY + h * 1.85, lx - dx * 0.9, eyeY + h * 1.37, lx - dx, eyeY - h * 0.34);
        ctx.closePath();
        break;
      }
      case 'hexagonal':
        ctx.moveTo(lx - w * 1.06, eyeY);
        for (const [dx, dy] of [[-0.54, -1.02], [0.54, -1.02], [1.06, 0], [0.54, 1.02], [-0.54, 1.02]]) {
          ctx.lineTo(lx + dx * w, eyeY + dy * h);
        }
        ctx.closePath();
        break;
      case 'browline':
        ctx.moveTo(lx - w, eyeY - h * 0.52);
        ctx.quadraticCurveTo(lx, eyeY - h * 1.2, lx + w, eyeY - h * 0.52);
        ctx.bezierCurveTo(lx + w * 1.16, eyeY + h * 1.45, lx - w * 1.16, eyeY + h * 1.45, lx - w, eyeY - h * 0.52);
        ctx.closePath();
        break;
      case 'cat_eye': {
        const lift = ry * 0.07;
        ctx.moveTo(lx - dirToOuter * w * 0.9, eyeY - h * 0.52);
        ctx.quadraticCurveTo(lx, eyeY - h * 0.9, lx + dirToOuter * w * 1.15, eyeY - h * 0.95 - lift);
        ctx.quadraticCurveTo(lx + dirToOuter * w * 1.05, eyeY + h * 0.95, lx, eyeY + h * 0.92);
        ctx.quadraticCurveTo(lx - dirToOuter * w * 0.98, eyeY + h * 0.85, lx - dirToOuter * w * 0.9, eyeY - h * 0.52);
        ctx.closePath();
        break;
      }
      case 'square_tortoise':
        traceRoundRect(ctx, lx - w * 1.04, eyeY - h * 0.88, w * 2.08, h * 1.76, rx * 0.08);
        break;
      case 'half_moon': {
        const hy = eyeY + ry * 0.03;
        ctx.moveTo(lx - w * 0.98, hy - h * 0.14);
        ctx.lineTo(lx + w * 0.98, hy - h * 0.14);
        ctx.bezierCurveTo(lx + w * 0.96, hy + h * 0.92, lx - w * 0.96, hy + h * 0.92, lx - w * 0.98, hy - h * 0.14);
        ctx.closePath();
        break;
      }
    }
  };

  ctx.save();
  // 1. Lenses + frames
  const lenses: readonly [number, number, -1 | 1][] = [
    [leftX, leftScaleX, 1],
    [rightX, rightScaleX, -1],
  ];
  for (const [lx, sx, outerDir] of lenses) {
    traceLens(lx, sx, outerDir);
    ctx.fillStyle = lensTint;
    ctx.fill();

    // Subtle glass sheen diagonal
    ctx.save();
    ctx.clip();
    drawQuadStroke(
      ctx,
      sheenTint,
      Math.max(1.1, rx * 0.04),
      lx - baseR * 0.45 * sx,
      eyeY - baseH * 0.55,
      lx - baseR * 0.1 * sx,
      eyeY - baseH * 0.15,
      lx + baseR * 0.35 * sx,
      eyeY + baseH * 0.45,
    );
    ctx.restore();

    traceLens(lx, sx, outerDir);
    ctx.lineWidth = strokeW;
    ctx.strokeStyle = frameColor;
    ctx.stroke();

    if (hair.eyewear === 'browline') {
      const dx = baseR * sx * outerDir;
      const y = eyeY - baseH * 0.5;
      drawQuadStroke(ctx, frameColor, strokeW * 2.3, lx - dx * 0.93, y,
        lx, y - baseH * 0.7, lx + dx * 1.08, y - baseH * 0.12);
      ctx.beginPath();
      ctx.arc(lx + dx * 0.85, y - baseH * 0.24, strokeW * 0.42, 0, Math.PI * 2);
      ctx.fillStyle = resolveRimColor(lightKey);
      ctx.fill();
    }
    if (hair.eyewear === 'square_tortoise') {
      drawQuadStroke(
        ctx,
        withAlpha('#ffc87c', 0.48),
        strokeW * 0.45,
        lx - baseR * 0.72 * sx,
        eyeY - baseH * 0.78,
        lx,
        eyeY - baseH * 0.84,
        lx + baseR * 0.72 * sx,
        eyeY - baseH * 0.78,
      );
    }
  }

  // 2. Nose bridge
  const bridgeY = hair.eyewear === 'half_moon' ? eyeY + ry * 0.01 : eyeY - baseH * 0.18;
  const innerRight = rightX + baseR * rightScaleX * 0.92;
  const innerLeft = leftX - baseR * leftScaleX * 0.92;
  drawQuadStroke(
    ctx,
    frameColor,
    strokeW * 0.9,
    innerRight,
    bridgeY,
    (innerRight + innerLeft) * 0.5,
    bridgeY - ry * 0.06,
    innerLeft,
    bridgeY,
  );

  if (hair.eyewear === 'aviator') {
    const bar = eyeY - baseH * 0.83;
    drawQuadStroke(ctx, frameColor, strokeW * 0.85, rightX + baseR * rightScaleX * 0.42, bar,
      (leftX + rightX) * 0.5, bar - ry * 0.025, leftX - baseR * leftScaleX * 0.42, bar);
  }

  // 3. Temple arms toward ears
  for (const [lx, sx, dir] of lenses) {
    if (templeSide && templeSide !== dir) continue;
    const ear = anchors && (dir * (anchors.earL.x - cx) > 0 ? anchors.earL : anchors.earR);
    const hingeY = hair.eyewear === 'half_moon' ? bridgeY : eyeY - baseH * 0.18;
    drawQuadStroke(ctx, frameColor, strokeW * (templeSide ? 0.85 : 0.75),
      lx + dir * baseR * sx, hingeY,
      cx + dir * rx * (templeSide ? 0.65 : 0.82), eyeY - ry * 0.02,
      ear?.x ?? cx + dir * rx * (templeSide ? 0.88 : 0.95),
      ear ? ear.y - ear.ry * 0.52 : eyeY + ry * (templeSide ? 0.05 : 0.04));
  }
  ctx.restore();
}

function paintSideHair(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  hair: HairAndDetailsRecipe,
  facing: Facing,
  pal: HairPalette,
): void {
  if (hair.sideStyle === 'none') return;

  const cx = skel.headCenter.x;
  const cy = skel.headCenter.y;
  const rx = skel.headRx;
  const ry = skel.headRy;
  const ow = outlineWidth(rx, 0.9);
  const tieColor = hair.coveringColor || '#cc4f39';

  const length = adjustment(hair.length);
  const thickness = 1 + adjustment(hair.density) * 0.2 + adjustment(hair.volume) * 0.1;
  const renderSide = (side: 'left' | 'right') => {
    const info = resolveSideCoord(side, facing);
    const d = info.dirX;
    // Tuck slightly forward if there's an ear hearing aid on this side so the aid stays legible.
    const hasAidHere = hair.hearingAid === 'both' || hair.hearingAid === side;
    const xMult = info.depth === 'near' ? 0.86 : info.depth === 'far' ? 0.88 : 0.96;
    const sx = cx + d * rx * xMult - (hasAidHere ? d * rx * 0.08 : 0);
    const sy = cy - ry * 0.34;
    const scale = (0.72 + 0.28 * info.scale) * thickness;

    ctx.save();
    // Keep the hairline fixed while stretching the free ends.
    ctx.translate(sx, sy);
    ctx.scale(1, 1 + length * (hair.sideStyle === 'tucked' ? 0.25 : 0.36));
    ctx.translate(-sx, -sy);
    switch (hair.sideStyle) {
      case 'tucked': {
        ctx.beginPath();
        ctx.moveTo(sx - d * rx * 0.14 * scale, sy);
        ctx.quadraticCurveTo(
          sx + d * rx * 0.12 * scale,
          sy + ry * 0.18,
          sx - d * rx * 0.02 * scale,
          cy + ry * 0.14,
        );
        ctx.quadraticCurveTo(
          sx - d * rx * 0.16 * scale,
          cy - ry * 0.02,
          sx - d * rx * 0.14 * scale,
          sy,
        );
        ctx.closePath();
        ctx.fillStyle = info.depth === 'far' ? pal.shadow : pal.mid;
        ctx.fill();
        ctx.lineWidth = ow * 0.8;
        ctx.strokeStyle = pal.ink;
        ctx.stroke();
        break;
      }

      case 'wisps': {
        drawCurvedStroke(
          ctx,
          pal.ink,
          ow * 2.1 * scale,
          sx - d * rx * 0.06,
          sy + ry * 0.06,
          sx + d * rx * 0.16 * scale,
          cy + ry * 0.06,
          sx - d * rx * 0.14 * scale,
          cy + ry * 0.42,
          sx + d * rx * 0.06 * scale,
          cy + ry * 0.62,
        );
        drawCurvedStroke(
          ctx,
          d > 0 ? pal.mid : pal.shadow,
          ow * 1.25 * scale,
          sx - d * rx * 0.06,
          sy + ry * 0.06,
          sx + d * rx * 0.16 * scale,
          cy + ry * 0.06,
          sx - d * rx * 0.14 * scale,
          cy + ry * 0.42,
          sx + d * rx * 0.06 * scale,
          cy + ry * 0.62,
        );
        if (d > 0) {
          drawQuadStroke(
            ctx,
            withAlpha(pal.rim, 0.85),
            ow * 0.7,
            sx + d * rx * 0.02,
            cy + ry * 0.05,
            sx - d * rx * 0.06,
            cy + ry * 0.34,
            sx + d * rx * 0.05,
            cy + ry * 0.56,
          );
        }
        break;
      }

      case 'waves': {
        const wLen = ry * 1.28;
        const waveW = rx * 0.24 * scale;
        ctx.beginPath();
        ctx.moveTo(sx - d * waveW * 0.4, sy);
        ctx.bezierCurveTo(
          sx + d * waveW * 1.15,
          sy + wLen * 0.28,
          sx - d * waveW * 0.85,
          sy + wLen * 0.62,
          sx + d * waveW * 0.65,
          sy + wLen,
        );
        ctx.quadraticCurveTo(
          sx + d * waveW * 0.1,
          sy + wLen * 0.86,
          sx - d * waveW * 0.35,
          sy + wLen * 0.56,
        );
        ctx.bezierCurveTo(
          sx + d * waveW * 0.35,
          sy + wLen * 0.34,
          sx - d * waveW * 0.45,
          sy + wLen * 0.16,
          sx - d * waveW * 0.4,
          sy,
        );
        ctx.closePath();
        ctx.fillStyle = d > 0 ? pal.mid : pal.shadow;
        ctx.fill();
        ctx.lineWidth = ow * 0.85;
        ctx.strokeStyle = pal.ink;
        ctx.stroke();

        if (d > 0) {
          drawQuadStroke(
            ctx,
            withAlpha(pal.rim, 0.8),
            ow * 0.7,
            sx + d * waveW * 0.25,
            sy + wLen * 0.18,
            sx + d * waveW * 0.55,
            sy + wLen * 0.46,
            sx + d * waveW * 0.42,
            sy + wLen * 0.86,
          );
        }
        break;
      }

      case 'braids': {
        drawBraidPlait(
          ctx,
          sx,
          sy + ry * 0.08,
          sx + d * rx * 0.08 * scale,
          cy + ry * 1.24,
          rx * 0.24 * scale,
          5,
          pal,
          tieColor,
          d,
        );
        break;
      }

      case 'twists': {
        // Two ropes per side. Each crossing wraps around the previous
        // one in the same direction, unlike the alternating plait.
        for (const outer of [true, false]) {
          const span = ry * (outer ? 1.46 : 1.77);
          const turns = outer ? 7 : 9;
          const step = span / turns;
          const ropeX = sx + d * rx * (outer ? 0.13 : -0.045) * scale;
          for (let i = turns - 1; i >= 0; i--) {
            const t = i / turns;
            const w = rx * (outer ? 0.088 : 0.104) * scale * (1 - t * 0.32);
            const x = ropeX + d * rx * (0.11 * t + Math.sin(t * 5) * 0.044);
            const y = sy + i * step + (outer ? ry * 0.058 : 0);
            ctx.beginPath();
            ctx.moveTo(x - d * w, y);
            ctx.bezierCurveTo(x - d * w * 1.24, y + step * 0.68, x - d * w * 0.9, y + step,
              x + d * w * 0.62, y + step * 1.34);
            ctx.quadraticCurveTo(x + d * w * 1.4, y + step * 0.5, x + d * w * 0.62, y + step * 0.15);
            ctx.quadraticCurveTo(x, y - step * 0.17, x - d * w, y);
            ctx.closePath();
            ctx.fillStyle = i % 2 ? pal.shadow : pal.mid;
            ctx.fill();
            ctx.lineWidth = ow * 0.52;
            ctx.strokeStyle = pal.ink;
            ctx.stroke();
            drawQuadStroke(ctx, withAlpha(d > 0 ? pal.rim : pal.sheen, 0.72), ow * 0.44,
              x - d * w * 0.52, y + step * 0.4, x, y + step * 0.5, x + d * w * 0.58, y + step * 0.87);
          }
        }
        break;
      }

      case 'locs': {
        const locOffsets = [
          { dx: -d * rx * 0.06, dy: 0, len: ry * 1.48 },
          { dx: d * rx * 0.12 * scale, dy: ry * 0.08, len: ry * 1.32 },
        ];
        for (const loc of locOffsets) {
          const lx = sx + loc.dx;
          const ly = sy + loc.dy;
          const lw = rx * 0.13 * scale;
          ctx.beginPath();
          traceRoundRect(ctx, lx - lw * 0.5, ly, lw, loc.len, lw * 0.5);
          ctx.fillStyle = d > 0 ? pal.mid : pal.shadow;
          ctx.fill();
          ctx.lineWidth = ow * 0.8;
          ctx.strokeStyle = pal.ink;
          ctx.stroke();

          // Rope twist wraps along each loc
          for (let k = 1; k <= 4; k++) {
            const wy = ly + (loc.len * k) / 5.2;
            drawQuadStroke(
              ctx,
              withAlpha(pal.deep, 0.65),
              ow * 0.55,
              lx - lw * 0.4,
              wy - ry * 0.03,
              lx,
              wy + ry * 0.02,
              lx + lw * 0.4,
              wy - ry * 0.01,
            );
          }
          if (d > 0) {
            drawQuadStroke(
              ctx,
              withAlpha(pal.rim, 0.72),
              ow * 0.5,
              lx + lw * 0.36,
              ly + ry * 0.12,
              lx + lw * 0.4,
              ly + loc.len * 0.5,
              lx + lw * 0.32,
              ly + loc.len * 0.86,
            );
          }
        }
        break;
      }
    }
    ctx.restore();
  };

  renderSide('left');
  renderSide('right');
}

function paintCrownHair(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  hair: HairAndDetailsRecipe,
  facing: Facing,
  pal: HairPalette,
  anchors?: FaceAnchors,
): void {
  // Hat suppression rule: sun_hat / beanie / headscarf hide upper crown volume
  // while leaving hair.crownStyle untouched in data.
  if (isCrownSuppressed(hair.covering)) return;
  if (hair.crownStyle === 'bare') return;
  if (hair.frontStyle === 'receding' && facing !== 'back' && hair.crownStyle !== 'coils') {
    // Its custom contour already includes the cap. Keep a bun if present.
    if (hair.crownStyle !== 'high_bun') return;
  }

  const cx = skel.headCenter.x;
  const cy = skel.headCenter.y;
  const rx = skel.headRx;
  const ry = skel.headRy;
  const ow = outlineWidth(rx);
  const shift = getFaceShiftX(facing, rx);

  ctx.save();
  fitCap(ctx, skel, anchors);
  const density = adjustment(hair.density);
  const lift = adjustment(hair.volume);
  const line = adjustment(hair.hairline) * 0.12 - density * 0.04;
  const partX = cx + shift * 0.55 + rx * (-0.14 + adjustment(hair.part) * 0.36) * (facing === 'back' ? -1 : 1);
  const tint = () => tintLock(ctx, hair, pal, cx, cy, rx, ry, partX);
  ctx.translate(cx, cy - ry * 0.3);
  ctx.scale(1 + lift * 0.055, 1 + lift * 0.12);
  ctx.translate(-cx, -(cy - ry * 0.3));
  switch (hair.crownStyle) {
    case 'short_crop': {
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.94, cy - ry * 0.28);
      ctx.bezierCurveTo(cx - rx * 1.0, cy - ry * 0.98, cx - rx * 0.46, cy - ry * 1.08, cx, cy - ry * 1.08);
      ctx.bezierCurveTo(cx + rx * 0.46, cy - ry * 1.08, cx + rx * 1.0, cy - ry * 0.98, cx + rx * 0.94, cy - ry * 0.28);
      ctx.quadraticCurveTo(cx + shift * 0.7, cy - ry * (0.62 + line * 2), cx - rx * 0.94, cy - ry * 0.28);
      ctx.closePath();
      ctx.fillStyle = makeHeadGrad(ctx, cx - rx, cy - ry * 0.5, cx + rx, cy - ry, pal);
      ctx.fill();
      tint();
      ctx.lineWidth = ow;
      ctx.strokeStyle = pal.ink;
      ctx.stroke();

      drawCurvedStroke(
        ctx,
        withAlpha(pal.rim, 0.86),
        ow * 1.05,
        cx + rx * 0.05,
        cy - ry * 1.05,
        cx + rx * 0.5,
        cy - ry * 1.03,
        cx + rx * 0.86,
        cy - ry * 0.82,
        cx + rx * 0.92,
        cy - ry * 0.42,
      );
      break;
    }

    case 'parted_crown': {
      ctx.beginPath();
      ctx.moveTo(cx - rx * 1.02, cy - ry * 0.22);
      ctx.bezierCurveTo(cx - rx * 1.04, cy - ry * 0.98, cx - rx * 0.52, cy - ry * 1.15, partX, cy - ry * 1.04);
      ctx.bezierCurveTo(cx + rx * 0.48, cy - ry * 1.16, cx + rx * 1.04, cy - ry * 0.98, cx + rx * 1.02, cy - ry * 0.22);
      ctx.quadraticCurveTo(partX, cy - ry * (0.58 + line * 2), cx - rx * 1.02, cy - ry * 0.22);
      ctx.closePath();

      ctx.fillStyle = makeHeadGrad(ctx, cx - rx, cy - ry * 0.4, cx + rx, cy - ry * 1.1, pal);
      ctx.fill();
      tint();
      ctx.lineWidth = ow;
      ctx.strokeStyle = pal.ink;
      ctx.stroke();
      // Keep the highlights on the hair they light.
      ctx.clip();

      // Natural part line & directional sheen arcs
      drawQuadStroke(
        ctx,
        pal.deep,
        ow * 0.85,
        partX,
        cy - ry * 1.03,
        partX + shift * 0.18,
        cy - ry * 0.84,
        partX + shift * 0.28,
        cy - ry * 0.62,
      );
      drawQuadStroke(
        ctx,
        withAlpha(pal.rim, 0.88),
        ow * 1.05,
        partX + rx * 0.22,
        cy - ry * 1.08,
        cx + rx * 0.68,
        cy - ry * 1.04,
        cx + rx * 0.94,
        cy - ry * 0.58,
      );
      break;
    }

    case 'coils': {
      const puffs: readonly [number, number, number][] = [
        [-0.84, -0.46, 0.32],
        [-0.68, -0.82, 0.35],
        [-0.28, -1.04, 0.38],
        [0.18, -1.08, 0.39],
        [0.64, -0.86, 0.36],
        [0.86, -0.48, 0.32],
      ];
      ctx.translate(0, -line * ry * 0.65);
      ctx.fillStyle = pal.ink;
      for (const [px, py, pr] of puffs) {
        ctx.beginPath();
        ctx.arc(cx + px * rx, cy + py * ry, rx * pr + ow, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = makeHeadGrad(ctx, cx - rx, cy - ry * 0.5, cx + rx, cy - ry * 1.2, pal);
      for (const [px, py, pr] of puffs) {
        ctx.beginPath();
        ctx.arc(cx + px * rx, cy + py * ry, rx * pr, 0, Math.PI * 2);
        ctx.fill();
        tint();
      }
      for (const [px, py, pr] of puffs) {
        const x = cx + px * rx;
        const y = cy + py * ry;
        const r = rx * pr;
        drawQuadStroke(
          ctx,
          withAlpha(pal.deep, 0.45),
          ow * 0.72,
          x - r * 0.4,
          y + r * 0.14,
          x,
          y - r * 0.36,
          x + r * 0.38,
          y + r * 0.12,
        );
        if (px > 0 || py < -0.9) {
          drawQuadStroke(
            ctx,
            withAlpha(pal.rim, 0.8),
            ow * 0.88,
            x - r * 0.25,
            y - r * 0.84,
            x + r * 0.45,
            y - r * 0.72,
            x + r * 0.78,
            y - r * 0.1,
          );
        }
      }
      break;
    }

    case 'high_bun': {
      // Smooth swept crown cap + fluffy messy bun perched at upper-back crown
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.96, cy - ry * 0.28);
      ctx.bezierCurveTo(cx - rx * 0.98, cy - ry * 0.95, cx - rx * 0.45, cy - ry * 1.06, cx, cy - ry * 1.05);
      ctx.bezierCurveTo(cx + rx * 0.45, cy - ry * 1.06, cx + rx * 0.98, cy - ry * 0.95, cx + rx * 0.96, cy - ry * 0.28);
      ctx.quadraticCurveTo(cx + shift * 0.5, cy - ry * (0.58 + line * 2), cx - rx * 0.96, cy - ry * 0.28);
      ctx.closePath();
      ctx.fillStyle = makeHeadGrad(ctx, cx - rx, cy - ry * 0.4, cx + rx, cy - ry, pal);
      ctx.fill();
      tint();
      ctx.lineWidth = ow;
      ctx.strokeStyle = pal.ink;
      ctx.stroke();

      const bunX = cx - shift * 0.72;
      const bunY = cy - ry * 1.18;
      const bunR = rx * (0.54 + density * 0.058 + adjustment(hair.length) * 0.092);
      const lobes: readonly [number, number, number][] = [
        [-0.48, 0.14, 0.54],
        [-0.36, -0.34, 0.56],
        [0.08, -0.44, 0.58],
        [0.48, -0.18, 0.54],
        [0.36, 0.24, 0.5],
        [0, 0, 0.65],
      ];

      // Stray backlit flyaway curls above the bun
      drawQuadStroke(
        ctx,
        withAlpha(pal.rim, 0.9),
        ow * 0.95,
        bunX - bunR * 0.35,
        bunY - bunR * 0.85,
        bunX + bunR * 0.15,
        bunY - bunR * 1.18,
        bunX + bunR * 0.65,
        bunY - bunR * 0.82,
      );
      drawQuadStroke(
        ctx,
        pal.mid,
        ow * 0.72,
        bunX - bunR * 0.35,
        bunY - bunR * 0.81,
        bunX + bunR * 0.15,
        bunY - bunR * 1.12,
        bunX + bunR * 0.62,
        bunY - bunR * 0.78,
      );

      ctx.fillStyle = pal.ink;
      for (const [lx, ly, lr] of lobes) {
        ctx.beginPath();
        ctx.arc(bunX + lx * bunR, bunY + ly * bunR, bunR * lr + ow, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = makeHeadGrad(ctx, bunX - bunR, bunY + bunR * 0.4, bunX + bunR, bunY - bunR, pal);
      for (const [lx, ly, lr] of lobes) {
        ctx.beginPath();
        ctx.arc(bunX + lx * bunR, bunY + ly * bunR, bunR * lr, 0, Math.PI * 2);
        ctx.fill();
      }
      drawCurvedStroke(
        ctx,
        withAlpha(pal.deep, 0.55),
        ow * 0.82,
        bunX - bunR * 0.62,
        bunY + bunR * 0.1,
        bunX - bunR * 0.25,
        bunY - bunR * 0.3,
        bunX + bunR * 0.22,
        bunY - bunR * 0.32,
        bunX + bunR * 0.55,
        bunY + bunR * 0.05,
      );
      drawQuadStroke(
        ctx,
        withAlpha(pal.rim, 0.88),
        ow * 0.95,
        bunX + bunR * 0.06,
        bunY - bunR * 0.94,
        bunX + bunR * 0.74,
        bunY - bunR * 0.84,
        bunX + bunR * 0.92,
        bunY - bunR * 0.12,
      );
      break;
    }
  }
  ctx.restore();
}

function paintFrontHair(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  hair: HairAndDetailsRecipe,
  facing: Facing,
  pal: HairPalette,
  anchors?: FaceAnchors,
): void {
  if (facing === 'back' || hair.frontStyle === 'none') return;

  const cx = skel.headCenter.x;
  const cy = skel.headCenter.y;
  const rx = skel.headRx;
  const ry = skel.headRy;
  const ow = outlineWidth(rx, 0.92);
  const shift = getFaceShiftX(facing, rx);
  const part = adjustment(hair.part);
  const fx = cx + shift + rx * part * 0.27;
  const density = adjustment(hair.density);
  const volume = adjustment(hair.volume);
  const length = adjustment(hair.length);
  const suppressed = isCrownSuppressed(hair.covering);
  const rootY = suppressed ? cy - ry * 0.54 : cy - ry * (0.78 + volume * 0.064);
  const line = adjustment(hair.hairline) * 0.104 - density * 0.03 - length * 0.045;
  const tint = () => tintLock(ctx, hair, pal, cx, cy, rx, ry, fx - rx * 0.14);

  ctx.save();
  fitCap(ctx, skel, anchors);
  // A raised hairline exposes more forehead. At the lowest setting keep
  // the fringe clear of the eyes, including the far eye on a turn.
  ctx.translate(0, -Math.max(-0.045, line) * ry);
  switch (hair.frontStyle) {
    case 'receding': {
      if (suppressed) break;
      const peak = fx - rx * 0.06;
      const topY = cy - ry * (1.055 + volume * 0.055);
      const pointY = cy - ry * (0.56 - 0.065 * density);
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.96, cy - ry * 0.18);
      ctx.bezierCurveTo(cx - rx, cy - ry * 0.81, cx - rx * 0.51, topY, cx, topY);
      ctx.bezierCurveTo(cx + rx * 0.51, topY, cx + rx, cy - ry * 0.81, cx + rx * 0.96, cy - ry * 0.18);
      ctx.bezierCurveTo(cx + rx * 0.72, cy - ry * 0.62, lerp(cx + rx, peak, 0.56), cy - ry * 0.98, peak, pointY);
      ctx.bezierCurveTo(lerp(cx - rx, peak, 0.56), cy - ry * 0.98, cx - rx * 0.72, cy - ry * 0.62, cx - rx * 0.96, cy - ry * 0.18);
      ctx.closePath();
      ctx.fillStyle = makeHeadGrad(ctx, cx - rx, cy, cx + rx, topY, pal);
      ctx.fill();
      tint();
      ctx.lineWidth = ow;
      ctx.strokeStyle = pal.ink;
      ctx.stroke();
      drawQuadStroke(ctx, withAlpha(pal.sheen, 0.78), ow * 0.62, peak, pointY - ry * 0.08,
        peak - rx * 0.03, topY + ry * 0.14, cx - rx * 0.24, topY + ry * 0.12);
      drawQuadStroke(ctx, withAlpha(pal.rim, 0.79), ow * 0.75, cx + rx * 0.14, topY + ry * 0.04,
        cx + rx * 0.65, topY + ry * 0.1, cx + rx * 0.82, cy - ry * 0.49);
      break;
    }

    case 'side_bangs': {
      const dir = facing === 'three_quarter_left' ? -1 : 1;
      const startX = fx - dir * rx * 0.42;
      const tipX = cx + shift + dir * rx * 0.78;
      ctx.beginPath();
      ctx.moveTo(startX, rootY);
      ctx.bezierCurveTo(
        fx + dir * rx * 0.18,
        rootY - ry * 0.14,
        fx + dir * rx * 0.85,
        cy - ry * 0.52,
        tipX,
        cy - ry * 0.12,
      );
      ctx.quadraticCurveTo(fx + dir * rx * 0.42, cy - ry * 0.28, fx + dir * rx * 0.08, cy - ry * 0.22);
      ctx.quadraticCurveTo(fx - dir * rx * 0.28, cy - ry * 0.24, cx - dir * rx * 0.86, cy - ry * 0.26);
      ctx.quadraticCurveTo(cx - dir * rx * 0.76, rootY + ry * 0.08, startX, rootY);
      ctx.closePath();

      ctx.fillStyle = makeHeadGrad(ctx, cx - rx, cy - ry * 0.4, cx + rx, rootY, pal);
      ctx.fill();
      tint();
      ctx.lineWidth = ow;
      ctx.strokeStyle = pal.ink;
      ctx.stroke();
      // Keep the highlights on the hair they light.
      ctx.clip();

      drawQuadStroke(
        ctx,
        withAlpha(pal.rim, 0.85),
        ow * 0.85,
        fx,
        rootY + ry * 0.04,
        fx + dir * rx * 0.46,
        cy - ry * 0.54,
        tipX - dir * rx * 0.06,
        cy - ry * 0.22,
      );
      break;
    }

    case 'curtain': {
      for (const s of [-1, 1] as const) {
        const edgeX = cx + s * rx * 0.92;
        ctx.beginPath();
        ctx.moveTo(fx, rootY);
        ctx.quadraticCurveTo(fx + s * rx * 0.58, rootY - ry * 0.08, edgeX, cy - ry * 0.14);
        ctx.quadraticCurveTo(fx + s * rx * 0.54, cy - ry * 0.26, fx + s * rx * 0.14, cy - ry * 0.36);
        ctx.quadraticCurveTo(fx + s * rx * 0.04, rootY + ry * 0.16, fx, rootY);
        ctx.closePath();
        ctx.fillStyle = s > 0 ? pal.mid : pal.shadow;
        ctx.fill();
        tint();
        ctx.lineWidth = ow * 0.9;
        ctx.strokeStyle = pal.ink;
        ctx.stroke();

        if (s > 0) {
          ctx.save();
          ctx.clip();
          drawQuadStroke(
            ctx,
            withAlpha(pal.rim, 0.8),
            ow * 0.75,
            fx + rx * 0.16,
            rootY + ry * 0.04,
            fx + rx * 0.58,
            cy - ry * 0.52,
            edgeX - rx * 0.08,
            cy - ry * 0.22,
          );
          ctx.restore();
        }
      }
      break;
    }

    case 'curls': {
      const curls: readonly [number, number, number][] = [
        [-0.64, -0.36, 0.24],
        [-0.24, -0.44, 0.27],
        [0.2, -0.44, 0.27],
        [0.62, -0.35, 0.24],
      ];
      // A staggered row of tapered locks. The inner hook follows each
      // lock's own guide so it never floats when volume changes.
      const baseY = suppressed ? cy - ry * 0.05 : cy - ry * 0.12;
      const fill = makeHeadGrad(ctx, cx - rx, cy - ry * 0.3, cx + rx, cy - ry * 0.8, pal);
      for (const [kx, ky, kr] of curls) {
        const x = cx + shift * 0.74 + rx * (kx * 0.88 + part * 0.09);
        const y = baseY + ky * ry;
        const r = rx * kr * (1 + volume * 0.11 + density * 0.08);
        const dir = kx < 0 ? -1 : 1;
        ctx.beginPath();
        ctx.moveTo(x - dir * r * 0.44, y - r * 0.94);
        ctx.bezierCurveTo(x + dir * r, y - r * 1.22, x + dir * r * 1.34, y + r * 0.26, x + dir * r * 0.56, y + r * 0.76);
        ctx.quadraticCurveTo(x + dir * r * 0.08, y + r * 1.12, x - dir * r * 0.54, y + r * 0.87);
        ctx.quadraticCurveTo(x - dir * r * 0.24, y + r * 0.86, x - dir * r * 0.14, y + r * 0.51);
        ctx.bezierCurveTo(x - dir * r * 1.32, y + r * 0.7, x - dir * r * 1.23, y - r * 0.74,
          x - dir * r * 0.44, y - r * 0.94);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        tint();
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = ow * 0.78;
        ctx.stroke();
        drawCurvedStroke(ctx, withAlpha(pal.deep, 0.65), ow * 0.63, x - dir * r * 0.14, y + r * 0.51,
          x + dir * r * 0.62, y + r * 0.33, x + dir * r * 0.27, y - r * 0.43, x - dir * r * 0.16, y - r * 0.14);
        drawQuadStroke(ctx, withAlpha(kx > 0 ? pal.rim : pal.sheen, 0.79), ow * 0.7,
          x - r * 0.12, y - r * 0.72, x + r * 0.55, y - r * 0.7, x + r * 0.68, y - r * 0.08);
      }
      break;
    }

    case 'swept': {
      const dir = facing === 'three_quarter_left' ? -1 : 1;
      const peakY = suppressed ? rootY - ry * 0.12 : cy - ry * (1.16 + volume * 0.14);
      ctx.beginPath();
      ctx.moveTo(cx - dir * rx * 0.86, cy - ry * 0.34);
      ctx.bezierCurveTo(
        fx - dir * rx * 0.55,
        peakY,
        fx + dir * rx * 0.45,
        peakY,
        cx + dir * rx * 0.86,
        cy - ry * 0.42,
      );
      ctx.quadraticCurveTo(fx + dir * rx * 0.15, cy - ry * 0.56, cx - dir * rx * 0.86, cy - ry * 0.34);
      ctx.closePath();

      ctx.fillStyle = makeHeadGrad(ctx, cx - rx, cy - ry * 0.4, cx + rx, peakY, pal);
      ctx.fill();
      tint();
      ctx.lineWidth = ow;
      ctx.strokeStyle = pal.ink;
      ctx.stroke();
      // Keep the highlights on the hair they light.
      ctx.clip();

      drawQuadStroke(
        ctx,
        withAlpha(pal.sheen, 0.75),
        ow * 0.85,
        fx - dir * rx * 0.36,
        cy - ry * 0.52,
        fx,
        peakY + ry * 0.18,
        fx + dir * rx * 0.44,
        cy - ry * 0.58,
      );
      drawQuadStroke(
        ctx,
        withAlpha(pal.rim, 0.88),
        ow * 0.95,
        fx + dir * rx * 0.05,
        peakY + ry * 0.26,
        fx + dir * rx * 0.54,
        peakY + ry * 0.24,
        cx + dir * rx * 0.82,
        cy - ry * 0.48,
      );
      break;
    }

    case 'parted': {
      const partX = fx - rx * 0.24;
      ctx.beginPath();
      ctx.moveTo(partX, rootY);
      ctx.quadraticCurveTo(fx + rx * 0.42, rootY - ry * 0.06, cx + rx * 0.88, cy - ry * 0.28);
      ctx.quadraticCurveTo(fx + rx * 0.32, cy - ry * 0.36, partX, cy - ry * 0.38);
      ctx.quadraticCurveTo(fx - rx * 0.58, cy - ry * 0.42, cx - rx * 0.88, cy - ry * 0.28);
      ctx.quadraticCurveTo(fx - rx * 0.65, rootY, partX, rootY);
      ctx.closePath();

      ctx.fillStyle = makeHeadGrad(ctx, cx - rx, cy - ry * 0.35, cx + rx, rootY, pal);
      ctx.fill();
      tint();
      ctx.lineWidth = ow;
      ctx.strokeStyle = pal.ink;
      ctx.stroke();
      // Keep the highlights on the hair they light.
      ctx.clip();

      drawQuadStroke(
        ctx,
        withAlpha(pal.rim, 0.82),
        ow * 0.8,
        partX + rx * 0.12,
        rootY + ry * 0.02,
        fx + rx * 0.48,
        rootY + ry * 0.04,
        cx + rx * 0.82,
        cy - ry * 0.34,
      );
      break;
    }
  }
  ctx.restore();
}

function paintCovering(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  hair: HairAndDetailsRecipe,
  facing: Facing,
  lightKey?: LightKey,
): void {
  if (hair.covering === 'none') return;

  const cx = skel.headCenter.x;
  const cy = skel.headCenter.y;
  const rx = skel.headRx;
  const ry = skel.headRy;
  const ow = outlineWidth(rx);
  const shift = getFaceShiftX(facing, rx);
  const rim = resolveRimColor(lightKey);
  const isNight = (lightKey as string | undefined) === 'night';

  const defaultCov =
    hair.covering === 'ribbon'
      ? '#cc4f39'
      : hair.covering === 'sun_hat'
        ? '#e8c484'
        : hair.covering === 'beanie'
          ? '#c48358'
          : '#70638a';
  const base = hair.coveringColor || defaultCov;
  const shadow = darken(base, isNight ? 0.44 : 0.32);
  const deep = darken(base, 0.54);
  const hi = lighten(base, isNight ? 0.18 : 0.3, isNight ? '#cadcf5' : '#ffebc4');

  ctx.save();
  switch (hair.covering) {
    case 'ribbon': {
      // Softly wraps bun base when high_bun is active, or crown band otherwise
      const hasBun = hair.crownStyle === 'high_bun';
      const kx = hasBun ? cx - shift * 0.72 : cx - shift * 0.5;
      const ky = hasBun ? cy - ry * 0.84 : cy - ry * 0.68;
      const tailDir = facing === 'three_quarter_left' ? 1 : -1;

      // Sweep the forked tail around the temple, clear of both eyes.
      ctx.beginPath();
      ctx.moveTo(kx, ky);
      ctx.quadraticCurveTo(kx + tailDir * rx * 0.9, ky, cx + tailDir * rx * 1.09, ky + ry * 0.86);
      ctx.lineTo(cx + tailDir * rx * 0.9, ky + ry * 0.69);
      ctx.lineTo(cx + tailDir * rx * 0.76, ky + ry * 0.86);
      ctx.quadraticCurveTo(kx + tailDir * rx * 0.59, ky + ry * 0.21, kx, ky);
      ctx.closePath();
      ctx.fillStyle = shadow;
      ctx.fill();
      ctx.lineWidth = ow * 0.88;
      ctx.strokeStyle = INK;
      ctx.stroke();

      // Band + soft bow loop
      ctx.beginPath();
      ctx.ellipse(kx, ky, rx * 0.38, ry * 0.12, -tailDir * 0.15, 0, Math.PI * 2);
      ctx.fillStyle = base;
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(kx + tailDir * rx * 0.24, ky - ry * 0.06, rx * 0.2, ry * 0.13, tailDir * 0.35, 0, Math.PI * 2);
      ctx.fillStyle = hi;
      ctx.fill();
      ctx.stroke();

      drawQuadStroke(
        ctx,
        withAlpha(rim, 0.85),
        ow * 0.75,
        kx - rx * 0.18,
        ky - ry * 0.09,
        kx,
        ky - ry * 0.13,
        kx + rx * 0.24,
        ky - ry * 0.08,
      );
      break;
    }

    case 'sun_hat': {
      const brimY = cy - ry * 0.64;
      const brimRx = rx * 1.66;
      const brimRy = ry * 0.34;
      const tilt = facing === 'three_quarter_right' ? -0.06 : facing === 'three_quarter_left' ? 0.06 : 0;

      ctx.translate(cx + shift * 0.25, brimY);
      ctx.rotate(tilt);

      // Wide woven brim
      ctx.beginPath();
      ctx.ellipse(0, 0, brimRx, brimRy, 0, 0, Math.PI * 2);
      const brimGrad = ctx.createLinearGradient(-brimRx, 0, brimRx, -brimRy);
      brimGrad.addColorStop(0, shadow);
      brimGrad.addColorStop(0.55, base);
      brimGrad.addColorStop(1, hi);
      ctx.fillStyle = brimGrad;
      ctx.fill();
      ctx.lineWidth = ow;
      ctx.strokeStyle = INK;
      ctx.stroke();

      // Subtle underside brim shadow & woven concentric line
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.04, brimRx * 0.74, brimRy * 0.62, 0, 0, Math.PI * 2);
      ctx.strokeStyle = withAlpha(deep, 0.38);
      ctx.lineWidth = ow * 0.65;
      ctx.stroke();

      // Rounded crown dome
      const domeRx = rx * 0.96;
      const domeH = ry * 0.66;
      ctx.beginPath();
      ctx.moveTo(-domeRx, -ry * 0.04);
      ctx.bezierCurveTo(-domeRx * 0.95, -domeH * 1.08, domeRx * 0.95, -domeH * 1.08, domeRx, -ry * 0.04);
      ctx.quadraticCurveTo(0, ry * 0.14, -domeRx, -ry * 0.04);
      ctx.closePath();
      ctx.fillStyle = brimGrad;
      ctx.fill();
      ctx.lineWidth = ow;
      ctx.strokeStyle = INK;
      ctx.stroke();

      // Contrasting hatband wrapping crown base
      const bandColor = mixHex(deep, '#975347', 0.45);
      ctx.beginPath();
      ctx.moveTo(-domeRx * 0.98, -ry * 0.06);
      ctx.quadraticCurveTo(0, ry * 0.12, domeRx * 0.98, -ry * 0.06);
      ctx.lineTo(domeRx * 0.93, -ry * 0.24);
      ctx.quadraticCurveTo(0, -ry * 0.06, -domeRx * 0.93, -ry * 0.24);
      ctx.closePath();
      ctx.fillStyle = bandColor;
      ctx.fill();
      ctx.lineWidth = ow * 0.85;
      ctx.strokeStyle = INK;
      ctx.stroke();

      // Warm rim on right dome and right brim edge
      drawQuadStroke(
        ctx,
        withAlpha(rim, 0.88),
        ow * 1.05,
        domeRx * 0.12,
        -domeH * 0.84,
        domeRx * 0.72,
        -domeH * 0.74,
        domeRx * 0.94,
        -ry * 0.12,
      );
      drawQuadStroke(
        ctx,
        withAlpha(rim, 0.85),
        ow * 0.95,
        brimRx * 0.36,
        -brimRy * 0.82,
        brimRx * 0.96,
        -brimRy * 0.56,
        brimRx * 0.96,
        brimRy * 0.18,
      );
      break;
    }

    case 'beanie': {
      const cuffY = cy - ry * 0.48;
      const domeTop = cy - ry * 1.24;
      const capW = rx * 1.04;

      // Rounded knit dome with gentle slouch peak
      ctx.beginPath();
      ctx.moveTo(-capW + cx, cuffY);
      ctx.bezierCurveTo(
        cx - capW * 1.02,
        domeTop + ry * 0.16,
        cx - capW * 0.45,
        domeTop,
        cx - shift * 0.25,
        domeTop,
      );
      ctx.bezierCurveTo(
        cx + capW * 0.52,
        domeTop,
        cx + capW * 1.02,
        domeTop + ry * 0.16,
        cx + capW,
        cuffY,
      );
      ctx.quadraticCurveTo(cx, cuffY + ry * 0.14, cx - capW, cuffY);
      ctx.closePath();

      const grad = ctx.createLinearGradient(cx - capW, cuffY, cx + capW, domeTop);
      grad.addColorStop(0, shadow);
      grad.addColorStop(0.55, base);
      grad.addColorStop(1, hi);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = ow;
      ctx.strokeStyle = INK;
      ctx.stroke();

      // Thick folded ribbed knit cuff
      const cuffH = ry * 0.24;
      ctx.beginPath();
      ctx.moveTo(cx - capW * 1.04, cuffY - cuffH * 0.6);
      ctx.quadraticCurveTo(cx, cuffY - cuffH * 0.2, cx + capW * 1.04, cuffY - cuffH * 0.6);
      ctx.lineTo(cx + capW * 1.02, cuffY + cuffH * 0.45);
      ctx.quadraticCurveTo(cx, cuffY + cuffH * 0.85, cx - capW * 1.02, cuffY + cuffH * 0.45);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = ow;
      ctx.strokeStyle = INK;
      ctx.stroke();

      // Ribbed vertical knit stitch lines on cuff
      for (let i = -3; i <= 3; i++) {
        const ribX = cx + i * rx * 0.25;
        const curveOff = Math.abs(i) * -0.025 * ry;
        drawQuadStroke(
          ctx,
          withAlpha(deep, 0.55),
          ow * 0.68,
          ribX,
          cuffY - cuffH * 0.36 + curveOff,
          ribX,
          cuffY + curveOff,
          ribX,
          cuffY + cuffH * 0.46 + curveOff,
        );
      }

      drawQuadStroke(
        ctx,
        withAlpha(rim, 0.88),
        ow * 1.05,
        cx + rx * 0.08,
        domeTop + ry * 0.04,
        cx + rx * 0.68,
        domeTop + ry * 0.14,
        cx + capW * 0.96,
        cuffY - cuffH * 0.65,
      );
      break;
    }

    case 'headscarf': {
      const browY = cy - ry * 0.56;
      const topY = cy - ry * 1.08;
      const w = rx * 1.06;

      // Draped headscarf hugging crown and framing temples down toward nape
      ctx.beginPath();
      ctx.moveTo(cx - w, cy + ry * 0.12);
      ctx.bezierCurveTo(cx - w * 1.04, topY + ry * 0.18, cx - w * 0.52, topY, cx, topY);
      ctx.bezierCurveTo(cx + w * 0.52, topY, cx + w * 1.04, topY + ry * 0.18, cx + w, cy + ry * 0.12);
      ctx.quadraticCurveTo(cx + w * 0.92, cy + ry * 0.48, cx + w * 0.72, cy + ry * 0.64);
      ctx.quadraticCurveTo(cx + w * 0.86, cy - ry * 0.12, cx + shift * 0.4, browY);
      ctx.quadraticCurveTo(cx - w * 0.86, cy - ry * 0.12, cx - w * 0.72, cy + ry * 0.64);
      ctx.quadraticCurveTo(cx - w * 0.92, cy + ry * 0.48, cx - w, cy + ry * 0.12);
      ctx.closePath();

      const grad = ctx.createLinearGradient(cx - w, cy, cx + w, topY);
      grad.addColorStop(0, shadow);
      grad.addColorStop(0.55, base);
      grad.addColorStop(1, hi);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = ow;
      ctx.strokeStyle = INK;
      ctx.stroke();

      // Rear wrap coverage when facing === 'back'
      if (facing === 'back') {
        ctx.beginPath();
        ctx.moveTo(cx - w * 0.95, cy + ry * 0.08);
        ctx.quadraticCurveTo(cx, cy + ry * 0.48, cx + w * 0.95, cy + ry * 0.08);
        ctx.lineTo(cx + w * 0.78, cy + ry * 0.78);
        ctx.quadraticCurveTo(cx, cy + ry * 0.98, cx - w * 0.78, cy + ry * 0.78);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.stroke();
      }

      // Soft cross-drape fold lines across crown + draped side tail
      drawQuadStroke(
        ctx,
        withAlpha(deep, 0.55),
        ow * 0.82,
        cx - w * 0.68,
        cy - ry * 0.36,
        cx,
        browY - ry * 0.12,
        cx + w * 0.68,
        cy - ry * 0.36,
      );
      drawQuadStroke(
        ctx,
        withAlpha(rim, 0.86),
        ow * 1.0,
        cx + rx * 0.1,
        topY + ry * 0.05,
        cx + w * 0.72,
        topY + ry * 0.18,
        cx + w * 0.98,
        cy - ry * 0.15,
      );

      // Soft knotted side tail draping at temple/nape
      const tailDir = facing === 'three_quarter_left' ? 1 : -1;
      const knotX = cx + tailDir * w * 0.78;
      const knotY = cy + ry * 0.44;
      ctx.beginPath();
      ctx.moveTo(knotX, knotY);
      ctx.quadraticCurveTo(knotX + tailDir * rx * 0.32, knotY + ry * 0.36, knotX + tailDir * rx * 0.18, knotY + ry * 0.76);
      ctx.quadraticCurveTo(knotX - tailDir * rx * 0.06, knotY + ry * 0.52, knotX - tailDir * rx * 0.12, knotY + ry * 0.18);
      ctx.closePath();
      ctx.fillStyle = shadow;
      ctx.fill();
      ctx.lineWidth = ow * 0.88;
      ctx.strokeStyle = INK;
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

export function paintHairFrontAndDetails(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  hair: HairAndDetailsRecipe,
  facing: Facing,
  lightKey?: LightKey,
  face?: FaceRecipe,
): void {
  const pal = resolveHairPalette(hair, lightKey);
  const anchors = face && resolveFaceAnchors(skel, face, facing);
  const beardPal = hair.beardColor
    ? resolveHairPalette({ ...hair, color: hair.beardColor, gray: 0 }, lightKey)
    : pal;

  // On back facing, renderCharacter draws paintFace (skin head oval) between
  // paintHairBack and paintHairFrontAndDetails, so paint the rear scalp and
  // back-of-head hair attachments cleanly over the cranium while keeping ears clear.
  if (facing === 'back') {
    paintHairBack(ctx, skel, hair, facing, lightKey, anchors);
  }

  // 1. Facial hair (hidden on back)
  paintFacialHair(ctx, skel, hair, facing, beardPal, anchors);

  // 2. Eyewear (hidden on back)
  paintEyewear(ctx, skel, hair, facing, lightKey, anchors);

  // 3. Side hair strands/braids/locs framing cheeks (leaves room if hearing aid is present)
  const templePal = hair.templeGray
    ? resolveHairPalette({ ...hair, gray: lerp(hair.gray, 1, clamp(hair.templeGray, 0, 1)) }, lightKey)
    : pal;
  paintSideHair(ctx, skel, hair, facing, templePal);

  // 4. Anatomical left/right behind-the-ear hearing aids
  if (hair.hearingAid === 'left' || hair.hearingAid === 'both') {
    paintHearingAidSide(ctx, skel, 'left', facing, anchors?.earL);
  }
  if (hair.hearingAid === 'right' || hair.hearingAid === 'both') {
    paintHearingAidSide(ctx, skel, 'right', facing, anchors?.earR);
  }

  const scalpPal = thinPalette(pal, adjustment(hair.density), face && resolveSkinPalette(face.skinDepth, face.undertone, lightKey).mid);

  // 5. Crown volume (suppressed cleanly when sun_hat / beanie / headscarf is worn)
  paintCrownHair(ctx, skel, hair, facing, scalpPal, anchors);

  // 6. Front hair / bangs (tucked cleanly under hats when covering suppresses crown)
  paintFrontHair(ctx, skel, hair, facing, scalpPal, anchors);

  // 7. Coverings (ribbon, sun_hat, beanie, headscarf)
  paintCovering(ctx, skel, hair, facing, lightKey);
  paintJewelry(ctx, skel, hair, facing, pal, anchors);
}
