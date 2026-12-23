import { composeDesignCanvas, DesignTextureCache } from '../art/motifs';
import type { BlobUsage, StoredBlobRecord } from '../save/blobs';
import { normalizePersonalImage } from '../save/media';
import {
  DESIGN_BORDER_KINDS,
  DESIGN_CONTRASTS,
  MAX_CAPTION_LENGTH,
  MOTIF_CATALOG,
  PLACEMENT_SLOTS,
  listAffectedSurfaces,
  type DesignBorderKind,
  type DesignContrast,
  type DesignPlacement,
  type DrawerDesign,
  type DrawerState,
  type PlacementSlot,
} from '../sim/drawer';
import type { LoafRecipe } from '../sim/types';

export interface JunkDrawerHooks {
  drawer: DrawerState;
  savedLoaves: readonly LoafRecipe[];
  blobUsage: BlobUsage;
  hidePersonalArt: boolean;
  imageLookup(sourceId: string): CanvasImageSource | null;
  onUnlockAll(): void | Promise<void>;
  onSaveDesign(design: DrawerDesign): void | Promise<void>;
  onCloneDesign(designId: string): void | Promise<void>;
  onPlaceOrUpdate(placement: DesignPlacement): void | Promise<void>;
  onRemovePlacement(placementId: string): void | Promise<void>;
  onDeleteEverywhere(designId: string): void | Promise<void>;
  onAddPersonalImage(record: StoredBlobRecord, design: DrawerDesign): void | Promise<void>;
  onToggleHidePersonalArt(hide: boolean): void;
  onExportStandard(): void | Promise<void>;
  onExportArtworkBackup(): { byteLength: number; blobCount: number } | Promise<{ byteLength: number; blobCount: number }>;
  onRestoreArtworkBackup(jsonText: string): void | Promise<void>;
  onClose(): void;
}

export interface JunkDrawerHandle {
  update(state: {
    drawer: DrawerState;
    savedLoaves: readonly LoafRecipe[];
    blobUsage: BlobUsage;
    hidePersonalArt: boolean;
  }): void;
  dispose(): void;
}

interface EditorDraft {
  mode: 'design' | 'placement';
  design: DrawerDesign;
  placement: DesignPlacement;
  originalDesign: DrawerDesign | null;
}

interface PendingImport {
  record: StoredBlobRecord;
  previewImage: HTMLImageElement;
  objectUrl: string;
}

const PRIVACY_NOTICE =
  'Import stays in this browser. Anyone using this browser profile may see this home.';
const CAPTION_SCALE_TIP = 'Icon-only reads better at small room scale.';
const PERSONAL_HIDDEN_LABEL = 'Personal art placeholder';
const DEFAULT_PERSONAL_LABEL = 'Personal piece';
const THUMB_SIZE = 72;
const LOAF_THUMB_SIZE = 56;
const EDITOR_PREVIEW_SIZE = 180;
const ARROW_NUDGE_STEP = 0.04;
const MAX_UNDO_STACK = 25;

const SLOT_LABELS: Record<PlacementSlot, string> = {
  fridge_magnet: 'Fridge magnet',
  wall_frame: 'Wall frame',
  wearable_shirt: 'Shirt',
};

const BORDER_LABELS: Record<DesignBorderKind, string> = {
  cream_cut: 'Cream cut',
  mat_frame: 'Mat frame',
  none: 'None',
};

const CONTRAST_LABELS: Record<DesignContrast, string> = {
  normal: 'Normal',
  high: 'High',
  soft: 'Soft',
};

let nextInstanceUid = 0;
let nextLocalSeq = 0;

function makeLocalId(prefix: string): string {
  nextLocalSeq += 1;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${nextLocalSeq}`;
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function cloneDesign(d: DrawerDesign): DrawerDesign {
  return {
    ...d,
    crop: { ...d.crop },
  };
}

function clonePlacement(p: DesignPlacement): DesignPlacement {
  return { ...p };
}

function cloneDraft(draft: EditorDraft): EditorDraft {
  return {
    mode: draft.mode,
    design: cloneDesign(draft.design),
    placement: clonePlacement(draft.placement),
    originalDesign: draft.originalDesign ? cloneDesign(draft.originalDesign) : null,
  };
}

function makeButton(label: string, className = 'pl-drawer-btn'): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  btn.textContent = label;
  return btn;
}

function drawCheckerboard(ctx: CanvasRenderingContext2D, width: number, height: number, cell = 12): void {
  ctx.fillStyle = '#362a35';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#4b3d4a';
  for (let y = 0; y < height; y += cell) {
    for (let x = 0; x < width; x += cell) {
      if (((x / cell) + (y / cell)) % 2 === 1) {
        ctx.fillRect(x, y, cell, cell);
      }
    }
  }
}

function formatLoafTitle(loaf: LoafRecipe): string {
  const shape = loaf.shape === 'long' ? 'Long' : 'Round';
  return `${shape} ${loaf.doughColor} loaf`;
}

function formatQuotaText(usage: BlobUsage): string {
  return `${usage.count}/${usage.maxCount} images · ${Math.round(usage.bytes / 1024)} KB / 16 MB`;
}

function designNeedsSaveForPlacementEdit(draft: EditorDraft): boolean {
  const orig = draft.originalDesign;
  if (!orig) return true;
  return (
    draft.design.crop.x !== orig.crop.x ||
    draft.design.crop.y !== orig.crop.y ||
    draft.design.crop.size !== orig.crop.size ||
    draft.design.contrast !== orig.contrast
  );
}

/**
 * Mounts the accessible Junk Drawer gallery, personal-art import preview,
 * and shared Crop & Layout Editor inside `root`.
 */
export function mountJunkDrawer(root: HTMLElement, hooks: JunkDrawerHooks): JunkDrawerHandle {
  const uid = ++nextInstanceUid;
  const cleanups: Array<() => void> = [];
  const previewCache = new DesignTextureCache(24);
  let disposed = false;

  let drawer: DrawerState = hooks.drawer;
  let savedLoaves: readonly LoafRecipe[] = hooks.savedLoaves;
  let blobUsage: BlobUsage = hooks.blobUsage;
  let hidePersonalArt = hooks.hidePersonalArt;

  let activeDraft: EditorDraft | null = null;
  const undoStack: EditorDraft[] = [];
  let lastSliderGroup: string | null = null;
  let deleteConfirmOpen = false;
  let pendingImport: PendingImport | null = null;
  let pendingImportLabel = DEFAULT_PERSONAL_LABEL;

  function listen<K extends keyof HTMLElementEventMap>(
    target: HTMLElement,
    type: K,
    handler: (event: HTMLElementEventMap[K]) => void,
  ): void {
    target.addEventListener(type, handler);
    cleanups.push(() => target.removeEventListener(type, handler));
  }

  function loafLookup(loafId: string): LoafRecipe | null {
    return savedLoaves.find((l) => l.id === loafId) ?? null;
  }

  function displayDesignLabel(design: DrawerDesign): string {
    if (hidePersonalArt && design.sourceKind === 'personal_image') {
      return PERSONAL_HIDDEN_LABEL;
    }
    if (design.label.trim()) return design.label;
    if (design.sourceKind === 'motif' && design.sourceId in MOTIF_CATALOG) {
      return MOTIF_CATALOG[design.sourceId as keyof typeof MOTIF_CATALOG].title;
    }
    return 'Drawer piece';
  }

  function clearPendingImport(): void {
    if (!pendingImport) return;
    URL.revokeObjectURL(pendingImport.objectUrl);
    pendingImport.previewImage.onload = null;
    pendingImport.previewImage.onerror = null;
    pendingImport = null;
    pendingImportLabel = DEFAULT_PERSONAL_LABEL;
  }

  // --- Root DOM shell (pure createElement) ---
  const drawerEl = document.createElement('section');
  drawerEl.className = 'pl-drawer';
  drawerEl.setAttribute('aria-label', 'Junk Drawer');

  // --- Header: Privacy notice, Quota & Hide toggle ---
  const headerEl = document.createElement('div');
  headerEl.className = 'pl-drawer-header';

  const privacyEl = document.createElement('p');
  privacyEl.className = 'pl-drawer-notice';
  privacyEl.textContent = PRIVACY_NOTICE;

  const quotaRow = document.createElement('div');
  quotaRow.className = 'pl-drawer-row';

  const quotaEl = document.createElement('p');
  quotaEl.className = 'pl-drawer-quota';

  const hideArtBtn = makeButton('Hide personal art');
  hideArtBtn.setAttribute('aria-pressed', String(hidePersonalArt));
  listen(hideArtBtn, 'click', () => {
    if (disposed) return;
    hidePersonalArt = !hidePersonalArt;
    previewCache.clear();
    hooks.onToggleHidePersonalArt(hidePersonalArt);
    syncAll();
  });

  quotaRow.append(quotaEl, hideArtBtn);
  headerEl.append(privacyEl, quotaRow);

  // Status / error message lines
  const statusEl = document.createElement('p');
  statusEl.className = 'pl-drawer-tip';
  statusEl.setAttribute('role', 'status');
  statusEl.setAttribute('aria-live', 'polite');

  const errorEl = document.createElement('p');
  errorEl.className = 'pl-drawer-error';
  errorEl.setAttribute('role', 'alert');

  function setStatus(msg: string): void {
    statusEl.textContent = msg;
    statusEl.hidden = !msg;
  }

  function setError(msg: string): void {
    errorEl.textContent = msg;
    errorEl.hidden = !msg;
  }

  setStatus('');
  setError('');

  // --- Body host switches between Gallery and Editor ---
  const bodyHost = document.createElement('div');
  bodyHost.className = 'pl-drawer-body';

  // ==================== GALLERY VIEW ====================
  const galleryView = document.createElement('div');
  galleryView.className = 'pl-drawer-gallery';

  const galleryTopRow = document.createElement('div');
  galleryTopRow.className = 'pl-drawer-row';

  const revealAllBtn = makeButton('Reveal all 6 motifs');
  listen(revealAllBtn, 'click', () => {
    if (disposed) return;
    void hooks.onUnlockAll();
  });

  const addOwnLabel = document.createElement('label');
  addOwnLabel.className = 'pl-drawer-btn pl-file-label';
  addOwnLabel.textContent = 'Add my own';
  const addOwnInput = document.createElement('input');
  addOwnInput.className = 'pl-file-input';
  addOwnInput.type = 'file';
  addOwnInput.accept = 'image/png,image/jpeg,image/webp';
  addOwnInput.setAttribute('aria-label', 'Add my own image');
  addOwnLabel.append(addOwnInput);

  galleryTopRow.append(revealAllBtn, addOwnLabel);

  // Pending Import Preview panel
  const pendingSection = document.createElement('div');
  pendingSection.className = 'pl-drawer-editor';
  pendingSection.setAttribute('aria-label', 'Pending import preview');

  const pendingCanvas = document.createElement('canvas');
  pendingCanvas.className = 'pl-drawer-preview-canvas';
  pendingCanvas.width = EDITOR_PREVIEW_SIZE;
  pendingCanvas.height = EDITOR_PREVIEW_SIZE;
  pendingCanvas.setAttribute('role', 'img');
  pendingCanvas.setAttribute('aria-label', 'Pending personal image preview');

  const pendingControls = document.createElement('div');
  pendingControls.className = 'pl-drawer-editor-controls';

  const pendingLabelId = `pl-drawer-import-label-${uid}`;
  const pendingLabelWrap = document.createElement('label');
  pendingLabelWrap.className = 'pl-drawer-tip';
  pendingLabelWrap.htmlFor = pendingLabelId;
  pendingLabelWrap.textContent = 'Accessible label';

  const pendingLabelInput = document.createElement('input');
  pendingLabelInput.id = pendingLabelId;
  pendingLabelInput.type = 'text';
  pendingLabelInput.className = 'pl-drawer-input';
  pendingLabelInput.maxLength = MAX_CAPTION_LENGTH;
  pendingLabelInput.value = DEFAULT_PERSONAL_LABEL;
  listen(pendingLabelInput, 'input', () => {
    pendingImportLabel = pendingLabelInput.value;
  });

  const pendingMetaEl = document.createElement('p');
  pendingMetaEl.className = 'pl-drawer-tip';

  const pendingActions = document.createElement('div');
  pendingActions.className = 'pl-drawer-actions';
  const confirmAddBtn = makeButton('Confirm add', 'pl-drawer-btn pl-drawer-btn-primary');
  const cancelAddBtn = makeButton('Cancel');

  listen(confirmAddBtn, 'click', () => {
    if (disposed || !pendingImport) return;
    const { record } = pendingImport;
    const cleanLabel =
      pendingLabelInput.value.trim().slice(0, MAX_CAPTION_LENGTH) || DEFAULT_PERSONAL_LABEL;
    const design: DrawerDesign = {
      id: makeLocalId('personal-design'),
      revision: 1,
      sourceKind: 'personal_image',
      sourceId: record.sourceId,
      label: cleanLabel,
      caption: '',
      iconOnly: true,
      surface: 'paper',
      border: 'cream_cut',
      contrast: 'normal',
      crop: { x: 0, y: 0, size: 1 },
      rotation: 0,
      scale: 1,
      createdAt: record.createdAt,
    };
    clearPendingImport();
    syncGallery();
    void hooks.onAddPersonalImage(record, design);
  });

  listen(cancelAddBtn, 'click', () => {
    if (disposed) return;
    clearPendingImport();
    setError('');
    setStatus('Import cancelled.');
    syncGallery();
  });

  pendingActions.append(confirmAddBtn, cancelAddBtn);
  pendingControls.append(pendingLabelWrap, pendingLabelInput, pendingMetaEl, pendingActions);
  pendingSection.append(pendingCanvas, pendingControls);

  listen(addOwnInput, 'change', async () => {
    const file = addOwnInput.files?.[0];
    addOwnInput.value = '';
    if (!file || disposed) return;
    setError('');
    setStatus('');

    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      if (!disposed) setError('Could not read the selected file.');
      return;
    }
    if (disposed) return;

    const result = await normalizePersonalImage(bytes);
    if (disposed) return;
    if (!result.ok) {
      setError(result.reason);
      return;
    }

    const now = Date.now();
    const record: StoredBlobRecord = {
      sourceId: makeLocalId('personal-src'),
      mime: 'image/png',
      width: result.image.width,
      height: result.image.height,
      imageBytes: result.image.imageBytes,
      thumbBytes: result.image.thumbBytes,
      totalBytes: result.image.totalBytes,
      createdAt: now,
    };

    const previewCopy = new Uint8Array(record.imageBytes.byteLength);
    previewCopy.set(record.imageBytes);
    const objectUrl = URL.createObjectURL(new Blob([previewCopy], { type: 'image/png' }));
    const img = new Image();
    img.onload = () => {
      if (disposed) {
        URL.revokeObjectURL(objectUrl);
        return;
      }
      clearPendingImport();
      pendingImport = { record, previewImage: img, objectUrl };
      pendingImportLabel = DEFAULT_PERSONAL_LABEL;
      pendingLabelInput.value = DEFAULT_PERSONAL_LABEL;
      syncGallery();
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      if (!disposed) {
        setError('Could not decode preview image.');
      }
    };
    img.src = objectUrl;
  });

  // Designs grid
  const designsGrid = document.createElement('div');
  designsGrid.className = 'pl-drawer-grid';
  designsGrid.setAttribute('aria-label', 'Drawer designs');

  // Saved loaf marks section
  const loavesHeading = document.createElement('p');
  loavesHeading.className = 'pl-drawer-tip';
  loavesHeading.textContent = 'Saved Bread Bench loaf marks';

  const loavesRow = document.createElement('div');
  loavesRow.className = 'pl-drawer-row';
  loavesRow.setAttribute('aria-label', 'Saved loaf marks');

  // Placed surfaces section
  const placedHeading = document.createElement('p');
  placedHeading.className = 'pl-drawer-tip';
  placedHeading.textContent = 'Placed in the kitchen';

  const placedRow = document.createElement('div');
  placedRow.className = 'pl-drawer-row';
  placedRow.setAttribute('aria-label', 'Placed surfaces');

  galleryView.append(
    galleryTopRow,
    pendingSection,
    designsGrid,
    loavesHeading,
    loavesRow,
    placedHeading,
    placedRow,
  );

  // ==================== EDITOR VIEW ====================
  const editorView = document.createElement('div');
  editorView.className = 'pl-drawer-editor';
  editorView.setAttribute('aria-label', 'Crop and layout editor');

  const previewCol = document.createElement('div');
  previewCol.className = 'pl-drawer-editor-controls';
  previewCol.style.flex = '0 0 auto';
  previewCol.style.alignItems = 'center';

  const previewCanvas = document.createElement('canvas');
  previewCanvas.className = 'pl-drawer-preview-canvas';
  previewCanvas.width = EDITOR_PREVIEW_SIZE;
  previewCanvas.height = EDITOR_PREVIEW_SIZE;
  previewCanvas.tabIndex = 0;
  previewCanvas.setAttribute('role', 'img');
  previewCanvas.setAttribute(
    'aria-label',
    'Design crop and layout preview. Use arrow keys to nudge placement position.',
  );

  const nudgeHint = document.createElement('p');
  nudgeHint.className = 'pl-drawer-tip';
  nudgeHint.textContent = 'Arrow keys nudge placement';

  previewCol.append(previewCanvas, nudgeHint);

  const editorControls = document.createElement('div');
  editorControls.className = 'pl-drawer-editor-controls';

  const editorTitle = document.createElement('p');
  editorTitle.className = 'pl-drawer-tip';

  function pushUndo(snapshot: EditorDraft): void {
    undoStack.push(cloneDraft(snapshot));
    if (undoStack.length > MAX_UNDO_STACK) {
      undoStack.shift();
    }
  }

  function mutateDiscrete(mutator: (draft: EditorDraft) => void): void {
    if (disposed || !activeDraft) return;
    lastSliderGroup = null;
    pushUndo(activeDraft);
    const next = cloneDraft(activeDraft);
    mutator(next);
    activeDraft = next;
    deleteConfirmOpen = false;
    syncEditor();
  }

  function mutateSlider(group: string, mutator: (draft: EditorDraft) => void): void {
    if (disposed || !activeDraft) return;
    if (lastSliderGroup !== group) {
      pushUndo(activeDraft);
      lastSliderGroup = group;
    }
    const next = cloneDraft(activeDraft);
    mutator(next);
    activeDraft = next;
    deleteConfirmOpen = false;
    syncEditor();
  }

  listen(previewCanvas, 'keydown', (event) => {
    if (disposed || !activeDraft) return;
    let dx = 0;
    let dy = 0;
    if (event.key === 'ArrowLeft') dx = -ARROW_NUDGE_STEP;
    else if (event.key === 'ArrowRight') dx = ARROW_NUDGE_STEP;
    else if (event.key === 'ArrowUp') dy = -ARROW_NUDGE_STEP;
    else if (event.key === 'ArrowDown') dy = ARROW_NUDGE_STEP;
    else return;

    event.preventDefault();
    mutateDiscrete((d) => {
      d.placement.offsetX = round3(clamp(d.placement.offsetX + dx, -0.4, 0.4));
      d.placement.offsetY = round3(clamp(d.placement.offsetY + dy, -0.4, 0.4));
    });
  });

  // Target slot buttons
  const slotRow = document.createElement('div');
  slotRow.className = 'pl-drawer-row';
  slotRow.setAttribute('role', 'group');
  slotRow.setAttribute('aria-label', 'Target slot');
  const slotBtns = new Map<PlacementSlot, HTMLButtonElement>();
  for (const slot of PLACEMENT_SLOTS) {
    const btn = makeButton(SLOT_LABELS[slot]);
    btn.setAttribute('aria-pressed', 'false');
    listen(btn, 'click', () => {
      mutateDiscrete((d) => {
        d.placement.slot = slot;
      });
    });
    slotBtns.set(slot, btn);
    slotRow.append(btn);
  }

  // Icon-only toggle + Caption input
  const captionRow = document.createElement('div');
  captionRow.className = 'pl-drawer-row';

  const iconOnlyBtn = makeButton('Icon only');
  iconOnlyBtn.setAttribute('aria-pressed', 'false');
  listen(iconOnlyBtn, 'click', () => {
    mutateDiscrete((d) => {
      if (d.mode === 'placement') {
        const cur = d.placement.iconOnlyOverride ?? d.design.iconOnly;
        d.placement.iconOnlyOverride = !cur;
      } else {
        d.design.iconOnly = !d.design.iconOnly;
      }
    });
  });

  const captionInputId = `pl-drawer-caption-${uid}`;
  const captionLabel = document.createElement('label');
  captionLabel.className = 'pl-drawer-tip';
  captionLabel.htmlFor = captionInputId;
  captionLabel.textContent = 'Caption';

  const captionInput = document.createElement('input');
  captionInput.id = captionInputId;
  captionInput.type = 'text';
  captionInput.className = 'pl-drawer-input';
  captionInput.maxLength = MAX_CAPTION_LENGTH;
  captionInput.placeholder = 'Optional short caption';
  listen(captionInput, 'input', () => {
    if (disposed || !activeDraft) return;
    if (hidePersonalArt && activeDraft.design.sourceKind === 'personal_image') return;
    const val = captionInput.value.slice(0, MAX_CAPTION_LENGTH);
    mutateSlider('caption', (d) => {
      if (d.mode === 'placement') {
        d.placement.captionOverride = val;
      } else {
        d.design.caption = val;
      }
    });
  });

  captionRow.append(iconOnlyBtn, captionLabel, captionInput);

  const captionTipEl = document.createElement('p');
  captionTipEl.className = 'pl-drawer-tip';
  captionTipEl.textContent = CAPTION_SCALE_TIP;
  captionTipEl.hidden = true;

  // Border & Contrast controls
  const borderRow = document.createElement('div');
  borderRow.className = 'pl-drawer-row';
  borderRow.setAttribute('role', 'group');
  borderRow.setAttribute('aria-label', 'Border');
  const borderBtns = new Map<DesignBorderKind, HTMLButtonElement>();
  for (const border of DESIGN_BORDER_KINDS) {
    const btn = makeButton(BORDER_LABELS[border]);
    btn.setAttribute('aria-pressed', 'false');
    listen(btn, 'click', () => {
      mutateDiscrete((d) => {
        if (d.mode === 'placement') {
          d.placement.borderOverride = border;
        } else {
          d.design.border = border;
        }
      });
    });
    borderBtns.set(border, btn);
    borderRow.append(btn);
  }

  const contrastRow = document.createElement('div');
  contrastRow.className = 'pl-drawer-row';
  contrastRow.setAttribute('role', 'group');
  contrastRow.setAttribute('aria-label', 'Contrast');
  const contrastBtns = new Map<DesignContrast, HTMLButtonElement>();
  for (const contrast of DESIGN_CONTRASTS) {
    const btn = makeButton(CONTRAST_LABELS[contrast]);
    btn.setAttribute('aria-pressed', 'false');
    listen(btn, 'click', () => {
      mutateDiscrete((d) => {
        d.design.contrast = contrast;
      });
    });
    contrastBtns.set(contrast, btn);
    contrastRow.append(btn);
  }

  // Range sliders helper
  function makeRangeControl(
    labelText: string,
    min: number,
    max: number,
    step: number,
    groupKey: string,
    onChange: (draft: EditorDraft, value: number) => void,
  ): { wrap: HTMLLabelElement; input: HTMLInputElement } {
    const inputId = `pl-drawer-range-${groupKey}-${uid}`;
    const wrap = document.createElement('label');
    wrap.className = 'pl-drawer-tip';
    wrap.htmlFor = inputId;
    wrap.textContent = labelText;
    wrap.style.display = 'flex';
    wrap.style.alignItems = 'center';
    wrap.style.justifyContent = 'space-between';
    wrap.style.gap = '0.45rem';

    const input = document.createElement('input');
    input.id = inputId;
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    listen(input, 'input', () => {
      const val = Number(input.value);
      if (!Number.isFinite(val)) return;
      mutateSlider(groupKey, (d) => onChange(d, val));
    });
    wrap.append(input);
    return { wrap, input };
  }

  const cropXSlider = makeRangeControl('Crop X', 0, 0.75, 0.01, 'crop-x', (d, val) => {
    const maxOffset = Math.max(0, 1 - d.design.crop.size);
    d.design.crop.x = round3(clamp(val, 0, maxOffset));
  });

  const cropYSlider = makeRangeControl('Crop Y', 0, 0.75, 0.01, 'crop-y', (d, val) => {
    const maxOffset = Math.max(0, 1 - d.design.crop.size);
    d.design.crop.y = round3(clamp(val, 0, maxOffset));
  });

  const zoomSlider = makeRangeControl('Zoom', 0.25, 1, 0.01, 'crop-size', (d, val) => {
    const size = round3(clamp(val, 0.25, 1));
    const maxOffset = Math.max(0, 1 - size);
    d.design.crop.size = size;
    d.design.crop.x = round3(clamp(d.design.crop.x, 0, maxOffset));
    d.design.crop.y = round3(clamp(d.design.crop.y, 0, maxOffset));
  });

  const rotateSlider = makeRangeControl('Rotate', -30, 30, 1, 'rotate', (d, val) => {
    const rot = Math.round(clamp(val, -30, 30) * 10) / 10;
    if (d.mode === 'placement') {
      d.placement.rotation = rot;
    } else {
      d.design.rotation = rot;
    }
  });

  const scaleSlider = makeRangeControl('Scale', 0.6, 1.4, 0.05, 'scale', (d, val) => {
    const scale = Math.round(clamp(val, 0.6, 1.4) * 100) / 100;
    if (d.mode === 'placement') {
      d.placement.scale = scale;
    } else {
      d.design.scale = scale;
    }
  });

  // Action row
  const editorActions = document.createElement('div');
  editorActions.className = 'pl-drawer-actions';

  const undoBtn = makeButton('Undo');
  const cloneBtn = makeButton('Clone');
  const cancelBtn = makeButton('Cancel');
  const placeSaveBtn = makeButton('Place / Save', 'pl-drawer-btn pl-drawer-btn-primary');
  const removeSurfaceBtn = makeButton('Remove from surface');
  const deleteEverywhereBtn = makeButton('Delete everywhere', 'pl-drawer-btn pl-drawer-btn-danger');

  // Inline delete-everywhere confirmation block
  const deleteConfirmBox = document.createElement('div');
  deleteConfirmBox.className = 'pl-drawer-row';
  const deleteConfirmText = document.createElement('p');
  deleteConfirmText.className = 'pl-drawer-error';
  const confirmDeleteBtn = makeButton(
    'Confirm delete everywhere',
    'pl-drawer-btn pl-drawer-btn-danger',
  );
  const keepDesignBtn = makeButton('Keep');
  deleteConfirmBox.append(deleteConfirmText, confirmDeleteBtn, keepDesignBtn);

  listen(undoBtn, 'click', () => {
    if (disposed || undoStack.length === 0) return;
    lastSliderGroup = null;
    const prev = undoStack.pop();
    if (!prev) return;
    activeDraft = prev;
    deleteConfirmOpen = false;
    syncEditor();
  });

  listen(cloneBtn, 'click', () => {
    if (disposed || !activeDraft) return;
    const id = activeDraft.design.id;
    if (!drawer.designs.some((d) => d.id === id)) return;
    void hooks.onCloneDesign(id);
    setStatus('Cloned an independent copy.');
  });

  listen(cancelBtn, 'click', () => {
    if (disposed) return;
    closeEditor();
    setStatus('Cancelled edits.');
    syncAll();
  });

  listen(placeSaveBtn, 'click', async () => {
    if (disposed || !activeDraft) return;
    const snapshot = cloneDraft(activeDraft);
    const shouldSaveDesign =
      snapshot.mode === 'design' || designNeedsSaveForPlacementEdit(snapshot);
    if (shouldSaveDesign) {
      await hooks.onSaveDesign(snapshot.design);
      if (disposed) return;
    }
    await hooks.onPlaceOrUpdate(snapshot.placement);
    if (disposed) return;
    closeEditor();
    syncAll();
  });

  listen(removeSurfaceBtn, 'click', async () => {
    if (disposed || !activeDraft || activeDraft.mode !== 'placement') return;
    const placementId = activeDraft.placement.id;
    await hooks.onRemovePlacement(placementId);
    if (disposed) return;
    closeEditor();
    syncAll();
  });

  listen(deleteEverywhereBtn, 'click', () => {
    if (disposed || !activeDraft) return;
    deleteConfirmOpen = true;
    syncEditor();
  });

  listen(keepDesignBtn, 'click', () => {
    if (disposed) return;
    deleteConfirmOpen = false;
    syncEditor();
  });

  listen(confirmDeleteBtn, 'click', async () => {
    if (disposed || !activeDraft) return;
    const designId = activeDraft.design.id;
    await hooks.onDeleteEverywhere(designId);
    if (disposed) return;
    previewCache.invalidateDesign(designId);
    closeEditor();
    syncAll();
  });

  editorActions.append(
    undoBtn,
    cloneBtn,
    cancelBtn,
    placeSaveBtn,
    removeSurfaceBtn,
    deleteEverywhereBtn,
  );

  editorControls.append(
    editorTitle,
    slotRow,
    captionRow,
    captionTipEl,
    borderRow,
    contrastRow,
    cropXSlider.wrap,
    cropYSlider.wrap,
    zoomSlider.wrap,
    rotateSlider.wrap,
    scaleSlider.wrap,
    editorActions,
    deleteConfirmBox,
  );

  editorView.append(previewCol, editorControls);

  // ==================== BACKUP FOOTER ====================
  const footerEl = document.createElement('div');
  footerEl.className = 'pl-drawer-footer';

  const exportStandardBtn = makeButton('Export save (no art)');
  const exportArtworkBtn = makeButton('Include my artwork');

  const restoreLabel = document.createElement('label');
  restoreLabel.className = 'pl-drawer-btn pl-file-label';
  restoreLabel.textContent = 'Restore backup';
  const restoreInput = document.createElement('input');
  restoreInput.className = 'pl-file-input';
  restoreInput.type = 'file';
  restoreInput.accept = '.json,application/json';
  restoreInput.setAttribute('aria-label', 'Restore backup JSON file');
  restoreLabel.append(restoreInput);

  const closeBtn = makeButton('Close');

  listen(exportStandardBtn, 'click', () => {
    if (disposed) return;
    void hooks.onExportStandard();
  });

  listen(exportArtworkBtn, 'click', async () => {
    if (disposed) return;
    try {
      const summary = await hooks.onExportArtworkBackup();
      if (disposed) return;
      setError('');
      setStatus(
        `Artwork backup ready: ${Math.round(summary.byteLength / 1024)} KB (${summary.blobCount} images).`,
      );
    } catch {
      if (!disposed) setError('Could not export artwork backup.');
    }
  });

  listen(restoreInput, 'change', async () => {
    const file = restoreInput.files?.[0];
    restoreInput.value = '';
    if (!file || disposed) return;
    setError('');
    try {
      const text = await file.text();
      if (disposed) return;
      await hooks.onRestoreArtworkBackup(text);
    } catch {
      if (!disposed) setError('Could not read backup file.');
    }
  });

  listen(closeBtn, 'click', () => {
    if (disposed) return;
    hooks.onClose();
  });

  footerEl.append(exportStandardBtn, exportArtworkBtn, restoreLabel, closeBtn);
  drawerEl.append(headerEl, statusEl, errorEl, bodyHost, footerEl);
  root.append(drawerEl);

  // ==================== HELPERS ====================

  function openDesignEditor(design: DrawerDesign, suggestedSlot?: PlacementSlot): void {
    undoStack.length = 0;
    lastSliderGroup = null;
    deleteConfirmOpen = false;
    setError('');
    const defaultSlot: PlacementSlot =
      suggestedSlot ??
      (design.sourceKind === 'motif' && design.sourceId in MOTIF_CATALOG
        ? MOTIF_CATALOG[design.sourceId as keyof typeof MOTIF_CATALOG].suggestedSlot
        : 'fridge_magnet');
    activeDraft = {
      mode: 'design',
      design: cloneDesign(design),
      placement: {
        id: makeLocalId('place'),
        designId: design.id,
        slot: defaultSlot,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
        scale: 1,
        zIndex: drawer.placements.length + 1,
      },
      originalDesign: null,
    };
    syncAll();
  }

  function openPlacementEditor(placement: DesignPlacement, design: DrawerDesign): void {
    undoStack.length = 0;
    lastSliderGroup = null;
    deleteConfirmOpen = false;
    setError('');
    activeDraft = {
      mode: 'placement',
      design: cloneDesign(design),
      placement: clonePlacement(placement),
      originalDesign: cloneDesign(design),
    };
    syncAll();
  }

  function closeEditor(): void {
    activeDraft = null;
    undoStack.length = 0;
    lastSliderGroup = null;
    deleteConfirmOpen = false;
  }

  function renderPendingCanvas(): void {
    if (!pendingImport) return;
    const ctx = pendingCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, EDITOR_PREVIEW_SIZE, EDITOR_PREVIEW_SIZE);
    drawCheckerboard(ctx, EDITOR_PREVIEW_SIZE, EDITOR_PREVIEW_SIZE);
    const img = pendingImport.previewImage;
    const w = img.naturalWidth || pendingImport.record.width || 1;
    const h = img.naturalHeight || pendingImport.record.height || 1;
    const fit = Math.min((EDITOR_PREVIEW_SIZE - 16) / w, (EDITOR_PREVIEW_SIZE - 16) / h);
    const dw = w * fit;
    const dh = h * fit;
    ctx.drawImage(
      img,
      (EDITOR_PREVIEW_SIZE - dw) / 2,
      (EDITOR_PREVIEW_SIZE - dh) / 2,
      dw,
      dh,
    );
  }

  function renderEditorPreview(): void {
    if (!activeDraft) return;
    const ctx = previewCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, EDITOR_PREVIEW_SIZE, EDITOR_PREVIEW_SIZE);
    drawCheckerboard(ctx, EDITOR_PREVIEW_SIZE, EDITOR_PREVIEW_SIZE);

    const isPlacement = activeDraft.mode === 'placement';
    const composed = composeDesignCanvas(activeDraft.design, {
      width: EDITOR_PREVIEW_SIZE,
      height: EDITOR_PREVIEW_SIZE,
      placement: activeDraft.placement,
      hidePersonalArt,
      loafLookup,
      imageLookup: hooks.imageLookup,
      isPreview: true,
    });

    const ox = clamp(activeDraft.placement.offsetX, -0.4, 0.4);
    const oy = clamp(activeDraft.placement.offsetY, -0.4, 0.4);
    const pScale = isPlacement ? clamp(activeDraft.placement.scale, 0.6, 1.4) : 1;
    const pRad = isPlacement ? (clamp(activeDraft.placement.rotation, -30, 30) * Math.PI) / 180 : 0;

    ctx.save();
    ctx.translate(EDITOR_PREVIEW_SIZE * (0.5 + ox), EDITOR_PREVIEW_SIZE * (0.5 + oy));
    ctx.rotate(pRad);
    ctx.scale(pScale, pScale);
    ctx.drawImage(
      composed,
      -EDITOR_PREVIEW_SIZE / 2,
      -EDITOR_PREVIEW_SIZE / 2,
      EDITOR_PREVIEW_SIZE,
      EDITOR_PREVIEW_SIZE,
    );
    ctx.restore();
  }

  function getCachedThumbnail(design: DrawerDesign): HTMLCanvasElement {
    const hasImg = design.sourceKind === 'personal_image' && hooks.imageLookup(design.sourceId) ? 1 : 0;
    const hasLoaf = design.sourceKind === 'loaf_mark' && loafLookup(design.sourceId) ? 1 : 0;
    const key = `thumb:${design.id}:r${design.revision}:h${hidePersonalArt ? 1 : 0}:i${hasImg}:l${hasLoaf}`;
    let cached = previewCache.get(key);
    if (!cached) {
      cached = composeDesignCanvas(design, {
        width: THUMB_SIZE,
        height: THUMB_SIZE,
        hidePersonalArt,
        loafLookup,
        imageLookup: hooks.imageLookup,
        isPreview: true,
      });
      previewCache.set(key, cached);
    }
    const out = document.createElement('canvas');
    out.width = THUMB_SIZE;
    out.height = THUMB_SIZE;
    out.setAttribute('aria-hidden', 'true');
    const ctx = out.getContext('2d');
    if (ctx) {
      ctx.drawImage(cached, 0, 0, THUMB_SIZE, THUMB_SIZE);
    }
    return out;
  }

  function syncHeader(): void {
    quotaEl.textContent = formatQuotaText(blobUsage);
    hideArtBtn.setAttribute('aria-pressed', String(hidePersonalArt));
  }

  function syncGallery(): void {
    if (bodyHost.firstChild !== galleryView || bodyHost.childElementCount !== 1) {
      bodyHost.replaceChildren(galleryView);
    }

    revealAllBtn.hidden = drawer.unlockedMotifs.length >= 6;

    if (pendingImport) {
      pendingSection.hidden = false;
      pendingMetaEl.textContent = `${pendingImport.record.width}×${pendingImport.record.height} px · ${Math.round(pendingImport.record.totalBytes / 1024)} KB`;
      if (document.activeElement !== pendingLabelInput && pendingLabelInput.value !== pendingImportLabel) {
        pendingLabelInput.value = pendingImportLabel;
      }
      renderPendingCanvas();
    } else {
      pendingSection.hidden = true;
    }

    // Designs grid
    const cardButtons: HTMLElement[] = [];
    if (drawer.designs.length === 0) {
      const emptyEl = document.createElement('p');
      emptyEl.className = 'pl-drawer-tip';
      emptyEl.textContent = 'No saved designs yet.';
      cardButtons.push(emptyEl);
    } else {
      for (const design of drawer.designs) {
        const label = displayDesignLabel(design);
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'pl-drawer-card';
        card.setAttribute('aria-label', `Edit ${label}`);

        const thumb = getCachedThumbnail(design);
        const titleSpan = document.createElement('span');
        titleSpan.textContent = label;
        card.append(thumb, titleSpan);

        card.addEventListener('click', () => {
          if (disposed) return;
          openDesignEditor(design);
        });
        cardButtons.push(card);
      }
    }
    designsGrid.replaceChildren(...cardButtons);

    // Saved Bread Bench loaf marks
    const loafButtons: HTMLElement[] = [];
    if (savedLoaves.length === 0) {
      const noLoaves = document.createElement('p');
      noLoaves.className = 'pl-drawer-tip';
      noLoaves.textContent = 'Bake a loaf at the Bread Bench to print its score mark.';
      loafButtons.push(noLoaves);
    } else {
      for (const loaf of savedLoaves) {
        const title = formatLoafTitle(loaf);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pl-drawer-card';
        btn.setAttribute('aria-label', `Use ${title} mark`);

        const tempLoafDesign: DrawerDesign = {
          id: `loaf-preview-${loaf.id}`,
          revision: 1,
          sourceKind: 'loaf_mark',
          sourceId: loaf.id,
          label: title,
          caption: '',
          iconOnly: true,
          surface: 'paper',
          border: 'cream_cut',
          contrast: 'normal',
          crop: { x: 0, y: 0, size: 1 },
          rotation: 0,
          scale: 1,
          createdAt: loaf.bakedAt,
        };
        const thumb = composeDesignCanvas(tempLoafDesign, {
          width: LOAF_THUMB_SIZE,
          height: LOAF_THUMB_SIZE,
          hidePersonalArt,
          loafLookup,
          imageLookup: hooks.imageLookup,
          isPreview: true,
        });
        thumb.setAttribute('aria-hidden', 'true');
        const span = document.createElement('span');
        span.textContent = title;
        btn.append(thumb, span);

        btn.addEventListener('click', () => {
          if (disposed) return;
          const draftDesign: DrawerDesign = {
            ...tempLoafDesign,
            id: makeLocalId(`loaf-${loaf.id}`),
            createdAt: Date.now(),
          };
          openDesignEditor(draftDesign, 'wall_frame');
        });
        loafButtons.push(btn);
      }
    }
    loavesRow.replaceChildren(...loafButtons);

    // Placed surfaces list
    const placedButtons: HTMLElement[] = [];
    if (drawer.placements.length === 0) {
      const nonePlaced = document.createElement('p');
      nonePlaced.className = 'pl-drawer-tip';
      nonePlaced.textContent = 'Nothing placed in the room yet.';
      placedButtons.push(nonePlaced);
    } else {
      for (const placement of drawer.placements) {
        const design = drawer.designs.find((d) => d.id === placement.designId);
        if (!design) continue;
        const label = displayDesignLabel(design);
        const btn = makeButton(`${SLOT_LABELS[placement.slot]}: ${label}`);
        btn.addEventListener('click', () => {
          if (disposed) return;
          openPlacementEditor(placement, design);
        });
        placedButtons.push(btn);
      }
    }
    placedRow.replaceChildren(...placedButtons);
  }

  function syncEditor(): void {
    if (!activeDraft) return;
    if (bodyHost.firstChild !== editorView || bodyHost.childElementCount !== 1) {
      bodyHost.replaceChildren(editorView);
    }

    const d = activeDraft.design;
    const p = activeDraft.placement;
    const isPlacement = activeDraft.mode === 'placement';
    const isHiddenPersonal = hidePersonalArt && d.sourceKind === 'personal_image';
    const label = displayDesignLabel(d);

    editorTitle.textContent = isPlacement
      ? `Editing placed copy (${SLOT_LABELS[p.slot]}) — ${label}`
      : `Editing design — ${label}`;

    for (const [slot, btn] of slotBtns) {
      btn.setAttribute('aria-pressed', String(p.slot === slot));
    }

    const effectiveIconOnly = isPlacement ? (p.iconOnlyOverride ?? d.iconOnly) : d.iconOnly;
    iconOnlyBtn.setAttribute('aria-pressed', String(effectiveIconOnly));

    const effectiveCaption = isHiddenPersonal
      ? ''
      : isPlacement
        ? (p.captionOverride ?? d.caption)
        : d.caption;

    captionInput.disabled = isHiddenPersonal;
    captionInput.placeholder = isHiddenPersonal ? PERSONAL_HIDDEN_LABEL : 'Optional short caption';
    if (document.activeElement !== captionInput && captionInput.value !== effectiveCaption) {
      captionInput.value = effectiveCaption;
    }
    captionTipEl.hidden = !(effectiveCaption.length > 20 && !effectiveIconOnly);

    const effectiveBorder = isPlacement ? (p.borderOverride ?? d.border) : d.border;
    for (const [border, btn] of borderBtns) {
      btn.setAttribute('aria-pressed', String(effectiveBorder === border));
    }
    for (const [contrast, btn] of contrastBtns) {
      btn.setAttribute('aria-pressed', String(d.contrast === contrast));
    }

    cropXSlider.input.value = String(d.crop.x);
    cropYSlider.input.value = String(d.crop.y);
    zoomSlider.input.value = String(d.crop.size);
    rotateSlider.input.value = String(isPlacement ? p.rotation : d.rotation);
    scaleSlider.input.value = String(isPlacement ? p.scale : d.scale);

    const existsInDrawer = drawer.designs.some((item) => item.id === d.id);
    undoBtn.disabled = undoStack.length === 0;
    cloneBtn.disabled = !existsInDrawer;
    removeSurfaceBtn.hidden = !isPlacement;
    deleteEverywhereBtn.hidden = !existsInDrawer;

    if (deleteConfirmOpen && existsInDrawer) {
      const affected = listAffectedSurfaces(drawer, d.id);
      deleteConfirmText.textContent =
        affected.length > 0
          ? `Delete from drawer and: ${affected.join(', ')}?`
          : 'Permanently delete this design from the drawer?';
      deleteConfirmBox.hidden = false;
    } else {
      deleteConfirmBox.hidden = true;
    }

    renderEditorPreview();
  }

  function syncAll(): void {
    if (disposed) return;
    syncHeader();
    if (activeDraft) {
      syncEditor();
    } else {
      syncGallery();
    }
  }

  syncAll();

  return {
    update(next) {
      if (disposed) return;
      const hideChanged = next.hidePersonalArt !== hidePersonalArt;
      drawer = next.drawer;
      savedLoaves = next.savedLoaves;
      blobUsage = next.blobUsage;
      hidePersonalArt = next.hidePersonalArt;
      if (hideChanged) {
        previewCache.clear();
      }
      if (activeDraft) {
        if (activeDraft.mode === 'placement') {
          const stillPlaced = drawer.placements.some((p) => p.id === activeDraft?.placement.id);
          const stillDesign = drawer.designs.some((d) => d.id === activeDraft?.design.id);
          if (!stillPlaced || !stillDesign) {
            closeEditor();
          }
        } else if (
          activeDraft.design.sourceKind !== 'loaf_mark' &&
          !drawer.designs.some((d) => d.id === activeDraft?.design.id)
        ) {
          closeEditor();
        }
      }
      syncAll();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      clearPendingImport();
      previewCache.clear();
      undoStack.length = 0;
      activeDraft = null;
      for (const cleanup of cleanups.splice(0)) {
        cleanup();
      }
      drawerEl.remove();
    },
  };
}
