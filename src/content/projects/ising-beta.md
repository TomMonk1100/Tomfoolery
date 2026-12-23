---
title: Measuring β — the 3D Ising Retest
date: 2026-11-21
kind: simulation
summary: "Drag the tipping-point temperature of a 3D magnet simulation and watch how cleanly real data hugs a classic curve."
file: /projects/ising-beta.html
image: /images/projects/ising-beta.png
imageAlt: "A red horseshoe magnet holding chains of paperclips beside a block of tiny arrows, most of them pointing up."
guide:
  question: "Does a magnet fade away in a predictable way?"
  idea: "Heat a magnet and it loses its strength at one exact temperature. This checks how neatly simulated measurements follow the curve on the way there."
  try:
    - "Slide \"How hot\" all the way up and watch the paperclips drop."
    - "Drag the tipping temperature a little to each side."
    - "Press \"Best estimate\" to come back."
  notice: "A tiny change in that temperature moves the answer, which is why it is hard to measure."
---

Just below its critical temperature, a magnet's strength grows as M ~ t^β, and β is universal — the same for every magnet. Measuring it on a finite lattice is a trap: the lattice rounds the corner near Tc, the rounding bends the curve, and a plain power-law fit reads the bend as a smaller exponent. It returns β = 0.241, confidently wrong. The correction term the theory prescribes, fitted to the same points, returns 0.3495 at L=32 and 0.3478 at L=24.

The retest was run prediction-first: four claims sealed in a dated file, then 96 Wolff-cluster runs across two lattice sizes, then a verdict scored against the seal exactly as written. All four hit. The page is honest about the edges — shift Tc up by one standard error and the L=32 value steps just outside the sealed window, and the corrected fits still carry a registered misfit. The fitter on the page is the real weighted least squares, run live on the measured points, so the numbers move because the fit moves, not because the text says so.
