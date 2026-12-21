---
title: Fireflies
date: 2026-10-25
kind: simulation
summary: "Watch a meadow of fireflies blinking at their own pace lock into a single shared heartbeat — or fail when they can only see close neighbors."
file: /projects/fireflies.html
image: /images/projects/fireflies.png
imageAlt: Dozens of golden firefly dots at different brightnesses scattered over a dark navy field, some flashing large and bright.
guide:
  question: "How do fireflies end up blinking together?"
  idea: "Every firefly has its own rhythm, and each one drifts a little toward the crowd. If the pull is strong enough, they all land on the same beat."
  try:
    - "Press \"Scattered chaos,\" then \"Locked in unison.\""
    - "Press \"Switch mode\" so each firefly can only see its neighbors."
  notice: "The sync level. Zero means everyone is on their own, and one means a single shared flash."
---

Each firefly carries a phase that advances at its own natural frequency — about one flash per second, with a 12% spread. In global mode every firefly feels the swarm's mean field; in local mode each feels only the neighbours within a short radius. Nothing is hand-synced. Synchrony either emerges from the coupling or it doesn't, and the order parameter r says which — 0 when phases are scattered, 1 when all flash together.

The sweep's honest result: the transition is continuous, not a sharp knee. r sits near the noise floor up to K ≈ 0.7, lifts gently from K ≈ 1.0, and crosses 0.8 only at K = 1.9. At that same strength, local coupling reaches only r = 0.424 — radius neighbours form partial order, not global sync. That local failure is what the next night's piece, [Pulseflies](/projects/pulseflies/), set out to fix with a different mechanism entirely.
