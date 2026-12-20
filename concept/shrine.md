# Upper shrine · Clockwise lap

The [earlier study](photoreal/05-upper-shrine.png) looked downhill into the opposite turn. On the clockwise lap the gate appears ahead at **1.22 km**, then passes on the left. The road continues right past the orange mirror.

## From the steps

Open [Shrine approach](http://127.0.0.1:5173/#shrine-approach) or press **2**, then **H** to hide the controls. The camera looks northwest from the path. A higher viewpoint shows the tread edges and the base of the gate.

| Photographic target | In game |
| --- | --- |
| ![Torii and stone lanterns](targets/02-shrine-approach.png) | ![Updated shrine approach](gameplay/shrine-approach.jpg) |

[Original game view](gameplay/shrine-approach-before.jpg) · [Updated game view](gameplay/shrine-approach.jpg) · [Full target](targets/02-shrine-approach.png)

## From the car

Open [Upper shrine](http://127.0.0.1:5173/#shrine), press **H**, then **Space** to play. The game keeps the same chase camera and bend as the original capture. The trees leave a clear view of both posts as the car turns in.

| Photographic target | In game |
| --- | --- |
| ![Clockwise right bend](photoreal/19-shrine-bend.png) | ![Updated chase camera](gameplay/shrine-bend.jpg) |

[Original game view](gameplay/shrine-bend-before.jpg) · [Updated game view](gameplay/shrine-bend.jpg) · [Turn-in](gameplay/shrine-turn.jpg) · [Full target](photoreal/19-shrine-bend.png)

## Materials and geometry

[The shrine model](../src/shrine.ts) shares one [texture atlas](../assets/world/shrine.webp) across the painted wood, granite, moss and cedar. The [normal map](../assets/world/shrine-normal.webp) comes from `node scripts/relief.mjs shrine`. The sagging rope has three twisted strands and folded paper streamers. The plaque reads 山神社. The roof, lattice, lanterns and worn granite steps have their own geometry.

## Image prompts

The built-in image generator produced the two targets and the color atlas. The game captures are from the live WebGL scene at 1536 × 864.

### Approach

Inputs in order were the [original footpath capture](gameplay/shrine-approach-before.jpg) and the [earlier chase study](photoreal/05-upper-shrine.png).

> Create a single full-bleed wide 16:9 live-action photograph for Fuji Dirt Rally. Image 1 is the current game view from the footpath and is the EXACT composition blueprint. Image 2, the old chase painting, is ONLY for the photographic look, atmosphere, and shrine materials. No car, no road or guardrail. Reshoot image 1 in real life in the forest of Yamanashi, Japan, keeping its lens, gate size and centered head-on framing, steps, lanterns and right flowering cherry. A weathered vermilion wooden myojin torii with authentic curved black cap and black post sleeves, flaking red paint revealing gray wood, a small dark framed kanji plaque, twisted straw shimenawa with three folded white shide. Two beautifully sculpted, aged stone toro lanterns beside ancient uneven granite steps with mossy stone curbs. Behind the gate, clearly visible between its posts, bring the modest old shaded worship hall closer with a graceful dark sweeping roof, weathered timber lattice doors and deep eaves. Frame both sides with towering old cedar trunks, dense layered forest canopy behind and above gate, very little sky, cool hazy depth. A luminous pale blush flowering cherry frames the upper right, moss, ferns, fallen petals and leaf litter softening the damp earth path. Flecks of bright late morning sunlight across the stairs, gate and foliage, rich natural shadow. True photographic texture and believable optics, no illustration, no trace of 3D rendering, no HDR, no human figures, no overlay, no border.

### Clockwise bend

Inputs in order were the [original chase capture](gameplay/shrine-bend-before.jpg) and the [new approach target](targets/02-shrine-approach.png).

> Create a single full-bleed wide 16:9 live action motorsport photograph in rural Yamanashi for Fuji Dirt Rally. Image 1 is the exact current CLOCKWISE gameplay chase camera and blocking reference. Match the car scale and position, road direction and width, gate position and size, camera, grade, guardrail on LEFT and orange convex mirror on RIGHT. Reshoot every surface as real life with the intimate natural photographic look and exact Japanese shrine design of image 2, the new footpath concept. Sunny spring morning just after rain, tall dark layered Japanese cedars rising out of moss, leaf litter and ferns. Dappled shaft light and slight atmospheric humidity between the trees. The narrow damp earthy gravel rally road hooks distinctly RIGHT; outside the bend just ahead in the center of the image a short footpath leads up worn moss-edged stone steps to a single beautiful weathered vermilion torii with dark plaque, sacred rope and three white shide, paired sculpted stone lanterns, dark sweeping timber worship hall beyond. One pale pink flowering cherry flanks the gate on its right. Blue metallic Nissan Skyline GT-R R34 with four round taillights and white Japanese plate 34-77, natural reflections of the trees and a little road grit, beginning a right hand turn. Real lens, truthful colors, soft shafts of light, dimensional air. No CGI, no illustration or artificial HDR, no UI, lettering overlays, people, border, watermark, or additional vehicles.

### Surface atlas

> A square 1:1 PBR albedo texture atlas for a weathered forest shrine in Japan. Exactly FOUR equal square flat material scan photographs in a perfect 2x2 grid, edge to edge, absolutely no borders or gaps, no writing. Each quadrant shows about 1.8 meters of material in extreme fine detail, lit in flat even diffuse overcast light, orthographic, no perspective, no shadows, no highlights. TOP LEFT: authentic rich vermilion red-orange aged painted wood from a torii pillar, straight vertical grain, fine vertical cracks, a scattering of little flakes of paint missing showing dark old gray wood, still 88% saturated vermilion. NO plank seams. TOP RIGHT: aged shrine granite, medium gray rough salt and pepper stone with mineral speckles, pitting, weathered streaks, small patches of pale lichen. A single continuous surface, no seams or blocks. BOTTOM LEFT: same dark old gray granite, now 65 percent covered by irregular islands of lush olive green velvety moss, yellow-green lichen speckles. BOTTOM RIGHT: weathered, silvered dark brown Japanese cedar timber vertical grain with knots and fine splits, NO seams. Flat, seamless fine photographic surface detail in every quadrant. No objects, frames, labels, or watermarks.
