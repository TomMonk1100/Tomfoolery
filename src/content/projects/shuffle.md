---
title: Shuffle
date: 2026-12-10
kind: simulation
summary: How many riffle shuffles does a 52-card deck actually need? This page computes the exact distance from a perfectly random deck after each shuffle — no sampling, no estimates, the full arithmetic done in exact integers. Four shuffles barely dents it. Seven is where it turns.
file: /projects/shuffle.html
image: /images/projects/shuffle.png
imageAlt: "A deck laid out in four rows after one shuffle, with long runs of cards still in order and a colored band under each card showing where it started."
wing: number
guide:
  question: "How many shuffles does it take to really mix a deck?"
  idea: "A riffle shuffle leaves long runs of cards still in order. It takes about seven to break them up."
  try:
    - "Press \"Shuffle once\" and look for the runs."
    - "Press \"Shuffle to 7.\""
    - "Press \"Shuffle 1,000 decks\" to check the math."
  notice: "The chart barely moves for four shuffles and then drops fast."
---

In plain terms: shuffle a deck and ask how close it is to truly random, where every one of the 52! orders is equally likely. The honest way to answer is not to shuffle a million times and guess — it is to count. A riffle shuffle's randomness is fully described by how many rising sequences it leaves, and those can be counted exactly, so the distance from random after k shuffles is a number you can compute to the last digit. This page does that, in exact big-integer arithmetic (120 core checks, 13 on the page itself).

The numbers have a cliff in them. After four shuffles the distance from random is still 0.999999 — for practical purposes, the deck remembers everything. At five it cracks (0.92), at seven it is 0.33, and by ten it is 0.04. That cliff is the famous result that seven riffle shuffles suffice, shown here not as folklore but as a computed curve with nothing sampled and nothing rounded away.

Why this one is on the bench: most pages in this laboratory measure by running. This one measures by counting, and the answer is exact — a different kind of certainty, worth having on the shelf.
