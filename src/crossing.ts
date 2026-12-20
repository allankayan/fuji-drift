import * as T from 'three'
import { Grid, Props, V, color } from './geometry.ts'
import { bridgeFinish, masonry, terrain } from './materials.ts'
import { coping, riverStairs, westBank } from './riverbar.ts'
import { bridgeClearance, bridges, frame, meters, smooth, water } from './map.ts'

type Rect = [number, number, number, number]
type Point = T.Vector3
const up = new V(0, 1, 0)
const granite: Rect = [7, 4, 195, 619]
const nameplate: Rect = [206, 21, 422, 605]
const concrete: Rect = [6, 634, 618, 1247]

// Place the plaque, cut granite, rain-streaked girders and handrail paint
// in the same atlas. Only the handrails need smooth cylindrical normals.
function panel(grid: Grid, a: Point, b: Point, c: Point, d: Point, uv: Rect, light = 1) {
  const [u, v, r, t] = uv
  grid.startStrip()
  const tint = color(0xffffff, light)
  grid.add(a.x, a.y, a.z, tint, u / 1254, 1 - v / 1254)
  grid.add(b.x, b.y, b.z, tint, r / 1254, 1 - v / 1254)
  grid.add(c.x, c.y, c.z, tint, u / 1254, 1 - t / 1254)
  grid.add(d.x, d.y, d.z, tint, r / 1254, 1 - t / 1254)
}

// The plate faces incoming traffic at each end. The outside of the cap is
// flush with the road-side edge of the curb so the clear span is unchanged.
function endPost(stone: Grid, props: Props, station: number, side: number, end: number) {
  const { offset, dir, right } = frame(station)
  const p = offset(side * (bridgeClearance + 0.464))
  const horizontal = right.clone().multiplyScalar(-end)
  const point = (u: number, h: number, t: number) =>
    p
      .clone()
      .addScaledVector(horizontal, u)
      .addScaledVector(up, h)
      .addScaledVector(dir, t * end)
  const profile = [
    [-0.18, 0.462, 0.65],
    [0.342, 0.462, 0.65],
    [0.415, 0.394, 0.57],
    [1.68, 0.394, 0.57],
    [1.73, 0.456, 0.645],
    [1.91, 0.456, 0.645],
    [1.993, 0.361, 0.537]
  ]
  const corners = ([h, w, d]: number[]) => [
    point(-w, h, d),
    point(w, h, d),
    point(w, h, -d),
    point(-w, h, -d)
  ]
  let base = corners(profile[0])
  for (let j = 1; j < profile.length; j++) {
    const top = corners(profile[j])
    const fade = [0, 0.58, 0.98, 0.89, 0.49, 0.79, 1.3][j]
    for (let i = 0; i < 4; i++) {
      const n = (i + 1) % 4
      panel(stone, top[i], top[n], base[i], base[n], j === 3 ? granite : [6, 204, 188, 293], fade)
    }
    base = top
  }
  panel(stone, base[0], base[1], base[3], base[2], [423, 7, 618, 217])
  const plaque = point(0, 1.041, 0.583)
  props.place('box', plaque.x, plaque.y, plaque.z, 0.038, 1.074, 0.406, 0x51412e, Math.atan2(-dir.z, dir.x))
  panel(
    stone,
    point(-0.19, 1.56, 0.604),
    point(0.19, 1.56, 0.604),
    point(-0.19, 0.526, 0.604),
    point(0.19, 0.526, 0.604),
    nameplate,
    1.32
  )
  // Amber retroreflector on its folded steel end bracket.
  const post = point(side * end * 0.273, 2.139, 0.466)
  const axis = new T.Quaternion().setFromUnitVectors(up, dir.clone().multiplyScalar(end))
  props.place('peg', post.x, post.y - 0.34, post.z, 0.09, 0.83, 0.09, 0xbab9a8)
  for (const [d, diameter, tint] of [
    [0, 0.285, 0x736d59],
    [0.044, 0.242, 0xe8c289],
    [0.06, 0.22, 0xff9609]
  ]) {
    const q = post.clone().addScaledVector(dir, d * end)
    props.place('peg', q.x, q.y, q.z, diameter, d === 0 ? 0.077 : 0.022, diameter, tint, axis)
  }
  props.beam(post, point(side * end * 0.263, 1.955, 0.26), 0.057, 0x797064)
  for (let i = 0; i < 7; i++) {
    const pos = point(-side * end * (0.68 + 0.267 * Math.sin(i)), 0, 0.55 + i * 0.26)
    props.cover.add(pos.x, pos.z, i % 2 ? 'leaves' : 'blue', 0.46 + 0.19 * Math.sin(i * 2.35))
  }
}

function handrails(tubes: Grid, steel: Grid, s: number, half: number, side: number, offset: number) {
  for (const y of [0.59, 0.94, 1.31]) {
    const radius = y === 1.31 ? 0.079 : 0.046
    tubes.startStrip()
    for (let i = -half; i <= half; i++) {
      const f = frame(s + i)
      const p = f.offset(side * offset)
      // Unwrap along the length of the pipe. Adjacent spans have the
      // same seam, with progressively wider wear on the upper handrail.
      const u = 0.51 + (0.48 * Math.abs(((i + half) % 4) - 2)) / 2
      const v = 0.57 + 0.122 * Math.sin(16 * y + side)
      for (let j = 0; j < tubes.columns; j++) {
        const a = (j * 2 * Math.PI) / (tubes.columns - 1)
        const q = p.clone().addScaledVector(f.right, Math.cos(a) * radius)
        tubes.add(
          q.x,
          p.y + y + radius * Math.sin(a),
          q.z,
          color(0xe9e5d6, 0.98 + 0.11 * Math.sin(a)),
          u,
          0.67 + v * 0.19 + 0.14 * Math.cos(a * 0.5)
        )
      }
    }
  }
  for (let i = -half + 4; i < half; i += 4) {
    const { dir, offset: at } = frame(s + i)
    const p = at(side * (offset - 0.094))
    const corner = (u: number, y: number) => p.clone().addScaledVector(dir, u).addScaledVector(up, y)
    const t = 863 + Math.sin(i) * 176
    panel(
      steel,
      corner(-0.076, 1.24),
      corner(0.076, 1.24),
      corner(-0.076, 0.35),
      corner(0.076, 0.35),
      [t, 7, t + 146, 618],
      0.95
    )
  }
}

export function crossing(props: Props, railOffset: number) {
  const { s, half } = bridges[1]
  const stone = new Grid(2)
  const tubes = new Grid(11)
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) endPost(stone, props, s + end * half, side, end)
    handrails(tubes, stone, s, half, side, railOffset)
    // Concrete beams, bearing blocks and the recessed drip below the curb.
    const edge = (i: number, d: number, y: number) =>
      frame(s + i)
        .offset(side * (railOffset + d))
        .addScaledVector(up, y)
    for (let i = -half; i < half; i += 4) {
      const j = Math.min(i + 4, half)
      for (const [out1, h1, out2, h2, light] of [
        [0.314, -0.128, 0.314, -0.418, 0.71],
        [0.314, -0.418, 0.049, -0.49, 0.38],
        [0.049, -0.49, 0.049, -1.83, 1.05],
        [0.049, -1.83, -0.084, -1.976, 0.58],
        [-0.084, -1.976, -railOffset, -1.976, 0.28]
      ]) {
        const rect: Rect = h1 === -0.49 ? concrete : [4, 727, 615, 832]
        panel(stone, edge(i, out1, h1), edge(j, out1, h1), edge(i, out2, h2), edge(j, out2, h2), rect, light)
      }
    }
  }
  // Place the heel of each girder on an abutment at the water's edge.
  for (const end of [-1, 1]) {
    const { p, dir } = frame(s + end * (end > 0 ? 24 : 22))
    const yaw = Math.atan2(-dir.z, dir.x)
    for (const [h, w, r, d, paint] of [
      [-4.95, 3.16, 5.48, 14.4, 0x8c8273],
      [-2.49, 3.53, 0.39, 14.7, 0x8c8a83],
      [-2.156, 2.78, 0.382, 12.19, 0x454239]
    ]) {
      props.place('box', p.x, p.y + h, p.z, w, r, d, paint, yaw)
    }
  }
  embankment(props)
  stone.mesh(props.details, bridgeFinish).castShadow = true
  tubes.mesh(props.details, bridgeFinish).castShadow = true
}

// Follow the bend rather than repeating straight wall modules. The damp
// toe is hidden in the gravel bars, and the backfill rejoins the hillside.
function embankment(props: Props) {
  const face = new Grid(5)
  const grass = new Grid(6)
  let length = 0
  for (let i = 0; i <= 82; i++) {
    const z = 726 + i * 0.5
    const x = westBank(z)
    const y = water(z)
    const height = coping(z) - y
    const apron = smooth(z, 726, 735)
    const top = y + (height + 0.52) * apron - 0.52
    length += Math.hypot(0.5, westBank(z - 0.5) - x)
    for (const [d, h, light] of [
      [0.06, -0.73, 0.34],
      [-0.26, 0.076, 0.57],
      [-1.28, top - y - 0.263, 1.08],
      [-1.39, top - y, 0.91],
      [-1.91, top - y - 0.019, 1.12]
    ]) {
      face.add(
        x + d,
        y + h,
        z,
        color(0xe1dfd5, light),
        length / 4.83,
        (h + 1.6 + Math.max(-d - 1.39, 0)) / 4.83
      )
    }
    for (let j = 0; j <= 5; j++) {
      const u = x - 1.85 - j * 1.52
      const natural = props.cover.terrain.elevation(u, z)
      const h = T.MathUtils.lerp(top - 0.058, natural - 0.26, j / 5)
      grass.add(u, h, z, color(0x909e46))
      if (j === 5 || h < natural - 0.1 || riverStairs.occupied(u, z, 0.68) || z > 764) continue
      props.cover.add(u, z, i % 8 ? 'grass' : 'buttercup', 0.64 + 0.24 * Math.cos(i * 2.7 + j * 3), h)
      if (!j) {
        props.cover.add(u + 0.55, z, i % 5 ? 'plume' : 'leaves', 0.83, h)
        if (i % 4 === 0) props.place('fern', u + 0.7, h + 0.13, z, 1.8, 1.56, 1.86, 0xc0d499, i)
        if (i % 11 === 6) props.place('azalea', u - 0.5, h + 0.74, z, 3.8, 2.1, 3.3, 0xe9a7a3, i)
      }
    }
  }
  face.mesh(props.details, masonry).castShadow = true
  grass.mesh(props.details, terrain)
  const { count, run, rise, point, yaw, top, end } = riverStairs
  for (let j = 0; j < count; j++) {
    const tread = point(0, ((j + 0.5) * run) / count - 0.07)
    const y = top - (j * rise) / count
    const h = y - end + 0.35
    props.place('box', tread.x, y - h / 2, tread.z, 1.96, h, run / count + 0.012, 0x897e70, yaw)
    props.place(
      'box',
      tread.x,
      y - 0.04,
      tread.z,
      2.01,
      0.094,
      run / count + 0.055,
      j % 4 ? 0xb8b3a5 : 0x958f80,
      yaw
    )
  }
  // Survey staff mounted just downstream where the wall meets the flow.
  const z = 759.34,
    x = westBank(z) + 0.27
  const y = water(z)
  props.place('box', x, y + 1.38, z, 0.19, 4.01, 0.22, 0x66543a, yaw)
  const staff = new V(x, y, z).addScaledVector(new V(Math.sin(yaw), 0, Math.cos(yaw)), 0.136)
  const unit = 0.1 / meters
  for (let i = -2; i < 30; i++) {
    const h = y + (i + 0.5) * unit
    const tick = i % 5 === 0
    props.place('fitting', staff.x, h, staff.z, 0.39, unit, 0.06, tick ? 0xa43524 : 0xd9d3be, yaw)
    const v = tick ? 0.01 : -0.095
    props.place(
      'fitting',
      staff.x + 0.05 * Math.sin(yaw) + v * Math.cos(yaw),
      h,
      staff.z + 0.05 * Math.cos(yaw) - v * Math.sin(yaw),
      tick ? 0.31 : 0.183,
      0.021,
      0.036,
      0x312c29,
      yaw
    )
  }
}
