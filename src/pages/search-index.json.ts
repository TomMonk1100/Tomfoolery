import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import snoopyPhotos from '../data/snoopyPhotos.json';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { coverColor, getNotebooks } from '../lib/notebooks';
import { newestProject } from '../lib/whats-new';

export interface SearchItem {
  id: string;
  title: string;
  section: 'Room' | 'Lab' | 'Now' | 'Pokémon' | 'Art' | 'Archive' | 'Action';
  href: string;
  summary: string;
  keywords: string;
  /** A small real picture of the thing, and how to hold it. */
  picture?: string;
  shape?: 'disc' | 'card' | 'print' | 'book';
  /** Cloth colour of an old post's composition book. */
  cover?: string;
}

export const GET: APIRoute = async () => {
  const [nowEntries, pokemonEntries, artEntries, projectEntries, blogEntries] = await Promise.all([
    getCollection('now'),
    getCollection('pokemon'),
    getCollection('art'),
    getCollection('projects'),
    // In the order of the pile, so each book keeps the cover it has on its own page.
    getNotebooks(),
  ]);

  const small = (image: string) => {
    const copy = image.replace(/\.webp$/, '-640.webp');
    return existsSync(path.join(process.cwd(), 'public', copy)) ? copy : image;
  };
  const note = (data: Record<string, unknown>, otherwise: string, shape: SearchItem['shape'] = 'print') =>
    typeof data.image === 'string' ? { picture: small(data.image), shape: 'print' as const } : { picture: otherwise, shape };
  const thumb = (id: string, image?: string) => (image ? { picture: `/projects/thumb/${id}-480.webp`, shape: 'print' as const } : {});
  const roomPictures: Record<string, Partial<SearchItem>> = {
    'room-now': { picture: '/images/now-bats-640.webp', shape: 'print' },
    'room-coffee': { picture: '/images/coffee/discs/latte-art-bear-tulip-96.webp', shape: 'disc' },
    'room-snoopy-lattes': { picture: '/images/coffee/discs/latte-snoopy-flower-96.webp', shape: 'disc' },
    'room-pokemon': { picture: '/images/cutouts/card-slowpoke-psyduck.webp', shape: 'card' },
    'room-art': { picture: snoopyPhotos[0].thumbnail, shape: 'print' },
    'room-theo-mouse': { picture: '/images/theo-mouse/o-theo.webp', shape: 'disc' },
    'room-projects': newestProject ? thumb(newestProject.id, newestProject.data.image) : {},
  };

  const ART_CATEGORIES: Record<string, string> = {
    'coffee-art': 'Coffee art',
    'hand-drawn': 'Hand drawn',
    'ai-art': 'AI art',
  };
  const humanizeCategory = (slug: string) =>
    ART_CATEGORIES[slug] ?? slug.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());

  // Strictly public routes only.
  const rooms: SearchItem[] = [
    {
      id: 'room-home',
      title: 'Home',
      section: 'Room',
      href: '/',
      summary: 'A whole day in Breckenridge, with everything I make along the way.',
      keywords: 'home index sky weather moon iss sunset breckenridge texas almanac',
    },
    {
      id: 'room-sky-window',
      title: 'Sky Window',
      section: 'Room',
      href: '/sky/',
      summary: 'Four painted views of Breckenridge under the real sky, right now.',
      keywords: 'sky window outside weather sun moon astronomy forecast breckenridge ranch homestead downtown hubbard creek bridge second monitor quiet',
    },
    {
      id: 'room-now',
      title: 'What’s new',
      section: 'Room',
      href: '/now',
      summary: 'The newest drawing, experiment and cards, and my old notes.',
      keywords: 'now new latest whats new current status updates old notes blog field slips',
    },
    {
      id: 'room-coffee',
      title: 'Coffee',
      section: 'Room',
      href: '/coffee',
      summary: 'A hundred lattes: faces, hearts, rosettas and a few Snoopys.',
      keywords: 'coffee latte espresso foam rosetta art gallery drinks morning ritual',
    },
    {
      id: 'room-snoopy-lattes',
      title: 'Snoopy latte art',
      section: 'Room',
      href: '/coffee/snoopy',
      summary: 'Every Snoopy I have drawn in a latte, and how I do it.',
      keywords: 'snoopy latte art coffee foam drawing toothpick crema peanuts dog',
    },
    {
      id: 'room-pokemon',
      title: 'Pokémon',
      section: 'Room',
      href: '/pokemon',
      summary: 'My binder, set by set, and the stories stuck to the cards.',
      keywords: 'pokemon tcg cards binder slowpoke pikachu chaos rising pulls collection',
    },
    {
      id: 'room-art',
      title: 'Art',
      section: 'Room',
      href: '/art',
      summary: `${snoopyPhotos.length} daily Snoopy drawings, and a sketchbook you can flip.`,
      keywords: 'art snoopy drawings sketchbook ink doodles hand drawn stickers sticker pack iphone imessage',
    },
    {
      id: 'room-projects',
      title: 'Projects: Pip’s laboratory',
      section: 'Room',
      href: '/projects',
      summary: `${projectEntries.length} experiments, toys and games built by Pip.`,
      keywords: 'projects workshop pip laboratory simulations math physics toys games science',
    },
    {
      id: 'room-archive',
      title: 'Archive: Tom of the past',
      section: 'Room',
      href: '/archive',
      summary: `${blogEntries.length} old blog posts and a decade of tweets.`,
      keywords: 'archive vault old blog posts tweets history search memories',
    },
    {
      id: 'room-tweets',
      title: 'On this day',
      section: 'Room',
      href: '/archive/tweets',
      summary: 'Every tweet from 2008 to 2018, one calendar day at a time.',
      keywords: 'tweets twitter archive on this day history',
    },
    {
      id: 'room-game',
      title: 'Moon Lander',
      section: 'Room',
      href: '/game',
      summary: 'Fly across the moon, pick up stranded crew and get them home.',
      keywords: 'game play moon lander rocket ship arcade roguelite leaderboard',
    },
    {
      id: 'room-peggle',
      title: 'Jungle Bounce',
      section: 'Room',
      href: '/peggle',
      summary: 'A jungle temple Peggle roguelike with 8 unlockable animals and simultaneous 1 to 4 player rooms.',
      keywords: 'peggle game play jungle bounce monkey toucan tortoise frog jaguar eel macaw chameleon roguelike multiplayer 4 player coop',
    },
    {
      id: 'room-about',
      title: 'About Tom',
      section: 'Room',
      href: '/about',
      summary: 'Me, Scout, Theo and Breckenridge, Texas.',
      keywords: 'about tom scout dog theo cat baking work bio breckenridge',
    },
    {
      id: 'room-height',
      title: 'How tall?',
      section: 'Room',
      href: '/height',
      summary: 'I’m 6 foot 8. Stand next to me, a giraffe or a rocket.',
      keywords: 'height tall how tall compare comparison size scale feet inches cm door giraffe rocket',
    },
    {
      id: 'room-theo-mouse',
      title: 'Theo Mouse',
      section: 'Room',
      href: '/theo-mouse',
      summary: 'A free Mac app. My cat or my dog follows your mouse pointer around.',
      keywords: 'theo mouse sully cat dog yorkie sheriff mac app download desktop pet pointer cursor free macos',
    },
    {
      id: 'room-bench',
      title: 'Tom’s Bench',
      section: 'Room',
      href: '/bench',
      summary: 'Local AI models, tested on one real job. Every run and a leaderboard.',
      keywords: 'bench benchmark ai llm local model clerk qwen4 tundra nemotron dory unsloth quantization llama.cpp tom rating leaderboard speed gpu rtx 3060 12gb vram ram qwen',
    },
  ];

  const items: SearchItem[] = [
    ...rooms.map((room) => ({ ...room, ...roomPictures[room.id] })),
    ...projectEntries
      .sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf())
      .map((p): SearchItem => ({
        id: `lab-${p.id}`,
        title: p.data.title,
        section: 'Lab',
        href: `/projects/${p.id}/`,
        summary: p.data.summary,
        keywords: `${p.id} ${p.data.kind} ${(p.data as Record<string, unknown>).wing ?? ''} pip lab simulation interactive`,
        ...thumb(p.id, p.data.image),
      })),
    ...nowEntries.map((n): SearchItem => ({
      id: `now-${n.id}`,
      title: n.data.title,
      section: 'Now',
      href: `/now/${n.id}`,
      summary: [n.data.tag, n.data.location].filter(Boolean).join(' · ') || 'An old note',
      keywords: `${n.id} ${n.data.tag ?? ''} ${n.data.location ?? ''} now journal`,
      ...(n.data.tag === 'coffee' ? note(n.data, '/images/coffee/discs/latte-heart-brown-cup-96.webp', 'disc') : n.data.image ? note(n.data, '') : {}),
    })),
    ...pokemonEntries.map((c): SearchItem => ({
      id: `pokemon-${c.id}`,
      title: c.data.title,
      section: 'Pokémon',
      href: `/pokemon/${c.id}`,
      summary: [c.data.set, c.data.grade].filter(Boolean).join(' · ') || 'A card story',
      keywords: `${c.id} ${c.data.set ?? ''} ${c.data.grade ?? ''} pokemon tcg card binder`,
      ...note(c.data, `/images/cutouts/card-${['slowpoke-psyduck', 'pikachu'].find((name) => c.id.startsWith(name.split('-')[0])) ?? 'meowth'}.webp`, 'card'),
    })),
    ...artEntries.map((a): SearchItem => ({
      id: `art-${a.id}`,
      title: a.data.title,
      section: 'Art',
      href: `/art/${a.id}`,
      summary: humanizeCategory(a.data.category),
      keywords: `${a.id} ${a.data.category} art drawing`,
      ...note(a.data, snoopyPhotos[0].thumbnail),
    })),
    ...blogEntries
      .map((b, index): SearchItem => ({
        id: `blog-${b.id}`,
        title: b.data.title,
        section: 'Archive',
        href: `/archive/blog/${b.id}`,
        summary: `Written in ${b.data.date.getUTCFullYear()}`,
        keywords: `${b.id} ${b.data.date.getUTCFullYear()} archive past blog essay`,
        shape: 'book',
        cover: coverColor(index),
      })),
  ];

  return new Response(JSON.stringify(items), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
};
