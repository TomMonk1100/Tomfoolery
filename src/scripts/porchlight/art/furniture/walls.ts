import { mulberry32 } from '../../../lander/rng';
import { STUDY } from '../../composition';
import type { ItemCatalogId } from '../../room/catalog';
import { palette } from '../materials';
import { dim, lit, makePen } from './kit';

export interface RoomDressing {
  finish?: { catalogId: ItemCatalogId; color: string } | null;
  /** The starter rug was packed or moved, so the painted one stays rolled up. */
  rugAway?: boolean;
}

// Two walls meet at the oak post. Heights are measured up from the baseboard.
const LEFT = { x0: 0, x1: 779, y0: 574, y1: 458 };
const BACK = { x0: 806, x1: 1600, y0: 459, y1: 498 };
/** Everything already on the wall keeps its own paint. */
const CLEAR = 'M0 0H1600V620H0Z M77 236L197 218V350L77 369Z M752 0H808V500H752Z M690 0H752V20Z M880 24H1424V424H880Z M1370 0H1600V80L1507 70Z';

export function paintWallFinish(ctx: CanvasRenderingContext2D, id: ItemCatalogId, color: string) {
  const pen = makePen(ctx);
  const random = mulberry32(STUDY.seed + 460);
  ctx.save();
  ctx.clip(new Path2D(CLEAR), 'evenodd');
  for (const wall of [LEFT, BACK]) {
    const { x0, x1 } = wall;
    const base = (x: number) => wall.y0 + (wall.y1 - wall.y0) * (x - x0) / (x1 - x0);
    const slope = (wall.y1 - wall.y0) / (x1 - x0);
    if (id === 'beadboard') {
      const tone = dim(color, wall === LEFT ? 0.24 : 0.14);
      const high = 176;
      pen.fill(pen.wash(x0, 300, x1 - x0, 0, dim(tone, 0.12), tone, dim(tone, 0.2)), `M${x0} ${base(x0) - high}L${x1} ${base(x1) - high}V${base(x1) + 4}L${x0} ${base(x0) + 4}Z`);
      for (let x = x0 + 12; x < x1; x += 21) {
        const y = base(x);
        pen.line(dim(tone, 0.5), 1.7, `M${x} ${y - high + 13}V${y}`);
        pen.line(lit(tone, 0.4) + '88', 1.1, `M${x + 2} ${y - high + 13}V${y}`);
        if (random() < 0.5) pen.dryBrush(x, random() < 0.5 ? '#ffd8a033' : '#28192b33', x + 6, y - high * random(), 46, 7, 1.57);
      }
      const rail = `M${x0} ${base(x0) - high - 9}L${x1} ${base(x1) - high - 9}v16L${x0} ${base(x0) - high + 7}Z`;
      pen.fill(lit(tone, 0.22), rail); pen.line(palette.ink + 'bb', 1.6, rail);
      pen.line(lit(tone, 0.6) + 'aa', 1.6, `M${x0} ${base(x0) - high - 7}L${x1} ${base(x1) - high - 7}`);
      pen.grain(`M${x0} ${base(x0) - high}L${x1} ${base(x1) - high}V${base(x1)}L${x0} ${base(x0)}Z`, 0.16);
    } else if (id === 'sprig_paper') {
      pen.fill(color + '2e', `M${x0} 0H${x1}V${base(x1)}L${x0} ${base(x0)}Z`);
      for (let row = 0; row < 12; row++) for (let x = x0 + (row % 2 ? 12 : 36); x < x1; x += 48) {
        const y = base(x) - 26 - row * 50 + random() * 4;
        ctx.save();
        ctx.translate(x, y); ctx.transform(1, slope, 0, 1, 0, 0); ctx.rotate(random() * 0.24 - 0.12);
        ctx.globalAlpha = 0.5 + random() * 0.3;
        pen.line(color, 1.8, 'M0 13Q-2 2 1 -9');
        for (const [u, v, a] of [[-5, 4, -0.8], [5, 1, 0.8], [-4, -4, -0.7]]) pen.oval(color, u, v, 2.4, 5, a);
        for (let i = 0; i < 5; i++) pen.oval(lit(color, 0.35), 1 + 3.6 * Math.cos(i * 1.26), -12 + 3.6 * Math.sin(i * 1.26), 2.5, 2.5);
        ctx.restore();
      }
    } else {
      // Hand-cut stencil. A few suns take less paint than the others.
      for (let x = x0 + 24; x < x1; x += 58) {
        const y = base(x) - 418;
        ctx.save();
        ctx.translate(x, y); ctx.transform(1, slope, 0, 1, 0, 0);
        ctx.globalAlpha = 0.55 + random() * 0.35;
        pen.fill(color, 'M-13 8a13 13 0 0 1 26 0Z');
        for (let i = 0; i < 5; i++) { const a = Math.PI * (0.1 + i * 0.2); pen.line(color, 3, `M${-Math.cos(a) * 18} ${8 - Math.sin(a) * 18}l${-Math.cos(a) * 7} ${-Math.sin(a) * 7}`); }
        pen.oval(lit(color, 0.4), 29, 4, 2.8, 2.8);
        ctx.restore();
      }
      for (const lift of [396, 452]) pen.line(color + 'b0', 3, `M${x0} ${base(x0) - lift}L${x1} ${base(x1) - lift}`);
    }
  }
  ctx.restore();
}
