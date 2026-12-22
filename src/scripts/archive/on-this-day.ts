/** The tweets page: the sky, the road through the year, the day's tweets and the search. */
import { playDialTick } from '../foley';
import { dayAt, dayKey, dayName, dayNumber, parseDay, sameDay, today, type Day } from './calendar';
import { mountTweetSky } from './tweet-sky';
import { loadEverything, loadMonth, on, timeOf, writeTweet, yearOf, type Tweet } from './tweets';

const MOST_RESULTS = 100;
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
  const template = root.querySelector<HTMLTemplateElement>('[data-tweet]')!;

  let day: Day = today();
  let turn = 0;
  let query = 0;
  let wait = 0;

  function card(tweet: Tweet, withDate: boolean): HTMLLIElement {
    const li = template.content.firstElementChild!.cloneNode(true) as HTMLLIElement;
    writeTweet(li.querySelector('p')!, tweet);
    const time = li.querySelector('time')!;
    time.dateTime = tweet.ts.replace(' ', 'T');
    const [, m, d] = tweet.ts.slice(0, 10).split('-').map(Number);
    time.textContent = [withDate && `${dayName({ m, d })}, ${yearOf(tweet)}`, timeOf(tweet)].filter(Boolean).join(', ');
    if (!time.textContent) time.remove();
    return li;
  }

  /** Everything that follows the day at once, before any tweets have loaded. */
  function point(next: Day) {
    day = next;
    label.textContent = dayName(day);
    back.hidden = sameDay(day, today());
    const n = dayNumber(day);
    if (Number(wheel.value) !== n) wheel.value = String(n);
    wheel.setAttribute('aria-valuetext', dayName(day));
    root.style.setProperty('--along', String((n - 1) / 365));
  }

  async function open(next: Day, anchor = '') {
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
    list.replaceChildren(...years.map((year) => {
      const li = document.createElement('li');
      li.className = 'year';
      const h = document.createElement('h3');
      h.textContent = String(year);
      const ol = document.createElement('ol');
      ol.append(...tweets.filter((t) => yearOf(t) === year).map((t) => {
        const one = card(t, false);
        one.id = `t${t.id}`;
        return one;
      }));
      li.append(h, ol);
      return li;
    }));
    list.removeAttribute('aria-busy');

    const target = anchor && document.getElementById(anchor);
    if (target) {
      target.classList.add('is-found');
      target.scrollIntoView({ block: 'center' });
    }
  }

  const sky = mountTweetSky(root, {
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
      const put = () => {
        const w = bubble.offsetWidth, room = bubble.parentElement!.clientWidth;
        const left = Math.min(room - w - 10, Math.max(10, x - w / 2));
        const below = y < bubble.offsetHeight + 100;
        bubble.classList.toggle('is-below', below);
        bubble.style.left = `${left}px`;
        bubble.style.top = `${below ? y + 24 : y - bubble.offsetHeight - 24}px`;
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
    clearTimeout(wait);
    wait = window.setTimeout(() => void look(search.value.trim().toLowerCase()), 250);
  }, { signal });

  async function look(words: string) {
    const mine = ++query;
    results.replaceChildren();
    if (words.length < 2) { status.textContent = ''; return; }
    status.textContent = 'Reading all ten years…';
    let hits: Tweet[];
    try {
      hits = (await loadEverything()).filter((t) => t.text.toLowerCase().includes(words)).sort((a, b) => (a.ts < b.ts ? -1 : 1));
    } catch {
      if (mine === query) status.textContent = 'Could not load the tweets. Try again in a minute.';
      return;
    }
    if (mine !== query || signal.aborted) return;
    status.textContent = `${count(hits.length)}${hits.length > MOST_RESULTS ? `. Here are the first ${MOST_RESULTS}.` : ''}`;
    results.replaceChildren(...hits.slice(0, MOST_RESULTS).map((tweet) => {
      const li = card(tweet, true);
      const [, m, d] = tweet.ts.slice(0, 10).split('-').map(Number);
      /* The date is the way back to that day. */
      const time = li.querySelector('time')!;
      const a = document.createElement('a');
      a.href = `?date=${dayKey({ m, d })}#t${tweet.id}`;
      time.replaceWith(a);
      a.append(time);
      a.addEventListener('click', (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        void open({ m, d }, `t${tweet.id}`);
      }, { signal });
      return li;
    }));
  }

  signal.addEventListener('abort', () => { clearTimeout(wait); turn += 1; query += 1; });
  void open(parseDay(new URLSearchParams(location.search).get('date')) ?? today(), location.hash.slice(1));
}
