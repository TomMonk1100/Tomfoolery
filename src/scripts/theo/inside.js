/**
 * Inside his head. Three pages: what he is thinking and what comes of it, what
 * he needs, and what he secretly wants to be. The first one follows a thought
 * all the way: what was going on, which of his saved thoughts it brought up and
 * why that one, and then what he says and does.
 */
import { DREAMS } from './dreams.js';
import { NEEDS, URGENT } from './needs.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const pct = (p) => `${p < 0.01 ? '<1' : Math.round(p * 100)}%`, cap = (s) => s[0].toUpperCase() + s.slice(1), plain = (s) => s.replace(/’/g, '\'').trim().toLowerCase(), tidy = (s) => s.replaceAll(' + ', ', ');
/** What the names of the things he does look like in plain words. */
const DOING = { sit: 'sitting', blep: 'sticking his tongue out', love: 'slow blinking', ghost: 'staring at the ceiling', wash: 'washing', loaf: 'being a loaf', window: 'watching out the window', tail: 'chasing his tail', plant: 'visiting the monstera', nap: 'napping', mug: 'seeing about the mug', zoom: 'running around', glass: 'coming up to the screen', box: 'getting in the box', boxed: 'being in the box', boxout: 'getting out of the box', plan: 'acting out his own idea', pet: 'being petted', hunt: 'hunting the string', hello: 'saying hello', drink: 'having a drink of water', yarn: 'after the yarn', gift: 'bringing you the yarn', sill: 'looking at the figures on the sill', vibe: 'listening to the record', scratch: 'scratching the armchair', biscuits: 'making biscuits', itch: 'having a scratch', sneeze: 'about to sneeze', treat: 'eating a treat', peek: 'looking at what you’re holding', back: 'acting natural', eat: 'having his dinner', high: 'keeping out of reach', yawn: 'struggling to stay awake', try: 'practicing for his dream', trick: 'showing off', won: 'living the dream', aha: 'having a breakthrough', press: 'switching the vacuum on', crumb: 'dealing with the vacuum', moth: 'watching the moth', rain: 'watching the weather', boop: 'recovering from a boop', five: 'giving a high five', photo: 'posing', thunder: 'being brave about the thunder', heard: 'listening', focus: 'keeping quiet company', breaktime: 'calling time for a break', story: 'following a little errand', orangeCat: 'watching the orange cat', sillGlance: 'glancing at the sill', windowReflection: 'checking his reflection', figureInvestigate: 'looking at the glowing figure' };
/** Things that weren't up to him. */
const YOU = { pet: 'You’re petting him.', hunt: 'You’re waving the string.', treat: 'You threw him a treat.', boop: 'You touched his nose.', five: 'You held up a hand.', photo: 'You got the camera out.', boxed: 'You gave him a box.', peek: 'You picked something up.', hello: 'You opened the door.', back: 'You came back.', drink: 'You filled his water.', eat: 'You filled his bowl.', yarn: 'You threw the yarn.', crumb: 'You sent the vacuum out.', mug: 'You put the mug back.', trick: 'You tapped his hat.' };
const ROOM = { thunder: 'That was loud.', heard: 'Something made a noise.', boxout: 'He’s had enough of the box.' };
const WHO = { brain: 'His brain decided', body: 'His body decided', room: 'The room decided', you: 'You started it', dream: 'His dream decided', chance: 'No plan, just a feeling', habit: 'Force of habit', story: 'He got an idea' };
const JOB = { say: 'Something to say', want: 'What to do next', idea: 'Making up an idea', name: 'Naming something' };
const HAT_NAMES = { fly: 'Propeller cap', chef: 'Chef hat', trainer: 'Trainer cap', moon: 'Space helmet', pioneer: 'Tie & book bag', star: 'Star shades', king: 'Crown', cowboy: 'Cowboy hat' };
const KEEP = 24;

export function makeInside({ taste, opened = () => {}, onNextDream = () => {}, onWearHat = () => {}, onTrick = () => {} }) {
  const panel = $('inside'), next = $('next'), line = $('words'), fate = $('fate'), job = $('job'), log = $('earlier'), button = $('mind'), open = () => !panel.hidden;
  let card = null, chosen = null, doing = '', pendingDeed = null, pendingState = null, thinks = false, wait = 0;

  // ---- 1. he thinks
  function bars(list) { return list.map(([name, p, picked]) => { const li = el('li', picked ? 'picked' : ''); li.append(el('b', '', name), el('i'), el('span', '', pct(p))); li.children[1].style.setProperty('--p', p); return li; }); }
  /** One line in the list of earlier thoughts, and what became of it. */
  function file(text, kind, end) { const li = el('li'); li.append(el('q', kind === 'say' ? '' : 'does', text), el('span', '', end)); log.prepend(li); while (log.children.length > KEEP) log.lastChild.remove(); return li; }
  /** Whatever he was going to do with that thought, he just did. */
  function used(text, end) { const k = plain(text), li = [...log.children].find((x) => plain(x.dataset.says ?? '') === k); if (li) li.lastChild.textContent = end; if (card && plain(card.text) === k) fate.textContent = end; }
  const list = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
  /** A thought, and how it came up. */
  function thought(c) {
    card = c; job.textContent = JOB[c.kind] ?? ''; line.replaceChildren();
    if (c.kind === 'want') line.append(el('span', 'do', `${cap(DOING[c.act] ?? c.act)}.`), el('br'));
    line.append(el('span', 'say', c.text)); if (c.kind === 'idea') for (const beat of c.plan.split(/;\s*/)) line.append(el('br'), el('span', 'do', tidy(beat)));
    fate.className = 'in'; fate.textContent = { say: 'He said it out loud.', want: 'That’s what he’d like to do next.', idea: 'He’ll act this out next.', name: 'That’s its name now.' }[c.kind];
    $('scene').textContent = c.scene; $('limit').textContent = c.limit ?? ''; $('limit').hidden = !c.limit;
    $('from').textContent = c.odd ? 'Nowhere. Once in a while something comes out that has nothing to do with anything.' : `${c.many === 1 ? 'Only this one fitted.' : `One of ${c.many} that fitted, picked by luck.`} ${!c.own ? 'It was written for him.' : c.because.length ? `This one was likelier, because when he first thought it, ${list(c.because)}.` : c.kind === 'name' || c.lesson ? '' : 'He first thought it in another mood, so it was a long shot.'}`.trim();
    $('nearly').hidden = !(c.odds.length > 1); next.replaceChildren(...c.odds.slice(1).map(([t]) => el('li', '', t.replace(/'/g, '’'))));
    file(c.text, c.kind, fate.textContent).dataset.says = c.text;
  }
  // ---- 2. he says, and 3. he does, both straight away
  const NOW = {
    said({ text, own, about }) { $('spoken').textContent = `“${text}”`; $('voice').textContent = `${own ? 'His own words' : 'A line written for him'}${about ? `, because ${about}` : ''}.`; $('voice').className = own ? 'own' : ''; if (own) used(text, 'He said it out loud'); },
    choice(c) { chosen = c; $('steps').replaceChildren(); $('steps').beats = null; if (c.beats) NOW.step({ i: -1, beats: c.beats }); if (c.wish) used(c.wish, c.by === 'brain' ? 'He did it' : c.by === 'body' ? 'Put off, his body came first' : 'He never got to it'); },
    thought,
    wish(w) { $('later').hidden = !w; if (w) $('later').textContent = w.beats ? `Next idea, if his body lets him: “${w.idea}${/[.!?…]$/.test(w.idea) ? '' : '.'}”` : `Next, if his body lets him: ${DOING[w.act] ?? w.act}.`; },
    step({ i, beats }) { const l = $('steps'); if (l.beats !== beats) { l.beats = beats; l.replaceChildren(...beats.map((b) => el('li', '', tidy(b.text)))); } [...l.children].forEach((li, k) => { li.className = k < i ? 'done' : k === i ? 'now' : ''; }); },
  };
  function deed(d) {
    const c = chosen?.did === d || (chosen?.did === 'box' && d === 'boxed') ? chosen : { by: YOU[d] ? 'you' : 'room', why: YOU[d] ?? ROOM[d] ?? '' }; chosen = null; const steps = d === 'plan' || d === 'try';
    $('deed').textContent = cap(DOING[d] ?? d); $('who').textContent = WHO[c.by] ?? ''; $('who').className = `who ${c.by}`; $('why').textContent = c.why ?? ''; $('moves').hidden = !steps; 
    $('odds').hidden = !c.odds; if (c.odds) $('odds-list').replaceChildren(...bars(c.odds.map(([k, p]) => [cap(DOING[k] ?? k), p, k === d])));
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
  button.addEventListener('click', () => show(!open())); $('shut').addEventListener('click', shut);
  $('next-dream').addEventListener('click', onNextDream); $('do-trick').addEventListener('click', onTrick);
  $('report').addEventListener('click', async (e) => {
    const b = e.currentTarget, n = taste.all.length; try { if (!n) throw new Error('none'); await navigator.clipboard.writeText(JSON.stringify(taste.all, null, 1)); b.textContent = `Copied ${n}`; } catch { b.textContent = n ? 'Couldn’t copy' : 'None yet'; } setTimeout(() => { b.textContent = 'Copy my ratings'; }, 2200);
  });
  button.hidden = false; button.firstElementChild.textContent = LOOK(); if (new URLSearchParams(location.search).has('debug')) show(true);

  return {
    shut,
    refreshDream() { $('dream-goal').dataset.key = ''; wait = 0; },
    /** Something he just thought, said or decided. */
    tell(what, about) { NOW[what]?.(about); },
    /** Whether his thoughts have loaded. */
    brain(on) { thinks = on; panel.classList.toggle('thinks', on); if (!open()) button.firstElementChild.textContent = LOOK(); },
    now({ mood, time, doing: d, needs, dream }) { pendingState = { mood, time, needs, dream }; if (d && (d !== doing || chosen?.did === d)) { doing = d; if (open()) deed(d); else pendingDeed = d; } if (open()) vitals(needs, dream, mood, time); },
  };
}
