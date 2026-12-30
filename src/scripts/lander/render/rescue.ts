// Rescue flight artwork: shelters, home base, the crew waiting on the ground,
// the route strip and the off-screen pointer. Flat inks and hard edges, the
// same way the pads and the lander are drawn.
import { terrainYAt } from '../levels';
import type { Camp, CrewKind, Site, Terrain } from '../types';

const INK = '#091326';
const IVORY = '#FFF0C9';
const POPPY = '#FF7049';
const AMBER = '#FFBE3D';
const MINT = '#74EFBF';
const STEEL = '#8FB0BD';

type Ctx = CanvasRenderingContext2D;
type Point = [number, number];

function poly(c: Ctx, points: Point[], fill: string) {
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
}

function disc(c: Ctx, x: number, y: number, r: number, fill: string) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}

/** Drawn with its feet on 0,0, about 30 units tall, facing right. */
export function drawCrew(c: Ctx, kind: CrewKind, t: number, waving: boolean, walking = false): void {
  const step = walking ? Math.sin(t * 16) * 2.6 : 0;
  const hop = waving ? Math.max(0, Math.sin(t * 5)) * 2.5 : 0;
  c.save();
  c.scale(1.25, 1.25);
  c.translate(0, -hop);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const pet = kind === 'dog' || kind === 'cat';

  if (pet) {
    const coat = kind === 'dog' ? '#D9924E' : '#5B6472';
    const suit = kind === 'dog' ? IVORY : POPPY;
    // tail
    c.strokeStyle = coat;
    c.lineWidth = kind === 'dog' ? 3 : 2.2;
    const wag = Math.sin(t * (kind === 'dog' ? 14 : 3)) * 3;
    c.beginPath();
    c.moveTo(-8, -9);
    c.quadraticCurveTo(-13, -11, -12 + wag * 0.4, -17 + wag * 0.3);
    c.stroke();
    // legs, body
    c.strokeStyle = INK;
    c.lineWidth = 3;
    c.beginPath();
    for (const [x, s] of [[-6, step], [-3, -step], [4, -step], [7, step]]) {
      c.moveTo(x, -5);
      c.lineTo(x + s, -1);
    }
    c.stroke();
    c.fillStyle = INK;
    c.beginPath(); c.roundRect(-10, -14, 20, 11, 5); c.fill();
    c.fillStyle = suit;
    c.beginPath(); c.roundRect(-8.5, -12.5, 17, 8, 4); c.fill();
    // helmet and head
    disc(c, 9, -17, 8.2, INK);
    disc(c, 9, -17, 6.8, '#BFE3E6');
    if (kind === 'dog') {
      disc(c, 9, -16, 4.8, coat);
      poly(c, [[5, -21], [3.4, -14], [6.4, -16]], '#8D5329');
      disc(c, 12.6, -14.7, 2.4, IVORY);
      disc(c, 14.2, -15.2, 1, INK);
    } else {
      disc(c, 9, -15.6, 4.6, coat);
      poly(c, [[5, -17], [5.4, -22.4], [8.6, -19.4]], coat);
      poly(c, [[13, -17], [12.6, -22.4], [9.4, -19.4]], coat);
    }
    disc(c, 9, -17, 0.95, INK);
    disc(c, 12, -17.4, 0.95, INK);
  } else if (kind === 'robot') {
    c.strokeStyle = INK;
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-3, -6); c.lineTo(-3 + step, -1);
    c.moveTo(3, -6); c.lineTo(3 - step, -1);
    c.moveTo(6, -12); c.lineTo(10, waving ? -19 + Math.sin(t * 9) * 2 : -8);
    c.moveTo(-6, -12); c.lineTo(-10, -8);
    c.moveTo(0, -24); c.lineTo(0, -29);
    c.stroke();
    c.fillStyle = INK;
    c.beginPath(); c.roundRect(-7, -15, 14, 11, 3); c.fill();
    c.beginPath(); c.roundRect(-8.5, -25.5, 17, 11.5, 4); c.fill();
    c.fillStyle = MINT;
    c.beginPath(); c.roundRect(-5.5, -13.5, 11, 8, 2); c.fill();
    c.fillStyle = IVORY;
    c.beginPath(); c.roundRect(-7, -24, 14, 8.5, 3); c.fill();
    disc(c, -3, -19.8, 1.5, INK);
    disc(c, 3, -19.8, 1.5, INK);
    disc(c, 0, -29.5, 2, POPPY);
  } else {
    c.strokeStyle = INK;
    c.lineWidth = 5;
    const limbs = () => {
      c.beginPath();
      c.moveTo(-2.6, -8); c.lineTo(-2.8 + step, -2);
      c.moveTo(2.6, -8); c.lineTo(2.8 - step, -2);
      c.moveTo(4.5, -14); c.lineTo(9, waving ? -21 + Math.sin(t * 9) * 2 : -9);
      c.moveTo(-4.5, -14); c.lineTo(-8, -9);
      c.stroke();
    };
    limbs();
    c.fillStyle = INK;
    c.beginPath(); c.roundRect(-6.5, -18, 13, 12.5, 4); c.fill();
    c.strokeStyle = IVORY;
    c.lineWidth = 2.6;
    limbs();
    c.fillStyle = IVORY;
    c.beginPath(); c.roundRect(-5, -16.6, 10, 9.8, 3); c.fill();
    c.fillStyle = POPPY;
    c.fillRect(-2.5, -13.5, 5, 3);
    disc(c, 0, -22, 7, INK);
    disc(c, 0, -22, 5.6, IVORY);
    c.fillStyle = '#23465F';
    c.beginPath(); c.roundRect(-3.2, -25, 7.6, 5.6, 2.6); c.fill();
    c.fillStyle = '#BFE3E6';
    c.fillRect(1.6, -24, 1.6, 1.6);
  }
  c.restore();
}

/** The A-frame shelter beside a camp pad. */
function drawShelter(c: Ctx, x: number, y: number, lit: boolean) {
  c.save();
  c.translate(x, y);
  poly(c, [[-23, 2], [-3, -31], [3, -31], [27, 2]], INK);
  poly(c, [[-19, 0], [0, -28], [7, 0]], POPPY);
  poly(c, [[0, -28], [23, 0], [7, 0]], '#A63E34');
  poly(c, [[-10, 0], [-3, -15], [2, 0]], lit ? '#FFE3A0' : INK);
  c.fillStyle = INK;
  c.fillRect(-0.8, -42, 1.6, 13);
  c.restore();
}

/** Camp furniture plus whoever is still on the ground. */
export function drawCamp(c: Ctx, camp: Camp, shipX: number, t: number): void {
  const home = camp.xStart - 48;
  drawShelter(c, home, camp.y, camp.status === 'waiting');
  if (camp.status === 'waiting') {
    // A searchlight you can steer by from a screen away.
    const beam = c.createLinearGradient(0, camp.y - 43, 0, camp.y - 340);
    beam.addColorStop(0, 'rgba(255,190,61,.3)');
    beam.addColorStop(1, 'rgba(255,190,61,0)');
    c.fillStyle = beam;
    c.globalAlpha = 0.75 + 0.25 * Math.sin(t * 2.5);
    poly(c, [[home - 2, camp.y - 43], [home - 20, camp.y - 340], [home + 20, camp.y - 340], [home + 2, camp.y - 43]], beam as unknown as string);
    c.globalAlpha = 1;
    // Distress lamp
    if (Math.sin(t * 5) > -0.2) {
      const glow = c.createRadialGradient(home, camp.y - 43, 1, home, camp.y - 43, 20);
      glow.addColorStop(0, 'rgba(255,190,61,.85)');
      glow.addColorStop(1, 'rgba(255,190,61,0)');
      c.fillStyle = glow;
      c.fillRect(home - 20, camp.y - 63, 40, 40);
    }
    disc(c, home, camp.y - 43, 2.6, '#FFFFE9');
  }
  if (camp.status !== 'aboard') {
    const from = camp.xStart - 16;
    const x = from + (shipX - from) * camp.board;
    c.save();
    c.translate(x, camp.y - (camp.status === 'boarding' ? 3 : 1));
    c.scale(shipX < from ? -1 : 1, 1);
    drawCrew(c, camp.crew.kind, t, camp.status === 'waiting', camp.status === 'boarding');
    c.restore();
  }
}

/** Home: twin habitat domes behind the pad and a beacon seen from far away. */
export function drawBase(c: Ctx, terrain: Terrain, t: number, reducedMotion: boolean): void {
  const { pad } = terrain;
  const x = pad.baseX + pad.range + (pad.xEnd - pad.xStart) / 2 + 62;
  const y = terrainYAt(terrain.points, Math.min(terrain.width, x)) + 3;
  c.save();
  c.translate(x, y);
  // Beacon beam
  c.save();
  c.translate(-32, -62);
  c.rotate(reducedMotion ? 0 : Math.sin(t * 0.7) * 0.16);
  const beam = c.createLinearGradient(0, 0, 0, -420);
  beam.addColorStop(0, 'rgba(116,239,191,.32)');
  beam.addColorStop(1, 'rgba(116,239,191,0)');
  c.fillStyle = beam;
  c.beginPath();
  c.moveTo(-3, 0); c.lineTo(-34, -420); c.lineTo(34, -420); c.lineTo(3, 0);
  c.fill();
  c.restore();
  c.fillStyle = INK;
  c.fillRect(-34, -60, 4, 62);
  disc(c, -32, -62, 5.5, INK);
  disc(c, -32, -62, 3.8, MINT);

  const dome = (dx: number, r: number, light: string, dark: string) => {
    c.save();
    c.translate(dx, 0);
    c.beginPath(); c.arc(0, 0, r + 2, Math.PI, 0); c.fillStyle = INK; c.fill();
    c.beginPath(); c.arc(0, 0, r, Math.PI, 0); c.fillStyle = light; c.fill();
    c.beginPath(); c.arc(0, 0, r, -Math.PI * 0.42, 0); c.lineTo(r * 0.1, 0); c.fillStyle = dark; c.fill();
    c.fillStyle = INK;
    c.fillRect(-r, -r * 0.3, r * 2, 2);
    for (const wx of [-0.55, -0.12, 0.32]) {
      c.fillStyle = INK;
      c.fillRect(wx * r - 1, -r * 0.66, r * 0.26 + 2, r * 0.28);
      c.fillStyle = '#FFE3A0';
      c.fillRect(wx * r, -r * 0.66 + 1, r * 0.26, r * 0.28 - 2);
    }
    c.restore();
  };
  dome(44, 24, '#D9C49C', '#A5785F');
  dome(0, 34, IVORY, '#C9A27A');
  c.restore();
}

/** After a safe landing at base: everyone aboard hops out and heads for the
 *  domes. `since` is seconds since touchdown. */
export function drawHomecoming(c: Ctx, terrain: Terrain, shipX: number, since: number, t: number): void {
  const { pad } = terrain;
  terrain.camps.filter((camp) => camp.status === 'aboard').forEach((camp, i) => {
    const u = Math.min(1, Math.max(0, (since - 0.12 - i * 0.14) / 0.7));
    if (u <= 0) return;
    const to = pad.xEnd + 6 - i * 19;
    const x = shipX + (to - shipX) * u;
    c.save();
    c.translate(x, pad.y - 1);
    c.scale(u < 1 && to < shipX ? -1 : 1, 1);
    drawCrew(c, camp.crew.kind, t + i * 0.4, u >= 1, u < 1);
    c.restore();
    if (u >= 1) {
      // Glad to be home.
      const rise = (t * 0.9 + i * 0.37) % 1;
      c.save();
      c.translate(x, pad.y - 40 - rise * 22);
      c.globalAlpha = 1 - rise;
      disc(c, -2.4, 0, 2.8, POPPY);
      disc(c, 2.4, 0, 2.8, POPPY);
      poly(c, [[-5, 1], [5, 1], [0, 7]], POPPY);
      c.restore();
    }
  });
}

const reliefBoundsCache = new WeakMap<Terrain, { summit: number; floor: number }>();

/** The start and home flags on the strip, camps as dots, and the ship. */
export function drawRouteStrip(
  c: Ctx, terrain: Terrain, ship: { x: number; y: number }, view: { width: number; top: number }, t: number
): void {
  const w = Math.min(view.width - 28, 520);
  const h = 26;
  const left = (view.width - w) / 2;
  const top = view.top;
  const px = (x: number) => left + (x / terrain.width) * w;
  // Exaggerate the relief: the strip is for reading what is over the next rise.
  let bounds = reliefBoundsCache.get(terrain);
  if (!bounds) {
    let summit = Infinity;
    let floor = -Infinity;
    for (const p of terrain.points) {
      if (p.x > 150 && p.x < terrain.width - 150) {
        if (p.y < summit) summit = p.y;
        if (p.y > floor) floor = p.y;
      }
    }
    bounds = summit === Infinity ? { summit: 0, floor: 120 } : { summit, floor };
    reliefBoundsCache.set(terrain, bounds);
  }
  const { summit, floor } = bounds;
  const py = (y: number) => top + 9 + Math.max(-0.35, (y - summit) / Math.max(120, floor - summit)) * (h - 13);
  c.save();
  c.fillStyle = 'rgba(9,19,38,.72)';
  c.fillRect(left - 6, top - 2, w + 12, h + 6);
  c.beginPath();
  c.moveTo(left, top + h);
  for (const p of terrain.points) c.lineTo(px(p.x), py(p.y));
  c.lineTo(left + w, top + h);
  c.closePath();
  c.fillStyle = '#41677D';
  c.fill();

  const mark = (s: Site, color: string, r: number, pulse = false) => {
    const x = px((s.xStart + s.xEnd) / 2), y = py(s.y) - 3;
    disc(c, x, y, r + 1.5, INK);
    disc(c, x, y, pulse ? r + Math.sin(t * 5) * 0.8 : r, color);
  };
  mark(terrain.start, STEEL, 2);
  for (const camp of terrain.camps) mark(camp, camp.status === 'aboard' ? STEEL : AMBER, camp.status === 'aboard' ? 2 : 3, camp.status === 'waiting');
  mark(terrain.pad, MINT, 3.4);

  const sx = px(ship.x), sy = py(Math.max(0, ship.y)) - 3;
  poly(c, [[sx, sy + 5.5], [sx - 5, sy - 3.5], [sx + 5, sy - 3.5]], INK);
  poly(c, [[sx, sy + 3.5], [sx - 3.4, sy - 2.5], [sx + 3.4, sy - 2.5]], '#FFFFFF');
  c.restore();
}

/** Points along the screen edge at the next stop while it is out of view. */
export function drawWaypoint(
  c: Ctx, label: string, dir: -1 | 1, distance: number, color: string, view: { width: number; y: number }, t = 0
): void {
  const x = (dir > 0 ? view.width - 10 : 10) - dir * (t ? 4 + 4 * Math.sin(t * 5) : 0);
  c.save();
  c.font = '800 16px "Overpass Variable", system-ui, sans-serif';
  c.textBaseline = 'middle';
  c.textAlign = dir > 0 ? 'right' : 'left';
  const text = `${label} ${Math.round(distance / 10)}m`;
  const tw = c.measureText(text).width;
  // A solid tag with an arrow head, in the colour of the pad it points to.
  const back = x - dir * (tw + 40);
  poly(c, [[back, view.y - 18], [x - dir * 16, view.y - 18], [x, view.y], [x - dir * 16, view.y + 18], [back, view.y + 18]], color);
  c.fillStyle = '#101922';
  c.fillText(text, x - dir * 24, view.y + 1);
  c.restore();
}

/** A short card across the top of the picture: what happened, and what to do. */
export function drawNotice(c: Ctx, title: string, detail: string, color: string, view: { width: number; y: number; bottom?: number }): void {
  c.save();
  const max = Math.min(view.width - 28, 340);
  c.font = '600 15px "Overpass Variable", system-ui, sans-serif';
  const lines: string[] = [''];
  for (const word of detail.split(' ')) {
    const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
    if (lines[lines.length - 1] && c.measureText(next).width > max - 28) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  const left = (view.width - max) / 2;
  const top = view.bottom ? view.bottom - 42 - lines.length * 19 : view.y;
  c.fillStyle = 'rgba(16,25,34,.94)';
  c.fillRect(left, top, max, 42 + lines.length * 19);
  c.fillStyle = color;
  c.fillRect(left, top, max, 5);
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.font = '800 22px "Overpass Variable", system-ui, sans-serif';
  c.fillText(title, view.width / 2, top + 31);
  c.fillStyle = '#FFF3DC';
  c.font = '600 15px "Overpass Variable", system-ui, sans-serif';
  lines.forEach((line, i) => c.fillText(line, view.width / 2, top + 52 + i * 19));
  c.restore();
}
