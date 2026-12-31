import cups from './latte-discs.json';

/**
 * The latte photographs. `thumb` is the size of the small file on disk: its
 * longest edge names the file, and its real pixel width goes in the srcset.
 * `disc` is the coffee seen from straight above, and `mug` the glaze of the
 * cup it came in (both from latte-discs.json).
 */
export type CoffeeCategory = 'rosettas' | 'snoopy' | 'faces' | 'scout';
export type CoffeeFilterKey = 'all' | CoffeeCategory;

export interface CoffeePhoto {
  readonly name: string;
  readonly src: string;
  readonly srcset: string;
  readonly disc: string;
  readonly mug: string;
  readonly width: number;
  readonly height: number;
  readonly alt: string;
  readonly caption: string;
  readonly categories: readonly CoffeeCategory[];
}

export const COFFEE_FILTERS: ReadonlyArray<{ key: CoffeeFilterKey; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'rosettas', label: 'Rosettas' },
  { key: 'snoopy', label: 'Snoopy & Dogs' },
  { key: 'faces', label: 'Faces' },
  { key: 'scout', label: 'With Scout' },
];

type Thumb = readonly [edge: number, width: number];

function photo(
  name: string,
  width: number,
  height: number,
  thumb: Thumb,
  alt: string,
  caption: string,
  categories: readonly CoffeeCategory[] = [],
): CoffeePhoto {
  const cup = (cups as Record<string, { mug: string }>)[name];
  if (!cup) throw new Error(`${name} has no cup in latte-discs.json. Add one and run scripts/build-latte-discs.mjs`);
  return {
    name,
    src: `/images/coffee/${name}.webp`,
    srcset: `/images/coffee/${name}-${thumb[0]}.webp ${thumb[1]}w, /images/coffee/${name}.webp ${width}w`,
    disc: `/images/coffee/discs/${name}.webp`,
    mug: cup.mug,
    width,
    height,
    alt,
    caption,
    categories,
  };
}

export const COFFEE_PHOTOS: readonly CoffeePhoto[] = [
  photo('latte-snoopy-flower', 1050, 1400, [640, 480], 'Snoopy latte art: Snoopy smelling a flower beside a heart, drawn in the foam of a white cup.', 'A flower for Snoopy.', ['snoopy']),
  photo('latte-rosetta-doorway', 1069, 1400, [640, 489], 'A hand holding a white cup with a finely layered leaf poured into the latte.', 'A very good pour.', ['rosettas']),
  photo('latte-bear-face', 788, 1400, [640, 360], 'A bear face drawn into the foam of a latte in a dark brown cup.', 'Bear in the cup.', ['faces']),
  photo('latte-breakfast', 1024, 768, [480, 480], 'A latte with a smiling face in the foam beside two slices of toast on a desk filled with collectibles.', 'Breakfast, coffee, and the collection shelf.', ['faces']),
  photo('latte-smile-desk', 1050, 1400, [640, 480], 'A wide eyed, surprised face drawn in latte foam on a desk with Pokémon figures.', 'A surprised cup.', ['faces']),
  photo('latte-with-scout', 768, 1024, [480, 480], 'A hand holding a latte with leaf shaped foam art while Scout walks through the living room in the background.', 'A rosetta, with Scout passing through.', ['rosettas', 'scout']),
  photo('latte-dog-flower', 1050, 1400, [640, 480], 'Snoopy latte art: Snoopy looking up between two hearts, in a dark mug in front of a keyboard.', 'Snoopy and two hearts.', ['snoopy']),
  photo('latte-quiet-face', 1050, 1400, [640, 480], 'A small smiling face in the foam of a white latte cup on a desk.', 'The little smile.', ['faces']),
  photo('latte-desk-rosetta', 665, 1182, [480, 480], 'A brown ceramic cup with leaf shaped latte art on a desk beside a keyboard and a white plush toy.', 'Desk rosetta.', ['rosettas']),
  photo('latte-smile-blue-cup', 1400, 1050, [640, 640], 'A smiling face in latte foam in a blue rimmed cup in front of a keyboard and figures.', 'A smile at the desk.', ['faces']),
  photo('latte-with-flowers', 768, 1024, [480, 480], 'A latte with an animal face drawn in the foam, held in front of a bouquet of coral roses.', 'Foam doodle with flowers.', ['faces']),
  photo('latte-rosetta-cards', 1050, 1400, [640, 480], 'A layered leaf pattern poured into a dark latte with Pokémon cards and figures nearby.', 'A rosetta among the cards.', ['rosettas']),
  photo('latte-rosetta', 768, 1024, [480, 480], 'A hand holding a gray ceramic cup with a leaf pattern poured into the latte foam.', 'Another rosetta worth keeping.', ['rosettas']),
  photo('latte-sleepy-face', 1050, 1400, [640, 480], 'A simple sleepy face drawn in latte foam in a white cup beside a keyboard.', 'A sleepy little face.', ['faces']),
  photo('latte-doodle-hi', 768, 1024, [480, 480], 'Snoopy latte art: Snoopy with a heart and the word Hi, drawn in the foam on a desk with Pokémon collectibles.', 'A small hello.', ['snoopy']),
  photo('latte-ghost-smile', 1050, 1400, [640, 480], 'A smiling ghostlike face in the foam of a latte on a desk with Pokémon collectibles.', 'A happy accident.', ['faces']),
  photo('latte-avocado-toast', 768, 1024, [480, 480], 'A smiling latte beside avocado toast on a desk scattered with Pokémon cards, glasses, and collectibles.', 'Avocado toast and a smiling cup.', ['faces']),
  photo('latte-heart-brown-cup', 1050, 1400, [640, 480], 'A heart shaped leaf pattern in a brown ceramic latte cup on a desk.', 'Heart in a brown cup.', ['rosettas']),
  photo('latte-doodle-heart', 768, 1024, [480, 480], 'Snoopy latte art: a small Snoopy holding a flower beside a heart, on a desk with Pokémon cards.', 'The foam dog returns.', ['snoopy']),
  photo('latte-snoopy-hi', 1050, 1400, [640, 480], 'Snoopy latte art: Snoopy sitting under the word Hi, drawn in the foam of a cream cup.', 'Another small hello.', ['snoopy']),
  photo('latte-soft-face', 1050, 1400, [640, 480], 'A softly smiling face made from latte foam in a cup on an orange tabletop.', 'A face in the foam.', ['faces']),
  photo('latte-rosetta-closeup', 1050, 1400, [640, 480], 'A close view of a layered latte art leaf that ends in a tiny smiling face.', 'A tiny smile at the end.', ['rosettas', 'faces']),
  photo('latte-bear-handheld', 1050, 1400, [640, 480], 'A hand holding a white cup with a bear face in its latte foam.', 'Bear to go.', ['faces']),
  photo('latte-art-bear-face-blue-mug', 1200, 1600, [640, 480], 'A latte with a bear face drawn in the foam, in a blue mug.', 'Bear face, in a blue mug.', ['faces']),
  photo('latte-art-bear-tulip', 1200, 1600, [640, 480], 'A latte with a bear faced tulip in the foam.', 'Bear tulip.', ['rosettas', 'faces']),
  photo('latte-art-cat-face-dark-mug-desk', 1200, 1600, [640, 480], 'A latte with a cat face drawn in the foam, dark mug, at my desk.', 'Cat face, dark mug, at my desk.', ['faces']),
  photo('latte-art-cat-face-paws', 1200, 1600, [640, 480], 'A latte with a cat face with paws drawn in the foam.', 'Cat face with paws.', ['faces']),
  photo('latte-art-cat-face', 1200, 1600, [640, 480], 'A latte with a cat face drawn in the foam.', 'Cat face.', ['faces']),
  photo('latte-art-face-closeup', 1200, 1600, [640, 480], 'A latte with a face in the foam, seen close up.', 'Face in the foam, close up.', ['faces']),
  photo('latte-art-face-eyes-dark-mug-desk', 1200, 1600, [640, 480], 'A latte with a face with eyes in the foam, dark mug, at my desk.', 'Face in the foam, dark mug, at my desk.', ['faces']),
  photo('latte-art-face-glass-in-hand', 1200, 1600, [640, 480], 'A latte with a face drawn in the foam, in a glass, held in hand.', 'Face in the foam, in a glass, held in hand.', ['faces']),
  photo('latte-art-faint-smile-blue-mug', 1200, 1600, [640, 480], 'A latte with a faint smile in the foam, in a blue mug.', 'Faint smile, in a blue mug.', ['faces']),
  photo('latte-art-faint-swirl-toast-desk', 1200, 1600, [640, 480], 'A latte with a faint swirl in the foam, with toast, at my desk.', 'Faint swirl, with toast, at my desk.'),
  photo('latte-art-ghost-face-dark-mug-desk', 1200, 1600, [640, 480], 'A latte with a ghost face in the foam, dark mug, at my desk.', 'Ghost face, dark mug, at my desk.', ['faces']),
  photo('latte-art-ghost-face-toast-desk', 1200, 1600, [640, 480], 'A latte with a ghost face in the foam, with toast, at my desk.', 'Ghost face, with toast, at my desk.', ['faces']),
  photo('latte-art-ghost-face', 1200, 1600, [640, 480], 'A latte with a ghost face in the foam.', 'Ghost face.', ['faces']),
  photo('latte-art-ghost-figure-blue-mug', 1200, 1600, [640, 480], 'A latte with a ghost figure in the foam, in a blue mug.', 'Ghost figure, in a blue mug.', ['faces']),
  photo('latte-art-ghost-figure-living-room', 1200, 1600, [640, 480], 'A latte with a ghost figure in the foam, in the living room.', 'Ghost figure, in the living room.', ['faces']),
  photo('latte-art-ghost-swirl-dark-mug-desk', 1200, 1600, [640, 480], 'A latte with a ghostly swirl in the foam, dark mug, at my desk.', 'Ghostly swirl, dark mug, at my desk.', ['faces']),
  photo('latte-art-hamster-face', 1200, 1600, [640, 480], 'A latte with a hamster face drawn in the foam.', 'Hamster face.', ['faces']),
  photo('latte-art-heart-dark-mug-in-hand', 1200, 1600, [640, 480], 'A latte with a heart poured in the foam, dark mug, held in hand.', 'Heart, dark mug, held in hand.', ['rosettas']),
  photo('latte-art-heart-face-countertop', 1200, 1600, [640, 480], 'A latte with a heart shaped face in the foam, on the countertop.', 'Heart face, on the countertop.', ['faces']),
  photo('latte-art-heart-glass-mug-in-hand', 1200, 1600, [640, 480], 'A latte with a heart poured in the foam, glass mug, held in hand.', 'Heart, glass mug, held in hand.', ['rosettas']),
  photo('latte-art-heart-in-hand-white-mug', 1200, 1600, [640, 480], 'A latte with a heart poured in the foam, white mug, held in hand.', 'Heart, white mug, held in hand.', ['rosettas']),
  photo('latte-art-heart-mug-desk-plate', 1200, 1600, [640, 480], 'A latte with a heart poured in the foam, at my desk, plate alongside.', 'Heart, at my desk, plate alongside.', ['rosettas']),
  photo('latte-art-heart-mug-dog-living-room', 1200, 1600, [640, 480], 'A latte with a heart poured in the foam, in the living room, with the dog.', 'Heart, in the living room, with the dog.', ['rosettas']),
  photo('latte-art-heart-rosetta-brown-mug-desk', 1600, 1200, [640, 640], 'A latte with a heart rosetta poured in the foam, brown mug, at my desk.', 'Heart rosetta, brown mug, at my desk.', ['rosettas']),
  photo('latte-art-heart-snoopy-mug-toast', 1200, 1600, [640, 480], 'A latte with a heart poured in the foam, in a brown Snoopy Chocolat mug beside two slices of toast.', 'A heart in my Snoopy mug, with toast.', ['rosettas', 'snoopy']),
  photo('latte-art-heart-stem-white-mug', 1200, 1600, [640, 480], 'A latte with a heart on a stem poured in the foam, in a white mug.', 'Heart on a stem, in a white mug.', ['rosettas']),
  photo('latte-art-heart-white-mug-in-hand', 871, 1600, [640, 348], 'A latte with a heart poured in the foam, white mug, held in hand.', 'Heart, white mug, held in hand.', ['rosettas']),
  photo('latte-art-in-hand-blue-cup', 1200, 1600, [640, 480], 'A latte in a blue cup, held in hand.', 'In hand, in a blue cup.'),
  photo('latte-art-leaf-dark-mug-desk', 1600, 1200, [640, 640], 'A latte with a leaf poured in the foam, dark mug, at my desk.', 'Leaf, dark mug, at my desk.', ['rosettas']),
  photo('latte-art-leaf-heart-dark-mug', 1200, 1600, [640, 480], 'A latte with a leaf and heart poured in the foam, in a dark mug.', 'Leaf and heart, in a dark mug.', ['rosettas']),
  photo('latte-art-little-face', 1200, 1600, [640, 480], 'A latte with a little face drawn in the foam.', 'Little face.', ['faces']),
  photo('latte-art-mocha-rosetta', 1200, 1600, [640, 480], 'A latte with a rosetta poured in a mocha.', 'Mocha rosetta.', ['rosettas']),
  photo('latte-art-pumpkin', 1200, 1600, [640, 480], 'A latte with a pumpkin drawn in the foam.', 'Pumpkin.', ['faces']),
  photo('latte-art-rosetta-beige-mug-in-hand', 1200, 1600, [640, 480], 'A latte with a rosetta poured in the foam, beige mug, held in hand.', 'Rosetta, beige mug, held in hand.', ['rosettas']),
  photo('latte-art-rosetta-dark-mug-desk-biscotti', 1200, 1600, [640, 480], 'A latte with a rosetta poured in the foam, dark mug at my desk, biscotti alongside.', 'Rosetta, dark mug at my desk, biscotti alongside.', ['rosettas']),
  photo('latte-art-rosetta-dark-mug-desk', 1200, 1600, [640, 480], 'A latte with a rosetta poured in the foam, dark mug, at my desk.', 'Rosetta, dark mug, at my desk.', ['rosettas']),
  photo('latte-art-rosetta-dark-mug-espresso-station', 1200, 1600, [640, 480], 'A latte with a rosetta poured in the foam, dark mug at the espresso station.', 'Rosetta, dark mug at the espresso station.', ['rosettas']),
  photo('latte-art-rosetta-in-hand', 1200, 1600, [640, 480], 'A latte with a rosetta poured in the foam, held in hand.', 'Rosetta, held in hand.', ['rosettas']),
  photo('latte-art-rosetta-small-hearts', 1200, 1600, [640, 480], 'A latte with a rosetta with small hearts in the foam.', 'Rosetta with small hearts.', ['rosettas']),
  photo('latte-art-rosetta-white-mug-countertop-toast', 1200, 1600, [640, 480], 'A latte with a rosetta poured in the foam, white mug on the countertop, toast alongside.', 'Rosetta, white mug on the countertop, toast alongside.', ['rosettas']),
  photo('latte-art-sad-face-toast-desk', 1600, 1200, [640, 640], 'A latte with a sad face drawn in the foam, with toast, at my desk.', 'Sad face, with toast, at my desk.', ['faces']),
  photo('latte-art-smiley-face-blue-glass', 1600, 1200, [640, 640], 'A latte with a smiley face drawn in the foam, in a blue glass.', 'Smiley face, in a blue glass.', ['faces']),
  photo('latte-art-smiley-face-blue-mug-in-hand', 1200, 1600, [640, 480], 'A latte with a smiley face drawn in the foam, blue mug, held in hand.', 'Smiley face, blue mug, held in hand.', ['faces']),
  photo('latte-art-smiley-face-brazos-mug-desk', 1200, 1600, [640, 480], 'A latte with a smiley face drawn in the foam, Brazos mug, at my desk.', 'Smiley face, Brazos mug, at my desk.', ['faces']),
  photo('latte-art-smiley-face-desk-toast', 1600, 1200, [640, 640], 'A latte with a smiley face drawn in the foam, at my desk, toast alongside.', 'Smiley face, at my desk, toast alongside.', ['faces']),
  photo('latte-art-smiley-face-espresso-bar', 1200, 1600, [640, 480], 'A latte with a smiley face drawn in the foam, at the espresso bar.', 'Smiley face, at the espresso bar.', ['faces']),
  photo('latte-art-smiley-face-kitchen-in-hand', 859, 1600, [640, 344], 'A latte with a smiley face drawn in the foam, held in hand, in the kitchen.', 'Smiley face, held in hand, in the kitchen.', ['faces']),
  photo('latte-art-smiley-face-living-room-in-hand', 1200, 1600, [640, 480], 'A latte with a smiley face drawn in the foam, held in hand, in the living room.', 'Smiley face, held in hand, in the living room.', ['faces']),
  photo('latte-art-smiley-face-white-mug-in-hand', 1200, 1600, [640, 480], 'A latte with a smiley face drawn in the foam, white mug, held in hand.', 'Smiley face, white mug, held in hand.', ['faces']),
  photo('latte-art-smiley-glass-espresso-station', 1200, 1600, [640, 480], 'A latte with a smiley drawn in the foam, in a glass at the espresso station.', 'Smiley, in a glass at the espresso station.', ['faces']),
  photo('latte-art-smiley-swirl-white-mug-dark-room', 1200, 1600, [640, 480], 'A latte with a smiley swirl in the foam, white mug, in a dark room.', 'Smiley swirl, white mug, in a dark room.', ['faces']),
  photo('latte-art-smiley-toast-desk', 1200, 1600, [640, 480], 'A latte with a smiley drawn in the foam, with toast, at my desk.', 'Smiley, with toast, at my desk.', ['faces']),
  photo('latte-art-snoopy-blorp', 1200, 1600, [640, 480], 'Snoopy latte art: Snoopy under two hearts with the word Blorp, drawn in the foam of a stoneware mug.', 'Snoopy blorp.', ['snoopy']),
  photo('latte-art-snoopy-flower-white-mug', 1200, 1600, [640, 480], 'Snoopy latte art: Snoopy smelling a flower beside a heart, in a white mug in front of Pokémon figures.', 'Snoopy with a flower, in a white mug.', ['snoopy']),
  photo('latte-art-snoopy-flower', 1200, 1600, [640, 480], 'Snoopy latte art: Snoopy holding a flower beside a heart, on a desk with a Cinnamoroll plush and Pokémon figures.', 'Snoopy with a flower.', ['snoopy']),
  photo('latte-art-snoopy-hearts-dark-mug-desk', 1200, 1600, [640, 480], 'Snoopy latte art: Snoopy with a heart on each side, in a dark mug at my desk.', 'Snoopy with hearts, dark mug, at my desk.', ['snoopy']),
  photo('latte-art-snoopy-stars-closeup', 1200, 1600, [640, 480], 'Snoopy latte art: Snoopy surrounded by stars in the foam, seen close up.', 'Snoopy under the stars, close up.', ['snoopy']),
  photo('latte-art-snoopy-tie', 1200, 1600, [640, 480], 'Snoopy latte art: a serious Snoopy in a tie, drawn in dark crema on white foam.', 'Snoopy in a tie.', ['snoopy']),
  photo('latte-art-snoopy', 1200, 1600, [640, 480], 'Snoopy latte art: Snoopy beside a big heart, in a stoneware mug held in one hand.', 'Snoopy.', ['snoopy']),
  photo('latte-art-swirl-brazos-mug-desk', 1200, 1600, [640, 480], 'A latte with a swirl poured in the foam, Brazos mug, at my desk.', 'Swirl, Brazos mug, at my desk.'),
  photo('latte-art-swirl-dark-mug-desk', 1200, 1600, [640, 480], 'A latte with a swirl poured in the foam, dark mug, at my desk.', 'Swirl, dark mug, at my desk.'),
  photo('latte-art-swirl-dark-mug-hallway', 900, 1600, [640, 360], 'A latte with a swirl poured in the foam, dark mug, in the hallway.', 'Swirl, dark mug, in the hallway.'),
  photo('latte-art-swirl-face-blue-mug', 1200, 1600, [640, 480], 'A latte with a swirl face in the foam, in a blue mug.', 'Swirl face, in a blue mug.', ['faces']),
  photo('latte-art-swirl-face-dark-mug-dog', 1200, 1600, [640, 480], 'A latte with a swirl face in the foam, dark mug, with the dog.', 'Swirl face, dark mug, with the dog.', ['faces']),
  photo('latte-art-swirl-face-white-mug-in-hand', 1200, 1600, [640, 480], 'A latte with a swirl face in the foam, white mug, held in hand.', 'Swirl face, white mug, held in hand.', ['faces']),
  photo('latte-art-swirl-mug-living-room', 1200, 1600, [640, 480], 'A latte with a swirl poured in the foam, in the living room.', 'Swirl, in the living room.'),
  photo('latte-art-swirl-toast-countertop', 1200, 1600, [640, 480], 'A latte with a swirl poured in the foam, with toast, on the countertop.', 'Swirl, with toast, on the countertop.'),
  photo('latte-art-swirl-toast-desk', 1600, 1200, [640, 640], 'A latte with a swirl poured in the foam, with toast, at my desk.', 'Swirl, with toast, at my desk.'),
  photo('latte-art-three-hearts-desk', 1600, 1200, [640, 640], 'A latte with three hearts poured in the foam, at my desk.', 'Three hearts, at my desk.', ['rosettas']),
  photo('latte-art-tulip-beige-mug-in-hand', 1200, 1600, [640, 480], 'A latte with a tulip poured in the foam, beige mug, held in hand.', 'Tulip, beige mug, held in hand.', ['rosettas']),
  photo('latte-art-tulip-blue-mug-closeup', 1200, 1600, [640, 480], 'A latte with a tulip poured in the foam, blue mug, close up.', 'Tulip, blue mug, close up.', ['rosettas']),
  photo('latte-art-tulip-dark-mug', 1200, 1600, [640, 480], 'A latte with a tulip poured in the foam, in a dark mug.', 'Tulip, in a dark mug.', ['rosettas']),
  photo('latte-art-tulip-desk-monitors', 1200, 1600, [640, 480], 'A latte with a tulip poured in the foam, at my desk, monitors behind.', 'Tulip, at my desk, monitors behind.', ['rosettas']),
  photo('latte-art-tulip-face-white-mug-desk', 1600, 1200, [640, 640], 'A latte with a tulip with a face in the foam, white mug, at my desk.', 'Tulip face, white mug, at my desk.', ['rosettas', 'faces']),
  photo('latte-art-tulip-heart-white-mug-in-hand', 1200, 1600, [640, 480], 'A latte with a tulip heart poured in the foam, white mug, held in hand.', 'Tulip heart, white mug, held in hand.', ['rosettas']),
  photo('latte-art-tulip-in-hand', 1200, 1600, [640, 480], 'A latte with a tulip poured in the foam, held in hand.', 'Tulip, held in hand.', ['rosettas']),
  photo('latte-art-tulip-toast-desk-overhead', 1200, 1600, [640, 480], 'A latte with a tulip poured in the foam, with toast at my desk, from overhead.', 'Tulip, with toast at my desk, from overhead.', ['rosettas']),
];

/** The cups that stand larger on the counter, spread so every filter gets one or two. */
export const COFFEE_FAVOURITES: ReadonlySet<string> = new Set([
  'latte-rosetta-doorway',
  'latte-rosetta',
  'latte-art-bear-face-blue-mug',
  'latte-art-ghost-figure-blue-mug',
  'latte-art-heart-snoopy-mug-toast',
  'latte-art-rosetta-in-hand',
  'latte-art-smiley-face-white-mug-in-hand',
  'latte-art-swirl-face-dark-mug-dog',
]);

/** The cups with Snoopy drawn in the foam. One more has him on the mug instead. */
export const SNOOPY_LATTES = COFFEE_PHOTOS.filter((photo) => photo.alt.startsWith('Snoopy latte art'));
