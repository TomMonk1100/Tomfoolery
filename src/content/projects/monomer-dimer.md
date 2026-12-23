---
title: Monomers — Tilings with Holes
date: 2026-11-21
kind: simulation
summary: "Click squares on a chessboard to punch holes and watch the exact count of domino tilings recalculate live — including the classic impossible corner puzzle."
file: /projects/monomer-dimer.html
image: /images/projects/monomer-dimer.png
imageAlt: "A chessboard with two corners missing, covered in gold and purple dominoes, with a glowing square left uncovered."
guide:
  question: "Can dominoes cover a board with two corners missing?"
  idea: "Every domino covers one light square and one dark square. Remove two of the same color and it can never work out."
  try:
    - "Press \"The classic\" to remove two opposite corners."
    - "Press \"Two corners, opposite colors\" and see the count jump."
    - "Click any squares to punch your own holes."
  notice: "The glowing squares. Those are the ones no domino can reach."
---

A monomer is a single square left uncovered — a hole. This page starts with a full board and lets you click squares to punch holes, with the exact number of tilings of what remains recomputed after every click by a profile DP that treats holes as blocked cells. A colour-balance readout runs beside it: light squares minus dark squares among the cells left over. Every domino covers one of each, so if that balance is not zero the count must be 0, and the page says why in plain language.

The presets carry the finding. The classic — the 8×8 board minus its two opposite corners — counts exactly 0, the famous mutilated chessboard, and the colour readout shows the reason before the counter even runs: 32 of one colour, 30 of the other. Two corners of opposite colours give 2,436,304. The caveat, also on the page: equal balance never promises a tiling exists; it can only prove zero. And the brute-force second counter is exponential, so it only appears on boards up to 5×5 — there it agreed with the DP on every board tested, including 196 for the 5×5 board minus its centre.
