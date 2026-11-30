import { getCurrentSolarState, type SkyMode, type SolarState } from '../atmosphere';
import type { ResolvedSkyTheme } from '../atmosphere';

const VIEW_W = 1200;
const VIEW_H = 760;

// Window glass bounds in 1200x760 room viewBox coordinates
const WIN_X = 856;
const WIN_Y = 66;
const WIN_W = 284;
const WIN_H = 210;
const WIN_RIGHT = WIN_X + WIN_W; // 1140
const WIN_BOTTOM = WIN_Y + WIN_H; // 276
const SILL_TOP_Y = 290;

// Jar bounds in 1200x760 room viewBox coordinates
const FIREFLY_JAR = { xMin: 349, xMax: 375, yMin: 109, yMax: 145 };
const FLOCK_JAR = { xMin: 399, xMax: 429, yMin: 106, yMax: 145, cx: 414, cy: 125.5, rx: 14, ry: 18 };

// Critical Points tank bounds
const TANK = { xMin: 396, xMax: 512, yTop: 446, yBottom: 488 };

// Lamp anchors
const PENDANT_LAMP = { x: 180, y: 70, poolX: 182, poolY: 168 };
const DESK_LAMP = { x: 88, y: 424, poolX: 132, poolY: 448 };

interface DustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
  twinkleSpeed: number;
  zone: 'beam' | 'lamp';
}

interface Firefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  freq: number;
  r: number;
}

interface Boid {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface TankBubble {
  x: number;
  y: number;
  vy: number;
  r: number;
  wobblePhase: number;
  wobbleAmp: number;
  popping: boolean;
  popProgress: number;
}

interface WindowStar {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
  warm: boolean;
}

interface SillVisitorState {
  kind: 'theo' | 'scout';
  active: boolean;
  elapsed: number;
  duration: number;
  nextSpawnIn: number;
  direction: 1 | -1;
  peekX: number;
}

interface ThemeWeights {
  paper: number;
  golden: number;
  night: number;
}

interface PixiRuntime {
  app: import('pixi.js').Application;
  sceneRoot: import('pixi.js').Container;
  glowTexture: import('pixi.js').Texture;
  floorPoolSprite: import('pixi.js').Sprite;
  sillRimSprite: import('pixi.js').Sprite;
  pendantHaloSprite: import('pixi.js').Sprite;
  pendantConeSprite: import('pixi.js').Sprite;
  deskHaloSprite: import('pixi.js').Sprite;
  deskPoolSprite: import('pixi.js').Sprite;
  fireflyGlowSprites: import('pixi.js').Sprite[];
  beamGraphics: import('pixi.js').Graphics;
  windowMask: import('pixi.js').Graphics;
  windowGraphics: import('pixi.js').Graphics;
  sillMask: import('pixi.js').Graphics;
  sillGraphics: import('pixi.js').Graphics;
  particlesGraphics: import('pixi.js').Graphics;
}

interface LabAtmosphereInstance {
  room: HTMLElement;
  roomView: HTMLElement | null;
  canvas: HTMLCanvasElement;
  glowCanvas: HTMLCanvasElement;
  pixi: PixiRuntime | null;
  ctx2d: CanvasRenderingContext2D | null;
  mode: 'pending' | 'pixi' | 'canvas2d' | 'reduced';
  width: number;
  height: number;
  dpr: number;
  solar: SolarState;
  weights: ThemeWeights;
  simTime: number;
  lastTimestamp: number;
  motes: DustMote[];
  fireflies: Firefly[];
  boids: Boid[];
  bubbles: TankBubble[];
  stars: WindowStar[];
  visitor: SillVisitorState;
  isIntersecting: boolean;
  roomViewHidden: boolean;
  initialized: boolean;
  initializing: boolean;
  destroyed: boolean;
  rafId: number;
  abortController: AbortController;
  intersectionObserver: IntersectionObserver;
  resizeObserver: ResizeObserver | null;
  mutationObserver: MutationObserver | null;
  reducedMotionQuery: MediaQueryList;
  destroy: () => void;
}

interface SkyChangeDetail {
  mode?: SkyMode;
  resolved?: ResolvedSkyTheme;
  solar?: SolarState;
}

const activeInstances = new Map<HTMLElement, LabAtmosphereInstance>();
let swapHookBound = false;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function rgbToHex(r: number, g: number, b: number): number {
  return ((Math.round(r) & 0xff) << 16) | ((Math.round(g) & 0xff) << 8) | (Math.round(b) & 0xff);
}

function mixColorHex(
  cPaper: readonly [number, number, number],
  cGolden: readonly [number, number, number],
  cNight: readonly [number, number, number],
  w: ThemeWeights
): number {
  const r = cPaper[0] * w.paper + cGolden[0] * w.golden + cNight[0] * w.night;
  const g = cPaper[1] * w.paper + cGolden[1] * w.golden + cNight[1] * w.night;
  const b = cPaper[2] * w.paper + cGolden[2] * w.golden + cNight[2] * w.night;
  return rgbToHex(r, g, b);
}

function mixColorCss(
  cPaper: readonly [number, number, number],
  cGolden: readonly [number, number, number],
  cNight: readonly [number, number, number],
  w: ThemeWeights,
  alpha: number
): string {
  const r = Math.round(cPaper[0] * w.paper + cGolden[0] * w.golden + cNight[0] * w.night);
  const g = Math.round(cPaper[1] * w.paper + cGolden[1] * w.golden + cNight[1] * w.night);
  const b = Math.round(cPaper[2] * w.paper + cGolden[2] * w.golden + cNight[2] * w.night);
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1).toFixed(4)})`;
}

function createGlowCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.55)');
    grad.addColorStop(0.62, 'rgba(255, 255, 255, 0.14)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  return c;
}

function seedMotes(): DustMote[] {
  const motes: DustMote[] = [];
  const total = 26;
  for (let i = 0; i < total; i++) {
    const zone: 'beam' | 'lamp' = i < 18 ? 'beam' : 'lamp';
    if (zone === 'beam') {
      motes.push({
        x: 560 + Math.random() * 540,
        y: 120 + Math.random() * 540,
        vx: -2.2 - Math.random() * 2.8,
        vy: 1.1 + Math.random() * 2.2,
        r: 0.9 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2,
        twinkleSpeed: 0.7 + Math.random() * 0.9,
        zone,
      });
    } else {
      const nearPendant = i % 2 === 0;
      motes.push({
        x: nearPendant ? 110 + Math.random() * 145 : 55 + Math.random() * 165,
        y: nearPendant ? 75 + Math.random() * 140 : 385 + Math.random() * 95,
        vx: (Math.random() - 0.5) * 3.0,
        vy: -1.4 - Math.random() * 2.0,
        r: 0.8 + Math.random() * 1.15,
        phase: Math.random() * Math.PI * 2,
        twinkleSpeed: 0.8 + Math.random() * 1.0,
        zone,
      });
    }
  }
  return motes;
}

function seedFireflies(): Firefly[] {
  const list: Firefly[] = [];
  for (let i = 0; i < 7; i++) {
    list.push({
      x: lerp(FIREFLY_JAR.xMin + 2, FIREFLY_JAR.xMax - 2, Math.random()),
      y: lerp(FIREFLY_JAR.yMin + 2, FIREFLY_JAR.yMax - 2, Math.random()),
      vx: (Math.random() - 0.5) * 10,
      vy: (Math.random() - 0.5) * 10,
      phase: Math.random() * Math.PI * 2,
      freq: 1.7 + (Math.random() - 0.5) * 0.25,
      r: 1.5 + Math.random() * 0.9,
    });
  }
  return list;
}

function seedBoids(): Boid[] {
  const list: Boid[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2;
    list.push({
      x: FLOCK_JAR.cx + Math.cos(angle) * 6,
      y: FLOCK_JAR.cy + Math.sin(angle) * 8,
      vx: -Math.sin(angle) * 18,
      vy: Math.cos(angle) * 18,
    });
  }
  return list;
}

function seedBubbles(): TankBubble[] {
  const list: TankBubble[] = [];
  for (let i = 0; i < 11; i++) {
    list.push({
      x: lerp(TANK.xMin, TANK.xMax, Math.random()),
      y: lerp(TANK.yTop + 4, TANK.yBottom, Math.random()),
      vy: 11 + Math.random() * 10,
      r: 1.4 + Math.random() * 1.6,
      wobblePhase: Math.random() * Math.PI * 2,
      wobbleAmp: 2.2 + Math.random() * 2.5,
      popping: false,
      popProgress: 0,
    });
  }
  return list;
}

function seedWindowStars(): WindowStar[] {
  const stars: WindowStar[] = [];
  let attempts = 0;
  while (stars.length < 18 && attempts < 120) {
    attempts += 1;
    const x = WIN_X + 8 + Math.random() * (WIN_W - 16);
    const y = WIN_Y + 8 + Math.random() * 155;
    // Keep clear of mullions (x=998, y=171) and SVG moon (1082, 112)
    if (Math.abs(x - 998) < 8 || Math.abs(y - 171) < 8) continue;
    if (Math.hypot(x - 1082, y - 112) < 28) continue;
    stars.push({
      x,
      y,
      r: 0.9 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2,
      speed: 1.1 + Math.random() * 1.6,
      warm: Math.random() < 0.3,
    });
  }
  return stars;
}

function targetWeightsFor(resolved: ResolvedSkyTheme): ThemeWeights {
  return {
    paper: resolved === 'paper' ? 1 : 0,
    golden: resolved === 'golden' ? 1 : 0,
    night: resolved === 'night' ? 1 : 0,
  };
}

function computeBeamGeometry(solar: SolarState, w: ThemeWeights) {
  const azNorm = clamp((solar.azimuth - 180) / 100, -1, 1);
  const paperLeft = 605 + azNorm * 62;
  const paperRight = 935 + azNorm * 52;
  const paperY = 648 - Math.abs(azNorm) * 20;

  const goldenLeft = 515 + azNorm * 50;
  const goldenRight = 875 + azNorm * 45;
  const goldenY = 668;

  const nightLeft = 675 + azNorm * 40;
  const nightRight = 995 + azNorm * 32;
  const nightY = 646;

  const floorLeftX = paperLeft * w.paper + goldenLeft * w.golden + nightLeft * w.night;
  const floorRightX = paperRight * w.paper + goldenRight * w.golden + nightRight * w.night;
  const floorY = paperY * w.paper + goldenY * w.golden + nightY * w.night;
  const floorMidX = (floorLeftX + floorRightX) * 0.5;
  const beamWidth = floorRightX - floorLeftX;

  return {
    floorLeftX,
    floorRightX,
    floorY,
    floorMidX,
    beamWidth,
  };
}

function stepSimulation(instance: LabAtmosphereInstance, dt: number): void {
  instance.simTime += dt;
  const t = instance.simTime;

  // Smoothly blend theme weights on sky changes
  const target = targetWeightsFor(instance.solar.resolved);
  const blendRate = Math.min(1, dt * 4.5);
  instance.weights.paper = lerp(instance.weights.paper, target.paper, blendRate);
  instance.weights.golden = lerp(instance.weights.golden, target.golden, blendRate);
  instance.weights.night = lerp(instance.weights.night, target.night, blendRate);

  // 1. Dust motes
  for (const m of instance.motes) {
    const sway = Math.sin(t * 0.75 + m.phase) * 3.2;
    m.x += (m.vx + sway) * dt;
    m.y += (m.vy + Math.cos(t * 0.6 + m.phase) * 1.4) * dt;
    if (m.zone === 'beam') {
      if (m.x < 530 || m.y > 685) {
        m.x = 760 + Math.random() * 365;
        m.y = 95 + Math.random() * 210;
      }
    } else {
      if (m.y < 65) m.y = 225;
      if (m.y > 495) m.y = 385;
      if (m.x < 45) m.x = 245;
      if (m.x > 265) m.x = 65;
    }
  }

  // 2. Fireflies (gentle Kuramoto phase sync + soft jar bounce)
  let sumSin = 0;
  let sumCos = 0;
  for (const f of instance.fireflies) {
    sumSin += Math.sin(f.phase);
    sumCos += Math.cos(f.phase);
  }
  const meanPhase = Math.atan2(sumSin, sumCos);
  for (const f of instance.fireflies) {
    f.phase += (f.freq + 0.55 * Math.sin(meanPhase - f.phase)) * dt;
    f.vx += (Math.sin(t * 1.3 + f.phase) * 9 - f.vx * 0.35) * dt;
    f.vy += (Math.cos(t * 1.1 + f.phase * 1.7) * 9 - f.vy * 0.35) * dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (f.x < FIREFLY_JAR.xMin) {
      f.x = FIREFLY_JAR.xMin;
      f.vx = Math.abs(f.vx);
    } else if (f.x > FIREFLY_JAR.xMax) {
      f.x = FIREFLY_JAR.xMax;
      f.vx = -Math.abs(f.vx);
    }
    if (f.y < FIREFLY_JAR.yMin) {
      f.y = FIREFLY_JAR.yMin;
      f.vy = Math.abs(f.vy);
    } else if (f.y > FIREFLY_JAR.yMax) {
      f.y = FIREFLY_JAR.yMax;
      f.vy = -Math.abs(f.vy);
    }
  }

  // 3. Flock boids inside flock jar
  const boids = instance.boids;
  for (let i = 0; i < boids.length; i++) {
    const b = boids[i];
    let cohX = 0;
    let cohY = 0;
    let aliX = 0;
    let aliY = 0;
    let sepX = 0;
    let sepY = 0;
    let neighbors = 0;

    for (let j = 0; j < boids.length; j++) {
      if (i === j) continue;
      const o = boids[j];
      const dx = o.x - b.x;
      const dy = o.y - b.y;
      const d = Math.hypot(dx, dy);
      if (d < 16 && d > 1e-4) {
        cohX += o.x;
        cohY += o.y;
        aliX += o.vx;
        aliY += o.vy;
        neighbors += 1;
        if (d < 6.5) {
          sepX -= dx / d;
          sepY -= dy / d;
        }
      }
    }

    let ax = sepX * 42;
    let ay = sepY * 42;
    if (neighbors > 0) {
      ax += (cohX / neighbors - b.x) * 2.4 + (aliX / neighbors - b.vx) * 1.8;
      ay += (cohY / neighbors - b.y) * 2.4 + (aliY / neighbors - b.vy) * 1.8;
    }

    // Gentle swirl + elliptical containment inside jar
    const rx = (b.x - FLOCK_JAR.cx) / FLOCK_JAR.rx;
    const ry = (b.y - FLOCK_JAR.cy) / FLOCK_JAR.ry;
    const r2 = rx * rx + ry * ry;
    ax += -ry * 16;
    ay += rx * 16;
    if (r2 > 0.65) {
      const push = (r2 - 0.65) * 95;
      ax -= rx * push;
      ay -= ry * push;
    }

    b.vx += ax * dt;
    b.vy += ay * dt;
    const speed = Math.hypot(b.vx, b.vy);
    const targetSpeed = 20;
    if (speed > 1e-3) {
      const clamped = clamp(speed, 13, 27);
      const nextSpeed = lerp(speed, targetSpeed, 0.08);
      const s = clamp(nextSpeed, clamped * 0.9, clamped * 1.1) / speed;
      b.vx *= s;
      b.vy *= s;
    }

    b.x = clamp(b.x + b.vx * dt, FLOCK_JAR.xMin, FLOCK_JAR.xMax);
    b.y = clamp(b.y + b.vy * dt, FLOCK_JAR.yMin, FLOCK_JAR.yMax);
  }

  // 4. Critical Points tank bubbles
  for (const b of instance.bubbles) {
    if (b.popping) {
      b.popProgress += dt / 0.38;
      if (b.popProgress >= 1) {
        b.popping = false;
        b.popProgress = 0;
        b.x = lerp(TANK.xMin, TANK.xMax, Math.random());
        b.y = TANK.yBottom - Math.random() * 4;
        b.vy = 11 + Math.random() * 10;
        b.r = 1.4 + Math.random() * 1.6;
      }
    } else {
      b.y -= b.vy * dt;
      b.x = clamp(
        b.x + Math.sin(t * 2.4 + b.wobblePhase) * b.wobbleAmp * dt,
        TANK.xMin,
        TANK.xMax
      );
      if (b.y <= TANK.yTop) {
        b.y = TANK.yTop;
        b.popping = true;
        b.popProgress = 0;
      }
    }
  }

  // 5. Window sill visitor (Theo or Scout every ~18-26s)
  const v = instance.visitor;
  if (v.active) {
    v.elapsed += dt;
    if (v.elapsed >= v.duration) {
      v.active = false;
      v.elapsed = 0;
      v.nextSpawnIn = 18 + Math.random() * 8;
    }
  } else {
    v.nextSpawnIn -= dt;
    if (v.nextSpawnIn <= 0) {
      v.kind = v.kind === 'theo' ? 'scout' : 'theo';
      v.active = true;
      v.elapsed = 0;
      v.duration = v.kind === 'theo' ? 7.4 : 4.8;
      v.direction = Math.random() < 0.5 ? 1 : -1;
      v.peekX = Math.random() < 0.65 ? 1052 : 944;
    }
  }
}

function getTheoPose(v: SillVisitorState) {
  const u = clamp(v.elapsed / v.duration, 0, 1);
  // Gentle curious pause around u=0.44..0.54
  let walkU: number;
  let paused = false;
  if (u < 0.44) {
    walkU = (u / 0.44) * 0.48;
  } else if (u < 0.56) {
    walkU = 0.48;
    paused = true;
  } else {
    walkU = 0.48 + ((u - 0.56) / 0.44) * 0.52;
  }

  const startX = v.direction === 1 ? 842 : 1152;
  const endX = v.direction === 1 ? 1152 : 842;
  const x = lerp(startX, endX, walkU);
  const stride = paused ? 0 : Math.sin(v.elapsed * 9.5);
  const bob = paused ? 0 : Math.abs(Math.cos(v.elapsed * 9.5)) * 1.6;
  const tailSway = Math.sin(v.elapsed * 4.2) * 5.5;
  const fade = smoothstep(0, 0.08, u) * smoothstep(1, 0.92, u);
  return { x, y: SILL_TOP_Y - 1, dir: v.direction, stride, bob, tailSway, fade, paused };
}

function getScoutPose(v: SillVisitorState) {
  const u = clamp(v.elapsed / v.duration, 0, 1);
  const rise = smoothstep(0, 0.24, u) * smoothstep(1, 0.76, u);
  const yOffset = rise * 28; // peeks up above y=290
  const earTwitch = Math.sin(clamp((u - 0.36) / 0.14, 0, 1) * Math.PI) * 0.32;
  const tilt = Math.sin(u * Math.PI * 2) * 0.055 * rise;
  return { x: v.peekX, baseY: SILL_TOP_Y + 4, yOffset, earTwitch, tilt, alpha: rise };
}

function updateGlowSprite(
  sprite: import('pixi.js').Sprite,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: number,
  alpha: number
): void {
  sprite.position.set(x, y);
  sprite.width = rx * 2;
  sprite.height = ry * 2;
  sprite.tint = color;
  sprite.alpha = clamp(alpha, 0, 1);
  sprite.visible = alpha > 0.003;
}

function renderPixiFrame(instance: LabAtmosphereInstance): void {
  const pixi = instance.pixi;
  if (!pixi) return;

  const t = instance.simTime;
  const w = instance.weights;
  const beam = computeBeamGeometry(instance.solar, w);
  const breathA = 0.9 + 0.1 * Math.sin(t * 0.95);
  const breathB = 0.89 + 0.11 * Math.sin(t * 1.18 + 1.4);

  // 1. Sunbeam / moonlight shaft + window sky glow
  const beamColor = mixColorHex([255, 241, 206], [255, 174, 96], [186, 214, 255], w);
  const beamOpacityBoost = clamp(instance.solar.beamOpacity / 0.22, 0.65, 1.35);
  const outerAlpha =
    (0.068 * w.paper + 0.095 * w.golden + 0.042 * w.night) * beamOpacityBoost;
  const paneAlpha =
    (0.055 * w.paper + 0.08 * w.golden + 0.032 * w.night) * beamOpacityBoost;

  const bg = pixi.beamGraphics;
  bg.clear();
  // Outer volumetric shaft
  bg.poly([
    WIN_X, WIN_Y + 6,
    WIN_RIGHT, WIN_Y + 6,
    beam.floorRightX + 26, beam.floorY + 12,
    beam.floorLeftX - 26, beam.floorY + 12,
  ]).fill({ color: beamColor, alpha: outerAlpha });

  // Left & right pane sub-beams separated by the center mullion shadow
  const floorMid = beam.floorMidX;
  bg.poly([
    WIN_X + 6, WIN_Y + 12,
    993, WIN_Y + 12,
    floorMid - 10, beam.floorY + 4,
    beam.floorLeftX + 10, beam.floorY + 4,
  ]).fill({ color: beamColor, alpha: paneAlpha });

  bg.poly([
    1003, WIN_Y + 12,
    WIN_RIGHT - 6, WIN_Y + 12,
    beam.floorRightX - 10, beam.floorY + 4,
    floorMid + 10, beam.floorY + 4,
  ]).fill({ color: beamColor, alpha: paneAlpha });

  // Soft floor pool & sill rim glow
  const floorPoolAlpha = (0.14 * w.paper + 0.2 * w.golden + 0.09 * w.night) * beamOpacityBoost;
  updateGlowSprite(
    pixi.floorPoolSprite,
    beam.floorMidX,
    beam.floorY - 6,
    beam.beamWidth * 0.62,
    46,
    beamColor,
    floorPoolAlpha
  );

  const sillColor = mixColorHex([255, 232, 184], [255, 162, 82], [176, 208, 255], w);
  const sillAlpha = 0.06 * w.paper + 0.24 * w.golden + 0.1 * w.night;
  updateGlowSprite(pixi.sillRimSprite, 998, 286, 175, 24, sillColor, sillAlpha);

  // 2. Window internal sky wash, twinkling stars & soft aurora shimmer
  const wg = pixi.windowGraphics;
  wg.clear();
  if (w.paper > 0.02 || w.golden > 0.02) {
    const skyWashColor = mixColorHex([255, 244, 214], [255, 166, 98], [160, 190, 240], w);
    const skyWashAlpha = 0.14 * w.paper + 0.2 * w.golden;
    wg.rect(WIN_X, WIN_Y, WIN_W, WIN_H).fill({ color: skyWashColor, alpha: skyWashAlpha });
  }

  if (w.night > 0.03) {
    // Twinkling stars
    for (const s of instance.stars) {
      const tw = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
      const starColor = s.warm ? 0xffe8b8 : 0xdceaff;
      wg.circle(s.x, s.y, s.r).fill({ color: starColor, alpha: tw * 0.85 * w.night });
    }
    // Soft aurora shimmer ribbons across upper window panes
    for (let band = 0; band < 2; band++) {
      const yBase = 96 + band * 22;
      const waveA = Math.sin(t * 0.55 + band * 1.9) * 9;
      const waveB = Math.cos(t * 0.42 + band * 1.1) * 10;
      const color = band === 0 ? 0x72e8b0 : 0x5cc4d8;
      const a = (0.11 + 0.05 * Math.sin(t * 0.7 + band)) * w.night;
      wg.moveTo(WIN_X - 4, yBase + waveA)
        .bezierCurveTo(
          WIN_X + 86,
          yBase - 14 + waveB,
          WIN_X + 190,
          yBase + 16 - waveA,
          WIN_RIGHT + 4,
          yBase - 4 + waveB
        )
        .stroke({ color, width: band === 0 ? 11 : 7, alpha: a, cap: 'round' });
    }
  }

  // 3. Pendant & workbench lamp light pools
  const lampBoost = 0.28 * w.paper + 0.78 * w.golden + 0.96 * w.night;
  updateGlowSprite(
    pixi.pendantHaloSprite,
    PENDANT_LAMP.x,
    PENDANT_LAMP.y + 4,
    92,
    84,
    0xffd584,
    0.26 * lampBoost * breathA
  );
  updateGlowSprite(
    pixi.pendantConeSprite,
    PENDANT_LAMP.poolX,
    PENDANT_LAMP.poolY,
    138,
    118,
    0xf5bf68,
    0.13 * lampBoost * breathA
  );
  updateGlowSprite(
    pixi.deskHaloSprite,
    DESK_LAMP.x,
    DESK_LAMP.y,
    74,
    70,
    0xffd788,
    0.24 * lampBoost * breathB
  );
  updateGlowSprite(
    pixi.deskPoolSprite,
    DESK_LAMP.poolX,
    DESK_LAMP.poolY,
    124,
    76,
    0xf4be66,
    0.14 * lampBoost * breathB
  );

  // 4. Dust motes, jar fireflies, jar flock boids, Critical Points tank bubbles
  const pg = pixi.particlesGraphics;
  pg.clear();

  const beamMoteColor = mixColorHex([255, 244, 212], [255, 206, 146], [202, 222, 255], w);
  for (const m of instance.motes) {
    const pulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * m.twinkleSpeed + m.phase));
    const baseAlpha =
      m.zone === 'beam'
        ? (0.34 * w.paper + 0.42 * w.golden + 0.22 * w.night) * pulse
        : (0.14 * w.paper + 0.34 * w.golden + 0.4 * w.night) * pulse;
    const color = m.zone === 'beam' ? beamMoteColor : 0xffe4a8;
    pg.circle(m.x, m.y, m.r).fill({ color, alpha: baseAlpha });
  }

  // Firefly jar particles + glow halos
  for (let i = 0; i < instance.fireflies.length; i++) {
    const f = instance.fireflies[i];
    const glow = Math.pow(0.5 + 0.5 * Math.sin(f.phase), 2.2);
    const intensity = 0.22 + 0.78 * glow;
    const sprite = pixi.fireflyGlowSprites[i];
    if (sprite) {
      updateGlowSprite(sprite, f.x, f.y, 7.5 + glow * 4, 7.5 + glow * 4, 0xffdc70, intensity * 0.45);
    }
    pg.circle(f.x, f.y, f.r * (0.85 + 0.25 * glow)).fill({
      color: 0xfff0a6,
      alpha: 0.4 + 0.6 * intensity,
    });
  }

  // Flock jar emerald-olive boid flecks
  for (const b of instance.boids) {
    const angle = Math.atan2(b.vy, b.vx);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const tipX = b.x + cos * 3.1;
    const tipY = b.y + sin * 3.1;
    const leftX = b.x - cos * 2.1 - sin * 1.5;
    const leftY = b.y - sin * 2.1 + cos * 1.5;
    const rightX = b.x - cos * 2.1 + sin * 1.5;
    const rightY = b.y - sin * 2.1 - cos * 1.5;
    pg.poly([tipX, tipY, leftX, leftY, rightX, rightY]).fill({
      color: 0xb7dc5e,
      alpha: 0.82,
    });
  }

  // Critical Points tank bubbles & surface pops
  for (const b of instance.bubbles) {
    if (b.popping) {
      const rx = 2.5 + b.popProgress * 6.5;
      const ry = 1 + b.popProgress * 1.8;
      const a = (1 - b.popProgress) * 0.65;
      pg.ellipse(b.x, TANK.yTop, rx, ry).stroke({ color: 0xeaf7ff, width: 1.1, alpha: a });
    } else {
      const fadeIn = smoothstep(TANK.yBottom, TANK.yBottom - 10, b.y);
      pg.circle(b.x, b.y, b.r).fill({ color: 0xdff4ff, alpha: 0.22 * fadeIn });
      pg.circle(b.x, b.y, b.r).stroke({ color: 0xeaf7ff, width: 0.9, alpha: 0.55 * fadeIn });
    }
  }

  // 5. Window sill visitor (Theo or Scout)
  const sg = pixi.sillGraphics;
  sg.clear();
  if (instance.visitor.active) {
    const rimColor = mixColorHex([255, 234, 192], [255, 186, 120], [186, 214, 255], w);
    if (instance.visitor.kind === 'theo') {
      drawTheoPixi(sg, getTheoPose(instance.visitor), rimColor);
    } else {
      drawScoutPixi(sg, getScoutPose(instance.visitor), rimColor);
    }
  }

  pixi.app.renderer.render(pixi.app.stage);
}

function drawTheoPixi(
  g: import('pixi.js').Graphics,
  pose: ReturnType<typeof getTheoPose>,
  rimColor: number
): void {
  const { x, y, dir, stride, bob, tailSway, fade } = pose;
  const alpha = 0.88 * fade;
  const rimAlpha = 0.35 * fade;
  const bodyY = y - 10 - bob;

  // Tail (curved upright S-shape trailing behind)
  const tailBaseX = x - dir * 11;
  const tailBaseY = bodyY - 2;
  g.moveTo(tailBaseX, tailBaseY)
    .bezierCurveTo(
      tailBaseX - dir * 8,
      tailBaseY - 7,
      tailBaseX - dir * 5 + tailSway * 0.6,
      tailBaseY - 19,
      tailBaseX - dir * 9 + tailSway,
      tailBaseY - 24
    )
    .stroke({ color: 0x100c09, width: 3.2, alpha, cap: 'round' });

  // Walking legs
  const legLiftA = Math.max(0, stride) * 2.5;
  const legLiftB = Math.max(0, -stride) * 2.5;
  g.moveTo(x - dir * 6, bodyY + 3)
    .lineTo(x - dir * 7 - stride * 2.2, y - legLiftA)
    .moveTo(x - dir * 2, bodyY + 3)
    .lineTo(x - dir * 2 + stride * 2.2, y - legLiftB)
    .moveTo(x + dir * 5, bodyY + 3)
    .lineTo(x + dir * 4 + stride * 2.2, y - legLiftA)
    .moveTo(x + dir * 9, bodyY + 3)
    .lineTo(x + dir * 9 - stride * 2.2, y - legLiftB)
    .stroke({ color: 0x100c09, width: 2.6, alpha, cap: 'round' });

  // Torso
  g.ellipse(x, bodyY, 12, 6.2).fill({ color: 0x100c09, alpha });
  g.ellipse(x, bodyY - 0.5, 12, 6.2).stroke({ color: rimColor, width: 1, alpha: rimAlpha });

  // Head + pointed ears
  const headX = x + dir * 12;
  const headY = bodyY - 5.5;
  g.circle(headX, headY, 6.2).fill({ color: 0x100c09, alpha });
  g.poly([headX - 4.5, headY - 3, headX - 5.5, headY - 11.5, headX - 0.5, headY - 5.5]).fill({
    color: 0x100c09,
    alpha,
  });
  g.poly([headX + 0.5, headY - 5.5, headX + 4.8, headY - 11.5, headX + 4.8, headY - 3]).fill({
    color: 0x100c09,
    alpha,
  });
  g.circle(headX, headY, 6.2).stroke({ color: rimColor, width: 0.9, alpha: rimAlpha });
}

function drawScoutPixi(
  g: import('pixi.js').Graphics,
  pose: ReturnType<typeof getScoutPose>,
  rimColor: number
): void {
  const { x, baseY, yOffset, earTwitch, tilt, alpha } = pose;
  if (alpha <= 0.01) return;
  const headY = baseY - yOffset;
  const fillAlpha = 0.88 * alpha;
  const rimAlpha = 0.36 * alpha;

  // Neck/shoulders peeking above sill
  g.ellipse(x, headY + 13, 12, 13).fill({ color: 0x100c09, alpha: fillAlpha });

  // Head
  g.ellipse(x + tilt * 12, headY, 10.5, 9.5).fill({ color: 0x100c09, alpha: fillAlpha });
  // Snout
  g.ellipse(x + 2 + tilt * 14, headY + 2.5, 6.5, 4.8).fill({ color: 0x100c09, alpha: fillAlpha });

  // Left & right dog ears (ears-up peek + playful right ear twitch)
  g.poly([
    x - 9, headY - 2,
    x - 13.5, headY - 14 + tilt * 10,
    x - 3, headY - 8,
  ]).fill({ color: 0x100c09, alpha: fillAlpha });

  g.poly([
    x + 3, headY - 8,
    x + 12.5 + earTwitch * 6, headY - 15 - earTwitch * 5,
    x + 9.5, headY - 2,
  ]).fill({ color: 0x100c09, alpha: fillAlpha });

  g.ellipse(x + tilt * 12, headY, 10.5, 9.5).stroke({
    color: rimColor,
    width: 1,
    alpha: rimAlpha,
  });
}

function drawRadialGlow2D(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  colorCss: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  grad.addColorStop(0, colorCss);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function renderCanvas2DFrame(instance: LabAtmosphereInstance): void {
  const ctx = instance.ctx2d;
  if (!ctx) return;

  const { width, height, dpr } = instance;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, instance.canvas.width, instance.canvas.height);
  if (width <= 0 || height <= 0) return;
  ctx.setTransform((width * dpr) / VIEW_W, 0, 0, (height * dpr) / VIEW_H, 0, 0);

  const t = instance.simTime;
  const w = instance.weights;
  const beam = computeBeamGeometry(instance.solar, w);
  const breathA = 0.9 + 0.1 * Math.sin(t * 0.95);
  const breathB = 0.89 + 0.11 * Math.sin(t * 1.18 + 1.4);
  const beamOpacityBoost = clamp(instance.solar.beamOpacity / 0.22, 0.65, 1.35);

  const outerAlpha =
    (0.068 * w.paper + 0.095 * w.golden + 0.042 * w.night) * beamOpacityBoost;
  const paneAlpha =
    (0.055 * w.paper + 0.08 * w.golden + 0.032 * w.night) * beamOpacityBoost;

  // 1. Sunbeam / moonlight shaft
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = mixColorCss([255, 241, 206], [255, 174, 96], [186, 214, 255], w, outerAlpha);
  ctx.beginPath();
  ctx.moveTo(WIN_X, WIN_Y + 6);
  ctx.lineTo(WIN_RIGHT, WIN_Y + 6);
  ctx.lineTo(beam.floorRightX + 26, beam.floorY + 12);
  ctx.lineTo(beam.floorLeftX - 26, beam.floorY + 12);
  ctx.closePath();
  ctx.fill();

  const floorMid = beam.floorMidX;
  ctx.fillStyle = mixColorCss([255, 241, 206], [255, 174, 96], [186, 214, 255], w, paneAlpha);
  ctx.beginPath();
  ctx.moveTo(WIN_X + 6, WIN_Y + 12);
  ctx.lineTo(993, WIN_Y + 12);
  ctx.lineTo(floorMid - 10, beam.floorY + 4);
  ctx.lineTo(beam.floorLeftX + 10, beam.floorY + 4);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(1003, WIN_Y + 12);
  ctx.lineTo(WIN_RIGHT - 6, WIN_Y + 12);
  ctx.lineTo(beam.floorRightX - 10, beam.floorY + 4);
  ctx.lineTo(floorMid + 10, beam.floorY + 4);
  ctx.closePath();
  ctx.fill();

  const floorPoolAlpha = (0.14 * w.paper + 0.2 * w.golden + 0.09 * w.night) * beamOpacityBoost;
  drawRadialGlow2D(
    ctx,
    beam.floorMidX,
    beam.floorY - 6,
    beam.beamWidth * 0.62,
    46,
    mixColorCss([255, 241, 206], [255, 174, 96], [186, 214, 255], w, floorPoolAlpha)
  );
  const sillAlpha = 0.06 * w.paper + 0.24 * w.golden + 0.1 * w.night;
  drawRadialGlow2D(
    ctx,
    998,
    286,
    175,
    24,
    mixColorCss([255, 232, 184], [255, 162, 82], [176, 208, 255], w, sillAlpha)
  );
  ctx.restore();

  // 2. Clipped window glass effects
  ctx.save();
  ctx.beginPath();
  ctx.rect(WIN_X, WIN_Y, WIN_W, WIN_H);
  ctx.clip();

  if (w.paper > 0.02 || w.golden > 0.02) {
    const skyWashAlpha = 0.14 * w.paper + 0.2 * w.golden;
    ctx.fillStyle = mixColorCss([255, 244, 214], [255, 166, 98], [160, 190, 240], w, skyWashAlpha);
    ctx.fillRect(WIN_X, WIN_Y, WIN_W, WIN_H);
  }
  if (w.night > 0.03) {
    for (const s of instance.stars) {
      const tw = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
      ctx.fillStyle = s.warm
        ? `rgba(255, 232, 184, ${(tw * 0.85 * w.night).toFixed(3)})`
        : `rgba(220, 234, 255, ${(tw * 0.85 * w.night).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let band = 0; band < 2; band++) {
      const yBase = 96 + band * 22;
      const waveA = Math.sin(t * 0.55 + band * 1.9) * 9;
      const waveB = Math.cos(t * 0.42 + band * 1.1) * 10;
      const a = (0.11 + 0.05 * Math.sin(t * 0.7 + band)) * w.night;
      ctx.strokeStyle =
        band === 0 ? `rgba(114, 232, 176, ${a.toFixed(3)})` : `rgba(92, 196, 216, ${a.toFixed(3)})`;
      ctx.lineWidth = band === 0 ? 11 : 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(WIN_X - 4, yBase + waveA);
      ctx.bezierCurveTo(
        WIN_X + 86,
        yBase - 14 + waveB,
        WIN_X + 190,
        yBase + 16 - waveA,
        WIN_RIGHT + 4,
        yBase - 4 + waveB
      );
      ctx.stroke();
    }
  }
  ctx.restore();

  // 3. Pendant & desk lamp pools
  const lampBoost = 0.28 * w.paper + 0.78 * w.golden + 0.96 * w.night;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawRadialGlow2D(
    ctx,
    PENDANT_LAMP.x,
    PENDANT_LAMP.y + 4,
    92,
    84,
    `rgba(255, 213, 132, ${(0.26 * lampBoost * breathA).toFixed(3)})`
  );
  drawRadialGlow2D(
    ctx,
    PENDANT_LAMP.poolX,
    PENDANT_LAMP.poolY,
    138,
    118,
    `rgba(245, 191, 104, ${(0.13 * lampBoost * breathA).toFixed(3)})`
  );
  drawRadialGlow2D(
    ctx,
    DESK_LAMP.x,
    DESK_LAMP.y,
    74,
    70,
    `rgba(255, 215, 136, ${(0.24 * lampBoost * breathB).toFixed(3)})`
  );
  drawRadialGlow2D(
    ctx,
    DESK_LAMP.poolX,
    DESK_LAMP.poolY,
    124,
    76,
    `rgba(244, 190, 102, ${(0.14 * lampBoost * breathB).toFixed(3)})`
  );
  ctx.restore();

  // 4. Motes, fireflies, boids, bubbles
  for (const m of instance.motes) {
    const pulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * m.twinkleSpeed + m.phase));
    const baseAlpha =
      m.zone === 'beam'
        ? (0.34 * w.paper + 0.42 * w.golden + 0.22 * w.night) * pulse
        : (0.14 * w.paper + 0.34 * w.golden + 0.4 * w.night) * pulse;
    ctx.fillStyle =
      m.zone === 'beam'
        ? mixColorCss([255, 244, 212], [255, 206, 146], [202, 222, 255], w, baseAlpha)
        : `rgba(255, 228, 168, ${baseAlpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const f of instance.fireflies) {
    const glow = Math.pow(0.5 + 0.5 * Math.sin(f.phase), 2.2);
    const intensity = 0.22 + 0.78 * glow;
    drawRadialGlow2D(
      ctx,
      f.x,
      f.y,
      7.5 + glow * 4,
      7.5 + glow * 4,
      `rgba(255, 220, 112, ${(intensity * 0.45).toFixed(3)})`
    );
    ctx.fillStyle = `rgba(255, 240, 166, ${(0.4 + 0.6 * intensity).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r * (0.85 + 0.25 * glow), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(183, 220, 94, 0.82)';
  for (const b of instance.boids) {
    const angle = Math.atan2(b.vy, b.vx);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    ctx.beginPath();
    ctx.moveTo(b.x + cos * 3.1, b.y + sin * 3.1);
    ctx.lineTo(b.x - cos * 2.1 - sin * 1.5, b.y - sin * 2.1 + cos * 1.5);
    ctx.lineTo(b.x - cos * 2.1 + sin * 1.5, b.y - sin * 2.1 - cos * 1.5);
    ctx.closePath();
    ctx.fill();
  }

  for (const b of instance.bubbles) {
    if (b.popping) {
      const rx = 2.5 + b.popProgress * 6.5;
      const ry = 1 + b.popProgress * 1.8;
      ctx.strokeStyle = `rgba(234, 247, 255, ${((1 - b.popProgress) * 0.65).toFixed(3)})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(b.x, TANK.yTop, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      const fadeIn = smoothstep(TANK.yBottom, TANK.yBottom - 10, b.y);
      ctx.fillStyle = `rgba(223, 244, 255, ${(0.22 * fadeIn).toFixed(3)})`;
      ctx.strokeStyle = `rgba(234, 247, 255, ${(0.55 * fadeIn).toFixed(3)})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // 5. Window sill visitor (clipped cleanly to window opening)
  if (instance.visitor.active) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(WIN_X, 230, WIN_W, SILL_TOP_Y - 230);
    ctx.clip();
    const rimCss = (a: number) =>
      mixColorCss([255, 234, 192], [255, 186, 120], [186, 214, 255], w, a);

    if (instance.visitor.kind === 'theo') {
      const p = getTheoPose(instance.visitor);
      const bodyY = p.y - 10 - p.bob;
      const alpha = 0.88 * p.fade;
      const fill = `rgba(16, 12, 9, ${alpha.toFixed(3)})`;
      const tailBaseX = p.x - p.dir * 11;
      const tailBaseY = bodyY - 2;
      ctx.strokeStyle = fill;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tailBaseX, tailBaseY);
      ctx.bezierCurveTo(
        tailBaseX - p.dir * 8,
        tailBaseY - 7,
        tailBaseX - p.dir * 5 + p.tailSway * 0.6,
        tailBaseY - 19,
        tailBaseX - p.dir * 9 + p.tailSway,
        tailBaseY - 24
      );
      ctx.stroke();

      const legLiftA = Math.max(0, p.stride) * 2.5;
      const legLiftB = Math.max(0, -p.stride) * 2.5;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(p.x - p.dir * 6, bodyY + 3);
      ctx.lineTo(p.x - p.dir * 7 - p.stride * 2.2, p.y - legLiftA);
      ctx.moveTo(p.x - p.dir * 2, bodyY + 3);
      ctx.lineTo(p.x - p.dir * 2 + p.stride * 2.2, p.y - legLiftB);
      ctx.moveTo(p.x + p.dir * 5, bodyY + 3);
      ctx.lineTo(p.x + p.dir * 4 + p.stride * 2.2, p.y - legLiftA);
      ctx.moveTo(p.x + p.dir * 9, bodyY + 3);
      ctx.lineTo(p.x + p.dir * 9 - p.stride * 2.2, p.y - legLiftB);
      ctx.stroke();

      ctx.fillStyle = fill;
      ctx.strokeStyle = rimCss(0.35 * p.fade);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(p.x, bodyY, 12, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const headX = p.x + p.dir * 12;
      const headY = bodyY - 5.5;
      ctx.beginPath();
      ctx.arc(headX, headY, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(headX - 4.5, headY - 3);
      ctx.lineTo(headX - 5.5, headY - 11.5);
      ctx.lineTo(headX - 0.5, headY - 5.5);
      ctx.moveTo(headX + 0.5, headY - 5.5);
      ctx.lineTo(headX + 4.8, headY - 11.5);
      ctx.lineTo(headX + 4.8, headY - 3);
      ctx.fill();
    } else {
      const p = getScoutPose(instance.visitor);
      if (p.alpha > 0.01) {
        const headY = p.baseY - p.yOffset;
        const fill = `rgba(16, 12, 9, ${(0.88 * p.alpha).toFixed(3)})`;
        ctx.fillStyle = fill;
        ctx.strokeStyle = rimCss(0.36 * p.alpha);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(p.x, headY + 13, 12, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(p.x + p.tilt * 12, headY, 10.5, 9.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(p.x + 2 + p.tilt * 14, headY + 2.5, 6.5, 4.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(p.x - 9, headY - 2);
        ctx.lineTo(p.x - 13.5, headY - 14 + p.tilt * 10);
        ctx.lineTo(p.x - 3, headY - 8);
        ctx.moveTo(p.x + 3, headY - 8);
        ctx.lineTo(p.x + 12.5 + p.earTwitch * 6, headY - 15 - p.earTwitch * 5);
        ctx.lineTo(p.x + 9.5, headY - 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

function setupCanvas2DContext(instance: LabAtmosphereInstance): void {
  let ctx = instance.canvas.getContext('2d');
  if (!ctx) {
    // Replace canvas in place if WebGPU/WebGL init locked the original element
    const replacement = document.createElement('canvas');
    replacement.className = instance.canvas.className;
    replacement.setAttribute('data-room-fx', '');
    replacement.setAttribute('aria-hidden', 'true');
    instance.canvas.replaceWith(replacement);
    instance.canvas = replacement;
    ctx = replacement.getContext('2d');
  }
  instance.ctx2d = ctx;
  resizeCanvas2DBacking(instance);
}

function resizeCanvas2DBacking(instance: LabAtmosphereInstance): void {
  if (!instance.ctx2d) return;
  const w = Math.max(1, Math.round(instance.width * instance.dpr));
  const h = Math.max(1, Math.round(instance.height * instance.dpr));
  if (instance.canvas.width !== w || instance.canvas.height !== h) {
    instance.canvas.width = w;
    instance.canvas.height = h;
  }
}

function clearVisuals(instance: LabAtmosphereInstance): void {
  if (instance.ctx2d) {
    instance.ctx2d.setTransform(1, 0, 0, 1, 0, 0);
    instance.ctx2d.clearRect(0, 0, instance.canvas.width, instance.canvas.height);
  } else if (instance.pixi) {
    instance.pixi.sceneRoot.visible = false;
    try {
      instance.pixi.app.renderer.render(instance.pixi.app.stage);
    } catch {
      // ignore if tearing down
    }
  }
}

function stopLoop(instance: LabAtmosphereInstance): void {
  if (instance.rafId) {
    cancelAnimationFrame(instance.rafId);
    instance.rafId = 0;
  }
}

function startLoop(instance: LabAtmosphereInstance): void {
  if (instance.rafId || instance.destroyed || instance.reducedMotionQuery.matches) return;
  if (instance.pixi) {
    instance.pixi.sceneRoot.visible = true;
  }
  instance.lastTimestamp = performance.now();

  const tick = (now: number) => {
    if (instance.destroyed) {
      instance.rafId = 0;
      return;
    }
    if (!shouldRun(instance)) {
      instance.rafId = 0;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - instance.lastTimestamp) / 1000));
    instance.lastTimestamp = now;

    stepSimulation(instance, dt);
    if (instance.mode === 'pixi') {
      renderPixiFrame(instance);
    } else if (instance.mode === 'canvas2d') {
      renderCanvas2DFrame(instance);
    }

    instance.rafId = requestAnimationFrame(tick);
  };

  instance.rafId = requestAnimationFrame(tick);
}

function updateRoomDimensions(instance: LabAtmosphereInstance): void {
  const rect = instance.room.getBoundingClientRect();
  instance.width = Math.max(0, Math.round(rect.width));
  instance.height = Math.max(0, Math.round(rect.height));
  instance.dpr = Math.min(window.devicePixelRatio || 1, 2);
  instance.roomViewHidden = Boolean(instance.roomView?.hidden);
}

function shouldRun(instance: LabAtmosphereInstance): boolean {
  return (
    !instance.destroyed &&
    instance.isIntersecting &&
    !instance.roomViewHidden &&
    instance.width > 0 &&
    instance.height > 0 &&
    !document.hidden &&
    !instance.reducedMotionQuery.matches
  );
}

function syncLifecycle(instance: LabAtmosphereInstance): void {
  if (instance.destroyed) return;
  updateRoomDimensions(instance);

  if (instance.reducedMotionQuery.matches) {
    stopLoop(instance);
    instance.mode = 'reduced';
    clearVisuals(instance);
    return;
  }

  if (!shouldRun(instance)) {
    stopLoop(instance);
    return;
  }

  if (!instance.initialized && !instance.initializing) {
    void initializeRenderer(instance);
    return;
  }

  if (instance.initialized) {
    if (instance.mode === 'reduced') {
      instance.mode = instance.pixi ? 'pixi' : 'canvas2d';
    }
    startLoop(instance);
  }
}

async function initializeRenderer(instance: LabAtmosphereInstance): Promise<void> {
  if (instance.initialized || instance.initializing || instance.destroyed) return;
  if (instance.reducedMotionQuery.matches || instance.width <= 0 || instance.height <= 0) return;

  instance.initializing = true;
  try {
    const PIXI = await import('pixi.js');
    if (instance.destroyed || instance.reducedMotionQuery.matches) return;

    updateRoomDimensions(instance);
    if (instance.width <= 0 || instance.height <= 0) return;

    const app = new PIXI.Application();
    await app.init({
      canvas: instance.canvas,
      width: instance.width,
      height: instance.height,
      backgroundAlpha: 0,
      preference: 'webgpu',
      antialias: true,
      autoDensity: true,
      autoStart: false,
      resolution: instance.dpr,
    });

    if (instance.destroyed || instance.reducedMotionQuery.matches) {
      try {
        app.destroy(
          { removeView: false },
          { children: true, texture: true, textureSource: true }
        );
      } catch {
        // ignore aborted init teardown
      }
      return;
    }

    const sceneRoot = new PIXI.Container();
    sceneRoot.scale.set(instance.width / VIEW_W, instance.height / VIEW_H);

    const glowTexture = PIXI.Texture.from(instance.glowCanvas);
    const makeGlow = (blend: 'add' | 'normal' = 'add') => {
      const s = new PIXI.Sprite(glowTexture);
      s.anchor.set(0.5);
      s.blendMode = blend;
      return s;
    };

    const beamGraphics = new PIXI.Graphics();
    const floorPoolSprite = makeGlow('add');
    const sillRimSprite = makeGlow('add');

    const windowLayer = new PIXI.Container();
    const windowMask = new PIXI.Graphics();
    windowMask.rect(WIN_X, WIN_Y, WIN_W, WIN_H).fill(0xffffff);
    const windowGraphics = new PIXI.Graphics();
    windowLayer.mask = windowMask;
    windowLayer.addChild(windowGraphics);

    const sillLayer = new PIXI.Container();
    const sillMask = new PIXI.Graphics();
    sillMask.rect(WIN_X, 230, WIN_W, SILL_TOP_Y - 230).fill(0xffffff);
    const sillGraphics = new PIXI.Graphics();
    sillLayer.mask = sillMask;
    sillLayer.addChild(sillGraphics);

    const pendantConeSprite = makeGlow('add');
    const pendantHaloSprite = makeGlow('add');
    const deskPoolSprite = makeGlow('add');
    const deskHaloSprite = makeGlow('add');

    const fireflyGlowSprites = instance.fireflies.map(() => makeGlow('add'));
    const particlesGraphics = new PIXI.Graphics();

    sceneRoot.addChild(
      windowMask,
      windowLayer,
      sillMask,
      sillLayer,
      beamGraphics,
      floorPoolSprite,
      sillRimSprite,
      pendantConeSprite,
      pendantHaloSprite,
      deskPoolSprite,
      deskHaloSprite,
      ...fireflyGlowSprites,
      particlesGraphics
    );
    app.stage.addChild(sceneRoot);

    instance.pixi = {
      app,
      sceneRoot,
      glowTexture,
      floorPoolSprite,
      sillRimSprite,
      pendantHaloSprite,
      pendantConeSprite,
      deskHaloSprite,
      deskPoolSprite,
      fireflyGlowSprites,
      beamGraphics,
      windowMask,
      windowGraphics,
      sillMask,
      sillGraphics,
      particlesGraphics,
    };
    instance.mode = 'pixi';
    instance.initialized = true;
    renderPixiFrame(instance);
  } catch {
    if (instance.destroyed) return;
    instance.pixi = null;
    instance.mode = 'canvas2d';
    instance.initialized = true;
    setupCanvas2DContext(instance);
    renderCanvas2DFrame(instance);
  } finally {
    instance.initializing = false;
  }

  if (shouldRun(instance)) {
    startLoop(instance);
  }
}

function createInstance(room: HTMLElement): LabAtmosphereInstance | null {
  const canvas = room.querySelector<HTMLCanvasElement>('[data-room-fx]');
  if (!canvas) return null;

  const roomView = room.closest<HTMLElement>('[data-roomview]');
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const abortController = new AbortController();
  const initialSolar = getCurrentSolarState();

  const instance: LabAtmosphereInstance = {
    room,
    roomView,
    canvas,
    glowCanvas: createGlowCanvas(),
    pixi: null,
    ctx2d: null,
    mode: reducedMotionQuery.matches ? 'reduced' : 'pending',
    width: 0,
    height: 0,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
    solar: initialSolar,
    weights: targetWeightsFor(initialSolar.resolved),
    simTime: 0,
    lastTimestamp: 0,
    motes: seedMotes(),
    fireflies: seedFireflies(),
    boids: seedBoids(),
    bubbles: seedBubbles(),
    stars: seedWindowStars(),
    visitor: {
      kind: Math.random() < 0.5 ? 'theo' : 'scout',
      active: false,
      elapsed: 0,
      duration: 6,
      nextSpawnIn: 7.5 + Math.random() * 4,
      direction: Math.random() < 0.5 ? 1 : -1,
      peekX: 1052,
    },
    isIntersecting: false,
    roomViewHidden: Boolean(roomView?.hidden),
    initialized: false,
    initializing: false,
    destroyed: false,
    rafId: 0,
    abortController,
    intersectionObserver: null as unknown as IntersectionObserver,
    resizeObserver: null,
    mutationObserver: null,
    reducedMotionQuery,
    destroy() {
      if (this.destroyed) return;
      this.destroyed = true;
      stopLoop(this);
      this.intersectionObserver.disconnect();
      this.resizeObserver?.disconnect();
      this.mutationObserver?.disconnect();
      this.abortController.abort();

      if (this.pixi) {
        try {
          this.pixi.app.ticker?.stop?.();
          this.pixi.app.destroy(
            { removeView: false },
            { children: true, texture: true, textureSource: true }
          );
        } catch {
          // Guard against rapid View Transition teardown
        }
        this.pixi = null;
      }
      this.ctx2d = null;
    },
  };

  updateRoomDimensions(instance);

  const { signal } = abortController;

  window.addEventListener(
    'tomfoolery:sky-change',
    (e: Event) => {
      if (instance.destroyed) return;
      const detail = (e as CustomEvent<SkyChangeDetail>).detail;
      if (detail?.solar) {
        instance.solar = detail.solar;
      } else {
        instance.solar = getCurrentSolarState();
      }
    },
    { signal }
  );

  document.addEventListener(
    'visibilitychange',
    () => {
      syncLifecycle(instance);
    },
    { signal }
  );

  if (typeof reducedMotionQuery.addEventListener === 'function') {
    reducedMotionQuery.addEventListener(
      'change',
      () => {
        syncLifecycle(instance);
      },
      { signal }
    );
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.target !== room) continue;
        instance.isIntersecting = entry.isIntersecting;
        syncLifecycle(instance);
      }
    },
    { threshold: 0.02 }
  );
  instance.intersectionObserver = io;
  io.observe(room);

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      if (instance.destroyed) return;
      const prevW = instance.width;
      const prevH = instance.height;
      updateRoomDimensions(instance);

      if (instance.width <= 0 || instance.height <= 0) {
        stopLoop(instance);
        return;
      }

      if (instance.width !== prevW || instance.height !== prevH) {
        if (instance.pixi) {
          try {
            instance.pixi.app.renderer.resize(instance.width, instance.height);
            instance.pixi.sceneRoot.scale.set(
              instance.width / VIEW_W,
              instance.height / VIEW_H
            );
          } catch {
            // ignore resize errors during teardown
          }
        } else if (instance.ctx2d) {
          resizeCanvas2DBacking(instance);
        }
      }

      syncLifecycle(instance);
    });
    ro.observe(room);
    instance.resizeObserver = ro;
  }

  if (roomView && typeof MutationObserver !== 'undefined') {
    const mo = new MutationObserver(() => {
      syncLifecycle(instance);
    });
    mo.observe(roomView, { attributes: true, attributeFilter: ['hidden'] });
    instance.mutationObserver = mo;
  }

  return instance;
}

export function initLabAtmosphere(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  // Prune any detached instances first
  for (const [el, inst] of activeInstances.entries()) {
    if (!el.isConnected) {
      inst.destroy();
      activeInstances.delete(el);
    }
  }

  if (!swapHookBound) {
    swapHookBound = true;
    document.addEventListener('astro:before-swap', destroyLabAtmosphere);
  }

  document.querySelectorAll<HTMLElement>('[data-room]').forEach((room) => {
    if (activeInstances.has(room)) return;
    const inst = createInstance(room);
    if (inst) {
      activeInstances.set(room, inst);
    }
  });
}

export function destroyLabAtmosphere(): void {
  for (const inst of activeInstances.values()) {
    inst.destroy();
  }
  activeInstances.clear();
}
