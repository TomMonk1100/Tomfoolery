import { mulberry32 } from '../../lander/rng';
import { STUDY } from '../composition';

export const palette = {
  ink: '#392c36', brick: '#975347', honey: '#ffc077',
  paper: '#fff1d1', mesquite: '#38615a', violet: '#70638a',
} as const;

export type Cubic = readonly [
  x: number, y: number, c1x: number, c1y: number,
  c2x: number, c2y: number, endX: number, endY: number,
];

// The controls on either side meet at the two ends of the stroke. With a
// straight centerline the separation at t = 0.5 is exactly the requested width.
export function taperedEdges([x, y, ax, ay, bx, by, u, v]: Cubic, width: number) {
  const offset = (dx: number, dy: number) => {
    const length = Math.hypot(dx, dy);
    const amount = length ? width * 2 / (3 * length) : 0;
    return [-dy * amount, dx * amount];
  };
  const [a, b] = offset(bx - x, by - y);
  const [c, d] = offset(u - ax, v - ay);
  return [
    [ax + a, ay + b, bx + c, by + d, u, v],
    [bx - c, by - d, ax - a, ay - b, x, y],
  ] as const;
}

const SIDE = 192;

// Wrap every dab across the tile boundary, including the ends of long fibres.
export function paperPixels(seed: number) {
  const random = mulberry32(seed);
  const pixels = new Uint8ClampedArray(SIDE * SIDE * 4);
  function dab(x: number, y: number, light: boolean, alpha: number) {
    const i = ((x + SIDE) % SIDE + (y + SIDE) % SIDE * SIDE) * 4;
    pixels[i] = light ? 255 : 41;
    pixels[i + 1] = light ? 227 : 25;
    pixels[i + 2] = light ? 178 : 44;
    pixels[i + 3] = alpha;
  }
  for (let y = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++) dab(x, y, random() < 0.44, random() * 106);
  }
  for (let i = 0; i < 1350; i++) {
    const x = Math.floor(random() * SIDE);
    const y = Math.floor(random() * SIDE);
    const length = 2 + random() ** 3 * 14;
    const light = random() < 0.41;
    const slope = random() * 0.42 - 0.21;
    for (let j = 0; j < length; j++) {
      if (random() > 0.24) dab(x + j, y + Math.round(j * slope), light, 40 + random() * 154);
    }
  }
  return pixels;
}

let paper: HTMLCanvasElement | undefined;
function paperTile() {
  if (!paper) {
    paper = document.createElement('canvas');
    paper.width = paper.height = SIDE;
    const ctx = paper.getContext('2d')!;
    const image = ctx.createImageData(SIDE, SIDE);
    image.data.set(paperPixels(STUDY.seed));
    ctx.putImageData(image, 0, 0);
  }
  return paper;
}

export function tools(ctx: CanvasRenderingContext2D) {
  let pattern: CanvasPattern | null = null;
  function ink(color: string, width: number, curve: Cubic) {
    const [out, back] = taperedEdges(curve, width);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(curve[0], curve[1]);
    ctx.bezierCurveTo(...out);
    ctx.bezierCurveTo(...back);
    ctx.fill();
  }

  // The pattern is sampled in the current object's coordinates, before Pixi
  // ever sees the plane. Resizing a view never re-rolls a brush mark.
  function grain(path: string, opacity: number) {
    ctx.save();
    pattern ??= ctx.createPattern(paperTile(), 'repeat')!;
    ctx.fillStyle = pattern;
    ctx.globalAlpha *= opacity;
    ctx.fill(new Path2D(path));
    ctx.restore();
  }

  function contact(x: number, y: number, rx: number, ry: number, angle = 0, opacity = 0.72) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(rx, ry);
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    shade.addColorStop(0, '#211524');
    shade.addColorStop(0.52, '#281a29c4');
    shade.addColorStop(1, '#33223500');
    ctx.globalAlpha *= opacity;
    ctx.fillStyle = shade;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  // Broken, parallel bristles. Call within a clipped surface for larger washes.
  function dryBrush(seed: number, color: string, x: number, y: number, length: number, breadth: number, angle = 0) {
    const random = mulberry32(STUDY.seed ^ seed);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    for (let i = 0; i < breadth * 2; i++) {
      const dy = (random() - 0.5) * breadth;
      const start = random() * length * 0.55;
      const span = (length - start) * (0.12 + random() * 0.88);
      ink(color, 0.4 + random() * 1.2, [start, dy, start + span * 0.3, dy - 1, start + span * 0.7, dy + 1, start + span, dy]);
    }
    ctx.restore();
  }

  return { ink, grain, contact, dryBrush };
}
