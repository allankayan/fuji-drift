// Offline conversion. The generated WebPs are the canonical colour sources.
// Store tangent XY, perceptual roughness and height in a single linear fetch.
// The derived channels are estimates, not measured photogrammetry.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const clamp = (x) => Math.max(0, Math.min(1, x))
const n = 896
const size = n + 'x' + n
const at = (x, y) => ((x + n) % n) + n * ((y + n) % n)

function blur(src, radius) {
  const temp = new Float32Array(src.length)
  const out = new Float32Array(src.length)
  for (let y = 0; y < n; y++) {
    let v = 0
    for (let i = -radius; i <= radius; i++) v += src[at(i, y)]
    for (let x = 0; x < n; x++) {
      temp[at(x, y)] = v / (2 * radius + 1)
      v += src[at(x + radius + 1, y)] - src[at(x - radius, y)]
    }
  }
  for (let x = 0; x < n; x++) {
    let v = 0
    for (let i = -radius; i <= radius; i++) v += temp[at(x, i)]
    for (let y = 0; y < n; y++) {
      out[at(x, y)] = v / (2 * radius + 1)
      v += temp[at(x, y + radius + 1)] - temp[at(x, y - radius)]
    }
  }
  return out
}

for (const [name, strength, roughness] of [
  ['binder', 1.65, 0.71],
  ['pumice', 2.85, 0.83],
  ['slurry', 3.35, 0.59],
  ['yamazakura', 2.64, 0.89],
  ['scree', 2.95, 0.87],
  ['flaking', 1.27, 0.56],
  ['kawa', 3.26, 0.77],
  ['kyoryo', 1.52, 0.78],
  ['taika', 2.45, 0.87],
  ['bund', 2.3, 0.81],
  ['itakura', 2.45, 0.84],
  ['hinoki', 2.16, 0.69],
  ['gelcoat', 1.53, 0.42]
]) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(name)) continue
  const path = 'assets/world/' + name
  const pixels = execFileSync('magick', [
    path + '.webp',
    '-resize',
    size + '!',
    '-colorspace',
    'gray',
    '-depth',
    '8',
    'gray:-'
  ])
  const lum = Float32Array.from(pixels, (v) => v / 255)
  const lo = blur(blur(lum, 9), 13)
  const mid = blur(lum, 2)
  // Suppress large illumination changes, retain the raised lips of clustered
  // stones. Wrap the sample footprint on both axes at every filter scale.
  const h = lum.map((v, i) => clamp(0.5 + (v - mid[i]) * 1.34 + (mid[i] - lo[i]) * 2.3))
  const relief = blur(h, 1)
  const rough = blur(
    h.map((v, i) => Math.abs(v - relief[i])),
    2
  )
  const data = Buffer.alloc(n * n * 4)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const k = at(x, y)
      function slope(u, v) {
        const a = at(x - u, y - v),
          b = at(x + u, y + v)
        return strength * (0.36 * (h[a] - h[b]) + 0.64 * (relief[a] - relief[b]))
      }
      const dx = slope(1, 0),
        dy = slope(0, -1)
      const scale = 127 / Math.hypot(dx, dy, 1)
      // The seams of dry stone are dark and recessed. Preserve these broad
      // forms in alpha so displacement and crevice shading agree at every LOD.
      const height =
        name === 'scree'
          ? clamp(2.42 * lo[k] + 0.72 * mid[k] - 0.36 + 0.2 * relief[k])
          : 0.42 * h[k] + 0.58 * relief[k]
      const channels = [
        128 + scale * dx,
        128 + scale * dy,
        255 * clamp(roughness + 0.99 * rough[k] - 0.31 * (h[k] - 0.3)),
        255 * height
      ]
      // Quantise before lossless encoding to keep independent channels intact.
      for (let i = 0; i < 4; i++) data[4 * k + i] = Math.min(255, 4 * Math.round(channels[i] / 4))
    }
  writeFileSync(
    path + '-surface.webp',
    execFileSync(
      'magick',
      ['-size', size, '-depth', '8', 'rgba:-', '-define', 'webp:lossless=true', 'webp:-'],
      { input: data, maxBuffer: data.length }
    )
  )
}
