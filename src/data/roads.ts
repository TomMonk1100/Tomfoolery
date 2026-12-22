/**
 * Where everything on the site is, and how much of it there is. The nav, the
 * phone menu and the footer sign all read from here, so the numbers on the
 * road signs are always the real counts.
 */
import { readFileSync } from 'node:fs';
import { getCollection } from 'astro:content';
import vault from './collection-vault.json';
import { COFFEE_PHOTOS } from './coffee';
import snoopyPhotos from './snoopyPhotos.json';

export interface Road {
  readonly href: string;
  readonly label: string;
  /** Shown as a distance on the mileage signs. */
  readonly count: number;
  readonly what: string;
}

function readTweetTotal(): number {
  try {
    const raw = readFileSync(new URL('../../public/archive/tweets-meta.json', import.meta.url), 'utf-8');
    return (JSON.parse(raw) as { total: number }).total;
  } catch {
    return 13686;
  }
}

export const TWEET_TOTAL = readTweetTotal();
export const CARD_TOTAL = vault.totalCards;

const [now, projects, posts] = await Promise.all([
  getCollection('now'),
  getCollection('projects'),
  getCollection('pastBlog'),
]);

export const POST_TOTAL = posts.length;
export const PROJECT_TOTAL = projects.length;

export const ROADS: readonly Road[] = [
  { href: '/now', label: 'Now', count: now.length, what: 'field notes' },
  { href: '/coffee', label: 'Coffee', count: COFFEE_PHOTOS.length, what: 'lattes' },
  { href: '/pokemon', label: 'Pokémon', count: CARD_TOTAL, what: 'cards' },
  { href: '/art', label: 'Art', count: snoopyPhotos.length, what: 'Snoopy drawings' },
  { href: '/projects', label: 'Projects', count: PROJECT_TOTAL, what: 'experiments' },
  { href: '/archive', label: 'Archive', count: TWEET_TOTAL, what: 'old tweets' },
  { href: '/game', label: 'Play', count: 1, what: 'moon' },
  { href: '/cafe', label: 'Café', count: 1, what: 'suspicious lizard' },
  { href: '/about', label: 'About', count: 3, what: 'residents' },
];
