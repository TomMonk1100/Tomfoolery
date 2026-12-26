/**
 * Between what the brain said (harvest.mjs) and what the page may use.
 *
 *   node assets/theo/keep.mjs sheet raw.json sheet.txt   # the best of it, one a line, to read through
 *   node assets/theo/keep.mjs book sheet.txt             # writes src/scripts/theo/thoughts.json
 *
 * Read the sheet in between. Delete what is broken or not nice and leave what is
 * only odd: the filter below lets through things nobody would want said. A star in
 * front of a thought means it can turn up at any moment, rarely.
 *
 * The lines and plans he was taught from go in the book as well, marked as written for him.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { around, parse } from '../../src/scripts/theo/theo-plan.js';

const MOODS = ['smug', 'clingy', 'curious', 'sleepy', 'wild', 'offended'], TIMES = ['morning', 'midday', 'afternoon', 'evening', 'night'];
const RUDE = /\b(fuck\w*|shit\w*|bitch\w*|damn|crap|sex\w*|orgasm\w*|naked|nude|breasts?|porn\w*|rape\w*|suicid\w*|murder\w*|nazi\w*|slaves?|gun|guns|blood\w*|die|dying|kill\w*|drugs?|drunk|christmas|santa)\b/i;
const everything = around({ box: true, bird: true, yarn: true, crumb: true }), read = (f) => readFileSync(f, 'utf8');
/** Why he should not say this, or nothing if he may. */
export function doubt(s) {
  const w = s.toLowerCase().match(/[a-z']+/g) ?? [];
  if (s.length < 3 || s.length > 84 || !w.length || w.length > 18 || w.some((x) => x.length > 12)) return 'too long, too short, or too big a word';
  if (!/^[\w '’.,!?;:-]+$/.test(s) || /theo (feels|thinks|wants)|\bnow:|before:/.test(s)) return 'garbled';
  if (RUDE.test(s)) return 'not nice';
  if (w.some((x, i) => i > 2 && x === w[i - 1] && x === w[i - 2] && x === w[i - 3])) return 'stuck on one word';
  if (s !== s.toUpperCase() && (s.match(/\b[A-Z][a-z]+/g) ?? []).some((n) => n !== 'Crumb')) return 'names somebody who isn’t here';
  return '';
}
/** Every way to say a lesson: `<a|b>` is one or the other, the same one all through. */
function ways(s) { const n = Math.max(1, ...[...s.matchAll(/<([^>]+)>/g)].map((m) => m[1].split('|').length)); return Array.from({ length: n }, (_, k) => s.replace(/<([^>]+)>/g, (_, m) => { const l = m.split('|'); return l[Math.floor((k / n) * l.length)]; })); }
/** What he was taught: lines by what is happening, reasons by what he wants, and ideas with their plans. */
function lessons() {
  const say = {}, want = [], idea = [], name = {}, here = (f) => read(new URL(f, import.meta.url)).split('\n').map((s) => s.trim()).filter((s) => s && !s.startsWith('#'));
  for (const f of ['lines.txt', 'lines-2.txt', 'lines-3.txt']) { let kind, act, only = ''; for (const s of here(f)) {
    const head = s.match(/^\[(\w+)(?::(\w+))?\]\s*(.*)/); if (head) { [, kind, act] = head; only = kind === 'next' ? head[3] : ''; continue; }
    if (s.startsWith('?')) { only = s.slice(1).trim(); continue; } if (kind === 'names') { (name[act] ??= []).push(...s.split(', ')); continue; }
    for (const text of ways(s)) if (kind === 'next') want.push([act, text, only]); else (say[kind] ??= []).push(only ? [text, only] : [text]);
  } }
  for (const f of ['plans.txt', 'plans-2.txt', 'plans-3.txt']) for (const s of here(f)) for (const way of ways(s)) { const [titles, plan] = way.split(' | '); if (!/^(\w+ ){1,2}\d/.test(titles)) for (const title of titles.split(' // ')) idea.push([title, plan]); }
  return { say, want, idea, name };
}
/** The surest `n`, then `odd` more from further down, and never many that start alike. */
function best(list, n, odd, words = (x) => x.text) {
  const seen = new Set(), starts = {}, ok = list.filter((x) => { const k = words(x).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => b.sure - a.sure);
  const fresh = (x) => { const k = words(x).toLowerCase().split(' ').slice(0, 3).join(' '); starts[k] = (starts[k] ?? 0) + 1; return starts[k] < 3; };
  const kept = [], rest = []; for (const x of ok) { if (kept.length < n) { if (fresh(x)) kept.push(x); } else rest.push(x); }
  return [...kept, ...rest.slice(0, n).sort(() => Math.random() - 0.5).slice(0, odd)];
}
const tag = (x) => `${MOODS.indexOf(x.mood)}${TIMES.indexOf(x.time)}`;

const [what, from, to] = process.argv.slice(2);
if (what === 'sheet') {
  const raw = JSON.parse(read(from)), out = [], put = (head, rows) => { if (rows.length) out.push(`\n[${head}]`, ...rows); }, by = (g) => raw.filter((x) => x.group === g);
  const say = by('say').filter((x) => !doubt(x.text)); for (const kind of new Set(say.map((x) => x.kind))) put(`say ${kind}`, best(say.filter((x) => x.kind === kind), 38, 12).map((x) => `${tag(x)}${x.before ? `/${x.before}` : ''} ${x.text}`));
  const want = by('want').map((x) => { const m = x.text.match(/^(\w+)\. (.+)/); return m && { ...x, act: m[1], text: m[2] }; }).filter((x) => x && !doubt(x.text)); for (const act of new Set(want.map((x) => x.act))) put(`want ${act}`, best(want.filter((x) => x.act === act), 16, 5).map((x) => `${tag(x)} ${x.text}`));
  const split = (x) => { const [title, plan] = x.text.split(' | '); return { ...x, title, plan }; }, ideas = [...by('idea'), ...by('focus')].map(split).filter((x) => x.plan && !doubt(x.title) && parse(x.plan, everything));
  put('idea', best(ideas, 520, 60, (x) => x.title).map((x) => `${tag(x)} ${x.title} | ${x.plan}`));
  const lessons = by('lesson').map(split).filter((x) => x.plan && parse(x.plan, everything)); for (const l of new Set(lessons.map((x) => x.title.replace(/ \d+$/, '')))) put(`lesson ${l}`, best(lessons.filter((x) => x.title.startsWith(l)), 34, 0, (x) => x.plan).map((x) => x.plan));
  for (const thing of ['mug', 'box', 'bird', 'glow']) put(`name ${thing}`, best(by('name').filter((x) => x.thing === thing && /^[A-Z][A-Za-z]*( [A-Z][A-Za-z]*){0,2}$/.test(x.text) && x.text.length < 20 && !RUDE.test(x.text)), 40, 0).map((x) => x.text));
  writeFileSync(to, `${out.join('\n').trim()}\n`);
} else {
  const book = { say: {}, want: [], idea: [], lesson: {}, name: {}, rare: [] }; let group, name;
  for (const row of read(from).split('\n')) {
    const head = row.match(/^\[(\w+) ?(.*)\]$/); if (head) { [, group, name] = head; continue; } if (!row.trim()) continue;
    if (group === 'lesson' || group === 'name') { (book[group][name] ??= []).push(row); continue; }
    const [, star, mood, time, before, text] = row.match(/^(\*?)(\d)(\d)(?:\/(\w+))? (.+)$/), [m, t] = [+mood, +time];
    if (star) book.rare.push(text); else if (group === 'say') (book.say[name] ??= []).push(before ? [text, m, t, before] : [text, m, t]); else if (group === 'want') book.want.push([name, text, m, t]); else book.idea.push([...text.split(' | '), m, t]);
  }
  book.taught = lessons();
  const rows = (l) => `[\n${l.map((x) => JSON.stringify(x)).join(',\n')}\n]`, shelf = (o) => `{\n${Object.entries(o).map(([k, l]) => `${JSON.stringify(k)}: ${rows(l)}`).join(',\n')}\n}`;
  writeFileSync(new URL('../../src/scripts/theo/thoughts.json', import.meta.url), `{\n${Object.entries(book).map(([k, v]) => `${JSON.stringify(k)}: ${Array.isArray(v) ? rows(v) : k === 'taught' ? `{\n"say": ${shelf(v.say)},\n"want": ${rows(v.want)},\n"idea": ${rows(v.idea)},\n"name": ${shelf(v.name)}\n}` : shelf(v)}`).join(',\n')}\n}\n`);
  console.log(Object.values(book.say).flat().length, 'thoughts,', book.want.length, 'wants,', book.idea.length, 'ideas,', Object.values(book.lesson).flat().length, 'lessons,', book.rare.length, 'rare; and written for him:', Object.values(book.taught.say).flat().length, 'thoughts,', book.taught.want.length, 'wants,', book.taught.idea.length, 'ideas');
}
