import type { ChaosStage } from '../types';

export interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

export interface DustMote {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
}

export interface EnvironmentDrawState {
  nowSec: number;
  shiftProgress: number; // 0..1
  comboOverdrive: boolean;
  thermalMode: boolean;
  sunlampCount: number;
  terrariumCount: number;
  solariumCount: number;
  roasteryCount: number;
  coldBrewCount: number;
  parallaxX: number; // -6..6
  parallaxY: number; // -4..4
  rainDrops: RainDrop[];
  dustMotes: DustMote[];
  activeBossName: string | null;
  chaosStage: ChaosStage;
  horseActive: boolean;
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

interface SkyStop {
  t: number;
  top: string;
  mid: string;
  horizon: string;
  haze: string;
  beamAlpha: number;
  windowGlow: number;
  rainAlpha: number;
  starAlpha: number;
  lampBoost: number;
}

interface SkySample {
  t: number;
  top: string;
  mid: string;
  horizon: string;
  haze: string;
  beamAlpha: number;
  windowGlow: number;
  rainAlpha: number;
  starAlpha: number;
  lampBoost: number;
}

interface SkylineBuilding {
  x: number;
  w: number;
  h: number;
  roof: 'flat' | 'gable' | 'spire' | 'step';
  seed: number;
}

const BASE_W = 960;
const BASE_H = 560;

const WIN_X = 120;
const WIN_Y = 82;
const WIN_W = 400;
const WIN_H = 228;
const WIN_ARCH_R = 54;

const SKY_STOPS: readonly SkyStop[] = [
  {
    t: 0.0,
    top: '#4e739e',
    mid: '#d58c52',
    horizon: '#fad486',
    haze: '#f4c686',
    beamAlpha: 0.16,
    windowGlow: 0.22,
    rainAlpha: 0.2,
    starAlpha: 0.0,
    lampBoost: 0.72
  },
  {
    t: 0.35,
    top: '#436992',
    mid: '#b68c6e',
    horizon: '#e8bf84',
    haze: '#d8b489',
    beamAlpha: 0.13,
    windowGlow: 0.38,
    rainAlpha: 0.28,
    starAlpha: 0.0,
    lampBoost: 0.85
  },
  {
    t: 0.7,
    top: '#2a2246',
    mid: '#9b4842',
    horizon: '#df7b48',
    haze: '#8e4c53',
    beamAlpha: 0.08,
    windowGlow: 0.78,
    rainAlpha: 0.44,
    starAlpha: 0.35,
    lampBoost: 1.0
  },
  {
    t: 1.0,
    top: '#0b1022',
    mid: '#18213d',
    horizon: '#2d2b4e',
    haze: '#232846',
    beamAlpha: 0.045,
    windowGlow: 0.96,
    rainAlpha: 0.58,
    starAlpha: 0.88,
    lampBoost: 1.15
  }
];

const FAR_BUILDINGS: readonly SkylineBuilding[] = [
  { x: 95, w: 54, h: 120, roof: 'flat', seed: 11 },
  { x: 145, w: 62, h: 148, roof: 'step', seed: 23 },
  { x: 204, w: 48, h: 112, roof: 'flat', seed: 37 },
  { x: 248, w: 68, h: 162, roof: 'spire', seed: 53 },
  { x: 312, w: 56, h: 126, roof: 'gable', seed: 71 },
  { x: 364, w: 64, h: 142, roof: 'flat', seed: 89 },
  { x: 424, w: 58, h: 118, roof: 'step', seed: 103 },
  { x: 478, w: 66, h: 138, roof: 'flat', seed: 127 }
];

const MID_BUILDINGS: readonly SkylineBuilding[] = [
  { x: 92, w: 60, h: 92, roof: 'gable', seed: 19 },
  { x: 148, w: 52, h: 114, roof: 'flat', seed: 31 },
  { x: 198, w: 64, h: 86, roof: 'flat', seed: 47 },
  { x: 258, w: 54, h: 124, roof: 'step', seed: 61 },
  { x: 308, w: 72, h: 98, roof: 'flat', seed: 79 },
  { x: 376, w: 56, h: 112, roof: 'gable', seed: 97 },
  { x: 428, w: 62, h: 88, roof: 'flat', seed: 113 },
  { x: 486, w: 62, h: 108, roof: 'flat', seed: 131 }
];

const NEAR_BUILDINGS: readonly SkylineBuilding[] = [
  { x: 98, w: 74, h: 62, roof: 'flat', seed: 7 },
  { x: 168, w: 64, h: 74, roof: 'gable', seed: 29 },
  { x: 230, w: 78, h: 56, roof: 'flat', seed: 43 },
  { x: 304, w: 68, h: 70, roof: 'flat', seed: 67 },
  { x: 370, w: 80, h: 60, roof: 'step', seed: 83 },
  { x: 448, w: 86, h: 68, roof: 'flat', seed: 107 }
];

function isHorseChaosActive(state: EnvironmentDrawState): boolean {
  return state.chaosStage >= 4 || state.horseActive;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function seededUnit(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function parseHex(hex: string): RgbColor {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const num = Number.parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

function lerpRgbCss(hexA: string, hexB: string, t: number, alpha = 1): string {
  const a = parseHex(hexA);
  const b = parseHex(hexB);
  const r = Math.round(lerp(a.r, b.r, t));
  const g = Math.round(lerp(a.g, b.g, t));
  const bl = Math.round(lerp(a.b, b.b, t));
  return alpha >= 0.999 ? `rgb(${r}, ${g}, ${bl})` : `rgba(${r}, ${g}, ${bl}, ${alpha})`;
}

function sampleSky(shiftProgress: number): SkySample {
  const t = clamp(shiftProgress, 0, 1);
  let lo = SKY_STOPS[0];
  let hi = SKY_STOPS[SKY_STOPS.length - 1];
  for (let i = 0; i < SKY_STOPS.length - 1; i++) {
    if (t >= SKY_STOPS[i].t && t <= SKY_STOPS[i + 1].t) {
      lo = SKY_STOPS[i];
      hi = SKY_STOPS[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, hi.t - lo.t);
  const localT = clamp((t - lo.t) / span, 0, 1);
  return {
    t,
    top: lerpRgbCss(lo.top, hi.top, localT),
    mid: lerpRgbCss(lo.mid, hi.mid, localT),
    horizon: lerpRgbCss(lo.horizon, hi.horizon, localT),
    haze: lerpRgbCss(lo.haze, hi.haze, localT),
    beamAlpha: lerp(lo.beamAlpha, hi.beamAlpha, localT),
    windowGlow: lerp(lo.windowGlow, hi.windowGlow, localT),
    rainAlpha: lerp(lo.rainAlpha, hi.rainAlpha, localT),
    starAlpha: lerp(lo.starAlpha, hi.starAlpha, localT),
    lampBoost: lerp(lo.lampBoost, hi.lampBoost, localT)
  };
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function archWindowPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  archR: number
): void {
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + archR);
  ctx.quadraticCurveTo(x, y, x + archR, y);
  ctx.lineTo(x + w - archR, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + archR);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

function drawPerspectiveArtPrint(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  yTopOuter: number,
  yTopInner: number,
  yBotOuter: number,
  yBotInner: number,
  variant: 'botanical' | 'espresso'
): void {
  ctx.save();
  // Outer drop shadow on angled wall
  ctx.fillStyle = 'rgba(12, 6, 4, 0.36)';
  ctx.beginPath();
  ctx.moveTo(x0 + 3, yTopOuter + 4);
  ctx.lineTo(x1 + 3, yTopInner + 4);
  ctx.lineTo(x1 + 3, yBotInner + 5);
  ctx.lineTo(x0 + 3, yBotOuter + 5);
  ctx.closePath();
  ctx.fill();

  // Walnut frame polygon
  ctx.fillStyle = '#3b2115';
  ctx.beginPath();
  ctx.moveTo(x0, yTopOuter);
  ctx.lineTo(x1, yTopInner);
  ctx.lineTo(x1, yBotInner);
  ctx.lineTo(x0, yBotOuter);
  ctx.closePath();
  ctx.fill();

  // Brass inner edge highlight
  ctx.strokeStyle = 'rgba(218, 174, 108, 0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Cream archival mat
  const insetX = 5;
  const insetY = 6;
  const mx0 = x0 + insetX;
  const mx1 = x1 - insetX;
  const my0t = yTopOuter + insetY + 1;
  const my1t = yTopInner + insetY;
  const my0b = yBotOuter - insetY - 1;
  const my1b = yBotInner - insetY;

  ctx.fillStyle = '#e7d7bd';
  ctx.beginPath();
  ctx.moveTo(mx0, my0t);
  ctx.lineTo(mx1, my1t);
  ctx.lineTo(mx1, my1b);
  ctx.lineTo(mx0, my0b);
  ctx.closePath();
  ctx.fill();

  const cx = (mx0 + mx1) * 0.5;
  const cy = (my0t + my1t + my0b + my1b) * 0.25;

  if (variant === 'botanical') {
    // Pressed coffee/fern stem
    ctx.strokeStyle = '#3b5c3b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 2, cy + 16);
    ctx.quadraticCurveTo(cx + 1, cy, cx + 2, cy - 16);
    ctx.stroke();

    ctx.fillStyle = '#4e754a';
    for (let i = -2; i <= 2; i++) {
      const ly = cy + i * 5;
      const side = i % 2 === 0 ? 1 : -1;
      ctx.beginPath();
      ctx.ellipse(cx + side * 6, ly, 5, 2.3, side * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#a83c32';
    ctx.beginPath();
    ctx.arc(cx - 3, cy - 3, 2, 0, Math.PI * 2);
    ctx.arc(cx + 4, cy + 4, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Vintage espresso cup & steam diagram
    ctx.fillStyle = '#4d2b1d';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 7, 9, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9b4a33';
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy - 3);
    ctx.lineTo(cx + 6, cy - 3);
    ctx.lineTo(cx + 4.5, cy + 6);
    ctx.lineTo(cx - 4.5, cy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#75533e';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - 2, cy - 6);
    ctx.quadraticCurveTo(cx - 5, cy - 11, cx - 1, cy - 15);
    ctx.moveTo(cx + 2, cy - 6);
    ctx.quadraticCurveTo(cx + 5, cy - 11, cx + 1, cy - 15);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBrickPier(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
  litFromRight: boolean
): void {
  const brickPalette = ['#7b3b28', '#8e4830', '#693121', '#975237', '#733726', '#83432d'];

  ctx.save();
  // Soft wall drop shadow
  ctx.fillStyle = 'rgba(12, 5, 3, 0.36)';
  ctx.fillRect(x + (litFromRight ? -3 : 3), y + 2, w + 1, h);

  // Recessed mortar bed
  ctx.fillStyle = '#3d241a';
  ctx.fillRect(x, y, w, h);

  // Clip brick courses inside pier bounds
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.clip();

  const rowH = 9.5;
  const mortar = 1.8;
  const brickW = 16;
  const rows = Math.ceil(h / rowH);

  for (let row = 0; row < rows; row++) {
    const by = y + row * rowH;
    const stagger = row % 2 === 0 ? 0 : -brickW * 0.5;
    for (let col = -1; col <= Math.ceil(w / brickW) + 1; col++) {
      const bx = x + stagger + col * brickW;
      const rnd = seededUnit(seed + row * 17 + col * 11);
      const colorIdx = Math.floor(rnd * brickPalette.length) % brickPalette.length;
      const tone = brickPalette[colorIdx] ?? '#7b3b28';

      ctx.fillStyle = tone;
      roundedRectPath(ctx, bx + mortar * 0.5, by + mortar * 0.5, brickW - mortar, rowH - mortar, 1);
      ctx.fill();

      // Subtle brick top highlight and lower bevel shadow
      ctx.fillStyle = `rgba(242, 186, 138, ${0.08 + rnd * 0.1})`;
      ctx.fillRect(bx + mortar, by + mortar * 0.5, brickW - mortar * 2, 1.3);
      ctx.fillStyle = 'rgba(18, 7, 4, 0.28)';
      ctx.fillRect(bx + mortar, by + rowH - mortar - 0.8, brickW - mortar * 2, 1.1);
    }
  }
  ctx.restore();

  // Edge bevel shading across the pier face
  const bevelGrad = ctx.createLinearGradient(x, y, x + w, y);
  if (litFromRight) {
    bevelGrad.addColorStop(0, 'rgba(14, 6, 3, 0.36)');
    bevelGrad.addColorStop(0.65, 'rgba(14, 6, 3, 0.04)');
    bevelGrad.addColorStop(1, 'rgba(245, 190, 140, 0.14)');
  } else {
    bevelGrad.addColorStop(0, 'rgba(245, 190, 140, 0.14)');
    bevelGrad.addColorStop(0.35, 'rgba(14, 6, 3, 0.04)');
    bevelGrad.addColorStop(1, 'rgba(14, 6, 3, 0.38)');
  }
  ctx.fillStyle = bevelGrad;
  ctx.fillRect(x, y, w, h);

  // Subtle limestone/terracotta cap & base trim
  ctx.fillStyle = '#5a3425';
  ctx.fillRect(x - 1.5, y, w + 3, 4);
  ctx.fillRect(x - 1.5, y + h - 4, w + 3, 4);
  ctx.fillStyle = 'rgba(222, 168, 122, 0.22)';
  ctx.fillRect(x - 1, y, w + 2, 1.2);
  ctx.restore();
}

function drawWindowBrickPiers(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number
): void {
  const backX = 85 + px * 0.25;
  const backTopY = 68 + py * 0.25;
  const wainscotTopY = 262 + py * 0.3;
  const winX = WIN_X + px * 0.25;

  const pierTopY = backTopY + 3;
  const pierH = wainscotTopY - 3 - pierTopY;

  const leftPierX = backX + 2;
  const leftPierW = Math.max(22, winX - 4 - leftPierX);
  drawBrickPier(ctx, leftPierX, pierTopY, leftPierW, pierH, 41, true);

  const rightPierX = winX + WIN_W + 4;
  const rightPierW = 26;
  drawBrickPier(ctx, rightPierX, pierTopY, rightPierW, pierH, 97, false);
}

function drawCeilingFan(
  ctx: CanvasRenderingContext2D,
  nowSec: number,
  px: number,
  py: number
): void {
  const backX = 85 + px * 0.25;
  const backRightX = 875 + px * 0.25;
  const backTopY = 68 + py * 0.25;

  const fanX = 312 + px * 0.52;
  const fanY = 28 + py * 0.32;
  const baseAngle = nowSec * 1.15;
  const rx = 50;
  const ry = 12;

  ctx.save();
  // Sweeping subtle light & shadow bands across ceiling plane
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(BASE_W, 0);
  ctx.lineTo(backRightX, backTopY);
  ctx.lineTo(backX, backTopY);
  ctx.closePath();
  ctx.clip();

  for (let i = 0; i < 4; i++) {
    const a = baseAngle + (i * Math.PI) / 2;
    const sweepR = 260;
    const sx = fanX + Math.cos(a) * sweepR;
    const sy = fanY + Math.sin(a) * sweepR * 0.26;
    const sx2 = fanX + Math.cos(a + 0.24) * sweepR;
    const sy2 = fanY + Math.sin(a + 0.24) * sweepR * 0.26;

    const shadowBand = ctx.createLinearGradient(fanX, fanY, sx, sy);
    shadowBand.addColorStop(0, 'rgba(8, 3, 2, 0.2)');
    shadowBand.addColorStop(1, 'rgba(8, 3, 2, 0)');
    ctx.fillStyle = shadowBand;
    ctx.beginPath();
    ctx.moveTo(fanX, fanY);
    ctx.lineTo(sx, sy);
    ctx.lineTo(sx2, sy2);
    ctx.closePath();
    ctx.fill();

    // Faint warm bounce highlight trailing the blade edge
    const lightAngle = a - 0.14;
    const lx = fanX + Math.cos(lightAngle) * sweepR * 0.78;
    const ly = fanY + Math.sin(lightAngle) * sweepR * 0.2;
    ctx.strokeStyle = 'rgba(255, 206, 140, 0.055)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(fanX, fanY);
    ctx.lineTo(lx, ly);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  // Ceiling canopy & antique brass downrod
  ctx.fillStyle = '#5c391c';
  ctx.beginPath();
  ctx.ellipse(fanX, 5, 11, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#8b5c2d';
  ctx.fillRect(fanX - 2, 5, 4, fanY - 12);

  // Build sorted blades (back blades behind motor, front blades in front)
  const blades: Array<{ angle: number; depth: number }> = [];
  for (let i = 0; i < 4; i++) {
    const a = baseAngle + (i * Math.PI) / 2;
    blades.push({ angle: a, depth: Math.sin(a) });
  }
  blades.sort((a, b) => a.depth - b.depth);

  const drawBlade = (angle: number): void => {
    const tipX = fanX + Math.cos(angle) * rx;
    const tipY = fanY + Math.sin(angle) * ry;
    const perpX = -Math.sin(angle);
    const perpY = Math.cos(angle) * (ry / rx);
    const rootHalf = 2.8;
    const tipHalf = 6.2 * (0.65 + 0.35 * Math.abs(Math.cos(angle)));

    // Brass blade iron
    ctx.strokeStyle = '#9a6833';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(fanX, fanY);
    ctx.lineTo(lerp(fanX, tipX, 0.3), lerp(fanY, tipY, 0.3));
    ctx.stroke();

    // Walnut paddle blade
    ctx.fillStyle = Math.sin(angle) >= 0 ? '#4d2b1a' : '#381e12';
    ctx.beginPath();
    ctx.moveTo(lerp(fanX, tipX, 0.22) + perpX * rootHalf, lerp(fanY, tipY, 0.22) + perpY * rootHalf);
    ctx.lineTo(tipX + perpX * tipHalf, tipY + perpY * tipHalf);
    ctx.lineTo(tipX - perpX * tipHalf, tipY - perpY * tipHalf);
    ctx.lineTo(lerp(fanX, tipX, 0.22) - perpX * rootHalf, lerp(fanY, tipY, 0.22) - perpY * rootHalf);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(204, 146, 94, 0.28)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  };

  for (const b of blades) {
    if (b.depth < 0) drawBlade(b.angle);
  }

  // Brass motor housing
  const motorGrad = ctx.createLinearGradient(fanX - 13, fanY - 6, fanX + 13, fanY + 7);
  motorGrad.addColorStop(0, '#c89147');
  motorGrad.addColorStop(0.55, '#8c5a27');
  motorGrad.addColorStop(1, '#4f3013');
  ctx.fillStyle = motorGrad;
  ctx.beginPath();
  ctx.ellipse(fanX, fanY, 13, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Warm frosted finial glow underneath
  ctx.fillStyle = 'rgba(255, 224, 158, 0.72)';
  ctx.beginPath();
  ctx.ellipse(fanX, fanY + 6, 5.5, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  for (const b of blades) {
    if (b.depth >= 0) drawBlade(b.angle);
  }
  ctx.restore();
}

function drawRoomShell(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number
): void {
  const backX = 85 + px * 0.25;
  const backRightX = 875 + px * 0.25;
  const backW = backRightX - backX;
  const backTopY = 68 + py * 0.25;
  const wainscotTopY = 262 + py * 0.3;
  const floorY = 392 + py * 0.3;

  // Back wall upper warm matte plaster (y = 68..262)
  const plasterGrad = ctx.createLinearGradient(0, backTopY, 0, wainscotTopY);
  plasterGrad.addColorStop(0, '#5a3a2a');
  plasterGrad.addColorStop(0.45, '#734a35');
  plasterGrad.addColorStop(1, '#583726');
  ctx.fillStyle = plasterGrad;
  ctx.fillRect(backX, backTopY, backW, wainscotTopY - backTopY);

  // Subtle plaster warm glow & mottling
  const plasterSpot = ctx.createRadialGradient(340, 175, 25, 340, 175, 420);
  plasterSpot.addColorStop(0, 'rgba(245, 198, 145, 0.14)');
  plasterSpot.addColorStop(1, 'rgba(20, 10, 8, 0.22)');
  ctx.fillStyle = plasterSpot;
  ctx.fillRect(backX, backTopY, backW, wainscotTopY - backTopY);

  // Back wall tongue-and-groove walnut wainscoting (y = 262..392)
  const wainGrad = ctx.createLinearGradient(0, wainscotTopY, 0, floorY);
  wainGrad.addColorStop(0, '#442619');
  wainGrad.addColorStop(0.6, '#361d13');
  wainGrad.addColorStop(1, '#22110b');
  ctx.fillStyle = wainGrad;
  ctx.fillRect(backX, wainscotTopY, backW, floorY - wainscotTopY);

  // Vertical tongue-and-groove grooves on back wall
  for (let gx = backX + 12; gx < backRightX; gx += 16) {
    ctx.fillStyle = 'rgba(18, 8, 4, 0.42)';
    ctx.fillRect(gx, wainscotTopY + 6, 1.5, floorY - wainscotTopY - 8);
    ctx.fillStyle = 'rgba(155, 102, 68, 0.14)';
    ctx.fillRect(gx + 1.5, wainscotTopY + 6, 1, floorY - wainscotTopY - 8);
  }

  // Chair rail molding across back wall
  ctx.fillStyle = '#5f3724';
  ctx.fillRect(backX, wainscotTopY - 4, backW, 8);
  ctx.fillStyle = '#855237';
  ctx.fillRect(backX, wainscotTopY - 4, backW, 2);
  ctx.fillStyle = 'rgba(15, 7, 4, 0.45)';
  ctx.fillRect(backX, wainscotTopY + 4, backW, 4);

  // Perspective Left Wall (x = 0..backX)
  const leftUpperGrad = ctx.createLinearGradient(0, 0, backX, 0);
  leftUpperGrad.addColorStop(0, '#2e1b13');
  leftUpperGrad.addColorStop(1, '#472a1d');
  ctx.fillStyle = leftUpperGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(backX, backTopY);
  ctx.lineTo(backX, wainscotTopY);
  ctx.lineTo(0, 290 + py * 0.5);
  ctx.closePath();
  ctx.fill();

  const leftWainGrad = ctx.createLinearGradient(0, 290, backX, wainscotTopY);
  leftWainGrad.addColorStop(0, '#25140d');
  leftWainGrad.addColorStop(1, '#341c12');
  ctx.fillStyle = leftWainGrad;
  ctx.beginPath();
  ctx.moveTo(0, 290 + py * 0.5);
  ctx.lineTo(backX, wainscotTopY);
  ctx.lineTo(backX, floorY);
  ctx.lineTo(0, 415 + py * 0.5);
  ctx.closePath();
  ctx.fill();

  // Perspective wainscoting grooves on left wall
  for (let i = 1; i <= 4; i++) {
    const t = i / 5;
    const gx = lerp(0, backX, t);
    const topY = lerp(290 + py * 0.5, wainscotTopY, t);
    const botY = lerp(415 + py * 0.5, floorY, t);
    ctx.strokeStyle = 'rgba(14, 6, 4, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(gx, topY + 4);
    ctx.lineTo(gx, botY);
    ctx.stroke();
  }

  // Left wall chair rail receding in perspective
  ctx.strokeStyle = '#683c27';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 290 + py * 0.5);
  ctx.lineTo(backX, wainscotTopY);
  ctx.stroke();

  // Framed vintage botanical & espresso prints on left wall
  drawPerspectiveArtPrint(
    ctx,
    12,
    46,
    112 + py * 0.45,
    124 + py * 0.35,
    194 + py * 0.45,
    192 + py * 0.35,
    'botanical'
  );
  drawPerspectiveArtPrint(
    ctx,
    52,
    78,
    134 + py * 0.35,
    144 + py * 0.28,
    202 + py * 0.35,
    200 + py * 0.28,
    'espresso'
  );

  // Perspective Right Wall (x = backRightX..BASE_W)
  const rightUpperGrad = ctx.createLinearGradient(backRightX, 0, BASE_W, 0);
  rightUpperGrad.addColorStop(0, '#44281c');
  rightUpperGrad.addColorStop(1, '#28160f');
  ctx.fillStyle = rightUpperGrad;
  ctx.beginPath();
  ctx.moveTo(backRightX, backTopY);
  ctx.lineTo(BASE_W, 0);
  ctx.lineTo(BASE_W, 290 + py * 0.5);
  ctx.lineTo(backRightX, wainscotTopY);
  ctx.closePath();
  ctx.fill();

  const rightWainGrad = ctx.createLinearGradient(backRightX, 0, BASE_W, 0);
  rightWainGrad.addColorStop(0, '#321a11');
  rightWainGrad.addColorStop(1, '#1e0f0a');
  ctx.fillStyle = rightWainGrad;
  ctx.beginPath();
  ctx.moveTo(backRightX, wainscotTopY);
  ctx.lineTo(BASE_W, 290 + py * 0.5);
  ctx.lineTo(BASE_W, 415 + py * 0.5);
  ctx.lineTo(backRightX, floorY);
  ctx.closePath();
  ctx.fill();

  for (let i = 1; i <= 4; i++) {
    const t = i / 5;
    const gx = lerp(backRightX, BASE_W, t);
    const topY = lerp(wainscotTopY, 290 + py * 0.5, t);
    const botY = lerp(floorY, 415 + py * 0.5, t);
    ctx.strokeStyle = 'rgba(12, 5, 3, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(gx, topY + 4);
    ctx.lineTo(gx, botY);
    ctx.stroke();
  }

  ctx.strokeStyle = '#603723';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(backRightX, wainscotTopY);
  ctx.lineTo(BASE_W, 290 + py * 0.5);
  ctx.stroke();

  // Ceiling plane (y = 0..72 receding to backTopY)
  const ceilingGrad = ctx.createLinearGradient(0, 0, 0, backTopY + 6);
  ceilingGrad.addColorStop(0, '#1d110c');
  ceilingGrad.addColorStop(1, '#311c14');
  ctx.fillStyle = ceilingGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(BASE_W, 0);
  ctx.lineTo(backRightX, backTopY);
  ctx.lineTo(backX, backTopY);
  ctx.closePath();
  ctx.fill();

  // Angled 2.5D ceiling timber rafters receding toward the back wall
  const rafterCount = 7;
  for (let i = 0; i < rafterCount; i++) {
    const t = i / (rafterCount - 1);
    const frontX = lerp(60, BASE_W - 60, t) + px * 0.7;
    const backRx = lerp(backX + 36, backRightX - 36, t);
    const beamHalfFront = 11;
    const beamHalfBack = 5.5;

    // Rafter drop shadow on ceiling
    ctx.fillStyle = 'rgba(10, 4, 2, 0.42)';
    ctx.beginPath();
    ctx.moveTo(frontX - beamHalfFront + 4, 0);
    ctx.lineTo(frontX + beamHalfFront + 5, 0);
    ctx.lineTo(backRx + beamHalfBack + 3, backTopY + 2);
    ctx.lineTo(backRx - beamHalfBack + 3, backTopY + 2);
    ctx.closePath();
    ctx.fill();

    // Rafter underside & side bevel
    const beamGrad = ctx.createLinearGradient(frontX - beamHalfFront, 0, frontX + beamHalfFront, 0);
    beamGrad.addColorStop(0, '#4b2b1b');
    beamGrad.addColorStop(0.55, '#643a24');
    beamGrad.addColorStop(1, '#2b160e');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(frontX - beamHalfFront, 0);
    ctx.lineTo(frontX + beamHalfFront, 0);
    ctx.lineTo(backRx + beamHalfBack, backTopY);
    ctx.lineTo(backRx - beamHalfBack, backTopY);
    ctx.closePath();
    ctx.fill();
  }

  // Crown beam along the back wall top seam
  ctx.fillStyle = '#3b2014';
  ctx.fillRect(backX, backTopY - 4, backW, 9);
  ctx.fillStyle = '#603824';
  ctx.fillRect(backX, backTopY - 4, backW, 2);

  // Ambient occlusion corners (left corner, right corner, ceiling-wall shadow)
  const leftAo = ctx.createLinearGradient(backX - 18, 0, backX + 24, 0);
  leftAo.addColorStop(0, 'rgba(12, 5, 3, 0.35)');
  leftAo.addColorStop(0.42, 'rgba(12, 5, 3, 0.45)');
  leftAo.addColorStop(1, 'rgba(12, 5, 3, 0)');
  ctx.fillStyle = leftAo;
  ctx.fillRect(backX - 18, backTopY, 42, floorY - backTopY);

  const rightAo = ctx.createLinearGradient(backRightX - 24, 0, backRightX + 18, 0);
  rightAo.addColorStop(0, 'rgba(12, 5, 3, 0)');
  rightAo.addColorStop(0.58, 'rgba(12, 5, 3, 0.48)');
  rightAo.addColorStop(1, 'rgba(12, 5, 3, 0.35)');
  ctx.fillStyle = rightAo;
  ctx.fillRect(backRightX - 24, backTopY, 42, floorY - backTopY);

  const ceilAo = ctx.createLinearGradient(0, backTopY + 3, 0, backTopY + 26);
  ceilAo.addColorStop(0, 'rgba(12, 5, 3, 0.38)');
  ceilAo.addColorStop(1, 'rgba(12, 5, 3, 0)');
  ctx.fillStyle = ceilAo;
  ctx.fillRect(backX, backTopY + 3, backW, 24);
}

function drawBuildingLayer(
  ctx: CanvasRenderingContext2D,
  buildings: readonly SkylineBuilding[],
  baseY: number,
  shiftX: number,
  silhouetteColor: string,
  windowAlpha: number,
  windowScale: number,
  nowSec: number,
  showAmberEyes: boolean
): void {
  for (const b of buildings) {
    const bx = b.x + shiftX;
    const top = baseY - b.h;
    ctx.fillStyle = silhouetteColor;
    ctx.fillRect(bx, top, b.w, b.h);

    if (b.roof === 'gable') {
      ctx.beginPath();
      ctx.moveTo(bx - 2, top);
      ctx.lineTo(bx + b.w * 0.5, top - 14);
      ctx.lineTo(bx + b.w + 2, top);
      ctx.closePath();
      ctx.fill();
    } else if (b.roof === 'spire') {
      ctx.fillRect(bx + b.w * 0.32, top - 10, b.w * 0.36, 10);
      ctx.fillRect(bx + b.w * 0.47, top - 24, 3, 14);
    } else if (b.roof === 'step') {
      ctx.fillRect(bx + b.w * 0.16, top - 8, b.w * 0.68, 8);
    }

    const stepX = Math.round(11 * windowScale);
    const stepY = Math.round(13 * windowScale);
    const winW = Math.max(3, Math.round(5 * windowScale));
    const winH = Math.max(4, Math.round(6.5 * windowScale));
    for (let wy = top + 10; wy < baseY - 14; wy += stepY) {
      for (let wx = bx + 7; wx < bx + b.w - 9; wx += stepX) {
        const rnd = seededUnit(b.seed * 17 + wx * 3 + wy * 7);
        if (rnd > 0.38) {
          if (windowAlpha > 0.04) {
            const warmTint = rnd > 0.84 ? '255, 166, 108' : '255, 212, 128';
            ctx.fillStyle = `rgba(${warmTint}, ${windowAlpha * (0.55 + rnd * 0.45)})`;
            ctx.fillRect(wx, wy, winW, winH);
          }
        } else if (showAmberEyes && rnd > 0.24 && rnd < 0.33) {
          // Stage 2+: subtle pairs of tiny glowing amber eyes peeking from dark windows
          const blinkWave = Math.sin(nowSec * 1.45 + b.seed + wx * 0.3 + wy * 0.2);
          if (blinkWave > -0.78) {
            const eyeAlpha = clamp(0.45 + 0.35 * blinkWave, 0.2, 0.85);
            const eyeY = wy + winH * 0.55;
            const eyeCx = wx + winW * 0.5;
            ctx.fillStyle = `rgba(255, 184, 68, ${eyeAlpha})`;
            ctx.beginPath();
            ctx.arc(eyeCx - 1.3, eyeY, 0.85, 0, Math.PI * 2);
            ctx.arc(eyeCx + 1.3, eyeY, 0.85, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
  }
}

interface NeonSignConfig {
  text: string;
  stroke: string;
  core: string;
  glowRgb: string;
  alpha: number;
}

function getNeonSignConfig(state: EnvironmentDrawState): NeonSignConfig {
  const { nowSec } = state;

  if (isHorseChaosActive(state)) {
    const words = ['HORSE', 'NEIGH', 'ESPRESSO'] as const;
    const palettes = [
      { stroke: '#ff52dc', core: '#ffe6fa', glowRgb: '255, 82, 220' },
      { stroke: '#ffd447', core: '#fff8d4', glowRgb: '255, 212, 71' },
      { stroke: '#4cf7c8', core: '#e2fff6', glowRgb: '76, 247, 200' }
    ] as const;
    const idx = Math.floor(nowSec * 1.45) % words.length;
    const pIdx = Math.floor(nowSec * 2.3) % palettes.length;
    const pal = palettes[pIdx] ?? palettes[0];
    const buzz = 0.82 + 0.18 * Math.sin(nowSec * 19.0);
    return {
      text: words[idx] ?? 'HORSE',
      stroke: pal.stroke,
      core: pal.core,
      glowRgb: pal.glowRgb,
      alpha: buzz
    };
  }

  if (state.chaosStage >= 3) {
    const pulse = 0.86 + 0.14 * Math.sin(nowSec * 2.8);
    return {
      text: 'SHED',
      stroke: '#3cf096',
      core: '#dcffed',
      glowRgb: '60, 240, 150',
      alpha: pulse
    };
  }

  if (state.chaosStage >= 2) {
    const phase = (nowSec * 0.42) % 2;
    const word = phase < 1 ? 'WARM' : 'BASK';
    const edgeDist = Math.min(phase % 1, 1 - (phase % 1));
    const flickerDip = edgeDist < 0.08 ? 0.45 + 0.5 * Math.sin(nowSec * 42) : 1.0;
    const microFlicker = Math.sin(nowSec * 17.3) > 0.94 ? 0.62 : 1.0;
    return {
      text: word,
      stroke: '#ffb844',
      core: '#fff1c6',
      glowRgb: '255, 184, 68',
      alpha: clamp(0.92 * flickerDip * microFlicker, 0.35, 1)
    };
  }

  return {
    text: 'OPEN',
    stroke: '#ff8a5b',
    core: '#ffe6cf',
    glowRgb: '255, 138, 91',
    alpha: 0.92 + 0.08 * Math.sin(nowSec * 3.4)
  };
}

function drawTrafficBokeh(
  ctx: CanvasRenderingContext2D,
  nowSec: number,
  winX: number,
  baseLine: number,
  windowGlow: number,
  px: number
): void {
  const streetBrightness = 0.35 + windowGlow * 0.65;
  const cars = [
    { speed: 58, offset: 40, dir: 1 as const, yOff: 12, hue: '255, 240, 198', isHeadlight: true },
    { speed: 46, offset: 210, dir: -1 as const, yOff: 16, hue: '255, 74, 88', isHeadlight: false },
    { speed: 72, offset: 330, dir: 1 as const, yOff: 14, hue: '255, 224, 168', isHeadlight: true },
    { speed: 52, offset: 120, dir: -1 as const, yOff: 10, hue: '255, 88, 102', isHeadlight: false }
  ];

  const span = WIN_W + 140;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const car of cars) {
    const raw = (nowSec * car.speed + car.offset) % span;
    const cx =
      car.dir === 1
        ? winX - 70 + raw + px * 0.78
        : winX + WIN_W + 70 - raw + px * 0.78;
    const cy = baseLine - car.yOff;
    const streakLen = car.isHeadlight ? 44 : 36;
    const tailX = cx - car.dir * streakLen;

    // Horizontal motion-blur bokeh streak
    const streakGrad = ctx.createLinearGradient(cx, cy, tailX, cy);
    streakGrad.addColorStop(0, `rgba(${car.hue}, ${0.52 * streetBrightness})`);
    streakGrad.addColorStop(0.4, `rgba(${car.hue}, ${0.24 * streetBrightness})`);
    streakGrad.addColorStop(1, `rgba(${car.hue}, 0)`);
    ctx.strokeStyle = streakGrad;
    ctx.lineWidth = car.isHeadlight ? 5.5 : 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(tailX, cy);
    ctx.stroke();

    // Twin soft bokeh lamp orbs + wet-asphalt reflection smear
    for (const dx of [-5, 5]) {
      const ox = cx + dx;
      const orb = ctx.createRadialGradient(ox, cy, 0.5, ox, cy, 8.5);
      orb.addColorStop(0, `rgba(255, 248, 232, ${0.72 * streetBrightness})`);
      orb.addColorStop(0.4, `rgba(${car.hue}, ${0.42 * streetBrightness})`);
      orb.addColorStop(1, `rgba(${car.hue}, 0)`);
      ctx.fillStyle = orb;
      ctx.beginPath();
      ctx.arc(ox, cy, 8.5, 0, Math.PI * 2);
      ctx.fill();

      // Wet street vertical reflection
      const wet = ctx.createLinearGradient(ox, cy + 2, ox, baseLine);
      wet.addColorStop(0, `rgba(${car.hue}, ${0.24 * streetBrightness})`);
      wet.addColorStop(1, `rgba(${car.hue}, 0)`);
      ctx.fillStyle = wet;
      ctx.fillRect(ox - 2.5, cy + 2, 5, baseLine - cy - 2);
    }
  }
  ctx.restore();
}

function drawWindowNeonSign(
  ctx: CanvasRenderingContext2D,
  winX: number,
  winY: number,
  config: NeonSignConfig
): void {
  const signCx = winX + WIN_W * 0.5;
  const signW = config.text.length >= 7 ? 102 : 84;
  const signH = 28;
  const signX = signCx - signW * 0.5;
  const signY = winY + 26;

  ctx.save();
  // Hanging dark chains from window arch
  ctx.strokeStyle = '#1d1216';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(signX + 14, winY + 4);
  ctx.lineTo(signX + 14, signY);
  ctx.moveTo(signX + signW - 14, winY + 4);
  ctx.lineTo(signX + signW - 14, signY);
  ctx.stroke();

  // Translucent dark transformer sign plate
  ctx.fillStyle = 'rgba(16, 10, 16, 0.78)';
  roundedRectPath(ctx, signX, signY, signW, signH, 6);
  ctx.fill();
  ctx.strokeStyle = '#2d1c22';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Ambient neon halo onto upper window pane & frame
  ctx.globalCompositeOperation = 'lighter';
  const halo = ctx.createRadialGradient(
    signCx,
    signY + signH * 0.5,
    4,
    signCx,
    signY + signH * 0.5,
    78
  );
  halo.addColorStop(0, `rgba(${config.glowRgb}, ${0.36 * config.alpha})`);
  halo.addColorStop(0.5, `rgba(${config.glowRgb}, ${0.14 * config.alpha})`);
  halo.addColorStop(1, `rgba(${config.glowRgb}, 0)`);
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(signCx, signY + signH * 0.5, 78, 0, Math.PI * 2);
  ctx.fill();

  // Neon outer border tube (soft bloom + bright inner tube)
  ctx.globalAlpha = config.alpha;
  roundedRectPath(ctx, signX + 3, signY + 3, signW - 6, signH - 6, 4);
  ctx.strokeStyle = `rgba(${config.glowRgb}, 0.45)`;
  ctx.lineWidth = 4.2;
  ctx.stroke();

  ctx.strokeStyle = config.stroke;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Neon lettering
  const fontSize = config.text.length >= 7 ? 11.5 : 13.5;
  ctx.font = `bold ${fontSize}px "Courier New", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.strokeStyle = `rgba(${config.glowRgb}, 0.52)`;
  ctx.lineWidth = 4;
  ctx.strokeText(config.text, signCx, signY + signH * 0.52);

  ctx.fillStyle = config.stroke;
  ctx.fillText(config.text, signCx, signY + signH * 0.52);

  ctx.fillStyle = config.core;
  ctx.globalAlpha = config.alpha * 0.88;
  ctx.fillText(config.text, signCx, signY + signH * 0.52);
  ctx.restore();
}

function drawWetSillReflections(
  ctx: CanvasRenderingContext2D,
  nowSec: number,
  winX: number,
  winY: number,
  neonConfig: NeonSignConfig,
  windowGlow: number
): void {
  const sillY = winY + WIN_H - 3;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Glossy wet sheen along the sill top bevel
  const sheen = ctx.createLinearGradient(winX - 10, sillY, winX + WIN_W + 10, sillY);
  sheen.addColorStop(0, 'rgba(200, 224, 255, 0.04)');
  sheen.addColorStop(0.5, 'rgba(220, 236, 255, 0.16)');
  sheen.addColorStop(1, 'rgba(200, 224, 255, 0.04)');
  ctx.fillStyle = sheen;
  ctx.fillRect(winX - 10, sillY, WIN_W + 20, 3.5);

  // Shimmering reflection of the hanging window neon sign
  const centerSillX = winX + WIN_W * 0.5;
  const centerGlow = ctx.createLinearGradient(centerSillX - 65, sillY, centerSillX + 65, sillY);
  centerGlow.addColorStop(0, `rgba(${neonConfig.glowRgb}, 0)`);
  centerGlow.addColorStop(0.5, `rgba(${neonConfig.glowRgb}, ${0.34 * neonConfig.alpha})`);
  centerGlow.addColorStop(1, `rgba(${neonConfig.glowRgb}, 0)`);
  ctx.fillStyle = centerGlow;
  ctx.fillRect(centerSillX - 65, sillY, 130, 4.5);

  // Shimmering reflection of the distant coral CAFE neon on right side of sill
  const cafeX = winX + 324;
  const cafeAlpha = (0.14 + windowGlow * 0.2) * (0.85 + 0.15 * Math.sin(nowSec * 3.1));
  const cafeGlow = ctx.createLinearGradient(cafeX - 42, sillY, cafeX + 42, sillY);
  cafeGlow.addColorStop(0, 'rgba(255, 108, 126, 0)');
  cafeGlow.addColorStop(0.5, `rgba(255, 118, 136, ${cafeAlpha})`);
  cafeGlow.addColorStop(1, 'rgba(255, 108, 126, 0)');
  ctx.fillStyle = cafeGlow;
  ctx.fillRect(cafeX - 42, sillY, 84, 4);

  // Animated raindrop ripple glints across the wet sill
  for (let i = 0; i < 10; i++) {
    const rx = winX + 18 + i * 39 + Math.sin(nowSec * 1.4 + i) * 4;
    const shimmer = 0.25 + 0.75 * Math.max(0, Math.sin(nowSec * 4.2 + i * 1.7));
    const useCoral = i >= 6;
    ctx.fillStyle = useCoral
      ? `rgba(255, 152, 162, ${0.26 * shimmer})`
      : `rgba(${neonConfig.glowRgb}, ${0.32 * shimmer * neonConfig.alpha})`;
    ctx.fillRect(rx, sillY + 0.5, 14 + (i % 3) * 5, 1.8);
  }
  ctx.restore();
}

function drawBayWindowAndSky(
  ctx: CanvasRenderingContext2D,
  state: EnvironmentDrawState,
  sky: SkySample,
  px: number,
  py: number
): void {
  const winX = WIN_X + px * 0.25;
  const winY = WIN_Y + py * 0.25;

  // Recessed outer wall reveal shadow & beveled oak frame thickness
  ctx.save();
  ctx.fillStyle = 'rgba(14, 7, 4, 0.5)';
  archWindowPath(ctx, winX - 8, winY - 6, WIN_W + 16, WIN_H + 10, WIN_ARCH_R + 4);
  ctx.fill();
  ctx.restore();

  // Clip interior of arched bay window
  ctx.save();
  archWindowPath(ctx, winX, winY, WIN_W, WIN_H, WIN_ARCH_R);
  ctx.clip();

  // Sky gradient
  const skyGrad = ctx.createLinearGradient(0, winY, 0, winY + WIN_H);
  skyGrad.addColorStop(0, sky.top);
  skyGrad.addColorStop(0.54, sky.mid);
  skyGrad.addColorStop(1, sky.horizon);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(winX, winY, WIN_W, WIN_H);

  // Subtle stars at dusk/night
  if (sky.starAlpha > 0.04) {
    for (let i = 0; i < 24; i++) {
      const sx = winX + 14 + seededUnit(i * 19 + 3) * (WIN_W - 28);
      const sy = winY + 12 + seededUnit(i * 29 + 7) * 95;
      const twinkle = 0.6 + 0.4 * Math.sin(state.nowSec * 2.2 + i * 1.7);
      ctx.fillStyle = `rgba(235, 242, 255, ${sky.starAlpha * twinkle * 0.7})`;
      ctx.fillRect(sx, sy, 1.5, 1.5);
    }
  }

  // Sun / moon atmospheric halo
  const orbX = winX + lerp(76, WIN_W - 84, sky.t) + px * 0.2;
  const orbY = winY + lerp(58, 128, sky.t) + py * 0.2;
  const orbGrad = ctx.createRadialGradient(orbX, orbY, 4, orbX, orbY, 92);
  orbGrad.addColorStop(
    0,
    sky.t < 0.74 ? 'rgba(255, 232, 168, 0.72)' : 'rgba(182, 206, 255, 0.36)'
  );
  orbGrad.addColorStop(1, 'rgba(255, 200, 120, 0)');
  ctx.fillStyle = orbGrad;
  ctx.fillRect(winX, winY, WIN_W, WIN_H);

  // Soft drifting clouds
  ctx.fillStyle = sky.t < 0.7 ? 'rgba(255, 232, 205, 0.22)' : 'rgba(130, 146, 196, 0.14)';
  for (let i = 0; i < 5; i++) {
    const cx = winX - 60 + ((state.nowSec * (6.5 + i * 1.3) + i * 96) % (WIN_W + 130));
    const cy = winY + 28 + (i % 3) * 24 + py * 0.2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 40 + (i % 2) * 14, 11, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 20, cy - 5, 24, 9, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 18, cy - 3, 22, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const baseLine = winY + WIN_H;
  const showAmberEyes = state.chaosStage >= 2 || state.horseActive;
  const horseChaos = isHorseChaosActive(state);
  const neonConfig = getNeonSignConfig(state);

  // 3-plane parallax skyline (shifted by parallaxX * 0.6 across layers)
  drawBuildingLayer(
    ctx,
    FAR_BUILDINGS,
    baseLine - 8,
    px * 0.32,
    lerpRgbCss('#5f637f', '#1c2038', clamp(sky.t * 1.1, 0, 1)),
    sky.windowGlow * 0.35,
    0.85,
    state.nowSec,
    showAmberEyes
  );

  // Atmospheric haze band 1
  const haze1 = ctx.createLinearGradient(0, baseLine - 135, 0, baseLine);
  haze1.addColorStop(0, 'rgba(255, 255, 255, 0)');
  haze1.addColorStop(0.55, lerpRgbCss('#f5c994', '#2b3257', sky.t, 0.26));
  haze1.addColorStop(1, lerpRgbCss('#f2bc86', '#212746', sky.t, 0.34));
  ctx.fillStyle = haze1;
  ctx.fillRect(winX, baseLine - 135, WIN_W, 135);

  drawBuildingLayer(
    ctx,
    MID_BUILDINGS,
    baseLine,
    px * 0.6,
    lerpRgbCss('#3b3c54', '#16192c', clamp(sky.t * 1.05, 0, 1)),
    sky.windowGlow * 0.72,
    1.0,
    state.nowSec,
    showAmberEyes
  );

  // Atmospheric haze band 2
  const haze2 = ctx.createLinearGradient(0, baseLine - 90, 0, baseLine);
  haze2.addColorStop(0, 'rgba(255, 255, 255, 0)');
  haze2.addColorStop(1, lerpRgbCss('#ebb47e', '#1a203b', sky.t, 0.25));
  ctx.fillStyle = haze2;
  ctx.fillRect(winX, baseLine - 90, WIN_W, 90);

  drawBuildingLayer(
    ctx,
    NEAR_BUILDINGS,
    baseLine,
    px * 0.85,
    '#141524',
    sky.windowGlow * 0.92,
    1.1,
    state.nowSec,
    false
  );

  // Distant neon "CAFE" sign + reflection glow on right mid-building
  const neonX = winX + 306 + px * 0.6;
  const neonY = baseLine - 82;
  const neonAlpha = 0.35 + sky.windowGlow * 0.65;
  const neonPulse = 0.88 + 0.12 * Math.sin(state.nowSec * 3.1);
  const neonGlow = ctx.createRadialGradient(neonX + 18, neonY + 6, 2, neonX + 18, neonY + 6, 36);
  neonGlow.addColorStop(0, `rgba(255, 102, 118, ${0.42 * neonAlpha * neonPulse})`);
  neonGlow.addColorStop(1, 'rgba(255, 102, 118, 0)');
  ctx.fillStyle = neonGlow;
  ctx.fillRect(neonX - 24, neonY - 26, 86, 68);

  ctx.save();
  ctx.fillStyle = 'rgba(20, 12, 22, 0.88)';
  roundedRectPath(ctx, neonX, neonY, 36, 13, 3);
  ctx.fill();
  ctx.strokeStyle = `rgba(255, 132, 142, ${neonAlpha * neonPulse})`;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.font = 'bold 8px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = `rgba(255, 210, 212, ${neonAlpha * neonPulse})`;
  ctx.fillText('CAFE', neonX + 18, neonY + 7);
  ctx.restore();

  // Animated passing car headlight/taillight bokeh streaks along the wet street
  drawTrafficBokeh(ctx, state.nowSec, winX, baseLine, sky.windowGlow, px);

  // Soft circular bokeh streetlights along the lower window horizon
  const bokehSpots = [152, 216, 286, 358, 434, 488];
  for (let i = 0; i < bokehSpots.length; i++) {
    const bx = bokehSpots[i] + px * 0.72;
    const by = baseLine - 16 - (i % 2) * 8;
    const r = 11 + (i % 3) * 4;
    const bokeh = ctx.createRadialGradient(bx, by, 1, bx, by, r);
    const warmHue = i % 2 === 0 ? '255, 198, 118' : '255, 148, 96';
    bokeh.addColorStop(0, `rgba(${warmHue}, ${0.28 + sky.windowGlow * 0.35})`);
    bokeh.addColorStop(0.65, `rgba(${warmHue}, ${0.12 + sky.windowGlow * 0.16})`);
    bokeh.addColorStop(1, `rgba(${warmHue}, 0)`);
    ctx.fillStyle = bokeh;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Animated diagonal rain streaks (or reversed upward golden espresso droplets at Stage 4)
  ctx.lineCap = 'round';
  if (horseChaos) {
    ctx.save();
    for (const drop of state.rainDrops) {
      const dx = drop.x + px * 0.18;
      const normY = (((drop.y - winY) % WIN_H) + WIN_H) % WIN_H;
      const upY = winY + WIN_H - normY + py * 0.18;
      const tailX = dx + drop.len * 0.16;
      const tailY = upY + drop.len * 0.88;
      const alpha = clamp(drop.alpha * 0.95, 0.25, 0.92);

      // Soft golden crema aura
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255, 198, 72, ${alpha * 0.28})`;
      ctx.beginPath();
      ctx.arc(dx, upY, 3.6, 0, Math.PI * 2);
      ctx.fill();

      // Upward-rising espresso-gold trail
      const streak = ctx.createLinearGradient(dx, upY, tailX, tailY);
      streak.addColorStop(0, `rgba(255, 224, 130, ${alpha})`);
      streak.addColorStop(0.55, `rgba(218, 138, 44, ${alpha * 0.72})`);
      streak.addColorStop(1, 'rgba(130, 68, 22, 0)');
      ctx.strokeStyle = streak;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(dx, upY);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();

      // Bright golden droplet bead
      ctx.fillStyle = `rgba(255, 240, 174, ${alpha})`;
      ctx.beginPath();
      ctx.arc(dx, upY, 1.45, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else {
    for (const drop of state.rainDrops) {
      const dx = drop.x + px * 0.18;
      const dy = drop.y + py * 0.18;
      ctx.strokeStyle = `rgba(214, 232, 255, ${clamp(drop.alpha * sky.rainAlpha * 1.45, 0.04, 0.75)})`;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(dx, dy);
      ctx.lineTo(dx - drop.len * 0.28, dy + drop.len);
      ctx.stroke();
    }
  }

  // Subtle window glass diagonal specular sheen & condensation droplets
  const glassSheen = ctx.createLinearGradient(winX, winY, winX + WIN_W, winY + WIN_H);
  glassSheen.addColorStop(0, 'rgba(255, 242, 224, 0.1)');
  glassSheen.addColorStop(0.32, 'rgba(255, 242, 224, 0.02)');
  glassSheen.addColorStop(0.45, 'rgba(255, 245, 230, 0.09)');
  glassSheen.addColorStop(0.58, 'rgba(255, 242, 224, 0.01)');
  glassSheen.addColorStop(1, 'rgba(22, 30, 52, 0.16)');
  ctx.fillStyle = glassSheen;
  ctx.fillRect(winX, winY, WIN_W, WIN_H);

  // Diagonal specular reflection ribbon
  ctx.fillStyle = 'rgba(255, 246, 232, 0.06)';
  ctx.beginPath();
  ctx.moveTo(winX + 46, winY);
  ctx.lineTo(winX + 108, winY);
  ctx.lineTo(winX + 22, winY + WIN_H);
  ctx.lineTo(winX - 24, winY + WIN_H);
  ctx.closePath();
  ctx.fill();

  for (let i = 0; i < 22; i++) {
    const cx = winX + 16 + seededUnit(i * 37 + 5) * (WIN_W - 32);
    const cy = winY + WIN_H - 8 - seededUnit(i * 41 + 9) * 68;
    const cr = 1 + seededUnit(i * 13 + 2) * 1.6;
    ctx.fillStyle = 'rgba(232, 244, 255, 0.22)';
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // Recessed inner depth jamb (shows thick café wall)
  ctx.save();
  ctx.strokeStyle = '#2a160e';
  ctx.lineWidth = 10;
  archWindowPath(ctx, winX - 2, winY - 2, WIN_W + 4, WIN_H + 4, WIN_ARCH_R + 2);
  ctx.stroke();

  // Outer beveled walnut arch frame
  ctx.strokeStyle = '#4e2c1d';
  ctx.lineWidth = 7;
  archWindowPath(ctx, winX - 4, winY - 4, WIN_W + 8, WIN_H + 8, WIN_ARCH_R + 3);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(166, 112, 74, 0.45)';
  ctx.lineWidth = 1.4;
  archWindowPath(ctx, winX - 7, winY - 7, WIN_W + 14, WIN_H + 14, WIN_ARCH_R + 5);
  ctx.stroke();

  // Beveled window mullions (3 arched bays + upper transom bar)
  const m1x = winX + WIN_W * 0.333;
  const m2x = winX + WIN_W * 0.666;
  const transomY = winY + 76;

  ctx.fillStyle = '#3c2115';
  ctx.fillRect(m1x - 3.5, winY + 2, 7, WIN_H - 2);
  ctx.fillRect(m2x - 3.5, winY + 2, 7, WIN_H - 2);
  ctx.fillRect(winX + 2, transomY, WIN_W - 4, 5.5);

  ctx.fillStyle = '#6d412c';
  ctx.fillRect(m1x - 1, winY + 3, 2, WIN_H - 4);
  ctx.fillRect(m2x - 1, winY + 3, 2, WIN_H - 4);
  ctx.fillRect(winX + 4, transomY, WIN_W - 8, 1.5);

  // Recessed wooden windowsill
  ctx.fillStyle = 'rgba(12, 6, 4, 0.42)';
  ctx.fillRect(winX - 14, winY + WIN_H + 7, WIN_W + 28, 7);
  ctx.fillStyle = '#4f2c1d';
  roundedRectPath(ctx, winX - 14, winY + WIN_H - 3, WIN_W + 28, 12, 2);
  ctx.fill();
  ctx.fillStyle = '#7e4d34';
  ctx.fillRect(winX - 13, winY + WIN_H - 3, WIN_W + 26, 3);
  ctx.restore();

  // Hanging glowing vintage neon sign inside upper center bay window + wet sill reflections
  drawWindowNeonSign(ctx, winX, winY, neonConfig);
  drawWetSillReflections(ctx, state.nowSec, winX, winY, neonConfig, sky.windowGlow);
}

function drawSolariumCanopy(
  ctx: CanvasRenderingContext2D,
  nowSec: number,
  px: number,
  py: number
): void {
  const cx = WIN_X + px * 0.25 - 12;
  const cy = WIN_Y + py * 0.25 - 26;
  const cw = WIN_W + 24;

  ctx.save();
  // Tinted conservatory glass canopy above window
  const glassGrad = ctx.createLinearGradient(cx, cy, cx, cy + 44);
  glassGrad.addColorStop(0, 'rgba(164, 224, 194, 0.16)');
  glassGrad.addColorStop(1, 'rgba(248, 224, 160, 0.05)');
  ctx.fillStyle = glassGrad;
  ctx.beginPath();
  ctx.moveTo(cx + 18, cy);
  ctx.lineTo(cx + cw - 18, cy);
  ctx.lineTo(cx + cw, cy + 32);
  ctx.lineTo(cx, cy + 32);
  ctx.closePath();
  ctx.fill();

  // Iron & brass conservatory ribs
  ctx.strokeStyle = '#36423a';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  for (let i = 1; i <= 5; i++) {
    const t = i / 6;
    ctx.beginPath();
    ctx.moveTo(lerp(cx + 18, cx + cw - 18, t), cy);
    ctx.lineTo(lerp(cx, cx + cw, t), cy + 32);
    ctx.stroke();
  }

  // Hanging conservatory vines swaying gently
  for (let v = 0; v < 7; v++) {
    const vx = cx + 28 + v * 58;
    const sway = Math.sin(nowSec * 1.6 + v * 1.1) * 3.5;
    const vineLen = 20 + (v % 3) * 10;
    ctx.strokeStyle = '#3f6e44';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(vx, cy + 30);
    ctx.quadraticCurveTo(vx + sway * 0.5, cy + 30 + vineLen * 0.5, vx + sway, cy + 30 + vineLen);
    ctx.stroke();

    ctx.fillStyle = v % 2 === 0 ? '#5c9353' : '#73ab65';
    for (let k = 1; k <= 3; k++) {
      const kt = k / 3.2;
      const lx = vx + sway * kt + (k % 2 === 0 ? 4 : -4);
      const ly = cy + 30 + vineLen * kt;
      ctx.beginPath();
      ctx.ellipse(lx, ly, 4.2, 2.2, k * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawChalkboardMenu(
  ctx: CanvasRenderingContext2D,
  state: EnvironmentDrawState,
  px: number,
  py: number
): void {
  const bx = 555 + px * 0.35;
  const by = 88 + py * 0.35;
  const bw = 180;
  const bh = 124;

  ctx.save();
  // Ambient occlusion drop shadow underneath
  ctx.fillStyle = 'rgba(12, 6, 3, 0.48)';
  roundedRectPath(ctx, bx + 4, by + 6, bw, bh + 3, 5);
  ctx.fill();

  // Warm wood frame
  const frameGrad = ctx.createLinearGradient(bx, by, bx, by + bh);
  frameGrad.addColorStop(0, '#6a3e27');
  frameGrad.addColorStop(1, '#3e2114');
  ctx.fillStyle = frameGrad;
  roundedRectPath(ctx, bx, by, bw, bh, 4);
  ctx.fill();

  ctx.strokeStyle = 'rgba(182, 128, 86, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Slate chalkboard interior
  const sx = bx + 8;
  const sy = by + 8;
  const sw = bw - 16;
  const sh = bh - 16;
  const slateGrad = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh);
  slateGrad.addColorStop(0, '#202624');
  slateGrad.addColorStop(0.55, '#191f1e');
  slateGrad.addColorStop(1, '#141918');
  ctx.fillStyle = slateGrad;
  roundedRectPath(ctx, sx, sy, sw, sh, 2);
  ctx.fill();

  // Subtle chalk dust smudge
  const smudge1 = ctx.createRadialGradient(sx + 58, sy + 52, 6, sx + 58, sy + 52, 54);
  smudge1.addColorStop(0, 'rgba(235, 232, 220, 0.075)');
  smudge1.addColorStop(1, 'rgba(235, 232, 220, 0)');
  ctx.fillStyle = smudge1;
  ctx.fillRect(sx, sy, sw, sh);

  const smudge2 = ctx.createRadialGradient(sx + 132, sy + 72, 4, sx + 132, sy + 72, 36);
  smudge2.addColorStop(0, 'rgba(235, 232, 220, 0.05)');
  smudge2.addColorStop(1, 'rgba(235, 232, 220, 0)');
  ctx.fillStyle = smudge2;
  ctx.fillRect(sx, sy, sw, sh);

  // Header
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.fillStyle = 'rgba(248, 214, 152, 0.94)';
  ctx.fillText('WARM STONE CAFE', sx + sw * 0.5, sy + 13);

  // Decorative chalk divider
  ctx.strokeStyle = 'rgba(238, 222, 188, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(sx + 18, sy + 22);
  ctx.lineTo(sx + sw - 18, sy + 22);
  ctx.stroke();

  // Dynamic menu items based on chaosStage & horseActive
  const items: Array<{ label: string; price: string; labelColor: string; priceColor: string }> = [
    { label: 'DRIP ROAST', price: '$2', labelColor: 'rgba(236, 232, 222, 0.88)', priceColor: 'rgba(246, 204, 134, 0.9)' },
    { label: 'SUNLATTE', price: '$5', labelColor: 'rgba(236, 232, 222, 0.88)', priceColor: 'rgba(246, 204, 134, 0.9)' },
    { label: 'SOURDOUGH', price: '$6', labelColor: 'rgba(236, 232, 222, 0.88)', priceColor: 'rgba(246, 204, 134, 0.9)' },
    { label: 'CRICKET TEA', price: '$4', labelColor: 'rgba(236, 232, 222, 0.88)', priceColor: 'rgba(246, 204, 134, 0.9)' }
  ];

  if (state.chaosStage >= 1 || state.horseActive) {
    items.push({
      label: 'EXTRA CRICKETS',
      price: '+$1',
      labelColor: 'rgba(186, 234, 188, 0.86)',
      priceColor: 'rgba(202, 240, 172, 0.9)'
    });
  }
  if (isHorseChaosActive(state)) {
    items.push({
      label: 'HAY OAT LATTE',
      price: '$9',
      labelColor: 'rgba(255, 210, 236, 0.94)',
      priceColor: 'rgba(255, 224, 118, 0.95)'
    });
  }

  const rowStep = items.length >= 6 ? 12.6 : items.length === 5 ? 14.2 : 16;
  const startY = items.length >= 6 ? sy + 33 : sy + 37;
  ctx.font = items.length >= 6 ? '600 9px "Courier New", monospace' : '600 9.5px "Courier New", monospace';

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item) continue;
    const rowY = startY + i * rowStep;
    ctx.textAlign = 'left';
    ctx.fillStyle = item.labelColor;
    ctx.fillText(item.label, sx + 10, rowY);

    ctx.textAlign = 'right';
    ctx.fillStyle = item.priceColor;
    ctx.fillText(item.price, sx + sw - 10, rowY);
  }

  // Chalk dust ledge along bottom frame
  ctx.fillStyle = '#5a3320';
  ctx.fillRect(bx + 12, by + bh - 4, bw - 24, 5);
  ctx.fillStyle = 'rgba(240, 236, 224, 0.72)';
  ctx.fillRect(bx + 26, by + bh - 5, 11, 2);
  ctx.restore();
}

function drawApothecaryJar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  glassColor: string,
  beanColor: string
): void {
  ctx.save();
  // Glass body
  ctx.fillStyle = glassColor;
  roundedRectPath(ctx, x, y + 6, w, h - 6, 4);
  ctx.fill();

  // Coffee bean fill inside lower 65%
  ctx.fillStyle = beanColor;
  roundedRectPath(ctx, x + 2, y + h * 0.42, w - 4, h * 0.54 - 2, 2);
  ctx.fill();

  // Cork stopper
  ctx.fillStyle = '#b48758';
  roundedRectPath(ctx, x + w * 0.25, y, w * 0.5, 7, 2);
  ctx.fill();

  // Rim & glass specular highlight
  ctx.strokeStyle = 'rgba(255, 248, 236, 0.42)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x + 3.5, y + 9);
  ctx.lineTo(x + 3.5, y + h - 4);
  ctx.stroke();
  ctx.restore();
}

function drawStackedMugs(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number
): void {
  const colors = ['#dfd2be', '#b85c3c', '#6e8c72'];
  for (let i = 0; i < 3; i++) {
    const mx = x + (i % 2) * 1.5;
    const my = y - i * 11;
    ctx.fillStyle = colors[i];
    roundedRectPath(ctx, mx, my - 11, 14, 11, 2);
    ctx.fill();
    ctx.strokeStyle = colors[i];
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mx + 14.5, my - 5.5, 3, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 250, 240, 0.28)';
    ctx.fillRect(mx + 2, my - 9, 2.5, 7);
  }
}

function drawCopperKettle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number
): void {
  ctx.save();
  // Gooseneck spout
  ctx.strokeStyle = '#c87344';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 3, y - 5);
  ctx.bezierCurveTo(x - 8, y - 6, x - 6, y - 19, x - 11, y - 21);
  ctx.stroke();

  // Handle
  ctx.strokeStyle = '#332018';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x + 20, y - 16);
  ctx.quadraticCurveTo(x + 28, y - 11, x + 22, y - 3);
  ctx.stroke();

  // Copper body
  const bodyGrad = ctx.createLinearGradient(x, y - 19, x + 22, y);
  bodyGrad.addColorStop(0, '#e39664');
  bodyGrad.addColorStop(0.55, '#b86234');
  bodyGrad.addColorStop(1, '#7a3c1d');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(x + 3, y - 18);
  ctx.lineTo(x + 19, y - 18);
  ctx.lineTo(x + 22, y);
  ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();

  // Lid & knob
  ctx.fillStyle = '#d48250';
  ctx.fillRect(x + 4, y - 21, 14, 3);
  ctx.fillStyle = '#3b2217';
  ctx.beginPath();
  ctx.arc(x + 11, y - 23, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPothosPot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  nowSec: number,
  phase: number,
  trailLen: number
): void {
  ctx.save();
  // Terracotta pot
  ctx.fillStyle = '#9e4c30';
  ctx.beginPath();
  ctx.moveTo(x - 10, y - 16);
  ctx.lineTo(x + 10, y - 16);
  ctx.lineTo(x + 7.5, y);
  ctx.lineTo(x - 7.5, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#bd6242';
  ctx.fillRect(x - 11, y - 18, 22, 4);

  // Crown leaves
  const crownOffsets = [-8, -2, 4, 9];
  for (let i = 0; i < crownOffsets.length; i++) {
    const sway = Math.sin(nowSec * 1.4 + phase + i) * 1.2;
    ctx.fillStyle = i % 2 === 0 ? '#4d7c45' : '#659958';
    ctx.beginPath();
    ctx.ellipse(x + crownOffsets[i] + sway, y - 20 - (i % 2) * 3, 5.5, 3.2, i * 0.4 - 0.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Trailing vines swaying with nowSec
  for (let v = 0; v < 2; v++) {
    const startX = x + (v === 0 ? -6 : 6);
    const sway = Math.sin(nowSec * 1.5 + phase + v * 1.7) * 4;
    const len = trailLen * (v === 0 ? 1 : 0.78);
    ctx.strokeStyle = '#3b6437';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(startX, y - 14);
    ctx.quadraticCurveTo(startX + sway * 0.6, y + len * 0.45, startX + sway, y + len);
    ctx.stroke();

    const leaves = 4;
    for (let l = 1; l <= leaves; l++) {
      const lt = l / leaves;
      const lx = startX + sway * lt + (l % 2 === 0 ? 4 : -4);
      const ly = lerp(y - 12, y + len, lt);
      ctx.fillStyle = l % 2 === 0 ? '#5c9352' : '#74ab65';
      ctx.beginPath();
      ctx.ellipse(lx, ly, 4.4, 2.4, (l % 2 === 0 ? 0.5 : -0.5) + sway * 0.03, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawWoodenShelf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number
): void {
  ctx.save();
  // Drop shadow on wall
  ctx.fillStyle = 'rgba(10, 4, 2, 0.44)';
  ctx.fillRect(x + 3, y + 8, w, 8);

  // Wrought-iron brackets
  ctx.fillStyle = '#251711';
  ctx.fillRect(x + 14, y + 8, 5, 14);
  ctx.fillRect(x + w - 19, y + 8, 5, 14);

  // Walnut plank
  ctx.fillStyle = '#623822';
  roundedRectPath(ctx, x, y, w, 9, 2);
  ctx.fill();
  ctx.fillStyle = '#8b5437';
  ctx.fillRect(x + 1, y, w - 2, 2.5);
  ctx.restore();
}

function drawBackBarAndShelves(
  ctx: CanvasRenderingContext2D,
  state: EnvironmentDrawState,
  px: number,
  py: number
): void {
  const sx = 752 + px * 0.35;
  const syTop = 148 + py * 0.35;
  const syBot = 228 + py * 0.35;
  const shelfW = 166;

  // Two floating wooden shelves (x = 752..918, items y = 98..248)
  drawWoodenShelf(ctx, sx, syTop, shelfW);
  drawWoodenShelf(ctx, sx, syBot, shelfW);

  // Top shelf clutter: tinted bean apothecary jars + trailing pothos
  drawApothecaryJar(ctx, sx + 10, syTop - 36, 18, 36, 'rgba(198, 128, 56, 0.72)', '#3a1f13');
  drawApothecaryJar(ctx, sx + 34, syTop - 42, 20, 42, 'rgba(116, 178, 142, 0.65)', '#4a2819');
  drawApothecaryJar(ctx, sx + 60, syTop - 32, 16, 32, 'rgba(164, 182, 204, 0.58)', '#2e180f');
  drawStackedMugs(ctx, sx + 88, syTop);
  drawPothosPot(ctx, sx + 136, syTop, state.nowSec, 0.4, 38);

  // Lower shelf clutter: copper gooseneck kettle, mugs, jar, trailing pothos
  drawCopperKettle(ctx, sx + 22, syBot);
  drawApothecaryJar(ctx, sx + 64, syBot - 30, 17, 30, 'rgba(210, 146, 72, 0.72)', '#422315');
  drawStackedMugs(ctx, sx + 94, syBot);
  drawPothosPot(ctx, sx + 140, syBot, state.nowSec, 2.1, 30);

  // Back-bar prep credenza below shelves (right side behind bar stools)
  const barX = 530 + px * 0.35;
  const barY = 328 + py * 0.35;
  const barW = 398;
  ctx.save();
  ctx.fillStyle = '#2d1810';
  ctx.fillRect(barX, barY, barW, 64);
  ctx.fillStyle = '#5e3523';
  ctx.fillRect(barX - 4, barY - 4, barW + 8, 7);
  ctx.fillStyle = '#7e4a32';
  ctx.fillRect(barX - 4, barY - 4, barW + 8, 2);
  ctx.restore();
}

function drawTerrariumStation(
  ctx: CanvasRenderingContext2D,
  nowSec: number,
  px: number,
  py: number
): void {
  const tx = 58 + px * 0.42;
  const ty = 224 + py * 0.42;
  const tw = 56;
  const th = 148;

  ctx.save();
  // Wood cabinet stand
  ctx.fillStyle = '#331c12';
  ctx.fillRect(tx + 2, ty + th - 36, tw - 4, 36);

  // Glass enclosure
  const glassGrad = ctx.createLinearGradient(tx, ty, tx + tw, ty + th - 36);
  glassGrad.addColorStop(0, 'rgba(84, 148, 108, 0.28)');
  glassGrad.addColorStop(1, 'rgba(28, 64, 44, 0.45)');
  ctx.fillStyle = glassGrad;
  ctx.fillRect(tx, ty, tw, th - 36);

  // Warm grow-light wash inside terrarium
  const glow = ctx.createRadialGradient(tx + tw * 0.5, ty + 14, 4, tx + tw * 0.5, ty + 32, 62);
  glow.addColorStop(0, 'rgba(208, 245, 168, 0.34)');
  glow.addColorStop(1, 'rgba(120, 210, 130, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(tx, ty, tw, th - 36);

  // Moss & soil bed
  ctx.fillStyle = '#2b2016';
  ctx.fillRect(tx + 3, ty + th - 52, tw - 6, 16);
  ctx.fillStyle = '#4e8a47';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.arc(tx + 8 + i * 8, ty + th - 51, 6, Math.PI, 0);
    ctx.fill();
  }

  // Swaying ferns
  for (let f = 0; f < 4; f++) {
    const fx = tx + 11 + f * 11;
    const sway = Math.sin(nowSec * 1.5 + f) * 2.5;
    ctx.strokeStyle = '#5ea155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(fx, ty + th - 52);
    ctx.quadraticCurveTo(fx + sway * 0.5, ty + 52, fx + sway, ty + 24 + (f % 2) * 12);
    ctx.stroke();

    ctx.fillStyle = f % 2 === 0 ? '#72ba66' : '#4a8546';
    for (let k = 0; k < 4; k++) {
      const ly = ty + 34 + k * 12;
      ctx.beginPath();
      ctx.ellipse(fx + sway * 0.6 + (k % 2 === 0 ? 5 : -5), ly, 5, 2.2, k * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Brass & dark wood frame
  ctx.strokeStyle = '#4f3120';
  ctx.lineWidth = 3;
  ctx.strokeRect(tx, ty, tw, th - 36);

  // Specular glass highlight
  ctx.strokeStyle = 'rgba(235, 255, 240, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(tx + 5, ty + 6);
  ctx.lineTo(tx + 5, ty + th - 42);
  ctx.stroke();
  ctx.restore();
}

function drawColdBrewTower(
  ctx: CanvasRenderingContext2D,
  nowSec: number,
  px: number,
  py: number
): void {
  const cx = 774 + px * 0.35;
  const cy = 324 + py * 0.35;

  ctx.save();
  // Walnut & brass stand
  ctx.fillStyle = '#3b2114';
  ctx.fillRect(cx - 18, cy - 4, 36, 5);
  ctx.fillStyle = '#c48f48';
  ctx.fillRect(cx - 14, cy - 68, 3, 64);
  ctx.fillRect(cx + 11, cy - 68, 3, 64);
  ctx.fillRect(cx - 15, cy - 69, 30, 3);

  // Upper ice glass globe
  ctx.fillStyle = 'rgba(182, 222, 242, 0.45)';
  ctx.beginPath();
  ctx.arc(cx, cy - 56, 9, 0, Math.PI * 2);
  ctx.fill();

  // Middle coffee bloom chamber
  ctx.fillStyle = 'rgba(84, 42, 24, 0.84)';
  roundedRectPath(ctx, cx - 7, cy - 42, 14, 15, 3);
  ctx.fill();

  // Lower cold brew carafe
  ctx.fillStyle = 'rgba(54, 24, 14, 0.9)';
  roundedRectPath(ctx, cx - 9, cy - 22, 18, 18, 4);
  ctx.fill();

  // Glass highlight & brass tap
  ctx.fillStyle = 'rgba(255, 248, 232, 0.32)';
  ctx.fillRect(cx - 6, cy - 20, 2, 13);
  ctx.fillStyle = '#d49d52';
  ctx.fillRect(cx + 8, cy - 12, 6, 2.5);

  // Animated falling cold-brew droplet
  const dropProgress = (nowSec * 1.15) % 1;
  const dropY = lerp(cy - 27, cy - 21, dropProgress);
  ctx.fillStyle = '#9a542d';
  ctx.beginPath();
  ctx.arc(cx, dropY, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRoasteryDrum(
  ctx: CanvasRenderingContext2D,
  nowSec: number,
  px: number,
  py: number
): void {
  const rx = 864 + px * 0.35;
  const ry = 324 + py * 0.35;

  ctx.save();
  // Copper exhaust flue going up toward ceiling
  const flueGrad = ctx.createLinearGradient(rx - 7, 0, rx + 7, 0);
  flueGrad.addColorStop(0, '#783c20');
  flueGrad.addColorStop(0.5, '#c87344');
  flueGrad.addColorStop(1, '#582914');
  ctx.fillStyle = flueGrad;
  ctx.fillRect(rx - 5, 72 + py * 0.25, 10, ry - 72 - 48);

  // Cast-iron roaster pedestal & firebox
  ctx.fillStyle = '#232429';
  roundedRectPath(ctx, rx - 24, ry - 32, 48, 32, 4);
  ctx.fill();

  // Warm firebox ember slit
  const emberPulse = 0.72 + 0.28 * Math.sin(nowSec * 5.2);
  ctx.fillStyle = `rgba(255, 128, 46, ${emberPulse})`;
  roundedRectPath(ctx, rx - 12, ry - 14, 24, 6, 2);
  ctx.fill();

  // Cast-iron cylindrical roasting drum
  const drumGrad = ctx.createLinearGradient(rx - 22, ry - 66, rx + 22, ry - 34);
  drumGrad.addColorStop(0, '#44464f');
  drumGrad.addColorStop(0.5, '#2b2d34');
  drumGrad.addColorStop(1, '#1a1b20');
  ctx.fillStyle = drumGrad;
  roundedRectPath(ctx, rx - 22, ry - 64, 44, 34, 8);
  ctx.fill();

  // Brass bands & hopper funnel
  ctx.fillStyle = '#c48b45';
  ctx.fillRect(rx - 20, ry - 64, 4, 34);
  ctx.fillRect(rx + 16, ry - 64, 4, 34);
  ctx.beginPath();
  ctx.moveTo(rx - 10, ry - 76);
  ctx.lineTo(rx + 10, ry - 76);
  ctx.lineTo(rx + 5, ry - 64);
  ctx.lineTo(rx - 5, ry - 64);
  ctx.closePath();
  ctx.fill();

  // Spinning sight-glass viewport showing tumbling beans
  ctx.fillStyle = '#18100c';
  ctx.beginPath();
  ctx.arc(rx, ry - 47, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c48b45';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = '#8b4e29';
  for (let b = 0; b < 4; b++) {
    const angle = nowSec * 2.8 + (b * Math.PI) / 2;
    ctx.beginPath();
    ctx.arc(rx + Math.cos(angle) * 4, ry - 47 + Math.sin(angle) * 4, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBoothSeat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  backOnLeft: boolean
): void {
  ctx.save();
  // Cast floor/wall shadow
  ctx.fillStyle = 'rgba(10, 4, 2, 0.42)';
  roundedRectPath(ctx, x + 3, y + 6, w, h, 5);
  ctx.fill();

  // Wood divider frame
  ctx.fillStyle = '#472617';
  roundedRectPath(ctx, x, y, w, h, 5);
  ctx.fill();

  // Tufted leather backrest + cushion
  const padX = backOnLeft ? x + 4 : x + 6;
  const padW = w - 10;
  const leatherGrad = ctx.createLinearGradient(padX, y, padX + padW, y + h);
  leatherGrad.addColorStop(0, '#8d3e2c');
  leatherGrad.addColorStop(0.55, '#6e2c1f');
  leatherGrad.addColorStop(1, '#4c1d14');
  ctx.fillStyle = leatherGrad;
  roundedRectPath(ctx, padX, y + 5, padW, h - 18, 4);
  ctx.fill();

  // Tufted stitching lines & brass buttons
  ctx.strokeStyle = 'rgba(42, 14, 10, 0.55)';
  ctx.lineWidth = 1.2;
  for (let i = 1; i <= 2; i++) {
    const tx = padX + (padW * i) / 3;
    ctx.beginPath();
    ctx.moveTo(tx, y + 8);
    ctx.lineTo(tx, y + h - 16);
    ctx.stroke();

    ctx.fillStyle = 'rgba(224, 174, 104, 0.65)';
    ctx.beginPath();
    ctx.arc(tx, y + 22, 1.3, 0, Math.PI * 2);
    ctx.arc(tx, y + 40, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Seat cushion edge
  ctx.fillStyle = '#7c3424';
  roundedRectPath(ctx, padX - 2, y + h - 22, padW + 4, 14, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(232, 162, 128, 0.2)';
  ctx.fillRect(padX, y + h - 21, padW, 2);

  // Walnut top rail cap
  ctx.fillStyle = '#6c3e26';
  roundedRectPath(ctx, x - 1, y - 2, w + 2, 7, 2);
  ctx.fill();
  ctx.restore();
}

function drawBoothsAndHeatLamps(
  ctx: CanvasRenderingContext2D,
  state: EnvironmentDrawState,
  px: number,
  py: number
): void {
  const boothCenters = [196 + px * 0.45, 404 + px * 0.45];
  const boothTopY = 294 + py * 0.42;
  const lampY = 224 + py * 0.4;
  const hasSunlamps = state.sunlampCount > 0;
  const lampStrength = hasSunlamps
    ? clamp(0.38 + state.sunlampCount * 0.14, 0.38, 1.0)
    : 0.14;

  for (const bx of boothCenters) {
    // Overhead basking heat lamp cord & copper shade
    ctx.save();
    ctx.strokeStyle = '#1b100b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx, 182 + py * 0.35);
    ctx.lineTo(bx, lampY);
    ctx.stroke();

    const shadeGrad = ctx.createLinearGradient(bx - 18, lampY, bx + 18, lampY + 12);
    shadeGrad.addColorStop(0, hasSunlamps ? '#cc883a' : '#654935');
    shadeGrad.addColorStop(1, hasSunlamps ? '#8c5320' : '#402c1f');
    ctx.fillStyle = shadeGrad;
    ctx.beginPath();
    ctx.moveTo(bx - 19, lampY + 13);
    ctx.lineTo(bx + 19, lampY + 13);
    ctx.lineTo(bx + 10, lampY);
    ctx.lineTo(bx - 10, lampY);
    ctx.closePath();
    ctx.fill();

    // Glowing UV/Amber bulb core
    const bulbPulse = 0.88 + 0.12 * Math.sin(state.nowSec * 3.8 + bx);
    ctx.fillStyle = hasSunlamps
      ? `rgba(255, 224, 134, ${0.85 * bulbPulse})`
      : 'rgba(255, 198, 128, 0.35)';
    ctx.beginPath();
    ctx.arc(bx, lampY + 12, 5.5, 0, Math.PI);
    ctx.fill();

    // Warm basking cone (slightly warmer & richer at Stage 2+)
    const stageWarmMult = state.chaosStage >= 2 || state.horseActive ? 1.24 : 1.0;
    const coneInnerRgb = state.chaosStage >= 2 || state.horseActive ? '255, 168, 56' : '255, 180, 74';
    ctx.globalCompositeOperation = 'lighter';
    const cone = ctx.createLinearGradient(bx, lampY + 12, bx, boothTopY + 94);
    cone.addColorStop(0, `rgba(${coneInnerRgb}, ${clamp(0.38 * lampStrength * bulbPulse * stageWarmMult, 0, 0.65)})`);
    cone.addColorStop(0.65, `rgba(255, 148, 52, ${0.14 * lampStrength * stageWarmMult})`);
    cone.addColorStop(1, 'rgba(255, 140, 42, 0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(bx - 17, lampY + 13);
    ctx.lineTo(bx + 17, lampY + 13);
    ctx.lineTo(bx + 84, boothTopY + 94);
    ctx.lineTo(bx - 84, boothTopY + 94);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Left & right tufted booth benches spanning x ~ 110..495
    drawBoothSeat(ctx, bx - 86, boothTopY, 48, 86, true);
    drawBoothSeat(ctx, bx + 38, boothTopY, 48, 86, false);

    // Booth table, pedestal & flickering tea candle
    ctx.save();
    ctx.fillStyle = '#2d180f';
    ctx.fillRect(bx - 5, boothTopY + 46, 10, 48);
    ctx.fillStyle = '#6c3e26';
    roundedRectPath(ctx, bx - 34, boothTopY + 38, 68, 10, 3);
    ctx.fill();
    ctx.fillStyle = '#925b3c';
    ctx.fillRect(bx - 32, boothTopY + 38, 64, 2);

    // Coaster & candle flame
    ctx.fillStyle = '#dfd0b4';
    ctx.fillRect(bx - 16, boothTopY + 36, 10, 2);
    ctx.fillStyle = '#e5dccb';
    ctx.fillRect(bx + 2, boothTopY + 32, 6, 6);
    const flicker = 0.8 + 0.2 * Math.sin(state.nowSec * 9.5 + bx);
    ctx.fillStyle = `rgba(255, 198, 92, ${flicker})`;
    ctx.beginPath();
    ctx.arc(bx + 5, boothTopY + 29, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawNeonFlower(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  nowSec: number,
  idx: number
): void {
  const palette = [
    { petal: '#ff5cd8', center: '#ffe89e', glow: '255, 92, 216' },
    { petal: '#4effb8', center: '#ffffff', glow: '78, 255, 184' },
    { petal: '#ffd84f', center: '#fff6d2', glow: '255, 216, 79' },
    { petal: '#62e4ff', center: '#ffe9b8', glow: '98, 228, 255' }
  ] as const;
  const pal = palette[idx % palette.length] ?? palette[0];
  const bloom = 0.85 + 0.15 * Math.sin(nowSec * 3.6 + idx * 1.4);
  const spin = nowSec * 0.45 + idx;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const aura = ctx.createRadialGradient(x, y, 1, x, y, 13 * bloom);
  aura.addColorStop(0, `rgba(${pal.glow}, 0.55)`);
  aura.addColorStop(1, `rgba(${pal.glow}, 0)`);
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(x, y, 13 * bloom, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = pal.petal;
  for (let p = 0; p < 5; p++) {
    const a = spin + (p * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.ellipse(
      x + Math.cos(a) * 3.6 * bloom,
      y + Math.sin(a) * 3.6 * bloom,
      3.1 * bloom,
      1.9 * bloom,
      a,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
  ctx.fillStyle = pal.center;
  ctx.beginPath();
  ctx.arc(x, y, 1.8 * bloom, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawOvergrownCeilingVinesAndMist(
  ctx: CanvasRenderingContext2D,
  state: EnvironmentDrawState,
  px: number,
  py: number
): void {
  const { nowSec } = state;
  const withFlowers = isHorseChaosActive(state);
  const backTopY = 68 + py * 0.25;

  // Stage 3+: subtle emerald-gold atmospheric mist
  ctx.save();
  const mistDrift = Math.sin(nowSec * 0.6) * 18;
  const upperMist = ctx.createRadialGradient(
    320 + mistDrift,
    110,
    24,
    320 + mistDrift,
    110,
    420
  );
  upperMist.addColorStop(0, 'rgba(84, 206, 138, 0.085)');
  upperMist.addColorStop(0.55, 'rgba(232, 198, 98, 0.055)');
  upperMist.addColorStop(1, 'rgba(60, 140, 96, 0)');
  ctx.fillStyle = upperMist;
  ctx.fillRect(0, 0, BASE_W, BASE_H * 0.72);

  const floorMist = ctx.createLinearGradient(0, 310, 0, 440);
  floorMist.addColorStop(0, 'rgba(72, 186, 126, 0)');
  floorMist.addColorStop(0.6, 'rgba(72, 186, 126, 0.075)');
  floorMist.addColorStop(1, 'rgba(238, 196, 92, 0.05)');
  ctx.fillStyle = floorMist;
  ctx.fillRect(0, 310, BASE_W, 130);

  // Draped catenary ceiling swags across rafters
  const swags = [
    { x1: 68 + px * 0.4, y1: 12, x2: 196 + px * 0.4, y2: backTopY - 2, sag: 34 },
    { x1: 196 + px * 0.4, y1: backTopY - 4, x2: 432 + px * 0.4, y2: backTopY - 6, sag: 24 },
    { x1: 432 + px * 0.4, y1: backTopY - 4, x2: 610 + px * 0.4, y2: 24, sag: 30 },
    { x1: 610 + px * 0.4, y1: 24, x2: 882 + px * 0.4, y2: backTopY - 4, sag: 32 }
  ];

  for (let s = 0; s < swags.length; s++) {
    const sg = swags[s];
    if (!sg) continue;
    const sway = Math.sin(nowSec * 1.15 + s * 1.3) * 3.5;
    const midX = (sg.x1 + sg.x2) * 0.5 + sway;
    const midY = (sg.y1 + sg.y2) * 0.5 + sg.sag;

    ctx.strokeStyle = '#2d5732';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(sg.x1, sg.y1);
    ctx.quadraticCurveTo(midX, midY, sg.x2, sg.y2);
    ctx.stroke();

    for (let k = 1; k <= 6; k++) {
      const t = k / 7;
      const omt = 1 - t;
      const lx = omt * omt * sg.x1 + 2 * omt * t * midX + t * t * sg.x2;
      const ly = omt * omt * sg.y1 + 2 * omt * t * midY + t * t * sg.y2;
      ctx.fillStyle = k % 2 === 0 ? '#4e8c4b' : '#6ab05f';
      ctx.beginPath();
      ctx.ellipse(lx + (k % 2 === 0 ? 3 : -3), ly + 2, 5.2, 2.7, k * 0.6, 0, Math.PI * 2);
      ctx.fill();

      if (withFlowers && k % 2 === 1) {
        drawNeonFlower(ctx, lx, ly + 1, nowSec, s * 7 + k);
      }
    }
  }

  // Hanging terrarium tendrils draping down from ceiling rafters (avoiding chalkboard & neon center)
  const tendrils = [
    { x: 64, y: 18, len: 138, p: 0.2 },
    { x: 96, y: 42, len: 118, p: 1.1 },
    { x: 142, y: 64, len: 36, p: 2.0 },
    { x: 486, y: 64, len: 34, p: 2.8 },
    { x: 536, y: 58, len: 124, p: 3.4 },
    { x: 742, y: 58, len: 108, p: 4.1 },
    { x: 838, y: 54, len: 82, p: 4.9 },
    { x: 902, y: 26, len: 136, p: 5.6 }
  ];

  for (let i = 0; i < tendrils.length; i++) {
    const td = tendrils[i];
    if (!td) continue;
    const vx = td.x + px * 0.38;
    const vy = td.y + py * 0.3;
    const sway = Math.sin(nowSec * 1.35 + td.p) * 5.5;

    ctx.strokeStyle = '#366338';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(vx, vy);
    ctx.quadraticCurveTo(vx + sway * 0.45, vy + td.len * 0.52, vx + sway, vy + td.len);
    ctx.stroke();

    const leafCount = Math.max(4, Math.round(td.len / 18));
    for (let l = 1; l <= leafCount; l++) {
      const lt = l / (leafCount + 0.3);
      const omt = 1 - lt;
      const lx = omt * omt * vx + 2 * omt * lt * (vx + sway * 0.45) + lt * lt * (vx + sway);
      const ly = vy + td.len * lt;
      const side = l % 2 === 0 ? 1 : -1;

      ctx.fillStyle = l % 3 === 0 ? '#74ba68' : l % 2 === 0 ? '#518f4b' : '#3d743f';
      ctx.beginPath();
      ctx.ellipse(lx + side * 4.5, ly, 5.2, 2.5, side * 0.45 + sway * 0.02, 0, Math.PI * 2);
      ctx.fill();

      if (withFlowers && l % 3 === 2) {
        drawNeonFlower(ctx, lx + side * 2, ly, nowSec, i * 5 + l);
      }
    }
  }
  ctx.restore();
}

function drawLevitatingMugs(
  ctx: CanvasRenderingContext2D,
  nowSec: number,
  px: number,
  py: number
): void {
  const mugs = [
    { x: 148, y: 174, color: '#e3d3bc', phase: 0.3, driftX: 9, scale: 0.9 },
    { x: 472, y: 168, color: '#c46444', phase: 1.8, driftX: 11, scale: 0.95 },
    { x: 642, y: 244, color: '#6f9c78', phase: 3.1, driftX: 8, scale: 0.88 },
    { x: 806, y: 112, color: '#ebd996', phase: 4.4, driftX: 10, scale: 0.85 },
    { x: 896, y: 242, color: '#d47ca6', phase: 5.5, driftX: 7, scale: 0.9 }
  ];

  ctx.save();
  for (let i = 0; i < mugs.length; i++) {
    const m = mugs[i];
    if (!m) continue;
    const mx = m.x + px * 0.42 + Math.sin(nowSec * 0.7 + m.phase) * m.driftX;
    const my = m.y + py * 0.35 + Math.sin(nowSec * 1.65 + m.phase * 1.3) * 8;
    const tilt = Math.sin(nowSec * 1.2 + m.phase) * 0.24;

    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(tilt);
    ctx.scale(m.scale, m.scale);

    // Dreamy iridescent aura behind floating mug
    ctx.globalCompositeOperation = 'lighter';
    const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, 18);
    aura.addColorStop(0, 'rgba(255, 214, 128, 0.24)');
    aura.addColorStop(0.6, 'rgba(255, 112, 210, 0.12)');
    aura.addColorStop(1, 'rgba(110, 240, 190, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();

    // Ceramic mug body & handle
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.84;
    ctx.fillStyle = m.color;
    roundedRectPath(ctx, -7, -6, 14, 12, 2.5);
    ctx.fill();

    ctx.strokeStyle = m.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(7.5, 0, 3.2, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();

    // Coffee surface + subtle highlight
    ctx.fillStyle = '#3c1e12';
    ctx.fillRect(-5.5, -5.5, 11, 2);
    ctx.fillStyle = 'rgba(255, 250, 240, 0.32)';
    ctx.fillRect(-5, -3.5, 2.2, 7.5);

    // Golden-iridescent steam wisp
    ctx.strokeStyle = 'rgba(255, 224, 152, 0.45)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-1, -8);
    ctx.quadraticCurveTo(-4 + Math.sin(nowSec * 3 + i) * 2, -14, 1, -19);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawEdisonPendants(
  ctx: CanvasRenderingContext2D,
  state: EnvironmentDrawState,
  sky: SkySample,
  px: number,
  py: number
): void {
  const pendants = [
    { x: 595 + px * 0.55, y: 122 + py * 0.45, radius: 92 },
    { x: 735 + px * 0.55, y: 108 + py * 0.45, radius: 105 },
    { x: 862 + px * 0.55, y: 128 + py * 0.45, radius: 88 }
  ];

  const horseChaos = isHorseChaosActive(state);
  const boost = sky.lampBoost * (state.comboOverdrive ? 1.25 : 1) * (horseChaos ? 1.18 : 1);

  for (let i = 0; i < pendants.length; i++) {
    const p = pendants[i];
    if (!p) continue;
    const angle = horseChaos
      ? Math.sin(state.nowSec * 3.2 + i * 1.4) * 0.21
      : (Math.sin(state.nowSec * 1.1 + i * 2.1) * 1.5) / p.y;
    const bx = p.x + Math.sin(angle) * p.y;
    const by = Math.cos(angle) * p.y;

    ctx.save();
    // Braided cord from ceiling
    ctx.strokeStyle = '#1b100b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, 0);
    ctx.lineTo(bx, by);
    ctx.stroke();

    // Rotate socket & bulb smoothly with swing angle
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(-angle);

    // Brass socket collar
    ctx.fillStyle = '#b47d3d';
    roundedRectPath(ctx, -5, -14, 10, 10, 2);
    ctx.fill();

    // Teardrop glass bulb
    ctx.fillStyle = 'rgba(255, 212, 134, 0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 3, 7, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing Edison filament loop
    const pulse = 0.9 + 0.1 * Math.sin(state.nowSec * 4.5 + i);
    ctx.strokeStyle = `rgba(255, 228, 152, ${0.95 * pulse})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-2, -2);
    ctx.lineTo(-1, 5);
    ctx.lineTo(1, 5);
    ctx.lineTo(2, -2);
    ctx.stroke();
    ctx.restore();

    // Additive warm amber radial glow halo
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(bx, by + 2, 2, bx, by + 2, p.radius);
    halo.addColorStop(0, `rgba(255, 206, 118, ${0.34 * boost * pulse})`);
    halo.addColorStop(0.35, `rgba(255, 166, 74, ${0.14 * boost * pulse})`);
    halo.addColorStop(1, 'rgba(255, 140, 48, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(bx, by + 2, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawVolumetricGodRays(
  ctx: CanvasRenderingContext2D,
  state: EnvironmentDrawState,
  sky: SkySample,
  px: number,
  py: number
): void {
  const winX = WIN_X + px * 0.25;
  const winY = WIN_Y + py * 0.25;
  const overdriveGain = state.comboOverdrive ? 1.45 : 1.0;
  const baseAlpha = sky.beamAlpha * overdriveGain;

  const shafts = [
    { topX1: winX + 18, topX2: winX + 126, botX1: winX + 95, botX2: winX + 245, mult: 0.95 },
    { topX1: winX + 144, topX2: winX + 258, botX1: winX + 250, botX2: winX + 412, mult: 1.05 },
    { topX1: winX + 276, topX2: winX + 382, botX1: winX + 415, botX2: winX + 558, mult: 0.88 }
  ];

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const s of shafts) {
    const grad = ctx.createLinearGradient(s.topX1, winY + 24, s.botX2, 430);
    grad.addColorStop(0, `rgba(255, 218, 150, ${baseAlpha * s.mult})`);
    grad.addColorStop(0.55, `rgba(255, 202, 128, ${baseAlpha * s.mult * 0.45})`);
    grad.addColorStop(1, 'rgba(255, 190, 112, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(s.topX1, winY + 24);
    ctx.lineTo(s.topX2, winY + 24);
    ctx.lineTo(s.botX2, 430);
    ctx.lineTo(s.botX1, 430);
    ctx.closePath();
    ctx.fill();
  }

  // Stage 4: sweeping prismatic amber/magenta/emerald fever-dream light shafts
  if (isHorseChaosActive(state)) {
    const feverShafts = [
      { baseTop: winX + 70, wTop: 72, baseBot: 210, wBot: 170, speed: 1.3, phase: 0.0, rgb: '255, 188, 68' },
      { baseTop: winX + 200, wTop: 78, baseBot: 420, wBot: 185, speed: 1.7, phase: 2.1, rgb: '255, 86, 204' },
      { baseTop: winX + 320, wTop: 68, baseBot: 640, wBot: 175, speed: 1.45, phase: 4.2, rgb: '64, 242, 168' }
    ];
    for (const fs of feverShafts) {
      const sweepTop = Math.sin(state.nowSec * fs.speed + fs.phase) * 34;
      const sweepBot = Math.sin(state.nowSec * fs.speed * 0.9 + fs.phase + 0.6) * 95;
      const pulse = 0.72 + 0.28 * Math.sin(state.nowSec * 2.9 + fs.phase);

      const t1 = fs.baseTop + sweepTop;
      const t2 = t1 + fs.wTop;
      const b1 = fs.baseBot + sweepBot;
      const b2 = b1 + fs.wBot;

      const fGrad = ctx.createLinearGradient(t1, winY, b2, 465);
      fGrad.addColorStop(0, `rgba(${fs.rgb}, ${0.18 * pulse})`);
      fGrad.addColorStop(0.6, `rgba(${fs.rgb}, ${0.09 * pulse})`);
      fGrad.addColorStop(1, `rgba(${fs.rgb}, 0)`);
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.moveTo(t1, winY + 12);
      ctx.lineTo(t2, winY + 12);
      ctx.lineTo(b2, 465);
      ctx.lineTo(b1, 465);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawDustMotes(
  ctx: CanvasRenderingContext2D,
  state: EnvironmentDrawState,
  px: number
): void {
  if (state.dustMotes.length === 0) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const mote of state.dustMotes) {
    const mx = mote.x + px * 0.4;
    const my = mote.y;
    // Illuminate motes brightly inside window light shafts (x ~ 140..560) or booth lamps
    const inSunShaft = mx > 130 && mx < 570 && my > 105 && my < 420;
    const inLampCone =
      (Math.abs(mx - 196) < 64 || Math.abs(mx - 404) < 64) && my > 225 && my < 385;
    const litMult = inSunShaft || inLampCone ? 1.0 : 0.34;
    const twinkle = 0.55 + 0.45 * Math.sin(state.nowSec * 2.4 + mote.phase);
    const alpha = clamp((state.comboOverdrive ? 0.65 : 0.45) * litMult * twinkle, 0.04, 0.85);

    ctx.fillStyle = `rgba(255, 224, 154, ${alpha})`;
    ctx.beginPath();
    ctx.arc(mx, my, mote.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawOverdriveAndThermalOverlays(
  ctx: CanvasRenderingContext2D,
  state: EnvironmentDrawState
): void {
  if (state.comboOverdrive) {
    ctx.save();
    const pulse = 0.78 + 0.22 * Math.sin(state.nowSec * 4.2);
    ctx.globalCompositeOperation = 'lighter';
    const overGrad = ctx.createRadialGradient(BASE_W * 0.5, BASE_H * 0.45, 60, BASE_W * 0.5, BASE_H * 0.45, 560);
    overGrad.addColorStop(0, `rgba(255, 194, 84, ${0.14 * pulse})`);
    overGrad.addColorStop(0.65, `rgba(245, 146, 48, ${0.09 * pulse})`);
    overGrad.addColorStop(1, 'rgba(210, 96, 24, 0.02)');
    ctx.fillStyle = overGrad;
    ctx.fillRect(0, 0, BASE_W, BASE_H);
    ctx.restore();
  }

  if (state.thermalMode) {
    ctx.save();
    // Cool indigo-emerald thermal lens tint so thermal patron silhouettes pop
    const thermalGrad = ctx.createLinearGradient(0, 0, 0, BASE_H);
    thermalGrad.addColorStop(0, 'rgba(10, 32, 48, 0.48)');
    thermalGrad.addColorStop(0.6, 'rgba(12, 46, 54, 0.42)');
    thermalGrad.addColorStop(1, 'rgba(8, 24, 38, 0.52)');
    ctx.fillStyle = thermalGrad;
    ctx.fillRect(0, 0, BASE_W, BASE_H);

    // Subtle emerald vignette
    const vig = ctx.createRadialGradient(BASE_W * 0.5, BASE_H * 0.5, 220, BASE_W * 0.5, BASE_H * 0.5, 580);
    vig.addColorStop(0, 'rgba(24, 110, 102, 0)');
    vig.addColorStop(1, 'rgba(12, 68, 72, 0.28)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, BASE_W, BASE_H);
    ctx.restore();
  }
}

function drawBossPlacard(
  ctx: CanvasRenderingContext2D,
  bossName: string,
  nowSec: number
): void {
  const pw = 292;
  const ph = 34;
  const px = (BASE_W - pw) * 0.5;
  const py = 12;
  const pulse = 0.72 + 0.28 * Math.sin(nowSec * 5.0);

  ctx.save();
  // Drop shadow
  ctx.fillStyle = 'rgba(10, 4, 4, 0.55)';
  roundedRectPath(ctx, px + 2, py + 4, pw, ph, 7);
  ctx.fill();

  // Warm crimson placard gradient
  const bg = ctx.createLinearGradient(px, py, px, py + ph);
  bg.addColorStop(0, '#6e1920');
  bg.addColorStop(1, '#3d0c11');
  ctx.fillStyle = bg;
  roundedRectPath(ctx, px, py, pw, ph, 6);
  ctx.fill();

  // Brass/crimson border
  ctx.strokeStyle = `rgba(244, 152, 116, ${0.65 + 0.25 * pulse})`;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Alert indicator LEDs
  ctx.fillStyle = `rgba(255, 116, 98, ${pulse})`;
  ctx.beginPath();
  ctx.arc(px + 16, py + ph * 0.5, 3.5, 0, Math.PI * 2);
  ctx.arc(px + pw - 16, py + ph * 0.5, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Typography
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 9px "Courier New", monospace';
  ctx.fillStyle = '#f6c39c';
  ctx.fillText('INSPECTOR ALERT', BASE_W * 0.5, py + 11);

  ctx.font = 'bold 12px Georgia, serif';
  ctx.fillStyle = '#fff1e0';
  ctx.fillText(bossName.toUpperCase(), BASE_W * 0.5, py + 24);
  ctx.restore();
}

/**
 * Renders the 2.5D lo-fi coffeehouse interior behind patrons and foreground counter.
 */
export function drawEnvironment(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  state: EnvironmentDrawState
): void {
  const px = clamp(state.parallaxX, -6, 6);
  const py = clamp(state.parallaxY, -4, 4);
  const sky = sampleSky(state.shiftProgress);

  ctx.save();
  if (W !== BASE_W || H !== BASE_H) {
    ctx.scale(W / BASE_W, H / BASE_H);
  }

  drawRoomShell(ctx, px, py);
  drawCeilingFan(ctx, state.nowSec, px, py);
  drawWindowBrickPiers(ctx, px, py);
  drawBayWindowAndSky(ctx, state, sky, px, py);

  if (state.solariumCount > 0) {
    drawSolariumCanopy(ctx, state.nowSec, px, py);
  }

  drawChalkboardMenu(ctx, state, px, py);
  drawBackBarAndShelves(ctx, state, px, py);

  if (state.terrariumCount > 0) {
    drawTerrariumStation(ctx, state.nowSec, px, py);
  }
  if (state.coldBrewCount > 0) {
    drawColdBrewTower(ctx, state.nowSec, px, py);
  }
  if (state.roasteryCount > 0) {
    drawRoasteryDrum(ctx, state.nowSec, px, py);
  }

  if (state.chaosStage >= 3 || state.horseActive) {
    drawOvergrownCeilingVinesAndMist(ctx, state, px, py);
  }
  if (isHorseChaosActive(state)) {
    drawLevitatingMugs(ctx, state.nowSec, px, py);
  }

  drawBoothsAndHeatLamps(ctx, state, px, py);
  drawEdisonPendants(ctx, state, sky, px, py);
  drawVolumetricGodRays(ctx, state, sky, px, py);
  drawDustMotes(ctx, state, px);
  drawOverdriveAndThermalOverlays(ctx, state);

  if (state.activeBossName) {
    drawBossPlacard(ctx, state.activeBossName, state.nowSec);
  }

  ctx.restore();
}
