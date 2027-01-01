// Sample ship parts, one grid cell = 1 unit. Every part is a function that adds to a Build at (x, y).
import { INK } from './look.js';
const B = INK.brass, C = INK.copper, I = INK.iron, P = '#B9AD98', R = '#B3263F';

export const PARTS = {
  core(b, x, y) { // the cockpit: a brass diving bell with a warm window
    b.ball(0.56, { at: [x, y + 0.08, 0], color: P, sides: 20 }).ring(0.5, 0.07, { at: [x, y - 0.12, 0], turn: [Math.PI / 2, 0, 0], color: B })
      .ring(0.31, 0.075, { at: [x, y + 0.1, 0.44], color: B, sides: 22 }).cyl(0.29, 0.29, 0.1, { at: [x, y + 0.1, 0.45], turn: [Math.PI / 2, 0, 0], color: '#FFCB6B', glow: 0.5, sides: 20 })
      .ball(0.13, { at: [x - 0.05, y + 0.05, 0.5], color: '#1A1026' }).cyl(0, 0.055, 0.12, { at: [x - 0.13, y + 0.17, 0.5], color: '#1A1026', sides: 4 }).cyl(0, 0.055, 0.12, { at: [x + 0.03, y + 0.17, 0.5], color: '#1A1026', sides: 4 })
      .cyl(0.16, 0.22, 0.16, { at: [x, y + 0.62, 0], color: B }).cyl(0.02, 0.02, 0.5, { at: [x + 0.06, y + 0.9, 0], color: I }).ball(0.06, { at: [x + 0.06, y + 1.16, 0], color: INK.magenta, glow: 1 });
  },
  boiler(b, x, y) { // everything touching a boiler runs hot
    b.cyl(0.4, 0.4, 0.86, { at: [x, y, 0], color: C, sides: 18 });
    for (const dy of [-0.34, 0, 0.34]) b.ring(0.41, 0.045, { at: [x, y + dy, 0], turn: [Math.PI / 2, 0, 0], color: B });
    b.box(0.3, 0.34, 0.12, { at: [x, y - 0.02, 0.38], color: I }); for (const dx of [-0.08, 0, 0.08]) b.box(0.035, 0.24, 0.06, { at: [x + dx, y - 0.02, 0.45], color: INK.ember, glow: 1 });
    b.ball(0.4, { at: [x, y + 0.42, 0], size: [1, 0.4, 1], color: B, arc: Math.PI / 2 });
  },
  tank(b, x, y) {
    b.cyl(0.36, 0.36, 0.7, { at: [x, y, 0], color: P, sides: 18 }).ball(0.36, { at: [x, y + 0.35, 0], size: [1, 0.4, 1], color: P }).ball(0.36, { at: [x, y - 0.35, 0], size: [1, 0.4, 1], color: P })
      .box(0.1, 0.56, 0.06, { at: [x, y, 0.35], color: I }).box(0.05, 0.42, 0.05, { at: [x, y - 0.05, 0.385], color: INK.cyan, glow: 0.9 }).ring(0.365, 0.03, { at: [x, y + 0.27, 0], turn: [Math.PI / 2, 0, 0], color: R });
  },
  engine(b, x, y) {
    b.box(0.7, 0.3, 0.66, { at: [x, y + 0.32, 0], color: I }).cyl(0.2, 0.38, 0.6, { at: [x, y - 0.1, 0], color: B, sides: 18, open: true }).cyl(0.17, 0.35, 0.58, { at: [x, y - 0.1, 0], color: '#2A1210', sides: 18 })
      .ring(0.38, 0.04, { at: [x, y - 0.4, 0], turn: [Math.PI / 2, 0, 0], color: INK.ember, glow: 0.7, sides: 20 }).ring(0.27, 0.035, { at: [x, y, 0], turn: [Math.PI / 2, 0, 0], color: C });
  },
  leg(b, x, y, side) {
    const s = side;
    b.box(0.62, 0.34, 0.6, { at: [x, y + 0.3, 0], color: R }).box(0.13, 0.95, 0.15, { at: [x + s * 0.22, y - 0.12, 0.16], turn: [0, 0, s * 0.42], color: P }).box(0.08, 0.7, 0.09, { at: [x + s * 0.02, y - 0.12, 0.16], turn: [0, 0, s * 0.85], color: B })
      .box(0.5, 0.1, 0.42, { at: [x + s * 0.42, y - 0.54, 0.1], color: I }).box(0.34, 0.03, 0.05, { at: [x + s * 0.42, y - 0.52, 0.32], color: INK.acid, glow: 0.8 });
  },
  lamp(b, x, y) { // arc lamp: a weapon that is also a light
    b.box(0.56, 0.3, 0.5, { at: [x, y - 0.32, 0], color: I }).cyl(0.1, 0.14, 0.36, { at: [x, y - 0.05, 0], color: B }).ball(0.25, { at: [x, y + 0.24, 0], color: INK.ice, glow: 0.45 })
      .ring(0.3, 0.035, { at: [x, y + 0.24, 0], color: B }).ring(0.3, 0.035, { at: [x, y + 0.24, 0], turn: [0, Math.PI / 2, 0], color: B });
  },
  cabin(b, x, y) {
    b.box(0.92, 0.84, 0.8, { at: [x, y, 0], color: '#2E6F86' }).box(0.98, 0.1, 0.86, { at: [x, y + 0.38, 0], color: B }).box(0.98, 0.1, 0.86, { at: [x, y - 0.38, 0], color: B });
    for (const dx of [-0.2, 0.2]) b.ring(0.13, 0.035, { at: [x + dx, y, 0.41], color: B }).cyl(0.12, 0.12, 0.05, { at: [x + dx, y, 0.41], turn: [Math.PI / 2, 0, 0], color: '#FFD98A', glow: 0.35 });
  },
};

/** Brass pipes from a boiler to each part it heats. */
export const steamPipe = (b, x0, y0, x1, y1) => b.pipe([[x0, y0, 0.3], [x0, y0, 0.58], [x1, y1, 0.58], [x1, y1, 0.3]], 0.055, { color: B });
