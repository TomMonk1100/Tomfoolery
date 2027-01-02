/**
 * The pictures people see when a page is shared: a photo of the top of the page
 * itself, so a card can never look like a different site.
 *
 *   npm run dev                        (in another terminal)
 *   npm run build:social-cards         (or: … -- http://localhost:4321)
 *
 * Taking them needs Playwright and its Chromium, which are not part of this
 * project: `npm install --no-save playwright && npx playwright install chromium`.
 * The build itself only checks that every card is there and the right size.
 */
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const WIDTH = 1200;
const HEIGHT = 630;
/** Some chat apps skip a preview picture much bigger than this. */
const MAX_BYTES = 300_000;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const site = args.find((arg) => arg.startsWith('http')) ?? 'http://localhost:4321';
const only = args.filter((arg) => !arg.startsWith('http') && !arg.startsWith('--'));

/** `hide` is whatever would only be small print on a card. The homepage shows the real sky, so it needs a time. */
const cards = [
  { key: 'home', path: '/', sky: 'golden', view: 'ranch', at: '2026-06-21T20:20:00-05:00', hide: '.board, .sky-v2__chrome', css: '.day { --pane: 41rem; }' },
  { key: 'now', path: '/now/', sky: 'golden' },
  { key: 'coffee', path: '/coffee/', sky: 'paper' },
  { key: 'coffee-snoopy', path: '/coffee/snoopy/', sky: 'paper' },
  { key: 'pokemon', path: '/pokemon/', sky: 'paper' },
  { key: 'art', path: '/art/', sky: 'paper' },
  { key: 'projects', path: '/projects/', sky: 'night' },
  { key: 'archive', path: '/archive/', sky: 'golden' },
  { key: 'archive-tweets', path: '/archive/tweets/', sky: 'night' },
  { key: 'game', path: '/game/', sky: 'night' },
  { key: 'peggle', path: '/peggle/', sky: 'golden' },
  { key: 'about', path: '/about/', sky: 'golden' },
  { key: 'height', path: '/height/', sky: 'paper', hide: '.board, .tom-says' },
  { key: 'theo-mouse', path: '/theo-mouse/', sky: 'paper' },
  { key: 'bench', path: '/bench/', sky: 'golden' },
  { key: '404', path: '/404/', sky: 'golden' },
];
const fileOf = ({ key }) => path.join(root, 'public/images/social', `${key}.jpg`);

async function check() {
  for (const card of cards) {
    const file = fileOf(card);
    const name = path.relative(root, file);
    const { width, height } = await sharp(file).metadata();
    if (width !== WIDTH || height !== HEIGHT) throw new Error(`${name} must be exactly ${WIDTH}×${HEIGHT}`);
    const { size } = await stat(file);
    if (size > MAX_BYTES) throw new Error(`${name} is ${Math.round(size / 1000)} KB; keep it under ${MAX_BYTES / 1000}`);
  }
  console.log(`social cards: ${cards.length} verified`);
}

async function shoot() {
  const { chromium } = createRequire(path.join(root, 'package.json'))('playwright');
  const browser = await chromium.launch();
  for (const card of cards.filter(({ key }) => !only.length || only.includes(key))) {
    const context = await browser.newContext({
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: 2,
      reducedMotion: 'reduce',
      // Cards name their hour, and the site follows the visitor's clock.
      timezoneId: 'America/Chicago',
    });
    await context.addInitScript(([sky, view]) => {
      sessionStorage.setItem('tomfoolery:sky-pick', `${sky} ${Date.now()}`);
      if (view) localStorage.setItem('tomfoolery:sky-chair-windows', JSON.stringify({ viewId: view }));
    }, [card.sky, card.view]);
    const page = await context.newPage();
    if (card.at) await page.clock.setFixedTime(new Date(card.at));
    await page.goto(new URL(card.path, site).href, { waitUntil: 'load' });
    await page.addStyleTag({ content: `.gantry, .gantry *, .skip-link, astro-dev-toolbar, ${card.hide ?? '.none'} { visibility: hidden !important; } ${card.css ?? ''}` });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(card.at ? 9000 : 1800);
    await sharp(await page.screenshot())
      .resize(WIDTH, HEIGHT)
      .jpeg({ quality: 82, mozjpeg: true })
      .toFile(fileOf(card));
    await context.close();
    console.log(`  ${card.key}`);
  }
  await browser.close();
}

if (!args.includes('--check')) await shoot();
await check();
