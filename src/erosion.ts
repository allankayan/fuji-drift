import * as T from 'three'

// Tileable, band-limited relief for shallow depressions in the graded bed.
// Build once so the road can sample several scales of erosion in one fetch.
export function erosion() {
  const size = 256
  const heights = new Float32Array(size * size)
  let seed = 719
  for (let n = 4; n <= 256; n *= 2) {
    const grid = Float32Array.from({ length: n * n }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296 - 0.5
    })
    const at = (u: number, v: number) => grid[(u % n) + (v % n) * n]
    const gain = 0.66 * (4 / n) ** 0.43
    for (let y = 0; y < size; y++) {
      const j = Math.floor((y * n) / size)
      const b = T.MathUtils.smoothstep((y * n) / size - j, 0, 1)
      for (let x = 0; x < size; x++) {
        const i = Math.floor((x * n) / size)
        const a = T.MathUtils.smoothstep((x * n) / size - i, 0, 1)
        const low = T.MathUtils.lerp(at(i, j), at(i + 1, j), a)
        const high = T.MathUtils.lerp(at(i, j + 1), at(i + 1, j + 1), a)
        heights[x + size * y] += gain * T.MathUtils.lerp(low, high, b)
      }
    }
  }
  const bytes = Uint8Array.from(heights, h => T.MathUtils.clamp(128 + h * 255, 0, 255))
  const texture = new T.DataTexture(bytes, size, size, T.RedFormat)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

// Bilinear, repeat-wrapped CPU sample of the same hollows used in the road
// shader. Wheel spray can follow the water without a GPU depth readback.
export function erosionAt(bed: T.DataTexture, u: number, v: number) {
  const { width, height } = bed.image
  const data = bed.image.data!
  const x = u * width - .5, y = v * height - .5
  const i = Math.floor(x), j = Math.floor(y)
  const x0 = i & (width - 1), x1 = (i + 1) & (width - 1)
  const y0 = (j & (height - 1)) * width, y1 = ((j + 1) & (height - 1)) * width
  const a = T.MathUtils.lerp(data[y0 + x0], data[y0 + x1], x - i)
  const b = T.MathUtils.lerp(data[y1 + x0], data[y1 + x1], x - i)
  return T.MathUtils.lerp(a, b, y - j) / 255
}
