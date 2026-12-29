import { it, expect } from 'vitest';
import { liftSetting, streamMotion } from './pour-motion';

it('bends a high stream more and keeps motion independent of refresh rate', () => {
  const pass = (hz: number,h: number) => {
    const move = streamMotion();
    for (let i=0; i<hz; i++) move([i/hz,.5],1000*i/hz,h);
    return move([1,.5],1000,h);
  };
  expect(pass(60,1).x).toBeGreaterThan(pass(60,0).x);
  expect(pass(120,1).x).toBeCloseTo(pass(30,1).x,6);
});
it('rests between pours and under reduced motion', () => {
  const move = streamMotion();
  move([.3,.5],0,.2);
  expect(move([.38,.5],16,.2).roll).toBeGreaterThan(0);
  expect(move([.4,.5],32,.2,true).roll).toBe(0);
  expect(move([.5,.5],1000,.2).x).toBe(0);
});
it('keeps the live lift on the slider stops', () => {
  expect([-5,3,51,88,104].map(liftSetting)).toEqual([0,5,50,90,100]);
});
