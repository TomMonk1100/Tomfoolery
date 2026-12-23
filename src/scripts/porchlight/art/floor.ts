import { mulberry32 } from '../../lander/rng';
import { STUDY } from '../composition';
import { tools } from './materials';
import { rug } from './rug';
import { shapes, type Paint } from './shapes';

const floor = 'M0 605L779 490L1600 530V900H0Z';

// Receding floorboards have a common vanishing point. Draw the long grain
// down each plank, bending it to either side of a knot in the timber.
const planks: Paint = (ctx) => {
  const { fill, wash, oval } = shapes(ctx);
  const { grain, ink, dryBrush } = tools(ctx);
  const random = mulberry32(STUDY.seed + 38);
  fill(wash(170, 675, 1420, -200, '#463442', '#785352', '#644752', '#473b47'), floor);
  for (let x = -1880; x < 1660; x += 80) {
    const back = 1650 + (x - 1650) * 0.46;
    const face = `M${back} 480h36.8L${x + 80} 900h-80Z`;
    if (back < -90 && x < 0) continue;
    fill(random() < 0.5 ? '#331f3417' : '#ffbb7211', face);
    ctx.save();
    ctx.clip(new Path2D(face));
    const run = Math.hypot(x - back, 420);
    ctx.translate(back + 18.4, 480);
    ctx.rotate(Math.atan2(420, x - back));
    const span = 80 * 420 / run;
    const knot = run * (0.15 + random() * 0.91);
    const center = span * (random() - 0.5) * 0.31;
    for (let j = 0; j < 48; j++) {
      const start = random() * run;
      const h = span * (random() - 0.5) * (0.46 + 0.54 * start / run);
      dryBrush(x * 100 + j, j % 3 ? '#281b2c16' : '#e6a36d1b', start, h, 24 + random() * 70, 2.8 + random() * 4, random() * 0.06 - 0.03);
    }
    for (const side of [-1, 1]) {
      const h = center + 2 * side;
      for (const d of [0, 2]) {
        const b = h + side * d;
        const tip = b + 7.3 * side;
        ink(d ? '#e1986635' : '#2a192f5c', 1.23, [knot - 122, b, knot - 39, b + side, knot - 15, tip, knot, tip - side]);
        ink(d ? '#e1986635' : '#2a192f5c', 1.25, [knot, tip - side, knot + 22, tip, knot + 17, b, knot + 163, b - side]);
      }
    }
    oval('#311e314e', knot, center, 9, 3);
    oval('#24192b7d', knot + 1, center, 5, 1.6);
    ctx.restore();
    fill('#2b192e64', `M${back} 480L${x - 1.3} 900h2.6L${back + 1.4} 480Z`);
    ink('#f0af7639', 1.7, [back + 2, 480, back * 0.7 + x * 0.3 + 2, 606,
      back * 0.25 + x * 0.75 + 3, 795, x + 3, 900]);
    const t = random();
    const join = back + t * (x - back);
    const w = 36.8 + 43.2 * t;
    fill('#38253a62', `M${join} ${480 + 420 * t}l${w} ${w * 0.056}v1.7l-${w} -${w * 0.056}Z`);
  }
  grain(floor, 0.145);
};

export const boardsAndRug = (ctx: CanvasRenderingContext2D, withRug = true) => {
  ctx.save();
  ctx.clip(new Path2D(floor));
  planks(ctx);
  if (withRug) rug(ctx);
  ctx.restore();
};
