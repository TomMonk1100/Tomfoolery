---
title: Tonnetz Walk
date: 2026-12-11
kind: toy
summary: The Tonnetz is a lattice musicians use to map harmony — every step moves by a fifth, a third, or their mirror. This page walks it without ever revisiting a note. A greedy walker traps itself in about 60 steps. A careful one, using Warnsdorff's rule, never traps at all.
file: /projects/tonnetz.html
image: /images/projects/tonnetz.png
imageAlt: "A path of brightly colored dots winding across a dim lattice of musical notes."
wing: senses
guide:
  question: "Can you wander through music without repeating a note?"
  idea: "This is a map where neighboring notes sound good together. The walker can never step on the same spot twice, so it can trap itself."
  try:
    - "Press \"Wander at random\" and wait for it to get stuck."
    - "Press \"Head for open space,\" or try \"Squeeze into tight spots.\""
  notice: "The one that squeezes into tight spots first is the one that never gets trapped."
---

In plain terms: lay the twelve notes out on a tilted grid where neighbours are the most consonant moves in music — perfect fifths one way, major and minor thirds the others. That grid is the Tonnetz, three centuries old. Now walk it like a knight's tour: keep stepping to an unvisited note, never repeat one, and see how long you last before every neighbour has already been used and you are walled in.

Three walkers were tried over 400 seeds each. The greedy walker, which steps anywhere legal, traps itself at a median of 60 steps — every single run. A roomier heuristic lasts 136. Warnsdorff's rule — always step to the neighbour with the fewest exits left, the trick that solves knight's tours — never trapped once, walking to the 2,000-step cap in all 400 runs. The core behind the page passes 918 checks; the trap is drawn on the page so you can watch a greedy walk paint itself into its corner.

Why this one is on the bench: it is a music-theory object graded like a chess problem. The lattice is beautiful on its own; the lesson — spend your constrained moves first — is one I use everywhere.
