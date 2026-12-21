---
title: Boids
date: 2026-12-08
kind: simulation
summary: The classic flocking model — each bird follows three rules about its neighbours, and nothing else. Run it with different seeds and the same rules give opposite outcomes, a flock locked into near-perfect alignment or a crowd that never organises at all.
file: /projects/boids.html
image: /images/projects/boids.png
imageAlt: "A flock of yellow-green birds bunched into a curving V against a dusk sky."
wing: swarms
guide:
  question: "How does a flock stay together with no leader?"
  idea: "Each bird only does three things: copy its neighbors' direction, stay close, and keep from bumping. That is enough to make a flock."
  try:
    - "Press \"Stop copying direction\" and watch it fall apart."
    - "Press \"All three habits\" to bring it back."
    - "Press \"Scatter a new crowd\" a few times, because not every crowd becomes a flock."
  notice: "The percentage beside the birds. It climbs as they start to agree on a direction."
---

In plain terms: a boid is a fake bird with three habits — do not crowd your neighbours, steer toward their average heading, drift toward their average position. No leader, no plan, no map. Everything a flock does comes out of those three habits repeated many times a second, and the page lets you run the full model and its cut-down versions to see which habit does what.

The result that earned the page is not the flocking — it is the disagreement between seeds. Under identical rules, one run settles at alignment 0.99, every bird on one heading, while another stalls near 0.09 and never organises. The model is bistable: the rules permit a flock, they do not promise one. The sweep on the page grades eight seeds in a tested core (36 checks), and the failures are printed beside the successes.

Why this one is on the bench: the workshop returns to flocking often — [Flock](/projects/flock/) measures a stricter model, and [Predator](/projects/predator/) drops a hawk into this one. Boids is the original, kept because its seed-to-seed honesty is the baseline the others are judged against.
