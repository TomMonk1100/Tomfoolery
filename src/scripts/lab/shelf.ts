/** The full list of experiments: one bench at a time, narrowed by the search box. */
export function mountShelf(shelf: HTMLElement, signal: AbortSignal): void {
  const search = shelf.querySelector<HTMLInputElement>('[data-shelf-search]')!;
  const tabs = [...shelf.querySelectorAll<HTMLButtonElement>('[data-shelf-wing]')];
  const benches = [...shelf.querySelectorAll<HTMLElement>('[data-shelf-bench]')];
  const status = shelf.querySelector<HTMLElement>('[data-shelf-status]')!;
  const none = shelf.querySelector<HTMLElement>('[data-shelf-none]')!;
  let wing = 'all';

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
  };

  search.addEventListener('input', apply, { signal });
  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      wing = tab.dataset.shelfWing!;
      tabs.forEach((t) => t.setAttribute('aria-pressed', String(t === tab)));
      apply();
    }, { signal });
  }
  if (search.value) apply();
}
