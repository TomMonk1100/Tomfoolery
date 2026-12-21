---
title: Percolation
date: 2026-11-02
kind: simulation
summary: "Pour water across random open and blocked tiles and watch for the sudden tipping point where a path breaks all the way through."
file: /projects/perc.html
image: /images/projects/perc.png
imageAlt: "Water filling the gaps between brown stone tiles, with a gold line marking a shortest way down through them."
guide:
  question: "When does water find a way through?"
  idea: "Water falls on ground made of open and blocked tiles. With a few open tiles it gets stuck, and at around 59 percent it can suddenly reach the bottom."
  try:
    - "Press \"Mostly blocked,\" then \"Tipping point,\" then \"Wide open.\""
    - "Press \"New ground\" at the tipping point a few times."
    - "Set the grid size to 80 for a sharper change."
  notice: "The gold line. It is one of the shortest ways through."
---

Each cell of a square lattice is filled with probability p. Clusters are filled cells joined by edges, and the lattice percolates when one cluster touches both the top and bottom rows — with a gold line marking one of the shortest ways through. Nothing is hand-placed; the spanning cluster either emerges or it doesn't. Drag the slider and press New ground until the water gets from the top edge to the bottom, then notice how suddenly it happens. The ground is held while the slider moves — only New ground rolls a new one — and a size control offers exactly the three measured sizes, N = 20, 40 and 80.

The sweep behind the page tested two claims separately. The transition does sharpen with size — the p25–p75 width narrows from 0.0667 to 0.0422 between N=20 and N=80. The threshold's location, though, is already at the literature value within noise at every size, and the test honestly cannot resolve movement smaller than its own error bars. Both readings are printed on the page, including the one that came back null.
