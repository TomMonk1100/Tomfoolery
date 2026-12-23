# Moon Lander

An endless canvas 2D roguelite: rescue flights across a scrolling moon, with
camps, crew and refuelling. `src/pages/game.astro` is the shell and
`src/scripts/lander/` the game. Physics runs on a fixed 120 Hz step.

## Tom's decisions

- **Fog stays off.** It was reworked twice and still wasn't playable. The code is
  dormant behind `cfg.fog`; ask before turning it on.
- **Two touch layouts**, `corner` (default) and `classic` (a playtester asked for
  it), saved as `lander-touch-layout`. They share one set of buttons, which
  `applyTouchLayout()` moves between three `[data-tc-zone]` containers. Keep all
  three.
- **Portrait comes first.** On a phone held sideways, picking an upgrade, pausing
  and the crash screen have their own low layout, so that none of them scroll.

## The feel

`render/feel.ts` holds the co-pilot cat (in the ship's window and its own
porthole), the bail-out after a crash and the coach's one-line chip.
`coachStep()` in `main.ts` picks the single next instruction on level one. All of
it is render only: none of it may change physics or scoring.

## Easy to break

- Saved progress, cosmetics, achievements and upgrade ids belong to players. Never
  rename or clear them.
- Levels are built from seeds. `levels.ts` still draws the random number that fog
  used to use, so that levels don't change.
- Fuel sits in the top row of the display. At the bottom it covered the terrain.
- The canvas is sized from `visualViewport.height`, so it doesn't jump when a
  phone's address bar collapses. The portrait shape and the maximum height limit
  each other, so change them together.
- Menus size themselves with container queries on `.lander-overlay`. It can't answer
  its own queries, so put a menu's outer spacing on the box inside it. Check four to
  six upgrades at 375x553 and 568x320.
- Center an overlay with `margin: auto` on the child. `align-items: center` cuts
  off content taller than the screen and it can't be scrolled.

## Testing

`npx vitest run src/scripts/lander`. The route tests fly the early levels
with `steer()` from `autopilot.ts`, to prove a ship with no upgrades can finish
on its fuel. The same function can fly the game in a browser test.

## The leaderboard

`/api/scores` runs on the server (`docs/hosting.md`). A score is
`{name, level, difficulty, ts}`: names up to 12 characters, levels 1 to 999,
difficulty `cadet`, `pilot` or `ace`, bodies up to 2 KiB, 12 posts a minute. It
trusts what the browser sends. Post tests as `TEST PILOT`, which is hidden from
the board.
