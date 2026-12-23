import type { HomeShellId, TradeId } from '../sim/types';

export type PieceFamily = 'table' | 'seating' | 'bed' | 'pantry' | 'mirror' | 'window' | 'decor';
export type PieceCategory = 'floor' | 'wall' | 'surface' | 'rug' | 'finish';

export interface PieceSpec {
  label: string;
  short: string;
  family: PieceFamily;
  category: PieceCategory;
  w: number;
  h: number;
  price: number;
  trade: TradeId;
  colors: readonly [string, string, string];
  description: string;
  /** What Robin does with it. This is the whole point of owning it. */
  moment: string;
  surfaceCap?: number;
  tall?: boolean;
  /** Hangs on the big window, so it shares wall cells with it. */
  dressing?: boolean;
  incompatibleShells?: readonly HomeShellId[];
}

const pieces = <T extends Record<string, PieceSpec>>(specs: T) => specs;

const WOOD = ['#9b6240', '#6d463a', '#c08c5a'] as const;
const PAINT = ['#38615a', '#975347', '#d2b184'] as const;
const CLOTH = ['#8f3f35', '#4c716a', '#c0924f'] as const;

export const PIECE_SPECS = pieces({
  // Tables
  writing_desk: {
    label: 'Writing Desk', short: 'Desk', family: 'table', category: 'floor', w: 2, h: 1, price: 42, trade: 'stitcher', colors: WOOD, surfaceCap: 1,
    description: 'Pigeonholes, two drawers, and room for one good letter.',
    moment: 'Writes half a letter and saves the other half for tomorrow',
  },
  pedestal_table: {
    label: 'Pedestal Tea Table', short: 'Tea table', family: 'table', category: 'floor', w: 2, h: 2, price: 38, trade: 'baker', colors: CLOTH, surfaceCap: 2,
    description: 'A round top under a scalloped cloth.',
    moment: 'Smooths the round cloth and sets out two cups',
  },
  sewing_table: {
    label: 'Treadle Sewing Table', short: 'Sewing', family: 'table', category: 'floor', w: 2, h: 1, price: 48, trade: 'stitcher', colors: WOOD,
    description: 'Iron legs, a black machine, and a very patient pedal.',
    moment: 'Runs a straight seam and keeps time on the treadle',
  },
  potting_bench: {
    label: 'Potting Bench', short: 'Potting', family: 'table', category: 'floor', w: 2, h: 1, price: 40, trade: 'gardener', colors: PAINT, surfaceCap: 1, tall: true,
    description: 'A slatted shelf below and trowel hooks above.',
    moment: 'Repots a cutting and brushes the soil into one hand',
  },
  tea_trolley: {
    label: 'Tea Trolley', short: 'Trolley', family: 'table', category: 'floor', w: 1, h: 1, price: 28, trade: 'baker', colors: ['#b98245', '#5f6f72', '#9a5a48'], surfaceCap: 1,
    description: 'Two trays on wheels. One of them squeaks.',
    moment: 'Wheels the trolley two feet and calls it service',
  },

  // Seating
  rocking_chair: {
    label: 'Porch Rocker', short: 'Rocker', family: 'seating', category: 'floor', w: 1, h: 2, price: 32, trade: 'gardener', colors: PAINT,
    description: 'Tall spindles and runners worn smooth.',
    moment: 'Rocks slowly with one foot tucked under',
  },
  loveseat: {
    label: 'Patchwork Loveseat', short: 'Loveseat', family: 'seating', category: 'floor', w: 3, h: 1, price: 58, trade: 'stitcher', colors: CLOTH,
    description: 'Room for two, or one and a lot of yarn.',
    moment: 'Takes the left side of the loveseat and leaves the right one open',
  },
  church_pew: {
    label: 'Old Church Pew', short: 'Pew', family: 'seating', category: 'floor', w: 3, h: 1, price: 44, trade: 'baker', colors: WOOD,
    description: 'Straight-backed oak with a rack for books.',
    moment: 'Sits up straight in the pew for about a minute',
  },
  wingback: {
    label: 'Wingback Chair', short: 'Wingback', family: 'seating', category: 'floor', w: 2, h: 1, price: 46, trade: 'stitcher', colors: ['#4d6b66', '#7b4a5a', '#b7803f'], tall: true,
    description: 'High wings that keep the draft off your ears.',
    moment: 'Disappears into the wingback, all but the slippers',
  },
  floor_cushions: {
    label: 'Floor Cushions', short: 'Cushions', family: 'seating', category: 'floor', w: 2, h: 1, price: 18, trade: 'stitcher', colors: CLOTH,
    description: 'A leaning stack for sitting lower than usual.',
    moment: 'Stacks the cushions, sits, and slides gently off the top one',
  },

  // Beds
  iron_bedstead: {
    label: 'Iron Bedstead', short: 'Iron bed', family: 'bed', category: 'floor', w: 3, h: 2, price: 64, trade: 'stitcher', colors: ['#6f8a93', '#a65f4e', '#c9a063'],
    description: 'Curled iron rails and a patched quilt.',
    moment: 'Turns the quilt down one square at a time',
  },
  hammock: {
    label: 'Stand Hammock', short: 'Hammock', family: 'bed', category: 'floor', w: 3, h: 1, price: 40, trade: 'gardener', colors: ['#c98a4b', '#4c716a', '#a6564a'],
    description: 'Striped canvas on a stand, no trees required.',
    moment: 'Gets into the hammock on the second try',
  },
  box_bed: {
    label: 'Curtained Box Bed', short: 'Box bed', family: 'bed', category: 'floor', w: 3, h: 2, price: 78, trade: 'baker', colors: PAINT, tall: true,
    description: 'A little room for sleeping, inside the bigger room.',
    moment: 'Draws one curtain of the box bed and reads by the gap',
  },
  floor_bed: {
    label: 'Low Pallet Bed', short: 'Pallet', family: 'bed', category: 'floor', w: 3, h: 2, price: 36, trade: 'gardener', colors: ['#d0b78e', '#6d7f86', '#a86a52'],
    description: 'Pine slats, a thick mattress, and a folded blanket.',
    moment: 'Folds the blanket in thirds, then unfolds it to lie down',
  },
  sleigh_bed: {
    label: 'Sleigh Bed', short: 'Sleigh', family: 'bed', category: 'floor', w: 3, h: 2, price: 72, trade: 'baker', colors: WOOD,
    description: 'Rolled ends, polished by years of hands.',
    moment: 'Rests one arm along the curl of the sleigh bed',
  },

  // Pantry
  icebox: {
    label: 'Oak Icebox', short: 'Icebox', family: 'pantry', category: 'floor', w: 1, h: 1, price: 44, trade: 'baker', colors: WOOD, tall: true, surfaceCap: 1,
    description: 'Three doors, brass latches, and a satisfying clunk.',
    moment: 'Opens the icebox, forgets why, and enjoys the cold',
  },
  pie_safe: {
    label: 'Punched-Tin Pie Safe', short: 'Pie safe', family: 'pantry', category: 'floor', w: 2, h: 1, price: 52, trade: 'baker', colors: PAINT, tall: true, surfaceCap: 2,
    description: 'Star-punched doors that let a pie cool in peace.',
    moment: 'Checks the pie safe for pie',
  },
  crock_shelf: {
    label: 'Crock Shelves', short: 'Crocks', family: 'pantry', category: 'floor', w: 2, h: 1, price: 34, trade: 'gardener', colors: WOOD, tall: true,
    description: 'Open shelves for crocks, jars, and good intentions.',
    moment: 'Turns every jar on the crock shelves to face front',
  },
  bread_box: {
    label: 'Roll-Top Bread Box', short: 'Bread box', family: 'pantry', category: 'surface', w: 1, h: 1, price: 16, trade: 'baker', colors: ['#c9a873', '#4c716a', '#a6564a'],
    description: 'Sits on a table or cupboard and keeps the heel soft.',
    moment: 'Lifts the bread box lid a crack to smell yesterday’s loaf',
  },
  root_bins: {
    label: 'Root Cellar Bins', short: 'Bins', family: 'pantry', category: 'floor', w: 2, h: 1, price: 26, trade: 'gardener', colors: WOOD,
    description: 'Tipped crates of potatoes, onions, and one squash.',
    moment: 'Picks the best potato out of the bin and puts it back',
  },

  // Mirrors
  cheval_mirror: {
    label: 'Standing Mirror', short: 'Cheval', family: 'mirror', category: 'floor', w: 1, h: 1, price: 36, trade: 'stitcher', colors: WOOD, tall: true,
    description: 'Tips back for the full outfit.',
    moment: 'Tilts the tall mirror and checks the back of the coat',
  },
  vanity: {
    label: 'Round-Glass Vanity', short: 'Vanity', family: 'mirror', category: 'floor', w: 2, h: 1, price: 50, trade: 'stitcher', colors: PAINT, tall: true, surfaceCap: 1,
    description: 'A round mirror, a skirted table, and a ribbon drawer.',
    moment: 'Ties a ribbon at the vanity, then ties it better',
  },
  arched_mirror: {
    label: 'Arched Hall Mirror', short: 'Arch', family: 'mirror', category: 'wall', w: 1, h: 1, price: 24, trade: 'baker', colors: ['#c08a4a', '#38615a', '#8a4d43'],
    description: 'A tall arch with a small brass shelf.',
    moment: 'Straightens a collar in the arched mirror on the way past',
  },
  hand_mirror: {
    label: 'Hand Mirror Tray', short: 'Hand mirror', family: 'mirror', category: 'surface', w: 1, h: 1, price: 14, trade: 'stitcher', colors: ['#c08a4a', '#7b4a5a', '#6f8a93'],
    description: 'A silver-backed mirror, a comb, and three pins.',
    moment: 'Catches the window light in the hand mirror and chases it',
  },
  hall_stand: {
    label: 'Mirrored Hall Stand', short: 'Hall stand', family: 'mirror', category: 'floor', w: 1, h: 1, price: 46, trade: 'gardener', colors: WOOD, tall: true,
    description: 'Coat hooks, an umbrella rail, and a glass for last looks.',
    moment: 'Tries on the hat from the hall stand and keeps it on',
  },

  // Windows
  window_seat: {
    label: 'Window Seat', short: 'Window seat', family: 'window', category: 'floor', w: 3, h: 1, price: 56, trade: 'baker', colors: CLOTH,
    description: 'A long cushion over two deep drawers.',
    moment: 'Curls up on the window seat with both knees on the sill',
  },
  stained_glass: {
    label: 'Stained-Glass Panel', short: 'Glass', family: 'window', category: 'wall', w: 1, h: 1, price: 30, trade: 'stitcher', colors: ['#c98a3c', '#3f7c76', '#a34f52'],
    description: 'A leaded sun that turns the light colors.',
    moment: 'Holds a hand up to the colored light',
  },
  sill_box: {
    label: 'Flowering Sill Box', short: 'Sill box', family: 'window', category: 'wall', w: 3, h: 1, price: 22, trade: 'gardener', colors: ['#d58a4c', '#b55a6c', '#8a75ad'], dressing: true,
    description: 'Blooms along the bottom of the big window.',
    moment: 'Pinches one spent bloom off the sill box',
  },
  telescope: {
    label: 'Brass Telescope', short: 'Telescope', family: 'window', category: 'floor', w: 1, h: 1, price: 60, trade: 'gardener', colors: ['#c0873f', '#6f8a93', '#8a4d43'],
    description: 'On a tripod, pointed at the water tower.',
    moment: 'Finds the water tower in the telescope and waves to it',
  },

  // Rugs
  braided_rug: {
    label: 'Braided Oval Rug', short: 'Oval rug', family: 'decor', category: 'rug', w: 3, h: 3, price: 24, trade: 'stitcher', colors: CLOTH,
    description: 'Old shirts, braided and coiled.',
    moment: '',
  },
  river_runner: {
    label: 'River-Stripe Runner', short: 'Runner', family: 'decor', category: 'rug', w: 4, h: 1, price: 20, trade: 'gardener', colors: ['#4f7480', '#8a5a4a', '#7f8450'],
    description: 'A long weave with a bend in every stripe.',
    moment: '',
  },

  // Wall finishes
  beadboard: {
    label: 'Beadboard Wainscot', short: 'Beadboard', family: 'decor', category: 'finish', w: 1, h: 1, price: 34, trade: 'baker', colors: ['#5d8078', '#b08a63', '#8b6a72'],
    description: 'Painted boards along the lower wall.',
    moment: '',
  },
  sprig_paper: {
    label: 'Sprig Wallpaper', short: 'Wallpaper', family: 'decor', category: 'finish', w: 1, h: 1, price: 34, trade: 'gardener', colors: ['#c79b63', '#7fa08d', '#b9797a'],
    description: 'Small hand-blocked sprigs, slightly uneven.',
    moment: '',
  },
  stencil_border: {
    label: 'Sun Stencil Border', short: 'Stencil', family: 'decor', category: 'finish', w: 1, h: 1, price: 26, trade: 'stitcher', colors: ['#d58a4c', '#6fa197', '#c56f62'],
    description: 'A row of little suns below the ceiling.',
    moment: '',
  },

  // Tabletop keepsakes
  enamel_teapot: {
    label: 'Enamel Teapot', short: 'Teapot', family: 'decor', category: 'surface', w: 1, h: 1, price: 10, trade: 'baker', colors: ['#4b7185', '#a6564a', '#d0b78e'],
    description: 'Chipped once, at the spout.', moment: '',
  },
  book_stack: {
    label: 'Stack of Books', short: 'Books', family: 'decor', category: 'surface', w: 1, h: 1, price: 8, trade: 'stitcher', colors: ['#8f3f35', '#4c716a', '#6a5682'],
    description: 'Three read, one started.', moment: '',
  },
  candle_jar: {
    label: 'Candle Jar', short: 'Candle', family: 'decor', category: 'surface', w: 1, h: 1, price: 8, trade: 'gardener', colors: ['#d9a35a', '#b8747a', '#7fa08d'],
    description: 'A small light in a jelly jar.', moment: '',
  },
  tabletop_radio: {
    label: 'Tabletop Radio', short: 'Radio', family: 'decor', category: 'surface', w: 1, h: 1, price: 20, trade: 'baker', colors: WOOD,
    description: 'Gets one station and a bit of another.', moment: '',
  },
  postcard_frame: {
    label: 'Framed Postcard', short: 'Postcard', family: 'decor', category: 'surface', w: 1, h: 1, price: 9, trade: 'stitcher', colors: ['#c08a4a', '#6d463a', '#6f8a93'],
    description: 'A lake, a wish, and no return address.', moment: '',
  },
});

export type PieceId = keyof typeof PIECE_SPECS;
export const PIECE_IDS = Object.keys(PIECE_SPECS) as PieceId[];

export const FUNCTIONAL_FAMILIES = ['table', 'seating', 'bed', 'pantry', 'mirror', 'window'] as const;
export type RoutineFamily = (typeof FUNCTIONAL_FAMILIES)[number];

/** One rare small surprise for each family. No reward attached. */
export const FAMILY_SURPRISES: Record<RoutineFamily, string> = {
  table: 'Finds an old grocery list folded under one table leg',
  seating: 'Finds a pressed flower between the cushions',
  bed: 'Finds a lost toy mouse under the pillow',
  pantry: 'Finds one last jar of peach preserves at the back',
  mirror: 'Rehearses a wave until the reflection looks pleased',
  window: 'Someone on the road waves first, and gets one back',
};
