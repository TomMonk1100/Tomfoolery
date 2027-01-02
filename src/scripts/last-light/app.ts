/** The loop and the screen switcher. The run's phase says which screen; sim/ does the thinking. */
import { createEffects } from './audio/effects';
import { PERSON } from './data/people';
import { load, store, unlockedParts, type Save, type Settings } from './save';
import { botInput } from './sim/bot';
import { HULLS } from './sim/build';
import { createFlight, DT, resultOf, step } from './sim/flight';
import { answer, enter, finish, flightFor, newRun, pick, setCoPilot } from './sim/run';
import type { Run } from './sim/run-types';
import type { Difficulty, Flight, FlightGear, FlightSpec, Input } from './sim/types';
import { h } from './ui/dom';
import { createHud } from './ui/hud';
import { createInput } from './ui/input';
import { createMap } from './ui/map';
import { chooseCoPilot, coPilot, crew, forgetPath, lightStars, path, walked } from './ui/memory';
import { overScreen } from './ui/over';
import { pauseScreen } from './ui/pause';
import { pickScreen } from './ui/pick';
import { signalScreen } from './ui/signal';
import { startScreen } from './ui/start';
import { createYard } from './ui/yard';
import { createJuice, type Juice } from './view/juice';
import { drawPlain } from './view/plain';

/** Seconds the last moment of a flight stays on screen before the next one. */
const LINGER = 1.4;
const IDLE: Input = { left: false, right: false, thrust: false, ability: false };

/** Starts the game in `root` and returns what stops it. */
export function startLastLight(root: HTMLElement): () => void {
  const find = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const stage = find('[data-stage]'), canvas = find<HTMLCanvasElement>('[data-canvas]'), pen = canvas.getContext('2d')!;
  const hudBox = find('[data-hud]'), touchBox = find('[data-touch-controls]'), screenBox = find('[data-screen]');
  const abort = new AbortController(), { signal } = abort;

  const save: Save = load();
  const hull = new URLSearchParams(location.search).get('ship') ?? undefined;
  let run: Run | null = save.run;
  let porch = true;                                  // the start screen, whatever the run is doing
  let panel: 'pause' | 'settings' | null = null;
  let difficulty: Difficulty = run?.difficulty ?? 'pilot';
  let flight: Flight | null = null, free = false;    // `free` is a test flight that belongs to no run
  let chosen = 0, linger = 0, acc = 0, before = 0, frame = 0, bot = false, w = 0, hgt = 0, wantFocus: string | null = null;
  const prev = { x: 0, y: 0, angle: 0 };
  const sound = createEffects({ volume: () => save.settings.effects });
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let juice: Juice | undefined;              // one per flight

  const unlocked = () => unlockedParts(save.stars);
  const flying = () => !!flight && !porch;
  const playing = () => flying() && !panel;

  /** Takes the new run, and saves it if this is somewhere you could come back to. */
  function keep(next: Run) {
    run = next;
    if (next.phase.at === 'flying') return;
    if (next.phase.at === 'over') {
      const key = next.daily ?? next.difficulty, old = save.best[key];
      const now = { act: next.act, layer: next.layer, home: next.home.length, won: next.phase.won };
      if (!old || now.act * 10 + now.layer + (now.won ? 100 : 0) >= old.act * 10 + old.layer + (old.won ? 100 : 0)) save.best[key] = now;
    }
    walked(save, next);
    save.run = next; // a finished run stays too: the next one takes its echo
    store(save);
  }
  function go(next: Run) {
    keep(next);
    porch = false;
    panel = null;
    chosen = 0;
    if (next.phase.at === 'over') wantFocus = 'again';
    if (next.phase.at === 'flying') { const f = flightFor(next); begin(f.spec, f.gear); } else { flight = null; render(); }
  }
  function begin(spec: FlightSpec, gear: FlightGear, test = false) {
    flight = createFlight(spec, { ...gear, style: gear.style ?? save.settings.fly });
    juice = createJuice({ shake: () => save.settings.shake && !still.matches });
    free = test;
    if (test) { porch = false; panel = null; }
    linger = LINGER;
    acc = 0;
    Object.assign(prev, { x: flight.ship.x, y: flight.ship.y, angle: flight.ship.angle });
    input.clear();
    hud.start(!test && run?.flights === 0 && !save.seen.includes('taught'));
    render();
    (document.activeElement as HTMLElement | null)?.blur?.();
    settle(true);
  }
  function land() {
    if (!flight || free || !run || run.phase.at !== 'flying') return;
    const result = resultOf(flight);
    if (result.won) {
      if (!save.seen.includes('taught')) save.seen.push('taught');
      lightStars(save, result.home, flight.spec.kind === 'boss' ? `${flight.spec.act}:${flight.spec.difficulty}` : null);
    }
    const next = finish(run, result, unlocked());
    flight = null;
    input.clear();
    wantFocus = next.phase.at === 'pick' ? 'offer-0' : null;
    go(next);
  }
  function startRun() {
    if (!save.seen.includes('intro')) save.seen.push('intro');
    map.reset();
    yard.reset();
    const echo = save.run?.echo ?? null; // the last failed flight, for the Echo to fly again
    forgetPath(save);
    const next = newRun({ seed: (Date.now() ^ (Math.random() * 2 ** 31)) >>> 0, difficulty, hull: hull && Object.hasOwn(HULLS, hull) ? hull : undefined, coPilot: coPilot(save), unlocked: unlocked() });
    go({ ...next, echo });
  }
  function toPorch() {
    porch = true;
    panel = null;
    flight = null;
    run = save.run;
    render();
  }
  function setPanel(next: typeof panel) {
    panel = next;
    input.clear();
    acc = 0;
    wantFocus = next ? 'resume' : null;
    render();
  }
  const pause = () => { if (playing()) setPanel('pause'); };
  const toggle = () => { if (panel) setPanel(null); else pause(); };
  function change(settings: Settings) {
    save.settings = settings;
    store(save);
    if (flight) flight.style = settings.fly; // may be changed in the middle of a flight
    input.layout(settings.touch);
    render();
  }

  const input = createInput({ signal, root, touch: touchBox, playing, pause, toggle });
  input.layout(save.settings.touch);
  const hud = createHud(hudBox, { pause, names: (id) => PERSON[id]?.name ?? id });
  const map = createMap({
    run: () => run!,
    path: () => path(save, run!),
    go: (lane) => { yard.reset(); go(enter(run!, lane, unlocked())); },
    redraw: () => render(),
    focus: (key) => { wantFocus = key; },
    menu: () => setPanel('settings'),
  });
  const yard = createYard({
    signal,
    run: () => run!,
    set: (next) => { keep(next); render(); },
    redraw: () => render(),
    unlocked,
    focus: (key) => { wantFocus = key; },
    knows: (id) => save.seen.includes(id),
    learn: (id) => { if (!save.seen.includes(id)) { save.seen.push(id); store(save); } },
    extra: (r) => h('label', { class: 'll-copilot' }, h('span', {}, 'Co-pilot'), h('select', { 'data-key': 'copilot', change: (e) => { keep(setCoPilot(run!, (e.target as HTMLSelectElement).value || null)); render(); } },
      h('option', { value: '' }, 'Nobody'),
      [...new Set(['scout', ...r.home, ...(r.coPilot ? [r.coPilot] : [])])].map((id) => h('option', { value: id, selected: r.coPilot === id }, PERSON[id]?.name ?? id))),
      h('small', {}, r.coPilot ? PERSON[r.coPilot]?.gift : '')),
  });

  function current(): HTMLElement | null {
    if (panel) {
      const quit = panel === 'pause' ? { label: 'Quit to the chart', run: () => { flight = null; if (free) { toPorch(); return; } panel = null; run = save.run; render(); } } : null;
      return pauseScreen({ title: panel === 'pause' ? 'Paused' : 'Settings', settings: save.settings, change, resume: () => setPanel(null), quit, home: porch ? null : toPorch });
    }
    if (porch) return startScreen({ save, difficulty, fly: save.settings.fly, flyAs: (fly) => change({ ...save.settings, fly }), choose: (d) => { difficulty = d; render(); }, crew: crew(save), coPilot: coPilot(save), ride: (id) => { chooseCoPilot(save, id); store(save); render(); }, play: startRun, carryOn: () => { if (save.run) { map.reset(); yard.reset(); go(save.run); } }, settings: () => setPanel('settings') });
    if (flight || !run) return null;
    switch (run.phase.at) {
      case 'map': return map.screen();
      case 'pick': return pickScreen({ run, chosen, choose: (i) => { chosen = i; render(); }, take: (i) => {
        const held = run!.hold.length, next = pick(run!, i);
        yard.reset();
        if (next.hold.length > held) wantFocus = yard.pickUp(next, next.hold.length - 1);
        go(next);
      } });
      case 'yard': case 'forge': return yard.screen();
      case 'signal': return signalScreen({ run, unlocked: unlocked(), answer: (c) => go(answer(run!, c, unlocked())) });
      case 'over': return overScreen({ run, again: () => { difficulty = run!.difficulty; startRun(); }, home: toPorch });
      default: return map.screen();
    }
  }

  let shown = '';
  function render() {
    const active = document.activeElement as HTMLElement | null, had = !!active && root.contains(active);
    const key = wantFocus ?? (had ? active.dataset.key : undefined), scroll = screenBox.scrollTop;
    const next = current(), name = next?.getAttribute('aria-label') ?? '';
    screenBox.replaceChildren(...(next ? [next] : []));
    screenBox.hidden = !next;
    screenBox.scrollTop = name === shown ? scroll : 0;
    const changed = name !== shown;
    shown = name;
    wantFocus = null;
    hudBox.hidden = !flight || porch;
    if (!playing()) sound.quiet(); // paused, in a menu, or on the porch
    stage.dataset.mode = porch ? 'porch' : flight ? 'flight' : 'menu';
    resize();
    hud.place(w >= 700 && hgt >= 480 && !input.isTouch());
    if (changed) settle();
    if (next && (key || had)) {
      const usable = (el: HTMLElement | null) => (el && !(el as HTMLButtonElement).disabled ? el : null);
      const target = usable(key ? next.querySelector<HTMLElement>(`[data-key="${key}"]`) : null)
        ?? (changed || had ? usable(next.querySelector<HTMLElement>('.ll-main')) ?? next.querySelector<HTMLElement>('button:not(:disabled)') : null);
      target?.focus({ preventScroll: true });
    }
  }

  /** Brings the screen up under the signs, or to the very top when they are put away. */
  function settle(flight = false) {
    if (document.documentElement.classList.contains('ll-full')) window.scrollTo({ top: stage.getBoundingClientRect().top + window.scrollY, behavior: 'instant' });
    else if (flight || stage.dataset.mode !== 'porch') root.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  /** Fills what it may of the window, like the old game: tall on an upright phone. */
  function resize() {
    const vw = window.innerWidth, vh = window.visualViewport?.height ?? window.innerHeight, width = stage.clientWidth;
    const portrait = vh > vw * 1.1, short = !portrait && vh <= 500, away = stage.dataset.mode !== 'porch';
    const height = Math.round(portrait ? Math.min(width * 1.45, vh * 0.78) : short ? vh * (away ? 1 : 0.74) : Math.min(width * 0.62, vh * (away ? 0.86 : 0.74)));
    // A phone on its side has no room for the site's signs while you play.
    document.documentElement.classList.toggle('ll-full', short && away);
    if (stage.style.height !== `${height}px`) stage.style.height = `${height}px`;
    touchBox.hidden = !flight || porch || !!panel || !input.isTouch();
    stage.classList.toggle('ll-touching', input.isTouch());
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (width !== w || height !== hgt || canvas.width !== Math.round(width * dpr)) {
      w = width;
      hgt = height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(hgt * dpr);
      pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    draw(1);
  }

  function draw(alpha: number) {
    if (flight && !porch) { drawPlain(pen, flight, prev, alpha, w, hgt, juice); return; }
    pen.fillStyle = '#07040F';
    pen.fillRect(0, 0, w, hgt);
    pen.fillStyle = '#5B2BA8';
    for (let i = 1; i < 90; i++) pen.fillRect((i * 137.5) % w, (i * i * 53.7) % hgt, 2, 2);
  }

  /** One step of the sim, and everything it had to say. */
  function advance(keys: Input) {
    if (!flight) return;
    prev.x = flight.ship.x;
    prev.y = flight.ship.y;
    prev.angle = flight.ship.angle;
    step(flight, bot ? botInput(flight) : keys);
    for (const e of flight.events.splice(0)) {
      hud.on(e, flight);
      sound.on(e, flight);
      juice?.on(e, flight);
    }
  }
  const over = () => !!flight && (flight.state === 'won' || flight.state === 'lost');

  function loop(now: number) {
    frame = requestAnimationFrame(loop);
    const dt = Math.min(0.05, before ? (now - before) / 1000 : 0);
    before = now;
    const keys = input.read();
    if (!playing() || !flight) return;
    juice?.update(dt, flight);
    if (!over()) {
      acc += (juice?.hold(dt) ?? dt) * (save.settings.slow ? 0.8 : 1); // a hit holds the sim, not the picture
      while (acc >= DT && !over()) {
        advance(keys);
        acc -= DT;
        if (keys.ability || keys.skill) { input.used(); keys.ability = keys.skill = false; }
      }
    } else if ((linger -= dt) <= 0 && !free) { land(); return; }
    hud.update(flight, dt);
    sound.update(flight, dt);
    draw(over() ? 1 : acc / DT);
  }

  // Sound may only start from a gesture; some phones count the release, not the press.
  for (const type of ['pointerdown', 'pointerup', 'keydown'] as const) root.addEventListener(type, () => sound.unlock(), { signal, capture: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); sound.quiet(); } }, { signal });
  window.matchMedia('(orientation: portrait)').addEventListener('change', () => { if (input.isTouch()) pause(); resize(); }, { signal });
  window.addEventListener('resize', () => { resize(); hud.place(w >= 700 && hgt >= 480 && !input.isTouch()); }, { signal });
  window.visualViewport?.addEventListener('resize', resize, { signal });
  root.addEventListener('pointerdown', () => { if (flying() && touchBox.hidden && input.isTouch()) resize(); }, { signal });
  const width = new ResizeObserver(() => { if (stage.clientWidth !== w) resize(); });
  width.observe(stage);

  if (import.meta.env.DEV) {
    (window as unknown as { __light?: unknown }).__light = {
      start: (spec: FlightSpec, gear: FlightGear) => begin(spec, gear, true),
      tick(n: number, keys: Partial<Input> = {}) {
        for (let i = 0; i < n && flight && !over(); i++) { advance({ ...IDLE, ...keys }); juice?.update(DT, flight); } // no hit-stop here
        if (!flight) return;
        hud.update(flight, n * DT);
        if (over() && !free) land(); else draw(1);
      },
      bot: (on: boolean) => { bot = on; },
      draw: () => draw(1),
      get flight() { return flight; },
      get run() { return run; },
      go,
    };
  }

  render();
  frame = requestAnimationFrame(loop);
  return () => {
    cancelAnimationFrame(frame);
    abort.abort();
    width.disconnect();
    yard.reset();
    sound.dispose();
    document.documentElement.classList.remove('ll-full');
    hudBox.replaceChildren();
    touchBox.replaceChildren();
    screenBox.replaceChildren();
    if (import.meta.env.DEV) delete (window as unknown as { __light?: unknown }).__light;
  };
}
