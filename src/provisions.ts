import * as T from 'three'

// Pixel bounds of the products on the 2172 × 724 sheet. Fit the profiles
// to the labels rather than wrapping one sample around every bottle.
const tea = [
  0, 170, 302, 435, 580, 728, 890, 1004, 1139, 1273, 1399, 1511, 1611, 1690, 1780, 1871, 1961, 2069, 2172
]
const drinks = [
  0, 66, 133, 194, 259, 323, 386, 452, 524, 587, 650, 713, 772, 834, 896, 954, 1011, 1095, 1192, 1299, 1392,
  1473, 1569, 1657, 1744, 1825, 1905, 1995, 2079, 2172
]
const tins = [
  0, 119, 224, 327, 435, 536, 645, 751, 854, 968, 1092, 1183, 1268, 1369, 1465, 1553, 1643, 1785, 1918, 2048,
  2172
]
const left = -5.49,
  span = 4.42

type Row = [number, number, number] // fraction of height, radius, illumination
const bottle: Row[] = [
  [0, 0.83, 0.44],
  [0.03, 0.96, 0.8],
  [0.08, 1, 0.96],
  [0.51, 1, 1],
  [0.61, 0.91, 0.85],
  [0.69, 0.55, 0.72],
  [0.74, 0.44, 0.95],
  [0.94, 0.37, 1],
  [0.95, 0.49, 0.8],
  [0.982, 0.49, 1.3],
  [1, 0.31, 0.89]
]
const can: Row[] = [
  [0, 0.94, 0.46],
  [0.03, 1, 0.95],
  [0.065, 0.97, 0.86],
  [0.92, 0.97, 0.99],
  [0.96, 1, 1.21],
  [1, 0.92, 0.72]
]
const packet: Row[] = [
  [0, 0.82, 0.59],
  [0.11, 1, 1],
  [0.5, 0.87, 0.96],
  [0.77, 0.74, 0.92],
  [0.91, 0.56, 0.75],
  [1, 0.74, 0.62]
]

// A single indexed mesh. Faces are curved through 156 degrees and the
// backs disappear into a dark shelf set about half a metre behind glass.
export function stockModel() {
  const pos: number[] = [],
    uv: number[] = [],
    light: number[] = [],
    index: number[] = []
  function product(
    i: number,
    edge: number[],
    profile: Row[],
    y: number,
    h: number,
    bottom: number,
    top: number
  ) {
    const start = edge[i],
      width = edge[i + 1] - start
    const radius = (span * width) / 4344
    const center = left + (span * start) / 2172 + radius
    const z = 5.07 + 0.036 * Math.cos(i * 13.72 + y * 18.6)
    const segments = 8
    for (const [j, [t, r, shade]] of profile.entries()) {
      for (let u = 0; u <= segments; u++) {
        const a = 2.72 * (u / segments - 0.5),
          s = Math.sin(a),
          c = Math.cos(a)
        const k = pos.length / 3,
          l = k - 1 - segments
        pos.push(center + radius * r * s, y + h * t, z + radius * r * c)
        uv.push((start + width * (0.5 + 0.49 * s * r)) / 2172, 1 - (bottom + (top - bottom) * t) / 724)
        const value = shade * (0.57 + 0.43 * c) * (1 - 0.32 * t * t)
        light.push(value, value, value)
        if (u && j) index.push(l - 1, l, k, k, k - 1, l - 1)
      }
    }
  }
  for (let i = 0; i < tea.length - 1; i++)
    product(i, tea, i >= 6 && i < 11 ? packet : can, 2.185, 0.437, 202, 5)
  for (let i = 0; i < drinks.length - 1; i++) {
    const small = i < 17
    product(i, drinks, bottle, 1.528, small ? 0.49 : 0.542, 450, small ? 254 : 237)
  }
  for (let i = 0; i < tins.length - 1; i++) {
    if (i < 10) {
      product(i, tins, can, 0.926, 0.237, 680, 597)
      product(i, tins, can, 1.167, 0.241, 593, 504)
    } else product(i, tins, i < 16 ? can : packet, 0.926, 0.49, 680, 504)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(light, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
