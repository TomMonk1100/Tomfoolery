/**
 * Pip, and everything that happens when you click something in the lab: Pip
 * walks over, waves, says a line, and the list for that bench slides in.
 */
import type { RoomHandle, Station } from './room';

const WELCOME = "Hi, I'm Pip! Click anything in the room and I'll walk over and show you what I keep there.";
const HELLOS = [
  "That's me. Pip. I keep the lab, run the experiments, and sweep up the numbers.",
  'I grew a new leaf this week. Growth is kind of my whole thing.',
  'The chalkboard? 6174. Nearly every four-digit number ends up there. I checked.',
  'Some days I just stand here and watch the tank. It flips when it wants to. So do I, apparently.',
];
const HINTS = [
  'Psst. The big machine in the middle? Start there.',
  'The jars on the shelf are not as quiet as they look.',
  'If somebody looks in the window, that is only Theo. Or Scout. They like the lights.',
  'The fireflies start out all over the place. Give them a minute.',
];
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface PipHandle {
  /** The doors have opened: say hello, once. */
  welcome(): void;
}

export function mountPip(view: HTMLElement, light: RoomHandle, signal: AbortSignal): PipHandle {
  const find = <T extends HTMLElement>(name: string) => view.querySelector<T>(`[data-${name}]`)!;
  const pan = find('room-pan');
  const room = find('room');
  const pip = find<HTMLButtonElement>('pip');
  const lean = find('pip-lean');
  const bubble = find('bubble');
  const words = find('bubble-text');
  const panel = find('panel');
  const body = find('panel-body');
  const closer = find<HTMLButtonElement>('panel-close');
  const hint = find('room-hint');
  const sheets = [...view.querySelectorAll<HTMLElement>('[data-sheet]')];
  const stations = [...view.querySelectorAll<HTMLButtonElement>('[data-station]')];
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = matchMedia('(max-width: 56rem), (max-aspect-ratio: 1)');
  const home = { x: parseFloat(pip.style.left), y: parseFloat(pip.style.top), z: Number(pip.style.getPropertyValue('--z')), k: 1 };
  type Place = typeof home;

  let at: Place = { ...home };
  let opener: HTMLButtonElement | null = null;
  let touched = false;
  let welcomed = false;
  let idle = 0;
  let hello = 0;
  let nextHint = 0;
  const timers = new Set<number>();
  let walk = 0;
  let quiet = 0;

  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
    return id;
  };
  const cancel = (id: number) => { clearTimeout(id); timers.delete(id); };
  signal.addEventListener('abort', () => { timers.forEach(clearTimeout); clearInterval(tick); });

  /** The slice of the room you can see, in room pixels. */
  function visible() {
    const left = narrow.matches ? pan.scrollLeft : -room.offsetLeft;
    const width = pan.clientWidth;
    const covered = !narrow.matches && !panel.hidden ? panel.offsetWidth + 40 : 0;
    return { left, right: left + width - covered, width: width - covered };
  }

  function placeBubble() {
    const W = room.offsetWidth, H = room.offsetHeight;
    const pipX = (at.x / 100) * W;
    const head = (at.y / 100) * H - pip.offsetHeight * at.k * 0.99;
    const { left, right } = visible();
    const w = bubble.offsetWidth;
    /* Always inside the slice you are looking at, even if Pip is off to one side. */
    const x = Math.max(left + 12, Math.min(right - 12 - w, pipX - w * 0.4));
    bubble.style.left = `${x}px`;
    bubble.style.bottom = `${H - head + 16}px`;
    bubble.style.setProperty('--tail', `${Math.max(30, Math.min(w - 30, pipX - x))}px`);
    bubble.style.setProperty('--z', String(at.z));
  }

  const hush = () => { bubble.hidden = true; };
  function say(text: string, ms = 0) {
    words.textContent = text;
    bubble.hidden = true;
    void bubble.offsetWidth;
    bubble.hidden = false;
    placeBubble();
    cancel(quiet);
    if (ms) quiet = later(hush, ms);
  }

  function wave() {
    pip.classList.remove('is-waving');
    void pip.offsetWidth;
    pip.classList.add('is-waving');
    if (still.matches) later(() => pip.classList.remove('is-waving'), 1600);
  }
  pip.addEventListener('animationend', (e) => { if (e.animationName.includes('pip-wave')) pip.classList.remove('is-waving'); }, { signal });

  function go(to: Place, done?: () => void) {
    const W = room.offsetWidth, H = room.offsetHeight;
    const dx = ((to.x - at.x) / 100) * W, dy = ((to.y - at.y) / 100) * H;
    const ms = still.matches ? 0 : Math.round(Math.min(1900, Math.max(260, (Math.hypot(dx, dy * 2.4) / W) * 4600)));
    at = to;
    pip.style.transitionDuration = `${ms}ms`;
    pip.classList.add('is-walking');
    lean.style.rotate = ms > 300 ? `${Math.sign(dx) * 5}deg` : '';
    pip.style.left = `${to.x}%`;
    pip.style.top = `${to.y}%`;
    pip.style.setProperty('--k', String(to.k));
    pip.style.setProperty('--z', String(to.z));
    if (!bubble.hidden) hush();
    cancel(walk);
    walk = later(() => {
      pip.classList.remove('is-walking');
      lean.style.rotate = '';
      done?.();
    }, ms + 30);
  }

  /** On a phone, turn to face whatever Pip is about to show you. */
  function face(x: number, smooth = true) {
    if (!narrow.matches) return;
    pan.scrollTo({ left: (x / 100) * room.offsetWidth - pan.clientWidth / 2, behavior: smooth && !still.matches ? 'smooth' : 'auto' });
  }

  function open(btn: HTMLButtonElement) {
    const d = btn.dataset;
    touched = true;
    idle = 0;
    opener = btn;
    stations.forEach((s) => s.classList.toggle('is-open', s === btn));
    room.dataset.active = d.station!;
    light.light(d.station as Station);
    if (d.station === 'keystone') light.spin();
    sheets.forEach((s) => { s.hidden = s.dataset.sheet !== d.station; });
    find('panel-kicker').textContent = d.kicker ?? '';
    find('panel-title').textContent = d.title ?? '';
    find('panel-blurb').textContent = d.blurb ?? '';
    find('panel-line').textContent = d.line ?? '';
    panel.style.setProperty('--panel-accent', d.accent ?? '');
    panel.hidden = false;
    panel.setAttribute('aria-modal', 'true');
    body.scrollTop = 0;
    closer.focus({ preventScroll: true });
    hint.classList.add('is-done');

    let x = parseFloat(d.spotX!);
    const to: Place = { x, y: parseFloat(d.spotY!), z: Number(d.spotZ), k: Number(d.spotSize) };
    if (!narrow.matches) {
      /* The list covers the right side of the room, so Pip stops short of it. */
      const { right } = visible();
      const most = ((right - pip.offsetWidth * 0.62) / room.offsetWidth) * 100;
      const least = ((visible().left + pip.offsetWidth * 0.55) / room.offsetWidth) * 100;
      x = Math.max(least, Math.min(most, x));
    }
    face(x);
    go({ ...to, x }, () => {
      say(d.line ?? '', 16000);
      wave();
    });
  }

  function close() {
    if (panel.hidden) return;
    panel.hidden = true;
    panel.setAttribute('aria-modal', 'false');
    room.dataset.active = '';
    stations.forEach((s) => s.classList.remove('is-open'));
    light.light(null);
    hush();
    go(home);
    opener?.focus({ preventScroll: true });
  }

  for (const btn of stations) {
    const id = btn.dataset.station as Station;
    btn.addEventListener('click', () => open(btn), { signal });
    const on = () => { room.dataset.hover = id; if (panel.hidden) light.light(id); };
    const off = () => { room.dataset.hover = ''; if (panel.hidden) light.light(null); };
    btn.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') on(); }, { signal });
    btn.addEventListener('pointerleave', off, { signal });
    btn.addEventListener('focus', () => {
      on();
      if (narrow.matches && btn.matches(':focus-visible')) face(((btn.offsetLeft + btn.offsetWidth / 2) / room.offsetWidth) * 100);
    }, { signal });
    btn.addEventListener('blur', off, { signal });
  }

  closer.addEventListener('click', close, { signal });
  document.addEventListener('keydown', (e) => {
    if (panel.hidden || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const now = document.activeElement;
    if (!panel.contains(now)) return;
    const stops = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.getClientRects().length > 0);
    if (!stops.length) return;
    const first = stops[0], last = stops.at(-1)!;
    if (e.shiftKey ? now === first : now === last) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    }
  }, { signal });
  const folioSight = new IntersectionObserver((entries) => {
    if (!entries[entries.length - 1].isIntersecting && !panel.hidden) close();
  });
  folioSight.observe(view);
  signal.addEventListener('abort', () => folioSight.disconnect());
  /* Clicking the room behind the list puts it away. */
  room.addEventListener('click', (e) => { if (!panel.hidden && !(e.target as Element).closest('button')) close(); }, { signal });

  view.querySelector('[data-bubble-close]')!.addEventListener('click', () => { hush(); idle = 0; }, { signal });
  pip.addEventListener('click', () => {
    touched = true;
    idle = 0;
    wave();
    say(HELLOS[hello++ % HELLOS.length], 9000);
  }, { signal });

  for (const kind of ['pointerdown', 'keydown'] as const) {
    view.addEventListener(kind, () => { touched = true; idle = 0; }, { signal, capture: true });
  }
  /** On a phone the room is wider than the window: tape labels slide back into view with their furniture, or wait until there is room. */
  const labels = stations.map((station) => ({ station, plate: station.querySelector<HTMLElement>('.station__plate')! }));
  function keepLabels() {
    const edge = pan.getBoundingClientRect();
    const spots = labels.map(({ station, plate }) => ({
      plate,
      box: station.getBoundingClientRect(),
      half: plate.offsetWidth / 2 + 10,
      offsetLeft: plate.offsetLeft,
    }));
    for (const { plate, box, half, offsetLeft } of spots) {
      const middle = box.left + offsetLeft;
      const seen = Math.min(box.right, edge.right) - Math.max(box.left, edge.left);
      const fits = !narrow.matches || seen > Math.min(half, box.width * 0.4);
      const nudge = narrow.matches && fits ? Math.min(Math.max(middle, edge.left + half), edge.right - half) - middle : 0;
      plate.style.setProperty('--nudge', `${nudge.toFixed(1)}px`);
      plate.style.visibility = fits ? '' : 'hidden';
    }
  }
  keepLabels();
  /* The marker lettering is wider than what stands in for it while it loads. */
  void document.fonts.ready.then(() => { if (!signal.aborted) keepLabels(); });
  pan.addEventListener('scroll', keepLabels, { signal, passive: true });
  addEventListener('resize', keepLabels, { signal, passive: true });
  pan.addEventListener('scroll', () => { if (welcomed && touched) hint.classList.add('is-done'); }, { signal, passive: true });
  addEventListener('resize', () => { if (!bubble.hidden) placeBubble(); }, { signal, passive: true });
  pan.addEventListener('scroll', () => { if (!bubble.hidden) placeBubble(); }, { signal, passive: true });

  const tick = window.setInterval(() => {
    if (!welcomed || document.hidden) return;
    idle += 1;
    if (idle === 16) wave();
    if (idle % 30 === 0 && panel.hidden && bubble.hidden) say(HINTS[nextHint++ % HINTS.length], 9000);
  }, 1000);

  /* Phones start facing Pip and the machine. */
  requestAnimationFrame(() => face(home.x + 3, false));

  return {
    welcome() {
      if (welcomed) return;
      welcomed = true;
      later(wave, 250);
      later(() => { if (!touched) say(WELCOME, 9000); }, 600);
    },
  };
}
