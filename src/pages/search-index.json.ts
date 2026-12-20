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

  // Strictly public routes only — never index /family.
  const rooms: SearchItem[] = [
    {
      id: 'room-home',
      title: 'Home — The Observatory',
      section: 'Room',
      href: '/',
      summary: 'West Texas journal, curiosity cabinet, and live Breckenridge sky almanac.',
      keywords: 'home index sky weather moon iss sunset breckenridge texas almanac',
    },
    {
      id: 'room-sky-window',
      title: 'Sky Window — Live 360° Breckenridge Sky',
      section: 'Room',
      href: '/sky/',
      summary: 'Interactive 360° live Breckenridge sky window with Bridge Study, Settle In mode, weather, Moon, planets, and ISS passes.',
      keywords: 'sky window outside weather 360 degrees sun moon astronomy forecast telemetry breckenridge bridge second monitor settle in',
    },
    {
      id: 'room-now',
      title: 'Now — Field Notes',
      section: 'Room',
      href: '/now',
      summary: 'What has my attention lately: steps, reading, and current dispatches.',
      keywords: 'now current status life updates blog field slips',
    },
    {
      id: 'room-coffee',
      title: 'Coffee — Latte Art Gallery',
      section: 'Room',
      href: '/coffee',
      summary: '100 photographs of faces, hearts, rosettas, and foam doodles.',
      keywords: 'coffee latte espresso foam rosetta art gallery drinks morning ritual',
    },
    {
      id: 'room-pokemon',
      title: 'Pokémon — The Binder',
      section: 'Room',
      href: '/pokemon',
      summary: 'Card pulls, set stories, and binder pages with holographic inspection.',
      keywords: 'pokemon tcg cards binder slowpoke pikachu chaos rising pulls collection',
    },
    {
      id: 'room-art',
      title: 'Art — Daily Snoopy Sketchbook',
      section: 'Room',
      href: '/art',
      summary: `${snoopyPhotos.length} Daily Snoopy drawings and hand-drawn experiments.`,
      keywords: 'art snoopy drawings sketchbook ink doodles hand drawn',
    },
    {
      id: 'room-projects',
      title: 'Projects — Pip’s Laboratory',
      section: 'Room',
      href: '/projects',
      summary: `${projectEntries.length} interactive simulations, toys, and games built by Pip.`,
      keywords: 'projects workshop pip laboratory simulations math physics toys games science',
    },
    {
      id: 'room-archive',
      title: 'Archive — Tom of the Past',
      section: 'Room',
      href: '/archive',
      summary: `${blogEntries.length} old blog posts (2015–2016) and 13,686 tweets (2008–2018).`,
      keywords: 'archive vault old blog posts tweets history search memories',
    },
    {
      id: 'room-tweets',
      title: 'On This Day in Tweets',
      section: 'Room',
      href: '/archive/tweets',
      summary: '13,686 original tweets from 2008–2018, served one calendar day at a time.',
      keywords: 'tweets twitter archive on this day history',
    },
    {
      id: 'room-game',
      title: 'Moon Lander — Play',
      section: 'Room',
      href: '/game',
      summary: 'Endless illustrated roguelite lunar descent game with upgrades and leaderboard.',
      keywords: 'game play moon lander rocket ship arcade roguelite leaderboard',
    },
    {
      id: 'room-cafe',
      title: 'Warm Stone Café — Play',
      section: 'Room',
      href: '/cafe',
      summary: 'Lo-fi sandwich & coffee shop incremental roguelike with totally normal human regulars.',
      keywords: 'cafe coffee sandwich lizard incremental clicker roguelike game warm stone',
    },
    {
      id: 'room-about',
      title: 'About Tom',
      section: 'Room',
      href: '/about',
      summary: 'Work, Scout, Theo, coffee, baking, Pokémon, and tinkering with AI.',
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
        href: `/projects/${p.id}`,
        summary: p.data.summary,
        keywords: `${p.id} ${p.data.kind} ${(p.data as Record<string, unknown>).wing ?? ''} pip lab simulation interactive`,
      })),
    ...nowEntries.map((n): SearchItem => ({
      id: `now-${n.id}`,
      title: n.data.title,
      section: 'Now',
      href: `/now/${n.id}`,
      summary: [n.data.tag, n.data.location].filter(Boolean).join(' · ') || 'Now field note',
      keywords: `${n.id} ${n.data.tag ?? ''} ${n.data.location ?? ''} now journal`,
    })),
    ...pokemonEntries.map((c): SearchItem => ({
      id: `pokemon-${c.id}`,
      title: c.data.title,
      section: 'Pokémon',
      href: `/pokemon/${c.id}`,
      summary: [c.data.set, c.data.grade].filter(Boolean).join(' · ') || 'Binder story',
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
        summary: `Old blog · ${b.data.date.getUTCFullYear()}`,
        keywords: `${b.id} ${b.data.date.getUTCFullYear()} archive past blog essay`,
      })),
  ];

  return new Response(JSON.stringify(items), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
};
