import { mulberry32 } from '../../lander/rng';
import { STUDY } from '../composition';
import { shapes } from './shapes';
import { tools } from './materials';

// Paint along the long axis of a length of timber. The short edge is the
// clockwise normal. End cuts, tool marks and worn corners follow the board.
export function timber(ctx: CanvasRenderingContext2D) {
  const { fill, wash, oval } = shapes(ctx);
  const { grain, dryBrush, ink } = tools(ctx);
  return (x: number, y: number, u: number, v: number, width: number, tone: string, light: string) => {
    const len = Math.hypot(u - x, v - y);
    const seed = (x * 151 + y * 67 + u) ^ STUDY.seed;
    const random = mulberry32(seed);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(v - y, u - x));
    const surface = `M0 0H${len}V${width}H0Z`;
    fill(tone, surface);
    ctx.clip(new Path2D(surface));
    fill(wash(0, 0, 0, width, '#ffe5b81a', '#a76b4b00', '#30182d49'), surface);
    for (let i = 0; i < width * len / 400; i++) {
      const a = random() * len;
      const b = random() * width;
      const span = 8 + 68 * random();
      dryBrush(seed + i, i % 2 ? '#391a2d1c' : '#ffd4971c', a - 15, b, span, 4);
      if (i % 3 === 0) {
        ink('#3d1d302e', 1.25, [a - 6, b, a, b + 2, a + span, b - 1, a + span * 1.8, b]);
        ink('#febb8029', 1, [a - 4, b + 1, a, b + 3, a + span, b, a + span * 1.8, b + 1]);
      }
    }
    if (width >= 14) {
      for (const end of [6, len - 6]) {
        const at = width * (0.4 + random() * 0.25);
        oval('#ffb8755a', end, at + 1, 1.6, 1.4);
        oval('#3422329a', end, at, 1.7, 1.4);
      }
    }
    fill('#2a1d3177', `M0 ${width - 1.8}H${len}v2H0Z`);
    fill(light, `M0 0H${len}v1.25H0Z`);
    for (let i = 0; i < len / 19; i++) {
      const a = random() * len;
      fill(light, `M${a} 0l${random() * 14} 1l-4 1l-2 1l-2 -0.7l-3 0.6Z`);
    }
    grain(surface, 0.16);
    ctx.restore();
  };
}
