/**
 * The served photo: the whole cup from straight above, on a warm wooden table,
 * lit from the upper left. It is drawn to match the cup in LattePourToy.astro:
 * saucer, handle, rim and then the coffee, with no words on it.
 */

export const PHOTO_PX = 1080;

/** The saucer's size and middle, leaving room on the right for the handle. */
const SAUCER = 830;
const X = 500;
const Y = 558;
const COFFEE = SAUCER * 0.722;

const disc = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
};

/** A shadow thrown down and to the right of whatever `trace` draws. */
function shadow(g: CanvasRenderingContext2D, far: number, blur: number, colour: string, trace: () => void) {
  g.save();
  g.shadowColor = colour;
  g.shadowBlur = blur;
  g.shadowOffsetX = far * 0.62;
  g.shadowOffsetY = far;
  g.fillStyle = '#E7D8BF';
  trace();
  g.fill();
  g.restore();
}

/** Planks with grain, the same every time. */
function table(g: CanvasRenderingContext2D) {
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tall = PHOTO_PX / 4;
  ['#9A6234', '#8C5529', '#A2693A', '#91592D'].forEach((tone, i) => {
    const top = i * tall;
    g.fillStyle = tone;
    g.fillRect(0, top, PHOTO_PX, tall);
    g.save();
    g.beginPath();
    g.rect(0, top, PHOTO_PX, tall);
    g.clip();
    for (let k = 0; k < 46; k++) {
      const y = top + random() * tall;
      const wave = 4 + random() * 14;
      const dark = random() < 0.65;
      g.strokeStyle = dark ? `rgba(58, 28, 8, ${0.08 + random() * 0.2})` : `rgba(255, 214, 158, ${0.05 + random() * 0.1})`;
      g.lineWidth = 0.8 + random() * (random() < 0.15 ? 7 : 2.4);
      g.beginPath();
      g.moveTo(-20, y);
      g.bezierCurveTo(PHOTO_PX * 0.3, y - wave * random(), PHOTO_PX * 0.65, y + wave * random(), PHOTO_PX + 20, y + (random() - 0.5) * wave);
      g.stroke();
    }
    g.restore();
    // The gap between planks, with the light on the near edge.
    g.fillStyle = 'rgba(40, 18, 4, 0.55)';
    g.fillRect(0, top, PHOTO_PX, 4);
    g.fillStyle = 'rgba(255, 218, 165, 0.22)';
    g.fillRect(0, top + 4, PHOTO_PX, 3);
  });
  const lamp = g.createRadialGradient(230, 180, 60, 420, 420, 1050);
  lamp.addColorStop(0, 'rgba(255, 224, 170, 0.34)');
  lamp.addColorStop(0.45, 'rgba(255, 200, 130, 0.04)');
  lamp.addColorStop(1, 'rgba(28, 10, 2, 0.5)');
  g.fillStyle = lamp;
  g.fillRect(0, 0, PHOTO_PX, PHOTO_PX);
}

function saucer(g: CanvasRenderingContext2D) {
  const r = SAUCER / 2;
  shadow(g, 46, 70, 'rgba(30, 12, 2, 0.6)', () => disc(g, X, Y, r));
  shadow(g, 10, 14, 'rgba(30, 12, 2, 0.45)', () => disc(g, X, Y, r));
  const glaze = g.createRadialGradient(X - r * 0.28, Y - r * 0.4, 0, X - r * 0.28, Y - r * 0.4, r * 1.7);
  glaze.addColorStop(0, '#FFFEFA');
  glaze.addColorStop(0.55, '#F1E7D6');
  glaze.addColorStop(0.85, '#DCCDB4');
  glaze.addColorStop(1, '#CDBB9E');
  g.fillStyle = glaze;
  disc(g, X, Y, r);
  g.fill();
  // The raised lip, and the well the cup sits in.
  g.lineWidth = 9;
  g.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  disc(g, X, Y, r - 8);
  g.stroke();
  g.lineWidth = 12;
  g.strokeStyle = 'rgba(90, 60, 30, 0.13)';
  disc(g, X, Y, SAUCER * 0.445);
  g.stroke();
}

/** Seen from above, the handle is a thick bar, as it is on the page. */
function handle(g: CanvasRenderingContext2D) {
  const long = SAUCER * 0.64;
  const wide = SAUCER * 0.15;
  const bar = () => {
    g.beginPath();
    g.roundRect(0, -wide / 2, long, wide, [0, wide * 0.42, wide * 0.42, 0]);
  };
  g.save();
  g.translate(X, Y);
  g.rotate((-24 * Math.PI) / 180);
  shadow(g, 26, 30, 'rgba(40, 24, 10, 0.45)', bar);
  const along = g.createLinearGradient(0, 0, long, 0);
  along.addColorStop(0.72, '#E9DBC3');
  along.addColorStop(0.88, '#FFFBF2');
  along.addColorStop(1, '#E4D5BB');
  g.fillStyle = along;
  bar();
  g.fill();
  g.clip();
  const across = g.createLinearGradient(0, -wide / 2, 0, wide / 2);
  across.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  across.addColorStop(0.22, 'rgba(255, 255, 255, 0)');
  across.addColorStop(0.75, 'rgba(110, 80, 40, 0)');
  across.addColorStop(1, 'rgba(110, 80, 40, 0.3)');
  g.fillStyle = across;
  g.fillRect(0, -wide / 2, long, wide);
  g.restore();
}

/** The saucer, handle, cup and coffee. */
function setCup(g: CanvasRenderingContext2D, coffee: (size: number) => CanvasImageSource) {
  saucer(g);
  handle(g);

  const rim = SAUCER * 0.4;
  shadow(g, 30, 36, 'rgba(40, 24, 10, 0.5)', () => disc(g, X, Y, rim));
  const china = g.createLinearGradient(X - rim * 0.6, Y - rim * 0.8, X + rim * 0.6, Y + rim * 0.8);
  china.addColorStop(0, '#FFFDF8');
  china.addColorStop(1, '#E6D8C0');
  g.fillStyle = china;
  disc(g, X, Y, rim);
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = 'rgba(90, 60, 30, 0.22)';
  g.stroke();

  const half = COFFEE / 2;
  g.save();
  disc(g, X, Y, half);
  g.clip();
  g.drawImage(coffee(Math.round(COFFEE)), X - half, Y - half, COFFEE, COFFEE);
  g.restore();
  g.lineWidth = 4;
  g.strokeStyle = 'rgba(90, 54, 24, 0.3)';
  disc(g, X, Y, half + 1);
  g.stroke();
}

const sheet = () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PHOTO_PX;
  return { canvas, g: canvas.getContext('2d')! };
};

/** The whole picture. `coffee` draws the surface of the drink at the size asked. */
export function drawPhoto(coffee: (size: number) => CanvasImageSource): HTMLCanvasElement {
  const { canvas, g } = sheet();
  table(g);
  setCup(g, coffee);
  return canvas;
}

/** The cup alone on a clear sheet, to slide along the counter. */
export function drawCupAlone(coffee: (size: number) => CanvasImageSource): HTMLCanvasElement {
  const { canvas, g } = sheet();
  setCup(g, coffee);
  return canvas;
}
