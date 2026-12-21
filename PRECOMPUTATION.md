# Precomputation budget

The target is **1,000,000,000 bytes** of retained precomputed data. The current estimate is **805 MB** including a 64 MB reserve, with all four replays loaded. MB here means 1,000,000 bytes.

Run `node scripts/precompute.mjs` with the game running at `http://127.0.0.1:5173/`. This optional development check uses Chrome and the Playwright Node package. It runs in a fresh tab, exercises all four replay presets twice, collects garbage, checks replay reuse and fails above the budget. It adds no instrumentation to the shipped game.

| Retained data | Estimated MB | Accounting |
| --- | ---: | --- |
| JavaScript, embedder heap and backing storage | 266 | Includes CPU geometry, terrain grids, route and visibility tables, recordings and unrelated live JS |
| Geometry on the GPU | 113 | One copy per unique scene buffer, including instance attributes |
| Landscape depth | 140 | Two 16-bit depth textures at full capability |
| Road sunlight | 26 | 28 R8 layers with mip chains |
| Generated data textures and pavement array | 16 | GPU copies of terrain, canopy, yard, depth lookup and other maps |
| Generated mipmaps | 179 | Includes uploaded artwork, allowing four bytes per texel on smaller formats |
| Reserve | 64 | Alternate detail buffers, alignment and small unobserved allocations |

The figures are rounded. The budget check estimates retained resources on the current browser and device. It excludes original image assets, transient bake targets, framebuffers for live effects, browser overhead and driver-private allocations. Total process memory can be higher. The check reports regressions without limiting browser memory at runtime. Rerun it after adding scenery or changing texture dimensions.

## Work moved out of the frame loop

| System | Stored once | Still evaluated live |
| --- | --- | --- |
| [Grass](src/grass.ts) | Clip terrain triangles against ground, greenery, path and building limits, then store possible cells and height bounds. The main terrain uses one bit per cell and distant hills use one bit per 8 × 8 block. Together the tables use 20.41 MB of the CPU total. | Exact jittered root, soil sample, slope, wind, vehicle interaction and distance fades |
| [Reflections](src/visibility.ts) | Index static batches by the 64-unit regions from which any cube face can reach them. Keep a separate list of objects reflected in the harbour. | Camera, reflected image, group visibility, foliage motion and boats |
| [Route](src/map.ts) | Double-precision spline coefficients, starting arc indices and shortlists of possibly closest segments per 6-unit tile | Exact spline evaluation, closest point, vehicle dynamics and tire contacts |
| [Lap playback](src/main.ts) | Keep each built-in driver's tick history on first selection. All four cost about 57–59 MB together, included in the CPU total. | First simulation, seeking, interpolation and the player's driving |
| [Sunlight](src/landscapeShadow.ts) | Wide and detailed depth, road lighting, canopy shade and contact patches | Car shadow, shadow lookups on moving objects and light shafts |
| [Scenery](src/treeDetail.ts) | Tree sockets, branch bounds, terrain and wood detail indices, road sections and instancing | Visibility, detail transitions, gusts and animated petals |
| [Materials](src/materials.ts) | Relief, normal maps, folded leaves, erosion, yard coverage, water wakes and mip chains | View-dependent filtering, highlights, wetness response, ripples and moving reflections |

## Evidence

Chrome on an Apple M1, 1280 × 720, with the existing static sunlight and section culling as the baseline. The forest test advanced the route from station 450 by 2.5 units per frame for 300 warmup frames and 300 timed frames. Render scale was fixed at 1. Each frame ended with a one-pixel GPU readback. The mean changed from 24.86 to 24.43 ms, and the 95th percentile from 31.4 to 31.2 ms. The frame-time difference is small enough to vary between runs.

A separate 120-frame CPU profile measured meadow updates at about 0.65 → 0.39 ms and car reflection updates at 1.09 → 0.75 ms. Twelve fixed-time route views matched pixel for pixel. In a warmed Node run, simulating the experienced driver's lap took about 35 ms versus 91 ms. The result and all sampled spline positions agreed with the original calculations.

## Remaining candidates

These estimates are alternatives for future profiling. They are outside the measured allocation above.

| Candidate | Size example | Decision |
| --- | ---: | --- |
| Static terrain ambient occlusion near the track | 22.4 MB for a 4096² R8 map with mips | Worth testing for visual quality. It could supplement contact shading. Screen-space creases and moving vehicles still need live shading. |
| Conservative terrain occlusion | 4 MB for 16,000 camera cells × 2,000 visibility bits | Test on the mountain section. A batch must be hidden from every point in a cell, including elevated cameras. Fall back to the full list for unsupported views. |
| Cached placement around the circuit | 96 MB for three million roots at 32 bytes each | Benchmark before adding. The GPU already resolves exact roots from a compact terrain texture. A full terrain table at the finest spacing alone would take over 1.5 GB. |
| Road material masks | 51 MB for two more channels at the road sunlight resolution | Profile the road fragment pass first. A 256-texel cross section can store broad wetness and wear but loses close gravel detail. Leave fine textures and wet reflections live. |
| Static distant reflection probes | 67 MB for 128 RGBA8 cubes at 128² with mips | Useful only for distant scenery. Near branches would slide across the glass with camera movement. |
| Car silhouette atlas | 151 MB for 256 R8 + 24-bit depth views at 384², before filtering or wheel poses | Keep the current small live pass. Continuous yaw, pitch, suspension and steering would need far more poses for matching shadows. |
| Prebuilt scene buffers and offline shadow textures | Similar resident size to the current buffers | Helps startup if generation is the bottleneck. Adds download size and invalidation work. No direct steady-state rendering gain. |

Temporal reprojection, motion blur, camera-dependent haze, translucent water, spray and audio depend on the current frame or input. Static samples and kernels can be reused, but caching their final output would change the result.
