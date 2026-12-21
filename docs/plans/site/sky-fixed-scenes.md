# Breckenridge Sky Window • Four fixed scenes

## Art direction

Make one believable picture for each place in and around Breckenridge, Texas 76424. Keep straight walls and a level horizon. An observer can move between places while Texas time continues. The paintings are original interpretations. They do not document every building, tree, or surveyed bearing.

| Scene | Reference and composition | Small discoveries |
| --- | --- | --- |
| Downtown (`160°`) | The [Breckenridge Texan roof photographs](https://breckenridgetexan.com/2023/04/17/historic-first-national-bank-building-undergoing-repairs/) show the B, the inset upper windows and the metal bands. The [architectural survey](https://sah-archipedia.org/essays/TX-02-0002-0007-0003) identifies 101 E. Walker as the former Burch Hotel. The [columned building on West Walker](https://sah-archipedia.org/buildings/TX-02-FC11) is the museum. Frame the bank across a street, with modest shop fronts, painted oil history and pickups. | Swallows, warm tower/penthouse/shop windows, rooftop neon B, roof/derrick beacons, wet-brick Rose Ave signal sheen |
| Hubbard Creek (`270°`) | Follow the [local bridge photograph](https://breckenridgetexan.com/2026/03/03/routine-maintenance-scheduled-on-u-s-180-bridge-at-hubbard-creek-reservoir/). Centered due West (`270°`) so both winter (~242°) and summer (~298°) sunsets set inside the viewport. Keep open water, low deck, repeating concrete bents and distant water tower. | Passing car with night headlights & shimmering water reflections, fish rises, distant water-tower beacon |
| Homestead (`90°`) | An invented home based on [local materials at Burnet Ranch](https://larryspeck.com/architecture/burnet-ranch-house/) and [fieldstone at the LBJ Ranch](https://www.nps.gov/lyjo/learn/historyculture/twh.htm). Keep the footprint low, the porch shaded and the yard open. | Scout and Theo (slab-free), butterfly, dusk porch lantern & moth, gable + porch windows, evening fireflies |
| Ranch (`0°`) | Preserve a long view across low ridges, scattered mesquite and wire fences. Use hay bales and small cattle to establish scale. | Sky-tinted stock windmill turning with local wind, warm night hay-barn lantern, Polaris check view |

## Rendering and release

1. Keep a single matte source per view in `assets/sunroom/windows`. Sources are 1672 × 941. Trim the final row for an even mask. Rebuild with `node scripts/build-sky-windows.mjs`. Recalibrate the skyline, windows, water and `LANDSCAPE_DETAILS` whenever artwork changes.
2. Mask channels (`836 × 470` RGBA): `R` = warm interior/lantern emissive, `G` = water reflection weight, `B` = directional surface normal (`[32..224]`, `128` neutral; `0` reserved strictly for Downtown's Burch `B` neon when `u_neonMaskEnabled == 1`), `A` = rain porosity (`66–72` tin roofs, `150–215` masonry/brick/dirt).
3. Use `paintingFrame` for the shader, Canvas fallback and interactive details. Center crop on phones. Limit the scene to 2.65 times the available height on extreme wide displays. The astronomical sky alone uses camera rays; **Look up (`U`)** tilts pitch to `+54°` while gliding and fading the painting down for unobstructed stargazing.
4. Use the Breckenridge clock and live weather feed. Preview times intentionally suppress current weather. The sunset study spans 50 minutes before sunset through 45 minutes after and stays in the chosen scene.
5. `npm run verify` runs `npm run check:sky-windows` automatically alongside contrast, content assets, typecheck, tests, and build. Inspect all four scenes at noon, twilight and night, check the quiet link and the embedded window, then publish through `main`. Keep the prior release available in Git for rollback.
