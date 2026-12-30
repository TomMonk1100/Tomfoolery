/** One baseline and a shared physical scale for every comparison. */
import { SCENES, STACKS, THINGS, TOM } from '../../data/heights';
import { playChime, playClick, playPour } from '../foley';
import { count, fit, fromHash, read, reaches, say, SHORTEST, TALLEST, ticks, toHash, verdict, versus, type Friend, type Lineup, CM } from './measure';

const MOST = 4;
const visitor = '/images/heights/visitor.svg';
interface Figure {
  key: string;
  name: string;
  tall: number;
  wide: number;
  src: string;
  behind?: boolean;
  known?: number;
  note?: string;
  pieces?: number;
}

/** "About 25.4 cm" would claim too much. */
const rough = (words: string, note = '') => (note === 'about' ? words.replace(/\.\d+(?= cm)/, '') : words);

const TOM_SAYS = (you: number, beside: readonly unknown[]) => [
  ...(beside.includes('goliath') ? ['I’d still want the sling.'] : []),
  ...(beside.includes('ark') ? ['Two of everything, and one of me.'] : []),
  'That’s 80 inches of me.',
  'Or 23 Pokémon cards, end to end.',
  'Or 20 coffee mugs, if you stack them carefully.',
  'A standard door is exactly this tall.',
  you < TOM - 1 ? `From up here I can see the top of your head.` : 'Finally, somebody I don’t have to look down at.',
];

/** Allows half a display unit of metric rounding and clamps back into [low, high]. */
export function clampInput(inches: number | null, unit: Lineup['unit'], low: number, high: number): number | null {
  if (inches === null) return null;
  const pad = unit === 'cm' ? (low < 12 ? 0.05 : 0.5) / CM : 0;
  if (inches < low - pad || inches > high + pad) return null;
  return Math.min(high, Math.max(low, inches));
}

export function mountHeights(root: HTMLElement, signal: AbortSignal): void {
  const find = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-${name}]`)!;
  const theme = find('palette-toggle');
  const preference = matchMedia('(prefers-color-scheme: dark)');
  const applyPalette = (dark: boolean) => {
    root.dataset.palette = dark ? 'dark' : 'light';
    theme.setAttribute('aria-pressed', String(dark));
    theme.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
  };
  applyPalette(root.dataset.palette === 'dark');
  const lineup = find('lineup');
  const crowd = find('crowd');
  const ruler = find('ruler');
  const message = find('message');
  const peek = find('peek');
  const stack = find('stack');
  const legend = find('legend');
  const field = find<HTMLInputElement>('you');
  const slider = find<HTMLInputElement>('slide');
  const oops = find('oops');
  const result = find('verdict');
  const extra = find('versus');
  const chips = [...root.querySelectorAll<HTMLButtonElement>('[data-chip]')];
  const dialog = find<HTMLDialogElement>('somebody');
  const spoken = find('spoken');
  const toys = [...root.querySelectorAll<HTMLButtonElement>('[data-thing]')];

  const state: Lineup = { you: 66, unit: usesFeet() ? 'ft' : 'cm', things: [], friends: [], ...fromHash(location.hash, MOST) };
  /** The order things arrived in, so the one that has stood longest makes room. */
  let queue: (string | Friend)[] = [...state.things, ...state.friends];
  const extrasEl = find('extras');
  const stacksEl = find('stacks');
  const clearButton = find('clear');
  const unitButtons = [...root.querySelectorAll<HTMLElement>('[data-unit]')];
  const catalogLabels = [...root.querySelectorAll<HTMLElement>('[data-inches]')];
  const nodes = new Map<string, HTMLElement>();
  const targets = [...root.querySelectorAll<HTMLButtonElement>('[data-target]')];
  const stacks = STACKS.map(item => ({
    ...item,
    row: root.querySelector<HTMLElement>(`[data-count="${item.id}"]`)!,
    button: root.querySelector<HTMLButtonElement>(`[data-tower="${item.id}"]`)!,
    yours: root.querySelector<HTMLElement>(`[data-yours="${item.id}"]`)!,
  }));
  let matched = false;
  const friendKeys = new WeakMap<Friend, string>();
  let friendCount = 0;
  /** What was added last, which is what the board talks about. */
  let latest = '';
  /** What a ready-made lineup has to say, until somebody changes it. */
  let told = '';
  /** Pixels to an inch, as last drawn. */
  let scaled = 1;
  let plotW = 0;
  let plotH = 0;
  let rulerTop = NaN;
  let rulerScale = NaN;
  let rulerUnit: Lineup['unit'] | '' = '';
  let hush = 0;
  let saying = 0;
  let speaking = 0;
  const keyOf = (friend: Friend) => {
    if (!friendKeys.has(friend)) friendKeys.set(friend, `friend-${friendCount++}`);
    return friendKeys.get(friend)!;
  };

  function newest(): string {
    const last = queue[queue.length - 1];
    return last === undefined ? '' : typeof last === 'string' ? last : keyOf(last);
  }
  latest = newest();


  function everybody(): Figure[] {
    return [
      { key: 'tom', name: 'Tom', tall: TOM, wide: TOM * 166 / 400, src: '/images/heights/tom-classic.svg' },
      { key: 'you', name: 'You', tall: state.you, wide: state.you * 134 / 400, src: visitor },
      ...queue.map((each): Figure => {
        if (typeof each !== 'string') return { key: keyOf(each), ...each, wide: each.tall * 134 / 400, src: visitor };
        const { tall, size, short, src, behind, known, note, many } = THINGS.find(({ id }) => id === each)!;
        const wide = tall * size[0] / size[1];
        if (many && state.stacks?.includes(each)) {
          const height = state.target === 'you' ? state.you : TOM;
          return { key: each, name: count(height, tall) + ' ' + (height === tall ? short.toLowerCase() : many),
            tall: height, wide, src, pieces: height / tall };
        }
        return { key: each, name: short, tall, wide, src, behind, known, note };
      }),
    ];
  }

  function caption(who: Figure, compact = false) {
    const value = who.known ?? who.tall;
    const prefix = who.note === 'about' ? '≈' : who.note ? who.note + ' ' : '';
    const single = (unit: Lineup['unit']) => rough(say(value, unit, true), who.note);
    return prefix + (compact || who.note ? single(state.unit) : single('ft') + ' · ' + single('cm'));
  }

  function build(who: Figure) {
    const node = document.createElement('div');
    node.className = 'ht-person';
    node.dataset.who = who.key;
    node.classList.toggle('ht-behind', !!who.behind);
    node.innerHTML = '<div class="ht-figure"><img alt="" draggable="false"></div><button type="button"><b></b><span></span></button>';
    const img = node.querySelector('img')!;
    img.src = who.src;
    const act = () => {
      if (who.key === 'tom') sayHi();
      else if (who.key === 'you') { field.focus({ preventScroll: true }); field.select(); }
      else sendHome(who.key);
    };
    node.querySelector('button')!.addEventListener('click', act);
    if (who.key !== 'you') img.addEventListener('click', act);
    else {
      img.addEventListener('pointerdown', startDrag);
      img.addEventListener('click', () => { if (!dragged) act(); });
    }
    if (who.key.startsWith('friend-')) node.style.setProperty('--hue', (85 + (Number(who.key.slice(7)) % MOST) * 68) + 'deg');
    crowd.append(node);
    return node;
  }

  // Fractional pixel positions keep all 40 mice aligned even on a narrow phone.
  // A repeating CSS background would round each tile independently.
  function drawStack(node: HTMLElement, who: Figure) {
    const figure = node.querySelector<HTMLElement>('.ht-figure')!;
    node.classList.toggle('ht-tower', !!who.pieces);
    const pieces = who.pieces ?? 0;
    const total = Math.ceil(pieces);
    while (figure.childElementCount > total + 1) figure.lastElementChild!.remove();
    if (!total) return;
    figure.style.setProperty('--piece', 100 / pieces + '%');
    while (figure.childElementCount < total + 1) {
      const tile = document.createElement('i');
      tile.style.backgroundImage = 'url("' + who.src + '")';
      tile.style.bottom = 'calc(var(--piece) * ' + (figure.childElementCount - 1) + ')';
      figure.append(tile);
    }
  }

  function draw(): void {
    const width = plotW || (plotW = lineup.clientWidth);
    const height = plotH || (plotH = lineup.clientHeight);
    if (!width || !height) return;
    const people = everybody();
    const gap = width < 540 ? 5 : 16;
    const maxSlot = (width - gap * (people.length - 1)) / people.length;
    const least = Math.min(maxSlot - 0.1, people.length === 2 ? Math.max(132, height * 0.46) : Math.min(145, maxSlot * 0.8));
    const all = people.map(who => ({ ...who, wide: who.behind ? 0 : who.wide, least }));
    const scale = Math.min(fit(all, width, height, gap), ...people.filter(p => p.behind).map(p => width / p.wide));
    const slots = all.map(({ wide }) => Math.max(least, wide * scale));
    scaled = scale;
    let x = (width - slots.reduce((a, b) => a + b, 0) - gap * (people.length - 1)) / 2;
    const dense = least < 99 || people.some(p => p.behind);
    lineup.classList.toggle('ht-dense', dense);
    for (const [key, node] of nodes) {
      if (people.some(who => who.key === key)) continue;
      if (node.contains(document.activeElement)) nodes.get('you')?.querySelector('button')?.focus({ preventScroll: true });
      node.remove();
      nodes.delete(key);
    }
    people.forEach((who, i) => {
      const node = nodes.get(who.key) ?? build(who);
      nodes.set(who.key, node);
      const spot = x + slots[i] / 2;
      const h = who.tall * scale;
      const button = node.querySelector('button')!;
      node.style.setProperty('--slot', Math.floor(slots[i]) + 'px');
      node.style.setProperty('--pos', spot + 'px');
      node.style.setProperty('--off', (who.behind ? width / 2 - spot : 0) + 'px');
      node.style.setProperty('--h', h + 'px');
      node.style.setProperty('--w', (who.wide * scale) + 'px');
      node.classList.toggle('ht-tiny', h < 34);
      drawStack(node, who);
      const full = who.name + ', ' + say(who.known ?? who.tall, state.unit);
      button.setAttribute('aria-label', full + (i > 1 ? '. Remove' : i ? '. Change your height' : '. Say hi'));
      button.title = button.getAttribute('aria-label')!;
      button.querySelector('b')!.textContent = dense && i > 1 ? (who.pieces ? who.name.split(' ')[0] + '×' : String(i - 1)) : who.name;
      button.querySelector('span')!.textContent = caption(who, slots[i] < 129);
      if (crowd.children[i] !== node) crowd.insertBefore(node, crowd.children[i] ?? null);
      x += slots[i] + gap;
    });
    drawRuler(height / scale, scale);
  }

  function drawRuler(top: number, scale: number) {
    if (top === rulerTop && scale === rulerScale && state.unit === rulerUnit) return;
    rulerTop = top;
    rulerScale = scale;
    rulerUnit = state.unit;
    const rows = [0, ...ticks(top, state.unit)];
    const unit = top * CM >= 1000 ? 'm' : 'cm';
    ruler.dataset.metric = unit;
    ruler.replaceChildren(...rows.map(inches => {
      const mark = document.createElement('i');
      mark.style.bottom = inches * scale + 'px';
      const cm = inches * CM;
      mark.dataset.left = String(unit === 'm' ? Math.round(cm / 10) / 10 : cm < 30 ? Math.round(cm * 10) / 10 : Math.round(cm));
      mark.dataset.right = state.unit === 'cm' ? String(Math.round(inches / 12 * 10) / 10) + '′' : say(inches, 'ft', true);
      return mark;
    }));
    ruler.style.setProperty('--interval', ((rows[1] ?? top) * scale) + 'px');
  }

  function notify(words: string, cat = false) {
    peek.hidden = !cat;
    message.querySelector('span')!.textContent = words;
    message.hidden = false;
    clearTimeout(hush);
    hush = window.setTimeout(() => { message.hidden = true; }, 3700);
  }

  function sayHi() {
    const lines = TOM_SAYS(state.you, queue);
    const cat = ++saying % 3 === 0;
    if (cat) playChime();
    notify(cat ? 'Theo measures everything in naps.' : lines[(saying - 1) % lines.length], cat);
  }

  let dragged = false;
  function startDrag(start: PointerEvent) {
    if (!start.isPrimary || start.button !== 0) return;
    const handle = start.currentTarget as HTMLElement;
    const from = state.you, per = scaled;
    dragged = false;
    handle.setPointerCapture(start.pointerId);
    lineup.classList.add('ht-held');
    const move = (e: PointerEvent) => {
      const dy = start.clientY - e.clientY;
      if (!dragged && Math.abs(dy) < 3) return;
      dragged = true;
      setYou(Math.round((from + dy / per) * 2) / 2);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('lostpointercapture', () => {
      handle.removeEventListener('pointermove', move);
      lineup.classList.remove('ht-held');
    }, { once: true });
  }

  function tell(full = true): void {
    field.value = say(state.you, state.unit);
    slider.value = String(state.you);
    slider.setAttribute('aria-valuetext', say(state.you, state.unit));
    slider.style.setProperty('--full', `${((state.you - SHORTEST) / (TALLEST - SHORTEST)) * 100}%`);
    result.textContent = verdict(state.you, state.unit);
    const friend = state.friends.find((each) => keyOf(each) === latest);
    extra.textContent = told || (friend
      ? friend.tall <= TOM ? `${friend.name} comes up to ${reaches(friend.tall)}.` : `${friend.name} is taller than ${state.you > friend.tall ? 'me, but not you' : 'both of us'}.`
      : versus(latest, state.you, state.unit));
    if (state.stacks?.includes('apple') && state.stacks.includes('mouse') && latest === 'mouse') extra.textContent = SCENES.find(scene => 'stack' in scene)!.says;
    if (state.stacks?.includes('mouse') && state.things.includes('theo')) extra.textContent = 'Theo has volunteered to count the mice. I’m getting a second opinion.';
    if (state.stacks?.includes('mug') && latest === 'mug' && state.target !== 'you') extra.textContent = 'Twenty mugs and we’re eye to eye. Nobody sneeze.';
    if (state.things.includes('theo') && state.things.includes('scout') && ['theo','scout'].includes(latest)) {
      extra.textContent = 'Scout wins on height. Theo has requested a recount from the top of the fridge.';
    }
    const same = Math.abs(state.you - TOM) < 0.5;
    if (same && !matched) {
      playChime();
      notify('Welcome to the doorframe club!');
    }
    matched = same;
    lineup.classList.toggle('ht-match', same);
    const counts: string[] = [];
    for (const { id, tall, many, row, button, yours } of stacks) {
      const active = !!state.stacks?.includes(id);
      if (full) {
        button.setAttribute('aria-pressed', String(active));
        row.hidden = !active;
      }
      yours.textContent = count(state.you, tall);
      if (!active) continue;
      row.querySelector('[data-total]')!.textContent = yours.textContent;
      counts.push(many + ', Tom ' + count(TOM, tall) + ', you ' + yours.textContent + '.');
    }
    if (full) {
      extrasEl.hidden = !queue.length;
      const selected = stacks.find(item => item.id === latest);
      stack.hidden = !selected;
      stack.textContent = state.stacks?.includes(latest) ? 'Show one' : 'Stack ' + (selected?.many ?? '');
      stacksEl.hidden = !state.stacks?.length;
      for (const button of targets) {
        button.setAttribute('aria-pressed', String(button.dataset.target === (state.target ?? 'tom')));
      }
      const active = document.activeElement;
      const restore = active instanceof HTMLElement && legend.contains(active) ? active.dataset.remove : null;
      legend.replaceChildren(...everybody().slice(2).map((who, i) => {
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.dataset.remove = who.key;
        const text = (i + 1) + '. ' + who.name + ' · ' + caption(who, true);
        remove.textContent = text + '  ×';
        remove.setAttribute('aria-label', 'Remove ' + text);
        return remove;
      }));
      if (restore) {
        const target = legend.querySelector<HTMLButtonElement>('[data-remove="' + restore + '"]');
        (target ?? legend.querySelector('button') ?? field).focus({ preventScroll: true });
      }
      clearButton.hidden = !queue.length;
      toys.forEach((toy) => toy.setAttribute('aria-pressed', String(state.things.includes(toy.dataset.thing!))));
      unitButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.unit === state.unit)));
      catalogLabels.forEach((each) => {
        each.textContent = `${each.dataset.note ? `${each.dataset.note} ` : ''}${rough(say(Number(each.dataset.inches), state.unit), each.dataset.note)}`;
      });
    }
    // Sliding through thirty heights should be read out once.
    clearTimeout(speaking);
    speaking = window.setTimeout(() => { spoken.textContent = `${result.textContent} ${extra.textContent} ${counts.join(' ')}`; }, 700);
  }

  function change(live = false): void {
    if (!live) {
      state.things = queue.filter((each): each is string => typeof each === 'string');
      state.friends = queue.filter((each): each is Friend => typeof each !== 'string');
      state.stacks = state.stacks?.filter(id => state.things.includes(id));
      if (!state.stacks?.length) state.target = 'tom';
    }
    tell(!live);
    draw();
  }

  function showChart() {
    // After choosing from the collection on a phone, bring the result back into view.
    const chart = lineup.parentElement!;
    const top = chart.getBoundingClientRect().top;
    if (top < 0) window.scrollBy({ top: top - 74, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }

  function add(newcomer: string | Friend): void {
    told = '';
    queue.push(newcomer);
    if (queue.length > MOST) {
      queue.shift();
      notify('I moved the oldest extra out to make room.');
    }
    latest = typeof newcomer === 'string' ? newcomer : keyOf(newcomer);

    playClick();
    change();
    showChart();
  }

  function sendHome(key: string): void {
    told = '';
    queue = queue.filter((each) => (typeof each === 'string' ? each : keyOf(each)) !== key);
    if (latest === key) latest = newest();

    playClick();
    change();
  }

  function setYou(inches: number): void {
    state.you = Math.min(TALLEST, Math.max(SHORTEST, inches));
    oops.hidden = true;
    field.removeAttribute('aria-invalid');

    change(true);
  }

  /** Takes whatever was typed, or says why it can't. */
  function take(input: HTMLInputElement, note: HTMLElement, low: number, high: number): number | null {
    const inches = read(input.value, state.unit);
    const clamped = clampInput(inches, state.unit, low, high);
    const good = clamped !== null;
    note.hidden = good;
    if (good) { input.removeAttribute('aria-invalid'); return clamped; }
    input.setAttribute('aria-invalid', 'true');
    note.textContent = inches === null
      ? `Try it like ${state.unit === 'cm' ? '168 cm' : '5 ft 6'}.`
      : `This goes from ${say(low, state.unit)} to ${say(high, state.unit)}.`;
    return null;
  }

  const on = (target: EventTarget, type: string, run: (event: Event) => void) => target.addEventListener(type, run, { signal });
  on(field, 'focus', () => field.select());
  on(field, 'change', () => { const inches = take(field, oops, SHORTEST, TALLEST); if (inches !== null) setYou(inches); });
  on(field, 'keydown', (event) => { if ((event as KeyboardEvent).key === 'Enter') field.blur(); });
  on(slider, 'input', () => setYou(Number(slider.value)));
  root.querySelectorAll<HTMLElement>('[data-step]').forEach((button) => {
    const step = () => {
      const way = Number(button.dataset.step);
      setYou(state.unit === 'cm' ? (Math.round(state.you * CM) + way) / CM : Math.round(state.you) + way);
    };
    // Held down, it keeps going.
    let again = 0;
    let ran = false;
    const stop = () => { clearTimeout(again); again = 0; };
    on(button, 'pointerdown', () => {
      ran = false;
      const next = () => { ran = true; step(); again = window.setTimeout(next, 90); };
      again = window.setTimeout(next, 420);
    });
    for (const end of ['pointerup', 'pointercancel', 'pointerleave']) on(button, end, stop);
    on(button, 'contextmenu', (event) => event.preventDefault());
    on(button, 'click', () => { if (!ran) { playClick(); step(); } ran = false; });
    signal.addEventListener('abort', stop);
  });

  on(find('hi'), 'click', sayHi);
  on(legend, 'click', event => {
    const key = (event.target as HTMLElement).closest<HTMLElement>('[data-remove]')?.dataset.remove;
    if (key) sendHome(key);
  });
  on(theme, 'click', () => {
    const dark = root.dataset.palette !== 'dark';
    applyPalette(dark);
    try { localStorage.setItem('tomfoolery:height-theme', root.dataset.palette!); } catch {}
    // A direct dark link shouldn't override a later choice on reload.
    const params = new URLSearchParams(location.hash.slice(1));
    if (params.has('theme')) {
      params.delete('theme');
      history.replaceState(history.state, '', location.pathname + location.search + (params.size ? '#' + params : ''));
    }
  });
  on(preference, 'change', () => {
    try {
      if (!localStorage.getItem('tomfoolery:height-theme') && !new URLSearchParams(location.hash.slice(1)).has('theme')) applyPalette(preference.matches);
    } catch {}
  });

  function toggleStack(id: string) {
    told = '';
    latest = id;
    if (state.stacks?.includes(id)) state.stacks = state.stacks.filter(key => key !== id);
    else {
      state.stacks = [...(state.stacks ?? []), id];
      if (id === 'mug') playPour();
    }
    if (!state.things.includes(id)) add(id);
    else { change(); showChart(); }
  }
  on(stack, 'click', () => toggleStack(latest));
  stacks.forEach(({ id, button }) => on(button, 'click', () => {
    if (state.stacks?.includes(id)) sendHome(id);
    else toggleStack(id);
  }));
  targets.forEach(button => on(button, 'click', () => {
    state.target = button.dataset.target === 'you' ? 'you' : 'tom';
    playClick();
    change();
  }));
  on(slider, 'pointerdown', event => {
    slider.setPointerCapture((event as PointerEvent).pointerId);
    lineup.classList.add('ht-held');
  });
  on(slider, 'lostpointercapture', () => lineup.classList.remove('ht-held'));
  on(slider, 'pointerup', () => lineup.classList.remove('ht-held'));

  root.querySelectorAll<HTMLElement>('[data-unit]').forEach((button) => on(button, 'click', () => {
    oops.hidden = true;
    field.removeAttribute('aria-invalid');
    state.unit = button.dataset.unit as Lineup['unit'];
    playClick();
    change();
  }));
  toys.forEach((toy) => on(toy, 'click', () => {
    const id = toy.dataset.thing!;
    if (state.things.includes(id)) sendHome(id);
    else add(id);
  }));

  root.querySelectorAll<HTMLElement>('[data-scene]').forEach((button) => on(button, 'click', () => {
    const scene = SCENES[Number(button.dataset.scene)];
    state.stacks = 'stack' in scene ? [...scene.things] : [];
    state.target = 'tom';
    queue = [...scene.things];
    told = scene.says;
    latest = newest();
    playClick();
    change();
    showChart();
  }));

  on(find('clear'), 'click', () => {
    told = '';
    queue = [];
    latest = '';

    playClick();
    change();
    field.focus({ preventScroll: true });
  });

  const parts = [...root.querySelectorAll<HTMLElement>('[data-part]')];
  chips.forEach((chip, i) => on(chip, 'click', () => {
    chips.forEach((button, j) => button.setAttribute('aria-pressed', String(i === j)));
    parts.forEach((part, j) => { part.hidden = i !== j; });
    playClick();
  }));

  on(find('ask'), 'click', () => {
    const height = dialog.querySelector<HTMLInputElement>('[name=tall]')!;
    height.placeholder = state.unit === 'cm' ? '158 cm' : '5 ft 2';
    find('friend-oops').hidden = true;
    height.removeAttribute('aria-invalid');
    dialog.showModal();
  });
  on(dialog, 'click', (event) => { if (event.target === dialog || (event.target as HTMLElement).closest('[data-close]')) dialog.close(); });

  const form = find<HTMLFormElement>('friend');
  on(form, 'submit', (event) => {
    event.preventDefault();
    const name = form.elements.namedItem('name') as HTMLInputElement;
    const tall = form.elements.namedItem('tall') as HTMLInputElement;
    const inches = take(tall, find('friend-oops'), 1, 5000);
    if (inches === null) { tall.focus(); return; }
    dialog.close();
    add({ name: name.value.trim() || 'Somebody', tall: inches });
    form.reset();
  });

  on(find('share'), 'click', async () => {
    const url = location.origin + location.pathname + toHash(state);
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: 'How tall?', url });
        return;
      }
      await navigator.clipboard.writeText(url);
      notify('Link copied');
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
      history.replaceState(history.state, '', url);
      notify('Copy the link from your address bar.');
    }
  });

  on(window, 'hashchange', () => {
    const palette = new URLSearchParams(location.hash.slice(1)).get('theme');
    if (palette === 'dark' || palette === 'light') applyPalette(palette === 'dark');
    const next = fromHash(location.hash, MOST);
    if (next.you === undefined && !next.things) return;
    Object.assign(state, { stacks: [], target: 'tom' }, next);
    queue = [...state.things, ...state.friends];
    told = '';
    latest = newest();
    change();
  });

  const watch = new ResizeObserver(() => {
    plotW = lineup.clientWidth;
    plotH = lineup.clientHeight;
    // Following the window, not a tap: no sliding about.
    lineup.classList.add('is-still');
    draw();
    requestAnimationFrame(() => requestAnimationFrame(() => lineup.classList.remove('is-still')));
  });
  watch.observe(lineup);
  signal.addEventListener('abort', () => { watch.disconnect(); clearTimeout(hush); clearTimeout(speaking); });
  change();
}

/** Feet and inches for the few places that measure people in them. */
const usesFeet = () => /-(US|GB|CA|IE|IN|LR|MM)\b/i.test(navigator.language) || navigator.language === 'en';
