# Nissan Skyline GT-R · BNR34

[Blender source](r34-blockout.blend) · [glTF export](r34-blockout.glb) · [Model sheet](../../concept/r34-model-sheet.png)

[Rear three-quarter](r34-preview.png) · [Front three-quarter](r34-front.png) · [Chase camera](r34-chase.png)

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
