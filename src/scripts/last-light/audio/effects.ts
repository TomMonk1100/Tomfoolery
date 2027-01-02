// What the flight sounds like. Everything is synthesised; nothing is made before a real gesture calls unlock().
import type { Flight, SimEvent } from '../sim/types';
import { createVoices, type Sound } from './voices';

const PENTA = [0, 2, 4, 7, 9];
/** The n-th note of a pentatonic scale above `base`. */
export const penta = (base: number, n: number) => base * 2 ** (Math.floor(n / 5) + PENTA[n % 5] / 12);

/** How near the Dark has to be before it hums, in world units. */
const DARK_EARSHOT = 400;

export function createEffects(o: { volume(): number }) {
  const v = createVoices();
  type Loop = ReturnType<typeof v.loop>;
  let thrust: Loop | null = null, drone: Loop | null = null;
  let pulse = 0, sparks = 0, lastSpark = -9;
  const last: Record<string, number> = {};

  /** At most one of `key` every `gap` seconds: the guns and the hits never stop. */
  function every(key: string, gap: number) {
    if (v.now - (last[key] ?? -9) < gap) return false;
    last[key] = v.now;
    return true;
  }
  const play = (...list: Sound[]) => { for (const s of list) v.play(s); };
  const notes = (rank: Sound['rank'], hz: number[], vol: number, dur: number, gap: number, wave: OscillatorType = 'triangle') =>
    hz.forEach((from, i) => v.play({ rank, from, vol, dur, wave, delay: i * gap, attack: 0.008 }));
  const crunch = (rank: Sound['rank'], vol: number) => play(
    { rank, vol, dur: 0.28, from: 900, to: 90, filter: 'lowpass' },
    { rank, vol: vol * 0.8, dur: 0.22, from: 130, to: 45, wave: 'square' });

  function gun(id: string) {
    const bend = 0.92 + Math.random() * 0.16;
    if (id === 'train') {
      play({ rank: 3, vol: 0.14, dur: 0.9, from: 240, to: 900, q: 1, attack: 0.2 }, { rank: 3, vol: 0.05, dur: 0.7, from: 466, wave: 'triangle' }, { rank: 3, vol: 0.05, dur: 0.7, from: 587, wave: 'triangle' });
    } else if (id === 'sun') {
      if (every('sun', 0.1)) play({ rank: 1, vol: 0.2, dur: 0.16, from: 150 * bend, to: 48, wave: 'triangle' }, { rank: 0, vol: 0.07, dur: 0.05, from: 700, filter: 'lowpass' });
    } else if (id === 'swallow') {
      if (every('swallow', 0.12)) play({ rank: 1, vol: 0.11, dur: 0.35, from: 400, to: 90 * bend, q: 1.4, attack: 0.06 });
    } else if (every('gun', 1 / 12)) {
      play({ rank: 0, vol: 0.045, dur: 0.05, from: 620 * bend, to: 190, wave: 'triangle' });
    }
  }

  function on(e: SimEvent, f: Flight) {
    if (!v.ready) return;
    v.volume(o.volume());
    switch (e.type) {
      case 'gun': gun(e.id); break;
      case 'zap': if (every('zap', 0.08)) play({ rank: 1, vol: 0.06, dur: 0.14, from: 1700, to: 500, q: 3 }, { rank: 0, vol: 0.035, dur: 0.12, from: 240, to: 90, wave: 'sawtooth' }); break;
      case 'foe-hit': if (every('hit', 0.06)) play({ rank: 0, vol: 0.025, dur: 0.035, from: 1500, q: 2 }); break;
      case 'foe-dead': {
        const hz = penta(330, Math.max(0, Math.min(10, (e.chain || 1) - 1)));
        play(
          { rank: 2, vol: 0.14, dur: 0.14, from: 1200, to: 150, filter: 'lowpass' },
          { rank: 2, vol: 0.1, dur: 0.22, from: hz, wave: 'triangle' },
          { rank: 2, vol: 0.035, dur: 0.16, from: hz * 2, wave: 'sine', delay: 0.02 });
        if (e.dash) play({ rank: 3, vol: 0.13, dur: 0.18, from: 3600, to: 900, q: 2.5 }, { rank: 3, vol: 0.05, dur: 0.16, from: hz * 2, to: hz, wave: 'sawtooth' });
        break;
      }
      case 'ability':
        if (e.id === 'burst' || e.id === 'sunrise' || e.id === 'horizon') { play({ rank: 4, vol: 0.22, dur: 0.5, from: 1800, to: 200, q: 0.7, attack: 0.01 }); crunch(3, 0.16); }
        else if (e.id === 'cavalry') notes(4, [392, 494, 587, 784], 0.07, 0.3, 0.07);
        else if (e.id === 'stop') notes(4, [494, 370, 247], 0.1, 0.4, 0.1, 'sine');
        else play({ rank: 3, vol: 0.14, dur: 0.3, from: 500, to: 2400, q: 1.2, attack: 0.08 });
        break;
      case 'bump': if (every('bump', 0.15)) crunch(3, 0.1); break;
      case 'spark': {
        sparks = v.now - lastSpark < 0.5 ? sparks + 1 : 0;
        lastSpark = v.now;
        if (every('spark', 0.035)) play({ rank: 1, vol: 0.05, dur: 0.18, from: penta(880, Math.min(8, sparks)), wave: 'sine' });
        break;
      }
      case 'near-miss': if (every('near', 0.2)) play({ rank: 1, vol: 0.1, dur: 0.2, from: 2200, to: 400, q: 2, attack: 0.05 }); break;
      case 'pack': if (every('pack', 0.6)) notes(2, [196, 147], 0.08, 0.28, 0.2); break;
      case 'boil':
        if (e.on) {
          play({ rank: 4, vol: 0.12, dur: 0.9, from: 500, to: 2300, q: 6, attack: 0.5 }, { rank: 4, vol: 0.05, dur: 0.8, from: 440, to: 1046, wave: 'sine', attack: 0.4 });
          for (const from of [262, 330, 392, 523]) play({ rank: 4, vol: 0.055, dur: 1.1, from, wave: 'triangle', delay: 0.35, attack: 0.05 });
        } else play({ rank: 3, vol: 0.08, dur: 0.6, from: 1600, to: 250, q: 3 }, { rank: 3, vol: 0.05, dur: 0.5, from: 392, to: 196, wave: 'triangle' });
        break;
      case 'bite': case 'hurt': if (every('hurt', 0.15)) crunch(4, 0.22); break;
      case 'shield': if (every('shield', 0.2)) notes(3, [330, 494], 0.06, 0.35, 0.1, 'sine'); break;
      case 'light': notes(4, [392, 523, 784], 0.09, 0.4, 0.09, 'sine'); break;
      case 'star': for (const [i, from] of [1046, 1318, 1568, 2093].entries()) play({ rank: 3, vol: 0.06, dur: 0.35, from, wave: 'sine', delay: i * 0.05 }); break;
      case 'gift': notes(4, [523, 659], 0.07, 0.3, 0.1); break;
      case 'burst': if (every('burst', 0.1)) play({ rank: 2, vol: 0.14, dur: 0.3, from: 700, to: 80, filter: 'lowpass' }); break;
      case 'boss':
        if (e.what === 'start') notes(4, [98, 92, 98, 73], 0.14, 0.7, 0.28, 'sawtooth');
        else if (e.what === 'stagger') notes(4, [587, 740, 880], 0.09, 0.4, 0.08);
        else if (e.what === 'strike') for (const from of [131, 262, 393]) play({ rank: 4, vol: 0.13, dur: 1.6, from, wave: 'sine', attack: 0.01 });
        else if (e.what === 'dead') { crunch(4, 0.3); notes(4, [262, 330, 392, 523, 659, 784], 0.1, 0.8, 0.12); }
        break;
      case 'crash': crunch(4, 0.3); play({ rank: 4, vol: 0.18, dur: 0.7, from: 500, to: 60, filter: 'lowpass' }); break;
      // A swell that ends sharply, which reads as time running backwards.
      case 'rewind': play({ rank: 4, vol: 0.14, dur: 0.85, from: 250, to: 2600, q: 2, attack: 0.76 }, { rank: 4, vol: 0.05, dur: 0.85, from: 110, to: 660, wave: 'sine', attack: 0.76 }); break;
      case 'pip-lost': notes(4, e.left === 1 ? [740, 494, 740, 494, 740, 494] : [247, 185], e.left === 1 ? 0.07 : 0.1, 0.25, 0.12); break;
      case 'land':
        if (e.grade === 'S') for (const from of [262, 330, 392]) play({ rank: 3, vol: 0.09, dur: 0.9, from, wave: 'triangle', attack: 0.04 });
        else if (e.grade === 'A') notes(3, [294, 392], 0.08, 0.3, 0.07);
        else play({ rank: 3, vol: 0.18, dur: 0.12, from: 180, to: 70, wave: 'square' }, { rank: 2, vol: 0.08, dur: 0.07, from: 900, filter: 'lowpass' });
        break;
      case 'board': notes(3, [523, 784], 0.09, 0.22, 0.13, 'sine'); break;
      case 'gate-open': notes(3, [392, 523, 659], 0.08, 0.45, 0.11); break;
      case 'won': notes(4, [392, 523, 659, 784], 0.1, 0.6, 0.13); break;
      case 'lost': notes(4, [262, 208, 156, 104], 0.11, 0.6, 0.22); break;
      case 'dark-near': for (const from of [55, 58, 82]) play({ rank: 3, vol: 0.09, dur: 2.2, from, wave: 'sawtooth', attack: 1 }); break;
      case 'scrap': if (every('scrap', 0.08)) play({ rank: 0, vol: 0.035, dur: 0.1, from: 1320, wave: 'sine' }); break;
      case 'lantern': notes(2, [440, 659], 0.07, 0.25, 0.08, 'sine'); break;
      case 'foe-fire': {
        const foe = f.foes.find((q) => q.id === e.foe);
        if (foe?.kind === 'needle' && every('aim', 0.2)) play({ rank: 2, vol: 0.04, dur: 0.6, from: 700, to: 1400, wave: 'sine', attack: 0.4 });
        break;
      }
      case 'say': break;
      default: e satisfies never;
    }
  }

  function quiet() {
    thrust?.level(0);
    drone?.level(0);
  }

  return {
    unlock() {
      if (!v.unlock() || thrust) return;
      thrust = v.loop(null, [0], 500);
      drone = v.loop('sawtooth', [55, 55.6], 210);
      v.volume(o.volume());
    },
    on,
    /** A card taken, a star lit. */
    chime() { if (v.ready) { v.volume(o.volume()); notes(4, [523, 659, 988], 0.07, 0.4, 0.06, 'sine'); } },
    update(f: Flight | null, dt: number) {
      if (!v.ready) return;
      v.volume(o.volume());
      if (!f || f.state === 'won' || f.state === 'lost' || f.rewind > 0) { quiet(); return; }
      const hot = f.boil > 0;
      thrust?.level(f.ship.thrusting && f.state === 'flying' ? (hot ? 0.17 : 0.11) : 0, hot ? 1100 : 500);
      // darkX is 0 until the Dark sets out, and it is silent until then.
      const gap = f.ship.x - f.darkX, near = f.darkX > 0 ? Math.max(0, Math.min(1, 1 - gap / DARK_EARSHOT)) : 0;
      drone?.level(near * near * 0.16);
      if (!hot) pulse = 0;
      else if ((pulse -= dt) <= 0) {
        pulse = 0.42;
        play({ rank: 2, vol: 0.06, dur: 0.16, from: 131, to: 98, wave: 'sine' });
      }
    },
    quiet,
    dispose() {
      thrust = drone = null;
      v.dispose();
    },
    /** One-shot voices sounding now (for the tests). */
    get voices() { return v.count; },
  };
}
export type Effects = ReturnType<typeof createEffects>;
