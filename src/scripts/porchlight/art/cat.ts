import { mulberry32 } from '../../lander/rng';
import { STUDY } from '../composition';
import { REST_POSE, type MotionPose } from '../motion';
import type { MotifId } from '../sim/drawer';
import { palette, tools, type Cubic } from './materials';
import { shapes } from './shapes';

const INK = palette.ink;

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function rotPt(x: number, y: number, px: number, py: number, angle: number): readonly [number, number] {
  if (angle === 0) return [x, y];
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dx = x - px;
  const dy = y - py;
  return [px + dx * c - dy * s, py + dx * s + dy * c];
}

function rotPolyQ(
  pts: readonly [
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
  ],
  px: number,
  py: number,
  angle: number,
): string {
  const [p0, c1, p1, c2, p2] = pts.map(([x, y]) => rotPt(x, y, px, py, angle));
  return `M${p0[0]} ${p0[1]}Q${c1[0]} ${c1[1]} ${p1[0]} ${p1[1]}Q${c2[0]} ${c2[1]} ${p2[0]} ${p2[1]}Z`;
}

function rotCubic(c: Cubic, px: number, py: number, angle: number): Cubic {
  if (angle === 0) return c;
  const p0 = rotPt(c[0], c[1], px, py, angle);
  const p1 = rotPt(c[2], c[3], px, py, angle);
  const p2 = rotPt(c[4], c[5], px, py, angle);
  const p3 = rotPt(c[6], c[7], px, py, angle);
  return [p0[0], p0[1], p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]];
}

/** Sleeping ginger tabby curled on the armchair cushion beside the near armrest. */
export const cat = (
  ctx: CanvasRenderingContext2D,
  pose: MotionPose = REST_POSE,
  catReaction: MotifId | null = null,
) => {
  const breath = clamp01(pose.catBreath);
  const earL = clamp01(pose.catEarLeft);
  const earR = clamp01(pose.catEarRight);
  const thetaL = -earL * 0.14;
  const thetaR = earR * 0.15;

  const { fill, wash, oval } = shapes(ctx);
  const { ink, grain, contact, dryBrush } = tools(ctx);
  const random = mulberry32(STUDY.seed ^ 606);

  // Subtle pillow cast shadow behind the head and ears.
  fill(
    '#4b222c44',
    'M1262 468Q1266 444 1277 450Q1296 462 1326 463Q1334 476 1318 492Q1284 494 1262 468Z',
  );

  // Layered warm-plum contact shadows and cushion depression crescent (y ≈ 503..520)
  // kept strictly within x ∈ [1170, 1340], y ∈ [420, 526] and left of armrest (1320, 493).
  contact(1248, 507, 66, 14, 0.04, 0.74);
  contact(1216, 504, 34, 11, 0.07, 0.56);
  contact(1272, 510, 40, 9.5, 0.02, 0.68);
  fill(
    '#411e2b58',
    'M1182 501C1191 519 1236 523 1276 521C1299 520 1313 514 1315 506C1304 514 1278 516 1246 515C1214 514 1192 510 1182 501Z',
  );
  fill(
    '#2f172690',
    'M1186 503C1195 516 1236 520 1274 519C1295 518 1308 513 1311 507C1299 512 1274 513 1246 513C1217 512 1196 509 1186 503Z',
  );
  ink('#4e202975', 1.4, [1192, 511, 1226, 518, 1272, 519, 1306, 513]);

  // 1. Curled plush body (x ≈ 1182..1316, y ≈ 429..516), gently expanding upward with breath.
  if (breath > 0) {
    ctx.save();
    ctx.translate(1248, 510);
    ctx.scale(1 + breath * 0.004, 1 + breath * 0.016);
    ctx.translate(-1248, -510);
  }
  const bodyPath =
    'M1186 490C1182 463 1205 431 1247 429C1279 428 1305 446 1314 474C1317 487 1313 503 1301 509C1282 516 1236 517 1202 510C1190 507 1187 499 1186 490Z';
  fill(wash(1196, 434, 92, 74, '#f49539', '#e77d2d', '#c55821', '#a9461d'), bodyPath);

  ctx.save();
  ctx.clip(new Path2D(bodyPath));

  // Deep cinnamon lower belly shadow and warm terracotta bounce light from the red upholstery.
  fill(
    '#7c2e1b84',
    'M1184 488C1216 498 1278 494 1315 478L1316 518L1184 518Z',
  );
  fill(
    '#d96b3896',
    'M1196 503C1222 508 1254 508 1280 504C1276 512 1244 516 1204 512Z',
  );
  // Subtle shaded crease behind the left haunch where the tail tucks forward.
  fill('#6e291970', 'M1184 474Q1202 478 1213 497L1192 506L1182 492Z');

  // Organic curved mackerel tabby stripes wrapping around the 3D volume of spine & flank.
  const stripes: Array<[color: string, path: string]> = [
    [
      '#8c381a',
      'M1196 462C1202 469 1209 481 1211 495C1206 496 1202 488 1197 477C1194 470 1194 464 1196 462Z',
    ],
    [
      '#7e3119',
      'M1214 441C1221 452 1228 470 1230 493C1225 495 1220 482 1216 467C1213 455 1211 446 1214 441Z',
    ],
    [
      '#8c381a',
      'M1221 451C1230 462 1236 476 1238 491C1233 491 1229 479 1222 465Z',
    ],
    [
      '#722d1a',
      'M1234 431C1243 443 1250 463 1251 488C1246 490 1241 476 1237 458C1234 446 1231 436 1234 431Z',
    ],
    [
      '#8c381a',
      'M1253 431C1261 442 1267 458 1268 477C1263 479 1258 466 1254 450C1251 440 1250 434 1253 431Z',
    ],
    [
      '#722d1a',
      'M1270 435C1278 444 1285 456 1287 470C1282 472 1276 461 1272 449C1269 442 1268 438 1270 435Z',
    ],
    [
      '#8c381a9e',
      'M1287 443C1296 452 1304 463 1307 477C1301 478 1294 466 1287 454Z',
    ],
  ];
  for (const [color, path] of stripes) fill(color, path);

  // Soft dorsal spine shadow tying the tabby bands together.
  fill(
    '#7c31194d',
    'M1200 456C1222 429 1262 427 1292 446C1280 440 1244 438 1212 456Z',
  );

  // Warm golden honey backlit rim along the upper-left curve, broken with dryBrush.
  fill(
    '#ffbf56b8',
    'M1183 485C1182 456 1207 429 1249 428C1268 428 1284 434 1293 442C1277 434 1250 433 1226 443C1202 454 1188 472 1186 490Z',
  );
  dryBrush(606, '#ffdc8296', 1190, 466, 36, 8, -0.78);
  dryBrush(607, '#ffdc82a6', 1213, 442, 42, 9, -0.34);
  dryBrush(608, '#ffbf5694', 1248, 433, 38, 7, 0.08);
  ctx.restore();

  // Gentle backlit fur curve hugging the upper-left spine silhouette seamlessly.
  ink('#ffdc82', 2.4, [1186, 483, 1185, 459, 1202, 439, 1228, 432]);
  ink('#ffcf6e', 2.2, [1222, 433, 1244, 428, 1266, 430, 1284, 438]);
  // Tiny subtle connected fur wisps along the back edge (rooted inside the contour).
  const rimAnchors: ReadonlyArray<readonly [number, number, number, number]> = [
    [1187, 474, -1, -6],
    [1192, 458, 2, -6],
    [1202, 446, 5, -5],
    [1216, 436, 7, -3],
    [1234, 430, 8, -1],
    [1252, 430, 7, 1],
  ];
  for (const [bx, by, tx, ty] of rimAnchors) {
    const jitter = (random() - 0.5) * 1.2;
    const w = 1.0 + random() * 0.6;
    const col = random() > 0.45 ? '#ffdc82' : '#ffbf56';
    ink(col, w, [
      bx,
      by + jitter,
      bx + tx * 0.35,
      by + ty * 0.45,
      bx + tx * 0.72,
      by + ty * 0.8,
      bx + tx,
      by + ty + jitter * 0.4,
    ]);
  }
  grain(bodyPath, 0.14);
  if (breath > 0) ctx.restore();

  // Sweeping curved tail curling forward along the left-front (x ≈ 1184..1246, y ≈ 476..514).
  const tailPath =
    'M1195 476C1183 486 1182 504 1196 511C1211 517 1234 516 1244 508C1249 504 1246 496 1238 496C1223 496 1207 496 1201 486C1198 481 1198 475 1195 476Z';
  fill(wash(1188, 480, 32, 34, '#f08b35', '#d56322', '#9f401c'), tailPath);

  ctx.save();
  ctx.clip(new Path2D(tailPath));
  // Terracotta cushion bounce along tail underside + crease shadow inside curl.
  fill('#d86b387a', 'M1194 507Q1218 515 1244 507L1242 515Q1212 519 1192 512Z');
  fill('#6d291a82', 'M1193 477Q1202 496 1236 498L1230 503Q1197 500 1189 481Z');
  // Soft rounded dark tabby rings wrapping around the tail cylinder.
  const tailRings: string[] = [
    'M1185 488C1192 490 1198 492 1201 495C1196 498 1190 496 1183 494Z',
    'M1185 501C1193 499 1199 499 1204 502C1199 507 1192 509 1186 507Z',
    'M1204 494C1208 501 1208 509 1205 515C1200 514 1199 505 1200 495Z',
    'M1219 495C1223 502 1223 510 1220 516C1215 515 1214 506 1215 495Z',
    'M1234 496C1239 501 1240 508 1236 513C1231 513 1230 505 1230 496Z',
    'M1241 497C1247 500 1248 506 1243 510C1240 509 1239 502 1240 497Z',
  ];
  for (const ring of tailRings) fill('#782f1ab8', ring);
  // Warm sunlit golden rim on the upper-left bend of the tail.
  ink('#ffdc82cc', 2.1, [1195, 477, 1188, 483, 1184, 492, 1186, 501]);
  ink('#ffbf5699', 1.4, [1206, 496, 1216, 497, 1228, 497, 1239, 498]);
  ctx.restore();
  grain(tailPath, 0.16);

  // Warm orange-cream chest tuft linking shoulder to the twin paws.
  fill(
    wash(1254, 486, 12, 22, '#e27c32', '#f3b778'),
    'M1244 495Q1266 485 1296 492L1294 506Q1266 508 1244 502Z',
  );

  // 2. Twin Cream Paws (left: x ≈ 1238..1276, y ≈ 497..516; right: x ≈ 1274..1300, y ≈ 501..515).
  const leftPawPath =
    'M1239 508C1237 501 1246 496 1259 497C1271 498 1277 504 1275 511C1273 516 1244 517 1239 508Z';
  const rightPawPath =
    'M1274 509C1274 502 1282 500 1291 502C1299 504 1301 510 1297 514C1291 516 1276 515 1274 509Z';

  fill(wash(1244, 497, 12, 19, '#fff0cc', '#f6dcb0', '#e8c493'), leftPawPath);
  fill('#fff7e2b0', 'M1243 502Q1254 497 1266 501Q1255 504 1243 502Z');
  fill('#c798685c', 'M1254 497Q1268 498 1274 505Q1266 504 1254 497Z');
  ink('#8a5942', 1.05, [1247, 509, 1248, 512, 1249, 514, 1249, 515]);
  ink('#8a5942', 1.05, [1257, 509, 1258, 512, 1258, 514, 1258, 516]);
  ink('#8a5942', 1.0, [1266, 508, 1267, 511, 1267, 513, 1267, 514]);
  // Delicate warm highlight along upper-left curve of the front paw.
  ink('#fff8e0cc', 1.3, [1241, 504, 1246, 498, 1255, 497, 1264, 499]);
  grain(leftPawPath, 0.14);

  fill(wash(1278, 501, 10, 14, '#f7e0b6', '#e8c493', '#d4a678'), rightPawPath);
  fill('#b582585c', 'M1275 503Q1288 500 1298 505Q1288 507 1275 503Z');
  ink('#82523e', 0.95, [1282, 509, 1283, 512, 1283, 514, 1283, 515]);
  ink('#82523e', 0.95, [1290, 509, 1291, 512, 1291, 513, 1291, 514]);
  grain(rightPawPath, 0.16);

  // 3. Sleeping Head (x ≈ 1248..1330, y ≈ 446..508), with seamless parameterized ear tips.
  const lC1 = rotPt(1258, 459, 1267, 462, thetaL);
  const lC2 = rotPt(1262, 451, 1267, 462, thetaL);
  const lTip = rotPt(1268, 446, 1267, 462, thetaL);
  const lC3 = rotPt(1272, 448, 1267, 462, thetaL);
  const lC4 = rotPt(1276, 454, 1267, 462, thetaL);

  const rC1 = rotPt(1313, 463, 1314, 471, thetaR);
  const rC2 = rotPt(1322, 463, 1314, 471, thetaR);
  const rTip = rotPt(1330, 464, 1314, 471, thetaR);
  const rC3 = rotPt(1327, 472, 1314, 471, thetaR);
  const rC4 = rotPt(1324, 478, 1314, 471, thetaR);

  const headPath =
    `M1256 469C${lC1[0]} ${lC1[1]} ${lC2[0]} ${lC2[1]} ${lTip[0]} ${lTip[1]}` +
    `C${lC3[0]} ${lC3[1]} ${lC4[0]} ${lC4[1]} 1278 460` +
    `C1287 460 1296 462 1304 465` +
    `C${rC1[0]} ${rC1[1]} ${rC2[0]} ${rC2[1]} ${rTip[0]} ${rTip[1]}` +
    `C${rC3[0]} ${rC3[1]} ${rC4[0]} ${rC4[1]} 1319 483` +
    `C1316 492 1314 500 1306 504C1295 508 1275 508 1262 502C1251 497 1247 487 1250 477C1252 473 1254 471 1256 469Z`;
  fill(wash(1254, 456, 56, 48, '#f19339', '#e3772b', '#b8501f'), headPath);

  ctx.save();
  ctx.clip(new Path2D(headPath));

  // Soft cheek & under-chin rounding shadow.
  const lRimC = rotPt(1255, 462, 1267, 462, thetaL * 0.5);
  const lRimEnd = rotPt(1271, 447, 1267, 462, thetaL);
  fill('#8c381a66', 'M1302 478Q1320 482 1318 504L1294 509Q1306 496 1302 478Z');
  fill(
    '#ffbf569c',
    `M1248 488C1248 473 ${lRimC[0]} ${lRimC[1]} ${lTip[0]} ${lTip[1]}L${lRimEnd[0]} ${lRimEnd[1]}C1260 464 1253 476 1253 493Z`,
  );

  // Expressive inner ears (#f2a88c) with deeper inner shadow rotating around each ear base.
  fill(
    '#d87e6c',
    rotPolyQ([[1261, 467], [1264, 456], [1268, 450], [1272, 456], [1274, 464]], 1267, 462, thetaL),
  );
  fill(
    '#f2a88c',
    rotPolyQ([[1262, 467], [1265, 459], [1268, 453], [1271, 459], [1273, 465]], 1267, 462, thetaL),
  );
  fill(
    '#d87e6c',
    rotPolyQ([[1309, 469], [1318, 466], [1326, 466], [1321, 474], [1316, 479]], 1314, 471, thetaR),
  );
  fill(
    '#f2a88c',
    rotPolyQ([[1309, 470], [1317, 468], [1323, 467], [1319, 473], [1315, 478]], 1314, 471, thetaR),
  );

  // Curved tabby forehead "M" markings and rounded cheek stripes.
  const headMarkings: Cubic[] = [
    [1284, 476, 1283, 471, 1284, 466, 1285, 462],
    [1292, 477, 1293, 472, 1295, 467, 1297, 464],
    [1281, 475, 1277, 470, 1274, 467, 1270, 466],
    [1296, 478, 1301, 474, 1305, 472, 1310, 473],
    [1262, 484, 1257, 484, 1253, 486, 1249, 488],
    [1264, 489, 1258, 490, 1254, 492, 1251, 495],
    [1308, 487, 1312, 487, 1315, 488, 1318, 490],
    [1306, 492, 1311, 493, 1314, 495, 1316, 497],
  ];
  for (const curve of headMarkings) ink('#7e321a', 1.8, curve);

  // Soft cream-white inverted-V muzzle & chin (#fff1d1 / #f0cf9f).
  const muzzlePath =
    'M1287 485C1282 487 1273 491 1266 495C1261 498 1263 504 1271 506C1280 508 1293 508 1302 505C1308 502 1308 496 1302 493C1296 490 1291 486 1287 485Z';
  fill(wash(1272, 487, 14, 21, '#fff1d1', '#fae5be', '#f0cf9f'), muzzlePath);
  fill('#e5bd898a', 'M1266 502Q1284 508 1303 501Q1296 509 1282 508Q1269 507 1266 502Z');

  ctx.restore();
  grain(headPath, 0.16);

  // Tiny cream ear-tuft hairs softening each ear hollow.
  ink('#fff1d1', 1.1, rotCubic([1261, 466, 1264, 463, 1267, 462, 1270, 463], 1267, 462, thetaL * 0.5));
  ink('#fff1d1', 1.0, rotCubic([1262, 469, 1266, 466, 1269, 466, 1272, 467], 1267, 462, thetaL * 0.5));
  ink('#fff1d1', 1.1, rotCubic([1308, 470, 1312, 469, 1315, 470, 1318, 472], 1314, 471, thetaR * 0.5));
  ink('#fff1d1', 1.0, rotCubic([1309, 473, 1313, 473, 1316, 474, 1318, 476], 1314, 471, thetaR * 0.5));

  // Happy peaceful closed eyes (gently curved tapered dark ink arcs #392228).
  ink('#8c381a66', 1.2, [1265, 479, 1270, 478, 1276, 479, 1281, 481]);
  ink('#8c381a66', 1.2, [1296, 484, 1301, 483, 1306, 484, 1310, 486]);
  ink('#392228', 1.75, [1265, 482, 1270, 486, 1276, 487, 1281, 485]);
  ink('#392228', 1.75, [1295, 487, 1300, 490, 1306, 490, 1310, 487]);

  // Tiny coral-pink rounded triangle nose (#d86c5c) and delicate philtrum/mouth curve.
  fill('#d86c5c', 'M1283.5 492Q1287 490.8 1290.5 492.3Q1290.2 494.8 1287 495.8Q1283.8 494.6 1283.5 492Z');
  oval('#f4a38f', 1286, 492.3, 1.2, 0.65, 0.15);
  ink('#59292c', 1.05, [1287, 495.6, 1287, 496.5, 1286.8, 497.4, 1286.8, 498]);
  ink('#59292c', 1.15, [1286.8, 497.8, 1284.5, 499.4, 1282, 499.2, 1279.8, 498]);
  ink('#59292c', 1.15, [1286.8, 497.8, 1289, 499.6, 1291.5, 499.8, 1293.5, 498.6]);

  // Tapered dark plum ink along key silhouette & overlap seams only.
  const seamsBeforeShoulder: Array<[width: number, curve: Cubic]> = [
    [1.6, [1278, 460, 1287, 460, 1296, 462, 1304, 465]],
    [1.8, [1304, 465, rC1[0], rC1[1], rC2[0], rC2[1], rTip[0], rTip[1]]],
    [1.9, [rTip[0], rTip[1], rC3[0], rC3[1], rC4[0], rC4[1], 1319, 483]],
    [1.9, [1319, 483, 1316, 492, 1314, 500, 1306, 504]],
    [1.8, [1306, 504, 1294, 508, 1275, 508, 1262, 502]],
    [1.5, [1262, 502, 1252, 497, 1248, 488, 1250, 478]],
    [1.5, [1256, 469, lC1[0], lC1[1], lC2[0], lC2[1], lTip[0], lTip[1]]],
    [1.6, [lTip[0], lTip[1], lC3[0], lC3[1], lC4[0], lC4[1], 1278, 460]],
  ];
  for (const [width, curve] of seamsBeforeShoulder) ink(INK, width, curve);

  // Body right-shoulder seam tracks breath expansion cleanly behind the head/right ear.
  if (breath > 0) {
    ctx.save();
    ctx.translate(1248, 510);
    ctx.scale(1 + breath * 0.004, 1 + breath * 0.016);
    ctx.translate(-1248, -510);
  }
  ink(INK, 1.8, [1282, 438, 1295, 444, 1303, 452, 1307, 463]);
  if (breath > 0) ctx.restore();

  const lowerSeams: Array<[width: number, curve: Cubic]> = [
    // Tail-to-haunch crease & tail underside resting on cushion
    [1.7, [1195, 477, 1199, 487, 1212, 496, 1236, 496]],
    [1.9, [1187, 502, 1196, 513, 1226, 516, 1244, 508]],
    // Twin paw lower contact contours
    [1.6, [1239, 508, 1244, 516, 1268, 516, 1275, 510]],
    [1.5, [1274, 509, 1279, 515, 1292, 515, 1298, 512]],
  ];
  for (const [width, curve] of lowerSeams) ink(INK, width, curve);

  // 3 delicate fine cream whiskers fanning softly off each cheek (inside x ∈ [1170, 1340]).
  const whiskers: Cubic[] = [
    [1271, 493, 1259, 490, 1249, 489, 1239, 490],
    [1270, 495, 1258, 494, 1247, 495, 1237, 496],
    [1271, 497, 1260, 498, 1251, 500, 1242, 502],
    [1303, 491, 1313, 488, 1322, 485, 1330, 482],
    [1304, 493, 1314, 491, 1323, 488, 1331, 486],
    [1303, 495, 1312, 494, 1319, 492, 1326, 490],
  ];
  for (const curve of whiskers) ink('#fff1d1c4', 0.75, curve);

  // Subtle cat reaction mirroring any placed Junk Drawer cat motif (zero popups).
  if (catReaction === 'buffering') {
    for (const [dx, dy, r] of [
      [1291, 444, 2.7],
      [1301, 440, 2.9],
      [1311, 444, 2.7],
    ] as const) {
      oval(INK, dx, dy, r + 1.1, r + 1.1);
      oval('#fff1d1', dx, dy, r, r);
      oval('#ffc077', dx - 0.5, dy - 0.5, r * 0.45, r * 0.45);
    }
  } else if (catReaction === 'local_cryptid') {
    oval('#ffc077cc', 1273, 483, 3.6, 2.5);
    oval('#ffc077cc', 1303, 488, 3.6, 2.5);
    oval('#392c36', 1273, 483, 1.3, 2.0);
    oval('#392c36', 1303, 488, 1.3, 2.0);
  } else if (catReaction === 'low_battery') {
    fill(INK, 'M1191 452H1209V461H1191Z M1209 454.5H1211.5V458.5H1209Z');
    fill('#fff1d1', 'M1192.5 453.5H1207.5V459.5H1192.5Z');
    fill('#975347', 'M1193.5 454.5H1198.5V458.5H1193.5Z');
  } else if (catReaction === 'emotional_support_loaf') {
    oval('#ffc07799', 1251, 446, 12, 4, -0.08);
  } else if (catReaction === 'meeting_nap' || catReaction === 'away_2007') {
    ctx.save();
    ctx.fillStyle = '#fff1d1';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.0;
    ctx.font = 'bold 11px monospace';
    ctx.strokeText('z', 1310, 452);
    ctx.fillText('z', 1310, 452);
    ctx.font = 'bold 14px monospace';
    ctx.strokeText('Z', 1320, 440);
    ctx.fillText('Z', 1320, 440);
    ctx.restore();
  }
};
