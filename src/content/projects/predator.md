---
title: Predator
date: 2026-12-09
kind: simulation
summary: One flock, flown twice, with a hawk in only one of the skies. The hawk does not pull the birds together. It scatters them, and the more they scatter, the more of them live.
file: /projects/predator.html
image: /images/projects/predator.png
imageAlt: "Two copies of one flock side by side. On the left a big pale hawk has scattered the birds. On the right, with no hawk, they fly in one tight group."
wing: swarms
guide:
  question: "Does danger make a flock more organized?"
  idea: "No, it breaks the flock up. Each bird flies away from the hawk, and away is a different direction for every bird. Running costs them their formation and saves their lives."
  try:
    - "Watch both skies. They hold the same flock until the hawk shows up."
    - "Press \"Not at all.\" The birds stay in formation and get eaten."
    - "Press \"Terrified.\" The flock falls apart and most of it lives."
  notice: "The two numbers under the hawk's sky. When the birds are more scared, fewer fly together and more survive."
---

In plain terms: take the flocking birds from [Boids](/projects/boids/), give them one more rule, which is to fly away from the hawk, and let a single hawk hunt them for 500 steps. Then run the same flock again with no hawk and compare the two at the same moments.

An earlier version of this page said the opposite, that fear snaps a flock into formation. It was wrong. It compared each flock with its own past, and these flocks line up as time goes on whether or not anything is chasing them. Against an undisturbed twin, across 200 flocks, the hunted birds were less aligned: 76% on average during the hunt, against 88%. The hunted twin was the messier one in 171 of the 200 pairs.

What fear does buy is survival. Birds that ignore the hawk hold their formation and nearly all of them are eaten, leaving none alive in 177 of 200 flocks. Turn up the urge to flee, and nothing else, and formation drops while the number left alive climbs from 0 to 14 to 32 to 53 out of 60.

There is one exception worth knowing. In the 24 flocks that were still a mess when the hawk arrived, being hunted left them neater about as often as not. A hawk can gather a crowd that had no order to lose.

Why this one is on the bench: Boids showed a flock organizing for no reason. This one shows what the order costs when there is a reason to break it.
