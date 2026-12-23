import { sampleInt, sampleUnit } from './rng';

export type FaceShape = 'oval' | 'round' | 'square' | 'heart' | 'long' | 'diamond' | 'pear' | 'oblong';
export type SkinUndertone = 'warm' | 'neutral' | 'cool' | 'olive';
export type EyeShape = 'almond' | 'round' | 'hooded' | 'upturned' | 'wide' | 'narrow' | 'downturned' | 'monolid' | 'deep_set' | 'sleepy';
export type BrowShape = 'soft_arch' | 'straight' | 'full' | 'high_arch' | 'angled' | 'feathered' | 'tapered' | 'rounded' | 'flat_full' | 'arched_tail';
export type NoseShape = 'button' | 'straight' | 'aquiline' | 'broad' | 'upturned' | 'roman' | 'petite' | 'rounded';
export type MouthShape = 'warm_smile' | 'full' | 'wide' | 'gentle' | 'smirk' | 'bow' | 'crooked' | 'pout';
export type FaceMarkKind = 'freckles' | 'mole' | 'blush' | 'scar' | 'birthmark' | 'vitiligo';

export interface FaceMark {
  id: string;
  kind: FaceMarkKind;
  rotation?: number; // degrees, clockwise
  x: number; // normalized -1..1 relative to face width
  y: number; // normalized -1..1 relative to face height
  scale: number; // 0.5..1.8
  side: 'left' | 'right' | 'both';
}

export type FrontHairStyle = 'side_bangs' | 'curtain' | 'curls' | 'swept' | 'parted' | 'none' | 'receding';
export type CrownHairStyle = 'high_bun' | 'coils' | 'parted_crown' | 'short_crop' | 'bare';
export type SideHairStyle = 'wisps' | 'braids' | 'waves' | 'tucked' | 'locs' | 'none' | 'twists';
export type BackHairStyle = 'bob' | 'long_braids' | 'coils_halo' | 'short_taper' | 'ponytail' | 'none';
export type FacialHairStyle = 'none' | 'stubble' | 'full_beard' | 'mustache' | 'goatee' | 'horseshoe' | 'sideburns' | 'chinstrap' | 'soul_patch' | 'van_dyke' | 'mutton_chops';
export type EyewearStyle = 'none' | 'round_wire' | 'cat_eye' | 'square_tortoise' | 'half_moon' | 'aviator' | 'oval' | 'browline' | 'hexagonal';
export type HearingAidSide = 'none' | 'left' | 'right' | 'both';
export type CoveringStyle = 'none' | 'ribbon' | 'sun_hat' | 'beanie' | 'headscarf';

export type TopStyle = 'shirt' | 'tunic' | 'overalls' | 'sweater' | 'boatneck' | 'polo' | 'henley' | 'hoodie' | 'wrap' | 'blouse';
export type BottomStyle = 'pleated_skirt' | 'work_trousers' | 'wide_pants' | 'tapered' | 'cargo' | 'culottes' | 'bell_bottoms' | 'flared_skirt';
export type OuterwearStyle = 'none' | 'cardigan' | 'apron' | 'layered_coat' | 'waistcoat' | 'raincoat' | 'shawl';
export type ShoeStyle = 'lace_boots' | 'loafers' | 'garden_clogs' | 'sneakers' | 'slippers' | 'rain_boots';
export type ChestPrintKind = 'none' | 'sun_emblem' | 'test_sun_text' | 'loaf_mark';
export type PocketPatchKind = 'none' | 'rising_sun' | 'sprig' | 'star';

export type PostureKind = 'relaxed' | 'upright' | 'leaning';
export type HabitKind = 'baker' | 'reader' | 'musician' | 'gardener';

export type CharacterPresetId =
  | 'robin'
  | 'tall_baker'
  | 'short_reader'
  | 'round_musician'
  | 'seated_gardener'
  | 'short_round'
  | 'slim_tall'
  | 'porch_friend'
  | 'orchard_keeper'
  | 'night_pianist'
  | 'field_reader'
  | 'pie_maker';

export type LockCategory = 'build' | 'face' | 'hair' | 'details' | 'wardrobe' | 'mannerism';

export const BUILD_TUNING = ['torsoLength', 'chest', 'waist', 'limbFullness', 'handSize', 'footSize'] as const;
export interface BuildRecipe extends Partial<Record<typeof BUILD_TUNING[number], number>> {
  height: number; // 0..1
  width: number; // 0..1
  belly: number; // 0..1
  limbLength: number; // 0..1
  headScale: number; // 0..1
  hipWidth: number; // 0..1
}

// Optional tuning fields preserve the contours of existing saves. Most use
// a neutral midpoint. Smile lines inherit age until independently adjusted.
export const FACE_TUNING = [
  'forehead', 'cheekFullness', 'chinLength', 'chinWidth', 'jawAngle',
  'earSize', 'earHeight', 'earProjection', 'smileLines',
  'eyeHeight', 'lid', 'irisSize', 'browArch',
  'noseBridge', 'noseTip', 'noseWidth', 'noseHeight', 'lipFullness', 'smile',
] as const;
export const HAIR_TUNING = ['hairline', 'part', 'density', 'length', 'volume', 'streak', 'roots', 'templeGray'] as const;
export const DETAIL_TUNING = ['beardLength', 'beardCoverage', 'frameWidth', 'bridgeFit'] as const;
export type FaceTuning = typeof FACE_TUNING[number];
export type HairTuning = typeof HAIR_TUNING[number] | typeof DETAIL_TUNING[number];
export interface FaceRecipe extends Partial<Record<FaceTuning, number>> {
  upperTeeth?: boolean;
  gapTooth?: boolean;
  shape: FaceShape;
  skinDepth: number; // 0 (very fair) .. 1 (deep rich)
  undertone: SkinUndertone;
  age: number; // 0 (young adult) .. 1 (older with smile lines & temples)
  eyeShape: EyeShape;
  eyeColor: string;
  eyeColorRight: string;
  eyeSize: number; // 0..1
  eyeSpacing: number; // 0..1
  eyeTiltL: number; // -1..1
  eyeTiltR: number; // -1..1
  browShape: BrowShape;
  browThickness: number; // 0..1
  browOffsetL: number; // -1..1
  browOffsetR: number; // -1..1
  noseShape: NoseShape;
  mouthShape: MouthShape;
  marks: FaceMark[];
}

export interface HairAndDetailsRecipe extends Partial<Record<HairTuning, number>> {
  beardColor?: string;
  earrings?: 'none' | 'stud' | 'hoop';
  clip?: 'none' | 'leaf' | 'star';
  frontStyle: FrontHairStyle;
  crownStyle: CrownHairStyle;
  sideStyle: SideHairStyle;
  backStyle: BackHairStyle;
  color: string;
  gray: number; // 0..1
  facialHair: FacialHairStyle;
  eyewear: EyewearStyle;
  eyewearColor: string;
  hearingAid: HearingAidSide;
  covering: CoveringStyle;
  coveringColor: string;
}

export const ONE_PIECES = ['none', 'sundress', 'wrap_dress', 'pinafore', 'jumpsuit', 'coveralls'] as const;
export const ACCESSORIES = ['none', 'bow_tie', 'bandana', 'scarf', 'pendant', 'brooch', 'belt', 'satchel', 'cuff', 'watch', 'bracelet'] as const;
export const FABRICS = ['plain', 'gingham', 'pinstripe', 'dots', 'herringbone', 'sprigs', 'diamonds'] as const;
export const OUTFIT_SLOTS = ['home', 'work', 'sleep', 'favorite'] as const;
export type OutfitSlot = typeof OUTFIT_SLOTS[number];
export interface WardrobeRecipe {
  onePiece?: typeof ONE_PIECES[number];
  accessory?: typeof ACCESSORIES[number];
  fabric?: typeof FABRICS[number];
  accentColor?: string;
  top: TopStyle;
  topColor: string;
  bottom: BottomStyle;
  bottomColor: string;
  outerwear: OuterwearStyle;
  outerwearColor: string;
  outerwearOpen: boolean;
  shoes: ShoeStyle;
  shoeColor: string;
  chestPrint: ChestPrintKind;
  pocketPatch: PocketPatchKind;
}

export const CADENCES = ['stroll', 'steady', 'brisk'] as const;
export const GREETINGS = ['wave', 'salute', 'open_arms'] as const;
export const LAUGHS = ['grin', 'chuckle', 'belly_laugh'] as const;
export interface MannerismRecipe {
  cadence?: typeof CADENCES[number];
  dominantHand?: 'left' | 'right';
  greeting?: typeof GREETINGS[number];
  laugh?: typeof LAUGHS[number];
  pronouns?: string;
  quirk?: string;
  posture: PostureKind;
  habit: HabitKind;
  favoriteColor: string;
  favoriteSnack: string;
}

export interface AppearanceRecipe {
  presetId: CharacterPresetId;
  build: BuildRecipe;
  face: FaceRecipe;
  hair: HairAndDetailsRecipe;
  wardrobe: WardrobeRecipe;
  outfits?: Partial<Record<OutfitSlot, WardrobeRecipe>>;
  automaticOutfits?: boolean;
  mannerism: MannerismRecipe;
  /** False keeps the original handcrafted A04 Robin kitchen study unchanged. */
  customized: boolean;
}

export interface SavedLook {
  id: string;
  label: string;
  appearance: AppearanceRecipe;
  savedAt: number;
}

export const FACE_SHAPES: readonly FaceShape[] = ['oval', 'round', 'square', 'heart', 'long', 'diamond', 'pear', 'oblong'];
export const SKIN_UNDERTONES: readonly SkinUndertone[] = ['warm', 'neutral', 'cool', 'olive'];
export const EYE_SHAPES: readonly EyeShape[] = ['almond', 'round', 'hooded', 'upturned', 'wide', 'narrow', 'downturned', 'monolid', 'deep_set', 'sleepy'];
export const BROW_SHAPES: readonly BrowShape[] = ['soft_arch', 'straight', 'full', 'high_arch', 'angled', 'feathered', 'tapered', 'rounded', 'flat_full', 'arched_tail'];
export const NOSE_SHAPES: readonly NoseShape[] = ['button', 'straight', 'aquiline', 'broad', 'upturned', 'roman', 'petite', 'rounded'];
export const MOUTH_SHAPES: readonly MouthShape[] = ['warm_smile', 'full', 'wide', 'gentle', 'smirk', 'bow', 'crooked', 'pout'];
export const FACE_MARK_KINDS: readonly FaceMarkKind[] = ['freckles', 'mole', 'blush', 'scar', 'birthmark', 'vitiligo'];

export const FRONT_HAIR_STYLES: readonly FrontHairStyle[] = ['side_bangs', 'curtain', 'curls', 'swept', 'parted', 'none', 'receding'];
export const CROWN_HAIR_STYLES: readonly CrownHairStyle[] = ['high_bun', 'coils', 'parted_crown', 'short_crop', 'bare'];
export const SIDE_HAIR_STYLES: readonly SideHairStyle[] = ['wisps', 'braids', 'waves', 'tucked', 'locs', 'none', 'twists'];
export const BACK_HAIR_STYLES: readonly BackHairStyle[] = ['bob', 'long_braids', 'coils_halo', 'short_taper', 'ponytail', 'none'];
export const FACIAL_HAIR_STYLES: readonly FacialHairStyle[] = ['none', 'stubble', 'full_beard', 'mustache', 'goatee', 'horseshoe', 'sideburns', 'chinstrap', 'soul_patch', 'van_dyke', 'mutton_chops'];
export const EYEWEAR_STYLES: readonly EyewearStyle[] = ['none', 'round_wire', 'cat_eye', 'square_tortoise', 'half_moon', 'aviator', 'oval', 'browline', 'hexagonal'];
export const HEARING_AID_SIDES: readonly HearingAidSide[] = ['none', 'left', 'right', 'both'];
export const COVERING_STYLES: readonly CoveringStyle[] = ['none', 'ribbon', 'sun_hat', 'beanie', 'headscarf'];

export const TOP_STYLES: readonly TopStyle[] = ['shirt', 'tunic', 'overalls', 'sweater', 'boatneck', 'polo', 'henley', 'hoodie', 'wrap', 'blouse'];
export const BOTTOM_STYLES: readonly BottomStyle[] = ['pleated_skirt', 'work_trousers', 'wide_pants', 'tapered', 'cargo', 'culottes', 'bell_bottoms', 'flared_skirt'];
export const OUTERWEAR_STYLES: readonly OuterwearStyle[] = ['none', 'cardigan', 'apron', 'layered_coat', 'waistcoat', 'raincoat', 'shawl'];
export const SHOE_STYLES: readonly ShoeStyle[] = ['lace_boots', 'loafers', 'garden_clogs', 'sneakers', 'slippers', 'rain_boots'];
export const CHEST_PRINT_KINDS: readonly ChestPrintKind[] = ['none', 'sun_emblem', 'test_sun_text', 'loaf_mark'];
export const POCKET_PATCH_KINDS: readonly PocketPatchKind[] = ['none', 'rising_sun', 'sprig', 'star'];

export const POSTURE_KINDS: readonly PostureKind[] = ['relaxed', 'upright', 'leaning'];
export const HABIT_KINDS: readonly HabitKind[] = ['baker', 'reader', 'musician', 'gardener'];
export const LOCK_CATEGORIES: readonly LockCategory[] = ['build', 'face', 'hair', 'details', 'wardrobe', 'mannerism'];

/** 24 skin swatches spanning fair to deep across warm, neutral, cool, and olive undertones. */
export const SKIN_SWATCHES: readonly { depth: number; undertone: SkinUndertone; hex: string; label: string }[] = [
  { depth: 0.06, undertone: 'warm', hex: '#fde6cf', label: 'Porcelain warm' },
  { depth: 0.08, undertone: 'cool', hex: '#f8dfd7', label: 'Porcelain rose' },
  { depth: 0.12, undertone: 'neutral', hex: '#f5d8be', label: 'Ivory neutral' },
  { depth: 0.15, undertone: 'olive', hex: '#edd3ae', label: 'Ivory olive' },
  { depth: 0.22, undertone: 'warm', hex: '#f2c89c', label: 'Peach warm' },
  { depth: 0.24, undertone: 'cool', hex: '#ecc0af', label: 'Fair rose' },
  { depth: 0.28, undertone: 'neutral', hex: '#e8bc96', label: 'Light neutral' },
  { depth: 0.30, undertone: 'olive', hex: '#dfc08d', label: 'Light olive' },
  { depth: 0.38, undertone: 'warm', hex: '#e2a874', label: 'Apricot' },
  { depth: 0.40, undertone: 'cool', hex: '#d89d86', label: 'Soft terra' },
  { depth: 0.44, undertone: 'neutral', hex: '#d39f78', label: 'Medium neutral' },
  { depth: 0.46, undertone: 'olive', hex: '#c8a16b', label: 'Warm olive' },
  { depth: 0.54, undertone: 'warm', hex: '#c48350', label: 'Honey bronze' },
  { depth: 0.56, undertone: 'cool', hex: '#b87a62', label: 'Rosewood tan' },
  { depth: 0.60, undertone: 'neutral', hex: '#b37d57', label: 'Almond neutral' },
  { depth: 0.62, undertone: 'olive', hex: '#a67f52', label: 'Deep olive' },
  { depth: 0.70, undertone: 'warm', hex: '#9c6239', label: 'Cinnamon' },
  { depth: 0.72, undertone: 'cool', hex: '#8f5946', label: 'Chestnut rose' },
  { depth: 0.76, undertone: 'neutral', hex: '#87573b', label: 'Walnut' },
  { depth: 0.78, undertone: 'olive', hex: '#7c5938', label: 'Umber olive' },
  { depth: 0.85, undertone: 'warm', hex: '#6e4228', label: 'Sienna deep' },
  { depth: 0.88, undertone: 'cool', hex: '#633a30', label: 'Plum cocoa' },
  { depth: 0.92, undertone: 'neutral', hex: '#543526', label: 'Espresso' },
  { depth: 0.96, undertone: 'warm', hex: '#43281b', label: 'Mahogany deep' },
];

export const HAIR_SWATCHES: readonly { hex: string; label: string }[] = [
  { hex: '#2a1c22', label: 'Ink black' },
  { hex: '#492925', label: 'Espresso' },
  { hex: '#6b3e2e', label: 'Chestnut' },
  { hex: '#96492d', label: 'Auburn' },
  { hex: '#c87c3c', label: 'Copper' },
  { hex: '#dfb46a', label: 'Wheat' },
  { hex: '#8c868e', label: 'Silver' },
  { hex: '#e5ddd2', label: 'Snow' },
];

export const EYE_SWATCHES: readonly string[] = [
  '#4a2a1d',
  '#2f191e',
  '#6a4a2c',
  '#38615a',
  '#4e6582',
  '#7c6852',
];

export const CLOTH_SWATCHES: readonly { hex: string; label: string }[] = [
  { hex: '#38615a', label: 'Mesquite' },
  { hex: '#975347', label: 'Brick' },
  { hex: '#ffc077', label: 'Honey' },
  { hex: '#fff1d1', label: 'Butter' },
  { hex: '#70638a', label: 'Violet' },
  { hex: '#54393b', label: 'Plum' },
  { hex: '#455a75', label: 'Denim' },
  { hex: '#6f744f', label: 'Sage' },
  { hex: '#c48358', label: 'Ochre' },
  { hex: '#392c36', label: 'Charcoal' },
];

export interface CharacterPresetDef {
  id: CharacterPresetId;
  label: string;
  note: string;
  appearance: AppearanceRecipe;
}

export const CHARACTER_PRESETS: readonly CharacterPresetDef[] = [
  {
    id: 'robin',
    label: 'Robin',
    note: 'Warm baker with a messy bun, freckles and a red ribbon.',
    appearance: {
      presetId: 'robin',
      build: { height: 0.5, width: 0.45, belly: 0.25, limbLength: 0.5, headScale: 0.52, hipWidth: 0.5 },
      face: {
        shape: 'oval',
        skinDepth: 0.34,
        undertone: 'warm',
        age: 0.12,
        eyeShape: 'almond',
        eyeColor: '#4a2a1d',
        eyeColorRight: '#4a2a1d',
        eyeSize: 0.56,
        eyeSpacing: 0.5,
        eyeTiltL: 0.05,
        eyeTiltR: 0.05,
        browShape: 'soft_arch',
        browThickness: 0.58,
        browOffsetL: 0,
        browOffsetR: 0,
        noseShape: 'button',
        mouthShape: 'warm_smile',
        marks: [{ id: 'robin-freckles', kind: 'freckles', x: 0, y: 0.18, scale: 1.0, side: 'both' }],
      },
      hair: {
        frontStyle: 'side_bangs',
        crownStyle: 'high_bun',
        sideStyle: 'wisps',
        backStyle: 'bob',
        color: '#492925',
        gray: 0,
        facialHair: 'none',
        eyewear: 'none',
        eyewearColor: '#392c36',
        hearingAid: 'none',
        covering: 'ribbon',
        coveringColor: '#cc4f39',
      },
      wardrobe: {
        top: 'shirt',
        topColor: '#fff1d1',
        bottom: 'pleated_skirt',
        bottomColor: '#54393b',
        outerwear: 'cardigan',
        outerwearColor: '#38615a',
        outerwearOpen: true,
        shoes: 'lace_boots',
        shoeColor: '#7d3e28',
        chestPrint: 'none',
        pocketPatch: 'rising_sun',
      },
      mannerism: {
        posture: 'relaxed',
        habit: 'baker',
        favoriteColor: '#ffc077',
        favoriteSnack: 'warm heel slice',
      },
      customized: false,
    },
  },
  {
    id: 'tall_baker',
    label: 'Tall baker',
    note: 'Tall broad shoulders in denim overalls with wheat hair.',
    appearance: {
      presetId: 'tall_baker',
      build: { height: 0.96, width: 0.92, belly: 0.58, limbLength: 0.88, headScale: 0.42, hipWidth: 0.72 },
      face: {
        shape: 'square',
        skinDepth: 0.24,
        undertone: 'cool',
        age: 0.35,
        eyeShape: 'hooded',
        eyeColor: '#4e6582',
        eyeColorRight: '#4e6582',
        eyeSize: 0.46,
        eyeSpacing: 0.52,
        eyeTiltL: -0.05,
        eyeTiltR: -0.05,
        browShape: 'straight',
        browThickness: 0.72,
        browOffsetL: 0,
        browOffsetR: 0.08,
        noseShape: 'broad',
        mouthShape: 'wide',
        marks: [{ id: 'baker-blush', kind: 'blush', x: 0, y: 0.2, scale: 1.1, side: 'both' }],
      },
      hair: {
        frontStyle: 'swept',
        crownStyle: 'short_crop',
        sideStyle: 'tucked',
        backStyle: 'short_taper',
        color: '#c87c3c',
        gray: 0.12,
        facialHair: 'mustache',
        eyewear: 'none',
        eyewearColor: '#392c36',
        hearingAid: 'none',
        covering: 'none',
        coveringColor: '#fff1d1',
      },
      wardrobe: {
        top: 'overalls',
        topColor: '#455a75',
        bottom: 'work_trousers',
        bottomColor: '#455a75',
        outerwear: 'apron',
        outerwearColor: '#fff1d1',
        outerwearOpen: true,
        shoes: 'lace_boots',
        shoeColor: '#543526',
        chestPrint: 'sun_emblem',
        pocketPatch: 'rising_sun',
      },
      mannerism: {
        posture: 'upright',
        habit: 'baker',
        favoriteColor: '#455a75',
        favoriteSnack: 'rye toast',
      },
      customized: true,
    },
  },
  {
    id: 'short_reader',
    label: 'Silver reader',
    note: 'Short older reader with silver coils, glasses, and left hearing aid.',
    appearance: {
      presetId: 'short_reader',
      build: { height: 0.16, width: 0.42, belly: 0.36, limbLength: 0.22, headScale: 0.64, hipWidth: 0.56 },
      face: {
        shape: 'heart',
        skinDepth: 0.66,
        undertone: 'warm',
        age: 0.85,
        eyeShape: 'round',
        eyeColor: '#2f191e',
        eyeColorRight: '#2f191e',
        eyeSize: 0.58,
        eyeSpacing: 0.48,
        eyeTiltL: 0.1,
        eyeTiltR: 0.1,
        browShape: 'high_arch',
        browThickness: 0.45,
        browOffsetL: 0.05,
        browOffsetR: -0.05,
        noseShape: 'straight',
        mouthShape: 'gentle',
        marks: [{ id: 'reader-mole', kind: 'mole', x: -0.36, y: 0.35, scale: 0.9, side: 'left' }],
      },
      hair: {
        frontStyle: 'curls',
        crownStyle: 'coils',
        sideStyle: 'waves',
        backStyle: 'coils_halo',
        color: '#8c868e',
        gray: 0.9,
        facialHair: 'none',
        eyewear: 'round_wire',
        eyewearColor: '#c48358',
        hearingAid: 'left',
        covering: 'none',
        coveringColor: '#70638a',
      },
      wardrobe: {
        top: 'sweater',
        topColor: '#70638a',
        bottom: 'pleated_skirt',
        bottomColor: '#392c36',
        outerwear: 'cardigan',
        outerwearColor: '#975347',
        outerwearOpen: true,
        shoes: 'loafers',
        shoeColor: '#543526',
        chestPrint: 'test_sun_text',
        pocketPatch: 'star',
      },
      mannerism: {
        posture: 'leaning',
        habit: 'reader',
        favoriteColor: '#70638a',
        favoriteSnack: 'fig biscuit',
      },
      customized: true,
    },
  },
  {
    id: 'round_musician',
    label: 'Braided musician',
    note: 'Round-cheeked musician with full beard and long braids.',
    appearance: {
      presetId: 'round_musician',
      build: { height: 0.56, width: 0.78, belly: 0.82, limbLength: 0.48, headScale: 0.55, hipWidth: 0.78 },
      face: {
        shape: 'round',
        skinDepth: 0.54,
        undertone: 'olive',
        age: 0.42,
        eyeShape: 'upturned',
        eyeColor: '#6a4a2c',
        eyeColorRight: '#6a4a2c',
        eyeSize: 0.52,
        eyeSpacing: 0.55,
        eyeTiltL: 0.12,
        eyeTiltR: 0.12,
        browShape: 'full',
        browThickness: 0.76,
        browOffsetL: 0,
        browOffsetR: 0,
        noseShape: 'aquiline',
        mouthShape: 'full',
        marks: [{ id: 'mus-scar', kind: 'scar', x: 0.4, y: -0.05, scale: 0.9, side: 'right' }],
      },
      hair: {
        frontStyle: 'parted',
        crownStyle: 'parted_crown',
        sideStyle: 'braids',
        backStyle: 'long_braids',
        color: '#2a1c22',
        gray: 0.08,
        facialHair: 'full_beard',
        eyewear: 'square_tortoise',
        eyewearColor: '#6b3e2e',
        hearingAid: 'none',
        covering: 'beanie',
        coveringColor: '#c48358',
      },
      wardrobe: {
        top: 'tunic',
        topColor: '#ffc077',
        bottom: 'wide_pants',
        bottomColor: '#392c36',
        outerwear: 'none',
        outerwearColor: '#38615a',
        outerwearOpen: true,
        shoes: 'loafers',
        shoeColor: '#7d3e28',
        chestPrint: 'loaf_mark',
        pocketPatch: 'sprig',
      },
      mannerism: {
        posture: 'relaxed',
        habit: 'musician',
        favoriteColor: '#c48358',
        favoriteSnack: 'honey apple',
      },
      customized: true,
    },
  },
  {
    id: 'seated_gardener',
    label: 'Gardener',
    note: 'Gardener in a layered coat with sun hat and locs.',
    appearance: {
      presetId: 'seated_gardener',
      build: { height: 0.44, width: 0.56, belly: 0.4, limbLength: 0.52, headScale: 0.54, hipWidth: 0.62 },
      face: {
        shape: 'diamond',
        skinDepth: 0.84,
        undertone: 'warm',
        age: 0.28,
        eyeShape: 'wide',
        eyeColor: '#2f191e',
        eyeColorRight: '#2f191e',
        eyeSize: 0.62,
        eyeSpacing: 0.5,
        eyeTiltL: 0,
        eyeTiltR: 0,
        browShape: 'angled',
        browThickness: 0.6,
        browOffsetL: 0.04,
        browOffsetR: 0.04,
        noseShape: 'upturned',
        mouthShape: 'warm_smile',
        marks: [{ id: 'gard-vit', kind: 'vitiligo', x: -0.26, y: 0.22, scale: 1.0, side: 'left' }],
      },
      hair: {
        frontStyle: 'curtain',
        crownStyle: 'coils',
        sideStyle: 'locs',
        backStyle: 'ponytail',
        color: '#2a1c22',
        gray: 0.04,
        facialHair: 'none',
        eyewear: 'cat_eye',
        eyewearColor: '#975347',
        hearingAid: 'right',
        covering: 'sun_hat',
        coveringColor: '#e8c484',
      },
      wardrobe: {
        top: 'shirt',
        topColor: '#fff1d1',
        bottom: 'work_trousers',
        bottomColor: '#6f744f',
        outerwear: 'layered_coat',
        outerwearColor: '#38615a',
        outerwearOpen: true,
        shoes: 'garden_clogs',
        shoeColor: '#6f744f',
        chestPrint: 'sun_emblem',
        pocketPatch: 'sprig',
      },
      mannerism: {
        posture: 'upright',
        habit: 'gardener',
        favoriteColor: '#6f744f',
        favoriteSnack: 'mint tea',
      },
      customized: true,
    },
  },
  {
    id: 'short_round',
    label: 'Biscuit baker',
    note: 'Compact rosy build with button nose and cardigan.',
    appearance: {
      presetId: 'short_round',
      build: { height: 0.08, width: 0.84, belly: 0.9, limbLength: 0.14, headScale: 0.68, hipWidth: 0.88 },
      face: {
        shape: 'round',
        skinDepth: 0.14,
        undertone: 'cool',
        age: 0.22,
        eyeShape: 'round',
        eyeColor: '#38615a',
        eyeColorRight: '#38615a',
        eyeSize: 0.64,
        eyeSpacing: 0.52,
        eyeTiltL: 0.04,
        eyeTiltR: 0.04,
        browShape: 'soft_arch',
        browThickness: 0.5,
        browOffsetL: 0,
        browOffsetR: 0,
        noseShape: 'button',
        mouthShape: 'smirk',
        marks: [{ id: 'sr-blush', kind: 'blush', x: 0, y: 0.2, scale: 1.25, side: 'both' }],
      },
      hair: {
        frontStyle: 'curtain',
        crownStyle: 'parted_crown',
        sideStyle: 'waves',
        backStyle: 'bob',
        color: '#96492d',
        gray: 0,
        facialHair: 'none',
        eyewear: 'half_moon',
        eyewearColor: '#392c36',
        hearingAid: 'none',
        covering: 'headscarf',
        coveringColor: '#70638a',
      },
      wardrobe: {
        top: 'sweater',
        topColor: '#975347',
        bottom: 'wide_pants',
        bottomColor: '#54393b',
        outerwear: 'cardigan',
        outerwearColor: '#c48358',
        outerwearOpen: true,
        shoes: 'garden_clogs',
        shoeColor: '#7d3e28',
        chestPrint: 'sun_emblem',
        pocketPatch: 'star',
      },
      mannerism: {
        posture: 'relaxed',
        habit: 'baker',
        favoriteColor: '#975347',
        favoriteSnack: 'butter biscuit',
      },
      customized: true,
    },
  },
  {
    id: 'slim_tall',
    label: 'Bookbinder',
    note: 'Tall slender silhouette with long limbs and swept hair.',
    appearance: {
      presetId: 'slim_tall',
      build: { height: 0.98, width: 0.14, belly: 0.06, limbLength: 0.96, headScale: 0.4, hipWidth: 0.22 },
      face: {
        shape: 'long',
        skinDepth: 0.46,
        undertone: 'neutral',
        age: 0.3,
        eyeShape: 'narrow',
        eyeColor: '#7c6852',
        eyeColorRight: '#4e6582',
        eyeSize: 0.48,
        eyeSpacing: 0.46,
        eyeTiltL: -0.06,
        eyeTiltR: 0.06,
        browShape: 'straight',
        browThickness: 0.48,
        browOffsetL: 0,
        browOffsetR: 0,
        noseShape: 'aquiline',
        mouthShape: 'gentle',
        marks: [{ id: 'st-birth', kind: 'birthmark', x: 0.32, y: 0.08, scale: 0.9, side: 'right' }],
      },
      hair: {
        frontStyle: 'swept',
        crownStyle: 'short_crop',
        sideStyle: 'none',
        backStyle: 'short_taper',
        color: '#2a1c22',
        gray: 0.2,
        facialHair: 'stubble',
        eyewear: 'round_wire',
        eyewearColor: '#392c36',
        hearingAid: 'both',
        covering: 'none',
        coveringColor: '#38615a',
      },
      wardrobe: {
        top: 'tunic',
        topColor: '#38615a',
        bottom: 'work_trousers',
        bottomColor: '#392c36',
        outerwear: 'layered_coat',
        outerwearColor: '#70638a',
        outerwearOpen: true,
        shoes: 'loafers',
        shoeColor: '#392c36',
        chestPrint: 'test_sun_text',
        pocketPatch: 'none',
      },
      mannerism: {
        posture: 'upright',
        habit: 'reader',
        favoriteColor: '#38615a',
        favoriteSnack: 'oat cracker',
      },
      customized: true,
    },
  },
  {
    id: 'porch_friend',
    label: 'Porch friend',
    note: 'Easygoing neighbor in a sage shirt with a close crop and goatee.',
    appearance: {
      presetId: 'porch_friend',
      build: { height: 0.62, width: 0.54, belly: 0.3, limbLength: 0.6, headScale: 0.5, hipWidth: 0.52 },
      face: {
        shape: 'oval',
        skinDepth: 0.72,
        undertone: 'cool',
        age: 0.55,
        eyeShape: 'almond',
        eyeColor: '#4a2a1d',
        eyeColorRight: '#4a2a1d',
        eyeSize: 0.52,
        eyeSpacing: 0.5,
        eyeTiltL: 0.04,
        eyeTiltR: 0.04,
        browShape: 'full',
        browThickness: 0.65,
        browOffsetL: 0,
        browOffsetR: 0,
        noseShape: 'broad',
        mouthShape: 'wide',
        marks: [],
      },
      hair: {
        frontStyle: 'none',
        crownStyle: 'short_crop',
        sideStyle: 'tucked',
        backStyle: 'short_taper',
        color: '#2a1c22',
        gray: 0.35,
        facialHair: 'goatee',
        eyewear: 'none',
        eyewearColor: '#392c36',
        hearingAid: 'none',
        covering: 'none',
        coveringColor: '#ffc077',
      },
      wardrobe: {
        top: 'shirt',
        topColor: '#6f744f',
        bottom: 'work_trousers',
        bottomColor: '#54393b',
        outerwear: 'none',
        outerwearColor: '#975347',
        outerwearOpen: true,
        shoes: 'lace_boots',
        shoeColor: '#543526',
        chestPrint: 'loaf_mark',
        pocketPatch: 'rising_sun',
      },
      mannerism: {
        posture: 'relaxed',
        habit: 'musician',
        favoriteColor: '#ffc077',
        favoriteSnack: 'peach slice',
      },
      customized: true,
    },
  },
  {
    id: 'orchard_keeper',
    label: 'Orchard keeper',
    note: 'A silver mustache, half moon glasses and a pair of well worn overalls.',
    appearance: {
      presetId: 'orchard_keeper',
      build: { height: 0.39, width: 0.87, belly: 0.72, limbLength: 0.44, headScale: 0.48, hipWidth: 0.63 },
      face: {
        shape: 'square', skinDepth: 0.62, undertone: 'olive', age: 0.91,
        eyeShape: 'hooded', eyeColor: '#38615a', eyeColorRight: '#38615a',
        eyeSize: 0.44, eyeSpacing: 0.7, eyeTiltL: -0.1, eyeTiltR: -0.1,
        browShape: 'full', browThickness: 0.86, browOffsetL: 0.18, browOffsetR: 0,
        noseShape: 'aquiline', mouthShape: 'gentle',
        marks: [{ id: 'orchard-mole', kind: 'mole', x: 0.52, y: 0.36, scale: 0.85, side: 'left' }],
      },
      hair: {
        frontStyle: 'none', crownStyle: 'bare', sideStyle: 'none', backStyle: 'none',
        color: '#e5ddd2', gray: 0.72, facialHair: 'mustache',
        eyewear: 'half_moon', eyewearColor: '#54393b', hearingAid: 'both',
        covering: 'none', coveringColor: '#6f744f',
      },
      wardrobe: {
        top: 'overalls', topColor: '#455a75', bottom: 'work_trousers', bottomColor: '#455a75',
        outerwear: 'none', outerwearColor: '#38615a', outerwearOpen: true,
        shoes: 'garden_clogs', shoeColor: '#99542e', chestPrint: 'none', pocketPatch: 'sprig',
      },
      mannerism: { posture: 'leaning', habit: 'gardener', favoriteColor: '#6f744f', favoriteSnack: 'sliced pear' },
      customized: true,
    },
  },
  {
    id: 'night_pianist',
    label: 'Night pianist',
    note: 'A halo of dark coils, a raised brow and a little sun on plum.',
    appearance: {
      presetId: 'night_pianist',
      build: { height: 0.81, width: 0.37, belly: 0.2, limbLength: 0.83, headScale: 0.51, hipWidth: 0.73 },
      face: {
        shape: 'heart', skinDepth: 0.92, undertone: 'neutral', age: 0.26,
        eyeShape: 'upturned', eyeColor: '#6a4a2c', eyeColorRight: '#6a4a2c',
        eyeSize: 0.72, eyeSpacing: 0.46, eyeTiltL: 0.12, eyeTiltR: 0.12,
        browShape: 'high_arch', browThickness: 0.66, browOffsetL: 0, browOffsetR: 0.36,
        noseShape: 'broad', mouthShape: 'full',
        marks: [{ id: 'piano-patch', kind: 'vitiligo', x: 0.5, y: 0.15, scale: 0.86, side: 'right' }],
      },
      hair: {
        frontStyle: 'curls', crownStyle: 'coils', sideStyle: 'none', backStyle: 'coils_halo',
        color: '#2a1c22', gray: 0.04, facialHair: 'none',
        eyewear: 'none', eyewearColor: '#ffc077', hearingAid: 'right',
        covering: 'none', coveringColor: '#975347',
      },
      wardrobe: {
        top: 'sweater', topColor: '#54393b', bottom: 'wide_pants', bottomColor: '#70638a',
        outerwear: 'none', outerwearColor: '#38615a', outerwearOpen: true,
        shoes: 'loafers', shoeColor: '#392c36', chestPrint: 'sun_emblem', pocketPatch: 'none',
      },
      mannerism: { posture: 'upright', habit: 'musician', favoriteColor: '#70638a', favoriteSnack: 'dark chocolate' },
      customized: true,
    },
  },
  {
    id: 'field_reader',
    label: 'Field reader',
    note: 'Long auburn braids, a sweep of freckles and pointed green glasses.',
    appearance: {
      presetId: 'field_reader',
      build: { height: 0.35, width: 0.25, belly: 0.18, limbLength: 0.36, headScale: 0.68, hipWidth: 0.39 },
      face: {
        shape: 'diamond', skinDepth: 0.15, undertone: 'olive', age: 0.38,
        eyeShape: 'round', eyeColor: '#4e6582', eyeColorRight: '#38615a',
        eyeSize: 0.66, eyeSpacing: 0.61, eyeTiltL: 0.08, eyeTiltR: 0.08,
        browShape: 'straight', browThickness: 0.44, browOffsetL: 0.16, browOffsetR: 0.16,
        noseShape: 'upturned', mouthShape: 'smirk',
        marks: [{ id: 'field-freckles', kind: 'freckles', x: 0, y: 0.22, scale: 1.2, side: 'both' }],
      },
      hair: {
        frontStyle: 'parted', crownStyle: 'parted_crown', sideStyle: 'braids', backStyle: 'long_braids',
        color: '#96492d', gray: 0.08, facialHair: 'none',
        eyewear: 'cat_eye', eyewearColor: '#38615a', hearingAid: 'none',
        covering: 'none', coveringColor: '#ffc077',
      },
      wardrobe: {
        top: 'tunic', topColor: '#ffc077', bottom: 'pleated_skirt', bottomColor: '#38615a',
        outerwear: 'cardigan', outerwearColor: '#975347', outerwearOpen: true,
        shoes: 'lace_boots', shoeColor: '#54393b', chestPrint: 'none', pocketPatch: 'star',
      },
      mannerism: { posture: 'relaxed', habit: 'reader', favoriteColor: '#38615a', favoriteSnack: 'spiced pecans' },
      customized: true,
    },
  },
  {
    id: 'pie_maker',
    label: 'Pie maker',
    note: 'A cream headscarf and a flour dusted apron over a brick shirt.',
    appearance: {
      presetId: 'pie_maker',
      build: { height: 0.69, width: 0.68, belly: 0.49, limbLength: 0.54, headScale: 0.56, hipWidth: 0.84 },
      face: {
        shape: 'long', skinDepth: 0.4, undertone: 'cool', age: 0.63,
        eyeShape: 'narrow', eyeColor: '#2f191e', eyeColorRight: '#2f191e',
        eyeSize: 0.64, eyeSpacing: 0.55, eyeTiltL: 0.1, eyeTiltR: -0.04,
        browShape: 'angled', browThickness: 0.62, browOffsetL: 0.03, browOffsetR: -0.04,
        noseShape: 'straight', mouthShape: 'wide',
        marks: [{ id: 'pie-blush', kind: 'blush', x: 0.33, y: 0.26, scale: 1.08, side: 'both' }],
      },
      hair: {
        frontStyle: 'swept', crownStyle: 'parted_crown', sideStyle: 'waves', backStyle: 'ponytail',
        color: '#492925', gray: 0.45, facialHair: 'none',
        eyewear: 'none', eyewearColor: '#54393b', hearingAid: 'none',
        covering: 'headscarf', coveringColor: '#fff1d1',
      },
      wardrobe: {
        top: 'shirt', topColor: '#975347', bottom: 'wide_pants', bottomColor: '#54393b',
        outerwear: 'apron', outerwearColor: '#edd3ae', outerwearOpen: true,
        shoes: 'loafers', shoeColor: '#975347', chestPrint: 'loaf_mark', pocketPatch: 'sprig',
      },
      mannerism: { posture: 'upright', habit: 'baker', favoriteColor: '#975347', favoriteSnack: 'blackberry hand pie' },
      customized: true,
    },
  },
];

export const PRESET_BY_ID: Record<CharacterPresetId, CharacterPresetDef> = Object.fromEntries(
  CHARACTER_PRESETS.map((p) => [p.id, p]),
) as Record<CharacterPresetId, CharacterPresetDef>;

export function cloneAppearance(a: AppearanceRecipe): AppearanceRecipe {
  return {
    presetId: a.presetId,
    build: { ...a.build },
    face: {
      ...a.face,
      marks: a.face.marks.map((m) => ({ ...m })),
    },
    hair: { ...a.hair },
    wardrobe: { ...a.wardrobe },
    ...(a.outfits && { outfits: Object.fromEntries(OUTFIT_SLOTS.filter(k => a.outfits?.[k]).map(k => [k, { ...a.outfits![k] }])) }),
    ...(a.automaticOutfits !== undefined && { automaticOutfits: a.automaticOutfits }),
    mannerism: { ...a.mannerism },
    customized: a.customized,
  };
}

function clamp01(v: number, fallback = 0.5): number {
  if (!Number.isFinite(v)) return fallback;
  return Math.max(0, Math.min(1, v));
}

function clampRange(v: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

export function clampAppearance(a: AppearanceRecipe): AppearanceRecipe {
  const c = cloneAppearance(a);
  c.build = {
    ...c.build,
    height: clamp01(c.build.height, 0.5),
    width: clamp01(c.build.width, 0.5),
    belly: clamp01(c.build.belly, 0.25),
    limbLength: clamp01(c.build.limbLength, 0.5),
    headScale: clamp01(c.build.headScale, 0.5),
    hipWidth: clamp01(c.build.hipWidth, 0.5),
  };
  for (const key of BUILD_TUNING) {
    if (c.build[key] !== undefined) c.build[key] = clamp01(c.build[key]);
  }
  if (c.mannerism.pronouns !== undefined) c.mannerism.pronouns = c.mannerism.pronouns.slice(0, 32);
  if (c.mannerism.quirk !== undefined) c.mannerism.quirk = c.mannerism.quirk.slice(0, 48);
  for (const key of FACE_TUNING) {
    if (c.face[key] !== undefined) c.face[key] = clamp01(c.face[key], 0.5);
  }
  for (const key of [...HAIR_TUNING, ...DETAIL_TUNING]) {
    if (c.hair[key] !== undefined) c.hair[key] = clamp01(c.hair[key], 0.5);
  }
  c.face.skinDepth = clamp01(c.face.skinDepth, 0.34);
  c.face.age = clamp01(c.face.age, 0.12);
  c.face.eyeSize = clamp01(c.face.eyeSize, 0.55);
  c.face.eyeSpacing = clamp01(c.face.eyeSpacing, 0.5);
  c.face.eyeTiltL = clampRange(c.face.eyeTiltL, -1, 1, 0);
  c.face.eyeTiltR = clampRange(c.face.eyeTiltR, -1, 1, 0);
  c.face.browThickness = clamp01(c.face.browThickness, 0.55);
  c.face.browOffsetL = clampRange(c.face.browOffsetL, -1, 1, 0);
  c.face.browOffsetR = clampRange(c.face.browOffsetR, -1, 1, 0);
  c.face.marks = c.face.marks.slice(0, 8).map((m) => ({
    ...m,
    x: clampRange(m.x, -1, 1, 0),
    y: clampRange(m.y, -1, 1, 0),
    scale: clampRange(m.scale, 0.5, 1.8, 1),
    ...(m.rotation === undefined ? {} : { rotation: clampRange(m.rotation, -180, 180, 0) }),
  }));
  c.hair.gray = clamp01(c.hair.gray, 0);
  c.mannerism.favoriteSnack = c.mannerism.favoriteSnack.slice(0, 32);
  return c;
}

export function createDefaultAppearance(
  cardiganColor: 'mesquite' | 'brick' = 'mesquite',
  presetId: CharacterPresetId = 'robin',
): AppearanceRecipe {
  const base = cloneAppearance(PRESET_BY_ID[presetId].appearance);
  if (presetId === 'robin') base.wardrobe.outerwearColor = cardiganColor === 'brick' ? '#975347' : '#38615a';
  return base;
}

/** Switches to a preset while preserving every locked category from `current`. */
export function applyPresetWithLocks(
  current: AppearanceRecipe,
  presetId: CharacterPresetId,
  locks: ReadonlySet<LockCategory> | readonly LockCategory[],
): AppearanceRecipe {
  const lockSet = locks instanceof Set ? locks : new Set(locks);
  const target = cloneAppearance(PRESET_BY_ID[presetId].appearance);
  const next: AppearanceRecipe = {
    presetId,
    build: lockSet.has('build') ? { ...current.build } : target.build,
    face: lockSet.has('face') ? cloneAppearance(current).face : target.face,
    hair: lockSet.has('hair')
      ? {
          ...target.hair,
          frontStyle: current.hair.frontStyle,
          crownStyle: current.hair.crownStyle,
          sideStyle: current.hair.sideStyle,
          backStyle: current.hair.backStyle,
          color: current.hair.color,
          gray: current.hair.gray,
        }
      : { ...target.hair },
    outfits: current.outfits,
    automaticOutfits: current.automaticOutfits,
    wardrobe: lockSet.has('wardrobe') ? { ...current.wardrobe } : target.wardrobe,
    mannerism: lockSet.has('mannerism') ? { ...current.mannerism } : {
      ...target.mannerism, pronouns: current.mannerism.pronouns, quirk: current.mannerism.quirk,
    },
    customized: true,
  };
  if (lockSet.has('hair')) {
    for (const key of HAIR_TUNING) {
      if (current.hair[key] === undefined) delete next.hair[key];
      else next.hair[key] = current.hair[key];
    }
  }
  if (lockSet.has('details')) {
    for (const key of DETAIL_TUNING) {
      if (current.hair[key] === undefined) delete next.hair[key];
      else next.hair[key] = current.hair[key];
    }
    next.hair.beardColor = current.hair.beardColor;
    next.hair.clip = current.hair.clip;
    next.hair.earrings = current.hair.earrings;
    next.hair.facialHair = current.hair.facialHair;
    next.hair.eyewear = current.hair.eyewear;
    next.hair.eyewearColor = current.hair.eyewearColor;
    next.hair.hearingAid = current.hair.hearingAid;
    next.hair.covering = current.hair.covering;
    next.hair.coveringColor = current.hair.coveringColor;
  }
  return clampAppearance(next);
}

/** Deterministic lock-respecting shuffle using the project's seeded RNG. */
export function shuffleAppearance(
  current: AppearanceRecipe,
  locks: ReadonlySet<LockCategory> | readonly LockCategory[],
  seed: number,
  startCall = 0,
): { appearance: AppearanceRecipe; nextCalls: number } {
  const lockSet = locks instanceof Set ? locks : new Set(locks);
  let calls = startCall;
  const pick = <T,>(arr: readonly T[]): T => {
    const res = sampleInt(seed, calls, 0, arr.length - 1);
    calls = res.nextCalls;
    return arr[res.value];
  };
  const unit = (): number => {
    const res = sampleUnit(seed, calls);
    calls = res.nextCalls;
    return Math.round(res.value * 100) / 100;
  };

  const next = cloneAppearance(current);
  next.customized = true;

  if (!lockSet.has('build')) {
    next.build = {
      height: unit(),
      width: unit(),
      belly: unit(),
      limbLength: unit(),
      headScale: Math.round((0.3 + unit() * 0.45) * 100) / 100,
      hipWidth: unit(),
    };
  }
  if (!lockSet.has('face')) {
    const swatch = pick(SKIN_SWATCHES);
    const eyeCol = pick(EYE_SWATCHES);
    next.face = {
      ...next.face,
      shape: pick(FACE_SHAPES),
      skinDepth: swatch.depth,
      undertone: swatch.undertone,
      age: unit(),
      eyeShape: pick(EYE_SHAPES),
      eyeColor: eyeCol,
      eyeColorRight: eyeCol,
      eyeSize: Math.round((0.35 + unit() * 0.45) * 100) / 100,
      eyeSpacing: Math.round((0.3 + unit() * 0.45) * 100) / 100,
      browShape: pick(BROW_SHAPES),
      browThickness: Math.round((0.3 + unit() * 0.55) * 100) / 100,
      noseShape: pick(NOSE_SHAPES),
      mouthShape: pick(MOUTH_SHAPES),
    };
  }
  if (!lockSet.has('hair')) {
    next.hair.frontStyle = pick(FRONT_HAIR_STYLES);
    next.hair.crownStyle = pick(CROWN_HAIR_STYLES);
    next.hair.sideStyle = pick(SIDE_HAIR_STYLES);
    next.hair.backStyle = pick(BACK_HAIR_STYLES);
    next.hair.color = pick(HAIR_SWATCHES).hex;
    next.hair.gray = unit() > 0.72 ? unit() : 0;
  }
  if (!lockSet.has('details')) {
    next.hair.facialHair = pick(FACIAL_HAIR_STYLES);
    next.hair.eyewear = pick(EYEWEAR_STYLES);
    next.hair.eyewearColor = pick(CLOTH_SWATCHES).hex;
    next.hair.hearingAid = unit() > 0.8 ? pick(HEARING_AID_SIDES) : 'none';
    next.hair.covering = pick(COVERING_STYLES);
    next.hair.coveringColor = pick(CLOTH_SWATCHES).hex;
  }
  if (!lockSet.has('wardrobe')) {
    next.wardrobe = {
      top: pick(TOP_STYLES),
      topColor: pick(CLOTH_SWATCHES).hex,
      bottom: pick(BOTTOM_STYLES),
      bottomColor: pick(CLOTH_SWATCHES).hex,
      outerwear: pick(OUTERWEAR_STYLES),
      outerwearColor: pick(CLOTH_SWATCHES).hex,
      outerwearOpen: unit() > 0.3,
      shoes: pick(SHOE_STYLES),
      shoeColor: pick(HAIR_SWATCHES).hex,
      chestPrint: pick(CHEST_PRINT_KINDS),
      pocketPatch: pick(POCKET_PATCH_KINDS),
      fabric: pick(FABRICS), accessory: pick(ACCESSORIES), accentColor: pick(CLOTH_SWATCHES).hex,
      onePiece: unit() > 0.65 ? pick(ONE_PIECES) : 'none',
    };
  }
  if (!lockSet.has('mannerism')) {
    next.mannerism = {
      ...next.mannerism,
      posture: pick(POSTURE_KINDS),
      habit: pick(HABIT_KINDS),
    };
  }

  if (!lockSet.has('build')) {
    for (const key of BUILD_TUNING) next.build[key] = unit();
  }
  return { appearance: clampAppearance(next), nextCalls: calls };
}

// Named cuts change the four hair masses together. Dye, face and personal
// details stay in place, including the crown currently hidden by a hat.
type Cut = readonly [string, FrontHairStyle, CrownHairStyle, SideHairStyle, BackHairStyle];
export const HAIR_CUTS: readonly Cut[] = [
  ['Bare scalp', 'none', 'bare', 'none', 'none'],
  ['Faded temples', 'receding', 'bare', 'tucked', 'short_taper'],
  ['Close crop', 'none', 'short_crop', 'none', 'short_taper'],
  ['Copper sweep', 'swept', 'short_crop', 'tucked', 'short_taper'],
  ['Loose fringe', 'side_bangs', 'short_crop', 'wisps', 'short_taper'],
  ['Short curls', 'curls', 'short_crop', 'tucked', 'short_taper'],
  ['Soft part', 'parted', 'parted_crown', 'tucked', 'short_taper'],
  ['Page cut', 'curtain', 'parted_crown', 'tucked', 'bob'],
  ['Wavy bob', 'parted', 'parted_crown', 'waves', 'bob'],
  ['Curly bob', 'curls', 'coils', 'waves', 'bob'],
  ['Full coils', 'curls', 'coils', 'none', 'coils_halo'],
  ['Coiled crop', 'none', 'coils', 'tucked', 'short_taper'],
  ['Locs', 'none', 'parted_crown', 'locs', 'none'],
  ['Half tied locs', 'swept', 'high_bun', 'locs', 'short_taper'],
  ['Long braids', 'parted', 'parted_crown', 'braids', 'long_braids'],
  ['Crowned braids', 'none', 'high_bun', 'braids', 'none'],
  ['Twists', 'parted', 'parted_crown', 'twists', 'none'],
  ['Coils and twists', 'curls', 'coils', 'twists', 'coils_halo'],
  ['Messy bun', 'side_bangs', 'high_bun', 'wisps', 'bob'],
  ['High knot', 'none', 'high_bun', 'tucked', 'none'],
  ['Loose topknot', 'curtain', 'high_bun', 'waves', 'none'],
  ['High pony', 'swept', 'parted_crown', 'tucked', 'ponytail'],
  ['Soft pony', 'curtain', 'parted_crown', 'wisps', 'ponytail'],
  ['Curled pony', 'curls', 'coils', 'waves', 'ponytail'],
];

export function applyCut(hair: HairAndDetailsRecipe, [, frontStyle, crownStyle, sideStyle, backStyle]: Cut) {
  Object.assign(hair, { frontStyle, crownStyle, sideStyle, backStyle });
}

export function dressedFor(appearance: AppearanceRecipe, activity?: string): AppearanceRecipe {
  if (!appearance.automaticOutfits || !appearance.outfits) return appearance;
  const slot = activity === 'nap' ? 'sleep' : activity ? 'work' : 'home';
  const outfit = appearance.outfits[slot];
  return outfit ? { ...appearance, wardrobe: outfit, customized: true } : appearance;
}
