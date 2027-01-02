# Last Light: the plan for the new Moon Lander

This file is the whole job. It is written for agents who have not seen any
earlier conversation. Do one work package at a time (section 13), and read only
the sections that package lists.

![The look to aim at](lookdev/target-flight.webp)

**Status: Gate 1 has been played twice. The fight is now fun; flying was still hard and heavy, and lanterns
were a wall. A third version in plain shapes answers that and waits to be played. Section 2a says what
changed and wins over sections 4 to 7 and the appendices. No 3D package starts before Tom says yes.** Keep the table in
section 13 up to date. Where the code and the appendices differ, the code is right.

| Section | | Section | |
| --- | --- | --- | --- |
| 1 | How to work from this file | 9 | The look |
| 2 | The game on one page | 10 | Sound |
| 3 | What is settled | 11 | Screens, controls, accessibility |
| 4 | Flying: the exact rules | 12 | Code: folders, contracts, traps |
| 5 | Ship building | 13 | **Work packages** |
| 6 | The run | 14 | Testing and the three gates |
| 7 | The Hush and the bosses | 15 | Going live |
| 8 | Stars, unlocks, people, story | A, B, C | Code to copy in |

---

## 1. How to work from this file

**Before you start**

1. Read `AGENTS.md`, this section, section 3, section 12, and the sections your
   package lists. Nothing else is needed.
2. Look at the package table. Take the first package marked `todo` whose
   "Needs" are all `done`. Do that one and stop.
3. Run `npm ci`, then `npx vitest run src/scripts/last-light` if the folder
   exists. If it is red before you touch anything, fixing it is your package.

**While you work**

- Numbers, names and player-facing words in this file are decisions. Copy them
  exactly. If one is impossible, choose the smallest change that works and
  write it in the log (below).
- Touch only the files your package lists. If you need a change elsewhere, make
  it small and log it.
- Never delete, skip or loosen a test to get green. The limits in Appendix C
  were proven by flying ships with a bot. A failing test means the code is wrong.
- No placeholder art, no "TODO" and no stubbed function in finished work.
  If you can't finish a step, log it and leave the package `part`.
- If the same problem beats you twice, stop, write down what you tried, set the
  package to `stuck`, and end. A stronger model picks it up. Do not work around
  it by changing the design.

**When you finish**

1. Every "Done when" line is true and you have checked it yourself.
2. Visual package: take the pictures it asks for, **open them and look**, and
   answer its checklist honestly in the log. A picture you did not open does not count.
3. Set the package to `done` in section 13. Add three to six lines to
   `docs/last-light/LOG.md`: what you built, what you changed from the plan and
   why, what the next agent must know.
4. `npm run verify` passes. Commit as `Last Light W3: <what it does>`, staging
   files by name, and open one pull request. Everything stays on the hidden page
   until W17, so merging is safe, but every merge to `main` is a real deploy.

**Prompt for the person or agent handing out work**

```text
Repo: TomMonk1100/Tomfoolery. Read AGENTS.md, then docs/last-light/PLAN.md
section 1, and follow it. Do work package W__ only. Read only the sections it
lists. Finish with every "Done when" line checked, the log written, and one
pull request. If you are blocked twice by the same problem, stop and say so.
```

**Which model for which package.** `S` is a small, cheap model. `M` is a mid
model. `L` needs the strongest one available: these are the few packages where
taste or feel decides, and saving money there costs the whole game.

---

## 2. The game on one page

The stars are going out. Something called **the Hush** is eating them, and it
has nearly finished. You fly the last ship, which burns the last star: a coal
the size of a fist called **the Ember**. Somewhere at the edge of the last black
hole is the **First Engine**, the machine that started everything. Carry the
Ember there, light it, and the universe starts again.

You will not make it the first time. When you lose, the Ember rewinds you to
your porch with one thing changed: everyone you carried home is a star in your
sky, and it stays lit.

**The loop**

```text
pick a stop on the map  ->  fly it (60 to 90 s)  ->  pick 1 of 3 parts
        ^                                                  |
        +------  rebuild the ship on the grid  <-----------+
```

Three acts, each four stops and a boss. A full run is about 25 minutes. A first
run usually dies in act one after 5 to 8.

**What makes it different from the old game**

| The old game | Last Light |
| --- | --- |
| 69 upgrades are numbers you can't see | 42 parts bolted on a grid you can see, weigh and break |
| Every level is the same errand | Seven kinds of stop, and you choose the route |
| Camps are compulsory | Camps are a bet: the Dark is coming, do you go back for one more? |
| No fighting | Your guns aim themselves, your dash cuts, kills chain until the boiler blows |
| The engine only moves you | Fly close and things light, open and wake |
| Out of fuel means falling | Out of fuel means burning the Ember itself |
| Nothing is at stake | The sky behind you is your save file, and it is going dark |

**Four rules that settle arguments**

1. **Everything is a landing.** Shops, rescues and bosses are all things you
   put the ship down on. Never add a system that ignores landing.
2. **Five buttons:** left, right, thrust, dash, skill. No fire button, ever. Guns find their own targets. The player's choices are where
   to fly, when to dash, and what to bolt on.
3. **Never make the player point the engine where they don't want to go** to win a fight.
   Not in a fight, not for an objective, not for a boss. The flame burns what it touches, as a bonus.
   Anything to light, open or hold works by being close, or by landing. The bosses in section 7 that
   ask for the flame must be changed to this before W11 builds them.
4. **Gold is safe, cyan is useful, magenta hurts.** In every world, on every screen.

### 2a. The fight (after Gate 1)

| Rule | Where |
| --- | --- |
| Every ship starts with a Pepper Gun. Guns fire by themselves at what they can see; next to a boiler they fire faster | `sim/behaviors/weapons.ts` |
| The dash finds a Hush near the lean, cuts through everything on its way, and comes out slow and upright. A kill gives the charge back | `sim/abilities.ts` |
| Kills drop sparks (fuel, a little scrap), build a chain that lasts 4 s, and heat the boiler. Full heat is 6 s of overdrive: free thrust, guns twice as fast | `sim/fight.ts` |
| If no Hush is near for 2 s in the air, a pack arrives from out of sight. The Dark spits gnats when it is close | `sim/fight.ts` |
| Two new Hush: the Gnat, which comes in clouds, and the Needle, which shows its line before it flies it | `sim/foes/` |
| Three ways to fly. Smooth (the default) and Hover: left and right push the ship, thrust lifts, letting go settles it, and a gentle brush with the ground is a bump. Classic is the old lean and push | `sim/flight.ts` |
| Crates open and lanterns light when the ship is inside their ring. One pass is enough | `sim/flame.ts` |
| The skill button: Steam Burst on every ship, replaced by a skill part. It comes back with time, sooner with kills | `sim/skills.ts` |
| Every stop says what its parts are mostly: guns, engine, hull or odd. One offer is always a wild card | `sim/map.ts`, `sim/rewards.ts` |
| Sound is built early, in `audio/`. W12 adds music | `audio/effects.ts` |

Targets, held by `__tests__/fight.test.ts`: in act 1 no stretch of 10 s without a fight, and at least five kills in every flight.

---

## 3. What is settled

Do not reopen these. If one turns out to be wrong, log it and let Tom decide.

| Decision | Why |
| --- | --- |
| The world is 3D, the flying is on a flat 2D plane | Landing needs exact depth. 3D flight makes it guesswork, above all on a phone |
| The simulation is plain TypeScript with no Three.js, page or clock in it | Tests and bots can fly thousands of runs in seconds, and looks can't break rules |
| `WebGLRenderer` and GLSL, with the `three` already in the repo | Runs on every phone, and the working prototype uses it. Don't move to WebGPU or TSL, and don't upgrade `three` here |
| No new packages, no model files, no image files for the game | All art is built in code from the kit in `lookdev/`. It is small, recolorable and testable |
| Built on a hidden page, `/game/next` | `/game` keeps working until the day of the switch |
| The old game stays playable at `/game/classic` | Its scores, saves and ships belong to players. Never write to, rename or clear an old `lander-*` key |
| Fog never hides the ground | Tried twice before and unplayable both times. Darkness here is color and pressure: the ground's lit edge is always fully visible |
| The page around the game stays the drive-in | `DESIGN.md` rules the page. This file rules what is inside the canvas and the game's own menus |
| Original characters only | The look borrows a *mood* from neon anime: hard shadows, acid color, color-shifted afterimages. Never copy a character, logo, name, place or frame from any show or game |
| No cars, no Christmas | Tom's taste |
| The leaderboard waits | `/api/scores` only understands the old levels. New runs are never posted to it (section 15) |

The working title is **Moon Lander: Last Light**. The page keeps the name Moon
Lander for search.

---

## 4. Flying: the exact rules

**Units.** World units (`u`), y grows downward, the world is 800 u high. One
grid cell is 10 u. Angles are radians, 0 is upright, positive leans right. The
step is fixed at 120 Hz (`DT = 1/120`). In 3D, 1 scene unit is 10 u and y is flipped.

### One step, in this order

1. If `slow > 0`, subtract `DT` from it and use `dt = DT * 0.35`. Otherwise
   `dt = DT`. Fuel, the Ember and the Dark always use the full `DT`, so slow time costs something.
2. Landed on a pad: run boarding and refuelling (below). Thrust lifts off with
   `vy = -14`. Skip steps 3 to 7 while landed.
3. Turning: `target = (right - left) * stats.turn`;
   `omega += (target - omega) * (1 - exp(-36 * dt))`; `angle += omega * dt`.
   With no turn key held, ease upright: `angle *= exp(-level * dt)`, where
   `level` is 3 cadet, 1.6 pilot, 0 ace. While thrusting, add `stats.drift * dt` to the angle.
4. Gravity: `vy += gravity * dt`. Wind: `vx += (wind + gust * sin(time * 0.6)) * stats.windX * dt`.
5. Thrust: `a = accel(stats, gravity)` from Appendix C.
   `vx += sin(angle) * a * dt`, `vy -= cos(angle) * a * dt`, `fuel -= burn * DT`.
   - Empty tank: you burn the Ember. `a = gravity * 1.35` and `ember -= DT`.
     At 0 you lose a light and `ember` goes back to 5. Say "Burning the Ember" on screen.
   - Not thrusting: `fuel += regen * DT`, up to the tank.
6. Move, using the swept ground test so nothing tunnels. Ceiling at y = 130:
   clamp, and set `vy = 0`. World edges bounce at half speed.
7. Touching ground: judge the landing (below).
8. Flame, weapons, foes, shots, the Dark, pickups, then win and loss.

Full thrust starts and stops at once. Don't add a throttle ramp, coyote time or
any other delay: crisp is the feel.

### Landings

`speed = hypot(vx, vy)`, `tol = stats.speedTol`, and the ship must be between the pad's ends.

| What happened | Result |
| --- | --- |
| On a pad, `speed < tol`, `abs(angle) < angleTol` | Safe |
| On a pad, angle fine, `tol <= speed < 1.6 * tol` | **Hard landing.** You survive, and the lowest part nearest the contact breaks |
| Anything else | **Crash.** Use an armor charge if there is one and bounce (`vy = -60`, `vx *= 0.5`). Otherwise lose a light and rewind to the last pad you stood on |

- Lights: 4 cadet, 3 pilot, 2 ace. Losing the last one ends the run.
- **Rewind** is a 0.9 s scene, not a menu: the flight plays backward along the
  last 2 s of recorded positions and the ship stands on the pad with the fuel it
  landed with plus 20, and at least 45% of a tank. No clicking.
- Grade: S if `speed < 0.35 * tol` and within 20% of the pad's half-width of the
  center; A if `speed < 0.65 * tol`; else B. S pays 6 scrap, A pays 3.
- Every crash names its cause in one short line: "Too fast: 84, limit 60",
  "Too steep", "Missed the pad". A player must never wonder why.

### Pads, camps and the Gate

- Pads run left to right: start, 1 to 3 camps, then the **Gate**. Only the Gate
  ends the flight. Camps are optional.
- Landed at a camp: a person walks aboard in 1.2 s if a seat is free, the tank
  takes up to 60 fuel at 40 per second, and its scrap is yours. Leaving early
  keeps what has transferred.
- No seat free: "No seat. Theo is not giving up his."
- Gate half-width: `68 - act * 8 - layer * 2`, times 1.25 cadet, 0.85 ace, never
  below `stats.halfWidth + 14`. Camp half-width is 0.88 of that.

### The flame

The flame is a cone from the lowest engine, straight back along the ship: 70 u
long, half-width `8 + 0.25 * distance`.

- It hurts the Hush: 30 damage per second times `plumeX`.
- It thaws a **frozen crate** in 1 s: 10 to 20 scrap flies to you.
- It lights a **dead lantern** in 1.2 s.
- It pushes loose things away and kicks up dust (looks only).

Progress on crates and lanterns never decays. Players will fumble, and that is fine.

### Flicker, and the ability button

Every ship starts with **Flicker**: a 0.28 s dash, 90 u in the direction the
ship is leaning (straight up when within 0.12 rad of upright). Nothing can hurt
you during it, and it leaves the color-shifted afterimages in `target-dash.webp`.
One charge, back on any landing or after 8 s. It never goes through ground. An
active part replaces it: same button, one charge, same refill unless the part says otherwise.

### Breaking

When a foe, a shot or a hard landing hits you: armor takes it first. Otherwise
the part nearest the hit **breaks**. It goes dark, smokes, and gives nothing,
except that a broken engine keeps half its push. If the part hit is already
broken, or is the Bell, you lose a light without a rewind. After any hit you are
safe for 1 s. Parts are mended at the Gate for 10 scrap each, or free at a Forge.

### The Dark

Each flight has a clock you can see: a wall of ink with eyes in it, sweeping in
from the left.

- `par = 16 * (camps + 1) + 5 * camps` seconds, plus 25 for a hunt and 15 for a salvage or a beacon.
- It waits 20 s (a Grandfather Clock adds 10, or 20 hot), then moves at a steady
  speed that reaches the Gate at `par * k`: k is 1.9 cadet, 1.4 pilot, 1.15 ace.
- Inside it: fuel drains 12 per second, and every 4 s costs a light.
- The sound and the sky warn you when it is within 250 u. The minimap always shows it.

This is the heart of the game: three people are waving, and there is time for two.

### Making the ground

Copy `generateTerrain` and its helpers from `src/scripts/lander/levels.ts` into
`sim/ground.ts` and adapt it to `FlightSpec` and `Pad[]`. Keep `EDGE` 230, `HOP`
640 and the seeded generator. World width is `460 + 640 * (camps + 1)`.

| | Act 1 | Act 2 | Act 3 |
| --- | --- | --- | --- |
| Gravity (by layer, in between) | 58 to 80 | 85 to 110 | 112 to 130 |
| Wind, and gust as a share of it | 0 to 10, 0.5 | 8 to 20, 0.7 | 10 to 26, 1.0 |
| Camps | 1, then 2 | 2 | 2 or 3 |
| Shape | flat, hills | hills, rough | rough, canyon |
| Gate moves | never | 30%, 25 u/s | 50%, 40 u/s |

Times difficulty: gravity 0.85 / 1 / 1.1, wind 0.7 / 1 / 1.25.

---

## 5. Ship building

![The shipyard](lookdev/target-shipyard.webp)

The ship is parts on a grid, 5 wide and 6 tall. Row 0 is the bottom. All 42
parts are in Appendix B and the math is in Appendix C. Both are tested. Copy
them, don't rewrite them.

**The one clever rule: steam.** A boiler does nothing by itself. Every part that
touches a boiler (up, down, left, right) **runs hot** and gets its second effect.
Boilers are heavy and sides are few, so where things go matters as much as what
they are. Brass pipes grow from the boiler to each hot part, so the picture
explains the rule.

**Rules for placing** (`problem()` checks them and returns the sentence to show)

- Everything connects to the Bell, edge to edge.
- Nothing sits below an engine or a leg in its column.
- Legs only work when nothing hangs lower than they do.
- One active part. At least one engine.

**What the build changes, in the player's words**

| They see | It comes from |
| --- | --- |
| Push | Thrust over mass, compared with the worst gravity in the act: "strong", "fine", "struggling" |
| Tank | Fuel, and seconds of burn |
| Turn | Mass and gyros |
| Lean | An engine off center. Shown as an arrow on the ship |
| Landing | Legs, and how far apart they stand |
| Seats | Cabins |

No ship is ever hopeless. Too heavy still gets 1.35 times gravity. In a test, a
bot with no eyes for danger flew 765 random legal ships over the old game's
routes at gravities from 55 to 145, and landed 748 of them.

**Carrying spares.** The hold keeps 6 parts that aren't on the ship. They weigh
nothing and do nothing. Sell any part for 40% of its cost, rounded down.

**Pairs.** Hold both, and the codex lights up with a name. Build these eight, in
`data/pairs.ts`:

| Name | Parts | Extra |
| --- | --- | --- |
| Tex-Mex Afterburner | Jalapeño, Diner Booth | Each pickup gives 3 s of double flame damage |
| Carb Overload | Spaghetti, Twin Bell | Noodles pile up twice as fast |
| Breakfast Rush | Dinner Bell, Diner Booth | Camp landings ring twice |
| Royal Nest | Golden Goose, Junk Magnet | Each egg is worth 4 more |
| Night Shift | Captive Star, Arc Lamp | The lamp reaches twice as far |
| Borrowed Time | Hourglass, Grandfather Clock | The Dark stops during slow time |
| Hive Mind | Brass Bees, Tin Radio | One more bee |
| Soft Landing | Spaghetti, Gecko Foot | Digs give double scrap |

---

## 6. The run

**The map.** Each act is four layers and a boss, three lanes wide, drawn as a
star chart. From a stop you can go to the same lane or one beside it. You see
what every stop is, and its reward, for the whole act. Seeded: the same seed
always gives the same run.

| Layer | What is there |
| --- | --- |
| 1 | Three rescues with different rewards |
| 2, 3 | Each stop drawn from rescue 30, salvage 25, hunt 20, beacon 15, signal 10. Never three the same in one layer |
| 4 | Lanes 1 and 3: Forge. Lane 2: beacon |
| 5 | The boss. Every path leads here |

| Stop | You fly it? | What you do | It pays |
| --- | --- | --- | --- |
| **Rescue** | Yes | Camps with people, light resistance | 1 of 3 parts, 25 scrap |
| **Salvage** | Yes | One camp, five frozen crates to thaw | 1 of 3 parts, plus the crates |
| **Hunt** | Yes | The Gate is shut until the marked Hush are dead | 1 of 3, one is at least uncommon, 40 scrap |
| **Beacon** | Yes | Light three dead lanterns to open the Gate. The Dark doesn't wait its 20 s | 1 of 3, one is at least rare, 30 scrap |
| **Signal** | No | A voice on the radio, and a choice | See below |
| **Forge** | No | Buy from 5 parts, mend for free, swap your co-pilot | |
| **Boss** | Yes | Section 7 | 1 of 3, one is at least epic, a light back, 80 scrap |

**Rewards.** Rarity weights are common 100, uncommon 55, rare 22, epic 9,
legendary 3.5. Multiply everything above common by 1, 1.5, 2.2 for acts 1, 2, 3.
Never offer two the same, or a part that isn't unlocked. "Take 15 scrap instead"
is always there. Forge prices are the part's cost, times 1, 1.15, 1.3 by act.
Fresh stock costs 10, then 20, then 30.

**Signals.** Pick without repeats. Words are final.

| The radio says | One | Two |
| --- | --- | --- |
| "We have a boiler and no ship. You have a ship." | Take it: a Stack Boiler, lose 30 scrap | Wish them luck: 15 scrap |
| A door, standing by itself, warm to the touch. | Open it: a random epic part, lose a light (never your last) | Leave it shut |
| "This is a recording. If you hear it, we are still here." | Go: next flight has one more camp | Mark the chart: 20 scrap |
| A goose in a helmet is looking at you. | Let it aboard: a random oddity | Salute: nothing happens, and it salutes back |
| Somebody is selling time by the minute. | Pay 40: the Dark starts 15 s later for the rest of the act | Keep your money |
| The Hush speaks. It is using your voice. | Answer: next hunt or boss pays double scrap, foes have 25% more health | Turn the dial |
| A field of engines, all still running. | Swap your lowest engine for a random rare one | Take one apart: 35 scrap |
| Theo wants to land here. There is nothing here. | Land: mend everything | Explain this to Theo: 10 scrap |

**Saving.** Save between stops, never in flight: seed, act, layer, lane, build,
hold, scrap, lights, co-pilot, crew delivered, signals used. Quitting in a flight
returns you to the map before it. The start screen says "Carry on" when a run is waiting.

**Daily.** One seed for everyone from the UTC date, pilot difficulty, one result
kept per day, and a share text with no spoilers: `Last Light, Jan 1: reached the
Undertow, 9 people home`.

**Deeper.** After the first win, runs can go deeper, one level at a time. Each
adds to the last:

| Level | Change | Level | Change |
| --- | --- | --- | --- |
| 1 | The Dark is 10% faster | 5 | Camps hold 40 fuel |
| 2 | Foes have 20% more health | 6 | Bosses gain their extra move |
| 3 | Forge prices up 20% | 7 | Start with one part broken |
| 4 | Gates are 10% narrower | 8 | One fewer light |

---

## 7. The Hush and the bosses

### Ordinary Hush

They are shapes cut out of the sky: near black, spiked, and the only light on
them is magenta. Every attack has a tell you can see **and** hear at least 0.6 s before.

| Name | Act | Health | What it does | How to beat it |
| --- | --- | --- | --- | --- |
| **Moth** | 1 | 12 | Drifts toward your flame at 45 u/s. Touching you drains 8 fuel per second while it clings | It wants the flame. Give it the flame |
| **Mine** | 1 | 1 | Hangs still, goes off 0.7 s after you come within 45 u, hurts within 60 u | Flicker through, or set it off and leave |
| **Snuffer** | 1 | 40 | Sits on the ground and fires a slow orb (110 u/s) every 2.6 s | Hover over it |
| **Leech** | 2 | 20 | Sleeps on a pad. Jumps when you are 50 u away | Burn the pad clean before you land |
| **Ray** | 2 | 35 | Glides across, leaving an ink trail that blocks shots and drains 12 fuel per second | Go over it, or cut the trail with the flame |
| **Choir** | 2 | 90 | Three heads sing in turn. Foes within 140 u can't be hurt while any head sings | Burn the head that is open |
| **Echo** | 3 | 60 | Your own last failed flight, in ink, flying the path you flew. Touching it hurts | You know where it crashes |
| **Clockhand** | 3 | 70 | A long blade turning round a hub, once every 5 s | Time it. Land on the hub for 20 scrap |

Echo uses the positions recorded for the rewind. With none saved, use a bot flight.

**How many.** Budget = `2 + act * 3 + layer`, doubled for a hunt, times 0.6 cadet,
1.3 ace. Costs: mine 1, moth 1, snuffer 2, leech 2, ray 3, choir 5, echo 4,
clockhand 4. Nothing appears within 160 u of the start pad or the first 200 u of
sky above any pad, except leeches. The first flight of a run has two moths, no more.

### Bosses are places to land

No health bars. Each boss has three **landing points**. Land on one, hold for
1.5 s while your flame relights it, and it is done. When all three burn, the boss
is over. They refill 40 fuel each, and the Dark does not come. If you lose a
light, lit points stay lit.

**Act 1: the Lamplighter.** A walking iron tower that puts out stars with a
long pole. It paces 300 u back and forth at 20 u/s.
- Points: left shoulder, right shoulder, hat. Each is 44 u half-wide and moves with it.
- The pole swings over the shoulders every 6 s. Tell: it rears back for 1 s and hisses steam.
- After each point, it walks 8 u/s faster. After the second, moths come, two at a time.
- Ending: it straightens, puts a light *in* the sky, and bows.
- Deeper 6: it stamps, and the pads on the ground tilt 0.1 rad.

**Act 2: the Undertow.** A whale made of sunk city blocks, swimming through the
air and bending gravity round itself.
- Points: tail (level), back (rises and falls 60 u every 4 s), crown (only reachable from above).
- Within 200 u, gravity points at the whale. Arrows in the air show the pull.
- Every 10 s it breathes in for 2 s, pulling at 50 u/s², then out. Tell: windows go dark from tail to head.
- Ending: its windows come on, block by block, and it swims up out of the picture.
- Deeper 6: it rolls once after the second point.

**Act 3: the Last Hour.** A clock face 500 u across at the lip of the black
hole, stopped at one minute to midnight.
- Points: the tips of the hour hand and minute hand, then the center. They are the hands, and they move.
- The second hand sweeps every 8 s. Flicker through it or ride above it.
- Each point lit turns time: after the first, everything runs at 1.15 speed. After
  the second, gravity flips side to side every 12 s, with a 1.5 s warning.
- The center opens last. Landing there is the last landing in the universe: the
  sound drops out, only your engine is left, and then the clock strikes.
- Deeper 6: two second hands.

---

## 8. Stars, unlocks, people, story

### The sky is the save file

The start screen is your porch under a black sky with **36 stars** in it, all
out. Each first-time deed lights one for good. Nothing ever puts a star out.
There is no currency to grind between runs.

- **12 people:** the first time each one gets home. Scout already is, so that star lights when
  you finish your first flight.
- **9 bosses:** each of the three, on each difficulty. Harder counts for easier.
- **15 feats:**

| Feat | Feat | Feat |
| --- | --- | --- |
| Get three people home in one flight | Win with no cabin | Land with no legs on |
| Five S landings in a row | Win with 20 cells filled | Kill a Choir with flame alone |
| Finish a flight on the Ember, tank empty | Have six parts hot at once | Cross 600 u inside the Dark and live |
| Win a run | Win a daily | Thaw every crate in a salvage |
| Win at Deeper 4 | Find four pairs | Win without losing a light |

**Every second star unlocks something**, in this order: Spaghetti Engine, Rocket
Skate, Longhorn (ship), Tin Radio, Chain Coil, Bubble Wrap, Gecko Foot,
Jackrabbit (ship), Diner Booth, Golden Goose, Dinner Bell, Cracked Hourglass,
Espresso (ship), Grandfather Clock, Side Door, Phoenix Egg, Captive Star, Pocket
Black Hole. The other 26 parts are there from the first run.

**Old players are remembered.** If `lander-meta-v1` or `lander-stardust` exists,
read it (never write it) and give the ship their old rank badge as a plate on the Bell.

### People and co-pilots

One of the people you have ever brought home can ride as co-pilot. Choose on the
start screen or at a Forge. Scout is there from the start.

Nobody has a drawn face. People wear helmets, and a helmet's visor shows two lit
eyes and sometimes a mouth, in simple shapes. It reads at any size, it is easy to
build well, and it is the style.

| Who | What they are | Gift | First words |
| --- | --- | --- | --- |
| **Scout** | Old golden dog, big helmet | Pads catch you 8 u wider each side | "..." (tail thumps) |
| **Theo** | Black cat, two green eyes | One more part to choose from | "You may continue." |
| **Pip** | Small sprout in a jar | Crates thaw twice as fast | "I did the math. Go faster." |
| **Juno** | Lamp mender | Lanterns light twice as fast | "I had forty lamps. I have one." |
| **Moss** | Gardener | +0.5 fuel per second while coasting | "Something still grows. I checked." |
| **Wren** | Kite flyer | Wind pushes you 30% less | "You learn to lean on it." |
| **Okra** | Cook, loves heat | Flame does 20% more damage | "Is it spicy? Make it spicier." |
| **Dusty** | Junk dealer | 20% more scrap | "I can sell you this rock." |
| **Vesper** | Night nurse | One free mend per flight | "Hold still. Ships too." |
| **Tansy** | Clockmaker | The Dark starts 5 s later | "It is always nearly now." |
| **Biscuit** | Lost robot, toaster-shaped | One free hit each boss | "I am 90% sure I am brave." |
| **Cinder** | Left the Hush. One magenta eye | Foes notice you 30% later | "It is not evil. It is tired." |

The first rescue of a new player is always Theo. Cinder only appears in act 3.

### The script

Words are plain and short, sentence case, no exclamation marks. Use them as
written. New lines follow the same voice: say the thing, then stop.

- **First start:** "The stars are going out." / "This is the last one. It fits in
  your hand." / "There is an engine at the end of everything. It only needs a light."
- **Act cards:** "One: Rust Harbor. They used to build suns here." / "Two: The
  Drowned City. It fell up." / "Three: The Edge. Mind the clock."
- **Losing a light:** "Not yet." / "Again." / "It remembers you."
- **Losing the run:** "The last light went out over {place}. {n} people got home
  first." Then, as the porch fades in: "Then it came back on."
- **Star lit:** "{name} is home. Look up."
- **Between flights, from Theo:** "I have seen worse. Once." / "The box was warmer."
  / "I am not worried. I am sitting near you for other reasons."
- **Before the Last Hour, from Cinder if aboard:** "It was never hungry. Nobody
  told it that it could stop."
- **Ending:** The clock strikes one. Nothing, for three seconds. Then one star.
  Then all of them. "Somebody left a light on." Credits are the people you brought home, by name.
- **True ending** (a win with 30 stars lit): the porch, morning. The sun comes up.
  It is the first time the game has had a daytime. Scout is asleep on the step. "Good morning."

---

## 9. The look

**The target is real.** `docs/last-light/lookdev/` is a working Three.js scene,
and the four `target-*.webp` pictures came straight out of it. The flight scene
is 21 draw calls and 92,000 triangles. Start from that code, not from a blank file.

```sh
node docs/last-light/lookdev/shoot.cjs /tmp/out              # all four, a few seconds
node docs/last-light/lookdev/shoot.cjs /tmp/out flight,phone # some
```

| | |
| --- | --- |
| ![](lookdev/target-dash.webp) | ![](lookdev/target-phone.webp) |

**In one line:** an ink drawing lit by neon, full of old brass, in front of the end of everything.

### Color

| Name | Hex | Means |
| --- | --- | --- |
| void, ink | `#07040F` `#120A24` | Outlines, the Hush, empty space |
| dusk, violet | `#2A1450` `#5B2BA8` | Far things, shadow. **Shadows are violet, never black or gray** |
| brass, copper, iron | `#C98A3A` `#9A4B2C` `#3A3550` | Anything people made |
| bone | `#F2E3C6` | Paint on ships, helmets, words |
| ember | `#FF9A1F` | **Safe:** pads you need, home, your own flame |
| cyan | `#27F5E6` | **Useful:** ground edge, fuel, camps, things to pick up |
| magenta | `#FF2E88` | **Hurts.** Nothing friendly is ever magenta |
| acid | `#F6FF3D` | Shop, buttons, signs. A tenth of the picture at most |

Color never works alone. Safe things are round, useful things are square,
harmful things have points.

Each act moves the same palette: Rust Harbor is violet and orange. The Drowned
City is deep teal and pink, with rain going up. The Edge drains to black, bone
and ember, and all the neon is gone except yours.

### Rules for every model

1. Build it with `Build` in `kit.js`: shaved boxes, cylinders, balls, rings,
   pipes. One `Build` is one mesh plus one outline.
2. Three sizes of shape: one big, two or three middle, a few small. If it reads
   as a gray blob at 40 pixels, it is wrong.
3. One thing on it glows, and that thing says what it does: a tank's gauge, a
   boiler's grate, a leg's foot.
4. Something old on everything: a rivet row, a pipe, a pressure dial, a dent.
5. Never textures, never glossy, never realistic. Three hard tones from `inkMaterial`.
6. Outlines are about 2.5 pixels at 900 high, thicker on the ship and foes, none
   on the far city.

### Motion is half of it

| Moment | What happens |
| --- | --- |
| Flicker | 5 afterimages, each a step along magenta, violet, blue, cyan. Color split jumps to 0.006 and eases back in 0.3 s. World slows to 0.35 for 0.12 s |
| S landing | 0.08 s freeze, a ring of light across the pad, dust in a flat crown, the legs squash and settle |
| Crash | 2 frames of inverted ink picture, parts fly off as real pieces, then the rewind |
| Foe dies | It tears into flat paper shards and a small white star escapes upward |
| Part goes hot | A pipe draws itself in, and a puff of steam |
| Rewind | The picture runs backward with every color split, sound reversed |
| Act card | The ship holds still, the background becomes three flat colors with speed lines, and giant letters slam in. 1.4 s, any key skips |
| A star lights | The camera tilts up, all sound stops, one clear note |

The ship is never a stiff toy: legs spring, the antenna whips, the boiler
breathes, hot parts tremble. Use springs (`x += v; v += -k*x - d*v`), not fades.

### Camera

Perspective, 28 degree field of view, straight on. Show 460 u of height on a wide
screen and 560 u upright, easing out to 1.3 times at full speed and in to 0.8
times within 150 u of a pad. Look ahead by 0.35 s of velocity. Shake is at most 6 u and dies in 0.3 s.

### What the prototype gets wrong, so fix it

- Pipes under the ground float. Set them into cut panels in the rock.
- The dot pattern shimmers on a phone. Turn it off below 700 CSS pixels wide.
- Windows are random squares. Put them on a grid, and let some flicker.
- Towers are plain. Each act needs five silhouettes of its own (W9).
- The Dark, rain, people walking and the ship's moving pieces aren't there yet.

### Quality levels

| | High | Medium | Low |
| --- | --- | --- | --- |
| Pixel ratio, at most | 2 | 1.5 | 1 |
| Bloom | Half size | Third size | Off: glowing things get a soft sprite instead |
| Smoothing | 4 samples | 2 | None |
| Dots, color split | Yes | Split only | No |
| Far city layers | 3 | 3 | 2 |

Start phones on medium. Drop a level when the average frame is over 20 ms for 2 s.
Never go back up during a flight. The choice is also in settings.

---

## 10. Sound

All made in code with Web Audio, like the old game. Read
`src/scripts/lander/audio/` for how it starts on a tap and keeps volumes, then
write new modules. Never start sound before the player touches something.

- **Engine:** filtered noise plus a low saw, pitch from push. It must feel good
  alone, because it is heard for 25 minutes.
- **Steam:** short filtered noise. Different lengths for hiss, puff, blow-off.
- **Landing:** a low thud, then brass: a fifth for B, a major chord for A, chord
  and a bell for S.
- **The Hush:** backward sounds, nothing above 400 Hz except the tell, a dry double click.
- **Music:** one clock at 128 beats a minute, seven layers: bass, kick, hat,
  arpeggio, pad, lead, choir. Act 1 is square-wave bass and brass stabs. Act 2
  halves the drums and adds echo. Act 3 is a music box, heartbeat kick and the choir.
  Layers follow danger: calm is bass and pad; a foe near adds drums; the Dark near
  adds the choir and filters everything else down.
- **The best sound is silence.** Cut everything for the last landing and for each star.

Sliders for music and effects. Save under `last-light-v1`, with the old
`lander-music-vol` and `lander-sfx-vol` as first values.

---

## 11. Screens, controls, accessibility

| Screen | What is on it |
| --- | --- |
| **Porch** | The sky and its stars, your ship, Scout. Play or Carry on, Daily, ship, co-pilot, difficulty, Codex, Settings, "The old game" |
| **Star chart** | The act's map, lights, scrap, the ship small in a corner. Tap a stop to read it, tap again to go |
| **Flight** | Nearly nothing: fuel and lights top left, scrap and seats top right, minimap with the Dark top middle, ability bottom |
| **Pick one** | Three parts, big and turning. Tap shows what it does **to your ship**: each stat with an arrow |
| **Shipyard** | The ship on its turntable with the grid over it, hold below, stats beside. Opens after every pick |
| **Forge** | The shipyard with a shelf of five |
| **Signal** | A radio, the words, two buttons |
| **Pause, settings, codex, end of run** | As expected. The end shows the ship you died in, and "Share" |

**Shipyard controls.** Drag a part, or tap a part and then a cell. Cells where it
fits glow cyan; where it can't, tapping shows the sentence from `problem()`.
Before you let go, the stats show what would change. Keyboard: arrows move, Enter
picks up and puts down, Delete sends it to the hold. There is an Undo. "Fly" is
off while `problem()` says something, and the sentence is beside it.

**Flight controls**

| | Keyboard | Touch | Gamepad |
| --- | --- | --- | --- |
| Turn | Left and right, or A and D | Two buttons, left thumb | Left stick or d-pad |
| Thrust | Space, up or W | Big button, right thumb | A |
| Ability | Shift, down or S | Small button above thrust | X |
| Pause | Esc or P | Corner | Start |

Menus are HTML over the canvas, in Overpass and Gasoek One like the site, in this
game's colors. Cut corners, thick ink edges, brass rules, one acid button per
screen. Copy the sizing method from `docs/moon-lander.md` (container queries,
`visualViewport`, `margin: auto`): it took many tries to get right.

**Must be true on every screen**

- Nothing scrolls sideways, and no menu is cut off, at 375x553, 390x844, 568x320,
  768x1024, 1440x900 and 1920x1080.
- Touch targets are at least 44 px. Words are at least 14 px and 4.5:1.
- Everything works from the keyboard, with a visible focus ring.
- Leaving the tab pauses. Turning the phone pauses and lays out again.
- **Flashing:** never more than 3 flashes in a second, anywhere.
- **Reduced motion:** no shake, split, inverted frames, speed lines or camera
  lean. Act cards fade. The game plays exactly the same.
- Settings: music, effects, quality, shake, touch layout (`corner` or `classic`,
  first value from `lander-touch-layout`), and **slower game** (0.8 speed, no penalty, no badge of shame).
- No WebGL: say so in one sentence and link to the old game.

**Teaching.** No tutorial screen. The first flight is fixed: flat ground, one
camp with Theo, the Gate, two moths. One line at a time, and only until done:
"Hold to lift off." / "Lean, then push." / "Come down gently. Theo is watching."
/ "He's in. Now the gold gate." / "They like the flame. Let them have it." The
first part offered is a Pot Boiler, and the shipyard says: "Put it next to something."

---

## 12. Code: folders, contracts, traps

```text
src/pages/game/next.astro        the hidden page (W0), a copy of game.astro's shell
src/styles/last-light.css        menus and instruments
src/scripts/last-light/
  sim/      rules. No three, no DOM, no Date, no Math.random, no import from view, ui or audio
    types.ts parts.ts build.ts   Appendices A, B, C
    rng.ts physics.ts ground.ts bot.ts     copied from ../lander and adapted
    flight.ts                    createFlight(spec, build, run) and step(flight, input)
    flame.ts landing.ts dark.ts abilities.ts behaviors.ts
    foes/<name>.ts bosses/<name>.ts
    run.ts map.ts rewards.ts     the run between flights, as pure functions
  data/     people.ts signals.ts pairs.ts stars.ts script.ts acts.ts
  view/     three.js. Reads Flight, never writes it
    kit.ts look.ts               from lookdev, typed
    stage.ts ship.ts world/<act>.ts foes.ts people.ts fx.ts camera.ts quality.ts
  ui/       one file per screen, plain DOM
  audio/    engine.ts effects.ts music.ts
  app.ts    the loop and the screen switcher     save.ts     main.ts
  __tests__/
```

**The loop**

```ts
acc += Math.min(0.05, frame);
while (acc >= DT) { remember(flight); step(flight, input); acc -= DT; }
view.draw(flight, previous, acc / DT);        // blend the last two steps
for (const e of flight.events.splice(0)) { view.on(e); audio.on(e); ui.on(e); }
```

**Contracts**

- `step()` is the only thing that changes a `Flight`. Same spec, build and inputs
  always give the same flight. All chance comes from `rng.ts`, seeded from `spec.seed`,
  with a separate stream per system so that adding a foe never moves a hill.
- What can't be said as a number is a `behavior` string on the part, handled in
  `sim/behaviors.ts` as a table of `{ onStep?, onLand?, onHit?, onPickup? }`. A
  trailing `+` means hot. No `if (part === ...)` anywhere else.
- Each foe is one file exporting `{ kind, cost, hp, spawn, step }`. Each boss is one
  file exporting `{ create, step }`.
- The view matches things by id, makes them when they appear and frees them when
  they go. It may be late or wrong without hurting the game.
- Save: one key, `last-light-v1`, holding `{ version: 1, stars, best, settings, seen, run }`.
  Anything unreadable becomes a fresh save, never a crash. Every read and write is wrapped.
- In development only, `window.__light` offers `start(spec, build)`, `tick(n, input)`,
  `bot(on)`, `draw()` and `flight`, so that browser tests can set up any moment.

**Budgets.** 60 frames a second on a three-year-old mid-range phone at medium.
At most 120 draw calls and 180,000 triangles. At most 230 KB of script after gzip,
Three.js included (the prototype is 147 KB). No new objects made in `step()` or
`draw()` in steady flight: use pools. First picture within 2.5 s on 4G.

**Traps that have already caught someone**

- `three` colors: the prototype does its own film curve and gamma in the last pass.
  Don't also turn on tone mapping or add `OutputPass`. It washes out.
- Bloom only takes what is brighter than 1.0. To make something glow, use the
  `glow` number in `Build`. Don't lower the threshold.
- Outlines crack at hard edges unless they use the smoothed normals from `done()`.
- A 2-wide part is stored by its lower left cell. Always go through `cells()`.
- `stats.feet` changes with the build, so never write 18 for the ship's height.
- Mending or breaking a part must call `computeStats` again.
- The dev server's page is `/game/next/`, and Astro swaps pages without a reload:
  on `astro:before-swap`, stop the loop, close audio and dispose the renderer.
- Chrome without a graphics card draws this slowly. Use `__light.tick()` in tests,
  not real time, and give screenshots up to 45 s.
- Tailwind is on the page. Don't use class names it owns, such as `ring`, `grid` or `hidden`.

---

## 13. Work packages

| # | Package | Needs | Model | State |
| --- | --- | --- | --- | --- |
| W0 | The hidden page and folders | | S | done |
| W1 | Flying, in plain shapes | W0 | M | done |
| W2 | Ship stats and breaking | W1 | S | done |
| W3 | Flame, Flicker, the Dark | W2 | M | done |
| **Gate 1** | **Tom plays it ugly. Is it fun?** | W3, W5, W6 | | |
| W4 | The eight Hush | W3 | M | done |
| W5 | The run: map, rewards, saving | W2 | M | done |
| W6 | Shipyard, and the plain screens | W2, W5 | M | done |
| W7 | The stage: kit, look, camera | W1 | L | todo |
| W8 | All 42 parts, built | W7 | L | todo |
| W9 | Three worlds | W7 | L | todo |
| W10 | Hush, people and effects | W4, W7 | M | todo |
| **Gate 2** | **One act, finished, on Tom's phone** | W4, W6, W8, W9, W10 | | |
| W11 | The three bosses | W4, W9 | L | todo |
| W12 | Sound | W3 | M | todo |
| W13 | The rest of the part behaviors, pairs, signals | W4, W5 | M | part |
| W14 | Porch, stars, story | W6, W8 | M | todo |
| W15 | Bots and balance | W11, W13 | M | todo |
| W16 | Phones, speed, access | W14 | M | todo |
| **Gate 3** | **A whole run, start to ending** | all above | | |
| W17 | The switch | Gate 3 | M | todo |

After W1, the rules (W2 to W5, W13) and the looks (W7 to W9) can go side by
side. They share no files. **No art beyond W7 before Gate 1 passes:** if it is
dull in gray boxes, neon will not save it.

### W0. The hidden page and folders
*Read: 12.*
1. Make `src/pages/game/next.astro` from `src/pages/game.astro`: keep the drive-in
   and its styles, drop the tickets, set `noindex`, give it its own title, and use
   the root id `last-light-root`.
2. In `astro.config.mjs`, leave `/game/next` out of the sitemap as `/theo` is. Check
   that no nav, road sign or search index links to it.
3. Create the folders. Copy Appendices A, B and C into `sim/types.ts`,
   `sim/parts.ts` and `sim/build.ts` exactly.
4. Write `app.ts` and `main.ts` with start, loop, pause and teardown, drawing one line of text.
5. Create `LOG.md`.

*Done when:* `/game/next/` loads with no console errors; `/game/` is unchanged;
going to another page and back ten times leaves one loop running; the built
sitemap has no `/game/next`; `npm run verify` passes.

### W1. Flying, in plain shapes
*Read: 4, 12. Old code: `lander/physics.ts`, `levels.ts`, `autopilot.ts`, `landing.ts`.*
1. Copy `rng.ts` and the swept tests. Adapt the ground generator to section 4.
2. Write `createFlight` and `step` for steps 1 to 7, landings, camps, the Gate,
   lights and rewind. Use `computeStats(STARTER)` and `accel()` from the start.
3. Copy `steer` into `bot.ts`. Limit its lean to `min(0.2, angleTol * 0.7)` near
   a pad, and aim with `stats.feet`.
4. Draw it with a plain 2D canvas in `view/plain.ts`: ground line, pads,
   the ship as its grid of squares, speed and fuel as text. Keep this file forever, as `?plain`.
5. Keyboard and touch input.

*Tests:* same seed and inputs give the same flight, twice; the bot wins 12 seeds in
each act on cadet and pilot with the starter ship; each row of the landing table; an
empty tank costs Ember, then a light; a 900 u/s fall never passes through the ground.
*Done when:* tests pass, and you have flown it in a browser with keys and with touch.

### W2. Ship stats and breaking
*Read: 4 (Breaking), 5.*
1. Wire builds into flights. Draw hot parts orange and broken parts gray in the plain view.
2. Breaking, armor, mending, the 1 s of safety, and stats worked out again each time.

*Tests:* `problem()` for each of its sentences; the four hulls are legal; a boiler
heats exactly its neighbors, corners only for the Captive Star; a part in column 4
never touches one in column 0 of the next row; an engine left of center leans the ship
right; a broken engine gives half; 1,000 random legal builds stay inside `LIMITS` with no `NaN`;
the bot lands at least 96% of random legal builds.
*Done when:* tests pass, and `/game/next/?ship=longhorn` flies differently enough to feel.

### W3. Flame, Flicker, the Dark
*Read: 4.*
Build `flame.ts`, `abilities.ts` (Flicker only), `dark.ts`, crates, lanterns, and
the hunt and beacon conditions on the Gate (use still targets until W4).

*Tests:* the cone hits what is behind the ship and nothing else, at four angles;
crate and lantern times; Flicker moves 90 u, can't be hurt, stops at ground, and refills
both ways; the Dark reaches the Gate at `par * k` within 0.1 s; slow time doesn't slow it.
*Done when:* tests pass, and a flight where you go back for a second camp feels tense. Say in the log if it doesn't.

### W4. The eight Hush
*Read: 7 (Ordinary Hush).*
One file each, in the order of the table, then the spawn budget. Draw them as plain shapes.

*Tests:* each has a tell of at least 0.6 s before it can hurt; each dies to flame in
about `hp / 30` s; the budget and the empty zones hold over 300 seeds; the first flight
has two moths; the bot still wins 90% of act 1 rescues on pilot.

### W5. The run
*Read: 6.*
`map.ts`, `rewards.ts`, `run.ts`, `save.ts`, all pure apart from the one save call.

*Tests:* over 1,000 seeds every stop can be reached and leads to the boss, and layer
rules hold; measured rarities are within 10% of the weights; no locked or doubled offers;
save and load at every point gives the same rest of the run; a broken save gives a fresh one.

### W6. Shipyard and the plain screens
*Read: 5, 6, 11.*
The star chart, pick one, shipyard, Forge, pause, end of run. Working and clear,
not pretty. Base the shipyard on `problem()` and `computeStats()` and nothing else.

*Done when:* you can play three stops, building in between, by mouse, by touch and by
keyboard alone; every size in section 11 is checked with pictures; drag, tap and keys give the same result.

> **Gate 1.** Put it in front of Tom on the hidden page, in plain shapes. Ask three
> things: did you want another go? When did you feel clever? When were you bored?
> Change numbers and rules until the first answer is yes. Then, and only then, art.

### W7. The stage
*Read: 9, 12. Look at all four target pictures first.*
1. Type `kit.js` and `look.js` into `view/`, unchanged in effect.
2. `stage.ts`: renderer, sky, finishing pass, quality levels, resize, dispose.
3. The ground from `flight.ground`, with the cut face and lit lip, in pieces about 400 u wide. Fix the floating pipes.
4. `camera.ts` to section 9. `ship.ts` using the seven sample parts from `parts.js`, colored boxes for the rest.
5. Flame, pads, the Gate, camps, the Dark as a wall of ink.

*Done when:* a picture of a real flight next to `target-flight.webp` is as good, and
one on a phone size too. Checklist for the log: Are shadows violet? Is the ground edge
visible everywhere? Can you find the ship in half a second? Does only the right stuff glow?
Are blacks deep? Draw calls and triangles inside budget?

### W8. All 42 parts
*Read: 5, 9 (rules for every model), Appendix B.*
One function per part in `view/parts/<class>.ts`, in the style of `lookdev/parts.js`.
Each fills its cells, faces the camera, has one glow, and something that moves. Pipes grow from
boilers to hot parts. Broken parts go dark and smoke. Merge the ship into at most 6 draws.

*Done when:* a contact sheet of all 42, labeled, at 40 px and at 200 px, has been
looked at, and a stranger could tell an engine from a tank at 40 px. Then the four hulls and ten random ships.

### W9. Three worlds
*Read: 8 (act cards), 9.*
Each act has five tower silhouettes, one giant landmark, its own sky settings, ground
dressing and weather, in `view/world/<act>.ts`:
- **Rust Harbor:** cranes, half-built suns in cradles, chimneys, a broken crescent moon. Sparks fall.
- **The Drowned City:** towers hanging down from above as well as up from below, trams on
  bent rails, signs in an invented alphabet (never real letters or brands). Rain falls upward.
- **The Edge:** shards, clock parts, bridges ending in nothing, the hole filling half the sky.
  Color drains from layer to layer until only the ship has any.

*Done when:* three pictures side by side can't be confused even in gray, the ground edge
reads in all of them, and budgets hold.

### W10. Hush, people and effects
*Read: 7, 8 (people), 9 (motion).*
Models for the eight foes and twelve people with visor faces (six moods: plain, glad,
worried, surprised, asleep, smug). Every row of the motion table. Pools for everything that repeats.

*Done when:* each row of the motion table has a strip of four frames in the log's folder in
`/tmp` that you have looked at; reduced motion is checked; nothing flashes more than 3 times a second.

> **Gate 2.** Act one, complete, on Tom's own phone: look, feel, speed, heat. Fix before going on.

### W11. The three bosses
*Read: 7 (bosses), 9.*
For each: rules, then tests, then the model, then its ending. Bosses should fill a third of the screen.

*Tests:* each point can be reached by the bot with each of the four hulls; lit points
survive losing a light; no attack can hit a ship sitting still on a lit point within 1 s of landing.
*Done when:* each has been beaten by hand, and the log says how many tries.

### W12. Sound
*Read: 10.*
*Done when:* sound starts only after a touch, stops on leaving and on a hidden tab,
20 effects at once don't crackle, and both sliders work and are kept.

### W13. Part behaviors, pairs, signals
*Read: 5, 6, 8, Appendix B.*
Every `behavior` in Appendix B, hot and cold, the co-pilots' gifts, eight pairs, eight signals.

*Tests:* one cold and one hot for each behavior, one for each gift, pair and signal
choice; and one that fails if a part has a `behavior` with no handler.

### W14. Porch, stars, story
*Read: 8, 11.*
The porch with its sky, 36 stars, unlocks, co-pilots, codex, the first flight's teaching,
all of the script, act cards, both endings, daily, share.

*Tests:* each star's condition; the unlock order; old saves are read and never written.
*Done when:* a fresh browser goes from nothing to the second map stop with no outside help.

### W15. Bots and balance
*Read: 4 to 7, 14.*
A bot that plays whole runs: takes camps when the Dark allows, picks the part that best
raises push, fuel, then seats, and places it legally. Write `scripts/last-light-bots.mjs`
to play 500 runs and print a table. Change **numbers only**: gravity, budgets, prices, `k`, part values.

| Target for pilot, bot | |
| --- | --- |
| Clears act 1 / 2 / 3 | 60 to 75% / 25 to 40% / 8 to 15% |
| Median flight | 55 to 80 s |
| Any part's win rate against the average | within 0.75 to 1.35 times |
| Share of camps worth taking | 55 to 80% |
| Parts never picked | none |

### W16. Phones, speed, access
*Read: 11, 12 (budgets).*
Every "must be true" line, every size, a full run with the keyboard, one with touch,
Safari and Firefox engines if Playwright has them. Measure draw calls, script size and memory over ten flights.

*Done when:* the log has a table with a result for every line. "Not checked" is allowed, and must be said.

> **Gate 3.** Tom plays from a fresh start to an ending, or close to it, and says yes.

### W17. The switch
*Read: 15.*

---

## 14. Testing and the three gates

- **Rules:** `npx vitest run src/scripts/last-light`, under 30 s in all. Longer bot
  runs live in `scripts/` and aren't part of `verify`.
- **Pictures:** Playwright with `__light` to set up the exact moment. At 1440x900 and 390x844 at least.
- **Feel:** tests can't see it. Play it. If you can't play in real time, fly frame by
  frame with `tick()` and say in the log that you have not felt it.
- **The gates are Tom's.** An agent can't pass one for Tom. At a gate, post the link,
  two pictures and the three questions, and stop work that depends on it.

If Gate 1 fails twice, the problem is the loop, not the numbers. Look first at how
long the quiet stretches are, whether camps are ever a hard choice, and whether a new part changes how you fly.

---

## 15. Going live

1. Move the old page to `src/pages/game/classic.astro`, with its own title, and
   `noindex` so that search keeps one Moon Lander. Its code and saves don't change.
2. `/game` gets the new game, the same address and "Moon Lander" in the title, a new
   description, tickets that tell the truth, and a link: "The old game is still here".
3. `/game/next` becomes a page that sends people to `/game/`. Published addresses stay valid.
4. Fix what points at the game: `src/data/roads.ts`, `src/pages/search-index.json.ts`,
   `src/components/home/Night.astro`, `src/pages/404.astro`. Retake the link picture with `npm run build:social-cards`.
5. Rewrite `docs/moon-lander.md` for the new game, and keep the old rules under "The old game".
   Update the `/game` line in `DESIGN.md`. Delete this plan once it is carried out: git keeps it.
6. `npm run verify`, push once, wait for `/healthz.txt`, play one flight on the live
   page on a phone and a computer, and open `/game/classic` with an old save.

**Later, if Tom wants it: a shared leaderboard.** It needs a change on the server,
which isn't in this repo. Ask for `POST` and `GET /api/last-light` storing
`{ name (up to 12), seed, difficulty, deeper, act, layer, home, won, ts }`, with the same
limits as `/api/scores`. Until it exists, show this browser's best and nothing else.

**If it has to be smaller**, cut in this order, and the game still stands: Deeper,
pairs, Ray and Clockhand, signals, gamepad, act 2's hanging towers. **Never cut** the
shipyard, the flame, the Dark, the sky of stars, or the last landing.

---

## Appendix A: `sim/types.ts`

```ts
export type Difficulty = 'cadet' | 'pilot' | 'ace';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type PartClass = 'engine' | 'tank' | 'boiler' | 'leg' | 'cabin' | 'weapon' | 'armor' | 'utility' | 'active' | 'oddity';

/** Everything a part can change. Omitted means no change. `x` keys multiply, the rest add. */
export interface Mods {
  thrust?: number; burn?: number; fuel?: number; regen?: number; seats?: number; legs?: number;
  speedTol?: number; angleTol?: number; armor?: number;
  turnX?: number; windX?: number; plumeX?: number; scrapX?: number;
}
export interface PartDef {
  id: string; name: string; class: PartClass; rarity: Rarity;
  w: 1 | 2; h: 1 | 2; mass: number; cost: number;
  mods: Mods; hot?: Mods;          // `hot` is added on top while a boiler touches the part
  behavior?: string;               // a handler in sim/behaviors.ts, for what numbers can't say
  text: string; hotText?: string;  // what the player reads
}
/** col 0..4 from the left, row 0..5 from the bottom; a 2-wide or 2-tall part names its lower left cell. */
export interface Placed { part: string; col: number; row: number; broken?: boolean }
export interface Build { parts: Placed[] }

export interface ShipStats {
  mass: number; thrust: number; burn: number; maxFuel: number; regen: number; seats: number;
  turn: number;      // rad/s at full tilt
  drift: number;     // rad/s the ship leans while thrusting, from an off-center engine
  speedTol: number; angleTol: number; windX: number; plumeX: number; scrapX: number; armor: number;
  feet: number;      // units from the center of mass down to the lowest part
  halfWidth: number; hot: boolean[]; behaviors: string[];
}

export interface Input { left: boolean; right: boolean; thrust: boolean; ability: boolean }
export interface Point { x: number; y: number }
export interface Pad extends Point { half: number; kind: 'start' | 'camp' | 'gate' | 'boss'; crew?: string; scrap: number; fuel: number; done: boolean }
export type StopKind = 'rescue' | 'salvage' | 'hunt' | 'beacon' | 'signal' | 'forge' | 'boss';
export interface FlightSpec { seed: number; act: 0 | 1 | 2; layer: number; kind: StopKind; difficulty: Difficulty; deeper: number }
export interface Foe extends Point { id: number; kind: string; vx: number; vy: number; hp: number; t: number; mode: string }
export interface Shot extends Point { vx: number; vy: number; mine: boolean; life: number }
export interface Ship extends Point { vx: number; vy: number; angle: number; omega: number; fuel: number; ember: number; pips: number; armor: number; thrusting: boolean; landed: number | null; flicker: number; charge: number; aboard: string[] }
export interface Flight {
  spec: FlightSpec; time: number; width: number; ground: Point[]; pads: Pad[]; gravity: number; wind: number; gust: number;
  build: Build; stats: ShipStats; ship: Ship; foes: Foe[]; shots: Shot[]; darkX: number; scrap: number; slow: number;
  state: 'flying' | 'landed' | 'lost' | 'won'; events: SimEvent[];
}
/** The sim never calls the view. It leaves notes here; the app reads and empties them once a frame. */
export type SimEvent =
  | { type: 'land'; pad: number; speed: number; grade: 'S' | 'A' | 'B' } | { type: 'hard-landing'; part: number }
  | { type: 'crash'; why: string } | { type: 'rewind' } | { type: 'part-broken'; part: number } | { type: 'board'; crew: string }
  | { type: 'scrap'; amount: number; x: number; y: number } | { type: 'foe-hit' | 'foe-dead'; foe: number } | { type: 'foe-fire'; foe: number }
  | { type: 'ability'; id: string } | { type: 'pip-lost'; left: number } | { type: 'dark-near' } | { type: 'won' } | { type: 'lost' };
```

## Appendix B: `sim/parts.ts`

The `text` and `hotText` are what players read. Numbers inside behaviors that the
words leave open: arc 6 damage every 1.2 s within 120 u. Rivet 18 damage every 1.5 s at
260 u/s. Bees orbit at 34 u, 4 damage per touch, each blocks one shot every 6 s. Tesla
10 damage every 2 s, jumps twice within 90 u. Bell 25 damage within 130 u. Sextant shows
2.5 s. Winch pulls at 30 u/s² within 100 u. Magnet reaches 160 u (others 50). Skate accepts
twice the speed when the angle is under half of `angleTol`. Gecko accepts slopes up to 0.35 rad and digs 20 scrap. Hook
reaches 240 u at 90 u/s. Side Door arrives 120 u above the pad, at rest. A 4-high noodle
pile makes ground count as a pad for softness, never as the Gate. Lodestone bends
shots at 120 u/s² within 90 u. When `hot` is an empty `{}`, the
hot effect is the one `hotText` describes, and the handler sees the trailing `+`.

```ts
import type { PartDef } from './types';
type Row = [id: string, name: string, cls: PartDef['class'], rarity: PartDef['rarity'], w: 1 | 2, h: 1 | 2, mass: number, cost: number, mods: PartDef['mods'], text: string, hot?: PartDef['mods'], hotText?: string, behavior?: string];
const ROWS: Row[] = [
  ['core', 'The Bell', 'cabin', 'common', 1, 1, 4, 0, { fuel: 40, seats: 1 }, 'You sit here, with the Ember. It cannot be moved or sold.'],
  // Engines: nothing may sit below one
  ['stub', 'Stub Engine', 'engine', 'common', 1, 1, 3, 40, { thrust: 2500, burn: 7.5 }, 'Honest push.', { thrust: 600 }, 'Pushes a quarter harder.'],
  ['whisper', 'Whisper Jet', 'engine', 'common', 1, 1, 2, 45, { thrust: 1700, burn: 4 }, 'Weak, light and thrifty.', { burn: -2 }, 'Burns half as much.'],
  ['twin', 'Twin Bell', 'engine', 'uncommon', 2, 1, 5, 80, { thrust: 4600, burn: 12 }, 'Two engines on one mount.', { burn: -4 }, 'Burns a third less.'],
  ['jalapeno', 'Jalapeño Injector', 'engine', 'rare', 1, 1, 3, 115, { thrust: 3400, burn: 10, plumeX: 1.5 }, 'Green flame. It bites half again as hard.', { plumeX: 2 }, 'The flame does double damage again.'],
  ['noodle', 'Spaghetti Engine', 'engine', 'rare', 1, 1, 3, 110, { thrust: 2600, burn: 8 }, 'The exhaust is noodles. They pile up and make bad ground soft.', { thrust: 500 }, 'More sauce, more push.', 'noodles'],
  ['hole', 'Pocket Black Hole', 'engine', 'legendary', 1, 2, 7, 210, { thrust: 5200, burn: 9 }, 'Burns nothing below a quarter tank.', { thrust: 1200 }, 'Pulls harder.', 'free-below-quarter'],
  // Tanks
  ['tank', 'Glass Tank', 'tank', 'common', 1, 1, 2, 35, { fuel: 60 }, 'Sixty more fuel.', { fuel: 30 }, 'Thirty more again.'],
  ['tall-tank', 'Tall Tank', 'tank', 'uncommon', 1, 2, 3, 70, { fuel: 130 }, 'Two cells of fuel for less weight.', { regen: 2 }, 'Slowly refills while you coast.'],
  ['scoop', 'Star Scoop', 'tank', 'uncommon', 1, 1, 2, 75, { fuel: 30, regen: 3 }, 'Refills while the engine is off.', { regen: 3 }, 'Refills twice as fast.'],
  // Boilers: whatever touches one runs hot
  ['boiler', 'Pot Boiler', 'boiler', 'common', 1, 1, 3, 45, {}, 'Every part touching it runs hot.'],
  ['tall-boiler', 'Stack Boiler', 'boiler', 'uncommon', 1, 2, 4, 85, {}, 'Two cells tall, so it touches more parts.'],
  ['star-boiler', 'Captive Star', 'boiler', 'legendary', 1, 1, 4, 200, {}, 'Heats parts at its corners too.'],
  // Legs: only count while nothing hangs lower than they do
  ['leg', 'Spring Leg', 'leg', 'common', 1, 1, 1, 25, { legs: 1 }, 'Softens a landing. Wider apart is steadier.', { speedTol: 6 }, 'Steam pistons take more of the hit.'],
  ['claw', 'Claw Foot', 'leg', 'uncommon', 1, 1, 2, 60, { legs: 1, angleTol: 0.06 }, 'Forgives a crooked landing.', { angleTol: 0.06 }, 'Forgives even more.'],
  ['skate', 'Rocket Skate', 'leg', 'rare', 1, 1, 1, 100, { legs: 1 }, 'Too fast but level? You slide to a stop.', { speedTol: 8 }, 'Slides from higher speeds.', 'skate'],
  ['gecko', 'Gecko Foot', 'leg', 'rare', 1, 1, 2, 105, { legs: 1 }, 'Once a flight, land on bare ground and dig for scrap.', {}, 'Twice a flight.', 'gecko'],
  // Cabins
  ['cot', 'Spare Cot', 'cabin', 'common', 1, 1, 2, 30, { seats: 1 }, 'Room for one more.', { armor: 1 }, 'Warm walls: one free hit each flight.'],
  ['bunks', 'Bunk Car', 'cabin', 'uncommon', 2, 1, 3, 65, { seats: 3 }, 'Room for three.', { scrapX: 1.2 }, 'Grateful people tip better.'],
  ['diner', 'Diner Booth', 'cabin', 'rare', 2, 1, 4, 100, { seats: 2 }, 'Everyone you pick up fills the tank by 20.', {}, 'By 40 instead.', 'diner'],
  // Weapons fire on their own. Your flame is always a weapon
  ['arc', 'Arc Lamp', 'weapon', 'common', 1, 1, 2, 50, {}, 'Zaps the nearest Hush.', {}, 'Zaps twice as often.', 'arc'],
  ['rivet', 'Rivet Gun', 'weapon', 'uncommon', 1, 1, 3, 75, {}, 'Fires forward, slow and heavy.', {}, 'Rivets go through.', 'rivet'],
  ['bees', 'Brass Bees', 'weapon', 'rare', 1, 1, 2, 115, {}, 'Two clockwork bees block shots and sting.', {}, 'Four bees.', 'bees'],
  ['tesla', 'Chain Coil', 'weapon', 'rare', 1, 2, 4, 120, {}, 'Lightning that jumps between Hush.', {}, 'Jumps three more times.', 'tesla'],
  ['bell', 'Dinner Bell', 'weapon', 'epic', 1, 1, 4, 155, {}, 'Every landing rings out and hurts everything near.', {}, 'Rings on a perfect landing twice.', 'bell'],
  // Armor
  ['plate', 'Boiler Plate', 'armor', 'common', 1, 1, 3, 40, { armor: 1 }, 'One free hit each flight.', { speedTol: 4 }, 'Shrugs off harder landings.'],
  ['bubble', 'Bubble Wrap', 'armor', 'rare', 1, 1, 1, 95, { windX: 1.15 }, 'Once a flight, a crash becomes a bounce.', {}, 'Twice a flight.', 'bubble'],
  ['deflector', 'Lodestone', 'armor', 'uncommon', 1, 1, 2, 70, {}, 'Shots curve away from you.', {}, 'And back at whoever fired.', 'deflector'],
  // Utility
  ['gyro', 'Gyroscope', 'utility', 'common', 1, 1, 1, 35, { turnX: 1.25, angleTol: 0.03 }, 'Turns quicker and sits straighter.', { turnX: 1.2 }, 'Quicker still.'],
  ['fins', 'Tail Fins', 'utility', 'common', 1, 1, 1, 30, { windX: 0.6 }, 'Wind pushes you less.', { turnX: 1.15 }, 'Also turns quicker.'],
  ['sextant', 'Sextant', 'utility', 'common', 1, 1, 1, 35, {}, 'Draws the path you are about to fall.', { scrapX: 1.15 }, 'Also finds more scrap.', 'sextant'],
  ['magnet', 'Junk Magnet', 'utility', 'uncommon', 1, 1, 2, 60, { scrapX: 1.15 }, 'Pulls scrap in from far off.', { scrapX: 1.15 }, 'And finds more of it.', 'magnet'],
  ['winch', 'Pad Winch', 'utility', 'uncommon', 1, 1, 2, 70, {}, 'Close to a pad, it reels you to the middle.', {}, 'Reels from twice as far.', 'winch'],
  ['radio', 'Tin Radio', 'utility', 'rare', 1, 1, 1, 90, {}, 'Your co-pilot’s gift counts twice.', { armor: 1 }, 'And they call out danger: one free hit.', 'radio'],
  // Active: you hold one. It replaces Flicker
  ['coil', 'Long Flicker', 'active', 'uncommon', 1, 1, 2, 80, {}, 'Flicker goes twice as far.', {}, 'And burns what you pass through.', 'coil'],
  ['hook', 'Pad Hook', 'active', 'rare', 1, 1, 2, 110, {}, 'Fires a line to the nearest pad and reels you in.', {}, 'Two shots between landings.', 'hook'],
  ['hourglass', 'Cracked Hourglass', 'active', 'epic', 1, 1, 2, 150, {}, 'Three seconds of slow time.', {}, 'Five seconds.', 'hourglass'],
  ['door', 'Side Door', 'active', 'epic', 1, 1, 2, 160, {}, 'Step through the dark and out above the next pad.', {}, 'The door burns Hush as it shuts.', 'door'],
  // Oddities
  ['cheese', 'Cheese Drill', 'oddity', 'uncommon', 1, 1, 2, 65, {}, 'Every landing drills up 15 fuel.', {}, 'Thirty fuel.', 'cheese'],
  ['clock', 'Grandfather Clock', 'oddity', 'epic', 1, 2, 4, 140, {}, 'The Dark starts ten seconds later.', {}, 'Twenty seconds.', 'clock'],
  ['goose', 'Golden Goose', 'oddity', 'epic', 1, 1, 3, 145, {}, 'Lays 8 scrap at every landing.', {}, 'Lays 14.', 'goose'],
  ['phoenix', 'Phoenix Egg', 'oddity', 'legendary', 1, 1, 2, 190, {}, 'Once a run, losing your last light gives one back.', { armor: 1 }, 'Also one free hit each flight.', 'phoenix'],
];
export const PARTS: readonly PartDef[] = ROWS.map(([id, name, cls, rarity, w, h, mass, cost, mods, text, hot, hotText, behavior]) =>
  ({ id, name, class: cls, rarity, w, h, mass, cost, mods, text, hot, hotText, behavior }));
export const PART: Readonly<Record<string, PartDef>> = Object.fromEntries(PARTS.map((p) => [p.id, p]));
```

## Appendix C: `sim/build.ts`

```ts
import { PART } from './parts';
import type { Build, Mods, Placed, ShipStats } from './types';

export const COLS = 5, ROWS = 6, CELL = 10;
/** Proven by bot flights: the same pilot lands every early route anywhere inside these. Never widen them without rerunning that test. */
export const LIMITS = { minTwr: 1.35, maxAccel: 420, turn: [1.4, 5.5], drift: 0.9, speedTol: [44, 96], angleTol: [0.16, 0.5], windX: [0.4, 1.6], minBurn: 2 } as const;

export const STARTER: Build = { parts: [
  { part: 'core', col: 2, row: 2 }, { part: 'tank', col: 1, row: 1 }, { part: 'boiler', col: 2, row: 1 }, { part: 'cot', col: 3, row: 1 },
  { part: 'leg', col: 1, row: 0 }, { part: 'stub', col: 2, row: 0 }, { part: 'leg', col: 3, row: 0 },
] };

/** Four ships to start from. The first is free; stars unlock the rest (section 8). */
export const HULLS: Readonly<Record<string, { name: string; text: string; build: Build }>> = {
  hearthwood: { name: 'Hearthwood', text: 'Built on a porch. Does everything a little.', build: STARTER },
  longhorn: { name: 'Longhorn', text: 'Heavy, tough and thirsty. Leans when it pushes.', build: { parts: [
    { part: 'core', col: 2, row: 2 }, { part: 'tank', col: 1, row: 1 }, { part: 'boiler', col: 2, row: 1 }, { part: 'plate', col: 3, row: 1 },
    { part: 'leg', col: 0, row: 0 }, { part: 'twin', col: 1, row: 0 }, { part: 'leg', col: 3, row: 0 }] } },
  jackrabbit: { name: 'Jackrabbit', text: 'Light and quick, with one seat.', build: { parts: [
    { part: 'core', col: 2, row: 2 }, { part: 'tank', col: 1, row: 1 }, { part: 'gyro', col: 2, row: 1 }, { part: 'fins', col: 3, row: 1 },
    { part: 'leg', col: 1, row: 0 }, { part: 'whisper', col: 2, row: 0 }, { part: 'leg', col: 3, row: 0 }] } },
  espresso: { name: 'Espresso', text: 'Runs hot, serves breakfast. Lopsided.', build: { parts: [
    { part: 'core', col: 2, row: 2 }, { part: 'scoop', col: 1, row: 1 }, { part: 'boiler', col: 2, row: 1 }, { part: 'diner', col: 3, row: 1 },
    { part: 'leg', col: 1, row: 0 }, { part: 'stub', col: 2, row: 0 }, { part: 'leg', col: 3, row: 0 }] } },
};

export function cells(p: Placed): [number, number][] {
  const d = PART[p.part], out: [number, number][] = [];
  for (let x = 0; x < d.w; x++) for (let y = 0; y < d.h; y++) out.push([p.col + x, p.row + y]);
  return out;
}
const key = (x: number, y: number) => y * 10 + x;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const, CORNERS = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
function grid(b: Build): Map<number, number> {
  const m = new Map<number, number>();
  b.parts.forEach((p, i) => cells(p).forEach(([x, y]) => m.set(key(x, y), i)));
  return m;
}

/** Why a ship can't fly, in the words the player sees, or null. */
export function problem(b: Build): string | null {
  const g = new Map<number, number>();
  for (const [i, p] of b.parts.entries()) for (const [x, y] of cells(p)) {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return 'That part is outside the frame.';
    if (g.has(key(x, y))) return 'Two parts are in the same place.';
    g.set(key(x, y), i);
  }
  const has = (c: string) => b.parts.filter((p) => PART[p.part].class === c);
  if (b.parts.filter((p) => p.part === 'core').length !== 1) return 'A ship needs its Bell.';
  if (!has('engine').length) return 'A ship needs an engine.';
  if (has('active').length > 1) return 'Only one active part fits.';
  for (const p of b.parts) if (['engine', 'leg'].includes(PART[p.part].class)) for (const [x] of cells(p)) for (let y = p.row - 1; y >= 0; y--) if (g.has(key(x, y))) return `Nothing can sit below the ${PART[p.part].name}.`;
  const seen = new Set<number>([b.parts.findIndex((p) => p.part === 'core')]);
  for (const i of seen) for (const [x, y] of cells(b.parts[i])) for (const [dx, dy] of SIDES) { const n = x + dx < 0 || x + dx >= COLS ? undefined : g.get(key(x + dx, y + dy)); if (n !== undefined) seen.add(n); }
  return seen.size === b.parts.length ? null : 'Every part has to connect to the Bell.';
}

export function computeStats(b: Build): ShipStats {
  const g = grid(b), hot = b.parts.map(() => false);
  b.parts.forEach((p, i) => {
    if (PART[p.part].class !== 'boiler' || p.broken) return;
    for (const [x, y] of cells(p)) for (const [dx, dy] of p.part === 'star-boiler' ? [...SIDES, ...CORNERS] : SIDES) {
      const n = x + dx < 0 || x + dx >= COLS ? undefined : g.get(key(x + dx, y + dy));
      if (n !== undefined && n !== i && PART[b.parts[n].part].hot) hot[n] = true;
    }
  });
  const sum = { thrust: 0, burn: 0, fuel: 0, regen: 0, seats: 0, legs: 0, speedTol: 0, angleTol: 0, armor: 0, turnX: 1, windX: 1, plumeX: 1, scrapX: 1 };
  let mass = 0, mx = 0, my = 0, tx = 0; const behaviors: string[] = [], legX: number[] = [], all = b.parts.flatMap(cells), low = Math.min(...all.map(([, y]) => y));
  b.parts.forEach((p, i) => {
    const d = PART[p.part], cx = p.col + d.w / 2, cy = p.row + d.h / 2;
    mass += d.mass; mx += d.mass * cx; my += d.mass * cy;
    if (p.broken && p.part !== 'core') { if (d.class === 'engine') { sum.thrust += (d.mods.thrust ?? 0) * 0.5; sum.burn += d.mods.burn ?? 0; tx += (d.mods.thrust ?? 0) * 0.5 * cx; } return; } // a broken engine limps
    const list: Mods[] = hot[i] && d.hot ? [d.mods, d.hot] : [d.mods];
    if (d.class === 'leg' && p.row > low) return; // something hangs lower, so this foot never touches
    for (const m of list) for (const k of Object.keys(m) as (keyof Mods)[]) { if (k.endsWith('X')) sum[k] *= m[k]!; else sum[k] += m[k]!; if (k === 'thrust') tx += m.thrust! * cx; }
    if (d.class === 'leg') legX.push(p.col);
    if (d.behavior) behaviors.push(hot[i] ? `${d.behavior}+` : d.behavior);
  });
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v)), cx = mx / mass, stance = legX.length > 1 ? Math.max(...legX) - Math.min(...legX) : 0;
  return {
    mass, thrust: sum.thrust, burn: Math.max(LIMITS.minBurn, sum.burn), maxFuel: sum.fuel, regen: sum.regen, seats: sum.seats,
    turn: clamp(3.6 * Math.sqrt(16 / mass) * sum.turnX, ...LIMITS.turn), drift: clamp((cx - tx / (sum.thrust || 1)) * -0.5, -LIMITS.drift, LIMITS.drift),
    speedTol: clamp(44 + 8 * Math.min(4, sum.legs) + sum.speedTol, ...LIMITS.speedTol), angleTol: clamp(0.16 + 0.06 * stance + sum.angleTol, ...LIMITS.angleTol),
    windX: clamp(sum.windX * Math.sqrt(all.length / 7), ...LIMITS.windX), plumeX: sum.plumeX, scrapX: sum.scrapX, armor: sum.armor,
    feet: (my / mass - low) * CELL, halfWidth: Math.max(...all.map(([x]) => Math.max(Math.abs(x - cx), Math.abs(x + 1 - cx)))) * CELL, hot, behaviors,
  };
}

/** Acceleration under full thrust. The Ember never lets a ship be too heavy to fly. */
export const accel = (s: ShipStats, gravity: number) => Math.min(LIMITS.maxAccel, Math.max(s.thrust / s.mass, gravity * LIMITS.minTwr));
```
