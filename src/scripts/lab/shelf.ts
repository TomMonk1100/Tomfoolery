/** Pins a bench's pieces in even, centred rows, so none is left on its own. */
function balance(rack: HTMLElement): { cols: number; items: HTMLElement[]; last: number } | undefined {
  const items = [...rack.children].filter((el): el is HTMLElement => el.tagName === 'LI' && !(el as HTMLElement).hidden);
  rack.style.gridTemplateColumns = '';
  for (const item of rack.querySelectorAll<HTMLElement>(':scope > li')) item.style.gridColumn = '';
  /* On a phone the bench is one row you slide along. */
  if (getComputedStyle(rack).display !== 'grid' || !rack.clientWidth) return;
  const cols = getComputedStyle(rack).gridTemplateColumns.split(' ').length;
  const n = items.length;
  if (n <= cols || n % cols === 0) return { cols, items, last: n % cols || Math.min(n, cols) };
  const rows = Math.ceil(n / cols);
  const each = Math.floor(n / rows);
  const extra = n % rows;
  /* Twice the tracks, two to a piece, so a short row can start half a place in. */
  rack.style.gridTemplateColumns = `repeat(${cols * 2}, minmax(0, 1fr))`;
  let i = 0;
  let last = each;
  for (let row = 0; row < rows; row++) {
    last = each + (row < extra ? 1 : 0);
    for (let k = 0; k < last; k++) items[i++].style.gridColumn = k ? 'span 2' : `${cols - last + 1} / span 2`;
  }
  return { cols, items, last };
}

/** The full list of experiments: one bench at a time, narrowed by the search box. */
export function mountShelf(shelf: HTMLElement, signal: AbortSignal): void {
  const search = shelf.querySelector<HTMLInputElement>('[data-shelf-search]')!;
  const tabs = [...shelf.querySelectorAll<HTMLButtonElement>('[data-shelf-wing]')];
  const benches = [...shelf.querySelectorAll<HTMLElement>('[data-shelf-bench]')];
  const status = shelf.querySelector<HTMLElement>('[data-shelf-status]')!;
  const none = shelf.querySelector<HTMLElement>('[data-shelf-none]')!;
  let wing = 'all';
  const friend = shelf.querySelector<HTMLElement>('[data-shelf-friend]');

  /* Even out the rows, then let Pip stand in the first good gap on a shelf. */
  const arrange = () => {
    let placed = false;
    if (friend) friend.hidden = true;
    for (const rack of shelf.querySelectorAll<HTMLElement>('.rack')) {
      if (rack.closest('[hidden]')) continue;
      const laid = balance(rack);
      if (placed || !friend || !laid || !rack.classList.contains('rack--shelf')) continue;
      const end = laid.items[laid.items.length - 1];
      const screen = end?.querySelector<HTMLElement>('.piece__screen');
      if (!screen) continue;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const space = rack.clientWidth - end.offsetLeft - end.offsetWidth;
      if (space < 8 * rem) continue;
      rack.append(friend);
      friend.hidden = false;
      friend.style.left = `${end.offsetLeft + end.offsetWidth + (space - friend.offsetWidth) / 2}px`;
      const plank = screen.getBoundingClientRect().bottom - rack.getBoundingClientRect().top - rack.clientTop;
      friend.style.top = `${plank - friend.offsetHeight * 0.955}px`;
      placed = true;
    }
  };

  const apply = () => {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean)
      // "birds" should find "bird" too.
      .map((w) => (w.length > 3 ? w.replace(/s$/, '') : w));
    let shown = 0;
    for (const bench of benches) {
      const inBench = wing === 'all' || bench.dataset.shelfBench === wing;
      let here = 0;
      for (const card of bench.querySelectorAll<HTMLElement>('[data-shelf-text]')) {
        const ok = inBench && words.every((w) => card.dataset.shelfText!.includes(w));
        card.hidden = !ok;
        if (ok) here += 1;
      }
      bench.hidden = here === 0;
      shown += here;
    }
    none.hidden = shown > 0;
    shelf.classList.toggle('is-narrowed', words.length > 0 || wing !== 'all');
    for (const row of shelf.querySelectorAll('ul')) row.scrollLeft = 0;
    status.textContent = `${shown} experiments shown`;
    arrange();
  };

  search.addEventListener('input', apply, { signal });
  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      wing = tab.dataset.shelfWing!;
      tabs.forEach((t) => t.setAttribute('aria-pressed', String(t === tab)));
      apply();
    }, { signal });
  }
  let width = 0;
  const watcher = new ResizeObserver(() => {
    if (shelf.clientWidth === width) return;
    width = shelf.clientWidth;
    arrange();
  });
  watcher.observe(shelf);
  signal.addEventListener('abort', () => watcher.disconnect());
  if (search.value) apply();
}
