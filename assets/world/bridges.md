# Bridge materials

The [upper crossing](../../concept/targets/05-upper-bridge.png) uses two pale box rails and a broom-finished deck. The [village crossing](../../concept/targets/09-lower-bridge.png) keeps the asphalt, bronze nameplates and three round rails. [The village detail study](../../concept/photoreal/16-village-bridge.webp) guides the paint loss, lichen and reflectors.

Each pair is 2048 × 2048. The colour WebPs are the canonical sources. The linear surface WebPs store tangent normal X and Y in red and green and perceptual roughness in blue. The final channel depends on the material.

| Surface | Colour | Packed data | Alpha |
| --- | --- | --- | --- |
| Curbs, girders and end posts | [Cast](bridge-cast.webp) | [Surface](bridge-cast-surface.webp) | Cavity light |
| Railings and hardware | [Enamel](bridge-enamel.webp) | [Surface](bridge-enamel-surface.webp) | Exposed zinc |
| Upper deck | [Deck](bridge-deck.webp) | [Surface](bridge-deck-surface.webp) | Relative height |

The built-in image generator returned 1254 × 1254 source images. The bake assembles overlapping patches at native pixel density with offset rows, horizontal flips and feathered seams. Surface values are estimates derived from the colour and inferred material coverage. The rail shader adds fine flaking and local reflections, and the masonry shader adds dampness and moss.

Run `node scripts/bridge-surfaces.mjs` from the project root with ImageMagick installed to rebuild all three surface maps from the colour tiles. To replace the colour tiles as well, pass the three original source PNG paths in cast, enamel, deck order.

## Generation prompts

### Cast concrete

Use case: photorealistic-natural. Game PBR albedo texture source 2048x2048 square, extremely sharp orthographic photogrammetry quality. One continuous flat face of aged Japanese mountain bridge cast concrete, a 2.4 metre square sample of mottled mid grey exposed mineral concrete with fine visible charcoal and buff aggregate, tiny casting air holes, pitting and spalled chips, faint vertical rainwater and dark mineral runoff streaks under the top edge, scattered small ivory lichen colonies and traces of dark olive moss near the bottom edge. Damp, worn, decades of history, realistic restrained color. Texture fills every pixel. Perfectly frontal, infinitely flat neutral diffuse cross polarized lighting, no light gradients, no cast shadows. Seamless horizontal repeat. No edges, joints, geometric features, perspective, writing, borders, vegetation, objects or presentation. One single surface only.

### Enamel

Use case: photorealistic-natural. 2048x2048 square game PBR texture source. Photogrammetric flat diffuse albedo of an antique Japanese road bridge painted steel surface. Close-up of a single continuous plane of chalky, faded very pale cool ivory white enamel over galvanized steel. Many tiny irregular scattered flaking chips in paint expose charcoal grey zinc with pinpoint freckles of dark burnt sienna rust blooms, a few clustered fingernail-size flakes and thin pale ochre weeping trails below them, fine scratches and realistic fine weathering. 90 percent paint intact. One metre square sample. Hyper detailed sharp macro photography, flat even cross-polarized overcast light, no directional shadows or specular. Seamlessly tileable full bleed. No edges, objects, seams, joints, bolts, text, frame, vignette or perspective. Single texture only.

### Concrete deck

Use case: photorealistic-natural. Full bleed square 2048x2048 game material diffuse basecolor. A true orthographic top down cross-polarized photogrammetric survey of a single continuous old weathered pale warm-gray CONCRETE road deck in the mountains of Japan, seamless tile. 3 metres across. Very fine parallel horizontal broom finish still faintly visible, partly worn smooth, darker rubbed areas of subtly exposed speckled stone aggregate. Scattered tiny white and charcoal stone inclusions, slight chalky patches, fine gritty roughness. Two very fine irregular branching hairline fracture lines in the concrete fading away at tips and with a little spalling at a few points along the lines. A few faint brown earth stains, decades of use. Ultra realistic sharp 1:1 naturalistic detail, even flat neutral overcast light, no shadows. Completely flat, no joints, no straight lines, no edges, no perspective, no asphalt, no paint or road markings, no objects, no text, no vegetation, no borders. One continuous texture only.
