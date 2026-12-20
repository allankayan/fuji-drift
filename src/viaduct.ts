import * as T from 'three'
import { Props, V } from './geometry.ts'
import { bridgeClearance, bridges, frame } from './map.ts'

const up = new V(0, 1, 0)

// The bridge joints sit at the stations sampled by tireHeight(). Set
// the rubber down between the two angle sections and recess the bolts.
export function expansionJoint(props: Props, station: number) {
  const { p, dir, right } = frame(station)
  const normal = right.clone().cross(dir).normalize()
  const slab = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(dir, normal, right))
  const bolt = new T.Quaternion().setFromUnitVectors(up, normal)
  props.place('fitting', p.x, p.y + 0.004, p.z, 0.115, 0.011, 2 * bridgeClearance, 0x231e19, slab)
  for (const s of [-1, 1]) {
    const nosing = p.clone().addScaledVector(dir, 0.12 * s)
    props.place(
      'fitting',
      nosing.x,
      nosing.y + 0.004,
      nosing.z,
      0.135,
      0.021,
      2 * bridgeClearance,
      0x645f55,
      slab
    )
    const lip = nosing.clone().addScaledVector(dir, -0.053 * s)
    props.place('fitting', lip.x, lip.y + 0.013, lip.z, 0.021, 0.007, 2 * bridgeClearance, 0x8b7b65, slab)
    for (let j = -16; j <= 16; j++) {
      const anchor = nosing.clone().addScaledVector(right, j * 0.348)
      props.place('peg', anchor.x, anchor.y + 0.014, anchor.z, 0.075, 0.009, 0.075, 0x292620, bolt)
      props.place('peg', anchor.x, anchor.y + 0.021, anchor.z, 0.043, 0.012, 0.043, 0x736c60, bolt)
    }
  }
}

function cap(props: Props, station: number, side: number, end: number) {
  const { dir, right, offset } = frame(station)
  const angle = Math.atan2(-dir.z, dir.x)
  const root = offset((bridgeClearance + 0.462) * side)
  const position = (t: number, u = 0) =>
    root
      .clone()
      .addScaledVector(dir, end * t)
      .addScaledVector(right, u)
  const dark = 0x34342e,
    bronze = 0x806241
  props.place('stainedStone', root.x, root.y + 0.69, root.z, 1.116, 1.795, 0.884, 0xebe6d9, angle)
  props.place('stainedStone', root.x, root.y + 1.605, root.z, 1.153, 0.103, 0.921, 0xb8b8a7, angle)
  const plaquette = position(0.559)
  props.place('fitting', plaquette.x, root.y + 1.059, plaquette.z, 0.057, 0.37, 0.57, bronze, angle)
  const inset = position(0.581)
  props.place('fitting', inset.x, root.y + 1.059, inset.z, 0.025, 0.307, 0.512, dark, angle)
  const axis = new T.Quaternion().setFromUnitVectors(up, dir)
  for (const u of [-0.22, 0.22])
    for (const h of [0.943, 1.175]) {
      const bolt = position(0.596, u)
      props.place('peg', bolt.x, root.y + h, bolt.z, 0.027, 0.02, 0.027, 0x9a8f69, axis)
    }
  for (const [t, h, w, color] of [
    [0.562, 0.171, 0.228, 0x3c3930],
    [0.586, 0.136, 0.196, 0xa8936d],
    [0.598, 0.104, 0.157, 0xff950f]
  ]) {
    const lamp = position(t)
    props.place('fitting', lamp.x, root.y + 1.385, lamp.z, 0.033, h, w, color, angle)
  }
  // Scree, moss and ferns break up the bare end of each sill.
  for (let i = 0; i < 26; i++) {
    const t = 0.36 + 0.184 * i
    const a = side * (0.66 * Math.sin(i * 12.831) + 0.48)
    const foot = position(t, a)
    const y = props.cover.terrain.elevation(foot.x, foot.z)
    const scale = 0.33 + 0.43 * Math.cos(i * 1.352) ** 2
    if (i % 4 === 0) props.place('swordFern', foot.x, y, foot.z, scale, scale, scale, 0xe5e6bf, i)
    else if (i % 5 === 0)
      props.place('riverStone', foot.x, y - 0.06, foot.z, scale, 0.65 * scale, scale * 1.3, 0x7d8260, i)
    else props.cover.add(foot.x, foot.z, i % 3 ? 'leaves' : 'blue', scale)
  }
}

export function viaduct(props: Props, railOffset: number) {
  const { s, half } = bridges[0]
  function tube(a: T.Vector3, b: T.Vector3, diameter: number, tint: number) {
    const mid = a.clone().lerp(b, 0.5),
      axis = b.clone().sub(a)
    const rotation = new T.Quaternion().setFromUnitVectors(up, axis.clone().normalize())
    props.place('pipe', mid.x, mid.y, mid.z, diameter, axis.length() + 0.004, diameter, tint, rotation)
  }
  const ivory = 0xfffaeb
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) cap(props, s + end * half, side, end)
    for (let i = -half; i < half; i += 2) {
      const f = frame(s + i)
      const foot = f.offset(side * railOffset)
      const next = frame(s + i + 2).offset(side * railOffset)
      const yaw = Math.atan2(-f.dir.z, f.dir.x)
      const mid = foot.clone().lerp(next, 0.5)
      const rotation = new T.Quaternion().setFromEuler(new T.Euler(0, yaw, Math.asin(f.dir.y), 'YXZ'))
      const d = new T.Quaternion().setFromUnitVectors(up, f.dir)
      props.place(
        'stainedStone',
        mid.x,
        mid.y + 0.047,
        mid.z,
        foot.distanceTo(next) + 0.016,
        0.428,
        0.68,
        0xefe9dc,
        rotation
      )
      // A saddle and anchor plate under the upright, with exposed nuts.
      if (i > -half) {
        const q = foot.clone().addScaledVector(f.right, side * 0.075)
        props.place('fitting', q.x, q.y + 0.284, q.z, 0.315, 0.058, 0.337, 0x65594a, yaw)
        for (const x of [-0.107, 0.107])
          for (const z of [-0.117, 0.117]) {
            const a = q.clone().addScaledVector(f.dir, x).addScaledVector(f.right, z)
            props.place('peg', a.x, a.y + 0.329, a.z, 0.048, 0.047, 0.048, 0x714734)
          }
        tube(q.clone().addScaledVector(up, 0.301), q.clone().addScaledVector(up, 1.399), 0.144, ivory)
        props.place('peg', q.x, q.y + 1.42, q.z, 0.163, 0.044, 0.163, 0x8c8272)
      }
      for (const h of [0.596, 0.953, 1.34]) {
        const a = foot.clone().addScaledVector(up, h)
        const b = next.clone().addScaledVector(up, h)
        const width = h > 1.3 ? 0.139 : 0.084
        tube(a, b, width, ivory)
        if (i === -half) continue
        props.place('pipe', a.x, a.y, a.z, width + 0.036, 0.246, width + 0.036, 0xe3d7be, d)
        for (const sign of [-1, 1]) {
          const collar = a.clone().addScaledVector(f.dir, 0.117 * sign)
          props.place('peg', collar.x, collar.y, collar.z, width + 0.041, 0.019, width + 0.041, 0x945630, d)
        }
      }
      // Fine gravel kicked outwards from the paths of the tires.
      for (let j = 0; j < 12; j++) {
        const angle = i * 84.295 + j * 1.62 + side
        if (Math.cos(i * 1.82 + side) + Math.sin(angle * 21.88) < -0.43) continue
        const reach = 5.79 - 0.19 * Math.sin(angle + 2.6) ** 2 - 1.11 * Math.cos(21.3 * angle) ** 8
        const pos = f.offset(reach * side).addScaledVector(f.dir, 0.92 + 0.946 * Math.cos(angle * 0.73))
        const size = 0.022 + 0.063 * Math.sin(angle * 7.42) ** 4
        props.place(
          'pebble',
          pos.x,
          pos.y + 0.005,
          pos.z,
          size,
          0.41 * size,
          size * 1.21,
          j % 2 ? 0x847361 : 0x57524c,
          angle
        )
      }
    }
  }
}
