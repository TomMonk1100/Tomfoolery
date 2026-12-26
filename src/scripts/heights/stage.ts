/**
 * The lineup on /height: Tom, whoever is visiting, and whatever they stand
 * next to the two of them, always at one scale. Everybody is a picture as tall as the
 * space allows, shrunk by a transform, so a change of scale is one smooth move.
 */
import { SCENES, THINGS, TOM } from '../../data/heights';
import { playClick } from '../foley';
import { fit, fromHash, read, reaches, say, SHORTEST, TALLEST, ticks, toHash, verdict, versus, type Friend, type Lineup, CM } from './measure';

/** Besides Tom and you. */
const MOST = 4;
const WOOD = ['you-blue', 'you-plum'] as const;
const FIGURE = [365, 1030] as const;
/** Tom's picture leaves room for a raised arm. This much of it is Tom. */
const TOM_SIZE = [691, 1039] as const;
const TOM_BODY = 0.68;

interface Standee {
  readonly key: string;
  readonly tall: number;
  /** Inches across. */
  readonly wide: number;
  readonly name: string;
  readonly plate: string;
  readonly src: string;
  readonly size: readonly [number, number];
  readonly behind?: boolean;
}

const TOM_SAYS = (you: number, beside: readonly unknown[]) => [
  ...(beside.includes('goliath') ? ['I’d still want the sling.'] : []),
  ...(beside.includes('ark') ? ['Two of everything, and one of me.'] : []),
  'That’s 80 inches of me.',
  'Or 23 Pokémon cards, end to end.',
  'Or 20 coffee mugs, if you stack them carefully.',
  'A standard door is exactly this tall.',
  you < TOM - 1 ? `From up here I can see the top of your head.` : 'Finally, somebody I don’t have to look down at.',
];

export function mountHeights(root: HTMLElement, signal: AbortSignal): void {
  const find = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-${name}]`)!;
  const lineup = find('lineup');
  const crowd = find('crowd');
  const shades = find('shades');
  const ruler = find('ruler');
  const line = find('line');
  const says = find('tom-says');
  const field = find<HTMLInputElement>('you');
  const slider = find<HTMLInputElement>('slide');
  const oops = find('oops');
  const result = find('verdict');
  const extra = find('versus');
  const spoken = find('spoken');
  const toys = [...root.querySelectorAll<HTMLButtonElement>('[data-thing]')];

  const state: Lineup = { you: 66, unit: usesFeet() ? 'ft' : 'cm', things: ['door'], friends: [], ...fromHash(location.hash, MOST) };
  /** The order things arrived in, so the one that has stood longest makes room. */
  let queue: (string | Friend)[] = [...state.things, ...state.friends];
  const nodes = new Map<string, HTMLElement>();
  const shadows = new Map<string, HTMLElement>();
  const friendKeys = new WeakMap<Friend, string>();
  let friendCount = 0;
  /** What was added last, which is what the board talks about. */
  let latest = '';
  /** What a ready-made lineup has to say, until somebody changes it. */
  let told = '';
  let hush = 0;
  let saying = 0;
  let speaking = 0;
  crowd.replaceChildren();
  shades.replaceChildren();

  const keyOf = (friend: Friend) => {
    if (!friendKeys.has(friend)) friendKeys.set(friend, `friend-${friendCount++}`);
    return friendKeys.get(friend)!;
  };

  function newest(): string {
    const last = queue[queue.length - 1];
    return last === undefined ? '' : typeof last === 'string' ? last : keyOf(last);
  }
  latest = newest();

  function everybody(small: boolean): Standee[] {
    const across = (tall: number, [w, h]: readonly [number, number]) => (tall * w) / h;
    return [
      { key: 'you', tall: state.you, wide: across(state.you, FIGURE), name: 'You', plate: say(state.you, state.unit, true), src: '/images/heights/you.webp', size: FIGURE },
      { key: 'tom', tall: TOM, wide: across(TOM, TOM_SIZE) * TOM_BODY, name: 'Tom', plate: say(TOM, state.unit, true), src: '/images/heights/tom.webp', size: TOM_SIZE },
      ...queue.map((each): Standee => {
        if (typeof each !== 'string') {
          const n = Number(keyOf(each).split('-')[1]);
          return { key: keyOf(each), tall: each.tall, wide: across(each.tall, FIGURE), name: each.name, plate: say(each.tall, state.unit, true), src: `/images/heights/${WOOD[n % 2]}.webp`, size: FIGURE };
        }
        const thing = THINGS.find(({ id }) => id === each)!;
        return { key: each, tall: thing.tall, wide: across(thing.tall, thing.size), name: thing.short, plate: `${!thing.note || (small && thing.behind && queue.length === MOST) ? '' : !small ? `${thing.note} ` : thing.note === 'about' ? '~' : `${thing.note.split(' ')[0]} `}${say(thing.known ?? thing.tall, state.unit, true)}`, src: thing.src, size: thing.size, behind: thing.behind };
      }),
    ];
  }

  function build(who: Standee): HTMLElement {
    const node = document.createElement('div');
    node.className = 'standee is-new';
    node.classList.toggle('is-behind', !!who.behind);
    node.dataset.who = who.key;
    node.innerHTML = '<div class="standee__figure"><img alt="" decoding="async" draggable="false"></div><i class="standee__here" aria-hidden="true"></i><button type="button" class="standee__plate"><b></b><span></span></button>';
    const [w, h] = who.size;
    node.style.setProperty('--ratio', String(w / h));
    const img = node.querySelector('img')!;
    img.width = w;
    img.height = h;
    img.src = who.src;
    if (who.key === 'tom') {
      const wave = img.cloneNode() as HTMLImageElement;
      wave.src = '/images/heights/wave.webp';
      wave.className = 'standee__wave';
      img.after(wave);
    }
    const act = () => {
      if (who.key === 'tom') sayHi();
      else if (who.key === 'you') { field.focus({ preventScroll: matchMedia('(min-width: 1200px)').matches }); field.select(); }
      else sendHome(who.key);
    };
    node.querySelector('button')!.addEventListener('click', act);
    node.querySelector('.standee__figure')!.addEventListener('click', act);
    crowd.append(node);
    const shade = document.createElement('i');
    shade.className = 'shade is-new';
    shade.style.setProperty('--ratio', String(w / h));
    shade.style.setProperty('--cut', `url("${who.src}")`);
    shades.append(shade);
    shadows.set(who.key, shade);
    return node;
  }

  function draw(): void {
    const width = lineup.clientWidth;
    const height = crowd.clientHeight;
    if (!width || !height) return;
    lineup.style.setProperty('--tall', `${height}px`);
    const small = width < 640;
    const gap = small ? 3 : 14;
    // The ruler stands at the left edge and needs its own room.
    const left = small ? 32 : 62;
    const people = everybody(small);
    const room = width - left - gap * (people.length - 1);
    // On a phone a plate is only as wide as its words, at about 7px a letter.
    const plates = people.map(({ name, plate, behind }) => (small ? Math.max(44, 9 + 7.1 * Math.min(behind && queue.length < MOST ? 14 : 8, Math.max(name.length, plate.length * 0.98))) : behind ? 122 : 92));
    // Their shadows would land on its wall, not on the grass behind it.
    shades.classList.toggle('is-walled', people.some(({ behind }) => behind));
    const squeeze = Math.min(1, (room - 1) / plates.reduce((sum, each) => sum + each, 0));
    // What stands behind the others takes the whole row, and only its plate needs a place in it.
    const all = people.map((who, i) => ({ ...who, wide: who.behind ? 0 : who.wide, least: plates[i] * squeeze }));
    const scale = Math.min(fit(all, width - left, height, gap), ...people.filter(({ behind }) => behind).map(({ wide }) => (width - left) / wide));
    const slots = all.map(({ wide, least }) => Math.max(least, wide * scale));
    let x = left + Math.max(0, (width - left - slots.reduce((sum, slot) => sum + slot, 0) - gap * (all.length - 1)) / 2);

    const seen = new Set(all.map(({ key }) => key));
    nodes.forEach((node, key) => {
      if (seen.has(key)) return;
      nodes.delete(key);
      if (node.contains(document.activeElement)) (nodes.get('you')?.querySelector('button') as HTMLElement | null)?.focus({ preventScroll: true });
      node.classList.add('is-leaving');
      node.inert = true;
      const shade = shadows.get(key)!;
      shadows.delete(key);
      shade.classList.add('is-leaving');
      setTimeout(() => { node.remove(); shade.remove(); }, 320);
    });

    all.forEach((who, i) => {
      const node = nodes.get(who.key) ?? build(who);
      const fresh = !nodes.has(who.key);
      nodes.set(who.key, node);
      const shade = shadows.get(who.key)!;
      const spot = x + slots[i] / 2;
      const middle = who.behind ? left + (width - left) / 2 : spot;
      node.style.setProperty('--x', `${spot.toFixed(1)}px`);
      node.style.setProperty('--off', `${(middle - spot).toFixed(1)}px`);
      shade.classList.toggle('is-behind', !!who.behind);
      shade.style.setProperty('--x', `${middle.toFixed(1)}px`);
      for (const each of [node, shade]) {
        each.style.setProperty('--k', ((who.tall * scale) / height).toFixed(5));
      }
      node.style.setProperty('--slot', `${Math.floor(slots[i])}px`);
      node.style.setProperty('--head', `${(who.tall * scale).toFixed(1)}px`);
      node.classList.toggle('is-tiny', !who.behind && who.tall * scale < 40);
      node.querySelector('b')!.textContent = who.name;
      node.querySelector('.standee__plate span')!.textContent = who.plate;
      const full = `${who.name}, ${who.plate.replace('′', ' ft').replace('″', ' in').replace('~', 'about ')}`;
      node.querySelector('button')!.setAttribute('aria-label', who.key === 'tom' ? `${full}. Say hi` : who.key === 'you' ? `${full}. Change your height` : `${full}. Send home`);
      if (fresh) requestAnimationFrame(() => requestAnimationFrame(() => { node.classList.remove('is-new'); shade.classList.remove('is-new'); }));
      // Read out and tabbed through from left to right.
      if (crowd.children[i] !== node) crowd.insertBefore(node, crowd.children[i] ?? null);
      x += slots[i] + gap;
    });

    drawRuler(height / scale, scale);
    // A string from the top of your head to wherever it lands on Tom.
    const at = (key: string) => parseFloat(nodes.get(key)!.style.getPropertyValue('--x'));
    line.style.setProperty('--from', `${at('you')}px`);
    line.style.setProperty('--span', `${at('tom') - at('you')}px`);
    line.style.setProperty('--up', `${-(state.you * scale)}px`);
    line.hidden = state.you * scale < 90 || Math.abs(state.you - TOM) < 0.5;
    says.style.setProperty('--x', `${Math.min(width - 125, Math.max(125, at('tom')))}px`);
    says.style.setProperty('--tail', `${at('tom') - Math.min(width - 125, Math.max(125, at('tom')))}px`);
    says.style.setProperty('--up', `${-(TOM * scale)}px`);
  }

  function drawRuler(top: number, scale: number): void {
    ruler.replaceChildren(...ticks(top, state.unit).map((inches) => {
      const mark = document.createElement('i');
      mark.style.setProperty('--up', `${-(inches * scale).toFixed(1)}px`);
      const word = document.createElement('span');
      word.textContent = state.unit === 'cm' ? say(inches, 'cm').replace(' cm', '').replace(' ', '') : inches % 12 ? `${inches}″` : `${inches / 12}′`;
      mark.append(word);
      return mark;
    }));
  }

  function tell(): void {
    field.value = say(state.you, state.unit);
    slider.value = String(state.you);
    slider.setAttribute('aria-valuetext', say(state.you, state.unit));
    slider.style.setProperty('--full', `${((state.you - SHORTEST) / (TALLEST - SHORTEST)) * 100}%`);
    result.textContent = verdict(state.you, state.unit);
    const friend = state.friends.find((each) => keyOf(each) === latest);
    extra.textContent = told || (friend
      ? friend.tall <= TOM ? `${friend.name} comes up to ${reaches(friend.tall)}.` : `${friend.name} is taller than ${state.you > friend.tall ? 'me, but not you' : 'both of us'}.`
      : versus(latest, state.you, state.unit));
    extra.hidden = !extra.textContent;
    toys.forEach((toy) => toy.setAttribute('aria-pressed', String(state.things.includes(toy.dataset.thing!))));
    root.querySelectorAll<HTMLElement>('[data-unit]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.unit === state.unit)));
    root.querySelectorAll<HTMLElement>('[data-inches]').forEach((each) => {
      each.textContent = `${each.dataset.note ? `${each.dataset.note} ` : ''}${say(Number(each.dataset.inches), state.unit)}`;
    });
    // Sliding through thirty heights should be read out once.
    clearTimeout(speaking);
    speaking = window.setTimeout(() => { spoken.textContent = `${result.textContent} ${extra.textContent}`; }, 700);
  }

  function change(): void {
    state.things = queue.filter((each): each is string => typeof each === 'string');
    state.friends = queue.filter((each): each is Friend => typeof each !== 'string');
    tell();
    draw();
  }

  function add(newcomer: string | Friend): void {
    told = '';
    queue.push(newcomer);
    if (queue.length > MOST) queue.shift();
    latest = typeof newcomer === 'string' ? newcomer : keyOf(newcomer);
    playClick();
    change();
    comeAndSee();
  }

  function comeAndSee(): void {
    const box = lineup.getBoundingClientRect();
    // Below the painting on a phone, the newcomer would arrive unseen.
    if (box.top < -60 || box.bottom < innerHeight * 0.35) root.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' });
  }

  function sendHome(key: string): void {
    told = '';
    queue = queue.filter((each) => (typeof each === 'string' ? each : keyOf(each)) !== key);
    if (latest === key) latest = newest();
    playClick();
    change();
  }

  function sayHi(): void {
    const tom = nodes.get('tom')!;
    const lines = TOM_SAYS(state.you, queue);
    says.textContent = lines[saying++ % lines.length];
    says.hidden = false;
    says.style.animation = 'none';
    void says.offsetWidth;
    says.style.animation = '';
    tom.classList.add('is-waving');
    clearTimeout(hush);
    hush = window.setTimeout(() => { says.hidden = true; tom.classList.remove('is-waving'); }, 4200);
  }

  function setYou(inches: number): void {
    state.you = Math.min(TALLEST, Math.max(SHORTEST, inches));
    oops.hidden = true;
    field.removeAttribute('aria-invalid');
    change();
  }

  /** Takes whatever was typed, or says why it can't. */
  function take(input: HTMLInputElement, note: HTMLElement, low: number, high: number): number | null {
    const inches = read(input.value, state.unit);
    const good = inches !== null && inches >= low && inches <= high;
    note.hidden = good;
    if (good) { input.removeAttribute('aria-invalid'); return inches; }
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
  root.querySelectorAll<HTMLElement>('[data-step]').forEach((button) => on(button, 'click', () => {
    const way = Number(button.dataset.step);
    playClick();
    setYou(state.unit === 'cm' ? (Math.round(state.you * CM) + way) / CM : Math.round(state.you) + way);
  }));
  root.querySelectorAll<HTMLElement>('[data-unit]').forEach((button) => on(button, 'click', () => {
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
    queue = [...scene.things];
    told = scene.says;
    latest = newest();
    playClick();
    change();
    comeAndSee();
  }));

  const form = find<HTMLFormElement>('friend');
  on(form, 'submit', (event) => {
    event.preventDefault();
    const name = form.elements.namedItem('name') as HTMLInputElement;
    const tall = form.elements.namedItem('tall') as HTMLInputElement;
    const inches = take(tall, find('friend-oops'), 1, 5000);
    if (inches === null) { tall.focus(); return; }
    add({ name: name.value.trim() || 'Somebody', tall: inches });
    form.reset();
  });

  const share = find<HTMLButtonElement>('share');
  let settle = 0;
  on(share, 'click', async () => {
    const url = `${location.origin}${location.pathname}${toHash(state)}`;
    let word = 'Copied';
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: 'How tall?', url }); return; }
      await navigator.clipboard.writeText(url);
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
      // No clipboard here, so the address bar holds the link instead.
      history.replaceState(history.state, '', url);
      word = 'It’s in the address bar';
    }
    share.textContent = word;
    clearTimeout(settle);
    settle = window.setTimeout(() => { share.textContent = 'Copy a link to this'; }, 2600);
  });

  on(window, 'hashchange', () => {
    const next = fromHash(location.hash, MOST);
    if (next.you === undefined && !next.things) return;
    Object.assign(state, next);
    queue = [...state.things, ...state.friends];
    told = '';
    latest = newest();
    change();
  });

  const watch = new ResizeObserver(() => {
    // Following the window, not a tap: no sliding about.
    lineup.classList.add('is-still');
    draw();
    requestAnimationFrame(() => requestAnimationFrame(() => lineup.classList.remove('is-still')));
  });
  watch.observe(lineup);
  signal.addEventListener('abort', () => { watch.disconnect(); clearTimeout(hush); clearTimeout(speaking); clearTimeout(settle); });
  lineup.classList.add('is-live');
  change();
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Feet and inches for the few places that measure people in them. */
const usesFeet = () => /-(US|GB|CA|IE|IN|LR|MM)\b/i.test(navigator.language) || navigator.language === 'en';
