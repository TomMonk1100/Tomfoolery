/** The words the player reads. What each choice does is in sim/run.ts, under the same id. */
export interface Signal { id: string; says: string; choices: readonly [string, string] }
export const SIGNALS: readonly Signal[] = [
  { id: 'boiler', says: '"We have a boiler and no ship. You have a ship."', choices: ['Take it: a Stack Boiler, lose 30 scrap', 'Wish them luck: 15 scrap'] },
  { id: 'door', says: 'A door, standing by itself, warm to the touch.', choices: ['Open it: a random epic part, lose a light (never your last)', 'Leave it shut'] },
  { id: 'recording', says: '"This is a recording. If you hear it, we are still here."', choices: ['Go: next flight has one more camp', 'Mark the chart: 20 scrap'] },
  { id: 'goose', says: 'A goose in a helmet is looking at you.', choices: ['Let it aboard: a random oddity', 'Salute: nothing happens, and it salutes back'] },
  { id: 'time', says: 'Somebody is selling time by the minute.', choices: ['Pay 40: the Dark starts 15 s later for the rest of the act', 'Keep your money'] },
  { id: 'voice', says: 'The Hush speaks. It is using your voice.', choices: ['Answer: next hunt or boss pays double scrap, foes have 25% more health', 'Turn the dial'] },
  { id: 'engines', says: 'A field of engines, all still running.', choices: ['Swap your lowest engine for a random rare one', 'Take one apart: 35 scrap'] },
  { id: 'theo', says: 'Theo wants to land here. There is nothing here.', choices: ['Land: mend everything', 'Explain this to Theo: 10 scrap'] },
];
export const SIGNAL: Readonly<Record<string, Signal>> = Object.fromEntries(SIGNALS.map((s) => [s.id, s]));
