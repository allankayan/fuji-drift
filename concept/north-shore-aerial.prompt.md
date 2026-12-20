# North Shore · Clockwise lap

[Route drawing](north-shore-layout.png) · [Morning](north-shore-aerial.png) · [Late afternoon](north-shore-evening.png) · [Map gallery](north-shore-spots.html)

The 3.56 km lap starts westbound on the village asphalt. At about 230 m, the road turns to gravel. Pass the western fork and climb the cedar switchbacks to the shrine and lookout. Cross the upper bridge, pass the timber yard and descend through the terraces. Follow Cherry Lane past the single pier and the striped grocery awning. The asphalt resumes around 3.33 km for the lower bridge and village, where two lanes lead down to the paired piers.

## Drawing

Run `node --experimental-strip-types scripts/layout.mjs` with librsvg's `rsvg-convert` on your path. The [drawing script](../scripts/layout.mjs) samples the [route](../src/map.ts) at intervals of at most two map units. North is up. East increases x and south increases z. The road, bridges, piers, shop, village lots and cherry trees use game data. Fields and woodland are simplified and some symbols are enlarged for legibility. The aerials are visual interpretations. Use the game coordinates for precise placement.

## Morning

The built-in image generator used the updated drawing first and the previous version of `concept/north-shore-aerial.png` from commit `de5191e` second.

Create one exquisitely photorealistic north-up aerial drone photograph in 4:3 landscape 1448x1086. Rebuild the rural Japanese mountain lakeside circuit shown in IMAGE 1. Trace the geometry of the first image as precisely as possible. IMAGE 2 is a previous photo for lighting, natural terrain, building materials and perspective only. Its dock positions and village layout are obsolete. Preserve the full aerial composition corner to corner, steep overhead angle, no horizon, no sky. No illustrated elements, graphic arrows, pins, symbols, outlines, diagrams, text or signage. Authentic natural-scale landscape photograph on a clear luminous spring morning, finely resolved details across the frame, ripples in translucent deep blue water, weathered timber and tiles, individual Japanese cedar canopies, natural shadows. Avoid toy or tilt-shift look.
Most important: the shoreline MUST match the first image. Exactly THREE wooden piers projecting straight down into the lake, each with a little L tip and two tiny white fishing skiffs. TWO piers close together DIRECTLY BELOW THE VILLAGE HOUSES at 32% and 36% across the frame, reaching down almost to bottom. ONE single pier at 68% across the frame directly below the first crest of the lakeshore S bend, with a footpath up to the road. NO docks or boats anywhere near left and right edges. Natural rocky shoreline at both outer edges.
Keep the exact single continuous circuit shape, widths, fork on left and both bridges of image 1. Warm pale gravel through the cedar hairpins on the left, around the top, then the right-hand terraced fields, rice paddies and sunflowers. Asphalt with dashed ochre center only through village and over lower bridge. Winding rocky whitewater river through center. Keep the red torii and shrine in the upper left with a clear path to the hairpin, little lookout pavilion and timber yard.
Below left, traditional Japanese village of small grey tiled and rust roofed houses down narrow garden lanes leading to the pair of docks. Open grassy corner at the western end of the asphalt, no house there, green trees at the west fork. One roadside shop with orange and white striped awning on the inland shoulder just RIGHT of lower bridge at 53.4% across, 70.5% down. Pink flowering cherry trees lining the lower right lakeside road, including a cluster on the inside of its S curve and a row between road and lake. Keep the road clear and visible.

### Western junction correction

The only input was the first morning result.

Make a single small local edit to this exact aerial photograph. Restore a missing short GRAVEL SIDE ROAD at the extreme left edge. At the left border of the photograph, 53 percent down from the top, just above the grassy clearing, a light tan narrow gravel road must enter the frame from offscreen left and run slightly diagonally downhill toward the right through the trees for about 120 pixels until it meets the big bend of the existing light tan main road, forming a visible Y junction in the woods JUST ABOVE the western end of the asphalt village street. The branch starts at left edge (0,577) and joins the main road at (116,610). Clear only the few trees in this small strip and give the branch a natural buff gravel surface with tire tracks like the main gravel road. No other changes. Retain all of the existing road and the full landscape, all three piers and their boats, the shop with striped awning, cherry blossoms, exact framing, identical light, sharp natural textures. Same north-up 1448x1086 4:3 crop. No graphics, words, arrows or lines.

## Late afternoon

The only input was the [corrected morning aerial](north-shore-aerial.png).

undefined

## Archived counterclockwise layout

The built-in image generator used the [gravel fork aerial](photoreal/gravel-fork-aerial.png) first and the then-current diagram second.

Edit photo 1, our original aerial of a Japanese lake village. Relocate exactly three landmark groups to the positions shown in diagram 2. Diagram 2 is ONLY a placement guide, never reproduce its colors, marks or shapes. Preserve image 1 completely everywhere else, including every road, bend and surface, two bridges, all mountain terrain, village, river and shoreline. Keep this exact photographic realism, sun and full landscape 4:3 crop at 1448x1086. No text, graphics, arrows, lines, circles or icons.
1. MOVE the single shrine compound with a red torii, stone stairs, dark tiled roof and pink cherry tree from the mid-left to the UPPER LEFT: put it in a small clearing JUST OUTSIDE the highest left-hand switchback exactly at the red mark on image 2 (11% from left, 17% from top), uphill to the LEFT of the hairpin, with a path facing the upper road coming in from the right. Clear the old location completely and replace with cedar trees. Keep the ENTIRE road and side branch beneath the old location unpaved tan GRAVEL.
2. Remove ALL jetties and moored boats directly below the cluster of village houses at bottom center-left. Restore a natural stony beach there. Relocate one small timber jetty with two little white skiffs to the far southwest shore, WEST of the buildings, just under the sunflower meadow at 10% of image width from left. See first dock in diagram.
3. Put the other TWO wooden piers with their little white fishing boats all the way over on the EASTERN shore, well RIGHT of the river, at the base of the fields and cherry trees (81% and 84% from left, 75% from top) as in diagram. They project down from the beach into open lake. Two distinct narrow timber-slat jetties ending in small elbows with tied skiffs and lines. No central pier. No other changes.

## Earlier gravel fork concept

The built-in image generation tool used a draft of the route diagram followed by the [previous aerial](photoreal/previous-aerial.png). The first draft showed the side lane as paved. The correction below supersedes that detail in the first prompt.

### Layout pass

Generate one photorealistic 4:3 landscape 1448x1086 north-up aerial drone photograph for Fuji Dirt Rally. Image 1 is the absolute geometry blueprint, trace this layout EXACTLY. Image 2 is ONLY the reference for photorealistic styling, light, village buildings and surrounding landscape. Its road layout and shrine location are obsolete. Keep the same full frame, north-up composition, no horizon, no sky. Realistic late morning Japanese mountain light and fine textures. No illustration, graphics, symbols, diagram lines, labels, numbers or text.
Top priorities:
1. ONE continuous drivable loop as in image 1. Preserve every small wiggle in the climbing switchbacks on the left and the newly curvier rolling gravel bends through the rice terraces and sunflowers right. Notice especially the big new up-down-up S curve through the cherry trees at bottom right leading to the lower bridge. No straightening, no forks except the one short side road at left. The light beige in image 1 is pale unmarked packed gravel. Include gravel the WHOLE way around the first bend in the bottom left, including past the fork.
2. The ONLY dark gray asphalt on the main loop is the short section along the BOTTOM from x191 y696 at the left edge of the village to x722 y784 just over the lower bridge. Sudden visible seam at each end. Asphalt must stop BEFORE curling up the western hill. Keep the short separate narrow charcoal side road from the left edge to the gravel curve, exactly as on image 1.
3. ONE vermilion torii gate at the red mark in image 1, near the very FAR LEFT EDGE (7 percent from left, 53 percent from top). Just ABOVE the narrow dark spur and to the LEFT of the first gravel bend, small steps to a vermilion gate, traditional tile-roofed shrine immediately behind it, a flowering cherry and cedar grove. The little path is off the road. NO shrine or access lane in the old central location by the river. Fill it with unbroken dense forest.
Follow the lake and stream of image 1. Exactly two bridges, upper concrete and lower asphalt. Preserve the modest fishing village along the southwest shore, timber houses, jetties and skiffs, deep blue lake with clear shallows, rice terraces, farm sheds, sunflowers, riverside boulders, log yard, high lookout and late morning dappled sun from image 2. No extra roads, no map overlays. The small red mark must become a real red wooden torii.

### Gravel correction

The only input was the output of the layout pass.

Edit this exact photorealistic aerial photograph. Required change: the short narrow DARK SIDE ROAD directly below the red shrine on the far LEFT of the picture MUST CHANGE TO LIGHT TAN GRAVEL. It runs from the very LEFT EDGE of the image just below halfway up, then diagonally down right, and joins the first big beige bend. Replace the ENTIRE dark spur all the way to the left edge with the same pale worn buff earth and stones as the main gravel road. Natural dusty wheel tracks. Absolutely no asphalt whatsoever in the woods or at this Y junction. Keep the dark asphalt on the separate village street across the BOTTOM of the image and the lower bridge exactly as it is. Keep the road shapes, every bend, geometry and bridges exactly unchanged. Remove the two small dark floating rectangles with light borders among the trees just above the timber yard at the top center-right. Replace those two artifacts with natural forest. Leave the two real timber sheds and log stacks. Otherwise keep everything identical. Same full 1448x1086 4:3 crop, real textures, natural light and photographic detail. No graphics, no labels.

## Previous aerial

The earlier photorealistic concept used the original illustration as its sole reference.

Convert this exact illustrated aerial view to a single exceptionally realistic high-resolution oblique drone PHOTOGRAPH of the north shore in rural Yamanashi, Japan, full bleed 4:3 landscape 1448x1086. Keep absolute image registration with the input. This will have existing map points laid over it. Every curve must remain in exactly the same place. Keep the crop, camera, scale, north at top, and all shoreline, rooftops, roads, bridges, fields, piers and water boundaries unchanged. No horizon. Use the reference as a blueprint for positions only. Reconstruct the scene as real world terrain at a real kilometer scale, captured by a large sensor aerial camera in clear late morning spring sunlight. Render the canopies as thousands of distinct Japanese conifers with realistic crown sizes and irregular shadows. Subdued varied natural greens and ochres, a few pale pink cherry trees, sunflowers, rice fields, clay tile and corrugated iron roofs, tiny genuine working fishing boats, a few docks, and realistic deep blue lake water with low ripples, stony green shallows and subtle sun glints. One winding road forms the EXACT same loop, pale compacted buff gravel clearly readable through trees across three folded switchbacks left, past lookout and across upper bridge then by timber yard on top, winding back through terraces right to the waterfront. Dark gray tarmac only at lower left through the village and lower bridge. Preserve the mountain river from top center under both bridges to bottom center. Natural distance haze at the very top. Deep focus everywhere. Fully photographic materials, absolutely no painting, outlines, stylization, cel shading, fantasy saturation, miniatures, tilt shift, captions, labels or overlays.
