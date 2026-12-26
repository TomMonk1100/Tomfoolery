/**
 * What can stand next to Tom on /height. Every height is in inches. Pictures are
 * made at true proportions by assets/studio/heights.py, unless noted.
 */
export interface Thing {
  readonly id: string;
  readonly name: string;
  /** Under the thing in the painting, where there is little room. */
  readonly short: string;
  /** How it reads in a sentence: "a giraffe". */
  readonly a: string;
  /** For the small ones, which are counted in stacks. */
  readonly many?: string;
  /** From the ground to the very top of the picture. */
  readonly tall: number;
  /** The size people know it by, where that isn't the top. */
  readonly known?: number;
  readonly note?: string;
  readonly src: string;
  readonly thumb?: string;
  readonly size: readonly [width: number, height: number];
  /** So long that everybody else stands in front of it. */
  readonly behind?: boolean;
  /** What the board says about it, where a plain comparison would miss the point. */
  readonly says?: (size: (inches: number) => string) => string;
}

/** Elbow to fingertip. Hezekiah's tunnel in Jerusalem, 1,200 of them long, puts it at 17.5 inches. */
export const CUBIT = 17.5;
const SPAN = CUBIT / 2;
/** Goliath's spear reaches past the head, which is where height stops. */
const SPEAR = 1.35;

export const TOM = 80;

const made = (id: string, width: number, height: number) =>
  ({ src: `/images/heights/${id}.webp`, thumb: `/images/heights/${id}-s.webp`, size: [width, height] }) as const;

const BIBLE: readonly Thing[] = [
  { id: 'goliath', name: 'Goliath', short: 'Goliath', a: 'Goliath', tall: (6 * CUBIT + SPAN) * SPEAR, known: 6 * CUBIT + SPAN, ...made('goliath', 439, 1181), says: (size) => `Goliath was six cubits and a span, ${size(6 * CUBIT + SPAN - TOM)} more than me.` },
  { id: 'covenant', name: 'Ark of the covenant', short: 'Ark', a: 'the ark of the covenant', tall: 52.4, known: Math.round(1.5 * CUBIT), note: 'chest', ...made('covenant', 803, 470), says: () => 'The gold chest that held the Ten Commandments. The chest part comes up to my knees.' },
  { id: 'boaz', name: 'Boaz, a temple pillar', short: 'Pillar', a: 'Boaz', tall: Math.floor(23 * CUBIT), ...made('boaz', 308, 1166), says: () => 'Boaz is a pillar. Two copper ones stood at the front of Solomon’s temple, and each had a name. The other was Jachin.' },
  { id: 'ark', name: 'Noah’s ark', short: 'Noah’s ark', a: 'Noah’s ark', tall: 30 * CUBIT, known: 300 * CUBIT, note: 'length', behind: true, ...made('ark', 2386, 234), says: (size) => `Noah’s ark was ${size(300 * CUBIT)} long and ${size(30 * CUBIT)} high. Lying down head to toe, it takes 66 of me to match it.` },
  { id: 'image', name: 'Nebuchadnezzar’s image', short: 'Image', a: 'Nebuchadnezzar’s image', tall: 60 * CUBIT, ...made('image', 149, 1177), says: () => 'The gold image the king of Babylon told everybody to bow to. Three men wouldn’t. It was 13 of me tall.' },
];

const drawn = (id: string, width: number) =>
  ({ src: `/images/heights/${id}.svg`, size: [width, 100] }) as const;

const EVERYDAY: readonly Thing[] = [
  { id: 'cart', name: 'Literature cart', short: 'Cart', a: 'a literature cart', tall: 56.75, ...made('cart', 341, 1178), says: () => 'With its sign on, it comes up to my chest. Over 420,000 have been sent out.' },
  { id: 'apple', name: 'Apple', short: 'Apple', a: 'an apple', many: 'apples', tall: 3, ...drawn('apple', 94) },
  { id: 'door', name: 'Front door', short: 'Door', a: 'a standard door', tall: 80, ...made('door', 448, 1178) },
  { id: 'fridge', name: 'Fridge', short: 'Fridge', a: 'a fridge', tall: 66, ...made('fridge', 669, 1178) },
  { id: 'stop', name: 'Stop sign', short: 'Sign', a: 'a stop sign in town', tall: 114, ...made('stop', 298, 1178) },
  { id: 'hoop', name: 'Basketball hoop', short: 'Hoop', a: 'a basketball rim', tall: 156, known: 120, note: 'rim at', ...made('hoop', 499, 1178) },
  { id: 'cone', name: 'Traffic cone', short: 'Cone', a: 'a traffic cone', tall: 28, src: '/images/roadwork/cone.webp', size: [206, 302] },
  { id: 'mug', name: 'Coffee mug', short: 'Mug', a: 'a coffee mug', many: 'coffee mugs', tall: 4, ...made('mug', 718, 608) },
  { id: 'card', name: 'Pokémon card', short: 'Card', a: 'a Pokémon card', many: 'Pokémon cards', tall: 3.5, ...made('card', 460, 642) },
  { id: 'pencil', name: 'Pencil', short: 'Pencil', a: 'a pencil', many: 'pencils', tall: 7.5, ...made('pencil', 86, 900) },
];

const ANIMALS: readonly Thing[] = [
  { id: 'scout', name: 'Scout', short: 'Scout', a: 'Scout', tall: 28, note: 'about', src: '/images/cutouts/pet-scout.webp', size: [760, 553] },
  { id: 'theo', name: 'Theo, lying down', short: 'Theo', a: 'Theo', tall: 10, note: 'about', src: '/images/cutouts/pet-theo.webp', size: [334, 242] },
  { id: 'mouse', name: 'House mouse', short: 'Mouse', a: 'a mouse', many: 'mice', tall: 2, note: 'about', ...drawn('mouse', 242) },
  { id: 'rabbit', name: 'Lionhead rabbit', short: 'Rabbit', a: 'a rabbit', many: 'rabbits', tall: 10, note: 'about', ...drawn('rabbit', 112) },
  { id: 'duck', name: 'Mallard', short: 'Mallard', a: 'a mallard', many: 'mallards', tall: 16, note: 'about', ...drawn('duck', 142) },
  { id: 'capybara', name: 'Capybara', short: 'Capybara', a: 'a capybara', tall: 28, note: 'about', ...drawn('capybara', 172) },
  { id: 'penguin', name: 'Emperor penguin', short: 'Penguin', a: 'an emperor penguin', tall: 37, note: 'about', ...made('penguin', 546, 1185), says: (size) => `Standing, it comes up to my hands. The ${size(45)} you read about is from beak to tail.` },
  { id: 'ostrich', name: 'Ostrich', short: 'Ostrich', a: 'an ostrich', tall: 96, note: 'about', ...drawn('ostrich', 62) },
  { id: 'elephant', name: 'African elephant', short: 'Elephant', a: 'an African elephant', tall: 120, note: 'about', ...drawn('elephant', 169) },
  { id: 'giraffe', name: 'Giraffe', short: 'Giraffe', a: 'a tall giraffe', tall: 216, ...made('giraffe', 700, 1178) },
];

const GIANTS: readonly Thing[] = [
  { id: 'lander', name: 'Moon lander', short: 'Lander', a: 'the Apollo moon lander', tall: 275, src: '/images/home/ship.webp', size: [502, 653] },
  { id: 'windmill', name: 'Ranch windmill', short: 'Windmill', a: 'a ranch windmill', tall: 444, ...made('windmill', 420, 1178) },
  { id: 'saturn', name: 'Saturn V rocket', short: 'Rocket', a: 'the Saturn V rocket', tall: 4356, ...made('saturn', 153, 1177) },
];

export const SHELVES = [
  { name: 'Bible', things: BIBLE },
  { name: 'Animals', things: ANIMALS },
  { name: 'Everyday', things: EVERYDAY },
  { name: 'Giants', things: GIANTS },
] as const;

export const THINGS: readonly Thing[] = SHELVES.flatMap(({ things }) => things);

export const STACKS = THINGS.filter(({ many }) => many).sort((a, b) => a.tall - b.tall);

/** Lineups worth seeing, ready made. */
export const SCENES = [
  { name: 'Apples & mice', things: ['apple', 'mouse'], stack: true, says: 'I’m 40 mice tall. The tricky part is getting them to hold still.' },
  { name: 'Facing Goliath', things: ['goliath', 'door'], says: 'A front door is just my height. It would only come up to Goliath’s chest.' },
  { name: 'Noah’s ark', things: ['ark', 'giraffe', 'saturn'], says: 'Noah’s ark was longer than the moon rocket is tall. That tiny first figure is me.' },
  { name: 'Solomon’s temple', things: ['covenant', 'boaz'], says: 'The pillar is Boaz, one of two at the front of the temple. The ark of the covenant, a gold chest, was kept inside.' },
  { name: 'Out witnessing', things: ['cart', 'door'], says: 'One for the sidewalk, and one for knocking on.' },
] as const;
