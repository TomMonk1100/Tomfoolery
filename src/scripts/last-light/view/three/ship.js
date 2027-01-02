// Captain Theo's ship, built from what it carries: every gun is bolted on where you can see it, and every card adds a light.
import * as T from 'three';
import { Build } from './kit.js';
import { INK, beamMaterial, inkMaterial } from './look.js';
import { person, theoBody, theoEyes, theoHead, theoTail } from './people.js';
import { model } from './places.js';
import { HUE } from '../ship';
import { CARD } from '../../sim/cards';
import { riders } from '../../sim/powers';

/** A touch bigger than what can be hit, which is how it should feel. */
const SIZE = 1.16;
const PI = Math.PI, TAU = PI * 2, GHOSTS = [INK.magenta, '#A03BFF', '#3F6BFF', INK.cyan, INK.cyan];
/** Where things go on each ship: Theo's window, his gun, the legs, the bell. */
const SPOTS = {
  kettle: { face: [0, 0.02, 1.32, 0.86], gun: [0, 1.5, 0.5], w: 1.5, top: 1.5, bell: -1.05, sit: 1.46 },
  matchstick: { face: [0, 0.35, 0.86, 0.66], gun: [0.95, 0.5, 0.5], w: 1.05, top: 2.4, bell: -1.1, sit: 2.3 },
  grandpa: { face: [0, -0.2, 1.12, 0.7], gun: [0, 2.9, 0.2], w: 1.8, top: 2.9, bell: -1.1, sit: 2.8 },
  bus: { face: [1.32, 0.1, 1.06, 0.62], gun: [-0.5, 1.5, 0.3], w: 2, top: 1.35, bell: -1.1, sit: 1.3 },
};
const port = (b, x, y, z, r) => b.ring(r, r * 0.2, { at: [x, y, z], color: INK.brass, sides: 24, tubes: 8 }).coin(r * 0.98, 0.1, { at: [x, y, z - 0.1], color: '#FFB85A', glow: 0.3, sides: 22 });
const rivets = (b, n, r, y, z = 1, color = INK.brass) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU; b.ball(0.06, { at: [Math.cos(a) * r, y, Math.sin(a) * r * z], color, sides: 6, rings: 4 }); } return b; };

const HULLS = {
  /** Somebody's kitchen: a round brass kettle with a lid, a handle and a spout. */
  kettle(b) {
    b.ball(1.5, { size: [1, 0.9, 0.95], color: INK.brass, sides: 26, rings: 18 }).ring(1.47, 0.1, { at: [0, -0.3, 0], turn: [PI / 2, 0, 0], color: INK.copper, sides: 28 }); rivets(b, 14, 1.53, -0.3, 0.97, INK.bone);
    b.cyl(0.62, 0.92, 0.26, { at: [0, 1.24, 0], color: INK.copper, sides: 20 }).ring(0.93, 0.08, { at: [0, 1.12, 0], turn: [PI / 2, 0, 0], color: INK.bone, sides: 22 }).cyl(0.1, 0.16, 0.22, { at: [-0.3, 1.45, 0], color: INK.iron, sides: 8 }).ball(0.17, { at: [-0.3, 1.62, 0], color: '#E0485A', sides: 10 });
    b.pipe([[-1.25, 0.72, -0.1], [-1.35, 1.9, -0.1], [0, 2.45, -0.1], [1.35, 1.9, -0.1], [1.25, 0.72, -0.1]], 0.1, { color: INK.iron, bend: 0.5, steps: 5 }).pipe([[-0.55, 2.3, -0.1], [0, 2.43, -0.1], [0.55, 2.3, -0.1]], 0.17, { color: '#8A4A3A' });
    b.pipe([[1.2, -0.35, 0.1], [1.85, 0.05, 0.15], [2.1, 0.7, 0.15], [2.45, 0.95, 0.15]], 0.2, { color: INK.copper, sides: 10 }).cyl(0.3, 0.2, 0.2, { at: [2.47, 0.98, 0.15], turn: [0, 0, -1], color: INK.brass, sides: 10 });
    b.box(0.5, 0.36, 0.1, { at: [-1, -0.72, 1.02], turn: [0.45, -0.7, 0], color: '#2E6F86' }).coin(0.19, 0.14, { at: [-1.22, 0.28, 0.72], turn: [0, -1, 0], color: INK.bone, sides: 12 }).box(0.04, 0.14, 0.16, { at: [-1.24, 0.3, 0.73], turn: [0, -1, 0.6], color: INK.magenta });
    port(b, 0, 0.02, 1.2, 0.72);
  },
  /** All engine and not much sense. */
  matchstick(b) {
    b.cyl(0.74, 0.82, 2.5, { at: [0, 0.2, 0], color: INK.bone, sides: 18 }).cyl(0.02, 0.74, 1.15, { at: [0, 2, 0], color: '#E0485A', sides: 18 }).cyl(0.78, 0.78, 0.16, { at: [0, 1.42, 0], color: INK.brass, sides: 18 }).cyl(0.87, 0.87, 0.3, { at: [0, -0.62, 0], color: '#E0485A', sides: 18 }); rivets(b, 10, 0.79, 1.42, 1, INK.copper);
    for (const s of [-1, 1]) b.plate([[s * 0.7, -0.1], [s * 1.5, -1.1], [s * 1.5, -1.5], [s * 0.7, -1]], 0.16, { color: '#E0485A' }).cyl(0.17, 0.22, 1.4, { at: [s * 0.84, -0.2, 0.3], color: INK.copper, sides: 9 }).ball(0.17, { at: [s * 0.84, 0.5, 0.3], color: INK.copper, sides: 9, rings: 6 });
    b.plate([[-0.08, -0.2], [0.08, -0.2], [0.08, -1.4], [-0.08, -1.4]], 0.8, { at: [0, 0, 0.9], color: INK.copper }); port(b, 0, 0.35, 0.8, 0.5);
  },
  /** A grandfather clock that took off. */
  grandpa(b) {
    b.box(2.5, 3.4, 1.9, { at: [0, 0.35, 0], color: '#8A4630', bevel: 0.1 }).box(2.9, 0.34, 2.2, { at: [0, 2.05, 0], color: INK.brass }).box(2.9, 0.34, 2.2, { at: [0, -1.25, 0], color: INK.brass }).plate([[-1.6, 2.2], [1.6, 2.2], [0.5, 2.85], [0.28, 3.2], [-0.28, 3.2], [-0.5, 2.85]], 1.7, { color: INK.copper }).ball(0.2, { at: [0, 3.35, 0], color: INK.brass });
    for (const s of [-1, 1]) b.cyl(0.13, 0.13, 3, { at: [s * 1.16, 0.4, 0.95], color: INK.brass, sides: 9 });
    b.coin(0.86, 0.2, { at: [0, 1.25, 0.95], color: '#D9C8A8', sides: 26 }).ring(0.88, 0.1, { at: [0, 1.25, 1.02], color: INK.brass, sides: 28 }); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; b.box(0.06, i % 3 ? 0.1 : 0.2, 0.04, { at: [Math.sin(a) * 0.7, 1.25 + Math.cos(a) * 0.7, 1.07], turn: [0, 0, -a], color: INK.ink }); }
    b.box(0.08, 0.55, 0.04, { at: [0.12, 1.46, 1.09], turn: [0, 0, -0.5], color: INK.ink }).box(0.08, 0.4, 0.04, { at: [-0.14, 1.36, 1.09], turn: [0, 0, 0.9], color: INK.ink }); port(b, 0, -0.2, 1, 0.54);
  },
  /** Last stop, everyone. */
  bus(b) {
    b.box(4.2, 2.3, 1.9, { at: [0, 0.05, 0], color: '#D9A03A', bevel: 0.2 }).box(4, 0.36, 1.96, { at: [0, 1.1, 0], color: '#B3403A' }).box(4.3, 0.2, 2, { at: [0, -0.46, 0], color: INK.bone }).box(4.34, 0.3, 2.02, { at: [0, -1, 0], color: INK.iron });
    for (let i = 0; i < 3; i++) b.box(0.74, 0.72, 0.1, { at: [-1.5 + i * 0.95, 0.28, 0.95], color: '#E8B45A', glow: 0.03 }).box(0.8, 0.08, 0.14, { at: [-1.5 + i * 0.95, 0.64, 0.97], color: INK.brass });
    for (const x of [-1.1, 0.2]) b.cyl(0.08, 0.08, 0.3, { at: [x, 1.4, 0], color: INK.iron, sides: 6 }); b.box(1.9, 0.5, 0.9, { at: [-0.6, 1.56, -0.2], color: '#7A3352' }).box(0.9, 0.34, 0.1, { at: [1.3, 1.02, 1], color: INK.ink }).box(0.62, 0.1, 0.05, { at: [1.3, 1.02, 1.06], color: INK.acid, glow: 0.9 });
    b.coin(0.22, 0.2, { at: [2.12, -0.3, 0.6], turn: [0, PI / 2, 0], color: INK.acid, glow: 1, sides: 12 }).coin(0.22, 0.2, { at: [1.75, -0.72, 0.98], color: INK.acid, glow: 0.8, sides: 12 }); port(b, 1.32, 0.1, 0.98, 0.5);
  },
};
function bell(b, y, w = 1) {
  b.cyl(0.42 * w, 0.95 * w, 0.95, { at: [0, y - 0.45, 0], color: INK.copper, sides: 18, open: true }).cyl(0.36 * w, 0.84 * w, 0.9, { at: [0, y - 0.42, 0], color: '#3A1A18', sides: 16 }).ring(0.95 * w, 0.08, { at: [0, y - 0.92, 0], turn: [PI / 2, 0, 0], color: INK.ember, glow: 0.6, sides: 22 }).ring(0.66 * w, 0.06, { at: [0, y - 0.4, 0], turn: [PI / 2, 0, 0], color: INK.brass, sides: 20 }).cyl(0.62 * w, 0.62 * w, 0.24, { at: [0, y + 0.06, 0], color: INK.iron, sides: 14 });
}
/** Long gun along +x, turning on its own middle. */
function barrel(level, kind) {
  const b = new Build(), long = 1 + 0.22 * level;
  if (kind === 'sun') b.cyl(0.24, 0.34, long, { at: [long / 2, 0, 0], turn: [0, 0, -PI / 2], color: INK.copper, sides: 12 }).ring(0.28, 0.08, { at: [long, 0, 0], turn: [0, PI / 2, 0], color: INK.ember, glow: 0.9, sides: 14 }).ring(0.33, 0.06, { at: [long * 0.5, 0, 0], turn: [0, PI / 2, 0], color: INK.brass, sides: 14 }).ball(0.4, { color: INK.iron, sides: 12 });
  else for (let i = 0; i < level; i++) { const y = (i - (level - 1) / 2) * 0.24; b.cyl(0.085, 0.11, long, { at: [long / 2, y, 0], turn: [0, 0, -PI / 2], color: INK.brass, sides: 9 }).ball(0.1, { at: [long, y, 0], color: '#FFE2A8', glow: 0.9, sides: 8, rings: 6 }); }
  if (kind !== 'sun') b.ball(0.3, { color: INK.iron, sides: 12 }).ring(0.3, 0.06, { color: INK.copper, sides: 14 });
  return b;
}

export function createShip(kit, { crew = true } = {}) {
  const root = new T.Group(), tilt = new T.Group(); root.add(tilt);
  const ink = inkMaterial({ bright: 1.25 }), glass = inkMaterial({ rims: 0.25 }), own = [ink, glass]; let built = [], key = '', hull, bare, guns = [], spins = [], feet = [], spot = SPOTS.kettle, ride = null;
  const heads = []; const head = new T.Group(), eyes = model(theoEyes(new Build()), glass, null, own); head.add(model(theoHead(new Build()), glass, kit.fine, own), eyes);
  const flame = new T.Group(), plume = beamMaterial(INK.ember, 1), sheet = new T.PlaneGeometry(1, 1).translate(0, -0.5, 0); own.push(plume, sheet); for (const r of [0, PI / 2]) { const m = new T.Mesh(sheet, plume); m.rotation.y = r; flame.add(m); }
  const ghosts = GHOSTS.map((c, i) => { const m = new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(1.25), transparent: true, opacity: 0.6 - i * 0.09, depthWrite: false }); own.push(m); const g = new T.Mesh(new T.BufferGeometry(), m); g.visible = false; g.frustumCulled = false; return g; });
  const spring = { squash: 0, v: 0, yaw: 0, was: null, blink: 2, look: 0 };

  function build(frame, cards, faces) {
    for (const o of built) o.dispose(); built = []; tilt.clear(); guns = []; spins = []; feet = []; heads.length = 0;
    spot = SPOTS[frame] ?? SPOTS.kettle; const b = new Build(), has = (id) => cards[id] ?? 0, w = spot.w;
    (HULLS[frame] ?? HULLS.kettle)(b); bell(b, spot.bell, frame === 'bus' ? 1.2 : 1);
    // What sticks out. A cable, a bell, a lid on a hole.
    if (has('lash')) { b.cyl(0.07, 0.1, 1.5, { at: [-w * 0.62, spot.top + 0.4, -0.4], color: INK.iron, sides: 7 }); for (let i = 0; i <= has('lash'); i++) b.ring(0.3, 0.07, { at: [-w * 0.62, spot.top + 0.2 + i * 0.27, -0.4], turn: [PI / 2, 0, 0], color: INK.cyan, glow: 0.7, sides: 14 }); b.ball(0.2, { at: [-w * 0.62, spot.top + 1.24, -0.4], color: INK.cyan, glow: 1, sides: 10 }); }
    if (has('train')) b.cyl(0.05, 0.05, 1.4, { at: [-w - 0.3, 0.9, -0.3], turn: [0, 0, 0.25], color: INK.iron, sides: 6 }).coin(0.36, 0.2, { at: [-w - 0.48, 1.65, -0.3], color: HUE.clock, glow: 0.7, sides: 16 }).ring(0.38, 0.07, { at: [-w - 0.48, 1.65, -0.2], color: INK.brass, sides: 16 });
    if (has('swallow')) { b.pipe([[w * 0.7, 0.9, -0.2], [w + 0.35, 1.25, -0.1], [w + 0.45, 1.6, 0]], 0.1, { color: INK.iron }).ball(0.36, { at: [w + 0.45, 1.8, 0], color: '#05030A', sides: 14 }); }
    if (has('soup')) b.cyl(0.24, 0.2, 0.34, { at: [-w * 0.75, -0.3, 1.05], color: INK.bone, sides: 10 }); if (has('porchlight')) b.box(0.3, 0.42, 0.3, { at: [-w - 0.12, 0.4, 0.5], color: INK.brass }).box(0.2, 0.28, 0.34, { at: [-w - 0.12, 0.4, 0.5], color: '#FFE2A8', glow: 1 });
    if (has('umbrella')) b.cyl(0.02, 0.5, 0.34, { at: [w * 0.66, spot.top + 0.75, -0.5], color: HUE.home, sides: 8 }).cyl(0.03, 0.03, 0.9, { at: [w * 0.66, spot.top + 0.3, -0.5], color: INK.iron, sides: 5 }); if (has('sign')) b.box(0.75, 0.34, 0.1, { at: [w * 0.9, -0.5, 1], turn: [0, 0.5, 0], color: INK.ink }).box(0.5, 0.1, 0.1, { at: [w * 0.92, -0.5, 1.05], turn: [0, 0.5, 0], color: INK.cyan, glow: 1 });
    if (has('furnace') || has('tinder') || has('kindling')) { b.box(0.62, 0.5, 0.2, { at: [-w * 0.52, -0.92, 0.85], color: INK.iron }); for (let i = -1; i < 2; i++) b.box(0.09, 0.32, 0.1, { at: [-w * 0.52 + i * 0.17, -0.92, 0.95], color: INK.ember, glow: 1 }); }
    if (has('static') || has('overclock') || has('capacitor')) for (let i = 0; i < 2; i++) b.cyl(0.15, 0.15, 0.55, { at: [w * 0.5 + i * 0.36, -0.95, 0.8], color: '#2E6F86', sides: 9 }).cyl(0.16, 0.16, 0.12, { at: [w * 0.5 + i * 0.36, -0.8, 0.8], color: INK.cyan, glow: 0.9, sides: 9 });
    // A lamp for every level held, in its family's colour, on a string around the hull.
    const lamps = Object.keys(cards).filter((id) => CARD[id] && id !== 'pilot').flatMap((id) => Array(cards[id]).fill(HUE[CARD[id].family])), H = (spot.top + 1.3) / 2, my = (spot.top - 1.3) / 2;
    lamps.slice(0, 44).forEach((c, i) => { const a = PI * 1.22 + i * 0.33, r = 1.1 + Math.floor(i / 19) * 0.17; b.ball(0.1, { at: [Math.cos(a) * w * r * 1.02, my + Math.sin(a) * H * r, 0.35], color: c, glow: 1, sides: 7, rings: 5 }); });
    const body = model(b, ink, kit.line, built); tilt.add(body); hull = body.children[0].geometry;
    for (const s of [-1, 1]) for (const z of s < 0 ? [0.55] : [0.55]) { const l = new Build(); l.pipe([[0, 0, 0], [s * 0.42, -0.35, z * 0.3], [s * 0.5, -1.1, z * 0.5]], 0.1, { color: INK.iron }).cyl(0.17, 0.13, 0.5, { at: [s * 0.3, -0.3, 0.12], turn: [0, 0, s * 0.6], color: INK.brass, sides: 9 }).box(0.78, 0.17, 0.66, { at: [s * 0.55, -1.13, z * 0.5], color: INK.bone }).box(0.5, 0.06, 0.06, { at: [s * 0.55, -1.12, z * 0.5 + 0.35], color: INK.acid, glow: 0.8 }); const g = model(l, ink, kit.line, built); g.position.set(s * w * 0.62, -0.92, 0.1); g.userData.s = s; tilt.add(g); feet.push(g); }
    const back = model(new Build().pipe([[0, 0, 0], [0, -0.5, -0.5], [0, -1.1, -0.7]], 0.09, { color: INK.iron }).box(0.6, 0.15, 0.5, { at: [0, -1.13, -0.7], color: INK.copper }), ink, kit.line, built); back.position.set(0, -0.92, -0.6); back.userData.s = 0; tilt.add(back); feet.push(back);
    if (has('pilot')) { const g = model(barrel(has('pilot'), 'pilot'), ink, kit.line, built); g.position.set(...spot.gun); tilt.add(g); guns.push(g); }
    if (has('sunspitter')) { const g = model(barrel(has('sunspitter'), 'sun'), ink, kit.line, built); g.position.set(-w * 0.95, 0.75, 0.5); tilt.add(g); guns.push(g); }
    if (has('swallow')) { const g = model(new Build().ring(0.62, 0.05, { color: HUE.hollow, glow: 1, sides: 26 }).ring(0.46, 0.03, { color: '#FFC2DC', glow: 0.8, sides: 22 }), ink, null, built); g.position.set(w + 0.45, 1.8, 0); tilt.add(g); spins.push(g); }
    if (has('windows')) for (let i = 0; i < Math.min(4, faces.length + 1); i++) { const s = i % 2 ? 1 : -1, g = model(person(new Build(), faces[i] ?? 'juno'), ink, kit.fine, built); g.scale.setScalar(0.62); g.position.set(s * (w * 0.82 + (i > 1 ? 0.3 : 0)), i > 1 ? -0.55 : 0.1, -0.3); g.rotation.z = -s * 0.55; tilt.add(g); heads.push(g); }
    if (crew) { head.position.set(...spot.face.slice(0, 3)); head.scale.setScalar(spot.face[3]); tilt.add(head); if (ride) tilt.remove(ride); }
    flame.position.set(0, spot.bell - 0.85, 0); tilt.add(flame);
  }
  return {
    root, ghosts, spot: () => spot,
    /** Theo on the roof, for the porch and the last scene. */
    captain() {
      if (!ride) { ride = new T.Group(); const tail = new T.Group(), skull = new T.Group(); tail.add(model(theoTail(new Build()), glass, kit.line, own)); tail.position.set(0.22, 0.2, -0.3); const look = model(theoEyes(new Build()), glass, null, own); skull.add(model(theoHead(new Build()), glass, kit.line, own), look); skull.position.set(0, 1.5, 0.05); ride.add(model(theoBody(new Build()), glass, kit.line, own), tail, skull); Object.assign(ride.userData, { tail, skull, look }); }
      return ride;
    },
    /** Rebuilds only when something was bolted on. */
    dress(f) { const faces = f.ship?.aboard ?? [], k = f.gear.frame + JSON.stringify(f.cards) + (f.cards.windows ? faces.join() : ''); if (k !== key) { key = k; build(f.gear.frame, f.cards, [...faces, ...(f.gear.friends ?? [])].slice(0, riders({ ...f, ship: { aboard: faces } }) || 1)); } },
    /** Everything that springs, turns, blinks or burns. */
    pose({ x, y, angle, vx, vy, aim, thrust, boil, landed, t, dt, flash, still, flicker, back }) {
      root.position.set(x / 10, -y / 10, 0); tilt.rotation.z = -angle;
      const yaw = still ? 0 : Math.max(-0.55, Math.min(0.55, vx / 260)); spring.yaw += (yaw - spring.yaw) * (1 - Math.exp(-dt * 7)); tilt.rotation.y = spring.yaw; tilt.rotation.x = still ? 0 : Math.max(-0.2, Math.min(0.2, vy / 900));
      if (spring.was === false && landed) spring.v = 9; spring.was = landed; spring.v += (-spring.squash * 260 - spring.v * 13) * dt; spring.squash += spring.v * dt;
      const s = Math.max(-0.35, Math.min(0.35, still ? 0 : spring.squash)); tilt.scale.set(SIZE * (1 + s * 0.16), SIZE * (1 - s * 0.3), SIZE * (1 + s * 0.16)); tilt.position.y = -s * 0.5 + (SIZE - 1) * 2.1;
      for (const g of feet) { const open = landed ? 1 : 0.72 + 0.1 * Math.sin(t * 3); g.rotation.z = g.userData.s * (landed ? s * 0.5 : -0.42 * (1 - open)); g.scale.y = landed ? 1 : 0.86; }
      guns.forEach((g, i) => { const to = aim === null ? PI / 2 + (i ? 0.4 : 0) : -aim; let d = to - g.rotation.z; d = Math.atan2(Math.sin(d), Math.cos(d)); g.rotation.z += d * (1 - Math.exp(-dt * 22)); });
      for (const g of spins) g.rotation.set(1.1 + Math.sin(t) * 0.3, t * 1.7, t * 2.4);
      heads.forEach((g, i) => { g.position.y += Math.sin(t * 7 + i * 2) * 0.002; });
      ink.uniforms.flash.value = flash; flame.visible = thrust; const long = (boil ? 5.2 : 3.7) * (1 + 0.1 * Math.sin(t * 47) + 0.06 * Math.sin(t * 83)); flame.scale.set(boil ? 2 : 1.6, long, boil ? 2 : 1.6); plume.uniforms.power.value = boil ? 1.5 : 1.05;
      // He watches whatever you are shooting at, and blinks when he feels like it.
      spring.blink -= dt; if (spring.blink < -0.12) spring.blink = 2 + Math.random() * 3; eyes.scale.y = spring.blink < 0 ? 0.08 : 1;
      const look = aim === null ? Math.sin(t * 0.5) * 0.35 : Math.cos(aim) * 0.5; spring.look += (look - spring.look) * (1 - Math.exp(-dt * 6)); head.rotation.set(aim === null ? 0 : Math.sin(aim) * 0.22, spring.look, angle * 0.6);
      ghosts.forEach((g, i) => { g.visible = flicker && back > 4; if (!g.visible) return; if (g.geometry !== hull) { bare?.dispose?.(); g.geometry = hull; } const d = Math.min(back, (i + 1) * 21) / 10; g.position.set(x / 10 - vx * d, -y / 10 + vy * d, -0.9 - i * 0.35); g.rotation.set(0, spring.yaw, -angle); g.scale.setScalar(SIZE * (1 - i * 0.02)); });
    },
    dispose() { for (const o of built) o.dispose(); for (const o of own) o.dispose(); },
  };
}
