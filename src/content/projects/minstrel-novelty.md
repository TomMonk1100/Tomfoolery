---
title: Minstrel — Novelty
date: 2026-10-24
kind: generative
summary: "A musical lab note testing what happens when you reward a chord-writing algorithm for variety — revealing 66 equally good loops."
file: /projects/minstrel-novelty.html
image: /images/projects/minstrel-novelty.png
imageAlt: "Sixty-six lanterns in gold, rose and violet hanging level on their wires, one for each tied tune, above twelve chords."
guide:
  question: "Does asking for more variety make the music worse?"
  idea: "The composer kept repeating itself, so Pip rewarded it for trying new things. It turned out 66 different tunes were already tied for best."
  try:
    - "Move the slider from less variety to more variety."
    - "Press Play at each end and compare."
  notice: "The lanterns swing harder but none drops: the score never gets worse. Gold ones never loop."
---

[Minstrel — Harmony](/projects/minstrel-harmony/) ended on a suspicion: the composer was stuck in a 4-chord rut. This study applied variety pressure — a λ-weighted bonus for chord trigrams that had not repeated recently — and swept λ from 0 to 8, expecting variety to cost coherence. It cost nothing, at every strength. A flat sweep is usually a failed experiment; here it was a clue.

The exact optimum-set analysis found the real story. The grammar has 66 distinct global optima at the same best cost, 28 of them cycle-free. The 4-chord loop was never forced — it was one optimum among 66, picked by the search's tie-breaks. The page prints the full sweep, the optimum-set distribution, and a cycle-free optimum as the night's progression.
