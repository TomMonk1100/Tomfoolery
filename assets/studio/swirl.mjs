// Draws the machine's swirl once with the room's own shader, for the O in the title.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const [out = 'lens.png'] = process.argv.slice(2);
const room = readFileSync(new URL('../../src/scripts/lab/room.ts', import.meta.url), 'utf8');
const fragment = room
  .match(/const FRAGMENT = `([\s\S]*?)`;/)[1]
  .replace(/void main\(\) \{[\s\S]*$/, 'void main(){ vec2 q=(v-.5)*2.0; vec3 w=whirl(q*.93); outColor=vec4(w*1.04,1.0); }');
const vertex = `#version 300 es
in vec2 a; out vec2 v; void main(){ v=vec2(a.x,1.0-a.y); gl_Position=vec4(a*2.0-1.0,0.0,1.0); }`;

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage();
const url = await page.evaluate(([vs, fs]) => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 560;
  const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true });
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'a');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  gl.uniform1f(gl.getUniformLocation(program, 'uTime'), 21);
  gl.uniform1f(gl.getUniformLocation(program, 'uMachine'), 1);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  return canvas.toDataURL('image/png');
}, [vertex, fragment]);
await browser.close();
writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
