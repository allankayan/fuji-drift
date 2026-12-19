# Fuji Dirt Rally — North Shore

Drive the [Skyline GT-R](assets/r34/README.md) around a 3.49 km Three.js circuit based on the [aerial painting](concept/north-shore-aerial.png) and [camera studies](concept/north-shore-spots.html).

Use Node 22.18+ and run `npm ci`, then `npm run dev`. Run `npm test` for the route, camera, driving and full-lap tests. Run `npm run build` to type-check and create the static site in `dist/`.

## Driving

The game opens behind the R34 at the village with the interface hidden. Hold **W** or **↑** to accelerate. Press **H** or tap the road on a touchscreen to show the controls.

Press **M** or open `#map` to choose another start. Click the road or seek in the preview, then choose **Drive** or hold **W** or **↑**. The interface hides when you enter manual driving.

| Control | Action |
| --- | --- |
| W / ↑ | Accelerate |
| A / D or ← / → | Steer |
| S / ↓ | Brake, then hold to reverse |
| Space | Handbrake |
| R | Reset on the road nearby |
| M / Escape | Return to the map |
| H | Toggle the interface |

For a first drift, choose **Views → R34 · Drift practice** or open `#drift`. Accelerate to about 60 km/h, steer right and tap Space for about a quarter second. Keep the throttle on and hold the turn as the tail slides out. Ease off the steering as the exit comes into view. A brief touch of left steering will catch the slide sooner. Touchscreens have steering, Slide, Brake and Gas buttons.

The [driving model](src/driving.ts) runs at 120 Hz. Front and rear tire forces depend on slip angle, surface and load transfer. The keyboard steering assist adds opposite lock at large slip angles. The car follows the grade and can slide across the shoulder. Bridge rails, guardrails and a simplified outer verge bound the playable strip. The driving camera follows the direction of travel through slides.

## Map and automatic preview

- Drag to orbit the map, scroll or pinch to zoom, and select the road to place the R34 there.
- Press **C** from the map or choose **Views → R34 · Downhill chase** to compare the downhill bend with the [concept](concept/switchbacks-chase.png). Append `#chase` to the local URL to open there directly.
- In chase view, drag to orbit the car and press **C** or double-click to recenter.
- Use Space to play or pause, the slider to seek, or the arrow keys to step along the road. Hold Shift for larger steps.
- Choose **Views** or press **1–9** and **0** for the ten studies. Drag to look around.
- Press **M** or **Escape** for the overview. **H** toggles the interface.

## Chase camera

During automatic playback the [camera rig](src/chase.ts) follows the direction of a longer stretch of road than the wheelbase so the rear quarter comes into view on bends. The eye is 7.15 m behind the axle midpoint and about 1.72 m above the road. At 16:9 the horizontal field of view is 76°. The rear bumper sits near 84% of the image height with the controls hidden. The downhill preset uses the eastern descent around 2.40 km, where the clockwise lap faces the lake and Fuji.

## Editing the layout

In [src/map.ts](src/map.ts), the road knots are `[x, z, height]` in the 1448 × 1086 painting's coordinates. East is +X, south is +Z, and lake level is Y = 0. One unit represents 1250/1448 metres. The distance origin is the village turnoff, heading west. The loop measures about 3.49 km using the traced bends and approximate grades.

`at(s)` and `frame(s)` sample the road by distance in map units. Use the road height for the deck and `ground(x, z)` for the land underneath it. [src/land.ts](src/land.ts) builds the terrain, water and skyline. [src/road.ts](src/road.ts), [src/places.ts](src/places.ts) and [src/trees.ts](src/trees.ts) populate the scene.
