# Fuji Dirt Rally — North Shore

Drive the [Skyline GT-R](assets/r34/README.md) around a 3.56 km Three.js circuit based on the [aerial painting](concept/north-shore-aerial.png) and [camera studies](concept/north-shore-spots.html).

Use Node 22.18+ and run `npm ci`, then `npm run dev`. Run `npm test` for the route, camera, driving and full-lap tests. Run `npm run build` to type-check and create the static site in `dist/`.

## Driving

The game opens behind the R34 at the village with the interface hidden. Hold **W** or **↑** to accelerate. Press **H** or tap the road on a touchscreen to show the controls.

Press **M** or open `#map` to choose another start. Click the road or seek in the preview, then choose **Drive** or hold **W** or **↑**. The interface hides when you enter manual driving.

| Control | Action |
| --- | --- |
| W / ↑ | Full throttle |
| Shift + W / Shift + ↑ | 70% throttle |
| A / D or ← / → | Steer |
| S / ↓ | Brake, then hold to reverse |
| Space | Handbrake |
| R | Reset on the road nearby |
| Shift + R | Retry from your chosen start |
| M / Escape | Return to the map |
| H | Toggle the interface |

On a standard gamepad, use the left stick for steering, the right trigger for throttle, the left trigger for brake/reverse and the bottom face button for the handbrake. Both triggers are analog. Squeeze the brake on approach and ease it out as you turn in. Touchscreens have steering, Slide, Brake and Gas buttons.

For a first lap, ease off the throttle before a bend and use short steering taps. Release the key as the car points toward the exit. For tight hairpins, brake on approach and get back on the throttle as you unwind the steering. Holding full lock scrubs speed, so a smooth line pays off.

### Drifting

Steady throttle keeps the rear planted through most gravel turns. To make the rear step out in a fast bend, turn in first, then lift sharply for a moment. Feed the throttle back in as the car rotates. Steer against the slide to catch it and unwind as the tires regain grip. In tighter turns, use a short handbrake tap.

Choose **Views → R34 · Drift practice** from the map, or open `#drift`. Approach the uphill right at 65–70 km/h, steer right and tap **Space** for about a quarter second. Release the handbrake. Use short left inputs to catch the slide. More throttle pushes the rear out. Ease back to 70% or lift to bring the car in line. Holding the handbrake keeps the rear wheels locked.

To link drifts, choose **Views → R34 · Linked drifts** or open `#link`. Hold **W** for about two seconds. At about 70 km/h, hold **D** and tap **Space** once. After about 1.2 seconds of turning right, switch from **D** to **A**. Stay on the throttle as the car swings through straight into the left. Release **A** as the second slide develops and use a short **D** input to catch it. **H** shows the direction and angle. **Shift + R** restarts the approach.

On a flying lap, try the right–left on the cedar climb at 0.85 km (90 km/h), the right–left by the rice terraces at 2.50 km (80 km/h) and the left–right under the cherries at 3.11 km (70 km/h). Tap the handbrake once on entry and reverse steering about a second later.

The [driving model](src/driving.ts) runs at 120 Hz. Each axle shares tire grip between acceleration, braking and cornering. Throttle shifts load toward the rear, and braking or a sudden lift shifts it forward. The difference between the front and rear lateral forces rotates the car. The R34 sends roughly 63% of drive to the rear while gripping and up to 71% in a slide, passing excess torque to the front. Grip builds back gradually through a drift transition. The physics responds to surface, grade, shoulders and physical boundaries without reading upcoming turns or steering toward the centerline.

### Testing the handling

Run `node --experimental-strip-types test/laps.ts` for 20 seeded laps per [simulated driver](src/laps.ts). The drivers use analog steering and judge their line by the direction of travel through each slide. They estimate corner speeds from the map and vary their aim, timing and speed estimates. The lift-only driver uses beginner timing with a shorter preview and no brakes. The tests also cover digital steering separately.

All start from rest with no resets. A clean lap has no boundary contacts. Repeated contact within half a second counts as one encounter. Wide time measures seconds with the car center more than 4 m from the road centerline. These runs compare handling changes under repeatable conditions. They don't measure how real players read the road from the chase camera.

## Watch a simulated lap

Press **L** for the experienced driver, or use **Views → Watch a lap** to choose a driver. The chase camera follows the first seeded run from the handling tests. The arrows show steering direction in yellow, throttle in green and braking in red. The subtitle shows drift direction and angle from 9° onward.

- **Space** pauses or resumes. **R** restarts the lap. Playback stops at the finish.
- Drag the timeline or use **← / →** to seek five seconds. Hold **Shift** to step by a tenth of a second.
- Click **1×** to cycle through half speed, quarter speed and normal speed. Drag to orbit, **C** to recenter and **H** to hide the controls.
- Open `#experienced`, `#regular`, `#beginner` or `#lift-only` directly. Append a start time in seconds, such as `#experienced/33` for the cedar hairpin or `#experienced/86` for the farm descent.

## Map and automatic preview

- Drag to orbit the map, scroll or pinch to zoom, and select the road to place the R34 there.
- Press **C** from the map or choose **Views → R34 · Downhill chase** to compare the downhill bend with the [concept](concept/switchbacks-chase.png). Append `#chase` to the local URL to open there directly.
- In chase view, drag to orbit the car and press **C** or double-click to recenter.
- Use Space to play or pause, the slider to seek, or the arrow keys to step along the road. Hold Shift for larger steps.
- Choose **Views** or press **1–9** and **0** for the ten studies. Drag to look around.
- Press **M** or **Escape** for the overview. **H** toggles the interface.

## Chase camera

A damped chase camera follows the direction of travel through drifts, with a small amount of body rotation. It lowers and widens its view at speed, pulls back under acceleration and closes up on the brakes. The car and camera interpolate between the same physics ticks so that uneven render timing doesn't put them out of step.

During automatic playback the [camera rig](src/chase.ts) follows the direction of a longer stretch of road than the wheelbase so the rear quarter comes into view on bends. The eye is 7.15 m behind the axle midpoint and about 1.72 m above the road. At 16:9 the horizontal field of view is 76°. The rear bumper sits near 84% of the image height with the controls hidden. The downhill preset uses the eastern descent around 2.44 km, where the clockwise lap faces the lake and Fuji.

## Editing the layout

In [src/map.ts](src/map.ts), the road knots are `[x, z, height]` in the 1448 × 1086 painting's coordinates. East is +X, south is +Z, and lake level is Y = 0. One unit represents 1250/1448 metres. The distance origin is the village turnoff, heading west. The loop measures about 3.56 km with additional bends between the cedar hairpins, around the farms and along Cherry Lane. The lower bridge leads into the long village straight.

`at(s)` and `frame(s)` sample the route by distance in map units. Add `roadProfile(s, lateral)` to the route height to place objects on the worn gravel bed or the paved surface. The gravel center sits about 11 cm below the shoulders. Both bridges have flat cross sections. Use `ground(x, z)` for the land underneath the road. [src/land.ts](src/land.ts) builds the terrain, water and skyline. [src/road.ts](src/road.ts), [src/places.ts](src/places.ts) and [src/trees.ts](src/trees.ts) populate the scene.

## Environment artwork

The [world texture directory](assets/world/README.md) contains the WebP files and generation prompts. The game loads these locally. The two panoramas share a horizon with the lake shader. The bearing of Fuji changes with the camera position. The roadside mirrors share one small render target, updated for a nearby bend.

The [aerial painting](concept/north-shore-aerial.png) remains the reference for the overall layout. The ten in-game cameras use [views](src/map.ts), with some positions moved closer to the landmarks to match their framing in the [painted studies](concept/targets/prompts.md). The rice terraces and guardrail offsets in the same file drive both the rendered geometry and clearance checks.
