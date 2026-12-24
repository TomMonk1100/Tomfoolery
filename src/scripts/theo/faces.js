/** Faces, printed flat and wrapped on: eyes, lashes, brows, freckles, mouths. */
import { canvas } from './paint.js';
import { TAU } from './util.js';

/** The four in the band. Numbers are in the head's own units, a head being about 0.45 wide. */
export const FACES = {
  serrana: { skin: '#ffdcc2', iris: ['#3b1230', '#b3246e', '#ff8fc0'], lid: '#ff7fb0', brow: '#a32c62', mouth: 'tongue', blush: '#ff6f86', beauty: [0.062, -0.088], wing: 1.1 },
  poblana: { skin: '#d99a6c', iris: ['#12301c', '#2f8f4a', '#b6ec86'], lid: '#6a4aa8', brow: '#2f6a36', mouth: 'smile', blush: '#d9604e', wink: 1, freckles: true, wing: 0.8 },
  cayenne: { skin: '#f8cfa8', iris: ['#3a1206', '#c4501c', '#ffc45c'], lid: '#ffb03a', brow: '#9a2a18', mouth: 'grin', blush: '#ff7a5c', plaster: true, wing: 0.9, fierce: 1 },
  habanera: { skin: '#9a6240', iris: ['#0c2430', '#1c7f8a', '#8fe6da'], lid: '#2fa39a', brow: '#4a2a1c', mouth: 'flat', blush: '#c0503c', sleepy: 1, wing: 1.2, star: true },
};
const S = 1024, X = (x) => (0.5 + x / 0.5) * S, Y = (y) => (0.5 - (y + 0.02) / 0.46) * S, U = S / 0.5, H = S / 0.46;

export function paintFace(f) {
  const [c, x] = canvas(S, S); x.fillStyle = f.skin; x.fillRect(0, 0, S, S); x.lineCap = x.lineJoin = 'round';
  const soft = (px, py, r, col, a, sy = 1) => { x.save(); x.translate(X(px), Y(py)); x.scale(1, sy); const g = x.createRadialGradient(0, 0, 0, 0, 0, r * U); g.addColorStop(0, col); g.addColorStop(0.45, col); g.addColorStop(1, `${col}00`); x.globalAlpha = a; x.fillStyle = g; x.fillRect(-r * U, -r * U, 2 * r * U, 2 * r * U); x.restore(); };
  const line = (pts, w, col, a = 1) => { x.globalAlpha = a; x.strokeStyle = col; x.lineWidth = w * U; x.beginPath(); pts.forEach(([p, q], i) => { if (!i) x.moveTo(X(p), Y(q)); else if (pts[i].length === 4) x.quadraticCurveTo(X(pts[i][2]), Y(pts[i][3]), X(p), Y(q)); else x.lineTo(X(p), Y(q)); }); x.stroke(); x.globalAlpha = 1; };
  const lash = '#1d1420';
  for (const s of [-1, 1]) {
    soft(s * 0.135, -0.088, 0.052, f.blush, 0.5, 0.68); soft(s * 0.092, 0.02, 0.066, f.lid, 0.42, 0.62);
    line([[s * 0.118, -0.082], [s * 0.128, -0.094]], 0.0024, f.blush, 0.75); line([[s * 0.131, -0.081], [s * 0.141, -0.093]], 0.0024, f.blush, 0.75); line([[s * 0.144, -0.08], [s * 0.154, -0.092]], 0.0024, f.blush, 0.75);
    const ex = s * 0.09, ey = -0.022, w = 0.041, h = 0.051;
    if (f.wink === s) {
      line([[ex - 0.042, ey - 0.006], [ex + 0.042, ey - 0.006, ex, ey + 0.036]], 0.0085, lash); for (const k of [0, 1, 2]) line([[ex + s * (0.022 + k * 0.009), ey + 0.012 - k * 0.006], [ex + s * (0.034 + k * 0.012), ey + 0.024 - k * 0.012]], 0.0045, lash);
    } else {
      // White, then the iris, then everything that casts a shadow on them.
      const shape = () => { x.beginPath(); x.moveTo(X(ex - s * w), Y(ey - 0.008)); x.bezierCurveTo(X(ex - s * w * 0.86), Y(ey + h * 1.05), X(ex + s * w * 0.75), Y(ey + h * 1.12), X(ex + s * w * 1.06), Y(ey + 0.012)); x.bezierCurveTo(X(ex + s * w * 0.95), Y(ey - h * 0.95), X(ex - s * w * 0.6), Y(ey - h * 1.12), X(ex - s * w), Y(ey - 0.008)); x.closePath(); };
      x.save(); shape(); x.fillStyle = '#fffaf4'; x.fill(); x.clip();
      const ix = ex - s * 0.002, iy = ey - 0.003, rx = 0.031, ry = 0.041, g = x.createLinearGradient(0, Y(iy + ry), 0, Y(iy - ry)); g.addColorStop(0, f.iris[0]); g.addColorStop(0.45, f.iris[1]); g.addColorStop(1, f.iris[2]);
      const oval = (px, py, a, b, col) => { x.fillStyle = col; x.beginPath(); x.ellipse(X(px), Y(py), a * U, b * H, 0, 0, TAU); x.fill(); };
      oval(ix, iy, rx * 1.06, ry * 1.05, f.iris[0]); oval(ix, iy, rx * 0.96, ry * 0.96, g);
      x.globalAlpha = 0.35; x.strokeStyle = f.iris[2]; x.lineWidth = 2.4; for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; x.beginPath(); x.moveTo(X(ix) + Math.cos(a) * rx * U * 0.5, Y(iy) + Math.sin(a) * ry * H * 0.5); x.lineTo(X(ix) + Math.cos(a) * rx * U * (0.72 + (i % 3) * 0.08), Y(iy) + Math.sin(a) * ry * H * (0.72 + (i % 3) * 0.08)); x.stroke(); } x.globalAlpha = 1;
      oval(ix, iy + 0.002, 0.0145, 0.02, '#140c18'); { const q = x.createLinearGradient(0, Y(ey + h), 0, Y(ey + h * 0.1)); q.addColorStop(0, 'rgba(30,14,34,.75)'); q.addColorStop(1, 'rgba(30,14,34,0)'); x.fillStyle = q; x.fillRect(0, 0, S, S); }
      oval(ix - 0.0105, iy + 0.0165, 0.0092, 0.0108, '#ffffff'); oval(ix + 0.012, iy - 0.018, 0.0048, 0.0056, 'rgba(255,255,255,.92)'); oval(ix + 0.003, iy - 0.029, 0.013, 0.005, 'rgba(255,255,255,.28)');
      if (f.sleepy) { x.fillStyle = f.lid; x.beginPath(); x.moveTo(X(ex - 0.08), Y(ey + 0.09)); x.lineTo(X(ex + 0.08), Y(ey + 0.09)); x.lineTo(X(ex + 0.08), Y(ey + 0.016)); x.quadraticCurveTo(X(ex), Y(ey + 0.026), X(ex - 0.08), Y(ey + 0.016)); x.fill(); }
      x.restore();
      // Upper lashes: one thick stroke that swells outwards and flicks up at the end.
      const top = f.sleepy ? 0.02 : 0.043; x.fillStyle = lash; x.beginPath(); x.moveTo(X(ex - s * w * 1.05), Y(ey - 0.012)); x.bezierCurveTo(X(ex - s * w * 0.8), Y(ey + top + 0.006), X(ex + s * w * 0.6), Y(ey + top + 0.014), X(ex + s * (w * 1.06 + 0.017 * f.wing)), Y(ey + 0.024 + 0.012 * f.wing)); x.bezierCurveTo(X(ex + s * w * 0.95), Y(ey + 0.014), X(ex + s * w * 0.95), Y(ey + 0.01), X(ex + s * w * 1.02), Y(ey + 0.002)); x.bezierCurveTo(X(ex + s * w * 0.55), Y(ey + top - 0.004), X(ex - s * w * 0.6), Y(ey + top - 0.004), X(ex - s * w * 1.05), Y(ey - 0.012)); x.fill();
      for (const k of [0, 1]) line([[ex + s * (w * 0.95 - k * 0.012), ey + 0.018 + k * 0.012], [ex + s * (w * 1.1 + 0.014 - k * 0.006), ey + 0.018 + k * 0.022 + 0.008, ex + s * (w * 1.1), ey + 0.014 + k * 0.014]], 0.0042, lash);
      line([[ex - s * w * 0.35, ey - h * 0.86], [ex + s * w * 0.85, ey - h * 0.48, ex + s * w * 0.45, ey - h * 0.95]], 0.0028, lash, 0.7); if (!f.sleepy) line([[ex - s * w * 0.7, ey + 0.047], [ex + s * w * 0.95, ey + 0.043, ex, ey + 0.071]], 0.0026, '#7a3a44', 0.6);
    }
    line([[s * 0.05, 0.056 - (f.fierce ? 0.012 : 0)], [s * 0.134, 0.056 + (f.sleepy ? -0.006 : 0), s * 0.1, 0.08 + (f.fierce ? 0.006 : 0)]], 0.0078, f.brow, 0.92);
    if (f.freckles) for (const [a, b] of [[0.052, -0.074], [0.066, -0.082], [0.08, -0.073], [0.06, -0.093], [0.092, -0.086]]) { x.fillStyle = '#8a4a2c'; x.globalAlpha = 0.6; x.beginPath(); x.arc(X(s * a), Y(b), 4.6, 0, TAU); x.fill(); x.globalAlpha = 1; }
  }
  soft(0, -0.066, 0.014, f.blush, 0.4, 0.6);
  const my = -0.108;
  if (f.mouth === 'tongue' || f.mouth === 'grin') {
    const w = f.mouth === 'grin' ? 0.036 : 0.026, d = f.mouth === 'grin' ? 0.03 : 0.034; x.save(); x.beginPath(); x.moveTo(X(-w), Y(my + 0.004)); x.quadraticCurveTo(X(0), Y(my - 0.004), X(w), Y(my + 0.004)); x.bezierCurveTo(X(w * 0.9), Y(my - d), X(-w * 0.9), Y(my - d), X(-w), Y(my + 0.004)); x.closePath(); x.fillStyle = '#5a1526'; x.fill(); x.clip();
    x.fillStyle = '#fffaf2'; x.fillRect(X(-w), Y(my + 0.006), 2 * w * U, (f.mouth === 'grin' ? 0.012 : 0.0085) * H); x.fillStyle = '#ff6f86'; x.beginPath(); x.ellipse(X(0), Y(my - d * 0.86), w * 0.62 * U, d * 0.5 * H, 0, 0, TAU); x.fill(); x.restore();
    if (f.mouth === 'tongue') { x.fillStyle = '#ff7288'; x.beginPath(); x.moveTo(X(-0.012), Y(my - 0.014)); x.lineTo(X(-0.012), Y(my - 0.033)); x.arc(X(0), Y(my - 0.033), 0.012 * U, Math.PI, 0, true); x.lineTo(X(0.012), Y(my - 0.014)); x.fill(); line([[0, my - 0.015], [0, my - 0.034]], 0.002, '#c43f5c', 0.7); }
    line([[-w - 0.004, my + 0.008], [w + 0.004, my + 0.008, 0, my - 0.006]], 0.004, '#6b2434'); if (f.mouth === 'grin') { x.fillStyle = '#fffaf2'; x.beginPath(); x.moveTo(X(0.02), Y(my - 0.004)); x.lineTo(X(0.029), Y(my - 0.004)); x.lineTo(X(0.0245), Y(my - 0.017)); x.fill(); }
  } else if (f.mouth === 'smile') line([[-0.026, my + 0.006], [0.03, my + 0.01, 0.004, my - 0.02]], 0.0054, '#7a2f38'); else { line([[-0.017, my - 0.001], [0.017, my - 0.001, 0, my + 0.004]], 0.005, '#5a2028'); soft(0, my - 0.01, 0.018, '#b8483f', 0.45, 0.4); }
  if (f.beauty) { x.fillStyle = '#3a1a24'; x.beginPath(); x.arc(X(f.beauty[0]), Y(f.beauty[1]), 5.5, 0, TAU); x.fill(); }
  if (f.plaster) { x.save(); x.translate(X(0.002), Y(-0.056)); x.rotate(-0.12); x.fillStyle = '#ffe0b8'; x.beginPath(); x.roundRect(-0.03 * U, -0.0075 * H, 0.06 * U, 0.015 * H, 12); x.fill(); x.fillStyle = '#f2b98a'; x.fillRect(-0.011 * U, -0.0075 * H, 0.022 * U, 0.015 * H); x.restore(); }
  if (f.star) { x.save(); x.translate(X(0.142), Y(-0.07)); x.rotate(0.2); x.fillStyle = '#ffd24a'; x.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, r = i % 2 ? 8 : 19; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill(); x.restore(); }
  return c;
}
