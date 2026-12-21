---
title: The Flock Flip
date: 2026-11-16
kind: simulation
summary: "Three hundred birds simply steer toward their neighbors. Drag distraction down to watch one unified flock snap into shape out of chaos."
file: /projects/flock.html
image: /images/projects/flock.png
imageAlt: A dark canvas filled with one flock — hundreds of small green triangles, all pointing the same way and flowing together, under the title "the flock flip". The readout says phi = 0.966 at eta = 0.50, below the measured flip at 1.648.
guide:
  question: "How much distraction can a flock take?"
  idea: "Three hundred birds each try to face the way their neighbors face, but something keeps nudging them off course. Turn down the nudging and a flock appears."
  try:
    - "Press \"Milling crowd,\" then \"One tight flock.\""
    - "Drag the dial slowly through the middle to find the changeover."
  notice: "Color shows which way each bird is facing. One color means one flock."
---

The rule set fits in one breath: each agent flies at constant speed, steers toward the mean heading of the neighbours within radius 1, then takes a random shove drawn from a window of width η. The order parameter φ is 0 when headings cancel and 1 when all 300 point the same way, and colour on the canvas is heading — so order is visible: a milling rainbow, or one colour flowing. The live demo runs the same N = 300 the sweep measured, not a smaller illustration size.

The sweep put the φ = 0.5 crossing at η_c = 1.648, interpolated between measured points. What it did not find is a cliff: the descent runs over a broad shoulder, the seed spread peaks right at the flip, and a formed flock is somewhat harder to melt than an unformed one is to assemble — at η = 2.0 an aligned start holds φ = 0.383 against a scattered start's 0.285. [Fireflies](/projects/fireflies/) synchronised in time; this is the same question asked in direction, and its honest answer is a flip that exists but refuses to be sharp at this size.
