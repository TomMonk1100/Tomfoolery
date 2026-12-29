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
  stroke(0.03, '#4f596a');
  stroke(0.02, '#cdd3de');
  g.save();
  g.translate(-0.0025, -0.0025);
  handle(g);
  stroke(0.0045, 'rgba(255, 255, 255, 0.85)');
  g.restore();

  // Brushed stainless steel: smooth anisotropic bands down the curved body.
  const steel = g.createLinearGradient(0.055, 0.02, 0.262, -0.012);
  for (const [at, colour] of [
    [0, '#7c8799'],
    [0.09, '#c7cfd9'],
    [0.17, '#f7f9fc'],
    [0.25, '#d8dfe9'],
    [0.36, '#a4aebf'],
    [0.48, '#dde3ec'],
    [0.57, '#eef2f7'],
    [0.68, '#9aa4b6'],
    [0.8, '#778194'],
    [0.92, '#d1d7e2'],
    [1, '#8690a2'],
  ] as const) {
    steel.addColorStop(at, colour);
  }
  body(g);
  g.fillStyle = steel;
  g.fill();

  g.save();
  body(g);
  g.clip();
  // Soft vertical curvature shading and warm golden-amber coffee bounce along the lower spout belly.
  const vertical = g.createLinearGradient(0.14, -0.08, 0.16, 0.19);
  vertical.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
  vertical.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
  vertical.addColorStop(1, 'rgba(32, 40, 56, 0.24)');
  g.fillStyle = vertical;
  g.fillRect(-0.02, -0.12, 0.3, 0.34);

  const bounce = g.createRadialGradient(0.105, 0.145, 0.008, 0.118, 0.135, 0.135);
  bounce.addColorStop(0, 'rgba(224, 146, 66, 0.3)');
  bounce.addColorStop(0.45, 'rgba(198, 114, 44, 0.15)');
  bounce.addColorStop(0.8, 'rgba(176, 94, 34, 0.04)');
  bounce.addColorStop(1, 'rgba(176, 94, 34, 0)');
  g.fillStyle = bounce;
  g.fillRect(-0.02, -0.02, 0.3, 0.24);
  g.restore();

  // Crisp rim bevel and turned-over foot.
  body(g);
  stroke(0.0038, 'rgba(42, 52, 70, 0.68)');
  g.beginPath();
  g.moveTo(0.112, 0.146);
  g.quadraticCurveTo(0.175, 0.184, 0.237, 0.136);
  stroke(0.0046, 'rgba(255, 255, 255, 0.72)');
  // Refined spout lip bevel highlight.
  g.beginPath();
  g.moveTo(0.004, 0.001);
  g.quadraticCurveTo(0.044, 0.006, 0.068, 0.039);
  stroke(0.0032, 'rgba(255, 252, 246, 0.55)');

  mouth(g);
  const inside = g.createLinearGradient(0.075, -0.085, 0.165, 0.03);
  inside.addColorStop(0, '#3c4658');
  inside.addColorStop(0.52, '#7d889b');
  inside.addColorStop(1, '#b6bfcd');
  g.fillStyle = inside;
  g.fill();

  // Silky milk meniscus inside the jug mouth with soft warm-ivory shading.
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(0.05, -0.012, 0.085, -0.05, 0.16, -0.052);
  g.bezierCurveTo(0.225, -0.05, 0.235, -0.028, 0.214, -0.012);
  g.bezierCurveTo(0.17, 0.018, 0.11, 0.026, 0.085, 0.022);
  g.quadraticCurveTo(0.048, 0.015, 0, 0);
  const milk = g.createRadialGradient(0.12, -0.012, 0.01, 0.135, -0.016, 0.135);
  milk.addColorStop(0, '#fffdf8');
  milk.addColorStop(0.62, '#fbf2e3');
  milk.addColorStop(1, '#ecdbc2');
  g.fillStyle = milk;
  g.fill();
  // Soft meniscus sheen along the curved milk edge.
  g.beginPath();
  g.moveTo(0.036, -0.01);
  g.bezierCurveTo(0.074, -0.032, 0.118, -0.048, 0.176, -0.047);
  stroke(0.0028, 'rgba(255, 255, 255, 0.65)');

  // Refined mouth & spout rim bevel.
  mouth(g);
  stroke(0.009, '#eef1f6');
  stroke(0.0034, 'rgba(48, 58, 78, 0.64)');
  g.beginPath();
  g.moveTo(0.003, -0.001);
  g.bezierCurveTo(0.046, -0.013, 0.068, -0.066, 0.145, -0.082);
  stroke(0.0028, 'rgba(255, 255, 255, 0.78)');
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

  // Gentle translucent window sheen on the liquid surface (Canvas 2D fallback).
  const glint = document.createElement('canvas');
  glint.width = glint.height = Math.ceil(size * 0.36);
  const g = glint.getContext('2d')!;
  const mid = glint.width / 2;
  g.translate(mid, mid);
  g.rotate(-0.62);
  g.scale(1, 0.46);
  const soft = g.createRadialGradient(0, 0, 0, 0, 0, mid * 0.94);
  soft.addColorStop(0, 'rgba(255, 253, 246, 0.22)');
  soft.addColorStop(0.45, 'rgba(255, 252, 242, 0.1)');
  soft.addColorStop(0.78, 'rgba(255, 252, 242, 0.025)');
  soft.addColorStop(1, 'rgba(255, 253, 246, 0)');
  g.fillStyle = soft;
  g.beginPath();
  g.arc(0, 0, mid * 0.94, 0, Math.PI * 2);
  g.fill();

  const pane = g.createRadialGradient(-mid * 0.12, -mid * 0.14, 0, -mid * 0.1, -mid * 0.1, mid * 0.48);
  pane.addColorStop(0, 'rgba(255, 255, 252, 0.16)');
  pane.addColorStop(0.6, 'rgba(255, 254, 248, 0.05)');
  pane.addColorStop(1, 'rgba(255, 254, 248, 0)');
  g.fillStyle = pane;
  g.beginPath();
  g.arc(-mid * 0.1, -mid * 0.1, mid * 0.48, 0, Math.PI * 2);
  g.fill();

  const made: JugArt = { jug: jug.canvas, shadow: shade.canvas, glint, lip: [LIP[0] * size, LIP[1] * size] };
  cache.set(size, made);
  if (cache.size > 3) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  return made;
}
