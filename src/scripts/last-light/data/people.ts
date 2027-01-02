// Everyone Theo goes back for. He is the captain; these are his crew, people and otherwise, once he has found them.
export interface Person { id: string; name: string; what: string; gift: string; words: string; last: string }
// `words` is how they say hello. `last` is what they say on the radio on the way down to the First Engine.
const rows: [name: string, what: string, gift: string, words: string, last: string][] = [
  ['Bramble', 'Goat, keeper of a lighthouse', 'Landings are more forgiving', 'Forty years I kept that lamp. Mind the step.', 'I can see you from here, Captain. First time I could see anything.'],
  ['Marlow', 'Heron, retired harbour pilot', 'Camps offer three cards, not two', 'I have brought in worse ships than this. Not many.', 'Easy. Easy. She wants to land. Let her.'],
  ['Fig', 'Bat, does the arithmetic', 'Your skill comes back 15% faster', 'I did the sums. We should go faster.', 'I did the sums again. We make it.'],
  ['Juno', 'Lamp mender', 'Lanterns and dying stars light twice as fast', 'I had forty lamps. Now I have one.', 'Forty-one lamps, counting yours.'],
  ['Moss', 'Tortoise, gardener, never late', 'Sparks fill the bar 20% more', 'Something still grows. I checked.', 'Put it down gently. Like a seed.'],
  ['Wren', 'Kite flyer', 'Wind pushes you half as much', 'You learn to lean on it.', 'There is no wind here. Listen.'],
  ['Clove', 'Baker, sleeps beside the oven', 'You hit 15% harder', 'Nobody saves a universe on an empty stomach.', 'Bread is in. It will be ready when you are.'],
  ['Dusty', 'Raccoon, sells what you dropped', 'A third more scrap', 'This is your own hubcap. Twelve scrap.', 'This one is free, Captain.'],
  ['Vesper', 'Owl, night nurse', 'Bosses give one more light back', 'Hold still. Ships too.', 'Steady paws. I can tell from here.'],
  ['Tansy', 'Clockmaker', 'The Dark sets out 5 s later', 'It is always nearly now.', 'It is now.'],
  ['Biscuit', 'Lost robot, toaster-shaped', 'A shield at every boss', 'I am 90% sure I am brave.', 'Update: 100%.'],
  ['Cinder', 'Left the Hush. One warm eye', 'Hush warn you 30% longer', 'It is not evil. It is tired.', 'Let it sleep. Turn on the light.'],
];
export const PEOPLE: readonly Person[] = rows.map(([name, what, gift, words, last]) => ({ id: name.toLowerCase(), name, what, gift, words, last }));
export const PERSON: Readonly<Record<string, Person>> = Object.fromEntries(PEOPLE.map((p) => [p.id, p]));
/** Who the first crew became when the story changed, for saves from before. */
const BEFORE: Readonly<Record<string, string>> = { scout: 'bramble', theo: 'marlow', pip: 'fig', okra: 'clove' };
export const nowCalled = (id: string) => (Object.hasOwn(BEFORE, id) ? BEFORE[id] : id);
