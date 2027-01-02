/**
 * The long game. Light the First Engine and the clock turns back one hour; turn back all twelve and the sun comes up.
 * Each hour keeps the rules of the ones before it and adds its own. `says` is the ending you read for winning it.
 */
export interface Hour { time: string; rule: string; says: string }
export const HOURS: readonly Hour[] = [
  { time: 'Midnight', rule: 'No extra rules. The whole night is ahead of you.', says: 'The Engine turns over once, coughs, and stops. It was enough. The clock on the wall says eleven.' },
  { time: 'Eleven', rule: 'The Dark is faster.', says: 'One star comes back. You know which one. You grew up under it.' },
  { time: 'Ten', rule: 'The Hush are a fifth tougher.', says: 'Somebody turns on a porch light, and then the house next door does.' },
  { time: 'Nine', rule: 'Packs are bigger.', says: 'There is music somewhere. It is the wrong station. Nobody changes it.' },
  { time: 'Eight', rule: 'You carry one light fewer.', says: 'The moon is back. It looks a little embarrassed.' },
  { time: 'Seven', rule: 'Two crowned Hush in every flight.', says: 'A dog barks at the sky, and the sky, for the first time in years, is worth barking at.' },
  { time: 'Six', rule: 'Bosses are faster.', says: 'Theo has come out to look. He will not say at what.' },
  { time: 'Five', rule: 'The Dark sets out sooner.', says: 'You could read a book by it now. Somebody does, out loud.' },
  { time: 'Four', rule: 'The Hush give less warning.', says: 'The Hush are quieter. Not gone. Listening.' },
  { time: 'Three', rule: 'One card fewer at the Gate.', says: 'Cinder says it was never hungry. It was afraid of the dark, like anyone.' },
  { time: 'Two', rule: 'Bosses give no lights back.', says: 'Everyone is on the porch. There are not enough chairs. Good.' },
  { time: 'One', rule: 'The Hush are tougher again. This is the last hour there is.', says: 'The Engine catches, and holds. Nobody says anything for a while. Then the sun comes up.' },
];
export const atHour = (wins: number) => HOURS[Math.min(HOURS.length - 1, Math.max(0, wins))];
