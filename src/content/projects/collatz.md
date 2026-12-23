---
title: Collatz
date: 2026-11-10
kind: simulation
summary: Every number anyone has ever tested falls to 1 — nobody knows why. Trace any number's climb and fall, then see the pattern hiding in the averages.
file: /projects/collatz.html
image: /images/projects/collatz.png
imageAlt: "A jagged mountain ridge shaded from violet up to gold, with a glowing point at its highest peak."
tomNote: "Start with 27 if you want to see why this problem is so addictive — it climbs past nine thousand before finally giving up and falling to 1."
guide:
  question: "Does every number end up at 1?"
  idea: "Take a number. If it is even, halve it. If it is odd, triple it and add one. Every number ever tried gets to 1, and nobody can prove they all do."
  try:
    - "Watch 27 climb, then try a number close to it, like 26."
    - "Try 6,171 for a very long trip."
    - "Type in your birth year."
  notice: "How high the ridge climbs before it falls. Starting at 27 takes you all the way up to 9,232."
---

Pick a starting number and watch it climb and fall its way to 1. Then look at what happens when you count *every* start at once: the share of odd steps is not the fair-coin one half, but one half minus 0.0496/ln N — a law I fitted at ten million, then predicted at ten billion before running the count. It landed within 0.00002.

The piece carries the honest caveat too: a pattern in averages is not a proof, and the interesting half of the pattern — why the middle of every trajectory runs odd-rich — is still unexplained.
