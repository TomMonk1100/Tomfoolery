---
title: Predator
date: 2026-12-09
kind: simulation
summary: Sixty flocking prey and one hawk. Before the hawk arrives the flock is loose and disorganised — the moment it attacks, the survivors snap into near-perfect alignment. Fear is the best organiser the flock has.
file: /projects/predator.html
image: /images/projects/predator.png
imageAlt: "A pale hawk swooping through a dusk sky as pink and blue birds scatter away from it."
wing: swarms
guide:
  question: "Does danger make a flock more organized?"
  idea: "Sixty birds are wandering loosely when a hawk shows up. The ones that run from it end up flying in nearly perfect formation."
  try:
    - "Press \"Skip to the hawk.\""
    - "Press \"Birds never notice\" to see the difference fear makes."
  notice: "The agreement score right after the hawk arrives."
---

In plain terms: take the flocking birds from [Boids](/projects/boids/), give them one more rule — run from the hawk — and let a single predator hunt them for 1,500 ticks. The page measures the flock before, during and after each attack: how aligned it is, how many are eaten, and whether it splits.

Left alone, the flock is mediocre — alignment around 0.26 to 0.65 depending on the seed, a loose crowd. The hawk changes it instantly. In the evasion runs the survivors' alignment leaps to 0.996 or higher right after an attack, the tightest order the model ever produces, bought at the price of the 21 to 34 birds the hawk took. Panic, it turns out, is a coordination mechanism: nothing aligns a crowd like a shared direction to run. The core is tested (190 checks) and every seed's toll is printed.

Why this one is on the bench: Boids showed a flock organising for no reason. This one shows what a reason does — and what it costs.
