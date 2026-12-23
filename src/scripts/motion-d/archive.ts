/** Scroll away from the top and time runs backwards: the weed, the clock, the record. */
import { arrive, clamp01, follow, onPage, still } from './motion';

onPage('[data-vault]', (root, signal) => {
  const place = root.querySelector<HTMLElement>('.place');
  const weed = place?.querySelector<HTMLElement>('.reversing');
  const ball = weed?.querySelector<HTMLElement>('img');
  const clocks = [...(place?.querySelectorAll<HTMLElement>('.o--clock > u') ?? [])];
  const records = [...(place?.querySelectorAll<HTMLElement>('.o--record') ?? [])];

  if (place && weed && ball && !still()) {
    weed.classList.add('is-scrubbed');
    signal.addEventListener('abort', () => weed.classList.remove('is-scrubbed'));
    follow(place, (box) => {
      const p = clamp01(-box.top / (box.height * 0.65));
      // The painting is wider than a phone, so measure the street you can see.
      const frame = weed.parentElement!.getBoundingClientRect().left;
      const width = document.documentElement.clientWidth;
      // From the right of the street to past the left, hopping as it goes.
      const x = width * (0.66 - 0.92 * p) - frame;
      const hop = Math.abs(Math.sin(p * Math.PI * 5)) * weed.offsetWidth * 0.3;
      weed.style.translate = `${x.toFixed(1)}px 0`;
      ball.style.translate = `0 ${(-hop).toFixed(1)}px`;
      ball.style.rotate = `${(-p * 900).toFixed(1)}deg`;
      clocks.forEach((hand, i) => { hand.style.rotate = i ? `${(40 - p * 90).toFixed(1)}deg` : `${(-p * 1080).toFixed(1)}deg`; });
      for (const record of records) record.style.setProperty('--spin', `${(-p * 540).toFixed(1)}deg`);
    }, signal, [weed, ball, ...clocks]);
  }

  // Each book drops onto the pile, or slides in from the side where there is room.
  const beside = matchMedia('(min-width: 60.01rem)').matches;
  const books = [...root.querySelectorAll<HTMLElement>('.pile > [data-book]')];
  books.forEach((book, i) => {
    const column = beside ? 0 : i % 3;
    arrive(book, [{
      el: book,
      from: [beside ? { translate: '5rem -2.2rem', rotate: '4deg' } : { translate: '0 -3.5rem', rotate: `${column === 1 ? 7 : -7}deg`, scale: 1.08 }],
      delay: column * 70,
      duration: 520,
    }], signal);
  });
});
