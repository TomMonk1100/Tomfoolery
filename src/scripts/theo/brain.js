/**
 * What Theo thinks. A very small language model was trained to be him (docs/theo.md),
 * but it no longer runs on anybody's computer. It was run ahead of time, thousands of
 * times over, and what was worth keeping is in thoughts.json. This picks from that,
 * by what just happened, his mood and the hour, with a good deal of luck. Nothing
 * done to him is sent anywhere.
 */
import { parse, suits } from './theo-plan.js';
import { pick } from './util.js';
import { LINES } from './words.js';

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
const MOODS = ['smug', 'clingy', 'curious', 'sleepy', 'wild', 'offended'], TIMES = ['morning', 'midday', 'afternoon', 'evening', 'night'];
/** Saying it out loud can put it in his head. The first that fits, in this order. */
const LEADS = [[/\b(nap|sleep\w*|pillow|bed|tired)\b/i, 'nap'], [/\b(hungry|dinner|lunch|breakfast|snacks?|food|fish|ham|cheese)\b/i, 'eat'], [/\b(thirsty|water|drink)\b/i, 'drink'], [/\b(mug|coffee|gravity)\b/i, 'mug'], [/\b(yarn|wool)\b/i, 'yarn'], [/\b(birds?|squirrels?|window|outside|sky)\b/i, 'window'], [/\b(leaf|leaves|plant|jungle|salad)\b/i, 'plant'], [/\btail\b/i, 'tail'], [/\b(ghosts?|ceiling|spooky)\b/i, 'ghost'], [/\b(bread|loaf)\b/i, 'loaf'], [/\b(song|music|dance|record)\b/i, 'vibe'], [/\b(wash|clean|dirt\w*|fur)\b/i, 'wash'], [/\b(claws?|chair)\b/i, 'scratch'], [/\b(run|fast|faster|race)\b/i, 'zoom'], [/\b(box|boxes)\b/i, 'box']];
/** One time in this many, out comes something that has nothing to do with anything. */
const RARE = 45;
const plain = (s) => s.replace(/’/g, '\'').toLowerCase(), curly = (s) => s.replace(/'/g, '’');
const mark = (s) => { let h = 5381; for (const c of plain(s)) h = (h * 33 + c.charCodeAt(0)) >>> 0; return h.toString(36); };

/** What was put to him about Theo and the human, as you would tell it to the human: he and you. */
export const told = (s) => curly(s).replace(/\btheo’s\b/g, 'his').replace(/\btheo\b/, 'he').replace(/\btheo\b/g, 'him').replace(/\bthe human’s\b/g, 'your').replace(/\bthe human\b/g, 'you').replace('you is', 'you are').replace('you has', 'you have');

/**
 * `dull(idea)` says whether the human has already turned an idea down.
 * `tell(what, about)` hears what he thought and how he came by it, for inside.js to show.
 * `fetchBook` brings the thoughts.
 */
export function makeBrain({ dull = () => false, tell = () => {}, fetchBook = async () => (await import('./thoughts.json')).default } = {}) {
  let book = null, state = 'off', wish = null;
  const before = [], settle = (w) => { wish = w ?? null; tell('wish', wish); };
  // He remembers what he has said for a few visits, so it is a long time before he says it again.
  let said = []; try { const s = JSON.parse(localStorage.getItem('theo-said')); if (Array.isArray(s)) said = s; } catch { /* he forgets */ }
  let names = {}; try { const n = JSON.parse(localStorage.getItem('theo-names')); if (n && typeof n === 'object' && !Array.isArray(n)) names = n; } catch { /* he forgets */ }
  const fill = (s) => s.replace(/\{(\w+)\}/g, (_, k) => names[k] ?? PLAIN[k]);
  /** If he has named the mug, he mostly calls it that. */
  const called = (s) => (names.mug && Math.random() < 0.7 ? s.replace(/\b(the|that|this) (coffee )?mug\b/gi, names.mug) : s);
  const used = (s) => { said.push(mark(s)); if (said.length > 700) said.splice(0, 100); try { localStorage.setItem('theo-said', JSON.stringify(said)); } catch { /* until he leaves */ } };

  /**
   * One of `list`, by luck, but the better it suits the moment the likelier.
   * `key` is the words that make one the same as another. What he said lately is
   * out, unless `again`, and then it is one of those he said longest ago.
   */
  function draw(list, weigh, key, again = false) {
    const all = list.map((x) => ({ x, w: weigh(x), last: said.lastIndexOf(mark(key(x))) })).filter((o) => o.w > 0); if (!all.length) return null;
    let fresh = all.filter((o) => o.last < 0); if (!fresh.length && !again) return null; if (!fresh.length) fresh = all.sort((a, b) => a.last - b.last).slice(0, Math.ceil(all.length / 3));
    const sum = fresh.reduce((s, o) => s + o.w, 0); let r = Math.random() * sum, got = fresh.at(-1); for (const o of fresh) { r -= o.w; if (r <= 0) { got = o; break; } }
    used(key(got.x)); const rest = fresh.filter((o) => o !== got).sort(() => Math.random() - 0.5).sort((a, b) => b.w - a.w).slice(0, 2);
    return { it: got.x, many: fresh.length, odds: [got, ...rest].map((o) => [key(o.x), o.w / sum]) };
  }
  /** One of his own, or one that was written for him: `share` is how often it is his. If that lot has nothing new, the other may. */
  function either(share, his, theirs) { const first = Math.random() < share; for (const again of [false, true]) for (const mine of [first, !first]) { const got = mine ? his(again) : theirs(again); if (got) return { ...got, own: mine }; } return null; }
  /** Some lines written for him only make sense in one mood, at one time or after one thing. */
  const apt = (now, only) => { if (!only) return 1; const l = only.split(' '), one = (list, v) => { const k = l.filter((x) => list.includes(x)); return !k.length || k.includes(v); }; return one(MOODS, now.mood) && one(TIMES, now.time) && l.every((x) => MOODS.includes(x) || TIMES.includes(x) || before.includes(x)) ? 4 : 0; };
  const lean = (now, only = '') => (only.includes(now.mood) ? 2.5 : 1) * (only.includes(now.time) ? 1.5 : 1);
  /** Thoughts he had in this mood, at this hour, or after the same thing had happened, come first. */
  const suit = (now, mood, time, after) => (MOODS[mood] === now.mood ? 3 : 1) * (TIMES[time] === now.time ? 1.6 : 1) * (after && before.slice(-3).includes(after) ? 5 : 1);
  const because = (now, mood, time, after) => [MOODS[mood] === now.mood && `he felt ${now.mood} then too`, TIMES[time] === now.time && `it was the same time of day`, after && before.slice(-3).includes(after) && `the same thing had just happened: ${fill(HAPPENED[after])}`].filter(Boolean);
  const scene = (now, kind) => `It’s ${now.time === 'midday' ? 'the middle of the day' : now.time}, and he feels ${now.mood}. ${[...(now.body ?? []), kind && HAPPENED[kind]].filter(Boolean).map((s) => { const f = told(fill(s)); return `${f[0].toUpperCase()}${f.slice(1)}.`; }).join(' ')}`.trim();

  return {
    get state() { return state; }, get names() { return names; }, set dream(goal) { PLAIN.dream = goal; },
    /** Forget what he was about to do: something else has come up. */
    invalidate() { if (wish) settle(null); },
    async wake() {
      if (state !== 'off') return state === 'on'; state = 'waking';
      try { book = await fetchBook(); state = 'on'; return true; } catch (e) { console.warn('Theo stays simple', e); state = 'off'; return false; }
    },
    /** Something happened. He may bring it up later. */
    remember(kind) { if (!HAPPENED[kind] || kind === 'dream' || before.at(-1) === kind) return; before.push(kind); if (before.length > 4) before.shift(); },
    /** What he makes of `kind`: `{ text, own }`, where `own` is false for a line somebody wrote for him. Null if nothing comes to mind. */
    think(kind, now) {
      if (state !== 'on' || !HAPPENED[kind]) return null;
      const odd = kind !== 'dream' && Math.random() < 1 / RARE && draw(book.rare, () => 1, (x) => x);
      const got = odd ? { ...odd, own: true } : either(0.5, (again) => draw(book.say[kind] ?? [], ([, mood, time, after]) => suit(now, mood, time, after), (x) => x[0], again), (again) => draw([...(book.taught.say[kind] ?? []), ...(LINES[kind] ?? []).map((s) => [s])], (x) => apt(now, x[1]), (x) => x[0], again)); if (!got) return null;
      const { own } = got, text = curly(fill(called(odd ? got.it : got.it[0])));
      tell('thought', { kind: 'say', text, own, odd: !!odd, scene: scene(now, kind), many: got.many, odds: got.odds, because: odd || !own ? [] : because(now, ...got.it.slice(1)) });
      // Now that he has said it, he may well want it.
      const lead = kind !== 'dream' && Math.random() < 0.45 && LEADS.find(([re, act]) => re.test(text) && act !== kind); if (lead) settle({ act: lead[1], why: '', led: text });
      return { text, own };
    },
    /** Make up his mind ahead of time about what to do after this. */
    ponder(now, can) {
      if (state !== 'on' || wish) return;
      // Now and then he works on today's dream.
      if (now.lesson && Math.random() < 0.3) { const l = this.scheme(now, { ...can, title: now.lesson }); settle(l && { ...l, lesson: true }); return; }
      if (Math.random() < (now.fit?.length ? 0.25 : 0.65)) { settle(this.scheme(now, can)); return; }
      // When his body is short of something, he picks from what would help.
      const ok = (act) => (!now.fit?.length || now.fit.includes(act)) && (!Array.isArray(can?.acts) || can.acts.includes(act));
      // Some things come up far more often than others. The root keeps the rest in with a chance.
      const from = (list, weigh) => { const often = {}; for (const [act] of list) often[act] = (often[act] ?? 0) + 1; return (again) => draw(list, (x) => (ok(x[0]) ? weigh(x) / Math.sqrt(often[x[0]]) : 0), (x) => x[1], again); };
      const got = either(0.5, from(book.want, ([, , mood, time]) => suit(now, mood, time)), from(book.taught.want, ([, , only]) => lean(now, only))); if (!got) return;
      const [act, why, mood, time] = got.it, text = curly(fill(called(why))); tell('thought', { kind: 'want', act, text, own: got.own, scene: scene(now), many: got.many, odds: got.odds, because: got.own ? because(now, mood, time) : [], limit: now.fit?.length ? 'His body is short of something, so only what would help counts.' : '' });
      settle({ act, why: text });
    },
    /**
     * Something of his own to do: an idea, then how his body will go about it.
     * `can` is what is in the room to do things with.
     */
    scheme(now, can, asked = false) {
      if (state !== 'on') return null;
      const lesson = can.title && book.lesson[can.title.replace(/ \d+$/, '')], about = can.focus && new RegExp(`\\b${can.focus}\\b`), fits = (plan) => (!about || about.test(plan)) && suits(plan, can.feels) && !!parse(plan, can);
      const idea = ([title, plan]) => !dull(title) && fits(plan), got = lesson ? draw(lesson, (p) => (fits(p) ? 1 : 0), (p) => p, true) : either(0.6, (again) => draw(book.idea, (x) => (idea(x) ? suit(now, x[2], x[3]) : 0), (x) => x[0], again), (again) => draw(book.taught.idea, (x) => (idea(x) ? 1 : 0), (x) => x[0], again)); if (!got) return null;
      const own = lesson ? true : got.own, name = lesson ? can.title : curly(called(got.it[0])), plan = lesson ? got.it : got.it[1];
      tell('thought', { kind: 'idea', text: name, plan, own, lesson: !!lesson, scene: scene(now), many: got.many, odds: lesson ? [] : got.odds, because: lesson || !own ? [] : because(now, got.it[2], got.it[3]), limit: [asked && 'You asked for this one.', lesson && 'It has to be practice for his dream.', can.focus && `It has to involve the ${can.focus}.`, can.feels === 'tired' && 'He’s too tired to run or jump, so those are out.', can.feels === 'wild' && 'He’s too wound up for anything restful.'].filter(Boolean).join(' ') });
      return { idea: name, beats: parse(plan, can), ...now, lesson: false };
    },
    /** What he decided, once. */
    takeWish() { const w = wish; if (w) settle(null); return w; }, holdWish(w) { if (!wish) settle(w); },
    /** What just happened, in the words he was given. */
    happened: (kind) => HAPPENED[kind] && fill(HAPPENED[kind]),
    /** Give a thing a name, for good. */
    name(thing) {
      if (names[thing] || state !== 'on') return null;
      const free = (l) => (l ?? []).filter((x) => !Object.values(names).includes(x)), his = free(book.name[thing]), all = [...his, ...free(book.taught.name?.[thing])], n = pick(all); if (!n) return null; tell('thought', { kind: 'name', text: n, own: his.includes(n), scene: `He has to call ${PLAIN[thing]} something.`, many: all.length, odds: [], because: [] });
      names = { ...names, [thing]: n }; try { localStorage.setItem('theo-names', JSON.stringify(names)); } catch { /* until he leaves */ } return pick([`I name you ${n}.`, `this one is ${n} now.`, `you look like a ${n}.`]);
    },
  };
}
