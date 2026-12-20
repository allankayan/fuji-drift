// Offline only. Run node --experimental-strip-types scripts/sunflowers.mjs
// with ImageMagick after changing the atlas or the plant generator.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { sunflower, varieties, fieldHeight, fieldWidth, fieldViews } from '../src/sunflower.ts'

const path = 'assets/world/'
const pixels = (args, input) => execFileSync('magick', args, { input, maxBuffer: 16 << 20 })
const size = 768
const source = pixels([path + 'helianthus.webp', '-resize', '1536x768!', '-depth', '8', 'rgba:-'])
const surface = Buffer.alloc(source.length)
const clamp = (x, max = 255) => Math.min(max, Math.max(0, Math.round(x)))
const sample = (x, y) => 4 * (clamp(y, size - 1) * size * 2 + clamp(x, size * 2 - 1))
const gray = i => (source[i] + 2 * source[i + 1] + source[i + 2]) / 4

// XY tangent normal, roughness and transmission. Use local contrast for
// raised veins and keep the seed centre opaque, even in strong backlight.
for (let y = 0; y < size; y++) {
  for (let x = 0; x < 2 * size; x++) {
    const i = sample(x, y), leaf = x >= size, seed = !leaf && Math.hypot(x - 384, y - 384) < 190
    const height = (dx, dy) => {
      const k = sample(x + dx, y + dy)
      return source[k + 3] < 128 ? gray(i) : gray(k)
    }
    const slope = (u, v) => (height(-u, -v) - height(u, v)
      + .48 * (height(-3*u, -3*v) - height(3*u, 3*v))) / (leaf ? 96 : 158)
    const dx = slope(1, 0), dy = slope(0, -1), scale = 127 / Math.hypot(dx, dy, 1)
    surface[i] = clamp(128 + dx * scale)
    surface[i + 1] = clamp(128 + dy * scale)
    surface[i + 2] = clamp((seed ? 218 : leaf ? 162 : 202) - .24 * gray(i))
    surface[i + 3] = seed ? 1 : leaf ? clamp(157 - .86 * gray(i)) : clamp(58 + .91 * gray(i))
  }
}
function save(name, data, w, h, options) {
  writeFileSync(path + name + '.webp', pixels(['-size', w+'x'+h, '-depth', '8', 'rgba:-', ...options, 'webp:-'], data))
}
save('helianthus-surface', surface, 2 * size, size, ['-resize', '768x384!', '-define', 'webp:lossless=true'])

// Orthographic software bake. Use a Z buffer and alpha test just as in the
// game. Leave room around each plant for bilinear filtering and mipmaps.
const w = 96, h = 160, aa = 3
const width = w * aa * fieldViews, height = h * aa * varieties.length
const atlas = Buffer.alloc(width * height * 4)
const depth = new Float32Array(width * height).fill(-Infinity)
function render(geometry, row, column) {
  const { position, uv, normal, tissue } = geometry.attributes
  const angle = Math.PI * 2 * column / fieldViews
  const c = Math.cos(angle), s = Math.sin(angle)
  const verts = Array.from({length:position.count}, (_, i) => {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    const part = tissue.getX(i)
    const up = Math.abs(normal.getY(i))
    return {
      x: (column + .5 + (x * c - z * s) / fieldWidth) * w * aa,
      y: (row + .5 - y / fieldHeight) * h * aa,
      z: x * s + z * c, u: uv.getX(i), v: uv.getY(i),
      light: Math.sqrt(tissue.getY(i) * (part < 2 ? .99 + .83 * up : part === 2 ? 1.6 : .88))
    }
  })
  const index = geometry.index.array
  for (let k = 0; k < index.length; k += 3) {
    const a = verts[index[k]], b = verts[index[k + 1]], d = verts[index[k + 2]]
    const bx = b.x - a.x, by = b.y - a.y, dx = d.x - a.x, dy = d.y - a.y
    const det = bx * dy - by * dx
    if (Math.abs(det) < .001) continue
    for (let y = Math.ceil(Math.min(a.y, b.y, d.y)); y <= Math.max(a.y, b.y, d.y); y++) {
      for (let x = Math.ceil(Math.min(a.x, b.x, d.x)); x <= Math.max(a.x, b.x, d.x); x++) {
        const j = ((x - a.x) * dy - (y - a.y) * dx) / det
        const l = ((y - a.y) * bx - (x - a.x) * by) / det, i = 1 - j - l
        if (Math.min(i, j, l) < 0) continue
        if (x < column * w * aa || x >= (column + 1) * w * aa ||
            y < row * h * aa || y >= (row + 1) * h * aa) continue
        const z = i * a.z + j * b.z + l * d.z, p = y * width + x
        if (depth[p] >= z) continue
        const u = i * a.u + j * b.u + l * d.u, v = i * a.v + j * b.v + l * d.v
        const src = sample(u * size * 2, (1 - v) * size)
        if (source[src + 3] < 110) continue
        depth[p] = z
        const light = i * a.light + j * b.light + l * d.light
        for (let channel = 0; channel < 3; channel++)
          atlas[p * 4 + channel] = clamp(source[src + channel] * light)
        atlas[p * 4 + 3] = 255
      }
    }
  }
}
varieties.forEach(({ tilt, phase }, row) => {
  const { detailed } = sunflower(tilt, phase)
  for (let i = 0; i < fieldViews; i++) render(detailed, row, i)
})
// Store premultiplied linear colour in the sRGB texture, so minification
// and interpolation between adjacent views never pull black into the edges.
const out = Buffer.alloc(atlas.length / (aa * aa))
for (let y = 0; y < height; y += aa) {
  for (let x = 0; x < width; x += aa) {
    const k = (y / aa * (width / aa) + x / aa) * 4
    for (let channel = 0; channel < 4; channel++) {
      const gamma = channel === 3 ? 1 : 2.2
      let total = 0
      for (let j = 0; j < aa; j++)
        for (let i = 0; i < aa; i++)
          total += (atlas[((y + j) * width + x + i) * 4 + channel] / 255) ** gamma
      out[k + channel] = clamp(255 * (total / (aa * aa)) ** (1 / gamma))
    }
  }
}
save('helianthus-views', out, width / aa, height / aa, ['-define', 'webp:lossless=true'])
