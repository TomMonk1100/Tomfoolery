/** Pip turns up down the wall, the screens switch on, and the string of lights swings. */
import { onPage, still } from './motion';

/** A tap on Pip: a wave and a hop. */
function greet(spot: HTMLElement, signal: AbortSignal) {
  let timer = 0;
  spot.addEventListener('click', () => {
    clearTimeout(timer);
    spot.classList.remove('is-waving');
    void spot.offsetWidth;
    spot.classList.add('is-waving');
    timer = window.setTimeout(() => spot.classList.remove('is-waving'), 1600);
    if (!still()) spot.animate([{ translate: '0 0' }, { translate: '0 -14px', offset: 0.35 }, { translate: '0 0', offset: 0.65 }, { translate: '0 -5px', offset: 0.82 }, { translate: '0 0' }], { duration: 560 });
  }, { signal });
  signal.addEventListener('abort', () => clearTimeout(timer));
}

/** Out of sight until it comes well into the window, and away again when it leaves. */
function peek(spot: HTMLElement, signal: AbortSignal) {
  if (still()) return;
  spot.classList.add('is-hiding');
  const seen = new IntersectionObserver(([entry]) => spot.classList.toggle('is-hiding', !entry.isIntersecting), { rootMargin: '0px 0px -28% 0px' });
  seen.observe(spot.parentElement!);
  spot.addEventListener('focus', () => spot.classList.remove('is-hiding'), { signal });
  signal.addEventListener('abort', () => { seen.disconnect(); spot.classList.remove('is-hiding'); });
}

/** A damped spring, pushed by how fast the page is going. */
function lights(garland: HTMLElement, signal: AbortSignal) {
  if (still()) return;
  const bulbs = [...garland.querySelectorAll<HTMLElement>('[data-sway]')];
  let angle = 0;
  let speed = 0;
  let last = scrollY;
  let frame = 0;
  let near = false;
  let time = 0;
  const step = (now: number) => {
    const dt = Math.min(0.04, time ? (now - time) / 1000 : 0.016);
    time = now;
    speed += (-38 * angle - 2.4 * speed) * dt;
    angle += speed * dt;
    bulbs.forEach((bulb, i) => { bulb.style.rotate = `${(angle * Number(bulb.dataset.sway) + Math.sin(now / 190 + i) * angle * 0.12).toFixed(2)}deg`; });
    if (near && (Math.abs(angle) > 0.15 || Math.abs(speed) > 0.6)) frame = requestAnimationFrame(step);
    else {
      frame = 0;
      time = 0;
      for (const bulb of bulbs) { bulb.style.rotate = ''; bulb.style.willChange = ''; }
    }
  };
  const seen = new IntersectionObserver((entries) => {
    near = entries[entries.length - 1].isIntersecting;
    last = scrollY;
    if (!near) {
      angle = 0;
      speed = 0;
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      time = 0;
      for (const bulb of bulbs) { bulb.style.rotate = ''; bulb.style.willChange = ''; }
    }
  });
  seen.observe(garland);
  addEventListener('scroll', () => {
    const moved = scrollY - last;
    last = scrollY;
    if (!near) return;
    speed = Math.max(-90, Math.min(90, speed + moved * 0.4));
    if (!frame) {
      for (const bulb of bulbs) bulb.style.willChange = 'rotate';
      frame = requestAnimationFrame(step);
    }
  }, { passive: true, signal });
  signal.addEventListener('abort', () => { seen.disconnect(); cancelAnimationFrame(frame); });
}

/** A screen switches on: when the pointer finds it, or on a phone as it reaches the middle. */
function screens(root: HTMLElement, signal: AbortSignal) {
  if (still()) return;
  const wake = (screen: HTMLElement) => {
    if (screen.querySelector(':scope > .wake')) return;
    const light = document.createElement('span');
    light.className = 'wake';
    light.setAttribute('aria-hidden', 'true');
    light.append(document.createElement('i'));
    screen.append(light);
    const done = () => light.remove();
    light.firstElementChild!.addEventListener('animationend', done, { once: true });
    light.firstElementChild!.addEventListener('animationcancel', done, { once: true });
  };
  const all = [...root.querySelectorAll<HTMLElement>('.piece__screen, .pick__screen')];
  signal.addEventListener('abort', () => {
    for (const w of root.querySelectorAll('.wake')) w.remove();
  });
  if (matchMedia('(hover: hover)').matches) {
    for (const screen of all) {
      const card = screen.closest<HTMLElement>('.piece, .pick')!;
      card.addEventListener('pointerenter', () => wake(screen), { signal });
      card.addEventListener('focusin', () => wake(screen), { signal });
    }
    return;
  }
  const seen = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) if (isIntersecting) wake(target as HTMLElement);
  }, { rootMargin: '-38% 0px -38% 0px' });
  for (const screen of all) seen.observe(screen);
  signal.addEventListener('abort', () => seen.disconnect());
}

onPage('[data-shelf]', (shelf, signal) => {
  screens(shelf.parentElement!, signal);
  for (const garland of shelf.querySelectorAll<HTMLElement>('[data-garland]')) lights(garland, signal);
  for (const spot of shelf.querySelectorAll<HTMLElement>('[data-pip-peek], [data-shelf-friend]')) greet(spot, signal);
  for (const spot of shelf.querySelectorAll<HTMLElement>('[data-pip-peek="board"]')) peek(spot, signal);
});
