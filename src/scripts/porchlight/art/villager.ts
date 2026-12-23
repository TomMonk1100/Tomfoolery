import { SKIN_SWATCHES, type AppearanceRecipe, type WardrobeRecipe } from '../sim/appearance';
import { tools } from './materials';

/**
 * The people of Porchlight. Round heads, small bodies, big feelings.
 * Everyone is drawn in a 240 by 320 box with their feet at (120, 304).
 */
export const VILLAGER_BOX = { width: 240, height: 320, footX: 120, footY: 304 } as const;

export type Facing = 'front' | 'left' | 'right' | 'back';
export type Act =
  | 'idle' | 'walk' | 'eat' | 'dance' | 'cheer' | 'wave' | 'sit' | 'doze' | 'nap'
  | 'bake' | 'pet' | 'read' | 'think' | 'show' | 'water' | 'yawn' | 'spin';
export type Mood =
  | 'calm' | 'happy' | 'love' | 'sleepy' | 'surprised' | 'smug' | 'sad' | 'chewing' | 'blep' | 'sparkle';
export type Prop = 'toast' | 'stew' | 'mug' | 'book' | 'loaf' | 'coin' | 'present' | 'can' | 'needle' | 'shirt' | 'phone';
export type LightKey = 'dawn' | 'noon' | 'afternoon' | 'dusk' | 'night';

export interface VillagerPose {
  facing?: Facing;
  act?: Act;
  /** Seconds since the act began. Everything moves from this alone. */
  t?: number;
  mood?: Mood;
  hold?: Prop | null;
  /** 0 closed, 1 open. Left out, eyes blink by themselves. */
  look?: number;
  art?: CanvasImageSource | null;
  /** Stops all movement, for reduced motion and portraits. */
  still?: boolean;
  shadow?: boolean;
  headOnly?: boolean;
  /** Time-of-day room lighting key (defaults to 'dusk'). */
  lightKey?: LightKey;
}

const WARM_RIM = '#ffe3a8';
const COOL_SHADE = '#473355';
const TAU = Math.PI * 2;

const LIGHT_PROFILES: Record<LightKey, {
  rimAlpha: number;
  shadeAlpha: number;
  shadowAlpha: number;
  shadowShiftX: number;
  shadowAngle: number;
}> = {
  dawn: { rimAlpha: 0.34, shadeAlpha: 0.24, shadowAlpha: 0.36, shadowShiftX: -9, shadowAngle: -0.14 },
  noon: { rimAlpha: 0.38, shadeAlpha: 0.20, shadowAlpha: 0.40, shadowShiftX: -6, shadowAngle: -0.09 },
  afternoon: { rimAlpha: 0.42, shadeAlpha: 0.24, shadowAlpha: 0.42, shadowShiftX: -10, shadowAngle: -0.15 },
  dusk: { rimAlpha: 0.36, shadeAlpha: 0.28, shadowAlpha: 0.40, shadowShiftX: -11, shadowAngle: -0.16 },
  night: { rimAlpha: 0.14, shadeAlpha: 0.34, shadowAlpha: 0.32, shadowShiftX: -7, shadowAngle: -0.10 },
};

function rgb(hex: string) {
  const n = parseInt(hex.slice(1, 7), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
export function tint(hex: string, to: string, amount: number): string {
  const a = rgb(hex), b = rgb(to);
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * amount).toString(16).padStart(2, '0')).join('')}`;
}
const dark = (hex: string, amount = 0.3) => tint(hex, '#3a1f3d', amount);
const pale = (hex: string, amount = 0.3) => tint(hex, '#ffe9bd', amount);
const inkOf = (hex: string, amount = 0.65) => tint(hex, '#2f1c26', amount);
function rgba(hex: string, alpha: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

export function skinOf({ skinDepth, undertone }: { skinDepth: number; undertone: string }): string {
  let best = SKIN_SWATCHES[0], least = Infinity;
  for (const s of SKIN_SWATCHES) {
    const d = Math.abs(s.depth - skinDepth) + (s.undertone === undertone ? 0 : 0.06);
    if (d < least) { least = d; best = s; }
  }
  return best.hex;
}

export interface ToyOptions {
  lightKey?: LightKey;
  /** +1 when upper-right window is at +x, -1 when mirrored horizontally. */
  lightDir?: number;
}

/** A small set of drawing moves shared by the people and the cat. */
export function toy(ctx: CanvasRenderingContext2D, opts: ToyOptions = {}) {
  const profile = LIGHT_PROFILES[opts.lightKey ?? 'dusk'];
  const lightDir = opts.lightDir ?? 1;
  const path = (d: string) => new Path2D(d);

  /** Fill, cool lower-left shadow, golden upper-right rim, and material-tinted soft ink. */
  function shape(
    d: string | Path2D,
    color: string,
    {
      line = 2.1,
      shade = 6.5,
      rim = 3.2,
      ink = inkOf(color),
      grad,
    }: { line?: number; shade?: number; rim?: number; ink?: string; grad?: readonly [number, number, number, number] } = {},
  ) {
    const p = typeof d === 'string' ? path(d) : d;
    ctx.fillStyle = color;
    ctx.fill(p);
    ctx.save();
    ctx.clip(p);
    ctx.lineJoin = ctx.lineCap = 'round';

    if (grad) {
      const [x0, y0, x1, y1] = grad;
      const g = ctx.createLinearGradient(
        lightDir > 0 ? x0 : x1,
        y0,
        lightDir > 0 ? x1 : x0,
        y1,
      );
      g.addColorStop(0, rgba(COOL_SHADE, profile.shadeAlpha * 0.72));
      g.addColorStop(0.48, rgba(COOL_SHADE, 0));
      g.addColorStop(0.58, rgba(WARM_RIM, 0));
      g.addColorStop(1, rgba(WARM_RIM, profile.rimAlpha * 0.7));
      ctx.fillStyle = g;
      ctx.fill(p);
    }

    if (shade || rim) {
      const inv = new Path2D('M-1200 -1200H2400V2400H-1200Z');
      inv.addPath(p);
      if (shade) {
        // Shift hole toward upper-right so cool shadow lands strictly on the lower-left edge.
        ctx.save();
        ctx.translate(lightDir * shade * 1.1, -shade * 0.9);
        ctx.fillStyle = rgba(COOL_SHADE, profile.shadeAlpha * 0.65);
        ctx.fill(inv, 'evenodd');
        ctx.restore();

        ctx.save();
        ctx.translate(lightDir * shade * 0.55, -shade * 0.45);
        ctx.fillStyle = rgba(dark(color, 0.55), profile.shadeAlpha * 0.55);
        ctx.fill(inv, 'evenodd');
        ctx.restore();
      }
      if (rim) {
        // Shift hole toward lower-left so warm golden rim lands strictly toward the upper-right window.
        ctx.save();
        ctx.translate(-lightDir * rim * 1.1, rim * 0.9);
        ctx.fillStyle = rgba(WARM_RIM, profile.rimAlpha * 0.85);
        ctx.fill(inv, 'evenodd');
        ctx.restore();
      }
    }
    ctx.restore();

    if (line) {
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.lineWidth = line;
      ctx.strokeStyle = ink;
      ctx.stroke(p);
    }
    return p;
  }

  function oval(color: string, x: number, y: number, rx: number, ry = rx, angle = 0, line = 0, ink = inkOf(color)) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, angle, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
    if (line) {
      ctx.lineWidth = line;
      ctx.strokeStyle = ink;
      ctx.stroke();
    }
  }

  function stroke(d: string, color: string, width: number) {
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(path(d));
  }

  /** A soft tube with a round end: cat tails, straps, and braids. */
  function tube(d: string, color: string, width: number, line = 2.2) {
    stroke(d, inkOf(color), width + line * 2);
    stroke(d, color, width);
    ctx.save();
    ctx.globalAlpha *= 0.28;
    ctx.translate(lightDir * width * 0.16, -width * 0.14);
    stroke(d, rgba(WARM_RIM, 0.85), width * 0.34);
    ctx.restore();
  }

  return { path, shape, oval, stroke, tube };
}

export const ellipse = (x: number, y: number, rx: number, ry = rx) =>
  `M${x - rx} ${y}A${rx} ${ry} 0 1 1 ${x + rx} ${y}A${rx} ${ry} 0 1 1 ${x - rx} ${y}Z`;

/** Builds a smooth tapered quadratic-curve limb silhouette with rounded ends. */
function taperedLimb(x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, r0: number, r1: number): string {
  const unit = (dx: number, dy: number) => {
    const len = Math.hypot(dx, dy);
    return len > 0.001 ? [dx / len, dy / len] : [0, 1];
  };
  const [t0x, t0y] = unit(cx - x0, cy - y0);
  const [t1x, t1y] = unit(x1 - cx, y1 - cy);
  const [tmx, tmy] = unit(x1 - x0, y1 - y0);
  const rm = (r0 + r1) * 0.5;
  const n0x = -t0y, n0y = t0x;
  const n1x = -t1y, n1y = t1x;
  const nmx = -tmy, nmy = tmx;
  const ax = x0 + n0x * r0, ay = y0 + n0y * r0;
  const bx = x1 + n1x * r1, by = y1 + n1y * r1;
  const dx = x1 - n1x * r1, dy = y1 - n1y * r1;
  const ex = x0 - n0x * r0, ey = y0 - n0y * r0;
  return [
    `M${ax.toFixed(2)} ${ay.toFixed(2)}`,
    `Q${(cx + nmx * rm).toFixed(2)} ${(cy + nmy * rm).toFixed(2)} ${bx.toFixed(2)} ${(by).toFixed(2)}`,
    `A${r1.toFixed(2)} ${r1.toFixed(2)} 0 0 1 ${dx.toFixed(2)} ${dy.toFixed(2)}`,
    `Q${(cx - nmx * rm).toFixed(2)} ${(cy - nmy * rm).toFixed(2)} ${ex.toFixed(2)} ${ey.toFixed(2)}`,
    `A${r0.toFixed(2)} ${r0.toFixed(2)} 0 0 1 ${ax.toFixed(2)} ${ay.toFixed(2)}Z`,
  ].join('');
}

/** Single closed scalloped cloud contour (zero self-intersections) for coils & curls. */
function scallopedCloud(x: number, y: number, rx: number, ry: number, n: number, puff: number, from = 0, to = TAU): string {
  const closed = Math.abs(to - from - TAU) < 0.01;
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const a = from + ((to - from) * i) / n;
    pts.push([x + Math.cos(a) * rx, y + Math.sin(a) * ry]);
  }
  const cmds: string[] = [`M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`];
  for (let i = 0; i < n; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const midX = (ax + bx) * 0.5, midY = (ay + by) * 0.5;
    const len = Math.hypot(midX - x, midY - y) || 1;
    const ox = ((midX - x) / len) * puff;
    const oy = ((midY - y) / len) * puff;
    cmds.push(`Q${(midX + ox).toFixed(1)} ${(midY + oy).toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`);
  }
  if (!closed) {
    cmds.push(`Q${x.toFixed(1)} ${(y + ry * 0.15).toFixed(1)} ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`);
  }
  cmds.push('Z');
  return cmds.join('');
}

function pattern(ctx: CanvasRenderingContext2D, kind: WardrobeRecipe['fabric'], color: string, accent: string) {
  if (!kind || kind === 'plain') return;
  ctx.fillStyle = ctx.strokeStyle = accent;
  ctx.lineWidth = 2.4;
  ctx.globalAlpha *= 0.68;
  for (let y = -190; y < 10; y += kind === 'dots' ? 15 : 14) {
    for (let x = -84; x < 84; x += 14) {
      const o = ((y / 14) & 1) * 7;
      if (kind === 'dots') { ctx.beginPath(); ctx.arc(x + o, y, 2.6, 0, TAU); ctx.fill(); }
      else if (kind === 'gingham') { ctx.globalAlpha = 0.28; ctx.fillRect(x, y, 7, 14); ctx.fillRect(x, y, 14, 7); }
      else if (kind === 'pinstripe') { ctx.globalAlpha = 0.45; ctx.fillRect(x, y, 2, 15); }
      else if (kind === 'herringbone') { ctx.globalAlpha = 0.42; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 7, y + 7); ctx.lineTo(x + 14, y); ctx.stroke(); }
      else if (kind === 'diamonds') { ctx.beginPath(); ctx.moveTo(x + o, y - 4.5); ctx.lineTo(x + o + 3.6, y); ctx.lineTo(x + o, y + 4.5); ctx.lineTo(x + o - 3.6, y); ctx.fill(); }
      else {
        for (const [dx, dy] of [[-2.8, 0], [2.8, 0], [0, -2.8], [0, 2.8]]) { ctx.beginPath(); ctx.arc(x + o + dx, y + dy, 2, 0, TAU); ctx.fill(); }
        ctx.save(); ctx.fillStyle = pale(color, 0.8); ctx.beginPath(); ctx.arc(x + o, y, 1.6, 0, TAU); ctx.fill(); ctx.restore();
      }
    }
  }
}

interface Rig {
  bob: number; squash: number; tilt: number; headTilt: number; headDy: number;
  left: [number, number]; right: [number, number];
  feet: [number, number, number, number];
  mood?: Mood; armsBehind?: boolean; mouth?: number;
}

function animate(act: Act, t: number, hip: number, neck: number, still: boolean): Rig {
  const s = still ? () => 0 : Math.sin;
  const mid = (hip + neck) / 2;
  const rest: Rig = {
    bob: s(t * 2.2) * 1.3, squash: s(t * 2.2) * 0.012, tilt: 0, headTilt: s(t * 0.9) * 0.025, headDy: s(t * 2.2 - 0.6) * 1.3,
    left: [-40, hip - 3 + s(t * 2.2) * 1.8], right: [40, hip - 3 + s(t * 2.2) * 1.8], feet: [0, 0, 0, 0],
  };
  switch (act) {
    case 'walk': {
      const p = t * 10;
      return {
        ...rest, bob: -Math.abs(s(p)) * 5.5, tilt: s(p) * 0.045, headTilt: s(p) * -0.035,
        left: [-39 + s(p) * 9, hip - 7 - Math.abs(s(p)) * 6], right: [39 + s(p) * 9, hip - 7 - Math.abs(s(p)) * 6],
        feet: [s(p) * 9, -Math.max(0, s(p)) * 9, -s(p) * 9, -Math.max(0, -s(p)) * 9],
      };
    }
    case 'eat': {
      const chew = s(t * 15);
      // Keep hands and held food comfortably at upper-chest / chin level, clear of the eyes.
      return {
        ...rest,
        bob: Math.abs(s(t * 7)) * -1.6,
        headTilt: s(t * 3.4) * 0.04,
        left: [-15, neck + 31],
        right: [15, neck + 31],
        mouth: 0.5 + chew * 0.5,
        mood: 'chewing',
      };
    }
    case 'dance': {
      const p = t * 6.6, side = s(p);
      return {
        ...rest, bob: -Math.abs(s(p)) * 12, squash: Math.abs(s(p)) * 0.05 - 0.02, tilt: side * 0.13, headTilt: -side * 0.14, mood: 'happy',
        left: [side > 0 ? -70 : -44, side > 0 ? neck - 38 : mid], right: [side > 0 ? 44 : 70, side > 0 ? mid : neck - 38],
        feet: [-side * 5, side > 0 ? -12 : 0, -side * 5, side > 0 ? 0 : -12],
      };
    }
    case 'cheer': {
      const p = Math.abs(s(t * 6));
      return { ...rest, bob: -p * 22, squash: (p - 0.4) * 0.065, left: [-68, neck - 46 - p * 8], right: [68, neck - 46 - p * 8], feet: [-3, 0, 3, 0], mood: 'happy' };
    }
    case 'show':
      return { ...rest, bob: -Math.max(0, s(Math.min(t * 5, Math.PI))) * 12, left: [-38, neck - 88], right: [38, neck - 88], mood: 'sparkle' };
    case 'wave':
      return { ...rest, headTilt: -0.07, right: [72 + s(t * 10) * 7, neck - 34], mood: 'happy' };
    case 'bake': {
      const p = s(t * 6);
      return { ...rest, bob: p * 2.8, tilt: 0.02, left: [-18 + p * 5, hip - 18 + p * 5], right: [18 + p * 5, hip - 18 - p * 5], headTilt: 0.05 };
    }
    case 'pet':
      return { ...rest, tilt: 0.08, headTilt: 0.07, right: [58 + s(t * 7) * 7, hip - 26], mood: 'love' };
    case 'read':
      return { ...rest, left: [-20, mid - 2], right: [20, mid - 2], headTilt: 0.05, headDy: 3 + s(t * 1.3) };
    case 'think':
      return { ...rest, headTilt: 0.12, right: [19, neck + 10], left: [-22, mid + 8] };
    case 'water':
      return { ...rest, tilt: 0.05 + s(t * 2) * 0.02, right: [48, mid - 6], left: [20, mid], mood: 'happy' };
    case 'yawn': {
      const open = still ? 1 : Math.max(0, Math.sin(Math.min(t * 1.5, Math.PI)));
      return { ...rest, bob: -open * 5, squash: open * 0.045, left: [-44 - open * 24, mid - open * 74], right: [44 + open * 24, mid - open * 74], mouth: open, mood: 'sleepy' };
    }
    case 'spin':
      return { ...rest, bob: -Math.abs(s(t * 8)) * 7, left: [-50, mid], right: [50, mid], mood: 'happy' };
    case 'doze':
      return { ...rest, headTilt: 0.18 + s(t * 1.4) * 0.04, headDy: 5 + s(t * 1.4) * 2, left: [-31, hip - 8], right: [31, hip - 8], mood: 'sleepy' };
    case 'sit':
      return { ...rest, left: [-31, hip - 6], right: [31, hip - 6] };
    default:
      return rest;
  }
}

export function paintProp(ctx: CanvasRenderingContext2D, prop: Prop, t = 0, bites = 0) {
  const { shape, oval, stroke } = toy(ctx);
  ctx.save();
  switch (prop) {
    case 'toast': {
      // Golden sculpted crust, warm soft crumb, melted butter pat with sheen.
      shape('M-20 -11C-27 -26 -9 -29 0 -27C9 -29 27 -26 20 -11V14Q20 19 15 19H-15Q-20 19 -20 14Z', '#bf7438', {
        line: 1.9, shade: 4, rim: 2.2, grad: [-18, 16, 18, -24],
      });
      shape('M-15 -10C-19 -20 -7 -23 0 -21C7 -23 19 -20 15 -10V13H-15Z', '#f6d18a', {
        line: 1.1, ink: '#c98e46', shade: 2.5, rim: 1.5,
      });
      shape('M-6 -7Q1 -9 7 -6L6 5Q0 7 -7 4Z', '#ffe776', { line: 1.3, ink: '#b8832c', shade: 1.8, rim: 1.5 });
      oval('#fff9d6', 2, -3, 2.2, 1.3, -0.3);
      ctx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < bites; i++) oval('#000', 17 - i * 12, -23 + (i % 2) * 5, 10.5);
      break;
    }
    case 'stew': {
      // Glazed stoneware bowl with vegetables & gentle side steam wisps.
      shape('M-26 -4H26Q24 21 0 21Q-24 21 -26 -4Z', '#5a7ca8', {
        line: 1.9, shade: 4.5, rim: 2.4, grad: [-24, 20, 24, -4],
      });
      shape(ellipse(0, -5, 26, 7.8), '#d9c6b0', { line: 1.6, ink: inkOf('#5a7ca8'), shade: 0, rim: 1.4 });
      shape(ellipse(0, -4.5, 22.5, 6), '#c9653a', { line: 0, shade: 2, rim: 0 });
      oval('#f2b84f', -8, -5.5, 4.4, 2.8, 0.2, 1.0, '#964a22');
      oval('#78a65a', 6, -3.8, 3.8, 2.4, -0.2, 1.0, '#456a36');
      oval('#f6e4ba', 12, -6, 3.6, 2.2, 0.1, 1.0, '#a68255');
      oval('#ffe8b690', -14, 7, 3, 5.5, 0.25);
      for (const x of [-10, 9]) stroke(`M${x} -14Q${x + 4 * Math.sin(t * 3)} -20 ${x + 1} -26`, 'rgba(255,244,220,0.6)', 2.4);
      break;
    }
    case 'mug': {
      // Sculpted stoneware mug with smooth loop handle and warm coffee meniscus.
      const handle = 'M12 -5C25 -5 25 11 12 11';
      stroke(handle, inkOf('#4d709e'), 8.2);
      stroke(handle, '#4d709e', 4.6);
      stroke(handle, 'rgba(255,227,168,0.45)', 1.8);
      shape('M-14 -12H14V14Q13 18 0 18Q-13 18 -14 14Z', '#4d709e', {
        line: 1.9, shade: 4, rim: 2.2, grad: [-14, 16, 14, -12],
      });
      shape(ellipse(0, -12, 14, 4.4), '#f4e6cf', { line: 1.4, ink: inkOf('#4d709e'), shade: 0, rim: 1 });
      oval('#593226', 0, -11.5, 11, 2.9);
      oval('#fff4dc70', 4, -11.5, 4, 1);
      stroke(`M4 -19Q${4 + 3.5 * Math.sin(t * 3)} -24 5 -29`, 'rgba(255,244,220,0.55)', 2.4);
      break;
    }
    case 'book': {
      // Open clothbound storybook with fanned cream pages & ribbon bookmark.
      shape('M-31 -16Q-15 -22 0 -14Q15 -22 31 -16V16Q15 10 0 18Q-15 10 -31 16Z', '#a8473e', {
        line: 1.9, shade: 4, rim: 2,
      });
      shape('M-26 -16Q-13 -20 0 -12Q13 -20 26 -16V11Q13 6 0 14Q-13 6 -26 11Z', '#fff2d6', {
        line: 1.5, ink: '#7e5a50', shade: 2.5, rim: 1.5,
      });
      shape('M4 13L7 23L10 15Z', '#d85549', { line: 1.2, shade: 0, rim: 0 });
      stroke('M0 -12V13M-20 -9Q-12 -11 -5 -8M-20 -2Q-12 -4 -5 -1M20 -9Q12 -11 5 -8M20 -2Q12 -4 5 -1', '#9c786e', 1.6);
      break;
    }
    case 'loaf': {
      // Artisan golden loaf with flour bloom and scored crust slashes.
      shape('M-35 9C-37 -14 -19 -23 0 -23C19 -23 37 -14 35 9C34 18 -34 18 -35 9Z', '#cc803c', {
        line: 1.9, shade: 5, rim: 2.6, grad: [-30, 16, 30, -22],
      });
      oval('#fff0cf66', 0, -10, 21, 7);
      for (const [x1, x2] of [[-16, -9], [-1, 5], [14, 20]]) {
        stroke(`M${x1} -13Q${(x1 + x2) / 2 - 2} -4 ${x2} 1`, '#9b5222', 4.2);
        stroke(`M${x1 + 1} -13Q${(x1 + x2) / 2 - 1} -4 ${x2 + 1} 1`, '#ffe3aa', 2.4);
      }
      break;
    }
    case 'coin': {
      // Stamped brass coin with bevel rim and star glint.
      const rx = 15.5 * Math.max(0.25, Math.abs(Math.cos(t * 5)));
      shape(ellipse(0, 0, rx, 15.5), '#f5bf38', { line: 1.8, shade: 3, rim: 2.2 });
      if (rx > 6) {
        oval('#ffd86b', 0, 0, rx * 0.72, 11.2, 0, 1.3, '#b87c22');
        stroke(`M0 -5V5`, '#b87c22', 2);
      }
      break;
    }
    case 'present': {
      // Crisp parcel with lid shadow, satin ribbon, and double-loop bow.
      shape('M-21 -12H21V19H-21Z', '#df6d67', { line: 1.9, shade: 4, rim: 2, grad: [-20, 18, 20, -12] });
      oval('#8d2e3545', 0, -9, 20, 3);
      shape('M-24 -19H24V-9H-24Z', '#ec887a', { line: 1.9, shade: 3, rim: 2 });
      shape('M-4.5 -19H4.5V19H-4.5Z', '#ffe08a', { line: 1.5, ink: '#a47936', shade: 1.5, rim: 1.4 });
      shape('M0 -19C-19 -37 -22 -20 0 -19C20 -37 22 -20 0 -19Z', '#ffe08a', { line: 1.7, ink: '#a47936', shade: 1.5, rim: 1.5 });
      break;
    }
    case 'can': {
      // Enameled watering can with spout, rose head, handle, and falling drops.
      const spout = 'M15 1L36 -15';
      stroke(spout, inkOf('#6495ad'), 9.5);
      stroke(spout, '#6495ad', 5.8);
      stroke('M-13 -8Q-31 1 -13 13', inkOf('#6495ad'), 7.6);
      stroke('M-13 -8Q-31 1 -13 13', '#6495ad', 4.2);
      shape('M-16 -13H16V16Q16 18 0 18Q-16 18 -16 16Z', '#6495ad', {
        line: 1.9, shade: 4, rim: 2.2, grad: [-16, 16, 16, -13],
      });
      shape(ellipse(37, -16, 4.5, 6.2), '#d8be74', { line: 1.5, shade: 1.5, rim: 1.2 });
      stroke('M-15 3H15', '#ffe6aa80', 2.4);
      for (let i = 0; i < 4; i++) {
        const f = (t * 1.7 + i / 4) % 1;
        oval('#9ed7ee', 40 + f * 12, -13 + f * f * 56, 3, 4.5, 0, 1.1, '#4c7992');
      }
      break;
    }
    case 'needle': {
      // Polished sewing needle with bright eye & flowing crimson thread.
      stroke('M-17 13L19 -15', inkOf('#cfd4dc'), 5);
      stroke('M-17 13L19 -15', '#eef0f4', 2.6);
      oval('#ffffff', 14, -11, 2.6, 1.6, -0.7);
      stroke(`M19 -15Q42 ${-9 + 7 * Math.sin(t * 4)} 25 17`, '#dd6056', 2.2);
      break;
    }
    case 'shirt': {
      // Folded tee with collar ribbing and cuff lines.
      shape('M-13 -21L-32 -9L-25 5L-17 1V23H17V1L25 5L32 -9L13 -21Q0 -12 -13 -21Z', '#e78768', {
        line: 1.9, shade: 4, rim: 2.2, grad: [-24, 22, 24, -20],
      });
      stroke('M-12 -20Q0 -11 12 -20', '#fff0d490', 2.6);
      oval('#cf6f5280', 8, 2, 4.5, 5);
      break;
    }
    case 'phone': {
      // Rounded plum handheld with glass gradient and subtle diagonal reflection.
      shape('M-10 -17H10Q13 -17 13 -14V14Q13 17 10 17H-10Q-13 17 -13 14V-14Q-13 -17 -10 -17Z', '#40344c', {
        line: 1.8, shade: 2.5, rim: 1.6,
      });
      shape('M-8 -13H8Q10 -13 10 -11V10Q10 12 8 12H-8Q-10 12 -10 10V-11Q-10 -13 -8 -13Z', '#8acbe2', {
        line: 1.1, ink: '#2c2236', shade: 1.5, rim: 1.2, grad: [-8, 12, 8, -12],
      });
      stroke('M-5 -6L4 -10', 'rgba(255,255,255,0.6)', 2);
      oval('#d9cfe6', 0, 14.3, 1.5);
      break;
    }
  }
  ctx.restore();
}

const FEATURE_TURN = 16;

export function paintVillager(ctx: CanvasRenderingContext2D, a: AppearanceRecipe, pose: VillagerPose = {}) {
  const act = pose.act ?? 'idle';
  const still = pose.still ?? false;
  const t = pose.t ?? 0;
  const lightKey: LightKey = pose.lightKey ?? 'dusk';
  const lightProfile = LIGHT_PROFILES[lightKey];
  const seated = act === 'sit' || act === 'doze' || act === 'read';
  let facing = pose.facing ?? 'front';
  if (act === 'spin' && !still) facing = (['front', 'right', 'back', 'left'] as const)[Math.floor(t * 8) % 4];
  const back = facing === 'back';
  const mirrored = facing === 'left';
  const turn = facing === 'front' || back ? 0 : 1;

  if (act === 'nap') return paintNapper(ctx, a, t, still, lightKey);

  const { shape, oval, stroke, tube, path } = toy(ctx, {
    lightKey,
    lightDir: mirrored ? -1 : 1,
  });

  const { build, face, hair, wardrobe: w } = a;
  const skin = skinOf(face);
  const blush = tint(skin, '#ff6357', 0.45);
  const wide = 0.92 + (build.width - 0.45) * 0.30 + build.belly * 0.12;
  const tall = build.height - 0.5;
  const leg = seated ? 22 : 38 + tall * 22 + (build.limbLength - 0.5) * 10;
  const torso = 72 + tall * 18;
  const hip = -leg, neck = -(leg + torso);
  const headScale = 0.95 + (build.headScale - 0.5) * 0.22;
  const headRx = 54 * headScale * (face.shape === 'long' || face.shape === 'oblong' ? 0.92 : face.shape === 'round' || face.shape === 'pear' ? 1.05 : 1);
  const headRy = 55 * headScale * (face.shape === 'long' || face.shape === 'oblong' ? 1.08 : 1);

  const rig = animate(act, t, hip, neck, still);
  const mood = pose.mood && pose.mood !== 'calm' ? pose.mood : rig.mood ?? 'calm';

  ctx.save();
  ctx.translate(VILLAGER_BOX.footX, VILLAGER_BOX.footY);

  // Soft angled elliptical contact shadow matching room light direction (upper-right window).
  if (pose.shadow !== false) {
    const lift = Math.max(0.55, 1 + rig.bob / 60);
    const sx = lightProfile.shadowShiftX * 0.65;
    const rx = 48 * wide * lift;
    const ry = 10.5 * lift;
    ctx.save();
    ctx.translate(sx, 1.5);
    ctx.rotate(lightProfile.shadowAngle);
    ctx.scale(rx, ry);
    const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    sg.addColorStop(0, rgba('#24162c', lightProfile.shadowAlpha * lift));
    sg.addColorStop(0.58, rgba('#2c1c36', lightProfile.shadowAlpha * 0.58 * lift));
    sg.addColorStop(1, rgba('#33223b', 0));
    ctx.fillStyle = sg;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  if (mirrored) ctx.scale(-1, 1);

  // Legs and sculpted shoes.
  const longBottom = ['pleated_skirt', 'flared_skirt', 'culottes'].includes(w.bottom);
  const dress = w.onePiece === 'sundress' || w.onePiece === 'wrap_dress' || w.onePiece === 'pinafore';
  const skirt = dress || ((!w.onePiece || w.onePiece === 'none') && longBottom);
  const onePiece = w.onePiece && w.onePiece !== 'none' ? w.onePiece : null;
  const bottomColor = onePiece ? w.topColor : w.bottomColor;
  const legColor = skirt ? tint(skin, '#fff3e0', w.shoes === 'lace_boots' ? 0.55 : 0) : bottomColor;
  const [flx, fly, frx, fry] = rig.feet;

  if (!pose.headOnly) for (const [side, dx, dy] of [[-1, flx, fly], [1, frx, fry]] as const) {
    const x = side * 15 * wide;
    const fx = x + dx + turn * 4;
    const fy = dy + rig.bob * (act === 'cheer' || act === 'dance' ? 1 : 0);
    const wideLeg = w.bottom === 'bell_bottoms' || w.bottom === 'wide_pants';
    const ankleR = skirt ? 6.8 : wideLeg ? 11.2 : 7.4;

    if (seated) {
      shape(taperedLimb(x, hip + 2, x * 1.12, (hip - 8) * 0.5, x * 1.24, -8, 10.5, 8), legColor, {
        line: 2.0, shade: 4, rim: 2,
      });
      paintShoe(x * 1.28, -5, true);
      continue;
    }

    shape(taperedLimb(x, hip + rig.bob, (x + fx) * 0.5, (hip + rig.bob - 10 + fy) * 0.5, fx, -11 + fy, 10.5, ankleR), legColor, {
      line: 2.0, shade: 4, rim: 2,
    });

    if (!skirt && (w.bottom === 'tapered' || w.bottom === 'work_trousers' || w.bottom === 'cargo')) {
      shape(ellipse(fx, -13 + fy, ankleR + 1.4, 3.2), dark(legColor, 0.14), {
        line: 1.5, ink: inkOf(legColor), shade: 1.5, rim: 1,
      });
    }

    const highBoot = w.shoes === 'lace_boots' || w.shoes === 'rain_boots';
    if (highBoot) {
      shape(taperedLimb(fx, -20 + fy, fx, -14 + fy, fx, -8 + fy, 8.6, 8.8), w.shoeColor, {
        line: 1.9, shade: 3.5, rim: 1.8,
      });
    }
    paintShoe(fx, fy, false);
  }

  function paintShoe(fx: number, fy: number, seatedShoe: boolean) {
    const sc = w.shoeColor;
    const sole = dark(sc, 0.55);
    if (seatedShoe) {
      shape(ellipse(fx, fy, 12.5, 11), sc, { line: 1.9, shade: 3.5, rim: 2 });
      oval(sole, fx, fy + 2, 7.5, 6.2);
      oval(rgba('#fff2d4', 0.32), fx + 3, fy - 4, 4, 2.6, -0.3);
      return;
    }
    if (back) {
      shape(ellipse(fx, -6 + fy, 11.5, 7.5), sc, { line: 1.9, shade: 3, rim: 1.8 });
      shape(ellipse(fx, -1.5 + fy, 11.2, 2.6), sole, { line: 1.4, shade: 0, rim: 0 });
      return;
    }
    const toe = 12 + turn * 6;
    const shoePath = `M${fx - 10} ${-6 + fy}Q${fx - 10.5} ${-15 + fy} ${fx - 1} ${-15 + fy}Q${fx + toe - 1} ${-14.5 + fy} ${fx + toe + 1} ${-4 + fy}Q${fx + toe - 1} ${1.5 + fy} ${fx} ${1.5 + fy}Q${fx - 10.5} ${1.5 + fy} ${fx - 10} ${-6 + fy}Z`;
    shape(shoePath, sc, { line: 1.9, shade: 3.5, rim: 2.2 });
    // Sculpted sole rim along the bottom edge.
    const solePath = `M${fx - 9.5} ${-2.2 + fy}Q${fx} ${0.2 + fy} ${fx + toe} ${-2.2 + fy}Q${fx + toe - 1} ${1.8 + fy} ${fx} ${1.8 + fy}Q${fx - 10} ${1.8 + fy} ${fx - 9.5} ${-2.2 + fy}Z`;
    shape(solePath, sole, { line: 1.4, ink: inkOf(sc), shade: 0, rim: 0 });
    // Subtle vinyl toe-cap highlight.
    oval(rgba('#fff4da', 0.42), fx + 4 + turn * 3, -9.5 + fy, 4.4, 2.3, -0.25);
    if (w.shoes === 'lace_boots' || w.shoes === 'sneakers') {
      stroke(`M${fx - 3} ${-11.5 + fy}H${fx + 4}`, pale(sc, 0.72), 1.9);
      stroke(`M${fx - 2} ${-8.5 + fy}H${fx + 5}`, pale(sc, 0.72), 1.9);
    }
    if (w.shoes === 'slippers') oval('#fff1d1', fx + 1, -12.5 + fy, 4.2, 3.2, 0, 1.3, inkOf(sc));
  }

  // Everything above the hips leans and bounces together.
  ctx.translate(0, hip + rig.bob);
  ctx.rotate(rig.tilt);
  ctx.scale(1 - rig.squash, 1 + rig.squash);
  ctx.translate(0, -hip);

  const headY = neck - headRy * 0.78 + rig.headDy;
  const inHead = (fn: () => void) => {
    ctx.save();
    ctx.translate(turn * 5, headY + headRy * 0.8);
    ctx.rotate(rig.headTilt);
    ctx.translate(0, -headRy * 0.8);
    fn();
    ctx.restore();
  };

  const gray = tint(hair.color, '#d9d3d6', hair.gray * 0.85);
  const hairDark = dark(gray, 0.28);
  const hat = hair.covering;
  const R = headRx, Q = headRy;

  const backHair = () => {
    if (hair.backStyle === 'coils_halo') {
      shape(
        scallopedCloud(0, -8, R * 0.94, Q * 0.94, 14, 14, Math.PI * 0.86, Math.PI * 2.14),
        hairDark,
        { line: 2.0, shade: 5, rim: 2.5 },
      );
    }
    if (hair.backStyle === 'bob') {
      shape(
        `M${-R * 0.86} -16C${-R * 1.2} 10 ${-R * 1.1} ${Q * 0.92} ${-R * 0.72} ${Q * 0.96}Q0 ${Q * 1.16} ${R * 0.72} ${Q * 0.96}C${R * 1.1} ${Q * 0.92} ${R * 1.2} 10 ${R * 0.86} -16Z`,
        hairDark,
        { line: 2.0, shade: 5, rim: 2.5 },
      );
    }
    if (hair.backStyle === 'ponytail') {
      const swing = still ? 0 : Math.sin(t * 3) * 4.5;
      shape(
        `M${-R * 0.56} ${-Q * 0.62}C${-R * 1.38} ${-Q * 1.22} ${-R * 1.82 + swing} ${-Q * 0.16} ${-R * 1.26 + swing} ${Q * 0.68}C${-R * 1.2} ${Q * 0.16} ${-R * 0.98} ${-Q * 0.12} ${-R * 0.58} ${-Q * 0.12}Z`,
        gray,
        { line: 2.0, shade: 4, rim: 2.6 },
      );
      shape(ellipse(-R * 0.78, -Q * 0.54, 7.5, 8.5), hair.coveringColor, { line: 1.8, shade: 2, rim: 1.6 });
    }
    if (hair.backStyle === 'long_braids' || hair.sideStyle === 'locs' || hair.sideStyle === 'twists') {
      const strands = hair.backStyle === 'long_braids' ? [-0.82, 0.82] : [-0.92, -0.66, -0.34, 0.34, 0.66, 0.92];
      const w0 = hair.backStyle === 'long_braids' ? 7.2 : 5.2;
      const len = hair.backStyle === 'long_braids' ? Q * 1.65 : Q * 1.15;
      for (const f of strands) {
        shape(
          taperedLimb(R * f * 0.86, 4, R * f * 1.06, len * 0.5, R * f * 0.98, len, w0, w0 * 0.65),
          hairDark,
          { line: 1.7, shade: 3, rim: 1.5 },
        );
      }
    }
  };

  if (!back) inHead(backHair);

  // Arms and sculpted tapered sleeves + articulated hands.
  const shoulder = 22 * wide;
  const outer = w.outerwear !== 'none' && w.outerwear !== 'apron' && w.outerwear !== 'waistcoat' && w.outerwear !== 'shawl';
  const sleeve = outer ? w.outerwearColor : w.top === 'overalls' ? w.accentColor ?? '#f3dfb7' : w.topColor;
  const shortSleeve = !outer && (w.top === 'polo' || w.top === 'tunic' || w.top === 'blouse' || onePiece === 'sundress');

  const hand = (x: number, y: number, side: -1 | 1) => {
    const p = `M${x - 7} ${y}C${x - 7.5} ${y - 7.5} ${x + 7.5} ${y - 7.5} ${x + 7} ${y}C${x + 7} ${y + 6.8} ${x - 7} ${y + 6.8} ${x - 7} ${y}Z`;
    shape(p, skin, { line: 1.8, shade: 3, rim: 2 });
    // Soft little thumb bump on the inner side.
    shape(ellipse(x - side * 5.6, y - 2.5, 3.2, 3.6), skin, { line: 1.5, shade: 1.5, rim: 1 });
  };

  const arm = (side: -1 | 1, skipHand = false) => {
    const [hx, hy] = side < 0 ? rig.left : rig.right;
    const sx = side * shoulder, sy = neck + 15;
    const x = hx * (Math.abs(hx) > 36 ? wide : 1) + turn * 4;
    const cxm = (sx + x) / 2 + side * (hy < sy ? 8 : 9);
    const cym = (sy + hy) / 2 + 5;

    // Tapered forearm/arm skin.
    shape(taperedLimb(sx, sy, cxm, cym, x, hy, 7.6, 5.4), skin, { line: 1.9, shade: 3.5, rim: 2 });

    // Sculpted tapered sleeve + neat cuff.
    const cut = shortSleeve ? 0.40 : 0.80;
    const mx = sx + (cxm - sx) * cut;
    const my = sy + (cym - sy) * cut;
    const q = (p: number, c: number, e: number) => (1 - cut) ** 2 * p + 2 * cut * (1 - cut) * c + cut * cut * e;
    const ex = q(sx, cxm, x), ey = q(sy, cym, hy);
    const rStart = outer ? 11.2 : 9.6;
    const rEnd = outer ? 10.0 : shortSleeve ? 9.4 : 8.2;
    shape(taperedLimb(sx, sy, mx, my, ex, ey, rStart, rEnd), sleeve, { line: 2.0, shade: 4, rim: 2.2 });

    if (!shortSleeve) {
      const ang = Math.atan2(ey - my, ex - mx);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(ang + Math.PI / 2);
      shape(ellipse(0, 0, rEnd + 0.8, 3.0), pale(sleeve, 0.22), {
        line: 1.5, ink: inkOf(sleeve), shade: 1.5, rim: 1,
      });
      ctx.restore();
    }
    if (!skipHand) hand(x, hy, side);
  };

  if (!pose.headOnly) paintBody();

  // Arms near the chin/mouth layer over the torso/chin cleanly; others render behind the head.
  const over: (() => void)[] = [];
  if (!back && !pose.headOnly) {
    for (const side of [-1, 1] as const) {
      const y = side < 0 ? rig.left[1] : rig.right[1];
      const holdsCenter = pose.hold && (act === 'eat' || act === 'read' || act === 'show');
      if (y > neck - 10 && y < neck + 42) over.push(() => arm(side, Boolean(holdsCenter)));
      else arm(side, Boolean(holdsCenter));
    }
  }

  const blinkClock = (t + a.presetId.length * 0.7) % 4.3;
  const blink = !still && (blinkClock < 0.13 || (blinkClock > 0.3 && blinkClock < 0.4));

  inHead(() => {
    const ear = (s: number) => {
      shape(ellipse(s * R * 0.96, 9, 8.8, 10.8), skin, { line: 1.9, shade: 2.8, rim: 1.8 });
      oval(tint(skin, '#d87066', 0.28), s * R * 0.95, 10, 4.2, 5.8);
    };
    if (!back) {
      if (!turn) ear(-1);
      ear(turn ? -0.86 : 1);
    }
    const jaw = face.shape === 'heart' || face.shape === 'diamond' ? 0.80 : face.shape === 'square' || face.shape === 'pear' ? 1.03 : 0.92;
    const skull = `M0 ${-Q}C${R * 0.68} ${-Q} ${R * 0.99} ${-Q * 0.54} ${R} ${Q * 0.08}C${R * 0.99} ${Q * 0.62} ${R * 0.56 * jaw} ${Q} 0 ${Q}C${-R * 0.56 * jaw} ${Q} ${-R * 0.99} ${Q * 0.62} ${-R} ${Q * 0.08}C${-R * 0.99} ${-Q * 0.54} ${-R * 0.68} ${-Q} 0 ${-Q}Z`;
    shape(skull, skin, {
      line: 2.1,
      shade: 7.5,
      rim: 3.4,
      grad: [-R * 0.8, Q * 0.8, R * 0.8, -Q * 0.8],
    });
    if (!back) {
      ctx.save();
      ctx.clip(path(skull));
      paintFace();
      ctx.restore();
    }
    paintHair();
    if (back) backHair();
  });

  for (const paint of over) paint();
  if (back) { ctx.restore(); return; }

  const hold = pose.hold;
  if (hold) {
    ctx.save();
    if (act === 'show') {
      ctx.translate(turn * 4, neck - 122 + (still ? 0 : Math.sin(t * 4) * 2));
    } else if (act === 'eat') {
      // Positioned cleanly at upper-chest / chin level so props never cross eyes or upper face.
      ctx.translate(turn * 7, neck + 30);
      ctx.scale(0.84, 0.84);
    } else if (act === 'read') {
      ctx.translate(0, (hip + neck) / 2 - 4);
    } else if (act === 'water') {
      ctx.translate(52, (hip + neck) / 2 - 8);
    } else if (act === 'bake') {
      ctx.translate(0, hip - 24);
    } else {
      ctx.translate(rig.right[0] * wide + 4, rig.right[1] - 12);
    }
    if (mirrored && hold !== 'can') ctx.scale(-1, 1);
    if (hold === 'toast') paintSlice(act === 'eat' ? Math.min(3, Math.floor(t / 0.8)) : 0);
    else paintProp(ctx, hold, t);
    ctx.restore();

    if (act === 'eat' || act === 'read' || act === 'show') {
      for (const side of [-1, 1] as const) {
        const [hx, hy] = side < 0 ? rig.left : rig.right;
        const px = hx * (act === 'eat' ? 1.1 : act === 'show' ? 0.56 : 1.18) + turn * 4;
        const py = hy + (act === 'eat' ? 1 : act === 'show' ? -10 : -1);
        hand(px, py, side);
      }
    }
  }
  ctx.restore();

  /** Toast bites are cut out of the slice, never out of the person. */
  function paintSlice(bites: number) {
    const c = scratch(80, 80), x = c.getContext('2d')!;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, 160, 160);
    x.setTransform(2, 0, 0, 2, 80, 80);
    paintProp(x, 'toast', t, bites);
    ctx.drawImage(c, -40, -40, 80, 80);
  }

  function paintBody() {
    if (back) { arm(-1); arm(1); }

    // Subtle neck cylinder + soft curved chin shadow under the jawline.
    if (!pose.headOnly) {
      shape(taperedLimb(0, neck + 11, 0, neck - 2, 0, neck - 16, 10 * wide, 8.8), skin, {
        line: 1.8, shade: 3, rim: 1.8,
      });
      oval(rgba(tint(skin, '#3f2234', 0.45), 0.42), 0, neck - 4, 11.5 * wide, 5.5);
    }

    // Torso with sloped shoulders.
    const top = 18 * wide;
    const shoulderX = 24 * wide;
    const belly = (31 + build.belly * 7) * wide;
    const bodyPath = `M${-top * 0.68} ${neck + 1}Q0 ${neck - 3} ${top * 0.68} ${neck + 1}Q${shoulderX} ${neck + 5} ${shoulderX + 2} ${neck + 16}C${belly} ${neck + 32} ${belly + 1} ${hip - 12} ${belly - 3} ${hip + 4}Q0 ${hip + 12} ${-belly + 3} ${hip + 4}C${-belly - 1} ${hip - 12} ${-belly} ${neck + 32} ${-shoulderX - 2} ${neck + 16}Q${-shoulderX} ${neck + 5} ${-top * 0.68} ${neck + 1}Z`;
    const accent = w.accentColor ?? pale(w.topColor, 0.6);
    shape(bodyPath, w.topColor, {
      line: 2.1, shade: 6, rim: 3, grad: [-belly, hip, belly, neck],
    });
    ctx.save();
    ctx.clip(path(bodyPath));
    pattern(ctx, w.fabric, w.topColor, accent);
    ctx.restore();

    const waist = hip - 25;
    if (skirt) {
      const f = belly + (w.bottom === 'flared_skirt' || dress ? 16 : 10);
      const swish = still ? 0 : rig.tilt * -55;
      const start = dress ? neck + 38 : waist;
      const d = `M${-belly + 1} ${start}Q0 ${start + 8} ${belly - 1} ${start}C${belly + 5} ${hip - 10} ${f + swish} ${hip} ${f + swish} ${hip + 13}Q0 ${hip + 22} ${-f + swish} ${hip + 13}C${-f + swish} ${hip} ${-belly - 5} ${hip - 10} ${-belly + 1} ${start}Z`;
      shape(d, bottomColor, { line: 2.1, shade: 5.5, rim: 2.8, grad: [-f, hip + 16, f, start] });
      ctx.save();
      ctx.clip(path(d));
      if (dress) pattern(ctx, w.fabric, w.topColor, accent);
      else {
        for (const x of [-0.58, -0.2, 0.2, 0.58]) {
          stroke(`M${x * belly} ${start + 8}L${x * f * 1.12 + swish} ${hip + 19}`, rgba(dark(bottomColor, 0.42), 0.34), 3.2);
          stroke(`M${x * belly + 2.6} ${start + 8}L${x * f * 1.12 + swish + 2.8} ${hip + 19}`, rgba(pale(bottomColor, 0.55), 0.28), 1.8);
        }
      }
      ctx.restore();
    } else if (!onePiece) {
      const d = `M${-belly} ${waist + 4}Q0 ${waist + 12} ${belly} ${waist + 4}L${belly - 1} ${hip + 7}Q${belly * 0.5} ${hip + 13} 5 ${hip + 10}L0 ${hip + 3}L-5 ${hip + 10}Q${-belly * 0.5} ${hip + 13} ${-belly + 1} ${hip + 7}Z`;
      shape(d, bottomColor, { line: 2.0, shade: 4.5, rim: 2.4 });
    }

    if (w.top === 'overalls' || onePiece === 'pinafore' || onePiece === 'coveralls') {
      const c = w.top === 'overalls' ? w.topColor : bottomColor;
      if (w.top === 'overalls') {
        ctx.save(); ctx.clip(path(bodyPath)); ctx.fillStyle = sleeve; ctx.fillRect(-80, neck - 10, 160, 33); ctx.restore();
      }
      if (!back) shape(`M-18 ${neck + 21}H18L21 ${waist + 8}H-21Z`, c, { line: 1.9, shade: 3.5, rim: 2 });
      for (const s of [-1, 1]) {
        shape(taperedLimb(s * 20, neck + 3, s * 18, neck + 12, s * 16, neck + 22, 3.2, 3.2), c, { line: 1.6, shade: 1.5, rim: 1 });
      }
      if (!back) {
        oval('#ffc85a', -15, neck + 26, 3.1, 3.1, 0, 1.4, inkOf('#ffc85a'));
        oval('#ffc85a', 15, neck + 26, 3.1, 3.1, 0, 1.4, inkOf('#ffc85a'));
      }
    }

    if (w.outerwear === 'apron') {
      const c = w.outerwearColor;
      if (back) stroke(`M${-belly} ${waist}H${belly}M0 ${waist}L-10 ${waist + 22}M0 ${waist}L10 ${waist + 22}`, c, 5);
      else {
        shape(`M-17 ${neck + 15}Q0 ${neck + 21} 17 ${neck + 15}L20 ${waist}Q${belly + 3} ${waist + 2} ${belly + 1} ${hip + 6}Q0 ${hip + 17} ${-belly - 1} ${hip + 6}Q${-belly - 3} ${waist + 2} -20 ${waist}Z`, c, {
          line: 2.0, shade: 4.5, rim: 2.4,
        });
        stroke(`M-17 ${neck + 15}L-12 ${neck + 2}M17 ${neck + 15}L12 ${neck + 2}`, c, 4.2);
      }
    } else if (w.outerwear === 'shawl') {
      shape(`M${-shoulderX - 4} ${neck + 5}Q0 ${neck - 6} ${shoulderX + 4} ${neck + 5}Q${belly + 10} ${neck + 24} ${belly + 4} ${neck + 36}Q0 ${neck + 60} ${-belly - 4} ${neck + 36}Q${-belly - 10} ${neck + 24} ${-shoulderX - 4} ${neck + 5}Z`, w.outerwearColor, {
        line: 2.0, shade: 4.5, rim: 2.6,
      });
    } else if (w.outerwear !== 'none') {
      const hem = w.outerwear === 'layered_coat' || w.outerwear === 'raincoat' ? hip + 14 : w.outerwear === 'waistcoat' ? waist + 6 : hip + 2;
      const flareOut = belly + 4;
      if (back) {
        shape(`M${-shoulderX - 1} ${neck + 4}Q0 ${neck - 5} ${shoulderX + 1} ${neck + 4}C${flareOut} ${neck + 26} ${flareOut + 2} ${hem - 14} ${flareOut} ${hem}Q0 ${hem + 9} ${-flareOut} ${hem}C${-flareOut - 2} ${hem - 14} ${-flareOut} ${neck + 26} ${-shoulderX - 1} ${neck + 4}Z`, w.outerwearColor, {
          line: 2.1, shade: 5, rim: 2.6,
        });
      } else {
        for (const side of [-1, 1]) {
          const inner = w.outerwearOpen ? 12 : 1;
          shape(`M${side * 9} ${neck}L${side * (shoulderX + 1)} ${neck + 4}C${side * flareOut} ${neck + 26} ${side * (flareOut + 2)} ${hem - 14} ${side * flareOut} ${hem}Q${side * flareOut * 0.6} ${hem + 6} ${side * inner} ${hem + 5}L${side * inner} ${neck + 29}Z`, w.outerwearColor, {
            line: 2.0, shade: 4.5, rim: 2.2,
          });
        }
      }
      if (!back && !w.outerwearOpen) {
        for (let y = neck + 34; y < hem - 4; y += 16) {
          oval(pale(w.outerwearColor, 0.7), 5, y, 2.8, 2.8, 0, 1.3, inkOf(w.outerwearColor));
        }
      }
    }

    if (!back) {
      const front = w.outerwear === 'apron' ? w.outerwearColor : w.topColor;
      const cy = neck + 36;
      if (pose.art) {
        ctx.save();
        if (mirrored) ctx.scale(-1, 1);
        ctx.drawImage(pose.art, -18, cy - 14, 36, 36);
        ctx.restore();
      } else if (w.chestPrint !== 'none' || w.pocketPatch === 'rising_sun') {
        const y = w.chestPrint !== 'none' ? cy + 4 : waist + 12;
        ctx.save(); ctx.beginPath(); ctx.rect(-20, y - 24, 40, 24); ctx.clip(); oval('#e4694a', 0, y, 7.5); ctx.restore();
        for (let i = 0; i < 5; i++) { const g = Math.PI * (1.12 + i * 0.19); stroke(`M${Math.cos(g) * 10.5} ${y + Math.sin(g) * 10.5}L${Math.cos(g) * 14.5} ${y + Math.sin(g) * 14.5}`, '#e4694a', 2.2); }
      } else if (w.pocketPatch === 'star') {
        shape(`M0 ${cy - 8}L2.6 ${cy - 2}L9 ${cy - 1}L4.5 ${cy + 3.6}L5.6 ${cy + 10}L0 ${cy + 6.5}L-5.6 ${cy + 10}L-4.5 ${cy + 3.6}L-9 ${cy - 1}L-2.6 ${cy - 2}Z`, '#ffcf5c', { line: 1.5, shade: 0, rim: 1.2 });
      } else if (w.pocketPatch === 'sprig') {
        stroke(`M0 ${cy + 8}V${cy - 7}`, '#5d8a55', 2.2);
        oval('#7cab68', -4.5, cy, 4.5, 2.8, 0.6);
        oval('#7cab68', 4.5, cy - 4, 4.5, 2.8, -0.6);
      }

      if (w.outerwear === 'none' && !onePiece) {
        if (w.top === 'polo' || w.top === 'blouse' || w.top === 'shirt') {
          for (const s of [-1, 1]) shape(`M0 ${neck + 8}L${s * 15} ${neck + 1}L${s * 12} ${neck + 14}Z`, pale(front, 0.42), { line: 1.7, shade: 0, rim: 1 });
        }
        if (w.top === 'hoodie') stroke(`M-6.5 ${neck + 10}V${neck + 23}M6.5 ${neck + 10}V${neck + 23}`, pale(front, 0.7), 2.5);
        if (w.top === 'henley') for (const y of [14, 22]) oval(pale(front, 0.7), 0, neck + y, 2.2);
        if (w.top === 'sweater') stroke(`M${-belly + 6} ${neck + 44}Q0 ${neck + 51} ${belly - 6} ${neck + 44}`, accent, 5.5);
      }

      const ac = w.accentColor ?? '#d9574a';
      if (w.accessory === 'scarf' || w.accessory === 'bandana') {
        if (w.accessory === 'scarf') {
          shape(taperedLimb(13, neck + 10, 20, neck + 25, 16, neck + 41, 5.2, 4.6), ac, { line: 1.8, shade: 2.5, rim: 1.5 });
        }
        shape(`M${-top - 2} ${neck + 1}Q0 ${neck + 18} ${top + 2} ${neck + 1}Q${top} ${neck + 12} 0 ${neck + (w.accessory === 'bandana' ? 30 : 20)}Q${-top} ${neck + 12} ${-top - 2} ${neck + 1}Z`, ac, {
          line: 1.9, shade: 3, rim: 2,
        });
      }
      if (w.accessory === 'bow_tie') {
        shape(`M0 ${neck + 11}L-13 ${neck + 4}V${neck + 18}ZM0 ${neck + 11}L13 ${neck + 4}V${neck + 18}Z`, ac, { line: 1.7, shade: 1, rim: 1 });
        oval(ac, 0, neck + 11, 3.8, 3.8, 0, 1.5, inkOf(ac));
      }
      if (w.accessory === 'pendant') { stroke(`M-13 ${neck + 5}Q0 ${neck + 30} 13 ${neck + 5}`, '#ffcf6b', 2.0); oval('#ffcf6b', 0, neck + 21, 4.5, 5.4, 0, 1.5, inkOf('#ffcf6b')); }
      if (w.accessory === 'brooch') oval('#ffcf6b', 12, neck + 20, 4.5, 4.5, 0, 1.5, inkOf('#ffcf6b'));
      if (w.accessory === 'belt') { stroke(`M${-belly + 2} ${waist + 6}Q0 ${waist + 13} ${belly - 2} ${waist + 6}`, '#6b3d2c', 5.2); oval('#ffcf6b', 0, waist + 9.5, 4.5, 3.6, 0, 1.5, '#4b2a1e'); }
      if (w.accessory === 'satchel') {
        stroke(`M${-top} ${neck + 5}L${belly - 4} ${hip - 14}`, '#7a4a30', 5);
        shape(`M${belly - 13} ${hip - 22}H${belly + 12}V${hip + 2}H${belly - 13}Z`, '#a5683d', { line: 1.9, shade: 3, rim: 1.5 });
      }
    }
  }

  function paintFace() {
    const fx = turn * FEATURE_TURN;
    const gap = (22 + (face.eyeSpacing - 0.5) * 8) * (turn ? 0.86 : 1);
    const ey = 5;
    const size = 0.92 + (face.eyeSize - 0.5) * 0.36;
    const brow = dark(hair.color, 0.25);

    // Softly blended warm coral blush ovals (not harsh circles).
    for (const s of [-1, 1]) {
      const bx = fx + s * (gap + 13), by = ey + 19;
      ctx.save();
      ctx.translate(bx, by);
      ctx.scale(13.5, 8.2);
      const bg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      bg.addColorStop(0, rgba(blush, 0.62));
      bg.addColorStop(0.55, rgba(blush, 0.30));
      bg.addColorStop(1, rgba(blush, 0));
      ctx.fillStyle = bg;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }

    for (const m of face.marks) {
      if (m.kind === 'freckles') {
        for (const s of [-1, 1]) {
          for (const [dx, dy] of [[-5.5, 0], [0, 3.8], [5.5, -1]]) oval(rgba(dark(skin, 0.42), 0.78), fx + s * (gap + 12) + dx, ey + 16 + dy, 1.6);
        }
      } else if (m.kind === 'mole') {
        oval(dark(skin, 0.6), fx + (m.side === 'left' ? -1 : 1) * (gap + 5), ey + 24, 2.1);
      } else if (m.kind === 'scar') {
        stroke(`M${fx + gap + 3} ${ey - 24}l6.5 11`, pale(skin, 0.55), 2.4);
      } else if (m.kind === 'vitiligo' || m.kind === 'birthmark') {
        oval(
          rgba(m.kind === 'vitiligo' ? pale(skin, 0.6) : tint(skin, '#a0483e', 0.35), 0.72),
          fx + m.x * R * 0.58,
          m.y * Q * 0.58,
          12 * m.scale,
          8 * m.scale,
          0.5,
        );
      }
    }

    // Soulful Animal Crossing eyes.
    for (const s of [-1, 1]) {
      const x = fx + s * gap;
      const tiltEye = -s * ((s < 0 ? face.eyeTiltL : face.eyeTiltR) * 0.18 + (face.eyeShape === 'upturned' ? 0.13 : face.eyeShape === 'downturned' ? -0.13 : 0));
      const squinting = mood === 'blep' && s > 0;
      const lifted = mood === 'surprised' || mood === 'sparkle' ? -6 : mood === 'smug' && s > 0 ? -5 : mood === 'sad' ? -2 : 0;
      const slant = mood === 'sad' ? s * 4.5 : mood === 'smug' ? -s * 3 : face.browShape === 'angled' ? -s * 2.8 : 0;
      const by = ey - 22 + lifted - (s < 0 ? face.browOffsetL : face.browOffsetR) * 3;
      if (hat !== 'beanie') {
        stroke(
          `M${x - 8.5} ${by + (s < 0 ? slant : -slant) * 0.6 + 2}Q${x} ${by - (face.browShape === 'straight' || face.browShape === 'flat_full' ? 1 : 4.5)} ${x + 8.5} ${by + (s < 0 ? -slant : slant) * 0.6 + 2}`,
          brow,
          2.0 + face.browThickness * 2.8,
        );
      }

      ctx.save();
      ctx.translate(x, ey);
      ctx.rotate(tiltEye);
      if (mood === 'happy' || (blink && mood !== 'surprised')) {
        stroke(mood === 'happy' ? 'M-8.5 3.5Q0 -10 8.5 3.5' : 'M-8.5 2Q0 6.5 8.5 2', '#2f1b24', 3.4);
      } else if (mood === 'sleepy') {
        stroke('M-8.5 0Q0 7 8.5 0', '#2f1b24', 3.2);
      } else if (squinting) {
        stroke('M-8 -4.5L5.5 1L-8 6.5', '#2f1b24', 3.3);
      } else if (mood === 'love') {
        shape('M0 9.5C-16 -2.5 -8 -14 0 -5.5C8 -14 16 -2.5 0 9.5Z', '#ee5b67', { line: 1.8, shade: 0, rim: 1.8 });
        oval('#fff6f2', 3.2, -3.5, 2.2, 1.5, -0.4);
      } else {
        const iris = s < 0 ? face.eyeColor : face.eyeColorRight;
        const slim = face.eyeShape === 'narrow' || face.eyeShape === 'monolid' ? 0.82 : face.eyeShape === 'wide' || face.eyeShape === 'round' ? 1.08 : 1;
        const rx = 8.8 * size;
        const ry = 12.2 * size * slim * (mood === 'surprised' ? 1.12 : 1);

        if (mood === 'surprised') oval('#fffaf0', 0, 0, rx + 4.4, ry + 3.6, 0, 2.0, '#2f1b24');

        // Crisp dark-plum iris body + rich lower warmth crescent.
        oval('#2a1722', 0, 0, rx, ry);
        ctx.save();
        ctx.clip(path(ellipse(0, 0, rx - 1.2, ry - 1.2)));
        // Lower warmth iris glow.
        oval(tint(iris, '#ffcf9e', 0.22), 0, ry * 0.62, rx * 0.96, ry * 0.72);
        oval(tint(iris, '#2b1620', 0.35), 0, -ry * 0.1, rx * 0.66, ry * 0.66);
        oval('#1b0e16', 0, -ry * 0.08, rx * 0.44, ry * 0.48);
        ctx.restore();

        // Clean dual catchlights.
        oval('#fffef9', 2.8 * size, -ry * 0.38, 3.1 * size, 3.8 * size, -0.18);
        oval('rgba(255,253,245,0.82)', -2.9 * size, ry * 0.36, 1.65 * size, 1.75 * size);
        if (mood === 'sparkle') oval('#ffffff', -2.6, -ry * 0.1, 2.1);

        // Confident upper lash curve & optional eyelid.
        const lidded = face.eyeShape === 'sleepy' || face.eyeShape === 'hooded' || mood === 'smug';
        if (lidded) {
          ctx.save();
          ctx.clip(path(ellipse(0, 0, rx + 1.5, ry + 1.5)));
          ctx.fillStyle = skin;
          ctx.fillRect(-18, -28, 36, 28 - ry * 0.34);
          ctx.restore();
          stroke(`M${-rx - 1} ${-ry * 0.32}Q0 ${-ry * 0.44} ${rx + 1} ${-ry * 0.32}`, '#2b1721', 2.8);
        } else {
          stroke(`M${-rx - 0.8} ${-ry * 0.22}Q0 ${-ry * 1.12} ${rx + 0.8} ${-ry * 0.22}`, '#2b1721', 2.8);
          if (face.eyeShape === 'almond' || face.eyeShape === 'upturned') {
            stroke(`M${s * (rx - 1)} ${-ry * 0.44}Q${s * (rx + 3.5)} ${-ry * 0.56} ${s * (rx + 5)} ${-ry * 0.72}`, '#2b1721', 2.2);
          }
        }
      }
      ctx.restore();
    }

    const nw = { button: 4.5, petite: 3.8, straight: 4.5, upturned: 4.5, rounded: 5.8, broad: 7.2, aquiline: 5.5, roman: 5.5 }[face.noseShape];
    const nx = fx + turn * 4, ny = ey + 13;
    shape(`M${nx - nw} ${ny + 2}Q${nx} ${ny - nw * 1.25} ${nx + nw} ${ny + 2}Q${nx} ${ny + 5.5} ${nx - nw} ${ny + 2}Z`, tint(skin, '#d2503f', 0.34), {
      line: 0, shade: 0, rim: 1.3,
    });

    const mx = fx + turn * 3, my = ey + 26;
    const mw = { wide: 12, full: 9.5, warm_smile: 10.5, gentle: 7.5, smirk: 8.5, bow: 6.5, crooked: 9.5, pout: 5.8 }[face.mouthShape];
    const beard = hair.facialHair;
    if (beard !== 'none') paintBeard(beard, mx, my);
    const lip = dark(tint(skin, '#b83b3b', 0.48), 0.32);
    const open = rig.mouth;
    const mouthInk = '#382029';

    if (mood === 'chewing') {
      stroke(`M${mx - 6.5} ${my}Q${mx - 3} ${my + 3.6 * (open ?? 0)} ${mx} ${my}Q${mx + 3} ${my + 3.6 * (open ?? 0)} ${mx + 6.5} ${my}`, mouthInk, 2.6);
      for (const s of [-1, 1]) oval(rgba(tint(blush, skin, 0.32), 0.65), mx + s * 18, my - 2, 8 + (open ?? 0) * 2.5, 7);
    } else if (act === 'yawn' && open) {
      shape(ellipse(mx, my + 4, 5.5 + open * 3.8, 2 + open * 10), '#7c2b34', { line: 2.1, ink: mouthInk, shade: 0, rim: 0 });
    } else if (mood === 'surprised') {
      shape(ellipse(mx, my + 2, 4.6, 6), '#7c2b34', { line: 2.1, ink: mouthInk, shade: 0, rim: 0 });
    } else if (mood === 'happy' || mood === 'love' || mood === 'sparkle') {
      const d = `M${mx - mw} ${my - 3}Q${mx} ${my + 2} ${mx + mw} ${my - 3}Q${mx + mw - 1} ${my + 13} ${mx} ${my + 13}Q${mx - mw + 1} ${my + 13} ${mx - mw} ${my - 3}Z`;
      shape(d, '#8a2f3a', { line: 0, shade: 0, rim: 0 });
      ctx.save(); ctx.clip(path(d)); oval('#f0837d', mx, my + 13, mw * 0.68, 6.5); ctx.restore();
      stroke(d, mouthInk, 2.2);
    } else if (mood === 'blep') {
      stroke(`M${mx - 8.5} ${my - 1}Q${mx - 4} ${my + 4.5} ${mx} ${my}Q${mx + 4} ${my + 4.5} ${mx + 8.5} ${my - 1}`, mouthInk, 2.4);
      shape(`M${mx} ${my + 2}H${mx + 9}V${my + 8.5}Q${mx + 4.5} ${my + 14.5} ${mx} ${my + 8.5}Z`, '#f0837d', { line: 1.8, ink: mouthInk, shade: 0, rim: 1 });
    } else if (mood === 'sad') {
      stroke(`M${mx - 6.5} ${my + 4}Q${mx} ${my - 3.5} ${mx + 6.5} ${my + 4}`, mouthInk, 2.5);
    } else if (mood === 'smug' || face.mouthShape === 'smirk' || face.mouthShape === 'crooked') {
      stroke(`M${mx - mw + 2} ${my + 1}Q${mx + 2} ${my + 5.5} ${mx + mw} ${my - 3.5}`, mouthInk, 2.5);
    } else if (face.mouthShape === 'pout' || face.mouthShape === 'bow') {
      stroke(`M${mx - 5.5} ${my}Q${mx - 2.5} ${my + 3.5} ${mx} ${my}Q${mx + 2.5} ${my + 3.5} ${mx + 5.5} ${my}`, mouthInk, 2.4);
    } else {
      stroke(`M${mx - mw} ${my - 1.5}Q${mx} ${my + 7} ${mx + mw} ${my - 1.5}`, mouthInk, 2.5);
      if (face.mouthShape === 'full') stroke(`M${mx - 3.5} ${my + 7}H${mx + 3.5}`, lip, 2.3);
    }

    if (face.age > 0.55) {
      for (const s of [-1, 1]) stroke(`M${mx + s * 16} ${my - 8}Q${mx + s * 19} ${my - 2.5} ${mx + s * 17} ${my + 3}`, rgba(dark(skin, 0.34), 0.7), 1.7);
    }

    if (hair.eyewear !== 'none') {
      const frame = hair.eyewearColor;
      for (const s of [-1, 1]) {
        const x = fx + s * gap;
        const lens = hair.eyewear === 'square_tortoise' || hair.eyewear === 'browline'
          ? `M${x - 15} ${ey - 14}H${x + 15}Q${x + 17} ${ey + 14} ${x} ${ey + 15}Q${x - 17} ${ey + 14} ${x - 15} ${ey - 14}Z`
          : hair.eyewear === 'half_moon'
          ? `M${x - 15} ${ey + 1}H${x + 15}Q${x + 12} ${ey + 17} ${x} ${ey + 17}Q${x - 12} ${ey + 17} ${x - 15} ${ey + 1}Z`
          : hair.eyewear === 'cat_eye'
          ? `M${x - s * 13} ${ey - 10}Q${x} ${ey - 17} ${x + s * 20} ${ey - 18}Q${x + s * 18} ${ey + 13} ${x} ${ey + 15}Q${x - s * 16} ${ey + 12} ${x - s * 13} ${ey - 10}Z`
          : ellipse(x, ey, 16, hair.eyewear === 'oval' ? 13 : 16);
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fill(path(lens));
        stroke(lens, frame, 2.5);
        stroke(`M${x - 7} ${ey - 8}l6 -3.5`, 'rgba(255,255,255,0.6)', 2.2);
      }
      stroke(`M${fx - gap + 15} ${ey - 3}Q${fx} ${ey - 8} ${fx + gap - 15} ${ey - 3}`, frame, 2.3);
    }
  }

  function paintBeard(kind: string, mx: number, my: number) {
    const c = tint(hair.beardColor ?? hair.color, '#d9d3d6', hair.gray * 0.8);
    const stache = `M${mx} ${my - 6}C${mx - 6.5} ${my - 12.5} ${mx - 19} ${my - 8} ${mx - 21} ${my + 1}Q${mx - 8} ${my + 3} ${mx} ${my - 2}Q${mx + 8} ${my + 3} ${mx + 21} ${my + 1}C${mx + 19} ${my - 8} ${mx + 6.5} ${my - 12.5} ${mx} ${my - 6}Z`;
    if (kind === 'stubble') {
      ctx.save(); ctx.globalAlpha *= 0.24; ctx.fillStyle = c; ctx.fill(path(`M${-R} ${my - 11}Q${mx} ${my - 16} ${R} ${my - 11}V${Q + 4}H${-R}Z`)); ctx.restore();
      return;
    }
    if (['full_beard', 'mutton_chops', 'chinstrap', 'sideburns'].includes(kind)) {
      const high = kind === 'chinstrap' ? my + 11 : kind === 'full_beard' ? my - 7 : my + 54;
      shape(`M${-R - 2} 2Q${-R * 0.82} ${my - 6} ${mx - 22} ${high}Q${mx} ${high - (kind === 'full_beard' ? 5 : -3)} ${mx + 22} ${high}Q${R * 0.82} ${my - 6} ${R + 2} 2V${Q + 6}H${-R - 2}Z`, c, {
        line: 1.8, shade: 4, rim: 2,
      });
    }
    if (['goatee', 'van_dyke', 'soul_patch', 'horseshoe'].includes(kind)) {
      shape(ellipse(mx, my + 15, kind === 'soul_patch' ? 4.5 : 12, kind === 'soul_patch' ? 4.5 : 9.5), c, { line: 1.8, shade: 2.5, rim: 1.5 });
    }
    if (['full_beard', 'mustache', 'van_dyke', 'horseshoe', 'mutton_chops'].includes(kind)) {
      shape(stache, c, { line: 1.8, shade: 2.5, rim: 1.5 });
    }
  }

  function paintHair() {
    const c = gray;
    const bald = hair.crownStyle === 'bare';
    // Hug the skull naturally without protruding C-shaped earpads on the sides.
    const cap = (front: string) => `M${-R - 2} -2C${-R - 3.5} ${-Q * 0.78} ${-R * 0.6} ${-Q - 9} 0 ${-Q - 9}C${R * 0.6} ${-Q - 9} ${R + 3.5} ${-Q * 0.78} ${R + 2} -2${front}Z`;
    const x = turn * 11;
    const coiled = hair.crownStyle === 'coils';

    if (!bald) {
      if (hair.crownStyle === 'high_bun') {
        const wob = still ? 0 : Math.sin(t * 4) * 1.5;
        shape(ellipse(-4 + wob, -Q - 23, 25, 21), c, { line: 2.0, shade: 4.5, rim: 2.8 });
        stroke(`M${-15 + wob} ${-Q - 28}Q${-4 + wob} ${-Q - 39} ${9 + wob} ${-Q - 29}M${-12 + wob} ${-Q - 18}Q${-2 + wob} ${-Q - 26} ${11 + wob} ${-Q - 19}`, hairDark, 2.0);
        stroke(`M${-4 + wob} ${-Q - 37}Q${10 + wob} ${-Q - 35} ${16 + wob} ${-Q - 24}`, rgba(pale(c, 0.6), 0.55), 3.2);
      }

      if (back) {
        shape(`M${-R - 3} 6C${-R - 4.5} ${-Q * 0.76} ${-R * 0.6} ${-Q - 9} 0 ${-Q - 9}C${R * 0.6} ${-Q - 9} ${R + 4.5} ${-Q * 0.76} ${R + 3} 6Q${R * 0.88} ${Q * 0.72} 0 ${Q * 0.82}Q${-R * 0.88} ${Q * 0.72} ${-R - 3} 6Z`, c, {
          line: 2.0, shade: 5, rim: 3,
        });
      } else if (coiled) {
        shape(scallopedCloud(0, -Q * 0.72, R * 0.86, Q * 0.38, 12, 11), c, { line: 2.0, shade: 4.5, rim: 2.6 });
      } else {
        const crop = hair.crownStyle === 'short_crop';
        const fronts: Record<string, string> = {
          side_bangs: `L${R - 4} ${-Q * 0.14}Q${R * 0.7} ${-Q * 0.5} ${x + R * 0.32} ${-Q * 0.62}Q${x + 2} ${-Q * 0.04} ${-R * 0.7} ${-Q * 0.14}Q${-R * 0.88} ${-Q * 0.06} ${-R + 3} ${Q * 0.08}`,
          curtain: `L${R - 4} ${Q * 0.06}Q${R * 0.72} ${-Q * 0.32} ${x + 4} ${-Q * 0.74}Q${-R * 0.64} ${-Q * 0.32} ${-R + 4} ${Q * 0.06}`,
          swept: `L${R - 3} ${-Q * 0.16}Q${R * 0.3} ${-Q * 0.32} ${-R * 0.18 + x} ${-Q * 0.4}Q${-R * 0.68} ${-Q * 0.44} ${-R + 3} ${-Q * 0.1}`,
          parted: `L${R - 4} ${-Q * 0.08}Q${R * 0.8} ${-Q * 0.46} ${x + R * 0.2} ${-Q * 0.76}Q${-R * 0.48} ${-Q * 0.42} ${-R + 4} ${-Q * 0.08}`,
          curls: `L${R - 4} ${-Q * 0.08}Q${R * 0.68} ${-Q * 0.54} 0 ${-Q * 0.55}Q${-R * 0.68} ${-Q * 0.54} ${-R + 4} ${-Q * 0.08}`,
          none: `L${R - 2} ${-Q * 0.24}Q${R * 0.74} ${-Q * 0.68} 0 ${-Q * 0.72}Q${-R * 0.74} ${-Q * 0.68} ${-R + 2} ${-Q * 0.24}`,
          receding: `L${R - 1} ${-Q * 0.22}Q${R * 0.78} ${-Q * 0.84} ${R * 0.28} ${-Q * 0.92}Q0 ${-Q * 0.68} ${-R * 0.28} ${-Q * 0.92}Q${-R * 0.78} ${-Q * 0.84} ${-R + 1} ${-Q * 0.22}`,
        };
        ctx.save();
        if (crop) { ctx.translate(0, 2); ctx.scale(0.99, 0.98); }
        shape(cap(fronts[hair.frontStyle] ?? fronts.none), c, {
          line: 2.0, shade: 5, rim: 3, grad: [-R * 0.7, -Q * 0.1, R * 0.7, -Q],
        });
        ctx.restore();
        if (hair.frontStyle === 'side_bangs') {
          stroke(`M${x + R * 0.28} ${-Q * 0.68}Q${x - 6} ${-Q * 0.3} ${-R * 0.48} ${-Q * 0.22}`, rgba(hairDark, 0.72), 2.0);
        }
        // Soft warm luster ribbon along the crown.
        stroke(`M${R * 0.12} ${-Q * 0.9}Q${R * 0.56} ${-Q * 0.82} ${R * 0.78} ${-Q * 0.48}`, rgba(pale(c, 0.6), 0.52), 4.4);
      }

      if (hair.frontStyle === 'curls' && !back) {
        shape(scallopedCloud(x * 0.55, -Q * 0.6, R * 0.6, 5, 6, 9, Math.PI, 0), c, {
          line: 1.8, shade: 3, rim: 2,
        });
      }
    } else if (hair.frontStyle === 'receding' && !back) {
      // Subtle sculpted temple tufts tucked inside the hairline (never protruding like headphones).
      for (const s of [-1, 1]) {
        shape(
          `M${s * (R - 1)} ${-Q * 0.1}Q${s * (R + 1)} ${-Q * 0.42} ${s * R * 0.84} ${-Q * 0.54}Q${s * R * 0.88} ${-Q * 0.22} ${s * (R - 5)} ${-Q * 0.08}Z`,
          c,
          { line: 1.5, shade: 2, rim: 1.2 },
        );
      }
    }

    if (!back) for (const s of [-1, 1]) {
      const sx = s * (R - 2);
      if (hair.sideStyle === 'wisps') {
        // Tapered face-framing locks curving gently inward toward the cheekbone, not side earpads.
        shape(
          `M${sx - s * 2} -14Q${sx + s * 2} 8 ${sx - s * 9} ${Q * 0.62}Q${sx - s * 11} 12 ${sx - s * 9} -14Z`,
          c,
          { line: 1.7, shade: 2.5, rim: 1.5 },
        );
      }
      if (hair.sideStyle === 'waves') {
        shape(
          `M${sx - s * 4} -16C${sx + s * 7} -4 ${sx + s * 1} 16 ${sx + s * 6} ${Q * 0.56}C${sx + s * 5} ${Q * 0.96} ${sx - s * 13} ${Q * 0.88} ${sx - s * 11} ${Q * 0.46}Q${sx - s * 11} 8 ${sx - s * 4} -16Z`,
          c,
          { line: 1.8, shade: 3, rim: 1.8 },
        );
      }
      if (hair.sideStyle === 'braids') {
        for (let i = 0; i < 5; i++) {
          shape(ellipse(sx + s * 3, Q * 0.4 + i * 14, 8.8 - i * 0.6, 8.2), c, { line: 1.7, shade: 2.5, rim: 1.5 });
        }
        shape(ellipse(sx + s * 3, Q * 0.4 + 68, 5.2, 4.4), hair.coveringColor, { line: 1.5, shade: 0, rim: 1 });
      }
      if (hair.sideStyle === 'locs' || hair.sideStyle === 'twists') {
        for (const o of [0, 9.5]) {
          shape(
            taperedLimb(sx - s * o * 0.55, -4, sx + s * (6 - o * 0.9), Q * 0.5, sx + s * (2 - o * 0.9), Q * 1.02 - o, 4.8, 3.8),
            c,
            { line: 1.6, shade: 2, rim: 1.4 },
          );
        }
      }
      if (hair.earrings && hair.earrings !== 'none') {
        const y = 22;
        if (hair.earrings === 'hoop') stroke(ellipse(s * R * 0.96, y + 3.5, 5.2), '#ffcf6b', 2.4);
        else oval('#ffcf6b', s * R * 0.96, y, 3.5, 3.5, 0, 1.4, inkOf('#ffcf6b'));
      }
      if (hair.hearingAid === (s < 0 ? 'left' : 'right') || hair.hearingAid === 'both') {
        shape(taperedLimb(s * R * 1.03, -4, s * R * 1.12, 3, s * R * 1.04, 11, 2.8, 2.4), '#6fb1b5', { line: 1.4, shade: 1, rim: 1 });
      }
    }

    if (hair.clip === 'star') shape(`M${R * 0.56} ${-Q * 0.72}l3.5 7 8 1 -5.5 5.5 1.8 8 -7.8 -3.6 -7 3.6 1 -8 -5.5 -5.5 8 -1Z`, '#ffd257', { line: 1.6, shade: 0, rim: 1.2 });
    if (hair.clip === 'leaf') shape(`M${R * 0.4} ${-Q * 0.5}Q${R * 0.5} ${-Q * 0.92} ${R * 0.84} ${-Q * 0.72}Q${R * 0.78} ${-Q * 0.4} ${R * 0.4} ${-Q * 0.5}Z`, '#79b164', { line: 1.6, shade: 1.5, rim: 1 });

    const cc = hair.coveringColor;
    if (hat === 'ribbon') {
      const rx = hair.crownStyle === 'high_bun' ? 0 : R * 0.4, ry = hair.crownStyle === 'high_bun' ? -Q - 7 : -Q * 0.9;
      ctx.save(); ctx.translate(rx, ry); ctx.rotate(rx ? 0.3 : -0.06);
      for (const s of [-1, 1]) shape(`M0 0C${s * 9} -18 ${s * 31} -18 ${s * 28} 0C${s * 31} 15 ${s * 11} 13 0 0Z`, cc, { line: 1.9, shade: 3, rim: 2 });
      shape(ellipse(0, 0, 7.2, 7.2), tint(cc, '#ffffff', 0.14), { line: 1.9, shade: 1, rim: 1.4 });
      ctx.restore();
    }
    if (hat === 'beanie') {
      shape(`M${-R - 5} ${-Q * 0.48}C${-R - 4} ${-Q * 1.6} ${R + 4} ${-Q * 1.6} ${R + 5} ${-Q * 0.48}Z`, cc, { line: 2.0, shade: 4.5, rim: 2.6 });
      shape(`M${-R - 4} ${-Q * 0.74}Q0 ${-Q * 0.98} ${R + 4} ${-Q * 0.74}L${R + 5} ${-Q * 0.4}Q0 ${-Q * 0.66} ${-R - 5} ${-Q * 0.4}Z`, tint(cc, '#fff1d1', 0.25), { line: 1.8, shade: 2.5, rim: 1.8 });
      shape(ellipse(0, -Q * 1.38, 12), '#fff1d1', { line: 1.8, shade: 2.5, rim: 1.8 });
    }
    if (hat === 'headscarf') {
      shape(`M${-R - 5} 2C${-R - 7} ${-Q * 1.36} ${R + 7} ${-Q * 1.36} ${R + 5} 2Q${R * 0.68} ${-Q * 0.54} 0 ${-Q * 0.56}Q${-R * 0.68} ${-Q * 0.54} ${-R - 5} 2Z`, cc, { line: 2.0, shade: 4.5, rim: 2.4 });
      for (const [px, py] of [[-30, -0.75], [-7, -0.94], [18, -0.8], [38, -0.55]]) oval(pale(cc, 0.8), px, Q * py, 3.2);
    }
    if (hat === 'sun_hat') {
      shape(ellipse(0, -Q * 0.64, R * 1.44, 16), tint(cc, '#000000', 0.06), { line: 2.0, shade: 4, rim: 2.5 });
      shape(`M${-R * 0.8} ${-Q * 0.6}C${-R * 0.78} ${-Q * 1.56} ${R * 0.78} ${-Q * 1.56} ${R * 0.8} ${-Q * 0.6}Q0 ${-Q * 0.4} ${-R * 0.8} ${-Q * 0.6}Z`, cc, { line: 2.0, shade: 4.5, rim: 2.6 });
      stroke(`M${-R * 0.78} ${-Q * 0.72}Q0 ${-Q * 0.5} ${R * 0.78} ${-Q * 0.72}`, '#c9574a', 7.5);
    }
  }
}

let pad: HTMLCanvasElement | null = null;
function scratch(w: number, h: number) {
  if (!pad) { pad = document.createElement('canvas'); pad.width = w * 2; pad.height = h * 2; }
  return pad;
}

/** Fast asleep on the rug, wrapped up like a burrito. */
function paintNapper(ctx: CanvasRenderingContext2D, a: AppearanceRecipe, t: number, still: boolean, lightKey: LightKey = 'dusk') {
  const { shape, oval, stroke } = toy(ctx, { lightKey });
  const b = still ? 0 : Math.sin(t * 1.7);
  ctx.save();
  ctx.translate(120, 304);
  ctx.save(); ctx.globalAlpha *= 0.4; oval('#1f1226', 8, -2, 114, 14); ctx.restore();
  shape('M-110 -42Q-114 -64 -82 -64H-36Q-14 -64 -16 -38Q-14 -12 -40 -11H-84Q-110 -12 -110 -42Z', '#fff1d1', { line: 2.0, shade: 4, rim: 2.5 });
  ctx.save();
  ctx.translate(-56, -40 + b); ctx.rotate(-0.32); ctx.scale(0.72, 0.72);
  ctx.translate(-120, -304 + 38 + 72 + 40);
  paintVillager(ctx, a, { act: 'doze', mood: 'sleepy', still: true, shadow: false, headOnly: true, lightKey });
  ctx.restore();
  const h = 58 + b * 4;
  const quilt = `M-22 -4C-34 -${h * 0.8} 4 -${h} 46 -${h - 4}C96 -${h - 9} 122 -34 116 -3Q46 9 -22 -4Z`;
  shape(quilt, '#c65a4f', { line: 2.1, shade: 5, rim: 2.6 });
  ctx.save(); ctx.clip(new Path2D(quilt));
  const quiltColors = ['#e9b46a', '#4f8278', '#efe0bd', '#8c6da0'];
  for (let i = 0; i < 14; i++) {
    const x = -20 + (i % 7) * 21, y = -52 + Math.floor(i / 7) * 27;
    ctx.fillStyle = quiltColors[(i * 3) % 4];
    ctx.globalAlpha = 0.82;
    ctx.fillRect(x + (i > 6 ? 8 : 0), y, 14, 18);
  }
  ctx.restore();
  stroke(quilt, inkOf('#c65a4f'), 2.1);
  ctx.restore();
}

/** A bright bust for buttons and pickers. */
export function paintBust(ctx: CanvasRenderingContext2D, a: AppearanceRecipe, mood: Mood = 'calm') {
  const { width, height } = ctx.canvas;
  ctx.save();
  const s = height / 178;
  ctx.translate(width / 2 - 120 * s, height - (304 - 58) * s + 4);
  ctx.scale(s, s);
  paintVillager(ctx, a, { act: 'idle', mood, still: true, shadow: false });
  ctx.restore();
}

/** Keeps the paper grain of the room on the people in it. */
export function grainOver(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  tools(ctx).grain(`M0 0H${w}V${h}H0Z`, 0.07);
  ctx.restore();
}
