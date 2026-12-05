import type { ChaosStage, ComputedStats, RunState } from '../types';

export interface CounterDrawState {
  nowSec: number;
  run: RunState;
  stats: ComputedStats;
  craftBounce: number; // 0..1 spring bounce
  hoverCraft: boolean;
  thermalMode: boolean;
  chaosStage: ChaosStage;
  horseActive: boolean;
}

export interface CraftStationBox {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

const HERO_CX = 585;
const HERO_CY = 402;
const HERO_RX = 105;
const HERO_RY = 46;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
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

/**
 * Draws a curling bezier steam plume driven deterministically by `nowSec`.
 */
function drawSteamPlume(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  swayAmp: number,
  nowSec: number,
  phase: number,
  alpha: number,
  tint: string
): void {
  ctx.save();
  ctx.lineCap = 'round';
  const strands = 3;
  for (let i = 0; i < strands; i++) {
    const cycle = (nowSec * 0.55 + phase + i * 0.33) % 1;
    const strandAlpha = Math.sin(cycle * Math.PI) * alpha;
    if (strandAlpha <= 0.01) continue;

    const rise = cycle * height;
    const baseY = y - rise * 0.25;
    const topY = y - rise - 10;
    const sway1 = Math.sin(nowSec * 2.4 + phase + i * 1.9) * swayAmp;
    const sway2 = Math.cos(nowSec * 1.9 + phase + i * 2.3) * swayAmp * 1.25;
    const drift = (i - 1) * 4 + sway2 * 0.35;

    ctx.globalAlpha = strandAlpha;
    ctx.strokeStyle = tint;
    ctx.lineWidth = 2.6 - cycle * 1.3;
    ctx.beginPath();
    ctx.moveTo(x + (i - 1) * 2.5, baseY);
    ctx.bezierCurveTo(
      x + sway1,
      lerp(baseY, topY, 0.35),
      x - sway2 + drift * 0.6,
      lerp(baseY, topY, 0.72),
      x + drift,
      topY
    );
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 1) 3D-Perspective Mahogany Bar Counter (y = 385..560)
 */
function drawMahoganyCounter(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  nowSec: number,
  overdrive: boolean,
  thermalMode: boolean,
  chaosStage: ChaosStage,
  horseActive: boolean
): void {
  const topY = 385;
  const lipY = 442;
  const bullnoseBottom = 452;
  const kickTop = 540;
  const railY = 532;

  ctx.save();

  // Back ambient shadow behind counter top
  const backShadow = ctx.createLinearGradient(0, topY - 12, 0, topY + 4);
  backShadow.addColorStop(0, 'rgba(8, 3, 2, 0)');
  backShadow.addColorStop(1, 'rgba(8, 3, 2, 0.65)');
  ctx.fillStyle = backShadow;
  ctx.fillRect(0, topY - 12, W, 16);

  // Top bar surface (y = 385..442)
  const surfaceGrad = ctx.createLinearGradient(0, topY, 0, lipY);
  surfaceGrad.addColorStop(0, '#4f2313');
  surfaceGrad.addColorStop(0.25, '#73371f');
  surfaceGrad.addColorStop(0.68, '#8c4427');
  surfaceGrad.addColorStop(1, '#5e2a16');
  ctx.fillStyle = surfaceGrad;
  ctx.fillRect(0, topY, W, lipY - topY);

  // Clipped perspective wood-grain planks & surface specular sheen
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, topY, W, lipY - topY);
  ctx.clip();

  const vanishX = W * 0.5;
  const vanishY = 165;
  const plankCount = 16;
  const span = W * 1.4;
  const startX = vanishX - span * 0.5;

  for (let i = 0; i <= plankCount; i++) {
    const frontX = startX + (span * i) / plankCount;
    const tBack = (topY - vanishY) / (lipY - vanishY);
    const backX = vanishX + (frontX - vanishX) * tBack;

    // Subtle alternating plank tint
    if (i < plankCount) {
      const nextFrontX = startX + (span * (i + 1)) / plankCount;
      const nextBackX = vanishX + (nextFrontX - vanishX) * tBack;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 198, 138, 0.045)' : 'rgba(22, 8, 4, 0.09)';
      ctx.beginPath();
      ctx.moveTo(backX, topY);
      ctx.lineTo(nextBackX, topY);
      ctx.lineTo(nextFrontX, lipY);
      ctx.lineTo(frontX, lipY);
      ctx.closePath();
      ctx.fill();
    }

    // Perspective seam line
    ctx.strokeStyle = 'rgba(28, 10, 5, 0.42)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(backX, topY);
    ctx.lineTo(frontX, lipY);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 208, 152, 0.1)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(backX + 1.2, topY);
    ctx.lineTo(frontX + 1.4, lipY);
    ctx.stroke();
  }

  // Horizontal flowing wood-grain ribbons
  ctx.strokeStyle = 'rgba(40, 15, 7, 0.22)';
  ctx.lineWidth = 1;
  for (let row = 0; row < 5; row++) {
    const gy = topY + 9 + row * 10;
    ctx.beginPath();
    ctx.moveTo(0, gy);
    for (let x = 80; x <= W; x += 80) {
      const wave = Math.sin(x * 0.018 + row * 1.7) * 2.2;
      ctx.lineTo(x, gy + wave);
    }
    ctx.stroke();
  }

  // Overhead warm pendant sheen pool on counter
  const sheen = ctx.createRadialGradient(W * 0.56, topY + 24, 24, W * 0.56, topY + 24, 340);
  sheen.addColorStop(0, thermalMode ? 'rgba(130, 255, 200, 0.09)' : 'rgba(255, 214, 150, 0.16)');
  sheen.addColorStop(1, 'rgba(255, 214, 150, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, topY, W, lipY - topY);

  // Gliding Edison pendant & reflected neon light pools across polished mahogany
  const chaosBoost = 1 + chaosStage * 0.14 + (horseActive ? 0.25 : 0);
  const poolSpecs = [
    {
      x: W * 0.24 + Math.sin(nowSec * 0.45) * 65,
      y: topY + 22,
      rx: 135,
      color: thermalMode ? 'rgba(96, 245, 192, 0.13)' : 'rgba(255, 198, 118, 0.16)',
    },
    {
      x: W * 0.72 + Math.cos(nowSec * 0.38 + 1.1) * 70,
      y: topY + 28,
      rx: 145,
      color: horseActive
        ? 'rgba(255, 110, 196, 0.22)'
        : `rgba(255, 118, 178, ${(0.075 * chaosBoost).toFixed(3)})`,
    },
    {
      x: W * 0.48 + Math.sin(nowSec * 0.52 + 2.4) * 110,
      y: topY + 34,
      rx: 115,
      color: `rgba(98, 224, 214, ${(0.06 * chaosBoost).toFixed(3)})`,
    },
  ];

  for (const pool of poolSpecs) {
    ctx.save();
    ctx.translate(pool.x, pool.y);
    ctx.scale(1, 0.24);
    const poolGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, pool.rx);
    poolGrad.addColorStop(0, pool.color);
    poolGrad.addColorStop(1, 'rgba(255, 214, 150, 0)');
    ctx.fillStyle = poolGrad;
    ctx.beginPath();
    ctx.arc(0, 0, pool.rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();

  // Back rim trim line
  ctx.fillStyle = 'rgba(255, 210, 158, 0.2)';
  ctx.fillRect(0, topY, W, 1.5);

  // Front beveled bullnose edge (y = 442..452)
  const bullnoseGrad = ctx.createLinearGradient(0, lipY, 0, bullnoseBottom);
  bullnoseGrad.addColorStop(0, '#9a4f2d');
  bullnoseGrad.addColorStop(0.28, '#c67346');
  bullnoseGrad.addColorStop(0.65, '#6a2e18');
  bullnoseGrad.addColorStop(1, '#2d1108');
  ctx.fillStyle = bullnoseGrad;
  ctx.fillRect(0, lipY, W, bullnoseBottom - lipY);

  // Glossy specular highlight ribbon along the bevel
  const specGrad = ctx.createLinearGradient(0, lipY + 1, 0, lipY + 5);
  specGrad.addColorStop(0, 'rgba(255, 232, 192, 0.52)');
  specGrad.addColorStop(1, 'rgba(255, 210, 150, 0.05)');
  ctx.fillStyle = specGrad;
  ctx.fillRect(0, lipY + 1, W, 3.5);

  // Stage 4: Vibrant golden-magenta fever glow across counter bevel
  if (horseActive) {
    const feverPulse = 0.65 + 0.35 * Math.sin(nowSec * 5.6);
    const shift = (nowSec * 0.25) % 1;
    const feverGrad = ctx.createLinearGradient(0, lipY, W, lipY);
    feverGrad.addColorStop(0, `rgba(255, 214, 92, ${0.42 * feverPulse})`);
    feverGrad.addColorStop(0.25 + shift * 0.2, `rgba(255, 88, 186, ${0.58 * feverPulse})`);
    feverGrad.addColorStop(0.65, `rgba(255, 224, 118, ${0.55 * feverPulse})`);
    feverGrad.addColorStop(1, `rgba(255, 88, 186, ${0.44 * feverPulse})`);
    ctx.fillStyle = feverGrad;
    ctx.fillRect(0, lipY, W, bullnoseBottom - lipY);

    ctx.fillStyle = `rgba(255, 240, 188, ${0.55 * feverPulse})`;
    ctx.fillRect(0, lipY + 1.2, W, 2);
  }

  // Paneled walnut cabinetry (y = 452..540)
  const cabinetGrad = ctx.createLinearGradient(0, bullnoseBottom, 0, kickTop);
  cabinetGrad.addColorStop(0, '#2a130b');
  cabinetGrad.addColorStop(0.45, '#200e08');
  cabinetGrad.addColorStop(1, '#140804');
  ctx.fillStyle = cabinetGrad;
  ctx.fillRect(0, bullnoseBottom, W, kickTop - bullnoseBottom);

  // Recessed walnut wainscot panels
  const panelCount = 8;
  const sideMargin = 18;
  const pilasterGap = 14;
  const panelW = (W - sideMargin * 2 - pilasterGap * (panelCount - 1)) / panelCount;
  const panelY = 468;
  const panelH = 58;

  for (let i = 0; i < panelCount; i++) {
    const px = sideMargin + i * (panelW + pilasterGap);

    // Outer recessed frame shadow
    ctx.fillStyle = '#130704';
    roundedRectPath(ctx, px, panelY, panelW, panelH, 4);
    ctx.fill();

    // Inner raised walnut bevel
    const pGrad = ctx.createLinearGradient(px, panelY + 5, px, panelY + panelH - 5);
    pGrad.addColorStop(0, '#36190f');
    pGrad.addColorStop(1, '#220f08');
    ctx.fillStyle = pGrad;
    roundedRectPath(ctx, px + 5, panelY + 5, panelW - 10, panelH - 10, 3);
    ctx.fill();

    // Top edge catchlight on raised panel
    ctx.strokeStyle = 'rgba(205, 132, 76, 0.24)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px + 6, panelY + 5.5);
    ctx.lineTo(px + panelW - 6, panelY + 5.5);
    ctx.stroke();

    // Bottom edge shadow
    ctx.strokeStyle = 'rgba(8, 3, 2, 0.72)';
    ctx.beginPath();
    ctx.moveTo(px + 6, panelY + panelH - 5.5);
    ctx.lineTo(px + panelW - 6, panelY + panelH - 5.5);
    ctx.stroke();
  }

  // Deep ambient-occlusion drop shadow beneath bullnose lip
  const aoGrad = ctx.createLinearGradient(0, bullnoseBottom, 0, bullnoseBottom + 16);
  aoGrad.addColorStop(0, 'rgba(6, 2, 1, 0.85)');
  aoGrad.addColorStop(0.5, 'rgba(6, 2, 1, 0.35)');
  aoGrad.addColorStop(1, 'rgba(6, 2, 1, 0)');
  ctx.fillStyle = aoGrad;
  ctx.fillRect(0, bullnoseBottom, W, 16);

  // Warm under-counter LED strip glow
  const ledPulse = overdrive || horseActive
    ? 0.58 + Math.sin(nowSec * 6) * 0.14
    : 0.42 + Math.sin(nowSec * 1.8) * 0.04;
  const ledColor = horseActive
    ? `rgba(255, 118, 200, ${ledPulse * 0.92})`
    : thermalMode
      ? `rgba(110, 245, 175, ${ledPulse * 0.75})`
      : `rgba(255, 186, 88, ${ledPulse})`;
  const ledGlow = ctx.createLinearGradient(0, bullnoseBottom + 2, 0, bullnoseBottom + 26);
  ledGlow.addColorStop(0, ledColor);
  ledGlow.addColorStop(
    0.35,
    horseActive
      ? 'rgba(255, 196, 84, 0.28)'
      : thermalMode
        ? 'rgba(80, 220, 150, 0.18)'
        : 'rgba(255, 168, 72, 0.18)'
  );
  ledGlow.addColorStop(1, 'rgba(255, 168, 72, 0)');
  ctx.fillStyle = ledGlow;
  ctx.fillRect(0, bullnoseBottom + 2, W, 24);

  // Bright LED diffuser filament tucked under lip
  ctx.fillStyle = horseActive
    ? 'rgba(255, 216, 246, 0.85)'
    : thermalMode
      ? 'rgba(180, 255, 220, 0.65)'
      : 'rgba(255, 226, 165, 0.7)';
  ctx.fillRect(10, bullnoseBottom + 1.5, W - 20, 1.8);

  // Base kickplate (y = 540..H)
  ctx.fillStyle = '#0d0604';
  ctx.fillRect(0, kickTop, W, Math.max(0, H - kickTop));
  ctx.fillStyle = 'rgba(255, 198, 128, 0.08)';
  ctx.fillRect(0, kickTop, W, 1.5);

  // Brass footrail (y = 532)
  // Shadow below rail
  ctx.fillStyle = 'rgba(4, 2, 1, 0.65)';
  ctx.fillRect(0, railY + 5, W, 5);

  // Mounting brackets at pilasters
  for (let i = 1; i < panelCount; i++) {
    const bx = sideMargin + i * (panelW + pilasterGap) - pilasterGap * 0.5;
    ctx.fillStyle = '#8b5f24';
    ctx.fillRect(bx - 3, railY - 7, 6, 11);
    ctx.fillStyle = '#dfae59';
    ctx.beginPath();
    ctx.arc(bx, railY + 2, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Horizontal cylindrical brass bar
  const railGrad = ctx.createLinearGradient(0, railY - 4, 0, railY + 5);
  railGrad.addColorStop(0, '#85581e');
  railGrad.addColorStop(0.28, '#fbe19a');
  railGrad.addColorStop(0.52, '#d49d45');
  railGrad.addColorStop(0.82, '#7b4e18');
  railGrad.addColorStop(1, '#3d2408');
  ctx.fillStyle = railGrad;
  ctx.fillRect(0, railY - 3.5, W, 8);

  if (horseActive) {
    drawHorseFeverBadge(ctx, W * 0.5, 497, nowSec);
  }

  ctx.restore();
}

/**
 * Draws the crisp "🐴 HORSE FEVER 5×" ribbon badge on the counter front.
 */
function drawHorseFeverBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  nowSec: number
): void {
  const pulse = 0.5 + 0.5 * Math.sin(nowSec * 5.2);
  const badgeW = 196;
  const badgeH = 28;
  const left = cx - badgeW * 0.5;
  const top = cy - badgeH * 0.5;

  ctx.save();

  // Warm golden-magenta aura behind ribbon
  const halo = ctx.createRadialGradient(cx, cy, 12, cx, cy, 122);
  halo.addColorStop(0, `rgba(255, 114, 198, ${0.32 + pulse * 0.14})`);
  halo.addColorStop(1, 'rgba(255, 114, 198, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 122, 26, 0, 0, Math.PI * 2);
  ctx.fill();

  // Swallowtail ribbon ends
  ctx.fillStyle = '#5c1439';
  for (const dir of [-1, 1]) {
    const tailX = cx + dir * (badgeW * 0.5 - 4);
    ctx.beginPath();
    ctx.moveTo(tailX, top + 4);
    ctx.lineTo(tailX + dir * 18, top + 4);
    ctx.lineTo(tailX + dir * 11, cy + 2);
    ctx.lineTo(tailX + dir * 18, top + badgeH);
    ctx.lineTo(tailX, top + badgeH);
    ctx.closePath();
    ctx.fill();
  }

  // Drop shadow
  ctx.fillStyle = 'rgba(8, 2, 6, 0.65)';
  roundedRectPath(ctx, left, top + 3, badgeW, badgeH, 6);
  ctx.fill();

  // Main ribbon body
  const ribGrad = ctx.createLinearGradient(left, top, left + badgeW, top + badgeH);
  ribGrad.addColorStop(0, '#5a163b');
  ribGrad.addColorStop(0.5, '#9d2561');
  ribGrad.addColorStop(1, '#5a163b');
  ctx.fillStyle = ribGrad;
  roundedRectPath(ctx, left, top, badgeW, badgeH, 6);
  ctx.fill();

  // Crisp gold border & inner highlight
  ctx.strokeStyle = `rgba(255, 218, 108, ${0.82 + pulse * 0.18})`;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 240, 195, 0.32)';
  ctx.lineWidth = 0.8;
  roundedRectPath(ctx, left + 3, top + 3, badgeW - 6, badgeH - 6, 4);
  ctx.stroke();

  // Badge label
  ctx.fillStyle = '#ffe998';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🐴 HORSE FEVER 5×', cx, cy + 0.5);

  ctx.restore();
}

/**
 * 2a) Brass & Copper Espresso Machine (x ~ 130..235, y ~ 320..418)
 */
function drawEspressoMachine(
  ctx: CanvasRenderingContext2D,
  run: RunState,
  nowSec: number,
  thermalMode: boolean
): void {
  const x = 130;
  const y = 320;
  const w = 105;
  const baseBottom = 418;
  const upgraded = run.stations.espresso_bar > 0;
  const heatNorm = clamp(run.comboHeat / 100, 0, 1);

  ctx.save();

  // Contact shadow on counter
  ctx.fillStyle = 'rgba(14, 5, 2, 0.55)';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.5, baseBottom + 1, 58, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Top cup warmer rack & stacked porcelain cups (y = 320..336)
  for (let i = 0; i < 3; i++) {
    const cx = x + 22 + i * 28;
    const cy = y + 11;
    ctx.fillStyle = '#efe3ce';
    roundedRectPath(ctx, cx - 7, cy - 6, 14, 11, 3);
    ctx.fill();
    ctx.fillStyle = '#cbb99e';
    ctx.fillRect(cx - 6, cy - 6, 12, 2);
    // Second stacked cup on center & right
    if (i > 0) {
      ctx.fillStyle = '#f6ecdc';
      roundedRectPath(ctx, cx - 6, cy - 14, 12, 9, 2.5);
      ctx.fill();
    }
  }
  // Brass cup rail
  ctx.strokeStyle = '#dfae58';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x + 8, y + 16);
  ctx.lineTo(x + 8, y + 6);
  ctx.lineTo(x + w - 8, y + 6);
  ctx.lineTo(x + w - 8, y + 16);
  ctx.stroke();

  // Copper upper dome hood
  const copperGrad = ctx.createLinearGradient(x + 6, y + 14, x + w - 6, y + 14);
  copperGrad.addColorStop(0, '#783418');
  copperGrad.addColorStop(0.28, '#cf6f3e');
  copperGrad.addColorStop(0.55, '#f09c65');
  copperGrad.addColorStop(0.82, '#a84d25');
  copperGrad.addColorStop(1, '#5e2410');
  ctx.fillStyle = copperGrad;
  roundedRectPath(ctx, x + 6, y + 15, w - 12, 20, 6);
  ctx.fill();

  // Crisp specular glint along copper hood
  ctx.fillStyle = 'rgba(255, 232, 200, 0.42)';
  roundedRectPath(ctx, x + 16, y + 17.5, w - 42, 3.2, 1.5);
  ctx.fill();

  // Finial ornament if upgraded
  if (upgraded) {
    ctx.fillStyle = '#f5ca72';
    ctx.beginPath();
    ctx.arc(x + w * 0.5, y + 11, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Main brass boiler chassis
  const brassGrad = ctx.createLinearGradient(x + 4, y + 32, x + w - 4, y + 32);
  brassGrad.addColorStop(0, '#704b1b');
  brassGrad.addColorStop(0.22, '#c8923e');
  brassGrad.addColorStop(0.45, '#f4cf7c');
  brassGrad.addColorStop(0.75, '#b67d2e');
  brassGrad.addColorStop(1, '#5c3c13');
  ctx.fillStyle = brassGrad;
  roundedRectPath(ctx, x + 4, y + 30, w - 8, 58, 5);
  ctx.fill();

  // Vertical brushed-brass specular highlight ribbon
  const brassSheen = ctx.createLinearGradient(x + 34, y + 32, x + 48, y + 32);
  brassSheen.addColorStop(0, 'rgba(255, 248, 218, 0)');
  brassSheen.addColorStop(0.5, 'rgba(255, 248, 218, 0.34)');
  brassSheen.addColorStop(1, 'rgba(255, 248, 218, 0)');
  ctx.fillStyle = brassSheen;
  ctx.fillRect(x + 34, y + 31, 14, 30);

  // Top brass bevel catchlight
  ctx.strokeStyle = 'rgba(255, 238, 192, 0.45)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(x + 8, y + 31);
  ctx.lineTo(x + w - 8, y + 31);
  ctx.stroke();

  // Dark recessed alcove behind groupheads
  ctx.fillStyle = '#241713';
  roundedRectPath(ctx, x + 12, y + 62, w - 24, 24, 3);
  ctx.fill();

  // Cast-iron base & perforated stainless drip tray (y = 404..418)
  ctx.fillStyle = '#2d1c15';
  roundedRectPath(ctx, x, y + 86, w, 12, 3);
  ctx.fill();
  const trayGrad = ctx.createLinearGradient(x + 8, y + 86, x + w - 8, y + 86);
  trayGrad.addColorStop(0, '#7d858c');
  trayGrad.addColorStop(0.5, '#cbd3da');
  trayGrad.addColorStop(1, '#686f75');
  ctx.fillStyle = trayGrad;
  ctx.fillRect(x + 8, y + 86, w - 16, 4.5);

  // Dual groupheads & portafilters
  for (const [idx, gx] of [x + 30, x + w - 30].entries()) {
    ctx.fillStyle = '#c59244';
    ctx.fillRect(gx - 8, y + 60, 16, 8);
    ctx.fillStyle = '#2e2725';
    ctx.fillRect(gx - 6, y + 68, 12, 5);
    // Angled handle
    ctx.strokeStyle = '#1b110d';
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(gx, y + 70);
    ctx.lineTo(gx + (idx === 0 ? -9 : 9), y + 76);
    ctx.stroke();

    // Waiting espresso demitasse cup with crema
    ctx.fillStyle = '#f2e8d7';
    ctx.fillRect(gx - 5.5, y + 77, 11, 9);
    ctx.fillStyle = '#9a5425';
    ctx.fillRect(gx - 4.5, y + 77, 9, 2);
  }

  // Steamer wand on right side
  ctx.strokeStyle = '#d3dbe0';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x + w - 11, y + 54);
  ctx.lineTo(x + w - 4, y + 72);
  ctx.stroke();

  // Glowing amber brew indicator LED
  const ledPulse = 0.7 + Math.sin(nowSec * 5.2) * 0.28;
  const ledGlow = ctx.createRadialGradient(x + 19, y + 45, 1, x + 19, y + 45, 10);
  ledGlow.addColorStop(0, `rgba(255, 200, 90, ${ledPulse})`);
  ledGlow.addColorStop(1, 'rgba(255, 160, 40, 0)');
  ctx.fillStyle = ledGlow;
  ctx.beginPath();
  ctx.arc(x + 19, y + 45, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = thermalMode ? '#7effb2' : '#ffbd4a';
  ctx.beginPath();
  ctx.arc(x + 19, y + 45, 3, 0, Math.PI * 2);
  ctx.fill();

  // Animated Pressure Gauge driven by run.comboHeat
  const gaugeX = x + w * 0.5;
  const gaugeY = y + 44;
  ctx.fillStyle = '#4f3312';
  ctx.beginPath();
  ctx.arc(gaugeX, gaugeY, 13.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fdf4e2';
  ctx.beginPath();
  ctx.arc(gaugeX, gaugeY, 11, 0, Math.PI * 2);
  ctx.fill();

  // Redline zone
  ctx.strokeStyle = '#d44232';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(gaugeX, gaugeY, 8.2, -0.35, 0.65);
  ctx.stroke();

  // Gauge ticks
  ctx.strokeStyle = '#6c5848';
  ctx.lineWidth = 1;
  for (let t = 0; t <= 4; t++) {
    const ang = lerp(-Math.PI * 0.85, Math.PI * 0.15, t / 4);
    ctx.beginPath();
    ctx.moveTo(gaugeX + Math.cos(ang) * 7, gaugeY + Math.sin(ang) * 7);
    ctx.lineTo(gaugeX + Math.cos(ang) * 9.5, gaugeY + Math.sin(ang) * 9.5);
    ctx.stroke();
  }

  // Animated pressure needle
  const jitter = heatNorm > 0.65 ? Math.sin(nowSec * 30) * 0.08 * heatNorm : 0;
  const needleAngle = lerp(-Math.PI * 0.85, Math.PI * 0.2, heatNorm) + jitter;
  ctx.strokeStyle = '#1d1410';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(gaugeX, gaugeY);
  ctx.lineTo(gaugeX + Math.cos(needleAngle) * 8.5, gaugeY + Math.sin(needleAngle) * 8.5);
  ctx.stroke();
  ctx.fillStyle = '#b47c2d';
  ctx.beginPath();
  ctx.arc(gaugeX, gaugeY, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Glass glare arc on gauge
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(gaugeX, gaugeY, 9.2, -Math.PI * 0.9, -Math.PI * 0.35);
  ctx.stroke();

  // Thermal aura when thermal lens / veil slip is active
  if (thermalMode) {
    const tGlow = ctx.createRadialGradient(x + w * 0.5, y + 48, 8, x + w * 0.5, y + 48, 56);
    tGlow.addColorStop(0, 'rgba(255, 130, 50, 0.22)');
    tGlow.addColorStop(1, 'rgba(255, 80, 20, 0)');
    ctx.fillStyle = tGlow;
    ctx.beginPath();
    ctx.arc(x + w * 0.5, y + 48, 56, 0, Math.PI * 2);
    ctx.fill();
  }

  // Curling layered steam ribbons from wand, groupheads & cup warmer
  const steamAlpha = 0.24 + heatNorm * 0.25;
  drawSteamPlume(ctx, x + w - 4, y + 66, 56, 7.2, nowSec, 0.1, steamAlpha, 'rgba(255, 244, 228, 1)');
  drawSteamPlume(ctx, x + w - 2, y + 62, 42, 5.5, nowSec * 1.15, 0.48, steamAlpha * 0.68, 'rgba(255, 226, 184, 1)');
  drawSteamPlume(ctx, x + 48, y + 6, 40, 5, nowSec, 0.65, steamAlpha * 0.78, 'rgba(255, 244, 228, 1)');
  drawSteamPlume(ctx, x + 30, y + 72, 24, 3.6, nowSec, 0.22, steamAlpha * 0.5, 'rgba(255, 244, 228, 1)');

  ctx.restore();
}

/**
 * 2b) Glass Pastry Cloche (x ~ 275..345, y ~ 360..414)
 */
function drawPastryCloche(ctx: CanvasRenderingContext2D, stocked: boolean): void {
  const cx = 310;
  const baseY = 414;
  const domeR = 34;
  const platterY = baseY - 10;

  ctx.save();

  // Contact shadow
  ctx.fillStyle = 'rgba(14, 5, 2, 0.5)';
  ctx.beginPath();
  ctx.ellipse(cx, baseY + 1, 37, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Turned wooden pedestal
  ctx.fillStyle = '#3d1e10';
  roundedRectPath(ctx, cx - 18, baseY - 5, 36, 5, 2);
  ctx.fill();
  ctx.fillStyle = '#582e1a';
  ctx.fillRect(cx - 8, baseY - 10, 16, 6);
  const platGrad = ctx.createLinearGradient(cx - 36, platterY, cx + 36, platterY);
  platGrad.addColorStop(0, '#5a2f1a');
  platGrad.addColorStop(0.5, '#8c4f2e');
  platGrad.addColorStop(1, '#4c2614');
  ctx.fillStyle = platGrad;
  roundedRectPath(ctx, cx - 36, platterY - 4, 72, 6, 3);
  ctx.fill();

  // Flaky golden croissants stacked inside
  const pastrySpecs = stocked
    ? [
        { px: cx - 15, py: platterY - 9, rot: -0.18, scale: 1 },
        { px: cx + 14, py: platterY - 8, rot: 0.16, scale: 0.96 },
        { px: cx, py: platterY - 17, rot: -0.05, scale: 0.92 },
      ]
    : [
        { px: cx - 11, py: platterY - 9, rot: -0.14, scale: 0.95 },
        { px: cx + 11, py: platterY - 8, rot: 0.14, scale: 0.9 },
      ];

  for (const p of pastrySpecs) {
    ctx.save();
    ctx.translate(p.px, p.py);
    ctx.rotate(p.rot);
    ctx.scale(p.scale, p.scale);

    // Croissant body
    const cGrad = ctx.createLinearGradient(-13, -7, 13, 7);
    cGrad.addColorStop(0, '#f3bb64');
    cGrad.addColorStop(0.5, '#d6832d');
    cGrad.addColorStop(1, '#9e5018');
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 13, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Flaky layered ridges
    ctx.strokeStyle = 'rgba(120, 52, 12, 0.55)';
    ctx.lineWidth = 1.2;
    for (const rx of [-5, 0, 5]) {
      ctx.beginPath();
      ctx.arc(rx, 0, 5.2, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
    }

    // Butter glaze highlight
    ctx.fillStyle = 'rgba(255, 232, 174, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-2, -2.5, 5.5, 2, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Curved glass cloche dome
  const domeBottomY = platterY - 4;
  const glassGrad = ctx.createRadialGradient(cx - 10, domeBottomY - 22, 4, cx, domeBottomY - 12, domeR + 4);
  glassGrad.addColorStop(0, 'rgba(240, 250, 255, 0.26)');
  glassGrad.addColorStop(0.7, 'rgba(205, 234, 246, 0.14)');
  glassGrad.addColorStop(1, 'rgba(180, 220, 235, 0.3)');
  ctx.fillStyle = glassGrad;
  ctx.strokeStyle = 'rgba(235, 248, 255, 0.58)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, domeBottomY, domeR, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crisp white specular highlight arcs on glass
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 2.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, domeBottomY, domeR - 4.5, Math.PI * 1.13, Math.PI * 1.38);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(cx, domeBottomY, domeR - 5, Math.PI * 1.68, Math.PI * 1.84);
  ctx.stroke();

  // Brass top finial knob
  ctx.fillStyle = '#e4b35b';
  ctx.beginPath();
  ctx.arc(cx, domeBottomY - domeR - 3.5, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff0be';
  ctx.beginPath();
  ctx.arc(cx - 1.2, domeBottomY - domeR - 4.8, 1.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * 2c) Cast-Iron Panini Press (x ~ 370..450, y ~ 368..418)
 */
function drawPaniniPress(
  ctx: CanvasRenderingContext2D,
  upgraded: boolean,
  nowSec: number,
  thermalMode: boolean
): void {
  const x = 372;
  const y = 374;
  const w = 78;

  ctx.save();

  // Contact shadow
  ctx.fillStyle = 'rgba(12, 4, 2, 0.58)';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.5, y + 44, 43, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Lower cast-iron grill plate
  const baseGrad = ctx.createLinearGradient(x, y + 26, x, y + 42);
  baseGrad.addColorStop(0, '#3a3638');
  baseGrad.addColorStop(1, '#1b191b');
  ctx.fillStyle = baseGrad;
  roundedRectPath(ctx, x, y + 26, w, 15, 4);
  ctx.fill();

  // Glowing amber heating coils inside the crack (y ~ 394..400)
  const coilPulse = (upgraded ? 0.85 : 0.55) + Math.sin(nowSec * 4.5) * 0.15;
  const crackGlow = ctx.createLinearGradient(x + 8, y + 22, x + 8, y + 28);
  crackGlow.addColorStop(0, `rgba(255, 110, 32, ${coilPulse * 0.85})`);
  crackGlow.addColorStop(0.5, `rgba(255, 200, 92, ${coilPulse})`);
  crackGlow.addColorStop(1, `rgba(255, 95, 25, ${coilPulse * 0.8})`);
  ctx.fillStyle = crackGlow;
  ctx.fillRect(x + 7, y + 22, w - 14, 5);

  // Subtle ambient heat wash out of the crack
  const spillGlow = ctx.createRadialGradient(x + w * 0.5, y + 25, 4, x + w * 0.5, y + 25, 36);
  spillGlow.addColorStop(0, `rgba(255, 145, 52, ${(thermalMode ? 0.36 : 0.22) * coilPulse})`);
  spillGlow.addColorStop(1, 'rgba(255, 120, 30, 0)');
  ctx.fillStyle = spillGlow;
  ctx.beginPath();
  ctx.arc(x + w * 0.5, y + 25, 36, 0, Math.PI * 2);
  ctx.fill();

  // Upper ribbed heavy hinged lid
  const lidGrad = ctx.createLinearGradient(x + 3, y + 4, x + 3, y + 24);
  lidGrad.addColorStop(0, '#4d484b');
  lidGrad.addColorStop(0.5, '#343033');
  lidGrad.addColorStop(1, '#201e20');
  ctx.fillStyle = lidGrad;
  roundedRectPath(ctx, x + 3, y + 6, w - 6, 17, 4);
  ctx.fill();

  // Cast-iron ribs on lid
  for (let rx = x + 11; rx < x + w - 12; rx += 10) {
    ctx.fillStyle = '#5e585c';
    ctx.fillRect(rx, y + 8, 4, 11);
    ctx.fillStyle = '#1b191b';
    ctx.fillRect(rx + 4, y + 8, 1.5, 11);
  }

  // Front walnut press handle
  ctx.fillStyle = '#6c3b20';
  roundedRectPath(ctx, x + 22, y + 21, w - 44, 6, 2.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 200, 140, 0.25)';
  ctx.fillRect(x + 24, y + 22, w - 48, 1.5);

  // Ready indicator light
  ctx.fillStyle = upgraded ? '#ff9d3b' : '#d66024';
  ctx.beginPath();
  ctx.arc(x + 11, y + 34, 2.4, 0, Math.PI * 2);
  ctx.fill();

  // Rising subtle heat waves
  const waveAlpha = (upgraded ? 0.32 : 0.18) + (thermalMode ? 0.15 : 0);
  ctx.strokeStyle = thermalMode
    ? `rgba(255, 175, 92, ${waveAlpha})`
    : `rgba(255, 214, 156, ${waveAlpha})`;
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const hx = x + 15 + i * 16;
    const phase = (nowSec * 1.4 + i * 0.25) % 1;
    const drift = Math.sin(nowSec * 5.2 + i * 1.7) * 3.5;
    ctx.save();
    ctx.globalAlpha = Math.sin(phase * Math.PI);
    ctx.beginPath();
    ctx.moveTo(hx, y + 4 - phase * 6);
    ctx.quadraticCurveTo(hx + drift, y - 10 - phase * 12, hx - drift * 0.7, y - 22 - phase * 16);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

/**
 * 2d) Glass Tip Jar (x ~ 760..810, y ~ 366..418)
 */
function drawTipJar(ctx: CanvasRenderingContext2D, cash: number, nowSec: number): void {
  const x = 762;
  const y = 370;
  const w = 46;
  const h = 48;
  const cx = x + w * 0.5;
  const fillRatio = clamp(Math.log10(Math.max(1, cash + 1)) / 6.5, 0.16, 0.94);

  ctx.save();

  // Contact shadow
  ctx.fillStyle = 'rgba(12, 4, 2, 0.52)';
  ctx.beginPath();
  ctx.ellipse(cx, y + h + 1, 25, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Clip interior contents inside glass jar
  ctx.save();
  roundedRectPath(ctx, x + 2, y + 2, w - 4, h - 4, 7);
  ctx.clip();

  // Folded green & amber bills scaled by fillRatio
  const billCount = Math.max(2, Math.round(fillRatio * 7));
  const maxBillTop = y + h - 8 - fillRatio * (h - 14);
  for (let i = 0; i < billCount; i++) {
    const bx = x + 10 + ((i * 11) % (w - 20));
    const by = lerp(y + h - 12, maxBillTop, i / Math.max(1, billCount - 1));
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(((i % 3) - 1) * 0.24);
    ctx.fillStyle = i % 3 === 0 ? '#d8a645' : '#57945e';
    ctx.fillRect(-6, -12, 12, 22);
    ctx.strokeStyle = 'rgba(20, 48, 22, 0.45)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-4, -9, 8, 16);
    ctx.restore();
  }

  // Stacked gold & silver coins at the bottom
  const coinRows = Math.max(1, Math.round(fillRatio * 4));
  for (let r = 0; r < coinRows; r++) {
    for (let c = 0; c < 4; c++) {
      const coinX = x + 10 + c * 8.5 + (r % 2) * 2.5;
      const coinY = y + h - 5 - r * 4.5;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#ebc052' : '#cfd6dc';
      ctx.beginPath();
      ctx.ellipse(coinX, coinY, 4.5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Glass jar body
  const jarGrad = ctx.createLinearGradient(x, y, x + w, y);
  jarGrad.addColorStop(0, 'rgba(224, 245, 255, 0.32)');
  jarGrad.addColorStop(0.35, 'rgba(205, 232, 244, 0.14)');
  jarGrad.addColorStop(1, 'rgba(224, 245, 255, 0.28)');
  ctx.fillStyle = jarGrad;
  ctx.strokeStyle = 'rgba(242, 250, 255, 0.62)';
  ctx.lineWidth = 1.6;
  roundedRectPath(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();

  // Jar neck & rim (y = 366..370)
  ctx.fillStyle = 'rgba(232, 246, 252, 0.36)';
  ctx.strokeStyle = 'rgba(245, 252, 255, 0.68)';
  ctx.lineWidth = 1.4;
  roundedRectPath(ctx, x + 7, y - 4, w - 14, 5, 2);
  ctx.fill();
  ctx.stroke();

  // Crisp vertical glass specular streak
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 6, y + 8);
  ctx.lineTo(x + 6, y + h - 9);
  ctx.stroke();

  // Paper "TIPS" label
  ctx.fillStyle = '#f4e6cc';
  roundedRectPath(ctx, cx - 15, y + 17, 30, 13, 2);
  ctx.fill();
  ctx.strokeStyle = '#c2a47a';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  ctx.fillStyle = '#3b2113';
  ctx.font = 'bold 8.5px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TIPS', cx, y + 23.8);

  // Subtle coin glint if cash > 0
  if (cash > 0) {
    const glint = Math.max(0, Math.sin(nowSec * 3.4));
    if (glint > 0.5) {
      ctx.fillStyle = `rgba(255, 242, 175, ${(glint - 0.5) * 1.4})`;
      ctx.beginPath();
      ctx.arc(x + w - 9, y + 9, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

/**
 * 3) Centerpiece Hero Craft Station (cx = 585, cy = 402, rx = 105, ry = 46)
 */
function drawHeroCraftStation(
  ctx: CanvasRenderingContext2D,
  state: CounterDrawState
): void {
  const { nowSec, run, craftBounce, hoverCraft, thermalMode } = state;
  const charge = clamp(run.brewCharge, 0, 10);
  const critReady = run.brewCharge === 9;
  const pulse = 0.5 + 0.5 * Math.sin(nowSec * (critReady ? 7.5 : 3.1));

  ctx.save();

  // Warm radial highlight aura behind hero craft station
  const auraRadius = hoverCraft ? 132 : 118;
  const auraAlpha = (hoverCraft ? 0.34 : 0.18) + pulse * (critReady ? 0.22 : 0.1);
  const auraGrad = ctx.createRadialGradient(HERO_CX, HERO_CY, 18, HERO_CX, HERO_CY, auraRadius);
  auraGrad.addColorStop(
    0,
    critReady
      ? `rgba(255, 224, 104, ${auraAlpha + 0.12})`
      : `rgba(255, 206, 128, ${auraAlpha})`
  );
  auraGrad.addColorStop(1, 'rgba(255, 206, 128, 0)');
  ctx.fillStyle = auraGrad;
  ctx.beginPath();
  ctx.arc(HERO_CX, HERO_CY, auraRadius, 0, Math.PI * 2);
  ctx.fill();

  // Brew Charge Ring (circular/elliptical arc around the board, 0..10)
  const ringRx = HERO_RX + 4;
  const ringRy = HERO_RY + 2;
  ctx.save();
  // Recessed dark track
  ctx.strokeStyle = hoverCraft ? 'rgba(255, 220, 150, 0.26)' : 'rgba(22, 10, 5, 0.58)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(HERO_CX, HERO_CY + 6, ringRx, ringRy, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Filled progress arc
  const fillRatio = charge / 10;
  if (fillRatio > 0) {
    const startAng = -Math.PI * 0.5;
    const endAng = startAng + fillRatio * Math.PI * 2;
    ctx.strokeStyle = critReady
      ? `rgba(255, 232, 112, ${0.78 + pulse * 0.22})`
      : hoverCraft
        ? '#ffd984'
        : '#ebb457';
    ctx.lineWidth = critReady ? 5.2 + pulse * 1.4 : 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(HERO_CX, HERO_CY + 6, ringRx, ringRy, 0, startAng, endAng);
    ctx.stroke();
  }
  ctx.restore();

  // Squash-and-stretch transform anchored at bottom of serving board
  const bounce = clamp(craftBounce, 0, 1);
  const sx = 1 + bounce * 0.16;
  const sy = 1 - bounce * 0.2;

  ctx.save();
  ctx.translate(HERO_CX, HERO_CY + 24);
  ctx.scale(sx, sy);
  ctx.translate(-HERO_CX, -(HERO_CY + 24));

  // Cast shadow beneath walnut serving board
  ctx.fillStyle = 'rgba(10, 4, 2, 0.65)';
  ctx.beginPath();
  ctx.ellipse(HERO_CX + 3, HERO_CY + 26, 98, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Raised walnut serving board with beveled edge
  const boardX = HERO_CX - 94;
  const boardY = HERO_CY + 2;
  const boardW = 188;
  const boardH = 22;

  // Thick beveled underside
  ctx.fillStyle = '#3a1b0e';
  roundedRectPath(ctx, boardX, boardY + 6, boardW, boardH, 9);
  ctx.fill();

  // Walnut top surface
  const boardGrad = ctx.createLinearGradient(boardX, boardY, boardX + boardW, boardY + boardH);
  boardGrad.addColorStop(0, '#965934');
  boardGrad.addColorStop(0.5, '#7e4626');
  boardGrad.addColorStop(1, '#5e3118');
  ctx.fillStyle = boardGrad;
  roundedRectPath(ctx, boardX, boardY, boardW, boardH, 9);
  ctx.fill();

  // Board bevel catchlight
  ctx.strokeStyle = hoverCraft ? 'rgba(255, 224, 165, 0.52)' : 'rgba(255, 208, 152, 0.28)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Subtle wood grain line on serving board
  ctx.strokeStyle = 'rgba(42, 18, 8, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(boardX + 14, boardY + 11);
  ctx.quadraticCurveTo(HERO_CX, boardY + 14, boardX + boardW - 14, boardY + 10);
  ctx.stroke();

  // --- Illustrated Ceramic Latte Mug on Saucer (left side of board) ---
  const mugX = HERO_CX - 43;
  const mugY = HERO_CY - 11;

  // Saucer shadow & porcelain saucer
  ctx.fillStyle = 'rgba(24, 10, 4, 0.35)';
  ctx.beginPath();
  ctx.ellipse(mugX, mugY + 21, 33, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const saucerGrad = ctx.createLinearGradient(mugX - 31, mugY + 14, mugX + 31, mugY + 23);
  saucerGrad.addColorStop(0, '#fbf3e4');
  saucerGrad.addColorStop(1, '#d8c5aa');
  ctx.fillStyle = saucerGrad;
  ctx.beginPath();
  ctx.ellipse(mugX, mugY + 18, 31, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(130, 105, 78, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Demitasse spoon resting on saucer
  ctx.strokeStyle = '#d4d9de';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(mugX + 12, mugY + 19);
  ctx.lineTo(mugX + 27, mugY + 15);
  ctx.stroke();
  ctx.fillStyle = '#e7ecf0';
  ctx.beginPath();
  ctx.ellipse(mugX + 27, mugY + 15, 3.8, 2, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Ceramic mug handle
  ctx.strokeStyle = '#efe2cc';
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.arc(mugX - 22, mugY + 4, 8, Math.PI * 0.5, Math.PI * 1.5);
  ctx.stroke();

  // Ceramic mug body
  const mugGrad = ctx.createLinearGradient(mugX - 22, mugY, mugX + 22, mugY);
  mugGrad.addColorStop(0, '#fcf5e8');
  mugGrad.addColorStop(0.55, '#efe2cc');
  mugGrad.addColorStop(1, '#cbb697');
  ctx.fillStyle = mugGrad;
  ctx.beginPath();
  ctx.moveTo(mugX - 22, mugY - 10);
  ctx.lineTo(mugX + 22, mugY - 10);
  ctx.quadraticCurveTo(mugX + 19, mugY + 17, mugX, mugY + 17);
  ctx.quadraticCurveTo(mugX - 19, mugY + 17, mugX - 22, mugY - 10);
  ctx.closePath();
  ctx.fill();

  // Espresso crema & latte-art rosetta/heart microfoam
  ctx.fillStyle = '#8b4e23';
  ctx.beginPath();
  ctx.ellipse(mugX, mugY - 10, 21, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f8eedc';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Microfoam rosetta / heart
  ctx.fillStyle = '#fff6e8';
  ctx.beginPath();
  ctx.arc(mugX - 3.8, mugY - 11.4, 3.8, 0, Math.PI * 2);
  ctx.arc(mugX + 3.8, mugY - 11.4, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(mugX - 7.2, mugY - 10.6);
  ctx.lineTo(mugX + 7.2, mugY - 10.6);
  ctx.lineTo(mugX, mugY - 5.2);
  ctx.closePath();
  ctx.fill();

  // Curling latte steam wisps
  drawSteamPlume(
    ctx,
    mugX,
    mugY - 16,
    46,
    5.5,
    nowSec,
    0.35,
    thermalMode ? 0.52 : 0.38,
    thermalMode ? 'rgba(255, 224, 152, 1)' : 'rgba(255, 246, 234, 1)'
  );

  // --- Artisan Toasted Sourdough Panini halved diagonally (right side of board) ---
  const panX = HERO_CX + 42;
  const panY = HERO_CY - 1;

  // Back half (slightly offset behind)
  drawPaniniHalf(ctx, panX + 9, panY - 6, 0.08, thermalMode);
  // Front half (foreground diagonal cut showing melted cheddar drip)
  drawPaniniHalf(ctx, panX - 7, panY + 3, -0.06, thermalMode);

  // Fresh basil/herb garnish sprig beside panini
  ctx.save();
  ctx.translate(panX + 31, panY + 9);
  ctx.fillStyle = '#4f8f45';
  ctx.beginPath();
  ctx.ellipse(-3, 0, 5.5, 2.8, -0.45, 0, Math.PI * 2);
  ctx.ellipse(3, -1, 5, 2.5, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore(); // end squash-and-stretch

  // Tag / Pill cue below board
  ctx.save();
  const pillW = critReady ? 108 : 122;
  const pillH = 20;
  const pillX = HERO_CX - pillW * 0.5;
  const pillY = HERO_CY + 34;

  ctx.fillStyle = critReady
    ? `rgba(68, 42, 8, ${0.86 + pulse * 0.12})`
    : `rgba(30, 15, 9, ${0.76 + (hoverCraft ? 0.14 : 0)})`;
  roundedRectPath(ctx, pillX, pillY, pillW, pillH, 10);
  ctx.fill();

  ctx.strokeStyle = critReady
    ? `rgba(255, 226, 94, ${0.75 + pulse * 0.25})`
    : `rgba(255, 214, 134, ${hoverCraft ? 0.72 : 0.38 + pulse * 0.2})`;
  ctx.lineWidth = critReady ? 1.6 : 1.1;
  ctx.stroke();

  ctx.fillStyle = critReady ? '#ffe97d' : '#f8dfb0';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(critReady ? 'CRIT READY!' : 'CLICK TO SERVE', HERO_CX, pillY + pillH * 0.5 + 0.5);
  ctx.restore();

  ctx.restore();
}

function drawPaniniHalf(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tilt: number,
  thermalMode: boolean
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);

  // Drop shadow on walnut board
  ctx.fillStyle = 'rgba(20, 8, 3, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 11, 31, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bottom toasted sourdough slice
  ctx.fillStyle = '#c47b33';
  ctx.beginPath();
  ctx.moveTo(-29, 9);
  ctx.lineTo(29, 9);
  ctx.lineTo(25, 2);
  ctx.lineTo(-25, 2);
  ctx.closePath();
  ctx.fill();

  // Herb & melted cheddar center layer
  ctx.fillStyle = '#4e8c48';
  ctx.fillRect(-23, -1, 46, 3);
  ctx.fillStyle = thermalMode ? '#ffbe42' : '#ffd257';
  ctx.fillRect(-25, -3, 50, 4.5);

  // Diagonal melted cheddar drips oozing over the cut face
  ctx.fillStyle = '#ffcb47';
  ctx.beginPath();
  ctx.moveTo(-14, 1);
  ctx.quadraticCurveTo(-11, 9, -8, 1);
  ctx.moveTo(4, 1);
  ctx.quadraticCurveTo(8, 10, 12, 1);
  ctx.fill();

  // Top toasted sourdough crown
  const crustGrad = ctx.createLinearGradient(-26, -15, 26, -1);
  crustGrad.addColorStop(0, '#e5a251');
  crustGrad.addColorStop(0.6, '#cf8436');
  crustGrad.addColorStop(1, '#a96223');
  ctx.fillStyle = crustGrad;
  ctx.beginPath();
  ctx.moveTo(-28, -2);
  ctx.lineTo(28, -2);
  ctx.quadraticCurveTo(22, -16, 0, -15);
  ctx.quadraticCurveTo(-22, -16, -28, -2);
  ctx.closePath();
  ctx.fill();

  // Crisp diagonal grill marks
  ctx.strokeStyle = '#53260c';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  for (let gx = -16; gx <= 16; gx += 10.5) {
    ctx.beginPath();
    ctx.moveTo(gx - 3.5, -12.5);
    ctx.lineTo(gx + 3.5, -3);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draws subtle floating coffee-aroma wisps drifting across the counter.
 */
function drawCounterAromaWisps(
  ctx: CanvasRenderingContext2D,
  W: number,
  nowSec: number,
  chaosStage: ChaosStage,
  thermalMode: boolean
): void {
  ctx.save();
  ctx.lineCap = 'round';
  const count = 6;
  const baseAlpha = 0.085 + chaosStage * 0.02;

  for (let i = 0; i < count; i++) {
    const cycle = (nowSec * 0.18 + i * 0.17) % 1;
    const alpha = Math.sin(cycle * Math.PI) * baseAlpha;
    if (alpha <= 0.006) continue;

    const anchorX = 110 + ((i * 155) % (W - 220)) + Math.sin(nowSec * 0.6 + i * 1.4) * 26;
    const startY = 392 - cycle * 32;
    const wave = Math.cos(nowSec * 1.4 + i * 2.1) * 14;

    ctx.globalAlpha = alpha;
    ctx.strokeStyle = thermalMode ? 'rgba(136, 255, 206, 1)' : 'rgba(255, 232, 196, 1)';
    ctx.lineWidth = 2.2 - cycle * 1.1;
    ctx.beginPath();
    ctx.moveTo(anchorX, startY);
    ctx.bezierCurveTo(
      anchorX + wave,
      startY - 12,
      anchorX - wave * 0.8,
      startY - 24,
      anchorX + wave * 0.45,
      startY - 36
    );
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Stage 4 (horseActive): levitating spinning croissants & ceramic mugs bobbing above the counter.
 */
function drawLevitatingFeverItems(ctx: CanvasRenderingContext2D, nowSec: number): void {
  const items: Array<{ x: number; baseY: number; kind: 'croissant' | 'mug'; speed: number; phase: number }> = [
    { x: 86, baseY: 344, kind: 'croissant', speed: 1.8, phase: 0.2 },
    { x: 256, baseY: 332, kind: 'mug', speed: -1.5, phase: 1.4 },
    { x: 462, baseY: 348, kind: 'croissant', speed: 2.1, phase: 2.6 },
    { x: 718, baseY: 334, kind: 'mug', speed: -1.9, phase: 3.9 },
    { x: 874, baseY: 346, kind: 'croissant', speed: 1.6, phase: 5.1 },
  ];

  ctx.save();
  for (const item of items) {
    const bobY = item.baseY + Math.sin(nowSec * 2.4 + item.phase) * 7;
    const spin = nowSec * item.speed + item.phase;

    // Golden-magenta levitation halo
    const aura = ctx.createRadialGradient(item.x, bobY, 2, item.x, bobY, 24);
    aura.addColorStop(0, 'rgba(255, 224, 118, 0.34)');
    aura.addColorStop(0.55, 'rgba(255, 98, 196, 0.22)');
    aura.addColorStop(1, 'rgba(255, 98, 196, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(item.x, bobY, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(item.x, bobY);
    ctx.rotate(spin);

    if (item.kind === 'croissant') {
      const cGrad = ctx.createLinearGradient(-11, -6, 11, 6);
      cGrad.addColorStop(0, '#f7c46a');
      cGrad.addColorStop(0.55, '#db872e');
      cGrad.addColorStop(1, '#9d4f16');
      ctx.fillStyle = cGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(115, 48, 10, 0.55)';
      ctx.lineWidth = 1.1;
      for (const rx of [-4, 0, 4]) {
        ctx.beginPath();
        ctx.arc(rx, 0, 4.6, -Math.PI * 0.4, Math.PI * 0.4);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255, 240, 195, 0.65)';
      ctx.beginPath();
      ctx.ellipse(-2, -2.2, 4.5, 1.6, -0.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Mini spinning porcelain latte mug
      ctx.strokeStyle = '#f6ead4';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(9, 0, 4.5, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.stroke();

      ctx.fillStyle = '#fbf2e2';
      roundedRectPath(ctx, -9, -9, 18, 18, 4);
      ctx.fill();

      ctx.fillStyle = '#8b4e23';
      ctx.beginPath();
      ctx.ellipse(0, -8, 8, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ff8ed2';
      ctx.beginPath();
      ctx.arc(0, 1, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Draws the counter, café equipment, and centerpiece hero craft station.
 */
export function drawCounterAndForeground(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  state: CounterDrawState
): CraftStationBox {
  const { chaosStage, horseActive } = state;

  drawMahoganyCounter(
    ctx,
    W,
    H,
    state.nowSec,
    state.stats.comboOverdrive,
    state.thermalMode,
    chaosStage,
    horseActive
  );

  drawEspressoMachine(ctx, state.run, state.nowSec, state.thermalMode);
  drawPastryCloche(ctx, state.run.stations.pastry_case > 0);
  drawPaniniPress(
    ctx,
    state.run.stations.panini_press > 0,
    state.nowSec,
    state.thermalMode
  );
  drawTipJar(ctx, state.run.cash, state.nowSec);
  drawCounterAromaWisps(ctx, W, state.nowSec, chaosStage, state.thermalMode);
  drawHeroCraftStation(ctx, state);

  if (horseActive) {
    drawLevitatingFeverItems(ctx, state.nowSec);
  }

  return {
    cx: HERO_CX,
    cy: HERO_CY,
    rx: HERO_RX,
    ry: HERO_RY,
  };
}

/**
 * Helper to draw an out-of-focus silhouetted pothos/fern leaf.
 */
function drawSilhouetteLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  width: number,
  angle: number,
  alpha: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Soft outer blur-like halo for shallow depth-of-field
  ctx.globalAlpha = alpha * 0.42;
  ctx.fillStyle = '#070a05';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.3, -width * 1.15, len * 0.78, -width * 0.72, len * 1.05, 0);
  ctx.bezierCurveTo(len * 0.78, width * 0.72, len * 0.3, width * 1.15, 0, 0);
  ctx.closePath();
  ctx.fill();

  // Core leaf silhouette
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#0e150b';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.32, -width, len * 0.76, -width * 0.62, len, 0);
  ctx.bezierCurveTo(len * 0.76, width * 0.62, len * 0.32, width, 0, 0);
  ctx.closePath();
  ctx.fill();

  // Subtle warm café catchlight along upper edge
  ctx.globalAlpha = alpha * 0.28;
  ctx.strokeStyle = '#536436';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(4, -1);
  ctx.quadraticCurveTo(len * 0.48, -width * 0.65, len * 0.92, -1);
  ctx.stroke();

  ctx.restore();
}

/**
 * 4) Foreground botanical corner framing, warm vignette, grain, and overdrive shimmer.
 */
export function drawForegroundFraming(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  nowSec: number,
  comboOverdrive: boolean,
  grainPattern: CanvasPattern | null
): void {
  ctx.save();

  // Out-of-focus silhouetted pothos/fern leaves in top-left & top-right corners
  const swayA = Math.sin(nowSec * 1.1) * 0.045;
  const swayB = Math.cos(nowSec * 0.9 + 1.2) * 0.05;

  // Top-left cluster
  drawSilhouetteLeaf(ctx, -12, -8, 128, 32, 0.38 + swayA, 0.72);
  drawSilhouetteLeaf(ctx, -8, 18, 110, 26, 0.74 + swayB, 0.68);
  drawSilhouetteLeaf(ctx, 26, -12, 96, 24, 0.16 - swayA, 0.65);
  drawSilhouetteLeaf(ctx, -10, 52, 86, 20, 1.05 + swayA * 1.2, 0.58);

  // Top-right cluster
  drawSilhouetteLeaf(ctx, W + 12, -8, 130, 32, Math.PI - 0.38 - swayB, 0.72);
  drawSilhouetteLeaf(ctx, W + 8, 20, 108, 26, Math.PI - 0.74 - swayA, 0.68);
  drawSilhouetteLeaf(ctx, W - 26, -12, 94, 24, Math.PI - 0.16 + swayB, 0.65);
  drawSilhouetteLeaf(ctx, W + 10, 52, 84, 20, Math.PI - 1.04 - swayB * 1.2, 0.58);

  // Soft warm edge vignette
  const cx = W * 0.5;
  const cy = H * 0.44;
  const outerR = Math.hypot(cx, cy) * 1.05;
  const vignette = ctx.createRadialGradient(cx, cy, outerR * 0.45, cx, cy, outerR);
  vignette.addColorStop(0, 'rgba(12, 5, 2, 0)');
  vignette.addColorStop(0.7, 'rgba(12, 5, 2, 0.14)');
  vignette.addColorStop(1, 'rgba(8, 3, 1, 0.52)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);

  // Optional film/paper grain overlay
  if (grainPattern !== null) {
    ctx.save();
    ctx.globalAlpha = 0.065;
    ctx.fillStyle = grainPattern;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // Subtle golden edge shimmer during comboOverdrive
  if (comboOverdrive) {
    const pulse = 0.5 + 0.5 * Math.sin(nowSec * 5.4);
    const shimmerAlpha = 0.14 + pulse * 0.14;
    const edgeGlow = ctx.createRadialGradient(cx, cy, outerR * 0.52, cx, cy, outerR);
    edgeGlow.addColorStop(0, 'rgba(255, 205, 92, 0)');
    edgeGlow.addColorStop(0.82, `rgba(255, 198, 84, ${shimmerAlpha * 0.45})`);
    edgeGlow.addColorStop(1, `rgba(255, 218, 118, ${shimmerAlpha})`);
    ctx.fillStyle = edgeGlow;
    ctx.fillRect(0, 0, W, H);

    // Crisp warm inner border shimmer
    ctx.strokeStyle = `rgba(255, 224, 130, ${0.18 + pulse * 0.18})`;
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, W - 3, H - 3);
  }

  ctx.restore();
}
