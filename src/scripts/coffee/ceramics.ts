/**
 * Static back and front plates for the pour canvas. Both share a 1000 unit
 * coordinate system, with the liquid at (500, 500) and a radius of 355.
 * Bake once at display resolution, independently of the fluid solver.
 */
type Context = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
type Stops = [number, string][];
const tau = 2 * Math.PI;

const glazes = {
  ivory: ['#fffdf4', '#f4ede1', '#d6c7b5', '#928172', '#493124'],
  jade: ['#c3dfca', '#71a297', '#3e746d', '#234447', '#182528'],
  blue: ['#95c3d8', '#40789a', '#235175', '#122d49', '#101b2c'],
  dark: ['#685c54', '#4a413b', '#362f2b', '#221d1a', '#120f0d'],
};

function sequence() {
  let seed = 64139;
  return () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
}

function gradient(g: CanvasGradient, stops: Stops) {
  for (const [position, color] of stops) g.addColorStop(position, color);
  return g;
}

function disc(c: Context, r: number, fill: Paint, x = 0, y = 0) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fillStyle = fill;
  c.fill();
}

// The grain follows curved growth bands cut at a shallow angle. Sample only
// exposed wood. Darker fibres are broken up by a separate, shorter pore field.
function walnut(c: Context, n: number) {
  const frame = c.createImageData(n, n);
  const pixels = frame.data;
  const rand = sequence();
  const grain = Float32Array.from({ length: 2048 }, () => rand() - 0.5);
  const lookup = (v: number) => {
    const i = Math.floor(v);
    const t = v - i;
    return grain[i & 2047] * (1 - t) + grain[(i + 1) & 2047] * t;
  };
  for (let j = 0; j < n; j++) {
    const y = (j + 0.5) * 1000 / n - 500;
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * 1000 / n - 500;
      if (x * x + y * y < 450 * 450) continue;
      const u = x - 0.24 * y;
      const v = y + 0.24 * x;
      const w = v + 17 * Math.sin(u / 168 + v / 95) + 4 * Math.sin(u / 60 - v / 42);
      const g = w + 0.9 * Math.sin(w / 3 + u / 105) + lookup(u / 19);
      const fibre = lookup(g * 0.53 + 20) * 24 + lookup(g * 0.19) * 14;
      const pore = Math.max(0, lookup(g * 1.2 + 92) + lookup(u / 7 + g * 2.5) - 0.4);
      const ring = Math.sin(w * 0.24 + 3 * lookup(w / 26));
      const body = 33 * lookup(w / 65) + 22 * lookup(w / 22) + 11 * ring;
      const lighting = 0.95 - (x + y) * 0.00021 + 0.07 * Math.sin((x - y * 0.42) / 92);
      const shade = (body + fibre - pore * 55 + 17 * (rand() - 0.5)) * lighting;
      const p = (j * n + i) * 4;
      pixels[p] = 126 * lighting + shade;
      pixels[p + 1] = 77 * lighting + shade * 0.81;
      pixels[p + 2] = 45 * lighting + shade * 0.57;
      pixels[p + 3] = 255;
    }
  }
  c.putImageData(frame, 0, 0);
}

// A turning tool leaves shallow ridges. Each ring shares a slight wobble
// from the potter's wheel, but the glaze pools differently in each groove.
function thrown(c: Context, dark: string, matte: boolean) {
  c.save();
  const rand = sequence();
  const ring = (r: number, offset: number, thickness: number, color: Paint, alpha: number) => {
    c.beginPath();
    for (let k = 0; k <= 256; k++) {
      const a = k * tau / 256;
      const d = r + offset + 1.45 * Math.sin(3 * a + r * .01)
        + .75 * Math.sin(7 * a + r * .04) + .24 * Math.sin(18 * a + r * .15);
      c.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    c.closePath();
    c.lineWidth = thickness;
    c.strokeStyle = color;
    c.globalAlpha = alpha;
    c.stroke();
  };
  for (let r = 392; r < 444; r += 7 + rand() * 5) {
    ring(r, 0, 3.3, dark, .025 + rand() * .034);
    ring(r, 2, 2.8, '#fffad9', .023 + rand() * .047);
  }
  // The glaze breaks over the raised outer ridge, exposing the clay.
  ring(446, 0, 4.5, dark, .38);
  ring(446, -.5, 2.6, '#b67847', .48);
  ring(446, 2.4, 1.8, '#fffad8', .5);
  ring(432, 0, 2.2, dark, .14);
  ring(432, -1.5, 1.8, '#fff8e1', .16);
  // Reflected window panes, distorted by the concavity of the saucer.
  for (const [angle, radius, strength] of [[.78,.31,.21],[1.16,.15,.15],[3.97,.32,.08],[5.09,.18,.09]]) {
    const x = 420 * Math.cos(angle), y = 420 * Math.sin(angle);
    const glow = gradient(c.createRadialGradient(x,y,0,x,y,radius * 440), [
      [0,'#fff6d8'], [.85,'#ffefd920'], [1,'#ffede300'],
    ]);
    ring(420, 0, 60, glow, strength * (matte ? .55 : 1));
  }
  c.restore();
}

function handle(c: Context, [light, body, mid, deep, dark]: string[]) {
  c.save();
  c.rotate(0.64);
  function rib(width: number, paint: Paint, x: number, y: number) {
    c.save();
    c.translate(x, y);
    c.beginPath();
    c.moveTo(342, -65);
    c.bezierCurveTo(415, -63, 427, -78, 468, -68);
    c.bezierCurveTo(537, -50, 537, 50, 468, 68);
    c.bezierCurveTo(427, 78, 415, 63, 342, 65);
    c.strokeStyle = paint;
    c.lineWidth = width;
    c.stroke();
    c.restore();
  }
  // Feather the handle shadow in profile. Keeping the falloff finite
  // avoids a cut edge where the transparent canvas ends.
  for (let k = 0; k < 15; k++) {
    c.globalAlpha = Math.sin((k + 0.5) * Math.PI / 15) * 0.055;
    rib(106 - 6 * k, '#210a04', 24, 13);
  }
  c.globalAlpha = 1;
  const across = (a: string, b: string, d: string) =>
    gradient(c.createLinearGradient(407, -90, 455, 88), [[0, a], [0.56, b], [1, d]]);
  rib(42, across(mid, deep, dark), 0, 0);
  const colors = [across(body, mid, deep), across(light, body, mid), across(light, light, body)];
  for (let k = 0; k < 15; k++) {
    const t = k / 15;
    c.globalAlpha = 0.34;
    rib(41 - 23 * t, colors[Math.floor(k / 5)], -8 * t, -3 * t);
  }
  c.globalAlpha = 1;
  rib(7, across('#fffefaac', '#fffdf830', '#ffffff08'), -11, -5);
  rib(42, gradient(c.createLinearGradient(368, 0, 426, 0), [
    [0, '#261108aa'], [0.46, '#36150339'], [1, '#42240000'],
  ]), 0, 0);
  c.strokeStyle = '#fffdf4b0';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(420, -80);
  c.quadraticCurveTo(472, -91, 494, -65);
  c.stroke();
  // A cool narrow catch light on the inside curve, a warmer reflected
  // edge underneath and a darker patch where the strap meets the bowl.
  rib(41, gradient(c.createLinearGradient(373, -5, 445, 0), [
    [0,'#13070894'], [.4,'#411c1022'], [1,'#611d0900'],
  ]), 0, 0);
  c.lineCap = 'round';
  c.strokeStyle = '#fff8e287';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(408,56);
  c.bezierCurveTo(441,59,468,75,497,32);
  c.stroke();
  c.lineWidth = 2;
  c.strokeStyle = '#ffd39a63';
  c.beginPath();
  c.moveTo(467,79);
  c.bezierCurveTo(514,68,531,33,527,-9);
  c.stroke();
  const rand = sequence();
  for (let i = 0; i < 110; i++) {
    const a = (rand() - .5) * Math.PI;
    const r = 55 + rand() * 31;
    c.globalAlpha = .07 + rand() * .29;
    disc(c,.4 + rand() ** 6 * 1.75,dark,447 + r * Math.cos(a), r * Math.sin(a));
  }
  c.restore();
}

const TABLE_CACHE_MAX = 4;
const tableCache = new Map<string, HTMLCanvasElement>();

function renderTable(c: Context, width: number, height: number, glaze: keyof typeof glazes, wood: boolean): void {
  const scale = width / 1000;
  const [light, body, mid, deep, dark] = glazes[glaze];
  c.save();
  if (wood) walnut(c, width);
  else c.clearRect(0, 0, width, height);
  c.scale(scale, scale);
  c.translate(500, 500);
  const shadow = (r: number, x: number, y: number, outer: number, alpha: number) => {
    c.globalAlpha = alpha;
    disc(c, outer, gradient(c.createRadialGradient(x, y, r, 0, 0, outer), [
      [0, '#1a0702'], [0.36, '#1a07027f'], [0.75, '#1a070217'], [1, '#1a070200'],
    ]));
    c.globalAlpha = 1;
  };
  const bevel = (r: number, stops: Stops) =>
    gradient(c.createLinearGradient(-r * 0.65, -r * 0.76, r * 0.65, r * 0.76), stops);
  const radial = (r: number, stops: Stops) =>
    gradient(c.createRadialGradient(0, 0, 0, 0, 0, r), stops);
  const glint = (r: number, from: number, to: number, width: number, color: string) => {
    c.beginPath();
    c.arc(0, 0, r, from, to);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.stroke();
  };

  // The outer foot casts a wide soft shadow. The rolled lip catches light
  // from the window at upper left; its concave interior reverses the light.
  shadow(424, 24, 32, 500, 0.59);
  shadow(443, 7, 11, 478, 0.52);
  disc(c, 458, bevel(458, [[0, light], [0.46, body], [0.75, deep], [1, dark]]));
  disc(c, 454, bevel(454, [[0, body], [0.5, light], [1, deep]]));
  disc(c, 450, bevel(450, [[0, mid], [0.45, body], [1, light]]));
  disc(c, 450, radial(450, [[0.77, '#20120887'], [0.9, '#32190d24'], [0.965, '#fffcef09'], [1, '#fffdf73a']]));
  glint(454, 3.37, 4.02, 2.5, '#ffffffb0');
  glint(454, 4.06, 4.42, 2, '#ffffff94');
  glint(447, 0.32, 1.23, 3, '#fff9ee7d');
  thrown(c, dark, glaze === 'dark');

  shadow(342, 42, 56, 455, 0.53);
  shadow(360, 12, 17, 421, 0.56);
  handle(c, glazes[glaze]);
  disc(c, 384, bevel(384, [[0, light], [0.45, mid], [0.84, deep], [1, dark]]));
  disc(c, 382, bevel(382, [[0, light], [0.42, body], [0.83, mid], [1, deep]]));
  disc(c, 382, radial(382, [[0.948, '#fffef000'], [0.974, '#fffcf554'], [0.986, '#fffdf788'], [1, '#60330f14']]));

  // Tiny iron flecks embedded in the glaze, kept away from the coffee.
  const rand = sequence();
  for (let i = 0; i < 2300; i++) {
    const angle = rand() * tau;
    const r = 368 + rand() * 87;
    if (angle > 0.38 && angle < 0.9 && r > 382) continue;
    c.globalAlpha = 0.09 + rand() ** 3 * 0.43;
    disc(c, 0.32 + rand() ** 7 * 1.85, dark, Math.cos(angle) * r, Math.sin(angle) * r);
  }
  // Matte stoneware dark glaze also carries subtle warm light-mineral specks.
  if (glaze === 'dark') {
    for (let i = 0; i < 380; i++) {
      const angle = rand() * tau;
      const r = 368 + rand() * 87;
      if (angle > 0.38 && angle < 0.9 && r > 382) continue;
      c.globalAlpha = 0.06 + rand() ** 3 * 0.22;
      const speck = rand() > 0.42 ? '#c6b6a4' : '#9c8b7a';
      disc(c, 0.28 + rand() ** 6 * 1.35, speck, Math.cos(angle) * r, Math.sin(angle) * r);
    }
  }
  c.globalAlpha = 1;
  // An impressed paw on the saucer. The lower edge catches the window;
  // iron oxide gathers in the little dents under the glaze.
  c.save();
  c.translate(-37, 411);
  c.rotate(-.13);
  for (const [dy, colour] of [[1.6, '#fffdf299'], [0, '#22100882']] as const) {
    c.save();
    c.translate(0, dy);
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(-9, 5);
    c.bezierCurveTo(-4,-4, 2,-6, 9,5);
    c.bezierCurveTo(14,13, 4,11, 0,10);
    c.bezierCurveTo(-4,10,-14,14,-9,5);
    c.fill();
    for (const side of [-1,1]) {
      c.beginPath();
      c.ellipse(side * 4.5,-8,3.35,5,side * .16,0,tau);
      c.fill();
      c.beginPath();
      c.ellipse(side * 12,-2.8,3.15,4.55,side * .46,0,tau);
      c.fill();
    }
    c.restore();
  }
  c.restore();
  // Paired highlights break as the lip curves past a mullion.
  glint(374, .21, .43, 2.4, '#ffe9ba56');
  glint(374, .46, .83, 2.3, '#ffefd27e');
  glint(375, .86, 1.16, 2.4, '#ffefd23d');
  glint(379, 3.49, 4.08, 3.2, '#fffef6cd');
  glint(379, 4.13, 4.34, 2.8, '#fffffeb5');
  glint(376, 3.48, 4.37, 1, '#fffef785');
  disc(c, 368, bevel(368, [[0, deep], [0.39, mid], [0.79, body], [1, light]]));
  disc(c, 368, radial(368, [
    [0.95, '#341305c4'],
    [0.967, '#4f200a98'],
    [0.975, '#c4742a40'],
    [0.986, '#de97471e'],
    [0.994, '#50809000'],
    [1, '#fffefa4a'],
  ]));
  // Warm golden-espresso bounce light where the liquid meets the inner ceramic wall.
  glint(361, 0.14, 1.36, 3.4, '#e6984528');
  glint(361.5, 3.45, 4.34, 2.0, '#f3b46422');
  disc(c, 356, '#713819');
  c.restore();
}

export function drawTable(canvas: HTMLCanvasElement, glaze: keyof typeof glazes, wood = true): void {
  const c = canvas.getContext('2d');
  if (!c || canvas.width <= 0 || canvas.height <= 0) return;
  if (typeof document === 'undefined') {
    renderTable(c, canvas.width, canvas.height, glaze, wood);
    return;
  }
  const key = `${glaze}:${wood ? 1 : 0}:${canvas.width}x${canvas.height}`;
  let plate = tableCache.get(key);
  if (plate) {
    tableCache.delete(key);
    tableCache.set(key, plate);
  } else {
    plate = document.createElement('canvas');
    plate.width = canvas.width;
    plate.height = canvas.height;
    const plateCtx = plate.getContext('2d');
    if (!plateCtx) return;
    renderTable(plateCtx, plate.width, plate.height, glaze, wood);
    tableCache.set(key, plate);
    while (tableCache.size > TABLE_CACHE_MAX) {
      const oldest = tableCache.keys().next().value;
      if (oldest === undefined) break;
      const evicted = tableCache.get(oldest)!;
      tableCache.delete(oldest);
      evicted.width = 0;
      evicted.height = 0;
    }
  }
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.drawImage(plate, 0, 0);
}

export function drawFinish(canvas: HTMLCanvasElement, skipBubbles = true): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  c.save();
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.scale(canvas.width / 1000, canvas.height / 1000);
  c.translate(500, 500);

  // Surface tension at the cup and the lip's cast shadow.
  disc(c, 356, gradient(c.createRadialGradient(10, 14, 285, 0, 0, 356), [
    [0, '#270d0000'], [0.59, '#4317000d'], [0.85, '#34140055'], [1, '#200900bb'],
  ]));
  disc(c, 356, gradient(c.createRadialGradient(0, 0, 344, 0, 0, 356), [
    [0, '#e8a65800'], [0.66, '#ffc37952'], [0.8, '#ffe6b567'], [1, '#53260ced'],
  ]));
  disc(c, 351, gradient(c.createLinearGradient(-320, -180, 270, 250), [
    [0, '#fff8d91e'], [0.29, '#fff5d308'], [0.85, '#fff4dc00'], [1, '#e57e230d'],
  ]));

  // Broken reflections run around the curved edge of the liquid.
  c.lineCap = 'round';
  for (const [start, end, width] of [[3.42, 3.51, 1.5], [3.54, 3.83, 2], [3.91, 4.08, 1.3], [4.31, 4.33, 2.5], [0.5, 0.76, 1.2]]) {
    c.beginPath();
    c.arc(0, 0, 352, start, end);
    c.strokeStyle = '#fff6dc7f';
    c.lineWidth = width;
    c.stroke();
  }

  if (!skipBubbles) {
    // Small clusters collect along the edge. Each has a dark core and a
    // reflection on its cap, with a thin crescent catching the light below.
    const rand = sequence();
    for (let i = 0; i < 161; i++) {
      const a = rand() * tau;
      const count = 2 + Math.floor(rand() ** 2 * 12);
      const radius = i < 122 ? 350 - rand() ** 3 * 14 : 320 * Math.sqrt(rand());
      for (let j = 0; j < count; j++) {
        const angle = a + rand() * 0.09;
        const r = radius - rand() ** 2 * 10;
        const size = 0.45 + rand() ** 5 * (i < 122 ? 4.2 : 1.55);
        const x = r * Math.cos(angle);
        const y = r * Math.sin(angle);
        disc(c, size, '#fff4d253', x, y + 0.42);
        disc(c, size * 0.94, '#38130491', x, y);
        disc(c, size * 0.31, '#fff8dfc0', x - 0.3 * size, y - 0.38 * size);
      }
    }
  }
  c.restore();
}
