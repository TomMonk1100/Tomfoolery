import { resolveLight, type LightState } from '../lighting';
import { paintChairShadow } from './light';
import { palette, tools } from './materials';
import { shapes, type Paint } from './shapes';

// Small sprigs stitched in staggered rows. The cloth changes direction
// where it rolls over the seat piping.
function upholstery(ctx: CanvasRenderingContext2D, path: string, back: boolean) {
  const { ink, grain, dryBrush } = tools(ctx);
  ctx.save();
  ctx.clip(new Path2D(path));
  ctx.translate(back ? 1270 : 1140, back ? 310 : 483);
  ctx.transform(1, back ? 0.085 : 0.16, back ? -0.28 : -0.08, 1, 0, 0);
  const sprig = new Path2D('M0 9Q-7 5 -6 0Q0 2 0 9M1 6Q0 0 6 -3Q6 3 1 6M0 1L-3 -5L0 -10L3 -5Z');
  ctx.fillStyle = '#45162849';
  for (let row = 0; row < (back ? 8 : 4); row++) {
    for (let col = 0; col < 12; col++) {
      ctx.save();
      ctx.translate(23 * col + (row % 2) * 11, 21 * row + 6);
      ctx.fill(sprig);
      ink('#f6945d44', 1.2, [-6, 0, -5, 6, 0, 9, 0, 9]);
      ink('#f6945d44', 1, [2, 6, 4, 4, 5, 2, 6, -3]);
      ctx.restore();
    }
  }
  for (let i = 0; i < 13; i++) {
    dryBrush(376 + i, '#30182929', 18 * i, -12, back ? 158 : 99, 12, 1.56);
  }
  ctx.restore();
  grain(path, 0.42);
}

const backrest: Paint = (ctx) => {
  const { fill, wash } = shapes(ctx);
  const { ink, grain, dryBrush } = tools(ctx);
  fill(palette.ink, 'M1434 365L1468 357L1489 363Q1494 365 1490 377L1457 479L1421 478Z');
  fill('#603730', 'M1468 359L1485 364L1448 467L1435 467Z');
  ink('#a95f36', 2, [1486, 364, 1482, 381, 1466, 416, 1456, 442]);
  const back = 'M1258 451C1276 352 1292 312 1378 319L1431 325C1462 329 1485 343 1471 385L1441 483L1415 504L1253 477Z';
  fill(wash(1286, 337, 150, 81, '#a43d29', '#8f3227', '#742528', '#5a2229'), back);
  fill('#451b26b3', 'M1465 342Q1480 357 1469 391L1440 483L1400 488Q1421 452 1441 374Q1449 346 1465 342Z');
  upholstery(ctx, back, true);
  ink('#451625', 2.1, [1407, 477, 1424, 433, 1435, 339, 1462, 342]);
  ink('#be503b', 1.5, [1404, 477, 1422, 432, 1434, 334, 1462, 342]);
  ink(palette.ink, 2.7, [1431, 325, 1477, 327, 1486, 354, 1468, 395]);
  ctx.save();
  ctx.clip(new Path2D(back));
  fill('#f27930', 'M1260 437Q1263 291 1393 316L1358 322L1353 325L1349 323Q1334 326 1329 333L1330 329L1316 337L1313 336Q1300 341 1295 359L1294 354L1281 379L1281 376Z');
  dryBrush(389, '#ffae48ae', 1274, 398, 58, 8, -1.13);
  dryBrush(390, '#ffab47a1', 1297, 351, 50, 10, -0.54);
  dryBrush(391, '#ff9c339e', 1318, 334, 57, 7, -0.33);
  ctx.restore();
  ink('#ffcf72', 4.3, [1259, 444, 1276, 353, 1292, 312, 1378, 319]);

  // The blanket curls over the crown and sinks into the seat.
  fill('#3a1b2b8c', 'M1344 465Q1372 315 1411 322L1462 332Q1431 345 1402 475Z');
  const throwPath = 'M1350 464C1368 414 1375 310 1415 319L1450 326Q1464 329 1466 344C1438 332 1426 424 1400 479Z';
  fill(wash(1372, 372, 58, 16, '#bd8162', '#eec199', '#c28c72', '#e3ad87', '#a66b59'), throwPath);
  fill('#9c4838', 'M1361 457Q1394 321 1420 320L1424 321Q1396 327 1366 458Z M1396 464C1411 417 1428 323 1452 328L1455 329Q1433 327 1400 464Z');
  ink('#a8543f', 1.7, [1371, 450, 1388, 390, 1405, 321, 1428, 322]);
  ink('#ffdb9c', 2.4, [1367, 410, 1374, 375, 1388, 316, 1411, 319]);
  ink('#563036', 1.8, [1403, 475, 1423, 427, 1438, 332, 1466, 344]);
  for (let i = 0; i < 21; i++) {
    const y = 349 + 4.4 * i;
    const curl = (1 - i / 21) ** 4;
    const left = 1378 - i + 3 * curl;
    const right = 1439 - 1.4 * i + 2.5 * curl;
    ink('#efc299', 1.8, [left - 3, y + i % 3, left, y - 2, left + 2, y, left + 4, y + 1]);
    ink('#cd987b', 1.7, [right - 4, y + 14, right - 1, y + 13, right, y + 14, right + 2, y + 14 + i % 3]);
  }
  ctx.save();
  ctx.translate(1395, 401);
  ctx.transform(1, 0.17, -0.29, 1.09, 0, 0);
  for (let i = 0; i < 8; i++) {
    fill('#973d34', 'M0 2L-3 7L-2 11L0 15L2 11L3 7Z');
    ctx.rotate(Math.PI / 4);
  }
  ctx.restore();
  grain(throwPath, 0.42);
};

const pillow: Paint = (ctx) => {
  const { fill, wash } = shapes(ctx);
  const { ink, contact, grain, dryBrush } = tools(ctx);
  contact(1343, 470, 86, 27, -0.07);
  const pillow = 'M1270 465C1271 448 1281 439 1290 414Q1293 404 1301 408C1338 432 1375 416 1394 418Q1404 419 1397 433C1386 454 1383 478 1372 486Q1311 498 1270 465Z';
  fill(wash(1309, 409, 31, 73, '#ffe3ad', '#e3a779', '#bc7759', '#753c34'), pillow);
  fill('#8b474984', 'M1290 447Q1297 421 1302 413Q1299 441 1290 447M1397 420L1383 443Q1390 438 1396 431Q1384 467 1373 475L1373 485Q1381 481 1398 431Z');
  fill('#a85344', 'M1343 483Q1355 439 1370 419L1374 418Q1358 445 1347 484Z M1289 465Q1297 435 1314 415L1316 416Q1298 440 1292 466Z');
  fill('#72606b', 'M1353 483Q1365 438 1381 418L1386 418Q1371 438 1358 485Z M1362 485Q1371 448 1390 418L1392 418Q1374 449 1365 485Z');
  ink('#ffdc9c', 2.3, [1290, 416, 1297, 397, 1305, 423, 1349, 421]);
  ink('#572b30', 2.2, [1303, 409, 1341, 435, 1392, 405, 1399, 423]);
  ink('#663137', 2.3, [1399, 423, 1394, 442, 1387, 465, 1371, 486]);
  dryBrush(401, '#f9df9f47', 1329, 425, 50, 11, 2.03);
  grain(pillow, 0.37);
};

// Square oak posts share the same bevel. Narrower stiles sit in shadow
// below each arm, set back from the outer edge of the frame.
function post(ctx: CanvasRenderingContext2D, x: number, y: number, lean: number, height: number, width: number) {
  const { fill, wash } = shapes(ctx);
  const { ink, grain } = tools(ctx);
  const leg = width > 15;
  ctx.save();
  ctx.transform(width / 24, 0, lean / 154, height / 154, x, y);
  const edge = 'M0 0L24 2V149L15 154L0 151Z';
  fill('#321f28', edge);
  fill(wash(2, 8, -2, 141, '#402329', leg ? '#945033' : '#653a30', '#62352a'), 'M1 12L15 15V152L1 150Z');
  fill('#482628', 'M16 15L23 13V148L16 152Z');
  ink('#b26b3c', 1.7, [2, 23, 1, 46, 2, 109, 1, 147]);
  if (leg) {
    ink('#42222b98', 1.7, [6, 21, 9, 55, 0, 72, 6, 110]);
    ink('#44212c80', 1.2, [9, 25, 14, 73, 4, 82, 10, 145]);
    ink('#dd884978', 1.4, [6, 109, 9, 123, 6, 139, 5, 148]);
    grain(edge, 0.25);
  }
  ctx.restore();
}

const base: Paint = (ctx) => {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, grain, contact, dryBrush } = tools(ctx);
  // Directional cast shadow is painted dynamically per chair position & light state.
  contact(1273, 613, 175, 42, 0.09, 0.62);
  contact(1155, 621, 36, 8, 0.08);
  contact(1330, 660, 42, 9, 0.04);
  contact(1436, 617, 27, 6, -0.06);
  post(ctx, 1446, 465, -20, 155, 21);
  post(ctx, 1144, 453, 2, 170, 23);
  for (let i = 0; i < 4; i++) post(ctx, 1174 + 22 * i, 452 - 5 * i, 0, 85, 10);
  const apron = 'M1160 547L1330 577L1440 541L1437 584L1330 626L1160 593Z';
  fill('#311d27', apron);
  fill(wash(1202, 559, -6, 36, '#45232a', '#7d412e', '#643329'), 'M1162 556L1328 586L1327 622L1162 591Z');
  fill('#47272a', 'M1337 580L1439 543L1435 582L1337 621Z');
  ink('#874c33', 2.5, [1341, 594, 1371, 582, 1406, 573, 1435, 560]);
  ink('#9a5534', 2, [1164, 586, 1215, 596, 1278, 609, 1327, 618]);
  ink('#492128a8', 2, [1165, 570, 1219, 579, 1212, 592, 1306, 600]);
  ink('#42242a95', 1.4, [1165, 574, 1214, 584, 1219, 596, 1308, 604]);
  oval('#3a1e277a', 1214, 584, 6, 2, 0.21);
  dryBrush(470, '#cc71453b', 1170, 578, 139, 13, 0.18);
  grain(apron, 0.29);
};

const seat: Paint = (ctx) => {
  const { fill, wash } = shapes(ctx);
  const { ink, grain, contact, dryBrush } = tools(ctx);
  const side = 'M1290 588L1307 518L1451 470L1441 556L1334 590Z';
  fill(wash(1342, 498, 28, 69, '#52232a', '#732b27', '#47212a'), side);
  grain(side, 0.32);
  const seat = 'M1157 514Q1159 501 1177 498L1283 460L1426 471Q1438 482 1428 499L1337 573Q1335 596 1311 590L1176 563Q1150 559 1157 514Z';
  fill(wash(1190, 491, -13, 76, '#913027', '#b44b32', '#84302b', '#67222b'), seat);
  upholstery(ctx, seat, false);
  fill('#ed7138', 'M1158 532Q1151 502 1178 498L1201 490L1231 512L1210 510L1215 514L1192 509L1195 512L1178 507L1177 512L1170 509Z');
  dryBrush(480, '#ffb75091', 1167, 505, 42, 7, 0.14);
  ink('#ffbf58', 2.6, [1157, 534, 1153, 496, 1171, 505, 1207, 487]);
  ink('#5b1e25', 1.9, [1160, 514, 1170, 492, 1290, 536, 1334, 533]);
  ink('#dd6842', 1.3, [1164, 510, 1179, 493, 1283, 534, 1332, 531]);
  ink('#381e2a', 3, [1157, 536, 1159, 566, 1161, 560, 1314, 591]);
  contact(1353, 483, 66, 16, -0.04);
  contact(1255, 504, 95, 21, 0.08);
};

function arm(ctx: CanvasRenderingContext2D, near: boolean) {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, grain, dryBrush } = tools(ctx);
  ctx.save();
  if (near) ctx.translate(1320, 493);
  else ctx.transform(0.93, 0.046, 0, 0.95, 1130, 445);
  const rail = 'M0 4Q0 1 4 0L131 -36L151 -33Q155 -32 154 -27L152 -16L30 23L1 18Z';
  fill('#341e29', rail);
  fill(wash(25, 13, 110, -33, '#79402a', '#50292a', '#69372a'), 'M30 8L152 -30L151 -17L30 21Z');
  fill('#78372a', 'M2 3L29 9V21L2 17Z');
  fill(wash(10, 5, 116, -32, '#ffb347', near ? '#b56632' : '#ed8c39', near ? '#69372a' : '#b15b2b'), 'M1 3L4 1L131 -35L152 -31L30 8Z');
  fill('#ffc66c', 'M1 3L4 0L72 -18L67 -15L80 -16L27 0L34 1L16 2L29 6L27 12L25 7Z');
  ink('#ffe399', 2.2, [1, 4, 4, 0, 44, -11, 72, -18]);
  ink('#51232b91', 1.5, [26, 6, 55, -8, 77, -7, 117, -27]);
  ink('#63232b70', 1.3, [23, 4, 53, -9, 75, -10, 111, -27]);
  oval('#57202a87', 66, -9, 4.7, 1.2, -0.26);
  ink('#cc7241a6', 1.2, [34, 14, 71, 0, 99, -7, 150, -23]);
  ink('#b66540', 1.3, [32, 9, 59, 1, 123, -17, 151, -29]);
  dryBrush(500, '#ffcc7666', 12, 3, 55, 5, -0.29);
  grain(rail, 0.26);
  ctx.restore();
}

export const armchairBack = (ctx: CanvasRenderingContext2D, light: LightState = resolveLight()) => {
  paintChairShadow(ctx, light);
  base(ctx);
  arm(ctx, false);
  backrest(ctx);
  seat(ctx);
  pillow(ctx);
};

export const armchairFrontArms = (ctx: CanvasRenderingContext2D) => {
  for (let i = 0; i < 4; i++) post(ctx, 1365 + 21 * i, 501 - i * 6, -9, 88 - i, 11);
  post(ctx, 1335, 504, -13, 157, 25);
  arm(ctx, true);
};

export const armchair = (ctx: CanvasRenderingContext2D, light: LightState = resolveLight()) => {
  armchairBack(ctx, light);
  armchairFrontArms(ctx);
};
