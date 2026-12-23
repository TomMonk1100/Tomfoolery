import { projectPropShadow, pointsToPath, resolveLight, withAlpha, type LightState, type Point } from '../lighting';
import { tools } from './materials';
import { shapes } from './shapes';

const MUG_FOOTPRINT = { cx: 699, cy: 598, rx: 28, ry: 9, height: 68 } as const;

export const mug = (
  ctx: CanvasRenderingContext2D,
  light: LightState = resolveLight(),
  offset: Point = { x: 0, y: 0 },
) => {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, contact, grain } = tools(ctx);
  const plum = '#292133';

  // Let the dynamic cast shadow run down the boards without spilling over the lip.
  ctx.save();
  ctx.clip(new Path2D('M108 584L421 486L774 565L602 673Z'));
  const cast = projectPropShadow(MUG_FOOTPRINT, light, offset);
  fill(withAlpha(light.shadowTint, cast.opacity * 1.15), pointsToPath(cast.polygon));
  oval(withAlpha(light.shadowTint, cast.opacity * 0.65), cast.cx, cast.cy, cast.rx, cast.ry, -0.06);
  contact(697 + offset.x, 596 + offset.y, 35, 10, -0.06, 0.8);
  ctx.restore();

  ctx.save();
  ctx.translate(offset.x, offset.y);

  // The handle returns behind the cup. Leave the gap open to the tabletop.
  fill(plum, 'M720 552C757 538 752 589 719 591L719 581C741 580 744 552 720 563Z');
  fill(wash(737, 549, -6, 39, '#626580', '#374469', '#282941'),
    'M721 554C752 540 751 586 720 589L720 583C744 580 745 551 721 561Z');
  ink('#ffce87', 2.2, [726, 552, 738, 547, 747, 557, 742, 571]);
  ink('#8292aa', 1.2, [725, 585, 732, 583, 739, 576, 739, 570]);

  fill(plum, 'M674 550L674 594C674 606 725 604 725 592L726 550Z');
  const enamel = 'M676 552L676 593C676 603 723 602 723 592L724 552Z';
  fill(wash(676, 572, 48, 2, '#2b314e', '#374365', '#44547b', '#3e4b70', '#313855'), enamel);
  fill('#271e3466', 'M676 553Q701 561 724 553L724 558Q696 566 676 558Z');
  ink('#7185a477', 2.3, [681, 559, 680, 574, 681, 582, 681, 596]);
  ink('#25273f8a', 1.3, [694, 565, 691, 578, 692, 589, 690, 597]);
  ink('#fbac5e', 2.1, [723, 560, 722, 568, 723, 579, 722, 583]);
  ink('#ffcd87', 1.8, [722, 587, 723, 593, 720, 595, 716, 596]);
  // Small chips expose the iron under the glaze, mostly along the foot.
  for (const [x, y, size] of [
    [679, 594, 1.4], [688, 597, 1], [696, 599, 1.7], [699, 596, 0.8],
    [707, 598, 0.9], [711, 597, 1.2], [689, 581, 0.8], [714, 566, 1.1],
  ]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(x % 3 - 1);
    ctx.scale(size, size);
    fill('#542e3c', 'M-1 0L0 -1.6L1 -1L0.6 1.2L-0.5 1.5Z');
    fill('#d98b5e', 'M-0.8 -0.3L0 -1.4L0.8 -1L0.3 0.6L-0.6 0.3Z');
    ctx.restore();
  }
  grain(enamel, 0.16);

  // Rolled enamel rim, warm interior in reflected light.
  oval(plum, 700, 551, 27, 8);
  oval('#526182', 700, 550, 25.5, 6.5);
  oval('#28253a', 700, 549.7, 24, 5.7);
  oval(wash(688, 545, 3, 10, '#c98256', '#ffe0ac'), 700, 550.4, 22.5, 4.8);
  ink('#fff1d1', 1.5, [711, 544.7, 725, 546, 733, 553, 708, 556]);
  ink('#a9bdd2', 1.2, [685, 555, 691, 557, 700, 557, 708, 556.5]);
  ctx.restore();
};
