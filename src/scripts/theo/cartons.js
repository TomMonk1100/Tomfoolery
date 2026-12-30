/** The blind boxes: laminated card, printed on every side, with a lid that opens. */
import * as T from './three.js';
import { canvas } from './paint.js';
import { FIGURES, PORTRAITS, SERIES } from './figures.js';
import { TAU } from './util.js';

/** Width and height of a box, in the room's units. */
export const BOX = { w: 0.155, h: 0.21 };
const FONT = '"Shantell Sans Variable", "Comic Sans MS", sans-serif', W = 480, H = 650;

const picture = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

function print(key, cast, onlySheet = false) {
  const s = SERIES[key], [a, b, c] = s.colors, all = FIGURES.filter((f) => f.series === key), band = key === 'band', light = key === 'light', off = key === 'off', tiny = key === 'tiny', ink = light ? c : '#fff8ea';
  const who = (x, id, cx, cy, k, flat) => { const i = PORTRAITS.order.indexOf(id), w = cast.width / PORTRAITS.across, h = cast.height / PORTRAITS.down; if (flat) { const [t, y] = canvas(w, h); y.drawImage(cast, (i % PORTRAITS.across) * w, Math.floor(i / PORTRAITS.across) * h, w, h, 0, 0, w, h); y.globalCompositeOperation = 'source-in'; y.fillStyle = flat; y.fillRect(0, 0, w, h); x.drawImage(t, cx - k / 2, cy - k / 2, k, k); } else x.drawImage(cast, (i % PORTRAITS.across) * w, Math.floor(i / PORTRAITS.across) * h, w, h, cx - k / 2, cy - k / 2, k, k); };
  const base = (w, h) => {
    const [k, x] = canvas(w, h), g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, w, h);
    if (band) { x.save(); x.translate(w / 2, h * 0.52); for (let i = 0; i < 18; i++) { x.rotate(TAU / 18); x.fillStyle = 'rgba(255,240,190,.2)'; x.beginPath(); x.moveTo(0, 0); x.lineTo(-w * 0.17, -h); x.lineTo(w * 0.17, -h); x.fill(); } x.restore(); x.fillStyle = 'rgba(42,22,38,.13)'; for (let j = 0; j < 14; j++) for (let i = 0; i < 26; i++) { x.beginPath(); x.arc(i * 20 + (j % 2) * 10, h - j * 17, Math.max(0, 7 - j * 0.5), 0, TAU); x.fill(); } }
    else if (light) { for (let i = 0; i < 60; i++) { const q = (i * 97) % 53 / 53; x.fillStyle = `rgba(230,255,220,${0.2 + q * 0.6})`; x.beginPath(); x.arc((i * 137) % w, ((i * 211) % (h * 0.62)), 0.8 + q * 2.4, 0, TAU); x.fill(); } const m = x.createRadialGradient(w / 2, h * 0.56, 10, w / 2, h * 0.56, w * 0.62); m.addColorStop(0, 'rgba(190,255,190,.62)'); m.addColorStop(1, 'rgba(190,255,190,0)'); x.fillStyle = m; x.fillRect(0, 0, w, h); }
    // A picnic cloth, and a sun that has been up for hours.
    else if (off) { x.fillStyle = 'rgba(255,244,214,.85)'; x.beginPath(); x.arc(w * 0.5, h * 0.5, w * 0.4, 0, TAU); x.fill(); const q = w / 12; for (let j = 0; j < 5; j++) for (let i = 0; i < 12; i++) { x.fillStyle = ['#fff6e4', '#e8a08c', '#d2604c'][(i % 2) + (j % 2)]; x.fillRect(i * q, h - (5 - j) * q, q + 1, q + 1); } }
    // Paw prints, walking off up the side, and a moon to do it by.
    else if (tiny) { x.fillStyle = '#f7d9a6'; x.beginPath(); x.arc(w / 2, h * 0.5, w * 0.41, 0, TAU); x.fill(); x.fillStyle = 'rgba(255,244,220,.2)'; for (let i = 0; i < 9; i++) { x.save(); x.translate(w * (i % 2 ? 0.13 : 0.06) + (i > 4 ? w * 0.81 : 0), h * (0.95 - (i % 5) * 0.17)); x.rotate(0.25); x.beginPath(); x.ellipse(0, 0, 13, 11, 0, 0, TAU); x.fill(); for (let j = -1.5; j < 2; j++) { x.beginPath(); x.ellipse(j * 9, -17 + Math.abs(j) * 3, 4.4, 6, 0, 0, TAU); x.fill(); } x.restore(); } }
    else { x.fillStyle = 'rgba(255,244,214,.75)'; x.beginPath(); x.arc(w / 2, h * 0.5, w * 0.36, 0, TAU); x.fill(); x.fillStyle = '#a5482c'; x.beginPath(); x.moveTo(0, h * 0.8); for (let i = 0; i <= 12; i++) x.lineTo((i / 12) * w, h * (0.76 + 0.035 * Math.sin(i * 1.9))); x.lineTo(w, h); x.lineTo(0, h); x.fill(); }
    return [k, x];
  };
  const words = (x, t, cx, cy, size, col, max, weight = 800) => { x.textAlign = 'center'; x.textBaseline = 'middle'; do { x.font = `${weight} ${size}px ${FONT}`; size -= 2; } while (x.measureText(t).width > max && size > 10); x.fillStyle = col; x.fillText(t, cx, cy); };
  const logo = (x, cx, cy, size, max) => { x.save(); x.translate(cx, cy); if (band) { x.rotate(-0.06); x.lineJoin = 'round'; x.strokeStyle = c; x.lineWidth = size * 0.3; x.textAlign = 'center'; x.textBaseline = 'middle'; let z = size; do { x.font = `800 ${z}px ${FONT}`; z -= 2; } while (x.measureText(s.name).width > max && z > 10); x.strokeText(s.name, 0, 0); } words(x, s.name, 0, 0, size, band ? '#fff3c4' : off ? c : ink, max); x.restore(); };
  const tex = (k) => { const t = new T.CanvasTexture(k); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
  const [front, x] = base(W, H); who(x, s.hero, W / 2 + (band ? 6 : 0), H * 0.56, W * (band || off ? 1.14 : 1.02)); logo(x, W / 2, 74, 74, W - 60);
  x.fillStyle = band ? c : 'rgba(20,12,30,.62)'; x.beginPath(); x.roundRect(40, H - 74, W - 80, 46, 23); x.fill(); words(x, `1 of ${all.length} inside. Which one?`, W / 2, H - 50, 24, '#fff8ea', W - 120, 700);
  x.save(); x.translate(W - 74, 168); x.rotate(0.2); x.fillStyle = '#ffd24a'; x.beginPath(); for (let i = 0; i < 28; i++) { const r = i % 2 ? 42 : 50; x.lineTo(Math.cos((i / 28) * TAU) * r, Math.sin((i / 28) * TAU) * r); } x.fill(); words(x, 'blind', 0, -11, 25, '#3a1c2c', 80); words(x, 'box', 0, 14, 25, '#3a1c2c', 80); x.restore();
  const [side, y] = base(W, H); logo(y, W / 2, 58, 46, W - 90); { const n = all.length, cols = n > 6 ? 3 : 2, rows = Math.ceil(n / cols), cw = W / cols, ch = (H - 130) / rows, k = Math.min(cw, ch) * 1.02; all.forEach((f, i) => { const last = n % cols === 1 && i === n - 1; who(y, f.id, last ? W / 2 : (i % cols + 0.5) * cw, 112 + (Math.floor(i / cols) + 0.5) * ch, k, f.secret ? '#3a1c2c' : null); if (f.secret) words(y, '?', last ? W / 2 : (i % cols + 0.5) * cw, 122 + (Math.floor(i / cols) + 0.5) * ch, 84, '#ffd24a', 90); }); }
  const [back, z] = base(W, H); logo(z, W / 2, 84, 52, W - 90); z.fillStyle = 'rgba(255,248,234,.93)'; z.beginPath(); z.roundRect(38, 150, W - 76, H - 200, 20); z.fill(); words(z, s.line, W / 2, 205, 26, '#3a1c2c', W - 120, 700); ['Shake it if you must.', 'Not suitable for cats.', 'Cats disagree.'].forEach((t, i) => words(z, t, W / 2, 275 + i * 38, 24, '#5b4450', W - 120, 500)); z.fillStyle = '#1d1420'; for (let i = 0, q = 130; q < W - 130; i++) { const w = 2 + ((i * 7) % 4) * 1.6; z.fillRect(q, H - 200, w, 90); q += w + 2 + ((i * 5) % 3) * 2; }
  const [top, u] = base(W, W); logo(u, W / 2, W / 2 - 10, 66, W - 60); words(u, 'open here', W / 2, W - 60, 28, off ? c : ink, 300, 600);
  if (onlySheet) {
    // While it is shut, a box is one shape with one picture: the four printed sides on a sheet.
    const [sheet, n] = canvas(W * 2, H * 2); n.drawImage(front, 0, 0); n.drawImage(side, W, 0); n.drawImage(back, 0, H); n.drawImage(top, W, H, W, H);
    return { sheet: tex(sheet) };
  }
  const [flap, v] = canvas(64, 64); v.fillStyle = '#cbbfac'; v.fillRect(0, 0, 64, 64); const [inside, q] = canvas(128, 128), g = q.createRadialGradient(64, 64, 8, 64, 64, 90); g.addColorStop(0, '#b9bcc9'); g.addColorStop(0.5, '#7d8092'); g.addColorStop(1, '#2a2430'); q.fillStyle = g; q.fillRect(0, 0, 128, 128); q.strokeStyle = 'rgba(255,255,255,.4)'; for (let i = 0; i < 12; i++) { q.beginPath(); q.moveTo(20 + i * 8, 10 + (i * 31) % 40); q.lineTo(30 + (i * 29) % 80, 118 - (i * 17) % 40); q.stroke(); }
  return { front: tex(front), side: tex(side), back: tex(back), top: tex(top), flap: tex(flap), inside: tex(inside) };
}

/** One carton: `open(0..1)` swings the lid and the flaps. Origin at the middle of its base. */
export async function makeCartons(room, env, onEnv) {
  const [cast] = await Promise.all([picture(PORTRAITS.src), document.fonts?.load(`800 60px ${FONT}`, 'Jalapeños').catch(() => {})]), sheets = {}, opened = {}, envMats = [], { w, h } = BOX;
  const card = (map) => { const m = new T.MeshPhysicalMaterial({ map, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.18, envMap: env, envMapIntensity: 0.42, side: T.FrontSide }); envMats.push(m); return m; };
  onEnv?.((nextEnv) => { env = nextEnv; for (const m of envMats) { m.envMap = nextEnv; m.needsUpdate = true; } });
  const openMats = (k) => (opened[k] ??= Object.fromEntries(Object.entries(print(k, cast, false)).map(([n, t]) => [n, card(t)])));
  for (const k in SERIES) sheets[k] = card(print(k, cast, true).sheet);
  // Which quarter of the sheet each side of the box shows: right, left, top, bottom, front, back.
  const shut = new T.BoxGeometry(w, h + 0.004, w), uv = shut.attributes.uv; [[1, 1], [1, 1], [1, 0], [1, 0], [0, 1], [0, 0]].forEach(([a, b], f) => { for (let i = f * 4; i < f * 4 + 4; i++) uv.setXY(i, (a + 0.004 + uv.getX(i) * 0.992) / 2, (b + 0.004 + uv.getY(i) * 0.992) / 2); });
  return (key) => {
    const all = new T.Group(), whole = new T.Mesh(shut, sheets[key]), t = 0.0022;
    whole.position.y = h / 2 + 0.002; whole.castShadow = false; whole.receiveShadow = true; all.add(whole);
    let o = null, lid, tuck, ears;
    const buildOpen = () => {
      const m = openMats(key);
      o = new T.Group();
      const mesh = (g, mat, x, y, z, to = o) => { const q = new T.Mesh(g, mat); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; to.add(q); return q; };
      mesh(new T.BoxGeometry(w, h, w), [m.side, m.side, m.inside, m.flap, m.front, m.back], 0, h / 2, 0);
      const hinge = (x, z, ry) => { const g = new T.Group(); g.position.set(x, h + t, z); g.rotation.y = ry; o.add(g); return g; };
      lid = hinge(0, -w / 2, 0); tuck = new T.Group(); mesh(new T.BoxGeometry(w, t, w), [m.flap, m.flap, m.top, m.flap, m.flap, m.flap], 0, t, w / 2, lid); tuck.position.set(0, t, w - 0.005); lid.add(tuck); mesh(new T.BoxGeometry(w * 0.94, t, w * 0.24), m.flap, 0, 0, w * 0.12, tuck); tuck.rotation.x = Math.PI / 2 - 0.02;
      ears = [-1, 1].map((s) => { const g = hinge(s * w / 2, 0, s * -Math.PI / 2); mesh(new T.BoxGeometry(w * 0.92, t * 0.7, w * 0.42), m.flap, 0, 0, w * 0.21, g); return g; });
      all.add(o);
    };
    return {
      o: all,
      set(k) {
        if (k > 0 && !o) buildOpen();
        if (o) o.visible = k > 0;
        whole.visible = !(k > 0);
        if (o) { lid.rotation.x = -k * 2.15; tuck.rotation.x = Math.PI / 2 - 0.02 - k * 1.1; for (const e of ears) e.rotation.x = -Math.max(0, k * 1.5 - 0.5) * 2.1; }
      },
    };
  };
}
