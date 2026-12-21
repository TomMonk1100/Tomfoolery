import type { Drink, FidgetKind, PatronProfile } from '../types';
import { drawFidgetBehind, drawFidgetOnFace, drawFidgetEyes } from './fidgets';

/** Everything needed to draw one guest at the counter. */
export interface GuestView {
  patron: PatronProfile;
  x: number;
  y: number;
  scale: number;
  dir: 1 | -1;
  /** Current fidget and its progress 0..1. */
  fidget: { kind: FidgetKind; t: number } | null;
  /** Drink in hand, once served. */
  drink: Drink | null;
  /** Progress 0..1 through the reaction to a drink. */
  reaction: number;
  /** Disguise off: draw the real lizard. */
  revealed: boolean;
  /** Bad reaction: wide eyes and a hop. */
  startled: boolean;
  phase: number;
}

type CollarStyle = 'scarf' | 'lapels' | 'knit' | 'zip';
type HairStyle = 'waves' | 'bun' | 'curls' | 'swept' | 'parted';
type Pose = 'newspaper' | 'laptop' | 'waiting';

interface PatronStyleTraits {
  collar: CollarStyle;
  hair: HairStyle;
  hairColor: string;
  pose: Pose;
}

const DEFAULT_TRAITS: PatronStyleTraits = {
  collar: 'lapels',
  hair: 'parted',
  hairColor: '#2d1c14',
  pose: 'waiting'
};

const PATRON_TRAIT_MAP: Readonly<Record<string, PatronStyleTraits>> = {
  artie_choke: { collar: 'lapels', hair: 'parted', hairColor: '#36261a', pose: 'newspaper' },
  sandy_scales: { collar: 'knit', hair: 'waves', hairColor: '#5c3a21', pose: 'waiting' },
  iggy_iguana: { collar: 'zip', hair: 'swept', hairColor: '#243022', pose: 'newspaper' },
  veronica_iper: { collar: 'scarf', hair: 'bun', hairColor: '#231829', pose: 'waiting' },
  shelly_carr: { collar: 'knit', hair: 'waves', hairColor: '#2c221e', pose: 'waiting' },
  carl_chameleon: { collar: 'lapels', hair: 'parted', hairColor: '#4a3c28', pose: 'laptop' },
  basil_isk: { collar: 'zip', hair: 'swept', hairColor: '#4c2617', pose: 'laptop' },
  gator_greg: { collar: 'zip', hair: 'swept', hairColor: '#1f2624', pose: 'newspaper' },
  geoffrey_gecko: { collar: 'knit', hair: 'curls', hairColor: '#694418', pose: 'waiting' },
  python_pam: { collar: 'scarf', hair: 'curls', hairColor: '#3b2416', pose: 'laptop' },
  monitor_mark: { collar: 'lapels', hair: 'parted', hairColor: '#24292e', pose: 'laptop' },
  tuatara_tina: { collar: 'scarf', hair: 'waves', hairColor: '#1d1c33', pose: 'waiting' }
};

/** Draws a guest from the counter up, with y = 0 around the chest. */
export function drawGuest(ctx: CanvasRenderingContext2D, guest: GuestView, nowSec: number): void {
  const { patron, dir, phase, revealed, fidget } = guest;
  const traits = PATRON_TRAIT_MAP[patron.id] ?? DEFAULT_TRAITS;
  const startle = guest.startled ? clamp(1 - guest.reaction * 1.6, 0, 1) : 0;
  const hop = -Math.abs(Math.sin(startle * Math.PI * 2)) * startle * 9;
  const typing = traits.pose === 'laptop' && !guest.drink;
  const breathY = Math.sin(nowSec * 2.05 + phase) * 1.35 + (typing ? 1.6 : 0);
  const headY = -37 + Math.sin(nowSec * 1.55 + phase * 1.25) * 1.2 + (typing ? 2.2 : 0);
  const rim = 0.42;

  ctx.save();
  ctx.translate(guest.x, guest.y + hop * guest.scale);
  ctx.scale(guest.scale, guest.scale);

  if (revealed) {
    drawRevealedTail(ctx, patron.scaleColor, dir, nowSec, phase);
  } else {
    if (fidget) drawFidgetBehind(ctx, fidget, dir, patron, nowSec);
    drawBackHair(ctx, traits, patron.hatStyle, dir, headY);
  }

  drawPatronTorso(ctx, patron, traits, dir, breathY, rim, revealed);

  if (revealed) {
    drawFullLizardHead(ctx, patron, dir, headY, startle, rim, nowSec, phase);
    if (guest.drink) drawCelebrationMugArm(ctx, patron, dir, breathY, phase, nowSec, guest.drink);
    ctx.restore();
    return;
  }

  drawPatronHead(ctx, patron, traits, dir, headY, breathY, guest.startled ? 1 : 0, rim, nowSec);
  if (fidget) drawFidgetOnFace(ctx, fidget, dir, headY, patron);
  drawEyes(ctx, traits, dir, headY, guest, nowSec);
  if (patron.glasses) drawRoundGlasses(ctx, dir, headY - 2);
  drawFrontHairAndHat(ctx, patron, traits, dir, headY);

  if (guest.drink) {
    const sip = guest.startled ? 0 : Math.sin(clamp(guest.reaction * 2.4 - 0.5, 0, 1) * Math.PI);
    drawCradledMug(ctx, patron, dir, breathY, sip, phase, nowSec, guest.drink);
  } else {
    drawWaitingArms(ctx, patron, traits, dir, breathY, phase, nowSec);
  }
  ctx.restore();
}

function drawEyes(
  ctx: CanvasRenderingContext2D,
  traits: PatronStyleTraits,
  dir: 1 | -1,
  headY: number,
  guest: GuestView,
  nowSec: number
): void {
  const eyeY = headY - 2;
  const eyes: [number, number] = [-4.2 + dir * 2.2, 4.2 + dir * 2.2];
  const browLift = guest.startled ? -2.2 : 0;

  ctx.strokeStyle = traits.hairColor;
  ctx.lineWidth = 1.45;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const ex of eyes) {
    ctx.moveTo(ex - 2.5, eyeY - 4.4 + browLift);
    ctx.quadraticCurveTo(ex, eyeY - 5.6 + browLift, ex + 2.5, eyeY - 4.4 + browLift);
  }
  ctx.stroke();

  if (guest.fidget && drawFidgetEyes(ctx, guest.fidget, eyes, eyeY)) return;

  const blinking = !guest.startled && !guest.fidget && (nowSec * 0.72 + guest.phase * 0.9) % 4.4 > 4.28;
  if (blinking) {
    ctx.strokeStyle = '#2d1c15';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (const ex of eyes) {
      ctx.moveTo(ex - 2.3, eyeY + 0.4);
      ctx.quadraticCurveTo(ex, eyeY + 1.7, ex + 2.3, eyeY + 0.4);
    }
    ctx.stroke();
    return;
  }

  for (const ex of eyes) {
    ctx.fillStyle = '#fbf5ea';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, guest.startled ? 3.1 : 2.6, guest.startled ? 3.1 : 1.75, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!guest.startled) {
      ctx.strokeStyle = '#3a2219';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 2.7, 1.8, 0, Math.PI * 1.02, Math.PI * 1.98);
      ctx.stroke();
    }
    ctx.fillStyle = '#1e1410';
    ctx.beginPath();
    ctx.arc(ex, eyeY, 1.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 248, 232, 0.88)';
    ctx.beginPath();
    ctx.arc(ex - 0.6, eyeY - 0.6, 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRevealedTail(
  ctx: CanvasRenderingContext2D,
  scaleColor: string,
  dir: 1 | -1,
  nowSec: number,
  phase: number
): void {
  const sway = Math.sin(nowSec * 5 + phase) * 6;
  const side = -dir;
  ctx.lineCap = 'round';
  for (const [width, delta, dy] of [[6.4, 0, 0], [2.2, 34, 1.2]] as const) {
    ctx.strokeStyle = shadeHex(scaleColor, delta);
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(side * 13, 25 + dy);
    ctx.bezierCurveTo(side * 26, 31 + dy, side * 31, 20 + sway * 0.5 + dy, side * 33, 4 + sway + dy);
    ctx.stroke();
  }
}

function drawPatronTorso(
  ctx: CanvasRenderingContext2D,
  patron: PatronProfile,
  traits: PatronStyleTraits,
  dir: 1 | -1,
  breathY: number,
  rimIntensity: number,
  revealed: boolean
): void {
  const leanX = !revealed && (traits.pose === 'newspaper' || traits.pose === 'laptop') ? dir * 2.4 : 0;
  const leftDrop = -0.8;
  const rightDrop = 1.0;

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
  nowSec: number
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

  // Nose bridge + soft side shadow
  const noseX = dir * 2.8;
  ctx.strokeStyle = skinShadow;
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(noseX - dir * 0.5, headY - 1.5);
  ctx.quadraticCurveTo(noseX + dir * 1.8, headY + 2.5, noseX - dir * 0.4, headY + 3.6);
  ctx.stroke();

  // Small gold stud. Everyone wears one, so it is never a clue on its own.
  ctx.fillStyle = '#e2b04a';
  ctx.beginPath();
  ctx.arc(earX, headY + 5.4, 0.85, 0, Math.PI * 2);
  ctx.fill();

  // Mouth (surprised 'o' when startled, relaxed smile otherwise)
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

function drawWaitingArms(
  ctx: CanvasRenderingContext2D,
  patron: PatronProfile,
  traits: PatronStyleTraits,
  dir: 1 | -1,
  breathY: number,
  sipPhase: number,
  nowSec: number
): void {
  const sleeveColor = shadeHex(patron.coatColor, -14);
  const sleeveShadow = shadeHex(patron.coatColor, -34);

  if (traits.pose === 'newspaper') {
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
    return;
  }

  // 'waiting': both hands resting on the counter, tapping now and then.
  const tap = Math.max(0, Math.sin(nowSec * 1.3 + sipPhase)) * Math.abs(Math.sin(nowSec * 9)) * 1.1;
  drawArmSleeve(ctx, -16, 16 + breathY, -8, 25, sleeveShadow);
  drawArmSleeve(ctx, 16, 16 + breathY, 8, 25, sleeveColor);
  drawHandClasping(ctx, -6.5, 25.5, patron.skinTone);
  drawHandClasping(ctx, 6.5, 25.5 - tap, patron.skinTone);
}

/** Two-handed mug cradle with a slow sip. */
function drawCradledMug(
  ctx: CanvasRenderingContext2D,
  patron: PatronProfile,
  dir: 1 | -1,
  breathY: number,
  sip: number,
  sipPhase: number,
  nowSec: number,
  drink: Drink
): void {
  const itemX = dir * (6.5 - sip * 3.8);
  const itemY = 12.5 + breathY * 0.6 - sip * 28.5;
  drawArmSleeve(ctx, -dir * 16, 17 + breathY, itemX - dir * 4.5, itemY + 2, shadeHex(patron.coatColor, -34));
  drawArmSleeve(ctx, dir * 16, 17 + breathY, itemX + dir * 4.5, itemY + 2, shadeHex(patron.coatColor, -14));
  drawMug(ctx, itemX, itemY, dir, sipPhase, nowSec, 1, drink);
  drawHandClasping(ctx, itemX - dir * 3.4, itemY + 1.5, patron.skinTone);
  drawHandClasping(ctx, itemX + dir * 3.0, itemY + 1.8, patron.skinTone);
}

function drawCelebrationMugArm(
  ctx: CanvasRenderingContext2D,
  patron: PatronProfile,
  dir: 1 | -1,
  breathY: number,
  sipPhase: number,
  nowSec: number,
  drink: Drink
): void {
  const waveAngle = Math.sin(nowSec * 6.5 + sipPhase) * 0.45;
  const waveX = dir * 21 + Math.sin(nowSec * 6.5 + sipPhase) * 4.5;
  const waveY = -20 + breathY * 0.5 - Math.abs(Math.cos(nowSec * 6.5 + sipPhase)) * 6;

  drawArmSleeve(ctx, dir * 16, 12 + breathY, waveX - dir * 2, waveY + 4, shadeHex(patron.coatColor, -10));

  ctx.save();
  ctx.translate(waveX, waveY);
  ctx.rotate(waveAngle);
  drawMug(ctx, 0, 0, dir, sipPhase, nowSec, 1.05, drink);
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

/** Coffee comes in white china. The lukewarm stone cup has a cricket on the rim. */
export function drawMug(
  ctx: CanvasRenderingContext2D,
  mx: number,
  my: number,
  dir: 1 | -1,
  sipPhase: number,
  nowSec: number,
  scale: number,
  drink: Drink
): void {
  const hot = drink === 'hot';
  ctx.save();
  ctx.translate(mx, my);
  ctx.scale(scale, scale);

  ctx.strokeStyle = hot ? '#dcd0ba' : '#7d8a72';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(dir * 4.5, 0, 3.1, -Math.PI * 0.5, Math.PI * 0.5, dir < 0);
  ctx.stroke();

  const mugGrad = ctx.createLinearGradient(-4.5, -5, 4.5, 5);
  mugGrad.addColorStop(0, hot ? '#f7efe0' : '#a5b096');
  mugGrad.addColorStop(1, hot ? '#d8c5a8' : '#6b7862');
  ctx.fillStyle = mugGrad;
  roundedRectPath(ctx, -4.6, -5, 9.2, 9.6, 2.4);
  ctx.fill();

  ctx.fillStyle = hot ? '#4e2c18' : '#8a8f3c';
  ctx.beginPath();
  ctx.ellipse(0, -4.4, 3.8, 1.3, 0, 0, Math.PI * 2);
  ctx.fill();

  if (!hot) {
    ctx.strokeStyle = '#3d4a1e';
    ctx.fillStyle = '#5d6f2c';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.ellipse(-1.6, -6, 2.3, 1.05, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-0.6, -5.6);
    ctx.lineTo(1, -7.8);
    ctx.lineTo(1.7, -4.9);
    ctx.moveTo(-3.6, -6.4);
    ctx.quadraticCurveTo(-5, -8.4, -6, -8);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const steamT = (nowSec * 1.4 + sipPhase) % 1;
  ctx.strokeStyle = `rgba(255, 245, 228, ${0.44 * (1 - steamT)})`;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-1, -7 - steamT * 6);
  ctx.quadraticCurveTo(1.5, -10 - steamT * 7, -0.8, -13 - steamT * 8);
  ctx.stroke();
  ctx.restore();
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

export function drawDiamond(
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

export function shadeHex(hex: string, delta: number): string {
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
