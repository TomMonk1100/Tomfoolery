// Captain Theo, and everyone he goes back for. Feet at y = 0, facing the camera, about 1.7 tall.
import { INK } from './look.js';

const PI = Math.PI, EYE = '#0E0818';
const eyes = (b, x, y, z, gap, r, color = EYE, glow = 0) => { for (const s of [-1, 1]) b.ball(r, { at: [x + s * gap, y, z], color, glow, sides: 8, rings: 6 }); return b; };
const legs = (b, color, gap = 0.16, h = 0.4, r = 0.1) => { for (const s of [-1, 1]) b.cyl(r, r, h, { at: [s * gap, h / 2, 0], color, sides: 7 }).box(r * 2.4, 0.12, r * 3.2, { at: [s * gap, 0.06, 0.06], color: EYE }); return b; };
/** One arm down, one up: they are waving. */
const arms = (b, color, hand, y = 0.95, w = 0.36) => b.cyl(0.075, 0.09, 0.5, { at: [-w - 0.06, y - 0.16, 0], turn: [0, 0, -0.3], color, sides: 6 }).ball(0.1, { at: [-w - 0.15, y - 0.42, 0], color: hand, sides: 7, rings: 5 })
  .cyl(0.09, 0.075, 0.55, { at: [w + 0.14, y + 0.22, 0], turn: [0, 0, -0.55], color, sides: 6 }).ball(0.11, { at: [w + 0.31, y + 0.5, 0], color: hand, sides: 7, rings: 5 });
function human(b, { skin, hair, coat, trim }) {
  legs(b, '#3A3550'); arms(b, coat, skin);
  return b.cyl(0.24, 0.38, 0.72, { at: [0, 0.72, 0], color: coat, sides: 10 }).cyl(0.39, 0.39, 0.09, { at: [0, 0.38, 0], color: trim, sides: 10 }).ring(0.22, 0.08, { at: [0, 1.1, 0], turn: [PI / 2, 0, 0], color: trim, sides: 12 }).ball(0.33, { at: [0, 1.4, 0], color: skin, sides: 14 }).ball(0.36, { at: [0, 1.45, -0.05], color: hair, sides: 14, arc: PI * 0.48, turn: [-0.35, 0, 0] });
}
const WHO = {
  bramble(b) { // the lighthouse goat
    legs(b, '#CDBFA8'); arms(b, '#2E6F86', INK.bone);
    b.cyl(0.26, 0.4, 0.74, { at: [0, 0.74, 0], color: '#2E6F86', sides: 10 }).box(0.1, 0.5, 0.06, { at: [0, 0.78, 0.36], color: INK.brass }).ball(0.31, { at: [0, 1.38, 0], color: INK.bone }).ball(0.2, { at: [0, 1.28, 0.25], size: [0.9, 0.8, 1], color: '#D8C6A6' }).cyl(0.02, 0.1, 0.34, { at: [0, 1.02, 0.3], turn: [PI, 0, 0], color: '#B8A68A', sides: 5 });
    for (const s of [-1, 1]) b.pipe([[s * 0.14, 1.62, 0], [s * 0.28, 1.86, -0.05], [s * 0.46, 1.8, -0.1]], 0.06, { color: INK.copper, sides: 6, steps: 4 }).ball(0.13, { at: [s * 0.38, 1.42, 0], size: [1.5, 0.5, 0.6], color: '#CDBFA8', sides: 7, rings: 5 });
    b.box(0.2, 0.3, 0.2, { at: [-0.52, 0.42, 0.1], color: INK.brass }).box(0.13, 0.19, 0.21, { at: [-0.52, 0.42, 0.11], color: INK.ember, glow: 1 }); eyes(b, 0, 1.44, 0.27, 0.13, 0.05);
  },
  marlow(b) { // a heron who used to guide ships in
    for (const s of [-1, 1]) b.cyl(0.035, 0.035, 0.75, { at: [s * 0.11, 0.37, 0], color: INK.ember, sides: 5 }).box(0.16, 0.05, 0.3, { at: [s * 0.11, 0.03, 0.08], color: INK.ember });
    b.ball(0.36, { at: [0, 0.98, 0], size: [0.9, 1, 1.1], color: '#8FA4C4' }).ball(0.22, { at: [0, 0.98, 0.26], color: INK.bone }).pipe([[0, 1.2, 0.1], [0.1, 1.5, 0.22], [0, 1.78, 0.1]], 0.09, { color: '#C6D2E6', sides: 7 }).ball(0.19, { at: [0, 1.86, 0.1], color: INK.bone }).cyl(0, 0.07, 0.62, { at: [0, 1.82, 0.5], turn: [PI / 2, 0, 0], color: INK.ember, sides: 6 }).cyl(0.2, 0.22, 0.13, { at: [0, 2.02, 0.06], color: '#1E2A50', sides: 10 }).box(0.16, 0.04, 0.22, { at: [0, 1.97, 0.28], color: EYE });
    b.ball(0.2, { at: [0.42, 1.24, 0], size: [0.5, 1.9, 0.4], turn: [0, 0, -0.7], color: '#6E84AC', sides: 8, rings: 6 }); eyes(b, 0, 1.9, 0.22, 0.1, 0.035);
  },
  fig(b) { // a bat with a slate
    legs(b, '#4A3550', 0.13, 0.3, 0.07).ball(0.34, { at: [0, 0.72, 0], color: '#6A4A78' }).ball(0.22, { at: [0, 0.68, 0.18], color: '#C9A6B8' }).ball(0.32, { at: [0, 1.24, 0], color: '#6A4A78' });
    for (const s of [-1, 1]) b.cyl(0, 0.17, 0.52, { at: [s * 0.23, 1.66, 0], turn: [0, 0, -s * 0.25], color: '#6A4A78', sides: 4 }).cyl(0, 0.1, 0.36, { at: [s * 0.23, 1.62, 0.08], turn: [0, 0, -s * 0.25], color: '#FF9BC8', sides: 4 }).plate([[s * 0.24, 0.95], [s * 0.95, 1.35], [s * 0.86, 0.95], [s * 0.66, 0.85], [s * 0.56, 0.55], [s * 0.3, 0.55]], 0.05, { color: '#3E2A52' }).ring(0.12, 0.03, { at: [s * 0.13, 1.28, 0.3], color: INK.brass, sides: 12 });
    b.box(0.42, 0.32, 0.05, { at: [-0.3, 0.55, 0.38], color: '#1E3A3A' }).box(0.26, 0.04, 0.02, { at: [-0.3, 0.6, 0.42], color: INK.bone }).box(0.18, 0.04, 0.02, { at: [-0.33, 0.5, 0.42], color: INK.bone }); eyes(b, 0, 1.28, 0.29, 0.13, 0.05);
  },
  juno(b) { human(b, { skin: '#8A5638', hair: '#2A1830', coat: INK.ember, trim: INK.bone }).cyl(0.05, 0.05, 0.5, { at: [0.68, 1.62, 0], color: INK.iron, sides: 5 }).ball(0.16, { at: [0.68, 1.95, 0], color: INK.acid, glow: 1, sides: 9, rings: 6 }).ball(0.14, { at: [0.22, 1.72, -0.1], color: '#2A1830', sides: 8, rings: 6 }).ball(0.14, { at: [-0.22, 1.72, -0.1], color: '#2A1830', sides: 8, rings: 6 }); eyes(b, 0, 1.4, 0.3, 0.12, 0.045); },
  moss(b) { // a tortoise with a garden on his back
    for (const s of [-1, 1]) b.cyl(0.14, 0.17, 0.3, { at: [s * 0.24, 0.15, 0.05], color: '#6E8A4A', sides: 8 }); arms(b, '#6E8A4A', '#8AA65C', 0.82, 0.36);
    b.ball(0.48, { at: [0, 0.74, -0.14], size: [1, 1.05, 0.85], color: '#5A4A32' }).ball(0.36, { at: [0, 0.68, 0.14], color: '#C9B878' }).ball(0.27, { at: [0, 1.34, 0.12], color: '#8AA65C' });
    for (const [x, y, c] of [[-0.34, 1.16, '#3F8A4A'], [0.3, 1.2, '#3F8A4A'], [0, 1.24, '#57A85C']]) b.ball(0.2, { at: [x, y, -0.32], color: c, sides: 7, rings: 5 }); b.cyl(0.02, 0.03, 0.4, { at: [0.22, 1.45, -0.34], color: '#3F8A4A', sides: 4 }).ball(0.1, { at: [0.22, 1.68, -0.34], color: '#FF7AB5', sides: 7, rings: 5 });
    b.cyl(0.05, 0.42, 0.2, { at: [0, 1.6, 0.1], color: '#D9B25A', sides: 12 }); eyes(b, 0, 1.4, 0.34, 0.11, 0.04);
  },
  wren(b) { human(b, { skin: '#E0A680', hair: '#B3403A', coat: '#2E8A86', trim: INK.acid }).pipe([[0.64, 1.45, 0], [0.9, 2, 0], [0.8, 2.5, -0.1]], 0.02, { color: INK.bone, sides: 3 }).plate([[0, -0.36], [0.27, 0], [0, 0.3], [-0.27, 0]], 0.05, { at: [0.8, 2.75, -0.1], turn: [0, 0, -0.3], color: INK.acid }).box(0.9, 0.12, 0.06, { at: [-0.34, 1.14, -0.2], turn: [0, 0, 0.3], color: INK.acid }); eyes(b, 0, 1.4, 0.3, 0.12, 0.045); },
  clove(b) { human(b, { skin: '#C98A5E', hair: '#4A2A20', coat: INK.bone, trim: '#B34A3A' }).cyl(0.24, 0.2, 0.22, { at: [0, 1.8, 0], color: INK.bone, sides: 10 }).ball(0.27, { at: [0, 1.95, 0], size: [1, 0.6, 1], color: '#FFFFFF', sides: 10, rings: 6 }).ball(0.2, { at: [-0.52, 0.55, 0.16], size: [1.5, 0.7, 0.9], color: '#D08A3A', sides: 9, rings: 6 }); eyes(b, 0, 1.4, 0.3, 0.12, 0.045); },
  dusty(b) { // a raccoon; everything has a price
    legs(b, '#3A3240'); arms(b, '#7A7488', EYE);
    b.ball(0.38, { at: [0, 0.74, 0], size: [1, 1.1, 0.9], color: '#7A7488' }).box(0.6, 0.5, 0.12, { at: [0, 0.72, 0.3], color: '#8A5A2E' }).box(0.16, 0.14, 0.05, { at: [-0.14, 0.82, 0.38], color: INK.cyan, glow: 0.5 }).box(0.16, 0.14, 0.05, { at: [0.14, 0.64, 0.38], color: INK.brass }).ball(0.34, { at: [0, 1.36, 0], color: '#8E889C' }).ball(0.17, { at: [0, 1.26, 0.24], color: INK.bone }).ball(0.05, { at: [0, 1.31, 0.4], color: EYE, sides: 6, rings: 4 });
    for (const s of [-1, 1]) b.ball(0.13, { at: [s * 0.14, 1.41, 0.23], size: [1.2, 0.8, 0.8], color: '#2A2232', sides: 8, rings: 6 }).cyl(0.02, 0.13, 0.24, { at: [s * 0.24, 1.68, 0], color: '#7A7488', sides: 5 });
    for (let i = 0; i < 5; i++) b.ball(0.16 - i * 0.012, { at: [-0.4 - i * 0.14, 0.4 + i * 0.18, -0.2], color: i % 2 ? '#2A2232' : '#8E889C', sides: 7, rings: 5 }); eyes(b, 0, 1.43, 0.34, 0.13, 0.04, INK.bone);
  },
  vesper(b) { // an owl, on nights
    for (const s of [-1, 1]) b.box(0.16, 0.08, 0.26, { at: [s * 0.15, 0.04, 0.08], color: INK.ember });
    b.ball(0.44, { at: [0, 0.68, 0], size: [0.95, 1.3, 0.9], color: '#B9A58A' }).ball(0.3, { at: [0, 0.6, 0.2], size: [1, 1.3, 0.8], color: '#FFFFFF' }).box(0.08, 0.26, 0.04, { at: [0, 0.72, 0.46], color: '#E0485A' }).box(0.26, 0.08, 0.04, { at: [0, 0.72, 0.46], color: '#E0485A' }).ball(0.38, { at: [0, 1.36, 0], color: '#CDBBA2' });
    for (const s of [-1, 1]) b.coin(0.17, 0.08, { at: [s * 0.16, 1.4, 0.32], color: INK.bone, sides: 14 }).coin(0.09, 0.1, { at: [s * 0.16, 1.4, 0.35], color: INK.acid, glow: 0.4, sides: 10 }).cyl(0, 0.08, 0.24, { at: [s * 0.26, 1.74, 0], turn: [0, 0, -s * 0.4], color: '#B9A58A', sides: 4 });
    b.cyl(0, 0.06, 0.14, { at: [0, 1.28, 0.4], turn: [PI, 0, 0], color: INK.ember, sides: 4 }).box(0.44, 0.14, 0.3, { at: [0, 1.76, 0], color: '#FFFFFF' }).ball(0.2, { at: [0.46, 1.05, 0], size: [0.5, 1.7, 0.5], turn: [0, 0, -0.7], color: '#9A8870', sides: 8, rings: 6 }); eyes(b, 0, 1.4, 0.4, 0.16, 0.035);
  },
  tansy(b) { human(b, { skin: '#F0C8A0', hair: '#C9C4D8', coat: '#6A4AA8', trim: INK.brass }).ring(0.12, 0.03, { at: [0.12, 1.4, 0.32], color: INK.brass, sides: 12 }).coin(0.19, 0.08, { at: [-0.52, 0.52, 0.14], color: INK.brass, sides: 14 }).coin(0.14, 0.1, { at: [-0.52, 0.52, 0.15], color: INK.bone, glow: 0.3, sides: 12 }).ball(0.16, { at: [0, 1.82, -0.1], color: '#C9C4D8', sides: 8, rings: 6 }); eyes(b, 0, 1.4, 0.3, 0.12, 0.045); },
  biscuit(b) { // somebody's toaster, and brave
    legs(b, INK.iron, 0.2, 0.42, 0.06); arms(b, INK.iron, INK.brass, 0.95, 0.44);
    b.box(0.95, 0.78, 0.6, { at: [0, 0.84, 0], color: '#D06A4A' }).box(1, 0.1, 0.64, { at: [0, 0.5, 0], color: INK.iron }).box(0.66, 0.34, 0.06, { at: [0, 0.94, 0.3], color: '#101028' }).box(0.28, 0.24, 0.14, { at: [-0.2, 1.28, 0], color: '#D9A85A' }).box(0.28, 0.16, 0.14, { at: [0.2, 1.25, 0], color: '#D9A85A' }).cyl(0.02, 0.02, 0.4, { at: [0.4, 1.4, 0], color: INK.iron, sides: 4 }).ball(0.08, { at: [0.4, 1.62, 0], color: INK.cyan, glow: 1, sides: 7, rings: 5 });
    for (const s of [-1, 1]) b.box(0.13, 0.15, 0.04, { at: [s * 0.16, 0.96, 0.35], color: INK.cyan, glow: 1 });
  },
  cinder(b) { // one of them, once
    b.ball(0.42, { at: [0, 0.74, 0], size: [0.9, 1.2, 0.8], color: '#2A1E3A' }); for (let i = 0; i < 7; i++) { const a = PI * (0.05 + i * 0.15); b.cyl(0, 0.13, 0.5, { at: [Math.cos(a) * 0.46, 0.9 + Math.sin(a) * 0.5, -0.05], turn: [0, 0, a - PI / 2], color: '#2A1E3A', sides: 4 }); }
    legs(b, '#2A1E3A', 0.14, 0.34, 0.08).coin(0.15, 0.08, { at: [0, 1, 0.33], color: INK.ember, glow: 1, sides: 12 }).coin(0.06, 0.1, { at: [0, 1, 0.35], color: EYE, sides: 8 }).ring(0.34, 0.09, { at: [0, 0.62, 0.02], turn: [PI / 2, 0, 0], color: INK.ember, sides: 14 }).box(0.16, 0.4, 0.07, { at: [0.2, 0.42, 0.3], color: INK.ember });
  },
};
export function person(b, id) { (WHO[id] ?? WHO.juno)(b); return b; }

const FUR = '#1C1530', FUR2 = '#2B2146', HAT = '#22346E';
/** Theo's head: a black cat with green eyes and a captain's hat he did not ask permission for. About 1 wide, centred. */
export function theoHead(b) {
  b.ball(0.5, { size: [1.06, 0.9, 0.9], color: FUR, sides: 20, rings: 14 }).ball(0.22, { at: [0, -0.16, 0.33], size: [1.15, 0.72, 0.8], color: FUR2, sides: 12 }).cyl(0.02, 0.06, 0.06, { at: [0, -0.08, 0.52], turn: [PI, 0, 0], color: '#FF9BB0', sides: 4 });
  for (const s of [-1, 1]) {
    b.cyl(0, 0.2, 0.44, { at: [s * 0.33, 0.45, 0], turn: [0, 0, -s * 0.28], color: FUR, sides: 4 }).cyl(0, 0.11, 0.28, { at: [s * 0.325, 0.43, 0.09], turn: [0, 0, -s * 0.28], color: '#C25A84', sides: 4 });
    for (const k of [-1, 1]) b.cyl(0.006, 0.01, 0.42, { at: [s * 0.42, -0.16 + k * 0.05, 0.38], turn: [0, 0, PI / 2 + k * s * 0.16], color: '#BDB2D8', sides: 3 });
  }
  return b.cyl(0.36, 0.3, 0.2, { at: [0, 0.46, 0.02], turn: [0.14, 0, 0], color: INK.bone, sides: 18 }).cyl(0.315, 0.315, 0.11, { at: [0, 0.38, 0.03], turn: [0.14, 0, 0], color: HAT, sides: 18 }).ball(0.3, { at: [0, 0.345, 0.17], size: [1, 0.16, 0.85], color: EYE, sides: 14, rings: 6 }).coin(0.085, 0.06, { at: [0, 0.45, 0.345], color: INK.gold, glow: 0.35, sides: 10 });
}
/** His eyes, apart, so they can blink and look. */
export const theoEyes = (b) => { for (const s of [-1, 1]) b.ball(0.125, { at: [s * 0.2, 0.05, 0.37], size: [1, 1, 0.6], color: '#9CFF6B', glow: 0.22, sides: 14, rings: 9 }).ball(0.05, { at: [s * 0.2, 0.05, 0.435], size: [0.62, 1.75, 0.5], color: EYE, sides: 8, rings: 6 }).ball(0.022, { at: [s * 0.2 + 0.035, 0.1, 0.46], color: '#FFFFFF', glow: 1, sides: 6, rings: 4 }); return b; };
/** The rest of him, sitting: for the moments when he is not behind glass. Seat at y = 0. */
export function theoBody(b) {
  b.ball(0.46, { at: [0, 0.4, -0.06], size: [0.95, 1.05, 0.95], color: FUR, sides: 16 }).cyl(0.24, 0.42, 0.72, { at: [0, 0.72, 0], color: HAT, sides: 14 }).ball(0.17, { at: [0, 0.98, 0.17], color: INK.bone, sides: 10, rings: 7 }).cyl(0.43, 0.43, 0.08, { at: [0, 0.38, 0], color: INK.gold, sides: 14 });
  for (const y of [0.58, 0.76]) for (const s of [-1, 1]) b.ball(0.04, { at: [s * 0.1, y, 0.36 - (y - 0.5) * 0.35], color: INK.gold, sides: 6, rings: 4 });
  for (const s of [-1, 1]) b.cyl(0.085, 0.1, 0.62, { at: [s * 0.17, 0.3, 0.33], turn: [-0.12, 0, 0], color: FUR, sides: 8 }).ball(0.12, { at: [s * 0.17, 0.05, 0.42], size: [1, 0.7, 1.3], color: FUR2, sides: 9, rings: 6 }).box(0.26, 0.08, 0.2, { at: [s * 0.27, 1.02, 0], turn: [0, 0, -s * 0.35], color: INK.gold });
  return b;
}
export const theoTail = (b) => b.pipe([[0, 0, 0], [0.34, -0.08, 0.04], [0.66, 0.06, 0.1], [0.84, 0.4, 0.1], [0.72, 0.66, 0.08]], 0.085, { color: FUR, sides: 8, steps: 5 });
