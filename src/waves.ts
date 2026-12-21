import * as T from 'three'

// Bake a periodic patch of wind waves once. Integer wave numbers make
// opposite edges meet at every mip level. Pack the two surface derivatives,
// elevation and crest curvature together so they travel at the same speed.
export function waveTile() {
  const size = 256
  const field = new Float32Array(size * size * 4)
  const sine = Float32Array.from({ length: size }, (_, i) => Math.sin(i * 2 * Math.PI / size))
  const mask = size - 1
  // Spread 64 directions over three octaves. Inverse frequency weighting
  // gives the short ripples less height but comparable slope to long waves.
  for (let i = 0; i < 64; i++) {
    const k = 5 * 8 ** (i / 64)
    const angle = 1.07 * Math.sin(i * 2.4)
    const x = Math.round(k * Math.sin(angle)), z = Math.round(k * Math.cos(angle))
    const phase = (i * i * 73 + i * 31) % size
    const amplitude = 1 / k
    const curvature = (x * x + z * z) / 20
    for (let v = 0; v < size; v++) {
      for (let u = 0; u < size; u++) {
        const index = 4 * (v * size + u)
        const a = u * x + v * z + phase
        const height = sine[a & mask] * amplitude
        const slope = sine[(a + size / 4) & mask] * amplitude
        field[index] += x * slope
        field[index + 1] += z * slope
        field[index + 2] += height * 10
        field[index + 3] += height * curvature
      }
    }
  }
  const bytes = new Uint8Array(field.length)
  for (let i = 0; i < field.length; i++) bytes[i] = T.MathUtils.clamp(Math.round(128 + 8 * field[i]), 0, 255)
  const texture = new T.DataTexture(bytes, size, size)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 2
  texture.needsUpdate = true
  return texture
}
