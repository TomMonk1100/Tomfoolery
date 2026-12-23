import { mulberry32 } from '../../lander/rng';
import { STUDY } from '../composition';
import { palette, tools } from './materials';
import { shapes, type Paint } from './shapes';
import { shelfContents } from './shelfContents';

const dark = '#192731';
const pine = '#a66843';

// Work in the plane of each board. Grain, exposed undercoat and reflections
// follow its joinery, even on the two foreshortened faces of the cabinet.
function joinery(ctx: CanvasRenderingContext2D) {
  const { fill, oval, wash } = shapes(ctx);
  const { grain, ink, dryBrush, contact } = tools(ctx);
  function board(x: number, y: number, w: number, h: number, color: string | CanvasGradient, vertical = false) {
    const surface = `M${x} ${y}h${w}v${h}h-${w}Z`;
    fill(color, surface);
    grain(surface, 0.135);
    ctx.save();
    ctx.clip(new Path2D(surface));
    ctx.translate(x, y);
    if (vertical) {
      ctx.translate(w, 0);
      ctx.rotate(Math.PI / 2);
    }
    const [length, span] = vertical ? [h, w] : [w, h];
    const seed = STUDY.seed + x * 131 + y * 971;
    const random = mulberry32(seed);
    for (let i = 0; i < span * length / 300; i++) {
      const a = random() * length;
      const b = random() * span;
      dryBrush(seed + i, i % 3 ? '#1e132213' : '#efb27212', a - 17, b, 12 + random() * 26, 3 + random() * 4);
    }
    // Flecks of the old ochre primer, clustered near the rails and corners.
    for (let i = 0; i < span * length / 980; i++) {
      const a = random() * length;
      const b = random() * span;
      ctx.save();
      ctx.translate(a, b);
      ctx.scale(0.5 + random() * 1.55, 0.4 + random());
      fill('#a768415c', 'M-4 0L-1 -1L1 -0.6L4 -1.4L3 0L0 1.3L-2 0.5Z');
      fill('#ca874b75', 'M-2 0L0 -1.4L1 0L-1 1Z M3 2L5 1L4 3Z');
      ctx.restore();
    }
    for (let i = 0; i < span / 12; i++) {
      const a = random() * length * 0.6;
      const b = 3 + random() * (span - 6);
      const reach = Math.min(92, length - a);
      const knot = i === 1 && reach > 50;
      for (const gap of [0, 2.4]) {
        const line = b + gap;
        const bend = knot ? (gap ? 4 : -5) : 1;
        ink('#18212865', 0.9, [a, line, a + reach * 0.42, line - 2, a + reach * 0.53, line + bend, a + reach, line]);
      }
      if (knot) {
        oval('#251b2b73', a + reach * 0.54, b + 0.5, 4.5, 1.7);
        oval('#d38a5666', a + reach * 0.55, b + 1, 2.3, 0.85);
      }
    }
    ctx.restore();
  }

  function wear(x: number, y: number, length: number, bright = false, angle = 0) {
    const random = mulberry32(STUDY.seed + x * 541 + y * 127);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ink(bright ? '#ffb667c2' : '#c482526e', 1.4, [0, 0, length * 0.3, 0.3, length * 0.8, -0.6, length, 0]);
    for (let a = 2; a < length - 3; a += 4 + random() * 22) {
      const w = Math.min(length - a, 2 + random() ** 2 * 13);
      const h = 0.5 + random() * 2.6;
      const y = random() > 0.7 ? random() * 5 : 0;
      fill(bright ? '#e99852' : pine, `M${a} ${y}l${w * 0.36} -0.7l${w * 0.64} 0.3l-${w * 0.21} ${h}l-${w * 0.3} -.5l-${w * 0.35} .9Z`);
      if (bright) oval('#ffce80', a + w * 0.4, y, w * 0.49, 0.62);
      if (random() < 0.4) oval('#d68e56a1', a + 1, y + h + 1.5, 1, 0.7);
    }
    ctx.restore();
  }

  function knob(x: number, y: number, size: number) {
    contact(x - 4, y + 3, size * 2.2, size * 1.2, -0.3);
    oval('#221e24', x - 2, y + 0.6, size + 1, size + 1);
    oval(wash(x - size, y + size, size * 1.6, -size * 1.65, '#42252a', '#98512c', '#f4a451'), x, y, size, size);
    oval('#623526', x - 1, y, size * 0.58, size * 0.7);
    oval(palette.honey, x + size * 0.45, y - size * 0.57, size * 0.38, size * 0.18, 0.8);
  }
  return { board, wear, knob };
}

export const cupboard = (ctx: CanvasRenderingContext2D, magnetArt: CanvasImageSource | null = null) => {
  const { fill, wash } = shapes(ctx);
  const { contact, ink, grain, dryBrush } = tools(ctx);
  const { board, wear, knob } = joinery(ctx);

  contact(327, 547, 282, 60, -0.12);
  fill(wash(54, 0, 178, 0, '#30253400', '#30253485'), 'M54 192L224 74L280 536L54 602Z');
  // Left return and the base below the worktop.
  ctx.save();
  ctx.transform(1, 0.28, 0, 1, 207, 373);
  board(0, 0, 105, 169, wash(0, 0, 107, 0, '#152830', '#263a3e', '#192d34'), true);
  board(5, 17, 10, 148, '#23343a', true);
  board(88, 14, 17, 153, '#293d40', true);
  ink(dark, 2.5, [16, 12, 16, 70, 17, 100, 16, 166]);
  ctx.restore();

  ctx.save();
  ctx.transform(1, -0.15, 0, 1, 311, 402);
  board(0, 0, 299, 171, '#192b31', true);
  board(0, 1, 13, 169, '#30444a', true);
  wear(12, 8, 147, false, Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    const x = 17 + i * 94;
    const glaze = wash(x, 7, 60, 47, '#314347', '#435859', '#39494c');
    board(x, 6, 89, 37, glaze);
    wear(x + 3, 7, 81);
    ink('#182831', 2.4, [x, 44, x + 17, 45, x + 63, 44, x + 90, 43]);
    wear(x + 2, 42, 80);
    wear(x + 86, 8, 28, false, Math.PI / 2);
    ink('#dfa06566', 1.2, [x, 10, x + 1, 16, x + 1, 34, x + 1, 42]);
    knob(x + 45, 24, 5.8);
    board(x, 48, 89, 117, '#354c4e', true);
    wear(x + 2, 49, 83);
    board(x + 11, 60, 66, 90, '#1c3138', true);
    board(x + 14, 64, 63, 86, wash(x + 10, 60, 40, 80, '#263940', '#394d4b', '#354647'), true);
    ink('#a77b5566', 1.8, [x + 78, 59, x + 78, 88, x + 77, 110, x + 78, 149]);
    if (i !== 1) {
      const hinge = i ? x + 88 : x;
      fill('#29242c', `M${hinge - 2} 65h4v20h-4Z`);
      ink('#c77c46', 2, [hinge, 65, hinge, 71, hinge, 78, hinge, 85]);
    }
    if (i < 2) knob(x + (i ? 5 : 84), 92, 3.7);
  }
  if (magnetArt) {
    ctx.save();
    ctx.fillStyle = 'rgba(25, 16, 28, 0.34)';
    ctx.fillRect(128, 70, 60, 60);
    ctx.drawImage(magnetArt, 126, 68, 60, 60);
    ctx.restore();
  }
  fill(wash(0, 0, 0, 16, '#191525bc', '#23192300'), 'M0 0H299V16H0Z');
  ctx.restore();

  // Deep shelf backs and the shadowed left cheek.
  ctx.save();
  ctx.transform(1, 0.38, 0, 1, 218, 74);
  board(0, 0, 63, 282, wash(0, 0, 64, 0, '#17282e', '#26393b', '#1b2b32'), true);
  ink('#152229', 2.7, [8, 4, 7, 110, 8, 191, 7, 281]);
  ctx.restore();

  ctx.save();
  ctx.transform(1, -0.15, 0, 1, 278, 104);
  for (let x = 10; x < 290; x += 42) {
    board(x, 0, 42, 277, wash(0, 0, 0, 277, '#141e27', '#243239', '#25363a'), true);
    ink('#141d26a8', 2, [x, 5, x + 1, 90, x - 1, 175, x, 275]);
  }
  for (const y of [72, 134, 196]) {
    fill(wash(0, y, 0, 35, '#0c141cda', '#19212900'), `M12 ${y}h290v35H12Z`);
    fill('#605247', `M12 ${y}l-6 -7h282l15 7Z`);
    board(14, y, 288, 10, wash(14, y, 282, 0, '#2d3d3e', '#43504d', '#6e5e4a'));
    wear(16, y, 283, y === 134);
    ink('#151e26', 1.8, [15, y + 10, 124, y + 11, 209, y + 10, 301, y + 10]);
  }
  board(0, 1, 15, 278, '#324446', true);
  board(300, 0, 16, 282, '#314344', true);
  wear(13, 20, 252, false, Math.PI / 2);
  wear(315, 5, 265, false, Math.PI / 2);
  fill('#182630', 'M0 3H317V12Q299 13 299 34L291 28V14H25Q18 16 15 34L2 33Z');
  board(1, 0, 315, 12, '#324348');
  fill('#2e4042', 'M2 10H36Q16 15 14 32H2Z M276 11H315V32H301Q296 15 276 11Z');
  ink('#a76a49', 1.6, [299, 30, 300, 21, 291, 15, 281, 13]);
  ctx.restore();

  // Worn cap and projecting counter. Sun touches the lip in broken stretches.
  fill('#18252e', 'M198 66L534 27L614 45V61L278 116L198 81Z');
  fill(wash(238, 92, 326, -43, '#344044', '#59504b', '#957057'), 'M199 66L535 28L614 46L278 99Z');
  grain('M199 66L535 28L614 46L278 99Z', 0.27);
  fill('#2f4246', 'M278 99L614 46V58L278 112Z');
  wear(278, 99, 338, true, -0.156);
  fill('#e186438a', 'M442 66L503 55L509 56L557 46L590 47L494 64L509 59Z');
  dryBrush(332, '#ffac5b6b', 467, 65, 113, 4, -0.15);
  fill('#18232b', 'M194 360L305 393L630 344V358L305 411L194 377Z');
  const top = 'M196 360L220 355L278 376L294 374L294 354L578 312L578 335L594 332L628 344L305 395Z';
  fill(wash(238, 370, 340, -25, '#364448', '#746051', '#bf7951'), top);
  grain(top, 0.18);
  fill('#e8904f9c', 'M327 384L361 378L371 380L407 376L397 380L342 389Z M456 369L495 356L546 351L528 357L563 353L600 335L625 344L526 357L520 360Z');
  fill('#ffb65dbd', 'M411 376L434 372L430 375L402 379Z M502 362L537 354L574 350L548 356Z M602 341L620 345L586 349Z');
  ink('#ffc072b5', 1.8, [309, 394, 372, 382, 511, 362, 627, 344]);
  fill(wash(0, 321, 5, 37, '#192633a8', '#36233014'), 'M294 354L578 312L578 335L294 375Z');
  ink('#0f1d28', 2, [295, 354, 389, 340, 507, 324, 578, 312]);
  dryBrush(206, '#f2a26885', 472, 361, 119, 6, -0.16);
  dryBrush(245, '#33273780', 307, 388, 117, 6, -0.15);
  fill('#29393f', 'M196 361L305 395V407L196 375Z');
  ctx.save();
  ctx.transform(1, -0.156, 0, 1, 305, 395);
  board(0, 0, 323, 12, wash(0, 0, 311, 0, '#354c4a', '#47524d', '#6b5a49'));
  wear(0, 0, 323, true);
  wear(4, 10, 317);
  ctx.restore();
  ink('#cd8053', 1.4, [195, 361, 219, 368, 256, 381, 306, 395]);
  shelfContents(ctx);
};
