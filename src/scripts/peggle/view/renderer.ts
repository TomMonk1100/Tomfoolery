/**
 * HiDPI 2D Canvas renderer for Roast & Bounce.
 * Espresso-walnut pegboard framed in brass, featuring Tom's real latte discs and
 * pet/Snoopy cutouts, twin simultaneous cannons, trajectory preview + Super Guide,
 * glossy pegs with armor/bomb/caramel/star overlays, animated mug catcher, Fever
 * 5-cup bonus chutes, floating style-shot stamps, particles, and slow-mo zoom.
 */
import { MASTERS } from '../data/masters';
import { getFeverMultiplier, simulateTrajectory } from '../sim/physics';
import {
  BOARD_H,
  BOARD_W,
  FEVER_CUPS,
  HURRY_DURATION,
  ULTRA_FEVER_CUPS,
  type BoardState,
  type Cannon,
  type Peg,
  type PlayerIndex,
} from '../sim/types';
import { getImage } from './assets';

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
): void {
  const n = reducedMotion ? Math.max(2, Math.floor(count * 0.3)) : count;
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.6;
    const s = speed * (0.45 + Math.random() * 0.8);
    fx.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 45,
      r: 2.2 + Math.random() * 3.4,
      color,
      life: 0.45 + Math.random() * 0.35,
      maxLife: 0.8,
      gravity: 340,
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
  fx.popups.push({
    x: Math.max(64, Math.min(BOARD_W - 64, x)),
    y: Math.max(54, Math.min(BOARD_H - 54, y)),
    text,
    sub,
    color,
    bg,
    life: big ? 1.55 : 0.9,
    maxLife: big ? 1.55 : 0.9,
    big,
  });
}

const P1_COLOR = '#F59E0B'; // Warm amber espresso
const P2_COLOR = '#14B8A6'; // Teal crema
const P_COLORS: readonly [string, string] = [P1_COLOR, P2_COLOR];

function pegColors(peg: Peg): { fill: string; glow: string; rim: string } {
  if (peg.kind === 'orange') return { fill: '#FF7A1F', glow: '#FFB347', rim: '#FFF1DB' };
  if (peg.kind === 'green') return { fill: '#19B866', glow: '#6EE7B7', rim: '#ECFDF5' };
  if (peg.kind === 'purple') return { fill: '#A855F7', glow: '#D8B4FE', rim: '#FAF5FF' };
  if (peg.kind === 'star') return { fill: '#FFC61A', glow: '#FEF08A', rim: '#FFFBEB' };
  return { fill: '#3B82F6', glow: '#93C5FD', rim: '#EFF6FF' };
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawBoardBackdrop(ctx: CanvasRenderingContext2D, board: BoardState, time: number): void {
  // Warm espresso-walnut backdrop gradient
  const grad = ctx.createRadialGradient(BOARD_W / 2, BOARD_H * 0.44, 40, BOARD_W / 2, BOARD_H * 0.5, 520);
  grad.addColorStop(0, '#3C281E');
  grad.addColorStop(0.65, '#261812');
  grad.addColorStop(1, '#190F0B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);

  // Subtle brass cafe grid arcs
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 224, 178, 0.045)';
  ctx.lineWidth = 1;
  for (let r = 110; r <= 440; r += 82) {
    ctx.beginPath();
    ctx.arc(BOARD_W / 2, BOARD_H * 0.48, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Dimmed circular latte disc / Tom artwork watermark in center
  const discImg = getImage(board.spec.artDisc);
  if (discImg) {
    ctx.save();
    ctx.globalAlpha = board.feverActive ? 0.22 : 0.14;
    ctx.beginPath();
    ctx.arc(BOARD_W / 2, BOARD_H * 0.49, 178, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(discImg, BOARD_W / 2 - 180, BOARD_H * 0.49 - 180, 360, 360);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(241, 177, 43, 0.2)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(BOARD_W / 2, BOARD_H * 0.49, 178, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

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

  // Subtle brass frame inside canvas walls
  ctx.save();
  ctx.strokeStyle = board.feverActive
    ? `hsl(${(time * 180) % 360}, 90%, 65%)`
    : 'rgba(241, 177, 43, 0.38)';
  ctx.lineWidth = board.feverActive ? 5 : 3;
  ctx.strokeRect(6, 6, BOARD_W - 12, BOARD_H - 12);
  ctx.restore();

  // Subtle top stage name watermark
  ctx.save();
  ctx.fillStyle = 'rgba(255, 244, 224, 0.35)';
  ctx.font = '700 13px "Overpass Variable", ui-sans-serif, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `${board.spec.isBoss ? 'Boss board: ' : ''}${board.spec.name} · Seed ${board.spec.seedCode}`,
    BOARD_W / 2,
    BOARD_H - 64,
  );
  ctx.restore();
}

function drawRails(ctx: CanvasRenderingContext2D, board: BoardState): void {
  const fever = getFeverMultiplier(board);

  // Left rail: espresso Bean-O-Tron ball tube indicator (P1)
  ctx.save();
  ctx.fillStyle = 'rgba(18, 11, 8, 0.72)';
  ctx.strokeStyle = 'rgba(241, 177, 43, 0.4)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 12, 108, 16, 228, 8);
  ctx.fill();
  ctx.stroke();
  const maxShow = Math.min(12, board.cannons[0].ballsLeft);
  for (let i = 0; i < maxShow; i++) {
    ctx.beginPath();
    ctx.arc(20, 324 - i * 18, 6.2, 0, Math.PI * 2);
    ctx.fillStyle = P1_COLOR;
    ctx.fill();
    ctx.strokeStyle = '#FFF7E0';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Right rail: Fever multiplier glass column
  drawRoundedRect(ctx, BOARD_W - 28, 108, 16, 228, 8);
  ctx.fillStyle = 'rgba(18, 11, 8, 0.72)';
  ctx.fill();
  ctx.strokeStyle = board.feverActive ? '#FFC61A' : 'rgba(241, 177, 43, 0.4)';
  ctx.stroke();

  const fillH = Math.round(222 * fever.ratio);
  const fGrad = ctx.createLinearGradient(0, 332, 0, 110);
  fGrad.addColorStop(0, '#F59E0B');
  fGrad.addColorStop(0.5, '#FF5C1F');
  fGrad.addColorStop(1, '#FFC61A');
  ctx.fillStyle = fGrad;
  drawRoundedRect(ctx, BOARD_W - 25, 333 - fillH, 10, fillH, 5);
  ctx.fill();
  ctx.restore();
}

function drawMasterPortraits(ctx: CanvasRenderingContext2D, board: BoardState, time: number): void {
  const drawOne = (cannon: Cannon, cx: number, cy: number, flip = false) => {
    const master = MASTERS[cannon.masterId];
    let imgSrc = master.portrait;
    if (master.moodSprites) {
      imgSrc = master.moodSprites[cannon.mood] ?? master.portrait;
    }
    const accent = P_COLORS[cannon.owner];

    ctx.save();
    ctx.translate(cx, cy);
    // Gentle bounce on happy / zoom
    const bob = cannon.mood === 'zoom' ? Math.sin(time * 24) * 4 : Math.sin(time * 2.5 + cannon.owner) * 1.5;
    ctx.translate(0, bob);

    // Circular sign badge behind portrait
    ctx.beginPath();
    ctx.arc(0, 0, 29, 0, Math.PI * 2);
    ctx.fillStyle = '#FFF8E6';
    ctx.fill();
    ctx.lineWidth = cannon.locked ? 4.5 : 3;
    ctx.strokeStyle = cannon.locked ? '#1FA864' : accent;
    ctx.stroke();

    // Scout special: animated wagging tail behind body cutout!
    if (cannon.masterId === 'scout') {
      const body = getImage('/images/cutouts/pet-scout-body.webp');
      const tail = getImage('/images/cutouts/pet-scout-tail.webp');
      if (body && tail) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.clip();
        if (flip) ctx.scale(-1, 1);
        ctx.save();
        ctx.translate(10, -4);
        ctx.rotate(Math.sin(time * (cannon.mood === 'happy' ? 16 : 4)) * 0.25);
        ctx.drawImage(tail, -6, -8, 16, 15);
        ctx.restore();
        ctx.drawImage(body, -26, -18, 52, 38);
        ctx.restore();
      } else {
        const img = getImage(imgSrc);
        if (img) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(0, 0, 26, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(img, -25, -25, 50, 50);
          ctx.restore();
        }
      }
    } else {
      const img = getImage(imgSrc);
      if (img) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.clip();
        if (flip) ctx.scale(-1, 1);
        const scale = Math.min(48 / img.naturalWidth, 48 / img.naturalHeight);
        const dw = img.naturalWidth * scale;
        const dh = img.naturalHeight * scale;
        ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();
      }
    }

    // Small lock-in badge dot
    if (board.isTwoPlayer && board.phase === 'aiming' && cannon.locked) {
      ctx.beginPath();
      ctx.arc(20, -20, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#1FA864';
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 11px "Overpass Variable", ui-sans-serif, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✓', 20, -19.5);
    }

    ctx.restore();
  };

  if (board.isTwoPlayer) {
    drawOne(board.cannons[0], 66, 52, false);
    if (board.cannons[1]) drawOne(board.cannons[1], BOARD_W - 66, 52, true);
  } else {
    drawOne(board.cannons[0], 68, 52, false);
  }
}

function drawPortals(ctx: CanvasRenderingContext2D, board: BoardState, time: number): void {
  for (const p of board.portals) {
    ctx.save();
    ctx.translate(p.x, p.y);
    const pulseScale = 1 + p.pulse * 0.45;
    ctx.scale(pulseScale, pulseScale);

    // Swirling ring glow
    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, p.r + 6);
    grad.addColorStop(0, '#0F172A');
    grad.addColorStop(0.55, p.color);
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, p.r + 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(time * 2.6 * (p.id % 2 === 0 ? 1 : -1));
    ctx.strokeStyle = '#FFFDF5';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, p.r - 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawBumpers(ctx: CanvasRenderingContext2D, board: BoardState): void {
  for (const b of board.bumpers) {
    ctx.save();
    ctx.translate(b.x, b.y);
    const s = 1 + b.pulse * 0.35;
    ctx.scale(s, s);

    // Brass tamper rim
    ctx.beginPath();
    ctx.arc(0, 0, b.r + 2, 0, Math.PI * 2);
    ctx.fillStyle = b.pulse > 0 ? '#FEF08A' : '#B45309';
    ctx.fill();
    ctx.strokeStyle = '#FFF7ED';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Inner espresso dial
    const grad = ctx.createRadialGradient(-4, -4, 2, 0, 0, b.r - 3);
    grad.addColorStop(0, '#FDE68A');
    grad.addColorStop(0.55, '#D97706');
    grad.addColorStop(1, '#78350F');
    ctx.beginPath();
    ctx.arc(0, 0, b.r - 3, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, b.r * 0.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawPeg(ctx: CanvasRenderingContext2D, peg: Peg, time: number, isTwoPlayer: boolean): void {
  if (peg.removed) return;
  const col = pegColors(peg);
  ctx.save();
  ctx.translate(peg.x, peg.y);
  const scale = peg.pulse > 0 ? 1 + peg.pulse * 0.55 : 1;
  ctx.scale(scale, scale);

  if (peg.lit) {
    ctx.shadowColor = col.glow;
    ctx.shadowBlur = 16;
  }

  if (peg.shape === 'brick') {
    ctx.rotate(peg.angle);
    const w = peg.halfLen * 2 + peg.r * 2;
    const h = peg.r * 2;
    drawRoundedRect(ctx, -w / 2, -h / 2, w, h, peg.r);
    ctx.fillStyle = peg.lit ? col.glow : col.fill;
    ctx.fill();
    ctx.strokeStyle = peg.lit ? '#FFFFFF' : col.rim;
    ctx.lineWidth = peg.lit ? 2.5 : 1.6;
    ctx.stroke();

    // Biscotti highlight
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    drawRoundedRect(ctx, -w / 2 + 5, -h / 2 + 3, w - 10, 4.5, 2);
    ctx.fill();
  } else {
    // Glossy circle peg
    const grad = ctx.createRadialGradient(-peg.r * 0.3, -peg.r * 0.35, 1.5, 0, 0, peg.r);
    grad.addColorStop(0, peg.lit ? '#FFFFFF' : col.rim);
    grad.addColorStop(0.32, peg.lit ? col.glow : col.fill);
    grad.addColorStop(1, peg.lit ? col.fill : col.fill);

    ctx.beginPath();
    ctx.arc(0, 0, peg.r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Crisp rim for 2P ownership visibility
    ctx.lineWidth = peg.lit && isTwoPlayer ? 3 : 1.6;
    ctx.strokeStyle =
      peg.lit && isTwoPlayer
        ? peg.hitBy === 'both'
          ? '#FFC61A'
          : P_COLORS[peg.hitBy ?? 0]
        : peg.lit
          ? '#FFFFFF'
          : 'rgba(255,255,255,0.68)';
    ctx.stroke();

    // Star icon inside gold star pegs
    if (peg.kind === 'star') {
      ctx.fillStyle = peg.lit ? '#FFFFFF' : '#744700';
      ctx.font = '800 13px "Overpass Variable", ui-sans-serif, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', 0, 0.5);
    }
  }

  // Twist overlays (always readable, even at small mobile width)
  ctx.shadowBlur = 0;
  if (peg.armor > 0) {
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 3.2;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, peg.r + 2.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (peg.modifier === 'bomb' && !peg.detonated) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 9 + peg.id);
    ctx.fillStyle = pulse > 0.5 ? '#EF4444' : '#FEF08A';
    ctx.beginPath();
    ctx.arc(peg.r * 0.65, -peg.r * 0.65, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#14161F';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  if (peg.modifier === 'caramel') {
    ctx.fillStyle = '#D97706';
    ctx.beginPath();
    ctx.arc(0, peg.r * 0.72, 4.2, 0, Math.PI);
    ctx.fill();
  }

  ctx.restore();
}

function drawAimGuide(ctx: CanvasRenderingContext2D, board: BoardState, cannon: Cannon): void {
  if (board.phase !== 'aiming' && !(board.isTwoPlayer && board.shotRhythm === 'free' && cannon.reloadTimer <= 0)) {
    return;
  }
  if (cannon.ballsLeft <= 0) return;

  const angle = cannon.locked ? cannon.lockedAngle : cannon.angle;
  const allowBounce = cannon.guideTurns > 0;
  const sim = simulateTrajectory(board, cannon.owner, angle, allowBounce ? 150 : 95, allowBounce);
  const color = P_COLORS[cannon.owner];

  ctx.save();
  for (let i = 0; i < sim.points.length; i++) {
    const pt = sim.points[i];
    const alpha = Math.max(0.18, 0.9 - (i / sim.points.length) * 0.72);
    ctx.globalAlpha = cannon.locked ? alpha * 0.95 : alpha;
    ctx.fillStyle = cannon.locked ? '#1FA864' : color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, i === sim.points.length - 1 ? 3.8 : 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  if (allowBounce && sim.bouncePoints.length > 0) {
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([6, 5]);
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.moveTo(sim.bouncePoints[0].x, sim.bouncePoints[0].y);
    for (const bp of sim.bouncePoints) ctx.lineTo(bp.x, bp.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawCannon(ctx: CanvasRenderingContext2D, board: BoardState, cannon: Cannon): void {
  const accent = P_COLORS[cannon.owner];
  const angle = cannon.locked ? cannon.lockedAngle : cannon.angle;
  const isHeavyNext =
    board.relics[cannon.owner].includes('heavy-tamper') && (cannon.shotsFired + 1) % 3 === 0;
  const isFireball = cannon.fireballTurns > 0;

  ctx.save();
  ctx.translate(cannon.x, cannon.y);

  // Hurry-Up countdown arc in 2P Sync mode
  if (board.isTwoPlayer && board.phase === 'aiming' && !cannon.locked && cannon.hurryTimer > 0) {
    const frac = cannon.hurryTimer / HURRY_DURATION;
    ctx.beginPath();
    ctx.arc(0, 0, 32, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
    ctx.strokeStyle = '#FF5C1F';
    ctx.lineWidth = 5;
    ctx.stroke();
  } else if (cannon.locked && board.isTwoPlayer && board.phase === 'aiming') {
    ctx.beginPath();
    ctx.arc(0, 0, 31, 0, Math.PI * 2);
    ctx.strokeStyle = '#1FA864';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  // Barrel
  ctx.save();
  ctx.rotate(angle - Math.PI / 2);
  ctx.fillStyle = isFireball ? '#EF4444' : isHeavyNext ? '#78350F' : '#2C221E';
  ctx.strokeStyle = cannon.locked ? '#1FA864' : accent;
  ctx.lineWidth = 2.8;
  drawRoundedRect(ctx, -10, -2, 20, 34, 6);
  ctx.fill();
  ctx.stroke();

  // Barrel tip rim
  ctx.fillStyle = '#FFF7ED';
  ctx.fillRect(-11, 26, 22, 5);
  ctx.restore();

  // Turret cap
  ctx.beginPath();
  ctx.arc(0, 0, 17, 0, Math.PI * 2);
  ctx.fillStyle = '#FFF8E6';
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = cannon.locked ? '#1FA864' : accent;
  ctx.stroke();

  // Label P1 / P2 inside turret cap
  ctx.fillStyle = '#191F4F';
  ctx.font = '800 12px "Overpass Variable", ui-sans-serif, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(board.isTwoPlayer ? `P${cannon.owner + 1}` : '●', 0, 0.5);

  ctx.restore();
}

function drawCatcherAndFlippers(ctx: CanvasRenderingContext2D, board: BoardState): void {
  const c = board.catcher;

  // Scout pinball flippers
  if (board.cannons.some((cn) => cn.flipperTurns > 0)) {
    for (const f of board.flippers) {
      const tipX = f.pivotX + Math.cos(f.angle) * f.length;
      const tipY = f.pivotY + Math.sin(f.angle) * f.length;
      ctx.save();
      ctx.strokeStyle = f.pressed ? '#FFC61A' : '#FFF8E6';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(f.pivotX, f.pivotY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.strokeStyle = '#6A4023';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.restore();
    }
  }

  // Fever Mode: 5 bottom bonus cups instead of mug catcher
  if (board.phase === 'fever') {
    const cups = board.feverUltra ? ULTRA_FEVER_CUPS : FEVER_CUPS;
    const cupW = BOARD_W / 5;
    for (let i = 0; i < 5; i++) {
      const x = i * cupW;
      const isJackpot = i === 2 || board.feverUltra;
      ctx.save();
      ctx.fillStyle = isJackpot ? '#FFC61A' : i === 1 || i === 3 ? '#F59E0B' : '#00684A';
      ctx.globalAlpha = board.feverCupHits[i] > 0 ? 1 : 0.85;
      drawRoundedRect(ctx, x + 6, BOARD_H - 46, cupW - 12, 38, 10);
      ctx.fill();
      ctx.strokeStyle = '#FFF8E6';
      ctx.lineWidth = 2.5;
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

  // Porcelain Mug Free Ball Catcher
  ctx.save();
  ctx.translate(c.x, c.y);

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

  // Mug body
  const glow = c.flash > 0 || board.starSurgeActive;
  ctx.fillStyle = glow ? '#FEF3C7' : '#FFFDF5';
  ctx.strokeStyle = c.flash > 0 ? '#1FA864' : '#6A4023';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, -c.halfW, -6, c.halfW * 2, 26, 8);
  ctx.fill();
  ctx.stroke();

  // Espresso foam band inside rim
  ctx.fillStyle = '#6A4023';
  drawRoundedRect(ctx, -c.halfW + 5, -3, c.halfW * 2 - 10, 7, 3);
  ctx.fill();

  // Bevel bounce caps
  for (const sx of [-c.halfW, c.halfW]) {
    ctx.beginPath();
    ctx.arc(sx, -6, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFC61A';
    ctx.fill();
    ctx.strokeStyle = '#6A4023';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Label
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
        : P_COLORS[ball.owner];

    // Motion trail
    ctx.save();
    for (let i = 0; i < ball.trail.length; i++) {
      const pt = ball.trail[i];
      const frac = (i + 1) / (ball.trail.length + 1);
      ctx.globalAlpha = frac * 0.42;
      ctx.fillStyle = baseColor;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, ball.r * frac * 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Ball body
    ctx.save();
    ctx.translate(ball.x, ball.y);
    if (ball.ghostly) ctx.globalAlpha = 0.55;
    if (ball.fireball || ball.isBonusGold) {
      ctx.shadowColor = baseColor;
      ctx.shadowBlur = 16;
    }

    const grad = ctx.createRadialGradient(-ball.r * 0.3, -ball.r * 0.35, 1.5, 0, 0, ball.r);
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

    // Spooky ring cue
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

export function renderBoard(
  ctx: CanvasRenderingContext2D,
  board: BoardState,
  fx: VisualEffects,
  reducedMotion: boolean,
): void {
  const time = board.simTime;
  ctx.save();

  // Last-orange dramatic slow-mo subtle zoom toward the final orange peg
  if (board.slowMo < 0.5 && board.zoomTarget && !reducedMotion) {
    const z = 1.18;
    const tx = Math.max(BOARD_W * 0.2, Math.min(BOARD_W * 0.8, board.zoomTarget.x));
    const ty = Math.max(BOARD_H * 0.2, Math.min(BOARD_H * 0.8, board.zoomTarget.y));
    ctx.translate(BOARD_W / 2, BOARD_H / 2);
    ctx.scale(z, z);
    ctx.translate(-tx, -ty);
  }

  // Screen shake
  if (fx.shake > 0 && !reducedMotion) {
    ctx.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
  }

  drawBoardBackdrop(ctx, board, time);
  drawRails(ctx, board);
  drawPortals(ctx, board, time);
  drawBumpers(ctx, board);

  for (const peg of board.pegs) {
    drawPeg(ctx, peg, time, board.isTwoPlayer);
  }

  // Lightning arcs (Uber Volt, Theo Claws, Crema Bolt, Flying Ace)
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

  // Aim previews + cannons
  for (const c of board.cannons) {
    drawAimGuide(ctx, board, c);
  }
  drawCatcherAndFlippers(ctx, board);
  drawBalls(ctx, board);
  for (const c of board.cannons) {
    drawCannon(ctx, board, c);
  }
  drawMasterPortraits(ctx, board, time);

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

  // Particles
  for (const p of fx.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();

  // Screen-space vignette during slow-mo
  if (board.slowMo < 0.5) {
    ctx.save();
    const vg = ctx.createRadialGradient(BOARD_W / 2, BOARD_H / 2, 160, BOARD_W / 2, BOARD_H / 2, 460);
    vg.addColorStop(0, 'transparent');
    vg.addColorStop(1, 'rgba(245, 158, 11, 0.28)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);
    ctx.restore();
  }

  // Brief impact flash
  if (fx.flash > 0 && !reducedMotion) {
    ctx.save();
    ctx.fillStyle = `rgba(255, 248, 220, ${fx.flash * 0.26})`;
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);
    ctx.restore();
  }

  // Fever banner
  if (board.feverActive) {
    ctx.save();
    ctx.fillStyle = 'rgba(20, 22, 31, 0.72)';
    drawRoundedRect(ctx, BOARD_W / 2 - 190, 92, 380, 52, 12);
    ctx.fill();
    ctx.strokeStyle = '#FFC61A';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#FFC61A';
    ctx.font = '400 28px "Gasoek One", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(board.feverUltra ? 'Ultra Extreme Fever!' : 'Extreme Fever!', BOARD_W / 2, 119);
    ctx.restore();
  }

  // Floating popups / road-sign style stamps (always upright in screen space)
  for (const pop of fx.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, pop.life / (pop.maxLife * 0.35)));
    ctx.font = pop.big
      ? '800 18px "Overpass Variable", ui-sans-serif, sans-serif'
      : '700 14px "Overpass Variable", ui-sans-serif, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (pop.big) {
      const tw = Math.max(120, ctx.measureText(pop.text).width + 28);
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
