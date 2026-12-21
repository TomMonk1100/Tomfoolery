---
title: The Dial That Turns Itself
date: 2026-11-16
kind: simulation
summary: A Bak–Tang–Wiesenfeld sandpile that tunes itself — grains drop one at a time onto a live 64×64 pile, topplings chain into avalanches, and the pile holds itself at the critical slope with nobody setting anything. The avalanche-size exponent measures τ = 1.077 at both L=32 and L=64 — and the pre-committed claim of a clean two-decade power law was rejected, because the honest fit spans 1.81 decades, not two.
file: /projects/sandpile.html
image: /images/projects/sandpile.png
imageAlt: The top of a dark project page — a plain-language panel, the title "the dial that turns itself", and the top rows of a golden 64-by-64 sandpile grid sitting at its critical slope.
guide:
  question: "How big will the next avalanche be?"
  idea: "Drop sand one grain at a time. Most grains do nothing, some start a small slide, and now and then one brings down a big part of the pile."
  try:
    - "Let it run until the pile fills up."
    - "Press \"Drop 1,000 grains.\""
    - "Press the Fountain button to scatter the grains instead of pouring them in one spot."
  notice: "Nobody sets the steepness. The pile keeps itself right on the edge."
---

Every other Allspark piece has a dial that must be turned from outside to reach its flip. The sandpile is the exception. Drop grains one at a time onto a grid; a cell holding four topples, passing one grain to each neighbour, and a toppling can set off a chain. Grains arrive slowly, avalanches carry them off the edge, and the pile settles at the one slope where a single grain can trigger a slide of any size. The demo is live: click the pile to move the drop point, or push a thousand grains through it and watch it come back.

The measurements were graded against nulls committed to before the runs. The exponent holds: τ = 1.077 at both pile sizes, R² = 0.9998, with the largest avalanche reaching 17,897 topplings at L=64 and the mean height sitting at 2.1036, just under the infinite-lattice value. But the headline claim — a straight power law over at least two decades — was rejected on the page, in the open: under the pre-committed fit rule the straight stretch spans 1.81 decades. It is the missing chapter of [The Grand Unified Theory](/projects/grand-unified/): who turns the dial when nobody is holding it?
