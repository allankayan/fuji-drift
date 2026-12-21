import * as T from 'three'
import { Grid, Props, V, color } from './geometry.ts'
import { jointGravel } from './materials.ts'
import { bridgeClearance, bridges, frame, meters, roadProfile, smooth } from './map.ts'
import { relief } from './ride.ts'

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

function verge(props: Props, station: number, side: number, end: number) {
  const { dir, right, offset } = frame(station)
  const root = offset((bridgeClearance + 0.462) * side)
  const position = (t: number, u = 0) =>
    root
      .clone()
      .addScaledVector(dir, end * t)
      .addScaledVector(right, u)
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

// The steel traps fines at both sides. A low, irregular ridge crosses
// the nosing near the gutters, falling below the road in the tire paths.
// Reuse this surface for positioning the larger individual chips.
function ridgeHeight(end: number, x: number, along: number) {
  if (Math.abs(along) > 0.6) return 0
  const edge = Math.abs(x)
  const ripples = Math.sin(4.6 * x + end) + 0.6 * Math.cos(12.7 * x - end) + 0.34 * Math.sin(37 * x)
  const drift = smooth(edge, 2.8, bridgeClearance) * (0.036 + 0.024 * ripples)
  const center = 0.028 * (1 - smooth(edge, 0, 0.64))
  const width = 0.22 + drift * 3.1 + 0.036 * ripples
  const shoulder = Math.abs(along + 0.045 * Math.sin(x * 11) + 0.054 * end)
  const grain = 0.004 * Math.sin(81 * x + 27 * along) * Math.cos(22 * x - 62 * along)
  return (0.012 + drift + center) * (1 - smooth(shoulder, 0.02, width)) + grain - 0.009
}

function trappedGravel(props: Props, station: number, end: number) {
  // Sample every 3.5 cm across the road and 4.6 cm along it.
  const halfRows = 146, halfColumns = 11
  const ridge = new Grid(2 * halfColumns + 1)
  const { p, right, dir } = frame(station)
  for (let i = 0; i <= 2 * halfRows; i++) {
    const x = bridgeClearance * (i / halfRows - 1)
    for (let j = -halfColumns; j <= halfColumns; j++) {
      const along = j * 0.053
      const h = ridgeHeight(end, x, along)
      const q = p.clone().addScaledVector(right, x).addScaledVector(dir, along)
      const tint = color(0xb49c83, 0.33 + smooth(h, 0, 0.06) * 0.44)
      ridge.add(q.x, q.y + h, q.z, tint, q.x / 2.95, q.z / 2.95)
    }
  }
  ridge.mesh(props.details, jointGravel)
}

// Lay down little fans of loose aggregate across the steel and into the
// gutters. Use the same line as the tire polish in the road material. The
// local seed keeps the scenery elsewhere independent of this scatter.
export function deckDebris(props: Props, station: number, line: number, depth: number) {
  let seed = Math.round(station * 36871)
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const stone = [0x938678, 0xcac0ad, 0x918e85, 0xfff3d9, 0x6f665e, 0xe7d5b9]
  const leaves = [0x785031, 0x9b713a, 0x765735, 0xc59553, 0x655f28]
  const entry = 1 - smooth(Math.abs(depth), 0.6, 8)
  const clusters = Math.floor(4 + 30 * entry + 19 * Math.max(0, 1 - Math.abs(depth)))

  for (let i = 0; i < clusters; i++) {
    const gutter = i < 4
    const side = i % 2 ? 1 : -1
    const center = side * (gutter ? 5.77 - 1.22 * rand() ** 3 : 5.79 * rand())
    const wheel = Math.abs(Math.abs(center - line) - 1.04)
    const clearance = smooth(wheel, 0.12, 0.57)
    if (!gutter && rand() > 0.14 + 0.86 * clearance) continue
    const count = 2 + Math.floor(8 * rand())
    const start = station + rand() - 0.5
    for (let n = 0; n < count; n++) {
      const x = center + (rand() - rand()) * 0.32
      if (Math.abs(x) > bridgeClearance - 0.026) continue
      const s = start + (rand() - rand()) * 0.46
      const f = frame(s)
      const p = f.offset(x)
      const end = Math.sign(s - bridges[0].s)
      const along = s - (bridges[0].s + end * bridges[0].half)
      const iron = Math.abs(along) < 0.19 ? 0.016 : 0
      // Let the chips rest on the raised angle irons at the expansion joint.
      p.y += roadProfile(s, x) + relief(s, x) / meters + Math.max(iron, ridgeHeight(end, x, along))
      const size = 0.016 + (0.024 + 0.051 * clearance) * rand() ** 2.8
      if (gutter && rand() < 0.43) {
        const rotation = new T.Quaternion().setFromUnitVectors(up, f.right.cross(f.dir).normalize())
        rotation.multiply(new T.Quaternion().setFromAxisAngle(up, rand() * Math.PI))
        const length = 0.048 + 0.094 * rand()
        props.place(
          'fallenPetal',
          p.x,
          p.y + 0.007,
          p.z,
          length,
          1,
          length * (0.19 + 0.35 * rand()),
          leaves[Math.floor(rand() * leaves.length)],
          rotation
        )
      } else {
        props.place(
          'pebble',
          p.x,
          p.y + size * 0.07,
          p.z,
          size,
          size * 0.48,
          size * (0.79 + 0.61 * rand()),
          stone[Math.floor(rand() * stone.length)],
          rand() * Math.PI * 2
        )
      }
    }
  }
}

export function viaduct(props: Props) {
  const { s, half } = bridges[0]
  for (const end of [-1, 1]) {
    const station = s + end * half
    trappedGravel(props, station, end)
    for (const side of [-1, 1]) verge(props, station, side, end)
  }
}
