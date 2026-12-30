/** Reading the old tweets. They are stored one calendar month to a file. */
import type { Day } from './calendar';
import { dayKey } from './calendar';

export interface Tweet {
  id: string;
  /** "2010-12-22 21:14". Before November 2010 Twitter kept no time: "00:00". */
  ts: string;
  text: string;
  urls?: string[];
}

const months = new Map<number, Promise<Tweet[]>>();

export function loadMonth(m: number): Promise<Tweet[]> {
  let month = months.get(m);
  if (!month) {
    month = fetch(`/archive/tweets-m${String(m).padStart(2, '0')}.json`).then((res) => {
      if (!res.ok) throw new Error(`tweets for month ${m}: ${res.status}`);
      return res.json() as Promise<Tweet[]>;
    });
    /* A dropped connection should not stick for the rest of the visit. */
    month.catch(() => months.delete(m));
    months.set(m, month);
  }
  return month;
}

let all: Promise<Tweet[]> | undefined;
const searchText = new WeakMap<Tweet, string>();

export function loadEverything(): Promise<Tweet[]> {
  if (!all) {
    all = Promise.all(Array.from({ length: 12 }, (_, i) => loadMonth(i + 1))).then((lists) => lists.flat());
    all.catch(() => { all = undefined; });
  }
  return all;
}

/** Lowercase, unescaped text cached per tweet for search. */
export function searchableText(t: Tweet): string {
  let text = searchText.get(t);
  if (text === undefined) {
    text = unescapeText(t.text).toLowerCase();
    searchText.set(t, text);
  }
  return text;
}

export const on = (tweets: Tweet[], day: Day): Tweet[] => tweets.filter((t) => t.ts.slice(5, 10) === dayKey(day));

export const yearOf = (t: Tweet): number => Number(t.ts.slice(0, 4));

/** "9:14 PM", or nothing for the years Twitter forgot. */
export function timeOf(t: Tweet): string {
  const [h, min] = t.ts.slice(11, 16).split(':').map(Number);
  if (h === 0 && min === 0) return '';
  return `${h % 12 || 12}:${String(min).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** The words, with Twitter's shortened links swapped for where they really went. */
export function writeTweet(into: HTMLElement, tweet: Tweet): void {
  let n = 0;
  let from = 0;
  for (const match of tweet.text.matchAll(/https?:\/\/t\.co\/\w+/g)) {
    const real = tweet.urls?.[n++];
    const href = real && /^https?:\/\//i.test(real) ? real : match[0];
    const a = document.createElement('a');
    a.href = href;
    a.rel = 'nofollow noopener';
    a.textContent = href.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40);
    into.append(unescapeText(tweet.text.slice(from, match.index)), a);
    from = match.index + match[0].length;
  }
  into.append(unescapeText(tweet.text.slice(from)));
}

/** Twitter's export wrote & < > as entities. */
export const unescapeText = (s: string): string => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
