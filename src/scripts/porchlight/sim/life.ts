import {
  cloneProgression,
  createInitialProgression,
  type ProgressionState,
} from './progression';
import {
  createInitialGoals,
  createInitialWish,
  type WishId,
  type WishState,
} from './wishes';
import type { LightKeyName } from '../lighting';
import { ITEM_CATALOG, type ItemCatalogId } from '../room/catalog';
import { FAMILY_SURPRISES, type RoutineFamily } from '../room/pieces';
import { sampleUnit } from './rng';
import type { PorchlightState } from './types';

// --- F01: Autonomous Routines & Preferences ---

export type RoutineKind =
  | 'greet'
  | 'read_chair'
  | 'check_window'
  | 'tend_garden'
  | 'hum_tune'
  | 'rest_daybed'
  | 'check_loaf'
  | 'use_table'
  | 'visit_pantry'
  | 'use_mirror';

export interface ActiveRoutine {
  kind: RoutineKind;
  startedAt: number;
  label: string;
  /** The piece being used, when there is one. */
  catalogId?: ItemCatalogId;
}

export interface PreferenceState {
  /** Counts how many times a behavior family was chosen. */
  choiceCounts: Partial<Record<RoutineKind, number>>;
  /** Pending gentle suggestion ("Make this usual?") after 3 familiar choices. */
  pendingSuggestion: RoutineKind | null;
  /** Accepted "usual" routine preferences (boosts scoring weight without locking jobs). */
  usualPreferences: RoutineKind[];
  /** Dismissed suggestions so we don't keep nagging for the same habit. */
  dismissedSuggestions: RoutineKind[];
  /** Last 3 routines run (suppressed when alternatives exist). */
  recentRoutines: RoutineKind[];
  /** Last remembered reading/chair spot suggestion. */
  rememberedChairSpot: 'window' | 'hearth' | null;
}

export const ROUTINE_LABELS: Record<RoutineKind, string> = {
  greet: 'Looks up with a quiet wave',
  read_chair: 'Settles into the armchair with a book',
  check_window: 'Pauses by the window light',
  tend_garden: 'Checks the windowsill pots',
  hum_tune: 'Hums a soft tin-roof phrase',
  rest_daybed: 'Folds a corner of the daybed blanket',
  check_loaf: 'Peeks under the linen at the loaf',
  use_table: 'Dusts the worktable and leaves one flour thumbprint',
  visit_pantry: 'Straightens the bowls on the pantry shelf',
  use_mirror: 'Tucks a curl back at the mirror',
};

export const ALL_ROUTINES: readonly RoutineKind[] = [
  'greet',
  'read_chair',
  'check_window',
  'tend_garden',
  'hum_tune',
  'rest_daybed',
  'check_loaf',
  'use_table',
  'visit_pantry',
  'use_mirror',
];

/** Furniture routines borrow their action from the piece that is in the room. */
const ROUTINE_FAMILY: Partial<Record<RoutineKind, RoutineFamily>> = {
  read_chair: 'seating',
  check_window: 'window',
  rest_daybed: 'bed',
  use_table: 'table',
  visit_pantry: 'pantry',
  use_mirror: 'mirror',
};

const SURPRISE_CHANCE = 0.08;

export interface ScoredRoutine {
  kind: RoutineKind;
  score: number;
  label: string;
  /** The piece this routine uses, when it uses one. */
  catalogId?: ItemCatalogId;
}

export function scoreRoutines(
  state: PorchlightState,
  lightKey: LightKeyName,
  seed: number,
): ScoredRoutine[] {
  const layout = state.home.layouts[state.home.shellId];
  const invMap = new Map(state.home.inventory.map((i) => [i.id, i]));
  const placed = new Map<RoutineFamily, ItemCatalogId[]>();
  for (const p of layout.placements) {
    const owned = invMap.get(p.itemId);
    if (!owned) continue;
    const def = ITEM_CATALOG[owned.catalogId];
    if (!def.moment || def.family === 'decor') continue;
    const list = placed.get(def.family) ?? [];
    if (!list.includes(owned.catalogId)) list.push(owned.catalogId);
    placed.set(def.family, list);
  }
  const usePiece = (kind: RoutineKind, idx: number): Pick<ScoredRoutine, 'label' | 'catalogId'> => {
    const family = ROUTINE_FAMILY[kind];
    const options = family ? placed.get(family) : undefined;
    if (!family || !options?.length) return { label: ROUTINE_LABELS[kind] };
    const catalogId = options[Math.floor(sampleUnit(seed, 101 + idx).value * options.length)];
    const surprise = sampleUnit(seed, 151 + idx).value < SURPRISE_CHANCE;
    return { catalogId, label: surprise ? FAMILY_SURPRISES[family] : ITEM_CATALOG[catalogId].moment };
  };

  const habit = state.resident.appearance.mannerism.habit;
  const prefs = state.home.life.preferences;
  const recent = new Set(prefs.recentRoutines);

  const candidates: RoutineKind[] = ALL_ROUTINES.filter((r) => {
    const family = ROUTINE_FAMILY[r];
    if (family) return placed.has(family);
    if (r === 'check_loaf') return Boolean(state.home.latestLoaf || state.history.returnedOffer);
    return true;
  });

  const nonRecent = candidates.filter((r) => !recent.has(r));
  const pool = nonRecent.length > 0 ? nonRecent : candidates;

  const scored: ScoredRoutine[] = pool.map((kind, idx) => {
    let score = 1;
    // Habit weighting
    if (habit === 'baker' && kind === 'check_loaf') score += 3;
    if (habit === 'reader' && kind === 'read_chair') score += 3;
    if (habit === 'musician' && kind === 'hum_tune') score += 3;
    if (habit === 'gardener' && kind === 'tend_garden') score += 3;

    // Usual preference boost
    if (prefs.usualPreferences.includes(kind)) score += 3;

    // Light suitability
    if ((lightKey === 'dusk' || lightKey === 'night') && (kind === 'read_chair' || kind === 'rest_daybed')) {
      score += 2;
    }
    if ((lightKey === 'dawn' || lightKey === 'noon' || lightKey === 'afternoon') && (kind === 'tend_garden' || kind === 'check_window')) {
      score += 2;
    }

    // Companion / props context
    if (state.home.life.pet.status !== 'just_us' && kind === 'read_chair') score += 1;
    if (state.home.life.garden.harvestedHerbs.length > 0 && kind === 'check_loaf') score += 1;
    if (state.home.life.tunes.length > 0 && kind === 'hum_tune') score += 1;

    // Deterministic tie-breaker using stored seed
    const tie = sampleUnit(seed, idx + prefs.recentRoutines.length * 7).value * 0.5;
    return { kind, score: score + tie, ...usePiece(kind, idx) };
  });

  scored.sort((a, b) => b.score - a.score || a.kind.localeCompare(b.kind));
  return scored;
}

export function recordPreferenceChoice(
  prefs: PreferenceState,
  kind: RoutineKind,
): PreferenceState {
  const nextCounts = { ...prefs.choiceCounts, [kind]: (prefs.choiceCounts[kind] ?? 0) + 1 };
  const count = nextCounts[kind] ?? 0;
  let pendingSuggestion = prefs.pendingSuggestion;
  if (
    count >= 3 &&
    !pendingSuggestion &&
    !prefs.usualPreferences.includes(kind) &&
    !prefs.dismissedSuggestions.includes(kind)
  ) {
    pendingSuggestion = kind;
  }
  const recentRoutines = [...prefs.recentRoutines.filter((r) => r !== kind), kind].slice(-3);
  return {
    ...prefs,
    choiceCounts: nextCounts,
    pendingSuggestion,
    recentRoutines,
  };
}

// --- F02: Tin Roof Orchestra ---

export type VesselKind = 'mug' | 'bucket' | 'saucer';
export type BeatSlot = VesselKind | null;

export interface TinRoofTune {
  id: string;
  label: string;
  /** First 4 player beats + 4 deterministic resident answer beats. */
  beats: [BeatSlot, BeatSlot, BeatSlot, BeatSlot, BeatSlot, BeatSlot, BeatSlot, BeatSlot];
  dryDayWateringCan: boolean;
  savedAt: number;
}

export const VESSEL_LABELS: Record<VesselKind, string> = {
  mug: 'Mug',
  bucket: 'Bucket',
  saucer: 'Saucer',
};

export const VESSEL_COLORS: Record<VesselKind, string> = {
  mug: '#4e7496',
  bucket: '#8c614c',
  saucer: '#d9b583',
};

export const PRESET_TUNE_BEATS: readonly [BeatSlot, BeatSlot, BeatSlot, BeatSlot] = [
  'mug',
  null,
  'bucket',
  'saucer',
];

/** Deterministically generates Robin's 4-beat reply to the player's 4-beat phrase. */
export function generateResidentAnswer(
  playerBeats: readonly [BeatSlot, BeatSlot, BeatSlot, BeatSlot],
  seed: number,
): [BeatSlot, BeatSlot, BeatSlot, BeatSlot] {
  const vessels: readonly VesselKind[] = ['mug', 'bucket', 'saucer'];
  const reply: [BeatSlot, BeatSlot, BeatSlot, BeatSlot] = [null, null, null, null];
  for (let i = 0; i < 4; i++) {
    const src = playerBeats[i];
    if (src === null) {
      // Gentle echoing rest unless all player beats are empty
      reply[i] = i === 3 && playerBeats.every((b) => b === null) ? 'saucer' : null;
      continue;
    }
    const u = sampleUnit(seed, 31 + i).value;
    if (i === 3) {
      // Softer ending resolve
      reply[i] = u < 0.5 ? 'saucer' : src;
    } else if (u < 0.45) {
      reply[i] = src;
    } else {
      const nextIdx = (vessels.indexOf(src) + 1) % vessels.length;
      reply[i] = vessels[nextIdx];
    }
  }
  return reply;
}

// --- F03: Windowsill Garden ---

export type PotSpecies = 'basil' | 'mint' | 'marigold' | 'lavender' | 'thyme' | 'cosmos';

export interface PotSpec {
  id: PotSpecies;
  label: string;
  kind: 'herb' | 'flower';
  wantsSun: boolean;
  wantsWater: boolean;
  color: string;
  petalColor: string;
}

export const POT_SPECS: Record<PotSpecies, PotSpec> = {
  basil: {
    id: 'basil',
    label: 'Basil',
    kind: 'herb',
    wantsSun: true,
    wantsWater: true,
    color: '#4f7d4a',
    petalColor: '#a8cf7a',
  },
  mint: {
    id: 'mint',
    label: 'Mint',
    kind: 'herb',
    wantsSun: false,
    wantsWater: true,
    color: '#3f7c6b',
    petalColor: '#8ad4b8',
  },
  thyme: {
    id: 'thyme',
    label: 'Thyme',
    kind: 'herb',
    wantsSun: true,
    wantsWater: false,
    color: '#6b7d54',
    petalColor: '#cbbad8',
  },
  marigold: {
    id: 'marigold',
    label: 'Marigold',
    kind: 'flower',
    wantsSun: true,
    wantsWater: false,
    color: '#5a7a42',
    petalColor: '#f29a3a',
  },
  lavender: {
    id: 'lavender',
    label: 'Lavender',
    kind: 'flower',
    wantsSun: true,
    wantsWater: false,
    color: '#6b7f78',
    petalColor: '#9b7ec2',
  },
  cosmos: {
    id: 'cosmos',
    label: 'Cosmos',
    kind: 'flower',
    wantsSun: false,
    wantsWater: true,
    color: '#4e7849',
    petalColor: '#e88b98',
  },
};

export const ALL_POT_SPECIES: readonly PotSpecies[] = [
  'basil',
  'mint',
  'thyme',
  'marigold',
  'lavender',
  'cosmos',
];

export interface SavedBloomDesign {
  id: string;
  label: string;
  colors: string[];
  species: PotSpecies[];
  harvestedAt: number;
}

export interface GardenBoxState {
  /** 6 pot slots: 0..2 top row (morning sun), 3..5 bottom row (shade). */
  pots: [PotSpecies, PotSpecies, PotSpecies, PotSpecies, PotSpecies, PotSpecies];
  /** Up to 3 water scoop indices (0..5). */
  waterSlots: number[];
  /** Harvested herbs available to flavor loaves in Bread Bench. */
  harvestedHerbs: string[];
  /** Saved bloom bouquets (also displayed in kitchen vase). */
  blooms: SavedBloomDesign[];
  /** Currently displayed bloom ID in the kitchen vase. */
  vaseBloomId: string | null;
}

export interface GardenEvaluation {
  herbs: string[];
  flowers: PotSpecies[];
  bloomColors: string[];
  matchedCount: number;
  summary: string;
}

/**
 * Evaluates a 2×3 windowsill box. Every arrangement yields useful herbs and flowers.
 * Never kills or punishes any plant regardless of absence duration.
 */
export function evaluateGardenBox(
  pots: readonly PotSpecies[],
  waterSlots: readonly number[],
): GardenEvaluation {
  const waterSet = new Set(waterSlots);
  const herbs: string[] = [];
  const flowers: PotSpecies[] = [];
  const bloomColors: string[] = [];
  let matchedCount = 0;

  for (let i = 0; i < pots.length; i++) {
    const species = pots[i];
    const spec = POT_SPECS[species];
    const isSunny = i < 3; // top row receives morning sun
    const isWatered = waterSet.has(i);
    const sunOk = spec.wantsSun ? isSunny : !isSunny;
    const waterOk = spec.wantsWater ? isWatered : !isWatered;
    if (sunOk && waterOk) matchedCount += 1;

    if (spec.kind === 'herb') {
      herbs.push(spec.label);
    } else {
      flowers.push(species);
      bloomColors.push(sunOk ? spec.petalColor : spec.color);
    }
  }

  if (bloomColors.length === 0) {
    bloomColors.push('#f29a3a', '#9b7ec2');
  }
  const uniqueHerbs = Array.from(new Set(herbs));
  const summary =
    matchedCount >= 4
      ? `Thriving bloom! ${uniqueHerbs.length} herb${uniqueHerbs.length === 1 ? '' : 's'} & ${flowers.length} bright flower${flowers.length === 1 ? '' : 's'}.`
      : `Ready to harvest: ${uniqueHerbs.length} herb${uniqueHerbs.length === 1 ? '' : 's'} & ${flowers.length} flower${flowers.length === 1 ? '' : 's'}.`;

  return {
    herbs: uniqueHerbs,
    flowers,
    bloomColors,
    matchedCount,
    summary,
  };
}

// --- F04: Optional Pet Companion ---

export type PetStatus = 'visitor' | 'stay' | 'visit_sometimes' | 'just_us';
export type PetSpecies = 'cat' | 'dog';
export type PetCoat = 'tabby' | 'calico' | 'tuxedo' | 'cream' | 'cinnamon' | 'spotted';
export type PetTemperament = 'sunbeam' | 'slipper_carrier' | 'curious' | 'sleepy';

export interface PetState {
  status: PetStatus;
  species: PetSpecies;
  name: string;
  coat: PetCoat;
  collarColor: string;
  temperament: PetTemperament;
  bond: number;
  favoriteSpot: 'window_chair' | 'rug' | 'hearth';
}

export const PET_COATS: readonly PetCoat[] = [
  'tabby',
  'calico',
  'tuxedo',
  'cream',
  'cinnamon',
  'spotted',
];

export const PET_TEMPERAMENTS: readonly PetTemperament[] = [
  'sunbeam',
  'slipper_carrier',
  'curious',
  'sleepy',
];

export const PET_COAT_HEX: Record<PetCoat, string> = {
  tabby: '#c76d35',
  calico: '#d99058',
  tuxedo: '#2b2530',
  cream: '#e8d4b4',
  cinnamon: '#9b5838',
  spotted: '#dfd5c6',
};

// --- F05: Extended Invitations & Glass Pear Porch Light ---

export type InvitationKind = 'marked_loaf' | 'fabric_swatch' | 'music_chime' | 'chair_spot';

export interface SavedFabricDesign {
  id: string;
  label: string;
  colorA: string;
  colorB: string;
  createdAt: number;
}

export interface PorchLightChapterState {
  displayedCreationsCount: number;
  unlocked: boolean;
  projectedMotifId: string | null;
}

export function countDisplayedCreations(state: PorchlightState): number {
  let count = 0;
  // Baked loaf displayed on table/extra plate
  if (state.home.latestLoaf || state.home.extraPlate) count += 1;
  // Placed Junk Drawer designs on wall/fridge/shirt
  count += state.home.drawer.placements.length;
  // Saved Tin Roof tunes
  if (state.home.life.tunes.length > 0) count += 1;
  // Displayed Windowsill Garden vase bloom
  if (state.home.life.garden.vaseBloomId) count += 1;
  // Saved fabric swatches
  if (state.home.life.fabrics.length > 0) count += 1;
  return count;
}

// --- Combined LifeState ---

export interface LifeState {
  currentRoutine: ActiveRoutine | null;
  preferences: PreferenceState;
  tunes: TinRoofTune[];
  garden: GardenBoxState;
  pet: PetState;
  fabrics: SavedFabricDesign[];
  porchLight: PorchLightChapterState;
  rainEnabled: boolean;
  wish: WishState;
  progression: ProgressionState;
  activeGoals: WishId[];
  readyGoals: WishId[];
}

export function createInitialLifeState(): LifeState {
  return {
    currentRoutine: null,
    preferences: {
      choiceCounts: {},
      pendingSuggestion: null,
      usualPreferences: [],
      dismissedSuggestions: [],
      recentRoutines: [],
      rememberedChairSpot: null,
    },
    tunes: [],
    garden: {
      pots: ['basil', 'marigold', 'lavender', 'mint', 'cosmos', 'thyme'],
      waterSlots: [0, 3, 4],
      harvestedHerbs: [],
      blooms: [],
      vaseBloomId: null,
    },
    pet: {
      status: 'visitor',
      species: 'cat',
      name: 'Marmalade',
      coat: 'tabby',
      collarColor: '#38615a',
      temperament: 'sunbeam',
      bond: 0,
      favoriteSpot: 'window_chair',
    },
    fabrics: [],
    porchLight: {
      displayedCreationsCount: 0,
      unlocked: false,
      projectedMotifId: null,
    },
    rainEnabled: false,
    wish: createInitialWish(),
    progression: createInitialProgression(),
    activeGoals: [...createInitialGoals()],
    readyGoals: [],
  };
}

export function cloneLifeState(life: LifeState): LifeState {
  return {
    currentRoutine: life.currentRoutine ? { ...life.currentRoutine } : null,
    preferences: {
      choiceCounts: { ...life.preferences.choiceCounts },
      pendingSuggestion: life.preferences.pendingSuggestion,
      usualPreferences: [...life.preferences.usualPreferences],
      dismissedSuggestions: [...life.preferences.dismissedSuggestions],
      recentRoutines: [...life.preferences.recentRoutines],
      rememberedChairSpot: life.preferences.rememberedChairSpot,
    },
    tunes: life.tunes.map((t) => ({
      ...t,
      beats: [...t.beats] as TinRoofTune['beats'],
    })),
    garden: {
      pots: [...life.garden.pots] as GardenBoxState['pots'],
      waterSlots: [...life.garden.waterSlots],
      harvestedHerbs: [...life.garden.harvestedHerbs],
      blooms: life.garden.blooms.map((b) => ({
        ...b,
        colors: [...b.colors],
        species: [...b.species],
      })),
      vaseBloomId: life.garden.vaseBloomId,
    },
    pet: { ...life.pet },
    fabrics: life.fabrics.map((f) => ({ ...f })),
    porchLight: { ...life.porchLight },
    rainEnabled: life.rainEnabled,
    wish: { ...life.wish },
    progression: cloneProgression(life.progression),
    activeGoals: [...life.activeGoals],
    readyGoals: [...life.readyGoals],
  };
}
