import * as T from 'three'
import { Grid, Props, V, color, pick, random } from './geometry.ts'
import {
  type Point,
  bridges,
  frame,
  ground,
  length,
  nearby,
  surface,
  pavementStart,
  pavementEnd
} from './map.ts'

export function lane(scene: T.Scene, points: Point[], width: number, tint = 0xd5bc8e) {
  const curve = new T.CatmullRomCurve3(points.map(([x, z]) => new V(x, 0, z)))
  const grid = new Grid(5),
    steps = Math.ceil(curve.getLength())
  for (let i = 0; i <= steps; i++) {
    const p = curve.getPointAt(i / steps),
      t = curve.getTangentAt(i / steps)
    for (let k = -2; k <= 2; k++) {
      const x = p.x - (t.z * k * width) / 4,
        z = p.z + (t.x * k * width) / 4
      grid.add(x, ground(x, z) + 0.13, z, color(tint, 0.94 + random() * 0.08))
    }
  }
  grid.mesh(scene)
}

export function roads(scene: T.Scene, props: Props) {
  // Thin colour bands form swept tracks, the crown and ragged gravel edges.
  const gravel = [
    0xbd9d6c, 0xdec493, 0xf1d6a5, 0xe5c693, 0xe1bf8c, 0xf5dbac, 0xefd2a1, 0xf5dbac, 0xe1bf8c, 0xe5c693,
    0xf1d6a5, 0xdec493, 0xbd9d6c
  ]
  const road = new Grid(gravel.length)
  const n = Math.ceil(length)
  for (let i = 0; i <= n; i++) {
    const s = (i * length) / n,
      { offset } = frame(s),
      type = surface(s)
    const asphalt = type === 'Asphalt'
    for (let k = -6; k <= 6; k++) {
      const p = offset(k * (Math.abs(k) === 6 && type === 'Gravel' ? 1 + random() * 0.12 : 1))
      const c = asphalt
        ? Math.abs(k) === 6
          ? 0x777976
          : 0x535961
        : type === 'Concrete'
          ? 0xcac7b7
          : gravel[k + 6]
      road.add(p.x, p.y, p.z, color(c, 0.96 + random() * 0.08))
    }
    if (type === 'Gravel')
      for (let j = 0; j < 3; j++) {
        const p = offset(pick([-1, 1]) * (4.4 + random() * 2))
        const r = random() * 0.18 + 0.03
        props.place('tuft', p.x, p.y, p.z, r, 0.43 * r, r, pick([0xc3a371, 0xecd6b6, 0xb19879]))
      }
  }
  const roadMesh = road.mesh(scene)
  // Continue the tarmac stripes through the distance origin at the village.
  for (const lateral of [-5, 0, 5]) {
    const stripe = new Grid(2)
    for (let s = pavementStart; s < length + pavementEnd; s++) {
      const { offset } = frame(s)
      for (const side of [-1, 1]) {
        const p = offset(lateral + 0.1 * side)
        stripe.add(p.x, p.y + 0.04, p.z, color(lateral ? 0xfaf5e1 : 0xe9b768))
      }
    }
    stripe.mesh(scene)
  }
  for (const { s, half } of bridges) {
    const deck = new Grid(4)
    for (let i = -half; i <= half; i++) {
      const { offset } = frame(s + i)
      for (const side of [-1, 1]) {
        const p = offset(6 * side)
        if (i % 4 === 0) {
          props.place('box', p.x, p.y + 0.62, p.z, 0.23, 1.4, 0.23, 0xb5c0c3)
        }
        if (i < half)
          for (const dy of [0.56, 1.19]) {
            const q = frame(s + i + 1).offset(6 * side)
            props.beam(p.clone().add(new V(0, dy, 0)), q.add(new V(0, dy, 0)), 0.15, 0xe7eeed)
          }
        for (const y of side === 1 ? [-0.03, -1.7] : [-1.7, -0.03])
          deck.add(p.x, p.y + y, p.z, color(0x838682))
      }
      if (Math.abs(i) === half - 3) {
        const { p, dir } = frame(s + i)
        props.place('box', p.x, p.y - 7, p.z, 5, 13.8, 13, 0x99978c, Math.atan2(-dir.z, dir.x))
      }
    }
    deck.mesh(scene)
  }
  // Outer rails on the western drop-offs, with breaks for the shrine and lookout.
  for (const [x, z, run, side] of [
    [114, 430, 119, -1],
    [273, 347, 171, 1],
    [224, 273, 104, -1],
    [195, 204, 190, 1],
    [514, 144, 82, 1],
    [1050, 202, 99, 1]
  ]) {
    const start = nearby(x, z).s
    for (let i = 0; i <= run; i += 4) {
      const p = frame(start + i).offset(side * 7)
      props.place('box', p.x, p.y + 0.15, p.z, 0.17, 1.8, 0.17, 0x818b8b)
      if (i + 4 <= run) {
        const q = frame(start + i + 4).offset(side * 7)
        props.beam(p.add(new V(0, 0.84, 0)), q.add(new V(0, 0.84, 0)), 0.29, 0xd7dedd)
      }
    }
  }
  for (const [x, z, side] of [
    [102, 388, -1],
    [399, 301, 1],
    [176, 226, -1],
    [124, 623, -1],
    [1312, 449, -1],
    [1106, 531, 1]
  ]) {
    const p = frame(nearby(x, z).s).offset(side * 7.6)
    props.place('pole', p.x, p.y + 1.6, p.z, 0.15, 4, 0.15, 0xff6824)
    props.place('rock', p.x, p.y + 3.4, p.z, 1.35, 1.35, 0.35, 0xf56326)
    props.place('rock', p.x, p.y + 3.4, p.z + 0.09, 1.12, 1.12, 0.33, 0xb9dbed)
  }
  return roadMesh
}
