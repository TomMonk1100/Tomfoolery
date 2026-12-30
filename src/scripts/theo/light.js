/**
 * The real sun over Breckenridge, Texas, turned into the light in the room.
 * Low-precision astronomy (Meeus), the same sums the site's Sky Window uses.
 */
import { RAD, clamp, lerp, smooth } from './util.js';

const LAT = 32.7557, LON = -98.9023;
/** Compass bearing the big window looks towards. South-west: winter afternoons pour in. */
const FACING = 220;

export function sun(date) {
  const d = date.valueOf() / 86400000 - 0.5 + 2440588 - 2451545;
  const M = RAD * (357.5291 + 0.98560028 * d);
  const L = M + RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M)) + RAD * 102.9372 + Math.PI;
  const ob = 23.4397 * RAD;
  const dec = Math.asin(Math.sin(ob) * Math.sin(L)), ra = Math.atan2(Math.sin(L) * Math.cos(ob), Math.cos(L));
  const H = RAD * (280.16 + 360.9856235 * d) + RAD * LON - ra, phi = RAD * LAT;
  return {
    alt: Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H)) / RAD,
    az: (Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)) + Math.PI) / RAD,
  };
}

/** How much of the moon is lit, 0 to 1, and whether it is growing. */
export function moonPhase(date) {
  const p = ((((date.valueOf() / 86400000 - 10962.76) % 29.530588) + 29.530588) % 29.530588) / 29.530588;
  return p;
}

const wall = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
let townTimeSec = NaN, townTimeCache = null;
/** What the clocks say in Breckenridge. */
export function townTime(date) {
  const sec = Math.floor(date.getTime() / 1000);
  if (sec === townTimeSec && townTimeCache) return townTimeCache;
  const o = {};
  for (const p of wall.formatToParts(date)) o[p.type] = Number(p.value);
  townTimeSec = sec;
  townTimeCache = o;
  return o;
}
/** The moment today when Breckenridge clocks read `hour`. */
export function townHour(now, hour) {
  const t = townTime(now);
  return new Date(now.valueOf() + (hour - t.hour - t.minute / 60) * 3600000);
}

const hex = (h) => [(h >> 16) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255].map((v) => Math.pow(v, 2.2));
/** One row per height of the sun. Colours are linear by the time anyone sees them. */
const KEYS = [
  { a: -9, sun: 0x9db8ff, si: 1.5, sky: 0x4a5596, gnd: 0x45355a, hi: 1.12, top: 0x0b1230, mid: 0x1b2654, low: 0x3f4580, cloud: 0x39457c, rim: 0xaec6ff, lamp: 1, beam: 0.10 },
  { a: -3, sun: 0xb8a4e8, si: 0.9, sky: 0x6a66a6, gnd: 0x563f5e, hi: 1.5, top: 0x27326b, mid: 0x7a62a3, low: 0xf09a86, cloud: 0xb878a0, rim: 0xe2bef0, lamp: 0.85, beam: 0.05 },
  { a: 2, sun: 0xff9a55, si: 4.6, sky: 0x8d78a8, gnd: 0x7e4d5a, hi: 1.8, top: 0x5c72b4, mid: 0xe08f9c, low: 0xffc47c, cloud: 0xffa48a, rim: 0xffb070, lamp: 0.45, beam: 0.34 },
  { a: 10, sun: 0xffb96c, si: 5.6, sky: 0x93a0c4, gnd: 0x92625e, hi: 1.95, top: 0x5f8fd0, mid: 0xb3b6d0, low: 0xffdca4, cloud: 0xffe0b8, rim: 0xffca88, lamp: 0.12, beam: 0.32 },
  { a: 24, sun: 0xffdb9c, si: 5.6, sky: 0xa2bbd8, gnd: 0x927060, hi: 2.1, top: 0x4a93dc, mid: 0x8cc3ee, low: 0xe4eee0, cloud: 0xfffaf0, rim: 0xffe4b4, lamp: 0, beam: 0.24 },
  { a: 55, sun: 0xfff0cf, si: 5.4, sky: 0xaccce8, gnd: 0x9a8068, hi: 2.4, top: 0x3a8ae0, mid: 0x7cc0f2, low: 0xd8f0f4, cloud: 0xffffff, rim: 0xfff0d0, lamp: 0, beam: 0.18 },
];
for (const k of KEYS) for (const n of ['sun', 'sky', 'gnd', 'top', 'mid', 'low', 'cloud', 'rim']) k[n] = hex(k[n]);

/** Everything the room needs to know about the light at one moment. */
export function lightAt(date) {
  const s = sun(date);
  const a = clamp(s.alt, KEYS[0].a, KEYS[KEYS.length - 1].a - 0.001);
  let i = 0;
  while (i < KEYS.length - 2 && a >= KEYS[i + 1].a) i++;
  const p = KEYS[i], q = KEYS[i + 1], t = clamp((a - p.a) / (q.a - p.a));
  const out = { alt: s.alt, az: s.az, night: 1 - smooth(-7, 2, s.alt), day: smooth(-1, 8, s.alt) };
  for (const n in p) out[n] = Array.isArray(p[n]) ? p[n].map((v, j) => lerp(v, q[n][j], t)) : lerp(p[n], q[n], t);
  // Mornings are pinker and cooler than evenings.
  if (s.az < 180 && s.alt > -8 && s.alt < 16) { out.sun = [out.sun[0], out.sun[1] * 1.08, out.sun[2] * 1.4]; out.low = [out.low[0], out.low[1] * 0.94, out.low[2] * 1.25]; }
  // Under the horizon the moon takes over, coming in the big window.
  const isMoon = s.alt < -2.5;
  const alt = (isMoon ? 34 : Math.max(s.alt, 3.5)) * RAD, d = (isMoon ? -24 : s.az - FACING) * RAD;
  out.dir = [Math.sin(d) * Math.cos(alt), Math.sin(alt), -Math.cos(d) * Math.cos(alt)];
  // The hand-over happens while neither is bright.
  out.si *= isMoon ? smooth(-2.5, -6, s.alt) : smooth(-2.5, 1.5, s.alt);
  out.moon = isMoon;
  // Where the disc is in the sky, as seen through the glass.
  const da = (isMoon ? 7 : clamp(s.alt, -4, 90)) * RAD, dd = (isMoon ? 5 : s.az - FACING) * RAD;
  out.disc = [Math.sin(dd) * Math.cos(da), Math.sin(da), -Math.cos(dd) * Math.cos(da)];
  return out;
}
