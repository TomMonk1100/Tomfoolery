import { mulberry32 } from '../../lander/rng';
import { paintBakedLoaf } from '../activities/breadBench';
import { STUDY } from '../composition';
import { REST_POSE, type MotionPose } from '../motion';
import type { AppearanceRecipe } from '../sim/appearance';
import type { CardiganColor, LoafRecipe } from '../sim/types';
import { linenBehind, linenFront } from './linen';
import { palette, tools, type Cubic } from './materials';
import type { LightKey } from './rig/face';
import { renderKitchenResidentArms } from './rig/render';
import { shapes } from './shapes';

const INK = palette.ink;
const CUFF_OUTLINE = '#2b1c24';

interface SleevePalette {
  leftBaseStops: readonly [string, string, string, string];
  rightBaseStops: readonly [string, string, string, string];
  leftFoldLit: string;
  rightFoldLit: string;
  cuffHollow: string;
  foldCrease: string;
  topHighlight: string;
  leftCuffLipStops: readonly [string, string, string];
  rightCuffLipStops: readonly [string, string, string];
  cuffLipCrease: string;
  leftCuffLipHighlight: string;
}

const SLEEVE_PALETTES: Record<CardiganColor, SleevePalette> = {
  mesquite: {
    leftBaseStops: ['#293536', '#38615a', '#475845', '#656c47'],
    rightBaseStops: ['#2b3738', '#38615a', '#475845', '#656c47'],
    leftFoldLit: '#656c47cc',
    rightFoldLit: '#656c47c8',
    cuffHollow: '#242c2e',
    foldCrease: '#1f282a',
    topHighlight: '#6f764e99',
    leftCuffLipStops: ['#475845', '#656c47', '#38615a'],
    rightCuffLipStops: ['#38615a', '#475845', '#656c47'],
    cuffLipCrease: '#242c2e',
    leftCuffLipHighlight: '#656c47',
  },
  brick: {
    leftBaseStops: ['#3d2028', '#7c3834', '#975347', '#b86c52'],
    rightBaseStops: ['#3d2028', '#7c3834', '#975347', '#b86c52'],
    leftFoldLit: '#b86c52cc',
    rightFoldLit: '#b86c52c8',
    cuffHollow: '#2c1a24',
    foldCrease: '#2c1a24',
    topHighlight: '#c4765a99',
    leftCuffLipStops: ['#975347', '#b86c52', '#7c3834'],
    rightCuffLipStops: ['#7c3834', '#975347', '#b86c52'],
    cuffLipCrease: '#2c1a24',
    leftCuffLipHighlight: '#c4765a',
  },
};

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

function paintSleeves(ctx: CanvasRenderingContext2D, cardiganColor: CardiganColor) {
  const { fill, wash } = shapes(ctx);
  const { ink, grain, dryBrush } = tools(ctx);
  const sleevePalette = SLEEVE_PALETTES[cardiganColor];

  // Left puffed cardigan sleeve (x ~ 588..668, y ~ 378..468)
  const leftOutline =
    'M595 415Q612 378 652 384Q668 394 667 424Q665 454 641 467Q612 466 589 438Q588 424 595 415Z';
  const leftBody =
    'M597 415Q614 381 651 387Q665 397 664 424Q662 451 639 464Q613 463 592 437Q591 424 597 415Z';
  fill(CUFF_OUTLINE, leftOutline);
  fill(wash(596, 446, 56, -54, ...sleevePalette.leftBaseStops), leftBody);
  // Lit upper-top fold & deep cuff hollow
  fill(sleevePalette.leftFoldLit, 'M611 392Q634 382 654 394Q660 407 648 416Q628 403 606 406Z');
  fill(sleevePalette.cuffHollow, 'M597 424Q619 415 642 438Q647 455 634 463Q610 457 596 436Z');
  ink(sleevePalette.foldCrease, 1.7, [618, 392, 620, 405, 616, 417, 608, 424]);
  ink(sleevePalette.foldCrease, 1.6, [642, 399, 643, 415, 640, 429, 634, 440]);
  ink(sleevePalette.topHighlight, 1.4, [607, 404, 622, 396, 637, 396, 650, 404]);
  grain(leftBody, 0.16);

  // Right puffed cardigan sleeve (x ~ 680..770, y ~ 380..476)
  const rightOutline =
    'M684 424Q702 380 744 383Q769 393 769 428Q768 462 732 475Q700 473 681 452Q679 438 684 424Z';
  const rightBody =
    'M686 425Q704 383 743 386Q766 396 766 428Q765 459 731 472Q702 470 684 450Q682 437 686 425Z';
  fill(CUFF_OUTLINE, rightOutline);
  fill(wash(686, 452, 74, -56, ...sleevePalette.rightBaseStops), rightBody);
  fill(sleevePalette.rightFoldLit, 'M702 392Q728 383 752 396Q756 413 744 424Q722 406 698 410Z');

  // Warm dappled afternoon sunlight clipped cleanly inside the right sleeve.
  ctx.save();
  ctx.clip(new Path2D(rightBody));
  fill('#ffae48cc', 'M734 385Q765 391 767 426Q765 446 749 460Q756 430 748 408Q741 394 734 385Z');
  dryBrush(406, '#ffcf72d0', 740, 392, 54, 10, 1.35);
  dryBrush(407, '#ffae48b8', 744, 412, 46, 9, 1.48);
  ink('#ffcf72', 2.2, [737, 386, 756, 392, 767, 410, 764, 434]);
  ctx.restore();

  fill(sleevePalette.cuffHollow, 'M690 434Q714 423 736 446Q738 463 724 470Q700 465 688 448Z');
  ink(sleevePalette.foldCrease, 1.7, [712, 394, 712, 409, 706, 422, 696, 430]);
  ink(sleevePalette.foldCrease, 1.6, [736, 402, 738, 418, 736, 432, 730, 444]);
  ink(sleevePalette.topHighlight, 1.4, [698, 410, 713, 401, 728, 401, 742, 410]);
  grain(rightBody, 0.16);
}

function paintCuffLips(ctx: CanvasRenderingContext2D, cardiganColor: CardiganColor) {
  const { fill, wash } = shapes(ctx);
  const { ink } = tools(ctx);
  const sleevePalette = SLEEVE_PALETTES[cardiganColor];

  // Rolled upper cuff folds wrapping over the emerging forearms.
  fill(
    wash(596, 422, 42, 18, ...sleevePalette.leftCuffLipStops),
    'M592 426Q608 408 634 421Q647 431 644 449Q637 437 624 429Q609 422 592 426Z',
  );
  ink(sleevePalette.cuffLipCrease, 1.5, [595, 423, 610, 415, 628, 420, 642, 436]);
  ink(sleevePalette.leftCuffLipHighlight, 1.4, [599, 419, 612, 412, 627, 416, 639, 428]);

  fill(
    wash(688, 432, 48, 16, ...sleevePalette.rightCuffLipStops),
    'M685 436Q702 416 730 428Q743 438 740 456Q732 444 718 436Q702 429 685 436Z',
  );
  ink(sleevePalette.cuffLipCrease, 1.5, [688, 433, 704, 424, 722, 428, 737, 444]);
  ink('#ffcf7288', 1.3, [714, 424, 725, 427, 734, 435, 739, 446]);
}

function paintForearmsAndHands(ctx: CanvasRenderingContext2D) {
  const { fill, wash } = shapes(ctx);
  const { ink, contact, grain } = tools(ctx);

  // --- Left Arm + Hand: one continuous contour curving gently onto the linen crest ---
  contact(547, 495, 22, 6, -0.18, 0.50);
  contact(525, 497, 14, 5, 0.14, 0.48);

  // Single unified outer silhouette from inside sleeve down across wrist & curved palm.
  const leftContour =
    'M604 426Q626 426 635 442C617 458 594 479 576 490C568 494 557 498 546 501C536 504 528 503 526 498C524 494 528 491 533 490L520 494C513 496 511 490 518 485C525 480 536 476 549 475C557 474 565 470 573 463C584 452 595 439 604 426Z';
  const leftInner =
    'M606 428Q625 428 633 442C616 457 593 477 576 488C567 493 557 496 546 499C537 501 530 501 528 497C527 494 531 491 538 489L521 492C516 494 514 489 520 486C527 481 538 478 551 477C559 476 567 472 575 464C586 453 597 440 606 428Z';

  // Farther curved fingers tucked behind/over the linen ridge for soft 3D depth.
  const farLeftFingers =
    'M542 478C529 479 518 483 513 489C511 493 514 497 521 495L538 490Z';
  fill(INK, farLeftFingers);
  fill('#c7643b', 'M541 480C530 481 520 484 515 489C514 492 516 494 521 493L538 488Z');

  // Slight ring finger peek lower-left curling over cloth crest
  const ringPeek = 'M539 491C528 492 520 496 520 501C520 504 527 504 536 500Z';
  fill(INK, ringPeek);
  fill('#b55634', 'M538 493C529 494 522 497 522 500C523 502 528 502 536 498Z');

  // Main continuous arm -> wrist -> hand -> thumb shape (zero wrist joint line!)
  fill(INK, leftContour);
  fill(wash(540, 488, 72, -48, '#a84f34', '#d97142', '#e98952', '#f9ae68'), leftInner);

  // Soft cast shadow tucked right inside the rolled cuff lip + lower forearm contour
  fill('#5e28246e', 'M597 438Q614 428 632 442L620 453Q606 441 593 446Z');
  fill('#8e3f2d70', 'M556 492C574 484 598 468 625 442L632 444C608 469 584 486 560 495Z');

  // Sunlit top edge flowing seamlessly from upper arm to back of hand
  ink('#ffba72cc', 2.0, [560, 475, 577, 462, 593, 446, 608, 430]);
  ink('#ffba72aa', 1.6, [521, 486, 533, 479, 546, 476, 558, 476]);
  // Delicate curved finger separation creases (soft sienna, NOT harsh black)
  ink('#7d382a', 1.25, [522, 491, 529, 488, 536, 486, 544, 485]);
  ink('#7d382a', 1.25, [531, 496, 537, 492, 544, 490, 552, 491]);
  // Subtle rounded thumb tip shadow resting into the cloth fold
  ink('#7d382aaa', 1.15, [529, 499, 535, 502, 544, 501, 551, 497]);
  grain(leftInner, 0.08);

  // --- Right Arm + Hand: one continuous contour curving gently onto right linen fold ---
  // Strictly kept left of x = 673 and above y = 556 to stay clear of blue enamel mug.
  contact(659, 535, 9, 17, 0.14, 0.48);
  contact(648, 519, 7, 9, -0.22, 0.44);

  // Farther fingers tucked along right edge of cloth fold (x <= 671.5, y <= 553)
  const rightTipFar =
    'M661 524C668 525 671 533 670 544C669 550 665 552 662 548L659 532Z';
  fill(INK, rightTipFar);
  fill('#df7a49', 'M661 526C667 527 669 534 668.5 543C668 548 665 549 663 546L660 532Z');

  // Single unified outer silhouette from inside right sleeve -> wrist -> palm -> curved thumb & fingers
  const rightContour =
    'M694 438Q716 436 728 452C714 471 692 496 677 511C673 516 672 522 671 530C670 539 669 549 663 553C658 554 655 549 655 541C655 536 654 531 653 526C650 524 647 524 643 525C638 524 639 516 645 511C649 507 654 503 659 496C671 478 682 458 694 438Z';
  const rightInner =
    'M696 440Q714 438 726 452C712 470 690 495 675 510C671 515 670 521 669 530C668 538 667 547 662.5 550C659 551 657 547 657 540C657 535 656 529 654 524C651 521 647 521 644 522C641 521 642 516 646 512C650 508 656 503 661 496C673 478 684 459 696 440Z';

  fill(INK, rightContour);
  fill(wash(656, 496, 62, -26, '#a04a32', '#d97142', '#ec8d54', '#fbad66'), rightInner);

  // Soft cast shadow under right cuff lip + inner left shadow of forearm
  fill('#5e28246e', 'M693 442Q712 438 726 452L717 463Q703 450 689 453Z');
  fill('#8e3f2d6e', 'M658 504L688 456Q694 446 699 441L687 456L657 500Z');

  // Warm sunlit golden rim streaming continuously down the right outer arm into index finger
  ink('#ffc176d8', 2.4, [724, 452, 709, 472, 691, 493, 675, 509]);
  ink('#ffca82b8', 1.6, [675, 510, 671, 520, 669, 532, 666, 543]);

  // Subtle curved thumb wrap crease + finger parting lines (soft sienna, seamless!)
  ink('#7d382a', 1.25, [656, 512, 652, 516, 648, 520, 644, 522]);
  ink('#7d382a', 1.2, [659, 529, 659, 536, 659, 543, 660, 549]);
  ink('#7d382a', 1.15, [664, 529, 664.5, 536, 664.5, 543, 664, 549]);
  ink('#8a403099', 1.0, [643, 515, 647, 511, 652, 509, 656, 510]);
  grain(rightInner, 0.08);
}

function withOffset(
  ctx: CanvasRenderingContext2D,
  dx: number,
  dy: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
) {
  if (dx === 0 && dy === 0) {
    draw(ctx);
    return;
  }
  ctx.save();
  ctx.translate(dx, dy);
  draw(ctx);
  ctx.restore();
}

/** The loaf and its cloth, while whoever baked it is across the room. */
export const breadAlone = (ctx: CanvasRenderingContext2D, latestLoaf: LoafRecipe | null) => {
  linenBehind(ctx);
  paintBoule(ctx, latestLoaf);
  linenFront(ctx, 0);
};

export const breadAndArms = (
  ctx: CanvasRenderingContext2D,
  pose: MotionPose = REST_POSE,
  cardiganColor: CardiganColor = 'mesquite',
  latestLoaf: LoafRecipe | null = null,
  appearance: AppearanceRecipe | null = null,
  lightKey: LightKey = 'dusk',
) => {
  linenBehind(ctx);
  paintBoule(ctx, latestLoaf);
  linenFront(ctx, pose.towelRelease);

  if (appearance && appearance.customized) {
    renderKitchenResidentArms(ctx, appearance, pose, lightKey);
    return;
  }

  const sleeveDx = pose.torsoSettle * 0.8;
  const sleeveDy = pose.torsoSettle * 2.0;
  const armDx = -pose.towelRelease * 1.2;
  const armDy = -pose.towelRelease * 2.8 + pose.torsoSettle * 1.2;

  withOffset(ctx, sleeveDx, sleeveDy, (c) => paintSleeves(c, cardiganColor));
  withOffset(ctx, armDx, armDy, paintForearmsAndHands);
  withOffset(ctx, sleeveDx, sleeveDy, (c) => paintCuffLips(c, cardiganColor));
};
