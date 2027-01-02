import type { BoardState } from '../sim/types';
import { BOARD_H, BOARD_W } from '../sim/types';
import { createVisualEffects, renderBoard } from './renderer';

type Frame = { board: BoardState; points: number; hits: number };
export type Highlight = { frames: Frame[]; caption: string; merit: number };
const fps = 24;
const maxFrames = fps * 8;
const copy = <T extends object>(values: T[]) => values.map(value => ({...value}));

// Store only the visible state at 24 Hz. Static geometry, immutable trail
// points and artwork are shared. No simulation, sound or save writes on seek.
export class ShotReel {
  private current: Frame[] = [];
  private tick = 0;
  private peak = 0;
  private bestLabel = '';
  best: Highlight | null = null;
  last: Highlight | null = null;

  record(b: BoardState) {
    if (b.phase !== 'flying' && b.phase !== 'fever') return;
    if (this.tick++ % 5) return;
    const time = b.simTick;
    const board: BoardState = {
      ...b, simTick: time, events: [], styleShots: [], cannons: copy(b.cannons),
      pegs: copy(b.pegs.filter(p => !p.removed && (!p.lit || p.pulse > 0))),
      balls: b.balls.filter(x => x.active).map(x => ({...x,trail:x.trail.slice()})),
      catcher:{...b.catcher}, flippers:[{...b.flippers[0]},{...b.flippers[1]}],
      bumpers:copy(b.bumpers), portals:copy(b.portals), steamPuffs:copy(b.steamPuffs),
      lightningArcs:copy(b.lightningArcs), feverCupHits:b.feverCupHits.slice(),
    };
    const hits = b.cannons.reduce((n,c) => n+c.shotPegsHit,0);
    const points = b.cannons.reduce((n,c) => n+Math.round(c.shotPegSum*Math.max(1,c.shotPegsHit)+c.styleBonusThisShot),0);
    this.current.push({board, hits, points});
    if (this.current.length > maxFrames) this.current.shift();
  }

  mark(label: string, merit: number) {
    if (merit > this.peak) { this.bestLabel = label; this.peak = merit; }
  }

  finish() {
    const frames = this.current;
    const end = frames.at(-1);
    if (end && frames.length > 2) {
      const caption = this.bestLabel || (end.hits ? end.hits + (end.hits === 1 ? ' hit' : ' hits') : 'Last shot');
      const merit = end.points + this.peak;
      this.last = {frames, caption, merit};
      if (!this.best || merit >= this.best.merit) this.best = this.last;
    }
    this.current = [];
    this.tick = this.peak = 0;
    this.bestLabel = '';
  }
}

export function showReplay(root: HTMLElement, shot: Highlight, reduced: boolean): () => void {
  const dialog = document.createElement('dialog');
  dialog.className = 'pg-replay';
  dialog.setAttribute('aria-label','Shot replay');
  dialog.innerHTML = `<header><strong></strong><button type="button" data-close>Close</button></header>
    <canvas width="800" height="620" aria-label="Recorded shot"></canvas>
    <input type="range" min="0" step="1" aria-label="Replay position">
    <footer><button type="button" data-play></button><button type="button" data-speed>1×</button>
      <output></output><button type="button" data-photo>Save photo</button></footer>`;
  const canvas = dialog.querySelector('canvas')!;
  const ctx = canvas.getContext('2d')!;
  const seek = dialog.querySelector('input')!;
  const play = dialog.querySelector<HTMLButtonElement>('[data-play]')!;
  const speed = dialog.querySelector<HTMLButtonElement>('[data-speed]')!;
  const output = dialog.querySelector('output')!;
  const count = shot.frames.length;
  dialog.querySelector('strong')!.textContent = 'Replay · ' + shot.caption;
  seek.max = String(count - 1);
  let playing = !reduced, rate = 1, pos = 0, last = performance.now(), raf = 0;
  const fx = createVisualEffects();
  function paint() {
    const frame = shot.frames[Math.floor(pos)];
    renderBoard(ctx,frame.board,fx,reduced);
    output.textContent = frame.hits + (frame.hits === 1 ? ' hit' : ' hits') + ' · ' + frame.points.toLocaleString('en-US');
    play.textContent = playing ? 'Pause' : pos >= count-1 ? 'Again' : 'Play';
    seek.value = String(Math.floor(pos));
  }
  function loop(now: number) {
    if (!playing) return;
    const previous = Math.floor(pos);
    pos = Math.min(count-1, pos + Math.min(100,now-last)*fps*rate/1000);
    last = now;
    if (pos >= count-1) playing = false;
    if (previous !== Math.floor(pos) || !playing) paint();
    if (playing) raf = requestAnimationFrame(loop);
  }
  play.onclick = () => {
    playing = !playing;
    if (pos >= count-1) pos = 0;
    last = performance.now();
    cancelAnimationFrame(raf);
    paint();
    if (playing) raf = requestAnimationFrame(loop);
  };
  speed.onclick = () => {
    rate = rate === 1 ? 0.5 : rate === 0.5 ? 0.25 : 1;
    speed.textContent = rate + '×';
  };
  seek.oninput = () => { playing = false; pos = Number(seek.value); paint(); };
  dialog.querySelector<HTMLButtonElement>('[data-photo]')!.onclick = () => {
    const photo = document.createElement('canvas');
    photo.width = BOARD_W; photo.height = BOARD_H+66;
    const c = photo.getContext('2d')!;
    c.drawImage(canvas,0,0);
    c.fillStyle = '#092425'; c.fillRect(0,BOARD_H,BOARD_W,66);
    c.font = 'bold 22px system-ui'; c.fillStyle = '#ffe29a';
    c.fillText('Jungle Bounce  ·  ' + shot.caption,22,BOARD_H+40,440);
    c.textAlign = 'right'; c.fillStyle = '#fff9df';
    c.fillText(output.textContent ?? '',BOARD_W-22,BOARD_H+40,290);
    const link = document.createElement('a');
    link.download = 'JungleBounce.png';
    link.href = photo.toDataURL('image/png');
    link.click();
  };
  const close = () => { playing = false; cancelAnimationFrame(raf); dialog.remove(); };
  dialog.onclose = close;
  dialog.querySelector<HTMLButtonElement>('[data-close]')!.onclick = () => dialog.close();
  root.append(dialog);
  dialog.showModal();
  paint();
  if (playing) raf = requestAnimationFrame(loop);
  return close;
}
