// Captain Theo's ship, built from what it carries: every gun is mounted where you can see it, and every card changes the hull.
// Built nose to +x. It turns round through the camera, so the cockpit is always what you see.
import * as T from 'three';
import { Build } from './kit.js';
import { INK, beamMaterial, inkMaterial } from './look.js';
import { theoBody, theoEyes, theoHead, theoTail } from './people.js';
import { model } from './places.js';
import { HUE } from '../ship';
import { CARD } from '../../sim/cards';

/** A touch bigger than what can be hit, which is how it should feel. */
const SIZE = 1.16;
const PI = Math.PI, TAU = PI * 2, GHOSTS = [INK.magenta, '#A03BFF', '#3F6BFF', INK.cyan, INK.cyan];
const IVORY = '#AFA292', BELLY = '#4A3A74', STEEL = '#6E6796', DARK = '#2A2348', RED = '#C93A38', TEAL = '#2E8C96', OCHRE = '#B87A26';
/** How far round the ship stands from a flat side view, so that it has depth. */
const SHOW = 0.42;
/** Where things go on each ship. `pod` is a lift engine, `tail` the drive, `led` the strip of lit cells along the side. */
const SPOTS = {
  ninth: { seat: [0.72, 0.62, 0], dome: 0.86, face: 0.83, gun: [1.25, -0.72, 0.5], back: [-0.75, 1.22, 0], side: [0.1, -0.5, 1.15], pod: [-0.75, -0.05, 1.32], big: 1, tail: [-2.15, 0.12], led: [-1.75, 0.18, 1.02], hip: [0.95, -0.55], sit: 1.55, sitX: -0.55 },
  matchstick: { seat: [0.5, 0.42, 0], dome: 0.74, face: 0.72, gun: [1.5, -0.5, 0.4], back: [-0.9, 0.95, 0], side: [0.1, -0.4, 0.9], pod: [-0.9, -0.05, 1.1], big: 0.8, tail: [-2.3, 0.05], led: [-1.9, 0.1, 0.74], hip: [0.9, -0.4], sit: 1.2, sitX: -0.7 },
  guard: { seat: [1.35, 0.78, 0], dome: 0.84, face: 0.81, gun: [1.5, -1.05, 0.7], back: [-0.6, 1.66, 0], side: [0.3, -0.7, 1.45], pod: [-0.9, -0.05, 1.72], big: 1.28, tail: [-2.5, 0.1], led: [-2, 0.66, 1.32], hip: [1.05, -0.95], sit: 1.9, sitX: -0.5 },
  ferry: { seat: [2.05, 0.5, 0], dome: 0.84, face: 0.81, gun: [1.8, -0.9, 0.5], back: [-1.2, 1.4, 0], side: [0.5, -0.7, 1.25], pod: [-1.35, -0.3, 1.45], big: 1.1, tail: [-3, 0.1], led: [-2.3, -0.34, 1.16], hip: [1.35, -0.75], sit: 1.7, sitX: -0.7 },
};

const HULLS = {
  /** A working tug, patched more than once. Nothing on it is there for show. */
  ninth(b) {
    b.loft([[-2.1, 0.12, 0.5, 0.5, 0.42], [-1.55, 0.1, 0.88, 0.92, 0.72], [-0.2, 0.05, 1, 1.02, 0.86], [0.9, -0.02, 0.92, 0.8, 0.8], [1.9, -0.14, 0.62, 0.44, 0.52], [2.6, -0.24, 0.24, 0.16, 0.2]], { color: IVORY, belly: BELLY, sides: 14, round: 2.7 });
    b.box(0.24, 1.98, 2.06, { at: [-0.95, 0.08, 0], color: RED, bevel: 0.3 }).box(0.1, 1.94, 2.02, { at: [-0.68, 0.08, 0], color: INK.brass });
    // Patches: a teal plate that was another ship's, and one that was a sign.
    b.box(0.62, 0.5, 0.08, { at: [0.28, -0.14, 0.99], turn: [0.08, 0, 0.07], color: TEAL }).box(0.44, 0.34, 0.08, { at: [-0.25, 0.6, 0.86], turn: [-0.7, 0, -0.1], color: STEEL }); for (const [x, y] of [[0.03, 0.06], [0.53, 0.1], [0.05, -0.33], [0.55, -0.3]]) b.ball(0.05, { at: [x, y, 1.04], color: INK.bone, sides: 6, rings: 4 });
    b.plate([[-2.1, 0.5], [-1.1, 0.85], [-1.75, 1.85], [-2.25, 1.85]], 0.14, { color: IVORY }).plate([[-2.06, 1.45], [-1.5, 1.45], [-1.75, 1.85], [-2.25, 1.85]], 0.18, { color: RED });
    b.coin(0.13, 0.1, { at: [2.3, -0.2, 0.34], turn: [0, 0.9, 0], color: '#FFF0C0', glow: 1, sides: 10 });
  },
  /** All engine and not much sense. */
  matchstick(b) {
    b.loft([[-2.2, 0.05, 0.42, 0.42, 0.4], [-1.5, 0.04, 0.66, 0.62, 0.56], [0, 0.02, 0.64, 0.58, 0.56], [1.4, -0.06, 0.42, 0.34, 0.38], [3.3, -0.2, 0.07, 0.05, 0.06]], { color: '#C93A38', belly: '#3E1F58', sides: 10, round: 2.1 });
    b.loft([[1.5, -0.06, 0.45, 0.36, 0.4], [1.72, -0.08, 0.41, 0.32, 0.36]], { color: INK.bone, sides: 10 }).loft([[-1.3, 0.04, 0.69, 0.65, 0.6], [-1.1, 0.04, 0.69, 0.65, 0.6]], { color: INK.bone, sides: 10 });
    b.plate([[-2.3, 0.3], [-1, 0.45], [-2, 1.9], [-2.6, 2]], 0.12, { color: '#C93A38' }).plate([[-2.46, 1.5], [-1.76, 1.55], [-2, 1.9], [-2.6, 2]], 0.15, { color: INK.bone });
    for (const s of [-1, 1]) b.plate([[0.9, 0.5], [-1.5, 1.9], [-2.1, 1.9], [-1.5, 0.5]], 0.1, { at: [0, -0.1, 0], turn: [s * 1.45, 0, 0], color: s > 0 ? '#C93A38' : '#8E2C4A' });
  },
  /** It guarded something once. Plates on plates, and the old watch's clock on the side. */
  guard(b) {
    b.loft([[-2.4, 0.1, 0.9, 0.9, 0.8], [-1.9, 0.1, 1.26, 1.3, 1.08], [0.6, 0.05, 1.3, 1.3, 1.12], [1.7, -0.1, 1, 0.84, 0.94], [2.6, -0.3, 0.6, 0.34, 0.56]], { color: STEEL, belly: DARK, sides: 12, round: 4.5 });
    b.box(1.5, 1.5, 0.2, { at: [-0.3, 0.1, 1.34], color: INK.brass }).box(0.9, 1.1, 0.18, { at: [1.15, -0.1, 1.2], turn: [0, 0.3, 0], color: '#8C84B4' }).box(2.2, 0.22, 2.1, { at: [-0.9, 1.4, 0], color: INK.brass }).box(1.2, 0.6, 1.3, { at: [-1.5, 1.6, 0], color: STEEL });
    b.coin(0.56, 0.12, { at: [-0.3, 0.1, 1.44], color: '#D9C8A8', sides: 22 }).ring(0.58, 0.07, { at: [-0.3, 0.1, 1.5], color: INK.copper, sides: 22 }).box(0.06, 0.4, 0.05, { at: [-0.24, 0.26, 1.53], turn: [0, 0, -0.4], color: INK.ink }).box(0.06, 0.3, 0.05, { at: [-0.4, 0.14, 1.53], turn: [0, 0, 1.2], color: INK.ink });
    for (const z of [-0.5, 0.5]) b.plate([[-2.4, 1], [-1.6, 1.2], [-2.1, 2.5], [-2.6, 2.5]], 0.16, { at: [0, 0, z], color: '#8C84B4' });
    b.coin(0.15, 0.1, { at: [2.5, -0.35, 0.5], turn: [0, 0.7, 0], color: '#FFF0C0', glow: 1, sides: 10 });
  },
  /** Last crossing, everyone aboard. */
  ferry(b) {
    b.loft([[-3, 0.1, 0.66, 0.66, 0.56], [-2.5, 0.08, 1.06, 1.1, 0.86], [1.2, 0.04, 1.1, 1.14, 0.92], [2.4, -0.1, 0.86, 0.66, 0.78], [3.2, -0.26, 0.4, 0.22, 0.34]], { color: OCHRE, belly: BELLY, sides: 14, round: 3.4 });
    b.box(4, 0.24, 2.26, { at: [-0.7, -0.1, 0], color: IVORY });
    for (let i = 0; i < 5; i++) b.box(0.5, 0.44, 0.1, { at: [-2.1 + i * 0.72, 0.38, 1.08], color: DARK }).box(0.38, 0.32, 0.1, { at: [-2.1 + i * 0.72, 0.38, 1.12], color: '#FFC36B', glow: 0.5 });
    b.box(1.9, 0.32, 1.3, { at: [-1.2, 1.2, 0], color: '#8A3A50' }).plate([[-3, 0.6], [-2, 1], [-2.6, 2], [-3.1, 2]], 0.16, { color: '#8A3A50' }).coin(0.14, 0.1, { at: [2.95, -0.25, 0.46], turn: [0, 0.8, 0], color: '#FFF0C0', glow: 1, sides: 10 });
  },
};
/** A lift engine, hung on its own axle: intake on top, nozzle below. `hot` is Afterburner. */
function pod(b, k, hot) {
  const long = hot ? 0.5 + hot * 0.12 : 0.34;
  b.cyl(0.42 * k, 0.46 * k, 1.05 * k, { color: STEEL, sides: 14 }).ring(0.43 * k, 0.09 * k, { at: [0, 0.54 * k, 0], turn: [PI / 2, 0, 0], color: INK.brass, sides: 18 }).cyl(0.34 * k, 0.34 * k, 0.1, { at: [0, 0.52 * k, 0], color: INK.ink, sides: 14 }).cyl(0.48 * k, 0.48 * k, 0.16 * k, { at: [0, -0.1 * k, 0], color: RED, sides: 14 });
  b.cyl(0.36 * k, 0.5 * k, long, { at: [0, -0.5 * k - long / 2, 0], color: INK.copper, sides: 14 }).ring(0.49 * k, 0.05, { at: [0, -0.5 * k - long, 0], turn: [PI / 2, 0, 0], color: INK.ember, glow: hot ? 1 : 0.7, sides: 18 });
  return -0.5 * k - long;
}
/** Long gun along +x, turning on its own middle. */
function barrel(level, kind) {
  const b = new Build(), long = 1 + 0.22 * level;
  if (kind === 'sun') b.cyl(0.24, 0.34, long, { at: [long / 2, 0, 0], turn: [0, 0, -PI / 2], color: INK.copper, sides: 12 }).ring(0.28, 0.08, { at: [long, 0, 0], turn: [0, PI / 2, 0], color: INK.ember, glow: 0.9, sides: 14 }).ring(0.33, 0.06, { at: [long * 0.5, 0, 0], turn: [0, PI / 2, 0], color: INK.brass, sides: 14 }).ball(0.4, { color: DARK, sides: 12 });
  else for (let i = 0; i < level; i++) { const y = (i - (level - 1) / 2) * 0.24; b.cyl(0.085, 0.11, long, { at: [long / 2, y, 0], turn: [0, 0, -PI / 2], color: INK.brass, sides: 9 }).ball(0.1, { at: [long, y, 0], color: '#FFE2A8', glow: 0.9, sides: 8, rings: 6 }); }
  if (kind !== 'sun') b.ball(0.3, { color: DARK, sides: 12 }).ring(0.3, 0.06, { color: INK.copper, sides: 14 });
  return b;
}
/** What each card puts on the hull, guns aside. */
function fit(b, has, at, cards) {
  const [tx, ty] = at.tail, [bx, by] = at.back, [lx, ly, lz] = at.led;
  // The drive.
  const big = has('bigengine'), w = 0.5 * at.big * (1 + 0.18 * big);
  for (const dy of big > 1 ? [-0.34, 0.34] : [0]) b.cyl(w * 0.72, w, 0.6 + 0.12 * big, { at: [tx - 0.24, ty + dy, 0], turn: [0, 0, -PI / 2], color: INK.copper, sides: 14 }).ring(w * 0.98, 0.07, { at: [tx - 0.54 - 0.06 * big, ty + dy, 0], turn: [0, PI / 2, 0], color: INK.ember, glow: 0.75, sides: 18 }).cyl(w * 0.8, w * 0.8, 0.08, { at: [tx - 0.5 - 0.06 * big, ty + dy, 0], turn: [0, 0, PI / 2], color: '#3A1230', sides: 12 });
  // How it flies.
  if (has('sidejets')) for (const x of [at.seat[0] + 1, tx + 0.55]) for (const s of [-1, 1]) b.box(0.42, 0.34, 0.3, { at: [x, -0.1, s * at.side[2] * 0.72], color: DARK }).cyl(0.1, 0.17, 0.26, { at: [x - 0.3, -0.1, s * at.side[2] * 0.76], turn: [0, 0, -PI / 2], color: INK.copper, sides: 8 }).ball(0.1, { at: [x - 0.42, -0.1, s * at.side[2] * 0.76], color: INK.cyan, glow: 1, sides: 7, rings: 5 });
  if (has('airbrakes')) for (const s of [-1, 1]) for (let i = 0; i < has('airbrakes'); i++) b.box(0.1, 0.72, 0.56, { at: [bx - 0.1 - i * 0.34, by - 0.02, s * 0.56], turn: [s * 0.3, 0, 0.55], color: i % 2 ? IVORY : RED });
  if (has('glider')) { const long = 2.1 + 0.45 * has('glider'); for (const s of [-1, 1]) b.plate([[0.75, 0], [-0.1, long], [-0.75, long], [-0.85, 0]], 0.1, { at: [-0.1, 0.5, s * 0.55], turn: [s * 1.18, 0, 0], color: IVORY }).plate([[0.07, long * 0.8], [-0.1, long], [-0.75, long], [-0.78, long * 0.8]], 0.13, { at: [-0.1, 0.5, s * 0.55], turn: [s * 1.18, 0, 0], color: TEAL }); }
  if (has('slipstream')) for (let i = 0; i < 1 + has('slipstream'); i++) b.plate([[0, 0], [0.34, 0.2], [0, 0.4], [0.14, 0.4], [0.48, 0.2], [0.14, 0]], 0.06, { at: [at.seat[0] - 0.95 - i * 0.34, -0.48, at.side[2] * 0.84], color: INK.cyan, glow: 0.9 });
  if (has('spare')) for (let i = 0; i < has('spare'); i++) b.cyl(0.15, 0.15, 0.8, { at: [tx + 0.75 + i * 0.1, ty - 0.62 - i * 0.02, 0.5 - i * 0.42], turn: [0, 0, PI / 2], color: TEAL, sides: 9 }).cyl(0.16, 0.16, 0.14, { at: [tx + 0.95 + i * 0.1, ty - 0.62 - i * 0.02, 0.5 - i * 0.42], turn: [0, 0, PI / 2], color: INK.cyan, glow: 1, sides: 9 });
  if (has('computer')) b.cyl(0.06, 0.06, 0.5, { at: [at.seat[0] + 1.15, -0.72, 0], color: INK.iron, sides: 6 }).ball(0.2, { at: [at.seat[0] + 1.15, -1, 0], color: '#8CF0A0', glow: 0.8, sides: 10, rings: 7 });
  // Masts, emitters, vents and cells.
  if (has('lash')) { b.cyl(0.06, 0.1, 1.2, { at: [bx - 0.75, by + 0.42, -0.2], color: INK.iron, sides: 7 }); for (let i = 0; i <= has('lash'); i++) b.ring(0.24, 0.06, { at: [bx - 0.75, by + 0.24 + i * 0.22, -0.2], turn: [PI / 2, 0, 0], color: INK.cyan, glow: 0.7, sides: 14 }); b.ball(0.17, { at: [bx - 0.75, by + 1.08, -0.2], color: INK.cyan, glow: 1, sides: 10 }); }
  if (has('train')) b.cyl(0.05, 0.05, 0.6, { at: [bx + 0.5, by + 0.2, -0.45], color: INK.iron, sides: 6 }).cyl(0.44, 0.08, 0.24, { at: [bx + 0.5, by + 0.56, -0.45], turn: [0.3, 0, -0.7], color: IVORY, sides: 14, open: true }).ball(0.1, { at: [bx + 0.66, by + 0.68, -0.42], color: HUE.clock, glow: 1, sides: 8 });
  if (has('porchlight') || has('umbrella') || has('feast')) b.ball(0.3, { at: [bx - 0.2, by - 0.12, 0.34], color: DARK, arc: PI / 2, sides: 12 }).ring(0.3, 0.06, { at: [bx - 0.2, by - 0.1, 0.34], turn: [PI / 2, 0, 0], color: HUE.home, glow: 0.9, sides: 14 });
  if (has('furnace') || has('tinder') || has('kindling')) for (let i = 0; i < 3; i++) b.box(0.1, 0.4, 0.1, { at: [lx + 0.1 + i * 0.2, ly - 0.46, lz * 0.96], turn: [0, 0, -0.3], color: INK.ember, glow: 1 });
  if (has('static') || has('overclock') || has('capacitor')) for (let i = 0; i < 2; i++) b.cyl(0.13, 0.13, 0.44, { at: [bx + 0.12 + i * 0.3, by + 0.06, 0.1], color: TEAL, sides: 9 }).cyl(0.14, 0.14, 0.1, { at: [bx + 0.12 + i * 0.3, by + 0.16, 0.1], color: INK.cyan, glow: 0.9, sides: 9 });
  // One lit cell for every level held, in its family's colour, in a strip along each side.
  const cells = Object.keys(cards).filter((id) => CARD[id] && id !== 'pilot').flatMap((id) => Array(cards[id]).fill(HUE[CARD[id].family])), row = 12;
  if (cells.length) for (const s of [-1, 1]) { b.box(row * 0.17 + 0.1, 0.17 * Math.ceil(Math.min(36, cells.length) / row) + 0.08, 0.1, { at: [lx + row * 0.085, ly + 0.085 * (Math.ceil(Math.min(36, cells.length) / row) - 1), s * (lz - 0.03)], color: INK.ink }); cells.slice(0, 36).forEach((c, i) => b.slab(0.12, 0.11, 0.1, { at: [lx + 0.09 + (i % row) * 0.17, ly + Math.floor(i / row) * 0.17, s * (lz + 0.01)], color: c, glow: 0.9 })); }
}

export function createShip(kit, { crew = true } = {}) {
  const root = new T.Group(), tilt = new T.Group(), craft = new T.Group(); root.add(tilt);
  const ink = inkMaterial({ bright: 1.2 }), fur = inkMaterial({ rims: 0.25 }), own = [ink, fur]; let built = [], key = '', hull, guns = [], spins = [], legs = null, pods = [], spot = SPOTS.ninth, ride = null;
  const head = new T.Group(), eyes = model(theoEyes(new Build()), fur, null, own); head.add(model(theoHead(new Build()), fur, kit.fine, own), eyes);
  const pane = new T.Mesh(new T.SphereGeometry(1, 20, 12), new T.MeshBasicMaterial({ color: '#8FE9FF', transparent: true, opacity: 0.13, depthWrite: false })); pane.renderOrder = 3; own.push(pane.geometry, pane.material);
  // Flames: two sheets crossed, one under each pod, one behind.
  const sheet = new T.PlaneGeometry(1, 1).translate(0, -0.5, 0), lift = beamMaterial(INK.ember, 1), drive = beamMaterial(INK.cyan, 1); own.push(sheet, lift, drive);
  const fire = (mat) => { const g = new T.Group(); for (const r of [0, PI / 2]) { const m = new T.Mesh(sheet, mat); m.rotation.y = r; g.add(m); } return g; };
  const flames = [fire(lift), fire(lift)], exhaust = fire(drive);
  const ghosts = GHOSTS.map((c, i) => { const m = new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(1.25), transparent: true, opacity: 0.5 - i * 0.08, depthWrite: false }); own.push(m); const g = new T.Mesh(new T.BufferGeometry(), m); g.visible = false; g.frustumCulled = false; g.rotation.order = 'ZYX'; return g; });
  const spring = { squash: 0, v: 0, yaw: -SHOW, way: 1, was: null, blink: 2, look: 0, swivel: 0, gear: 1, go: 0 };
  let hot = 0;

  function build(frame, cards) {
    for (const o of built) o.dispose(); built = []; tilt.clear(); craft.clear(); guns = []; spins = []; pods = [];
    spot = SPOTS[frame] ?? SPOTS.ninth; const b = new Build(), has = (id) => cards[id] ?? 0; hot = has('afterburner');
    (HULLS[frame] ?? HULLS.ninth)(b); fit(b, has, spot, cards);
    // The cockpit: a dark tub, a brass sill and two hoops over the glass.
    const [sx, sy] = spot.seat, R = spot.dome; b.ball(R * 0.97, { at: [sx, sy, 0], size: [1.16, 0.34, 0.94], color: '#1A1236', sides: 18, rings: 8 }).ring(R * 0.96, 0.075, { at: [sx, sy + 0.05, 0], size: [1.16, 0.95, 1], turn: [PI / 2, 0, 0], color: INK.brass, sides: 26 }).ring(R * 0.98, 0.05, { at: [sx - R * 0.5, sy, 0], turn: [0, PI / 2, 0], arc: PI, color: INK.brass, sides: 16, size: [0.84, 1.16, 1] });
    const body = model(b, ink, kit.line, built); craft.add(body); hull = body.children[0].geometry; tilt.add(craft);
    pane.position.set(sx, sy, 0); pane.scale.set(R * 1.16, R * 1.28, R * 0.96); craft.add(pane);
    for (const s of [-1, 1]) { const g = new T.Group(), p = new Build(), k = spot.big, end = pod(p, k, hot); p.box(0.3, 0.3, Math.abs(spot.pod[2]) * 0.55, { at: [0, 0, -s * spot.pod[2] * 0.36], color: DARK }); g.add(model(p, ink, kit.line, built)); g.position.set(spot.pod[0], spot.pod[1], s * spot.pod[2]); const f = flames[s < 0 ? 0 : 1]; f.position.set(0, end, 0); g.add(f); craft.add(g); pods.push(g); }
    exhaust.position.set(spot.tail[0] - 0.56, spot.tail[1], 0); exhaust.rotation.z = -PI / 2; craft.add(exhaust);
    // Three legs on one frame: they fold up into the belly.
    const l = new Build(), springs = has('legs'), meteor = has('meteor'), [hx, hy] = spot.hip, foot = -2.1 - hy;
    for (const [x, z] of [[hx, 0.45], [hx, -0.45], [-hx - 0.55, 0.6], [-hx - 0.55, -0.6]]) { const out = Math.sign(x) * 0.34; l.pipe([[x, 0.2, z], [x + out * 0.3, foot * 0.45, z * 1.2], [x + out, foot + 0.12, z * 1.45]], 0.09 + 0.02 * springs, { color: INK.iron }).box(0.66 + 0.1 * meteor, 0.16 + 0.05 * meteor, 0.5, { at: [x + out, foot + 0.08, z * 1.45], color: meteor ? RED : IVORY }); for (let i = 0; i < springs * 2; i++) l.ring(0.17, 0.045, { at: [x + out * 0.5, foot * (0.42 + i * 0.1), z * 1.3], turn: [PI / 2, 0, 0], color: INK.acid, sides: 10 }); if (meteor) l.slab(0.6, 0.08, 0.54, { at: [x + out, foot, z * 1.45], color: INK.ember, glow: 1 }); }
    legs = model(l, ink, kit.line, built); legs.position.set(0, hy, 0); craft.add(legs);
    const gun = (build2, at, size = 1) => { const g = model(build2, ink, kit.line, built); g.userData.at = at; g.scale.setScalar(size); tilt.add(g); guns.push(g); };
    if (has('pilot')) gun(barrel(has('pilot'), 'pilot'), spot.gun);
    if (has('sunspitter')) gun(barrel(has('sunspitter'), 'sun'), [spot.back[0] + 0.1, spot.back[1] + 0.2, 0.2]);
    if (has('windows')) for (const at of [spot.side, [spot.side[0] - 1.1, spot.side[1] + 0.15, spot.side[2]]]) gun(barrel(Math.min(2, has('windows')), 'pilot'), at, 0.72);
    if (has('swallow')) { const g = model(new Build().ring(0.5, 0.05, { color: HUE.hollow, glow: 1, sides: 26 }).ring(0.37, 0.03, { color: '#FFC2DC', glow: 0.8, sides: 22 }).ball(0.27, { color: '#05030A', sides: 14 }), ink, null, built); g.position.set(spot.back[0] - 0.1, spot.back[1] + 0.95, 0); craft.add(g); spins.push(g); }
    if (crew) { head.position.set(sx, sy + 0.42 * spot.face, 0.05); head.scale.setScalar(spot.face); craft.add(head); }
  }
  return {
    root, ghosts, spot: () => spot,
    /** Theo on the roof, for the porch and the last scene. */
    captain() {
      if (!ride) { ride = new T.Group(); const tail = new T.Group(), skull = new T.Group(); tail.add(model(theoTail(new Build()), fur, kit.line, own)); tail.position.set(0.22, 0.2, -0.3); const look = model(theoEyes(new Build()), fur, null, own); skull.add(model(theoHead(new Build()), fur, kit.line, own), look); skull.position.set(0, 1.5, 0.05); ride.add(model(theoBody(new Build()), fur, kit.line, own), tail, skull); Object.assign(ride.userData, { tail, skull, look }); }
      return ride;
    },
    /** Rebuilds only when something was bolted on. */
    dress(f) { const k = f.gear.frame + JSON.stringify(f.cards); if (k !== key) { key = k; build(f.gear.frame, f.cards); } },
    /** Everything that springs, turns, blinks or burns. */
    pose({ x, y, angle, vx, vy, aim, thrust, boil, landed, t, dt, flash, still, calm, flicker, back }) {
      root.position.set(x / 10, -y / 10, 0); tilt.rotation.z = -angle;
      const ease = (rate) => 1 - Math.exp(-dt * rate), fast = flicker ? 1 : Math.min(1, Math.abs(vx) / 145);
      // It faces the way it goes, and keeps facing it when it stops. The turn comes round past the camera.
      if (still) spring.way = 1; else if (Math.abs(vx) > (flicker ? 0.3 : 24) && !landed) spring.way = Math.sign(vx);
      const yaw = spring.way > 0 ? -SHOW : SHOW - PI; spring.yaw += (yaw - spring.yaw) * (still ? 1 : ease(flicker ? 22 : 6.5)); craft.rotation.y = spring.yaw;
      if (spring.was === false && landed) spring.v = 9; spring.was = landed; spring.v += (-spring.squash * 260 - spring.v * 13) * dt; spring.squash += spring.v * dt;
      const s = Math.max(-0.35, Math.min(0.35, still || calm ? 0 : spring.squash)); tilt.scale.set(SIZE * (1 + s * 0.12), SIZE * (1 - s * 0.22), SIZE * (1 + s * 0.12)); tilt.position.y = -s * 0.4 + (SIZE - 1) * 2.1;
      // Legs up in the air, and out again near the end of a fall.
      spring.gear += ((landed || vy > 45 && !thrust ? 1 : vy > 20 ? 0.8 : 0.3) - spring.gear) * ease(landed ? 30 : 7); legs.scale.set(1, spring.gear, 1);
      // The pods swing back to push and level out to hover.
      spring.swivel += ((landed ? 0 : fast * (thrust ? 0.55 : 0.95)) - spring.swivel) * ease(8); for (const p of pods) p.rotation.z = -spring.swivel;
      const cy = Math.cos(spring.yaw), sy = Math.sin(spring.yaw);
      guns.forEach((g, i) => { const [gx, gy, gz] = g.userData.at, side = spring.way < 0 ? -gz : gz; g.position.set(gx * cy + side * sy, gy, side * cy - gx * sy); const to = aim === null ? (spring.way > 0 ? 0.12 : PI - 0.12) + (i === 1 ? spring.way * 0.3 : 0) : -aim; let d = to - g.rotation.z; d = Math.atan2(Math.sin(d), Math.cos(d)); g.rotation.z += d * ease(22); });
      for (const g of spins) g.rotation.set(1.1 + Math.sin(t) * 0.3, t * 1.7, t * 2.4);
      ink.uniforms.flash.value = flash;
      const waver = 1 + 0.1 * Math.sin(t * 47) + 0.06 * Math.sin(t * 83), long = (boil ? 3.9 : 2.7) * (1 + 0.28 * hot) * waver, wide = (boil ? 1.25 : 0.98) * spot.big * (1 + 0.1 * hot);
      for (const f of flames) { f.visible = thrust; f.scale.set(wide, long, wide); } lift.uniforms.power.value = boil ? 1.45 : 1;
      spring.go += ((landed || still ? 0 : fast) - spring.go) * ease(9); exhaust.visible = spring.go > 0.08; exhaust.scale.set(0.85 * spot.big, (flicker ? 4.5 : 2.3 * spring.go) * waver, 0.85 * spot.big); drive.uniforms.power.value = 0.85;
      // He watches whatever you are shooting at, and blinks when he feels like it.
      spring.blink -= dt; if (spring.blink < -0.12) spring.blink = 2 + Math.random() * 3; eyes.scale.y = spring.blink < 0 ? 0.08 : 1;
      const look = aim === null ? spring.way * 0.3 + Math.sin(t * 0.5) * 0.25 : Math.cos(aim) * 0.55; spring.look += (look - spring.look) * ease(6); head.rotation.set(aim === null ? 0 : Math.sin(aim) * 0.22, spring.look - spring.yaw, 0);
      ghosts.forEach((g, i) => { g.visible = flicker && back > 4; if (!g.visible) return; if (g.geometry !== hull) g.geometry = hull; const d = Math.min(back, (i + 1) * 21) / 10; g.position.set(x / 10 - vx * d, -y / 10 + vy * d, -0.9 - i * 0.35); g.rotation.set(0, spring.yaw, -angle); g.scale.setScalar(SIZE * (1 - i * 0.02)); });
    },
    dispose() { for (const o of built) o.dispose(); for (const o of own) o.dispose(); },
  };
}
