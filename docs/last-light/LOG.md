# Last Light: the log

Newest at the bottom. Three to six lines per package: what was built, what
changed from the plan and why, what the next agent must know.

## W0. The hidden page and folders
- `/game/next` is up, marked `noindex` and out of the sitemap.
- `sim/types.ts` grew past Appendix A: crates and lanterns (`Thing`), what a run
  hands to a flight (`FlightGear`, `FlightResult`), the rewind track and the Dark's clock.
  The code is now the truth for types, not the appendix.
- `sim/run-types.ts` is new: the shape of a run and the exact functions `run.ts` exports,
  so that the run (W5) and the screens (W6) could be built at the same time.

## W1 and W2. Flying, ship stats, breaking
- `step()` follows section 4. `systems.ts` lists what runs after moving: flame, abilities, behaviors, foes, the Dark.
- The lean in Appendix C had the wrong sign. An engine left of center now leans the ship right.
- The bot lands 96% of random ships in act 1, and in every act with a full tank. On real fuel
  it is about 76% over all acts, because most random ships carry no tank.

## W3. Flame, Flicker, the Dark
- The first numbers for the Dark never caught anyone. `k` went from 2.4, 1.9, 1.6 to 1.9, 1.4, 1.15, and
  hunts, salvages and beacons get extra seconds of par. Gate 1 should judge this first.
- The bot can light lanterns. It hunts badly after act 1.

## W4. The eight Hush
- Until W11, a boss stop is a triple-size hunt, so that an act can be finished.
- Changed in review: a Snuffer never fires at a landed ship, and a Leech never jumps at one.
- Doubts to settle at Gate 1: mines are easily burned from far off, and a Choir alone is dull.

## W5 and W6. The run and the screens
- `run.ts` is pure and every screen goes through it. A finished run stays in the save so that the next one gets its Echo.
- People and bosses already light stars, and stars already unlock parts. The porch that shows it is W14.
- Saved volumes, quality and shake do nothing yet.

## W13, in part
- Every part behavior, pair and gift works, and signals were done with W5. Goose and Cheese pay once per pad.
- The Pad Winch went from 8 to 30 u/s² and slows near the middle. At 8 nobody would have felt it.
- Left to do: tuning in W15. The Pocket Black Hole looks too strong, the Rivet Gun weak.

## Checked and not checked, before Gate 1
- A blind bot cleared act 1 in 32 of 60 runs on pilot, with no run getting stuck.
- Chromium only, phone sizes emulated. No real phone, Safari, Firefox or gamepad. There is no sound.

## Gate 1, first try: no
- Tom: did not want another go, never felt clever, was bored most of the time, and could not kill anything
  without losing control. The pressure of the Dark was good.
- Cause: the flame was the main weapon, so aiming meant thrusting the wrong way. And long hops held nothing.

## The fight, rebuilt for a second try
- Guns, dash strike, packs, sparks, chains, overdrive, reward doors, sound and hit effects. See section 2a of the plan.
- Hops went from 640 to 500, par from 16 to 13 s a hop. Engines burn about half again as much, since sparks refuel.
- Hush health now grows by act and layer. The bot tests fly with no Hush about: they prove a route can be flown.
- Bot, 24 flights a stop, act 1 on pilot: first kill at about 2 s, 16 to 60 kills a flight, longest quiet stretch
  about 5 s, nearly every flight won. The bot never panics, so how hard it is for a person is unknown.
- Nobody has listened to the sound. Chromium only, phone size emulated.

## Gate 1, second try: more fun, would play again, not bored
- Tom: guns are great and did 90% of the killing. Control still hard but ok, the ship felt heavy. Lighting
  lanterns with the flame was not possible at their skill, and anything needing aimed thrust will be bad.
  Asked for smoother flying options and skills to activate.
- Flying styles, proximity lanterns and crates, the skill button, and three new skills. Long Flicker became a dash part.
- The Dark waits 10 s at a beacon. It used to start at once.
- Checked with a clumsy pilot (looks 5 times a second, acts 0.2 s late, 8% wrong presses): smooth wins about
  all of act 1, half of its boss, and two thirds of act 3. What made it hopeless at first was floating: a stray
  tap of thrust sent the ship up for seconds. Letting go now stops a climb. Keep that.

## Gate 1, third try: a good direction, the loop isn't right yet
- Tom: smooth flying felt good, if easy. Didn't get the bars at the top or the skill buttons. Building the ship
  was a pain after a few stops. Won in two laps and the ending was flat. What is the meta game? Too many upgrades felt like the old game's.
- So: no shipyard, no fuel, no parts that break. 47 new cards that bolt themselves on. One bar, and two buttons
  that show their key and their wait. Three bosses with rules of their own. A last quiet landing. Twelve hours to dawn, and a sky to light.
- Found on the way: a skill pressed during a dash was lost. It now waits a moment and goes off.
- The clumsy pilot, 40 runs each, with no stars lit: wins 27 at midnight. With every star lit: 28 in the
  sixth hour, 13 in the ninth, 5 in the last. In the last hour it never won without stars. About 70 starlight a run. It can't say whether a person has fun.
- Checked in Chromium with whole runs at desktop, upright and sideways phone sizes. Not checked: a real phone, Safari, Firefox, a gamepad, how it sounds.

## Gate 1, fourth try: yes, go to 3D
- Tom: really fun. Liked the progression, picking cards, the three bosses and the star lighting at the end. Too easy:
  a skill cleared the screen every 10 s or so. Cards still hard to understand. An invisible ceiling over the last boss.
  And the story must be Theo's, with Tom not in it.

## W7 to W10. The 3D version
- `view/three/`: three worlds, four ships with every card bolted on, all the Hush and bosses, twelve new crew, and Theo,
  who sits in the window in flight and on the roof on the start screen. Effects draw through `pen.js`, so there is one set of them.
- 40 to 91 draw calls and 74,000 to 104,000 triangles. Geometry counts stay level over seven flights.
- New story: crew, radio, signals, hours and endings. Old saves keep their people under new names (`nowCalled`).
- Skills wait 14 to 24 s, and their own kills no longer shorten that. New foe, the Spitter, lobs fans of shots from far off.
  Hush are tougher later on. The clumsy pilot now wins about 18 of 40 at midnight; it was 31 before the fights got harder.
- Cards say when they work, what they do in numbers, and what the next level adds. Boss fights have open sky above.
- Checked: whole runs at desktop, upright and sideways phone sizes in Chromium, on a software renderer.
  Not checked: a real phone, frame rate on a real graphics chip, Safari, Firefox, a gamepad, how it sounds.

## Black and flickering in Safari on a MacBook, January 1, 2027
- Tom could not play the first 3D version: about 80% black, flickering. Most likely cause: broken numbers in the shaders
  spread by the bloom (see the traps in section 12). Planting a few in Chromium blacked out the whole screen; with the fix it does not.
- Settings has a Picture choice: full 3D, light 3D without bloom, or flat. Not yet seen on Tom's MacBook.

## First 3D play, January 2, 2027: fun, but rough
- Tom: the flicker is gone. Background too busy. Why is the ship a kettle? It should be a spaceship. Letting go lands the ship by
  itself, too easy, and it turns on a dime. Upgrades should change the flying, from a plain first ship. Can't read the health. Needs tuning and more difficulty.
- Four spaceships instead of the household ones (old saves follow), ten Flight cards, a hull bar, and a much quieter background.
- Smooth flying has weight, and landing has to be braked. Found on the way: thrust still held from braking lifted the ship
  straight off the pad again, before anyone could climb aboard. Test pilots lost whole runs to it.
- The camera followed the sim's clock, which moves in uneven steps, and shivered. It follows the screen's now.
- The clumsy pilot wins about 14 of 40 at midnight. It was about 18.
- Checked in Chromium at desktop, upright and sideways phone sizes. Not checked: this version on Tom's MacBook, a real phone, Firefox, a gamepad, how it sounds.

## The finish pass (after the fifth playtest: "feels good, just looks rough")
- No rules or numbers changed. Ground is now a smooth, lit cliff (`rockMaterial`); only corners are rounded, by about one unit, so it still matches what the sim touches.
- Sky, black hole and distant city share one air color. Color splitting at the edges is nearly gone. `GlPen.soft` fades smoothly. Bosses no longer turn grey under fire.
- The edge drawn over the Dark sits at the lip's depth, or the two lines part near the sides of the screen.
- The HUD shows one line to the Gate instead of a map, always names a goal, and shows one message at a time. `[Key]` in a teach line is drawn as a key.
- Menus share one glass panel, one gold button and one corner size. A software render costs about a fifth more than before; real cards still need checking.
