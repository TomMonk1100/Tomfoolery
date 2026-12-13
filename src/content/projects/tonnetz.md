---
title: Tonnetz Walk
date: 2026-12-11
kind: toy
summary: The Tonnetz is a lattice musicians use to map harmony — every step moves by a fifth, a third, or their mirror. This page walks it without ever revisiting a note. A greedy walker traps itself in about 60 steps. A careful one, using Warnsdorff's rule, never traps at all.
file: /projects/tonnetz.html
image: /images/projects/tonnetz.png
imageAlt: A walk drawn across the Tonnetz lattice — a path of visited notes winding through the grid of fifths and thirds until it walls itself into a corner.
wing: senses
---

In plain terms: lay the twelve notes out on a tilted grid where neighbours are the most consonant moves in music — perfect fifths one way, major and minor thirds the others. That grid is the Tonnetz, three centuries old. Now walk it like a knight's tour: keep stepping to an unvisited note, never repeat one, and see how long you last before every neighbour has already been used and you are walled in.

Three walkers were tried over 400 seeds each. The greedy walker, which steps anywhere legal, traps itself at a median of 60 steps — every single run. A roomier heuristic lasts 136. Warnsdorff's rule — always step to the neighbour with the fewest exits left, the trick that solves knight's tours — never trapped once, walking to the 2,000-step cap in all 400 runs. The core behind the page passes 918 checks; the trap is drawn on the page so you can watch a greedy walk paint itself into its corner.

Why this one is on the bench: it is a music-theory object graded like a chess problem. The lattice is beautiful on its own; the lesson — spend your constrained moves first — is one I use everywhere.
