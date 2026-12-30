import { describe, expect, it } from 'vitest';
import { zigzag, ZIGZAG_SECONDS } from './guides';
import { createCup, CUP_PX, type Cup } from './milk';

/** A pour held on one spot, as the page sends it: sixty calls a second. */
function hold(cup: Cup, x: number, y: number, seconds: number) {
  cup.press(x, y);
  for (let i = 0; i < Math.round(seconds * 60); i++) cup.pourTo(x, y, 1 / 60);
}

function cut(cup: Cup, x: number, from: number, to: number, pieces: number) {
  cup.settle(0.6);
  for (let i = 0; i < pieces; i++) {
    cup.cutTo(x, from + ((to - from) * i) / pieces, x, from + ((to - from) * (i + 1)) / pieces, 0);
  }
}

function heart() {
  const cup = createCup();
  hold(cup, 0.5, 0.47, 1.6);
  cut(cup, 0.5, 0.2, 0.8, 30);
  return cup;
}

function picture(cup: Cup) {
  const out = new Uint8ClampedArray(CUP_PX * CUP_PX * 4);
  cup.paint(out);
  return out;
}

/** Byte for byte. Much quicker than comparing the arrays as objects. */
const same = (a: Uint8ClampedArray, b: Uint8ClampedArray) => a.length === b.length && a.every((value, i) => value === b[i]);

/** The milk in a cup, sampled on an even lattice. */
function milk(cup: Cup, side = 96) {
  const values = new Float64Array(side * side);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) values[y * side + x] = cup.foamAt((x + 0.5) / side, (y + 0.5) / side);
  }
  return values;
}

/** Mean difference between two lattices, as a share of the milk in them. */
function apart(a: Float64Array, b: Float64Array) {
  let difference = 0;
  let amount = 0;
  a.forEach((value, i) => {
    difference += Math.abs(value - b[i]);
    amount += (value + b[i]) / 2;
  });
  return difference / amount;
}

/** Where the milk starts and ends going down a column. */
function span(cup: Cup, x: number) {
  let top = -1;
  let bottom = -1;
  for (let y = 0; y < 1; y += 1 / CUP_PX) {
    if (cup.foamAt(x, y) > 0.5) {
      if (top < 0) top = y;
      bottom = y;
    }
  }
  return { top, bottom };
}

function width(cup: Cup, y: number) {
  let cells = 0;
  for (let x = 0; x < 1; x += 1 / CUP_PX) if (cup.foamAt(x, y) > 0.5) cells++;
  return cells / CUP_PX;
}

describe('milk', () => {
  it('gives the same cup for the same pour', () => {
    expect(same(picture(heart()), picture(heart()))).toBe(true);
  });

  it('leaves a small dot for a tap', () => {
    const cup = createCup();
    hold(cup, 0.5, 0.5, 0.1);
    expect(cup.coverage()).toBeGreaterThan(0.005);
    expect(cup.coverage()).toBeLessThan(0.03);
  });

  it('grows while held, and stays inside the wall', () => {
    const cup = createCup();
    cup.press(0.5, 0.5);
    let last = 0;
    for (let second = 0; second < 3; second++) {
      cup.pourTo(0.5, 0.5, second ? 2 : 1);
      expect(cup.coverage()).toBeGreaterThan(last);
      last = cup.coverage();
    }
    expect(last).toBeGreaterThan(0.35);
    expect(last).toBeLessThan(0.85);
    for (let turn = 0; turn < 90; turn++) {
      const angle = (turn / 90) * Math.PI * 2;
      expect(cup.foamAt(0.5 + Math.cos(angle) * 0.49, 0.5 + Math.sin(angle) * 0.49)).toBeLessThan(0.1);
    }
  });

  it('cuts a heart with a cleft, a point and two like halves', () => {
    const cup = heart();
    const middle = span(cup, 0.5);
    const lobe = span(cup, 0.43);
    expect(middle.top - lobe.top).toBeGreaterThan(0.04);
    expect(middle.bottom).toBeGreaterThan(lobe.bottom + 0.03);
    expect(width(cup, middle.bottom - 0.03)).toBeLessThan(width(cup, 0.45) * 0.3);

    const values = milk(cup);
    const mirrored = values.map((_, i) => values[i - (i % 96) + 95 - (i % 96)]);
    expect(apart(values, mirrored)).toBeLessThan(0.04);
  });

  it('keeps three presses apart down the middle', () => {
    const cup = createCup();
    for (const [y, seconds] of [[0.64, 0.8], [0.5, 0.6], [0.37, 0.45]]) {
      hold(cup, 0.5, y, seconds);
      cup.settle(0.4);
    }
    const out = picture(cup);
    // Down the middle: stretches of ivory with something darker between.
    let tiers = 0;
    let run = 0;
    for (let y = 0; y < CUP_PX; y++) {
      const i = (y * CUP_PX + CUP_PX / 2) * 4;
      run = out[i + 2] > 190 ? run + 1 : 0;
      if (run === 8) tiers++;
    }
    expect(tiers).toBe(3);
  });

  it('draws the same stroke however often the hand reports', () => {
    const coarse = createCup();
    const fine = createCup();
    for (const [cup, pieces] of [[coarse, 5], [fine, 60]] as const) {
      hold(cup, 0.5, 0.47, 1);
      cut(cup, 0.5, 0.2, 0.8, pieces);
    }
    expect(apart(milk(coarse), milk(fine))).toBeLessThan(0.03);

    const slow = createCup();
    const quick = createCup();
    for (const [cup, calls] of [[slow, 15], [quick, 60]] as const) {
      cup.press(0.3, 0.5);
      for (let i = 1; i <= calls; i++) cup.pourTo(0.3 + (0.4 * i) / calls, 0.5, 1 / calls);
    }
    expect(apart(milk(slow), milk(quick))).toBeLessThan(0.03);
  });

  it('goes back to a snapshot, and carries on the same way', () => {
    const cup = createCup();
    hold(cup, 0.5, 0.6, 0.5);
    const saved = cup.snapshot();
    const before = picture(cup);
    hold(cup, 0.45, 0.4, 0.5);
    const after = picture(cup);
    cup.restore(saved);
    expect(same(picture(cup), before)).toBe(true);
    hold(cup, 0.45, 0.4, 0.5);
    expect(same(picture(cup), after)).toBe(true);
    cup.reset();
    expect(cup.coverage()).toBe(0);
    expect(same(picture(cup), picture(createCup()))).toBe(true);
  });

  it('looks the same painted a bit at a time as all at once', () => {
    const cup = createCup();
    const kept = new Uint8ClampedArray(CUP_PX * CUP_PX * 4);
    const check = () => {
      cup.paint(kept);
      const whole = picture(cup);
      let off = 0;
      for (let i = 0; i < kept.length; i++) if (Math.abs(kept[i] - whole[i]) > 16) off++;
      expect(off / kept.length).toBeLessThan(0.01);
    };
    cup.press(0.5, 0.68);
    for (let i = 1; i <= 120; i++) {
      cup.pourTo(0.5 + Math.sin(i / 7) * 0.12, 0.68 - i / 400, 1 / 60);
      cup.paint(kept);
    }
    check();
    for (let i = 0; i < 30; i++) {
      cup.cutTo(0.5, 0.2 + i / 50, 0.5, 0.22 + i / 50, 0);
      cup.paint(kept);
    }
    check();
    cup.reset();
    check();
  });

  it('leaves no ring when a wiggle stops just after turning', () => {
    const cup = createCup();
    const path = (u: number) => 0.5 + Math.sin(u * 8 * Math.PI) * 0.17 * (1 - u * 0.72);
    cup.press(0.5, 0.68);
    for (let i = 1; i <= 108; i++) {
      const u = (0.6 * i) / 108;
      cup.pourTo(path(u), 0.68 - u * 0.38, 1 / 60);
    }
    // The dot of the newest layer under the spout, which would show as a ring.
    const { hand, fields } = cup.snapshot() as unknown as { hand: number[]; fields: Float32Array[] };
    const [x, y, , , layer] = hand;
    const under = () => {
      const now = (cup.snapshot() as unknown as { fields: Float32Array[] }).fields[layer];
      return now[Math.round(y * CUP_PX) * CUP_PX + Math.round(x * CUP_PX)];
    };
    expect(fields[layer][Math.round(y * CUP_PX) * CUP_PX + Math.round(x * CUP_PX)]).toBeGreaterThan(0.5);
    cup.settle(0);
    expect(under()).toBe(0);
  });

  it('comes to rest once the hand is off', () => {
    const cup = createCup();
    hold(cup, 0.5, 0.5, 1);
    expect(cup.settle(0.1)).toBe(true);
    expect(cup.settle(1.5)).toBe(false);
  });

  it('survives a long scribble', () => {
    const cup = createCup();
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let x = 0.5;
    let y = 0.5;
    for (let i = 0; i < 90; i++) {
      const nx = Math.min(1.2, Math.max(-0.2, x + random() * 0.8 - 0.4));
      const ny = Math.min(1.2, Math.max(-0.2, y + random() * 0.8 - 0.4));
      if (i % 20 === 0) cup.press(x, y);
      if (i % 3 === 0) cup.cutTo(x, y, nx, ny, 0.02);
      else if (i % 5 === 0) cup.etchTo(x, y, nx, ny);
      else cup.pourTo(nx, ny, 0.05);
      x = nx;
      y = ny;
    }
    const values = milk(cup);
    expect(values.every((value) => value >= 0 && value <= 1)).toBe(true);
    const state = cup.snapshot() as unknown as { fields: Float32Array[] };
    for (const field of state.fields) expect(field.every(Number.isFinite)).toBe(true);
    expect(cup.coverage()).toBeLessThan(0.95);
  });
});

/** A pool of foam in the middle, at rest. */
function pool() {
  const cup = createCup();
  hold(cup, 0.5, 0.5, 2);
  while (cup.settle(0.25));
  return cup;
}

/** Where the drawing is dark, in cup widths: the middle of it and how much. */
function drawing(cup: Cup) {
  const { tiles, values } = cup.inkSnapshot();
  const across = CUP_PX / 8;
  let n = 0;
  let x = 0;
  let y = 0;
  let peak = 0;
  tiles.forEach((tile, t) => {
    for (let i = 0; i < 64; i++) {
      const value = values[t * 64 + i];
      peak = Math.max(peak, value);
      if (value <= 0.4) continue;
      n++;
      x += ((tile % across) * 8 + (i % 8)) / CUP_PX;
      y += (Math.floor(tile / across) * 8 + Math.floor(i / 8)) / CUP_PX;
    }
  });
  return { n, x: x / n, y: y / n, peak };
}

describe('toothpick crema', () => {
  it('sticks to foam and not to crema', () => {
    const cup = pool();
    cup.inkTo(0.04, 0.5, 0.1, 0.5, 0.005, 0.005, 1);
    expect(cup.inkShare()).toBe(0);
    cup.inkTo(0.45, 0.5, 0.55, 0.5, 0.005, 0.005, 1);
    expect(cup.inkShare()).toBeGreaterThan(0.0005);
  });

  it('rides a cut, and is still a dark line afterwards', () => {
    const cup = pool();
    cup.inkTo(0.42, 0.45, 0.58, 0.45, 0.0045, 0.0045, 1);
    const before = drawing(cup);
    for (let i = 0; i < 30; i++) cup.cutTo(0.5, 0.2 + i / 50, 0.5, 0.22 + i / 50, 0);
    while (cup.settle(0.25));
    const after = drawing(cup);
    expect(after.y).toBeGreaterThan(before.y + 0.01);
    expect(after.n).toBeGreaterThan(before.n * 0.4);
    expect(after.peak).toBeGreaterThan(0.8);
  });

  it('is covered by fresh milk', () => {
    const cup = pool();
    cup.inkTo(0.5, 0.5, 0.5, 0.5, 0.01, 0.01, 1);
    hold(cup, 0.5, 0.5, 0.3);
    expect(cup.inkShare()).toBe(0);
  });

  it('goes back on its own, leaving the milk, and in snapshots and reset', () => {
    const cup = pool();
    const clean = picture(cup);
    const none = cup.inkSnapshot();
    cup.inkTo(0.4, 0.5, 0.6, 0.5, 0.0045, 0.0045, 1);
    const drawn = picture(cup);
    const whole = cup.snapshot();
    expect(same(drawn, clean)).toBe(false);

    const bare = new Uint8ClampedArray(clean.length);
    cup.paint(bare, false);
    expect(same(bare, clean)).toBe(true);

    const kept = new Uint8ClampedArray(clean.length);
    cup.paint(kept);
    cup.inkRestore(none);
    cup.paint(kept);
    expect(same(kept, clean)).toBe(true);
    cup.restore(whole);
    expect(same(picture(cup), drawn)).toBe(true);
    cup.reset();
    expect(cup.inkShare()).toBe(0);
  });
});

describe('pitcher controls', () => {
  it('entrains crema beneath a raised jet with return flow outside, while a low pour spreads', () => {
    const radial = (height: number) => {
      const cup = createCup();
      cup.setPitcher(0.6, height);
      hold(cup, 0.5, 0.5, 0.28);
      const { coarse, cu } = cup.surface();
      const center = (coarse / 2 - 1) * coarse + coarse / 2;
      return (offset: number) => (cu[center + offset] - cu[center - 1 - offset]) / 2;
    };
    const high = radial(1);
    expect(high(2)).toBeLessThan(-0.02);
    expect(high(9)).toBeGreaterThan(0.01);
    expect(radial(0.1)(2)).toBeGreaterThan(0.1);
  });

  it('keeps the lesson calibration and varies surface area with the flow', () => {
    const cup = createCup();
    const pour = (flow: number) => {
      cup.reset();
      cup.setPitcher(flow, 0.1);
      hold(cup, 0.5, 0.5, 0.75);
      return cup.coverage();
    };
    hold(cup, 0.5, 0.5, 0.75);
    const original = picture(cup);
    const standard = pour(0.6);
    expect(same(original, picture(cup))).toBe(true);
    expect(pour(0.25)).toBeLessThan(standard * 0.6);
    expect(pour(1)).toBeGreaterThan(standard * 1.35);
  });

  it('mixes a high stream below the surface and restores its colour after a low pour', () => {
    const cup = createCup();
    const middle = (CUP_PX / 2 * CUP_PX + CUP_PX / 2) * 4;
    const before = picture(cup);
    cup.setPitcher(0.6, 1);
    hold(cup, 0.5, 0.5, 0.8);
    const mixed = picture(cup);
    expect(mixed[middle + 1]).toBeGreaterThan(before[middle + 1] + 15);
    expect(cup.coverage()).toBe(0);

    const saved = cup.snapshot();
    cup.setPitcher(0.6, 0.1);
    cup.pourTo(0.5, 0.5, 0.5);
    expect(cup.coverage()).toBeGreaterThan(0.04);
    const lowered = picture(cup);
    cup.restore(saved);
    expect(same(mixed, picture(cup))).toBe(true);
    cup.pourTo(0.5, 0.5, 0.5);
    expect(same(lowered, picture(cup))).toBe(true);
  });

  it('preserves finite flow through changing pressure and height near the rim', () => {
    const cup = createCup();
    cup.press(0.5, 0.05);
    for (let i = 0; i < 45; i++) {
      cup.setPitcher(i % 3 === 0 ? 1 : 0.1, i / 45);
      cup.pourTo(0.5 + Math.sin(i * 0.3) * 0.17, 0.05, 1 / 60);
    }
    cup.settle(0.25);
    for (const field of cup.snapshot().fields) expect(field.every(Number.isFinite)).toBe(true);
  });
});

describe('moving surface', () => {
  it('resumes a wake exactly when undo returns to a moving pour', () => {
    const cup = createCup();
    cup.setPitcher(0.9, 0.8);
    cup.press(0.42, 0.45);
    cup.pourTo(0.62, 0.54, 0.24);
    const saved = cup.snapshot();
    const impact = picture(cup);
    expect(cup.settle(0.1)).toBe(true);
    const wake = picture(cup);
    expect(same(wake, impact)).toBe(false);
    cup.reset();
    cup.restore(saved);
    expect(same(impact, picture(cup))).toBe(true);
    cup.settle(0.1);
    expect(same(wake, picture(cup))).toBe(true);
  });

  it('leaves the same settled reflections in cached and freshly painted cups', () => {
    const cup = createCup();
    cup.setPitcher(1, 0.95);
    cup.press(0.5, 0.5);
    const cached = picture(cup);
    for (let i = 0; i < 24; i++) {
      cup.pourTo(0.5 + 0.15 * Math.sin(i / 6), 0.5, 1 / 60);
      cup.paint(cached);
    }
    for (let i = 0; i < 100 && cup.flowing(); i++) {
      cup.settle(1 / 60);
      cup.paint(cached);
    }
    expect(cup.flowing()).toBe(false);
    expect(same(cached, picture(cup))).toBe(true);
    expect(cup.coverage()).toBe(0);
  });
});

describe('smooth meniscus, swirl, dimple and surface bridge', () => {
  it('keeps a monotonic radial luminance profile with no periodic ripple oscillations in a heart pool', () => {
    const cup = createCup();
    hold(cup, 0.5, 0.5, 1.4);
    const checkRadial = (img: Uint8ClampedArray) => {
      const cy = CUP_PX >> 1;
      const cx = CUP_PX >> 1;
      const lums: number[] = [];
      for (let x = cx; x < CUP_PX; x++) {
        if (cup.foamAt((x + 0.5) / CUP_PX, 0.5) < 0.6) break;
        const o = (cy * CUP_PX + x) * 4;
        lums.push(0.3 * img[o] + 0.59 * img[o + 1] + 0.11 * img[o + 2]);
      }
      expect(lums.length).toBeGreaterThan(40);
      let maxOscillation = 0;
      for (let i = 1; i < lums.length - 1; i++) {
        const d1 = lums[i] - lums[i - 1];
        const d2 = lums[i + 1] - lums[i];
        if (d1 * d2 < 0) maxOscillation = Math.max(maxOscillation, Math.min(Math.abs(d1), Math.abs(d2)));
      }
      expect(maxOscillation).toBeLessThanOrEqual(2);
      expect(lums[0]).toBeGreaterThanOrEqual(lums[lums.length - 1]);
    };
    checkRadial(picture(cup));
    while (cup.settle(0.25));
    checkRadial(picture(cup));
  });

  it('induces tangential flow on swirl(), settles cleanly and reproduces across snapshot/restore', () => {
    const cup = createCup();
    hold(cup, 0.5, 0.38, 0.6);
    while (cup.settle(0.25));
    expect(cup.flowing()).toBe(false);

    cup.swirl(1);
    expect(cup.flowing()).toBe(true);
    const surf = cup.surface();
    let maxTangential = 0;
    for (let j = 0; j < surf.coarse; j++) {
      for (let i = 0; i < surf.coarse; i++) {
        maxTangential = Math.max(maxTangential, Math.hypot(surf.cu[j * surf.coarse + i], surf.cv[j * surf.coarse + i]));
      }
    }
    expect(maxTangential).toBeGreaterThan(0.1);

    const saved = cup.snapshot();
    while (cup.settle(0.25));
    expect(cup.flowing()).toBe(false);
    const settled = picture(cup);

    cup.restore(saved);
    expect(cup.flowing()).toBe(true);
    while (cup.settle(0.25));
    expect(same(picture(cup), settled)).toBe(true);
  });

  it('exposes valid zero-copy typed arrays via surface() and increments version on mutations', () => {
    const cup = createCup();
    const s0 = cup.surface();
    expect(s0.size).toBe(CUP_PX);
    expect(s0.coarse).toBe(96);
    expect(s0.a).toBeInstanceOf(Float32Array);
    expect(s0.a.length).toBe(CUP_PX * CUP_PX);
    expect(s0.b.length).toBe(CUP_PX * CUP_PX);
    expect(s0.c.length).toBe(CUP_PX * CUP_PX);
    expect(s0.ink.length).toBe(CUP_PX * CUP_PX);
    expect(s0.ox.length).toBe(96 * 96);
    expect(s0.oy.length).toBe(96 * 96);
    expect(s0.blend.length).toBe(96 * 96);
    expect(s0.veil.length).toBe(96 * 96);
    expect(s0.fold).toBeInstanceOf(Float32Array);
    expect(s0.fold.length).toBe(96 * 96);
    expect(s0.wave.length).toBe(96 * 96);
    expect(s0.cu.length).toBe(96 * 96);
    expect(s0.cv.length).toBe(96 * 96);

    let prev = s0.version;
    cup.press(0.5, 0.5);
    expect(cup.surface().version).toBeGreaterThan(prev);
    prev = cup.surface().version;

    cup.pourTo(0.5, 0.5, 0.05);
    expect(cup.surface().version).toBeGreaterThan(prev);
    prev = cup.surface().version;

    cup.etchTo(0.45, 0.5, 0.55, 0.5);
    expect(cup.surface().version).toBeGreaterThan(prev);
    prev = cup.surface().version;

    cup.inkTo(0.48, 0.5, 0.52, 0.5, 0.01, 0.01, 1);
    expect(cup.surface().version).toBeGreaterThan(prev);
    prev = cup.surface().version;

    const snap = cup.snapshot();
    cup.dimple(0.5, 0.5, 1);
    expect(cup.surface().version).toBeGreaterThan(prev);
    prev = cup.surface().version;

    cup.swirl(-1);
    expect(cup.surface().version).toBeGreaterThan(prev);
    prev = cup.surface().version;

    cup.restore(snap);
    expect(cup.surface().version).toBeGreaterThan(prev);
    prev = cup.surface().version;

    cup.reset();
    expect(cup.surface().version).toBeGreaterThan(prev);
  });

  it('perturbs wave on dimple() and settles cleanly back to 0', () => {
    const cup = createCup();
    cup.dimple(0.5, 0.5, 1);
    expect(cup.flowing()).toBe(true);
    let minWave = 0;
    for (const v of cup.surface().wave) if (v < minWave) minWave = v;
    expect(minWave).toBeLessThan(-0.02);

    while (cup.settle(0.1));
    expect(cup.flowing()).toBe(false);
    let maxWave = 0;
    for (const v of cup.surface().wave) maxWave = Math.max(maxWave, Math.abs(v));
    expect(maxWave).toBe(0);
  });
});

describe('crema entrainment (fold)', () => {
  it('avoids concentric ring stripes or closed spout rings during a stationary wiggle', () => {
    const cup = createCup();
    cup.press(0.5, 0.42);
    for (let i = 1; i <= 96; i++) {
      const x = 0.5 + Math.sin((i / 96) * 8 * Math.PI) * 0.12;
      cup.pourTo(x, 0.42, 1 / 60);
    }
    for (let i = 0; i < 18; i++) cup.pourTo(0.5, 0.42, 1 / 60);
    while (cup.settle(0.1));

    expect(cup.coverage()).toBeGreaterThan(0.12);

    const img = picture(cup);
    const rowY = Math.round(0.42 * CUP_PX);
    let xMin = CUP_PX;
    let xMax = -1;
    for (let x = 0; x < CUP_PX; x++) {
      if (cup.foamAt((x + 0.5) / CUP_PX, 0.42) > 0.5) {
        if (x < xMin) xMin = x;
        if (x > xMax) xMax = x;
      }
    }
    const colX = Math.round(0.5 * CUP_PX);
    let yMin = CUP_PX;
    let yMax = -1;
    for (let y = 0; y < CUP_PX; y++) {
      if (cup.foamAt(0.5, (y + 0.5) / CUP_PX) > 0.5) {
        if (y < yMin) yMin = y;
        if (y > yMax) yMax = y;
      }
    }

    const lumAt = (x: number, y: number) => {
      const o = (y * CUP_PX + x) * 4;
      return 0.3 * img[o] + 0.59 * img[o + 1] + 0.11 * img[o + 2];
    };

    let hDips = 0;
    let inDip = false;
    const hStart = Math.round(xMin + (xMax - xMin) * 0.15);
    const hEnd = Math.round(xMax - (xMax - xMin) * 0.15);
    for (let x = hStart; x <= hEnd; x++) {
      const dark = lumAt(x, rowY) <= 190;
      if (dark && !inDip) hDips++;
      inDip = dark;
    }

    let vDips = 0;
    inDip = false;
    const vStart = Math.round(yMin + (yMax - yMin) * 0.15);
    const vEnd = Math.round(yMax - (yMax - yMin) * 0.15);
    for (let y = vStart; y <= vEnd; y++) {
      const dark = lumAt(colX, y) <= 190;
      if (dark && !inDip) vDips++;
      inDip = dark;
    }

    expect(hDips).toBeLessThanOrEqual(1);
    expect(vDips).toBeLessThanOrEqual(1);
  });

  it('avoids concentric ring stripes during a sloppy wandering wiggle', () => {
    const cup = createCup();
    cup.press(0.5, 0.46);
    const steps = Math.round(2.4 * 60);
    for (let i = 1; i <= steps; i++) {
      const u = i / steps;
      const x = 0.5 + Math.sin(u * 8 * Math.PI) * 0.13;
      const y = 0.46 - 0.05 * u + 0.025 * Math.sin(u * 2 * Math.PI);
      cup.pourTo(x, y, 1 / 60);
    }
    cup.settle(0.5);
    while (cup.settle(0.25));

    expect(cup.coverage()).toBeGreaterThan(0.15);

    const img = picture(cup);
    const rowY = Math.round(0.45 * CUP_PX);
    let xMin = CUP_PX;
    let xMax = -1;
    for (let x = 0; x < CUP_PX; x++) {
      if (cup.foamAt((x + 0.5) / CUP_PX, 0.45) > 0.5) {
        if (x < xMin) xMin = x;
        if (x > xMax) xMax = x;
      }
    }
    const colX = Math.round(0.5 * CUP_PX);
    let yMin = CUP_PX;
    let yMax = -1;
    for (let y = 0; y < CUP_PX; y++) {
      if (cup.foamAt(0.5, (y + 0.5) / CUP_PX) > 0.5) {
        if (y < yMin) yMin = y;
        if (y > yMax) yMax = y;
      }
    }

    const lumAt = (x: number, y: number) => {
      const o = (y * CUP_PX + x) * 4;
      return 0.3 * img[o] + 0.59 * img[o + 1] + 0.11 * img[o + 2];
    };

    let hDips = 0;
    let inDip = false;
    const hStart = Math.round(xMin + (xMax - xMin) * 0.15);
    const hEnd = Math.round(xMax - (xMax - xMin) * 0.15);
    for (let x = hStart; x <= hEnd; x++) {
      const dark = lumAt(x, rowY) <= 190;
      if (dark && !inDip) hDips++;
      inDip = dark;
    }

    let vDips = 0;
    inDip = false;
    const vStart = Math.round(yMin + (yMax - yMin) * 0.15);
    const vEnd = Math.round(yMax - (yMax - yMin) * 0.15);
    for (let y = vStart; y <= vEnd; y++) {
      const dark = lumAt(colX, y) <= 190;
      if (dark && !inDip) vDips++;
      inDip = dark;
    }

    expect(hDips).toBeLessThanOrEqual(1);
    expect(vDips).toBeLessThanOrEqual(1);
  });

  it('tracks fold in surface(), stays 0 on heart, rises on tulip/rosetta, and round-trips snapshots', () => {
    const maxFold = (cup: Cup) => {
      let m = 0;
      for (const v of cup.surface().fold) if (v > m) m = v;
      return m;
    };

    // Steady heart keeps fold at 0.
    const heartCup = createCup();
    expect(heartCup.surface().fold).toBeInstanceOf(Float32Array);
    expect(heartCup.surface().fold.length).toBe(96 * 96);
    hold(heartCup, 0.5, 0.47, 1.6);
    expect(maxFold(heartCup)).toBe(0);

    // Tulip 3-press raises fold (> 0.2).
    const tulipCup = createCup();
    for (const [y, seconds] of [[0.64, 0.8], [0.5, 0.6], [0.37, 0.45]]) {
      hold(tulipCup, 0.5, y, seconds);
      tulipCup.settle(0.4);
    }
    expect(maxFold(tulipCup)).toBeGreaterThan(0.2);

    // Rosetta zigzag raises fold (> 0.2) and round-trips through snapshot/restore.
    const rosettaCup = createCup();
    rosettaCup.press(...zigzag(0));
    const steps = Math.round(ZIGZAG_SECONDS * 60);
    for (let i = 1; i <= steps; i++) rosettaCup.pourTo(...zigzag(i / steps), 1 / 60);
    expect(maxFold(rosettaCup)).toBeGreaterThan(0.2);

    const saved = rosettaCup.snapshot();
    const expectedFold = rosettaCup.surface().fold.slice();
    const expectedPic = picture(rosettaCup);

    rosettaCup.reset();
    expect(maxFold(rosettaCup)).toBe(0);

    rosettaCup.restore(saved);
    expect(rosettaCup.surface().fold).toEqual(expectedFold);
    expect(same(picture(rosettaCup), expectedPic)).toBe(true);
  });

  it('ignores non-positive and non-finite pourTo durations without corrupting state', () => {
    const cup = createCup();
    cup.press(0.5, 0.5);
    cup.pourTo(0.5, 0.5, 0.01);
    cup.pourTo(0.5, 0.5, 0.01);
    const before = cup.snapshot();
    const beforeCov = cup.coverage();

    cup.pourTo(0.8, 0.8, 0);
    cup.pourTo(0.2, 0.2, -0.5);
    cup.pourTo(0.7, 0.3, NaN);
    cup.pourTo(0.4, 0.6, Infinity);

    const after = cup.snapshot();
    expect(cup.coverage()).toBe(beforeCov);
    expect(after.hand).toEqual(before.hand);
    expect(after.hand.every(Number.isFinite)).toBe(true);
    for (const field of after.fields) {
      expect(field.every(Number.isFinite)).toBe(true);
    }
  });
});

