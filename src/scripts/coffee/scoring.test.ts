import { describe, expect, it } from 'vitest';
import { DEMOS, zigzag, type Order, type Point } from './guides';
import { createCup, CUP_PX, type Cup } from './milk';
import { score } from './scoring';

/** Half the page's rate, which paints nearly the same picture in half the time. */
const HZ = 30;

/** How steadily a gesture is played: off centre, shaking, faster or slower. */
interface Hand {
  off: Point;
  jitter: number;
  speed: number;
}

const HANDS: [string, Hand][] = [
  ['steady', { off: [0, 0], jitter: 0, speed: 1 }],
  ['off to one side', { off: [0.06, 0], jitter: 0.012, speed: 1 }],
  ['at half speed', { off: [-0.04, 0.045], jitter: 0.012, speed: 0.5 }],
  ['at double speed', { off: [0, -0.06], jitter: 0.012, speed: 2 }],
];

function settle(cup: Cup) {
  for (let i = 0; i < 40 && cup.settle(0.1); i++);
  const data = new Uint8ClampedArray(CUP_PX * CUP_PX * 4);
  cup.paint(data);
  return data;
}

interface Picture {
  plain: Uint8ClampedArray;
  withInk?: Uint8ClampedArray;
  ink?: number;
}
const made = new Map<string, Picture>();

/** A demonstration's gestures, as an unsteady hand might make them. */
function played(order: Order, hand: Hand) {
  const key = `${order} ${JSON.stringify(hand)}`;
  if (!made.has(key)) made.set(key, play(order, hand));
  return made.get(key)!;
}

function play(order: Order, hand: Hand, omitCocoa?: number): Picture {
  const cup = createCup();
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  let shake: Point = [0, 0];
  const held = ([x, y]: Point): Point => {
    shake = [(shake[0] + random() * 2 * hand.jitter) / 2, (shake[1] + random() * 2 * hand.jitter) / 2];
    return [x + hand.off[0] + shake[0], y + hand.off[1] + shake[1]];
  };
  let cocoa = 0;
  for (const m of DEMOS[order]) {
    if (m.kind === 'cocoa' && ++cocoa === omitCocoa) continue;
    if (m.kind === 'aim') {
      cup.settle(m.secs / hand.speed);
      continue;
    }
    const path = m.kind !== 'cut' ? m.path : (u: number): Point => [m.from[0] + (m.to[0] - m.from[0]) * u, m.from[1] + (m.to[1] - m.from[1]) * u];
    const secs = m.secs / hand.speed;
    const n = Math.max(1, Math.round(secs * HZ));
    let last = held(path(0));
    if (m.kind === 'pour' && m.press) cup.press(...last);
    for (let i = 1; i <= n; i++) {
      const p = held(path(i / n));
      if (m.kind === 'pour') cup.pourTo(p[0], p[1], secs / n);
      else if (m.kind === 'cocoa') cup.inkTo(...last, ...p, m.radius, m.radius, 0.95);
      else cup.cutTo(last[0], last[1], p[0], p[1], secs / n);
      last = p;
    }
  }
  const withInk = settle(cup);
  const ink = cup.inkShare();
  if (!ink) return { plain: withInk };
  const plain = new Uint8ClampedArray(withInk.length);
  cup.paint(plain, false);
  return { plain, withInk, ink };
}

function poured(path: (u: number) => Point, secs: number, cup = createCup()) {
  cup.press(...path(0));
  const n = Math.round(secs * HZ);
  for (let i = 1; i <= n; i++) cup.pourTo(...path(i / n), secs / n);
  return cup;
}

const at = (x: number, y: number) => (): Point => [x, y];
const judge = (data: Uint8ClampedArray | Picture, order: Order) =>
  data instanceof Uint8ClampedArray ? score(data, CUP_PX, order) : score(data.plain, CUP_PX, order, data.ink, data.withInk);

describe('scoring', () => {
  describe.each(['heart', 'tulip', 'rosetta', 'bear', 'flower'] as const)('a %s', (design) => {
    it.each(HANDS)('gets three stars poured %s', (_, hand) => {
      expect(judge(played(design, hand), design)).toMatchObject({ stars: 3, kind: 'nailed' });
    });

    it('is named when something else was ordered', () => {
      const picture = played(design, HANDS[0][1]);
      for (const order of (['heart', 'tulip', 'rosetta', 'bear', 'flower'] as const).filter((o) => o !== design)) {
        expect(judge(picture, order)).toMatchObject({ stars: 2, kind: 'other', quip: `Ordered a ${order}, got a ${design}. Still drinking it.` });
      }
    });
  });

  it('looks for an actual bloom in the middle of the petals', () => {
    const cup = createCup();
    for (const m of DEMOS.flower.slice(0, -1)) {
      if (m.kind === 'aim') cup.settle(m.secs);
      else if (m.kind === 'pour') poured(m.path, m.secs, cup);
    }
    expect(judge(settle(cup), 'flower')).toMatchObject({ stars: 2, kind: 'close', quip: expect.stringContaining('middle') });
  });

  it('sees the bear from cocoa marks, not the amount of ink', () => {
    const picture = played('bear', HANDS[0][1]);
    expect(judge({ ...picture, withInk: picture.plain }, 'bear')).toMatchObject({ stars: 2, kind: 'close', quip: expect.stringContaining('ear') });
    expect(judge({ ...picture, withInk: undefined }, 'bear').stars).toBe(2);
  });

  it.each([[1, 'ear'], [4, 'eyes'], [5, 'muzzle'], [6, 'nose'], [7, 'smile']] as const)('notices missing cocoa stroke %i', (stroke, hint) => {
    const picture = play('bear', HANDS[0][1], stroke);
    expect(judge(picture, 'bear')).toMatchObject({ stars: 2, kind: 'close', quip: expect.stringContaining(hint) });
  });

  it('rejects a cocoa stripe drawn straight across both eyes', () => {
    const picture = played('bear', HANDS[0][1]);
    const withInk = picture.withInk!.slice();
    const middle = CUP_PX / 2;
    for (let row = middle - 3; row <= middle; row++) {
      const start = 4 * (row * CUP_PX + middle - 40);
      withInk.fill(32, start, start + 80 * 4);
    }
    expect(judge({ ...picture, withInk }, 'bear').quip).toContain('eyes');
  });

  it('asks for a cut when a pool was ordered as a heart', () => {
    const verdict = judge(settle(poured(at(0.5, 0.47), 1.6)), 'heart');
    expect(verdict).toMatchObject({ stars: 2, kind: 'close' });
    expect(verdict.quip).toContain('cut');
  });

  it('asks for the cut on an uncut rosetta', () => {
    const verdict = judge(settle(poured(zigzag, 3)), 'rosetta');
    expect(verdict).toMatchObject({ stars: 2, kind: 'close' });
    expect(verdict.quip).toContain('cut');
  });

  it('knows bare coffee, a splash and a glass of milk', () => {
    expect(judge(settle(createCup()), 'heart')).toMatchObject({ stars: 1, kind: 'empty' });
    expect(judge(settle(poured(at(0.5, 0.5), 0.1)), 'tulip')).toMatchObject({ stars: 1, kind: 'barely' });
    const white = new Uint8ClampedArray(CUP_PX * CUP_PX * 4).fill(246);
    expect(judge(white, 'free')).toMatchObject({ stars: 1, kind: 'flood' });
  });

  it('judges a free pour on its balance and detail', () => {
    expect(judge(played('rosetta', HANDS[0][1]), 'free').stars).toBe(3);
    expect(judge(settle(poured(at(0.5, 0.5), 1.5)), 'free').stars).toBe(2);
  });

  it('keeps every hint short', () => {
    const picture = settle(poured(at(0.5, 0.47), 1.6));
    for (const order of ['heart', 'tulip', 'rosetta', 'bear', 'flower', 'free'] as const) {
      const { quip } = judge(picture, order);
      expect(quip.split(' ').length).toBeLessThan(12);
    }
  });
});

describe('a drawing', () => {
  const blank = new Uint8ClampedArray(64 * 64 * 4);
  it('gets a free pour three stars and a remark', () => {
    expect(score(blank, 64, 'free', 0.01)).toMatchObject({ stars: 3, quip: 'You drew on it. Now nobody can drink it.' });
    expect(score(blank, 64, 'heart', 0.01).kind).toBe('empty');
    expect(score(blank, 64, 'free', 0.001).kind).toBe('empty');
  });
});

it('coaches opposite corrections for opposite sides of the cup', () => {
  for (const [x,direction] of [[.27,'right'],[.73,'left']] as const) {
    const verdict = judge(settle(poured(at(x,.48),1.4)), 'free');
    expect(verdict.feedback).toContain(direction);
    expect(verdict.stars).toBeLessThan(3);
  }
});

it('does not mistake scattered bright flecks for deliberate line work', () => {
  const size = 128;
  const data = new Uint8ClampedArray(size*size*4);
  for (let y=0; y<size; y+=3) for (let x=0; x<size; x+=3) {
    const i = 4*(y*size+x);
    data.fill(255,i,i+4);
  }
  expect(score(data,size,'free').stars).toBe(1);
});
