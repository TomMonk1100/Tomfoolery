/**
 * Pip's laboratory, lit live.
 *
 * The room was built in 3D and painted once for each light in it: the string
 * of bulbs, the open window, the big machine, and the jars. The shader adds
 * those four pictures back together, so the page can turn any light up, down
 * or another colour, and a depth map lets the room move as you look around.
 *
 * Everything small and alive (fireflies, the flock, bubbles, dust, the pets
 * at the window) is drawn on a second canvas on top.
 *
 * Without WebGL, or with reduced motion, the painted still underneath stays.
 */
import type { ResolvedSkyTheme } from '../atmosphere';
import room from '../../data/lab-room.json';
import { drawLife, seedLife, stepLife, type Life } from './room-life';

export type Station = keyof typeof room.stations;

/** How each light behaves by day, at dusk and at night. */
const HOURS: Record<ResolvedSkyTheme, { warm: number; window: number[]; machine: number; jars: number; beam: number[]; night: number }> = {
  paper: { warm: 0.88, window: [1.5, 1.42, 1.26], machine: 0.85, jars: 0.95, beam: [0.15, 0.125, 0.075], night: 0 },
  golden: { warm: 1.12, window: [1.45, 0.7, 0.34], machine: 0.95, jars: 1, beam: [0.24, 0.11, 0.045], night: 0 },
  night: { warm: 1.24, window: [0.14, 0.2, 0.36], machine: 1.05, jars: 1.1, beam: [0.03, 0.045, 0.085], night: 1 },
};
const WINDOW_VIEW: Record<ResolvedSkyTheme, string> = { paper: 'day', golden: 'dusk', night: 'night' };

const VERTEX = `#version 300 es
in vec2 a; out vec2 v;
void main() { v = vec2(a.x, 1.0 - a.y); gl_Position = vec4(a * 2.0 - 1.0, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 v; out vec4 outColor;
uniform sampler2D tWarm, tWindow, tMachine, tJars, tHole, tDepth, tBeam, tSkyA, tSkyB;
uniform vec4 uScale, uLens, uWin, uTank, uHot;
uniform vec3 uTint, uBeam;
uniform vec2 uShift;
uniform float uFocus, uOver, uTime, uExposure, uWarm, uMachine, uJars, uSkyMix, uNight, uHotAmt, uSpin, uFlip, uMid;
const float ASPECT = 16.0 / 9.0;

vec3 lin(vec3 c) { return c * (c * (c * 0.305306 + 0.682171) + 0.012523); }
vec3 enc(vec3 c) { return max(1.055 * pow(max(c, 0.0), vec3(0.41667)) - 0.055, 0.0); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 3.7) * 0.3 + noise(p * 4.3 + 9.1) * 0.15; }

/* The lab's one colour scale: indigo, violet, rose, orange, gold, cream. */
vec3 ramp(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 c = mix(vec3(0.106, 0.086, 0.251), vec3(0.306, 0.18, 0.518), smoothstep(0.0, 0.2, t));
  c = mix(c, vec3(0.769, 0.29, 0.51), smoothstep(0.2, 0.42, t));
  c = mix(c, vec3(0.957, 0.525, 0.29), smoothstep(0.42, 0.62, t));
  c = mix(c, vec3(1.0, 0.808, 0.416), smoothstep(0.62, 0.82, t));
  return mix(c, vec3(1.0, 0.965, 0.84), smoothstep(0.82, 1.0, t));
}

vec3 whirl(vec2 q) {
  float r = length(q), a = atan(q.y, q.x), t = uTime * 0.16;
  float n = fbm(q * 2.3 + vec2(t, -t * 0.7)), m = fbm(q * 3.4 - vec2(t * 0.8, t));
  float s = a + 3.3 * log(r + 0.06) + (n - 0.5) * 1.6 - uTime * 0.22 - uSpin;
  float arms = 0.5 + 0.5 * sin(3.0 * s + (m - 0.5) * 1.6);
  float fil = pow(0.5 + 0.5 * sin(9.0 * s + n * 4.0), 3.0);
  float g = 0.09 + 0.56 * exp(-r * r / 0.10) + 0.42 * arms * exp(-pow((r - 0.46) / 0.34, 2.0)) + 0.17 * fil * exp(-pow((r - 0.56) / 0.3, 2.0));
  g += 0.5 * exp(-r * r / 0.011);
  g *= clamp((1.02 - r) / 0.12, 0.0, 1.0) * 0.86 + 0.14;
  float brush = (noise(vec2(s * 14.0, r * 40.0)) - 0.5) * 0.07;
  return ramp(g + brush) * (0.92 + 0.16 * uMachine * 0.6);
}

void main() {
  vec2 b = 0.5 + (v - 0.5) * uOver, p = b;
  for (int i = 0; i < 7; i++) p = b + uShift * (texture(tDepth, p).r - uFocus);
  vec2 far = b + uShift * (0.0 - uFocus);

  vec3 warm = lin(texture(tWarm, p).rgb) * uScale.x * uWarm;
  vec3 day = lin(texture(tWindow, p).rgb) * uScale.y * uTint;
  vec3 machine = lin(texture(tMachine, p).rgb) * uScale.z * uMachine;
  vec2 pj = p;
  vec2 tk = (p - uTank.xy) / uTank.zw;
  if (tk.x > 0.012 && tk.x < 0.988 && tk.y > 0.0 && tk.y < 1.0) {
    /* The two liquids trade places now and then, along a rough front. */
    float front = smoothstep(0.0, 0.10, uFlip * 1.5 - tk.x - 0.3 * noise(tk * vec2(3.0, 5.0) + uTime * 0.2));
    float wob = 0.018 * sin(tk.x * 17.0 + uTime * 1.3) + 0.012 * sin(tk.x * 31.0 - uTime * 1.9);
    float near = exp(-pow((tk.y - uMid) / 0.09, 2.0));
    float y = tk.y + wob * near;
    vec2 a1 = uTank.xy + vec2(tk.x, y) * uTank.zw;
    vec2 a2 = uTank.xy + vec2(tk.x, clamp(1.0 - y, 0.03, 0.985)) * uTank.zw;
    vec3 ja = mix(lin(texture(tJars, a1).rgb), lin(texture(tJars, a2).rgb), front);
    float shine = 0.88 + 0.3 * pow(noise(tk * vec2(9.0, 3.0) + vec2(uTime * 0.25, -uTime * 0.12)), 3.0) + 0.16 * smoothstep(0.35, 0.0, tk.y);
    warm *= 1.0; machine += ja * uScale.w * uJars * shine; pj = vec2(-1.0);
  }
  vec3 jars = pj.x < 0.0 ? vec3(0.0) : lin(texture(tJars, pj).rgb) * uScale.w * uJars;

  vec3 c = warm + day + machine + jars;
  vec2 h = (p - uHot.xy) / uHot.zw;
  float hot = exp(-dot(h, h) * 1.1) * uHotAmt;
  c *= 1.0 + hot * 1.7;
  c += (warm + day) * vec3(0.5, 0.32, 0.1) * hot;
  float shaft = texture(tBeam, p).r;
  c += uBeam * shaft * (0.72 + 0.56 * fbm(p * vec2(9.0, 5.0) + vec2(uTime * 0.03, -uTime * 0.05)));
  c = enc(1.0 - exp(-c * uExposure));

  float hole = texture(tHole, p).r;
  if (hole > 0.002) {
    vec2 s = (far - uWin.xy + vec2(0.03, 0.045)) / (uWin.zw + vec2(0.06, 0.09));
    vec3 sky = mix(texture(tSkyA, s).rgb, texture(tSkyB, s).rgb, uSkyMix);
    if (uNight > 0.01) {
      for (int k = 0; k < 2; k++) {
        float f = float(k);
        float line = 0.16 + f * 0.13 + 0.05 * sin(s.x * 6.0 + uTime * 0.21 + f * 2.0) + 0.03 * sin(s.x * 13.0 - uTime * 0.17);
        float up = (line - s.y);
        float curtain = smoothstep(-0.02, 0.01, up) * exp(-max(up, 0.0) * 9.0) * (0.55 + 0.45 * noise(vec2(s.x * 26.0 + uTime * 0.35, f)));
        sky += mix(vec3(0.12, 0.85, 0.5), vec3(0.4, 0.35, 0.95), clamp(up * 5.0, 0.0, 1.0)) * curtain * 0.42 * uNight;
      }
    }
    c = mix(c, sky, hole);
  }

  vec2 q = (p - uLens.xy) * vec2(1.0, 1.0 / ASPECT) / uLens.z;
  float r = length(q);
  if (r < 1.02) {
    vec3 w = whirl(q);
    float glint = smoothstep(0.30, 0.0, abs(length(q - vec2(0.06, 0.1)) - 0.86)) * smoothstep(0.1, 0.9, dot(normalize(q + 1e-4), normalize(vec2(-0.7, -0.75))));
    w += vec3(1.0, 0.95, 0.9) * glint * 0.17;
    c = mix(c, w, smoothstep(1.02, 0.985, r));
  }
  outColor = vec4(c, 1.0);
}`;

const TEXTURES = ['tWarm', 'tWindow', 'tMachine', 'tJars', 'tHole', 'tDepth', 'tBeam', 'tSkyA', 'tSkyB'] as const;

async function picture(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

export interface RoomHandle {
  /** Brighten one part of the room, or nothing. */
  light(station: Station | null): void;
  /** Give the machine a push. */
  spin(): void;
  /** Start loading the room's WebGL textures while the doors are still ahead. */
  warm(): void;
  /** Nobody can see the room (the barn is in the way), so stop drawing it. */
  cover(hidden: boolean): void;
}

export function mountRoom(root: HTMLElement, signal: AbortSignal): RoomHandle {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-room-gl]')!;
  const life = root.querySelector<HTMLCanvasElement>('[data-room-fx]')!;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const theme = () => (document.documentElement.dataset.skyTheme as ResolvedSkyTheme) || 'paper';

  let gl: WebGL2RenderingContext | null = null;
  const lifeCtx = life.getContext('2d');
  const textures: (WebGLTexture | null)[] = new Array(TEXTURES.length).fill(null);
  let uniform: Record<string, WebGLUniformLocation | null> = {};
  let ready = false;
  let loading = false;
  let visible = false;
  let covered = true;
  /** Drops when the machine can't keep up, so the room stays smooth. */
  let quality = 1;
  let slow = 0;
  let raf = 0;
  let resting = 0;
  let last = 0;
  let time = 20;
  let world: Life | null = null;
  let W = 0;
  let H = 0;
  let dpr = 1;
  let lastSx = '';
  let lastSy = '';

  /* Where the light and the view are now, and where they are heading. */
  const hour = structuredClone(HOURS[theme()]);
  let skyNow = theme();
  let skyMix = 0;
  let skyFront: 0 | 1 = 0;
  const shift = { x: 0, y: 0, tx: 0, ty: 0, held: 0 };
  const hot = { x: 0.5, y: 0.5, rx: 0.1, ry: 0.1, now: 0, to: 0 };
  let spin = 0;
  let spinSpeed = 0;
  let flip = 0;
  let flipTo = 0;
  let nextFlip = 14;
  let io: IntersectionObserver | null = null;
  let ro: ResizeObserver | null = null;

  signal.addEventListener('abort', () => {
    cancelAnimationFrame(raf);
    clearTimeout(resting);
    io?.disconnect();
    ro?.disconnect();
    if (gl) {
      for (const tex of textures) {
        if (tex) gl.deleteTexture(tex);
      }
      textures.fill(null);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    gl = null;
  });

  function size() {
    const box = root.getBoundingClientRect();
    /* The approach scales the room, so measure its own box instead. */
    const w = root.offsetWidth || box.width;
    const h = root.offsetHeight || box.height;
    const next = Math.min(devicePixelRatio || 1, w > 1100 ? 1.6 : 2, 2304 / Math.max(w, 1)) * quality;
    if (w === W && h === H && next === dpr) return;
    W = w; H = h; dpr = next;
    for (const c of [canvas, life]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  }

  function upload(name: (typeof TEXTURES)[number], img: TexImageSource) {
    if (!gl) return;
    const unit = TEXTURES.indexOf(name);
    gl.activeTexture(gl.TEXTURE0 + unit);
    let tex = textures[unit];
    const isNew = !tex;
    if (!tex) {
      tex = gl.createTexture();
      textures[unit] = tex;
    }
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (isNew) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.uniform1i(uniform[name], unit);
  }

  async function load() {
    if (ready || loading || signal.aborted) return;
    loading = true;
    gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) return;
    size();
    const phone = W * dpr < 1300 ? '-m' : '';
    const view = WINDOW_VIEW[theme()];
    try {
      const [warm, win, machine, jars, hole, depth, beam, sky, scout, theo] = await Promise.all([
        `room-warm${phone}`, `room-window${phone}`, `room-machine${phone}`, `room-jars${phone}`, `room-hole${phone}`, 'room-depth', 'room-beam', `window-${view}`,
      ].map((n) => picture(`/images/lab/${n}.webp`)).concat(['scout', 'theo'].map((n) => picture(`/images/cutouts/pet-${n}.webp`))));
      if (signal.aborted || !gl) return;
      const program = gl.createProgram()!;
      for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
        const shader = gl.createShader(kind)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'link');
      gl.useProgram(program);
      uniform = Object.fromEntries(
        [...TEXTURES, 'uScale', 'uLens', 'uWin', 'uTank', 'uHot', 'uTint', 'uBeam', 'uShift', 'uFocus', 'uOver', 'uTime', 'uExposure', 'uWarm', 'uMachine', 'uJars', 'uSkyMix', 'uNight', 'uHotAmt', 'uSpin', 'uFlip', 'uMid']
          .map((n) => [n, gl!.getUniformLocation(program, n)]),
      );
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
      const at = gl.getAttribLocation(program, 'a');
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
      const images = [warm, win, machine, jars, hole, depth, beam, sky, sky];
      TEXTURES.forEach((name, i) => upload(name, images[i]));
      const { scale, lens, window: w, tank } = room;
      gl.uniform4f(uniform.uScale, scale.warm, scale.window, scale.machine, scale.jars);
      gl.uniform4f(uniform.uLens, lens.x, lens.y, lens.r, lens.z);
      gl.uniform4f(uniform.uWin, w.x, w.y, w.w, w.h);
      gl.uniform4f(uniform.uTank, tank.x, tank.y, tank.w, tank.h);
      gl.uniform1f(uniform.uMid, (tank.mid - tank.y) / tank.h);
      gl.uniform1f(uniform.uFocus, room.focus);
      gl.uniform1f(uniform.uOver, room.overscan);
      gl.uniform1f(uniform.uExposure, room.exposure * 1.12);
      world = seedLife({ scout, theo });
      ready = true;
      draw(0);
      root.classList.add('is-lit');
      wake();
    } catch {
      /* The painted still is already there. */
      gl = null;
    }
  }

  function draw(dt: number) {
    if (!gl || !world) return;
    const ease = (rate: number) => 1 - Math.exp(-dt * rate);
    const to = HOURS[theme()];
    const k = dt ? ease(2.4) : 1;
    hour.warm += (to.warm - hour.warm) * k;
    hour.machine += (to.machine - hour.machine) * k;
    hour.jars += (to.jars - hour.jars) * k;
    hour.night += (to.night - hour.night) * k;
    for (let i = 0; i < 3; i++) {
      hour.window[i] += (to.window[i] - hour.window[i]) * k;
      hour.beam[i] += (to.beam[i] - hour.beam[i]) * k;
    }
    skyMix += ((skyFront ? 1 : 0) - skyMix) * (dt ? ease(3) : 1);

    /* With nobody steering, the view drifts a little so the depth shows. */
    shift.held = Math.max(0, shift.held - dt);
    if (!shift.held && dt) { shift.tx = Math.sin(time * 0.21) * 0.42; shift.ty = Math.sin(time * 0.15 + 1) * 0.3; }
    shift.x += (shift.tx - shift.x) * ease(3.2);
    shift.y += (shift.ty - shift.y) * ease(3.2);
    const sx = shift.x * 0.03;
    const sy = shift.y * 0.016;
    const nextSx = `${((-sx * W) / room.overscan).toFixed(2)}px`;
    const nextSy = `${((-sy * H) / room.overscan).toFixed(2)}px`;
    if (nextSx !== lastSx) { lastSx = nextSx; root.style.setProperty('--sx', nextSx); }
    if (nextSy !== lastSy) { lastSy = nextSy; root.style.setProperty('--sy', nextSy); }

    hot.now += (hot.to - hot.now) * ease(7);
    spinSpeed *= Math.exp(-dt * 0.55);
    spin += (spinSpeed + hot.now * (hot.to && hot.rx > 0.11 && hot.ry > 0.2 ? 0.8 : 0)) * dt;
    nextFlip -= dt;
    if (nextFlip < 0) { flipTo = flipTo ? 0 : 1; nextFlip = 17 + Math.random() * 9; }
    flip += Math.sign(flipTo - flip) * Math.min(Math.abs(flipTo - flip), dt * 0.42);

    const pulse = Math.sin(time * 1.7) * 0.5 + Math.sin(time * 2.9 + 1) * 0.3;
    const flicker = 1 + 0.018 * Math.sin(time * 9.7) + 0.014 * Math.sin(time * 23.1);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(uniform.uTime, time);
    gl.uniform2f(uniform.uShift, sx, sy);
    gl.uniform1f(uniform.uWarm, hour.warm * flicker);
    gl.uniform1f(uniform.uMachine, hour.machine * (1 + pulse * 0.11 + Math.min(spinSpeed, 6) * 0.09));
    gl.uniform1f(uniform.uJars, hour.jars * (1 + 0.07 * Math.sin(time * 1.1 + 2)));
    gl.uniform3f(uniform.uTint, hour.window[0], hour.window[1], hour.window[2]);
    gl.uniform3f(uniform.uBeam, hour.beam[0], hour.beam[1], hour.beam[2]);
    gl.uniform1f(uniform.uSkyMix, skyMix);
    gl.uniform1f(uniform.uNight, hour.night);
    gl.uniform4f(uniform.uHot, hot.x, hot.y, hot.rx, hot.ry);
    gl.uniform1f(uniform.uHotAmt, hot.now);
    gl.uniform1f(uniform.uSpin, spin);
    gl.uniform1f(uniform.uFlip, flip);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    if (lifeCtx) {
      stepLife(world, dt, time);
      lifeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      lifeCtx.clearRect(0, 0, W, H);
      drawLife(lifeCtx, world, { W, H, sx, sy, time, night: hour.night, beam: hour.beam });
    }
  }

  function frame(now: number) {
    raf = 0;
    if (!visible || covered || document.hidden || still.matches || signal.aborted) return;
    const gap = now - last;
    const dt = Math.min(0.05, gap / 1000 || 0.016);
    last = now;
    time += dt;
    /* A long wait counts for more, so a weak machine settles in a few seconds. */
    slow = Math.max(0, slow + (gap > 26 ? Math.min(10, gap / 26) : -0.6));
    if (slow > 40 && quality > 0.45) { quality *= gap > 120 ? 0.6 : 0.78; slow = 0; size(); }
    draw(dt);
    /* Still behind at the lowest detail: draw a few times a second and leave the
       rest of the time to the page. */
    if (slow > 40) {
      resting = window.setTimeout(() => {
        resting = 0;
        if (signal.aborted || document.hidden || !visible || covered || still.matches) return;
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }, Math.min(600, gap));
    } else {
      raf = requestAnimationFrame(frame);
    }
  }

  function wake() {
    if (document.hidden || !ready || raf || resting || !visible || covered || still.matches) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  const once = () => { if (ready && !raf) draw(0); };
  /* The pictures are big, so let the page itself settle first. */
  const idle = (fn: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 1200 }) : setTimeout(fn, 300));

  io = new IntersectionObserver((entries, observer) => {
    if (signal.aborted) return observer.disconnect();
    visible = entries.some((e) => e.isIntersecting);
    if (visible && !covered) { idle(() => void load()); wake(); }
  }, { rootMargin: '900px 0px' });
  io.observe(root);
  ro = new ResizeObserver((_, observer) => {
    if (signal.aborted) return observer.disconnect();
    size();
    once();
  });
  ro.observe(root);
  document.addEventListener('visibilitychange', wake, { signal });
  still.addEventListener('change', () => { once(); wake(); }, { signal });

  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || !visible) return;
    shift.tx = Math.max(-1, Math.min(1, (e.clientX / innerWidth - 0.5) * 2));
    shift.ty = Math.max(-1, Math.min(1, (e.clientY / innerHeight - 0.5) * 2));
    shift.held = 6;
  }, { signal, passive: true });
  root.parentElement?.addEventListener('scroll', (e) => {
    const el = e.currentTarget as HTMLElement;
    const room_ = el.scrollWidth - el.clientWidth;
    if (room_ < 4) return;
    shift.tx = (el.scrollLeft / room_ - 0.5) * 2;
    shift.held = 2;
  }, { signal, passive: true });

  addEventListener('tomfoolery:sky-change', () => {
    const next = theme();
    if (next === skyNow) return;
    skyNow = next;
    if (!ready) return;
    void picture(`/images/lab/window-${WINDOW_VIEW[next]}.webp`).then((img) => {
      if (signal.aborted || !gl || skyNow !== next) return;
      skyFront = skyFront ? 0 : 1;
      upload(skyFront ? 'tSkyB' : 'tSkyA', img);
      once();
    }).catch(() => {});
    once();
  }, { signal });

  return {
    light(station) {
      if (station) {
        const s = room.stations[station];
        Object.assign(hot, { x: s.x + s.w / 2, y: s.y + s.h / 2, rx: s.w * 0.62, ry: s.h * 0.62 });
      }
      hot.to = station ? 1 : 0;
      once();
    },
    spin() { spinSpeed = 5; },
    warm() { void load(); },
    cover(hidden) {
      if (covered === hidden) return;
      covered = hidden;
      if (hidden) once(); else { void load(); wake(); }
    },
  };
}
