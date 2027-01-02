// The ship in the flat picture, drawn from what it carries: every gun is mounted where you can see it, and every card lights a cell on the hull.
import { CARD, type Family } from '../sim/cards';
import type { Flight } from '../sim/types';

const C = { void: '#07040F', ink: '#120A24', brass: '#C98A3A', copper: '#9A4B2C', iron: '#4A4468', bone: '#F2E3C6', ember: '#FF9A1F', cyan: '#27F5E6', acid: '#F6FF3D' };
export const HUE: Record<Family, string> = { ember: '#FF9A1F', volt: '#27F5E6', clock: '#B99BFF', hollow: '#FF5BA5', home: '#8CF0A0', flight: '#F4E7C9' };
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

/** Each hull from the side, nose to the right, and where its glass is. */
const HULLS: Record<string, { skin: string; trim: string; hull: number[]; fin: number[]; glass: [number, number, number]; pod: number }> = {
  ninth: { skin: '#E9DDC6', trim: '#D9483F', hull: [-22, -5, -16, -9, 0, -10, 12, -7, 22, 0, 26, 4, 18, 8, 0, 9, -16, 7, -22, 4], fin: [-22, -5, -11, -9, -18, -19, -23, -19], glass: [9, -6, 8], pod: 6 },
  matchstick: { skin: '#E4483F', trim: '#F2E3C6', hull: [-22, -4, -14, -6, 0, -6, 15, -3, 33, 2, 15, 4, 0, 6, -22, 4], fin: [-23, -3, -10, -5, -20, -19, -26, -20], glass: [6, -4, 7], pod: 5 },
  guard: { skin: '#6E6796', trim: '#C98A3A', hull: [-24, -9, -19, -13, 6, -13, 17, -8, 26, 1, 24, 8, 8, 11, -19, 11, -24, 8], fin: [-24, -10, -16, -12, -21, -25, -26, -25], glass: [14, -8, 7], pod: 8 },
  ferry: { skin: '#D9A03A', trim: '#8A3A50', hull: [-30, -6, -25, -11, 12, -11, 24, -6, 32, 2, 24, 7, 12, 9, -25, 9, -30, 5], fin: [-30, -6, -20, -10, -26, -20, -31, -20], glass: [20, -5, 7], pod: 7 },
};
const sideOf = (frame: string) => HULLS[frame] ?? HULLS.ninth;
/** Which way it faces: the way it last went. */
const facing = new WeakMap<Flight, number>();
export function facingOf(f: Flight): number {
  if (Math.abs(f.ship.vx) > 24) facing.set(f, Math.sign(f.ship.vx));
  return facing.get(f) ?? 1;
}

/** The hull's outline, for the dash's afterimages. */
export function silhouette(p: Pen, color: string, f: Flight) {
  const q = sideOf(f.gear.frame);
  p.save(); p.scale(facingOf(f), 1);
  path(p, color, null, 0, ...q.hull); path(p, color, null, 0, ...q.fin); disc(p, q.glass[0], q.glass[1], q.glass[2], color);
  p.restore();
}

function body(p: Pen, frame: string, landed: boolean, t: number) {
  const q = sideOf(frame), [gx, gy, gr] = q.glass;
  for (const x of [-12, 11]) { const d = landed ? 21 : 14; path(p, null, C.iron, 2.6, x, 6, x + Math.sign(x) * 3, d); path(p, null, C.bone, 2.6, x - 2, d, x + Math.sign(x) * 3 + 4, d); }
  path(p, C.copper, C.ink, 1.2, q.hull[0], -4, q.hull[0] - 6, -6, q.hull[0] - 6, 6, q.hull[0], 4);
  path(p, q.trim, C.ink, 1.2, ...q.fin);
  disc(p, gx, gy, gr + 1, C.ink); disc(p, gx, gy, gr, '#3E6E8E');
  // Theo, up front.
  disc(p, gx, gy - 1, 4.6, C.ink); for (const s of [-1, 1]) { path(p, C.ink, null, 0, gx + s * 4, gy - 3, gx + s * 3.4, gy - 8, gx + s * 1, gy - 5); disc(p, gx + s * 1.8, gy - 1.4, 1, C.acid); }
  path(p, q.skin, C.ink, 1.4, ...q.hull);
  path(p, null, q.trim, 3, -6, -8, -6, 7);
  if (frame === 'ferry') for (let i = 0; i < 5; i++) box(p, -23 + i * 7, -6, 5, 5, 1, C.ember);
  if (frame === 'guard') { disc(p, 0, -1, 7, C.ink); disc(p, 0, -1, 5.6, C.bone); path(p, null, C.ink, 1.2, 0, -1, 2, -4); }
  box(p, -13 - q.pod / 2, -2, q.pod + 3, 12, 3, C.iron); path(p, C.copper, C.ink, 1, -14 - q.pod / 2, 10, -9 + q.pod / 2, 10, -8 + q.pod / 2, 14, -15 - q.pod / 2, 14);
  disc(p, q.hull[0] - 6, 0, 2.4 + 0.3 * Math.sin(t * 20), C.ember);
}

/** Upright, centred on (0, 0). `aim` is where the nearest Hush is, in the ship's own frame, or null. */
export function drawHull(p: Pen, f: Flight, aim: number | null, still = false) {
  const { cards } = f, frame = f.gear.frame, t = still ? 0 : f.time, held = Object.keys(cards).filter((id) => CARD[id]);
  const has = (id: string) => cards[id] ?? 0;
  const barrel = (x: number, y: number, long: number, color: string, tip: string, width = 3) => {
    p.save(); p.translate(x, y); p.rotate(aim ?? (facingOf(f) > 0 ? 0 : Math.PI));
    path(p, null, C.ink, width + 2.4, 0, 0, long, 0); path(p, null, color, width, 0, 0, long - 1, 0); disc(p, long, 0, width * 0.55, tip);
    p.restore(); disc(p, x, y, width * 1.15, C.ink); disc(p, x, y, width * 0.65, color);
  };
  const way = facingOf(f), q = sideOf(frame);
  p.save(); p.scale(way, 1);
  if (has('glider')) path(p, '#E9DDC6', C.ink, 1.2, 4, -8, -8, -22 - 3 * has('glider'), -14, -22 - 3 * has('glider'), -10, -8);
  if (has('train')) { path(p, null, C.iron, 2, -4, -8, -4, -18); path(p, C.bone, C.ink, 1, -9, -21, 1, -17, -4, -14); }
  if (has('lash')) { path(p, null, C.iron, 2.4, -14, -8, -14, -22); for (let i = 0; i < has('lash') + 1; i++) { p.strokeStyle = HUE.volt; p.lineWidth = 1.6; p.beginPath(); p.ellipse(-14, -14 - i * 3, 4.5, 1.6, 0, 0, TAU); p.stroke(); } disc(p, -14, -25, 2.6 + Math.sin(t * 30) * 0.5, HUE.volt); }
  body(p, frame, f.ship.landed !== null, t);
  // A lit cell for every level held, in its family's colour.
  let i = 0;
  for (const id of held) if (id !== 'pilot') for (let n = 0; n < cards[id] && i < 36; n++, i++) { p.fillStyle = HUE[CARD[id].family]; p.fillRect(-3 + (i % 9) * 2.1, 1 + Math.floor(i / 9) * 2, 1.6, 1.5); }
  if (has('swallow')) { disc(p, -6, -18, 4.5, C.ink); p.strokeStyle = HUE.hollow; p.lineWidth = 1.6; p.beginPath(); p.ellipse(-6, -18, 6.5, 2.4, t * 2, 0, TAU); p.stroke(); }
  p.restore();
  if (has('sunspitter')) barrel(-5 * way, -12, 9 + 2 * has('sunspitter'), C.copper, HUE.ember, 5);
  if (has('pilot')) barrel((q.glass[0] + 4) * way, 9, 10 + 2 * has('pilot'), C.brass, C.bone);
  if (has('windows')) for (const x of [2, -9]) barrel(x * way, 8, 8, C.iron, HUE.home, 2);
}
