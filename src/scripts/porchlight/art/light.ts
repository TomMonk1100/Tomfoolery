import { mulberry32 } from '../../lander/rng';
import { STUDY } from '../composition';
import {
  pointsToPath,
  projectPropShadow,
  projectWindow,
  resolveLight,
  withAlpha,
  type Footprint,
  type LightState,
  type PropOffsets,
} from '../lighting';
import { tools } from './materials';
import { shapes, type Paint } from './shapes';

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const rgb = (c: number[]) => `rgb(${c.map((v) => Math.round(v)).join(' ')})`;
/** The dodge colour for this much extra light. */
const gain = (hex: string, amount: number) => rgb(channels(hex).map((v, i) => v * amount * [1, 0.96, 0.8][i]));
const mix = (a: string, b: string, t: number) => {
  const to = channels(b);
  return `#${channels(a).map((v, i) => Math.round(v + (to[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
};

const FLOOR_POLY = 'M0 605L779 490L1600 530V900H0Z';
const TABLE_TOP_POLY = 'M108 585Q107 583 113 582L417 486Q421 485 427 487L772 564Q776 565 771 568L605 673Q602 675 597 673Z';

export const FOOTPRINTS = {
  stool: { cx: 866, cy: 516, rx: 48, ry: 13, height: 118 } satisfies Footprint,
  chair: { cx: 1278, cy: 615, rx: 145, ry: 34, height: 220 } satisfies Footprint,
  cupboard: { cx: 340, cy: 550, rx: 205, ry: 38, height: 230 } satisfies Footprint,
  mug: { cx: 699, cy: 598, rx: 26, ry: 8, height: 78 } satisfies Footprint,
} as const;

function drawShadowPoly(
  ctx: CanvasRenderingContext2D,
  footprint: Footprint,
  light: LightState,
  offset = { x: 0, y: 0 },
  color = '#2b1d31',
  scaleOpacity = 1,
) {
  const { fill, oval } = shapes(ctx);
  const { polygon, cx, cy, rx, ry, opacity } = projectPropShadow(footprint, light, offset);
  fill(withAlpha(color, opacity * scaleOpacity), pointsToPath(polygon));
  oval(withAlpha(color, opacity * 0.34 * scaleOpacity), cx, cy, rx, ry, 0);
}

/** Projects window sunlight/moonlight onto plaster walls and floorboards, plus dynamic prop floor shadows. */
export const paintRoomLight = (
  ctx: CanvasRenderingContext2D,
  light: LightState = resolveLight(),
  props: PropOffsets = {},
) => {
  const { fill, wash } = shapes(ctx);
  const { dryBrush } = tools(ctx);
  const proj = projectWindow(light);
  const random = mulberry32(STUDY.seed + 10);

  // 1. Projected window sunlight strips on back/left plaster wall
  if (light.sunStrength > 0.02) {
    ctx.save();
    const wallPath = new Path2D(proj.wallStrips.map(pointsToPath).join(' '));
    ctx.clip(wallPath);
    ctx.globalCompositeOperation = 'color-dodge';
    fill(
      wash(814, 254, 98, -2, gain(light.sunFill, 0.36 * light.sunStrength), gain(light.sunEdge, 0.56 * light.sunStrength)),
      proj.wallStrips.slice(0, 3).map(pointsToPath).join(' '),
    );
    fill(gain(light.sunEdge, 0.4 * light.sunStrength), pointsToPath(proj.wallStrips[3]));
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 140; i++) {
      const x = i < 100 ? 809 + random() * 98 : random() * 114;
      const y = i < 100 ? random() * 243 + 126 : random() * 99 + 348;
      dryBrush(
        139 + i,
        i % 3 ? withAlpha(light.sunEdge, 0.14 * light.sunStrength) : withAlpha(light.shadowTint, 0.14),
        x,
        y,
        11 + random() * 15,
        4,
        -1.3,
      );
    }
    ctx.restore();
  }

  // Subtle cool moonlit wash grazing the back wall right next to the window at night
  if (light.moonStrength > 0.02) {
    ctx.save();
    const moonWall = new Path2D('M808 110L915 110L915 395L808 395Z');
    ctx.clip(moonWall);
    fill(
      wash(808, 250, 108, 0, withAlpha('#6c84bd', 0), withAlpha('#8ba8e0', 0.22 * light.moonStrength)),
      'M808 110L915 110L915 395L808 395Z',
    );
    ctx.restore();
  }

  // 2. Floor light projection clipped cleanly to room floorboards polygon
  ctx.save();
  ctx.clip(new Path2D(FLOOR_POLY));

  if (light.sunStrength > 0.02) {
    // Soft warm bounce light reflected back into the surrounding shadows
    // (dodging with a colour multiplies what is already painted, as real light does).
    ctx.save();
    ctx.globalCompositeOperation = 'color-dodge';
    ctx.translate(869 - light.floorShear * 0.35, 730);
    ctx.rotate(-0.46);
    ctx.scale(660, 270);
    const bounce = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    bounce.addColorStop(0, gain(light.bounceColor, 0.3 * light.sunStrength));
    bounce.addColorStop(0.55, gain(light.bounceColor, 0.2 * light.sunStrength));
    bounce.addColorStop(1, '#000000');
    ctx.fillStyle = bounce;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();

    const quadPath = pointsToPath(proj.quad);
    const panes = new Path2D('M0 0H1600V940H0Z ' + proj.mullions.map(pointsToPath).join(' '));
    const rails = new Path2D('M0 0H1600V940H0Z ' + proj.rails.map(pointsToPath).join(' '));

    ctx.save();
    ctx.clip(new Path2D(quadPath));
    ctx.clip(panes, 'evenodd');
    ctx.clip(rails, 'evenodd');

    // The boards and the rug keep their own grain and colour, only brighter.
    ctx.globalCompositeOperation = 'color-dodge';
    fill(
      wash(
        560, 900, 560, -350,
        gain(mix(light.sunFill, light.bounceColor, 0.45), 0.6 * light.sunStrength),
        gain(light.sunFill, 0.62 * light.sunStrength),
        gain(light.sunOverlay, 0.62 * light.sunStrength),
      ),
      quadPath,
    );
    ctx.globalCompositeOperation = 'source-over';
    fill(withAlpha(light.sunFill, 0.1 * light.sunStrength), quadPath);
    for (let i = 0; i < 14; i++) {
      dryBrush(
        555 + i,
        withAlpha(light.sunEdge, 0.22 * light.sunStrength),
        777 + i * 23 - light.floorShear * 0.28,
        755 - i * 12,
        85,
        8,
        -0.87,
      );
    }
    for (const edge of [panes, rails, new Path2D(quadPath)]) {
      ctx.lineWidth = 5;
      ctx.strokeStyle = withAlpha('#8f4430', 0.16 * light.sunStrength);
      ctx.stroke(edge);
    }
    ctx.restore();
  }

  // Subtle cool moonlit floor window rectangle at night
  if (light.moonStrength > 0.02) {
    ctx.save();
    const moonQuad = 'M960 520L1385 552L1160 800L720 755Z';
    const moonPanes = new Path2D('M0 0H1600V940H0Z M1088 525L1108 527L885 772L856 769Z M1212 536L1234 538L1018 784L988 781Z');
    const moonRails = new Path2D('M0 0H1600V940H0Z M850 618L1308 654L1298 669L840 633Z');
    ctx.clip(new Path2D(moonQuad));
    ctx.clip(moonPanes, 'evenodd');
    ctx.clip(moonRails, 'evenodd');
    fill(
      wash(1090, 520, -140, 260, withAlpha('#9fb9ee', 0.22 * light.moonStrength), withAlpha('#5e76a8', 0.04 * light.moonStrength)),
      moonQuad,
    );
    ctx.restore();
  }

  // 3. Dynamic grounded directional floor shadows for movable props
  // Chair shadow is rendered inside the chair plane so it tracks chairOffset on narrow viewports.
  drawShadowPoly(ctx, FOOTPRINTS.cupboard, light, { x: 0, y: 0 }, light.shadowTint, 0.55);
  drawShadowPoly(ctx, FOOTPRINTS.stool, light, props.stool, light.shadowTint, 0.92);
  ctx.restore();
};

/** Draws the chair's dynamic floor shadow inside chair-local room space so it moves with camera.chairOffset. */
export const paintChairShadow = (
  ctx: CanvasRenderingContext2D,
  light: LightState = resolveLight(),
  offset = { x: 0, y: 0 },
) => {
  drawShadowPoly(
    ctx,
    { cx: 1278, cy: 615, rx: 138, ry: 32, height: 158 },
    light,
    offset,
    light.shadowTint,
    0.88,
  );
};

/** Projects dynamic window bars onto the wooden tabletop (called inside table.ts slab()). */
export const paintTableLight = (ctx: CanvasRenderingContext2D, light: LightState = resolveLight()) => {
  const { fill, wash } = shapes(ctx);
  const { dryBrush } = tools(ctx);
  const proj = projectWindow(light);

  ctx.save();
  ctx.clip(new Path2D(TABLE_TOP_POLY));

  if (light.sunStrength > 0.02) {
    const barsPath = proj.tableBars.map(pointsToPath).join(' ');
    ctx.globalCompositeOperation = 'color-dodge';
    fill(
      wash(
        461, 493, 92, 140,
        gain(light.sunOverlay, 0.42 * light.sunStrength),
        gain(light.sunFill, 0.5 * light.sunStrength),
        gain(mix(light.sunFill, light.bounceColor, 0.5), 0.52 * light.sunStrength),
      ),
      barsPath,
    );
    ctx.globalCompositeOperation = 'source-over';
    for (const [x, y, length] of [
      [219, 604, 172],
      [357, 545, 156],
      [436, 651, 126],
      [523, 617, 167],
      [605, 666, 189],
    ]) {
      dryBrush(
        x,
        withAlpha(light.sunEdge, 0.28 * light.sunStrength),
        x - light.floorShear * 0.15,
        y,
        length,
        11,
        -0.48,
      );
    }
  }

  // Warm overhead evening lamp pool across the worktop & sourdough area
  if (light.lampStrength > 0.02) {
    const grad = ctx.createRadialGradient(585, 535, 18, 560, 565, 340);
    grad.addColorStop(0, withAlpha(light.lampColor, 0.44 * light.lampStrength));
    grad.addColorStop(0.5, withAlpha('#ff9f4e', 0.22 * light.lampStrength));
    grad.addColorStop(1, withAlpha('#ff9f4e', 0));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 450, 820, 260);
  }

  ctx.restore();
};

/**
 * Full-room cool fill, warm edges, depth separation, and evening lamp pool.
 * Protects Robin's skin and the sourdough boule so both remain clearly distinct at night.
 */
export const paintAtmosphere = (ctx: CanvasRenderingContext2D, light: LightState = resolveLight()) => {
  ctx.save();

  // 1. Subtle cool fill & depth separation in corners away from the window / focal area
  const coolAlpha = 0.14 + light.nightWeight * 0.48 + light.dawnWeight * 0.08;
  const cornerGrad = ctx.createRadialGradient(740, 420, 240, 780, 450, 960);
  cornerGrad.addColorStop(0, withAlpha(light.coolFill, 0));
  cornerGrad.addColorStop(0.62, withAlpha(light.coolFill, coolAlpha * 0.34));
  cornerGrad.addColorStop(1, withAlpha(light.coolFill, coolAlpha));
  ctx.fillStyle = cornerGrad;
  ctx.fillRect(0, 0, 1600, 900);

  // 2. Ambient night/twilight veil with soft radial clearings around Robin's face, boule, and cat
  if (light.nightWeight > 0.02) {
    const nightTint = ctx.createRadialGradient(640, 430, 80, 740, 450, 880);
    nightTint.addColorStop(0, withAlpha(light.shadowTint, 0.08 * light.nightWeight));
    nightTint.addColorStop(0.45, withAlpha(light.shadowTint, 0.34 * light.nightWeight));
    nightTint.addColorStop(1, withAlpha(light.shadowTint, 0.56 * light.nightWeight));
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = nightTint;
    ctx.fillRect(0, 0, 1600, 900);
    ctx.globalCompositeOperation = 'source-over';

    // Gentle cool moonlight depth veil drifting over the distant back wall corner (left & far right)
    const haze = ctx.createLinearGradient(0, 0, 0, 520);
    haze.addColorStop(0, withAlpha(light.depthHaze, 0.24 * light.nightWeight));
    haze.addColorStop(1, withAlpha(light.depthHaze, 0));
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, 1600, 520);
  }

  // 3. Soft warm dawn morning crisp edge glow near the window frame
  if (light.dawnWeight > 0.05) {
    const dawnGlow = ctx.createRadialGradient(1140, 220, 40, 1080, 290, 520);
    dawnGlow.addColorStop(0, withAlpha(light.sunEdge, 0.14 * light.dawnWeight));
    dawnGlow.addColorStop(0.55, withAlpha('#ffd1b0', 0.06 * light.dawnWeight));
    dawnGlow.addColorStop(1, withAlpha('#ffd1b0', 0));
    ctx.fillStyle = dawnGlow;
    ctx.fillRect(500, 0, 1100, 700);
  }

  // 4. Evening lamp radial pool (active during dusk tail and full night)
  if (light.lampStrength > 0.02) {
    const pool = ctx.createRadialGradient(625, 390, 24, 625, 455, 560);
    pool.addColorStop(0, withAlpha('#ffe0a6', 0.28 * light.lampStrength));
    pool.addColorStop(0.32, withAlpha(light.lampColor, 0.20 * light.lampStrength));
    pool.addColorStop(0.7, withAlpha('#e08a46', 0.08 * light.lampStrength));
    pool.addColorStop(1, withAlpha('#e08a46', 0));
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, 1600, 900);

    // Extra subtle warm rim/key on Robin's face so skin stays lively & clear at night
    const faceLift = ctx.createRadialGradient(736, 282, 8, 736, 282, 74);
    faceLift.addColorStop(0, withAlpha('#ffd9aa', 0.24 * light.lampStrength));
    faceLift.addColorStop(0.55, withAlpha('#ffb972', 0.09 * light.lampStrength));
    faceLift.addColorStop(1, withAlpha('#ffb972', 0));
    ctx.fillStyle = faceLift;
    ctx.fillRect(650, 200, 180, 170);

    // Subtle golden crust bounce keeps the sourdough darker/richer than Robin's warm peach skin
    const breadLift = ctx.createRadialGradient(586, 526, 10, 586, 526, 86);
    breadLift.addColorStop(0, withAlpha('#e09348', 0.14 * light.lampStrength));
    breadLift.addColorStop(0.6, withAlpha('#a65424', 0.08 * light.lampStrength));
    breadLift.addColorStop(1, withAlpha('#a65424', 0));
    ctx.fillStyle = breadLift;
    ctx.fillRect(490, 435, 195, 180);

    // Very soft warm bounce near the sleeping tabby so it stays readable across the room
    const catLift = ctx.createRadialGradient(1265, 480, 12, 1265, 480, 125);
    catLift.addColorStop(0, withAlpha('#ffcb80', 0.14 * light.lampStrength));
    catLift.addColorStop(1, withAlpha('#ffcb80', 0));
    ctx.fillStyle = catLift;
    ctx.fillRect(1130, 350, 270, 260);

    ctx.globalCompositeOperation = 'source-over';
  }

  ctx.restore();
};

export const roomLight: Paint = (ctx) => paintRoomLight(ctx, resolveLight(), {});
export const atmosphere: Paint = (ctx) => paintAtmosphere(ctx, resolveLight());
