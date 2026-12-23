import type { WardrobeRecipe } from '../../sim/appearance';
import { palette } from '../materials';
import { resolveSideCoord, type Facing, type SolvedSkeleton } from './skeleton';

type Canvas = CanvasRenderingContext2D;
type Fabric = Exclude<WardrobeRecipe['fabric'], undefined | 'plain'>;
const { ink, paper, honey } = palette;
const shadow = '#392c364f';
const light = '#fff1d1a8';
const angle = 2 * Math.PI;

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function accent(wardrobe: WardrobeRecipe) {
  return wardrobe.accentColor || palette.brick;
}

function thread(color: string) {
  const rgb = parseInt(color.replace('#', ''), 16);
  const brightness = (rgb >> 16) * 0.22 + ((rgb >> 8) & 255) * 0.71 + (rgb & 255) * 0.07;
  return brightness > 157 ? ink : paper;
}

// Cache only the geometry. The ground and embroidery can change color
// independently without allocating more tiles for each dye combination.
interface Weave {
  ground: Path2D;
  detail: Path2D;
  opacity: number;
}

const weaves = new Map<Fabric, Weave>();

function weave(kind: Fabric): Weave {
  const cached = weaves.get(kind);
  if (cached) return cached;
  const ground = new Path2D();
  const detail = new Path2D();
  let opacity = 0.34;
  const repeat = (dx: number, dy: number, motif: (x: number, y: number) => void) => {
    for (let row = -2; row * dy < 280; row++) {
      for (let x = -116 + (row % 2) * dx / 2; x < 126; x += dx) motif(x, row * dy);
    }
  };
  switch (kind) {
    case 'gingham':
      opacity = 0.23;
      for (let x = -120; x < 120; x += 11) ground.rect(x, -12, 5.5, 292);
      for (let y = -12; y < 280; y += 11) detail.rect(-120, y, 240, 5.5);
      break;
    case 'pinstripe':
      for (let x = -120; x < 120; x += 9) {
        ground.rect(x, -12, 1.15, 292);
        detail.rect(x + 2, -12, 0.65, 292);
      }
      break;
    case 'dots':
      repeat(12, 9, (x, y) => {
        ground.moveTo(x + 1.95, y);
        ground.arc(x, y, 1.95, 0, angle);
        detail.moveTo(x + 1, y - 0.4);
        detail.arc(x + 0.3, y - 0.4, 0.7, 0, angle);
      });
      break;
    case 'herringbone':
      opacity = 0.28;
      for (let x = -120; x < 120; x += 12) {
        for (let y = -12; y < 280; y += 5) {
          for (const dir of [-1, 1]) {
            const path = dir > 0 ? ground : detail;
            path.moveTo(x, y);
            path.lineTo(x + dir * 5.5, y + 3);
            path.lineTo(x + dir * 5.5, y + 5);
            path.lineTo(x, y + 2);
            path.closePath();
          }
        }
      }
      break;
    case 'sprigs':
      opacity = 0.55;
      repeat(18, 15, (x, y) => {
        ground.moveTo(x - 2, y + 5);
        ground.quadraticCurveTo(x - 2, y + 1, x + 2, y - 4);
        ground.quadraticCurveTo(x - 0.4, y + 1, x - 1, y + 5);
        ground.closePath();
        for (const dir of [-1, 1]) {
          const leafY = y + (dir > 0 ? 3 : 0);
          ground.moveTo(x - 1, leafY);
          ground.quadraticCurveTo(x + dir * 3, leafY, x + dir * 4, leafY - 4);
          ground.quadraticCurveTo(x + dir, leafY - 4, x - 1, leafY);
        }
        detail.moveTo(x + 3.6, y - 4);
        detail.arc(x + 2, y - 4, 1.6, 0, angle);
      });
      break;
    case 'diamonds':
      repeat(16, 10, (x, y) => {
        for (const p of [ground, detail]) {
          const w = p === ground ? 5.6 : 2;
          p.moveTo(x, y - w * 1.28);
          p.lineTo(x + w, y);
          p.lineTo(x, y + w * 1.28);
          p.lineTo(x - w, y);
          p.closePath();
        }
      });
      break;
  }
  const result = { ground, detail, opacity };
  weaves.set(kind, result);
  return result;
}

/** The caller clips to its garment first. A Path2D keeps that contour intact
 * for subsequent outlines. The weave follows the wearer through a lean. */
export function paintFabric(ctx: Canvas, skel: SolvedSkeleton, wardrobe: WardrobeRecipe) {
  if (!wardrobe.fabric || wardrobe.fabric === 'plain') return;
  const { ground, detail, opacity } = weave(wardrobe.fabric);
  const base = wardrobe.topColor || paper;
  const contrast = thread(base);
  const embroidery = accent(wardrobe);
  ctx.save();
  ctx.translate(skel.chest.x, skel.chest.y);
  ctx.transform(skel.facing.startsWith('three_quarter') ? 0.85 : 1, 0, -Math.tan(skel.torsoLean), 1, 0, 0);
  const region = new Path2D();
  const endY = worn(wardrobe) !== 'none' ? Math.max(skel.footL.y, skel.footR.y) : skel.pelvis.y + 60;
  region.rect(-120, -10, 240, endY - skel.chest.y + 10);
  ctx.clip(region);
  ctx.globalAlpha *= opacity;
  ctx.fillStyle = contrast;
  ctx.fill(ground);
  ctx.fillStyle = thread(embroidery) === contrast ? contrast : embroidery;
  ctx.fill(detail);
  ctx.restore();
}

function finish(ctx: Canvas, fill: string | CanvasGradient, width = 1.35) {
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (!width) return;
  ctx.strokeStyle = ink;
  ctx.lineWidth = width;
  ctx.stroke();
}

function seam(ctx: Canvas, color: string, width: number, x: number, y: number,
  qx: number, qy: number, endX: number, endY: number) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(qx, qy, endX, endY);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function stud(ctx: Canvas, x: number, y: number, r: number, color: string = honey) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, angle);
  finish(ctx, color, Math.min(1.2, r * 0.55));
  ctx.fillStyle = paper;
  ctx.beginPath();
  ctx.arc(x + r * 0.22, y - r * 0.31, r * 0.28, 0, angle);
  ctx.fill();
}

/** Torso contour shared with the garment painter. */
export interface Seams {
  frontDir: -1 | 0 | 1;
  shoulderLeftX: number;
  shoulderRightX: number;
  waistLeftX: number;
  waistRightX: number;
  hipLeftX: number;
  hipRightX: number;
  litSide: -1 | 1;
}

const CREAM = '#f7e6c4';

function mix(a: string, b: string, t: number) {
  const [x, y] = [a, b].map(c => parseInt(c.slice(1), 16));
  const ch = (shift: number) => Math.round(lerp((x >> shift) & 255, (y >> shift) & 255, t)) << shift;
  return '#' + (ch(16) | ch(8) | ch(0)).toString(16).padStart(6, '0');
}
const deep = (color: string, t = 0.4) => mix(color, '#2d1c2b', t);
const glow = (color: string, t = 0.25) => mix(color, '#ffe6a8', t);

/** A one piece borrows the fitted separates and dyes them as one garment. The
 * saved top and bottom are untouched, so taking it off restores them. */
export function dressed(wardrobe: WardrobeRecipe): WardrobeRecipe {
  const cut = ({
    none: null,
    sundress: ['blouse', 'flared_skirt'],
    wrap_dress: ['wrap', 'pleated_skirt'],
    pinafore: ['overalls', 'pleated_skirt'],
    jumpsuit: ['shirt', 'wide_pants'],
    coveralls: ['shirt', 'work_trousers'],
  } as const)[wardrobe.onePiece ?? 'none'];
  return cut ? { ...wardrobe, top: cut[0], bottom: cut[1], bottomColor: wardrobe.topColor } : wardrobe;
}

export const worn = (wardrobe: WardrobeRecipe) => wardrobe.onePiece ?? 'none';

/** Dye of the sleeve that belongs to the top, before any coat goes over it. */
export function sleeveDye(wardrobe: WardrobeRecipe) {
  return worn(wardrobe) === 'pinafore' ? CREAM : wardrobe.topColor || paper;
}

/** Sleeve coordinates run down the arm with the elbow at zero. */
export function paintSleeveFabric(ctx: Canvas, wardrobe: WardrobeRecipe) {
  if (!wardrobe.fabric || wardrobe.fabric === 'plain' || worn(wardrobe) === 'pinafore') return;
  const { ground, detail, opacity } = weave(wardrobe.fabric);
  const contrast = thread(wardrobe.topColor || paper);
  ctx.save();
  ctx.translate(-30, -100);
  ctx.globalAlpha *= opacity;
  ctx.fillStyle = contrast;
  ctx.fill(ground);
  ctx.fillStyle = thread(accent(wardrobe)) === contrast ? contrast : accent(wardrobe);
  ctx.fill(detail);
  ctx.restore();
}

function neckline(skel: SolvedSkeleton, seams: Seams) {
  return {
    x: skel.neckBase.x,
    y: Math.max(skel.neckBase.y, skel.chest.y - 8) + 6,
    w: Math.max(6, skel.headRx * 0.36) * 1.12 + 1,
    turn: seams.frontDir,
  };
}

/** Knit, stripes, gathers and pockets. The caller has clipped to the top. */
export function paintTopCloth(ctx: Canvas, skel: SolvedSkeleton, wardrobe: WardrobeRecipe, facing: Facing,
  seams: Seams, hemY: number) {
  const kind = worn(wardrobe);
  if (kind === 'wrap_dress' && facing !== 'back') paintWrap(ctx, skel, wardrobe.topColor, seams, skel.waist.y);
  if (kind !== 'none') return;
  const color = wardrobe.topColor || paper;
  const dark = deep(color, 0.45);
  const left = Math.min(seams.hipLeftX, seams.waistLeftX) - 12;
  const right = Math.max(seams.hipRightX, seams.waistRightX) + 12;
  const cx = skel.waist.x + seams.frontDir * 4;
  const print = skel.chestPrintRect;
  const under = print.y + print.height + 3;
  if (wardrobe.top === 'boatneck' && (wardrobe.fabric ?? 'plain') === 'plain') {
    for (let y = skel.chest.y + 11; y < hemY - 3; y += 7) {
      seam(ctx, accent(wardrobe), 2.3, left, y - 1, cx, y + 4, right, y - 1);
    }
  } else if (wardrobe.top === 'polo') {
    const y = lerp(under, hemY, 0.3);
    seam(ctx, accent(wardrobe), 6, left, y - 1, cx, y + 4, right, y - 1);
    seam(ctx, light, 1.1, left, y + 4, cx, y + 9, right, y + 4);
  } else if (wardrobe.top === 'henley') {
    for (const x of [seams.shoulderLeftX, seams.shoulderRightX]) {
      const inner = lerp(x, skel.neckBase.x, 0.52);
      seam(ctx, dark, 1.1, inner, skel.chest.y - 6, inner, skel.chest.y + 9, x, skel.chest.y + 23);
    }
  } else if (wardrobe.top === 'hoodie') {
    seam(ctx, deep(color, 0.22), 9, left, hemY - 3, cx, hemY + 1, right, hemY - 3);
    for (let x = left; x < right; x += 4) seam(ctx, dark, 0.8, x, hemY - 8, x, hemY - 3, x, hemY + 4);
    if (facing !== 'back') {
      // Kangaroo pocket, kept below the print on short bodies.
      const top = Math.min(hemY - 13, Math.max(skel.waist.y - 1, under));
      const w = (seams.waistRightX - seams.waistLeftX) * 0.27;
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.62, top);
      ctx.lineTo(cx + w * 0.62, top);
      ctx.quadraticCurveTo(cx + w * 0.75, top + 6, cx + w, hemY - 8);
      ctx.lineTo(cx - w, hemY - 8);
      ctx.quadraticCurveTo(cx - w * 0.75, top + 6, cx - w * 0.62, top);
      finish(ctx, glow(color, 0.12), 1.15);
    }
  } else if (wardrobe.top === 'blouse') {
    for (let i = 0; i < 6; i++) {
      const t = (i + 0.5) / 6;
      const x = lerp(seams.waistLeftX, seams.waistRightX, t);
      seam(ctx, shadow, 1.5, x, skel.waist.y - 8, x, skel.waist.y, lerp(left + 7, right - 7, t), hemY + 3);
    }
  } else if (wardrobe.top === 'wrap' && facing !== 'back') {
    paintWrap(ctx, skel, color, seams, Math.max(skel.waist.y, under));
  }
}

/** Two crossing fronts. The nearer one shades the cloth it covers. */
function paintWrap(ctx: Canvas, skel: SolvedSkeleton, color: string, seams: Seams, endY: number) {
  const { x, y, w } = neckline(skel, seams);
  const near = seams.litSide;
  const fall = near < 0 ? seams.waistRightX : seams.waistLeftX;
  // Stay above a transfer until the edge has passed its far corner.
  const cross = Math.min(y + 9, skel.chestPrintRect.y + 5);
  const mid = lerp(x, fall, 0.5);
  seam(ctx, ink, 1.4, x - near * w, y - 6, x - near * w * 0.5, cross - 4, x + near * 3, cross + 1);
  seam(ctx, shadow, 8, x + near * w, y - 4, mid, cross + 13, fall, endY + 4);
  seam(ctx, ink, 5, x + near * w, y - 7, mid, cross + 8, fall, endY);
  seam(ctx, glow(color, 0.5), 2.8, x + near * w, y - 7, mid, cross + 8, fall, endY);
}

function buttons(ctx: Canvas, x: number, from: number, to: number, count: number, color: string, r = 1.5) {
  for (let i = 0; i < count; i++) stud(ctx, x, lerp(from, to, count > 1 ? i / (count - 1) : 0), r, color);
}

/** Bib, waist seam and pockets that turn borrowed separates into one garment. */
export function paintOnePieceTrim(ctx: Canvas, skel: SolvedSkeleton, wardrobe: WardrobeRecipe, facing: Facing, seams: Seams) {
  const kind = worn(wardrobe);
  if (kind === 'none') return;
  const color = wardrobe.topColor || paper;
  const trim = accent(wardrobe);
  const y = skel.waist.y + 2;
  const { waistLeftX: left, waistRightX: right } = seams;
  const cx = skel.waist.x + seams.frontDir * 4;
  const print = skel.chestPrintRect;
  const lap = skel.pose === 'seated' ? 14 : 27;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const band = (h: number, fill: string) => {
    ctx.beginPath();
    ctx.moveTo(left - 0.5, y - h / 2);
    ctx.quadraticCurveTo(cx, y - h / 2 + 3, right + 0.5, y - h / 2);
    ctx.lineTo(right + 0.5, y + h / 2);
    ctx.quadraticCurveTo(cx, y + h / 2 + 3, left - 0.5, y + h / 2);
    finish(ctx, fill, 1.2);
  };
  if (kind === 'sundress') {
    band(4.5, trim);
    if (facing === 'back') bow(ctx, skel.waist.x, y + 2, 1, trim, true);
  } else if (kind === 'wrap_dress') {
    band(7, trim);
    const side = -seams.litSide;
    const knot = lerp(cx, side < 0 ? left : right, 0.62);
    if (facing !== 'back') {
      seam(ctx, shadow, 5, knot, y + 3, knot + side * 5, y + 14, knot + side * 2, y + lap + 6);
      seam(ctx, glow(color, 0.42), 2, knot, y + 4, knot + side * 6, y + 14, knot + side * 4, y + lap + 6);
      bow(ctx, knot, y + 1, 0.8, trim, true);
    }
  } else if (kind === 'pinafore') {
    band(5, deep(color, 0.2));
    if (facing !== 'back') buttons(ctx, cx, y + 9, y + lap, 3, trim, 1.9);
  } else {
    const suit = kind === 'jumpsuit';
    band(suit ? 6 : 3.4, suit ? trim : deep(color, 0.22));
    if (facing !== 'back') {
      // The print sits over this seam and leaves the fastening legible above and below it.
      const top = skel.chest.y + 1;
      seam(ctx, ink, 1.1, cx, top, cx + 0.4, lerp(top, y, 0.5), cx, y - 2);
      seam(ctx, ink, 1.1, cx, y + 4, cx, y + 8, skel.pelvis.x + seams.frontDir * 3, skel.pelvis.y + 8);
      if (suit) {
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.2;
        ctx.fillStyle = honey;
        ctx.beginPath();
        ctx.rect(cx - 4, y - 2.5, 8, 7);
        ctx.fill();
        ctx.stroke();
      } else {
        buttons(ctx, cx + 3, print.y + print.height + 3, y - 1, y - print.y - print.height > 9 ? 2 : 1, honey, 1.3);
        for (const dir of [-1, 1]) {
          // Hip pockets with a slanted, double stitched mouth.
          const x = lerp(cx, dir < 0 ? seams.hipLeftX : seams.hipRightX, 0.66);
          seam(ctx, ink, 1.3, x - dir * 4, y + 5, x, y + 8, x + dir * 5, y + 13);
          seam(ctx, trim, 0.9, x - dir * 5, y + 7, x - dir, y + 10, x + dir * 4, y + 15);
        }
      }
    } else if (!suit) {
      seam(ctx, trim, 1.4, seams.shoulderLeftX + 5, skel.chest.y + 9, cx, skel.chest.y + 13, seams.shoulderRightX - 5, skel.chest.y + 9);
    }
  }
  ctx.restore();
}

function bow(ctx: Canvas, x: number, y: number, size: number, color: string, tails = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  if (tails) {
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(dir * 5, 6, dir * 3, 15);
      ctx.lineTo(dir * 6, 13);
      ctx.lineTo(dir * 8, 15);
      ctx.quadraticCurveTo(dir * 9, 6, dir * 2, 0);
      finish(ctx, deep(color, 0.2), 1.15);
    }
  }
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, -1.5);
    ctx.bezierCurveTo(dir * 5, -7, dir * 11, -6, dir * 11, -1);
    ctx.bezierCurveTo(dir * 12, 5, dir * 6, 6, 0, 1.8);
    finish(ctx, glow(color, dir > 0 ? 0.2 : 0.05), 1.25);
    seam(ctx, deep(color, 0.5), 1, dir * 3, 0, dir * 5, -1, dir * 7.5, -1.5);
  }
  ctx.beginPath();
  ctx.ellipse(0, 0, 2.7, 3.3, 0, 0, angle);
  finish(ctx, deep(color, 0.12), 1.15);
  ctx.restore();
}

/** The hood lies behind the head, so it goes down before the torso. */
export function paintHoodBack(ctx: Canvas, skel: SolvedSkeleton, color: string) {
  const w = skel.headRx * 0.86;
  const y = Math.max(skel.neckBase.y, skel.chest.y - 8);
  ctx.beginPath();
  ctx.moveTo(skel.neckBase.x - w, y + 7);
  ctx.bezierCurveTo(skel.neckBase.x - w * 1.15, y - 13, skel.neckBase.x + w * 1.15, y - 13, skel.neckBase.x + w, y + 7);
  finish(ctx, deep(color, 0.42), 1.4);
}

/** From behind, the same hood hangs over the shoulders. */
export function paintHoodDown(ctx: Canvas, skel: SolvedSkeleton, color: string) {
  const w = skel.headRx * 0.8;
  const { x } = skel.neckBase;
  const y = skel.chest.y - 7;
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.bezierCurveTo(x - w * 1.05, y + 15, x - w * 0.4, y + 24, x, y + 25);
  ctx.bezierCurveTo(x + w * 0.4, y + 24, x + w * 1.05, y + 15, x + w, y);
  ctx.quadraticCurveTo(x, y + 6, x - w, y);
  finish(ctx, glow(color, 0.08), 1.4);
  seam(ctx, deep(color, 0.45), 1.8, x - w * 0.7, y + 5, x, y + 14, x + w * 0.7, y + 5);
}

function waistcoat(ctx: Canvas, skel: SolvedSkeleton, wardrobe: WardrobeRecipe, facing: Facing, seams: Seams, hasPrint: boolean) {
  const color = wardrobe.outerwearColor;
  const top = skel.chest.y - 5;
  const { x: nx, w: nw } = neckline(skel, seams);
  const print = skel.chestPrintRect;
  const hem = skel.pelvis.y + 1;
  const cx = skel.waist.x + seams.frontDir * 4;
  const fill = ctx.createLinearGradient(seams.waistLeftX, top, seams.waistRightX, hem);
  fill.addColorStop(0, deep(color, 0.32));
  fill.addColorStop(0.5, color);
  fill.addColorStop(1, glow(color));
  const shoulderAt = (dir: number) => lerp(nx, dir < 0 ? seams.shoulderLeftX : seams.shoulderRightX, 0.74);
  if (facing === 'back') {
    ctx.beginPath();
    ctx.moveTo(nx - nw, top);
    ctx.lineTo(shoulderAt(-1), top + 1);
    ctx.quadraticCurveTo(seams.shoulderLeftX + 6, lerp(top, skel.waist.y, 0.5), seams.waistLeftX - 1, skel.waist.y - 3);
    ctx.lineTo(seams.hipLeftX - 1.5, hem);
    ctx.quadraticCurveTo(cx, hem + 5, seams.hipRightX + 1.5, hem);
    ctx.lineTo(seams.waistRightX + 1, skel.waist.y - 3);
    ctx.quadraticCurveTo(seams.shoulderRightX - 6, lerp(top, skel.waist.y, 0.5), shoulderAt(1), top + 1);
    ctx.lineTo(nx + nw, top);
    ctx.quadraticCurveTo(nx, top + 5, nx - nw, top);
    finish(ctx, fill, 1.5);
    seam(ctx, accent(wardrobe), 3, seams.waistLeftX + 4, skel.waist.y, cx, skel.waist.y + 3, seams.waistRightX - 4, skel.waist.y);
    stud(ctx, cx, skel.waist.y + 1.5, 2.6);
    return;
  }
  // A deep V keeps the transfer clear. The points fasten beneath it.
  const close = Math.min(hem - 8, Math.max(skel.waist.y - 4, hasPrint ? print.y + print.height + 1 : skel.chest.y + 14));
  for (const dir of [-1, 1]) {
    const waist = dir < 0 ? seams.waistLeftX - 1 : seams.waistRightX + 1;
    const hip = dir < 0 ? seams.hipLeftX - 1.5 : seams.hipRightX + 1.5;
    const shoulder = dir < 0 ? seams.shoulderLeftX : seams.shoulderRightX;
    const edge = hasPrint ? (dir < 0 ? print.x - 1 : print.x + print.width + 1) : nx + dir * nw;
    const inner = dir < 0 ? Math.max(edge, shoulder + 4) : Math.min(edge, shoulder - 4);
    ctx.beginPath();
    ctx.moveTo(nx + dir * nw, top);
    ctx.lineTo(shoulderAt(dir), top + 1);
    ctx.quadraticCurveTo(shoulder - dir * 5, lerp(top, skel.waist.y, 0.5), waist, skel.waist.y - 3);
    ctx.quadraticCurveTo(waist + dir, lerp(skel.waist.y, hem, 0.6), hip, hem - 1);
    ctx.lineTo(lerp(cx, hip, 0.42), hem + 6);
    ctx.lineTo(cx, hem - 1);
    ctx.lineTo(cx, close);
    ctx.quadraticCurveTo(inner, lerp(top, close, 0.72), inner, lerp(top, close, 0.42));
    ctx.quadraticCurveTo(inner, top + 4, nx + dir * nw, top);
    finish(ctx, fill, 1.4);
    const pocket = lerp(cx, hip, 0.55);
    seam(ctx, accent(wardrobe), 2, pocket - 5, hem - 8, pocket, hem - 7, pocket + 5, hem - 8 - dir);
  }
  buttons(ctx, cx + 2.5, close + 3, hem - 3, hem - close > 16 ? 3 : 2, accent(wardrobe), 1.5);
}

function raincoatTrim(ctx: Canvas, skel: SolvedSkeleton, wardrobe: WardrobeRecipe, facing: Facing, seams: Seams, hemY: number) {
  const color = wardrobe.outerwearColor;
  const trim = accent(wardrobe);
  if (facing === 'back') {
    // Storm yoke, then the hood on top of it.
    seam(ctx, deep(color, 0.5), 1.4, seams.shoulderLeftX - 2, skel.chest.y + 17, skel.chest.x, skel.chest.y + 25, seams.shoulderRightX + 2, skel.chest.y + 17);
    paintHoodDown(ctx, skel, color);
  } else {
    const cx = skel.chest.x + seams.frontDir * 3;
    if (!wardrobe.outerwearOpen) {
      ctx.beginPath();
      ctx.moveTo(cx - 4.5, skel.chest.y);
      ctx.lineTo(cx + 5, skel.chest.y);
      ctx.lineTo(skel.pelvis.x + seams.frontDir * 4 + 6, hemY);
      ctx.lineTo(skel.pelvis.x + seams.frontDir * 4 - 5, hemY + 1);
      finish(ctx, glow(color, 0.16), 1.2);
      for (let i = 0; i < 4; i++) {
        const t = (i + 0.5) / 4;
        const y = lerp(skel.chest.y + 4, hemY - 6, t);
        const x = lerp(cx, skel.pelvis.x + seams.frontDir * 4, t);
        seam(ctx, deep(color, 0.6), 1.4, x - 8, y, x, y - 3, x + 8, y);
        ctx.save();
        ctx.translate(x + 1, y - 1);
        ctx.rotate(0.35);
        ctx.beginPath();
        ctx.ellipse(0, 0, 1.6, 3.8, 0, 0, angle);
        finish(ctx, trim, 1);
        ctx.restore();
      }
    }
    // The open fronts fold their pockets out of sight.
    if (!wardrobe.outerwearOpen) for (const dir of [-1, 1]) {
      const edge = dir < 0 ? seams.hipLeftX : seams.hipRightX;
      const x = edge - dir * 6;
      const y = Math.min(skel.pelvis.y + 5, hemY - 14);
      ctx.beginPath();
      ctx.moveTo(x - 5.5, y);
      ctx.lineTo(x + 5.5, y);
      ctx.lineTo(x + 5, y + 5);
      ctx.lineTo(x - 5, y + 5);
      finish(ctx, glow(color, 0.12), 1.1);
    }
  }
}

function shawl(ctx: Canvas, skel: SolvedSkeleton, wardrobe: WardrobeRecipe, facing: Facing, seams: Seams, hasPrint: boolean) {
  const color = wardrobe.outerwearColor;
  const trim = accent(wardrobe);
  const top = skel.chest.y - 6;
  const { x: nx, w: nw } = neckline(skel, seams);
  const print = skel.chestPrintRect;
  const fringe = (x0: number, y0: number, x1: number, y1: number) => {
    const count = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 5));
    for (let i = 0; i <= count; i++) {
      const x = lerp(x0, x1, i / count);
      const y = lerp(y0, y1, i / count);
      seam(ctx, ink, 2.1, x, y, x - 0.5, y + 3, x, y + 7);
      seam(ctx, trim, 1.1, x, y, x - 0.5, y + 3, x, y + 6.5);
    }
  };
  const fill = ctx.createLinearGradient(seams.shoulderLeftX, top, seams.shoulderRightX, skel.waist.y);
  fill.addColorStop(0, deep(color, 0.3));
  fill.addColorStop(0.55, color);
  fill.addColorStop(1, glow(color));
  if (facing === 'back') {
    const l = seams.shoulderLeftX - 4;
    const r = seams.shoulderRightX + 4;
    const tip = skel.pelvis.y + 4;
    fringe(l + 2, top + 12, skel.waist.x, tip);
    fringe(skel.waist.x, tip, r - 2, top + 12);
    ctx.beginPath();
    ctx.moveTo(nx - nw, top);
    ctx.quadraticCurveTo(l, top, l, top + 11);
    ctx.lineTo(skel.waist.x, tip);
    ctx.lineTo(r, top + 11);
    ctx.quadraticCurveTo(r, top, nx + nw, top);
    ctx.quadraticCurveTo(nx, top + 6, nx - nw, top);
    finish(ctx, fill, 1.5);
    seam(ctx, trim, 1.5, l + 7, top + 10, skel.waist.x - 5, tip - 19, skel.waist.x, tip - 8);
    seam(ctx, trim, 1.5, r - 7, top + 10, skel.waist.x + 5, tip - 19, skel.waist.x, tip - 8);
    return;
  }
  const cx = skel.waist.x + seams.frontDir * 4;
  const knot = Math.min(skel.pelvis.y - 4, Math.max(skel.waist.y - 2, hasPrint ? print.y + print.height + 4 : 0));
  for (const dir of [-1, 1]) {
    const shoulder = dir < 0 ? seams.shoulderLeftX - 3 : seams.shoulderRightX + 3;
    const waist = dir < 0 ? seams.waistLeftX : seams.waistRightX;
    const edge = hasPrint ? (dir < 0 ? print.x - 1 : print.x + print.width + 1) : nx + dir * nw;
    const inner = dir < 0 ? Math.max(edge, shoulder + 6) : Math.min(edge, shoulder - 6);
    const low = lerp(skel.chest.y, knot, 0.72);
    fringe(lerp(shoulder, waist, 0.5), low - 3, cx + dir * 5, knot + 4);
    ctx.beginPath();
    ctx.moveTo(nx + dir * nw, top);
    ctx.quadraticCurveTo(shoulder, top, shoulder, top + 10);
    ctx.quadraticCurveTo(shoulder, low - 5, lerp(shoulder, waist, 0.6), low);
    ctx.quadraticCurveTo(lerp(waist, cx, 0.5), knot + 5, cx, knot + 3);
    ctx.lineTo(cx, knot - 4);
    ctx.quadraticCurveTo(inner, lerp(top, knot, 0.72), inner, lerp(top, knot, 0.45));
    ctx.quadraticCurveTo(inner, top + 5, nx + dir * nw, top);
    finish(ctx, fill, 1.4);
    seam(ctx, trim, 1.4, shoulder - dir * 5, top + 9, lerp(shoulder, waist, 0.5) - dir * 5, low - 4, cx + dir * 5, knot - 1);
  }
  bow(ctx, cx, knot, 0.72, color, true);
}

export function paintTailoredOuter(ctx: Canvas, skel: SolvedSkeleton, wardrobe: WardrobeRecipe, facing: Facing,
  seams: Seams, hasPrint: boolean, hemY = 0) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (wardrobe.outerwear === 'waistcoat') waistcoat(ctx, skel, wardrobe, facing, seams, hasPrint);
  else if (wardrobe.outerwear === 'raincoat') raincoatTrim(ctx, skel, wardrobe, facing, seams, hemY);
  else if (wardrobe.outerwear === 'shawl') shawl(ctx, skel, wardrobe, facing, seams, hasPrint);
  ctx.restore();
}

/** Belt, bag and brooch. All three stay outside the transfer. */
export function paintCarried(ctx: Canvas, skel: SolvedSkeleton, wardrobe: WardrobeRecipe, facing: Facing,
  seams: Seams, hasPrint: boolean) {
  const color = accent(wardrobe);
  const back = facing === 'back';
  const cx = skel.waist.x + seams.frontDir * 4;
  const print = skel.chestPrintRect;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (wardrobe.accessory === 'belt') {
    const loose = wardrobe.outerwear === 'none' ? 0.5 : 3;
    const y = Math.max(skel.waist.y + 2, hasPrint ? print.y + print.height + 4 : 0);
    ctx.beginPath();
    ctx.moveTo(seams.waistLeftX - loose, y - 3);
    ctx.quadraticCurveTo(cx, y, seams.waistRightX + loose, y - 3);
    ctx.lineTo(seams.waistRightX + loose, y + 3);
    ctx.quadraticCurveTo(cx, y + 6, seams.waistLeftX - loose, y + 3);
    finish(ctx, color, 1.25);
    seam(ctx, light, 0.9, seams.waistLeftX + 2, y - 1, cx, y + 2, seams.waistRightX - 2, y - 1);
    if (!back) {
      ctx.lineWidth = 3.8;
      ctx.strokeStyle = ink;
      ctx.strokeRect(cx - 4.5, y - 2.8, 9, 8);
      ctx.lineWidth = 1.9;
      ctx.strokeStyle = honey;
      ctx.strokeRect(cx - 4.5, y - 2.8, 9, 8);
      seam(ctx, honey, 1.4, cx - 1, y + 1, cx + 2, y + 1, cx + 5, y + 1);
    }
  } else if (wardrobe.accessory === 'satchel') {
    // The bag stays on the wearer's left. A transfer moves the strap to that shoulder.
    const { dirX: dir } = resolveSideCoord('left', facing);
    const hip = (dir < 0 ? seams.hipLeftX : seams.hipRightX) + dir * 2;
    const y = skel.pelvis.y + 3;
    const near = dir < 0 ? seams.shoulderLeftX : seams.shoulderRightX;
    const far = dir < 0 ? seams.shoulderRightX : seams.shoulderLeftX;
    const start = hasPrint ? near - dir * 4 : lerp(far, skel.neckBase.x, 0.45);
    const bend = hasPrint ? near - dir * 2 : lerp(start, hip, 0.55);
    for (const [c, w] of [[ink, 4.4], [color, 2.3]] as const) {
      seam(ctx, c, w, start, skel.chest.y - 5, bend, lerp(skel.chest.y, y, 0.55), hip - dir * 3, y + 1);
    }
    ctx.translate(hip, y);
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(10, 0);
    ctx.quadraticCurveTo(12, 13, 9, 17);
    ctx.quadraticCurveTo(0, 20, -9, 17);
    ctx.quadraticCurveTo(-12, 13, -10, 0);
    finish(ctx, deep(color, 0.24), 1.45);
    if (!back) {
      ctx.beginPath();
      ctx.moveTo(-10.5, -1.5);
      ctx.lineTo(10.5, -1.5);
      ctx.quadraticCurveTo(11, 8, 0, 11);
      ctx.quadraticCurveTo(-11, 8, -10.5, -1.5);
      finish(ctx, glow(color, 0.15), 1.25);
      seam(ctx, thread(color) + '9c', 0.9, -8, 1, -8, 7, 0, 8.5);
      seam(ctx, thread(color) + '9c', 0.9, 8, 1, 8, 7, 0, 8.5);
      stud(ctx, 0, 9.5, 2.1);
    }
  } else if (wardrobe.accessory === 'brooch' && !back) {
    const { dirX: dir } = resolveSideCoord('left', facing);
    const edge = dir < 0 ? seams.shoulderLeftX : seams.shoulderRightX;
    const x = lerp(skel.neckBase.x, edge, 0.62);
    ctx.translate(x, skel.chest.y + 4);
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate(i * Math.PI / 3);
      ctx.beginPath();
      ctx.ellipse(0, -3.8, 2.1, 3, 0, 0, angle);
      finish(ctx, glow(color, i % 2 * 0.2), 0.9);
      ctx.restore();
    }
    stud(ctx, 0, 0, 2.3);
  }
  ctx.restore();
}

/** Collars, hood edges and neck accessories sit over the painted neck and
 * under a beard, a chin and long hair. */
export function paintNeckwear(ctx: Canvas, skel: SolvedSkeleton, wardrobe: WardrobeRecipe, facing: Facing,
  seams: Seams, hasPrint: boolean) {
  const { x, y, w, turn } = neckline(skel, seams);
  const back = facing === 'back';
  const kind = worn(wardrobe);
  const color = wardrobe.topColor || paper;
  const trim = accent(wardrobe);
  const raincoat = wardrobe.outerwear === 'raincoat';
  const covered = !wardrobe.outerwearOpen && (raincoat || wardrobe.outerwear === 'layered_coat');
  const limit = hasPrint ? skel.chestPrintRect.y : y + 13;
  const cx = x + turn * 2;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const band = (fill: string, h: number, drop = 5) => {
    seam(ctx, ink, h + 2, x - w, y - 5, cx, y + drop, x + w, y - 5);
    seam(ctx, fill, h, x - w, y - 5, cx, y + drop, x + w, y - 5);
  };
  const leaves = (fill: string, round = false) => {
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x + dir * w, y - 8);
      ctx.quadraticCurveTo(x + dir * w * 0.8, y - 2, cx, y + 1);
      if (round) {
        ctx.bezierCurveTo(cx + dir * 2, y + 8, x + dir * (w + 3), y + 8, x + dir * (w + 4), y - 1);
      } else {
        ctx.lineTo(cx + dir * 7, y + 6);
        ctx.lineTo(x + dir * (w + 4), y - 2);
      }
      finish(ctx, fill, 1.15);
    }
  };
  const drawstrings = (cord: string) => {
    for (const dir of [-1, 1]) {
      const end = hasPrint ? y + 5 : y + 13 + dir;
      const px = cx + dir * (hasPrint ? 8 : 5);
      seam(ctx, ink, 2.6, px, y - 1, px + dir, y + 5, px, end);
      seam(ctx, cord, 1.3, px, y - 1, px + dir, y + 5, px, end);
      stud(ctx, px, end + 1, 1.3);
    }
  };
  if (!back && !covered) {
    if (kind === 'none') {
      switch (wardrobe.top) {
        case 'boatneck':
          seam(ctx, ink, 4.4, x - w - 8, y - 5, cx, y + 5, x + w + 8, y - 5);
          seam(ctx, glow(color, 0.3), 2.6, x - w - 8, y - 5, cx, y + 5, x + w + 8, y - 5);
          break;
        case 'polo':
          seam(ctx, ink, 4.6, cx, y, cx, y + 4, cx, Math.min(y + 11, limit + 1));
          seam(ctx, glow(color, 0.2), 3, cx, y, cx, y + 4, cx, Math.min(y + 11, limit + 1));
          stud(ctx, cx, Math.min(y + 8, limit), 1.1);
          leaves(trim);
          break;
        case 'henley':
          band(trim, 2.8);
          seam(ctx, ink, 5, cx, y + 2, cx, y + 5, cx, limit);
          seam(ctx, glow(color, 0.25), 3.2, cx, y + 2, cx, y + 5, cx, limit);
          buttons(ctx, cx, y + 3, limit, hasPrint ? 2 : 3, trim, 1.1);
          break;
        case 'hoodie':
          band(glow(color, 0.12), 5.2, 7);
          drawstrings(trim);
          break;
        case 'blouse':
          leaves(paper, true);
          if (wardrobe.accessory !== 'bow_tie') stud(ctx, cx, y + 3, 1.7, trim);
          break;
      }
    } else if (kind === 'pinafore') {
      leaves(CREAM, true);
    } else if (kind === 'jumpsuit') {
      leaves(glow(color, 0.18));
    } else if (kind === 'coveralls') {
      leaves(trim);
    }
  }
  if (raincoat && !back) {
    band(glow(wardrobe.outerwearColor, 0.1), 5, 7);
    if (covered) drawstrings(trim);
  }

  switch (wardrobe.accessory) {
    case 'bow_tie':
      if (back) band(trim, 2.6, 0);
      else bow(ctx, cx, y + 3, 0.92, trim);
      break;
    case 'bandana': {
      const tip = back ? y + 17 : hasPrint ? y + 8 : y + 15;
      ctx.beginPath();
      ctx.moveTo(x - w - 3, y - 7);
      ctx.quadraticCurveTo(cx, y + 2, x + w + 3, y - 7);
      ctx.quadraticCurveTo(x + w, y + 3, cx, tip);
      ctx.quadraticCurveTo(x - w, y + 3, x - w - 3, y - 7);
      finish(ctx, trim, 1.3);
      ctx.fillStyle = thread(trim);
      for (const [dx, dy] of [[-8, -1], [0, 1.5], [8, -1], [-4, 4], [4, 4]]) {
        ctx.beginPath();
        ctx.arc(cx + dx, y + dy, 1, 0, angle);
        ctx.fill();
      }
      break;
    }
    case 'scarf': {
      const { dirX: dir } = resolveSideCoord('left', facing);
      const reach = dir < 0 ? seams.shoulderLeftX : seams.shoulderRightX;
      const print = skel.chestPrintRect;
      const px = hasPrint
        ? lerp(dir < 0 ? print.x : print.x + print.width, reach, 0.6)
        : cx + dir * w * 0.55;
      const end = lerp(skel.chest.y, skel.pelvis.y, 0.62);
      ctx.beginPath();
      ctx.moveTo(px - 4.5, y);
      ctx.quadraticCurveTo(px - 6, lerp(y, end, 0.5), px - 4.5, end);
      ctx.lineTo(px + 5, end + 1);
      ctx.quadraticCurveTo(px + 3, lerp(y, end, 0.5), px + 4.5, y);
      finish(ctx, trim, 1.3);
      for (const t of [0.72, 0.84]) {
        const sy = lerp(y, end, t);
        seam(ctx, thread(trim), 1.5, px - 4, sy, px, sy + 1, px + 4, sy);
      }
      for (let i = -4; i <= 4; i += 2.6) seam(ctx, ink, 1.2, px + i, end, px + i, end + 2, px + i, end + 5);
      ctx.beginPath();
      ctx.moveTo(x - w - 3, y - 9);
      ctx.quadraticCurveTo(cx, y - 1, x + w + 3, y - 9);
      ctx.bezierCurveTo(x + w + 6, y + 1, cx + 7, y + 6, cx, y + 6);
      ctx.bezierCurveTo(cx - 7, y + 6, x - w - 6, y + 1, x - w - 3, y - 9);
      finish(ctx, glow(trim, 0.1), 1.4);
      seam(ctx, deep(trim, 0.42), 1.5, x - w, y - 2, cx, y + 4, x + w - 2, y - 3);
      break;
    }
    case 'pendant': {
      const end = back ? y - 3 : Math.min(y + 14, limit + 1);
      seam(ctx, ink, 2.2, x - w + 1, y - 7, cx, 2 * end - y + 3, x + w - 1, y - 7);
      seam(ctx, honey, 1.1, x - w + 1, y - 7, cx, 2 * end - y + 3, x + w - 1, y - 7);
      if (!back) {
        const drop = lerp(y - 7, 2 * end - y + 3, 0.5);
        ctx.beginPath();
        ctx.moveTo(cx, drop - 2);
        ctx.quadraticCurveTo(cx + 5, drop + 4, cx, drop + 7);
        ctx.quadraticCurveTo(cx - 5, drop + 4, cx, drop - 2);
        finish(ctx, trim, 1.15);
        ctx.fillStyle = paper;
        ctx.beginPath();
        ctx.arc(cx + 1, drop + 2, 0.8, 0, angle);
        ctx.fill();
      }
      break;
    }
  }
  ctx.restore();
}

/** Forearm coordinates, wrist at the origin and fingers along positive x. */
export function paintWristwear(ctx: Canvas, wardrobe: WardrobeRecipe, half: number) {
  const color = accent(wardrobe);
  const w = half + 0.7;
  ctx.save();
  ctx.lineJoin = 'round';
  if (wardrobe.accessory === 'cuff') {
    ctx.beginPath();
    ctx.moveTo(-6, -w - 0.7);
    ctx.quadraticCurveTo(-3, 0, -6, w + 0.7);
    ctx.lineTo(1, w);
    ctx.quadraticCurveTo(4, 0, 1, -w);
    finish(ctx, color, 1.2);
    seam(ctx, light, 1.1, -3.5, -w + 1, -1, 0, -3.5, w - 1);
  } else if (wardrobe.accessory === 'watch') {
    ctx.beginPath();
    ctx.rect(-3.4, -w, 3.8, 2 * w);
    finish(ctx, color, 1.1);
    ctx.beginPath();
    ctx.arc(-1.5, 0, 3.5, 0, angle);
    finish(ctx, paper, 1.35);
    seam(ctx, ink, 0.9, -1.5, -2, -1.5, 0, 0.2, 0.6);
  } else if (wardrobe.accessory === 'bracelet') {
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.arc(-0.8 + (1 - (i / 2) ** 2) * 1.5, i * w * 0.48, 1.65, 0, angle);
      finish(ctx, i % 2 ? honey : color, 0.85);
    }
  }
  ctx.restore();
}
