/**
 * What Theo secretly wants to be. A new dream each day, the same one for
 * everybody, and four things to work out before it comes true. He tries by
 * himself, he can stumble on one while doing something else, and now and then
 * what you do in the room is the clue. Then he gets the hat, and what goes with it.
 */
import { pick } from './util.js';

/**
 * A clue: `by` is what sets it off (something he did, or `tap:` something you
 * did), `plan` spots it in an idea his brain came up with, `try` is how he goes
 * about it by himself, in the words of theo-plan.js, and `say` is him getting it.
 */
export const DREAMS = {
  fly: { goal: 'learn to fly', lesson: 'flying lesson', trick: 'flies around the room', won: 'I’M DOING IT. DON’T LOOK DOWN.', again: ['clear for takeoff.', 'up. up. up.'], flop: ['gravity again.', 'flap harder.', 'that was a fall. a good one.'],
    clues: [
      { what: 'watch how the birds do it', by: ['bird', 'tap:window'], plan: /look at (bird|window)/, try: 'jump on window; sit + look at ceiling + for a long time; crouch + wiggle', say: 'so it’s all in the arms.' },
      { what: 'start somewhere high', by: ['high'], plan: /jump on (chair|table|window)/, try: 'jump on chair; stand tall + both paws up + eyes wide; crouch + wiggle; hop', say: 'higher is closer.' },
      { what: 'flap', by: ['hunt'], plan: /both paws up/, try: 'stand tall + both paws up + quickly; hop + both paws up; hop + both paws up + tail puffed', say: 'I felt something. air, probably.' },
      { what: 'take a run at it', by: ['zoom'], plan: /run to/, try: 'sneak to corner; crouch + wiggle; run to plant; hop + quickly; flop', say: 'speed. that was the missing part.' },
    ] },
  chef: { goal: 'become a chef', lesson: 'cooking class', trick: 'cooks fish out of thin air', won: 'YES, CHEF. THAT’S ME. I’M CHEF.', again: ['order up.', 'today’s special is fish.'], flop: ['needs salt.', 'it’s meant to look like that.', 'send it back.'],
    clues: [
      { what: 'taste everything', by: ['treat', 'eat'], plan: /(lick|sniff) /, try: 'sniff plant; lick plant; squint + tongue out; shake head', say: 'notes of fish. good.' },
      { what: 'knead the dough', by: ['biscuits'], plan: /knead/, try: 'walk to rug; loaf + knead + for a long time; nod', say: 'it’s all in the paws.' },
      { what: 'watch the pot', by: ['tap:mug', 'sill'], plan: /mug/, try: 'jump on table; look at mug + freeze + for a long time; sniff mug', say: 'never turn your back on soup.' },
      { what: 'learn to pour', by: ['drink', 'tap:bowl'], plan: /tap /, try: 'walk to human; tap human; sit + look at human + meow', say: 'a splash. never a flood.' },
    ] },
  trainer: { goal: 'be the greatest creature trainer of all time', lesson: 'training day', trick: 'has a partner now, and it does what he says', won: 'I CHOOSE YOU. YOU’RE ROUND.', again: ['go. do the bounce.', 'we’ve been training.'], flop: ['it got away.', 'so close.', 'it broke free.'],
    clues: [
      { what: 'find a wild creature', by: ['moth', 'bird', 'crumb'], plan: /glow|bird/, try: 'sneak to plant; look at plant + freeze + eyes wide; sniff plant', say: 'something small lives in there.' },
      { what: 'practice the throw', by: ['yarn', 'gift'], plan: /push/, try: 'sit + paw up; spin + quickly; stand tall + paw up; hop', say: 'it’s all in the wrist. I have two.' },
      { what: 'train every day', by: ['zoom', 'hunt'], plan: /circle|quickly/, try: 'circle rug + quickly; hop + quickly; stand tall + eyes wide', say: 'I went up a level. I felt it.' },
      { what: 'be good to your partner', by: ['pet', 'five'], plan: /hug|headbutt|purr/, try: 'walk to human; headbutt human; sit + purr + eyes closed', say: 'friendship. disgusting. it works.' },
    ] },
  moon: { goal: 'walk on the Moon', lesson: 'space training', trick: 'has Moon gravity', won: 'ONE SMALL STEP FOR CAT.', again: ['it’s very light up here.', 'houston, I have a nap at two.'], flop: ['launch delayed.', 'too much planet.', 'we have a problem.'],
    clues: [
      { what: 'study the sky', by: ['tap:clock', 'ghost'], plan: /look at ceiling/, try: 'jump on window; sit + look at ceiling + for a long time; nod', say: 'it’s right there. on the left.' },
      { what: 'practice floating', by: ['yarn'], plan: /slowly/, try: 'hop + slowly; back up to corner + slowly; hop + slowly + both paws up', say: 'slow is most of it.' },
      { what: 'build the ship', by: ['boxed', 'box'], plan: /box|jump on chair/, try: 'jump on chair; loaf + eyes wide; crouch + wiggle + tail puffed', say: 'this seat goes to space.' },
      { what: 'learn to count backwards', by: ['tap:crumb', 'press'], plan: /freeze|nod/, try: 'crouch + wiggle; tap human; nod + slowly; hop + quickly', say: 'three. two. some more. go.' },
    ] },
  pioneer: { goal: 'be a pioneer', lesson: 'field service', trick: 'goes door to door with his book bag', won: 'GOOD MORNING! GOT A MINUTE?', again: ['good morning, neighbor.', 'got my little book bag ready.'], flop: ['forgot my tie.', 'nobody answered.', 'gotta practice the knock.'],
    clues: [
      { what: 'get dressed up neat', by: ['wash', 'photo'], plan: /lick paw|shake head/, try: 'sit + lick paw + for a long time; shake head; sit + tail up', say: 'fur flat. tie straight. ready.' },
      { what: 'practice the knock', by: ['glass', 'five', 'tap:mug'], plan: /tap |paw up/, try: 'walk to human; sit + paw up; tap human; tilt head + meow', say: 'two polite taps. not a scratch.' },
      { what: 'check the time', by: ['tap:clock', 'window'], plan: /look at clock|window/, try: 'jump on window; sit + look at clock + for a long time; nod + slowly', say: 'early start. beat the heat.' },
      { what: 'pack the book bag', by: ['boxed', 'sill', 'tap:album'], plan: /table|chair|box/, try: 'jump on table; sniff mug; look at human + nod; hop', say: 'tracts, notebook, and the gray one.' },
    ] },
  star: { goal: 'be a rock star', lesson: 'band practice', trick: 'puts on a show', won: 'THANK YOU, BRECKENRIDGE!', again: ['this one’s for the bird.', 'two, three, four.'], flop: ['wrong key.', 'the crowd was cold.', 'from the top.'],
    clues: [
      { what: 'listen to the greats', by: ['vibe', 'tap:player'], plan: /nod/, try: 'sit + nod + for a long time; half sit half loaf + tail wag; nod + eyes closed', say: 'I hear it now. I’m the drum.' },
      { what: 'learn one good move', by: ['tail', 'zoom'], plan: /spin|kick|shake head/, try: 'spin + quickly; hop; spin + quickly; stand tall + wink', say: 'that’s the move. that’s the one.' },
      { what: 'find the spotlight', by: ['sun', 'tap:lamp'], plan: /lamp|walk to rug/, try: 'walk to rug; stand tall + both paws up + eyes closed; look at human + wink', say: 'the light finds me.' },
      { what: 'sing', by: ['glass'], plan: /meow|chirp/, try: 'stand tall + meow; sit + meow + eyes closed; half sit half stand tall + meow + paw up', say: 'high note. nailed it.' },
    ] },
  king: { goal: 'be king', lesson: 'royal lesson', trick: 'is cheered by everybody on the shelf', won: 'BRING ME THE GOOD FISH.', again: ['you may cheer.', 'my people.'], flop: ['nobody bowed.', 'the crown is on its way.', 'I’ll allow it. once.'],
    clues: [
      { what: 'take the throne', by: ['biscuits', 'high'], plan: /jump on chair/, try: 'jump on chair; sit + tail up + slowly; look at human + squint', say: 'yes. this chair is about me.' },
      { what: 'learn the wave', by: ['five'], plan: /paw up/, try: 'sit + paw up + slowly; sit + paw up + look at human + for a long time', say: 'small. slow. like I’m tired of it.' },
      { what: 'meet the little people', by: ['sill', 'peek'], plan: /glow|window/, try: 'jump on window; look at human; nod + slowly; look at ceiling', say: 'my people are very short.' },
      { what: 'be adored', by: ['pet'], plan: /roll over|purr/, try: 'walk to rug; roll over + purr + for a long time; look at human + eyes closed', say: 'correct. continue.' },
    ] },
  cowboy: { goal: 'be a cowboy', lesson: 'ranch work', trick: 'rides Crumb like a horse', won: 'THIS TOWN’S ABOUT MY SIZE.', again: ['yee, and I mean it, haw.', 'easy, Crumb.'], flop: ['threw me.', 'dusty work.', 'the herd got out.'],
    clues: [
      { what: 'get a horse', by: ['crumb', 'press', 'tap:crumb'], plan: /circle/, try: 'circle rug + slowly; hop; circle rug + quickly', say: 'he’s round and he beeps. he’ll do.' },
      { what: 'learn the rope', by: ['hunt', 'yarn'], plan: /tail wag/, try: 'stand tall + paw up + tail wag; spin + quickly; crouch + wiggle; hop', say: 'roped it. it was yarn. still.' },
      { what: 'stand like you mean it', by: ['photo'], plan: /stand tall/, try: 'sneak to corner; stand tall + squint + freeze + for a long time', say: 'wide stance. no smiling.' },
      { what: 'watch the horizon', by: ['window', 'rain'], plan: /window|squint/, try: 'jump on window; sit + squint + for a long time; nod + slowly', say: 'storm’s coming. or lunch.' },
    ] },
};
const ORDER = Object.keys(DREAMS), GAP = 10;

/** `day` counts days in town. `saved` is what this browser remembers. */
export function makeDreams(saved, day, keep = () => {}) {
  const sv = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  const won = Array.isArray(sv.won) ? [...new Set(sv.won.filter((x) => typeof x === 'string' && DREAMS[x]))] : [];
  const found = {};
  if (sv.found && typeof sv.found === 'object' && !Array.isArray(sv.found)) {
    for (const k of Object.keys(sv.found)) {
      if (!DREAMS[k] || !Array.isArray(sv.found[k])) continue;
      const max = DREAMS[k].clues.length;
      found[k] = [...new Set(sv.found[k].filter((i) => Number.isInteger(i) && i >= 0 && i < max))];
    }
  }
  const s = {
    day: Number.isFinite(sv.day) ? sv.day : null,
    id: typeof sv.id === 'string' && DREAMS[sv.id] ? sv.id : null,
    found,
    won,
    wear: typeof sv.wear === 'string' && won.includes(sv.wear) ? sv.wear : null,
    replay: !!sv.replay,
  };
  let t = 0, last = -GAP, news = null, tries = 0;
  const it = () => DREAMS[s.id], got = () => (s.found[s.id] ??= []), left = () => it().clues.map((_, i) => i).filter((i) => !got().includes(i));
  const isDone = () => !s.replay && s.won.includes(s.id);
  /** All four found, but it hasn't come true: he was interrupted, or the page was closed. */
  const pending = () => !isDone() && !left().length;
  /** A new day in town, a new dream. */
  function wake(day) {
    if (s.day === day && DREAMS[s.id]) return false;
    // He has everything he needs and hasn't had his moment yet. He gets it before he moves on.
    if (DREAMS[s.id] && pending()) { s.day = day; keep(s); return false; }
    // Around the list a day at a time, past the ones that came true, and never the same two days running.
    const i = ((day % ORDER.length) + ORDER.length) % ORDER.length, round = ORDER.map((_, k) => ORDER[(i + k) % ORDER.length]), open = round.filter((x) => !s.won.includes(x));
    s.id = open.find((x) => x !== s.id) ?? round.find((x) => x !== s.id); s.day = day; s.wear = s.won.includes(s.id) ? s.id : null; s.replay = false; news = null; tries = 0; keep(s); return true;
  }
  function find(i) { if (isDone() || got().includes(i) || t - last < GAP) return false; last = t; got().push(i); news = { say: it().clues[i].say, done: false }; keep(s); return true; }
  wake(day);
  return {
    wake, get id() { return s.id; }, get it() { return it(); }, get found() { return isDone() ? it().clues.map((_, i) => i) : got(); }, get won() { return s.won; }, get done() { return isDone(); }, get wear() { return s.wear; },
    update(dt) { t += dt; }, get lesson() { return `${it().lesson} ${tries + 1}`; },
    /** Something happened. If it was what he needed to see, he gets it. */
    saw(what) { const i = left().find((k) => it().clues[k].by.includes(what)); return i !== undefined && find(i); },
    /** He acted out a plan, his own or one of the lessons here. */
    acted(plan, clue) { if (clue !== undefined) return find(clue); const i = left().find((k) => it().clues[k].plan.test(plan)); return i !== undefined && find(i); },
    /** His next go at it. Some of them teach him nothing. */
    next() { const open = left(), learn = open.length > 0 && Math.random() < 0.6, i = learn ? pick(open) : pick(it().clues.map((_, k) => k)); return { plan: it().clues[i].try, clue: learn ? i : undefined, title: `${it().lesson} ${++tries}`, flop: pick(it().flop) }; },
    /** Whatever he has just worked out, once. That it came true is news until `win()`. */
    takeNews() { const n = pending() ? { done: true } : news; news = null; return n; },
    win() { s.replay = false; if (!s.won.includes(s.id)) s.won.push(s.id); s.wear = s.id; keep(s); },
    /** Switch to another dream (optionally `wantId`), replaying won dreams fresh while keeping his current hat. */
    another(wantId) {
      const idx = ORDER.indexOf(s.id), after = ORDER.map((_, k) => ORDER[(idx + 1 + k) % ORDER.length]);
      const nextId = (wantId && DREAMS[wantId] && wantId !== s.id) ? wantId : (after.find((x) => !s.won.includes(x) && x !== s.id) ?? after.find((x) => x !== s.id));
      s.id = nextId; news = null; tries = 0;
      if (s.won.includes(nextId)) { s.found[nextId] = []; s.replay = true; } else { s.replay = false; }
      keep(s); return s.id;
    },
    /** On to the next hat he has earned, and then none. */
    change() { if (!s.won.length) return null; const i = s.won.indexOf(s.wear); s.wear = s.won[i + 1] ?? null; keep(s); return s.wear; },
    put(id) { if (id && !s.won.includes(id)) return; s.wear = id; keep(s); },
  };
}
