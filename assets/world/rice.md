# Rice terraces

The [farm bend photograph](../../concept/photoreal/22-farm-bend.png) and [chase target](../../concept/targets/07-farm-bends.png) guide the spring planting. Press **7** and turn right to look across the embankments.

[Planting](../../src/rice.ts) places 30,709 hills in ten paddies. The [leaf model](../../src/crops.ts) has three tillers per hill and shares vertices between 180, 36 and 12 triangle versions. The nearest point of each batch selects its index buffer. Per-plant curvature fades before the switch. Only nearby batches project moving shoot silhouettes back onto their water plane. [Flooded beds](../../src/paddy.ts) share a filtered root map, the landscape's baked sunlight, the wind texture and the car's reflection cube. The latter approximates distant reflections. It does not resolve parallax separately for each terrace.

## Texture sources

The built-in image generator produced these synthetic albedos. Source sizes below are the native outputs. The dimensions in the prompts are requests. The leaf strips are UV references for individual ribbons, with the outlines defined in geometry.

| Material | Colour | Packed surface | Size |
| --- | --- | --- | --- |
| Rice lamina | [ine.webp](ine.webp) | [ine-surface.webp](ine-surface.webp) | 1086 × 1448 |
| Puddled silt | [naedoko.webp](naedoko.webp) | [naedoko-surface.webp](naedoko-surface.webp) | 1254 × 1254 |

The albedos use cwebp quality 93 and 94 respectively. Run `node scripts/surface.mjs ine naedoko` with ImageMagick 7 to regenerate the lossless linear maps. RG stores tangent normal XY, B roughness and A relative height. These are estimates derived from the source colour.

### Rice leaf prompt

> Use case: photorealistic-natural. A botanical PBR material texture atlas for a simulation, portrait high definition, macro scan. Exactly four fresh green rice leaf blade sections side by side, vertical parallel straight strips, running off the top and the bottom edge of the frame. Each of four leaf strips is of constant width and fills almost its entire quarter of the picture, with hairline separation only. Their centre veins lie at 12.5%, 37.5%, 62.5%, 87.5% across the image. No tapered tips, no stems. Flattened flat against a scanner, exact perpendicular view, even cross-polarized soft light, no shine. Intricate organic details of the living Oryza sativa leaf epidermis, subtle pale rib down each longitudinal center, fine parallel linear venation, hairlike margins, exceptionally detailed fibrous grain, tiny yellow flecks here and there, visible cellular texture. Colors range from fresh medium green through spring yellow-green with some pale traces of straw on the fourth leaf only. Deep focus. No text, no labels, no borders, no dew drops or shadows.

### Puddled silt prompt

> Use case: photorealistic-natural. A single seamless square high resolution 2048x2048 tileable photogrammetry quality PBR base color texture filling the frame entirely. Orthographic camera perfectly perpendicular, cross polarized, uniform diffuse light, sharp detail edge to edge, no vignette or directional shadows. 1.8 by 1.8 meters of wet puddled silty rice paddy mud in spring in Japan, seen drained of water: rich dark taupe umber smooth clayey silt broken into soft irregular flattened clods with many tiny rounded dimples, minute bubbles, crumbs, scattered individual fragments of cut wet golden tan rice straw 1 to 5 centimeters pressed into the surface, occasional tiny volcanic grit, here and there very subtle olive algae speckles. Damp soft and smooth, some swirls from tilling, very finely detailed irregular natural microrelief everywhere. No standing water, no highlights or reflections, no green plants, no dry cracks, no distinct features or tracks, no horizon, no borders or labels.
