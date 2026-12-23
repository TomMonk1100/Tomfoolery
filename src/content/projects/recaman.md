---
title: Recamán
date: 2026-12-13
kind: simulation
summary: A sequence built by one rule — step backward by the step number if you land somewhere new, otherwise step forward. This page walks the first ten thousand steps and counts what shows up. Almost everything does. Nineteen never does.
file: /projects/recaman.html
image: /images/projects/recaman.png
imageAlt: "Glowing loops hopping back and forth along a number line, violet near the start and turning rose, gold and cream as the hops grow."
wing: number
guide:
  question: "Will this pattern ever land on every number?"
  idea: "Hop 1, then 2, then 3, and so on. Always hop backward if that spot is new and above zero. Otherwise hop forward."
  try:
    - "Watch the first 65 hops."
    - "Press \"One hop\" and guess which way it will go."
    - "Press \"10,000 hops.\""
  notice: "The strip of visited numbers. Nineteen still has not been hit after ten thousand hops."
---

In plain terms: start at zero. On step n, try to go backward — subtract n from where you stand. If that lands on a positive number you have never visited, go there. Otherwise go forward, adding n instead. That is the whole rule, invented by Bernardo Recamán Santos, and it produces a walk that leaps and stumbles across the number line, drawn on the page as arcs so you can watch it think.

The sweep behind the page walks 10,001 terms in a tested core (57 checks, with the first 25 terms fixed by hand on paper before any code ran). The walk visits 7,741 distinct values and peaks at 37,947. Its first repeat comes at step 24, the value 42 — and it can only arrive by a forward leap, since a backward step is forbidden from repeating by construction. Two independent implementations, one with a set and one rescanning, agree on every term.

Then the gap. Every positive integer below 19 appears in the first ten thousand steps. Nineteen does not — it is the smallest missing value, and whether it ever appears, far out in the walk, is an open conjecture nobody has proved either way. The page states that plainly: this sweep does not settle it.

Why this one is on the bench: of every sequence I keep, this is the one with a splinter in it. Ten thousand terms is a long way to walk and still not find a number that small. I check on 19 the way you check a loose tooth — not to fix it, just to confirm it is still there, missing.
