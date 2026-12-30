/** Deals the in-hand photos a hand at a time. Every print stays in the deck. */
export function mountHand(section: HTMLElement, onOrder: (order: number[]) => void): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  const spread = section.querySelector<HTMLElement>('[data-hand-spread]')!;
  const bar = section.querySelector<HTMLElement>('[data-hand-bar]')!;
  const again = section.querySelector<HTMLElement>('[data-hand-again]')!;
  const count = section.querySelector<HTMLElement>('[data-hand-count]')!;
  const back = section.querySelector<HTMLButtonElement>('[data-hand-back]')!;
  const shuffle = section.querySelector<HTMLButtonElement>('[data-hand-shuffle]')!;
  const allButton = section.querySelector<HTMLButtonElement>('[data-hand-all]')!;
  const more = Array.from(section.querySelectorAll<HTMLButtonElement>('[data-hand-more]'));
  const wide = matchMedia('(min-width: 900px)');
  const middle = matchMedia('(min-width: 640px)');
  const deck = Array.from(spread.children) as HTMLLIElement[];
  const index = (item: HTMLElement) => Number(item.querySelector<HTMLElement>('[data-hand-open]')!.dataset.handOpen);

  let start = 0;
  let all = false;
  const size = () => (wide.matches ? 12 : middle.matches ? 9 : 6);

  const deal = (animate: boolean) => {
    const hand = size();
    deck.forEach((item, at) => {
      const shown = all || (at >= start && at < start + hand);
      item.hidden = !shown;
      item.classList.remove('is-dealt');
      if (shown) item.style.setProperty('--n', String(Math.max(0, at - start)));
    });
    if (animate && !all) {
      void spread.offsetWidth;
      deck.slice(start, start + hand).forEach((item) => item.classList.add('is-dealt'));
    }
    count.textContent = all ? `All ${deck.length} on the table` : `${start + 1} to ${Math.min(deck.length, start + hand)} of ${deck.length}`;
    section.classList.toggle('is-all', all);
    allButton.textContent = all ? 'Gather them up' : 'Lay them all out';
    allButton.setAttribute('aria-pressed', String(all));
    for (const button of [...more, back, shuffle]) button.hidden = all;
    again.hidden = all;
  };

  const step = (by: number) => {
    const hand = size();
    const hands = Math.ceil(deck.length / hand);
    start = (((Math.floor(start / hand) + by) % hands) + hands) % hands * hand;
    deal(true);
  };

  for (const button of more) {
    button.addEventListener('click', () => {
      step(1);
      // From the bottom button, bring the new hand into view.
      if (again.contains(button)) bar.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }, { signal });
  }
  back.addEventListener('click', () => step(-1), { signal });

  // Swiping across the cards deals the next hand, or takes the last one back.
  let from: { id: number; x: number; y: number } | null = null;
  let swiped = false;
  spread.addEventListener('pointerdown', (event) => {
    swiped = false;
    from = all || event.pointerType === 'mouse' || !event.isPrimary ? null : { id: event.pointerId, x: event.clientX, y: event.clientY };
  }, { signal });
  spread.addEventListener('pointermove', (event) => {
    if (!from || event.pointerId !== from.id) return;
    const dx = event.clientX - from.x;
    if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(event.clientY - from.y) * 1.4) return;
    from = null;
    swiped = true;
    step(dx < 0 ? 1 : -1);
  }, { signal });
  const endSwipe = (event: PointerEvent) => {
    if (from && event.pointerId === from.id) from = null;
  };
  spread.addEventListener('pointerup', endSwipe, { signal });
  spread.addEventListener('pointercancel', endSwipe, { signal });
  spread.addEventListener('click', (event) => {
    // The end of a swipe is not a pick. The keyboard (detail 0) always is.
    if (!swiped || event.detail === 0) return;
    swiped = false;
    event.stopPropagation();
    event.preventDefault();
  }, { capture: true, signal });
  shuffle.addEventListener('click', () => {
    for (let i = deck.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    spread.append(...deck);
    onOrder(deck.map(index));
    start = 0;
    deal(true);
  }, { signal });
  allButton.addEventListener('click', () => {
    all = !all;
    deal(false);
    if (!all) bar.scrollIntoView({ block: 'start' });
  }, { signal });
  wide.addEventListener('change', () => { start = 0; deal(false); }, { signal });
  middle.addEventListener('change', () => { start = 0; deal(false); }, { signal });

  onOrder(deck.map(index));
  bar.hidden = false;
  deal(false);

  return () => controller.abort();
}
