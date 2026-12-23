import { mulberry32 } from '../../lander/rng';
import { STUDY } from '../composition';
import { withAlpha, type LightState } from '../lighting';
import type { ActivityMode, HomeShellId, TradeId } from '../sim/types';
import { palette, tools } from './materials';
import { shapes } from './shapes';
import { timber } from './timber';

const FLOOR_POLY = 'M0 574L779 458L1600 498V900H0Z';
const FLOOR_VISIBLE_POLY = 'M0 605L779 490L1600 530V900H0Z';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function parseHex(hex: string): { r: number; g: number; b: number; a: number } {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.slice(0, 6), 16);
  const a = clean.length === 8 ? parseInt(clean.slice(6, 8), 16) / 255 : 1;
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a };
}

function mixHex(a: string, b: string, t: number): string {
  const w = clamp(t, 0, 1);
  if (w <= 0) return a.slice(0, 7);
  if (w >= 1) return b.slice(0, 7);
  const ca = parseHex(a);
  const cb = parseHex(b);
  const ch = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
  return `#${ch(ca.r + (cb.r - ca.r) * w)}${ch(ca.g + (cb.g - ca.g) * w)}${ch(ca.b + (cb.b - ca.b) * w)}`;
}

function adaptLight(hex: string, light: LightState, nightMix = 0.5, warmMix = 0.16): string {
  const { a } = parseHex(hex);
  let color = hex.slice(0, 7);
  const warmWeight = Math.max(light.dawnWeight, light.duskWeight);
  if (warmWeight > 0.04 && warmMix > 0) {
    color = mixHex(color, light.sunEdge, warmWeight * warmMix);
  }
  const nightAmt = light.key === 'night' ? Math.max(0.75, light.nightWeight) : light.nightWeight;
  if (nightAmt > 0.04 && nightMix > 0) {
    color = mixHex(color, '#2c3450', nightAmt * nightMix);
  }
  return a >= 0.999 ? color : withAlpha(color, a);
}

/**
 * Shared left-wall art socket at the exact transform used by `room.ts`
 * so Junk Drawer wall art drops cleanly into any home shell.
 */
function paintWallFrame(
  ctx: CanvasRenderingContext2D,
  wallArt: CanvasImageSource | null,
  paintFallback: (ctx: CanvasRenderingContext2D) => void,
  frameTone: string,
  frameHighlight: string,
): void {
  const { fill } = shapes(ctx);
  const { grain } = tools(ctx);
  const board = timber(ctx);

  ctx.save();
  ctx.transform(1, -0.155, 0, 1, 81, 242);
  fill('#21182878', 'M-9 8H109V119H-9Z');
  fill('#2d2029', 'M-2 -2H115V112H-2Z');

  ctx.save();
  ctx.beginPath();
  ctx.rect(4, 6, 105, 98);
  ctx.clip();
  if (wallArt) {
    ctx.fillStyle = '#fff1d1';
    ctx.fillRect(4, 6, 105, 98);
    ctx.drawImage(wallArt, 4, 6, 105, 98);
  } else {
    paintFallback(ctx);
  }
  ctx.restore();

  grain('M4 5H110V105H4Z', 0.22);
  board(10, 1, 10, 110, 10, frameTone, frameHighlight);
  board(113, 1, 113, 110, 10, frameTone, frameHighlight);
  board(0, 1, 113, 1, 10, frameTone, frameHighlight);
  board(0, 100, 113, 100, 10, frameTone, frameHighlight);
  ctx.restore();
}

function paintLoftTwilightArt(ctx: CanvasRenderingContext2D): void {
  const { fill, wash, oval } = shapes(ctx);
  const { ink } = tools(ctx);
  fill(wash(0, 6, 0, 98, '#282c48', '#5c4966', '#b87058'), 'M4 6H109V104H4Z');
  oval('#ffcf8655', 78, 30, 14, 14);
  oval('#ffe6af', 78, 30, 6, 6);
  // Distant brick rooftops & warm lit loft windows
  fill('#2e2334', 'M4 66H32V52H56V62H82V46H109V104H4Z');
  fill('#412c38', 'M4 76L44 70L109 78V104H4Z');
  for (const [wx, wy] of [[14, 72], [22, 72], [38, 60], [46, 60], [64, 68], [88, 56], [96, 56]]) {
    fill('#ffc476c8', `M${wx} ${wy}h4v6h-4Z`);
  }
  ink('#1e182888', 1.4, [4, 76, 36, 72, 74, 74, 109, 78]);
}

function paintCabinCreekArt(ctx: CanvasRenderingContext2D): void {
  const { fill, wash, oval } = shapes(ctx);
  const { ink } = tools(ctx);
  fill(wash(0, 6, 0, 94, '#4c6178', '#989a96', '#e4b378'), 'M4 6H109V104H4Z');
  // Distant pine ridge & creek bank
  fill('#364945', 'M4 60L20 48L36 56L54 44L72 54L91 45L109 57V84H4Z');
  fill('#4d634b', 'M4 68Q42 64 109 74V104H4Z');
  // Winding silver-blue creek
  fill(wash(48, 70, 12, 34, '#7999aa', '#56758c', '#3c5468'), 'M56 70Q46 81 66 89Q79 95 69 104H34Q48 92 38 83Q30 75 51 69Z');
  ink('#d8e6e27a', 1.3, [49, 74, 43, 82, 56, 89, 51, 100]);
  for (const [tx, ty, h] of [[18, 78, 22], [27, 74, 18], [92, 76, 24], [83, 72, 16]]) {
    fill('#283631', `M${tx} ${ty - h}L${tx - 7} ${ty}H${tx + 7}Z`);
  }
  oval('#ffd89a70', 64, 28, 12, 7);
}

interface FloorPalette {
  baseStops: readonly [string, string, string, string];
  plankTintA: string;
  plankTintB: string;
  grainDark: string;
  grainLight: string;
  seamColor: string;
  seamSheen: string;
  bounceWash?: { x: number; y: number; rx: number; ry: number; inner: string; outer: string };
}

function paintFloorboards(ctx: CanvasRenderingContext2D, seedOffset: number, pal: FloorPalette): void {
  const { fill, wash, oval } = shapes(ctx);
  const { grain, ink, dryBrush } = tools(ctx);
  const random = mulberry32(STUDY.seed + seedOffset);

  ctx.save();
  ctx.clip(new Path2D(FLOOR_POLY));
  fill(wash(170, 675, 1420, -200, ...pal.baseStops), FLOOR_POLY);

  for (let x = -1880; x < 1660; x += 80) {
    const back = 1650 + (x - 1650) * 0.46;
    const face = `M${back} 458h36.8L${x + 80} 900h-80Z`;
    if (back < -90 && x < 0) continue;
    fill(random() < 0.5 ? pal.plankTintA : pal.plankTintB, face);

    ctx.save();
    ctx.clip(new Path2D(face));
    const run = Math.hypot(x - back, 442);
    ctx.translate(back + 18.4, 458);
    ctx.rotate(Math.atan2(442, x - back));
    const span = (80 * 442) / run;
    const knot = run * (0.15 + random() * 0.91);
    const center = span * (random() - 0.5) * 0.31;

    for (let j = 0; j < 40; j++) {
      const start = random() * run;
      const h = span * (random() - 0.5) * (0.46 + (0.54 * start) / run);
      dryBrush(
        x * 100 + j + seedOffset,
        j % 3 ? pal.grainDark : pal.grainLight,
        start,
        h,
        24 + random() * 70,
        2.8 + random() * 4,
        random() * 0.06 - 0.03,
      );
    }
    for (const side of [-1, 1]) {
      const h = center + 2 * side;
      for (const d of [0, 2]) {
        const b = h + side * d;
        const tip = b + 7.3 * side;
        ink(d ? pal.grainLight : pal.grainDark, 1.2, [
          knot - 110, b, knot - 36, b + side, knot - 14, tip, knot, tip - side,
        ]);
        ink(d ? pal.grainLight : pal.grainDark, 1.2, [
          knot, tip - side, knot + 20, tip, knot + 17, b, knot + 150, b - side,
        ]);
      }
    }
    oval(pal.grainDark, knot, center, 8, 2.7);
    ctx.restore();

    fill(pal.seamColor, `M${back} 458L${x - 1.3} 900h2.6L${back + 1.4} 458Z`);
    ink(pal.seamSheen, 1.5, [
      back + 2, 458,
      back * 0.7 + x * 0.3 + 2, 606,
      back * 0.25 + x * 0.75 + 3, 795,
      x + 3, 900,
    ]);
    const t = random();
    const join = back + t * (x - back);
    const w = 36.8 + 43.2 * t;
    fill(pal.seamColor, `M${join} ${458 + 442 * t}l${w} ${w * 0.056}v1.7l-${w} -${w * 0.056}Z`);
  }

  if (pal.bounceWash) {
    const b = pal.bounceWash;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(-0.28);
    ctx.scale(b.rx, b.ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, b.inner);
    g.addColorStop(1, b.outer);
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  grain(FLOOR_VISIBLE_POLY, 0.14);
  ctx.restore();
}

function paintWindowRecessShadow(ctx: CanvasRenderingContext2D): void {
  const { fill, wash } = shapes(ctx);
  fill(wash(1402, 0, 150, 0, '#30232e7a', '#30232e00'), 'M1384 52L1480 88L1542 432L1396 413Z');
  fill('#2218285c', 'M891 40H1386L1420 422L897 404L878 378L888 365Z');
}

function paintBrickLoftBackdrop(ctx: CanvasRenderingContext2D, wallArt: CanvasImageSource | null): void {
  const { fill, wash } = shapes(ctx);
  const { grain, ink, dryBrush } = tools(ctx);
  const board = timber(ctx);
  const random = mulberry32(STUDY.seed + 412);

  // 1. Masonry mortar & warm terracotta/sienna base wash with cool dusk corner
  const leftWall = 'M0 0H786V502L0 612Z';
  const rightWall = 'M784 0H1600V540L784 502Z';
  fill(wash(40, 120, 740, 260, '#3a2b34', '#56393b', '#623d3d', '#49363f'), leftWall);
  fill(wash(785, 499, 520, -440, '#4f373c', '#6e453f', '#754840', '#3f343e'), rightWall);

  // 2. Perspective brick courses meeting cleanly at x = 785, y = 499
  const brickTones = ['#8b453b', '#9d5141', '#783a36', '#a75c47', '#6a3534', '#864840'];
  const rows = 23;
  const wallHeight = 499;

  // Left wall bricks: slope interpolates from 0 at ceiling to -0.149 at floor corner (0,574 -> 785,458)
  ctx.save();
  ctx.clip(new Path2D(leftWall));
  for (let row = 0; row < rows; row++) {
    const t0 = row / rows;
    const t1 = (row + 1) / rows;
    const yCorner0 = t0 * wallHeight;
    const yCorner1 = t1 * wallHeight;
    const yLeft0 = t0 * 612;
    const yLeft1 = t1 * 612;
    const stagger = (row % 2) * 34;
    const brickW = 68;

    for (let x = -stagger; x < 786; x += brickW) {
      const x1 = Math.min(785, x + brickW - 4);
      if (x1 <= 0) continue;
      const x0 = Math.max(0, x + 2);
      const u0 = x0 / 785;
      const u1 = x1 / 785;
      const top0 = yLeft0 + (yCorner0 - yLeft0) * u0;
      const top1 = yLeft0 + (yCorner0 - yLeft0) * u1;
      const bot0 = yLeft1 + (yCorner1 - yLeft1) * u0;
      const bot1 = yLeft1 + (yCorner1 - yLeft1) * u1;

      const tone = brickTones[Math.floor(random() * brickTones.length)];
      const path = `M${x0} ${top0 + 2}L${x1} ${top1 + 2}L${x1} ${bot1 - 1.5}L${x0} ${bot0 - 1.5}Z`;
      fill(tone, path);
      ink('#d98f6224', 1.2, [x0 + 2, top0 + 3, x0 + (x1 - x0) * 0.4, top0 + 3, x1 - 4, top1 + 3, x1 - 2, top1 + 3]);
      ink('#2a1d263e', 1.3, [x0 + 2, bot0 - 2, x0 + (x1 - x0) * 0.5, bot0 - 2, x1 - 3, bot1 - 2, x1 - 1, bot1 - 2]);
      if (random() < 0.18) {
        // Soft aged plaster fleck over worn brick
        fill('#9c867c2e', `M${x0 + 6} ${top0 + 6}l18 -2l8 9l-22 3Z`);
      }
    }
    ink('#31252d6a', 2.2, [0, yLeft1, 260, yLeft1 + (yCorner1 - yLeft1) * 0.33, 530, yLeft1 + (yCorner1 - yLeft1) * 0.67, 785, yCorner1]);
  }
  // Soft plaster aging & cool dusk corner wash on left wall
  fill(wash(590, 0, 195, 0, '#362d4200', '#2b243972'), leftWall);
  for (let i = 0; i < 48; i++) {
    const px = random() * 760;
    const py = random() * 520;
    if (px > 70 && px < 220 && py > 200 && py < 370) continue;
    dryBrush(700 + i, i % 2 ? '#e4b38b16' : '#31253624', px, py, 22 + random() * 44, 9, -0.15);
  }
  ctx.restore();

  // Right wall bricks: slope interpolates from 0 at ceiling to +0.049 at corner (785,499 -> 1600,539)
  ctx.save();
  ctx.clip(new Path2D(rightWall));
  for (let row = 0; row < rows; row++) {
    const t0 = row / rows;
    const t1 = (row + 1) / rows;
    const yCorner0 = t0 * wallHeight;
    const yCorner1 = t1 * wallHeight;
    const yRight0 = t0 * 540;
    const yRight1 = t1 * 540;
    const stagger = (row % 2) * 35;
    const brickW = 70;

    for (let x = 785 - stagger; x < 1600; x += brickW) {
      const x1 = Math.min(1600, x + brickW - 4);
      const x0 = Math.max(785, x + 2);
      if (x1 <= x0) continue;
      // Skip hidden window cavity for crispness and speed
      if (x0 > 915 && x1 < 1370 && yCorner0 > 50 && yCorner1 < 370) continue;
      const u0 = (x0 - 785) / 815;
      const u1 = (x1 - 785) / 815;
      const top0 = yCorner0 + (yRight0 - yCorner0) * u0;
      const top1 = yCorner0 + (yRight0 - yCorner0) * u1;
      const bot0 = yCorner1 + (yRight1 - yCorner1) * u0;
      const bot1 = yCorner1 + (yRight1 - yCorner1) * u1;

      const tone = brickTones[Math.floor(random() * brickTones.length)];
      const path = `M${x0} ${top0 + 2}L${x1} ${top1 + 2}L${x1} ${bot1 - 1.5}L${x0} ${bot0 - 1.5}Z`;
      fill(tone, path);
      ink('#e3976822', 1.2, [x0 + 2, top0 + 3, x0 + (x1 - x0) * 0.45, top0 + 3, x1 - 4, top1 + 3, x1 - 2, top1 + 3]);
      ink('#291c2540', 1.3, [x0 + 2, bot0 - 2, x0 + (x1 - x0) * 0.5, bot0 - 2, x1 - 3, bot1 - 2, x1 - 1, bot1 - 2]);
      if (random() < 0.2) {
        fill('#9b867d26', `M${x0 + 8} ${top0 + 5}l16 -1l6 8l-19 2Z`);
      }
    }
    ink('#31252d62', 2.2, [785, yCorner1, 1050, yCorner1 + (yRight1 - yCorner1) * 0.32, 1320, yCorner1 + (yRight1 - yCorner1) * 0.66, 1600, yRight1]);
  }
  fill(wash(785, 0, 140, 0, '#2a243970', '#382d4200'), rightWall);
  fill(wash(1490, 0, 110, 0, '#362d4200', '#241e2e85'), rightWall);
  for (let i = 0; i < 45; i++) {
    const px = 795 + random() * 780;
    const py = random() * 485;
    if (px > 910 && px < 1385 && py > 40 && py < 380) continue;
    dryBrush(810 + i, i % 2 ? '#e2ac8418' : '#2f253624', px, py, 24 + random() * 42, 8, 0.06);
  }
  ctx.restore();

  // Top ceiling shadow wash & wall grain
  fill(wash(0, 0, 0, 150, '#221c2c66', '#221c2c00'), 'M0 0H1600V160H0Z');
  grain('M0 0H1600V612H0Z', 0.11);

  // 3. Dark industrial steel corner beam, ceiling rafters, & dark steel baseboards
  board(783, -2, 780, 492, 26, '#2b2b36', '#565868');
  board(805, -2, 803, 493, 21, '#20202a', '#444656');
  // Rivets along steel corner flange
  for (let ry = 24; ry < 470; ry += 42) {
    fill('#696b7d', `M792 ${ry}a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0Z`);
    fill('#171720', `M793 ${ry + 1}a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0Z`);
  }
  // Ceiling steel rafters
  board(698, -33, 807, 16, 17, '#272631', '#4d4f60');
  board(1507, -7, 1508, 69, 34, '#292935', '#4c4e5e');
  board(1371, -48, 1515, 40, 18, '#2b2b36', '#555768');
  board(1477, -24, 1627, 73, 32, '#22212b', '#383948');
  board(1491, -13, 1624, 72, 18, '#393b49', '#616375');
  // Industrial baseboards at y=458..574
  board(0, 574, 779, 458, 35, '#2b2b35', '#4f5161');
  board(779, 458, 1601, 498, 34, '#292933', '#525465');
  board(779, 458, 1601, 498, 6, '#353642', '#646677');
  ink('#181622a8', 4, [760, 491, 1082, 505, 1336, 517, 1600, 531]);

  // 4. Dark slate/charcoal wood floorboards across y=458..900 with subtle warm bounce
  paintFloorboards(ctx, 438, {
    baseStops: ['#1d1e26', '#2c2b35', '#272731', '#1a1b23'],
    plankTintA: '#16162028',
    plankTintB: '#856b5e12',
    grainDark: '#12121a35',
    grainLight: '#766b7822',
    seamColor: '#12121b7a',
    seamSheen: '#7a75822a',
    bounceWash: {
      x: 1010,
      y: 660,
      rx: 430,
      ry: 145,
      inner: '#d48d5a24',
      outer: '#d48d5a00',
    },
  });

  paintWindowRecessShadow(ctx);

  // 5. Left wall art socket at exact transform
  paintWallFrame(ctx, wallArt, paintLoftTwilightArt, '#38343d', '#5c5560');
}

function paintCreeksideCabinBackdrop(ctx: CanvasRenderingContext2D, wallArt: CanvasImageSource | null): void {
  const { fill, wash, oval } = shapes(ctx);
  const { grain, ink, dryBrush } = tools(ctx);
  const board = timber(ctx);
  const random = mulberry32(STUDY.seed + 521);

  const leftWall = 'M0 0H786V502L0 612Z';
  const rightWall = 'M784 0H1600V540L784 502Z';

  // 1. Dark chinking mortar undercoat
  fill('#2b1e23', leftWall);
  fill('#2b1e23', rightWall);

  const logRows = 13;
  const wallHeight = 499;

  // Left horizontal honeyed/aged pine log courses
  ctx.save();
  ctx.clip(new Path2D(leftWall));
  for (let row = 0; row < logRows; row++) {
    const t0 = row / logRows;
    const t1 = (row + 1) / logRows;
    const yC0 = t0 * wallHeight;
    const yC1 = t1 * wallHeight;
    const yL0 = t0 * 612;
    const yL1 = t1 * 612;

    const path = `M0 ${yL0 + 2}L785 ${yC0 + 2}L785 ${yC1 - 2}L0 ${yL1 - 2}Z`;
    const toneShift = (row % 3) * 0.1;
    fill(
      wash(0, (yL0 + yC0) * 0.5, 0, yL1 - yL0,
        mixHex('#d29054', '#b97b46', toneShift),
        mixHex('#9e6039', '#8a5133', toneShift),
        '#57322a'),
      path,
    );
    // Warm sunlit highlight ridge along upper belly of each log
    ink('#f0b67252', 3.4, [0, yL0 + 8, 260, yL0 + (yC0 - yL0) * 0.33 + 7, 530, yL0 + (yC0 - yL0) * 0.67 + 7, 784, yC0 + 7]);
    // Chinking shadow line + subtle warm mortar ribbon
    ink('#241820b5', 3.2, [0, yL1, 260, yL1 + (yC1 - yL1) * 0.33, 530, yL1 + (yC1 - yL1) * 0.67, 785, yC1]);
    ink('#baa0822a', 1.4, [0, yL1 - 1.5, 260, yL1 + (yC1 - yL1) * 0.33 - 1.5, 530, yL1 + (yC1 - yL1) * 0.67 - 1.5, 785, yC1 - 1.5]);

    // Pine wood grain & knots
    for (let k = 0; k < 5; k++) {
      const gx = 35 + random() * 700;
      const u = gx / 785;
      const gy = (yL0 + (yC0 - yL0) * u) + (yL1 - yL0) * (0.3 + random() * 0.4);
      dryBrush(900 + row * 10 + k, k % 2 ? '#4d2b242a' : '#ffcf8a24', gx, gy, 36 + random() * 68, 5, -0.09);
      if (k === 2 && row % 2 === 0) {
        oval('#45272566', gx + 14, gy, 6.5, 2.4, -0.08);
      }
    }
  }
  fill(wash(620, 0, 165, 0, '#2c1f2900', '#2a1c286e'), leftWall);
  ctx.restore();

  // Right horizontal honeyed/aged pine log courses meeting at x = 785
  ctx.save();
  ctx.clip(new Path2D(rightWall));
  for (let row = 0; row < logRows; row++) {
    const t0 = row / logRows;
    const t1 = (row + 1) / logRows;
    const yC0 = t0 * wallHeight;
    const yC1 = t1 * wallHeight;
    const yR0 = t0 * 540;
    const yR1 = t1 * 540;

    const path = `M785 ${yC0 + 2}L1600 ${yR0 + 2}L1600 ${yR1 - 2}L785 ${yC1 - 2}Z`;
    const toneShift = ((row + 1) % 3) * 0.1;
    fill(
      wash(785, (yC0 + yR0) * 0.5, 0, yR1 - yR0,
        mixHex('#d9995b', '#be804a', toneShift),
        mixHex('#a6663d', '#8e5536', toneShift),
        '#5a342c'),
      path,
    );
    ink('#f4be7b5c', 3.4, [786, yC0 + 7, 1050, yC0 + (yR0 - yC0) * 0.33 + 7, 1320, yC0 + (yR0 - yC0) * 0.67 + 7, 1598, yR0 + 7]);
    ink('#241820aa', 3.2, [785, yC1, 1050, yC1 + (yR1 - yC1) * 0.33, 1320, yC1 + (yR1 - yC1) * 0.67, 1600, yR1]);
    ink('#bfa58728', 1.4, [785, yC1 - 1.5, 1050, yC1 + (yR1 - yC1) * 0.33 - 1.5, 1320, yC1 + (yR1 - yC1) * 0.67 - 1.5, 1600, yR1 - 1.5]);

    for (let k = 0; k < 5; k++) {
      const gx = 805 + random() * 750;
      if (gx > 900 && gx < 1385 && yC0 > 38 && yC1 < 380) continue;
      const u = (gx - 785) / 815;
      const gy = (yC0 + (yR0 - yC0) * u) + (yR1 - yC0) * (0.3 + random() * 0.4);
      dryBrush(1100 + row * 10 + k, k % 2 ? '#4d2b242a' : '#ffd59226', gx, gy, 38 + random() * 72, 5, 0.04);
      if (k === 1 && row % 2 === 1) {
        oval('#45272560', gx + 12, gy, 6.5, 2.3, 0.04);
      }
    }
  }
  fill(wash(785, 0, 120, 0, '#2a1c2866', '#2a1c2800'), rightWall);
  fill(wash(1490, 0, 110, 0, '#2a1c2800', '#241a247a'), rightWall);
  ctx.restore();

  // 2. Subtle hint of creek-bank pine silhouettes along the upper wall trim
  ctx.save();
  ctx.clip(new Path2D('M0 0H1600V68L785 44L0 68Z'));
  fill(wash(0, 0, 0, 58, '#28362f98', '#3c4d3e38', '#4d5d4800'), 'M0 0H1600V64H0Z');
  for (let px = 38; px < 1570; px += 52) {
    if (px > 760 && px < 830) continue;
    const h = 22 + (px % 19);
    const tipY = 8 + (px % 9);
    fill('#2b3b3262', `M${px} ${tipY}L${px - 16} ${tipY + h}H${px + 16}Z`);
    fill('#3a4f4048', `M${px + 14} ${tipY + 5}L${px + 2} ${tipY + h + 4}H${px + 26}Z`);
  }
  ctx.restore();

  grain('M0 0H1600V612H0Z', 0.1);

  // 3. Cedar corner posts, ceiling rafters, and baseboards
  board(783, -2, 780, 490, 27, '#5c362c', '#9d5e3e');
  board(806, -2, 804, 491, 23, '#422929', '#824b37');
  board(698, -33, 807, 16, 17, '#4c2e2b', '#95563b');
  board(1507, -7, 1508, 69, 37, '#51322e', '#7b483d');
  board(1371, -48, 1515, 40, 18, '#553430', '#9a5a3a');
  board(1477, -24, 1627, 73, 36, '#50322f', '#39282d');
  board(1491, -13, 1624, 72, 19, '#83503b', '#b26c45');
  board(0, 574, 779, 458, 35, '#594238', '#8d6548');
  board(779, 458, 1601, 498, 34, '#5a4439', '#996d4c');
  board(779, 458, 1601, 498, 6, '#654c3f', '#a77854');
  ink('#251b23a8', 4, [760, 491, 1082, 505, 1336, 517, 1600, 531]);

  // 4. Warm moss-green/amber floorboard tint across y=458..900
  paintFloorboards(ctx, 549, {
    baseStops: ['#343b2c', '#5e553b', '#665239', '#383d2e'],
    plankTintA: '#29352424',
    plankTintB: '#d9984819',
    grainDark: '#23241d42',
    grainLight: '#dfab6426',
    seamColor: '#25211f6c',
    seamSheen: '#d6a46032',
    bounceWash: {
      x: 980,
      y: 675,
      rx: 460,
      ry: 155,
      inner: '#9aa86426',
      outer: '#9aa86400',
    },
  });

  paintWindowRecessShadow(ctx);

  // 5. Left wall art socket at exact transform
  paintWallFrame(ctx, wallArt, paintCabinCreekArt, '#6b4231', '#a66946');
}

/**
 * Layer E: paints architectural backdrops for non-default home shells.
 * Returns `false` immediately for `mesquite_cottage` so the default kitchen
 * keeps 0 boot drift.
 */
export function paintShellBackdrop(
  ctx: CanvasRenderingContext2D,
  shellId: HomeShellId,
  wallArt: CanvasImageSource | null = null,
): boolean {
  if (shellId === 'mesquite_cottage') return false;
  if (shellId === 'brick_street_loft') {
    paintBrickLoftBackdrop(ctx, wallArt);
    return true;
  }
  if (shellId === 'creekside_cabin') {
    paintCreeksideCabinBackdrop(ctx, wallArt);
    return true;
  }
  return false;
}

export function paintWindowTreatment(
  ctx: CanvasRenderingContext2D,
  fabricColor: string,
  light: LightState,
): void {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, grain } = tools(ctx);

  const baseTone = adaptLight(fabricColor, light, 0.52, 0.22);
  const darkTone = adaptLight(mixHex(fabricColor, '#2b1e2b', 0.42), light, 0.55, 0.08);
  const lightTone = adaptLight(mixHex(fabricColor, '#fff1d1', 0.36), light, 0.45, 0.28);
  const brassMid = adaptLight('#c78343', light, 0.45);
  const brassHigh = adaptLight('#ffd78c', light, 0.45);
  const outline = adaptLight(palette.ink, light, 0.45, 0);

  // Brass rod spanning window top (905..1400, y ~ 38)
  fill(outline, 'M900 34H1405V45H900Z');
  fill(wash(905, 35, 0, 9, '#4c2c24', brassHigh, brassMid, '#3f2624'), 'M902 35.5H1403V43.5H902Z');
  ink(brassHigh, 1.4, [908, 37, 1080, 36.5, 1240, 37.5, 1396, 37]);
  for (const fx of [900, 1405]) {
    oval(outline, fx, 39.5, 8.5, 8.5);
    oval(wash(fx - 3, 35, 6, 8, brassHigh, brassMid, '#4a2a24'), fx, 39.5, 6.8, 6.8);
  }

  // Left & right pleated linen panels flanking window opening (905..1400, y: 38..395)
  const panels: readonly { x0: number; x1: number; pleats: number; flare: number }[] = [
    { x0: 905, x1: 1018, pleats: 5, flare: -10 },
    { x0: 1285, x1: 1400, pleats: 5, flare: 10 },
  ];

  for (const panel of panels) {
    const w = panel.x1 - panel.x0;
    const step = w / panel.pleats;
    const panelPath =
      `M${panel.x0} 44H${panel.x1}L${panel.x1 + panel.flare} 392` +
      `Q${(panel.x0 + panel.x1) * 0.5 + panel.flare * 0.5} 384 ${panel.x0 + panel.flare * 0.3} 395Z`;
    fill(wash(panel.x0, 120, w, 0, darkTone, baseTone, lightTone), panelPath);
    ctx.save();
    ctx.clip(new Path2D(panelPath));
    for (let i = 0; i < panel.pleats; i++) {
      const px = panel.x0 + i * step;
      const bx = px + panel.flare * ((i + 0.5) / panel.pleats);
      const fold = `M${px} 44L${px + step} 44L${bx + step} 395L${bx} 395Z`;
      fill(wash(px, 120, step, 0, darkTone, baseTone, lightTone, darkTone), fold);
      ink(withAlpha(darkTone, 0.55), 1.6, [px + 1, 46, px + 2, 160, bx + 2, 280, bx + 1, 392]);
      ink(withAlpha(lightTone, 0.45), 1.4, [px + step * 0.55, 48, px + step * 0.55, 160, bx + step * 0.55, 280, bx + step * 0.55, 390]);
    }
    grain(panelPath, 0.14);
    ctx.restore();
    ink(outline, 1.8, [panel.x0, 44, panel.x0 + panel.flare * 0.1, 165, panel.x0 + panel.flare * 0.25, 285, panel.x0 + panel.flare * 0.3, 395]);
    ink(outline, 1.8, [panel.x1, 44, panel.x1 + panel.flare * 0.3, 165, panel.x1 + panel.flare * 0.7, 285, panel.x1 + panel.flare, 392]);
  }

  // Scalloped pleated valance bridging window top
  const valancePath = 'M905 42H1400V74Q1320 88 1235 72Q1152 86 1070 72Q988 86 905 74Z';
  fill(wash(905, 42, 0, 42, lightTone, baseTone, darkTone), valancePath);
  ink(outline, 1.8, [905, 74, 1070, 74, 1235, 74, 1400, 74]);
  grain(valancePath, 0.13);

  // Brass rings along rod
  for (let rx = 914; rx <= 1012; rx += 24) {
    oval(outline, rx, 40, 4.5, 7.5);
    oval(brassHigh, rx - 1, 39, 2.2, 5.5);
  }
  for (let rx = 1292; rx <= 1392; rx += 24) {
    oval(outline, rx, 40, 4.5, 7.5);
    oval(brassHigh, rx - 1, 39, 2.2, 5.5);
  }
}

function paintBakerProps(ctx: CanvasRenderingContext2D, light: LightState): void {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, contact, grain } = tools(ctx);
  const outline = adaptLight(palette.ink, light, 0.4, 0);

  // Folded cream linen strip on left
  fill(outline, 'M18 20L66 15L74 74L26 80Z');
  fill(wash(20, 20, 48, 54, '#f4e3c2', '#dec49c', '#c3a27a'), 'M20 21.5L64.5 17L72 72.5L27.5 78Z');
  ink(adaptLight('#38615a', light, 0.35), 2.8, [26, 63, 40, 61, 56, 59, 69, 57]);
  ink(adaptLight('#975347', light, 0.35), 1.4, [25, 57, 39, 55, 55, 53, 68, 51]);
  grain('M20 21.5L64.5 17L72 72.5L27.5 78Z', 0.14);

  // Flour dusting under boule
  oval('#fff4dc7a', 102, 54, 34, 15, -0.06);
  oval('#fff8e660', 114, 58, 22, 10, 0.12);
  for (const [fx, fy, r] of [[78, 58, 1.4], [86, 44, 1.1], [126, 47, 1.5], [134, 62, 1.2], [94, 67, 1.3]]) {
    oval('#fff4d899', fx, fy, r, r);
  }

  // Tiny scored boule
  contact(104, 56, 26, 9, 0, 0.72);
  oval(outline, 104, 48, 24, 17);
  oval(wash(86, 36, 34, 24, '#ffd285', '#cc7f3e', '#844428'), 104, 48, 22.5, 15.5);
  // Open scored ear & flour dust
  fill('#fff0c4', 'M92 43Q104 37 118 45Q106 49 92 43Z');
  ink('#783a23', 1.6, [91, 44, 101, 40, 111, 41, 119, 46]);
  ink('#fff6da', 1.8, [93, 41, 102, 38, 111, 39, 117, 43]);

  // Wooden bench scraper on right
  contact(156, 62, 24, 7, -0.25, 0.65);
  ctx.save();
  ctx.translate(154, 50);
  ctx.rotate(-0.32);
  fill(outline, 'M-18 -14H18V6H-18Z');
  fill(wash(-16, -12, 32, 16, '#ede4d5', '#c8beb4', '#9a9394'), 'M-16.5 -12.5H16.5V4.5H-16.5Z');
  ink('#ffffffb0', 1.4, [-14, -10, -4, -10, 6, -10, 14, -10]);
  // Turned walnut handle
  fill(outline, 'M-20 4H20V14H-20Z');
  fill(wash(-18, 5, 0, 8, '#a66843', '#75432d', '#492822'), 'M-18.5 5.5H18.5V12.5H-18.5Z');
  ctx.restore();
}

function paintStitcherProps(ctx: CanvasRenderingContext2D, light: LightState): void {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, contact, grain } = tools(ctx);
  const outline = adaptLight(palette.ink, light, 0.4, 0);

  // Wooden embroidery hoop with linen center & stitched sun curve
  contact(64, 54, 34, 24, -0.1, 0.64);
  oval(outline, 62, 48, 32, 27);
  oval(wash(32, 26, 60, 44, '#e09d5e', '#b56e3f', '#79422c'), 62, 48, 30, 25);
  oval(outline, 62, 48, 25, 20);
  oval(wash(40, 32, 44, 32, '#fff1d1', '#e8d2a9', '#d2b68a'), 62, 48, 23.5, 18.5);
  // Brass tension screw at top of hoop
  fill(outline, 'M57 17H67V23H57Z');
  fill('#e8a752', 'M58.5 18.5H65.5V21.5H58.5Z');
  // Stitched golden sun arc & rays inside hoop
  ink('#c9703a', 2.0, [45, 53, 55, 42, 70, 42, 79, 53]);
  ink('#df9543', 1.4, [49, 55, 57, 47, 68, 47, 75, 55]);
  for (const [rx, ry, dx, dy] of [[52, 40, -3, -5], [62, 37, 0, -6], [72, 40, 3, -5]]) {
    ink('#b55939', 1.3, [rx, ry, rx + dx * 0.4, ry + dy * 0.4, rx + dx * 0.8, ry + dy * 0.8, rx + dx, ry + dy]);
  }
  grain('M38 48a24 19 0 1 0 48 0a24 19 0 1 0 -48 0Z', 0.14);

  // Two wooden thread spools: terracotta & sage
  const drawSpool = (sx: number, sy: number, threadHex: string) => {
    ctx.save();
    ctx.translate(sx, sy);
    contact(0, 14, 14, 5, 0, 0.72);
    // Bottom & top wood flanges
    oval(outline, 0, 11, 12, 4.5);
    oval('#b87446', 0, 10.5, 10.5, 3.5);
    fill(outline, 'M-9 -9H9V10H-9Z');
    fill(wash(-8, 0, 16, 0, mixHex(threadHex, '#2c1e26', 0.35), threadHex, mixHex(threadHex, '#ffe4b4', 0.3)), 'M-7.5 -8H7.5V9H-7.5Z');
    for (let y = -5; y <= 6; y += 3) {
      ink(withAlpha('#2b1a23', 0.35), 1, [-7, y, -2, y + 0.5, 3, y + 0.5, 7, y]);
    }
    oval(outline, 0, -9.5, 12, 4.5);
    oval('#d89358', 0, -10, 10.5, 3.5);
    oval('#422724', 0, -10, 3, 1.2);
    ctx.restore();
  };
  drawSpool(122, 50, '#b56146');
  drawSpool(152, 58, '#4c716a');

  // Brass needle glint & trailing thread
  ink('#b56146', 1.2, [122, 41, 134, 28, 152, 26, 168, 32]);
  ink('#4d3e3a', 2.4, [154, 42, 162, 36, 170, 30, 178, 24]);
  ink('#ffd980', 1.5, [154, 42, 162, 36, 170, 30, 178, 24]);
  oval('#fff6d2', 176, 25, 2.2, 1.2, -0.5);
}

function paintGardenerProps(ctx: CanvasRenderingContext2D, light: LightState): void {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, contact, grain } = tools(ctx);
  const outline = adaptLight(palette.ink, light, 0.4, 0);

  // Terracotta seedling pot with two fresh sprouts
  contact(46, 70, 22, 7, 0, 0.72);
  fill(outline, 'M30 40H62L57 68Q46 72 35 68Z');
  fill(wash(31, 52, 30, 0, '#723528', '#bc633f', '#e58e5a'), 'M31.5 41.5H60.5L56 66.5Q46 70 36 66.5Z');
  fill(outline, 'M28 34H64V43H28Z');
  fill(wash(29, 35, 34, 0, '#7e3c2d', '#cc6f49', '#eb9c68'), 'M29.5 35.5H62.5V41.5H29.5Z');
  oval('#3d2924', 46, 35.5, 14, 3);
  for (const [sx, dx, h] of [[41, -6, 16], [52, 6, 18]]) {
    ink('#3c5e3c', 2.0, [sx, 35, sx + dx * 0.2, 35 - h * 0.5, sx + dx * 0.5, 35 - h * 0.8, sx + dx * 0.6, 35 - h]);
    for (const side of [-1, 1]) {
      const lx = sx + dx * 0.6 + side * 6;
      const ly = 35 - h;
      fill(outline, `M${sx + dx * 0.6} ${ly + 2}Q${lx} ${ly - 6} ${lx + side * 3} ${ly + 2}Q${lx} ${ly + 6} ${sx + dx * 0.6} ${ly + 2}Z`);
      fill('#6da15c', `M${sx + dx * 0.6} ${ly + 2}Q${lx} ${ly - 4} ${lx + side * 2} ${ly + 1.5}Q${lx} ${ly + 4.5} ${sx + dx * 0.6} ${ly + 2}Z`);
    }
  }

  // Kraft seed packet
  contact(104, 62, 24, 8, -0.08, 0.64);
  ctx.save();
  ctx.translate(104, 48);
  ctx.rotate(-0.14);
  fill(outline, 'M-20 -26H20V26H-20Z');
  fill(wash(-18, -24, 36, 48, '#dfc092', '#c89f6d', '#ad8154'), 'M-18.5 -24.5H18.5V24.5H-18.5Z');
  fill('#fff1d1b8', 'M-13 -16H13V12H-13Z');
  ink('#4d7252', 1.6, [0, 7, -1, 0, 0, -6, 1, -11]);
  oval('#628a5e', -4, -3, 3.6, 2, -0.5);
  oval('#628a5e', 4, -5, 3.6, 2, 0.5);
  ink('#5b4135', 1.3, [-10, 17, -2, 17, 4, 17, 10, 17]);
  grain('M-18.5 -24.5H18.5V24.5H-18.5Z', 0.14);
  ctx.restore();

  // Little brass trowel
  contact(156, 62, 20, 7, 0.2, 0.68);
  ctx.save();
  ctx.translate(154, 48);
  ctx.rotate(0.45);
  // Wooden handle
  fill(outline, 'M-4 6H4V24H-4Z');
  fill(wash(-3, 7, 6, 0, '#6a3c29', '#a66843', '#d69158'), 'M-2.8 7H2.8V22.5H-2.8Z');
  // Brass neck & scoop
  ink(outline, 3.5, [0, 7, 0, 4, 0, 1, 0, -2]);
  ink('#c88642', 2.0, [0, 7, 0, 4, 0, 1, 0, -2]);
  fill(outline, 'M0 -24C-10 -14 -9 -4 0 -1C9 -4 10 -14 0 -24Z');
  fill(wash(-8, -22, 16, 20, '#ffde92', '#d28f44', '#86502b'), 'M0 -22C-8 -13 -7 -5 0 -2.5C7 -5 8 -13 0 -22Z');
  ink('#fff5ce', 1.3, [-3, -16, -2, -12, -1, -8, 0, -5]);
  ctx.restore();
}

/**
 * Layer E: paints a quiet, warm 2.5D framed work mat & trade vignette around
 * `(952, 545)` (`~196 × 96`), clear of Robin and the sleeping cat.
 */
export function paintWorkVignette(
  ctx: CanvasRenderingContext2D,
  trade: TradeId,
  light: LightState,
  mode: ActivityMode = 'away',
): void {
  const { fill, wash } = shapes(ctx);
  const { contact, grain, ink } = tools(ctx);

  const x = 1225;
  const y = 742;
  const w = 196;
  const h = 96;

  ctx.save();
  ctx.translate(x, y);

  // Grounded shadow beneath work mat
  contact(w * 0.5, h + 4, w * 0.52, 12, 0, 0.72);

  // Compact framed work mat with warm ink border & wood rim
  const outer = `M-2 -2H${w + 2}V${h + 2}H-2Z`;
  const rim = `M0 0H${w}V${h}H0Z`;
  const inner = `M6 6H${w - 6}V${h - 6}H6Z`;

  fill(adaptLight(palette.ink, light, 0.4, 0), outer);
  fill(
    wash(0, 0, w, h,
      adaptLight('#946240', light, 0.5),
      adaptLight('#6f4531', light, 0.52),
      adaptLight('#513028', light, 0.54)),
    rim,
  );
  fill(
    wash(6, 6, w - 12, h - 12,
      adaptLight('#f3e0bd', light, 0.55, 0.16),
      adaptLight('#dec194', light, 0.56, 0.14),
      adaptLight('#c6a477', light, 0.58, 0.1)),
    inner,
  );
  grain(inner, 0.15);

  if (light.key === 'night') {
    fill(withAlpha('#1e2744', 0.28), inner);
  }

  // Trade props
  if (trade === 'baker') paintBakerProps(ctx, light);
  else if (trade === 'stitcher') paintStitcherProps(ctx, light);
  else paintGardenerProps(ctx, light);

  // Soft warm lamp pool highlight when working at home (or warm focus at night)
  if (mode === 'home' || light.key === 'night') {
    const poolAlpha = mode === 'home' ? (light.key === 'night' ? 0.36 : 0.28) : 0.18;
    const pool = ctx.createRadialGradient(w * 0.5, h * 0.48, 8, w * 0.5, h * 0.48, w * 0.58);
    pool.addColorStop(0, withAlpha(light.lampColor || palette.honey, poolAlpha));
    pool.addColorStop(0.6, withAlpha(palette.honey, poolAlpha * 0.45));
    pool.addColorStop(1, withAlpha(palette.honey, 0));
    ctx.save();
    ctx.clip(new Path2D(inner));
    ctx.fillStyle = pool;
    ctx.fillRect(6, 6, w - 12, h - 12);
    ctx.restore();
  }

  // Subtle top highlight along frame bevel
  ink(adaptLight('#ffdf9e88', light, 0.45), 1.4, [4, 2, 62, 2, 132, 2, w - 4, 2]);

  // Small folded "Out on a job" ribbon tag edge when mode === 'away'
  if (mode === 'away') {
    const tx = w - 82;
    const ty = h - 22;
    fill(adaptLight(palette.ink, light, 0.4, 0), `M${tx} ${ty}H${w + 4}L${w - 1} ${ty + 9}L${w + 4} ${ty + 18}H${tx}L${tx + 5} ${ty + 9}Z`);
    fill(
      wash(tx, ty, 84, 18,
        adaptLight('#c97753', light, 0.48),
        adaptLight('#a7543e', light, 0.5)),
      `M${tx + 2} ${ty + 1.5}H${w + 1.5}L${w - 2.5} ${ty + 9}L${w + 1.5} ${ty + 16.5}H${tx + 2}L${tx + 6.5} ${ty + 9}Z`,
    );
    ctx.fillStyle = adaptLight('#fff2d4', light, 0.35);
    ctx.font = '600 9px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Out on a job', tx + 42, ty + 9.2);
  }

  ctx.restore();
}
