import { expect, it } from 'vitest';
import { createCup } from './milk';
import { playback, record } from './replay';

it('recreates the solver state including pitcher changes, etching and drawing', () => {
  const tape = record(createCup());
  const { cup } = tape;
  cup.setPitcher(0.85, 0.2);
  cup.press(0.5, 0.5);
  cup.pourTo(0.5, 0.48, 0.7);
  const pivot = tape.head()!;
  const early = cup.snapshot();
  cup.cutTo(0.5, 0.2, 0.5, 0.8, 0.15);
  cup.etchTo(0.35, 0.4, 0.52, 0.6);
  cup.nudgeTo(0.48, 0.52, 0.51, 0.55, 1);
  cup.inkTo(0.45, 0.5, 0.55, 0.5, 0.01, 0.01, 1);
  cup.settle(0.25);
  const film = playback(tape.head()!, createCup());
  expect(film.advance(0.7)).toBe(true);
  expect(film.current()).toBe(pivot);
  const same = (state: typeof early) => {
    const copy = film.target.snapshot();
    expect(copy.hand).toEqual(state.hand);
    for (const [i, a] of copy.fields.entries()) expect(a.every((v, k) => v === state.fields[i][k])).toBe(true);
    expect(copy.ink).toEqual(state.ink);
  };
  same(early);
  expect(film.advance(1)).toBe(false);
  same(cup.snapshot());
  tape.branch(pivot);
  cup.restore(early);
  cup.settle(0.1);
  expect(tape.head()?.prev).toBe(pivot);
  cup.reset();
  expect(tape.head()).toBeNull();
});

it('scrubs both ways across simultaneous strokes and branches precisely', () => {
  const tape = record(createCup());
  tape.cup.press(0.5,0.5);
  tape.cup.pourTo(0.5,0.5,0.22);
  const pivot = tape.head();
  const expected = tape.cup.snapshot();
  tape.cup.setPitcher(0.9,0.8);
  tape.cup.pourTo(0.5,0.6,0.18);
  const film = playback(tape.head()!, createCup());
  while (!film.seek(1)) {}
  while (!film.seek(0.5)) {}
  expect(film.current()).toBe(pivot);
  const actual = film.target.snapshot();
  expect(actual.fields.every((a,i) => a.every((v,k) => v === expected.fields[i][k]))).toBe(true);
  expect(film.seek(0)).toBe(true);
  expect(film.current()).toBeNull();
  expect(film.advance(1)).toBe(false);
  expect(film.current()).toBe(tape.head());
});

it('records and replays cup swirls identically', () => {
  const tape = record(createCup());
  const { cup } = tape;
  cup.press(0.5, 0.4);
  cup.pourTo(0.5, 0.4, 0.4);
  cup.swirl(1);
  cup.settle(0.3);
  cup.swirl(-1);
  cup.settle(0.4);

  const expected = cup.snapshot();
  const film = playback(tape.head()!, createCup());
  expect(film.advance(10)).toBe(false);
  const actual = film.target.snapshot();
  expect(actual.hand).toEqual(expected.hand);
  for (const [i, field] of actual.fields.entries()) {
    expect(field.every((v, k) => v === expected.fields[i][k])).toBe(true);
  }
});
