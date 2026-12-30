/**
 * What it is doing outside, right now, in Breckenridge: cloud, rain on the
 * glass, thunder, snow and fog. Tap a window to pretend otherwise. The report
 * comes from the same client as the Sky Window, and the room is fine without it.
 */
import * as T from './three.js';
import { BreckenridgeWeatherClient, formatWmoLabel } from '../sky/weather-client';
import { ROOM } from './room.js';
import { clamp, ease, lerp, rnd, smooth } from './util.js';

const NONE = { cloud: 0.2, rain: 0, snow: 0, fog: 0, storm: 0, wind: 0.3 }, KEYS = Object.keys(NONE);
/** Things to pretend, in the order a tap brings them. */
const PRETEND = [['Pretend it’s raining.', { cloud: 1, rain: 0.7, wind: 0.4 }], ['Pretend there’s a storm.', { cloud: 1, rain: 1, storm: 1, wind: 1 }], ['Pretend it’s snowing.', { cloud: 0.9, snow: 0.8, wind: 0.2 }], ['Pretend it’s foggy.', { cloud: 0.8, fog: 1, wind: 0.1 }]];
const PRETEND_LABELS = ['Rain', 'Storm', 'Snow', 'Fog'];
const PRETEND_WEATHER = PRETEND.map(([, o]) => ({ ...NONE, ...o }));

/** A weather code from the forecast, as something the window can show. */
export function outside(code, cover = 20, wind = 8) {
  const w = { ...NONE, cloud: cover / 100, wind: clamp(wind / 28) }, wet = (rain) => Object.assign(w, { rain, cloud: Math.max(w.cloud, 0.85) });
  if (code === 45 || code === 48) w.fog = 1;
  else if (code >= 51 && code <= 57) wet(0.35);
  else if (code >= 61 && code <= 67) wet({ 61: 0.5, 63: 0.75, 65: 1 }[code] ?? 0.6);
  else if (code >= 80 && code <= 82) wet({ 80: 0.5, 81: 0.75, 82: 1 }[code]);
  else if (code >= 95) { wet(0.9); w.storm = 1; }
  else if ((code >= 71 && code <= 77) || code === 85 || code === 86) Object.assign(w, { snow: code === 71 || code === 85 ? 0.45 : 0.85, cloud: Math.max(w.cloud, 0.85) });
  return w;
}

const HASH = 'float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }';

export function makeWeather(room, sound, { still }) {
  const u = { t: { value: 0 }, rain: { value: 0 }, snow: { value: 0 }, wind: { value: 0 }, fog: { value: 0 }, hi: { value: new T.Color() }, lo: { value: new T.Color() } }, { back: b, left: l } = room.windows, all = [];
  const sheet = (w, h, mat, x, y, z, side, order) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), mat); m.position.set(x, y, z); if (side) m.rotation.y = Math.PI / 2; m.renderOrder = order; m.visible = false; room.group.add(m); all.push(m); return m; };
  const paint = (fragmentShader) => new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: 'varying vec2 p; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); p = vec2(position.x, w.y); gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `varying vec2 p; uniform float t, rain, snow, wind, fog; uniform vec3 hi, lo; ${HASH} ${fragmentShader}` });
  // Falling, beyond the glass: three sheets of it, nearer ones bigger and quicker.
  const falling = paint(`void main(){ float a = 0.0;
    for (int i = 0; i < 3; i++) { float k = float(i), s = 1.0 + k * 0.7; vec2 q = p * s; q.x += q.y * wind * 0.22;
      if (rain > 0.01) { vec2 c = vec2(q.x * 11.0, q.y * 0.9 + t * (5.2 - k * 0.7) + 7.0 * h1(vec2(floor(q.x * 11.0), k))); vec2 id = floor(c), f = fract(c); float on = step(1.0 - rain * 0.72, h1(id + k * 17.0)); a += on * smoothstep(0.13, 0.0, abs(f.x - 0.3 - 0.4 * h1(id + 3.0))) * smoothstep(0.0, 0.5, f.y) * smoothstep(0.62, 0.5, f.y) * (0.34 - k * 0.07); }
      if (snow > 0.01) { vec2 c = vec2(q.x * 3.6 + sin(q.y * 1.4 + t * 0.5 + k) * 0.5 + t * wind * 0.5, q.y * 3.6 + t * (1.35 - k * 0.25)); vec2 id = floor(c), f = fract(c) - 0.5 - (vec2(h1(id + 1.0), h1(id + 2.0)) - 0.5) * 0.6; a += step(1.0 - snow * 0.75, h1(id + k * 9.0)) * smoothstep(0.13, 0.04, length(f)) * 0.8; }
    }
    vec3 c = mix(hi * 1.25, vec3(1.0) * max(hi.r, max(hi.g, hi.b)) * 1.3, step(0.01, snow)); float mist = fog * 0.74 + rain * 0.10 + snow * 0.12; a = clamp(a, 0.0, 0.9); gl_FragColor = vec4(mix(mix(lo, hi, 0.6), c, a / max(a + mist, 0.001)), clamp(a + mist * (1.0 - a), 0.0, 0.92)); }`);
  // On the glass: beads that sit there and shrink, and big ones that let go and run.
  const beads = paint(`
    vec3 bead(vec2 d, float r){ float l = length(d); return l > r ? vec3(0.0) : vec3(d / r, smoothstep(r, r * 0.72, l)); }
    void main(){ vec3 n = vec3(0.0); float trail = 0.0;
      { vec2 c = p * 15.0, id = floor(c), f = fract(c) - 0.5; float r = h1(id), life = fract(t * (0.02 + 0.05 * h1(id + 4.0)) + r); n = bead(f - (vec2(h1(id + 1.0), h1(id + 2.0)) - 0.5) * 0.55, 0.30 * h1(id + 3.0) * smoothstep(0.0, 0.04, life) * (1.0 - life) * step(1.0 - rain, r)); }
      for (int i = 0; i < 2; i++) { float k = float(i), s = 5.2 + k * 2.6; vec2 q = p * vec2(s, 1.15 + k * 0.5); float col = floor(q.x), v = 0.16 + 0.2 * h1(vec2(col, k + 9.0)); q.y += t * v + h1(vec2(col, k)) * 9.0; vec2 id = vec2(col, floor(q.y)), f = fract(q); float r = h1(id + k * 31.0); if (r > rain * 0.85) continue;
        // It sticks, then slips.
        float y = 0.2 + 0.18 * sin(6.2831 * (t * v * 0.9 + r)) , x = 0.5 + (r / 0.85 - 0.5) * 0.35 + 0.09 * sin(p.y * 21.0 + r * 40.0) * sin(p.y * 7.0); vec2 d = vec2((f.x - x) / s, (f.y - y) / (1.15 + k * 0.5)); d.y *= 0.8; vec3 b = bead(d, 0.030 - k * 0.008); if (b.z > n.z) n = b;
        trail = max(trail, smoothstep(0.012, 0.004, abs(d.x)) * step(y, f.y) * (1.0 - smoothstep(y, 0.95, f.y)) * 0.5); }
      // A drop is a lens: it shows the world the other way up.
      vec3 c = mix(hi * 1.5, lo * 0.34, smoothstep(-0.55, 0.75, n.y + n.x * 0.15)); c += hi * 1.6 * smoothstep(0.42, 0.2, length(n.xy - vec2(-0.35, 0.45))); float a = max(n.z * 0.82, trail * 0.42); gl_FragColor = vec4(n.z > 0.05 ? c : hi * 1.2, a); }`);
  const bx = (b.x0 + b.x1) / 2, by = (b.y0 + b.y1) / 2, lz = (l.z0 + l.z1) / 2, ly = (l.y0 + l.y1) / 2;
  sheet(6.4, 5, falling, bx, 2.5, ROOM.back - 0.95, false, 1); sheet(5, 5, falling, ROOM.left - 0.9, 2.5, lz, true, 1);
  const wet = [sheet(b.x1 - b.x0, b.y1 - b.y0, beads, bx, by, ROOM.back - 0.12, false, 2), sheet(l.z1 - l.z0, l.y1 - l.y0, beads, ROOM.left - 0.12, ly, lz, true, 2)];

  let real = null, report = null, pretend = -1, flash = 0, bolt = rnd(5, 10), rolls = [];
  const now = { ...NONE };
  const want = () => (pretend >= 0 ? PRETEND_WEATHER[pretend] : real ?? NONE);
  const me = {
    now, windows: wet, sheets: all, onThunder: null,
    get wet() { return now.rain > 0.25; }, get pretending() { return pretend >= 0; }, get moving() { const w = want(); return KEYS.some((k) => Math.abs(now[k] - w[k]) > 0.01); },
    get windStrength() { return clamp(now.wind, 0, 1); },
    /** Short label for the current weather, shown on photo metadata. */
    get label() { return pretend >= 0 ? PRETEND_LABELS[pretend] : report ? formatWmoLabel(report.weatherCode) : ''; },
    /** What it says when you ask. Null if nobody has told us. */
    get says() { return report ? `${formatWmoLabel(report.weatherCode)}, ${Math.round(report.temperatureF)}°F. That’s really now.` : 'Back to normal.'; },
    turn() { pretend = pretend + 1 >= PRETEND.length ? -1 : pretend + 1; bolt = rnd(2.5, 5); return pretend < 0 ? me.says : PRETEND[pretend][0]; },
    set(w) { real = w; pretend = -1; Object.assign(now, NONE, w); },
    start() { const c = new BreckenridgeWeatherClient(({ snapshot: s }) => { if (!s || Date.now() - s.observedAtMs > 3 * 3600000) return; report = s; const first = !real; real = outside(s.weatherCode, s.cloudCover, s.windSpeedMph); if (first && pretend < 0 && u.t.value < 4) Object.assign(now, real); }); c.start(); },
    /** Clouds in front of the sun: changes a moment of light (light.js) to suit. */
    dress(L) {
      const g = clamp(Math.max(smooth(0.45, 1, now.cloud), now.rain * 1.3, now.fog * 0.9)), grey = (c, k, tone = 0.86) => { const y = (c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15) * tone; return [lerp(c[0], y * 0.86, k), lerp(c[1], y * 0.96, k), lerp(c[2], y * 1.12, k)]; };
      L.si *= lerp(1, L.moon ? 0.45 : 0.2, g); L.beam *= 1 - g; for (const k of ['top', 'mid', 'low', 'cloud']) L[k] = grey(L[k], g * 0.85, lerp(0.86, 0.66, now.rain)); L.sky = grey(L.sky, g * 0.5, 1); L.gnd = grey(L.gnd, g * 0.3, 1); L.hi *= lerp(1, 0.94, g); if (now.storm > 0.35) { L.si *= lerp(1, 0.72, now.storm); L.hi *= lerp(1, 0.88, now.storm); } L.rim = grey(L.rim, g * 0.6, 0.8); L.lamp = Math.max(L.lamp, clamp(now.rain * 1.4) * 0.8, now.snow * 0.6); L.grey = g; return L;
    },
    update(dt, L) {
      const w = want(), k = ease(0.7, dt); for (const n of KEYS) { now[n] += (w[n] - now[n]) * k; if (w[n] === 0 && Math.abs(now[n]) < 0.004) now[n] = 0; }
      u.t.value = (u.t.value + dt * (still ? 0.25 : 1)) % 4000; u.rain.value = now.rain; u.snow.value = now.snow; u.wind.value = now.wind; u.fog.value = now.fog; u.hi.value.setRGB(...L.mid).lerp(tint.setRGB(...L.low), 0.4); u.lo.value.setRGB(...L.gnd).multiplyScalar(0.6);
      all.forEach((m, i) => { m.visible = i > 1 ? now.rain > 0.03 : now.rain > 0.03 || now.snow > 0.03 || now.fog > 0.03; });
      // Light first, then the sound of it, later the further off it was.
      if (now.storm > 0.6) { bolt -= dt; if (bolt < 0) { bolt = rnd(9, 26); const near = Math.random(); flash = still ? 0 : lerp(0.45, 1, near); rolls.push({ in: lerp(2.6, 0.5, near), near }); } }
      if (now.storm < 0.05) { rolls.length = 0; flash = 0; }
      if (rolls.length) {
        let expired = false;
        for (const r of rolls) { r.in -= dt; if (r.in <= 0) { expired = true; sound.play('thunder', lerp(0.45, 1, r.near)); me.onThunder?.(r.near); } }
        if (expired) rolls = rolls.filter((r) => r.in > 0);
      }
      flash = Math.max(0, flash - dt * 2.1); const f = flash * flash; room.flash(f); sound.rain(now.rain, now.wind * Math.max(now.rain, now.storm, now.snow * 0.7));
    },
  };
  const tint = new T.Color();
  return me;
}
