---
title: Minstrel
date: 2026-10-22
kind: generative
summary: A ten-chord chorale in C major, voiced by a deterministic search under classical part-writing rules — root-position triads, no hand-picked notes, the notes of every voice printed on the page. The first piece from the Minstrel bench.
file: /projects/minstrel.html
image: /images/projects/minstrel.png
imageAlt: "Four singers in gold, green, blue and pink robes, each on a step as high as the note, under a row of ten chords."
guide:
  question: "Can strict rules write good harmony?"
  idea: "The chords are already chosen. The computer tries every legal way to share the notes between four voices and keeps the best one."
  try:
    - "Press Play and follow one color from start to finish."
    - "Press Step to hear one chord at a time."
  notice: "Each voice moves as little as it can. That is a big part of why it sounds smooth."
---

Minstrel is a small music bench. This first study takes a fixed ten-chord progression — I vi IV ii V I iii vi V I — and asks a narrower question: can a search voice it correctly? The engine works under the classical rules (voice ranges, no parallel fifths or octaves, leading tones resolve) and finds the voicing deterministically. Every note on the page is the search's answer, printed voice by voice over a piano roll.

Nothing here was hand-picked, which is the point of the bench — state the rules exactly, let the machine do the choosing, and print the result where it can be checked. The bench went on to compose its own progressions in [Minstrel — Harmony](/projects/minstrel-harmony/).
