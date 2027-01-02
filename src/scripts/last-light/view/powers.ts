// What the cards look like in flight, in plain shapes and world space. Reads the flight, never writes it.
import { handAngle, handLength } from '../sim/powers';
import type { Flight, Point } from '../sim/types';
import { HUE } from './ship';

const BONE = '#F2E3C6', INK = '#120A24', ACID = '#F6FF3D', EMBER = '#FF9A1F', VOID = '#07040F';
const TAU = Math.PI * 2;
type Pen = CanvasRenderingContext2D;
const disc = (p: Pen, x: number, y: number, r: number, fill: string) => { p.fillStyle = fill; p.beginPath(); p.arc(x, y, Math.max(0, r), 0, TAU); p.fill(); };
const ring = (p: Pen, x: number, y: number, r: number, color: string, width: number) => { if (r <= 0) return; p.strokeStyle = color; p.lineWidth = width; p.beginPath(); p.arc(x, y, r, 0, TAU); p.stroke(); };
/** Lightning: jagged, and a different jag a few times a second. */
function bolt(p: Pen, a: Point, b: Point, time: number, color: string, width: number) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, steps = Math.max(2, Math.round(d / 16));
  p.beginPath(); p.moveTo(a.x, a.y);
  for (let i = 1; i < steps; i++) { const off = Math.sin(i * 7.3 + Math.floor(time * 24) * 2.1 + b.x) * 8; p.lineTo(a.x + (dx * i) / steps - (dy / d) * off, a.y + (dy * i) / steps + (dx / d) * off); }
  p.lineTo(b.x, b.y);
  p.strokeStyle = color; p.lineWidth = width; p.stroke(); p.strokeStyle = BONE; p.lineWidth = width * 0.35; p.stroke();
}
function pit(p: Pen, x: number, y: number, r: number, core: number, time: number) {
  p.globalAlpha = 0.2; disc(p, x, y, r, HUE.hollow); p.globalAlpha = 0.8;
  for (let i = 0; i < 3; i++) { const u = 1 - ((time * 1.4 + i / 3) % 1); ring(p, x, y, core + (r - core) * u, HUE.hollow, 2 * (1 - u) + 0.5); }
  p.globalAlpha = 1; disc(p, x, y, core, VOID); ring(p, x, y, core, HUE.hollow, 2.4);
}

export function drawPowers(p: Pen, f: Flight): void {
  const { ship } = f, t = f.time;
  p.save();
  p.lineCap = 'round'; p.lineJoin = 'round';
  for (const z of f.zones) {
    if (z.kind === 'hole') { pit(p, z.x, z.y, z.r, 11 + z.r * 0.06, t); continue; }
    p.globalAlpha = Math.min(1, z.life) * 0.55;
    for (let i = 0; i < 3; i++) disc(p, z.x + Math.sin(t * 7 + i * 2 + z.x) * 8, z.y + Math.cos(t * 9 + i * 2.6) * 8, z.r * (0.5 - i * 0.1), i === 2 ? ACID : EMBER);
    p.globalAlpha = 1;
  }
  if (f.cards.secondhand && ship.landed === null && f.rewind <= 0) {
    const a = handAngle(f), long = handLength(f);
    p.save(); p.translate(ship.x, ship.y);
    for (let i = 7; i >= 0; i--) { // the sweep it leaves
      p.globalAlpha = i ? 0.2 - i * 0.024 : 1; p.save(); p.rotate(a - i * 0.11);
      p.fillStyle = i ? HUE.clock : BONE; p.beginPath(); p.moveTo(22, -3); p.lineTo(long - 14, -2.4); p.lineTo(long - 14, -6); p.lineTo(long, 0); p.lineTo(long - 14, 6); p.lineTo(long - 14, 2.4); p.lineTo(22, 3); p.closePath(); p.fill();
      p.restore();
    }
    p.globalAlpha = 0.28; ring(p, 0, 0, long, HUE.clock, 1); p.restore();
  }
  let from: Point = ship;
  for (const id of f.lash) { const foe = f.foes.find((e) => e.id === id); if (!foe) break; bolt(p, from, foe, t, HUE.volt, 4); from = foe; }

  for (const b of f.bolts) {
    const speed = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / speed, uy = b.vy / speed;
    const dash = (back: number, ahead: number, color: string, width: number) => { p.strokeStyle = color; p.lineWidth = width; p.beginPath(); p.moveTo(b.x - ux * back, b.y - uy * back); p.lineTo(b.x - ux * ahead, b.y - uy * ahead); p.stroke(); };
    if (b.kind === 'sun') { p.globalAlpha = 0.3; disc(p, b.x, b.y, 15, EMBER); p.globalAlpha = 1; dash(16, 4, EMBER, 5); disc(p, b.x, b.y, 7.5, EMBER); disc(p, b.x, b.y, 4, ACID); }
    else if (b.kind === 'swallow') pit(p, b.x, b.y, 46, 9, t);
    else { const c = b.kind === 'friend' ? HUE.home : EMBER; p.globalAlpha = 0.45; dash(18, 6, c, 2); p.globalAlpha = 1; dash(8, 0, c, 3); dash(3, 0, BONE, 1.8); }
  }
  for (const tr of f.trains) {
    p.save(); p.translate(tr.x, tr.y); p.scale(tr.way, 1);
    p.globalAlpha = 0.35; p.fillStyle = HUE.clock; p.beginPath(); p.moveTo(34, 0); p.lineTo(130, -40); p.lineTo(130, 40); p.closePath(); p.fill();
    for (let i = 0; i < 4; i++) {
      p.globalAlpha = 0.95 - i * 0.2; p.fillStyle = INK; p.strokeStyle = HUE.clock; p.lineWidth = 2.4; p.beginPath(); p.roundRect(-34 - i * 74, -24, 68, 42, i ? 5 : [5, 20, 5, 5]); p.fill(); p.stroke();
      for (let k = 0; k < 4; k++) { p.fillStyle = i || k < 3 ? ACID : EMBER; p.fillRect(-28 - i * 74 + k * 15, -14, 10, 12); }
      for (const x of [-20, 16]) disc(p, x - i * 74, 20, 5, HUE.clock);
    }
    p.restore();
  }
  for (const fx of f.fx) {
    const u = Math.max(0, Math.min(1, (t - fx.born) / fx.life)), out = 1 - (1 - u) ** 3;
    p.globalAlpha = 1 - u;
    if (fx.kind === 'zap') bolt(p, { x: fx.x, y: fx.y }, { x: fx.x2, y: fx.y2 }, t, HUE.volt, 4);
    else if (fx.kind === 'sun') { p.globalAlpha = (1 - u) * 0.3; disc(p, fx.x, fx.y, fx.x2 * out, EMBER); p.globalAlpha = 1 - u; ring(p, fx.x, fx.y, fx.x2 * out, EMBER, 7 * (1 - u) + 1); ring(p, fx.x, fx.y, fx.x2 * out * 0.8, ACID, 3 * (1 - u) + 0.5); }
    else if (fx.kind === 'pop') { ring(p, fx.x, fx.y, fx.x2 * (1 - out), HUE.hollow, 5); ring(p, fx.x, fx.y, fx.x2 * out, BONE, 3 * (1 - u) + 0.5); }
    else ring(p, fx.x, fx.y, fx.x2 * (0.25 + 0.75 * out), BONE, 7 * (1 - u) + 1);
    p.globalAlpha = 1;
  }
  p.restore();
}
