/** Playing with the sky: light up a year, play through it, or catch a falling one. */
import { playClick, playDialTick, playStamp } from '../foley';
import { dayName, type Day } from './calendar';
import type { PickedStar, TweetSky } from './tweet-sky';
import { loadMonth, on, writeTweet, yearOf, type Tweet } from './tweets';

/** A year takes this long to play, so each month has about two seconds. */
const PLAY_MS = 26_000;

/** The archive keeps replies and retweets out. A few old hand-typed ones slipped
    into the files, so the sky never offers one up on its own. */
export const fitToShow = (t: Tweet | undefined): t is Tweet => !!t && !/^(RT\b|@)/.test(t.text);

export function mountSkyToys(root: HTMLElement, sky: TweetSky, openDay: (day: Day, anchor: string) => void, signal: AbortSignal) {
  const get = <T extends HTMLElement>(q: string) => root.querySelector<T>(q)!;
  const strip = get('[data-years]');
  const play = get<HTMLButtonElement>('[data-play]');
  const catcher = get<HTMLButtonElement>('[data-catch]');
  const slip = get('[data-slip]');
  const when = get('[data-slip-when]');
  const words = get('[data-slip-words]');
  const years = [...strip.querySelectorAll<HTMLButtonElement>('[data-year]')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let lit: number | null = null;
  let raf = 0;
  let asked = 0;
  let held: { day: Day; id: string } | null = null;

  async function read(star: PickedStar): Promise<Tweet | undefined> {
    const month = await loadMonth(star.day.m).catch(() => []);
    return on(month, star.day).filter((t) => yearOf(t) === star.year)[star.nth];
  }

  function hold(star: PickedStar, tweet: Tweet) {
    held = { day: star.day, id: `t${tweet.id}` };
    when.textContent = `${dayName(star.day)}, ${star.year}`;
    words.textContent = '';
    writeTweet(words, tweet);
    slip.hidden = false;
    slip.style.animation = 'none';
    void slip.offsetWidth;
    slip.style.animation = '';
  }
  const away = () => { asked += 1; slip.hidden = true; };

  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
    play.textContent = lit === null ? 'Play' : `Play ${lit}`;
  }

  function light(year: number | null) {
    lit = year;
    stop();
    away();
    sky.year(year);
    play.hidden = year === null || calm.matches;
    for (const b of years) b.setAttribute('aria-pressed', String(Number(b.dataset.year) === year));
    if (year !== null) play.textContent = `Play ${year}`;
  }

  /** January to December: the constellation draws itself and one tweet a month comes up. */
  function run(year: number) {
    let began = 0;
    let month = 0;
    play.textContent = 'Stop';
    const step = (now: number) => {
      if (signal.aborted) return;
      began ||= now;
      const n = Math.min(366, Math.ceil(((now - began) / PLAY_MS) * 366));
      sky.year(year, n);
      const m = Math.min(12, Math.floor(((n - 1) / 366) * 12) + 1);
      if (m !== month) {
        month = m;
        const mine = ++asked;
        void (async () => {
          for (let skip = 0; skip < 4; skip += 1) {
            const star = sky.pick(year, m, skip);
            if (!star) return;
            const tweet = await read(star);
            if (mine !== asked) return;
            if (fitToShow(tweet)) { playDialTick(1.2); hold(star, tweet); return; }
          }
        })();
      }
      if (n < 366) raf = requestAnimationFrame(step);
      else stop();
    };
    sky.year(year, 0);
    raf = requestAnimationFrame(step);
  }

  async function show(star: PickedStar, tries = 0) {
    const mine = ++asked;
    const tweet = await read(star);
    if (mine !== asked) return;
    if (fitToShow(tweet)) { playStamp(); hold(star, tweet); return; }
    const other = sky.any();
    if (other && tries < 5) void show(other, tries + 1);
  }

  for (const b of years) {
    b.addEventListener('click', () => {
      playClick();
      const year = Number(b.dataset.year);
      light(lit === year ? null : year);
    }, { signal });
  }
  play.addEventListener('click', () => {
    playClick();
    if (raf) { stop(); sky.year(lit); away(); }
    else if (lit !== null) run(lit);
  }, { signal });
  catcher.addEventListener('click', () => {
    if (sky.catch()) return;
    light(null);
    playClick();
    if (!calm.matches) catcher.textContent = 'Now catch it!';
    // The sky may have scrolled up under the thumb.
    const air = get('[data-tweet-sky]').getBoundingClientRect();
    if (air.top < -innerHeight * 0.2) window.scrollBy({ top: air.top, behavior: calm.matches ? 'instant' : 'smooth' });
    sky.fall();
  }, { signal });
  const dismiss = () => {
    const wasRunning = raf !== 0;
    const focusInside = slip.contains(document.activeElement);
    stop();
    if (wasRunning) sky.year(lit);
    away();
    if (focusInside) (lit !== null ? play : catcher).focus({ preventScroll: true });
  };
  get('[data-slip-close]').addEventListener('click', dismiss, { signal });
  get('[data-slip-open]').addEventListener('click', () => {
    if (!held) return;
    stop();
    slip.hidden = true;
    openDay(held.day, held.id);
  }, { signal });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !slip.hidden) dismiss(); }, { signal });
  signal.addEventListener('abort', () => { cancelAnimationFrame(raf); asked += 1; });

  return {
    ready() {
      strip.hidden = false;
      strip.removeAttribute('data-pending');
      catcher.hidden = false;
      catcher.removeAttribute('data-pending');
      // Past the empty first years, to where the talking was.
      strip.scrollLeft = 0;
    },
    caught(star: PickedStar | null) {
      catcher.textContent = star ? 'Catch another' : 'It got away. Again?';
      if (star) void show(star);
    },
  };
}
