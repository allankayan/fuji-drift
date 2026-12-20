# Timber yard · View 6

Open the [timber yard](http://127.0.0.1:5173/#timber-yard) and press **H** to hide the controls. Press **→** once for the chase view or **W** to drive. The yard is on the left at 1.89 km, after the upper bridge.

| Photographic target | In game |
| --- | --- |
| ![Reference with cedar piles, two work sheds and the ridge](targets/06-timber-yard.png) | ![Roadside view of the rebuilt yard](gameplay/timber-yard.jpg) |

[Original view](gameplay/timber-yard-before.jpg) · [Updated view](gameplay/timber-yard.jpg) · [Full target](targets/06-timber-yard.png)

| Approaching the first stack | Entering the bend |
| --- | --- |
| ![Chase view approaching the cedar stacks](gameplay/timber-yard-chase.jpg) | ![Chase view passing the loading area](gameplay/timber-yard-bend.jpg) |

## Scene and materials

The [mill model](../src/sawmill.ts) uses tapered logs with irregular cuts, timber framing, corrugated roof panels and boards stacked on spacers. The blue sheet and the mound of shavings have their own meshes. The [yard layout](../src/map.ts) places each stack on a graded pad beside the original driving line.

The game captures come from the live WebGL scene at 1440 × 810. The camera stays at the in-game approach (856, 154), facing 80° at an eye height of 3.14 m. This keeps both loading bays visible over the first pile. The [original concept brief](targets/prompts.md) describes the earlier position farther downhill.

Two generated assets fill gaps in the existing materials.

- The [four-part texture sheet](../assets/world/sawmill.webp) contains peeled cedar bark, galvanized sheet metal, sawn board edges and shavings. Run `node scripts/relief.mjs sawmill` to rebuild its [normal map](../assets/world/sawmill-normal.webp). The end grain and woven tarp come from [margins](../assets/world/margins.webp).
- The [eastern mountain panorama](../assets/world/kaido.webp) supplies distant blue ridges and cumulus clouds. The horizon shader blends it into the foothills as the road descends.
