import {
  PRESET_TUNE_BEATS,
  VESSEL_COLORS,
  VESSEL_LABELS,
  generateResidentAnswer,
  type BeatSlot,
  type TinRoofTune,
  type VesselKind,
} from '../sim/life';

export interface TinRoofHooks {
  onSaveTune(tune: TinRoofTune): void | Promise<void>;
  onLeaveOnChime(tune: TinRoofTune): void | Promise<void>;
  onVesselTap?(vessel: VesselKind): void;
  onPlayTune?(beats: TinRoofTune['beats']): void;
  onClose(): void;
}

export interface TinRoofHandle {
  update(tunes: readonly TinRoofTune[]): void;
  dispose(): void;
}

type FourBeats = [BeatSlot, BeatSlot, BeatSlot, BeatSlot];
type PaletteChoice = VesselKind | 'rest';

const VESSEL_ORDER: readonly VesselKind[] = ['mug', 'bucket', 'saucer'];
const BEAT_CYCLE: readonly BeatSlot[] = [null, 'mug', 'bucket', 'saucer'];
const VESSEL_SHAPE_MARKS: Record<VesselKind, string> = {
  mug: '○',
  bucket: '▢',
  saucer: '◇',
};
const PLAYBACK_STEP_MS = 260;
const PULSE_DURATION_MS = 220;
const MAX_TITLE_LENGTH = 48;
const DEFAULT_TUNE_TITLE = 'Roof tune';

let nextTuneSeq = 0;

function makeTuneId(): string {
  nextTuneSeq += 1;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `tune-${crypto.randomUUID()}`.slice(0, 64);
  }
  return `tune-${Date.now()}-${nextTuneSeq}`.slice(0, 64);
}

function makeButton(label: string, className = 'pl-btn pl-btn-small'): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  btn.textContent = label;
  return btn;
}

function sanitizeTitle(raw: string): string {
  const trimmed = raw.trim().slice(0, MAX_TITLE_LENGTH);
  return trimmed || DEFAULT_TUNE_TITLE;
}

function formatBeatText(slot: BeatSlot): string {
  if (slot === null) return 'Rest';
  return `${VESSEL_SHAPE_MARKS[slot]} ${VESSEL_LABELS[slot]}`;
}

function nextCycleSlot(current: BeatSlot): BeatSlot {
  const idx = BEAT_CYCLE.indexOf(current);
  return BEAT_CYCLE[(idx + 1) % BEAT_CYCLE.length];
}

/** Mounts the F02 Tin Roof Orchestra 8-beat call-and-response step sequencer. */
export function mountTinRoof(
  container: HTMLElement,
  options: {
    seed: number;
    rainEnabled: boolean;
    initialTunes: readonly TinRoofTune[];
  },
  hooks: TinRoofHooks,
): TinRoofHandle {
  let disposed = false;
  let playerBeats: FourBeats = [null, null, null, null];
  let activeBrush: PaletteChoice | null = null;
  let dryDayWateringCan = false;
  let savedTunes: TinRoofTune[] = options.initialTunes.map((t) => ({
    ...t,
    beats: [...t.beats] as TinRoofTune['beats'],
  }));

  let playbackTimer: ReturnType<typeof setInterval> | null = null;
  let playbackStep = -1;
  const pulseTimers = new Map<number, ReturnType<typeof setTimeout>>();
  const cleanups: Array<() => void> = [];
  const savedStripCleanups: Array<() => void> = [];

  function on<K extends keyof HTMLElementEventMap>(
    el: HTMLElement,
    type: K,
    handler: (ev: HTMLElementEventMap[K]) => void,
  ): void {
    el.addEventListener(type, handler);
    cleanups.push(() => el.removeEventListener(type, handler));
  }

  // --- Root ---
  const root = document.createElement('section');
  root.className = 'pl-tin-root';
  root.setAttribute('aria-label', 'Tin Roof Orchestra');

  // 1. Header
  const header = document.createElement('div');
  header.className = 'pl-row pl-tin-header';

  const heading = document.createElement('h2');
  heading.className = 'pl-subhead pl-tin-title';
  heading.textContent = 'Tin Roof Orchestra';

  const closeBtn = makeButton('Close', 'pl-btn pl-btn-small pl-tin-close');
  on(closeBtn, 'click', () => {
    stopPlayback();
    hooks.onClose();
  });

  header.append(heading, closeBtn);

  const note = document.createElement('p');
  note.className = 'pl-muted pl-tin-note';
  note.textContent = options.rainEnabled
    ? 'Tap 4 player beats and Robin answers with 4 on the tin roof; works silently with visual pulses.'
    : 'Tap 4 player beats and Robin answers with 4 (dry roof today — watering can optional); works silently with visual pulses.';

  // 2. Vessel selector palette + Dry day watering can toggle
  const paletteRow = document.createElement('div');
  paletteRow.className = 'pl-chip-row pl-tin-palette-row';

  const paletteGroup = document.createElement('div');
  paletteGroup.className = 'pl-chip-row pl-tin-palette';
  paletteGroup.setAttribute('role', 'group');
  paletteGroup.setAttribute('aria-label', 'Vessel selector');

  const paletteButtons = new Map<PaletteChoice, HTMLButtonElement>();
  const paletteChoices: readonly { id: PaletteChoice; label: string; color: string | null }[] = [
    ...VESSEL_ORDER.map((v) => ({
      id: v as PaletteChoice,
      label: `${VESSEL_SHAPE_MARKS[v]} ${VESSEL_LABELS[v]}`,
      color: VESSEL_COLORS[v],
    })),
    { id: 'rest', label: '· Rest', color: null },
  ];

  for (const choice of paletteChoices) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pl-btn pl-btn-small pl-tin-vessel-btn';
    btn.dataset.vessel = choice.id;
    btn.setAttribute('aria-pressed', 'false');

    if (choice.color) {
      const swatch = document.createElement('span');
      swatch.className = 'pl-tin-swatch';
      swatch.setAttribute('aria-hidden', 'true');
      swatch.style.backgroundColor = choice.color;
      btn.append(swatch);
    }

    const labelSpan = document.createElement('span');
    labelSpan.textContent = choice.label;
    btn.append(labelSpan);

    on(btn, 'click', () => {
      activeBrush = activeBrush === choice.id ? null : choice.id;
      if (choice.id !== 'rest') {
        hooks.onVesselTap?.(choice.id);
      }
      syncPalette();
    });

    paletteButtons.set(choice.id, btn);
    paletteGroup.append(btn);
  }

  const wateringBtn = makeButton('Dry day watering can', 'pl-btn pl-btn-small pl-tin-watering-btn');
  wateringBtn.setAttribute('aria-pressed', String(dryDayWateringCan));
  on(wateringBtn, 'click', () => {
    dryDayWateringCan = !dryDayWateringCan;
    wateringBtn.setAttribute('aria-pressed', String(dryDayWateringCan));
  });

  paletteRow.append(paletteGroup, wateringBtn);

  // 3. Accessible 8-beat step grid
  const grid = document.createElement('div');
  grid.className = 'pl-tin-grid';
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', '8-beat tin roof step grid');

  const playerLane = document.createElement('div');
  playerLane.className = 'pl-tin-lane pl-tin-lane-player';
  const playerLaneLabel = document.createElement('span');
  playerLaneLabel.className = 'pl-muted pl-tin-lane-label';
  playerLaneLabel.textContent = 'You (1–4)';
  const playerCellsRow = document.createElement('div');
  playerCellsRow.className = 'pl-chip-row pl-tin-cells';
  playerLane.append(playerLaneLabel, playerCellsRow);

  const answerLane = document.createElement('div');
  answerLane.className = 'pl-tin-lane pl-tin-lane-answer';
  const answerLaneLabel = document.createElement('span');
  answerLaneLabel.className = 'pl-muted pl-tin-lane-label';
  answerLaneLabel.textContent = "Robin's answer (5–8)";
  const answerCellsRow = document.createElement('div');
  answerCellsRow.className = 'pl-chip-row pl-tin-cells';
  answerLane.append(answerLaneLabel, answerCellsRow);

  const beatButtons: HTMLButtonElement[] = [];

  for (let i = 0; i < 8; i++) {
    const isPlayer = i < 4;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = isPlayer
      ? 'pl-btn pl-btn-small pl-tin-beat pl-tin-beat-player'
      : 'pl-btn pl-btn-small pl-tin-beat pl-tin-beat-answer';
    btn.dataset.beatIndex = String(i);
    btn.dataset.owner = isPlayer ? 'player' : 'resident';
    if (!isPlayer) {
      btn.setAttribute('aria-disabled', 'true');
    }

    const numEl = document.createElement('span');
    numEl.className = 'pl-tin-beat-num';
    numEl.textContent = String(i + 1);

    const swatchEl = document.createElement('span');
    swatchEl.className = 'pl-tin-beat-swatch';
    swatchEl.setAttribute('aria-hidden', 'true');

    const slotEl = document.createElement('span');
    slotEl.className = 'pl-tin-beat-label';

    btn.append(numEl, swatchEl, slotEl);

    if (isPlayer) {
      on(btn, 'click', () => {
        activatePlayerBeat(i);
      });
    }

    on(btn, 'keydown', (ev: KeyboardEvent) => {
      if (ev.key === 'ArrowRight') {
        ev.preventDefault();
        const nextIdx = (i + 1) % 8;
        beatButtons[nextIdx]?.focus();
        return;
      }
      if (ev.key === 'ArrowLeft') {
        ev.preventDefault();
        const prevIdx = (i + 7) % 8;
        beatButtons[prevIdx]?.focus();
        return;
      }
      if (!isPlayer) return;

      if (ev.key === '1') {
        ev.preventDefault();
        setPlayerBeat(i, 'mug');
      } else if (ev.key === '2') {
        ev.preventDefault();
        setPlayerBeat(i, 'bucket');
      } else if (ev.key === '3') {
        ev.preventDefault();
        setPlayerBeat(i, 'saucer');
      } else if (ev.key === '0') {
        ev.preventDefault();
        setPlayerBeat(i, null);
      }
    });

    beatButtons.push(btn);
    if (isPlayer) {
      playerCellsRow.append(btn);
    } else {
      answerCellsRow.append(btn);
    }
  }

  grid.append(playerLane, answerLane);

  // 4. Title input + action row
  const titleRow = document.createElement('div');
  titleRow.className = 'pl-row pl-tin-title-row';

  const titleLabel = document.createElement('label');
  titleLabel.className = 'pl-field pl-tin-title-field';
  titleLabel.textContent = 'Tune title';

  const titleInput = document.createElement('input');
  titleInput.type = 'text';
  titleInput.className = 'pl-input pl-tin-title-input';
  titleInput.maxLength = MAX_TITLE_LENGTH;
  titleInput.placeholder = DEFAULT_TUNE_TITLE;
  titleInput.setAttribute('aria-label', 'Tune title');

  titleLabel.append(titleInput);
  titleRow.append(titleLabel);

  const actionRow = document.createElement('div');
  actionRow.className = 'pl-chip-row pl-tin-actions';

  const playBtn = makeButton('Play / Pulse', 'pl-btn pl-tin-play');
  playBtn.setAttribute('aria-pressed', 'false');
  on(playBtn, 'click', () => {
    if (playbackTimer !== null) {
      stopPlayback();
    } else {
      startPlayback();
    }
  });

  const presetBtn = makeButton('Skip to preset', 'pl-btn pl-tin-preset');
  on(presetBtn, 'click', () => {
    playerBeats = [...PRESET_TUNE_BEATS] as FourBeats;
    if (!titleInput.value.trim()) {
      titleInput.value = 'Raindrop preset';
    }
    syncGrid();
    for (let i = 0; i < 4; i++) {
      if (playerBeats[i] !== null) {
        pulseBeat(i);
      }
    }
  });

  const saveBtn = makeButton('Save tune', 'pl-btn pl-btn-primary pl-tin-save');
  on(saveBtn, 'click', () => {
    const tune = buildCurrentTune();
    void hooks.onSaveTune(tune);
  });

  const chimeBtn = makeButton('Leave on chime', 'pl-btn pl-tin-chime');
  on(chimeBtn, 'click', () => {
    const tune = buildCurrentTune();
    void hooks.onLeaveOnChime(tune);
  });

  actionRow.append(playBtn, presetBtn, saveBtn, chimeBtn);

  // 5. Saved tunes mini-strip
  const savedSection = document.createElement('div');
  savedSection.className = 'pl-tin-saved';

  const savedHeading = document.createElement('h3');
  savedHeading.className = 'pl-subhead pl-tin-saved-heading';
  savedHeading.textContent = 'Saved tunes';

  const savedStrip = document.createElement('div');
  savedStrip.className = 'pl-chip-row pl-tin-saved-strip';

  savedSection.append(savedHeading, savedStrip);

  root.append(header, note, paletteRow, grid, titleRow, actionRow, savedSection);
  container.replaceChildren(root);

  // --- Helpers ---

  function getAllBeats(): TinRoofTune['beats'] {
    const answer = generateResidentAnswer(playerBeats, options.seed);
    return [...playerBeats, ...answer] as TinRoofTune['beats'];
  }

  function buildCurrentTune(): TinRoofTune {
    return {
      id: makeTuneId(),
      label: sanitizeTitle(titleInput.value),
      beats: getAllBeats(),
      dryDayWateringCan,
      savedAt: Date.now(),
    };
  }

  function pulseBeat(index: number): void {
    const btn = beatButtons[index];
    if (!btn || disposed) return;
    const prevTimer = pulseTimers.get(index);
    if (prevTimer !== undefined) {
      clearTimeout(prevTimer);
    }
    btn.classList.remove('pl-tin-pulse');
    // Force a class toggle boundary cleanly even in fast/synchronous tests
    btn.classList.add('pl-tin-pulse');
    const timer = setTimeout(() => {
      pulseTimers.delete(index);
      if (!disposed) {
        btn.classList.remove('pl-tin-pulse');
      }
    }, PULSE_DURATION_MS);
    pulseTimers.set(index, timer);
  }

  function clearAllPulses(): void {
    for (const timer of pulseTimers.values()) {
      clearTimeout(timer);
    }
    pulseTimers.clear();
    for (const btn of beatButtons) {
      btn.classList.remove('pl-tin-pulse', 'pl-tin-active');
    }
  }

  function setPlayerBeat(index: number, nextSlot: BeatSlot): void {
    if (index < 0 || index > 3 || disposed) return;
    playerBeats[index] = nextSlot;
    syncGrid();
    pulseBeat(index);
    if (nextSlot !== null) {
      hooks.onVesselTap?.(nextSlot);
    }
  }

  function activatePlayerBeat(index: number): void {
    if (index < 0 || index > 3 || disposed) return;
    let nextSlot: BeatSlot;
    if (activeBrush === null) {
      nextSlot = nextCycleSlot(playerBeats[index]);
    } else if (activeBrush === 'rest') {
      nextSlot = null;
    } else {
      nextSlot = activeBrush;
    }
    setPlayerBeat(index, nextSlot);
  }

  function stopPlayback(): void {
    if (playbackTimer !== null) {
      clearInterval(playbackTimer);
      playbackTimer = null;
    }
    playbackStep = -1;
    playBtn.setAttribute('aria-pressed', 'false');
    for (const btn of beatButtons) {
      btn.classList.remove('pl-tin-active');
    }
  }

  function advancePlaybackStep(): void {
    if (disposed) {
      stopPlayback();
      return;
    }
    playbackStep += 1;
    if (playbackStep >= 8) {
      stopPlayback();
      return;
    }
    const allBeats = getAllBeats();
    for (let i = 0; i < beatButtons.length; i++) {
      beatButtons[i].classList.toggle('pl-tin-active', i === playbackStep);
    }
    if (allBeats[playbackStep] !== null || playbackStep >= 4) {
      pulseBeat(playbackStep);
    }
  }

  function startPlayback(): void {
    if (disposed) return;
    stopPlayback();
    const allBeats = getAllBeats();
    hooks.onPlayTune?.(allBeats);
    playBtn.setAttribute('aria-pressed', 'true');
    playbackStep = -1;
    advancePlaybackStep();
    playbackTimer = setInterval(advancePlaybackStep, PLAYBACK_STEP_MS);
  }

  function syncPalette(): void {
    for (const [choice, btn] of paletteButtons) {
      btn.setAttribute('aria-pressed', String(activeBrush === choice));
    }
  }

  function syncGrid(): void {
    const allBeats = getAllBeats();
    for (let i = 0; i < 8; i++) {
      const btn = beatButtons[i];
      const slot = allBeats[i];
      const ownerLabel = i < 4 ? 'You' : "Robin's answer";
      btn.dataset.vessel = slot ?? 'rest';
      btn.setAttribute('aria-label', `Beat ${i + 1} (${ownerLabel}): ${slot ? VESSEL_LABELS[slot] : 'Rest'}`);
      btn.classList.toggle('pl-tin-filled', slot !== null);

      const swatchEl = btn.querySelector('.pl-tin-beat-swatch') as HTMLElement | null;
      const labelEl = btn.querySelector('.pl-tin-beat-label') as HTMLElement | null;
      if (swatchEl) {
        swatchEl.style.backgroundColor = slot ? VESSEL_COLORS[slot] : 'transparent';
        swatchEl.style.borderColor = slot ? VESSEL_COLORS[slot] : '';
      }
      if (labelEl) {
        labelEl.textContent = formatBeatText(slot);
      }
    }
  }

  function syncSavedStrip(): void {
    for (const cleanup of savedStripCleanups.splice(0)) {
      cleanup();
    }
    if (savedTunes.length === 0) {
      const emptyEl = document.createElement('p');
      emptyEl.className = 'pl-muted pl-tin-empty';
      emptyEl.textContent = 'No saved tunes yet.';
      savedStrip.replaceChildren(emptyEl);
      return;
    }

    const items: HTMLButtonElement[] = [];
    for (const tune of savedTunes) {
      const btn = makeButton(tune.label || DEFAULT_TUNE_TITLE, 'pl-btn pl-btn-small pl-tin-saved-item');
      btn.setAttribute('aria-label', `Load saved tune ${tune.label || DEFAULT_TUNE_TITLE}`);
      const onClick = () => {
        playerBeats = [
          tune.beats[0] ?? null,
          tune.beats[1] ?? null,
          tune.beats[2] ?? null,
          tune.beats[3] ?? null,
        ];
        titleInput.value = (tune.label || DEFAULT_TUNE_TITLE).slice(0, MAX_TITLE_LENGTH);
        dryDayWateringCan = Boolean(tune.dryDayWateringCan);
        wateringBtn.setAttribute('aria-pressed', String(dryDayWateringCan));
        syncGrid();
        startPlayback();
      };
      btn.addEventListener('click', onClick);
      savedStripCleanups.push(() => btn.removeEventListener('click', onClick));
      items.push(btn);
    }
    savedStrip.replaceChildren(...items);
  }

  // Initial sync
  syncPalette();
  syncGrid();
  syncSavedStrip();

  return {
    update(tunes: readonly TinRoofTune[]) {
      if (disposed) return;
      savedTunes = tunes.map((t) => ({
        ...t,
        beats: [...t.beats] as TinRoofTune['beats'],
      }));
      syncSavedStrip();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stopPlayback();
      clearAllPulses();
      for (const cleanup of savedStripCleanups.splice(0)) {
        cleanup();
      }
      for (const cleanup of cleanups.splice(0)) {
        cleanup();
      }
      container.replaceChildren();
    },
  };
}
