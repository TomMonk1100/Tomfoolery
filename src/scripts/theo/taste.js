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
  let all = {}; try { const parsed = JSON.parse(localStorage.getItem(KEY)); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) all = parsed; } catch { /* starts fresh */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(all)); return true; } catch { return false; } };
  return {
    ready: Promise.resolve(),
    /** Has this been turned down before? */
    dull: (idea) => all[place(idea)]?.yes === false,
    /** Resolves false if the answer could not be kept anywhere. */
    async rate({ idea, beats, mood, time }, yes) { const id = place(idea); all[id] = { idea: idea.replace(/’/g, '\''), plan: beats.map((b) => b.text).join('; '), yes, mood, time, brain: brainVersion, at: Date.now() }; return keep(); },
    /** Every answer so far, to take somewhere else. */
    get all() { return Object.values(all).map(({ saved, ...r }) => r); },
    /** How many ideas have been marked yes. */
    get likedCount() { return Object.values(all).filter((r) => r.yes).length; },
    /** Something that went down well before and can be done with what is in the room now. */
    encore(can, manual = false) {
      const liked = Object.values(all).filter((r) => r.yes);
      if (!(manual ? liked.length > 0 : liked.length > 2)) return null;
      const fit = [];
      for (const r of liked) { const beats = parse(r.plan, can); if (beats) fit.push({ r, beats }); }
      const chosen = pick(fit);
      return chosen ? { idea: chosen.r.idea.replace(/'/g, '’'), beats: chosen.beats, rated: true } : null;
    },
  };
}
