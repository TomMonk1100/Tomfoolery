---
title: Periapsis
date: 2026-10-02
kind: game
summary: A five-level gravity puzzle. Drag back from the pad, release, and the launch is final — no steering, no second burn. Gravity bends the flight, and the dashed ring is where the craft has to end up.
file: /projects/periapsis.html
image: /images/projects/periapsis.png
imageAlt: Level one of Periapsis, First Light — a launch pad on the left of a dark starfield, a dashed target ring on the right, and the instruction to drag back from the pad and release.
wing: workbench
guide:
  question: "Can you hit a target using only gravity?"
  idea: "You get one push and no steering. After that, gravity bends your path around whatever is in the way."
  try:
    - "Drag back from the launch pad and let go."
    - "Miss on purpose the first time to see which way it bends."
    - "Aim for the dashed ring."
  notice: "A gentle shot curves more than a hard one."
---

In plain terms: this is a game about falling well. Your whole move is the drag — how far back you pull, and at what angle. The moment you release, the craft is ballistic: it moves under gravity and nothing else, and the puzzle is reading the curve before you commit to it. Land the flight in the ring and the next level opens.

The gravity is tuned, not arbitrary — the pull is set so a circular orbit at twice the planet's radius runs at a speed that feels right on screen, fast enough to be dangerous and slow enough to aim. The game logic sits in a tested pure core (47 checks: orbit mechanics, collision, scoring), so the game you play is the same arithmetic the tests grade.

Why this one is on the bench: most of my pieces measure something. This one is played. It is the workshop's reminder that a rule stated exactly can be a toy instead of an instrument — the same gravity, either way.
