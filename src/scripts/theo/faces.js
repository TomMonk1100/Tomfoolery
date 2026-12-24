/** Faces, printed flat and wrapped on, the way a factory does it: a few clean shapes and a thick dark line. */
import { canvas } from './paint.js';
import { TAU } from './util.js';

/**
 * The band. `lid` is how far the upper lids are down, `brow` how the brows sit
 * (above nought is cross), `shut` closes both eyes and `wink` one.
 */
const WHO = {
  serrana: { skin: '#f6cfb2', iris: '#c24f86', deep: '#7c2350', hair: '#9c3563', blush: '#e8707a', mouth: 'tongue', beauty: [0.062, -0.094], brow: 0.2 },
  poblana: { skin: '#c98d62', iris: '#7fa04a', deep: '#3f5a24', hair: '#2f5f38', blush: '#cf5c46', mouth: 'smile', freckles: true, wink: 1, brow: -0.2 },
  cayenne: { skin: '#eeb98e', iris: '#d98a3a', deep: '#7c3a14', hair: '#7c2016', blush: '#e06a4a', mouth: 'grin', plaster: true, brow: 1 },
  habanera: { skin: '#94603f', iris: '#4f9c98', deep: '#1d4a4c', hair: '#4a2a1c', blush: '#b04a36', mouth: 'flat', lid: 0.42, star: true, brow: 0.1 },
};
export const FACES = {
  ...WHO,
  'serrana-off': { ...WHO.serrana, mouth: 'small', lid: 0.5, brow: -0.5 },
  'poblana-off': { ...WHO.poblana, wink: 0, shut: true, mouth: 'smile', brow: -0.4 },
  'cayenne-off': { ...WHO.cayenne, mouth: 'open', brow: 0.5 },
  'habanera-off': { ...WHO.habanera, mouth: 'hum', shut: true, brow: -0.2 },
};
const S = 1024, X = (x) => (0.5 + x / 0.5) * S, Y = (y) => (0.5 - (y + 0.02) / 0.46) * S, U = S / 0.5, H = S / 0.46, INK = '#231820';

export function paintFace(f) {
  const [c, x] = canvas(S, S); x.fillStyle = f.skin; x.fillRect(0, 0, S, S); x.lineCap = x.lineJoin = 'round';
  const soft = (px, py, r, col, a, sy = 1) => { x.save(); x.translate(X(px), Y(py)); x.scale(1, sy); const g = x.createRadialGradient(0, 0, 0, 0, 0, r * U); g.addColorStop(0, col); g.addColorStop(0.35, col); g.addColorStop(1, `${col}00`); x.globalAlpha = a; x.fillStyle = g; x.fillRect(-r * U, -r * U, 2 * r * U, 2 * r * U); x.restore(); };
  const line = (pts, w, col, a = 1) => { x.globalAlpha = a; x.strokeStyle = col; x.lineWidth = w * U; x.beginPath(); pts.forEach(([p, q, cx, cy], i) => { if (!i) x.moveTo(X(p), Y(q)); else if (cx !== undefined) x.quadraticCurveTo(X(cx), Y(cy), X(p), Y(q)); else x.lineTo(X(p), Y(q)); }); x.stroke(); x.globalAlpha = 1; };
  const shape = (pts, col) => { x.fillStyle = col; x.beginPath(); pts.forEach(([p, q, cx, cy], i) => { if (!i) x.moveTo(X(p), Y(q)); else if (cx !== undefined) x.quadraticCurveTo(X(cx), Y(cy), X(p), Y(q)); else x.lineTo(X(p), Y(q)); }); x.closePath(); x.fill(); };
  const oval = (px, py, a, b, col) => { x.fillStyle = col; x.beginPath(); x.ellipse(X(px), Y(py), a * U, b * H, 0, 0, TAU); x.fill(); };
  for (const s of [-1, 1]) {
    soft(s * 0.132, -0.082, 0.05, f.blush, 0.42, 0.66);
    const ex = s * 0.09, ey = -0.012, w = 0.041, h = 0.049, at = (a, b) => [ex + s * a * w, ey + b * h];
    if (f.shut || f.wink === s) {
      const up = f.wink === s ? 1 : -1; line([at(-1, -0.12 * up), [...at(1.08, -0.05 * up), ...at(0, up > 0 ? 0.95 : -0.95)]], 0.0088, INK);
      for (const k of [0, 1]) line([at(0.95 - k * 0.3, up > 0 ? 0.1 + k * 0.18 : -0.12 - k * 0.2), at(1.35 - k * 0.32, up > 0 ? 0.32 + k * 0.24 : -0.36 - k * 0.24)], 0.0045, INK);
    } else {
      // White, a flat round of colour, a pupil and one glint. Then the line all round, heavy on top.
      x.save(); x.beginPath(); x.ellipse(X(ex), Y(ey), w * U, h * H, s * 0.06, 0, TAU); x.fillStyle = '#fffaf2'; x.fill(); x.clip();
      const ix = ex - s * 0.003, iy = ey - 0.002; oval(ix, iy, 0.0295, 0.0365, f.deep); oval(ix, iy, 0.0262, 0.0328, f.iris);
      x.save(); x.beginPath(); x.ellipse(X(ix), Y(iy), 0.0262 * U, 0.0328 * H, 0, 0, TAU); x.clip(); x.globalAlpha = 0.55; x.fillStyle = f.deep; x.fillRect(0, Y(iy + 0.04), S, 0.031 * H); x.restore();
      oval(ix, iy, 0.0112, 0.0152, INK); oval(ix - 0.0095, iy + 0.0135, 0.0062, 0.0075, '#ffffff');
      x.globalAlpha = 0.16; x.fillStyle = INK; x.fillRect(0, Y(ey + h), S, 0.02 * H); x.globalAlpha = 1;
      const cut = f.lid ? 1 - f.lid * 1.15 : null;
      if (cut !== null) { x.fillStyle = f.skin; x.fillRect(X(ex - 0.06), Y(ey + 0.07), 0.12 * U, (0.07 - cut * h) * H); }
      x.restore();
      x.strokeStyle = INK; x.lineWidth = 0.0042 * U; x.beginPath(); x.ellipse(X(ex), Y(ey), w * U, h * H, s * 0.06, 0, TAU); if (cut === null) x.stroke(); else { x.save(); x.beginPath(); x.rect(0, Y(ey + cut * h), S, S); x.clip(); x.beginPath(); x.ellipse(X(ex), Y(ey), w * U, h * H, s * 0.06, 0, TAU); x.stroke(); x.restore(); }
      if (cut === null) shape([at(-1.06, 0.18), [...at(1.16, 0.44), ...at(-0.1, 2.05)], [...at(1.0, 0.1), ...at(1.12, 0.2)], [...at(-1.06, 0.18), ...at(0.05, 1.62)]], INK);
      else { const d = (f.brow ?? 0) < 0 ? 0.12 : -0.05; line([at(-1.08, cut - 0.04 + d), [...at(1.16, cut - 0.04 - d), ...at(0, cut + 0.18)]], 0.0088, INK); }
      const b = cut ?? 0.44; for (const k of [0, 1]) line([at(1.06 - k * 0.14, b - 0.02 + k * 0.16), at(1.42 - k * 0.16, b + 0.12 + k * 0.28)], 0.005, INK);
      for (const k of [0, 1]) line([at(0.66 - k * 0.42, -0.78 - k * 0.2), at(0.8 - k * 0.42, -1.06 - k * 0.2)], 0.0036, INK);
    }
    // Brows: thick at the nose and gone by the temple.
    const b = f.brow ?? 0, y0 = 0.062 - b * 0.016, y1 = 0.066 + b * 0.01; shape([[s * 0.044, y0], [s * 0.142, y1 - 0.004, s * 0.095, y0 + 0.028 - b * 0.004], [s * 0.046, y0 - 0.0105, s * 0.095, y0 + 0.014 - b * 0.004]], f.hair);
    if (f.freckles) for (const [p, q] of [[0.052, -0.078], [0.066, -0.086], [0.08, -0.077], [0.06, -0.097], [0.093, -0.09]]) { x.globalAlpha = 0.6; oval(s * p, q, 0.0023, 0.0023, '#7a4022'); x.globalAlpha = 1; }
  }
  soft(0, -0.066, 0.016, f.blush, 0.45, 0.6);
  const my = -0.116, lip = '#8a3a3e';
  if (f.mouth === 'grin' || f.mouth === 'open' || f.mouth === 'tongue') {
    const w = f.mouth === 'open' ? 0.02 : 0.026, d = f.mouth === 'open' ? 0.04 : f.mouth === 'grin' ? 0.036 : 0.024; x.save(); x.beginPath(); x.moveTo(X(-w), Y(my + 0.006)); x.quadraticCurveTo(X(0), Y(my), X(w), Y(my + 0.006)); x.bezierCurveTo(X(w * 0.9), Y(my - d), X(-w * 0.9), Y(my - d), X(-w), Y(my + 0.006)); x.closePath(); x.fillStyle = '#5a1f2a'; x.fill(); x.clip();
    if (f.mouth !== 'tongue') { x.fillStyle = '#fffaf2'; x.fillRect(X(-w), Y(my + 0.008), 2 * w * U, 0.0105 * H); } if (f.mouth !== 'grin') oval(0, my - d * 0.8, w * 0.7, d * 0.5, '#d9707f'); x.restore();
    if (f.mouth === 'tongue') { x.fillStyle = '#d9707f'; x.beginPath(); x.roundRect(X(0.001), Y(my - 0.004), 0.019 * U, 0.03 * H, [0, 0, 20, 20]); x.fill(); line([[0.0105, my - 0.008], [0.0105, my - 0.024]], 0.0018, '#a8465a', 0.8); }
    line([[-w - 0.003, my + 0.009], [w + 0.003, my + 0.009, 0, my - 0.003]], 0.0036, lip);
  } else if (f.mouth === 'smile') line([[-0.022, my + 0.004], [0.026, my + 0.009, 0.004, my - 0.018]], 0.0046, lip);
  else if (f.mouth === 'hum') { line([[-0.014, my + 0.002], [0, my + 0.002, -0.007, my - 0.008]], 0.0042, lip); line([[0, my + 0.002], [0.014, my + 0.002, 0.007, my - 0.008]], 0.0042, lip); }
  else line([[-0.013, my], [0.013, my, 0, my + (f.mouth === 'small' ? 0.007 : 0.002)]], 0.0046, lip);
  if (f.beauty) oval(...f.beauty, 0.0028, 0.0028, '#3a1a24');
  if (f.plaster) { x.save(); x.translate(X(0.002), Y(-0.058)); x.rotate(-0.12); x.fillStyle = '#ffe0b8'; x.beginPath(); x.roundRect(-0.027 * U, -0.007 * H, 0.054 * U, 0.014 * H, 12); x.fill(); x.fillStyle = '#e8b48a'; x.fillRect(-0.01 * U, -0.007 * H, 0.02 * U, 0.014 * H); x.restore(); }
  if (f.star) { x.save(); x.translate(X(0.142), Y(-0.076)); x.rotate(0.2); x.fillStyle = '#e9b64e'; x.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, r = i % 2 ? 8 : 19; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill(); x.restore(); }
  return c;
}
