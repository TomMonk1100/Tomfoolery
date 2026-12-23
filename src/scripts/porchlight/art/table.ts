import { mulberry32 } from '../../lander/rng';
import { paintBakedLoaf } from '../activities/breadBench';
import { STUDY } from '../composition';
import { resolveLight, type LightState, type PropOffsets } from '../lighting';
import type { ExtraPlateState } from '../sim/types';
import { paintTableLight } from './light';
import { tools } from './materials';
import { mug } from './mug';
import { shapes, type Paint } from './shapes';

const outline = '#2d2029';

// Both grain paths part around the same knot and meet again downstream.
function wood(ctx: CanvasRenderingContext2D) {
  const { fill, oval } = shapes(ctx);
  const { ink, dryBrush, grain } = tools(ctx);
  return (path: string, seed: number, length: number, width: number) => {
    const random = mulberry32(STUDY.seed ^ seed);
    ctx.save();
    ctx.clip(new Path2D(path));
    for (let i = 0; i < length * width / 230; i++) {
      dryBrush(seed + i, i % 3 ? '#331d2c16' : '#ffbe7816',
        random() * length - 15, random() * width, 18 + random() * 40, 4 + random() * 5);
    }
    for (let i = 0; i < width / 7; i++) {
      const x = random() * length * 0.64;
      const y = 3 + random() * (width - 6);
      const span = Math.min(length - x, 60 + random() * 110);
      const knot = i === 1 && seed % 3 !== 0;
      for (const d of [-1, 1]) {
        const bend = knot ? d * 6 : -1;
        ink('#351b2c70', 1, [x, y + d, x + span * 0.32, y + d - 2,
          x + span * 0.64, y + bend + d, x + span, y + d]);
      }
      if (knot) {
        oval('#321e2d91', x + span / 2, y - 0.7, 6, 1.9);
        oval('#c37e4f88', x + span / 2, y - 0.5, 3, 0.8);
      }
    }
    // Little islands of exposed honey-colored wood.
    for (let i = 0; i < length * width / 310; i++) {
      const x = random() * length;
      const y = random() * width;
      fill('#cf855341', `M${x} ${y}l3 -1l1 .6l4 -.4l-1 1.6l-5 .4Z`);
    }
    grain(path, 0.17);
    ctx.restore();
  };
}

const base: Paint = (ctx) => {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, contact, grain, dryBrush } = tools(ctx);
  const timber = wood(ctx);

  fill(wash(150, 732, 519, 10, '#30223593', '#2d203198', '#32213669'),
    'M0 715L330 626L659 665L628 784L454 841L0 773Z');
  fill('#271c3091', 'M0 831L157 771L187 792L0 868Z M76 781L331 712L350 731L145 791Z M430 900L560 856L583 872L521 900Z M476 840L633 782L649 800L531 851Z');
  for (const [x, y] of [[173, 792], [337, 729], [570, 874], [632, 799]]) {
    contact(x - 10, y, 46, 11, -0.17, 0.87);
  }

  function leg(x: number, y: number, scale: number, height: number, lit: boolean) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, height / 200);
    // Mortised shoulder, bead, turned pear and square foot.
    const shoulder = 'M-28 -12L28 -16V51L11 61L-27 55Z';
    const shaft = 'M-17 46C-22 59 -20 67 -13 70Q-18 76 -12 82C-31 96 -10 133 -15 159Q-17 165 -12 171H13Q17 163 14 158C11 130 30 95 13 82Q19 77 14 71Q22 62 17 48Z';
    const foot = 'M-18 168L-6 163L18 166V194L6 201L-18 197Z';
    const side = lit ? '#b96237' : '#684033';
    const light = lit ? '#ffad58' : '#a45c39';
    fill(outline, foot);
    fill('#453435', 'M-16 170L5 174V199L-16 195Z');
    fill(side, 'M6 173L16 168V193L6 198Z');
    fill(light, 'M-16 169L-5 165L16 167L5 173Z');
    fill(outline, shaft);
    fill(wash(-19, 100, 39, 0, '#342731', '#453736', '#654032', side, light),
      'M-15 54Q-21 67 -9 70Q-16 76 -9 82C-29 99 -8 132 -13 160Q-16 173 8 168Q14 167 12 158C9 130 28 95 10 82Q16 76 10 70Q22 54 11 52Z');
    fill('#2b242b8c', 'M-18 55H14L10 69Q-11 78 -18 64Z M-10 83L10 83Q3 94 5 121L0 101L-4 161Q-7 135 -12 115Z');
    for (const h of [69, 81, 158]) {
      ink(outline, 2.5, [-15, h - 2, -9, h + 3, 7, h + 6, 15, h - 1]);
      ink(light, 1.5, [0, h + 4, 6, h + 4, 11, h + 4, 14, h + 1]);
    }
    ink(light, 3.1, [10, 85, 23, 98, 10, 112, 10, 147]);
    ink('#382228b3', 1.6, [5, 89, 16, 100, 4, 137, 6, 153]);
    ink('#271e2b88', 1, [3, 92, 13, 99, 2, 134, 4, 143]);
    dryBrush(x, '#faad634f', 11, 91, 43, 7, 1.65);
    fill(outline, shoulder);
    fill(wash(0, 15, 0, 46, '#271f29', '#463635'), 'M-26 0H10V59L-25 53Z');
    fill(wash(21, 17, 0, 31, '#392526', side), 'M11 0H26V50L11 58Z');
    ink(light, 1.7, [24, 24, 25, 40, 23, 43, 24, 51]);
    for (const a of [-18, -5, -2, 4, 16]) {
      ink('#24192675', 1.3, [a, 16, a + 2, 34, a - 2, 51, a, 55]);
      oval('#be764969', a, 28 + (a * x % 13), 1.3, 3, 0.11);
    }
    grain(shoulder + shaft + foot, 0.21);
    if (!lit) fill('#1e222c40', shoulder + shaft + foot);
    ctx.restore();
  }

  leg(337, 582, 0.74, 147, false);
  leg(632, 619, 0.91, 180, true);
  // Side stretchers disappear into the inside of each front leg.
  for (const [x, y, width, rise] of [[173, 747, 158, 57], [570, 818, 54, 66]]) {
    ctx.save();
    ctx.transform(1, -rise / width, 0, x > 500 ? 1.45 : 1, x, y);
    const rail = `M0 0h${width}v15H0Z`;
    fill(outline, rail);
    fill(x > 500 ? '#8d5038' : '#543937', `M0 2h${width - 1}v11H0Z`);
    fill(x > 500 ? '#f19a51' : '#97603f', `M0 1h${width - 1}v3H0Z`);
    timber(rail, x, width, 15);
    ctx.restore();
  }
  ctx.save();
  ctx.transform(1, 0.176, 0, 1, 170, 617);
  const apron = 'M0 0H400V44H0Z';
  fill(outline, apron);
  fill(wash(0, 4, 0, 37, '#241e27', '#30272d', '#493834'), 'M0 0H400V42H0Z');
  timber(apron, 240, 400, 44);
  ctx.restore();
  fill(outline, 'M571 675L700 604V649L571 733Z');
  fill(wash(643, 645, 9, 31, '#462626', '#a65935'), 'M572 675L698 606V648L572 730Z');
  dryBrush(738, '#ffab6238', 600, 704, 93, 8, -0.57);
  leg(173, 610, 0.97, 182, false);
  leg(570, 675, 1.06, 199, true);
};

const slab = (ctx: CanvasRenderingContext2D, light: LightState) => {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, grain, dryBrush } = tools(ctx);
  const timber = wood(ctx);
  const random = mulberry32(STUDY.seed ^ 319);
  const top = 'M108 585Q107 583 113 582L417 486Q421 485 427 487L772 564Q776 565 771 568L605 673Q602 675 597 673Z';
  const front = 'M108 584L602 673V694L111 610Q108 609 108 605Z';
  const end = 'M602 673L774 565L772 585Q772 589 768 591L602 694Z';
  fill(outline, 'M106 585L421 484L776 565L774 586Q774 590 768 593L602 697L110 612Q106 610 106 605Z');
  fill(wash(150, 600, 460, 80, '#493031', '#624033', '#553331', '#793f2f'), front);
  fill(wash(619, 661, 14, 24, '#ffac58', '#c56c3d', '#87402e'), end);

  // The boards fan out toward the viewer. Carry each join over the bullnose
  // and down the end grain, keeping nicks and catches of sunlight aligned.
  const colors = ['#714236', '#794536', '#774134', '#754338', '#804837'];
  ctx.save();
  ctx.clip(new Path2D(top));
  fill(wash(110, 583, 550, -25, '#533733', '#97503a', '#a75b39'), top);
  const count = 10;
  for (let i = 0; i < count; i++) {
    ctx.save();
    const t = i / count;
    const x = 108 + 313 * t;
    const y = 584 - 98 * t;
    const length = 494 - 141 * t;
    ctx.transform(1, (89 - 10 * t) / length, -2.4 + t * 0.9, 1, x, y);
    const path = `M0 0H${length + 4}V22H0Z`;
    fill(colors[i % colors.length], path);
    timber(path, 310 + i, length, 18);
    ctx.restore();
  }
  fill(wash(151, 584, 525, -28, '#31243560', '#b9563100', '#fe833935'), top);
  paintTableLight(ctx, light);
  // A few shallow knife marks in the work area.
  for (let i = 0; i < 15; i++) {
    const x = 390 + random() * 173;
    const y = 518 + random() * 88;
    ink('#ffc68047', 0.85, [x, y, x + 7, y - 4, x + 15, y - 8, x + 20, y - 11]);
  }
  ctx.restore();
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const x = 108 + 313 * t, y = 584 - 98 * t;
    const u = 602 + 172 * t, v = 673 - 108 * t;
    if (i) {
      ink('#38202bac', 1.6, [x, y, x + 95, y + 19, u - 97, v - 18, u, v]);
      ink('#ffb3735c', 1, [x, y + 1, x + 91, y + 19, u - 97, v - 16, u, v + 1]);
    }
    fill('#4e252ac9', `M${u - 3} ${v + 1}l3 -2l2 1l-2 4l-1 18l-1 -17Z`);
    ink('#ffdd88', 2.6, [u, v + 1, u + 3, v - 4, u + 14, v - 7, u + 16, v - 10]);
    ink('#ffc673', 1.6, [u + 2, v, u + 2, v + 1, u + 1, v + 10, u, v + 15]);
    for (let n = 0; n < 6; n++) {
      const offset = 2 + random() * 12;
      oval(n % 2 ? '#73303266' : '#ffbf706a', u + offset, v - 0.63 * offset + 4 + random() * 15, 1, 2, -0.1);
    }
  }
  for (let x = 110; x < 595; x += 4 + random() * 16) {
    const y = 584 + (x - 108) * 89 / 494;
    const size = 1 + random() * 6;
    const sunny = x > 542 || (x > 395 && x < 481) || (x > 256 && x < 311);
    fill(sunny ? '#ffac60' : '#ac603c', `M${x} ${y}l${size} -.4l3 2l-4 1l-3 -.2l-2 -1Z`);
    oval('#e889465e', x + 2, y + 3 + random() * 12, size * 0.5, 1, 0.19);
    if (random() < 0.23) fill('#39212ba1', `M${x} ${y}l6 -3l-4 5l-1 9Z`);
  }
  ink('#301c2b83', 1.6, [108, 590, 185, 603, 383, 640, 594, 677]);
  ink('#ffc470', 2.2, [539, 662, 556, 665, 587, 669, 603, 673]);
  dryBrush(781, '#ef87433c', 114, 598, 464, 12, 0.17);
  grain(front + end, 0.24);
  grain(top, 0.13);
};

const crockery: Paint = (ctx) => {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, grain, contact } = tools(ctx);
  function plate(x: number, y: number, scale: number, blue: boolean) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.rotate(-0.04);
    oval('#321f2fa6', -13, 14, 68, 20);
    contact(-4, 9, 78, 27, 0, 0.92);
    oval(outline, 0, 4, 70, 26);
    oval('#a96345', 0, 4, 68, 24);
    oval('#f8bc7d', 1, 2, 68, 24);
    oval('#663938', 0, 0, 70, 24);
    oval(wash(-40, 20, 83, -37, '#ce875f', '#f1b886', '#ffd090'), 0, 0, 68.5, 22.7);
    oval('#b37156', 0, 1, 47, 15);
    oval(wash(-14, -14, 8, 31, '#d59066', '#f3bb84'), 0, 3, 46.5, 14);
    const dye = blue ? '#414466' : '#536048';
    for (const d of [-1, 1]) {
      ctx.save();
      ctx.scale(d, 1);
      ink(dye, 1.6, [2, -14, 35, -19, 56, -5, 53, 8]);
      for (const [u, v, a] of [[8, -15, -0.34], [22, -14, 0.78], [32, -12, -0.3], [46, -7, 1.12], [52, -2, -0.55]]) {
        ctx.save();
        ctx.translate(u, v);
        ctx.rotate(a);
        fill(dye, 'M0 0Q3 -5 12 -1Q8 3 0 0Z');
        ctx.restore();
      }
      oval(dye, 3, -17, 2.8, 1.9);
      oval(dye, 58, 4, 2.7, 1.7, -0.4);
      ctx.restore();
    }
    ink('#81524c', 1.2, [-66, 5, -50, 26, 42, 30, 65, 6]);
    ink('#fff2c7', 2.1, [22, 22, 46, 19, 53, 16, 57, 13]);
    ink('#fff2c7', 1.6, [59, 12, 65, 10, 69, 4, 68, 1]);
    grain('M-68 0a68 23 0 1 0 136 0a68 23 0 1 0 -136 0Z', 0.13);
    ctx.restore();
  }
  plate(369, 575, 1, true);
  plate(523, 602, 0.74, false);
};

const flowers: Paint = (ctx) => {
  const { fill, wash, oval } = shapes(ctx);
  const { contact, grain, ink } = tools(ctx);

  contact(209, 565, 52, 14, -0.09);
  oval('#4325328c', 197, 568, 43, 10, -0.15);
  oval('#38262b', 215, 561, 25, 8);
  oval('#af6949', 215, 560, 23, 7);
  fill(outline, 'M230 491C261 452 272 499 242 523L238 513C259 491 252 472 235 500Z');
  fill('#eead69', 'M232 491C258 458 270 498 242 521L240 514C262 492 253 469 234 498Z');
  const body = 'M194 481C209 504 181 516 184 543Q186 563 216 564Q248 564 246 539C245 516 227 504 237 482Z';
  fill(outline, body);
  fill(wash(185, 532, 60, -12, '#8e594b', '#be805e', '#e3925e', '#ffcc83'),
    'M196 482C211 505 183 516 186 543Q188 561 216 562Q246 562 244 539C243 516 225 504 235 482Z');
  fill('#75403e7a', 'M197 485Q212 492 233 484L232 492Q227 494 202 493Q203 517 188 533Q195 514 200 501Z');
  oval('#462632', 215, 481, 24, 7);
  oval('#f7bf7f', 215, 481, 22.5, 6);
  oval('#563032', 215, 481, 19, 4.3);
  // Repeat the cobalt sprig from the larger plate.
  ink('#424368', 2.2, [195, 541, 203, 522, 221, 522, 235, 535]);
  fill('#424368', 'M202 533Q193 534 195 520Q203 521 202 533Z M205 529Q199 537 208 545Q214 535 205 529Z M214 526Q202 520 209 513Q218 518 214 526Z M217 526Q218 512 227 512Q228 520 217 526Z M218 527Q219 539 232 540Q230 530 218 527Z');
  oval('#4a4768', 191, 533, 2.5, 3.8);
  ink('#fff0bf', 3.3, [231, 505, 234, 515, 240, 520, 241, 530]);
  ink('#ffdf99', 4, [241, 533, 244, 541, 241, 551, 234, 555]);
  grain(body, 0.16);

  fill('#8c702b', 'M210 484Q196 460 176 464Q196 452 210 484Z M224 483Q227 461 251 463Q236 465 224 483Z M213 481Q223 447 239 440Q217 446 213 481Z');
  ink('#e4a143', 1.6, [205, 476, 197, 467, 192, 461, 177, 463]);
  ink('#e4a143', 1.2, [224, 481, 229, 466, 242, 462, 250, 463]);
  for (const [x, y, bend, size] of [
    [151, 448, -13, 0.72], [188, 392, 6, 0.93], [257, 419, -12, 1],
    [207, 421, 3, 0.88], [261, 454, 0, 0.71], [225, 406, 6, 0.86],
  ]) {
    const base = 216 + (x - 216) * 0.12;
    const mid = (x + base) / 2 + bend;
    ink('#4c4024', 3.4, [base, 484, base, 461, mid, y + 12, x, y]);
    ink('#e3a23a', 1.7, [base + 1, 484, base + 1, 461, mid + 1, y + 12, x + 1, y]);
    ink('#b58127', 3.4, [base, 476, mid, 458, mid - 2, 456, mid - 11, 449]);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((x - 216) / 85);
    ctx.scale(size, size * (0.61 + (x % 5) * 0.08));
    for (let j = 0; j < 6; j++) {
      ctx.rotate(1.04);
      fill(j < 3 ? '#d87911' : '#efa61c', 'M0 0C-8 -8 -2 -14 2 -10Q6 -8 0 0Z');
      ink('#ffc453', 1.4, [0, -1, 1, -4, 4, -10, 0, -11]);
    }
    oval('#773926', 0, 0, 3.5, 2.9);
    oval('#ffbf48', 1, -1, 1.7, 1);
    ctx.restore();
  }
};

/** Extra ceramic plate set on the open sunlit tabletop patch behind the cobalt plate. */
export const EXTRA_PLATE_CENTER = { x: 392, y: 522, hitRadius: 52 } as const;

function paintExtraPlate(ctx: CanvasRenderingContext2D, extra: ExtraPlateState) {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, contact, grain } = tools(ctx);

  ctx.save();
  ctx.translate(EXTRA_PLATE_CENTER.x, EXTRA_PLATE_CENTER.y);
  ctx.scale(0.62, 0.62);
  ctx.rotate(-0.04);

  // Soft grounded shadow + warm cream ceramic plate
  oval('#321f2f90', -10, 13, 66, 20);
  contact(-2, 8, 72, 24, 0, 0.88);
  oval(outline, 0, 4, 68, 25);
  oval('#a96345', 0, 4, 66, 23);
  oval('#f8bc7d', 1, 2, 66, 23);
  oval('#663938', 0, 0, 68, 23);
  oval(wash(-36, 18, 78, -32, '#d9966a', '#f7cf98', '#fff1d1'), 0, 0, 66, 21.5);
  oval('#b37156', 0, 1, 46, 15);
  oval(wash(-12, -12, 8, 28, '#e3a577', '#fce0b0'), 0, 2.5, 45, 13.5);
  ink('#81524c', 1.2, [-62, 5, -48, 24, 40, 28, 62, 5]);
  ink('#fff4d0', 2.0, [20, 20, 42, 17, 50, 14, 54, 11]);
  grain('M-66 0a66 22 0 1 0 132 0a66 22 0 1 0 -132 0Z', 0.12);

  // Outcome-specific keepsake detail tucked beside the warm marked slice.
  if (extra.outcome === 'wrapped_heel') {
    fill(outline, 'M-46 6Q-18 -14 38 -10L48 16Q6 24 -42 18Z');
    fill(wash(-30, -8, 68, 24, '#fff1d1', '#e8cfaa', '#caa27d'),
      'M-44 6Q-16 -12 36 -8L45 14Q8 21 -40 16Z');
    ink('#38615a', 2.2, [-34, 8, -10, 4, 16, 4, 38, 6]);
  } else if (extra.outcome === 'saved_slice_plate') {
    // Little folded cream note card peeking out under the slice edge.
    fill(outline, 'M18 10L46 4L52 17L24 23Z');
    fill('#fff1d1', 'M19 11L45 5.5L50.5 16L24.5 21.5Z');
    ink('#975347', 1.2, [25, 14, 32, 12.5, 38, 11, 44, 10]);
  } else {
    // Warm golden sunbeam crumb gleam for cat_claims_sun.
    oval('#ffd98070', -28, 8, 16, 6, -0.15);
  }

  // Scaled marked loaf slice carrying the player's actual score marks!
  paintBakedLoaf(ctx, extra.loaf, -2, -4, 38, 19, {
    baked: true,
    showFlour: true,
  });

  ctx.restore();
}

export const table = (
  ctx: CanvasRenderingContext2D,
  light: LightState = resolveLight(),
  props: PropOffsets = {},
  extraPlate: ExtraPlateState | null = null,
) => {
  base(ctx);
  slab(ctx, light);
  crockery(ctx);
  if (extraPlate) paintExtraPlate(ctx, extraPlate);
  flowers(ctx);
  mug(ctx, light, props.mug);
};
