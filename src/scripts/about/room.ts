/** The room at the bottom of About: the crooked picture, the ball and the cup. */
import { playClick, playStamp } from '../foley';

const GRAVITY = 2200;

export function mountRoom(root: HTMLElement, signal: AbortSignal): void {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const timers: number[] = [];
  const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));
  signal.addEventListener('abort', () => timers.forEach(clearTimeout));

  straighten(root, signal);

  const room = root.querySelector<HTMLElement>('[data-room]');
  if (!room) return;
  const scout = room.querySelector<HTMLElement>('.pet--scout')!;
  const theo = room.querySelector<HTMLElement>('.pet--theo')!;
  throwing(room, scout, signal);
  shelving(room, theo, calm, later, signal);
}

/** The big picture hangs crooked until it is tapped, then settles with a wobble. */
function straighten(root: HTMLElement, signal: AbortSignal): void {
  const frame = root.querySelector<HTMLElement>('[data-crooked]');
  const nudge = root.querySelector<HTMLButtonElement>('[data-nudge]');
  if (!frame || !nudge) return;
  frame.classList.add('is-crooked');
  nudge.hidden = false;
  nudge.addEventListener('click', () => {
    playClick();
    const straight = !frame.classList.toggle('is-crooked');
    nudge.setAttribute('aria-label', straight ? 'Knock the picture crooked again' : 'Straighten the picture');
  }, { signal });
}

/** Drag and let go, or just tap. Scout turns to wherever it ends up. */
function throwing(room: HTMLElement, scout: HTMLElement, signal: AbortSignal): void {
  const ball = room.querySelector<HTMLButtonElement>('[data-ball]')!;
  const shadow = ball.querySelector<HTMLElement>('.ball__shadow')!;
  const face = ball.querySelector<SVGElement>('svg')!;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  /* Offsets from where the stylesheet put it: across, and up off the floor. */
  let x = 0, z = 0, vx = 0, vz = 0, spin = 0;
  let raf = 0;
  let last = 0;
  let rest = 0;
  let held: { id: number; dx: number; dz: number; moved: boolean; trail: Array<[number, number, number]> } | null = null;
  ball.disabled = false;

  let bounds = { min: 0, max: 0, top: 0, ballCenter: 0, scoutLeft: 0, roomWidth: 0 };
  function measure() {
    const roomWidth = room.clientWidth;
    const ballLeft = ball.offsetLeft;
    const ballWidth = ball.offsetWidth;
    bounds = {
      min: 4 - ballLeft,
      max: roomWidth - ballWidth - 4 - ballLeft,
      top: ball.offsetTop - 40,
      ballCenter: ballLeft + ballWidth / 2,
      scoutLeft: scout.offsetLeft,
      roomWidth,
    };
  }
  measure();
  const ro = new ResizeObserver(measure);
  ro.observe(room);

  function watch() {
    const b = bounds.ballCenter + x;
    const s = bounds.scoutLeft; // the middle of Scout: the button is centred on it
    const right = b > s;
    // Scout is drawn facing left.
    scout.style.scale = right ? '-1 1' : '1 1';
    const near = Math.min(1, Math.abs(b - s) / 260);
    scout.style.rotate = `${(right ? 1 : -1) * (1 - near) * 4}deg`;
  }

  function put() {
    ball.style.translate = `${x}px ${-z}px`;
    face.style.rotate = `${spin}deg`;
    shadow.style.translate = `0 ${z}px`;
    shadow.style.opacity = String(Math.max(0.25, 1 - z / 260));
  }

  function settle() {
    clearTimeout(rest);
    rest = window.setTimeout(() => {
      scout.classList.remove('is-happy');
      scout.style.rotate = '';
    }, 2200);
  }

  function step(now: number) {
    const dt = Math.min(0.032, Math.max(0, (now - last) / 1000));
    last = now;
    const { min, max } = bounds;
    vz -= GRAVITY * dt;
    x += vx * dt;
    z += vz * dt;
    if (x < min || x > max) { x = Math.min(max, Math.max(min, x)); vx *= -0.7; }
    if (z <= 0) {
      z = 0;
      if (vz < -160) playClick();
      vz = vz < -160 ? -vz * 0.58 : 0;
      vx *= vz ? 0.8 : 0.94;
    }
    spin += (vx * dt * 180) / (Math.PI * 14);
    put();
    watch();
    raf = 0;
    if (!signal.aborted && (z > 0 || vz !== 0 || Math.abs(vx) > 14)) raf = requestAnimationFrame(step);
    else settle();
  }

  function go(nextVx: number, nextVz: number) {
    vx = nextVx;
    vz = nextVz;
    clearTimeout(rest);
    scout.classList.add('is-happy');
    last = performance.now();
    if (!raf) raf = requestAnimationFrame(step);
  }

  /** A tap or a key: send it past Scout to the other side. */
  function toss() {
    const { min, max, roomWidth } = bounds;
    const middle = (min + max) / 2;
    if (calm.matches) {
      x = x > middle ? min + 30 : max - 30;
      z = 0;
      put();
      watch();
      return;
    }
    const way = x > middle ? -1 : 1;
    go(way * (240 + Math.random() * 180) * Math.min(1.6, roomWidth / 390), 640 + Math.random() * 180);
  }

  ball.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    ball.setPointerCapture(e.pointerId);
    cancelAnimationFrame(raf);
    raf = 0;
    held = { id: e.pointerId, dx: e.clientX - x, dz: e.clientY + z, moved: false, trail: [[e.clientX, e.clientY, e.timeStamp]] };
  }, { signal });
  ball.addEventListener('pointermove', (e) => {
    if (!held || e.pointerId !== held.id) return;
    const [sx, sy] = held.trail[0];
    if (!held.moved && Math.hypot(e.clientX - sx, e.clientY - sy) < 6) return;
    held.moved = true;
    const { min, max, top } = bounds;
    x = Math.min(max, Math.max(min, e.clientX - held.dx));
    z = Math.min(top, Math.max(0, held.dz - e.clientY));
    put();
    watch();
    scout.classList.add('is-happy');
    held.trail.push([e.clientX, e.clientY, e.timeStamp]);
    if (held.trail.length > 5) held.trail.shift();
  }, { signal });
  const release = (e: PointerEvent) => {
    if (!held || e.pointerId !== held.id) return;
    const { moved, trail } = held;
    held = null;
    if (!moved) { if (e.type === 'pointerup') toss(); return; }
    const from = trail[0];
    const to = trail[trail.length - 1];
    const dt = Math.max(16, e.timeStamp - from[2]) / 1000;
    const clamp = (v: number) => Math.max(-1400, Math.min(1400, v));
    if (calm.matches) { z = 0; put(); watch(); settle(); return; }
    go(clamp((to[0] - from[0]) / dt), clamp(-(to[1] - from[1]) / dt));
  };
  ball.addEventListener('pointerup', release, { signal });
  ball.addEventListener('pointercancel', release, { signal });
  // Enter and space; a pointer has already been dealt with.
  ball.addEventListener('click', (e) => { if (e.detail === 0) toss(); }, { signal });
  signal.addEventListener('abort', () => { ro.disconnect(); cancelAnimationFrame(raf); clearTimeout(rest); });
}

/** Theo jumps up, looks at you, and pushes the cup off. */
function shelving(room: HTMLElement, theo: HTMLElement, calm: MediaQueryList, later: (fn: () => void, ms: number) => void, signal: AbortSignal): void {
  const cup = room.querySelector<HTMLButtonElement>('[data-cup-knock]')!;
  const spill = room.querySelector<HTMLElement>('.shelf__spill')!;
  const shelf = cup.parentElement!;
  let busy = false;
  cup.disabled = false;

  cup.addEventListener('click', () => {
    if (busy || signal.aborted) return;
    busy = true;
    room.querySelectorAll<HTMLElement>('[data-pet-says]').forEach((s) => { s.hidden = true; });
    document.querySelector('.cats-strip')?.remove();

    const from = theo.getBoundingClientRect();
    const onto = shelf.getBoundingClientRect();
    const dx = onto.left + from.width / 2 - (from.left + from.width / 2);
    // His shadow and grass stay behind the plank: only the cat sits on it.
    const dy = onto.top + 4 - from.bottom;
    const floor = room.querySelector<HTMLElement>('.wall__rug')!.getBoundingClientRect();
    const drop = floor.top + floor.height * 0.62 - cup.getBoundingClientRect().bottom;
    // Short of Scout, with the puddle where the rim ends up.
    spill.style.translate = `${cup.offsetLeft - 20}px ${floor.top + floor.height * 0.62 - onto.top - 12}px`;
    const off = `4px ${drop}px`;

    const quick = calm.matches;
    const at = (x: number, y: number) => `${x}px ${y}px`;
    const move = (el: HTMLElement, frames: Keyframe[], ms: number, easing = 'linear') =>
      el.animate(frames, { duration: quick ? 1 : ms, easing, fill: 'forwards' });

    theo.classList.add('is-aloft');
    theo.querySelectorAll<HTMLElement>('.pet__shadow, .pet__grass').forEach((el) => { el.style.visibility = 'hidden'; });
    // Up in one spring.
    move(theo, [{ translate: '0 0', scale: '1 1' }, { translate: '0 0', scale: '1.12 0.8', offset: 0.18 }, { translate: at(dx / 2, dy - 46), scale: '0.92 1.1', offset: 0.6 }, { translate: at(dx, dy), scale: '1 1' }], 520, 'ease-out');
    // A look, a paw, another look, and over it goes.
    const push = Math.max(10, shelf.offsetWidth - from.width - cup.offsetWidth + 14);
    later(() => move(theo, [{ translate: at(dx, dy) }, { translate: at(dx + push * 0.6, dy), offset: 0.3 }, { translate: at(dx + push * 0.45, dy), offset: 0.6 }, { translate: at(dx + push, dy) }], 620, 'ease-in-out'), quick ? 0 : 900);
    later(() => move(cup, [{ translate: '0 0', rotate: '0deg' }, { translate: '10px 0', rotate: '14deg', offset: 0.18 }, { translate: at(14, drop * 0.35), rotate: '130deg', offset: 0.6 }, { translate: off, rotate: '250deg' }], 620, 'ease-in'), quick ? 0 : 1500);
    later(() => { playStamp(); spill.classList.add('is-wet'); }, quick ? 0 : 2100);
    // Down again, as if nothing happened.
    later(() => {
      move(theo, [{ translate: at(dx + push, dy), scale: '1 1' }, { translate: at((dx + push) / 2, dy - 30), scale: '0.94 1.08', offset: 0.4 }, { translate: '0 0', scale: '1.1 0.85', offset: 0.88 }, { translate: '0 0', scale: '1 1' }], 560, 'ease-in')
        .finished.then((a) => {
          a.cancel();
          theo.getAnimations().forEach((other) => { if (!(other instanceof CSSTransition)) other.cancel(); });
          theo.classList.remove('is-aloft');
          theo.querySelectorAll<HTMLElement>('.pet__shadow, .pet__grass').forEach((el) => { el.style.visibility = ''; });
        }, () => {});
    }, quick ? 2600 : 3200);
    // Somebody tidies up.
    later(() => {
      cup.getAnimations().forEach((a) => a.cancel());
      spill.classList.remove('is-wet');
      if (!quick) cup.animate([{ opacity: 0, translate: '0 -18px' }, { opacity: 1, translate: '0 0' }], { duration: 320, easing: 'cubic-bezier(0.3, 1.6, 0.5, 1)' });
      busy = false;
    }, 6000);
  }, { signal });
}
