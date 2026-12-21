// Rebuild the linear material channels from the canonical WebPs with
// ImageMagick 7. The folded steel profile itself is modelled in farmSurfaces.ts.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const clamp = x => Math.max(0, Math.min(1, x))
for (const name of ['sugiita', 'totan']) {
  const path = 'assets/world/' + name
  const n = 1254,
    count = n * n,
    steel = name === 'totan'
  const rgb = execFileSync('magick', [path + '.webp', '-depth', '8', 'rgb:-'], { maxBuffer: count * 3 })
  if (rgb.length !== count * 3) throw Error('Unexpected image dimensions')
  const lum = new Float32Array(count),
    zinc = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const r = rgb[i * 3],
      g = rgb[i * 3 + 1],
      b = rgb[i * 3 + 2]
    lum[i] = (0.23 * r + 0.64 * g + 0.13 * b) / 255
    // Failures in the oxide primer reveal cool, less porous zinc.
    zinc[i] = clamp((40 - r + b) / 39) * clamp((b - 59) / 62)
  }
  const at = (x, y) => Math.min(n - 1, Math.max(0, x)) + n * Math.min(n - 1, Math.max(0, y))
  function blur(src, rx, ry) {
    const tmp = new Float32Array(count),
      out = new Float32Array(count)
    for (let y = 0; y < n; y++) {
      let sum = 0
      for (let x = -rx; x <= rx; x++) sum += src[at(x, y)]
      for (let x = 0; x < n; x++) {
        tmp[y * n + x] = sum / (2 * rx + 1)
        sum += src[at(x + rx + 1, y)] - src[at(x - rx, y)]
      }
    }
    for (let x = 0; x < n; x++) {
      let sum = 0
      for (let y = -ry; y <= ry; y++) sum += tmp[at(x, y)]
      for (let y = 0; y < n; y++) {
        out[y * n + x] = sum / (2 * ry + 1)
        sum += tmp[at(x, y + ry + 1)] - tmp[at(x, y - ry)]
      }
    }
    return out
  }
  const mid = blur(lum, 1, 1),
    base = blur(lum, 9, 9)
  const grain = blur(lum, 0, 13),
    plank = blur(grain, 6, 0)
  const exposed = blur(zinc, 1, 1)
  const seam = grain.map((g, i) => clamp(5.2 * (plank[i] - g - 0.052)))
  const height = lum.map((v, i) => {
    const fine = v - mid[i],
      feature = mid[i] - base[i]
    return steel
      ? 0.6 * fine + 0.51 * feature - 0.1 * exposed[i]
      : 0.9 * fine + 0.67 * feature + 0.7 * (grain[i] - plank[i]) - 0.46 * seam[i]
  })
  const pores = blur(
    lum.map((v, i) => Math.abs(v - mid[i])),
    2,
    2
  )
  const data = Buffer.alloc(count * 4)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x
      const dx = height[at(x - 1, y)] - height[at(x + 1, y)]
      const dy = height[at(x, y + 1)] - height[at(x, y - 1)]
      const scale = 0.5 / Math.hypot(dx, dy, steel ? 0.64 : 0.55)
      const rough = (steel ? 0.69 - 0.38 * exposed[i] : 0.73 + 0.13 * seam[i]) + 1.65 * pores[i] - 0.14 * height[i]
      const mask = steel ? exposed[i] * 0.89 : clamp(0.96 + 0.37 * height[i] - 0.32 * seam[i])
      const channels = [0.5 + dx * scale, 0.5 + dy * scale, rough, mask]
      // Keep XY independent of WebP chroma subsampling and premultiplication.
      for (let k = 0; k < 4; k++)
        data[i * 4 + k] = Math.min(255, Math.max(4, 4 * Math.round(64 * clamp(channels[k]))))
    }
  writeFileSync(
    path + '-surface.webp',
    execFileSync(
      'magick',
      ['-size', n + 'x' + n, '-depth', '8', 'rgba:-', '-define', 'webp:lossless=true', 'webp:-'],
      { input: data, maxBuffer: data.length }
    )
  )
}
