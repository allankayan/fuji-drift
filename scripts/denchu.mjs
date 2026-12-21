// Rebuild the packed utility pole material from the local colour atlas.
// Normal XY, perceptual roughness, metal coverage. Keep the dielectric
// alpha nonzero so WebP encoders preserve the other three channels.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const path = 'assets/world/denchu'
const width = Number(execFileSync('magick', ['identify', '-format', '%w', path + '.webp']))
const size = width * width
const rgb = execFileSync('magick', [path + '.webp', '-depth', '8', 'rgb:-'], { maxBuffer: size * 4 })
const relief = new Float32Array(size)
const data = Buffer.alloc(size * 4)
const clamp = (x) => Math.min(1, Math.max(0, x))
const encode = (x) => 4 * Math.round(clamp(x) * 63)
for (let i = 0; i < size; i++) {
  const r = rgb[3 * i],
    g = rgb[3 * i + 1],
    b = rgb[3 * i + 2]
  const light = (r + 2 * g + b) / 1020
  const right = i % width >= width / 2
  let roughness,
    metal = 0
  if (i < size / 2) {
    // Deeper checks in cedar. In the concrete depress the pores, leaving
    // staining nearly flush so the long ochre trails don't look embossed.
    const pit = clamp((0.44 - light) * 4)
    relief[i] = right ? light * 1.15 - 0.17 * pit : light * 0.56 - 0.27 * pit
    roughness = (right ? 0.81 : 0.88) - 0.13 * light + 0.12 * pit
  } else {
    const oxide = clamp((r - b - 5) / 34)
    if (right) {
      // Chipped enamel exposes primer and rust below the film.
      relief[i] = 0.12 * light - 0.27 * oxide
      roughness = 0.38 + 0.29 * (1 - light) + 0.32 * oxide
    } else {
      relief[i] = 0.18 * light + 0.13 * oxide
      roughness = 0.53 - 0.22 * light + 0.42 * oxide
      metal = 0.83 * (1 - oxide)
    }
  }
  data[4 * i + 2] = encode(roughness)
  data[4 * i + 3] = 8 + Math.round(30 * metal) * 8
}
for (let y = 0; y < width; y++) {
  for (let x = 0; x < width; x++) {
    const i = y * width + x
    const slope = (stride, p) => {
      const t = p % (width / 2)
      if (t < 3 || t >= width / 2 - 3) return 0
      return relief[i - stride] - relief[i + stride] + 0.42 * (relief[i - 3 * stride] - relief[i + 3 * stride])
    }
    const dx = slope(1, x),
      dy = -slope(width, y)
    const length = Math.hypot(dx, dy, 1)
    data[4 * i] = 128 + 4 * Math.round((31 * dx) / length)
    data[4 * i + 1] = 128 + 4 * Math.round((31 * dy) / length)
  }
}
writeFileSync(
  path + '-surface.webp',
  execFileSync(
    'magick',
    ['-size', width + 'x' + width, '-depth', '8', 'rgba:-', '-define', 'webp:lossless=true', 'webp:-'],
    { input: data, maxBuffer: data.length }
  )
)
