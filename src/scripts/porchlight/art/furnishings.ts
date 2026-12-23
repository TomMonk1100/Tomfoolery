import { mulberry32 } from '../../lander/rng';
import { STUDY } from '../composition';
import { tools } from './materials';
import { shapes, type Paint } from './shapes';
import { timber } from './timber';

export const stool: Paint = (ctx) => {
  const board = timber(ctx);
  const { contact, grain, ink, dryBrush } = tools(ctx);
  const { fill, wash } = shapes(ctx);
  // Directional cast shadow is painted dynamically by light.ts. Keep tight foot contacts here.
  for (const [x, y, foot, end] of [[837, 422, 824, 511], [885, 418, 894, 509],
    [851, 427, 845, 529], [912, 418, 923, 523]]) {
    contact(foot - 5, end, 16, 5, 0.04, 0.82);
    board(x, y, foot, end, 13, '#2f2930', '#69412e');
    board(x - 3, y, foot - 4, end - 2, 7, '#3d4342', '#85613e');
  }
  board(840, 487, 914, 482, 8, '#3e3633', '#906043');
  board(826, 475, 842, 488, 6, '#443238', '#825440');
  board(891, 472, 913, 484, 6, '#392f32', '#785038');
  fill('#33272a', 'M821 405L887 398L922 411V426L843 434L822 423Z');
  board(844, 419, 922, 411, 13, '#5c4637', '#ef8540');
  board(822, 406, 846, 420, 12, '#3d3c39', '#b47142');
  const seat = 'M822 405Q855 399 888 398L922 411L845 419Z';
  fill(wash(844, 413, 63, -5, '#5f5141', '#826248', '#db8548'), seat);
  fill('#ffad51', 'M831 405L846 402L853 404L842 407Z M868 408L880 408L888 414L880 416Z M899 413L915 408L922 411L913 414Z');
  ink('#ffc570', 3, [870, 417, 902, 413, 910, 415, 922, 411]);
  dryBrush(319, '#dda15b77', 841, 409, 51, 6, -0.12);
  grain(seat, 0.24);
};

const pegs: Paint = (ctx) => {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, grain, contact } = tools(ctx);
  const board = timber(ctx);
  const random = mulberry32(STUDY.seed + 215);
  board(1549, 123, 1625, 149, 27, '#724635', '#9a6445');
  for (const x of [1550, 1586]) {
    const y = x === 1550 ? 123 : 136;
    for (const [tone, w] of [['#251c26', 9], ['#8c5538', 4]] as const) {
      ink(tone, w, [x + 12, y + 23, x + 12, y - 2, x - 15, y + 6, x - 4, y - 13]);
    }
    oval('#3b2724', x - 4, y - 13, 4, 5);
    oval('#995937', x - 5, y - 14, 2, 3);
  }

  contact(1523, 201, 61, 85, 0.18, 0.69);
  ctx.save();
  ctx.translate(1534, 190);
  ctx.rotate(0.29);
  oval('#32242b', 0, 0, 34, 62);
  oval(wash(-28, 0, 56, 6, '#ce8c4e', '#a86535', '#78402f'), 0, 0, 32, 60);
  oval('#4e2d2c', -11, 0, 25, 42);
  oval('#853c2b', -15, 0, 24, 40);
  oval('#4a292c', -20, 1, 24, 39);
  oval('#9a5935', -25, 0, 24, 36);
  oval('#6e402e', -30, 0, 20, 35);
  oval(wash(-46, -17, 22, 46, '#c58447', '#a86439', '#915132'), -31, 0, 18, 33);
  for (let i = 1; i < 17; i++) {
    ctx.beginPath();
    if (i < 9) ctx.ellipse(-31, 0, i * 2, i * 3.8, 0, 0, 2 * Math.PI);
    else ctx.ellipse(0, 0, 14 + i, 20 + i * 2.4, 0, -1.92, 1.93);
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = '#54332e78';
    ctx.stroke();
  }
  for (let i = 0; i < 163; i++) {
    const a = random() * Math.PI * 2;
    const d = random() * 16;
    oval('#ffbe674f', -31 + Math.cos(a) * d, Math.sin(a) * d * 1.9, 1.6, 0.8, a + Math.PI * 0.5);
  }
  grain('M0 -60C45 -60 45 60 0 60Q-44 51 -49 0Q-46 -53 0 -60Z', 0.21);
  ctx.restore();

  // Lavender hung upside down to dry, in the shadow of the eave.
  contact(1574, 254, 36, 75, 0.04, 0.55);
  for (let i = 0; i < 14; i++) {
    const x = 1552 + random() * 51;
    const y = 261 + random() * 67 - Math.abs(x - 1573) * 1.45;
    ink(i % 3 === 0 ? '#b47542' : '#443832', 2.7, [1572 + random() * 23, 154, 1577, 228, (x + 1579) / 2, 207, x, y]);
    for (let j = 0; j < 13; j++) {
      const u = x + (1579 - x) * j / 41 + (j % 2 ? -1 : 1) * random() * 4;
      oval('#41293b', u, y - j * 3, 2.8, 4.6, j % 2 ? -0.33 : 0.33);
      oval(i % 2 === 0 ? '#90516a' : '#aa6666', u - 1, y - j * 3 - 1, 1.7, 2.2);
    }
  }
  fill('#664135', 'M1569 197L1591 193L1592 200L1569 204Z');
  ink('#d58b4f', 2, [1568, 202, 1573, 201, 1583, 197, 1593, 198]);
};

const shelf: Paint = (ctx) => {
  const { fill, wash, oval } = shapes(ctx);
  const { ink, contact, grain } = tools(ctx);
  const board = timber(ctx);
  const random = mulberry32(STUDY.seed + 710);
  contact(1536, 607, 121, 24, 0.09);
  // A glazed crock on the floor behind the stand.
  const crock = 'M1484 523L1536 528Q1560 561 1543 617Q1510 630 1480 613Q1468 569 1484 523Z';
  fill(wash(1472, 528, 71, 3, '#956648', '#cc9063', '#865543', '#4d3433'), crock);
  oval('#cc9063', 1510, 527, 28, 10, 0.08);
  oval('#634134', 1510, 527, 24, 7, 0.08);
  fill('#554054', 'M1476 564Q1490 575 1517 575Q1498 580 1476 568Z');
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    oval('#514254', 1498 + 10 * Math.cos(a), 577 + 11 * Math.sin(a), 6.7, 3.1, a);
  }
  grain(crock, 0.2);
  contact(1541, 673, 43, 12, 0, 0.8);
  board(1547, 449, 1549, 676, 24, '#54362f', '#835239');
  board(1535, 456, 1536, 676, 9, '#81533c', '#a76743');
  board(1547, 567, 1621, 604, 19, '#744532', '#a56745');
  board(1547, 634, 1621, 674, 18, '#654034', '#976143');
  fill('#32232b', 'M1547 455H1600V589L1547 565Z');
  for (let i = 0; i < 4; i++) {
    const x = 1552 + i * 14;
    const y = 503 + i * 6 + random() * 13;
    board(x + 12, y, x + 12, 566 + i * 7, 12, ['#704434', '#83503c', '#564345', '#9f6244'][i], '#af7651');
    fill('#c08a555f', `M${x} ${y + 6}l11 4v2l-11 -4Z`);
  }
  fill('#9d6040', 'M1513 442L1566 425L1614 446V481Z');
  board(1518, 441, 1621, 484, 23, '#814c36', '#d99055');
  contact(1558, 447, 40, 9, 0.11);
  const pot = 'M1531 398L1590 400L1580 447Q1557 456 1540 445Z';
  fill(wash(1530, 409, 59, 4, '#80432f', '#de8e54', '#bc6a45', '#5e3832'), pot);
  oval('#673831', 1560, 402, 31, 10);
  grain(pot, 0.16);
  ink('#e49353', 3.4, [1531, 405, 1542, 415, 1579, 415, 1590, 405]);

  function leaf(x: number, y: number, angle: number, scale: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    const edge = x < 1541 || y < 377;
    const heart = 'M0 2C-5 -4 -17 -3 -14 12Q-13 17 1 27Q3 22 11 14C18 0 8 -6 0 2Z';
    fill(wash(-7, 0, 9, 24, edge ? '#c88530' : '#7b642b', '#675624', '#3f3d26'), heart);
    fill(edge ? '#d19637' : '#8b7931', 'M0 2Q-4 -5 -12 4Q-17 11 -1 23Q-6 6 0 2Z');
    grain(heart, 0.13);
    ink('#402f2c', 1.4, [-1, 1, -3, 8, 0, 17, 1, 25]);
    if (edge) ink('#ffd261', 3, [-11, 14, -15, 2, -6, -6, 0, 2]);
    ctx.restore();
  }
  ink('#6e5235', 3.8, [1558, 392, 1517, 355, 1493, 479, 1501, 523]);
  for (let i = 0; i < 12; i++) {
    const y = 507 - i * 10;
    const x = 1500 + (i / 11) ** 3 * 33;
    leaf(x, y, (i % 2 === 0 ? 0.81 : -0.54) + random() - 0.4, 0.34 + i / 24 + random() * 0.26);
  }
  for (let i = 0; i < 23; i++) {
    const angle = random() * Math.PI * 2;
    const r = random() * 42;
    const x = 1559 + Math.cos(angle) * r;
    leaf(x, 381 + Math.sin(angle) * r * 0.64, (1559 - x) / 26 + random() * 1.5 - 0.75, 0.7 + random() * 0.48);
  }
};

export const furnishings: Paint = (ctx) => {
  pegs(ctx);
  shelf(ctx);
};
