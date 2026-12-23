import type { HomeShellId, TradeId } from '../sim/types';
import { PIECE_IDS, PIECE_SPECS, type PieceId } from './pieces';

export const GRID_COLS = 12;
export const GRID_ROWS = 8;

export type ItemCategory = 'floor' | 'wall' | 'surface' | 'rug' | 'finish' | 'wearable';

export type ItemCatalogId =
  | 'kitchen_table'
  | 'reading_armchair'
  | 'cot_daybed'
  | 'pantry_cupboard'
  | 'wall_mirror'
  | 'bay_window'
  | 'woven_rug'
  | 'potted_plant'
  | 'scarf'
  | 'patterned_shirt'
  | 'window_treatment'
  | 'porch_set'
  | PieceId;

export type FunctionalFamily =
  | 'table'
  | 'seating'
  | 'bed'
  | 'pantry'
  | 'mirror'
  | 'window'
  | 'decor';

export interface GridPoint {
  x: number;
  y: number;
}

export interface ItemDef {
  id: ItemCatalogId;
  label: string;
  category: ItemCategory;
  family: FunctionalFamily;
  w: number;
  h: number;
  essential: boolean;
  walkable: boolean;
  /** Number of child surface items that can sit on this parent. */
  surfaceCap: number;
  /** Tall foreground furniture that fades when overlapping Robin's face. */
  tall: boolean;
  /** Shells this item is NOT compatible with (returned to storage when switching). */
  incompatibleShells: readonly HomeShellId[];
  /** Default color choices in the room editor. */
  colors: readonly string[];
  defaultColor: string;
  /** Optional trade label for shop context. */
  price?: number;
  /** Hangs on the big window, so it may share wall cells with it. */
  dressing?: boolean;
  /** Name that fits on the floor plan. */
  short: string;
  /** What the resident does with it. Empty for things that only sit there. */
  moment: string;
}

export interface ShopItemDef {
  catalogId: ItemCatalogId;
  label: string;
  price: number;
  description: string;
  trade: TradeId;
}

export interface OwnedItem {
  id: string;
  catalogId: ItemCatalogId;
  color: string;
  label: string;
  source: 'starter' | 'shop';
  purchasedAt?: number;
}

export type RotationQuarter = 0 | 90 | 180 | 270;

export interface PlacedItem {
  itemId: string;
  x: number;
  y: number;
  rotation: RotationQuarter;
  parentId?: string;
}

export interface ShellLayout {
  shellId: HomeShellId;
  placements: PlacedItem[];
}

export interface ShellDef {
  id: HomeShellId;
  label: string;
  subtitle: string;
  doorCell: GridPoint;
  doorClearance: readonly GridPoint[];
  /** Cells that are solid walls/columns where floor items cannot sit. */
  blockedCells: readonly GridPoint[];
  supportsPorchSet: boolean;
}

function pieceDefs(): Record<PieceId, ItemDef> {
  return Object.fromEntries(
    PIECE_IDS.map((id) => {
      const spec = PIECE_SPECS[id];
      const flat = spec.category === 'wall' || spec.category === 'rug' || spec.category === 'finish';
      const def: ItemDef = {
        surfaceCap: 0,
        tall: false,
        incompatibleShells: [],
        ...spec,
        id,
        essential: false,
        walkable: flat,
        defaultColor: spec.colors[0],
      };
      return [id, def];
    }),
  ) as Record<PieceId, ItemDef>;
}

export const ITEM_CATALOG: Record<ItemCatalogId, ItemDef> = {
  kitchen_table: {
    id: 'kitchen_table',
    short: 'Table',
    moment: 'Dusts the worktable and leaves one flour thumbprint',
    label: 'Kitchen Table',
    category: 'floor',
    family: 'table',
    w: 3,
    h: 2,
    essential: true,
    walkable: false,
    surfaceCap: 3,
    tall: false,
    incompatibleShells: [],
    colors: ['#9b6240', '#7c4c34', '#b57b52'],
    defaultColor: '#9b6240',
  },
  reading_armchair: {
    id: 'reading_armchair',
    short: 'Chair',
    moment: 'Settles into the armchair with a book',
    label: 'Reading Armchair',
    category: 'floor',
    family: 'seating',
    w: 2,
    h: 2,
    essential: false,
    walkable: false,
    surfaceCap: 0,
    tall: true,
    incompatibleShells: [],
    colors: ['#8f3227', '#38615a', '#6d5066'],
    defaultColor: '#8f3227',
  },
  cot_daybed: {
    id: 'cot_daybed',
    short: 'Bed',
    moment: 'Folds a corner of the daybed blanket',
    label: 'Cot Daybed',
    category: 'floor',
    family: 'bed',
    w: 3,
    h: 2,
    essential: false,
    walkable: false,
    surfaceCap: 0,
    tall: false,
    incompatibleShells: [],
    colors: ['#7c8c7f', '#9c6e5c', '#586778'],
    defaultColor: '#7c8c7f',
  },
  pantry_cupboard: {
    id: 'pantry_cupboard',
    short: 'Pantry',
    moment: 'Straightens the bowls on the pantry shelf',
    label: 'Pantry Cupboard',
    category: 'floor',
    family: 'pantry',
    w: 3,
    h: 1,
    essential: true,
    walkable: false,
    surfaceCap: 2,
    tall: true,
    incompatibleShells: [],
    colors: ['#2b4046', '#5e463a', '#4a5547'],
    defaultColor: '#2b4046',
  },
  wall_mirror: {
    id: 'wall_mirror',
    short: 'Mirror',
    moment: 'Tucks a curl back at the mirror',
    label: 'Wall Mirror',
    category: 'wall',
    family: 'mirror',
    w: 1,
    h: 1,
    essential: false,
    walkable: true,
    surfaceCap: 0,
    tall: false,
    incompatibleShells: [],
    colors: ['#a66843', '#38464c', '#c8a36a'],
    defaultColor: '#a66843',
  },
  bay_window: {
    id: 'bay_window',
    short: 'Window',
    moment: 'Pauses by the window light',
    label: 'Bay Window',
    category: 'wall',
    family: 'window',
    w: 3,
    h: 1,
    essential: false,
    walkable: true,
    surfaceCap: 0,
    tall: false,
    incompatibleShells: [],
    colors: ['#7b5239', '#4a414d', '#9e7054'],
    defaultColor: '#7b5239',
  },
  woven_rug: {
    id: 'woven_rug',
    short: 'Rug',
    moment: '',
    label: 'Woven Rug',
    category: 'rug',
    family: 'decor',
    w: 4,
    h: 3,
    essential: false,
    walkable: true,
    surfaceCap: 0,
    tall: false,
    incompatibleShells: [],
    colors: ['#91473b', '#4d6c65', '#b88c5d'],
    defaultColor: '#91473b',
  },
  potted_plant: {
    id: 'potted_plant',
    short: 'Plant',
    moment: '',
    label: 'Potted Plant',
    category: 'surface',
    family: 'decor',
    w: 1,
    h: 1,
    essential: false,
    walkable: false,
    surfaceCap: 0,
    tall: false,
    incompatibleShells: [],
    colors: ['#4b7a4b', '#6d8a55', '#3d6352'],
    defaultColor: '#4b7a4b',
    price: 6,
  },
  scarf: {
    id: 'scarf',
    short: 'Scarf',
    moment: '',
    label: 'Woven Scarf',
    category: 'wearable',
    family: 'decor',
    w: 1,
    h: 1,
    essential: false,
    walkable: true,
    surfaceCap: 0,
    tall: false,
    incompatibleShells: [],
    colors: ['#b56146', '#4c716a', '#c49852'],
    defaultColor: '#b56146',
    price: 12,
  },
  patterned_shirt: {
    id: 'patterned_shirt',
    short: 'Shirt',
    moment: '',
    label: 'Patterned Shirt',
    category: 'wearable',
    family: 'decor',
    w: 1,
    h: 1,
    essential: false,
    walkable: true,
    surfaceCap: 0,
    tall: false,
    incompatibleShells: [],
    colors: ['#4e6c78', '#8e574d', '#627355'],
    defaultColor: '#4e6c78',
    price: 18,
  },
  window_treatment: {
    id: 'window_treatment',
    short: 'Drapes',
    moment: 'Ties the linen drapes back to let the evening in',
    label: 'Window Treatment',
    category: 'wall',
    family: 'window',
    dressing: true,
    w: 3,
    h: 1,
    essential: false,
    walkable: true,
    surfaceCap: 0,
    tall: false,
    incompatibleShells: [],
    colors: ['#d4b28a', '#7c9085', '#b87765'],
    defaultColor: '#d4b28a',
    price: 54,
  },
  porch_set: {
    id: 'porch_set',
    short: 'Porch',
    moment: 'Takes one porch chair and turns the other to face it',
    label: 'Porch Set',
    category: 'floor',
    family: 'seating',
    w: 2,
    h: 2,
    essential: false,
    walkable: false,
    surfaceCap: 1,
    tall: false,
    incompatibleShells: ['brick_street_loft'],
    colors: ['#8c5f3f', '#53685f', '#a68262'],
    defaultColor: '#8c5f3f',
    price: 90,
  },
  ...pieceDefs(),
};

/** The six §6 prices come first and stay fixed. No resale. */
export const SHOP_CATALOG: readonly ShopItemDef[] = [
  {
    catalogId: 'potted_plant',
    label: 'Potted plant',
    price: 6,
    description: 'Terracotta pot for the table, pantry, or floor.',
    trade: 'gardener',
  },
  {
    catalogId: 'scarf',
    label: 'Scarf',
    price: 12,
    description: 'Soft knit wearable kept across every home.',
    trade: 'stitcher',
  },
  {
    catalogId: 'patterned_shirt',
    label: 'Patterned shirt',
    price: 18,
    description: 'Block-printed shirt wearable kept across every home.',
    trade: 'stitcher',
  },
  {
    catalogId: 'reading_armchair',
    label: 'Armchair',
    price: 36,
    description: 'An extra oak-and-wool reading chair for the room.',
    trade: 'baker',
  },
  {
    catalogId: 'window_treatment',
    label: 'Window treatment',
    price: 54,
    description: 'Linen drapes and brass rod for the bay window.',
    trade: 'stitcher',
  },
  {
    catalogId: 'porch_set',
    label: 'Porch set',
    price: 90,
    description: 'Two chairs and a low table (cottage & cabin only).',
    trade: 'gardener',
  },
  ...PIECE_IDS.map((catalogId) => {
    const { label, price, description, trade } = PIECE_SPECS[catalogId];
    return { catalogId, label, price, description, trade };
  }),
];

export const SHOP_ITEM_BY_ID: Record<string, ShopItemDef> = Object.fromEntries(
  SHOP_CATALOG.map((item) => [item.catalogId, item]),
);

export const TRADE_MILESTONE_XP: readonly number[] = [12, 40, 100];

export const TRADE_MILESTONE_LABELS: Record<TradeId, Record<number, string>> = {
  baker: {
    12: 'Scored Hearth',
    40: 'Morning Levain',
    100: 'Town Oven',
  },
  stitcher: {
    12: 'Mended Cuff',
    40: 'Quilt Block',
    100: 'Loom Keeper',
  },
  gardener: {
    12: 'Windowsill Herb',
    40: 'Seed Packet',
    100: 'Creek Bed',
  },
};

const DEFAULT_DOOR_CELL: GridPoint = { x: 6, y: 7 };
const DEFAULT_DOOR_CLEARANCE: readonly GridPoint[] = [
  { x: 5, y: 7 },
  { x: 6, y: 7 },
  { x: 7, y: 7 },
];

export const SHELL_DEFS: Record<HomeShellId, ShellDef> = {
  mesquite_cottage: {
    id: 'mesquite_cottage',
    label: 'Mesquite Cottage',
    subtitle: 'Adobe limewash kitchen with oak beams and warm dusk light.',
    doorCell: DEFAULT_DOOR_CELL,
    doorClearance: DEFAULT_DOOR_CLEARANCE,
    blockedCells: [],
    supportsPorchSet: true,
  },
  brick_street_loft: {
    id: 'brick_street_loft',
    label: 'Brick Street Loft',
    subtitle: 'Warm brick masonry, tall industrial panes, dark slate floorboards.',
    doorCell: DEFAULT_DOOR_CELL,
    doorClearance: DEFAULT_DOOR_CLEARANCE,
    blockedCells: [],
    supportsPorchSet: false,
  },
  creekside_cabin: {
    id: 'creekside_cabin',
    label: 'Creekside Cabin',
    subtitle: 'Honeyed pine logs, plank rafters, and green creek-bank view.',
    doorCell: DEFAULT_DOOR_CELL,
    doorClearance: DEFAULT_DOOR_CLEARANCE,
    blockedCells: [],
    supportsPorchSet: true,
  },
};

export const SHELL_ORDER: readonly HomeShellId[] = [
  'mesquite_cottage',
  'brick_street_loft',
  'creekside_cabin',
];

export const STARTER_IDS = {
  table: 'starter-table',
  chair: 'starter-chair',
  daybed: 'starter-daybed',
  pantry: 'starter-pantry',
  mirror: 'starter-mirror',
  window: 'starter-window',
  rug: 'starter-rug',
} as const;

export function createStarterInventory(): OwnedItem[] {
  return [
    {
      id: STARTER_IDS.table,
      catalogId: 'kitchen_table',
      color: ITEM_CATALOG.kitchen_table.defaultColor,
      label: ITEM_CATALOG.kitchen_table.label,
      source: 'starter',
    },
    {
      id: STARTER_IDS.chair,
      catalogId: 'reading_armchair',
      color: ITEM_CATALOG.reading_armchair.defaultColor,
      label: ITEM_CATALOG.reading_armchair.label,
      source: 'starter',
    },
    {
      id: STARTER_IDS.daybed,
      catalogId: 'cot_daybed',
      color: ITEM_CATALOG.cot_daybed.defaultColor,
      label: ITEM_CATALOG.cot_daybed.label,
      source: 'starter',
    },
    {
      id: STARTER_IDS.pantry,
      catalogId: 'pantry_cupboard',
      color: ITEM_CATALOG.pantry_cupboard.defaultColor,
      label: ITEM_CATALOG.pantry_cupboard.label,
      source: 'starter',
    },
    {
      id: STARTER_IDS.mirror,
      catalogId: 'wall_mirror',
      color: ITEM_CATALOG.wall_mirror.defaultColor,
      label: ITEM_CATALOG.wall_mirror.label,
      source: 'starter',
    },
    {
      id: STARTER_IDS.window,
      catalogId: 'bay_window',
      color: ITEM_CATALOG.bay_window.defaultColor,
      label: ITEM_CATALOG.bay_window.label,
      source: 'starter',
    },
    {
      id: STARTER_IDS.rug,
      catalogId: 'woven_rug',
      color: ITEM_CATALOG.woven_rug.defaultColor,
      label: ITEM_CATALOG.woven_rug.label,
      source: 'starter',
    },
  ];
}

export function createStarterLayouts(): Record<HomeShellId, ShellLayout> {
  return {
    mesquite_cottage: {
      shellId: 'mesquite_cottage',
      placements: [
        { itemId: STARTER_IDS.pantry, x: 0, y: 0, rotation: 0 },
        { itemId: STARTER_IDS.mirror, x: 4, y: 0, rotation: 0 },
        { itemId: STARTER_IDS.window, x: 7, y: 0, rotation: 0 },
        { itemId: STARTER_IDS.rug, x: 5, y: 2, rotation: 0 },
        { itemId: STARTER_IDS.table, x: 1, y: 3, rotation: 0 },
        { itemId: STARTER_IDS.chair, x: 8, y: 2, rotation: 0 },
        { itemId: STARTER_IDS.daybed, x: 8, y: 5, rotation: 0 },
      ],
    },
    brick_street_loft: {
      shellId: 'brick_street_loft',
      placements: [
        { itemId: STARTER_IDS.pantry, x: 0, y: 0, rotation: 0 },
        { itemId: STARTER_IDS.window, x: 5, y: 0, rotation: 0 },
        { itemId: STARTER_IDS.mirror, x: 10, y: 0, rotation: 0 },
        { itemId: STARTER_IDS.rug, x: 4, y: 2, rotation: 0 },
        { itemId: STARTER_IDS.table, x: 1, y: 4, rotation: 0 },
        { itemId: STARTER_IDS.chair, x: 8, y: 2, rotation: 0 },
        { itemId: STARTER_IDS.daybed, x: 8, y: 5, rotation: 0 },
      ],
    },
    creekside_cabin: {
      shellId: 'creekside_cabin',
      placements: [
        { itemId: STARTER_IDS.pantry, x: 0, y: 0, rotation: 0 },
        { itemId: STARTER_IDS.mirror, x: 4, y: 0, rotation: 0 },
        { itemId: STARTER_IDS.window, x: 7, y: 0, rotation: 0 },
        { itemId: STARTER_IDS.rug, x: 4, y: 3, rotation: 0 },
        { itemId: STARTER_IDS.table, x: 1, y: 3, rotation: 0 },
        { itemId: STARTER_IDS.chair, x: 7, y: 2, rotation: 0 },
        { itemId: STARTER_IDS.daybed, x: 8, y: 5, rotation: 0 },
      ],
    },
  };
}

export function cloneInventory(items: readonly OwnedItem[]): OwnedItem[] {
  return items.map((item) => ({ ...item }));
}

export function cloneShellLayout(layout: ShellLayout): ShellLayout {
  return {
    shellId: layout.shellId,
    placements: layout.placements.map((p) => ({ ...p })),
  };
}

export function cloneAllLayouts(
  layouts: Record<HomeShellId, ShellLayout>,
): Record<HomeShellId, ShellLayout> {
  return {
    mesquite_cottage: cloneShellLayout(layouts.mesquite_cottage),
    brick_street_loft: cloneShellLayout(layouts.brick_street_loft),
    creekside_cabin: cloneShellLayout(layouts.creekside_cabin),
  };
}

export function isValidShellId(value: unknown): value is HomeShellId {
  return (
    value === 'mesquite_cottage' ||
    value === 'brick_street_loft' ||
    value === 'creekside_cabin'
  );
}

export function isValidCatalogId(value: unknown): value is ItemCatalogId {
  return typeof value === 'string' && value in ITEM_CATALOG;
}

export function isValidRotation(value: unknown): value is RotationQuarter {
  return value === 0 || value === 90 || value === 180 || value === 270;
}
