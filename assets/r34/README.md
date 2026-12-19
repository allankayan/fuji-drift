# Nissan Skyline GT-R · BNR34

[Game model](r34.glb) · [Original model sheet](../../concept/original/r34-model-sheet.png) · [Photorealistic study](../../concept/r34-model-sheet.png) · [Texture sources and prompts](textures.md)

The [Three.js materials](../../src/skyline.ts) draw the windows as transparent tinted glass. The seats, dashboard, steering wheel, mirror and parcel shelf are 3D meshes. The cabin is designed for exterior views. The bodywork reflects the course's cloud painting. A [spray mask](spray.webp) adds a light, fixed layer of road dust to the sills, arches, bumpers and wheels. The GLB embeds only the [lamp clusters](optics.webp) and [tire sidewalls](rubber.webp).

## Rebuild the game model

The [finishing script](finish.py) calls [coachwork.py](coachwork.py) to shape the fenders, roof, glazed openings, interior and bumper recesses. It adds badges and ink contours, then projects the artwork and batches meshes by attachment. The curves follow the reference photos and model sheet by eye. Run from the repository root with Blender 5.2. The script writes `assets/r34/r34.glb` and leaves the [Blender source](r34-blockout.blend) unchanged. The plate uses Arial Unicode on macOS. Set `R34_FONT` to a Japanese-capable font file on other systems.

```sh
blender -b assets/r34/r34-blockout.blend --python-exit-code 1 -P assets/r34/finish.py
```

## Dimensions

The exterior blockout uses [Nissan's V·spec II dimensions](https://www.nissan-global.com/EN/HERITAGE_COLLECTION/280_skyline_gt-r_v-spec_ii.html). The car measures 4.600 × 1.780 × 1.360 m excluding mirrors, with a 2.665 m wheelbase and 1.480 / 1.490 m front / rear track. The 245/40ZR18 tires have an unloaded radius of 0.3266 m. The bumper overhangs are equal by approximation. The sheet guides the roofline, panels, wing, and trim.

## In Blender

The origin of `R34` sits on the road halfway between the axles. +Y points forward and +Z points up. The model sheet is packed under **R34 • Model sheet** in the Image Editor. The studio and cameras are hidden from the modeling viewport. The default render uses the rear three-quarter camera. The chase camera sits 6 m behind the bumper and 2.3 m high with a 76° horizontal field of view.

## In Three.js

The GLB contains only the vehicle. It faces −Z with +Y up. Scale the loaded scene by `1 / meters` using [the map conversion](../../src/map.ts) when placing it on the road. Keep steering and rotation on separate nodes so the brake calipers turn with the uprights and stay still when the wheels spin.

| Three.js node | Motion |
| --- | --- |
| `R34` | Whole vehicle position and heading |
| `Chassis` | Body roll and pitch |
| `UprightFL`, `UprightFR`, `UprightRL`, `UprightRR` | Vertical travel and steering around local Y |
| `WheelFL`, `WheelFR`, `WheelRL`, `WheelRR` | Spin around local X |

Blender uses a period before each corner suffix, as in `Wheel.FL`. Three.js removes the period on import. The blockout has simple preview materials and no physics or collision model.
