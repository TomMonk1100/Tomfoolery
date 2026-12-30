/** Old tweets laid out on a table: one slip each, under the year they came from. */
import { dayKey, dayName } from './calendar';
import { markWords } from './mark';
import { timeOf, writeTweet, yearOf, type Tweet } from './tweets';

const slip = (): HTMLLIElement => {
  const li = document.createElement('li');
  li.className = 'tweet';
  return li;
};

export function card(tweet: Tweet, withDate: boolean): HTMLLIElement {
  const li = slip();
  const p = document.createElement('p');
  writeTweet(p, tweet);
  li.append(p);
  const [, m, d] = tweet.ts.slice(0, 10).split('-').map(Number);
  const when = [withDate && `${dayName({ m, d })}, ${yearOf(tweet)}`, timeOf(tweet)].filter(Boolean).join(', ');
  if (when) {
    const time = document.createElement('time');
    time.dateTime = tweet.ts.replace(' ', 'T');
    time.textContent = when;
    li.append(time);
  }
  return li;
}

/** A search result: the words marked, and the date leads back to that day. */
export function foundCard(tweet: Tweet, words: string, base = ''): HTMLLIElement {
  const li = card(tweet, true);
  markWords(li.querySelector('p')!, words);
  const [, m, d] = tweet.ts.slice(0, 10).split('-').map(Number);
  const a = document.createElement('a');
  a.href = `${base}?date=${dayKey({ m, d })}#t${encodeURIComponent(tweet.id)}`;
  const time = li.querySelector('time')!;
  time.replaceWith(a);
  a.append(time);
  return li;
}

/** One painted year and its slips, in the order the tweets are given. */
export function yearGroups(tweets: Tweet[], make: (t: Tweet) => HTMLLIElement): HTMLLIElement[] {
  const byYear = new Map<number, Tweet[]>();
  for (const t of tweets) {
    const year = yearOf(t);
    const list = byYear.get(year);
    if (list) list.push(t);
    else byYear.set(year, [t]);
  }
  let n = 0;
  return [...byYear.entries()].map(([year, group]) => {
    const li = document.createElement('li');
    li.className = 'year';
    const h = document.createElement('h3');
    h.textContent = String(year);
    const ol = document.createElement('ol');
    ol.append(...group.map((t) => {
      const one = make(t);
      // Dealt one after another, but never slowly.
      one.style.setProperty('--n', String(Math.min(n++, 14)));
      return one;
    }));
    li.append(h, ol);
    return li;
  });
}

/** Appends year groups, merging the first group into the last existing year when they match. */
export function appendYearGroups(target: HTMLElement, groups: HTMLLIElement[]): void {
  if (!groups.length) return;
  const last = target.lastElementChild;
  const lastYear = last?.querySelector('h3')?.textContent;
  const firstYear = groups[0].querySelector('h3')?.textContent;
  if (last && lastYear && lastYear === firstYear) {
    last.querySelector('ol')!.append(...groups.shift()!.querySelector('ol')!.children);
  }
  target.append(...groups);
}
