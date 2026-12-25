/**
 * What the human thinks of Theo's ideas: a yes or a no each, kept with this
 * page and seen only by its owner. A no is never done again, a yes may get an
 * encore, and the lot is what his next brain gets trained on.
 */
import { parse } from './theo-plan.js';
import { pick } from './util.js';

const KEY = 'theo-taste', plain = (s) => s.replace(/’/g, '\'').toLowerCase();
/** The same idea always lands in the same place, so changing your mind replaces the old answer. */
const place = (s) => { let h = 5381; for (const c of plain(s)) h = (h * 33 + c.charCodeAt(0)) >>> 0; return `i${h.toString(36)}`; };

export function makeTaste(brainVersion = 2) {
  let all = {}, shelf = null; try { all = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { /* starts fresh */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(all)); return true; } catch { return false; } };
  async function store(id) {
    if (!shelf || !all[id]) return false; const { saved, ...doc } = all[id];
    try { await shelf.doc(id).set(doc); if (all[id]?.at === doc.at) all[id].saved = true; keep(); return true; } catch (e) { console.warn('That answer is only on this computer for now', e); return false; }
  }
  const ready = (async () => {
    const db = await window.claude?.use?.('db'); if (!db) return; shelf = db.collection('ratings');
    try { for (const d of (await shelf.get()).docs) { const r = d.data(); if (!(all[d.id]?.at > r.at)) all[d.id] = { ...r, saved: true }; } keep(); } catch (e) { console.warn('Could not look up old answers', e); }
    for (const id in all) if (!all[id].saved) await store(id);
  })().catch(() => {});
  return {
    ready,
    /** Has this been turned down before? */
    dull: (idea) => all[place(idea)]?.yes === false,
    /** Resolves false if the answer could not be kept anywhere. */
    async rate({ idea, beats, mood, time }, yes) { const id = place(idea); all[id] = { idea: idea.replace(/’/g, '\''), plan: beats.map((b) => b.text).join('; '), yes, mood, time, brain: brainVersion, at: Date.now() }; const here = keep(); return await store(id) || here; },
    /** Every answer so far, to take somewhere else. */
    get all() { return Object.values(all).map(({ saved, ...r }) => r); },
    /** How many ideas have been marked yes. */
    get likedCount() { return Object.values(all).filter((r) => r.yes).length; },
    /** Something that went down well before and can be done with what is in the room now. */
    encore(can, manual = false) { const liked = Object.values(all).filter((r) => r.yes), r = (manual ? liked.length > 0 : liked.length > 2) && pick(liked), beats = r && parse(r.plan, can); return beats ? { idea: r.idea.replace(/'/g, '’'), beats, rated: true } : null; },
  };
}
