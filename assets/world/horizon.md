# North Shore horizon

The game loads two local WebPs. [The horizon shader](../../src/horizon.ts) samples both for the main view, lake and car probe. The top of the atmosphere stays fixed to the compass. The land sits on a cylinder with a radius of 6,600 map units centred on (600, 710). Its waterline is at Y = 0. Lake geometry extends past the cylinder and the water shader clips it to that radius. The lake traces reflected rays from the wave surface.

## Source and rebuild

Use ImageMagick 7 with HDRI and WebP support. Run both commands from the repository root. The large source HDR is only needed to rebuild the clouds.

```sh
node scripts/ranges.mjs
node scripts/sky.mjs /path/to/kloofendal_48d_partly_cloudy_puresky_16k.hdr
```

[day-sky.webp](day-sky.webp) derives from [Kloofendal 48d Partly Cloudy (Pure Sky)](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) by Greg Zaal and Jarod Guest, released under CC0 by Poly Haven. The [16K Radiance HDR](https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/16k%2B/kloofendal_48d_partly_cloudy_puresky_16k.hdr) has SHA-256 `8d19cc94c96d796e050230b1b6c745355ffcadf8fa5c32c1a649dca20e0fb88d`. The bake compresses the solar highlights so the game can light the sun separately. It preserves horizontal detail in the lowest 18° and progressively reduces vertical resolution toward the zenith. Three 4,080 × 1,344 strips with eight pixels of padding fit in a 4,096 × 4,080 texture.

[ranges.webp](ranges.webp) uses the existing summit, yamanami, misaka, aokigahara, foothills and kaido images. The bake follows each ridge, removes the sky and registers the shores. The inland Kaido section borrows a narrow band of Misaka shoreline. The result uses three 4,064 × 544 strips with 16 pixels of padding. The first 900 pixels run from the eastern edge of the Fuji section to the summit. The bake verifies that the encoded WebP preserves the premultiplied colours even where coverage is zero.

Both atlases include their neighbours in the horizontal padding. Keep padding, mip limits, strip dimensions and sky elevation mapping in sync with the shader. Inspect the joins by panning from the [pier](http://127.0.0.1:5173/#view/10), then compare the [lookout](http://127.0.0.1:5173/#fuji-lookout), [descent](http://127.0.0.1:5173/#chase) and [lower bridge](http://127.0.0.1:5173/#view/9).
