/**
 * WebGL2 runtime for the photorealistic latte art surface renderer.
 *
 * Streams CupSurface typed arrays from milk.ts into GPU textures (caching by
 * surface.version so stationary frames / moving jug shadows skip all uploads)
 * and renders a single fullscreen triangle with high-DPI optical lighting.
 */

import { LATTE_FRAG_SHADER, LATTE_VERT_SHADER } from './gl-shaders';
import type { CupSurface } from './milk';

export type SceneMode = 'live' | 'desk' | 'night' | 'classic' | 'portrait';

export interface LatteRenderOpts {
  jugPos?: readonly [number, number];
  jugHigh?: number;
  jugAlpha?: number;
  scene?: SceneMode;
  showInk?: boolean;
  time?: number;
}

export interface LatteGL {
  readonly canvas: HTMLCanvasElement;
  isAvailable(): boolean;
  render(surface: CupSurface, size: number, opts?: LatteRenderOpts): boolean;
  renderToCanvas(
    surface: CupSurface,
    target: HTMLCanvasElement | CanvasRenderingContext2D,
    size: number,
    opts?: LatteRenderOpts,
  ): boolean;
  dispose(): void;
}

const SCENE_ID: Record<SceneMode, number> = {
  live: 0,
  classic: 0,
  desk: 1,
  night: 2,
  portrait: 3,
};

interface Uniforms {
  foamTex: WebGLUniformLocation | null;
  flowTex: WebGLUniformLocation | null;
  waveTex: WebGLUniformLocation | null;
  packed8: WebGLUniformLocation | null;
  foamSize: WebGLUniformLocation | null;
  showInk: WebGLUniformLocation | null;
  sceneMode: WebGLUniformLocation | null;
  jugPos: WebGLUniformLocation | null;
  jugHigh: WebGLUniformLocation | null;
  jugAlpha: WebGLUniformLocation | null;
  time: WebGLUniformLocation | null;
}

function packByte(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0;
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function linkProgram(gl: WebGL2RenderingContext, vertSrc: string, fragSrc: string): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function createLinearTexture(gl: WebGL2RenderingContext): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

function isCanvasElement(target: HTMLCanvasElement | CanvasRenderingContext2D): target is HTMLCanvasElement {
  return typeof (target as HTMLCanvasElement).getContext === 'function';
}

export function createLatteGL(providedCanvas?: HTMLCanvasElement): LatteGL {
  if (!providedCanvas && typeof document === 'undefined') {
    return {
      canvas: null as unknown as HTMLCanvasElement,
      isAvailable: () => false,
      render: () => false,
      renderToCanvas: () => false,
      dispose: () => {},
    };
  }

  const canvas = providedCanvas ?? document.createElement('canvas');
  let gl: WebGL2RenderingContext | null = null;
  let program: WebGLProgram | null = null;
  let vao: WebGLVertexArrayObject | null = null;
  let foamTex: WebGLTexture | null = null;
  let flowTex: WebGLTexture | null = null;
  let waveTex: WebGLTexture | null = null;
  let uniforms: Uniforms | null = null;

  let disposed = false;
  let contextLost = false;
  let packed8 = false;
  let lastVersion = -1;
  let lastSurfaceRef: Float32Array | null = null;
  let lastFoamSize = 0;
  let lastCoarse = 0;
  let texturesAllocated = false;

  // Reusable staging buffers sized for standard 384x384 / 96x96 grids.
  let foamBuf = new Uint8Array(384 * 384 * 4);
  let flowBuf = new Float32Array(96 * 96 * 4);
  let waveBuf = new Float32Array(96 * 96 * 4);
  let flowBuf8: Uint8Array | null = null;
  let waveBuf8: Uint8Array | null = null;

  function releaseResources(): void {
    if (!gl) return;
    if (foamTex) gl.deleteTexture(foamTex);
    if (flowTex) gl.deleteTexture(flowTex);
    if (waveTex) gl.deleteTexture(waveTex);
    if (vao) gl.deleteVertexArray(vao);
    if (program) gl.deleteProgram(program);
    foamTex = flowTex = waveTex = null;
    vao = null;
    program = null;
    uniforms = null;
    texturesAllocated = false;
    lastVersion = -1;
    lastSurfaceRef = null;
  }

  function initGL(): boolean {
    if (disposed || contextLost) return false;
    if (!gl) {
      gl = canvas.getContext('webgl2', {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: false,
        preserveDrawingBuffer: false,
      });
    }
    if (!gl || gl.isContextLost()) return false;

    releaseResources();

    program = linkProgram(gl, LATTE_VERT_SHADER, LATTE_FRAG_SHADER);
    if (!program) return false;

    vao = gl.createVertexArray();
    foamTex = createLinearTexture(gl);
    flowTex = createLinearTexture(gl);
    waveTex = createLinearTexture(gl);
    if (!vao || !foamTex || !flowTex || !waveTex) {
      releaseResources();
      return false;
    }

    uniforms = {
      foamTex: gl.getUniformLocation(program, 'u_foamTex'),
      flowTex: gl.getUniformLocation(program, 'u_flowTex'),
      waveTex: gl.getUniformLocation(program, 'u_waveTex'),
      packed8: gl.getUniformLocation(program, 'u_packed8'),
      foamSize: gl.getUniformLocation(program, 'u_foamSize'),
      showInk: gl.getUniformLocation(program, 'u_showInk'),
      sceneMode: gl.getUniformLocation(program, 'u_sceneMode'),
      jugPos: gl.getUniformLocation(program, 'u_jugPos'),
      jugHigh: gl.getUniformLocation(program, 'u_jugHigh'),
      jugAlpha: gl.getUniformLocation(program, 'u_jugAlpha'),
      time: gl.getUniformLocation(program, 'u_time'),
    };

    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);

    // Core WebGL2 guarantees RGBA16F is texture-filterable with LINEAR,
    // though some software drivers reject FLOAT source uploads; probe lazily on first upload.
    packed8 = false;
    return true;
  }

  function ensureBuffers(foamSize: number, coarse: number): void {
    const foamLen = foamSize * foamSize * 4;
    if (foamBuf.length !== foamLen) foamBuf = new Uint8Array(foamLen);

    const coarseLen = coarse * coarse * 4;
    if (flowBuf.length !== coarseLen) flowBuf = new Float32Array(coarseLen);
    if (waveBuf.length !== coarseLen) waveBuf = new Float32Array(coarseLen);

    if (packed8) {
      if (!flowBuf8 || flowBuf8.length !== coarseLen) flowBuf8 = new Uint8Array(coarseLen);
      if (!waveBuf8 || waveBuf8.length !== coarseLen) waveBuf8 = new Uint8Array(coarseLen);
    }
  }

  function allocateTextures(
    g: WebGL2RenderingContext,
    foamSize: number,
    coarse: number,
    reallocateFoam = true,
  ): void {
    if (reallocateFoam) {
      g.bindTexture(g.TEXTURE_2D, foamTex);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, foamSize, foamSize, 0, g.RGBA, g.UNSIGNED_BYTE, null);
    }

    if (!packed8) {
      for (let k = 0; k < 16 && g.getError() !== g.NO_ERROR; k++) {
        // Clear pending error flags before probing RGBA16F allocation.
      }
      g.bindTexture(g.TEXTURE_2D, flowTex);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, coarse, coarse, 0, g.RGBA, g.FLOAT, null);
      g.bindTexture(g.TEXTURE_2D, waveTex);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, coarse, coarse, 0, g.RGBA, g.FLOAT, null);
      if (g.getError() !== g.NO_ERROR) {
        packed8 = true;
      }
    }

    if (packed8) {
      ensureBuffers(foamSize, coarse);
      g.bindTexture(g.TEXTURE_2D, flowTex);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, coarse, coarse, 0, g.RGBA, g.UNSIGNED_BYTE, null);
      g.bindTexture(g.TEXTURE_2D, waveTex);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, coarse, coarse, 0, g.RGBA, g.UNSIGNED_BYTE, null);
    }

    lastFoamSize = foamSize;
    lastCoarse = coarse;
    texturesAllocated = true;
  }

  function packAndUpload(g: WebGL2RenderingContext, surface: CupSurface): void {
    const foamSize = surface.size;
    const coarse = surface.coarse;
    ensureBuffers(foamSize, coarse);

    const sizeChanged = !texturesAllocated || foamSize !== lastFoamSize || coarse !== lastCoarse;
    if (sizeChanged) {
      allocateTextures(g, foamSize, coarse);
    }

    // 1. Pack 384x384 foam layers + ink into RGBA8.
    const { a, b, c, ink } = surface;
    const foamTotal = foamSize * foamSize;
    for (let i = 0, p = 0; i < foamTotal; i++, p += 4) {
      const va = a[i];
      const vb = b[i];
      const vc = c[i];
      const vi = ink[i];
      foamBuf[p] = va <= 0 ? 0 : va >= 1 ? 255 : (va * 255 + 0.5) | 0;
      foamBuf[p + 1] = vb <= 0 ? 0 : vb >= 1 ? 255 : (vb * 255 + 0.5) | 0;
      foamBuf[p + 2] = vc <= 0 ? 0 : vc >= 1 ? 255 : (vc * 255 + 0.5) | 0;
      foamBuf[p + 3] = vi <= 0 ? 0 : vi >= 1 ? 255 : (vi * 255 + 0.5) | 0;
    }

    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, foamTex);
    g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, foamSize, foamSize, g.RGBA, g.UNSIGNED_BYTE, foamBuf);

    // 2. Pack 96x96 flow (ox_uv, oy_uv, blend, veil) + wave (wave, cu, cv, fold).
    const { ox, oy, blend, veil, wave, cu, cv, fold } = surface;
    const coarseTotal = coarse * coarse;
    const invSize = 1 / foamSize;

    if (!packed8) {
      for (let i = 0, p = 0; i < coarseTotal; i++, p += 4) {
        flowBuf[p] = ox[i] * invSize;
        flowBuf[p + 1] = oy[i] * invSize;
        flowBuf[p + 2] = blend[i];
        flowBuf[p + 3] = veil[i];

        waveBuf[p] = wave[i];
        waveBuf[p + 1] = cu[i];
        waveBuf[p + 2] = cv[i];
        waveBuf[p + 3] = fold ? fold[i] : 0;
      }

      if (sizeChanged) {
        for (let k = 0; k < 16 && g.getError() !== g.NO_ERROR; k++) {
          // Clear prior error flags before probing FLOAT texSubImage2D.
        }
      }

      g.activeTexture(g.TEXTURE1);
      g.bindTexture(g.TEXTURE_2D, flowTex);
      g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, coarse, coarse, g.RGBA, g.FLOAT, flowBuf);

      g.activeTexture(g.TEXTURE2);
      g.bindTexture(g.TEXTURE_2D, waveTex);
      g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, coarse, coarse, g.RGBA, g.FLOAT, waveBuf);

      if (sizeChanged && g.getError() !== g.NO_ERROR) {
        // Fallback to RGBA8 packed encoding without wiping foamTex.
        packed8 = true;
        allocateTextures(g, foamSize, coarse, false);
      }
    }

    if (packed8 && flowBuf8 && waveBuf8) {
      for (let i = 0, p = 0; i < coarseTotal; i++, p += 4) {
        flowBuf8[p] = packByte(ox[i] * invSize * 0.5 + 0.5);
        flowBuf8[p + 1] = packByte(oy[i] * invSize * 0.5 + 0.5);
        flowBuf8[p + 2] = packByte(blend[i]);
        flowBuf8[p + 3] = packByte(veil[i]);

        waveBuf8[p] = packByte(wave[i] * 2.0 + 0.5);
        waveBuf8[p + 1] = packByte(cu[i] * 0.5 + 0.5);
        waveBuf8[p + 2] = packByte(cv[i] * 0.5 + 0.5);
        waveBuf8[p + 3] = packByte(fold ? fold[i] : 0);
      }

      g.activeTexture(g.TEXTURE1);
      g.bindTexture(g.TEXTURE_2D, flowTex);
      g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, coarse, coarse, g.RGBA, g.UNSIGNED_BYTE, flowBuf8);

      g.activeTexture(g.TEXTURE2);
      g.bindTexture(g.TEXTURE_2D, waveTex);
      g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, coarse, coarse, g.RGBA, g.UNSIGNED_BYTE, waveBuf8);
    }

    lastVersion = surface.version;
    lastSurfaceRef = surface.a;
  }

  const onContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
    texturesAllocated = false;
    lastVersion = -1;
    lastSurfaceRef = null;
  };

  const onContextRestored = () => {
    contextLost = false;
    initGL();
  };

  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  initGL();

  function isAvailable(): boolean {
    return !disposed && !contextLost && gl !== null && program !== null && !gl.isContextLost();
  }

  function render(surface: CupSurface, size: number, opts: LatteRenderOpts = {}): boolean {
    if (disposed || contextLost) return false;
    if (!gl || !program || !uniforms || !vao) {
      if (!initGL()) return false;
    }
    const g = gl;
    if (!g || !program || !uniforms || !vao || g.isContextLost()) return false;

    const px = Math.max(1, Math.round(size));
    if (canvas.width !== px || canvas.height !== px) {
      canvas.width = px;
      canvas.height = px;
    }

    if (
      surface.a !== lastSurfaceRef ||
      surface.version !== lastVersion ||
      !texturesAllocated ||
      surface.size !== lastFoamSize ||
      surface.coarse !== lastCoarse
    ) {
      packAndUpload(g, surface);
    }

    g.viewport(0, 0, px, px);
    g.colorMask(true, true, true, true);
    g.clearColor(0, 0, 0, 0);
    g.clear(g.COLOR_BUFFER_BIT);

    g.useProgram(program);
    g.bindVertexArray(vao);

    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, foamTex);
    g.activeTexture(g.TEXTURE1);
    g.bindTexture(g.TEXTURE_2D, flowTex);
    g.activeTexture(g.TEXTURE2);
    g.bindTexture(g.TEXTURE_2D, waveTex);

    const jugPos = opts.jugPos ?? [0.5, 0.5];
    const sceneMode = SCENE_ID[opts.scene ?? 'live'] ?? 0;

    g.uniform1i(uniforms.foamTex, 0);
    g.uniform1i(uniforms.flowTex, 1);
    g.uniform1i(uniforms.waveTex, 2);
    g.uniform1i(uniforms.packed8, packed8 ? 1 : 0);
    g.uniform1f(uniforms.foamSize, surface.size);
    g.uniform1f(uniforms.showInk, opts.showInk === false ? 0 : 1);
    g.uniform1i(uniforms.sceneMode, sceneMode);
    g.uniform2f(uniforms.jugPos, jugPos[0], jugPos[1]);
    g.uniform1f(uniforms.jugHigh, opts.jugHigh ?? 0);
    g.uniform1f(uniforms.jugAlpha, opts.jugAlpha ?? 0);
    g.uniform1f(uniforms.time, opts.time ?? 0);

    g.drawArrays(g.TRIANGLES, 0, 3);
    return true;
  }

  function renderToCanvas(
    surface: CupSurface,
    target: HTMLCanvasElement | CanvasRenderingContext2D,
    size: number,
    opts?: LatteRenderOpts,
  ): boolean {
    if (!render(surface, size, opts)) return false;

    if (isCanvasElement(target)) {
      const ctx = target.getContext('2d');
      if (!ctx) return false;
      const w = target.width || canvas.width;
      const h = target.height || canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(canvas, 0, 0, w, h);
      return true;
    }

    target.drawImage(canvas, 0, 0, Math.max(1, Math.round(size)), Math.max(1, Math.round(size)));
    return true;
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    canvas.removeEventListener('webglcontextlost', onContextLost);
    canvas.removeEventListener('webglcontextrestored', onContextRestored);
    releaseResources();
    if (gl && !gl.isContextLost()) {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    gl = null;
    if (!providedCanvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  return {
    canvas,
    isAvailable,
    render,
    renderToCanvas,
    dispose,
  };
}
