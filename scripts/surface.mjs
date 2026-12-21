// Offline conversion. The generated WebPs are the canonical colour sources.
// Store tangent XY, roughness or cavity, and height in a single linear fetch.
// The derived channels are estimates, not measured photogrammetry.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const clamp = (x) => Math.max(0, Math.min(1, x))

for (const [name, strength, roughness] of [
  ['binder', 1.65, 0.71],
  ['pumice', 2.85, 0.83],
  ['slurry', 3.35, 0.59],
  ['churned', 0.042, 0.83],
  ['clay', 2.45, 0.59],
  ['yamazakura', 2.64, 0.89],
  ['scree', 2.95, 0.87],
  ['flaking', 1.27, 0.56],
  ['kawa', 3.26, 0.77],
  ['kyoryo', 1.52, 0.78],
  ['taika', 2.45, 0.87],
  ['bund', 2.3, 0.81],
  ['naedoko', 2.8, 0.48],
  ['ine', 1.24, 0.54],
  ['itakura', 2.45, 0.84],
  ['hinoki', 2.16, 0.69],
  ['wayside', 1.7, 0.81],
  ['gelcoat', 1.53, 0.42]
]) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(name)) continue
  // Match the native pumice and slurry tiles for all four layers of the
  // road array. Keep broad features the same size in road coordinates.
  const gravel = name === 'churned'
  const cuts = name === 'clay' || gravel
  const leaf = name === 'ine'
  const n = leaf ? 1086 : cuts || ['pumice', 'slurry', 'naedoko', 'wayside'].includes(name) ? 1254 : 896
  const rows = leaf ? 1448 : n
  const size = n + 'x' + rows
  const radius = r => Math.round(r * n / 896)
  const at = (x, y) => ((x + n) % n) + n * ((y + rows) % rows)
  function blur(src, radius) {
    const temp = new Float32Array(src.length)
    const out = new Float32Array(src.length)
    for (let y = 0; y < rows; y++) {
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
      for (let y = 0; y < rows; y++) {
        out[at(x, y)] = v / (2 * radius + 1)
        v += temp[at(x, y + radius + 1)] - temp[at(x, y - radius)]
      }
    }
    return out
  }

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
  ], { maxBuffer: n * rows })
  const lum = Float32Array.from(pixels, (v) => v / 255)
  const lo = blur(blur(lum, radius(9)), radius(13))
  const mid = blur(lum, radius(2))
  // Suppress large illumination changes, retain the raised lips of clustered
  // stones. Wrap the sample footprint on both axes at every filter scale.
  const h = lum.map((v, i) => clamp(0.5 + (v - mid[i]) * 1.34 + (mid[i] - lo[i]) * 2.3))
  // On the torii scan exposed wood is lighter than the surrounding lacquer,
  // but recessed and rough. Use the red pigment as the remaining paint mask.
  const lacquer = name === 'wayside' && new Float32Array(n * rows / 2)
  if (lacquer) {
    const rgb = execFileSync('magick', [path + '.webp', '-resize', size + '!', '-depth', '8', 'rgb:-'], {
      maxBuffer: n * rows * 3
    })
    for (let y = 0; y < rows / 2; y++) for (let x = 0; x < n / 2; x++) {
      const i = at(x, y)
      lacquer[i] = clamp((rgb[3 * i] - rgb[3 * i + 1] - 53) / 80)
      h[i] = clamp(.64 * h[i] + .36 * lacquer[i])
    }
  }
  // For the coarser wheel cuts keep a smooth height for parallax and
  // a separate fine cavity mask. Base tiles supply their roughness.
  const relief = blur(h, cuts ? 2 : 1)
  const clumps = cuts && blur(mid, radius(4)).map((v, k) => {
    if (name === 'clay') return clamp(.5 + 3.7 * (v - lo[k]))
    // Soil fills the hollows between chips. Keep sharp broken tips above it.
    const stone = 2.85 * (mid[k] - lo[k]) + .36 * (relief[k] - .5)
    return clamp(.43 + 1.33 * (v - lo[k]) + Math.max(.18 * stone, stone))
  })
  // The dry gravel is viewed along a shallow ray. Its light-facing slopes
  // must follow the same heights as the ray, down to individual stones.
  const surroundings = gravel && blur(clumps, radius(10))
  const rough = !cuts && blur(
    h.map((v, i) => Math.abs(v - relief[i])),
    2
  )
  const data = Buffer.alloc(n * rows * 4)
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < n; x++) {
      const k = at(x, y)
      function slope(u, v) {
        const a = at(x - u, y - v),
          b = at(x + u, y + v)
        if (gravel) {
          // Here strength is relief in metres over a 3.2 m × 5.1 m tile.
          return strength * (clumps[a] - clumps[b]) * n / (2 * (u ? 3.2 : 5.1))
        }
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
      const cavity = gravel
        ? clamp(.5 + .55 * (h[k] - .5) + .9 * (clumps[k] - surroundings[k]))
        : h[k]
      let base = roughness
      if (lacquer) {
        // Top row is paint and bare stone, bottom row moss and cypress.
        if (y < rows / 2) base -= .39 * lacquer[k]
        else base = x < n / 2 ? .93 : .71
      }
      const channels = [
        128 + scale * dx,
        128 + scale * dy,
        255 * (cuts ? cavity : clamp(base + 0.99 * rough[k] - 0.31 * (h[k] - 0.3))),
        // Avoid losing XY and cavity data to WebP's transparent pixel cleanup.
        cuts ? Math.max(4, 255 * clumps[k]) : 255 * height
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
