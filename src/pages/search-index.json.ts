import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import snoopyPhotos from '../data/snoopyPhotos.json';

export interface SearchItem {
  id: string;
  title: string;
  section: 'Room' | 'Lab' | 'Now' | 'Pokémon' | 'Art' | 'Archive' | 'Action';
  href: string;
  summary: string;
  keywords: string;
}

export const GET: APIRoute = async () => {
  const [nowEntries, pokemonEntries, artEntries, projectEntries, blogEntries] = await Promise.all([
    getCollection('now'),
    getCollection('pokemon'),
    getCollection('art'),
    getCollection('projects'),
    getCollection('pastBlog'),
  ]);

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
      id: 'room-about',
      title: 'About Tom',
      section: 'Room',
      href: '/about',
      summary: 'Me, Scout, Theo and Breckenridge, Texas.',
      keywords: 'about tom scout dog theo cat baking work bio breckenridge',
    },
  ];

  const items: SearchItem[] = [
    ...rooms,
    ...projectEntries
      .sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf())
      .map((p): SearchItem => ({
        id: `lab-${p.id}`,
        title: p.data.title,
        section: 'Lab',
        href: `/projects/${p.id}/`,
        summary: p.data.summary,
        keywords: `${p.id} ${p.data.kind} ${(p.data as Record<string, unknown>).wing ?? ''} pip lab simulation interactive`,
      })),
    ...nowEntries.map((n): SearchItem => ({
      id: `now-${n.id}`,
      title: n.data.title,
      section: 'Now',
      href: `/now/${n.id}`,
      summary: [n.data.tag, n.data.location].filter(Boolean).join(' · ') || 'An old note',
      keywords: `${n.id} ${n.data.tag ?? ''} ${n.data.location ?? ''} now journal`,
    })),
    ...pokemonEntries.map((c): SearchItem => ({
      id: `pokemon-${c.id}`,
      title: c.data.title,
      section: 'Pokémon',
      href: `/pokemon/${c.id}`,
      summary: [c.data.set, c.data.grade].filter(Boolean).join(' · ') || 'A card story',
      keywords: `${c.id} ${c.data.set ?? ''} ${c.data.grade ?? ''} pokemon tcg card binder`,
    })),
    ...artEntries.map((a): SearchItem => ({
      id: `art-${a.id}`,
      title: a.data.title,
      section: 'Art',
      href: `/art/${a.id}`,
      summary: a.data.category,
      keywords: `${a.id} ${a.data.category} art drawing`,
    })),
    ...blogEntries
      .sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf())
      .map((b): SearchItem => ({
        id: `blog-${b.id}`,
        title: b.data.title,
        section: 'Archive',
        href: `/archive/blog/${b.id}`,
        summary: `Written in ${b.data.date.getUTCFullYear()}`,
        keywords: `${b.id} ${b.data.date.getUTCFullYear()} archive past blog essay`,
      })),
  ];

  return new Response(JSON.stringify(items), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
};
