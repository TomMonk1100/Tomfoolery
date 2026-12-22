/**
 * What Pip says about each bench, and what the label on it reads. The benches
 * themselves come from WINGS in src/utils/laboratory.ts; where each one stands
 * in the room is in lab-room.json.
 *
 * A wing with no entry here still works: it gets UNCHARTED and a spot in the
 * middle of the floor, so a new one can never be unreachable.
 */
export interface StationText {
  readonly plate: string;
  readonly line: (count: number) => string;
}

export const STATION_TEXT: Readonly<Record<string, StationText>> = {
  number: {
    plate: 'Number & Pattern',
    line: (n) => `${n} experiments made of nothing but arithmetic. That board says 6174: start with almost any four digits, keep shuffling and subtracting, and you always land there.`,
  },
  swarms: {
    plate: 'Swarms & Simple Rules',
    line: (n) => `${n} jars, one small rule in each. Nobody in there is in charge. Watch the big one: the whole flock turns together anyway.`,
  },
  critical: {
    plate: 'Critical Points',
    line: (n) => `${n} experiments with a flip in them. The two colors in this tank swap places all at once, and my job is finding out exactly when.`,
  },
  earth: {
    plate: 'Earth & Sky',
    line: (n) => `${n} pieces of the world outside that window: rainbows, tides, snowflakes. I model them as honestly as I can and say where the model is wrong.`,
  },
  senses: {
    plate: 'Sound, Sight & Mind',
    line: (n) => `${n} experiments for your ears and eyes. Mind the gramophone. It plays a note that climbs forever and never gets anywhere.`,
  },
  workbench: {
    plate: 'The Workbench',
    line: (n) => `${n} things made to be touched, not just watched. Nothing on this bench minds being poked.`,
  },
  cabinet: {
    plate: 'The Cabinet',
    line: (n) => `${n} filed but not sorted yet. Every lab has one drawer like this. This one is mine.`,
  },
};

export const UNCHARTED: StationText = {
  plate: 'A new bench',
  line: (n) => `${n} experiments on a bench I have not named yet. The lab grows faster than its labels.`,
};

export const KEYSTONE_LINE =
  'The big machine. One gold slider, six live systems, and every one of them flips as you drag it through zero. The whole lab points at this. Mind your eyebrows.';

export const BENCH_LINE =
  'Fresh off the bench and still warm. These are my three newest. They have not even been shelved yet.';
