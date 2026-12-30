/** The archive's front desk: one search over the old posts and tweets, and the pile of notebooks. */
import { MONTHS } from './calendar';
import { appendYearGroups, foundCard, yearGroups } from './slips';
import { loadEverything, searchableText, type Tweet } from './tweets';

interface Post { slug: string; title: string; date: string; text: string }

const PAGE = 40;
const MOST_POSTS = 9;

let posts: Promise<Post[]> | undefined;
const loadPosts = () => (posts ??= fetch('/archive/blog-index.json')
  .then((res) => { if (!res.ok) throw new Error(String(res.status)); return res.json() as Promise<Post[]>; })
  .catch((error) => { posts = undefined; throw error; }));

/** "2015-01-31" as "January 31, 2015". */
const longDate = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
};

/** The words around the first match, with every match marked. */
function excerpt(text: string, words: string, size = 170): DocumentFragment {
  const at = Math.max(0, text.toLowerCase().indexOf(words) - 40);
  const part = `${at > 0 ? '…' : ''}${text.slice(at, at + size)}${at + size < text.length ? '…' : ''}`;
  const out = document.createDocumentFragment();
  const low = part.toLowerCase();
  let from = 0;
  for (let i = low.indexOf(words); i >= 0; i = low.indexOf(words, from)) {
    const mark = document.createElement('mark');
    mark.textContent = part.slice(i, i + words.length);
    out.append(part.slice(from, i), mark);
    from = i + words.length;
  }
  out.append(part.slice(from));
  return out;
}

function mountSearch(root: HTMLElement, signal: AbortSignal) {
  const field = root.querySelector<HTMLInputElement>('[data-vault-search]')!;
  const status = root.querySelector<HTMLElement>('[data-vault-status]')!;
  const list = root.querySelector<HTMLOListElement>('[data-vault-results]')!;
  const table = root.querySelector<HTMLElement>('[data-vault-table]')!;
  const pages = root.querySelector<HTMLUListElement>('[data-vault-posts]')!;
  const more = root.querySelector<HTMLButtonElement>('[data-vault-more]')!;
  let wait = 0;
  let asked = 0;
  let sought = '';
  let tweets: Tweet[] = [];
  let shown = 0;

  /** A blog post is a page torn from its notebook. */
  const page = (post: Post) => {
    const li = document.createElement('li');
    li.className = 'on-table';
    const paper = document.createElement('div');
    paper.className = 'ruled torn';
    const a = document.createElement('a');
    a.href = `/archive/blog/${encodeURIComponent(post.slug)}`;
    a.textContent = post.title;
    const small = document.createElement('small');
    small.textContent = `Blog post, ${longDate(String(post.date))}`;
    const p = document.createElement('p');
    p.append(excerpt(post.text, sought));
    paper.append(a, small, p);
    li.append(paper);
    return li;
  };

  function deal(next: number) {
    const prevShown = shown;
    shown = Math.min(tweets.length, next);
    const groups = yearGroups(tweets.slice(prevShown, shown), (t) => foundCard(t, sought, '/archive/tweets'));
    if (prevShown === 0) list.replaceChildren(...groups);
    else appendYearGroups(list, groups);
    const left = tweets.length - shown;
    more.hidden = left === 0;
    more.textContent = `Show ${Math.min(PAGE, left)} more`;
  }

  const clear = () => {
    table.hidden = true;
    pages.replaceChildren();
    list.replaceChildren();
    shown = 0;
  };

  async function look(words: string) {
    const mine = ++asked;
    if (words.length < 2) { status.textContent = ''; clear(); return; }
    status.textContent = 'Digging through the boxes…';
    let found: [Post[], Tweet[]];
    try {
      const [blog, all] = await Promise.all([loadPosts(), loadEverything()]);
      found = [
        blog.filter((b) => `${b.title}\n${b.text}`.toLowerCase().includes(words)),
        all.filter((t) => searchableText(t).includes(words)).sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0)),
      ];
    } catch {
      if (mine === asked) status.textContent = 'Could not open the archive. Try again in a minute.';
      return;
    }
    if (mine !== asked || signal.aborted) return;
    const [blog, hits] = found;
    sought = words;
    tweets = hits;
    shown = 0;
    if (!blog.length && !hits.length) { status.textContent = 'Nothing in the boxes says that.'; clear(); return; }
    status.textContent = `${blog.length} blog post${blog.length === 1 ? '' : 's'} and ${hits.length.toLocaleString('en-US')} tweet${hits.length === 1 ? '' : 's'}${blog.length > MOST_POSTS ? `. Here are the first ${MOST_POSTS} posts.` : ''}`;
    pages.replaceChildren(...blog.slice(0, MOST_POSTS).map(page));
    table.hidden = false;
    deal(PAGE);
  }

  more.addEventListener('click', () => {
    const from = shown;
    deal(shown + PAGE);
    list.querySelectorAll<HTMLAnchorElement>('.tweet > a')[from]?.focus({ preventScroll: true });
  }, { signal });

  field.addEventListener('input', () => {
    clearTimeout(wait);
    wait = window.setTimeout(() => void look(field.value.trim().toLowerCase()), 250);
  }, { signal });
  signal.addEventListener('abort', () => { clearTimeout(wait); asked += 1; });
  if (field.value) void look(field.value.trim().toLowerCase());
}

function mountPile(root: HTMLElement, signal: AbortSignal) {
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[data-pile-year]')];
  const books = [...root.querySelectorAll<HTMLElement>('[data-book-year]')];
  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      const year = tab.dataset.pileYear!;
      tabs.forEach((t) => t.setAttribute('aria-pressed', String(t === tab)));
      books.forEach((b) => { b.hidden = year !== 'all' && b.dataset.bookYear !== year; });
    }, { signal });
  }
}

export function mountVault(root: HTMLElement, signal: AbortSignal): void {
  mountSearch(root, signal);
  mountPile(root, signal);
}
