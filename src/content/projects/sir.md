---
title: The One Threshold
date: 2026-11-16
kind: simulation
summary: An SIR outbreak on a 60×60 grid, where an infected cell can only reach its four neighbours. Well-mixed theory puts the epidemic threshold at R₀ = 1; the grid's takeoff actually crosses at R₀ ≈ 1.70 on the 60×60 fine sweep and climbs with grid size toward the percolation prediction of 2. At R₀ = 1.4 the formula promises half the grid burns — the grid measured 0.0122. Above the line the sign flips — at R₀ = 3.0 the grid sweeps cleaner than mixing does.
file: /projects/sir.html
image: /images/projects/sir.png
imageAlt: "A town seen from above at night, where a ring of brightly lit sick houses spreads outward and leaves violet roofs behind it."
guide:
  question: "How catchy does something have to be before it spreads?"
  idea: "Each house is one person, and a sick one can only pass it to the four next door. Below a certain point the outbreak fizzles, and above it the whole town catches it."
  try:
    - "Set the R₀ slider near 1.4 and press \"New outbreak\". The lights soon go out."
    - "Set it near 2.6 and watch the lit houses sweep the town."
  notice: "The basic formula says the tipping point is 1. On a grid it is closer to 1.7, because neighbors run out of new people to infect."
---

Each cell is susceptible, infected, or recovered. An infected cell tries to pass it to each of its four neighbours for exactly four steps, then recovers immune. The dial is R₀ — the expected number of new cases one case makes in a fully susceptible grid — and the core derives the per-contact probability from it exactly; nothing else is tuned. Run the slider below 1 and the spark dies in a corner; run it high and a glowing front crosses the town and leaves violet roofs behind it.

The finding is the disagreement. Local saturation starves the wave near the line: a case keeps wasting attempts on neighbours already infected or already recovered, so at R₀ = 1.4 — where the well-mixed final-size formula promises 0.5110 of the population — the grid reached 0.0122, with a 2% takeoff rate. The takeoff crossing climbs with size in the coarse size check (24 outbreaks per point on a 0.2-wide R₀ grid): below 1.6 at 30×30, 1.73 at 60×60, 1.88 at 120×120. The finer 60×60 sweep (48 outbreaks per point) puts that same crossing at 1.6966, about 1.70 — the 0.03 gap is the coarse grid's resolution, not a disagreement. The climb points toward 2, where the percolation argument puts the infinite-size limit, because a lattice outbreak's final size is a [percolation](/projects/perc/) cluster, and square-lattice bond percolation turns on at transmissibility 1/2. Three finite sizes suggest that climb; they do not establish it. Two thresholds, both honestly labelled, and the space between them is the piece.
