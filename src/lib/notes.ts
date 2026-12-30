/** Small helpers for the notes Tom writes in Now, Pokémon and Art. */
import type { CollectionEntry } from 'astro:content';
import { emWidth } from './giant';
import { stripMarkdown } from '../utils/rss.utils';

export type NoteCollection = 'now' | 'pokemon' | 'art';
export type NoteEntry = CollectionEntry<NoteCollection>;

export const longDate = (date: Date) =>
  date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** The day a note is filed under, if it has one. */
export function noteDate(note: NoteEntry): Date | undefined {
  if (note.collection === 'pokemon') return note.data.datePublished ?? note.data.dateAcquired;
  return note.data.date;
}

/** Newest first; notes with no date go last. */
export function byNewest(a: NoteEntry, b: NoteEntry): number {
  const time = (note: NoteEntry) => noteDate(note)?.valueOf() ?? Number.NEGATIVE_INFINITY;
  if (time(a) !== time(b)) return time(b) - time(a);
  return b.id.localeCompare(a.id);
}

/** The first sentence or two. */
export function opening(body: string | undefined, size = 150): string {
  const plain = stripMarkdown(body);
  if (plain.length <= size) return plain;
  return `${plain.slice(0, size + 1).replace(/\s+\S*$/, '').replace(/[.,;:—-]+$/, '')}…`;
}

/** Breaks a title into lines of about the same width, for giant letters on a narrow screen. */
export function breakTitle(title: string, widest = 6.4): string[] {
  const lines: string[] = [];
  for (const word of title.split(' ')) {
    const last = lines.at(-1);
    if (last !== undefined && emWidth(`${last} ${word}`) <= widest) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}
