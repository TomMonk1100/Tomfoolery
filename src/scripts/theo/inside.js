/**
 * Inside his head: the debug view. It shows what he was told, each word as he
 * picks it with the ones he nearly picked, whether the thought was kept, and how
 * he settled on what to do. All of it is what the model really did. It is only
 * slowed down enough to read, so it can run a little behind him.
 */
import { DREAMS } from './dreams.js';
import { NEEDS } from './needs.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const pct = (p) => `${p < 0.01 ? '<1' : Math.round(p * 100)}%`;
/** What the names of the things he does look like in plain words. */
const DOING = { sit: 'sitting', blep: 'tongue out', love: 'slow blinking', ghost: 'staring at the ceiling', wash: 'washing', loaf: 'being a loaf', window: 'watching out the window', tail: 'chasing his tail', plant: 'visiting the monstera', nap: 'napping', mug: 'seeing about the mug', zoom: 'running around', glass: 'coming up to the screen', box: 'getting in the box', boxed: 'getting in the box', boxout: 'getting out of the box', plan: 'acting out his own idea', pet: 'being petted', hunt: 'hunting the string', hello: 'saying hello', drink: 'having a drink of water', yarn: 'after the yarn', gift: 'bringing you the yarn', sill: 'looking at the figures on the sill', vibe: 'listening to the record', scratch: 'scratching the armchair', biscuits: 'making biscuits', itch: 'having a scratch', sneeze: 'about to sneeze', treat: 'eating', peek: 'looking at what you’re holding', back: 'acting natural', eat: 'having his dinner', high: 'keeping out of reach', yawn: 'struggling to stay awake', try: 'working on his dream', trick: 'showing off', won: 'living the dream', aha: 'having a breakthrough', press: 'switching the vacuum on', crumb: 'dealing with the vacuum', moth: 'watching the moth', rain: 'watching the weather', boop: 'recovering from a boop', five: 'giving a high five', photo: 'posing', thunder: 'being very brave about the thunder', heard: 'listening' };
const KEEP = 30;

export function makeInside({ taste, opened = () => {} }) {
  const panel = $('inside'), log = $('thoughts'), next = $('next'), nowL = $('now'), button = $('mind'), open = () => !panel.hidden;
  const queue = [], cards = new Map(); let busy = false, doing = '', beat = '', stuck = true;

  function add(e) { log.append(e); while (log.children.length > KEEP) log.firstChild.remove(); down(); return e; }
  // Follows along, unless you have scrolled up to read something.
  const down = () => { if (stuck) log.scrollTop = log.scrollHeight; };
  log.addEventListener('scroll', () => { stuck = log.scrollHeight - log.scrollTop - log.clientHeight < 60; }, { passive: true });

  function bars(list) { return list.map(([name, p, picked]) => { const li = el('li', picked ? 'picked' : ''); li.append(el('b', '', name), el('i'), el('span', '', pct(p))); li.children[1].style.setProperty('--p', p); return li; }); }
  // The model ends a thought with a new line or a stop mark. Both just mean he is finished.
  const shown = (t) => (t === '' || t.includes('\n') || t.startsWith('<|') ? '(finished)' : t.trim() || '(space)');
  function choices(w) {
    const seen = new Map([[shown(w.text), [w.p, true]]]); for (const [t, p] of w.also) if (!seen.has(shown(t))) seen.set(shown(t), [p, false]);
    return bars([...seen].slice(0, 4).map(([n, [p, on]]) => [n, p, on]).sort((x, y) => y[1] - x[1]));
  }

  const SHOW = {
    ask({ id, about, prompt }) {
      const card = add(el('article', 'thought')), told = el('details'); told.append(el('summary', '', 'what he was told'), el('p', '', prompt));
      const line = el('p', 'words'), end = el('p', 'end', 'thinking…'); card.append(el('h3', '', about), line, end, told); cards.set(id, { card, line, end, close: null }); if (cards.size > KEEP) cards.delete(cards.keys().next().value);
    },
    word(w) {
      const c = cards.get(w.id); if (!c) return; next.replaceChildren(...choices(w)); if (w.text.includes('\n')) return;
      const s = el('span', '', w.text); s.style.setProperty('--doubt', (1 - w.p).toFixed(2)); s.onclick = () => { next.replaceChildren(...choices(w)); }; c.line.append(s); down();
      const rival = w.also[0]; if (rival && /\w/.test(rival[0]) && /\w/.test(w.text) && (!c.close || Math.abs(w.p - rival[1]) < c.close.gap)) c.close = { gap: Math.abs(w.p - rival[1]), took: shown(w.text), left: shown(rival[0]) };
    },
    judge({ id, why }) { const c = cards.get(id); if (!c) return; c.card.classList.add(why ? 'out' : 'in'); c.end.textContent = why ? `Thrown away: ${why}.` : `Kept.${c.close ? ` Closest call: “${c.close.took}” over “${c.close.left}”.` : ''}`; down(); },
    said({ text, own }) { add(el('p', 'note', own ? `Out loud: “${text}”` : `Out loud: “${text}” That one was written for him, because his own wasn’t ready.`)); },
    choice({ did, why, odds }) { const n = add(el('div', 'choice')); n.append(el('p', '', `Next: ${DOING[did] ?? did}. ${why}`)); if (odds) { const ol = el('ol', 'bars'); ol.append(...bars(odds.map(([k, p]) => [DOING[k] ?? k, p, k === did]))); n.append(ol); } down(); },
  };
  function play() {
    const e = queue.shift(); if (!e) { busy = false; return; } busy = true; SHOW[e[0]]?.(e[1]);
    setTimeout(play, queue.length > 400 ? 0 : queue.length > 120 ? 12 : e[0] === 'word' ? 55 : 160);
  }

  button.addEventListener('click', () => show(!open())); $('shut').addEventListener('click', () => { show(false); button.focus(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && open()) show(false); });
  function show(yes) { panel.hidden = !yes; document.body.classList.toggle('looking', yes); button.setAttribute('aria-expanded', yes); button.firstElementChild.textContent = yes ? 'Stop looking' : LOOK(); if (yes) { opened(); stuck = true; down(); } }
  $('report').addEventListener('click', async (e) => {
    const b = e.currentTarget, n = taste.all.length; try { if (!n) throw new Error('none'); await navigator.clipboard.writeText(JSON.stringify(taste.all, null, 1)); b.textContent = `Copied ${n}`; } catch { b.textContent = n ? 'Couldn’t copy' : 'None yet'; } setTimeout(() => { b.textContent = 'Copy my ratings'; }, 2200);
  });
  // ---- his needs, and what he hasn't told anyone
  const LOOK = () => (thinks ? 'See him think' : 'Look inside him'), word = $('word'), needL = $('needs'), restL = $('rested'), dreamL = $('dream-goal'), clueL = $('clues'), folds = [$('body'), $('dream')]; let thinks = false, wait = 0; word.hidden = true; button.firstElementChild.textContent = LOOK(); if (innerWidth > 760) folds[0].open = folds[1].open = true;
  const row = Object.fromEntries(Object.entries(NEEDS).map(([k, n]) => { const li = el('li'); li.append(el('b', '', n.name), el('i'), el('span', '', '')); needL.append(li); return [k, li]; }));
  function vitals(needs, dream) {
    if (wait-- > 0) return; wait = 30; const top = needs.urgent;
    for (const k in row) { const v = needs.v[k]; row[k].children[1].style.setProperty('--p', v); row[k].children[2].textContent = pct(v).replace('<1', '0'); row[k].className = k === top ? 'picked' : ''; }
    const m = Math.round(needs.napped); restL.textContent = `The longer the bar, the more he needs it. He has slept ${m} minute${m === 1 ? '' : 's'} of the last hour, and he likes 15.`;
    const text = `${dream.done ? 'He managed it. Today he wanted to' : 'Today he wants to'} ${dream.it.goal}. ${dream.done ? `Now he ${dream.it.trick}.` : `He has worked out ${dream.found.length} of 4.`}`; const key = text + dream.won.length; if (dreamL.dataset.key === key) return; dreamL.dataset.key = key; dreamL.textContent = text;
    clueL.replaceChildren(...dream.it.clues.map((c, i) => el('li', dream.found.includes(i) ? 'got' : '', dream.found.includes(i) ? c.what[0].toUpperCase() + c.what.slice(1) : 'He hasn’t got this one yet'))); $('dreams-won').textContent = dream.won.length ? `${dream.won.length} of ${Object.keys(DREAMS).length} dreams have come true here. Tap his bell to change his hat.` : 'When he has all four, something happens.';
  }
  button.hidden = false; if (new URLSearchParams(location.search).has('debug')) show(true);

  return {
    /** One step of his thinking. Remembered even while nobody is looking, so there is something to open to. */
    tell(what, about) { queue.push([what, about]); if (!open() && queue.length > 600) queue.splice(0, 200); if (!busy) play(); },
    /** Whether there is any thinking to look at, on top of the rest of him. */
    brain(on) { thinks = on; word.hidden = !on; panel.classList.toggle('thinks', on); if (!open()) button.firstElementChild.textContent = LOOK(); },
    beat(text) { beat = text ? text.replaceAll(' + ', ', ') : ''; },
    now({ mood, time, doing: d, needs, dream }) { if (!open()) return; vitals(needs, dream); const s = `He feels ${mood}. It’s ${time}. He is ${DOING[d] ?? 'thinking it over'}${d === 'plan' && beat ? `: ${beat}` : ''}.`; if (s !== doing) nowL.textContent = doing = s; },
  };
}
