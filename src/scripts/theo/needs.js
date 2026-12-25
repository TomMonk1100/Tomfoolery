/**
 * What Theo is short of. Eight needs fill up as time goes by, and what he does
 * empties them again: a nap for sleep, the bowl for hunger, a hand for company.
 * They steer him whether his brain is on or off. Nothing in the room shows them.
 * Where the needs and the numbers come from is in docs/theo.md.
 */
import { clamp, lerp, smooth } from './util.js';

/**
 * `every` is how many minutes awake it takes to go from content to desperate.
 * `home` is where it settles while nobody is looking. `ways` are the things he
 * can do about it, and `body` is how his brain is told, in the plain sort of
 * sentence it was taught with.
 */
export const NEEDS = {
  rest: { name: 'Sleep', every: 30, home: 0.22, ways: ['nap'], body: 'theo is very sleepy', why: 'He needs a nap.', mood: 'sleepy' },
  food: { name: 'Food', every: 35, home: 0.3, ways: ['eat'], body: 'theo is very hungry', why: 'His stomach says so.', mood: 'clingy' },
  water: { name: 'Water', every: 25, home: 0.3, ways: ['drink'], body: 'theo is very thirsty', why: 'He’s thirsty.', mood: 'clingy' },
  play: { name: 'Play and the hunt', every: 22, home: 0.45, ways: ['yarn', 'zoom', 'tail', 'box', 'mug'], body: 'theo has too much energy', why: 'He has energy to burn.', mood: 'wild' },
  company: { name: 'Company', every: 30, home: 0.6, ways: ['glass', 'gift', 'love'], body: 'theo missed the human', why: 'He wants company.', mood: 'clingy' },
  comfort: { name: 'Clean and cozy', every: 20, home: 0.2, ways: ['wash', 'biscuits', 'scratch', 'itch'], body: 'theo needs a wash', why: 'His fur isn’t right.', mood: 'smug' },
  wonder: { name: 'Something new', every: 14, home: 0.5, ways: ['window', 'plant', 'sill', 'vibe', 'press', 'ghost'], body: 'theo is bored', why: 'He’s bored.', mood: 'curious' },
  // This one only goes up when something frightens him, and wears off by itself.
  safe: { name: 'Feeling safe', every: 0, home: 0, ways: ['box', 'high'], body: 'theo is a little scared', why: 'He wants to be somewhere safe.', mood: 'offended' },
};
/** Minutes of sleep that clear a night of none. With `every`, about 20 minutes an hour if he is left to it. */
export const SLEEP = 15;

/** What a thing gives him once he has done it. Below zero, it takes something out of him. */
const GIVES = {
  zoom: { play: 0.45, rest: -0.05 }, tail: { play: 0.25, rest: -0.02 }, yarn: { play: 0.6, rest: -0.04 }, box: { play: 0.25, safe: 0.5 }, boxed: { play: 0.35, safe: 0.5, wonder: 0.3 }, mug: { play: 0.3, wonder: 0.15 },
  glass: { company: 0.25 }, love: { company: 0.15 }, gift: { company: 0.35, play: 0.1 }, blep: { company: 0.05 }, boop: { company: 0.1 }, five: { company: 0.15 }, photo: { company: 0.1 },
  wash: { comfort: 0.6 }, biscuits: { comfort: 0.4, company: 0.1 }, scratch: { comfort: 0.35 }, itch: { comfort: 0.25 }, loaf: { comfort: 0.15, safe: 0.2 },
  window: { wonder: 0.4 }, plant: { wonder: 0.35 }, ghost: { wonder: 0.25 }, sill: { wonder: 0.4, play: 0.1 }, vibe: { wonder: 0.35, comfort: 0.1 }, crumb: { wonder: 0.4, play: 0.2 }, press: { wonder: 0.4 }, moth: { wonder: 0.5, play: 0.15 }, rain: { wonder: 0.5, comfort: 0.1 }, peek: { wonder: 0.4, company: 0.1 },
  plan: { wonder: 0.45, play: 0.1 }, try: { wonder: 0.5, play: 0.15 }, trick: { wonder: 0.4, play: 0.3, rest: -0.03 }, high: { safe: 0.7 },
};
/** The same, by the second, for things that last as long as you like. */
const LASTS = { hunt: { play: 0.022, rest: -0.0012 }, pet: { company: 0.04, safe: 0.04, comfort: 0.008 } };
/** Past this he stops putting it off. */
export const URGENT = 0.72;
const KEYS = Object.keys(NEEDS);

export function makeNeeds(saved, now = Date.now()) {
  const sv = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : null;
  const svV = sv?.v && typeof sv.v === 'object' ? sv.v : null;
  const v = Object.fromEntries(KEYS.map((k) => [k, clamp(Number.isFinite(svV?.[k]) ? svV[k] : NEEDS[k].home)]));
  let clock = 0, slept = 0; const naps = [];
  const change = (gives, k = 1) => { for (const n in gives) v[n] = clamp(v[n] - gives[n] * k); };
  const me = {
    v,
    /** Time goes by. `doing` is what he is busy with. */
    update(dt, { asleep, doing }) {
      clock += dt;
      for (const k of KEYS) {
        if (k === 'rest') v.rest = clamp(v.rest + (asleep ? -dt / (SLEEP * 60) : dt / (NEEDS.rest.every * 60)));
        else if (k === 'safe') v.safe = clamp(v.safe - dt / 240);
        // Asleep, a body uses less and minds less.
        else v[k] = clamp(v[k] + (dt / (NEEDS[k].every * 60)) * (asleep ? (k === 'food' || k === 'water' ? 0.5 : 0.25) : 1));
      }
      if (LASTS[doing]) change(LASTS[doing], dt);
      if (asleep) { slept += dt; if (naps.length && clock - naps.at(-1)[1] < 2) naps.at(-1)[1] = clock; else naps.push([clock, clock]); }
      while (naps.length && naps[0][1] < clock - 3600) naps.shift();
    },
    /** He did something, for this many seconds. Barely starting doesn't count. */
    did(name, secs = 99) { if (GIVES[name] && secs > 2.5) change(GIVES[name]); },
    meet(need, much) { v[need] = clamp(v[need] - much); }, scare(much) { v.safe = clamp(v.safe + much); },
    /** Nobody was here for this many minutes, and he looked after himself. */
    away(min) { if (!Number.isFinite(min) || min <= 0) return; const k = 1 - Math.exp(-min / 45); for (const n of KEYS) v[n] = lerp(v[n], NEEDS[n].home, k); },
    /** The one that will not wait, if there is one. Sleep, water and food go first. */
    get urgent() { let best = null; for (const k of KEYS) { const x = v[k] + ({ rest: 0.12, water: 0.06, food: 0.06 }[k] ?? 0); if (v[k] > URGENT && (!best || x > best.x)) best = { k, x }; } return best?.k ?? null; },
    /** What he feels most, whether or not it is pressing. */
    get most() { return KEYS.reduce((a, b) => (v[b] > v[a] ? b : a)); },
    /** How much more he feels like doing this than on an ordinary day. */
    pull(act) { let k = 1; for (const n in GIVES[act] ?? {}) if (GIVES[act][n] > 0) k += 9 * GIVES[act][n] * v[n] ** 2 - 1.2 * GIVES[act][n] * (1 - v[n]) ** 2; return Math.max(0.15, k) * (GIVES[act]?.rest < 0 ? 1 - 0.85 * me.tired : 1); },
    /** 0 is fresh, 1 can hardly stand. It shows in his eyes and his step. */
    get tired() { return smooth(0.55, 1, v.rest); },
    /** Too tired to play, whatever you wave at him, until he has had some sleep. */
    get spent() { return v.rest > 0.93; },
    /** How life is going, 0 to 1. The worst thing counts as much as all the others together. */
    get joy() { const all = KEYS.map((k) => v[k] ** 1.5); return clamp(1 - Math.max(...all) * 0.5 - (all.reduce((a, b) => a + b) / all.length) * 0.9); },
    /** The mood his needs put him in, or null when nothing is bothering him. */
    get mood() { const k = v.rest > 0.6 ? 'rest' : me.most; return v[k] > 0.55 ? NEEDS[k].mood : null; },
    /** Whatever is on his mind, as his brain is told it. */
    get body() { return KEYS.filter((k) => v[k] > 0.6).sort((a, b) => v[b] - v[a]).slice(0, 1).map((k) => NEEDS[k].body); },
    /** Minutes asleep in the last hour. */
    get napped() { return naps.reduce((s, [a, b]) => s + b - Math.max(a, clock - 3600), 0) / 60; }, get slept() { return slept; },
    get save() { return { at: Date.now(), v: Object.fromEntries(KEYS.map((k) => [k, +v[k].toFixed(3)])) }; },
  };
  if (Number.isFinite(sv?.at)) me.away(clamp((now - sv.at) / 60000, 0, 1e6));
  return me;
}
