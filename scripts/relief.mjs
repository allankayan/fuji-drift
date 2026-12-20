// Offline only. Run with node scripts/relief.mjs from the repository root.
// Reconstruct a unit tangent normal from local luminance at two scales.
// Lossless WebP keeps the neutral point and avoids chroma subsampling.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

for (const [name, strength] of [
  ['alluvial', 2.4],
  ['wash', 2.65],
  ['clay', 3.2],
  ['basalt', 2],
  ['sawmill', 1.65],
  ['shrine', 1.85],
  ['ishigaki', 2.45],
  ['sugiBark', 1.7],
  ['slate', 1.25],
  ['cladding', 1.25],
  ['shikkui', 1.45],
  ['tile', 1.6],
  ['kawara', 1.42],
  ['tin', 1.15],
  ['hardware', 1.72],
  ['kohan', 1.48]
]) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(name)) continue
  const size = 768
  const path = 'assets/world/' + name
  const height = execFileSync('magick', [
    path + '.webp',
    '-resize',
    size + 'x' + size + '!',
    '-colorspace',
    'gray',
    '-depth',
    '8',
    'gray:-'
  ])
  const data = Buffer.alloc(size * size * 3)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sample = (u, v) =>
        height[Math.max(0, Math.min(size - 1, y + v)) * size + Math.max(0, Math.min(size - 1, x + u))]
      const slope = (u, v) =>
        (strength / 255) * (sample(-u, -v) - sample(u, v) + 0.4 * (sample(-3 * u, -3 * v) - sample(3 * u, 3 * v)))
      const dx = slope(1, 0),
        dy = slope(0, -1)
      const scale = 127 / Math.hypot(dx, dy, 1)
      const i = 3 * (y * size + x)
      data[i] = Math.round(128 + scale * dx)
      data[i + 1] = Math.round(128 + scale * dy)
      data[i + 2] = Math.round(128 + scale)
    }
  }
  writeFileSync(
    path + '-normal.webp',
    execFileSync(
      'magick',
      ['-size', size + 'x' + size, '-depth', '8', 'rgb:-', '-define', 'webp:lossless=true', 'webp:-'],
      { input: data, maxBuffer: 3 * size * size }
    )
  )
}
