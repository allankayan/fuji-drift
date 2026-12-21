# Houses east of the river

[Architectural study](../../concept/photoreal/29-east-bank.webp) · [In-game details](../../concept/east-bank-details.webp) · [Before and after](../../concept/east-bank-comparison.webp) · [Driving views](../../concept/east-bank-chase.webp)

The comparison shows the drafts on the left and the new buildings on the right. The detail views follow the study’s layout, with the cart shed and balcony house above the small field shed and tiled cottage. [Start the replay on the descent](http://127.0.0.1:5173/#experienced/93) to see them from the road.

The [survey](../../src/farmLots.ts) covers thirteen properties between the upper granary and the lake. The [grocery](../../src/market.ts) at the lower bridge is the fourteenth. Its tiled gable, bicycle and striped awning remain visible from the bend. The side facing the bridge now has a produce counter with its own loading porch.

- On the descent near 2.47 km, look beyond the guardrail for laundry drying on the first balcony, a tiled house behind the cherry tree and timber doors on runners.
- Above the rice fields, the shed on the south bank sits six map units farther south than the draft, about 5.2 metres, to clear the paddy wall. The other centres are unchanged. Each doorstep has a level pad cut into the underlying terrain.
- At Cherry Lane, the two-storey home has a wood store under the gable that faces the approaching car. The lower boathouse faces the lake.
- Open [Village approach](http://127.0.0.1:5173/#shop) or press **1** for the front of the shop. **7** looks across the paddies from Farm bends. In map view, zoom in or orbit above the terraces to check the other elevations.

## Construction and lighting

[Houses](../../src/farmHouses.ts) share a local frame for raised verandas, lattice doors, recessed windows, timber balconies and tied reed blinds. [Work buildings](../../src/farmWork.ts) have open bays with beams, sliding leaves, handcarts, split wood, ladders and crates. Tools and shelves on the far wall use a recessed image panel. Plaster, reflective glazing, ceramic tile and smaller pieces reuse the village materials.

[Pressed sheets](../../src/farmRoof.ts) overlap from gutter to ridge. Each has nine flutes, fixings and a separately tinted patch of paint or zinc. The [surface shader](../../src/farmSurfaces.ts) uses the engine’s standard GGX lighting and baked landscape shadows. It filters the corrugated normals and broadens highlights as the ridges recede. A flat mesh takes over outside the detailed range. Window glass samples the existing car probe. The steel uses a sky approximation so it can also appear in the probe.

Instancing keeps fittings, roof sheets and frames grouped by the house origin, with visibility based on the actual mesh bounds. Close joinery fades with distance. Ground and floor contact patches share a single multiply pass. The [R8 yard mask](../../src/homesteads.ts) puts both banks in one texture, including the worn paths to the doors.

## Texture sources

The built-in image generator produced the architectural study and three original colour images. These are synthetic materials with estimated surface response. No Quixel assets or measured scans are included. The sizes below are the native outputs. The prompts record the requested sizes.

| Surface | Colour in sRGB | Linear RGBA data |
| --- | --- | --- |
| Cedar siding and beams | [sugiita.webp](sugiita.webp) · 1254 × 1254 | [sugiita-surface.webp](sugiita-surface.webp) · tangent normal XY, roughness, cavity visibility |
| Oxide primer on galvanized sheet | [totan.webp](totan.webp) · 1254 × 1254 | [totan-surface.webp](totan-surface.webp) · tangent normal XY, roughness, exposed metal |
| Recessed storage wall | [naya.webp](naya.webp) · 1774 × 887 | Diffuse with a recess mask in the shader |

Run `node scripts/farm-surfaces.mjs` with ImageMagick 7 to regenerate the two losslessly packed maps from the colour tiles. The [converter](../../scripts/farm-surfaces.mjs) separates fine rough grain, board seams and flaking primer at different scales. The shader reverses the corresponding normal component on each mirrored tile.

## Generation prompts

### [29-east-bank.webp](../../concept/photoreal/29-east-bank.webp) · 1536 × 1024

Use case: photorealistic-natural. Landscape 3:2 architectural modelling reference contact sheet. Four full bleed equal documentary photos arranged 2 by 2, no margins or text. Four different old Japanese farm buildings in Yamanashi on terraced rice paddies above Lake Kawaguchi. Luminous morning sunlight. Each building seen WHOLE, in three-quarter corner view, from 3m high across a gravel road. Beautifully authentic rich handmade detail. Weathered silvery brown cedar, uneven rusted red tin roofs with faded silver patches, blue grey ceramic tile, clay plaster, exposed rafters, aged dusty carpentry. Top left low shed with rusty tin gable roof, partly open deep timber work bay full of farming tools and stacked split logs, exterior sliding wooden plank doors, recessed loft slats, crates, small old blue handcart. Top right two-storey dark wood farmhouse, rusty gable roof, upper loft plaster gable with black timber trim, inset veranda balcony, glazed sliding doors and laundry, lower attached side work shed, gutters. Bottom left little tin roof rice hut with deep lean-to overhang, sawn timber, bamboo, shovels and crates. Bottom right lakeside Japanese cottage with charcoal kawara tiled roof, low covered engawa veranda, glass sliding doors, fine lattice, potted hydrangeas and terracotta pots. No people, no vehicles, no signage, no watermarks.

### Cedar

Use case: photorealistic-natural. 2048x2048 seamless PBR albedo texture, square, extremely sharp photogrammetry quality. Orthographic perpendicular cross-polarized scan of a 2.4m square section of real decades-old Japanese sugi cedar plank exterior siding. Exactly 14 vertical boards tightly butted, full height, narrow dark seams, different widths within reason. Highly detailed dry silvery grey driftwood and muted warm walnut brown variation board by board, sun bleached, fine etched growth rings, sparse small knots, hairline splits, scattered pairs of dark rusty nail heads, subtle dark moisture streaks, traces of pale warm grain. Very tactile with fine natural fibers. Neutral colors, flat evenly lit and de-lit. Edge to edge. Repeating tile both directions. No battens or horizontal cuts, no trim, no perspective, no shadows or lighting gradients, no vignette, no text, no other objects.

### Zinc

Use case: photorealistic-natural. Square 2048x2048 seamless repeatable PBR albedo, extremely sharp photogrammetry quality. Flat orthographic overhead scan of an old Japanese farm shed roof material BEFORE profiling. A SINGLE FLAT smooth sheet of aged galvanized steel with streaky patches of weathered burnt sienna red oxide primer and iron rust. A 3m square sample edge to edge, 55% faded warm rust reds, 45% dull light silvery blue-grey zinc exposed in elongated islands and flaked patches. Distinct fine vertical streaking from rain runoff, fine scratch lines, granular pitting, tiny speckled oxidized transitions, broad organic variation. Neutral colors, flat cross polarized diffuse, no directional lighting. Tileable on both axes. No corrugations, no joints, no folds, no holes, no seams, no objects, no text, no cast shadows, zero perspective, no vignette. NOT an illustration.

### Storage wall

Use case: photorealistic-natural. Wide 2:1 2688x1344 photorealistic environmental texture. Straight-on orthographic view INTO the shadowed back of a Japanese farm shed. A single continuous full-bleed wall inside an old Yamanashi storage barn 8 metres wide and 4 metres high. The wall is made of dark aged vertical cedar with horizontal wooden beams. Against it hang a couple of long old straw brooms, iron hoes, two coils of tan rope, a roll of blue hose, bamboo ladders. Old wooden shelves on right with little red plastic crates, metal buckets, two dusty cream rice sacks, stacks of patinated drawers. Piles of split firewood on left. Extremely detailed authentic rural Japanese workshop clutter with subdued natural colors, dark recesses. Soft indirect frontal fill light inside a dim shed, crisp atmospheric occlusion. Fill frame edge to edge with ONLY the interior back wall from floor line to ceiling, no margins. No foreground, no roof, no floor visible, no ceiling, no entrance frame, no outside, no perspective distortion, no sunlight, no windows, no people, no readable text or watermarks.
