import { expect, it } from 'vitest';
import { placeCup } from './studio';

it('keeps the same cup fully in frame in photos and loops', () => {
  expect(placeCup(.3,.6,.5)).toEqual({x:.3,y:.6,scale:.5});
  expect(placeCup(0,1,.5)).toEqual({x:.25,y:.75,scale:.5});
  expect(placeCup(1,0,2)).toEqual({x:.5,y:.5,scale:1});
  expect(placeCup(.5,.5,0).scale).toBe(.25);
});

it('falls back to finite centered defaults when coordinates or scale are NaN or Infinity', () => {
  expect(placeCup(NaN, NaN, NaN)).toEqual({ x: 0.5, y: 0.5, scale: 0.5 });
  expect(placeCup(Infinity, -Infinity, NaN)).toEqual({ x: 0.5, y: 0.5, scale: 0.5 });
  expect(placeCup(0.3, NaN, Infinity)).toEqual({ x: 0.3, y: 0.5, scale: 0.5 });
  expect(placeCup(0.3, NaN, 2)).toEqual({ x: 0.5, y: 0.5, scale: 1 });
});
