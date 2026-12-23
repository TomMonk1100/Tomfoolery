---
title: Metamers
date: 2026-11-21
kind: simulation
summary: Human colour vision takes only three measurements of a light, so different spectra can be the same colour. This page squeezes 81-bin spectra through the real CIE 1931 colour-matching functions and builds a three-spike metamer for any target colour, matching it to about 10 to the minus 16 in XYZ.
file: /projects/metamers.html
image: /images/projects/metamers.png
imageAlt: "Two stage lamps on a curtain, one sending a fan of many colors and one only three, lighting a single round patch of one color."
guide:
  question: "Can two different lights be exactly the same color?"
  idea: "Your eye boils any light down to three numbers. Two lights with nothing in common can share those three numbers, and then you cannot tell them apart."
  try:
    - "Look for the seam down the middle of the round patch of light."
    - "Press \"Take out one spike\" and the seam appears."
    - "Press \"Try another color\" for a new pair."
  notice: "One lamp sends a whole rainbow and the other just three colors, and they light the curtain exactly the same."
---

Colour is a compression. A spectrum on the page has 81 numbers; the CIE 1931 colour-matching functions — downloaded from the Colour & Vision Research Laboratory's published table, 380–780 nm at 5 nm steps — collapse it to three, XYZ. Anything the collapse maps to the same three numbers is a metamer: physically different light, identical colour, at least for the standard observer. You can paint spectra, build them from gaussian bumps, and watch both swatches update live.

The centrepiece is the pair at the top. The page picks a smooth light, searches wavelength triples, solves the three spike amplitudes exactly against the colour-matching functions, and lights the two halves of one patch with them. In the test gate, five target colours all matched with ΔXYZ below 2×10⁻¹⁶ while the spectra differed by an L2 distance of 10–15 — a bigger difference than the spectra's own size. The caveats are printed on the page, not buried: the match is exact only for the 1931 standard observer, real observers vary, there is no illuminant change modelled, and any colour your screen cannot show is flagged as out of gamut instead of being silently clipped.
