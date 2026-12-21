# Mountain stream

Open [River Steps](http://127.0.0.1:5173/#river-steps) to see the shallows in front of the gauge. The [village bridge study](../../concept/photoreal/16-village-bridge.webp) guides the exposed gravel bars and the [upper bridge study](../../concept/targets/05-upper-bridge.png) guides the faster water and fern-covered banks.

## Material

The built-in image generator produced the [base colour](river-gravel.webp) at 1254 × 1254. One repeat covers about 2.94 metres. The [linear surface map](river-gravel-surface.webp) at the same resolution packs tangent normal XY in red and green, roughness in blue and cavity visibility in alpha. The two layers use one texture array. Both the bank and submerged bed use the same world coordinates, with the normal direction reversed on mirrored tiles.

Run `node scripts/river-gravel.mjs` with ImageMagick 7 to regenerate the surface data. The [bake](../../scripts/river-gravel.mjs) estimates the rounded shape of each pebble from its distance to nearby crevices and adds fine mineral relief. The material is synthetic and its physical properties are estimates. No Quixel assets were used.

The [instanced stones](../../src/riverStone.ts) share the [andesite atlas](andesite.md) with the retaining walls. Nearby boulders use 1,620 triangles each and distant ones use 180. The local water height and gradient determine the wet band on each stone. A [single-channel wake map](../../src/riverbar.ts) follows the channel around bends. The [stream shader](../../src/riverSurface.ts) estimates the refracted view into the gravel from the terrain depth sampled at each water vertex. Reflections use the sky, bank shade and rock footprints. The river needs no additional scene render.

## Generation prompt

Photorealistic-natural. Generate a 2048x2048 square, seamless tileable PBR base color texture. Straight down orthographic, cross-polarized photogrammetry of a 2.8 metre square gravel bar from a volcanic mountain stream near Mount Fuji, Japan. Entire image filled edge to edge with densely interlocked, worn subrounded flattened andesite pebbles, irregular fractured edges softened by water. Broad organic variation of sizes, some palm-sized cobbles 10–18 cm wide, hundreds of 3-7cm pebbles, much finer grit and earthy sand packed into gaps. Mixed muted blue graphite, warm grey, occasional pale quartz flecks, subtle olive patina and scattered rust brown stones. Detailed mineral mottling and pinholes. Natural patches of finer material interspersed with larger stones. Diffuse neutral overcast illumination, dry matte midtones, only soft local occlusion in crevices. Perfect sharp detail across whole plane, matching opposite edges. No directional lighting, gradients, highlights, water, plants, borders, labels or horizon. Real geology, no decorative polished stones.
