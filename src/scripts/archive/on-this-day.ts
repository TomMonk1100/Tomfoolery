/** The tweets page: the sky, the road through the year, the day's tweets and the search. */
import { playDialTick } from '../foley';
import { dayAt, dayKey, dayName, dayNumber, parseDay, sameDay, today, type Day } from './calendar';
import { mountSkyToys } from './sky-toys';
import { mountTweetSky } from './tweet-sky';
import { appendYearGroups, card, foundCard, yearGroups } from './slips';
import { loadEverything, loadMonth, on, searchableText, timeOf, writeTweet, yearOf, type Tweet } from './tweets';

const PAGE = 60;
const count = (n: number, one = 'tweet') => `${n.toLocaleString('en-US')} ${one}${n === 1 ? '' : 's'}`;

export function mountOnThisDay(root: HTMLElement, signal: AbortSignal): void {
  const find = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-${name}]`)!;
  const label = find('day-label');
  const tally = find('day-count');
  const list = find<HTMLOListElement>('day-list');
  const wheel = find<HTMLInputElement>('day-wheel');
  const back = find<HTMLButtonElement>('day-today');
  const bubble = find('bubble');
  const search = find<HTMLInputElement>('tweet-search');
  const status = find('search-status');
  const results = find<HTMLOListElement>('search-results');
  const more = find<HTMLButtonElement>('search-more');

  let day: Day = today();
  let turn = 0;
  let query = 0;
  let wait = 0;
  let typing = 0;

  /** Everything that follows the day at once, before any tweets have loaded. */
  function point(next: Day) {
    day = next;
    label.textContent = dayName(day);
    const home = sameDay(day, today());
    // "Today" puts itself away, so the keyboard moves to the arrow beside it.
    if (home && document.activeElement === back) find('day-next').focus({ preventScroll: true });
    back.hidden = home;
    const n = dayNumber(day);
    if (Number(wheel.value) !== n) wheel.value = String(n);
    wheel.setAttribute('aria-valuetext', dayName(day));
    root.style.setProperty('--along', String((n - 1) / 365));
  }

  async function open(next: Day, anchor = '', follow = false) {
    point(next);
    sky.show(day);
    const mine = ++turn;
    const url = new URL(location.href);
    url.searchParams.set('date', dayKey(day));
    url.hash = anchor;
    history.replaceState(history.state, '', url);

    list.setAttribute('aria-busy', 'true');
    let tweets: Tweet[];
    try {
      tweets = on(await loadMonth(day.m), day);
    } catch {
      if (mine !== turn) return;
      tally.textContent = 'Could not load these. Try another day.';
      list.replaceChildren();
      list.removeAttribute('aria-busy');
      return;
    }
    if (mine !== turn || signal.aborted) return;

    const years = [...new Set(tweets.map(yearOf))].sort((a, b) => b - a);
    tally.textContent = tweets.length
      ? `${count(tweets.length)} over ${count(years.length, 'year')}`
      : 'Past Tom was quiet. Try another day.';
    list.replaceChildren(...yearGroups([...tweets].sort((a, b) => yearOf(b) - yearOf(a)), (t) => {
      const one = card(t, false);
      one.id = `t${t.id}`;
      return one;
    }));
    for (const year of list.querySelectorAll<HTMLElement>('.year')) fold(year);
    list.removeAttribute('aria-busy');

    const target = anchor && document.getElementById(anchor);
    if (target) {
      const more = target.closest('.year')?.querySelector<HTMLButtonElement>('.year__more[aria-expanded="false"]');
      more?.click();
      target.classList.add('is-found');
      target.scrollIntoView({ block: 'center' });
      // Opened from the keyboard: carry on from the slip that was found.
      if (follow) {
        target.tabIndex = -1;
        target.focus({ preventScroll: true });
      }
    }
  }

  /** Phones only (the stylesheet decides): a long year shows three, then a button. */
  function fold(year: HTMLElement) {
    const all = year.querySelectorAll('.tweet').length;
    if (all <= 4) return;
    const name = year.querySelector('h3')!.textContent;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn--white year__more';
    const say = () => {
      const folded = year.classList.contains('is-folded');
      button.textContent = folded ? `Show all ${all} from ${name}` : `Fold ${name} back up`;
      button.setAttribute('aria-expanded', String(!folded));
    };
    year.classList.add('is-folded');
    say();
    button.addEventListener('click', () => {
      if (year.classList.toggle('is-folded')) year.scrollIntoView({ block: 'start' });
      say();
    }, { signal });
    year.append(button);
  }

  let toys: ReturnType<typeof mountSkyToys> | undefined;
  const sky = mountTweetSky(root, {
    caught: (star) => toys?.caught(star),
    ready: () => toys?.ready(),
    day(next, settled) {
      if (!sameDay(next, day)) playDialTick(settled ? 1 : 1.6);
      if (settled) void open(next);
      else point(next);
    },
    async look(star) {
      if (!star) { bubble.hidden = true; return; }
      const { x, y } = star;
      const words = bubble.querySelector('p')!;
      const when = bubble.querySelector('span')!;
      words.textContent = '';
      when.textContent = `${dayName(star.day)}, ${star.year}`;
      bubble.hidden = false;
      bubble.classList.toggle('is-drag', star.finger !== undefined);
      const put = () => {
        const w = bubble.offsetWidth, room = bubble.parentElement!.clientWidth;
        const left = Math.min(room - w - 10, Math.max(10, x - w / 2));
        // Over a finger the slip stands clear above the hand, not above the star.
        const over = star.finger === undefined ? y - 24 : Math.min(y - 24, star.finger - 56);
        const below = over - bubble.offsetHeight < 76;
        bubble.classList.toggle('is-below', below);
        bubble.style.left = `${left}px`;
        bubble.style.top = `${below ? Math.max(y, star.finger ?? y) + 34 : over - bubble.offsetHeight}px`;
        bubble.style.setProperty('--tail', `${Math.min(w - 22, Math.max(22, x - left))}px`);
      };
      put();
      const asked = `${star.year}/${dayKey(star.day)}/${star.nth}`;
      bubble.dataset.star = asked;
      const tweet = on(await loadMonth(star.day.m).catch(() => []), star.day).filter((t) => yearOf(t) === star.year)[star.nth];
      if (bubble.dataset.star !== asked || bubble.hidden || !tweet) return;
      writeTweet(words, tweet);
      when.textContent = [`${dayName(star.day)}, ${star.year}`, timeOf(tweet)].filter(Boolean).join(', ');
      put();
    },
  }, signal);

  toys = mountSkyToys(root, sky, (next, id) => { void open(next, id); }, signal);

  const step = (by: number) => { playDialTick(1); void open(dayAt(dayNumber(day) + by)); };
  find('day-prev').addEventListener('click', () => step(-1), { signal });
  find('day-next').addEventListener('click', () => step(1), { signal });
  back.addEventListener('click', () => void open(today()), { signal });

  let last = Number(wheel.value);
  wheel.addEventListener('input', () => {
    const n = Number(wheel.value);
    root.style.setProperty('--facing', n < last ? '-1' : '1');
    playDialTick(Math.min(2.5, 0.5 + Math.abs(n - last) / 6));
    last = n;
    point(dayAt(n));
    sky.show(day);
    clearTimeout(wait);
    wait = window.setTimeout(() => void open(day), 140);
  }, { signal });

  search.addEventListener('input', () => {
    clearTimeout(typing);
    typing = window.setTimeout(() => void look(search.value.trim().toLowerCase()), 250);
  }, { signal });

  /** A found tweet opens its day up above without leaving the page. */
  function found(tweet: Tweet): HTMLLIElement {
    const li = foundCard(tweet, sought);
    const [, m, d] = tweet.ts.slice(0, 10).split('-').map(Number);
    li.querySelector('a[href^="?"]')!.addEventListener('click', (event) => {
      const e = event as MouseEvent;
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      void open({ m, d }, `t${tweet.id}`, e.detail === 0);
    }, { signal });
    return li;
  }

  let hits: Tweet[] = [];
  let shown = 0;
  let sought = '';

  function deal(next: number) {
    const prevShown = shown;
    shown = Math.min(hits.length, next);
    const groups = yearGroups(hits.slice(prevShown, shown), found);
    if (prevShown === 0) results.replaceChildren(...groups);
    else appendYearGroups(results, groups);
    const left = hits.length - shown;
    more.hidden = left === 0;
    more.textContent = `Show ${Math.min(PAGE, left)} more`;
    status.textContent = `${count(hits.length)}${left ? `. Showing the first ${shown}.` : ''}`;
  }

  async function look(words: string) {
    const mine = ++query;
    results.replaceChildren();
    shown = 0;
    more.hidden = true;
    if (words.length < 2) { status.textContent = ''; return; }
    status.textContent = 'Reading all ten years…';
    let found: Tweet[];
    try {
      found = (await loadEverything())
        .filter((t) => searchableText(t).includes(words))
        .sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));
    } catch {
      if (mine === query) status.textContent = 'Could not load the tweets. Try again in a minute.';
      return;
    }
    if (mine !== query || signal.aborted) return;
    hits = found;
    sought = words;
    shown = 0;
    deal(PAGE);
  }

  more.addEventListener('click', () => {
    const from = shown;
    deal(shown + PAGE);
    // The keyboard carries on from the first new slip.
    results.querySelectorAll<HTMLAnchorElement>('.tweet > a')[from]?.focus({ preventScroll: true });
  }, { signal });

  signal.addEventListener('abort', () => { clearTimeout(wait); clearTimeout(typing); turn += 1; query += 1; });
  void open(parseDay(new URLSearchParams(location.search).get('date')) ?? today(), location.hash.slice(1));
}
