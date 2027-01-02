// A pen with the same handle as a 2D canvas's, that draws flat coloured triangles into the 3D scene. So every flat
// effect (shards, rings, lightning, warnings) is written once, and here it glows.
import * as T from 'three';

const TAU = Math.PI * 2, tones = new Map();
function tone(c) {
  let t = tones.get(c);
  if (!t) { const a = /^rgba\((.+),\s*([\d.]+)\)$/.exec(c), k = new T.Color(a ? `rgb(${a[1]})` : c); tones.set(c, (t = [k.r, k.g, k.b, a ? Number(a[2]) : 1])); }
  return t;
}
export class GlPen {
  constructor(most = 30000, { add = false, depth = true } = {}) {
    this.most = most; this.n = 0; this.hot = 1.5; this.z = 0;
    this.pos = new Float32Array(most * 3); this.col = new Float32Array(most * 4); this.mid = new Float32Array(most);
    const g = this.geo = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('tint', new T.BufferAttribute(this.col, 4).setUsage(T.DynamicDrawUsage));
    g.setAttribute('mid', new T.BufferAttribute(this.mid, 1).setUsage(T.DynamicDrawUsage));
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: depth, side: T.DoubleSide, blending: add ? T.AdditiveBlending : T.NormalBlending,
      vertexShader: 'attribute vec4 tint; attribute float mid; varying vec4 v; varying float m; void main() { v = tint; m = mid; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec4 v; varying float m; void main() { float k = clamp(m, 0.0, 1.0); gl_FragColor = vec4(v.rgb, v.a * k * k * (1.7 - 0.7 * k)); }' }));
    this.mesh.frustumCulled = false;
    this.stack = []; this.clear();
  }
  clear() { this.n = 0; this.a = 1; this.b = 0; this.c = 0; this.d = 1; this.e = 0; this.f = 0; this.globalAlpha = 1; this.fillStyle = this.strokeStyle = '#fff'; this.lineWidth = 1; this.dash = []; this.lineDashOffset = 0; this.stack.length = 0; this.subs = []; this.lineCap = this.lineJoin = ''; }
  flush() {
    const g = this.geo; g.setDrawRange(0, this.n); this.mesh.visible = this.n > 0;
    for (const [k, size] of [['position', 3], ['tint', 4], ['mid', 1]]) { const at = g.attributes[k]; at.clearUpdateRanges(); at.addUpdateRange(0, this.n * size); at.needsUpdate = true; }
  }
  save() { this.stack.push([this.a, this.b, this.c, this.d, this.e, this.f, this.globalAlpha, this.fillStyle, this.strokeStyle, this.lineWidth, this.hot]); }
  restore() { const s = this.stack.pop(); if (s) [this.a, this.b, this.c, this.d, this.e, this.f, this.globalAlpha, this.fillStyle, this.strokeStyle, this.lineWidth, this.hot] = s; }
  translate(x, y) { this.e += this.a * x + this.c * y; this.f += this.b * x + this.d * y; }
  rotate(t) { const c = Math.cos(t), s = Math.sin(t), { a, b, c: k, d } = this; this.a = a * c + k * s; this.b = b * c + d * s; this.c = k * c - a * s; this.d = d * c - b * s; }
  scale(x, y) { this.a *= x; this.b *= x; this.c *= y; this.d *= y; }
  setLineDash(d) { this.dash = d; }
  beginPath() { this.subs = []; }
  moveTo(x, y) { this.subs.push({ p: [x, y], shut: false }); }
  lineTo(x, y) { const s = this.subs[this.subs.length - 1]; if (s) s.p.push(x, y); else this.moveTo(x, y); }
  closePath() { const s = this.subs[this.subs.length - 1]; if (s) s.shut = true; }
  arc(x, y, r, from, to) { this.ellipse(x, y, r, r, 0, from, to); }
  ellipse(x, y, rx, ry, turn, from, to) {
    const whole = Math.abs(to - from) >= TAU - 1e-3, n = Math.max(6, Math.min(56, Math.ceil((8 + Math.max(rx, ry) * 0.5) * Math.abs(to - from) / TAU))), c = Math.cos(turn), s = Math.sin(turn);
    for (let i = 0; i <= n - (whole ? 1 : 0); i++) { const a = from + ((to - from) * i) / n, u = Math.cos(a) * rx, v = Math.sin(a) * ry, X = x + u * c - v * s, Y = y + u * s + v * c; if (i || (this.subs.length && !this.subs[this.subs.length - 1].shut && !whole)) this.lineTo(X, Y); else this.moveTo(X, Y); }
    if (whole) this.closePath();
  }
  roundRect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); }
  fillRect(x, y, w, h) { const c = this.use(this.fillStyle); this.tri(x, y, x + w, y, x + w, y + h, c); this.tri(x, y, x + w, y + h, x, y + h, c); }
  use(style) { const t = tone(style), h = this.hot; return [t[0] * h, t[1] * h, t[2] * h, t[3] * this.globalAlpha]; }
  put(x, y, c, alpha, mid = 1) {
    const i = this.n++, p = i * 3, q = i * 4;
    this.pos[p] = (this.a * x + this.c * y + this.e) / 10; this.pos[p + 1] = -(this.b * x + this.d * y + this.f) / 10; this.pos[p + 2] = this.z;
    this.col[q] = c[0]; this.col[q + 1] = c[1]; this.col[q + 2] = c[2]; this.col[q + 3] = alpha; this.mid[i] = mid;
  }
  tri(x1, y1, x2, y2, x3, y3, c) { if (this.n + 3 > this.most) return; this.put(x1, y1, c, c[3]); this.put(x2, y2, c, c[3]); this.put(x3, y3, c, c[3]); }
  /** Good for any shape that can be seen whole from its middle: all of ours. */
  fill() {
    const c = this.use(this.fillStyle);
    if (c[3] <= 0.002) return;
    for (const { p } of this.subs) {
      const n = p.length / 2; if (n < 3) continue;
      if (n === 3) { this.tri(p[0], p[1], p[2], p[3], p[4], p[5], c); continue; }
      let mx = 0, my = 0; for (let i = 0; i < n; i++) { mx += p[i * 2]; my += p[i * 2 + 1]; } mx /= n; my /= n;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.tri(mx, my, p[i * 2], p[i * 2 + 1], p[j * 2], p[j * 2 + 1], c); }
    }
  }
  stroke() {
    const c = this.use(this.strokeStyle), half = this.lineWidth / 2;
    if (c[3] <= 0.002 || half <= 0) return;
    const [on = 0, off = 0] = this.dash, cycle = on + off;
    for (const { p, shut } of this.subs) {
      const n = p.length / 2; let gone = this.lineDashOffset ?? 0;
      for (let i = 0; i < n - (shut ? 0 : 1); i++) {
        const j = (i + 1) % n, x1 = p[i * 2], y1 = p[i * 2 + 1], x2 = p[j * 2], y2 = p[j * 2 + 1], d = Math.hypot(x2 - x1, y2 - y1);
        if (d < 1e-6) continue;
        const ux = (x2 - x1) / d, uy = (y2 - y1) / d;
        if (!cycle) { this.seg(x1 - ux * half * 0.3, y1 - uy * half * 0.3, x2 + ux * half * 0.3, y2 + uy * half * 0.3, ux, uy, half, c); continue; }
        let at = -((gone % cycle) + cycle) % cycle;
        for (; at < d; at += cycle) { const s = Math.max(0, at), e = Math.min(d, at + on); if (e > s) this.seg(x1 + ux * s, y1 + uy * s, x1 + ux * e, y1 + uy * e, ux, uy, half, c); }
        gone += d;
      }
    }
  }
  seg(x1, y1, x2, y2, ux, uy, half, c) { const nx = -uy * half, ny = ux * half; this.tri(x1 + nx, y1 + ny, x2 + nx, y2 + ny, x2 - nx, y2 - ny, c); this.tri(x1 + nx, y1 + ny, x2 - nx, y2 - ny, x1 - nx, y1 - ny, c); }
  /** A soft round light, strongest in the middle. Canvases don't have this one. */
  soft(x, y, r, style, alpha = 1, hot = this.hot) {
    const t = tone(style), c = [t[0] * hot, t[1] * hot, t[2] * hot], n = 20;
    if (this.n + n * 3 > this.most) return;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; this.put(x, y, c, alpha); this.put(x + Math.cos(a) * r, y + Math.sin(a) * r, c, alpha, 0); this.put(x + Math.cos(b) * r, y + Math.sin(b) * r, c, alpha, 0); }
  }
  dispose() { this.geo.dispose(); this.mesh.material.dispose(); }
}
