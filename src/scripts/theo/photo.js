/** The camera & album. Takes square prints, hangs pinned ones from the lights, and keeps up to 60 locally. */
import * as T from './three.js';
import { canvas, texture } from './paint.js';
import { ROOM } from './room.js';
import { makeAlbumStore } from './album-store.js';
import { clamp, pick } from './util.js';

const $ = (id) => document.getElementById(id), V = (...a) => new T.Vector3(...a), KEY = 'theo-photos';
/** What gets written along the bottom, by what he was up to. */
const CAPTIONS = {
  blep: ['He forgot to put it away.', 'Mlem.'], wink: ['He knows something.', 'His good side.'], close: ['He doesn’t do personal space.', 'A little to the left. No, back.'], blur: ['Theo, probably.', 'He held still for almost a second.'],
  loaf: ['Fresh out of the oven.', 'One loaf, unsliced.'], paw: ['No pictures, please.', 'He says hi.'], yawn: ['Very ferocious.', 'It’s a yawn. I think.'], tilt: ['Did somebody say fish?', 'Trying to understand me.'],
  sleep: ['Do not disturb.', 'A long day of nothing.'], box: ['He lives here now.'], hunt: ['On the job.'], ride: ['He has somewhere to be.'], asis: ['Caught in the act.', 'An ordinary day with Theo.'],
  nose: ['He got too close to the lens.'],
};
export const KINDS = ['blep', 'wink', 'close', 'blur', 'loaf', 'paw', 'yawn', 'tilt'];

export function makePhotos(room, { shoot }) {
  let saved = []; try { const parsed = JSON.parse(localStorage.getItem(KEY)); saved = Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string' && x.startsWith('data:image/')).slice(0, 3) : []; } catch { /* none yet */ }
  const box = $('photo'), img = $('print'), save = $('save-photo');
  const albumDlg = $('album'), albumGrid = $('album-grid'), albumSpace = $('album-space'), albumFull = $('album-full');
  const albumAll = $('album-all'), albumFav = $('album-fav'), albumShut = $('album-shut');
  let file = null, url = null, lastFocus = null, favOnly = false;
  const albumUrls = [];
  const albumStore = makeAlbumStore();

  // ---- on the string of lights
  const pegs = [-0.35, -1.52, 0.82].map((x, i) => {
    const g = new T.Group(); g.position.set(x, 3.575, ROOM.back + 0.315); g.visible = false; room.group.add(g);
    const print = room.add(new T.PlaneGeometry(0.36, 0.432), room.mat(0xffffff, null, { side: T.DoubleSide }), 0, -0.235, 0, { to: g }); room.box(0.028, 0.075, 0.03, room.M.trim, 0, -0.015, 0, { to: g, rad: 0.006 });
    return { g, print, sway: 0, i, src: null };
  });
  function hang() {
    pegs.forEach((p, i) => {
      const s = saved[i];
      p.g.visible = !!s;
      if (!s) {
        if (p.src !== null) { p.src = null; p.print.material.map?.dispose(); p.print.material.map = null; p.print.material.needsUpdate = true; }
        return;
      }
      if (s === p.src) return;
      p.src = s;
      const im = new Image();
      im.onload = () => {
        if (p.src !== s) return;
        const [c, x] = canvas(im.width, im.height);
        x.drawImage(im, 0, 0);
        p.print.material.map?.dispose();
        p.print.material.map = texture(c);
        p.print.material.needsUpdate = true;
      };
      im.src = s;
    });
  }
  function syncWallFromStore() {
    const pins = albumStore.pinned();
    saved = pins.map((p) => (p ? (p.thumbnail || p.image) : null));
    hang();
  }
  hang();
  albumStore.init().then(() => { syncWallFromStore(); if (albumDlg?.open) renderAlbum(); }).catch(() => {});

  const bytes = (src) => { const s = atob(src.split(',')[1]), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new Blob([a], { type: 'image/jpeg' }); };
  const shares = () => matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [file] });
  function show(src, blob) { if (url) URL.revokeObjectURL(url); url = blob ? URL.createObjectURL(blob) : null; img.src = url ?? src; file = new File([blob ?? bytes(src)], 'theo.jpg', { type: 'image/jpeg' }); save.textContent = shares() ? 'Share or save' : 'Save it'; box.showModal(); }
  function exportDataUrl(src, name = 'theo.jpg') {
    const b = bytes(src), u = URL.createObjectURL(b);
    albumUrls.push(u);
    const a = document.createElement('a'); a.href = u; a.download = name; a.click();
    setTimeout(() => { URL.revokeObjectURL(u); const idx = albumUrls.indexOf(u); if (idx >= 0) albumUrls.splice(idx, 1); }, 4000);
  }
  save.addEventListener('click', async () => {
    if (shares()) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); }); $('close-photo').addEventListener('click', () => box.close());
  box.addEventListener('close', () => { if (url) { URL.revokeObjectURL(url); url = null; } img.removeAttribute('src'); });

  function clearAlbumDom() {
    if (!albumGrid) return;
    for (const im of albumGrid.querySelectorAll('img')) im.removeAttribute('src');
    albumGrid.replaceChildren();
    while (albumUrls.length) URL.revokeObjectURL(albumUrls.pop());
  }
  async function renderAlbum() {
    if (!albumDlg || !albumGrid) return;
    const u = albumStore.usage();
    const mb = (u.bytes / (1024 * 1024)).toFixed(2), maxMb = (u.maxBytes / (1024 * 1024)).toFixed(0);
    if (albumSpace) albumSpace.textContent = `${u.count} of ${u.maxCount} photos · ${mb} / ${maxMb} MB${u.storageBlocked ? ' (this visit only)' : ''}`;
    if (albumFull) albumFull.hidden = !u.full;
    albumAll?.setAttribute('aria-pressed', String(!favOnly));
    albumFav?.setAttribute('aria-pressed', String(favOnly));
    const list = await albumStore.list({ favoritesOnly: favOnly });
    clearAlbumDom();
    if (!list.length) {
      const p = document.createElement('p');
      p.className = 'album-empty';
      p.textContent = favOnly ? 'No favorite photos yet.' : 'No photos in the album yet.';
      albumGrid.append(p);
      return;
    }
    const frag = document.createDocumentFragment();
    list.forEach((item, idx) => {
      const card = document.createElement('article');
      card.className = 'album-card';
      card.style.setProperty('--tilt', `${idx % 2 ? 1.1 : -1.1}deg`);
      const im = document.createElement('img');
      im.loading = 'lazy';
      im.alt = item.caption || 'Photo of Theo';
      im.src = item.thumbnail || item.image;
      const meta = document.createElement('p');
      meta.className = 'album-meta';
      const dateStr = new Date(item.capturedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      meta.textContent = [dateStr, item.weather, item.surprise ? 'surprise' : ''].filter(Boolean).join(' · ');
      const cap = document.createElement('p');
      cap.className = 'album-meta';
      cap.textContent = item.caption || '';
      const noteIn = document.createElement('input');
      noteIn.type = 'text';
      noteIn.className = 'album-note';
      noteIn.maxLength = 140;
      noteIn.placeholder = 'Add a short note…';
      noteIn.setAttribute('aria-label', 'Photo note');
      noteIn.value = item.note || '';
      noteIn.addEventListener('change', async () => { await albumStore.setNote(item.id, noteIn.value); });
      const row = document.createElement('div');
      row.className = 'album-actions';
      const favB = document.createElement('button');
      favB.type = 'button';
      favB.textContent = item.favorite ? '♥ Favorited' : '♡ Favorite';
      favB.setAttribute('aria-pressed', String(!!item.favorite));
      favB.addEventListener('click', async () => { await albumStore.setFavorite(item.id, !item.favorite); renderAlbum(); });
      row.append(favB);
      for (const slot of [0, 1, 2]) {
        const pinB = document.createElement('button');
        pinB.type = 'button';
        const isPinned = item.pinnedSlot === slot;
        pinB.textContent = `Pin ${slot + 1}`;
        pinB.setAttribute('aria-pressed', String(isPinned));
        pinB.addEventListener('click', async () => { await albumStore.setPin(item.id, isPinned ? null : slot); syncWallFromStore(); renderAlbum(); });
        row.append(pinB);
      }
      const dlB = document.createElement('button');
      dlB.type = 'button';
      dlB.textContent = 'Save';
      dlB.addEventListener('click', () => exportDataUrl(item.image, `theo-${item.id}.jpg`));
      const rmB = document.createElement('button');
      rmB.type = 'button';
      rmB.className = 'danger';
      rmB.textContent = 'Remove';
      rmB.addEventListener('click', async () => { await albumStore.remove(item.id); syncWallFromStore(); renderAlbum(); });
      row.append(dlB, rmB);
      card.append(im, meta, cap, noteIn, row);
      frag.append(card);
    });
    albumGrid.append(frag);
  }
  async function openAlbum(openerEl = null) {
    if (!albumDlg) return;
    lastFocus = openerEl ?? document.activeElement;
    favOnly = false;
    await renderAlbum();
    if (!albumDlg.open) albumDlg.showModal();
  }
  albumAll?.addEventListener('click', () => { favOnly = false; renderAlbum(); });
  albumFav?.addEventListener('click', () => { favOnly = true; renderAlbum(); });
  albumShut?.addEventListener('click', () => albumDlg.close());
  albumDlg?.addEventListener('click', (e) => { if (e.target === albumDlg) albumDlg.close(); });
  albumDlg?.addEventListener('close', () => {
    clearAlbumDom();
    if (lastFocus && typeof lastFocus.focus === 'function') { try { lastFocus.focus({ focusVisible: false }); } catch {} }
    lastFocus = null;
  });

  function renderPolaroid(kind) {
    const S = 900, [c, x] = canvas(S + 100, S + 220), words = pick(CAPTIONS[kind] ?? CAPTIONS.asis);
    x.fillStyle = '#fbf6ea'; x.fillRect(0, 0, c.width, c.height);
    shoot(x, 50, 50, S, kind);
    x.fillStyle = '#3a2c44'; x.textBaseline = 'middle'; let s = 62;
    do x.font = `600 ${--s}px "Shantell Sans Variable", "Comic Sans MS", cursive`; while (x.measureText(words).width > S - 10);
    x.fillText(words, 56, S + 112);
    x.font = '500 34px "Shantell Sans Variable", "Comic Sans MS", cursive'; x.fillStyle = '#8b7a86';
    x.fillText(new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }), 57, S + 172);
    const [m, y] = canvas(500, 560); y.imageSmoothingQuality = 'high'; y.drawImage(c, 0, 0, 500, 560);
    return { c, thumb: m.toDataURL('image/jpeg', 0.82), words };
  }

  return {
    pegs,
    albumStore,
    get open() { return box.open; },
    get albumOpen() { return !!albumDlg?.open; },
    openAlbum,
    look(i) {
      const p = albumStore.pinned()[i];
      if (p) show(p.image);
      else if (saved[i]) show(saved[i]);
    },
    /** Take it now. `kind` is what he is doing, for the caption. */
    async take(kind, weatherLabel = '') {
      const { c, thumb, words } = renderPolaroid(kind);
      const res = await albumStore.add({ caption: words, weather: weatherLabel, thumbnail: thumb, image: thumb, autoPin: true });
      if (res.ok) { pegs[0].sway = 1; syncWallFromStore(); }
      else { saved = [thumb, ...saved].slice(0, 3); pegs[0].sway = 1; hang(); }
      return new Promise((done) => c.toBlob((b) => { if (b) show(null, b); done({ ok: !!b, stored: res.ok, reason: res.reason }); }, 'image/jpeg', 0.92));
    },
    /** Quiet surprise crooked-nose snapshot from the rendered scene only (never auto-pinned). */
    async takeSurprise(weatherLabel = '') {
      const u = albumStore.usage();
      if (u.storageBlocked || u.full) return { ok: false, reason: u.full ? 'full' : 'blocked' };
      const { thumb, words } = renderPolaroid('nose');
      return albumStore.add({ caption: words, weather: weatherLabel, thumbnail: thumb, image: thumb, surprise: true, autoPin: false });
    },
    update(dt, t, wind) { for (const p of pegs) { p.sway = Math.max(0, p.sway - dt * 0.4); p.g.rotation.z = Math.sin(t * 0.9 + p.i * 2) * 0.02 + Math.sin(t * 5) * p.sway * 0.18; p.g.rotation.x = Math.sin(t * 0.7 + p.i) * (0.02 + wind * 0.03); } },
    dispose() {
      if (url) { URL.revokeObjectURL(url); url = null; }
      clearAlbumDom();
      img?.removeAttribute('src');
      for (const p of pegs) { p.src = null; p.print.material.map?.dispose(); p.print.material.dispose(); p.print.geometry.dispose(); }
      albumStore.dispose();
    },
  };
}
export const photoFrame = (cam, cat, kind) => {
  const nose = kind === 'nose';
  const at = V().copy(nose ? cat.nose : cat.head).lerp(cat.chest, nose || kind === 'close' ? 0 : 0.42), way = V(cam.position.x, Math.max(cam.position.y, at.y + 0.25), cam.position.z).sub(at);
  way.y = clamp(way.y, 0.05, way.length() * 0.3); way.normalize();
  return { at, from: V().copy(at).addScaledVector(way, nose ? 0.92 : kind === 'close' ? 1.25 : 3.5) };
};
