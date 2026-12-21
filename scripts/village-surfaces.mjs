// Rebuild the linear material data from the checked-in albedos. Run with
// Node and ImageMagick 7. Heights and BRDF parameters are estimates.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const clamp = (x) => Math.min(1, Math.max(0, x))
const convert = (args, input) => execFileSync('magick', args, { input, maxBuffer: 16 << 20 })
for (const [name, columns, rows, cells] of [
  ['hamlet', 2, 2, ['cedar', 'cement', 'steel', 'glaze']],
  ['nurikabe', 1, 1, ['lime']],
  ['hardware', 2, 2, ['iron', 'housing', 'crest', 'meter']],
  ['cladding', 1, 1, ['boards']],
  ['kawara', 1, 1, ['tile']]
]) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(name)) continue
  const path = 'assets/world/' + name
  const [width, height] = convert([path + '.webp', '-format', '%w %h', 'info:'])
    .toString()
    .split(' ')
    .map(Number)
  const rgb = convert([path + '.webp', '-depth', '8', 'rgb:-'])
  const w = width / columns,
    h = height / rows
  const data = Buffer.alloc(width * height * 4)
  for (const [cell, kind] of cells.entries()) {
    // Don't filter through the atlas cuts, or through the damp course
    // onto the top of the plaster. Only kawara wraps in both directions.
    const wrap = kind === 'tile'
    const edge = (x, n) => (wrap ? (n + x) % n : Math.min(n - 1, Math.max(0, x)))
    const at = (x, y) => edge(y, h) * w + edge(x, w)
    const start = (cell % columns) * w + Math.floor(cell / columns) * h * width
    function box(source, r) {
      const row = new Float32Array(w * h),
        out = new Float32Array(w * h)
      for (let y = 0; y < h; y++) {
        let v = 0
        for (let i = -r; i <= r; i++) v += source[at(i, y)]
        for (let x = 0; x < w; x++) {
          row[y * w + x] = v / (2 * r + 1)
          v += source[at(x + r + 1, y)] - source[at(x - r, y)]
        }
      }
      for (let x = 0; x < w; x++) {
        let v = 0
        for (let i = -r; i <= r; i++) v += row[at(x, i)]
        for (let y = 0; y < h; y++) {
          out[y * w + x] = v / (2 * r + 1)
          v += row[at(x, y + r + 1)] - row[at(x, y - r)]
        }
      }
      return out
    }
    const luma = new Float32Array(w * h),
      oxide = new Float32Array(w * h)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const k = 3 * (start + y * width + x)
        const r = rgb[k],
          g = rgb[k + 1],
          b = rgb[k + 2]
        luma[y * w + x] = (0.25 * r + 0.65 * g + 0.1 * b) / 255
        oxide[y * w + x] = clamp((r - b - 9) / 58)
      }
    const fine = box(luma, 1),
      mid = box(luma, 4),
      low = box(box(mid, 12), 11)
    const grit = box(
      luma.map((v, k) => Math.abs(v - fine[k])),
      2
    )
    const [strength, base] = {
      cedar: [1.86, 0.68],
      cement: [2.24, 0.81],
      steel: [1.29, 0.43],
      iron: [2.577, 0.42],
      housing: [1.45, 0.495],
      crest: [1.92, 0.427],
      meter: [1.24, 0.452],
      glaze: [1.24, 0.36],
      lime: [2.33, 0.84],
      boards: [2.05, 0.74],
      tile: [1.7, 0.39]
    }[kind]
    const profile = luma.map((v, k) => {
      // Separate open joints from fine grain. Dark volcanic aggregate
      // sits at the surface, and flaked paint stands proud of bare rust.
      const grain = (v - fine[k]) * 0.67 + (fine[k] - mid[k]) * 1.38
      let relief = (mid[k] - low[k]) * 1.05
      if (kind === 'boards' || kind === 'cedar') relief += Math.min(0, mid[k] - 0.22) * 1.6
      if (kind === 'lime') relief -= 0.19 * clamp((0.69 - mid[k]) * 4)
      if (kind === 'steel') relief -= 0.12 * oxide[k]
      if (kind === 'cement') relief *= 0.42
      if (kind === 'iron') {
        // The pale raised lines and beads stand proud of the common
        // bed. Keep the two lifting holes and locking slot below it.
        relief += 0.32 * clamp((fine[k] - 0.384) * 6) - 0.37 * clamp((0.178 - mid[k]) * 8)
      }
      if (kind === 'housing' || kind === 'meter') relief *= 0.81
      if (kind === 'tile') relief += Math.min(0, fine[k] - 0.22) * 1.65
      return clamp(0.5 + grain + relief)
    })
    const relief = box(profile, 1)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x,
          k = 4 * (start + y * width + x)
        const slope = (a, b) => strength * (0.63 * (profile[a] - profile[b]) + 0.37 * (relief[a] - relief[b]))
        const dx = slope(at(x - 1, y), at(x + 1, y)),
          dy = slope(at(x, y + 1), at(x, y - 1))
        const scale = 127 / Math.hypot(dx, dy, 1)
        const pits = 0.5 - relief[i]
        const rust = kind === 'steel' ? 0.39 : kind === 'iron' ? 0.32 : wrap ? 0.27 : 0
        const rough = base + 0.28 * pits + 0.7 * grit[i] + rust * oxide[i]
        // RG tangent normal, B perceptual roughness. Alpha is exposed
        // metal on the sheet, otherwise micro-occlusion / relief.
        const mask = kind === 'steel' ? clamp(0.74 - oxide[i] - 0.33 * pits) : relief[i]
        const pixel = [128 + scale * dx, 128 + scale * dy, 255 * clamp(rough), 4 + 248 * mask]
        for (let j = 0; j < 4; j++) data[k + j] = Math.min(255, 4 * Math.round(pixel[j] / 4))
      }
  }
  writeFileSync(
    path + '-surface.webp',
    convert(
      ['-size', width + 'x' + height, '-depth', '8', 'rgba:-', '-define', 'webp:lossless=true', 'webp:-'],
      data
    )
  )
}
