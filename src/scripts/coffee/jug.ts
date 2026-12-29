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

// A little enamel shop cat on the front, drawn for a 25 px face.
// The tilt follows the steel rather than the upright page.
function shopCat(g: G) {
  g.save();
  g.translate(.163, .096);
  g.transform(.00091, -.00012, .00016, .00091, 0, 0);
  const coat = g.createLinearGradient(-36, 0, 33, 0);
  coat.addColorStop(0, '#123635');
  coat.addColorStop(.52, '#24605b');
  coat.addColorStop(1, '#112c32');
  g.beginPath();
  g.moveTo(-32,-4);
  g.quadraticCurveTo(-34,-21,-29,-34);
  g.quadraticCurveTo(-25,-37,-11,-20);
  g.quadraticCurveTo(0,-23,11,-20);
  g.quadraticCurveTo(27,-37,30,-34);
  g.quadraticCurveTo(35,-22,32,-4);
  g.bezierCurveTo(43,32,-43,32,-32,-4);
  g.closePath();
  g.lineWidth=3;
  g.strokeStyle='#fdf4d9';
  g.stroke();
  g.fillStyle=coat;
  g.fill();
  for (const side of [-1,1]) {
    g.save();
    g.scale(side,1);
    g.fillStyle='#e89c6e';
    g.beginPath();
    g.moveTo(17,-18);
    g.lineTo(27,-28);
    g.lineTo(28,-13);
    g.fill();
    g.strokeStyle='#fff6d8';
    g.lineWidth=3.8;
    g.beginPath();
    g.moveTo(7,-5);
    g.quadraticCurveTo(14,3,21,-6);
    g.stroke();
    g.beginPath();
    g.moveTo(0,6);
    g.quadraticCurveTo(4,13,9,7);
    g.lineWidth=2.2;
    g.stroke();
    g.restore();
  }
  g.fillStyle='#ffc47c';
  g.beginPath();
  g.moveTo(-4,2);
  g.quadraticCurveTo(0,0,4,2);
  g.quadraticCurveTo(0,11,-4,2);
  g.fill();
  g.restore();
}

function paintJug(g: G) {
  const stroke = (width: number, colour: string | CanvasGradient) => {
    g.lineWidth = width;
    g.strokeStyle = colour;
    g.stroke();
  };
  handle(g);
  const strap = g.createLinearGradient(.25, -.027, .292, .1);
  strap.addColorStop(0, '#34404b');
  strap.addColorStop(.2, '#fffef5');
  strap.addColorStop(.35, '#c2cfda');
  strap.addColorStop(.42, '#515863');
  strap.addColorStop(.5, '#342b2d');
  strap.addColorStop(.76, '#b99271');
  strap.addColorStop(1, '#514137');
  stroke(.03, '#352f30');
  stroke(.026, strap);
  stroke(.018, '#13152144');
  g.save();
  g.translate(-0.0025, -0.0025);
  handle(g);
  stroke(0.0025, 'rgba(255, 255, 255, 0.65)');
  g.restore();

  // Brushed stainless steel: smooth anisotropic bands down the curved body.
  const steel = g.createLinearGradient(0.055, 0.02, 0.262, -0.012);
  for (const [at, colour] of [
    [0, '#3e4448'],
    [.068, '#818b95'],
    [.13, '#e9e9e7'],
    [.18, '#fffdf4'],
    [.195, '#d0d7da'],
    [.24, '#e5ebec'],
    [.34, '#979b9d'],
    [.396, '#777c82'],
    [.415, '#b8bcc1'],
    [.58, '#fbf8ed'],
    [.62, '#e4e7e8'],
    [.72, '#929da9'],
    [.76, '#505762'],
    [.84, '#333741'],
    [.87, '#625e5a'],
    [.9, '#e3dfd5'],
    [.96, '#afb7be'],
    [1, '#4f565d'],
  ] as const) {
    steel.addColorStop(at, colour);
  }
  body(g);
  g.fillStyle = steel;
  g.fill();

  g.save();
  body(g);
  g.clip();
  // The counter and the window reflected in the rounded belly.
  const counter = g.createLinearGradient(.16,.054,.17,.175);
  counter.addColorStop(0,'#473b3400');
  counter.addColorStop(.49,'#63361333');
  counter.addColorStop(.75,'#a4602773');
  counter.addColorStop(1,'#3a231bc9');
  g.fillStyle = counter;
  g.beginPath();
  g.moveTo(.064,.05);
  g.bezierCurveTo(.138,.12,.178,.073,.27,.074);
  g.lineTo(.27,.19);
  g.lineTo(.064,.19);
  g.fill();
  for (let i=0; i<63; i++) {
    const y=.0025*i;
    g.beginPath();
    g.moveTo(.064,y);
    g.quadraticCurveTo(.144,.05+y,.26,y-.02);
    stroke(.00054,i%3 === 0 ? '#20140c1a' : '#ffffff29');
  }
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

  shopCat(g);

  // Crisp rim bevel and turned-over foot.
  body(g);
  stroke(0.0038, 'rgba(42, 52, 70, 0.68)');
  g.beginPath();
  g.moveTo(0.112, 0.146);
  g.quadraticCurveTo(0.175, 0.184, 0.237, 0.136);
  stroke(.009, '#51403c73');
  stroke(.0034, steel);
  // Refined spout lip bevel highlight.
  g.beginPath();
  g.moveTo(0.004, 0.001);
  g.quadraticCurveTo(0.044, 0.006, 0.068, 0.039);
  stroke(0.0032, 'rgba(255, 252, 246, 0.55)');

  mouth(g);
  const inside = g.createLinearGradient(0.075, -0.085, 0.165, 0.03);
  inside.addColorStop(0, '#29313a');
  inside.addColorStop(.3, '#4d5760');
  inside.addColorStop(.45, '#b9c3c6');
  inside.addColorStop(.56, '#eee8da');
  inside.addColorStop(.65, '#605b56');
  inside.addColorStop(.8, '#413833');
  inside.addColorStop(1, '#aba29a');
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
  stroke(.003, '#fff7ebaf');
  // Tiny pinholes collect at the far side where the foam touches steel.
  for (let i = 0; i < 28; i++) {
    const t = Math.sin(i * 43) * .72 - .65;
    const r = .0011 + .0012 * Math.cos(i * 19.7) ** 6;
    const x = .158 + (.059 + .003 * Math.sin(i * 1.5)) * Math.cos(t);
    const y = -.032 + (.014 + .004 * Math.cos(i * 9.6)) * Math.sin(t);
    g.beginPath();
    g.ellipse(x, y, r, r * .72, -.2, 0, 2 * Math.PI);
    g.fillStyle = '#fffcf5';
    g.fill();
    stroke(.0007, '#b4997559');
  }
  // Soft meniscus sheen along the curved milk edge.
  g.beginPath();
  g.moveTo(0.036, -0.01);
  g.bezierCurveTo(0.074, -0.032, 0.118, -0.048, 0.176, -0.047);
  stroke(0.0028, 'rgba(255, 255, 255, 0.65)');

  // Refined mouth & spout rim bevel.
  mouth(g);
  stroke(.009, '#232832ab');
  stroke(.0065, steel);
  stroke(.0019, '#fffffff5');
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
