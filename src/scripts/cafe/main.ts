import { CafeAudio } from './audio/lofiAudio';
import { PATRONS } from './data/patrons';
import { HUMANS, LINES } from './data/people';
import {
  createNight,
  GUESTS_PER_NIGHT,
  MAX_STRIKES,
  serve,
  serveHorse,
  tickNight,
  type Guest,
  type Night
} from './engine/night';
import { loadSave, storeSave } from './engine/persistence';
import { drawGuest } from './render/patrons';
import { CafeStage } from './render/stage';
import { DECOYS, TELLS, type Drink, type FidgetKind } from './types';

const CAST = { looks: PATRONS.length, humans: HUMANS.length, lines: LINES.length };
const LANE_KEYS: Record<string, [number, Drink]> = {
  q: [0, 'hot'], a: [0, 'lukewarm'],
  w: [1, 'hot'], s: [1, 'lukewarm'],
  e: [2, 'hot'], d: [2, 'lukewarm']
};

function need<T extends HTMLElement>(root: HTMLElement, name: string): T {
  const el = root.querySelector<T>(`[data-cafe="${name}"]`);
  if (!el) throw new Error(`Café markup is missing ${name}`);
  return el;
}

function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

interface LaneEls {
  root: HTMLElement;
  text: HTMLElement;
  note: HTMLElement;
  bar: HTMLElement;
  buttons: HTMLButtonElement[];
}

export function initCafeGame(root: HTMLElement): () => void {
  const abort = new AbortController();
  const { signal } = abort;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const save = loadSave();
  const audio = new CafeAudio(save.muted);
  const stage = new CafeStage(need<HTMLCanvasElement>(root, 'canvas'), calm);

  const hud = need(root, 'hud');
  const hudNight = need(root, 'night');
  const hudServed = need(root, 'served');
  const hudTips = need(root, 'tips');
  const hudStrikes = need(root, 'strikes');
  const intro = need(root, 'intro');
  const lanesEl = need(root, 'lanes');
  const horseEl = need(root, 'horse');
  const result = need(root, 'result');
  const live = need(root, 'live');
  const soundBtn = need<HTMLButtonElement>(root, 'sound');
  const pauseBtn = need<HTMLButtonElement>(root, 'pause');
  const lanes = [...root.querySelectorAll<HTMLElement>('[data-lane]')].map((el): LaneEls => ({
    root: el,
    text: need(el, 'line'),
    note: need(el, 'note'),
    bar: need(el, 'patience'),
    buttons: [...el.querySelectorAll<HTMLButtonElement>('[data-drink]')]
  }));
  const guide = [...root.querySelectorAll<HTMLCanvasElement>('[data-fidget]')];

  let playing = false;
  let paused = false;
  let clock = 0;
  let last = performance.now();
  let raf = 0;
  let night = emptyRoom();

  /** Before opening there is nobody at the counter. */
  function emptyRoom(): Night {
    return { ...createNight(save.night, 1, CAST), queue: [] };
  }

  function show(panel: HTMLElement): void {
    for (const el of [intro, lanesEl, horseEl, result]) el.hidden = el !== panel;
  }

  function open(): void {
    audio.unlock();
    audio.setHorse(false);
    audio.playDoorChime();
    const laneCount = window.matchMedia('(max-width: 639px)').matches ? 2 : 3;
    night = createNight(save.night, laneCount, CAST);
    playing = true;
    setPaused(false);
    hud.hidden = false;
    lanesEl.style.setProperty('--lanes', String(laneCount));
    for (const [i, lane] of lanes.entries()) lane.root.hidden = i >= laneCount;
    show(lanesEl);
    root.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
    lanes[0]?.buttons[0]?.focus({ preventScroll: true });
    live.textContent = `Night ${night.number}. The café is open.`;
  }

  function setPaused(next: boolean): void {
    paused = next && playing && night.status === 'open';
    pauseBtn.textContent = paused ? 'Resume' : 'Pause';
    root.classList.toggle('is-paused', paused);
  }

  function pour(lane: number, drink: Drink): void {
    if (!playing || paused) return;
    const guest = serve(night, lane, drink);
    if (guest) react(guest);
  }

  function react(guest: Guest): void {
    audio.playCup();
    if (guest.verdict === 'right') audio.playRight();
    else audio.playWrong();
    const lizard = PATRONS[guest.look]!;
    if (guest.lizard && guest.verdict === 'right' && !save.met.includes(lizard.id)) {
      save.met.push(lizard.id);
      storeSave(save);
    }
    const said = describe(guest);
    live.textContent = `${said.title} ${said.note}`;
  }

  function describe(guest: Guest): { title: string; note: string } {
    const lizard = PATRONS[guest.look]!;
    const human = HUMANS[guest.human]!;
    if (guest.verdict === 'walkout') return { title: 'Gave up waiting.', note: 'You’ll never know.' };
    if (guest.lizard) {
      return guest.verdict === 'right'
        ? { title: `Lizard: ${lizard.name}. +$${guest.tip}`, note: lizard.secretNote }
        : { title: `Lizard: ${lizard.name}.`, note: 'Too hot. The disguise came right off.' };
    }
    return guest.verdict === 'right'
      ? { title: `Person: ${human.name}. +$${guest.tip}`, note: human.note }
      : { title: `Person: ${human.name}.`, note: 'Found the cricket.' };
  }

  function finish(): void {
    playing = false;
    const cleared = night.status === 'closed';
    const best = night.tips > save.bestTips;
    if (cleared) save.night = night.number + 1;
    if (best) save.bestTips = night.tips;
    storeSave(save);
    hud.hidden = true;

    need(result, 'headline').textContent = cleared
      ? night.right === GUESTS_PER_NIGHT
        ? 'A flawless night.'
        : 'Everyone’s secret is safe.'
      : 'Well, now everybody knows.';
    need(result, 'summary').textContent = cleared
      ? `You read ${night.right} of ${GUESTS_PER_NIGHT} guests right and made $${night.tips} in tips. The horse nodded, which seems to be good.`
      : `Three mix-ups in one night and the whole room was looking. You read ${night.right} right and made $${night.tips} before the door closed.`;
    need(result, 'best').textContent = best ? 'That’s your best night for tips.' : `Best night so far: $${save.bestTips}.`;
    const again = need<HTMLButtonElement>(result, 'again');
    again.textContent = cleared ? `Open night ${save.night}` : `Try night ${save.night} again`;
    renderGuestBook();
    show(result);
    again.focus({ preventScroll: true });
  }

  function renderGuestBook(): void {
    setText(need(result, 'met'), `${save.met.length} of ${PATRONS.length}`);
    need(result, 'book').replaceChildren(
      ...PATRONS.map((p) => {
        const met = save.met.includes(p.id);
        const item = document.createElement('li');
        const name = document.createElement('strong');
        const note = document.createElement('span');
        name.textContent = met ? p.name : 'Not met yet';
        note.textContent = met ? p.secretNote : 'Somebody in a coat.';
        item.classList.toggle('is-unmet', !met);
        item.append(name, note);
        return item;
      })
    );
  }

  function renderPanels(): void {
    setText(hudNight, String(night.number));
    setText(hudServed, `${night.served}/${GUESTS_PER_NIGHT}`);
    setText(hudTips, `$${night.tips}`);
    setText(hudStrikes, `${night.strikes}/${MAX_STRIKES}`);
    for (const [i, els] of lanes.entries()) {
      const guest = night.lanes[i] ?? null;
      const waiting = guest?.phase === 'waiting';
      for (const b of els.buttons) b.setAttribute('aria-disabled', String(!waiting));
      els.root.dataset.state = guest?.verdict ?? (waiting ? 'waiting' : 'empty');
      if (guest?.verdict) {
        const said = describe(guest);
        setText(els.text, said.title);
        setText(els.note, said.note);
      } else {
        setText(els.text, waiting ? `“${LINES[guest!.line]}”` : '');
        setText(els.note, '');
      }
      els.bar.style.transform = `scaleX(${waiting ? guest!.patience / guest!.patienceMax : 0})`;
    }
  }

  function renderGuide(): void {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    for (const [i, canvas] of guide.entries()) {
      const w = Math.round(canvas.clientWidth * ratio);
      const h = Math.round(canvas.clientHeight * ratio);
      if (!w || !h) continue;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      const kind = canvas.dataset.fidget as FidgetKind;
      const pair = Math.max((TELLS as readonly string[]).indexOf(kind), (DECOYS as readonly string[]).indexOf(kind));
      const patron = PATRONS[[4, 6, 7, 8][pair] ?? 4]!;
      if (!ctx || !patron) continue;
      const tail = pair === 3;
      const size = h / (tail ? 98 : 46);
      const cycle = ((clock + i * 0.31) % 2.4) / 1.4;
      const fidget = calm ? { kind, t: pair === 0 ? 0.13 : pair === 1 ? 0.25 : 0.5 } : cycle < 1 ? { kind, t: cycle } : null;
      ctx.clearRect(0, 0, w, h);
      drawGuest(
        ctx,
        {
          patron,
          x: w * (tail ? 0.42 : 0.5),
          y: h * (tail ? 0.68 : 0.5) + (tail ? 0 : 34 * size),
          scale: size,
          dir: tail ? -1 : 1,
          fidget,
          drink: null,
          reaction: 0,
          revealed: false,
          startled: false,
          phase: 1
        },
        calm ? 0 : clock
      );
    }
  }

  function frame(nowMs: number): void {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (nowMs - last) / 1000));
    last = nowMs;
    if (paused) return;
    clock += dt;

    if (playing) {
      for (const event of tickNight(night, dt)) {
        if (event.type === 'seated') audio.playDoorChime();
        else if (event.type === 'verdict') react(event.guest);
        else if (event.status === 'horse') {
          audio.setHorse(true);
          audio.playHorseNeigh();
          show(horseEl);
          horseEl.querySelector('button')?.focus({ preventScroll: true });
          live.textContent = 'One more guest. It is a horse.';
        } else if (event.status === 'blown') finish();
      }
      renderPanels();
    }
    stage.draw(night, calm ? 0 : clock, dt);
    if (!intro.hidden) renderGuide();
  }

  function setSound(): void {
    soundBtn.textContent = save.muted ? 'Sound: off' : 'Sound: on';
    soundBtn.setAttribute('aria-pressed', String(!save.muted));
  }

  need(root, 'open').addEventListener('click', open, { signal });
  need(result, 'again').addEventListener('click', open, { signal });
  pauseBtn.addEventListener('click', () => setPaused(!paused), { signal });
  soundBtn.addEventListener('click', () => {
    save.muted = !save.muted;
    audio.unlock();
    audio.setMuted(save.muted);
    storeSave(save);
    setSound();
  }, { signal });
  for (const [i, lane] of lanes.entries()) {
    for (const b of lane.buttons) b.addEventListener('click', () => pour(i, b.dataset.drink as Drink), { signal });
  }
  for (const b of horseEl.querySelectorAll('button')) {
    b.addEventListener('click', () => {
      if (serveHorse(night)) finish();
    }, { signal });
  }
  window.addEventListener('keydown', (e) => {
    if (!playing || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, dialog')) return;
    const key = e.key.toLowerCase();
    if (key === 'p') setPaused(!paused);
    const order = LANE_KEYS[key];
    if (order) pour(...order);
  }, { signal });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) setPaused(true);
  }, { signal });

  setSound();
  need(intro, 'open').textContent = save.night > 1 ? `Open night ${save.night}` : 'Open the café';
  show(intro);
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    abort.abort();
    stage.destroy();
    audio.destroy();
  };
}
