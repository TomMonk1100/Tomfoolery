import { expect, it } from 'vitest';
import { placeCup } from './studio';

it('keeps the same cup fully in frame in photos and loops', () => {
  expect(placeCup(.3,.6,.5)).toEqual({x:.3,y:.6,scale:.5});
  expect(placeCup(0,1,.5)).toEqual({x:.25,y:.75,scale:.5});
  expect(placeCup(1,0,2)).toEqual({x:.5,y:.5,scale:1});
  expect(placeCup(.5,.5,0).scale).toBe(.25);
});
