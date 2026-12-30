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
  /* One too many for a row: squeeze it in if the pictures stay readable. */
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const gap = parseFloat(getComputedStyle(rack).columnGap) || 0;
  if (n === cols + 1 && (rack.clientWidth - gap * (n - 1)) / n >= 11.5 * rem) {
    rack.style.gridTemplateColumns = `repeat(${n}, minmax(0, 1fr))`;
    return { cols: n, items, last: n };
  }
  const rows = Math.ceil(n / cols);
  const each = Math.floor(n / rows);
  const extra = n % rows;
  /* As many places as the longest row, so it reaches both ends of the bench.
     Twice the tracks, two to a piece, so a short row can start half a place in. */
  const wide = Math.ceil(n / rows);
  rack.style.gridTemplateColumns = `repeat(${wide * 2}, minmax(0, 1fr))`;
  let i = 0;
  let last = each;
  for (let row = 0; row < rows; row++) {
    last = each + (row < extra ? 1 : 0);
    for (let k = 0; k < last; k++) items[i++].style.gridColumn = k ? 'span 2' : `${wide - last + 1} / span 2`;
  }
  return { cols: wide, items, last };
}

/** The full list of experiments: a row to a bench, narrowed by the signs and the search box. */
export function mountShelf(shelf: HTMLElement, signal: AbortSignal): void {
  const search = shelf.querySelector<HTMLInputElement>('[data-shelf-search]')!;
  const tabs = [...shelf.querySelectorAll<HTMLButtonElement>('[data-shelf-wing]')];
  const benches = [...shelf.querySelectorAll<HTMLElement>('[data-shelf-bench]')];
  const status = shelf.querySelector<HTMLElement>('[data-shelf-status]')!;
  const none = shelf.querySelector<HTMLElement>('[data-shelf-none]')!;
  let wing = 'all';
  let mood = '';
  const moods = [...document.querySelectorAll<HTMLButtonElement>('[data-mood]')];
  const note = shelf.querySelector<HTMLElement>('[data-shelf-mood-note]')!;
  const friend = shelf.querySelector<HTMLElement>('[data-shelf-friend]');

  /* Even out the rows, then let Pip stand in a gap on a shelf, or failing
     that, sit up on top of the last machine of the first one. */
  const arrange = () => {
    if (friend) friend.hidden = true;
    let gap: HTMLElement | undefined;
    let perch: HTMLElement | undefined;
    for (const rack of shelf.querySelectorAll<HTMLElement>('.rack')) {
      if (rack.closest('[hidden]')) continue;
      const laid = balance(rack);
      /* A row short enough to fit leaves room for Pip at its end. */
      const last = [...rack.children].at(-1) as HTMLElement | undefined;
      if (!laid && !gap && last && rack.classList.contains('rack--shelf') && rack.getBoundingClientRect().right - last.getBoundingClientRect().right >= 130) gap = last;
      if (!laid || !rack.classList.contains('rack--shelf')) continue;
      const end = laid.items[laid.items.length - 1];
      if (!end) continue;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      if (!gap && rack.clientWidth - end.offsetLeft - end.offsetWidth >= 8 * rem) gap = end;
      perch ??= laid.items[Math.min(laid.cols, laid.items.length) - 1];
    }
    let by = gap ?? perch;
    if (!by) {
      const visibleItems = [...shelf.querySelectorAll<HTMLElement>('[data-shelf-bench]:not([hidden]) .rack > li:not([hidden])')];
      by = visibleItems[2] ?? visibleItems[0];
    }
    const screen = by?.querySelector<HTMLElement>('.piece__screen');
    const bench = by?.closest<HTMLElement>('[data-shelf-bench]');
    if (!friend || !by || !screen || !bench) return;
    const home = bench.getBoundingClientRect();
    const box = screen.getBoundingClientRect();
    const rack = by.parentElement!.getBoundingClientRect();
    if (!(box.width > 0 && box.height > 0)) return;
    bench.append(friend);
    friend.hidden = false;
    const left = gap ? box.right + (rack.right - box.right - friend.offsetWidth) / 2 : box.right - friend.offsetWidth * 0.9;
    friend.style.left = `${left - home.left}px`;
    friend.style.top = `${(gap ? box.bottom : box.top) - home.top - friend.offsetHeight * 0.955}px`;
  };

  /* A bench is one row you slide along; its sign stands every piece out. The
     arrows are for a mouse, and both only show when there is more to see. */
  const signs = (only?: HTMLElement) => {
    const narrowed = shelf.classList.contains('is-narrowed');
    const list = only ? [only] : benches;
    const metrics = list.map((bench) => {
      const rack = bench.querySelector<HTMLElement>('.rack')!;
      return {
        bench,
        open: bench.classList.contains('is-open'),
        scrollWidth: rack.scrollWidth,
        clientWidth: rack.clientWidth,
        scrollLeft: rack.scrollLeft,
      };
    });
    for (const { bench, open, scrollWidth, clientWidth, scrollLeft } of metrics) {
      const more = !narrowed && !open && scrollWidth > clientWidth + 8;
      bench.querySelector<HTMLElement>('[data-shelf-more]')!.hidden = !(more || (open && !narrowed));
      for (const slide of bench.querySelectorAll<HTMLButtonElement>('[data-shelf-slide]')) {
        slide.hidden = !more;
        slide.disabled = slide.dataset.shelfSlide === '-1' ? scrollLeft < 8 : scrollLeft > scrollWidth - clientWidth - 8;
      }
    }
  };
  for (const bench of benches) {
    const rack = bench.querySelector<HTMLElement>('.rack')!;
    const more = bench.querySelector<HTMLButtonElement>('[data-shelf-more]')!;
    const all = more.textContent!;
    const label = more.getAttribute('aria-label')!;
    more.addEventListener('click', () => {
      const open = bench.classList.toggle('is-open');
      more.textContent = open ? 'Fewer' : all;
      more.setAttribute('aria-label', open ? label.replace(/^Show all \d+/, 'Show fewer') : label);
      more.setAttribute('aria-expanded', String(open));
      rack.scrollLeft = 0;
      arrange();
      signs(bench);
      if (!open) bench.scrollIntoView({ block: 'nearest' });
    }, { signal });
    for (const slide of bench.querySelectorAll<HTMLButtonElement>('[data-shelf-slide]')) {
      slide.addEventListener('click', () => {
        rack.scrollBy({ left: Number(slide.dataset.shelfSlide) * rack.clientWidth * 0.8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
      }, { signal });
    }
    rack.addEventListener('scroll', () => signs(bench), { signal, passive: true });
  }

  const apply = () => {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean)
      // "birds" should find "bird" too.
      .map((w) => (w.length > 3 ? w.replace(/s$/, '') : w));
    let shown = 0;
    for (const bench of benches) {
      const inBench = wing === 'all' || bench.dataset.shelfBench === wing;
      let here = 0;
      for (const card of bench.querySelectorAll<HTMLElement>('[data-shelf-text]')) {
        const ok = inBench && (!mood || card.dataset.shelfMoods!.split(' ').includes(mood)) && words.every((w) => card.dataset.shelfText!.includes(w));
        card.hidden = !ok;
        if (ok) here += 1;
      }
      bench.hidden = here === 0;
      shown += here;
    }
    none.hidden = shown > 0;
    shelf.classList.toggle('is-narrowed', words.length > 0 || wing !== 'all' || mood !== '');
    for (const row of shelf.querySelectorAll('ul')) row.scrollLeft = 0;
    status.textContent = `${shown} experiments shown`;
    for (const sign of moods) sign.setAttribute('aria-pressed', String(sign.dataset.mood === mood));
    const named = moods.find((sign) => sign.dataset.mood === mood);
    note.hidden = !named;
    if (named) note.querySelector('[data-shelf-mood-name]')!.textContent = `${shown} ${named.dataset.moodLabel!.toLowerCase()}.`;
    arrange();
    signs();
  };
  const pickWing = (next: string) => {
    wing = next;
    tabs.forEach((t) => t.setAttribute('aria-pressed', String(!mood && t.dataset.shelfWing === wing)));
  };
  for (const sign of moods) {
    sign.addEventListener('click', () => {
      mood = mood === sign.dataset.mood ? '' : sign.dataset.mood!;
      search.value = '';
      pickWing('all');
      apply();
      if (mood) shelf.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }, { signal });
  }
  note.querySelector('[data-shelf-mood-clear]')!.addEventListener('click', () => {
    mood = '';
    pickWing('all');
    apply();
  }, { signal });

  search.addEventListener('input', () => {
    if (mood) { mood = ''; pickWing('all'); }
    apply();
  }, { signal });
  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      mood = '';
      pickWing(tab.dataset.shelfWing!);
      apply();
    }, { signal });
  }
  let width = 0;
  const watcher = new ResizeObserver(() => {
    if (shelf.clientWidth === width) return;
    width = shelf.clientWidth;
    arrange();
    signs();
  });
  watcher.observe(shelf);
  signal.addEventListener('abort', () => watcher.disconnect());
  if (search.value) apply();
}
