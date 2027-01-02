/** The script, word for word (sections 8 and 11 of the plan). */
export const FIRST_START = ['The stars are going out.', 'This is the last one. It fits in your hand.', 'There is an engine at the end of everything. It only needs a light.'];
export const ACT_CARDS = ['One: Rust Harbor. They used to build suns here.', 'Two: The Drowned City. It fell up.', 'Three: The Edge. Mind the clock.'];
export const ACTS = ['Rust Harbor', 'The Drowned City', 'The Edge'];
export const BOSSES = ['The Lamplighter', 'The Undertow', 'The Last Hour'];
export const LOST_LIGHT = ['Not yet.', 'Again.', 'It remembers you.'];
export const lastLight = (place: string, n: number) => `The last light went out over ${place}. ${n} ${n === 1 ? 'person' : 'people'} got home first.`;
export const CAME_BACK = 'Then it came back on.';
export const ENDING = 'Somebody left a light on.';
/** The four reward doors: the word on the badge, and how a stop's pay line says it. */
export const REWARD_WORDS = {
  guns: ['Guns', 'mostly guns'], engine: ['Engine', 'mostly engine parts'], hull: ['Hull', 'mostly hull parts'], odd: ['Odd', 'mostly odd ones'],
} as const;
