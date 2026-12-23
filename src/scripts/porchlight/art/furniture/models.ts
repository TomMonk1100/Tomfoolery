import type { ItemCatalogId } from '../../room/catalog';
import {
  dim, drum, free, frontShows, legs, lit, metal, mix, paint, pipe, plate, pot, soft, wicker, wood,
  type FacePainter, type Model, type Pen, type Solid,
} from './kit';

const OAK = '#8f5a3b';
const DARK = '#5f3c36';
const PINE = '#b98553';
const LINEN = '#e2c59a';
const BRASS = '#c98b3e';
const IRON = '#40343d';
const CLAY = '#b06042';

const knob = (pen: Pen, x: number, y: number, r = 3.6) => {
  pen.disc(BRASS, x, y, r, r, 1.3);
  pen.oval('#ffe1a0', x - r * 0.3, y - r * 0.3, r * 0.35, r * 0.35);
};
const panel = (pen: Pen, x: number, y: number, w: number, h: number, tone: string) => {
  pen.fill(dim(tone, 0.25), `M${x} ${y}h${w}v${h}h${-w}Z`);
  pen.line(dim(tone, 0.62), 1.6, `M${x} ${y + h}V${y}h${w}`);
  pen.line(lit(tone, 0.5), 1.4, `M${x + w} ${y + 1}v${h - 1}h${-w + 1}`);
};
/** Rows of drawers or doors, each with a pull. */
const fronts = (cols: number, rows: number, tone: string, handle: 'middle' | 'side' = 'middle'): FacePainter => (pen, w, h) => {
  const cw = w / cols, ch = h / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    panel(pen, i * cw + 5, j * ch + 5, cw - 10, ch - 10, tone);
    knob(pen, handle === 'middle' ? (i + 0.5) * cw : i % 2 ? i * cw + 13 : (i + 1) * cw - 13, (j + 0.5) * ch);
  }
};
const slats = (tone: string, step: number, down = true): FacePainter => (pen, w, h) => {
  for (let t = step; t < (down ? w : h) - 2; t += step) {
    pen.line(dim(tone, 0.6), 1.7, down ? `M${t} 0V${h}` : `M0 ${t}H${w}`);
    pen.line(lit(tone, 0.5) + '88', 1, down ? `M${t + 1.8} 0V${h}` : `M0 ${t + 1.8}H${w}`);
  }
};
const stripes = (color: string, step: number, width: number, across = false): FacePainter => (pen, w, h) => {
  for (let t = step / 2; t < (across ? h : w); t += step) {
    pen.fill(color, across ? `M0 ${t}H${w}v${width}H0Z` : `M${t} 0h${width}V${h}h${-width}Z`);
  }
};
const sprigs = (color: string, step = 24): FacePainter => (pen, w, h) => {
  for (let y = step * 0.5, row = 0; y < h + 6; y += step * 0.8, row++) {
    for (let x = row % 2 ? step : step * 0.45; x < w; x += step) {
      pen.fill(color, `M${x} ${y + 6}Q${x - 6} ${y + 2} ${x - 5} ${y - 3}Q${x} ${y} ${x} ${y + 6}Q${x} ${y} ${x + 5} ${y - 4}Q${x + 6} ${y + 2} ${x} ${y + 6}M${x} ${y - 1}l-2.4 -4l2.4 -4l2.4 4Z`);
    }
  }
};
const patches = (tone: string, size: number): FacePainter => (pen, w, h) => {
  const colors = [tone, LINEN, dim(tone, 0.22), '#c58a4e', '#5d7a78', lit(tone, 0.45), '#8b6a7a'];
  const nx = Math.max(1, Math.round(w / size)), ny = Math.max(1, Math.round(h / size));
  const u = w / nx, v = h / ny;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const n = (i * 3 + j * 5 + (i * j) % 3) % colors.length, x = i * u, y = j * v;
    pen.fill(colors[n], `M${x} ${y}h${u}v${v}h${-u}Z`);
    if ((i + j) % 3 === 0) pen.fill(colors[(n + 2) % 7], `M${x + u / 2} ${y + v * 0.2}l${u * 0.3} ${v * 0.3}l${-u * 0.3} ${v * 0.3}l${-u * 0.3} ${-v * 0.3}Z`);
    if ((i + j) % 3 === 1) for (let k = 5; k < u; k += 9) pen.fill(colors[(n + 3) % 7] + 'aa', `M${x + k} ${y}h2.6v${v}h-2.6Z`);
    pen.line('#43283499', 1.3, `M${x} ${y}h${u}M${x} ${y}v${v}`);
    pen.line('#fff0cd77', 0.9, `M${x + 3} ${y + 3}h${u - 6}M${x + 3} ${y + 3}v${v - 6}`);
  }
};
/** Dusk caught in old glass. */
function glass(pen: Pen, path: string, x: number, y: number, w: number, h: number) {
  pen.fill(pen.wash(x, y, w * 0.4, h, '#e9c39a', '#a88c96', '#5f6379', '#4a4a60'), path);
  pen.ctx.save();
  pen.ctx.clip(new Path2D(path));
  pen.fill('#fff2cf66', `M${x + w * 0.5} ${y - 4}h${w * 0.2}L${x + w * 0.1} ${y + h * 0.75}h${-w * 0.2}Z`);
  pen.fill('#fff2cf3d', `M${x + w * 0.8} ${y - 4}h${w * 0.08}L${x + w * 0.38} ${y + h * 0.78}h${-w * 0.08}Z`);
  pen.ctx.restore();
  pen.line('#3a2632', 1.4, path);
}
const arch = (x: number, y: number, w: number, h: number) =>
  `M${x} ${y + h}V${y + w / 2}A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y + w / 2}V${y + h}Z`;
const ellipse = (x: number, y: number, rx: number, ry: number) =>
  `M${x - rx} ${y}A${rx} ${ry} 0 1 1 ${x + rx} ${y}A${rx} ${ry} 0 1 1 ${x - rx} ${y}Z`;

function leafy(pen: Pen, x: number, y: number, size: number, leaf: string, bloom?: string) {
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI * (0.06 + 0.11 * i), r = size * (0.7 + 0.3 * ((i * 7) % 5) / 4);
    const u = x + Math.cos(a) * r, v = y + Math.sin(a) * r;
    pen.line('#39492f', 1.5, `M${x} ${y}Q${x + (u - x) * 0.3} ${v + 4} ${u} ${v}`);
    pen.ctx.save();
    pen.ctx.translate(u, v);
    pen.ctx.rotate(a + Math.PI / 2);
    pen.cut(i % 2 ? leaf : lit(leaf, 0.35), `M0 ${size * 0.16}C${-size * 0.24} 0 ${-size * 0.16} ${-size * 0.2} 0 ${-size * 0.32}C${size * 0.16} ${-size * 0.2} ${size * 0.24} 0 0 ${size * 0.16}Z`, 1.1);
    pen.ctx.restore();
    if (bloom && i % 2 === 0) {
      for (let k = 0; k < 5; k++) pen.oval(k % 2 ? bloom : lit(bloom, 0.4), u + 3.4 * Math.cos(k * 1.26), v - 3 + 3.4 * Math.sin(k * 1.26), 3, 3);
      pen.oval('#6e3e2c', u, v - 3, 1.8, 1.8);
    }
  }
}
const plant = (x: number, y: number, z: number, r: number, h: number, tone: string, leaf: string, size: number, bloom?: string): Solid[] => [
  pot(x, y, z, r, h, tone, 1.3),
  free(x - 1, y - 1, z + h, 2, 2, size * 1.3, (pen, at) => leafy(pen, ...at(x, y, z + h), size, leaf, bloom)),
];
const book = (x: number, y: number, z: number, w: number, d: number, h: number, tone: string) =>
  paint(x, y, z, w, d, h, tone, { faces: { right: (pen, a, b) => { pen.fill('#ecd6ac', `M0 1.5H${a}V${b - 1.5}H0Z`); pen.line('#a98660', 0.8, `M0 ${b / 2}H${a}`); } } });
const wheel = (cx: number, y: number, r: number, tone: string): Solid =>
  free(cx - r, y - 2, 0, 2 * r, 4, 2 * r, (pen, at) => {
    const [x, v] = at(cx, y, r);
    pen.line('#33232e', 5.5, ellipse(x, v, r - 2, r - 2));
    pen.line(tone, 2.6, ellipse(x, v, r - 2, r - 2));
    pen.line(tone, 1.8, `M${x - r + 3} ${v}H${x + r - 3}M${x} ${v - r + 3}V${v + r - 3}`);
    pen.disc(BRASS, x, v, 3, 3, 1.2);
  });

type Maker = (tone: string) => Model;

export const MODELS = {
  // ------------------------------------------------ starters and first shop
  reading_armchair: (c) => ({
    w: 172, d: 150, solids: [
      wood(4, 6, 0, 14, 14, 104, OAK), wood(154, 6, 0, 14, 14, 104, OAK), wood(4, 130, 0, 15, 15, 104, OAK), wood(153, 130, 0, 15, 15, 104, OAK),
      wood(18, 134, 40, 135, 9, 26, OAK),
      ...[40, 66, 92].flatMap((y) => [wood(8, y, 34, 6, 9, 70, DARK), wood(158, y, 34, 6, 9, 70, DARK)]),
      wood(8, 20, 34, 7, 112, 8, OAK), wood(157, 20, 34, 7, 112, 8, OAK),
      soft(20, 22, 60, 132, 118, 34, c, { faces: { top: sprigs(dim(c, 0.4)), front: sprigs(dim(c, 0.4)) } }),
      soft(22, 4, 62, 128, 28, 142, c, { faces: { front: sprigs(dim(c, 0.4)), back: slats(dim(c, 0.3), 26) } }),
      soft(96, 2, 176, 40, 34, 32, LINEN, { faces: { front: stripes('#a4513f', 13, 3), top: stripes('#a4513f', 13, 3) } }),
      wood(-3, 4, 104, 26, 144, 9, lit(OAK, 0.12)), wood(149, 4, 104, 26, 144, 9, lit(OAK, 0.12)),
      soft(82, 34, 94, 58, 20, 46, LINEN, { faces: { front: stripes('#5b7884', 14, 3) } }),
    ],
  }),
  cot_daybed: (c) => ({
    w: 280, d: 150, solids: [
      ...legs(280, 150, 44, 12, OAK), wood(4, 4, 34, 272, 142, 12, OAK),
      ...[4, 262].flatMap((x) => [wood(x, 4, 46, 14, 14, 74, OAK), wood(x, 132, 46, 14, 14, 74, OAK), wood(x + 2, 14, 104, 10, 122, 14, lit(OAK, 0.1)), ...[36, 62, 88, 112].map((y) => wood(x + 4, y, 46, 6, 7, 58, DARK))]),
      soft(20, 10, 46, 240, 132, 28, LINEN, { faces: { front: stripes('#7f8d92', 20, 2.4) } }),
      soft(108, 6, 50, 150, 140, 30, c, { faces: { top: patches(c, 30), front: patches(c, 30) } }),
      soft(28, 26, 74, 52, 92, 24, '#f3e2bf'),
    ],
  }),
  wall_mirror: (c) => ({
    w: 78, d: 8, flat: true, solids: [free(0, 0, 0, 78, 8, 106, (pen, at) => {
      const [x, y] = at(39, 8, 53);
      pen.fill('#22172a55', ellipse(x + 7, y + 9, 40, 52));
      pen.cut(pen.wash(x - 40, y - 50, 70, 100, lit(c, 0.5), c, dim(c, 0.4)), ellipse(x, y, 39, 51), 2.2);
      glass(pen, ellipse(x, y, 29, 41), x - 29, y - 41, 58, 82);
    })],
  }),
  porch_set: (c) => ({
    w: 186, d: 178, top: 62, surface: [94, 128], solids: [
      ...[6, 106].flatMap((x) => [
        ...[[0, 6], [64, 6], [0, 74], [64, 74]].map(([u, y]) => wood(x + u, y, 0, 9, 9, y > 50 ? 86 : 128, dim(c, 0.1))),
        ...[74, 94, 114].map((z) => wood(x + 2, 6, z, 70, 7, 13, c)),
        wood(x, 10, 50, 73, 72, 8, c, { faces: { top: slats(c, 13, false) } }),
        soft(x + 5, 16, 58, 62, 64, 13, '#c58a4e', { faces: { top: stripes('#8a4336', 15, 4), front: stripes('#8a4336', 15, 4) } }),
        wood(x - 3, 10, 86, 13, 74, 6, lit(c, 0.12)), wood(x + 63, 10, 86, 13, 74, 6, lit(c, 0.12)),
      ]),
      ...[[62, 104], [118, 104], [62, 160], [118, 160]].map(([x, y]) => wood(x, y, 0, 8, 8, 56, dim(c, 0.12))),
      wood(56, 98, 54, 76, 76, 8, lit(c, 0.08), { faces: { top: slats(c, 15) } }),
    ],
  }),
  potted_plant: (c) => ({ w: 48, d: 48, flat: true, solids: plant(24, 24, 0, 18, 30, CLAY, c, 30) }),

  // ---------------------------------------------------------------- tables
  writing_desk: (c) => ({
    w: 186, d: 88, top: 134, solids: [
      ...legs(186, 88, 86, 11, dim(c, 0.12)),
      wood(8, 6, 84, 52, 74, 40, c, { faces: { front: fronts(1, 2, c), back: slats(c, 18) } }),
      wood(126, 6, 84, 52, 74, 40, c, { faces: { front: fronts(1, 2, c), back: slats(c, 18) } }),
      wood(60, 8, 112, 66, 66, 12, dim(c, 0.12)),
      wood(0, 0, 124, 186, 88, 10, lit(c, 0.12), { faces: { top: (pen) => {
        pen.fill('#6d5a4c66', 'M58 34h78v42h-78Z');
        pen.cut('#f3dfb6', 'M66 38l54 -4l4 34l-54 4Z', 1.2);
        for (let i = 0; i < 4; i++) pen.line('#806a62', 1, `M72 ${45 + i * 6}l${i === 3 ? 20 : 42} -3`);
        pen.cut('#f8ebcd', 'M130 48l30 -8l5 22l-30 8Z', 1.1);
        pen.line('#a5483b', 2.2, 'M112 64L146 44');
      } } }),
      wood(6, 0, 134, 174, 24, 46, c, { faces: { front: (pen, w, h) => {
        for (let i = 0; i < 5; i++) {
          const x = 5 + i * (w - 6) / 5, u = (w - 6) / 5 - 5;
          pen.fill('#32202b', `M${x} 6h${u}v${h - 11}h${-u}Z`);
          if (i !== 2) pen.cut(i % 2 ? '#e9d2a5' : '#d89f72', `M${x + 4} ${h - 5}V${17 + i * 2}l${u - 9} -4V${h - 5}Z`, 1);
          else knob(pen, x + u / 2, h / 2 + 4);
          pen.line(lit(c, 0.6), 1.5, `M${x} ${h - 5}h${u}`);
        }
      }, back: slats(c, 22) } }),
      pot(166, 58, 134, 8, 13, '#3d4f66', 1.1),
      free(160, 52, 147, 12, 12, 30, (pen, at) => {
        const [x, y] = at(166, 58, 146);
        pen.cut('#efe0bd', `M${x} ${y}Q${x + 2} ${y - 24} ${x + 18} ${y - 38}Q${x + 17} ${y - 16} ${x + 2} ${y - 2}Z`, 1.2);
      }),
    ],
  }),
  pedestal_table: (c) => ({
    w: 172, d: 172, top: 132, round: true, solids: [
      wood(26, 80, 0, 120, 14, 10, DARK), wood(80, 26, 0, 14, 120, 10, DARK),
      drum(86, 86, 10, 13, 92, OAK, 0.7),
      free(4, 4, 100, 164, 164, 32, (pen, at) => {
        // One continuous cloth. The hem dips between folds.
        const [x, y] = at(86, 86, 132), r = 84, k = 0.4;
        let hem = '';
        for (let i = 0; i <= 12; i++) {
          const a = Math.PI * i / 12, u = x + Math.cos(a) * (r + 3), v = y + Math.sin(a) * r * k + 34;
          hem += i ? `Q${x + Math.cos(a - Math.PI / 24) * (r + 9)} ${y + Math.sin(a - Math.PI / 24) * (r + 5) * k + 50} ${u} ${v}` : `L${u} ${v}`;
        }
        const cloth = `M${x - r} ${y}A${r} ${r * k} 0 0 1 ${x + r} ${y}${hem}Z`;
        pen.cut(pen.wash(x - r, y, 2 * r, 20, lit(c, 0.25), c, dim(c, 0.4)), cloth, 2.1);
        for (let i = 1; i < 12; i++) {
          const a = Math.PI * i / 12;
          pen.ink(i % 2 ? dim(c, 0.55) : lit(c, 0.55), 2.4, [x + Math.cos(a) * r, y + Math.sin(a) * r * k + 3, x + Math.cos(a) * r, y + Math.sin(a) * r * k + 14, x + Math.cos(a) * (r + 2), y + Math.sin(a) * r * k + 24, x + Math.cos(a) * (r + 3), y + Math.sin(a) * r * k + 34]);
        }
        pen.disc(pen.wash(x - r, y, r * 2, 0, lit(c, 0.52), lit(c, 0.2)), x, y, r, r * k, 1.5);
        pen.line(LINEN, 3, ellipse(x, y, r * 0.86, r * k * 0.86));
        pen.line(LINEN, 1.2, ellipse(x, y, r * 0.77, r * k * 0.77));
        pen.grain(cloth, 0.3);
      }),
    ],
  }),
  sewing_table: (c) => ({
    w: 184, d: 88, top: 128, solids: [
      ...[14, 154].map((x) => free(x, 8, 0, 14, 70, 114, (pen, at) => {
        const q = (y: number, z: number) => at(x + 7, y, z).map((n) => n.toFixed(1)).join(' ');
        for (const [color, width] of [['#2b1f2a', 7], ['#5a4a53', 3]] as const) {
          pen.line(color, width, `M${q(8, 0)}C${q(20, 40)} ${q(20, 70)} ${q(8, 112)}M${q(78, 0)}C${q(64, 40)} ${q(64, 70)} ${q(78, 112)}M${q(14, 30)}L${q(72, 78)}M${q(72, 30)}L${q(14, 78)}`);
        }
      })),
      metal(26, 30, 12, 130, 34, 5, IRON, { faces: { top: slats(IRON, 12) } }),
      wheel(132, 24, 34, '#6b5860'),
      wood(0, 0, 116, 184, 88, 12, lit(c, 0.1), { faces: { top: (pen) => { pen.line(BRASS, 2, 'M20 78H164'); for (let i = 0; i < 15; i++) pen.line('#5a352c', 1, `M${24 + i * 9.6} 78v-4`); } } }),
      wood(8, 6, 92, 44, 78, 23, c, { faces: { front: fronts(1, 1, c) } }),
      paint(46, 30, 128, 104, 30, 10, '#2b2630', { faces: { front: (pen, w) => pen.line(BRASS, 1.5, `M6 5H${w - 6}`) } }),
      free(48, 34, 138, 100, 22, 62, (pen, at) => {
        plate(pen, at, 48, 45, 138, () => {
        const x = 0, y = 0;
        const body = `M${x + 78} ${y + 8}V${y - 30}Q${x + 74} ${y - 36} ${x + 60} ${y - 34}L${x + 26} ${y - 34}V${y - 12}H${x + 8}V${y - 46}Q${x + 10} ${y - 56} ${x + 24} ${y - 55}L${x + 84} ${y - 52}Q${x + 101} ${y - 48} ${x + 101} ${y - 28}V${y + 10}Z`;
        pen.cut(pen.wash(x, y - 56, 60, 66, '#5a4c56', '#2c2630', '#1f1a24'), body, 1.8);
        pen.line(BRASS, 1.6, `M${x + 26} ${y - 48}C${x + 40} ${y - 38} ${x + 50} ${y - 52} ${x + 64} ${y - 44}S${x + 88} ${y - 34} ${x + 90} ${y - 12}`);
        pen.line('#e6d6b8', 2, `M${x + 16} ${y - 12}V${y + 2}`);
        pen.disc(BRASS, x + 106, y - 24, 6, 15, 1.6);
        pen.cut('#b3523f', `M${x + 50} ${y - 66}h11v13h-11Z`, 1.2);
        pen.ink('#ffe2a8', 1.6, [x + 28, y - 53, x + 44, y - 53, x + 60, y - 52, x + 80, y - 50]);
        });
      }),
      soft(2, 42, 128, 50, 42, 7, '#c58a4e', { faces: { top: sprigs('#8a4336', 16) } }),
    ],
  }),
  potting_bench: (c) => ({
    w: 184, d: 88, top: 128, solids: [
      ...legs(184, 88, 118, 13, c),
      wood(10, 8, 36, 164, 72, 8, PINE, { faces: { top: slats(PINE, 20) } }),
      ...plant(46, 48, 44, 18, 28, CLAY, '#58734a', 17),
      pot(92, 52, 44, 19, 24, '#93513c', 1.3), pot(92, 52, 68, 15, 14, CLAY, 1.2),
      wicker(120, 24, 44, 42, 44, 32, '#b78046'),
      wood(0, 0, 118, 184, 88, 10, PINE, { faces: { top: (pen, w) => { slats(PINE, 22, false)(pen, w, 88); pen.fill('#4a302c88', 'M96 40Q120 28 142 44Q160 60 130 66Q100 70 96 40Z'); } } }),
      paint(2, 2, 128, 180, 7, 92, c, { faces: { front: (pen, w, h) => {
        slats(c, 24)(pen, w, h);
        pen.cut(PINE, `M8 16H${w - 8}v7H8Z`, 1.3);
        // Trowel, twine, seed packet.
        pen.line('#5b3a2e', 5, 'M38 22v20'); pen.cut('#a9a29b', 'M38 74q-11 -16 -7 -32h14q4 16 -7 32Z', 1.4);
        pen.line('#d3a468', 4, ellipse(82, 42, 10, 12)); pen.line('#8a6338', 1, ellipse(82, 42, 7, 9));
        pen.cut('#ecd6a8', 'M122 32h28v38h-28Z', 1.3); pen.oval('#c4603f', 136, 48, 7, 7); pen.line('#52704a', 2, 'M136 55v10');
      }, back: slats(c, 24) } }),
      paint(0, 0, 220, 184, 22, 7, lit(c, 0.1)),
      ...plant(150, 58, 128, 15, 23, CLAY, '#6e8b4e', 20, '#d98a4a'),
    ],
  }),
  tea_trolley: (c) => ({
    w: 92, d: 78, top: 118, solids: [
      wheel(16, 74, 13, '#a58255'), wheel(78, 74, 13, '#a58255'), wheel(16, 6, 13, '#a58255'), wheel(78, 6, 13, '#a58255'),
      ...[[6, 6], [82, 6], [6, 70], [82, 70]].map(([x, y]) => pipe(x + 2, y, 22, 3, 112, BRASS)),
      wood(4, 4, 38, 86, 70, 7, c),
      paint(20, 20, 45, 46, 34, 18, '#ddc196', { faces: { front: stripes('#a4513f', 9, 2) } }),
      wood(0, 0, 110, 92, 78, 8, lit(c, 0.1), { faces: { top: (pen) => { pen.fill('#f2dfba', 'M22 12h48v52h-48Z'); pen.line('#b8644a', 2, 'M27 17h38v42h-38Z'); } } }),
      free(-6, 0, 118, 6, 78, 24, (pen, at) => {
        const a = at(0, 4, 118), b = at(-8, 4, 138), d = at(-8, 74, 138), e = at(0, 74, 118);
        const path = `M${a.join(' ')}L${b.join(' ')}L${d.join(' ')}L${e.join(' ')}`;
        pen.line('#3a2430', 6, path); pen.line(BRASS, 3, path);
      }),
    ],
  }),

  // --------------------------------------------------------------- seating
  rocking_chair: (c) => ({
    w: 92, d: 118, solids: [
      ...[10, 74].map((x) => free(x, -14, 0, 9, 146, 18, (pen, at) => {
        const [a, b] = at(x + 4, -16, 16), [m, n] = at(x + 4, 58, -10), [u, v] = at(x + 4, 134, 14);
        const path = `M${a} ${b}Q${m} ${n} ${u} ${v}`;
        pen.line('#352331', 11, path); pen.line(dim(c, 0.2), 7, path); pen.line(lit(c, 0.5), 1.6, `M${a} ${b - 2}Q${m} ${n - 2} ${u} ${v - 2}`);
      })),
      ...[[10, 14], [74, 14], [10, 90], [74, 90]].map(([x, y]) => paint(x, y, 9, 8, 8, y > 50 ? 98 : 62, dim(c, 0.1))),
      paint(4, 10, 70, 84, 92, 8, c, { faces: { top: slats(c, 14) } }),
      soft(10, 20, 78, 72, 76, 13, '#d7b382', { faces: { top: stripes('#a4513f', 18, 4), front: stripes('#a4513f', 18, 4) } }),
      ...[16, 29, 42, 55, 68].map((x) => paint(x, 11, 91, 5, 5, 96, dim(c, 0.05))),
      paint(6, 8, 78, 9, 10, 122, c), paint(77, 8, 78, 9, 10, 122, c),
      paint(2, 7, 184, 88, 11, 25, lit(c, 0.08), { faces: { front: (pen, w) => { pen.line(LINEN, 2, `M${w / 2 - 10} 16a10 10 0 0 1 20 0Z`); for (let i = 0; i < 5; i++) { const a = Math.PI * (0.1 + i * 0.2); pen.line(LINEN, 1.5, `M${w / 2 - Math.cos(a) * 13} ${14 - Math.sin(a) * 11}l${-Math.cos(a) * 5} ${-Math.sin(a) * 3}`); } } } }),
      paint(2, 16, 107, 12, 94, 6, lit(c, 0.05)), paint(78, 16, 107, 12, 94, 6, lit(c, 0.05)),
    ],
  }),
  loveseat: (c) => ({
    w: 282, d: 96, solids: [
      ...legs(282, 96, 24, 13, DARK, 8),
      soft(6, 4, 22, 270, 90, 40, dim(c, 0.12), { faces: { front: sprigs(dim(c, 0.45)), right: sprigs(dim(c, 0.45)), back: sprigs(dim(c, 0.45)) } }),
      soft(16, 2, 60, 250, 26, 108, c, { faces: { front: sprigs(dim(c, 0.42)), top: sprigs(dim(c, 0.42)), back: sprigs(dim(c, 0.45)) } }),
      soft(30, 26, 60, 110, 70, 27, lit(c, 0.08), { faces: { top: patches(c, 30), front: patches(c, 27) } }),
      soft(142, 26, 60, 110, 70, 27, lit(c, 0.08), { faces: { top: patches(mix(c, '#6d5a7a', 0.3), 30), front: patches(mix(c, '#6d5a7a', 0.3), 27) } }),
      soft(0, 4, 22, 32, 94, 92, c, { faces: { front: sprigs(dim(c, 0.42)), top: sprigs(dim(c, 0.42)), left: sprigs(dim(c, 0.42)) } }),
      soft(250, 4, 22, 32, 94, 92, c, { faces: { front: sprigs(dim(c, 0.42)), top: sprigs(dim(c, 0.42)), right: sprigs(dim(c, 0.42)) } }),
      soft(38, 30, 87, 50, 20, 46, LINEN, { faces: { front: stripes('#5b7884', 13, 3) } }),
      soft(196, 30, 87, 46, 18, 42, '#c58a4e', { faces: { front: sprigs('#7c4334', 17) } }),
    ],
  }),
  church_pew: (c) => ({
    w: 286, d: 86, solids: [
      wood(12, 6, 74, 262, 9, 108, c, { faces: { front: (pen, w, h) => { for (let i = 0; i < 6; i++) panel(pen, 8 + i * (w - 10) / 6, 12, (w - 10) / 6 - 10, h - 34, c); }, back: (pen, w, h) => {
        slats(c, 44)(pen, w, h);
        pen.cut(dim(c, 0.2), `M20 58H${w - 20}v32H20Z`, 1.5);
        for (let i = 0; i < 6; i++) if (i !== 3) pen.cut(['#8c3f38', '#41605c', '#54415f'][i % 3], `M${36 + i * 36} 48h24v38h-24Z`, 1.3);
      } } }),
      wood(8, 4, 180, 270, 16, 9, lit(c, 0.12)),
      wood(12, 14, 64, 262, 68, 10, lit(c, 0.05)),
      wood(16, 62, 10, 254, 8, 54, dim(c, 0.2), { faces: { front: slats(c, 50) } }),
      ...[0, 272].map((x) => wood(x, 0, 0, 14, 86, 116, c, { faces: { right: (pen, w, h) => { panel(pen, 10, 14, w - 20, h - 30, c); pen.line(lit(c, 0.6), 2, `M${w / 2} 32v44M${w / 2 - 14} 46h28`); } } })),
      ...[0, 272].map((x) => wood(x - 2, -2, 116, 18, 92, 7, lit(c, 0.15))),
      soft(24, 18, 74, 96, 60, 12, '#7b4a4a', { faces: { top: stripes('#d0a266', 24, 4) } }),
    ],
  }),
  wingback: (c) => ({
    w: 142, d: 104, solids: [
      ...legs(142, 104, 26, 11, DARK, 9),
      soft(8, 6, 24, 126, 92, 40, dim(c, 0.12), { faces: { front: sprigs(dim(c, 0.45)), right: sprigs(dim(c, 0.45)) } }),
      soft(12, 0, 62, 118, 24, 166, c, { faces: { front: (pen, w, h) => {
        sprigs(dim(c, 0.4))(pen, w, h);
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const x = 28 + i * 31 + (j % 2 ? 0 : 0), y = 30 + j * 32; pen.line(dim(c, 0.55), 1.5, `M${x} ${y}l-14 14M${x} ${y}l14 14`); pen.oval(lit(c, 0.5), x, y, 2.8, 2.8); }
      }, back: sprigs(dim(c, 0.45)) } }),
      soft(26, 24, 64, 90, 76, 28, lit(c, 0.12), { faces: { top: sprigs(dim(c, 0.35)), front: sprigs(dim(c, 0.35)) } }),
      soft(2, 14, 116, 20, 42, 92, c, { faces: { front: sprigs(dim(c, 0.42)), left: sprigs(dim(c, 0.42)) } }),
      soft(120, 14, 116, 20, 42, 92, c, { faces: { front: sprigs(dim(c, 0.42)), right: sprigs(dim(c, 0.42)) } }),
      soft(0, 14, 24, 26, 90, 92, c, { faces: { front: sprigs(dim(c, 0.42)), left: sprigs(dim(c, 0.42)) } }),
      soft(116, 14, 24, 26, 90, 92, c, { faces: { front: sprigs(dim(c, 0.42)), right: sprigs(dim(c, 0.42)) } }),
      soft(44, 30, 92, 54, 18, 44, LINEN, { faces: { front: (pen, w) => pen.line('#a4513f', 2.4, `M${w / 2 - 12} 28a12 12 0 0 1 24 0Z`) } }),
    ],
  }),
  floor_cushions: (c) => ({
    w: 168, d: 92, solids: [
      soft(0, 8, 0, 104, 84, 27, c, { faces: { top: patches(c, 28), front: stripes(lit(c, 0.5), 16, 3) } }),
      soft(8, 6, 27, 94, 78, 25, '#5f7f7d', { faces: { front: sprigs('#dfc58f', 18), top: sprigs('#dfc58f', 20) } }),
      soft(2, 12, 52, 90, 72, 24, '#c58f4c', { faces: { front: stripes('#8d4738', 14, 4), top: stripes('#8d4738', 14, 4) } }),
      soft(108, 22, 0, 60, 60, 38, '#8b6a7a', { faces: { top: (pen, w, h) => { for (let i = 0; i < 4; i++) pen.line('#d9b9a0', 1.6, `M${w / 2} ${h / 2}L${i % 2 ? w : 0} ${i < 2 ? 0 : h}`); knob(pen, w / 2, h / 2, 4); }, front: stripes('#d9b9a0', 15, 1.6) } }),
      book(24, 34, 76, 40, 28, 7, '#8f3f35'),
    ],
  }),

  // ------------------------------------------------------------------ beds
  iron_bedstead: (c) => ({
    w: 284, d: 176, solids: [
      ...[[2, 4], [2, 164], [274, 4], [274, 164]].map(([x, y]) => pipe(x + 4, y + 4, 0, 5, x < 10 ? 166 : 112, IRON)),
      ...[[2, 4], [2, 164], [274, 4], [274, 164]].map(([x, y]) => pot(x + 4, y + 4, x < 10 ? 166 : 112, 7, 9, BRASS)),
      metal(8, 6, 34, 268, 164, 9, IRON),
      ...([[2, 150], [274, 98]] as const).map(([x, top]) => free(x, 13, 44, 8, 150, top - 44, (pen, at) => {
        const q = (y: number, z: number) => at(x + 4, y, z).map((n) => n.toFixed(1)).join(' ');
        const mid = (44 + top) / 2;
        const path = `M${q(8, top)}C${q(50, top + 22)} ${q(126, top + 22)} ${q(168, top)}M${q(8, mid)}L${q(168, mid)}`
          + [34, 61, 88, 115, 142].map((y) => `M${q(y, 44)}L${q(y, top + 8)}`).join('')
          + `M${q(61, mid)}C${q(48, mid + 24)} ${q(84, mid + 32)} ${q(88, mid)}C${q(92, mid + 32)} ${q(128, mid + 24)} ${q(115, mid)}`;
        pen.line('#2a1e28', 6.5, path); pen.line('#6a5963', 2.8, path);
      })),
      soft(10, 6, 43, 264, 164, 30, LINEN, { faces: { front: stripes('#7f8d92', 20, 2.4), right: stripes('#7f8d92', 20, 2.4) } }),
      soft(88, 2, 48, 184, 172, 34, c, { faces: { top: patches(c, 34), front: patches(c, 32), right: patches(c, 32) } }),
      soft(74, 2, 74, 30, 172, 12, '#f0dcb6'),
      soft(16, 16, 73, 54, 66, 22, '#f3e2bf'), soft(16, 90, 73, 54, 66, 22, '#ead2a9'),
    ],
  }),
  hammock: (c) => ({
    w: 288, d: 90, solids: [
      wood(20, 38, 0, 248, 14, 11, PINE), wood(48, 2, 0, 14, 86, 9, OAK), wood(226, 2, 0, 14, 86, 9, OAK),
      ...([[20, -14], [268, 14]] as const).map(([x, lean]) => free(x - 14, 38, 11, 28, 14, 134, (pen, at) => {
        const a = at(x, 45, 10), b = at(x + lean, 45, 142);
        const path = `M${a.join(' ')}L${b.join(' ')}`;
        pen.line('#352331', 14, path); pen.line(PINE, 10, path); pen.line('#efbd7c', 2, `M${a[0] - 3} ${a[1]}L${b[0] - 3} ${b[1]}`);
      })),
      free(8, 4, 44, 272, 82, 94, (pen, at) => {
        const q = (x: number, y: number, z: number) => at(x, y, z).map((n) => n.toFixed(1)).join(' ');
        for (const y of [8, 26, 45, 64, 82]) pen.line('#8d6843', 1.6, `M${q(8, 45, 136)}L${q(46, y, 98)}M${q(280, 45, 136)}L${q(242, y, 98)}`);
        const cloth = `M${q(46, 6, 100)}C${q(90, 6, 46)} ${q(198, 6, 46)} ${q(242, 6, 100)}L${q(242, 84, 100)}C${q(198, 84, 34)} ${q(90, 84, 34)} ${q(46, 84, 100)}Z`;
        pen.fill(pen.wash(-110, 0, 220, 0, lit(c, 0.3), c, dim(c, 0.24), lit(c, 0.1)), cloth);
        pen.ctx.save(); pen.ctx.clip(new Path2D(cloth));
        for (let i = 0; i < 6; i++) {
          const y = 11 + i * 13, z = 46 - i * 2;
          pen.line(i % 2 ? '#8a4336' : '#f0dcb2', i % 2 ? 3 : 5, `M${q(46, y, 100)}C${q(90, y, z)} ${q(198, y, z)} ${q(242, y, 100)}`);
        }
        pen.ctx.restore();
        pen.grain(cloth, 0.3); pen.line('#352331', 2.2, cloth);
        for (let i = 0; i < 17; i++) {
          const t = i / 16, x = 46 * (1 - t) ** 3 + 270 * t * (1 - t) ** 2 + 594 * t * t * (1 - t) + 242 * t ** 3;
          const z = 100 * ((1 - t) ** 3 + t ** 3) + 102 * t * (1 - t);
          const [u, v] = at(x, 85, z);
          pen.line('#f0dcb2', 2, `M${u} ${v}l${i % 2 ? 1.5 : -1.5} 10`);
        }
        const [u, v] = at(84, 44, 74);
        pen.cut(pen.wash(u - 28, v - 20, 40, 34, '#fff0cc', '#cf9f78'), `M${u - 26} ${v - 26}Q${u} ${v - 22} ${u + 24} ${v - 10}Q${u + 32} ${v + 4} ${u + 22} ${v + 12}Q${u - 4} ${v + 6} ${u - 26} ${v - 8}Q${u - 33} ${v - 18} ${u - 26} ${v - 26}Z`, 1.8);
      }),
    ],
  }),
  box_bed: (c) => ({
    w: 286, d: 168, solids: [
      paint(0, 0, 0, 286, 10, 262, dim(c, 0.3), { faces: { front: slats(dim(c, 0.3), 24), back: slats(c, 24) } }),
      paint(0, 10, 0, 12, 152, 262, c, { faces: { right: (pen, w, h) => { pen.fill('#2f2230aa', `M0 0H${w}V${h}H0Z`); }, left: slats(c, 24) } }),
      soft(14, 14, 56, 258, 140, 32, LINEN),
      soft(96, 12, 62, 176, 146, 34, '#b9684c', { faces: { top: patches('#b9684c', 34), front: patches('#b9684c', 30) } }),
      soft(20, 40, 88, 60, 88, 24, '#f3e2bf'),
      paint(8, 150, 0, 270, 16, 62, c, { faces: { front: fronts(3, 1, c) } }),
      paint(274, 10, 0, 12, 152, 262, c, { faces: { right: (pen, w, h) => { panel(pen, 16, 20, w - 32, h - 120, c); panel(pen, 16, h - 84, w - 32, 62, c); }, left: slats(c, 24) } }),
      paint(-6, -4, 262, 298, 178, 16, lit(c, 0.08)),
      paint(6, 154, 222, 274, 12, 40, c, { faces: { front: (pen, w, h) => {
        for (let i = 0; i < 9; i++) { const x = 18 + i * (w - 30) / 9 + 8; pen.fill(lit(c, 0.6), `M${x} ${h - 12}q-7 -9 0 -16q7 7 0 16Z`); }
        pen.line(lit(c, 0.5), 1.8, `M8 6H${w - 8}M8 ${h - 5}H${w - 8}`);
      } } }),
      ...([[12, 50], [228, 46]] as const).map(([x, w]) => free(x, 150, 62, w, 3, 160, (pen, at) => {
        if (!frontShows(at)) return;
        plate(pen, at, x, 152, 222, () => {
        const a = 0, b = 0, h = 158;
        const path = `M${a} ${b}l${w} 0C${a + w * 0.8} ${b + h * 0.35} ${a + w * 0.52} ${b + h * 0.5} ${a + w * 0.56} ${b + h * 0.62}Q${a + w} ${b + h * 0.8} ${a + w * 0.96} ${b + h}L${a} ${b + h - 4}Z`;
        pen.cut(pen.wash(a, b, w, 0, '#e9cc9d', '#c99a72', '#e2bd8c', '#a9775c'), path, 2);
        for (let i = 1; i < 5; i++) pen.ink('#8a5646', 2.2, [a + i * w / 5, b + 3, a + i * w / 5, b + 50, a + w * 0.2 + i * w * 0.07, b + 80, a + i * w / 5.2, b + h - 4]);
        pen.cut('#a4513f', `M${a} ${b + h * 0.53}l${w * 0.62} 4v9l${-w * 0.62} -4Z`, 1.4);
        pen.grain(path, 0.3);
        });
      })),
    ],
  }),
  floor_bed: (c) => ({
    w: 282, d: 172, solids: [
      ...[8, 88, 168].map((y) => wood(0, y - 6, 0, 282, 14, 14, dim(PINE, 0.2))),
      ...Array.from({ length: 8 }, (_, i) => wood(2 + i * 35, 0, 14, 28, 172, 8, PINE)),
      soft(8, 4, 22, 266, 162, 38, LINEN, { faces: { front: stripes('#9d6b55', 24, 2.5), right: stripes('#9d6b55', 24, 2.5), top: stripes('#9d6b5566', 24, 2) } }),
      soft(20, 20, 60, 56, 62, 20, '#f3e2bf'), soft(28, 86, 60, 54, 60, 20, c, { faces: { front: sprigs(dim(c, 0.4), 18), top: sprigs(dim(c, 0.4), 18) } }),
      soft(180, 6, 60, 86, 160, 15, c, { faces: { top: stripes(dim(c, 0.4), 22, 5, true), front: stripes(dim(c, 0.4), 22, 5) } }),
      soft(184, 10, 75, 80, 152, 12, lit(c, 0.15), { faces: { top: stripes('#a4513f', 28, 7, true), front: stripes('#a4513f', 28, 5) } }),
    ],
  }),
  sleigh_bed: (c) => {
    const end = (x: number, z: number, out: number): Solid => free(x, 0, 0, 24, 172, z + 16, (pen, at) => {
      const q = (u: number, y: number, h: number) => at(x + 12 + u * out, y, h).map((n) => n.toFixed(1)).join(' ');
      const profile = (y: number) => `${q(-6, y, 0)}C${q(-8, y, z * 0.45)} ${q(-4, y, z * 0.7)} ${q(8, y, z)}`;
      const slab = `M${profile(0)}L${q(8, 172, z)}C${q(-4, 172, z * 0.7)} ${q(-8, 172, z * 0.45)} ${q(-6, 172, 0)}Z`;
      const [a, b] = at(x + 12 - 6 * out, 172, 0);
      const [u, v] = at(x + 12 + 8 * out, 172, z);
      const [m, n] = at(x + 12 + 8 * out, 0, z);
      pen.cut(pen.wash(m, n, u - m, 60, lit(c, 0.2), c, dim(c, 0.3)), slab, 2.1);
      pen.grain(slab, 0.24);
      for (const y of [30, 60, 90, 120, 148]) pen.line(dim(c, 0.55), 1.7, `M${q(-6, y, z * 0.2)}C${q(-8, y, z * 0.45)} ${q(-4, y, z * 0.7)} ${q(6, y, z * 0.9)}`);
      // The rolled rail and its carved near end.
      const roll = `M${m} ${n}L${u} ${v}`;
      pen.line('#392c36', 27, roll);
      pen.line(dim(c, 0.16), 23, roll);
      pen.line(lit(c, 0.42), 7, `M${m - 2} ${n - 6}L${u - 2} ${v - 6}`);
      const cap = `M${a - 9} ${b}V${v + 46}Q${u - 12 * out} ${v + 24} ${u - 13} ${v}A13 13 0 1 1 ${u + 13} ${v + 4}Q${u + 4 * out} ${v + 34} ${a + 9} ${v + 62}V${b + 1}Z`;
      pen.cut(pen.wash(u - 16, v, 32, 0, lit(c, 0.35), c, dim(c, 0.3)), cap, 2.1);
      pen.line(dim(c, 0.6), 2, ellipse(u, v, 7, 7)); knob(pen, u, v, 3);
    });
    return { w: 288, d: 172, solids: [
      end(0, 142, -1), end(264, 92, 1),
      wood(18, 160, 20, 252, 10, 34, c, { faces: { front: (pen, w, h) => panel(pen, 8, 7, w - 16, h - 14, c) } }),
      wood(18, 2, 20, 252, 10, 34, c),
      soft(22, 8, 48, 244, 154, 26, LINEN),
      soft(104, 6, 54, 158, 160, 30, '#4f6f72', { faces: { top: (pen, w, h) => { sprigs('#d9bb83', 30)(pen, w, h); pen.line('#d9bb83', 3, `M9 9H${w - 9}V${h - 9}H9Z`); }, front: sprigs('#d9bb83', 26) } }),
      soft(88, 6, 78, 28, 160, 10, '#f0dcb6'),
      soft(30, 16, 74, 50, 62, 23, '#f3e2bf'), soft(30, 90, 74, 50, 62, 23, '#ead2a9'),
    ] };
  },

  // ---------------------------------------------------------------- pantry
  icebox: (c) => ({
    w: 98, d: 78, top: 212, solids: [
      ...legs(98, 78, 16, 13, dim(c, 0.2)),
      wood(0, 0, 14, 98, 78, 190, c, { faces: { front: (pen, w, h) => {
        const hatch = (x: number, y: number, u: number, v: number) => {
          panel(pen, x, y, u, v, c); panel(pen, x + 7, y + 7, u - 14, v - 14, lit(c, 0.1));
          pen.cut(BRASS, `M${x + u - 9} ${y + v / 2 - 9}h11v18h-11Z`, 1.4); pen.line('#fbd48d', 2.4, `M${x + u - 4} ${y + v / 2 - 4}h-13`);
          for (const k of [9, v - 15]) pen.cut(BRASS, `M${x - 2} ${y + k}h14v5h-14Z`, 1.1);
        };
        hatch(8, 8, w - 16, 58); hatch(8, 72, w - 16, h - 82);
        pen.cut('#e6cc98', `M${w / 2 - 16} 30h28v13h-28Z`, 1.1); pen.line('#7c4a35', 1.4, `M${w / 2 - 11} 36h18`);
      }, right: (pen, w, h) => { panel(pen, 10, 10, w - 20, h / 2 - 16, c); panel(pen, 10, h / 2 + 4, w - 20, h / 2 - 16, c); }, back: slats(c, 20) } }),
      wood(-4, -3, 204, 106, 85, 8, lit(c, 0.14)),
      pot(20, 66, 0, 13, 7, '#a9a29b', 1.2),
    ],
  }),
  pie_safe: (c) => ({
    w: 188, d: 74, top: 208, solids: [
      ...legs(188, 74, 40, 13, c),
      paint(0, 0, 38, 188, 74, 162, c, { faces: { front: (pen, w, h) => {
        for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
          const x = 12 + i * (w / 2 - 4), y = 10 + j * 56, u = w / 2 - 22, v = 48;
          pen.cut(pen.wash(x, y, u, v, '#d8cdb8', '#a49f9c', '#7f7c82'), `M${x} ${y}h${u}v${v}h${-u}Z`, 1.6);
          for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, r = k % 2 ? 9 : 19; pen.oval('#443944', x + u / 2 + Math.cos(a) * r, y + v / 2 + Math.sin(a) * r, 1.7, 1.7); }
          for (let k = 0; k < 9; k++) for (const e of [5, v - 5]) pen.oval('#443944', x + 6 + k * (u - 12) / 8, y + e, 1.3, 1.3);
          pen.disc('#443944', x + u / 2, y + v / 2, 3, 3, 0);
        }
        pen.line(dim(c, 0.65), 2, `M${w / 2} 4V${h - 42}`); knob(pen, w / 2 - 6, 62); knob(pen, w / 2 + 6, 62);
        for (let i = 0; i < 2; i++) { panel(pen, 10 + i * w / 2, h - 38, w / 2 - 20, 28, c); knob(pen, w / 4 + i * w / 2, h - 24); }
      }, right: (pen, w, h) => { panel(pen, 10, 12, w - 20, h - 60, c); }, back: slats(c, 24) } }),
      paint(-5, -3, 200, 198, 80, 8, lit(c, 0.1)),
    ],
  }),
  crock_shelf: (c) => ({
    w: 188, d: 62, solids: [
      wood(0, 0, 0, 10, 62, 262, c), wood(178, 0, 0, 10, 62, 262, c),
      wood(10, 0, 8, 168, 6, 250, dim(c, 0.35), { faces: { front: slats(dim(c, 0.35), 28), back: slats(c, 28) } }),
      ...[12, 76, 140, 200].map((z) => wood(10, 6, z, 168, 54, 8, c)),
      wood(-4, -2, 258, 196, 66, 9, lit(c, 0.12)),
      pot(44, 34, 20, 26, 42, '#c9a577', 1.08), pot(98, 34, 20, 22, 36, '#a8794f', 1.1), pot(148, 34, 20, 24, 44, '#c7b08e', 1.05),
      ...[30, 60, 90].map((x, i) => pot(x + 2, 36, 84, 13, 34, ['#a6483c', '#c58a3e', '#6c7f48'][i])),
      ...[30, 60, 90].map((x) => pot(x + 2, 36, 118, 13.5, 5, '#cfc0a2')),
      wicker(116, 14, 84, 54, 42, 28, '#b78046'),
      pot(46, 34, 148, 28, 15, '#d8c09a', 1.7), pot(46, 34, 163, 24, 13, '#6d8791', 1.7),
      pot(110, 34, 148, 14, 32, '#6c5872'), pot(148, 34, 148, 16, 36, '#caa06a', 1.2),
      ...plant(40, 34, 208, 15, 22, CLAY, '#718a4b', 18),
      book(84, 14, 208, 12, 36, 38, '#8f3f35'), book(98, 14, 208, 10, 36, 33, '#4c716a'), book(110, 14, 208, 14, 36, 40, '#b8864a'),
      pot(152, 34, 208, 16, 24, '#8fa0a0', 1.25),
    ],
  }),
  bread_box: (c) => ({
    w: 88, d: 56, flat: true, solids: [
      free(0, 0, 0, 88, 56, 50, (pen, at) => {
        const q = (x: number, y: number, z: number) => at(x, y, z).map((n) => n.toFixed(1)).join(' ');
        const lid = `M${q(0, 56, 10)}C${q(0, 54, 36)} ${q(0, 40, 50)} ${q(0, 14, 50)}L${q(88, 14, 50)}C${q(88, 40, 50)} ${q(88, 54, 36)} ${q(88, 56, 10)}Z`;
        const side = `M${q(88, 56, 0)}L${q(88, 56, 10)}C${q(88, 54, 36)} ${q(88, 40, 50)} ${q(88, 14, 50)}L${q(88, 0, 44)}L${q(88, 0, 0)}Z`;
        pen.cut(dim(c, 0.35), side, 1.9);
        pen.cut(dim(c, 0.12), `M${q(0, 56, 0)}L${q(88, 56, 0)}L${q(88, 56, 10)}L${q(0, 56, 10)}Z`, 1.7);
        const [, ly] = at(44, 56, 10), [, hy] = at(44, 14, 50);
        pen.cut(pen.wash(0, hy, 0, ly - hy, lit(c, 0.55), c, dim(c, 0.24)), lid, 1.9);
        for (let i = 1; i < 6; i++) {
          const t = i / 6, y = 56 - 42 * t ** 1.6, z = 10 + 40 * (1 - (1 - t) ** 1.8);
          pen.line(dim(c, 0.5), 1.4, `M${q(1, y, z)}L${q(87, y, z)}`); pen.line(lit(c, 0.6) + '99', 1, `M${q(2, y, z + 2)}L${q(86, y, z + 2)}`);
        }
        knob(pen, ...at(44, 57, 17), 4.4);
        pen.grain(lid, 0.25);
      }),
    ],
  }),
  root_bins: (c) => ({
    w: 186, d: 82, solids: [
      wood(0, 0, 0, 9, 74, 150, c), wood(177, 0, 0, 9, 74, 150, c), wood(9, 0, 6, 168, 6, 140, dim(c, 0.3), { faces: { back: slats(c, 28) } }),
      wood(-3, -2, 150, 192, 60, 8, lit(c, 0.1)),
      ...[8, 80].flatMap((z, row) => [
        wood(10, 8, z, 80, 70, 40, PINE, { faces: { front: slats(PINE, 14, false), top: (pen, w, h) => {
          pen.fill('#3a2530', `M5 5H${w - 5}V${h - 5}H5Z`);
          for (let i = 0; i < 15; i++) { const x = 12 + (i % 5) * (w - 24) / 4 + (i * 7) % 5, y = 13 + Math.floor(i / 5) * (h - 24) / 2 + (i * 5) % 7; pen.disc(row ? ['#b9895a', '#a87648', '#c79a68'][i % 3] : ['#c4803e', '#b56a35', '#d79a52'][i % 3], x, y, row ? 10 : 9, row ? 8 : 9, 1.3); if (!row) pen.line('#7d4a2b', 1, `M${x} ${y - 8}q3 8 0 16`); }
        } } }),
        wood(96, 8, z, 80, 70, 40, PINE, { faces: { front: slats(PINE, 14, false), top: (pen, w, h) => {
          pen.fill('#3a2530', `M5 5H${w - 5}V${h - 5}H5Z`);
          if (row) for (let i = 0; i < 9; i++) { const x = 14 + (i * 23) % (w - 24); pen.cut(['#c9673a', '#d98345'][i % 2], `M${x - 5} ${h - 10}L${x} 26L${x + 5} ${h - 10}Z`, 1.2); pen.line('#5f7a43', 3, `M${x} ${h - 9}l${i % 3 - 1} 9`); }
          else { pen.disc('#8a9a56', w * 0.36, h * 0.5, 19, 24, 1.6); pen.line('#b9c07a', 2, `M${w * 0.36} 14v42M${w * 0.24} 20q-6 16 0 34`); for (let i = 0; i < 4; i++) pen.disc('#a4473f', w * 0.72 + (i % 2) * 9, 16 + i * 13, 9, 8, 1.3); }
        } } }),
      ]),
      pot(40, 28, 158, 17, 26, '#8fa0a0', 1.15),
    ],
  }),

  // --------------------------------------------------------------- mirrors
  cheval_mirror: (c) => ({
    w: 96, d: 66, solids: [
      wood(6, 6, 0, 10, 56, 10, c), wood(80, 6, 0, 10, 56, 10, c),
      wood(8, 28, 10, 7, 9, 160, c), wood(81, 28, 10, 7, 9, 160, c), pot(11.5, 32, 170, 6, 9, BRASS), pot(84.5, 32, 170, 6, 9, BRASS),
      wood(14, 30, 30, 68, 5, 8, c),
      free(16, 26, 40, 64, 12, 196, (pen, at) => {
        plate(pen, at, 48, 34, 138, () => {
        const x = 0, y = 0;
        pen.cut(pen.wash(x - 36, y, 72, 10, lit(c, 0.5), c, dim(c, 0.35)), ellipse(x, y, 37, 94), 2.2);
        if (frontShows(at)) glass(pen, ellipse(x - 1, y, 28, 83), x - 28, y - 83, 56, 166);
        else pen.line(dim(c, 0.5), 2, ellipse(x, y, 28, 83));
        pen.line(lit(c, 0.75), 2, `M${x - 33} ${y - 20}A33 88 0 0 1 ${x - 4} ${y - 89}`);
        knob(pen, x - 36, y - 6, 4.6); knob(pen, x + 36, y + 1, 4.6);
        });
      }),
    ],
  }),
  vanity: (c) => ({
    w: 184, d: 82, top: 112, solids: [
      ...legs(184, 82, 74, 11, lit(c, 0.05)),
      paint(4, 4, 72, 176, 74, 32, c, { faces: { front: (pen, w, h) => { for (let i = 0; i < 3; i++) { panel(pen, 5 + i * w / 3, 5, w / 3 - 10, h - 10, c); knob(pen, (i + 0.5) * w / 3, h / 2); } pen.line('#a4513f', 3, `M${w / 2 + 3} ${h / 2}q12 10 5 22`); }, back: slats(c, 24) } }),
      paint(0, 0, 104, 184, 82, 8, lit(c, 0.18), { faces: { top: (pen) => { pen.fill('#f1deb8', 'M104 26q36 -10 58 8q0 28 -28 32q-30 -2 -30 -40Z'); pen.line('#b8644a', 1.4, 'M108 30q32 -8 49 7q0 22 -24 25q-24 -3 -25 -32Z'); } } }),
      paint(60, 8, 112, 64, 10, 14, c),
      free(42, 8, 126, 100, 10, 118, (pen, at) => {
        plate(pen, at, 92, 14, 184, () => {
        const x = 0, y = 0;
        pen.cut(pen.wash(x - 56, y - 56, 90, 112, lit(c, 0.5), c, dim(c, 0.35)), ellipse(x, y, 58, 58), 2.2);
        if (frontShows(at)) glass(pen, ellipse(x, y, 47, 47), x - 47, y - 47, 94, 94);
        else pen.line(dim(c, 0.5), 2, ellipse(x, y, 47, 47));
        pen.cut(BRASS, `M${x - 12} ${y - 56}q12 -17 24 0q-12 8 -24 0Z`, 1.5);
        });
      }),
      pot(30, 40, 112, 8, 22, '#8e6a86', 1), pot(30, 40, 134, 3.6, 8, BRASS), pot(48, 54, 112, 7, 14, '#c58a4e'),
    ],
  }),
  arched_mirror: (c) => ({
    w: 84, d: 14, flat: true, solids: [
      free(0, 0, 0, 84, 14, 176, (pen, at) => {
        const [x, y] = at(0, 14, 0), h = 164;
        pen.fill('#22172a55', `M${x + 8} ${y + 14}V${y - h + 48}a42 42 0 0 1 84 4V${y + 18}Z`);
        pen.cut(pen.wash(x, y - h, 84, h, lit(c, 0.5), c, dim(c, 0.35)), arch(x, y - h, 84, h), 2.2);
        glass(pen, arch(x + 10, y - h + 10, 64, h - 20), x + 10, y - h + 10, 64, h - 20);
        pen.line(lit(c, 0.7), 2, `M${x + 4} ${y - 20}V${y - h + 42}A38 38 0 0 1 ${x + 34} ${y - h + 5}`);
        pen.cut(BRASS, `M${x - 6} ${y - 2}h96v8h-96Z`, 1.6);
        pen.cut('#cda074', `M${x + 14} ${y - 2}v-13h13v13Z`, 1.2); pen.cut('#a4513f', `M${x + 58} ${y - 2}q-6 -14 6 -18q12 5 6 18Z`, 1.3);
      }),
    ],
  }),
  hand_mirror: (c) => ({
    w: 86, d: 58, flat: true, solids: [
      wood(0, 0, 0, 86, 58, 6, dim(OAK, 0.1), { faces: { top: (pen, w, h) => {
        pen.fill('#e9d3a7', `M6 6H${w - 6}V${h - 6}H6Z`);
        pen.line('#6e4a36', 6.5, 'M46 34L72 48'); pen.line(c, 4, 'M46 34L72 48');
        pen.disc(c, 31, 27, 21, 17, 1.7); glass(pen, ellipse(31, 26, 15.5, 12), 15, 14, 31, 24);
        pen.cut('#7c4a3b', 'M54 12h24v7h-24Z', 1.1); for (let i = 0; i < 7; i++) pen.line('#7c4a3b', 1.5, `M${55.5 + i * 3.5} 19v6`);
        for (const x of [12, 18, 24]) pen.line(BRASS, 1.5, `M${x} 49l7 -3`);
      } } }),
    ],
  }),
  hall_stand: (c) => ({
    w: 98, d: 58, solids: [
      wood(2, 0, 0, 94, 10, 268, c, { faces: { front: (pen, w, h) => {
        panel(pen, 7, h - 100, w - 14, 84, c);
        pen.cut(dim(c, 0.15), `M16 30h${w - 32}v112h${-w + 32}Z`, 1.6);
        glass(pen, `M22 36h${w - 44}v100h${-w + 44}Z`, 22, 36, w - 44, 100);
        pen.fill(lit(c, 0.5), `M${w / 2 - 12} 20a12 12 0 0 1 24 0Z`);
      }, back: slats(c, 20) } }),
      wood(-4, -2, 268, 106, 16, 9, lit(c, 0.12)),
      wood(6, 10, 52, 86, 44, 30, c, { faces: { front: fronts(1, 1, c) } }),
      wood(2, 8, 82, 94, 50, 7, lit(c, 0.1)),
      ...legs(98, 56, 52, 9, c, 7),
      free(-6, 10, 150, 28, 22, 90, (pen, at) => {
        const [x, y] = at(8, 14, 224);
        pen.line('#3a2632', 6, `M${x} ${y}q-2 14 -12 10`); pen.line(BRASS, 3, `M${x} ${y}q-2 14 -12 10`);
        pen.cut(pen.wash(x - 24, y, 26, 20, '#e0b169', '#94643d'), `M${x - 32} ${y + 14}Q${x - 24} ${y + 2} ${x - 20} ${y - 6}Q${x - 4} ${y - 16} ${x + 4} ${y + 2}Q${x + 8} ${y + 12} ${x + 13} ${y + 18}Q${x - 10} ${y + 29} ${x - 32} ${y + 14}Z`, 1.8);
        pen.line('#8f3f35', 4.5, `M${x - 21} ${y + 4}Q${x - 6} ${y + 13} ${x + 6} ${y + 7}`);
      }),
      free(80, 10, 100, 26, 22, 130, (pen, at) => {
        const [x, y] = at(90, 14, 226);
        pen.line('#3a2632', 6, `M${x} ${y}q4 13 12 8`); pen.line(BRASS, 3, `M${x} ${y}q4 13 12 8`);
        pen.cut(pen.wash(x - 4, y, 28, 0, '#7b9a92', '#4a6b68'), `M${x + 2} ${y + 5}Q${x + 14} ${y - 2} ${x + 22} ${y + 8}L${x + 27} ${y + 92}l-14 3L${x + 11} ${y + 60}L${x + 9} ${y + 106}l-14 -1Z`, 1.8);
        for (const k of [74, 82]) pen.line('#ecd3a0', 2.6, `M${x + 14} ${y + k}l12 -2M${x - 3} ${y + k + 12}l12 0`);
      }),
      ...[46, 54].map((x, i) => free(x, 40, 4, 6, 6, 46, (pen, at) => { const [u, v] = at(x + 14, 44, 4); pen.line('#33232e', 7, `M${u} ${v}l${4 + i * 3} -44q3 -9 -6 -9`); pen.line(['#8f3f35', '#54627c'][i], 4, `M${u} ${v}l${4 + i * 3} -40`); })),
    ],
  }),

  // --------------------------------------------------------------- windows
  window_seat: (c) => ({
    w: 288, d: 90, solids: [
      paint(0, 0, 0, 288, 88, 62, '#d2b790', { faces: { front: (pen, w, h) => { for (let i = 0; i < 2; i++) { panel(pen, 9 + i * w / 2, 9, w / 2 - 18, h - 24, '#d2b790'); knob(pen, w * 0.17 + i * w / 2, h / 2 - 3); knob(pen, w * 0.33 + i * w / 2, h / 2 - 3); } pen.line('#80604f', 2, `M0 ${h - 9}H${w}`); }, right: (pen, w, h) => panel(pen, 9, 9, w - 18, h - 24, '#d2b790') } }),
      soft(4, 2, 62, 280, 86, 25, c, { faces: { top: stripes(lit(c, 0.55), 34, 6), front: stripes(lit(c, 0.55), 34, 6) } }),
      soft(8, 8, 87, 26, 66, 52, '#f0dcb6', { faces: { right: sprigs('#5b7884', 20), front: sprigs('#5b7884', 18) } }),
      soft(40, 6, 87, 58, 20, 50, '#c58a4e', { faces: { front: (pen, w) => { pen.line('#f4dfb0', 2.4, `M${w / 2 - 13} 32a13 13 0 0 1 26 0Z`); } } }),
      soft(236, 14, 87, 40, 60, 14, '#6f8a86', { faces: { front: stripes('#ecd3a0', 11, 2.6), top: stripes('#ecd3a0', 11, 2.6) } }),
      free(138, 34, 87, 52, 34, 10, (pen, at) => {
        const [x, y] = at(164, 50, 87);
        pen.cut('#8f3f35', `M${x - 30} ${y - 6}L${x} ${y}L${x + 30} ${y - 1}L${x + 25} ${y + 17}L${x - 4} ${y + 17}L${x - 35} ${y + 10}Z`, 1.6);
        pen.cut('#f4e4c0', `M${x - 28} ${y - 8}Q${x - 12} ${y - 11} ${x} ${y - 2}Q${x + 12} ${y - 10} ${x + 28} ${y - 4}L${x + 23} ${y + 12}Q${x + 9} ${y + 7} ${x - 4} ${y + 13}Q${x - 18} ${y + 3} ${x - 32} ${y + 7}Z`, 1.3);
        for (let i = 0; i < 4; i++) pen.line('#a08063', 0.9, `M${x - 25 - i} ${y - 3 + i * 3}l20 5M${x + 3 - i} ${y + 1 + i * 3}l20 -4`);
      }),
    ],
  }),
  stained_glass: (c) => ({
    w: 84, d: 8, flat: true, solids: [
      free(0, 0, 0, 84, 8, 126, (pen, at) => {
        const [x, y] = at(0, 8, 0), h = 104;
        pen.line('#4b3638', 2, `M${x + 12} ${y - h}L${x + 42} ${y - h - 20}L${x + 72} ${y - h}`); knob(pen, x + 42, y - h - 20, 4);
        const pane = `M${x} ${y}V${y - h}h84V${y}Z`;
        pen.fill('#22172a55', `M${x + 7} ${y + 9}V${y - h + 9}h84V${y + 9}Z`);
        pen.fill(pen.wash(x, y - h, 0, h, '#7f8fae', '#c98d8a', '#e2b06c'), pane);
        pen.ctx.save(); pen.ctx.clip(new Path2D(pane));
        const cx = x + 42, cy = y - 34;
        for (let i = 0; i < 9; i++) {
          const a = Math.PI + Math.PI * i / 9, b = a + Math.PI / 9;
          const ray = `M${cx} ${cy}L${cx + Math.cos(a) * 130} ${cy + Math.sin(a) * 130}L${cx + Math.cos(b) * 130} ${cy + Math.sin(b) * 130}Z`;
          pen.fill([lit(c, 0.35), '#7da39c', '#d9a05f', '#97809c'][i % 4], ray); pen.line('#36262f', 2.6, ray);
        }
        pen.cut(lit(c, 0.55), `M${cx - 24} ${cy}a24 24 0 0 1 48 0Z`, 2.8);
        pen.cut('#496f6b', `M${x} ${cy}h84v18q-24 -10 -46 0t-38 0Z`, 2.8); pen.cut('#365260', `M${x} ${cy + 18}q20 8 38 0t46 0V${y}H${x}Z`, 2.8);
        pen.fill('#fff4cf4d', `M${x + 14} ${y}L${x + 60} ${y - h}h14L${x + 30} ${y}Z`);
        pen.ctx.restore();
        pen.line('#35242e', 7, pane); pen.line('#8c6a4a', 3, pane);
      }),
    ],
  }),
  sill_box: (c) => ({
    w: 330, d: 30, flat: true, solids: [
      paint(0, 0, 0, 330, 30, 34, '#a7714a', { faces: { front: (pen, w, h) => { slats('#a7714a', 55)(pen, w, h); for (let i = 0; i < 6; i++) pen.line(LINEN, 2, `M${19 + i * 55} 23a9 9 0 0 1 18 0Z`); }, top: (pen, w, h) => pen.fill('#3f2a2a', `M4 3H${w - 4}V${h - 3}H4Z`) } }),
      ...Array.from({ length: 9 }, (_, i) => free(18 + i * 36, 12, 34, 2, 2, 44, (pen, at) => leafy(pen, ...at(20 + i * 36, 15, 33), 25 + (i * 5) % 9, i % 2 ? '#5b7a4a' : '#78904f', i % 3 === 1 ? '#efdcae' : c))),
    ],
  }),
  telescope: (c) => ({
    w: 92, d: 88, solids: [
      free(4, 4, 0, 84, 80, 226, (pen, at) => {
        const hub = at(46, 42, 150);
        for (const [x, y] of [[46, 2], [4, 74], [90, 74]] as const) {
          const f = at(x, y, 0), leg = `M${hub.join(' ')}L${f.join(' ')}`;
          pen.line('#33222d', 9, leg); pen.line(OAK, 5.6, leg); pen.line('#d99a5e', 1.4, `M${hub[0] - 1.6} ${hub[1]}L${f[0] - 1.6} ${f[1]}`);
          pen.cut(BRASS, `M${f[0] - 5} ${f[1] - 9}h10l-3 11h-4Z`, 1.3);
        }
        const [a, b] = [at(12, 42, 98), at(80, 42, 98)];
        pen.line('#33222d', 4, `M${a[0] + 14} ${a[1]}L${b[0] - 14} ${b[1]}`); pen.line(BRASS, 2, `M${a[0] + 14} ${a[1]}L${b[0] - 14} ${b[1]}`);
        pen.disc(BRASS, hub[0], hub[1] - 4, 9, 10, 1.8);
        pen.ctx.save(); pen.ctx.translate(hub[0], hub[1] - 20); pen.ctx.scale(Math.sign(at(1, 0, 0)[0] - at(0, 0, 0)[0]), 1); pen.ctx.rotate(-0.42);
        const tube = (x: number, r: number, w: number) => pen.cut(pen.wash(0, -r, 0, 2 * r, lit(c, 0.65), c, dim(c, 0.5)), `M${x} ${-r}h${w}q4 ${r} 0 ${2 * r}h${-w}q-4 ${-r} 0 ${-2 * r}Z`, 1.9);
        tube(-74, 6, 22); tube(-54, 9, 38); tube(-18, 12.5, 62); tube(40, 15, 20);
        pen.disc('#7e93a8', 60, 0, 5, 14, 1.5); pen.ink('#fff0c6', 2.2, [-14, -8, 4, -9, 22, -9, 40, -8]);
        pen.ctx.restore();
      }),
    ],
  }),

  // ------------------------------------------------------------- keepsakes
  enamel_teapot: (c) => ({
    w: 66, d: 46, flat: true, solids: [free(0, 0, 0, 66, 46, 52, (pen, at) => {
      const [x, y] = at(33, 28, 0);
      pen.contact(x, y + 2, 36, 9, 0, 0.6);
      pen.line('#3a2632', 8, `M${x - 20} ${y - 32}q-24 0 -13 22`); pen.line(c, 4.6, `M${x - 20} ${y - 32}q-24 0 -13 22`);
      pen.cut(dim(c, 0.2), `M${x + 16} ${y - 14}Q${x + 30} ${y - 16} ${x + 34} ${y - 38}l8 2Q${x + 40} ${y - 8} ${x + 18} ${y - 4}Z`, 1.7);
      const body = `M${x - 16} ${y}Q${x - 31} ${y - 14} ${x - 23} ${y - 30}Q${x} ${y - 42} ${x + 22} ${y - 30}Q${x + 31} ${y - 14} ${x + 16} ${y}Q${x} ${y + 7} ${x - 16} ${y}Z`;
      pen.cut(pen.wash(x - 26, y, 52, 0, lit(c, 0.5), c, dim(c, 0.42)), body, 1.9); pen.grain(body, 0.18);
      pen.disc(lit(c, 0.3), x, y - 34, 15, 5.4); pen.disc('#e8cb96', x, y - 41, 4.6, 4.2);
      for (let i = 0; i < 5; i++) pen.oval('#f3dfb6', x + 7 * Math.cos(i * 1.26), y - 17 + 7 * Math.sin(i * 1.26), 3.4, 3.4);
      pen.oval('#c98b3e', x, y - 17, 3, 3); pen.ink('#fff2cf', 2.6, [x - 21, y - 25, x - 24, y - 18, x - 22, y - 11, x - 18, y - 6]);
    })],
  }),
  book_stack: (c) => ({
    w: 66, d: 46, flat: true, solids: [
      book(0, 2, 0, 64, 42, 11, '#54627c'), book(5, 0, 11, 56, 42, 10, '#c58a4e'), book(1, 4, 21, 58, 40, 12, c), book(10, 2, 33, 46, 36, 8, '#8b6a7a'),
      free(16, 8, 41, 30, 20, 4, (pen, at) => { const [x, y] = at(32, 20, 41); pen.line('#3a2632', 1.6, `${ellipse(x - 9, y, 7, 5)}${ellipse(x + 9, y + 1, 7, 5)}M${x - 2} ${y}h4M${x + 16} ${y}l9 -7`); }),
    ],
  }),
  candle_jar: (c) => ({
    w: 42, d: 42, flat: true, solids: [free(0, 0, 0, 42, 42, 62, (pen, at) => {
      const [x, y] = at(21, 21, 0);
      pen.contact(x, y + 2, 23, 7, 0, 0.55);
      pen.fill(dim(c, 0.05), `M${x - 15} ${y - 26}V${y - 3}Q${x} ${y + 6} ${x + 15} ${y - 3}V${y - 26}Z`); pen.oval(lit(c, 0.6), x, y - 26, 15, 5);
      pen.line('#3b2832', 1.8, `M${x} ${y - 26}v-7`);
      const glow = pen.ctx.createRadialGradient(x, y - 38, 2, x, y - 38, 46); glow.addColorStop(0, '#ffe3a0b0'); glow.addColorStop(1, '#ffb45600');
      pen.ctx.fillStyle = glow; pen.ctx.fillRect(x - 46, y - 84, 92, 92);
      pen.fill('#ffb04e', `M${x} ${y - 31}Q${x - 8} ${y - 39} ${x} ${y - 53}Q${x + 8} ${y - 39} ${x} ${y - 31}Z`); pen.fill('#fff0b8', `M${x} ${y - 32}Q${x - 4} ${y - 38} ${x} ${y - 45}Q${x + 4} ${y - 38} ${x} ${y - 32}Z`);
      const jar = `M${x - 14} ${y - 58}Q${x - 19} ${y - 50} ${x - 18} ${y - 42}V${y - 4}Q${x} ${y + 8} ${x + 18} ${y - 4}V${y - 42}Q${x + 19} ${y - 50} ${x + 14} ${y - 58}Z`;
      pen.fill('#d9ebe62e', jar); pen.line('#46333c', 1.6, jar); pen.line('#46333c', 1.4, ellipse(x, y - 58, 14, 4)); pen.ink('#ffffffb8', 2.4, [x - 13, y - 44, x - 14, y - 34, x - 14, y - 18, x - 12, y - 8]);
    })],
  }),
  tabletop_radio: (c) => ({
    w: 88, d: 40, flat: true, solids: [
      wood(0, 0, 0, 88, 38, 54, c, { faces: { front: (pen, w, h) => {
        pen.cut('#d9b981', `M7 8h44v${h - 17}h-44Z`, 1.4); for (let i = 0; i < 6; i++) pen.line('#7d5a41', 1.8, `M${12 + i * 7} 11v${h - 23}`);
        pen.cut('#ffe0a0', arch(56, 8, 26, 18), 1.4); pen.line('#a4513f', 1.6, 'M69 25l6 -11'); knob(pen, 62, 38, 5); knob(pen, 77, 38, 5);
      } } }),
      free(74, 8, 54, 4, 4, 46, (pen, at) => { const [x, y] = at(76, 8, 54); pen.line('#3a2632', 3, `M${x} ${y}l12 -44`); pen.line('#cdbda4', 1.4, `M${x} ${y}l12 -44`); }),
    ],
  }),
  postcard_frame: (c) => ({
    w: 66, d: 26, flat: true, solids: [
      free(26, 0, 0, 12, 12, 34, (pen, at) => { const [x, y] = at(40, 0, 0), [u, v] = at(34, 14, 38); pen.line('#3a2632', 5, `M${x} ${y}L${u} ${v}`); }),
      wood(0, 14, 0, 66, 6, 50, c, { faces: { front: (pen, w, h) => {
        pen.fill(pen.wash(0, 6, 0, 36, '#e3a16e', '#eac391', '#6f97a0'), `M7 7H${w - 7}V${h - 7}H7Z`); pen.fill('#6b5c74', `M7 27l12 -9l10 7l13 -11l17 13v3H7Z`); pen.fill('#54828a', `M7 29H${w - 7}V${h - 7}H7Z`);
        pen.line('#f6dfae', 1.5, 'M20 34h16M28 38h20'); pen.line('#3a2632', 1.4, `M7 7H${w - 7}V${h - 7}H7Z`);
      } } }),
    ],
  }),
} satisfies Partial<Record<ItemCatalogId, Maker>>;

export type ModelId = keyof typeof MODELS;
export const hasModel = (id: ItemCatalogId): id is ModelId => id in MODELS;
