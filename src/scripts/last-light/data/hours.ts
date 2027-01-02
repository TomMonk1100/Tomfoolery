/**
 * The long game. Light the First Engine and the clock turns back one hour; turn back all twelve and the sun comes up.
 * Each hour keeps the rules of the ones before it and adds its own. `says` is the ending you read for winning it, and the twelve together are the story.
 */
export interface Hour { time: string; rule: string; says: string }
export const HOURS: readonly Hour[] = [
  { time: 'Midnight', rule: 'No extra rules. The whole night is ahead of you.', says: 'The Engine coughs, turns over once, and a single star comes back on. Theo sits down and looks at it for a long time. Then he checks the boiler.' },
  { time: 'Eleven', rule: 'The Dark is faster.', says: 'Two stars. On a moon that everyone had given up on, somebody sees them and starts swinging a lantern. Theo turns the ship around.' },
  { time: 'Ten', rule: 'The Hush are a fifth tougher.', says: 'Bramble’s lighthouse catches. For the first time in a hundred years, there is something to steer by.' },
  { time: 'Nine', rule: 'Packs are bigger.', says: 'A whole town of moles comes up to look. They had been told the sky was only a story.' },
  { time: 'Eight', rule: 'You carry one light fewer.', says: 'The moon is back. It looks a little embarrassed.' },
  { time: 'Seven', rule: 'Two crowned Hush in every flight.', says: 'Something enormous goes by overhead, singing. Nobody knew there were any whales left. Theo says he has something in his eye. In both eyes.' },
  { time: 'Six', rule: 'Bosses are faster.', says: 'Under the soot, inside the First Engine, somebody scratched a name. It is very old, and there is a paw print beside it.' },
  { time: 'Five', rule: 'The Dark sets out sooner.', says: 'So that is who built it. She left a note for whoever came after. It says: the warm spot is on the left. Keep going.' },
  { time: 'Four', rule: 'The Hush give less warning.', says: 'The Hush are quieter. Not gone. Some of them have turned to face the light, and are holding very still.' },
  { time: 'Three', rule: 'One card fewer at the Gate.', says: 'Cinder goes out to talk to them, alone. In the morning there are eleven more places laid at the table.' },
  { time: 'Two', rule: 'Bosses give no lights back.', says: 'Everyone Theo ever pulled out of the dark has come to see it. There are goats on the roof. There is one hour left.' },
  { time: 'One', rule: 'The Hush are tougher again. This is the last hour there is.', says: 'Theo carries the last light in himself. The Engine catches, and holds, and nobody says anything for a while. Then the sun comes up, and the captain finds a warm patch of floor, and sleeps in it.' },
];
export const atHour = (wins: number) => HOURS[Math.min(HOURS.length - 1, Math.max(0, wins))];
