/** The words the player reads. What each choice does is in sim/run.ts, under the same id. */
export interface Signal { id: string; says: string; choices: readonly [string, string] }
export const SIGNALS: readonly Signal[] = [
  { id: 'knock', says: 'Somebody is knocking on the outside of the hull. The ship is in space.', choices: ['Open up: a card, and lose a light', 'Pretend nobody is home: 20 scrap'] },
  { id: 'vending', says: 'A vending machine, drifting, still lit. It has one tin of sardines left.', choices: ['Pay 35 scrap: two lights back', 'Push it off the edge, like a cat would: 25 scrap'] },
  { id: 'song', says: 'The radio finds a song from before the stars went out.', choices: ['Listen to the end: one of your cards gains a level', 'Fly on while it plays: the Dark sets out 8 s later all act'] },
  { id: 'older', says: 'A ship pulls up alongside. It is this one, some years older. Its captain nods at ours.', choices: ['Trade stories: lose a card, gain two', 'Nod back: one light back'] },
  { id: 'fountain', says: 'A fountain, full of coins, and one star that fell in. Theo watches it the way he watches fish.', choices: ['Fish out the star: 8 starlight, and lose a light', 'Throw in 30 scrap: a card'] },
  { id: 'voice', says: 'The Hush is on the radio. It has been practising how to purr.', choices: ['Answer it: the next hunt or boss is tougher, and gives an extra card', 'Turn the dial: nothing happens. Probably.'] },
  { id: 'recording', says: '“This is a recording. If anyone hears it, we are still here.”', choices: ['Go and look: your next flight has one more camp', 'Mark the chart: 20 scrap'] },
  { id: 'nap', says: 'There is a warm patch on top of the boiler. The captain has noticed it.', choices: ['The universe can wait ten minutes: one light back', 'Not now. Search the cushions: 15 scrap'] },
];
export const SIGNAL: Readonly<Record<string, Signal>> = Object.fromEntries(SIGNALS.map((s) => [s.id, s]));
