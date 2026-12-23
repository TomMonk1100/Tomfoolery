import { mulberry32 } from '../../lander/rng';
import { STUDY } from '../composition';
import { REST_POSE, type MotionPose } from '../motion';
import type { AppearanceRecipe } from '../sim/appearance';
import type { LoafRecipe } from '../sim/types';
import type { LightKey } from './rig/face';
import { renderKitchenResidentBody } from './rig/render';
import { tools } from './materials';
import { shapes, type Paint } from './shapes';

const DARK_INK = '#321f28';

function paintBootsAndSocks(ctx: CanvasRenderingContext2D) {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, contact, grain, dryBrush } = tools(ctx);

  // Soft cool-plum cast shadow stretching left across the sunlit boards,
  // anchored directly beneath each boot sole with layered contact ovals.
  fill(
    wash(618, 760, 152, -6, '#33223644', '#2e1d317a', '#3824364e'),
    'M570 758Q608 742 706 742Q770 744 776 766Q778 784 702 786Q604 786 570 758Z',
  );
  contact(689, 750, 42, 11, -0.14, 0.85);
  contact(744, 772, 36, 10, -0.12, 0.88);
  contact(656, 754, 18, 6, -0.08, 0.55);

  // Cream ribbed socks emerging beneath the skirt hem with gentle cuff folds.
  const backSock = 'M692 678L726 678L722 728L690 726Z';
  const frontSock = 'M733 678L771 678L768 738L735 738Z';
  fill(wash(690, 704, 34, 4, '#c79f7d', '#eed2ab', '#f8e2c0'), backSock);
  fill(wash(733, 706, 38, 6, '#cca27f', '#f1d6b0', '#ffebc7'), frontSock);
  fill('#6b40363e', 'M692 678L726 678L725 693L691 693Z M733 678L771 678L770 695L733 695Z');
  for (const x of [698, 706, 714]) {
    ink('#aa7f6348', 1.0, [x, 688, x - 1, 702, x - 1, 714, x - 2, 725]);
  }
  for (const x of [741, 749, 757, 764]) {
    ink('#aa7f6348', 1.0, [x, 689, x, 706, x - 1, 722, x - 1, 736]);
  }
  ink('#c2947260', 1.2, [691, 706, 701, 709, 713, 709, 722, 706]);
  ink('#c2947260', 1.3, [735, 714, 746, 717, 759, 717, 769, 713]);
  ink('#ffdda0', 1.5, [768, 690, 768, 706, 767, 722, 766, 735]);
  grain(backSock, 0.11);
  grain(frontSock, 0.11);

  // Back (left) boot — planted flat slightly behind & left of right boot
  const leftBoot =
    'M687 704Q706 700 725 707L727 729Q728 742 715 749Q684 761 659 753Q648 749 652 738Q657 729 676 725Q685 718 687 704Z';
  fill(DARK_INK, leftBoot);
  const leftUpper =
    'M689 706Q705 703 722 709L724 728Q723 736 710 742Q684 752 661 747Q652 744 656 737Q661 730 678 727Q686 720 689 706Z';
  fill(wash(656, 736, 66, -18, '#5a3129', '#8a482d', '#b86839', '#7d3e28'), leftUpper);
  fill('#321f28', 'M653 744Q678 754 711 744L724 736L725 742Q714 752 686 755Q659 758 652 749Z');
  ink('#9a5b39', 1.2, [656, 745, 678, 750, 703, 745, 720, 737]);
  fill('#653328', 'M687 707Q705 702 723 708L721 716Q704 711 686 715Z');
  ink('#d1824b', 1.4, [689, 707, 700, 704, 712, 705, 721, 709]);
  ink('#482425', 1.2, [680, 727, 689, 731, 697, 735, 701, 743]);
  ink('#f0aa64a0', 2.2, [659, 739, 666, 733, 675, 730, 682, 731]);
  for (const [y1, y2] of [
    [716, 718],
    [721, 723],
    [726, 728],
  ]) {
    ink('#3d2124', 1.6, [683, y1, 687, y2, 692, y2 - 1, 696, y1 - 2]);
    ink('#d5a074', 0.85, [685, y1 + 0.5, 689, y2 + 0.5, 693, y2 - 1.5, 695, y1 - 2.5]);
  }
  grain(leftUpper, 0.14);

  // Front (right) boot — facing slightly toward viewer, warm sunlight on right edge
  const rightBoot =
    'M734 718Q752 713 771 720L774 753Q776 768 758 776Q730 783 715 768Q710 760 721 748Q731 736 734 718Z';
  fill(DARK_INK, rightBoot);
  const rightUpper =
    'M736 720Q752 716 769 722L771 752Q772 764 756 770Q733 775 720 764Q715 758 725 747Q733 737 736 720Z';
  fill(wash(718, 750, 56, -8, '#532d29', '#8c492d', '#bd6f3d', '#f0a255'), rightUpper);
  fill('#2e1c26', 'M715 761Q732 775 756 770Q770 765 773 754L773 761Q769 772 755 777Q730 783 715 768Z');
  ink('#b66e40', 1.3, [718, 761, 734, 771, 754, 770, 769, 760]);
  fill('#6a3529', 'M734 720Q752 714 770 721L768 730Q751 724 734 729Z');
  ink('#f3a95e', 1.6, [742, 718, 753, 717, 763, 718, 770, 722]);
  // Subtle leather toe crease and warm curved vamp sheen (no oval sticker patch!)
  ink('#4d252699', 1.2, [724, 749, 738, 753, 752, 755, 762, 760]);
  ink('#52262688', 1.1, [753, 731, 757, 745, 760, 757, 764, 767]);
  ink('#f7ba6e88', 2.4, [724, 756, 732, 752, 744, 753, 753, 759]);
  // Crossed laces & eyelets centered neatly along the tongue
  for (let i = 0; i < 4; i++) {
    const y = 730 + i * 5.6;
    const xL = 736 - i * 1.4;
    const xR = 750 - i * 1.1;
    oval('#2f1b21', xL, y, 1.3, 1.3);
    oval('#2f1b21', xR, y + 1, 1.3, 1.3);
    ink('#392023', 1.5, [xL + 0.5, y, xL + 4.5, y + 2, xR - 4, y + 3.2, xR - 0.5, y + 1.5]);
    ink('#392023', 1.4, [xL + 0.5, y + 3.2, xL + 4.5, y + 1.5, xR - 4, y, xR - 0.5, y + 1]);
  }
  ink('#3d2224', 1.4, [743, 727, 737, 723, 734, 728, 741, 730]);
  ink('#3d2224', 1.4, [744, 727, 751, 724, 752, 729, 746, 730]);
  ink('#ffbd62', 2.2, [769, 724, 771, 736, 772, 749, 770, 758]);
  dryBrush(701, '#ffcf7a44', 754, 729, 28, 5, 1.5);
  grain(rightUpper, 0.14);
}

function paintSkirtAndBodice(ctx: CanvasRenderingContext2D, cardiganColor: 'mesquite' | 'brick' = 'mesquite') {
  const { fill, wash } = shapes(ctx);
  const { ink, grain, dryBrush } = tools(ctx);

  const isBrick = cardiganColor === 'brick';
  const bodiceStops: [string, string, string, string] = isBrick
    ? ['#3d2028', '#7c3834', '#975347', '#b86c52']
    : ['#2d3735', '#38615a', '#495b45', '#676b45'];
  const bodiceShadow = isBrick ? '#2c1a24a6' : '#232c31a6';
  const bodiceCrease = isBrick ? '#2c1a24' : '#1f282a';
  const bodiceHighlight = isBrick ? '#c4765a4d' : '#7e82534d';

  // Pleated plum-brown skirt with warm golden back edge
  const skirtOutline =
    'M654 402Q789 360 808 482L847 642Q818 666 800 662L802 676Q756 704 654 681Q636 565 654 402Z';
  fill(DARK_INK, skirtOutline);
  const skirtFill =
    'M656 404Q786 364 805 484L844 640Q816 663 798 659L800 674Q755 700 656 678Q640 562 656 404Z';
  fill(wash(662, 588, 174, -40, '#3e2531', '#5a2d36', '#74383b', '#9e4e3f'), skirtFill);

  fill('#2e1a2870', 'M728 595L735 686L712 686L719 595Z');
  fill('#2e1a2860', 'M766 575L789 676L766 681L755 580Z');
  fill('#a45a4648', 'M778 518Q795 572 805 652L791 656Q780 578 766 520Z');
  ink('#2b1725aa', 1.6, [704, 620, 703, 646, 700, 666, 698, 682]);
  ink('#2b1725aa', 1.8, [748, 616, 750, 642, 752, 662, 754, 681]);
  ink('#2b1725aa', 1.7, [788, 594, 796, 620, 801, 640, 802, 658]);
  fill('#ffb85a', 'M772 414Q816 436 846 639L836 644Q814 486 772 414Z');
  ink('#ffdc85', 2.4, [779, 424, 808, 466, 828, 558, 844, 637]);
  grain(skirtFill, 0.14);

  // Cardigan shirt bodice & upper back shoulder
  const bodiceOutline =
    'M668 313Q712 293 754 311Q800 328 776 424L678 435L642 456Q584 456 597 416L628 377Q640 338 668 313Z';
  fill(DARK_INK, bodiceOutline);
  const bodiceFill =
    'M670 316Q711 298 750 314Q795 330 772 421L676 431L644 451Q588 451 601 416L631 378Q643 341 670 316Z';
  fill(wash(624, 412, 152, -76, ...bodiceStops), bodiceFill);
  fill(bodiceShadow, 'M676 334L689 402L672 440Q642 376 620 409Q640 380 662 389Z');
  ink(bodiceCrease, 1.5, [651, 355, 646, 376, 639, 392, 628, 405]);
  ink(bodiceHighlight, 1.4, [728, 326, 742, 344, 751, 366, 754, 389]);

  // Broken dappled golden afternoon sunlight along right shoulder
  fill('#f69c46', 'M739 312Q787 314 780 398L768 410Q774 342 748 319Z');
  dryBrush(412, '#ffd076c8', 748, 319, 86, 13, 1.32);
  dryBrush(413, '#ffae4cb0', 756, 348, 62, 10, 1.44);
  ink('#ffe08c', 2.2, [738, 310, 766, 312, 783, 336, 780, 386]);
  grain(bodiceFill, 0.14);
}

function paintApronAndSunPocket(ctx: CanvasRenderingContext2D) {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, grain, dryBrush } = tools(ctx);

  // Cream linen bow tied behind the waist
  const bowOutline = 'M765 418Q806 393 803 422Q829 434 818 452Q827 466 804 472L774 443Z';
  fill(DARK_INK, bowOutline);
  fill(wash(768, 412, 46, 52, '#ffdfa0', '#eec185', '#c88c64'),
    'M766 420Q803 397 800 423Q825 434 814 450Q823 464 804 469L776 442Z');
  ink('#9b6046', 1.3, [778, 429, 791, 425, 800, 423, 807, 429]);
  ink('#9b6046', 1.2, [779, 439, 791, 444, 801, 452, 809, 462]);
  ink('#fff1d1', 1.6, [774, 416, 788, 408, 798, 409, 801, 419]);

  // Scalloped cream V-notch undershirt collar peeking above apron bib
  fill(DARK_INK, 'M684 316Q705 312 726 320Q724 344 716 355Q706 367 696 369Q687 360 682 344Z');
  fill(wash(686, 326, 34, 34, '#ffecd0', '#e5c199'),
    'M686 320Q705 316 724 323Q721 342 714 352Q705 362 696 364Q689 357 684 343Z');
  ink('#8f5742', 1.1, [698, 336, 699, 344, 698, 353, 697, 362]);
  ink('#a6684f', 1.0, [690, 328, 694, 335, 699, 338, 707, 331]);

  // Main apron — straps wrapping neck, fitted bib, waist band, soft draped skirt
  const apronPath =
    'M668 313L679 314Q660 368 686 373L709 371L730 313L741 315L720 389L729 412L776 422Q809 456 815 612Q768 640 704 644Q662 642 626 616Q636 492 678 424Q642 388 668 313Z';
  fill(DARK_INK, apronPath);
  const apronFill =
    'M670 315L678 316Q658 370 685 375L710 373L731 315L739 317L718 390L728 414L774 424Q806 457 812 610Q766 637 704 641Q664 639 629 614Q639 494 680 425Q645 389 670 315Z';
  fill(wash(648, 488, 158, -24, '#c4835c', '#e6b27e', '#f7cf95', '#ffdf9f'), apronFill);

  fill('#7a44344e', 'M728 334Q731 372 691 412L733 434L766 425Q719 408 728 334Z');
  fill('#8c4f3b40', 'M712 436Q704 494 712 560L694 562Q698 494 712 436Z');
  fill('#743e323c', 'M765 446L786 440Q800 508 806 610L785 620Q778 525 765 446Z');
  fill('#c88b61', 'M670 423Q722 414 771 420L774 434Q724 424 667 438Z');
  ink('#8e523a', 1.3, [669, 424, 704, 419, 738, 418, 771, 421]);
  ink('#ffdf9e', 1.2, [670, 428, 704, 423, 738, 422, 770, 425]);
  ink('#9a5f465e', 1.0, [632, 608, 668, 628, 728, 638, 807, 605]);
  ink('#ffe39c', 2.2, [773, 425, 796, 468, 806, 535, 811, 608]);
  ink('#fff1d1b0', 1.3, [671, 317, 667, 336, 667, 355, 676, 370]);
  ink('#fff1d1b0', 1.3, [732, 317, 727, 339, 722, 359, 714, 371]);
  dryBrush(421, '#fff0c42a', 742, 460, 128, 14, 1.45);
  grain(apronFill, 0.12);

  // Stitched Sun Pocket on right hip — soft curved corners, no boxy shadow
  const px = 729;
  const py = 479;
  const pw = 62;
  const ph = 64;
  const pocketPath =
    `M${px} ${py + 3}Q${px + pw / 2} ${py - 2} ${px + pw} ${py + 2}` +
    `L${px + pw - 2} ${py + ph - 14}Q${px + pw - 3} ${py + ph - 1} ${px + pw - 16} ${py + ph}` +
    `L${px + 15} ${py + ph + 1}Q${px + 2} ${py + ph} ${px + 1} ${py + ph - 13}Z`;
  fill('#7e463532',
    `M${px + 2} ${py + ph - 10}Q${px + pw / 2} ${py + ph + 8} ${px + pw - 2} ${py + ph - 9}` +
    `L${px + pw - 3} ${py + ph - 1}Q${px + pw / 2} ${py + ph + 10} ${px + 4} ${py + ph}Z`);
  fill(wash(px, py + 8, pw, ph - 10, '#fae0ad', '#f4cc8f', '#dfab74'), pocketPath);
  fill('#985a4142', `M${px + 1} ${py + 4}Q${px + pw / 2} ${py} ${px + pw - 1} ${py + 3}L${px + pw - 1} ${py + 9}Q${px + pw / 2} ${py + 6} ${px + 1} ${py + 9}Z`);
  ink('#7d463599', 1.3, [px, py + 3, px + pw / 2, py - 1, px + pw, py + 2, px + pw, py + 2]);
  ink('#7d4635aa', 1.2, [px + 1, py + 4, px + 1, py + ph - 18, px + 2, py + ph - 3, px + 16, py + ph + 1]);
  ink('#7d4635aa', 1.2, [px + 16, py + ph + 1, px + pw / 2, py + ph + 1, px + pw - 15, py + ph, px + pw - 2, py + ph - 13]);
  ink('#7d46358c', 1.1, [px + pw, py + 3, px + pw - 1, py + 22, px + pw - 1, py + 38, px + pw - 2, py + ph - 14]);
  for (let i = 0; i < 8; i++) {
    const sx = px + 6 + i * 6.8;
    ink('#9e5e44', 0.85, [sx, py + 8, sx + 1.5, py + 7.7, sx + 2.8, py + 7.7, sx + 4, py + 8]);
  }
  const scx = px + pw * 0.49;
  const scy = py + ph * 0.67;
  oval('#97534728', scx, scy - 2, 16, 12);
  fill('#9e372f', `M${scx - 12} ${scy}A12 10.5 0 0 1 ${scx + 12} ${scy}Q${scx} ${scy - 4} ${scx - 12} ${scy}Z`);
  fill('#c8513c', `M${scx - 8} ${scy - 1.5}A8 6.5 0 0 1 ${scx + 8} ${scy - 1.5}Q${scx} ${scy - 4.5} ${scx - 8} ${scy - 1.5}Z`);
  const rays = 9;
  for (let i = 0; i < rays; i++) {
    const angle = Math.PI + ((i + 0.35) / (rays - 0.3)) * Math.PI;
    const r0 = 14;
    const r1 = i % 2 === 0 ? 21 : 18;
    const x0 = scx + Math.cos(angle) * r0;
    const y0 = scy + Math.sin(angle) * r0 * 0.88 - 1;
    const x1 = scx + Math.cos(angle) * r1;
    const y1 = scy + Math.sin(angle) * r1 * 0.88 - 1;
    ink('#973830', 1.85, [x0, y0, (x0 + x1) / 2, (y0 + y1) / 2 - 0.4, (x0 + x1) / 2, (y0 + y1) / 2 + 0.4, x1, y1]);
  }
  grain(pocketPath, 0.11);
}

function paintHeadAndHair(ctx: CanvasRenderingContext2D, pose: MotionPose = REST_POSE) {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, grain, dryBrush } = tools(ctx);
  const random = mulberry32(STUDY.seed ^ 204);

  // Pivot subtly around neck base (712, 312) — eyes lead head via pose.eyeX/eyeY.
  ctx.save();
  ctx.translate(712, 312 + pose.headShiftY * 1.4);
  ctx.rotate(pose.headTilt * 0.032);
  ctx.translate(-712, -312);

  // Back messy high bun — fluffy organic curl lobes with golden backlit rim wisps
  const bunPath =
    'M612 226Q588 214 600 189Q598 166 622 165Q636 146 664 156Q688 144 710 166Q726 180 718 208Q714 222 690 232L622 234Z';
  // Backlit golden halo rim curls (individual fine wisps following the lobes)
  ink('#ffbf58', 3.4, [602, 192, 600, 174, 616, 162, 632, 162]);
  ink('#ffd87a', 3.6, [634, 158, 650, 146, 670, 150, 682, 160]);
  ink('#ffd97c', 3.4, [676, 154, 694, 147, 711, 158, 719, 178]);
  ink('#ffae48', 3.0, [708, 168, 722, 176, 726, 192, 719, 208]);
  // Delicate stray flyaway curl arcs above bun like the illustration
  ink('#ffcf6c', 1.9, [644, 154, 656, 143, 674, 145, 684, 155]);
  ink('#502a24', 1.8, [642, 156, 655, 146, 672, 148, 682, 156]);
  ink('#ffbe58', 1.8, [694, 157, 707, 150, 721, 160, 723, 174]);
  ink('#4c2823', 1.7, [618, 166, 622, 154, 635, 150, 646, 156]);

  fill(DARK_INK, bunPath);
  fill(wash(602, 204, 114, -36, '#301d23', '#492925', '#6b3a2b'), bunPath);
  // Layered inner curl sheen waves so bun reads as silky coiled curls
  fill('#5a3026cc', 'M610 212Q610 182 639 177Q654 160 676 172Q694 162 710 182Q674 172 646 200Z');
  fill('#78422f99', 'M638 174Q656 158 676 170Q684 162 698 168Q676 170 658 182Z');
  ink('#2a171f', 1.8, [610, 205, 626, 189, 649, 185, 671, 192]);
  ink('#2a171f', 1.7, [652, 177, 669, 167, 689, 171, 705, 187]);
  ink('#2a171f', 1.5, [626, 176, 639, 166, 654, 167, 664, 174]);
  ink('#ffae4899', 1.5, [695, 164, 707, 164, 717, 174, 719, 189]);
  grain(bunPath, 0.05);

  // Soft folded brick-coral hair ribbon wrapping bun base with two swallowtails
  ctx.save();
  ctx.translate(668, 212);
  ctx.rotate(pose.ribbonLag * 0.08);
  ctx.translate(-668, -212);
  fill(DARK_INK, 'M684 198Q642 206 599 246L617 262L604 311L631 299L647 311L652 260L689 227Z');
  fill('#7d2b30', 'M644 233L619 262L606 307L631 296L646 308L650 255Z');
  fill(wash(606, 250, 74, -44, '#a63631', '#cc4f39', '#e56c4b'),
    'M681 201Q639 213 604 246L623 260L640 246L683 220Z');
  // Small ribbon fold loop tucked at the back of the knot
  fill('#9e3330', 'M652 206Q634 202 624 218Q628 228 648 222Z');
  ink('#ef845c', 1.3, [632, 212, 640, 206, 648, 206, 654, 210]);
  // Front ribbon band wrapping over the bun base
  fill(wash(662, 205, 44, 18, '#8d3030', '#cb4d38', '#ef7650'),
    'M658 214Q676 196 704 202L700 216Q679 211 662 227Z');
  ink('#682026', 1.5, [656, 224, 646, 232, 636, 244, 626, 258]);
  ink('#ef845c', 1.6, [620, 235, 638, 219, 660, 209, 680, 205]);
  ink('#ffba78aa', 1.4, [680, 202, 689, 201, 697, 202, 703, 205]);
  ink('#4d1c24', 1.4, [622, 260, 629, 274, 633, 286, 632, 297]);
  ctx.restore();

  // Nape curls behind ear and neck
  fill(DARK_INK, 'M644 266Q626 283 639 302Q648 313 662 307Q652 320 674 317L690 296Z');
  fill('#412322', 'M649 271Q635 284 645 298Q653 306 666 302Q661 314 676 311L688 294Z');

  // Neck & warm collarbone shadow beneath chin
  fill(DARK_INK, 'M681 285L738 290L726 352L696 370L675 336Z');
  fill(wash(682, 312, 48, 26, '#c27147', '#e7965d', '#f5ac6d'), 'M684 288L735 292L724 348L696 364L678 334Z');
  fill('#7e3a3290', 'M684 292Q712 320 734 316L729 332Q702 326 683 310Z');
  ink('#ffcf8c90', 1.4, [725, 318, 722, 330, 718, 341, 714, 349]);

  // Back of hair bob silhouette — soft scalloped waves catching warm dusk rim
  const hairBack =
    'M668 220Q714 192 756 206Q778 202 788 222Q814 232 800 272Q794 288 792 306Q780 322 764 312L694 300Q642 324 643 276Q634 246 668 220Z';
  ink('#ffca6e', 3.4, [704, 203, 726, 196, 748, 199, 764, 209]);
  ink('#ffd97c', 3.5, [752, 203, 774, 205, 790, 220, 796, 240]);
  ink('#ffae48', 3.0, [786, 224, 807, 237, 806, 259, 794, 279]);
  ink('#ffbe58', 2.4, [792, 266, 801, 282, 797, 298, 785, 309]);
  fill(DARK_INK, hairBack);
  fill(wash(662, 258, 128, -32, '#2d1c23', '#492925', '#6b3a2b'), hairBack);
  fill('#78422f78', 'M684 224Q718 206 750 214Q732 228 706 234Z');
  ink('#2a171f', 1.6, [680, 230, 712, 210, 746, 208, 772, 222]);
  grain(hairBack, 0.05);

  // Smooth, appealing three-quarter head contour (one continuous soft cheek!)
  const headOutline =
    'M686 244Q748 222 773 244Q776 258 773 268Q781 278 774 287Q770 294 766 300Q756 320 734 318Q712 315 697 297Q671 301 674 277Q675 266 686 266Z';
  fill('#8a4534', headOutline);
  const faceFill =
    'M689 246Q748 226 771 246Q774 259 771 269Q778 278 772 286Q768 293 764 299Q754 317 733 315Q711 312 699 294Q676 298 678 278Q679 269 690 272Z';
  fill(wash(696, 264, 78, 28, '#c96f48', '#eb965e', '#f8b272', '#ffd194'), faceFill);

  // Visible rounded left ear with soft inner concha curve
  fill('#a8563c', 'M678 269Q667 271 669 286Q672 300 688 296Q694 287 691 273Z');
  fill(wash(672, 282, 18, 4, '#d1784d', '#f19f67'), 'M679 271Q670 273 672 285Q674 296 687 293Q691 286 689 275Z');
  ink('#884130', 1.35, [676, 276, 682, 276, 686, 282, 682, 289]);
  ink('#ffca8899', 1.25, [672, 276, 671, 281, 672, 286, 675, 290]);

  // Soft subtle nose shading (no harsh cheek bump)
  fill('#d6784e2e', 'M763 278Q771 282 770 286Q765 288 761 284Z');
  ink('#8a423299', 1.15, [763, 287, 767, 289, 770, 287, 771, 285]);
  ink('#ffe3b899', 1.15, [767, 273, 770, 278, 772, 282, 771, 284]);

  // Cheek blush & warm cinnamon freckles across cheeks & nose bridge
  oval('#c8523d42', 725, 290, 12, 5.5, 0.14);
  oval('#c8523d38', 760, 290, 7.5, 4, -0.08);
  const freckleSpots: readonly [number, number, number][] = [
    [716, 288, 0.9], [722, 291, 1.05], [726, 287, 0.85], [730, 292, 1.0],
    [734, 289, 0.9], [739, 291, 0.8], [748, 288, 0.8], [754, 289, 0.95],
    [759, 287, 0.85], [763, 290, 0.85], [720, 294, 0.78], [728, 294.5, 0.8],
    [735, 286 + random() * 0.4, 0.75],
  ];
  for (const [fx, fy, fr] of freckleSpots) {
    oval('#8e3d2a8c', fx, fy, fr, fr * 0.86);
  }

  // Expressive warm brows (softly fuller dark arch matching reference warmth)
  ink('#371f23', 4.1, [716, 267, 728, 258, 739, 258, 747, 263]);
  ink('#371f23', 3.1, [755, 263, 761, 259, 767, 260, 772, 265]);

  // Soft eyelid creases
  ink('#7d3c2d80', 1.2, [723, 270, 732, 266, 741, 267, 746, 271]);
  ink('#7d3c2d6e', 1.1, [757, 271, 763, 268, 768, 269, 772, 272]);

  // Fond almond eyes glancing down-right toward the cat (irises shift first via eyeX/eyeY; soft blink).
  const ex = pose.eyeX * 1.9;
  const ey = pose.eyeY * 1.1;
  const blink = Math.max(0, Math.min(1, pose.blink));
  if (blink < 0.72) {
    fill('#fff4df', 'M722 276Q733 269 747 276Q746 286 732 284Q724 282 722 276Z');
    oval('#2f191e', 740 + ex, 278.5 + ey, 5.4, 5.4);
    oval('#884224', 740 + ex, 280.6 + ey, 3.6, 2.7);
    oval('#201015', 741.1 + ex, 278.4 + ey, 2.8, 3.0);
    oval('#fff7d6', 737.6 + ex, 275.8 + ey, 1.9, 1.9);
    oval('#fff7d6cc', 742.6 + ex, 280.9 + ey, 0.9, 0.9);
    if (blink > 0.05) {
      // Descending warm skin eyelid during blink
      const lidY = 270 + blink * 14;
      fill('#eba168', `M720 269H749V${lidY}Q734 ${lidY + 3} 720 ${lidY}Z`);
    }
    ink('#29161d', 3.3, [718, 273 + blink * 6, 728, 270 + blink * 9, 740, 271 + blink * 9, 748, 277 + blink * 3]);
    ink('#29161d', 2.0, [716, 271 + blink * 5, 720, 273 + blink * 6, 724, 274 + blink * 6, 727, 274 + blink * 6]);
    ink('#7a3e3088', 1.1, [725, 282, 731, 285, 738, 285, 744, 283]);

    fill('#fff4df', 'M756 276Q764 271 772 277Q771 286 762 284Q757 283 756 276Z');
    oval('#2f191e', 766.5 + ex * 0.72, 279 + ey * 0.85, 3.8, 4.6);
    oval('#884224', 766.5 + ex * 0.72, 280.7 + ey * 0.85, 2.5, 2.0);
    oval('#201015', 767.3 + ex * 0.72, 278.8 + ey * 0.85, 2.0, 2.4);
    oval('#fff7d6', 765 + ex * 0.72, 276.6 + ey * 0.85, 1.35, 1.35);
    if (blink > 0.05) {
      const lidY = 271 + blink * 12.5;
      fill('#f6b479', `M755 270H774V${lidY}Q764 ${lidY + 2.5} 755 ${lidY}Z`);
    }
    ink('#29161d', 2.7, [754, 275 + blink * 5, 761, 271 + blink * 8, 768, 272 + blink * 8, 773, 277 + blink * 3]);
  } else {
    // Full calm blink arc
    ink('#29161d', 2.8, [720, 278, 728, 283, 739, 283, 747, 278]);
    ink('#29161d', 2.3, [755, 279, 761, 283, 767, 283, 772, 279]);
  }

  // Warm knowing closed smile turned gently toward the cat
  ink('#5b2527', 2.0, [732, 297, 742, 304, 752, 303, 759, 297]);
  ink('#a64d3b70', 1.0, [735, 301, 743, 305, 750, 305, 755, 302]);

  // Soft side-swept curled bangs (NO sharp triangle hanging between the eyes!)
  const bangPath =
    'M656 254Q680 226 726 220Q762 216 779 242Q764 238 749 243Q746 253 736 247Q728 242 718 250Q706 257 696 266Q698 255 696 248Q678 258 668 274Z';
  fill(DARK_INK, bangPath);
  fill(wash(690, 232, 82, 8, '#382124', '#553028', '#75412f'),
    'M668 246Q704 220 752 222Q771 226 777 242Q762 236 747 242Q734 248 724 243Q710 245 694 258Q678 258 668 246Z');
  // Subtle curved strand separating the parted bangs
  ink('#6a3c2d', 1.4, [734, 224, 744, 228, 752, 235, 754, 244]);
  ink('#6a3c2d', 1.3, [704, 227, 718, 229, 728, 236, 732, 245]);

  // Wispy S-curl in front of left ear
  fill(DARK_INK, 'M692 254Q682 274 695 290Q703 299 696 314Q712 303 703 285Q693 273 702 255Z');
  ink('#6d3d2e', 1.4, [695, 258, 690, 272, 698, 286, 702, 301]);
  // Delicate backlit curl wisp falling beside right cheek & extra golden outer hair curls
  fill(DARK_INK, 'M776 236Q790 254 784 278Q780 293 773 302Q789 294 791 273Q794 252 780 233Z');
  ink('#ffbf5c', 2.0, [782, 238, 792, 256, 790, 276, 782, 294]);
  ink('#ffcf6c', 1.9, [792, 240, 804, 248, 805, 263, 796, 276]);
  ink('#5b3227', 1.4, [786, 224, 796, 236, 799, 254, 792, 272]);
  // Soft rounded crown sheen & sunlit rim on bangs
  ink('#ffcf72', 2.1, [728, 221, 745, 220, 761, 225, 773, 236]);
  dryBrush(209, '#ffcf7866', 710, 212, 46, 7, -0.18);
  ink('#392c36', 1.7, [698, 296, 712, 313, 733, 318, 754, 312]);
  ctx.restore();
}

export const robinFigure = (
  ctx: CanvasRenderingContext2D,
  pose: MotionPose = REST_POSE,
  cardiganColor: 'mesquite' | 'brick' = 'mesquite',
  appearance: AppearanceRecipe | null = null,
  lightKey: LightKey = 'dusk',
  loafMark: LoafRecipe | null = null,
  wearableArt: CanvasImageSource | null = null,
) => {
  if (appearance && appearance.customized) {
    renderKitchenResidentBody(ctx, appearance, pose, lightKey, loafMark, wearableArt);
    return;
  }
  // Boots and socks remain 100% locked to the floorboards (zero sliding feet!).
  paintBootsAndSocks(ctx);

  // Subtle torso/weight settle into hips; keep skirt hem seamless over socks.
  ctx.save();
  ctx.translate(pose.torsoSettle * 0.8, pose.torsoSettle * 2.2);
  paintSkirtAndBodice(ctx, cardiganColor);
  paintApronAndSunPocket(ctx);
  if (wearableArt) {
    // Draw placed Junk Drawer transfer gently onto stock Robin's apron bib.
    ctx.save();
    ctx.drawImage(wearableArt, 672, 344, 46, 46);
    ctx.restore();
  }
  paintHeadAndHair(ctx, pose);
  ctx.restore();
};
