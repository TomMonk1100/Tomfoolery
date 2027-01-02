// The ship, drawn from what it carries: every gun is bolted on where you can see it, and every card adds a light.
import { CARD, type Family } from '../sim/cards';
import { riders } from '../sim/powers';
import type { Flight } from '../sim/types';

const C = { void: '#07040F', ink: '#120A24', brass: '#C98A3A', copper: '#9A4B2C', iron: '#4A4468', bone: '#F2E3C6', ember: '#FF9A1F', cyan: '#27F5E6', acid: '#F6FF3D' };
export const HUE: Record<Family, string> = { ember: '#FF9A1F', volt: '#27F5E6', clock: '#B99BFF', hollow: '#FF5BA5', home: '#8CF0A0' };
const TAU = Math.PI * 2;
type Pen = CanvasRenderingContext2D;
const disc = (p: Pen, x: number, y: number, r: number, fill: string) => { p.fillStyle = fill; p.beginPath(); p.arc(x, y, r, 0, TAU); p.fill(); };
const box = (p: Pen, x: number, y: number, w: number, h: number, r: number, fill: string, edge = C.ink) => { p.fillStyle = fill; p.beginPath(); p.roundRect(x, y, w, h, r); p.fill(); p.strokeStyle = edge; p.lineWidth = 1.4; p.stroke(); };
function path(p: Pen, fill: string | null, stroke: string | null, width: number, ...xy: number[]) {
  p.beginPath(); p.moveTo(xy[0], xy[1]);
  for (let i = 2; i < xy.length; i += 2) p.lineTo(xy[i], xy[i + 1]);
  if (fill) { p.closePath(); p.fillStyle = fill; p.fill(); }
  if (stroke) { p.strokeStyle = stroke; p.lineWidth = width; p.stroke(); }
}

/** The hull's outline, for the dash's afterimages. */
export function silhouette(p: Pen, color: string) {
  p.fillStyle = color;
  p.beginPath(); p.ellipse(0, -2, 15, 16, 0, 0, TAU); p.fill();
  path(p, null, color, 4, -8, 10, -14, 21); path(p, null, color, 4, 8, 10, 14, 21);
}

function body(p: Pen, frame: string, glow: string) {
  const narrow = frame === 'matchstick', wide = frame === 'grandpa', bus = frame === 'bus';
  const w = narrow ? 10 : wide ? 18 : bus ? 20 : 15;
  // Legs and feet, then the bell.
  for (const s of [-1, 1]) { path(p, null, C.iron, 3, s * w * 0.55, 8, s * (w + 1), 20); path(p, null, C.bone, 2.6, s * (w - 3), 21, s * (w + 4), 21); }
  path(p, C.copper, C.ink, 1.2, -5, 11, 5, 11, 8, 19, -8, 19);
  if (bus) {
    box(p, -20, -12, 40, 24, 6, C.brass); box(p, -20, -12, 40, 7, 4, C.copper);
    for (let i = 0; i < 4; i++) box(p, -17 + i * 9, -3, 7, 7, 1.5, glow);
  } else if (wide) {
    box(p, -14, -20, 28, 32, 4, C.copper); path(p, C.brass, C.ink, 1.3, -17, -19, 0, -29, 17, -19);
    disc(p, 0, -8, 9, C.ink); disc(p, 0, -8, 7.5, C.bone);
  } else if (narrow) {
    path(p, C.bone, C.ink, 1.3, 0, -24, 8, -8, 8, 12, -8, 12, -8, -8); path(p, C.copper, C.ink, 1.2, 0, -24, 6, -12, -6, -12);
    disc(p, 0, -2, 4.6, C.ink); disc(p, 0, -2, 3.4, glow);
  } else {
    // A kettle: round, with a lid, a handle and a spout.
    p.strokeStyle = C.iron; p.lineWidth = 3; p.beginPath(); p.arc(0, -10, 11, Math.PI * 1.1, Math.PI * 1.9); p.stroke();
    path(p, C.copper, C.ink, 1.2, 12, -4, 21, -12, 23, -9, 14, 5);
    p.fillStyle = C.brass; p.strokeStyle = C.ink; p.lineWidth = 1.4; p.beginPath(); p.ellipse(0, 1, 15, 13, 0, 0, TAU); p.fill(); p.stroke();
    path(p, C.copper, C.ink, 1, -9, -9, -5, -13, 5, -13, 9, -9); disc(p, 0, -14.5, 2, C.bone);
    disc(p, 0, 1, 7, C.ink); disc(p, 0, 1, 5.6, glow);
  }
  disc(p, 0, wide ? -8 : bus ? 0.5 : narrow ? -2 : 1, 2, C.acid); // the Ember
}

/** Upright, centred on (0, 0). `aim` is where the nearest Hush is, in the ship's own frame, or null. */
export function drawHull(p: Pen, f: Flight, aim: number | null, still = false) {
  const { cards } = f, frame = f.gear.frame, t = still ? 0 : f.time, held = Object.keys(cards).filter((id) => CARD[id]);
  const has = (id: string) => cards[id] ?? 0;
  const barrel = (x: number, y: number, long: number, color: string, tip: string, width = 3) => {
    p.save(); p.translate(x, y); p.rotate(aim ?? -Math.PI / 2);
    path(p, null, C.ink, width + 2.4, 0, 0, long, 0); path(p, null, color, width, 0, 0, long - 1, 0); disc(p, long, 0, width * 0.55, tip);
    p.restore(); disc(p, x, y, width * 1.15, C.ink); disc(p, x, y, width * 0.65, color);
  };
  // Behind the hull: what sticks out.
  if (has('train')) { path(p, null, C.iron, 2, -14, -4, -19, -22); disc(p, -19, -24, 4, C.ink); disc(p, -19, -24, 2.8, HUE.clock); }
  if (has('lash')) { path(p, null, C.iron, 2.4, 0, -12, 0, -27); for (let i = 0; i < has('lash') + 1; i++) { p.strokeStyle = HUE.volt; p.lineWidth = 1.6; p.beginPath(); p.ellipse(0, -19 - i * 3, 4.5, 1.6, 0, 0, TAU); p.stroke(); } disc(p, 0, -29, 2.6 + Math.sin(t * 30) * 0.5, HUE.volt); }
  body(p, frame, C.ember);
  if (has('swallow')) { disc(p, 15, -13, 5.5, C.ink); p.strokeStyle = HUE.hollow; p.lineWidth = 1.6; p.beginPath(); p.ellipse(15, -13, 7.5, 2.6, t * 2, 0, TAU); p.stroke(); }
  if (has('sunspitter')) barrel(-13, -9, 9 + 2 * has('sunspitter'), C.copper, HUE.ember, 5);
  if (has('pilot')) barrel(frame === 'matchstick' ? 8 : 0, frame === 'grandpa' ? -28 : -14, 10 + 2 * has('pilot'), C.brass, C.bone);
  if (has('windows')) {
    // Faces at the windows, as many as are aboard.
    const n = Math.min(5, riders(f) + 1);
    for (let i = 0; i < n; i++) { const a = Math.PI * (0.15 + (0.7 * (i + 0.5)) / n), x = -Math.cos(a) * 17, y = 7 - Math.sin(a) * 4; disc(p, x, y, 3.8, C.ink); disc(p, x, y, 2.8, C.bone); disc(p, x - 0.9, y - 0.3, 0.7, C.ink); disc(p, x + 0.9, y - 0.3, 0.7, C.ink); }
  }
  // A light on the hull for every other level held, in its family's colour, chasing round.
  let i = 0;
  for (const id of held) for (let n = 0; n < cards[id]; n++) {
    if (id === 'pilot') continue;
    const a = Math.PI * 1.25 + i * 0.36, r = 18 + Math.floor(i / 17) * 3.4;
    p.globalAlpha = 0.65 + 0.35 * Math.sin(t * 5 - i);
    disc(p, Math.cos(a) * r, 1 + Math.sin(a) * r * 0.82, 1.5, HUE[CARD[id].family]);
    i++;
  }
  p.globalAlpha = 1;
}
