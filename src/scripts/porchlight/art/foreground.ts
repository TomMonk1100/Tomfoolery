import { resolveLight, withAlpha, type LightState } from '../lighting';
import { shapes } from './shapes';
import { tools } from './materials';
import { timber } from './timber';

function mixHex(a: string, b: string, t: number): string {
  const w = Math.max(0, Math.min(1, t));
  if (w <= 0) return a.slice(0, 7);
  if (w >= 1) return b.slice(0, 7);
  const pa = parseInt(a.replace('#', '').slice(0, 6), 16);
  const pb = parseInt(b.replace('#', '').slice(0, 6), 16);
  const ch = (shift: number) =>
    Math.round(((pa >> shift) & 255) + (((pb >> shift) & 255) - ((pa >> shift) & 255)) * w)
      .toString(16)
      .padStart(2, '0');
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

function shiftColor(
  hex: string,
  light: LightState,
  dawnTarget: string,
  dawnMix: number,
  nightTarget = '#383852',
  nightMix = 0.55,
): string {
  if (light.nightWeight === 0 && light.dawnWeight === 0) return hex;
  const clean = hex.replace('#', '');
  const baseAlpha = clean.length === 8 ? parseInt(clean.slice(6, 8), 16) / 255 : 1;
  let color = hex.slice(0, 7);
  if (light.dawnWeight > 0 && dawnMix > 0) {
    color = mixHex(color, dawnTarget, light.dawnWeight * dawnMix);
  }
  if (light.nightWeight > 0 && nightMix > 0) {
    color = mixHex(color, nightTarget, light.nightWeight * nightMix);
  }
  return baseAlpha >= 0.999 ? color : withAlpha(color, baseAlpha);
}

// The nearest chair and vine share one shallow focal plane.
export const leaves = (ctx: CanvasRenderingContext2D, light: LightState = resolveLight()) => {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, grain } = tools(ctx);
  const board = timber(ctx);
  const night = light.nightWeight;
  const nightAlpha = night * 0.52;

  ctx.save();
  ctx.beginPath();
  ctx.rect(-12, -12, 752, 924);
  ctx.clip();

  const canopyA = 'M-22 237C47 152 111 150 157 74Q234 20 373 -8H-22Z M-21 916V755C35 776 84 831 165 932Z M458 -7Q572 49 683 -8Z';
  const canopyB = 'M-11 173Q98 91 215 -30H252Q134 62 115 108Q150 77 219 76Q112 94 76 151L-16 225Z M-12 802Q32 775 87 822L137 855L82 840Q21 839 -11 886Z';
  const canopyC = 'M-17 812Q38 773 52 689L43 681Q25 734 -6 743Z M-12 775Q35 723 101 786Q53 746 -16 795Z M-5 768Q25 754 58 806L128 831L104 853L-13 808Z';
  fill('#211b23', canopyA);
  fill('#392529', canopyB);
  fill('#251d22', canopyC);
  ink(shiftColor('#8c462c', light, light.sunEdge, 0.35, '#2b2d42', 0.6), 6, [25, 149, 78, 101, 134, 65, 149, 49]);
  if (nightAlpha > 0.005) {
    const canopyOverlay = wash(-12, -12, 752, 924, withAlpha('#1d1e2f', nightAlpha), withAlpha('#2b2d42', nightAlpha));
    for (const path of [canopyA, canopyB, canopyC]) {
      ctx.save();
      ctx.clip(new Path2D(path));
      fill(canopyOverlay, path);
      ctx.restore();
    }
  }

  for (const [x, y, r, angle, sunlit] of [
    [2, 128, 132, 0.17, 0], [26, 178, 119, -0.34, 0], [77, 144, 78, -0.12, 0],
    [25, 88, 110, 0.66, 0], [116, 77, 92, -0.6, 0], [178, 74, 94, -0.25, 1],
    [194, 57, 88, 0.35, 0], [93, 52, 72, 0.26, 1], [78, 10, 107, 0.55, 0],
    [13, 36, 120, -0.33, 0], [133, -6, 88, -0.83, 0], [221, -5, 65, 0.16, 0], [193, 20, 61, -0.91, 0],
    [302, -6, 80, 0.59, 1], [344, -19, 67, 0.24, 0], [373, -12, 57, -0.45, 1],
    [430, -12, 88, -0.44, 1], [418, -33, 69, -0.63, 0], [553, -11, 51, 0.64, 0],
    [617, -7, 95, -0.25, 1], [616, -2, 92, 0.24, 0], [674, -14, 71, -0.28, 0],
    [12, 737, 106, -2.13, 0], [12, 759, 81, 0.32, 0], [18, 759, 106, -0.52, 0], [68, 768, 105, -1.15, 0],
    [32, 800, 130, 0.31, 0], [107, 817, 96, -1.02, 1], [88, 809, 123, -0.54, 0],
    [30, 873, 107, -1.22, 0], [160, 920, 89, -2.39, 0],
  ]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(r / 100, r / 100);
    const leaf = 'M0 0C29 -16 52 27 23 61Q11 75 6 100Q1 81 -25 60C-57 30 -29 -19 0 0Z';
    fill(wash(-24, 12, 51, 55, ...(sunlit
      ? [
          shiftColor('#312324', light, light.sunEdge, 0.15, '#252639', 0.5),
          shiftColor('#704223', light, light.sunEdge, 0.35, '#34354e', 0.6),
          shiftColor('#ed9634', light, light.sunEdge, 0.6, '#43435f', 0.62),
          shiftColor('#ffc35c', light, light.rimColor, 0.72, '#4d4e6d', 0.62),
        ]
      : ['#1e1920', '#252221', '#313024'])), leaf);
    fill(
      sunlit ? shiftColor('#502817ab', light, light.sunEdge, 0.25, '#27283c', 0.6) : '#261e26ad',
      'M0 0Q24 41 6 97C11 75 48 66 36 26Q24 -9 0 0Z',
    );
    ink(
      sunlit
        ? shiftColor('#e78a33', light, light.sunEdge, 0.65, '#464764', 0.6)
        : shiftColor('#4c3b2c', light, light.sunEdge, 0.25, '#2d2f46', 0.55),
      2.8,
      [0, 0, 22, 31, 8, 73, 6, 97],
    );
    if (nightAlpha > 0.005) {
      ctx.save();
      ctx.clip(new Path2D(leaf));
      fill(wash(-45, -15, 90, 115, withAlpha('#1d1e2f', nightAlpha), withAlpha('#2b2d42', nightAlpha)), leaf);
      ctx.restore();
    }
    ctx.restore();
  }

  for (const [x, y] of [[284, 813], [360, 817], [438, 826]]) {
    board(x, y, x - 12, 920, 28, '#512b28', shiftColor('#975031', light, light.sunEdge, 0.4, '#3c3e58', 0.55));
    board(x - 7, y, x - 19, 920, 17, '#381f24', '#693229');
    if (nightAlpha > 0.005) {
      const len = Math.hypot(-12, 920 - y);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(920 - y, -12));
      const slatSurface = `M0 0H${len}V28H0Z`;
      ctx.clip(new Path2D(slatSurface));
      fill(wash(0, 0, 0, 28, withAlpha('#1d1e2f', nightAlpha), withAlpha('#2b2d42', nightAlpha)), slatSurface);
      ctx.restore();
    }
  }
  const back = 'M241 776Q354 750 495 815L477 875Q359 836 230 843Z';
  fill(
    wash(
      337,
      774,
      -12,
      71,
      shiftColor('#ffab53', light, light.sunEdge, 0.68, '#4a4966', 0.65),
      shiftColor('#9c4c2d', light, light.sunEdge, 0.3, '#37364f', 0.55),
      '#6a3427',
      '#442129',
      '#321c24',
    ),
    back,
  );
  ink('#5d2a22', 4.5, [243, 811, 313, 795, 449, 829, 493, 857]);
  ink(shiftColor('#f98c40', light, light.sunEdge, 0.68, '#454561', 0.68), 8, [239, 775, 317, 755, 436, 783, 489, 814]);
  ink(shiftColor('#ffbf63', light, light.rimColor, 0.75, '#4c4c6a', 0.68), 6.5, [400, 784, 432, 790, 475, 806, 490, 816]);
  grain(back, 0.27);
  if (nightAlpha > 0.005) {
    ctx.save();
    ctx.clip(new Path2D(back));
    fill(wash(230, 750, 265, 125, withAlpha('#2b2d42', nightAlpha), withAlpha('#1d1e2f', nightAlpha)), back);
    ctx.restore();
    if (light.lampStrength > 0.01) {
      ink(withAlpha(light.lampColor, light.lampStrength * 0.35), 5.5, [396, 783, 432, 789, 475, 805, 493, 816]);
    }
  }
  const stile = 'M-24 0Q-22 -29 10 -22Q25 -19 24 1L23 194H-24Z';
  for (const [x, y] of [[239, 773], [508, 816]]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.14);
    fill(
      wash(
        -24,
        0,
        48,
        1,
        '#321c22',
        '#492328',
        '#663023',
        shiftColor('#ad542d', light, light.sunEdge, 0.4, '#3d3c56', 0.58),
        '#59312a',
      ),
      stile,
    );
    oval(
      wash(
        -12,
        -14,
        32,
        -1,
        '#924022',
        shiftColor('#e27d36', light, light.sunEdge, 0.55, '#43435e', 0.62),
        shiftColor('#ffc575', light, light.rimColor, 0.72, '#4d4d6b', 0.62),
      ),
      0,
      -16,
      18,
      7,
      0.05,
    );
    ink(shiftColor('#ff9c46', light, light.sunEdge, 0.68, '#464763', 0.68), 4.7, [11, -20, 27, -14, 24, -9, 23, 14]);
    if (nightAlpha > 0.005) {
      ctx.save();
      ctx.clip(new Path2D(stile));
      fill(wash(-24, -29, 48, 220, withAlpha('#2b2d42', nightAlpha), withAlpha('#1d1e2f', nightAlpha)), stile);
      ctx.restore();
      if (x === 508 && light.lampStrength > 0.01) {
        ink(withAlpha(light.lampColor, light.lampStrength * 0.35), 3.6, [11, -20, 27, -14, 24, -9, 23, 14]);
      }
    }
    ctx.restore();
  }
  ctx.restore();
};
