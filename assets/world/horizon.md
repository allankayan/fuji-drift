# North Shore mountains and sky

[The mountain renderer](../../src/mountains.ts) draws opaque world-space terrain out to the skyline. A second, coarser mesh feeds a 192-pixel-per-face reflection shared by the lake and car. This reflection refreshes after 24 map units of horizontal travel. [The sky shader](../../src/horizon.ts) keeps the clouds fixed to the compass.

## Elevation and lighting

Terrain Tiles was accessed on 2026-12-21 from [AWS Open Data](https://registry.opendata.aws/terrain-tiles/). SRTM data courtesy of the U.S. Geological Survey. See [Mapzen Terrain Tiles attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). The input is [Skadi N35E138](https://s3.amazonaws.com/elevation-tiles-prod/skadi/N35/N35E138.hgt.gz), a 3,601 × 3,601 tile of one arc-second elevations. The bake verifies its SHA-256 before decoding it.

Fuji is scaled to roughly 40% in map units. The bake rearranges sections of nearby relief around the fictional road and lake. The summit is near (600, 1168, 8104). The far bank intersects the lake at Y = 0. [Shoreline trees and buildings](../../src/farShore.ts) use barycentric coordinates on the simplified triangles so they follow the rendered slopes.

The bake refines triangles according to projected elevation error from the course, matching shared edges across 16 sectors. Both meshes use the same positions. In [massif.bin](massif.bin) the little-endian header holds 33 unsigned 32-bit integers, the vertex count followed by 16 main and 16 reflection index counts. Signed 16-bit XYZ positions follow, with Y in eighths of a map unit, then unsigned 16-bit triangle indices.

[mountain-light.webp](mountain-light.webp) stores sunlight, sky visibility and snow retention on an eight-unit grid. Rebuild if the direction in [daylight.ts](../../src/daylight.ts) changes. [mountain-detail.webp](mountain-detail.webp) supplies repeating canopy, rock and snow detail. Both use linear data. The shader integrates molecular and aerosol density along each view ray so the valleys hold more haze than high peaks.

## Rebuild

Use ImageMagick 7 with HDRI and WebP support. Run from the repository root. The game ships the baked assets and needs no external data at runtime.

```sh
node scripts/mountains.mjs /path/to/N35E138.hgt.gz
node scripts/sky.mjs /path/to/kloofendal_48d_partly_cloudy_puresky_16k.hdr
```

## Shoreline homes

The distant homes share [one transparent WebP](shore-homes.webp) and one draw call. Each lake-facing plane occupies its own plot on the mesh. The shader tests alpha and writes depth so trees can obscure the rooftops. The texture has three columns and four rows with 128 × 64 pixels per cell. Keep those cells aligned through mip level 3.

The built-in imagegen tool generated the cutouts with this prompt. The source was resized to 384 × 256 and encoded with ImageMagick at WebP quality 96.

> Create a photorealistic transparent game texture atlas of Japanese rural lakeside houses. Landscape 1536 by 1024, exactly 3 columns by 4 rows, twelve evenly spaced rectangular cells, no visible grid. Each 512 by 256 cell contains one complete different isolated little grouping of two or three modest one- and two-story Japanese homes nestled among shrubs and one or two trees. Fill most of each cell's width with the group, leaving transparent margins on all sides. Absolutely separate all twelve groups. Ultra realistic sharp telephoto photographic cutouts as viewed from the opposite bank of Lake Kawaguchi with a level camera, straight across at roofline height, visible pitched roofs, no aerial or isometric views. Give each cluster a natural irregular silhouette with varying heights, some projecting eaves, overlapping gables, off-white plaster in warm low sunlight from the right, dark timber, slate gray ceramic tile roofs, occasional muted rusty red or blue-gray metal roof, dark bands of windows, shaded balconies, deep green bushes covering the foundations. Vary the angles and spacing within each group. Neutral clear contrast without haze. No ground plane, no water, no background, no sky, no large forest, no drop shadows, no people, no text, no labels, no outline. Genuine transparent alpha between buildings, around foliage and between groups.

## Sky

[day-sky.webp](day-sky.webp) derives from [Kloofendal 48d Partly Cloudy (Pure Sky)](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) by Greg Zaal and Jarod Guest, released under CC0 by Poly Haven. The [16K Radiance HDR](https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/16k%2B/kloofendal_48d_partly_cloudy_puresky_16k.hdr) has SHA-256 `8d19cc94c96d796e050230b1b6c745355ffcadf8fa5c32c1a649dca20e0fb88d`. The bake compresses the solar highlights so the game can light the sun separately. It preserves horizontal detail in the lowest 18° and progressively reduces vertical resolution toward the zenith. Three 4,080 × 1,344 strips with eight pixels of padding fit in a 4,096 × 4,080 texture.

Keep the horizontal gutters, mip limits, strip dimensions and sky elevation mapping in sync with the sky shader. Inspect the shoreline from the [pier](http://127.0.0.1:5173/#view/10), then compare the [lookout](http://127.0.0.1:5173/#fuji-lookout), [descent](http://127.0.0.1:5173/#chase) and [lower bridge](http://127.0.0.1:5173/#view/9).
