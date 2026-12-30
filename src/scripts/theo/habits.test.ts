import { describe, expect, it, vi } from 'vitest';
import { makeHabits } from './habits.js';

vi.mock('./three.js', () => ({ Vector3: class { constructor(public x = 0, public y = 0, public z = 0) {} set() { return this; } } }));

describe('listening to a record', () => {
  it('stops nodding when the music does', () => {
    const cat = { pos: { x: 0, y: 0, z: 0 }, yaw: 0, lean: { x: 0, set() {} }, limbs: {}, face: {}, set() {} };
    const env = { music: { on: true, side: 0, beat: 0.5, tempo: 80 }, weather: {}, still: false };
    const none = function* () { /* already there */ };
    const { vibe } = makeHabits({ cat, env, go: none, face: none, facing: () => 0, talk() {}, attend() {}, cam: { position: { x: 0, z: 6 } }, dt: () => 0.1 } as any).acts;
    const act = vibe.f();
    for (let i = 0; i < 10; i++) act.next();
    expect(cat.limbs).not.toEqual({});
    env.music.on = false;
    act.next();
    expect(cat.limbs).toEqual({});
    act.next();
    expect(act.next().done).toBe(true);
  });
});
