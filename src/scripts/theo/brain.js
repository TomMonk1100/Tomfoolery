/**
 * A very small language model, trained to be Theo (see docs/theo.md), running on this
 * computer inside the page. Nothing he thinks, and nothing done to him, is sent
 * anywhere. It writes his thoughts and dreams, names his things and decides
 * what he does next. The room works without it: everything here may answer null.
 */
import { COMPAT, WASM, Wllama, fetchBrain } from './brain-file.js';
import { grammar, parse } from './theo-plan.js';
import { pick } from './util.js';

/** What just happened, in exactly the words he was trained on (assets/theo/lines.txt). */
export const HAPPENED = {
  hello: 'the human just opened the door', pet: 'the human is petting theo', more: 'the human stopped petting theo', trap: 'theo grabbed the human\'s hand with all four paws',
  mug: 'theo is about to push {mug} off the table', mugAgain: 'the human put {mug} back on the table', mugAfter: '{mug} fell off the table',
  box: 'theo got into {box}', small: 'theo squeezed into a box that is far too small', huge: 'theo is hiding inside a huge box', ride: 'the human is sliding the box around with theo inside',
  loaf: 'theo tucked his paws in and is sitting like a loaf of bread', zoom: 'theo suddenly has to run around the whole room', zoomed: 'theo flopped over after running around the whole room',
  bird: 'theo sees {bird} on a branch outside the window', town: 'theo is looking out at the town at night', glass: 'theo walked up to the screen and is knocking on it', tail: 'theo noticed his own tail',
  sun: 'theo is lying in a sunbeam', caught: 'theo caught the toy string', missed: 'theo jumped at the toy string and missed', back: 'the human came back after being away', lamp: 'the human turned the lamp off',
  glow: 'theo is looking at {glow}, a tiny figure that glows in the dark', blep: 'theo\'s tongue is sticking out and he forgot', love: 'theo slowly blinks at the human', ghost: 'theo is staring at an empty corner of the ceiling',
  wash: 'theo is washing his face', monstera: 'theo is sniffing the big monstera plant', dream: 'theo is asleep and dreaming', work: 'the human has been typing for a long time',
  // These came after his last lessons, so he is guessing. They are waiting to be taught (docs/theo.md).
  days: 'the human came back after many days away', try: 'theo tried to {dream} and it did not work', again: 'the human came back to visit theo', yarn: 'theo is chasing a ball of yarn', yarnwon: 'theo caught the ball of yarn', gift: 'theo carried the ball of yarn to the human as a present', treat: 'theo ate a fish treat', full: 'theo ate too many treats and is lying on his back',
  sill: 'theo is about to push a tiny figure off the shelf', sillafter: 'a tiny figure fell off the shelf', figure: 'the human is looking at a tiny figure', unbox: 'the human opened a box and found a tiny figure inside', gold: 'the human found a golden statue of theo',
  music: 'theo is listening to slow music on the record player', scratch: 'theo is scratching the armchair', biscuits: 'theo is kneading a blanket with his paws', sneeze: 'theo sneezed',
  rain: 'theo is watching the rain run down the window', snow: 'theo is watching the snow fall outside', thunder: 'loud thunder scared theo', boop: 'the human touched theo on the nose', five: 'theo gave the human a high five',
  vacuum: 'a robot vacuum is driving around the room', rideon: 'theo is riding on top of the robot vacuum', moth: 'theo is watching a moth fly around the lamp',
  eat: 'theo is eating his dinner', nofood: 'theo\'s food bowl is empty', dinner: 'the human filled theo\'s food bowl', tired: 'theo is very sleepy and needs a nap', spent: 'theo is too sleepy to play with the toy string', high: 'theo is hiding on top of the chair',
  drink: 'theo is drinking water from his bowl', empty: 'theo\'s water bowl is empty', refill: 'the human filled theo\'s water bowl',
  focus: 'the human started a timer to get some work done', breaktime: 'the work timer finished and it is time for a break',
  impostor: 'the human is holding a tiny figure that looks suspiciously like another cat', mini: 'the human is holding a tiny figure of theo',
  snoopy: 'the human is holding a cutout drawing of a little white dog', tidy: 'the human picked a tiny figure up off the floor and put it back',
};
const PLAIN = { dream: 'fly', mug: 'the coffee mug', box: 'the box', bird: 'the red bird', glow: 'the glowing man' };
const RUDE = /\b(fuck\w*|shit\w*|bitch\w*|damn|crap|sex\w*|naked|porn\w*|rape\w*|suicid\w*|murder\w*|nazi\w*|gun|guns|blood\w*|die|kill\w*|christmas|santa)\b/i;

/**
 * `dull(idea)` says whether the human has already turned an idea down.
 * `tell(what, about)` hears every step of his thinking, for inside.js to show.
 */
export function makeBrain({ dull = () => false, tell = () => {}, observing = () => true } = {}) {
  let llm = null, state = 'off', turn = Promise.resolve(), queue = 0, wish = null, wishing = false, scheming = false, sceneRev = 0;
  const settle = (w) => { wish = w ?? null; tell('wish', wish); };
  const ready = new Map(), said = [], before = [], held = new Set();
  let names = {}; try { names = JSON.parse(localStorage.getItem('theo-names')) ?? {}; } catch { /* he forgets */ }
  const fill = (s) => s.replace(/\{(\w+)\}/g, (_, k) => names[k] ?? PLAIN[k]);

  function top(now, skip) {
    const body = now.body ?? [], past = [...body, ...before.filter((k) => k !== skip).slice(body.length ? -1 : -2).map((k) => HAPPENED[k])], called = Object.entries(names).filter(([k]) => k !== 'dream').map(([k, n]) => `${PLAIN[k]} is ${n}`);
    return fill(`${now.time}. theo feels ${now.mood}.${called.length ? ` ${called.join(', ')}.` : ''}${past.length ? ` before: ${past.join('; ')}.` : ''}`);
  }
  let count = 0;
  /** One answer at a time, and never a long line of them, unless somebody asked him to his face. */
  function ask(prompt, heat, { asked, kind, limit, ...more } = {}) {
    if (state !== 'on' || (queue > 2 && !asked)) return Promise.resolve(null);
    queue++;
    return (turn = turn.then(async () => {
      let id;
      try {
        if (!llm) return null;
        id = ++count; const sure = [], watch = observing(); let text = '', done = false; tell('ask', { id, kind, prompt, limit });
        const res = await llm.createCompletion({ prompt, max_tokens: 26, temperature: heat, top_p: 0.92, stop: ['\n'], logprobs: watch ? 4 : 1, cache_prompt: true, stream: watch, ...more });
        const eat = (bit) => {
          const c = bit?.choices?.[0]; if (!c) return;
          text += c.text ?? '';
          done ||= c.finish_reason === 'stop';
          for (const x of c.logprobs?.content ?? []) {
            sure.push(x.logprob);
            if (watch) tell('word', { id, text: x.token, p: Math.exp(x.logprob), also: (x.top_logprobs ?? []).filter((o) => o.token !== x.token).map((o) => [o.token, Math.exp(o.logprob)]) });
          }
          if (!c.logprobs?.content && Array.isArray(c.logprobs?.token_logprobs)) {
            for (const lp of c.logprobs.token_logprobs) if (Number.isFinite(lp)) sure.push(lp);
          }
        };
        if (res && typeof res[Symbol.asyncIterator] === 'function') { for await (const bit of res) eat(bit); }
        else eat(res);
        return { id, text: text.trim(), done, sure: sure.length ? sure.reduce((a, b) => a + b, 0) / sure.length : 0 };
      } catch (e) { console.warn('Theo lost his train of thought', e); if (id) tell('judge', { id, why: 'he lost his train of thought' }); return null; } finally { queue--; }
    }));
  }
  /** Why he would not say this, or nothing if he would. Rambling, rude, unsure and repeated lines are dropped. */
  function doubt(a) {
    if (!a?.done) return 'he never got to the end';
    if (a.sure < -1.6) return 'he wasn’t sure enough of it';
    const s = a.text, w = s.toLowerCase().match(/[a-z']+/g) ?? [];
    if (s.length < 3 || s.length > 84 || !w.length || w.length > 18 || w.some((x) => x.length > 12)) return 'too long, too short, or too big a word';
    if (!/^[\w '’.,!?;:-]+$/.test(s) || /theo (feels|thinks|wants)|\bnow:|before:/.test(s)) return 'it came out garbled';
    if (RUDE.test(s)) return 'not a nice word';
    if (w.some((x, i) => i > 2 && x === w[i - 1] && x === w[i - 2] && x === w[i - 3])) return 'he got stuck on one word';
    // A name he has not given to anything is a slip of the mind.
    const known = ['Crumb', ...Object.values(names).join(' ').split(' ')];
    if (s !== s.toUpperCase() && (s.match(/\b[A-Z][a-z]+/g) ?? []).some((n) => !known.includes(n))) return 'he named somebody who isn’t here';
    return said.includes(s) || held.has(s) ? 'he has said it already' : '';
  }
  const fit = (a, id = a?.id) => { const why = doubt(a); if (id) tell('judge', { id, why }); return !why; };
  const curly = (s) => s.replace(/'/g, '’'), keep = (s) => { held.delete(s); said.push(s); if (said.length > 60) said.shift(); return curly(s); }, drop = (s) => { if (s && held.delete(s)) tell('forgot', curly(s)); };
  async function line(kind, now) {
    if (!HAPPENED[kind]) return null;
    for (let i = 0; i < 3; i++) { const a = await ask(`${top(now, kind)}\nnow: ${fill(HAPPENED[kind])}.\ntheo thinks:`, 0.85, { kind: 'say' }); if (fit(a)) { held.add(a.text); return a.text; } }
    return null;
  }
  /** Keep a thought until its moment comes. He can only hold so many: the oldest goes, or new ones would never get a turn. */
  function hold(kind, p) {
    ready.set(kind, p); p.then((s) => {
      if (!s) { if (ready.get(kind) === p) ready.delete(kind); return; }
      if (ready.size > 6) { const [old, was] = ready.entries().next().value; ready.delete(old); was.then(drop); }
    });
  }

  return {
    get state() { return state; }, get names() { return names; }, get revision() { return sceneRev; }, set dream(goal) { PLAIN.dream = goal; },
    invalidate() { sceneRev += 1; if (wish) settle(null); return sceneRev; },
    /** Fetch him his mind. `progress` hears 0 to 1. */
    async wake(progress) {
      if (state !== 'off') return state === 'on';
      state = 'waking';
      try {
        const file = await fetchBrain(progress); llm = new Wllama({ default: WASM }, { suppressNativeLog: true, allowOffline: true }); llm.setCompat({ wasm: COMPAT });
        // The graphics card is busy drawing him.
        await llm.loadModel([file], { n_ctx: 256, n_gpu_layers: 0, n_parallel: 1 });
        state = 'on'; return true;
      } catch (e) { console.warn('Theo stays simple', e); state = 'off'; llm = null; return false; }
    },
    sleep() { if (state !== 'on') return; state = 'off'; sceneRev += 1; scheming = false; ready.clear(); held.clear(); wish = null; const old = llm; llm = null; turn.then(() => old.exit()).catch(() => {}); },
    /** Something happened. He may bring it up later. */
    remember(kind) { if (!HAPPENED[kind] || kind === 'dream' || before.at(-1) === kind) return; before.push(kind); if (before.length > 4) before.shift(); },
    /** Start thinking about something that is about to happen. */
    prepare(kind, now) { if (state !== 'on' || ready.has(kind)) return; hold(kind, line(kind, now)); },
    /** His thought about `kind`, or null if he has none within `patience` ms. One that comes too late is kept for next time (unless the scene moved on). */
    async think(kind, now, patience = 1700, rev = sceneRev) {
      if (state !== 'on') return null;
      const reqRev = rev;
      const p = ready.get(kind) ?? line(kind, now); ready.delete(kind);
      const s = await Promise.race([p, new Promise((r) => { setTimeout(r, patience, null); })]);
      if (reqRev !== sceneRev) { p.then(drop); return null; }
      if (s) return keep(s);
      if (state === 'on' && !ready.has(kind)) hold(kind, p); else p.then(drop); return null;
    },
    /** Make up his mind ahead of time about what to do after this. */
    async ponder(now, can, rev = sceneRev) {
      if (state !== 'on' || wishing || wish) return; wishing = true;
      const reqRev = rev;
      const allowed = Array.isArray(can?.acts) ? can.acts : null;
      try {
        // Now and then he works on today's dream. The dream is given, and how to go about it is his.
        if (now.lesson && Math.random() < 0.3) {
          const l = await this.scheme(now, { ...can, title: now.lesson }, false, reqRev);
          if (reqRev !== sceneRev || state !== 'on') return;
          settle(l && { ...l, lesson: true }); return;
        }
        if (Math.random() < (now.fit?.length ? 0.25 : 0.65)) {
          const plan = await this.scheme(now, can, false, reqRev);
          if (reqRev !== sceneRev || state !== 'on') return;
          settle(plan); return;
        }
        // When his body is short of something, he picks from what would help. Which, and why, is up to him.
        const rules = now.fit?.length ? { grammar: `root ::= " " (${now.fit.map((x) => `"${x}"`).join(' | ')}) ". " [A-Za-z] [A-Za-z0-9 ',.!?-]{4,76} "\\n"` } : {};
        const a = await ask(`${top(now)}\ntheo wants:`, 1, { ...rules, kind: 'want', limit: now.fit?.length ? 'His body is short of something, so he may only pick what would help.' : '' }), m = a?.text.match(/^(\w+)\. (.+)/);
        if (reqRev !== sceneRev || state !== 'on') { if (a?.id) tell('judge', { id: a.id, why: 'the moment passed' }); return; }
        if (m && a.done) {
          if (allowed && !allowed.includes(m[1])) { tell('judge', { id: a.id, why: 'not possible right now' }); return; }
          const why = { ...a, text: m[2] }; settle({ act: m[1], why: fit(why) ? keep(why.text) : '' });
        } else if (a) tell('judge', { id: a.id, why: 'he couldn’t settle on anything' });
      } finally { wishing = false; }
    },
    /**
     * Something of his own to do: an idea, then how his body will go about it.
     * `can` is what is in the room to do things with, or a function that says so.
     */
    async scheme(now, can, asked = false, rev = sceneRev) {
      if (scheming && !asked) return null;
      const reqRev = rev;
      scheming = true;
      try {
        for (let i = 0; i < 3 && state === 'on'; i++) {
          const a = await ask(`${top(now)}\ntheo's idea:`, 0.95 + i * 0.05, { max_tokens: 130, grammar: grammar(can), asked, kind: 'idea', limit: [asked && 'You asked for this one.', can.title && 'It has to be practice for his dream.', can.focus && `It has to involve the ${can.focus}.`, can.feels === 'tired' && 'He’s too tired to run or jump, so he can’t pick those.', can.feels === 'wild' && 'He’s too wound up to pick anything restful.'].filter(Boolean).join(' ') }), [idea, plan] = a?.text.split(' | ') ?? [];
          // An idea you asked for is still wanted, even if you petted him while he was thinking.
          if ((!asked && reqRev !== sceneRev) || state !== 'on') { if (a?.id) tell('judge', { id: a.id, why: 'the moment passed' }); return null; }
          if (!a) continue; const beats = plan && parse(plan, can); if (!beats) { tell('judge', { id: a.id, why: 'he never finished the plan' }); continue; }
          if (dull(idea)) { tell('judge', { id: a.id, why: 'you called that one a bad idea' }); continue; } if (fit({ id: a.id, text: idea, done: true, sure: Math.max(a.sure, -1.5) })) return { idea: keep(idea), beats, ...now, lesson: false };
        }
        return null;
      } finally { scheming = false; }
    },
    /** What he decided, once. */
    takeWish() { const w = wish; if (w) settle(null); return w; }, holdWish(w) { if (!wish) settle(w); },
    /** What just happened, in the words he was given. */
    happened: (kind) => HAPPENED[kind] && fill(HAPPENED[kind]),
    /** Give a thing a name, for good. */
    async name(thing) {
      if (names[thing] || state !== 'on') return null;
      const a = await ask(`theo names ${PLAIN[thing]}:`, 1.05, { kind: 'name' }), n = a?.text; if (!a?.done || !/^[A-Z][A-Za-z]*( [A-Z][A-Za-z]*){0,2}$/.test(n) || n.length > 20 || RUDE.test(n) || Object.values(names).includes(n)) { if (a) tell('judge', { id: a.id, why: 'not much of a name' }); return null; } tell('judge', { id: a.id, why: '' });
      names = { ...names, [thing]: n }; try { localStorage.setItem('theo-names', JSON.stringify(names)); } catch { /* until he leaves */ } return pick([`I name you ${n}.`, `this one is ${n} now.`, `you look like a ${n}.`]);
    },
  };
}
