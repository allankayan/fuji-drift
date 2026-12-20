import * as T from 'three'
import { Grid, Props, V, color } from './geometry.ts'
import { castShade } from './light.ts'
import { ground, shore } from './map.ts'
import { harbour } from './materials.ts'
import { elevation } from './buildings.ts'
import { fishCrates, netRacks, skiffs, skiffBeam } from './gardens.ts'

// A pair of beached rowing boats, gear and hanging nets between the
// fishermen's sheds at the foot of the middle lane (study 11).
const wood = 0x826347,
  rope = 0xc3ac77,
  iron = 0x454239
const gear = new T.MeshLambertMaterial({ map: harbour, vertexColors: true, side: T.DoubleSide })

function local(x: number, z: number, yaw: number) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const base = ground(x, z)
  return (u: number, h: number, v: number) => new V(x + u * c + v * s, base + h, z + v * c - u * s)
}

function netRack(props: Props, x: number, z: number, yaw: number, covered: boolean) {
  const point = local(x, z, yaw)
  const put = elevation(props, x, ground(x, z), z, yaw)
  props.cover.terrain.clear(x, z, 3.3, 1.85, yaw, true)
  if (covered) {
    // Rusted shed roof descending toward the lane. The seaward face is
    // left open to slide gear in from the path beside the skiffs.
    const timber = 0x93806b
    put(0, 3.65, 0.55, 6.76, 0.145, 3.95, 0xb19a81, 0.227, 'tin')
    for (const u of [-2.84, 2.84]) {
      put(u, 1.46, 2.01, 0.147, 3.57, 0.156, wood)
      put(u, 1.66, -0.83, 0.166, 4.35, 0.17, wood)
      put(u, 0.16, 2.01, 0.39, 0.45, 0.4, 0x787263)
      const pier = point(u, 0, 2.01)
      props.contact(pier.x, pier.z, 0.56, 0.58, yaw)
      put(u, 3.47, 0.56, 0.14, 0.196, 3.85, timber, 0.227)
      props.beam(point(u, 1.98, -0.83), point(u, 3.18, 0.68), 0.113, wood)
      props.beam(point(u, 2.21, 2.03), point(u, 3.4, 0.91), 0.13, wood)
      props.beam(point(u, 2.43, 2.03), point(0.74 * u, 3.13, 2.03), 0.134, timber)
    }
    put(0, 3.12, 2.01, 6.32, 0.186, 0.17, wood)
    put(0, 3.77, -0.83, 6.38, 0.22, 0.21, wood)
    // Slatted end panel, with a pair of belts around the hanging buoys.
    put(-2.87, 1.67, 0.43, 0.115, 3.37, 2.52, 0xcac1b2, 0, 'timber')
    for (const h of [0.48, 2.77]) put(-2.96, h, 0.42, 0.13, 0.117, 2.74, timber)
    for (let i = 0; i < 13; i++) {
      const t = 2.49 - 0.196 * i
      put(-2.965, 1.681, t - 0.96, 0.064, 3.41, 0.039, 0x574a39)
      put((i - 6) * 0.52, 3.74, 0.56, 0.029, 0.035, 3.94, 0x978176, 0.227)
    }
    for (const [u, h, tint] of [
      [-2.37, 1.68, 0xefaf48],
      [-2.06, 2.15, 0xd4d7c6],
      [2.28, 1.97, 0xe8c86d]
    ]) {
      put(u, (h + 3.16) / 2, 1.86, 0.043, 3.16 - h, 0.047, rope)
      put(u, h, 1.86, 0.353, 0.557, 0.352, tint, 0, 'produce')
      put(u, h - 0.037, 1.86, 0.372, 0.059, 0.372, 0x695a43, 0, 'pole')
      put(u, h + 0.26, 1.86, 0.101, 0.144, 0.101, 0x755941, 0, 'pole')
    }
    castShade(x, z, 4.44, 0.74)
  }
  for (const u of [-2.7, 0, 2.7]) {
    put(u, 1.48, 0, 0.19, 3.8, 0.19, wood, 0, 'pole')
    put(u, 2.74, 0, 0.22, 0.21, 0.23, rope, 0, 'pole')
    put(u, 0.19, 0, 0.45, 0.39, 0.45, 0x686252)
    put(u, 1.34, -0.6, 0.124, 3.25, 0.126, wood, 0.39)
    const base = point(u, 0, 0)
    props.contact(base.x, base.z, 0.63, 0.61, yaw)
    castShade(base.x, base.z, 1.37, 0.78)
  }
  put(0, 2.84, 0.12, 6.12, 0.14, 0.12, 0xa68858)
  put(0, 0.57, 0.07, 5.67, 0.12, 0.12, wood)
  // Slack varies between the two spans and the lower hem gathers into
  // deeper folds. The cords and floats stand clear of the netting.
  const sheet = new Grid(7)
  for (let i = 0; i <= 48; i++) {
    const t = i / 48,
      u = (t - 0.5) * 5.35
    const sag = (0.21 + 0.08 * Math.sin(6.28 * t)) * Math.abs(Math.sin(2 * Math.PI * t))
    const fold = 0.064 * Math.sin(47 * t) + 0.047 * Math.sin(86 * t)
    for (let row = 0; row <= 6; row++) {
      const v = row / 6
      const h = 2.78 - sag - v * (1.9 + 0.17 * Math.sin(14 * t) + 0.08 * Math.cos(t * 33))
      const q = point(u, h, 0.21 + fold * (1 + v) + 0.15 * Math.sin(5.2 * v))
      sheet.add(
        q.x,
        q.y,
        q.z,
        color(0xe5e2c7, (0.74 + 0.39 * v) * (1 + fold * 3)),
        0.008 + 0.482 * t,
        0.492 - 0.483 * v
      )
    }
    if (i % 4 === 0) {
      put(u, 2.82 - sag, 0.21, 0.045, 0.24, 0.046, rope)
      if (i % 12 === 0 || i === 20) {
        put(u, 2.41 - sag, 0.39, 0.03, 0.69, 0.031, rope)
        put(u, 2.09 - sag, 0.39, 0.22, 0.31, 0.22, i % 8 ? 0xdec467 : 0xaf6336, 0, 'produce')
      }
    }
  }
  sheet.mesh(props.details, gear).castShadow = true
}

function crateStack(props: Props, x: number, z: number, yaw: number, count: number) {
  const y = ground(x, z)
  props.contact(x, z, 1.14, 0.91, yaw)
  castShade(x, z, 1.63, 0.93)
  props.cover.terrain.clear(x, z, 0.81, 0.65, yaw, true)
  props.planting.reserve(x, z, 1.95)
  for (let j = 0; j < count; j++) {
    const put = elevation(props, x, y + 0.55 * j, z, yaw + 0.073 * Math.cos(j * 2.7))
    const paint = j % 3 === 2 ? 0x427e9a : j % 3 === 1 ? 0x547e8b : 0x326593
    put(0, 0.038, 0, 1.21, 0.09, 0.82, paint)
    if (j === count - 1) put(0, 0.087, 0, 1.1, 0.018, 0.72, 0x16292c)
    for (const sign of [-1, 1]) {
      // Moulded rims and ribs surround a real open top and hand holds.
      put(0, 0.243, sign * 0.372, 1.17, 0.339, 0.054, paint)
      put(sign * 0.56, 0.243, 0, 0.054, 0.339, 0.7, paint)
      for (const h of [0.417, 0.519]) {
        put(0, h, sign * 0.384, 1.23, 0.052, 0.082, paint)
        put(sign * 0.571, h, 0, 0.091, 0.052, 0.687, paint)
      }
      for (const half of [-1, 1]) {
        put(half * 0.374, 0.469, sign * 0.372, 0.42, 0.09, 0.054, paint)
        put(sign * 0.56, 0.469, half * 0.239, 0.054, 0.09, 0.22, paint)
      }
      for (let k = -4; k <= 4; k++) put(k * 0.128, 0.237, sign * 0.398, 0.03, 0.355, 0.047, paint)
      for (let k = -2; k <= 2; k++) put(sign * 0.585, 0.237, k * 0.13, 0.035, 0.355, 0.034, paint)
    }
  }
}

function skiff(props: Props, x: number, z: number, yaw: number, length: number, blue: boolean) {
  const point = local(x, z, yaw)
  const plank = elevation(props, x, ground(x, z), z, yaw)
  const gunwale = (t: number) => 0.84 + 0.25 * t ** 4 + 0.15 * (1 - t) ** 4
  const line = blue ? 0xe9e1d3 : 0x805034
  // A shallow V bottom, chine, rising sheer line, coaming, interior and
  // floorboards. Keep the texture pinned along the length of each strake.
  props.contact(x, z, 1.91, length * 0.79, yaw)
  const hull = new Grid(17)
  const lip: T.Vector3[] = []
  const rubbingStrip: T.Vector3[] = []
  for (let i = 0; i <= 24; i++) {
    const t = i / 24,
      w = skiffBeam(t),
      v = (t - 0.5) * length
    const h = gunwale(t)
    const outer = blue ? 0xffffff : 0xcac9ab
    const inside = blue ? 0xe0e7dc : 0x738673
    const section = [
      [-0.09, -0.18, outer],
      [-0.65, 0.025, outer],
      [-0.92, 0.36, outer],
      [-1, h - 0.14, outer],
      [-1, h, outer],
      [-1, h, line],
      [-0.92, h, 0xbca783],
      [-0.71, 0.29, inside],
      [0, 0.24, inside],
      [0.71, 0.29, inside],
      [0.92, h, 0xbca783],
      [1, h, line],
      [1, h, outer],
      [1, h - 0.14, outer],
      [0.92, 0.36, outer],
      [0.65, 0.025, outer],
      [0.09, -0.18, outer]
    ]
    for (const [across, rise, tint] of section) {
      const q = point(across * w, rise - (0.21 * v) / length, v - 0.32 * (1 - rise) * t ** 3)
      const paint = blue && tint === outer
      const u = paint ? 0.51 + t * 0.48 : 0.397 + 0.092 * (1 - Math.abs(2 * t - 1))
      const light = (0.44 + 0.56 * rise) * (paint ? 1.14 : 1.48)
      hull.add(q.x, q.y, q.z, color(tint, light), u, (paint ? 0.084 : 0.522) + (paint ? 0.35 : 0.398) * rise)
    }
    for (const sign of [-1, 1]) {
      const k = sign === 1 ? 1 : 0
      const q = point(sign * w, h + 0.024 - (0.21 * v) / length, v)
      if (i % 2 === 0) {
        if (i > 0) props.beam(lip[k], q, 0.096, wood, true)
        lip[k] = q
        const stripe = point(sign * w * 0.99, h - 0.14 - (0.21 * v) / length, v - 0.068 * t ** 3)
        if (i > 0) props.beam(rubbingStrip[k], stripe, 0.082, line, true)
        rubbingStrip[k] = stripe
      }
      if (i > 0 && i < 22 && i % 4 === 0) {
        props.beam(
          point(sign * w * 0.69, 0.28 - (0.21 * v) / length, v),
          point(sign * w * 0.93, h - (0.21 * v) / length, v),
          0.069,
          wood
        )
      }
    }
    if (i % 5 === 0) castShade(x + v * Math.sin(yaw), z + v * Math.cos(yaw), 1.96 * w + 0.63, 0.91)
  }
  hull.mesh(props.details, gear).castShadow = true
  // A raked transom narrows at the chine and meets the floor.
  const stern = new Grid(2)
  for (const [w, h] of [
    [0.5, 0.075],
    [0.725, 0.46],
    [0.792, 1.07]
  ]) {
    for (const sign of [-1, 1]) {
      const q = point(sign * w, h, -length / 2 - 0.012)
      stern.add(
        q.x,
        q.y,
        q.z,
        color(blue ? 0xc0e2e4 : 0xf2ddbe, 0.41 + h * 0.72),
        (blue ? 0.74 : 0.442) + sign * w * (blue ? 0.25 : 0.054),
        (blue ? 0.044 : 0.532) + h * 0.38
      )
    }
  }
  stern.mesh(props.details, gear).castShadow = true
  plank(0, 1.095, -length / 2, 1.68, 0.083, 0.12, wood)
  plank(0, 0.976, -length / 2 - 0.053, 1.63, 0.118, 0.053, line)
  for (const s of [-1, 1]) {
    plank(s * 0.61, 0.674, -length / 2 - 0.043, 0.083, 0.73, 0.065, wood)
    for (const h of [0.4, 0.88]) plank(s * 0.61, h, -length / 2 - 0.096, 0.049, 0.048, 0.048, iron)
  }
  for (const t of [0.17, 0.48, 0.76]) {
    const v = (t - 0.5) * length
    plank(0, 0.69 - (0.21 * v) / length, v, skiffBeam(t) * 1.78, 0.116, 0.42, 0xd4c3a9, 0, 'timber')
  }
  for (const side of [-1, 1]) {
    plank(side * skiffBeam(0.5), 0.946, 0, 0.074, 0.21, 0.12, iron)
    plank(side * skiffBeam(0.5), 1.05, 0, 0.075, 0.075, 0.24, iron)
  }
  const handle = point(-0.72, 0.91, -length * 0.37)
  const tip = point(0.45, 0.772, length * 0.3)
  props.beam(handle, tip, 0.086, 0xb69262, true)
  const blade = handle.clone().lerp(tip, 1.08)
  props.place(
    'timber',
    blade.x,
    blade.y,
    blade.z,
    0.225,
    0.067,
    0.8,
    0xcdbca3,
    yaw + Math.atan2(1.17, length * 0.67)
  )
  props.beam(handle, handle.clone().lerp(tip, 0.112), 0.113, 0x715235, true)
  const post = point(-1.36, 0, -length * 0.71)
  post.y = ground(post.x, post.z) + 0.68
  props.place('stake', post.x, post.y - 0.52, post.z, 0.24, 1.34, 0.24, 0xc0ad9c)
  props.contact(post.x, post.z, 0.34, 0.34)
  const knot = point(-0.62, 1.12, -length * 0.5)
  const mid = knot.clone().lerp(post, 0.5)
  mid.y -= 0.2
  props.beam(post, mid, 0.037, rope, true)
  props.beam(mid, knot, 0.037, rope, true)
}

export function landing(props: Props) {
  for (const hull of skiffs) skiff(props, ...hull)
  for (const rack of netRacks) netRack(props, ...rack)
  for (const stack of fishCrates) crateStack(props, ...stack)
  // Coil slack line on the gravel by the net rack.
  const coil = new T.InstancedMesh(
    new T.TorusGeometry(0.435, 0.034, 5, 27),
    new T.MeshLambertMaterial({ color: 0xbba272 }),
    8
  )
  const loop = new T.Object3D()
  loop.rotation.x = Math.PI / 2
  for (let i = 0; i < coil.count; i++) {
    const x = 461.02 + 0.068 * Math.cos(i * 1.43),
      z = 897.78 + 0.066 * Math.sin(i * 1.76)
    loop.scale.set(1 + 0.126 * Math.sin(i * 2.3), 1 + 0.1 * Math.cos(i * 1.45), 1)
    loop.position.set(x, ground(x, z) + 0.032 + 0.043 * i, z)
    loop.updateMatrix()
    coil.setMatrixAt(i, loop.matrix)
  }
  coil.castShadow = coil.receiveShadow = true
  props.details.add(coil)
  castShade(461.02, 897.78, 1.06, 0.87)
  props.contact(461.02, 897.78, 0.94, 0.87)
  // A line of shingle along the high-water mark. Use
  // near-field instances so none of the pebbles reach the main street.
  for (let i = 0; i < 630; i++) {
    const x = 440 + 42 * ((i * 0.618034) % 1)
    const z = shore(x) - 0.54 - 0.68 * Math.sin(x * 2.7) - 5.8 * ((i * 0.3723) % 1) ** 4
    const r = 0.047 + 0.26 * Math.sin(i * 2.31) ** 8
    props.place(
      'tuft',
      x,
      props.cover.terrain.elevation(x, z) + 0.01,
      z,
      r * 1.76,
      r * 0.72,
      r,
      [0x777269, 0x514f48, 0xbcae9c, 0x938776][i % 4],
      i
    )
  }
  for (const x of [443, 448, 453, 470, 478, 519, 535]) {
    for (let i = 0; i < 34; i++) {
      const u = x + 2.42 * Math.cos(i * 2.4) + 0.48 * Math.sin(x * i)
      const z = shore(u) - 0.8 - 3.85 * Math.sin(i * 0.47) ** 2
      const size = 0.79 + 0.61 * Math.sin(i * 0.71) ** 2
      if (u > 452 && u < 468) continue
      props.cover.add(u, z, i % 4 ? 'plume' : 'sedge', size)
    }
  }
}
