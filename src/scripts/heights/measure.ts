/** The arithmetic behind /height. Everything is kept in inches. */
import { THINGS, TOM } from '../../data/heights';

export type Unit = 'ft' | 'cm';
export const CM = 2.54;
/** A newborn is about 19 inches; the tallest person on record was 107. */
export const SHORTEST = 12;
export const TALLEST = 108;

const tidy = (value: number) => Math.round(value * 10) / 10;

/** 66 becomes 5 ft 6 in, or 5′ 6″ where there is little room. */
export function say(inches: number, unit: Unit, brief = false): string {
  if (unit === 'cm') {
    const cm = inches * CM;
    return cm >= 1000 ? `${tidy(cm / 100)} m` : `${cm < 30 ? tidy(cm) : Math.round(cm)} cm`;
  }
  const near = Math.round(inches * 2) / 2;
  const feet = Math.floor(near / 12);
  const rest = near - feet * 12;
  const parts = [];
  if (feet) parts.push(brief ? `${feet}′` : `${feet} ft`);
  if (rest || !feet) parts.push(brief ? `${rest}″` : `${rest} in`);
  return parts.join(' ');
}

/**
 * Reads a height the way people write one: 5'6", 5 6, 5ft 6, 66 in, 168 cm,
 * 1.68 m. A bare number is feet if it is small, inches or centimetres if not.
 */
export function read(text: string, unit: Unit): number | null {
  const words = text.toLowerCase().replace(/,/g, '.').replace(/[’‘′`]/g, "'").replace(/[”“″]|''/g, '"').trim();
  const number = '(\\d+(?:\\.\\d+)?|\\.\\d+)';
  const match = (pattern: string) => words.match(new RegExp(`^${pattern}$`));
  let found = match(`${number}\\s*(?:cm|centimet(?:er|re)s?)`);
  if (found) return Number(found[1]) / CM;
  found = match(`${number}\\s*(?:m|met(?:er|re)s?)`);
  if (found) return (Number(found[1]) * 100) / CM;
  found = match(`${number}\\s*(?:in|inch|inches|")`);
  if (found) return Number(found[1]);
  found = match(`(\\d+)\\s*(?:'|ft\\.?|feet|foot|-|\\s)\\s*${number}\\s*(?:in\\.?|inch|inches|")?`);
  if (found) return Number(found[2]) < 12 ? Number(found[1]) * 12 + Number(found[2]) : null;
  found = match(`${number}\\s*(?:'|ft\\.?|feet|foot)`);
  if (found) return Number(found[1]) * 12;
  found = match(number);
  if (!found) return null;
  const bare = Number(found[1]);
  if (unit === 'cm') return (bare < 3 ? bare * 100 : bare) / CM;
  if (bare < 9) return bare * 12;
  return bare > TALLEST ? bare / CM : bare;
}

/** Where on Tom a height lands, measured on the 3D figure in assets/studio/heights.py. */
const MARKS: readonly [from: number, where: string][] = [
  [78, 'the very top of my head'],
  [75.8, 'my forehead'],
  [74.4, 'my eyes'],
  [72.4, 'my nose'],
  [71, 'my mustache'],
  [66, 'my beard'],
  [64.2, 'my collar'],
  [57.5, 'my tie'],
  [45, 'my jacket buttons'],
  [38, 'my hands'],
  [27, 'the middle of my legs'],
  [20, 'my knees'],
  [4, 'my shins'],
  [0, 'my shoes'],
];
export const reaches = (inches: number) => MARKS.find(([from]) => inches >= from)![1];

export function verdict(you: number, unit: Unit): string {
  const gap = you - TOM;
  // Nobody can see less than half an inch, and centimetres round to it.
  if (Math.abs(gap) < 0.5) return 'We’re the same height. Hello, eye to eye.';
  const by = unit === 'cm' ? `${Math.max(1, Math.round(Math.abs(gap) * CM))} cm` : Math.abs(gap) >= 24 ? say(Math.abs(gap), unit) : plural(Math.round(Math.abs(gap) * 2) / 2, 'inch', 'inches');
  return gap > 0
    ? `You’re ${by} taller than me. How’s the weather up there?`
    : `You’re ${by} shorter than me. You come up to ${reaches(you)}.`;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const times = (n: number) => (n >= 10 ? String(Math.round(n)) : String(tidy(n)));

/** One thing against both of us. */
export function versus(id: string, you: number, unit: Unit = 'ft'): string {
  const thing = THINGS.find((each) => each.id === id);
  if (!thing) return '';
  if (thing.says) return thing.says((inches) => say(inches, unit));
  const tall = thing.known ?? thing.tall;
  const A = thing.a[0].toUpperCase() + thing.a.slice(1);
  if (tall === TOM) return `${A} is exactly as tall as I am. No room for a hat.`;
  if (tall > TOM) return `${A} is ${times(tall / TOM)} of me, or ${times(tall / you)} of you.`;
  return thing.many
    ? `It would take ${Math.round(TOM / tall)} ${thing.many}, end to end, to reach the top of my head.`
    : `${A} comes up to ${reaches(tall)}.`;
}

/**
 * Pixels per inch, so that everybody fits side by side and the tallest fits
 * under the sky. Each one also needs `least` pixels, for its label.
 */
export function fit(all: readonly { tall: number; wide: number; least: number }[], width: number, height: number, gap: number): number {
  const top = height / Math.max(...all.map(({ tall }) => tall));
  const room = width - gap * (all.length - 1);
  const needs = (scale: number) => all.reduce((sum, { wide, least }) => sum + Math.max(least, wide * scale), 0);
  if (needs(top) <= room) return top;
  let low = 0;
  let high = top;
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    if (needs(mid) <= room) low = mid;
    else high = mid;
  }
  return low;
}

/** Round steps for the ruler, about five to eight of them. */
export function ticks(tallest: number, unit: Unit): number[] {
  const steps = unit === 'cm'
    ? [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000, 5000].map((cm) => cm / CM)
    : [1, 2, 3, 6, 12, 24, 60, 120, 240, 600, 1200];
  const step = steps.find((each) => tallest / each <= 8) ?? steps[steps.length - 1];
  return Array.from({ length: Math.floor(tallest / step + 0.001) }, (_, i) => (i + 1) * step);
}

/* ---- A link that remembers the lineup. It lives after the #, so names and
   heights stay in the browser and never reach a server. ---- */
export interface Friend { name: string; tall: number }
export interface Lineup { you: number; unit: Unit; things: string[]; friends: Friend[] }

export function toHash({ you, unit, things, friends }: Lineup): string {
  const words = new URLSearchParams({ you: String(tidy(you)), unit });
  if (things.length) words.set('with', things.join('.'));
  for (const { name, tall } of friends) words.append('and', `${tidy(tall)} ${name}`);
  return `#${words}`;
}

export function fromHash(hash: string, most: number): Partial<Lineup> {
  const words = new URLSearchParams(hash.replace(/^#/, ''));
  const found: Partial<Lineup> = {};
  const you = Number(words.get('you'));
  if (you >= SHORTEST && you <= TALLEST) found.you = you;
  const unit = words.get('unit');
  if (unit === 'ft' || unit === 'cm') found.unit = unit;
  if (!words.has('you') && !words.has('with') && !words.has('and')) return found;
  found.things = [...new Set((words.get('with') ?? '').split('.'))].filter((id) => THINGS.some((each) => each.id === id)).slice(0, most);
  found.friends = words.getAll('and').flatMap((each) => {
    const [, tall, name] = each.match(/^(\d+(?:\.\d+)?) (.+)$/) ?? [];
    return name && Number(tall) >= 1 && Number(tall) <= 5000 ? [{ name: name.slice(0, 14), tall: Number(tall) }] : [];
  }).slice(0, most - found.things.length);
  return found;
}
