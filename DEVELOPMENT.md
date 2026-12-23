# Fuji Drift development notes

Drive the [Skyline GT-R](assets/r34/README.md) around a 3.56 km Three.js circuit in the foothills of Mount Fuji. Explore the [camera gallery](concept/north-shore-spots.html) or browse the [field studies and surface sources](concept/photoreal/fieldwork.md).

Use Node 22.18+ and run `npm ci`, then `npm run dev`. Run `npm test` for the route, camera, driving, full-lap and leaderboard tests. Run `npm run build` to type-check and create the game in `dist/client/` and the leaderboard Worker in `dist/server/`.

Vite development and preview use an in-memory SQLite leaderboard that resets on server restart. Production uses a D1 binding named `DB` with the schema in `drizzle/`. Deploy the Worker alongside the client for shared scores. Keep the physics and scoring code in sync across both builds, since submissions are verified by running the same simulation on the server.

The first submission replays from a standing start. The verifier stores the car state and distance past the line for each verified crossing. The next submission references that crossing with a driver-specific token, so the verifier can reproduce a flying start without accepting client-supplied speed or position. Tokens expire after an hour and the next successful submission clears expired crossings.

For deployment, pass the game's full public URL, including the trailing slash, to Vite. For example, `npm run build -- --base=https://example.org/fuji/` sets the Open Graph image URL to `https://example.org/fuji/og.jpg` and serves all assets from the same base.

## Driving

Play on a desktop or laptop. Phones and tablets are unsupported. On mobile, you can copy the current link to open on a computer or choose **Continue anyway** to try the game.

The game opens on the North Shore map. Select **Play** or press **Enter** to drive from the yellow marker. Hold **W** or **↑** to start with the throttle open. The keyboard shortcuts on the right collapse behind a keyboard icon on small screens. Driving and replays use the third-person chase camera only. The lap runs clockwise. Head west through the village, climb the cedar switchbacks, then descend through the farms and cross the lower bridge on the way back. Press **H** or tap the road on a touchscreen to hide or show the HUD.

Press **M** or open `#map` to choose another start. Click the road or the yellow marker to preview a start. Hold **W** or **↑** to drive from the map or preview. On a touchscreen, tap the road or marker on the map to start driving with the pedals visible.

| Control | Action |
| --- | --- |
| W / ↑ | Full throttle |
| Shift | Hold for up to 2 seconds of nitro |
| Z + W / Z + ↑ | 70% throttle |
| A / D or ← / → | Steer |
| S / ↓ | Brake, then hold to reverse |
| Space | Handbrake |
| R | Reset on the road nearby |
| Shift + R | Retry from your chosen start |
| M / Escape | Return to the map |
| H | Toggle the interface |
| N | Toggle engine, road and wind audio during a drive or replay |

Driving and replays show the current gear and speed in km/h. The outer dial tracks engine RPM in thousands and the small inner gauge shows turbo boost.

The [audio engine](src/motor.js) starts after a driving or playback gesture in browsers that support AudioWorklet.

On a standard gamepad, use the left stick for steering, the right trigger for throttle, the left trigger for brake/reverse, the bottom face button for the handbrake and the right bumper for nitro. Both triggers are analog. Squeeze the brake on approach and ease it out as you turn in. Touchscreens have steering, Slide, Brake, Nitro and Gas buttons.

For a first lap, ease off the throttle before a bend and use short steering taps. Release the key as the car points toward the exit. For tight hairpins, brake on approach and get back on the throttle as you unwind the steering. Holding full lock scrubs speed, so a smooth line pays off.

Driving the wrong way for three continuous seconds stops the car in place and turns it to face down the course. You can reverse briefly to manoeuvre. Stopping or moving back in the right direction clears the timer.

### Gravel and mud

Try the [cedar climb](http://127.0.0.1:5173/#experienced/24) and the [dry descent](http://127.0.0.1:5173/#experienced/89) in the same replay. The suspension follows the old ruts, which cut deeper into soft clay. Wet ground takes more power to cross at speed. Each tire leaves a temporary impression in the loose surface. Slides smear the tread and push material out to the sides. Fresh marks disturb puddle reflections without changing the route for the next lap.

On dry stretches, look along the ruts from a low angle. The compacted paths stay smooth while loose stones build up along the edges. The largest stones sink into fresh tracks. This extra surface detail is visual and leaves the suspension and grip unchanged.

At speed, the rear tires can throw muddy water onto the chase camera. The drops clear in a few seconds. Pausing freezes the spray and tire marks. Seeking or resetting clears both.

### Drifting

If a drift runs wide, point the nose toward the inside of the bend and briefly hold **Shift**. Nitro pushes the car in the direction it faces, even while the rear slides out. Release Shift or press the foot brake to cut the burst early. Each burst lasts up to 2 seconds and starts a 5-second cooldown when it ends. The nitro bottle below the speed lights up amber when you can start a burst. Release Shift before pressing it again.

The R34 starts clean. The road changes from firm lakeside gravel to damp clay under the cedars. Wheel spray builds up on the arches, sills, wheels and rear bumper as you cover dirt. Mud collects fastest in the shaded switchbacks and near the stream, especially during slides. **R** keeps the accumulated mud when recovering the car. **Shift + R** starts a clean run. Replay seeks restore the deposits at the selected time. The visible deposits are cosmetic. Surface moisture and tire load affect grip.

Steady throttle keeps the rear planted through most gravel turns. To make the rear step out in a fast bend, turn in first, then lift sharply for a moment. Feed the throttle back in as the car rotates. Steer against the slide to catch it and unwind as the tires regain grip. In tighter turns, use a short handbrake tap.

Open `#drift` for drift practice. Approach the uphill right at 65–70 km/h, steer right and tap **Space** for about a quarter second. Release the handbrake. Use short left inputs to catch the slide. More throttle pushes the rear out. Ease back to 70% or lift to bring the car in line. Holding the handbrake keeps the rear wheels locked and can carry the slide past 90° into a spin.

Open `#link` to practice linked drifts. Hold **W** for about two seconds. At about 70 km/h, hold **D** and tap **Space** once. After about 1.2 seconds of turning right, switch from **D** to **A**. Stay on the throttle as the car swings through straight into the left. Release **A** as the second slide develops and use a short **D** input to catch it. The HUD shows the drift direction and angle. **Shift + R** restarts the approach.

Try linking the bends on the cedar climb around 0.93 km, by the rice terraces around 2.54 km and along Cherry Lane around 3.06 km. Tap the handbrake once on entry and reverse steering about a second later.

The [driving model](src/driving.ts) runs at 120 Hz. The [suspension](src/ride.ts) samples the same gravel relief as the road mesh at all four tires. The [six-speed transmission](src/powertrain.ts) shifts automatically. Each axle shares tire grip between acceleration, braking and cornering. Throttle shifts load toward the rear, and braking or a sudden lift shifts it forward. The difference between the front and rear lateral forces rotates the car. The R34 sends roughly 63% of drive to the rear while gripping and up to 71% in a slide, passing excess torque to the front. Grip builds back gradually through a drift transition. The physics responds to surface, grade, shoulders and physical boundaries without reading upcoming turns or steering toward the centerline.

### Testing the handling

Run `node --experimental-strip-types test/laps.ts` for 20 seeded laps per [simulated driver](src/laps.ts). The drivers use analog steering and judge their line by the direction of travel through each slide. They estimate corner speeds from the map and vary their aim, timing and speed estimates. The lift-only driver uses beginner timing with a shorter preview and no brakes. The tests also cover digital steering separately.

All start from rest with no resets. A clean lap has no boundary contacts. Repeated contact within half a second counts as one encounter. Wide time measures seconds with the car center more than 4 m from the road centerline. These runs compare handling changes under repeatable conditions. They don't measure how real players read the road from the chase camera.

## Watch a simulated lap

Open `#experienced`, `#regular`, `#beginner` or `#lift-only` directly to replay the first seeded run from the handling tests. The subtitle shows drift direction and angle from 9° onward.

- **Space** pauses or resumes. **R** restarts the lap. Playback stops at the finish.
- Use **← / →** to seek five seconds. Hold **Shift** to step by a tenth of a second.
- Drag to orbit. Press **C** to recenter or **H** to hide the interface.
- Append a start time in seconds, such as `#experienced/49` for the shrine, `#experienced/113.7` for the Cherry Lane pier or `#experienced/124` for the shop and village piers.

## Map and automatic preview

- Select the road to place the R34 there. Press **M** or tap the compass to return to the map.
- Jump to the shrine (`#shrine`), Cherry Lane pier (`#east-piers`) and village piers (`#west-pier`). Press **H** for the unobstructed view, **Space** to play the preview or **W** to drive from that point.
- Press **C** from the map or open `#chase` for the downhill bend above the rice terraces.
- In chase view, drag to orbit the car and press **C** or double-click to recenter.
- Use **Space** to play or pause and **← / →** to step along the road. Hold Shift for larger steps.
- Open `#view/1` through `#view/22` for the scenic camera positions. **1–9** and **0** jump to the first ten. Drag to look around.
- The [nine village views](assets/world/orchard-lane.md) have direct links at `#farm-stand`, `#orchard-lane`, `#orchard`, `#lake-lane`, `#landing`, `#river-steps`, `#inn-path`, `#rooftops` and `#village-overlook`. Starting a drive returns you to the corresponding entrance on the circuit.
- Open `#shop` for the shop on the right at 3.25 km, just before the lower bridge. Press **1** for a closer look at the striped awning and bicycle.
- For the [counterclockwise location studies](concept/north-shore-spots.html#counterclockwise), open `#view/11` (Lower bridge eastbound), `#view/12` (Sunflower climb) or `#view/13` (Cedar descent). Compare them with views **9**, **7** and **3** from the other side.
- Press **2** or open `#shrine-approach` to look up the steps from the upper cedar hairpin. [Compare the two views with the new concepts](concept/shrine.md). In the chase preview the torii comes into view around 1.22 km, then passes on the left as the road turns right.
- Press **4** or open `#fuji-lookout` for the lake view at 1.50 km. [Compare the lookout with the concept](concept/fuji-lookout.md) or drag left to see the pavilion.
- Press **6** or open `#timber-yard` for the log stacks and open sheds at 1.89 km. [Compare the yard with the concept and chase views](concept/timber-yard.md).
- Press **0** for a view from the village landing. Look left around 2.97 km for the single pier below Cherry Lane and again around 3.28 km for the pair at the ends of the village lanes.
- Press **M** or **Escape** for the overview. **H** toggles the interface.

### Rebuilding the menu map

Opening [the game](http://127.0.0.1:5173/) or `#map` loads a still aerial image. Once the image is decoded, the game [preloads the driving assets](src/sceneAssets.ts) in the background, up to four files at a time. It skips preloading when the browser reports Data Saver is enabled. Returning to the map pauses the renderer. The route trace, marker and road selection use the [same projection](src/mapProjection.ts) as the image. Press **H** for an unobstructed view.

The first visit can download about 170 MB of compressed textures, models and terrain. Play reuses completed and in-flight requests and starts any remaining downloads immediately. Texture decoding, WebGL setup and lighting bakes wait until you leave the map. Where available, browser Cache Storage keeps the files across visits. Production builds use versioned URLs and development builds check ETags. The game can still load on demand when storage is disabled or full.

After changing scenery, the route or the projection, run `npm run render-map` with the Vite game running at `http://127.0.0.1:5173/`. This requires local Google Chrome and ImageMagick 7. The [capture script](scripts/render-map.mjs) renders twelve tiles with full tree crowns, combines them at 9216 × 6144 and exports a single [1920 × 1280 WebP](assets/north-shore.webp) for all screen sizes. The [contour pattern](assets/contours.svg) fills the remaining space.

## Chase camera

A damped chase camera follows the direction of travel through drifts, with a small amount of body rotation. It lowers and widens its view at speed, pulls back under acceleration and closes up on the brakes. The car and camera interpolate between the same physics ticks so that uneven render timing doesn't put them out of step.

During automatic playback the [camera rig](src/chase.ts) follows the direction of a longer stretch of road than the wheelbase so the rear quarter comes into view on bends. The eye is 6.95 m behind the axle midpoint and about 1.72 m above the road. At 16:9 the horizontal field of view is 76°. The rear bumper sits near 84% of the image height with the controls hidden. The downhill preset uses the eastern bend around 2.44 km, facing the lake and Fuji.

## Editing the layout

In [src/map.ts](src/map.ts), the road knots are `[x, z, height]` in the 1448 × 1086 painting's coordinates. East is +X, south is +Z, and lake level is Y = 0. One unit represents 1250/1448 metres. The village turnoff is the origin. Survey stations and lap distance increase clockwise. The loop measures about 3.56 km with additional bends between the cedar hairpins, around the farms and along Cherry Lane. The asphalt ends 230 m into the lap. It resumes around 3.33 km and crosses the lower bridge into the village.

`at(s)` and `frame(s)` sample the route by distance in map units. Add `roadProfile(s, lateral)` to the route height to place objects on the worn gravel bed or the paved surface. The gravel center sits about 11 cm below the shoulders. Both bridges have flat cross sections. Use `ground(x, z)` for the land underneath the road. [src/land.ts](src/land.ts) builds the terrain and water. [src/mountains.ts](src/mountains.ts) draws the surrounding 3D terrain. [src/horizon.ts](src/horizon.ts) projects the clouds. [src/road.ts](src/road.ts), [src/places.ts](src/places.ts) and [src/trees.ts](src/trees.ts) populate the scene.

## Precomputation

The [memory budget and profiling notes](PRECOMPUTATION.md) cover the 1.1 GB target, how to check it, and which work remains live. The route stores double-precision spline coefficients and nearby road candidates. The game keeps each of the four built-in laps after its first simulation.

## Environment artwork

The [environment library](assets/world/photoreal.md) includes the new route studies, local WebP textures, surface normals and prompts. The [distant ranges](assets/world/horizon.md) use a simplified elevation mesh of Fuji and the surrounding mountains. Each ridge moves at its own depth while the clouds stay fixed to the compass. The lake and car share a lower-resolution reflection of the ranges. The road and car reflect the surrounding scene through a 256-pixel-per-face cube map. The overhead view follows the trees reflected in the rear glass as the car moves. The other five views take turns updating. Each cube face [caches the visible props](src/reflectionBatches.ts) with enough margin for six units of travel. The harbour mirror keeps a separate list of objects. The car casts a separate moving shadow.

The game [precomputes bounds](src/visibility.ts) for sections of road, guardrail and retaining wall after shaping their surfaces. The main camera and each reflection face skip sections outside their view. The road and rail sections share vertex and index buffers, so normals stay continuous and the original road remains available for the sun bake. The [dry stone walls](assets/world/andesite.md) use fitted meshes with separate weathered and mossy surfaces. Press **3** and look left at the hairpin, or open `#orchard-lane` and look right at the coping.

[Terrain occlusion](src/terrainOcclusion.ts) skips a batch when a ridge hides its entire bounding box. The main view checks the current camera height, so rising above a ridge reveals the scenery again. Reflections use their own visibility checks.

The [ambient occlusion bake](src/ambientOcclusion.ts) samples the horizon around each patch of ground and road. Banks, walls, buildings, trunks and rocks soften the skylight near their bases. This affects indirect light only.

At startup the game [bakes sunlight for the landscape](src/landscapeShadow.ts) before camera culling. It keeps a wide depth map for the terrain, distant scenery and light shafts. The [road bake](src/roadShadow.ts) also supplies fine depth tiles for nearby trees, buildings and the car. Extra passes fill gaps and cover scenic viewpoints. The tiles blend into the wide map at fixed positions in the world. The sun direction stays fixed, so driving, replays and reflections reuse these textures. Wind and moored boats animate with their shadows held at the baked pose. Reload after layout edits to rebuild the shadows.

The current route uses about 97 MiB for both 16-bit depth maps and the tile index. Devices with a maximum texture size below 5292 use the wide map alone for scenery. The circuit and its reflection also share a 24 MiB single-channel texture array with overlapping strips, including across the finish line.

[Nearby trees](src/treeCrowns.ts) have tapered branches and folded foliage with individual maple leaves, blossoms and pear leaves at exposed tips. The [tree renderer](src/treeDetail.ts) blends distant crowns into branches that stay in place as you approach. Fine shoots and petals fade in separately. [Trunks and maple limbs](src/treeWood.ts) gradually change shape before the renderer drops the extra triangles. The main camera batches visible branches using bounds computed at startup. The shader adds wind, backlighting and a soft sheen to the leaves. The sun bake and car reflections use the simpler models. Press **3** and look up at the cedars, press **8** for Cherry Lane or open `#orchard` for a close view of pear blossom.

Open [River Steps](http://127.0.0.1:5173/#river-steps) to see the [gravel bed](assets/world/river-gravel.md) through the shallows. The river follows the grade under both bridges. Wet bands on the stones follow the waterline, and foam gathers downstream of the larger outcrops.

The [meadow and cedar bank study](concept/photoreal/28-meadow-edge.png) guides the distribution of wildflowers, grasses, ferns and loose branches. The [ground cover](src/meadow.ts) uses precomputed planting masks and height bounds to skip bare cells in visible 8 × 8 blocks. The GPU places each root on a terrain triangle, using its world cell to keep the pattern stable when the camera moves. Dense curved blades give way to simpler grass and seed heads on the far slopes. Passing cars brush the nearest stems aside. The [skylight field](src/light.ts) softens the ground beneath tree crowns and around roots.

The [eight house types](assets/world/village.md) include timber workshops with attached bays, plaster storehouses, inns with balconies, and farmhouses with shaded verandas. The windows share the reflection probe with the car and road. The signs use Japanese system fonts. The [moored boats](assets/boats/build.py) and [driver](assets/r34/driver.py) have separate Blender builds. Each script includes its export command.

The [east-bank buildings](assets/world/east-bank.md) include thirteen farm and lakeside properties and the shop by the bridge. See the [before and after views](concept/east-bank-comparison.webp) or [follow the car](http://127.0.0.1:5173/#experienced/93) from the upper guardrail to the shop.

The renderer caps the drawing buffer at 2.304 million pixels and device pixel ratio at 1.65. When the moving average falls below 56 fps the game steps down to 85% or 70% of full render resolution, with a floor of 900,000 pixels on large displays. If the game stays below 46 fps at 70% for two seconds it can drop to 60% with a 640,000-pixel floor. Reduced resolutions use edge smoothing in the camera pass in place of multisampling. It tries a higher resolution after six smooth seconds and waits longer between attempts if the frame rate drops again. Stationary views return to full resolution. The renderer keeps tree trunks in view and gradually replaces individual 3D sunflowers with distant silhouettes. It fades smaller plants and branches before culling a group. The renderer shares a quarter-resolution pass between light shafts and lens diffusion. The [camera pass](src/lens.ts) uses HDR on supported hardware. Its [temporal filter](src/temporal.ts) tracks the car separately from the scenery before lens diffusion, depth-based motion blur and colour grading.

The [map gallery](concept/north-shore-spots.html) switches between the [route drawing](concept/north-shore-layout.png), [morning aerial](concept/north-shore-aerial.png) and [late-afternoon aerial](concept/north-shore-evening.png). Two piers sit below the village and a third below Cherry Lane. The shop faces approaching cars just east of the lower bridge. Use the drawing for the playable centerline and the aerials for lighting and scenery.

Run `node --experimental-strip-types scripts/layout.mjs` from the project root to redraw the route after editing the game data. This requires `rsvg-convert` from librsvg. The [aerial prompts](concept/north-shore-aerial.prompt.md) describe how the drawing guides the photographic concepts.

### Sunflower rendering

[The plant generator](src/sunflower.ts) builds two varieties with 34 individual petals, a domed seed disc, green bracts and folded leaves. Each roadside plant uses one of three index buffers (656, 246 or 96 triangles). At 14 and 32 map units it steps down to the next mesh. Between about 30 and 50 metres the flower gradually gives way to a single panel blending adjacent views from a 12-angle atlas. The outer plots use those panels throughout. Buds and spent seed heads use separate curved photographic cutouts.

Run `node --experimental-strip-types scripts/sunflowers.mjs` with ImageMagick installed to rebuild the two WebP textures after changing the plants or [source photograph](assets/world/helianthus.webp). The [surface map](assets/world/helianthus-surface.webp) stores tangent normal XY, roughness and transmission. The [view atlas](assets/world/helianthus-views.webp) stores premultiplied colour for filtering across the edges of the leaves.
