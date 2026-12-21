// node scripts/andesite.mjs   (ImageMagick 7)
// The two squares are independent samples. Keep every filter footprint
// inside its own sample, including the broadest cavity estimate.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const file = 'assets/world/andesite'
const n = 1254,
  width = 2 * n,
  pixels = width * n
const atlas = execFileSync('magick', [file + '.webp', '-depth', '8', 'rgb:-'], { maxBuffer: pixels * 3 })
const data = Buffer.alloc(pixels * 4)
const clamp = (x) => Math.max(0, Math.min(1, x))
const light = new Float32Array(pixels),
  moss = new Float32Array(pixels)
for (let i = 0; i < pixels; i++) {
  const r = atlas[i * 3],
    g = atlas[i * 3 + 1],
    b = atlas[i * 3 + 2]
  moss[i] = clamp((g - b - 14) / 39) * clamp((g - r + 10) / 15)
  light[i] = (0.26 * r + 0.63 * g + 0.11 * b) / 255
}

for (const start of [0, n]) {
  const edge = (x) => Math.min(n - 1, Math.max(0, x))
  const at = (x, y) => start + edge(x) + width * edge(y)
  function blur(src, r) {
    const out = new Float32Array(pixels)
    for (let j = 0; j < n; j++) {
      let sum = 0
      for (let k = -r; k <= r; k++) sum += src[at(k, j)]
      for (let i = 0; i < n; i++) {
        out[at(i, j)] = sum / (2 * r + 1)
        sum += src[at(i + r + 1, j)] - src[at(i - r, j)]
      }
    }
    for (let i = 0; i < n; i++) {
      let sum = 0
      for (let k = -r; k <= r; k++) sum += out[at(i, k)]
      const column = new Float32Array(n)
      for (let j = 0; j < n; j++) {
        column[j] = sum / (2 * r + 1)
        sum += out[at(i, j + r + 1)] - out[at(i, j - r)]
      }
      for (let j = 0; j < n; j++) out[at(i, j)] = column[j]
    }
    return out
  }
  const grain = blur(light, 1),
    fracture = blur(light, 5),
    bed = blur(light, 19)
  const velvet = blur(moss, 3)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = at(x, y)
      function slope(u, v) {
        const diff = (field, d) => field[at(x - u * d, y - v * d)] - field[at(x + u * d, y + v * d)]
        return 1.16 * diff(light, 1) + 1.46 * diff(grain, 2) + 1.38 * diff(fracture, 5) + 0.29 * diff(velvet, 3)
      }
      const dx = slope(1, 0),
        dy = slope(0, -1)
      const scale = 0.5 / Math.hypot(dx, dy, 1)
      const crack = clamp((bed[i] - grain[i]) * 2.4 + (grain[i] - light[i]) * 1.9)
      const rough = 0.61 + 0.29 * velvet[i] + 0.19 * crack + 0.35 * Math.abs(light[i] - grain[i])
      // Linear RG tangent normal, B perceptual roughness, A cavity visibility.
      const values = [0.5 + scale * dx, 0.5 + scale * dy, rough, 1 - 0.66 * crack]
      for (let c = 0; c < 4; c++) data[4 * i + c] = Math.min(255, 4 * Math.round(64 * clamp(values[c])))
    }
}
writeFileSync(
  file + '-surface.webp',
  execFileSync(
    'magick',
    ['-size', width + 'x' + n, '-depth', '8', 'rgba:-', '-define', 'webp:lossless=true', 'webp:-'],
    { input: data, maxBuffer: data.length }
  )
)
