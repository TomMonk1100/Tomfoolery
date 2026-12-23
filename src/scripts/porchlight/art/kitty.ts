import { MOTIF_CATALOG, type MotifId } from '../sim/drawer';
import type { PetCoat, PetSpecies } from '../sim/life';
import { ellipse, paintProp, tint } from './villager';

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
  lightKey?: 'dawn' | 'noon' | 'afternoon' | 'dusk' | 'night';
}

type LightKey = NonNullable<KittyPose['lightKey']>;

const TAU = Math.PI * 2;
const RISO = {
  paper: '#faf1de',
  plum: '#392c36',
  terracotta: '#c45d3b',
  teal: '#38615a',
  ochre: '#d99b43',
  violet: '#6f638a',
  rose: '#df938f',
} as const;

const LIGHTS: Record<LightKey, {
  rim: string;
  shadow: string;
  rimAlpha: number;
  shadowAlpha: number;
  contactAlpha: number;
}> = {
  dawn: { rim: '#ffd9bc', shadow: '#543f69', rimAlpha: 0.54, shadowAlpha: 0.28, contactAlpha: 0.28 },
  noon: { rim: '#fff5d6', shadow: '#594e70', rimAlpha: 0.45, shadowAlpha: 0.24, contactAlpha: 0.26 },
  afternoon: { rim: '#ffe09b', shadow: '#4c385c', rimAlpha: 0.60, shadowAlpha: 0.30, contactAlpha: 0.30 },
  dusk: { rim: '#ffd485', shadow: '#422c54', rimAlpha: 0.65, shadowAlpha: 0.35, contactAlpha: 0.32 },
  night: { rim: '#c7d2f2', shadow: '#291d3d', rimAlpha: 0.42, shadowAlpha: 0.42, contactAlpha: 0.36 },
};

const COATS: Record<PetCoat, { fur: string; belly: string; mark: string; pattern: 'stripes' | 'patches' | 'tux' | 'none' | 'spots' }> = {
  tabby: { fur: '#ee9444', belly: '#ffe9c4', mark: '#c4622a', pattern: 'stripes' },
  calico: { fur: '#fff0d8', belly: '#fffaf0', mark: '#e08a45', pattern: 'patches' },
  tuxedo: { fur: '#4a4152', belly: '#fffaf0', mark: '#4a4152', pattern: 'tux' },
  cream: { fur: '#f6dcae', belly: '#fff6e4', mark: '#d8b074', pattern: 'stripes' },
  cinnamon: { fur: '#b56a45', belly: '#f4d2a8', mark: '#8a4a30', pattern: 'none' },
  spotted: { fur: '#e9ddcb', belly: '#fffaf0', mark: '#6b5a5c', pattern: 'spots' },
};

export function paintKitty(ctx: CanvasRenderingContext2D, pose: KittyPose = {}) {
  const act = pose.act ?? 'sit';
  const still = pose.still ?? false;
  const t = pose.t ?? 0;
  const s = still ? () => 0 : Math.sin;
  const c = COATS[pose.coat ?? 'tabby'];
  const dog = pose.species === 'dog';
  const collar = pose.collar ?? RISO.teal;
  const light = LIGHTS[pose.lightKey ?? 'dusk'];
  const ink = tint(c.fur, '#2f1c26', 0.65);
  const flipped = pose.facing === 'left';
  // Keep upper-right golden window highlight and lower-left plum shadow consistent in view space.
  const dir = flipped ? -1 : 1;

  const path = (d: string) => new Path2D(d);
  const strokePath = (d: string, color: string, width: number) => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(path(d));
  };

  function softOval(color: string, x: number, y: number, rx: number, ry = rx, angle = 0, line = 0, lineColor = ink) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, angle, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
    if (line > 0) {
      ctx.lineWidth = line;
      ctx.strokeStyle = lineColor;
      ctx.stroke();
    }
  }

  function blushOval(x: number, y: number, rx: number, ry: number, strength = 0.52) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
    g.addColorStop(0, `rgba(243, 134, 128, ${strength})`);
    g.addColorStop(0.65, `rgba(243, 134, 128, ${strength * 0.35})`);
    g.addColorStop(1, 'rgba(243, 134, 128, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  function furShape(
    d: string | Path2D,
    color: string,
    opts: {
      line?: number;
      inkColor?: string;
      shade?: number;
      rim?: number;
      bounds?: readonly [number, number, number, number];
      inside?: () => void;
      flat?: boolean;
    } = {},
  ) {
    const p = typeof d === 'string' ? path(d) : d;
    const line = opts.line ?? 2.1;
    const inkColor = opts.inkColor ?? ink;
    const shade = opts.shade ?? 5.5;
    const rim = opts.rim ?? 2.6;
    const [bx0, by0, bx1, by1] = opts.bounds ?? [-50, -70, 50, 12];
    const bw = Math.max(12, bx1 - bx0);
    const bh = Math.max(12, by1 - by0);
    const cx = (bx0 + bx1) * 0.5;
    const cy = (by0 + by1) * 0.5;

    if (opts.flat) {
      ctx.fillStyle = color;
    } else {
      const r = Math.max(bw, bh) * 0.72;
      const g = ctx.createRadialGradient(
        cx + dir * bw * 0.24,
        cy - bh * 0.26,
        r * 0.08,
        cx - dir * bw * 0.06,
        cy + bh * 0.08,
        r,
      );
      g.addColorStop(0, tint(color, light.rim, 0.24));
      g.addColorStop(0.56, color);
      g.addColorStop(1, tint(color, light.shadow, 0.24));
      ctx.fillStyle = g;
    }
    ctx.fill(p);

    ctx.save();
    ctx.clip(p);
    if (opts.inside) opts.inside();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (shade > 0) {
      ctx.save();
      ctx.translate(dir * shade, -shade * 0.72);
      ctx.lineWidth = shade * 2.1;
      ctx.globalAlpha *= light.shadowAlpha;
      ctx.strokeStyle = tint(color, light.shadow, 0.54);
      ctx.stroke(p);
      ctx.restore();
    }
    if (rim > 0) {
      ctx.save();
      ctx.translate(-dir * rim, rim * 0.76);
      ctx.lineWidth = rim * 2.0;
      ctx.globalAlpha *= light.rimAlpha;
      ctx.strokeStyle = tint(color, light.rim, 0.72);
      ctx.stroke(p);
      ctx.restore();
    }
    ctx.restore();

    if (line > 0) {
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.lineWidth = line;
      ctx.strokeStyle = inkColor;
      ctx.stroke(p);
    }
    return p;
  }

  function furTube(d: string, color: string, width: number, line = 2.0, inkColor = ink) {
    strokePath(d, inkColor, width + line * 2);
    strokePath(d, color, width);
    ctx.save();
    ctx.globalAlpha *= light.shadowAlpha * 0.65;
    ctx.translate(-dir * width * 0.12, width * 0.15);
    strokePath(d, tint(color, light.shadow, 0.45), width * 0.42);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha *= light.rimAlpha * 0.52;
    ctx.translate(dir * width * 0.16, -width * 0.14);
    strokePath(d, tint(color, light.rim, 0.74), width * 0.34);
    ctx.restore();
  }

  function contactShadow(rx: number, ry: number) {
    ctx.save();
    ctx.translate(dir * -4, 1.5);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
    g.addColorStop(0, `rgba(42, 24, 52, ${light.contactAlpha})`);
    g.addColorStop(0.55, `rgba(53, 32, 64, ${light.contactAlpha * 0.52})`);
    g.addColorStop(1, 'rgba(53, 32, 64, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(KITTY_BOX.footX, KITTY_BOX.footY);
  if (flipped) ctx.scale(-1, 1);

  if (pose.shadow !== false) {
    const [srx, sry] = act === 'melt'
      ? [68, 10]
      : act === 'zoom'
        ? [58, 9]
        : act === 'loaf' || act === 'sleep' || act === 'pet' || act === 'buffer' || act === 'laptop' || act === 'hide'
          ? [52, 9.5]
          : act === 'long'
            ? [34, 7.5]
            : [44, 8.5];
    contactShadow(srx, sry);
  }

  const stripes = (d: string, width = 4.4) => {
    if (c.pattern !== 'stripes') return;
    ctx.save();
    ctx.globalAlpha *= 0.76;
    strokePath(d, c.mark, width);
    ctx.restore();
  };

  const paw = (x: number, y: number, rx = 9.5, ry = 6.5) => {
    const pawCol = c.pattern === 'none' || c.pattern === 'stripes' ? c.fur : c.belly;
    furShape(ellipse(x, y, rx, ry), pawCol, {
      line: 1.95,
      shade: 2.6,
      rim: 1.5,
      bounds: [x - rx, y - ry, x + rx, y + ry],
    });
    ctx.save();
    ctx.globalAlpha *= 0.55;
    strokePath(`M${x - rx * 0.28} ${y + ry * 0.15}V${y + ry * 0.65}M${x + rx * 0.28} ${y + ry * 0.15}V${y + ry * 0.65}`, ink, 1.35);
    ctx.restore();
  };

  const tailColor = c.pattern === 'patches' ? '#4a4152' : c.fur;
  const tail = (d: string) => furTube(d, tailColor, dog ? 13.5 : 12, 2.0);

  const band = (y: number, w: number) => {
    const collarInk = tint(collar, '#2f1c26', 0.65);
    strokePath(`M${-w} ${y}Q0 ${y + 10.5} ${w} ${y}`, collarInk, 7.5);
    strokePath(`M${-w} ${y}Q0 ${y + 10.5} ${w} ${y}`, collar, 4.8);
    ctx.save();
    ctx.globalAlpha *= 0.45;
    strokePath(`M${-w * 0.4} ${y + 3.2}Q0 ${y + 7.2} ${w * 0.55} ${y + 1.5}`, tint(collar, light.rim, 0.7), 1.6);
    ctx.restore();
    // Brass bell / tag with metallic warm highlight.
    const ty = y + 9.5;
    const tagR = dog ? 5.6 : 4.8;
    const bg = ctx.createRadialGradient(-1.5, ty - 1.6, 0.5, 0, ty, tagR);
    bg.addColorStop(0, '#fff2b2');
    bg.addColorStop(0.55, '#f2bd52');
    bg.addColorStop(1, '#b67b26');
    ctx.beginPath();
    ctx.arc(0, ty, tagR, 0, TAU);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = '#6b451c';
    ctx.stroke();
    softOval('#fffdf2c8', -1.4, ty - 1.5, 1.4, 1.1);
  };

  function drawExpressiveEye(ex: number, face: 'open' | 'shut' | 'blep' | 'wide' | 'flat' | 'happy' | 'scream' | 'side', k: -1 | 1) {
    const blink = !still && face === 'open' && (t % 3.8) < 0.14;
    if (face === 'shut' || blink) {
      strokePath(`M${ex - 7.5} -1Q${ex} 5.2 ${ex + 7.5} -1`, ink, 2.2);
      strokePath(`M${ex + k * 6.8} -0.5L${ex + k * 9.5} 1.2`, ink, 1.6);
      return;
    }
    if (face === 'happy' || (face === 'blep' && k > 0)) {
      strokePath(`M${ex - 7.5} 1.5Q${ex} -8.5 ${ex + 7.5} 1.5`, ink, 2.3);
      return;
    }
    if (face === 'scream') {
      strokePath(`M${ex - k * 6.5} -6.5L${ex + k * 4.8} -1.5L${ex - k * 6.5} 3.5`, ink, 2.3);
      strokePath(`M${ex - k * 4} -11.5L${ex + k * 3.5} -8.5`, ink, 1.7);
      return;
    }

    const wide = face === 'wide';
    const rx = wide ? 7.8 : 6.7;
    const ry = wide ? 9.4 : 8.3;
    const ey = -1.5;
    const dx = face === 'side' ? 2.4 : 0;
    const dy = face === 'blep' ? -0.4 : 0;

    if (wide) {
      softOval('#fff8ec', ex, ey, rx + 1.3, ry + 1.1, 0, 1.4, ink);
    }

    const eyePath = path(ellipse(ex + dx * 0.4, ey + dy, rx, ry));
    ctx.fillStyle = tint(ink, '#180e16', 0.65);
    ctx.fill(eyePath);

    ctx.save();
    ctx.clip(eyePath);
    // Warm amber-brown lower iris rim.
    const iris = ctx.createRadialGradient(ex + dx * 0.4, ey + ry * 0.45 + dy, 0.5, ex + dx * 0.4, ey + ry * 0.35 + dy, rx * 1.15);
    iris.addColorStop(0, '#de9c52');
    iris.addColorStop(0.65, '#a86432');
    iris.addColorStop(1, 'rgba(168, 100, 50, 0)');
    ctx.fillStyle = iris;
    ctx.fillRect(ex - rx - 2, ey - 1, rx * 2 + 4, ry + 3);
    // Crisp dark pupil center.
    softOval('#23141e', ex + dx * 0.6, ey + dy - 0.8, rx * 0.64, ry * 0.64);
    // Upper-right & lower-left catchlights.
    softOval('#fffef9', ex + dx * 0.5 + 2.2, ey + dy - 3.1, 2.3, 2.6, -0.2);
    softOval('#fffef9b8', ex + dx * 0.5 - 2.0, ey + dy + 2.4, 1.1, 1.1);

    if (face === 'flat' || face === 'side') {
      const lidY = face === 'flat' ? ey - 1.2 : ey - 3.2;
      ctx.fillStyle = c.fur;
      ctx.beginPath();
      ctx.rect(ex - rx - 4, ey - ry - 4, rx * 2 + 8, lidY - (ey - ry - 4));
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(ex - rx - 1, lidY + (face === 'flat' ? -k * 0.9 : 0));
      ctx.quadraticCurveTo(ex, lidY + 1.2, ex + rx + 1, lidY + (face === 'flat' ? k * 0.9 : 0));
      ctx.stroke();
    }
    ctx.restore();

    if (face !== 'flat' && face !== 'side') {
      strokePath(`M${ex - rx - 0.6} ${ey - 3.5}Q${ex} ${ey - ry - 1.4} ${ex + rx + 0.6} ${ey - 3.5}`, ink, 1.9);
    }
  }

  /** Expressive face shared across every pose. */
  function head(
    x: number,
    y: number,
    face: 'open' | 'shut' | 'blep' | 'wide' | 'flat' | 'happy' | 'scream' | 'side' | 'shades',
    tilt = 0,
    size = 1,
  ) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.scale(size, size);

    const twitch = still ? 0 : Math.max(0, Math.sin(t * 2.1) - 0.93) * 34;
    const earSwing = still ? 0 : Math.sin(t * 5.2) * 0.06;

    if (!dog) {
      for (const k of [-1, 1] as const) {
        const tipX = k * (34 + (k > 0 ? twitch * 0.35 : 0));
        const tipY = -51 + (k > 0 ? twitch * 0.25 : 0);
        const earColor = c.pattern === 'patches' && k > 0 ? c.mark : c.fur;
        furShape(
          `M${k * 10} -27Q${k * 24} -42 ${tipX} ${tipY}Q${k * 43} -46 ${k * 41} -9Z`,
          earColor,
          { line: 2.0, shade: 3.5, rim: 2.0, bounds: [k < 0 ? -42 : 10, -52, k < 0 ? -10 : 42, -9] },
        );
        const inner = `M${k * 20} -28Q${k * 28} -37 ${k * 32} -41Q${k * 36} -34 ${k * 35} -20Z`;
        const ig = ctx.createLinearGradient(0, -41, 0, -20);
        ig.addColorStop(0, '#f4aaa0');
        ig.addColorStop(1, '#dd7f79');
        ctx.fillStyle = ig;
        ctx.fill(path(inner));
        ctx.save();
        ctx.globalAlpha *= 0.6;
        strokePath(`M${k * 23} -24Q${k * 27} -22 ${k * 30} -26`, '#fff5e4', 1.6);
        ctx.restore();
      }
    }

    const skull = 'M0 -34C27 -35 46 -21 46 2C46 23 26 32 0 32C-26 32 -46 23 -46 2C-46 -21 -27 -35 0 -34Z';
    furShape(skull, c.fur, {
      line: 2.2,
      shade: 5.5,
      rim: 2.8,
      bounds: [-46, -35, 46, 32],
      inside: () => {
        if (c.pattern === 'stripes') {
          ctx.save();
          ctx.globalAlpha *= 0.8;
          strokePath('M0 -35V-21M-11 -34L-8 -22M11 -34L8 -22M-47 -1L-34 2M-47 9L-35 10M47 -1L34 2M47 9L35 10', c.mark, 4.2);
          ctx.restore();
        }
        if (c.pattern === 'patches') {
          softOval(c.mark, 26, -21, 24, 18, 0.28);
          softOval('#4d4354', -34, -22, 16, 13, -0.35);
        }
        if (c.pattern === 'spots') {
          softOval(c.mark, -24, -8, 16, 15);
          softOval(c.mark, 31, -28, 9, 7);
        }
        if (c.pattern === 'tux') {
          ctx.fillStyle = c.belly;
          ctx.fill(path('M0 -7C9 1 32 8 29 36H-29C-32 8 -9 1 0 -7Z'));
        } else if (dog) {
          softOval(c.belly, 0, 15, 22, 14);
        } else {
          ctx.save();
          ctx.globalAlpha *= 0.78;
          softOval(c.belly, 0, 17, 21, 13);
          ctx.restore();
        }
      },
    });

    if (dog) {
      for (const k of [-1, 1] as const) {
        ctx.save();
        ctx.translate(k * 35, -18);
        ctx.rotate(k * earSwing);
        const earCol = tint(c.fur, c.mark, 0.48);
        furShape(
          `M${-k * 4} -4C${k * 14} -10 ${k * 20} 12 ${k * 13} 28C${k * 7} 36 ${-k * 2} 26 ${-k * 4} -4Z`,
          earCol,
          { line: 2.0, shade: 3.4, rim: 2.0, bounds: [k < 0 ? -18 : -4, -6, k < 0 ? 4 : 18, 32] },
        );
        ctx.restore();
      }
      // Cute rounded dog muzzle pad.
      furShape(ellipse(0, 15, 19, 12.5), c.belly, {
        line: 1.8,
        inkColor: tint(c.belly, ink, 0.45),
        shade: 2.6,
        rim: 1.6,
        bounds: [-19, 2.5, 19, 27.5],
      });
    }

    const blushAlpha = face === 'happy' || face === 'blep' ? 0.62 : 0.44;
    for (const k of [-1, 1]) blushOval(k * 29, 10, 8.5, 5.2, blushAlpha);

    if (face === 'shades') {
      for (const k of [-1, 1]) {
        furShape(
          `M${k * 5} -10.5H${k * 35}L${k * 31} 5.5Q${k * 19} 11.5 ${k * 8.5} 5.5Z`,
          '#2d222e',
          { line: 1.9, inkColor: '#1f1620', shade: 2.5, rim: 1.5, bounds: [k < 0 ? -35 : 5, -11, k < 0 ? -5 : 35, 11] },
        );
        softOval('#f2ca6b', k * 32.5, -7.5, 1.5, 1.1);
      }
      strokePath('M-6.5 -8.5H6.5', '#d9a94e', 3.4);
      strokePath('M-27 -6l6.5 6.5M12 -6l6.5 6.5', '#fff6e3a8', 2.4);
    } else {
      for (const k of [-1, 1] as const) drawExpressiveEye(k * 18.5, face, k);
    }

    // Nose.
    if (dog) {
      softOval('#382530', 0, 8, 6.2, 4.4);
      softOval('#ffffff70', -1.8, 6.6, 1.8, 1.0, -0.2);
    } else {
      const nosePath = 'M-4.6 7.5Q0 5 4.6 7.5Q2.8 12 0 12Q-2.8 12 -4.6 7.5Z';
      ctx.fillStyle = '#e77e78';
      ctx.fill(path(nosePath));
      strokePath(nosePath, ink, 1.35);
      softOval('#ffd6ce', -1.2, 7.6, 1.3, 0.8);
    }

    // Mouth.
    if (face === 'scream') {
      furShape(ellipse(0, 20, 7.5, 8.6 + s(t * 20) * 1.1), '#85313c', {
        line: 2.0,
        shade: 0,
        rim: 0,
        flat: true,
        inside: () => {
          softOval('#ef8d8b', 0, 24.5, 4.8, 3.4);
        },
      });
    } else if (face === 'flat') {
      strokePath('M-6.5 18.5Q0 17.5 6.5 18.5', ink, 2.0);
    } else {
      strokePath('M0 12.2V14.5M-9 15Q-4.5 20.5 0 15.5Q4.5 20.5 9 15', ink, 2.0);
      if (face === 'blep') {
        const drop = s(t * 5) * 1.3;
        furShape(
          `M-1.5 17.5H8V${25.5 + drop}Q3.2 ${32 + drop} -1.5 25.5Z`,
          '#f58e8b',
          { line: 1.8, shade: 1.5, rim: 1.0, flat: true },
        );
        strokePath(`M3.2 19.5V${24.5 + drop * 0.7}`, '#d46769', 1.4);
      }
    }

    // Delicate whiskers for cats.
    if (!dog) {
      for (const k of [-1, 1]) {
        const d = `M${k * 33} 10.5L${k * 53} 7M${k * 33} 15.5L${k * 52} 17.5`;
        ctx.save();
        ctx.globalAlpha *= 0.25;
        strokePath(d, ink, 2.1);
        ctx.restore();
        strokePath(d, '#fff7e6d6', 1.45);
      }
    }

    ctx.restore();
  }

  const breath = s(t * 2) * 1.4;
  switch (act) {
    case 'loaf': case 'pet': case 'sleep': case 'buffer': {
      const topY = -54 - breath;
      tail('M38 -11Q63 -9 58 -25Q54 -34 42 -28');
      const loafBody = `M-46 -11C-50 ${topY + 14} -28 ${topY} 0 ${topY}C32 ${topY} 50 ${topY + 14} 46 -11C45 -1 28 3 0 3C-28 3 -45 -1 -46 -11Z`;
      furShape(loafBody, c.fur, {
        line: 2.2,
        bounds: [-48, topY, 48, 3],
        inside: () => {
          stripes('M29 -49L24 -34M41 -37L32 -26');
          if (c.pattern === 'patches') { softOval(c.mark, 26, -24, 18, 14); softOval('#4d4354', -31, -20, 14, 12); }
          if (c.pattern === 'spots') { softOval(c.mark, 24, -22, 12, 10); softOval(c.mark, -26, -18, 10, 9); }
          ctx.save();
          ctx.globalAlpha *= 0.65;
          softOval(c.belly, -4, 0, 22, 7.5);
          ctx.restore();
        },
      });
      if (act === 'sleep') {
        paw(-27, -2.5, 9.5, 5.8);
        head(-13, -30 + breath, 'shut', -0.15, 0.92);
      } else {
        paw(-16, -2.5, 9.5, 5.5);
        paw(14, -2.5, 9.5, 5.5);
        if (dog) band(-22, 17);
        head(-5, -47 + (act === 'pet' ? s(t * 7) * 2.5 : breath * 0.5), act === 'pet' ? 'happy' : act === 'buffer' ? 'flat' : 'open', act === 'pet' ? s(t * 7) * 0.08 : 0);
      }
      if (act === 'pet' && !still) {
        const hy = -104 - ((t * 16) % 14);
        ctx.save();
        ctx.globalAlpha *= Math.max(0, 1 - ((t * 1.1) % 1));
        furShape(`M0 ${hy}C-4 ${hy - 6} -11 ${hy - 2} -6 ${hy + 5}L0 ${hy + 10}L6 ${hy + 5}C11 ${hy - 2} 4 ${hy - 6} 0 ${hy}Z`, RISO.rose, { line: 1.5, shade: 0, rim: 0, flat: true });
        ctx.restore();
      }
      if (act === 'buffer') {
        const activeDot = Math.floor(t * 3) % 3;
        for (let i = 0; i < 3; i++) {
          const lit = !still && activeDot === i;
          softOval(lit ? '#ffc85a' : '#fff2d6', -27 + i * 22, -118, 7, 7, 0, 1.9, ink);
        }
      }
      break;
    }
    case 'walk': case 'zoom': {
      const fast = act === 'zoom';
      const p = t * (fast ? 24 : 9);
      const hop = -Math.abs(s(p)) * (fast ? 12 : 4);
      tail(fast ? `M-40 ${-30 + hop}Q-64 ${-34 + hop} -82 ${-26 + hop + s(p) * 5}` : `M-38 -34Q-63 -43 -55 ${-73 + s(t * 4) * 6}`);
      for (const [x, k] of [[-30, 0], [-16, 1], [18, 1], [32, 0]] as const) {
        const lx = x + s(p + k * Math.PI) * (fast ? 18 : 8.5);
        const ly = -5 + hop * 0.5;
        furTube(`M${x} ${-22 + hop}L${lx} ${ly}`, c.fur, 11.5, 2.0);
        paw(lx, ly, 7.5, 5);
      }
      furShape(
        `M-44 ${-28 + hop}C-46 ${-54 + hop} -18 ${-56 + hop} 6 ${-54 + hop}C39 ${-54 + hop} 46 ${-37 + hop} 42 ${-23 + hop}C22 ${-12 + hop} -20 ${-12 + hop} -44 ${-28 + hop}Z`,
        c.fur,
        {
          line: 2.2,
          bounds: [-46, -56 + hop, 46, -12 + hop],
          inside: () => {
            stripes(`M-22 ${-53 + hop}L-20 ${-40 + hop}M-6 ${-54 + hop}L-5 ${-41 + hop}`);
            if (c.pattern === 'patches') softOval(c.mark, -14, -42 + hop, 15, 11);
            if (c.pattern === 'spots') softOval(c.mark, -10, -37 + hop, 12, 9);
            softOval(c.belly, 4, -18 + hop, 24, 8);
          },
        },
      );
      ctx.save();
      ctx.translate(25, -45 + hop);
      ctx.rotate(0.45);
      band(0, 14);
      ctx.restore();
      head(37, -65 + hop + s(p) * 2, fast ? 'wide' : 'open', fast ? 0.1 : s(p) * 0.04, 0.92);
      if (fast) strokePath('M-68 -16H-94M-66 -40H-96M-72 -60H-90', '#fff4dcb4', 3.4);
      break;
    }
    case 'dance': case 'shades': {
      const p = t * 6.6;
      const side = still ? 0.75 : Math.sin(p);
      ctx.translate(0, -Math.abs(side) * 8);
      ctx.rotate(side * 0.11);
      tail(`M20 -14Q56 -12 ${52 + side * 9} -50`);
      for (const k of [-1, 1]) {
        const fy = -5 - (k * side > 0 ? 11 : 0);
        furTube(`M${k * 14} -18L${k * 18} ${fy}`, c.fur, 13, 2.0);
        paw(k * 18, fy, 8.5, 5.5);
      }
      furShape('M-25 -12C-33 -44 -20 -70 0 -70C20 -70 33 -44 25 -12Q0 -1 -25 -12Z', c.fur, {
        line: 2.2,
        bounds: [-30, -70, 30, -4],
        inside: () => {
          softOval(c.belly, 0, -32, 16, 21);
          stripes('M-26 -42L-17 -40M26 -42L17 -40');
        },
      });
      band(-61, 18);
      for (const k of [-1, 1]) {
        const up = k * side > 0;
        const hx = k * 42;
        const hy = up ? -88 : -31;
        furTube(`M${k * 20} -56Q${k * 36} ${up ? -64 : -45} ${hx} ${hy}`, c.fur, 12, 2.0);
        paw(hx, hy, 7.5, 6.5);
      }
      head(side * 4.5, -91, act === 'shades' ? 'shades' : 'happy', -side * 0.16);
      break;
    }
    case 'melt':
      tail('M50 -9Q85 -14 89 4');
      furShape(
        `M-61 -6C-65 -23 -32 ${-29 - breath} 5 -28C43 -29 67 -19 64 -4C61 6 42 5 22 4C2 3 -14 6 -34 4C-52 3 -59 1 -61 -6Z`,
        c.fur,
        {
          line: 2.2,
          bounds: [-64, -30, 66, 6],
          inside: () => {
            stripes('M20 -27L18 -14M36 -25L32 -12M50 -20L44 -8');
            if (c.pattern === 'patches') softOval(c.mark, 26, -15, 17, 10);
            if (c.pattern === 'spots') softOval(c.mark, 28, -14, 13, 8);
            ctx.save();
            ctx.globalAlpha *= 0.65;
            softOval(c.belly, 0, 2, 34, 6);
            ctx.restore();
          },
        },
      );
      paw(-46, 1.5, 8.5, 4.5);
      paw(36, 1.5, 8.5, 4.5);
      ctx.save();
      ctx.translate(0, 7);
      head(-30, -29, 'flat', -0.09, 0.94);
      ctx.restore();
      break;
    case 'long':
      tail('M12 -6Q48 -1 45 -35');
      furShape(`M-22 0V${-104 + breath}Q0 -117 22 ${-104 + breath}V0Q0 8 -22 0Z`, c.fur, {
        line: 2.2,
        bounds: [-22, -114, 22, 6],
        inside: () => {
          softOval(c.belly, 0, -52, 12.5, 44);
          stripes('M-22 -78L-12 -75M-22 -58L-12 -55M-22 -38L-12 -35M22 -78L12 -75M22 -58L12 -55M22 -38L12 -35');
          if (c.pattern === 'patches') softOval(c.mark, 12, -62, 12, 16);
          if (c.pattern === 'spots') { softOval(c.mark, -11, -72, 9, 11); softOval(c.mark, 11, -40, 8, 10); }
        },
      });
      band(-96 + breath * 0.7, 19);
      paw(-13, -3, 9.5, 6);
      paw(13, -3, 9.5, 6);
      head(0, -122 + breath, 'wide', 0, 0.94);
      break;
    case 'box': {
      head(0, -61 + breath, 'side', 0);
      const boxInk = '#6e4729';
      furShape('M-50 -36H50L44 2H-44Z', '#cc965c', {
        line: 2.2,
        inkColor: boxInk,
        shade: 5,
        rim: 2,
        bounds: [-50, -36, 50, 2],
        inside: () => {
          ctx.fillStyle = '#b47f47';
          ctx.fillRect(-10, -36, 20, 12);
        },
      });
      furShape('M-50 -36L-68 -21L-58 -15L-44 -26Z', '#e2b379', { line: 2.0, inkColor: boxInk, shade: 2, rim: 2, bounds: [-68, -36, -44, -15] });
      furShape('M50 -36L68 -21L58 -15L44 -26Z', '#e2b379', { line: 2.0, inkColor: boxInk, shade: 2, rim: 2, bounds: [44, -36, 68, -15] });
      strokePath('M-13 -17H13', '#875732', 3.4);
      paw(-20, -36, 9, 6);
      paw(20, -36, 9, 6);
      break;
    }
    case 'laptop': {
      const techInk = '#524b5c';
      furShape('M-60 -10H60L52 2H-52Z', '#c2bcc8', { line: 2.1, inkColor: techInk, shade: 3, rim: 1.8, bounds: [-60, -10, 60, 2] });
      furShape('M-48 -72H48V-12H-48Z', '#dedae3', { line: 2.1, inkColor: techInk, shade: 4, rim: 2, bounds: [-48, -72, 48, -12] });
      furShape('M-40 -64H40V-20H-40Z', '#85bfd6', {
        line: 1.4,
        inkColor: '#567f94',
        shade: 0,
        rim: 0,
        flat: true,
        inside: () => {
          strokePath('M-28 -56L-8 -30M-14 -56L2 -36', '#ffffff48', 5);
        },
      });
      tail('M44 -9Q73 -4 76 -23');
      furShape(
        `M-51 -6C-55 -27 -20 ${-35 - breath} 14 -33C44 -32 56 -19 51 -6C48 2 24 4 0 4C-24 4 -48 2 -51 -6Z`,
        c.fur,
        {
          line: 2.2,
          bounds: [-53, -35, 55, 4],
          inside: () => stripes('M18 -32L14 -20M32 -30L27 -18'),
        },
      );
      paw(-24, -2, 8.5, 5);
      head(-25, -29 + breath, 'shut', -0.15, 0.9);
      break;
    }
    case 'hide': {
      head(0, -47 + breath, 'wide', 0);
      const quiltInk = '#3d4c63';
      furShape(
        'M-69 1C-75 -31 -55 -55 -33 -59C-43 -37 -29 -29 0 -29C29 -29 43 -37 33 -59C55 -55 75 -31 69 1C40 7 -40 7 -69 1Z',
        '#6a84a6',
        {
          line: 2.2,
          inkColor: quiltInk,
          shade: 6,
          rim: 2.6,
          bounds: [-72, -59, 72, 6],
          inside: () => {
            for (const [qx, qy, qc] of [[-46, -22, '#f5d27b'], [-12, -13, '#e49284'], [24, -17, '#f5d27b'], [48, -26, '#e49284']] as const) {
              furShape(`M${qx} ${qy}h14v12h-14Z`, qc, { line: 1.5, inkColor: quiltInk, shade: 0, rim: 0, flat: true });
            }
          },
        },
      );
      break;
    }
    default: {
      const wag = s(t * (dog ? 5.2 : 2.4)) * (dog ? 12 : 8);
      tail(`M25 -10Q60 -6 ${54 + wag} -43`);
      furShape(`M-28 -5C-39 -40 -21 ${-68 - breath} 0 ${-68 - breath}C21 ${-68 - breath} 39 -40 28 -5C18 3 -18 3 -28 -5Z`, c.fur, {
        line: 2.2,
        bounds: [-34, -68, 34, 3],
        inside: () => {
          softOval(c.belly, 0, -33, 14, 21);
          stripes('M-31 -34L-20 -32M-30 -22L-19 -21M31 -34L20 -32M30 -22L19 -21');
          if (c.pattern === 'patches') { softOval(c.mark, 20, -26, 14, 15); softOval('#4d4354', -22, -18, 11, 13); }
          if (c.pattern === 'spots') { softOval(c.mark, -19, -30, 10, 11); softOval(c.mark, 20, -16, 9, 10); }
        },
      });
      paw(-13, -3.5);
      paw(13, -3.5);
      band(-59, 20);
      head(
        0,
        -84 + breath,
        act === 'blep' ? 'blep' : act === 'stare' ? 'wide' : act === 'judge' ? 'flat' : act === 'scream' ? 'scream' : act === 'toast' ? 'happy' : 'open',
        act === 'blep' ? 0.12 : 0,
      );
      if (act === 'toast') {
        ctx.save();
        ctx.translate(0, -146 + breath);
        paintProp(ctx, 'toast', t);
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

/** How the cat acts each meme out, and its primary archival spot ink. */
export const MEME_LOOKS: Record<MotifId, readonly [KittyAct, string]> = {
  blep: ['blep', RISO.teal],
  dance_party: ['dance', RISO.rose],
  emotional_support_loaf: ['loaf', RISO.ochre],
  toast_crimes: ['toast', RISO.terracotta],
  judging: ['judge', RISO.violet],
  low_battery: ['melt', RISO.terracotta],
  meeting_nap: ['laptop', RISO.teal],
  if_it_fits: ['box', RISO.teal],
  zoomies: ['zoom', RISO.ochre],
  buffering: ['buffer', RISO.violet],
  local_cryptid: ['hide', RISO.violet],
  away_2007: ['shades', RISO.rose],
  long_cat: ['long', RISO.rose],
  scream: ['scream', RISO.terracotta],
};

type BackdropStyle = 'arch' | 'sun' | 'horizon' | 'window' | 'diamond' | 'stripe' | 'aura';

const PRINT_ACCENTS: Record<MotifId, { accent: string; backdrop: BackdropStyle }> = {
  blep: { accent: RISO.rose, backdrop: 'arch' },
  dance_party: { accent: RISO.ochre, backdrop: 'sun' },
  emotional_support_loaf: { accent: RISO.terracotta, backdrop: 'arch' },
  toast_crimes: { accent: RISO.ochre, backdrop: 'window' },
  judging: { accent: RISO.rose, backdrop: 'diamond' },
  low_battery: { accent: RISO.violet, backdrop: 'horizon' },
  meeting_nap: { accent: RISO.ochre, backdrop: 'window' },
  if_it_fits: { accent: RISO.terracotta, backdrop: 'diamond' },
  zoomies: { accent: RISO.terracotta, backdrop: 'stripe' },
  buffering: { accent: RISO.teal, backdrop: 'aura' },
  local_cryptid: { accent: RISO.ochre, backdrop: 'horizon' },
  away_2007: { accent: RISO.teal, backdrop: 'stripe' },
  long_cat: { accent: RISO.violet, backdrop: 'arch' },
  scream: { accent: RISO.ochre, backdrop: 'sun' },
};

function drawBackdropShape(
  ctx: CanvasRenderingContext2D,
  style: BackdropStyle,
  fx: number,
  fy: number,
  fw: number,
  fh: number,
) {
  const cx = fx + fw * 0.5;
  ctx.beginPath();
  switch (style) {
    case 'arch': {
      const aw = fw * 0.72;
      const r = aw * 0.5;
      const left = cx - r;
      const right = cx + r;
      const topY = fy + fh * 0.14 + r;
      const botY = fy + fh * 0.92;
      ctx.moveTo(left, botY);
      ctx.lineTo(left, topY);
      ctx.arc(cx, topY, r, Math.PI, 0);
      ctx.lineTo(right, botY);
      ctx.closePath();
      break;
    }
    case 'sun': {
      const r = Math.min(fw, fh) * 0.34;
      ctx.arc(cx, fy + fh * 0.44, r, 0, TAU);
      break;
    }
    case 'horizon': {
      ctx.rect(fx + fw * 0.08, fy + fh * 0.48, fw * 0.84, fh * 0.42);
      ctx.moveTo(cx + fw * 0.24, fy + fh * 0.24);
      ctx.arc(cx + fw * 0.2, fy + fh * 0.24, fw * 0.06, 0, TAU);
      break;
    }
    case 'window': {
      const ww = fw * 0.74;
      const wh = fh * 0.74;
      const wx = cx - ww * 0.5;
      const wy = fy + fh * 0.13;
      const rad = Math.min(ww, wh) * 0.14;
      ctx.moveTo(wx + rad, wy);
      ctx.lineTo(wx + ww - rad, wy);
      ctx.quadraticCurveTo(wx + ww, wy, wx + ww, wy + rad);
      ctx.lineTo(wx + ww, wy + wh);
      ctx.lineTo(wx, wy + wh);
      ctx.lineTo(wx, wy + rad);
      ctx.quadraticCurveTo(wx, wy, wx + rad, wy);
      ctx.closePath();
      break;
    }
    case 'diamond': {
      const rx = fw * 0.39;
      const ry = fh * 0.41;
      const cy = fy + fh * 0.5;
      ctx.moveTo(cx, cy - ry);
      ctx.lineTo(cx + rx, cy);
      ctx.lineTo(cx, cy + ry);
      ctx.lineTo(cx - rx, cy);
      ctx.closePath();
      break;
    }
    case 'stripe': {
      for (const offset of [-0.22, 0.06]) {
        const y0 = fy + fh * (0.42 + offset);
        ctx.moveTo(fx - fw * 0.05, y0 + fh * 0.12);
        ctx.lineTo(fx + fw * 1.05, y0 - fh * 0.14);
        ctx.lineTo(fx + fw * 1.05, y0 - fh * 0.01);
        ctx.lineTo(fx - fw * 0.05, y0 + fh * 0.25);
        ctx.closePath();
      }
      break;
    }
    case 'aura': {
      const r1 = Math.min(fw, fh) * 0.36;
      const r2 = Math.min(fw, fh) * 0.22;
      ctx.arc(cx, fy + fh * 0.5, r1, 0, TAU);
      ctx.moveTo(cx + r2, fy + fh * 0.5);
      ctx.arc(cx, fy + fh * 0.5, r2, 0, TAU);
      break;
    }
  }
}

function drawTrackedCaption(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  maxWidth: number,
  baseSize: number,
  baseTracking: number,
) {
  const upper = text.toUpperCase();
  const makeFont = (size: number) => `600 ${size}px "Avenir Next", "Futura", "DM Sans", "Helvetica Neue", system-ui, sans-serif`;
  let size = baseSize;
  let tracking = baseTracking;
  ctx.font = makeFont(size);
  const natural = ctx.measureText(upper).width;
  const total = natural + Math.max(0, upper.length - 1) * tracking;
  if (total > maxWidth && total > 0) {
    const k = maxWidth / total;
    size *= k;
    tracking *= k;
    ctx.font = makeFont(size);
  }
  const widths = Array.from(upper, (ch) => ctx.measureText(ch).width);
  const fullWidth = widths.reduce((a, b) => a + b, 0) + Math.max(0, upper.length - 1) * tracking;
  let x = cx - fullWidth * 0.5;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < upper.length; i++) {
    ctx.fillText(upper[i], x, cy);
    x += widths[i] + tracking;
  }
}

/** Fills a w by h rectangle at the origin with a collectible West Texas risograph print. */
export function paintMeme(
  ctx: CanvasRenderingContext2D,
  id: MotifId,
  w: number,
  h: number,
  options: { t?: number; words?: boolean; paper?: boolean } = {},
) {
  const [act, primary] = MEME_LOOKS[id];
  const { accent, backdrop } = PRINT_ACCENTS[id];
  const m = { ...MOTIF_CATALOG[id], act, bg: primary };
  const words = options.words ?? true;
  const paper = options.paper ?? true;

  const padX = w * 0.08;
  const padTop = h * 0.08;
  const padBottom = words ? h * 0.22 : h * 0.08;
  const fx = padX;
  const fy = padTop;
  const fw = Math.max(1, w - padX * 2);
  const fh = Math.max(1, h - padTop - padBottom);

  ctx.save();
  if (paper) {
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();

    // Warm archival cream cotton paper.
    ctx.fillStyle = RISO.paper;
    ctx.fillRect(0, 0, w, h);

    // Deterministic cotton paper grain flecks.
    let seed = 0x51a9;
    for (let i = 0; i < id.length; i++) seed = (seed * 33 + id.charCodeAt(i)) | 0;
    const fleck = Math.max(0.7, Math.min(w, h) * 0.0045);
    for (let i = 0; i < 140; i++) {
      seed = (seed * 1664525 + 1013904223) | 0;
      const gx = ((seed >>> 16) / 65536) * w;
      seed = (seed * 1664525 + 1013904223) | 0;
      const gy = ((seed >>> 16) / 65536) * h;
      ctx.fillStyle = (i & 1) === 0 ? 'rgba(57, 44, 54, 0.036)' : 'rgba(255, 253, 246, 0.42)';
      ctx.fillRect(gx, gy, fleck, fleck);
    }

    // Intentional riso offset shadow accent tucked behind the inner art frame.
    const offX = Math.max(1.5, w * 0.013);
    const offY = Math.max(1.5, h * 0.011);
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = accent;
    ctx.fillRect(fx + offX, fy + offY, fw, fh);
    ctx.restore();

    // Inner art frame field + riso screen-print layers.
    ctx.save();
    ctx.beginPath();
    ctx.rect(fx, fy, fw, fh);
    ctx.clip();

    ctx.fillStyle = tint(RISO.paper, primary, 0.14);
    ctx.fillRect(fx, fy, fw, fh);

    // Offset secondary spot-ink backdrop pass (subtle print misregistration).
    ctx.save();
    ctx.translate(offX * 0.85, offY * 0.85);
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = accent;
    drawBackdropShape(ctx, backdrop, fx, fy, fw, fh);
    ctx.fill(backdrop === 'aura' ? 'evenodd' : 'nonzero');
    ctx.restore();

    // Primary spot-ink geometric backdrop.
    ctx.save();
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = primary;
    drawBackdropShape(ctx, backdrop, fx, fy, fw, fh);
    ctx.fill(backdrop === 'aura' ? 'evenodd' : 'nonzero');
    ctx.restore();

    // Subtle diagonal halftone dot screen.
    ctx.save();
    const step = Math.max(5.5, Math.min(fw, fh) * 0.068);
    const dotR = Math.max(0.65, step * 0.145);
    const cx = fx + fw * 0.5;
    const cy = fy + fh * 0.5;
    const span = Math.hypot(fw, fh) * 0.62;
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = RISO.plum;
    ctx.globalAlpha = 0.085;
    for (let y = -span; y <= span; y += step) {
      for (let x = -span; x <= span; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, dotR, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();

    // Crisp editorial inner frame rule.
    ctx.strokeStyle = 'rgba(57, 44, 54, 0.78)';
    ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.0075);
    ctx.strokeRect(fx, fy, fw, fh);
    ctx.restore();
  }

  // Center the redesigned kitty cleanly inside the art frame.
  const boxX = paper ? fx : 0;
  const boxY = paper ? fy : 0;
  const boxW = paper ? fw : w;
  const boxH = paper ? fh : h;
  const isTall = m.act === 'long' || m.act === 'toast' || m.act === 'dance' || m.act === 'shades' || m.act === 'scream';
  const isBuffer = m.act === 'buffer';
  const isBox = m.act === 'box';
  const isLow = m.act === 'loaf' || m.act === 'sleep' || m.act === 'pet' || m.act === 'melt' || m.act === 'laptop';
  const k = isTall
    ? Math.min(boxW / 176, boxH / 214)
    : isBuffer
      ? Math.min(boxW / 178, boxH / 186)
      : isBox
        ? Math.min(boxW / 196, boxH / 176)
        : isLow
          ? Math.min(boxW / 176, boxH / 150)
          : Math.min(boxW / 174, boxH / 172);
  const anchorY = isTall ? 0.90 : isBuffer ? 0.90 : isLow ? 0.80 : 0.88;

  ctx.save();
  if (paper) {
    ctx.beginPath();
    ctx.rect(fx, fy, fw, fh);
    ctx.clip();
  }
  ctx.translate(boxX + boxW * 0.5 - KITTY_BOX.footX * k, boxY + boxH * anchorY - KITTY_BOX.footY * k);
  ctx.scale(k, k);
  paintKitty(ctx, { act: m.act, t: options.t ?? 0.24, still: options.t === undefined, shadow: paper });
  ctx.restore();

  if (paper) {
    ctx.save();
    ctx.strokeStyle = 'rgba(57, 44, 54, 0.78)';
    ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.0075);
    ctx.strokeRect(fx, fy, fw, fh);
    ctx.restore();
  }

  if (words) {
    const matTop = fy + fh;
    const matH = h - matTop;
    const lineSize = Math.min(h * 0.056, matH * 0.31);
    const lineGap = lineSize * 1.32;
    const midY = matTop + matH * 0.52;
    ctx.fillStyle = RISO.plum;
    drawTrackedCaption(ctx, m.top, w * 0.5, midY - lineGap * 0.5, fw * 0.94, lineSize, lineSize * 0.14);
    drawTrackedCaption(ctx, m.bottom, w * 0.5, midY + lineGap * 0.5, fw * 0.94, lineSize, lineSize * 0.14);
  }
  ctx.restore();
}
