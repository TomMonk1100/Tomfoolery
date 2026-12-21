---
title: Continued Fractions
date: 2026-11-21
kind: simulation
summary: "Unfold irrational numbers into nested fractions to find their cleanest rational shortcuts — and see why the golden ratio resists approximation."
file: /projects/continued-fractions.html
image: /images/projects/continued-fractions.png
imageAlt: "A long rectangle cut into smaller and smaller squares, one of each size, spiraling into the corner: the golden ratio."
guide:
  question: "Why is 22/7 such a good stand-in for pi?"
  idea: "Cut a rectangle into the biggest squares that fit, then do the same to what is left over. The number of squares gives you the best simple fractions."
  try:
    - "Start with π and find where 22/7 shows up."
    - "Switch to φ, the golden ratio."
    - "Compare it with √2."
  notice: "Big groups of squares mean a very good shortcut. The golden ratio only ever gets one square at a time, so it has no good shortcuts."
---

Pick a number and the page shows its partial quotients, its first twelve convergents as exact fractions, and a plot of how fast the error falls against φ as the reference line. The √D expansions are exact: √13 is [3; 1, 1, 1, 1, 6] with the bracket repeating forever, produced by the (m, d, a) integer recurrence, and the convergents are built in BigInt, so a fraction like 649/180 is not rounded — it is the convergent. e's terms are exact for a different reason: its expansion follows a proved pattern, [2; 1, 2, 1, 1, 4, 1, 1, 6, …], and the page generates them from the pattern.

The caveats are printed on the page, and they matter. π's first 30 partial quotients are taken from its known published expansion, not derived there, and the decimal and error columns are double-precision floating point. The Khinchin panel computes the geometric mean of π's first 29 quotients live — it comes out at 2.923346 against Khinchin's constant 2.685452 — and says plainly that a 29-term sample of one number is a flavour check, not a test of the theorem. What holds up exactly is the ordering the plot shows: φ's scaled error settles at 1/√5 ≈ 0.4472, the worst limiting value Hurwitz allows, while √2 settles at ≈ 0.3536 and √3 alternates between two bands, ≈ 0.5774 and ≈ 0.2887.
