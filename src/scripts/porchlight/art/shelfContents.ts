import { mulberry32 } from '../../lander/rng';
import { STUDY } from '../composition';
import { palette, tools } from './materials';
import { shapes, type Paint } from './shapes';

// Keep the existing kitchen silhouettes subdued against the back boards.
export const shelfContents: Paint = (ctx) => {
  const { fill, oval, wash } = shapes(ctx);
  const { contact, ink, grain, dryBrush } = tools(ctx);

  function bowl(x: number, y: number, scale: number, clay = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    contact(-7, 0, 41, 5, -0.09);
    const body = 'M-38 -33Q-36 -13 -23 -3Q-19 5 21 0Q34 -5 38 -35Z';
    fill(wash(-36, -20, 70, 5, ...(clay
      ? ['#512e30', '#89412e', '#b3633c', '#753326']
      : ['#795045', '#c18c68', '#f1bd83', '#d08c58'])), body);
    oval('#392932', 0, -34, 39, 6, -0.03);
    oval(clay ? '#a8593d' : '#d69c76', 0, -34, 37, 4.8, -0.03);
    oval(clay ? '#603129' : '#83584c', -1, -34, 32, 3.5, -0.03);
    ctx.save();
    ctx.clip(new Path2D(body));
    if (clay) {
      fill('#42252b66', 'M-38 -33Q-33 -22 37 -31L36 -26Q-6 -19 -36 -27Z');
      ink('#ee9151a6', 2.6, [34, -31, 31, -24, 29, -11, 24, -5]);
    } else if (scale < 1) {
      ink('#41405b', 4.8, [-37, -27, -29, -21, 26, -20, 37, -29]);
      ink('#484563', 1.6, [-35, -22, -13, -17, 26, -17, 35, -25]);
    } else {
      for (let x = -29; x < 31; x += 19) {
        const y = -18 - Math.abs(x) * 0.08;
        ink('#474059', 1.5, [x - 5, y + 2, x, y - 1, x + 6, y + 1, x + 11, y - 4]);
        oval('#504660', x + 1, y - 3, 4.8, 1.8, 0.65);
        oval('#53455d', x + 6, y + 3, 4.7, 1.8, 0.94);
        oval('#464563', x + 9, y - 6, 3.6, 1.8, -0.66);
        oval('#464563', x + 1, y + 5, 2.1, 1.7, -0.56);
      }
    }
    fill('#5c32403d', 'M-34 -28Q-23 -18 -17 -21L-11 -3L-23 -4Z');
    ctx.restore();
    ink('#43292a', 2.1, [-38, -33, -35, 0, -18, 5, 21, 0]);
    ink('#ffe6a9', 1.7, [21, -22, 24, -20, 24, -16, 22, -14]);
    grain(body, 0.16);
    ink('#ffcd88', 1.9, [5, -30, 21, -30, 37, -32, 38, -35]);
    ctx.restore();
  }
  bowl(528, 137, 0.73, true);
  bowl(431, 213, 0.65, true);
  bowl(517, 201, 0.97);
  bowl(421, 274, 1.02);

  // Copper hanging by its loop, with a dark lip and reflected sunset.
  contact(514, 294, 52, 46, 0, 0.85);
  fill('#4f2b26', 'M515 207Q523 202 523 211L525 256L513 256Z');
  ink('#e5954d', 4, [520, 209, 518, 222, 524, 246, 522, 257]);
  oval('#452627', 520, 255, 8, 8);
  oval('#d07c3b', 521, 255, 6, 7);
  oval('#392833', 520, 255, 4, 5);
  oval('#4d2927', 516, 292, 38, 39, -0.23);
  oval(wash(485, 260, 65, 58, '#783926', '#e09347', '#ed9840'), 521, 291, 34, 37, -0.23);
  oval(wash(500, 259, 27, 63, '#48242a', '#883b2a', '#c66731'), 521, 291, 31, 34, -0.23);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(521, 291, 30, 33, -0.23, 0, Math.PI * 2);
  ctx.clip();
  const hammer = mulberry32(STUDY.seed + 7);
  for (let i = 0; i < 65; i++) {
    ctx.save();
    ctx.translate(487 + hammer() * 70, 257 + hammer() * 68);
    ctx.rotate(hammer() * 3);
    fill(i % 3 ? '#f4a3513d' : '#41232f50', 'M-6 -4L2 -6L6 -1L4 5L-3 6Z');
    ctx.restore();
  }
  dryBrush(73, '#ffab554a', 498, 315, 39, 7, -0.19);
  ctx.restore();
  ink('#ffd183', 2, [511, 256, 527, 246, 556, 267, 554, 297]);

  // A second towel on a peg. The stripes disappear behind the tucked corner.
  oval('#492a25', 320, 175, 5, 9);
  ink('#e48851', 2, [318, 170, 326, 165, 322, 183, 318, 182]);
  const towel = 'M319 180Q321 178 324 183L347 278L339 306L324 318L315 348L303 322L298 289L290 279Q302 216 319 180Z';
  fill(wash(294, 253, 49, 9, '#744747', '#b37761', '#e6a37a', '#af6c57'), towel);
  fill('#713b3e80', 'M318 182L307 275L301 298L290 279Q309 247 318 182Z M339 292L321 309L315 348L307 303Z');
  fill('#edb289', 'M321 184Q316 265 301 312L346 276Z');
  fill('#a04636', 'M304 289L340 258L341 263L304 294Z M305 281L338 254L339 256L305 284Z M310 313L330 297L325 305L314 319Z');
  grain(towel, 0.21);
  ink('#412a30', 1.6, [301, 313, 307, 297, 346, 286, 346, 275]);

  // Kettle in the pool of warm bounce on the worktop.
  contact(375, 366, 61, 10, -0.12);
  fill('#3d2929', 'M360 323C318 261 447 260 414 322L408 319C435 269 331 269 366 322Z');
  ink('#e09756', 1.7, [352, 297, 360, 278, 422, 274, 417, 301]);
  fill('#bf7953', 'M412 350Q432 347 434 322Q437 310 450 316Q444 319 443 327Q441 355 416 359Z');
  ink('#ffce8a', 2.6, [419, 346, 441, 340, 428, 306, 451, 316]);
  const kettle = 'M359 326Q388 318 415 323L425 356C429 369 346 377 348 363Z';
  fill(wash(349, 343, 75, -1, '#70463e', '#b27a59', '#e7a86f', '#ffcc85', '#b4653b'), kettle);
  fill('#522d363d', 'M365 330L372 332L370 353L367 365L353 363Z');
  grain(kettle, 0.17);
  dryBrush(182, '#60333846', 376, 334, 27, 8, 1.64);
  ink('#ffdb89', 2.5, [349, 361, 355, 370, 415, 366, 424, 355]);
  ink('#371e23', 2.1, [349, 362, 349, 351, 356, 339, 359, 324]);
  ink('#4b2d2b', 1.5, [416, 325, 417, 339, 425, 346, 425, 358]);
  ink('#36232a', 4.7, [348, 362, 346, 375, 425, 367, 425, 356]);
  ink('#ffdf9a', 3.2, [408, 328, 411, 334, 411, 341, 414, 345]);
  oval('#4e302e', 387, 325, 30, 6, -0.06);
  fill(wash(360, 323, 51, -5, '#94503d', '#ffbc76'), 'M359 325Q385 300 415 322Q404 330 359 325Z');
  oval('#56302b', 386, 312, 6, 5);
  oval(palette.honey, 388, 310, 3, 1.6);

  // Connected trailing foliage frames the shelves without covering the baker.
  const random = mulberry32(STUDY.seed);
  const vines = [
    [364, 49, 331, 34, 326, 80, 315, 116],
    [376, 48, 340, 59, 361, 128, 339, 173],
    [385, 44, 427, 42, 439, 75, 445, 123],
    [374, 44, 389, 69, 414, 128, 398, 184],
    [367, 55, 344, 82, 403, 135, 372, 231],
  ] as const;
  for (const stem of vines) {
    ink('#4c421e', 3.3, stem);
    ink('#be903d', 1.3, stem);
  }
  // Vary the sunlit planes and the turn of individual leaf tips along each vine.
  for (const [x, y, turn, size] of [
    [369, 46, 1.7, 1.2], [363, 49, 0.5, 1.2], [347, 57, 1.2, 1.3],
    [344, 62, 0.1, 1.2], [326, 75, 0.88, 1], [323, 92, 0.34, 0.92],
    [364, 74, -0.24, 1.17], [350, 94, 0.7, 1.18], [345, 117, -0.28, 1.1],
    [342, 143, 0.35, 1.08], [383, 45, -1.1, 1.2], [410, 58, -1.01, 1.17],
    [431, 76, -0.85, 1.27], [441, 95, -0.21, 0.98], [407, 80, -0.41, 1.27],
    [402, 99, -0.8, 1.3], [405, 130, -0.29, 1.08], [402, 153, 0.28, 1.04],
    [367, 106, -0.38, 1.15], [384, 132, 0.79, 1.2], [385, 156, -0.12, 0.88],
    [382, 178, 0.55, 0.91], [380, 198, -0.48, 0.85], [376, 220, 0.22, 0.8],
    [376, 57, 0.46, 1.13], [385, 73, -0.48, 1.02],
  ]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.scale(size, size);
    const lit = turn < 0 || random() > 0.67;
    const leaf = 'M0 1C8 -8 16 0 11 10Q4 19 1 27C-1 19 -15 13 -11 3Q-7 -4 0 1Z';
    fill('#272323', 'M0 0C8 -9 17 -1 12 11Q4 20 1 28C-3 19 -17 12 -12 2Q-7 -6 0 0Z');
    fill(wash(-7, 1, 17, 15, '#51441f', lit ? '#c38e2c' : '#80782d', lit ? '#f6be4b' : '#a78b32'), leaf);
    fill('#38312244', 'M0 1Q-4 12 1 27C-1 19 -15 13 -11 3Q-7 -4 0 1Z');
    ink('#50351f98', 1.1, [0, 1, -1, 7, 2, 18, 1, 25]);
    ink('#48322276', 0.8, [0, 5, 3, 4, 6, 8, 9, 8]);
    grain(leaf, 0.12);
    ctx.restore();
  }
};
