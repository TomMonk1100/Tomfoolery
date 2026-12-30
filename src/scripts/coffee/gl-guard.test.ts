import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LATTE_FRAG_SHADER, LATTE_VERT_SHADER } from './gl-shaders';
import { createLatteGL } from './gl-latte';

describe('Latte WebGL2 GLSL ES 3.00 portability guard', () => {
  const shaderFile = path.resolve('src/scripts/coffee/gl-shaders.ts');

  it('starts both shaders with #version 300 es and declares precision highp float in fragment shader', () => {
    expect(LATTE_VERT_SHADER.startsWith('#version 300 es\n')).toBe(true);
    expect(LATTE_FRAG_SHADER.startsWith('#version 300 es\n')).toBe(true);
    expect(LATTE_VERT_SHADER).toContain('precision highp float;');
    expect(LATTE_FRAG_SHADER).toContain('precision highp float;');
    expect(LATTE_VERT_SHADER).toContain('out vec2 v_uv;');
    expect(LATTE_FRAG_SHADER).toContain('in vec2 v_uv;');
  });

  it('declares all required optical engine uniforms', () => {
    for (const uniform of [
      'u_foamTex',
      'u_flowTex',
      'u_waveTex',
      'u_packed8',
      'u_foamSize',
      'u_showInk',
      'u_sceneMode',
      'u_jugPos',
      'u_jugHigh',
      'u_jugAlpha',
      'u_time',
    ]) {
      expect(LATTE_FRAG_SHADER).toContain(uniform);
    }
  });

  it('contains zero reversed smoothstep(edge0 >= edge1) numeric literals', () => {
    const src = fs.readFileSync(shaderFile, 'utf8');
    const rx = /smoothstep\s*\(\s*([-+]?\d+(?:\.\d+)?)\s*,\s*([-+]?\d+(?:\.\d+)?)\s*,/g;
    const violations: string[] = [];
    let match: RegExpExecArray | null;
    while ((match = rx.exec(src)) !== null) {
      const a = Number(match[1]);
      const b = Number(match[2]);
      if (a >= b) {
        const line = src.slice(0, match.index).split('\n').length;
        violations.push(`gl-shaders.ts:${line} smoothstep(${a}, ${b}, ...)`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('guards pow() bases against literal 0.0 to avoid ANGLE/mobile NaN', () => {
    const src = fs.readFileSync(shaderFile, 'utf8');
    const zeroMaxRx = /pow\s*\(\s*max\s*\([^,]+,\s*(?:vec3\s*\(\s*)?0(?:\.0+)?\s*\)?\s*\)/g;
    expect(src.match(zeroMaxRx) ?? []).toEqual([]);

    // Every pow() call in the GLSL sources must guard its base with max(..., >= 1e-5).
    for (const shader of [LATTE_VERT_SHADER, LATTE_FRAG_SHADER]) {
      const powCalls = shader.match(/pow\s*\([^;]+;/g) ?? [];
      for (const call of powCalls) {
        expect(call).toMatch(/max\s*\([^,]+,\s*(?:vec3\s*\(\s*)?1e-5/);
      }
    }
  });

  it('contains zero artificial periodic cosine bands or ripple terms in fragment shader', () => {
    expect(LATTE_FRAG_SHADER).not.toMatch(/\bbands\b/i);
    // Guard against periodic cos(k * t ...) ring formulas used in legacy CPU painter.
    expect(LATTE_FRAG_SHADER).not.toMatch(/cos\s*\(\s*\d+(?:\.\d+)?\s*\*/);
    expect(LATTE_FRAG_SHADER).not.toMatch(/0\.5\s*\+\s*0\.5\s*\*\s*cos\s*\(/);
  });

  it('uses multi-scale analyzeCremaVein and eliminates concentric mr * 14.0 crema banding', () => {
    expect(LATTE_FRAG_SHADER).toContain('analyzeCremaVein');
    expect(LATTE_FRAG_SHADER).toContain('edgeOpen');
    expect(LATTE_FRAG_SHADER).not.toContain('veinIndent');
    expect(LATTE_FRAG_SHADER).not.toContain('mr * 14.0');
  });

  it('guards atan(matP.y, matP.x) against (0, 0) undefined behavior', () => {
    expect(LATTE_FRAG_SHADER).toContain('mr > 1e-5 ? atan(matP.y, matP.x) : 0.0');
    const unguarded = LATTE_FRAG_SHADER.match(/(?<!mr > 1e-5 \? )atan\(matP\.y,\s*matP\.x\)/g) ?? [];
    expect(unguarded).toEqual([]);
  });

  it('safely degrades when created without a DOM/WebGL2 context', () => {
    const gl = createLatteGL();
    expect(gl.isAvailable()).toBe(false);
    gl.dispose();
  });
});
