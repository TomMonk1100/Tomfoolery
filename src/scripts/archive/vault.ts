/** The archive's front desk: one search over the old posts and tweets, and the pile of notebooks. */
import { MONTHS } from './calendar';
import { loadEverything, type Tweet } from './tweets';

interface Post { slug: string; title: string; date: string; text: string }

const MOST_POSTS = 10;
const MOST_TWEETS = 40;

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
  const list = root.querySelector<HTMLUListElement>('[data-vault-results]')!;
  let wait = 0;
  let asked = 0;

  const row = (kind: string, title: string, href: string, date: string, text: DocumentFragment) => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = href;
    a.textContent = title;
    const span = document.createElement('span');
    span.textContent = [kind, date].filter(Boolean).join(', ');
    const p = document.createElement('p');
    p.append(text);
    li.append(a, span, p);
    return li;
  };

  async function look(words: string) {
    const mine = ++asked;
    list.replaceChildren();
    if (words.length < 2) { status.textContent = ''; return; }
    status.textContent = 'Digging through the boxes…';
    let found: [Post[], Tweet[]];
    try {
      const [blog, tweets] = await Promise.all([loadPosts(), loadEverything()]);
      found = [
        blog.filter((b) => `${b.title}\n${b.text}`.toLowerCase().includes(words)),
        tweets.filter((t) => t.text.toLowerCase().includes(words)),
      ];
    } catch {
      if (mine === asked) status.textContent = 'Could not open the archive. Try again in a minute.';
      return;
    }
    if (mine !== asked || signal.aborted) return;
    const [blog, tweets] = found;
    const cut = blog.length > MOST_POSTS || tweets.length > MOST_TWEETS;
    status.textContent = `${blog.length} blog post${blog.length === 1 ? '' : 's'} and ${tweets.length.toLocaleString('en-US')} tweet${tweets.length === 1 ? '' : 's'}${cut ? '. Here are the first ones.' : ''}`;
    list.replaceChildren(
      ...blog.slice(0, MOST_POSTS).map((b) => row('Blog post', b.title, `/archive/blog/${encodeURIComponent(b.slug)}`, longDate(String(b.date)), excerpt(b.text, words))),
      ...tweets.slice(0, MOST_TWEETS).map((t) => row('Tweet', longDate(t.ts), `/archive/tweets?date=${t.ts.slice(5, 10)}#t${encodeURIComponent(t.id)}`, '', excerpt(t.text, words))),
    );
  }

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
