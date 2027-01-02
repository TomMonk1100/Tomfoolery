/** The script, word for word (sections 8 and 11 of the plan). */
export const FIRST_START = ['The stars are going out.', 'Captain Theo has the last one. It rides up front with him, and it is still warm.', 'Bring home everyone you can, and get it to the First Engine before the Dark does.'];
export const ACT_CARDS = ['One: Rust Harbor. They used to build suns here.', 'Two: The Drowned City. It fell up.', 'Three: The Edge. Mind the clock.'];
export const ACTS = ['Rust Harbor', 'The Drowned City', 'The Edge'];
export const BOSSES = ['The Lamplighter', 'The Undertow', 'The Last Hour'];
/** How each boss is beaten, in one line. Shown on the chart and at the start of the fight. */
export const BOSS_HOW = ['Light his three lamps and he goes blind. Then everything hurts him.', 'Its coils protect it. Shoot them off, then the head.', 'Shoot the numbers off its face. Stay off the hands.'];
export const LOST_LIGHT = ['Not yet.', 'Again.', 'Cats land on their feet.'];
export const lastLight = (place: string, n: number) => `The last light went out over ${place}. ${n ? `${n} ${n === 1 ? 'person' : 'people'} got home first.` : ''}`;
/** When a card of each kind does its work, for the card's face. */
export const SLOT_HOW = { gun: 'Fires by itself', dash: 'Works when you dash', skill: 'On your skill button', charm: 'Always working', fusion: 'Always working' } as const;
export const SLOTS = { gun: 'Gun', dash: 'Dash', skill: 'Skill', charm: 'Always on', fusion: 'Fusion' } as const;
/** The flying styles, as the player sees them. */
export const FLY = { smooth: 'Smooth', hover: 'Hover', classic: 'Classic' } as const;
/** What the radio says with nobody home yet, on the way down to the Engine. */
export const ALONE = ['(static)', 'Theo, purring. He would deny it.', 'The last light, ticking as it cools.', 'Something enormous, very quiet, just ahead.'];
