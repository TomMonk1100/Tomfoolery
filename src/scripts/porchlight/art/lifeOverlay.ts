import { mulberry32 } from '../../lander/rng';
import { STUDY } from '../composition';
import { withAlpha, type LightState } from '../lighting';
import { type PotSpecies, type SavedBloomDesign } from '../sim/life';
import { palette, tools } from './materials';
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
