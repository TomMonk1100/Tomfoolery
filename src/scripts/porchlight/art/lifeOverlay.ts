import { mulberry32 } from '../../lander/rng';
import { STUDY } from '../composition';
import { withAlpha, type LightState } from '../lighting';
import { PET_COAT_HEX, type PetCoat, type PetState, type PotSpecies, type SavedBloomDesign } from '../sim/life';
import type { HomeShellId } from '../sim/types';
import { palette, tools, type Cubic } from './materials';
import { shapes } from './shapes';

const INK = palette.ink;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clamp01(v: number): number {
  return clamp(v, 0, 1);
}

function parseHex(hex: string): { r: number; g: number; b: number; a: number } {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.slice(0, 6), 16);
  const a = clean.length === 8 ? parseInt(clean.slice(6, 8), 16) / 255 : 1;
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a };
}

function mixHex(a: string, b: string, t: number): string {
  const w = clamp01(t);
  if (w <= 0) return a.slice(0, 7);
  if (w >= 1) return b.slice(0, 7);
  const ca = parseHex(a);
  const cb = parseHex(b);
  const ch = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
  return `#${ch(ca.r + (cb.r - ca.r) * w)}${ch(ca.g + (cb.g - ca.g) * w)}${ch(ca.b + (cb.b - ca.b) * w)}`;
}

/** Applies gentle warm dusk/dawn tinting and night-safe dimming without crushing silhouettes. */
function adaptColor(hex: string, light: LightState, nightMix = 0.45, warmMix = 0.14): string {
  const { a } = parseHex(hex);
  let color = hex.slice(0, 7);
  const warmWeight = Math.max(light.dawnWeight, light.duskWeight);
  if (warmWeight > 0.04 && warmMix > 0) {
    color = mixHex(color, light.sunEdge, warmWeight * warmMix);
  }
  const nightAmt = light.key === 'night' ? Math.max(0.75, light.nightWeight) : light.nightWeight;
  if (nightAmt > 0.04 && nightMix > 0) {
    color = mixHex(color, '#2e3652', nightAmt * nightMix);
  }
  return a >= 0.999 ? color : withAlpha(color, a);
}

function rotPt(x: number, y: number, px: number, py: number, angle: number): readonly [number, number] {
  if (angle === 0) return [x, y];
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dx = x - px;
  const dy = y - py;
  return [px + dx * c - dy * s, py + dx * s + dy * c];
}

function rotPolyQ(
  pts: readonly [
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
  ],
  px: number,
  py: number,
  angle: number,
): string {
  const [p0, c1, p1, c2, p2] = pts.map(([x, y]) => rotPt(x, y, px, py, angle));
  return `M${p0[0]} ${p0[1]}Q${c1[0]} ${c1[1]} ${p1[0]} ${p1[1]}Q${c2[0]} ${c2[1]} ${p2[0]} ${p2[1]}Z`;
}

function rotCubic(c: Cubic, px: number, py: number, angle: number): Cubic {
  if (angle === 0) return c;
  const p0 = rotPt(c[0], c[1], px, py, angle);
  const p1 = rotPt(c[2], c[3], px, py, angle);
  const p2 = rotPt(c[4], c[5], px, py, angle);
  const p3 = rotPt(c[6], c[7], px, py, angle);
  return [p0[0], p0[1], p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]];
}

// ============================================================================
// F03: Windowsill Garden Bouquet in Kitchen Table Pitcher
// ============================================================================

/**
 * Paints a colorful painted bouquet of stems, leaves, and garden blooms rising
 * out of the kitchen table pitcher around `(190, 405)` when a saved bloom is set.
 */
export function paintVaseBloom(
  ctx: CanvasRenderingContext2D,
  bloom: SavedBloomDesign | null,
  light: LightState,
): void {
  if (bloom === null) return;

  const { fill, oval, wash } = shapes(ctx);
  const { ink } = tools(ctx);
  const random = mulberry32(STUDY.seed ^ 903);

  const colors = bloom.colors.length > 0 ? bloom.colors : ['#f29a3a', '#9b7ec2', '#e88b98'];
  const speciesList: readonly PotSpecies[] =
    bloom.species.length > 0 ? bloom.species : ['marigold', 'lavender', 'cosmos'];

  const outline = adaptColor(INK, light, 0.35, 0);
  const stemDark = adaptColor('#365239', light, 0.45);
  const stemLight = adaptColor('#78a65a', light, 0.42);
  const leafDark = adaptColor('#2f4b38', light, 0.48);
  const leafMid = adaptColor('#4f7c4a', light, 0.46);
  const rimDot = adaptColor(palette.paper, light, 0.4, 0.25);

  // Soft greenery leaves tucked cleanly around the pitcher rim (215, 481)
  const rimLeaves: ReadonlyArray<readonly [number, number, number, number]> = [
    [206, 479, -0.78, 1.0],
    [224, 478, 0.65, 0.95],
    [198, 470, -1.08, 0.85],
    [232, 468, 0.92, 0.82],
    [214, 464, -0.18, 0.9],
  ];
  for (const [lx, ly, angle, scale] of rimLeaves) {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    fill(outline, 'M0 0C-9 -12 -6 -28 0 -34C6 -28 9 -12 0 0Z');
    fill(wash(-4, -30, 8, 28, leafMid, leafDark), 'M0 -1C-7 -11 -5 -26 0 -32C5 -26 7 -11 0 -1Z');
    ink(stemLight, 1.1, [0, -2, -1, -12, 0, -22, 0, -29]);
    ctx.restore();
  }

  // Bouquet stem & head anchors clustered around (190, 405) rising from pitcher mouth (215, 481)
  const stemNodes: ReadonlyArray<readonly [x: number, y: number, bend: number, scale: number]> = [
    [154, 434, -14, 0.84],
    [172, 396, -8, 1.02],
    [192, 378, -2, 1.08],
    [214, 390, 6, 0.98],
    [234, 412, 10, 0.9],
    [186, 424, -6, 0.92],
    [206, 432, 4, 0.86],
  ];

  // Draw stems first so petals layer cleanly above
  for (let i = 0; i < stemNodes.length; i++) {
    const [tx, ty, bend] = stemNodes[i];
    const baseX = 215 + (tx - 215) * 0.14;
    const baseY = 481;
    const midX = (baseX + tx) * 0.5 + bend;
    const midY = (baseY + ty) * 0.52;
    ink(outline, 3.6, [baseX, baseY, baseX + bend * 0.25, baseY - 22, midX, midY, tx, ty]);
    ink(stemDark, 2.3, [baseX, baseY, baseX + bend * 0.25, baseY - 22, midX, midY, tx, ty]);
    ink(stemLight, 1.15, [baseX - 0.8, baseY, baseX + bend * 0.25 - 0.8, baseY - 22, midX - 0.8, midY, tx - 0.8, ty]);

    // Small stem leaf midway up
    if (i % 2 === 0) {
      ctx.save();
      ctx.translate(midX, midY + 4);
      ctx.rotate(bend < 0 ? -0.85 : 0.85);
      fill(outline, 'M0 0C-6 -7 -4 -18 0 -22C4 -18 6 -7 0 0Z');
      fill(leafMid, 'M0 -1C-4.5 -7 -3 -16 0 -20C3 -16 4.5 -7 0 -1Z');
      ctx.restore();
    }
  }

  // Draw blooms in bloom.colors with ink outlines & warm rim dots
  for (let i = 0; i < stemNodes.length; i++) {
    const [bx, by, , scale] = stemNodes[i];
    const rawHex = colors[i % colors.length];
    const petalBase = adaptColor(rawHex, light, 0.42);
    const petalShade = mixHex(petalBase, '#2d1c29', 0.34);
    const petalHi = mixHex(petalBase, '#fff1d1', 0.42);
    const sp = speciesList[i % speciesList.length];

    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(scale, scale);

    if (sp === 'lavender') {
      // Tapered lavender spike of tiny clustered florets
      ctx.rotate((bx - 195) * 0.008);
      for (let k = 0; k < 7; k++) {
        const fy = 12 - k * 4.8;
        const spread = (1 - k / 8) * 5.2 + 1.5;
        for (const side of [-1, 1]) {
          const fx = side * spread * 0.65;
          oval(outline, fx, fy, 4.1, 3.1, side * 0.35);
          oval(k < 4 ? petalBase : petalHi, fx, fy, 2.9, 2.0, side * 0.35);
        }
        oval(outline, 0, fy - 1.5, 3.6, 2.9);
        oval(petalHi, 0, fy - 1.5, 2.4, 1.9);
      }
      oval(rimDot, -1.5, -15, 1.2, 1.0);
      oval(rimDot, 2.2, -3, 1.0, 0.9);
    } else if (sp === 'marigold') {
      // Ruffled layered marigold head
      ctx.rotate((random() - 0.5) * 0.3);
      for (let j = 0; j < 8; j++) {
        ctx.save();
        ctx.rotate((j * Math.PI) / 4);
        fill(outline, 'M0 0C-7 -7 -4 -17 0 -18C4 -17 7 -7 0 0Z');
        fill(wash(0, -2, 0, -16, petalShade, petalBase, petalHi), 'M0 -1C-5.5 -7 -3 -15 0 -16C3 -15 5.5 -7 0 -1Z');
        ctx.restore();
      }
      for (let j = 0; j < 6; j++) {
        ctx.save();
        ctx.rotate((j * Math.PI) / 3 + 0.28);
        fill(outline, 'M0 0C-5 -5 -3 -12 0 -13C3 -12 5 -5 0 0Z');
        fill(petalHi, 'M0 -1C-3.8 -5 -2 -10.5 0 -11.5C2 -10.5 3.8 -5 0 -1Z');
        ctx.restore();
      }
      oval(outline, 0, 0, 5.4, 4.8);
      oval(adaptColor('#773926', light, 0.4), 0, 0, 4.1, 3.6);
      oval(rimDot, -1.4, -1.3, 1.5, 1.1);
      oval(rimDot, 5.5, -9, 1.3, 1.1);
    } else {
      // Cosmos / wild garden blossom (and crisp floret fallback for herbs)
      const count = 6;
      ctx.rotate((bx - 190) * 0.01);
      for (let j = 0; j < count; j++) {
        ctx.save();
        ctx.rotate((j * Math.PI * 2) / count);
        fill(outline, 'M0 0C-6.5 -7 -5.5 -17 0 -18.5C5.5 -17 6.5 -7 0 0Z');
        fill(
          wash(0, -2, 0, -17, petalShade, petalBase, petalHi),
          'M0 -1C-5 -7 -4.2 -15.5 0 -16.8C4.2 -15.5 5 -7 0 -1Z',
        );
        oval(rimDot, -1.1, -12.8, 1.2, 0.9);
        ctx.restore();
      }
      oval(outline, 0, 0, 5.1, 4.4);
      oval(adaptColor('#f0ad3e', light, 0.42), 0, 0, 3.9, 3.3);
      oval(rimDot, -1.1, -1.1, 1.4, 1.0);
    }

    ctx.restore();
  }
}

// ============================================================================
// F04: Optional Pet Companion (Cat & Dog across all 3 shells & 3 spots)
// ============================================================================

interface CoatPalette {
  base: string;
  mid: string;
  dark: string;
  mark: string;
  rim: string;
  cream: string;
  earInner: string;
}

function buildCoatPalette(coat: PetCoat, light: LightState): CoatPalette {
  const rawBase = PET_COAT_HEX[coat];
  const base = adaptColor(rawBase, light, 0.46, 0.14);
  const mid = mixHex(base, adaptColor('#4b2926', light, 0.4), coat === 'tuxedo' ? 0.35 : 0.24);
  const dark = mixHex(base, adaptColor('#291c24', light, 0.4), coat === 'tuxedo' ? 0.55 : 0.46);
  const rim = adaptColor(mixHex(rawBase, '#ffcf74', 0.55), light, 0.48, 0.2);
  const cream = adaptColor('#fff0d2', light, 0.48, 0.16);
  const earInner = adaptColor('#f0a288', light, 0.45, 0.14);

  let mark = mixHex(base, '#3f221c', 0.52);
  if (coat === 'tabby') mark = adaptColor('#7e321a', light, 0.44);
  else if (coat === 'calico') mark = adaptColor('#3c2d35', light, 0.45);
  else if (coat === 'tuxedo') mark = cream;
  else if (coat === 'cream') mark = adaptColor('#c79b6f', light, 0.46);
  else if (coat === 'cinnamon') mark = adaptColor('#5c2d1d', light, 0.45);
  else if (coat === 'spotted') mark = adaptColor('#63473d', light, 0.45);

  return { base, mid, dark, mark, rim, cream, earInner };
}

function spotCoordinates(spot: PetState['favoriteSpot'], shellId: HomeShellId): readonly [number, number] {
  const cabinShift = shellId === 'creekside_cabin' ? 6 : 0;
  if (spot === 'rug') return [1055, 675 + cabinShift];
  if (spot === 'hearth') return [1120, 625 + cabinShift];
  return [1246, 480 + cabinShift];
}

function paintCatCompanion(
  ctx: CanvasRenderingContext2D,
  pet: PetState,
  light: LightState,
  breath: number,
  earLeft: number,
  earRight: number,
): void {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, grain, contact, dryBrush } = tools(ctx);
  const c = buildCoatPalette(pet.coat, light);
  const outline = adaptColor(INK, light, 0.36, 0);
  const collar = adaptColor(pet.collarColor || palette.mesquite, light, 0.42);
  const collarShade = mixHex(collar, '#221720', 0.36);
  const bellGold = adaptColor('#ffd275', light, 0.38);

  const thetaL = -clamp01(earLeft) * 0.14;
  const thetaR = clamp01(earRight) * 0.15;
  const breathScale = 1 + clamp01(breath) * 0.025;

  // Grounding contact shadow beneath cushion/rug spot (scaled around (0,0) center)
  contact(2, 31, 64, 14, 0.03, 0.72);
  contact(-24, 28, 34, 11, 0.06, 0.52);
  fill(
    adaptColor('#2f172680', light, 0.3),
    'M-60 27C-51 40 -10 44 28 43C49 42 62 37 65 31C53 36 28 37 0 37C-29 36 -50 33 -60 27Z',
  );

  // 1. Curled plush body (~110 x 65)
  ctx.save();
  if (breathScale !== 1) {
    ctx.translate(2, 34);
    ctx.scale(1 + clamp01(breath) * 0.008, breathScale);
    ctx.translate(-2, -34);
  }

  const bodyPath =
    'M-60 14C-64 -13 -41 -45 1 -47C33 -48 59 -30 68 -2C71 11 67 27 55 33C36 40 -10 41 -44 34C-56 31 -59 23 -60 14Z';
  const bodyBase = pet.coat === 'calico' ? c.cream : c.base;
  fill(wash(-50, -42, 92, 74, bodyBase, mixHex(bodyBase, c.mid, 0.55), c.dark), bodyPath);

  ctx.save();
  ctx.clip(new Path2D(bodyPath));

  // Underbelly & haunch shadow
  fill(withAlpha(c.dark, 0.52), 'M-62 12C-30 22 32 18 69 2L70 42L-62 42Z');
  fill(withAlpha(c.dark, 0.44), 'M-62 -2Q-44 2 -33 21L-54 30L-64 16Z');

  // Coat-specific patterns
  if (pet.coat === 'tabby' || pet.coat === 'cinnamon') {
    const stripes = [
      'M-50 -14C-44 -7 -37 5 -35 19C-40 20 -44 12 -49 1Z',
      'M-32 -35C-25 -24 -18 -6 -16 17C-21 19 -26 6 -30 -9Z',
      'M-12 -45C-3 -33 4 -13 5 12C0 14 -5 0 -9 -18Z',
      'M7 -45C15 -34 21 -18 22 1C17 3 12 -10 8 -26Z',
      'M24 -41C32 -32 39 -20 41 -6C36 -4 30 -15 26 -27Z',
    ];
    for (const s of stripes) fill(c.mark, s);
  } else if (pet.coat === 'calico') {
    fill(c.base, 'M-52 -24C-34 -42 -4 -44 14 -32C18 -14 0 4 -24 6C-44 6 -56 -8 -52 -24Z');
    fill(c.mark, 'M10 -44C32 -42 54 -28 62 -8C48 4 26 2 14 -14C6 -24 6 -36 10 -44Z');
    fill(c.mark, 'M-56 6C-42 0 -28 8 -24 22C-36 30 -54 26 -58 14Z');
  } else if (pet.coat === 'tuxedo') {
    fill(c.cream, 'M2 10C18 4 42 8 54 20C48 34 18 38 -2 32Z');
  } else if (pet.coat === 'spotted') {
    for (const [sx, sy, rx, ry, ang] of [
      [-34, -14, 9, 6, -0.3],
      [-10, -28, 11, 7, 0.2],
      [18, -24, 10, 6.5, -0.2],
      [38, -8, 8, 5.5, 0.4],
      [-18, 4, 8.5, 5, 0.1],
      [10, 2, 7.5, 4.5, -0.35],
    ] as const) {
      oval(c.mark, sx, sy, rx, ry, ang);
    }
  } else if (pet.coat === 'cream') {
    fill(withAlpha(c.mark, 0.35), 'M-30 -38C-12 -46 18 -44 36 -30C18 -24 -12 -24 -30 -38Z');
  }

  // Warm backlit rim along spine
  fill(
    withAlpha(c.rim, 0.65),
    'M-63 9C-64 -20 -39 -47 3 -48C22 -48 38 -42 47 -34C31 -42 4 -43 -20 -33C-44 -22 -58 -4 -60 14Z',
  );
  dryBrush(610, withAlpha(c.rim, 0.55), -56, -10, 34, 7, -0.78);
  dryBrush(611, withAlpha(c.rim, 0.6), -33, -34, 38, 8, -0.34);
  ctx.restore();

  ink(c.rim, 2.1, [-60, 7, -61, -17, -44, -37, -18, -44]);
  ink(c.rim, 1.9, [-24, -43, -2, -48, 20, -46, 38, -38]);
  grain(bodyPath, 0.14);
  ctx.restore();

  // 2. Curled tail wrapping forward on the left
  const tailPath =
    'M-51 0C-63 10 -64 28 -50 35C-35 41 -12 40 -2 32C3 28 0 20 -8 20C-23 20 -39 20 -45 10C-48 5 -48 -1 -51 0Z';
  const tailColor = pet.coat === 'calico' ? c.mark : c.base;
  fill(wash(-58, 4, 32, 34, tailColor, mixHex(tailColor, c.dark, 0.45)), tailPath);
  ctx.save();
  ctx.clip(new Path2D(tailPath));
  if (pet.coat === 'tabby' || pet.coat === 'cinnamon') {
    for (const ring of [
      'M-61 12C-54 14 -48 16 -45 19C-50 22 -56 20 -63 18Z',
      'M-42 18C-38 25 -38 33 -41 39C-46 38 -47 29 -46 19Z',
      'M-27 19C-23 26 -23 34 -26 40C-31 39 -32 30 -31 19Z',
      'M-12 20C-7 25 -6 32 -10 37C-15 37 -16 29 -16 20Z',
    ]) {
      fill(withAlpha(c.mark, 0.75), ring);
    }
  } else if (pet.coat === 'tuxedo') {
    fill(c.cream, 'M-18 18C-8 19 2 22 2 31C-4 37 -15 38 -20 34Z');
  }
  ink(withAlpha(c.rim, 0.72), 1.9, [-51, 1, -58, 7, -62, 16, -60, 25]);
  ctx.restore();
  grain(tailPath, 0.14);

  // 3. Colored collar band + tiny brass bell under the chin/chest
  ink(outline, 6.2, [10, 14, 24, 21, 42, 23, 56, 17]);
  ink(collar, 4.4, [10, 14, 24, 21, 42, 23, 56, 17]);
  ink(collarShade, 1.4, [12, 16, 25, 23, 42, 25, 54, 19]);
  // Tiny brass bell
  oval(outline, 24, 24.5, 4.3, 4.3);
  oval(bellGold, 24, 24.5, 3.2, 3.2);
  oval('#fff4cf', 22.8, 23.3, 1.1, 0.9);
  ink(outline, 0.9, [21.5, 25.2, 23.5, 25.6, 25.5, 25.6, 26.8, 25.1]);

  // 4. Twin Cream Paws
  const leftPawPath = 'M-7 32C-9 25 0 20 13 21C25 22 31 28 29 35C27 40 -2 41 -7 32Z';
  const rightPawPath = 'M28 33C28 26 36 24 45 26C53 28 55 34 51 38C45 40 30 39 28 33Z';
  fill(wash(-2, 21, 12, 19, c.cream, mixHex(c.cream, '#c99c6d', 0.45)), leftPawPath);
  ink('#8a5942', 1.0, [1, 33, 2, 36, 3, 38, 3, 39]);
  ink('#8a5942', 1.0, [11, 33, 12, 36, 12, 38, 12, 40]);
  ink('#8a5942', 0.95, [20, 32, 21, 35, 21, 37, 21, 38]);
  grain(leftPawPath, 0.12);

  fill(wash(32, 25, 10, 14, mixHex(c.cream, '#dfb486', 0.25), mixHex(c.cream, '#b88558', 0.45)), rightPawPath);
  ink('#82523e', 0.95, [36, 33, 37, 36, 37, 38, 37, 39]);
  ink('#82523e', 0.95, [44, 33, 45, 36, 45, 37, 45, 38]);
  grain(rightPawPath, 0.14);

  // 5. Sleeping Head with twitchable ears
  const lC1 = rotPt(12, -17, 21, -14, thetaL);
  const lC2 = rotPt(16, -25, 21, -14, thetaL);
  const lTip = rotPt(22, -30, 21, -14, thetaL);
  const lC3 = rotPt(26, -28, 21, -14, thetaL);
  const lC4 = rotPt(30, -22, 21, -14, thetaL);

  const rC1 = rotPt(67, -13, 68, -5, thetaR);
  const rC2 = rotPt(76, -13, 68, -5, thetaR);
  const rTip = rotPt(84, -12, 68, -5, thetaR);
  const rC3 = rotPt(81, -4, 68, -5, thetaR);
  const rC4 = rotPt(78, 2, 68, -5, thetaR);

  const headPath =
    `M10 -7C${lC1[0]} ${lC1[1]} ${lC2[0]} ${lC2[1]} ${lTip[0]} ${lTip[1]}` +
    `C${lC3[0]} ${lC3[1]} ${lC4[0]} ${lC4[1]} 32 -16` +
    `C41 -16 50 -14 58 -11` +
    `C${rC1[0]} ${rC1[1]} ${rC2[0]} ${rC2[1]} ${rTip[0]} ${rTip[1]}` +
    `C${rC3[0]} ${rC3[1]} ${rC4[0]} ${rC4[1]} 73 7` +
    `C70 16 68 24 60 28C49 32 29 32 16 26C5 21 1 11 4 1C6 -3 8 -5 10 -7Z`;

  const headBase = pet.coat === 'calico' ? c.cream : c.base;
  fill(wash(8, -20, 56, 48, headBase, mixHex(headBase, c.mid, 0.55), c.dark), headPath);

  ctx.save();
  ctx.clip(new Path2D(headPath));

  if (pet.coat === 'calico') {
    fill(c.base, 'M8 -28C22 -28 36 -18 32 -4C20 2 6 -2 4 -14Z');
    fill(c.mark, 'M52 -20C68 -20 84 -10 78 12C64 16 50 4 52 -20Z');
  } else if (pet.coat === 'tuxedo') {
    fill(c.cream, 'M36 6C26 8 18 14 14 24C26 32 54 32 64 24C60 12 48 6 36 6Z');
  } else if (pet.coat === 'spotted') {
    oval(c.mark, 26, -8, 6.5, 4.5, -0.3);
    oval(c.mark, 58, -4, 7.5, 5, 0.25);
  }

  // Inner ears rotating cleanly
  fill(
    c.earInner,
    rotPolyQ([[16, -9], [19, -17], [22, -23], [25, -17], [27, -11]], 21, -14, thetaL),
  );
  fill(
    c.earInner,
    rotPolyQ([[63, -6], [71, -8], [77, -9], [73, -3], [69, 2]], 68, -5, thetaR),
  );

  // Forehead markings for tabby/cinnamon
  if (pet.coat === 'tabby' || pet.coat === 'cinnamon') {
    const marks: Cubic[] = [
      [38, 0, 37, -5, 38, -10, 39, -14],
      [46, 1, 47, -4, 49, -9, 51, -12],
      [35, -1, 31, -6, 28, -9, 24, -10],
      [50, 2, 55, -2, 59, -4, 64, -3],
    ];
    for (const m of marks) ink(c.mark, 1.7, m);
  }

  // Cream muzzle & chin
  const muzzlePath =
    'M41 9C36 11 27 15 20 19C15 22 17 28 25 30C34 32 47 32 56 29C62 26 62 20 56 17C50 14 45 10 41 9Z';
  fill(wash(26, 11, 14, 21, c.cream, mixHex(c.cream, '#dfb882', 0.4)), muzzlePath);
  ctx.restore();
  grain(headPath, 0.14);

  // Ear tuft highlights
  ink(c.cream, 1.0, rotCubic([15, -10, 18, -13, 21, -14, 24, -13], 21, -14, thetaL * 0.5));
  ink(c.cream, 1.0, rotCubic([62, -6, 66, -7, 69, -6, 72, -4], 68, -5, thetaR * 0.5));

  // Happy peaceful closed eyes
  const eyeInk = pet.coat === 'tuxedo' ? c.cream : outline;
  ink(eyeInk, 1.7, [19, 6, 24, 10, 30, 11, 35, 9]);
  ink(eyeInk, 1.7, [49, 11, 54, 14, 60, 14, 64, 11]);

  // Coral-pink nose & gentle mouth
  fill(adaptColor('#d86c5c', light, 0.38), 'M37.5 16Q41 14.8 44.5 16.3Q44.2 18.8 41 19.8Q37.8 18.6 37.5 16Z');
  ink('#59292c', 1.0, [41, 19.6, 41, 20.5, 40.8, 21.4, 40.8, 22]);
  ink('#59292c', 1.1, [40.8, 21.8, 38.5, 23.4, 36, 23.2, 33.8, 22]);
  ink('#59292c', 1.1, [40.8, 21.8, 43, 23.6, 45.5, 23.8, 47.5, 22.6]);

  // Silhouette & overlap ink seams
  const seams: Array<[number, Cubic]> = [
    [1.6, [32, -16, 41, -16, 50, -14, 58, -11]],
    [1.8, [58, -11, rC1[0], rC1[1], rC2[0], rC2[1], rTip[0], rTip[1]]],
    [1.8, [rTip[0], rTip[1], rC3[0], rC3[1], rC4[0], rC4[1], 73, 7]],
    [1.8, [73, 7, 70, 16, 68, 24, 60, 28]],
    [1.7, [60, 28, 48, 32, 29, 32, 16, 26]],
    [1.5, [16, 26, 6, 21, 2, 12, 4, 2]],
    [1.5, [10, -7, lC1[0], lC1[1], lC2[0], lC2[1], lTip[0], lTip[1]]],
    [1.6, [lTip[0], lTip[1], lC3[0], lC3[1], lC4[0], lC4[1], 32, -16]],
    [1.7, [-51, 1, -47, 11, -34, 20, -10, 20]],
    [1.8, [-59, 26, -50, 37, -20, 40, -2, 32]],
    [1.5, [-7, 32, -2, 40, 22, 40, 29, 34]],
    [1.4, [28, 33, 33, 39, 46, 39, 52, 36]],
  ];
  for (const [w, curve] of seams) ink(outline, w, curve);

  // Delicate whiskers
  const whiskers: Cubic[] = [
    [25, 17, 13, 14, 3, 13, -7, 14],
    [24, 19, 12, 18, 1, 19, -9, 20],
    [57, 15, 67, 12, 76, 9, 84, 6],
    [58, 17, 68, 15, 77, 12, 85, 10],
  ];
  for (const w of whiskers) ink(withAlpha(c.cream, 0.78), 0.75, w);
}

function paintHouseSlipper(ctx: CanvasRenderingContext2D, light: LightState): void {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, contact, grain } = tools(ctx);
  const outline = adaptColor(INK, light, 0.36, 0);
  const felt = adaptColor(palette.brick, light, 0.44);
  const feltLight = mixHex(felt, '#ffc68c', 0.34);
  const feltDark = mixHex(felt, '#2f1a24', 0.38);
  const fleece = adaptColor('#fff0d2', light, 0.46);

  ctx.save();
  ctx.translate(42, 35);
  ctx.rotate(0.12);
  contact(0, 7, 20, 6, 0, 0.65);

  const sole = 'M-18 2C-18 -5 -7 -9 8 -8C18 -7 23 -1 21 5C18 10 -15 11 -18 2Z';
  fill(outline, sole);
  fill(wash(-14, -6, 32, 14, feltLight, felt, feltDark), 'M-16 2C-16 -4 -6 -7 8 -6C16 -5 20 0 18 4C15 8 -13 9 -16 2Z');
  grain(sole, 0.14);

  // Cozy cream fleece collar & opening
  oval(outline, -5, -2.5, 9.5, 5.2, -0.08);
  oval(fleece, -5, -2.5, 8.1, 4.1, -0.08);
  oval(adaptColor('#6b3b36', light, 0.42), -5.5, -2.3, 4.8, 2.3, -0.08);
  ink(fleece, 1.3, [4, -4, 9, -3, 14, -1, 16, 1]);
  ctx.restore();
}

function paintDogCompanion(
  ctx: CanvasRenderingContext2D,
  pet: PetState,
  light: LightState,
  breath: number,
  earLeft: number,
  earRight: number,
): void {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, grain, contact, dryBrush } = tools(ctx);
  const c = buildCoatPalette(pet.coat, light);
  const outline = adaptColor(INK, light, 0.36, 0);
  const collar = adaptColor(pet.collarColor || palette.brick, light, 0.42);
  const collarShade = mixHex(collar, '#221720', 0.36);
  const tagGold = adaptColor('#ffd275', light, 0.38);

  const wagTilt = clamp01(earRight) * 0.18 - 0.05;
  const earLFlap = -clamp01(earLeft) * 0.16;
  const earRFlap = clamp01(earRight) * 0.16;
  const breathScale = 1 + clamp01(breath) * 0.025;

  // Grounding contact shadow (~128 x 72 footprint)
  contact(0, 32, 68, 15, 0.02, 0.74);
  contact(-24, 30, 36, 11, 0.05, 0.52);

  // 1. Cheerful curved tail silhouette on the left haunch
  ctx.save();
  ctx.translate(-52, -4);
  ctx.rotate(wagTilt);
  const tailPath = 'M6 8C-8 4 -18 -8 -14 -20C-11 -26 -3 -24 -2 -16C-2 -8 4 -1 12 2Z';
  fill(outline, tailPath);
  const tailFill = pet.coat === 'calico' ? c.mark : c.base;
  fill(wash(-14, -20, 20, 24, tailFill, c.dark), 'M6 6C-6 2 -15 -8 -12 -18C-10 -22 -5 -20 -4 -14C-4 -7 3 0 10 2Z');
  if (pet.coat === 'tuxedo') oval(c.cream, -9, -17, 3.2, 4.2, -0.3);
  ink(c.rim, 1.5, [-11, -17, -12, -10, -8, -3, -1, 2]);
  ctx.restore();

  // 2. Curled cozy terrier/mutt torso (~128 x 72 overall span)
  ctx.save();
  if (breathScale !== 1) {
    ctx.translate(0, 34);
    ctx.scale(1 + clamp01(breath) * 0.008, breathScale);
    ctx.translate(0, -34);
  }

  const bodyPath =
    'M-60 12C-62 -16 -38 -42 2 -44C34 -45 60 -26 64 2C66 16 58 32 42 35C18 40 -26 40 -48 33C-57 30 -59 22 -60 12Z';
  const bodyBase = pet.coat === 'calico' ? c.cream : c.base;
  fill(outline, bodyPath);
  fill(
    wash(-48, -38, 96, 72, bodyBase, mixHex(bodyBase, c.mid, 0.55), c.dark),
    'M-58 12C-60 -15 -36 -40 2 -42C33 -43 58 -25 62 2C64 15 56 30 41 33C17 38 -25 38 -47 31C-55 28 -57 21 -58 12Z',
  );

  ctx.save();
  ctx.clip(new Path2D(bodyPath));
  fill(withAlpha(c.dark, 0.52), 'M-60 14C-24 22 28 20 65 4L66 40L-60 40Z');

  if (pet.coat === 'tabby' || pet.coat === 'cinnamon') {
    for (const s of [
      'M-44 -16C-36 -8 -30 4 -28 18C-34 19 -39 10 -46 -4Z',
      'M-20 -36C-12 -24 -6 -8 -4 14C-10 15 -16 2 -22 -18Z',
      'M8 -42C16 -30 22 -14 23 6C17 8 11 -6 6 -24Z',
    ]) {
      fill(withAlpha(c.mark, 0.65), s);
    }
  } else if (pet.coat === 'calico') {
    fill(c.base, 'M-52 -24C-32 -42 -4 -42 14 -28C16 -10 -4 6 -26 6C-44 6 -56 -8 -52 -24Z');
    fill(c.mark, 'M18 -40C38 -36 58 -20 60 2C44 10 22 4 14 -14C10 -24 12 -34 18 -40Z');
  } else if (pet.coat === 'tuxedo') {
    fill(c.cream, 'M4 12C20 6 44 10 52 24C46 36 18 38 0 32Z');
  } else if (pet.coat === 'spotted') {
    for (const [sx, sy, rx, ry, ang] of [
      [-34, -14, 10, 6.5, -0.25],
      [-6, -26, 11, 7, 0.2],
      [22, -22, 9.5, 6, -0.3],
      [-16, 4, 8.5, 5, 0.15],
    ] as const) {
      oval(c.mark, sx, sy, rx, ry, ang);
    }
  }

  fill(
    withAlpha(c.rim, 0.62),
    'M-59 8C-60 -19 -36 -43 2 -44C20 -44 35 -39 43 -31C27 -38 3 -39 -19 -30C-41 -20 -54 -4 -57 12Z',
  );
  dryBrush(615, withAlpha(c.rim, 0.5), -44, -26, 36, 7, -0.45);
  ctx.restore();
  grain(bodyPath, 0.16);
  ctx.restore();

  // 3. Cozy front paws tucked under chin
  for (const [px, py, rx, ry, ang] of [
    [-8, 30, 15, 7.5, -0.04],
    [22, 32, 13, 6.8, 0.05],
  ] as const) {
    const pawTone = pet.coat === 'tuxedo' || pet.coat === 'calico' ? c.cream : mixHex(c.base, c.cream, 0.45);
    oval(outline, px, py, rx + 1.5, ry + 1.3, ang);
    oval(wash(px - 8, py - 6, 18, 12, pawTone, c.dark), px, py, rx, ry, ang);
    ink(outline, 1.0, [px - 4, py + 1, px - 3.5, py + 4, px - 3, py + 5.5, px - 3, py + 6.5]);
    ink(outline, 1.0, [px + 4, py + 1, px + 4.5, py + 4, px + 5, py + 5.5, px + 5, py + 6.5]);
  }

  // 4. Collar + round brass tag
  ink(outline, 6.8, [6, 14, 22, 22, 42, 23, 56, 15]);
  ink(collar, 4.8, [6, 14, 22, 22, 42, 23, 56, 15]);
  ink(collarShade, 1.5, [8, 16, 23, 24, 42, 25, 54, 17]);
  oval(outline, 24, 26, 5.1, 5.1);
  oval(tagGold, 24, 26, 3.8, 3.8);
  oval('#fff5d4', 22.8, 24.8, 1.2, 1.0);

  // 5. Charming terrier/mutt head with floppy ears & snout
  const headPath =
    'M6 -6C10 -22 25 -32 42 -30C58 -28 69 -16 68 -1C67 13 58 24 44 26C26 29 11 24 6 12C4 6 4 0 6 -6Z';
  const headBase = pet.coat === 'calico' ? c.cream : c.base;
  fill(outline, headPath);
  fill(
    wash(10, -28, 54, 52, headBase, mixHex(headBase, c.mid, 0.52), c.dark),
    'M8 -6C12 -20 26 -30 42 -28C56 -26 67 -15 66 -1C65 12 56 22 43 24C26 27 13 22 8 11C6 6 6 0 8 -6Z',
  );

  ctx.save();
  ctx.clip(new Path2D(headPath));
  if (pet.coat === 'calico') {
    fill(c.base, 'M4 -24C20 -28 34 -18 30 -2C20 4 6 0 4 -12Z');
    fill(c.mark, 'M46 -26C62 -24 72 -10 66 8C54 12 44 0 46 -26Z');
  } else if (pet.coat === 'tuxedo') {
    fill(c.cream, 'M30 0C22 2 14 10 12 22C24 28 48 28 56 20C54 8 42 0 30 0Z');
  } else if (pet.coat === 'spotted') {
    oval(c.mark, 24, -12, 7.5, 5.5, -0.2);
  }
  ctx.restore();
  grain(headPath, 0.14);

  // Scruffy cream-tan snout protruding warmly toward the front-right
  const snoutPath = 'M22 4C26 -1 38 -2 46 3C52 7 52 17 45 21C37 25 25 24 20 18C17 14 18 8 22 4Z';
  const snoutTone = pet.coat === 'tuxedo' || pet.coat === 'calico' ? c.cream : mixHex(c.base, c.cream, 0.62);
  fill(outline, snoutPath);
  fill(wash(22, 0, 26, 22, c.cream, snoutTone), 'M23 5C27 1 37 0 45 4C50 8 50 16 44 20C36 23 26 22 21 17C19 13 20 8 23 5Z');

  // Glossy dark button dog nose & gentle smile
  oval(outline, 34, 6.5, 6.4, 4.6);
  oval('#251a22', 34, 6.5, 5.4, 3.7);
  oval('#9d8ea0', 32.3, 5.1, 1.8, 0.9, -0.2);
  ink(outline, 1.2, [34, 10.5, 34, 12.5, 34, 14, 34, 15.2]);
  ink(outline, 1.25, [34, 15, 30.5, 17.5, 27.5, 17.2, 25, 15.8]);
  ink(outline, 1.25, [34, 15, 37.5, 17.5, 40.5, 17.2, 43, 15.8]);

  // Peaceful happy curved eyes & soft scruffy brows
  const eyeInk = pet.coat === 'tuxedo' ? c.cream : outline;
  ink(eyeInk, 1.8, [18, -5, 22, -1.5, 27, -1, 30, -3]);
  ink(eyeInk, 1.8, [44, -3, 48, 0.5, 53, 0.5, 56, -2]);
  ink(withAlpha(c.cream, 0.72), 1.4, [18, -10, 22, -12, 27, -12, 30, -10]);
  ink(withAlpha(c.cream, 0.72), 1.4, [44, -9, 48, -11, 52, -10.5, 55, -8.5]);

  // Left & Right floppy dog ears
  const earTone = pet.coat === 'calico' || pet.coat === 'spotted' ? c.mark : mixHex(c.base, c.dark, 0.35);
  ctx.save();
  ctx.translate(11, -14);
  ctx.rotate(earLFlap);
  const leftEar = 'M2 -2C-8 -2 -14 10 -10 22C-7 27 0 24 4 14C6 7 6 0 2 -2Z';
  fill(outline, leftEar);
  fill(wash(-10, 0, 14, 22, earTone, c.dark), 'M1 -1C-7 -1 -12 10 -8.5 20C-6 24 -1 22 3 13C5 7 4 1 1 -1Z');
  ink(c.rim, 1.2, [-3, 1, -8, 6, -9, 13, -7, 18]);
  ctx.restore();

  ctx.save();
  ctx.translate(61, -13);
  ctx.rotate(earRFlap);
  const rightEar = 'M-2 -2C8 -2 14 10 10 22C7 27 0 24 -4 14C-6 7 -6 0 -2 -2Z';
  fill(outline, rightEar);
  fill(wash(-4, 0, 14, 22, earTone, c.dark), 'M-1 -1C7 -1 12 10 8.5 20C6 24 1 22 -3 13C-5 7 -4 1 -1 -1Z');
  ctx.restore();

  // Signature slipper_carrier detail tucked beside/under chin
  if (pet.temperament === 'slipper_carrier') {
    paintHouseSlipper(ctx, light);
  }
}

/**
 * Draws the optional cat or dog companion in its chosen spot across all 3 shells.
 * Returns immediately with zero drawing when `pet.status === 'just_us'`.
 */
export function paintPetCompanion(
  ctx: CanvasRenderingContext2D,
  pet: PetState,
  light: LightState,
  shellId: HomeShellId,
  catBreath = 0,
  earLeft = 0,
  earRight = 0,
): void {
  if (pet.status === 'just_us') return;

  const [cx, cy] = spotCoordinates(pet.favoriteSpot, shellId);
  ctx.save();
  ctx.translate(cx, cy);

  if (pet.species === 'dog') {
    paintDogCompanion(ctx, pet, light, catBreath, earLeft, earRight);
  } else {
    paintCatCompanion(ctx, pet, light, catBreath, earLeft, earRight);
  }

  ctx.restore();
}

// ============================================================================
// F05: Glass Pear Porch Light Pendant & Projected Wall Motif Medallion
// ============================================================================

function paintProjectedMotif(
  ctx: CanvasRenderingContext2D,
  motifId: string | null,
  glowColor: string,
  alpha: number,
): void {
  const { oval } = shapes(ctx);
  const hint = (motifId ?? '').toLowerCase();

  ctx.save();
  ctx.translate(1465, 210);
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = glowColor;
  ctx.fillStyle = glowColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft outer medallion ring
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.ellipse(0, 0, 32, 38, -0.06, 0, Math.PI * 2);
  ctx.stroke();

  if (hint.includes('sun')) {
    // Sunburst rays stencil
    oval(glowColor, 0, 0, 11, 13);
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 16, Math.sin(a) * 19);
      ctx.lineTo(Math.cos(a) * 25, Math.sin(a) * 29);
      ctx.stroke();
    }
  } else if (hint.includes('loaf') || hint.includes('bread')) {
    // Cozy scored loaf silhouette stencil
    ctx.beginPath();
    ctx.ellipse(0, 4, 20, 12, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(20, 11);
    ctx.lineTo(-20, 11);
    ctx.closePath();
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = '#3b242a';
    ctx.lineWidth = 2.0;
    for (const sx of [-9, 0, 9]) {
      ctx.beginPath();
      ctx.moveTo(sx - 3, -4);
      ctx.lineTo(sx + 3, 4);
      ctx.stroke();
    }
  } else if (hint.includes('cat') || hint.includes('cryptid') || hint.includes('nap') || hint.includes('buffer')) {
    // Sleeping cat ear curve & curled crescent stencil
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-14, 4);
    ctx.quadraticCurveTo(-13, -15, -7, -19);
    ctx.quadraticCurveTo(-3, -13, -1, -8);
    ctx.quadraticCurveTo(3, -10, 8, -8);
    ctx.quadraticCurveTo(11, -14, 15, -18);
    ctx.quadraticCurveTo(18, -10, 15, 6);
    ctx.quadraticCurveTo(1, 18, -14, 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-5, 0, 3.2, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(6, 0, 3.2, 0.2, Math.PI - 0.2);
    ctx.stroke();
  } else {
    // Default glass pear & leaf ring stencil
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.bezierCurveTo(6, -10, 14, -2, 13, 10);
    ctx.bezierCurveTo(12, 20, -12, 20, -13, 10);
    ctx.bezierCurveTo(-14, -2, -6, -10, 0, -18);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(1, -18);
    ctx.quadraticCurveTo(11, -24, 15, -15);
    ctx.quadraticCurveTo(7, -13, 1, -18);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draws the unlocked hanging glass pear porch light near `(1445, 92)`.
 * Glows warmly and projects a subtle motif medallion onto `(1465, 210)`
 * during `afternoon`, `dusk`, and `night` (strongest at dusk & night).
 */
export function paintPorchLightGlow(
  ctx: CanvasRenderingContext2D,
  unlocked: boolean,
  motifId: string | null,
  light: LightState,
): void {
  if (!unlocked) return;

  const { fill, oval, wash } = shapes(ctx);
  const { ink } = tools(ctx);

  const isWarmHour =
    light.key === 'afternoon' || light.key === 'dusk' || light.key === 'night';
  const glowStrength =
    light.key === 'night'
      ? 1.0
      : light.key === 'dusk'
        ? 0.86
        : light.key === 'afternoon'
          ? 0.45
          : 0;

  const outline = adaptColor(INK, light, 0.35, 0);
  const brassDark = adaptColor('#73452d', light, 0.38);
  const brassMid = adaptColor('#c68148', light, 0.36);
  const brassHi = adaptColor('#ffd68e', light, 0.3);

  // Soft radial halo behind bulb & warm pool on right plaster wall when lit
  if (isWarmHour && glowStrength > 0) {
    ctx.save();
    const bulbHalo = ctx.createRadialGradient(1445, 96, 4, 1445, 96, 92);
    bulbHalo.addColorStop(0, withAlpha('#ffe6a6', 0.48 * glowStrength));
    bulbHalo.addColorStop(0.35, withAlpha(light.lampColor, 0.28 * glowStrength));
    bulbHalo.addColorStop(1, withAlpha(light.lampColor, 0));
    ctx.fillStyle = bulbHalo;
    ctx.beginPath();
    ctx.arc(1445, 96, 92, 0, Math.PI * 2);
    ctx.fill();

    const wallPool = ctx.createRadialGradient(1465, 210, 6, 1465, 210, 74);
    wallPool.addColorStop(0, withAlpha('#ffd98c', 0.24 * glowStrength));
    wallPool.addColorStop(0.6, withAlpha(light.lampColor, 0.1 * glowStrength));
    wallPool.addColorStop(1, withAlpha(light.lampColor, 0));
    ctx.fillStyle = wallPool;
    ctx.beginPath();
    ctx.arc(1465, 210, 74, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const stencilAlpha = 0.22 + 0.16 * glowStrength; // 0.22–0.38
    paintProjectedMotif(ctx, motifId, '#ffd784', stencilAlpha);
  }

  // Hanging cord from upper-right window lintel down to brass cap at (1445, 76)
  ink(outline, 3.2, [1445, 42, 1445, 54, 1445, 65, 1445, 76]);
  ink(brassDark, 1.7, [1445, 42, 1445, 54, 1445, 65, 1445, 76]);

  // Brass cap
  const capPath = 'M1437 74Q1445 70 1453 74L1455 82Q1445 84 1435 82Z';
  fill(outline, 'M1435.5 73Q1445 68.5 1454.5 73L1456.5 83Q1445 85 1433.5 83Z');
  fill(wash(1436, 72, 18, 10, brassDark, brassMid, brassHi), capPath);
  ink(brassHi, 1.2, [1438, 76, 1442, 74, 1448, 74, 1452, 76]);

  // Glass pear pendant globe centered around (1445, 92)
  const pearPath =
    'M1440 82C1439 87 1434 91 1434 98C1434 105 1439 109 1445 109C1451 109 1456 105 1456 98C1456 91 1451 87 1450 82Z';
  fill(outline, pearPath);

  if (isWarmHour && glowStrength > 0) {
    fill(
      wash(1435, 84, 20, 24, '#fff7d4', '#ffc766', '#e08938'),
      'M1441 83C1440 87.5 1435.5 91.5 1435.5 98C1435.5 103.5 1439.8 107.5 1445 107.5C1450.2 107.5 1454.5 103.5 1454.5 98C1454.5 91.5 1450 87.5 1449 83Z',
    );
    // Warm amber filament loop
    ink('#fff9e2', 1.6, [1443, 86, 1440, 95, 1443, 101, 1445, 96]);
    ink('#fff9e2', 1.6, [1445, 96, 1447, 101, 1450, 95, 1447, 86]);
    oval('#ffffffc8', 1440, 95, 1.8, 3.8, 0.22);
  } else {
    fill(
      wash(1435, 84, 20, 24, '#c4cfd6', '#8d9aa6', '#616d7a'),
      'M1441 83C1440 87.5 1435.5 91.5 1435.5 98C1435.5 103.5 1439.8 107.5 1445 107.5C1450.2 107.5 1454.5 103.5 1454.5 98C1454.5 91.5 1450 87.5 1449 83Z',
    );
    oval('#fff4dcc0', 1440, 95, 1.5, 3.2, 0.22);
  }
}

// ============================================================================
// F06: Fictional Rain (Clipped purely to window panes)
// ============================================================================

const RAIN_PANE = {
  x0: 938,
  y0: 50,
  x1: 1360,
  y1: 366,
} as const;

/**
 * Paints seeded diagonal fictional rain strictly inside the window panes area
 * (`x: 938..1360, y: 50..366`). Returns immediately when `!active`.
 */
export function paintFictionalRain(
  ctx: CanvasRenderingContext2D,
  active: boolean,
  light: LightState,
  rainTime = 0,
  reducedMotion = false,
): void {
  if (!active) return;

  const { oval } = shapes(ctx);
  const { ink } = tools(ctx);
  const random = mulberry32(STUDY.seed ^ 777);

  const w = RAIN_PANE.x1 - RAIN_PANE.x0;
  const h = RAIN_PANE.y1 - RAIN_PANE.y0;

  ctx.save();
  ctx.beginPath();
  ctx.rect(RAIN_PANE.x0, RAIN_PANE.y0, w, h);
  ctx.clip();

  // Subtle cool mist veil over window glass
  const mistBase = light.key === 'night' ? '#4f628a' : '#8ea6c7';
  const mistAlpha = light.key === 'night' ? 0.18 : 0.14;
  const mistGrad = ctx.createLinearGradient(RAIN_PANE.x0, RAIN_PANE.y0, RAIN_PANE.x0, RAIN_PANE.y1);
  mistGrad.addColorStop(0, withAlpha(mistBase, mistAlpha * 0.7));
  mistGrad.addColorStop(0.7, withAlpha(mistBase, mistAlpha));
  mistGrad.addColorStop(1, withAlpha('#c4d3e3', mistAlpha * 1.15));
  ctx.fillStyle = mistGrad;
  ctx.fillRect(RAIN_PANE.x0, RAIN_PANE.y0, w, h);

  const streakColor = light.key === 'night' ? '#a6bce0' : '#dfeaf6';
  const beadHighlight = '#fff4e0';

  if (reducedMotion) {
    // Calm static raindrop beads & soft clinging streaks on the glass
    for (let i = 0; i < 34; i++) {
      const bx = RAIN_PANE.x0 + 14 + random() * (w - 28);
      const by = RAIN_PANE.y0 + 12 + random() * (h - 24);
      const len = 10 + random() * 14;
      const alpha = 0.22 + random() * 0.24;
      ink(withAlpha(streakColor, alpha), 1.35, [bx, by, bx - 1.5, by + len * 0.35, bx - 3, by + len * 0.7, bx - 4, by + len]);
      oval(withAlpha(beadHighlight, alpha * 1.1), bx - 4, by + len + 1.2, 1.3, 1.9, 0.2);
    }
    ctx.restore();
    return;
  }

  // ~42 seeded diagonal falling rain streaks offset by rainTime
  const streakCount = 42;
  for (let i = 0; i < streakCount; i++) {
    const baseX = random() * w;
    const baseY = random() * h;
    const speed = 150 + random() * 130;
    const len = 16 + random() * 20;
    const dx = -len * 0.24;
    const alpha = 0.24 + random() * 0.3;

    const travel = rainTime * speed;
    const py = RAIN_PANE.y0 + (((baseY + travel) % (h + 40)) + (h + 40)) % (h + 40) - 20;
    const px = RAIN_PANE.x0 + (((baseX - travel * 0.24) % w) + w) % w;

    ink(withAlpha(streakColor, alpha), 1.4, [
      px,
      py,
      px + dx * 0.33,
      py + len * 0.33,
      px + dx * 0.67,
      py + len * 0.67,
      px + dx,
      py + len,
    ]);
  }

  // Delicate window-sill bounce drops along bottom pane edge
  for (let i = 0; i < 12; i++) {
    const sx = RAIN_PANE.x0 + 18 + random() * (w - 36);
    const phase = (rainTime * (1.8 + random() * 1.4) + i * 0.37) % 1;
    const lift = Math.sin(phase * Math.PI) * 5.5;
    const spread = phase * 5;
    const sy = RAIN_PANE.y1 - 5 - lift;
    const dropAlpha = (1 - phase) * 0.45;
    oval(withAlpha(streakColor, dropAlpha), sx - spread, sy, 1.3, 1.1);
    oval(withAlpha(beadHighlight, dropAlpha * 0.9), sx + spread, sy + 0.5, 1.1, 1.0);
  }

  ctx.restore();
}
