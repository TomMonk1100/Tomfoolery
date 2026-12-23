import { mulberry32 } from '../../lander/rng';
import { STUDY } from '../composition';
import type { HomeShellId } from '../sim/types';
import { boardsAndRug } from './floor';
import { tools } from './materials';
import { shapes, type Paint } from './shapes';
import { paintWallFinish, type RoomDressing } from './furniture/walls';
import { paintShellBackdrop } from './shells';
import { timber } from './timber';

const plaster: Paint = (ctx) => {
  const { fill, wash } = shapes(ctx);
  const { grain, ink, dryBrush } = tools(ctx);
  const random = mulberry32(STUDY.seed + 10);
  const wall = 'M0 0H1600V900H0Z';
  fill(wash(20, 120, 650, 310, '#3f454f', '#5b666f', '#5a5f66', '#5d6166'), wall);
  fill(wash(785, 506, 360, -451, '#5d5d66', '#56616a', '#5f6a6c', '#434c57'), 'M787 0H1600V540L787 499Z');
  fill(wash(1528, 0, 80, -10, '#373c46', '#4b525a'), 'M1497 0H1600V551L1487 533Z');
  fill(wash(305, 0, 452, 0, '#30233700', '#35293984', '#493b4600'), 'M300 0H776V548H300Z');
  fill(wash(804, 0, 97, 0, '#39263845', '#44344100'), 'M803 0H904V484H803Z');

  // Small ridges of limewash. Use a mix of cool and warm marks,
  // interspersed with wide quiet areas around the figure.
  for (let i = 0; i < 6500; i++) {
    const x = random() * 1600;
    const y = random() * 597;
    if ((x > 950 && x < 1340 && y < 332) || (x > 232 && x < 590 && y > 88)) continue;
    const size = random() * 18;
    const direction = x < 789 ? 0.6 : 0.28;
    const color = ['#e79c6811', '#2e253719', '#ebb68d0c', '#97acce12'][i % 4];
    ink(color, 2 + random() * 5, [x, y, x + 1, y - 4, x + 3, y - 7, x + direction * size, y - size]);
    if (i % 14 === 0) dryBrush(i, color, x, y, size * 1.8, 10, -1.15);
  }
  grain(wall, 0.115);
  fill(wash(0, 0, 0, 164, '#281e2e4a', '#29233500'), 'M0 0H1600V170H0Z');
};

// The painting sits flush with the return wall. Its little cottonwood and
// field are reduced to patches of ochre so the wall stays in half light.
const landscape = (ctx: CanvasRenderingContext2D, wallArt: CanvasImageSource | null = null) => {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, grain } = tools(ctx);
  const board = timber(ctx);
  const random = mulberry32(STUDY.seed + 98);
  ctx.save();
  ctx.transform(1, -0.155, 0, 1, 81, 242);
  fill('#291e326d', 'M-9 8H109V119H-9Z');
  fill('#372430', 'M-2 -2H115V112H-2Z');
  fill(wash(0, 6, 0, 89, '#685973', '#b77f76', '#df965c'), 'M4 6H109V104H4Z');
  for (const [x, y] of [[12, 39], [59, 28], [78, 49]]) {
    for (let i = 0; i < 13; i++) {
      const dx = random() * 32;
      oval('#e1a36f91', x + dx, y - random() * 7 + Math.abs(dx - 16) / 3, 6, 3, -0.22);
    }
  }
  fill('#6b4e58', 'M5 68L34 58L42 60L59 55L68 60L94 53L110 59V81H5Z');
  fill('#554444', 'M5 73L36 63L59 66L78 61L110 62V92H5Z');
  fill('#b57248', 'M4 82Q51 73 111 68V104H5Z');
  for (let i = 0; i < 77; i++) {
    const x = random() * 90 + 10;
    const y = random() * 23 + 77;
    const h = random() * 9 + 3;
    ink(i % 3 === 0 ? '#e49552' : '#624236', 2.3, [x, y, x - 1, y - 1, x - 1, y - h, x - 5, y - h]);
  }
  fill('#3f3638', 'M74 77L76 56L77 60L83 54L78 64L78 77Z');
  for (let i = 0; i < 12; i++) oval('#54423a', 66 + random() * 22, 56 + random() * 7, 4, 4);
  if (wallArt) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(4, 6, 105, 98);
    ctx.clip();
    ctx.fillStyle = '#fff1d1';
    ctx.fillRect(4, 6, 105, 98);
    ctx.drawImage(wallArt, 4, 6, 105, 98);
    ctx.restore();
  }
  grain('M4 5H110V105H4Z', 0.23);
  board(10, 1, 10, 110, 10, '#724436', '#9d6244');
  board(113, 1, 113, 110, 10, '#713e31', '#a35e3e');
  board(0, 1, 113, 1, 10, '#8b4d35', '#b2714f');
  board(0, 100, 113, 100, 10, '#683829', '#bf7350');
  ctx.restore();
};

export const room = (
  ctx: CanvasRenderingContext2D,
  wallArt: CanvasImageSource | null = null,
  shellId: HomeShellId = 'mesquite_cottage',
  dressing: RoomDressing = {},
) => {
  const finishWalls = () => {
    if (dressing.finish) paintWallFinish(ctx, dressing.finish.catalogId, dressing.finish.color);
  };
  if (paintShellBackdrop(ctx, shellId, wallArt)) {
    finishWalls();
    return;
  }
  const board = timber(ctx);
  const { fill, wash } = shapes(ctx);
  const { ink } = tools(ctx);
  plaster(ctx);
  finishWalls();
  landscape(ctx, wallArt);
  // The two walls meet at the vertical oak post.
  board(783, -2, 780, 488, 27, '#69443e', '#a36247');
  board(806, -2, 804, 489, 23, '#46323a', '#88513d');
  board(698, -33, 807, 16, 17, '#49303b', '#97553e');
  board(1507, -7, 1508, 69, 37, '#513435', '#754544');
  board(1371, -48, 1515, 40, 18, '#553535', '#985838');
  board(1477, -24, 1627, 73, 36, '#57393a', '#392b36');
  board(1491, -13, 1624, 72, 19, '#865341', '#ae6944');
  board(0, 574, 779, 458, 35, '#76575a', '#9f7060');
  board(779, 458, 1601, 498, 34, '#76595d', '#b2816c');
  board(779, 458, 1601, 498, 6, '#775855', '#b38473');
  ink('#251f2aa8', 4, [760, 491, 1082, 505, 1336, 517, 1600, 531]);
  fill(wash(1402, 0, 150, 0, '#392c3675', '#392c3600'), 'M1384 52L1480 88L1542 432L1396 413Z');
  fill('#26192c55', 'M891 40H1386L1420 422L897 404L878 378L888 365Z');
  boardsAndRug(ctx, !dressing.rugAway);
};
