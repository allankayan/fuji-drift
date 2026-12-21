import { cullByBox } from './visibility.ts'
import * as T from 'three'

// Sample the actual triangles, including simplified slopes. All detail on
// the far shore is batched by bearing for culling without per-tree draws.
export function farShore(
  positions: T.BufferAttribute,
  indices: T.BufferAttribute,
  count: number,
  trees: T.ShaderMaterial,
  homes: T.ShaderMaterial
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
  const village = batch()
  const uvs: number[] = []
  const plots: { x: number; z: number; width: number }[] = []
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
  // Each pair of homes occupies one cell of a 3 x 4 cutout sheet.
  // Sink the hedges into the bank and keep the roofline level. The
  // planes face the lake and never turn with the camera.
  function house() {
    const start = points.length / 3
    const width = 17 + 9 * random()
    const height = width * (0.45 + 0.08 * random())
    const column = Math.floor(random() * 3)
    const row = Math.floor(random() * 4)
    const light = 158 + 93 * random()
    // Reserve room for both halves of each cutout, including when
    // adjacent groups face the lake at different angles.
    for (const plot of plots) {
      if ((plot.x - p.x) ** 2 + (plot.z - p.z) ** 2 < ((plot.width + width) / 2) ** 2) return
    }
    plots.push({ x: p.x, z: p.z, width })
    for (const v of [0, 1]) {
      for (const u of [0, 1]) {
        point((0.5 - u) * width, height * (v - 0.13), 0, light, light, light)
        uvs.push((column + u) / 3, (row + v) / 4)
      }
    }
    for (const i of [0, 1, 2, 2, 1, 3]) triangles.push(start + i)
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
      const density = Math.sin(23 * angle) + 0.69 * Math.sin(52 * angle)
      const building = p.y < 13 + density * 8 && density > 0.08 && random() < 0.48
      ;({ points, colors, triangles } = building ? village : sectors[sector])
      const yaw = angle + (building ? 0.6 * (random() - 0.5) : 0)
      cos = Math.cos(yaw)
      sin = Math.sin(yaw)
      if (building) house()
      else if (p.y < 190 || random() < 0.5) crown()
    }
  }
  const group = new T.Group()
  for (const buffer of [...sectors, village]) {
    const { points, colors, triangles } = buffer
    if (!points.length) continue
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    geometry.setAttribute('color', new T.Uint8BufferAttribute(colors, 3, true))
    if (buffer === village) geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
    geometry.setIndex(triangles)
    geometry.computeBoundingBox()
    const mesh = new T.Mesh(geometry, buffer === village ? homes : trees)
    mesh.renderOrder = 4
    cullByBox(mesh, geometry.boundingBox!)
    group.add(mesh)
  }
  return group
}
