---
title: The Kaprekar Census
date: 2026-11-20
kind: simulation
summary: Kaprekar's routine — sort a number's digits descending and ascending, subtract, repeat — walked for every number from 2 to 6 digits wide, all 1,111,110 of them. Four digits always lands on 6174 in at most 7 steps; five digits has no fixed point at all, only cycles; and the width-4 step histogram is bimodal, with a second mass piled at the maximum.
file: /projects/kaprekar.html
image: /images/projects/kaprekar.png
imageAlt: "Streams of light merging downward like a river system into one glowing number, 6174, with a marble rolling down one of them."
guide:
  question: "Why do these numbers all end up at 6174?"
  idea: "Take four digits. Put them biggest first, then smallest first, and subtract. Keep doing that and you land on 6174 within seven steps, unless all four digits are the same."
  try:
    - "Type a year, press \"Walk it\" and follow the marble down."
    - "Press \"Surprise me\" to drop in another one."
    - "Switch digits to 5, where the water ends in loops instead of one number."
  notice: "Thousands of numbers, and every stream runs into the same pool."
---

The routine is one subtraction: digits sorted big-to-small minus digits sorted small-to-big, applied again and again. The page lets you walk any starting number at widths 2 through 6 and watch where it lands — a fixed point, or one of the cycles the census found. Nothing is sampled; every count on the page comes from walking all 10^w numbers at that width and recording every ending.

Four predictions were sealed before the run: 6174 reached in at most 7 steps, 495 in at most 6, width 2 holding a single 5-cycle, and width 5 having no fixed point. All four held, verified by two independent walking routes that agreed everywhere. The finding that earned the page is the width-4 histogram: a first hump at 3 steps, a dip at 4, then a second mass at the 7-step maximum — the routine has two distinct ways of being slow, and the census is what makes that visible.
