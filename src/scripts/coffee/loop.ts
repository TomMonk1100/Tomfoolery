import { createCup, CUP_PX } from './milk';
import { playback, type Trace } from './replay';
import { drawFinish } from './ceramics';
import { paintPortrait } from './portrait';
import { createLatteGL, type LatteGL } from './gl-latte';
import type { Placement } from './studio';
import type { Scene } from './photo';

const le = (v: number, n = 4) => Uint8Array.from({length:n}, (_,i) => v >>> (8*i));
const chunk = (tag: string, data: Blob) => new Blob([tag, le(data.size), data, le(0, data.size % 2)]);

// Reuse the browser's still encoder. Keep only image chunks, never EXIF or ICC.
export async function animationFrame(still: Blob, width: number, height: number, ms: number) {
  const bytes = new DataView(await still.arrayBuffer());
  if (bytes.byteLength < 12 || bytes.getUint32(0) !== 0x52494646 || bytes.getUint32(8) !== 0x57454250) {
    throw Error('WebP encoder unavailable');
  }
  for (let i=12; i+8<=bytes.byteLength;) {
    const size = bytes.getUint32(i+4,true);
    const type = bytes.getUint32(i);
    if (i+8+size > bytes.byteLength) break;
    if (type === 0x56503820 || type === 0x5650384c) {
      return chunk('ANMF', new Blob([le(0,6),le(width-1,3),le(height-1,3),le(ms,3),le(2,1),
        still.slice(i,i+8+size),le(0,size%2)]));
    }
    i += 8+size+(size%2);
  }
  throw Error('WebP encoder unavailable');
}

export function assemble(frames: Blob[], w: number, h: number) {
  const body = new Blob(['WEBP', chunk('VP8X',new Blob([le(2),le(w-1,3),le(h-1,3)])),
    chunk('ANIM',new Blob([le(0,6)])), ...frames]);
  return new Blob(['RIFF',le(body.size),body],{type:'image/webp'});
}

function surface(w: number, h = w, alpha = false) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d', { alpha })!;
}

export async function makeLoop(head: Trace, photo: HTMLCanvasElement, scene: Scene | 'portrait',
  stale: () => boolean, progress: (pct: number) => void, placement?: Placement, sharedGl?: LatteGL | null) {
  const ownsGl = !(sharedGl && sharedGl.isAvailable());
  let loopGl: LatteGL | null = ownsGl ? createLatteGL() : sharedGl!;
  if (ownsGl && !loopGl!.isAvailable()) {
    loopGl!.dispose();
    loopGl = null;
  }
  try {
    const film = playback(head, createCup());
    const coffeeSize = loopGl ? 512 : CUP_PX;
    const coffee = surface(coffeeSize, coffeeSize, Boolean(loopGl));
    let pixels: ImageData | null = loopGl ? null : coffee.createImageData(CUP_PX, CUP_PX);
    let cpuScratch: CanvasRenderingContext2D | null = null;
    const out = surface(540, photo.height / 2);
    out.imageSmoothingEnabled = true;
    out.imageSmoothingQuality = 'high';
    const finish = document.createElement('canvas');
    finish.width = finish.height = scene === 'classic' ? 540 : 440;
    drawFinish(finish);
    const frames: Blob[] = [];
    const count = Math.min(84, head.count, Math.max(24, Math.ceil(head.time * 15)));
    for (let i = 0; i <= count; i++) {
      if (stale()) return;
      while (!film.seek(i / count)) {
        if (stale()) return;
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      if (loopGl && loopGl.isAvailable() && loopGl.renderToCanvas(film.target.surface(), coffee.canvas, coffeeSize, {
        scene,
        showInk: true,
        time: i / count,
      })) {
        // Rendered via WebGL2 directly into coffee.canvas at 512x512.
      } else {
        if (coffeeSize !== CUP_PX) {
          if (!cpuScratch) cpuScratch = surface(CUP_PX);
          if (!pixels) pixels = cpuScratch.createImageData(CUP_PX, CUP_PX);
          film.target.paint(pixels.data);
          cpuScratch.putImageData(pixels, 0, 0);
          coffee.clearRect(0, 0, coffeeSize, coffeeSize);
          coffee.drawImage(cpuScratch.canvas, 0, 0, coffeeSize, coffeeSize);
        } else {
          if (!pixels) pixels = coffee.createImageData(CUP_PX, CUP_PX);
          film.target.paint(pixels.data);
          coffee.putImageData(pixels, 0, 0);
        }
      }
      out.drawImage(photo, 0, 0, 540, out.canvas.height);
      out.save();
      if (scene === 'portrait') {
        out.scale(.5, .5);
        paintPortrait(out, coffee.canvas);
      } else {
        const r = finish.width * .355;
        if (placement) {
          out.translate(540 * placement.x, 540 * placement.y);
          out.scale(placement.scale, placement.scale);
        } else out.translate(270, 270);
        out.beginPath();
        out.arc(0, 0, r, 0, Math.PI * 2);
        out.clip();
        out.drawImage(coffee.canvas, -r, -r, 2 * r, 2 * r);
        out.drawImage(finish, -finish.width / 2, -finish.height / 2);
        if (scene === 'night') {
          out.fillStyle = '#ec923c12';
          out.fillRect(-r, -r, 2 * r, 2 * r);
        }
      }
      out.restore();
      const still = await new Promise<Blob>((resolve, reject) =>
        out.canvas.toBlob(b => b ? resolve(b) : reject(), 'image/webp', .87));
      if (stale()) return;
      frames.push(await animationFrame(still, 540, out.canvas.height, i === count ? 1600 : i === 0 ? 360 : 75));
      if (stale()) return;
      progress(Math.round(i / count * 100));
    }
    return assemble(frames, 540, out.canvas.height);
  } finally {
    if (ownsGl) loopGl?.dispose();
  }
}
