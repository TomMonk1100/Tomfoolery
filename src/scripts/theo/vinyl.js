/**
 * What the figures are made of. The models (assets/theo/figures) say which part
 * is hair, leather or metal. This gives each its shine, paints the faces the way
 * a factory prints them, and lights them with a small photo studio.
 */
import * as T from './three.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FACES, paintFace } from './faces.js';
import { canvas } from './paint.js';
import { seeded } from './util.js';

/** Softboxes, a warm floor and a window: what a shiny thing needs around it to look shiny. */
export function studio(gl) {
  const s = new T.Scene(), temp = [];
  const box = (c, k, w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); temp.push(m); };
  const dome = new T.Mesh(new T.SphereGeometry(20, 32, 20), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 p; void main(){ vec3 c = mix(vec3(0.42, 0.27, 0.20), vec3(0.34, 0.36, 0.44), smoothstep(-0.5, 0.5, p.y)); gl_FragColor = vec4(c + vec3(0.25, 0.2, 0.16) * smoothstep(0.35, 1.0, p.y), 1.0); }' }));
  s.add(dome); temp.push(dome);
  box(0xfff1dc, 9, 5, 7, -8, 6, 7); box(0xdfeaff, 5, 3, 9, 10, 3, 3); box(0xffffff, 6, 7, 2.5, 0, 11, 1); box(0xffc890, 4, 4, 6, 7, 2, -9); box(0xffffff, 3, 1.2, 8, -10, 2, -5);
  const g = new T.PMREMGenerator(gl), rt = g.fromScene(s, 0.02); g.dispose();
  for (const m of temp) { m.geometry.dispose(); m.material.dispose(); }
  return rt;
}

const tile = (w, h, draw) => { const [c, x] = canvas(w, h); draw(x, w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; };
const band = (x, w, h, c, a, at, k, across) => { x.fillStyle = c; x.globalAlpha = a; if (across) x.fillRect(0, at * h, w, k * h); else x.fillRect(at * w, 0, k * w, h); x.globalAlpha = 1; };
const CLOTH = {
  plaid: () => { const t = tile(256, 256, (x, w, h) => { x.fillStyle = '#c4302f'; x.fillRect(0, 0, w, h); for (const o of [0, 1]) { band(x, w, h, '#1c1522', 0.62, 0.08, 0.3, o); band(x, w, h, '#1c1522', 0.5, 0.5, 0.06, o); band(x, w, h, '#ffd98a', 0.85, 0.7, 0.028, o); band(x, w, h, '#ffffff', 0.55, 0.86, 0.018, o); } x.globalAlpha = 0.1; x.strokeStyle = '#000'; for (let i = -h; i < w; i += 4) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + h, h); x.stroke(); } }); t.repeat.set(14, 2.2); return t; },
  net: () => { const t = tile(128, 128, (x, w, h) => { x.fillStyle = '#f3c3a8'; x.fillRect(0, 0, w, h); x.strokeStyle = '#1b1620'; x.lineWidth = 9; for (const d of [-1, 0, 1]) for (const s of [1, -1]) { x.beginPath(); x.moveTo(d * w, s > 0 ? 0 : h); x.lineTo((d + 1) * w, s > 0 ? h : 0); x.stroke(); } }); t.repeat.set(9, 13); return t; },
  stripe: () => { const t = tile(8, 64, (x, w, h) => { x.fillStyle = '#f7efe0'; x.fillRect(0, 0, w, h); x.fillStyle = '#4c3a86'; x.fillRect(0, 0, w, h / 2); }); t.repeat.set(1, 14); return t; },
  sock: () => { const t = tile(8, 64, (x, w, h) => { x.fillStyle = '#faf0de'; x.fillRect(0, 0, w, h); x.fillStyle = '#e8553f'; x.fillRect(0, 0, w, h / 2); }); t.repeat.set(1, 14); return t; },
  quilt: () => tile(512, 512, (x, w) => { const n = 8, s = w / n, c = ['#2f8f8a', '#f0b04a', '#e8705a', '#f7ecd6', '#6a5aa8']; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const k = (i * 2 + j * 3) % 5; x.fillStyle = c[k]; x.fillRect(i * s, j * s, s + 1, s + 1); x.fillStyle = k === 3 ? 'rgba(232,112,90,.75)' : 'rgba(255,246,226,.6)'; if ((i + j) % 2) for (let a = 0; a < 9; a++) { x.beginPath(); x.arc((i + 0.2 + (a % 3) * 0.3) * s, (j + 0.2 + Math.floor(a / 3) * 0.3) * s, 3.2, 0, 7); x.fill(); } x.strokeStyle = 'rgba(255,250,235,.85)'; x.lineWidth = 1.6; x.setLineDash([5, 4]); x.strokeRect((i + 0.07) * s, (j + 0.07) * s, s * 0.86, s * 0.86); } }),
  denim: () => { const t = tile(128, 128, (x, w, h) => { x.fillStyle = '#3f6394'; x.fillRect(0, 0, w, h); const r = seeded(7); for (let i = 0; i < 2600; i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,.10)' : 'rgba(10,16,40,.13)'; x.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1, 3 + r() * 6); } }); t.repeat.set(6, 4); return t; },
  check: () => { const t = tile(64, 64, (x, w, h) => { x.fillStyle = '#f7efe0'; x.fillRect(0, 0, w, h); x.fillStyle = '#1d1922'; x.fillRect(0, 0, w / 2, h / 2); x.fillRect(w / 2, h / 2, w / 2, h / 2); }); t.repeat.set(18, 8); return t; },
};
/** roughness, clearcoat, metalness, and how much light seems to pass through. */
const STUFF = {
  skin: { roughness: 0.62, clearcoat: 0.05, clearcoatRoughness: 0.6, soft: 0.42 }, face: { roughness: 0.6, clearcoat: 0.05, clearcoatRoughness: 0.6, soft: 0.42 }, hair: { roughness: 0.56, clearcoat: 0.12, clearcoatRoughness: 0.5, soft: 0.28 },
  vinyl: { roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.3, soft: 0.2 }, gloss: { roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04 }, ceramic: { roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.12 }, leather: { roughness: 0.38, clearcoat: 0.45, clearcoatRoughness: 0.3 },
  cloth: { roughness: 0.82 }, satin: { roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.4 }, rubber: { roughness: 0.62 }, metal: { roughness: 0.24, metalness: 1 }, gold: { roughness: 0.2, metalness: 1, clearcoat: 0.4 }, glow: { roughness: 0.55, clearcoat: 0.1, clearcoatRoughness: 0.5, soft: 0.8 }, wood: { roughness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.25 }, toy: { roughness: 0.45, soft: 0.2 },
  ...Object.fromEntries(Object.keys(CLOTH).map((k) => [k, { roughness: 0.8, cloth: k }])),
};

export function makeVinyl(gl) {
  let rt = studio(gl), env = rt.texture;
  const made = {}, listeners = new Set(), glow = { value: 0 }, dim = { value: 1 }, loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  /** Painted corners stay dark, soft plastic glows a little at the edges, and the glowing kind glows for real. */
  function stuff(name, face) {
    const key = face ? `face-${face}` : name; if (made[key]) return made[key];
    const { soft = 0, cloth, ...o } = STUFF[name] ?? STUFF.vinyl, m = made[key] = new T.MeshPhysicalMaterial({ vertexColors: true, envMap: env, envMapIntensity: 0.6, ...o });
    if (cloth) m.map = CLOTH[cloth]();
    if (face && FACES[face]) { const t = new T.CanvasTexture(paintFace(FACES[face])); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; m.userData.face = { value: t }; const { shut, wink } = FACES[face]; m.userData.wet = { value: new T.Vector2(shut || wink === -1 ? 0 : 1, shut || wink === 1 ? 0 : 1) }; }
    m.onBeforeCompile = (s) => {
      s.uniforms.uGlow = glow; s.uniforms.uDim = dim; if (m.userData.face) { s.uniforms.uFace = m.userData.face; s.uniforms.uWet = m.userData.wet; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vF;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvF = uv;'); }
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uGlow, uDim; ${m.userData.face ? 'uniform sampler2D uFace; uniform vec2 uWet; varying vec2 vF;' : ''}`)
        .replace('#include <color_fragment>', `float nook = vColor.a; diffuseColor.rgb *= vColor.rgb; ${m.userData.face ? 'diffuseColor.rgb *= texture2D(uFace, vF).rgb; vec2 ey = (vec2(abs(vF.x - 0.5), vF.y) - vec2(0.18, 0.517)) / vec2(0.084, 0.109); float wet = (1.0 - smoothstep(0.75, 1.0, length(ey))) * (vF.x < 0.5 ? uWet.x : uWet.y);' : ''}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${m.userData.face ? 'roughnessFactor = mix(roughnessFactor, 0.28, wet);' : ''}`)
        .replace('#include <aomap_fragment>', `
          reflectedLight.indirectDiffuse *= nook * uDim; reflectedLight.directDiffuse *= mix(0.45, 1.0, nook); reflectedLight.indirectSpecular *= smoothstep(0.1, 0.8, nook) * uDim; reflectedLight.directSpecular *= smoothstep(0.0, 0.7, nook);
          #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect *= smoothstep(0.1, 0.8, nook) * uDim;
          #endif`)
        .replace('#include <opaque_fragment>', `
          float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.2);
          outgoingLight += diffuseColor.rgb * ${soft.toFixed(2)} * (0.10 + 0.30 * edge) * mix(vec3(1.0, 0.55, 0.42), vec3(1.0), nook) * uDim;
          ${name === 'glow' ? 'vec3 lit = mix(vec3(0.05, 0.42, 0.20), vec3(0.42, 1.0, 0.56), nook * nook) * (0.72 + 0.35 * edge); outgoingLight = mix(outgoingLight, outgoingLight * 0.35 + lit * mix(vec3(1.0), diffuseColor.rgb, 0.45), uGlow * 0.9);' : ''}
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => `vinyl-${name}-${!!m.userData.face}`; return m;
  }
  return {
    get env() { return env; }, glow, dim, stuff,
    onEnv(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    reset() {
      rt.dispose();
      rt = studio(gl);
      env = rt.texture;
      for (const m of Object.values(made)) { m.envMap = env; m.needsUpdate = true; }
      for (const fn of listeners) fn(env);
      return env;
    },
    /** 'lo' for the shelf and 'hi' for your hand. */
    async load(id, level) {
      const { scene } = await loader.loadAsync(`/theo/figures/${id}-${level}.glb`), g = new T.Group(), meshes = []; scene.updateMatrixWorld(true);
      scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
      for (const o of meshes) { const name = o.material.name; o.material = stuff(name, name === 'face' ? id : null); o.castShadow = false; o.receiveShadow = level === 'lo'; g.add(o); } return g;
    },
    /** Dimmer after dark, so nothing on the shelf looks lit by a studio that is not there. */
    light(L, k) { glow.value = L.night; dim.value = k; },
  };
}
