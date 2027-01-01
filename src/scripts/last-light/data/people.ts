export interface Person { id: string; name: string; what: string; gift: string; words: string }
const rows: [name: string, what: string, gift: string, words: string][] = [
  ['Scout', 'Old golden dog, big helmet', 'Pads catch you 8 u wider each side', '...'],
  ['Theo', 'Black cat, two green eyes', 'One more part to choose from', 'You may continue.'],
  ['Pip', 'Small sprout in a jar', 'Crates thaw twice as fast', 'I did the math. Go faster.'],
  ['Juno', 'Lamp mender', 'Lanterns light twice as fast', 'I had forty lamps. I have one.'],
  ['Moss', 'Gardener', '+0.5 fuel per second while coasting', 'Something still grows. I checked.'],
  ['Wren', 'Kite flyer', 'Wind pushes you 30% less', 'You learn to lean on it.'],
  ['Okra', 'Cook, loves heat', 'Flame does 20% more damage', 'Is it spicy? Make it spicier.'],
  ['Dusty', 'Junk dealer', '20% more scrap', 'I can sell you this rock.'],
  ['Vesper', 'Night nurse', 'One free mend per flight', 'Hold still. Ships too.'],
  ['Tansy', 'Clockmaker', 'The Dark starts 5 s later', 'It is always nearly now.'],
  ['Biscuit', 'Lost robot, toaster-shaped', 'One free hit each boss', 'I am 90% sure I am brave.'],
  ['Cinder', 'Left the Hush. One magenta eye', 'Foes notice you 30% later', 'It is not evil. It is tired.'],
];
export const PEOPLE: readonly Person[] = rows.map(([name, what, gift, words]) => ({ id: name.toLowerCase(), name, what, gift, words }));
export const PERSON: Readonly<Record<string, Person>> = Object.fromEntries(PEOPLE.map((p) => [p.id, p]));
