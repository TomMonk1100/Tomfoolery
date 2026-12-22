import fs from 'node:fs';
import path from 'node:path';

const cssPath = path.resolve('src/styles/global.css');
const cssContent = fs.readFileSync(cssPath, 'utf8');

function parseCssVariables(css) {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const blocks = {};
  const regex = /([^{}]+)\s*\{([^{}]+)\}/g;
  let match;
  while ((match = regex.exec(stripped)) !== null) {
    const selectors = match[1].trim();
    const body = match[2];
    
    const vars = {};
    const varRegex = /(--[\w-]+)\s*:\s*([^;]+);/g;
    let varMatch;
    while ((varMatch = varRegex.exec(body)) !== null) {
      vars[varMatch[1].trim()] = varMatch[2].trim();
    }
    
    if (Object.keys(vars).length > 0) {
      selectors.split(',').forEach(sel => {
        const s = sel.trim();
        if (!blocks[s]) blocks[s] = {};
        Object.assign(blocks[s], vars);
      });
    }
  }
  return blocks;
}

const blocks = parseCssVariables(cssContent);

let defaultVars = {};
if (blocks['@theme']) Object.assign(defaultVars, blocks['@theme']);
for (const [sel, vars] of Object.entries(blocks)) {
  if (sel === ':root' || sel.startsWith(':root:')) {
    Object.assign(defaultVars, vars);
  }
}

const goldenBlock = blocks[':root[data-sky-theme="golden"]'];
if (!goldenBlock || Object.keys(goldenBlock).length === 0) {
  console.error('❌ Contrast check failed: Missing or empty :root[data-sky-theme="golden"] block.');
  process.exit(1);
}

const nightBlock = blocks[':root[data-sky-theme="night"]'];
if (!nightBlock || Object.keys(nightBlock).length === 0) {
  console.error('❌ Contrast check failed: Missing or empty :root[data-sky-theme="night"] block.');
  process.exit(1);
}

const goldenVars = { ...defaultVars, ...goldenBlock };
const nightVars = { ...defaultVars, ...nightBlock };

const themes = [
  { name: 'Day', vars: defaultVars },
  { name: 'Golden Hour', vars: goldenVars },
  { name: 'Night', vars: nightVars },
];

function hexToRgb(hex) {
  let cleanHex = hex.replace(/^#/, '');
  if (cleanHex.length === 3) {
    cleanHex = cleanHex.split('').map(c => c + c).join('');
  }
  const num = parseInt(cleanHex, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function getLuminance(r, g, b) {
  const a = [r, g, b].map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
}

function getContrastRatio(rgb1, rgb2) {
  const lum1 = getLuminance(...rgb1);
  const lum2 = getLuminance(...rgb2);
  const brightest = Math.max(lum1, lum2);
  const darkest = Math.min(lum1, lum2);
  return (brightest + 0.05) / (darkest + 0.05);
}

const sheets = ['--color-canvas', '--color-surface', '--color-surface-2', '--mat-paper'];
const inks = ['--color-ink', '--color-muted', '--color-accent-ink', '--color-gold-ink', '--color-moss-ink', '--color-signal-ink'];
/** Lettering, then what it is painted on. */
const pairs = [
  ...inks.flatMap((ink) => sheets.map((sheet) => [ink, sheet])),
  // Road signs keep their colours all day, so these are the same in every theme.
  ...['--sign-green', '--sign-blue', '--sign-brown', '--sign-red'].map((sign) => ['--sign-white', sign]),
  ...['--sign-yellow', '--sign-orange', '--sign-white'].map((sign) => ['--sign-black', sign]),
  // Tom's writing on ruled paper.
  ['--page-ink', '--page'],
];

let hasFailure = false;

for (const theme of themes) {
  console.log(`\n=== Theme: ${theme.name} ===`);
  console.log('Lettering          | On                | Ratio | Status');
  console.log('-------------------------------------------------------');
  for (const [ink, sheet] of pairs) {
    const inkHex = theme.vars[ink];
    const sheetHex = theme.vars[sheet];
    if (!inkHex?.startsWith('#') || !sheetHex?.startsWith('#')) {
      console.error(`❌ ${ink} on ${sheet}: both must be written as hex colours in global.css.`);
      hasFailure = true;
      continue;
    }
    const ratio = getContrastRatio(hexToRgb(inkHex), hexToRgb(sheetHex));
    const passed = ratio >= 4.5;
    if (!passed) hasFailure = true;
    console.log(`${ink.padEnd(18)} | ${sheet.padEnd(17)} | ${ratio.toFixed(2).padStart(5)} | ${passed ? 'PASS (>= 4.5)' : 'FAIL (< 4.5)'}`);
  }
}

if (hasFailure) {
  console.error('\n❌ Contrast check failed: Some color combinations do not meet WCAG AA (>= 4.5:1).');
  process.exit(1);
} else {
  console.log('\n✨ All checked theme contrast ratios meet WCAG AA (>= 4.5:1)!');
  process.exit(0);
}
