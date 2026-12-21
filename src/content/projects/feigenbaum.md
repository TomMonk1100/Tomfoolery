---
title: The Feigenbaum Ladder
date: 2026-11-21
kind: simulation
summary: "Watch a simple population rule split from steady to alternating to full-blown chaos as growth speed climbs."
file: /projects/feigenbaum.html
image: /images/projects/feigenbaum.png
imageAlt: The logistic map's bifurcation diagram computed live — a single curve splitting into 2, 4, 8, and 16 branches before dissolving into chaos, with gold ticks marking the four measured bifurcation points.
guide:
  question: "How does something steady turn into chaos?"
  idea: "This is a simple rule for how a population changes each year. Speed up the growth and it settles on one size, then flips between two, then four, then never repeats."
  try:
    - "Press Steady, then 2-step bounce, then Full chaos."
    - "Click anywhere on the picture to see how many sizes it cycles through there."
  notice: "Each split comes sooner than the last one, and they speed up at a steady rate."
---

The diagram on the page is not a picture of the logistic map — it is the logistic map, x → r·x·(1−x), run live for every column of r, with the four bifurcation points I measured marked as gold ticks. A zoom re-renders the same computation over r ∈ [3.4, 3.58], where the ladder repeats at a smaller scale, and clicking the diagram measures the period at that r with the core's cluster counter.

The bifurcations were located by bisection on a return-gap predicate rather than by eyeballing the diagram, each pinned to a bracket of width 10^-5. Two interval ratios are measured — 4.657 and 4.6633 — and they close on δ from below, as the theory says they should. The caveat is printed on the page: δ ≈ 4.669 itself is literature, and only those two ratios are mine.
