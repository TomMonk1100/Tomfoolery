import type { FidgetKind, PatronProfile } from '../types';
import { drawDiamond, shadeHex } from './patrons';

/**
 * The eight fidgets. Each lizard tell has an innocent lookalike in the same
 * spot, so the game is about looking closely rather than reacting to movement.
 * Every one is driven by its own progress `t` (0..1), never the wall clock.
 */
export interface FidgetView {
  kind: FidgetKind;
  t: number;
}

/** Rises, holds, and falls. */
function envelope(t: number, edge = 0.22): number {
  const raw = Math.min(1, t / edge, (1 - t) / edge);
  return raw <= 0 ? 0 : raw * raw * (3 - 2 * raw);
}

/** 0 -> 1 -> 0, `count` times. */
function pulses(t: number, count: number): number {
  return Math.abs(Math.sin(t * Math.PI * count));
}

/** Tails, drawn before the body so they come out from behind the stool. */
export function drawFidgetBehind(
  ctx: CanvasRenderingContext2D,
  { kind, t }: FidgetView,
  dir: 1 | -1,
  patron: PatronProfile,
  nowSec: number
): void {
  if (kind !== 'lizard_tail' && kind !== 'dog_tail') return;
  const up = envelope(t, 0.3);
  const side = -dir;
  ctx.save();
  ctx.translate(side * 26, 34 + (1 - up) * 34);
  ctx.scale(side, 1);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'lizard_tail') {
    // Slow, tapering, ridged, and it curls at the tip.
    const curl = Math.sin(t * Math.PI * 2) * 3;
    const at = (u: number): [number, number] => [
      Math.sin(u * 2.6) * 7 + curl * u,
      -u * 30 + Math.max(0, u - 0.75) * 26
    ];
    for (const [grow, color] of [[1.6, 'rgba(16, 20, 10, 0.55)'], [0, patron.scaleColor]] as const) {
      ctx.strokeStyle = color;
      for (let i = 0; i < 16; i += 1) {
        const [x0, y0] = at(i / 16);
        const [x1, y1] = at((i + 1) / 16);
        ctx.lineWidth = 7 * (1 - i / 17) + 0.8 + grow;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
    }
    ctx.fillStyle = shadeHex(patron.scaleColor, 48);
    for (let i = 1; i < 6; i += 1) {
      const [x, y] = at(i / 7);
      drawDiamond(ctx, x, y, 1.9 - i * 0.2, 1.3);
      ctx.fill();
    }
  } else {
    // Fast, fluffy, white-tipped. Somebody brought their dog.
    ctx.rotate(Math.sin(nowSec * 17) * 0.34 + 0.12);
    ctx.fillStyle = '#b98146';
    ctx.strokeStyle = 'rgba(48, 26, 12, 0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-3, 4);
    ctx.quadraticCurveTo(-7, -9, -3, -19);
    ctx.quadraticCurveTo(0, -27, 6, -27);
    ctx.quadraticCurveTo(8, -18, 6, -11);
    ctx.quadraticCurveTo(6, -3, 3, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f6ead6';
    ctx.beginPath();
    ctx.moveTo(-2.6, -20);
    ctx.quadraticCurveTo(0, -27, 6, -27);
    ctx.quadraticCurveTo(7.4, -21, 6.6, -16);
    ctx.lineTo(4, -19);
    ctx.lineTo(1.8, -15.5);
    ctx.lineTo(0, -19);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Mouth, cheek and ear fidgets, drawn over the head. */
export function drawFidgetOnFace(
  ctx: CanvasRenderingContext2D,
  { kind, t }: FidgetView,
  dir: 1 | -1,
  headY: number,
  patron: PatronProfile
): void {
  const mouthX = dir * 1.6;
  const mouthY = headY + 8.4;

  if (kind === 'forked_tongue') {
    const out = pulses(t, 2);
    if (out < 0.08) return;
    const tipX = mouthX + dir * out * 10;
    const tipY = mouthY + out * 2.6;
    ctx.save();
    ctx.strokeStyle = '#d8395f';
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(mouthX, mouthY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX + dir * 3.4, tipY - 2.2);
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX + dir * 3.2, tipY + 2.4);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (kind === 'licked_lips') {
    const x = mouthX + Math.sin((t - 0.5) * Math.PI) * 3;
    ctx.save();
    ctx.globalAlpha = envelope(t, 0.15);
    ctx.fillStyle = '#e2788a';
    ctx.strokeStyle = 'rgba(110, 40, 44, 0.6)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.ellipse(x, mouthY + 0.9, 2.3, 1.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (kind === 'cheek_scales') {
    ctx.save();
    for (const [i, [x, y]] of ([[-9.6, 1.5], [-7.4, 3.8], [-9.6, 6], [-5.4, 6.2], [-7.3, 8.4], [-3.4, 8.8]] as const).entries()) {
      ctx.globalAlpha = envelope(Math.max(0, Math.min(1, t * 1.25 - i * 0.05))) * 0.95;
      ctx.fillStyle = patron.scaleColor;
      ctx.strokeStyle = 'rgba(190, 244, 200, 0.8)';
      ctx.lineWidth = 0.4;
      drawDiamond(ctx, dir * x, headY + y, 2, 1.7);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (kind === 'earring_glint') {
    const size = envelope(t, 0.4) * 5.6;
    ctx.save();
    ctx.translate(-dir * 12.8, headY + 5.4);
    ctx.rotate(t * 0.9);
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const r = i % 2 ? size * 0.2 : size;
      ctx.lineTo(Math.cos((i * Math.PI) / 4) * r, Math.sin((i * Math.PI) / 4) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

/** Blinks. Returns true when it has drawn the eyes itself. */
export function drawFidgetEyes(
  ctx: CanvasRenderingContext2D,
  { kind, t }: FidgetView,
  eyes: readonly number[],
  eyeY: number
): boolean {
  if (kind !== 'side_blink' && kind !== 'hard_blink') return false;
  const shut = Math.min(1, pulses(t, 2) * 1.35);
  const rx = 2.9;
  const ry = 2.5;
  for (const ex of eyes) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#fbf5ea';
    ctx.fill();
    ctx.clip();
    if (kind === 'side_blink') {
      // Slit pupil, and pale lids that meet in the middle from the sides.
      ctx.fillStyle = '#a9b43c';
      ctx.fillRect(ex - rx, eyeY - ry, rx * 2, ry * 2);
      ctx.fillStyle = '#14120c';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 0.65, 2.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d5e2c4';
      ctx.fillRect(ex - rx, eyeY - ry, rx * shut, ry * 2);
      ctx.fillRect(ex + rx - rx * shut, eyeY - ry, rx * shut, ry * 2);
      if (shut > 0.95) {
        ctx.fillStyle = '#6f7d5a';
        ctx.fillRect(ex - 0.3, eyeY - ry, 0.6, ry * 2);
      }
    } else {
      // Ordinary lids, top to bottom, squeezed a bit too hard.
      ctx.fillStyle = '#1e1410';
      ctx.beginPath();
      ctx.arc(ex, eyeY, 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b98a68';
      ctx.fillRect(ex - rx, eyeY - ry, rx * 2, ry * 2 * shut);
      ctx.fillStyle = '#3a2219';
      ctx.fillRect(ex - rx, eyeY - ry + ry * 2 * shut - 0.7, rx * 2, 0.7);
    }
    ctx.restore();
  }
  return true;
}
