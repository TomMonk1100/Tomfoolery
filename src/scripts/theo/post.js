/** The last coat: a glow around bright things, storybook colour, and a little paper grain. */
import * as T from './three.js';

const quad = 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export function makePost(gl, { samples = 4 } = {}) {
  const scene = new T.Scene(), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), tri = new T.Mesh(new T.PlaneGeometry(2, 2)); tri.frustumCulled = false; scene.add(tri);
  const rt = (o = {}) => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false, ...o });
  const main = rt({ samples, depthBuffer: true }), a = rt(), b = rt(), c = rt(), d = rt();
  const shader = (uniforms, fragmentShader) => new T.ShaderMaterial({ uniforms, vertexShader: quad, fragmentShader, depthTest: false, depthWrite: false });
  const bright = shader({ t: { value: null }, px: { value: new T.Vector2() } }, `varying vec2 vU; uniform sampler2D t; uniform vec2 px; void main(){ vec3 s = vec3(0.0); for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i % 2) - 0.5, float(i / 2) - 0.5) * 2.0; s += min(texture2D(t, vU + o * px).rgb, vec3(6.0)); } s *= 0.25; float l = max(s.r, max(s.g, s.b)); gl_FragColor = vec4(s * smoothstep(0.78, 1.7, l), 1.0); }`);
  const blur = shader({ t: { value: null }, dir: { value: new T.Vector2() } }, `varying vec2 vU; uniform sampler2D t; uniform vec2 dir; void main(){ vec3 s = texture2D(t, vU).rgb * 0.227; s += (texture2D(t, vU + dir * 1.385).rgb + texture2D(t, vU - dir * 1.385).rgb) * 0.316; s += (texture2D(t, vU + dir * 3.23).rgb + texture2D(t, vU - dir * 3.23).rgb) * 0.0703; gl_FragColor = vec4(s, 1.0); }`);
  const last = shader({ t: { value: main.texture }, g1: { value: a.texture }, g2: { value: d.texture }, asp: { value: 1 }, night: { value: 0 }, fade: { value: 1 } }, `
    varying vec2 vU; uniform sampler2D t, g1, g2; uniform float asp, night, fade;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec3 c = texture2D(t, vU).rgb + texture2D(g1, vU).rgb * 0.36 + texture2D(g2, vU).rgb * 0.46;
      vec2 q = (vU - 0.5) * vec2(min(asp, 1.5), 1.0); c *= 1.0 - smoothstep(0.32, 0.98, length(q)) * mix(0.34, 0.5, night);
      // Colours stay as painted until they are nearly white, then ease off.
      vec3 k = max(c - 0.62, 0.0); c = min(c, vec3(0.62)) + 0.38 * (1.0 - exp(-k / 0.38));
      float l = dot(c, vec3(0.3, 0.55, 0.15)); c = mix(vec3(l), c, 1.1);
      c = pow(max(c, 0.0), vec3(1.0 / 2.2));
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.16); c += vec3(0.016, 0.006, 0.026) * (1.0 - l);
      c += (h(floor(gl_FragCoord.xy * 0.75)) - 0.5) * 0.02;
      gl_FragColor = vec4(c * fade, 1.0);
    }`);
  const pass = (m, to) => { tri.material = m; gl.setRenderTarget(to); gl.render(scene, cam); };
  return {
    last,
    size(w, h, force = false) { if (!force && main.width === w && main.height === h) return; main.setSize(w, h); const q = Math.max(2, w >> 2), r = Math.max(2, h >> 2); a.setSize(q, r); b.setSize(q, r); c.setSize(q >> 1, r >> 1); d.setSize(q >> 1, r >> 1); bright.uniforms.px.value.set(1 / w, 1 / h); last.uniforms.asp.value = w / h; },
    reset(w = main.width, h = main.height) { this.size(w, h, true); },
    render(world, view) {
      gl.setRenderTarget(main); gl.render(world, view);
      bright.uniforms.t.value = main.texture; pass(bright, a);
      const go = (from, to, x, y) => { blur.uniforms.t.value = from.texture; blur.uniforms.dir.value.set(x / from.width, y / from.height); pass(blur, to); };
      go(a, b, 1.4, 0); go(b, a, 0, 1.4); go(a, c, 1.8, 0); go(c, d, 0, 1.8);
      pass(last, null);
    },
    dispose() { for (const x of [main, a, b, c, d, bright, blur, last, tri.geometry]) x.dispose(); },
  };
}
