# Precomputation budget

The soft limit for retained precomputed data is **1,500,000,000 bytes**. The automated check uses a tighter **1,100,000,000-byte budget** including a 64 MB reserve. MB here means 1,000,000 bytes.

Run `node scripts/precompute.mjs` with the game running at `http://127.0.0.1:5173/`. This optional development check uses Chrome and the Playwright Node package. It runs in a fresh tab, finds the 64-unit region with the most eligible instances across the whole map, fills all six face caches there, exercises all four replay presets twice, collects garbage, checks replay reuse and fails above the budget. It adds no instrumentation to the shipped game.

| Retained data | Estimated MB | Accounting |
| --- | ---: | --- |
| JavaScript, embedder heap and backing storage | 338 | Includes CPU geometry, terrain grids, route and visibility tables, recordings and unrelated live JS |
| Geometry on the GPU | 160 | One copy per unique scene buffer, including instance attributes |
| Reflection instance buffers on the GPU | 6 | Each eligible batch in the current region holds up to six sets of transforms and colours. The renderer releases these buffers when a batch leaves the region. The CPU copies are in the heap total |
| Landscape depth | 101 | Two 16-bit depth textures at full capability |
| Road sunlight | 26 | 28 R8 layers with mip chains |
| Generated data textures and material arrays | 87 | GPU copies of terrain, canopy, yard, depth lookup and wake maps, plus road relief, bridge and river gravel arrays |
| Ground ambient occlusion | 9 | Base level of the 3840 × 2400 R8 mask |
| Generated mipmaps | 290 | Includes uploaded artwork and ground ambient occlusion. R8 mips use one byte per texel and colour mips use four |
| Reserve | 64 | Alternate detail buffers, alignment and small unobserved allocations |

The figures are rounded. The 1.1 GB target includes the individual [wall stones](src/stonework.ts) and their [material](assets/world/andesite.md). The budget check estimates retained resources on the current browser and device. It excludes original image assets, transient bake targets, framebuffers for live effects, browser overhead and driver-private allocations. Total process memory can be higher. The check reports regressions without limiting browser memory at runtime. Rerun it after adding scenery or changing texture dimensions.

## Work moved out of the frame loop

| System | Stored once | Still evaluated live |
| --- | --- | --- |
| [Road surface](src/ruts.ts) | Sample the worn line and cut depth at each road station. Rebuild all four 1254 × 1254 road relief layers together with `node scripts/surface.mjs pumice slurry churned clay` and ImageMagick. | The suspension samples the same rut profile used for the mesh. Four wheel contacts drive the [tire marks](src/tracks.ts), spray and sound. A 1024 × 1024 RGBA8 target covers 22 m around the car and uses 4 MiB of live framebuffer memory. |
| [Dry gravel](src/gravel.ts) | Scatter the largest stones on the road triangles. Each stone and its contact shadow share 32 bytes of instance data. | Trace the gravel height map for up to five steps near the camera. Two samples towards the sun shade loose piles. [Stones](src/roadStones.ts) fade with distance and tire pressure. |
| [Grass](src/grass.ts) | Clip terrain triangles against ground, greenery, path and building limits, then store possible cells and height bounds. The main terrain uses one bit per cell and distant hills use one bit per 8 × 8 block. The 16-bit height bounds round outward to keep all visible grass in range. Together the tables use 15.31 MB of the CPU total. | Exact jittered root, soil sample, slope, wind, vehicle interaction and distance fades |
| [Reflections](src/visibility.ts) | Index static batches by 64-unit regions and precompute world bounds for individual props. Each cube face reuses a compact list until the probe moves more than six units. The harbour mirror keeps a separate list. | Camera, reflected image, group visibility, foliage motion and boats |
| [Route](src/map.ts) | Double-precision spline coefficients, starting arc indices and shortlists of possibly closest segments per 6-unit tile | Exact spline evaluation, closest point, vehicle dynamics and tire contacts |
| [Lap playback](src/replay.ts) | Keep every driver's inputs at 120 Hz and the full car and camera state every eighth tick. All four recordings cost about 10 MB together, included in the CPU total. | The first simulation runs the driver. Playback caches the current interval. A seek needs at most seven physics steps from a checkpoint. |
| [Sunlight](src/landscapeShadow.ts) | Wide and detailed depth, road lighting, canopy shade and contact patches | Car shadow, shadow lookups on moving objects and light shafts |
| [Terrain occlusion](src/terrainOcclusion.ts) | 19.77 MB of terrain minima on the CPU. Store only rectangles that fit inside the terrain. Four lookups bound any rectangle of 5-unit patches, including both levels of terrain detail. | Cache a visibility threshold for each tested batch as the camera enters a new cell. Check the actual eye height every frame. |
| [Ground ambient occlusion](src/ambientOcclusion.ts) | Bake sky visibility in 16 directions, with nine distances per direction. The R8 map and its mipmaps use 12.29 MB together. | One filtered texture sample on terrain, roads, paths and the circuit reflection. The car keeps its own moving contact shadow. |
| [Scenery](src/treeDetail.ts) | Candidate tree sockets per 32-unit cell, conservative fade limits and bounds computed from eight local clusters per section, terrain and wood detail indices, road sections and instancing | Visibility, detail transitions, gusts and animated petals |
| [River](src/riverbar.ts) | Sample bed depth on the stream mesh and bake rock wakes into a 192 × 3600 R8 strip along the channel. Share rock geometry across batches. | Select detail by distance, refract the bed and advect ripples and foam |
| [Materials](src/materials.ts) | Relief, normal maps, folded leaves, erosion, yard coverage, water wakes and mip chains | View-dependent filtering, highlights, wetness response, ripples and moving reflections |

## Evidence

Chrome on an Apple M1, 1280 × 720, with the existing static sunlight and section culling as the baseline. The forest test advanced the route from station 450 by 2.5 units per frame for 300 warmup frames and 300 timed frames. Render scale was fixed at 1. Each frame ended with a one-pixel GPU readback. The mean changed from 24.86 to 24.43 ms, and the 95th percentile from 31.4 to 31.2 ms. The frame-time difference is small enough to vary between runs.

A separate 120-frame CPU profile measured meadow updates at about 0.65 → 0.39 ms and car reflection updates at 1.09 → 0.75 ms. Twelve fixed-time route views matched pixel for pixel. In a warmed Node run, simulating the experienced driver's lap took about 35 ms versus 91 ms. The result and all sampled spline positions agreed with the original calculations.

### Occlusion measurements

A separate run compared both occlusion changes with the previous game using the same forest route and settings. Main-view draw calls averaged 543 before and 498 after. Submitted triangles fell from 2.38 million to 2.30 million per frame. Mean frame time changed from 23.38 to 22.63 ms, the 95th percentile from 30.0 to 28.6 ms and the 99th from 31.3 to 32.6 ms. These timings vary with system load. Terrain culling alone preserved all pixels in 12 matched views. The ambient bake took about 263 ms at startup on the M1.

The culler skips geometry only when a terrain ridge covers the full set of rays from the camera cell to the batch. It leaves the map and reflections alone and falls back to ordinary frustum checks outside the terrain or when the near plane might intersect it. The ambient bake uses a top-down height field of ground and selected solid objects. Overhangs are approximated by their highest surface. The road receives at its own height, including across bridges. Devices limited to textures smaller than 3840 pixels wide use a 1920 × 1200 mask.

### Reflection and tree measurements

Headless Chrome on the M1, 1280 × 720, full render scale, 4× MSAA and temporal filtering. The chase camera advanced 0.72 route units per frame from stations 30, 650, 1300 and 2770. Each stretch had 10 warmup and 60 timed frames, repeated twice per tab. Fresh tabs ran the four configurations in the order below and then in reverse, for 960 timed frames per configuration. Only the reflection code or the detailed tree code changed in the individual comparisons.

Mean milliseconds per frame, with one synchronising GPU readback per **ten** frames. This measures rendering throughput. Waiting after every frame introduced a browser scheduling delay in earlier measurements, so the times below should only be compared within this table.

| Configuration | Village | Forest | Cedar slope | Descent | Overall |
| --- | ---: | ---: | ---: | ---: | ---: |
| Previous renderer | 12.53 | 16.43 | 14.72 | 11.11 | 13.70 |
| Reflections only | 12.50 | 16.34 | 14.80 | 11.17 | 13.70 |
| Trees only | 12.47 | 16.41 | 14.68 | 11.12 | 13.67 |
| Both | 12.48 | 16.28 | 14.63 | 11.07 | 13.61 |

Mean work submitted per frame, including both refreshed cube faces. The tree column covers detailed crowns in the main view.

| Configuration | Reflection triangles | Reflection draws | Tree triangles |
| --- | ---: | ---: | ---: |
| Previous renderer | 207,510 | 70 | 422,942 |
| Reflections only | 73,651 | 58 | 422,942 |
| Trees only | 207,510 | 70 | 381,769 |
| Both | 73,651 | 58 | 381,769 |

The face lists reduced reflection triangles by 64.5% and draws by 17.7%. Tree selection reduced detailed crown triangles by 9.7%. The same materials, shadow filtering, wind, fade distances, reflection resolution and refresh sequence remain active. Rebuilding instance lists and uploading transforms also costs time. Small changes in throughput can vary with device and load.

The combined change saved 0.085 ms per frame on average (0.6%). Reflections alone were effectively flat at full scale. A second check at the 70% scale used in motion, with temporal filtering and no MSAA, ran 480 timed frames per configuration in forward order. The mean was 10.96 ms before, 10.91 ms with reflections alone, 10.84 ms with trees alone and 10.81 ms with both (1.4% faster). These small differences are sensitive to background load.

For each scale, the test captured the last frame of each of the four stretches at fixed simulation times. Reflections alone matched all eight original images exactly. With trees alone or both optimizations, six images matched exactly. The village differed in 13 pixels at full scale and 11 at 70% scale, by at most one level per 8-bit channel.

### Adaptive lens measurements

The [glass mask](src/optics.ts) adds 128 KiB each for the CPU array and the GPU's 512 × 256 R8 texture. Two single-pixel render targets hold live exposure, flare visibility and scattered light. The [lens](src/lens.ts) samples the existing quarter-resolution frame for exposure and computes broad reflections in the existing eighth-resolution bloom pass. No pixel readback is needed in the game.

Two paired runs in the local in-app browser compared the previous lens with the adaptive lens at 1280 × 720, full scale. Each camera used eight alternating pairs of eight-frame batches after warmup, with one synchronising GPU readback per batch. These timings include the main scene and post-processing with the camera, simulation and reflection probe held fixed. They measure rendering throughput for these views, excluding input, physics and updates to reflections.

| Experienced replay position | Previous mean, ms (runs 1 / 2) | Adaptive mean, ms (runs 1 / 2) |
| --- | ---: | ---: |
| Village, 0 s | 11.70 / 11.73 | 11.56 / 11.43 |
| Bright forest bend, 44.9 s | 13.30 / 13.49 | 13.63 / 13.66 |
| Shaded forest, 23 s | 14.75 / 14.68 | 14.68 / 14.70 |
| Overall | 13.25 / 13.30 | 13.29 / 13.26 |

The overall difference changed sign across the two runs. The bright bend cost an extra 0.17–0.33 ms per frame in this check. Exposure settled at 1.00× in the village, 1.15× on the bright bend and 1.40× in deep shade.

### Gravel and mud measurements

Chrome on an Apple M1, comparing the original road at `f6def74` with the carved ruts, fresh tire marks, spray and new relief maps. The automatic chase preview advanced at 1/30 s per rendered frame with the controls hidden, full render scale and live reflections. Each run visited stations 650, 2520, 1000 and 30, then repeated them in reverse order. Each visit warmed up for 20 frames and timed 100 more, with a one-pixel GPU readback every ten frames. The original ran first and last, with two updated runs between them.

| Start station | Original 720p | Updated 720p | Original 1080p | Updated 1080p |
| --- | ---: | ---: | ---: | ---: |
| Cedar climb, 650 | 16.66 | 17.49 | 26.69 | 28.17 |
| Dry gravel, 2520 | 12.24 | 12.36 | 17.74 | 18.16 |
| Wet forest, 1000 | 19.38 | 19.77 | 28.63 | 29.82 |
| Village, 30 | 14.21 | 14.45 | 20.68 | 21.12 |

Values are median milliseconds per frame across 40 ten-frame batches per cell. The 1080p mean across all 1,600 timed frames per version rose from 23.39 to 24.33 ms. The preview includes tire contacts and moving effects. Manual driving also runs the 120 Hz physics simulation, and normal play adapts render scale to frame time.

### Dry gravel detail

A second comparison isolated the extra gravel relief and instanced stones. Both versions included the ruts, tire marks and spray above. Using the same 1080p chase setup and run order, the dry sections at stations 2520, 2800 and 3200 averaged 18.85 ms per frame before and 19.62 ms after across 1,200 timed frames per version. The wet forest at station 1000 averaged 30.65 and 31.15 ms respectively across 400 frames per version.

### Road texture resolution

Matching the packed layers to the 1254 × 1254 gravel and slurry tiles costs 16.4 MB more GPU storage including mipmaps. The shader uses up to 8× anisotropic filtering and favours finer detail near the camera. The shutter limits blur on nearby ground to four render pixels. The rest of the scene keeps its existing motion blur.

In a paired run on the same M1 with the dry gravel setup above, the three dry sections averaged 19.47 ms before and 19.85 ms after at 1920 × 1080. At 70% render scale they averaged 10.72 and 10.92 ms. Each pair covered 600 timed dry frames per version. The first 1080p pair was excluded because the baseline frame times changed sharply between passes.

### Driving and replay performance

The [reflection probe](src/reflections.ts) still captures six 256 × 256 faces on a camera cut. During motion it builds the eight smaller mip levels only for the faces it refreshed. The [tree renderer](src/treeDetail.ts) draws nearby branches in coarse front-to-back order so depth testing can reject hidden foliage earlier. A stationary camera can reuse grass and prop selections while wind, water and other live effects continue to animate.

Headless Chrome on an Apple M1, comparing `3443650` with these changes. Each row covers 720 timed frames per version. Fresh browser runs used the original code first and last, with two updated runs between them. The table shows mean milliseconds per frame, measured at a fixed render scale. The full-scale runs used 4× MSAA and temporal filtering. The 70% run used the game's existing temporal filtering at 1344 × 756.

| Scenario | Original, ms | Updated, ms | Frame time saved |
| --- | ---: | ---: | ---: |
| Driving, 1080p | 26.12 | 22.64 | 13.3% |
| Experienced replay, 1080p | 28.15 | 24.55 | 12.8% |
| Chase preview, 720p | 17.70 | 14.84 | 16.2% |
| Chase preview, 1080p viewport at 70% | 15.01 | 12.65 | 15.7% |

With the existing Vite game running, use `node scripts/benchmark.mjs replay` for one 360-frame run. The other modes are `drive`, `preview` and `reduced`. Add an output directory after the mode to save the last frame of each stretch. All timing hooks run in the test tab.

The replay starts at 0, 24, 40, 52, 89 and 116 seconds. Driving accelerates from rest at stations 30, 650, 1000, 1300, 2520 and 2770. Both chase previews start at the same stations. Each stretch advances by 1/30 second per frame for 20 warmup frames and 60 timed frames, with a one-pixel GPU readback every ten frames. These timings measure rendering throughput. Display refresh, system load and adaptive resolution also affect FPS during normal play.

Driving through wet forest at station 1000 went from 32.47 to 26.05 ms per frame. The benefit was smaller on the open descent at station 2770, from 22.44 to 21.58 ms. Comparing 24 end frames at the settings above and all 22 scenic viewpoints at 720p, 99.982% of the 56.8 million pixels had identical RGB values. Only 234 pixels differed by more than three levels in any 8-bit channel.

In a separate pair of complete 1080p laps with normal adaptive resolution, the experienced replay averaged 58.7 FPS before and 58.8 FPS after, measured from the first to last frame callback. Time at 85% or full resolution rose from 45.2 to 55.5 seconds of the 131.6-second lap. The browser reported 146 and 119 animation frame intervals above 25 ms respectively, excluding the first interval because its timestamp can include loading. The timing and resolution mix vary with system load.

The [memory check](scripts/precompute.mjs) estimated 1,081 MB including the reserve, down from 1,137 MB. All four replay caches together added about 10 MB, down from 62 MB. Tests compare all fields of the car and damped camera against the original physics at each of the 70,207 recorded ticks.

## Remaining candidates

These estimates are alternatives for future profiling. They are outside the measured allocation above.

| Candidate | Size example | Decision |
| --- | ---: | --- |
| Cached placement around the circuit | 96 MB for three million roots at 32 bytes each | Benchmark before adding. The GPU already resolves exact roots from a compact terrain texture. A full terrain table at the finest spacing alone would take over 1.5 GB. |
| Road material masks | 51 MB for two more channels at the road sunlight resolution | Profile the road fragment pass first. A 256-texel cross section can store broad wetness and wear but loses close gravel detail. Leave fine textures and wet reflections live. |
| Static distant reflection probes | 67 MB for 128 RGBA8 cubes at 128² with mips | Useful only for distant scenery. Near branches would slide across the glass with camera movement. |
| Car silhouette atlas | 151 MB for 256 R8 + 24-bit depth views at 384², before filtering or wheel poses | Keep the current small live pass. Continuous yaw, pitch, suspension and steering would need far more poses for matching shadows. |
| Prebuilt scene buffers and offline shadow textures | Similar resident size to the current buffers | Helps startup if generation is the bottleneck. Adds download size and invalidation work. No direct steady-state rendering gain. |

Temporal reprojection, motion blur, camera-dependent haze, translucent water, spray and audio depend on the current frame or input. Static samples and kernels can be reused, but caching their final output would change the result.
