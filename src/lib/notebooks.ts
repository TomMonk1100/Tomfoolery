/** The old blog as a pile of composition books: one order and one set of covers for every page that shows them. */
import { getCollection, type CollectionEntry } from 'astro:content';

export type Notebook = CollectionEntry<'pastBlog'>;

/** Newest first. A whole batch shares one date, so those go by title. */
export async function getNotebooks(): Promise<Notebook[]> {
  return (await getCollection('pastBlog'))
    .sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf() || a.data.title.localeCompare(b.data.title));
}

const COVERS = ['#23263B', '#7E1E22', '#1F4A6B', '#2B5B3F', '#5A3A6E', '#8A5418', '#3B3B47'];

/** A steady pseudo-random number, so the pile looks hand-stacked but never changes. */
const chance = (i: number, salt: number) => {
  const n = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return n - Math.floor(n);
};

export const coverColor = (i: number) => COVERS[Math.floor(chance(i, 1) * COVERS.length)];

/** How one book sits in the pile: pushed in or out a little, leaning a little, label not quite centred. */
export const inPile = (i: number) => [
  `--cover:${coverColor(i)}`,
  `--in:${(chance(i, 2) * 5).toFixed(1)}%`,
  `--out:${(chance(i, 3) * 5).toFixed(1)}%`,
  `--lean:${((chance(i, 4) - 0.5) * 0.9).toFixed(2)}deg`,
  `--tape:${(4 + chance(i, 5) * 9).toFixed(1)}%`,
].join(';');

export const fullDate = (date: Date) =>
  date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export const shortDate = (date: Date) =>
  date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
