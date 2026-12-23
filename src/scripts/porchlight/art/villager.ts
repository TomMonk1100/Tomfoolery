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
}

const INK = '#3d2630';
const TAU = Math.PI * 2;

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

export function skinOf({ skinDepth, undertone }: { skinDepth: number; undertone: string }): string {
  let best = SKIN_SWATCHES[0], least = Infinity;
  for (const s of SKIN_SWATCHES) {
    const d = Math.abs(s.depth - skinDepth) + (s.undertone === undertone ? 0 : 0.06);
    if (d < least) { least = d; best = s; }
  }
  return best.hex;
}

/** A small set of drawing moves shared by the people and the cat. */
export function toy(ctx: CanvasRenderingContext2D) {
  const path = (d: string) => new Path2D(d);
  /** Fill, a cool edge away from the window, a warm edge toward it, one confident outline. */
  function shape(d: string | Path2D, color: string, { line = 3.4, shade = 7, rim = 3.4, ink = INK } = {}) {
    const p = typeof d === 'string' ? path(d) : d;
    ctx.fillStyle = color;
    ctx.fill(p);
    ctx.save();
    ctx.clip(p);
    ctx.lineJoin = ctx.lineCap = 'round';
    if (shade) {
      ctx.save();
      ctx.translate(shade, -shade * 0.7);
      ctx.lineWidth = shade * 2.2;
      ctx.globalAlpha *= 0.34;
      ctx.strokeStyle = dark(color, 0.75);
      ctx.stroke(p);
      ctx.restore();
    }
    if (rim) {
      ctx.save();
      ctx.translate(-rim, rim * 0.8);
      ctx.lineWidth = rim * 2.2;
      ctx.globalAlpha *= 0.5;
      ctx.strokeStyle = pale(color, 0.8);
      ctx.stroke(p);
      ctx.restore();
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
  function oval(color: string, x: number, y: number, rx: number, ry = rx, angle = 0, line = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, angle, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
    if (line) {
      ctx.lineWidth = line;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
  }
  function stroke(d: string, color: string, width: number) {
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(path(d));
  }
  /** A soft tube with a round end: arms, legs, tails, braids. */
  function tube(d: string, color: string, width: number, line = 3.2) {
    stroke(d, INK, width + line * 2);
    stroke(d, color, width);
    ctx.save();
    ctx.globalAlpha *= 0.3;
    ctx.translate(width * 0.2, -width * 0.12);
    stroke(d, pale(color, 0.7), width * 0.34);
    ctx.restore();
  }
  return { path, shape, oval, stroke, tube };
}

export const ellipse = (x: number, y: number, rx: number, ry = rx) =>
  `M${x - rx} ${y}A${rx} ${ry} 0 1 1 ${x + rx} ${y}A${rx} ${ry} 0 1 1 ${x - rx} ${y}Z`;

/** A cloud of bumps around an oval, for curls and coils. */
function puffs(x: number, y: number, rx: number, ry: number, n: number, r: number, from = 0, to = TAU) {
  const p = new Path2D(ellipse(x, y, rx, ry));
  for (let i = 0; i <= n; i++) {
    const a = from + ((to - from) * i) / n;
    p.addPath(new Path2D(ellipse(x + Math.cos(a) * rx, y + Math.sin(a) * ry, r)));
  }
  return p;
}
/** Outlines a cloud of bumps as one silhouette. */
function cloud(ctx: CanvasRenderingContext2D, p: Path2D, color: string) {
  ctx.lineWidth = 6.8;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.stroke(p);
  ctx.fillStyle = color;
  ctx.fill(p, 'nonzero');
}

function pattern(ctx: CanvasRenderingContext2D, kind: WardrobeRecipe['fabric'], color: string, accent: string) {
  if (!kind || kind === 'plain') return;
  ctx.fillStyle = ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.globalAlpha *= 0.75;
  for (let y = -190; y < 10; y += kind === 'dots' ? 15 : 14) {
    for (let x = -84; x < 84; x += 14) {
      const o = ((y / 14) & 1) * 7;
      if (kind === 'dots') { ctx.beginPath(); ctx.arc(x + o, y, 3, 0, TAU); ctx.fill(); }
      else if (kind === 'gingham') { ctx.globalAlpha = 0.35; ctx.fillRect(x, y, 7, 14); ctx.fillRect(x, y, 14, 7); }
      else if (kind === 'pinstripe') { ctx.globalAlpha = 0.6; ctx.fillRect(x, y, 2.4, 15); }
      else if (kind === 'herringbone') { ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 7, y + 7); ctx.lineTo(x + 14, y); ctx.stroke(); }
      else if (kind === 'diamonds') { ctx.beginPath(); ctx.moveTo(x + o, y - 5); ctx.lineTo(x + o + 4, y); ctx.lineTo(x + o, y + 5); ctx.lineTo(x + o - 4, y); ctx.fill(); }
      else {
        for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) { ctx.beginPath(); ctx.arc(x + o + dx, y + dy, 2.2, 0, TAU); ctx.fill(); }
        ctx.save(); ctx.fillStyle = pale(color, 0.8); ctx.beginPath(); ctx.arc(x + o, y, 1.8, 0, TAU); ctx.fill(); ctx.restore();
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
    bob: s(t * 2.2) * 1.3, squash: s(t * 2.2) * 0.012, tilt: 0, headTilt: s(t * 0.9) * 0.03, headDy: s(t * 2.2 - 0.6) * 1.4,
    left: [-47, hip - 6 + s(t * 2.2) * 2], right: [47, hip - 6 + s(t * 2.2) * 2], feet: [0, 0, 0, 0],
  };
  switch (act) {
    case 'walk': {
      const p = t * 10;
      return {
        ...rest, bob: -Math.abs(s(p)) * 6, tilt: s(p) * 0.045, headTilt: s(p) * -0.04,
        left: [-44 + s(p) * 9, hip - 10 - Math.abs(s(p)) * 7], right: [44 + s(p) * 9, hip - 10 - Math.abs(s(p)) * 7],
        feet: [s(p) * 9, -Math.max(0, s(p)) * 9, -s(p) * 9, -Math.max(0, -s(p)) * 9],
      };
    }
    case 'eat': {
      const chew = s(t * 15);
      return { ...rest, bob: Math.abs(s(t * 7)) * -2, headTilt: s(t * 3.4) * 0.05, left: [-15, neck + 9], right: [15, neck + 9], mouth: 0.5 + chew * 0.5, mood: 'chewing' };
    }
    case 'dance': {
      const p = t * 6.6, side = s(p);
      return {
        ...rest, bob: -Math.abs(s(p)) * 12, squash: Math.abs(s(p)) * 0.05 - 0.02, tilt: side * 0.13, headTilt: -side * 0.16, mood: 'happy',
        left: [side > 0 ? -78 : -52, side > 0 ? neck - 44 : mid], right: [side > 0 ? 52 : 78, side > 0 ? mid : neck - 44],
        feet: [-side * 5, side > 0 ? -12 : 0, -side * 5, side > 0 ? 0 : -12],
      };
    }
    case 'cheer': {
      const p = Math.abs(s(t * 6));
      return { ...rest, bob: -p * 24, squash: (p - 0.4) * 0.07, left: [-78, neck - 52 - p * 8], right: [78, neck - 52 - p * 8], feet: [-3, 0, 3, 0], mood: 'happy' };
    }
    case 'show':
      return { ...rest, bob: -Math.max(0, s(Math.min(t * 5, Math.PI))) * 14, left: [-58, neck - 104], right: [58, neck - 104], mood: 'sparkle' };
    case 'wave':
      return { ...rest, headTilt: -0.08, right: [82 + s(t * 10) * 8, neck - 40], mood: 'happy' };
    case 'bake': {
      const p = s(t * 6);
      return { ...rest, bob: p * 3, tilt: 0.02, left: [-20 + p * 5, hip - 20 + p * 5], right: [20 + p * 5, hip - 20 - p * 5], headTilt: 0.06 };
    }
    case 'pet':
      return { ...rest, tilt: 0.09, headTilt: 0.08, right: [66 + s(t * 7) * 8, hip - 30], mood: 'love' };
    case 'read':
      return { ...rest, left: [-20, mid - 4], right: [20, mid - 4], headTilt: 0.05, headDy: 3 + s(t * 1.3) };
    case 'think':
      return { ...rest, headTilt: 0.13, right: [22, neck + 5], left: [-16, mid + 4] };
    case 'water':
      return { ...rest, tilt: 0.05 + s(t * 2) * 0.02, right: [56, mid - 6], left: [22, mid], mood: 'happy' };
    case 'yawn': {
      const open = still ? 1 : Math.max(0, Math.sin(Math.min(t * 1.5, Math.PI)));
      return { ...rest, bob: -open * 5, squash: open * 0.05, left: [-52 - open * 28, mid - open * 84], right: [52 + open * 28, mid - open * 84], mouth: open, mood: 'sleepy' };
    }
    case 'spin':
      return { ...rest, bob: -Math.abs(s(t * 8)) * 8, left: [-60, mid], right: [60, mid], mood: 'happy' };
    case 'doze':
      return { ...rest, headTilt: 0.2 + s(t * 1.4) * 0.05, headDy: 5 + s(t * 1.4) * 2, left: [-34, hip - 10], right: [34, hip - 10], mood: 'sleepy' };
    case 'sit':
      return { ...rest, left: [-34, hip - 8], right: [34, hip - 8] };
    default:
      return rest;
  }
}

export function paintProp(ctx: CanvasRenderingContext2D, prop: Prop, t = 0, bites = 0) {
  const { shape, oval, stroke } = toy(ctx);
  ctx.save();
  switch (prop) {
    case 'toast':
      shape('M-21 -13C-29 -28 -10 -32 0 -29C10 -32 29 -28 21 -13V15Q21 20 16 20H-16Q-21 20 -21 15Z', '#c57b3c');
      shape('M-15 -12C-20 -22 -8 -25 0 -23C8 -25 20 -22 15 -12V13H-15Z', '#f6cf86', { line: 0, shade: 4 });
      shape('M-6 -8H8L6 4H-8Z', '#ffe978', { line: 1.6, shade: 2, rim: 1 });
      ctx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < bites; i++) oval('#000', 18 - i * 13, -25 + (i % 2) * 5, 11);
      break;
    case 'stew':
      shape('M-27 -4H27Q25 22 0 22Q-25 22 -27 -4Z', '#5f80ad');
      shape(ellipse(0, -5, 27, 8), '#c8663b', { shade: 0 });
      oval('#f2b64c', -9, -6, 5, 3); oval('#7ca45a', 6, -4, 4, 2.6); oval('#f6e2b5', 13, -7, 4, 2.4);
      for (const x of [-9, 7]) stroke(`M${x} -18Q${x + 6 * Math.sin(t * 3)} -27 ${x} -35`, '#fff4dcaa', 4);
      break;
    case 'mug':
      stroke('M13 -4Q28 -4 25 8Q22 14 13 12', INK, 9); stroke('M13 -4Q28 -4 25 8Q22 14 13 12', '#4a6fa0', 4);
      shape('M-15 -13H15V15Q14 19 0 19Q-14 19 -15 15Z', '#4a6fa0');
      stroke(`M0 -20Q${5 * Math.sin(t * 3)} -28 0 -36`, '#fff4dc99', 4);
      break;
    case 'book':
      shape('M-32 -17Q-15 -24 0 -15Q15 -24 32 -17V17Q15 10 0 19Q-15 10 -32 17Z', '#a8453c');
      shape('M-27 -17Q-13 -22 0 -13Q13 -22 27 -17V11Q13 5 0 14Q-13 5 -27 11Z', '#fff1d1', { line: 1.8, shade: 3 });
      stroke('M0 -13V13M-21 -9Q-13 -12 -6 -8M-21 -2Q-13 -5 -6 -1M21 -9Q13 -12 6 -8M21 -2Q13 -5 6 -1', '#8d6a63', 1.8);
      break;
    case 'loaf':
      shape('M-37 9C-39 -15 -20 -25 0 -25C20 -25 39 -15 37 9C36 19 -36 19 -37 9Z', '#cf8440');
      stroke('M-16 -15L-8 1M0 -18L6 0M15 -14L21 1', '#ffe0a0', 5);
      break;
    case 'coin':
      shape(ellipse(0, 0, 16 * Math.max(0.25, Math.abs(Math.cos(t * 5))), 16), '#ffc83d');
      break;
    case 'present':
      shape('M-22 -13H22V20H-22Z', '#e4706a'); shape('M-26 -20H26V-9H-26Z', '#ee8a7d');
      shape('M-5 -20H5V20H-5Z', '#ffe08a', { line: 2 }); shape('M0 -20C-20 -40 -24 -22 0 -20C20 -40 24 -22 0 -20Z', '#ffe08a', { line: 2.4 });
      break;
    case 'can':
      stroke('M16 0L38 -16', INK, 12); stroke('M16 0L38 -16', '#6f9db4', 6);
      stroke('M-14 -8Q-34 2 -14 14', INK, 9); stroke('M-14 -8Q-34 2 -14 14', '#6f9db4', 4);
      shape('M-17 -14H17V17H-17Z', '#6f9db4');
      for (let i = 0; i < 4; i++) { const f = (t * 1.7 + i / 4) % 1; oval('#9ed7ee', 40 + f * 12, -14 + f * f * 60, 3.4, 5); }
      break;
    case 'needle':
      stroke('M-18 14L20 -16', '#e8e6ea', 3.4); stroke(`M20 -16Q44 ${-10 + 8 * Math.sin(t * 4)} 26 18`, '#e2645a', 2.6);
      break;
    case 'shirt':
      shape('M-13 -22L-34 -10L-27 5L-18 1V24H18V1L27 5L34 -10L13 -22Q0 -13 -13 -22Z', '#e98b6d');
      break;
    case 'phone':
      shape('M-10 -17H10Q13 -17 13 -14V14Q13 17 10 17H-10Q-13 17 -13 14V-14Q-13 -17 -10 -17Z', '#3c3548'); oval('#8fd0e6', 0, -1, 8, 11);
      break;
  }
  ctx.restore();
}

const FEATURE_TURN = 17;

export function paintVillager(ctx: CanvasRenderingContext2D, a: AppearanceRecipe, pose: VillagerPose = {}) {
  const { shape, oval, stroke, tube, path } = toy(ctx);
  const act = pose.act ?? 'idle';
  const still = pose.still ?? false;
  const t = pose.t ?? 0;
  const seated = act === 'sit' || act === 'doze' || act === 'read';
  let facing = pose.facing ?? 'front';
  if (act === 'spin' && !still) facing = (['front', 'right', 'back', 'left'] as const)[Math.floor(t * 8) % 4];
  const back = facing === 'back';
  const mirrored = facing === 'left';
  const turn = facing === 'front' || back ? 0 : 1;

  const { build, face, hair, wardrobe: w } = a;
  const skin = skinOf(face);
  const blush = tint(skin, '#ff5d55', 0.42);
  const wide = 0.94 + (build.width - 0.45) * 0.34 + build.belly * 0.14;
  const tall = build.height - 0.5;
  const leg = seated ? 20 : 34 + tall * 26 + (build.limbLength - 0.5) * 10;
  const torso = 70 + tall * 20;
  const hip = -leg, neck = -(leg + torso);
  const headRx = (62 + (build.headScale - 0.5) * 16) * (face.shape === 'long' || face.shape === 'oblong' ? 0.93 : face.shape === 'round' || face.shape === 'pear' ? 1.05 : 1);
  const headRy = (53 + (build.headScale - 0.5) * 12) * (face.shape === 'long' || face.shape === 'oblong' ? 1.08 : 1);

  if (act === 'nap') return paintNapper(ctx, a, t, still);

  const rig = animate(act, t, hip, neck, still);
  const mood = pose.mood && pose.mood !== 'calm' ? pose.mood : rig.mood ?? 'calm';

  ctx.save();
  ctx.translate(VILLAGER_BOX.footX, VILLAGER_BOX.footY);
  if (pose.shadow !== false) {
    const lift = Math.max(0.55, 1 + rig.bob / 60);
    ctx.save();
    ctx.globalAlpha *= 0.5 * lift;
    oval('#1f1226', -5, 1, 52 * wide * lift, 11 * lift);
    ctx.restore();
  }
  if (mirrored) ctx.scale(-1, 1);

  // Legs and shoes.
  const longBottom = ['pleated_skirt', 'flared_skirt', 'culottes'].includes(w.bottom);
  const dress = w.onePiece === 'sundress' || w.onePiece === 'wrap_dress' || w.onePiece === 'pinafore';
  const skirt = dress || ((!w.onePiece || w.onePiece === 'none') && longBottom);
  const onePiece = w.onePiece && w.onePiece !== 'none' ? w.onePiece : null;
  const bottomColor = onePiece ? w.topColor : w.bottomColor;
  const legColor = skirt ? tint(skin, '#fff3e0', w.shoes === 'lace_boots' ? 0.55 : 0) : bottomColor;
  const [flx, fly, frx, fry] = rig.feet;
  if (!pose.headOnly) for (const [side, dx, dy] of [[-1, flx, fly], [1, frx, fry]] as const) {
    const x = side * 17 * wide, fx = x + dx + turn * 4, fy = dy + rig.bob * (act === 'cheer' || act === 'dance' ? 1 : 0);
    const flare = w.bottom === 'bell_bottoms' || w.bottom === 'wide_pants' ? 5 : 0;
    if (seated) {
      tube(`M${x} ${hip + 2}L${x * 1.25} -8`, legColor, 19);
      shape(ellipse(x * 1.3, -5, 14, 13), w.shoeColor);
      oval(dark(w.shoeColor, 0.4), x * 1.3, -4, 8, 8);
      continue;
    }
    tube(`M${x} ${hip + rig.bob}L${fx} ${-10 + fy}`, legColor, 18 + flare);
    const high = w.shoes === 'lace_boots' || w.shoes === 'rain_boots';
    if (high) tube(`M${fx} ${-20 + fy}V${-8 + fy}`, w.shoeColor, 18, 2.6);
    if (back) shape(ellipse(fx, -7 + fy, 13, 8.5), w.shoeColor);
    else {
      shape(`M${fx - 12} ${-7 + fy}Q${fx - 12} ${-17 + fy} ${fx} ${-17 + fy}Q${fx + 13 + turn * 7} ${-16 + fy} ${fx + 14 + turn * 7} ${-4 + fy}Q${fx + 12} ${2 + fy} ${fx} ${2 + fy}Q${fx - 13} ${2 + fy} ${fx - 12} ${-7 + fy}Z`, w.shoeColor);
      if (w.shoes === 'lace_boots' || w.shoes === 'sneakers') stroke(`M${fx - 4} ${-12 + fy}H${fx + 5}`, pale(w.shoeColor, 0.7), 2.4);
      if (w.shoes === 'slippers') oval('#fff1d1', fx, -14 + fy, 5, 4);
    }
  }

  // Everything above the hips leans and bounces together.
  ctx.translate(0, hip + rig.bob);
  ctx.rotate(rig.tilt);
  ctx.scale(1 - rig.squash, 1 + rig.squash);
  ctx.translate(0, -hip);

  const headY = neck - headRy * 0.72 + rig.headDy;
  const inHead = (fn: () => void) => {
    ctx.save();
    ctx.translate(turn * 5, headY + headRy * 0.8);
    ctx.rotate(rig.headTilt);
    ctx.translate(0, -headRy * 0.8);
    fn();
    ctx.restore();
  };

  const gray = tint(hair.color, '#d9d3d6', hair.gray * 0.85);
  const hairDark = dark(gray, 0.3);
  const hat = hair.covering;
  const R = headRx, Q = headRy;

  const backHair = () => {
    if (hair.backStyle === 'coils_halo') cloud(ctx, puffs(0, -8, R * 0.96, Q * 0.98, 13, 19, Math.PI * 0.86, Math.PI * 2.14), hairDark);
    if (hair.backStyle === 'bob') shape(`M${-R * 0.9} -20C${-R * 1.34} 10 ${-R * 1.18} ${Q * 0.98} ${-R * 0.78} ${Q * 0.98}Q0 ${Q * 1.22} ${R * 0.78} ${Q * 0.98}C${R * 1.18} ${Q * 0.98} ${R * 1.34} 10 ${R * 0.9} -20Z`, hairDark);
    if (hair.backStyle === 'ponytail') {
      const swing = still ? 0 : Math.sin(t * 3) * 5;
      shape(`M${-R * 0.55} ${-Q * 0.62}C${-R * 1.5} ${-Q * 1.3} ${-R * 1.95 + swing} ${-Q * 0.2} ${-R * 1.35 + swing} ${Q * 0.72}C${-R * 1.3} ${Q * 0.2} ${-R * 1.05} ${-Q * 0.1} ${-R * 0.6} ${-Q * 0.1}Z`, gray);
      oval(hair.coveringColor, -R * 0.78, -Q * 0.55, 8, 9, 0, 3);
    }
    if (hair.backStyle === 'long_braids' || hair.sideStyle === 'locs' || hair.sideStyle === 'twists') {
      const strands = hair.backStyle === 'long_braids' ? [-0.86, 0.86] : [-0.98, -0.7, -0.35, 0.35, 0.7, 0.98];
      const w0 = hair.backStyle === 'long_braids' ? 17 : 12;
      const len = hair.backStyle === 'long_braids' ? Q * 1.72 : Q * 1.18;
      for (const f of strands) tube(`M${R * f * 0.9} 0Q${R * f * 1.16} ${len * 0.5} ${R * f * 1.04} ${len}`, hairDark, w0);
    }
  };

  if (!back) inHead(backHair);

  // Arms that belong behind the body when the back is turned.
  const shoulder = 25 * wide;
  const outer = w.outerwear !== 'none' && w.outerwear !== 'apron' && w.outerwear !== 'waistcoat' && w.outerwear !== 'shawl';
  const sleeve = outer ? w.outerwearColor : w.top === 'overalls' ? w.accentColor ?? '#f3dfb7' : w.topColor;
  const short = !outer && (w.top === 'polo' || w.top === 'tunic' || w.top === 'blouse' || onePiece === 'sundress');
  const arm = (side: -1 | 1) => {
    const [hx, hy] = side < 0 ? rig.left : rig.right;
    const sx = side * shoulder, sy = neck + 15;
    const x = hx * (Math.abs(hx) > 40 ? wide : 1) + turn * 4;
    const cxm = (sx + x) / 2 + side * (hy < sy ? 9 : 11), cym = (sy + hy) / 2 + 5;
    const d = `M${sx} ${sy}Q${cxm} ${cym} ${x} ${hy}`;
    tube(d, skin, 14.5);
    const cut = short ? 0.42 : 0.8;
    const mx = sx + (cxm - sx) * cut, my = sy + (cym - sy) * cut;
    const q = (p: number, c: number, e: number) => (1 - cut) ** 2 * p + 2 * cut * (1 - cut) * c + cut * cut * e;
    ctx.save();
    ctx.lineCap = 'butt';
    tube(`M${sx} ${sy}Q${mx} ${my} ${q(sx, cxm, x)} ${q(sy, cym, hy)}`, sleeve, outer ? 21 : 18);
    ctx.restore();
    shape(ellipse(x, hy, 10.5, 10), skin, { shade: 4, rim: 2 });
  };

  if (!pose.headOnly) paintBody();

  // Hands near the mouth go over the face. Every other arm stays clear of it.
  const over: (() => void)[] = [];
  if (!back && !pose.headOnly) for (const side of [-1, 1] as const) {
    const y = side < 0 ? rig.left[1] : rig.right[1];
    if (y > neck - 5 && y < neck + 12) over.push(() => arm(side));
    else arm(side);
  }

  const blinkClock = (t + a.presetId.length * 0.7) % 4.3;
  const blink = !still && (blinkClock < 0.13 || (blinkClock > 0.3 && blinkClock < 0.4));

  inHead(() => {
    const ear = (s: number) => shape(ellipse(s * R * 0.97, 9, 10, 12), skin, { shade: 3, rim: 2 });
    if (!back) { if (!turn) ear(-1); ear(turn ? -0.86 : 1); }
    const jaw = face.shape === 'heart' || face.shape === 'diamond' ? 0.84 : face.shape === 'square' || face.shape === 'pear' ? 1.06 : 0.97;
    const skull = `M0 ${-Q}C${R * 0.72} ${-Q} ${R * 1.03} ${-Q * 0.5} ${R} ${Q * 0.12}C${R * 0.97} ${Q * 0.72} ${R * 0.6 * jaw} ${Q} 0 ${Q}C${-R * 0.6 * jaw} ${Q} ${-R * 0.97} ${Q * 0.72} ${-R} ${Q * 0.12}C${-R * 1.03} ${-Q * 0.5} ${-R * 0.72} ${-Q} 0 ${-Q}Z`;
    shape(skull, skin, { shade: 9, rim: 4 });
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
    if (act === 'show') ctx.translate(turn * 4, neck - 136 + (still ? 0 : Math.sin(t * 4) * 2));
    else if (act === 'eat') ctx.translate(turn * 6, neck + 4);
    else if (act === 'read') ctx.translate(0, (hip + neck) / 2 - 8);
    else if (act === 'water') ctx.translate(58, (hip + neck) / 2 - 10);
    else if (act === 'bake') ctx.translate(0, hip - 26);
    else ctx.translate(rig.right[0] * wide + 4, rig.right[1] - 14);
    if (mirrored && hold !== 'can') ctx.scale(-1, 1);
    if (hold === 'toast') paintSlice(act === 'eat' ? Math.min(3, Math.floor(t / 0.8)) : 0);
    else paintProp(ctx, hold, t);
    ctx.restore();
    if (act === 'eat' || act === 'read' || act === 'show') for (const [hx, hy] of [rig.left, rig.right]) shape(ellipse(hx * (act === 'eat' ? 1.35 : act === 'show' ? 0.42 : 1.3) + turn * 4, hy + (act === 'eat' ? 3 : act === 'show' ? -12 : -2), 9.5, 9), skin, { shade: 3, rim: 2 });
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

    // The little body.
    const top = 21 * wide, belly = (33 + build.belly * 8) * wide;
    const bodyPath = `M${-top} ${neck + 4}Q0 ${neck - 6} ${top} ${neck + 4}C${belly} ${neck + 26} ${belly + 2} ${hip - 14} ${belly - 3} ${hip + 4}Q0 ${hip + 13} ${-belly + 3} ${hip + 4}C${-belly - 2} ${hip - 14} ${-belly} ${neck + 26} ${-top} ${neck + 4}Z`;
    const accent = w.accentColor ?? pale(w.topColor, 0.6);
    shape(bodyPath, w.topColor);
    ctx.save();
    ctx.clip(path(bodyPath));
    pattern(ctx, w.fabric, w.topColor, accent);
    ctx.restore();

    const waist = hip - 25;
    if (skirt) {
      const f = belly + (w.bottom === 'flared_skirt' || dress ? 17 : 11), swish = still ? 0 : rig.tilt * -60;
      const start = dress ? neck + 38 : waist;
      const d = `M${-belly + 1} ${start}Q0 ${start + 8} ${belly - 1} ${start}C${belly + 6} ${hip - 10} ${f + swish} ${hip} ${f + swish} ${hip + 13}Q0 ${hip + 23} ${-f + swish} ${hip + 13}C${-f + swish} ${hip} ${-belly - 6} ${hip - 10} ${-belly + 1} ${start}Z`;
      shape(d, bottomColor);
      ctx.save();
      ctx.clip(path(d));
      if (dress) pattern(ctx, w.fabric, w.topColor, accent);
      else for (const x of [-0.6, -0.2, 0.2, 0.6]) stroke(`M${x * belly} ${start + 8}L${x * f * 1.15 + swish} ${hip + 20}`, dark(bottomColor, 0.35), 2.6);
      ctx.restore();
    } else if (!onePiece) {
      const d = `M${-belly} ${waist + 4}Q0 ${waist + 12} ${belly} ${waist + 4}L${belly - 1} ${hip + 7}Q${belly * 0.5} ${hip + 13} 5 ${hip + 10}L0 ${hip + 3}L-5 ${hip + 10}Q${-belly * 0.5} ${hip + 13} ${-belly + 1} ${hip + 7}Z`;
      shape(d, bottomColor);
    }
    if (w.top === 'overalls' || onePiece === 'pinafore' || onePiece === 'coveralls') {
      const c = w.top === 'overalls' ? w.topColor : bottomColor;
      if (w.top === 'overalls') {
        ctx.save(); ctx.clip(path(bodyPath)); ctx.fillStyle = sleeve; ctx.fillRect(-80, neck - 10, 160, 33); ctx.restore();
      }
      if (!back) shape(`M-19 ${neck + 21}H19L22 ${waist + 8}H-22Z`, c, { line: 2.8, shade: 4 });
      stroke(`M-17 ${neck + 22}L-22 ${neck + 3}M17 ${neck + 22}L22 ${neck + 3}`, INK, 10); stroke(`M-17 ${neck + 22}L-22 ${neck + 3}M17 ${neck + 22}L22 ${neck + 3}`, c, 5);
      if (!back) { oval('#ffc85a', -16, neck + 26, 3.4, 3.4, 0, 1.6); oval('#ffc85a', 16, neck + 26, 3.4, 3.4, 0, 1.6); }
    }
    if (w.outerwear === 'apron') {
      const c = w.outerwearColor;
      if (back) stroke(`M${-belly} ${waist}H${belly}M0 ${waist}L-10 ${waist + 22}M0 ${waist}L10 ${waist + 22}`, c, 6);
      else {
        shape(`M-18 ${neck + 15}Q0 ${neck + 21} 18 ${neck + 15}L21 ${waist}Q${belly + 3} ${waist + 2} ${belly + 1} ${hip + 6}Q0 ${hip + 18} ${-belly - 1} ${hip + 6}Q${-belly - 3} ${waist + 2} -21 ${waist}Z`, c);
        stroke(`M-18 ${neck + 15}L-13 ${neck + 1}M18 ${neck + 15}L13 ${neck + 1}`, c, 5);
      }
    } else if (w.outerwear === 'shawl') {
      shape(`M${-top - 8} ${neck + 4}Q0 ${neck - 8} ${top + 8} ${neck + 4}Q${belly + 12} ${neck + 24} ${belly + 4} ${neck + 36}Q0 ${neck + 62} ${-belly - 4} ${neck + 36}Q${-belly - 12} ${neck + 24} ${-top - 8} ${neck + 4}Z`, w.outerwearColor);
    } else if (w.outerwear !== 'none') {
      const hem = w.outerwear === 'layered_coat' || w.outerwear === 'raincoat' ? hip + 14 : w.outerwear === 'waistcoat' ? waist + 6 : hip + 2;
      const flareOut = belly + 5;
      if (back) shape(`M${-top - 2} ${neck + 3}Q0 ${neck - 7} ${top + 2} ${neck + 3}C${flareOut} ${neck + 26} ${flareOut + 2} ${hem - 14} ${flareOut} ${hem}Q0 ${hem + 9} ${-flareOut} ${hem}C${-flareOut - 2} ${hem - 14} ${-flareOut} ${neck + 26} ${-top - 2} ${neck + 3}Z`, w.outerwearColor);
      else for (const side of [-1, 1]) {
        const inner = w.outerwearOpen ? 13 : 1;
        shape(`M${side * 9} ${neck}L${side * (top + 2)} ${neck + 3}C${side * flareOut} ${neck + 26} ${side * (flareOut + 2)} ${hem - 14} ${side * flareOut} ${hem}Q${side * flareOut * 0.6} ${hem + 6} ${side * inner} ${hem + 5}L${side * inner} ${neck + 30}Z`, w.outerwearColor, { shade: 5 });
      }
      if (!back && !w.outerwearOpen) for (let y = neck + 34; y < hem - 4; y += 16) oval(pale(w.outerwearColor, 0.7), 5, y, 3, 3, 0, 1.6);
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
        ctx.save(); ctx.beginPath(); ctx.rect(-20, y - 24, 40, 24); ctx.clip(); oval('#e4694a', 0, y, 8); ctx.restore();
        for (let i = 0; i < 5; i++) { const g = Math.PI * (1.12 + i * 0.19); stroke(`M${Math.cos(g) * 11} ${y + Math.sin(g) * 11}L${Math.cos(g) * 15} ${y + Math.sin(g) * 15}`, '#e4694a', 2.6); }
      } else if (w.pocketPatch === 'star') shape(`M0 ${cy - 9}L3 ${cy - 2}L10 ${cy - 1}L5 ${cy + 4}L6 ${cy + 11}L0 ${cy + 7}L-6 ${cy + 11}L-5 ${cy + 4}L-10 ${cy - 1}L-3 ${cy - 2}Z`, '#ffcf5c', { line: 2, shade: 0 });
      else if (w.pocketPatch === 'sprig') { stroke(`M0 ${cy + 8}V${cy - 7}`, '#5d8a55', 2.6); oval('#7cab68', -5, cy, 5, 3, 0.6); oval('#7cab68', 5, cy - 4, 5, 3, -0.6); }
      if (w.outerwear === 'none' && !onePiece) {
        if (w.top === 'polo' || w.top === 'blouse' || w.top === 'shirt') for (const s of [-1, 1]) shape(`M0 ${neck + 8}L${s * 17} ${neck + 1}L${s * 14} ${neck + 15}Z`, pale(front, 0.45), { line: 2.4, shade: 0 });
        if (w.top === 'hoodie') stroke(`M-7 ${neck + 10}V${neck + 24}M7 ${neck + 10}V${neck + 24}`, pale(front, 0.7), 3);
        if (w.top === 'henley') for (const y of [14, 22]) oval(pale(front, 0.7), 0, neck + y, 2.4);
        if (w.top === 'sweater') stroke(`M${-belly + 6} ${neck + 44}Q0 ${neck + 52} ${belly - 6} ${neck + 44}`, accent, 7);
      }
      const ac = w.accentColor ?? '#d9574a';
      if (w.accessory === 'scarf' || w.accessory === 'bandana') {
        if (w.accessory === 'scarf') tube(`M14 ${neck + 10}Q22 ${neck + 26} 17 ${neck + 42}`, ac, 11, 2.6);
        shape(`M${-top - 3} ${neck + 1}Q0 ${neck + 20} ${top + 3} ${neck + 1}Q${top} ${neck + 13} 0 ${neck + (w.accessory === 'bandana' ? 32 : 21)}Q${-top} ${neck + 13} ${-top - 3} ${neck + 1}Z`, ac, { line: 2.8 });
      }
      if (w.accessory === 'bow_tie') { shape(`M0 ${neck + 11}L-14 ${neck + 3}V${neck + 19}ZM0 ${neck + 11}L14 ${neck + 3}V${neck + 19}Z`, ac, { line: 2.6, shade: 0 }); oval(ac, 0, neck + 11, 4, 4, 0, 2); }
      if (w.accessory === 'pendant') { stroke(`M-14 ${neck + 5}Q0 ${neck + 32} 14 ${neck + 5}`, '#ffcf6b', 2.4); oval('#ffcf6b', 0, neck + 22, 5, 6, 0, 2); }
      if (w.accessory === 'brooch') oval('#ffcf6b', 13, neck + 20, 5, 5, 0, 2);
      if (w.accessory === 'belt') { stroke(`M${-belly + 2} ${waist + 6}Q0 ${waist + 14} ${belly - 2} ${waist + 6}`, '#6b3d2c', 6); oval('#ffcf6b', 0, waist + 10, 5, 4, 0, 2); }
      if (w.accessory === 'satchel') { stroke(`M${-top} ${neck + 5}L${belly - 4} ${hip - 14}`, '#7a4a30', 6); shape(`M${belly - 14} ${hip - 22}H${belly + 13}V${hip + 2}H${belly - 14}Z`, '#a5683d', { line: 2.8 }); }
    }
  }

  function paintFace() {
    const fx = turn * FEATURE_TURN;
    const gap = (24 + (face.eyeSpacing - 0.5) * 9) * (turn ? 0.86 : 1);
    const ey = 6, size = 0.92 + (face.eyeSize - 0.5) * 0.4;
    const brow = dark(hair.color, 0.25);

    for (const s of [-1, 1]) oval(`${blush}b8`, fx + s * (gap + 15), ey + 19, 12, 7.5);
    for (const m of face.marks) {
      if (m.kind === 'freckles') for (const s of [-1, 1]) for (const [dx, dy] of [[-6, 0], [0, 4], [6, -1]]) oval(dark(skin, 0.38), fx + s * (gap + 13) + dx, ey + 16 + dy, 1.9);
      else if (m.kind === 'mole') oval(dark(skin, 0.6), fx + (m.side === 'left' ? -1 : 1) * (gap + 6), ey + 25, 2.4);
      else if (m.kind === 'scar') stroke(`M${fx + gap + 3} ${ey - 26}l7 12`, pale(skin, 0.6), 3);
      else if (m.kind === 'vitiligo' || m.kind === 'birthmark') oval(m.kind === 'vitiligo' ? pale(skin, 0.6) : tint(skin, '#a0483e', 0.35), fx + m.x * R * 0.6, m.y * Q * 0.6, 13 * m.scale, 9 * m.scale, 0.5);
    }

    for (const s of [-1, 1]) {
      const x = fx + s * gap, tiltEye = -s * ((s < 0 ? face.eyeTiltL : face.eyeTiltR) * 0.2 + (face.eyeShape === 'upturned' ? 0.14 : face.eyeShape === 'downturned' ? -0.14 : 0));
      const squinting = mood === 'blep' && s > 0;
      const lifted = mood === 'surprised' || mood === 'sparkle' ? -7 : mood === 'smug' && s > 0 ? -6 : mood === 'sad' ? -2 : 0;
      const slant = mood === 'sad' ? s * 5 : mood === 'smug' ? -s * 3 : face.browShape === 'angled' ? -s * 3 : 0;
      const by = ey - 23 + lifted - (s < 0 ? face.browOffsetL : face.browOffsetR) * 3;
      if (hat !== 'beanie') stroke(`M${x - 9} ${by + (s < 0 ? slant : -slant) * 0.6 + 2}Q${x} ${by - (face.browShape === 'straight' || face.browShape === 'flat_full' ? 1 : 5)} ${x + 9} ${by + (s < 0 ? -slant : slant) * 0.6 + 2}`, brow, 2.4 + face.browThickness * 3.4);
      ctx.save();
      ctx.translate(x, ey);
      ctx.rotate(tiltEye);
      if (mood === 'happy' || (blink && mood !== 'surprised')) stroke(mood === 'happy' ? 'M-9 4Q0 -11 9 4' : 'M-9 2Q0 7 9 2', INK, 4.4);
      else if (mood === 'sleepy') stroke('M-9 0Q0 8 9 0', INK, 4.2);
      else if (squinting) stroke('M-9 -5L6 1L-9 7', INK, 4.2);
      else if (mood === 'love') shape('M0 10C-18 -3 -9 -15 0 -6C9 -15 18 -3 0 10Z', '#ee5b67', { line: 2.4, shade: 0, rim: 2 });
      else {
        const iris = s < 0 ? face.eyeColor : face.eyeColorRight;
        const slim = face.eyeShape === 'narrow' || face.eyeShape === 'monolid' ? 0.82 : face.eyeShape === 'wide' || face.eyeShape === 'round' ? 1.1 : 1;
        const rx = 9.6 * size, ry = 13.4 * size * slim * (mood === 'surprised' ? 1.12 : 1);
        if (mood === 'surprised') oval('#fffaf0', 0, 0, rx + 5, ry + 4, 0, 2.6);
        oval(INK, 0, 0, rx, ry);
        ctx.save();
        ctx.clip(path(ellipse(0, 0, rx - 1.8, ry - 1.8)));
        oval(tint(iris, '#ffffff', 0.12), 0, ry * 0.75, rx * 1.05, ry * 0.78);
        oval('#1c1018', 0, 0, rx * 0.56, ry * 0.58);
        ctx.restore();
        oval('#ffffff', 3, -ry * 0.42, 3.7 * size, 4.5 * size);
        oval('#ffffffd0', -3.4, ry * 0.4, 2, 2.2);
        if (mood === 'sparkle') oval('#ffffff', -3, -ry * 0.1, 2.4);
        const lidded = face.eyeShape === 'sleepy' || face.eyeShape === 'hooded' || mood === 'smug';
        if (lidded) { ctx.save(); ctx.clip(path(ellipse(0, 0, rx + 2, ry + 2))); ctx.fillStyle = skin; ctx.fillRect(-20, -30, 40, 30 - ry * 0.36); ctx.restore(); stroke(`M${-rx - 1} ${-ry * 0.34}H${rx + 1}`, INK, 3.4); }
        else if (face.eyeShape === 'almond' || face.eyeShape === 'upturned') stroke(`M${s * (rx - 2)} ${-ry * 0.66}l${s * 6} -4`, INK, 3);
      }
      ctx.restore();
    }

    const nw = { button: 5, petite: 4, straight: 5, upturned: 5, rounded: 6.5, broad: 8, aquiline: 6, roman: 6 }[face.noseShape];
    const nx = fx + turn * 4, ny = ey + 14;
    shape(`M${nx - nw} ${ny + 2}Q${nx} ${ny - nw * 1.3} ${nx + nw} ${ny + 2}Q${nx} ${ny + 6} ${nx - nw} ${ny + 2}Z`, tint(skin, '#d2503f', 0.34), { line: 0, shade: 0, rim: 1.4 });

    const mx = fx + turn * 3, my = ey + 27;
    const mw = { wide: 13, full: 10, warm_smile: 11, gentle: 8, smirk: 9, bow: 7, crooked: 10, pout: 6 }[face.mouthShape];
    const beard = hair.facialHair;
    if (beard !== 'none') paintBeard(beard, mx, my);
    const lip = dark(tint(skin, '#b83b3b', 0.5), 0.35);
    const open = rig.mouth;
    if (mood === 'chewing') { stroke(`M${mx - 7} ${my}Q${mx - 3} ${my + 4 * (open ?? 0)} ${mx} ${my}Q${mx + 3} ${my + 4 * (open ?? 0)} ${mx + 7} ${my}`, INK, 3.4); for (const s of [-1, 1]) oval(tint(blush, skin, 0.35), mx + s * 20, my - 2, 9 + (open ?? 0) * 3, 8); }
    else if (act === 'yawn' && open) shape(ellipse(mx, my + 4, 6 + open * 4, 2 + open * 11), '#7c2b34', { line: 3, shade: 0, rim: 0 });
    else if (mood === 'surprised') shape(ellipse(mx, my + 2, 5, 6.5), '#7c2b34', { line: 3, shade: 0, rim: 0 });
    else if (mood === 'happy' || mood === 'love' || mood === 'sparkle') {
      const d = `M${mx - mw} ${my - 3}Q${mx} ${my + 2} ${mx + mw} ${my - 3}Q${mx + mw - 1} ${my + 14} ${mx} ${my + 14}Q${mx - mw + 1} ${my + 14} ${mx - mw} ${my - 3}Z`;
      shape(d, '#8a2f3a', { line: 0, shade: 0, rim: 0 });
      ctx.save(); ctx.clip(path(d)); oval('#f0837d', mx, my + 14, mw * 0.7, 7); ctx.restore();
      stroke(d, INK, 3);
    } else if (mood === 'blep') { stroke(`M${mx - 9} ${my - 1}Q${mx - 4} ${my + 5} ${mx} ${my}Q${mx + 4} ${my + 5} ${mx + 9} ${my - 1}`, INK, 3.2); shape(`M${mx + 0} ${my + 2}H${mx + 10}V${my + 9}Q${mx + 5} ${my + 16} ${mx} ${my + 9}Z`, '#f0837d', { line: 2.6, shade: 0 }); }
    else if (mood === 'sad') stroke(`M${mx - 7} ${my + 4}Q${mx} ${my - 4} ${mx + 7} ${my + 4}`, INK, 3.4);
    else if (mood === 'smug' || face.mouthShape === 'smirk' || face.mouthShape === 'crooked') stroke(`M${mx - mw + 2} ${my + 1}Q${mx + 2} ${my + 6} ${mx + mw} ${my - 4}`, INK, 3.4);
    else if (face.mouthShape === 'pout' || face.mouthShape === 'bow') { stroke(`M${mx - 6} ${my}Q${mx - 3} ${my + 4} ${mx} ${my}Q${mx + 3} ${my + 4} ${mx + 6} ${my}`, INK, 3.2); }
    else { stroke(`M${mx - mw} ${my - 2}Q${mx} ${my + 8} ${mx + mw} ${my - 2}`, INK, 3.4); if (face.mouthShape === 'full') stroke(`M${mx - 4} ${my + 8}H${mx + 4}`, lip, 3); }
    if (face.age > 0.55) for (const s of [-1, 1]) stroke(`M${mx + s * 17} ${my - 9}Q${mx + s * 21} ${my - 3} ${mx + s * 18} ${my + 3}`, dark(skin, 0.3), 2);

    if (hair.eyewear !== 'none') {
      const frame = hair.eyewearColor;
      for (const s of [-1, 1]) {
        const x = fx + s * gap;
        const lens = hair.eyewear === 'square_tortoise' || hair.eyewear === 'browline'
          ? `M${x - 16} ${ey - 15}H${x + 16}Q${x + 18} ${ey + 15} ${x} ${ey + 16}Q${x - 18} ${ey + 15} ${x - 16} ${ey - 15}Z`
          : hair.eyewear === 'half_moon' ? `M${x - 16} ${ey + 1}H${x + 16}Q${x + 13} ${ey + 18} ${x} ${ey + 18}Q${x - 13} ${ey + 18} ${x - 16} ${ey + 1}Z`
          : hair.eyewear === 'cat_eye' ? `M${x - s * 14} ${ey - 11}Q${x} ${ey - 18} ${x + s * 22} ${ey - 20}Q${x + s * 20} ${ey + 14} ${x} ${ey + 16}Q${x - s * 18} ${ey + 13} ${x - s * 14} ${ey - 11}Z`
          : ellipse(x, ey, 17, hair.eyewear === 'oval' ? 14 : 17);
        ctx.fillStyle = '#ffffff24'; ctx.fill(path(lens));
        stroke(lens, frame, 3.6);
        stroke(`M${x - 8} ${ey - 9}l7 -4`, '#ffffffb0', 3);
      }
      stroke(`M${fx - gap + 16} ${ey - 3}Q${fx} ${ey - 9} ${fx + gap - 16} ${ey - 3}`, frame, 3.4);
    }
  }

  function paintBeard(kind: string, mx: number, my: number) {
    const c = tint(hair.beardColor ?? hair.color, '#d9d3d6', hair.gray * 0.8);
    const stache = `M${mx} ${my - 7}C${mx - 7} ${my - 14} ${mx - 21} ${my - 9} ${mx - 23} ${my + 1}Q${mx - 9} ${my + 3} ${mx} ${my - 2}Q${mx + 9} ${my + 3} ${mx + 23} ${my + 1}C${mx + 21} ${my - 9} ${mx + 7} ${my - 14} ${mx} ${my - 7}Z`;
    if (kind === 'stubble') { ctx.save(); ctx.globalAlpha *= 0.28; ctx.fillStyle = c; ctx.fill(path(`M${-R} ${my - 12}Q${mx} ${my - 18} ${R} ${my - 12}V${Q + 5}H${-R}Z`)); ctx.restore(); return; }
    if (['full_beard', 'mutton_chops', 'chinstrap', 'sideburns'].includes(kind)) {
      const high = kind === 'chinstrap' ? my + 12 : kind === 'full_beard' ? my - 8 : my + 60;
      shape(`M${-R - 6} 0Q${-R * 0.82} ${my - 6} ${mx - 24} ${high}Q${mx} ${high - (kind === 'full_beard' ? 5 : -3)} ${mx + 24} ${high}Q${R * 0.82} ${my - 6} ${R + 6} 0V${Q + 9}H${-R - 6}Z`, c, { line: 2.6 });
    }
    if (['goatee', 'van_dyke', 'soul_patch', 'horseshoe'].includes(kind)) shape(ellipse(mx, my + 16, kind === 'soul_patch' ? 5 : 13, kind === 'soul_patch' ? 5 : 10), c, { line: 2.6 });
    if (['full_beard', 'mustache', 'van_dyke', 'horseshoe', 'mutton_chops'].includes(kind)) shape(stache, c, { line: 2.6, shade: 3 });
  }

  function paintHair() {
    const c = gray;
    const bald = hair.crownStyle === 'bare';
    const cap = (front: string) => `M${-R - 5} 7C${-R - 9} ${-Q * 0.75} ${-R * 0.62} ${-Q - 11} 0 ${-Q - 11}C${R * 0.62} ${-Q - 11} ${R + 9} ${-Q * 0.75} ${R + 5} 7${front}Z`;
    const x = turn * 12;
    const coiled = hair.crownStyle === 'coils';
    if (!bald) {
      if (hair.crownStyle === 'high_bun') {
        const wob = still ? 0 : Math.sin(t * 4) * 1.5;
        shape(ellipse(-4 + wob, -Q - 25, 27, 23), c);
        stroke(`M${-16 + wob} ${-Q - 30}Q${-4 + wob} ${-Q - 42} ${10 + wob} ${-Q - 31}M${-13 + wob} ${-Q - 19}Q${-2 + wob} ${-Q - 28} ${12 + wob} ${-Q - 20}`, hairDark, 2.8);
      }
      if (back) shape(`M${-R - 6} 8C${-R - 9} ${-Q * 0.75} ${-R * 0.62} ${-Q - 11} 0 ${-Q - 11}C${R * 0.62} ${-Q - 11} ${R + 9} ${-Q * 0.75} ${R + 6} 8Q${R * 0.92} ${Q * 0.72} 0 ${Q * 0.82}Q${-R * 0.92} ${Q * 0.72} ${-R - 6} 8Z`, c);
      else if (coiled) cloud(ctx, puffs(0, -Q * 0.72, R * 0.86, Q * 0.42, 11, 16), c);
      else {
        const crop = hair.crownStyle === 'short_crop';
        const fronts: Record<string, string> = {
          side_bangs: `L${R - 5} ${-Q * 0.1}Q${R * 0.72} ${-Q * 0.5} ${x + R * 0.34} ${-Q * 0.62}Q${x + 2} ${-Q * 0.02} ${-R * 0.72} ${-Q * 0.12}Q${-R * 0.9} ${-Q * 0.02} ${-R + 4} ${Q * 0.14}`,
          curtain: `L${R - 6} ${Q * 0.12}Q${R * 0.74} ${-Q * 0.3} ${x + 4} ${-Q * 0.76}Q${-R * 0.66} ${-Q * 0.3} ${-R + 6} ${Q * 0.12}`,
          swept: `L${R - 4} ${-Q * 0.12}Q${R * 0.3} ${-Q * 0.32} ${-R * 0.2 + x} ${-Q * 0.4}Q${-R * 0.7} ${-Q * 0.44} ${-R + 4} ${-Q * 0.05}`,
          parted: `L${R - 5} ${-Q * 0.02}Q${R * 0.82} ${-Q * 0.46} ${x + R * 0.22} ${-Q * 0.78}Q${-R * 0.5} ${-Q * 0.42} ${-R + 5} ${-Q * 0.02}`,
          curls: `L${R - 5} ${-Q * 0.05}Q${R * 0.7} ${-Q * 0.55} 0 ${-Q * 0.56}Q${-R * 0.7} ${-Q * 0.55} ${-R + 5} ${-Q * 0.05}`,
          none: `L${R - 3} ${-Q * 0.2}Q${R * 0.76} ${-Q * 0.7} 0 ${-Q * 0.74}Q${-R * 0.76} ${-Q * 0.7} ${-R + 3} ${-Q * 0.2}`,
          receding: `L${R - 2} ${-Q * 0.2}Q${R * 0.8} ${-Q * 0.86} ${R * 0.3} ${-Q * 0.94}Q0 ${-Q * 0.7} ${-R * 0.3} ${-Q * 0.94}Q${-R * 0.8} ${-Q * 0.86} ${-R + 2} ${-Q * 0.2}`,
        };
        ctx.save();
        if (crop) { ctx.translate(0, 3); ctx.scale(0.985, 0.97); }
        shape(cap(fronts[hair.frontStyle] ?? fronts.none), c, { shade: 6, rim: 4 });
        ctx.restore();
        if (hair.frontStyle === 'side_bangs') stroke(`M${x + R * 0.3} ${-Q * 0.72}Q${x - 6} ${-Q * 0.3} ${-R * 0.5} ${-Q * 0.24}`, hairDark, 2.6);
        // One big shine, like a toy.
        stroke(`M${R * 0.24} ${-Q * 0.93}Q${R * 0.62} ${-Q * 0.84} ${R * 0.8} ${-Q * 0.5}`, pale(c, 0.45), 5);
      }
      if (hair.frontStyle === 'curls' && !back) cloud(ctx, puffs(x * 0.6, -Q * 0.62, R * 0.62, 5, 5, 12.5, Math.PI, 0), c);
    } else if (hair.frontStyle === 'receding' && !back) for (const s of [-1, 1]) shape(`M${s * (R + 3)} 9Q${s * (R + 6)} ${-Q * 0.45} ${s * R * 0.78} ${-Q * 0.5}Q${s * R * 0.86} ${-Q * 0.1} ${s * (R - 7)} 9Z`, c);
    if (!back) for (const s of [-1, 1]) {
      const sx = s * (R - 1);
      if (hair.sideStyle === 'wisps') shape(`M${sx - 4} -16Q${sx + s * 8} 8 ${sx - s * 5} ${Q * 0.62}Q${sx - s * 12} 10 ${sx - s * 10} -14Z`, c, { line: 2.8, shade: 3 });
      if (hair.sideStyle === 'waves') shape(`M${sx - s * 8} -18C${sx + s * 18} -4 ${sx + s * 4} 16 ${sx + s * 13} ${Q * 0.6}C${sx + s * 11} ${Q * 1.05} ${sx - s * 14} ${Q * 0.95} ${sx - s * 11} ${Q * 0.5}Q${sx - s * 14} 6 ${sx - s * 8} -18Z`, c);
      if (hair.sideStyle === 'braids') {
        for (let i = 0; i < 5; i++) shape(ellipse(sx + s * 5, Q * 0.42 + i * 15, 10.5 - i * 0.7, 9.5), c, { line: 2.8, shade: 3, rim: 2 });
        shape(ellipse(sx + s * 5, Q * 0.42 + 72, 6, 5), hair.coveringColor, { line: 2.4, shade: 0 });
      }
      if (hair.sideStyle === 'locs' || hair.sideStyle === 'twists') for (const o of [0, 11]) tube(`M${sx - s * o * 0.6} -8Q${sx + s * (9 - o)} ${Q * 0.5} ${sx + s * (4 - o)} ${Q * 1.05 - o}`, c, 10, 2.6);
      if (hair.earrings && hair.earrings !== 'none') { const y = 24; if (hair.earrings === 'hoop') stroke(ellipse(s * R * 0.98, y + 4, 6), '#ffcf6b', 3.2); else oval('#ffcf6b', s * R * 0.98, y, 4, 4, 0, 1.8); }
      if (hair.hearingAid === (s < 0 ? 'left' : 'right') || hair.hearingAid === 'both') tube(`M${s * R * 1.06} -6Q${s * R * 1.17} 2 ${s * R * 1.08} 12`, '#6fb1b5', 6, 2);
    }
    if (hair.clip === 'star') shape(`M${R * 0.56} ${-Q * 0.72}l4 8 9 1 -6 6 2 9 -9 -4 -8 4 1 -9 -6 -6 9 -1Z`, '#ffd257', { line: 2.4, shade: 0 });
    if (hair.clip === 'leaf') shape(`M${R * 0.4} ${-Q * 0.5}Q${R * 0.5} ${-Q * 0.95} ${R * 0.86} ${-Q * 0.75}Q${R * 0.8} ${-Q * 0.4} ${R * 0.4} ${-Q * 0.5}Z`, '#79b164', { line: 2.6 });
    const cc = hair.coveringColor;
    if (hat === 'ribbon') {
      const rx = hair.crownStyle === 'high_bun' ? 0 : R * 0.42, ry = hair.crownStyle === 'high_bun' ? -Q - 8 : -Q * 0.92;
      ctx.save(); ctx.translate(rx, ry); ctx.rotate(rx ? 0.3 : -0.06);
      for (const s of [-1, 1]) shape(`M0 0C${s * 10} -20 ${s * 34} -20 ${s * 31} 0C${s * 34} 17 ${s * 12} 15 0 0Z`, cc, { line: 3, shade: 4 });
      shape(ellipse(0, 0, 8, 8), tint(cc, '#ffffff', 0.14), { line: 3, shade: 0 });
      ctx.restore();
    }
    if (hat === 'beanie') { shape(`M${-R - 7} ${-Q * 0.5}C${-R - 6} ${-Q * 1.66} ${R + 6} ${-Q * 1.66} ${R + 7} ${-Q * 0.5}Z`, cc); shape(`M${-R - 5} ${-Q * 0.76}Q0 ${-Q * 1.02} ${R + 5} ${-Q * 0.76}L${R + 7} ${-Q * 0.42}Q0 ${-Q * 0.7} ${-R - 7} ${-Q * 0.42}Z`, tint(cc, '#fff1d1', 0.25)); shape(ellipse(0, -Q * 1.42, 13), '#fff1d1'); }
    if (hat === 'headscarf') { shape(`M${-R - 7} 2C${-R - 9} ${-Q * 1.42} ${R + 9} ${-Q * 1.42} ${R + 7} 2Q${R * 0.7} ${-Q * 0.55} 0 ${-Q * 0.58}Q${-R * 0.7} ${-Q * 0.55} ${-R - 7} 2Z`, cc); for (const [px, py] of [[-34, -0.75], [-8, -0.95], [20, -0.8], [42, -0.55]]) oval(pale(cc, 0.8), px, Q * py, 3.6); }
    if (hat === 'sun_hat') {
      shape(ellipse(0, -Q * 0.66, R * 1.5, 18), tint(cc, '#000000', 0.06));
      shape(`M${-R * 0.82} ${-Q * 0.62}C${-R * 0.8} ${-Q * 1.62} ${R * 0.8} ${-Q * 1.62} ${R * 0.82} ${-Q * 0.62}Q0 ${-Q * 0.42} ${-R * 0.82} ${-Q * 0.62}Z`, cc);
      stroke(`M${-R * 0.8} ${-Q * 0.74}Q0 ${-Q * 0.52} ${R * 0.8} ${-Q * 0.74}`, '#c9574a', 9);
    }
  }
}

let pad: HTMLCanvasElement | null = null;
function scratch(w: number, h: number) {
  if (!pad) { pad = document.createElement('canvas'); pad.width = w * 2; pad.height = h * 2; }
  return pad;
}

/** Fast asleep on the rug, wrapped up like a burrito. */
function paintNapper(ctx: CanvasRenderingContext2D, a: AppearanceRecipe, t: number, still: boolean) {
  const { shape, oval, stroke } = toy(ctx);
  const b = still ? 0 : Math.sin(t * 1.7);
  ctx.save();
  ctx.translate(120, 304);
  ctx.save(); ctx.globalAlpha *= 0.45; oval('#1f1226', 8, -2, 118, 15); ctx.restore();
  shape('M-112 -42Q-116 -66 -84 -66H-36Q-14 -66 -16 -38Q-14 -12 -40 -11H-86Q-112 -12 -112 -42Z', '#fff1d1');
  // The same head, laid on the pillow.
  ctx.save();
  ctx.translate(-58, -40 + b); ctx.rotate(-0.32); ctx.scale(0.72, 0.72);
  ctx.translate(-120, -304 + 34 + 70 + 38);
  paintVillager(ctx, a, { act: 'doze', mood: 'sleepy', still: true, shadow: false, headOnly: true });
  ctx.restore();
  const h = 58 + b * 4;
  const quilt = `M-22 -4C-34 -${h * 0.8} 4 -${h} 46 -${h - 4}C96 -${h - 9} 122 -34 116 -3Q46 9 -22 -4Z`;
  shape(quilt, '#c65a4f');
  ctx.save(); ctx.clip(new Path2D(quilt));
  const quiltColors = ['#e9b46a', '#4f8278', '#efe0bd', '#8c6da0'];
  for (let i = 0; i < 14; i++) { const x = -20 + (i % 7) * 21, y = -52 + Math.floor(i / 7) * 27; ctx.fillStyle = quiltColors[(i * 3) % 4]; ctx.globalAlpha = 0.85; ctx.fillRect(x + (i > 6 ? 8 : 0), y, 14, 18); }
  ctx.restore();
  stroke(quilt, INK, 3.4);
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
