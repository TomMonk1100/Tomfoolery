/**
 * WebGL Holographic Foil Shader for Pokémon Binder Cards.
 *
 * Overlays a lightweight procedural cosmos-holo + rainbow diffraction WebGL
 * canvas (`mix-blend-mode: screen`) onto `[data-binder-card]` elements.
 * Reacts smoothly to desktop pointer tilt, mobile DeviceOrientationEvent
 * gyroscope tilt (with opt-in iOS `requestPermission()`), and Breckenridge's
 * live solar azimuth/elevation (`u_sunAngle`, `u_sunWarmth`), with automatic
 * fallback if WebGL is unavailable or prefers-reduced-motion is enabled.
 */
import { getCurrentSolarState, type SolarState } from './atmosphere';

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;
varying vec2 v_uv;
uniform vec2 u_pointer;
uniform float u_intensity;
uniform float u_time;
uniform vec2 u_sunAngle;
uniform float u_sunWarmth;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec3 spectrum(float t) {
  vec3 c = 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
  return c;
}

void main() {
  vec2 uv = v_uv;
  vec2 p = u_pointer;
  vec2 sunOffset = (u_sunAngle - 0.5) * 0.85;

  // Diagonal diffraction band angle driven by pointer/gyro tilt + Breckenridge sun angle
  float angle = (uv.x * 1.35 + uv.y * 0.85)
    + (p.x - 0.5) * 2.2 + (p.y - 0.5) * 1.4
    + sunOffset.x * 1.35 + sunOffset.y * 0.95;
  vec3 rainbow = spectrum(angle * 0.75 + u_time * 0.03);

  // Fine holographic micro-grating lines shifted subtly by solar azimuth
  float grating = 0.75 + 0.25 * sin((uv.x + uv.y) * 140.0 + p.x * 12.0 + sunOffset.x * 6.0);

  // Specular spotlight following pointer/gyroscope with directional solar sheen offset
  vec2 sheenCenter = mix(p, u_sunAngle, 0.24);
  float dist = length((uv - sheenCenter) * vec2(1.0, 1.3));
  float spot = exp(-dist * dist * 4.2);

  // Secondary directional solar/lunar sheen glint
  float sunDist = length((uv - u_sunAngle) * vec2(1.0, 1.25));
  float sunGlint = exp(-sunDist * sunDist * 2.8) * (0.2 + 0.28 * u_sunWarmth);

  // Cosmos holo star sparkles (heightened silver-blue shimmer at night)
  vec2 cell = floor(uv * 28.0);
  vec2 f = fract(uv * 28.0) - 0.5;
  float h = hash(cell);
  float twinkle = pow(max(0.0, sin(h * 18.0 + (p.x + p.y + sunOffset.x * 0.5) * 9.0 + u_time * 1.2)), 8.0);
  float star = smoothstep(0.28, 0.0, length(f)) * step(0.72, h) * twinkle;

  // Solar warmth tint: 0.0 = moonlit silver-blue, 0.35 = crisp paper sun, 0.85 = golden hour
  vec3 moonTint = vec3(0.74, 0.86, 1.08);
  vec3 paperTint = vec3(1.0, 0.99, 0.95);
  vec3 goldenTint = vec3(1.18, 0.95, 0.72);
  float dayBlend = smoothstep(0.0, 0.35, u_sunWarmth);
  float goldBlend = smoothstep(0.35, 0.85, u_sunWarmth);
  vec3 solarTint = mix(moonTint, mix(paperTint, goldenTint, goldBlend), dayBlend);

  vec3 moonStar = vec3(0.80, 0.91, 1.0);
  vec3 warmStar = vec3(1.0, 0.94, 0.76);
  vec3 starTint = mix(moonStar, warmStar, dayBlend);
  float sparkleBoost = mix(1.75, 1.38, dayBlend);

  vec3 col = rainbow * solarTint * grating * (0.28 + 0.65 * spot + sunGlint * 0.45)
    + starTint * star * sparkleBoost;
  float alpha = clamp((0.18 + spot * 0.55 + sunGlint * 0.2 + star * 0.8) * u_intensity, 0.0, 0.85);
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

interface HoloInstance {
  card: HTMLElement;
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  program: WebGLProgram;
  buffer: WebGLBuffer | null;
  vs: WebGLShader;
  fs: WebGLShader;
  uPointer: WebGLUniformLocation | null;
  uIntensity: WebGLUniformLocation | null;
  uTime: WebGLUniformLocation | null;
  uSunAngle: WebGLUniformLocation | null;
  uSunWarmth: WebGLUniformLocation | null;
  tx: number;
  ty: number;
  x: number;
  y: number;
  targetIntensity: number;
  intensity: number;
  cleared: boolean;
}

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function createHoloCanvas(card: HTMLElement): HoloInstance | null {
  const canvas = document.createElement('canvas');
  canvas.className = 'holo-webgl';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = 256;
  canvas.height = 356;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
  });

  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }

  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, 'a_pos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  card.appendChild(canvas);

  return {
    card,
    canvas,
    gl,
    program: prog,
    buffer: buf,
    vs,
    fs,
    uPointer: gl.getUniformLocation(prog, 'u_pointer'),
    uIntensity: gl.getUniformLocation(prog, 'u_intensity'),
    uTime: gl.getUniformLocation(prog, 'u_time'),
    uSunAngle: gl.getUniformLocation(prog, 'u_sunAngle'),
    uSunWarmth: gl.getUniformLocation(prog, 'u_sunWarmth'),
    tx: 0.5,
    ty: 0.5,
    x: 0.5,
    y: 0.5,
    targetIntensity: 0,
    intensity: 0,
    cleared: true,
  };
}

const MAX_ACTIVE_CONTEXTS = 4;
let activeInstances: HoloInstance[] = [];
let rafId = 0;
let globalBound = false;
let gyroBound = false;

export type HoloGyroStatus = 'unsupported' | 'prompt' | 'granted' | 'denied';

type DeviceOrientationWithPermission = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>;
};

let gyroPermissionStatus: HoloGyroStatus = 'prompt';

let sunAngleX = 0.5;
let sunAngleY = 0.7;
let sunWarmth = 0.35;

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function computeSunWarmth(solar: SolarState): number {
  if (solar.resolved === 'night') return 0.0;
  if (solar.resolved === 'golden') return 0.85;
  const t = clamp01((solar.altitude - 10) / 18);
  return 0.85 - t * (0.85 - 0.35);
}

function syncSolarState(solar: SolarState): void {
  const azimuthRad = (solar.azimuth * Math.PI) / 180;
  sunAngleX = Math.sin(azimuthRad) * 0.5 + 0.5;
  sunAngleY = clamp01((solar.altitude + 20.0) / 90.0);
  sunWarmth = computeSunWarmth(solar);
}

function disposeHoloInstance(inst: HoloInstance) {
  try {
    if (!inst.gl.isContextLost()) {
      if (inst.buffer) inst.gl.deleteBuffer(inst.buffer);
      inst.gl.deleteProgram(inst.program);
      inst.gl.deleteShader(inst.vs);
      inst.gl.deleteShader(inst.fs);
      inst.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    // ignore
  }
  inst.canvas.remove();
}

function disposeAllHolo() {
  stopHoloLoop();
  for (const inst of activeInstances) {
    disposeHoloInstance(inst);
  }
  activeInstances = [];
}

function pruneDisconnected() {
  const kept: HoloInstance[] = [];
  for (const inst of activeInstances) {
    if (inst.card.isConnected) {
      kept.push(inst);
    } else {
      disposeHoloInstance(inst);
    }
  }
  activeInstances = kept;
}

function ensureInstance(card: HTMLElement): HoloInstance | null {
  pruneDisconnected();
  const existing = activeInstances.find((inst) => inst.card === card);
  if (existing) return existing;

  while (activeInstances.length >= MAX_ACTIVE_CONTEXTS) {
    const settledIdx = activeInstances.findIndex((i) => i.targetIntensity === 0 && i.intensity < 0.01);
    const evictIdx = settledIdx >= 0 ? settledIdx : 0;
    const [evicted] = activeInstances.splice(evictIdx, 1);
    if (evicted) disposeHoloInstance(evicted);
  }

  const inst = createHoloCanvas(card);
  if (!inst) return null;
  activeInstances.push(inst);
  return inst;
}

function stopHoloLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

function resumeHoloLoopIfNeeded() {
  if (rafId || document.hidden) return;
  const hasActive = activeInstances.some(
    (inst) => inst.card.isConnected && (inst.targetIntensity > 0 || inst.intensity > 0.004)
  );
  if (hasActive) {
    rafId = requestAnimationFrame(tickHolo);
  }
}

function tickHolo(ts: number) {
  if (activeInstances.length === 0 || document.hidden) {
    rafId = 0;
    return;
  }
  const t = ts * 0.001;
  let needsNextFrame = false;

  for (const inst of activeInstances) {
    if (!inst.card.isConnected || inst.gl.isContextLost()) continue;
    inst.x += (inst.tx - inst.x) * 0.14;
    inst.y += (inst.ty - inst.y) * 0.14;
    inst.intensity += (inst.targetIntensity - inst.intensity) * 0.14;

    if (inst.intensity < 0.004 && inst.targetIntensity === 0) {
      if (!inst.cleared) {
        inst.intensity = 0;
        inst.gl.clearColor(0, 0, 0, 0);
        inst.gl.clear(inst.gl.COLOR_BUFFER_BIT);
        inst.cleared = true;
      }
      continue;
    }

    inst.cleared = false;
    needsNextFrame = true;
    inst.gl.viewport(0, 0, inst.canvas.width, inst.canvas.height);
    inst.gl.clearColor(0, 0, 0, 0);
    inst.gl.clear(inst.gl.COLOR_BUFFER_BIT);
    inst.gl.uniform2f(inst.uPointer, inst.x, 1.0 - inst.y);
    inst.gl.uniform1f(inst.uIntensity, inst.intensity);
    inst.gl.uniform1f(inst.uTime, t);
    inst.gl.uniform2f(inst.uSunAngle, sunAngleX, sunAngleY);
    inst.gl.uniform1f(inst.uSunWarmth, sunWarmth);
    inst.gl.drawArrays(inst.gl.TRIANGLE_STRIP, 0, 4);
  }

  if (needsNextFrame) {
    rafId = requestAnimationFrame(tickHolo);
  } else {
    rafId = 0;
  }
}

function getDeviceOrientationCtor(): DeviceOrientationWithPermission | null {
  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return null;
  return window.DeviceOrientationEvent as DeviceOrientationWithPermission;
}

function bindDeviceOrientation(): void {
  if (gyroBound || !('DeviceOrientationEvent' in window)) return;
  gyroBound = true;
  window.addEventListener('deviceorientation', (e) => {
    if (document.hidden || e.gamma == null || e.beta == null) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const pageCards = document.querySelectorAll<HTMLElement>('[data-binder-card]');
    if (pageCards.length === 0) return;
    const gx = clamp01((e.gamma + 35) / 70);
    const gy = clamp01((e.beta - 20) / 70);
    let count = 0;
    for (const card of pageCards) {
      const rect = card.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0 || rect.bottom < 0 || rect.top > window.innerHeight) continue;
      const inst = ensureInstance(card);
      if (!inst) continue;
      inst.tx = gx;
      inst.ty = gy;
      inst.targetIntensity = 0.65;
      count += 1;
      if (count >= MAX_ACTIVE_CONTEXTS) break;
    }
    resumeHoloLoopIfNeeded();
  }, { passive: true });
}

export function getHoloGyroStatus(): HoloGyroStatus {
  const ctor = getDeviceOrientationCtor();
  if (!ctor) return 'unsupported';
  if (typeof ctor.requestPermission === 'function') {
    return gyroPermissionStatus;
  }
  return 'granted';
}

export async function requestHoloGyroPermission(): Promise<HoloGyroStatus> {
  const ctor = getDeviceOrientationCtor();
  if (!ctor) return 'unsupported';
  if (typeof ctor.requestPermission !== 'function') {
    bindDeviceOrientation();
    return 'granted';
  }
  try {
    const result = await ctor.requestPermission();
    if (result === 'granted') {
      gyroPermissionStatus = 'granted';
      bindDeviceOrientation();
      return 'granted';
    }
    gyroPermissionStatus = 'denied';
    return 'denied';
  } catch {
    gyroPermissionStatus = 'denied';
    return 'denied';
  }
}

export function initHoloCards(): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  syncSolarState(getCurrentSolarState());
  pruneDisconnected();

  const cards = document.querySelectorAll<HTMLElement>('[data-binder-card]');
  if (cards.length === 0) {
    disposeAllHolo();
    return;
  }

  cards.forEach((card) => {
    if (card.dataset.holoReady) return;
    card.dataset.holoReady = 'true';

    card.addEventListener('pointerenter', () => {
      if (document.hidden) return;
      const inst = ensureInstance(card);
      if (!inst) return;
      inst.targetIntensity = 0.85;
      if (!rafId) rafId = requestAnimationFrame(tickHolo);
    });
    card.addEventListener('pointermove', (event) => {
      if (document.hidden) return;
      const inst = ensureInstance(card);
      if (!inst) return;
      const rect = card.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      inst.tx = clamp01((event.clientX - rect.left) / rect.width);
      inst.ty = clamp01((event.clientY - rect.top) / rect.height);
      inst.targetIntensity = 0.92;
      if (!rafId) rafId = requestAnimationFrame(tickHolo);
    });
    card.addEventListener('pointerleave', () => {
      const inst = activeInstances.find((i) => i.card === card);
      if (!inst) return;
      inst.targetIntensity = 0;
      inst.tx = 0.5;
      inst.ty = 0.5;
      if (!rafId && !document.hidden) rafId = requestAnimationFrame(tickHolo);
    });
  });

  if (!globalBound) {
    globalBound = true;
    syncSolarState(getCurrentSolarState());

    window.addEventListener('tomfoolery:sky-change', (event) => {
      const customEvent = event as CustomEvent<{ solar?: SolarState }>;
      syncSolarState(customEvent.detail?.solar ?? getCurrentSolarState());
      resumeHoloLoopIfNeeded();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        stopHoloLoop();
      } else {
        resumeHoloLoopIfNeeded();
      }
    });

    document.addEventListener('astro:before-swap', disposeAllHolo);

    const ctor = getDeviceOrientationCtor();
    if (ctor && typeof ctor.requestPermission !== 'function') {
      bindDeviceOrientation();
    }
  }
}
