import { BOSS_MAP } from '../data/bosses';
import { PATRONS } from '../data/patrons';
import type {
  ChaosStage,
  ComputedStats,
  GoldenEvent,
  GoldenEventType,
  LizardTellType,
  MetaState,
  PatronOrder,
  PatronProfile,
  RunState
} from '../types';
import {
  drawCounterAndForeground,
  drawForegroundFraming,
  type CraftStationBox
} from './counter';
import { drawEnvironment, type DustMote, type RainDrop } from './environment';
import { drawCafeHorse, type HorseHitBox } from './horse';
import {
  drawPatronsAndBaskers,
  type BaskerHitBox,
  type OrderHitBox,
  type PatronHitBox,
  type VisualPatronSlot
} from './patrons';

export interface CafeCanvasCallbacks {
  onCraftClick: (canvasX: number, canvasY: number) => void;
  onCatchTell: (patronId: string, canvasX: number, canvasY: number) => void;
  onClickGolden: (eventId: string, canvasX: number, canvasY: number) => void;
  onTapBasker: (baskerId: string, canvasX: number, canvasY: number) => void;
  onServeOrder: (orderId: string, canvasX: number, canvasY: number) => void;
  onTapHorse: (canvasX: number, canvasY: number) => void;
  onTellStarted?: () => void;
}

const LOGICAL_W = 960;
const LOGICAL_H = 560;

const TELL_CYCLE: readonly LizardTellType[] = [
  'slit_blink',
  'tongue_flick',
  'scale_shimmer',
  'tail_peek'
];

interface SeatLayout {
  x: number;
  y: number;
  seatKind: 'booth' | 'stool';
  scale: number;
}

const PATRON_SEATS: readonly SeatLayout[] = [
  { x: 138, y: 332, seatKind: 'booth', scale: 0.96 },
  { x: 254, y: 332, seatKind: 'booth', scale: 0.96 },
  { x: 340, y: 332, seatKind: 'booth', scale: 0.96 },
  { x: 462, y: 332, seatKind: 'booth', scale: 0.96 },
  { x: 548, y: 356, seatKind: 'stool', scale: 0.94 },
  { x: 646, y: 356, seatKind: 'stool', scale: 0.94 },
  { x: 744, y: 356, seatKind: 'stool', scale: 0.94 },
  { x: 838, y: 356, seatKind: 'stool', scale: 0.94 },
  { x: 168, y: 320, seatKind: 'booth', scale: 0.88 },
  { x: 376, y: 320, seatKind: 'booth', scale: 0.88 },
  { x: 598, y: 352, seatKind: 'stool', scale: 0.9 },
  { x: 792, y: 352, seatKind: 'stool', scale: 0.9 }
];

interface PatronInstance {
  slotIndex: number;
  profile: PatronProfile;
  tell: LizardTellType | null;
  tellTimer: number;
  startleTimer: number;
  sipPhase: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  kind: 'circle' | 'sparkle' | 'crumb';
}

interface FloatingText {
  x: number;
  y: number;
  vx: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface OrderProjectile {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  item: PatronOrder['item'];
  life: number;
  maxLife: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function seededUnit(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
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

function hitTestCircle<T extends { x: number; y: number; r: number }>(
  list: readonly T[],
  lx: number,
  ly: number
): T | null {
  for (let i = list.length - 1; i >= 0; i--) {
    const item = list[i];
    if (!item) continue;
    const dx = lx - item.x;
    const dy = ly - item.y;
    if (dx * dx + dy * dy <= item.r * item.r) {
      return item;
    }
  }
  return null;
}

/**
 * Modular 2.5D café canvas coordinator: combines environment, disguised lizard patrons,
 * basking customers, order bubbles, foreground mahogany counter, particles, projectiles,
 * golden events, mouse parallax, and micro screen shake.
 */
export class CafeCanvas {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly callbacks: CafeCanvasCallbacks;

  private resizeObserver: ResizeObserver | null = null;
  private cssW = LOGICAL_W;
  private cssH = LOGICAL_H;
  private dpr = 1;
  private viewScale = 1;
  private viewOffsetX = 0;
  private viewOffsetY = 0;

  private grainPattern: CanvasPattern | null = null;
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private projectiles: OrderProjectile[] = [];
  private dustMotes: DustMote[] = [];
  private rainDrops: RainDrop[] = [];

  private patrons: PatronInstance[] = [];
  private patronRotationOffset = 0;
  private lastShiftSeen = -1;
  private tellCooldown = 2.6;
  private tellCycleIndex = 0;

  private craftBounce = 0;
  private craftBounceVel = 0;
  private horseEnterProgress = 0;
  private horseTapBounce = 0;
  private horseTapBounceVel = 0;
  private shakeMag = 0;
  private parallaxX = 0;
  private parallaxY = 0;
  private pointerX = -999;
  private pointerY = -999;
  private hoverCraft = false;

  private craftBox: CraftStationBox = { cx: 585, cy: 402, rx: 105, ry: 46 };
  private lastGoldenList: GoldenEvent[] = [];
  private lastHorseHit: HorseHitBox | null = null;
  private lastTellHits: PatronHitBox[] = [];
  private lastBaskerHits: BaskerHitBox[] = [];
  private lastOrderHits: OrderHitBox[] = [];
  private destroyed = false;

  private readonly handlePointerDownBound: (ev: PointerEvent) => void;
  private readonly handlePointerMoveBound: (ev: PointerEvent) => void;
  private readonly handlePointerLeaveBound: () => void;

  constructor(canvas: HTMLCanvasElement, callbacks: CafeCanvasCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.ctx = canvas.getContext('2d');

    this.initAmbientArrays();

    this.handlePointerDownBound = (ev: PointerEvent) => this.onPointerDown(ev);
    this.handlePointerMoveBound = (ev: PointerEvent) => this.onPointerMove(ev);
    this.handlePointerLeaveBound = () => {
      this.pointerX = -999;
      this.pointerY = -999;
      this.hoverCraft = false;
      this.canvas.style.cursor = 'default';
    };

    this.canvas.addEventListener('pointerdown', this.handlePointerDownBound);
    this.canvas.addEventListener('pointermove', this.handlePointerMoveBound);
    this.canvas.addEventListener('pointerleave', this.handlePointerLeaveBound);

    this.syncSize();
    if (typeof ResizeObserver !== 'undefined') {
      const target = this.canvas.parentElement ?? this.canvas;
      this.resizeObserver = new ResizeObserver(() => this.syncSize());
      this.resizeObserver.observe(target);
    }
  }

  private initAmbientArrays(): void {
    for (let i = 0; i < 28; i++) {
      this.dustMotes.push({
        x: 60 + seededUnit(i * 3 + 1) * (LOGICAL_W - 120),
        y: 50 + seededUnit(i * 3 + 2) * 340,
        r: 1.0 + seededUnit(i * 3 + 5) * 1.8,
        vx: (seededUnit(i * 3 + 3) - 0.5) * 8,
        vy: -2 - seededUnit(i * 3 + 4) * 5,
        phase: seededUnit(i * 3 + 6) * Math.PI * 2
      });
    }

    for (let i = 0; i < 38; i++) {
      this.rainDrops.push({
        x: 120 + seededUnit(i * 5 + 11) * 400,
        y: 82 + seededUnit(i * 5 + 12) * 228,
        len: 12 + seededUnit(i * 5 + 13) * 18,
        speed: 240 + seededUnit(i * 5 + 14) * 140,
        alpha: 0.16 + seededUnit(i * 5 + 15) * 0.26
      });
    }
  }

  private syncSize(): void {
    if (this.destroyed) return;
    const host = this.canvas.parentElement ?? this.canvas;
    const rect = host.getBoundingClientRect();
    const cssW = Math.max(1, Math.floor(rect.width || this.canvas.clientWidth || LOGICAL_W));
    const cssH = Math.max(1, Math.floor(rect.height || this.canvas.clientHeight || LOGICAL_H));
    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2.5) : 1;

    const pixelW = Math.max(1, Math.round(cssW * dpr));
    const pixelH = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== pixelW || this.canvas.height !== pixelH) {
      this.canvas.width = pixelW;
      this.canvas.height = pixelH;
    }

    this.cssW = cssW;
    this.cssH = cssH;
    this.dpr = dpr;
    this.viewScale = Math.min(cssW / LOGICAL_W, cssH / LOGICAL_H);
    this.viewOffsetX = (cssW - LOGICAL_W * this.viewScale) * 0.5;
    this.viewOffsetY = (cssH - LOGICAL_H * this.viewScale) * 0.5;
  }

  private clientToLogical(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const scale = this.viewScale > 0 ? this.viewScale : 1;
    return {
      x: (clientX - rect.left - this.viewOffsetX) / scale,
      y: (clientY - rect.top - this.viewOffsetY) / scale
    };
  }

  private resolveGoldenCoords(ev: GoldenEvent): { x: number; y: number } {
    const rawX = ev.x <= 100 && ev.y <= 100 ? (ev.x / 100) * LOGICAL_W : ev.x;
    const rawY = ev.x <= 100 && ev.y <= 100 ? (ev.y / 100) * LOGICAL_H : ev.y;
    return {
      x: clamp(rawX, 56, LOGICAL_W - 56),
      y: clamp(rawY, 64, LOGICAL_H - 72)
    };
  }

  private hitTestGolden(lx: number, ly: number): GoldenEvent | null {
    for (let i = this.lastGoldenList.length - 1; i >= 0; i--) {
      const ev = this.lastGoldenList[i];
      if (!ev) continue;
      const pos = this.resolveGoldenCoords(ev);
      const dx = lx - pos.x;
      const dy = ly - pos.y;
      if (dx * dx + dy * dy <= 42 * 42) {
        return ev;
      }
    }
    return null;
  }

  private isOverHeroStation(lx: number, ly: number): boolean {
    const dx = (lx - this.craftBox.cx) / Math.max(1, this.craftBox.rx);
    const dy = (ly - this.craftBox.cy) / Math.max(1, this.craftBox.ry);
    return dx * dx + dy * dy <= 1.15;
  }

  private isOverCraftZone(lx: number, ly: number): boolean {
    return this.isOverHeroStation(lx, ly) || (lx >= 40 && lx <= LOGICAL_W - 40 && ly >= 385);
  }

  private hitTestHorse(lx: number, ly: number): HorseHitBox | null {
    const hit = this.lastHorseHit;
    if (!hit) return null;
    const dx = lx - hit.x;
    const dy = ly - hit.y;
    return dx * dx + dy * dy <= hit.r * hit.r ? hit : null;
  }

  private onPointerMove(ev: PointerEvent): void {
    if (this.destroyed) return;
    const pt = this.clientToLogical(ev.clientX, ev.clientY);
    this.pointerX = pt.x;
    this.pointerY = pt.y;
    this.hoverCraft = this.isOverHeroStation(pt.x, pt.y);

    const interactive =
      this.hitTestGolden(pt.x, pt.y) !== null ||
      hitTestCircle(this.lastOrderHits, pt.x, pt.y) !== null ||
      this.hitTestHorse(pt.x, pt.y) !== null ||
      hitTestCircle(this.lastBaskerHits, pt.x, pt.y) !== null ||
      hitTestCircle(this.lastTellHits, pt.x, pt.y) !== null ||
      this.isOverCraftZone(pt.x, pt.y);
    this.canvas.style.cursor = interactive ? 'pointer' : 'default';
  }

  private onPointerDown(ev: PointerEvent): void {
    if (this.destroyed) return;
    const pt = this.clientToLogical(ev.clientX, ev.clientY);

    // 1) Golden Events
    const golden = this.hitTestGolden(pt.x, pt.y);
    if (golden) {
      const pos = this.resolveGoldenCoords(golden);
      this.spawnBurst(pos.x, pos.y, 16, '#ffd86b', 'sparkle');
      this.callbacks.onClickGolden(golden.id, pt.x, pt.y);
      return;
    }

    // 2) Patron Order Bubbles
    const orderHit = hitTestCircle(this.lastOrderHits, pt.x, pt.y);
    if (orderHit) {
      this.spawnBurst(orderHit.x, orderHit.y, 10, '#a7f3d0', 'sparkle');
      this.callbacks.onServeOrder(orderHit.orderId, orderHit.x, orderHit.y);
      return;
    }

    // 3) Horse
    const horseHit = this.hitTestHorse(pt.x, pt.y);
    if (horseHit) {
      this.triggerHorseBounce();
      this.callbacks.onTapHorse(pt.x, pt.y);
      return;
    }

    // 4) Baskers
    const baskerHit = hitTestCircle(this.lastBaskerHits, pt.x, pt.y);
    if (baskerHit) {
      this.spawnBurst(baskerHit.x, baskerHit.y - 12, 10, '#fcd34d', 'crumb');
      this.callbacks.onTapBasker(baskerHit.baskerId, baskerHit.x, baskerHit.y);
      return;
    }

    // 5) Patron Lizard Tells
    const tellHit = hitTestCircle(this.lastTellHits, pt.x, pt.y);
    if (tellHit) {
      const p = this.patrons.find((inst) => inst.profile.id === tellHit.patronId && inst.tell !== null);
      if (p) {
        p.tell = null;
        p.tellTimer = 0;
        p.startleTimer = 0.45;
      }
      this.tellCooldown = 4.5 + Math.random() * 2.5;
      this.spawnBurst(tellHit.x, tellHit.y, 14, '#5ef29b', 'sparkle');
      this.callbacks.onCatchTell(tellHit.patronId, pt.x, pt.y);
      return;
    }

    // 6) Hero Craft Station
    this.triggerCraftBounce();
    this.callbacks.onCraftClick(pt.x, pt.y);
  }

  private triggerCraftBounce(): void {
    this.craftBounceVel = -11.5;
    this.craftBounce = 0.35;
  }

  private triggerHorseBounce(): void {
    this.horseTapBounceVel = -11.5;
    this.horseTapBounce = 0.35;
  }

  public triggerShake(intensity: number): void {
    this.shakeMag = Math.max(this.shakeMag, clamp(intensity, 0, 14));
  }

  public spawnOrderProjectile(targetX: number, targetY: number, item: PatronOrder['item']): void {
    this.projectiles.push({
      startX: this.craftBox.cx,
      startY: this.craftBox.cy - 14,
      targetX,
      targetY,
      item,
      life: 0,
      maxLife: 0.42
    });
  }

  public forcePatronTells(count: number): void {
    const candidates = this.patrons.filter((p) => p.tell === null);
    let spawned = 0;
    for (let i = 0; i < candidates.length && spawned < count; i++) {
      const idx = Math.floor(Math.random() * candidates.length);
      const chosen = candidates.splice(idx, 1)[0];
      const tellKind = TELL_CYCLE[this.tellCycleIndex % TELL_CYCLE.length];
      if (!chosen || !tellKind) continue;
      chosen.tell = tellKind;
      chosen.tellTimer = 3.8;
      this.tellCycleIndex = (this.tellCycleIndex + 1) % TELL_CYCLE.length;
      const seat = PATRON_SEATS[chosen.slotIndex];
      if (seat) {
        this.spawnBurst(seat.x, seat.y - 28, 8, '#5ef29b', 'sparkle');
      }
      spawned += 1;
    }
  }

  public spawnCraftParticles(x?: number, y?: number, label?: string): void {
    const px = x ?? this.craftBox.cx;
    const py = y ?? this.craftBox.cy - 6;
    this.triggerCraftBounce();

    const colors = ['#f4d19b', '#e29f59', '#fff4df', '#b86c36', '#d88c42'];
    for (let i = 0; i < 12; i++) {
      const angle = -Math.PI * 0.9 + Math.random() * Math.PI * 0.8;
      const speed = 55 + Math.random() * 115;
      const kind: Particle['kind'] = i % 3 === 0 ? 'crumb' : i % 4 === 0 ? 'sparkle' : 'circle';
      this.particles.push({
        x: px + (Math.random() - 0.5) * 26,
        y: py + (Math.random() - 0.5) * 14,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 25,
        radius: kind === 'crumb' ? 2.4 + Math.random() * 2.2 : 2 + Math.random() * 2.5,
        color: colors[i % colors.length] ?? '#f4d19b',
        alpha: 1,
        life: 0,
        maxLife: 0.48 + Math.random() * 0.34,
        gravity: 240,
        kind
      });
    }

    if (label) {
      this.spawnFloatingText(px, py - 24, label, '#ffe39c');
    }
  }

  public spawnHorseConfetti(x: number, y: number): void {
    const colors = [
      '#ffd766',
      '#ff6b6b',
      '#f59e0b',
      '#34d399',
      '#38bdf8',
      '#c084fc',
      '#f472b6',
      '#fde047'
    ];
    for (let i = 0; i < 36; i++) {
      const angle = (i / 36) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const speed = 70 + Math.random() * 170;
      const isSparkle = i % 3 === 0;
      const kind: Particle['kind'] = isSparkle ? 'sparkle' : i % 2 === 0 ? 'crumb' : 'circle';
      this.particles.push({
        x: x + (Math.random() - 0.5) * 28,
        y: y + (Math.random() - 0.5) * 24,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 65,
        radius: isSparkle ? 3.2 + Math.random() * 2.6 : 2.6 + Math.random() * 2.4,
        color: isSparkle ? '#ffd766' : (colors[i % colors.length] ?? '#ffd766'),
        alpha: 1,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.5,
        gravity: 210,
        kind
      });
    }
  }

  public spawnFloatingText(x: number, y: number, text: string, color = '#ffe39c'): void {
    this.floatingTexts.push({
      x: x + (Math.random() - 0.5) * 18,
      y,
      vx: (Math.random() - 0.5) * 16,
      vy: -54 - Math.random() * 16,
      text,
      color,
      life: 0,
      maxLife: 1.05
    });
  }

  private spawnBurst(
    x: number,
    y: number,
    count: number,
    color: string,
    kind: Particle['kind']
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const speed = 45 + Math.random() * 95;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 20,
        radius: 2.5 + Math.random() * 2.6,
        color,
        alpha: 1,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.3,
        gravity: 130,
        kind
      });
    }
  }

  private ensureGrainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
    if (this.grainPattern) return this.grainPattern;
    if (typeof document === 'undefined') return null;

    const tile = document.createElement('canvas');
    tile.width = 128;
    tile.height = 128;
    const gctx = tile.getContext('2d');
    if (!gctx) return null;

    const img = gctx.createImageData(128, 128);
    const data = img.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = Math.floor(seededUnit(i * 0.25 + 9) * 255);
      data[i] = n;
      data[i + 1] = Math.max(0, n - 8);
      data[i + 2] = Math.max(0, n - 18);
      data[i + 3] = 28;
    }
    gctx.putImageData(img, 0, 0);
    this.grainPattern = ctx.createPattern(tile, 'repeat');
    return this.grainPattern;
  }

  private syncPatrons(run: RunState, stats: ComputedStats, dt: number): void {
    if (this.lastShiftSeen !== run.shift) {
      this.lastShiftSeen = run.shift;
      this.patronRotationOffset = (run.shift * 3) % PATRONS.length;
      this.patrons = [];
    }

    const desiredCount = clamp(Math.round(stats.patronCap), 1, PATRON_SEATS.length);
    while (this.patrons.length < desiredCount) {
      const slotIndex = this.patrons.length;
      const profile = PATRONS[(this.patronRotationOffset + slotIndex) % PATRONS.length];
      if (!profile) break;
      this.patrons.push({
        slotIndex,
        profile,
        tell: null,
        tellTimer: 0,
        startleTimer: 0,
        sipPhase: seededUnit(slotIndex * 29 + 3) * Math.PI * 2
      });
    }
    if (this.patrons.length > desiredCount) {
      this.patrons.length = desiredCount;
    }

    let anyTellActive = false;
    for (const p of this.patrons) {
      if (p.startleTimer > 0) {
        p.startleTimer = Math.max(0, p.startleTimer - dt);
      }
      if (p.tell) {
        p.tellTimer -= dt;
        if (p.tellTimer <= 0) {
          p.tell = null;
          p.tellTimer = 0;
        } else {
          anyTellActive = true;
        }
      }
    }

    if (!anyTellActive && this.patrons.length > 0 && run.status === 'playing') {
      this.tellCooldown -= dt;
      if (this.tellCooldown <= 0) {
        const chosen = this.patrons[Math.floor(Math.random() * this.patrons.length)];
        const tellKind = TELL_CYCLE[this.tellCycleIndex % TELL_CYCLE.length];
        if (chosen && tellKind) {
          chosen.tell = tellKind;
          chosen.tellTimer = 2.8;
          this.tellCycleIndex = (this.tellCycleIndex + 1) % TELL_CYCLE.length;
          this.callbacks.onTellStarted?.();
        }
        this.tellCooldown = 4.5 + Math.random() * 2.5;
      }
    }
  }

  private updateSimulation(run: RunState, stats: ComputedStats, dt: number): void {
    const safeDt = clamp(dt, 0, 0.1);

    // Mouse parallax (±6px X, ±4px Y)
    const hasPointer = this.pointerX >= 0 && this.pointerX <= LOGICAL_W && this.pointerY >= 0 && this.pointerY <= LOGICAL_H;
    const targetPx = hasPointer ? clamp(((this.pointerX - LOGICAL_W * 0.5) / (LOGICAL_W * 0.5)) * 6, -6, 6) : 0;
    const targetPy = hasPointer ? clamp(((this.pointerY - LOGICAL_H * 0.5) / (LOGICAL_H * 0.5)) * 4, -4, 4) : 0;
    this.parallaxX = lerp(this.parallaxX, targetPx, Math.min(1, safeDt * 7));
    this.parallaxY = lerp(this.parallaxY, targetPy, Math.min(1, safeDt * 7));

    // Micro screen shake decay
    if (this.shakeMag > 0) {
      this.shakeMag *= Math.exp(-14 * safeDt);
      if (this.shakeMag < 0.08) this.shakeMag = 0;
    }

    // Hero craft spring bounce
    const accel = -140 * this.craftBounce - 12 * this.craftBounceVel;
    this.craftBounceVel += accel * safeDt;
    this.craftBounce += this.craftBounceVel * safeDt;

    // Horse enter progress & tap spring bounce
    if (run.horseActive) {
      this.horseEnterProgress = clamp(this.horseEnterProgress + safeDt / 1.4, 0, 1);
      const horseAccel = -140 * this.horseTapBounce - 12 * this.horseTapBounceVel;
      this.horseTapBounceVel += horseAccel * safeDt;
      this.horseTapBounce += this.horseTapBounceVel * safeDt;
    } else {
      this.horseEnterProgress = 0;
      this.horseTapBounce = 0;
      this.horseTapBounceVel = 0;
      this.lastHorseHit = null;
    }

    for (const m of this.dustMotes) {
      m.x += (m.vx + Math.sin(m.phase) * 3) * safeDt;
      m.y += m.vy * safeDt;
      m.phase += safeDt * 1.3;
      if (m.y < 36) m.y = 390;
      if (m.x < 40) m.x = LOGICAL_W - 40;
      if (m.x > LOGICAL_W - 40) m.x = 40;
    }

    for (const r of this.rainDrops) {
      r.x -= r.speed * 0.28 * safeDt;
      r.y += r.speed * safeDt;
      if (r.y > 312 || r.x < 118) {
        r.y = 82 + Math.random() * 24;
        r.x = 130 + Math.random() * 395;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      if (!pt) continue;
      pt.life += safeDt;
      if (pt.life >= pt.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy += pt.gravity * safeDt;
      pt.vx *= 1 - 1.5 * safeDt;
      pt.x += pt.vx * safeDt;
      pt.y += pt.vy * safeDt;
      pt.alpha = 1 - pt.life / pt.maxLife;
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      if (!ft) continue;
      ft.life += safeDt;
      if (ft.life >= ft.maxLife) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.x += ft.vx * safeDt;
      ft.y += ft.vy * safeDt;
      ft.vy *= 1 - 1.2 * safeDt;
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      if (!pr) continue;
      pr.life += safeDt;
      if (pr.life >= pr.maxLife) {
        this.spawnBurst(pr.targetX, pr.targetY, 10, '#fde047', 'sparkle');
        this.projectiles.splice(i, 1);
      }
    }

    this.syncPatrons(run, stats, safeDt);
  }

  public render(
    run: RunState,
    meta: MetaState,
    stats: ComputedStats,
    nowSec: number,
    dt: number
  ): void {
    if (this.destroyed || !this.ctx) return;
    const ctx = this.ctx;

    this.lastGoldenList = run.goldenEvents;
    this.updateSimulation(run, stats, dt);

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#120a07';
    ctx.fillRect(0, 0, this.cssW, this.cssH);

    ctx.translate(this.viewOffsetX, this.viewOffsetY);
    ctx.scale(this.viewScale, this.viewScale);

    ctx.beginPath();
    ctx.rect(0, 0, LOGICAL_W, LOGICAL_H);
    ctx.clip();

    if (this.shakeMag > 0.08) {
      const sx = (Math.random() - 0.5) * 2 * this.shakeMag;
      const sy = (Math.random() - 0.5) * 2 * this.shakeMag;
      ctx.translate(sx, sy);
    }

    const shiftProgress = clamp(run.shiftElapsed / Math.max(1, run.shiftDuration), 0, 1);
    const thermalMode = stats.veilSlipActive || meta.thermalLensActive;
    const chaosStage: ChaosStage = stats.chaosStage;
    const horseActive = run.horseActive;
    const boss = run.activeBossId ? BOSS_MAP[run.activeBossId] : undefined;
    const activeBossName = boss
      ? `${boss.inspectorName} — ${boss.name}`
      : run.activeBossId;

    // Layer 1: Environment & Café Interior
    drawEnvironment(ctx, LOGICAL_W, LOGICAL_H, {
      nowSec,
      shiftProgress,
      comboOverdrive: stats.comboOverdrive,
      thermalMode,
      sunlampCount: run.stations.sunlamp_booth || 0,
      terrariumCount: run.stations.terrarium_patio || 0,
      solariumCount: run.stations.grand_solarium || 0,
      roasteryCount: run.stations.roastery_drum || 0,
      coldBrewCount: run.stations.cold_brew_vault || 0,
      parallaxX: this.parallaxX,
      parallaxY: this.parallaxY,
      rainDrops: this.rainDrops,
      dustMotes: this.dustMotes,
      activeBossName,
      chaosStage,
      horseActive
    });

    // Layer 2: Disguised Lizard Patrons, Baskers & Order Bubbles
    const visualSlots: VisualPatronSlot[] = this.patrons.map((inst) => {
      const seat = PATRON_SEATS[inst.slotIndex] ?? PATRON_SEATS[0]!;
      return {
        patron: inst.profile,
        x: seat.x + this.parallaxX * 0.25,
        y: seat.y + this.parallaxY * 0.2,
        seatKind: seat.seatKind,
        scale: seat.scale,
        activeTell: inst.tell,
        tellRemaining: inst.tellTimer,
        startleTimer: inst.startleTimer,
        sipPhase: inst.sipPhase
      };
    });

    const hitResult = drawPatronsAndBaskers(
      ctx,
      visualSlots,
      run.baskers ?? [],
      run.activeOrders ?? [],
      {
        nowSec,
        thermalMode,
        sunlampCount: run.stations.sunlamp_booth || 0,
        comboOverdrive: stats.comboOverdrive,
        chaosStage,
        horseActive
      }
    );
    this.lastTellHits = hitResult.tellHits;
    this.lastBaskerHits = hitResult.baskerHits;
    this.lastOrderHits = hitResult.orderHits;

    // Layer 2.5: Horse behind the counter
    if (horseActive) {
      this.lastHorseHit = drawCafeHorse(ctx, {
        nowSec,
        enterProgress: this.horseEnterProgress,
        tapBounce: clamp(Math.abs(this.horseTapBounce), 0, 1),
        thermalMode
      });
    } else {
      this.lastHorseHit = null;
    }

    // Layer 3: Foreground Counter & Hero Craft Station
    this.craftBox = drawCounterAndForeground(ctx, LOGICAL_W, LOGICAL_H, {
      nowSec,
      run,
      stats,
      craftBounce: clamp(Math.abs(this.craftBounce), 0, 1),
      hoverCraft: this.hoverCraft,
      thermalMode,
      chaosStage,
      horseActive
    });

    // Layer 4: Projectiles, Particles, Floating Texts & Golden Events
    this.drawProjectiles(ctx);
    this.drawParticlesAndTexts(ctx);
    for (let i = 0; i < run.goldenEvents.length; i++) {
      const ev = run.goldenEvents[i];
      if (ev) this.drawGoldenEvent(ctx, ev, i, nowSec);
    }

    // Layer 5: Foreground Framing, Vignette, Grain & Overdrive Shimmer
    drawForegroundFraming(
      ctx,
      LOGICAL_W,
      LOGICAL_H,
      nowSec,
      stats.comboOverdrive,
      this.ensureGrainPattern(ctx)
    );

    ctx.restore();
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D): void {
    for (const pr of this.projectiles) {
      const t = clamp(pr.life / Math.max(0.01, pr.maxLife), 0, 1);
      const ease = 1 - Math.pow(1 - t, 2);
      const x = lerp(pr.startX, pr.targetX, ease);
      const arc = Math.sin(t * Math.PI) * 58;
      const y = lerp(pr.startY, pr.targetY, ease) - arc;

      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = 'rgba(255, 224, 130, 0.35)';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pr.item === 'panini' ? '#d98c46' : pr.item === 'brioche' ? '#eab308' : '#fef3c7';
      ctx.strokeStyle = '#5c3318';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticlesAndTexts(ctx: CanvasRenderingContext2D): void {
    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = clamp(pt.alpha, 0, 1);
      ctx.fillStyle = pt.color;
      if (pt.kind === 'crumb') {
        ctx.fillRect(pt.x - pt.radius * 0.6, pt.y - pt.radius * 0.6, pt.radius * 1.4, pt.radius * 1.1);
      } else if (pt.kind === 'sparkle') {
        ctx.translate(pt.x, pt.y);
        const r = pt.radius * 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.32, -r * 0.32);
        ctx.lineTo(r, 0);
        ctx.lineTo(r * 0.32, r * 0.32);
        ctx.lineTo(0, r);
        ctx.lineTo(-r * 0.32, r * 0.32);
        ctx.lineTo(-r, 0);
        ctx.lineTo(-r * 0.32, -r * 0.32);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    for (const ft of this.floatingTexts) {
      const alpha = 1 - Math.pow(ft.life / ft.maxLife, 1.6);
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.font = 'bold 16px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(20, 10, 6, 0.85)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  private drawGoldenEvent(
    ctx: CanvasRenderingContext2D,
    ev: GoldenEvent,
    index: number,
    nowSec: number
  ): void {
    const pos = this.resolveGoldenCoords(ev);
    const gx = pos.x;
    const gy = pos.y + Math.sin(nowSec * 3.4 + index * 1.9) * 6;
    const isVeil = ev.type === 'veil_slip';
    const haloRgb = isVeil ? '82, 240, 152' : '255, 212, 92';
    const progress = clamp(ev.ttl / Math.max(0.01, ev.maxTtl), 0, 1);

    ctx.save();
    const halo = ctx.createRadialGradient(gx, gy, 4, gx, gy, 44);
    halo.addColorStop(0, `rgba(${haloRgb}, 0.52)`);
    halo.addColorStop(0.6, `rgba(${haloRgb}, 0.16)`);
    halo.addColorStop(1, `rgba(${haloRgb}, 0)`);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(gx, gy, 44, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(26, 15, 10, 0.85)';
    ctx.beginPath();
    ctx.arc(gx, gy, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isVeil ? '#5effa8' : '#ffd86b';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(gx, gy, 24, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * progress);
    ctx.stroke();

    this.drawGoldenIcon(ctx, ev.type, gx, gy);

    ctx.font = 'bold 10px sans-serif';
    const textW = Math.max(66, ctx.measureText(ev.label).width + 14);
    ctx.fillStyle = 'rgba(20, 11, 7, 0.88)';
    roundedRectPath(ctx, gx - textW * 0.5, gy + 28, textW, 18, 9);
    ctx.fill();
    ctx.strokeStyle = isVeil ? 'rgba(94, 255, 168, 0.65)' : 'rgba(255, 216, 107, 0.65)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = isVeil ? '#a8ffd1' : '#ffeaad';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ev.label, gx, gy + 37);
    ctx.restore();
  }

  private drawGoldenIcon(
    ctx: CanvasRenderingContext2D,
    type: GoldenEventType,
    x: number,
    y: number
  ): void {
    if (type === 'golden_croissant') {
      ctx.fillStyle = '#f6c344';
      ctx.beginPath();
      ctx.arc(x, y + 3, 12, Math.PI * 1.1, Math.PI * 1.9);
      ctx.quadraticCurveTo(x, y - 2, x - 11, y + 4);
      ctx.fill();
      return;
    }
    if (type === 'rush_order') {
      ctx.fillStyle = '#fff3d6';
      roundedRectPath(ctx, x - 9, y - 11, 18, 22, 2);
      ctx.fill();
      ctx.fillStyle = '#c84b31';
      ctx.fillRect(x - 6, y - 7, 12, 3);
      ctx.fillStyle = '#473024';
      ctx.fillRect(x - 6, y - 1, 10, 2);
      ctx.fillRect(x - 6, y + 4, 8, 2);
      return;
    }
    if (type === 'lucky_tip') {
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#734a08';
      ctx.font = 'bold 14px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', x, y + 1);
      return;
    }
    ctx.fillStyle = '#7affb3';
    ctx.beginPath();
    ctx.moveTo(x - 13, y);
    ctx.quadraticCurveTo(x, y - 10, x + 13, y);
    ctx.quadraticCurveTo(x, y + 10, x - 13, y);
    ctx.fill();
    ctx.fillStyle = '#073b1d';
    ctx.fillRect(x - 1.8, y - 6, 3.6, 12);
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    this.canvas.removeEventListener('pointerdown', this.handlePointerDownBound);
    this.canvas.removeEventListener('pointermove', this.handlePointerMoveBound);
    this.canvas.removeEventListener('pointerleave', this.handlePointerLeaveBound);

    this.lastGoldenList = [];
    this.lastHorseHit = null;
    this.particles.length = 0;
    this.floatingTexts.length = 0;
    this.projectiles.length = 0;
    this.patrons.length = 0;
    this.grainPattern = null;
  }
}
