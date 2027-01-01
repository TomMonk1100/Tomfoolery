/** Render the menu from the actual lessons at build time. No solver work on page load. */
import sharp from 'sharp';
import { createCup, CUP_PX } from './milk';
import { DEMOS, type Point, type Order, type Move } from './guides';

const spiral: Move = {
  kind: 'pour', press: true, secs: 2.2,
  path(t) {
    const r = .31 * (1 - t);
    return [.5 + r * Math.cos(t * 12), .5 + r * Math.sin(t * 12)];
  }
};

export async function menuCup(order: Order) {
  const cup = createCup();
  cup.setPitcher(.6,.1);
  for (const m of order === 'free' ? [spiral] : DEMOS[order]) {
    const n = Math.max(1,Math.round(m.secs*60));
    if (m.kind === 'aim') {
      for (let i=0; i<n && cup.settle(1/60); i++);
      continue;
    }
    const path = m.kind !== 'cut' ? m.path : (u: number): Point =>
      [m.from[0]+u*(m.to[0]-m.from[0]),m.from[1]+u*(m.to[1]-m.from[1])];
    let prev = path(0);
    if (m.kind === 'pour' && m.press) cup.press(...prev);
    for (let i=1;i<=n;i++) {
      const next = path(i/n);
      if (m.kind === 'pour') cup.pourTo(...next,1/60);
      else if (m.kind === 'cut') cup.cutTo(...prev,...next,1/60);
      else {
        cup.settle(1/60);
        cup.inkTo(...prev,...next,m.radius,m.radius,.95);
      }
      prev = next;
    }
  }
  for (let i=0;i<40 && cup.settle(.1);i++);
  const pixels = new Uint8ClampedArray(CUP_PX*CUP_PX*4);
  cup.paint(pixels);
  const bytes = await sharp(Buffer.from(pixels.buffer),{raw:{width:CUP_PX,height:CUP_PX,channels:4}})
    .resize(112).webp({quality:80,effort:5}).toBuffer();
  return 'data:image/webp;base64,'+bytes.toString('base64');
}
