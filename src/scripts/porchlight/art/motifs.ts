import { paintBakedLoaf } from '../activities/breadBench';
import {
  MOTIF_CATALOG,
  PERSONAL_PLACEHOLDER_LABEL,
  type DesignBorderKind,
  type DesignPlacement,
  type DrawerDesign,
  type MotifId,
} from '../sim/drawer';
import type { LoafRecipe } from '../sim/types';

const PALETTE = {
  ink: '#392c36',
  cream: '#fff1d1',
  creamShadow: '#ebd7ad',
  tabby: '#e57b30',
  tabbyLight: '#f49c42',
  tabbyStripe: '#9c431a',
  brick: '#975347',
  brickAlert: '#b84237',
  mesquite: '#38615a',
  mesquiteLight: '#4e7e75',
  violet: '#70638a',
  violetLight: '#8e80a8',
  honey: '#ffc077',
  honeyGlow: '#ffe7ab',
} as const;

const DEFAULT_CACHE_ENTRIES = 48;

/** Options controlling how a drawer design is rasterized onto an offscreen canvas. */
export interface ComposeDesignOptions {
  width: number;
  height: number;
  placement?: DesignPlacement | null;
  hidePersonalArt?: boolean;
  loafLookup?: (loafId: string) => LoafRecipe | null;
  imageLookup?: (sourceId: string) => CanvasImageSource | null;
  /** Optional cache key discriminator so preview & committed caches stay separate. */
  isPreview?: boolean;
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(Math.max(0, r), w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function irregularStickerPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const jx = Math.max(1, w * 0.016);
  const jy = Math.max(1, h * 0.016);
  const rad = Math.min(Math.max(2, r), w * 0.28, h * 0.28);
  ctx.beginPath();
  ctx.moveTo(x + rad, y + jy * 0.4);
  ctx.quadraticCurveTo(x + w * 0.34, y - jy * 0.6, x + w * 0.66, y + jy * 0.25);
  ctx.quadraticCurveTo(x + w - rad * 0.6, y - jy * 0.3, x + w - rad, y + jy * 0.35);
  ctx.quadraticCurveTo(x + w + jx * 0.5, y + jy * 0.1, x + w - jx * 0.2, y + rad);
  ctx.quadraticCurveTo(x + w + jx * 0.6, y + h * 0.52, x + w - jx * 0.3, y + h - rad);
  ctx.quadraticCurveTo(x + w + jx * 0.3, y + h + jy * 0.4, x + w - rad, y + h - jy * 0.3);
  ctx.quadraticCurveTo(x + w * 0.62, y + h + jy * 0.6, x + w * 0.3, y + h - jy * 0.2);
  ctx.quadraticCurveTo(x + rad * 0.8, y + h + jy * 0.35, x + rad, y + h - jy * 0.4);
  ctx.quadraticCurveTo(x - jx * 0.4, y + h + jy * 0.2, x + jx * 0.2, y + h - rad);
  ctx.quadraticCurveTo(x - jx * 0.6, y + h * 0.46, x + jx * 0.3, y + rad);
  ctx.quadraticCurveTo(x - jx * 0.3, y - jy * 0.2, x + rad, y + jy * 0.4);
  ctx.closePath();
}

function drawTabbyEar(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  tx: number,
  ty: number,
  ox: number,
  oy: number,
): void {
  ctx.fillStyle = PALETTE.tabby;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.026;
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(tx, ty);
  ctx.lineTo(ox, oy);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const ix = (bx + tx + ox) / 3;
  const iy = (by + ty + oy) / 3;
  ctx.fillStyle = PALETTE.brick;
  ctx.beginPath();
  ctx.moveTo((bx + ix) * 0.5, (by + iy) * 0.5);
  ctx.lineTo((tx + ix) * 0.52, (ty + iy) * 0.52);
  ctx.lineTo((ox + ix) * 0.5, (oy + iy) * 0.5);
  ctx.closePath();
  ctx.fill();
}

function drawCatFaceFeatures(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale = 1,
  sleeping = false,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.024;

  // Forehead M-stripes
  ctx.strokeStyle = PALETTE.tabbyStripe;
  ctx.lineWidth = 0.022;
  for (const offset of [-0.045, 0, 0.045]) {
    ctx.beginPath();
    ctx.moveTo(offset, -0.14);
    ctx.lineTo(offset * 0.7, -0.075);
    ctx.stroke();
  }

  // Eyes
  if (sleeping) {
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 0.024;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * 0.075, -0.01, 0.036, 0.15, Math.PI - 0.15);
      ctx.stroke();
    }
  } else {
    for (const side of [-1, 1]) {
      ctx.fillStyle = PALETTE.cream;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 0.022;
      ctx.beginPath();
      ctx.arc(side * 0.075, -0.01, 0.048, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.arc(side * 0.078, -0.012, 0.016, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Nose & muzzle
  ctx.fillStyle = PALETTE.brick;
  ctx.beginPath();
  ctx.moveTo(-0.022, 0.035);
  ctx.lineTo(0.022, 0.035);
  ctx.lineTo(0, 0.056);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.02;
  ctx.beginPath();
  ctx.moveTo(-0.032, 0.074);
  ctx.lineTo(0.032, 0.074);
  ctx.stroke();

  ctx.restore();
}

function paintBufferingMotif(ctx: CanvasRenderingContext2D): void {
  // Tail wrapping around right side
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.088;
  ctx.beginPath();
  ctx.moveTo(0.08, 0.34);
  ctx.quadraticCurveTo(0.32, 0.35, 0.28, 0.14);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.tabby;
  ctx.lineWidth = 0.052;
  ctx.beginPath();
  ctx.moveTo(0.08, 0.34);
  ctx.quadraticCurveTo(0.32, 0.35, 0.28, 0.14);
  ctx.stroke();

  // Chubby sitting body
  ctx.fillStyle = PALETTE.tabby;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.028;
  ctx.beginPath();
  ctx.ellipse(-0.04, 0.18, 0.19, 0.21, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cream chest bib & front paws
  ctx.fillStyle = PALETTE.tabbyLight;
  ctx.beginPath();
  ctx.ellipse(-0.04, 0.20, 0.095, 0.13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Flank stripes
  ctx.strokeStyle = PALETTE.tabbyStripe;
  ctx.lineWidth = 0.024;
  ctx.beginPath();
  ctx.moveTo(-0.20, 0.14);
  ctx.quadraticCurveTo(-0.13, 0.16, -0.10, 0.19);
  ctx.moveTo(-0.21, 0.23);
  ctx.quadraticCurveTo(-0.14, 0.24, -0.11, 0.26);
  ctx.stroke();

  // Front paws
  ctx.fillStyle = PALETTE.cream;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.024;
  for (const px of [-0.10, 0.02]) {
    ctx.beginPath();
    ctx.ellipse(px, 0.36, 0.045, 0.032, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Ears & round head
  drawTabbyEar(ctx, -0.20, -0.14, -0.23, -0.32, -0.07, -0.22);
  drawTabbyEar(ctx, 0.01, -0.22, 0.15, -0.32, 0.13, -0.14);

  ctx.fillStyle = PALETTE.tabby;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.028;
  ctx.beginPath();
  ctx.ellipse(-0.04, -0.09, 0.19, 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Wide blank staring eyes (slightly off-center gaze)
  drawCatFaceFeatures(ctx, -0.04, -0.085, 1.05, false);

  // 3 crisp cream/brick loading dots arcing above right ear
  const dots: ReadonlyArray<readonly [number, number]> = [
    [0.18, -0.33],
    [0.29, -0.37],
    [0.39, -0.31],
  ];
  for (const [dx, dy] of dots) {
    ctx.fillStyle = PALETTE.cream;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 0.022;
    ctx.beginPath();
    ctx.arc(dx, dy, 0.046, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.brick;
    ctx.beginPath();
    ctx.arc(dx, dy, 0.025, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBouleSilhouettePath(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.beginPath();
  ctx.moveTo(cx - 0.19, cy + 0.09);
  ctx.bezierCurveTo(cx - 0.21, cy - 0.09, cx - 0.11, cy - 0.16, cx, cy - 0.16);
  ctx.bezierCurveTo(cx + 0.11, cy - 0.16, cx + 0.21, cy - 0.09, cx + 0.19, cy + 0.09);
  ctx.quadraticCurveTo(cx + 0.18, cy + 0.14, cx, cy + 0.14);
  ctx.quadraticCurveTo(cx - 0.18, cy + 0.14, cx - 0.19, cy + 0.09);
  ctx.closePath();
}

function paintEmotionalSupportLoafMotif(ctx: CanvasRenderingContext2D): void {
  // Subtle shared resting shadow under twin loaves
  ctx.fillStyle = 'rgba(57, 44, 54, 0.22)';
  ctx.beginPath();
  ctx.ellipse(-0.22, 0.22, 0.19, 0.036, 0, 0, Math.PI * 2);
  ctx.ellipse(0.22, 0.22, 0.19, 0.036, 0, 0, Math.PI * 2);
  ctx.fill();

  // Left twin: golden scored sourdough boule
  const lx = -0.22;
  const ly = 0.05;
  drawBouleSilhouettePath(ctx, lx, ly);
  ctx.fillStyle = PALETTE.honey;
  ctx.fill();
  ctx.save();
  drawBouleSilhouettePath(ctx, lx, ly);
  ctx.clip();
  ctx.fillStyle = PALETTE.brick;
  ctx.globalAlpha = 0.28;
  ctx.fillRect(lx - 0.22, ly + 0.05, 0.44, 0.12);
  ctx.globalAlpha = 1;
  ctx.restore();
  drawBouleSilhouettePath(ctx, lx, ly);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.026;
  ctx.stroke();

  // Three curved sourdough score slashes
  for (const offset of [-0.08, 0, 0.08]) {
    ctx.strokeStyle = PALETTE.cream;
    ctx.lineWidth = 0.032;
    ctx.beginPath();
    ctx.moveTo(lx + offset - 0.04, ly - 0.10);
    ctx.quadraticCurveTo(lx + offset, ly - 0.02, lx + offset + 0.04, ly + 0.04);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.brick;
    ctx.lineWidth = 0.015;
    ctx.beginPath();
    ctx.moveTo(lx + offset - 0.035, ly - 0.095);
    ctx.quadraticCurveTo(lx + offset + 0.008, ly - 0.02, lx + offset + 0.045, ly + 0.045);
    ctx.stroke();
  }

  // Right twin: identical-silhouette curled orange tabby loaf
  const rx = 0.22;
  const ry = 0.05;
  // Tiny tucked ears peeking softly on top-left of the loaf silhouette
  ctx.fillStyle = PALETTE.tabby;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.022;
  for (const ex of [-0.11, -0.02]) {
    ctx.beginPath();
    ctx.moveTo(rx + ex - 0.03, ry - 0.12);
    ctx.lineTo(rx + ex, ry - 0.20);
    ctx.lineTo(rx + ex + 0.03, ry - 0.13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  drawBouleSilhouettePath(ctx, rx, ry);
  ctx.fillStyle = PALETTE.tabby;
  ctx.fill();
  ctx.save();
  drawBouleSilhouettePath(ctx, rx, ry);
  ctx.clip();
  ctx.fillStyle = PALETTE.tabbyLight;
  ctx.beginPath();
  ctx.ellipse(rx - 0.04, ry + 0.05, 0.12, 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  drawBouleSilhouettePath(ctx, rx, ry);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.026;
  ctx.stroke();

  // Matching 3 tabby stripes echoing the bread slashes
  ctx.strokeStyle = PALETTE.tabbyStripe;
  ctx.lineWidth = 0.024;
  for (const offset of [0.01, 0.08, 0.14]) {
    ctx.beginPath();
    ctx.moveTo(rx + offset - 0.04, ry - 0.10);
    ctx.quadraticCurveTo(rx + offset, ry - 0.02, rx + offset + 0.03, ry + 0.04);
    ctx.stroke();
  }

  // Calm loaf face near left-front of silhouette
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.019;
  ctx.beginPath();
  ctx.arc(rx - 0.11, ry - 0.02, 0.02, 0.2, Math.PI - 0.2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(rx - 0.04, ry - 0.02, 0.02, 0.2, Math.PI - 0.2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.brick;
  ctx.beginPath();
  ctx.arc(rx - 0.075, ry + 0.01, 0.012, 0, Math.PI * 2);
  ctx.fill();
}

function paintMeetingNapMotif(ctx: CanvasRenderingContext2D): void {
  // Chunky laptop lid / screen behind cat
  ctx.fillStyle = PALETTE.mesquite;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.026;
  ctx.beginPath();
  ctx.moveTo(-0.34, -0.32);
  ctx.lineTo(0.24, -0.34);
  ctx.lineTo(0.28, 0.06);
  ctx.lineTo(-0.30, 0.08);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing pale screen behind cat's chin
  const screenGlow = ctx.createRadialGradient(-0.02, -0.10, 0.02, -0.02, -0.10, 0.30);
  screenGlow.addColorStop(0, '#fff9e4');
  screenGlow.addColorStop(0.65, PALETTE.cream);
  screenGlow.addColorStop(1, PALETTE.honeyGlow);
  ctx.fillStyle = screenGlow;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.018;
  ctx.beginPath();
  ctx.moveTo(-0.29, -0.27);
  ctx.lineTo(0.19, -0.29);
  ctx.lineTo(0.22, 0.02);
  ctx.lineTo(-0.26, 0.03);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle meeting grid/bars on glowing screen
  ctx.fillStyle = 'rgba(112, 99, 138, 0.25)';
  ctx.fillRect(-0.23, -0.23, 0.17, 0.10);
  ctx.fillRect(-0.03, -0.23, 0.17, 0.10);
  ctx.fillStyle = 'rgba(56, 97, 90, 0.22)';
  ctx.fillRect(-0.23, -0.10, 0.28, 0.03);

  // Chunky keyboard base
  ctx.fillStyle = PALETTE.mesquiteLight;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.026;
  ctx.beginPath();
  ctx.moveTo(-0.30, 0.08);
  ctx.lineTo(0.28, 0.06);
  ctx.lineTo(0.40, 0.27);
  ctx.lineTo(-0.38, 0.29);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Key rows
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.014;
  ctx.beginPath();
  ctx.moveTo(-0.26, 0.14);
  ctx.lineTo(0.25, 0.12);
  ctx.moveTo(-0.29, 0.19);
  ctx.lineTo(0.29, 0.17);
  ctx.stroke();

  // Melted sleeping cat draped across laptop
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.072;
  ctx.beginPath();
  ctx.moveTo(0.20, 0.18);
  ctx.quadraticCurveTo(0.39, 0.19, 0.34, 0.34);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.tabby;
  ctx.lineWidth = 0.042;
  ctx.beginPath();
  ctx.moveTo(0.20, 0.18);
  ctx.quadraticCurveTo(0.39, 0.19, 0.34, 0.34);
  ctx.stroke();

  // Plush melted body across keyboard
  ctx.fillStyle = PALETTE.tabby;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.026;
  ctx.beginPath();
  ctx.ellipse(0.05, 0.12, 0.24, 0.12, -0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Back stripes
  ctx.strokeStyle = PALETTE.tabbyStripe;
  ctx.lineWidth = 0.022;
  for (const sx of [0.02, 0.10, 0.18]) {
    ctx.beginPath();
    ctx.moveTo(sx, 0.02);
    ctx.quadraticCurveTo(sx + 0.02, 0.08, sx, 0.14);
    ctx.stroke();
  }

  // Limp dangling paw over front edge
  ctx.fillStyle = PALETTE.tabbyLight;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.022;
  ctx.beginPath();
  ctx.ellipse(-0.22, 0.27, 0.048, 0.07, 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Sleeping head resting chin-down right against the glowing screen
  drawTabbyEar(ctx, -0.22, -0.03, -0.24, -0.17, -0.11, -0.08);
  drawTabbyEar(ctx, -0.05, -0.09, 0.05, -0.17, 0.03, -0.03);

  ctx.fillStyle = PALETTE.tabby;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.026;
  ctx.beginPath();
  ctx.ellipse(-0.10, 0.05, 0.14, 0.11, -0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Warm screen bounce glow on cheek
  ctx.fillStyle = 'rgba(255, 241, 209, 0.35)';
  ctx.beginPath();
  ctx.ellipse(-0.13, 0.08, 0.08, 0.04, 0, 0, Math.PI * 2);
  ctx.fill();

  drawCatFaceFeatures(ctx, -0.11, 0.06, 0.72, true);
}

function paintLowBatteryMotif(ctx: CanvasRenderingContext2D): void {
  // Dark shelf ledge
  ctx.fillStyle = PALETTE.ink;
  roundedRectPath(ctx, -0.43, -0.01, 0.62, 0.11, 0.02);
  ctx.fill();
  ctx.fillStyle = PALETTE.violet;
  ctx.fillRect(-0.41, 0.0, 0.58, 0.024);

  // Melted puddle cat oozing over the right shelf edge
  ctx.fillStyle = PALETTE.tabby;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.026;
  ctx.beginPath();
  ctx.moveTo(-0.34, -0.01);
  ctx.bezierCurveTo(-0.35, -0.13, -0.16, -0.17, 0.02, -0.15);
  ctx.bezierCurveTo(0.16, -0.13, 0.22, -0.04, 0.21, 0.14);
  ctx.bezierCurveTo(0.21, 0.28, 0.17, 0.36, 0.09, 0.36);
  ctx.bezierCurveTo(0.01, 0.36, 0.02, 0.25, 0.02, 0.13);
  ctx.bezierCurveTo(0.02, 0.03, -0.04, 0.0, -0.14, 0.0);
  ctx.lineTo(-0.34, 0.0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Floppy ear and exhausted half-closed eyes on the melted head
  ctx.fillStyle = PALETTE.tabby;
  ctx.beginPath();
  ctx.moveTo(0.17, 0.11);
  ctx.lineTo(0.26, 0.14);
  ctx.lineTo(0.18, 0.21);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Flank stripes on the shelf puddle
  ctx.strokeStyle = PALETTE.tabbyStripe;
  ctx.lineWidth = 0.024;
  for (const sx of [-0.20, -0.11, -0.02]) {
    ctx.beginPath();
    ctx.moveTo(sx, -0.13);
    ctx.quadraticCurveTo(sx + 0.01, -0.07, sx - 0.01, -0.02);
    ctx.stroke();
  }

  // Tired flat eyes + nose
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.02;
  ctx.beginPath();
  ctx.moveTo(0.05, 0.21);
  ctx.lineTo(0.10, 0.21);
  ctx.moveTo(0.13, 0.21);
  ctx.lineTo(0.18, 0.21);
  ctx.stroke();
  ctx.fillStyle = PALETTE.brick;
  ctx.beginPath();
  ctx.arc(0.115, 0.26, 0.016, 0, Math.PI * 2);
  ctx.fill();

  // Curling tail sweeping upward-right with a battery gauge on it
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.074;
  ctx.beginPath();
  ctx.moveTo(-0.30, -0.07);
  ctx.bezierCurveTo(-0.38, -0.22, -0.14, -0.32, 0.04, -0.28);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.tabby;
  ctx.lineWidth = 0.044;
  ctx.beginPath();
  ctx.moveTo(-0.30, -0.07);
  ctx.bezierCurveTo(-0.38, -0.22, -0.14, -0.32, 0.04, -0.28);
  ctx.stroke();

  // Battery gauge anchored on the curling tail tip (one brick-red bar!)
  const bx = 0.06;
  const by = -0.35;
  const bw = 0.26;
  const bh = 0.14;
  ctx.fillStyle = PALETTE.cream;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.024;
  roundedRectPath(ctx, bx, by, bw, bh, 0.028);
  ctx.fill();
  ctx.stroke();

  // Battery terminal nub
  ctx.fillStyle = PALETTE.ink;
  roundedRectPath(ctx, bx + bw, by + bh * 0.28, 0.032, bh * 0.44, 0.01);
  ctx.fill();

  // Inner dark track
  ctx.fillStyle = PALETTE.ink;
  roundedRectPath(ctx, bx + 0.024, by + 0.024, bw - 0.048, bh - 0.048, 0.014);
  ctx.fill();

  // Single brick-red bar on the left
  ctx.fillStyle = PALETTE.brickAlert;
  roundedRectPath(ctx, bx + 0.036, by + 0.036, 0.052, bh - 0.072, 0.01);
  ctx.fill();
}

function paintAway2007Motif(ctx: CanvasRenderingContext2D): void {
  // Drop shadow behind retro IM window
  ctx.fillStyle = 'rgba(57, 44, 54, 0.24)';
  roundedRectPath(ctx, -0.36, -0.30, 0.76, 0.66, 0.045);
  ctx.fill();

  // Cream window body
  ctx.fillStyle = PALETTE.cream;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.026;
  roundedRectPath(ctx, -0.39, -0.34, 0.76, 0.66, 0.04);
  ctx.fill();
  ctx.stroke();

  // Chunky teal title bar (no brand names)
  ctx.fillStyle = PALETTE.mesquite;
  roundedRectPath(ctx, -0.378, -0.328, 0.736, 0.13, 0.025);
  ctx.fill();
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.022;
  ctx.beginPath();
  ctx.moveTo(-0.39, -0.20);
  ctx.lineTo(0.37, -0.20);
  ctx.stroke();

  // Decorative title bar status dot & close box [x]
  ctx.fillStyle = PALETTE.honey;
  ctx.beginPath();
  ctx.arc(-0.31, -0.264, 0.028, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.cream;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.018;
  roundedRectPath(ctx, 0.24, -0.305, 0.085, 0.082, 0.015);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = PALETTE.brick;
  ctx.lineWidth = 0.02;
  ctx.beginPath();
  ctx.moveTo(0.263, -0.283);
  ctx.lineTo(0.302, -0.244);
  ctx.moveTo(0.302, -0.283);
  ctx.lineTo(0.263, -0.244);
  ctx.stroke();

  // Tiny orange tabby buddy avatar icon on left
  ctx.fillStyle = PALETTE.honeyGlow;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.02;
  roundedRectPath(ctx, -0.32, -0.13, 0.23, 0.23, 0.025);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  roundedRectPath(ctx, -0.31, -0.12, 0.21, 0.21, 0.02);
  ctx.clip();
  drawTabbyEar(ctx, -0.28, -0.02, -0.27, -0.10, -0.21, -0.05);
  drawTabbyEar(ctx, -0.19, -0.05, -0.14, -0.10, -0.13, -0.02);
  ctx.fillStyle = PALETTE.tabby;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.018;
  ctx.beginPath();
  ctx.ellipse(-0.205, 0.015, 0.075, 0.065, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  drawCatFaceFeatures(ctx, -0.205, 0.018, 0.42, false);
  ctx.restore();

  // Sleepy crescent moon in right status area
  ctx.fillStyle = PALETTE.honey;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.022;
  ctx.beginPath();
  ctx.arc(0.14, -0.02, 0.11, -0.9, 2.35, false);
  ctx.arc(0.19, -0.04, 0.088, 2.1, -0.65, true);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle sleepy eye arc & tiny z-dots
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.016;
  ctx.beginPath();
  ctx.arc(0.11, -0.01, 0.02, 0.2, Math.PI - 0.2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.violet;
  ctx.beginPath();
  ctx.arc(0.26, -0.11, 0.015, 0, Math.PI * 2);
  ctx.arc(0.30, -0.15, 0.011, 0, Math.PI * 2);
  ctx.fill();

  // Graphic chat input bar along bottom of window
  ctx.fillStyle = PALETTE.creamShadow;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.018;
  roundedRectPath(ctx, -0.32, 0.16, 0.46, 0.095, 0.02);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = PALETTE.mesquite;
  roundedRectPath(ctx, 0.17, 0.16, 0.14, 0.095, 0.02);
  ctx.fill();
  ctx.stroke();
}

function paintLocalCryptidMotif(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.rotate(-0.045);

  // Faux field-sketch parchment card
  ctx.fillStyle = 'rgba(57, 44, 54, 0.22)';
  roundedRectPath(ctx, -0.37, -0.34, 0.78, 0.72, 0.03);
  ctx.fill();

  ctx.fillStyle = PALETTE.cream;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.026;
  roundedRectPath(ctx, -0.40, -0.37, 0.78, 0.72, 0.03);
  ctx.fill();
  ctx.stroke();

  // Inner parchment sketch border & corner tape tabs
  ctx.strokeStyle = 'rgba(151, 83, 71, 0.45)';
  ctx.lineWidth = 0.014;
  roundedRectPath(ctx, -0.35, -0.32, 0.68, 0.62, 0.015);
  ctx.stroke();

  ctx.fillStyle = PALETTE.honey;
  ctx.globalAlpha = 0.75;
  ctx.fillRect(-0.39, -0.38, 0.12, 0.05);
  ctx.fillRect(0.25, 0.28, 0.12, 0.05);
  ctx.globalAlpha = 1;

  // Striped orange tabby tail peeking out the bottom-right corner of the quilt
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.072;
  ctx.beginPath();
  ctx.moveTo(0.14, 0.14);
  ctx.quadraticCurveTo(0.32, 0.18, 0.28, 0.03);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.tabby;
  ctx.lineWidth = 0.044;
  ctx.beginPath();
  ctx.moveTo(0.14, 0.14);
  ctx.quadraticCurveTo(0.32, 0.18, 0.28, 0.03);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.tabbyStripe;
  ctx.lineWidth = 0.018;
  ctx.beginPath();
  ctx.moveTo(0.22, 0.11);
  ctx.lineTo(0.25, 0.16);
  ctx.moveTo(0.26, 0.07);
  ctx.lineTo(0.30, 0.10);
  ctx.stroke();

  // Lumpy patchwork quilt hump
  const quiltPath = new Path2D();
  quiltPath.moveTo(-0.30, 0.17);
  quiltPath.bezierCurveTo(-0.30, -0.08, -0.17, -0.22, -0.01, -0.20);
  quiltPath.bezierCurveTo(0.14, -0.18, 0.25, -0.03, 0.26, 0.16);
  quiltPath.quadraticCurveTo(0.06, 0.20, -0.12, 0.19);
  quiltPath.closePath();

  ctx.fillStyle = PALETTE.violet;
  ctx.fill(quiltPath);

  ctx.save();
  ctx.clip(quiltPath);
  ctx.fillStyle = PALETTE.mesquite;
  ctx.fillRect(-0.04, -0.22, 0.16, 0.22);
  ctx.fillRect(-0.28, -0.02, 0.20, 0.20);
  ctx.fillStyle = PALETTE.brick;
  ctx.fillRect(-0.22, -0.20, 0.18, 0.16);
  ctx.strokeStyle = PALETTE.cream;
  ctx.lineWidth = 0.012;
  ctx.setLineDash([0.025, 0.02]);
  ctx.beginPath();
  ctx.moveTo(-0.04, -0.22);
  ctx.lineTo(-0.04, 0.20);
  ctx.moveTo(-0.30, -0.02);
  ctx.lineTo(0.26, -0.02);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 0.026;
  ctx.stroke(quiltPath);

  // Dark cave gap under quilt hem + two glowing honey eyes
  ctx.fillStyle = PALETTE.ink;
  ctx.beginPath();
  ctx.ellipse(-0.03, 0.14, 0.15, 0.065, 0, 0, Math.PI * 2);
  ctx.fill();

  for (const ex of [-0.085, 0.025]) {
    const glow = ctx.createRadialGradient(ex, 0.135, 0.005, ex, 0.135, 0.062);
    glow.addColorStop(0, '#fff7cf');
    glow.addColorStop(0.55, PALETTE.honey);
    glow.addColorStop(1, 'rgba(255, 192, 119, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(ex, 0.135, 0.062, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.honeyGlow;
    ctx.beginPath();
    ctx.ellipse(ex, 0.135, 0.036, 0.028, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.ellipse(ex, 0.135, 0.009, 0.022, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

const MOTIF_PAINTERS: Record<MotifId, (ctx: CanvasRenderingContext2D) => void> = {
  buffering: paintBufferingMotif,
  emotional_support_loaf: paintEmotionalSupportLoafMotif,
  meeting_nap: paintMeetingNapMotif,
  low_battery: paintLowBatteryMotif,
  away_2007: paintAway2007Motif,
  local_cryptid: paintLocalCryptidMotif,
};

/**
 * Paints one of the 6 screen-print cat motifs centered at `(cx, cy)` scaled to `size`.
 */
export function paintMotif(
  ctx: CanvasRenderingContext2D,
  motifId: MotifId,
  cx: number,
  cy: number,
  size: number,
): void {
  if (!(motifId in MOTIF_CATALOG) || size <= 0) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(size, size);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  MOTIF_PAINTERS[motifId](ctx);
  ctx.restore();
}

function matchesDesignKey(key: string, designId: string): boolean {
  if (key === designId) return true;
  const escaped = designId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[:|/@#;, ])${escaped}(?:$|[:|/@#;, ])`).test(key);
}

/**
 * Bounded LRU cache for rendered drawer design canvases.
 */
export class DesignTextureCache {
  private readonly maxEntries: number;
  private readonly entries = new Map<string, HTMLCanvasElement>();

  constructor(maxEntries = DEFAULT_CACHE_ENTRIES) {
    this.maxEntries = Number.isFinite(maxEntries) ? Math.max(1, Math.floor(maxEntries)) : DEFAULT_CACHE_ENTRIES;
  }

  get(key: string): HTMLCanvasElement | undefined {
    const existing = this.entries.get(key);
    if (!existing) return undefined;
    this.entries.delete(key);
    this.entries.set(key, existing);
    return existing;
  }

  set(key: string, canvas: HTMLCanvasElement): void {
    if (this.entries.has(key)) {
      this.entries.delete(key);
    }
    this.entries.set(key, canvas);
    while (this.entries.size > this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      this.entries.delete(oldestKey);
    }
  }

  invalidateDesign(designId: string): void {
    if (!designId) return;
    for (const key of Array.from(this.entries.keys())) {
      if (matchesDesignKey(key, designId)) {
        this.entries.delete(key);
      }
    }
  }

  clear(): void {
    this.entries.clear();
  }
}

function resolveContrastFilter(contrast: DrawerDesign['contrast']): string {
  if (contrast === 'high') return 'contrast(1.18) saturate(1.1)';
  if (contrast === 'soft') return 'contrast(0.9) brightness(1.04)';
  return 'none';
}

function drawPersonalPlaceholder(ctx: CanvasRenderingContext2D, size: number): void {
  ctx.save();
  ctx.scale(size, size);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft cream botanical medallion
  ctx.fillStyle = PALETTE.cream;
  ctx.strokeStyle = 'rgba(56, 97, 90, 0.35)';
  ctx.lineWidth = 0.025;
  ctx.beginPath();
  ctx.arc(0, 0, 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Gentle curved stem
  ctx.strokeStyle = PALETTE.mesquite;
  ctx.lineWidth = 0.028;
  ctx.beginPath();
  ctx.moveTo(-0.04, 0.24);
  ctx.quadraticCurveTo(0.02, 0.02, 0.04, -0.22);
  ctx.stroke();

  // Two mesquite leaves
  const drawLeaf = (lx: number, ly: number, angle: number, s: number) => {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(angle);
    ctx.scale(s, s);
    ctx.fillStyle = PALETTE.mesquiteLight;
    ctx.strokeStyle = PALETTE.mesquite;
    ctx.lineWidth = 0.024;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(0.14, -0.09, 0.24, 0);
    ctx.quadraticCurveTo(0.14, 0.09, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  drawLeaf(0.0, 0.04, -0.58, 1);
  drawLeaf(-0.01, -0.04, -2.42, 0.85);
  drawLeaf(0.02, -0.14, -0.78, 0.7);
  ctx.restore();
}

function drawLoafMark(
  ctx: CanvasRenderingContext2D,
  loaf: LoafRecipe | null,
  artSize: number,
): void {
  const rx = artSize * 0.42;
  const ry = artSize * 0.30;
  if (loaf) {
    paintBakedLoaf(ctx, loaf, 0, 0, rx, ry, { baked: true, showFlour: true });
    return;
  }
  // Fallback scored boule mark when loafLookup returns null
  paintBakedLoaf(
    ctx,
    {
      id: 'fallback-loaf',
      shape: 'round',
      doughColor: 'honey',
      bakeColor: 'golden',
      strokes: [
        { points: [[-0.45, -0.35], [0.45, 0.35]], depth: 'deep' },
        { points: [[-0.25, -0.52], [0.52, 0.05]], depth: 'shallow' },
      ],
      bakedAt: 0,
    },
    0,
    0,
    rx,
    ry,
    { baked: true, showFlour: true },
  );
}

function measureSourceSize(source: CanvasImageSource): [number, number] {
  const candidate = source as {
    naturalWidth?: number;
    naturalHeight?: number;
    videoWidth?: number;
    videoHeight?: number;
    width?: number | { baseVal?: { value?: number } };
    height?: number | { baseVal?: { value?: number } };
  };
  const w =
    typeof candidate.naturalWidth === 'number' && candidate.naturalWidth > 0
      ? candidate.naturalWidth
      : typeof candidate.videoWidth === 'number' && candidate.videoWidth > 0
        ? candidate.videoWidth
        : typeof candidate.width === 'number'
          ? candidate.width
          : candidate.width?.baseVal?.value ?? 0;
  const h =
    typeof candidate.naturalHeight === 'number' && candidate.naturalHeight > 0
      ? candidate.naturalHeight
      : typeof candidate.videoHeight === 'number' && candidate.videoHeight > 0
        ? candidate.videoHeight
        : typeof candidate.height === 'number'
          ? candidate.height
          : candidate.height?.baseVal?.value ?? 0;
  return [w, h];
}

function drawPersonalImage(
  ctx: CanvasRenderingContext2D,
  design: DrawerDesign,
  image: CanvasImageSource | null,
  artW: number,
  artH: number,
): void {
  if (!image) {
    drawPersonalPlaceholder(ctx, Math.min(artW, artH) * 0.85);
    return;
  }
  const [srcW, srcH] = measureSourceSize(image);
  if (srcW <= 0 || srcH <= 0) {
    drawPersonalPlaceholder(ctx, Math.min(artW, artH) * 0.85);
    return;
  }

  const cropSize = clamp(design.crop?.size ?? 1, 0.25, 1);
  const maxOffset = Math.max(0, 1 - cropSize);
  const cropX = clamp(design.crop?.x ?? 0, 0, maxOffset);
  const cropY = clamp(design.crop?.y ?? 0, 0, maxOffset);

  const sx = cropX * srcW;
  const sy = cropY * srcH;
  const sw = Math.max(1, cropSize * srcW);
  const sh = Math.max(1, cropSize * srcH);

  const fitScale = Math.min(artW / sw, artH / sh);
  const dw = sw * fitScale;
  const dh = sh * fitScale;
  ctx.drawImage(image, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
}

function drawCaptionText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  baselineY: number,
  maxWidth: number,
  targetHeight: number,
  outlineCream: boolean,
): void {
  if (!text || maxWidth <= 8) return;
  let fontSize = clamp(Math.round(targetHeight * 0.56), 9, 20);
  const minFontSize = 8;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  let label = text;
  while (fontSize > minFontSize) {
    ctx.font = `600 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
    if (ctx.measureText(label).width <= maxWidth) break;
    fontSize -= 1;
  }
  ctx.font = `600 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;

  if (ctx.measureText(label).width > maxWidth) {
    while (label.length > 1 && ctx.measureText(`${label}…`).width > maxWidth) {
      label = label.slice(0, -1);
    }
    label = `${label.trimEnd()}…`;
  }

  if (outlineCream) {
    ctx.strokeStyle = PALETTE.cream;
    ctx.lineWidth = Math.max(2, fontSize * 0.24);
    ctx.lineJoin = 'round';
    ctx.strokeText(label, centerX, baselineY, maxWidth);
  }
  ctx.fillStyle = PALETTE.ink;
  ctx.fillText(label, centerX, baselineY, maxWidth);
  ctx.restore();
}

function drawBorderBackdrop(
  ctx: CanvasRenderingContext2D,
  border: DesignBorderKind,
  width: number,
  height: number,
  showCaption: boolean,
): {
  artRect: { x: number; y: number; w: number; h: number };
  captionBand: { x: number; y: number; w: number; h: number } | null;
} {
  const minDim = Math.min(width, height);
  const captionH = showCaption ? clamp(Math.round(height * 0.2), 14, Math.round(height * 0.34)) : 0;

  if (border === 'cream_cut') {
    const pad = clamp(Math.round(minDim * 0.05), 2, 10);
    const sx = pad;
    const sy = pad;
    const sw = Math.max(4, width - pad * 2);
    const sh = Math.max(4, height - pad * 2);
    const rad = Math.max(4, minDim * 0.12);

    ctx.save();
    ctx.shadowColor = 'rgba(57, 44, 54, 0.28)';
    ctx.shadowBlur = Math.max(2, minDim * 0.05);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(1, minDim * 0.025);
    irregularStickerPath(ctx, sx, sy, sw, sh, rad);
    ctx.fillStyle = PALETTE.cream;
    ctx.fill();
    ctx.restore();

    ctx.save();
    irregularStickerPath(ctx, sx, sy, sw, sh, rad);
    ctx.strokeStyle = 'rgba(57, 44, 54, 0.22)';
    ctx.lineWidth = Math.max(1, minDim * 0.014);
    ctx.stroke();
    ctx.restore();

    const innerPad = clamp(Math.round(minDim * 0.075), 3, 14);
    const artX = sx + innerPad;
    const artY = sy + innerPad;
    const artW = Math.max(4, sw - innerPad * 2);
    const artH = Math.max(4, sh - innerPad * 2 - captionH);
    return {
      artRect: { x: artX, y: artY, w: artW, h: artH },
      captionBand: showCaption
        ? { x: sx + innerPad, y: sy + sh - innerPad * 0.4 - captionH, w: artW, h: captionH }
        : null,
    };
  }

  if (border === 'mat_frame') {
    const matSide = clamp(Math.round(minDim * 0.13), 4, 24);
    const matTop = matSide;
    const matBottom = showCaption ? Math.max(matSide, captionH + Math.round(matSide * 0.45)) : matSide;

    // Warm cream mat card
    roundedRectPath(ctx, 0, 0, width, height, Math.max(2, minDim * 0.03));
    ctx.fillStyle = PALETTE.cream;
    ctx.fill();

    // Outer subtle edge
    ctx.strokeStyle = 'rgba(57, 44, 54, 0.24)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const winX = matSide;
    const winY = matTop;
    const winW = Math.max(4, width - matSide * 2);
    const winH = Math.max(4, height - matTop - matBottom);

    // Recessed window backing
    ctx.fillStyle = '#f8ead0';
    ctx.fillRect(winX, winY, winW, winH);

    // Subtle inner mat bevel
    ctx.strokeStyle = 'rgba(57, 44, 54, 0.34)';
    ctx.lineWidth = Math.max(1, minDim * 0.014);
    ctx.strokeRect(winX, winY, winW, winH);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(winX + 1, winY + winH + 1);
    ctx.lineTo(winX + winW + 1, winY + winH + 1);
    ctx.lineTo(winX + winW + 1, winY + 1);
    ctx.stroke();

    return {
      artRect: { x: winX, y: winY, w: winW, h: winH },
      captionBand: showCaption
        ? { x: matSide, y: winY + winH, w: winW, h: matBottom }
        : null,
    };
  }

  // border === 'none': transparent background preserving alpha
  const pad = clamp(Math.round(minDim * 0.04), 1, 8);
  const artW = Math.max(4, width - pad * 2);
  const artH = Math.max(4, height - pad * 2 - captionH);
  return {
    artRect: { x: pad, y: pad, w: artW, h: artH },
    captionBand: showCaption ? { x: pad, y: height - pad - captionH, w: artW, h: captionH } : null,
  };
}

/**
 * Renders a `DrawerDesign` onto a dedicated offscreen `HTMLCanvasElement`
 * honoring border style, contrast, crop/scale/rotation, caption, and personal-art privacy.
 */
export function composeDesignCanvas(
  design: DrawerDesign,
  options: ComposeDesignOptions,
): HTMLCanvasElement {
  const width = Math.max(1, Math.round(options.width));
  const height = Math.max(1, Math.round(options.height));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const placement = options.placement ?? null;
  const border: DesignBorderKind = placement?.borderOverride ?? design.border;
  const iconOnly = placement?.iconOnlyOverride ?? design.iconOnly;
  const hidePersonal = design.sourceKind === 'personal_image' && Boolean(options.hidePersonalArt);

  if (hidePersonal && typeof canvas.setAttribute === 'function') {
    canvas.setAttribute('aria-label', PERSONAL_PLACEHOLDER_LABEL);
  }

  const rawCaption = hidePersonal
    ? PERSONAL_PLACEHOLDER_LABEL
    : (placement?.captionOverride ?? design.caption);
  const caption = rawCaption.trim();
  const showCaption = !iconOnly && caption.length > 0;

  const { artRect, captionBand } = drawBorderBackdrop(ctx, border, width, height, showCaption);
  const artCx = artRect.x + artRect.w / 2;
  const artCy = artRect.y + artRect.h / 2;
  const artSize = Math.min(artRect.w, artRect.h);

  const designScale = clamp(design.scale, 0.6, 1.4);
  const designRotRad = (clamp(design.rotation, -30, 30) * Math.PI) / 180;

  ctx.save();
  roundedRectPath(ctx, artRect.x, artRect.y, artRect.w, artRect.h, border === 'mat_frame' ? 1 : 4);
  ctx.clip();

  ctx.filter = resolveContrastFilter(design.contrast);
  ctx.translate(artCx, artCy);
  ctx.rotate(designRotRad);
  ctx.scale(designScale, designScale);

  if (hidePersonal) {
    drawPersonalPlaceholder(ctx, artSize);
  } else if (design.sourceKind === 'motif') {
    if (design.sourceId in MOTIF_CATALOG) {
      paintMotif(ctx, design.sourceId as MotifId, 0, 0, artSize * 0.92);
    } else {
      drawPersonalPlaceholder(ctx, artSize * 0.85);
    }
  } else if (design.sourceKind === 'loaf_mark') {
    const loaf = options.loafLookup?.(design.sourceId) ?? null;
    drawLoafMark(ctx, loaf, artSize);
  } else {
    const img = options.imageLookup?.(design.sourceId) ?? null;
    drawPersonalImage(ctx, design, img, artRect.w, artRect.h);
  }

  ctx.filter = 'none';
  ctx.restore();

  if (showCaption && captionBand) {
    drawCaptionText(
      ctx,
      caption,
      captionBand.x + captionBand.w / 2,
      captionBand.y + captionBand.h / 2,
      captionBand.w * 0.92,
      captionBand.h,
      border === 'none',
    );
  }

  return canvas;
}

/**
 * Composites a placed design into a slot rectangle `(x, y, width, height)`,
 * applying placement offset, rotation, and scale cleanly clipped inside the slot.
 */
export function paintPlacementInSlot(
  ctx: CanvasRenderingContext2D,
  design: DrawerDesign,
  placement: DesignPlacement,
  x: number,
  y: number,
  width: number,
  height: number,
  options?: Omit<ComposeDesignOptions, 'width' | 'height' | 'placement'>,
): void {
  if (width <= 0 || height <= 0) return;

  const offscreen = composeDesignCanvas(design, {
    ...options,
    width,
    height,
    placement,
  });

  const offsetX = clamp(placement.offsetX, -0.4, 0.4);
  const offsetY = clamp(placement.offsetY, -0.4, 0.4);
  const scale = clamp(placement.scale, 0.6, 1.4);
  const rad = (clamp(placement.rotation, -30, 30) * Math.PI) / 180;

  const cx = x + width * (0.5 + offsetX);
  const cy = y + height * (0.5 + offsetY);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();

  ctx.translate(cx, cy);
  ctx.rotate(rad);
  ctx.scale(scale, scale);
  ctx.drawImage(offscreen, -width / 2, -height / 2, width, height);
  ctx.restore();
}
