import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// A real graphics card turns these into a broken number, and the bloom spreads it over the whole picture as black.
// Software renderers, which is all a test machine has, draw them without complaint. So the source is checked instead.
const dir = join(__dirname, '../view/three');
const shaders = readdirSync(dir).filter((f) => f.endsWith('.js')).flatMap((file) =>
  [...readFileSync(join(dir, file), 'utf8').matchAll(/(?:vertexShader|fragmentShader):\s*(?:SAFE \+ )?(?:\/\* glsl \*\/)?(`[\s\S]*?`|'[^']*')/g)].map((m) => ({ file, code: m[1] })));

describe('shaders are safe on a real graphics card', () => {
  it('finds them', () => expect(shaders.length).toBeGreaterThan(12));
  it.each(shaders)('$file', ({ code }) => {
    expect(code).not.toMatch(/\bnormalize\(/);   // use unit()
    expect(code).not.toMatch(/\bsmoothstep\(/);  // use ease()
    for (const [, inside] of code.matchAll(/\bpow\((.{6})/g)) expect(inside).toMatch(/^(max\(|t, )/);
  });
  it('cleans the picture before the bloom', () => {
    const look = readFileSync(join(dir, 'look.js'), 'utf8');
    expect(look.indexOf('addPass(clean)')).toBeGreaterThan(0);
    expect(look.indexOf('addPass(clean)')).toBeLessThan(look.indexOf('addPass(bloom)'));
  });
});
