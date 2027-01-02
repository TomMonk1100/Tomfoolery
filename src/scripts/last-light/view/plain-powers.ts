// What the part behaviors look like in plain shapes: drawn in world space. Reads the flight, never writes it
// (fallPath reuses its own array).
import { beeCount, beeX, beeY, fallPath, PILE, SOFT } from '../sim/behaviors';
import { copies } from '../sim/behaviors/power';
import { groundAt } from '../sim/ground';
import type { Flight } from '../sim/types';

const BONE = '#F2E3C6', CYAN = '#27F5E6', ACID = '#F6FF3D', BRASS = '#C98A3A', EMBER = '#FF9A1F', INK = '#120A24';
const TAU = Math.PI * 2;

function circle(p: CanvasRenderingContext2D, x: number, y: number, r: number) { p.beginPath(); p.arc(x, y, r, 0, TAU); }

export function drawPowers(p: CanvasRenderingContext2D, f: Flight): void {
  const power = f.power;
  if (!power) return;
  const { ship, stats } = f;
  p.save();
  p.lineCap = 'round'; p.lineJoin = 'round';

  // Noodles: one loop of spaghetti for each unit of height. A pile deep enough to bounce on has a bright top.
  if (power.piles) for (let i = 0; i < power.piles.length; i++) {
    const high = power.piles[i];
    if (high < 0.3) continue;
    const x = (i + 0.5) * PILE, y = groundAt(f.ground, x);
    p.lineWidth = 1.6;
    for (let n = 0; n < high; n++) {
      p.strokeStyle = high >= SOFT && n + 1 >= Math.floor(high) ? ACID : '#E8C46A';
      p.beginPath(); p.ellipse(x + (n % 2 ? 2 : -2), y - 2 - n * 3, 11 - n * 0.6, 3, n % 2 ? 0.2 : -0.2, 0, TAU); p.stroke();
    }
  }

  if (copies(f, 'sextant') && ship.landed === null && !power.perched && f.rewind <= 0) {
    const path = fallPath(f);
    p.fillStyle = CYAN;
    for (let i = 0; i < path.length; i++) { circle(p, path[i].x, path[i].y, 1.8); p.fill(); }
  }

  if (copies(f, 'winch') && ship.landed === null) {
    const reach = 100 * (copies(f, 'winch') > 1 ? 2 : 1);
    const pad = f.pads.find((q) => ship.y < q.y && Math.hypot(q.x - ship.x, q.y - ship.y) <= reach);
    if (pad) { p.strokeStyle = BRASS; p.lineWidth = 1.2; p.setLineDash([5, 3]); p.beginPath(); p.moveTo(ship.x, ship.y); p.lineTo(pad.x, pad.y); p.stroke(); p.setLineDash([]); }
  }

  if (f.shell) { p.strokeStyle = CYAN; p.lineWidth = 3; p.globalAlpha = f.shell < 0.8 ? 0.4 : 0.9; circle(p, ship.x, ship.y, 30); p.stroke(); p.globalAlpha = 0.12; p.fillStyle = CYAN; p.fill(); p.globalAlpha = 1; }

  const bees = beeCount(f);
  for (let i = 0; i < bees; i++) {
    const x = beeX(f, i, bees), y = beeY(f, i, bees), ready = !power.beeBlock[i];
    p.fillStyle = 'rgba(242,227,198,0.7)';
    const flap = 2 + Math.abs(Math.sin(f.time * 40 + i));
    p.beginPath(); p.ellipse(x - 2, y - 4, 2, flap, -0.6, 0, TAU); p.ellipse(x + 2, y - 4, 2, flap, 0.6, 0, TAU); p.fill();
    circle(p, x, y, 4); p.fillStyle = ready ? ACID : BRASS; p.fill();
    p.strokeStyle = INK; p.lineWidth = 1.4; p.beginPath(); p.moveTo(x, y - 3.5); p.lineTo(x, y + 3.5); p.stroke();
  }

  for (const b of power.bolts) {
    const speed = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / speed, uy = b.vy / speed;
    /** A stroke along the flight, from `back` units behind to `ahead` units behind. */
    const dash = (back: number, ahead: number, color: string, width: number) => {
      p.strokeStyle = color; p.lineWidth = width; p.beginPath(); p.moveTo(b.x - ux * back, b.y - uy * back); p.lineTo(b.x - ux * ahead, b.y - uy * ahead); p.stroke();
    };
    const kind = (b as { kind?: string }).kind;
    if (kind === 'pepper') {
      p.globalAlpha = 0.4; dash(18, 6, EMBER, 1.6); p.globalAlpha = 1;
      dash(8, 0, EMBER, 2.4); dash(3, 0, ACID, 1.4);
    } else if (kind === 'rivet') {
      dash(8, 0, INK, 8.5); dash(8, 0, BONE, 5.5); dash(9, 7, BRASS, 7);
    } else if (kind === 'rocket') {
      p.globalAlpha = 0.25; dash(28, 9, BONE, 5); p.globalAlpha = 0.9; dash(15, 8, EMBER, 4); p.globalAlpha = 1;
      dash(8, 0, INK, 7); dash(8, 2, BRASS, 4.5); dash(2, 0, BONE, 3.5);
    } else {
      dash(7, 0, INK, 6); dash(7, 0, b.pierce ? ACID : BONE, 3.5);
    }
  }

  for (const fx of power.fx) {
    const t = Math.max(0, Math.min(1, (f.time - fx.born) / fx.life));
    p.globalAlpha = 1 - t * 0.7;
    if (fx.kind === 'ring' || fx.kind === 'block') {
      p.strokeStyle = fx.kind === 'ring' ? EMBER : BONE; p.lineWidth = fx.kind === 'ring' ? 5 * (1 - t) + 1 : 2;
      circle(p, fx.x, fx.y, fx.x2 * (0.25 + 0.75 * t)); p.stroke();
    } else if (fx.kind === 'bubble' || fx.kind === 'phoenix' || fx.kind === 'noodles') {
      p.strokeStyle = fx.kind === 'phoenix' ? EMBER : fx.kind === 'noodles' ? ACID : CYAN; p.lineWidth = 3;
      circle(p, fx.x, fx.y, 14 + 26 * t); p.stroke();
    } else if (fx.kind !== 'bell') {
      // Lightning: jagged, and a different jag a few times a second.
      const dx = fx.x2 - fx.x, dy = fx.y2 - fx.y, d = Math.hypot(dx, dy) || 1, steps = Math.max(2, Math.round(d / 14));
      p.beginPath(); p.moveTo(fx.x, fx.y);
      for (let i = 1; i < steps; i++) {
        const off = Math.sin(i * 7.3 + Math.floor(f.time * 24) * 2.1 + fx.x2) * (fx.kind === 'magnet' ? 2 : 7);
        p.lineTo(fx.x + (dx * i) / steps - (dy / d) * off, fx.y + (dy * i) / steps + (dx / d) * off);
      }
      p.lineTo(fx.x2, fx.y2);
      const color = fx.kind === 'magnet' ? ACID : CYAN;
      p.strokeStyle = color; p.lineWidth = fx.kind === 'tesla' ? 4 : 3; p.stroke();
      p.strokeStyle = BONE; p.lineWidth = 1.2; p.stroke();
    }
    p.globalAlpha = 1;
  }

  // The Gecko's dig: grit flying up by the feet.
  if (power.perched) {
    p.fillStyle = BRASS;
    for (let i = 0; i < 6; i++) {
      const t = (f.time * 1.4 + i / 6) % 1;
      circle(p, ship.x + (i % 2 ? 1 : -1) * (10 + t * 14 + i), ship.y + stats.feet - Math.sin(t * Math.PI) * 10, 1.8);
      p.fill();
    }
  }
  p.restore();
}
