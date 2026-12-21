import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('GLSL ES 3.00 portability guard (v2 shaders)', () => {
  const files = [
    path.resolve('src/scripts/sunroom/sky/renderer-v2.ts'),
    path.resolve('src/scripts/sunroom/sky/glsl-camera.ts'),
  ];

  it('contains zero reversed smoothstep(edge0 >= edge1) numeric literals', () => {
    const violations: string[] = [];
    const rx = /smoothstep\s*\(\s*([-+]?\d+(?:\.\d+)?)\s*,\s*([-+]?\d+(?:\.\d+)?)\s*,/g;
    for (const file of files) {
      const src = fs.readFileSync(file, 'utf8');
      let match: RegExpExecArray | null;
      while ((match = rx.exec(src)) !== null) {
        const a = Number(match[1]);
        const b = Number(match[2]);
        if (a >= b) {
          const line = src.slice(0, match.index).split('\n').length;
          violations.push(`${path.basename(file)}:${line} smoothstep(${a}, ${b}, ...)`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('guards pow() bases against literal 0.0 to avoid ANGLE/mobile NaN', () => {
    const violations: string[] = [];
    const rx = /pow\s*\(\s*max\s*\([^,]+,\s*0(?:\.0+)?\s*\)/g;
    for (const file of files) {
      const src = fs.readFileSync(file, 'utf8');
      const hits = src.match(rx) ?? [];
      for (const h of hits) violations.push(`${path.basename(file)}: ${h}`);
    }
    expect(violations).toEqual([]);
  });
});
