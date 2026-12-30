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

  it('guards every GLSL pow() base against zero or negative values', () => {
    const violations: string[] = [];
    const safeVars = new Set(['denom', 'sunAlign', 'moonAlign', 'safe']);
    const rx = /\bpow\s*\(/g;
    for (const file of files) {
      const src = fs.readFileSync(file, 'utf8');
      const glslBlocks = [...src.matchAll(/(?:\/\* glsl \*\/\s*)?`([\s\S]*?)`/g)].filter(
        (m) => m[0].startsWith('/* glsl */') || m[1].includes('#version 300 es')
      );
      for (const block of glslBlocks) {
        const text = block[1];
        const blockStart = (block.index ?? 0) + block[0].indexOf(block[1]);
        let match: RegExpExecArray | null;
        rx.lastIndex = 0;
        while ((match = rx.exec(text)) !== null) {
          let depth = 1;
          let i = match.index + match[0].length;
          let firstArg = '';
          while (i < text.length && depth > 0) {
            const ch = text[i];
            if (ch === '(') depth++;
            else if (ch === ')') depth--;
            else if (ch === ',' && depth === 1) break;
            if (depth > 0) firstArg += ch;
            i++;
          }
          const arg = firstArg.trim();
          const isPositiveLiteral = /^\d+(?:\.\d+)?$/.test(arg) && Number(arg) > 0;
          const isGuardedMax = /^max\s*\([\s\S]*,\s*(?:vec3\s*\(\s*)?([0-9.eE+-]+)\s*\)?\s*\)$/.exec(arg);
          const maxOk = isGuardedMax !== null && Number(isGuardedMax[1]) > 0;
          const isSafeVar = safeVars.has(arg);
          if (!isPositiveLiteral && !maxOk && !isSafeVar) {
            const line = src.slice(0, blockStart + match.index).split('\n').length;
            violations.push(`${path.basename(file)}:${line} pow(${arg}, ...)`);
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('guards atan(x, z) and atan(y, x) calls against zero-length vectors', () => {
    const violations: string[] = [];
    const rx = /\batan\s*\(\s*([A-Za-z_]\w*)\.(x|y)\s*,\s*\1\.(z|x)\s*\)/g;
    for (const file of files) {
      const src = fs.readFileSync(file, 'utf8');
      const lines = src.split('\n');
      let match: RegExpExecArray | null;
      rx.lastIndex = 0;
      while ((match = rx.exec(src)) !== null) {
        const lineIdx = src.slice(0, match.index).split('\n').length - 1;
        const vec = match[1];
        const line = lines[lineIdx] ?? '';
        const hasGuard =
          new RegExp(`length\\s*\\(\\s*${vec}(?:\\.xz)?\\s*\\)\\s*<\\s*1e-5\\s*\\?`).test(line) ||
          /horiz\s*<\s*1e-5\s*\?/.test(line);
        if (!hasGuard) {
          violations.push(`${path.basename(file)}:${lineIdx + 1} ${match[0]}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });
});
