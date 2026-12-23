/**
 * The milk pitcher above the cup, its shadow on the coffee and the light that
 * sits on the surface. Each is painted once for a size of cup and then only
 * moved, so a phone never blurs anything while it pours. Lengths are in cup
 * widths, with the pitcher's lip at 0, 0.
 */

export interface JugArt {
  jug: HTMLCanvasElement;
  shadow: HTMLCanvasElement;
  glint: HTMLCanvasElement;
  /** Where the lip is on the jug and shadow sheets. */
  lip: readonly [number, number];
}

const WIDE = 0.44;
const TALL = 0.4;
const LIP = [0.07, 0.13] as const;

type G = CanvasRenderingContext2D;

const body = (g: G) => {
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(0.045, 0.006, 0.07, 0.042);
  g.bezierCurveTo(0.092, 0.082, 0.098, 0.128, 0.116, 0.16);
  g.quadraticCurveTo(0.176, 0.2, 0.236, 0.15);
  g.bezierCurveTo(0.246, 0.09, 0.258, 0.02, 0.256, -0.046);
  g.quadraticCurveTo(0.21, -0.1, 0.13, -0.078);
  g.bezierCurveTo(0.07, -0.06, 0.045, -0.012, 0, 0);
};

const mouth = (g: G) => {
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(0.045, -0.012, 0.064, -0.07, 0.145, -0.084);
  g.bezierCurveTo(0.2, -0.094, 0.253, -0.078, 0.256, -0.046);
  g.bezierCurveTo(0.252, -0.004, 0.16, 0.036, 0.095, 0.028);
  g.quadraticCurveTo(0.052, 0.022, 0, 0);
};

const handle = (g: G) => {
  g.beginPath();
  g.moveTo(0.245, -0.028);
  g.bezierCurveTo(0.345, -0.045, 0.335, 0.11, 0.226, 0.108);
};

function sheet(s: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(WIDE * s);
  canvas.height = Math.ceil(TALL * s);
  const g = canvas.getContext('2d')!;
  g.lineCap = g.lineJoin = 'round';
  return { canvas, g };
}

function paintJug(g: G) {
  const stroke = (width: number, colour: string) => {
    g.lineWidth = width;
    g.strokeStyle = colour;
    g.stroke();
  };
  handle(g);
  stroke(0.03, '#596374');
  stroke(0.02, '#C9CFDA');
  g.save();
  g.translate(-0.003, -0.003);
  handle(g);
  stroke(0.005, '#FFFFFF');
  g.restore();

  // Brushed steel: bands of light down a round side.
  const steel = g.createLinearGradient(0.06, 0.02, 0.26, -0.01);
  for (const [at, colour] of [[0, '#8A95A7'], [0.16, '#F7F9FC'], [0.34, '#A7B0C0'], [0.52, '#E4E8EF'], [0.78, '#7D879A'], [0.93, '#D9DEE7'], [1, '#8C95A6']] as const) {
    steel.addColorStop(at, colour);
  }
  body(g);
  g.fillStyle = steel;
  g.fill();
  stroke(0.004, 'rgba(48, 58, 78, 0.7)');
  // The turned-over foot.
  g.beginPath();
  g.moveTo(0.112, 0.146);
  g.quadraticCurveTo(0.175, 0.184, 0.237, 0.136);
  stroke(0.005, 'rgba(255, 255, 255, 0.75)');

  mouth(g);
  const inside = g.createLinearGradient(0.08, -0.08, 0.16, 0.03);
  inside.addColorStop(0, '#465064');
  inside.addColorStop(1, '#AAB3C2');
  g.fillStyle = inside;
  g.fill();
  // The milk, running out to the lip.
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(0.05, -0.012, 0.085, -0.05, 0.16, -0.052);
  g.bezierCurveTo(0.225, -0.05, 0.235, -0.028, 0.214, -0.012);
  g.bezierCurveTo(0.17, 0.018, 0.11, 0.026, 0.085, 0.022);
  g.quadraticCurveTo(0.048, 0.015, 0, 0);
  g.fillStyle = '#FBF5E9';
  g.fill();
  mouth(g);
  stroke(0.01, '#EEF1F6');
  stroke(0.0035, 'rgba(56, 66, 88, 0.65)');
}

const cache = new Map<number, JugArt>();

/** `s` is the cup's width in pixels. */
export function jugArt(s: number): JugArt {
  const size = Math.round(s);
  const had = cache.get(size);
  if (had) return had;

  const jug = sheet(size);
  jug.g.setTransform(size, 0, 0, size, LIP[0] * size, LIP[1] * size);
  paintJug(jug.g);

  // Only the blur of the silhouette: the shape itself is drawn off the sheet.
  const shade = sheet(size);
  const off = shade.canvas.width * 2;
  shade.g.shadowColor = 'rgba(34, 14, 2, 1)';
  shade.g.shadowBlur = size * 0.04;
  shade.g.shadowOffsetX = off;
  shade.g.setTransform(size, 0, 0, size, LIP[0] * size - off, LIP[1] * size);
  shade.g.fillStyle = shade.g.strokeStyle = '#000';
  body(shade.g);
  shade.g.fill();
  mouth(shade.g);
  shade.g.fill();
  handle(shade.g);
  shade.g.lineWidth = 0.03;
  shade.g.stroke();

  // A window in the surface: one soft patch and two hard little lights.
  const glint = document.createElement('canvas');
  glint.width = glint.height = Math.ceil(size * 0.36);
  const g = glint.getContext('2d')!;
  const mid = glint.width / 2;
  g.translate(mid, mid);
  g.rotate(-0.62);
  g.scale(1, 0.46);
  const soft = g.createRadialGradient(0, 0, 0, 0, 0, mid * 0.94);
  soft.addColorStop(0, 'rgba(255, 253, 246, 0.3)');
  soft.addColorStop(1, 'rgba(255, 253, 246, 0)');
  g.fillStyle = soft;
  g.beginPath();
  g.arc(0, 0, mid * 0.94, 0, Math.PI * 2);
  g.fill();
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(255, 255, 252, 0.75)';
  g.lineWidth = size * 0.016;
  g.beginPath();
  g.arc(0, mid * 0.5, mid * 0.72, -2.25, -1.25);
  g.stroke();
  g.beginPath();
  g.arc(0, mid * 0.5, mid * 0.72, -0.98, -0.9);
  g.stroke();

  const made: JugArt = { jug: jug.canvas, shadow: shade.canvas, glint, lip: [LIP[0] * size, LIP[1] * size] };
  if (cache.size > 2) cache.clear();
  cache.set(size, made);
  return made;
}
