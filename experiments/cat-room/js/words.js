/**
 * What goes through Theo's head when his little brain (brain.js) is off, still
 * loading, or slower than the moment. Written by hand.
 */
import { pick } from './util.js';

const LINES = {
  hello: ['oh. it’s you.', 'you’re late.', 'finally. staff.'],
  pet: ['yes. there.', 'a little to the left.', 'you may continue.', 'I’m not purring. that’s the fridge.'],
  more: ['did I say stop?', 'excuse me. the hand.', 'we weren’t finished.'],
  trap: ['it was a trap.', 'mine now.', 'you knew what this was.'],
  mug: ['this? here? unsafe.', 'gravity check.', 'still works.', 'I’m helping.'],
  mugAgain: ['you put it back. bold.', 'again? again.', 'I can do this all day.'],
  mugAfter: ['it was like that.', 'wow. who did that.'],
  box: ['the box is mine.', 'finally, real estate.', 'if I fits.'],
  small: ['it’s roomy.', 'perfect fit. don’t look.', 'I am also box.'],
  huge: ['you can’t see me.', 'hello from box.', 'I live here now.'],
  ride: ['WHERE ARE WE GOING', 'I did not approve this.', 'faster.'],
  loaf: ['I am bread now.', 'proofing.', 'fully baked.'],
  zoom: ['GOTTA GO', 'IT’S TIME'], zoomed: ['worth it.', 'nobody saw that.', 'anyway.'],
  bird: ['ek. ek ek ek.', 'one day, dinner.', 'he knows what he did.'],
  town: ['quiet night. too quiet.', 'my town.', 'all squirrels accounted for.'],
  glass: ['is this thing on?', 'hey. hey. hey.', 'I can see your lunch.'],
  tail: ['who IS that?', 'he’s following me.'],
  sun: ['this is my sunbeam.', 'solar powered.'],
  caught: ['got it. I am incredible.', 'it is dead now.', 'and I would do it again.'],
  missed: ['I meant to do that.', 'warm-up.'],
  back: ['you saw nothing.', 'it was like this when I got here.', 'oh, you’re back. weird.'],
  lamp: ['hey. I was using that.', 'spooky.'],
  glow: ['he only moves when you blink.', 'we don’t talk about him.'],
  monstera: ['who put holes in this salad?', 'it came like that.', 'I’m a tiger now.'],
  dream: ['a very long fish.', 'stairs made of ham.', 'running. no floor.'],
  love: ['you’re all right.', 'don’t make it weird.'], ghost: ['don’t turn around.', 'he’s waving.'], wash: ['someone has to be clean here.'],
  work: ['still typing?', 'look up. blink. look at me. good.'],
  blep: ['mlem.', 'forgot what I was doing.'],
};

const last = {};
export function think(kind) {
  const list = LINES[kind]; if (!list) return '';
  let line = pick(list);
  if (list.length > 1) while (line === last[kind]) line = pick(list);
  last[kind] = line;
  return line;
}
