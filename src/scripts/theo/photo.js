/** The camera. It takes one square picture of him, prints it with a white border and hangs the last three from the lights. */
import * as T from './three.js';
import { canvas, texture } from './paint.js';
import { ROOM } from './room.js';
import { clamp, pick } from './util.js';

const $ = (id) => document.getElementById(id), V = (...a) => new T.Vector3(...a), KEY = 'theo-photos';
/** What gets written along the bottom, by what he was up to. */
const CAPTIONS = {
  blep: ['He forgot to put it away.', 'Mlem.'], wink: ['He knows something.', 'His good side.'], close: ['He doesn’t do personal space.', 'A little to the left. No, back.'], blur: ['Theo, probably.', 'He held still for almost a second.'],
  loaf: ['Fresh out of the oven.', 'One loaf, unsliced.'], paw: ['No pictures, please.', 'He says hi.'], yawn: ['Very ferocious.', 'It’s a yawn. I think.'], tilt: ['Did somebody say fish?', 'Trying to understand me.'],
  sleep: ['Do not disturb.', 'A long day of nothing.'], box: ['He lives here now.'], hunt: ['On the job.'], ride: ['He has somewhere to be.'], asis: ['Caught in the act.', 'An ordinary day with Theo.'],
};
export const KINDS = ['blep', 'wink', 'close', 'blur', 'loaf', 'paw', 'yawn', 'tilt'];

export function makePhotos(room, { shoot }) {
  let saved = []; try { saved = JSON.parse(localStorage.getItem(KEY)) ?? []; } catch { /* none yet */ }
  const box = $('photo'), img = $('print'), save = $('save-photo'); let file = null, url = null;

  // ---- on the string of lights
  const pegs = [-0.35, -1.52, 0.82].map((x, i) => {
    const g = new T.Group(); g.position.set(x, 3.575, ROOM.back + 0.315); g.visible = false; room.group.add(g);
    const print = room.add(new T.PlaneGeometry(0.36, 0.432), room.mat(0xffffff, null, { side: T.DoubleSide }), 0, -0.235, 0, { to: g }); room.box(0.028, 0.075, 0.03, room.M.trim, 0, -0.015, 0, { to: g, rad: 0.006 });
    return { g, print, sway: 0, i, src: null };
  });
  function hang() {
    pegs.forEach((p, i) => { const s = saved[i]; p.g.visible = !!s; if (!s || s === p.src) return; p.src = s; const im = new Image(); im.onload = () => { const [c, x] = canvas(im.width, im.height); x.drawImage(im, 0, 0); p.print.material.map?.dispose(); p.print.material.map = texture(c); p.print.material.needsUpdate = true; }; im.src = s; });
  }
  hang();

  function show(src, blob) { if (url) URL.revokeObjectURL(url); url = blob ? URL.createObjectURL(blob) : null; img.src = url ?? src; file = new File([blob ?? bytes(src)], 'theo.jpg', { type: 'image/jpeg' }); save.textContent = shares() ? 'Share or save' : 'Save it'; box.showModal(); }
  const bytes = (src) => { const s = atob(src.split(',')[1]), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new Blob([a], { type: 'image/jpeg' }); };
  // Phones have a share sheet with "Save Image" in it. Computers get a download.
  const shares = () => matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [file] });
  save.addEventListener('click', async () => {
    if (shares()) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); }); $('close-photo').addEventListener('click', () => box.close());

  return {
    pegs, get open() { return box.open; },
    look(i) { if (saved[i]) show(saved[i]); },
    /** Take it now. `kind` is what he is doing, for the caption. */
    take(kind) {
      const S = 900, [c, x] = canvas(S + 100, S + 220), words = pick(CAPTIONS[kind] ?? CAPTIONS.asis); x.fillStyle = '#fbf6ea'; x.fillRect(0, 0, c.width, c.height); shoot(x, 50, 50, S, kind);
      x.fillStyle = '#3a2c44'; x.textBaseline = 'middle'; let s = 62; do x.font = `600 ${--s}px "Shantell Sans Variable", "Comic Sans MS", cursive`; while (x.measureText(words).width > S - 10); x.fillText(words, 56, S + 112);
      x.font = '500 34px "Shantell Sans Variable", "Comic Sans MS", cursive'; x.fillStyle = '#8b7a86'; x.fillText(new Date().toLocaleDateString('en-US', { timeZone: 'America/Chicago', month: 'long', day: 'numeric', year: 'numeric' }), 57, S + 172);
      const [m, y] = canvas(500, 560); y.imageSmoothingQuality = 'high'; y.drawImage(c, 0, 0, 500, 560); saved = [m.toDataURL('image/jpeg', 0.82), ...saved].slice(0, 3); pegs[0].sway = 1; hang(); try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* it hangs there until you leave */ }
      return new Promise((done) => c.toBlob((b) => { if (b) show(null, b); done(!!b); }, 'image/jpeg', 0.92));
    },
    update(dt, t, wind) { for (const p of pegs) { p.sway = Math.max(0, p.sway - dt * 0.4); p.g.rotation.z = Math.sin(t * 0.9 + p.i * 2) * 0.02 + Math.sin(t * 5) * p.sway * 0.18; p.g.rotation.x = Math.sin(t * 0.7 + p.i) * (0.02 + wind * 0.03); } },
  };
}
export const photoFrame = (cam, cat, kind) => {
  const at = V().copy(cat.head).lerp(cat.chest, kind === 'close' ? 0 : 0.42), way = V(cam.position.x, Math.max(cam.position.y, at.y + 0.25), cam.position.z).sub(at); way.y = clamp(way.y, 0.1, way.length() * 0.3); way.normalize();
  return { at, from: V().copy(at).addScaledVector(way, kind === 'close' ? 1.25 : 3.5) };
};
