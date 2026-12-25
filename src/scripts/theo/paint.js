/** Painted surfaces: canvases covered in brush strokes. No image files. */
import * as T from './three.js';
import { seeded, TAU } from './util.js';

const rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
export const css = (h, a = 1, j = 0) => { const [r, g, b] = rgb(h); return `rgba(${(r + j) | 0},${(g + j) | 0},${(b + j) | 0},${a})`; };

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

export function texture(c, repeat) {
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

/** Loose strokes over whatever is there. Tiles when `tile`. */
export function strokes(x, w, h, r, { colors, n = 600, len = 60, wide = 14, alpha = 0.12, angle = 0, spread = 0.5, tile = true }) {
  x.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const px = r() * w, py = r() * h, a = angle + (r() - 0.5) * spread, l = len * (0.4 + r());
    x.strokeStyle = css(colors[Math.floor(r() * colors.length)], alpha * (0.4 + r()));
    x.lineWidth = wide * (0.3 + r());
    const dx = Math.cos(a) * l, dy = Math.sin(a) * l, bend = (r() - 0.5) * l * 0.3;
    for (const ox of tile ? [0, -w, w] : [0]) for (const oy of tile ? [0, -h, h] : [0]) {
      if (px + ox < -l * 2 || px + ox > w + l * 2 || py + oy < -l * 2 || py + oy > h + l * 2) continue;
      x.beginPath(); x.moveTo(px + ox, py + oy);
      x.quadraticCurveTo(px + ox + dx / 2 - dy * 0.1 + bend, py + oy + dy / 2 + bend, px + ox + dx, py + oy + dy);
      x.stroke();
    }
  }
}

export function plaster() {
  const [c, x] = canvas(1024, 1024), r = seeded(5);
  x.fillStyle = '#6f8f9c'; x.fillRect(0, 0, 1024, 1024);
  strokes(x, 1024, 1024, r, { colors: [0x5d7f90, 0x86a5a8, 0x6a8798, 0x7a96a6, 0x628a90], n: 900, len: 150, wide: 60, alpha: 0.12, spread: 6 });
  strokes(x, 1024, 1024, r, { colors: [0x9ab5b2, 0x547486, 0x8aa0b0], n: 700, len: 50, wide: 8, alpha: 0.13, spread: 6 });
  return texture(c, [1, 1]);
}

export function planks() {
  const S = 1024, [c, x] = canvas(S, S), r = seeded(11), n = 14, w = S / n;
  const tones = [0xa9705a, 0x9c644f, 0xb57d62, 0x93604f, 0xa86a50, 0xba8468];
  for (let i = 0; i < n; i++) {
    let y = -r() * 350;
    while (y < S) {
      const l = 250 + r() * 350, t = tones[Math.floor(r() * tones.length)];
      x.save(); x.beginPath(); x.rect(i * w, y, w, l); x.clip();
      x.fillStyle = css(t); x.fillRect(i * w, y, w, l);
      for (let k = 0; k < 46; k++) {
        x.strokeStyle = css(r() < 0.5 ? 0x6b3f3c : 0xdca37c, 0.06 + r() * 0.13);
        x.lineWidth = 0.5 + r() * 4.5;
        const gx = i * w + r() * w, s = r() * 9;
        x.beginPath(); x.moveTo(gx, y);
        for (let q = 0; q <= l; q += 30) x.lineTo(gx + Math.sin(q / 75 + s) * 2.5, y + q);
        x.stroke();
      }
      if (r() < 0.4) { x.fillStyle = 'rgba(80,42,42,.35)'; x.beginPath(); x.ellipse(i * w + w * (0.3 + r() * 0.4), y + l * r(), 4, 8.5, 0, 0, TAU); x.fill(); }
      x.strokeStyle = 'rgba(255,214,170,.28)'; x.lineWidth = 2.5; x.strokeRect(i * w + 2.5, y + 2.5, w - 5, l - 5);
      x.restore();
      x.fillStyle = 'rgba(58,28,38,.75)'; x.fillRect(i * w, y - 1, w, 2.5);
      y += l;
    }
    x.fillStyle = 'rgba(58,28,38,.8)'; x.fillRect(i * w - 1.5, 0, 3, S);
  }
  return texture(c, [1, 1]);
}

/** Neutral wood, tinted by the material's own colour. */
export function wood() {
  const [c, x] = canvas(512, 512), r = seeded(3);
  x.fillStyle = '#e8dccf'; x.fillRect(0, 0, 512, 512);
  strokes(x, 512, 512, r, { colors: [0xb99a86, 0xffffff, 0xc9ab92, 0xa8877a], n: 420, len: 260, wide: 7, alpha: 0.28, spread: 0.08 });
  strokes(x, 512, 512, r, { colors: [0xfff4e4, 0x9a7468], n: 90, len: 120, wide: 26, alpha: 0.12, spread: 0.2 });
  return texture(c, [1, 1]);
}

export function cloth(base, a, b, { hollow = false } = {}) {
  const [c, x] = canvas(512, 512), r = seeded(base & 1023);
  x.fillStyle = css(base); x.fillRect(0, 0, 512, 512);
  strokes(x, 512, 512, r, { colors: [a, b], n: 700, len: 46, wide: 9, alpha: 0.2, spread: 0.4 });
  strokes(x, 512, 512, r, { colors: [a, b], n: 700, len: 46, wide: 7, alpha: 0.16, spread: 0.4, angle: Math.PI / 2 });
  for (let i = 0; i < 512; i += 6) { x.fillStyle = `rgba(30,10,20,${i % 12 ? 0.05 : 0.09})`; x.fillRect(0, i, 512, 2); x.fillRect(i, 0, 2, 512); }
  if (hollow) {
    x.save();
    x.translate(256, 268);
    x.scale(1.18, 0.88);
    const g = x.createRadialGradient(0, 0, 12, 0, 0, 150);
    g.addColorStop(0, 'rgba(42, 16, 18, 0.14)');
    g.addColorStop(0.55, 'rgba(42, 16, 18, 0.07)');
    g.addColorStop(1, 'rgba(42, 16, 18, 0)');
    x.fillStyle = g;
    x.beginPath();
    x.arc(0, 0, 150, 0, TAU);
    x.fill();
    x.restore();
  }
  return texture(c, [1, 1]);
}

export function rug() {
  const W = 1024, H = 684, sc = 2 / 3, [c, x] = canvas(W, H), r = seeded(8);
  const red = '#a9463c', cream = '#e8cfa6', ink = '#5a3a52', gold = '#d08d4a', teal = '#4c7f80';
  x.fillStyle = red; x.fillRect(0, 0, W, H);
  const frame = (m, t, col) => { x.strokeStyle = col; x.lineWidth = t * sc; x.strokeRect(m * sc, m * sc, W - 2 * m * sc, H - 2 * m * sc); };
  frame(22, 44, ink); frame(84, 72, cream); frame(136, 16, gold); frame(166, 22, teal);
  const dia = (cx, cy, a, b, col) => { x.fillStyle = col; x.beginPath(); const s = 7; for (let k = 0; k < 4; k++) for (let i = 0; i < s; i++) { const t = i / s, u = (i + 1) / s, sx = [1, -1, -1, 1][k], sy = [1, 1, -1, -1][k]; if (k % 2) { x.lineTo(cx + sx * a * t, cy + sy * b * (1 - t)); x.lineTo(cx + sx * a * u, cy + sy * b * (1 - t)); } else { x.lineTo(cx + sx * a * (1 - t), cy + sy * b * t); x.lineTo(cx + sx * a * (1 - t), cy + sy * b * u); } } x.closePath(); x.fill(); };
  for (let i = 0; i < 22; i++) { const px = 100 * sc + i * ((W - 200 * sc) / 21); for (const y of [84 * sc, H - 84 * sc]) dia(px, y, 26 * sc, 26 * sc, i % 2 ? red : teal); }
  for (let i = 1; i < 14; i++) { const py = 84 * sc + i * ((H - 168 * sc) / 14); for (const px of [84 * sc, W - 84 * sc]) dia(px, py, 26 * sc, 26 * sc, i % 2 ? red : teal); }
  // One big medallion, small stars around it, plenty of plain red to nap on.
  { const cx = W / 2, cy = H / 2; for (const [a, b, col] of [[400, 270, ink], [366, 244, cream], [316, 208, red], [210, 138, teal], [172, 112, cream], [128, 82, gold], [70, 44, ink]]) dia(cx, cy, a * sc, b * sc, col); }
  for (const [px, py] of [[0.2, 0.28], [0.2, 0.72], [0.8, 0.28], [0.8, 0.72]]) { dia(W * px, H * py, 74 * sc, 74 * sc, ink); dia(W * px, H * py, 52 * sc, 52 * sc, gold); dia(W * px, H * py, 24 * sc, 24 * sc, cream); }
  for (const px of [0.165, 0.835]) { dia(W * px, H * 0.5, 40 * sc, 40 * sc, teal); dia(W * px, H * 0.5, 18 * sc, 18 * sc, cream); }
  strokes(x, W, H, r, { colors: [0xfff0d0, 0x3a1a30, 0xffc080], n: 1600, len: 34 * sc, wide: 5 * sc, alpha: 0.13, spread: 0.25, tile: false });
  for (let i = 0; i < H; i += Math.round(5)) { x.fillStyle = 'rgba(40,12,30,.09)'; x.fillRect(0, i, W, 2); }
  return texture(c);
}

export function cardboard() {
  const [c, x] = canvas(512, 512), r = seeded(21);
  x.fillStyle = '#d0a06a'; x.fillRect(0, 0, 512, 512);
  strokes(x, 512, 512, r, { colors: [0xb98450, 0xe6bd88, 0xc79560], n: 500, len: 90, wide: 14, alpha: 0.18, spread: 0.3 });
  for (let i = 0; i < 512; i += 16) { x.fillStyle = 'rgba(110,66,34,.07)'; x.fillRect(i, 0, 6, 512); }
  return texture(c);
}

/** A soft round dark spot, for things that touch the floor. */
export function blob() {
  const [c, x] = canvas(128, 128), g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.62)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}

/** Downtown from an upstairs window. Returns the painting and its lit windows. */
export function town() {
  const W = 2048, H = 1024, [c, x] = canvas(W, H), [g, y] = canvas(W, H), r = seeded(44);
  y.fillStyle = '#000'; y.fillRect(0, 0, W, H);
  const bricks = [0xa85c48, 0x8f5046, 0xb97a58, 0xc79a72, 0x7d5560, 0xb06a50, 0x94705e];
  const block = (px, top, w, tone, k) => {
    x.fillStyle = css(tone); x.fillRect(px, top, w, H - top);
    x.save(); x.beginPath(); x.rect(px, top, w, H - top); x.clip();
    for (let i = 0; i < 60; i++) { x.fillStyle = css(r() < 0.5 ? 0x5a3040 : 0xffd0a0, 0.05 + r() * 0.08); x.fillRect(px + r() * w, top + r() * 500, 20 + r() * 60, 6 + r() * 10); }
    x.fillStyle = 'rgba(50,26,50,.22)'; x.fillRect(px + w * 0.86, top, w * 0.14, H);
    x.restore();
    x.fillStyle = css(tone, 1, 26); x.fillRect(px - 7, top - 12, w + 14, 20);
    x.fillStyle = 'rgba(60,30,50,.5)'; x.fillRect(px - 2, top + 8, w + 4, 7);
    if (r() < 0.6) { x.fillStyle = css(tone, 1, 10); x.fillRect(px + w * 0.3, top - 34, w * 0.4, 24); x.fillStyle = css(tone, 1, 32); x.fillRect(px + w * 0.28, top - 40, w * 0.44, 9); }
    const cols = Math.max(2, Math.floor(w / 52)), gap = w / cols;
    for (let row = 0; row < 7; row++) for (let i = 0; i < cols; i++) {
      const wx = px + gap * (i + 0.5) - 11, wy = top + 40 + row * 78;
      x.fillStyle = '#e9d6b8'; x.fillRect(wx - 4, wy - 5, 30, 50);
      x.fillStyle = '#4c5b78'; x.beginPath(); x.roundRect(wx, wy, 22, 40, [9, 9, 0, 0]); x.fill();
      x.fillStyle = 'rgba(200,225,240,.45)'; x.fillRect(wx + 3, wy + 5, 6, 30);
      x.fillStyle = '#e9d6b8'; x.fillRect(wx, wy + 18, 22, 3);
      if (r() < k) { y.fillStyle = r() < 0.8 ? `rgba(255,${180 + r() * 40 | 0},96,1)` : 'rgba(150,190,255,1)'; y.beginPath(); y.roundRect(wx, wy, 22, 40, [9, 9, 0, 0]); y.fill(); }
    }
  };
  // The water tower stands over everything.
  x.strokeStyle = '#6d7a90'; x.lineWidth = 9;
  for (const o of [-46, -16, 16, 46]) { x.beginPath(); x.moveTo(1320 + o * 0.8, 250); x.lineTo(1320 + o * 1.5, 760); x.stroke(); }
  x.lineWidth = 4; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(1270 - i * 6, 330 + i * 80); x.lineTo(1372 + i * 6, 390 + i * 80); x.moveTo(1372 + i * 6, 330 + i * 80); x.lineTo(1270 - i * 6, 390 + i * 80); x.stroke(); }
  const tank = x.createLinearGradient(1240, 0, 1400, 0); tank.addColorStop(0, '#f3efe2'); tank.addColorStop(0.6, '#cbd0d4'); tank.addColorStop(1, '#8a96aa');
  x.fillStyle = tank; x.beginPath(); x.moveTo(1240, 180); x.quadraticCurveTo(1320, 96, 1400, 180); x.lineTo(1400, 238); x.quadraticCurveTo(1320, 300, 1240, 238); x.fill();
  x.fillStyle = '#5a6880'; x.fillRect(1234, 200, 172, 8); x.fillRect(1316, 104, 8, 30);
  y.fillStyle = '#ff5a48'; y.beginPath(); y.arc(1320, 102, 7, 0, TAU); y.fill();
  for (let px = -30; px < W;) { const w = 150 + r() * 130; block(px, 430 + r() * 90, w, bricks[Math.floor(r() * bricks.length)], 0.38); px += w + 4; }
  // Trees between the rows.
  for (let i = 0; i < 26; i++) { const px = r() * W, py = 640 + r() * 70; for (let k = 0; k < 26; k++) { x.fillStyle = css([0x54704e, 0x6d8a52, 0x3f5a50, 0x8a9a58][Math.floor(r() * 4)], 0.8); x.beginPath(); x.ellipse(px + (r() - 0.5) * 110, py + (r() - 0.5) * 80, 12 + r() * 18, 9 + r() * 12, r() * 3, 0, TAU); x.fill(); } }
  for (let px = -60; px < W;) { const w = 210 + r() * 190; block(px, 690 + r() * 60, w, bricks[Math.floor(r() * bricks.length)], 0.5); px += w + 6; }
  // A crooked chimney and two aerials, because roofs have them.
  x.strokeStyle = '#4a4056'; x.lineWidth = 4; for (const px of [420, 905, 1610]) { x.beginPath(); x.moveTo(px, 720); x.lineTo(px, 590); x.moveTo(px - 28, 610); x.lineTo(px + 28, 602); x.moveTo(px - 18, 630); x.lineTo(px + 18, 624); x.stroke(); }
  return { map: texture(c), glow: texture(g) };
}

/** A monstera leaf, tip up, on nothing: a heart with deep splits from the edge and holes by the rib. */
export function monstera(seed) {
  const S = 512, [c, x] = canvas(S, S), r = seeded(seed), cx = S / 2, notch = S * 0.8;
  x.beginPath(); x.moveTo(cx, notch); x.bezierCurveTo(cx - 40, S * 0.97, S * 0.13, S * 1.0, S * 0.05, S * 0.7); x.bezierCurveTo(-S * 0.02, S * 0.4, S * 0.26, S * 0.14, cx, S * 0.02);
  x.bezierCurveTo(S * 0.74, S * 0.14, S * 1.02, S * 0.4, S * 0.95, S * 0.7); x.bezierCurveTo(S * 0.87, S * 1.0, cx + 40, S * 0.97, cx, notch); x.save(); x.clip();
  const g = x.createLinearGradient(0, S, S * 0.3, 0); g.addColorStop(0, '#2f6b46'); g.addColorStop(0.6, '#438a50'); g.addColorStop(1, '#6aa858'); x.fillStyle = g; x.fillRect(0, 0, S, S);
  strokes(x, S, S, r, { colors: [0x2c6444, 0x74b562, 0x3f8450], n: 260, len: 90, wide: 16, alpha: 0.22, angle: -0.9, spread: 1.6, tile: false });
  const ribs = []; for (const k of [-1, 1]) for (let i = 0; i < 6; i++) { const y = S * (0.74 - i * 0.108), len = S * [0.44, 0.47, 0.46, 0.4, 0.31, 0.2][i], a = 0.12 - i * 0.13 - 0.12; ribs.push([k, y, len, a]); }
  x.strokeStyle = 'rgba(200,226,150,.75)'; x.lineCap = 'round'; x.lineWidth = 9; x.beginPath(); x.moveTo(cx, notch); x.lineTo(cx, S * 0.05); x.stroke(); x.lineWidth = 4;
  for (const [k, y, len, a] of ribs) { x.beginPath(); x.moveTo(cx, y); x.quadraticCurveTo(cx + k * len * 0.5, y + a * len * 0.4 - 12, cx + k * len, y + a * len); x.stroke(); }
  x.restore(); x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000';
  // Splits run in from the edge between the ribs, wide at the edge and round at the end.
  for (const [k, y, len, a] of ribs.slice(0, 5).concat(ribs.slice(6, 11))) {
    const y1 = y - S * 0.054, from = len * (0.42 + r() * 0.14), to = S * 0.62, wide = 15 + r() * 7, m = Math.tan(a - 0.05);
    x.beginPath(); x.moveTo(cx + k * to, y1 + m * to - wide * 1.3); x.lineTo(cx + k * from, y1 + m * from - wide * 0.4); x.quadraticCurveTo(cx + k * (from - wide * 0.8), y1 + m * from, cx + k * from, y1 + m * from + wide * 0.4); x.lineTo(cx + k * to, y1 + m * to + wide * 1.3); x.fill();
    if (r() < 0.8) { x.beginPath(); x.ellipse(cx + k * len * 0.2, y1 + m * len * 0.2, 20, 8, k * (a - 0.1), 0, TAU); x.fill(); }
  }
  if (seed === 3) {
    // One small cat-sized bite notch out of the outer lower-right lobe edge.
    x.beginPath();
    x.arc(S * 0.915, S * 0.79, 19, 0, TAU);
    x.arc(S * 0.892, S * 0.822, 15, 0, TAU);
    x.fill();
    x.beginPath();
    x.moveTo(S * 0.95, S * 0.75);
    x.lineTo(S * 0.862, S * 0.79);
    x.lineTo(S * 0.88, S * 0.848);
    x.lineTo(S * 0.95, S * 0.835);
    x.closePath();
    x.fill();
  }
  return c;
}
