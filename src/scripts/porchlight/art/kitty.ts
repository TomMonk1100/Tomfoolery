import { MOTIF_CATALOG, type MotifId } from '../sim/drawer';
import type { PetCoat, PetSpecies } from '../sim/life';
import { ellipse, paintProp, tint, toy } from './villager';

/** The housemate. Drawn in a 200 by 200 box with paws at (100, 184). */
export const KITTY_BOX = { width: 200, height: 200, footX: 100, footY: 184 } as const;

export type KittyAct =
  | 'sit' | 'loaf' | 'sleep' | 'walk' | 'zoom' | 'dance' | 'blep' | 'stare' | 'pet'
  | 'melt' | 'box' | 'long' | 'laptop' | 'hide' | 'scream' | 'toast' | 'buffer' | 'judge' | 'shades';

export interface KittyPose {
  act?: KittyAct;
  t?: number;
  facing?: 'left' | 'right' | 'front';
  still?: boolean;
  shadow?: boolean;
  coat?: PetCoat;
  species?: PetSpecies;
  collar?: string;
}

const INK = '#3d2630';
const COATS: Record<PetCoat, { fur: string; belly: string; mark: string; pattern: 'stripes' | 'patches' | 'tux' | 'none' | 'spots' }> = {
  tabby: { fur: '#ee9444', belly: '#ffe7bd', mark: '#c4622a', pattern: 'stripes' },
  calico: { fur: '#fff0d8', belly: '#fffaf0', mark: '#e08a45', pattern: 'patches' },
  tuxedo: { fur: '#4a4152', belly: '#fffaf0', mark: '#4a4152', pattern: 'tux' },
  cream: { fur: '#f6dcae', belly: '#fff6e2', mark: '#dbb57c', pattern: 'stripes' },
  cinnamon: { fur: '#b56a45', belly: '#f3cfa4', mark: '#8a4a30', pattern: 'none' },
  spotted: { fur: '#e9ddcb', belly: '#fffaf0', mark: '#6b5a5c', pattern: 'spots' },
};

export function paintKitty(ctx: CanvasRenderingContext2D, pose: KittyPose = {}) {
  const { shape, oval, stroke, tube, path } = toy(ctx);
  const act = pose.act ?? 'sit';
  const still = pose.still ?? false;
  const t = pose.t ?? 0;
  const s = still ? () => 0 : Math.sin;
  const c = COATS[pose.coat ?? 'tabby'];
  const dog = pose.species === 'dog';
  const collar = pose.collar ?? '#38615a';

  ctx.save();
  ctx.translate(KITTY_BOX.footX, KITTY_BOX.footY);
  if (pose.shadow !== false) { ctx.save(); ctx.globalAlpha *= 0.42; oval('#1f1226', 0, 0, act === 'melt' || act === 'zoom' ? 66 : 46, 8); ctx.restore(); }
  if (pose.facing === 'left') ctx.scale(-1, 1);

  const stripes = (d: string) => { if (c.pattern === 'stripes') stroke(d, c.mark, 5); };

  /** The face carries the joke, so every pose shares it. */
  function head(x: number, y: number, face: 'open' | 'shut' | 'blep' | 'wide' | 'flat' | 'happy' | 'scream' | 'side' | 'shades', tilt = 0, size = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.scale(size, size);
    const twitch = still ? 0 : Math.max(0, Math.sin(t * 2.1) - 0.93) * 40;
    if (dog) for (const k of [-1, 1]) shape(`M${k * 26} -24C${k * 50} -34 ${k * 60} 0 ${k * 48} 20C${k * 40} 26 ${k * 32} 4 ${k * 26} -24Z`, tint(c.fur, c.mark, 0.6), { line: 3 });
    else for (const k of [-1, 1]) {
      shape(`M${k * 10} -26L${k * (37 + (k > 0 ? twitch * 0.4 : 0))} ${-52 + (k > 0 ? twitch * 0.3 : 0)}Q${k * 44} -50 ${k * 43} -9Z`, c.pattern === 'patches' && k > 0 ? c.mark : c.fur, { line: 3.2, shade: 4 });
      shape(`M${k * 22} -29L${k * 34} -42Q${k * 37} -36 ${k * 37} -21Z`, '#f3a08c', { line: 0, shade: 0, rim: 0 });
    }
    const skull = 'M0 -34C28 -35 47 -20 47 2C47 24 27 33 0 33C-27 33 -47 24 -47 2C-47 -20 -28 -35 0 -34Z';
    shape(skull, c.fur, { line: 3.2, shade: 6, rim: 3 });
    ctx.save();
    ctx.clip(path(skull));
    if (c.pattern === 'stripes') stroke('M0 -36V-20M-12 -35L-9 -22M12 -35L9 -22M-49 0L-35 3M-49 11L-36 11M49 0L35 3M49 11L36 11', c.mark, 5);
    if (c.pattern === 'patches') { oval(c.mark, 27, -22, 25, 19, 0.3); oval('#4a4152', -36, -24, 17, 13, -0.4); }
    if (c.pattern === 'spots') { oval(c.mark, -24, -8, 18, 17); oval(c.mark, 34, -30, 9, 7); }
    if (c.pattern === 'tux') shape('M0 -10C10 0 34 8 30 38H-30C-34 8 -10 0 0 -10Z', c.belly, { line: 0, shade: 0, rim: 0 });
    else oval(c.belly, 0, 18, 22, 14);
    ctx.restore();
    stroke(skull, INK, 3.2);
    for (const k of [-1, 1]) oval('#ff8a7a80', k * 32, 12, 8, 5);

    const blink = !still && face === 'open' && t % 3.7 < 0.14;
    for (const k of [-1, 1]) {
      const ex = k * 19;
      if (face === 'shut' || blink) stroke(`M${ex - 8} -2Q${ex} 5 ${ex + 8} -2`, INK, 3.8);
      else if (face === 'happy') stroke(`M${ex - 8} 2Q${ex} -10 ${ex + 8} 2`, INK, 3.8);
      else if (face === 'blep' && k > 0) stroke(`M${ex - 8} -8L${ex + 6} -1L${ex - 8} 6`, INK, 4);
      else if (face === 'scream') { stroke(`M${ex - k * 8} -8L${ex + k * 5} -2L${ex - k * 8} 4`, INK, 4); }
      else if (face !== 'shades') {
        const wide = face === 'wide' || face === 'blep';
        const rx = wide ? 11 : 8, ry = wide ? 12 : 10;
        if (wide) oval('#fffaf0', ex, -2, rx + 2, ry + 2, 0, 2.6);
        const dx = face === 'side' ? 3 : 0;
        oval(INK, ex + dx, -2, wide ? 6.5 : rx, wide ? 7.5 : ry);
        oval('#fff', ex + dx + 2.4, -5.5, 3);
        oval('#ffffffb0', ex + dx - 2.6, 2, 1.6);
        if (face === 'flat' || face === 'side') {
          ctx.save(); ctx.clip(path(ellipse(ex, -2, rx + 3, ry + 3))); ctx.fillStyle = c.fur; ctx.fillRect(ex - 14, -20, 28, 16); ctx.restore();
          stroke(`M${ex - 11} -4H${ex + 11}`, INK, 3.6);
        }
      }
    }
    if (face === 'shades') {
      for (const k of [-1, 1]) shape(`M${k * 5} -11H${k * 36}L${k * 32} 5Q${k * 20} 11 ${k * 9} 5Z`, '#2a2230', { line: 2, shade: 0 });
      stroke('M-7 -9H7', '#2a2230', 5); stroke('M-28 -6l7 6M13 -6l7 6', '#ffffff90', 3);
    }
    shape('M-5 8Q0 5 5 8Q3 13 0 13Q-3 13 -5 8Z', dog ? INK : '#e2645a', { line: dog ? 0 : 1.6, shade: 0, rim: 0 });
    if (face === 'scream') { shape(ellipse(0, 22, 9, 10 + s(t * 20) * 1.5), '#7c2b34', { line: 3, shade: 0, rim: 0 }); oval('#f0837d', 0, 27, 5, 4); }
    else if (face === 'flat') stroke('M-8 20H8', INK, 2.8);
    else {
      stroke('M0 13V15M-10 15Q-6 22 0 16Q6 22 10 15', INK, 2.8);
      if (face === 'blep') { shape(`M-1 18H9V${27 + s(t * 5)}Q4 ${35 + s(t * 5)} -1 27Z`, '#ff8d86', { line: 2.4, shade: 0 }); stroke('M4 20V26', '#d9605f', 1.8); }
    }
    if (!dog) for (const k of [-1, 1]) stroke(`M${k * 36} 12L${k * 58} 8M${k * 36} 17L${k * 57} 19`, '#fffaf0d0', 2);
    ctx.restore();
  }
  const paw = (x: number, y: number) => shape(ellipse(x, y, 10, 7.5), c.pattern === 'none' || c.pattern === 'stripes' ? c.fur : c.belly, { line: 2.8, shade: 3, rim: 2 });
  const tail = (d: string) => { tube(d, c.pattern === 'patches' ? '#4a4152' : c.fur, 13, 2.8); };
  const band = (y: number, w: number) => { stroke(`M${-w} ${y}Q0 ${y + 11} ${w} ${y}`, collar, 6); oval('#ffcf5c', 0, y + 9, 5, 5, 0, 2); };

  const breath = s(t * 2) * 1.5;
  switch (act) {
    case 'loaf': case 'pet': case 'sleep': case 'buffer': {
      const y = -30;
      tail(`M38 -12Q66 -8 58 -30`);
      const d = `M-46 -5C-54 ${y - 14 - breath} -30 ${y - 25 - breath} 0 ${y - 25 - breath}C34 ${y - 25 - breath} 54 ${y - 12} 47 -5Q0 6 -46 -5Z`;
      shape(d, c.fur, { line: 3.2 });
      stripes('M30 -48L25 -34M42 -36L33 -26');
      if (act === 'sleep') head(-14, -30 + breath, 'shut', -0.16, 0.92);
      else if (act === 'pet') head(-6, -46 + s(t * 7) * 3, 'happy', s(t * 7) * 0.09);
      else head(-6, -46 + breath * 0.5, act === 'buffer' ? 'flat' : 'open', 0);
      if (act === 'buffer') for (let i = 0; i < 3; i++) oval((Math.floor(t * 3) % 3) === i && !still ? '#ffc85a' : '#fff1d1', -28 + i * 22, -118, 7.5, 7.5, 0, 2.6);
      break;
    }
    case 'walk': case 'zoom': {
      const p = t * (act === 'zoom' ? 24 : 9), fast = act === 'zoom';
      const hop = -Math.abs(s(p)) * (fast ? 13 : 4);
      tail(fast ? `M-40 ${-30 + hop}Q-64 ${-34 + hop} -80 ${-26 + hop + s(p) * 6}` : `M-38 -34Q-64 -44 -56 ${-74 + s(t * 4) * 6}`);
      for (const [x, k] of [[-30, 0], [-16, 1], [18, 1], [32, 0]] as const) tube(`M${x} ${-22 + hop}L${x + s(p + k * Math.PI) * (fast ? 20 : 9)} ${-6 + hop * 0.5}`, c.fur, 12, 2.8);
      shape(`M-44 ${-28 + hop}C-46 ${-54 + hop} -20 ${-55 + hop} 6 ${-54 + hop}C40 ${-54 + hop} 46 ${-38 + hop} 42 ${-24 + hop}Q0 ${-8 + hop} -44 ${-28 + hop}Z`, c.fur, { line: 3.2 });
      stripes(`M-22 ${-53 + hop}L-20 ${-40 + hop}M-6 ${-54 + hop}L-5 ${-41 + hop}`);
      head(38, -66 + hop + s(p) * 2, fast ? 'wide' : 'open', fast ? 0.1 : s(p) * 0.04, 0.92);
      if (fast) stroke(`M-88 -14H-116M-84 -40H-124M-90 -62H-110`, '#fff4dcb0', 4);
      break;
    }
    case 'dance': case 'shades': {
      const p = t * 6.6, side = still ? 0.8 : Math.sin(p);
      ctx.translate(0, -Math.abs(side) * 9);
      ctx.rotate(side * 0.12);
      tail(`M20 -14Q58 -12 ${54 + side * 10} -52`);
      for (const k of [-1, 1]) tube(`M${k * 14} -18L${k * 19} ${-6 - (k * side > 0 ? 12 : 0)}`, c.fur, 14, 2.8);
      shape('M-25 -12C-33 -44 -20 -70 0 -70C20 -70 33 -44 25 -12Q0 -1 -25 -12Z', c.fur, { line: 3.2 });
      oval(c.belly, 0, -32, 16, 22);
      for (const k of [-1, 1]) { const up = k * side > 0; tube(`M${k * 20} -56Q${k * 38} ${up ? -66 : -46} ${k * 44} ${up ? -92 : -30}`, c.fur, 13, 2.8); }
      head(side * 5, -92, act === 'shades' ? 'shades' : 'happy', -side * 0.17);
      break;
    }
    case 'melt':
      tail('M50 -10Q88 -14 92 6');
      shape(`M-62 -6C-68 -22 -30 ${-28 - breath} 4 -28C44 -30 70 -20 66 -4Q58 14 40 4Q26 22 12 4Q-10 16 -28 4Q-52 10 -62 -6Z`, c.fur, { line: 3.2 });
      stripes('M20 -28L18 -14M36 -26L32 -12M50 -21L44 -9');
      ctx.save(); ctx.translate(0, 8); head(-32, -30, 'flat', -0.1, 0.94); ctx.restore();
      break;
    case 'long':
      tail('M12 -6Q50 0 46 -36');
      shape(`M-22 0V${-104 + breath}Q0 -118 22 ${-104 + breath}V0Q0 9 -22 0Z`, c.fur, { line: 3.2 });
      oval(c.belly, 0, -52, 12, 44); stripes('M-21 -78L-12 -75M-21 -58L-12 -55M-21 -38L-12 -35M21 -78L12 -75M21 -58L12 -55M21 -38L12 -35');
      paw(-13, -3); paw(13, -3); head(0, -122 + breath, 'wide', 0, 0.94);
      break;
    case 'box':
      head(0, -62 + breath, 'side', 0);
      shape('M-50 -36H50L44 2H-44Z', '#c99257', { line: 3.4 }); shape('M-50 -36L-70 -20L-60 -14L-44 -26ZM50 -36L70 -20L60 -14L44 -26Z', '#e0b076', { line: 3 });
      stroke('M-14 -17H14', '#8d5a35', 4); paw(-20, -36); paw(20, -36);
      break;
    case 'laptop':
      shape('M-60 -10H60L52 2H-52Z', '#b8b2bd', { line: 3.2 }); shape('M-48 -72H48V-12H-48Z', '#d6d1da', { line: 3.2 });
      shape('M-40 -64H40V-20H-40Z', '#7fb7cf', { line: 0, shade: 0 });
      tail('M44 -10Q74 -4 78 -24'); shape(`M-52 -4C-58 -26 -20 ${-34 - breath} 14 -32C44 -32 58 -18 52 -4Q0 6 -52 -4Z`, c.fur, { line: 3.2 }); head(-26, -30 + breath, 'shut', -0.16, 0.9);
      break;
    case 'hide':
      head(0, -48 + breath, 'wide', 0);
      shape('M-70 2C-76 -30 -56 -56 -34 -60C-44 -38 -30 -30 0 -30C30 -30 44 -38 34 -60C56 -56 76 -30 70 2Q0 11 -70 2Z', '#6b86a8', { line: 3.4 });
      for (const [x, y, k] of [[-46, -22, '#ffe08a'], [-12, -12, '#ef9a86'], [24, -16, '#ffe08a'], [50, -26, '#ef9a86']] as const) shape(`M${x} ${y}h14v12h-14Z`, k, { line: 2, shade: 0 });
      break;
    default: {
      const wag = s(t * 2.4) * 9;
      tail(`M26 -10Q62 -6 ${56 + wag} -44`);
      shape(`M-28 -4C-40 -40 -22 ${-68 - breath} 0 ${-68 - breath}C22 ${-68 - breath} 40 -40 28 -4Q0 5 -28 -4Z`, c.fur, { line: 3.2 });
      oval(c.belly, 0, -34, 14, 21); stripes('M-31 -34L-20 -32M-30 -22L-19 -21M31 -34L20 -32M30 -22L19 -21');
      paw(-13, -4); paw(13, -4); band(-60, 22);
      head(0, -84 + breath, act === 'blep' ? 'blep' : act === 'stare' ? 'wide' : act === 'judge' ? 'flat' : act === 'scream' ? 'scream' : act === 'toast' ? 'happy' : 'open', act === 'blep' ? 0.14 : 0);
      if (act === 'toast') { ctx.save(); ctx.translate(0, -146 + breath); paintProp(ctx, 'toast', t); ctx.restore(); }
    }
  }
  ctx.restore();
}

/** How the cat acts each meme out, and the color behind it. */
export const MEME_LOOKS: Record<MotifId, readonly [KittyAct, string]> = {
  blep: ['blep', '#8ecbd0'],
  dance_party: ['dance', '#e58fa5'],
  emotional_support_loaf: ['loaf', '#f2c46d'],
  toast_crimes: ['toast', '#9dbf82'],
  judging: ['judge', '#a99bc9'],
  low_battery: ['melt', '#ea8f6b'],
  meeting_nap: ['laptop', '#8fb0d6'],
  if_it_fits: ['box', '#93c3a4'],
  zoomies: ['zoom', '#f0a35e'],
  buffering: ['buffer', '#7fbdb4'],
  local_cryptid: ['hide', '#6f6d9c'],
  away_2007: ['shades', '#ec8399'],
  long_cat: ['long', '#c5a2d6'],
  scream: ['scream', '#ef7d6a'],
};

/** Fills a w by h rectangle at the origin with the whole poster. */
export function paintMeme(ctx: CanvasRenderingContext2D, id: MotifId, w: number, h: number, options: { t?: number; words?: boolean; paper?: boolean } = {}) {
  const [act, bg] = MEME_LOOKS[id], m = { ...MOTIF_CATALOG[id], act, bg }, words = options.words ?? true;
  ctx.save();
  if (options.paper !== false) {
    ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
    ctx.fillStyle = m.bg; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff30';
    for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.moveTo(w / 2, h * 0.58); ctx.arc(w / 2, h * 0.58, w + h, i * Math.PI / 6, (i + 0.5) * Math.PI / 6); ctx.fill(); }
  }
  const tall = m.act === 'long' || m.act === 'toast' ? 0.82 : 1;
  const k = Math.min(w / 172, h / (words ? 236 : 168)) * tall;
  ctx.translate(w / 2 - 100 * k, h * (words ? 0.79 : 0.93) - 184 * k);
  ctx.scale(k, k);
  paintKitty(ctx, { act: m.act, t: options.t ?? 0.24, still: options.t === undefined, shadow: options.paper !== false });
  ctx.restore();
  if (!words) return;
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  for (const [text, y] of [[m.top, h * 0.1], [m.bottom, h * 0.9]] as const) {
    let size = h * 0.125;
    const font = (n: number) => `900 ${n}px "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif`;
    ctx.font = font(size);
    size = Math.min(size, (size * w * 0.92) / ctx.measureText(text).width);
    ctx.font = font(size);
    ctx.lineWidth = size * 0.3; ctx.strokeStyle = INK; ctx.strokeText(text, w / 2, y);
    ctx.fillStyle = '#fffaf0'; ctx.fillText(text, w / 2, y);
  }
  ctx.restore();
}
