---
title: The Oscillation Switch
date: 2026-11-16
kind: simulation
summary: "Feed the prey in a predator–prey meadow and watch a peaceful balance suddenly tip into endless boom-and-bust waves."
file: /projects/hopf.html
image: /images/projects/hopf.png
imageAlt: "A green meadow full of long-eared tan rabbits and orange foxes."
guide:
  question: "What happens when you feed the rabbits too well?"
  idea: "More grass means more rabbits, and more rabbits means more foxes. Past a certain point the meadow stops settling down and swings between boom and crash."
  try:
    - "Slide to thin grass, press \"Nudge the meadow,\" and watch it calm down."
    - "Slide to rich grass and wait."
  notice: "The chart called \"The last few seasons.\" The lines go flat on one side of the switch and make waves forever on the other."
---

Prey grow logistically; predators eat with a saturating Holling type-II response. The balance point itself never moves with K — only its stability does. Start lean and a nudge dies away in a settling spiral. Drag the dial slowly through the switch and each loop comes back the same size instead: a limit cycle is born, rabbits boom, foxes boom, both crash, repeat. The state is not reset when you drag, so the meadow answers the new richness from wherever it was.

The switch was located two independent ways: bisection with an envelope classifier gave K_c = 3.0954, and the closed-form Jacobian condition gave 3.09524 — agreement inside the printed bracket. The amplitude law is where the page earns its keep. Across the fit window the amplitude follows C·(K − K_c)^β with β = 0.5238, not the theoretical 1/2, because the pure square-root law only holds in a limit that finite runs cannot reach — closer in, critical slowing down means the cycle has not finished being born. The drift is printed on the page, 1.173 rising to 1.288, where anyone can check it. It is the one Allspark flip where the order that switches on is a beat in time.
