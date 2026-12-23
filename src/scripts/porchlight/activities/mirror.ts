import { REST_POSE } from '../motion';
import { renderCharacter } from '../art/rig/render';
import { portraitButton } from './portraits';
import type { ExpressionId, LightKey } from '../art/rig/face';
import { solveSkeleton, type Facing, type PoseKind } from '../art/rig/skeleton';
import {
  BACK_HAIR_STYLES,
  BOTTOM_STYLES,
  BROW_SHAPES,
  CHARACTER_PRESETS,
  CHEST_PRINT_KINDS,
  CLOTH_SWATCHES,
  COVERING_STYLES,
  CROWN_HAIR_STYLES,
  EYEWEAR_STYLES,
  EYE_SHAPES,
  EYE_SWATCHES,
  FACE_MARK_KINDS,
  FACE_SHAPES,
  FACIAL_HAIR_STYLES,
  FRONT_HAIR_STYLES,
  HABIT_KINDS,
  HAIR_SWATCHES,
  HAIR_CUTS, applyCut, SKIN_UNDERTONES, BUILD_TUNING,
  ONE_PIECES, ACCESSORIES, FABRICS, OUTFIT_SLOTS, CADENCES, GREETINGS, LAUGHS,
  type WardrobeRecipe,
  type FaceTuning, type HairTuning,
  HEARING_AID_SIDES,
  LOCK_CATEGORIES,
  MOUTH_SHAPES,
  NOSE_SHAPES,
  OUTERWEAR_STYLES,
  POCKET_PATCH_KINDS,
  POSTURE_KINDS,
  SHOE_STYLES,
  SIDE_HAIR_STYLES,
  SKIN_SWATCHES,
  TOP_STYLES,
  applyPresetWithLocks,
  cloneAppearance,
  shuffleAppearance,
  type AppearanceRecipe,
  type CharacterPresetId,
  type FaceMark,
  type FaceMarkKind,
  type LockCategory,
  type SavedLook,
} from '../sim/appearance';
import type { LoafRecipe } from '../sim/types';

export interface MirrorHooks {
  initialAppearance: AppearanceRecipe;
  initialDraft?: AppearanceRecipe | null;
  savedLooks: readonly SavedLook[];
  loafMark?: LoafRecipe | null;
  seed?: number;
  onApply(appearance: AppearanceRecipe): void | Promise<void>;
  onDraftChange(draft: AppearanceRecipe): void | Promise<void>;
  onDiscardDraft(): void | Promise<void>;
  onSaveLook(label: string, appearance: AppearanceRecipe): void | Promise<void>;
  onDeleteLook(lookId: string): void | Promise<void>;
  onClose(): void;
}

export interface MirrorHandle {
  updateSavedLooks(looks: readonly SavedLook[]): void;
  dispose(): void;
}

type MirrorTabId = 'presets' | 'build' | 'face' | 'hair' | 'details' | 'wardrobe' | 'mannerism';
type StudioLightKey = Extract<LightKey, 'dawn' | 'dusk' | 'night'>;
type StudioMoodId = Extract<ExpressionId, 'calm' | 'warm_smile' | 'focused'> | 'laugh';

const PREVIEW_WIDTH = 240;
const PREVIEW_HEIGHT = 320;
const MAX_UNDO_HISTORY = 20;
const MAX_FACE_MARKS = 8;
const DRAFT_DEBOUNCE_MS = 120;

const POSE_OPTIONS: readonly { value: PoseKind; label: string }[] = [
  { value: 'standing', label: 'Stand' },
  { value: 'seated', label: 'Sit' },
  { value: 'walking', label: 'Walk' },
  { value: 'reaching', label: 'Reach' },
  { value: 'greeting', label: 'Greet' },
];

const FACING_OPTIONS: readonly { value: Facing; label: string }[] = [
  { value: 'front', label: 'Front' },
  { value: 'three_quarter_right', label: '3/4 R' },
  { value: 'three_quarter_left', label: '3/4 L' },
  { value: 'back', label: 'Back' },
];

const LIGHT_OPTIONS: readonly { value: StudioLightKey; label: string }[] = [
  { value: 'dawn', label: 'Dawn' },
  { value: 'dusk', label: 'Dusk' },
  { value: 'night', label: 'Night' },
];

const MOOD_OPTIONS: readonly { value: StudioMoodId; label: string }[] = [
  { value: 'calm', label: 'Calm' },
  { value: 'warm_smile', label: 'Smile' },
  { value: 'focused', label: 'Focus' },
  { value: 'laugh', label: 'Laugh' },
];

const TAB_DEFS: readonly { id: MirrorTabId; label: string }[] = [
  { id: 'presets', label: 'Presets' },
  { id: 'build', label: 'Shape' },
  { id: 'face', label: 'Face' },
  { id: 'hair', label: 'Hair' },
  { id: 'details', label: 'Details' },
  { id: 'wardrobe', label: 'Clothes' },
  { id: 'mannerism', label: 'Habits & Looks' },
];

const LOCK_LABELS: Record<LockCategory, string> = {
  build: 'Build',
  face: 'Face',
  hair: 'Hair',
  details: 'Details',
  wardrobe: 'Clothes',
  mannerism: 'Habits',
};

const TOKEN_LABELS: Record<string, string> = {
  none: 'None',
  test_sun_text: 'Sun text',
  sun_emblem: 'Sun emblem',
  loaf_mark: 'Loaf mark',
  rising_sun: 'Rising sun',
  soft_arch: 'Soft arch',
  high_arch: 'High arch',
  warm_smile: 'Warm smile',
  side_bangs: 'Side bangs',
  high_bun: 'High bun',
  parted_crown: 'Parted crown',
  short_crop: 'Short crop',
  long_braids: 'Long braids',
  coils_halo: 'Coils halo',
  short_taper: 'Short taper',
  full_beard: 'Full beard',
  round_wire: 'Round wire',
  cat_eye: 'Cat eye',
  square_tortoise: 'Square tortoise',
  half_moon: 'Half moon',
  sun_hat: 'Sun hat',
  pleated_skirt: 'Pleated skirt',
  work_trousers: 'Work trousers',
  wide_pants: 'Wide pants',
  layered_coat: 'Layered coat',
  lace_boots: 'Lace boots',
  garden_clogs: 'Garden clogs',
};

const STUDIO_BACKDROPS: Record<
  StudioLightKey,
  { inner: string; outer: string; glow: string; floor: string }
> = {
  dawn: {
    inner: '#6a4b52',
    outer: '#3a2934',
    glow: 'rgba(255, 206, 152, 0.24)',
    floor: 'rgba(42, 24, 34, 0.34)',
  },
  dusk: {
    inner: '#593d47',
    outer: '#2f202a',
    glow: 'rgba(255, 192, 119, 0.22)',
    floor: 'rgba(34, 19, 28, 0.42)',
  },
  night: {
    inner: '#333049',
    outer: '#191727',
    glow: 'rgba(255, 194, 120, 0.18)',
    floor: 'rgba(14, 12, 24, 0.52)',
  },
};

function formatToken(token: string): string {
  const mapped = TOKEN_LABELS[token];
  if (mapped) return mapped;
  const spaced = token.replace(/_/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function makeButton(label: string, className = 'pl-mirror-btn'): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  btn.textContent = label;
  return btn;
}

function paintStudioBackdrop(ctx: CanvasRenderingContext2D, lightKey: StudioLightKey): void {
  const palette = STUDIO_BACKDROPS[lightKey];
  const grad = ctx.createRadialGradient(
    PREVIEW_WIDTH * 0.5,
    PREVIEW_HEIGHT * 0.42,
    24,
    PREVIEW_WIDTH * 0.5,
    PREVIEW_HEIGHT * 0.48,
    PREVIEW_HEIGHT * 0.72,
  );
  grad.addColorStop(0, palette.inner);
  grad.addColorStop(1, palette.outer);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, PREVIEW_WIDTH, PREVIEW_HEIGHT);

  const halo = ctx.createRadialGradient(
    PREVIEW_WIDTH * 0.5,
    PREVIEW_HEIGHT * 0.36,
    8,
    PREVIEW_WIDTH * 0.5,
    PREVIEW_HEIGHT * 0.36,
    125,
  );
  halo.addColorStop(0, palette.glow);
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, PREVIEW_WIDTH, PREVIEW_HEIGHT);

  ctx.fillStyle = palette.floor;
  ctx.beginPath();
  ctx.ellipse(PREVIEW_WIDTH * 0.5, 305, 52, 9, 0, 0, Math.PI * 2);
  ctx.fill();
}

function isSameColor(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * Mounts the accessible Mirror appearance studio inside `root`.
 */
export function mountMirror(root: HTMLElement, hooks: MirrorHooks): MirrorHandle {
  const cleanups: Array<() => void> = [];
  let disposed = false;

  let current: AppearanceRecipe = cloneAppearance(hooks.initialDraft ?? hooks.initialAppearance);
  let savedLooks: SavedLook[] = hooks.savedLooks.map((look) => ({
    ...look,
    appearance: cloneAppearance(look.appearance),
  }));

  const undoStack: AppearanceRecipe[] = [];
  const redoStack: AppearanceRecipe[] = [];
  const locks = new Set<LockCategory>();

  let pose: PoseKind = 'standing';
  let facing: Facing = 'front';
  let lightKey: StudioLightKey = 'dusk';
  let expression: StudioMoodId = 'warm_smile';
  let compareOriginal = false;
  let activeTab: MirrorTabId = 'presets';
  let linkEyesAndBrows = true;
  let shuffleCalls = 0;
  let markSeq = 0;
  let lastSliderGroup: string | null = null;
  let draftTimer: ReturnType<typeof setTimeout> | null = null;
  let draftDirty = false;

  function listen<K extends keyof HTMLElementEventMap>(
    target: HTMLElement,
    type: K,
    handler: (event: HTMLElementEventMap[K]) => void,
  ): void {
    target.addEventListener(type, handler);
    cleanups.push(() => target.removeEventListener(type, handler));
  }

  function clearDraftTimer(): void {
    if (draftTimer !== null) {
      clearTimeout(draftTimer);
      draftTimer = null;
    }
  }

  function flushDraftSave(): void {
    clearDraftTimer();
    if (!draftDirty || disposed) return;
    draftDirty = false;
    void hooks.onDraftChange(cloneAppearance(current));
  }

  function scheduleDraftSave(): void {
    draftDirty = true;
    clearDraftTimer();
    draftTimer = setTimeout(() => {
      draftTimer = null;
      if (disposed || !draftDirty) return;
      draftDirty = false;
      void hooks.onDraftChange(cloneAppearance(current));
    }, DRAFT_DEBOUNCE_MS);
  }

  function pushUndoSnapshot(snapshot: AppearanceRecipe): void {
    undoStack.push(cloneAppearance(snapshot));
    if (undoStack.length > MAX_UNDO_HISTORY) {
      undoStack.shift();
    }
    redoStack.length = 0;
  }

  function applyDiscreteMutation(mutator: (draft: AppearanceRecipe) => void): void {
    if (disposed) return;
    lastSliderGroup = null;
    pushUndoSnapshot(current);
    const next = cloneAppearance(current);
    mutator(next);
    next.customized = true;
    current = next;
    scheduleDraftSave();
    syncAll();
  }

  function applySliderMutation(groupKey: string, mutator: (draft: AppearanceRecipe) => void): void {
    if (disposed) return;
    if (lastSliderGroup !== groupKey) {
      pushUndoSnapshot(current);
      lastSliderGroup = groupKey;
    }
    const next = cloneAppearance(current);
    mutator(next);
    next.customized = true;
    current = next;
    scheduleDraftSave();
    syncAll();
  }

  // --- Root layout ---
  const mirrorEl = document.createElement('section');
  mirrorEl.className = 'pl-mirror';
  mirrorEl.setAttribute('aria-label', 'Mirror appearance studio');

  const layoutEl = document.createElement('div');
  layoutEl.className = 'pl-mirror-layout';

  // --- Left: Live Preview Panel ---
  const previewCol = document.createElement('div');
  previewCol.className = 'pl-mirror-preview';

  const canvas = document.createElement('canvas');
  canvas.className = 'pl-mirror-canvas';
  const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
  canvas.width = PREVIEW_WIDTH * dpr;
  canvas.height = PREVIEW_HEIGHT * dpr;
  canvas.style.width = `${PREVIEW_WIDTH}px`;
  canvas.style.height = `${PREVIEW_HEIGHT}px`;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Live character mirror preview');

  const previewSyncers: Array<() => void> = [];

  function makePreviewChipRow<T extends string>(
    labelText: string,
    options: readonly { value: T; label: string }[],
    getActive: () => T,
    onSelect: (value: T) => void,
  ): HTMLDivElement {
    const row = document.createElement('div');
    row.className = 'pl-mirror-row';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', labelText);

    const buttons = new Map<T, HTMLButtonElement>();
    for (const opt of options) {
      const btn = makeButton(opt.label);
      btn.setAttribute('aria-pressed', 'false');
      listen(btn, 'click', () => {
        if (disposed) return;
        onSelect(opt.value);
        syncPreviewControls();
        renderPreview();
      });
      buttons.set(opt.value, btn);
      row.append(btn);
    }

    previewSyncers.push(() => {
      const active = getActive();
      for (const [val, btn] of buttons) {
        btn.setAttribute('aria-pressed', String(val === active));
      }
    });

    return row;
  }

  const poseRow = makePreviewChipRow('Preview pose', POSE_OPTIONS, () => pose, (v) => {
    pose = v;
  });
  const facingRow = makePreviewChipRow('Preview turn', FACING_OPTIONS, () => facing, (v) => {
    facing = v;
  });
  const lightRow = makePreviewChipRow('Preview light', LIGHT_OPTIONS, () => lightKey, (v) => {
    lightKey = v;
  });
  const moodRow = makePreviewChipRow('Preview mood', MOOD_OPTIONS, () => expression, (v) => {
    expression = v;
  });

  const compareRow = document.createElement('div');
  compareRow.className = 'pl-mirror-row';
  const compareBtn = makeButton('Compare');
  compareBtn.setAttribute('aria-pressed', 'false');
  listen(compareBtn, 'click', () => {
    if (disposed) return;
    compareOriginal = !compareOriginal;
    syncPreviewControls();
    renderPreview();
  });
  compareRow.append(compareBtn);

  previewSyncers.push(() => {
    compareBtn.setAttribute('aria-pressed', String(compareOriginal));
    compareBtn.title = compareOriginal
      ? 'Showing original appearance'
      : 'Compare with original appearance';
  });

  previewCol.append(canvas, poseRow, facingRow, lightRow, moodRow, compareRow);

  // --- Right: Controls Column ---
  const controlsCol = document.createElement('div');
  controlsCol.className = 'pl-mirror-controls';

  // Top utility bar: Undo / Redo / Shuffle + Category locks
  const utilityRow = document.createElement('div');
  utilityRow.className = 'pl-mirror-row';

  const undoBtn = makeButton('Undo');
  const redoBtn = makeButton('Redo');
  const shuffleBtn = makeButton('Shuffle');

  listen(undoBtn, 'click', () => {
    if (disposed || undoStack.length === 0) return;
    lastSliderGroup = null;
    redoStack.push(cloneAppearance(current));
    if (redoStack.length > MAX_UNDO_HISTORY) redoStack.shift();
    const prev = undoStack.pop();
    if (!prev) return;
    current = prev;
    scheduleDraftSave();
    syncAll();
  });

  listen(redoBtn, 'click', () => {
    if (disposed || redoStack.length === 0) return;
    lastSliderGroup = null;
    undoStack.push(cloneAppearance(current));
    if (undoStack.length > MAX_UNDO_HISTORY) undoStack.shift();
    const next = redoStack.pop();
    if (!next) return;
    current = next;
    scheduleDraftSave();
    syncAll();
  });

  listen(shuffleBtn, 'click', () => {
    if (disposed) return;
    lastSliderGroup = null;
    pushUndoSnapshot(current);
    const seed = hooks.seed ?? 17;
    const res = shuffleAppearance(current, locks, seed, shuffleCalls);
    shuffleCalls = Math.max(res.nextCalls, shuffleCalls + 1);
    current = res.appearance;
    scheduleDraftSave();
    syncAll();
  });

  utilityRow.append(undoBtn, redoBtn, shuffleBtn);

  const locksRow = document.createElement('div');
  locksRow.className = 'pl-mirror-locks';
  locksRow.setAttribute('role', 'group');
  locksRow.setAttribute('aria-label', 'Category locks');

  const lockLabel = document.createElement('span');
  lockLabel.className = 'pl-mirror-label';
  lockLabel.textContent = 'Locks';
  locksRow.append(lockLabel);

  const lockButtons = new Map<LockCategory, HTMLButtonElement>();
  for (const cat of LOCK_CATEGORIES) {
    const btn = makeButton(LOCK_LABELS[cat]);
    btn.setAttribute('aria-pressed', 'false');
    listen(btn, 'click', () => {
      if (disposed) return;
      if (locks.has(cat)) {
        locks.delete(cat);
      } else {
        locks.add(cat);
      }
      syncUtilityBar();
    });
    lockButtons.set(cat, btn);
    locksRow.append(btn);
  }

  // Subtabs
  const tabsRow = document.createElement('div');
  tabsRow.className = 'pl-mirror-tabs';
  tabsRow.setAttribute('role', 'tablist');
  tabsRow.setAttribute('aria-label', 'Appearance categories');

  const tabButtons = new Map<MirrorTabId, HTMLButtonElement>();
  for (const tab of TAB_DEFS) {
    const btn = makeButton(tab.label);
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(tab.id === activeTab));
    listen(btn, 'click', () => {
      if (disposed || activeTab === tab.id) return;
      activeTab = tab.id;
      syncTabs();
      renderPreview();
    });
    tabButtons.set(tab.id, btn);
    tabsRow.append(btn);
  }

  const panelHost = document.createElement('div');
  panelHost.className = 'pl-mirror-panel';
  panelHost.setAttribute('role', 'tabpanel');

  // --- Shared control builders for subtab panels ---
  const panelSyncers = new Map<MirrorTabId, Array<() => void>>();
  function registerSync(tab: MirrorTabId, fn: () => void): void {
    const list = panelSyncers.get(tab) ?? [];
    list.push(fn);
    panelSyncers.set(tab, list);
  }

  function makeSelectControl<T extends string>(
    tab: MirrorTabId,
    labelText: string,
    options: readonly T[],
    getVal: () => T,
    setVal: (draft: AppearanceRecipe, value: T) => void,
    formatOption: (value: T) => string = formatToken,
  ): HTMLLabelElement {
    const label = document.createElement('label');
    label.className = 'pl-mirror-label';
    label.textContent = labelText;

    const select = document.createElement('select');
    select.className = 'pl-mirror-select';
    for (const optVal of options) {
      const opt = document.createElement('option');
      opt.value = optVal;
      opt.textContent = formatOption(optVal);
      select.append(opt);
    }

    listen(select, 'change', () => {
      const value = select.value as T;
      applyDiscreteMutation((draft) => setVal(draft, value));
    });

    registerSync(tab, () => {
      const val = getVal();
      if (select.value !== val) {
        select.value = val;
      }
    });

    label.append(select);
    return label;
  }

  function makeSliderControl(
    tab: MirrorTabId,
    groupKey: string,
    labelText: string,
    min: number,
    max: number,
    step: number,
    getVal: () => number,
    setVal: (draft: AppearanceRecipe, value: number) => void,
  ): HTMLLabelElement {
    const label = document.createElement('label');
    label.className = 'pl-mirror-label';

    const caption = document.createElement('span');
    caption.textContent = labelText;

    const input = document.createElement('input');
    input.type = 'range';
    input.className = 'pl-mirror-slider';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);

    listen(input, 'input', () => {
      const parsed = Number(input.value);
      if (!Number.isFinite(parsed)) return;
      applySliderMutation(groupKey, (draft) => setVal(draft, parsed));
    });

    const resetGroup = () => {
      if (lastSliderGroup === groupKey) {
        lastSliderGroup = null;
      }
    };
    listen(input, 'change', resetGroup);
    listen(input, 'blur', resetGroup);

    registerSync(tab, () => {
      const val = getVal();
      const formatted = val.toFixed(2);
      if (input.value !== formatted && Number(input.value) !== val) {
        input.value = String(val);
      }
      caption.textContent = `${labelText}: ${formatted}`;
    });

    label.append(caption, input);
    return label;
  }

  function makeSwatchGroup(
    tab: MirrorTabId,
    labelText: string,
    swatches: readonly { hex: string; label: string }[],
    isActive: (swatch: { hex: string; label: string }, index: number) => boolean,
    onPick: (draft: AppearanceRecipe, swatch: { hex: string; label: string }, index: number) => void,
  ): HTMLDivElement {
    const wrapper = document.createElement('div');
    wrapper.className = 'pl-mirror-label';
    wrapper.textContent = labelText;

    const row = document.createElement('div');
    row.className = 'pl-mirror-swatches';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', labelText);

    const buttons: HTMLButtonElement[] = [];
    swatches.forEach((swatch, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pl-mirror-swatch';
      btn.style.backgroundColor = swatch.hex;
      btn.title = swatch.label;
      btn.setAttribute('aria-label', swatch.label);
      btn.setAttribute('aria-pressed', 'false');
      listen(btn, 'click', () => {
        applyDiscreteMutation((draft) => onPick(draft, swatch, idx));
      });
      buttons.push(btn);
      row.append(btn);
    });

    registerSync(tab, () => {
      swatches.forEach((swatch, idx) => {
        buttons[idx].setAttribute('aria-pressed', String(isActive(swatch, idx)));
      });
    });

    wrapper.append(row);
    return wrapper;
  }

  function makeChipSelectRow<T extends string>(
    tab: MirrorTabId,
    labelText: string,
    options: readonly T[],
    getVal: () => T,
    setVal: (draft: AppearanceRecipe, value: T) => void,
  ): HTMLDivElement {
    const wrapper = document.createElement('div');
    wrapper.className = 'pl-mirror-label';
    wrapper.textContent = labelText;

    const row = document.createElement('div');
    row.className = 'pl-mirror-row';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', labelText);

    const buttons = new Map<T, HTMLButtonElement>();
    for (const opt of options) {
      const btn = makeButton(formatToken(opt));
      btn.setAttribute('aria-pressed', 'false');
      listen(btn, 'click', () => {
        applyDiscreteMutation((draft) => setVal(draft, opt));
      });
      buttons.set(opt, btn);
      row.append(btn);
    }

    registerSync(tab, () => {
      const active = getVal();
      for (const [opt, btn] of buttons) {
        btn.setAttribute('aria-pressed', String(opt === active));
      }
    });

    wrapper.append(row);
    return wrapper;
  }

  // --- Panel 1: Presets ---
  const presetsPanel = document.createElement('div');
  presetsPanel.className = 'pl-portrait-grid';
  presetsPanel.setAttribute('role', 'group');
  presetsPanel.setAttribute('aria-label', 'Starting portraits');
  const presetButtons = new Map<CharacterPresetId, HTMLButtonElement>();
  for (const preset of CHARACTER_PRESETS) {
    const btn = portraitButton(preset);
    listen(btn, 'click', () => {
      if (disposed) return;
      lastSliderGroup = null;
      pushUndoSnapshot(current);
      current = applyPresetWithLocks(current, preset.id, locks);
      scheduleDraftSave();
      syncAll();
    });
    presetButtons.set(preset.id, btn);
    presetsPanel.append(btn);
  }
  registerSync('presets', () => {
    for (const [id, btn] of presetButtons) {
      btn.setAttribute('aria-pressed', String(current.presetId === id));
    }
  });

  // --- Panel 2: Build ---
  const buildPanel = document.createElement('div');
  buildPanel.className = 'pl-mirror-controls';
  buildPanel.append(
    makeSliderControl('build', 'build-height', 'Height', 0, 1, 0.02, () => current.build.height, (d, v) => {
      d.build.height = v;
    }),
    makeSliderControl('build', 'build-width', 'Shoulders', 0, 1, 0.02, () => current.build.width, (d, v) => {
      d.build.width = v;
    }),
    makeSliderControl('build', 'build-belly', 'Belly', 0, 1, 0.02, () => current.build.belly, (d, v) => {
      d.build.belly = v;
    }),
    makeSliderControl('build', 'build-limbs', 'Limb length', 0, 1, 0.02, () => current.build.limbLength, (d, v) => {
      d.build.limbLength = v;
    }),
    makeSliderControl('build', 'build-head', 'Head', 0, 1, 0.02, () => current.build.headScale, (d, v) => {
      d.build.headScale = v;
    }),
    makeSliderControl('build', 'build-hips', 'Hips', 0, 1, 0.02, () => current.build.hipWidth, (d, v) => {
      d.build.hipWidth = v;
    }),
  );

  const buildLabels = ['Torso length', 'Chest', 'Waist', 'Limb fullness', 'Hand size', 'Foot size'];
  buildPanel.append(...BUILD_TUNING.map((key, index) => makeSliderControl(
    'build', key, buildLabels[index], 0, 1, 0.02,
    () => current.build[key] ?? 0.5, (d, v) => { d.build[key] = v; },
  )));

  // --- Panel 3: Face ---
  const facePanel = document.createElement('div');
  facePanel.className = 'pl-mirror-controls';

  function fineControls(title: string, ...controls: HTMLElement[]) {
    const details = document.createElement('details');
    details.className = 'pl-mirror-fine';
    const summary = document.createElement('summary');
    summary.textContent = title;
    details.append(summary, ...controls);
    return details;
  }

  function faceControl(key: FaceTuning, label: string) {
    return makeSliderControl('face', key, label, 0, 1, 0.02,
      () => current.face[key] ?? (key === 'smileLines' ? current.face.age : 0.5),
      (d, value) => { d.face[key] = value; });
  }

  function hairControl(key: HairTuning, label: string, fallback = 0.5, tab: MirrorTabId = 'hair') {
    return makeSliderControl(tab, key, label, 0, 1, 0.02, () => current.hair[key] ?? fallback,
      (d, value) => { d.hair[key] = value; });
  }

  function teeth(key: 'upperTeeth' | 'gapTooth', label: string) {
    const button = makeButton(label);
    listen(button, 'click', () => applyDiscreteMutation(d => {
      d.face[key] = !d.face[key];
      if (d.face.gapTooth && key === 'gapTooth') d.face.upperTeeth = true;
      if (!d.face.upperTeeth) d.face.gapTooth = false;
    }));
    registerSync('face', () => button.setAttribute('aria-pressed', String(!!current.face[key])));
    return button;
  }

  const eyeSwatchesMeta = EYE_SWATCHES.map((hex, i) => ({
    hex,
    label: `Eye color ${i + 1}`,
  }));

  const linkRow = document.createElement('label');
  linkRow.className = 'pl-mirror-row';
  const linkCheckbox = document.createElement('input');
  linkCheckbox.type = 'checkbox';
  linkCheckbox.checked = linkEyesAndBrows;
  const linkText = document.createElement('span');
  linkText.className = 'pl-mirror-label';
  linkText.textContent = 'Link left and right eyes and brows';
  linkRow.append(linkCheckbox, linkText);

  const eyeTiltLinked = makeSliderControl(
    'face',
    'face-eye-tilt',
    'Eye tilt',
    -1,
    1,
    0.05,
    () => current.face.eyeTiltL,
    (d, v) => {
      d.face.eyeTiltL = v;
      d.face.eyeTiltR = v;
    },
  );
  const eyeTiltL = makeSliderControl(
    'face',
    'face-eye-tilt-l',
    'Eye tilt L',
    -1,
    1,
    0.05,
    () => current.face.eyeTiltL,
    (d, v) => {
      d.face.eyeTiltL = v;
    },
  );
  const eyeTiltR = makeSliderControl(
    'face',
    'face-eye-tilt-r',
    'Eye tilt R',
    -1,
    1,
    0.05,
    () => current.face.eyeTiltR,
    (d, v) => {
      d.face.eyeTiltR = v;
    },
  );

  const browOffsetLinked = makeSliderControl(
    'face',
    'face-brow-offset',
    'Brow offset',
    -1,
    1,
    0.05,
    () => current.face.browOffsetL,
    (d, v) => {
      d.face.browOffsetL = v;
      d.face.browOffsetR = v;
    },
  );
  const browOffsetL = makeSliderControl(
    'face',
    'face-brow-offset-l',
    'Brow offset L',
    -1,
    1,
    0.05,
    () => current.face.browOffsetL,
    (d, v) => {
      d.face.browOffsetL = v;
    },
  );
  const browOffsetR = makeSliderControl(
    'face',
    'face-brow-offset-r',
    'Brow offset R',
    -1,
    1,
    0.05,
    () => current.face.browOffsetR,
    (d, v) => {
      d.face.browOffsetR = v;
    },
  );

  listen(linkCheckbox, 'change', () => {
    linkEyesAndBrows = linkCheckbox.checked;
    if (linkEyesAndBrows) {
      applyDiscreteMutation((d) => {
        d.face.eyeColorRight = d.face.eyeColor;
        d.face.eyeTiltR = d.face.eyeTiltL;
        d.face.browOffsetR = d.face.browOffsetL;
      });
    } else {
      syncTabs();
    }
  });

  registerSync('face', () => {
    linkCheckbox.checked = linkEyesAndBrows;
    eyeTiltLinked.hidden = !linkEyesAndBrows;
    eyeTiltL.hidden = linkEyesAndBrows;
    eyeTiltR.hidden = linkEyesAndBrows;
    browOffsetLinked.hidden = !linkEyesAndBrows;
    browOffsetL.hidden = linkEyesAndBrows;
    browOffsetR.hidden = linkEyesAndBrows;
  });

  const otherEye = makeSwatchGroup('face', 'Right iris', eyeSwatchesMeta,
    s => isSameColor(current.face.eyeColorRight, s.hex), (d, s) => { d.face.eyeColorRight = s.hex; });
  registerSync('face', () => { otherEye.hidden = linkEyesAndBrows; });

  // Face marks controls
  let markIndex = 0;
  const markRow = document.createElement('div');
  markRow.className = 'pl-mirror-row';
  const markKindSelect = document.createElement('select');
  markKindSelect.className = 'pl-mirror-select';
  markKindSelect.setAttribute('aria-label', 'Mark kind');
  for (const kind of FACE_MARK_KINDS) {
    const opt = document.createElement('option');
    opt.value = kind;
    opt.textContent = formatToken(kind);
    markKindSelect.append(opt);
  }

  const markSideSelect = document.createElement('select');
  markSideSelect.className = 'pl-mirror-select';
  markSideSelect.setAttribute('aria-label', 'Mark side');
  for (const side of ['left', 'right', 'both'] as const) {
    const opt = document.createElement('option');
    opt.value = side;
    opt.textContent = formatToken(side);
    markSideSelect.append(opt);
  }

  const addMarkBtn = makeButton('Add mark');
  const clearMarksBtn = makeButton('Clear marks');
  const marksStatus = document.createElement('span');
  marksStatus.className = 'pl-mirror-label';

  listen(addMarkBtn, 'click', () => {
    if (disposed || current.face.marks.length >= MAX_FACE_MARKS) return;
    const kind = markKindSelect.value as FaceMarkKind;
    const side = markSideSelect.value as FaceMark['side'];
    const x = side === 'left' ? -0.34 : side === 'right' ? 0.34 : 0;
    const y = kind === 'freckles' || kind === 'blush' ? 0.18 : 0.12;
    while (current.face.marks.some(m => m.id === `mark-${markSeq + 1}-${kind}`)) markSeq++;
    markIndex = current.face.marks.length;
    const newMark: FaceMark = {
      id: `mark-${++markSeq}-${kind}`,
      kind,
      x,
      y,
      scale: 1,
      side,
    };
    applyDiscreteMutation((d) => {
      d.face.marks.push(newMark);
    });
  });

  listen(clearMarksBtn, 'click', () => {
    if (disposed || current.face.marks.length === 0) return;
    applyDiscreteMutation((d) => {
      d.face.marks = [];
    });
  });

  registerSync('face', () => {
    const count = current.face.marks.length;
    addMarkBtn.disabled = count >= MAX_FACE_MARKS;
    clearMarksBtn.disabled = count === 0;
    marksStatus.textContent =
      count === 0
        ? 'No marks'
        : `${count} mark${count === 1 ? '' : 's'}: ${current.face.marks
            .map((m) => `${formatToken(m.kind)} (${m.side})`)
            .join(', ')}`;
  });

  markRow.append(markKindSelect, markSideSelect, addMarkBtn, clearMarksBtn);

  const markEdit = document.createElement('div');
  markEdit.className = 'pl-mirror-controls';
  const markIndexSelect = document.createElement('select');
  markIndexSelect.className = 'pl-mirror-select';
  markIndexSelect.setAttribute('aria-label', 'Edit mark');
  listen(markIndexSelect, 'change', () => {
    markIndex = markIndexSelect.selectedIndex;
    lastSliderGroup = null;
    syncTabs();
  });
  let markList = '';
  registerSync('face', () => {
    const marks = current.face.marks;
    markIndex = Math.max(0, Math.min(markIndex, marks.length - 1));
    markEdit.hidden = marks.length === 0;
    const names = marks.map((m, i) => `${i + 1}. ${formatToken(m.kind)}`);
    if (names.join() !== markList) {
      markList = names.join();
      markIndexSelect.replaceChildren(...names.map(name => new Option(name)));
    }
    markIndexSelect.selectedIndex = markIndex;
  });
  function markSlider(key: 'x' | 'y' | 'scale' | 'rotation', label: string, min: number, max: number, step: number) {
    return makeSliderControl('face', 'mark-' + key, label, min, max, step,
      () => {
        const value = current.face.marks[markIndex]?.[key] ?? (key === 'scale' ? 1 : 0);
        return key === 'x' ? Math.abs(value) : value;
      },
      (draft, value) => { draft.face.marks[markIndex][key] = value; });
  }
  const removeMark = makeButton('Remove selected mark');
  listen(removeMark, 'click', () => applyDiscreteMutation(d => { d.face.marks.splice(markIndex, 1); }));
  markEdit.append(markIndexSelect,
    makeChipSelectRow('face', 'Show on', ['left', 'right', 'both'] as const,
      () => current.face.marks[markIndex]?.side ?? 'both', (d, v) => { d.face.marks[markIndex].side = v; }),
    markSlider('x', 'Distance from center', 0, 0.84, 0.02),
    markSlider('y', 'Vertical position', -0.82, 0.82, 0.02),
    markSlider('scale', 'Mark size', 0.5, 1.8, 0.05),
    markSlider('rotation', 'Rotation in degrees', -180, 180, 5), removeMark);
  facePanel.append(
    makeSelectControl('face', 'Face shape', FACE_SHAPES, () => current.face.shape, (d, v) => { d.face.shape = v; }),
    fineControls('Contour and ears', faceControl('forehead', 'Forehead'), faceControl('cheekFullness', 'Cheek fullness'),
      faceControl('chinLength', 'Chin length'), faceControl('chinWidth', 'Chin width'), faceControl('jawAngle', 'Jaw angle'),
      faceControl('earSize', 'Ear size'), faceControl('earHeight', 'Ear height'), faceControl('earProjection', 'Ear projection')),
    fineControls('Skin and age',
    makeSwatchGroup(
      'face',
      'Skin tone',
      SKIN_SWATCHES,
      (_swatch, idx) => {
        const s = SKIN_SWATCHES[idx];
        return (
          Math.abs(current.face.skinDepth - s.depth) < 0.015 &&
          current.face.undertone === s.undertone
        );
      },
      (d, _swatch, idx) => {
        const s = SKIN_SWATCHES[idx];
        d.face.skinDepth = s.depth;
        d.face.undertone = s.undertone;
      },
    ),
      makeSliderControl('face', 'depth', 'Skin depth', 0, 1, 0.01, () => current.face.skinDepth, (d, v) => { d.face.skinDepth = v; }),
      makeSelectControl('face', 'Undertone', SKIN_UNDERTONES, () => current.face.undertone, (d, v) => { d.face.undertone = v; }),
      makeSliderControl('face', 'age', 'Age', 0, 1, 0.02, () => current.face.age, (d, v) => { d.face.age = v; }),
      faceControl('smileLines', 'Smile lines')),
    fineControls('Eyes and irises',
    makeSelectControl('face', 'Eye shape', EYE_SHAPES, () => current.face.eyeShape, (d, v) => {
      d.face.eyeShape = v;
    }),
    makeSwatchGroup(
      'face',
      'Eye color',
      eyeSwatchesMeta,
      (s) => isSameColor(current.face.eyeColor, s.hex),
      (d, s) => {
        d.face.eyeColor = s.hex;
        if (linkEyesAndBrows) d.face.eyeColorRight = s.hex;
      },
    ),
    makeSliderControl('face', 'face-eye-size', 'Eye size', 0, 1, 0.02, () => current.face.eyeSize, (d, v) => {
      d.face.eyeSize = v;
    }),
    makeSliderControl(
      'face',
      'face-eye-spacing',
      'Eye spacing',
      0,
      1,
      0.02,
      () => current.face.eyeSpacing,
      (d, v) => {
        d.face.eyeSpacing = v;
      },
    ),
    linkRow, otherEye,
    eyeTiltLinked,
    eyeTiltL,
    eyeTiltR,
      faceControl('eyeHeight', 'Height'), faceControl('lid', 'Eyelids'), faceControl('irisSize', 'Iris size')),
    fineControls('Brows',
    makeSelectControl('face', 'Brow shape', BROW_SHAPES, () => current.face.browShape, (d, v) => {
      d.face.browShape = v;
    }),
    makeSliderControl(
      'face',
      'face-brow-thick',
      'Brow thickness',
      0,
      1,
      0.02,
      () => current.face.browThickness,
      (d, v) => {
        d.face.browThickness = v;
      },
    ),
    browOffsetLinked,
    browOffsetL,
    browOffsetR,
      faceControl('browArch', 'Arch')),
    fineControls('Nose',
      makeSelectControl('face', 'Nose style', NOSE_SHAPES, () => current.face.noseShape, (d, v) => { d.face.noseShape = v; }),
      faceControl('noseBridge', 'Bridge'), faceControl('noseTip', 'Tip'),
      faceControl('noseWidth', 'Width'), faceControl('noseHeight', 'Position')),
    fineControls('Mouth',
      makeSelectControl('face', 'Mouth style', MOUTH_SHAPES, () => current.face.mouthShape, (d, v) => { d.face.mouthShape = v; }),
      faceControl('lipFullness', 'Lip fullness'), faceControl('smile', 'Resting smile'),
      teeth('upperTeeth', 'Show upper teeth'), teeth('gapTooth', 'Gap tooth')),
    fineControls('Marks', markRow, marksStatus, markEdit),
  );

  // --- Panel 4: Hair & Details ---
  const hairPanel = document.createElement('div');
  hairPanel.className = 'pl-mirror-controls';
  const detailsPanel = document.createElement('div');
  detailsPanel.className = 'pl-mirror-controls';
  hairPanel.append(
    makeSelectControl('hair', 'Starting cut', ['Custom', ...HAIR_CUTS.map(c => c[0])], () => {
      const h = current.hair;
      return HAIR_CUTS.find(([, front, crown, sides, back]) =>
        h.frontStyle === front && h.crownStyle === crown && h.sideStyle === sides && h.backStyle === back)?.[0] ?? 'Custom';
    }, (draft, name) => {
      const cut = HAIR_CUTS.find(c => c[0] === name);
      if (cut) applyCut(draft.hair, cut);
    }),
    fineControls('Cut and shape', hairControl('hairline', 'Hairline'), hairControl('part', 'Part'),
      hairControl('density', 'Density'), hairControl('length', 'Length'), hairControl('volume', 'Volume')),
    fineControls('Color details', hairControl('streak', 'Light streak', 0), hairControl('roots', 'Root depth', 0),
      hairControl('templeGray', 'Silver at temples', 0)),
    makeSelectControl('hair', 'Front', FRONT_HAIR_STYLES, () => current.hair.frontStyle, (d, v) => {
      d.hair.frontStyle = v;
    }),
    makeSelectControl('hair', 'Crown', CROWN_HAIR_STYLES, () => current.hair.crownStyle, (d, v) => {
      d.hair.crownStyle = v;
    }),
    makeSelectControl('hair', 'Sides', SIDE_HAIR_STYLES, () => current.hair.sideStyle, (d, v) => {
      d.hair.sideStyle = v;
    }),
    makeSelectControl('hair', 'Back', BACK_HAIR_STYLES, () => current.hair.backStyle, (d, v) => {
      d.hair.backStyle = v;
    }),
    makeSwatchGroup(
      'hair',
      'Hair color',
      HAIR_SWATCHES,
      (s) => isSameColor(current.hair.color, s.hex),
      (d, s) => {
        d.hair.color = s.hex;
      },
    ),
    makeSliderControl('hair', 'hair-gray', 'Silver/Gray', 0, 1, 0.02, () => current.hair.gray, (d, v) => {
      d.hair.gray = v;
    }),
  );
  detailsPanel.append(
    fineControls('Beard and mustache', hairControl('beardLength', 'Length', 0.5, 'details'),
      hairControl('beardCoverage', 'Coverage', 1, 'details'),
      makeSwatchGroup('details', 'Beard color', HAIR_SWATCHES,
        s => isSameColor(current.hair.beardColor ?? current.hair.color, s.hex),
        (d, s) => { d.hair.beardColor = s.hex; })),
    fineControls('Frame fit', hairControl('frameWidth', 'Width', 0.5, 'details'),
      hairControl('bridgeFit', 'Bridge', 0.5, 'details'),
      makeSwatchGroup('details', 'Frame color', CLOTH_SWATCHES,
        s => isSameColor(current.hair.eyewearColor, s.hex), (d, s) => { d.hair.eyewearColor = s.hex; })),
    makeChipSelectRow('details', 'Earrings', ['none', 'stud', 'hoop'] as const,
      () => current.hair.earrings ?? 'none', (d,v) => { d.hair.earrings = v; }),
    makeChipSelectRow('details', 'Clip', ['none', 'leaf', 'star'] as const,
      () => current.hair.clip ?? 'none', (d,v) => { d.hair.clip = v; }),
    makeSelectControl(
      'details',
      'Facial hair',
      FACIAL_HAIR_STYLES,
      () => current.hair.facialHair,
      (d, v) => {
        d.hair.facialHair = v;
      },
    ),
    makeSelectControl('details', 'Eyewear', EYEWEAR_STYLES, () => current.hair.eyewear, (d, v) => {
      d.hair.eyewear = v;
    }),
    makeChipSelectRow(
      'details',
      'Hearing aid',
      HEARING_AID_SIDES,
      () => current.hair.hearingAid,
      (d, v) => {
        d.hair.hearingAid = v;
      },
    ),
    makeChipSelectRow(
      'details',
      'Covering',
      COVERING_STYLES,
      () => current.hair.covering,
      (d, v) => {
        d.hair.covering = v;
      },
    ),
    makeSwatchGroup(
      'details',
      'Covering color',
      CLOTH_SWATCHES,
      (s) => isSameColor(current.hair.coveringColor, s.hex),
      (d, s) => {
        d.hair.coveringColor = s.hex;
      },
    ),
  );

  // --- Panel 5: Clothes ---
  const wardrobePanel = document.createElement('div');
  wardrobePanel.className = 'pl-mirror-controls';

  const outerwearOpenBtn = makeButton('Outerwear: Open');
  outerwearOpenBtn.setAttribute('aria-pressed', 'true');
  listen(outerwearOpenBtn, 'click', () => {
    applyDiscreteMutation((d) => {
      d.wardrobe.outerwearOpen = !d.wardrobe.outerwearOpen;
    });
  });
  registerSync('wardrobe', () => {
    outerwearOpenBtn.setAttribute('aria-pressed', String(current.wardrobe.outerwearOpen));
    outerwearOpenBtn.textContent = current.wardrobe.outerwearOpen
      ? 'Outerwear: Open'
      : 'Outerwear: Closed';
    outerwearOpenBtn.hidden = !['layered_coat', 'raincoat'].includes(current.wardrobe.outerwear);
  });

  function colorInput(tab: MirrorTabId, title: string, read: () => string, change: (draft: AppearanceRecipe, hex: string) => void) {
    const label = document.createElement('label');
    label.className = 'pl-mirror-row';
    label.textContent = title;
    const input = document.createElement('input');
    input.type = 'color';
    listen(input, 'input', () => applySliderMutation(title, d => change(d, input.value)));
    listen(input, 'change', () => { lastSliderGroup = null; });
    registerSync(tab, () => { if (input.value !== read()) input.value = read(); });
    label.append(input);
    return label;
  }

  const slots = document.createElement('div');
  slots.className = 'pl-mirror-controls';
  for (const slot of OUTFIT_SLOTS) {
    const row = document.createElement('div');
    row.className = 'pl-mirror-row';
    const save = makeButton('Save as ' + slot);
    const wear = makeButton('Wear ' + slot);
    const clear = makeButton('Clear ' + slot);
    listen(save, 'click', () => applyDiscreteMutation(d => {
      d.outfits = { ...d.outfits, [slot]: { ...d.wardrobe } };
    }));
    listen(wear, 'click', () => applyDiscreteMutation(d => {
      const outfit = d.outfits?.[slot];
      if (outfit) d.wardrobe = { ...outfit };
    }));
    listen(clear, 'click', () => applyDiscreteMutation(d => { if (d.outfits) delete d.outfits[slot]; }));
    registerSync('wardrobe', () => {
      wear.disabled = clear.disabled = !current.outfits?.[slot];
      save.textContent = (wear.disabled ? 'Save as ' : 'Replace ') + slot;
    });
    row.append(save, wear, clear);
    slots.append(row);
  }
  const auto = makeButton('Change outfits for work, sleep and home');
  listen(auto, 'click', () => applyDiscreteMutation(d => { d.automaticOutfits = !d.automaticOutfits; }));
  registerSync('wardrobe', () => auto.setAttribute('aria-pressed', String(!!current.automaticOutfits)));
  slots.append(auto);
  const paletteRow = document.createElement('div');
  paletteRow.className = 'pl-mirror-row';
  const palettes = [
    ['Orchard', '#fff1d1', '#6f744f', '#975347', '#5a3630', '#eab15e'],
    ['Dusk', '#dfb8b2', '#514258', '#58637a', '#3a2a39', '#ffe1a6'],
    ['Lake', '#c1e1d2', '#455a75', '#38615a', '#754632', '#ffba73'],
  ];
  for (const [name, topColor, bottomColor, outerwearColor, shoeColor, accentColor] of palettes) {
    const button = makeButton(name);
    listen(button, 'click', () => applyDiscreteMutation(d => {
      Object.assign(d.wardrobe, { topColor, bottomColor, outerwearColor, shoeColor, accentColor });
    }));
    paletteRow.append(button);
  }
  function fabricColor(key: keyof Pick<WardrobeRecipe, 'topColor'|'bottomColor'|'outerwearColor'|'shoeColor'|'accentColor'>, title: string) {
    return colorInput('wardrobe', title, () => current.wardrobe[key] ?? '#ffc077', (d,v) => { d.wardrobe[key] = v; });
  }
  const separates = document.createElement('div');
  separates.className = 'pl-mirror-controls';
  separates.append(
    makeSelectControl('wardrobe', 'Top', TOP_STYLES, () => current.wardrobe.top, (d,v) => { d.wardrobe.top = v; }),
    makeSelectControl('wardrobe', 'Bottom', BOTTOM_STYLES, () => current.wardrobe.bottom, (d,v) => { d.wardrobe.bottom = v; }),
  );
  registerSync('wardrobe', () => { separates.hidden = (current.wardrobe.onePiece ?? 'none') !== 'none'; });
  wardrobePanel.append(
    makeSelectControl('wardrobe', 'One piece', ONE_PIECES, () => current.wardrobe.onePiece ?? 'none', (d,v) => { d.wardrobe.onePiece = v; }),
    separates,
    makeSelectControl('wardrobe', 'Outerwear', OUTERWEAR_STYLES, () => current.wardrobe.outerwear, (d,v) => { d.wardrobe.outerwear = v; }),
    outerwearOpenBtn,
    makeSelectControl('wardrobe', 'Shoes', SHOE_STYLES, () => current.wardrobe.shoes, (d,v) => { d.wardrobe.shoes = v; }),
    makeSelectControl('wardrobe', 'Accessory', ACCESSORIES, () => current.wardrobe.accessory ?? 'none', (d,v) => { d.wardrobe.accessory = v; }),
    makeSelectControl('wardrobe', 'Fabric', FABRICS, () => current.wardrobe.fabric ?? 'plain', (d,v) => { d.wardrobe.fabric = v; }),
    fineControls('Palette and colors', paletteRow, fabricColor('topColor', 'Top or one piece'),
      fabricColor('bottomColor', 'Bottom color'), fabricColor('outerwearColor', 'Outerwear color'),
      fabricColor('shoeColor', 'Shoe color'), fabricColor('accentColor', 'Accent color')),
    makeSelectControl(
      'wardrobe',
      'Chest print',
      CHEST_PRINT_KINDS,
      () => current.wardrobe.chestPrint,
      (d, v) => {
        d.wardrobe.chestPrint = v;
      },
    ),
    makeSelectControl(
      'wardrobe',
      'Pocket patch',
      POCKET_PATCH_KINDS,
      () => current.wardrobe.pocketPatch,
      (d, v) => {
        d.wardrobe.pocketPatch = v;
      },
    ),
    fineControls('My outfits', slots),
  );

  // --- Panel 6: Habits & Looks ---
  const mannerismPanel = document.createElement('div');
  mannerismPanel.className = 'pl-mirror-controls';

  function personalField(key: 'pronouns' | 'quirk' | 'favoriteSnack', title: string, placeholder: string) {
    const field = document.createElement('label');
    field.className = 'pl-mirror-label';
    field.textContent = title;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'pl-mirror-select';
    input.maxLength = key === 'quirk' ? 48 : 32;
    input.placeholder = placeholder;
    listen(input, 'input', () => applySliderMutation(key, d => { d.mannerism[key] = input.value; }));
    listen(input, 'blur', () => { if (lastSliderGroup === key) lastSliderGroup = null; });
    registerSync('mannerism', () => {
      const value = current.mannerism[key] ?? '';
      if (input.value !== value) input.value = value;
    });
    field.append(input);
    return field;
  }
  const saveLookRow = document.createElement('div');
  saveLookRow.className = 'pl-mirror-row';
  const lookNameInput = document.createElement('input');
  lookNameInput.type = 'text';
  lookNameInput.className = 'pl-mirror-select';
  lookNameInput.maxLength = 24;
  lookNameInput.placeholder = 'Look name';
  lookNameInput.setAttribute('aria-label', 'Saved look name');
  const saveLookBtn = makeButton('Save look');
  listen(saveLookBtn, 'click', () => {
    if (disposed) return;
    const label = lookNameInput.value.trim() || 'Saved look';
    lookNameInput.value = '';
    void hooks.onSaveLook(label, cloneAppearance(current));
  });
  saveLookRow.append(lookNameInput, saveLookBtn);

  const looksList = document.createElement('div');
  looksList.className = 'pl-mirror-controls';

  function renderSavedLooks(): void {
    looksList.replaceChildren();
    if (savedLooks.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'pl-mirror-label';
      empty.textContent = 'No saved looks yet (up to 6).';
      looksList.append(empty);
      return;
    }
    for (const look of savedLooks) {
      const item = document.createElement('div');
      item.className = 'pl-mirror-look-item';

      const nameEl = document.createElement('span');
      nameEl.textContent = look.label;

      const actions = document.createElement('div');
      actions.className = 'pl-mirror-row';

      const wearBtn = makeButton('Wear');
      wearBtn.addEventListener('click', () => {
        if (disposed) return;
        lastSliderGroup = null;
        pushUndoSnapshot(current);
        current = cloneAppearance(look.appearance);
        current.customized = true;
        scheduleDraftSave();
        syncAll();
      });

      const delBtn = makeButton('Delete');
      delBtn.addEventListener('click', () => {
        if (disposed) return;
        void hooks.onDeleteLook(look.id);
      });

      actions.append(wearBtn, delBtn);
      item.append(nameEl, actions);
      looksList.append(item);
    }
  }

  registerSync('mannerism', renderSavedLooks);

  mannerismPanel.append(
    makeSelectControl(
      'mannerism',
      'Posture',
      POSTURE_KINDS,
      () => current.mannerism.posture,
      (d, v) => {
        d.mannerism.posture = v;
      },
    ),
    makeSelectControl(
      'mannerism',
      'Habit',
      HABIT_KINDS,
      () => current.mannerism.habit,
      (d, v) => {
        d.mannerism.habit = v;
      },
    ),
    personalField('pronouns', 'Pronouns (optional)', 'Name only'),
    personalField('favoriteSnack', 'Favorite snack', 'A warm heel slice'),
    personalField('quirk', 'Quirk', 'Hums while the kettle boils'),
    colorInput('mannerism', 'Favorite color', () => current.mannerism.favoriteColor, (d,v) => { d.mannerism.favoriteColor = v; }),
    makeChipSelectRow('mannerism', 'Dominant hand', ['left', 'right'] as const, () => current.mannerism.dominantHand ?? 'left', (d,v) => { d.mannerism.dominantHand = v; pose = 'greeting'; }),
    makeChipSelectRow('mannerism', 'Greeting', GREETINGS, () => current.mannerism.greeting ?? 'wave', (d,v) => { d.mannerism.greeting = v; pose = 'greeting'; }),
    makeChipSelectRow('mannerism', 'Walking pace', CADENCES, () => current.mannerism.cadence ?? 'steady', (d,v) => { d.mannerism.cadence = v; pose = 'walking'; }),
    makeChipSelectRow('mannerism', 'Laugh', LAUGHS, () => current.mannerism.laugh ?? 'grin', (d,v) => { d.mannerism.laugh = v; expression = 'laugh'; }),
    saveLookRow,
    looksList,
  );

  const panelsByTab: Record<MirrorTabId, HTMLElement> = {
    presets: presetsPanel,
    build: buildPanel,
    face: facePanel,
    hair: hairPanel,
    details: detailsPanel,
    wardrobe: wardrobePanel,
    mannerism: mannerismPanel,
  };

  // --- Footer actions ---
  const footerRow = document.createElement('div');
  footerRow.className = 'pl-mirror-footer';

  const saveCloseBtn = makeButton('Save & close', 'pl-mirror-btn pl-mirror-btn-primary');
  const discardDraftBtn = makeButton('Discard draft');
  const closeBtn = makeButton('Close');

  listen(saveCloseBtn, 'click', () => {
    if (disposed) return;
    clearDraftTimer();
    draftDirty = false;
    const applied = { ...cloneAppearance(current), customized: true };
    void hooks.onApply(applied);
    hooks.onClose();
  });

  listen(discardDraftBtn, 'click', () => {
    if (disposed) return;
    clearDraftTimer();
    draftDirty = false;
    current = cloneAppearance(hooks.initialAppearance);
    compareOriginal = false;
    void hooks.onDiscardDraft();
    hooks.onClose();
  });

  listen(closeBtn, 'click', () => {
    if (disposed) return;
    flushDraftSave();
    hooks.onClose();
  });

  footerRow.append(saveCloseBtn, discardDraftBtn, closeBtn);

  controlsCol.append(utilityRow, locksRow, tabsRow, panelHost, footerRow);
  layoutEl.append(previewCol, controlsCol);
  mirrorEl.append(layoutEl);
  root.append(mirrorEl);

  function renderPreview(): void {
    if (disposed) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    if (typeof ctx.setTransform === 'function') {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    ctx.clearRect(0, 0, PREVIEW_WIDTH, PREVIEW_HEIGHT);
    paintStudioBackdrop(ctx, lightKey);

    const original = compareOriginal ? hooks.initialAppearance : current;
    const laughing = expression === 'laugh';
    const laugh = original.mannerism.laugh ?? 'grin';
    const shown = laughing ? { ...original, face: { ...original.face, smile: 1,
      upperTeeth: laugh !== 'grin', mouthShape: laugh === 'belly_laugh' ? 'wide' as const : original.face.mouthShape } } : original;
    if (activeTab === 'face' || activeTab === 'details' || activeTab === 'hair') {
      const { headCenter, headRy } = solveSkeleton(shown.build, { facing, pose, posture: shown.mannerism.posture, walkPhase: 0.7 });
      const zoom = 72 / headRy;
      ctx.translate(PREVIEW_WIDTH / 2, 150);
      ctx.scale(zoom, zoom);
      ctx.translate(-headCenter.x, -headCenter.y);
    }
    renderCharacter(ctx, shown, {
      pose,
      facing,
      lightKey,
      expression: expression === 'laugh' ? 'warm_smile' : expression,
      motionPose: laughing ? { ...REST_POSE, blink: laugh === 'belly_laugh' ? 0.89 : laugh === 'chuckle' ? 0.46 : 0.1 } : undefined,
      loafMark: hooks.loafMark,
      walkPhase: 0.7,
    });
    ctx.restore();
  }

  function syncPreviewControls(): void {
    for (const fn of previewSyncers) {
      fn();
    }
  }

  function syncUtilityBar(): void {
    undoBtn.disabled = undoStack.length === 0;
    redoBtn.disabled = redoStack.length === 0;
    for (const [cat, btn] of lockButtons) {
      btn.setAttribute('aria-pressed', String(locks.has(cat)));
    }
  }

  function syncTabs(): void {
    for (const [id, btn] of tabButtons) {
      btn.setAttribute('aria-selected', String(id === activeTab));
    }
    const targetPanel = panelsByTab[activeTab];
    if (panelHost.firstChild !== targetPanel || panelHost.childElementCount !== 1) {
      panelHost.replaceChildren(targetPanel);
    }
    const syncs = panelSyncers.get(activeTab);
    if (syncs) {
      for (const fn of syncs) {
        fn();
      }
    }
  }

  function syncAll(): void {
    syncPreviewControls();
    syncUtilityBar();
    syncTabs();
    renderPreview();
  }

  syncAll();

  return {
    updateSavedLooks(looks) {
      if (disposed) return;
      savedLooks = looks.map((look) => ({
        ...look,
        appearance: cloneAppearance(look.appearance),
      }));
      if (activeTab === 'mannerism') {
        renderSavedLooks();
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      clearDraftTimer();
      for (const cleanup of cleanups.splice(0)) {
        cleanup();
      }
      mirrorEl.remove();
    },
  };
}
