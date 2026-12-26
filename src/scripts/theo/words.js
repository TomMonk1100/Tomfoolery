/**
 * Lines written for Theo by hand. They are mixed in with the ones his own brain
 * thought up (brain.js), and stand in for them until those have loaded.
 */
import { pick } from './util.js';

export const LINES = {
  hello: ['oh. it’s you.', 'you’re late.', 'finally. staff.'],
  pet: ['yes. there.', 'a little to the left.', 'you may continue.', 'I’m not purring. that’s the fridge.'],
  more: ['did I say stop?', 'excuse me. the hand.', 'we weren’t finished.'],
  trap: ['it was a trap.', 'mine now.', 'you knew what this was.'],
  mug: ['this? here? unsafe.', 'gravity check.', 'still works.', 'I’m helping.'],
  mugAgain: ['you put it back. bold.', 'again? again.', 'I can do this all day.'],
  mugAfter: ['it was like that.', 'wow. who did that.', 'we don’t need to tell anyone.', 'the table did it.'],
  box: ['the box is mine.', 'finally, real estate.', 'if I fits.'],
  small: ['it’s roomy.', 'perfect fit. don’t look.', 'I am also box.'],
  huge: ['you can’t see me.', 'hello from box.', 'I live here now.'],
  loaf: ['I am bread now.', 'proofing.', 'fully baked.'],
  zoom: ['GOTTA GO', 'IT’S TIME', 'MOVE', 'THEY’RE BEHIND ME'], zoomed: ['worth it.', 'nobody saw that.', 'anyway.'],
  bird: ['ek. ek ek ek.', 'one day, dinner.', 'he knows what he did.'],
  town: ['quiet night. too quiet.', 'my town.', 'all squirrels accounted for.'],
  glass: ['is this thing on?', 'hey. hey. hey.', 'I can see your lunch.'],
  tail: ['who IS that?', 'he’s following me.', 'I almost had him.', 'he knows all my moves.'],
  sun: ['this is my sunbeam.', 'solar powered.', 'do not stand in my light.', 'charging.'],
  caught: ['got it. I am incredible.', 'it is dead now.', 'and I would do it again.'],
  missed: ['I meant to do that.', 'warm-up.', 'the string cheated.', 'that one was for practice.'],
  days: ['it has been days. I counted.', 'I told everyone you moved.', 'you missed so many naps.', 'oh. you do still live here.'],
  again: ['you came back. good.', 'I saved your seat. then I sat in it.', 'where were we.'],
  yarn: ['stop running from me.', 'it’s fast. I’m faster.', 'round one.'], yarnwon: ['the yarn has been dealt with.', 'it won’t bother you again.', 'I win at yarn.'],
  gift: ['I got you this.', 'for you. I killed it.', 'here. you look sad.'], treat: ['crunchy. again.', 'I was starving. for minutes.', 'my rate just went up.'], full: ['no more. I am a circle.', 'leave me here.', 'I regret one of those.', 'roll me to the rug.'],
  sill: ['this one has to go.', 'you’re too close to the edge, little man.', 'I don’t like how he looks at me.'], sillafter: ['he jumped.', 'gravity did that.', 'he’s fine. he’s vinyl.'],
  figure: ['what is it. can I eat it.', 'show me. closer.', 'I could knock that over for you.'], unbox: ['is it me? it should be me.', 'keep the box. I need the box.', 'another small person.'], gold: ['finally. an accurate one.', 'somebody made me a statue. about time.', 'he’s heavier than the others. so am I.', 'put him in front.'],
  music: ['this is my song.', 'I know the drummer.', 'nice and slow. like me.'], scratch: ['the chair started it.', 'I’m improving it.', 'it’s called texture.', 'you weren’t using this side.'], biscuits: ['making biscuits.', 'one more batch.', 'they’re for everyone. they’re for me.', 'the secret is claws.'], sneeze: ['excuse you.', 'that was the plant.', 'I felt that in my tail.', 'nobody look at me.'],
  eat: ['crunch. as advertised.', 'my compliments to the box.', 'I’ll finish it. no need to look.'], nofood: ['I can see dish.', 'I have never been fed. ever.', 'somebody ate it. I won’t say who.'], dinner: ['finally. room service.', 'to the top, please.', 'you’re my favorite. today.'],
  tired: ['five more minutes. for an hour.', 'I’ve been awake since lunch.', 'who made the floor so far down.', 'I’m not tired. you’re tired.'], spent: ['no. sleep now. string later.', 'the string wins. good night.', 'can’t. too tired to be amazing.'], high: ['I’ll be up here. until further notice.', 'nobody can get me on the chair.', 'I can see everyone’s mistakes from here.', 'the floor can apologize first.'],
  drink: ['a very good year.', 'hydrated. unstoppable.', 'cold. wet. perfect.', 'I could live in this bowl.'], empty: ['I can see the bottom.', 'the lake is gone.', 'this is a dry bowl. in this house.'], refill: ['fresh. you may stay.', 'finally, the good stuff.', 'my compliments to the tap.'],
  rain: ['I bet on the left one.', 'the window is leaking. on the outside.', 'good. nobody has to go anywhere.', 'who is crying up there.'], snow: ['the sky is shedding.', 'too much feather. no bird.', 'somebody should wipe their paws.', 'it’s very quiet. I don’t trust it.'], thunder: ['I wasn’t scared. you were scared.', 'who moved the sky.', 'tell it to use its inside voice.'],
  vacuum: ['the floor beast is awake.', 'he eats what I drop.', 'this town isn’t big enough.'], rideon: ['I have a chauffeur now.', 'slower. I’m waving.', 'take me to the fish.', 'onward, Crumb.'], moth: ['small. stupid. perfect.', 'he loves that lamp.', 'come down here and say that.'],
  boop: ['that’s my nose.', 'boop yourself.', 'you may do that once.', 'system restarting.'], five: ['good work, team.', 'that’ll be one fish.', 'down low. too slow.'], ride: ['WHERE ARE WE GOING', 'I did not approve this.', 'faster.'],
  back: ['you saw nothing.', 'it was like this when I got here.', 'oh, you’re back. weird.'],
  lamp: ['hey. I was using that.', 'spooky.', 'fine. I’m the dark now.', 'you can only see my eyes. good.'],
  glow: ['he only moves when you blink.', 'we don’t talk about him.', 'he never sleeps. I respect that.', 'he waved first.'],
  monstera: ['who put holes in this salad?', 'it came like that.', 'I’m a tiger now.'],
  dream: ['a very long fish.', 'stairs made of ham.', 'running. no floor.'],
  love: ['you’re all right.', 'don’t make it weird.', 'slow blink. you do it now.', 'you can stay.'], ghost: ['don’t turn around.', 'he’s waving.', 'oh. there are two of them now.', 'it’s fine. he lives here too.'], wash: ['someone has to be clean here.', 'this paw first. always this paw.', 'do you mind.', 'black doesn’t show dirt. I still know.'],
  work: ['still typing?', 'look up. blink. look at me. good.', 'that can wait. I can’t.', 'you’ve been staring at that box for an hour. I do that too.'],
  blep: ['mlem.', 'forgot what I was doing.', 'it lives out here now.', 'what. what are you looking at.'],
  focus: ['you set a timer. I set a nap.', 'twenty-five minutes of pretending to work. I do that all day.', 'don’t mind me. I’ll just sit on the mouse.', 'oh, a clock for sitting still. my specialty.'],
  breaktime: ['time’s up. my turn.', 'the little bell rang. that means treats.', 'you worked so hard. now pet me.', 'break time. I have been on break since breakfast.', 'you done?'],
  impostor: ['who is that. and why is he in my room.', 'one black cat is plenty.', 'he’s smaller than me. I still don’t like him.', 'you brought another one? bold.'],
  mini: ['yes. that’s my good side.', 'finally, someone got the ears right.', 'tiny, handsome, and doesn’t shed. suspicious.', 'put him somewhere high. he deserves it.'],
  snoopy: ['a dog. in my house. on purpose.', 'he’s very flat for a dog.', 'he’s sleeping on a roof. I respect the form, not the species.', 'keep him on the shelf.'],
  tidy: ['I put that on the floor on purpose.', 'you put it back. bold.', 'we’ll see how long it stays up there.', 'that’s fine. I have all afternoon.'],
  orangeCat: ['complicated.'],
  wasntWaiting: ['wasn’t waiting.'],
};

const last = {};
export function think(kind) {
  const list = LINES[kind]; if (!list) return '';
  let line = pick(list);
  if (list.length > 1) while (line === last[kind]) line = pick(list);
  last[kind] = line;
  return line;
}
