/**
 * A very small language model, trained to be Theo (see brain/), running on this
 * computer inside the page. Nothing he thinks, and nothing done to him, is sent
 * anywhere. It writes his thoughts and dreams, names his things and decides
 * what he does next. The room works without it: everything here may answer null.
 */
import { Wllama } from '../vendor/wllama/index.js';
import { grammar, parse } from './theo-plan.js';
import { clamp, pick } from './util.js';

const PARTS = 7, PART = (i) => new URL(`../model/v2/theo-${i}.json`, import.meta.url), BYTES = 193e6;
/** What just happened, in exactly the words he was trained on (brain/lines.txt). */
export const HAPPENED = {
  hello: 'the human just opened the door', pet: 'the human is petting theo', more: 'the human stopped petting theo', trap: 'theo grabbed the human\'s hand with all four paws',
  mug: 'theo is about to push {mug} off the table', mugAgain: 'the human put {mug} back on the table', mugAfter: '{mug} fell off the table',
  box: 'theo got into {box}', small: 'theo squeezed into a box that is far too small', huge: 'theo is hiding inside a huge box', ride: 'the human is sliding the box around with theo inside',
  loaf: 'theo tucked his paws in and is sitting like a loaf of bread', zoom: 'theo suddenly has to run around the whole room', zoomed: 'theo flopped over after running around the whole room',
  bird: 'theo sees {bird} on a branch outside the window', town: 'theo is looking out at the town at night', glass: 'theo walked up to the screen and is knocking on it', tail: 'theo noticed his own tail',
  sun: 'theo is lying in a sunbeam', caught: 'theo caught the toy string', missed: 'theo jumped at the toy string and missed', back: 'the human came back after being away', lamp: 'the human turned the lamp off',
  glow: 'theo is looking at {glow}, a tiny figure that glows in the dark', blep: 'theo\'s tongue is sticking out and he forgot', love: 'theo slowly blinks at the human', ghost: 'theo is staring at an empty corner of the ceiling',
  wash: 'theo is washing his face', monstera: 'theo is sniffing the big monstera plant', dream: 'theo is asleep and dreaming', work: 'the human has been typing for a long time',
};
const PLAIN = { mug: 'the coffee mug', box: 'the box', bird: 'the red bird', glow: 'the glowing man' };
const RUDE = /\b(fuck\w*|shit\w*|bitch\w*|damn|crap|sex\w*|naked|porn\w*|rape\w*|suicid\w*|murder\w*|nazi\w*|gun|guns|blood\w*|die|kill\w*|christmas|santa)\b/i;

/** `dull(idea)` says whether the human has already turned an idea down. */
export function makeBrain({ dull = () => false } = {}) {
  let llm = null, state = 'off', turn = Promise.resolve(), queue = 0, wish = null, wishing = false;
  const ready = new Map(), said = [], before = [];
  let names = {}; try { names = JSON.parse(localStorage.getItem('theo-names')) ?? {}; } catch { /* he forgets */ }
  const fill = (s) => s.replace(/\{(\w+)\}/g, (_, k) => names[k] ?? PLAIN[k]);

  function top(now, skip) {
    const past = before.filter((k) => k !== skip).slice(-2).map((k) => HAPPENED[k]), called = Object.entries(names).map(([k, n]) => `${PLAIN[k]} is ${n}`);
    return fill(`${now.time}. theo feels ${now.mood}.${past.length ? ` before: ${past.join('; ')}.` : ''}${called.length ? ` ${called.join(', ')}.` : ''}`);
  }
  /** One answer at a time, and never a long line of them, unless somebody asked him to his face. */
  function ask(prompt, heat, { asked, ...more } = {}) {
    if (state !== 'on' || (queue > 2 && !asked)) return Promise.resolve(null);
    queue++;
    return (turn = turn.then(async () => {
      try {
        if (!llm) return null;
        const r = (await llm.createCompletion({ prompt, max_tokens: 26, temperature: heat, top_p: 0.92, stop: ['\n'], logprobs: 1, cache_prompt: true, ...more })).choices[0];
        const each = r.logprobs?.content?.map((x) => x.logprob) ?? r.logprobs?.token_logprobs ?? [];
        return { text: r.text.trim(), done: r.finish_reason === 'stop', sure: each.length ? each.reduce((a, b) => a + b, 0) / each.length : 0 };
      } catch (e) { console.warn('Theo lost his train of thought', e); return null; } finally { queue--; }
    }));
  }
  /** Is this something he would say? Rambling, rude, unsure and repeated lines are dropped. */
  function fit(a) {
    if (!a?.done || a.sure < -1.6) return false;
    const s = a.text, w = s.toLowerCase().match(/[a-z']+/g) ?? [];
    if (s.length < 3 || s.length > 84 || !w.length || w.length > 18 || w.some((x) => x.length > 12) || !/^[\w '’.,!?;:-]+$/.test(s) || RUDE.test(s) || /theo (feels|thinks|wants)|\bnow:|before:/.test(s)) return false;
    if (w.some((x, i) => i > 2 && x === w[i - 1] && x === w[i - 2] && x === w[i - 3])) return false;
    // A name he has not given to anything is a slip of the mind.
    const known = Object.values(names).join(' ').split(' ');
    if (s !== s.toUpperCase() && (s.match(/\b[A-Z][a-z]+/g) ?? []).some((n) => !known.includes(n))) return false;
    return !said.includes(s);
  }
  const keep = (s) => { said.push(s); if (said.length > 60) said.shift(); return s.replace(/'/g, '’'); };
  async function line(kind, now) {
    if (!HAPPENED[kind]) return null;
    for (let i = 0; i < 3; i++) { const a = await ask(`${top(now, kind)}\nnow: ${fill(HAPPENED[kind])}.\ntheo thinks:`, 0.85); if (fit(a)) return keep(a.text); }
    return null;
  }

  return {
    get state() { return state; }, get names() { return names; },
    /** Fetch him his mind. `progress` hears 0 to 1. */
    async wake(progress) {
      if (state !== 'off') return state === 'on';
      state = 'waking';
      try {
        let got = 0; const fetched = async (i) => {
          const r = await fetch(PART(i)); if (!r.ok) throw new Error(`model part ${i}: ${r.status}`);
          // JSON around base64, turned back into bytes as it arrives so the room never stutters.
          const bits = [], read = r.body.pipeThrough(new TextDecoderStream()).getReader(); let text = '', inside = false, mine = 0;
          const melt = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let k = 0; k < b.length; k++) a[k] = b.charCodeAt(k); bits.push(a); };
          for (;;) {
            const { done, value } = await read.read().catch((e) => { got -= mine; throw e; }); if (done) break; text += value; got += value.length; mine += value.length; progress?.(clamp(got / BYTES));
            if (!inside) { const at = text.indexOf('"base64": "'); if (at < 0) continue; inside = true; text = text.slice(at + 11); }
            const end = text.indexOf('"'), whole = end < 0 ? text.length - (text.length % 4) : end; if (whole) melt(text.slice(0, whole)); text = end < 0 ? text.slice(whole) : ''; if (end >= 0) break;
          }
          return new Blob(bits);
        };
        // One dropped connection should not cost him the other six parts.
        const parts = await Promise.all(Array.from({ length: PARTS }, async (_, i) => { for (let go = 0; ; go++) { try { return await fetched(i); } catch (e) { if (go > 1) throw e; await new Promise((r) => { setTimeout(r, 800); }); } } }));
        const at = (p) => new URL(`../vendor/wllama/${p}`, import.meta.url).href;
        llm = new Wllama({ default: at('wllama.wasm') }, { suppressNativeLog: true, allowOffline: true }); llm.setCompat({ wasm: at('wllama-compat.wasm') });
        // The graphics card is busy drawing him.
        await llm.loadModel([new Blob(parts)], { n_ctx: 512, n_gpu_layers: 0, n_parallel: 1 });
        state = 'on'; return true;
      } catch (e) { console.warn('Theo stays simple', e); state = 'off'; llm = null; return false; }
    },
    sleep() { if (state !== 'on') return; state = 'off'; ready.clear(); wish = null; const old = llm; llm = null; turn.then(() => old.exit()).catch(() => {}); },
    /** Something happened. He may bring it up later. */
    remember(kind) { if (!HAPPENED[kind] || kind === 'dream' || before.at(-1) === kind) return; before.push(kind); if (before.length > 4) before.shift(); },
    /** Start thinking about something that is about to happen. */
    prepare(kind, now) { if (state !== 'on' || ready.has(kind)) return; const p = line(kind, now); ready.set(kind, p); p.then((s) => { if (!s || ready.size > 6) ready.delete(kind); }); },
    /** His thought about `kind`, or null if he has none within `patience` ms. */
    think(kind, now, patience = 1700) {
      if (state !== 'on') return Promise.resolve(null);
      const p = ready.get(kind) ?? line(kind, now); ready.delete(kind);
      return Promise.race([p, new Promise((r) => { setTimeout(r, patience, null); })]);
    },
    /** Make up his mind ahead of time about what to do after this. */
    async ponder(now, can) {
      if (state !== 'on' || wishing || wish) return; wishing = true;
      if (Math.random() < 0.65) { wish = await this.scheme(now, can); wishing = false; return; }
      const a = await ask(`${top(now)}\ntheo wants:`, 1), m = a?.text.match(/^(\w+)\. (.+)/); if (m && a.done) { const why = { ...a, text: m[2] }; wish = { act: m[1], why: fit(why) ? keep(why.text) : '' }; } wishing = false;
    },
    /**
     * Something of his own to do: an idea, then how his body will go about it.
     * `can` is what is in the room to do things with, or a function that says so.
     */
    async scheme(now, can, asked = false) {
      for (let i = 0; i < 3 && state === 'on'; i++) {
        const a = await ask(`${top(now)}\ntheo's idea:`, 0.95 + i * 0.05, { max_tokens: 130, grammar: grammar(can), asked }), [idea, plan] = a?.text.split(' | ') ?? [];
        if (!plan) continue; const beats = parse(plan, can); if (beats && !dull(idea) && fit({ text: idea, done: true, sure: Math.max(a.sure, -1.5) })) return { idea: keep(idea), beats, ...now };
      }
      return null;
    },
    /** What he decided, once. */
    takeWish() { const w = wish; wish = null; return w; },
    /** Give a thing a name, for good. */
    async name(thing) {
      if (names[thing] || state !== 'on') return null;
      const a = await ask(`theo names ${PLAIN[thing]}:`, 1.05), n = a?.text; if (!a?.done || !/^[A-Z][A-Za-z]*( [A-Z][A-Za-z]*){0,2}$/.test(n) || n.length > 20 || RUDE.test(n) || Object.values(names).includes(n)) return null;
      names = { ...names, [thing]: n }; try { localStorage.setItem('theo-names', JSON.stringify(names)); } catch { /* until he leaves */ } return pick([`I name you ${n}.`, `this one is ${n} now.`, `you look like a ${n}.`]);
    },
  };
}
