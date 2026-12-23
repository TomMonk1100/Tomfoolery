import { paintMeme } from './art/kitty';
import { MOTIF_CATALOG, type MotifId } from './sim/drawer';
import type { Pop, Who } from './cast';

const POPS: Record<Pop, readonly [string, string]> = {
  heart: ['♥', '#ff6f7d'], note: ['♪', '#ffd65c'], star: ['✦', '#ffe58a'], zzz: ['z', '#cfe3ff'], crumb: ['•', '#d99a55'],
  coin: ['●', '#ffc83d'], drop: ['●', '#8fd3ee'], puff: ['●', '#fff4e0'], question: ['?', '#fff4e0'],
};

export interface ScreenSpot { x: number; y: number }

/** Words, hearts and coins that float over the picture. The picture itself never redraws for them. */
export function createOverlay(host: HTMLElement) {
  const root = document.createElement('div');
  root.className = 'pl-overlay';
  root.setAttribute('aria-hidden', 'true');
  const ring = document.createElement('span');
  ring.className = 'pl-ring';
  ring.hidden = true;
  const toasts = document.createElement('div');
  toasts.className = 'pl-toasts';
  root.append(ring, toasts);
  host.append(root);

  const heads: Record<Who, ScreenSpot> = { me: { x: 0, y: 0 }, cat: { x: 0, y: 0 } };
  const bubbles: Partial<Record<Who, { el: HTMLElement; timer: number; width: number }>> = {};
  let still = false, poster: HTMLElement | null = null, posterTimer = 0;

  function drop(who: Who) {
    const b = bubbles[who];
    if (!b) return;
    clearTimeout(b.timer);
    b.el.remove();
    delete bubbles[who];
  }

  function place(who: Who) {
    const b = bubbles[who];
    if (!b) return;
    const half = b.width / 2 + 8, wide = root.clientWidth;
    const x = Math.max(half, Math.min(wide - half, heads[who].x));
    b.el.style.transform = `translate(${x}px, ${Math.max(who === 'me' ? 118 : 60, heads[who].y)}px) translate(-50%, -100%)`;
    b.el.style.setProperty('--tail', `${Math.max(-b.width / 2 + 16, Math.min(b.width / 2 - 16, heads[who].x - x))}px`);
  }

  function float(x: number, y: number, text: string, color: string, className: string) {
    const el = document.createElement('span');
    el.className = className;
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.color = color;
    el.style.setProperty('--dx', `${Math.round(Math.random() * 70 - 35)}px`);
    root.append(el);
    setTimeout(() => el.remove(), 1900);
  }

  return {
    say(who: Who, text: string, ms: number) {
      // Keep the room calm: one quiet bubble at a time.
      drop('me');
      drop('cat');
      const el = document.createElement('p');
      el.className = `pl-bubble pl-bubble-${who}`;
      el.textContent = text;
      root.append(el);
      bubbles[who] = { el, width: el.offsetWidth, timer: window.setTimeout(() => drop(who), ms) };
      place(who);
    },
    pop(who: Who, kind: Pop) {
      if (still && Math.random() > 0.3) return;
      const [text, color] = POPS[kind];
      // Offset gently to the upper-right/side so pops never cross speech-bubble text.
      const side = who === 'me' ? 74 + Math.random() * 28 : 48 + Math.random() * 20;
      const x = Math.min(root.clientWidth - 28, heads[who].x + (bubbles[who] ? side : (Math.random() - 0.5) * 56));
      const y = heads[who].y + (bubbles[who] ? 52 : 28);
      float(x, y, text, color, `pl-pop pl-pop-${kind}`);
    },
    /** What an action was worth, rising from whoever did it. */
    gain(texts: readonly string[]) {
      texts.forEach((text, i) => setTimeout(() => float(Math.max(64, heads.me.x - 118), heads.me.y + 70 + i * 30, text, text.startsWith('−') ? '#ffd0c0' : '#fff6d8', 'pl-gain'), i * 260));
    },
    toast(text: string) {
      const el = document.createElement('p');
      el.textContent = text;
      toasts.replaceChildren(el);
      setTimeout(() => el.remove(), 3600);
    },
    poster(id: MotifId, heading = '') {
      poster?.remove();
      clearTimeout(posterTimer);
      const card = poster = document.createElement('div');
      card.className = 'pl-poster';
      if (heading) {
        const h = document.createElement('strong');
        h.textContent = heading;
        card.append(h);
      }
      const canvas = document.createElement('canvas');
      canvas.width = 440;
      canvas.height = 480;
      const ctx = canvas.getContext('2d');
      if (ctx) paintMeme(ctx, id, 440, 480);
      card.append(canvas);
      card.title = MOTIF_CATALOG[id].title;
      root.append(card);
      posterTimer = window.setTimeout(() => { card.remove(); if (poster === card) poster = null; }, 3400);
    },
    /** A ring on the floor under the piece being moved. */
    mark(at: (ScreenSpot & { width: number; bad?: boolean }) | null) {
      ring.hidden = !at;
      if (!at) return;
      ring.classList.toggle('pl-ring-bad', Boolean(at.bad));
      ring.style.width = `${at.width}px`;
      ring.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`;
    },
    follow(me: ScreenSpot, cat: ScreenSpot) {
      heads.me = me;
      heads.cat = cat;
      place('me');
      place('cat');
    },
    hush() { drop('me'); drop('cat'); },
    setStill(next: boolean) { still = next; root.classList.toggle('pl-still', next); },
    dispose() { drop('me'); drop('cat'); clearTimeout(posterTimer); root.remove(); },
  };
}
