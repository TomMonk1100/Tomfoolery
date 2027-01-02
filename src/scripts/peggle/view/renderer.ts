/**
 * HiDPI 2D Canvas renderer for Jungle Bounce (1–4 simultaneous players).
 * Built around one unified hand-painted Jungle Temple art direction:
 *  - Full-bleed painted biome backdrop (Canopy, Ruins, Falls, Sanctuary) + readability veil
 *  - Volumetric golden sunbeams & drifting bioluminescent fireflies
 *  - Carved mossy stone border, gold corner medallions, swaying top fern fronds
 *  - 2× supersampled faceted jewel pegs with additive bloom halos & contact shadows
 *  - Carved sandstone/sun-amber bricks, bronze armor rings, magma bombs, golden sap drips
 *  - 8 distinct animated animal orbs matching each animal's physics & theme
 *  - Carved stone totem cannons with circular painted animal medallions & recoil
 *  - Wooden-gold jungle canoe catcher gliding on shimmering turquoise river mist
 *  - Sleek dark obsidian-jade & gold floating callouts (de-overlapped, max 4 big banners)
 */
import { BOARD_BIOMES, MASTERS } from '../data/masters';
import { getFeverMultiplier, simulateTrajectory, STREAMS } from '../sim/physics';
import {
  BOARD_H,
  BOARD_W,
  FEVER_CUPS,
  HURRY_DURATION,
  LAUNCH_Y,
  PLAYER_COLORS,
  ULTRA_FEVER_CUPS,
  type Ball,
  type BoardState,
  type Cannon,
  type Peg,
  type PegKind,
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
    pop.y -= (reducedMotion ? 8 : 24) * dt;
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
      vy: Math.sin(a) * s - (shape === 'confetti' ? 115 : 44),
      r: shape === 'confetti' ? 4 + Math.random() * 3.5 : shape === 'spark' ? 4.5 + Math.random() * 3 : 2.3 + Math.random() * 3.2,
      color,
      life: shape === 'confetti' ? 1.15 + Math.random() * 0.65 : 0.45 + Math.random() * 0.38,
      maxLife: shape === 'confetti' ? 1.8 : 0.83,
      gravity: shape === 'confetti' ? 170 : 320,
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
  let nx = Math.max(big ? 96 : 76, Math.min(BOARD_W - (big ? 96 : 76), x));
  let ny = Math.max(big ? 82 : 62, Math.min(BOARD_H - (big ? 68 : 54), y));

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
        (p) => p.big && Math.abs(p.x - nx) < 155 && Math.abs(p.y - ny) < 46,
      );
      if (!collides) break;
      if (ny - 48 >= 82) ny -= 48;
      else ny = Math.min(BOARD_H - 68, ny + 48);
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

// ---------------------------------------------------------------------------
// 2x Supersampled Gem Sprite Cache
// ---------------------------------------------------------------------------

interface GemPalette {
  rim: string;
  outer: string;
  mid: string;
  core: string;
  glow: string;
}

const GEM_PALETTES: Record<PegKind, { idle: GemPalette; lit: GemPalette }> = {
  blue: {
    idle: { rim: '#04333F', outer: '#037477', mid: '#1ED5CC', core: '#D0FFFA', glow: 'rgba(56, 189, 248, 0.35)' },
    lit: { rim: '#1B6CA8', outer: '#38BDF8', mid: '#BAE6FD', core: '#FFFFFF', glow: 'rgba(125, 211, 252, 0.72)' },
  },
  orange: {
    idle: { rim: '#6B1F06', outer: '#C2410C', mid: '#FB923C', core: '#FFEDD5', glow: 'rgba(251, 146, 60, 0.55)' },
    lit: { rim: '#B45309', outer: '#F59E0B', mid: '#FDE68A', core: '#FFFFFF', glow: 'rgba(253, 224, 71, 0.9)' },
  },
  green: {
    idle: { rim: '#064E3B', outer: '#059669', mid: '#34D399', core: '#D1FAE5', glow: 'rgba(52, 211, 153, 0.55)' },
    lit: { rim: '#047857', outer: '#10B981', mid: '#A7F3D0', core: '#FFFFFF', glow: 'rgba(110, 231, 183, 0.85)' },
  },
  purple: {
    idle: { rim: '#3B0764', outer: '#7E22CE', mid: '#C084FC', core: '#F3E8FF', glow: 'rgba(192, 132, 252, 0.5)' },
    lit: { rim: '#6B21A8', outer: '#A855F7', mid: '#E9D5FF', core: '#FFFFFF', glow: 'rgba(216, 180, 254, 0.85)' },
  },
  star: {
    idle: { rim: '#78350F', outer: '#D97706', mid: '#FACC15', core: '#FEF9C3', glow: 'rgba(250, 204, 21, 0.65)' },
    lit: { rim: '#A16207', outer: '#FACC15', mid: '#FEF08A', core: '#FFFFFF', glow: 'rgba(254, 240, 138, 0.95)' },
  },
};

const gemSpriteCache = new Map<string, HTMLCanvasElement>();

function getGemSprite(kind: PegKind, lit: boolean): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = `${kind}:${lit ? 1 : 0}`;
  const hit = gemSpriteCache.get(key);
  if (hit) return hit;

  const size = 64;
  const half = size / 2;
  const r = 23;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const c = off.getContext('2d');
  if (!c) return null;

  const pal = lit ? GEM_PALETTES[kind].lit : GEM_PALETTES[kind].idle;

  // Soft outer rim shadow ring
  c.beginPath();
  c.arc(half, half, r + 2.2, 0, Math.PI * 2);
  c.fillStyle = pal.rim;
  c.fill();

  // Main faceted jewel radial gradient
  const grad = c.createRadialGradient(half - 6, half - 7, 2, half, half, r);
  grad.addColorStop(0, pal.core);
  grad.addColorStop(0.32, pal.mid);
  grad.addColorStop(0.84, pal.outer);
  grad.addColorStop(1, pal.rim);
  c.beginPath();
  c.arc(half, half, r, 0, Math.PI * 2);
  c.fillStyle = grad;
  c.fill();

  // Subtle octagon jewel facet cut inside
  c.save();
  c.translate(half, half);
  c.strokeStyle = lit ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.22)';
  c.lineWidth = 1.4;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    const fx = Math.cos(a) * (r * 0.62);
    const fy = Math.sin(a) * (r * 0.62);
    if (i === 0) c.moveTo(fx, fy);
    else c.lineTo(fx, fy);
  }
  c.closePath();
  c.stroke();
  c.restore();

  // Crisp upper-left enamel specular highlight crescent
  c.beginPath();
  c.ellipse(half - 6.5, half - 8, 8.5, 4.8, -0.55, 0, Math.PI * 2);
  c.fillStyle = 'rgba(255, 255, 255, 0.78)';
  c.fill();

  // Tiny warm bottom caustic bounce light
  c.beginPath();
  c.ellipse(half + 5, half + 11, 7, 2.8, -0.25, 0, Math.PI * 2);
  c.fillStyle = 'rgba(255, 255, 230, 0.34)';
  c.fill();

  // Gold carved star glyph for star pegs
  if (kind === 'star') {
    c.save();
    c.translate(half, half);
    c.fillStyle = lit ? '#FFFFFF' : '#78350F';
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const sr = i % 2 === 0 ? 11 : 4.8;
      if (i === 0) c.moveTo(Math.cos(a) * sr, Math.sin(a) * sr);
      else c.lineTo(Math.cos(a) * sr, Math.sin(a) * sr);
    }
    c.closePath();
    c.fill();
    c.restore();
  }

  gemSpriteCache.set(key, off);
  return off;
}

// ---------------------------------------------------------------------------
// Ambient jungle fireflies (deterministic seed positions)
// ---------------------------------------------------------------------------

const FIREFLIES = Array.from({ length: 18 }, (_, i) => ({
  x: ((i * 197 + 43) % 740) + 30,
  y: ((i * 131 + 79) % 490) + 55,
  phase: i * 1.37,
  speed: 0.4 + (i % 5) * 0.14,
  r: 1.6 + (i % 3) * 0.85,
  hue: i % 4 === 0 ? '#67E8F9' : '#FDE047',
}));

function drawBackdrop(ctx: CanvasRenderingContext2D, board: BoardState, t: number, reducedMotion: boolean): void {
  const src = board.spec.artDisc || BOARD_BIOMES[board.spec.biome] || BOARD_BIOMES.canopy;
  const img = getImage(src);

  if (img) {
    // Cover fit 800x620 cleanly
    const scale = Math.max(BOARD_W / img.width, BOARD_H / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, (BOARD_W - dw) / 2, (BOARD_H - dh) / 2, dw, dh);
  } else {
    const g = ctx.createRadialGradient(BOARD_W / 2, BOARD_H * 0.35, 30, BOARD_W / 2, BOARD_H * 0.5, 560);
    g.addColorStop(0, '#164134');
    g.addColorStop(0.55, '#0B241D');
    g.addColorStop(1, '#05120E');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);
  }

  // Gentle readability veil so bright glowing gems pop crisply against painted ruins
  const veil = ctx.createRadialGradient(BOARD_W / 2, BOARD_H * 0.46, 80, BOARD_W / 2, BOARD_H * 0.5, 500);
  veil.addColorStop(0, 'rgba(3, 30, 36, 0.35)');
  veil.addColorStop(0.65, 'rgba(2, 29, 34, 0.26)');
  veil.addColorStop(1, 'rgba(2, 17, 18, 0.08)');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);

  // Reflections stay below the last row of targets.
  {
    ctx.save();
    for (let i = 0; i < 32; i++) {
      const phase = i * 7.3 + (reducedMotion ? 0 : t * 1.7);
      ctx.fillStyle = 'rgba(232,255,219,' + (0.18 + Math.sin(phase) * 0.15) + ')';
      ctx.fillRect((i * 137) % 800 + 8 * Math.cos(phase), 548 + i * 17 % 65, 9 + i % 15, 1.6);
    }
    ctx.restore();
  }

  if (board.spec.archetype === 'porch-fence' && !board.feverActive) {
    ctx.save();
    for (const {y,dir} of STREAMS) {
      const g = ctx.createLinearGradient(0,y-30,0,y+30);
      g.addColorStop(0,'rgba(25,232,255,0)');
      g.addColorStop(0.5,'rgba(25,232,255,.19)');
      g.addColorStop(1,'rgba(25,232,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(60,y-30,680,60);
      ctx.strokeStyle = 'rgba(186,255,245,.6)';
      ctx.lineWidth = 1.6;
      for (let i=0; i<11; i++) {
        const u = (i*62 + (reducedMotion ? 0 : t*62)) % 682;
        const x = dir > 0 ? 60+u : 740-u;
        ctx.beginPath();
        ctx.moveTo(x-dir*18,y);
        ctx.lineTo(x,y);
        ctx.moveTo(x-dir*5,y-4);
        ctx.lineTo(x,y);
        ctx.lineTo(x-dir*5,y+4);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Volumetric golden sunbeams swaying slowly from upper canopy
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const sway = reducedMotion ? 0 : Math.sin(t * 0.35) * 26;
  for (let i = 0; i < 3; i++) {
    const bx = 140 + i * 240 + sway * (i === 1 ? -0.6 : 1);
    const beamGrad = ctx.createRadialGradient(bx, 0, 0, bx, 0, 225);
    beamGrad.addColorStop(0, 'rgba(255, 237, 178, 0.12)');
    beamGrad.addColorStop(1, 'rgba(255, 214, 112, 0)');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(bx - 225, 0, 450, 225);
  }
  ctx.restore();

  // Ambient drifting jungle fireflies
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const f of FIREFLIES) {
    if (f.x > 130 && f.x < BOARD_W - 130) continue;
    const ox = reducedMotion ? 0 : Math.sin(t * f.speed + f.phase) * 18;
    const oy = reducedMotion ? 0 : Math.cos(t * f.speed * 0.7 + f.phase) * 14;
    const pulse = 0.3 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.8 + f.phase * 2));
    const fx = f.x + ox;
    const fy = f.y + oy;
    const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, f.r * 5);
    g.addColorStop(0, f.hue);
    g.addColorStop(0.35, `rgba(253, 224, 71, ${pulse * 0.4})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = pulse;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(fx, fy, f.r * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Shimmering turquoise jungle river mist across bottom floor
  const river = ctx.createLinearGradient(0, BOARD_H - 64, 0, BOARD_H);
  river.addColorStop(0, 'rgba(13, 148, 136, 0)');
  river.addColorStop(0.55, 'rgba(13, 148, 136, 0.22)');
  river.addColorStop(1, 'rgba(6, 78, 59, 0.55)');
  ctx.fillStyle = river;
  ctx.fillRect(0, BOARD_H - 64, BOARD_W, 64);


}

function drawTempleFrame(ctx: CanvasRenderingContext2D, t: number, reducedMotion: boolean): void {
  // Subtle mossy carved-stone perimeter frame
  ctx.save();
  ctx.strokeStyle = 'rgba(229, 185, 76, 0.48)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(8, 8, BOARD_W - 16, BOARD_H - 16);

  ctx.strokeStyle = 'rgba(16, 48, 36, 0.65)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(12, 12, BOARD_W - 24, BOARD_H - 24);

  // Gold carved corner medallions
  const corners: [number, number][] = [
    [16, 16],
    [BOARD_W - 16, 16],
    [16, BOARD_H - 16],
    [BOARD_W - 16, BOARD_H - 16],
  ];
  for (const [cx, cy] of corners) {
    const g = ctx.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, 8);
    g.addColorStop(0, '#FEF08A');
    g.addColorStop(0.6, '#CA8A04');
    g.addColorStop(1, '#713F12');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hanging swaying corner fern silhouettes
  const sway = reducedMotion ? 0 : Math.sin(t * 1.1) * 0.04;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side < 0 ? 12 : BOARD_W - 12, 12);
    ctx.rotate(side * (-0.15 + sway));
    ctx.fillStyle = 'rgba(15, 55, 39, 0.72)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(-side * (18 + i * 14), 8 + i * 9, 14, 5, -side * (0.35 + i * 0.14), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawLastOrangeAura(ctx: CanvasRenderingContext2D, board: BoardState, t: number, reducedMotion: boolean): void {
  if (board.orangeLeft !== 1 || board.feverActive) return;
  const target = board.pegs.find((p) => !p.removed && !p.lit && p.kind === 'orange');
  if (!target) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(target.x, target.y);
  ctx.rotate(reducedMotion ? 0 : t * 0.4);
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    const g = ctx.createLinearGradient(0, 0, 120, 0);
    g.addColorStop(0, 'rgba(253, 224, 71, 0.25)');
    g.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(130, -14);
    ctx.lineTo(130, 14);
    ctx.lineTo(0, 4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawPeg(ctx: CanvasRenderingContext2D, peg: Peg, board: BoardState, t: number): void {
  if (peg.removed || (peg.lit && peg.pulse <= 0)) return;
  const pulseScale = 1 + peg.pulse * 0.65;
  const isFinalOrange = !peg.lit && peg.kind === 'orange' && board.orangeLeft === 1;
  const pal = peg.lit ? GEM_PALETTES[peg.kind].lit : GEM_PALETTES[peg.kind].idle;

  ctx.save();
  if (peg.lit) ctx.globalAlpha = Math.min(1, peg.pulse * 7);
  ctx.translate(peg.x, peg.y);
  ctx.scale(pulseScale, pulseScale);

  // Additive jewel bloom halo
  if (peg.lit || peg.kind === 'orange' || peg.kind === 'green' || peg.kind === 'star' || isFinalOrange) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glowR = peg.r * (isFinalOrange ? 3.2 : peg.lit ? 2.6 : 1.95);
    const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, glowR);
    glow.addColorStop(0, pal.glow);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, glowR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (peg.shape === 'brick') {
    ctx.rotate(peg.angle);
    const w = peg.halfLen * 2 + peg.r * 2;
    const h = peg.r * 2;
    // Contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2 + 4, w, h, h / 2);
    ctx.fill();

    // Carved stone/gem brick fill
    const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, pal.core);
    g.addColorStop(0.28, pal.mid);
    g.addColorStop(0.85, pal.outer);
    g.addColorStop(1, pal.rim);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, h / 2);
    ctx.fill();
    ctx.strokeStyle = peg.lit ? 'rgba(255,255,255,0.75)' : pal.rim;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Incised specular sheen
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 6, -h / 2 + 3, w - 12, h * 0.28, 4);
    ctx.fill();
  } else {
    // Grounded contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 3.5, peg.r * 0.96, peg.r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();

    const sprite = getGemSprite(peg.kind, peg.lit);
    if (sprite) {
      const drawR = peg.r * 1.38;
      ctx.drawImage(sprite, -drawR, -drawR, drawR * 2, drawR * 2);
    } else {
      ctx.fillStyle = pal.mid;
      ctx.beginPath();
      ctx.arc(0, 0, peg.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Brass sun inlay marks every objective by shape, including rail targets.
  if (peg.kind === 'orange' && !peg.lit) {
    ctx.save();
    ctx.strokeStyle = '#ffda76';
    ctx.lineWidth = 1.65;
    if (peg.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, peg.r + 1, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#bc4309';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff292';
    ctx.beginPath();
    ctx.arc(0, 0, 3.7, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-0.85, 5, 1.7, 2.6);
    }
    ctx.restore();
  }

  // Player attribution ring in multiplayer once hit
  if (peg.lit && board.isMultiplayer && peg.hitBy !== null) {
    ctx.strokeStyle = peg.hitBy === 'multi' ? '#FEF08A' : PLAYER_COLORS[peg.hitBy];
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, peg.r + 3.2, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Bronze temple armor ring (2-hit peg)
  if (peg.armor > 0) {
    ctx.strokeStyle = '#E5B94C';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, peg.r + 2.2, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (peg.r + 2.2), Math.sin(a) * (peg.r + 2.2), 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Magma bomb orb fuse & pulsing ember spark
  if (peg.modifier === 'bomb' && !peg.detonated) {
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -peg.r + 2);
    ctx.quadraticCurveTo(6, -peg.r - 8, 10, -peg.r - 6);
    ctx.stroke();

    const flick = 0.7 + 0.3 * Math.sin(t * 18 + peg.id);
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.arc(10, -peg.r - 6, 4.2 * flick, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(10, -peg.r - 6, 2.1 * flick, 0, Math.PI * 2);
    ctx.fill();
  }

  // Golden tree-sap cap (caramel drip modifier)
  if (peg.modifier === 'caramel') {
    ctx.fillStyle = 'rgba(245, 158, 11, 0.85)';
    ctx.beginPath();
    ctx.arc(-4, peg.r - 1, 3.2, 0, Math.PI * 2);
    ctx.arc(4, peg.r + 1, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawPortals(ctx: CanvasRenderingContext2D, board: BoardState, t: number): void {
  for (const p of board.portals) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(t * 1.4);

    ctx.globalCompositeOperation = 'lighter';
    const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, p.r * 1.7);
    aura.addColorStop(0, '#FFFFFF');
    aura.addColorStop(0.4, p.color);
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, p.r * 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, p.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
}

function drawBumpers(ctx: CanvasRenderingContext2D, board: BoardState): void {
  for (const b of board.bumpers) {
    const s = 1 + b.pulse * 0.25;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(s, s);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.arc(0, 4, b.r, 0, Math.PI * 2);
    ctx.fill();

    const g = ctx.createRadialGradient(-4, -5, 2, 0, 0, b.r);
    g.addColorStop(0, '#FEF08A');
    g.addColorStop(0.55, '#CA8A04');
    g.addColorStop(1, '#451A03');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FEF3C7';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#064E3B';
    ctx.beginPath();
    ctx.arc(0, 0, b.r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawCannon(ctx: CanvasRenderingContext2D, board: BoardState, cannon: Cannon, t: number): void {
  const color = PLAYER_COLORS[cannon.owner];
  const master = MASTERS[cannon.masterId];
  const kick = cannon.recoil * 9;

  // Aim trajectory preview beads
  if ((board.phase === 'aiming' || (board.isMultiplayer && board.shotRhythm === 'free')) && cannon.ballsLeft > 0) {
    const showGuide = cannon.guideTurns > 0;
    const sim = simulateTrajectory(board, cannon.owner, cannon.angle, showGuide ? 155 : 90, true);
    ctx.save();
    sim.points.forEach((pt, idx) => {
      const fade = 1 - idx / Math.max(1, sim.points.length);
      ctx.globalAlpha = cannon.locked ? fade * 0.42 : 0.42 + fade * 0.55;
      ctx.fillStyle = cannon.locked ? '#FEF08A' : board.isMultiplayer ? color : '#fffce4';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.7 + fade * 1.4, 0, Math.PI * 2);
      ctx.fill();
    });
    {
      const path = showGuide ? sim.bouncePoints : sim.bouncePoints.slice(0, 5);
      path.forEach((pt, idx) => {
        const fade = 1 - idx / Math.max(1, path.length);
        ctx.globalAlpha = fade * 0.72;
        ctx.fillStyle = '#FEF9C3';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    ctx.restore();
  }

  // Barrel behind animal medallion
  ctx.save();
  ctx.translate(cannon.x, cannon.y);
  ctx.rotate(cannon.angle);
  ctx.translate(-kick, 0);

  const bGrad = ctx.createLinearGradient(0, -10, 0, 10);
  bGrad.addColorStop(0, '#794119');
  bGrad.addColorStop(0.24, '#fff1ab');
  bGrad.addColorStop(0.5, '#d89132');
  bGrad.addColorStop(1, '#391709');
  ctx.fillStyle = bGrad;
  ctx.beginPath();
  ctx.roundRect(6, -9.5, 42, 19, 4);
  ctx.fill();
  ctx.strokeStyle = '#E5B94C';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Glowing muzzle ring matching player color
  ctx.fillStyle = cannon.fireballTurns > 0 ? '#F97316' : color;
  ctx.beginPath();
  ctx.roundRect(42, -12, 7, 24, 3);
  ctx.fill();
  ctx.restore();

  // Circular carved stone + painted animal portrait hub
  ctx.save();
  ctx.translate(cannon.x, cannon.y);

  ctx.scale(1.28, 1.28);
  ctx.beginPath();
  ctx.arc(0, 0, 21, 0, Math.PI * 2);
  ctx.fillStyle = '#5b3017';
  ctx.fill();
  ctx.strokeStyle = '#ffdc82';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Hurry countdown ring
  if (cannon.hurryTimer > 0 && !cannon.locked && board.phase === 'aiming') {
    const pct = Math.max(0, Math.min(1, cannon.hurryTimer / HURRY_DURATION));
    ctx.strokeStyle = '#F97316';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 24, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
    ctx.stroke();
  }

  // Locked halo
  if (cannon.locked && board.phase === 'aiming') {
    const pulse = 0.65 + 0.35 * Math.sin(t * 9);
    ctx.strokeStyle = `rgba(74, 222, 128, ${pulse})`;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, 23, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Shadow & stone ring
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.arc(0, 3, 20, 0, Math.PI * 2);
  ctx.fill();

  const reaction = cannon.masterId !== 'monkey' ? null
    : cannon.mood === 'happy' ? '/images/jungle/river-cheer.webp'
    : cannon.mood === 'zoom' || cannon.mood === 'dizzy' || board.slowMo < 1
      ? '/images/jungle/river-gasp.webp' : null;
  const img = (reaction && getImage(reaction)) || getImage(master.portrait);
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 17, 0, Math.PI * 2);
  ctx.clip();
  if (img) {
    ctx.drawImage(img, -17, -17, 34, 34);
  } else {
    ctx.fillStyle = master.color;
    ctx.fillRect(-17, -17, 34, 34);
  }
  ctx.restore();

  ctx.strokeStyle = color;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(0, 0, 17.5, 0, Math.PI * 2);
  ctx.stroke();

  // Small P1..P4 badge chip below hub in multiplayer
  if (board.isMultiplayer) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-12, 12, 24, 13, 6);
    ctx.fill();
    ctx.strokeStyle = '#0D1F18';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#0D1F18';
    ctx.font = '800 9.5px "Overpass Variable", Overpass, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`P${cannon.owner + 1}`, 0, 18.8);
  }
  ctx.restore();
}

function drawBall(ctx: CanvasRenderingContext2D, ball: Ball, board: BoardState, t: number): void {
  const playerColor = PLAYER_COLORS[ball.owner];

  // Glowing tapered ribbon trail
  if (ball.trail.length > 1) {
    ctx.save();
    for (let i = 1; i < ball.trail.length; i++) {
      const a = ball.trail[i - 1];
      const b = ball.trail[i];
      const ratio = i / ball.trail.length;
      ctx.strokeStyle = ball.fireball
        ? '#F97316'
        : ball.style === 'venom'
          ? '#22D3EE'
          : ball.style === 'storm'
            ? '#60A5FA'
            : ball.style === 'prism'
              ? `hsl(${(t * 240 + i * 24) % 360}, 90%, 72%)`
              : ball.isBonusGold
                ? '#FACC15'
                : playerColor;
      ctx.globalAlpha = ratio * (ball.ghostly ? 0.35 : 0.65);
      ctx.lineWidth = Math.max(1.5, ball.r * 1.45 * ratio);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.translate(ball.x, ball.y);
  if (ball.ghostly) ctx.globalAlpha = 0.5;

  // Additive ball glow
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glowColor = ball.fireball
    ? 'rgba(249, 115, 22, 0.7)'
    : ball.style === 'venom'
      ? 'rgba(34, 211, 238, 0.55)'
      : ball.style === 'storm'
        ? 'rgba(96, 165, 250, 0.65)'
        : ball.style === 'ember'
          ? 'rgba(251, 113, 133, 0.65)'
          : 'rgba(254, 240, 138, 0.42)';
  const aura = ctx.createRadialGradient(0, 0, 1, 0, 0, ball.r * 2.5);
  aura.addColorStop(0, glowColor);
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, ball.r * 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Distinct sphere styling per jungle animal ball type
  const g = ctx.createRadialGradient(-ball.r * 0.35, -ball.r * 0.35, 1, 0, 0, ball.r);
  if (ball.fireball || ball.style === 'ember') {
    g.addColorStop(0, '#FEF9C3');
    g.addColorStop(0.45, '#F97316');
    g.addColorStop(1, '#991B1B');
  } else if (ball.isBonusGold) {
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.5, '#FACC15');
    g.addColorStop(1, '#A16207');
  } else if (ball.style === 'coconut') {
    g.addColorStop(0, '#FEF3C7');
    g.addColorStop(0.5, '#FFF9E7');
    g.addColorStop(1, '#D19C56');
  } else if (ball.style === 'feather') {
    g.addColorStop(0, '#ECFDF5');
    g.addColorStop(0.5, '#2DD4BF');
    g.addColorStop(1, '#115E59');
  } else if (ball.style === 'boulder') {
    g.addColorStop(0, '#DCFCE7');
    g.addColorStop(0.55, '#4D7C0F');
    g.addColorStop(1, '#1A2E05');
  } else if (ball.style === 'venom') {
    g.addColorStop(0, '#ECFEFF');
    g.addColorStop(0.5, '#06B6D4');
    g.addColorStop(1, '#155E75');
  } else if (ball.style === 'comet') {
    g.addColorStop(0, '#FEF9C3');
    g.addColorStop(0.5, '#F59E0B');
    g.addColorStop(1, '#78350F');
  } else if (ball.style === 'storm') {
    g.addColorStop(0, '#EFF6FF');
    g.addColorStop(0.5, '#3B82F6');
    g.addColorStop(1, '#1E3A8A');
  } else {
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.5, `hsl(${(t * 180) % 360}, 85%, 68%)`);
    g.addColorStop(1, '#581C87');
  }

  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, ball.r, 0, Math.PI * 2);
  ctx.fill();

  // Player-color rim ring so all 4 orbs stay instantly readable in chaotic volleys
  ctx.strokeStyle = board.isMultiplayer ? playerColor : 'rgba(255,255,255,0.75)';
  ctx.lineWidth = board.isMultiplayer ? 2.2 : 1.4;
  ctx.stroke();

  // Storm crackling arc filaments for Volt
  if (ball.style === 'storm') {
    ctx.strokeStyle = '#BAE6FD';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    const a = t * 14 + ball.id;
    ctx.moveTo(Math.cos(a) * (ball.r + 3), Math.sin(a) * (ball.r + 3));
    ctx.lineTo(Math.cos(a + 2.2) * (ball.r - 1), Math.sin(a + 2.2) * (ball.r - 1));
    ctx.stroke();
  }

  // Specular glint
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(-ball.r * 0.3, -ball.r * 0.32, ball.r * 0.32, ball.r * 0.2, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCanoeCatcher(ctx: CanvasRenderingContext2D, board: BoardState): void {
  const { x, y, halfW, pyramidTurns, flash } = board.catcher;

  ctx.save();
  ctx.translate(x, y);

  // Pyramid guards when Koa's power is active
  if (pyramidTurns > 0) {
    ctx.fillStyle = 'rgba(229, 185, 76, 0.28)';
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * halfW, 0);
      ctx.lineTo(side * (halfW + 30), 22);
      ctx.lineTo(side * halfW, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Water glow beneath canoe
  const glow = ctx.createRadialGradient(0, 6, 6, 0, 6, halfW * 1.15);
  glow.addColorStop(0, flash > 0 ? 'rgba(74, 222, 128, 0.65)' : 'rgba(45, 212, 191, 0.32)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-halfW * 1.3, -10, halfW * 2.6, 36);

  // Carved wooden & gold jungle canoe hull
  const wood = ctx.createLinearGradient(0, -10, 0, 16);
  wood.addColorStop(0, '#B45309');
  wood.addColorStop(0.55, '#78350F');
  wood.addColorStop(1, '#3B1806');
  ctx.fillStyle = wood;
  ctx.beginPath();
  ctx.moveTo(-halfW - 8, -7);
  ctx.lineTo(halfW + 8, -7);
  ctx.quadraticCurveTo(halfW + 2, 14, halfW - 14, 15);
  ctx.lineTo(-halfW + 14, 15);
  ctx.quadraticCurveTo(-halfW - 2, 14, -halfW - 8, -7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#E5B94C';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.strokeStyle = '#f8ce75';
  ctx.lineWidth = 1.5;
  for (const sign of [-1, 1]) {
    ctx.beginPath();
    for (let j = 0; j < 5; j++) ctx.lineTo(sign * (32 + j * 4), j % 2 ? 6 : 0);
    ctx.stroke();
  }
  // Golden rim end-caps
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(side * (halfW + 2), -6, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp Free Orb label
  ctx.fillStyle = '#FFF8E6';
  ctx.font = '800 10.5px "Overpass Variable", Overpass, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(board.isMultiplayer && !board.isCoop ? '10K' : '+1', 0, 5);
  ctx.restore();
}

function drawFlippers(ctx: CanvasRenderingContext2D, board: BoardState): void {
  const show = board.cannons.some((c) => c.flipperTurns > 0);
  if (!show) return;
  for (const f of board.flippers) {
    ctx.save();
    ctx.translate(f.pivotX, f.pivotY);
    ctx.rotate(f.angle);
    const dir = f.side === 'left' ? 1 : -1;
    const g = ctx.createLinearGradient(0, -6, 0, 6);
    g.addColorStop(0, '#FDE68A');
    g.addColorStop(0.55, '#CA8A04');
    g.addColorStop(1, '#713F12');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(dir > 0 ? -8 : -f.length, -6.5, f.length + 8, 13, 6.5);
    ctx.fill();
    ctx.strokeStyle = '#FFFBEB';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }
}

function drawSideColumns(ctx: CanvasRenderingContext2D, board: BoardState, t: number): void {
  if (board.isMultiplayer) return;
  const c0 = board.cannons[0];
  ctx.save();
  ctx.fillStyle = 'rgba(7, 22, 17, 0.72)';
  ctx.strokeStyle = 'rgba(229, 185, 76, 0.55)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(18, 184, 24, 206, 12);
  ctx.fill();
  ctx.stroke();

  const maxShow = Math.min(12, Math.max(0, c0.ballsLeft));
  for (let i = 0; i < maxShow; i++) {
    const oy = 374 - i * 16;
    const g = ctx.createRadialGradient(28, oy - 2, 1, 30, oy, 6.5);
    g.addColorStop(0, '#FEF9C3');
    g.addColorStop(0.55, PLAYER_COLORS[0]);
    g.addColorStop(1, '#78350F');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(30, oy, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Right column: Graduated Jungle Fever multiplier gauge
  const clearedRatio = Math.max(0, Math.min(1, 1 - board.orangeLeft / Math.max(1, board.initialOrange)));
  ctx.fillStyle = 'rgba(7, 22, 17, 0.72)';
  ctx.strokeStyle = 'rgba(229, 185, 76, 0.55)';
  ctx.beginPath();
  ctx.roundRect(BOARD_W - 42, 184, 24, 206, 12);
  ctx.fill();
  ctx.stroke();

  const fillH = Math.max(6, clearedRatio * 194);
  const fGrad = ctx.createLinearGradient(0, 384 - fillH, 0, 384);
  fGrad.addColorStop(0, '#FEF08A');
  fGrad.addColorStop(0.45, '#F97316');
  fGrad.addColorStop(1, '#DC2626');
  ctx.fillStyle = fGrad;
  ctx.beginPath();
  ctx.roundRect(BOARD_W - 38, 384 - fillH, 16, fillH, 8);
  ctx.fill();

  // Fever tick labels
  ctx.font = '700 9.5px "Overpass Variable", Overpass, system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(254, 243, 199, 0.85)';
  for (const [ratio, label] of [
    [0.25, '2×'],
    [0.45, '3×'],
    [0.65, '5×'],
    [0.85, '10×'],
  ] as const) {
    const ty = 384 - ratio * 194;
    ctx.fillText(label, BOARD_W - 47, ty + 3);
  }

  // Rising bubbles inside fever meter
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  for (let i = 0; i < 3; i++) {
    const by = 384 - ((t * 28 + i * 54) % fillH);
    ctx.beginPath();
    ctx.arc(BOARD_W - 30 + Math.sin(t * 2 + i) * 3, by, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFeverWells(ctx: CanvasRenderingContext2D, board: BoardState): void {
  if (!board.feverActive) return;
  const cups = board.feverUltra ? ULTRA_FEVER_CUPS : FEVER_CUPS;
  const cw = (BOARD_W - 32) / cups.length;
  for (let i = 0; i < cups.length; i++) {
    const x = 16 + i * cw;
    const isJackpot = cups[i] >= 100000;
    const g = ctx.createLinearGradient(0, BOARD_H - 58, 0, BOARD_H - 12);
    g.addColorStop(0, isJackpot ? 'rgba(250, 204, 21, 0.92)' : 'rgba(13, 148, 136, 0.85)');
    g.addColorStop(1, isJackpot ? 'rgba(161, 98, 7, 0.95)' : 'rgba(6, 78, 59, 0.95)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(x + 4, BOARD_H - 56, cw - 8, 44, 10);
    ctx.fill();
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = isJackpot ? '#1C1917' : '#FFF8E6';
    ctx.font = '800 15px "Overpass Variable", Overpass, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${Math.round(cups[i] / 1000)}K`, x + cw / 2, BOARD_H - 34);
  }
}

function drawLightning(ctx: CanvasRenderingContext2D, board: BoardState): void {
  for (const arc of board.lightningArcs) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = arc.color;
    ctx.lineWidth = 4;
    ctx.globalAlpha = Math.max(0, arc.ttl / 0.45);
    ctx.beginPath();
    ctx.moveTo(arc.x1, arc.y1);
    const mx = (arc.x1 + arc.x2) / 2 + (Math.random() - 0.5) * 26;
    const my = (arc.y1 + arc.y2) / 2 + (Math.random() - 0.5) * 26;
    ctx.lineTo(mx, my);
    ctx.lineTo(arc.x2, arc.y2);
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }
}

function drawEffects(ctx: CanvasRenderingContext2D, board: BoardState, fx: VisualEffects): void {
  // Cannon launch pollen & leaf puffs
  for (const puff of board.steamPuffs) {
    const ratio = puff.ttl / puff.maxTtl;
    ctx.save();
    ctx.globalAlpha = ratio * 0.5;
    ctx.fillStyle = '#FEF3C7';
    ctx.beginPath();
    ctx.arc(puff.x + Math.cos(puff.angle) * (1 - ratio) * 26, puff.y + Math.sin(puff.angle) * (1 - ratio) * 26, 6 + (1 - ratio) * 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Shockwaves
  for (const sw of fx.shockwaves) {
    const alpha = Math.max(0, sw.life / sw.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = sw.color;
    ctx.lineWidth = 3.5 * alpha + 1;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Multi-shape particles
  for (const p of fx.particles) {
    const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    if (p.shape === 'confetti') {
      ctx.fillRect(-p.r, -p.r * 0.48, p.r * 2, p.r * 0.96);
    } else if (p.shape === 'shard') {
      ctx.beginPath();
      ctx.moveTo(0, -p.r * 1.4);
      ctx.lineTo(p.r, 0);
      ctx.lineTo(0, p.r * 1.4);
      ctx.lineTo(-p.r, 0);
      ctx.closePath();
      ctx.fill();
    } else if (p.shape === 'spark') {
      ctx.fillRect(-p.r * 1.4, -1.3, p.r * 2.8, 2.6);
      ctx.fillRect(-1.3, -p.r * 1.4, 2.6, p.r * 2.8);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Sleek Arcane-Gold floating callouts (zero ugly flat blue rectangles)
  for (const pop of fx.popups) {
    const alpha = Math.min(1, (pop.life / pop.maxLife) * 2.2);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (pop.big) {
      ctx.font = '800 16px "Overpass Variable", Overpass, system-ui, sans-serif';
      const w1 = ctx.measureText(pop.text).width;
      ctx.font = '700 12.5px "Overpass Variable", Overpass, system-ui, sans-serif';
      const w2 = pop.sub ? ctx.measureText(pop.sub).width : 0;
      const bw = Math.max(118, Math.max(w1, w2) + 28);
      const bh = pop.sub ? 42 : 30;

      // Obsidian-jade translucent pill with gold bevel
      ctx.fillStyle = 'rgba(7, 24, 19, 0.9)';
      ctx.beginPath();
      ctx.roundRect(pop.x - bw / 2, pop.y - bh / 2, bw, bh, 11);
      ctx.fill();
      ctx.strokeStyle = pop.bg === '#FFC61A' ? '#FACC15' : '#E5B94C';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.font = '800 15.5px "Overpass Variable", Overpass, system-ui, sans-serif';
      ctx.fillStyle = '#FFF8E6';
      ctx.fillText(pop.text, pop.x, pop.sub ? pop.y - 7 : pop.y + 0.5);
      if (pop.sub) {
        ctx.font = '700 12px "Overpass Variable", Overpass, system-ui, sans-serif';
        ctx.fillStyle = '#FDE047';
        ctx.fillText(pop.sub, pop.x, pop.y + 10);
      }
    } else {
      ctx.font = '800 13.5px "Overpass Variable", Overpass, system-ui, sans-serif';
      ctx.strokeStyle = 'rgba(4, 14, 10, 0.85)';
      ctx.lineWidth = 3.2;
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.restore();
  }
}

export function renderBoard(
  ctx: CanvasRenderingContext2D,
  board: BoardState,
  fx: VisualEffects,
  reducedMotion = false,
): void {
  const t = reducedMotion ? 0 : board.simTime;
  const sx = fx.shake > 0 && !reducedMotion ? (Math.random() - 0.5) * fx.shake : 0;
  const sy = fx.shake > 0 && !reducedMotion ? (Math.random() - 0.5) * fx.shake : 0;

  ctx.save();
  ctx.clearRect(0, 0, BOARD_W, BOARD_H);

  // Smooth camera zoom toward last orange peg during drama slow-mo
  const zoom = reducedMotion ? 1 : board.camZoom;
  if (zoom > 1.002) {
    ctx.translate(BOARD_W / 2, BOARD_H / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-board.camX, -board.camY);
  }
  ctx.translate(sx, sy);

  drawBackdrop(ctx, board, t, reducedMotion);
  drawTempleFrame(ctx, t, reducedMotion);
  drawLastOrangeAura(ctx, board, t, reducedMotion);
  drawPortals(ctx, board, t);
  drawBumpers(ctx, board);

  for (const peg of board.pegs) drawPeg(ctx, peg, board, t);
  drawLightning(ctx, board);
  drawFeverWells(ctx, board);
  drawFlippers(ctx, board);
  drawCanoeCatcher(ctx, board);
  drawSideColumns(ctx, board, t);

  for (const cannon of board.cannons) drawCannon(ctx, board, cannon, t);
  for (const ball of board.balls) {
    if (ball.active) drawBall(ctx, ball, board, t);
  }

  drawEffects(ctx, board, fx);

  // Subtle golden flash on Fever / bomb detonation
  if (fx.flash > 0.01) {
    ctx.fillStyle = `rgba(254, 240, 138, ${fx.flash * 0.28})`;
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);
  }

  // Keep fever badge pulse subtle in top corner during fever
  if (board.feverActive) {
    ctx.save();
    ctx.font = '800 18px "Gasoek One", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FEF08A';
    ctx.strokeStyle = '#062018';
    ctx.lineWidth = 4;
    const banner = board.feverUltra ? 'ULTRA JUNGLE FEVER!' : 'JUNGLE FEVER!';
    ctx.strokeText(banner, BOARD_W / 2, LAUNCH_Y + 46);
    ctx.fillText(banner, BOARD_W / 2, LAUNCH_Y + 46);
    ctx.restore();
  }

  // Unused helper reference guard kept clean via getFeverMultiplier
  void getFeverMultiplier(board);

  ctx.restore();
}
