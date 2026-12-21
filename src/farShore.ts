import { cullByBox } from './visibility.ts'
import * as T from 'three'

// Sample the actual triangles, including simplified slopes. All detail on
// the far shore is batched by bearing for culling without per-tree draws.
export function farShore(
  positions: T.BufferAttribute,
  indices: T.BufferAttribute,
  count: number,
  material: T.ShaderMaterial
) {
  let seed = 127
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function batch() {
    return { points: [] as number[], colors: [] as number[], triangles: [] as number[] }
  }
  const sectors = Array.from({ length: 6 }, batch)
  let { points, colors, triangles } = sectors[0]
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    p = new T.Vector3()
  let cos = 0,
    sin = 0
  function point(x: number, y: number, z: number, r: number, g: number, b: number) {
    points.push(p.x + x * cos - z * sin, p.y + y, p.z + x * sin + z * cos)
    colors.push(r, g, b)
  }
  function house() {
    const w = 2.7 + random() * 4,
      d = 2.5 + random() * 1.5,
      h = 2.7 + random() ** 3 * 6
    const plaster = 30 + random() ** 1.5 * 105,
      tile = 6 + random() * 27
    const start = points.length / 3
    for (const z of [-d, d]) {
      const light = z < 0 ? plaster : plaster * 0.7
      for (const x of [-w, w]) {
        point(x, -3, z, 18, 19, 21)
        point(x, h, z, light, light * 0.95, light * 0.82)
      }
    }
    for (const x of [-w, w]) point(x, h + 1.6, 0, tile, tile * 0.92, tile * 0.81)
    for (const x of [-w * 0.8, w * 0.8]) {
      point(x, h * 0.38, -d - 0.6, 9, 16, 24)
      point(x, h * 0.73, -d - 0.6, 12, 22, 32)
    }
    for (const i of [
      10, 11, 12, 12, 11, 13, 0, 1, 2, 2, 1, 3, 0, 4, 1, 4, 5, 1, 2, 3, 6, 6, 3, 7, 1, 5, 8, 3, 9, 7, 1, 8, 3, 8, 9, 3,
      5, 7, 8, 7, 9, 8
    ])
      triangles.push(start + i)
  }
  function crown() {
    const start = points.length / 3
    const size = 4 + random() * 6
    const r = size * (0.22 + 0.33 * random())
    const light = 5 + random() ** 2 * 26
    // Distant crowns are only one or two pixels across.
    if (p.y > 110 || p.z > 3500) {
      point(-r, -2, 0, light * 0.68, light, light * 0.46)
      point(r, -2, 0, 3, 7, 5)
      point(0, size, 0, light, light * 1.31, light * 0.59)
      triangles.push(start, start + 2, start + 1)
      return
    }
    point(-r, -2, 0, 2, 4, 3)
    point(r, -2, 0, 2, 4, 3)
    point(-r * 0.57, size * 0.7, 0, light * 1.35, light * 1.64, light * 0.48)
    point(r * 0.57, size * 0.63, 0, light * 0.4, light * 0.72, light * 0.35)
    point(0, size, 0, light, light * 1.31, light * 0.59)
    for (const i of [0, 2, 1, 1, 2, 3, 2, 4, 3]) triangles.push(start + i)
  }
  for (let i = 0; i < count; i += 3) {
    a.fromBufferAttribute(positions, indices.getX(i))
    if (a.z < 1000 || a.z > 4470 || a.y > 335 || Math.abs(a.x - 600) > 4130) continue
    b.fromBufferAttribute(positions, indices.getX(i + 1)).sub(a)
    c.fromBufferAttribute(positions, indices.getX(i + 2)).sub(a)
    const area = Math.abs(b.x * c.z - b.z * c.x) * 0.5
    const samples = Math.floor(area / (a.y < 22 ? 310 : 810) + random())
    for (let j = 0; j < samples; j++) {
      const t = Math.sqrt(random()),
        u = random()
      p.copy(a)
        .addScaledVector(b, t * u)
        .addScaledVector(c, t * (1 - u))
      if (p.y < 1.4 || p.y > 290 || p.z < 1100) continue
      const angle = Math.atan2(600 - p.x, p.z - 770)
      const sector = Math.floor((angle / Math.PI + 0.5) * sectors.length)
      ;({ points, colors, triangles } = sectors[sector])
      const village = Math.sin(23 * angle) + 0.69 * Math.sin(52 * angle)
      const building = p.y < 13 + village * 8 && village > 0.08 && random() < 0.48
      const yaw = angle + (building ? random() - 0.5 : 0)
      cos = Math.cos(yaw)
      sin = Math.sin(yaw)
      if (building) house()
      else if (p.y < 190 || random() < 0.5) crown()
    }
  }
  const group = new T.Group()
  for (const { points, colors, triangles } of sectors) {
    if (!points.length) continue
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    geometry.setAttribute('color', new T.Uint8BufferAttribute(colors, 3, true))
    geometry.setIndex(triangles)
    geometry.computeBoundingBox()
    const mesh = new T.Mesh(geometry, material)
    mesh.renderOrder = 4
    cullByBox(mesh, geometry.boundingBox!)
    group.add(mesh)
  }
  return group
}
