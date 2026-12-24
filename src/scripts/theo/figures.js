/**
 * Who is on Theo's shelves. `at` is whose shelf they live on and where; `boxed`
 * names the series of the blind box they come in; `tall` is how high they stand,
 * in the room's units. The models are sculpted in assets/theo/figures. The Snoopy
 * stands are Tom's own drawings, cut out: see DESIGN.md for why nobody models
 * Snoopy here.
 */
export const TALL = 0.34;
export const SERIES = {
  light: { name: 'Nightlights', line: 'They glow when you’re not looking.', colors: ['#1d2a4d', '#3d6a78', '#c9f5c0'], hero: 'sip' },
  band: { name: 'The Jalapeños', line: 'Four girls. One van. No map.', colors: ['#ff5f8f', '#ffb03a', '#2a1626'], hero: 'serrana' },
  odds: { name: 'Odds & Ends', line: 'Small things from around here.', colors: ['#e06a3c', '#f7cf7e', '#3a2030'], hero: 'cactus' },
};
const f = (id, series, name, note, at, o) => ({ id, series, name, note, at, ...o });
export const FIGURES = [
  f('sip', 'light', 'The one with the coffee', 'Says it’s decaf. It isn’t decaf.', ['sill', 0]),
  f('hug', 'light', 'The one with the star', 'Found it on the floor. Won’t be giving it back.', ['sill', 2]),
  f('flip', 'light', 'The one upside down', 'He says the room makes more sense this way.', ['sill', 4]),
  f('nap', 'light', 'The one who is asleep', 'Do not disturb. Theo disturbs him.', ['sill', 6]),
  f('mug', 'light', 'The one in the mug', 'He was here first. The coffee can wait.', ['sill', 1], { boxed: true }),
  f('read', 'light', 'The one with the book', 'He’s on chapter two. He has been since spring.', ['sill', 3], { boxed: true }),
  f('chin', 'light', 'The one watching you', 'He’d like to know what you’re working on.', ['sill', 5], { boxed: true }),
  f('serrana', 'band', 'Serrana, vocals', 'She’s the quiet one.', ['shelf', 1]),
  f('poblana', 'band', 'Poblana, guitar', 'Knows four chords and one is made up.', ['shelf', 2]),
  f('cayenne', 'band', 'Cayenne, drums', 'The neighbors know her by name.', ['shelf', 3], { boxed: true }),
  f('habanera', 'band', 'Habanera, bass', 'Hasn’t blinked since the first show.', ['shelf', 4], { boxed: true }),
  f('cactus', 'odds', 'A cactus in a hat', 'Not from around here, he says. In that hat.', ['shelf', 0], { tall: 0.36 }),
  f('rocket', 'odds', 'A very small rocket', 'Lands better than I do.', ['crate', 0], { tall: 0.36 }),
  f('jack', 'odds', 'A pocket pumpjack', 'Nods at everything. Great listener.', ['table', 1], { boxed: true, tall: 0.36 }),
  f('gold', 'odds', 'Theo, in gold', 'There’s only one of these. He’s unbearable about it.', ['clock', 0], { boxed: true, secret: true, tall: 0.36 }),
  ...[['strawberry', 'Snoopy, as a strawberry'], ['scooter', 'Snoopy on a scooter'], ['star-bouquet', 'Snoopy with stars'], ['orange-hat', 'Snoopy in the orange hat'], ['for-you', 'Snoopy, for you'], ['golfer', 'Snoopy at the golf course']].map(([id, name], i) => f(id, 'mine', name, 'One of my own drawings, cut out in acrylic.', i < 4 ? ['ledge', i] : i === 4 ? ['table', 0] : ['sill', 7], { drawing: `/images/cutouts/snoopy-${id}.webp`, tall: 0.44 })),
];
/** Their portraits, five to a row, in public/theo/figures/cast.webp. */
export const PORTRAITS = { src: '/theo/figures/cast.webp', across: 5, down: 3, order: FIGURES.filter((x) => !x.drawing).map((x) => x.id) };
