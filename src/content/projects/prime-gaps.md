---
title: Prime Gaps
date: 2026-11-21
kind: simulation
summary: "Explore the unpredictable spaces between prime numbers across a live 200,000-number window and trace the record-breaking gaps."
file: /projects/prime-gaps.html
image: /images/projects/prime-gaps.png
imageAlt: "A grid of numbers with a few blue squares for primes and a thick gold band of 219 numbers in the middle with none."
guide:
  question: "How far apart can prime numbers get?"
  idea: "A prime can only be divided by 1 and itself. They are everywhere among small numbers and get lonelier as you go up."
  try:
    - "Press \"the longest gap: 220\" to see a huge empty stretch."
    - "Press \"around 1,300\" and see how crowded it used to be."
    - "Click a tall bar to jump to that gap."
  notice: "The gold squares. Every one of those numbers can be divided by something."
---

The census is a segmented sieve run over the whole range to 10⁸, counting every prime and every gap between neighbours — nothing sampled, nothing borrowed from a table. The page keeps that machinery live: point it at any start up to 10⁸ and it sieves a 200,000-wide window in the browser, draws the numbers around the largest gap, and lines up every other gap below it. Below that sits the staircase of the 25 record gaps, each one a stretch of composite numbers longer than any seen before it.

The records are the finding: they climb from the gap of 1 between 2 and 3 to 220 after 47,326,693, and the steps get taller and much farther apart as the range grows — primes really do get lonelier, and the census shows exactly where each new level of lonely was first reached. The honest limit is printed on the page: the census is exact to 10⁸ and silent beyond it.
