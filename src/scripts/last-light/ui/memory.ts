/** What is remembered between runs, as marks in save.seen. */
import type { Save } from '../save';
import type { Run } from '../sim/run-types';

const after = (save: Save, prefix: string) => save.seen.filter((s) => s.startsWith(prefix)).map((s) => s.slice(prefix.length));
const mark = (list: string[], id: string) => { if (!list.includes(id)) list.push(id); };

/** Who can ride along: Scout, and everyone ever brought home. */
export const crew = (save: Save) => [...new Set(['scout', ...after(save, 'home:'), ...(save.run?.home ?? [])])];
export const coPilot = (save: Save) => after(save, 'pilot:')[0] ?? 'scout';
export function chooseCoPilot(save: Save, id: string) {
  save.seen = save.seen.filter((s) => !s.startsWith('pilot:'));
  save.seen.push(`pilot:${id}`);
}
/** The stops stood on in this act, as 'layer:lane'. */
export const path = (save: Save, run: Run) => after(save, `path:${run.act}:`);
export function walked(save: Save, run: Run) {
  if (run.layer < 0) return;
  const here = `path:${run.act}:${run.layer}:`;
  save.seen = save.seen.filter((s) => !s.startsWith(here));
  save.seen.push(here + run.lane);
}
export const forgetPath = (save: Save) => { save.seen = save.seen.filter((s) => !s.startsWith('path:')); };
/** A first-time deed lights a star for good: a person home, a boss beaten. */
export function lightStars(save: Save, home: string[], boss: string | null) {
  mark(save.stars, 'person:scout'); // Scout already is home: lit by finishing a first flight
  for (const id of home) { mark(save.stars, `person:${id}`); mark(save.seen, `home:${id}`); }
  if (boss) mark(save.stars, `boss:${boss}`);
}
