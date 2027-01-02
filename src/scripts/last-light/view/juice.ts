// The hit of it: particles, numbers, shake and the short freeze. View side only, with its own random; never writes the flight.
import type { Flight, SimEvent } from '../sim/types';

const C = { bone: '#F2E3C6', ember: '#FF9A1F', cyan: '#27F5E6', magenta: '#FF2E88', acid: '#F6FF3D', void: '#07040F' };
const HUES = [C.magenta, C.cyan, C.acid];
const TAU = Math.PI * 2;
export const CAP = 300;
const SHAKE_MOST = 6, SHAKE_TIME = 0.25;
const STOP_MOST = 0.1, STOP_GAP = 0.25;

const DOT = 0, SHARD = 1, RING = 2, PUFF = 3, LINE = 4, GLINT = 5;
interface Bit { kind: number; x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; color: string }
interface Word { x: number; y: number; age: number; life: number; size: number; color: string; text: string }

const blank = (): Bit => ({ kind: DOT, x: 0, y: 0, vx: 0, vy: 0, age: 1, life: 0, size: 0, color: C.bone });

export function createJuice(o: { shake(): boolean; random?: () => number }) {
  const rand = o.random ?? Math.random;
  // Both pools are rings: a full one overwrites its oldest, and nothing is made while playing.
  const bits: Bit[] = Array.from({ length: CAP }, blank);
  const words: Word[] = Array.from({ length: 12 }, () => ({ x: 0, y: 0, age: 1, life: 0, size: 0, color: C.bone, text: '' }));
  const flashes = new Map<number, number>(); // foe id, seconds of white left
  let nextBit = 0, nextWord = 0;
  let shake = 0, edge = 0, edgeGap = 0, heat = 0, puff = 0, smoke = 0, alarm = 0, beat = 0;
  let stop = 0, stopGap = 0, won = 0, whole: Flight | null = null;
  let glow: CanvasGradient | null = null, glowFor = '', red: CanvasGradient | null = null, redFor = '';

  function add(kind: number, x: number, y: number, vx: number, vy: number, life: number, size: number, color: string) {
    const b = bits[nextBit];
    nextBit = (nextBit + 1) % CAP;
    b.kind = kind; b.x = x; b.y = y; b.vx = vx; b.vy = vy; b.age = 0; b.life = life; b.size = size; b.color = color;
  }
  function spray(kind: number, x: number, y: number, n: number, speed: number, life: number, size: number, color: string, aim = 0, spread = TAU) {
    for (let i = 0; i < n; i++) {
      const a = aim + (rand() - 0.5) * spread, v = speed * (0.4 + rand() * 0.6);
      add(kind, x, y, Math.cos(a) * v, Math.sin(a) * v, life * (0.6 + rand() * 0.4), size, color);
    }
  }
  function word(x: number, y: number, text: string, size: number, color: string, life = 0.8) {
    const w = words[nextWord];
    nextWord = (nextWord + 1) % words.length;
    w.x = x; w.y = y; w.age = 0; w.life = life; w.size = size; w.color = color; w.text = text;
  }
  const jolt = (px: number) => { shake = Math.min(SHAKE_MOST, Math.max(shake, px)); };
  function freeze(seconds: number) {
    if (stop > 0) stop = Math.min(STOP_MOST, Math.max(stop, seconds));
    else if (stopGap <= 0) { stop = Math.min(STOP_MOST, seconds); stopGap = STOP_GAP; }
  }

  function on(e: SimEvent, f: Flight) {
    const s = f.ship;
    // A sim still being written may leave a position off; an effect at NaN would draw nothing, so skip it.
    if ('x' in e && !Number.isFinite(e.x)) return;
    switch (e.type) {
      case 'gun': {
        if (e.id === 'train') { jolt(2); break; }
        const big = e.id === 'sun' || e.id === 'swallow';
        add(GLINT, e.x, e.y, 0, 0, 0.07, big ? 9 : 5.5, C.acid);
        spray(DOT, e.x, e.y, big ? 4 : 1, 110, 0.12, 1.4, C.ember, e.angle, 0.7);
        break;
      }
      case 'foe-hit':
        flashes.set(e.foe, 0.07);
        spray(DOT, e.x, e.y, 3, 130, 0.18, 1.6, C.bone);
        break;
      case 'foe-dead': {
        const max = f.foes.find((q) => q.id === e.foe)?.max ?? (e.kind === 'gnat' ? 6 : 24);
        const size = Math.max(0.6, Math.min(2.2, Math.sqrt(max / 30))), chain = Math.max(1, e.chain || 1);
        const color = HUES[(chain - 1) % HUES.length];
        spray(SHARD, e.x, e.y, Math.round(6 + size * 6), 150 + size * 60, 0.45, 2.5 + size * 2, color);
        spray(DOT, e.x, e.y, Math.round(4 + size * 4), 240, 0.3, 1.8, C.bone);
        add(RING, e.x, e.y, 0, 0, 0.35, 18 + size * 24, color);
        if (chain % 5 === 0) word(e.x, e.y - 18, `${chain} in a row`, 17 + Math.min(9, chain / 5), C.acid, 1);
        if (e.dash) { add(LINE, e.x - 30, e.y + 22, e.x + 30, e.y - 22, 0.18, 4, C.bone); jolt(3.5); }
        else if (max >= 16) jolt(2);
        if (max >= 16) freeze(e.dash ? 0.07 : 0.04);
        else if (e.dash) freeze(0.07);
        break;
      }
      case 'ability': {
        const d = f.dash;
        if (d && e.id === 'dash') {
          const ex = d.x + s.flickerX * s.flicker, ey = d.y + s.flickerY * s.flicker;
          const len = Math.hypot(ex - d.x, ey - d.y) || 1, nx = -(ey - d.y) / len, ny = (ex - d.x) / len;
          for (const off of [-9, 0, 9]) add(LINE, d.x + nx * off, d.y + ny * off, ex + nx * off, ey + ny * off, off ? 0.2 : 0.3, off ? 1.5 : 4, off ? C.cyan : C.bone);
        }
        break;
      }
      case 'spark':
        add(GLINT, e.x, e.y, 0, 0, 0.2, 7, C.ember);
        spray(DOT, e.x, e.y, 2, 60, 0.25, 1.2, C.acid);
        break;
      case 'near-miss':
        add(LINE, s.x + (e.x - s.x) * 0.3, s.y + (e.y - s.y) * 0.3, e.x, e.y, 0.3, 2, C.bone);
        word(e.x, e.y - 10, 'close', 14, C.cyan, 0.6);
        break;
      case 'star':
        add(RING, e.x, e.y, 0, 0, 0.5, 46, C.acid); spray(SHARD, e.x, e.y, 10, 170, 0.6, 4, C.acid);
        word(e.x, e.y - 18, `+${e.worth}`, 20, C.acid, 1);
        break;
      case 'pip-lost': word(s.x, s.y - 40, '-1 hull', 24, '#FF5BA5', 1.3); break;
      case 'shield': add(RING, s.x, s.y, 0, 0, 0.45, 48, C.cyan); break;
      case 'light': word(s.x, s.y - 40, '+1 hull', 22, '#8CF0A0', 1.3); add(RING, s.x, s.y, 0, 0, 0.8, 90, C.ember); spray(DOT, s.x, s.y, 20, 160, 0.8, 2.4, C.ember); break;
      case 'burst': jolt(1.5); break;
      case 'boss': if (e.what === 'dead') { jolt(SHAKE_MOST); freeze(0.1); spray(SHARD, s.x, s.y - 60, 40, 420, 1.2, 7, C.acid); } else if (e.what !== 'start') jolt(3); break;
      case 'pack':
        add(RING, e.x, e.y, 0, 0, 0.7, 60, C.magenta);
        break;
      case 'boil':
        if (e.on) { add(RING, s.x, s.y, 0, 0, 0.5, 80, C.ember); spray(PUFF, s.x, s.y, 10, 90, 0.7, 7, C.bone); jolt(3); }
        break;
      case 'zap':
        spray(DOT, e.to.x, e.to.y, 3, 100, 0.15, 1.4, C.cyan);
        break;
      case 'bump':
        jolt(2);
        spray(DOT, e.x, e.y, 5, 90, 0.3, 2, C.bone);
        break;
      case 'hurt':
        jolt(SHAKE_MOST);
        freeze(0.09);
        if (edgeGap <= 0) { edge = 0.3; edgeGap = 0.4; } // never a strobe
        spray(SHARD, e.x, e.y, 10, 170, 0.4, 3.5, C.magenta);
        break;
      case 'crash':
        jolt(SHAKE_MOST);
        break;
    }
  }

  /** Real seconds of one frame, not sim time, so that effects keep moving through a freeze. */
  function update(dt: number, f: Flight) {
    whole = f;
    if (f.state === 'won') won += dt;
    stopGap -= dt;
    edgeGap -= dt;
    edge = Math.max(0, edge - dt);
    shake = Math.max(0, shake - (SHAKE_MOST / SHAKE_TIME) * dt);
    for (const [id, left] of flashes) if (left <= dt) flashes.delete(id); else flashes.set(id, left - dt);
    const boiling = f.boil > 0 && f.state !== 'lost';
    heat = boiling ? Math.min(1, heat + dt * 4) : Math.max(0, heat - dt * 3);
    if (boiling && (puff -= dt) <= 0) {
      puff = 0.06;
      add(PUFF, f.ship.x + (rand() - 0.5) * 22, f.ship.y - 4 + rand() * 14, (rand() - 0.5) * 30, -30 - rand() * 30, 0.6, 5 + rand() * 3, C.bone);
    }
    // A hurt ship shows it: smoke at two hull, sparks as well at one.
    const left = f.ship.pips, worn = left > 0 && left <= 2 && f.gear.maxLights > 2 && f.state !== 'won' && f.rewind <= 0;
    if (worn && (smoke -= dt) <= 0) {
      smoke = left === 1 ? 0.07 : 0.13;
      add(PUFF, f.ship.x + (rand() - 0.5) * 10, f.ship.y - 6, -f.ship.vx * 0.2 + (rand() - 0.5) * 14, -28 - rand() * 20, 1, left === 1 ? 9 : 6, left === 1 ? '#8E6AA8' : '#6B5A8E');
      if (left === 1 && rand() < 0.3) spray(DOT, f.ship.x, f.ship.y, 3, 110, 0.3, 1.8, C.ember);
    }
    const want = left === 1 && f.ship.armor === 0 && f.state !== 'won' && f.state !== 'lost' && f.spec.kind !== 'engine' ? 1 : 0;
    alarm += (want - alarm) * Math.min(1, dt * 3);
    beat += dt;
    for (const b of bits) {
      if (b.age >= b.life) continue;
      b.age += dt;
      if (b.kind === DOT || b.kind === SHARD || b.kind === PUFF) {
        const slow = Math.max(0, 1 - 3 * dt);
        b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= slow; b.vy *= slow;
        if (b.kind === SHARD) b.vy += 160 * dt;
      }
    }
    for (const w of words) if (w.age < w.life) { w.age += dt; w.y -= 26 * dt; }
  }

  /** The seconds of `dt` the sim should run: less while a hit holds it still. */
  function hold(dt: number): number {
    const held = Math.min(stop, dt);
    stop -= held;
    return dt - held;
  }

  /** The glow under a boiling ship. World space, before the ship. */
  function under(p: CanvasRenderingContext2D, x: number, y: number, time: number) {
    if (heat <= 0) return;
    const beat = 1 + 0.08 * Math.sin(time * 14);
    if ('soft' in p) { (p as unknown as { soft(x: number, y: number, r: number, c: string, a: number, hot: number): void }).soft(x, y, 64 * beat, C.ember, 0.55 * heat, 1); return; } // the 3D pen has real light
    p.fillStyle = C.ember;
    for (let i = 3; i >= 1; i--) {
      p.globalAlpha = 0.11 * heat;
      p.beginPath(); p.arc(x, y, (14 + i * 9) * beat, 0, TAU); p.fill();
    }
    p.globalAlpha = 1;
  }

  /** World space, over the ship. */
  function world(p: CanvasRenderingContext2D) {
    p.save();
    p.lineCap = 'round';
    for (const b of bits) {
      if (b.age >= b.life) continue;
      const u = b.age / b.life;
      p.globalAlpha = 1 - u * u;
      p.fillStyle = p.strokeStyle = b.color;
      if (b.kind === DOT) {
        p.lineWidth = b.size; p.beginPath(); p.moveTo(b.x - b.vx * 0.035, b.y - b.vy * 0.035); p.lineTo(b.x, b.y); p.stroke();
      } else if (b.kind === SHARD) {
        const a = Math.atan2(b.vy, b.vx) + b.age * 9, c = Math.cos(a) * b.size, s = Math.sin(a) * b.size;
        p.beginPath(); p.moveTo(b.x + c * 1.6, b.y + s * 1.6); p.lineTo(b.x - c * 0.6 - s * 0.7, b.y - s * 0.6 + c * 0.7); p.lineTo(b.x - c * 0.6 + s * 0.7, b.y - s * 0.6 - c * 0.7); p.closePath(); p.fill();
      } else if (b.kind === RING) {
        p.lineWidth = 4 * (1 - u) + 0.5; p.beginPath(); p.arc(b.x, b.y, b.size * (0.2 + 0.8 * Math.sqrt(u)), 0, TAU); p.stroke();
      } else if (b.kind === PUFF) {
        p.globalAlpha = 0.22 * (1 - u);
        p.beginPath(); p.arc(b.x, b.y, b.size * (0.6 + u), 0, TAU); p.fill();
      } else if (b.kind === LINE) { // vx, vy are the far end
        p.lineWidth = b.size * (1 - u); p.beginPath(); p.moveTo(b.x, b.y); p.lineTo(b.vx, b.vy); p.stroke();
      } else {
        const r = b.size * (1 - u * 0.5), t = r * 0.22;
        p.beginPath(); p.moveTo(b.x - r, b.y); p.lineTo(b.x - t, b.y - t); p.lineTo(b.x, b.y - r); p.lineTo(b.x + t, b.y - t);
        p.lineTo(b.x + r, b.y); p.lineTo(b.x + t, b.y + t); p.lineTo(b.x, b.y + r); p.lineTo(b.x - t, b.y + t); p.closePath(); p.fill();
      }
    }
    p.restore();
  }

  /** Screen space: the numbers stay one size however far the camera is, and the edges glow. */
  function screen(p: CanvasRenderingContext2D, left: number, top: number, k: number, w: number, h: number) {
    p.save();
    p.textAlign = 'center'; p.lineWidth = 4; p.strokeStyle = C.void; p.lineJoin = 'round';
    for (const t of words) {
      if (t.age >= t.life) continue;
      const u = t.age / t.life, pop = 1 + Math.max(0, 0.12 - t.age) * 3;
      p.globalAlpha = u < 0.6 ? 1 : (1 - u) / 0.4;
      p.font = `800 ${Math.round(t.size * pop)}px Overpass, system-ui, sans-serif`;
      const x = (t.x - left) * k, y = (t.y - top) * k;
      p.strokeText(t.text, x, y);
      p.fillStyle = t.color; p.fillText(t.text, x, y);
    }
    p.globalAlpha = 1;
    if (heat > 0) {
      const key = `${w}x${h}`;
      if (!glow || glowFor !== key) {
        glowFor = key;
        glow = p.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.38, w / 2, h / 2, Math.hypot(w, h) / 2);
        glow.addColorStop(0, 'rgba(255,154,31,0)');
        glow.addColorStop(1, 'rgba(255,154,31,0.16)');
      }
      p.globalAlpha = heat; p.fillStyle = glow; p.fillRect(0, 0, w, h);
      p.globalAlpha = 1;
    }
    // The First Engine catches: daylight, from the middle out.
    if (whole?.spec.kind === 'engine' && won > 1.2) {
      const u = Math.min(1, (won - 1.2) / 3.4), x = (whole.ship.x - left) * k, y = (whole.ship.y - 130 - top) * k, r = Math.hypot(w, h) * (0.06 + u * 1.3);
      const day = p.createRadialGradient(x, y, 0, x, y, r);
      day.addColorStop(0, 'rgba(255,248,226,1)'); day.addColorStop(0.55, `rgba(255,214,140,${0.35 + 0.65 * u})`); day.addColorStop(1, 'rgba(255,154,31,0)');
      p.globalAlpha = Math.min(1, u * 1.6); p.fillStyle = day; p.fillRect(0, 0, w, h); p.globalAlpha = 1;
    }
    // One hit from the end: the edges stay lit, breathing slowly.
    if (alarm > 0.02) {
      const key = `${w}x${h}`;
      if (!red || redFor !== key) {
        redFor = key;
        red = p.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) / 2);
        red.addColorStop(0, 'rgba(255,46,136,0)'); red.addColorStop(1, 'rgba(255,46,136,0.55)');
      }
      p.globalAlpha = alarm * (0.75 + 0.25 * Math.sin(beat * 5)); p.fillStyle = red; p.fillRect(0, 0, w, h); p.globalAlpha = 1;
    }
    if (edge > 0) {
      p.strokeStyle = C.magenta;
      for (const [width, alpha] of [[36, 0.16], [18, 0.25], [6, 0.6]]) {
        p.lineWidth = width; p.globalAlpha = alpha * (edge / 0.3); p.strokeRect(0, 0, w, h);
      }
    }
    p.restore();
  }

  return {
    on, update, hold, under, world, screen,
    /** Seconds since the flight was won. */
    wonFor: () => won,
    flashed: (id: number) => flashes.has(id),
    /** Pixels to move the world by this frame. */
    offset(): [number, number] {
      if (shake <= 0 || !o.shake()) return [0, 0];
      return [(rand() * 2 - 1) * shake, (rand() * 2 - 1) * shake];
    },
    /** How many bits are alive (for the tests). */
    get alive() { let n = 0; for (const b of bits) if (b.age < b.life) n++; return n; },
  };
}
export type Juice = ReturnType<typeof createJuice>;
