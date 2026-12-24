/**
 * The little people and things on Theo's shelves, modelled in code. The glowing
 * ones and the band are the room's own characters. The Snoopy stands are Tom's
 * drawings, cut out: see DESIGN.md for why nobody models Snoopy here.
 */
import * as T from './three.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU } from './util.js';

const V = (...a) => new T.Vector3(...a), up = V(0, 1, 0);
const ball = (r = 1, n = 20) => new T.SphereGeometry(r, n, Math.round(n * 0.75));
const tube = (a, b, h, n = 20) => new T.CylinderGeometry(a, b, h, n);
const slab = (w, h, d) => new T.BoxGeometry(w, h, d);
const turn = (pts, n = 26) => new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(a, b)), n);
const star = (r, d) => { const s = new T.Shape(); for (let i = 0; i <= 10; i++) { const a = (i / 10) * TAU + Math.PI / 2, k = i % 2 ? r * 0.55 : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, Math.sin(a) * k); } const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: r * 0.12, bevelThickness: r * 0.12, bevelSegments: 2 }); g.translate(0, 0, -d / 2); return g; };

/** Parts of one colour each, melted into a single shape so a shelf of them stays cheap to draw. */
export function sculpt(parts) {
  const c = new T.Color(), m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
  return mergeGeometries(parts.map(([g, color, x = 0, y = 0, z = 0, o = {}]) => {
    g = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const s = [].concat(o.s ?? 1); if (s.length < 3) s.push(s[0], s[0]);
    g.applyMatrix4(m.compose(V(x, y, z), o.q ?? q.setFromEuler(e.set(...(o.r ?? [0, 0, 0]))), V(...s)));
    const n = g.attributes.position.count, a = new Float32Array(n * 3); c.set(color); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); return g;
  }));
}
/** A soft stick between two points. */
const limb = (a, b, r, color) => { const p = V(...a), d = V(...b).sub(p), l = d.length(); return [new T.CapsuleGeometry(r, l, 5, 12), color, ...p.addScaledVector(d, 0.5).toArray(), { q: new T.Quaternion().setFromUnitVectors(up, d.multiplyScalar(1 / (l || 1))) }]; };

// ---- small people who glow in the dark
const SKIN = 0xdff0cf, INK = 0x3a3048;
/** Hip, head, hands and feet, and he is anybody. Standing up he is 1 tall. `flip` puts his face the other way up. */
function glower({ hip, head, hands, feet, shut, flip, look = 0 }, props = []) {
  const skin = [limb(hip, head, 0.15, SKIN), [ball(0.24, 24), SKIN, ...head, { s: [1, 0.96, 0.96] }], [ball(0.17), SKIN, ...hip]], shoulder = V(...hip).lerp(V(...head), 0.55), k = flip ? -1 : 1, face = [];
  hands.forEach((h, i) => skin.push(limb([shoulder.x + (i ? -1 : 1) * 0.12, shoulder.y, shoulder.z], h, 0.055, SKIN)));
  feet.forEach((f, i) => skin.push(limb([hip[0] + (i ? -1 : 1) * 0.08, hip[1] - 0.04 * k, hip[2]], f, 0.068, SKIN)));
  for (const s of [-1, 1]) { const a = look + s * 0.34; face.push(shut ? [new T.TorusGeometry(0.032, 0.009, 6, 12, Math.PI), INK, head[0] + Math.sin(a) * 0.236, head[1] - 0.005 * k, head[2] + Math.cos(a) * 0.228, { r: [0, a, Math.PI] }] : [ball(0.027, 10), INK, head[0] + Math.sin(a) * 0.232, head[1] + 0.01 * k, head[2] + Math.cos(a) * 0.224, { s: [1, 1.2, 0.6] }]); }
  return { glow: skin, plain: [...face, ...props] };
}
const cup = (x, y, z, k = 1) => [[turn([[0, 0], [0.09, 0], [0.1, 0.02], [0.115, 0.17], [0.1, 0.17], [0, 0.15]]), 0xf6e3bd, x, y, z, { s: k }], [tube(0.098, 0.098, 0.01), 0x6b3a22, x, y + 0.155 * k, z, { s: k }], [new T.TorusGeometry(0.045, 0.014, 8, 14), 0xf6e3bd, x + 0.13 * k, y + 0.09 * k, z, { s: k }]];

// ---- The Jalapeños, a four-piece band
const EYE = 0x241a2c;
/** One of the band: a big head, loud hair with a pepper stem in it, and boots. 1 tall. */
function rocker({ skin, hair, style, top, skirt, wink, tongue }, props, arms) {
  const p = [], add = (...a) => p.push(a);
  add(ball(0.29, 28), skin, 0, 0.72, 0, { s: [1, 0.92, 0.94] }); add(ball(0.325, 28), hair, 0, 0.77, -0.075, { s: [1.03, 0.98, 0.98] });
  for (const [x, y, s] of [[-0.17, 0.9, 0.11], [-0.06, 0.93, 0.12], [0.06, 0.93, 0.12], [0.18, 0.89, 0.1]]) add(ball(s, 14), hair, x, y, 0.185 - Math.abs(x) * 0.35, { s: [1, 0.72, 0.62], r: [0.35, 0, x * -2] });
  if (style === 'tails') for (const s of [-1, 1]) { add(ball(0.17), hair, s * 0.42, 0.78, -0.06, { s: [0.8, 1.15, 0.8], r: [0, 0, s * 0.5] }); add(ball(0.1, 14), hair, s * 0.5, 0.55, -0.05, { s: [0.75, 1.3, 0.75], r: [0, 0, s * 0.15] }); add(new T.TorusGeometry(0.075, 0.025, 8, 16), 0xffd24a, s * 0.31, 0.85, -0.06, { r: [0, Math.PI / 2, 0] }); }
  if (style === 'bob') for (const s of [-1, 1]) add(ball(0.16), hair, s * 0.24, 0.62, -0.02, { s: [0.72, 1.25, 1.1] });
  if (style === 'hawk') for (let i = 0; i < 6; i++) { const a = -0.5 + i * 0.42; add(new T.ConeGeometry(0.085, 0.27, 12), i % 2 ? 0xffc03a : hair, 0, 0.78 + Math.cos(a) * 0.38, -0.05 - Math.sin(a) * 0.36, { r: [-a, 0, 0] }); }
  if (style === 'long') { add(new T.CapsuleGeometry(0.24, 0.28, 6, 18), hair, 0, 0.5, -0.17, { s: [1.05, 1, 0.6] }); for (const s of [-1, 1]) add(ball(0.12), hair, s * 0.2, 1.05, -0.06); }
  // The stem, as on any good jalapeño.
  if (style !== 'hawk') { add(tube(0.02, 0.085, 0.05, 12), 0x3f8a3c, 0, 1.09, -0.07); add(new T.TubeGeometry(new T.CatmullRomCurve3([V(0, 0, 0), V(0.005, 0.07, 0), V(0.05, 0.12, 0)]), 8, 0.02, 8), 0x3f8a3c, 0, 1.1, -0.07); }
  for (const s of [-1, 1]) {
    if (wink && s > 0) add(new T.TorusGeometry(0.045, 0.012, 6, 14, Math.PI), EYE, s * 0.115, 0.695, 0.255, { r: [0, s * 0.38, 0] });
    else { add(ball(0.055, 16), EYE, s * 0.115, 0.71, 0.238, { s: [0.85, 1.2, 0.5], r: [0, s * 0.4, 0] }); add(ball(0.017, 8), 0xffffff, s * 0.115 - 0.012, 0.74, 0.268); add(ball(0.009, 8), 0xffffff, s * 0.115 + 0.018, 0.69, 0.267); }
    add(ball(0.04, 12), 0xf08a86, s * 0.185, 0.64, 0.205, { s: [1, 0.6, 0.35], r: [0, s * 0.75, 0] });
    add(limb([s * 0.07, 0.27, 0], [s * 0.08, 0.13, 0.01], 0.045, skin)[0], skin, s * 0.075, 0.2, 0.005); add(turn([[0, 0], [0.085, 0], [0.09, 0.045], [0.065, 0.06], [0.06, 0.13], [0, 0.13]], 18), 0x2c2434, s * 0.085, 0, 0.015, { s: [1, 1, 1.25] });
  }
  add(ball(0.02, 10), tongue ? 0x7c2b3a : 0xb5485a, 0, 0.625, 0.262, { s: tongue ? [1.5, 1.2, 0.5] : [1.5, 0.45, 0.5] }); if (tongue) add(ball(0.02, 10), 0xff7f90, 0, 0.605, 0.272, { s: [1.05, 1.5, 0.5] });
  add(tube(0.1, 0.13, 0.2), top, 0, 0.4, 0); add(turn([[0.1, 0.12], [0.2, 0], [0.19, -0.01], [0, 0.03]], 18), skirt, 0, 0.25, 0); add(star(0.045, 0.01), 0xffd24a, 0, 0.42, 0.125);
  for (const [i, h] of arms.entries()) { const s = i ? -1 : 1; p.push(limb([s * 0.11, 0.46, 0], h, 0.042, top)); add(ball(0.05, 12), skin, ...h); }
  return { plain: [...p, ...props] };
}
/** A guitar lying across somebody's middle, neck up to the right. */
const guitar = (body, k = 1) => { const a = 0.55, at = (d, z = 0.17) => [Math.cos(a) * d, 0.32 + Math.sin(a) * d, z]; return [[ball(0.13), body, ...at(-0.1), { s: [1.05 * k, 0.95 * k, 0.32] }], [ball(0.095), body, ...at(0.06), { s: [k, k, 0.34] }], [slab(0.42 * k, 0.034, 0.03), 0x8a5636, ...at(0.27), { r: [0, 0, a] }], [slab(0.09, 0.06, 0.034), 0x2c2434, ...at(0.27 + 0.24 * k), { r: [0, 0, a] }], [tube(0.032, 0.032, 0.01), 0x2c2434, ...at(0.02, 0.208), { r: [Math.PI / 2, 0, 0] }], [slab(0.3, 0.008, 0.006), 0xfff2d0, ...at(0.1, 0.212), { r: [0, 0, a] }]]; };
const drums = () => { const p = []; const skinned = (x, y, z, r, h, c, o) => { p.push([tube(r, r, h, 26), c, x, y, z, o], [tube(r * 0.94, r * 0.94, h * 1.06, 26), 0xfff4de, x, y, z, o], [new T.TorusGeometry(r, 0.012, 6, 26), 0xe5b04e, x, y + (o ? 0 : h / 2), z + (o ? h / 2 : 0), o ? {} : { r: [Math.PI / 2, 0, 0] }]); }; skinned(0, 0.17, 0.33, 0.17, 0.2, 0x2f8f8a, { r: [Math.PI / 2, 0, 0] }); skinned(-0.27, 0.27, 0.22, 0.1, 0.1, 0x2f8f8a); skinned(0.27, 0.27, 0.22, 0.1, 0.1, 0x2f8f8a); for (const s of [-1, 1]) p.push([tube(0.012, 0.012, 0.26, 8), 0x9a8f98, s * 0.27, 0.13, 0.22], [tube(0.008, 0.008, 0.56, 8), 0x9a8f98, s * 0.44, 0.28, 0.12], [new T.ConeGeometry(0.13, 0.03, 24), 0xf0b83e, s * 0.44, 0.56, 0.12, { r: [0.15, 0, s * -0.2] }]); for (const s of [-1, 1]) p.push(limb([s * 0.2, 0.44, 0.17], [s * 0.1, 0.56, 0.36], 0.011, 0xd9a066)); return p; };

/** Somebody familiar, sitting up with a paw raised. */
const cat = (c, eye) => [[ball(0.2, 24), c, 0, 0.2, -0.02, { s: [1, 1.08, 0.95] }], [ball(0.15), c, 0, 0.36, 0], [ball(0.23, 28), c, 0, 0.62, 0.03, { s: [1.08, 0.92, 0.95] }], ...[-1, 1].flatMap((s) => [[new T.ConeGeometry(0.085, 0.17, 14), c, s * 0.15, 0.84, 0.01, { r: [0, 0, s * -0.28], s: [1, 1, 0.6] }], [ball(0.048, 14), eye, s * 0.095, 0.63, 0.222, { s: [1, 1.1, 0.5], r: [0, s * 0.4, 0] }], [ball(0.022, 10), INK, s * 0.098, 0.63, 0.244, { s: [0.7, 1.5, 0.5] }], [ball(0.07, 14), c, s * 0.1, 0.04, 0.14, { s: [1, 0.7, 1.3] }]]), limb([0.13, 0.36, 0.07], [0.22, 0.56, 0.17], 0.05, c), limb([-0.1, 0.32, 0.1], [-0.09, 0.08, 0.17], 0.05, c), [ball(0.02, 10), 0xd98a90, 0, 0.58, 0.25, { s: [1.2, 0.8, 0.6] }], [new T.TorusGeometry(0.14, 0.022, 8, 22), 0xc8402f, 0, 0.45, 0.02, { r: [Math.PI / 2 + 0.1, 0, 0] }], [ball(0.035, 12), 0xffe08a, 0, 0.42, 0.165], [new T.TubeGeometry(new T.CatmullRomCurve3([V(0.1, 0.07, -0.12), V(0.3, 0.08, -0.1), V(0.32, 0.28, -0.12), V(0.25, 0.36, -0.12)]), 16, 0.04, 10), c]];

/**
 * Everybody. `at` is whose shelf they live on and where; `boxed` means they start
 * out sealed in a blind box. `tall` is how high they stand, in the room's units.
 */
export const FIGURES = [
  { id: 'sip', name: 'The one with the coffee', note: 'Says it’s decaf. It isn’t decaf.', at: ['sill', 0], make: () => glower({ hip: [0, 0.17, -0.06], head: [0, 0.66, -0.02], hands: [[0.09, 0.4, 0.25], [-0.09, 0.4, 0.25]], feet: [[0.17, 0.07, 0.36], [-0.17, 0.07, 0.36]] }, cup(0, 0.32, 0.29, 0.95)) },
  { id: 'hug', name: 'The one with the star', note: 'Found it on the floor. Won’t be giving it back.', at: ['sill', 2], make: () => glower({ hip: [0, 0.32, 0], head: [0, 0.8, 0], hands: [[0.2, 0.44, 0.25], [-0.2, 0.44, 0.25]], feet: [[0.1, 0.07, 0.03], [-0.1, 0.07, 0.03]] }, [[star(0.23, 0.06), 0xffcf4a, 0, 0.42, 0.24, { r: [-0.1, 0, 0.12] }]]) },
  { id: 'flip', name: 'The one upside down', note: 'He says the room makes more sense this way.', at: ['sill', 4], make: () => glower({ hip: [0, 0.72, 0], head: [0, 0.28, 0.02], hands: [[0.27, 0.05, 0.06], [-0.27, 0.05, 0.06]], feet: [[0.17, 1.06, 0.14], [-0.2, 1.0, -0.1]], flip: true }) },
  { id: 'nap', name: 'The one who is asleep', note: 'Do not disturb. Theo disturbs him.', at: ['sill', 6], make: () => glower({ hip: [0.2, 0.17, 0], head: [-0.27, 0.27, 0.04], hands: [[-0.1, 0.14, 0.2], [-0.02, 0.2, 0.18]], feet: [[0.52, 0.12, 0.06], [0.52, 0.14, -0.06]], shut: true }, [[ball(0.26), 0xfff2de, -0.32, 0.09, 0, { s: [1, 0.36, 0.85] }], [new T.CapsuleGeometry(0.205, 0.32, 8, 20), 0x3f7f82, 0.28, 0.13, 0, { r: [0, 0, Math.PI / 2], s: [1, 1, 1] }], [new T.TorusGeometry(0.19, 0.03, 8, 22), 0xf0b04a, 0.1, 0.13, 0, { r: [0, Math.PI / 2, 0], s: [1.05, 1.05, 1] }]]) },
  { id: 'mug', name: 'The one in the mug', note: 'If he can’t see you, you can’t see him.', at: ['sill', 1], boxed: true, make: () => glower({ hip: [0, 0.27, 0], head: [0, 0.6, 0], hands: [[0.27, 0.6, 0.1], [-0.27, 0.6, 0.1]], feet: [[0.1, 0.07, 0.03], [-0.1, 0.07, 0.03]] }, [[turn([[0.29, 0], [0.3, 0.38], [0.27, 0.42], [0, 0.42], [0, 0.38], [0.255, 0.37], [0.265, 0]], 30), 0xd9573f, 0, 0.64, 0], [new T.TorusGeometry(0.1, 0.03, 8, 18), 0xd9573f, 0.35, 0.83, 0]]) },
  { id: 'read', name: 'The one with the book', note: 'He’s on chapter two. He has been since spring.', at: ['sill', 3], boxed: true, make: () => glower({ hip: [0, 0.17, -0.06], head: [0, 0.66, -0.02], hands: [[0.16, 0.36, 0.25], [-0.16, 0.36, 0.25]], feet: [[0.14, 0.07, 0.4], [-0.14, 0.07, 0.4]] }, [-1, 1].flatMap((s) => [[slab(0.19, 0.25, 0.022), 0x5a4a78, s * 0.09, 0.42, 0.3, { r: [-0.5, s * 0.35, 0] }], [slab(0.17, 0.23, 0.03), 0xfff6e2, s * 0.087, 0.425, 0.288, { r: [-0.5, s * 0.35, 0] }]])) },
  { id: 'chin', name: 'The one watching you', note: 'He’d like to know what you’re working on.', at: ['sill', 5], boxed: true, make: () => glower({ hip: [0, 0.16, -0.32], head: [0, 0.4, 0.12], hands: [[0.17, 0.2, 0.29], [-0.17, 0.2, 0.29]], feet: [[0.12, 0.5, -0.5], [-0.1, 0.3, -0.62]] }) },

  { id: 'serrana', name: 'Serrana, vocals', note: 'The Jalapeños. She’s the quiet one.', at: ['shelf', 1], make: () => rocker({ skin: 0xf6cfae, hair: 0xff6fa5, style: 'tails', top: 0x2c2434, skirt: 0xd8433a, tongue: true }, [[tube(0.012, 0.012, 0.5, 8), 0x9a8f98, 0.24, 0.27, 0.22], [tube(0.09, 0.1, 0.02), 0x2c2434, 0.24, 0.01, 0.22], [ball(0.05, 14), 0x4a4452, 0.2, 0.57, 0.22], [tube(0.026, 0.02, 0.12, 10), 0x2c2434, 0.23, 0.51, 0.22, { r: [0, 0, 0.5] }]], [[0.22, 0.47, 0.2], [-0.3, 0.72, 0.1]]) },
  { id: 'poblana', name: 'Poblana, guitar', note: 'The Jalapeños. Knows four chords and one is made up.', at: ['shelf', 2], make: () => rocker({ skin: 0xc98a5e, hair: 0x4fae4a, style: 'bob', top: 0xf2e4c8, skirt: 0x5a3f86, wink: true }, guitar(0xe04a34), [[0.26, 0.47, 0.2], [-0.1, 0.32, 0.23]]) },
  { id: 'cayenne', name: 'Cayenne, drums', note: 'The Jalapeños. The neighbors know her by name.', at: ['shelf', 3], boxed: true, make: () => rocker({ skin: 0xf2c49a, hair: 0xf0432c, style: 'hawk', top: 0xf0a52e, skirt: 0x2c2434 }, drums(), [[0.2, 0.44, 0.17], [-0.2, 0.44, 0.17]]) },
  { id: 'habanera', name: 'Habanera, bass', note: 'The Jalapeños. Hasn’t blinked since the first show.', at: ['shelf', 4], boxed: true, make: () => rocker({ skin: 0x8a5638, hair: 0xff9a2e, style: 'long', top: 0x2f8f8a, skirt: 0xf2e4c8 }, guitar(0x2c2434, 1.18), [[0.29, 0.5, 0.2], [-0.1, 0.32, 0.23]]) },

  ...[['strawberry', 'Snoopy, as a strawberry'], ['scooter', 'Snoopy on a scooter'], ['star-bouquet', 'Snoopy with stars'], ['orange-hat', 'Snoopy in the orange hat'], ['for-you', 'Snoopy, for you'], ['golfer', 'Snoopy at the golf course']].map(([id, name], i) => ({ id, name, note: 'One of my own drawings, on a little stand.', at: i < 4 ? ['ledge', i] : i === 4 ? ['table', 0] : ['sill', 7], drawing: `/images/cutouts/snoopy-${id}.webp`, tall: 0.44 })),

  { id: 'cactus', name: 'A cactus in a hat', note: 'Not from around here, he says. In that hat.', at: ['shelf', 0], tall: 0.36, make: () => ({ plain: [[turn([[0, 0], [0.17, 0], [0.21, 0.2], [0.23, 0.21], [0.23, 0.27], [0.2, 0.27], [0, 0.25]]), 0xd98a5a], [new T.CapsuleGeometry(0.15, 0.32, 8, 20), 0x5c9650, 0, 0.52, 0], limb([0.12, 0.48, 0], [0.27, 0.5, 0], 0.055, 0x5c9650), limb([0.27, 0.5, 0], [0.28, 0.66, 0], 0.055, 0x5c9650), limb([-0.12, 0.42, 0], [-0.25, 0.44, 0], 0.05, 0x5c9650), limb([-0.25, 0.44, 0], [-0.26, 0.55, 0], 0.05, 0x5c9650), ...[-1, 1].map((s) => [ball(0.02, 10), INK, s * 0.055, 0.6, 0.142]), [new T.TorusGeometry(0.03, 0.008, 6, 12, Math.PI), INK, 0, 0.565, 0.147, { r: [0, 0, Math.PI] }], [turn([[0, 0], [0.3, 0.05], [0.31, 0.065], [0.14, 0.04], [0.13, 0.16], [0.06, 0.19], [0, 0.16]]), 0xb0754c, 0, 0.78, 0, { r: [0.05, 0, 0.1] }], [tube(0.14, 0.145, 0.03), 0xc8402f, 0, 0.84, 0, { r: [0.05, 0, 0.1] }]] }) },
  { id: 'rocket', name: 'A very small rocket', note: 'Lands better than I do.', at: ['crate', 0], tall: 0.34, make: () => ({ plain: [[turn([[0, 0], [0.1, 0], [0.17, 0.2], [0.18, 0.45], [0.12, 0.72], [0, 0.95]]), 0xf7ecd8, 0, 0.1, 0], [turn([[0.125, 0.0], [0.07, 0.14], [0, 0.23]]), 0xd9573f, 0, 0.82, 0], [ball(0.075, 16), 0x3f7f82, 0, 0.62, 0.135, { s: [1, 1, 0.5] }], [new T.TorusGeometry(0.075, 0.018, 8, 20), 0xe5b04e, 0, 0.62, 0.15], ...[0, 1, 2].map((i) => { const a = (i / 3) * TAU + 0.5; return [slab(0.04, 0.3, 0.2), 0xd9573f, Math.sin(a) * 0.19, 0.17, Math.cos(a) * 0.19, { r: [0, a, 0] }]; }), [new T.ConeGeometry(0.07, 0.12, 16), 0xffb03a, 0, 0.05, 0, { r: [Math.PI, 0, 0] }]] }) },
  { id: 'jack', name: 'A pocket pumpjack', note: 'Nods at everything. Great listener.', at: ['table', 1], boxed: true, tall: 0.32, make: () => ({ plain: [[slab(0.9, 0.06, 0.34), 0x7d4c3c, 0, 0.03, 0], limb([-0.16, 0.06, 0.09], [0, 0.62, 0.02], 0.028, 0xd9573f), limb([0.16, 0.06, 0.09], [0, 0.62, 0.02], 0.028, 0xd9573f), limb([-0.16, 0.06, -0.09], [0, 0.62, -0.02], 0.028, 0xd9573f), limb([0.16, 0.06, -0.09], [0, 0.62, -0.02], 0.028, 0xd9573f), [slab(0.86, 0.08, 0.07), 0xf0b04a, 0, 0.68, 0, { r: [0, 0, 0.16] }], [ball(0.13, 20), 0xf0b04a, 0.42, 0.72, 0, { s: [0.55, 1.25, 0.5] }], [tube(0.012, 0.012, 0.6, 8), 0x4a4452, 0.45, 0.36, 0], [tube(0.12, 0.12, 0.08), 0x4a4452, -0.34, 0.38, 0, { r: [Math.PI / 2, 0, 0] }], ...[-1, 1].map((s) => [ball(0.018, 8), INK, 0.44 + s * 0.028, 0.77, 0.062])] }) },
  { id: 'gold', name: 'Theo, in gold', note: 'There’s only one of these. He’s unbearable about it.', at: ['clock', 0], boxed: true, secret: true, tall: 0.36, make: () => ({ gold: cat(0xf2b632, 0xfff2b0) }) },
];
export const TALL = 0.34;
