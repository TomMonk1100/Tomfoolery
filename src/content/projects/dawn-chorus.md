---
title: Dawn Chorus
date: 2026-11-21
kind: generative
summary: Four bird songs rebuilt as pure oscillator phrases from published descriptions of their structure alone, with every note drawn as it plays — no recordings, and no frequency claimed as data.
file: /projects/dawn-chorus.html
image: /images/projects/dawn-chorus.png
imageAlt: "Four bird songs drawn as short colored strokes: a robin in blue, a song sparrow in green, a white-throated sparrow in gold and a Carolina wren in purple."
guide:
  question: "Can you recognize a bird from the pattern of its song alone?"
  idea: "These are four real bird songs rebuilt from plain computer beeps. The rhythm and shape are kept and the voice is thrown away."
  try:
    - "Play the Carolina wren and listen for \"teakettle, teakettle.\""
    - "Play the white-throated sparrow for two long whistles and then groups of three."
    - "Press \"Hear all four together.\""
  notice: "Notes light up as they play. Higher on the picture means a higher sound."
---

Four species, chosen because Cornell Lab descriptions state their song structure in words clearly enough to code: the American robin in 2–3-note carolling groups with pauses, the song sparrow opening with clear notes then a trill then a varied tail, the white-throated sparrow whistling pure notes on typically two pitches in the "Old Sam Peabody" triplet pattern, and the Carolina wren repeating a loud three-parted "teakettle" motif. Each card on the page quotes its sourced one-line description, and its sing button renders the modelled phrase through WebAudio oscillators while its notes light up one by one on a shared drawing, higher notes higher up.

The caveat is the point. No numeric pitch range could be sourced from the Cornell or Xeno-canto text descriptions used here, so every frequency in the synth is the synth's choice, labelled as such — only the grouping, repetition, trill and triplet structure comes from the sources named on the page. These are not what the species exactly sound like, and the drawing does not show a real bird. The pure phrase core was gated in Node over 20 seeds per species, 2,296 checks with none failing, for determinism, no overlapping syllables, at most two base pitches for the white-throated sparrow, and at least six rapid syllables in the song sparrow trill.
