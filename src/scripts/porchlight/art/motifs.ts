import { paintMeme } from './kitty';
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

/**
 * Paints one of the cat memes, without its words, centered at `(cx, cy)` scaled to `size`.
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
  ctx.translate(-size / 2, -size / 2);
  paintMeme(ctx, motifId, size, size, { words: false });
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
