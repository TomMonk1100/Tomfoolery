import { palette, tools } from './materials';
import { shapes, type Paint } from './shapes';

// The same towel passes behind the loaf, then falls forward on either side.
// Keep the folds at the two grips independent of the broad, resting hems.
export const linenBehind: Paint = (ctx) => {
  const { fill, wash } = shapes(ctx);
  const { contact, ink, grain } = tools(ctx);
  fill('#4524329c', 'M497 533Q535 521 604 536L654 564Q645 590 570 574Q470 567 463 550Q458 542 497 533Z');
  contact(574, 556, 109, 24, 0.09, 0.79);
  contact(491, 552, 32, 9, 0.31, 0.56);
  contact(638, 578, 42, 12, -0.12);
  const back = 'M493 538C497 511 520 493 540 487Q551 481 565 483C576 484 593 470 612 477Q629 480 638 489L667 510L656 552Z';
  fill(wash(505, 526, 23, -49, '#583c3b', '#b77a59', '#e9b18b'), back);
  grain(back, 0.18);
  ink('#563a3c', 2, [518, 497, 551, 478, 568, 491, 596, 476]);
};

export const linenFront = (ctx: CanvasRenderingContext2D, towelRelease = 0) => {
  const release = towelRelease > 0 ? Math.min(1, towelRelease) : 0;
  if (release > 0) {
    ctx.save();
    ctx.translate(0, 570 + release * 1.8);
    ctx.scale(1, 1 - release * 0.018);
    ctx.translate(0, -570);
  }
  const { fill, wash } = shapes(ctx);
  const { ink, contact, grain, dryBrush } = tools(ctx);
  const blue = '#756779';
  const light = '#ffe0b4';
  const shadow = '#784d4a';

  // A continuous curved top edge. Stripes change direction as the towel
  // crosses the crown and fold back over themselves near the table.
  const left = 'M601 477C582 480 564 487 545 488C520 490 505 512 494 530Q490 537 483 538C477 540 472 546 475 551Q476 556 484 557L499 564Q507 572 519 569C526 566 524 554 529 544C537 520 553 508 568 505Q585 501 605 495Z';
  const right = 'M596 478C615 471 633 485 641 491L664 509Q676 525 671 544C667 556 665 563 666 573Q663 579 647 579C635 583 632 588 622 583Q616 581 616 576C619 563 632 555 638 542Q645 523 632 507Q617 495 602 495L586 499Z';

  fill(wash(489, 521, 44, 27, '#986359', '#f9cba0', '#c68a72', '#f9d2a6', '#b77e68'), left);
  fill(wash(649, 489, -36, 79, '#ffe1b6', '#dda282', '#9f6960', '#f6c99d'), right);
  fill('#e8b68f', 'M573 489Q607 465 630 492L622 497Q601 489 577 502Z');
  fill('#ffcfa0', 'M517 526C542 494 568 504 588 489Q574 498 553 501Q533 506 517 526Z');
  fill('#a566556e', 'M519 568Q522 558 528 542C535 522 547 506 565 505Q532 506 516 555Z M479 549L497 551L510 536L499 556Z');
  fill('#644b5394', 'M610 496Q644 498 639 531L649 517Q631 491 610 496Z M642 541L668 512Q667 546 648 561Q641 567 621 573Z');

  // Paired woven bands, muted in the returning folds.
  fill('#706679d0', 'M489 558L484 556Q493 551 495 542C506 517 521 500 543 492Q522 503 503 539Q499 551 489 558Z');
  fill('#776c81d3', 'M502 564L497 562C513 547 519 510 552 501C526 514 519 550 502 564Z');
  ink('#847984', 1.2, [492, 558, 506, 546, 509, 513, 539, 499]);
  ink('#fff0cb', 2.5, [495, 546, 505, 526, 522, 493, 544, 491]);
  fill(blue, 'M565 484L569 483Q562 490 565 500L560 501Q558 491 565 484Z M589 479L595 477Q588 486 594 496L589 497Q583 488 589 479Z');
  fill('#6b6175', 'M613 477L619 479Q610 486 616 497L611 496Q604 486 613 477Z M635 486L641 491Q632 493 632 507L628 504Q626 492 635 486Z');
  fill('#6b5d6e', 'M650 500L655 503Q647 504 643 519L639 514Q642 502 650 500Z');
  fill('#f1c59f', 'M618 576C636 563 641 544 654 525C658 520 665 527 662 536C659 547 649 554 660 566Q642 563 635 576Z');
  fill('#6e6076', 'M626 575Q640 541 657 523L660 527Q648 542 637 565Z M644 566Q665 546 666 530L670 537Q663 555 651 565Z');
  fill('#86575093', 'M617 576Q632 568 642 565C657 559 653 572 664 574Q650 570 636 579Q625 583 617 576Z');
  fill(light, 'M618 576Q633 562 643 564Q655 562 658 570Q644 566 632 578L624 582Z');
  fill('#78687b', 'M633 571Q633 576 637 581L633 583Q627 580 629 575Z M648 565L652 566Q654 573 663 574L658 577Q649 574 648 565Z');

  // Taper the pressure creases toward the hands. No uniform perimeter stroke.
  ink('#573c42', 1.7, [474, 549, 471, 536, 495, 543, 504, 513]);
  ink('#966966', 1.2, [478, 546, 487, 546, 500, 562, 519, 561]);
  ink('#ffdda5', 2.5, [479, 544, 490, 544, 507, 565, 520, 562]);
  ink(shadow, 1.6, [474, 549, 479, 564, 501, 557, 516, 570]);
  ink(palette.ink, 1.9, [517, 570, 531, 574, 520, 526, 561, 507]);
  ink('#674343', 1.8, [556, 508, 572, 504, 597, 488, 616, 497]);
  ink(light, 3.4, [574, 488, 612, 465, 629, 484, 645, 495]);
  ink('#6c4143', 2, [650, 516, 643, 540, 626, 557, 618, 571]);
  ink('#ffdda8', 2.8, [621, 571, 638, 552, 652, 525, 661, 523]);
  ink('#493344', 1.9, [616, 575, 617, 598, 643, 573, 666, 575]);
  ink('#87594d', 1.4, [662, 553, 654, 564, 667, 568, 666, 574]);
  ink('#fff1d1', 2.2, [486, 538, 494, 541, 513, 495, 535, 494]);
  dryBrush(188, '#fce6bf69', 503, 555, 41, 4, -1.06);
  dryBrush(191, '#fce6bf6b', 626, 570, 35, 4, -0.99);
  grain(left, 0.15);
  grain(right, 0.15);
  contact(549, 493, 34, 7, -0.27, 0.53);
  contact(660, 531, 9, 22, 0.32, 0.58);
  if (release > 0) {
    ctx.restore();
  }
};
