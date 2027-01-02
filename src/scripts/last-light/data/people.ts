export interface Person { id: string; name: string; what: string; gift: string; words: string; last: string }
// `words` is how they say hello. `last` is what they say on the radio on the way down to the First Engine.
const rows: [name: string, what: string, gift: string, words: string, last: string][] = [
  ['Scout', 'Old golden dog, big helmet', 'Landings are more forgiving', '...', '(a tail, hitting the floor)'],
  ['Theo', 'Black cat, two green eyes', 'Camps offer three cards, not two', 'You may continue.', 'Adequate flying. Carry on.'],
  ['Pip', 'Small sprout in a jar', 'Your skill comes back 15% faster', 'I did the math. Go faster.', 'I did the math again. We make it.'],
  ['Juno', 'Lamp mender', 'Lanterns and dying stars light twice as fast', 'I had forty lamps. I have one.', 'Forty-one lamps, counting yours.'],
  ['Moss', 'Gardener', 'Sparks fill the bar 20% more', 'Something still grows. I checked.', 'Put it down gently. Like a seed.'],
  ['Wren', 'Kite flyer', 'Wind pushes you half as much', 'You learn to lean on it.', 'There is no wind here. Listen.'],
  ['Okra', 'Cook, loves heat', 'You hit 15% harder', 'Is it spicy? Make it spicier.', 'I am making breakfast. Just in case.'],
  ['Dusty', 'Junk dealer', 'A third more scrap', 'I can sell you this rock.', 'This one is free, kid.'],
  ['Vesper', 'Night nurse', 'Bosses give one more light back', 'Hold still. Ships too.', 'Steady hands. I can tell from here.'],
  ['Tansy', 'Clockmaker', 'The Dark sets out 5 s later', 'It is always nearly now.', 'It is now.'],
  ['Biscuit', 'Lost robot, toaster-shaped', 'A shield at every boss', 'I am 90% sure I am brave.', 'Update: 100%.'],
  ['Cinder', 'Left the Hush. One magenta eye', 'Hush warn you 30% longer', 'It is not evil. It is tired.', 'Let it sleep. Turn on the light.'],
];
export const PEOPLE: readonly Person[] = rows.map(([name, what, gift, words, last]) => ({ id: name.toLowerCase(), name, what, gift, words, last }));
export const PERSON: Readonly<Record<string, Person>> = Object.fromEntries(PEOPLE.map((p) => [p.id, p]));
