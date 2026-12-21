import * as T from 'three'
import type { Wall } from './buildings.ts'

// A three-metre leader threaded up a post. The little roots on the
// woody side stay close to the support while the petioles bring the
// youngest leaves out into the light, clear of the previous pair.
export function creeper() {
  const pos: number[] = [],
    uv: number[] = [],
    tint: number[] = [],
    indices: number[] = []
  const up = new T.Vector3(0, 1, 0),
    out = new T.Vector3(0, 0, 1)
  const wave = (i: number) => 0.5 + 0.5 * Math.sin(i * 17.366 + Math.cos(i * 4.782) * 4.84)
  function vertex(p: T.Vector3, u: number, v: number, c: T.Color, light: number) {
    pos.push(p.x, p.y, p.z)
    uv.push(u, v)
    tint.push(c.r * light, c.g * light, c.b * light)
  }
  function quad(columns: number) {
    const k = pos.length / 3 - 1,
      a = k - columns - 1
    indices.push(a, a + 1, k, a, k, k - 1)
  }
  function stem(a: T.Vector3, b: T.Vector3, r: number) {
    const cross = b.clone().sub(a).cross(out).setLength(r)
    const bark = new T.Color(1.37, 0.573, 0.29)
    for (const point of [a, b])
      for (const side of [-1, 1])
        vertex(point.clone().addScaledVector(cross, side), 0.25 + 0.011 * side, 0.223, bark, 0.69)
    quad(2)
  }
  function leaf(root: T.Vector3, side: number, seed: number, growth: number) {
    const length = 0.214 + 0.139 * wave(seed)
    const angle = side * (0.21 + 1.57 * wave(seed + 2))
    const roll = side * (0.35 + 0.76 * wave(seed + 3))
    const anchor = root.clone().add(new T.Vector3(0.05 * side, -0.036, 0.051 + 0.122 * wave(seed + 5)))
    stem(root, anchor, 0.0076)
    const axis = new T.Vector3(Math.sin(angle), -Math.cos(angle), 0.042 + 0.426 * wave(seed + 1)).normalize()
    const right = axis.clone().cross(out).normalize().applyAxisAngle(axis, roll)
    const sector = growth > 0.833 ? 1 : [0, 2, 0, 3, 2, 0, 1][Math.floor(wave(seed + 7) * 6.99)]
    const c = new T.Color(0.945, 1.02, 0.824)
    const shade = (0.74 + 0.61 * wave(seed + 6)) * (0.714 + 0.415 * growth)
    for (let i = 0; i < 5; i++)
      for (const j of [-1, 0, 1]) {
        const t = i * 0.25
        const p = anchor
          .clone()
          .addScaledVector(axis, length * (t - 0.073))
          .addScaledVector(right, length * 0.487 * j)
        p.z += length * (0.131 * Math.sin(t * Math.PI) - 0.069 * j * j + 0.04 * Math.sin(t * 6.28 + seed) * j)
        p.y -= length * 0.263 * t * t
        const u = 0.5 * ((sector % 2) + 0.5 + 0.492 * j)
        const v = sector < 2 ? 0.518 + 0.48 * t : 0.009 + 0.492 * t
        vertex(p, u, v, c, (0.74 + 0.26 * t + 0.081 * j) * shade)
        if (i && j > -1) quad(3)
      }
  }
  const main = (t: number) =>
    new T.Vector3(
      0.056 * Math.sin(16 * t) + 0.042 * Math.sin(43 * t),
      3 * t,
      0.051 + 0.034 * Math.cos(23.74 * t)
    )
  for (let i = 1; i <= 38; i++) {
    const t = i / 38,
      p = main(t)
    stem(main((i - 1) / 38), p, 0.023 - 0.014 * t)
    if (i > 2) leaf(p, i % 2 ? 1 : -1, i, t)
  }
  // Opposing lateral runners creep across the grain, then hang free.
  for (let i = 0; i < 7; i++) {
    const t = 0.217 + i * 0.119,
      sign = i % 2 ? -1 : 1,
      root = main(t)
    const width = 0.33 + 0.22 * wave(i * 3.71)
    const lift = 0.12 + 0.34 * wave(i + 3)
    let last = root
    for (let k = 1; k <= 7; k++) {
      const q = k / 7
      const p = root.clone().addScaledVector(up, q * (lift - 0.41 * q))
      p.x += sign * width * q + 0.045 * Math.sin(q * 7 + i)
      p.z += 0.072 * q + 0.069 * Math.sin(Math.PI * q)
      stem(last, p, 0.013 - 0.007 * q)
      leaf(p, k % 3 ? sign : -sign, 42 + i * 7 + k, t + 0.13 * q)
      last = p
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// Rotate a shorter offshoot along the lintel towards the inside of
// the opening. Leave the walking surface and the window lights clear.
export function ivy(put: Wall, u: number, v: number, base: number, top: number, reach: number) {
  const green = 0xe5edbf
  put(u, base, v, 0.893, (top - base) / 3, 0.749, green, 0, 'ivy')
  put(
    u,
    top - 0.24,
    v + 0.025,
    0.672,
    Math.abs(reach) / 3,
    0.821,
    0xf8f2c9,
    0,
    'ivy',
    (-Math.sign(reach) * Math.PI) / 2
  )
}
