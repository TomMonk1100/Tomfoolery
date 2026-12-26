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
  /** The height people know it by, where that isn't the top. */
  readonly known?: number;
  readonly note?: string;
  readonly src: string;
  readonly thumb?: string;
  readonly size: readonly [width: number, height: number];
}

export const TOM = 80;

const made = (id: string, width: number, height: number) =>
  ({ src: `/images/heights/${id}.webp`, thumb: `/images/heights/${id}-s.webp`, size: [width, height] }) as const;

export const THINGS: readonly Thing[] = [
  { id: 'card', name: 'Pokémon card', short: 'Card', a: 'a Pokémon card', many: 'Pokémon cards', tall: 3.5, ...made('card', 460, 642) },
  { id: 'mug', name: 'Coffee mug', short: 'Mug', a: 'a coffee mug', many: 'coffee mugs', tall: 4, ...made('mug', 741, 622) },
  { id: 'pencil', name: 'Pencil', short: 'Pencil', a: 'a pencil', many: 'pencils', tall: 7.5, ...made('pencil', 86, 900) },
  { id: 'theo', name: 'Theo, lying down', short: 'Theo', a: 'Theo', tall: 10, note: 'about', src: '/images/cutouts/pet-theo.webp', size: [334, 242] },
  { id: 'cone', name: 'Traffic cone', short: 'Cone', a: 'a traffic cone', tall: 28, src: '/images/roadwork/cone.webp', size: [206, 302] },
  { id: 'scout', name: 'Scout', short: 'Scout', a: 'Scout', tall: 28, note: 'about', src: '/images/cutouts/pet-scout.webp', size: [760, 553] },
  { id: 'penguin', name: 'Emperor penguin', short: 'Penguin', a: 'an emperor penguin', tall: 45, ...made('penguin', 601, 1018) },
  { id: 'fridge', name: 'Fridge', short: 'Fridge', a: 'a fridge', tall: 66, ...made('fridge', 464, 1020) },
  { id: 'door', name: 'Front door', short: 'Door', a: 'a standard door', tall: 80, ...made('door', 409, 1020) },
  { id: 'stop', name: 'Stop sign', short: 'Sign', a: 'a stop sign in town', tall: 114, ...made('stop', 270, 1020) },
  { id: 'hoop', name: 'Basketball hoop', short: 'Hoop', a: 'a basketball rim', tall: 156, known: 120, note: 'rim at', ...made('hoop', 471, 1020) },
  { id: 'giraffe', name: 'Giraffe', short: 'Giraffe', a: 'a tall giraffe', tall: 216, ...made('giraffe', 607, 1020) },
  { id: 'lander', name: 'Moon lander', short: 'Lander', a: 'the Apollo moon lander', tall: 275, src: '/images/home/ship.webp', size: [502, 653] },
  { id: 'windmill', name: 'Ranch windmill', short: 'Windmill', a: 'a ranch windmill', tall: 444, ...made('windmill', 339, 1020) },
  { id: 'saturn', name: 'Saturn V rocket', short: 'Rocket', a: 'the Saturn V rocket', tall: 4356, ...made('saturn', 134, 1019) },
];
