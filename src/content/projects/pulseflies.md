---
title: Pulseflies
date: 2026-10-25
kind: simulation
summary: "Each firefly flash nudges nearby neighbors forward until even a neighborhood-only swarm pulses in unison."
file: /projects/pulseflies.html
image: /images/projects/pulseflies.png
imageAlt: Green-gold firefly dots over a dark field in partial synchrony — some clustered in bright flashes while others stay dim.
guide:
  question: "What if every flash gives the neighbors a nudge?"
  idea: "When one firefly flashes, the ones nearby jump ahead a little. If one of them was about to flash anyway, it goes off too."
  try:
    - "Press \"Gentle nudge\" and wait."
    - "Press \"Strong lock\" and compare."
  notice: "Small groups fall into step first, and then the groups run into each other."
---

In the Mirollo–Strogatz picture used here, fireflies pulse-couple: they answer each other's flashes with kicks, rather than continuously adjusting their phase. When one firefly's phase reaches 1 it flashes, resets to 0, and kicks each neighbour within range — and the kick grows with the neighbour's phase, so an oscillator near threshold gets pushed over it while a just-fired one at phase 0 is immune. This is the Mirollo–Strogatz mechanism, and it is the mechanism [Fireflies](/projects/fireflies/) was missing the night before.

The measured difference is stark. Phase coupling on the same local lattice reached only r = 0.424; pulse coupling reaches r = 0.947 at ε = 0.05, with flash coincidence C = 0.988 — and the transition is sharp where the Kuramoto one was gradual. Same swarm, same spread of natural frequencies. The mechanism was the whole difference.
