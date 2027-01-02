import type { PartDef } from './types';
type Row = [id: string, name: string, cls: PartDef['class'], rarity: PartDef['rarity'], w: 1 | 2, h: 1 | 2, mass: number, cost: number, mods: PartDef['mods'], text: string, hot?: PartDef['mods'], hotText?: string, behavior?: string];
const ROWS: Row[] = [
  ['core', 'The Bell', 'cabin', 'common', 1, 1, 4, 0, { fuel: 40, seats: 1 }, 'You sit here, with the Ember. It cannot be moved or sold.'],
  // Engines: nothing may sit below one
  ['stub', 'Stub Engine', 'engine', 'common', 1, 1, 3, 40, { thrust: 2500, burn: 11 }, 'Honest push.', { thrust: 600 }, 'Pushes a quarter harder.'],
  ['whisper', 'Whisper Jet', 'engine', 'common', 1, 1, 2, 45, { thrust: 1700, burn: 6 }, 'Weak, light and thrifty.', { burn: -3 }, 'Burns half as much.'],
  ['twin', 'Twin Bell', 'engine', 'uncommon', 2, 1, 5, 80, { thrust: 4600, burn: 17 }, 'Two engines on one mount.', { burn: -6 }, 'Burns a third less.'],
  ['jalapeno', 'Jalapeño Injector', 'engine', 'rare', 1, 1, 3, 115, { thrust: 3400, burn: 15, plumeX: 1.5, dmgX: 1.2 }, 'Green flame, and hot sauce in the guns: they hit harder.', { dmgX: 1.2 }, 'Harder again.'],
  ['noodle', 'Spaghetti Engine', 'engine', 'rare', 1, 1, 3, 110, { thrust: 2600, burn: 12 }, 'The exhaust is noodles. They pile up and make bad ground soft.', { thrust: 500 }, 'More sauce, more push.', 'noodles'],
  ['hole', 'Pocket Black Hole', 'engine', 'legendary', 1, 2, 7, 210, { thrust: 5200, burn: 13 }, 'Burns nothing below a quarter tank.', { thrust: 1200 }, 'Pulls harder.', 'free-below-quarter'],
  // Tanks
  ['tank', 'Glass Tank', 'tank', 'common', 1, 1, 2, 35, { fuel: 60 }, 'Sixty more fuel.', { fuel: 30 }, 'Thirty more again.'],
  ['tall-tank', 'Tall Tank', 'tank', 'uncommon', 1, 2, 3, 70, { fuel: 130 }, 'Two cells of fuel for less weight.', { regen: 2 }, 'Slowly refills while you coast.'],
  ['scoop', 'Star Scoop', 'tank', 'uncommon', 1, 1, 2, 75, { fuel: 30, regen: 3 }, 'Refills while the engine is off.', { regen: 3 }, 'Refills twice as fast.'],
  // Boilers: whatever touches one runs hot
  ['boiler', 'Pot Boiler', 'boiler', 'common', 1, 1, 3, 45, {}, 'Every part touching it runs hot.'],
  ['tall-boiler', 'Stack Boiler', 'boiler', 'uncommon', 1, 2, 4, 85, {}, 'Two cells tall, so it touches more parts.'],
  ['star-boiler', 'Captive Star', 'boiler', 'legendary', 1, 1, 4, 200, {}, 'Heats parts at its corners too.'],
  // Legs: only count while nothing hangs lower than they do
  ['leg', 'Spring Leg', 'leg', 'common', 1, 1, 1, 25, { legs: 1 }, 'Softens a landing. Wider apart is steadier.', { speedTol: 6 }, 'Steam pistons take more of the hit.'],
  ['claw', 'Claw Foot', 'leg', 'uncommon', 1, 1, 2, 60, { legs: 1, angleTol: 0.06 }, 'Forgives a crooked landing.', { angleTol: 0.06 }, 'Forgives even more.'],
  ['skate', 'Rocket Skate', 'leg', 'rare', 1, 1, 1, 100, { legs: 1 }, 'Too fast but level? You slide to a stop.', { speedTol: 8 }, 'Slides from higher speeds.', 'skate'],
  ['gecko', 'Gecko Foot', 'leg', 'rare', 1, 1, 2, 105, { legs: 1 }, 'Once a flight, land on bare ground and dig for scrap.', {}, 'Twice a flight.', 'gecko'],
  // Cabins
  ['cot', 'Spare Cot', 'cabin', 'common', 1, 1, 2, 30, { seats: 1 }, 'Room for one more.', { armor: 1 }, 'Warm walls: one free hit each flight.'],
  ['bunks', 'Bunk Car', 'cabin', 'uncommon', 2, 1, 3, 65, { seats: 3 }, 'Room for three.', { scrapX: 1.2 }, 'Grateful people tip better.'],
  ['diner', 'Diner Booth', 'cabin', 'rare', 2, 1, 4, 100, { seats: 2 }, 'Everyone you pick up fills the tank by 20.', {}, 'By 40 instead.', 'diner'],
  // Weapons aim and fire on their own
  ['pepper', 'Pepper Gun', 'weapon', 'common', 1, 1, 2, 45, {}, 'Finds the nearest Hush and peppers it.', {}, 'Fires almost twice as fast.', 'pepper'],
  ['arc', 'Arc Lamp', 'weapon', 'common', 1, 1, 2, 50, {}, 'Short, strong lightning. It never misses.', {}, 'Strikes twice as often.', 'arc'],
  ['rivet', 'Rivet Gun', 'weapon', 'uncommon', 1, 1, 3, 75, {}, 'One heavy slug at the toughest Hush in sight.', {}, 'Slugs go through everything in line.', 'rivet'],
  ['rocket', 'Bottle Rockets', 'weapon', 'rare', 1, 1, 3, 115, {}, 'Three rockets that chase, then burst.', {}, 'Five rockets.', 'rocket'],
  ['bees', 'Brass Bees', 'weapon', 'rare', 1, 1, 2, 115, {}, 'Two clockwork bees block shots and sting.', {}, 'Four bees.', 'bees'],
  ['tesla', 'Chain Coil', 'weapon', 'rare', 1, 2, 4, 120, {}, 'Lightning that jumps from Hush to Hush.', {}, 'Jumps three more times.', 'tesla'],
  ['bell', 'Dinner Bell', 'weapon', 'epic', 1, 1, 4, 155, {}, 'Every landing rings out and hurts everything near.', {}, 'Rings on a perfect landing twice.', 'bell'],
  // Armor
  ['plate', 'Boiler Plate', 'armor', 'common', 1, 1, 3, 40, { armor: 1 }, 'One free hit each flight.', { speedTol: 4 }, 'Shrugs off harder landings.'],
  ['bubble', 'Bubble Wrap', 'armor', 'rare', 1, 1, 1, 95, { windX: 1.15 }, 'Once a flight, a crash becomes a bounce.', {}, 'Twice a flight.', 'bubble'],
  ['deflector', 'Lodestone', 'armor', 'uncommon', 1, 1, 2, 70, {}, 'Shots curve away from you.', {}, 'And back at whoever fired.', 'deflector'],
  ['ram', 'Brass Ram', 'armor', 'uncommon', 1, 1, 3, 70, {}, 'Your dash hits twice as hard.', { armor: 1 }, 'And one free hit each flight.', 'ram'],
  // Utility
  ['coil', 'Long Dash', 'utility', 'uncommon', 1, 1, 2, 80, {}, 'Your dash goes twice as far.', {}, 'And hits half again as hard.', 'coil'],
  ['belt', 'Ammo Belt', 'utility', 'common', 1, 1, 1, 40, { gunX: 1.25 }, 'Every gun fires a quarter faster.', { gunX: 1.25 }, 'And a quarter faster again.'],
  ['lens', 'Burning Glass', 'utility', 'rare', 1, 1, 1, 105, { dmgX: 1.4 }, 'Every gun hits much harder.', { dmgX: 1.25 }, 'Harder still.'],
  ['spring', 'Second Wind', 'utility', 'rare', 1, 1, 1, 100, {}, 'You can dash twice before landing.', {}, 'Three times.', 'spring'],
  ['gyro', 'Gyroscope', 'utility', 'common', 1, 1, 1, 35, { turnX: 1.25, angleTol: 0.03 }, 'Turns quicker and sits straighter.', { turnX: 1.2 }, 'Quicker still.'],
  ['fins', 'Tail Fins', 'utility', 'common', 1, 1, 1, 30, { windX: 0.6 }, 'Wind pushes you less.', { turnX: 1.15 }, 'Also turns quicker.'],
  ['sextant', 'Sextant', 'utility', 'common', 1, 1, 1, 35, {}, 'Draws the path you are about to fall.', { scrapX: 1.15 }, 'Also finds more scrap.', 'sextant'],
  ['magnet', 'Junk Magnet', 'utility', 'uncommon', 1, 1, 2, 60, { scrapX: 1.15 }, 'Pulls scrap in from far off.', { scrapX: 1.15 }, 'And finds more of it.', 'magnet'],
  ['winch', 'Pad Winch', 'utility', 'uncommon', 1, 1, 2, 70, {}, 'Close to a pad, it reels you to the middle.', {}, 'Reels from twice as far.', 'winch'],
  ['radio', 'Tin Radio', 'utility', 'rare', 1, 1, 1, 90, {}, 'Your co-pilot’s gift counts twice.', { armor: 1 }, 'And they call out danger: one free hit.', 'radio'],
  // Skills: a ship holds one, on the skill button. It replaces Steam Burst
  ['shell', 'Hard Shell', 'active', 'uncommon', 1, 1, 2, 75, {}, 'Skill: nothing can hurt you for 3 seconds.', {}, 'Four and a half, and back a third sooner.', 'shell'],
  ['firework', 'Firework Crate', 'active', 'uncommon', 1, 1, 2, 80, {}, 'Skill: eight rockets at once, and they chase.', {}, 'Twelve, and back a third sooner.', 'firework'],
  ['overload', 'Red Button', 'active', 'rare', 1, 1, 2, 110, {}, 'Skill: overdrive, right now.', {}, 'Back a third sooner.', 'overload'],
  ['hook', 'Pad Hook', 'active', 'rare', 1, 1, 2, 110, {}, 'Skill: fires a line to the nearest pad and lands you on it.', {}, 'Back a third sooner.', 'hook'],
  ['hourglass', 'Cracked Hourglass', 'active', 'epic', 1, 1, 2, 150, {}, 'Skill: three seconds of slow time.', {}, 'Five seconds, and back a third sooner.', 'hourglass'],
  ['door', 'Side Door', 'active', 'epic', 1, 1, 2, 160, {}, 'Skill: step through and out above the next pad.', {}, 'Burns Hush as it shuts, and back a third sooner.', 'door'],
  // Oddities
  ['furnace', 'Glutton Furnace', 'oddity', 'rare', 1, 1, 3, 100, {}, 'Kills heat the boiler half again as fast.', {}, 'Twice as fast.', 'furnace'],
  ['cheese', 'Cheese Drill', 'oddity', 'uncommon', 1, 1, 2, 65, {}, 'Every landing drills up 15 fuel.', {}, 'Thirty fuel.', 'cheese'],
  ['clock', 'Grandfather Clock', 'oddity', 'epic', 1, 2, 4, 140, {}, 'The Dark starts ten seconds later.', {}, 'Twenty seconds.', 'clock'],
  ['goose', 'Golden Goose', 'oddity', 'epic', 1, 1, 3, 145, {}, 'Lays 8 scrap at every landing.', {}, 'Lays 14.', 'goose'],
  ['phoenix', 'Phoenix Egg', 'oddity', 'legendary', 1, 1, 2, 190, {}, 'Once a run, losing your last light gives one back.', { armor: 1 }, 'Also one free hit each flight.', 'phoenix'],
];
export const PARTS: readonly PartDef[] = ROWS.map(([id, name, cls, rarity, w, h, mass, cost, mods, text, hot, hotText, behavior]) =>
  ({ id, name, class: cls, rarity, w, h, mass, cost, mods, text, hot, hotText, behavior }));
export const PART: Readonly<Record<string, PartDef>> = Object.fromEntries(PARTS.map((p) => [p.id, p]));
