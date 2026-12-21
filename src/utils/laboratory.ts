import type { CollectionEntry } from 'astro:content';

/* How Pip's Laboratory is shelved. Shared by the projects index and the
   project pages, so both always agree on where a piece lives. */

export type Project = CollectionEntry<'projects'>;

export const kindLabel: Record<string, string> = {
  simulation: 'Simulation',
  game: 'Game',
  toy: 'Toy',
  generative: 'Generative',
};

export interface WingMeta { id: string; label: string; blurb: string; hue: number }
export const WINGS: WingMeta[] = [
  { id: 'number',    label: 'Number & Pattern',    blurb: 'Counts, cycles and records — arithmetic with its sleeves rolled up.', hue: 78 },
  { id: 'swarms',    label: 'Swarms & Simple Rules', blurb: 'One small rule each, repeated until behaviour shows up.', hue: 145 },
  { id: 'critical',  label: 'Critical Points',     blurb: 'Dials with a flip in them — and the measurements that pinned the flip down.', hue: 350 },
  { id: 'earth',     label: 'Earth & Sky',         blurb: 'Rainbows, tides, snow and rivers — the world outside, modelled honestly.', hue: 205 },
  { id: 'senses',    label: 'Sound, Sight & Mind', blurb: 'What ears and eyes actually receive, and the shortcuts the brain takes with it.', hue: 285 },
  { id: 'workbench', label: 'The Workbench',       blurb: 'Generative pieces and playable things — made to be touched, not just watched.', hue: 32 },
  { id: 'cabinet',   label: 'The Cabinet',         blurb: 'Filed, but not yet classified. Every laboratory has one drawer like this.', hue: 60 },
];
export const wingById = new Map(WINGS.map((w) => [w.id, w]));

/* Explicit slug → wing map. A slug missing here (and without a `wing:`
   frontmatter field) falls back to the Cabinet — never to nowhere. */
const SLUG_WING: Record<string, string> = {
  'collatz': 'number', 'kaprekar': 'number', 'prime-gaps': 'number',
  'continued-fractions': 'number', 'feigenbaum': 'number', 'tilings': 'number',
  'monomer-dimer': 'number',
  'flock': 'swarms', 'fireflies': 'swarms', 'pulseflies': 'swarms',
  'hopf': 'swarms', 'formica': 'swarms', 'langtons-ant': 'swarms',
  'eca': 'swarms', 'dla': 'swarms', 'sandpile': 'swarms', 'sir': 'swarms',
  'perc': 'critical', 'ising-beta': 'critical', 'ising-fluct': 'critical',
  'instinct-field': 'critical', 'polya-walks': 'critical',
  'grand-unified': 'critical',
  'rainbow': 'earth', 'tides': 'earth', 'snowflakes': 'earth',
  'aurora': 'earth', 'meanders': 'earth',
  'shepard': 'senses', 'bouba-kiki': 'senses', 'metamers': 'senses',
  'dawn-chorus': 'senses', 'waggle': 'senses',
  'allspark': 'workbench', 'chain': 'workbench', 'night-garden': 'workbench',
  'silt': 'workbench', 'minstrel': 'workbench', 'minstrel-harmony': 'workbench',
  'minstrel-novelty': 'workbench', 'lights-out': 'workbench', 'maze': 'workbench',
  'pip-3d': 'workbench',
};

export const wingOf = (e: Project): string => {
  if (e.data.wing && wingById.has(e.data.wing)) return e.data.wing;
  return SLUG_WING[e.id] ?? 'cabinet';
};

/* The one line that says what a piece is about: its guide question, or the
   summary for a piece filed without a guide. */
export const askOf = (e: Project): string => e.data.guide?.question ?? e.data.summary;

/* Accession numbers: oldest is № 01. Filing a new piece never renumbers an
   existing one. */
export function accessionNumbers(entries: Project[]): Map<string, string> {
  const oldestFirst = [...entries].sort(
    (a, b) => a.data.date.valueOf() - b.data.date.valueOf() || a.id.localeCompare(b.id)
  );
  return new Map(oldestFirst.map((e, i) => [e.id, String(i + 1).padStart(2, '0')]));
}
