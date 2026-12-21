# Wayside shrine on the Fuji descent

Open [Downhill chase](http://127.0.0.1:5173/#chase) and press the right arrow 13 times to see the shrine on the left. The [descent study](photoreal/01-fuji-descent.png) sets the view over the lake. The [upper shrine study](targets/02-shrine-approach.png) informed the gate, lanterns and timber detailing.

The [wayside model](../src/wayside.ts) shares the torii, lanterns and plaque with the upper shrine. The hall, terrace and PBR material are specific to this site.

## Surface maps

The built-in image generator produced the [base color atlas](../assets/world/wayside.webp). Each quadrant has a separate finish. Run `node scripts/surface.mjs wayside` with ImageMagick installed to rebuild the [linear surface atlas](../assets/world/wayside-surface.webp). Red and green encode the tangent normal's X and Y components, blue encodes roughness, and alpha encodes local height for crevice shading. The values are estimates derived from color and local contrast. The lacquer mask places chipped paint below the intact surface.

## Generation prompt

> Use case: photorealistic-natural. Production video game PBR base color atlas, a square high resolution contact sheet of FOUR orthographic texture scans in a precise 2 by 2 grid. Each square flush edge to edge, exact quadrants, no frames gaps dividers text numbers or objects. Materials of a historic lakeside Shinto shrine. Flat cross-polarized diffuse albedo only. Even lighting, sharp macro detail across all surfaces, no perspective, no directional shadows, no highlights. Each quadrant fills its square with one continuous material, no boards or seams.
>
> TOP LEFT: a single surface of rich saturated warm vermilion red lacquer over old Japanese cedar. Fine strictly vertical grain through the paint. Japan torii pillar, patina of age, fine cracks, scattered irregular islands of flaked-off red revealing warm silver-grey split raw wood, worn elongated open scratches, yet 85 percent of area is still bright deep cinnabar red. No white paint.
>
> TOP RIGHT: weathered warm medium grey Japanese granite, hewn by hand many years ago, visible small crystalline mineral grains, pitted areas and pale sage and ivory crustose lichen in delicate irregular colonies, streaks of dark rain staining.
>
> BOTTOM LEFT: same old weathered granite stone, partially overgrown with lush soft patchy cushions of velvety golden olive green moss, broken up by extensive grey bare stone and lichen, 50 percent moss.
>
> BOTTOM RIGHT: aged dark honey brown Japanese cypress timber with very fine long vertical grain, a few knots and vertical splits and silvery sun bleached veins, warm natural wood. No slats, no plank divisions, no edges.
>
> True photogrammetry quality, full bleed beautiful real material scans.
