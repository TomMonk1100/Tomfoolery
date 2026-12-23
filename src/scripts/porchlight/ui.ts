import { mountBreadBench, paintBakedLoaf, type BreadBenchHandle } from './activities/breadBench';
import { mountJunkDrawer, type JunkDrawerHandle } from './activities/drawer';
import { mountWindowsillGarden, type GardenHandle } from './activities/garden';
import { mountMirror, type MirrorHandle } from './activities/mirror';
import { portraitButton } from './activities/portraits';
import { mountRoomEditor, type RoomEditorHandle } from './activities/roomEditor';
import { mountTinRoof, type TinRoofHandle } from './activities/tinRoof';
import { SHELL_DEFS, SHELL_ORDER, type ItemCatalogId, type PlacedItem } from './room/catalog';
import type { BlobUsage, StoredBlobRecord } from './save/blobs';
import { CHARACTER_PRESETS, PRESET_BY_ID, type AppearanceRecipe, type CharacterPresetId } from './sim/appearance';
import { sampleInt } from './sim/rng';
import type { DesignPlacement, DrawerDesign } from './sim/drawer';
import {
  PET_COATS,
  PET_TEMPERAMENTS,
  ROUTINE_LABELS,
  type GardenBoxState,
  type InvitationKind,
  type PetCoat,
  type PetSpecies,
  type PetStatus,
  type PetTemperament,
  type TinRoofTune,
  type VesselKind,
} from './sim/life';
import type {
  ActivityMode,
  CardiganColor,
  ChairSpot,
  HomeShellId,
  LoafRecipe,
  NotebookEntry,
  PorchlightState,
  SettingsState,
  TradeId,
} from './sim/types';
import type { SaveStatus } from './save/store';
import type { KeptSummary, TabRole } from './save/tabs';
import {
  ERRAND_DEF,
  FAVORITE_MEAL_DEF,
  FREE_TOAST_DEF,
  MIN_WORK_FULLNESS,
  NAP_DEF,
  PLAY_TOGETHER_DEF,
  PRACTICE_DEF,
  WORK_ORDER_DEF,
} from './sim/actions';

export type PanelTab = 'care' | 'play' | 'work' | 'home';

import { describeRoom, type RoomAction } from './room/describe';

export interface PorchlightUIViewState {
  /** The home an import or a damaged save set aside. */
  kept?: KeptSummary | null;
  state: PorchlightState;
  role: TabRole;
  status: SaveStatus;
  isGuest: boolean;
  now: number;
  blobUsage: BlobUsage;
  hidePersonalArt: boolean;
  imageLookup(sourceId: string): CanvasImageSource | null;
}

export interface PorchlightUIHooks {
  onMoveIn(input: { name: string; presetId: CharacterPresetId; cardiganColor: CardiganColor; shellId?: HomeShellId }): void | Promise<void>;
  onLookAround(): void | Promise<void>;
  onEatToast(): void | Promise<void>;
  onEatFavoriteMeal(): void | Promise<void>;
  onStartNap(): void | Promise<void>;
  onPlayTogether(): void | Promise<void>;
  onStartErrand(): void | Promise<void>;
  onStartWorkActivity(kind: 'errand' | 'work_order' | 'practice', trade: TradeId, mode: ActivityMode): void | Promise<void>;
  onSwitchTrade(trade: TradeId): void | Promise<void>;
  onUndoActivity(): void | Promise<void>;
  onRecallActivity(): void | Promise<void>;
  onSwapChair(spot: ChairSpot): void | Promise<void>;
  onCommitLayout(shellId: HomeShellId, placements: PlacedItem[]): string | void | Promise<string | void>;
  onSwitchShell(shellId: HomeShellId): void | Promise<void>;
  onBuyItem(catalogId: ItemCatalogId): void | Promise<void>;
  onRecolorItem(itemId: string, color: string): void | Promise<void>;
  onUpdateLook(input: { name?: string; cardiganColor?: CardiganColor }): void | Promise<void>;
  onBakeLoaf(recipe: LoafRecipe, eatNow: boolean): void | Promise<void>;
  onLeaveItOut(loafId?: string): void | Promise<void>;
  onPickUpInvitation(reason?: 'picked_up' | 'target_removed'): void | Promise<void>;
  onDeleteNotebookEntry(entryId: string): void | Promise<void>;
  onTogglePinNotebookEntry(entryId: string): void | Promise<void>;
  onReplayNotebookEntry(entryId: string): void | Promise<void>;
  onApplyAppearance(appearance: AppearanceRecipe): void | Promise<void>;
  onSaveMirrorDraft(draft: AppearanceRecipe): void | Promise<void>;
  onDiscardMirrorDraft(): void | Promise<void>;
  onSaveLook(label: string, appearance: AppearanceRecipe): void | Promise<void>;
  onDeleteLook(lookId: string): void | Promise<void>;
  onOpenDrawer(): void | Promise<void>;
  onUnlockAllMotifs(): void | Promise<void>;
  onSaveDesign(design: DrawerDesign): void | Promise<void>;
  onCloneDesign(designId: string): void | Promise<void>;
  onPlaceOrUpdate(placement: DesignPlacement): void | Promise<void>;
  onRemovePlacement(placementId: string): void | Promise<void>;
  onDeleteEverywhere(designId: string): void | Promise<void>;
  onAddPersonalImage(record: StoredBlobRecord, design: DrawerDesign): void | Promise<void>;
  onToggleHidePersonalArt(hide: boolean): void;
  onExportArtworkBackup(): { byteLength: number; blobCount: number } | Promise<{ byteLength: number; blobCount: number }>;
  onRestoreArtworkBackup(jsonText: string): void | Promise<void>;
  onExportSave(): void | Promise<void>;
  onImportSave(jsonText: string): void | Promise<void>;
  onKeptHome(): void | Promise<void>;
  onSaveTune(tune: TinRoofTune): void | Promise<void>;
  onLeaveTune(tune: TinRoofTune): void | Promise<void>;
  onVesselTap(vessel: VesselKind): void;
  onPlayTune(beats: TinRoofTune['beats']): void;
  onSaveGarden(pots: GardenBoxState['pots'], waterSlots: number[]): void | Promise<void>;
  onHarvestGarden(pots: GardenBoxState['pots'], waterSlots: number[], bloomLabel: string): void | Promise<void>;
  onConfigurePet(input: {
    status?: PetStatus;
    species?: PetSpecies;
    name?: string;
    coat?: PetCoat;
    temperament?: PetTemperament;
  }): void | Promise<void>;
  onPetCompanion(): void | Promise<void>;
  onLeaveInvitation(kind: InvitationKind, label?: string): void | Promise<void>;
  onRespondSuggestion(accept: boolean): void | Promise<void>;
  onSetPorchLightMotif(motifId: string | null): void | Promise<void>;
  onUpdateSettings(input: {
    soundEnabled?: boolean;
    reducedMotion?: boolean;
    lightOverride?: SettingsState['lightOverride'];
    rainEnabled?: boolean;
  }): void | Promise<void>;
  onToggleDeskMode(): void;
}

export interface PorchlightUIHandle {
  update(view: PorchlightUIViewState): void;
  announce(message: string): void;
  openMoveInForm(): void;
  revealExtraPlate(): void;
  dispose(): void;
}

const TAB_ORDER: readonly PanelTab[] = ['care', 'play', 'work', 'home'];
const TAB_LABELS: Record<PanelTab, string> = {
  care: 'Care',
  play: 'Play',
  work: 'Work',
  home: 'Home',
};

const CARDIGAN_OPTIONS: readonly { value: CardiganColor; label: string }[] = [
  { value: 'mesquite', label: 'Mesquite' },
  { value: 'brick', label: 'Brick' },
];

const CHAIR_OPTIONS: readonly { value: ChairSpot; label: string }[] = [
  { value: 'window', label: 'By the window' },
  { value: 'hearth', label: 'By the rug' },
];

const TRADE_OPTIONS: readonly { value: TradeId; label: string }[] = [
  { value: 'baker', label: 'Baker' },
  { value: 'stitcher', label: 'Stitcher' },
  { value: 'gardener', label: 'Gardener' },
];

const WORK_MODE_OPTIONS: readonly { value: ActivityMode; label: string }[] = [
  { value: 'home', label: 'Work here' },
  { value: 'away', label: 'Go out' },
];

let nextInstanceId = 0;

function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function syncChildren(parent: HTMLElement, desired: readonly HTMLElement[]): void {
  const desiredSet = new Set(desired);
  for (const child of Array.from(parent.children)) {
    if (!desiredSet.has(child as HTMLElement)) {
      child.remove();
    }
  }
  for (let i = 0; i < desired.length; i++) {
    const target = desired[i];
    const current = parent.children[i];
    if (current !== target) {
      parent.insertBefore(target, current ?? null);
    }
  }
}

function setTextIfChanged(el: HTMLElement, text: string): void {
  if (el.textContent !== text) {
    el.textContent = text;
  }
}

const HELP_LINES: readonly [string, string][] = [
  ['Care', 'covers food, naps and your pet. Toast is always free.'],
  ['Play', 'has the bread table, a rainy tune and the windowsill box.'],
  ['Work', 'takes real minutes. Close the tab if you like. The pay will be here.'],
  ['Home', 'has furniture, clothes, the mirror, your notebook and settings.'],
  ['Leave something out', 'from Care, then look again later to see what became of it.'],
  ['Desk', 'hides everything but the room, for keeping beside your work.'],
  ['Your home', 'lives in this browser only. Export a copy from Home to keep it safe or move it.'],
  ['No rush.', 'Nobody gets sick, leaves or loses anything while you’re away.'],
];

function makeButton(label: string, classes: string): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = classes;
  btn.textContent = label;
  return btn;
}

/**
 * Mounts the dependency-free, accessible Porchlight DOM HUD inside `root`.
 * Updates DOM text and state in-place to preserve focus and in-progress typing.
 */
export function mountPorchlightUI(
  root: HTMLElement,
  hooks: PorchlightUIHooks,
): PorchlightUIHandle {
  const uid = ++nextInstanceId;
  const cleanups: Array<() => void> = [];

  function listen<K extends keyof HTMLElementEventMap>(
    target: HTMLElement,
    type: K,
    handler: (event: HTMLElementEventMap[K]) => void,
  ): void {
    target.addEventListener(type, handler);
    cleanups.push(() => target.removeEventListener(type, handler));
  }

  let disposed = false;
  let lastView: PorchlightUIViewState | null = null;
  let moveInFormOpen = false;
  let moveInCardigan: CardiganColor = 'mesquite';
  let moveInPreset: CharacterPresetId = 'robin';
  let portraitShuffles = 0;
  let moveInShellId: HomeShellId = 'mesquite_cottage';
  let workMode: ActivityMode = 'away';
  let staminaExpanded = false;
  let activeTab: PanelTab | null = null;
  let focusedTab: PanelTab = 'care';
  let benchOpen = false;
  let benchHandle: BreadBenchHandle | null = null;
  let mirrorOpen = false;
  let mirrorHandle: MirrorHandle | null = null;
  let drawerOpen = false;
  let drawerHandle: JunkDrawerHandle | null = null;
  let roomEditorOpen = false;
  let roomEditorHandle: RoomEditorHandle | null = null;
  let tinRoofOpen = false;
  let tinRoofHandle: TinRoofHandle | null = null;
  let gardenOpen = false;
  let gardenHandle: GardenHandle | null = null;
  let extraPlateShown = false;
  let renderedNotebookKey = '';

  let lastSyncedLookName: string | null = null;
  let lookNameDirty = false;

  // Main layout slots inside `root`
  const stageEl = document.createElement('div');
  stageEl.className = 'pl-stage';
  stageEl.style.display = 'contents';

  const liveEl = document.createElement('p');
  liveEl.className = 'pl-live';
  liveEl.setAttribute('role', 'status');
  liveEl.setAttribute('aria-live', 'polite');

  // --- First-visit welcome card ---
  const welcomeEl = document.createElement('section');
  welcomeEl.className = 'pl-welcome';
  welcomeEl.setAttribute('aria-label', 'Welcome to Porchlight');

  const welcomeCopy = document.createElement('p');
  welcomeCopy.className = 'pl-welcome-copy';
  welcomeCopy.textContent = 'A little kitchen in Breckenridge, waiting for someone.';

  const welcomeRow = document.createElement('div');
  welcomeRow.className = 'pl-row';
  const welcomeMakeBtn = makeButton('Make someone', 'pl-btn pl-btn-primary');
  const welcomeLookBtn = makeButton('Look around', 'pl-btn');
  const makeImport = (text: string, classes: string) => {
    const label = document.createElement('label');
    label.className = `${classes} pl-file-label`;
    label.textContent = text;
    const input = document.createElement('input');
    input.className = 'pl-file-input';
    input.type = 'file';
    input.accept = '.json,application/json';
    label.append(input);
    listen(input, 'change', () => {
      const file = input.files?.[0];
      input.value = '';
      if (file) void file.text().then((json) => hooks.onImportSave(json));
    });
    return label;
  };
  welcomeRow.append(welcomeMakeBtn, welcomeLookBtn, makeImport('Bring a home back', 'pl-btn'));
  welcomeEl.append(welcomeCopy, welcomeRow);

  // --- Inline move-in form ---
  const moveInForm = document.createElement('form');
  moveInForm.className = 'pl-movein';
  moveInForm.noValidate = true;
  moveInForm.setAttribute('aria-label', 'Move in');

  const moveInNameId = `pl-movein-name-${uid}`;
  const moveInNameField = document.createElement('label');
  moveInNameField.className = 'pl-field';
  moveInNameField.htmlFor = moveInNameId;
  moveInNameField.textContent = 'Name';

  const moveInNameInput = document.createElement('input');
  moveInNameInput.id = moveInNameId;
  moveInNameInput.className = 'pl-input';
  moveInNameInput.type = 'text';
  moveInNameInput.maxLength = 32;
  moveInNameInput.required = true;
  moveInNameField.append(moveInNameInput);

  const moveInPresetField = document.createElement('div');
  const portraitHeader = document.createElement('div');
  portraitHeader.className = 'pl-portrait-header';
  const portraitTitle = document.createElement('strong');
  portraitTitle.textContent = 'Pick a starting portrait';
  const shufflePortrait = makeButton('Shuffle', 'pl-btn');
  portraitHeader.append(portraitTitle, shufflePortrait);
  const portraitGrid = document.createElement('div');
  portraitGrid.className = 'pl-portrait-grid';
  portraitGrid.setAttribute('role', 'group');
  portraitGrid.setAttribute('aria-label', 'Starting portraits');
  const portraitNote = document.createElement('p');
  portraitNote.className = 'pl-portrait-note';
  portraitNote.setAttribute('aria-live', 'polite');
  const portraitChoices = new Map<CharacterPresetId, HTMLButtonElement>();
  moveInPresetField.append(portraitHeader, portraitGrid, portraitNote);

  const moveInCardiganFieldset = document.createElement('fieldset');
  moveInCardiganFieldset.className = 'pl-fieldset';
  const moveInCardiganLegend = document.createElement('legend');
  moveInCardiganLegend.textContent = 'Cardigan';
  const moveInCardiganRow = document.createElement('div');
  moveInCardiganRow.className = 'pl-chip-row';
  const moveInCardiganBtns = new Map<CardiganColor, HTMLButtonElement>();
  for (const opt of CARDIGAN_OPTIONS) {
    const btn = makeButton(opt.label, 'pl-btn');
    btn.dataset.cardigan = opt.value;
    btn.setAttribute('aria-pressed', String(opt.value === moveInCardigan));
    moveInCardiganBtns.set(opt.value, btn);
    moveInCardiganRow.append(btn);
  }
  moveInCardiganFieldset.append(moveInCardiganLegend, moveInCardiganRow);

  const moveInShellIdAttr = `pl-movein-shell-${uid}`;
  const moveInShellField = document.createElement('label');
  moveInShellField.className = 'pl-field';
  moveInShellField.htmlFor = moveInShellIdAttr;
  moveInShellField.textContent = 'Home';

  const moveInShellSelect = document.createElement('select');
  moveInShellSelect.id = moveInShellIdAttr;
  moveInShellSelect.className = 'pl-input';
  for (const sId of SHELL_ORDER) {
    const opt = document.createElement('option');
    opt.value = sId;
    opt.textContent = SHELL_DEFS[sId].label;
    moveInShellSelect.append(opt);
  }
  moveInShellField.append(moveInShellSelect);

  const moveInErrorEl = document.createElement('p');
  moveInErrorEl.className = 'pl-reason';

  const moveInActionsRow = document.createElement('div');
  moveInActionsRow.className = 'pl-row';
  const moveInSubmitBtn = makeButton('Move in', 'pl-btn pl-btn-primary');
  moveInSubmitBtn.type = 'submit';
  const moveInBackBtn = makeButton('Back', 'pl-btn');
  moveInActionsRow.append(moveInSubmitBtn, moveInBackBtn);

  moveInForm.append(
    moveInNameField,
    moveInPresetField,
    moveInShellField,
    moveInCardiganFieldset,
    moveInActionsRow,
  );

  // --- Status bar & meter details ---
  const statusBarEl = document.createElement('div');
  statusBarEl.className = 'pl-status-bar';

  const nameEl = document.createElement('span');
  nameEl.className = 'pl-name';

  const meterDetailsId = `pl-meter-details-${uid}`;
  const staminaToggleBtn = makeButton('Stamina 0', 'pl-stamina-toggle');
  staminaToggleBtn.setAttribute('aria-expanded', 'false');
  staminaToggleBtn.setAttribute('aria-controls', meterDetailsId);

  const storageBadgeEl = document.createElement('span');
  storageBadgeEl.className = 'pl-badge';

  const guestMakeBtn = makeButton('Make someone', 'pl-btn pl-btn-small');

  // Two quiet questions anyone can ask: what is in here, and how does this work.
  const roomListBtn = makeButton('Around the room', 'pl-btn pl-btn-small');
  const helpBtn = makeButton('Help', 'pl-btn pl-btn-small');
  const infoEl = document.createElement('section');
  infoEl.id = `pl-info-${uid}`;
  infoEl.className = 'pl-panel pl-info';
  infoEl.tabIndex = -1;
  let infoOpen: 'room' | 'help' | null = null;
  let infoKey = '';
  for (const btn of [roomListBtn, helpBtn]) btn.setAttribute('aria-controls', infoEl.id);

  const mirrorBadgeEl = document.createElement('span');
  mirrorBadgeEl.className = 'pl-badge pl-badge-watching';
  mirrorBadgeEl.textContent = 'Read-only tab';

  const meterDetailsEl = document.createElement('div');
  meterDetailsEl.id = meterDetailsId;
  meterDetailsEl.className = 'pl-meter-details';
  const fullnessTextEl = document.createElement('span');
  const joyTextEl = document.createElement('span');
  const coinsTextEl = document.createElement('span');
  meterDetailsEl.append(fullnessTextEl, joyTextEl, coinsTextEl);

  const noticeEl = document.createElement('p');
  noticeEl.className = 'pl-notice';

  // --- Tabs & panels ---
  const tabsEl = document.createElement('div');
  tabsEl.className = 'pl-tabs';
  tabsEl.setAttribute('role', 'tablist');
  tabsEl.setAttribute('aria-label', 'Kitchen controls');

  const tabBtns = new Map<PanelTab, HTMLButtonElement>();
  const panels = new Map<PanelTab, HTMLElement>();

  for (const tab of TAB_ORDER) {
    const tabId = `pl-tab-${uid}-${tab}`;
    const panelId = `pl-panel-${uid}-${tab}`;

    const tabBtn = makeButton(TAB_LABELS[tab], 'pl-tab');
    tabBtn.id = tabId;
    tabBtn.dataset.tab = tab;
    tabBtn.setAttribute('role', 'tab');
    tabBtn.setAttribute('aria-selected', 'false');
    tabBtn.setAttribute('aria-controls', panelId);
    tabBtn.tabIndex = tab === focusedTab ? 0 : -1;
    tabBtns.set(tab, tabBtn);
    tabsEl.append(tabBtn);

    const panelEl = document.createElement('div');
    panelEl.id = panelId;
    panelEl.className = 'pl-panel';
    panelEl.dataset.panel = tab;
    panelEl.setAttribute('role', 'tabpanel');
    panelEl.setAttribute('aria-labelledby', tabId);
    panels.set(tab, panelEl);
  }

  const panelSlotEl = document.createElement('div');
  panelSlotEl.className = 'pl-panel-slot';
  panelSlotEl.style.display = 'contents';

  // Care panel
  const carePanel = panels.get('care')!;
  const careRow = document.createElement('div');
  careRow.className = 'pl-row';
  const toastBtn = makeButton('Have some toast', 'pl-btn pl-btn-primary');
  const favoriteMealBtn = makeButton(`Favorite meal (${FAVORITE_MEAL_DEF.coinCost} coins)`, 'pl-btn');
  const napBtn = makeButton(`Nap (${NAP_DEF.durationMs / 60_000}m, free)`, 'pl-btn');
  const careWakeBtn = makeButton('Wake early', 'pl-btn');
  careRow.append(toastBtn, favoriteMealBtn, napBtn);
  const careNote = document.createElement('p');
  careNote.className = 'pl-note';
  careNote.textContent = `Toast is free (+${FREE_TOAST_DEF.fullnessRestore} full, +${FREE_TOAST_DEF.staminaBonus} stam ≤ ${FREE_TOAST_DEF.staminaBonusThreshold}). Favorite meal: ${FAVORITE_MEAL_DEF.coinCost} coins (+${FAVORITE_MEAL_DEF.fullnessRestore} full, +${FAVORITE_MEAL_DEF.joyRestore} joy, +${FAVORITE_MEAL_DEF.staminaBonus} stam ≤ ${FREE_TOAST_DEF.staminaBonusThreshold}). Nap restores +${NAP_DEF.staminaRestore} stam.`;

  const careInviteRow = document.createElement('div');
  careInviteRow.className = 'pl-row';
  const leaveOutBtn = makeButton('Leave a slice out', 'pl-btn');
  const leaveFabricBtn = makeButton('Leave fabric swatch', 'pl-btn pl-btn-small');
  const leaveChimeBtn = makeButton('Leave tune on chime', 'pl-btn pl-btn-small');
  const leaveChairBtn = makeButton('Save chair spot', 'pl-btn pl-btn-small');
  const pickUpBtn = makeButton('Pick back up', 'pl-btn');
  const clearTableBtn = makeButton('Clear table', 'pl-btn');
  const checkPlateBtn = makeButton('Check extra plate', 'pl-btn');
  const careInviteNote = document.createElement('p');
  careInviteNote.className = 'pl-note';
  const extraPlateQuote = document.createElement('p');
  extraPlateQuote.className = 'pl-plate-quote';

  // Preference suggestion banner (F01)
  const suggestionBannerEl = document.createElement('div');
  suggestionBannerEl.className = 'pl-life-banner';
  const suggestionTextEl = document.createElement('span');
  const suggestionAcceptBtn = makeButton('Yes, usual', 'pl-btn pl-btn-small pl-btn-primary');
  const suggestionDismissBtn = makeButton('No thanks', 'pl-btn pl-btn-small');
  suggestionBannerEl.append(suggestionTextEl, suggestionAcceptBtn, suggestionDismissBtn);

  // Companion card (F04)
  const petCardEl = document.createElement('div');
  petCardEl.className = 'pl-life-card';
  const petHeaderRow = document.createElement('div');
  petHeaderRow.className = 'pl-row';
  const petTitleEl = document.createElement('span');
  petTitleEl.className = 'pl-name';
  petTitleEl.textContent = 'Companion';
  const petStatusSelect = document.createElement('select');
  petStatusSelect.className = 'pl-input';
  petStatusSelect.setAttribute('aria-label', 'Companion status');
  for (const [val, label] of [
    ['visitor', 'Visitor'],
    ['stay', 'Stay'],
    ['visit_sometimes', 'Visit sometimes'],
    ['just_us', 'Just us'],
  ] as const) {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = label;
    petStatusSelect.append(opt);
  }
  const petSpeciesSelect = document.createElement('select');
  petSpeciesSelect.className = 'pl-input';
  petSpeciesSelect.setAttribute('aria-label', 'Companion species');
  for (const [val, label] of [['cat', 'Cat'], ['dog', 'Dog']] as const) {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = label;
    petSpeciesSelect.append(opt);
  }
  const petCoatSelect = document.createElement('select');
  petCoatSelect.className = 'pl-input';
  petCoatSelect.setAttribute('aria-label', 'Companion coat');
  for (const c of PET_COATS) {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = c;
    petCoatSelect.append(opt);
  }
  const petTempSelect = document.createElement('select');
  petTempSelect.className = 'pl-input';
  petTempSelect.setAttribute('aria-label', 'Companion habit');
  for (const t of PET_TEMPERAMENTS) {
    const opt = document.createElement('option');
    opt.value = t;
    opt.textContent = t === 'slipper_carrier' ? 'slipper carrier' : t;
    petTempSelect.append(opt);
  }
  const patPetBtn = makeButton('Give a pat', 'pl-btn pl-btn-small pl-btn-primary');
  const petBondEl = document.createElement('span');
  petBondEl.className = 'pl-note';
  petHeaderRow.append(petTitleEl, petStatusSelect, petSpeciesSelect, petCoatSelect, petTempSelect, patPetBtn, petBondEl);
  petCardEl.append(petHeaderRow);

  carePanel.append(careRow, careNote, petCardEl);

  // Play panel
  const playPanel = panels.get('play')!;
  const playRow = document.createElement('div');
  playRow.className = 'pl-row';
  const playBtn = makeButton('Play together', 'pl-btn pl-btn-primary');
  const openBenchBtn = makeButton('Bread Bench', 'pl-btn');
  const openTinRoofBtn = makeButton('Tin Roof Orchestra', 'pl-btn');
  const openGardenBtn = makeButton('Windowsill Garden', 'pl-btn');
  playRow.append(playBtn, openBenchBtn, openTinRoofBtn, openGardenBtn);
  const playNote = document.createElement('p');
  playNote.className = 'pl-note';
  playNote.textContent = `Always free · +${PLAY_TOGETHER_DEF.joyRestore} joy. Score a loaf, tap a roof tune, or arrange the windowsill pots.`;
  const playHerbNote = document.createElement('p');
  playHerbNote.className = 'pl-note';
  const benchHostEl = document.createElement('div');
  benchHostEl.className = 'pl-bench-host';
  benchHostEl.style.width = '100%';
  const tinRoofHostEl = document.createElement('div');
  tinRoofHostEl.className = 'pl-tin-host';
  tinRoofHostEl.style.width = '100%';
  const gardenHostEl = document.createElement('div');
  gardenHostEl.className = 'pl-garden-host';
  gardenHostEl.style.width = '100%';
  playPanel.append(playRow, playNote);

  // Work panel
  const workPanel = panels.get('work')!;
  const workActiveRow = document.createElement('div');
  workActiveRow.className = 'pl-row';
  const workActiveLabelEl = document.createElement('span');
  workActiveLabelEl.className = 'pl-name';
  const workCountdownEl = document.createElement('span');
  workCountdownEl.className = 'pl-countdown';
  const workRewardEl = document.createElement('span');
  workRewardEl.className = 'pl-note';
  const undoRecallBtn = makeButton('Undo', 'pl-btn');
  workActiveRow.append(workActiveLabelEl, workCountdownEl, workRewardEl, undoRecallBtn);

  const workTradeRow = document.createElement('div');
  workTradeRow.className = 'pl-chip-row';
  const tradeBtns = new Map<TradeId, HTMLButtonElement>();
  for (const opt of TRADE_OPTIONS) {
    const btn = makeButton(opt.label, 'pl-btn pl-btn-small');
    btn.dataset.trade = opt.value;
    btn.setAttribute('aria-pressed', 'false');
    tradeBtns.set(opt.value, btn);
    workTradeRow.append(btn);
  }

  const workModeRow = document.createElement('div');
  workModeRow.className = 'pl-chip-row';
  const modeBtns = new Map<ActivityMode, HTMLButtonElement>();
  for (const opt of WORK_MODE_OPTIONS) {
    const btn = makeButton(opt.label, 'pl-btn pl-btn-small');
    btn.dataset.mode = opt.value;
    btn.setAttribute('aria-pressed', String(opt.value === workMode));
    modeBtns.set(opt.value, btn);
    workModeRow.append(btn);
  }

  const workIdleRow = document.createElement('div');
  workIdleRow.className = 'pl-row';
  const quickErrandBtn = makeButton('Quick errand (2m)', 'pl-btn pl-btn-primary');
  const practiceBtn = makeButton('Practice (10m)', 'pl-btn');
  const workOrderBtn = makeButton('Work order (25m)', 'pl-btn');
  const workRecoveryToastBtn = makeButton('Have some toast', 'pl-btn');
  workIdleRow.append(quickErrandBtn, practiceBtn, workOrderBtn);

  const workDescEl = document.createElement('p');
  workDescEl.className = 'pl-note';
  workDescEl.textContent = `Errand: −${ERRAND_DEF.staminaCost}s/−${ERRAND_DEF.fullnessCost}f → +${ERRAND_DEF.coinReward}c/+${ERRAND_DEF.xpReward}xp · Practice: −${PRACTICE_DEF.staminaCost}s/−${PRACTICE_DEF.fullnessCost}f → +${PRACTICE_DEF.xpReward}xp · Order: −${WORK_ORDER_DEF.staminaCost}s/−${WORK_ORDER_DEF.fullnessCost}f → +${WORK_ORDER_DEF.coinReward}c/+${WORK_ORDER_DEF.xpReward}xp.`;

  const workReasonEl = document.createElement('p');
  workReasonEl.className = 'pl-reason';

  // Home panel
  const homePanel = panels.get('home')!;
  const chairFieldset = document.createElement('fieldset');
  chairFieldset.className = 'pl-fieldset';
  const chairLegend = document.createElement('legend');
  chairLegend.textContent = 'Armchair spot';
  const chairRow = document.createElement('div');
  chairRow.className = 'pl-chip-row';
  const chairBtns = new Map<ChairSpot, HTMLButtonElement>();
  for (const opt of CHAIR_OPTIONS) {
    const btn = makeButton(opt.label, 'pl-btn');
    btn.dataset.chairSpot = opt.value;
    btn.setAttribute('aria-pressed', 'false');
    chairBtns.set(opt.value, btn);
    chairRow.append(btn);
  }
  chairFieldset.append(chairLegend, chairRow);

  const lookForm = document.createElement('form');
  lookForm.className = 'pl-look-form';
  lookForm.noValidate = true;

  const lookNameId = `pl-look-name-${uid}`;
  const lookNameLabel = document.createElement('label');
  lookNameLabel.className = 'pl-field';
  lookNameLabel.htmlFor = lookNameId;
  lookNameLabel.textContent = 'Name';

  const lookNameInput = document.createElement('input');
  lookNameInput.id = lookNameId;
  lookNameInput.className = 'pl-input';
  lookNameInput.type = 'text';
  lookNameInput.maxLength = 32;
  lookNameInput.required = true;
  lookNameLabel.append(lookNameInput);

  const lookRow = document.createElement('div');
  lookRow.className = 'pl-row';
  const saveNameBtn = makeButton('Save name', 'pl-btn');
  saveNameBtn.type = 'submit';
  lookRow.append(lookNameLabel, saveNameBtn);

  const lookErrorEl = document.createElement('p');
  lookErrorEl.className = 'pl-reason';

  const lookCardiganFieldset = document.createElement('fieldset');
  lookCardiganFieldset.className = 'pl-fieldset';
  const lookCardiganLegend = document.createElement('legend');
  lookCardiganLegend.textContent = 'Cardigan';
  const lookCardiganRow = document.createElement('div');
  lookCardiganRow.className = 'pl-chip-row';
  const lookCardiganBtns = new Map<CardiganColor, HTMLButtonElement>();
  for (const opt of CARDIGAN_OPTIONS) {
    const btn = makeButton(opt.label, 'pl-btn');
    btn.dataset.cardigan = opt.value;
    btn.setAttribute('aria-pressed', 'false');
    lookCardiganBtns.set(opt.value, btn);
    lookCardiganRow.append(btn);
  }
  lookCardiganFieldset.append(lookCardiganLegend, lookCardiganRow);

  lookForm.append(lookRow, lookCardiganFieldset);

  const exportRow = document.createElement('div');
  exportRow.className = 'pl-row';
  const openRoomEditorBtn = makeButton('Decorate & Homes', 'pl-btn pl-btn-primary');
  const openMirrorBtn = makeButton('Open Mirror', 'pl-btn');
  const openDrawerBtn = makeButton('Junk Drawer', 'pl-btn');
  const exportBtn = makeButton('Export save', 'pl-btn');
  const importLabel = makeImport('Import save', 'pl-btn');
  const keptBtn = makeButton('', 'pl-btn');
  keptBtn.hidden = true;
  listen(keptBtn, 'click', () => void hooks.onKeptHome());
  exportRow.append(openRoomEditorBtn, openMirrorBtn, openDrawerBtn, exportBtn, importLabel, keptBtn);

  // Atmosphere, Desk & Glass Pear Porch Light card (F05/F06)
  const atmosphereCardEl = document.createElement('div');
  atmosphereCardEl.className = 'pl-life-card';
  const atmosphereRow = document.createElement('div');
  atmosphereRow.className = 'pl-row';
  const soundToggleBtn = makeButton('Sound: Off', 'pl-btn pl-btn-small');
  const lightSelect = document.createElement('select');
  lightSelect.className = 'pl-input';
  lightSelect.setAttribute('aria-label', 'Lighting');
  for (const [val, label] of [
    ['auto', 'Light: Auto (Breckenridge)'],
    ['dawn', 'Dawn'],
    ['noon', 'Noon'],
    ['afternoon', 'Afternoon'],
    ['dusk', 'Dusk'],
    ['night', 'Night'],
  ] as const) {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = label;
    lightSelect.append(opt);
  }
  const rainToggleBtn = makeButton('Rain: Off', 'pl-btn pl-btn-small');
  const motionToggleBtn = makeButton('Reduced motion: Off', 'pl-btn pl-btn-small');
  const deskToggleBtn = makeButton('Desk view', 'pl-btn pl-btn-small');
  atmosphereRow.append(soundToggleBtn, lightSelect, rainToggleBtn, motionToggleBtn, deskToggleBtn);

  const porchLightRow = document.createElement('div');
  porchLightRow.className = 'pl-row';
  const porchLightStatusEl = document.createElement('span');
  porchLightStatusEl.className = 'pl-note';
  const porchMotifSelect = document.createElement('select');
  porchMotifSelect.className = 'pl-input';
  porchMotifSelect.setAttribute('aria-label', 'Porch light projection motif');
  for (const [val, label] of [
    ['', 'Glass pear glow'],
    ['sun', 'Sun motif'],
    ['loaf', 'Loaf motif'],
    ['cat', 'Tabby motif'],
  ] as const) {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = label;
    porchMotifSelect.append(opt);
  }
  porchLightRow.append(porchLightStatusEl, porchMotifSelect);
  atmosphereCardEl.append(atmosphereRow, porchLightRow);

  const roomEditorHostEl = document.createElement('div');
  roomEditorHostEl.className = 'pl-editor-host';
  roomEditorHostEl.style.width = '100%';

  const drawerHostEl = document.createElement('div');
  drawerHostEl.className = 'pl-drawer-host';
  drawerHostEl.style.width = '100%';

  const mirrorHostEl = document.createElement('div');
  mirrorHostEl.className = 'pl-mirror-host';
  mirrorHostEl.style.width = '100%';

  const notebookEl = document.createElement('div');
  notebookEl.className = 'pl-notebook';
  const notebookTitle = document.createElement('p');
  notebookTitle.className = 'pl-notebook-title';
  notebookTitle.textContent = 'Notebook';
  const notebookListEl = document.createElement('div');
  notebookListEl.style.display = 'flex';
  notebookListEl.style.flexDirection = 'column';
  notebookListEl.style.gap = '0.35rem';
  notebookEl.append(notebookTitle, notebookListEl);

  homePanel.append(chairFieldset, lookForm, exportRow);

  // Mount persistent root wrappers
  root.replaceChildren(stageEl, liveEl);

  // --- Helper actions ---
  function selectPortrait(id: CharacterPresetId): void {
    moveInPreset = id;
    for (const [key, button] of portraitChoices) {
      button.setAttribute('aria-pressed', String(id === key));
    }
    moveInCardiganFieldset.hidden = id !== 'robin';
    const preset = PRESET_BY_ID[id];
    portraitNote.textContent = `${preset.label} · ${preset.note} Edit any detail in the Mirror after moving in.`;
  }

  function syncMoveInCardiganButtons(): void {
    for (const [color, btn] of moveInCardiganBtns) {
      btn.setAttribute('aria-pressed', String(color === moveInCardigan));
    }
  }

  function setMoveInError(message: string | null): void {
    if (message) {
      moveInErrorEl.textContent = message;
      moveInNameInput.setAttribute('aria-invalid', 'true');
      syncChildren(moveInForm, [
        moveInNameField,
        moveInPresetField,
        moveInShellField,
        moveInCardiganFieldset,
        moveInErrorEl,
        moveInActionsRow,
      ]);
    } else {
      moveInErrorEl.textContent = '';
      moveInNameInput.removeAttribute('aria-invalid');
      syncChildren(moveInForm, [
        moveInNameField,
        moveInPresetField,
        moveInShellField,
        moveInCardiganFieldset,
        moveInActionsRow,
      ]);
    }
  }

  function setLookError(message: string | null): void {
    if (message) {
      lookErrorEl.textContent = message;
      lookNameInput.setAttribute('aria-invalid', 'true');
      syncChildren(lookForm, [lookRow, lookErrorEl, lookCardiganFieldset]);
    } else {
      lookErrorEl.textContent = '';
      lookNameInput.removeAttribute('aria-invalid');
      syncChildren(lookForm, [lookRow, lookCardiganFieldset]);
    }
  }

  function closeBench(): void {
    if (benchHandle) {
      benchHandle.dispose();
      benchHandle = null;
    }
    benchOpen = false;
    benchHostEl.replaceChildren();
  }

  function closeTinRoof(): void {
    if (tinRoofHandle) {
      tinRoofHandle.dispose();
      tinRoofHandle = null;
    }
    tinRoofOpen = false;
    tinRoofHostEl.replaceChildren();
  }

  function closeGarden(): void {
    if (gardenHandle) {
      gardenHandle.dispose();
      gardenHandle = null;
    }
    gardenOpen = false;
    gardenHostEl.replaceChildren();
  }

  function openTinRoof(): void {
    if (disposed || !lastView) return;
    closeBench();
    closeGarden();
    closeTinRoof();
    tinRoofOpen = true;
    tinRoofHandle = mountTinRoof(
      tinRoofHostEl,
      {
        seed: lastView.state.header.seed,
        rainEnabled: lastView.state.home.life.rainEnabled,
        initialTunes: lastView.state.home.life.tunes,
      },
      {
        onSaveTune: (tune) => hooks.onSaveTune(tune),
        onLeaveOnChime: (tune) => hooks.onLeaveTune(tune),
        onVesselTap: (vessel) => hooks.onVesselTap(vessel),
        onPlayTune: (beats) => hooks.onPlayTune(beats),
        onClose: () => {
          closeTinRoof();
          leave(openTinRoofBtn);
        },
      },
    );
    render();
  }

  function openGarden(): void {
    if (disposed || !lastView) return;
    closeBench();
    closeTinRoof();
    closeGarden();
    gardenOpen = true;
    gardenHandle = mountWindowsillGarden(gardenHostEl, lastView.state.home.life.garden, {
      onSaveArrangement: (pots, waterSlots) => hooks.onSaveGarden(pots, waterSlots),
      onHarvest: (pots, waterSlots, bloomLabel) => hooks.onHarvestGarden(pots, waterSlots, bloomLabel),
      onClose: () => {
        closeGarden();
        leave(openGardenBtn);
      },
    });
    render();
  }

  function closeMirror(): void {
    if (mirrorHandle) {
      mirrorHandle.dispose();
      mirrorHandle = null;
    }
    mirrorOpen = false;
    mirrorHostEl.replaceChildren();
  }

  function closeDrawer(): void {
    if (drawerHandle) {
      drawerHandle.dispose();
      drawerHandle = null;
    }
    drawerOpen = false;
    drawerHostEl.replaceChildren();
  }

  function closeRoomEditor(): void {
    if (roomEditorHandle) {
      roomEditorHandle.dispose();
      roomEditorHandle = null;
    }
    roomEditorOpen = false;
    roomEditorHostEl.replaceChildren();
  }

  function openRoomEditor(): void {
    if (disposed || !lastView) return;
    closeMirror();
    closeDrawer();
    closeRoomEditor();
    roomEditorOpen = true;
    roomEditorHandle = mountRoomEditor(roomEditorHostEl, lastView.state, {
      onCommitLayout: async (shellId, placements) => {
        const err = await hooks.onCommitLayout(shellId, placements);
        if (err && roomEditorHandle) {
          roomEditorHandle.setError(err);
        } else if (roomEditorHandle) {
          roomEditorHandle.setError('');
        }
      },
      onSwitchShell: async (shellId) => {
        await hooks.onSwitchShell(shellId);
      },
      onBuyItem: async (catalogId) => {
        await hooks.onBuyItem(catalogId);
      },
      onRecolorItem: async (itemId, color) => {
        await hooks.onRecolorItem(itemId, color);
      },
      onClose: () => {
        closeRoomEditor();
        leave(openRoomEditorBtn);
      },
    });
    render();
  }

  function openDrawer(): void {
    if (disposed || !lastView) return;
    closeMirror();
    closeRoomEditor();
    closeDrawer();
    drawerOpen = true;
    void hooks.onOpenDrawer();
    drawerHandle = mountJunkDrawer(drawerHostEl, {
      drawer: lastView.state.home.drawer,
      savedLoaves: lastView.state.history.savedLoaves,
      blobUsage: lastView.blobUsage,
      hidePersonalArt: lastView.hidePersonalArt,
      imageLookup: (sourceId) => lastView?.imageLookup(sourceId) ?? null,
      onUnlockAll: () => hooks.onUnlockAllMotifs(),
      onSaveDesign: (d) => hooks.onSaveDesign(d),
      onCloneDesign: (id) => hooks.onCloneDesign(id),
      onPlaceOrUpdate: (p) => hooks.onPlaceOrUpdate(p),
      onRemovePlacement: (id) => hooks.onRemovePlacement(id),
      onDeleteEverywhere: (id) => hooks.onDeleteEverywhere(id),
      onAddPersonalImage: (rec, design) => hooks.onAddPersonalImage(rec, design),
      onToggleHidePersonalArt: (hide) => hooks.onToggleHidePersonalArt(hide),
      onExportStandard: () => hooks.onExportSave(),
      onExportArtworkBackup: () => hooks.onExportArtworkBackup(),
      onRestoreArtworkBackup: (text) => hooks.onRestoreArtworkBackup(text),
      onClose: () => {
        closeDrawer();
        leave(openDrawerBtn);
      },
    });
    render();
  }

  function openMirror(): void {
    if (disposed || !lastView) return;
    closeDrawer();
    closeRoomEditor();
    closeMirror();
    mirrorOpen = true;
    mirrorHandle = mountMirror(mirrorHostEl, {
      initialAppearance: lastView.state.resident.appearance,
      initialDraft: lastView.state.resident.mirrorDraft,
      savedLooks: lastView.state.resident.savedLooks,
      loafMark: lastView.state.home.latestLoaf,
      seed: lastView.state.header.seed,
      onApply: async (appearance) => {
        await hooks.onApplyAppearance(appearance);
      },
      onDraftChange: async (draft) => {
        await hooks.onSaveMirrorDraft(draft);
      },
      onDiscardDraft: async () => {
        await hooks.onDiscardMirrorDraft();
      },
      onSaveLook: async (label, appearance) => {
        await hooks.onSaveLook(label, appearance);
      },
      onDeleteLook: async (lookId) => {
        await hooks.onDeleteLook(lookId);
      },
      onClose: () => {
        closeMirror();
        leave(openMirrorBtn);
      },
    });
    render();
  }

  function openBench(): void {
    if (disposed) return;
    closeTinRoof();
    closeGarden();
    closeBench();
    benchOpen = true;
    const reduced =
      Boolean(lastView?.state.settings.reducedMotion) ||
      (typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    benchHandle = mountBreadBench(benchHostEl, {
      reducedMotion: reduced,
      initialRecipe: lastView?.state.home.latestLoaf ?? null,
      onBake: async (recipe, eatNow) => {
        closeBench();
        await hooks.onBakeLoaf(recipe, eatNow);
        leave(openBenchBtn);
      },
      onClose: () => {
        closeBench();
        leave(openBenchBtn);
      },
    });
    render();
  }

  function renderNotebookItem(entry: NotebookEntry): HTMLElement {
    const item = document.createElement('div');
    item.className = 'pl-notebook-item';

    const thumb = document.createElement('canvas');
    thumb.className = 'pl-notebook-thumb';
    thumb.width = 56;
    thumb.height = 38;
    const tctx = thumb.getContext('2d');
    if (tctx) {
      paintBakedLoaf(tctx, entry.loaf, 28, 21, 20, 12, { baked: true, showFlour: true });
    }

    const body = document.createElement('div');
    body.className = 'pl-notebook-body';
    const line = document.createElement('p');
    line.className = 'pl-notebook-line';
    line.textContent = entry.pinned ? `★ ${entry.line}` : entry.line;

    const actions = document.createElement('div');
    actions.className = 'pl-chip-row';
    actions.style.justifyContent = 'flex-start';

    const replayBtn = makeButton('Replay', 'pl-btn pl-btn-small');
    replayBtn.addEventListener('click', () => {
      void hooks.onReplayNotebookEntry(entry.id);
    });
    const pinBtn = makeButton(entry.pinned ? 'Unpin' : 'Pin', 'pl-btn pl-btn-small');
    pinBtn.addEventListener('click', () => {
      void hooks.onTogglePinNotebookEntry(entry.id);
    });
    const delBtn = makeButton('Delete note', 'pl-btn pl-btn-small');
    delBtn.addEventListener('click', () => {
      void hooks.onDeleteNotebookEntry(entry.id);
    });

    actions.append(replayBtn, pinBtn, delBtn);
    body.append(line, actions);
    item.append(thumb, body);
    return item;
  }

  function syncTabAttributes(): void {
    const tabindexTarget = activeTab ?? focusedTab;
    for (const tab of TAB_ORDER) {
      const btn = tabBtns.get(tab)!;
      const isSelected = activeTab === tab;
      btn.setAttribute('aria-selected', String(isSelected));
      btn.tabIndex = tab === tabindexTarget ? 0 : -1;
    }
    if (activeTab) {
      syncChildren(panelSlotEl, [panels.get(activeTab)!]);
    } else {
      syncChildren(panelSlotEl, []);
    }
  }

  function render(): void {
    if (disposed) return;

    if (moveInFormOpen) {
      syncMoveInCardiganButtons();
      syncChildren(stageEl, [moveInForm]);
      return;
    }

    if (!lastView) {
      syncChildren(stageEl, []);
      return;
    }

    const view = lastView;
    const { state } = view;

    if (!state.home.movedIn && !view.isGuest) {
      syncChildren(stageEl, [welcomeEl]);
      return;
    }

    // Status bar
    setTextIfChanged(nameEl, state.resident.name);
    setTextIfChanged(
      staminaToggleBtn,
      `Stamina ${Math.round(state.resident.meters.stamina)}`,
    );
    staminaToggleBtn.setAttribute('aria-expanded', String(staminaExpanded));

    setTextIfChanged(
      fullnessTextEl,
      `Fullness ${Math.round(state.resident.meters.fullness)}`,
    );
    setTextIfChanged(joyTextEl, `Joy ${Math.round(state.resident.meters.joy)}`);
    setTextIfChanged(coinsTextEl, `Coins ${Math.round(state.coins)}`);

    const badgeText = view.isGuest
      ? 'Guest visit · not saved'
      : view.status.mode === 'temporary_play' ||
          view.status.mode === 'recovery_future_schema'
        ? 'Temporary visit. Export before closing.'
        : view.status.storageLabel;
    setTextIfChanged(storageBadgeEl, badgeText);

    const statusChildren: HTMLElement[] = [nameEl, staminaToggleBtn, storageBadgeEl];
    if (view.isGuest) {
      statusChildren.push(guestMakeBtn);
    } else if (view.role === 'mirror') {
      statusChildren.push(mirrorBadgeEl);
    }
    statusChildren.push(roomListBtn, helpBtn);
    syncChildren(statusBarEl, statusChildren);
    roomListBtn.setAttribute('aria-expanded', String(infoOpen === 'room'));
    helpBtn.setAttribute('aria-expanded', String(infoOpen === 'help'));
    syncInfo(state);

    // Care panel dynamic Leave It Out, Pet Companion, and Preference Suggestion
    const isNapping = state.activity?.kind === 'nap';
    favoriteMealBtn.disabled = state.coins < FAVORITE_MEAL_DEF.coinCost;
    napBtn.disabled = Boolean(state.activity);
    syncChildren(careRow, isNapping ? [toastBtn, favoriteMealBtn, careWakeBtn] : [toastBtn, favoriteMealBtn, napBtn]);
    const careChildren: HTMLElement[] = [careRow, careNote];

    const pendingSug = state.home.life.preferences.pendingSuggestion;
    if (pendingSug) {
      setTextIfChanged(
        suggestionTextEl,
        `Make "${ROUTINE_LABELS[pendingSug]}" ${state.resident.name}'s usual?`,
      );
      careChildren.push(suggestionBannerEl);
    }

    const inviteRowChildren: HTMLElement[] = [];
    if (state.history.pendingInvitation) {
      setTextIfChanged(
        careInviteNote,
        `Invitation left out (${state.history.pendingInvitation.kind.replace('_', ' ')}) · waiting for ${state.resident.name}.`,
      );
      inviteRowChildren.push(pickUpBtn, clearTableBtn);
      careChildren.push(careInviteNote, careInviteRow);
    } else {
      if (state.home.latestLoaf || state.history.returnedOffer) {
        setTextIfChanged(
          careInviteNote,
          state.history.returnedOffer
            ? 'Your returned slice is ready to leave out again.'
            : 'Leave a slice, fabric swatch, tune, or chair spot out.',
        );
        inviteRowChildren.push(leaveOutBtn);
      } else {
        setTextIfChanged(careInviteNote, 'Leave a fabric swatch, tune, or chair spot out.');
      }
      inviteRowChildren.push(leaveFabricBtn, leaveChimeBtn, leaveChairBtn);
      careChildren.push(careInviteNote, careInviteRow);
    }
    if (state.home.extraPlate) {
      inviteRowChildren.push(checkPlateBtn);
      if (!careChildren.includes(careInviteRow)) {
        careChildren.push(careInviteRow);
      }
      if (extraPlateShown) {
        setTextIfChanged(extraPlateQuote, state.home.extraPlate.line);
        careChildren.push(extraPlateQuote);
      }
    }
    syncChildren(careInviteRow, inviteRowChildren);

    // Pet companion sync
    const pet = state.home.life.pet;
    if (petStatusSelect.value !== pet.status) petStatusSelect.value = pet.status;
    if (petSpeciesSelect.value !== pet.species) petSpeciesSelect.value = pet.species;
    if (petCoatSelect.value !== pet.coat) petCoatSelect.value = pet.coat;
    if (petTempSelect.value !== pet.temperament) petTempSelect.value = pet.temperament;
    patPetBtn.disabled = pet.status === 'just_us';
    setTextIfChanged(
      petBondEl,
      pet.status === 'just_us' ? 'Just the two of you' : `${pet.name} · bond ${pet.bond}`,
    );
    careChildren.push(petCardEl);
    syncChildren(carePanel, careChildren);

    // Play panel dynamic activity toggle
    if (benchOpen && benchHandle) {
      syncChildren(playPanel, [benchHostEl]);
    } else if (tinRoofOpen && tinRoofHandle) {
      tinRoofHandle.update(state.home.life.tunes);
      syncChildren(playPanel, [tinRoofHostEl]);
    } else if (gardenOpen && gardenHandle) {
      gardenHandle.update(state.home.life.garden);
      syncChildren(playPanel, [gardenHostEl]);
    } else {
      const herbs = state.home.life.garden.harvestedHerbs;
      if (herbs.length > 0) {
        setTextIfChanged(playHerbNote, `Garden herbs ready for Bread Bench: ${herbs.join(', ')}.`);
        syncChildren(playPanel, [playRow, playNote, playHerbNote]);
      } else {
        syncChildren(playPanel, [playRow, playNote]);
      }
    }

    // Work panel
    const activeTrade = state.home.activeTrade;
    for (const [trade, btn] of tradeBtns) {
      btn.setAttribute('aria-pressed', String(trade === activeTrade));
      const xp = Math.round(state.resident.skills[trade]);
      const label = TRADE_OPTIONS.find((o) => o.value === trade)?.label ?? trade;
      setTextIfChanged(btn, `${label} (${xp} XP)`);
    }
    for (const [mode, btn] of modeBtns) {
      btn.setAttribute('aria-pressed', String(mode === workMode));
    }

    if (state.activity) {
      const slot = state.activity;
      const remainingMs = Math.max(0, slot.finishesAt - view.now);
      const kindLabel =
        slot.kind === 'nap'
          ? 'Nap'
          : slot.kind === 'work_order'
            ? `${slot.trade} order`
            : slot.kind === 'practice'
              ? `${slot.trade} practice`
              : `${slot.trade} errand`;
      setTextIfChanged(workActiveLabelEl, kindLabel);
      setTextIfChanged(workCountdownEl, formatCountdown(remainingMs));
      setTextIfChanged(
        workRewardEl,
        slot.kind === 'nap'
          ? `+${slot.staminaRestore ?? NAP_DEF.staminaRestore} stamina`
          : `+${slot.reward.coins} coins, +${slot.reward.xp} xp`,
      );
      if (slot.kind === 'nap') {
        undoRecallBtn.dataset.action = 'recall';
        setTextIfChanged(undoRecallBtn, 'Wake early');
      } else if (view.now <= slot.undoUntil) {
        const graceSeconds = Math.max(
          0,
          Math.ceil((slot.undoUntil - view.now) / 1000),
        );
        undoRecallBtn.dataset.action = 'undo';
        setTextIfChanged(undoRecallBtn, `Undo (${graceSeconds}s)`);
      } else {
        undoRecallBtn.dataset.action = 'recall';
        setTextIfChanged(undoRecallBtn, 'Recall');
      }
      syncChildren(workPanel, [workActiveRow, workTradeRow]);
    } else {
      const lowFullness = state.resident.meters.fullness < MIN_WORK_FULLNESS;
      quickErrandBtn.disabled = lowFullness || state.resident.meters.stamina < ERRAND_DEF.staminaCost;
      practiceBtn.disabled = lowFullness || state.resident.meters.stamina < PRACTICE_DEF.staminaCost;
      workOrderBtn.disabled = lowFullness || state.resident.meters.stamina < WORK_ORDER_DEF.staminaCost;

      const blockedAny = quickErrandBtn.disabled || practiceBtn.disabled || workOrderBtn.disabled;
      if (blockedAny) {
        const reasons: string[] = [];
        if (lowFullness) reasons.push(`Need ${MIN_WORK_FULLNESS} fullness to depart`);
        if (state.resident.meters.stamina < WORK_ORDER_DEF.staminaCost) {
          reasons.push(`Need more stamina for longer work`);
        }
        setTextIfChanged(workReasonEl, reasons.join(' · '));
        syncChildren(workIdleRow, [quickErrandBtn, practiceBtn, workOrderBtn, workRecoveryToastBtn]);
        syncChildren(workPanel, [workTradeRow, workModeRow, workIdleRow, workDescEl, workReasonEl]);
      } else {
        syncChildren(workIdleRow, [quickErrandBtn, practiceBtn, workOrderBtn]);
        syncChildren(workPanel, [workTradeRow, workModeRow, workIdleRow, workDescEl]);
      }
    }

    // Home panel
    for (const [spot, btn] of chairBtns) {
      btn.setAttribute('aria-pressed', String(state.home.chairSpot === spot));
    }

    const incomingName = state.resident.name;
    const isLookNameFocused =
      typeof document !== 'undefined' && document.activeElement === lookNameInput;
    if (!isLookNameFocused && (!lookNameDirty || incomingName !== lastSyncedLookName)) {
      if (lookNameInput.value !== incomingName) {
        lookNameInput.value = incomingName;
      }
      lookNameDirty = false;
    }
    lastSyncedLookName = incomingName;

    lookCardiganFieldset.hidden = state.resident.appearance.wardrobe.outerwear !== 'cardigan';
    for (const [color, btn] of lookCardiganBtns) {
      const hex = color === 'brick' ? '#975347' : '#38615a';
      btn.setAttribute('aria-pressed', String(state.resident.appearance.wardrobe.outerwearColor.toLowerCase() === hex));
    }

    // Atmosphere & Glass Pear Porch Light sync
    setTextIfChanged(soundToggleBtn, state.settings.soundEnabled ? 'Sound: On' : 'Sound: Off');
    soundToggleBtn.setAttribute('aria-pressed', String(state.settings.soundEnabled));
    if (lightSelect.value !== state.settings.lightOverride) {
      lightSelect.value = state.settings.lightOverride;
    }
    setTextIfChanged(rainToggleBtn, state.home.life.rainEnabled ? 'Rain: On' : 'Rain: Off');
    rainToggleBtn.setAttribute('aria-pressed', String(state.home.life.rainEnabled));
    setTextIfChanged(
      motionToggleBtn,
      state.settings.reducedMotion ? 'Reduced motion: On' : 'Reduced motion: Off',
    );
    motionToggleBtn.setAttribute('aria-pressed', String(state.settings.reducedMotion));

    const pl = state.home.life.porchLight;
    if (pl.unlocked) {
      setTextIfChanged(
        porchLightStatusEl,
        `Glass pear porch light unlocked (${pl.displayedCreationsCount} creations displayed).`,
      );
      porchMotifSelect.hidden = false;
      const mv = pl.projectedMotifId ?? '';
      if (porchMotifSelect.value !== mv) porchMotifSelect.value = mv;
    } else {
      setTextIfChanged(
        porchLightStatusEl,
        `Porch light chapter: ${pl.displayedCreationsCount}/3 displayed creations.`,
      );
      porchMotifSelect.hidden = true;
    }

    // Home panel dynamic Mirror/Drawer toggle & Notebook entries
    setTextIfChanged(
      openMirrorBtn,
      state.resident.mirrorDraft ? 'Resume Mirror draft' : 'Open Mirror',
    );
    if (roomEditorOpen && roomEditorHandle) {
      roomEditorHandle.update(state);
      syncChildren(homePanel, [roomEditorHostEl]);
    } else if (mirrorOpen && mirrorHandle) {
      mirrorHandle.updateSavedLooks(state.resident.savedLooks);
      syncChildren(homePanel, [mirrorHostEl]);
    } else if (drawerOpen && drawerHandle) {
      drawerHandle.update({
        drawer: state.home.drawer,
        savedLoaves: state.history.savedLoaves,
        blobUsage: view.blobUsage,
        hidePersonalArt: view.hidePersonalArt,
      });
      syncChildren(homePanel, [drawerHostEl]);
    } else {
      const entries = state.history.notebook;
      const notebookKey = entries.map((e) => `${e.id}:${e.pinned ? 1 : 0}`).join('|');
      if (entries.length > 0) {
        if (notebookKey !== renderedNotebookKey) {
          renderedNotebookKey = notebookKey;
          const ordered = [...entries].reverse();
          notebookListEl.replaceChildren(...ordered.map(renderNotebookItem));
        }
        syncChildren(homePanel, [chairFieldset, lookForm, exportRow, atmosphereCardEl, notebookEl]);
      } else {
        renderedNotebookKey = '';
        syncChildren(homePanel, [chairFieldset, lookForm, exportRow, atmosphereCardEl]);
      }
    }

    keptBtn.hidden = !view.kept || view.isGuest;
    if (view.kept) {
      setTextIfChanged(keptBtn, view.kept.name === null ? 'Download the unreadable home' : `Swap back to ${view.kept.name}’s earlier home`);
    }

    // Assemble main HUD stage
    syncTabAttributes();
    const stageChildren: HTMLElement[] = [statusBarEl];
    if (staminaExpanded) {
      stageChildren.push(meterDetailsEl);
    }
    if (infoOpen) stageChildren.push(infoEl);
    if (view.status.notice && !view.isGuest) {
      setTextIfChanged(noticeEl, view.status.notice);
      stageChildren.push(noticeEl);
    }
    stageChildren.push(tabsEl, panelSlotEl);
    syncChildren(stageEl, stageChildren);
  }

  function runRoomAction(action: RoomAction): void {
    const show = (tab: PanelTab, open: () => void, host: HTMLElement) => {
      activeTab = tab;
      focusedTab = tab;
      infoOpen = null;
      open();
      enter(host);
    };
    if (action === 'bench') show('play', openBench, benchHostEl);
    else if (action === 'garden') show('play', openGarden, gardenHostEl);
    else if (action === 'mirror') show('home', openMirror, mirrorHostEl);
    else if (action === 'drawer') show('home', openDrawer, drawerHostEl);
    else if (action === 'plate') revealExtraPlate();
    else if (action === 'desk') hooks.onToggleDeskMode();
    else if (action === 'toast') void hooks.onEatToast();
    else if (action === 'nap') void hooks.onStartNap();
    else if (action === 'pat') void hooks.onPetCompanion();
    else void hooks.onSwapChair(lastView?.state.home.chairSpot === 'window' ? 'hearth' : 'window');
  }

  function syncInfo(state: PorchlightState): void {
    if (!infoOpen) {
      infoKey = '';
      return;
    }
    const entries = infoOpen === 'room' ? describeRoom(state) : [];
    const key = infoOpen + JSON.stringify(entries);
    if (key === infoKey) return;
    infoKey = key;
    const focusedId = infoEl.contains(document.activeElement)
      ? (document.activeElement as HTMLElement).dataset.entry
      : undefined;
    const heading = document.createElement('h2');
    heading.className = 'pl-subhead';
    if (infoOpen === 'help') {
      heading.textContent = 'How this works';
      const list = document.createElement('ul');
      list.className = 'pl-help-list';
      for (const [term, text] of HELP_LINES) {
        const li = document.createElement('li');
        const strong = document.createElement('strong');
        strong.textContent = `${term} `;
        li.append(strong, text);
        list.append(li);
      }
      infoEl.replaceChildren(heading, list);
    } else {
      heading.textContent = 'Around the room';
      const list = document.createElement('ul');
      list.className = 'pl-room-list';
      for (const entry of entries) {
        const li = document.createElement('li');
        const words = document.createElement('div');
        const name = document.createElement('strong');
        name.textContent = entry.label;
        const where = document.createElement('span');
        where.className = 'pl-room-where';
        where.textContent = ` ${entry.where}`;
        const text = document.createElement('p');
        text.textContent = entry.text;
        words.append(name, where, text);
        li.append(words);
        if (entry.action) {
          const { action } = entry;
          const btn = makeButton(entry.actionLabel ?? 'Use', 'pl-btn pl-btn-small');
          btn.dataset.entry = entry.id;
          btn.addEventListener('click', () => {
            if (!disposed) runRoomAction(action);
          });
          li.append(btn);
        }
        list.append(li);
      }
      infoEl.replaceChildren(heading, list);
      if (focusedId) infoEl.querySelector<HTMLElement>(`[data-entry="${CSS.escape(focusedId)}"]`)?.focus();
    }
    infoEl.setAttribute('aria-label', heading.textContent ?? '');
  }

  /** Moves the keyboard into something that just opened. */
  function enter(host: HTMLElement): void {
    if (host.contains(document.activeElement)) return;
    host.querySelector<HTMLElement>('button:not(:disabled), select, input, [tabindex="0"]')?.focus();
  }

  /** Puts the keyboard back where it was before something opened. */
  function leave(opener: HTMLElement): void {
    render();
    if (opener.isConnected) opener.focus();
    else tabBtns.get(focusedTab)?.focus();
  }

  function openMoveInForm(): void {
    if (disposed) return;
    moveInFormOpen = true;
    moveInNameInput.value = lastView?.state.resident.name || 'Robin';
    moveInCardigan = lastView?.state.resident.cardiganColor ?? 'mesquite';
    moveInShellId = lastView?.state.home.shellId ?? 'mesquite_cottage';
    moveInShellSelect.value = moveInShellId;
    // Paint thumbnails once, and only for players who open this form.
    if (!portraitChoices.size) {
      for (const preset of CHARACTER_PRESETS) {
        const button = portraitButton(preset);
        listen(button, 'click', () => selectPortrait(preset.id));
        portraitChoices.set(preset.id, button);
        portraitGrid.append(button);
      }
    }
    selectPortrait(lastView?.state.resident.presetId ?? 'robin');
    setMoveInError(null);
    if (lastView) {
      render();
    } else {
      syncMoveInCardiganButtons();
      syncChildren(stageEl, [moveInForm]);
    }
    moveInNameInput.focus();
  }

  // --- Wire event listeners ---
  listen(welcomeMakeBtn, 'click', () => {
    openMoveInForm();
  });

  listen(welcomeLookBtn, 'click', () => {
    void hooks.onLookAround();
  });

  for (const [which, btn] of [['room', roomListBtn], ['help', helpBtn]] as const) {
    listen(btn, 'click', () => {
      infoOpen = infoOpen === which ? null : which;
      render();
      if (infoOpen) infoEl.focus();
    });
  }
  listen(infoEl, 'keydown', (event) => {
    if (event.key !== 'Escape') return;
    const opener = infoOpen === 'room' ? roomListBtn : helpBtn;
    infoOpen = null;
    leave(opener);
  });

  listen(guestMakeBtn, 'click', () => {
    openMoveInForm();
  });

  listen(shufflePortrait, 'click', () => {
    const others = CHARACTER_PRESETS.filter(({ id }) => id !== moveInPreset);
    const index = sampleInt(lastView?.state.header.seed ?? 17, portraitShuffles++, 0, others.length - 1);
    selectPortrait(others[index.value].id);
  });

  for (const [color, btn] of moveInCardiganBtns) {
    listen(btn, 'click', () => {
      moveInCardigan = color;
      syncMoveInCardiganButtons();
    });
  }

  listen(moveInNameInput, 'input', () => {
    if (moveInErrorEl.textContent) {
      setMoveInError(null);
    }
  });

  listen(moveInBackBtn, 'click', () => {
    moveInFormOpen = false;
    setMoveInError(null);
    leave(lastView?.isGuest ? guestMakeBtn : welcomeMakeBtn);
  });

  listen(moveInShellSelect, 'change', () => {
    moveInShellId = moveInShellSelect.value as HomeShellId;
  });

  listen(moveInForm, 'submit', (event) => {
    event.preventDefault();
    const trimmed = moveInNameInput.value.trim();
    if (!trimmed) {
      const msg = 'Please enter a name.';
      setMoveInError(msg);
      announce(msg);
      moveInNameInput.focus();
      return;
    }
    setMoveInError(null);
    moveInFormOpen = false;
    render();
    void Promise.resolve(hooks.onMoveIn({
      name: trimmed,
      presetId: moveInPreset,
      cardiganColor: moveInCardigan,
      shellId: moveInShellId,
    }))
      // The form is gone, so carry on from the first control in the room.
      .then(() => tabBtns.get('play')?.focus());
  });

  listen(staminaToggleBtn, 'click', () => {
    staminaExpanded = !staminaExpanded;
    render();
  });

  for (const [tab, btn] of tabBtns) {
    listen(btn, 'click', () => {
      focusedTab = tab;
      activeTab = activeTab === tab ? null : tab;
      syncTabAttributes();
      render();
    });
  }

  listen(tabsEl, 'keydown', (event) => {
    const currentIndex = TAB_ORDER.findIndex((t) => tabBtns.get(t) === event.target);
    if (currentIndex === -1) return;

    let nextIndex = -1;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % TAB_ORDER.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex + TAB_ORDER.length - 1) % TAB_ORDER.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = TAB_ORDER.length - 1;
    }
    if (nextIndex === -1) return;

    event.preventDefault();
    const nextTab = TAB_ORDER[nextIndex];
    focusedTab = nextTab;
    syncTabAttributes();
    tabBtns.get(nextTab)!.focus();
  });

  listen(toastBtn, 'click', () => {
    void hooks.onEatToast();
  });

  listen(favoriteMealBtn, 'click', () => {
    void hooks.onEatFavoriteMeal();
  });

  listen(napBtn, 'click', () => {
    void hooks.onStartNap();
  });

  listen(careWakeBtn, 'click', () => {
    void hooks.onRecallActivity();
  });

  listen(leaveOutBtn, 'click', () => {
    const targetId =
      lastView?.state.history.returnedOffer?.id ?? lastView?.state.home.latestLoaf?.id;
    void hooks.onLeaveItOut(targetId);
  });

  listen(leaveFabricBtn, 'click', () => {
    void hooks.onLeaveInvitation('fabric_swatch', 'Two-tone linen swatch');
  });

  listen(leaveChimeBtn, 'click', () => {
    void hooks.onLeaveInvitation('music_chime', 'Tin-roof chime');
  });

  listen(leaveChairBtn, 'click', () => {
    void hooks.onLeaveInvitation('chair_spot');
  });

  listen(suggestionAcceptBtn, 'click', () => {
    void hooks.onRespondSuggestion(true);
  });

  listen(suggestionDismissBtn, 'click', () => {
    void hooks.onRespondSuggestion(false);
  });

  listen(petStatusSelect, 'change', () => {
    void hooks.onConfigurePet({ status: petStatusSelect.value as PetStatus });
  });

  listen(petSpeciesSelect, 'change', () => {
    void hooks.onConfigurePet({ species: petSpeciesSelect.value as PetSpecies });
  });

  listen(petCoatSelect, 'change', () => {
    void hooks.onConfigurePet({ coat: petCoatSelect.value as PetCoat });
  });

  listen(petTempSelect, 'change', () => {
    void hooks.onConfigurePet({ temperament: petTempSelect.value as PetTemperament });
  });

  listen(patPetBtn, 'click', () => {
    void hooks.onPetCompanion();
  });

  listen(openTinRoofBtn, 'click', () => {
    openTinRoof();
    enter(tinRoofHostEl);
  });

  listen(openGardenBtn, 'click', () => {
    openGarden();
    enter(gardenHostEl);
  });

  listen(soundToggleBtn, 'click', () => {
    const next = !(lastView?.state.settings.soundEnabled ?? false);
    void hooks.onUpdateSettings({ soundEnabled: next });
  });

  listen(lightSelect, 'change', () => {
    void hooks.onUpdateSettings({
      lightOverride: lightSelect.value as SettingsState['lightOverride'],
    });
  });

  listen(rainToggleBtn, 'click', () => {
    const next = !(lastView?.state.home.life.rainEnabled ?? false);
    void hooks.onUpdateSettings({ rainEnabled: next });
  });

  listen(motionToggleBtn, 'click', () => {
    const next = !(lastView?.state.settings.reducedMotion ?? false);
    void hooks.onUpdateSettings({ reducedMotion: next });
  });

  listen(deskToggleBtn, 'click', () => {
    hooks.onToggleDeskMode();
  });

  listen(porchMotifSelect, 'change', () => {
    void hooks.onSetPorchLightMotif(porchMotifSelect.value || null);
  });

  listen(pickUpBtn, 'click', () => {
    void hooks.onPickUpInvitation('picked_up');
  });

  listen(clearTableBtn, 'click', () => {
    void hooks.onPickUpInvitation('target_removed');
  });

  listen(checkPlateBtn, 'click', () => {
    extraPlateShown = !extraPlateShown;
    if (extraPlateShown && lastView?.state.home.extraPlate) {
      announce(lastView.state.home.extraPlate.line);
    }
    render();
  });

  listen(playBtn, 'click', () => {
    void hooks.onPlayTogether();
  });

  listen(openBenchBtn, 'click', () => {
    openBench();
    enter(benchHostEl);
  });

  for (const [trade, btn] of tradeBtns) {
    listen(btn, 'click', () => {
      void hooks.onSwitchTrade(trade);
    });
  }

  for (const [mode, btn] of modeBtns) {
    listen(btn, 'click', () => {
      workMode = mode;
      for (const [m, b] of modeBtns) {
        b.setAttribute('aria-pressed', String(m === workMode));
      }
    });
  }

  listen(quickErrandBtn, 'click', () => {
    const trade = lastView?.state.home.activeTrade ?? 'baker';
    void hooks.onStartWorkActivity('errand', trade, workMode);
  });

  listen(practiceBtn, 'click', () => {
    const trade = lastView?.state.home.activeTrade ?? 'baker';
    void hooks.onStartWorkActivity('practice', trade, workMode);
  });

  listen(workOrderBtn, 'click', () => {
    const trade = lastView?.state.home.activeTrade ?? 'baker';
    void hooks.onStartWorkActivity('work_order', trade, workMode);
  });

  listen(workRecoveryToastBtn, 'click', () => {
    void hooks.onEatToast();
  });

  listen(undoRecallBtn, 'click', () => {
    if (undoRecallBtn.dataset.action === 'undo') {
      void hooks.onUndoActivity();
    } else {
      void hooks.onRecallActivity();
    }
  });

  for (const [spot, btn] of chairBtns) {
    listen(btn, 'click', () => {
      void hooks.onSwapChair(spot);
    });
  }

  listen(lookNameInput, 'input', () => {
    lookNameDirty = true;
    if (lookErrorEl.textContent) {
      setLookError(null);
    }
  });

  listen(lookForm, 'submit', (event) => {
    event.preventDefault();
    const trimmed = lookNameInput.value.trim();
    if (!trimmed) {
      const msg = 'Please enter a name.';
      setLookError(msg);
      announce(msg);
      lookNameInput.focus();
      return;
    }
    setLookError(null);
    lookNameDirty = false;
    lookNameInput.value = trimmed;
    void hooks.onUpdateLook({ name: trimmed });
  });

  for (const [color, btn] of lookCardiganBtns) {
    listen(btn, 'click', () => {
      void hooks.onUpdateLook({ cardiganColor: color });
    });
  }

  listen(openRoomEditorBtn, 'click', () => {
    openRoomEditor();
    enter(roomEditorHostEl);
  });

  listen(openMirrorBtn, 'click', () => {
    openMirror();
    enter(mirrorHostEl);
  });

  listen(openDrawerBtn, 'click', () => {
    openDrawer();
    enter(drawerHostEl);
  });

  listen(exportBtn, 'click', () => {
    void hooks.onExportSave();
  });

  function update(view: PorchlightUIViewState): void {
    if (disposed) return;
    lastView = view;
    render();
  }

  function announce(message: string): void {
    if (disposed) return;
    setTextIfChanged(liveEl, message);
  }

  function revealExtraPlate(): void {
    if (disposed || !lastView?.state.home.extraPlate) return;
    activeTab = 'care';
    focusedTab = 'care';
    extraPlateShown = true;
    announce(lastView.state.home.extraPlate.line);
    render();
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    closeBench();
    closeTinRoof();
    closeGarden();
    closeMirror();
    closeDrawer();
    closeRoomEditor();
    for (const cleanup of cleanups) {
      cleanup();
    }
    cleanups.length = 0;
    lastView = null;
    root.replaceChildren();
  }

  return {
    update,
    announce,
    openMoveInForm,
    revealExtraPlate,
    dispose,
  };
}
