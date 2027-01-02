/**
 * HiDPI 2D Canvas renderer for Roast & Bounce (1–4 simultaneous players).
 * Features:
 *  - Cached offscreen walnut woodgrain + warm cafe spotlight cone
 *  - Gentle ambient coffee steam wisps
 *  - Rotating porcelain coaster medallion with Tom's real latte disc watermark
 *  - Ornate top brass arch with rivets & tapered portafilter cannons with kickback recoil + steam puffs
 *  - Gem-like 3D pegs & toasted biscotti bricks with shadows, enamel sheen, armor rivets, sizzling bomb fuses, caramel drips
 *  - Glass Bean-O-Tron (coffee-bean balls) & graduated Fever column (2x/3x/5x/10x ticks + crema bubbles)
 *  - Ceramic mug catcher with handle, dark crema top, steam, pyramid wings & wood/brass flippers
 *  - Tapered glowing ribbon trails, multi-shape rotating particles (dots, sparks, shards, confetti)
 *  - Smooth last-orange camera zoom + golden rotating sunbeams
 */
import { getFeverMultiplier, simulateTrajectory } from '../sim/physics';
import {
  BOARD_H,
  BOARD_W,
  FEVER_CUPS,
  HURRY_DURATION,
  LAUNCH_Y,
  PLAYER_COLORS,
  ULTRA_FEVER_CUPS,
  type BoardState,
  type Cannon,
  type Peg,
} from '../sim/types';
import { getImage } from './assets';

export type ParticleShape = 'dot' | 'spark' | 'shard' | 'confetti';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  shape: ParticleShape;
  rot: number;
  vrot: number;
}

export interface Popup {
  x: number;
  y: number;
  text: string;
  sub?: string;
  color: string;
  bg?: string;
  life: number;
  maxLife: number;
  big: boolean;
}

export interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface VisualEffects {
  particles: Particle[];
  popups: Popup[];
  shockwaves: Shockwave[];
  shake: number;
  flash: number;
}

export function createVisualEffects(): VisualEffects {
  return {
    particles: [],
    popups: [],
    shockwaves: [],
    shake: 0,
    flash: 0,
  };
}

export function stepVisualEffects(fx: VisualEffects, dt: number, reducedMotion: boolean): void {
  const damp = Math.pow(0.002, dt);
  fx.shake *= damp;
  if (fx.shake < 0.2) fx.shake = 0;
  fx.flash = Math.max(0, fx.flash - dt * 2.2);

  for (let i = fx.particles.length - 1; i >= 0; i--) {
    const p = fx.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      fx.particles.splice(i, 1);
      continue;
    }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vrot * dt;
  }

  for (let i = fx.popups.length - 1; i >= 0; i--) {
    const pop = fx.popups[i];
    pop.life -= dt;
    if (pop.life <= 0) {
      fx.popups.splice(i, 1);
      continue;
    }
    pop.y -= (reducedMotion ? 10 : 28) * dt;
  }

  for (let i = fx.shockwaves.length - 1; i >= 0; i--) {
    const sw = fx.shockwaves[i];
    sw.life -= dt;
    if (sw.life <= 0) {
      fx.shockwaves.splice(i, 1);
      continue;
    }
    const t = 1 - sw.life / sw.maxLife;
    sw.r = sw.maxR * t;
  }
}

export function spawnBurst(
  fx: VisualEffects,
  x: number,
  y: number,
  color: string,
  count: number,
  speed = 180,
  reducedMotion = false,
  shape: ParticleShape = 'dot',
): void {
  const n = reducedMotion ? Math.max(2, Math.floor(count * 0.3)) : count;
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.6;
    const s = speed * (0.45 + Math.random() * 0.8);
    fx.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - (shape === 'confetti' ? 110 : 48),
      r: shape === 'confetti' ? 4 + Math.random() * 3.5 : shape === 'spark' ? 4.5 + Math.random() * 3 : 2.3 + Math.random() * 3.4,
      color,
      life: shape === 'confetti' ? 1.1 + Math.random() * 0.6 : 0.45 + Math.random() * 0.38,
      maxLife: shape === 'confetti' ? 1.7 : 0.83,
      gravity: shape === 'confetti' ? 185 : 340,
      shape,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 9,
    });
  }
}

export function spawnPopup(
  fx: VisualEffects,
  x: number,
  y: number,
  text: string,
  color: string,
  big = false,
  sub?: string,
  bg?: string,
): void {
  let nx = Math.max(big ? 92 : 76, Math.min(BOARD_W - (big ? 92 : 76), x));
  let ny = Math.max(big ? 78 : 60, Math.min(BOARD_H - (big ? 64 : 54), y));

  if (big) {
    let bigCount = 0;
    let oldestBigIdx = -1;
    for (let i = 0; i < fx.popups.length; i++) {
      if (fx.popups[i].big) {
        if (oldestBigIdx === -1) oldestBigIdx = i;
        bigCount++;
      }
    }
    if (bigCount >= 4 && oldestBigIdx !== -1) {
      fx.popups.splice(oldestBigIdx, 1);
    }

    for (let tries = 0; tries < 5; tries++) {
      const collides = fx.popups.some(
        (p) => p.big && Math.abs(p.x - nx) < 150 && Math.abs(p.y - ny) < 44,
      );
      if (!collides) break;
      if (ny - 46 >= 78) ny -= 46;
      else ny = Math.min(BOARD_H - 64, ny + 46);
    }
  }

  fx.popups.push({
    x: nx,
    y: ny,
    text,
    sub,
    color,
    bg,
    life: big ? 1.55 : 0.9,
    maxLife: big ? 1.55 : 0.9,
    big,
  });
}

let cachedBoardTex: HTMLCanvasElement | null = null;

function getWalnutBoardTexture(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedBoardTex) return cachedBoardTex;

  const off = document.createElement('canvas');
  off.width = BOARD_W;
  off.height = BOARD_H;
  const octx = off.getContext('2d');
  if (!octx) return null;

  // Deep espresso walnut base gradient
  const base = octx.createRadialGradient(BOARD_W / 2, BOARD_H * 0.34, 30, BOARD_W / 2, BOARD_H * 0.5, 560);
  base.addColorStop(0, '#472E21');
  base.addColorStop(0.55, '#2A1A13');
  base.addColorStop(1, '#170E0A');
  octx.fillStyle = base;
  octx.fillRect(0, 0, BOARD_W, BOARD_H);

  // Subtle horizontal walnut woodgrain bands
  octx.save();
  for (let y = 0; y < BOARD_H; y += 6) {
    const wave = Math.sin(y * 0.045) * 0.5 + 0.5;
    const alpha = 0.025 + wave * 0.035;
    octx.strokeStyle = y % 12 === 0 ? `rgba(18, 9, 5, ${alpha})` : `rgba(255, 214, 165, ${alpha * 0.45})`;
    octx.lineWidth = 2 + (y % 18 === 0 ? 1.5 : 0);
    octx.beginPath();
    octx.moveTo(0, y);
    for (let x = 0; x <= BOARD_W; x += 40) {
      octx.lineTo(x, y + Math.sin(x * 0.008 + y * 0.03) * 3.2);
    }
    octx.stroke();
  }
  octx.restore();

  // Warm overhead café spotlight cone
  const spot = octx.createRadialGradient(BOARD_W / 2, -20, 40, BOARD_W / 2, 160, 480);
  spot.addColorStop(0, 'rgba(255, 226, 168, 0.22)');
  spot.addColorStop(0.45, 'rgba(255, 196, 120, 0.06)');
  spot.addColorStop(1, 'transparent');
  octx.fillStyle = spot;
  octx.fillRect(0, 0, BOARD_W, BOARD_H);

  // Subtle brass blueprint arcs
  octx.strokeStyle = 'rgba(255, 224, 178, 0.04)';
  octx.lineWidth = 1;
  for (let r = 120; r <= 440; r += 80) {
    octx.beginPath();
    octx.arc(BOARD_W / 2, BOARD_H * 0.49, r, 0, Math.PI * 2);
    octx.stroke();
  }

  // Ornate brass corner brackets
  octx.strokeStyle = 'rgba(241, 177, 43, 0.42)';
  octx.lineWidth = 3;
  const corners: readonly [number, number, number, number][] = [
    [14, 14, 1, 1],
    [BOARD_W - 14, 14, -1, 1],
    [14, BOARD_H - 14, 1, -1],
    [BOARD_W - 14, BOARD_H - 14, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    octx.beginPath();
    octx.moveTo(cx + dx * 28, cy);
    octx.lineTo(cx, cy);
    octx.lineTo(cx, cy + dy * 28);
    octx.stroke();
    octx.fillStyle = '#FCD34D';
    octx.beginPath();
    octx.arc(cx + dx * 8, cy + dy * 8, 2.5, 0, Math.PI * 2);
    octx.fill();
  }

  cachedBoardTex = off;
  return off;
}

function pegColors(peg: Peg): { hi: string; mid: string; deep: string; glow: string } {
  if (peg.kind === 'orange') return { hi: '#FFF2DE', mid: '#FF7A1F', deep: '#B83900', glow: '#FFB347' };
  if (peg.kind === 'green') return { hi: '#E8FFF4', mid: '#19C26A', deep: '#076E3A', glow: '#6EE7B7' };
  if (peg.kind === 'purple') return { hi: '#FAF2FF', mid: '#A855F7', deep: '#5B189A', glow: '#D8B4FE' };
  if (peg.kind === 'star') return { hi: '#FFFCE6', mid: '#FFC61A', deep: '#B45309', glow: '#FEF08A' };
  return { hi: '#EFF6FF', mid: '#3B82F6', deep: '#1E3A8A', glow: '#93C5FD' };
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawBoardBackdrop(ctx: CanvasRenderingContext2D, board: BoardState, time: number, reducedMotion: boolean): void {
  const tex = getWalnutBoardTexture();
  if (tex) {
    ctx.drawImage(tex, 0, 0);
  } else {
    ctx.fillStyle = '#261812';
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);
  }

  // Gentle ambient café steam wisps rising in the background
  if (!reducedMotion) {
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const baseX = 160 + i * 165;
      const sway = Math.sin(time * 0.55 + i * 1.9) * 28;
      const progress = (time * 0.14 + i * 0.27) % 1;
      const yStart = BOARD_H - 90 - progress * 220;
      ctx.globalAlpha = Math.sin(progress * Math.PI) * 0.06;
      ctx.strokeStyle = '#FFF8E6';
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(baseX + sway * 0.4, yStart + 140);
      ctx.bezierCurveTo(baseX - sway, yStart + 70, baseX + sway, yStart + 20, baseX, yStart - 60);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Porcelain coaster medallion framing Tom's real latte disc watermark
  const discImg = getImage(board.spec.artDisc);
  const cx = BOARD_W / 2;
  const cy = BOARD_H * 0.49;
  const rad = 176;

  ctx.save();
  // Soft shadow under coaster
  ctx.beginPath();
  ctx.arc(cx, cy + 5, rad + 16, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.fill();

  // Cream porcelain saucer rim
  const rimGrad = ctx.createRadialGradient(cx, cy, rad - 4, cx, cy, rad + 14);
  rimGrad.addColorStop(0, 'rgba(255, 248, 232, 0.16)');
  rimGrad.addColorStop(0.7, 'rgba(218, 194, 158, 0.11)');
  rimGrad.addColorStop(1, 'rgba(130, 90, 52, 0.06)');
  ctx.beginPath();
  ctx.arc(cx, cy, rad + 13, 0, Math.PI * 2);
  ctx.fillStyle = rimGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(241, 177, 43, 0.26)';
  ctx.lineWidth = 2;
  ctx.stroke();

  if (discImg) {
    ctx.save();
    ctx.translate(cx, cy);
    if (!reducedMotion) ctx.rotate(time * 0.055);
    ctx.globalAlpha = board.feverActive ? 0.28 : 0.19;
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(discImg, -rad - 2, -rad - 2, (rad + 2) * 2, (rad + 2) * 2);
    ctx.restore();
  }
  ctx.restore();

  // Mirror Mug bottom angled corner kickers when relic owned
  if (board.relics.some((r) => r.includes('mirror-mug'))) {
    ctx.save();
    ctx.strokeStyle = '#FFC61A';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(8, BOARD_H - 96);
    ctx.lineTo(106, BOARD_H - 22);
    ctx.moveTo(BOARD_W - 8, BOARD_H - 96);
    ctx.lineTo(BOARD_W - 106, BOARD_H - 22);
    ctx.stroke();
    ctx.restore();
  }

  // Subtle brass top rail mounting bar spanning across all cannon turrets
  ctx.save();
  const railGrad = ctx.createLinearGradient(0, 14, 0, 32);
  railGrad.addColorStop(0, '#78481A');
  railGrad.addColorStop(0.5, '#FCD34D');
  railGrad.addColorStop(1, '#45240C');
  ctx.strokeStyle = railGrad;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(32, 24);
  ctx.quadraticCurveTo(BOARD_W / 2, 10, BOARD_W - 32, 24);
  ctx.stroke();
  for (let rx = 70; rx <= BOARD_W - 70; rx += 110) {
    ctx.fillStyle = '#FFF7ED';
    ctx.beginPath();
    ctx.arc(rx, 24 - Math.sin(((rx - 32) / (BOARD_W - 64)) * Math.PI) * 7, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Outer brass frame (rainbow pulsing during Extreme Fever!)
  ctx.save();
  ctx.strokeStyle = board.feverActive
    ? `hsl(${(time * 220) % 360}, 92%, 65%)`
    : 'rgba(241, 177, 43, 0.45)';
  ctx.lineWidth = board.feverActive ? 6 : 3;
  ctx.strokeRect(5, 5, BOARD_W - 10, BOARD_H - 10);
  ctx.restore();

  // Subtle stage label above mug lane
  ctx.save();
  ctx.fillStyle = 'rgba(255, 244, 224, 0.42)';
  ctx.font = '700 13px "Overpass Variable", ui-sans-serif, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `${board.spec.isBoss ? 'Boss: ' : ''}${board.spec.name} · Seed ${board.spec.seedCode}`,
    BOARD_W / 2,
    BOARD_H - 64,
  );
  ctx.restore();
}

function drawRails(ctx: CanvasRenderingContext2D, board: BoardState, time: number): void {
  const fever = getFeverMultiplier(board);

  // Left rail: beveled Glass Bean-O-Tron showing P1 roasted coffee-bean balls
  ctx.save();
  const lx = 12;
  const ly = 112;
  const lw = 19;
  const lh = 228;
  drawRoundedRect(ctx, lx, ly, lw, lh, 9);
  ctx.fillStyle = 'rgba(14, 8, 5, 0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(241, 177, 43, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Brass end caps
  ctx.fillStyle = '#B45309';
  drawRoundedRect(ctx, lx - 2, ly - 5, lw + 4, 8, 3);
  ctx.fill();
  drawRoundedRect(ctx, lx - 2, ly + lh - 3, lw + 4, 8, 3);
  ctx.fill();

  const maxShow = Math.min(11, board.cannons[0].ballsLeft);
  for (let i = 0; i < maxShow; i++) {
    const by = ly + lh - 14 - i * 19;
    ctx.beginPath();
    ctx.arc(lx + lw / 2, by, 6.8, 0, Math.PI * 2);
    const bg = ctx.createRadialGradient(lx + lw / 2 - 2, by - 2, 1, lx + lw / 2, by, 7);
    bg.addColorStop(0, '#FDE68A');
    bg.addColorStop(0.55, PLAYER_COLORS[0]);
    bg.addColorStop(1, '#78350F');
    ctx.fillStyle = bg;
    ctx.fill();
    // Subtle roasted bean center crease
    ctx.strokeStyle = 'rgba(69, 26, 3, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(lx + lw / 2 - 1, by - 4);
    ctx.quadraticCurveTo(lx + lw / 2 + 1.5, by, lx + lw / 2 - 1, by + 4);
    ctx.stroke();
  }
  // Glass specular highlight streak
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(lx + 3, ly + 8, 3.5, lh - 16);

  // Right rail: Graduated Fever Column with 2x / 3x / 5x / 10x ticks & bubbles
  const rx = BOARD_W - 31;
  drawRoundedRect(ctx, rx, ly, lw, lh, 9);
  ctx.fillStyle = 'rgba(14, 8, 5, 0.78)';
  ctx.fill();
  ctx.strokeStyle = board.feverActive ? '#FFC61A' : 'rgba(241, 177, 43, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const fillH = Math.round((lh - 8) * fever.ratio);
  const fGrad = ctx.createLinearGradient(0, ly + lh, 0, ly);
  fGrad.addColorStop(0, '#D97706');
  fGrad.addColorStop(0.5, '#FF5C1F');
  fGrad.addColorStop(1, '#FFC61A');
  ctx.fillStyle = fGrad;
  if (fillH > 0) {
    drawRoundedRect(ctx, rx + 3, ly + lh - 4 - fillH, lw - 6, fillH, 5);
    ctx.fill();
    // Animated crema bubbles rising inside Fever liquid
    ctx.fillStyle = 'rgba(255, 251, 235, 0.55)';
    for (let i = 0; i < 4; i++) {
      const bProg = (time * 0.45 + i * 0.25) % 1;
      const bx = rx + 6 + ((i * 7) % 8);
      const by = ly + lh - 8 - bProg * Math.max(8, fillH - 8);
      ctx.beginPath();
      ctx.arc(bx, by, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Tick marks & multiplier labels
  ctx.font = '800 9px "Overpass Variable", ui-sans-serif, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  const ticks: readonly [number, string][] = [
    [0.25, '2×'],
    [0.45, '3×'],
    [0.65, '5×'],
    [0.85, '10×'],
  ];
  for (const [ratio, label] of ticks) {
    const ty = ly + lh - 4 - ratio * (lh - 8);
    ctx.strokeStyle = 'rgba(255, 248, 230, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(rx + 2, ty);
    ctx.lineTo(rx + lw - 2, ty);
    ctx.stroke();
    ctx.fillStyle = fever.ratio >= ratio ? '#FFC61A' : 'rgba(255, 248, 230, 0.55)';
    ctx.fillText(label, rx - 4, ty);
  }
  // Brass end caps on right rail
  ctx.fillStyle = '#B45309';
  drawRoundedRect(ctx, rx - 2, ly - 5, lw + 4, 8, 3);
  ctx.fill();
  drawRoundedRect(ctx, rx - 2, ly + lh - 3, lw + 4, 8, 3);
  ctx.fill();
  ctx.restore();
}

function drawPortals(ctx: CanvasRenderingContext2D, board: BoardState, time: number): void {
  for (const p of board.portals) {
    ctx.save();
    ctx.translate(p.x, p.y);
    const pulseScale = 1 + p.pulse * 0.45;
    ctx.scale(pulseScale, pulseScale);

    const grad = ctx.createRadialGradient(0, 0, 3, 0, 0, p.r + 8);
    grad.addColorStop(0, '#090D1A');
    grad.addColorStop(0.5, p.color);
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, p.r + 8, 0, Math.PI * 2);
    ctx.fill();

    // Outer dashed ring
    ctx.save();
    ctx.rotate(time * 2.8 * (p.id % 2 === 0 ? 1 : -1));
    ctx.strokeStyle = '#FFFDF5';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, p.r - 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Counter-rotating inner swirl
    ctx.save();
    ctx.rotate(-time * 4.2 * (p.id % 2 === 0 ? 1 : -1));
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, p.r * 0.56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }
}

function drawBumpers(ctx: CanvasRenderingContext2D, board: BoardState): void {
  for (const b of board.bumpers) {
    ctx.save();
    ctx.translate(b.x, b.y);
    const s = 1 + b.pulse * 0.35;
    ctx.scale(s, s);

    // Contact shadow
    ctx.beginPath();
    ctx.arc(0, 4, b.r + 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.fill();

    // Milled outer brass collar
    ctx.beginPath();
    ctx.arc(0, 0, b.r + 3, 0, Math.PI * 2);
    ctx.fillStyle = b.pulse > 0 ? '#FEF08A' : '#92400E';
    ctx.fill();
    ctx.strokeStyle = '#FFF7ED';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Inner polished espresso tamper face
    const grad = ctx.createRadialGradient(-5, -5, 2, 0, 0, b.r - 2);
    grad.addColorStop(0, '#FEF3C7');
    grad.addColorStop(0.5, '#D97706');
    grad.addColorStop(1, '#78350F');
    ctx.beginPath();
    ctx.arc(0, 0, b.r - 2, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.72)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, b.r * 0.48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawPeg(ctx: CanvasRenderingContext2D, peg: Peg, time: number, isMultiplayer: boolean): void {
  if (peg.removed) return;
  const col = pegColors(peg);
  ctx.save();
  ctx.translate(peg.x, peg.y);
  const scale = peg.pulse > 0 ? 1 + peg.pulse * 0.55 : 1;
  ctx.scale(scale, scale);

  if (peg.shape === 'brick') {
    ctx.rotate(peg.angle);
    const w = peg.halfLen * 2 + peg.r * 2;
    const h = peg.r * 2;

    // Grounded drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    drawRoundedRect(ctx, -w / 2, -h / 2 + 3, w, h, peg.r);
    ctx.fill();

    if (peg.lit) {
      ctx.shadowColor = col.glow;
      ctx.shadowBlur = 18;
    }

    const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    grad.addColorStop(0, peg.lit ? '#FFFFFF' : col.hi);
    grad.addColorStop(0.28, peg.lit ? col.glow : col.mid);
    grad.addColorStop(1, col.deep);

    drawRoundedRect(ctx, -w / 2, -h / 2, w, h, peg.r);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = peg.lit ? 2.6 : 1.7;
    ctx.strokeStyle =
      peg.lit && isMultiplayer
        ? peg.hitBy === 'multi'
          ? '#FFC61A'
          : PLAYER_COLORS[peg.hitBy ?? 0]
        : peg.lit
          ? '#FFFFFF'
          : 'rgba(255,255,255,0.68)';
    ctx.stroke();

    // Biscotti enamel specular bar
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    drawRoundedRect(ctx, -w / 2 + 6, -h / 2 + 2.5, w - 12, 4.2, 2);
    ctx.fill();
  } else {
    // Contact shadow
    ctx.beginPath();
    ctx.arc(0, 3, peg.r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.fill();

    if (peg.lit) {
      ctx.shadowColor = col.glow;
      ctx.shadowBlur = 18;
    }

    // 3D glossy gem gradient
    const grad = ctx.createRadialGradient(-peg.r * 0.32, -peg.r * 0.36, 1.2, 0, 0, peg.r);
    grad.addColorStop(0, peg.lit ? '#FFFFFF' : col.hi);
    grad.addColorStop(0.32, peg.lit ? col.glow : col.mid);
    grad.addColorStop(1, col.deep);

    ctx.beginPath();
    ctx.arc(0, 0, peg.r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Rim color shows owning player in simultaneous multiplayer (gold = Photo Finish!)
    ctx.lineWidth = peg.lit && isMultiplayer ? 3.2 : 1.6;
    ctx.strokeStyle =
      peg.lit && isMultiplayer
        ? peg.hitBy === 'multi'
          ? '#FFC61A'
          : PLAYER_COLORS[peg.hitBy ?? 0]
        : peg.lit
          ? '#FFFFFF'
          : 'rgba(255,255,255,0.72)';
    ctx.stroke();

    // Crisp top-left crescent specular glint
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.beginPath();
    ctx.ellipse(-peg.r * 0.32, -peg.r * 0.38, peg.r * 0.28, peg.r * 0.16, -0.55, 0, Math.PI * 2);
    ctx.fill();

    // Gold Star peg emblem with gentle twinkle
    if (peg.kind === 'star') {
      ctx.save();
      ctx.rotate(Math.sin(time * 2.5 + peg.id) * 0.18);
      ctx.fillStyle = peg.lit ? '#FFFFFF' : '#744700';
      ctx.font = '800 13px "Overpass Variable", ui-sans-serif, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', 0, 0.5);
      ctx.restore();
    }
  }

  // Twist overlays (armor rivets, sizzling bomb fuse, caramel glaze)
  ctx.shadowBlur = 0;
  if (peg.armor > 0) {
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 3;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, peg.r + 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (peg.r + 3), Math.sin(a) * (peg.r + 3), 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (peg.modifier === 'bomb' && !peg.detonated) {
    const flicker = 0.5 + 0.5 * Math.sin(time * 14 + peg.id);
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(peg.r * 0.45, -peg.r * 0.45);
    ctx.lineTo(peg.r * 0.78, -peg.r * 0.85);
    ctx.stroke();
    ctx.fillStyle = flicker > 0.45 ? '#EF4444' : '#FEF08A';
    ctx.beginPath();
    ctx.arc(peg.r * 0.82, -peg.r * 0.88, 3.6 + flicker * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (peg.modifier === 'caramel') {
    ctx.fillStyle = '#F59E0B';
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, peg.r * 0.72, 4.4, 0, Math.PI);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawAimGuide(ctx: CanvasRenderingContext2D, board: BoardState, cannon: Cannon): void {
  if (board.phase !== 'aiming' && !(board.isMultiplayer && board.shotRhythm === 'free' && cannon.reloadTimer <= 0)) {
    return;
  }
  if (cannon.ballsLeft <= 0) return;

  const angle = cannon.locked ? cannon.lockedAngle : cannon.angle;
  const allowBounce = cannon.guideTurns > 0;
  const sim = simulateTrajectory(board, cannon.owner, angle, allowBounce ? 150 : 95, allowBounce);
  const color = PLAYER_COLORS[cannon.owner];

  ctx.save();
  for (let i = 0; i < sim.points.length; i++) {
    const pt = sim.points[i];
    const alpha = Math.max(0.22, 0.92 - (i / sim.points.length) * 0.68);
    ctx.globalAlpha = cannon.locked ? alpha * 0.96 : alpha;
    ctx.fillStyle = cannon.locked ? '#1FA864' : color;
    ctx.strokeStyle = 'rgba(20, 12, 8, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, i === sim.points.length - 1 ? 4.2 : 2.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  if (allowBounce && sim.bouncePoints.length > 0) {
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 2.8;
    ctx.setLineDash([7, 5]);
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(sim.bouncePoints[0].x, sim.bouncePoints[0].y);
    for (const bp of sim.bouncePoints) ctx.lineTo(bp.x, bp.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawCannon(ctx: CanvasRenderingContext2D, board: BoardState, cannon: Cannon): void {
  const accent = PLAYER_COLORS[cannon.owner];
  const angle = cannon.locked ? cannon.lockedAngle : cannon.angle;
  const isHeavyNext =
    (board.relics[cannon.owner] ?? []).includes('heavy-tamper') && (cannon.shotsFired + 1) % 3 === 0;
  const isFireball = cannon.fireballTurns > 0;
  const kick = cannon.recoil * 7.5;

  ctx.save();
  ctx.translate(cannon.x, cannon.y);

  // Hurry-Up countdown arc in Sync Fire multiplayer
  if (board.isMultiplayer && board.phase === 'aiming' && !cannon.locked && cannon.hurryTimer > 0) {
    const frac = cannon.hurryTimer / HURRY_DURATION;
    ctx.beginPath();
    ctx.arc(0, 0, 31, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
    ctx.strokeStyle = '#FF5C1F';
    ctx.lineWidth = 5;
    ctx.stroke();
  } else if (cannon.locked && board.isMultiplayer && board.phase === 'aiming') {
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.strokeStyle = '#1FA864';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  // Tapered metallic portafilter barrel with recoil kickback
  ctx.save();
  ctx.rotate(angle - Math.PI / 2);
  ctx.translate(0, -kick);
  const barrelGrad = ctx.createLinearGradient(-11, 0, 11, 0);
  if (isFireball) {
    barrelGrad.addColorStop(0, '#991B1B');
    barrelGrad.addColorStop(0.5, '#FCA5A5');
    barrelGrad.addColorStop(1, '#7F1D1D');
  } else if (isHeavyNext) {
    barrelGrad.addColorStop(0, '#451A03');
    barrelGrad.addColorStop(0.5, '#D97706');
    barrelGrad.addColorStop(1, '#451A03');
  } else {
    barrelGrad.addColorStop(0, '#1F1815');
    barrelGrad.addColorStop(0.42, '#6E5B50');
    barrelGrad.addColorStop(1, '#1F1815');
  }
  ctx.fillStyle = barrelGrad;
  ctx.strokeStyle = cannon.locked ? '#1FA864' : accent;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-11, -2);
  ctx.lineTo(11, -2);
  ctx.lineTo(8.5, 31);
  ctx.lineTo(-8.5, 31);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Polished brass muzzle ring
  ctx.fillStyle = '#FDE68A';
  ctx.strokeStyle = '#78350F';
  ctx.lineWidth = 1.4;
  drawRoundedRect(ctx, -10.5, 25, 21, 6, 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Turret cap shadow
  ctx.beginPath();
  ctx.arc(0, 3, 18, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fill();

  // Turret cap
  ctx.beginPath();
  ctx.arc(0, 0, 17, 0, Math.PI * 2);
  ctx.fillStyle = '#FFF8E6';
  ctx.fill();
  ctx.lineWidth = 3.6;
  ctx.strokeStyle = cannon.locked ? '#1FA864' : accent;
  ctx.stroke();

  // Label P1–P4 inside turret cap (shows small dot in solo)
  ctx.fillStyle = '#191F4F';
  ctx.font = '800 12px "Overpass Variable", ui-sans-serif, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(board.isMultiplayer ? `P${cannon.owner + 1}` : '●', 0, 0.5);

  ctx.restore();
}

function drawSteamPuffs(ctx: CanvasRenderingContext2D, board: BoardState): void {
  for (const s of board.steamPuffs) {
    const t = 1 - s.ttl / s.maxTtl;
    ctx.save();
    ctx.globalAlpha = (1 - t) * 0.55;
    ctx.fillStyle = '#FFF8E6';
    const px = s.x + Math.cos(s.angle) * t * 18;
    const py = s.y + Math.sin(s.angle) * t * 18;
    ctx.beginPath();
    ctx.arc(px, py, 6 + t * 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawCatcherAndFlippers(ctx: CanvasRenderingContext2D, board: BoardState, time: number, reducedMotion: boolean): void {
  const c = board.catcher;

  // Scout wooden/brass pinball flippers
  if (board.cannons.some((cn) => cn.flipperTurns > 0)) {
    for (const f of board.flippers) {
      const tipX = f.pivotX + Math.cos(f.angle) * f.length;
      const tipY = f.pivotY + Math.sin(f.angle) * f.length;
      ctx.save();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 16;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(f.pivotX, f.pivotY + 4);
      ctx.lineTo(tipX, tipY + 4);
      ctx.stroke();

      ctx.strokeStyle = f.pressed ? '#FFC61A' : '#FFF8E6';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(f.pivotX, f.pivotY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.strokeStyle = '#6A4023';
      ctx.lineWidth = 7.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  // Fever Mode: 5 theater-lit bottom bonus cups
  if (board.phase === 'fever') {
    const cups = board.feverUltra ? ULTRA_FEVER_CUPS : FEVER_CUPS;
    const cupW = BOARD_W / 5;
    for (let i = 0; i < 5; i++) {
      const x = i * cupW;
      const isJackpot = i === 2 || board.feverUltra;
      const glowPulse = 0.78 + 0.22 * Math.sin(time * 9 + i);
      ctx.save();
      ctx.fillStyle = isJackpot ? '#FFC61A' : i === 1 || i === 3 ? '#F59E0B' : '#00684A';
      ctx.globalAlpha = board.feverCupHits[i] > 0 ? 1 : glowPulse;
      drawRoundedRect(ctx, x + 6, BOARD_H - 46, cupW - 12, 38, 10);
      ctx.fill();
      ctx.strokeStyle = '#FFF8E6';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.fillStyle = isJackpot ? '#14161F' : '#FFFFFF';
      ctx.font = '800 15px "Overpass Variable", ui-sans-serif, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${Math.round(cups[i] / 1000)}k`, x + cupW / 2, BOARD_H - 27);
      ctx.restore();
    }
    return;
  }

  // Gleaming Porcelain Mug Free Ball Catcher
  ctx.save();
  ctx.translate(c.x, c.y);

  // Rising mini steam wisps above mug
  if (!reducedMotion) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 248, 232, 0.25)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (const sx of [-c.halfW * 0.45, 0, c.halfW * 0.45]) {
      const sway = Math.sin(time * 3 + sx) * 4;
      ctx.beginPath();
      ctx.moveTo(sx, -8);
      ctx.quadraticCurveTo(sx + sway, -18, sx - sway * 0.5, -26);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Scout Pyramid wings
  if (c.pyramidTurns > 0) {
    ctx.fillStyle = '#F59E0B';
    ctx.strokeStyle = '#FFF8E6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-c.halfW, -6);
    ctx.lineTo(-c.halfW - 44, 14);
    ctx.lineTo(-c.halfW, 14);
    ctx.closePath();
    ctx.moveTo(c.halfW, -6);
    ctx.lineTo(c.halfW + 44, 14);
    ctx.lineTo(c.halfW, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Ceramic mug side handle
  ctx.strokeStyle = '#FFFDF5';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(c.halfW, 7, 10, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.strokeStyle = '#6A4023';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Contact shadow under mug
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  drawRoundedRect(ctx, -c.halfW + 2, -2, c.halfW * 2 - 4, 26, 8);
  ctx.fill();

  // Mug ceramic body gradient
  const glow = c.flash > 0 || board.starSurgeActive;
  const bodyGrad = ctx.createLinearGradient(0, -6, 0, 22);
  bodyGrad.addColorStop(0, glow ? '#FEF9C3' : '#FFFFFF');
  bodyGrad.addColorStop(1, glow ? '#FDE68A' : '#E5D9C3');
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = c.flash > 0 ? '#1FA864' : '#6A4023';
  ctx.lineWidth = 2.8;
  drawRoundedRect(ctx, -c.halfW, -6, c.halfW * 2, 26, 8);
  ctx.fill();
  ctx.stroke();

  // Rich espresso crema band inside rim
  ctx.fillStyle = '#5B3419';
  drawRoundedRect(ctx, -c.halfW + 5, -3.5, c.halfW * 2 - 10, 7, 3);
  ctx.fill();

  // Golden bevel rim bounce caps
  for (const sx of [-c.halfW, c.halfW]) {
    ctx.beginPath();
    ctx.arc(sx, -6, 6.8, 0, Math.PI * 2);
    ctx.fillStyle = '#FFC61A';
    ctx.fill();
    ctx.strokeStyle = '#6A4023';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.fillStyle = '#191F4F';
  ctx.font = '800 11px "Overpass Variable", ui-sans-serif, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FREE BALL', 0, 12);

  ctx.restore();
}

function drawBalls(ctx: CanvasRenderingContext2D, board: BoardState): void {
  for (const ball of board.balls) {
    if (!ball.active) continue;
    const baseColor = ball.isBonusGold
      ? '#FFC61A'
      : ball.fireball
        ? '#EF4444'
        : PLAYER_COLORS[ball.owner];

    // Tapered glowing ribbon trail
    if (ball.trail.length >= 2) {
      ctx.save();
      for (let i = 1; i < ball.trail.length; i++) {
        const a = ball.trail[i - 1];
        const b = ball.trail[i];
        const frac = i / ball.trail.length;
        ctx.globalAlpha = frac * 0.55;
        ctx.strokeStyle = baseColor;
        ctx.lineWidth = Math.max(1.5, ball.r * 1.45 * frac);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Ball body with specular sheen
    ctx.save();
    ctx.translate(ball.x, ball.y);
    if (ball.ghostly) ctx.globalAlpha = 0.52;
    if (ball.fireball || ball.isBonusGold) {
      ctx.shadowColor = baseColor;
      ctx.shadowBlur = 18;
    }

    const grad = ctx.createRadialGradient(-ball.r * 0.32, -ball.r * 0.35, 1.2, 0, 0, ball.r);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.35, ball.isBonusGold ? '#FEF08A' : ball.fireball ? '#FCA5A5' : baseColor);
    grad.addColorStop(1, ball.heavy ? '#451A03' : baseColor);
    ctx.beginPath();
    ctx.arc(0, 0, ball.r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.lineWidth = 2;
    ctx.strokeStyle = ball.ghostly ? '#E2E8F0' : '#FFFFFF';
    ctx.stroke();

    if (ball.spookyLeft > 0) {
      ctx.strokeStyle = '#C084FC';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, ball.r + 3.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, fx: VisualEffects): void {
  for (const p of fx.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    if (p.shape === 'confetti') {
      ctx.fillRect(-p.r, -p.r * 0.45, p.r * 2, p.r * 0.9);
    } else if (p.shape === 'shard') {
      ctx.beginPath();
      ctx.moveTo(0, -p.r);
      ctx.lineTo(p.r * 0.85, p.r);
      ctx.lineTo(-p.r * 0.85, p.r * 0.5);
      ctx.closePath();
      ctx.fill();
    } else if (p.shape === 'spark') {
      ctx.fillRect(-p.r, -1.3, p.r * 2, 2.6);
      ctx.fillRect(-1.3, -p.r, 2.6, p.r * 2);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function renderBoard(
  ctx: CanvasRenderingContext2D,
  board: BoardState,
  fx: VisualEffects,
  reducedMotion: boolean,
): void {
  const time = board.simTime;
  ctx.save();

  // Smooth camera zoom interpolated from physics state during last-orange drama
  if (board.camZoom > 1.005 && !reducedMotion) {
    ctx.translate(BOARD_W / 2, BOARD_H / 2);
    ctx.scale(board.camZoom, board.camZoom);
    ctx.translate(-board.camX, -board.camY);
  }

  // Screen shake
  if (fx.shake > 0 && !reducedMotion) {
    ctx.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
  }

  drawBoardBackdrop(ctx, board, time, reducedMotion);

  // Rotating golden sunbeams behind the final orange peg during dramatic slow-mo!
  if (board.slowMo < 0.5 && board.zoomTarget && !reducedMotion) {
    ctx.save();
    ctx.translate(board.zoomTarget.x, board.zoomTarget.y);
    ctx.rotate(time * 0.9);
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = 'rgba(255, 198, 26, 0.14)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-18, -190);
      ctx.lineTo(18, -190);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  drawRails(ctx, board, time);
  drawPortals(ctx, board, time);
  drawBumpers(ctx, board);

  for (const peg of board.pegs) {
    drawPeg(ctx, peg, time, board.isMultiplayer);
  }

  // Lightning arcs
  for (const arc of board.lightningArcs) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, arc.ttl / 0.4);
    ctx.strokeStyle = arc.color;
    ctx.lineWidth = 4;
    ctx.shadowColor = arc.color;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(arc.x1, arc.y1);
    const midX = (arc.x1 + arc.x2) / 2 + (Math.random() - 0.5) * 26;
    const midY = (arc.y1 + arc.y2) / 2 + (Math.random() - 0.5) * 20;
    ctx.lineTo(midX, midY);
    ctx.lineTo(arc.x2, arc.y2);
    ctx.stroke();
    ctx.restore();
  }

  for (const c of board.cannons) {
    drawAimGuide(ctx, board, c);
  }
  drawCatcherAndFlippers(ctx, board, time, reducedMotion);
  drawBalls(ctx, board);
  drawSteamPuffs(ctx, board);
  for (const c of board.cannons) {
    drawCannon(ctx, board, c);
  }

  // Shockwaves
  for (const sw of fx.shockwaves) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, sw.life / sw.maxLife);
    ctx.strokeStyle = sw.color;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawParticles(ctx, fx);
  ctx.restore();

  // Warm slow-mo golden vignette
  if (board.slowMo < 0.5) {
    ctx.save();
    const vg = ctx.createRadialGradient(BOARD_W / 2, BOARD_H / 2, 160, BOARD_W / 2, BOARD_H / 2, 460);
    vg.addColorStop(0, 'transparent');
    vg.addColorStop(1, 'rgba(245, 158, 11, 0.3)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);
    ctx.restore();
  }

  // Brief impact flash
  if (fx.flash > 0 && !reducedMotion) {
    ctx.save();
    ctx.fillStyle = `rgba(255, 248, 220, ${fx.flash * 0.24})`;
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);
    ctx.restore();
  }

  // Extreme Fever banner
  if (board.feverActive) {
    ctx.save();
    ctx.fillStyle = 'rgba(20, 22, 31, 0.78)';
    drawRoundedRect(ctx, BOARD_W / 2 - 196, 86, 392, 52, 12);
    ctx.fill();
    ctx.strokeStyle = '#FFC61A';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#FFC61A';
    ctx.font = '400 28px "Gasoek One", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(board.feverUltra ? 'Ultra Extreme Fever!' : 'Extreme Fever!', BOARD_W / 2, 113);
    ctx.restore();
  }

  // Floating popups / road-sign style stamps
  for (const pop of fx.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, pop.life / (pop.maxLife * 0.35)));
    ctx.font = pop.big
      ? '800 18px "Overpass Variable", ui-sans-serif, sans-serif'
      : '700 14px "Overpass Variable", ui-sans-serif, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (pop.big) {
      const tw = Math.max(126, ctx.measureText(pop.text).width + 28);
      ctx.fillStyle = pop.bg ?? '#14508F';
      drawRoundedRect(ctx, pop.x - tw / 2, pop.y - 18, tw, pop.sub ? 42 : 32, 8);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.sub ? pop.y - 4 : pop.y - 1);
      if (pop.sub) {
        ctx.font = '700 13px "Overpass Variable", ui-sans-serif, sans-serif';
        ctx.fillStyle = '#FFC61A';
        ctx.fillText(pop.sub, pop.x, pop.y + 13);
      }
    } else {
      ctx.strokeStyle = '#14161F';
      ctx.lineWidth = 3.5;
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.restore();
  }
}
