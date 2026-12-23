import { mulberry32 } from '../../lander/rng';
import { STUDY } from '../composition';
import { tools } from './materials';
import { shapes, type Paint } from './shapes';

// Counted stitches in rug space. Both borders and the centre medallion use
// the same stepped rosette. The warp widens towards the viewer.
const columns = 135;
const rows = 77;
const wool = ['#783f42', '#9e5347', '#bc795b', '#c79873', '#524351', '#664047'];

function stitch(x: number, y: number) {
  const dx = Math.min(x, columns - 1 - x);
  const dy = Math.min(y, rows - 1 - y);
  const edge = Math.min(dx, dy);
  if (edge < 3) return [2, 4, 5][edge];
  if (edge < 12) {
    const repeat = Math.abs((dx < dy ? dy : dx) % 10 - 5);
    const v = Math.abs(edge - 7);
    if (repeat + v <= 1) return 0;
    if (repeat + v === 5 || repeat * v <= 2) return 3;
    if (repeat * v < 7) return 2;
    return 1;
  }
  if (edge < 16) return [4, 4, x % 3 && y % 3 ? 2 : 3, 5][edge - 12];
  if (edge < 18) return 2;
  const a = Math.abs(dx - 67);
  const b = Math.abs(dy - 38);
  const diamond = a + 2 * b;
  if (diamond <= 42) {
    if (diamond > 38) return 2;
    if (diamond > 33) return 5;
    if (diamond > 27) return 1;
    if (diamond > 23) return 3;
    if (diamond < 6) return 1;
    if ((a < 4 && b < 9) || (b < 3 && a < 15) || Math.abs(a - b * 2) < 2) return 3;
    return 4;
  }
  const sprig = Math.abs(a - 42) + 2 * Math.abs(b - 12);
  if (sprig < 6) return sprig < 2 ? 4 : 2;
  return (a + b) % 8 === 0 ? 5 : 0;
}

export const rug: Paint = (ctx) => {
  const { fill, oval } = shapes(ctx);
  const { ink, grain } = tools(ctx);
  const random = mulberry32(STUDY.seed + 284);
  const path = 'M967 636L1446 688L1382 879L798 820Z';
  fill('#3524357d', 'M966 635L1446 688L1383 885L786 824Z');
  fill('#673b42', path);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = 3.4;
  for (let row = 0; row < rows; row++) {
    const v = (row + 0.5) / rows;
    const left = 967 - 169 * v;
    const top = 636 + 184 * v;
    const step = (479 + 105 * v) / columns;
    const rise = (52 + 7 * v) / columns;
    for (let col = 0; col < columns; col++) {
      const x = left + step * col + random() - 0.5;
      const y = top + rise * col + random() - 0.5;
      ctx.strokeStyle = wool[stitch(col, row)];
      ctx.globalAlpha = 0.54 + 0.46 * random();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + step - 1.1, y + rise);
      ctx.stroke();
      if (random() < 0.26) oval('#ffcf972f', x + 0.7, y - 0.7, 1.6, 0.8, -0.12);
    }
    ctx.globalAlpha = 1;
    if (row % 2 === 0) {
      for (const side of [-1, 1]) {
        const x = side === -1 ? left : left + columns * step;
        const y = side === -1 ? top : top + columns * rise;
        const end = x + side * (12 + random() * 18);
        const offset = (end - x) * 0.11 + random() * 4 - 2;
        ink('#2e1f32a6', 5, [x, y + 3, x + side * 8, y + 4, end, y + offset + 3, end, y + offset + 4]);
        for (let k = 0; k < 4; k++) {
          const t = y + k - 2;
          ink(k === 0 ? '#e6ac80' : '#b78163', 1.9, [x - side * 3, t, x + side * 6, t + 1, end, t + offset, end + random() * 6, t + offset]);
        }
        oval('#cb9671', x, y, 3.7, 2.1, 0.1);
      }
    }
  }
  ctx.restore();
  grain(path, 0.24);
};
