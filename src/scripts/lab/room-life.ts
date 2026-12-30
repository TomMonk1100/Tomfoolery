/**
 * The small moving things in Pip's laboratory. Positions are fractions of the
 * room picture; `z` is how near a thing is, so it shifts with the furniture.
 */
import room from '../../data/lab-room.json';

interface Fly { jar: 'fireflies' | 'lone'; x: number; y: number; vx: number; vy: number; phase: number; beat: number }
interface Bird { x: number; y: number; vx: number; vy: number }
interface Bubble { x: number; y: number; r: number; speed: number; phase: number }
interface Mote { u: number; across: number; down: number; speed: number; phase: number; r: number }
interface Visitor { who: 'theo' | 'scout'; age: number; stay: number; wait: number; x: number }

export interface Life {
  flies: Fly[];
  birds: Bird[];
  bubbles: Bubble[];
  motes: Mote[];
  visitor: Visitor;
  pets: { scout: HTMLImageElement; theo: HTMLImageElement };
}

export interface View { W: number; H: number; sx: number; sy: number; time: number; night: number; beam: number[] }

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function seedLife(pets: Life['pets']): Life {
  const fly = (jar: Fly['jar']) => (): Fly => ({ jar, x: rnd(-0.7, 0.7), y: rnd(0.15, 0.75), vx: 0, vy: 0, phase: rnd(0, 6.28), beat: rnd(2.1, 2.9) });
  return {
    flies: [...Array.from({ length: 11 }, fly('fireflies')), ...Array.from({ length: 8 }, fly('lone'))],
    birds: Array.from({ length: 15 }, () => ({ x: rnd(-0.5, 0.5), y: rnd(0.3, 0.7), vx: rnd(-0.5, 0.5), vy: rnd(-0.5, 0.5) })),
    bubbles: Array.from({ length: 16 }, () => ({ x: Math.random(), y: Math.random(), r: rnd(0.8, 2.3), speed: rnd(0.10, 0.22), phase: rnd(0, 6.28) })),
    motes: Array.from({ length: 54 }, () => ({ u: Math.random(), across: Math.random(), down: Math.random(), speed: rnd(0.006, 0.02), phase: rnd(0, 6.28), r: rnd(0.6, 1.7) })),
    visitor: { who: 'theo', age: 0, stay: 0, wait: 5, x: 0.3 },
    pets,
  };
}

export function stepLife(life: Life, dt: number, time: number): void {
  if (!dt) return;
  /* Fireflies slowly fall into step with each other. */
  for (const jar of ['fireflies', 'lone'] as const) {
    const flock = life.flies.filter((f) => f.jar === jar);
    const mean = Math.atan2(flock.reduce((s, f) => s + Math.sin(f.phase), 0), flock.reduce((s, f) => s + Math.cos(f.phase), 0));
    for (const f of flock) {
      f.phase += (f.beat + 0.7 * Math.sin(mean - f.phase)) * dt;
      f.vx += (Math.sin(time * 1.3 + f.beat * 9) * 0.9 - f.vx * 0.8) * dt;
      f.vy += (Math.cos(time * 1.1 + f.beat * 14) * 0.7 - f.vy * 0.8) * dt;
      f.x += f.vx * dt; f.y += f.vy * dt;
      if (Math.abs(f.x) > 0.78) { f.x = clamp(f.x, -0.78, 0.78); f.vx *= -0.8; }
      if (f.y < 0.12 || f.y > 0.82) { f.y = clamp(f.y, 0.12, 0.82); f.vy *= -0.8; }
    }
  }
  /* The flock in the big jar: stay close, face the same way, don't bump. */
  for (const b of life.birds) {
    let cx = 0, cy = 0, ax = 0, ay = 0, n = 0;
    for (const o of life.birds) {
      if (o === b) continue;
      const dx = o.x - b.x, dy = (o.y - b.y) * 1.6, d = Math.hypot(dx, dy) || 1e-3;
      if (d > 0.9) continue;
      cx += o.x; cy += o.y; ax += o.vx; ay += o.vy; n += 1;
      if (d < 0.26) { b.vx -= (dx / d) * 1.7 * dt; b.vy -= (dy / d) * 1.2 * dt; }
    }
    if (n) { b.vx += ((cx / n - b.x) * 0.9 + (ax / n - b.vx) * 1.4) * dt; b.vy += ((cy / n - b.y) * 0.9 + (ay / n - b.vy) * 1.4) * dt; }
    const rx = b.x / 0.72, ry = (b.y - 0.46) / 0.32, r = rx * rx + ry * ry;
    b.vx += (-ry * 0.8 - (r > 0.6 ? rx * (r - 0.6) * 4 : 0)) * dt;
    b.vy += (rx * 0.5 - (r > 0.6 ? ry * (r - 0.6) * 2.4 : 0)) * dt;
    const speed = Math.hypot(b.vx, b.vy) || 1e-3, want = clamp(speed, 0.55, 1.05);
    b.vx *= want / speed; b.vy *= want / speed;
    b.x = clamp(b.x + b.vx * dt, -0.84, 0.84); b.y = clamp(b.y + b.vy * dt * 0.6, 0.08, 0.84);
  }
  for (const b of life.bubbles) {
    b.y -= b.speed * dt * (0.7 + 0.12 * b.r);
    b.x += Math.sin(time * 2.4 + b.phase) * 0.012 * dt * 10;
    if (b.y < 0) { b.y = 1; b.x = rnd(0.05, 0.95); }
  }
  for (const m of life.motes) {
    m.u += m.speed * dt * (1 + 0.6 * Math.sin(time * 0.7 + m.phase));
    m.across += Math.sin(time * 0.4 + m.phase) * 0.008 * dt;
    if (m.u > 1) { m.u = 0; m.across = Math.random(); m.down = Math.random(); }
  }
  const v = life.visitor;
  if (v.age < v.stay) v.age += dt;
  else if ((v.wait -= dt) <= 0) {
    v.who = v.who === 'theo' ? 'scout' : 'theo';
    v.age = 0; v.stay = v.who === 'theo' ? 11 : 7; v.wait = rnd(12, 22);
    v.x = Math.random() < 0.5 ? 0.31 : 0.68;
  }
}

const GLOW = new Map<string, HTMLCanvasElement>();
const MAX_GLOW_CACHE = 16;
function glow(rgb: string): HTMLCanvasElement {
  let c = GLOW.get(rgb);
  if (c) return c;
  if (GLOW.size >= MAX_GLOW_CACHE) {
    const first = GLOW.keys().next().value;
    if (first !== undefined && first !== '255,214,110') GLOW.delete(first);
  }
  c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  d.addColorStop(0, `rgba(${rgb},1)`); d.addColorStop(0.18, `rgba(${rgb},.55)`); d.addColorStop(0.5, `rgba(${rgb},.14)`); d.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = d; g.fillRect(0, 0, 64, 64); GLOW.set(rgb, c);
  return c;
}

export function drawLife(ctx: CanvasRenderingContext2D, life: Life, view: View): void {
  const { W, H, sx, sy, time } = view;
  const X = (x: number, z: number) => ((x - sx * (z - room.focus) - 0.5) / room.overscan + 0.5) * W;
  const Y = (y: number, z: number) => ((y - sy * (z - room.focus) - 0.5) / room.overscan + 0.5) * H;
  const unit = W / 1440;

  pets(ctx, life, X, Y, W, view.night);

  /* The scope on the workbench never quite repeats. */
  const s = room.scope, x0 = X(s.x, s.z), y0 = Y(s.y, s.z), sw = (s.w * W) / room.overscan, sh = (s.h * H) / room.overscan;
  ctx.fillStyle = '#0C2622'; ctx.fillRect(x0, y0, sw, sh);
  ctx.strokeStyle = 'rgba(110,200,170,.22)'; ctx.lineWidth = Math.max(0.5, 0.6 * unit); ctx.beginPath();
  for (let i = 1; i < 6; i++) { ctx.moveTo(x0 + (sw * i) / 6, y0); ctx.lineTo(x0 + (sw * i) / 6, y0 + sh); }
  for (let i = 1; i < 4; i++) { ctx.moveTo(x0, y0 + (sh * i) / 4); ctx.lineTo(x0 + sw, y0 + (sh * i) / 4); }
  ctx.stroke();
  for (const [width, color] of [[4.2, 'rgba(120,255,170,.22)'], [1.3, '#A9FFC6']] as const) {
    ctx.strokeStyle = color; ctx.lineWidth = width * unit; ctx.lineJoin = 'round'; ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const t = i / 40, e = Math.exp(-(((t - 0.5) / 0.34) ** 2));
      const y = Math.sin(t * 19 + time * 3.1) * 0.3 * e + Math.sin(t * 47 - time * 5.3) * 0.08;
      ctx[i ? 'lineTo' : 'moveTo'](x0 + sw * (0.03 + 0.94 * t), y0 + sh * (0.5 + y));
    }
    ctx.stroke();
  }

  ctx.globalCompositeOperation = 'lighter';
  /* Dust turning over in the light from the window. */
  const w = room.window;
  const maxBeam = Math.max(...view.beam) || 1;
  const tint = view.beam
    .map((c) => Math.min(255, Math.round((255 * Math.min(1, c / maxBeam)) / 8) * 8))
    .join(',');
  const dust = glow(tint);
  for (const m of life.motes) {
    const top = [w.x + w.w * m.across, w.y + w.h * m.down];
    const foot = [0.51 + 0.3 * m.across - 0.315 * (1 - m.down) + 0.10 * (1 - m.down) * m.across, 0.783 + 0.15 * (1 - m.down)];
    const x = top[0] + (foot[0] - top[0]) * m.u, y = top[1] + (foot[1] - top[1]) * m.u, z = w.z + m.u * 0.4;
    const a = (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 1.4 + m.phase))) * Math.sin(m.u * Math.PI) * (view.night ? 0.5 : 0.85);
    const r = m.r * unit * 4.2;
    ctx.globalAlpha = a; ctx.drawImage(dust, X(x, z) - r, Y(y, z) - r, r * 2, r * 2);
  }
  const gold = glow('255,214,110');
  for (const f of life.flies) {
    const j = room.jars[f.jar], lit = 0.16 + 0.84 * (0.5 + 0.5 * Math.sin(f.phase)) ** 2.4;
    const x = X(j.x + j.w / 2 + f.x * j.w * 0.42, j.z), y = Y(j.y + j.h * (0.12 + f.y * 0.86), j.z), r = (3.5 + 8 * lit) * unit;
    ctx.globalAlpha = lit; ctx.drawImage(gold, x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 0.5 + 0.5 * lit; ctx.fillStyle = '#FFF3C4'; ctx.beginPath(); ctx.arc(x, y, 1.15 * unit, 0, 6.3); ctx.fill();
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  const jar = room.jars.flock; ctx.fillStyle = '#D6F58A';
  for (const b of life.birds) {
    const x = X(jar.x + jar.w / 2 + b.x * jar.w * 0.44, jar.z), y = Y(jar.y + jar.h * (0.10 + b.y * 0.86), jar.z), a = Math.atan2(b.vy, b.vx), l = 3.6 * unit, c = Math.cos(a), n = Math.sin(a);
    ctx.beginPath(); ctx.moveTo(x + c * l, y + n * l); ctx.lineTo(x - c * l * 0.8 - n * l * 0.62, y - n * l * 0.8 + c * l * 0.62); ctx.lineTo(x - c * l * 0.35, y - n * l * 0.35); ctx.lineTo(x - c * l * 0.8 + n * l * 0.62, y - n * l * 0.8 - c * l * 0.62); ctx.fill();
  }
  const t = room.tank;
  for (const b of life.bubbles) {
    const x = X(t.x + t.w * (0.03 + 0.94 * clamp(b.x, 0, 1)), t.z), y = Y(t.y + t.h * b.y, t.z), a = Math.min(1, b.y * 9) * 0.75, r = b.r * unit;
    ctx.globalAlpha = a; ctx.strokeStyle = 'rgba(240,252,255,.9)'; ctx.lineWidth = 0.7 * unit; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.3); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.3, 0, 6.3); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/* A picture as it looks at night. Safari has no ctx.filter, so the dark is laid
   over the picture itself, once for each step of the evening. */
const dusk = new WeakMap<HTMLImageElement, { step: number; canvas: HTMLCanvasElement }>();
function dimmed(img: HTMLImageElement, night: number): CanvasImageSource {
  const step = Math.round(night * 20);
  if (!step || !img.width) return img;
  let kept = dusk.get(img);
  if (!kept) dusk.set(img, (kept = { step: -1, canvas: document.createElement('canvas') }));
  if (kept.step !== step) {
    const c = kept.canvas;
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d');
    if (!g) return img;
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = `rgba(0,0,0,${(0.42 * step) / 20})`;
    g.fillRect(0, 0, c.width, c.height);
    kept.step = step;
  }
  return kept.canvas;
}

/* Theo settles on the ledge; Scout has to stand up tall to see in. */
function pets(ctx: CanvasRenderingContext2D, life: Life, X: (x: number, z: number) => number, Y: (y: number, z: number) => number, W: number, night: number) {
  const v = life.visitor;
  if (v.age >= v.stay) return;
  const w = room.window, sill = Y(w.y + w.h, w.z), x = X(w.x + w.w * v.x, w.z - 0.01);
  const up = clamp(Math.min(v.age / 0.9, (v.stay - v.age) / 0.8), 0, 1), rise = up * up * (3 - 2 * up);
  ctx.save();
  ctx.beginPath(); ctx.rect(X(w.x, w.z), Y(w.y, w.z), (w.w * W) / room.overscan, sill - Y(w.y, w.z)); ctx.clip();
  if (v.who === 'theo') {
    const pw = 0.052 * W, ph = (pw * life.pets.theo.height) / life.pets.theo.width;
    ctx.drawImage(dimmed(life.pets.theo, night), x - pw / 2, sill - ph * rise * 0.97 + ph * 0 + (1 - rise) * 2, pw, ph);
  } else {
    /* Only the head and shoulders clear the ledge. */
    const img = life.pets.scout, cut = img.width * 0.36, pw = 0.052 * W, ph = pw * (img.height * 0.52 / cut);
    ctx.translate(x, sill + ph * (1 - rise * 0.80)); ctx.rotate(Math.sin(v.age * 1.7) * 0.05);
    ctx.drawImage(dimmed(img, night), 0, 0, cut, img.height * 0.52, -pw / 2, -ph, pw, ph * 1.0);
  }
  ctx.restore();
}
