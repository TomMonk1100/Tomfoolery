import { tools } from '../art/materials';
import { renderCharacter } from '../art/rig/render';
import { solveSkeleton } from '../art/rig/skeleton';
import type { AppearanceRecipe, CharacterPresetDef } from '../sim/appearance';

const backgrounds = {
  baker: ['#e5a966', '#a15741'],
  reader: ['#c29fad', '#745a79'],
  musician: ['#e4ab8d', '#9b5660'],
  gardener: ['#b3c198', '#497368'],
} as const;

// Frame the eyes from the rig, so short and tall residents share a sightline.
// Leave room above the brows for hair, hats and ties.
export function paintPortrait(ctx: CanvasRenderingContext2D, appearance: AppearanceRecipe) {
  const { width, height } = ctx.canvas;
  const { headCenter, headRy } = solveSkeleton(appearance.build, {
    facing: 'front', pose: 'standing', posture: appearance.mannerism.posture,
  });
  const [light, shadow] = backgrounds[appearance.mannerism.habit];
  const wash = ctx.createLinearGradient(0, height, width, 0);
  wash.addColorStop(0, shadow);
  wash.addColorStop(1, light);
  ctx.save();
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#ffe5ac2b';
  ctx.beginPath();
  ctx.ellipse(width * 0.51, height * 0.74, width * 0.43, height * 0.65, 0, 0, Math.PI * 2);
  ctx.fill();
  // A pair of fine, broken gilt arcs on the same paper as the kitchen.
  const { grain } = tools(ctx);
  grain(`M0 0H${width}V${height}H0Z`, 0.13);
  ctx.strokeStyle = '#ffde9d88';
  ctx.lineWidth = 1;
  for (const [start, end] of [[-1.34, 0.21], [Math.PI - 0.21, Math.PI + 1.34]]) {
    ctx.beginPath();
    ctx.ellipse(width * 0.5, height * 0.77, width * 0.45, height * 0.69,
      0, start, end);
    ctx.stroke();
  }
  const scale = height / (3.32 * headRy);
  ctx.translate(width / 2, height * 0.54);
  ctx.scale(scale, scale);
  ctx.translate(-headCenter.x, -headCenter.y);
  renderCharacter(ctx, appearance, { lightKey: 'dusk', expression: 'warm_smile' });
  ctx.restore();
}

export function portraitButton(preset: CharacterPresetDef) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'pl-portrait';
  button.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-description', preset.note);
  button.title = preset.note;
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 160;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (ctx) {
    paintPortrait(ctx, preset.appearance);
    button.append(canvas);
  }
  const label = document.createElement('span');
  label.textContent = preset.label;
  button.append(label);
  return button;
}
