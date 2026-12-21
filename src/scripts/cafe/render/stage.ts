import { PATRONS } from '../data/patrons';
import type { Guest, Night } from '../engine/night';
import { GUESTS_PER_NIGHT } from '../engine/night';
import { BASE_H, BASE_W, drawEnvironment, type DustMote, type RainDrop } from './environment';
import { drawCafeHorse, REST_X, REST_Y } from './horse';
import { drawGuest, type GuestView } from './patrons';

const STAGE_H = 540;
const COUNTER_Y = 446;
/** The room is painted small and scaled up, which softens it behind the guests. */
const BACKDROP_SCALE = 0.75;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const ease = (t: number): number => 1 - Math.pow(1 - clamp01(t), 3);

export class CafeStage {
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly backdrop = document.createElement('canvas');
  private readonly observer: ResizeObserver;
  private readonly rain: RainDrop[] = [];
  private readonly dust: DustMote[] = [];
  private width = 0;
  private height = 0;
  private horseSec = 0;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly calm: boolean) {
    this.ctx = canvas.getContext('2d');
    this.backdrop.width = BASE_W * BACKDROP_SCALE;
    this.backdrop.height = BASE_H * BACKDROP_SCALE;
    for (let i = 0; i < 46; i += 1) {
      this.rain.push({
        x: 120 + Math.random() * 400,
        y: 82 + Math.random() * 228,
        len: 8 + Math.random() * 12,
        speed: 260 + Math.random() * 190,
        alpha: 0.25 + Math.random() * 0.4
      });
    }
    for (let i = 0; i < 22; i += 1) {
      this.dust.push({
        x: Math.random() * BASE_W,
        y: Math.random() * BASE_H,
        r: 0.6 + Math.random() * 1.6,
        vx: 3 + Math.random() * 6,
        vy: -2 - Math.random() * 4,
        phase: Math.random() * Math.PI * 2
      });
    }
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.resize();
  }

  destroy(): void {
    this.observer.disconnect();
  }

  private resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = Math.round(this.canvas.clientWidth * dpr);
    this.height = Math.round(this.canvas.clientHeight * dpr);
    this.canvas.width = this.width;
    this.canvas.height = this.height;
  }

  draw(night: Night, nowSec: number, dt: number): void {
    const { ctx } = this;
    if (!ctx || !this.width || !this.height) return;
    const horse = night.status === 'horse' || night.status === 'closed';
    this.horseSec = horse ? this.horseSec + dt : 0;
    this.driftWeather(dt);
    this.paintBackdrop(night, nowSec, horse);

    const scale = this.height / STAGE_H;
    const w = this.width / scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingQuality = 'high';

    // Crop the room to the window side, where the light is.
    const zoom = Math.max(w / BASE_W, COUNTER_Y / 400) * 1.04;
    const left = Math.min(0, Math.max(w - BASE_W * zoom, w / 2 - 400 * zoom));
    // The painted room stops at y = 400, so that line meets the counter.
    ctx.drawImage(this.backdrop, left, Math.min(0, COUNTER_Y - 400 * zoom), BASE_W * zoom, BASE_H * zoom);
    const shade = ctx.createLinearGradient(0, 0, 0, COUNTER_Y);
    shade.addColorStop(0, 'rgba(20, 10, 6, 0.5)');
    shade.addColorStop(0.45, 'rgba(20, 10, 6, 0.16)');
    shade.addColorStop(1, 'rgba(20, 10, 6, 0.6)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, STAGE_H);

    if (horse) {
      const size = Math.min(3, w / 170);
      ctx.save();
      ctx.translate(w * 0.5, 330);
      ctx.scale(size, size);
      ctx.translate(-REST_X, -REST_Y);
      drawCafeHorse(ctx, {
        nowSec,
        enterProgress: this.calm ? 1 : clamp01(this.horseSec / 2.4),
        tapBounce: night.status === 'closed' && !this.calm ? Math.abs(Math.sin(nowSec * 5)) * 0.35 : 0
      });
      ctx.restore();
    }

    const laneW = w / night.lanes.length;
    for (const [lane, guest] of night.lanes.entries()) {
      if (guest) this.drawSeated(ctx, guest, laneW * (lane + 0.5), laneW, nowSec);
    }
    this.drawCounter(ctx, w);
  }

  private drawSeated(ctx: CanvasRenderingContext2D, guest: Guest, x: number, laneW: number, nowSec: number): void {
    const patron = PATRONS[guest.look]!;
    const size = Math.min(4.3, laneW / 78);
    const here =
      guest.phase === 'arriving' ? ease(guest.phaseSec / 0.7) : guest.phase === 'leaving' ? 1 - ease(guest.phaseSec / 0.5) : 1;
    const reacting = guest.drink !== null;
    const reaction = guest.phase === 'reacting' ? clamp01(guest.phaseSec / 3) : reacting ? 1 : 0;
    const view: GuestView = {
      patron,
      x,
      y: COUNTER_Y - 29 * size + (this.calm ? 0 : (1 - here) * 60),
      scale: size,
      dir: guest.id % 2 ? 1 : -1,
      fidget: guest.fidget ? { kind: guest.fidget.kind, t: clamp01(guest.fidget.sec / guest.fidget.duration) } : null,
      drink: guest.drink,
      reaction,
      revealed: guest.lizard && reacting && reaction > 0.1,
      startled: guest.verdict === 'wrong',
      phase: guest.id * 1.7
    };
    ctx.save();
    ctx.globalAlpha = here;
    drawGuest(ctx, view, nowSec);
    ctx.restore();
    if (guest.lizard && reacting && !this.calm) this.drawPuff(ctx, x, view.y - 34 * size, size, guest.phaseSec);
  }

  /** The disguise comes off in a puff of steam. */
  private drawPuff(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, sec: number): void {
    const t = sec / 0.8;
    if (t >= 1) return;
    ctx.save();
    ctx.fillStyle = `rgba(244, 236, 216, ${0.75 * (1 - t)})`;
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2;
      const r = (6 + t * 22) * size;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, (8 - t * 4) * size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawCounter(ctx: CanvasRenderingContext2D, w: number): void {
    const top = ctx.createLinearGradient(0, COUNTER_Y, 0, COUNTER_Y + 34);
    top.addColorStop(0, '#b56b3d');
    top.addColorStop(0.35, '#8b4a28');
    top.addColorStop(1, '#6a351c');
    ctx.fillStyle = top;
    ctx.fillRect(0, COUNTER_Y, w, 34);
    ctx.strokeStyle = 'rgba(58, 24, 10, 0.35)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i += 1) {
      const y = COUNTER_Y + 8 + i * 7;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 60) ctx.lineTo(x, y + Math.sin(x * 0.011 + i * 2.1) * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 214, 150, 0.55)';
    ctx.fillRect(0, COUNTER_Y, w, 2);

    const front = ctx.createLinearGradient(0, COUNTER_Y + 34, 0, STAGE_H);
    front.addColorStop(0, '#2c150b');
    front.addColorStop(0.2, '#4a2414');
    front.addColorStop(1, '#271209');
    ctx.fillStyle = front;
    ctx.fillRect(0, COUNTER_Y + 34, w, STAGE_H - COUNTER_Y - 34);
    ctx.strokeStyle = 'rgba(20, 8, 4, 0.55)';
    ctx.lineWidth = 3;
    const panels = Math.max(3, Math.round(w / 150));
    for (let i = 0; i < panels; i += 1) {
      ctx.strokeRect((w / panels) * i + 12, COUNTER_Y + 48, w / panels - 24, 60);
    }
  }

  private paintBackdrop(night: Night, nowSec: number, horse: boolean): void {
    const b = this.backdrop.getContext('2d');
    if (!b) return;
    b.setTransform(BACKDROP_SCALE, 0, 0, BACKDROP_SCALE, 0, 0);
    drawEnvironment(b, {
      nowSec,
      shiftProgress: night.served / GUESTS_PER_NIGHT,
      rainDrops: this.rain,
      dustMotes: this.dust,
      horseActive: horse
    });
  }

  private driftWeather(dt: number): void {
    if (this.calm) return;
    for (const drop of this.rain) {
      drop.y += drop.speed * dt;
      if (drop.y > 312) drop.y = 78;
    }
    for (const mote of this.dust) {
      mote.x = (mote.x + mote.vx * dt + BASE_W) % BASE_W;
      mote.y = (mote.y + mote.vy * dt + BASE_H) % BASE_H;
    }
  }
}
