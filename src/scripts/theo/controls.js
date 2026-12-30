/**
 * The buttons around the room: what opens, what closes, the three volumes and
 * the page of everything there is to find. main.js says what each one does.
 */
import { FIGURES, PORTRAITS, SERIES } from './figures.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } }, write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } };

/** The popovers around the room. One at a time, and anywhere else closes them. */
export function makePanels(extraPairs = [], onOpen = {}) {
  const pairs = [['sound-open', 'sound-pop'], ['brain-open', 'brain-pop'], ...extraPairs]
    .map(([b, p]) => [$(b), $(p)])
    .filter(([b, p]) => b && p);
  const shut = (focus) => {
    let any = false;
    for (const [b, p] of pairs) {
      if (!p.hidden) {
        p.hidden = true;
        b.setAttribute('aria-expanded', 'false');
        any = true;
        if (focus && !b.hidden) b.focus();
      }
    }
    return any;
  };
  const open = (popId) => {
    const pair = pairs.find(([, p]) => p.id === popId);
    if (!pair) return;
    const [b, p] = pair;
    shut();
    onOpen[p.id]?.();
    p.hidden = false;
    b.setAttribute('aria-expanded', 'true');
  };
  const close = (popId) => {
    const pair = pairs.find(([, p]) => p.id === popId);
    if (!pair) return;
    const [b, p] = pair;
    p.hidden = true;
    b.setAttribute('aria-expanded', 'false');
  };
  for (const [b, p] of pairs) {
    b.addEventListener('click', () => {
      const shouldOpen = p.hidden;
      shut();
      if (shouldOpen) {
        onOpen[p.id]?.();
        p.hidden = false;
        b.setAttribute('aria-expanded', 'true');
      }
    });
  }
  addEventListener('pointerdown', (e) => {
    if (!pairs.some(([b, p]) => b.contains(e.target) || p.contains(e.target))) shut();
  }, true);
  return { shut, open, close };
}

/** Music, room and Theo. `heard` is told after each change, so there is something to judge it by. */
export function makeVolumes(sound, heard) {
  let saved = {}; try { saved = JSON.parse(read('theo-volume')) ?? {}; } catch { /* start again */ }
  for (const k of ['music', 'room', 'theo']) {
    const s = $(`vol-${k}`), out = s.nextElementSibling, show = () => { s.style.setProperty('--p', `${s.value}%`); out.value = s.value; };
    s.value = Number.isFinite(saved[k]) ? saved[k] : 80; show(); sound.level(k, s.value / 100);
    s.addEventListener('input', () => { show(); sound.level(k, s.value / 100); saved[k] = +s.value; write('theo-volume', JSON.stringify(saved)); });
    s.addEventListener('change', () => heard(k));
  }
}

/** Everybody on the shelves, and the outlines of those still in a box. */
export function makeShelf(shelf, { pick, open }) {
  const box = $('shelf'), list = $('shelf-list'), openB = $('open'), GROUPS = { ...SERIES, mine: { name: 'Snoopys', line: 'Drawn by me, cut out in acrylic.' } };
  function fill() {
    const found = shelf.all.filter((f) => f.state !== 'boxed').length; $('shelf-count').textContent = `${found} of ${shelf.all.length} found`;
    list.replaceChildren(...Object.entries(GROUPS).flatMap(([key, g]) => {
      const h = el('h3', '', g.name), ul = el('ul'); h.append(el('small', '', g.line));
      for (const f of FIGURES.filter((x) => x.series === key)) {
        const closed = f.state === 'boxed', li = el('li'), b = el('button', `piece${closed ? ' closed' : ''}`), pic = el('i'); b.type = 'button';
        if (f.drawing) { pic.className = 'drawn'; pic.style.backgroundImage = `url(${f.drawing})`; } else { const i = PORTRAITS.order.indexOf(f.id); pic.style.setProperty('--x', `${((i % PORTRAITS.across) / (PORTRAITS.across - 1)) * 100}%`); pic.style.setProperty('--y', `${(Math.floor(i / PORTRAITS.across) / (PORTRAITS.down - 1)) * 100}%`); }
        b.append(pic, el('span', '', closed ? 'Still in a box' : f.name)); b.addEventListener('click', () => { box.close(); if (closed) open(key); else pick(f); }); li.append(b); ul.append(li);
      }
      return [h, ul];
    }));
    openB.disabled = !shelf.left; openB.textContent = shelf.left ? `Open a blind box (${shelf.left} left)` : 'Every box is open';
  }
  $('shelf-open').addEventListener('click', () => { fill(); if (!box.open) box.showModal(); list.scrollTop = 0; }); $('shelf-shut').addEventListener('click', () => box.close());
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); }); openB.addEventListener('click', () => { box.close(); open(); });
  return { get open() { return box.open; } };
}
