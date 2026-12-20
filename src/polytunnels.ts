import * as T from 'three'
import { gardens } from './gardens.ts'
import { Grid, Props, V, color } from './geometry.ts'
import { film } from './materials.ts'
import { castShade } from './light.ts'

// Two shared meshes for all the garden covers. Bend the film a little
// between hoops and use its arc length for the UVs, even at the skirt.
export function polytunnels(props: Props) {
  const radius = 2.14,
    leg = 1.06,
    segments = 18
  const metal = new Grid(6),
    cover = new Grid(segments + 3),
    ends = new Grid(2)
  const zinc = 0x8b908b
  for (const [x, z, yaw, , length, crop] of gardens) {
    if (crop !== 'tunnel') continue
    const half = length / 2 + 0.26
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const y = (u: number) => props.cover.terrain.elevation(x + c * u, z - s * u)
    const point = (u: number, v: number, h: number) => new V(x + c * u + s * v, y(u) + h, z - s * u + c * v)
    const bays = Math.ceil((half * 2) / 1.55)
    props.cover.terrain.clear(x, z, half + 0.32, radius + 0.4, yaw, true)
    cover.startStrip()
    for (let b = 0; b <= 4 * bays; b++) {
      const u = half * (b / (bays * 2) - 1)
      const hoop = b % 4 === 0
      if (hoop) {
        metal.startStrip()
        castShade(x + c * u, z - s * u, 3.8, 0.29)
      }
      const dip = 0.055 * Math.sin((Math.PI * b) / 4) ** 2
      for (let i = -1; i <= segments + 1; i++) {
        const a = T.MathUtils.clamp(i / segments, 0, 1) * Math.PI
        const v = Math.cos(a),
          h = Math.sin(a)
        const foot = i < 0 || i > segments
        const arc = foot ? (i < 0 ? -1.27 : radius * Math.PI + 1.27) : a * radius
        const r = radius + 0.033 - dip
        const p = point(u, v * r, foot ? -0.21 : leg + h * r)
        cover.add(p.x, p.y, p.z, color(foot ? 0xa9a489 : 0xedefe7, hoop ? 0.77 : 1), u * 0.31, arc * 0.36)
        if (!hoop) continue
        for (let j = 0; j <= 5; j++) {
          const angle = (j * Math.PI * 2) / 5
          const tube = radius + 0.031 * Math.sin(angle)
          const q = point(u + 0.031 * Math.cos(angle), v * tube, foot ? -0.2 : leg + h * tube)
          metal.add(q.x, q.y, q.z, color(zinc))
        }
      }
    }

    // Purlins, roll-up side curtains and a clear aisle through both doors.
    for (const [v, h] of [
      [0, leg + radius],
      [-radius, 0.2],
      [radius, 0.2],
      [-radius, leg],
      [radius, leg]
    ]) {
      for (let i = 0; i < bays; i++) {
        const u = half * ((2 * i) / bays - 1)
        props.beam(
          point(u, v, h),
          point(u + (2 * half) / bays, v, h),
          h === 0.2 ? 0.14 : 0.062,
          h === 0.2 ? 0xa7a896 : zinc,
          true
        )
      }
    }
    const door = 0.74,
      lintel = 2.31
    const height = (v: number) => leg + Math.sqrt(Math.max(0, radius * radius - v * v))
    for (const u of [-half, half]) {
      for (const side of [-1, 1]) {
        const v = side * door
        props.beam(point(u, v, -0.14), point(u, v, height(v)), 0.085, zinc)
        props.beam(point(u, v, 0.21), point(u, side * radius, leg), 0.046, zinc, true)
      }
      props.beam(point(u, -door, lintel), point(u, door, lintel), 0.166, 0xb7b9ac, true)
      for (const [left, right, bottom] of [
        [-radius, -door, -0.21],
        [-door, door, lintel],
        [door, radius, -0.21]
      ]) {
        ends.startStrip()
        for (let j = 0; j <= 10; j++) {
          const v = T.MathUtils.lerp(left, right, u > 0 ? 1 - j / 10 : j / 10)
          for (const h of [bottom, height(v)]) {
            const p = point(u, v, h)
            ends.add(p.x, p.y, p.z, color(h < 0 ? 0xb7b6a1 : 0xe9ebe5), v * 0.48, h * 0.36)
          }
        }
      }
    }
  }
  const start = cover.positions.length / 3
  cover.positions.push(...ends.positions)
  cover.colors.push(...ends.colors)
  cover.uvs.push(...ends.uvs)
  cover.indices.push(...ends.indices.map(i => i + start))
  metal.mesh(
    props.details,
    new T.MeshPhongMaterial({ vertexColors: true, side: T.DoubleSide, shininess: 19 })
  )
  cover.mesh(
    props.details,
    new T.MeshPhongMaterial({
      map: film,
      bumpMap: film,
      bumpScale: 0.047,
      vertexColors: true,
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.59,
      depthWrite: false,
      shininess: 21,
      specular: 0x404141,
      forceSinglePass: true
    })
  )
}
