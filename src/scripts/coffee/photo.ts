/** Share the exact glaze, scale and lighting of the playable cup with its photo.
 * Only the pigment buffer is passed in. Hints, references and cursors stay out. */
import { drawTable, drawFinish } from './ceramics';
import { frameDesk } from './desk';

export type Scene = 'classic' | 'desk' | 'night';
export type Glaze = Parameters<typeof drawTable>[1];
export const PHOTO_PX = 1080;

let cachedFinish: HTMLCanvasElement | null = null;
function getFinish(): HTMLCanvasElement {
  if (!cachedFinish) {
    cachedFinish = document.createElement('canvas');
    cachedFinish.width = cachedFinish.height = PHOTO_PX;
    drawFinish(cachedFinish);
  }
  return cachedFinish;
}

export function drawPhoto(coffee: HTMLCanvasElement, glaze: Glaze, wood = true, scene: Scene = 'classic') {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PHOTO_PX;
  drawTable(canvas, glaze, wood && scene === 'classic');
  const g = canvas.getContext('2d')!;
  g.save();
  g.beginPath();
  g.arc(540, 540, 0.355 * PHOTO_PX, 0, Math.PI * 2);
  g.clip();
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(coffee, 0.145 * PHOTO_PX, 0.145 * PHOTO_PX, 0.71 * PHOTO_PX, 0.71 * PHOTO_PX);
  g.restore();
  g.drawImage(getFinish(), 0, 0);
  if (scene === 'classic') return canvas;
  const photo = document.createElement('canvas');
  photo.width = photo.height = PHOTO_PX;
  frameDesk(photo.getContext('2d')!, canvas, scene === 'night');
  return photo;
}
