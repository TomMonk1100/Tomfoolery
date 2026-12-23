import { WISHES, type WishId } from '../sim/wishes';
import { COZY_RANKS, levelForXp } from '../sim/progression';
import {
  BACK_HAIR_STYLES,
  BOTTOM_STYLES,
  BROW_SHAPES,
  CHEST_PRINT_KINDS,
  COVERING_STYLES,
  CROWN_HAIR_STYLES,
  EYEWEAR_STYLES,
  EYE_SHAPES,
  FACE_MARK_KINDS,
  FACE_SHAPES,
  FACE_TUNING, HAIR_TUNING, DETAIL_TUNING, BUILD_TUNING,
  ONE_PIECES, FABRICS, ACCESSORIES, OUTFIT_SLOTS, CADENCES, GREETINGS, LAUGHS,
  FACIAL_HAIR_STYLES,
  FRONT_HAIR_STYLES,
  HABIT_KINDS,
  HEARING_AID_SIDES,
  MOUTH_SHAPES,
  NOSE_SHAPES,
  OUTERWEAR_STYLES,
  POCKET_PATCH_KINDS,
  POSTURE_KINDS,
  PRESET_BY_ID,
  SHOE_STYLES,
  SIDE_HAIR_STYLES,
  SKIN_UNDERTONES,
  TOP_STYLES,
  clampAppearance,
  createDefaultAppearance,
  type AppearanceRecipe,
  type SavedLook,
} from '../sim/appearance';
import {
  ALL_MOTIFS,
  DESIGN_BORDER_KINDS,
  DESIGN_CONTRASTS,
  DESIGN_SOURCE_KINDS,
  DESIGN_SURFACE_KINDS,
  MAX_CAPTION_LENGTH,
  MAX_DRAWER_DESIGNS,
  MAX_PLACEMENTS,
  PLACEMENT_SLOTS,
  clampDesign,
  clampPlacement,
  createInitialDrawerState,
  type DesignPlacement,
  type DrawerDesign,
  type DrawerState,
  type MotifId,
} from '../sim/drawer';
import {
  ALL_POT_SPECIES,
  PET_COATS,
  PET_TEMPERAMENTS,
  createInitialLifeState,
  type InvitationKind,
  type LifeState,
  type PotSpecies,
  type TinRoofTune,
} from '../sim/life';
import { MAX_LOAF_STROKES, MAX_STROKE_POINTS } from '../sim/loaf';
import {
  createStarterInventory,
  createStarterLayouts,
  isValidCatalogId,
  isValidRotation,
  type OwnedItem,
  type PlacedItem,
  type ShellLayout,
  ITEM_CATALOG,
  type ItemCatalogId,
} from '../room/catalog';
import {
  SCHEMA_VERSION,
  type ActivityKind,
  type ActivityMode,
  type ActivitySlot,
  type CardiganColor,
  type ChairSpot,
  type ExtraPlateState,
  type HomeShellId,
  type LoafBakeColor,
  type LoafDoughColor,
  type LoafRecipe,
  type LoafResponseOutcome,
  type LoafShape,
  type LoafStroke,
  type NormPoint,
  type NotebookEntry,
  type PendingInvitation,
  type PorchlightState,
  type PresetId,
  type SettingsState,
  type TradeId,
} from '../sim/types';

export const EXPORT_FORMAT = 'porchlight.save.v1' as const;
export const MAX_EXPORT_BYTES = 256 * 1024;

export type ValidationResult =
  | { status: 'ok'; state: PorchlightState }
  | { status: 'future_schema'; schemaVersion: number; reason: string }
  | { status: 'corrupt'; reason: string };

const VALID_SHELLS = new Set<HomeShellId>([
  'mesquite_cottage',
  'brick_street_loft',
  'creekside_cabin',
]);
const VALID_TRADES = new Set(['baker', 'stitcher', 'gardener']);
const VALID_ACTIVITY_KINDS = new Set<ActivityKind>(['errand', 'work_order', 'practice', 'nap']);
const VALID_LIGHTS = new Set(['auto', 'dawn', 'noon', 'afternoon', 'dusk', 'night']);
const VALID_PRESETS = new Set<string>(Object.keys(PRESET_BY_ID));
const VALID_FACE_SHAPES = new Set<string>(FACE_SHAPES);
const VALID_UNDERTONES = new Set<string>(SKIN_UNDERTONES);
const VALID_EYE_SHAPES = new Set<string>(EYE_SHAPES);
const VALID_BROW_SHAPES = new Set<string>(BROW_SHAPES);
const VALID_NOSE_SHAPES = new Set<string>(NOSE_SHAPES);
const VALID_MOUTH_SHAPES = new Set<string>(MOUTH_SHAPES);
const VALID_MARK_KINDS = new Set<string>(FACE_MARK_KINDS);
const VALID_FRONT_HAIR = new Set<string>(FRONT_HAIR_STYLES);
const VALID_CROWN_HAIR = new Set<string>(CROWN_HAIR_STYLES);
const VALID_SIDE_HAIR = new Set<string>(SIDE_HAIR_STYLES);
const VALID_BACK_HAIR = new Set<string>(BACK_HAIR_STYLES);
const VALID_FACIAL_HAIR = new Set<string>(FACIAL_HAIR_STYLES);
const VALID_EYEWEAR = new Set<string>(EYEWEAR_STYLES);
const VALID_HEARING_AID = new Set<string>(HEARING_AID_SIDES);
const VALID_COVERING = new Set<string>(COVERING_STYLES);
const VALID_TOPS = new Set<string>(TOP_STYLES);
const VALID_BOTTOMS = new Set<string>(BOTTOM_STYLES);
const VALID_OUTERWEAR = new Set<string>(OUTERWEAR_STYLES);
const VALID_SHOES = new Set<string>(SHOE_STYLES);
const VALID_CHEST_PRINTS = new Set<string>(CHEST_PRINT_KINDS);
const VALID_POCKET_PATCHES = new Set<string>(POCKET_PATCH_KINDS);
const VALID_POSTURES = new Set<string>(POSTURE_KINDS);
const VALID_HABITS = new Set<string>(HABIT_KINDS);
const VALID_MOTIFS = new Set<string>(ALL_MOTIFS);
const VALID_DESIGN_SOURCES = new Set<string>(DESIGN_SOURCE_KINDS);
const VALID_DESIGN_SURFACES = new Set<string>(DESIGN_SURFACE_KINDS);
const VALID_DESIGN_BORDERS = new Set<string>(DESIGN_BORDER_KINDS);
const VALID_DESIGN_CONTRASTS = new Set<string>(DESIGN_CONTRASTS);
const VALID_PLACEMENT_SLOTS = new Set<string>(PLACEMENT_SLOTS);

function validateDrawer(raw: unknown): DrawerState | undefined {
  if (raw === undefined || raw === null) return createInitialDrawerState();
  if (!isRecord(raw)) return undefined;
  if (typeof raw.opened !== 'boolean') return undefined;
  if (!Array.isArray(raw.unlockedMotifs) || raw.unlockedMotifs.length > ALL_MOTIFS.length) {
    return undefined;
  }
  const unlockedMotifs: MotifId[] = [];
  for (const m of raw.unlockedMotifs) {
    if (typeof m !== 'string' || !VALID_MOTIFS.has(m)) return undefined;
    if (!unlockedMotifs.includes(m as MotifId)) unlockedMotifs.push(m as MotifId);
  }
  if (!Array.isArray(raw.designs) || raw.designs.length > MAX_DRAWER_DESIGNS) return undefined;
  const designs: DrawerDesign[] = [];
  for (const d of raw.designs) {
    if (!isRecord(d)) return undefined;
    if (
      !isBoundedString(d.id, 1, 128) ||
      !isNonNegInt(d.revision) ||
      typeof d.sourceKind !== 'string' ||
      !VALID_DESIGN_SOURCES.has(d.sourceKind) ||
      !isBoundedString(d.sourceId, 1, 128) ||
      typeof d.label !== 'string' ||
      d.label.length > MAX_CAPTION_LENGTH ||
      typeof d.caption !== 'string' ||
      d.caption.length > MAX_CAPTION_LENGTH ||
      typeof d.iconOnly !== 'boolean' ||
      typeof d.surface !== 'string' ||
      !VALID_DESIGN_SURFACES.has(d.surface) ||
      typeof d.border !== 'string' ||
      !VALID_DESIGN_BORDERS.has(d.border) ||
      typeof d.contrast !== 'string' ||
      !VALID_DESIGN_CONTRASTS.has(d.contrast) ||
      !isRecord(d.crop) ||
      !isNum(d.crop.x) ||
      !isNum(d.crop.y) ||
      !isNum(d.crop.size) ||
      !isNum(d.rotation) ||
      !isNum(d.scale) ||
      !isNum(d.createdAt)
    ) {
      return undefined;
    }
    designs.push(clampDesign(d as unknown as DrawerDesign));
  }
  if (!Array.isArray(raw.placements) || raw.placements.length > MAX_PLACEMENTS) return undefined;
  const placements: DesignPlacement[] = [];
  for (const p of raw.placements) {
    if (!isRecord(p)) return undefined;
    if (
      !isBoundedString(p.id, 1, 128) ||
      !isBoundedString(p.designId, 1, 128) ||
      typeof p.slot !== 'string' ||
      !VALID_PLACEMENT_SLOTS.has(p.slot) ||
      !isNum(p.offsetX) ||
      !isNum(p.offsetY) ||
      !isNum(p.rotation) ||
      !isNum(p.scale) ||
      !isNonNegInt(p.zIndex)
    ) {
      return undefined;
    }
    if (p.captionOverride !== undefined && (typeof p.captionOverride !== 'string' || p.captionOverride.length > MAX_CAPTION_LENGTH)) {
      return undefined;
    }
    if (p.iconOnlyOverride !== undefined && typeof p.iconOnlyOverride !== 'boolean') {
      return undefined;
    }
    if (p.borderOverride !== undefined && (typeof p.borderOverride !== 'string' || !VALID_DESIGN_BORDERS.has(p.borderOverride))) {
      return undefined;
    }
    placements.push(clampPlacement(p as unknown as DesignPlacement));
  }
  return { opened: raw.opened, unlockedMotifs, designs, placements };
}

function isHexColor(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
}

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function optionalToken(value: unknown, tokens: readonly string[]) {
  return value === undefined || (typeof value === 'string' && tokens.includes(value));
}

function validOutfit(wardrobe: unknown) {
  if (!isRecord(wardrobe) ||
    !optionalToken(wardrobe.onePiece, ONE_PIECES) ||
    !optionalToken(wardrobe.fabric, FABRICS) ||
    !optionalToken(wardrobe.accessory, ACCESSORIES) ||
    (wardrobe.accentColor !== undefined && !isHexColor(wardrobe.accentColor)) ||
    typeof wardrobe.top !== 'string' || !VALID_TOPS.has(wardrobe.top) ||
    !isHexColor(wardrobe.topColor) ||
    typeof wardrobe.bottom !== 'string' || !VALID_BOTTOMS.has(wardrobe.bottom) ||
    !isHexColor(wardrobe.bottomColor) ||
    typeof wardrobe.outerwear !== 'string' || !VALID_OUTERWEAR.has(wardrobe.outerwear) ||
    !isHexColor(wardrobe.outerwearColor) ||
    typeof wardrobe.outerwearOpen !== 'boolean' ||
    typeof wardrobe.shoes !== 'string' || !VALID_SHOES.has(wardrobe.shoes) ||
    !isHexColor(wardrobe.shoeColor) ||
    typeof wardrobe.chestPrint !== 'string' || !VALID_CHEST_PRINTS.has(wardrobe.chestPrint) ||
    typeof wardrobe.pocketPatch !== 'string' || !VALID_POCKET_PATCHES.has(wardrobe.pocketPatch)
  ) {
    return false;
  }
  return true;
}

function validateAppearance(raw: unknown): AppearanceRecipe | undefined {
  if (!isRecord(raw)) return undefined;
  const { presetId, build, face, hair, wardrobe, mannerism, customized } = raw;
  if (typeof presetId !== 'string' || !VALID_PRESETS.has(presetId)) return undefined;
  if (typeof customized !== 'boolean') return undefined;
  if (!isRecord(build) || !isRecord(face) || !isRecord(hair) || !isRecord(wardrobe) || !isRecord(mannerism)) {
    return undefined;
  }
  if (
    BUILD_TUNING.some(key => build[key] !== undefined && !isNum(build[key])) ||
    !isNum(build.height) || !isNum(build.width) || !isNum(build.belly) ||
    !isNum(build.limbLength) || !isNum(build.headScale) || !isNum(build.hipWidth)
  ) {
    return undefined;
  }
  if (
    FACE_TUNING.some(key => face[key] !== undefined && !isNum(face[key])) ||
    (face.upperTeeth !== undefined && typeof face.upperTeeth !== 'boolean') ||
    (face.gapTooth !== undefined && typeof face.gapTooth !== 'boolean') ||
    typeof face.shape !== 'string' || !VALID_FACE_SHAPES.has(face.shape) ||
    typeof face.undertone !== 'string' || !VALID_UNDERTONES.has(face.undertone) ||
    typeof face.eyeShape !== 'string' || !VALID_EYE_SHAPES.has(face.eyeShape) ||
    typeof face.browShape !== 'string' || !VALID_BROW_SHAPES.has(face.browShape) ||
    typeof face.noseShape !== 'string' || !VALID_NOSE_SHAPES.has(face.noseShape) ||
    typeof face.mouthShape !== 'string' || !VALID_MOUTH_SHAPES.has(face.mouthShape) ||
    !isHexColor(face.eyeColor) || !isHexColor(face.eyeColorRight) ||
    !isNum(face.skinDepth) || !isNum(face.age) || !isNum(face.eyeSize) ||
    !isNum(face.eyeSpacing) || !isNum(face.eyeTiltL) || !isNum(face.eyeTiltR) ||
    !isNum(face.browThickness) || !isNum(face.browOffsetL) || !isNum(face.browOffsetR) ||
    !Array.isArray(face.marks) || face.marks.length > 8
  ) {
    return undefined;
  }
  for (const m of face.marks) {
    if (
      !isRecord(m) || !isBoundedString(m.id, 1, 64) ||
      typeof m.kind !== 'string' || !VALID_MARK_KINDS.has(m.kind) ||
      (m.rotation !== undefined && !isNum(m.rotation)) ||
      !isNum(m.x) || !isNum(m.y) || !isNum(m.scale) ||
      (m.side !== 'left' && m.side !== 'right' && m.side !== 'both')
    ) {
      return undefined;
    }
  }
  if (
    [...HAIR_TUNING, ...DETAIL_TUNING].some(key => hair[key] !== undefined && !isNum(hair[key])) ||
    (hair.beardColor !== undefined && !isHexColor(hair.beardColor)) ||
    (hair.clip !== undefined && hair.clip !== 'none' && hair.clip !== 'leaf' && hair.clip !== 'star') ||
    (hair.earrings !== undefined && hair.earrings !== 'none' && hair.earrings !== 'stud' && hair.earrings !== 'hoop') ||
    typeof hair.frontStyle !== 'string' || !VALID_FRONT_HAIR.has(hair.frontStyle) ||
    typeof hair.crownStyle !== 'string' || !VALID_CROWN_HAIR.has(hair.crownStyle) ||
    typeof hair.sideStyle !== 'string' || !VALID_SIDE_HAIR.has(hair.sideStyle) ||
    typeof hair.backStyle !== 'string' || !VALID_BACK_HAIR.has(hair.backStyle) ||
    !isHexColor(hair.color) || !isNum(hair.gray) ||
    typeof hair.facialHair !== 'string' || !VALID_FACIAL_HAIR.has(hair.facialHair) ||
    typeof hair.eyewear !== 'string' || !VALID_EYEWEAR.has(hair.eyewear) ||
    !isHexColor(hair.eyewearColor) ||
    typeof hair.hearingAid !== 'string' || !VALID_HEARING_AID.has(hair.hearingAid) ||
    typeof hair.covering !== 'string' || !VALID_COVERING.has(hair.covering) ||
    !isHexColor(hair.coveringColor)
  ) {
    return undefined;
  }
  if (!validOutfit(wardrobe) || (raw.automaticOutfits !== undefined && typeof raw.automaticOutfits !== 'boolean')) return undefined;
  if (raw.outfits !== undefined) {
    if (!isRecord(raw.outfits)) return undefined;
    for (const [slot, outfit] of Object.entries(raw.outfits)) {
      if (!OUTFIT_SLOTS.some(key => key === slot) || !validOutfit(outfit)) return undefined;
    }
  }
  if (
    !optionalToken(mannerism.cadence, CADENCES) || !optionalToken(mannerism.greeting, GREETINGS) ||
    !optionalToken(mannerism.laugh, LAUGHS) || !optionalToken(mannerism.dominantHand, ['left', 'right']) ||
    (mannerism.pronouns !== undefined && !isBoundedString(mannerism.pronouns, 0, 32)) ||
    (mannerism.quirk !== undefined && !isBoundedString(mannerism.quirk, 0, 48)) ||
    typeof mannerism.posture !== 'string' || !VALID_POSTURES.has(mannerism.posture) ||
    typeof mannerism.habit !== 'string' || !VALID_HABITS.has(mannerism.habit) ||
    !isHexColor(mannerism.favoriteColor) ||
    typeof mannerism.favoriteSnack !== 'string' || mannerism.favoriteSnack.length > 32
  ) {
    return undefined;
  }
  return clampAppearance(raw as unknown as AppearanceRecipe);
}
const VALID_CARDIGANS = new Set<CardiganColor>(['mesquite', 'brick']);
const VALID_CHAIR_SPOTS = new Set<ChairSpot>(['window', 'hearth']);
const VALID_LOAF_SHAPES = new Set<LoafShape>(['round', 'long']);
const VALID_DOUGH_COLORS = new Set<LoafDoughColor>(['honey', 'rye', 'oat']);
const VALID_BAKE_COLORS = new Set<LoafBakeColor>(['golden', 'deep', 'pale']);
const VALID_OUTCOMES = new Set<LoafResponseOutcome>([
  'saved_slice_plate',
  'wrapped_heel',
  'cat_claims_sun',
]);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isNonNegInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0;
}

function isFiniteNonNeg(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

function isBoundedString(v: unknown, minLen: number, maxLen: number): v is string {
  return typeof v === 'string' && v.trim().length >= minLen && v.length <= maxLen;
}

function isMeter(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100;
}

function isStringArray(v: unknown, maxItems = 10_000, maxLen = 128): v is string[] {
  if (!Array.isArray(v) || v.length > maxItems) return false;
  for (const item of v) {
    if (typeof item !== 'string' || item.length === 0 || item.length > maxLen) return false;
  }
  return true;
}

function corrupt(reason: string): ValidationResult {
  return { status: 'corrupt', reason };
}

function validateActivity(raw: unknown): ActivitySlot | null | undefined {
  if (raw === null) return null;
  if (!isRecord(raw)) return undefined;
  const { id, kind, trade, status, startedAt, finishesAt, undoUntil, costReceipt, reward, mode, staminaRestore } = raw;
  if (!isBoundedString(id, 1, 128)) return undefined;
  if (typeof kind !== 'string' || !VALID_ACTIVITY_KINDS.has(kind as ActivityKind)) return undefined;
  if (typeof trade !== 'string' || !VALID_TRADES.has(trade)) return undefined;
  if (status !== 'active') return undefined;
  if (
    typeof startedAt !== 'number' ||
    !Number.isFinite(startedAt) ||
    typeof finishesAt !== 'number' ||
    !Number.isFinite(finishesAt) ||
    finishesAt < startedAt ||
    typeof undoUntil !== 'number' ||
    !Number.isFinite(undoUntil)
  ) {
    return undefined;
  }
  if (!isRecord(costReceipt) || !isRecord(reward)) return undefined;
  if (
    !isFiniteNonNeg(costReceipt.stamina) ||
    !isFiniteNonNeg(costReceipt.fullness) ||
    !isNonNegInt(costReceipt.coins)
  ) {
    return undefined;
  }
  if (!isNonNegInt(reward.coins) || !isFiniteNonNeg(reward.xp) || !isNonNegInt(reward.version)) {
    return undefined;
  }
  let validMode: ActivityMode | undefined;
  if (mode !== undefined) {
    if (mode !== 'away' && mode !== 'home') return undefined;
    validMode = mode;
  }
  let validStaminaRestore: number | undefined;
  if (staminaRestore !== undefined) {
    if (!isFiniteNonNeg(staminaRestore)) return undefined;
    validStaminaRestore = staminaRestore;
  }
  return {
    id,
    kind: kind as ActivityKind,
    trade: trade as ActivitySlot['trade'],
    status: 'active',
    startedAt,
    finishesAt,
    undoUntil,
    costReceipt: {
      stamina: costReceipt.stamina,
      fullness: costReceipt.fullness,
      coins: costReceipt.coins,
    },
    reward: {
      coins: reward.coins,
      xp: reward.xp,
      version: reward.version,
    },
    ...(validMode !== undefined ? { mode: validMode } : {}),
    ...(validStaminaRestore !== undefined ? { staminaRestore: validStaminaRestore } : {}),
  };
}

function validateInventory(raw: unknown): OwnedItem[] | undefined {
  if (raw === undefined || raw === null) return createStarterInventory();
  if (!Array.isArray(raw) || raw.length > 500) return undefined;
  const items: OwnedItem[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) return undefined;
    if (
      !isBoundedString(entry.id, 1, 128) ||
      !isValidCatalogId(entry.catalogId) ||
      !isHexColor(entry.color) ||
      !isBoundedString(entry.label, 1, 64) ||
      (entry.source !== 'starter' && entry.source !== 'shop')
    ) {
      return undefined;
    }
    if (entry.purchasedAt !== undefined && !isNum(entry.purchasedAt)) return undefined;
    items.push({
      id: entry.id,
      catalogId: entry.catalogId,
      color: entry.color,
      label: entry.label,
      source: entry.source,
      ...(entry.purchasedAt !== undefined ? { purchasedAt: entry.purchasedAt } : {}),
    });
  }
  return items;
}

function validatePlacedItem(raw: unknown): PlacedItem | undefined {
  if (!isRecord(raw)) return undefined;
  if (
    !isBoundedString(raw.itemId, 1, 128) ||
    typeof raw.x !== 'number' ||
    !Number.isInteger(raw.x) ||
    typeof raw.y !== 'number' ||
    !Number.isInteger(raw.y) ||
    !isValidRotation(raw.rotation)
  ) {
    return undefined;
  }
  if (raw.parentId !== undefined && !isBoundedString(raw.parentId, 1, 128)) {
    return undefined;
  }
  return {
    itemId: raw.itemId,
    x: raw.x,
    y: raw.y,
    rotation: raw.rotation,
    ...(raw.parentId !== undefined ? { parentId: raw.parentId } : {}),
  };
}

function validateLayouts(raw: unknown): Record<HomeShellId, ShellLayout> | undefined {
  const defaults = createStarterLayouts();
  if (raw === undefined || raw === null) return defaults;
  if (!isRecord(raw)) return undefined;
  const shells: HomeShellId[] = ['mesquite_cottage', 'brick_street_loft', 'creekside_cabin'];
  for (const s of shells) {
    const entry = raw[s];
    if (entry === undefined || entry === null) continue;
    if (!isRecord(entry) || !Array.isArray(entry.placements) || entry.placements.length > 500) {
      return undefined;
    }
    const placements: PlacedItem[] = [];
    for (const rp of entry.placements) {
      const vp = validatePlacedItem(rp);
      if (!vp) return undefined;
      placements.push(vp);
    }
    defaults[s] = { shellId: s, placements };
  }
  return defaults;
}

function validateLoafRecipe(raw: unknown): LoafRecipe | undefined {
  if (!isRecord(raw)) return undefined;
  const { id, shape, doughColor, bakeColor, strokes, bakedAt } = raw;
  if (!isBoundedString(id, 1, 128)) return undefined;
  if (typeof shape !== 'string' || !VALID_LOAF_SHAPES.has(shape as LoafShape)) return undefined;
  if (typeof doughColor !== 'string' || !VALID_DOUGH_COLORS.has(doughColor as LoafDoughColor)) {
    return undefined;
  }
  if (typeof bakeColor !== 'string' || !VALID_BAKE_COLORS.has(bakeColor as LoafBakeColor)) {
    return undefined;
  }
  if (typeof bakedAt !== 'number' || !Number.isFinite(bakedAt)) return undefined;
  if (!Array.isArray(strokes) || strokes.length > MAX_LOAF_STROKES) return undefined;

  const validStrokes: LoafStroke[] = [];
  for (const s of strokes) {
    if (!isRecord(s)) return undefined;
    if (s.depth !== 'shallow' && s.depth !== 'deep') return undefined;
    if (!Array.isArray(s.points) || s.points.length < 2 || s.points.length > MAX_STROKE_POINTS) {
      return undefined;
    }
    const pts: NormPoint[] = [];
    for (const p of s.points) {
      if (
        !Array.isArray(p) ||
        p.length !== 2 ||
        typeof p[0] !== 'number' ||
        !Number.isFinite(p[0]) ||
        typeof p[1] !== 'number' ||
        !Number.isFinite(p[1]) ||
        Math.abs(p[0]) > 1.5 ||
        Math.abs(p[1]) > 1.5
      ) {
        return undefined;
      }
      pts.push([p[0], p[1]]);
    }
    validStrokes.push({ depth: s.depth, points: pts });
  }

  return {
    id,
    shape: shape as LoafShape,
    doughColor: doughColor as LoafDoughColor,
    bakeColor: bakeColor as LoafBakeColor,
    strokes: validStrokes,
    bakedAt,
  };
}

function validateExtraPlate(raw: unknown): ExtraPlateState | null | undefined {
  if (raw === null || raw === undefined) return null;
  if (!isRecord(raw)) return undefined;
  const { loafId, outcome, line, loaf, resolvedAt } = raw;
  if (!isBoundedString(loafId, 1, 128)) return undefined;
  if (typeof outcome !== 'string' || !VALID_OUTCOMES.has(outcome as LoafResponseOutcome)) {
    return undefined;
  }
  if (!isBoundedString(line, 1, 160)) return undefined;
  if (typeof resolvedAt !== 'number' || !Number.isFinite(resolvedAt)) return undefined;
  const validLoaf = validateLoafRecipe(loaf);
  if (!validLoaf) return undefined;
  return {
    loafId,
    outcome: outcome as LoafResponseOutcome,
    line,
    loaf: validLoaf,
    resolvedAt,
  };
}

const VALID_INVITATION_KINDS = new Set<InvitationKind>([
  'marked_loaf',
  'fabric_swatch',
  'music_chime',
  'chair_spot',
]);
const VALID_INVITATION_ANCHORS = new Set(['table', 'chime', 'chair']);

function validateLife(raw: unknown): LifeState | undefined {
  if (raw === undefined || raw === null) return createInitialLifeState();
  if (!isRecord(raw)) return undefined;
  const defaults = createInitialLifeState();
  const rainEnabled = typeof raw.rainEnabled === 'boolean' ? raw.rainEnabled : false;
  let tunes: TinRoofTune[] = [];
  if (Array.isArray(raw.tunes)) {
    const validBeat = (b: unknown) => b === null || b === 'mug' || b === 'bucket' || b === 'saucer';
    for (const t of raw.tunes.slice(0, 24)) {
      if (isRecord(t) && isBoundedString(t.id, 1, 64) && Array.isArray(t.beats) && t.beats.length === 8 && t.beats.every(validBeat)) {
        tunes.push({
          id: t.id,
          label: typeof t.label === 'string' ? t.label.slice(0, 48) : 'Roof tune',
          beats: [...t.beats] as TinRoofTune['beats'],
          dryDayWateringCan: Boolean(t.dryDayWateringCan),
          savedAt: isNum(t.savedAt) ? t.savedAt : 0,
        });
      }
    }
  }
  const garden = defaults.garden;
  if (isRecord(raw.garden)) {
    if (
      Array.isArray(raw.garden.pots) &&
      raw.garden.pots.length === 6 &&
      raw.garden.pots.every((p) => typeof p === 'string' && (ALL_POT_SPECIES as readonly string[]).includes(p))
    ) {
      garden.pots = [...raw.garden.pots] as typeof garden.pots;
    }
    if (Array.isArray(raw.garden.waterSlots)) {
      garden.waterSlots = raw.garden.waterSlots
        .filter((n): n is number => Number.isInteger(n) && n >= 0 && n <= 5)
        .slice(0, 3);
    }
    if (Array.isArray(raw.garden.harvestedHerbs)) {
      garden.harvestedHerbs = raw.garden.harvestedHerbs.filter((h): h is string => typeof h === 'string').slice(0, 24);
    }
    if (Array.isArray(raw.garden.blooms)) {
      garden.blooms = raw.garden.blooms
        .filter((b): b is Record<string, unknown> => isRecord(b) && isBoundedString(b.id, 1, 128))
        .slice(0, 24)
        .map((b) => ({
          id: b.id as string,
          label: typeof b.label === 'string' ? b.label.slice(0, 48) : 'Bouquet',
          colors: Array.isArray(b.colors) ? b.colors.filter(isHexColor).slice(0, 6) : [],
          species: Array.isArray(b.species)
            ? b.species.filter((s): s is PotSpecies => typeof s === 'string' && (ALL_POT_SPECIES as readonly string[]).includes(s)).slice(0, 6)
            : [],
          harvestedAt: isNum(b.harvestedAt) ? b.harvestedAt : 0,
        }));
    }
    if (typeof raw.garden.vaseBloomId === 'string' || raw.garden.vaseBloomId === null) {
      garden.vaseBloomId = raw.garden.vaseBloomId;
    }
  }
  const pet = defaults.pet;
  if (isRecord(raw.pet)) {
    if (
      raw.pet.status === 'visitor' ||
      raw.pet.status === 'stay' ||
      raw.pet.status === 'visit_sometimes' ||
      raw.pet.status === 'just_us'
    ) {
      pet.status = raw.pet.status;
    }
    if (raw.pet.species === 'cat' || raw.pet.species === 'dog') pet.species = raw.pet.species;
    if (isBoundedString(raw.pet.name, 1, 32)) pet.name = raw.pet.name;
    if (typeof raw.pet.coat === 'string' && (PET_COATS as readonly string[]).includes(raw.pet.coat)) {
      pet.coat = raw.pet.coat as typeof pet.coat;
    }
    if (isHexColor(raw.pet.collarColor)) pet.collarColor = raw.pet.collarColor;
    if (
      typeof raw.pet.temperament === 'string' &&
      (PET_TEMPERAMENTS as readonly string[]).includes(raw.pet.temperament)
    ) {
      pet.temperament = raw.pet.temperament as typeof pet.temperament;
    }
    if (isNonNegInt(raw.pet.bond)) pet.bond = raw.pet.bond;
    if (raw.pet.favoriteSpot === 'window_chair' || raw.pet.favoriteSpot === 'rug' || raw.pet.favoriteSpot === 'hearth') {
      pet.favoriteSpot = raw.pet.favoriteSpot;
    }
  }
  const fabrics = Array.isArray(raw.fabrics)
    ? raw.fabrics
        .filter((f): f is Record<string, unknown> => isRecord(f) && isBoundedString(f.id, 1, 128))
        .slice(0, 24)
        .map((f) => ({
          id: f.id as string,
          label: typeof f.label === 'string' ? f.label.slice(0, 48) : 'Swatch',
          colorA: isHexColor(f.colorA) ? f.colorA : '#975347',
          colorB: isHexColor(f.colorB) ? f.colorB : '#38615a',
          createdAt: isNum(f.createdAt) ? f.createdAt : 0,
        }))
    : [];
  const porchLight = defaults.porchLight;
  if (isRecord(raw.porchLight)) {
    if (isNonNegInt(raw.porchLight.displayedCreationsCount)) {
      porchLight.displayedCreationsCount = raw.porchLight.displayedCreationsCount;
    }
    if (typeof raw.porchLight.unlocked === 'boolean') porchLight.unlocked = raw.porchLight.unlocked;
    if (typeof raw.porchLight.projectedMotifId === 'string' || raw.porchLight.projectedMotifId === null) {
      porchLight.projectedMotifId = raw.porchLight.projectedMotifId;
    }
  }
  const preferences = defaults.preferences;
  if (isRecord(raw.preferences)) {
    if (isRecord(raw.preferences.choiceCounts)) {
      const cc: Record<string, number> = {};
      for (const [k, v] of Object.entries(raw.preferences.choiceCounts)) {
        if (isNonNegInt(v)) cc[k] = v;
      }
      preferences.choiceCounts = cc as typeof preferences.choiceCounts;
    }
    if (typeof raw.preferences.pendingSuggestion === 'string' || raw.preferences.pendingSuggestion === null) {
      preferences.pendingSuggestion = raw.preferences.pendingSuggestion as typeof preferences.pendingSuggestion;
    }
    if (Array.isArray(raw.preferences.usualPreferences)) {
      preferences.usualPreferences = raw.preferences.usualPreferences.filter((x): x is string => typeof x === 'string') as typeof preferences.usualPreferences;
    }
    if (Array.isArray(raw.preferences.dismissedSuggestions)) {
      preferences.dismissedSuggestions = raw.preferences.dismissedSuggestions.filter((x): x is string => typeof x === 'string') as typeof preferences.dismissedSuggestions;
    }
    if (Array.isArray(raw.preferences.recentRoutines)) {
      preferences.recentRoutines = raw.preferences.recentRoutines.filter((x): x is string => typeof x === 'string').slice(-3) as typeof preferences.recentRoutines;
    }
    if (
      raw.preferences.rememberedChairSpot === 'window' ||
      raw.preferences.rememberedChairSpot === 'hearth' ||
      raw.preferences.rememberedChairSpot === null
    ) {
      preferences.rememberedChairSpot = raw.preferences.rememberedChairSpot;
    }
  }
  const currentRoutine =
    isRecord(raw.currentRoutine) &&
    typeof raw.currentRoutine.kind === 'string' &&
    isNum(raw.currentRoutine.startedAt) &&
    typeof raw.currentRoutine.label === 'string'
      ? {
          kind: raw.currentRoutine.kind as NonNullable<LifeState['currentRoutine']>['kind'],
          startedAt: raw.currentRoutine.startedAt,
          label: raw.currentRoutine.label.slice(0, 80),
          ...(typeof raw.currentRoutine.catalogId === 'string' && raw.currentRoutine.catalogId in ITEM_CATALOG
            ? { catalogId: raw.currentRoutine.catalogId as ItemCatalogId }
            : {}),
        }
      : null;
  return {
    currentRoutine,
    preferences,
    tunes,
    garden,
    pet,
    fabrics,
    porchLight,
    rainEnabled,
    wish: isRecord(raw.wish) && typeof raw.wish.id === 'string' && raw.wish.id in WISHES && isNonNegInt(raw.wish.done)
      ? { id: raw.wish.id as WishId, done: raw.wish.done }
      : defaults.wish,
    progression: isRecord(raw.progression) && isNonNegInt(raw.progression.xp)
      ? {
          xp: raw.progression.xp,
          level: Math.max(
            levelForXp(raw.progression.xp),
            isNonNegInt(raw.progression.level) ? Math.min(COZY_RANKS.length, Math.max(1, raw.progression.level)) : 1,
          ),
          completedGoals: isNonNegInt(raw.progression.completedGoals) ? raw.progression.completedGoals : 0,
          claimedMilestoneLevels: Array.isArray(raw.progression.claimedMilestoneLevels)
            ? raw.progression.claimedMilestoneLevels.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= COZY_RANKS.length)
            : [1],
        }
      : defaults.progression,
    activeGoals: Array.isArray(raw.activeGoals) && raw.activeGoals.length === 3 && raw.activeGoals.every((g) => typeof g === 'string' && g in WISHES)
      ? ([...raw.activeGoals] as WishId[])
      : defaults.activeGoals,
    readyGoals: Array.isArray(raw.readyGoals)
      ? raw.readyGoals.filter((g): g is WishId => typeof g === 'string' && g in WISHES)
      : [],
  };
}

function validatePendingInvitation(raw: unknown): PendingInvitation | null | undefined {
  if (raw === null || raw === undefined) return null;
  if (!isRecord(raw)) return undefined;
  const { id, kind, loafId, loaf, anchor, createdAt, dueAt, seed, payloadLabel, fabricColors, tuneId } = raw;
  if (!isBoundedString(id, 1, 128)) return undefined;
  if (typeof kind !== 'string' || !VALID_INVITATION_KINDS.has(kind as InvitationKind)) return undefined;
  if (typeof anchor !== 'string' || !VALID_INVITATION_ANCHORS.has(anchor)) return undefined;
  if (!isBoundedString(loafId, 1, 128)) return undefined;
  if (
    typeof createdAt !== 'number' ||
    !Number.isFinite(createdAt) ||
    typeof dueAt !== 'number' ||
    !Number.isFinite(dueAt) ||
    dueAt < createdAt ||
    !isNonNegInt(seed)
  ) {
    return undefined;
  }
  const validLoaf = validateLoafRecipe(loaf);
  if (!validLoaf) return undefined;
  return {
    id,
    kind: kind as InvitationKind,
    loafId,
    loaf: validLoaf,
    anchor: anchor as PendingInvitation['anchor'],
    createdAt,
    dueAt,
    seed,
    ...(typeof payloadLabel === 'string' ? { payloadLabel: payloadLabel.slice(0, 48) } : {}),
    ...(Array.isArray(fabricColors) && fabricColors.length === 2 && isHexColor(fabricColors[0]) && isHexColor(fabricColors[1])
      ? { fabricColors: [fabricColors[0], fabricColors[1]] as [string, string] }
      : {}),
    ...(typeof tuneId === 'string' ? { tuneId: tuneId.slice(0, 64) } : {}),
  };
}

function validateNotebookEntry(raw: unknown): NotebookEntry | undefined {
  if (!isRecord(raw)) return undefined;
  const { id, invitationId, kind, outcome, line, loaf, resolvedAt, pinned, payloadLabel } = raw;
  if (!isBoundedString(id, 1, 128) || !isBoundedString(invitationId, 1, 128)) return undefined;
  if (typeof kind !== 'string' || !VALID_INVITATION_KINDS.has(kind as InvitationKind)) return undefined;
  if (typeof outcome !== 'string' || !VALID_OUTCOMES.has(outcome as LoafResponseOutcome)) {
    return undefined;
  }
  if (!isBoundedString(line, 1, 160)) return undefined;
  if (typeof resolvedAt !== 'number' || !Number.isFinite(resolvedAt)) return undefined;
  if (typeof pinned !== 'boolean') return undefined;
  const validLoaf = validateLoafRecipe(loaf);
  if (!validLoaf) return undefined;
  return {
    id,
    invitationId,
    kind: kind as InvitationKind,
    outcome: outcome as LoafResponseOutcome,
    line,
    loaf: validLoaf,
    resolvedAt,
    pinned,
    ...(typeof payloadLabel === 'string' ? { payloadLabel: payloadLabel.slice(0, 48) } : {}),
  };
}

/**
 * Strictly validates a persisted or imported raw snapshot against SCHEMA_VERSION.
 * Returns `future_schema` for newer versions so callers can enter read-only recovery
 * without silently resetting or overwriting newer data.
 */
export function validateState(raw: unknown): ValidationResult {
  if (!isRecord(raw)) return corrupt('Snapshot is not an object.');
  const { header, resident, coins, home, activity, history, settings } = raw;
  if (!isRecord(header)) return corrupt('Missing or invalid save header.');

  const schemaVersion = header.schemaVersion;
  if (typeof schemaVersion !== 'number' || !Number.isInteger(schemaVersion) || schemaVersion < 1) {
    return corrupt('Invalid schemaVersion.');
  }
  if (schemaVersion > SCHEMA_VERSION) {
    return {
      status: 'future_schema',
      schemaVersion,
      reason: `Save uses newer schema version ${schemaVersion} (this build supports up to ${SCHEMA_VERSION}).`,
    };
  }

  if (!isBoundedString(header.saveId, 1, 64)) return corrupt('Invalid saveId.');
  if (!isNonNegInt(header.revision)) return corrupt('Invalid revision.');
  if (typeof header.lastSettledAt !== 'number' || !Number.isFinite(header.lastSettledAt)) {
    return corrupt('Invalid lastSettledAt.');
  }
  if (!isRecord(header.remainders)) return corrupt('Invalid clock remainders.');
  const { staminaRemainderMs, fullnessRemainderMs, joyRemainderMs } = header.remainders;
  if (
    !isFiniteNonNeg(staminaRemainderMs) ||
    !isFiniteNonNeg(fullnessRemainderMs) ||
    !isFiniteNonNeg(joyRemainderMs)
  ) {
    return corrupt('Clock remainders must be finite non-negative numbers.');
  }
  if (!isNonNegInt(header.seed)) return corrupt('Invalid seed.');
  if (!isNonNegInt(header.rngCalls)) return corrupt('Invalid rngCalls.');

  if (!isRecord(resident)) return corrupt('Missing or invalid resident.');
  if (!isBoundedString(resident.name, 1, 32)) return corrupt('Invalid resident name.');
  let presetId: PresetId = 'robin';
  if (resident.presetId !== undefined) {
    if (typeof resident.presetId !== 'string' || !VALID_PRESETS.has(resident.presetId as PresetId)) {
      return corrupt('Invalid resident presetId.');
    }
    presetId = resident.presetId as PresetId;
  }
  let cardiganColor: CardiganColor = 'mesquite';
  if (resident.cardiganColor !== undefined) {
    if (
      typeof resident.cardiganColor !== 'string' ||
      !VALID_CARDIGANS.has(resident.cardiganColor as CardiganColor)
    ) {
      return corrupt('Invalid resident cardiganColor.');
    }
    cardiganColor = resident.cardiganColor as CardiganColor;
  }
  if (!isRecord(resident.meters)) return corrupt('Missing resident meters.');
  const { stamina, fullness, joy } = resident.meters;
  if (!isMeter(stamina) || !isMeter(fullness) || !isMeter(joy)) {
    return corrupt('Resident meters out of range [0, 100].');
  }
  if (!isRecord(resident.skills)) return corrupt('Missing resident skills.');
  const { baker, stitcher, gardener } = resident.skills;
  if (!isFiniteNonNeg(baker) || !isFiniteNonNeg(stitcher) || !isFiniteNonNeg(gardener)) {
    return corrupt('Resident skills must be finite non-negative numbers.');
  }

  let appearance: AppearanceRecipe = createDefaultAppearance(cardiganColor, presetId);
  if (resident.appearance !== undefined) {
    const valid = validateAppearance(resident.appearance);
    if (!valid) return corrupt('Invalid resident appearance.');
    appearance = valid;
  }

  const savedLooks: SavedLook[] = [];
  if (resident.savedLooks !== undefined) {
    if (!Array.isArray(resident.savedLooks) || resident.savedLooks.length > 24) {
      return corrupt('Invalid savedLooks array.');
    }
    for (const rawLook of resident.savedLooks) {
      if (
        !isRecord(rawLook) ||
        !isBoundedString(rawLook.id, 1, 64) ||
        !isBoundedString(rawLook.label, 1, 32) ||
        !isNum(rawLook.savedAt)
      ) {
        return corrupt('Invalid savedLook entry.');
      }
      const validApp = validateAppearance(rawLook.appearance);
      if (!validApp) return corrupt('Invalid savedLook appearance.');
      savedLooks.push({
        id: rawLook.id,
        label: rawLook.label.trim(),
        appearance: validApp,
        savedAt: rawLook.savedAt,
      });
    }
  }

  let mirrorDraft: AppearanceRecipe | null = null;
  if (resident.mirrorDraft !== undefined && resident.mirrorDraft !== null) {
    const valid = validateAppearance(resident.mirrorDraft);
    if (!valid) return corrupt('Invalid mirrorDraft.');
    mirrorDraft = valid;
  }

  if (!isNonNegInt(coins)) return corrupt('Coins must be a non-negative integer.');
  if (!isRecord(home) || typeof home.shellId !== 'string' || !VALID_SHELLS.has(home.shellId as HomeShellId)) {
    return corrupt('Invalid home shellId.');
  }
  let movedIn = false;
  if (home.movedIn !== undefined) {
    if (typeof home.movedIn !== 'boolean') return corrupt('Invalid home movedIn flag.');
    movedIn = home.movedIn;
  }
  let chairSpot: ChairSpot = 'window';
  if (home.chairSpot !== undefined) {
    if (typeof home.chairSpot !== 'string' || !VALID_CHAIR_SPOTS.has(home.chairSpot as ChairSpot)) {
      return corrupt('Invalid home chairSpot.');
    }
    chairSpot = home.chairSpot as ChairSpot;
  }
  let latestLoaf: LoafRecipe | null = null;
  if (home.latestLoaf !== undefined && home.latestLoaf !== null) {
    const valid = validateLoafRecipe(home.latestLoaf);
    if (!valid) return corrupt('Invalid home latestLoaf.');
    latestLoaf = valid;
  }
  const extraPlate = validateExtraPlate(home.extraPlate);
  if (extraPlate === undefined) return corrupt('Invalid home extraPlate.');

  const drawer = validateDrawer(home.drawer);
  if (drawer === undefined) return corrupt('Invalid home drawer.');

  const inventory = validateInventory(home.inventory);
  if (inventory === undefined) return corrupt('Invalid home inventory.');

  const layouts = validateLayouts(home.layouts);
  if (layouts === undefined) return corrupt('Invalid home layouts.');

  let unlockedMilestones: string[] = [];
  if (home.unlockedMilestones !== undefined && home.unlockedMilestones !== null) {
    if (!isStringArray(home.unlockedMilestones, 100, 64)) {
      return corrupt('Invalid home unlockedMilestones.');
    }
    unlockedMilestones = [...home.unlockedMilestones];
  }

  let activeTrade: TradeId = 'baker';
  if (home.activeTrade !== undefined && home.activeTrade !== null) {
    if (typeof home.activeTrade !== 'string' || !VALID_TRADES.has(home.activeTrade)) {
      return corrupt('Invalid home activeTrade.');
    }
    activeTrade = home.activeTrade as TradeId;
  }

  const life = validateLife(home.life);
  if (life === undefined) return corrupt('Invalid home life state.');

  const validActivity = validateActivity(activity);
  if (validActivity === undefined) return corrupt('Invalid active activity slot.');

  if (!isRecord(history)) return corrupt('Missing save history.');
  if (!isStringArray(history.settledActionIds) || !isStringArray(history.settledEventIds)) {
    return corrupt('Invalid history id arrays.');
  }
  const pendingInvitation = validatePendingInvitation(history.pendingInvitation);
  if (pendingInvitation === undefined) return corrupt('Invalid pendingInvitation.');

  let returnedOffer: LoafRecipe | null = null;
  if (history.returnedOffer !== undefined && history.returnedOffer !== null) {
    const valid = validateLoafRecipe(history.returnedOffer);
    if (!valid) return corrupt('Invalid returnedOffer.');
    returnedOffer = valid;
  }

  const notebook: NotebookEntry[] = [];
  if (history.notebook !== undefined) {
    if (!Array.isArray(history.notebook) || history.notebook.length > 500) {
      return corrupt('Invalid notebook array.');
    }
    for (const rawEntry of history.notebook) {
      const valid = validateNotebookEntry(rawEntry);
      if (!valid) return corrupt('Invalid notebook entry.');
      notebook.push(valid);
    }
  }

  const savedLoaves: LoafRecipe[] = [];
  if (history.savedLoaves !== undefined) {
    if (!Array.isArray(history.savedLoaves) || history.savedLoaves.length > 100) {
      return corrupt('Invalid savedLoaves array.');
    }
    for (const rawLoaf of history.savedLoaves) {
      const valid = validateLoafRecipe(rawLoaf);
      if (!valid) return corrupt('Invalid savedLoaf entry.');
      savedLoaves.push(valid);
    }
  }

  const recentOutcomes: LoafResponseOutcome[] = [];
  if (history.recentOutcomes !== undefined) {
    if (!Array.isArray(history.recentOutcomes) || history.recentOutcomes.length > 16) {
      return corrupt('Invalid recentOutcomes array.');
    }
    for (const rawOutcome of history.recentOutcomes) {
      if (typeof rawOutcome !== 'string' || !VALID_OUTCOMES.has(rawOutcome as LoafResponseOutcome)) {
        return corrupt('Invalid recentOutcome value.');
      }
      recentOutcomes.push(rawOutcome as LoafResponseOutcome);
    }
  }

  let firstLoafResponded = false;
  if (history.firstLoafResponded !== undefined) {
    if (typeof history.firstLoafResponded !== 'boolean') {
      return corrupt('Invalid firstLoafResponded flag.');
    }
    firstLoafResponded = history.firstLoafResponded;
  }

  if (!isRecord(settings)) return corrupt('Missing settings.');
  if (
    typeof settings.soundEnabled !== 'boolean' ||
    typeof settings.reducedMotion !== 'boolean' ||
    typeof settings.lightOverride !== 'string' ||
    !VALID_LIGHTS.has(settings.lightOverride)
  ) {
    return corrupt('Invalid settings.');
  }

  return {
    status: 'ok',
    state: {
      header: {
        schemaVersion: SCHEMA_VERSION,
        saveId: header.saveId,
        revision: header.revision,
        lastSettledAt: header.lastSettledAt,
        remainders: {
          staminaRemainderMs,
          fullnessRemainderMs,
          joyRemainderMs,
        },
        seed: header.seed,
        rngCalls: header.rngCalls,
      },
      resident: {
        name: resident.name.trim(),
        presetId,
        cardiganColor,
        meters: { stamina, fullness, joy },
        skills: { baker, stitcher, gardener },
        appearance,
        savedLooks,
        mirrorDraft,
      },
      coins,
      home: {
        shellId: home.shellId as HomeShellId,
        movedIn,
        chairSpot,
        latestLoaf,
        extraPlate,
        drawer,
        inventory,
        layouts,
        unlockedMilestones,
        activeTrade,
        life,
      },
      activity: validActivity,
      history: {
        settledActionIds: [...history.settledActionIds],
        settledEventIds: [...history.settledEventIds],
        pendingInvitation,
        returnedOffer,
        notebook,
        savedLoaves,
        recentOutcomes,
        firstLoafResponded,
      },
      settings: {
        soundEnabled: settings.soundEnabled,
        reducedMotion: settings.reducedMotion,
        lightOverride: settings.lightOverride as SettingsState['lightOverride'],
      },
    },
  };
}
