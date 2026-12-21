// node scripts/bridge-surfaces.mjs [cast.png enamel.png deck.png]
// Optional 1254 px generated sources are sampled at native resolution in
// overlapping patches. Without them, rebuild the data maps from game assets.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const size = 2048
const count = size * size
const clamp = (x) => Math.max(0, Math.min(1, x))
const read = (file) => execFileSync('magick', [file, '-depth', '8', 'rgb:-'], { maxBuffer: count * 4 })
function save(file, pixels, format, ...args) {
  writeFileSync(
    file,
    execFileSync('magick', ['-size', size + 'x' + size, '-depth', '8', format + ':-', ...args, 'webp:-'], {
      input: pixels,
      maxBuffer: count * 4
    })
  )
}

function patches(file, metal) {
  const src = read(file)
  const n = Math.sqrt(src.length / 3)
  if (n !== 1254) throw Error('Expected 1254 by 1254 source')
  const out = Buffer.alloc(count * 3)
  const blend = (x) => {
    const t = clamp(0.5 + (x - 512) / 156)
    return t * t * (3 - 2 * t)
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      // Offset alternating rows, turn alternate patches over horizontally
      // and break up the overlap with samples of the material's own grain.
      const noise = src[3 * ((y % 512) * n + (x % 512))] / 255 - 0.55
      let r = 0,
        g = 0,
        b = 0
      for (let row = 0; row < 2; row++) {
        const colX = row ? x + 413 : x
        const dv = ((y + 512 + row * 1024) % 2048) - 512
        if (dv > 1126) continue
        const py = 115 + dv
        if (py < 0) continue
        const fy = blend(1024 - Math.abs(dv - 512) + Math.sign(dv - 512) * 43 * noise)
        if (!fy || py >= n) continue
        for (let col = 0; col < 2; col++) {
          const du = ((colX + 512 + 1024 * col) % 2048) - 512
          const fx = blend(1024 - Math.abs(du - 512) + Math.sign(du - 512) * 43 * noise)
          if (!fx) continue
          const px = col ? 1146 - du : 101 + du
          const i = 3 * ((py + (col ? 10 : -10)) * n + px)
          r += src[i] * fx * fy
          g += src[i + 1] * fx * fy
          b += src[i + 2] * fx * fy
        }
      }
      const index = 3 * (y * size + x)
      const gain = metal ? 1.24 : 1.08
      const pivot = metal ? 227 : 109
      out[index] = 255 * clamp((pivot + (r - pivot) * gain) / 255)
      out[index + 1] = 255 * clamp((pivot + (g - pivot) * gain) / 255)
      out[index + 2] = 255 * clamp((pivot + (b - pivot) * gain) / 255)
    }
  return out
}

for (const [index, name] of ['cast', 'enamel', 'deck'].entries()) {
  const metal = name === 'enamel'
  const deck = name === 'deck'
  const path = 'assets/world/bridge-' + name
  const input = process.argv[index + 2]
  if (input) save(path + '.webp', patches(input, metal), 'rgb', '-quality', '94')
  const rgb = read(path + '.webp')
  if (rgb.length !== count * 3) throw Error(path + ' must be 2048 px square')
  const height = new Float32Array(count)
  const data = Buffer.alloc(count * 4)
  const pack = (x) => Math.round(clamp(x) * 63) * 4
  for (let i = 0; i < count; i++) {
    const r = rgb[i * 3],
      g = rgb[i * 3 + 1],
      b = rgb[i * 3 + 2]
    const l = (r + 2 * g + b) / 1020
    const rust = clamp((r - b - 13) / 41)
    const chip = clamp((0.834 - l) * 6.7)
    const zinc = chip * (1 - rust) * clamp((l - 0.17) * 5)
    // The paint film stands proud of the zinc. Concrete pores cut into
    // the matrix while pale grains project just above the surface.
    height[i] = metal ? 0.32 * l - 0.34 * chip + 0.16 * rust : 0.84 * l - 0.12 * clamp((0.36 - l) * 5)
    data[i * 4 + 2] = pack(metal ? 0.41 + 0.28 * (0.9 - l) + 0.36 * rust - 0.18 * zinc : 0.87 - 0.25 * l)
    // A nonzero alpha keeps WebP from discarding the other channels in deep pits.
    data[i * 4 + 3] = deck
      ? Math.max(4, pack(0.5 + 1.4 * (l - 0.63)))
      : metal
        ? 8 + Math.round(zinc * 15) * 16
        : 8 + Math.round(clamp(0.54 + l) * 30) * 8
  }
  const wrap = size - 1
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const h = (dx, dy) => height[((y + dy) & wrap) * size + ((x + dx) & wrap)]
      const dx = h(-1, 0) - h(1, 0) + 0.38 * (h(-3, 0) - h(3, 0))
      const dy = h(0, 1) - h(0, -1) + 0.38 * (h(0, 3) - h(0, -3))
      const scale = 1 / Math.hypot(dx, dy, metal ? 0.87 : 0.65)
      const i = 4 * (y * size + x)
      data[i] = pack((128 + 126 * dx * scale) / 252)
      data[i + 1] = pack((128 + 126 * dy * scale) / 252)
    }
  save(path + '-surface.webp', data, 'rgba', '-define', 'webp:lossless=true')
}
