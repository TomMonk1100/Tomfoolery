import type { BaskerEntity, ChaosStage, LizardTellType, PatronOrder, PatronProfile } from '../types';

export interface VisualPatronSlot {
  patron: PatronProfile;
  x: number;
  y: number;
  seatKind: 'booth' | 'stool';
  scale: number;
  activeTell: LizardTellType | null;
  tellRemaining: number;
  startleTimer: number;
  sipPhase: number;
}

export interface PatronHitBox {
  patronId: string;
  x: number;
  y: number;
  r: number;
}

export interface BaskerHitBox {
  baskerId: string;
  x: number;
  y: number;
  r: number;
}

export interface OrderHitBox {
  orderId: string;
  patronId: string;
  x: number;
  y: number;
  r: number;
  item: PatronOrder['item'];
}

export interface PatronsRenderState {
  nowSec: number;
  thermalMode: boolean;
  sunlampCount: number;
  comboOverdrive: boolean;
  chaosStage?: ChaosStage;
  horseActive?: boolean;
}

const BASKER_POSITIONS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 92, y: 348 },
  { x: 205, y: 356 },
  { x: 332, y: 356 },
  { x: 458, y: 352 },
  { x: 868, y: 348 }
];

type CollarStyle = 'scarf' | 'lapels' | 'knit' | 'zip';
type HairStyle = 'waves' | 'bun' | 'curls' | 'swept' | 'parted';
type LoFiPose = 'newspaper' | 'laptop' | 'cradle_mug' | 'window_gaze';

interface PatronStyleTraits {
  collar: CollarStyle;
  hair: HairStyle;
  hairColor: string;
  holdsFood: boolean;
  pose: LoFiPose;
}

const DEFAULT_TRAITS: PatronStyleTraits = {
  collar: 'lapels',
  hair: 'parted',
  hairColor: '#2d1c14',
  holdsFood: false,
  pose: 'cradle_mug'
};

const PATRON_TRAIT_MAP: Readonly<Record<string, PatronStyleTraits>> = {
  artie_choke: { collar: 'lapels', hair: 'parted', hairColor: '#36261a', holdsFood: false, pose: 'newspaper' },
  sandy_scales: { collar: 'knit', hair: 'waves', hairColor: '#5c3a21', holdsFood: false, pose: 'cradle_mug' },
  iggy_iguana: { collar: 'zip', hair: 'swept', hairColor: '#243022', holdsFood: false, pose: 'newspaper' },
  veronica_iper: { collar: 'scarf', hair: 'bun', hairColor: '#231829', holdsFood: false, pose: 'window_gaze' },
  shelly_carr: { collar: 'knit', hair: 'waves', hairColor: '#2c221e', holdsFood: false, pose: 'cradle_mug' },
  carl_chameleon: { collar: 'lapels', hair: 'parted', hairColor: '#4a3c28', holdsFood: false, pose: 'laptop' },
  basil_isk: { collar: 'zip', hair: 'swept', hairColor: '#4c2617', holdsFood: true, pose: 'laptop' },
  gator_greg: { collar: 'zip', hair: 'swept', hairColor: '#1f2624', holdsFood: false, pose: 'newspaper' },
  geoffrey_gecko: { collar: 'knit', hair: 'curls', hairColor: '#694418', holdsFood: true, pose: 'window_gaze' },
  python_pam: { collar: 'scarf', hair: 'curls', hairColor: '#3b2416', holdsFood: false, pose: 'laptop' },
  monitor_mark: { collar: 'lapels', hair: 'parted', hairColor: '#24292e', holdsFood: false, pose: 'laptop' },
  tuatara_tina: { collar: 'scarf', hair: 'waves', hairColor: '#1d1c33', holdsFood: true, pose: 'cradle_mug' }
};

const STARTLE_BLIPS: readonly string[] = [
  'Ahem!',
  'Nice rain!',
  'Totally human!',
  'Warm mug!',
  'Just blinking!'
];

/** Returns screen coordinates for a Basker booth slot. */
export function getBaskerPosition(slotIndex: number): { x: number; y: number } {
  const count = BASKER_POSITIONS.length;
  const idx = ((Math.floor(slotIndex) % count) + count) % count;
  const pos = BASKER_POSITIONS[idx];
  return pos ? { x: pos.x, y: pos.y } : { x: 92, y: 348 };
}

/** Renders all café patrons, Baskers, and active order bubbles, returning hitboxes. */
export function drawPatronsAndBaskers(
  ctx: CanvasRenderingContext2D,
  slots: VisualPatronSlot[],
  baskers: BaskerEntity[],
  orders: PatronOrder[],
  state: PatronsRenderState
): { tellHits: PatronHitBox[]; baskerHits: BaskerHitBox[]; orderHits: OrderHitBox[] } {
  const tellHits: PatronHitBox[] = [];
  const baskerHits: BaskerHitBox[] = [];
  const orderHits: OrderHitBox[] = [];

  for (const slot of slots) {
    drawSinglePatron(ctx, slot, state);
    if (slot.activeTell !== null) {
      tellHits.push({
        patronId: slot.patron.id,
        x: slot.x,
        y: slot.y - 16 * slot.scale,
        r: 36
      });
    }
  }

  for (const basker of baskers) {
    const pos = getBaskerPosition(basker.boothSlot);
    drawSingleBasker(ctx, basker, pos.x, pos.y, state);
    baskerHits.push({
      baskerId: basker.id,
      x: pos.x,
      y: pos.y,
      r: 34
    });
  }

  let fallbackIndex = 0;
  for (const order of orders) {
    const matchedSlot = slots.find((s) => s.patron.id === order.patronId);
    let anchorX: number;
    let anchorY: number;
    let scale = 1;

    if (matchedSlot) {
      anchorX = matchedSlot.x;
      anchorY = matchedSlot.y;
      scale = matchedSlot.scale;
    } else {
      anchorX = 180 + (fallbackIndex % 3) * 86;
      anchorY = 312;
      fallbackIndex += 1;
    }

    const bx = clamp(anchorX, 46, 914);
    const by = clamp(anchorY - 82 * scale, 42, 278);

    drawOrderBubble(ctx, order, bx, by, anchorX, anchorY - 48 * scale, state.nowSec);
    orderHits.push({
      orderId: order.id,
      patronId: order.patronId,
      x: bx,
      y: by,
      r: 26,
      item: order.item
    });
  }

  return { tellHits, baskerHits, orderHits };
}

function resolveChaosStage(state: PatronsRenderState): { chaosStage: ChaosStage; horseActive: boolean } {
  const horseActive = Boolean(state.horseActive) || (state.chaosStage ?? 0) >= 4;
  const chaosStage: ChaosStage = horseActive ? 4 : (state.chaosStage ?? 0);
  return { chaosStage, horseActive };
}

function drawSinglePatron(
  ctx: CanvasRenderingContext2D,
  slot: VisualPatronSlot,
  state: PatronsRenderState
): void {
  const { patron, x, y, seatKind, scale, activeTell, startleTimer, sipPhase } = slot;
  const { nowSec, thermalMode, sunlampCount, comboOverdrive } = state;
  const { chaosStage, horseActive } = resolveChaosStage(state);
  const traits = PATRON_TRAIT_MAP[patron.id] ?? DEFAULT_TRAITS;
  const baseDir = inferFacing(slot);
  const dir: 1 | -1 = traits.pose === 'window_gaze' && !horseActive ? -1 : baseDir;

  const startleHop =
    startleTimer > 0
      ? -Math.abs(Math.sin(startleTimer * Math.PI * 3.2)) * Math.min(1, startleTimer * 2.2) * 14
      : 0;
  const startleTilt = startleTimer > 0 ? Math.sin(startleTimer * 28) * 0.045 : 0;

  // Stage 4: joyful beat bobbing
  const beatBounce = horseActive ? -Math.abs(Math.sin(nowSec * 7.2 + sipPhase)) * 5.2 : 0;
  const beatSway = horseActive ? Math.sin(nowSec * 3.6 + sipPhase) * 0.075 : 0;

  const breathY = Math.sin(nowSec * 2.05 + sipPhase) * 1.35 + (traits.pose === 'laptop' && !horseActive ? 1.6 : 0);
  const headBob = Math.sin(nowSec * 1.55 + sipPhase * 1.25) * 1.5;
  const headY = -37 + headBob + (traits.pose === 'laptop' && !horseActive ? 2.2 : 0);

  // Stage 1-2: subtle inquisitive reptilian head tilt
  const inquisitiveTilt =
    chaosStage >= 1 && chaosStage <= 2 ? computeInquisitiveHeadTilt(nowSec, sipPhase, chaosStage) : 0;

  const rimIntensity = Math.min(0.7, 0.28 + sunlampCount * 0.045 + (comboOverdrive ? 0.16 : 0));

  ctx.save();
  ctx.translate(x, y + startleHop + beatBounce);
  ctx.scale(scale, scale);
  ctx.rotate(startleTilt + beatSway);

  // Stage 1+: translucent shed-skin scarf draped casually on booth back
  if (chaosStage >= 1 && seatKind === 'booth') {
    drawShedSkinBoothScarf(ctx, dir, nowSec, sipPhase);
  }

  // Ambient contact shadows on booth cushion / stool & table surface
  drawSeatAndTableShadows(ctx, seatKind, traits.pose, dir, horseActive);

  // Combo overdrive or Stage 4 celebration warm aura behind character
  if (comboOverdrive || horseActive) {
    const auraAlpha = (horseActive ? 0.19 : 0.12) + Math.sin(nowSec * 5 + sipPhase) * 0.05;
    const aura = ctx.createRadialGradient(0, -14, 8, 0, -14, 44);
    aura.addColorStop(0, horseActive ? `rgba(253, 224, 71, ${auraAlpha})` : `rgba(255, 200, 110, ${auraAlpha})`);
    aura.addColorStop(1, 'rgba(255, 200, 110, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -14, 44, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stage 2: casual rhythmic tail tapping on the floor
  if (chaosStage === 2 && activeTell !== 'tail_peek') {
    drawStage2FloorTailTap(ctx, patron.scaleColor, dir, nowSec, sipPhase);
  }

  // Stage 3 & Stage 4: relaxed swaying scaly tail
  if (chaosStage >= 3) {
    drawRelaxedSwayingTail(ctx, patron.scaleColor, dir, nowSec, sipPhase, horseActive);
  }

  // Subtle Stage 0-2 tail_peek tell curling gently out beneath the seat
  if (activeTell === 'tail_peek' && chaosStage < 3) {
    drawSubtleTailPeek(ctx, patron.scaleColor, seatKind, dir, nowSec);
  }

  // Stage 2 subtle hairline rim cue (zero ring in Stage 0-1)
  if (activeTell !== null && chaosStage === 2) {
    drawHairlineTellRim(ctx, nowSec);
  }

  // Back hair layer (human disguise stages 0-3)
  if (!horseActive) {
    drawBackHair(ctx, traits, patron.hatStyle, dir, headY);
  }

  // Multi-tone coat / sweater torso with natural pose lean
  drawPatronTorso(ctx, patron, traits, dir, breathY, rimIntensity, horseActive);

  // Subtle scale_shimmer tell ONLY along sunlit neck/collarbone edge
  if (activeTell === 'scale_shimmer' && !horseActive) {
    drawNeckScaleShimmer(ctx, dir, headY, breathY, patron.scaleColor, nowSec);
  }

  // Head assembly (tilted inquisitively in Stage 1-2)
  ctx.save();
  ctx.translate(0, headY + 12);
  ctx.rotate(inquisitiveTilt);
  ctx.translate(0, -(headY + 12));

  if (horseActive) {
    drawFullLizardHead(ctx, patron, dir, headY, startleTimer, rimIntensity, nowSec, sipPhase);
  } else {
    // Stage 3: stylish reptilian head crest behind head/hat
    if (chaosStage >= 3) {
      drawReptilianHeadCrest(ctx, patron.scaleColor, dir, headY, nowSec);
    }

    drawPatronHead(ctx, patron, traits, dir, headY, breathY, startleTimer, rimIntensity, nowSec, chaosStage);

    if (activeTell === 'tongue_flick') {
      drawSubtleTongueFlick(ctx, dir, headY + 7.5, nowSec, sipPhase);
    }

    drawPatronEyes(
      ctx,
      patron,
      traits,
      dir,
      headY,
      activeTell,
      startleTimer,
      nowSec,
      sipPhase,
      chaosStage
    );

    if (patron.glasses) {
      drawRoundGlasses(ctx, dir, headY - 2);
    }

    drawFrontHairAndHat(ctx, patron, traits, dir, headY);
  }
  ctx.restore();

  // Natural asymmetrical lo-fi poses & drinks (or celebratory mug waving in Stage 4)
  if (horseActive) {
    drawCelebrationMugArm(ctx, patron, traits, dir, breathY, sipPhase, nowSec);
  } else {
    drawLoFiPosePropsAndArms(ctx, patron, traits, dir, headY, breathY, sipPhase, nowSec);
  }

  // Charming comic speech blip when a tell was just caught
  if (startleTimer > 0) {
    drawCaughtSpeechBlip(ctx, patron.id, headY, startleTimer);
  }

  // Thermal / Veil-Slip X-Ray overlay
  if (thermalMode) {
    drawPatronThermalXray(ctx, dir, headY, breathY, patron.scaleColor, nowSec, activeTell !== null);
  }

  ctx.restore();
}

function computeInquisitiveHeadTilt(nowSec: number, sipPhase: number, chaosStage: ChaosStage): number {
  const period = 4.6;
  const phase = (nowSec * 0.85 + sipPhase * 1.7) % period;
  if (phase > 1.35) return 0;
  const env = Math.sin((phase / 1.35) * Math.PI);
  const strength = chaosStage === 2 ? 0.14 : 0.095;
  return env * strength * (Math.sin(sipPhase * 3.1) >= 0 ? 1 : -1);
}

function drawSeatAndTableShadows(
  ctx: CanvasRenderingContext2D,
  seatKind: 'booth' | 'stool',
  pose: LoFiPose,
  dir: 1 | -1,
  horseActive: boolean
): void {
  // Primary seated contact shadow on booth cushion / stool
  const width = seatKind === 'booth' ? 30 : 23;
  const seatShadow = ctx.createRadialGradient(0, 32, 3, 0, 32, width);
  seatShadow.addColorStop(0, 'rgba(12, 6, 3, 0.52)');
  seatShadow.addColorStop(0.65, 'rgba(12, 6, 3, 0.22)');
  seatShadow.addColorStop(1, 'rgba(12, 6, 3, 0)');
  ctx.fillStyle = seatShadow;
  ctx.beginPath();
  ctx.ellipse(0, 32.5, width, 8.2, 0, 0, Math.PI * 2);
  ctx.fill();

  if (seatKind === 'stool') {
    ctx.fillStyle = '#3b2416';
    roundedRectPath(ctx, -18, 29, 36, 6, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 210, 145, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-15, 30);
    ctx.lineTo(15, 30);
    ctx.stroke();
  }

  // Ambient contact shadow on table/counter surface under hands/mug/laptop/newspaper
  if (!horseActive) {
    const propX = pose === 'cradle_mug' ? dir * 4 : dir * 13;
    const propW = pose === 'laptop' ? 16 : pose === 'newspaper' ? 15 : 12;
    const tableShadow = ctx.createRadialGradient(propX, 26.5, 2, propX, 26.5, propW);
    tableShadow.addColorStop(0, 'rgba(14, 7, 4, 0.36)');
    tableShadow.addColorStop(1, 'rgba(14, 7, 4, 0)');
    ctx.fillStyle = tableShadow;
    ctx.beginPath();
    ctx.ellipse(propX, 26.5, propW, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawShedSkinBoothScarf(
  ctx: CanvasRenderingContext2D,
  dir: 1 | -1,
  nowSec: number,
  sipPhase: number
): void {
  const flutter = Math.sin(nowSec * 1.4 + sipPhase) * 0.9;
  const side = -dir;
  ctx.save();
  ctx.globalAlpha = 0.56;

  // Translucent papery shed-skin strip draped over booth back
  const skinGrad = ctx.createLinearGradient(side * 12, -18, side * 26, 22);
  skinGrad.addColorStop(0, 'rgba(235, 228, 204, 0.72)');
  skinGrad.addColorStop(0.5, 'rgba(210, 206, 182, 0.48)');
  skinGrad.addColorStop(1, 'rgba(182, 184, 158, 0.18)');

  ctx.fillStyle = skinGrad;
  ctx.beginPath();
  ctx.moveTo(side * 13, -15);
  ctx.quadraticCurveTo(side * 22, -16, side * 24, -4);
  ctx.quadraticCurveTo(side * 25 + flutter, 10, side * 21 + flutter, 22);
  ctx.lineTo(side * 15 + flutter * 0.6, 20);
  ctx.quadraticCurveTo(side * 18, 6, side * 14, -10);
  ctx.closePath();
  ctx.fill();

  // Faint diamond scale mesh lines on shed skin
  ctx.strokeStyle = 'rgba(250, 245, 224, 0.5)';
  ctx.lineWidth = 0.7;
  for (let i = 0; i < 4; i += 1) {
    const sy = -8 + i * 7;
    const sx = side * (19.5 + i * 0.3) + flutter * (i / 4);
    ctx.beginPath();
    ctx.moveTo(sx, sy - 2.2);
    ctx.lineTo(sx + 2.1, sy);
    ctx.lineTo(sx, sy + 2.2);
    ctx.lineTo(sx - 2.1, sy);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

function drawPatronTorso(
  ctx: CanvasRenderingContext2D,
  patron: PatronProfile,
  traits: PatronStyleTraits,
  dir: 1 | -1,
  breathY: number,
  rimIntensity: number,
  horseActive: boolean
): void {
  const leanX = !horseActive && (traits.pose === 'newspaper' || traits.pose === 'laptop') ? dir * 2.4 : 0;
  const leftDrop = traits.pose === 'window_gaze' ? 1.5 : -0.8;
  const rightDrop = traits.pose === 'window_gaze' ? -1.2 : 1.0;

  const coatGrad = ctx.createLinearGradient(-23, -22 + breathY, 22, 34);
  coatGrad.addColorStop(0, shadeHex(patron.coatColor, 26));
  coatGrad.addColorStop(0.38, shadeHex(patron.coatColor, 6));
  coatGrad.addColorStop(0.75, patron.coatColor);
  coatGrad.addColorStop(1, shadeHex(patron.coatColor, -34));

  // Main asymmetrical sloped coat silhouette
  ctx.fillStyle = coatGrad;
  ctx.beginPath();
  ctx.moveTo(-22, 33);
  ctx.bezierCurveTo(-23, 10 + breathY, -21 + leanX * 0.5, -8 + breathY + leftDrop, -14 + leanX, -15 + breathY + leftDrop);
  ctx.quadraticCurveTo(leanX, -21 + breathY, 14 + leanX, -15 + breathY + rightDrop);
  ctx.bezierCurveTo(21 + leanX * 0.5, -8 + breathY + rightDrop, 23, 10 + breathY, 22, 33);
  ctx.quadraticCurveTo(0, 36.5, -22, 33);
  ctx.closePath();
  ctx.fill();

  // Multi-tone fabric shadow pocket on shaded side
  ctx.fillStyle = 'rgba(18, 9, 5, 0.14)';
  ctx.beginPath();
  ctx.moveTo(dir * 2 + leanX, -14 + breathY);
  ctx.quadraticCurveTo(dir * 16 + leanX * 0.4, -2 + breathY, dir * 18, 33);
  ctx.lineTo(dir * 22, 33);
  ctx.bezierCurveTo(dir * 23, 10 + breathY, dir * 21, -8 + breathY, dir * 14 + leanX, -15 + breathY);
  ctx.closePath();
  ctx.fill();

  // Soft sweater/coat drape folds & collarbone crease
  ctx.strokeStyle = shadeHex(patron.coatColor, -42);
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-14 + leanX * 0.5, 4 + breathY);
  ctx.quadraticCurveTo(-11, 17 + breathY, -14.5, 31.5);
  ctx.moveTo(14 + leanX * 0.5, 5 + breathY);
  ctx.quadraticCurveTo(11.5, 18 + breathY, 15, 31.5);
  ctx.moveTo(-8 + leanX, -7 + breathY);
  ctx.quadraticCurveTo(leanX, -3 + breathY, 9 + leanX, -6 + breathY);
  ctx.stroke();

  // Subtle fabric highlight fold near lit shoulder
  ctx.strokeStyle = shadeHex(patron.coatColor, 30);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-16 + leanX * 0.6, -9 + breathY);
  ctx.quadraticCurveTo(-13, 3 + breathY, -15.5, 15 + breathY);
  ctx.stroke();

  // Hand-inked outer coat contour
  ctx.strokeStyle = 'rgba(22, 12, 8, 0.54)';
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.moveTo(-22, 33);
  ctx.bezierCurveTo(-23, 10 + breathY, -21 + leanX * 0.5, -8 + breathY + leftDrop, -14 + leanX, -15 + breathY + leftDrop);
  ctx.quadraticCurveTo(leanX, -21 + breathY, 14 + leanX, -15 + breathY + rightDrop);
  ctx.bezierCurveTo(21 + leanX * 0.5, -8 + breathY + rightDrop, 23, 10 + breathY, 22, 33);
  ctx.stroke();

  // Warm amber rim-light along top-left shoulder
  ctx.strokeStyle = `rgba(255, 214, 138, ${rimIntensity})`;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(-20.5, 20 + breathY * 0.5);
  ctx.bezierCurveTo(-20, 4 + breathY, -18 + leanX * 0.5, -9 + breathY + leftDrop, -10.5 + leanX, -16 + breathY + leftDrop);
  ctx.stroke();

  // Collar / scarf / lapel layer
  drawCollarDetail(ctx, patron, traits.collar, breathY, leanX);
}

function drawCollarDetail(
  ctx: CanvasRenderingContext2D,
  patron: PatronProfile,
  collar: CollarStyle,
  breathY: number,
  leanX: number
): void {
  const accentDark = shadeHex(patron.accentColor, -26);
  const accentLight = shadeHex(patron.accentColor, 20);

  if (collar === 'scarf') {
    const scarfGrad = ctx.createLinearGradient(-12 + leanX, -16 + breathY, 12 + leanX, -2 + breathY);
    scarfGrad.addColorStop(0, accentLight);
    scarfGrad.addColorStop(0.55, patron.accentColor);
    scarfGrad.addColorStop(1, accentDark);

    ctx.fillStyle = scarfGrad;
    ctx.beginPath();
    ctx.moveTo(-12 + leanX, -16 + breathY);
    ctx.quadraticCurveTo(leanX, -8 + breathY, 12 + leanX, -16 + breathY);
    ctx.quadraticCurveTo(13 + leanX, -7 + breathY, 7 + leanX, -3 + breathY);
    ctx.quadraticCurveTo(leanX, -1 + breathY, -8 + leanX, -4 + breathY);
    ctx.quadraticCurveTo(-13 + leanX, -9 + breathY, -12 + leanX, -16 + breathY);
    ctx.closePath();
    ctx.fill();

    // Soft fold shadow under scarf wrap
    ctx.strokeStyle = accentDark;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-9 + leanX, -10 + breathY);
    ctx.quadraticCurveTo(leanX, -6 + breathY, 9 + leanX, -10 + breathY);
    ctx.stroke();

    // Scarf tail
    ctx.fillStyle = accentDark;
    roundedRectPath(ctx, -7 + leanX, -6 + breathY, 8, 19, 3);
    ctx.fill();
    ctx.fillStyle = accentLight;
    ctx.fillRect(-5.5 + leanX, -4 + breathY, 2, 14);
    return;
  }

  if (collar === 'knit') {
    const knitGrad = ctx.createLinearGradient(-9.5 + leanX, -20 + breathY, 9.5 + leanX, -12 + breathY);
    knitGrad.addColorStop(0, accentLight);
    knitGrad.addColorStop(1, accentDark);
    ctx.fillStyle = knitGrad;
    roundedRectPath(ctx, -9.5 + leanX, -20 + breathY, 19, 8, 3.5);
    ctx.fill();
    ctx.strokeStyle = accentDark;
    ctx.lineWidth = 1;
    for (let sx = -6; sx <= 6; sx += 3) {
      ctx.beginPath();
      ctx.moveTo(sx + leanX, -19 + breathY);
      ctx.lineTo(sx + leanX, -13 + breathY);
      ctx.stroke();
    }
    return;
  }

  if (collar === 'zip') {
    ctx.fillStyle = accentDark;
    ctx.beginPath();
    ctx.moveTo(-10 + leanX, -17 + breathY);
    ctx.lineTo(leanX, -3 + breathY);
    ctx.lineTo(10 + leanX, -17 + breathY);
    ctx.lineTo(6 + leanX, -19 + breathY);
    ctx.lineTo(leanX, -11 + breathY);
    ctx.lineTo(-6 + leanX, -19 + breathY);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#e0b86b';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(leanX, -3 + breathY);
    ctx.lineTo(leanX, 14 + breathY);
    ctx.stroke();
    return;
  }

  // 'lapels' — crisp trench lapels + tiny shirt V + buttons
  ctx.fillStyle = '#efe2ca';
  ctx.beginPath();
  ctx.moveTo(-6 + leanX, -16 + breathY);
  ctx.lineTo(leanX, -1 + breathY);
  ctx.lineTo(6 + leanX, -16 + breathY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = patron.accentColor;
  ctx.beginPath();
  ctx.moveTo(-13 + leanX, -15 + breathY);
  ctx.lineTo(-4 + leanX, -17 + breathY);
  ctx.lineTo(-1 + leanX, -1 + breathY);
  ctx.lineTo(-11 + leanX, -3 + breathY);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(13 + leanX, -15 + breathY);
  ctx.lineTo(4 + leanX, -17 + breathY);
  ctx.lineTo(1 + leanX, -1 + breathY);
  ctx.lineTo(11 + leanX, -3 + breathY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#d4a656';
  ctx.beginPath();
  ctx.arc(leanX, 6 + breathY, 1.5, 0, Math.PI * 2);
  ctx.arc(leanX, 14 + breathY, 1.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawBackHair(
  ctx: CanvasRenderingContext2D,
  traits: PatronStyleTraits,
  hat: PatronProfile['hatStyle'],
  dir: 1 | -1,
  headY: number
): void {
  if (traits.hair === 'bun') {
    ctx.fillStyle = traits.hairColor;
    ctx.beginPath();
    ctx.arc(-dir * 13, headY - 2, 6.2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (traits.hair === 'waves' || (hat === 'none' && traits.hair === 'curls')) {
    ctx.fillStyle = shadeHex(traits.hairColor, -14);
    ctx.beginPath();
    ctx.moveTo(-14, headY - 6);
    ctx.quadraticCurveTo(-17, headY + 10, -12, headY + 18);
    ctx.lineTo(12, headY + 18);
    ctx.quadraticCurveTo(17, headY + 10, 14, headY - 6);
    ctx.closePath();
    ctx.fill();
  }
}

function drawPatronHead(
  ctx: CanvasRenderingContext2D,
  patron: PatronProfile,
  traits: PatronStyleTraits,
  dir: 1 | -1,
  headY: number,
  breathY: number,
  startleTimer: number,
  rimIntensity: number,
  nowSec: number,
  chaosStage: ChaosStage
): void {
  const skinShadow = shadeHex(patron.skinTone, -28);
  const skinMidShadow = shadeHex(patron.skinTone, -14);
  const skinHighlight = shadeHex(patron.skinTone, 16);

  // Sculpted neck
  ctx.fillStyle = patron.skinTone;
  roundedRectPath(ctx, -5, headY + 10, 10, Math.max(8, -16 + breathY - (headY + 8)), 3);
  ctx.fill();

  // Chin cast shadow onto neck
  ctx.fillStyle = skinShadow;
  ctx.beginPath();
  ctx.ellipse(0, headY + 13.5, 5.4, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Back ear
  const earX = -dir * 12.8;
  ctx.fillStyle = patron.skinTone;
  ctx.beginPath();
  ctx.ellipse(earX, headY + 1, 3.1, 4.4, dir * 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = skinShadow;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(earX + dir * 0.4, headY + 1, 1.5, 0, Math.PI);
  ctx.stroke();

  // Sculpted jawline & cranium
  const headGrad = ctx.createLinearGradient(-13, headY - 14, 13, headY + 14);
  headGrad.addColorStop(0, skinHighlight);
  headGrad.addColorStop(0.55, patron.skinTone);
  headGrad.addColorStop(1, skinMidShadow);

  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.moveTo(0, headY - 15.5);
  ctx.bezierCurveTo(11, headY - 15.5, 14.2, headY - 6, 13.2, headY + 3.5);
  ctx.bezierCurveTo(12.2, headY + 10.5, 6.2, headY + 14.8, 0, headY + 15.2);
  ctx.bezierCurveTo(-6.2, headY + 14.8, -12.2, headY + 10.5, -13.2, headY + 3.5);
  ctx.bezierCurveTo(-14.2, headY - 6, -11, headY - 15.5, 0, headY - 15.5);
  ctx.closePath();
  ctx.fill();

  // Softer cheek & jaw ambient shading along lower jaw & shadow cheek
  const jawShade = ctx.createRadialGradient(-dir * 4.5, headY + 8, 2, -dir * 3, headY + 7, 13.5);
  jawShade.addColorStop(0, 'rgba(62, 32, 18, 0.2)');
  jawShade.addColorStop(0.65, 'rgba(62, 32, 18, 0.08)');
  jawShade.addColorStop(1, 'rgba(62, 32, 18, 0)');
  ctx.fillStyle = jawShade;
  ctx.beginPath();
  ctx.ellipse(-dir * 3, headY + 7.5, 10.5, 6.8, -dir * 0.22, 0, Math.PI * 2);
  ctx.fill();

  // Subtle jawline ink contour
  ctx.strokeStyle = 'rgba(34, 18, 11, 0.42)';
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(0, headY - 15.5);
  ctx.bezierCurveTo(11, headY - 15.5, 14.2, headY - 6, 13.2, headY + 3.5);
  ctx.bezierCurveTo(12.2, headY + 10.5, 6.2, headY + 14.8, 0, headY + 15.2);
  ctx.bezierCurveTo(-6.2, headY + 14.8, -12.2, headY + 10.5, -13.2, headY + 3.5);
  ctx.bezierCurveTo(-14.2, headY - 6, -11, headY - 15.5, 0, headY - 15.5);
  ctx.stroke();

  // Warm amber rim-light on top-left cheek/temple
  ctx.strokeStyle = `rgba(255, 224, 156, ${Math.min(0.75, rimIntensity + 0.1)})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-12.5, headY + 4);
  ctx.bezierCurveTo(-13.2, headY - 5, -10.5, headY - 12.5, -3.5, headY - 14.6);
  ctx.stroke();

  // Soft warm cheek blush
  ctx.fillStyle = 'rgba(224, 120, 94, 0.21)';
  ctx.beginPath();
  ctx.ellipse(-3.6 + dir * 2.5, headY + 3.8, 3.3, 1.9, 0, 0, Math.PI * 2);
  ctx.ellipse(5.8 + dir * 2.5, headY + 3.8, 3.0, 1.7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Stage 3: relaxed disguise shows delicate cheek scales along jawline
  if (chaosStage >= 3) {
    ctx.fillStyle = patron.scaleColor;
    ctx.globalAlpha = 0.72;
    drawDiamond(ctx, -dir * 7.2, headY + 5.2, 2.2, 1.4);
    ctx.fill();
    drawDiamond(ctx, -dir * 5.0, headY + 7.6, 2.0, 1.3);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Nose bridge + soft side shadow
  const noseX = dir * 2.8;
  ctx.strokeStyle = skinShadow;
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(noseX - dir * 0.5, headY - 1.5);
  ctx.quadraticCurveTo(noseX + dir * 1.8, headY + 2.5, noseX - dir * 0.4, headY + 3.6);
  ctx.stroke();

  // Mouth (surprised 'o' when startled, relaxed sip/smile otherwise)
  const mouthY = headY + 8.2;
  const mouthX = dir * 1.4;
  if (startleTimer > 0) {
    ctx.fillStyle = '#4a201a';
    ctx.beginPath();
    ctx.ellipse(mouthX, mouthY, 2.2, 2.7, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const smileWiggle = Math.sin(nowSec * 1.8 + traits.hairColor.length) * 0.3;
    ctx.strokeStyle = '#6f3e2f';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(mouthX - 2.6, mouthY);
    ctx.quadraticCurveTo(mouthX, mouthY + 1.4 + smileWiggle, mouthX + 2.9, mouthY - 0.3);
    ctx.stroke();
  }
}

function drawPatronEyes(
  ctx: CanvasRenderingContext2D,
  patron: PatronProfile,
  traits: PatronStyleTraits,
  dir: 1 | -1,
  headY: number,
  activeTell: LizardTellType | null,
  startleTimer: number,
  nowSec: number,
  sipPhase: number,
  chaosStage: ChaosStage
): void {
  const eyeY = headY - 2;
  const eyeOffset = dir * 2.2;
  const leftX = -4.2 + eyeOffset;
  const rightX = 4.2 + eyeOffset;

  const blinkMod = (nowSec * 0.72 + sipPhase * 0.9) % 4.4;
  const isNaturalBlink = blinkMod > 4.25 && startleTimer <= 0 && activeTell !== 'slit_blink' && chaosStage < 3;

  // Expressive eyebrows
  const browLift = startleTimer > 0 ? -2.2 : 0;
  ctx.strokeStyle = traits.hairColor;
  ctx.lineWidth = 1.45;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(leftX - 2.6, eyeY - 4.4 + browLift);
  ctx.quadraticCurveTo(leftX, eyeY - 5.6 + browLift, leftX + 2.4, eyeY - 4.5 + browLift);
  ctx.moveTo(rightX - 2.4, eyeY - 4.5 + browLift);
  ctx.quadraticCurveTo(rightX, eyeY - 5.6 + browLift, rightX + 2.6, eyeY - 4.4 + browLift);
  ctx.stroke();

  // Stage 3: expressive glowing slit eyes even without activeTell
  if (chaosStage >= 3) {
    for (const ex of [leftX, rightX]) {
      const eyeGrad = ctx.createRadialGradient(ex, eyeY, 0.4, ex, eyeY, 3.3);
      eyeGrad.addColorStop(0, '#fef08a');
      eyeGrad.addColorStop(0.65, '#86efac');
      eyeGrad.addColorStop(1, shadeHex(patron.scaleColor, 10));
      ctx.fillStyle = eyeGrad;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 2.9, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#062814';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 0.72, 2.45, 0, 0, Math.PI * 2);
      ctx.fill();

      if (activeTell === 'slit_blink') {
        drawNictitatingSweep(ctx, ex, eyeY, nowSec, sipPhase, 0.55);
      }
    }
    return;
  }

  // Stage 0-2: subtle slit_blink — NO neon glow halo! Natural eye + thin vertical slit narrow + delicate translucent sideways eyelid sweep
  if (activeTell === 'slit_blink') {
    const cycle = (nowSec * 1.4 + sipPhase) % 1.6;
    const slitNarrow = cycle < 0.85 ? Math.sin((cycle / 0.85) * Math.PI) : 0.25;
    for (const ex of [leftX, rightX]) {
      // Subtle muted sclera + natural dark-amber iris (no neon glow!)
      ctx.fillStyle = 'rgba(244, 236, 222, 0.78)';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 2.4, 2.1, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#4f5d2f';
      ctx.beginPath();
      ctx.arc(ex, eyeY, 1.85, 0, Math.PI * 2);
      ctx.fill();

      // Brief thin vertical slit-pupil narrow
      const pupilW = clamp(1.35 - slitNarrow * 0.9, 0.45, 1.35);
      ctx.fillStyle = '#14120c';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, pupilW, 1.9, 0, 0, Math.PI * 2);
      ctx.fill();

      // Delicate translucent horizontal nictitating eyelid sweep
      drawNictitatingSweep(ctx, ex, eyeY, nowSec, sipPhase, 0.42);
    }
    return;
  }

  if (isNaturalBlink) {
    ctx.strokeStyle = '#2d1c15';
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.moveTo(leftX - 2.3, eyeY + 0.4);
    ctx.quadraticCurveTo(leftX, eyeY + 1.7, leftX + 2.3, eyeY + 0.4);
    ctx.moveTo(rightX - 2.3, eyeY + 0.4);
    ctx.quadraticCurveTo(rightX, eyeY + 1.7, rightX + 2.3, eyeY + 0.4);
    ctx.stroke();
    return;
  }

  const eyeRadius = startleTimer > 0 ? 2.4 : 1.95;
  for (const ex of [leftX, rightX]) {
    if (startleTimer > 0) {
      ctx.fillStyle = '#fbf5ea';
      ctx.beginPath();
      ctx.arc(ex, eyeY, 3.0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#1e1410';
    ctx.beginPath();
    ctx.arc(ex, eyeY, eyeRadius, 0, Math.PI * 2);
    ctx.fill();

    // Stage 1-2: slightly brighter amber pupil glint in shadow
    if (chaosStage >= 1 && startleTimer <= 0) {
      const amberPulse = chaosStage === 2 ? 0.5 + Math.sin(nowSec * 3.1 + sipPhase) * 0.14 : 0.28;
      ctx.fillStyle = `rgba(245, 188, 66, ${amberPulse})`;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY + 0.15, 0.95, 1.35, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tiny warm specular catchlight
    ctx.fillStyle = 'rgba(255, 248, 232, 0.88)';
    ctx.beginPath();
    ctx.arc(ex - 0.65, eyeY - 0.7, 0.62, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawNictitatingSweep(
  ctx: CanvasRenderingContext2D,
  ex: number,
  eyeY: number,
  nowSec: number,
  sipPhase: number,
  alpha: number
): void {
  const sweepCycle = (nowSec * 2.1 + sipPhase) % 1.4;
  if (sweepCycle > 0.58) return;
  const t = Math.sin((sweepCycle / 0.58) * Math.PI);
  const lidW = 4.6 * t;
  if (lidW <= 0.3) return;

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(ex, eyeY, 2.35, 2.15, 0, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = `rgba(220, 238, 228, ${alpha})`;
  ctx.fillRect(ex - 2.4, eyeY - 2.2, lidW, 4.4);

  ctx.strokeStyle = `rgba(245, 252, 248, ${alpha * 1.25})`;
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(ex - 2.4 + lidW, eyeY - 2.1);
  ctx.lineTo(ex - 2.4 + lidW, eyeY + 2.1);
  ctx.stroke();
  ctx.restore();
}

function drawReptilianHeadCrest(
  ctx: CanvasRenderingContext2D,
  scaleColor: string,
  dir: 1 | -1,
  headY: number,
  nowSec: number
): void {
  const shimmer = Math.sin(nowSec * 2.5) * 0.4;
  const crestBase = shadeHex(scaleColor, 14);
  const crestDark = shadeHex(scaleColor, -26);

  ctx.save();
  ctx.fillStyle = crestBase;
  ctx.strokeStyle = crestDark;
  ctx.lineWidth = 1;

  for (let i = 0; i < 4; i += 1) {
    const cx = -dir * (2 + i * 3.1);
    const cy = headY - 14.5 + i * 3.0;
    const tipX = cx - dir * (4.6 - i * 0.4);
    const tipY = cy - 4.8 + shimmer * 0.35;
    ctx.beginPath();
    ctx.moveTo(cx - dir * 1.6, cy + 2.2);
    ctx.quadraticCurveTo(tipX, tipY - 1, tipX, tipY);
    ctx.quadraticCurveTo(cx + dir * 1.2, cy - 0.5, cx + dir * 1.6, cy + 2.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawFullLizardHead(
  ctx: CanvasRenderingContext2D,
  patron: PatronProfile,
  dir: 1 | -1,
  headY: number,
  startleTimer: number,
  rimIntensity: number,
  nowSec: number,
  sipPhase: number
): void {
  const scaleLight = shadeHex(patron.scaleColor, 26);
  const scaleDark = shadeHex(patron.scaleColor, -28);
  const bellyScale = shadeHex(patron.scaleColor, 54);

  // Sculpted scaly neck
  ctx.fillStyle = patron.scaleColor;
  roundedRectPath(ctx, -5.5, headY + 9, 11, 12, 3);
  ctx.fill();

  // Stylish dorsal crests
  drawReptilianHeadCrest(ctx, patron.scaleColor, dir, headY + 1, nowSec);

  // Elongated proud reptilian head + snout
  const snoutGrad = ctx.createLinearGradient(-12, headY - 13, 18, headY + 12);
  snoutGrad.addColorStop(0, scaleLight);
  snoutGrad.addColorStop(0.55, patron.scaleColor);
  snoutGrad.addColorStop(1, scaleDark);

  ctx.fillStyle = snoutGrad;
  ctx.beginPath();
  ctx.moveTo(-dir * 10, headY - 9);
  ctx.quadraticCurveTo(0, headY - 16, dir * 8, headY - 10);
  ctx.quadraticCurveTo(dir * 19, headY - 5, dir * 20, headY + 0.5);
  ctx.quadraticCurveTo(dir * 20.5, headY + 5.8, dir * 15, headY + 7.6);
  ctx.quadraticCurveTo(dir * 4, headY + 12.5, -dir * 6, headY + 11.5);
  ctx.quadraticCurveTo(-dir * 13, headY + 8, -dir * 12, headY - 1);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(12, 24, 14, 0.55)';
  ctx.lineWidth = 1.25;
  ctx.stroke();

  // Lighter lower jaw / chin plate
  ctx.fillStyle = bellyScale;
  ctx.beginPath();
  ctx.moveTo(dir * 18, headY + 3.2);
  ctx.quadraticCurveTo(dir * 10, headY + 9.8, -dir * 4, headY + 10.2);
  ctx.quadraticCurveTo(dir * 6, headY + 6.5, dir * 18, headY + 3.2);
  ctx.fill();

  // Rim light along snout crest
  ctx.strokeStyle = `rgba(255, 228, 158, ${Math.min(0.8, rimIntensity + 0.15)})`;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-dir * 8, headY - 10.5);
  ctx.quadraticCurveTo(dir * 2, headY - 14.5, dir * 16, headY - 3.5);
  ctx.stroke();

  // Nostril dot
  ctx.fillStyle = scaleDark;
  ctx.beginPath();
  ctx.arc(dir * 16.5, headY - 1.5, 1.0, 0, Math.PI * 2);
  ctx.fill();

  // Joyous celebratory grin
  ctx.strokeStyle = '#14331b';
  ctx.lineWidth = 1.35;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(dir * 4.5, headY + 4.8);
  ctx.quadraticCurveTo(dir * 12, headY + 6.6 + Math.sin(nowSec * 6 + sipPhase) * 0.4, dir * 18.2, headY + 2.4);
  ctx.stroke();

  // Expressive glowing golden slit eye
  const eyeX = dir * 5.2;
  const eyeY = headY - 3.6;
  const eyeR = startleTimer > 0 ? 3.5 : 3.0;
  const eyeGrad = ctx.createRadialGradient(eyeX, eyeY, 0.4, eyeX, eyeY, eyeR + 0.6);
  eyeGrad.addColorStop(0, '#fef08a');
  eyeGrad.addColorStop(0.65, '#a3e635');
  eyeGrad.addColorStop(1, '#15803d');
  ctx.fillStyle = eyeGrad;
  ctx.beginPath();
  ctx.ellipse(eyeX, eyeY, eyeR, eyeR * 0.88, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#052e16';
  ctx.beginPath();
  ctx.ellipse(eyeX + dir * 0.2, eyeY, 0.8, eyeR * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(eyeX - 0.8, eyeY - 0.9, 0.75, 0, Math.PI * 2);
  ctx.fill();

  if (patron.glasses) {
    ctx.strokeStyle = '#d4a656';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, 4.1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(eyeX - dir * 4.1, eyeY);
    ctx.lineTo(-dir * 10.5, headY - 2);
    ctx.stroke();
  }

  // Signature hat perched proudly on lizard cranium
  if (patron.hatStyle !== 'none') {
    ctx.save();
    ctx.translate(-dir * 1.5, 0);
    drawHatOnly(ctx, patron, dir, headY - 1);
    ctx.restore();
  }
}

function drawRoundGlasses(ctx: CanvasRenderingContext2D, dir: 1 | -1, eyeY: number): void {
  const eyeOffset = dir * 2.2;
  const leftX = -4.2 + eyeOffset;
  const rightX = 4.2 + eyeOffset;

  for (const lx of [leftX, rightX]) {
    ctx.fillStyle = 'rgba(220, 240, 255, 0.14)';
    ctx.beginPath();
    ctx.arc(lx, eyeY, 4.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 252, 238, 0.65)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(lx - 2.2, eyeY + 1.6);
    ctx.lineTo(lx + 1.6, eyeY - 2.2);
    ctx.stroke();
  }

  ctx.strokeStyle = '#d4a656';
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.arc(leftX, eyeY, 4.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(rightX, eyeY, 4.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(leftX + 4.1, eyeY - 0.3);
  ctx.quadraticCurveTo(eyeOffset, eyeY - 1.3, rightX - 4.1, eyeY - 0.3);
  ctx.moveTo(-dir * 8.4 + eyeOffset, eyeY - 0.4);
  ctx.lineTo(-dir * 12.6, eyeY + 0.4);
  ctx.stroke();
}

function drawFrontHairAndHat(
  ctx: CanvasRenderingContext2D,
  patron: PatronProfile,
  traits: PatronStyleTraits,
  dir: 1 | -1,
  headY: number
): void {
  ctx.fillStyle = traits.hairColor;
  ctx.beginPath();
  ctx.ellipse(-11.8, headY - 4.5, 2.4, 4.8, 0.15, 0, Math.PI * 2);
  ctx.ellipse(11.8, headY - 4.5, 2.4, 4.8, -0.15, 0, Math.PI * 2);
  ctx.fill();

  if (patron.hatStyle === 'none') {
    drawFullHair(ctx, traits, dir, headY);
    return;
  }

  // Peeking fringe under hat brim
  ctx.fillStyle = traits.hairColor;
  ctx.beginPath();
  ctx.moveTo(-11, headY - 8.5);
  ctx.quadraticCurveTo(-4, headY - 5.5, 1, headY - 8.8);
  ctx.quadraticCurveTo(6, headY - 6, 11, headY - 8.5);
  ctx.quadraticCurveTo(0, headY - 14, -11, headY - 8.5);
  ctx.fill();

  drawHatOnly(ctx, patron, dir, headY);
}

function drawHatOnly(
  ctx: CanvasRenderingContext2D,
  patron: PatronProfile,
  dir: 1 | -1,
  headY: number
): void {
  const hat = patron.hatStyle;
  if (hat === 'none') return;

  if (hat === 'beanie') {
    const knitBase = patron.accentColor;
    const knitDark = shadeHex(knitBase, -26);
    const knitLight = shadeHex(knitBase, 18);

    const domeGrad = ctx.createLinearGradient(-13, headY - 22, 13, headY - 8);
    domeGrad.addColorStop(0, knitLight);
    domeGrad.addColorStop(1, knitDark);
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(0, headY - 8, 13.4, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = knitDark;
    ctx.lineWidth = 0.95;
    for (const rx of [-7, -3, 1, 5, 9]) {
      ctx.beginPath();
      ctx.moveTo(rx * 0.45, headY - 21);
      ctx.quadraticCurveTo(rx, headY - 15, rx, headY - 9);
      ctx.stroke();
    }

    ctx.fillStyle = knitDark;
    roundedRectPath(ctx, -13.6, headY - 11.5, 27.2, 5.6, 2.6);
    ctx.fill();
    ctx.strokeStyle = knitLight;
    ctx.lineWidth = 0.9;
    for (let cx = -10; cx <= 10; cx += 3.3) {
      ctx.beginPath();
      ctx.moveTo(cx, headY - 11);
      ctx.lineTo(cx, headY - 6.5);
      ctx.stroke();
    }
    return;
  }

  if (hat === 'fedora') {
    const feltBase = '#3d2c22';
    const feltDark = '#271a13';

    ctx.save();
    ctx.translate(0, headY - 10.5);
    ctx.rotate(-dir * 0.05);

    ctx.fillStyle = feltDark;
    ctx.beginPath();
    ctx.ellipse(0, 0.8, 19.8, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = feltBase;
    ctx.beginPath();
    ctx.ellipse(0, 0, 19.6, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();

    const crownGrad = ctx.createLinearGradient(-11, -13, 11, 0);
    crownGrad.addColorStop(0, '#543e31');
    crownGrad.addColorStop(1, feltDark);
    ctx.fillStyle = crownGrad;
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.lineTo(-9, -11.5);
    ctx.quadraticCurveTo(0, -13.5, 9, -11.5);
    ctx.lineTo(11, 0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(20, 11, 7, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-4, -10.5);
    ctx.quadraticCurveTo(0, -8.5, 4, -10.5);
    ctx.stroke();

    ctx.fillStyle = patron.accentColor;
    ctx.fillRect(-10.4, -3.5, 20.8, 3.2);
    ctx.restore();
    return;
  }

  if (hat === 'beret') {
    const woolGrad = ctx.createLinearGradient(-14, headY - 22, 14, headY - 8);
    woolGrad.addColorStop(0, shadeHex(patron.accentColor, 22));
    woolGrad.addColorStop(1, shadeHex(patron.accentColor, -24));

    ctx.fillStyle = woolGrad;
    ctx.beginPath();
    ctx.ellipse(dir * 2.5, headY - 13.5, 16.2, 6.8, dir * 0.18, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = shadeHex(patron.accentColor, -34);
    roundedRectPath(ctx, -12, headY - 11.2, 24, 3.2, 1.5);
    ctx.fill();

    ctx.strokeStyle = shadeHex(patron.accentColor, -38);
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(dir * 1.5, headY - 19.5);
    ctx.lineTo(dir * 2.5, headY - 22);
    ctx.stroke();
    return;
  }

  // 'cap'
  const capBase = patron.accentColor;
  const capGrad = ctx.createLinearGradient(-12, headY - 21, 12, headY - 8);
  capGrad.addColorStop(0, shadeHex(capBase, 20));
  capGrad.addColorStop(1, shadeHex(capBase, -22));

  ctx.fillStyle = capGrad;
  ctx.beginPath();
  ctx.arc(0, headY - 8.5, 13.2, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = shadeHex(capBase, -32);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, headY - 21.5);
  ctx.quadraticCurveTo(dir * 4, headY - 15, dir * 4.5, headY - 8.5);
  ctx.stroke();

  ctx.fillStyle = shadeHex(capBase, 25);
  ctx.beginPath();
  ctx.arc(0, headY - 21.8, 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = shadeHex(capBase, -38);
  ctx.beginPath();
  ctx.moveTo(dir * 2, headY - 9.5);
  ctx.quadraticCurveTo(dir * 16, headY - 10, dir * 19, headY - 6.8);
  ctx.quadraticCurveTo(dir * 10, headY - 6, dir * 1, headY - 7.5);
  ctx.closePath();
  ctx.fill();
}

function drawFullHair(
  ctx: CanvasRenderingContext2D,
  traits: PatronStyleTraits,
  dir: 1 | -1,
  headY: number
): void {
  const base = traits.hairColor;
  const hi = shadeHex(base, 22);

  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.arc(0, headY - 8.2, 13.4, Math.PI * 0.92, Math.PI * 2.08);
  ctx.quadraticCurveTo(dir * 7, headY - 7, 0, headY - 10.5);
  ctx.quadraticCurveTo(-dir * 7, headY - 7, -13.2, headY - 7.5);
  ctx.closePath();
  ctx.fill();

  if (traits.hair === 'swept') {
    ctx.beginPath();
    ctx.moveTo(-10, headY - 13);
    ctx.quadraticCurveTo(dir * 2, headY - 23, dir * 12, headY - 12);
    ctx.quadraticCurveTo(dir * 4, headY - 12, -10, headY - 13);
    ctx.fill();
  }

  ctx.strokeStyle = hi;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, headY - 9.5, 10.5, Math.PI * 1.15, Math.PI * 1.65);
  ctx.stroke();
}

function drawLoFiPosePropsAndArms(
  ctx: CanvasRenderingContext2D,
  patron: PatronProfile,
  traits: PatronStyleTraits,
  dir: 1 | -1,
  headY: number,
  breathY: number,
  sipPhase: number,
  nowSec: number
): void {
  const sleeveColor = shadeHex(patron.coatColor, -14);
  const sleeveShadow = shadeHex(patron.coatColor, -34);

  if (traits.pose === 'newspaper') {
    // Resting coffee mug beside newspaper
    drawCeramicMug(ctx, -dir * 13, 21, dir === 1 ? -1 : 1, sipPhase, nowSec, 0.85);

    // Tiny folded newspaper held asymmetrically
    const paperX = dir * 10.5;
    const paperY = 12 + breathY * 0.5 + Math.sin(nowSec * 1.2 + sipPhase) * 0.8;

    drawArmSleeve(ctx, -dir * 16, 17 + breathY, paperX - dir * 5.5, paperY + 2, sleeveShadow);
    drawArmSleeve(ctx, dir * 15, 16 + breathY, paperX + dir * 5.5, paperY + 1, sleeveColor);

    ctx.save();
    ctx.translate(paperX, paperY);
    ctx.rotate(dir * 0.08);
    ctx.fillStyle = '#ede2cc';
    ctx.strokeStyle = '#9c8b70';
    ctx.lineWidth = 0.9;
    roundedRectPath(ctx, -10, -8, 20, 14, 1.5);
    ctx.fill();
    ctx.stroke();

    // Fold crease + tiny print columns
    ctx.strokeStyle = 'rgba(92, 74, 54, 0.4)';
    ctx.beginPath();
    ctx.moveTo(0, -7.5);
    ctx.lineTo(0, 5.5);
    ctx.stroke();

    ctx.fillStyle = 'rgba(72, 56, 40, 0.55)';
    ctx.fillRect(-8, -5.5, 6.2, 1.6);
    ctx.fillRect(1.8, -5.5, 6.2, 1.6);
    ctx.fillStyle = 'rgba(72, 56, 40, 0.35)';
    for (let row = 0; row < 3; row += 1) {
      ctx.fillRect(-8, -2 + row * 2.4, 6, 1);
      ctx.fillRect(1.8, -2 + row * 2.4, 6, 1);
    }
    ctx.restore();

    drawHandClasping(ctx, paperX - dir * 6.5, paperY + 2.5, patron.skinTone);
    drawHandClasping(ctx, paperX + dir * 6.5, paperY + 1.5, patron.skinTone);
    return;
  }

  if (traits.pose === 'laptop') {
    const lapX = dir * 10;
    const lapY = 20.5;
    const typingBobL = Math.sin(nowSec * 14 + sipPhase) * 0.9;
    const typingBobR = Math.cos(nowSec * 14 + sipPhase) * 0.9;

    // Subtle cool-warm laptop screen glow cast on chest/chin
    const glow = ctx.createRadialGradient(lapX, lapY - 8, 2, lapX - dir * 4, lapY - 12, 22);
    glow.addColorStop(0, 'rgba(186, 230, 253, 0.24)');
    glow.addColorStop(1, 'rgba(186, 230, 253, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lapX - dir * 3, lapY - 10, 22, 0, Math.PI * 2);
    ctx.fill();

    // Angled slim laptop base + glowing screen
    ctx.save();
    ctx.translate(lapX, lapY);
    ctx.fillStyle = '#9ca3af';
    ctx.beginPath();
    ctx.moveTo(-11, 3);
    ctx.lineTo(11, 3);
    ctx.lineTo(9, 6);
    ctx.lineTo(-9, 6);
    ctx.closePath();
    ctx.fill();

    // Open screen angled toward patron
    ctx.fillStyle = '#374151';
    ctx.beginPath();
    ctx.moveTo(-9.5, 3);
    ctx.lineTo(-7.5, -10.5);
    ctx.lineTo(9.5, -10.5);
    ctx.lineTo(10.5, 3);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.moveTo(-8.2, 1.8);
    ctx.lineTo(-6.6, -9.2);
    ctx.lineTo(8.3, -9.2);
    ctx.lineTo(9.2, 1.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    drawArmSleeve(ctx, -dir * 16, 17 + breathY, lapX - 5, lapY + 1 + typingBobL, sleeveShadow);
    drawArmSleeve(ctx, dir * 15, 16 + breathY, lapX + 5, lapY + 1 + typingBobR, sleeveColor);
    drawHandClasping(ctx, lapX - 4.5, lapY + 1.5 + typingBobL, patron.skinTone);
    drawHandClasping(ctx, lapX + 4.5, lapY + 1.5 + typingBobR, patron.skinTone);

    if (traits.holdsFood) {
      drawMiniSandwich(ctx, -dir * 14, 21.5, 0.85);
    }
    return;
  }

  if (traits.pose === 'window_gaze') {
    // Steaming mug or panini resting casually on table edge
    if (traits.holdsFood) {
      drawMiniSandwich(ctx, dir * 13.5, 20.5, 0.92);
    } else {
      drawCeramicMug(ctx, dir * 13.5, 20.5, dir, sipPhase, nowSec, 0.92);
    }

    // One arm relaxed on table, other hand gently propping chin as they gaze toward the rainy window
    drawArmSleeve(ctx, dir * 16, 17 + breathY, dir * 8, 22.5, sleeveColor);
    drawHandClasping(ctx, dir * 7.5, 22.5, patron.skinTone);

    const chinX = -dir * 4.5;
    const chinY = headY + 13.2;
    drawArmSleeve(ctx, -dir * 15, 17 + breathY, chinX - dir * 3, chinY + 6, sleeveShadow);
    drawHandClasping(ctx, chinX, chinY, patron.skinTone);
    return;
  }

  // 'cradle_mug' — cozy two-handed warm mug cradle with gentle periodic sip
  const wave = Math.sin(nowSec * 1.15 + sipPhase);
  const rawSip = wave > 0.55 ? (wave - 0.55) / 0.45 : 0;
  const sipLift = rawSip * rawSip * (3 - 2 * rawSip);

  const itemX = dir * (6.5 - sipLift * 3.8);
  const itemY = 12.5 + breathY * 0.6 - sipLift * 28.5;

  drawArmSleeve(ctx, -dir * 16, 17 + breathY, itemX - dir * 4.5, itemY + 2, sleeveShadow);
  drawArmSleeve(ctx, dir * 16, 17 + breathY, itemX + dir * 4.5, itemY + 2, sleeveColor);

  if (traits.holdsFood) {
    drawMiniSandwich(ctx, itemX, itemY, 1);
  } else {
    drawCeramicMug(ctx, itemX, itemY, dir, sipPhase, nowSec, 1);
  }

  drawHandClasping(ctx, itemX - dir * 3.4, itemY + 1.5, patron.skinTone);
  drawHandClasping(ctx, itemX + dir * 3.0, itemY + 1.8, patron.skinTone);
}

function drawCelebrationMugArm(
  ctx: CanvasRenderingContext2D,
  patron: PatronProfile,
  traits: PatronStyleTraits,
  dir: 1 | -1,
  breathY: number,
  sipPhase: number,
  nowSec: number
): void {
  const waveAngle = Math.sin(nowSec * 6.5 + sipPhase) * 0.45;
  const waveX = dir * 21 + Math.sin(nowSec * 6.5 + sipPhase) * 4.5;
  const waveY = -20 + breathY * 0.5 - Math.abs(Math.cos(nowSec * 6.5 + sipPhase)) * 6;

  drawArmSleeve(ctx, dir * 16, 12 + breathY, waveX - dir * 2, waveY + 4, shadeHex(patron.coatColor, -10));

  ctx.save();
  ctx.translate(waveX, waveY);
  ctx.rotate(waveAngle);
  if (traits.holdsFood) {
    drawMiniSandwich(ctx, 0, 0, 1.05);
  } else {
    drawCeramicMug(ctx, 0, 0, dir, sipPhase, nowSec, 1.05);
  }
  ctx.restore();

  drawHandClasping(ctx, waveX - dir * 1.4, waveY + 2.2, patron.scaleColor);
}

function drawArmSleeve(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  color: string
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 6.0;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.quadraticCurveTo((startX + endX) * 0.5, Math.max(startY, endY) + 4.5, endX, endY);
  ctx.stroke();
}

function drawHandClasping(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  tone: string
): void {
  ctx.fillStyle = tone;
  ctx.beginPath();
  ctx.ellipse(hx, hy, 3.3, 2.9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = shadeHex(tone, -28);
  ctx.lineWidth = 0.85;
  ctx.stroke();
}

function drawCeramicMug(
  ctx: CanvasRenderingContext2D,
  mx: number,
  my: number,
  dir: 1 | -1,
  sipPhase: number,
  nowSec: number,
  scale: number
): void {
  ctx.save();
  ctx.translate(mx, my);
  ctx.scale(scale, scale);

  ctx.strokeStyle = '#dcd0ba';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(dir * 4.5, 0, 3.1, -Math.PI * 0.5, Math.PI * 0.5, dir < 0);
  ctx.stroke();

  const mugGrad = ctx.createLinearGradient(-4.5, -5, 4.5, 5);
  mugGrad.addColorStop(0, '#f7efe0');
  mugGrad.addColorStop(1, '#d8c5a8');
  ctx.fillStyle = mugGrad;
  roundedRectPath(ctx, -4.6, -5, 9.2, 9.6, 2.4);
  ctx.fill();

  ctx.fillStyle = '#4e2c18';
  ctx.beginPath();
  ctx.ellipse(0, -4.4, 3.8, 1.3, 0, 0, Math.PI * 2);
  ctx.fill();

  const steamT = (nowSec * 1.4 + sipPhase) % 1;
  ctx.strokeStyle = `rgba(255, 245, 228, ${0.44 * (1 - steamT)})`;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-1, -7 - steamT * 6);
  ctx.quadraticCurveTo(1.5, -10 - steamT * 7, -0.8, -13 - steamT * 8);
  ctx.stroke();
  ctx.restore();
}

function drawMiniSandwich(ctx: CanvasRenderingContext2D, sx: number, sy: number, scale: number): void {
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(scale, scale);

  ctx.fillStyle = '#e7d5b5';
  ctx.beginPath();
  ctx.moveTo(-5.5, 4);
  ctx.lineTo(-4, -3);
  ctx.lineTo(5.5, 0);
  ctx.lineTo(3.5, 5);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#c8833c';
  ctx.beginPath();
  ctx.moveTo(-5, -1);
  ctx.lineTo(0, -6.5);
  ctx.lineTo(5.5, -1);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#facc15';
  ctx.fillRect(-3.8, -1.5, 7.6, 1.4);
  ctx.restore();
}

function drawSubtleTongueFlick(
  ctx: CanvasRenderingContext2D,
  dir: 1 | -1,
  mouthY: number,
  nowSec: number,
  sipPhase: number
): void {
  const startX = dir * 2.5;
  // Tiny buzzing stray fly drifting near their mug/face
  const flyOrbit = nowSec * 5.2 + sipPhase;
  const flyX = startX + dir * (17.5 + Math.sin(flyOrbit) * 2.5);
  const flyY = mouthY - 2.2 + Math.cos(flyOrbit * 1.7) * 2.1;

  // Buzzing wings
  ctx.fillStyle = 'rgba(255, 250, 238, 0.58)';
  const wingFlap = Math.sin(nowSec * 38) * 0.9;
  ctx.beginPath();
  ctx.ellipse(flyX - 1.2, flyY - 1.3 + wingFlap * 0.3, 1.5, 0.8, -0.4, 0, Math.PI * 2);
  ctx.ellipse(flyX + 1.2, flyY - 1.3 - wingFlap * 0.3, 1.5, 0.8, 0.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#29221d';
  ctx.beginPath();
  ctx.arc(flyX, flyY, 1.25, 0, Math.PI * 2);
  ctx.fill();

  // Brisk hairline forked tongue snap cycle (mostly tucked, crisp quick dart!)
  const snapPhase = (nowSec * 2.2 + sipPhase) % 1.35;
  if (snapPhase > 0.28) return;

  const snapCurve = Math.sin((snapPhase / 0.28) * Math.PI);
  const reachX = startX + (flyX - startX) * snapCurve;
  const reachY = mouthY + (flyY - mouthY) * snapCurve;

  ctx.strokeStyle = '#ec6a87';
  ctx.lineWidth = 1.15;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(startX, mouthY);
  ctx.quadraticCurveTo((startX + reachX) * 0.5, mouthY - 1.5, reachX, reachY);
  ctx.stroke();

  if (snapCurve > 0.45) {
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(reachX, reachY);
    ctx.lineTo(reachX + dir * 2.5, reachY - 1.6);
    ctx.moveTo(reachX, reachY);
    ctx.lineTo(reachX + dir * 2.5, reachY + 1.8);
    ctx.stroke();
  }
}

function drawNeckScaleShimmer(
  ctx: CanvasRenderingContext2D,
  dir: 1 | -1,
  headY: number,
  breathY: number,
  scaleColor: string,
  nowSec: number
): void {
  // ONLY along the sunlit neck / collarbone edge (left / -dir rim)
  const collarTop = headY + 12.5;
  const collarBase = -16.5 + breathY;
  const midY = (collarTop + collarBase) * 0.5 + 1.5;

  const spots: ReadonlyArray<{ x: number; y: number; phase: number }> = [
    { x: -3.2 - dir * 0.6, y: collarTop + 1.6, phase: 0.0 },
    { x: -1.6 - dir * 0.4, y: midY, phase: 0.9 },
    { x: -3.8 - dir * 0.5, y: midY + 2.2, phase: 1.8 },
    { x: -2.0 - dir * 0.3, y: collarBase - 0.5, phase: 2.6 }
  ];

  for (const s of spots) {
    const wave = Math.max(0, Math.sin(nowSec * 4.5 + s.phase));
    const glint = wave * wave * 0.62;
    if (glint < 0.06) continue;

    ctx.save();
    ctx.globalAlpha = glint;
    ctx.fillStyle = scaleColor;
    drawDiamond(ctx, s.x, s.y, 1.55, 1.1);
    ctx.fill();

    ctx.strokeStyle = 'rgba(167, 243, 208, 0.85)';
    ctx.lineWidth = 0.65;
    ctx.stroke();
    ctx.restore();
  }
}

function drawSubtleTailPeek(
  ctx: CanvasRenderingContext2D,
  scaleColor: string,
  seatKind: 'booth' | 'stool',
  dir: 1 | -1,
  nowSec: number
): void {
  const peekEnv = Math.max(0, Math.sin(nowSec * 1.9));
  const extend = 0.25 + peekEnv * 0.75;
  const side = -dir;
  const originY = seatKind === 'booth' ? 30 : 32;
  const reachX = side * (12 + extend * 13);
  const tipY = originY + 3 - extend * 4.5 + Math.sin(nowSec * 4.2) * 1.4;

  ctx.save();
  ctx.globalAlpha = 0.82;
  ctx.strokeStyle = shadeHex(scaleColor, -24);
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(side * 10, originY);
  ctx.quadraticCurveTo(side * (12 + extend * 7), originY + 5, reachX, tipY);
  ctx.stroke();

  ctx.strokeStyle = shadeHex(scaleColor, 12);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(side * 13, originY + 1.5);
  ctx.quadraticCurveTo(side * (14 + extend * 6), originY + 4.8, reachX, tipY);
  ctx.stroke();
  ctx.restore();
}

function drawStage2FloorTailTap(
  ctx: CanvasRenderingContext2D,
  scaleColor: string,
  dir: 1 | -1,
  nowSec: number,
  sipPhase: number
): void {
  const tap = Math.abs(Math.sin(nowSec * 5.6 + sipPhase));
  const tapBounce = Math.pow(tap, 3) * 3.5;
  const side = -dir;

  ctx.save();
  ctx.strokeStyle = shadeHex(scaleColor, -18);
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(side * 11, 29);
  ctx.quadraticCurveTo(side * 22, 34, side * 26, 36.5 - tapBounce);
  ctx.stroke();
  ctx.restore();
}

function drawRelaxedSwayingTail(
  ctx: CanvasRenderingContext2D,
  scaleColor: string,
  dir: 1 | -1,
  nowSec: number,
  sipPhase: number,
  horseActive: boolean
): void {
  const sway = Math.sin(nowSec * (horseActive ? 6.2 : 3.2) + sipPhase) * (horseActive ? 7.5 : 4.5);
  const side = -dir;
  const baseX = side * 13;
  const baseY = 25;
  const tipX = side * (horseActive ? 41 : 35);
  const tipY = 12 + sway;

  ctx.save();
  ctx.strokeStyle = scaleColor;
  ctx.lineWidth = 6.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.bezierCurveTo(side * 24, 31, side * 30, 22 + sway * 0.55, tipX, tipY);
  ctx.stroke();

  ctx.strokeStyle = shadeHex(scaleColor, 34);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(baseX + side * 2, baseY + 1.5);
  ctx.bezierCurveTo(side * 25, 32, side * 31, 23 + sway * 0.55, tipX, tipY + 1);
  ctx.stroke();

  ctx.fillStyle = shadeHex(scaleColor, -28);
  for (let i = 1; i <= 3; i += 1) {
    const t = i / 4;
    const rx = baseX + (tipX - baseX) * t;
    const ry = baseY + (tipY - baseY) * t - 3.2;
    ctx.beginPath();
    ctx.moveTo(rx - 1.6, ry + 1.3);
    ctx.lineTo(rx, ry - 2.3);
    ctx.lineTo(rx + 1.6, ry + 1.3);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawHairlineTellRim(ctx: CanvasRenderingContext2D, nowSec: number): void {
  const pulse = 0.08 + Math.sin(nowSec * 4) * 0.04;
  ctx.strokeStyle = `rgba(134, 239, 172, ${pulse})`;
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.arc(0, -15, 34, 0, Math.PI * 2);
  ctx.stroke();
}

function drawCaughtSpeechBlip(
  ctx: CanvasRenderingContext2D,
  patronId: string,
  headY: number,
  startleTimer: number
): void {
  const t = clamp(startleTimer / 0.45, 0, 1);
  const alpha = clamp(t * 2.3, 0, 1);
  const floatUp = (1 - t) * 9;
  const popScale = 0.85 + Math.sin(Math.min(1, (1 - t) * 3) * Math.PI * 0.5) * 0.15;

  let hash = 0;
  for (let i = 0; i < patronId.length; i += 1) {
    hash += patronId.charCodeAt(i);
  }
  const text = STARTLE_BLIPS[hash % STARTLE_BLIPS.length] ?? 'Ahem!';

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(0, headY - 27 - floatUp);
  ctx.scale(popScale, popScale);

  ctx.font = 'bold 9.5px sans-serif';
  const padX = 7;
  const w = Math.max(40, ctx.measureText(text).width + padX * 2);
  const h = 16;

  ctx.fillStyle = '#fff8eb';
  ctx.strokeStyle = '#3c2415';
  ctx.lineWidth = 1.15;
  roundedRectPath(ctx, -w / 2, -h / 2, w, h, 7);
  ctx.fill();
  ctx.stroke();

  // Tiny comic speech tail
  ctx.fillStyle = '#fff8eb';
  ctx.beginPath();
  ctx.moveTo(-3, h / 2 - 0.5);
  ctx.lineTo(0, h / 2 + 4);
  ctx.lineTo(3, h / 2 - 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#3c2415';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 0.5);
  ctx.restore();
}

function drawSingleBasker(
  ctx: CanvasRenderingContext2D,
  basker: BaskerEntity,
  x: number,
  y: number,
  state: PatronsRenderState
): void {
  const { nowSec, thermalMode } = state;
  const { horseActive } = resolveChaosStage(state);
  const bob = horseActive
    ? -Math.abs(Math.sin(nowSec * 7.4 + basker.boothSlot)) * 4.5
    : Math.sin(nowSec * 2.1 + basker.age * 1.4) * 1.3;

  ctx.save();
  ctx.translate(x, y);

  // Shady under-glow shadow
  const shadow = ctx.createRadialGradient(0, 26, 4, 0, 26, 32);
  shadow.addColorStop(0, 'rgba(8, 4, 2, 0.65)');
  shadow.addColorStop(1, 'rgba(8, 4, 2, 0)');
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.ellipse(0, 26, 32, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  if (horseActive) {
    drawFlutteringBills(ctx, nowSec, basker.boothSlot);
  } else {
    drawSiphonMotes(ctx, nowSec, basker.boothSlot);
  }

  // Upturned shady trenchcoat shoulders & high collar
  const coatGrad = ctx.createLinearGradient(-22, -26 + bob, 22, 22);
  coatGrad.addColorStop(0, '#36323a');
  coatGrad.addColorStop(0.55, '#222026');
  coatGrad.addColorStop(1, '#121015');

  ctx.fillStyle = coatGrad;
  ctx.beginPath();
  ctx.moveTo(-23, 24);
  ctx.bezierCurveTo(-24, 2 + bob, -21, -14 + bob, -14, -20 + bob);
  ctx.lineTo(-17, -33 + bob);
  ctx.lineTo(-6, -24 + bob);
  ctx.lineTo(6, -24 + bob);
  ctx.lineTo(17, -33 + bob);
  ctx.lineTo(14, -20 + bob);
  ctx.bezierCurveTo(21, -14 + bob, 24, 2 + bob, 23, 24);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 198, 108, 0.34)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-22, 16);
  ctx.bezierCurveTo(-22, -2 + bob, -19, -15 + bob, -16.5, -31 + bob);
  ctx.stroke();

  // Reptilian face inside upturned collar
  const headY = -33 + bob;
  ctx.fillStyle = horseActive ? '#84cc16' : '#9aa87a';
  ctx.beginPath();
  ctx.ellipse(0, headY, 10.5, 11.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (horseActive) {
    // Happy celebratory grin & lifted shades peeking glowing eyes
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, headY + 4.5, 4.8, 0.15, Math.PI - 0.15);
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(-4.2, headY - 1.5, 2.2, 0, Math.PI * 2);
    ctx.arc(4.2, headY - 1.5, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#052e16';
    ctx.fillRect(-4.6, headY - 3, 0.8, 3);
    ctx.fillRect(3.8, headY - 3, 0.8, 3);
  } else {
    // Dark shades with amber lens reflection
    ctx.fillStyle = '#0d0d12';
    roundedRectPath(ctx, -10, headY - 4, 8.8, 5, 1.8);
    ctx.fill();
    roundedRectPath(ctx, 1.2, headY - 4, 8.8, 5, 1.8);
    ctx.fill();
    ctx.fillRect(-1.5, headY - 2.6, 3, 1.3);

    ctx.strokeStyle = 'rgba(255, 196, 92, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-8, headY - 0.5);
    ctx.lineTo(-4.5, headY - 3.2);
    ctx.moveTo(3, headY - 0.5);
    ctx.lineTo(6.5, headY - 3.2);
    ctx.stroke();
  }

  // Wide-brimmed noir fedora
  ctx.fillStyle = '#18151a';
  ctx.beginPath();
  ctx.ellipse(0, headY - (horseActive ? 8.5 : 6.5), 22, 4.4, horseActive ? -0.14 : -0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#242029';
  ctx.beginPath();
  ctx.moveTo(-11.5, headY - (horseActive ? 9 : 7));
  ctx.lineTo(-9, headY - 19);
  ctx.quadraticCurveTo(0, headY - 21, 9, headY - 19);
  ctx.lineTo(11.5, headY - (horseActive ? 9 : 7));
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b45309';
  ctx.fillRect(-10.8, headY - (horseActive ? 12 : 10), 21.6, 2.6);

  if (horseActive) {
    drawOpenBaskerBriefcase(ctx, basker, nowSec);
  } else {
    drawBaskerBriefcase(ctx, basker, nowSec);
  }

  if (thermalMode) {
    drawPatronThermalXray(ctx, 1, headY, bob, '#f59e0b', nowSec, true);
  }

  ctx.restore();
}

function drawOpenBaskerBriefcase(
  ctx: CanvasRenderingContext2D,
  basker: BaskerEntity,
  nowSec: number
): void {
  const pulse = 0.7 + Math.sin(nowSec * 6.5 + basker.boothSlot) * 0.3;

  // Flipped-open upper lid behind golden spill
  ctx.fillStyle = '#452411';
  roundedRectPath(ctx, -22, -13, 44, 17, 3.5);
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Radiant golden interior
  const goldGlow = ctx.createRadialGradient(0, 2, 2, 0, 2, 24);
  goldGlow.addColorStop(0, `rgba(254, 240, 138, ${0.95 * pulse})`);
  goldGlow.addColorStop(0.6, 'rgba(251, 191, 36, 0.7)');
  goldGlow.addColorStop(1, 'rgba(217, 119, 6, 0)');
  ctx.fillStyle = goldGlow;
  ctx.beginPath();
  ctx.ellipse(0, 2, 22, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  drawBaskerBriefcase(ctx, basker, nowSec);
}

function drawFlutteringBills(ctx: CanvasRenderingContext2D, nowSec: number, seed: number): void {
  for (let i = 0; i < 8; i += 1) {
    const t = (nowSec * 0.85 + i * 0.125 + seed * 0.17) % 1;
    const spread = Math.sin(i * 2.1 + seed) * 28;
    const bx = spread * t + Math.sin(nowSec * 6 + i * 1.4) * 5;
    const by = 4 - t * 44 + Math.pow(t, 2) * 14;
    const rot = nowSec * 5 + i * 0.9;
    const alpha = Math.sin(t * Math.PI);

    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.translate(bx, by);
    ctx.rotate(rot);
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 0.8;
    ctx.fillRect(-4.5, -2.5, 9, 5);
    ctx.strokeRect(-4.5, -2.5, 9, 5);
    ctx.fillStyle = '#854d0e';
    ctx.font = 'bold 5px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$', 0, 0.4);
    ctx.restore();
  }
}

function drawBaskerBriefcase(
  ctx: CanvasRenderingContext2D,
  basker: BaskerEntity,
  nowSec: number
): void {
  const pulse = 0.65 + Math.sin(nowSec * 5.2 + basker.boothSlot) * 0.3;

  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 3, 5.5, Math.PI, Math.PI * 2);
  ctx.stroke();

  const caseGrad = ctx.createLinearGradient(-22, 3, 22, 26);
  caseGrad.addColorStop(0, '#5a321a');
  caseGrad.addColorStop(1, '#31190b');
  ctx.fillStyle = caseGrad;
  roundedRectPath(ctx, -22, 3, 44, 24, 4);
  ctx.fill();

  ctx.strokeStyle = `rgba(251, 191, 36, ${0.5 + pulse * 0.35})`;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = `rgba(252, 211, 77, ${0.8 + pulse * 0.2})`;
  roundedRectPath(ctx, -15, 2, 5, 4, 1);
  ctx.fill();
  roundedRectPath(ctx, 10, 2, 5, 4, 1);
  ctx.fill();

  const hoardedText = formatHoardedCash(basker.hoarded);
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 10.5px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(hoardedText, 0, 13.5);

  const maxPips = Math.max(1, Math.min(8, basker.maxTaps));
  const filledPips = Math.round((basker.taps / Math.max(1, basker.maxTaps)) * maxPips);
  const pipSpacing = Math.min(5.2, 34 / maxPips);
  const startPipX = -((maxPips - 1) * pipSpacing) / 2;

  for (let i = 0; i < maxPips; i += 1) {
    const px = startPipX + i * pipSpacing;
    const isHit = i < filledPips;
    ctx.fillStyle = isHit ? '#4ade80' : 'rgba(251, 191, 36, 0.32)';
    ctx.beginPath();
    ctx.arc(px, 22.5, isHit ? 1.9 : 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSiphonMotes(ctx: CanvasRenderingContext2D, nowSec: number, seed: number): void {
  for (let i = 0; i < 5; i += 1) {
    const t = (nowSec * 0.65 + i * 0.2 + seed * 0.13) % 1;
    const angle = i * 1.25 + seed;
    const startX = Math.cos(angle) * 44;
    const startY = -24 + Math.sin(angle) * 16;
    const mx = startX * (1 - t) + Math.sin(t * Math.PI) * 6;
    const my = startY * (1 - t) + 12 * t;
    const alpha = Math.sin(t * Math.PI) * 0.85;

    ctx.fillStyle = `rgba(251, 191, 36, ${alpha})`;
    ctx.beginPath();
    ctx.arc(mx, my, 2.2 * (1 - t * 0.35), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawOrderBubble(
  ctx: CanvasRenderingContext2D,
  order: PatronOrder,
  bx: number,
  by: number,
  tailTargetX: number,
  tailTargetY: number,
  nowSec: number
): void {
  const ratio = clamp(order.ttl / Math.max(0.01, order.maxTtl), 0, 1);
  const urgent = ratio < 0.28;
  const bob = Math.sin(nowSec * 3.4 + bx * 0.05) * 1.8;
  const cy = by + bob;
  const r = 21;

  ctx.save();

  ctx.fillStyle = 'rgba(18, 9, 5, 0.35)';
  ctx.beginPath();
  ctx.arc(bx, cy + 2.5, r + 1.5, 0, Math.PI * 2);
  ctx.fill();

  const dx = clamp(tailTargetX - bx, -14, 14);
  const dy = clamp(tailTargetY - cy, 18, 34);
  ctx.fillStyle = '#fdf4e3';
  ctx.strokeStyle = urgent ? '#dc2626' : '#6c472c';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(bx - 5, cy + r - 3);
  ctx.lineTo(bx + dx * 0.45, cy + dy * 0.65);
  ctx.lineTo(bx + 5, cy + r - 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fdf4e3';
  ctx.beginPath();
  ctx.arc(bx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(120, 82, 50, 0.22)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(bx, cy, r - 1.5, 0, Math.PI * 2);
  ctx.stroke();

  const arcColor = ratio > 0.5 ? '#22c55e' : ratio > 0.25 ? '#f59e0b' : '#ef4444';
  ctx.strokeStyle = arcColor;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(bx, cy, r - 1.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
  ctx.stroke();

  drawOrderItemIcon(ctx, order.item, bx, cy, nowSec);

  ctx.restore();
}

function drawOrderItemIcon(
  ctx: CanvasRenderingContext2D,
  item: PatronOrder['item'],
  cx: number,
  cy: number,
  nowSec: number
): void {
  ctx.save();
  ctx.translate(cx, cy);

  if (item === 'latte' || item === 'sunlatte') {
    if (item === 'sunlatte') {
      const glow = 0.55 + Math.sin(nowSec * 6) * 0.25;
      const sun = ctx.createRadialGradient(0, -1, 2, 0, -1, 14);
      sun.addColorStop(0, `rgba(253, 224, 71, ${glow})`);
      sun.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = sun;
      ctx.beginPath();
      ctx.arc(0, -1, 14, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 + nowSec * 0.8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 9, Math.sin(a) * 9);
        ctx.lineTo(Math.cos(a) * 12.5, Math.sin(a) * 12.5);
        ctx.stroke();
      }
    }

    ctx.fillStyle = '#d6c3a5';
    ctx.beginPath();
    ctx.ellipse(0, 7.5, 9, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = item === 'sunlatte' ? '#d97706' : '#8b5e3c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(6.2, 1.5, 3, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();

    ctx.fillStyle = item === 'sunlatte' ? '#fef08a' : '#f3e5cf';
    ctx.strokeStyle = item === 'sunlatte' ? '#b45309' : '#6c472c';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-6, -3);
    ctx.lineTo(6, -3);
    ctx.quadraticCurveTo(5.5, 6.5, 0, 6.8);
    ctx.quadraticCurveTo(-5.5, 6.5, -6, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = item === 'sunlatte' ? '#f59e0b' : '#9a5b2c';
    ctx.beginPath();
    ctx.ellipse(0, -3, 5.4, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff8eb';
    ctx.beginPath();
    ctx.arc(0, -3, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (item === 'panini') {
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.moveTo(-9, 5);
    ctx.lineTo(-2, -7);
    ctx.lineTo(9, 2);
    ctx.lineTo(1, 7.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(-7.5, 3.5);
    ctx.lineTo(7, 2.5);
    ctx.lineTo(1, 6.2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(-2.5, 3.5, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-4, -1);
    ctx.lineTo(0, -4);
    ctx.moveTo(-1, 1);
    ctx.lineTo(3, -2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  ctx.fillStyle = '#b45309';
  ctx.beginPath();
  ctx.ellipse(0, 3, 9.5, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.ellipse(-3, 0.5, 4.5, 3.8, -0.2, 0, Math.PI * 2);
  ctx.ellipse(3, 0.5, 4.5, 3.8, 0.2, 0, Math.PI * 2);
  ctx.ellipse(0, -2.5, 4.8, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.arc(-1.5, -3.5, 1.2, 0, Math.PI * 2);
  ctx.arc(2.5, -1, 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPatronThermalXray(
  ctx: CanvasRenderingContext2D,
  dir: 1 | -1,
  headY: number,
  breathY: number,
  scaleColor: string,
  nowSec: number,
  highlight: boolean
): void {
  ctx.save();

  const scanAlpha = highlight ? 0.88 : 0.72;
  ctx.fillStyle = 'rgba(6, 36, 26, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, -4 + breathY * 0.5, 20, 38, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = `rgba(110, 248, 172, ${scanAlpha})`;
  ctx.fillStyle = 'rgba(34, 197, 94, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-dir * 8, headY - 9);
  ctx.quadraticCurveTo(0, headY - 14, dir * 8, headY - 7);
  ctx.lineTo(dir * 20, headY - 1);
  ctx.quadraticCurveTo(dir * 22, headY + 3, dir * 18, headY + 5.5);
  ctx.lineTo(dir * 5, headY + 8);
  ctx.quadraticCurveTo(-dir * 5, headY + 9, -dir * 8, headY + 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let i = 0; i < 4; i += 1) {
    const cx = -dir * (3 + i * 2.5);
    const cy = headY - 11 + i * 2.2;
    ctx.moveTo(cx, cy + 2);
    ctx.lineTo(cx - dir * 3.5, cy - 2.5);
  }
  ctx.stroke();

  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.ellipse(dir * 5.5, headY - 3, 2.8, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#042f1a';
  ctx.fillRect(dir * 5.2, headY - 4.8, 1, 3.6);

  ctx.strokeStyle = `rgba(134, 239, 172, ${scanAlpha})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-dir * 2, headY + 8);
  ctx.quadraticCurveTo(-dir * 4, 8 + breathY, -dir * 2, 27);
  ctx.stroke();

  for (let r = 0; r < 4; r += 1) {
    const ry = -11 + r * 6 + breathY;
    ctx.beginPath();
    ctx.ellipse(0, ry, 10 - r * 0.9, 2.4, 0, 0, Math.PI);
    ctx.stroke();
  }

  ctx.strokeStyle = shadeHex(scaleColor, 45);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-dir * 2, 26);
  ctx.bezierCurveTo(-dir * 16, 31, -dir * 26, 22, -dir * 18, 15);
  ctx.stroke();

  const scanOffset = (nowSec * 24) % 4;
  ctx.strokeStyle = 'rgba(167, 243, 208, 0.24)';
  ctx.lineWidth = 0.85;
  for (let sy = headY - 14 + scanOffset; sy <= 30; sy += 4) {
    ctx.beginPath();
    ctx.moveTo(-19, sy);
    ctx.lineTo(19, sy);
    ctx.stroke();
  }

  ctx.restore();
}

function inferFacing(slot: VisualPatronSlot): 1 | -1 {
  if (slot.seatKind === 'stool') {
    return slot.x < 500 ? -1 : 1;
  }
  if (slot.x < 160 || (slot.x >= 250 && slot.x < 345)) {
    return 1;
  }
  return -1;
}

function formatHoardedCash(hoarded: number): string {
  const rounded = Math.max(0, Math.round(hoarded));
  if (rounded >= 1000000) {
    return `$${(rounded / 1000000).toFixed(1)}M`;
  }
  if (rounded >= 10000) {
    return `$${(rounded / 1000).toFixed(1)}k`;
  }
  return `$${rounded}`;
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number
): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.lineTo(cx + rx, cy);
  ctx.lineTo(cx, cy + ry);
  ctx.lineTo(cx - rx, cy);
  ctx.closePath();
}

function shadeHex(hex: string, delta: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = Number.parseInt(clean, 16);
  if (Number.isNaN(num)) return hex;
  const r = clamp(((num >> 16) & 255) + delta, 0, 255);
  const g = clamp(((num >> 8) & 255) + delta, 0, 255);
  const b = clamp((num & 255) + delta, 0, 255);
  return `rgb(${r}, ${g}, ${b})`;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
