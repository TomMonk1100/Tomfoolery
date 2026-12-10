/**
 * WebGL2 Dual-Tile Panorama Relighting Engine with Canvas 2D Fallback
 * for the Breckenridge 360° Sky Window.
 *
 * Splits the 360° panorama (up to 7200×1016 UHD) into two 1px-wrapped tiles
 * (`0°..180°` and `180°..360°`) so every GPU stays safely under `MAX_TEXTURE_SIZE`
 * (<= 4096) with zero seam cracks and per-pixel painterly 24-hour relighting.
 */

import {
  PANO_DEFAULT_H,
  PANO_DEFAULT_W,
  PANO_HORIZON_FRAC,
  clamp,
  clamp01,
  lerp,
  lerpRgb,
  rgbStr,
  smoothstep,
  wrap180,
  wrap360,
  type RGB,
  type ResolvedSkyWeather,
  type SkyCameraMetrics,
  type SkyLighting,
} from './types';

export interface PanoramaRelightRenderer {
  setImage(img: HTMLImageElement): void;
  render(
    targetCtx: CanvasRenderingContext2D,
    camera: SkyCameraMetrics,
    viewAz: number,
    lighting: SkyLighting,
    weather: ResolvedSkyWeather,
    horizonRgb: RGB,
    lightningPulse: number,
    lightningAz: number,
    animTime: number,
    prefersReducedMotion: boolean
  ): boolean;
  destroy(): void;
}

const PANO_VERT_SRC = `#version 300 es
layout(location = 0) in vec2 a_pos;
out vec2 v_uv;

void main() {
  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const PANO_FRAG_SRC = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_texA;
uniform sampler2D u_texB;

uniform vec2 u_resolution;
uniform float u_stripTopY;
uniform float u_stripDrawH;
uniform float u_viewAz;
uniform float u_fovDeg;
uniform float u_imgW;
uniform float u_imgH;
uniform float u_halfW;
uniform float u_tileAW;
uniform float u_tileBW;
uniform float u_horizonFrac;

uniform float u_sunAz;
uniform float u_dayFactor;
uniform float u_goldenFactor;
uniform float u_nightStrength;
uniform float u_moonFrac;
uniform float u_moonAlt;
uniform float u_moonAz;
uniform float u_overcast;
uniform vec3 u_horizonRgb;
uniform float u_lightning;
uniform float u_lightningAz;
uniform float u_lanternFlicker;
uniform float u_animTime;
uniform float u_motionAmp;
uniform float u_windSpeed;

float azDelta(float a, float b) {
  return mod(a - b + 540.0, 360.0) - 180.0;
}

vec4 samplePano(float azDeg, float vCoord) {
  float wrappedAz = mod(azDeg, 360.0);
  if (wrappedAz < 0.0) {
    wrappedAz += 360.0;
  }

  float px = (wrappedAz / 360.0) * u_imgW;
  if (px >= u_imgW) {
    px -= u_imgW;
  }

  if (px < u_halfW) {
    float uA = (1.0 + px) / u_tileAW;
    return textureLod(u_texA, vec2(uA, vCoord), 0.0);
  }
  float uB = (1.0 + (px - u_halfW)) / u_tileBW;
  return textureLod(u_texB, vec2(uB, vCoord), 0.0);
}

float ellipseMask(float az, float v, float centerAz, float centerV, float rx, float ry) {
  float dx = azDelta(az, centerAz) / rx;
  float dy = (v - centerV) / ry;
  float dist = length(vec2(dx, dy));
  float t = max(0.0, 1.0 - smoothstep(0.0, 1.0, dist));
  return t > 0.0 ? pow(t, 1.5) : 0.0;
}

void applyLivingUvOffset(
  inout float sampleAz,
  inout float sampleV,
  float time,
  float windSpeed,
  float motionAmp
) {
  if (motionAmp <= 0.01) {
    return;
  }

  float az = sampleAz;
  float v = sampleV;
  float dAz = 0.0;
  float dv = 0.0;

  // North Ranch Longhorn Cows (subtle organic life)
  float cow2Head = ellipseMask(az, v, 6.0, 0.775, 2.1, 0.042);
  dv += (sin(time * 0.85) * 0.0026 + sin(time * 2.1) * 0.0007) * cow2Head;

  float cow3Head = ellipseMask(az, v, 13.4, 0.745, 3.4, 0.055);
  dv += sin(time * 0.58 + 1.1) * 0.0020 * cow3Head;
  dAz += cos(time * 0.42 + 0.5) * 0.035 * cow3Head;

  float cow3Ribs = ellipseMask(az, v, 16.0, 0.775, 3.0, 0.045);
  dv += sin(time * 1.15) * 0.0014 * cow3Ribs;

  float cow5Head = ellipseMask(az, v, 22.3, 0.755, 1.8, 0.036);
  dv += sin(time * 0.72 + 2.4) * 0.0022 * cow5Head;

  float cow6Head = ellipseMask(az, v, 24.8, 0.735, 1.8, 0.036);
  dv += sin(time * 0.61 + 4.2) * 0.0018 * cow6Head;

  // Scout & Theo Gentle Breathing (South Meadow)
  float scoutChest = ellipseMask(az, v, 179.0, 0.818, 1.8, 0.034);
  dv += sin(time * 1.45) * 0.0014 * scoutChest;

  float theoBody = ellipseMask(az, v, 171.4, 0.850, 1.2, 0.022);
  dv += sin(time * 1.25 + 1.7) * 0.0010 * theoBody;

  // Live Oak Canopy Wind Rustle
  float windNorm = clamp(windSpeed / 25.0, 0.15, 1.4);
  float southOaks = ellipseMask(az, v, 201.0, 0.485, 18.0, 0.095);
  float courthouseOaks = ellipseMask(az, v, 272.0, 0.545, 12.0, 0.060);
  float ranchBarnOak = ellipseMask(az, v, 19.0, 0.53, 6.0, 0.060);
  float ranchPumpjackOak = ellipseMask(az, v, 42.5, 0.53, 5.0, 0.060);
  float canopyMask = clamp(southOaks + courthouseOaks + ranchBarnOak + ranchPumpjackOak, 0.0, 1.0);
  dAz += sin(time * (1.2 + windNorm * 1.4) + az * 0.45 + v * 18.0) * (0.032 + 0.052 * windNorm) * canopyMask;

  // Living Lake Water Ripples
  float hubbardMask =
    smoothstep(54.0, 58.0, az) *
    (1.0 - smoothstep(128.0, 132.0, az)) *
    smoothstep(0.71, 0.74, v) *
    (1.0 - smoothstep(0.91, 0.94, v));
  float danielMask =
    smoothstep(134.0, 137.0, az) *
    (1.0 - smoothstep(168.0, 171.0, az)) *
    smoothstep(0.64, 0.66, v) *
    (1.0 - smoothstep(0.72, 0.74, v));
  float waterMask = clamp(hubbardMask + danielMask, 0.0, 1.0);
  dAz += sin(v * 145.0 - time * (1.8 + windNorm * 1.6) + az * 0.35) * (0.042 + 0.038 * windNorm) * waterMask;

  sampleAz = az - dAz * motionAmp;
  sampleV = clamp(v - dv * motionAmp, 0.0, 1.0);
}

float computeSilhouetteEdgeMask(
  float sampleAz,
  float sampleV,
  float texA,
  float v,
  float lightAz,
  float az
) {
  float skyNeighborA = samplePano(
    sampleAz + sin(radians(lightAz - az)) * 0.08,
    max(0.0, sampleV - 2.2 / max(u_imgH, 1.0))
  ).a;
  return smoothstep(0.62, 0.95, texA) *
    (1.0 - smoothstep(0.05, 0.48, skyNeighborA)) *
    (1.0 - smoothstep(0.56, 0.66, v));
}

void main() {
  float yPx = v_uv.y * u_resolution.y;
  float v = (yPx - u_stripTopY) / max(u_stripDrawH, 1.0);
  if (v < 0.0 || v > 1.0) {
    fragColor = vec4(0.0);
    return;
  }

  float az = mod(u_viewAz + (v_uv.x - 0.5) * u_fovDeg, 360.0);
  if (az < 0.0) {
    az += 360.0;
  }

  float sampleAz = az;
  float sampleV = v;
  applyLivingUvOffset(sampleAz, sampleV, u_animTime, u_windSpeed, u_motionAmp);

  vec4 tex = samplePano(sampleAz, sampleV);

  if (tex.a < 0.004) {
    fragColor = vec4(0.0);
    return;
  }

  float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
  float sunward = 0.5 + 0.5 * cos(radians(az - u_sunAz));
  float moonward = 0.5 + 0.5 * cos(radians(az - u_moonAz));

  vec3 rgb = tex.rgb;

  // Overcast cooling & gentle daytime desaturation
  float overcastAmt = u_overcast * (1.0 - 0.65 * u_nightStrength);
  vec3 overcastTone = vec3(lum * 0.94, lum * 0.96, lum * 1.01);
  rgb = mix(rgb, overcastTone, overcastAmt * 0.38);
  rgb *= 1.0 - 0.14 * overcastAmt;

  // 1. Daylight: crisp warm sunlit highlights vs cool sky-fill shadows
  float dayWeight = u_dayFactor * (1.0 - 0.45 * u_overcast);
  if (dayWeight > 0.005) {
    vec3 dayFill = mix(vec3(0.95, 0.98, 1.05), vec3(1.06, 1.03, 0.95), sunward);
    rgb *= mix(vec3(1.0), dayFill, dayWeight);
    float dayHighlight = smoothstep(0.28, 0.90, lum) * sunward;
    rgb += vec3(0.055, 0.048, 0.032) * (dayWeight * dayHighlight);
  }

  // 2. Golden Hour / Dawn: multiplicative directional grading + rim & horizon bounce
  float goldWeight = u_goldenFactor * (1.0 - 0.42 * u_overcast);
  if (goldWeight > 0.005) {
    vec3 coolIndigoShadow = vec3(0.58, 0.63, 0.88);
    vec3 warmAmberSun = vec3(1.18, 0.89, 0.65);
    vec3 goldMult = mix(coolIndigoShadow, warmAmberSun, sunward);
    rgb *= mix(vec3(1.0), goldMult, goldWeight * 0.85);

    float rimMask = smoothstep(0.25, 0.88, lum) * pow(sunward, 1.25);
    rgb += vec3(0.21, 0.105, 0.030) * (goldWeight * rimMask);

    float horizonBounce = exp(-abs(v - u_horizonFrac) * 18.0);
    rgb += vec3(0.10, 0.042, 0.018) *
      (goldWeight * horizonBounce * (0.45 + 0.55 * sunward) * smoothstep(0.08, 0.65, lum));

    float fgContact = smoothstep(0.68, 1.0, v);
    rgb *= 1.0 - goldWeight * 0.24 * fgContact;

    float sunEdgeMask = computeSilhouetteEdgeMask(sampleAz, sampleV, tex.a, v, u_sunAz, az);
    rgb += vec3(1.0, 0.68, 0.30) * (sunEdgeMask * goldWeight * (0.35 + 0.65 * sunward) * 0.52);
  }

  // 3. Twilight & Bortle-3 Night: Purkinje scotopic shift + deep moonlit blue-indigo
  if (u_nightStrength > 0.005) {
    vec3 scotopic = vec3(lum * 0.85, lum * 0.94, lum * 1.15);
    rgb = mix(rgb, scotopic, u_nightStrength * 0.55);

    float moonVisible = smoothstep(2.0, 14.0, u_moonAlt);
    float moonSheen =
      moonVisible * u_moonFrac * (0.28 + 0.72 * moonward) * smoothstep(0.22, 0.85, lum);
    vec3 nightMult = vec3(0.11, 0.16, 0.29) + vec3(0.07, 0.09, 0.14) * moonSheen;
    float nightDepth = mix(1.06, 0.80, smoothstep(0.50, 1.0, v));
    rgb *= mix(vec3(1.0), nightMult * nightDepth, u_nightStrength);

    if (moonVisible * u_moonFrac > 0.005) {
      float moonEdgeMask = computeSilhouetteEdgeMask(sampleAz, sampleV, tex.a, v, u_moonAz, az);
      rgb += vec3(0.52, 0.68, 0.96) *
        (moonEdgeMask * u_nightStrength * moonVisible * u_moonFrac * (0.30 + 0.70 * moonward) * 0.32);
    }

    // Integrated night lightmaps (preserve dark ink outlines, warm local surfaces)
    // South Meadow Oil Lantern (Scout & Theo)
    vec2 meadowDiff = vec2(azDelta(az, 173.8) / 13.5, (v - 0.825) / 0.175);
    float meadowDist = length(meadowDiff);
    if (meadowDist < 1.0) {
      float meadowFalloff = pow(1.0 - smoothstep(0.08, 1.0, meadowDist), 1.45);
      float meadowReveal = clamp(meadowFalloff * 0.68 * u_nightStrength * u_lanternFlicker, 0.0, 0.78);
      vec3 lanternLit = tex.rgb * vec3(1.06, 0.84, 0.54);
      rgb = mix(rgb, lanternLit, meadowReveal);
    }

    // Courthouse Streetlamp
    vec2 lampDiff = vec2(azDelta(az, 265.7) / 4.2, (v - 0.625) / 0.085);
    float lampDist = length(lampDiff);
    if (lampDist < 1.0) {
      float lampFalloff = pow(1.0 - smoothstep(0.05, 1.0, lampDist), 1.6);
      vec3 lampLit = tex.rgb * vec3(1.02, 0.86, 0.60);
      rgb = mix(rgb, lampLit, lampFalloff * 0.42 * u_nightStrength);
    }

    // North Ranch Barn Doorway
    vec2 barnDiff = vec2(azDelta(az, 9.0) / 4.5, (v - 0.64) / 0.09);
    float barnDist = length(barnDiff);
    if (barnDist < 1.0) {
      float barnFalloff = pow(1.0 - smoothstep(0.05, 1.0, barnDist), 1.6);
      vec3 barnLit = tex.rgb * vec3(1.04, 0.80, 0.50);
      rgb = mix(rgb, barnLit, barnFalloff * 0.46 * u_nightStrength);
    }
  }

  // 4. Aerial distance haze near horizon
  float hazeBand = exp(-abs(v - u_horizonFrac) * 24.0);
  float hazeMix = mix(0.06, 0.12, clamp(u_overcast * 0.7 + u_goldenFactor * 0.3, 0.0, 1.0)) * hazeBand;
  rgb = mix(rgb, u_horizonRgb, hazeMix);

  // 5. Thunderstorm lightning rim flash
  if (u_lightning > 0.01) {
    float flashFacing = 0.35 + 0.65 * (0.5 + 0.5 * cos(radians(az - u_lightningAz)));
    float flashRim = smoothstep(0.18, 0.85, lum) * flashFacing;
    rgb += vec3(0.55, 0.76, 1.0) * (u_lightning * 0.75 * flashRim);
    rgb += tex.rgb * vec3(0.32, 0.46, 0.72) * (u_lightning * 0.35 * flashFacing);
  }

  fragColor = vec4(clamp(rgb, 0.0, 1.0) * tex.a, tex.a);
}
`;

interface UniformLocations {
  texA: WebGLUniformLocation | null;
  texB: WebGLUniformLocation | null;
  resolution: WebGLUniformLocation | null;
  stripTopY: WebGLUniformLocation | null;
  stripDrawH: WebGLUniformLocation | null;
  viewAz: WebGLUniformLocation | null;
  fovDeg: WebGLUniformLocation | null;
  imgW: WebGLUniformLocation | null;
  imgH: WebGLUniformLocation | null;
  halfW: WebGLUniformLocation | null;
  tileAW: WebGLUniformLocation | null;
  tileBW: WebGLUniformLocation | null;
  horizonFrac: WebGLUniformLocation | null;
  sunAz: WebGLUniformLocation | null;
  dayFactor: WebGLUniformLocation | null;
  goldenFactor: WebGLUniformLocation | null;
  nightStrength: WebGLUniformLocation | null;
  moonFrac: WebGLUniformLocation | null;
  moonAlt: WebGLUniformLocation | null;
  moonAz: WebGLUniformLocation | null;
  overcast: WebGLUniformLocation | null;
  horizonRgb: WebGLUniformLocation | null;
  lightning: WebGLUniformLocation | null;
  lightningAz: WebGLUniformLocation | null;
  lanternFlicker: WebGLUniformLocation | null;
  animTime: WebGLUniformLocation | null;
  motionAmp: WebGLUniformLocation | null;
  windSpeed: WebGLUniformLocation | null;
}

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string
): WebGLShader | null {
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

function createProgram(
  gl: WebGL2RenderingContext,
  vertSrc: string,
  fragSrc: string
): WebGLProgram | null {
  const vert = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const frag = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  if (!vert || !frag) {
    if (vert) gl.deleteShader(vert);
    if (frag) gl.deleteShader(frag);
    return null;
  }

  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    return null;
  }

  gl.attachShader(prog, vert);
  gl.attachShader(prog, frag);
  gl.linkProgram(prog);
  gl.deleteShader(vert);
  gl.deleteShader(frag);

  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function createTileTexture(
  gl: WebGL2RenderingContext,
  tileCanvas: HTMLCanvasElement
): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;

  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tileCanvas);
  return tex;
}

/**
 * Creates a GPU-accelerated WebGL2 dual-tile panorama relighting renderer
 * with automatic Canvas 2D fallback if WebGL2 is unavailable or context-lost.
 */
export function createPanoramaRelightRenderer(signal: AbortSignal): PanoramaRelightRenderer {
  let destroyed = signal.aborted;
  let currentImg: HTMLImageElement | null = null;

  // WebGL2 state
  let glCanvas: HTMLCanvasElement | null = null;
  let gl: WebGL2RenderingContext | null = null;
  let glLost = false;
  let program: WebGLProgram | null = null;
  let vao: WebGLVertexArrayObject | null = null;
  let vbo: WebGLBuffer | null = null;
  let uniforms: UniformLocations | null = null;
  let texA: WebGLTexture | null = null;
  let texB: WebGLTexture | null = null;
  let uploadedImg: HTMLImageElement | null = null;
  let uploadedW = 0;
  let uploadedH = 0;
  let halfW = 0;
  let tileAW = 0;
  let tileBW = 0;

  // Canvas 2D fallback state
  let panoBuffer: HTMLCanvasElement | null = null;
  let panoBufferCtx: CanvasRenderingContext2D | null = null;
  let meadowRevealCanvas: HTMLCanvasElement | null = null;
  let meadowRevealCtx: CanvasRenderingContext2D | null = null;

  const deleteTextures = () => {
    if (gl && !gl.isContextLost()) {
      if (texA) gl.deleteTexture(texA);
      if (texB) gl.deleteTexture(texB);
    }
    texA = null;
    texB = null;
    uploadedImg = null;
    uploadedW = 0;
    uploadedH = 0;
    halfW = 0;
    tileAW = 0;
    tileBW = 0;
  };

  const cleanupGlResources = () => {
    deleteTextures();
    if (gl && !gl.isContextLost()) {
      if (vao) gl.deleteVertexArray(vao);
      if (vbo) gl.deleteBuffer(vbo);
      if (program) gl.deleteProgram(program);
    }
    vao = null;
    vbo = null;
    program = null;
    uniforms = null;
  };

  const initGlPipeline = (): boolean => {
    if (!gl || gl.isContextLost()) return false;
    cleanupGlResources();

    const prog = createProgram(gl, PANO_VERT_SRC, PANO_FRAG_SRC);
    if (!prog) return false;

    const nextVao = gl.createVertexArray();
    const nextVbo = gl.createBuffer();
    if (!nextVao || !nextVbo) {
      if (nextVao) gl.deleteVertexArray(nextVao);
      if (nextVbo) gl.deleteBuffer(nextVbo);
      gl.deleteProgram(prog);
      return false;
    }

    gl.bindVertexArray(nextVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, nextVbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    program = prog;
    vao = nextVao;
    vbo = nextVbo;
    uniforms = {
      texA: gl.getUniformLocation(prog, 'u_texA'),
      texB: gl.getUniformLocation(prog, 'u_texB'),
      resolution: gl.getUniformLocation(prog, 'u_resolution'),
      stripTopY: gl.getUniformLocation(prog, 'u_stripTopY'),
      stripDrawH: gl.getUniformLocation(prog, 'u_stripDrawH'),
      viewAz: gl.getUniformLocation(prog, 'u_viewAz'),
      fovDeg: gl.getUniformLocation(prog, 'u_fovDeg'),
      imgW: gl.getUniformLocation(prog, 'u_imgW'),
      imgH: gl.getUniformLocation(prog, 'u_imgH'),
      halfW: gl.getUniformLocation(prog, 'u_halfW'),
      tileAW: gl.getUniformLocation(prog, 'u_tileAW'),
      tileBW: gl.getUniformLocation(prog, 'u_tileBW'),
      horizonFrac: gl.getUniformLocation(prog, 'u_horizonFrac'),
      sunAz: gl.getUniformLocation(prog, 'u_sunAz'),
      dayFactor: gl.getUniformLocation(prog, 'u_dayFactor'),
      goldenFactor: gl.getUniformLocation(prog, 'u_goldenFactor'),
      nightStrength: gl.getUniformLocation(prog, 'u_nightStrength'),
      moonFrac: gl.getUniformLocation(prog, 'u_moonFrac'),
      moonAlt: gl.getUniformLocation(prog, 'u_moonAlt'),
      moonAz: gl.getUniformLocation(prog, 'u_moonAz'),
      overcast: gl.getUniformLocation(prog, 'u_overcast'),
      horizonRgb: gl.getUniformLocation(prog, 'u_horizonRgb'),
      lightning: gl.getUniformLocation(prog, 'u_lightning'),
      lightningAz: gl.getUniformLocation(prog, 'u_lightningAz'),
      lanternFlicker: gl.getUniformLocation(prog, 'u_lanternFlicker'),
      animTime: gl.getUniformLocation(prog, 'u_animTime'),
      motionAmp: gl.getUniformLocation(prog, 'u_motionAmp'),
      windSpeed: gl.getUniformLocation(prog, 'u_windSpeed'),
    };
    return true;
  };

  const uploadDualTiles = (img: HTMLImageElement): boolean => {
    if (!gl || glLost || gl.isContextLost() || !program || typeof document === 'undefined') {
      return false;
    }
    const imgW = img.naturalWidth;
    const imgH = img.naturalHeight;
    if (imgW < 4 || imgH < 2) return false;

    if (uploadedImg === img && uploadedW === imgW && uploadedH === imgH && texA && texB) {
      return true;
    }

    const nextHalfW = Math.floor(imgW / 2);
    const nextRightW = imgW - nextHalfW;
    const nextTileAW = nextHalfW + 2;
    const nextTileBW = nextRightW + 2;

    const maxTexSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 0;
    if (
      maxTexSize > 0 &&
      (nextTileAW > maxTexSize || nextTileBW > maxTexSize || imgH > maxTexSize)
    ) {
      return false;
    }

    const tileCanvas = document.createElement('canvas');
    const tileCtx = tileCanvas.getContext('2d');
    if (!tileCtx) return false;

    // Tile A (0°..180°): [col(imgW - 1), cols(0..halfW - 1), col(halfW)]
    tileCanvas.width = nextTileAW;
    tileCanvas.height = imgH;
    tileCtx.clearRect(0, 0, nextTileAW, imgH);
    tileCtx.imageSmoothingEnabled = false;
    tileCtx.drawImage(img, imgW - 1, 0, 1, imgH, 0, 0, 1, imgH);
    tileCtx.drawImage(img, 0, 0, nextHalfW, imgH, 1, 0, nextHalfW, imgH);
    tileCtx.drawImage(img, nextHalfW, 0, 1, imgH, nextHalfW + 1, 0, 1, imgH);
    const nextTexA = createTileTexture(gl, tileCanvas);

    // Tile B (180°..360°): [col(halfW - 1), cols(halfW..imgW - 1), col(0)]
    tileCanvas.width = nextTileBW;
    tileCanvas.height = imgH;
    tileCtx.clearRect(0, 0, nextTileBW, imgH);
    tileCtx.imageSmoothingEnabled = false;
    tileCtx.drawImage(img, nextHalfW - 1, 0, 1, imgH, 0, 0, 1, imgH);
    tileCtx.drawImage(img, nextHalfW, 0, nextRightW, imgH, 1, 0, nextRightW, imgH);
    tileCtx.drawImage(img, 0, 0, 1, imgH, nextRightW + 1, 0, 1, imgH);
    const nextTexB = createTileTexture(gl, tileCanvas);

    // Release temporary 2D staging surface promptly
    tileCanvas.width = 0;
    tileCanvas.height = 0;

    if (!nextTexA || !nextTexB) {
      if (nextTexA) gl.deleteTexture(nextTexA);
      if (nextTexB) gl.deleteTexture(nextTexB);
      return false;
    }

    deleteTextures();
    texA = nextTexA;
    texB = nextTexB;
    uploadedImg = img;
    uploadedW = imgW;
    uploadedH = imgH;
    halfW = nextHalfW;
    tileAW = nextTileAW;
    tileBW = nextTileBW;
    return true;
  };

  if (!destroyed && typeof document !== 'undefined') {
    glCanvas = document.createElement('canvas');
    const context = glCanvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
    });

    if (context) {
      gl = context;
      if (!initGlPipeline()) {
        gl = null;
      }
    }

    if (gl) {
      glCanvas.addEventListener(
        'webglcontextlost',
        (event) => {
          event.preventDefault();
          glLost = true;
          deleteTextures();
        },
        { signal }
      );
      glCanvas.addEventListener(
        'webglcontextrestored',
        () => {
          if (destroyed) return;
          glLost = false;
          if (initGlPipeline() && currentImg && currentImg.naturalWidth > 0) {
            uploadDualTiles(currentImg);
          }
        },
        { signal }
      );
    } else {
      glCanvas.width = 0;
      glCanvas.height = 0;
      glCanvas = null;
    }
  }

  const renderWebGL2 = (
    targetCtx: CanvasRenderingContext2D,
    camera: SkyCameraMetrics,
    viewAz: number,
    lighting: SkyLighting,
    weather: ResolvedSkyWeather,
    horizonRgb: RGB,
    lightningPulse: number,
    lightningAz: number,
    lanternFlicker: number,
    animTime: number,
    prefersReducedMotion: boolean
  ): boolean => {
    if (!gl || !glCanvas || glLost || gl.isContextLost() || !program || !vao || !uniforms) {
      return false;
    }
    if (!currentImg || currentImg.naturalWidth <= 0) return false;
    if (!texA || !texB || uploadedImg !== currentImg) {
      if (!uploadDualTiles(currentImg)) return false;
    }
    if (!texA || !texB) return false;

    const backingW = Math.max(1, Math.round(camera.width * camera.dpr));
    const backingH = Math.max(1, Math.round(camera.height * camera.dpr));
    if (glCanvas.width !== backingW || glCanvas.height !== backingH) {
      glCanvas.width = backingW;
      glCanvas.height = backingH;
    }

    gl.viewport(0, 0, backingW, backingH);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.useProgram(program);
    gl.bindVertexArray(vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texA);
    gl.uniform1i(uniforms.texA, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texB);
    gl.uniform1i(uniforms.texB, 1);

    const nightStrength = smoothstep(3, -10.5, lighting.sunAlt);
    gl.uniform2f(uniforms.resolution, camera.width, camera.height);
    gl.uniform1f(uniforms.stripTopY, camera.stripTopY);
    gl.uniform1f(uniforms.stripDrawH, camera.stripDrawH);
    gl.uniform1f(uniforms.viewAz, wrap360(viewAz));
    gl.uniform1f(uniforms.fovDeg, camera.fovDeg);
    gl.uniform1f(uniforms.imgW, uploadedW);
    gl.uniform1f(uniforms.imgH, uploadedH);
    gl.uniform1f(uniforms.halfW, halfW);
    gl.uniform1f(uniforms.tileAW, tileAW);
    gl.uniform1f(uniforms.tileBW, tileBW);
    gl.uniform1f(uniforms.horizonFrac, PANO_HORIZON_FRAC);

    gl.uniform1f(uniforms.sunAz, lighting.sunAz);
    gl.uniform1f(uniforms.dayFactor, lighting.dayFactor);
    gl.uniform1f(uniforms.goldenFactor, lighting.goldenFactor);
    gl.uniform1f(uniforms.nightStrength, nightStrength);
    gl.uniform1f(uniforms.moonFrac, lighting.moonFrac);
    gl.uniform1f(uniforms.moonAlt, lighting.moonAlt);
    gl.uniform1f(uniforms.moonAz, lighting.moonAz);
    gl.uniform1f(uniforms.overcast, weather.overcastFactor);
    gl.uniform3f(
      uniforms.horizonRgb,
      horizonRgb[0] / 255,
      horizonRgb[1] / 255,
      horizonRgb[2] / 255
    );
    gl.uniform1f(uniforms.lightning, clamp01(lightningPulse));
    gl.uniform1f(uniforms.lightningAz, wrap360(lightningAz));
    gl.uniform1f(uniforms.lanternFlicker, lanternFlicker);
    gl.uniform1f(uniforms.animTime, animTime);
    gl.uniform1f(uniforms.motionAmp, prefersReducedMotion ? 0.0 : 1.0);
    gl.uniform1f(uniforms.windSpeed, weather.windSpeedMph);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);

    targetCtx.save();
    targetCtx.setTransform(1, 0, 0, 1, 0, 0);
    targetCtx.drawImage(glCanvas, 0, 0);
    targetCtx.restore();
    return true;
  };

  const renderFallback2D = (
    targetCtx: CanvasRenderingContext2D,
    camera: SkyCameraMetrics,
    viewAz: number,
    lighting: SkyLighting,
    weather: ResolvedSkyWeather,
    lightningPulse: number,
    lanternFlicker: number
  ): boolean => {
    if (!currentImg || currentImg.naturalWidth <= 0 || typeof document === 'undefined') {
      return false;
    }

    const img = currentImg;
    const imgW = img.naturalWidth || PANO_DEFAULT_W;
    const imgH = img.naturalHeight || PANO_DEFAULT_H;
    const { width, height, dpr, stripTopY, stripDrawH, fovDeg, horizonY } = camera;

    const pxPerDeg = imgW / 360;
    const srcTotalW = fovDeg * pxPerDeg;
    const startAz = wrap360(viewAz - fovDeg * 0.5);
    const srcXStart = (startAz / 360) * imgW;

    const drawSlices = (ctx: CanvasRenderingContext2D) => {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (srcXStart + srcTotalW <= imgW) {
        ctx.drawImage(img, srcXStart, 0, srcTotalW, imgH, 0, stripTopY, width, stripDrawH);
      } else {
        const slice1SrcW = imgW - srcXStart;
        const slice2SrcW = srcTotalW - slice1SrcW;
        const slice1DestW = (slice1SrcW / srcTotalW) * width;
        const slice2DestW = width - slice1DestW;

        ctx.drawImage(
          img,
          srcXStart,
          0,
          slice1SrcW,
          imgH,
          0,
          stripTopY,
          slice1DestW + 0.6,
          stripDrawH
        );
        ctx.drawImage(
          img,
          0,
          0,
          slice2SrcW,
          imgH,
          slice1DestW,
          stripTopY,
          slice2DestW,
          stripDrawH
        );
      }
    };

    if (!panoBuffer) {
      panoBuffer = document.createElement('canvas');
      panoBufferCtx = panoBuffer.getContext('2d');
    }

    if (!panoBuffer || !panoBufferCtx) {
      targetCtx.save();
      drawSlices(targetCtx);
      targetCtx.restore();
      return true;
    }

    const backingW = Math.max(1, Math.round(width * dpr));
    const backingH = Math.max(1, Math.round(height * dpr));
    if (panoBuffer.width !== backingW || panoBuffer.height !== backingH) {
      panoBuffer.width = backingW;
      panoBuffer.height = backingH;
    }

    panoBufferCtx.save();
    panoBufferCtx.setTransform(1, 0, 0, 1, 0, 0);
    panoBufferCtx.clearRect(0, 0, backingW, backingH);
    panoBufferCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    panoBufferCtx.globalCompositeOperation = 'source-over';
    panoBufferCtx.globalAlpha = 1;

    drawSlices(panoBufferCtx);

    panoBufferCtx.globalCompositeOperation = 'source-atop';

    const overcastAtten = 1 - 0.45 * weather.overcastFactor;

    // 1. Day sunlight crispness
    if (lighting.dayFactor * overcastAtten > 0.04) {
      const dayGrad = panoBufferCtx.createLinearGradient(0, 0, width, 0);
      for (const u of [0, 0.25, 0.5, 0.75, 1]) {
        const az = viewAz + (u - 0.5) * fovDeg;
        const sunward = 0.5 + 0.5 * Math.cos(((az - lighting.sunAz) * Math.PI) / 180);
        dayGrad.addColorStop(
          u,
          `rgba(255, 242, 206, ${(lighting.dayFactor * overcastAtten * (0.03 + 0.06 * sunward)).toFixed(3)})`
        );
      }
      panoBufferCtx.fillStyle = dayGrad;
      panoBufferCtx.fillRect(0, 0, width, height);
    }

    // 2. Golden Hour / Dawn directional amber-terracotta vs cool indigo dusk shadow
    if (lighting.goldenFactor * overcastAtten > 0.02) {
      const goldWeight = lighting.goldenFactor * overcastAtten;
      const goldGrad = panoBufferCtx.createLinearGradient(0, 0, width, 0);
      for (const u of [0, 0.25, 0.5, 0.75, 1]) {
        const az = viewAz + (u - 0.5) * fovDeg;
        const sunward = clamp01(0.5 + 0.5 * Math.cos(((az - lighting.sunAz) * Math.PI) / 180));
        const col = lerpRgb([34, 44, 92], [218, 102, 32], sunward);
        const alpha = goldWeight * lerp(0.14, 0.22, sunward);
        goldGrad.addColorStop(u, rgbStr(col, alpha));
      }
      panoBufferCtx.fillStyle = goldGrad;
      panoBufferCtx.fillRect(0, 0, width, height);

      const rimGrad = panoBufferCtx.createLinearGradient(0, horizonY - 12, 0, height);
      rimGrad.addColorStop(0, `rgba(242, 138, 68, ${(0.1 * goldWeight).toFixed(3)})`);
      rimGrad.addColorStop(0.32, `rgba(176, 86, 60, ${(0.04 * goldWeight).toFixed(3)})`);
      rimGrad.addColorStop(1, `rgba(18, 12, 22, ${(0.22 * goldWeight).toFixed(3)})`);
      panoBufferCtx.fillStyle = rimGrad;
      panoBufferCtx.fillRect(0, horizonY - 12, width, height - (horizonY - 12));
    }

    // 3. Twilight -> Bortle-3 Night
    const nightTintStrength = smoothstep(3, -10.5, lighting.sunAlt);
    if (nightTintStrength > 0.01) {
      const moonRelief =
        lighting.moonAlt > 2 ? 0.04 * lighting.moonFrac * lighting.nightFactor : 0;
      const topAlpha = clamp01(nightTintStrength * 0.72 - moonRelief);
      const midAlpha = clamp01(nightTintStrength * 0.78 - moonRelief * 0.6);
      const botAlpha = clamp01(nightTintStrength * 0.84 - moonRelief * 0.3);

      const nightGrad = panoBufferCtx.createLinearGradient(0, stripTopY, 0, height);
      nightGrad.addColorStop(0, `rgba(10, 17, 34, ${topAlpha.toFixed(3)})`);
      nightGrad.addColorStop(PANO_HORIZON_FRAC, `rgba(10, 17, 34, ${midAlpha.toFixed(3)})`);
      nightGrad.addColorStop(1, `rgba(8, 14, 28, ${botAlpha.toFixed(3)})`);
      panoBufferCtx.fillStyle = nightGrad;
      panoBufferCtx.fillRect(0, 0, width, height);
    }

    // 4. Lightning flash glaze
    if (lightningPulse > 0.01) {
      panoBufferCtx.fillStyle = `rgba(165, 205, 255, ${(clamp01(lightningPulse) * 0.28).toFixed(3)})`;
      panoBufferCtx.fillRect(0, 0, width, height);
    }

    // 5. South Meadow Oil Lantern reveal composited cleanly into panoBuffer
    if (nightTintStrength > 0.04) {
      const meadowDelta = wrap180(173.8 - viewAz);
      if (Math.abs(meadowDelta) <= fovDeg * 0.64) {
        if (!meadowRevealCanvas) {
          meadowRevealCanvas = document.createElement('canvas');
          meadowRevealCtx = meadowRevealCanvas.getContext('2d');
        }
        if (meadowRevealCanvas && meadowRevealCtx) {
          const centerX = width * (0.5 + meadowDelta / fovDeg);
          const centerY = stripTopY + 0.825 * stripDrawH;
          const rx = Math.max(62, (13.5 / fovDeg) * width);
          const ry = Math.max(36, 0.175 * stripDrawH);
          const boxX = Math.floor(centerX - rx);
          const boxY = Math.floor(centerY - ry);
          const boxW = Math.max(16, Math.ceil(rx * 2));
          const boxH = Math.max(16, Math.ceil(ry * 2));

          const backingBoxW = Math.max(16, Math.ceil(boxW * dpr));
          const backingBoxH = Math.max(16, Math.ceil(boxH * dpr));
          if (
            meadowRevealCanvas.width !== backingBoxW ||
            meadowRevealCanvas.height !== backingBoxH
          ) {
            meadowRevealCanvas.width = backingBoxW;
            meadowRevealCanvas.height = backingBoxH;
          }

          meadowRevealCtx.save();
          meadowRevealCtx.setTransform(1, 0, 0, 1, 0, 0);
          meadowRevealCtx.clearRect(0, 0, backingBoxW, backingBoxH);
          meadowRevealCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          meadowRevealCtx.globalCompositeOperation = 'source-over';
          meadowRevealCtx.globalAlpha = 1;
          meadowRevealCtx.translate(-boxX, -boxY);
          drawSlices(meadowRevealCtx);

          meadowRevealCtx.globalCompositeOperation = 'source-atop';
          meadowRevealCtx.fillStyle = `rgba(255, 186, 98, ${(0.28 * nightTintStrength).toFixed(3)})`;
          meadowRevealCtx.fillRect(boxX, boxY, boxW, boxH);

          meadowRevealCtx.globalCompositeOperation = 'destination-in';
          meadowRevealCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          meadowRevealCtx.translate(boxW * 0.5, boxH * 0.5);
          meadowRevealCtx.scale(1, ry / rx);
          const maskGrad = meadowRevealCtx.createRadialGradient(0, 0, rx * 0.14, 0, 0, rx);
          maskGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
          maskGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.62)');
          maskGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          meadowRevealCtx.fillStyle = maskGrad;
          meadowRevealCtx.beginPath();
          meadowRevealCtx.arc(0, 0, rx, 0, Math.PI * 2);
          meadowRevealCtx.fill();
          meadowRevealCtx.restore();

          panoBufferCtx.globalCompositeOperation = 'source-atop';
          panoBufferCtx.globalAlpha = clamp01(0.56 * nightTintStrength * lanternFlicker);
          panoBufferCtx.imageSmoothingEnabled = true;
          panoBufferCtx.imageSmoothingQuality = 'high';
          panoBufferCtx.drawImage(meadowRevealCanvas, boxX, boxY, boxW, boxH);
        }
      }
    }

    panoBufferCtx.restore();

    targetCtx.save();
    targetCtx.setTransform(1, 0, 0, 1, 0, 0);
    targetCtx.drawImage(panoBuffer, 0, 0);
    targetCtx.restore();
    return true;
  };

  const setImage = (img: HTMLImageElement): void => {
    if (destroyed) return;
    currentImg = img;
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      uploadDualTiles(img);
    }
  };

  const render = (
    targetCtx: CanvasRenderingContext2D,
    camera: SkyCameraMetrics,
    viewAz: number,
    lighting: SkyLighting,
    weather: ResolvedSkyWeather,
    horizonRgb: RGB,
    lightningPulse: number,
    lightningAz: number,
    animTime: number,
    prefersReducedMotion: boolean
  ): boolean => {
    if (destroyed || !currentImg || currentImg.naturalWidth <= 0 || currentImg.naturalHeight <= 0) {
      return false;
    }

    const lanternFlicker = prefersReducedMotion
      ? 1.0
      : clamp(
          1.0 +
            0.055 * Math.sin(animTime * 4.3) +
            0.03 * Math.sin(animTime * 11.7 + 1.2) +
            0.02 * Math.cos(animTime * 19.1),
          0.86,
          1.12
        );

    if (
      renderWebGL2(
        targetCtx,
        camera,
        viewAz,
        lighting,
        weather,
        horizonRgb,
        lightningPulse,
        lightningAz,
        lanternFlicker,
        animTime,
        prefersReducedMotion
      )
    ) {
      return true;
    }

    return renderFallback2D(
      targetCtx,
      camera,
      viewAz,
      lighting,
      weather,
      lightningPulse,
      lanternFlicker
    );
  };

  const destroy = (): void => {
    if (destroyed) return;
    destroyed = true;
    currentImg = null;

    cleanupGlResources();
    if (gl && !gl.isContextLost()) {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    gl = null;
    if (glCanvas) {
      glCanvas.width = 0;
      glCanvas.height = 0;
      glCanvas = null;
    }

    if (panoBuffer) {
      panoBuffer.width = 0;
      panoBuffer.height = 0;
      panoBuffer = null;
      panoBufferCtx = null;
    }
    if (meadowRevealCanvas) {
      meadowRevealCanvas.width = 0;
      meadowRevealCanvas.height = 0;
      meadowRevealCanvas = null;
      meadowRevealCtx = null;
    }
  };

  signal.addEventListener('abort', destroy, { once: true });

  return {
    setImage,
    render,
    destroy,
  };
}
