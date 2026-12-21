// Rebuild the guardrail's registered material channels from the colour master.
// RG = tangent normal XY, B = perceptual roughness, A = metal coverage.
// Use a nonzero floor for A so WebP preserves the RGB of dielectric paint.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const path = 'assets/world/roadsteel'
const [width, height] = execFileSync('magick', ['identify', '-format', '%w %h', path + '.webp'])
  .toString()
  .split(' ')
  .map(Number)
const size = width * height
const rgb = execFileSync('magick', [path + '.webp', '-depth', '8', 'rgb:-'], { maxBuffer: size * 4 })
const saturate = (x) => Math.min(1, Math.max(0, x))
const depth = new Float32Array(size)
const data = Buffer.alloc(size * 4)
const byte = (f) => Math.round(saturate(f) * 63) * 4
for (let i = 0; i < size; i++) {
  const r = rgb[3 * i],
    g = rgb[3 * i + 1],
    b = rgb[3 * i + 2]
  const luminance = (r + 2 * g + b) / 1020
  // The grey zinc and dark pits sit below the paint film. Iron oxide
  // blooms on top of it. Pale ochre runoff only stains the enamel.
  const chip = saturate((0.84 - luminance) * 6)
  const oxide = saturate((r - b - 14) / 44) * saturate((0.86 - luminance) * 4)
  const zinc = chip * saturate((26 - (r - b)) / 22) * saturate((luminance - 0.19) * 5)
  depth[i] = luminance * 0.31 - 0.22 * chip + 0.13 * oxide
  data[4 * i + 2] = byte(0.46 + (0.86 - luminance) * 0.34 + 0.22 * oxide - 0.18 * zinc)
  data[4 * i + 3] = 8 + Math.round(30 * zinc) * 8
}
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const i = y * width + x
    // Mirrored edge samples, with a second footprint for lifted chip edges.
    const slope = (step, pos, length) =>
      depth[i - step * Math.min(pos, 1)] -
      depth[i + step * Math.min(length - 1 - pos, 1)] +
      0.35 * (depth[i - step * Math.min(pos, 3)] - depth[i + step * Math.min(length - 1 - pos, 3)])
    const dx = slope(1, x, width),
      dy = -slope(width, y, height)
    const scale = 1 / Math.hypot(dx, dy, 1)
    data[4 * i] = byte(0.508 + 0.5 * dx * scale)
    data[4 * i + 1] = byte(0.508 + 0.5 * dy * scale)
  }
}
writeFileSync(
  path + '-surface.webp',
  execFileSync(
    'magick',
    ['-size', width + 'x' + height, '-depth', '8', 'rgba:-', '-define', 'webp:lossless=true', 'webp:-'],
    { input: data, maxBuffer: data.length }
  )
)
