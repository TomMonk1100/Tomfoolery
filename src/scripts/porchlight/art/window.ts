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

function adapt(
  hex: string,
  light: LightState,
  dawnMix = 0.6,
  nightTarget = '#474c68',
  nightMix = 0.65,
  alphaScale = 1,
): string {
  if (light.dawnWeight <= 0 && light.nightWeight <= 0 && alphaScale >= 1) return hex;
  const clean = hex.replace('#', '');
  const baseAlpha = clean.length === 8 ? parseInt(clean.slice(6, 8), 16) / 255 : 1;
  let color = hex.slice(0, 7);
  if (light.dawnWeight > 0 && dawnMix > 0) {
    color = mixHex(color, light.sunEdge, light.dawnWeight * dawnMix);
  }
  if (light.nightWeight > 0 && nightMix > 0) {
    color = mixHex(color, nightTarget, light.nightWeight * nightMix);
  }
  const alpha = baseAlpha * alphaScale;
  return alpha >= 0.999 ? color : withAlpha(color, alpha);
}

function solar(hex: string, light: LightState, dawnMix = 0.72): string {
  if (light.dawnWeight <= 0 && light.sunStrength >= 1) return hex;
  const clean = hex.replace('#', '');
  const baseAlpha = clean.length === 8 ? parseInt(clean.slice(6, 8), 16) / 255 : 1;
  const color = light.dawnWeight > 0 ? mixHex(hex, light.sunEdge, light.dawnWeight * dawnMix) : hex.slice(0, 7);
  return withAlpha(color, baseAlpha * light.sunStrength);
}

function curtainBend(sway: number): (x: number, y: number) => number {
  if (!sway || !Number.isFinite(sway)) return (x) => x;
  const clamped = Math.max(-1, Math.min(1, sway));
  // Full 16px inward/leftward bend; slightly tighter outward amplitude keeps all pixels < 1470.
  const amp = clamped >= 0 ? 16 : 10.5;
  return (x, y) => (y <= 45 ? x : x - clamped * amp * ((y - 45) / 355) ** 1.45);
}

export const curtain = (
  ctx: CanvasRenderingContext2D,
  light: LightState = resolveLight(),
  sway = 0,
) => {
  const { fill, wash } = shapes(ctx);
  const { grain, ink, dryBrush } = tools(ctx);
  const sun = light.sunStrength;
  const night = light.nightWeight;
  const moon = light.moonStrength;
  const lamp = light.lampStrength;
  const sx = curtainBend(sway);

  const veil =
    `M${sx(1274, 45)} 45` +
    `Q${sx(1303, 48)} 48 ${sx(1326, 43)} 43` +
    `L${sx(1405, 46)} 46` +
    `Q${sx(1409, 247)} 247 ${sx(1458, 388)} 388` +
    `Q${sx(1443, 381)} 381 ${sx(1421, 394)} 394` +
    `Q${sx(1396, 402)} 402 ${sx(1371, 389)} 389` +
    `Q${sx(1350, 385)} 385 ${sx(1332, 392)} 392` +
    `Q${sx(1306, 402)} 402 ${sx(1286, 396)} 396` +
    `Q${sx(1251, 385)} 385 ${sx(1236, 402)} 402` +
    `Q${sx(1276, 221)} 221 ${sx(1274, 45)} 45Z`;

  fill(
    wash(
      sx(1262, 154),
      154,
      169,
      0,
      adapt('#ffd097bb', light, 0.48, '#5a4b72', 0.85),
      adapt('#f1b898cd', light, 0.42, '#4c3f63', 0.85),
      adapt('#bc8680e8', light, 0.3, '#3b3050', 0.85),
      adapt('#d5a69af1', light, 0.32, '#443859', 0.85),
    ),
    veil,
  );
  ctx.save();
  ctx.clip(new Path2D(veil));
  // Vary the gathering at the rings. The hems flare out at different rates.
  const foldShadow = adapt('#68395251', light, 0, '#231b33', 0.8);
  const foldHighlight = adapt('#fff1cb66', light, 0.55, '#7e7599', 0.72, 1 - night * 0.55);
  const foldBrush = adapt('#fff1db20', light, 0.55, '#867fa6', 0.7, 1 - night * 0.5);
  for (const [i, [top, end]] of [
    [1274, 1232],
    [1290, 1262],
    [1303, 1283],
    [1329, 1326],
    [1341, 1357],
    [1366, 1404],
    [1391, 1434],
  ].entries()) {
    const drift = end - top;
    const sEnd = sx(end, 409);
    const driftEff = sEnd - top;
    const fold =
      `M${top} 44` +
      `C${sx(top + 2, 129)} 129 ${sx(top + drift * 0.38, 305)} 305 ${sEnd} 409` +
      `H${sEnd + 37}` +
      `C${sx(end + 17, 285)} 285 ${sx(top + 26, 119)} 119 ${top + 14} 43Z`;
    const shade = wash(
      sx(top, 53),
      53,
      23,
      -driftEff / 15,
      adapt('#85485d65', light, 0, '#2b223d', 0.85),
      adapt('#b3666755', light, 0.25, '#372c4b', 0.85),
      adapt('#ffddaf40', light, 0.55, '#594e73', 0.8, 1 - night * 0.45),
      adapt('#ffefc459', light, 0.55, '#685d85', 0.8, 1 - night * 0.45),
    );
    fill(shade, fold);
    grain(fold, 0.095);
    ink(foldShadow, 1.7, [
      top,
      45,
      sx(top + 1, 132),
      132,
      sx(end - drift * 0.47, 299),
      299,
      sx(end, 401),
      401,
    ]);
    ink(foldHighlight, 2.1, [
      sx(top + 2, 48),
      48,
      sx(top + 3, 134),
      134,
      sx(end - drift * 0.47 + 2, 306),
      306,
      sx(end + 2, 399),
      399,
    ]);
    dryBrush(i + 56, foldBrush, sx(top + 8, 63), 63, 255, 11, Math.PI / 2 - driftEff / 407);
  }
  if (sun > 0.02) {
    fill(
      solar('#ffdf984f', light),
      `M${sx(1240, 72)} 72L${sx(1336, 71)} 71L${sx(1340, 181)} 181L${sx(1240, 184)} 184Z ` +
        `M${sx(1239, 203)} 203H${sx(1338, 203)}L${sx(1342, 258)} 258L${sx(1246, 323)} 323Z`,
    );
  }
  fill(
    adapt('#79415735', light, 0, '#28203a', 0.85),
    `M${sx(1253, 186)} 186L${sx(1350, 185)} 185L${sx(1350, 199)} 199L${sx(1255, 200)} 200Z ` +
      `M${sx(1335, 67)} 67L${sx(1348, 65)} 65L${sx(1347, 183)} 183L${sx(1337, 184)} 184Z`,
  );
  const edgeGlow =
    `M${sx(1275, 63)} 63L${sx(1285, 59)} 59Q${sx(1272, 313)} 313 ${sx(1236, 401)} 401` +
    `Q${sx(1269, 183)} 183 ${sx(1275, 63)} 63Z`;
  if (sun > 0.02) {
    fill(solar('#fff1be81', light), edgeGlow);
  }
  if (moon > 0.02) {
    fill(
      wash(sx(1236, 200), 200, 42, 0, withAlpha('#8ba4d4', 0.34 * moon), withAlpha('#8ba4d4', 0)),
      veil,
    );
    fill(withAlpha('#8ba4d4', 0.32 * moon), edgeGlow);
  }
  fill(
    adapt('#91576755', light, 0, '#2f2542', 0.8),
    `M${sx(1225, 396)} 396Q${sx(1254, 376)} 376 ${sx(1289, 389)} 389` +
      `Q${sx(1304, 394)} 394 ${sx(1330, 384)} 384L${sx(1400, 391)} 391` +
      `L${sx(1331, 386)} 386Q${sx(1306, 397)} 397 ${sx(1290, 392)} 392` +
      `Q${sx(1258, 379)} 379 ${sx(1228, 402)} 402Z`,
  );
  grain(veil, 0.13);
  ctx.restore();

  const leftRim = [sx(1236, 403), 403, sx(1266, 257), 257, sx(1275, 148), 148, sx(1274, 50), 50] as const;
  const hemRim = [sx(1235, 402), 402, sx(1261, 384), 384, sx(1281, 400), 400, sx(1301, 397), 397] as const;
  if (sun > 0.02) {
    ink(solar('#ffe4ab', light, 0.65), 2.6, leftRim);
    ink(solar('#ffefcfac', light, 0.65), 2, hemRim);
  }
  if (night > 0.02) {
    if (moon > 0.02) {
      ink(withAlpha('#8ba4d4', 0.48 * moon), 2.2, leftRim);
      ink(withAlpha('#8ba4d4', 0.28 * moon), 1.8, hemRim);
    }
    if (lamp > 0.02) {
      // Faint warm interior lamp edge along the left curtain fold facing the room.
      ink(withAlpha(light.lampColor, 0.28 * lamp * night), 1.4, [
        sx(1235, 401),
        401,
        sx(1264, 257),
        257,
        sx(1273, 148),
        148,
        sx(1272, 50),
        50,
      ]);
    }
  }
};

export const sashFrame = (ctx: CanvasRenderingContext2D, light: LightState = resolveLight()) => {
  const board = timber(ctx);
  const { fill, wash, oval } = shapes(ctx);
  const { ink, grain, dryBrush } = tools(ctx);
  const sun = light.sunStrength;
  const night = light.nightWeight;
  const moon = light.moonStrength;
  const lamp = light.lampStrength;

  // Outer casing, recessed jambs, two separately seated sashes and sill.
  board(946, 44, 945, 392, 40, adapt('#ac7963', light, 0.25, '#423f58', 0.65), adapt('#e8a16c', light, 0.5, '#677399', 0.72));
  board(1380, 41, 1382, 387, 37, adapt('#936050', light, 0.2, '#3a374e', 0.65), adapt('#d8946c', light, 0.45, '#5a6385', 0.7));
  board(906, 44, 1382, 43, 17, adapt('#966557', light, 0.2, '#39364c', 0.65), adapt('#bd815b', light, 0.4, '#565e7e', 0.68));
  board(906, 367, 1383, 381, 30, adapt('#aa7863', light, 0.25, '#403d56', 0.65), adapt('#ecb076', light, 0.5, '#636d91', 0.72));
  board(941, 51, 940, 359, 3, '#38253099', '#593a3d');
  board(953, 61, 953, 358, 14, adapt('#edaa6b', light, 0.55, '#474c67', 0.78), adapt('#ffe4a0', light, 0.6, '#7a8cb8', 0.76));
  board(953, 61, 1349, 60, 4, '#764848', '#714445');
  board(1351, 59, 1352, 356, 9, adapt('#794549', light, 0.2, '#363248', 0.65), adapt('#bd8254', light, 0.45, '#5a6382', 0.7));
  for (const x of [1048, 1149]) {
    board(x, 61, x - 1, 198, 10, adapt('#a76750', light, 0.25, '#3d3952', 0.65), adapt('#ffe19e', light, 0.6, '#6f7fa8', 0.74));
    board(x - 1, 201, x - 2, 355, 10, adapt('#a5664b', light, 0.25, '#3c3850', 0.65), adapt('#ffdda0', light, 0.6, '#6f7fa8', 0.74));
    if (sun > 0.02) {
      ink(solar('#ffdd8c', light, 0.65), 2.3, [x - 7, 64, x - 7, 138, x - 8, 271, x - 9, 348]);
    }
    if (moon > 0.02) {
      ink(withAlpha('#8ba4d4', 0.28 * moon), 2.0, [x - 7, 64, x - 7, 138, x - 8, 271, x - 9, 348]);
    }
  }
  board(950, 195, 1348, 197, 13, adapt('#774b44', light, 0.2, '#37344a', 0.65), adapt('#ffe3a2', light, 0.6, '#7181aa', 0.74));
  board(950, 195, 1348, 197, 7, adapt('#ecac6f', light, 0.5, '#464a64', 0.76), adapt('#ffe9ac', light, 0.6, '#7b8db8', 0.76));
  board(947, 344, 1350, 354, 17, adapt('#a96a4d', light, 0.25, '#3e3b53', 0.68), adapt('#ffdb94', light, 0.6, '#7587b2', 0.74));
  fill('#64333e72', 'M907 375L1351 386L1375 403L905 385Z');
  board(891, 363, 1390, 377, 12, adapt('#a46b54', light, 0.25, '#3c3952', 0.68), adapt('#ffc478', light, 0.55, '#6e7da6', 0.74));
  const sill = 'M891 363L940 357L1374 367L1390 377Z';
  fill(
    wash(
      902,
      362,
      462,
      13,
      adapt('#bd7851', light, 0.35, '#3f3e58', 0.72),
      adapt('#f9af6c', light, 0.55, '#565c7c', 0.76),
      adapt('#a66951', light, 0.3, '#3a3850', 0.72),
    ),
    sill,
  );
  if (sun > 0.02) {
    fill(solar('#ffdc85', light), 'M939 364L957 357L1038 359L1020 366Z M1033 367L1052 359L1133 361L1114 369Z M1131 370L1146 362L1249 364L1229 372Z');
  }
  grain(sill, 0.2);
  if (moon > 0.02) {
    // Subtle cool blue-silver moonlit glaze across the sill top.
    fill(wash(910, 360, 440, 12, withAlpha('#8ba4d4', 0.34 * moon), withAlpha('#8ba4d4', 0.12 * moon)), sill);
  }
  if (sun > 0.02) {
    fill(solar('#ffbc60a8', light), 'M906 117L936 86V154L905 182Z M905 201L939 166V232L906 267Z M905 285L938 250V312L905 342Z');
    dryBrush(79, solar('#ffe99368', light), 940, 87, 220, 6, Math.PI / 2);
    ink(solar('#ffe3a5', light, 0.7), 2.5, [940, 342, 939, 276, 942, 140, 941, 71]);
  }
  if (moon > 0.02) {
    // Subtle cool blue-silver moonlit glaze over the left jamb and bevel.
    fill(
      wash(939, 200, -34, 0, withAlpha('#8ba4d4', 0.2 * moon), withAlpha('#8ba4d4', 0)),
      'M906 86L939 61V358L906 348Z',
    );
    fill(
      wash(939, 61, 14, 0, withAlpha('#8ba4d4', 0.36 * moon), withAlpha('#8ba4d4', 0.14 * moon)),
      'M939 61L953 61L953 358L939 358Z',
    );
    ink(withAlpha('#8ba4d4', 0.62 * moon), 2.3, [940, 342, 939, 276, 942, 140, 941, 71]);
  }

  // Static brass curtain rod, finials, and rings.
  fill(
    wash(
      0,
      30,
      0,
      15,
      '#3a2427',
      adapt('#c8753f', light, 0.35, '#5b485b', 0.6),
      adapt('#6f3927', light, 0.2, '#3a2d3d', 0.6),
      '#39232b',
    ),
    'M879 31H1422V44H879Z',
  );
  const rodHighlight = night > 0.02
    ? withAlpha(
        mixHex(adapt('#ffba70', light, 0.65, '#8ba4d4', 0.85), light.lampColor, 0.3 * lamp),
        0.38 + 0.62 * sun,
      )
    : adapt('#ffba70', light, 0.65);
  ink(rodHighlight, 1.7, [890, 34, 1041, 33, 1247, 36, 1414, 34]);
  const finialMid = adapt('#e8964e', light, 0.4, '#6b5c78', 0.62);
  const finialSpec = night > 0.02
    ? withAlpha(mixHex(adapt('#ffd286', light, 0.65, '#8ba4d4', 0.85), light.lampColor, 0.3 * lamp), 0.42 + 0.58 * sun)
    : adapt('#ffd286', light, 0.65);
  for (const x of [879, 1422]) {
    oval('#392329', x, 37, 10, 10);
    oval(wash(x - 3, 31, 8, 11, finialMid, adapt('#9a5334', light, 0.2, '#4b3f57', 0.55), '#5a3029'), x, 37, 8, 8);
    oval(finialSpec, x - 3, 34, 2.7, 1.7, -0.41);
  }
  const ringBody = adapt('#bf7442', light, 0.3, '#5d4d63', 0.58);
  const ringSpec = night > 0.02
    ? withAlpha(mixHex(adapt('#ffcf86', light, 0.65, '#8ba4d4', 0.85), light.lampColor, 0.32 * lamp), 0.42 + 0.58 * sun)
    : adapt('#ffcf86', light, 0.65);
  const ringClip = adapt('#f1b487', light, 0.45, '#6f6582', 0.65);
  for (const x of [898, 1275, 1291, 1305, 1328, 1342, 1365, 1390, 1405]) {
    oval('#482429', x, 38, 6.9, 11.5);
    oval(ringBody, x, 38, 4.7, 10);
    oval('#65362d', x + 2, 38, 3.4, 9);
    oval(ringSpec, x - 2, 32, 1.3, 3, 0.3);
    if (x > 1000) {
      fill('#75404a', `M${x - 2} 46l3 -2l4 10l-3 -2Z`);
      oval(ringClip, x + 1, 48, 1.6, 3.2);
    }
  }
};

export const sash = (
  ctx: CanvasRenderingContext2D,
  light: LightState = resolveLight(),
  sway = 0,
) => {
  sashFrame(ctx, light);
  curtain(ctx, light, sway);
};
