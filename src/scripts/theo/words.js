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
  loaf: ['I am bread now.', 'proofing.', 'fully baked.'],
  zoom: ['GOTTA GO', 'IT’S TIME'], zoomed: ['worth it.', 'nobody saw that.', 'anyway.'],
  bird: ['ek. ek ek ek.', 'one day, dinner.', 'he knows what he did.'],
  town: ['quiet night. too quiet.', 'my town.', 'all squirrels accounted for.'],
  glass: ['is this thing on?', 'hey. hey. hey.', 'I can see your lunch.'],
  tail: ['who IS that?', 'he’s following me.'],
  sun: ['this is my sunbeam.', 'solar powered.'],
  caught: ['got it. I am incredible.', 'it is dead now.', 'and I would do it again.'],
  missed: ['I meant to do that.', 'warm-up.'],
  days: ['it has been days. I counted.', 'I told everyone you moved.', 'you missed so many naps.', 'oh. you do still live here.'],
  again: ['you came back. good.', 'I saved your seat. then I sat in it.', 'where were we.'],
  yarn: ['stop running from me.', 'it’s fast. I’m faster.', 'round one.'], yarnwon: ['the yarn has been dealt with.', 'it won’t bother you again.', 'I win at yarn.'],
  gift: ['I got you this.', 'for you. I killed it.', 'here. you look sad.'], treat: ['crunchy. again.', 'I was starving. for minutes.', 'my rate just went up.'], full: ['no more. I am a circle.', 'leave me here.'],
  sill: ['this one has to go.', 'you’re too close to the edge, little man.', 'I don’t like how he looks at me.'], sillafter: ['he jumped.', 'gravity did that.', 'he’s fine. he’s vinyl.'],
  figure: ['what is it. can I eat it.', 'show me. closer.', 'I could knock that over for you.'], unbox: ['is it me? it should be me.', 'keep the box. I need the box.', 'another small person.'], gold: ['finally. an accurate one.'],
  music: ['this is my song.', 'I know the drummer.', 'nice and slow. like me.'], scratch: ['the chair started it.', 'I’m improving it.'], biscuits: ['making biscuits.', 'one more batch.'], sneeze: ['excuse you.', 'that was the plant.'],
  eat: ['crunch. as advertised.', 'my compliments to the box.', 'I’ll finish it. no need to look.'], nofood: ['I can see dish.', 'I have never been fed. ever.', 'somebody ate it. I won’t say who.'], dinner: ['finally. room service.', 'to the top, please.', 'you’re my favorite. today.'],
  tired: ['five more minutes. for an hour.', 'I’ve been awake since lunch.', 'who made the floor so far down.', 'I’m not tired. you’re tired.'], spent: ['no. sleep now. string later.', 'the string wins. good night.', 'can’t. too tired to be amazing.'], high: ['I’ll be up here. until further notice.', 'nobody can get me on the chair.'],
  drink: ['a very good year.', 'hydrated. unstoppable.', 'cold. wet. perfect.', 'I could live in this bowl.'], empty: ['I can see the bottom.', 'the lake is gone.', 'this is a dry bowl. in this house.'], refill: ['fresh. you may stay.', 'finally, the good stuff.', 'my compliments to the tap.'],
  rain: ['I bet on the left one.', 'the window is leaking. on the outside.', 'good. nobody has to go anywhere.', 'who is crying up there.'], snow: ['the sky is shedding.', 'too much feather. no bird.'], thunder: ['I wasn’t scared. you were scared.', 'who moved the sky.', 'tell it to use its inside voice.'],
  vacuum: ['the floor beast is awake.', 'he eats what I drop.', 'this town isn’t big enough.'], rideon: ['I have a chauffeur now.', 'slower. I’m waving.', 'take me to the fish.', 'onward, Crumb.'], moth: ['small. stupid. perfect.', 'he loves that lamp.', 'come down here and say that.'],
  boop: ['that’s my nose.', 'boop yourself.', 'you may do that once.', 'system restarting.'], five: ['good work, team.', 'that’ll be one fish.', 'down low. too slow.'], ride: ['WHERE ARE WE GOING', 'I did not approve this.', 'faster.'],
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
