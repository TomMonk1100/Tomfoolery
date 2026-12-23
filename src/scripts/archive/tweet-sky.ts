/**
 * Every old tweet as a star. 2008 is on the left and 2018 on the right, so the
 * years with the most to say make their own Milky Way. Pick a calendar day and
 * its tweets light up and join into a constellation, once for each year.
 *
 * The stars that never change are painted once. Only the lit ones, a few that
 * twinkle and the odd shooting star are drawn again on the canvas above.
 */
import { dayAt, dayNumber, DAYS_IN_YEAR, type Day } from './calendar';

interface StarFile {
  minYear: number;
  maxYear: number;
  /** [years since minYear, hour of day, month, day] */
  points: Array<[number, number, number, number]>;
}

interface Star {
  x: number;
  y: number;
  size: number;
  shine: number;
  tint: number;
  year: number;
  /** Which of that date's tweets it is, counting from the first. */
  nth: number;
  day: Day;
}

export interface PickedStar { year: number; nth: number; day: Day; x: number; y: number }

export interface SkyHooks {
  /** The day under your finger changed. `settled` is false while you are still dragging. */
  day(day: Day, settled: boolean): void;
  /** You are pointing at one star, or no longer are. */
  look(star: PickedStar | null): void;
}

export interface TweetSky { show(day: Day): void }

const TINTS = ['255, 246, 226', '208, 222, 255', '255, 214, 150', '188, 204, 255'];
const HAZE: Array<[number, number, number, number]> = [[0, 14, 18, 60], [0.25, 44, 40, 122], [0.5, 92, 56, 150], [0.72, 158, 72, 140], [0.9, 214, 116, 118], [1, 240, 160, 112]];
const GOLD = '255, 214, 120';

/** Two steady random numbers for a star, so the sky looks the same on every visit. */
function roll(i: number, salt: number): number {
  let h = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(salt, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const key = (day: Day) => day.m * 40 + day.d;

function chart(file: StarFile): { stars: Star[]; byDay: Map<number, Star[]>; years: number } {
  const years = file.maxYear - file.minYear + 1;
  const nth = new Map<string, number>();
  const byDay = new Map<number, Star[]>();
  const stars = file.points.map(([when, hour, m, d], i): Star => {
    const year = Math.min(years - 1, Math.floor(when));
    const date = `${year}-${m}-${d}`;
    const n = nth.get(date) ?? 0;
    nth.set(date, n + 1);
    const a = roll(i, 1), b = roll(i, 2), c = roll(i, 3);
    /* Before November 2010 Twitter kept the day and not the time. Those stars
       go anywhere in their night. */
    const height = hour > 0 ? (hour + (a - 0.5) * 0.4) / 24 : a;
    /* A few stray sideways, so a stretch of busy weeks has no hard edge. */
    const x = (year + (dayNumber({ m, d }) - 0.5) / DAYS_IN_YEAR) / years + (b - 0.5) * 0.0018 + (roll(i, 4) * 2 - 1) ** 5 * 0.03;
    const star: Star = {
      x,
      y: Math.min(1, Math.max(0, height)),
      size: c > 0.985 ? 1.7 : c > 0.9 ? 1.15 : 0.55 + c * 0.42,
      shine: c > 0.985 ? 0.8 : c > 0.9 ? 0.55 : 0.16 + c * 0.3,
      tint: Math.floor(b * TINTS.length),
      year: file.minYear + year,
      nth: n,
      day: { m, d },
    };
    const same = byDay.get(key(star.day));
    if (same) same.push(star);
    else byDay.set(key(star.day), [star]);
    return star;
  });
  /* Up through one year and down through the next, like a real constellation. */
  for (const same of byDay.values()) {
    same.sort((p, q) => p.year - q.year || (p.year % 2 ? q.y - p.y : p.y - q.y));
  }
  return { stars, byDay, years };
}

/** A box blur, r across and then `down` down. */
function soften(from: Float32Array, w: number, h: number, r: number, down = r): Float32Array<ArrayBuffer> {
  const pass = (a: Float32Array, n: number, lines: number, step: number, next: number, r: number) => {
    const out = new Float32Array(a.length);
    for (let l = 0; l < lines; l += 1) {
      let sum = 0;
      for (let i = -r; i <= r; i += 1) sum += a[l * next + Math.min(n - 1, Math.max(0, i)) * step];
      for (let i = 0; i < n; i += 1) {
        out[l * next + i * step] = sum / (2 * r + 1);
        sum += a[l * next + Math.min(n - 1, i + r + 1) * step] - a[l * next + Math.max(0, i - r) * step];
      }
    }
    return out;
  };
  return pass(pass(from, w, h, 1, w, r), h, w, w, 1, down);
}

let loaded: Promise<ReturnType<typeof chart>> | undefined;
const loadChart = () => (loaded ??= fetch('/archive/tweet-starfield.json')
  .then((res) => { if (!res.ok) throw new Error(String(res.status)); return res.json() as Promise<StarFile>; })
  .then(chart)
  .catch((error) => { loaded = undefined; throw error; }));

function glow(rgb: string, size = 64): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  r.addColorStop(0, `rgba(${rgb}, 1)`);
  r.addColorStop(0.18, `rgba(${rgb}, 0.55)`);
  r.addColorStop(0.45, `rgba(${rgb}, 0.14)`);
  r.addColorStop(1, `rgba(${rgb}, 0)`);
  g.fillStyle = r;
  g.fillRect(0, 0, size, size);
  return c;
}

export function mountTweetSky(root: HTMLElement, hooks: SkyHooks, signal: AbortSignal): TweetSky {
  const air = root.querySelector<HTMLElement>('[data-tweet-sky]')!;
  const [still, live] = air.querySelectorAll('canvas');
  const mirror = root.querySelector<HTMLCanvasElement>('[data-tweet-mirror]');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const paper = still.getContext('2d')!;
  const ink = live.getContext('2d')!;
  const halo = glow(GOLD);

  let W = 0, H = 0, dpr = 1, top = 0;
  let sky: Awaited<ReturnType<typeof loadChart>> | null = null;
  let day: Day | null = null;
  let lit: Star[] = [];
  let since = 0;
  let quick = false;
  let near: Star | null = null;
  let raf = 0;
  let seen = false;
  let lastFrame = 0;
  let meteor = 0;

  /* The sky is a bowl: the ends of the years sit a little lower. */
  const px = (s: Star) => (0.012 + s.x * 0.976) * W;
  const py = (s: Star) => {
    const bow = (s.x * 2 - 1) ** 2;
    return top + (0.02 + s.y * 0.86 + bow * 0.09) * (H - top);
  };

  function paintStill() {
    const w = Math.max(1, Math.round(W * dpr)), h = Math.max(1, Math.round(H * dpr));
    still.width = live.width = w;
    still.height = live.height = h;
    paper.setTransform(dpr, 0, 0, dpr, 0, 0);
    paper.clearRect(0, 0, W, H);
    if (!sky) return;

    /* How busy each part of the decade was, as a haze of light. */
    const haze = document.createElement('canvas');
    const hw = (haze.width = Math.max(48, Math.round(W / 7)));
    const hh = (haze.height = Math.max(32, Math.round(H / 7)));
    let crowd: Float32Array<ArrayBuffer> = new Float32Array(hw * hh);
    for (const s of sky.stars) crowd[Math.min(hh - 1, Math.floor((py(s) / H) * hh)) * hw + Math.min(hw - 1, Math.floor((px(s) / W) * hw))] += 1;
    for (const r of [5, 3, 4]) crowd = soften(crowd, hw, hh, Math.max(2, Math.round((r * hw) / 200)));
    /* The tweets all but stop one week in 2013. Spread sideways, the light fades out there instead of ending in a line. */
    for (const r of [11, 8]) crowd = soften(crowd, hw, hh, Math.max(2, Math.round((r * hw) / 200)), 1);
    const most = [...crowd].sort((p, q) => p - q)[Math.floor(crowd.length * 0.985)] || 1;
    const g = haze.getContext('2d')!;
    const im = g.createImageData(hw, hh);
    for (let i = 0; i < crowd.length; i += 1) {
      const v = Math.min(1, crowd[i] / most) ** 0.85;
      let k = 1;
      while (k < HAZE.length - 1 && HAZE[k][0] < v) k += 1;
      const [from, to] = [HAZE[k - 1], HAZE[k]];
      const t = (v - from[0]) / (to[0] - from[0]);
      for (let c = 0; c < 3; c += 1) im.data[i * 4 + c] = from[c + 1] + (to[c + 1] - from[c + 1]) * t;
      im.data[i * 4 + 3] = 255 * v * 0.66;
    }
    g.putImageData(im, 0, 0);
    paper.globalCompositeOperation = 'screen';
    paper.imageSmoothingQuality = 'high';
    paper.drawImage(haze, 0, 0, W, H);
    paper.globalCompositeOperation = 'lighter';

    const sprites = TINTS.map((t) => glow(t, 32));
    for (const s of sky.stars) {
      const x = px(s), y = py(s);
      if (s.size > 1.1) {
        const r = s.size * 7;
        paper.globalAlpha = s.shine * 0.36;
        paper.drawImage(sprites[s.tint], x - r, y - r, r * 2, r * 2);
      }
      paper.globalAlpha = s.shine;
      paper.fillStyle = `rgb(${TINTS[s.tint]})`;
      paper.beginPath();
      paper.arc(x, y, s.size, 0, Math.PI * 2);
      paper.fill();
    }
    paper.globalAlpha = 1;
    paper.globalCompositeOperation = 'source-over';
    paintMirror();
  }

  /** The lake gets a soft copy, upside down. */
  function paintMirror() {
    if (!mirror) return;
    const mw = Math.round(W / 2), mh = Math.round(H / 2);
    mirror.width = mw;
    mirror.height = mh;
    const g = mirror.getContext('2d')!;
    g.translate(0, mh);
    g.scale(1, -1);
    g.drawImage(still, 0, 0, mw, mh);
  }

  function spark(x: number, y: number, r: number, a: number) {
    ink.globalAlpha = a;
    ink.drawImage(halo, x - r * 5, y - r * 5, r * 10, r * 10);
    ink.globalAlpha = Math.min(1, a * 1.3);
    ink.fillStyle = '#FFFBE8';
    ink.beginPath();
    ink.arc(x, y, r, 0, Math.PI * 2);
    ink.fill();
  }

  function draw(now: number) {
    ink.setTransform(dpr, 0, 0, dpr, 0, 0);
    ink.clearRect(0, 0, W, H);
    if (!sky) return;
    const moving = !calm.matches;
    const t = moving ? Math.min(1, (now - since) / (quick ? 220 : 1500)) : 1;

    /* The constellation draws itself from 2008 to 2018. */
    const reach = t * lit.length;
    ink.lineWidth = 1.4;
    ink.strokeStyle = `rgba(${GOLD}, 0.72)`;
    ink.setLineDash([]);
    for (let i = 1; i < lit.length && i <= reach; i += 1) {
      const a = lit[i - 1], b = lit[i];
      const part = Math.min(1, reach - i + 0.0001);
      const x0 = px(a), y0 = py(a), x1 = px(b), y1 = py(b);
      ink.globalAlpha = a.year === b.year ? 1 : 0.6;
      ink.beginPath();
      ink.moveTo(x0, y0);
      ink.lineTo(x0 + (x1 - x0) * part, y0 + (y1 - y0) * part);
      ink.stroke();
    }
    ink.globalCompositeOperation = 'lighter';
    lit.forEach((s, i) => {
      if (i > reach) return;
      const pop = Math.min(1, (reach - i) / 3 + (t >= 1 ? 1 : 0));
      const beat = moving ? 0.86 + 0.14 * Math.sin(now / 420 + i * 1.7) : 1;
      spark(px(s), py(s), (3.1 + 2.4 * (1 - pop)) * (W < 700 ? 0.72 : 1), beat);
    });

    if (near) {
      const x = px(near), y = py(near);
      ink.globalCompositeOperation = 'source-over';
      ink.globalAlpha = 1;
      ink.strokeStyle = '#FFE7A8';
      ink.lineWidth = 2;
      ink.beginPath();
      ink.arc(x, y, 10, 0, Math.PI * 2);
      ink.stroke();
      ink.globalCompositeOperation = 'lighter';
      spark(x, y, 2.4, 1);
    }

    if (moving) {
      for (let i = 0; i < 70; i += 1) {
        const s = sky.stars[(i * 193) % sky.stars.length];
        const w = Math.sin(now / 700 + i * 2.4);
        if (w < 0.72) continue;
        const r = (w - 0.72) * 20;
        ink.globalAlpha = (w - 0.72) * 2.6;
        ink.drawImage(halo, px(s) - r, py(s) - r, r * 2, r * 2);
      }
      /* Every so often one falls. */
      if (now > meteor + 1100) meteor = now + 7000 + 9000 * roll(Math.floor(now), 9);
      else if (now > meteor) {
        const k = (now - meteor) / 1100;
        const n = Math.floor(meteor);
        const x = W * (0.15 + 0.6 * roll(n, 5)) + k * W * 0.2;
        const y = top + (H - top) * (0.05 + 0.3 * roll(n, 6)) + k * H * 0.22;
        const tail = ink.createLinearGradient(x, y, x - W * 0.09, y - H * 0.1);
        tail.addColorStop(0, 'rgba(255, 250, 226, 0.95)');
        tail.addColorStop(1, 'rgba(255, 250, 226, 0)');
        ink.globalAlpha = Math.sin(k * Math.PI);
        ink.strokeStyle = tail;
        ink.lineWidth = 2;
        ink.beginPath();
        ink.moveTo(x, y);
        ink.lineTo(x - W * 0.09, y - H * 0.1);
        ink.stroke();
      }
    }
    ink.globalAlpha = 1;
    ink.globalCompositeOperation = 'source-over';
  }

  function tick(now: number) {
    raf = 0;
    if (!seen || document.hidden || signal.aborted) return;
    const busy = now - since < 1600;
    if (busy || now - lastFrame > 32) {
      lastFrame = now;
      draw(now);
    }
    if (!calm.matches) raf = requestAnimationFrame(tick);
  }
  const wake = () => { if (!raf) raf = requestAnimationFrame(tick); };

  function measure() {
    W = air.clientWidth;
    H = air.clientHeight;
    dpr = Math.min(devicePixelRatio || 1, 2);
    /* Stars start below the signs overhead. */
    const nav = document.querySelector('.gantry')?.getBoundingClientRect();
    top = Math.min(H * 0.3, Math.max(0, (nav?.height ?? 70) + 18));
    if (W && H) { paintStill(); wake(); }
  }

  function show(next: Day, fast = false) {
    const same = day && key(day) === key(next);
    day = next;
    if (!sky || (same && lit.length)) return;
    lit = sky.byDay.get(key(next)) ?? [];
    quick = fast;
    since = performance.now();
    wake();
  }

  function find(x: number, y: number, within: number): Star | null {
    if (!sky) return null;
    let best: Star | null = null;
    let least = within * within;
    for (const s of sky.stars) {
      const dx = px(s) - x;
      if (Math.abs(dx) > within) continue;
      const dy = py(s) - y;
      const d = dx * dx + dy * dy - (day && key(s.day) === key(day) ? 60 : 0);
      if (d < least) { least = d; best = s; }
    }
    return best;
  }

  const look = (s: Star | null) => {
    if (s === near) return;
    near = s;
    hooks.look(s && { year: s.year, nth: s.nth, day: s.day, x: px(s), y: py(s) });
    wake();
  };

  /* Drag sideways to run through the days of whichever year you are over. */
  let down: { id: number; x: number; y: number; dragging: boolean } | null = null;
  const place = (e: PointerEvent) => {
    const r = air.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const dayUnder = (x: number): Day => {
    const u = Math.min(0.99999, Math.max(0, (x / W - 0.012) / 0.976)) * (sky?.years ?? 11);
    return dayAt(Math.floor((u % 1) * DAYS_IN_YEAR) + 1);
  };

  air.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    down = { id: e.pointerId, ...place(e), dragging: false };
  }, { signal });
  air.addEventListener('pointermove', (e) => {
    const p = place(e);
    if (down && e.pointerId === down.id) {
      if (!down.dragging && Math.abs(p.x - down.x) > 6) {
        down.dragging = true;
        air.setPointerCapture(e.pointerId);
        look(null);
      }
      if (down.dragging) {
        const next = dayUnder(p.x);
        if (!day || key(next) !== key(day)) { show(next, true); hooks.day(next, false); }
        return;
      }
    }
    if (e.pointerType !== 'touch') look(find(p.x, p.y, 18));
  }, { signal });
  const release = (e: PointerEvent) => {
    if (!down || e.pointerId !== down.id) return;
    const { dragging } = down;
    down = null;
    if (e.type === 'pointercancel') return;
    if (dragging) { if (day) hooks.day(day, true); return; }
    const p = place(e);
    const hit = find(p.x, p.y, e.pointerType === 'touch' ? 34 : 22);
    const next = hit?.day ?? dayUnder(p.x);
    show(next);
    hooks.day(next, true);
    near = null;
    look(hit);
  };
  air.addEventListener('pointerup', release, { signal });
  air.addEventListener('pointercancel', release, { signal });
  air.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch' && !down) look(null); }, { signal });

  const watch = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; if (seen) wake(); });
  watch.observe(air);
  const size = new ResizeObserver(measure);
  size.observe(air);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); }, { signal });
  signal.addEventListener('abort', () => { watch.disconnect(); size.disconnect(); cancelAnimationFrame(raf); });

  loadChart().then((ready) => {
    if (signal.aborted) return;
    sky = ready;
    root.classList.add('has-stars');
    measure();
    if (day) { const first = day; day = null; show(first); }
  }).catch(() => root.classList.add('no-stars'));

  return { show: (next) => show(next) };
}
