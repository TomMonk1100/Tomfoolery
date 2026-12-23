/** Our own cat memes: two lines of words, and where each one likes to hang. */
const MEME_WORDS = {
  blep: ['forgot what I was', 'blepping about', 'wearable_shirt'],
  dance_party: ['me when nobody', 'is home', 'wall_frame'],
  emotional_support_loaf: ['I am', 'bread now', 'wall_frame'],
  toast_crimes: ['what toast', 'I see no toast', 'fridge_magnet'],
  judging: ['you’re wearing', 'that?', 'wall_frame'],
  buffering: ['one thought', 'still loading', 'wearable_shirt'],
  meeting_nap: ['this could have', 'been a nap', 'fridge_magnet'],
  low_battery: ['worked one', 'entire minute', 'wearable_shirt'],
  if_it_fits: ['you bought me', 'a box! thanks', 'wall_frame'],
  zoomies: ['3 A.M.?', 'time to go FAST', 'wall_frame'],
  local_cryptid: ['you saw', 'nothing', 'wall_frame'],
  away_2007: ['too cool', 'for the litter box', 'wearable_shirt'],
  long_cat: ['I asked for', 'a little snack', 'wall_frame'],
  scream: ['it is 5:01', 'dinner was at 5', 'fridge_magnet'],
} as const;

export type MotifId = keyof typeof MEME_WORDS;

export type DesignSourceKind = 'motif' | 'loaf_mark' | 'personal_image';
export type DesignSurfaceKind = 'sticker' | 'fabric' | 'paper';
export type DesignBorderKind = 'cream_cut' | 'mat_frame' | 'none';
export type DesignContrast = 'normal' | 'high' | 'soft';
export type PlacementSlot = 'fridge_magnet' | 'wall_frame' | 'wearable_shirt';

export interface CropRect {
  x: number; // normalized 0..1 center-left origin
  y: number; // normalized 0..1
  size: number; // normalized 0.25..1
}

export interface DrawerDesign {
  id: string;
  revision: number;
  sourceKind: DesignSourceKind;
  sourceId: string;
  label: string;
  caption: string;
  iconOnly: boolean;
  surface: DesignSurfaceKind;
  border: DesignBorderKind;
  contrast: DesignContrast;
  crop: CropRect;
  rotation: number; // degrees -30..30
  scale: number; // 0.6..1.4
  createdAt: number;
}

export interface DesignPlacement {
  id: string;
  designId: string;
  slot: PlacementSlot;
  offsetX: number; // normalized -0.4..0.4
  offsetY: number; // normalized -0.4..0.4
  rotation: number; // degrees -30..30
  scale: number; // 0.6..1.4
  captionOverride?: string;
  iconOnlyOverride?: boolean;
  borderOverride?: DesignBorderKind;
  zIndex: number;
}

export interface DrawerState {
  opened: boolean;
  unlockedMotifs: MotifId[];
  designs: DrawerDesign[];
  placements: DesignPlacement[];
}

export interface MotifMeta {
  id: MotifId;
  top: string;
  bottom: string;
  title: string;
  defaultCaption: string;
  suggestedSlot: PlacementSlot;
  suggestedSurface: DesignSurfaceKind;
  unlockHint: string;
}

/** In every home from the start. The rest turn up as wishes come true. */
export const FIRST_MOTIFS: readonly MotifId[] = ['blep', 'dance_party', 'emotional_support_loaf', 'toast_crimes', 'judging'];

export const ALL_MOTIFS = Object.keys(MEME_WORDS) as readonly MotifId[];

export const DESIGN_SOURCE_KINDS: readonly DesignSourceKind[] = ['motif', 'loaf_mark', 'personal_image'];
export const DESIGN_SURFACE_KINDS: readonly DesignSurfaceKind[] = ['sticker', 'fabric', 'paper'];
export const DESIGN_BORDER_KINDS: readonly DesignBorderKind[] = ['cream_cut', 'mat_frame', 'none'];
export const DESIGN_CONTRASTS: readonly DesignContrast[] = ['normal', 'high', 'soft'];
export const PLACEMENT_SLOTS: readonly PlacementSlot[] = ['fridge_magnet', 'wall_frame', 'wearable_shirt'];

export const MAX_CAPTION_LENGTH = 48;
export const MAX_DRAWER_DESIGNS = 48;
export const MAX_PLACEMENTS = 12;

export const MOTIF_CATALOG = Object.fromEntries(ALL_MOTIFS.map((id): [MotifId, MotifMeta] => {
  const [top, bottom, slot] = MEME_WORDS[id];
  return [id, {
    id, top, bottom,
    title: `${top} ${bottom}`,
    defaultCaption: `${top} ${bottom}`,
    suggestedSlot: slot,
    suggestedSurface: slot === 'wearable_shirt' ? 'fabric' : slot === 'wall_frame' ? 'paper' : 'sticker',
    unlockHint: FIRST_MOTIFS.includes(id) ? 'Yours from the start.' : 'Make a wish come true to find it.',
  }];
})) as Record<MotifId, MotifMeta>;

export const PERSONAL_PLACEHOLDER_LABEL = 'Personal art placeholder' as const;

/** Turns up the next meme nobody has seen yet. Changes the drawer it is given. */
export function revealMotif(drawer: DrawerState, now: number, id = ALL_MOTIFS.find((m) => !drawer.unlockedMotifs.includes(m))): MotifId | null {
  if (!id) return null;
  if (!drawer.unlockedMotifs.includes(id)) drawer.unlockedMotifs.push(id);
  if (drawer.designs.length < MAX_DRAWER_DESIGNS && !drawer.designs.some((d) => d.sourceKind === 'motif' && d.sourceId === id)) {
    drawer.designs.push(createMotifDesign(id, `motif-${id}`, now));
  }
  return id;
}

export function createInitialDrawerState(): DrawerState {
  // New homes start quiet: zero pre-placed jokes or unlocked clutter.
  return {
    opened: false,
    unlockedMotifs: [],
    designs: [],
    placements: [],
  };
}

function clampRange(v: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

export function clampCrop(raw: Partial<CropRect> | undefined): CropRect {
  const size = clampRange(raw?.size ?? 1, 0.25, 1, 1);
  const maxOffset = Math.max(0, 1 - size);
  const x = clampRange(raw?.x ?? 0, 0, maxOffset, 0);
  const y = clampRange(raw?.y ?? 0, 0, maxOffset, 0);
  return {
    x: Math.round(x * 1000) / 1000,
    y: Math.round(y * 1000) / 1000,
    size: Math.round(size * 1000) / 1000,
  };
}

export function clampDesign(raw: DrawerDesign): DrawerDesign {
  return {
    ...raw,
    id: raw.id.trim().slice(0, 128),
    revision: Math.max(1, Math.floor(Number.isFinite(raw.revision) ? raw.revision : 1)),
    sourceId: raw.sourceId.trim().slice(0, 128),
    label: (raw.label ?? '').slice(0, MAX_CAPTION_LENGTH),
    caption: (raw.caption ?? '').slice(0, MAX_CAPTION_LENGTH),
    iconOnly: Boolean(raw.iconOnly),
    crop: clampCrop(raw.crop),
    rotation: Math.round(clampRange(raw.rotation, -30, 30, 0) * 10) / 10,
    scale: Math.round(clampRange(raw.scale, 0.6, 1.4, 1) * 100) / 100,
    createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : 0,
  };
}

export function clampPlacement(raw: DesignPlacement): DesignPlacement {
  const out: DesignPlacement = {
    id: raw.id.trim().slice(0, 128),
    designId: raw.designId.trim().slice(0, 128),
    slot: raw.slot,
    offsetX: Math.round(clampRange(raw.offsetX, -0.4, 0.4, 0) * 1000) / 1000,
    offsetY: Math.round(clampRange(raw.offsetY, -0.4, 0.4, 0) * 1000) / 1000,
    rotation: Math.round(clampRange(raw.rotation, -30, 30, 0) * 10) / 10,
    scale: Math.round(clampRange(raw.scale, 0.6, 1.4, 1) * 100) / 100,
    zIndex: Math.max(0, Math.floor(Number.isFinite(raw.zIndex) ? raw.zIndex : 0)),
  };
  if (raw.captionOverride !== undefined) {
    out.captionOverride = raw.captionOverride.slice(0, MAX_CAPTION_LENGTH);
  }
  if (raw.iconOnlyOverride !== undefined) {
    out.iconOnlyOverride = Boolean(raw.iconOnlyOverride);
  }
  if (raw.borderOverride !== undefined) {
    out.borderOverride = raw.borderOverride;
  }
  return out;
}

export function cloneDrawerState(drawer: DrawerState): DrawerState {
  return {
    opened: drawer.opened,
    unlockedMotifs: [...drawer.unlockedMotifs],
    designs: drawer.designs.map((d) => ({ ...d, crop: { ...d.crop } })),
    placements: drawer.placements.map((p) => ({ ...p })),
  };
}

export function createMotifDesign(motifId: MotifId, id: string, createdAt: number): DrawerDesign {
  const meta = MOTIF_CATALOG[motifId];
  return clampDesign({
    id,
    revision: 1,
    sourceKind: 'motif',
    sourceId: motifId,
    label: meta.title,
    caption: meta.defaultCaption,
    iconOnly: true,
    surface: meta.suggestedSurface,
    border: meta.suggestedSlot === 'wall_frame' ? 'mat_frame' : 'cream_cut',
    contrast: 'normal',
    crop: { x: 0, y: 0, size: 1 },
    rotation: 0,
    scale: 1,
    createdAt,
  });
}

/** Returns the first placed cat motif so the sleeping tabby can echo its own picture. */
export function detectCatReaction(drawer: DrawerState): MotifId | null {
  for (const placement of drawer.placements) {
    const design = drawer.designs.find((d) => d.id === placement.designId);
    if (design && design.sourceKind === 'motif' && design.sourceId in MOTIF_CATALOG) {
      return design.sourceId as MotifId;
    }
  }
  return null;
}

/** Returns human-readable list of placement surface names referencing a given designId. */
export function listAffectedSurfaces(drawer: DrawerState, designId: string): string[] {
  const labelMap: Record<PlacementSlot, string> = {
    fridge_magnet: 'Fridge magnet',
    wall_frame: 'Wall frame',
    wearable_shirt: 'Shirt front',
  };
  const out: string[] = [];
  for (const p of drawer.placements) {
    if (p.designId === designId) {
      out.push(labelMap[p.slot]);
    }
  }
  return out;
}

/** Returns true if a placement references a design that uses a personal image blob. */
export function collectReferencedPersonalSourceIds(drawer: DrawerState): Set<string> {
  const ids = new Set<string>();
  for (const d of drawer.designs) {
    if (d.sourceKind === 'personal_image') {
      ids.add(d.sourceId);
    }
  }
  return ids;
}
