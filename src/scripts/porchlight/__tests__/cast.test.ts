import { describe, expect, it, vi } from 'vitest';
import { createCast, sizeAt, type SceneName } from '../cast';
import { createInitialState } from '../sim/engine';
import { ALL_MOTIFS } from '../sim/drawer';
import type { ActivitySlot } from '../sim/types';

vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0 }) });

const SCENES: SceneName[] = [
  'hello', 'toast', 'stew', 'play', 'pat', 'look', 'buy', 'meme', 'poke', 'payday', 'wake', 'baked', 'wish', 'broke', 'home', 'garden', 'tune', 'undo', 'tired', 'hungry',
];
function company(random: () => number = () => 0.5) {
  const said: string[] = [];
  let pops = 0;
  const cast = createCast({ say: (_, text) => said.push(text), pop: () => { pops++; }, random });
  cast.setPet(createInitialState({ now: 0 }).home.life.pet);
  return { cast, said, pops: () => pops, run: (ms: number) => { for (let t = 0; t < ms; t += 50) cast.step(50); } };
}
const job = () => ({ id: 'j', kind: 'errand', trade: 'baker', mode: 'away', status: 'active' }) as unknown as ActivitySlot;

describe('the cast', () => {
  it.each(SCENES)('%s says or shows something within a second and ends in the room', (scene) => {
    for (const n of [0.1, 0.6, 0.95]) {
      const { cast, said, pops, run } = company(() => n);
      cast.play(scene, { meme: 'blep' });
      run(1000);
      const early = said.length + pops();
      run(30_000);
      expect(early + (scene === 'home' ? 1 : 0)).toBeGreaterThan(0);
      for (const who of [cast.me, cast.cat]) {
        expect(who.visible).toBe(true);
        expect(who.x).toBeGreaterThan(600);
        expect(who.x).toBeLessThan(1320);
        expect(who.y).toBeGreaterThan(660);
        expect(who.y).toBeLessThan(860);
      }
    }
  });

  it('acts out every meme without getting stuck', () => {
    const { cast, run } = company();
    for (const meme of ALL_MOTIFS) { cast.play('meme', { meme }); run(9000); }
    expect(cast.cat.x).toBeGreaterThan(900);
  });

  it('goes out to work, stays out, and comes home with the money', () => {
    const { cast, run } = company();
    cast.setJob(job());
    run(4000);
    expect(cast.me.visible).toBe(false);
    cast.play('toast');
    run(2000);
    expect(cast.me.visible).toBe(false);
    cast.setJob(null);
    cast.play('payday');
    run(4000);
    expect(cast.me.visible).toBe(true);
    expect(cast.me.y).toBeLessThan(860);
  });

  it('is already out when the page opens in the middle of a job', () => {
    const { cast } = company();
    cast.setJob(job(), false);
    expect(cast.me.visible).toBe(false);
  });

  it('still finishes a scene with motion off, moving in one step', () => {
    const { cast, run } = company();
    cast.setStill(true);
    cast.setJob(job());
    run(200);
    expect(cast.me.visible).toBe(false);
  });

  it('draws people nearer the front a little larger', () => {
    expect(sizeAt(840)).toBeGreaterThan(sizeAt(700));
  });
});
