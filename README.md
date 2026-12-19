# Fuji Dirt Rally — North Shore

Three.js environment blockout based on the [aerial painting](concept/north-shore-aerial.png) and [camera studies](concept/north-shore-spots.html). The [Skyline GT-R](assets/r34/README.md) follows the road automatically during route playback. Driving physics and steering controls are outside this preview.

Use Node 22.18+ and run `npm ci`, then `npm run dev`. Run `npm test` to check the route and crossings and `npm run build` to type-check and create the static site in `dist/`.

- Drag to orbit the map, scroll or pinch to zoom, and select the road to place the R34 there.
- Press **C** from the map or choose **Views → R34 · Downhill chase** to compare the downhill bend with the [concept](concept/switchbacks-chase.png). Append `#chase` to the local URL to open there directly.
- In chase view, drag to orbit the car and press **C** or double-click to recenter.
- Use Space to play or pause, the slider to seek, or the arrow keys to step along the road. Hold Shift for larger steps.
- Choose **Views** or press **1–9** and **0** for the ten studies. Drag to look around.
- Press **M** or **Escape** for the overview. **H** toggles the interface.

## Chase camera

The [camera rig](src/chase.ts) follows the direction of a longer stretch of road than the wheelbase so the rear quarter comes into view on bends. The eye is 7.15 m behind the axle midpoint and about 1.72 m above the road. At 16:9 the horizontal field of view is 76°. The rear bumper sits near 84% of the image height with the controls hidden. The downhill preset uses the eastern descent around 2.40 km, where the clockwise lap faces the lake and Fuji.

## Editing the layout

In [src/map.ts](src/map.ts), the road knots are `[x, z, height]` in the 1448 × 1086 painting's coordinates. East is +X, south is +Z, and lake level is Y = 0. One unit represents 1250/1448 metres. The distance origin is the village turnoff, heading west. The loop measures about 3.49 km using the traced bends and approximate grades.

`at(s)` and `frame(s)` sample the road by distance in map units. Use the road height for the deck and `ground(x, z)` for the land underneath it. [src/land.ts](src/land.ts) builds the terrain, water and skyline. [src/road.ts](src/road.ts), [src/places.ts](src/places.ts) and [src/trees.ts](src/trees.ts) populate the scene.
