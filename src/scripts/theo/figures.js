/**
 * Who is on Theo's shelves. `at` is whose shelf they live on and where; `boxed`
 * names the series of the blind box they come in; `tall` is how high they stand,
 * in the room's units. The models are sculpted in assets/theo/figures. The Snoopy
 * stands are Tom's own drawings, cut out: see DESIGN.md for why nobody models
 * Snoopy here.
 */
export const TALL = 0.34;
/** The girls are long in the leg, so they stand a little taller. */
const GIRL = { tall: 0.4 }, TINY = { tall: 0.36 };
export const SERIES = {
  light: { name: 'Nightlights', line: 'They glow when you’re not looking.', colors: ['#1d2a4d', '#3d6a78', '#c9f5c0'], hero: 'sip' },
  band: { name: 'The Jalapeños', line: 'Four girls. One van. No map.', colors: ['#ff5f8f', '#ffb03a', '#2a1626'], hero: 'serrana' },
  off: { name: 'Day Off', line: 'Same four girls. Nowhere to be.', colors: ['#7fb0b8', '#f6d3a2', '#33264a'], hero: 'poblana-off' },
  tiny: { name: 'Tiny Theos', line: 'One cat. Six problems.', colors: ['#2c3f66', '#d98c5f', '#1d1922'], hero: 'toast' },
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
  f('leaf', 'light', 'The one under the leaf', 'It isn’t raining. He’s being careful.', ['jungle', 0], { tall: 0.36 }),
  f('moon', 'light', 'The one on the moon', 'Says the view of Texas is better from up there.', ['thread', 0], { boxed: true, tall: 0.38 }),
  f('yarn', 'light', 'The one with the yarn', 'He was only going to hold it for a minute.', ['chair', 0], { boxed: true }),
  f('serrana', 'band', 'Serrana, vocals', 'She’s the quiet one.', ['shelf', 0], GIRL),
  f('poblana', 'band', 'Poblana, guitar', 'Knows four chords and one is made up.', ['shelf', 1], GIRL),
  f('cayenne', 'band', 'Cayenne, drums', 'The neighbors know her by name.', ['shelf', 2], { ...GIRL, boxed: true }),
  f('habanera', 'band', 'Habanera, bass', 'Hasn’t blinked since the first show.', ['shelf', 3], { ...GIRL, boxed: true }),
  f('serrana-off', 'off', 'Serrana, before coffee', 'Don’t talk to her until the mug is empty.', ['shelf', 4], GIRL),
  f('poblana-off', 'off', 'Poblana and somebody', 'He let her pick him up. That never happens.', ['shelf', 5], { ...GIRL, boxed: true }),
  f('cayenne-off', 'off', 'Cayenne, out front', 'She landed it once. Nobody saw.', ['shelf', 6], { ...GIRL, boxed: true }),
  f('habanera-off', 'off', 'Habanera, side B', 'She came home with one record. It was four.', ['shelf', 7], { ...GIRL, boxed: true }),
  f('roadie', 'off', 'Theo, the roadie', 'All access. He mostly uses the kitchen.', ['ledge', 4], { boxed: true, secret: true, tall: 0.42 }),
  f('cactus', 'odds', 'A cactus in a hat', 'Not from around here, he says. In that hat.', ['sill', -1], { tall: 0.36 }),
  f('rocket', 'odds', 'A very small rocket', 'Lands better than I do.', ['crate', 0], { tall: 0.36 }),
  f('jack', 'odds', 'A pocket pumpjack', 'Nods at everything. Great listener.', ['table', 1], { boxed: true, tall: 0.36 }),
  f('gold', 'odds', 'Theo, in gold', 'There’s only one of these. He’s unbearable about it.', ['clock', 0], { boxed: true, secret: true, tall: 0.36 }),
  f('toast', 'tiny', 'Theo, on toast', 'He got in there himself.', ['west', 1], TINY),
  f('boxed', 'tiny', 'Theo, delivered', 'It was addressed to me. Doesn’t matter now.', ['west', 3], { ...TINY, boxed: true }),
  f('ghost', 'tiny', 'Not Theo', 'We have no idea who that is.', ['west', 0], { ...TINY, boxed: true }),
  f('astro', 'tiny', 'Theo, mission specialist', 'His job is to knock things off the console.', ['west', 2], { ...TINY, boxed: true }),
  f('cowboy', 'tiny', 'Sheriff Theo', 'The town is about four feet wide.', ['west', 4], { ...TINY, boxed: true }),
  f('crumb', 'tiny', 'Theo and Crumb', 'Off to fight crime. Mostly dust.', ['west', 5], { ...TINY, boxed: true, secret: true }),
  ...[['strawberry', 'Snoopy, as a strawberry'], ['scooter', 'Snoopy on a scooter'], ['star-bouquet', 'Snoopy with stars'], ['orange-hat', 'Snoopy in the orange hat'], ['for-you', 'Snoopy, for you'], ['golfer', 'Snoopy at the golf course']].map(([id, name], i) => f(id, 'mine', name, 'One of my own drawings, cut out in acrylic.', i < 4 ? ['ledge', i] : i === 4 ? ['table', 0] : ['sill', 7], { drawing: `/images/cutouts/snoopy-${id}.webp`, tall: 0.44 })),
];
/** Their portraits, six to a row, in public/theo/figures/cast.webp. */
export const PORTRAITS = { src: '/theo/figures/cast.webp', across: 6, down: 5, order: 'sip hug flip nap mug read chin leaf moon yarn serrana poblana cayenne habanera serrana-off poblana-off cayenne-off habanera-off roadie cactus rocket jack gold toast ghost astro cowboy boxed crumb'.split(' ') };
