// node docs/last-light/lookdev/shoot.cjs <out folder>: serves this folder with Vite and photographs each scene.
const { chromium } = require('playwright'), path = require('node:path');
(async () => {
  const { createServer } = await import('vite'), out = process.argv[2] ?? '/tmp/lookdev';
  const server = await createServer({ root: __dirname, configFile: false, logLevel: 'error', server: { port: 5199, fs: { allow: [path.join(__dirname, '../../..')] } } }); await server.listen();
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
  for (const [name, w, h, query] of [['flight', 1600, 900, ''], ['dash', 1600, 900, 'dash'], ['phone', 585, 1040, ''], ['shipyard', 1200, 900, 'shot=yard']].filter(([n]) => !process.argv[3] || process.argv[3].split(',').includes(n))) {
    const page = await browser.newPage({ viewport: { width: w, height: h } }); page.on('console', (m) => m.type() === 'error' && console.log(name, m.text().slice(0, 900))); page.on('pageerror', (e) => console.log(name, e.message));
    await page.goto(`http://localhost:5199/?${query}`); await page.waitForFunction(() => document.title === 'ready', null, { timeout: 45000 }).catch((e) => console.log(name, e.message)); console.log(name, await page.evaluate(() => JSON.stringify(window.stats)));
    await page.screenshot({ path: path.join(out, `${name}.png`) }); await page.close();
  }
  await browser.close(); await server.close();
})();
