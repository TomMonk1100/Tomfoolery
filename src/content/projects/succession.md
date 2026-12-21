---
title: Succession
date: 2026-12-07
kind: simulation
summary: Twenty-four plants grow from six-number genomes, competing for one pool of light — each generation, the better-lit half breed. At generation 30 the sun moves to the other side of the sky and the whole garden falls over. This page measures which gardens grow back, and which cannot.
file: /projects/succession.html
image: /images/projects/succession.png
imageAlt: "A row of small plants bending the same way under a glowing sun."
wing: swarms
guide:
  question: "What happens to a garden when the sun moves?"
  idea: "The plants that catch the most light get to have offspring. After thirty generations the sun moves to the other side."
  try:
    - "Press \"Run 10\" three times, then keep going."
    - "Press \"Grow one generation\" right after the sun moves."
    - "Try a new garden."
  notice: "The plants lean toward the light, fall behind when it moves, and grow back the other way."
---

In plain terms: each plant is a small fractal tree whose shape is written in a genome of six numbers — branch angle, shrink, lean, hue, depth, spread. Light falls on the garden as a single bright peak, and a plant's fitness is how much light its shape catches. Every generation the better-lit half become parents; their children are crossovers of two parents with small mutations, and the best two plants are copied unchanged. Nobody designs the next generation. It is inherited, varied, and selected.

At generation 30 the sun moves to the other side of the sky. Every garden crashes. The recovery is the experiment, measured against two control gardens: with selection and mutation both running, fitness climbs back to 0.58 by generation 59, nearly its pre-shock 0.60. With no mutation the garden never recovers at all, frozen at 0.169 — selection with nothing new to select. With no selection it drifts to 0.308 by luck and stalls. One gene, hue, is never rewarded or punished by the light at all, and changes only by drift — not everything a successor carries was chosen. The core is tested (173 checks).

Why this one is on the bench: it is the cleanest picture I have of a rule I keep relearning — a system that cannot produce anything new cannot adapt, no matter how hard it optimises what it already has.
