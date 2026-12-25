/**
 * Inside his head. Three pages: what he is thinking and what comes of it, what
 * he needs, and what he secretly wants to be. The first one follows a thought
 * all the way: the words he is given, each word he picks, whether it was kept,
 * and then what he says and does. It is what the model really did, only slowed
 * down enough to read. What he says and does is shown the moment it happens.
 */
import { DREAMS } from './dreams.js';
import { NEEDS, URGENT } from './needs.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const pct = (p) => `${p < 0.01 ? '<1' : Math.round(p * 100)}%`, cap = (s) => s[0].toUpperCase() + s.slice(1), plain = (s) => s.replace(/’/g, '\'').trim().toLowerCase(), tidy = (s) => s.replaceAll(' + ', ', ');
/** What the names of the things he does look like in plain words. */
const DOING = { sit: 'sitting', blep: 'sticking his tongue out', love: 'slow blinking', ghost: 'staring at the ceiling', wash: 'washing', loaf: 'being a loaf', window: 'watching out the window', tail: 'chasing his tail', plant: 'visiting the monstera', nap: 'napping', mug: 'seeing about the mug', zoom: 'running around', glass: 'coming up to the screen', box: 'getting in the box', boxed: 'being in the box', boxout: 'getting out of the box', plan: 'acting out his own idea', pet: 'being petted', hunt: 'hunting the string', hello: 'saying hello', drink: 'having a drink of water', yarn: 'after the yarn', gift: 'bringing you the yarn', sill: 'looking at the figures on the sill', vibe: 'listening to the record', scratch: 'scratching the armchair', biscuits: 'making biscuits', itch: 'having a scratch', sneeze: 'about to sneeze', treat: 'eating a treat', peek: 'looking at what you’re holding', back: 'acting natural', eat: 'having his dinner', high: 'keeping out of reach', yawn: 'struggling to stay awake', try: 'practicing for his dream', trick: 'showing off', won: 'living the dream', aha: 'having a breakthrough', press: 'switching the vacuum on', crumb: 'dealing with the vacuum', moth: 'watching the moth', rain: 'watching the weather', boop: 'recovering from a boop', five: 'giving a high five', photo: 'posing', thunder: 'being brave about the thunder', heard: 'listening', focus: 'keeping quiet company', breaktime: 'calling time for a break' };
/** Things that weren't up to him. */
const YOU = { pet: 'You’re petting him.', hunt: 'You’re waving the string.', treat: 'You threw him a treat.', boop: 'You touched his nose.', five: 'You held up a hand.', photo: 'You got the camera out.', boxed: 'You gave him a box.', peek: 'You picked something up.', hello: 'You opened the door.', back: 'You came back.', drink: 'You filled his water.', eat: 'You filled his bowl.', yarn: 'You threw the yarn.', crumb: 'You sent the vacuum out.', mug: 'You put the mug back.', trick: 'You tapped his hat.' };
const ROOM = { thunder: 'That was loud.', heard: 'Something made a noise.', boxout: 'He’s had enough of the box.' };
const WHO = { brain: 'His brain decided', body: 'His body decided', room: 'The room decided', you: 'You started it', dream: 'His dream decided', chance: 'No plan, just a feeling', habit: 'Force of habit' };
const JOB = { say: 'Something to say', want: 'What to do next', idea: 'Making up an idea', name: 'Naming something' };
const HAT_NAMES = { fly: 'Propeller cap', chef: 'Chef hat', trainer: 'Trainer cap', moon: 'Space helmet', pioneer: 'Tie & book bag', star: 'Star shades', king: 'Crown', cowboy: 'Cowboy hat' };
const KEEP = 24;

export function makeInside({ taste, opened = () => {}, wake = () => {}, onNextDream = () => {}, onWearHat = () => {}, onTrick = () => {} }) {
  const panel = $('inside'), next = $('next'), line = $('words'), told = $('told'), fate = $('fate'), job = $('job'), log = $('earlier'), button = $('mind'), open = () => !panel.hidden;
  const queue = [], early = new Map(); let busy = false, card = null, chosen = null, doing = '', pendingDeed = null, pendingState = null, thinks = false, wait = 0;

  // ---- 1. he thinks
  function bars(list) { return list.map(([name, p, picked]) => { const li = el('li', picked ? 'picked' : ''); li.append(el('b', '', name), el('i'), el('span', '', pct(p))); li.children[1].style.setProperty('--p', p); return li; }); }
  // The model ends a thought with a new line or a stop mark. Both just mean he is finished.
  const over = (t) => t === '' || t.includes('\n') || t.startsWith('<|'), shown = (t) => (over(t) ? '(stop here)' : t.trim() || '(space)');
  function choices(w) {
    const seen = new Map([[shown(w.text), [w.p, true]]]); for (const [t, p] of w.also) if (!seen.has(shown(t))) seen.set(shown(t), [p, false]);
    next.replaceChildren(...bars([...seen].slice(0, 3).map(([n, [p, on]]) => [n, p, on]).sort((x, y) => y[1] - x[1])));
  }
  /** One line in the list of earlier thoughts, and what became of it. */
  function file(text, kind, end) { const li = el('li'); li.append(el('q', kind === 'say' ? '' : 'does', text), el('span', '', end)); log.prepend(li); while (log.children.length > KEEP) log.lastChild.remove(); return li; }
  /** Whatever he was going to do with that thought, he just did. */
  function used(text, end) { const k = plain(text), li = [...log.children].find((x) => plain(x.dataset.says ?? '') === k); if (li) li.lastChild.textContent = end; else { early.set(k, end); if (early.size > 40) early.delete(early.keys().next().value); } if (card?.says && plain(card.says) === k) fate.textContent = end; }

  const SHOW = {
    ask({ id, kind, prompt, limit }) {
      card = { id, kind, part: kind === 'want' ? 'do' : 'say', text: '' }; job.textContent = JOB[kind] ?? ''; line.replaceChildren(); fate.className = ''; fate.textContent = 'Thinking…';
      told.textContent = `“${prompt.trim().replace(/\n/g, ' ')}”`; $('limit').textContent = limit ?? ''; $('limit').hidden = !limit;
    },
    word(w) {
      if (card?.id !== w.id) return; choices(w); if (over(w.text)) return; card.text += w.text;
      // An idea is a title, a bar, and then moves. A want is a move, a full stop, and then why.
      if (card.kind === 'idea' && w.text.includes('|')) { card.part = 'do'; line.append(el('br')); return; }
      const s = el('span', card.part, w.text); s.onclick = () => choices(w); line.append(s);
      if (card.kind === 'idea' && card.part === 'do' && w.text.includes(';')) line.append(el('br')); if (card.kind === 'want' && card.part === 'do' && w.text.includes('.')) { card.part = 'say'; line.append(el('br')); }
    },
    judge({ id, why }) {
      if (card?.id !== id) return; const [a, b] = card.kind === 'idea' ? card.text.split('|') : card.kind === 'want' ? [card.text.slice(card.text.indexOf('.') + 1), card.text.split('.')[0]] : [card.text]; card.says = (a ?? '').trim();
      const good = { say: 'Kept, to say when the moment comes.', want: `Kept. Next he’d like to be ${DOING[b?.trim()] ?? 'doing that'}.`, idea: 'Kept. He’ll act this out next.', name: 'Kept. That’s its name now.' }[card.kind];
      fate.className = why ? 'out' : 'in'; fate.textContent = why ? `Thrown out: ${why}.` : good; if (!card.says) return; if (why) { file(card.says, card.kind, `Thrown out: ${why}`); return; }
      // The panel runs a little behind him, so he may have used it already.
      const k = plain(card.says), end = early.get(k); early.delete(k); if (end) fate.textContent = end; file(card.says, card.kind, end ?? 'Kept, not used yet').dataset.says = card.says;
    },
  };
  // ---- 2. he says, and 3. he does, both straight away
  const NOW = {
    said({ text, own, about }) { $('spoken').textContent = `“${text}”`; $('voice').textContent = `${own ? 'His own words' : 'A line written for him'}${about ? `, because ${about}` : ''}.${about && !own && thinks ? ' His own weren’t ready.' : ''}`; $('voice').className = own ? 'own' : ''; if (own) used(text, 'He said it out loud'); },
    choice(c) { chosen = c; $('steps').replaceChildren(); $('steps').beats = null; if (c.beats) NOW.step({ i: -1, beats: c.beats }); if (c.wish) used(c.wish, c.by === 'brain' ? 'He did it' : c.by === 'body' ? 'Put off, his body came first' : 'He never got to it'); },
    forgot(text) { used(text, 'The moment never came'); },
    wish(w) { $('later').hidden = !w; if (w) $('later').textContent = w.beats ? `Next idea, if his body lets him: “${w.idea}${/[.!?…]$/.test(w.idea) ? '' : '.'}”` : `Next, if his body lets him: ${DOING[w.act] ?? w.act}.`; },
    step({ i, beats }) { const l = $('steps'); if (l.beats !== beats) { l.beats = beats; l.replaceChildren(...beats.map((b) => el('li', '', tidy(b.text)))); } [...l.children].forEach((li, k) => { li.className = k < i ? 'done' : k === i ? 'now' : ''; }); },
  };
  function deed(d) {
    const c = chosen?.did === d || (chosen?.did === 'box' && d === 'boxed') ? chosen : { by: YOU[d] ? 'you' : 'room', why: YOU[d] ?? ROOM[d] ?? '' }; chosen = null; const steps = d === 'plan' || d === 'try';
    $('deed').textContent = cap(DOING[d] ?? d); $('who').textContent = WHO[c.by] ?? ''; $('who').className = `who ${c.by}`; $('why').textContent = c.why ?? ''; $('moves').hidden = !steps; 
    $('odds').hidden = !c.odds; if (c.odds) $('odds-list').replaceChildren(...bars(c.odds.map(([k, p]) => [cap(DOING[k] ?? k), p, k === d])));
  }
  function play() {
    const e = queue.shift(); if (!e) { busy = false; return; } busy = true; SHOW[e[0]](e[1]);
    // Long enough to read how it ended, unless he is already on to the next thing.
    const rush = queue.length > 160; setTimeout(play, rush ? 6 : e[0] === 'word' ? (queue.length > 70 ? 30 : 60) : e[0] === 'judge' ? (queue.length > 70 ? 500 : 1500) : 250);
  }

  // ---- his needs
  const row = Object.fromEntries(Object.entries(NEEDS).map(([k, n]) => { const li = el('li'); li.append(el('b', '', n.name), el('i'), el('span')); $('needs').append(li); return [k, li]; }));
  const feels = (v) => (v > URGENT ? 'Now' : v > 0.55 ? 'Soon' : v > 0.3 ? 'A bit' : 'Fine');
  function vitals(needs, dream, mood, time) {
    if (wait-- > 0) return; wait = 30; const top = needs.urgent, m = Math.round(needs.napped), k = top ?? needs.most;
    $('feeling').textContent = `He feels ${mood} this ${time}.`.replace('this night', 'tonight').replace('this midday', 'right now'); $('wants').textContent = top ? `${NEEDS[k].why} That comes before anything his brain has in mind.` : needs.v[k] > 0.45 ? `${NEEDS[k].why} It isn’t urgent, so it only nudges what he picks.` : 'Nothing is bothering him, so he does as he likes.';
    for (const n in row) { const v = needs.v[n]; row[n].children[1].style.setProperty('--p', v); if (row[n].children[2].textContent !== feels(v)) row[n].children[2].textContent = feels(v); row[n].className = n === top ? 'picked' : ''; }
    $('rested').textContent = `He has slept ${m} minute${m === 1 ? '' : 's'} of the last hour. He likes at least 15.`;
    const text = `${dream.id}${dream.done}${dream.found.length}${dream.won.length}${dream.wear ?? ''}`, goal = $('dream-goal'); if (goal.dataset.key === text) return; goal.dataset.key = text;
    goal.textContent = `${dream.done ? 'He wanted to' : 'He wants to'} ${dream.it.goal}.`; $('dream-how').textContent = dream.done ? `It came true. Now he ${dream.it.trick}.` : `He has worked out ${dream.found.length} of the 4 things it takes. He practices, he picks things up by accident, and sometimes you show him without meaning to.`;
    $('clues').replaceChildren(...dream.it.clues.map((c, i) => el('li', dream.found.includes(i) ? 'got' : '', dream.found.includes(i) ? cap(c.what) : 'He hasn’t got this one yet')));
    const hatSec = $('hat-section'), hatChips = $('hat-chips'), trickB = $('do-trick');
    hatSec.hidden = !dream.won.length;
    if (dream.won.length) {
      const chips = dream.won.map((id) => {
        const b = el('button', `chip${dream.wear === id ? ' picked' : ''}`, HAT_NAMES[id] ?? cap(id));
        b.type = 'button';
        b.setAttribute('aria-pressed', dream.wear === id);
        b.addEventListener('click', () => onWearHat(id));
        return b;
      });
      if (dream.wear) {
        const none = el('button', 'chip', 'None');
        none.type = 'button';
        none.setAttribute('aria-pressed', 'false');
        none.addEventListener('click', () => onWearHat(null));
        chips.push(none);
      }
      hatChips.replaceChildren(...chips);
    }
    trickB.hidden = !dream.wear;
    $('dreams-won').textContent = dream.won.length ? `${dream.won.length} of ${Object.keys(DREAMS).length} dreams have come true here. Tap his bell to change his hat.` : 'When he has all four, something happens. Tomorrow he’ll want something else.';
  }

  // ---- the panel
  $('how').open = matchMedia('(min-width:761px)').matches;
  const LOOK = () => (thinks ? 'See him think' : 'Look inside him'), tabs = [...panel.querySelectorAll('[role=tab]')];
  function turn(t, focus) { for (const x of tabs) { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; $(x.getAttribute('aria-controls')).hidden = !on; } $('scroll').scrollTop = 0; if (focus) t.focus(); }
  tabs.forEach((t, i) => { t.addEventListener('click', () => turn(t)); t.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) turn(tabs[(i + d + tabs.length) % tabs.length], true); }); });
  function show(yes) { panel.hidden = !yes; document.body.classList.toggle('looking', yes); button.setAttribute('aria-expanded', yes); button.firstElementChild.textContent = yes ? 'Stop looking' : LOOK(); if (yes) { opened(); wait = 0; if (pendingDeed) { const d = pendingDeed; pendingDeed = null; deed(d); } if (pendingState) vitals(pendingState.needs, pendingState.dream, pendingState.mood, pendingState.time); } }
  /** Closes it, if it is open, and says whether it was. */
  function shut() { if (!open()) return false; show(false); $('brain-open').focus(); return true; }
  button.addEventListener('click', () => show(!open())); $('shut').addEventListener('click', shut); $('wake').addEventListener('click', wake);
  $('next-dream').addEventListener('click', onNextDream); $('do-trick').addEventListener('click', onTrick);
  $('report').addEventListener('click', async (e) => {
    const b = e.currentTarget, n = taste.all.length; try { if (!n) throw new Error('none'); await navigator.clipboard.writeText(JSON.stringify(taste.all, null, 1)); b.textContent = `Copied ${n}`; } catch { b.textContent = n ? 'Couldn’t copy' : 'None yet'; } setTimeout(() => { b.textContent = 'Copy my ratings'; }, 2200);
  });
  button.hidden = false; button.firstElementChild.textContent = LOOK(); if (new URLSearchParams(location.search).has('debug')) show(true);

  return {
    shut,
    refreshDream() { $('dream-goal').dataset.key = ''; wait = 0; },
    /** One step of his thinking, remembered even while nobody is looking, or something he just said or decided. */
    tell(what, about) { if (NOW[what]) { NOW[what](about); return; } queue.push([what, about]); if (!open() && queue.length > 300) queue.splice(0, queue.findIndex((x, i) => i > 150 && x[0] === 'ask')); if (!busy) play(); },
    /** Whether there is any thinking to look at, on top of the rest of him. */
    brain(on, note) { thinks = on; panel.classList.toggle('thinks', on); $('wake').textContent = note ?? 'Turn his brain on'; if (!on) { queue.length = 0; early.clear(); NOW.wish(null); } if (!open()) button.firstElementChild.textContent = LOOK(); },
    now({ mood, time, doing: d, needs, dream }) { pendingState = { mood, time, needs, dream }; if (d && (d !== doing || chosen?.did === d)) { doing = d; if (open()) deed(d); else pendingDeed = d; } if (open()) vitals(needs, dream, mood, time); },
  };
}
