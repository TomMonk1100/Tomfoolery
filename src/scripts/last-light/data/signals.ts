/** The words the player reads. What each choice does is in sim/run.ts, under the same id. */
export interface Signal { id: string; says: string; choices: readonly [string, string] }
export const SIGNALS: readonly Signal[] = [
  { id: 'knock', says: 'Somebody is knocking on the outside of the hull. You are in space.', choices: ['Open up: a card, and lose a light', 'Pretend nobody is home: 20 scrap'] },
  { id: 'vending', says: 'A vending machine, still lit, still humming.', choices: ['Pay 35 scrap: two lights back', 'Shake it: 25 scrap falls out'] },
  { id: 'song', says: 'The radio plays a song you forgot you knew.', choices: ['Listen to the end: one of your cards gains a level', 'Drive on while it plays: the Dark sets out 8 s later all act'] },
  { id: 'older', says: 'A ship pulls up beside you. It is yours, a few years older.', choices: ['Trade stories: lose a card, gain two', 'Just wave: one light back'] },
  { id: 'fountain', says: 'A fountain, full of coins and one star.', choices: ['Take the star: 8 starlight, and lose a light', 'Throw in 30 scrap: a card'] },
  { id: 'voice', says: 'The Hush speaks. It is using your voice.', choices: ['Answer it: the next hunt or boss is tougher, and gives an extra card', 'Turn the dial: nothing happens. Probably.'] },
  { id: 'recording', says: '"This is a recording. If you hear it, we are still here."', choices: ['Go and look: your next flight has one more camp', 'Mark the chart: 20 scrap'] },
  { id: 'theo', says: 'Theo wants to land here. There is nothing here.', choices: ['Land anyway: one light back', 'Explain this to Theo: 15 scrap'] },
];
export const SIGNAL: Readonly<Record<string, Signal>> = Object.fromEntries(SIGNALS.map((s) => [s.id, s]));
