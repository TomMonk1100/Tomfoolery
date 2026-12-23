/* What you might be in the mood for. The kind of a piece gives it its first
   mood, so one filed without a tag still turns up; src/data/lab-moods.json
   adds the rest. */
import tags from '../../data/lab-moods.json';
import type { Project } from '../../utils/laboratory';

export const MOODS = [
  { id: 'watch', label: 'Things to watch' },
  { id: 'poke', label: 'Things to poke' },
  { id: 'sing', label: 'Things that sing' },
  { id: 'trick', label: 'Things that trick you' },
] as const;

export function moodsOf(entry: Project): string[] {
  const first = entry.data.kind === 'toy' || entry.data.kind === 'game' ? 'poke' : 'watch';
  return MOODS.map((m) => m.id).filter((id) => id === first || (tags[id] as string[]).includes(entry.id));
}
