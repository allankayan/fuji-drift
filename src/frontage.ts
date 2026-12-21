import * as T from 'three'
import type { Panel, Wall } from './buildings.ts'

const stain = 0x70503a
const oak = 0x8e684d
const soot = 0x42342c

// The two hanging leaves follow the printed maple sprays above the inn
// door. Shape the gathered cloth around the loops with a loose lower hem.
export function splitCurtain() {
  const pos: number[] = [],
    uv: number[] = [],
    faces: number[] = []
  for (const s of [-1, 1]) {
    const cols = 28
    for (let j = 0; j <= 12; j++)
      for (let i = 0; i <= cols; i++) {
        const v = j / 12,
          u = i / cols
        const x = s * (0.004 + u * 0.211 + v * v * 0.007 * (1 - u))
        const hem = 0.009 * Math.sin(13 * u + s) + 0.007 * Math.cos(21.3 * u)
        const fold = 0.038 * Math.sin(25.13 * u + 0.34 * v * s) + 0.018 * Math.cos(9 * u + v)
        const n = pos.length / 3,
          a = n - cols - 1
        pos.push(x, 0.392 - v * (0.27 + hem), 0.178 + fold * (1 + 0.38 * v) + 0.023 * v)
        uv.push(0.5 + s * (0.008 + 0.206 * u), 1 - (0.114 + 0.251 * v) * 0.5)
        if (i && j) {
          if (s < 0) faces.push(a - 1, a, n, a - 1, n, n - 1)
          else faces.push(a - 1, n, a, a - 1, n - 1, n)
        }
      }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

// Individual split reeds, including the small air gap between them.
// A shallow bow follows the hanging cords, with a tighter roll at the foot.
export function wovenBlind() {
  const pos: number[] = [],
    uv: number[] = [],
    tint: number[] = [],
    faces: number[] = []
  const count = 51
  for (let i = 0; i < count; i++) {
    const t = i / count
    const light = 0.86 + 0.13 * Math.cos(i * 2.761)
    for (let j = 0; j <= 8; j++) {
      const x = j / 8 - 0.5,
        sag = (0.25 - x * x) * 0.036
      const z = 0.035 * Math.cos(2.31 * t) + 0.0023 * Math.cos(6 * x + i) + 0.021 * t
      for (let k = 0; k < 4; k++) {
        const f = k / 3
        const n = pos.length / 3
        pos.push(x, 0.5 - t - sag - (0.92 * f) / count, z + 0.014 * Math.sin(f * Math.PI))
        uv.push(t * 1.6 + 0.02 * f, 0.4 + x * 2.33 + i * 0.243)
        const ao = light * (k === 3 ? 0.48 : k === 0 ? 0.73 : 1)
        tint.push(ao, 0.98 * ao, 0.92 * ao)
        if (j && k) faces.push(n - 5, n - 4, n, n - 5, n, n - 1)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

export function blind(put: Wall, x: number, top: number, z: number, w: number, h: number) {
  put(x, top - h / 2, z, w, h, 1, 0xc29969, 0, 'blind')
  for (const side of [-1, 1]) {
    const u = x + 0.34 * w * side
    put(u, top + 0.077, z, 0.023, 0.276, 0.023, soot, 0, 'peg')
    put(u, top - h * 0.5, z + 0.053, 0.017, h + 0.07, 0.018, soot, 0, 'batten')
    put(u, top - h - 0.033, z, 0.152, 0.083, 0.15, soot, 0, 'peg', Math.PI / 2)
  }
  put(x, top, z, 0.071, w + 0.116, 0.071, oak, 0, 'peg', Math.PI / 2)
  put(x, top - h - 0.032, z, 0.139, w + 0.042, 0.142, 0xaf8452, 0, 'peg', Math.PI / 2)
}

// Align the rails with their counterparts in engawa, machiya, sashes
// and noren. Put the sliding leaves on separate tracks with a meeting
// stile proud of the glass, a sill drip and a recessed finger pull.
export function sash(wall: Wall, kind: Panel, x: number, base: number, z: number, w: number, h: number) {
  const vertical = (u: number, a: number, b: number, width: number, depth: number, wood = stain) =>
    wall(x + w * (u - 0.5), base + (h * (a + b)) / 2, z + depth, width, h * (b - a), 0.056, wood, 0, 'batten')
  const rail = (v: number, depth: number, size: number, wood = stain) =>
    wall(x, base + v * h, z + depth, w - 0.112, size, 0.061, wood, 0, 'batten')
  const pull = (u: number, v: number) => {
    wall(x + w * (u - 0.5), base + v * h, z + 0.144, 0.065, 0.244, 0.034, 0x765c38, 0, 'steelwork')
    wall(x + w * (u - 0.5), base + v * h, z + 0.163, 0.033, 0.184, 0.011, 0x30271c, 0, 'fitting')
  }
  if (kind === 'glass' || kind === 'display') {
    const display = kind === 'display'
    const line = display ? 0.38 : 0.31
    rail(line, 0.136, 0.093, oak)
    rail(0.963, 0.118, 0.089, soot)
    rail(0.043, 0.108, 0.073)
    const n = display ? 12 : 8
    for (let j = 1; j < n; j++) {
      const post = j % (n / 4) === 0
      const u = 0.031 + (0.938 * j) / n
      vertical(u, post ? 0.042 : line, 0.963, post ? 0.066 : 0.032, post ? 0.121 : 0.079, post ? stain : oak)
    }
    for (const v of display ? [0.519, 0.646, 0.787, 0.918] : [0.494, 0.647, 0.791]) rail(v, 0.081, 0.032, oak)
    pull(0.5, 0.426)
  } else if (kind === 'entry') {
    // Recessed door and a glazed service window separated by a post.
    for (const u of [0.078, 0.274, 0.47, 0.5]) vertical(u, 0.015, 0.96, 0.073, 0.116, soot)
    for (const v of [0.148, 0.329, 0.474, 0.627, 0.798])
      wall(x - 0.226 * w, base + v * h, z + 0.084, 0.367 * w, 0.041, 0.045, stain, 0, 'batten')
    for (let j = 0; j < 5; j++) vertical(0.553 + j * 0.079, 0.532, 0.773, 0.049, 0.119)
    for (const v of [0.531, 0.779])
      wall(x + 0.212 * w, base + v * h, z + 0.135, w * 0.345, 0.073, 0.145, stain, 0, 'batten')
    pull(0.466, 0.41)
  } else if (kind === 'curtain' || kind === 'paper') {
    const paper = kind === 'paper'
    for (const u of [0.036, 0.267, 0.503, 0.74, 0.963]) vertical(u, 0, 1, 0.053, 0.108, paper ? stain : soot)
    for (const v of paper ? [0.187, 0.466, 0.67, 0.933] : [0.188, 0.811, 0.963]) rail(v, 0.091, 0.052)
    pull(0.503, 0.374)
  } else if (kind === 'inn') {
    for (const u of [0.258, 0.5, 0.74]) vertical(u, 0.013, 0.88, 0.102, 0.136)
    wall(x, base + h * 0.5, z, w, h, 1, 0xfdfdfc, 0, 'drape')
    wall(x, base + h * 0.912, z + 0.173, 0.058, w * 0.493, 0.058, oak, 0, 'peg', Math.PI / 2)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++)
        wall(
          x + w * side * (0.016 + 0.061 * i),
          base + h * 0.899,
          z + 0.189,
          0.046,
          0.163,
          0.053,
          0x363646,
          0,
          'fitting'
        )
      wall(x + side * 1.26, base + h * 0.907, z + 0.124, 0.092, 0.146, 0.271, soot, 0, 'batten')
    }
    // Project the little paper lantern out from its mounting block.
    const u = x - 0.451 * w,
      y = base + 0.71 * h
    wall(u, y, z + 0.23, 0.313, 0.39, 0.33, 0xf1d49a, 0, 'fitting')
    for (const side of [-1, 1]) {
      wall(u, y + side * 0.21, z + 0.226, 0.399, 0.06, 0.394, soot, 0, 'steelwork')
      wall(u + side * 0.151, y, z + 0.397, 0.033, 0.43, 0.031, soot, 0, 'batten')
    }
    for (let j = -1; j <= 1; j++) wall(u, y + j * 0.093, z + 0.405, 0.301, 0.014, 0.028, soot, 0, 'batten')
    wall(u, y + 0.284, z + 0.198, 0.481, 0.078, 0.487, soot, 0.112, 'steelwork')
  }
}

export function foundation(wall: Wall, w: number, z: number) {
  const count = Math.floor(w / 3.67)
  for (let i = 0; i < count; i++) {
    const u = w * ((i + 0.5) / count - 0.5)
    wall(u, 0.228, z + 0.136, 0.637, 0.179, 0.023, 0x24201d, 0, 'fitting')
    for (let j = -3; j <= 3; j++)
      wall(u + 0.079 * j, 0.228, z + 0.156, 0.019, 0.167, 0.025, 0x796c61, 0, 'steelwork')
    wall(u, 0.329, z + 0.182, 0.728, 0.046, 0.143, 0x857a66, 0.18, 'steelwork')
  }
}
