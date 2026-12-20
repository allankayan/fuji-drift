import { enamel } from './utilities.ts'
import * as T from 'three'
import { elevation, roof } from './buildings.ts'
import { gates } from './gardens.ts'
import { Props, V } from './geometry.ts'
import { castShade } from './light.ts'
import { ground } from './map.ts'

const wood = 0x705344,
  dark = 0x413731,
  steel = 0x545450

// A small tiled canopy on two posts. Leave the leaves folded against
// the returns so the footways through the garden walls remain open.
export function gardenGates(props: Props) {
  for (const [x, z, yaw] of gates) {
    const y = ground(x, z)
    const put = elevation(props, x, y, z, yaw)
    castShade(x, z, 3.15, 0.63)
    for (const side of [-1, 1]) {
      const u = side * 1.56
      put(u, 0.1, 0, 0.5, 0.58, 0.51, 0x8c8678)
      put(u, 1.67, 0, 0.275, 2.92, 0.31, wood)
      put(u, 0.46, 0, 0.29, 0.36, 0.33, steel)
      put(u, 2.88, 0, 0.23, 0.26, 1.84, dark)
      put(1.43 * side, 1.42, -0.83, 0.11, 2.36, 1.47, 0xb8a797, 0, 'timber')
      for (const h of [0.46, 1.98]) put(1.43 * side, h, -0.83, 0.18, 0.116, 1.51, dark)
      for (const s of [-1, 1]) put(u, 2.59, s * 0.36, 0.127, 0.14, 0.83, wood, -s * 0.83)
      put(0, 3.26, 0.54 * side, 4.65, 0.136, 1.24, 0xd1cabc, side * 0.39, 'tile')
      put(0, 2.96, side * 1.06, 4.68, 0.18, 0.15, wood)
      for (const s of [-1, 1]) put(s * 2.27, 3.21, 0.54 * side, 0.12, 0.24, 1.29, wood, side * 0.39)
    }
    put(0, 2.85, 0, 4.32, 0.26, 0.27, wood)
    put(0, 3.16, 0, 4.58, 0.51, 0.17, 0x948579, 0, 'timber')
    put(0, 3.56, 0, 4.88, 0.24, 0.32, steel)
    put(0, 3.71, 0, 4.97, 0.096, 0.19, 0x666762)
    for (let i = -4; i <= 4; i++) put(i * 0.49, 3.09, 0, 0.11, 0.125, 2.08, dark)
    // Porcelain light under a shallow metal shade.
    put(0, 2.79, 0.28, 0.19, 0.15, 0.33, steel)
    put(0, 2.7, 0.39, 0.46, 0.07, 0.46, 0x416456, 0, 'pole')
    put(0, 2.58, 0.39, 0.27, 0.26, 0.27, 0xfff5dd, 0, 'produce')
  }
}

export function bulletin(props: Props, x: number, z: number, yaw: number) {
  const put = elevation(props, x, ground(x, z), z, yaw)
  for (const s of [-1, 1]) {
    put(s * 1.66, 1.18, 0, 0.165, 3.27, 0.172, wood)
    put(s * 1.66, 0.16, 0, 0.3, 0.54, 0.33, 0x92867a)
    put(s * 1.66, 2.58, 0.22, 0.095, 0.09, 0.62, wood, -0.87)
    put(0, 1.82 + s * 0.83, 0, 3.55, 0.11, 0.24, dark)
  }
  put(0, 1.82, 0, 3.23, 1.6, 0.12, 0xcdc0aa, 0, 'timber')
  put(0, 1.82, 0.074, 3.16, 1.57, 1, 0xeae3d5, 0, 'bulletin')
  put(0, 2.85, 0.14, 3.89, 0.078, 1.11, 0xbfae9a, 0.28, 'tin')
  put(0, 2.67, 0.61, 3.87, 0.11, 0.11, dark)
  castShade(x, z, 2.46, 0.68)
}

// Recess the seat and timetable behind the side screens. The raised slab
// meets the footway at a worn step under the front eave.
export function shelter(props: Props) {
  const x = 564,
    z = 754,
    y = ground(x, z),
    yaw = -0.106
  const [put, right, , left] = [0, 1, 2, 3].map((i) => elevation(props, x, y, z, yaw + (i * Math.PI) / 2))
  props.planting.reserve(x, z, 6.93)
  props.cover.terrain.clear(x, z, 4.04, 2.34, yaw, true)
  castShade(x, z, 6.9, 0.87)
  roof(put, [right, left], 6.9, 3.35, 3.58, 0x485363, true, 3)
  put(0, -0.095, 0, 7.73, 0.67, 4.64, 0x9b9384)
  put(0, 0.016, 2.55, 5.34, 0.21, 0.68, 0x887d70)
  put(0, 1.94, -1.67, 6.96, 3.53, 0.16, 0xe3d6c3, 0, 'timber')
  for (const side of [right, left]) {
    side(0, 0.92, 3.45, 3.35, 1.4, 0.137, 0xb5ab9e, 0, 'timber')
    side(0, 2.36, 3.45, 3.35, 1.52, 1, 0xaaa79c, 0, 'display')
    side(0, 3.42, 3.45, 3.35, 0.75, 0.13, 0xd8c4ac, 0, 'timber')
    for (let i = -3; i <= 3; i++) side(i * 0.404, 2.35, 3.46, 0.061, 1.47, 0.17, wood)
    for (const h of [0.45, 1.61, 3.08, 3.56]) side(0, h, 3.45, 3.48, 0.135, 0.27, wood)
  }
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      put(s * 3.42, 1.99, t * 1.66, 0.249, 3.75, 0.25, wood)
      put(s * 3.42, 0.38, t * 1.66, 0.35, 0.27, 0.35, 0x867c6f)
      put(s * 3.42, 3.37, t * 2.01, 0.146, 0.174, 1.28, wood, -0.8 * t)
    }
    put(s * 3.42, 3.77, 0, 0.19, 0.23, 5.12, dark)
    put(0, 3.47, s * 1.66, 7.72, 0.28, 0.3, dark)
    put(s * 2.09, 0.55, -0.88, 0.25, 0.7, 0.79, wood)
    put(s * 1.47, 2.32, -1.55, 2.76, 1.48, 0.13, dark)
    put(s * 1.47, 2.32, -1.47, 2.6, 1.32, 1, 0xfff9ea, 0, s < 0 ? 'bulletin' : 'schedule')
  }
  put(0, 1.94, -1.55, 0.21, 3.34, 0.18, wood)
  for (let i = 0; i < 4; i++) put(0, 0.91, -1.21 + 0.23 * i, 5.92, 0.118, 0.213, 0x866755)
  put(0, 1.36, -1.36, 5.92, 0.27, 0.098, wood)
  // Two-sided faded roadside bus marker.
  const base = ground(559, 756)
  props.place('pole', 559, base + 0.14, 756, 0.78, 0.35, 0.78, 0x736b5f)
  props.place('pole', 559, base + 1.51, 756, 0.099, 2.84, 0.099, 0xc3bba4)
  const normal = new V(-0.77, 0, 0.64).normalize()
  props.place(
    'pole',
    559,
    base + 2.82,
    756,
    1.06,
    0.128,
    1.06,
    0x7d482c,
    new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), normal)
  )
  for (const s of [-1, 1])
    enamel(
      props.details,
      '北岸口',
      559 + normal.x * s * 0.069,
      base + 2.82,
      756 + normal.z * s * 0.069,
      Math.atan2(s * normal.x, s * normal.z),
      1.02,
      1.02,
      true
    )
  for (const h of [0.44, 0.88, 1.73, 2.26])
    props.place('pole', 559, base + h, 756, 0.111, 0.12, 0.111, 0x894834)
}

// Freestanding letter box on the stone verge at the lake lane junction.
export function postbox(props: Props) {
  const x = 393.3, z = 757.9
  const put = elevation(props, x, props.cover.terrain.elevation(x, z), z, 2.78)
  castShade(x, z, 1.07, 0.7)
  put(0, 0.11, 0, 0.68, 0.45, 0.53, 0x978d7c)
  put(0, 0.68, 0, 0.23, 1.16, 0.23, 0x493d35, 0, 'pole')
  put(0, 1.44, 0, 0.82, 0.94, 0.54, 0xb63220)
  put(0, 1.93, 0, 0.88, 0.076, 0.62, 0xbf3c24)
  put(0, 1.41, 0.277, 0.748, 0.814, 0.027, 0xd13b25)
  put(0, 1.73, 0.304, 0.62, 0.087, 0.033, 0x352722)
  put(0, 1.79, 0.344, 0.68, 0.04, 0.164, 0x872819, 0.29)
  for (const h of [1.47, 1.55]) put(0, h, 0.298, 0.23, 0.037, 0.019, 0xfff1dc)
  put(0, 1.4, 0.298, 0.04, 0.14, 0.02, 0xfff1dc)
  put(0, 1.16, 0.304, 0.33, 0.112, 0.023, 0xdac6a6)
}
