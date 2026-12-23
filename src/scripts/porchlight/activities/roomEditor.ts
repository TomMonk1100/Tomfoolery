import {
  GRID_COLS,
  GRID_ROWS,
  ITEM_CATALOG,
  SHELL_DEFS,
  SHELL_ORDER,
  SHOP_CATALOG,
  STARTER_IDS,
  cloneShellLayout,
  type ItemCatalogId,
  type ItemDef,
  type OwnedItem,
  type PlacedItem,
  type RotationQuarter,
  type ShellLayout,
} from '../room/catalog';
import { paintModel } from '../art/furniture/kit';
import { MODELS, hasModel } from '../art/furniture/models';
import { isPaintedIn, showsInPicture } from '../art/furniture/place';
import { moveItemWithChildren, rotatedSize, validateLayout } from '../room/grid';
import type { HomeShellId, PorchlightState } from '../sim/types';

export interface RoomEditorHooks {
  onCommitLayout(shellId: HomeShellId, placements: PlacedItem[]): void | Promise<void>;
  onSwitchShell(shellId: HomeShellId): void | Promise<void>;
  onBuyItem(catalogId: ItemCatalogId): void | Promise<void>;
  onRecolorItem(itemId: string, color: string): void | Promise<void>;
  onClose(): void;
}

export interface RoomEditorHandle {
  update(state: PorchlightState): void;
  setError(message: string): void;
  dispose(): void;
}

type EditorTabId = 'layout' | 'shop' | 'homes';
type PreviewLightKey = 'dawn' | 'dusk' | 'night';

const MAX_UNDO_STEPS = 30;

const SHOP_AISLES: readonly { id: string; label: string; has(def: ItemDef): boolean }[] = [
  { id: 'table', label: 'Tables', has: (d) => d.family === 'table' },
  { id: 'seating', label: 'Seating', has: (d) => d.family === 'seating' },
  { id: 'bed', label: 'Beds', has: (d) => d.family === 'bed' },
  { id: 'pantry', label: 'Pantry', has: (d) => d.family === 'pantry' },
  { id: 'mirror', label: 'Mirrors', has: (d) => d.family === 'mirror' },
  { id: 'window', label: 'Windows', has: (d) => d.family === 'window' },
  { id: 'room', label: 'Rugs & walls', has: (d) => d.category === 'rug' || d.category === 'finish' },
  { id: 'small', label: 'Small things', has: (d) => d.family === 'decor' && d.category === 'surface' },
  { id: 'wear', label: 'Clothes', has: (d) => d.category === 'wearable' },
];

const THUMB = { width: 128, height: 96 };

/** The shop shows the same drawing that goes in the room. */
function makeThumb(id: ItemCatalogId, color: string): HTMLElement {
  if (hasModel(id)) {
    const canvas = document.createElement('canvas');
    const density = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = THUMB.width * density;
    canvas.height = THUMB.height * density;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const model = MODELS[id](color);
      const high = Math.max(...model.solids.map((s) => s.z + s.h));
      const spanX = model.w + model.d * 0.42 + 14;
      const spanY = high + model.d * 0.4 + model.w * 0.1 + 14;
      const scale = Math.min(THUMB.width / spanX, THUMB.height / spanY, 1.3) * density;
      ctx.translate(canvas.width / 2, canvas.height / 2 + (high * scale) / 2);
      ctx.scale(scale, scale);
      paintModel(ctx, model);
    }
    canvas.className = 'pl-editor-thumb';
    canvas.setAttribute('aria-hidden', 'true');
    return canvas;
  }
  const swatch = document.createElement('span');
  swatch.className = 'pl-editor-thumb pl-editor-thumb-flat';
  swatch.style.background = `repeating-linear-gradient(96deg, ${color} 0 9px, ${color}bb 9px 12px)`;
  swatch.setAttribute('aria-hidden', 'true');
  return swatch;
}

const LIGHT_LABELS: Record<PreviewLightKey, string> = {
  dawn: 'Dawn',
  dusk: 'Dusk',
  night: 'Night',
};

const SHELL_LIGHT_PALETTES: Record<
  HomeShellId,
  Record<PreviewLightKey, { bg: string; border: string; accent: string; text: string }>
> = {
  mesquite_cottage: {
    dawn: { bg: 'linear-gradient(135deg, #6d4c49, #b27b62)', border: '#e3ad7f', accent: '#f7d5a8', text: '#fff4e4' },
    dusk: { bg: 'linear-gradient(135deg, #52373d, #8d5548)', border: '#ffc077', accent: '#ffcf8f', text: '#fff1d1' },
    night: { bg: 'linear-gradient(135deg, #272233, #3f3142)', border: '#9c8db8', accent: '#ffd38c', text: '#efe6f7' },
  },
  brick_street_loft: {
    dawn: { bg: 'linear-gradient(135deg, #5c3d3f, #8f564a)', border: '#d89a7a', accent: '#f2caa8', text: '#fff0e6' },
    dusk: { bg: 'linear-gradient(135deg, #432b32, #6e3d3a)', border: '#e6a56e', accent: '#ffc285', text: '#fdebd6' },
    night: { bg: 'linear-gradient(135deg, #1d1d2b, #322b3e)', border: '#8b90b8', accent: '#f5c77e', text: '#e5e7f5' },
  },
  creekside_cabin: {
    dawn: { bg: 'linear-gradient(135deg, #495747, #8b7355)', border: '#c7b887', accent: '#f4dfad', text: '#f6f3e4' },
    dusk: { bg: 'linear-gradient(135deg, #3c4338, #6f543e)', border: '#d9aa73', accent: '#ffd28e', text: '#f7ecd8' },
    night: { bg: 'linear-gradient(135deg, #1f292c, #2f3a3c)', border: '#7ca39c', accent: '#f2ca80', text: '#e4f0ed' },
  },
};

function makeButton(label: string, className = 'pl-btn pl-btn-small'): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  btn.textContent = label;
  return btn;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function nextRotation(rot: RotationQuarter): RotationQuarter {
  if (rot === 0) return 90;
  if (rot === 90) return 180;
  if (rot === 180) return 270;
  return 0;
}

function layoutsEqual(a: ShellLayout, b: ShellLayout): boolean {
  if (a.shellId !== b.shellId || a.placements.length !== b.placements.length) return false;
  for (let i = 0; i < a.placements.length; i++) {
    const pa = a.placements[i];
    const pb = b.placements[i];
    if (
      pa.itemId !== pb.itemId ||
      pa.x !== pb.x ||
      pa.y !== pb.y ||
      pa.rotation !== pb.rotation ||
      pa.parentId !== pb.parentId
    ) {
      return false;
    }
  }
  return true;
}

function isInsideFootprint(
  x: number,
  y: number,
  parent: PlacedItem,
  inventoryMap: ReadonlyMap<string, OwnedItem>,
): boolean {
  const parentOwned = inventoryMap.get(parent.itemId);
  if (!parentOwned) return false;
  const parentDef = ITEM_CATALOG[parentOwned.catalogId];
  const { w, h } = rotatedSize(parentDef.w, parentDef.h, parent.rotation);
  return x >= parent.x && x < parent.x + w && y >= parent.y && y < parent.y + h;
}

function findAutoPlacementSpot(
  layout: ShellLayout,
  item: OwnedItem,
  inventory: readonly OwnedItem[],
): PlacedItem {
  const def = ITEM_CATALOG[item.catalogId];
  const invMap = new Map(inventory.map((entry) => [entry.id, entry]));

  // One finish covers every wall, wherever it is listed.
  if (def.category === 'finish') return { itemId: item.id, x: 0, y: 0, rotation: 0 };

  // Surface items try the worktable first, then any other top with room on it.
  if (def.category === 'surface') {
    const tops = layout.placements
      .filter((p) => ITEM_CATALOG[invMap.get(p.itemId)?.catalogId ?? 'scarf'].surfaceCap > 0)
      .sort((a, b) => Number(b.itemId === STARTER_IDS.table) - Number(a.itemId === STARTER_IDS.table));
    for (const table of tops) {
      const tableCap = ITEM_CATALOG[invMap.get(table.itemId)!.catalogId].surfaceCap;
      const children = layout.placements.filter((p) => p.parentId === table.itemId);
      if (children.length < tableCap) {
        const tableOwned = invMap.get(table.itemId);
        const tableDef = tableOwned ? ITEM_CATALOG[tableOwned.catalogId] : ITEM_CATALOG.kitchen_table;
        const size = rotatedSize(tableDef.w, tableDef.h, table.rotation);
        const usedSpots = new Set(children.map((c) => `${c.x},${c.y}`));
        let spotX = table.x;
        let spotY = table.y;
        outer: for (let dy = 0; dy < size.h; dy++) {
          for (let dx = 0; dx < size.w; dx++) {
            const cx = table.x + dx;
            const cy = table.y + dy;
            if (!usedSpots.has(`${cx},${cy}`)) {
              spotX = cx;
              spotY = cy;
              break outer;
            }
          }
        }
        return { itemId: item.id, x: spotX, y: spotY, rotation: 0, parentId: table.itemId };
      }
    }
  }

  // Wall fixtures must sit along y = 0.
  if (def.category === 'wall') {
    if (def.dressing) {
      const bay = layout.placements.find((p) => p.itemId === STARTER_IDS.window);
      return { itemId: item.id, x: bay?.x ?? 7, y: 0, rotation: 0 };
    }
    const occupiedWallX = new Set<number>();
    for (const p of layout.placements) {
      if (p.parentId) continue;
      const owned = invMap.get(p.itemId);
      if (!owned) continue;
      const pDef = ITEM_CATALOG[owned.catalogId];
      if (pDef.category !== 'wall' || pDef.dressing) continue;
      const size = rotatedSize(pDef.w, pDef.h, p.rotation);
      for (let dx = 0; dx < size.w; dx++) {
        occupiedWallX.add(p.x + dx);
      }
    }
    for (let x = 0; x <= GRID_COLS - def.w; x++) {
      let free = true;
      for (let dx = 0; dx < def.w; dx++) {
        if (occupiedWallX.has(x + dx)) {
          free = false;
          break;
        }
      }
      if (free) {
        return { itemId: item.id, x, y: 0, rotation: 0 };
      }
    }
    return { itemId: item.id, x: 0, y: 0, rotation: 0 };
  }

  // Everything else takes the first open spot you can see, then the first open spot.
  const chairHere = isPaintedIn(layout, STARTER_IDS.chair);
  const others = layout.placements.flatMap((p) => {
    const owned = invMap.get(p.itemId);
    if (!owned || p.parentId || ITEM_CATALOG[owned.catalogId].walkable) return [];
    const size = rotatedSize(ITEM_CATALOG[owned.catalogId].w, ITEM_CATALOG[owned.catalogId].h, p.rotation);
    return [{ x: p.x, y: p.y, w: size.w, h: size.h }];
  });
  // Squares of air to the nearest neighbour. Two is plenty.
  const elbowRoom = (x: number, y: number) =>
    others.reduce((least, o) => Math.min(least, Math.max(o.x - x - def.w, x - o.x - o.w, 0) + Math.max(o.y - y - def.h, y - o.y - o.h, 0)), 2);
  const spots: { x: number; y: number; seen: boolean }[] = [];
  for (let y = 0; y <= GRID_ROWS - def.h; y++) {
    for (let x = 0; x <= GRID_COLS - def.w; x++) {
      spots.push({ x, y, seen: showsInPicture(x + def.w / 2, y + def.h / 2, chairHere) });
    }
  }
  spots.sort((a, b) => Number(b.seen) - Number(a.seen) || elbowRoom(b.x, b.y) - elbowRoom(a.x, a.y));
  for (const { x, y } of spots) {
    const placed: PlacedItem = { itemId: item.id, x, y, rotation: 0 };
    const trial = { shellId: layout.shellId, placements: [...layout.placements, placed] };
    if (validateLayout(trial, inventory).ok) return placed;
  }
  return { itemId: item.id, x: spots[0]?.x ?? 0, y: spots[0]?.y ?? 0, rotation: 0 };
}

/**
 * Mounts the accessible Layer E Room Editor, Shop, and Homes switcher inside `container`.
 */
export function mountRoomEditor(
  container: HTMLElement,
  initialState: PorchlightState,
  hooks: RoomEditorHooks,
): RoomEditorHandle {
  const cleanups: Array<() => void> = [];
  let disposed = false;

  let state: PorchlightState = initialState;
  let activeTab: EditorTabId = 'layout';
  let previewLight: PreviewLightKey = 'dusk';
  let draftLayout: ShellLayout = cloneShellLayout(state.home.layouts[state.home.shellId]);
  let selectedItemId: string | null = draftLayout.placements[0]?.itemId ?? null;
  let hasDirtyDraft = false;
  let externalError = '';
  const undoStack: ShellLayout[] = [];
  const previewColors = new Map<string, string>();

  function listen<K extends keyof HTMLElementEventMap>(
    target: HTMLElement,
    type: K,
    handler: (event: HTMLElementEventMap[K]) => void,
  ): void {
    target.addEventListener(type, handler);
    cleanups.push(() => target.removeEventListener(type, handler));
  }

  function getInventoryMap(): Map<string, OwnedItem> {
    return new Map(state.home.inventory.map((item) => [item.id, item]));
  }

  function getDisplayColor(item: OwnedItem): string {
    return previewColors.get(item.id) ?? item.color;
  }

  function pushUndoSnapshot(): void {
    undoStack.push(cloneShellLayout(draftLayout));
    if (undoStack.length > MAX_UNDO_STEPS) {
      undoStack.shift();
    }
  }

  function mutateDraft(mutator: () => void): void {
    if (disposed) return;
    pushUndoSnapshot();
    mutator();
    hasDirtyDraft = true;
    externalError = '';
    syncAll();
  }

  function applyDraft(): void {
    if (disposed) return;
    const validation = validateLayout(draftLayout, state.home.inventory);
    if (!validation.ok) {
      externalError = validation.errors.map((e) => e.message).join(' ');
      syncBanners();
    } else {
      externalError = '';
    }
    void hooks.onCommitLayout(
      draftLayout.shellId,
      draftLayout.placements.map((p) => ({ ...p })),
    );
  }

  function moveSelectedTo(newX: number, newY: number, newRotation?: RotationQuarter): void {
    if (disposed || !selectedItemId) return;
    const invMap = getInventoryMap();
    const current = draftLayout.placements.find((p) => p.itemId === selectedItemId);
    const owned = current ? invMap.get(current.itemId) : undefined;
    if (!current || !owned) return;
    const def = ITEM_CATALOG[owned.catalogId];
    const rot = newRotation ?? current.rotation;
    const { w, h } = rotatedSize(def.w, def.h, rot);
    const clampedX = clamp(newX, 0, Math.max(0, GRID_COLS - w));
    const clampedY = clamp(newY, 0, Math.max(0, GRID_ROWS - h));

    mutateDraft(() => {
      draftLayout = moveItemWithChildren(draftLayout, current.itemId, clampedX, clampedY, rot);
      // Detach a surface child if the player explicitly moved it off its parent surface.
      const moved = draftLayout.placements.find((p) => p.itemId === current.itemId);
      if (moved?.parentId) {
        const parent = draftLayout.placements.find((p) => p.itemId === moved.parentId);
        if (!parent || !isInsideFootprint(moved.x, moved.y, parent, invMap)) {
          delete moved.parentId;
        }
      }
    });
  }

  function rotateSelected(): void {
    if (disposed || !selectedItemId) return;
    const current = draftLayout.placements.find((p) => p.itemId === selectedItemId);
    if (!current) return;
    const rotated = nextRotation(current.rotation);
    mutateDraft(() => {
      draftLayout = moveItemWithChildren(draftLayout, current.itemId, current.x, current.y, rotated);
    });
  }

  function packSelected(): void {
    if (disposed || !selectedItemId) return;
    const invMap = getInventoryMap();
    const current = draftLayout.placements.find((p) => p.itemId === selectedItemId);
    const owned = current ? invMap.get(current.itemId) : undefined;
    if (!current || !owned) return;
    const def = ITEM_CATALOG[owned.catalogId];
    if (def.essential) {
      externalError = `${def.label} is essential and must stay in the room.`;
      syncBanners();
      return;
    }

    // Collect packed item and any surface children sitting on it.
    const toRemove = new Set<string>([current.itemId]);
    let expanded = true;
    while (expanded) {
      expanded = false;
      for (const p of draftLayout.placements) {
        if (p.parentId && toRemove.has(p.parentId) && !toRemove.has(p.itemId)) {
          toRemove.add(p.itemId);
          expanded = true;
        }
      }
    }

    mutateDraft(() => {
      draftLayout = {
        shellId: draftLayout.shellId,
        placements: draftLayout.placements
          .filter((p) => !toRemove.has(p.itemId))
          .map((p) => ({ ...p })),
      };
      selectedItemId = draftLayout.placements[0]?.itemId ?? null;
    });
  }

  function undoDraft(): void {
    if (disposed || undoStack.length === 0) return;
    const prev = undoStack.pop();
    if (!prev) return;
    draftLayout = prev;
    hasDirtyDraft = !layoutsEqual(draftLayout, state.home.layouts[state.home.shellId]);
    externalError = '';
    if (!selectedItemId || !draftLayout.placements.some((p) => p.itemId === selectedItemId)) {
      selectedItemId = draftLayout.placements[0]?.itemId ?? null;
    }
    syncAll();
  }

  function cancelDraft(): void {
    if (disposed) return;
    draftLayout = cloneShellLayout(state.home.layouts[state.home.shellId]);
    undoStack.length = 0;
    hasDirtyDraft = false;
    externalError = '';
    selectedItemId = draftLayout.placements[0]?.itemId ?? null;
    syncAll();
    hooks.onClose();
  }

  // --- Root Container ---
  const rootEl = document.createElement('section');
  rootEl.className = 'pl-editor';
  rootEl.setAttribute('aria-label', 'Room editor, shop, and homes');
  rootEl.style.display = 'flex';
  rootEl.style.flexDirection = 'column';
  rootEl.style.gap = '0.55rem';
  rootEl.style.width = '100%';

  // --- Header & Tabs ---
  const headerEl = document.createElement('div');
  headerEl.className = 'pl-editor-header pl-row';
  headerEl.style.justifyContent = 'space-between';

  const titleEl = document.createElement('h3');
  titleEl.className = 'pl-subhead pl-editor-title';
  titleEl.textContent = 'Room & Home';
  titleEl.style.margin = '0';

  const tabsEl = document.createElement('div');
  tabsEl.className = 'pl-editor-tabs pl-chip-row';
  tabsEl.setAttribute('role', 'tablist');
  tabsEl.setAttribute('aria-label', 'Room editor sections');

  const tabDefs: readonly { id: EditorTabId; label: string }[] = [
    { id: 'layout', label: 'Layout' },
    { id: 'shop', label: 'Shop' },
    { id: 'homes', label: 'Homes' },
  ];
  const tabButtons = new Map<EditorTabId, HTMLButtonElement>();
  for (const tab of tabDefs) {
    const btn = makeButton(tab.label, 'pl-btn pl-btn-small');
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(tab.id === activeTab));
    listen(btn, 'click', () => {
      if (disposed || activeTab === tab.id) return;
      activeTab = tab.id;
      externalError = '';
      syncAll();
    });
    tabButtons.set(tab.id, btn);
    tabsEl.append(btn);
  }

  const closeBtn = makeButton('Close', 'pl-btn pl-btn-small');
  listen(closeBtn, 'click', () => {
    if (disposed) return;
    hooks.onClose();
  });

  headerEl.append(titleEl, tabsEl, closeBtn);

  // Shared error / validation banner
  const errorBanner = document.createElement('p');
  errorBanner.className = 'pl-reason pl-editor-error';
  errorBanner.setAttribute('role', 'alert');
  errorBanner.hidden = true;

  const bodyHost = document.createElement('div');
  bodyHost.className = 'pl-editor-body';

  // ==================== LAYOUT VIEW ====================
  const layoutView = document.createElement('div');
  layoutView.className = 'pl-editor-layout';
  layoutView.setAttribute('role', 'tabpanel');
  layoutView.setAttribute('aria-label', 'Room layout');
  layoutView.style.display = 'flex';
  layoutView.style.flexDirection = 'column';
  layoutView.style.alignItems = 'center';
  layoutView.style.gap = '0.5rem';

  const layoutHintEl = document.createElement('p');
  layoutHintEl.className = 'pl-muted pl-editor-hint';
  layoutHintEl.style.margin = '0';
  layoutHintEl.style.fontSize = '0.7rem';
  layoutHintEl.textContent =
    'Pick a piece, then pick a square or use the arrows to move it. R turns it. Enter applies.';

  const gridWrap = document.createElement('div');
  gridWrap.className = 'pl-editor-grid-wrap';
  gridWrap.style.display = 'flex';
  gridWrap.style.justifyContent = 'center';
  gridWrap.style.width = '100%';

  const gridEl = document.createElement('div');
  gridEl.className = 'pl-editor-grid';
  gridEl.setAttribute('role', 'grid');
  gridEl.setAttribute('aria-label', '12 by 8 room floor plan');
  gridEl.tabIndex = 0;
  gridEl.style.position = 'relative';
  gridEl.style.display = 'grid';
  gridEl.style.gridTemplateColumns = `repeat(${GRID_COLS}, 1fr)`;
  gridEl.style.gridTemplateRows = `repeat(${GRID_ROWS}, 1fr)`;
  gridEl.style.width = 'min(100%, 480px)';
  gridEl.style.aspectRatio = '3 / 2';
  gridEl.style.boxSizing = 'border-box';
  gridEl.style.background = '#261b22';
  gridEl.style.border = '1px solid rgba(255, 192, 119, 0.4)';
  gridEl.style.borderRadius = '0.35rem';
  gridEl.style.overflow = 'hidden';

  // Build persistent 12x8 grid cells grouped by ARIA rows.
  const cellButtons: HTMLButtonElement[] = [];
  for (let y = 0; y < GRID_ROWS; y++) {
    const rowEl = document.createElement('div');
    rowEl.setAttribute('role', 'row');
    rowEl.style.display = 'contents';
    for (let x = 0; x < GRID_COLS; x++) {
      const cellBtn = document.createElement('button');
      cellBtn.type = 'button';
      cellBtn.className = 'pl-editor-cell';
      cellBtn.setAttribute('role', 'gridcell');
      cellBtn.dataset.x = String(x);
      cellBtn.dataset.y = String(y);
      cellBtn.tabIndex = -1;
      cellBtn.style.margin = '0';
      cellBtn.style.padding = '0';
      cellBtn.style.border = '1px solid rgba(245, 234, 214, 0.08)';
      cellBtn.style.background = 'transparent';
      cellBtn.style.color = '#ffd38c';
      cellBtn.style.fontSize = '8px';
      cellBtn.style.lineHeight = '1';
      cellBtn.style.cursor = 'pointer';
      cellBtn.style.display = 'flex';
      cellBtn.style.alignItems = 'center';
      cellBtn.style.justifyContent = 'center';
      cellBtn.style.boxSizing = 'border-box';

      listen(cellBtn, 'click', () => {
        moveSelectedTo(x, y);
      });

      cellButtons.push(cellBtn);
      rowEl.append(cellBtn);
    }
    gridEl.append(rowEl);
  }

  const overlayLayer = document.createElement('div');
  overlayLayer.className = 'pl-editor-overlays';
  overlayLayer.style.position = 'absolute';
  overlayLayer.style.inset = '0';
  overlayLayer.style.pointerEvents = 'none';
  gridEl.append(overlayLayer);

  gridWrap.append(gridEl);

  // Selected item readout + color swatches
  const selectionRow = document.createElement('div');
  selectionRow.className = 'pl-editor-selection pl-row';

  const selectionLabel = document.createElement('span');
  selectionLabel.className = 'pl-muted';
  selectionLabel.style.fontSize = '0.72rem';

  const swatchRow = document.createElement('div');
  swatchRow.className = 'pl-editor-swatches pl-chip-row';
  swatchRow.setAttribute('role', 'group');
  swatchRow.setAttribute('aria-label', 'Item colors');

  const swatchNoteEl = document.createElement('span');
  swatchNoteEl.className = 'pl-muted';
  swatchNoteEl.style.fontSize = '0.66rem';

  selectionRow.append(selectionLabel, swatchRow, swatchNoteEl);

  // Action toolbar
  const toolbarEl = document.createElement('div');
  toolbarEl.className = 'pl-editor-toolbar pl-chip-row';

  const rotateBtn = makeButton('Rotate');
  const packBtn = makeButton('Pack');
  const undoBtn = makeButton('Undo');
  const applyBtn = makeButton('Apply', 'pl-btn pl-btn-small pl-btn-primary');
  const cancelBtn = makeButton('Cancel');

  listen(rotateBtn, 'click', rotateSelected);
  listen(packBtn, 'click', packSelected);
  listen(undoBtn, 'click', undoDraft);
  listen(applyBtn, 'click', applyDraft);
  listen(cancelBtn, 'click', cancelDraft);

  // The arrow keys, for hands without any.
  const nudgeEl = document.createElement('div');
  nudgeEl.className = 'pl-editor-toolbar pl-chip-row';
  nudgeEl.setAttribute('role', 'group');
  nudgeEl.setAttribute('aria-label', 'Move the selected piece');
  for (const [glyph, label, dx, dy] of [['←', 'Left', -1, 0], ['↑', 'Back', 0, -1], ['↓', 'Forward', 0, 1], ['→', 'Right', 1, 0]] as const) {
    const btn = makeButton(glyph);
    btn.setAttribute('aria-label', `Move ${label.toLowerCase()}`);
    listen(btn, 'click', () => {
      const cur = draftLayout.placements.find((p) => p.itemId === selectedItemId);
      if (!disposed && cur) moveSelectedTo(cur.x + dx, cur.y + dy);
    });
    nudgeEl.append(btn);
  }

  toolbarEl.append(rotateBtn, packBtn, undoBtn, applyBtn, cancelBtn);

  // Validation status line inside Layout view
  const layoutStatusEl = document.createElement('p');
  layoutStatusEl.className = 'pl-muted pl-editor-status';
  layoutStatusEl.setAttribute('role', 'status');
  layoutStatusEl.setAttribute('aria-live', 'polite');
  layoutStatusEl.style.margin = '0';
  layoutStatusEl.style.fontSize = '0.72rem';

  // Storage tray below grid
  const storageSection = document.createElement('div');
  storageSection.className = 'pl-editor-storage';
  storageSection.style.width = '100%';
  storageSection.style.display = 'flex';
  storageSection.style.flexDirection = 'column';
  storageSection.style.gap = '0.35rem';
  storageSection.style.borderTop = '1px solid rgba(255, 192, 119, 0.2)';
  storageSection.style.paddingTop = '0.45rem';

  const storageHeading = document.createElement('h4');
  storageHeading.className = 'pl-subhead';
  storageHeading.textContent = 'Storage tray';
  storageHeading.style.margin = '0';
  storageHeading.style.fontSize = '0.74rem';

  const storageListEl = document.createElement('div');
  storageListEl.className = 'pl-editor-storage-list pl-chip-row';

  const finishRow = document.createElement('div');
  finishRow.className = 'pl-chip-row';
  finishRow.hidden = true;

  const wearablesNoteEl = document.createElement('p');
  wearablesNoteEl.className = 'pl-muted pl-editor-wearables';
  wearablesNoteEl.style.margin = '0';
  wearablesNoteEl.style.fontSize = '0.68rem';

  storageSection.append(finishRow, storageHeading, storageListEl, wearablesNoteEl);

  layoutView.append(
    layoutHintEl,
    gridWrap,
    selectionRow,
    nudgeEl,
    toolbarEl,
    layoutStatusEl,
    storageSection,
  );

  // Keyboard support for Layout view (zero drag required)
  listen(layoutView, 'keydown', (event) => {
    if (disposed || activeTab !== 'layout') return;
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
      return;
    }

    if (
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight' ||
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown'
    ) {
      if (!selectedItemId) return;
      const cur = draftLayout.placements.find((p) => p.itemId === selectedItemId);
      if (!cur) return;
      event.preventDefault();
      let dx = 0;
      let dy = 0;
      if (event.key === 'ArrowLeft') dx = -1;
      else if (event.key === 'ArrowRight') dx = 1;
      else if (event.key === 'ArrowUp') dy = -1;
      else if (event.key === 'ArrowDown') dy = 1;
      moveSelectedTo(cur.x + dx, cur.y + dy);
      return;
    }

    if (event.key === 'r' || event.key === 'R') {
      if (!selectedItemId) return;
      event.preventDefault();
      rotateSelected();
      return;
    }

    if (event.key === 'Enter') {
      const insideGrid = target !== null && (target === gridEl || gridEl.contains(target));
      if (insideGrid || target === layoutView) {
        event.preventDefault();
        const check = validateLayout(draftLayout, state.home.inventory);
        if (check.ok) {
          applyDraft();
        } else {
          externalError = check.errors.map((e) => e.message).join(' ');
          syncBanners();
        }
      }
    }
  });

  // ==================== SHOP VIEW ====================
  const shopView = document.createElement('div');
  shopView.className = 'pl-editor-shop';
  shopView.setAttribute('role', 'tabpanel');
  shopView.setAttribute('aria-label', 'Home shop');
  shopView.style.display = 'flex';
  shopView.style.flexDirection = 'column';
  shopView.style.gap = '0.45rem';

  const coinsEl = document.createElement('p');
  coinsEl.className = 'pl-subhead pl-editor-coins';
  coinsEl.style.margin = '0';

  const shopListEl = document.createElement('div');
  shopListEl.className = 'pl-editor-shop-list';
  shopListEl.style.display = 'grid';
  shopListEl.style.gridTemplateColumns = 'repeat(auto-fit, minmax(180px, 1fr))';
  shopListEl.style.gap = '0.45rem';

  let aisle = SHOP_AISLES[0].id;
  const aisleRow = document.createElement('div');
  aisleRow.className = 'pl-chip-row pl-editor-aisles';
  aisleRow.setAttribute('role', 'group');
  aisleRow.setAttribute('aria-label', 'Shop aisles');
  const aisleButtons = SHOP_AISLES.map(({ id, label }) => {
    const btn = makeButton(label);
    listen(btn, 'click', () => {
      if (disposed) return;
      aisle = id;
      syncShop();
    });
    aisleRow.append(btn);
    return { id, btn };
  });

  shopView.append(coinsEl, aisleRow, shopListEl);

  // ==================== HOMES VIEW ====================
  const homesView = document.createElement('div');
  homesView.className = 'pl-editor-homes';
  homesView.setAttribute('role', 'tabpanel');
  homesView.setAttribute('aria-label', 'Homes switcher');
  homesView.style.display = 'flex';
  homesView.style.flexDirection = 'column';
  homesView.style.gap = '0.5rem';

  const lightRow = document.createElement('div');
  lightRow.className = 'pl-editor-light-row pl-row';
  lightRow.setAttribute('role', 'group');
  lightRow.setAttribute('aria-label', 'Preview lighting');

  const lightLabelEl = document.createElement('span');
  lightLabelEl.className = 'pl-muted';
  lightLabelEl.textContent = 'Preview lighting';
  lightLabelEl.style.fontSize = '0.72rem';
  lightRow.append(lightLabelEl);

  const lightButtons = new Map<PreviewLightKey, HTMLButtonElement>();
  for (const key of ['dawn', 'dusk', 'night'] as const) {
    const btn = makeButton(LIGHT_LABELS[key]);
    btn.setAttribute('aria-pressed', String(key === previewLight));
    listen(btn, 'click', () => {
      if (disposed || previewLight === key) return;
      previewLight = key;
      syncHomes();
    });
    lightButtons.set(key, btn);
    lightRow.append(btn);
  }

  const homesListEl = document.createElement('div');
  homesListEl.className = 'pl-editor-homes-list';
  homesListEl.style.display = 'grid';
  homesListEl.style.gridTemplateColumns = 'repeat(auto-fit, minmax(180px, 1fr))';
  homesListEl.style.gap = '0.45rem';

  homesView.append(lightRow, homesListEl);

  rootEl.append(headerEl, errorBanner, bodyHost);
  container.replaceChildren(rootEl);

  // --- Render & Sync Helpers ---
  function syncBanners(): void {
    const validation = validateLayout(draftLayout, state.home.inventory);
    const liveErrorMsg = validation.ok ? '' : validation.errors.map((e) => e.message).join(' ');
    const bannerMsg = externalError || (activeTab === 'layout' ? liveErrorMsg : '');

    errorBanner.textContent = bannerMsg;
    errorBanner.hidden = !bannerMsg;

    if (validation.ok) {
      layoutStatusEl.textContent = hasDirtyDraft
        ? 'Layout valid — press Apply or Enter to save.'
        : 'Layout valid.';
      layoutStatusEl.className = 'pl-muted pl-editor-status';
    } else {
      layoutStatusEl.textContent = liveErrorMsg;
      layoutStatusEl.className = 'pl-reason pl-editor-status';
    }
  }

  function renderGridCells(): void {
    const shell = SHELL_DEFS[draftLayout.shellId];
    const doorClearSet = new Set(shell.doorClearance.map((c) => `${c.x},${c.y}`));
    const blockedSet = new Set(shell.blockedCells.map((c) => `${c.x},${c.y}`));
    const doorKey = `${shell.doorCell.x},${shell.doorCell.y}`;

    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const idx = y * GRID_COLS + x;
        const cell = cellButtons[idx];
        const key = `${x},${y}`;
        const isDoorClear = doorClearSet.has(key);
        const isBlocked = blockedSet.has(key);

        cell.classList.toggle('pl-editor-door', isDoorClear);
        cell.classList.toggle('pl-editor-blocked', isBlocked);
        if (isDoorClear) {
          cell.dataset.door = 'true';
          cell.textContent = key === doorKey ? 'Door' : '·';
          cell.title = 'Door clearance (kept clear)';
          cell.setAttribute('aria-label', `Column ${x + 1}, Row ${y + 1}, Door clearance`);
          cell.style.background = 'rgba(255, 192, 119, 0.14)';
          cell.style.borderColor = 'rgba(255, 192, 119, 0.45)';
        } else if (isBlocked) {
          delete cell.dataset.door;
          cell.textContent = '×';
          cell.title = 'Solid wall cell';
          cell.setAttribute('aria-label', `Column ${x + 1}, Row ${y + 1}, Blocked`);
          cell.style.background = 'rgba(0, 0, 0, 0.35)';
          cell.style.borderColor = 'rgba(245, 234, 214, 0.08)';
        } else {
          delete cell.dataset.door;
          cell.textContent = '';
          cell.title = `Move selected item to (${x}, ${y})`;
          cell.setAttribute('aria-label', `Column ${x + 1}, Row ${y + 1}`);
          cell.style.background = y === 0 ? 'rgba(255, 241, 209, 0.04)' : 'transparent';
          cell.style.borderColor = 'rgba(245, 234, 214, 0.08)';
        }
      }
    }
  }

  function renderPlacedOverlays(): void {
    const hadFocusInOverlay =
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement &&
      overlayLayer.contains(document.activeElement);
    const invMap = getInventoryMap();
    const sorted = [...draftLayout.placements].sort((a, b) => {
      const aOwned = invMap.get(a.itemId);
      const bOwned = invMap.get(b.itemId);
      const aCat = aOwned ? ITEM_CATALOG[aOwned.catalogId].category : 'floor';
      const bCat = bOwned ? ITEM_CATALOG[bOwned.catalogId].category : 'floor';
      const rank = (cat: string) =>
        cat === 'rug' ? 1 : cat === 'wall' ? 2 : cat === 'surface' ? 4 : 3;
      return rank(aCat) - rank(bCat);
    });

    const nodes: HTMLButtonElement[] = [];
    for (const p of sorted) {
      const owned = invMap.get(p.itemId);
      if (!owned) continue;
      const def = ITEM_CATALOG[owned.catalogId];
      if (def.category === 'finish') continue;
      const { w, h } = rotatedSize(def.w, def.h, p.rotation);
      const isSelected = p.itemId === selectedItemId;
      const color = getDisplayColor(owned);

      const block = document.createElement('button');
      block.type = 'button';
      block.className = 'pl-editor-item';
      if (isSelected) block.classList.add('pl-editor-item-selected');
      block.dataset.itemId = p.itemId;
      block.dataset.catalogId = owned.catalogId;
      block.dataset.category = def.category;
      block.setAttribute('aria-pressed', String(isSelected));
      block.setAttribute(
        'aria-label',
        `${owned.label} at column ${p.x + 1}, row ${p.y + 1}, ${p.rotation} degrees${isSelected ? ', selected' : ''}`,
      );
      block.title = `${owned.label} (${p.x}, ${p.y}, ${p.rotation}°)`;
      block.textContent = def.short;

      block.style.position = 'absolute';
      block.style.left = `${(p.x / GRID_COLS) * 100}%`;
      block.style.top = `${(p.y / GRID_ROWS) * 100}%`;
      block.style.width = `${(w / GRID_COLS) * 100}%`;
      block.style.height = `${(h / GRID_ROWS) * 100}%`;
      block.style.pointerEvents = 'auto';
      block.style.boxSizing = 'border-box';
      block.style.margin = '0';
      block.style.padding = '1px 2px';
      block.style.borderRadius = def.category === 'rug' ? '2px' : '4px';
      block.style.color = '#fff8ee';
      block.style.fontSize = '9px';
      block.style.fontWeight = '600';
      block.style.lineHeight = '1.1';
      block.style.overflow = 'hidden';
      block.style.textOverflow = 'ellipsis';
      block.style.whiteSpace = 'nowrap';
      block.style.cursor = 'pointer';
      block.style.textShadow = '0 1px 2px rgba(0, 0, 0, 0.85)';

      if (def.category === 'rug') {
        block.style.zIndex = '1';
        block.style.background = color;
        block.style.opacity = '0.68';
        block.style.border = isSelected ? '2px solid #ffc077' : '1px dashed rgba(255, 241, 209, 0.65)';
      } else if (def.category === 'wall') {
        block.style.zIndex = '2';
        block.style.background = color;
        block.style.border = isSelected ? '2px solid #ffc077' : '1px solid rgba(255, 241, 209, 0.7)';
      } else if (p.parentId) {
        block.style.zIndex = '4';
        block.style.background = color;
        block.style.border = isSelected ? '2px solid #ffc077' : '2px solid #fff1d1';
      } else {
        block.style.zIndex = '3';
        block.style.background = color;
        block.style.border = isSelected ? '2px solid #ffc077' : '1px solid rgba(255, 241, 209, 0.45)';
      }

      if (isSelected) {
        block.style.boxShadow = '0 0 0 1px #1c1318, 0 0 8px rgba(255, 192, 119, 0.65)';
      }

      block.addEventListener('click', (event) => {
        event.stopPropagation();
        if (disposed) return;
        selectedItemId = p.itemId;
        externalError = '';
        syncLayoutView();
      });

      nodes.push(block);
    }

    overlayLayer.replaceChildren(...nodes);
    if (hadFocusInOverlay && selectedItemId) {
      const nextFocused = nodes.find((n) => n.dataset.itemId === selectedItemId);
      nextFocused?.focus();
    }
  }

  function renderSelectionDetails(): void {
    const invMap = getInventoryMap();
    const sel = selectedItemId
      ? draftLayout.placements.find((p) => p.itemId === selectedItemId)
      : undefined;
    const owned = sel ? invMap.get(sel.itemId) : undefined;

    if (!sel || !owned) {
      selectionLabel.textContent = 'No item selected — click an item on the grid.';
      swatchRow.replaceChildren();
      swatchNoteEl.textContent = '';
      rotateBtn.disabled = true;
      packBtn.disabled = true;
      return;
    }

    const def = ITEM_CATALOG[owned.catalogId];
    const { w, h } = rotatedSize(def.w, def.h, sel.rotation);
    selectionLabel.textContent =
      def.category === 'finish'
        ? `Selected: ${owned.label}`
        : `Selected: ${owned.label} (${sel.x}, ${sel.y}) · ${w}×${h} · ${sel.rotation}°`;
    rotateBtn.disabled = def.category === 'finish';
    packBtn.disabled = false;

    if (owned.source === 'starter') {
      swatchRow.replaceChildren();
      swatchNoteEl.textContent =
        owned.id === STARTER_IDS.table || owned.id === STARTER_IDS.pantry || owned.id === STARTER_IDS.window
          ? 'Part of the house. It moves on the plan and keeps its place in the picture.'
          : isPaintedIn(draftLayout, owned.id) && (owned.id === STARTER_IDS.daybed || owned.id === STARTER_IDS.mirror)
            ? 'Just out of frame here. Move it to bring it into the picture.'
            : 'Came with the house, in its original color.';
      return;
    }

    const currentColor = getDisplayColor(owned);
    const swatches: HTMLButtonElement[] = [];
    for (const hex of def.colors) {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'pl-editor-swatch';
      sw.style.width = '18px';
      sw.style.height = '18px';
      sw.style.borderRadius = '999px';
      sw.style.background = hex;
      sw.style.cursor = 'pointer';
      sw.style.padding = '0';
      const active = currentColor.toLowerCase() === hex.toLowerCase();
      sw.setAttribute('aria-pressed', String(active));
      sw.setAttribute('aria-label', `${owned.label} tint ${hex}`);
      sw.style.border = active ? '2px solid #ffc077' : '1px solid rgba(255, 241, 209, 0.45)';

      sw.addEventListener('click', () => {
        if (disposed) return;
        previewColors.set(owned.id, hex);
        syncLayoutView();
        void hooks.onRecolorItem(owned.id, hex);
      });

      swatches.push(sw);
    }
    swatchRow.replaceChildren(...swatches);
    swatchNoteEl.textContent =
      def.category === 'floor' && !showsInPicture(sel.x + w / 2, sel.y + h / 2, isPaintedIn(draftLayout, STARTER_IDS.chair))
        ? 'Colors are free. This spot is hidden in the picture.'
        : 'Colors are free.';
  }

  function renderStorageTray(): void {
    const placedIds = new Set(draftLayout.placements.map((p) => p.itemId));
    const stored = state.home.inventory.filter(
      (item) => !placedIds.has(item.id) && ITEM_CATALOG[item.catalogId].category !== 'wearable',
    );
    const wearables = state.home.inventory.filter(
      (item) => ITEM_CATALOG[item.catalogId].category === 'wearable',
    );

    const finish = state.home.inventory.find(
      (item) => placedIds.has(item.id) && ITEM_CATALOG[item.catalogId].category === 'finish',
    );
    finishRow.hidden = !finish;
    if (finish) {
      const pick = makeButton(`On the walls: ${finish.label}`);
      pick.setAttribute('aria-pressed', String(selectedItemId === finish.id));
      pick.addEventListener('click', () => {
        if (disposed) return;
        selectedItemId = finish.id;
        syncLayoutView();
      });
      finishRow.replaceChildren(pick);
    }

    if (stored.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'pl-muted';
      empty.style.fontSize = '0.7rem';
      empty.textContent = 'All furniture placed in this room.';
      storageListEl.replaceChildren(empty);
    } else {
      const nodes: HTMLElement[] = [];
      for (const item of stored) {
        const def = ITEM_CATALOG[item.catalogId];
        const incompatible = def.incompatibleShells.includes(draftLayout.shellId);

        const card = document.createElement('div');
        card.className = 'pl-editor-stored-item pl-row';
        card.style.padding = '0.2rem 0.45rem';
        card.style.borderRadius = '0.45rem';
        card.style.border = '1px solid rgba(245, 234, 214, 0.18)';
        card.style.background = 'rgba(24, 16, 22, 0.65)';

        const nameEl = document.createElement('span');
        nameEl.textContent = item.label;
        nameEl.style.fontSize = '0.72rem';

        const placeBtn = makeButton('Place');
        placeBtn.disabled = incompatible;
        if (incompatible) {
          placeBtn.title = `Not compatible with ${SHELL_DEFS[draftLayout.shellId].label}`;
        }

        placeBtn.addEventListener('click', () => {
          if (disposed || incompatible) return;
          const nextPlacement = findAutoPlacementSpot(draftLayout, item, state.home.inventory);
          mutateDraft(() => {
            const ownedMap = getInventoryMap();
            draftLayout = {
              shellId: draftLayout.shellId,
              placements: [
                // A new finish goes on over the old one, which returns to storage.
                ...draftLayout.placements
                  .filter((p) => def.category !== 'finish' || ITEM_CATALOG[ownedMap.get(p.itemId)?.catalogId ?? 'scarf'].category !== 'finish')
                  .map((p) => ({ ...p })),
                nextPlacement,
              ],
            };
            selectedItemId = item.id;
          });
        });

        card.append(nameEl);
        if (incompatible) {
          const note = document.createElement('span');
          note.className = 'pl-muted';
          note.style.fontSize = '0.66rem';
          note.textContent = '(Cottage & cabin only)';
          card.append(note);
        }
        card.append(placeBtn);
        nodes.push(card);
      }
      storageListEl.replaceChildren(...nodes);
    }

    wearablesNoteEl.textContent =
      wearables.length > 0
        ? `Wearables kept everywhere: ${wearables.map((w) => w.label).join(', ')}`
        : 'Wearables kept everywhere (available across every home).';
  }

  function syncLayoutView(): void {
    renderGridCells();
    renderPlacedOverlays();
    renderSelectionDetails();
    renderStorageTray();
    undoBtn.disabled = undoStack.length === 0;
    applyBtn.disabled = false;
    syncBanners();
  }

  function syncShop(): void {
    coinsEl.textContent = `Coins: ${state.coins}`;

    const counts = new Map<ItemCatalogId, number>();
    for (const owned of state.home.inventory) {
      counts.set(owned.catalogId, (counts.get(owned.catalogId) ?? 0) + 1);
    }

    const cards: HTMLElement[] = [];
    for (const { id, btn } of aisleButtons) btn.setAttribute('aria-pressed', String(id === aisle));
    const inAisle = SHOP_AISLES.find((a) => a.id === aisle) ?? SHOP_AISLES[0];
    for (const shopItem of SHOP_CATALOG) {
      if (!inAisle.has(ITEM_CATALOG[shopItem.catalogId])) continue;
      const ownedCount = counts.get(shopItem.catalogId) ?? 0;
      const canAfford = state.coins >= shopItem.price;

      const card = document.createElement('div');
      card.className = 'pl-editor-shop-card';
      card.dataset.catalogId = shopItem.catalogId;
      card.style.display = 'flex';
      card.style.flexDirection = 'column';
      card.style.justifyContent = 'space-between';
      card.style.gap = '0.3rem';
      card.style.padding = '0.45rem 0.55rem';
      card.style.borderRadius = '0.45rem';
      card.style.border = '1px solid rgba(255, 192, 119, 0.22)';
      card.style.background = 'rgba(28, 19, 25, 0.72)';

      const head = document.createElement('div');
      head.className = 'pl-row';
      head.style.justifyContent = 'space-between';

      const nameEl = document.createElement('strong');
      nameEl.textContent = shopItem.label;
      nameEl.style.fontSize = '0.76rem';
      nameEl.style.color = '#fff1d1';

      const priceEl = document.createElement('span');
      priceEl.className = 'pl-muted';
      priceEl.textContent = `${shopItem.price} coins`;
      priceEl.style.fontSize = '0.72rem';

      head.append(nameEl, priceEl);

      const descEl = document.createElement('p');
      descEl.className = 'pl-muted';
      descEl.textContent = shopItem.description;
      descEl.style.margin = '0';
      descEl.style.fontSize = '0.68rem';

      const footer = document.createElement('div');
      footer.className = 'pl-row';
      footer.style.justifyContent = 'space-between';

      const ownedEl = document.createElement('span');
      ownedEl.className = 'pl-muted';
      ownedEl.style.fontSize = '0.68rem';
      ownedEl.textContent = ownedCount > 0 ? `Owned: ${ownedCount}` : 'Not owned';

      const buyBtn = makeButton('Buy', 'pl-btn pl-btn-small pl-btn-primary');
      buyBtn.disabled = !canAfford;
      if (!canAfford) {
        buyBtn.title = `Need ${shopItem.price} coins`;
      }
      buyBtn.addEventListener('click', () => {
        if (disposed || !canAfford) return;
        externalError = '';
        void hooks.onBuyItem(shopItem.catalogId);
      });

      footer.append(ownedEl, buyBtn);
      const moment = ITEM_CATALOG[shopItem.catalogId].moment;
      if (moment) {
        const useEl = document.createElement('em');
        useEl.className = 'pl-muted pl-editor-moment';
        useEl.textContent = `${moment}.`;
        descEl.append(document.createElement('br'), useEl);
      }
      card.append(makeThumb(shopItem.catalogId, ITEM_CATALOG[shopItem.catalogId].defaultColor), head, descEl, footer);
      cards.push(card);
    }

    shopListEl.replaceChildren(...cards);
    syncBanners();
  }

  function syncHomes(): void {
    for (const [key, btn] of lightButtons) {
      btn.setAttribute('aria-pressed', String(key === previewLight));
    }

    const ownsPorchSet = state.home.inventory.some((item) => item.catalogId === 'porch_set');
    const cards: HTMLElement[] = [];

    for (const shellId of SHELL_ORDER) {
      const shell = SHELL_DEFS[shellId];
      const isCurrent = state.home.shellId === shellId;
      const palette = SHELL_LIGHT_PALETTES[shellId][previewLight];

      const card = document.createElement('div');
      card.className = 'pl-editor-home-card';
      card.dataset.shellId = shellId;
      card.style.display = 'flex';
      card.style.flexDirection = 'column';
      card.style.justifyContent = 'space-between';
      card.style.gap = '0.35rem';
      card.style.padding = '0.5rem 0.55rem';
      card.style.borderRadius = '0.45rem';
      card.style.border = isCurrent
        ? '1px solid rgba(255, 192, 119, 0.7)'
        : '1px solid rgba(245, 234, 214, 0.18)';
      card.style.background = 'rgba(28, 19, 25, 0.72)';

      const preview = document.createElement('div');
      preview.className = 'pl-editor-home-preview';
      preview.dataset.light = previewLight;
      preview.style.background = palette.bg;
      preview.style.border = `1px solid ${palette.border}`;
      preview.style.color = palette.text;
      preview.style.borderRadius = '0.35rem';
      preview.style.padding = '0.35rem 0.45rem';
      preview.style.display = 'flex';
      preview.style.alignItems = 'center';
      preview.style.justifyContent = 'space-between';
      preview.style.fontSize = '0.68rem';

      const previewLabel = document.createElement('span');
      previewLabel.textContent = `${shell.label} · ${LIGHT_LABELS[previewLight]}`;
      const previewGlow = document.createElement('span');
      previewGlow.style.width = '10px';
      previewGlow.style.height = '10px';
      previewGlow.style.borderRadius = '999px';
      previewGlow.style.background = palette.accent;
      previewGlow.style.display = 'inline-block';
      previewGlow.setAttribute('aria-hidden', 'true');
      preview.append(previewLabel, previewGlow);

      const nameEl = document.createElement('strong');
      nameEl.textContent = shell.label;
      nameEl.style.fontSize = '0.76rem';
      nameEl.style.color = '#fff1d1';

      const subEl = document.createElement('p');
      subEl.className = 'pl-muted';
      subEl.textContent = shell.subtitle;
      subEl.style.margin = '0';
      subEl.style.fontSize = '0.68rem';

      card.append(preview, nameEl, subEl);

      if (!shell.supportsPorchSet && ownsPorchSet) {
        const porchNote = document.createElement('p');
        porchNote.className = 'pl-muted pl-editor-note';
        porchNote.textContent = 'Porch set returns to storage';
        porchNote.style.margin = '0';
        porchNote.style.fontSize = '0.68rem';
        porchNote.style.color = '#ffd38c';
        card.append(porchNote);
      }

      const switchBtn = makeButton(
        isCurrent ? 'Current home' : 'Move in here',
        isCurrent ? 'pl-btn pl-btn-small' : 'pl-btn pl-btn-small pl-btn-primary',
      );
      switchBtn.disabled = isCurrent;
      switchBtn.addEventListener('click', () => {
        if (disposed || isCurrent) return;
        externalError = '';
        void hooks.onSwitchShell(shellId);
      });

      card.append(switchBtn);
      cards.push(card);
    }

    homesListEl.replaceChildren(...cards);
    syncBanners();
  }

  function syncAll(): void {
    if (disposed) return;
    for (const [id, btn] of tabButtons) {
      btn.setAttribute('aria-selected', String(id === activeTab));
    }

    if (activeTab === 'layout') {
      if (bodyHost.firstChild !== layoutView || bodyHost.childElementCount !== 1) {
        bodyHost.replaceChildren(layoutView);
      }
      syncLayoutView();
    } else if (activeTab === 'shop') {
      if (bodyHost.firstChild !== shopView || bodyHost.childElementCount !== 1) {
        bodyHost.replaceChildren(shopView);
      }
      syncShop();
    } else {
      if (bodyHost.firstChild !== homesView || bodyHost.childElementCount !== 1) {
        bodyHost.replaceChildren(homesView);
      }
      syncHomes();
    }
  }

  syncAll();

  return {
    update(nextState: PorchlightState) {
      if (disposed) return;
      const prevShellId = state.home.shellId;
      const prevSavedLayout = state.home.layouts[prevShellId];
      const nextSavedLayout = nextState.home.layouts[nextState.home.shellId];

      const shellChanged = nextState.home.shellId !== prevShellId;
      const savedLayoutChanged = !layoutsEqual(prevSavedLayout, nextSavedLayout);
      const savedMatchesDraft = layoutsEqual(nextSavedLayout, draftLayout);

      // The clock ticks every second. Leave the controls alone unless something here changed.
      const quiet =
        state.coins === nextState.coins &&
        !shellChanged &&
        !savedLayoutChanged &&
        JSON.stringify(state.home.inventory) === JSON.stringify(nextState.home.inventory);
      state = nextState;
      if (quiet) return;

      if (shellChanged || !hasDirtyDraft || savedLayoutChanged || savedMatchesDraft) {
        draftLayout = cloneShellLayout(nextSavedLayout);
        hasDirtyDraft = false;
        undoStack.length = 0;
        externalError = '';
        if (shellChanged || !selectedItemId || !draftLayout.placements.some((p) => p.itemId === selectedItemId)) {
          selectedItemId = draftLayout.placements[0]?.itemId ?? null;
        }
      }

      syncAll();
    },
    setError(message: string) {
      if (disposed) return;
      externalError = message;
      syncBanners();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const cleanup of cleanups.splice(0)) {
        cleanup();
      }
      undoStack.length = 0;
      previewColors.clear();
      container.replaceChildren();
    },
  };
}
