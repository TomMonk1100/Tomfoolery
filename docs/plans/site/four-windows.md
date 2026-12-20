# Four Windows, One Sky

## Release plan

Keep one camera, weather feed, astronomical clock and renderer. Replace the continuous terrain with four independent half panoramas. The compass describes the camera direction. The landscapes are illustrations of Breckenridge and the bearings are artistic compositions, not surveyed sightlines.

1. Preserve the previous panorama and its build inputs for rollback. Keep the existing Hubbard Creek painting, water mask and bridge geometry. Register its local midpoint at 290°.
2. Build a single uninterrupted painting for each new location. Compose the ranch around open pasture, the homestead around Scout and Theo, and downtown around the Burch. Key out the paper sky, align light masks and anchor moving subjects in angular coordinates.
3. Fit each view to the available screen. Limit horizontal travel to the available scenery while allowing zoom, overhead viewing and horizon return. Load the next image and mask together before switching. Ignore superseded requests. Use a brief dissolve and respect reduced motion.
4. Make the four places equally accessible on the homepage and in the standalone viewer. Stay keeps one location. Wander changes scenes at twenty minute intervals. Follow the day uses the local clock and solar elevation for dawn, daytime, sunset and night. Preserve preview time and the live weather when moving between places.
5. Check the four manifests, rendered daylight and evening scenes, responsive controls, navigation and fallback. Run site verification and whitespace checks. Stage only sky work. Publish in one commit and check the live page and its assets without triggering another build.

## Artwork and limits

The sources are watercolor illustrations. A 4096 pixel delivery texture is a sampling target, not a claim of native 4K painted detail. Inspect at normal framing and zoom before replacing a source. Match the horizon, keep foreground subjects clear and check canopy edges against both bright and dark skies. Do not stitch unrelated paintings together.

## Reproduction

Run `node scripts/build-sky-assets.mjs` for the archived panorama and lake if their inputs change. Run `node scripts/build-sky-windows.mjs` for the four window manifests, `node scripts/check-sky-windows.mjs` for the delivery checks, then `npm run verify`. Check the inline viewer and /sky/ locally. Previous audit scores refer to earlier artwork.
