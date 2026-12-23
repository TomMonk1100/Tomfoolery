import { mulberry32 } from '../../lander/rng';
import { paintBakedLoaf } from '../activities/breadBench';
import { STUDY } from '../composition';
import type { LoafRecipe } from '../sim/types';
import { linenBehind, linenFront } from './linen';
import { palette, tools, type Cubic } from './materials';
import { shapes } from './shapes';

const INK = palette.ink;

interface SlashSpec {
  crumb: string;
  shadow: string;
  earRim: Cubic;
  earSheen: Cubic;
  crease: Cubic;
}

const SLASHES: readonly SlashSpec[] = [
  {
    crumb: 'M539 521Q555 505 581 536Q560 538 539 521Z',
    shadow: 'M540 521Q555 506 580 534Q561 516 543 523Z',
    earRim: [541, 519, 554, 509, 569, 516, 580, 535],
    earSheen: [546, 515, 556, 510, 567, 515, 576, 526],
    crease: [541, 523, 553, 530, 565, 535, 577, 536],
  },
  {
    crumb: 'M568 504Q592 494 612 534Q589 528 568 504Z',
    shadow: 'M569 504Q592 495 611 532Q593 508 573 507Z',
    earRim: [571, 502, 589, 497, 603, 510, 611, 532],
    earSheen: [576, 501, 590, 499, 601, 510, 608, 525],
    crease: [571, 507, 584, 518, 596, 528, 609, 533],
  },
  {
    crumb: 'M602 503Q624 497 636 533Q618 523 602 503Z',
    shadow: 'M603 503Q624 498 635 531Q622 510 607 506Z',
    earRim: [605, 502, 622, 500, 631, 512, 635, 531],
    earSheen: [609, 502, 622, 502, 629, 511, 633, 524],
    crease: [605, 506, 614, 516, 624, 524, 634, 531],
  },
];

function paintBoule(ctx: CanvasRenderingContext2D, latestLoaf: LoafRecipe | null = null) {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, contact, grain } = tools(ctx);
  const random = mulberry32(STUDY.seed ^ 404);

  // Soft contact shadow anchoring the boule onto the table and linen.
  contact(586, 566, 62, 11, 0.04, 0.78);
  contact(558, 563, 34, 8, 0.06, 0.55);
  contact(614, 565, 36, 9, -0.04, 0.62);

  const bouleOutline =
    'M522 544Q524 491 588 487Q646 483 653 531Q656 566 592 570Q525 570 522 544Z';
  const bouleBody =
    'M524 542Q527 493 589 489Q643 486 651 532Q653 563 592 567Q528 567 524 542Z';

  if (latestLoaf) {
    // Player's baked Bread Bench loaf: custom crust wash + exact normalized score marks.
    const crustEdge =
      latestLoaf.bakeColor === 'deep'
        ? '#521e14'
        : latestLoaf.bakeColor === 'pale'
          ? '#a8683a'
          : '#7a321e';
    const washStops: [string, string, string, string] =
      latestLoaf.doughColor === 'rye'
        ? ['#d8ab78', '#a86e42', '#754126', '#452216']
        : latestLoaf.doughColor === 'oat'
          ? ['#ffebb8', '#e8be78', '#bc7b41', '#7d4424']
          : ['#ffca78', '#e99748', '#c45c26', '#7a321e'];
    fill(crustEdge, bouleOutline);
    fill(wash(596, 488, -14, 80, ...washStops), bouleBody);
    fill('#ffca7862', 'M542 518Q558 490 598 490Q634 492 644 520Q616 507 586 509Q560 510 542 518Z');
    fill('#6224187a', 'M525 544Q540 564 590 564Q626 564 648 548Q632 567 588 568Q532 568 525 544Z');

    ctx.save();
    ctx.clip(new Path2D(bouleBody));
    paintBakedLoaf(ctx, latestLoaf, 588, 526, 56, 33, {
      baked: true,
      showFlour: true,
      marksOnly: true,
    });
    ctx.restore();

    grain(bouleBody, 0.16);
    ink(INK, 1.9, [524, 526, 520, 549, 534, 567, 578, 568]);
    ink(INK, 1.8, [576, 568, 616, 570, 648, 560, 652, 532]);
    return;
  }

  fill('#7a321e', bouleOutline);
  fill(wash(596, 488, -14, 80, '#ffca78', '#e99748', '#c45c26', '#7a321e'), bouleBody);

  // Upper golden crown highlight, warm terracotta bottom-right bounce, and roasted base.
  fill('#ffca7870', 'M542 518Q558 490 598 490Q634 492 644 520Q616 507 586 509Q560 510 542 518Z');
  fill('#f29a4b88', 'M590 562Q626 558 647 536Q650 556 626 564Q606 568 590 562Z');
  fill('#62241882', 'M525 544Q540 564 590 564Q626 564 648 548Q632 567 588 568Q532 568 525 544Z');

  // Subtle crust blisters and seeded flour stippling clipped inside the boule dome.
  ctx.save();
  ctx.clip(new Path2D(bouleBody));
  for (let i = 0; i < 14; i++) {
    const bx = 532 + random() * 112;
    const by = 496 + random() * 58;
    const br = 1.2 + random() * 2.4;
    oval(i % 2 ? '#8f381d55' : '#ffcf8044', bx, by, br * 1.25, br * 0.8, random() * Math.PI);
  }

  for (const slash of SLASHES) {
    fill(wash(578, 502, 10, 32, '#f4c872', '#e49f46'), slash.crumb);
    fill('#722d17', slash.shadow);
    ink('#9c4923aa', 1.2, slash.crease);
    ink('#ffe7a8', 2.4, slash.earRim);
    ink('#fff4d0cc', 1.3, slash.earSheen);
  }

  // Flour dusting concentrated on the upper shoulders and crust ridges.
  for (let i = 0; i < 64; i++) {
    const fx = 530 + random() * 116;
    const fy = 490 + random() ** 1.35 * 50;
    const rx = 0.7 + random() * 1.6;
    const ry = 0.5 + random() * 1.1;
    const tone = i % 3 === 0 ? '#ffdba090' : '#fff1d1b8';
    oval(tone, fx, fy, rx, ry, random() * Math.PI);
  }
  ctx.restore();

  grain(bouleBody, 0.16);
  ink(INK, 1.9, [524, 526, 520, 549, 534, 567, 578, 568]);
  ink(INK, 1.8, [576, 568, 616, 570, 648, 560, 652, 532]);
}

/** The loaf on the table, tucked in its cloth. */
export const breadAlone = (ctx: CanvasRenderingContext2D, latestLoaf: LoafRecipe | null) => {
  linenBehind(ctx);
  paintBoule(ctx, latestLoaf);
  linenFront(ctx, 0);
};
