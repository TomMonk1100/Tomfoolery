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
  { name: 'Default (Hearthwood)', vars: defaultVars },
  { name: 'Golden Hour', vars: goldenVars },
  { name: 'Night (Bortle-3)', vars: nightVars },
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

const targetTokens = ['--color-ink', '--color-muted'];
const backgroundTokens = ['--color-canvas', '--color-surface', '--color-surface-2', '--mat-paper'];

let hasFailure = false;

for (const theme of themes) {
  console.log(`\n=== Theme: ${theme.name} ===`);
  console.log('Foreground      | Background      | Ratio | Status');
  console.log('--------------------------------------------------');
  
  for (const fgToken of targetTokens) {
    const fgHex = theme.vars[fgToken];
    if (!fgHex || !fgHex.startsWith('#')) continue;
    const fgRgb = hexToRgb(fgHex);
    
    for (const bgToken of backgroundTokens) {
      const bgHex = theme.vars[bgToken];
      if (!bgHex || !bgHex.startsWith('#')) continue;
      const bgRgb = hexToRgb(bgHex);
      
      const ratio = getContrastRatio(fgRgb, bgRgb);
      const passed = ratio >= 4.5;
      if (!passed) hasFailure = true;
      
      const status = passed ? 'PASS (>= 4.5)' : 'FAIL (< 4.5)';
      console.log(`${fgToken.padEnd(15)} | ${bgToken.padEnd(15)} | ${ratio.toFixed(2).padStart(5)} | ${status}`);
    }
  }
}

if (hasFailure) {
  console.error('\n❌ Contrast check failed: Some color combinations do not meet WCAG AA (>= 4.5:1).');
  process.exit(1);
} else {
  console.log('\n✨ All checked theme contrast ratios meet WCAG AA (>= 4.5:1)!');
  process.exit(0);
}
