import { paintBakedLoaf } from '../../activities/breadBench';
import type { AppearanceRecipe, ChestPrintKind, PocketPatchKind, WardrobeRecipe } from '../../sim/appearance';
import type { LoafRecipe } from '../../sim/types';
import { tools } from '../materials';
import { resolveSkinPalette, type LightKey } from './face';
import {
  dressed, paintCarried, paintFabric, paintHoodBack, paintHoodDown, paintNeckwear, paintOnePieceTrim,
  paintSleeveFabric, paintTailoredOuter, paintTopCloth, paintWristwear, sleeveDye, worn,
} from './tailoring';
import { resolveSideCoord, type Facing, type PrintRect, type SolvedSkeleton, type Vec2 } from './skeleton';

export interface PaintWardrobeOptions {
  loafMark?: LoafRecipe | null;
  wearableArt?: CanvasImageSource | null;
}

const INK = '#392c36';
const WARM_SUN = '#ffe6a8';
const COOL_SHADOW = '#2d1c2b';
const SOCK_LIGHT = '#ffebc7';
const SOCK_MID = '#eed2ab';
const SOCK_SHADOW = '#c79f7d';

interface TorsoSeams {
  frontDir: -1 | 0 | 1;
  shoulderLeftX: number;
  shoulderRightX: number;
  waistLeftX: number;
  waistRightX: number;
  hipLeftX: number;
  hipRightX: number;
  litSide: -1 | 1;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) return [r, g, b];
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) return [r, g, b];
  }
  return [120, 96, 88];
}

function toHex(r: number, g: number, b: number): string {
  const ch = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${ch(r)}${ch(g)}${ch(b)}`;
}

function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = parseHex(a);
  const [br, bg, bb] = parseHex(b);
  const k = clamp(t, 0, 1);
  return toHex(lerp(ar, br, k), lerp(ag, bg, k), lerp(ab, bb, k));
}

function shadeWarm(hex: string, amount: number): string {
  return mixHex(hex, COOL_SHADOW, amount);
}

function tintWarm(hex: string, amount: number): string {
  return mixHex(hex, WARM_SUN, amount);
}

function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1).toFixed(3)})`;
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function normalizeVec(dx: number, dy: number, fallbackX = 0, fallbackY = 1): Vec2 {
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return { x: fallbackX, y: fallbackY };
  return { x: dx / len, y: dy / len };
}

function makeClothGradient(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  baseColor: string,
): CanvasGradient {
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, shadeWarm(baseColor, 0.34));
  grad.addColorStop(0.45, baseColor);
  grad.addColorStop(1, tintWarm(baseColor, 0.24));
  return grad;
}

function panel(
  ctx: CanvasRenderingContext2D, outline: string, fill: string | CanvasGradient,
  width = 1.2, stroke = INK,
): void {
  const path = new Path2D(outline);
  ctx.fillStyle = fill;
  ctx.fill(path);
  ctx.strokeStyle = stroke;
  ctx.lineJoin = 'round';
  ctx.lineWidth = width;
  ctx.stroke(path);
}

function stud(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color = '#ebbe76') {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.fillStyle = '#fff1cf';
  ctx.beginPath();
  ctx.arc(x + radius * 0.24, y - radius * 0.26, radius * 0.24, 0, Math.PI * 2);
  ctx.fill();
}

function resolveTorsoSeams(skel: SolvedSkeleton, facing: Facing): TorsoSeams {
  const frontDir: -1 | 0 | 1 =
    facing === 'three_quarter_right' ? 1 : facing === 'three_quarter_left' ? -1 : 0;
  const litSide: -1 | 1 = facing === 'three_quarter_left' ? -1 : 1;

  if (frontDir === 0) {
    const bellyEase = skel.bellyDepth * 0.28;
    const minShoulderX = Math.min(skel.shoulderL.x, skel.shoulderR.x);
    const maxShoulderX = Math.max(skel.shoulderL.x, skel.shoulderR.x);
    return {
      frontDir,
      shoulderLeftX: minShoulderX - 2,
      shoulderRightX: maxShoulderX + 2,
      waistLeftX: skel.waist.x - skel.waistHalfW - bellyEase,
      waistRightX: skel.waist.x + skel.waistHalfW + bellyEase,
      hipLeftX: skel.pelvis.x - skel.hipHalfW - bellyEase * 0.45,
      hipRightX: skel.pelvis.x + skel.hipHalfW + bellyEase * 0.45,
      litSide,
    };
  }

  const frontShoulder = skel.chest.x + frontDir * (skel.shoulderHalfW * 0.62 + 1.5);
  const backShoulder = skel.chest.x - frontDir * (skel.shoulderHalfW * 0.78 + 2.5);
  const frontWaist = skel.waist.x + frontDir * (skel.waistHalfW * 0.64 + skel.bellyDepth * 0.72);
  const backWaist = skel.waist.x - frontDir * (skel.waistHalfW * 0.76);
  const frontHip = skel.pelvis.x + frontDir * (skel.hipHalfW * 0.64 + skel.bellyDepth * 0.48);
  const backHip = skel.pelvis.x - frontDir * (skel.hipHalfW * 0.78);

  return {
    frontDir,
    shoulderLeftX: Math.min(frontShoulder, backShoulder),
    shoulderRightX: Math.max(frontShoulder, backShoulder),
    waistLeftX: Math.min(frontWaist, backWaist),
    waistRightX: Math.max(frontWaist, backWaist),
    hipLeftX: Math.min(frontHip, backHip),
    hipRightX: Math.max(frontHip, backHip),
    litSide,
  };
}

function traceTorsoHull(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  seams: TorsoSeams,
  hemY: number,
  ease = 0,
  flare = 0,
): void {
  const topY = skel.chest.y - 5;
  const shoulderY = skel.chest.y - 2;
  const waistY = skel.waist.y;
  const sl = seams.shoulderLeftX - ease;
  const sr = seams.shoulderRightX + ease;
  const wl = seams.waistLeftX - ease;
  const wr = seams.waistRightX + ease;
  const hl = seams.hipLeftX - ease - flare;
  const hr = seams.hipRightX + ease + flare;
  const neckW = Math.max(7, skel.headRx * 0.42);

  ctx.beginPath();
  ctx.moveTo(skel.neckBase.x - neckW, topY);
  ctx.quadraticCurveTo(lerp(skel.neckBase.x, sl, 0.5), topY - 1, sl, shoulderY + 3);
  ctx.bezierCurveTo(
    sl - 1 - skel.chestEase,
    lerp(shoulderY, waistY, 0.45),
    wl - 1,
    lerp(shoulderY, waistY, 0.75),
    wl,
    waistY,
  );
  ctx.bezierCurveTo(
    lerp(wl, hl, 0.5),
    lerp(waistY, hemY, 0.45),
    hl - 1,
    lerp(waistY, hemY, 0.8),
    hl,
    hemY,
  );
  ctx.quadraticCurveTo(skel.pelvis.x, hemY + 4, hr, hemY);
  ctx.bezierCurveTo(
    hr + 1,
    lerp(waistY, hemY, 0.8),
    lerp(wr, hr, 0.5),
    lerp(waistY, hemY, 0.45),
    wr,
    waistY,
  );
  ctx.bezierCurveTo(
    wr + 1,
    lerp(shoulderY, waistY, 0.75),
    sr + 1 + skel.chestEase,
    lerp(shoulderY, waistY, 0.45),
    sr,
    shoulderY + 3,
  );
  ctx.quadraticCurveTo(lerp(skel.neckBase.x, sr, 0.5), topY - 1, skel.neckBase.x + neckW, topY);
  ctx.quadraticCurveTo(skel.neckBase.x, topY + 4, skel.neckBase.x - neckW, topY);
  ctx.closePath();
}

function paintShoeAndSock(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  wardrobe: WardrobeRecipe,
  facing: Facing,
  side: 'left' | 'right',
): void {
  const foot = side === 'left' ? skel.footL : skel.footR;
  const knee = side === 'left' ? skel.kneeL : skel.kneeR;
  const sideInfo = resolveSideCoord(side, facing);
  const scale = skel.footScale * clamp(skel.hipHalfW / 28, 0.82, 1.24) * (sideInfo.depth === 'far' ? 0.9 : 1);
  const dir = normalizeVec(foot.x - knee.x, foot.y - knee.y, 0, 1);

  const toeDir =
    facing === 'three_quarter_right'
      ? 1
      : facing === 'three_quarter_left'
        ? -1
        : facing === 'front'
          ? sideInfo.dirX * 0.58
          : sideInfo.dirX * 0.35;

  // Cream sock rising cleanly from the foot ankle up toward the lower shin.
  const sockH = wardrobe.bottom === 'pleated_skirt' || wardrobe.bottom === 'flared_skirt' || wardrobe.bottom === 'culottes'
    ? Math.hypot(foot.x - knee.x, foot.y - knee.y) + 3
    : Math.max(15, (wardrobe.shoes === 'lace_boots' ? 20 : 16) * scale);
  const sockTopX = foot.x - dir.x * sockH;
  const sockTopY = foot.y - dir.y * sockH;
  const sockHalfW = 4.6 * scale;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(sockTopX - sockHalfW, sockTopY);
  ctx.lineTo(sockTopX + sockHalfW, sockTopY);
  ctx.lineTo(foot.x + sockHalfW * 0.9, foot.y - 3 * scale);
  ctx.lineTo(foot.x - sockHalfW * 0.9, foot.y - 3 * scale);
  ctx.closePath();
  const sockGrad = ctx.createLinearGradient(
    foot.x - sockHalfW,
    sockTopY,
    foot.x + sockHalfW,
    foot.y,
  );
  sockGrad.addColorStop(0, SOCK_SHADOW);
  sockGrad.addColorStop(0.5, SOCK_MID);
  sockGrad.addColorStop(1, SOCK_LIGHT);
  ctx.fillStyle = sockGrad;
  ctx.fill();
  ctx.strokeStyle = withAlpha(INK, 0.55);
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Subtle ribbed sock lines
  ctx.strokeStyle = withAlpha('#9c6e52', 0.4);
  ctx.lineWidth = 0.85;
  for (const offset of [-1.8, 0, 1.8]) {
    ctx.beginPath();
    ctx.moveTo(sockTopX + offset * scale, sockTopY + 1.5);
    ctx.lineTo(foot.x + offset * scale * 0.85, foot.y - 5 * scale);
    ctx.stroke();
  }

  const shoeBase = wardrobe.shoeColor || '#6b3e2e';
  const shoeShade = shadeWarm(shoeBase, 0.42);
  const shoeLit = tintWarm(shoeBase, 0.25);
  const soleY = foot.y;

  const backOffset = (toeDir >= 0 ? -1 : 1) * 6.5 * scale;
  const frontOffset = (toeDir >= 0 ? 1 : -1) * (facing === 'front' || facing === 'back' ? 8.5 : 13.5) * scale;
  const leftX = foot.x + Math.min(backOffset, frontOffset);
  const rightX = foot.x + Math.max(backOffset, frontOffset);
  const toeX = toeDir >= 0 ? rightX : leftX;
  const heelX = toeDir >= 0 ? leftX : rightX;
  const toeSign = toeDir >= 0 ? 1 : -1;

  if (wardrobe.shoes === 'lace_boots') {
    const shaftTopY = soleY - 14.5 * scale;
    const shaftHalfW = 5.4 * scale;
    const instTopY = soleY - 6.8 * scale;

    ctx.beginPath();
    ctx.moveTo(foot.x - shaftHalfW, shaftTopY);
    ctx.quadraticCurveTo(foot.x, shaftTopY - 2, foot.x + shaftHalfW, shaftTopY);
    ctx.lineTo(foot.x + toeSign * shaftHalfW * 0.85, instTopY);
    ctx.quadraticCurveTo(
      lerp(foot.x, toeX, 0.65),
      instTopY + 1,
      toeX,
      soleY - 3.6 * scale,
    );
    ctx.quadraticCurveTo(toeX + toeSign * 1.4, soleY, toeX - toeSign * 2, soleY);
    ctx.lineTo(heelX + toeSign * 1.5, soleY);
    ctx.quadraticCurveTo(heelX - toeSign * 1.2, soleY, heelX, soleY - 4 * scale);
    ctx.lineTo(foot.x - shaftHalfW, shaftTopY);
    ctx.closePath();

    const bootGrad = ctx.createLinearGradient(heelX, shaftTopY, toeX, soleY);
    bootGrad.addColorStop(0, shoeShade);
    bootGrad.addColorStop(0.5, shoeBase);
    bootGrad.addColorStop(1, shoeLit);
    ctx.fillStyle = bootGrad;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.45;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Sole welt
    ctx.fillStyle = '#321f28';
    ctx.beginPath();
    ctx.moveTo(leftX, soleY - 2.3 * scale);
    ctx.lineTo(rightX, soleY - 2.3 * scale);
    ctx.quadraticCurveTo(rightX, soleY + 0.4, rightX - 1.5, soleY + 0.4);
    ctx.lineTo(leftX + 1.5, soleY + 0.4);
    ctx.quadraticCurveTo(leftX, soleY + 0.4, leftX, soleY - 2.3 * scale);
    ctx.closePath();
    ctx.fill();

    // Crossed laces when facing front or 3/4
    if (facing !== 'back') {
      ctx.strokeStyle = '#e5be90';
      ctx.lineWidth = 0.95;
      for (let i = 0; i < 3; i++) {
        const ly = shaftTopY + (3.2 + i * 2.8) * scale;
        const lx = foot.x + toeSign * (1.2 + i * 0.7) * scale;
        ctx.beginPath();
        ctx.moveTo(lx - 1.8 * scale, ly);
        ctx.lineTo(lx + 1.8 * scale, ly + 1.2);
        ctx.stroke();
      }
    }
    // Warm toe sheen
    ctx.strokeStyle = withAlpha(WARM_SUN, 0.45);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(lerp(foot.x, toeX, 0.45), soleY - 6.2 * scale);
    ctx.quadraticCurveTo(lerp(foot.x, toeX, 0.78), soleY - 5.5 * scale, toeX - toeSign * 2, soleY - 3.6 * scale);
    ctx.stroke();
  } else if (wardrobe.shoes === 'loafers') {
    const collarY = soleY - 7.8 * scale;
    const midY = soleY - 5.4 * scale;

    ctx.beginPath();
    ctx.moveTo(heelX, collarY);
    ctx.quadraticCurveTo(foot.x, collarY + 2.4 * scale, foot.x + toeSign * 3.5 * scale, collarY - 0.5);
    ctx.quadraticCurveTo(lerp(foot.x, toeX, 0.68), midY, toeX, soleY - 3.2 * scale);
    ctx.quadraticCurveTo(toeX + toeSign * 1.2, soleY, toeX - toeSign * 2, soleY);
    ctx.lineTo(heelX + toeSign * 1.5, soleY);
    ctx.quadraticCurveTo(heelX - toeSign * 1, soleY, heelX, collarY);
    ctx.closePath();

    const loaferGrad = ctx.createLinearGradient(heelX, collarY, toeX, soleY);
    loaferGrad.addColorStop(0, shoeShade);
    loaferGrad.addColorStop(0.55, shoeBase);
    loaferGrad.addColorStop(1, shoeLit);
    ctx.fillStyle = loaferGrad;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Penny strap saddle across vamp
    if (facing !== 'back') {
      const strapX = lerp(foot.x, toeX, 0.34);
      ctx.strokeStyle = shadeWarm(shoeBase, 0.55);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(strapX - 2.2 * scale, midY - 0.8);
      ctx.lineTo(strapX + 2.2 * scale, soleY - 2.5 * scale);
      ctx.stroke();
    }

    // Thin dark sole
    ctx.fillStyle = '#321f28';
    ctx.fillRect(leftX + 0.5, soleY - 1.8 * scale, Math.max(4, rightX - leftX - 1), 1.8 * scale);
  } else if (wardrobe.shoes === 'sneakers' || wardrobe.shoes === 'slippers' || wardrobe.shoes === 'rain_boots') {
    // Local coordinates run heel to toe. Keep the welt on the foot contact line.
    ctx.translate(foot.x, soleY);
    ctx.scale(toeSign * scale, scale);
    const toe = Math.abs(toeX - foot.x) / scale;
    const upper = makeClothGradient(ctx, -7, -9, toe, -3, shoeBase);
    const { ink } = tools(ctx);
    if (wardrobe.shoes === 'rain_boots') {
      const h = Math.min(24, Math.hypot(foot.x - knee.x, foot.y - knee.y) * 0.70 / scale);
      const x = -dir.x * h * toeSign;
      const y = -Math.max(10, dir.y * h);
      const rubber = makeClothGradient(ctx, x - 7, y, 6, -8, shoeBase);
      panel(ctx, `M${x-6} ${y} Q${x} ${y+2} ${x+6} ${y} L5 -9 Q5 -7 ${toe-3} -7 Q${toe+1} -6 ${toe} -2 H-6 L-6 -6 Z`, rubber);
      panel(ctx, `M${x-7} ${y-1} q7 2 14 0 v3 q-7 2 -14 0 Z`, shoeShade, 1);
      ink('#ffefc6b8', 1.9, [x+3, y+3, x+3, y+6, 2, -9, 3, -7]);
      ink('#fff6dbbf', 1.1, [4, -6, 6, -6, toe-2, -6, toe-1, -4]);
      panel(ctx, `M-6 -3 H${toe} Q${toe+1} 0 ${toe-2} 0 H-6Z`, '#453342', 0.9);
    } else if (wardrobe.shoes === 'sneakers') {
      panel(ctx, `M-6 -9 Q-2 -7 2 -11 L6 -7 Q${toe+1} -6 ${toe} -2 H-6Z`, upper);
      panel(ctx, `M-7 -3 Q2 -2 ${toe} -4 Q${toe+1} 0 ${toe-2} 0 H-6Z`, '#f9e9cb', 0.95);
      ink(shoeShade, 2.4, [-6,-7,-2,-4,0,-4,4,-7]);
      if (facing !== 'back') {
        for (let i = 0; i < 3; i++) ink('#fff7d6', 1.25, [i*1.5,-10+i, i*1.5,-9+i, i*1.5-1,-8+i, i*1.5-2,-7+i]);
      } else {
        panel(ctx, 'M-3 -10 Q0 -9 3 -10 L2 -6 H-2Z', shoeLit, 0.9);
      }
    } else {
      panel(ctx, `M-6 -5 Q-1 -6 2 -8 Q${toe+2} -10 ${toe} -2 Q${toe-2} 1 -5 0 Q-8 -1 -6 -5Z`, upper);
      panel(ctx, 'M-7 -6 Q-8 -9 -5 -8 Q-3 -10 -1 -8 Q1 -11 4 -8 Q6 -5 3 -5 Q1 -3 -1 -5 Q-5 -3 -7 -6Z', SOCK_LIGHT, 0.9);
      ink(shoeShade, 1.4, [-6,-2,-2,-1,4,-1,toe,-3]);
    }
  } else {
    // garden_clogs: rounded clog toe box + pale wood/cork sole
    const collarY = soleY - 9.2 * scale;
    ctx.beginPath();
    ctx.moveTo(heelX, soleY - 6.5 * scale);
    ctx.quadraticCurveTo(foot.x, collarY + 2 * scale, foot.x + toeSign * 2.5 * scale, collarY);
    ctx.quadraticCurveTo(lerp(foot.x, toeX, 0.65), collarY - 0.8, toeX, soleY - 4.2 * scale);
    ctx.quadraticCurveTo(toeX + toeSign * 1.5, soleY, toeX - toeSign * 2, soleY);
    ctx.lineTo(heelX + toeSign * 1.5, soleY);
    ctx.quadraticCurveTo(heelX - toeSign * 1.2, soleY, heelX, soleY - 6.5 * scale);
    ctx.closePath();

    const clogGrad = ctx.createLinearGradient(heelX, collarY, toeX, soleY);
    clogGrad.addColorStop(0, shoeShade);
    clogGrad.addColorStop(0.5, shoeBase);
    clogGrad.addColorStop(1, shoeLit);
    ctx.fillStyle = clogGrad;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.45;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Thick cork/wood platform sole
    ctx.fillStyle = '#d5aa78';
    ctx.beginPath();
    ctx.moveTo(leftX + 0.5, soleY - 3.2 * scale);
    ctx.lineTo(rightX - 0.5, soleY - 3.2 * scale);
    ctx.lineTo(rightX - 1, soleY + 0.2);
    ctx.lineTo(leftX + 1, soleY + 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  ctx.restore();
}

function paintPantsLeg(
  ctx: CanvasRenderingContext2D,
  hip: Vec2,
  knee: Vec2,
  foot: Vec2,
  thighW: number,
  hemW: number,
  bottomColor: string,
  wardrobe: WardrobeRecipe,
  outerSide: number,
  footScale: number,
  pattern: () => void,
): void {
  const style = wardrobe.bottom;
  const belled = style === 'bell_bottoms';
  const cropped = style === 'culottes';
  const wide = style === 'wide_pants' || cropped || belled;
  const shinLength = Math.hypot(foot.x - knee.x, foot.y - knee.y);
  const bootHeight = wardrobe.shoes === 'rain_boots' ? Math.min(22 * footScale, shinLength * 0.63) : 0;
  const ankleStop = cropped ? shinLength * 0.45
    : belled ? 6
    : wide ? 10
    : Math.max(bootHeight, style === 'tapered' ? 13 : 12);
  const shinDir = normalizeVec(foot.x - knee.x, foot.y - knee.y, 0, 1);
  const ankle: Vec2 = {
    x: foot.x - shinDir.x * ankleStop,
    y: foot.y - shinDir.y * ankleStop,
  };

  const thighDir = normalizeVec(knee.x - hip.x, knee.y - hip.y, 0, 1);
  const thighN: Vec2 = { x: -thighDir.y, y: thighDir.x };
  const shinN: Vec2 = { x: -shinDir.y, y: shinDir.x };
  const kneeAvgN = normalizeVec(thighN.x + shinN.x, thighN.y + shinN.y, thighN.x, thighN.y);
  const kneeW = belled ? thighW * 0.70 : lerp(thighW, hemW, 0.56);
  const midShinW = lerp(kneeW, hemW, belled ? 0.13 : 0.5);

  // Ensure normal consistently points right/forward for outer vs inner seam
  const flipN = thighN.x < 0 ? -1 : 1;
  const tN = { x: thighN.x * flipN, y: thighN.y * flipN };
  const kN = { x: kneeAvgN.x * flipN, y: kneeAvgN.y * flipN };
  const sN = { x: shinN.x * flipN, y: shinN.y * flipN };

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(hip.x - tN.x * thighW, hip.y - tN.y * thighW);
  ctx.quadraticCurveTo(
    lerp(hip.x, knee.x, 0.5) - tN.x * thighW * 0.96,
    lerp(hip.y, knee.y, 0.5) - tN.y * thighW * 0.96,
    knee.x - kN.x * kneeW,
    knee.y - kN.y * kneeW,
  );
  ctx.quadraticCurveTo(
    lerp(knee.x, ankle.x, 0.5) - sN.x * midShinW,
    lerp(knee.y, ankle.y, 0.5) - sN.y * midShinW,
    ankle.x - sN.x * hemW,
    ankle.y - sN.y * hemW,
  );
  ctx.quadraticCurveTo(ankle.x, ankle.y + 2.5, ankle.x + sN.x * hemW, ankle.y + sN.y * hemW);
  ctx.quadraticCurveTo(
    lerp(knee.x, ankle.x, 0.5) + sN.x * midShinW,
    lerp(knee.y, ankle.y, 0.5) + sN.y * midShinW,
    knee.x + kN.x * kneeW,
    knee.y + kN.y * kneeW,
  );
  ctx.quadraticCurveTo(
    lerp(hip.x, knee.x, 0.5) + tN.x * thighW * 0.96,
    lerp(hip.y, knee.y, 0.5) + tN.y * thighW * 0.96,
    hip.x + tN.x * thighW,
    hip.y + tN.y * thighW,
  );
  ctx.closePath();

  ctx.fillStyle = makeClothGradient(
    ctx,
    knee.x - kneeW,
    hip.y,
    knee.x + kneeW,
    ankle.y,
    bottomColor,
  );
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.stroke();

  const { ink } = tools(ctx);
  ctx.save();
  ctx.clip();
  pattern();
  if (belled || cropped) {
    // Broad triangular folds open from a narrow knee into the dancing hem.
    const foldStart = cropped ? hip : knee;
    const shadow = shadeWarm(bottomColor, 0.48);
    for (const side of [-1, 1]) {
      const dx = side * hemW * 0.55;
      ink(withAlpha(shadow, 0.70), hemW * 0.22, [
        foldStart.x + dx * 0.3, foldStart.y + 2,
        lerp(foldStart.x, ankle.x, 0.4) + dx * 0.65, lerp(foldStart.y, ankle.y, 0.4),
        ankle.x + dx, ankle.y - 1,
        ankle.x + dx * 1.3, ankle.y + 3,
      ]);
    }
    ink(tintWarm(bottomColor, 0.55), 1.55, [
      ankle.x - hemW, ankle.y - 3, ankle.x - 3, ankle.y - 1,
      ankle.x + 3, ankle.y - 1, ankle.x + hemW, ankle.y - 3,
    ]);
  } else if (style === 'tapered') {
    ink(tintWarm(bottomColor, 0.32), 1.5, [
      hip.x, hip.y + 5, knee.x, knee.y - 4, knee.x, knee.y + 7, ankle.x, ankle.y - 4,
    ]);
  }
  ctx.restore();

  // Subtle knee crease & hem cuff
  ctx.strokeStyle = withAlpha(shadeWarm(bottomColor, 0.55), 0.72);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(knee.x - kN.x * kneeW * 0.55, knee.y - 1);
  ctx.quadraticCurveTo(knee.x, knee.y + 2, knee.x + kN.x * kneeW * 0.5, knee.y - 0.5);
  ctx.stroke();

  if (style === 'cargo') {
    // Bellows pocket and flap rotate with the thigh when seated.
    ctx.save();
    ctx.translate(lerp(hip.x, knee.x, 0.60), lerp(hip.y, knee.y, 0.60));
    ctx.rotate(Math.atan2(-thighDir.x, thighDir.y));
    ctx.scale(outerSide * clamp(thighW / 11, 0.74, 1.42), clamp(Math.hypot(knee.x-hip.x, knee.y-hip.y) / 38, 0.60, 1.25));
    panel(ctx, 'M0 -6 L11 -6 L12 6 Q7 10 0 7Z', makeClothGradient(ctx,0,-6,10,8,bottomColor));
    panel(ctx, 'M-1 -7 H12 L11 -3 L6 0 L-1 -3Z', tintWarm(bottomColor, 0.18), 1);
    stud(ctx, 5.5, -3, 1.1);
    ink(shadeWarm(bottomColor,0.60),1.2,[6,0,5,2,5,5,6,8]);
    ctx.restore();
  }
  if (!wide) {
    // Work trousers rolled/stitched cuff band
    ctx.fillStyle = style === 'tapered' ? shadeWarm(bottomColor, 0.39) : shadeWarm(bottomColor, 0.18);
    ctx.beginPath();
    ctx.moveTo(ankle.x - sN.x * (hemW + 0.5), ankle.y - 4);
    ctx.lineTo(ankle.x + sN.x * (hemW + 0.5), ankle.y - 4);
    ctx.lineTo(ankle.x + sN.x * hemW, ankle.y + 0.5);
    ctx.lineTo(ankle.x - sN.x * hemW, ankle.y + 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = withAlpha(INK, 0.7);
    ctx.lineWidth = 1.0;
    ctx.stroke();
  } else {
    // Wide pants soft drape crease
    ctx.strokeStyle = withAlpha(shadeWarm(bottomColor, 0.45), 0.45);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(hip.x, hip.y + 6);
    ctx.quadraticCurveTo(knee.x, knee.y, ankle.x, ankle.y - 3);
    ctx.stroke();
  }

  ctx.restore();
}

function paintBottoms(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  wardrobe: WardrobeRecipe,
  facing: Facing,
  seams: TorsoSeams,
): void {
  const color = wardrobe.bottomColor || '#54393b';
  // Separates wear the pattern on top. A one piece carries it to the hem.
  const pattern = () => { if (worn(wardrobe) !== 'none') paintFabric(ctx, skel, wardrobe); };

  if (wardrobe.bottom === 'pleated_skirt' || wardrobe.bottom === 'flared_skirt') {
    const flared = wardrobe.bottom === 'flared_skirt';
    const isSeated = skel.pose === 'seated';
    const topY = skel.waist.y + 2;
    const stridePad =
      skel.pose === 'walking' ? Math.abs(skel.footL.x - skel.footR.x) * 0.32 : 0;

    let leftHemX: number;
    let rightHemX: number;
    let hemY: number;

    if (isSeated) {
      const kneeMinX = Math.min(skel.kneeL.x, skel.kneeR.x) - 10;
      const kneeMaxX = Math.max(skel.kneeL.x, skel.kneeR.x) + 10;
      leftHemX = Math.min(seams.hipLeftX - 6, kneeMinX);
      rightHemX = Math.max(seams.hipRightX + 6, kneeMaxX);
      hemY = Math.min(
        Math.max(skel.kneeL.y, skel.kneeR.y) + 14,
        Math.min(skel.footL.y, skel.footR.y) - 12,
      );
    } else {
      const skirtFlare = Math.max(8, skel.hipHalfW * 0.32) + stridePad;
      leftHemX = seams.hipLeftX - skirtFlare;
      rightHemX = seams.hipRightX + skirtFlare;
      const kneeY = (skel.kneeL.y + skel.kneeR.y) * 0.5;
      hemY = clamp(kneeY + 5, skel.pelvis.y + 18, Math.min(skel.footL.y, skel.footR.y) - 14);
    }

    if (flared) {
      const sweep = isSeated ? 5 : skel.hipHalfW * 0.46;
      leftHemX -= sweep;
      rightHemX += sweep;
      hemY = Math.min(hemY + skel.lowerLegLen * 0.28, Math.min(skel.footL.y, skel.footR.y) - 10);
    }
    ctx.save();
    const skirt = new Path2D();
    skirt.moveTo(seams.waistLeftX, topY);
    skirt.quadraticCurveTo(skel.waist.x, topY + 3, seams.waistRightX, topY);
    skirt.bezierCurveTo(
      lerp(seams.waistRightX, rightHemX, flared ? 0.12 : 0.55),
      lerp(topY, hemY, 0.42),
      rightHemX + (flared ? -10 : 2),
      lerp(topY, hemY, 0.78),
      rightHemX,
      hemY,
    );
    if (flared) {
      for (let i = 0; i < 5; i++) {
        const y = hemY + 2 * Math.sin(Math.PI * (i + 1) / 5);
        skirt.quadraticCurveTo(lerp(rightHemX, leftHemX, (i + 0.5) / 5), y + 6, lerp(rightHemX, leftHemX, (i + 1) / 5), y);
      }
    } else {
      skirt.quadraticCurveTo((leftHemX + rightHemX) * 0.5, hemY + 7, leftHemX, hemY);
    }
    skirt.bezierCurveTo(
      leftHemX + (flared ? 10 : -2),
      lerp(topY, hemY, 0.78),
      lerp(seams.waistLeftX, leftHemX, flared ? 0.12 : 0.55),
      lerp(topY, hemY, 0.42),
      seams.waistLeftX,
      topY,
    );
    skirt.closePath();

    ctx.fillStyle = makeClothGradient(ctx, leftHemX, topY, rightHemX, hemY, color);
    ctx.fill(skirt);

    // Pleat shading bands & vertical folds clipped inside skirt
    ctx.save();
    ctx.clip(skirt);
    pattern();
    if (flared) {
      const { ink } = tools(ctx);
      for (let i = 1; i <= 4; i++) {
        const tx = lerp(seams.waistLeftX, seams.waistRightX, i / 5);
        const hx = lerp(leftHemX, rightHemX, i / 5);
        ink(withAlpha(shadeWarm(color, 0.64), 0.6), 5, [
          tx, topY + 6, tx, lerp(topY, hemY, 0.56), hx, hemY - 3, hx, hemY + 4,
        ]);
      }
      ink(tintWarm(color, 0.58), 2.3, [
        leftHemX, hemY - 6, leftHemX + 15, hemY, rightHemX - 15, hemY, rightHemX, hemY - 6,
      ]);
    }
    const pleatCount = flared ? 0 : 4;
    for (let i = 0; i < pleatCount; i++) {
      const t0 = (i + 0.35) / (pleatCount + 0.4);
      const t1 = t0 + 0.11;
      const tx0 = lerp(seams.waistLeftX, seams.waistRightX, t0);
      const tx1 = lerp(seams.waistLeftX, seams.waistRightX, t1);
      const hx0 = lerp(leftHemX, rightHemX, t0);
      const hx1 = lerp(leftHemX, rightHemX, t1);
      ctx.fillStyle = withAlpha(shadeWarm(color, 0.45), 0.36);
      ctx.beginPath();
      ctx.moveTo(tx0, topY + 6);
      ctx.lineTo(tx1, topY + 6);
      ctx.lineTo(hx1, hemY + 8);
      ctx.lineTo(hx0, hemY + 8);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = withAlpha(shadeWarm(color, 0.65), 0.65);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(tx0, topY + 8);
      ctx.quadraticCurveTo(lerp(tx0, hx0, 0.5), lerp(topY, hemY, 0.55), hx0, hemY + 4);
      ctx.stroke();
    }

    // Warm sunlit edge highlight
    const litEdgeX = seams.litSide > 0 ? rightHemX : leftHemX;
    const litWaistX = seams.litSide > 0 ? seams.waistRightX : seams.waistLeftX;
    ctx.strokeStyle = withAlpha(WARM_SUN, 0.52);
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(litWaistX - seams.litSide * 2, topY + 5);
    ctx.quadraticCurveTo(
      lerp(litWaistX, litEdgeX, 0.55),
      lerp(topY, hemY, 0.5),
      litEdgeX - seams.litSide * 2,
      hemY - 1,
    );
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.55;
    ctx.lineJoin = 'round';
    ctx.stroke(skirt);
    ctx.restore();
    return;
  }

  // Trousers or wide pants: render far leg -> pelvis bridge -> near leg
  const wide = wardrobe.bottom === 'wide_pants' || wardrobe.bottom === 'culottes' || wardrobe.bottom === 'cargo';
  const baseThigh = skel.limbScale * Math.max(wide ? 8.5 : 7, skel.hipHalfW * (wide ? 0.44 : 0.37));
  const hemRatio = { tapered: 0.50, cargo: 0.68, culottes: 1.18, bell_bottoms: 1.40, wide_pants: 1.04, work_trousers: 0.76 };
  const baseHem = Math.max(wide ? 8 : 5.5, baseThigh * hemRatio[wardrobe.bottom]);

  const sideL = resolveSideCoord('left', facing);
  const sideR = resolveSideCoord('right', facing);
  const legOrder: readonly ('left' | 'right')[] =
    sideL.depth === 'far'
      ? ['left', 'right']
      : sideR.depth === 'far'
        ? ['right', 'left']
        : skel.footL.y <= skel.footR.y
          ? ['left', 'right']
          : ['right', 'left'];

  // Draw far leg first
  {
    const s = legOrder[0];
    const farScale = resolveSideCoord(s, facing).depth === 'far' ? 0.92 : 1;
    paintPantsLeg(
      ctx,
      s === 'left' ? skel.hipL : skel.hipR,
      s === 'left' ? skel.kneeL : skel.kneeR,
      s === 'left' ? skel.footL : skel.footR,
      baseThigh * farScale,
      baseHem * farScale,
      color,
      wardrobe,
      resolveSideCoord(s, facing).dirX,
      skel.footScale * clamp(skel.hipHalfW / 28, 0.82, 1.24) * farScale,
      pattern,
    );
  }

  // Pelvis / hip yoke bridge between waist and upper hips. A one piece has no
  // shirt hem to hide the leg openings, so its yoke goes over both of them.
  const joined = worn(wardrobe) !== 'none';
  const paintYoke = () => {
    ctx.save();
    const topY = skel.waist.y + 2;
    const crotchY = skel.pelvis.y + 10;
    ctx.beginPath();
    ctx.moveTo(seams.waistLeftX, topY);
    ctx.quadraticCurveTo(skel.waist.x, topY + 2, seams.waistRightX, topY);
    ctx.quadraticCurveTo(seams.hipRightX + 1, lerp(topY, crotchY, 0.55), seams.hipRightX, crotchY - 2);
    ctx.quadraticCurveTo(skel.pelvis.x, crotchY + 3, seams.hipLeftX, crotchY - 2);
    ctx.quadraticCurveTo(seams.hipLeftX - 1, lerp(topY, crotchY, 0.55), seams.waistLeftX, topY);
    ctx.closePath();
    ctx.fillStyle = makeClothGradient(ctx, seams.hipLeftX, topY, seams.hipRightX, crotchY, color);
    ctx.fill();
    ctx.save();
    ctx.clip();
    pattern();
    ctx.restore();
    if (joined) {
      ctx.beginPath();
      ctx.moveTo(seams.waistLeftX, topY);
      ctx.quadraticCurveTo(seams.hipLeftX - 1, lerp(topY, crotchY, 0.55), seams.hipLeftX, crotchY - 2);
      ctx.moveTo(seams.waistRightX, topY);
      ctx.quadraticCurveTo(seams.hipRightX + 1, lerp(topY, crotchY, 0.55), seams.hipRightX, crotchY - 2);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.45;
    ctx.stroke();
    ctx.restore();
  };
  if (!joined) paintYoke();

  // Draw near leg over pelvis seam
  {
    const s = legOrder[1];
    const nearScale = resolveSideCoord(s, facing).depth === 'far' ? 0.92 : 1;
    paintPantsLeg(
      ctx,
      s === 'left' ? skel.hipL : skel.hipR,
      s === 'left' ? skel.kneeL : skel.kneeR,
      s === 'left' ? skel.footL : skel.footR,
      baseThigh * nearScale,
      baseHem * nearScale,
      color,
      wardrobe,
      resolveSideCoord(s, facing).dirX,
      skel.footScale * clamp(skel.hipHalfW / 28, 0.82, 1.24) * nearScale,
      pattern,
    );
  }
  if (joined) paintYoke();
}

function paintTop(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  wardrobe: WardrobeRecipe,
  facing: Facing,
  seams: TorsoSeams,
): void {
  const color = wardrobe.topColor || '#fff1d1';
  const topStyle = wardrobe.top;

  if (topStyle === 'overalls') {
    // Undershirt layer first (warm butter-cream tee beneath denim/canvas bib)
    const shirtColor = '#f7e6c4';
    const hemY = skel.pelvis.y + 4;
    ctx.save();
    traceTorsoHull(ctx, skel, seams, hemY, 0, 0);
    ctx.fillStyle = makeClothGradient(
      ctx,
      seams.shoulderLeftX,
      skel.chest.y,
      seams.shoulderRightX,
      hemY,
      shirtColor,
    );
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.45;
    ctx.stroke();

    // Overalls straps + chest bib + waist skirt
    const bibLeftX = lerp(seams.shoulderLeftX, skel.chest.x, 0.28);
    const bibRightX = lerp(seams.shoulderRightX, skel.chest.x, 0.28);
    const bibTopY = skel.chest.y + 4;
    const strapW = clamp(skel.shoulderHalfW * 0.19, 4, 7.5);

    ctx.fillStyle = makeClothGradient(
      ctx,
      seams.waistLeftX,
      bibTopY,
      seams.waistRightX,
      hemY,
      color,
    );

    if (facing === 'back') {
      // Cross-back straps meeting waist band
      ctx.beginPath();
      ctx.moveTo(lerp(seams.shoulderLeftX, skel.neckBase.x, 0.45) - strapW * 0.5, skel.chest.y - 3);
      ctx.lineTo(lerp(seams.shoulderLeftX, skel.neckBase.x, 0.45) + strapW * 0.5, skel.chest.y - 3);
      ctx.lineTo(seams.waistRightX - 5, skel.waist.y + 4);
      ctx.lineTo(seams.waistRightX - 11, skel.waist.y + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(lerp(seams.shoulderRightX, skel.neckBase.x, 0.45) - strapW * 0.5, skel.chest.y - 3);
      ctx.lineTo(lerp(seams.shoulderRightX, skel.neckBase.x, 0.45) + strapW * 0.5, skel.chest.y - 3);
      ctx.lineTo(seams.waistLeftX + 11, skel.waist.y + 4);
      ctx.lineTo(seams.waistLeftX + 5, skel.waist.y + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Left & right front shoulder straps
      for (const sx of [bibLeftX + strapW * 0.45, bibRightX - strapW * 0.45]) {
        ctx.beginPath();
        ctx.moveTo(sx - strapW * 0.5, skel.chest.y - 3);
        ctx.lineTo(sx + strapW * 0.5, skel.chest.y - 3);
        ctx.lineTo(sx + strapW * 0.45, bibTopY + 3);
        ctx.lineTo(sx - strapW * 0.45, bibTopY + 3);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }

      // Main chest bib + waist overlap
      ctx.beginPath();
      ctx.moveTo(bibLeftX, bibTopY);
      ctx.quadraticCurveTo(skel.chest.x, bibTopY + 1.5, bibRightX, bibTopY);
      ctx.lineTo(seams.waistRightX, skel.waist.y + 2);
      ctx.lineTo(seams.hipRightX, hemY);
      ctx.quadraticCurveTo(skel.pelvis.x, hemY + 3, seams.hipLeftX, hemY);
      ctx.lineTo(seams.waistLeftX, skel.waist.y + 2);
      ctx.closePath();
      ctx.fillStyle = makeClothGradient(ctx, bibLeftX, bibTopY, bibRightX, hemY, color);
      ctx.fill();
      ctx.save();
      ctx.clip();
      paintFabric(ctx, skel, wardrobe);
      ctx.restore();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.45;
      ctx.stroke();

      // Two brass bib buttons
      for (const bx of [bibLeftX + strapW * 0.5, bibRightX - strapW * 0.5]) {
        ctx.fillStyle = '#e8b65a';
        ctx.beginPath();
        ctx.arc(bx, bibTopY + 3, 1.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  const isTunic = topStyle === 'tunic';
  const isSweater = topStyle === 'sweater';
  const cut = {
    shirt: [3, 0.5, 0], sweater: [5, 2, 0], boatneck: [4, 0.5, 0], polo: [5, 1, 0], henley: [6, 0.5, 0],
    hoodie: [7, 3.5, 0], wrap: [8, 1, 2], blouse: [11, 1.5, 7], tunic: [Math.min(24, skel.torsoH * 0.28), 1.5, 5],
  }[topStyle];
  const hemY = skel.pelvis.y + cut[0];
  const [, ease, flare] = cut;

  ctx.save();
  traceTorsoHull(ctx, skel, seams, hemY, ease, flare);
  ctx.fillStyle = makeClothGradient(
    ctx,
    seams.shoulderLeftX,
    skel.chest.y,
    seams.shoulderRightX,
    hemY,
    color,
  );
  ctx.fill();

  // Soft fold & belly contour shading clipped inside top
  ctx.save();
  ctx.clip();
  paintFabric(ctx, skel, wardrobe);
  paintTopCloth(ctx, skel, wardrobe, facing, seams, hemY);
  const shadowEdgeX = seams.litSide > 0 ? seams.waistLeftX : seams.waistRightX;
  ctx.fillStyle = withAlpha(shadeWarm(color, 0.45), 0.34);
  ctx.beginPath();
  ctx.ellipse(shadowEdgeX, lerp(skel.chest.y, hemY, 0.55), 8, skel.torsoH * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isSweater) {
    // Cozy ribbed bottom band
    ctx.fillStyle = withAlpha(shadeWarm(color, 0.25), 0.55);
    ctx.fillRect(seams.hipLeftX - 8, hemY - 6, seams.hipRightX - seams.hipLeftX + 16, 10);
    ctx.strokeStyle = withAlpha(shadeWarm(color, 0.55), 0.6);
    ctx.lineWidth = 1;
    for (let x = seams.hipLeftX; x <= seams.hipRightX; x += 5) {
      ctx.beginPath();
      ctx.moveTo(x, hemY - 5);
      ctx.lineTo(x, hemY + 3);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Canvas paths survive restore(). Outline the shirt, not the shadow ellipse.
  traceTorsoHull(ctx, skel, seams, hemY, ease, flare);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Collar / neckline details (hidden on back)
  if (facing !== 'back') {
    const collarX = skel.neckBase.x + seams.frontDir * 3;
    const collarY = skel.chest.y - 3;
    if (isSweater) {
      ctx.strokeStyle = shadeWarm(color, 0.38);
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(collarX, collarY, Math.max(7, skel.headRx * 0.42), 4.2, 0, 0.1, Math.PI - 0.1);
      ctx.stroke();
    } else if (topStyle === 'shirt') {
      ctx.fillStyle = tintWarm(color, 0.18);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(collarX - 7, collarY - 1);
      ctx.lineTo(collarX - 1, collarY + 5);
      ctx.lineTo(collarX + 6, collarY - 1);
      ctx.stroke();
    } else if (isTunic) {
      ctx.strokeStyle = withAlpha(INK, 0.72);
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(collarX, collarY + 2);
      ctx.lineTo(collarX, collarY + 11);
      ctx.stroke();
    }
  }

  ctx.restore();
  if (topStyle === 'hoodie' && facing === 'back') paintHoodDown(ctx, skel, color);
}

function paintSunEmblem(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number): void {
  const rx = Math.max(4, radius);
  const ry = rx * 0.78;
  ctx.save();
  // Warm glow
  ctx.fillStyle = withAlpha('#ffc077', 0.35);
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 1.25, ry * 1.1, 0, 0, Math.PI * 2);
  ctx.fill();

  // Half-sun dome
  ctx.fillStyle = '#c8513c';
  ctx.beginPath();
  ctx.ellipse(cx, cy + ry * 0.2, rx * 0.68, ry * 0.68, 0, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffc077';
  ctx.beginPath();
  ctx.ellipse(cx, cy + ry * 0.18, rx * 0.44, ry * 0.44, 0, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fill();

  // Horizon stroke
  ctx.strokeStyle = '#9e372f';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx - rx * 0.85, cy + ry * 0.22);
  ctx.lineTo(cx + rx * 0.85, cy + ry * 0.22);
  ctx.stroke();

  // Radiating sun rays
  const rays = 7;
  ctx.strokeStyle = '#9e372f';
  ctx.lineWidth = Math.max(1, rx * 0.12);
  ctx.lineCap = 'round';
  for (let i = 0; i < rays; i++) {
    const angle = Math.PI + ((i + 0.35) / (rays - 0.3)) * Math.PI;
    const r0 = rx * 0.8;
    const r1 = i % 2 === 0 ? rx * 1.18 : rx * 1.02;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r0, cy + ry * 0.18 + Math.sin(angle) * r0 * 0.85);
    ctx.lineTo(cx + Math.cos(angle) * r1, cy + ry * 0.18 + Math.sin(angle) * r1 * 0.85);
    ctx.stroke();
  }
  ctx.restore();
}

function paintChestPrint(
  ctx: CanvasRenderingContext2D,
  rect: PrintRect,
  kind: ChestPrintKind,
  shirtColor: string,
  loafMark?: LoafRecipe | null,
): void {
  if (!rect.visible || kind === 'none' || rect.width <= 2 || rect.height <= 2) return;

  const cx = rect.x + rect.width * 0.5;
  const cy = rect.y + rect.height * 0.5;
  const darkShirt = relativeLuminance(shirtColor) < 0.32;

  ctx.save();
  // Clip strictly inside the bounded chest print rect so graphics never spill outside seams.
  ctx.beginPath();
  ctx.rect(rect.x - 2, rect.y - 2, rect.width + 4, rect.height + 4);
  ctx.clip();

  if (kind === 'sun_emblem') {
    paintSunEmblem(ctx, cx, cy, Math.min(rect.width, rect.height) * 0.38);
  } else if (kind === 'test_sun_text') {
    const sunRadius = Math.max(3.6, Math.min(rect.width * 0.28, rect.height * 0.26));
    paintSunEmblem(ctx, cx, rect.y + rect.height * 0.34, sunRadius);

    // Always draw crisp, upright, non-flipped "SUN" lettering left-to-right.
    const fontSize = clamp(Math.round(Math.min(rect.width * 0.34, rect.height * 0.36)), 7, 11);
    ctx.font = `800 ${fontSize}px ui-sans-serif, system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const textY = rect.y + rect.height * 0.78;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = darkShirt ? '#392c36' : '#fff1d1';
    ctx.strokeText('SUN', cx, textY);
    ctx.fillStyle = darkShirt ? '#fff1d1' : '#8f372d';
    ctx.fillText('SUN', cx, textY);
  } else if (kind === 'loaf_mark') {
    const rx = Math.max(5.5, rect.width * 0.38);
    const ry = Math.max(3.8, rect.height * 0.26);
    if (loafMark) {
      paintBakedLoaf(ctx, loafMark, cx, cy, rx, ry, { baked: true, showFlour: false });
    } else {
      // Fallback tiny golden scored boule icon
      ctx.fillStyle = '#e99748';
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffca78';
      ctx.beginPath();
      ctx.ellipse(cx, cy - ry * 0.22, rx * 0.68, ry * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7a321e';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#fff1d1';
      ctx.lineWidth = 1.0;
      for (const sx of [-rx * 0.32, 0, rx * 0.32]) {
        ctx.beginPath();
        ctx.moveTo(cx + sx - 1.4, cy - ry * 0.35);
        ctx.lineTo(cx + sx + 1.4, cy + ry * 0.3);
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}

function paintPocketPatch(
  ctx: CanvasRenderingContext2D,
  rect: PrintRect,
  kind: PocketPatchKind,
  pocketColor: string,
  drawPocketShell: boolean,
): void {
  if (!rect.visible || rect.width <= 2 || rect.height <= 2) return;
  if (!drawPocketShell && kind === 'none') return;

  const { x, y, width: w, height: h } = rect;
  const r = Math.min(5, w * 0.25);

  ctx.save();
  // Stitched pocket shell
  ctx.beginPath();
  ctx.moveTo(x, y + 1.5);
  ctx.quadraticCurveTo(x + w * 0.5, y - 0.5, x + w, y + 1.5);
  ctx.lineTo(x + w - 0.5, y + h - r);
  ctx.quadraticCurveTo(x + w - 0.5, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x + 0.5, y + h, x + 0.5, y + h - r);
  ctx.closePath();

  const patchFill = tintWarm(pocketColor, 0.16);
  ctx.fillStyle = makeClothGradient(ctx, x, y, x + w, y + h, patchFill);
  ctx.fill();
  ctx.strokeStyle = withAlpha(INK, 0.72);
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Top stitch dashes
  ctx.strokeStyle = withAlpha('#9e5e44', 0.75);
  ctx.lineWidth = 0.85;
  ctx.setLineDash([2, 1.8]);
  ctx.beginPath();
  ctx.moveTo(x + 2, y + 3.2);
  ctx.lineTo(x + w - 2, y + 3.2);
  ctx.stroke();
  ctx.setLineDash([]);

  const cx = x + w * 0.5;
  const cy = y + h * 0.62;
  if (kind === 'rising_sun') {
    paintSunEmblem(ctx, cx, cy, Math.min(w, h) * 0.28);
  } else if (kind === 'sprig') {
    ctx.strokeStyle = '#38615a';
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 1, y + h - 3);
    ctx.quadraticCurveTo(cx, cy, cx + 1.5, y + 5.5);
    ctx.stroke();

    ctx.fillStyle = '#6f744f';
    for (const [lx, ly, rot] of [
      [cx - 2.6, cy + 1.5, -0.6],
      [cx + 2.8, cy - 0.5, 0.6],
      [cx - 1.8, cy - 2.5, -0.45],
    ] as const) {
      ctx.beginPath();
      ctx.ellipse(lx, ly, 2.5, 1.2, rot, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'star') {
    const outerR = Math.min(w, h) * 0.26;
    const innerR = outerR * 0.44;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? outerR : innerR;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffc077';
    ctx.fill();
    ctx.strokeStyle = '#975347';
    ctx.lineWidth = 0.95;
    ctx.stroke();
  }

  ctx.restore();
}

function paintOuterwear(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  wardrobe: WardrobeRecipe,
  facing: Facing,
  seams: TorsoSeams,
  hasPrint: boolean,
): void {
  const color = wardrobe.outerwearColor || '#38615a';
  const style = wardrobe.outerwear;

  if (style === 'none') {
    if (wardrobe.pocketPatch !== 'none' && skel.pocketPatchRect.visible) {
      paintPocketPatch(ctx, skel.pocketPatchRect, wardrobe.pocketPatch, wardrobe.bottomColor, false);
    }
    return;
  }

  if (style === 'waistcoat' || style === 'shawl') {
    paintTailoredOuter(ctx, skel, wardrobe, facing, seams, hasPrint);
    if (wardrobe.pocketPatch !== 'none' && skel.pocketPatchRect.visible) {
      const pocketColor = style === 'shawl' ? wardrobe.bottomColor : color;
      paintPocketPatch(ctx, skel.pocketPatchRect, wardrobe.pocketPatch, pocketColor, false);
    }
    return;
  }

  if (style === 'apron') {
    if (facing === 'back') {
      // Rear linen bow at waist
      ctx.save();
      ctx.fillStyle = makeClothGradient(
        ctx,
        seams.waistLeftX,
        skel.waist.y,
        seams.waistRightX,
        skel.waist.y + 12,
        color,
      );
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(skel.waist.x - 5, skel.waist.y + 2, 5.5, 3, -0.25, 0, Math.PI * 2);
      ctx.ellipse(skel.waist.x + 5, skel.waist.y + 2, 5.5, 3, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    const isSeated = skel.pose === 'seated';
    const bibHalfW = Math.max(9, skel.shoulderHalfW * 0.42);
    const bibCenter = skel.chest.x + seams.frontDir * 4;
    const bibTopY = skel.chest.y + 4;
    const waistY = skel.waist.y + 1;
    const apronLeftX = seams.hipLeftX - 3;
    const apronRightX = seams.hipRightX + 3;
    const skirtHemY = isSeated
      ? Math.min(Math.max(skel.kneeL.y, skel.kneeR.y) + 10, Math.min(skel.footL.y, skel.footR.y) - 16)
      : clamp((skel.kneeL.y + skel.kneeR.y) * 0.5 - 2, skel.pelvis.y + 14, Math.min(skel.footL.y, skel.footR.y) - 18);

    const seatedSpreadL = isSeated ? Math.min(apronLeftX, Math.min(skel.kneeL.x, skel.kneeR.x) - 6) : apronLeftX - 3;
    const seatedSpreadR = isSeated ? Math.max(apronRightX, Math.max(skel.kneeL.x, skel.kneeR.x) + 6) : apronRightX + 3;

    ctx.save();
    // Shoulder straps
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    for (const sx of [bibCenter - bibHalfW * 0.85, bibCenter + bibHalfW * 0.85]) {
      ctx.beginPath();
      ctx.moveTo(sx, bibTopY + 1);
      ctx.lineTo(lerp(sx, skel.neckBase.x, 0.2), skel.chest.y - 4);
      ctx.stroke();
      ctx.strokeStyle = tintWarm(color, 0.08);
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.2;
    }

    // Bib + draped skirt
    ctx.beginPath();
    ctx.moveTo(bibCenter - bibHalfW, bibTopY);
    ctx.quadraticCurveTo(bibCenter, bibTopY + 2, bibCenter + bibHalfW, bibTopY);
    ctx.lineTo(seams.waistRightX + 1, waistY);
    ctx.quadraticCurveTo(
      lerp(seams.waistRightX, seatedSpreadR, 0.6),
      lerp(waistY, skirtHemY, 0.5),
      seatedSpreadR,
      skirtHemY,
    );
    ctx.quadraticCurveTo((seatedSpreadL + seatedSpreadR) * 0.5, skirtHemY + 6, seatedSpreadL, skirtHemY);
    ctx.quadraticCurveTo(
      lerp(seams.waistLeftX, seatedSpreadL, 0.6),
      lerp(waistY, skirtHemY, 0.5),
      seams.waistLeftX - 1,
      waistY,
    );
    ctx.closePath();

    ctx.fillStyle = makeClothGradient(ctx, seatedSpreadL, bibTopY, seatedSpreadR, skirtHemY, color);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.45;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Waist tie band
    ctx.fillStyle = shadeWarm(color, 0.16);
    ctx.beginPath();
    ctx.moveTo(seams.waistLeftX - 1, waistY - 1);
    ctx.quadraticCurveTo(skel.waist.x, waistY + 2, seams.waistRightX + 1, waistY - 1);
    ctx.lineTo(seams.waistRightX + 2, waistY + 4.5);
    ctx.quadraticCurveTo(skel.waist.x, waistY + 7, seams.waistLeftX - 2, waistY + 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = withAlpha(INK, 0.72);
    ctx.lineWidth = 1.05;
    ctx.stroke();
    ctx.restore();

    paintPocketPatch(ctx, skel.pocketPatchRect, wardrobe.pocketPatch, color, true);
    return;
  }

  // Cardigan or Layered Coat
  const isRain = style === 'raincoat';
  const isCoat = style === 'layered_coat' || isRain;
  const hemY = isRain
    ? Math.min(skel.pelvis.y + Math.min(54, skel.upperLegLen * 0.92), Math.min(skel.footL.y, skel.footR.y) - 14)
    : isCoat
    ? skel.pelvis.y + Math.min(44, skel.upperLegLen * 0.68)
    : skel.pelvis.y + 8;
  const ease = isCoat ? 3.5 : 2.2;
  const flare = isRain ? 12 : isCoat ? 6 : 2;
  const closedFront = isCoat && !wardrobe.outerwearOpen;

  if (facing === 'back' || closedFront) {
    // Full solid back OR full closed front panel completely covering shirt & chest print
    ctx.save();
    traceTorsoHull(ctx, skel, seams, hemY, ease, flare);
    ctx.fillStyle = makeClothGradient(
      ctx,
      seams.shoulderLeftX,
      skel.chest.y,
      seams.shoulderRightX,
      hemY,
      color,
    );
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.lineJoin = 'round';
    ctx.stroke();

    if (isRain) {
      paintTailoredOuter(ctx, skel, wardrobe, facing, seams, hasPrint, hemY);
    } else if (facing !== 'back') {
      // Closed coat lapels, center placket, and buttons
      const cx = skel.chest.x + seams.frontDir * 3;
      const collarY = skel.chest.y - 2;
      ctx.fillStyle = tintWarm(color, 0.14);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.25;
      for (const dir of [-1, 1] as const) {
        ctx.beginPath();
        ctx.moveTo(cx, collarY + 9);
        ctx.lineTo(cx + dir * 10, collarY - 1);
        ctx.lineTo(cx + dir * 13, collarY + 7);
        ctx.lineTo(cx, collarY + 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Center buttoned placket
      ctx.strokeStyle = withAlpha(INK, 0.72);
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(cx, collarY + 12);
      ctx.lineTo(cx + seams.frontDir * 1.5, hemY - 2);
      ctx.stroke();

      for (let i = 0; i < 4; i++) {
        const by = lerp(collarY + 18, hemY - 12, i / 3);
        ctx.fillStyle = shadeWarm(color, 0.55);
        ctx.beginPath();
        ctx.arc(cx + 2.5, by, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (isCoat) {
      // Coat back waist belt strap
      ctx.fillStyle = shadeWarm(color, 0.2);
      ctx.fillRect(seams.waistLeftX - 1, skel.waist.y, seams.waistRightX - seams.waistLeftX + 2, 5);
      ctx.strokeStyle = withAlpha(INK, 0.7);
      ctx.lineWidth = 1.05;
      ctx.strokeRect(seams.waistLeftX - 1, skel.waist.y, seams.waistRightX - seams.waistLeftX + 2, 5);
    }
    ctx.restore();

    if (wardrobe.pocketPatch !== 'none' && skel.pocketPatchRect.visible) {
      paintPocketPatch(ctx, skel.pocketPatchRect, wardrobe.pocketPatch, color, false);
    }
    return;
  }

  // Open cardigan or open layered coat: left & right front lapels overlapping outer edges of shirt
  // while leaving the bounded chestPrintRect clearly readable between the lapels when a print is set.
  const pr = skel.chestPrintRect;
  const minOpenHalf = hasPrint ? pr.width * 0.54 + 2 : 6;
  const centerX = hasPrint ? pr.x + pr.width * 0.5 : skel.chest.x + seams.frontDir * 4;
  const gapLeftX = hasPrint
    ? Math.max(seams.waistLeftX + 4, Math.min(centerX - minOpenHalf, pr.x - 1.5))
    : Math.max(seams.waistLeftX + 5, centerX - minOpenHalf);
  const gapRightX = hasPrint
    ? Math.min(seams.waistRightX - 4, Math.max(centerX + minOpenHalf, pr.x + pr.width + 1.5))
    : Math.min(seams.waistRightX - 5, centerX + minOpenHalf);

  const topY = skel.chest.y - 4;
  const shoulderY = skel.chest.y - 2;
  const neckW = Math.max(6, skel.headRx * 0.38);

  const panels: ReadonlyArray<{
    side: -1 | 1;
    shX: number;
    waistX: number;
    hipX: number;
    innerX: number;
    neckX: number;
  }> = [
    {
      side: -1,
      shX: seams.shoulderLeftX - ease,
      waistX: seams.waistLeftX - ease,
      hipX: seams.hipLeftX - ease - flare,
      innerX: gapLeftX,
      neckX: skel.neckBase.x - neckW,
    },
    {
      side: 1,
      shX: seams.shoulderRightX + ease,
      waistX: seams.waistRightX + ease,
      hipX: seams.hipRightX + ease + flare,
      innerX: gapRightX,
      neckX: skel.neckBase.x + neckW,
    },
  ];

  ctx.save();
  for (const p of panels) {
    // Ensure panel always has positive thickness on narrow 3/4 far side
    const innerChestX = p.side < 0 ? Math.min(p.innerX, p.shX + 6) : Math.max(p.innerX, p.shX - 6);
    const innerWaistX = p.side < 0 ? Math.min(p.innerX, p.waistX + 5) : Math.max(p.innerX, p.waistX - 5);
    const innerHemX = p.side < 0 ? Math.min(p.innerX - 1, p.hipX + 6) : Math.max(p.innerX + 1, p.hipX - 6);

    ctx.beginPath();
    ctx.moveTo(p.neckX, topY);
    ctx.quadraticCurveTo(lerp(p.neckX, p.shX, 0.5), topY - 1, p.shX, shoulderY + 3);
    ctx.bezierCurveTo(
      p.shX + p.side,
      lerp(shoulderY, skel.waist.y, 0.45),
      p.waistX + p.side,
      lerp(shoulderY, skel.waist.y, 0.75),
      p.waistX,
      skel.waist.y,
    );
    ctx.bezierCurveTo(
      lerp(p.waistX, p.hipX, 0.5),
      lerp(skel.waist.y, hemY, 0.45),
      p.hipX + p.side,
      lerp(skel.waist.y, hemY, 0.8),
      p.hipX,
      hemY,
    );
    ctx.lineTo(innerHemX, hemY + 2);
    ctx.quadraticCurveTo(innerWaistX, lerp(skel.waist.y, hemY, 0.4), innerWaistX, skel.waist.y);
    ctx.quadraticCurveTo(innerChestX, lerp(topY, skel.waist.y, 0.5), p.neckX, topY);
    ctx.closePath();

    ctx.fillStyle = makeClothGradient(
      ctx,
      Math.min(p.hipX, innerHemX),
      topY,
      Math.max(p.hipX, innerHemX),
      hemY,
      color,
    );
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Inner placket / folded lapel accent
    ctx.strokeStyle = tintWarm(color, 0.28);
    ctx.lineWidth = isCoat ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(p.neckX - p.side * 1.5, topY + 2);
    ctx.lineTo(innerWaistX - p.side * 1.5, skel.waist.y);
    ctx.lineTo(innerHemX - p.side * 1.5, hemY + 1);
    ctx.stroke();

    if (!isCoat) {
      // Cardigan buttons on right placket
      if (p.side === 1) {
        for (let b = 0; b < 3; b++) {
          const by = lerp(skel.chest.y + 12, hemY - 6, b / 2);
          ctx.fillStyle = shadeWarm(color, 0.5);
          ctx.beginPath();
          ctx.arc(lerp(innerChestX, innerHemX, b / 2) + 3, by, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  ctx.restore();
  if (isRain) paintTailoredOuter(ctx, skel, wardrobe, facing, seams, hasPrint, hemY);

  if (wardrobe.pocketPatch !== 'none' && skel.pocketPatchRect.visible) {
    paintPocketPatch(ctx, skel.pocketPatchRect, wardrobe.pocketPatch, color, false);
  }
}

/**
 * Paints rear coat/cardigan silhouette and inner back lining behind the torso.
 */
export function paintWardrobeBack(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  wardrobe: WardrobeRecipe,
  facing: Facing,
): void {
  const isRain = wardrobe.outerwear === 'raincoat';
  if (isRain) paintHoodBack(ctx, skel, wardrobe.outerwearColor);
  else if (wardrobe.top === 'hoodie' && worn(wardrobe) === 'none') paintHoodBack(ctx, skel, wardrobe.topColor);
  if (!isRain && wardrobe.outerwear !== 'cardigan' && wardrobe.outerwear !== 'layered_coat') return;

  const isCoat = isRain || wardrobe.outerwear === 'layered_coat';
  const color = wardrobe.outerwearColor || '#38615a';
  const seams = resolveTorsoSeams(skel, facing);
  const hemY = isRain
    ? Math.min(skel.pelvis.y + Math.min(56, skel.upperLegLen * 0.94), Math.min(skel.footL.y, skel.footR.y) - 12)
    : isCoat
    ? skel.pelvis.y + Math.min(46, skel.upperLegLen * 0.7)
    : skel.pelvis.y + 10;
  const ease = isCoat ? 4.5 : 3.2;
  const flare = isRain ? 13.5 : isCoat ? 7.5 : 3;

  ctx.save();
  traceTorsoHull(ctx, skel, seams, hemY, ease, flare);
  const backFill = facing === 'back' ? shadeWarm(color, 0.14) : shadeWarm(color, 0.42);
  ctx.fillStyle = backFill;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Rear collar band peeking behind neckBase
  ctx.fillStyle = shadeWarm(color, 0.25);
  ctx.beginPath();
  ctx.ellipse(skel.neckBase.x, skel.chest.y - 4, Math.max(8, skel.headRx * 0.46), 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = withAlpha(INK, 0.8);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

/**
 * Paints shoes, socks, bottoms, fitted top, bounded chest print, outerwear, and pocket patch.
 */
export function paintWardrobeFront(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  saved: WardrobeRecipe,
  facing: Facing,
  options?: PaintWardrobeOptions,
): void {
  const wardrobe = dressed(saved);
  const hasPrint = printed(skel, wardrobe, options?.wearableArt);
  const seams = resolveTorsoSeams(skel, facing);

  // 1. Shoes + socks anchored strictly at footL/footR (far before near)
  const sideL = resolveSideCoord('left', facing);
  const sideR = resolveSideCoord('right', facing);
  const shoeOrder: readonly ('left' | 'right')[] =
    sideL.depth === 'far'
      ? ['left', 'right']
      : sideR.depth === 'far'
        ? ['right', 'left']
        : skel.footL.y <= skel.footR.y
          ? ['left', 'right']
          : ['right', 'left'];

  for (const side of shoeOrder) {
    paintShoeAndSock(ctx, skel, wardrobe, facing, side);
  }

  // 2. Bottoms overlapping sock/shoe tops
  paintBottoms(ctx, skel, wardrobe, facing, seams);

  // 3. Fitted top
  const onePiece = worn(wardrobe) !== 'none';
  ctx.save();
  if (onePiece) {
    // Join at the waist. The hip contour already belongs to the skirt or legs.
    ctx.beginPath();
    ctx.rect(-60, -60, 360, skel.waist.y + 63);
    ctx.clip();
  }
  paintTop(ctx, skel, wardrobe, facing, seams);
  ctx.restore();
  paintOnePieceTrim(ctx, skel, wardrobe, facing, seams);

  // 4. Paint the apron bib before placing its print. A closed coat still covers it.
  paintOuterwear(ctx, skel, wardrobe, facing, seams, hasPrint);
  paintCarried(ctx, skel, wardrobe, facing, seams, hasPrint);

  // 5. Bounded chest print or placed Junk Drawer wearable transfer (hidden on back & closed coat)
  if (skel.chestPrintRect.visible) {
    if (options?.wearableArt) {
      const pr = skel.chestPrintRect;
      ctx.save();
      ctx.beginPath();
      ctx.rect(pr.x, pr.y, pr.width, pr.height);
      ctx.clip();
      ctx.drawImage(options.wearableArt, pr.x, pr.y, pr.width, pr.height);
      ctx.restore();
    } else if (wardrobe.chestPrint !== 'none') {
      paintChestPrint(
        ctx,
        skel.chestPrintRect,
        wardrobe.chestPrint,
        wardrobe.topColor,
        options?.loafMark,
      );
    }
  }
}

function printed(skel: SolvedSkeleton, wardrobe: WardrobeRecipe, art?: CanvasImageSource | null): boolean {
  return skel.chestPrintRect.visible && (!!art || wardrobe.chestPrint !== 'none');
}

/** Call after the neck and face, before hair and beards. */
export function paintCollar(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  wardrobe: WardrobeRecipe,
  facing: Facing,
  wearableArt?: CanvasImageSource | null,
): void {
  paintNeckwear(ctx, skel, wardrobe, facing, resolveTorsoSeams(skel, facing), printed(skel, wardrobe, wearableArt));
}

function paintSingleArm(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  appearance: AppearanceRecipe,
  facing: Facing,
  lightKey: LightKey,
  side: 'left' | 'right',
): void {
  const shoulder = side === 'left' ? skel.shoulderL : skel.shoulderR;
  const elbow = side === 'left' ? skel.elbowL : skel.elbowR;
  const hand = side === 'left' ? skel.handL : skel.handR;
  const sideInfo = resolveSideCoord(side, facing);
  const farScale = sideInfo.depth === 'far' ? 0.88 : 1;
  const armScale = clamp(skel.shoulderHalfW / 30, 0.72, 1.35) * farScale * skel.limbScale;
  const handScale = armScale * skel.handScale;

  const skin = resolveSkinPalette(appearance.face.skinDepth, appearance.face.undertone, lightKey);
  const wardrobe = appearance.wardrobe;
  const hasOuterSleeve = ['cardigan', 'layered_coat', 'raincoat'].includes(wardrobe.outerwear);
  const bare = !hasOuterSleeve && worn(wardrobe) === 'sundress';
  const sleeveColor = hasOuterSleeve
    ? wardrobe.outerwearColor || '#38615a'
    : sleeveDye(wardrobe);
  const ringer = !hasOuterSleeve && worn(wardrobe) === 'none' && ['polo', 'henley', 'blouse'].includes(wardrobe.top);
  const cuffColor = ringer ? wardrobe.accentColor || '#975347' : tintWarm(sleeveColor, 0.14);

  const foreDir = normalizeVec(hand.x - elbow.x, hand.y - elbow.y, 0, 1);
  const foreN: Vec2 = { x: -foreDir.y, y: foreDir.x };
  const upDir = normalizeVec(elbow.x - shoulder.x, elbow.y - shoulder.y, 0, 1);
  const upN: Vec2 = { x: -upDir.y, y: upDir.x };

  // 1. Continuous tapered forearm -> wrist -> palm -> fingertip capsule (zero wrist seam!)
  const forearmRoot: Vec2 = {
    x: elbow.x - foreDir.x * 3 * armScale,
    y: elbow.y - foreDir.y * 3 * armScale,
  };
  const wrist = {
    x: lerp(elbow.x, hand.x, 0.74),
    y: lerp(elbow.y, hand.y, 0.74),
  };
  const rElbow = 5.4 * armScale;
  const rWrist = 3.5 * armScale;
  const rPalm = 5.3 * handScale;
  const tipReach = 4.8 * handScale;
  const tipPoint: Vec2 = {
    x: hand.x + foreDir.x * tipReach,
    y: hand.y + foreDir.y * tipReach,
  };

  // Orient thumb toward inner body midline
  const thumbSign = sideInfo.dirX >= 0 ? -1 : 1;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(forearmRoot.x - foreN.x * rElbow, forearmRoot.y - foreN.y * rElbow);
  ctx.quadraticCurveTo(
    lerp(forearmRoot.x, wrist.x, 0.55) - foreN.x * lerp(rElbow, rWrist, 0.55),
    lerp(forearmRoot.y, wrist.y, 0.55) - foreN.y * lerp(rElbow, rWrist, 0.55),
    wrist.x - foreN.x * rWrist,
    wrist.y - foreN.y * rWrist,
  );
  ctx.quadraticCurveTo(
    hand.x - foreN.x * rPalm,
    hand.y - foreN.y * rPalm,
    tipPoint.x - foreN.x * (rPalm * 0.45),
    tipPoint.y - foreN.y * (rPalm * 0.45),
  );
  ctx.quadraticCurveTo(
    tipPoint.x + foreDir.x * (2.2 * armScale),
    tipPoint.y + foreDir.y * (2.2 * armScale),
    tipPoint.x + foreN.x * (rPalm * 0.45),
    tipPoint.y + foreN.y * (rPalm * 0.45),
  );
  ctx.quadraticCurveTo(
    hand.x + foreN.x * rPalm,
    hand.y + foreN.y * rPalm,
    wrist.x + foreN.x * rWrist,
    wrist.y + foreN.y * rWrist,
  );
  ctx.quadraticCurveTo(
    lerp(forearmRoot.x, wrist.x, 0.55) + foreN.x * lerp(rElbow, rWrist, 0.55),
    lerp(forearmRoot.y, wrist.y, 0.55) + foreN.y * lerp(rElbow, rWrist, 0.55),
    forearmRoot.x + foreN.x * rElbow,
    forearmRoot.y + foreN.y * rElbow,
  );
  ctx.closePath();

  const skinGrad = ctx.createLinearGradient(
    elbow.x - foreN.x * rElbow,
    elbow.y - foreN.y * rElbow,
    hand.x + foreN.x * rPalm,
    hand.y + foreN.y * rPalm,
  );
  skinGrad.addColorStop(0, skin.shadow);
  skinGrad.addColorStop(0.45, skin.base);
  skinGrad.addColorStop(0.85, skin.mid);
  skinGrad.addColorStop(1, skin.highlight);
  ctx.fillStyle = skinGrad;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.35;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Gentle curved thumb silhouette & delicate finger crease
  const thumbBase: Vec2 = {
    x: lerp(wrist.x, hand.x, 0.45) + foreN.x * thumbSign * (rPalm * 0.72),
    y: lerp(wrist.y, hand.y, 0.45) + foreN.y * thumbSign * (rPalm * 0.72),
  };
  const thumbTip: Vec2 = {
    x: thumbBase.x + (foreDir.x * 0.7 + foreN.x * thumbSign * 0.65) * 4.2 * armScale,
    y: thumbBase.y + (foreDir.y * 0.7 + foreN.y * thumbSign * 0.65) * 4.2 * armScale,
  };
  ctx.fillStyle = skin.mid;
  ctx.beginPath();
  ctx.moveTo(thumbBase.x - foreDir.x * 1.5, thumbBase.y - foreDir.y * 1.5);
  ctx.quadraticCurveTo(thumbTip.x + foreN.x * thumbSign * 1.8, thumbTip.y, thumbTip.x, thumbTip.y);
  ctx.quadraticCurveTo(
    thumbBase.x + foreDir.x * 2,
    thumbBase.y + foreDir.y * 2,
    thumbBase.x + foreDir.x * 1.2,
    thumbBase.y + foreDir.y * 1.2,
  );
  ctx.fill();
  ctx.strokeStyle = withAlpha(INK, 0.82);
  ctx.lineWidth = 1.05;
  ctx.stroke();

  ctx.strokeStyle = withAlpha(skin.crease, 0.75);
  ctx.lineWidth = 0.9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hand.x + foreDir.x * 0.5, hand.y + foreDir.y * 0.5);
  ctx.lineTo(tipPoint.x - foreDir.x * 0.8, tipPoint.y - foreDir.y * 0.8);
  ctx.stroke();

  // One hand wears it, on the same wrist from every side.
  if (side === 'left') {
    ctx.save();
    ctx.translate(wrist.x, wrist.y);
    ctx.rotate(Math.atan2(foreDir.y, foreDir.x));
    paintWristwear(ctx, wardrobe, rWrist);
    ctx.restore();
  }

  // Soft cast shadow tucked inside cuff opening on the forearm
  ctx.fillStyle = withAlpha(skin.shadow, 0.58);
  ctx.beginPath();
  ctx.ellipse(elbow.x + foreDir.x * 2, elbow.y + foreDir.y * 2, rElbow * 0.95, 2.5, Math.atan2(foreDir.y, foreDir.x) + Math.PI / 2, 0, Math.PI * 2);
  ctx.fill();

  // 2. Organic rounded sleeve tube from shoulder -> elbow
  const rShSleeve = (bare ? 6.2 : 8.1) * armScale;
  const rElSleeve = (bare ? 5.5 : 7.1) * armScale;
  const cuffEnd: Vec2 = {
    x: elbow.x + upDir.x * 2.5 * armScale,
    y: elbow.y + upDir.y * 2.5 * armScale,
  };

  ctx.beginPath();
  ctx.moveTo(shoulder.x - upN.x * rShSleeve, shoulder.y - upN.y * rShSleeve);
  ctx.quadraticCurveTo(
    shoulder.x - upDir.x * (rShSleeve * 0.9),
    shoulder.y - upDir.y * (rShSleeve * 0.9),
    shoulder.x + upN.x * rShSleeve,
    shoulder.y + upN.y * rShSleeve,
  );
  ctx.quadraticCurveTo(
    lerp(shoulder.x, cuffEnd.x, 0.55) + upN.x * lerp(rShSleeve, rElSleeve, 0.5) * 1.06,
    lerp(shoulder.y, cuffEnd.y, 0.55) + upN.y * lerp(rShSleeve, rElSleeve, 0.5) * 1.06,
    cuffEnd.x + upN.x * rElSleeve,
    cuffEnd.y + upN.y * rElSleeve,
  );
  ctx.quadraticCurveTo(
    cuffEnd.x + upDir.x * 2.2,
    cuffEnd.y + upDir.y * 2.2,
    cuffEnd.x - upN.x * rElSleeve,
    cuffEnd.y - upN.y * rElSleeve,
  );
  ctx.quadraticCurveTo(
    lerp(shoulder.x, cuffEnd.x, 0.55) - upN.x * lerp(rShSleeve, rElSleeve, 0.5) * 1.06,
    lerp(shoulder.y, cuffEnd.y, 0.55) - upN.y * lerp(rShSleeve, rElSleeve, 0.5) * 1.06,
    shoulder.x - upN.x * rShSleeve,
    shoulder.y - upN.y * rShSleeve,
  );
  ctx.closePath();

  ctx.fillStyle = makeClothGradient(
    ctx,
    shoulder.x - upN.x * rShSleeve,
    shoulder.y - upN.y * rShSleeve,
    cuffEnd.x + upN.x * rElSleeve,
    cuffEnd.y + upN.y * rElSleeve,
    bare ? skin.base : sleeveColor,
  );
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Shape the roll across the light, with two tapered folds under it.
  const { ink, grain } = tools(ctx);
  ctx.save();
  ctx.clip();
  ctx.translate(elbow.x, elbow.y);
  ctx.rotate(Math.atan2(upDir.y, upDir.x));
  ctx.scale(armScale, armScale);
  if (!hasOuterSleeve && !bare) paintSleeveFabric(ctx, wardrobe);
  const fold = withAlpha(shadeWarm(sleeveColor, 0.78), 0.56);
  const glint = lightKey === 'night' ? '#c3d5ff78' : '#ffca7288';
  if (!bare) ink(fold, 2.5, [-3, 9, -2, 4, -7, 0, -5, -6]);
  if (!bare) ink(fold, 1.6, [-11, -8, -9, -5, -10, -4, -7, -1]);
  ink(glint, 1.4, [-9, 6, -6, 3, -7, 1, -7, -4]);
  grain('M-64 -10H4V10H-64Z', 0.12);
  ctx.restore();

  // Rolled soft cuff band at elbow
  const cuffTop: Vec2 = {
    x: cuffEnd.x - upDir.x * 3.6 * armScale,
    y: cuffEnd.y - upDir.y * 3.6 * armScale,
  };
  ctx.fillStyle = bare ? skin.base : cuffColor;
  ctx.beginPath();
  ctx.moveTo(cuffTop.x - upN.x * (rElSleeve + 0.6), cuffTop.y - upN.y * (rElSleeve + 0.6));
  ctx.quadraticCurveTo(
    cuffTop.x - upDir.x * 1.5,
    cuffTop.y - upDir.y * 1.5,
    cuffTop.x + upN.x * (rElSleeve + 0.6),
    cuffTop.y + upN.y * (rElSleeve + 0.6),
  );
  ctx.lineTo(cuffEnd.x + upN.x * rElSleeve, cuffEnd.y + upN.y * rElSleeve);
  ctx.quadraticCurveTo(
    cuffEnd.x + upDir.x * 1.8,
    cuffEnd.y + upDir.y * 1.8,
    cuffEnd.x - upN.x * rElSleeve,
    cuffEnd.y - upN.y * rElSleeve,
  );
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = withAlpha(INK, 0.85);
  ctx.lineWidth = 1.15;
  if (!bare) ctx.stroke();

  // Sunlit rim stroke along upper sleeve edge
  ctx.strokeStyle = lightKey === 'night' ? '#c8d9fe96' : '#ffcd7bd1';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  const rimSign = upN.x - upN.y >= 0 ? 1 : -1;
  ctx.beginPath();
  ctx.moveTo(shoulder.x + upN.x * rimSign * (rShSleeve - 1.5), shoulder.y + upN.y * rimSign * (rShSleeve - 1.5));
  ctx.lineTo(cuffTop.x + upN.x * rimSign * (rElSleeve - 1.5), cuffTop.y + upN.y * rimSign * (rElSleeve - 1.5));
  ctx.stroke();

  // A dress strap or a shawl falls over the shoulder joint, above the arm.
  if (bare || wardrobe.outerwear === 'shawl') {
    const drape = wardrobe.outerwear === 'shawl';
    const cloth = drape ? wardrobe.outerwearColor : wardrobe.topColor;
    const length = Math.hypot(elbow.x - shoulder.x, elbow.y - shoulder.y) * (drape ? 0.62 : 0.3);
    const wide = (drape ? 9.6 : 8.4) * armScale;
    ctx.translate(shoulder.x, shoulder.y);
    ctx.rotate(Math.atan2(upDir.y, upDir.x));
    if (drape) {
      for (let y = -wide + 1.5; y < wide; y += 3.4) {
        ink(INK, 2.4, [length - 1, y, length + 2, y, length + 4, y + 0.6, length + 7, y]);
        ink(wardrobe.accentColor || '#975347', 1.3, [length - 1, y, length + 2, y, length + 4, y + 0.6, length + 6.4, y]);
      }
    }
    const r = wide.toFixed(2);
    panel(ctx, `M0 -${r} Q${-wide * 0.9} 0 0 ${r} Q${length * 0.6} ${wide * 1.15} ${length} ${r} Q${length + 2.5} 0 ${length} -${r} Q${length * 0.6} ${-wide * 1.15} 0 -${r}Z`,
      makeClothGradient(ctx, 0, wide, length, -wide, cloth), 1.45);
    ink(withAlpha(shadeWarm(cloth, 0.6), 0.55), 1.8, [0, -wide * 0.4, length * 0.3, -wide * 0.3, length * 0.7, -wide * 0.4, length - 1, -wide * 0.2]);
  }

  ctx.restore();
}

/**
 * Paints rounded sleeves from shoulder -> elbow and continuous forearm/wrist/hand capsules
 * from elbow -> hand, respecting `sideFilter` depth layering on 3/4 turns.
 */
export function paintSleevesAndHands(
  ctx: CanvasRenderingContext2D,
  skel: SolvedSkeleton,
  appearance: AppearanceRecipe,
  facing: Facing,
  lightKey: LightKey = 'afternoon',
  sideFilter: 'far' | 'near' | 'all' = 'all',
): void {
  const sideL = resolveSideCoord('left', facing);
  const sideR = resolveSideCoord('right', facing);

  const orderedSides: readonly ('left' | 'right')[] =
    sideL.depth === 'far'
      ? ['left', 'right']
      : sideR.depth === 'far'
        ? ['right', 'left']
        : ['left', 'right'];

  for (const side of orderedSides) {
    const info = side === 'left' ? sideL : sideR;
    if (sideFilter === 'far' && info.depth !== 'far') continue;
    if (sideFilter === 'near' && info.depth === 'far') continue;
    paintSingleArm(ctx, skel, appearance, facing, lightKey, side);
  }
}
