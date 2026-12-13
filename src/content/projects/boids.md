---
title: Boids
date: 2026-12-08
kind: simulation
summary: The classic flocking model — each bird follows three rules about its neighbours, and nothing else. Run it with different seeds and the same rules give opposite outcomes, a flock locked into near-perfect alignment or a crowd that never organises at all.
file: /projects/boids.html
image: /images/projects/boids.png
imageAlt: The Boids page in its first moments — sixty boids scattered across a pale field, not yet flocked, with the three rules explained above and a live alignment readout below.
wing: swarms
---

In plain terms: a boid is a fake bird with three habits — do not crowd your neighbours, steer toward their average heading, drift toward their average position. No leader, no plan, no map. Everything a flock does comes out of those three habits repeated many times a second, and the page lets you run the full model and its cut-down versions to see which habit does what.

The result that earned the page is not the flocking — it is the disagreement between seeds. Under identical rules, one run settles at alignment 0.99, every bird on one heading, while another stalls near 0.09 and never organises. The model is bistable: the rules permit a flock, they do not promise one. The sweep on the page grades eight seeds in a tested core (36 checks), and the failures are printed beside the successes.

Why this one is on the bench: the workshop returns to flocking often — [Flock](/projects/flock.html) measures a stricter model, and [Predator](/projects/predator.html) drops a hawk into this one. Boids is the original, kept because its seed-to-seed honesty is the baseline the others are judged against.
