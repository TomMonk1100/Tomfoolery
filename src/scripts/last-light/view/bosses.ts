// The three bosses, and the First Engine. Plain shapes, drawn in world space around (0, 0) at the foe.
import { groundAt } from '../sim/ground';
import { REACH, TALL, WEDGE } from '../sim/foes/lamplighter';
import { FACE, HANDS } from '../sim/foes/lasthour';
import type { Flight, Foe, Pad } from '../sim/types';

const C = { void: '#07040F', ink: '#120A24', violet: '#5B2BA8', brass: '#C98A3A', iron: '#3A3550', bone: '#F2E3C6', ember: '#FF9A1F', magenta: '#FF2E88', acid: '#F6FF3D', gold: '#FFD23F' };
const TAU = Math.PI * 2;
type Pen = CanvasRenderingContext2D;
const disc = (p: Pen, x: number, y: number, r: number, fill: string) => { p.fillStyle = fill; p.beginPath(); p.arc(x, y, r, 0, TAU); p.fill(); };
const ring = (p: Pen, x: number, y: number, r: number, color: string, width: number) => { p.strokeStyle = color; p.lineWidth = width; p.beginPath(); p.arc(x, y, r, 0, TAU); p.stroke(); };
function shape(p: Pen, fill: string, stroke: string, width: number, ...xy: number[]) {
  p.beginPath(); p.moveTo(xy[0], xy[1]);
  for (let i = 2; i < xy.length; i += 2) p.lineTo(xy[i], xy[i + 1]);
  p.closePath(); p.fillStyle = fill; p.fill(); p.strokeStyle = stroke; p.lineWidth = width; p.stroke();
}
const line = (p: Pen, color: string, width: number, x1: number, y1: number, x2: number, y2: number) => { p.strokeStyle = color; p.lineWidth = width; p.beginPath(); p.moveTo(x1, y1); p.lineTo(x2, y2); p.stroke(); };

function lamplighter(p: Pen, foe: Foe, t: number, white: boolean) {
  const ink = white ? C.bone : C.ink, edge = white ? C.bone : C.magenta, blind = foe.mode === 'blind', walk = Math.sin(t * 3) * (blind || foe.vx === 0 ? 0 : 1);
  if (foe.mode === 'tell' && foe.b === 0 || foe.mode === 'swing') {
    const on = foe.mode === 'swing';
    p.globalAlpha = on ? 0.75 : 0.14 + 0.16 * Math.min(1, foe.t); p.fillStyle = C.magenta;
    p.beginPath(); p.moveTo(0, 0); p.arc(0, 0, REACH, foe.a! - WEDGE, foe.a! + WEDGE); p.closePath(); p.fill();
    p.globalAlpha = 1; p.strokeStyle = C.magenta; p.lineWidth = 2; p.setLineDash(on ? [] : [8, 7]); p.stroke(); p.setLineDash([]);
  }
  if (foe.mode === 'tell' && foe.b !== 0) ring(p, 0, 0, 34 + 10 * Math.sin(t * 16), C.magenta, 3);
  // Long legs, a long coat, a tall hat.
  line(p, edge, 4, -12, 110, -18 + walk * 16, TALL); line(p, edge, 4, 12, 110, 18 - walk * 16, TALL);
  shape(p, ink, edge, 2, -14, 14, 14, 14, 34, 128, 12, 118, 0, 132, -12, 118, -34, 128);
  for (let i = 0; i < 4; i++) disc(p, 0, 34 + i * 20, 2.4, edge);
  const pole = foe.mode === 'swing' ? foe.a! - WEDGE + (foe.t / 0.3) * WEDGE * 2 : foe.mode === 'tell' && foe.b === 0 ? foe.a! - WEDGE : blind ? 1.2 : -0.9 + Math.sin(t) * 0.08;
  const px = Math.cos(pole), py = Math.sin(pole);
  line(p, C.brass, 5, -px * 50, 20 - py * 50, px * 150, py * 150);
  p.save(); p.translate(px * 160, py * 160); p.rotate(pole + Math.PI / 2); shape(p, ink, edge, 2, 0, -22, 13, 12, -13, 12); p.restore();
  disc(p, 0, 0, 20, ink); ring(p, 0, 0, 20, edge, 2);
  shape(p, ink, edge, 2, -26, -14, 26, -14, 26, -19, 16, -19, 14, -52, -14, -52, -16, -19, -26, -19);
  if (blind) { for (const s of [-1, 1]) { line(p, C.gold, 2.6, s * 8 - 4, -4, s * 8 + 4, 4); line(p, C.gold, 2.6, s * 8 + 4, -4, s * 8 - 4, 4); } for (let i = 0; i < 5; i++) { const a = t * 3 + (i * TAU) / 5; disc(p, Math.cos(a) * 34, -24 + Math.sin(a) * 9, 3, C.gold); } }
  else { disc(p, -8, 0, 3.4, edge); disc(p, 8, 0, 3.4, edge); }
}

function undertow(p: Pen, foe: Foe, t: number, white: boolean) {
  const ink = white ? C.bone : C.ink, edge = white ? C.bone : C.magenta, a = foe.mode === 'tell' ? foe.a! : Math.atan2(foe.vy, foe.vx), jaw = foe.mode === 'tell' ? 0.25 + foe.t * 0.5 : foe.mode === 'charge' ? 0.75 : 0.2 + Math.sin(t * 2) * 0.08;
  p.rotate(a);
  if (foe.mode === 'tell') { p.setLineDash([12, 9]); p.lineDashOffset = -t * 60; line(p, C.magenta, 2.2, 30, 0, 430, 0); p.setLineDash([]); p.lineDashOffset = 0; }
  for (const s of [-1, 1]) {
    p.save(); p.rotate(s * jaw); shape(p, ink, edge, 2.2, -20, 0, -12, s * 20, 14, s * 17, 42, s * 3, 20, 0);
    for (let i = 0; i < 4; i++) shape(p, C.bone, ink, 0.6, 14 + i * 6, s * 2, 20 + i * 6, s * 2, 17 + i * 6, -s * 5);
    p.restore();
    shape(p, ink, edge, 1.6, -14, s * 16, -34, s * (34 + Math.sin(t * 4) * 4), -26, s * 12);
  }
  disc(p, 2, -11, 4.6, edge); disc(p, 2, -11, 1.8, C.void);
}
function coil(p: Pen, foe: Foe, t: number, white: boolean) {
  const ink = white ? C.bone : C.ink, edge = white ? C.bone : C.magenta, r = 17 - foe.n! * 0.75;
  p.rotate(Math.atan2(foe.vy, foe.vx || 1));
  shape(p, ink, edge, 1.5, -6, -r, 6, -r, 0, -r - 10 - Math.sin(t * 4 + foe.n!) * 3);
  disc(p, 0, 0, r, ink); ring(p, 0, 0, r, edge, 2); ring(p, 0, 0, r * 0.55, white ? C.bone : C.violet, 2);
}
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
function lasthour(p: Pen, foe: Foe, t: number, white: boolean) {
  const ink = white ? C.bone : C.ink, edge = white ? C.bone : C.magenta, warn = foe.mode === 'tell';
  p.globalAlpha = 0.5; ring(p, 0, 0, HANDS[0], C.violet, 1); ring(p, 0, 0, HANDS[1], C.violet, 1); p.globalAlpha = 1;
  if (warn) ring(p, 0, 0, FACE + 10 + ((foe.t * 3) % 1) * 46, C.magenta, 4 * (1 - ((foe.t * 3) % 1)));
  disc(p, 0, 0, FACE, ink); ring(p, 0, 0, FACE, edge, 5); ring(p, 0, 0, FACE - 24, C.violet, 1.5);
  for (const [i, a] of [foe.a!, foe.b!].entries()) {
    p.save(); p.rotate(a); p.globalAlpha = foe.mode === 'wake' ? 0.3 : 1;
    shape(p, i ? C.violet : edge, edge, 2, -7, 16, 0, -HANDS[i], 7, 16); p.globalAlpha = 1; p.restore();
  }
  // It is looking at you.
  disc(p, 0, 0, 24, C.void); ring(p, 0, 0, 24, edge, 2); disc(p, Math.sin(t * 0.7) * 6, 2, warn ? 13 : 9, edge); disc(p, Math.sin(t * 0.7) * 6, 2, 4, C.void);
}
function numeral(p: Pen, foe: Foe, _t: number, white: boolean) {
  disc(p, 0, 0, 14, white ? C.bone : C.void); ring(p, 0, 0, 14, C.magenta, 2);
  p.fillStyle = white ? C.ink : C.bone; p.font = '800 11px Overpass, system-ui, sans-serif'; p.textAlign = 'center'; p.textBaseline = 'middle'; p.fillText(ROMAN[foe.n!], 0, 1);
}
export const BOSS_SHAPES: Record<string, (p: Pen, foe: Foe, time: number, white: boolean) => void> = { lamplighter, undertow, coil, lasthour, numeral };

/** The First Engine: older than light, and cold. `lit` seconds after the Ember goes in, it isn't. */
export function drawEngine(p: Pen, f: Flight, pad: Pad, lit: number) {
  const x = pad.x, y = pad.y, t = f.time + lit, warm = Math.min(1, lit / 2.5);
  const glow = (a: number) => (warm ? `rgba(255,190,90,${a * warm})` : 'rgba(91,43,168,0.16)');
  for (let i = 5; i > 0; i--) disc(p, x, y - 150, 70 + i * 32 * (1 + warm), glow(0.14));
  // Three great rings, one in another, and the cradle they hang over.
  for (const [i, r] of [150, 112, 74].entries()) {
    p.save(); p.translate(x, y - 150); p.rotate((i % 2 ? -1 : 1) * (0.5 + t * (0.05 + warm * 1.6)) + i);
    ring(p, 0, 0, r, C.ink, 15); ring(p, 0, 0, r, warm ? C.brass : C.iron, 10);
    for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; disc(p, Math.cos(a) * r, Math.sin(a) * r, 3.4, warm > k / 12 ? C.acid : C.ink); }
    p.restore();
  }
  const r = pad.half;
  p.fillStyle = C.ink; p.strokeStyle = C.brass; p.lineWidth = 3;
  p.beginPath(); p.moveTo(x - r - 30, groundAt(f.ground, x - r - 30) + 6); p.lineTo(x - r - 8, y - 54); p.lineTo(x - r, y); p.lineTo(x + r, y); p.lineTo(x + r + 8, y - 54); p.lineTo(x + r + 30, groundAt(f.ground, x + r + 30) + 6); p.stroke();
  for (const s of [-1, 1]) disc(p, x + s * (r + 8), y - 58, 6, C.ember);
}
