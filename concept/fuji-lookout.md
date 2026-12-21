# Fuji lookout · View 4

Open the [lookout](http://127.0.0.1:5173/#fuji-lookout) or press **4**, then press **H** to hide the controls. Drag left to see the pavilion. Press **W** to drive from the turnout at 1.50 km.

## Wide vegetation study

| [Wide concept](targets/04-fuji-lookout-wide.png) | [Matching WebGL capture](gameplay/fuji-lookout-wide.jpg) |
| --- | --- |
| ![Silver grass, maple saplings and ferns frame the lookout](targets/04-fuji-lookout-wide.png) | ![The full pavilion and both trees in the updated scene](gameplay/fuji-lookout-wide.jpg) |

The two stands of silver grass lean into the opening. Keep the plumes tallest beside the pavilion and leave a low gap over the river mouth and village piers. Young maples catch the light against the darker trees. Ferns spread around the stone corners, with small groups of white and yellow flowers along the lower rail.

The wide shot uses a temporary camera for comparison. To match it at 16∶9, set the eye to (454.25, 134.58, 156), heading to 2.74 radians, pitch to −0.08 radians and vertical field of view to 61°. The playable view still starts at (455, 158), 2.3 m above the gravel, facing 156°. On a narrow phone screen the view turns toward Fuji to keep the summit in frame.

## Playable view

| [Before](gameplay/fuji-lookout-before.jpg) | [After](gameplay/fuji-lookout.jpg) |
| --- | --- |
| ![The original grass strip beneath the rail](gameplay/fuji-lookout-before.jpg) | ![The updated planting from the same viewpoint](gameplay/fuji-lookout.jpg) |

[Closer concept](targets/04-fuji-lookout-vegetation.png) · [Portrait](gameplay/fuji-lookout-portrait.jpg) · [Pavilion](gameplay/fuji-lookout-pavilion.jpg) · [Chase camera](gameplay/fuji-lookout-chase.jpg) · [Original study](targets/04-fuji-lookout.png)

The [planting, pavilion and fence](../src/lookout.ts) share the same terrain as the drive. The river mouth, village and piers are the ones you pass below. They appear smaller than in the original study because the village is several hundred metres from the turnout. The [lake and sky](../src/land.ts) share the [Fuji panorama](../assets/world/summit.webp).

<details>
<summary>Image generation prompts</summary>

Both studies used the built-in image generator. The close study used the original View 4 capture. The wide study used a pulled-back capture of the same scene and the close study as a planting reference.

### Wide study

Use case: precise-object-edit. Make a WIDE, ZOOMED-OUT photoreal vegetation concept paintover of Image 1, the wide screenshot of a Japanese mountainside game lookout. Image 1 is the exact composition to keep, showing the WHOLE pavilion including every corner and all of the roof at left, the ENTIRE broad gravel foreground and both framing trees and the long stretch of rail on the right, with Fuji and the village at their original small scale. Match the wide angle of Image 1, or even a little wider. Image 2 is ONLY the reference for the planting detail, color, and light. Do not copy its tight framing. Apply the same beautiful planting to the wide view. Lightly thin the lowest overhead leaves over Fuji to see the snowcap clearly. Add young Japanese maples catching yellow-green sunlight on both sides of the lake opening. Loose drifts of luminous olive and lime arching susuki grass at the fence, delicate curved creamy silver plumes coming just above the top rail in two clusters, low in the center to see the village. Deep green spreading fern fronds and low glossy leaves hugging the fence posts and the corners of the pavilion foundation in the shade, groups of small white daisies with gold centers and yellow buttercups. Let tiny tufts and fallen leaves straggle irregularly onto the gravel. Strong dappled sun, cool shadow, convincing natural diversity. Keep the wide open trampled foreground walkable. Preserve the existing architecture, sky, lake and mountain. Single 16:9 cinematic landscape, no UI, no people, no added objects or text.

### Close study

Use case: precise-object-edit. Make a photoreal vegetation concept paintover of this game capture for a Japanese mountainside rally game. Preserve the 16:9 camera framing, exact viewpoint, pavilion, timber rail, gravel apron, lake, sky, snow streaked Fuji and distant village. Change only the vegetation at this lookout. Design the first few metres around the railing like a real sunlit woodland margin in Japan. Layer irregular drifts of fine arching lime and olive susuki grass with delicate creamy silver plumes backlit by sun, peeking just above the top rail in a few groups. Frame the ends with fresh luminous spring maple saplings with airy small leaves over dark woodland understory, and detailed spreading green fern fronds. Near the viewer group small white wild daisies with gold centers and a few yellow buttercups among low glossy ground leaves around post bases. Let the intricate vegetation taper unevenly to short tufts and bare gravel, leaving worn gaps. Dappled light, rich cool shade beneath foliage, translucent yellow-green highlights. Keep the centre open to the village, the rail clearly readable and the path walkable. Natural variations in size and density, no formal flowerbed, no extra structures, people, text or UI.

</details>
