/** What's new on the site, read at build time from data that is already there. Nobody types any of it. */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { getCollection } from 'astro:content';
import chaos from '../data/chaos-rising.json';
import drawings from '../data/snoopyPhotos.json';

/** The sketchbook data runs newest first. It carries no dates, so none is shown. */
export const newestDrawing = drawings[0];

const projects = await getCollection('projects');
export const newestProject = projects.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf() || a.id.localeCompare(b.id))[0];

export const projectDate = newestProject
  ? newestProject.data.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
  : '';

/** The experiment's own picture, or one from the barn if it came without. Served small by /whats-new/pip.webp. */
export function projectPicture(): string {
  if (!newestProject) return '/images/home/lab-aurora.webp';
  const own = newestProject.data.image ?? `/images/projects/${newestProject.id}.png`;
  return existsSync(path.join(process.cwd(), 'public', own)) ? own : '/images/home/lab-aurora.webp';
}

/** A photo of the binder's top card, if Tom has taken one of it. */
const slug = (chaos.highlights[0]?.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') ?? '').replace(/^-+|-+$/g, '');
const photo = slug ? `/images/pokemon/pokemon-${slug}-in-hand-640.webp` : '';
const hasPhoto = Boolean(photo) && existsSync(path.join(process.cwd(), 'public', photo));

export const binder = {
  have: chaos.collectedCount,
  total: chaos.targetTotal,
  name: chaos.setName.replace(/^.*:\s*/, ''),
  picture: hasPhoto ? photo : '/images/pokemon/slowpoke-binder-640.webp',
  alt: hasPhoto && chaos.highlights[0]
    ? `${chaos.highlights[0].name}, a card from the ${chaos.setName} binder.`
    : 'A binder page of cards.',
};
