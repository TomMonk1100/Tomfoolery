/** A still life around the finished cup, in 1080 px photo coordinates. */
type Pen = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
const tau = Math.PI * 2;

function ramp(g: CanvasGradient, ...colors: string[]) {
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

function oval(c: Pen, x: number, y: number, w: number, h: number, fill: Paint) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, tau);
  c.fill();
}

function block(c: Pen, x: number, y: number, w: number, h: number, r: number, fill: Paint) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
}

function shade(c: Pen, n = 0) {
  c.shadowColor = n ? '#160a04a1' : 'transparent';
  c.shadowBlur = n;
  c.shadowOffsetX = n * 0.48;
  c.shadowOffsetY = n * 0.82;
}

function keyboard(c: Pen, night: boolean) {
  c.save();
  c.translate(760, -67);
  c.rotate(-0.27);
  shade(c, 22);
  block(c, 0, -10, 505, 305, 25, '#142126');
  shade(c);
  block(c, 0, -17, 505, 305, 25, ramp(c.createLinearGradient(0, 0, 200, 280), '#98c2b9', '#347782', '#2e5762'));
  block(c, 10, -8, 480, 284, 16, night ? '#44e0de' : '#102b34');
  const keys = [['A','S','D','F','G'], ['Z','X','C','V','B'], ['ctrl','alt','']];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < (row === 2 ? 3 : 5); col++) {
      const x = 14 + col * 88;
      const y = 9 + row * 88;
      const w = row === 2 && col === 2 ? 292 : 83;
      const cream = row === 2;
      block(c, x, y, w, 85, 10, cream ? '#8f8371' : '#103744');
      const coral = row === 2 && !col;
      const colors = coral ? ['#ffc49a', '#ec8058', '#aa472c'] :
        cream ? ['#fff7e3', '#e8e1c8', '#c7bca8'] : ['#69b6b6', '#327f85', '#214f5c'];
      block(c, x, y, w, 79, 10, ramp(c.createLinearGradient(x, y, x + 40, y + 82), ...colors));
      block(c, x + 6, y + 3, w - 12, 65, 10, ramp(c.createLinearGradient(x, y, x + 20, y + 60), colors[1], colors[0]));
      c.fillStyle = cream ? '#483831' : '#e2fcf0';
      c.font = cream ? 'bold 19px sans-serif' : 'bold 24px sans-serif';
      c.fillText(keys[row][col], x + 16, y + 32);
    }
  }
  if (night) {
    // The keyboard lights spill along the lower lip of the case.
    c.shadowBlur = 15;
    c.shadowColor = '#00eaff';
    block(c, 25, 276, 440, 2, 1, '#90ffff');
  }
  c.restore();
}

function plant(c: Pen, random: () => number) {
  c.save();
  c.translate(91, 85);
  shade(c, 35);
  oval(c, 0, 0, 126, 126, ramp(c.createLinearGradient(-90, -110, 90, 90), '#ffe3bc', '#d28f52', '#64321e'));
  shade(c);
  oval(c, 0, 0, 112, 112, '#38221a');
  for (let i = 0; i < 470; i++) {
    const a = random() * tau;
    const r = Math.sqrt(random()) * 107;
    oval(c, r * Math.cos(a), r * Math.sin(a), 1 + random() * 4, 3, random() > 0.95 ? '#d8c398' : '#92603972');
  }
  // Successive fleshy leaves spiral inward. Each side of the central fold
  // picks up a different part of the window.
  for (let i = 0; i < 35; i++) {
    c.rotate(2.4);
    c.save();
    const s = (1 - i / 41) * (0.91 + 0.17 * random());
    c.scale(s, s);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(-20, -35, -63, -96, 0, -155);
    c.bezierCurveTo(45, -111, 38, -69, 0, 0);
    shade(c, 11 * s);
    c.fillStyle = ramp(c.createLinearGradient(0, -155, 7, -21), '#f4ac7b', '#9eb579', '#659670', '#274c42');
    c.fill();
    shade(c);
    c.fillStyle = ramp(c.createLinearGradient(-33, 0, 32, 0), '#efffa15e', '#c4ea9760', '#20453235', '#172d2555', '#ffffdf6a');
    c.fill();
    c.restore();
  }
  c.restore();
}

function paper(c: Pen) {
  c.save();
  c.translate(-90, 898);
  c.rotate(-0.31);
  shade(c, 15);
  block(c, 0, 0, 320, 400, 12, '#233d42');
  shade(c);
  block(c, 0, -8, 313, 400, 10, '#a5937e');
  block(c, 0, -15, 312, 400, 9, ramp(c.createLinearGradient(20, 0, 220, 340), '#fff5d9', '#e4d7be'));
  for (let i = 44; i < 377; i += 29) block(c, 14, i, 280, 1, 0, '#79969585');
  for (let x = 25; x < 301; x += 29) {
    oval(c, x, 3, 5, 6, '#35271b');
    block(c, x - 3, -29, 7, 34, 3, ramp(c.createLinearGradient(x - 3, 0, x + 4, 0), '#65584d', '#fff4c5', '#382a23'));
  }
  // A trial swirl scribbled on the pad before pouring.
  c.beginPath();
  c.moveTo(126, 108);
  c.bezierCurveTo(72, 77, 99, 44, 120, 72);
  c.bezierCurveTo(136, 37, 169, 72, 126, 108);
  c.bezierCurveTo(95, 90, 88, 57, 110, 63);
  c.moveTo(81, 126);
  c.quadraticCurveTo(125, 113, 163, 112);
  c.lineTo(103, 124);
  c.strokeStyle = '#445166ad'; c.lineWidth = 2.4; c.stroke();
  c.translate(278, 46);
  c.rotate(0.88);
  shade(c, 9);
  block(c, -14, 49, 28, 340, 2, '#b06113');
  shade(c);
  c.beginPath();
  c.moveTo(0, 0); c.lineTo(-14, 52); c.lineTo(14, 52); c.closePath();
  c.fillStyle = ramp(c.createLinearGradient(-14, 0, 14, 0), '#b28964', '#ffdfa9', '#bc9060');
  c.fill();
  c.save();
  c.clip();
  block(c, -6, 0, 12, 13, 1, '#29363b');
  c.restore();
  block(c, -14, 51, 28, 350, 1, ramp(c.createLinearGradient(-14, 0, 14, 0), '#ffe493', '#ffc432', '#c9720b'));
  c.restore();
}

function kitten(c: Pen) {
  c.save();
  c.translate(962, 978);
  c.rotate(-0.13);
  const porcelain = (x: number, y: number, r: number) =>
    ramp(c.createRadialGradient(x - r * 0.2, y - r * 0.32, 3, x, y, r), '#fffdf3', '#f7e6c6', '#ba8559');
  shade(c, 19);
  oval(c, 0, 38, 61, 68, porcelain(0, 38, 75));
  oval(c, 0, -29, 88, 71, '#94532c');
  shade(c);
  for (const d of [-1, 1]) {
    c.save();
    c.scale(d, 1);
    c.beginPath();
    c.moveTo(20, -86);
    c.quadraticCurveTo(99, -171, 81, -44);
    c.fillStyle = '#d5813d'; c.fill();
    c.beginPath(); c.moveTo(37, -82);
    c.quadraticCurveTo(80, -128, 72, -57);
    c.fillStyle = '#f1ac88'; c.fill();
    c.restore();
  }
  oval(c, 0, 37, 55, 15, '#c9562f');
  oval(c, 0, -30, 88, 71, porcelain(0, -30, 89));
  for (const d of [-1, 1]) {
    oval(c, d * 35, -28, 10, 12, '#281c19');
    oval(c, d * 35 - 3, -32, 3, 3, '#fff9e4');
    oval(c, d * 53, -8, 10, 5, '#f1ac88');
    shade(c, 5);
    oval(c, d * 38, 65, 23, 25, porcelain(d * 38, 65, 26));
    shade(c);
    for (const x of [-6, 5]) {
      c.beginPath(); c.moveTo(d * 38 + x, 87); c.lineTo(d * 38 + x, 75);
      c.strokeStyle = '#ae754a'; c.lineWidth = 1.7; c.stroke();
    }
    for (const y of [-12, -3]) {
      c.beginPath(); c.moveTo(d * 60, y); c.lineTo(d * 77, y + (y + 8) * 0.8);
      c.strokeStyle = '#79472c'; c.lineWidth = 2.5; c.stroke();
    }
    c.beginPath();
    c.moveTo(0, -12); c.quadraticCurveTo(d * 11, 2, d * 18, -12);
    c.strokeStyle = '#523425'; c.lineWidth = 3; c.stroke();
  }
  oval(c, 0, -16, 6, 4, '#794031');
  c.beginPath();
  c.ellipse(0, -28, 77, 62, 0, 3.62, 4.05);
  c.strokeStyle = '#ffffffad'; c.lineWidth = 4; c.lineCap = 'round'; c.stroke();
  for (const i of [-1, 0, 1]) oval(c, i * 18, i ? -83 : -81, 6, i ? 13 : 20, '#c27635');
  oval(c, 0, 54, 16, 16, ramp(c.createLinearGradient(-12, 42, 12, 66), '#ffd84b', '#fff9ac', '#b77217'));
  oval(c, 0, 59, 4, 4, '#642d13');
  c.restore();
}

// A fine copper wire and little pools of lamp light around the edge.
function lights(c: Pen) {
  const bulbs = [[184, -16], [274, 41], [362, 62], [449, 41], [540, 25], [649, 50], [737, 43], [810, -14]];
  c.beginPath();
  for (const [i, [x, y]] of bulbs.entries()) {
    if (!i) c.moveTo(x, y);
    else {
      const [prevX, prevY] = bulbs[i - 1];
      c.quadraticCurveTo((prevX + x) / 2, (prevY + y) / 2 + 12, x, y);
    }
  }
  c.lineWidth = 3;
  c.strokeStyle = '#1c1814';
  c.stroke();
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const [x, y] of bulbs) {
    const light = c.createRadialGradient(x, y, 0, x, y, 108);
    for (const [pos, color] of [[0, '#ffffee'], [0.066, '#ffefae'], [0.09, '#ffb33a97'], [0.2, '#ff9a2763'], [0.46, '#ff891827'], [1, '#f9841800']] as const)
      light.addColorStop(pos, color);
    oval(c, x, y, 108, 108, light);
  }
  c.restore();
}

let cachedDay: HTMLCanvasElement | null = null;
let cachedNight: HTMLCanvasElement | null = null;
let cachedWood: { data: ImageData; seed: number } | null = null;

function makeRand(initialSeed: number) {
  let seed = initialSeed;
  return {
    next: () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    seed: () => seed,
  };
}

function getWood(c: Pen): { data: ImageData; seed: number } {
  if (cachedWood) return cachedWood;
  const rng = makeRand(1915);
  const wood = c.createImageData(1080, 1080);
  const tones = Float32Array.from({ length: 2048 }, () => rng.next() - 0.5);
  for (let y = 0; y < 1080; y++) {
    for (let x = 0; x < 1080; x++) {
      // The centre of the desk is hidden beneath the saucer.
      if ((x - 540) ** 2 + (y - 540) ** 2 < 395 ** 2) continue;
      const p = (1080 * y + x) * 4;
      const v = y + x * 0.14 + 12 * Math.sin(x / 155 + y / 90);
      const g = v + 4 * Math.cos(v / 16 + x / 90);
      const t = 18 * Math.sin(g / 8) + tones[Math.floor(g) & 2047] * 21 +
        tones[Math.floor(v / 12) & 2047] * 22 + (rng.next() - 0.5) * 17;
      wood.data[p] = 128 + t;
      wood.data[p + 1] = 77 + 0.73 * t;
      wood.data[p + 2] = 43 + 0.53 * t;
      wood.data[p + 3] = 255;
    }
  }
  cachedWood = { data: wood, seed: rng.seed() };
  return cachedWood;
}

function paintBackdrop(c: Pen, night: boolean): void {
  const wood = getWood(c);
  const rng = makeRand(wood.seed);
  c.putImageData(wood.data, 0, 0);
  plant(c, rng.next);
  keyboard(c, night);
  paper(c);
  kitten(c);
  if (night) {
    c.fillStyle = ramp(c.createRadialGradient(440, 470, 260, 485, 525, 790), '#451b184a', '#24163498', '#0e152e76');
  } else {
    c.fillStyle = ramp(c.createLinearGradient(110, 50, 1050, 530), '#ffe9b133', '#fffad40a', '#3d1c1336');
  }
  c.fillRect(0, 0, 1080, 1080);

  // Soft contact shadow grounding the saucer on the desk surface.
  const saucerShadow = c.createRadialGradient(548, 552, 392, 548, 552, 448);
  saucerShadow.addColorStop(0, '#16070224');
  saucerShadow.addColorStop(0.55, '#1607020f');
  saucerShadow.addColorStop(1, '#16070200');
  oval(c, 548, 552, 448, 448, saucerShadow);

  if (night) {
    lights(c);
    // A small pool of lamplight picks out the kitten near the handle.
    c.save();
    c.globalCompositeOperation = 'lighter';
    oval(c, 926, 929, 168, 168, ramp(c.createRadialGradient(926, 929, 0, 926, 929, 168),
      '#ffab5a37', '#ff8b4519', '#fc783300'));
    c.restore();
  }
}

function getBackdrop(night: boolean): HTMLCanvasElement | null {
  const existing = night ? cachedNight : cachedDay;
  if (existing) return existing;
  if (typeof document === 'undefined') return null;
  const offscreen = document.createElement('canvas');
  offscreen.width = 1080;
  offscreen.height = 1080;
  const ctx = offscreen.getContext('2d');
  if (!ctx) return null;
  paintBackdrop(ctx, night);
  if (night) cachedNight = offscreen;
  else cachedDay = offscreen;
  return offscreen;
}

export function frameDesk(c: Pen, cup: HTMLCanvasElement, night: boolean) {
  const backdrop = getBackdrop(night);
  if (backdrop) {
    c.drawImage(backdrop, 0, 0);
  } else {
    paintBackdrop(c, night);
  }
  c.imageSmoothingQuality = 'high';
  c.drawImage(cup, 100, 100, 880, 880);
  if (night) {
    c.fillStyle = ramp(c.createRadialGradient(412, 290, 55, 556, 484, 663), '#ffca7327', '#b45b2009', '#19173259');
  } else {
    const light = c.createLinearGradient(0, 0, 1080, 460);
    for (const t of [0.16, 0.76]) {
      light.addColorStop(t - 0.05, '#42252400');
      light.addColorStop(t, '#421b1720');
      light.addColorStop(t + 0.05, '#42252400');
    }
    c.fillStyle = light;
  }
  c.fillRect(0, 0, 1080, 1080);
}
