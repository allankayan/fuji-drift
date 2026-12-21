import { ivy } from './creeper.ts'
import { enamel } from './utilities.ts'
import * as T from 'three'
import { sheetRoof } from './sheetRoof.ts'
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
    const put = elevation(props, x, y, z, yaw, undefined, 'framing')
    castShade(x, z, 3.15, 0.63)
    for (const side of [-1, 1]) {
      const u = side * 1.56
      put(u, 0.1, 0, 0.5, 0.58, 0.51, 0x8c8678, 0, 'footing')
      put(u, 1.67, 0, 0.275, 2.92, 0.31, wood)
      props.contact(x + u * Math.cos(yaw), z - u * Math.sin(yaw), 0.78, 0.74, yaw)
      put(u, 0.46, 0, 0.29, 0.36, 0.33, steel, 0, 'steelwork')
      put(u, 0.647, 0, 0.312, 0.046, 0.342, 0x746357, 0, 'steelwork')
      // Forged post straps, hinge pins and tenons at the front of the cross beam.
      for (const h of [0.539, 2.407]) {
        put(u, h, 0, 0.305, 0.109, 0.347, dark, 0, 'steelwork')
        put(u - side * 0.146, h, -0.166, 0.066, 0.235, 0.066, steel, 0, 'drainPipe')
        for (const s of [-1, 1])
          put(u + 0.086 * s, h, 0.177, 0.045, 0.029, 0.045, 0x92745c, Math.PI / 2, 'peg')
      }
      put(u, 2.85, 0.162, 0.178, 0.134, 0.088, 0x8b684b)
      put(u, 2.85, 0.211, 0.04, 0.031, 0.04, dark, Math.PI / 2, 'peg')
      put(u, 2.88, 0, 0.23, 0.26, 1.84, dark)
      put(1.43 * side, 1.42, -0.83, 0.11, 2.36, 1.47, 0xb8a797, 0, 'timber')
      for (const h of [0.46, 1.98, 2.537]) put(1.43 * side, h, -0.83, 0.18, 0.116, 1.51, dark)
      for (let j = 0; j < 7; j++) put(1.376 * side, 1.431, -0.211 - 0.216 * j, 0.047, 2.331, 0.035, 0x876951)
      for (const s of [-1, 1]) put(u, 2.59, s * 0.36, 0.127, 0.14, 0.83, wood, -s * 0.83)
      put(0, 3.26, 0.54 * side, 4.65, 0.136, 1.24, 0xd1cabc, side * 0.39, 'tile')
      put(0, 2.96, side * 1.06, 4.68, 0.18, 0.15, wood)
      put(0, 3.037, side * 1.122, 4.76, 0.062, 0.083, 0x705f51, 0, 'steelwork')
      // The short slope takes twelve tiles across, matching the small roof UVs.
      put(0, 3.26, 0.54 * side, 4.65, 0.136, 1.24, 0xd1cabc, side * 0.39, side > 0 ? 'gateFront' : 'gateBack')
      put(
        0,
        3.073,
        side * 1.076,
        4.657,
        0.168,
        0.247,
        0x74797b,
        side > 0 ? 0.39 : Math.PI - 0.39,
        'gateTiles'
      )
      for (const s of [-1, 1]) put(s * 2.27, 3.21, 0.54 * side, 0.12, 0.24, 1.29, wood, side * 0.39)
    }
    put(0, 2.85, 0, 4.32, 0.26, 0.27, wood)
    put(0, 3.16, 0, 4.58, 0.51, 0.17, 0x948579, 0, 'timber')
    put(0, 3.56, 0, 4.88, 0.21, 0.32, 0x686967, 0, 'tile')
    put(0, 3.69, 0, 4.97, 0.196, 0.269, 0x878d91, 0, 'ridgeCaps')
    for (let i = -5; i <= 5; i++)
      for (const s of [-1, 1]) put(i * 0.417, 3.133, s * 0.541, 0.096, 0.134, 1.214, dark, 0.39 * s)
    if (x === 304 || x === 415 || x === 507) {
      const side = x === 415 ? 1 : -1
      ivy(put, side * 1.562, 0.191, 0.01, 2.911, -side * 1.263)
    }
    // Porcelain light under a shallow metal shade.
    put(0, 2.79, 0.28, 0.19, 0.15, 0.33, steel, 0, 'steelwork')
    put(0, 2.76, 0.39, 0.151, 0.117, 0.151, 0x886e4c, 0, 'drainPipe')
    put(0, 2.7, 0.39, 0.46, 0.07, 0.46, 0x416456, 0, 'pole')
    put(0, 2.58, 0.39, 0.27, 0.26, 0.27, 0xfff5dd, 0, 'produce')
  }
}

export function bulletin(props: Props, x: number, z: number, yaw: number) {
  const put = elevation(props, x, ground(x, z), z, yaw, undefined, 'framing')
  for (const s of [-1, 1]) {
    put(s * 1.66, 1.18, 0, 0.165, 3.27, 0.172, wood)
    put(s * 1.66, 0.16, 0, 0.3, 0.54, 0.33, 0x92867a, 0, 'footing')
    put(s * 1.66, 2.58, 0.22, 0.095, 0.09, 0.62, wood, -0.87)
    put(0, 1.82 + s * 0.83, 0, 3.55, 0.11, 0.24, dark)
  }
  put(0, 1.82, 0, 3.23, 1.6, 0.12, 0xcdc0aa, 0, 'timber')
  put(0, 1.82, 0.074, 3.16, 1.57, 1, 0xeae3d5, 0, 'bulletin')
  sheetRoof(put, 0, -0.409, 3.143, 3.89, 1.099, 0.28, x)
  for (const s of [-1, 1]) {
    props.contact(x + 1.66 * s * Math.cos(yaw), z - 1.66 * s * Math.sin(yaw), 0.49, 0.47)
    put(0, 1.82 + s * 0.749, 0.094, 3.224, 0.048, 0.077, 0x927457)
    for (const v of [-1, 1]) {
      put(1.66 * s, 1.82 + 0.826 * v, 0.13, 0.042, 0.032, 0.042, 0x745a42, Math.PI / 2, 'peg')
      put(1.473 * s, 1.82 + 0.659 * v, 0.085, 0.025, 0.024, 0.025, 0xb58a4e, Math.PI / 2, 'peg')
    }
  }
  castShade(x, z, 2.46, 0.68)
}

// Recess the seat and timetable behind the side screens. The raised slab
// meets the footway at a worn step under the front eave.
export function shelter(props: Props) {
  const x = 564,
    z = 754,
    y = ground(x, z),
    yaw = -0.106
  const [put, right, , left] = [0, 1, 2, 3].map((i) =>
    elevation(props, x, y, z, yaw + (i * Math.PI) / 2, undefined, 'framing')
  )
  props.planting.reserve(x, z, 6.93)
  props.cover.terrain.clear(x, z, 4.04, 2.34, yaw, true)
  castShade(x, z, 6.9, 0.87)
  roof(put, [right, left], 6.9, 3.35, 3.58, 0x485363, true, 3)
  props.contact(x, z, 5.83, 3.864, yaw, 0.76)
  put(0, -0.095, 0, 7.73, 0.67, 4.64, 0x9b9384, 0, 'footing')
  put(0, 0.016, 2.55, 5.34, 0.21, 0.68, 0x887d70, 0, 'footing')
  for (const v of [2.611, 2.685, 2.759]) put(0, 0.121, v, 5.21, 0.018, 0.032, 0x574e44, 0, 'steelwork')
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
      put(s * 3.42, 0.38, t * 1.66, 0.35, 0.27, 0.35, 0x867c6f, 0, 'footing')
      put(s * 3.42, 0.552, t * 1.66, 0.272, 0.141, 0.27, 0x675342, 0, 'steelwork')
      put(s * 3.42, 0.544, t * 1.802, 0.053, 0.035, 0.053, 0x907862, Math.PI / 2, 'peg')
      put(s * 3.42, 3.37, t * 2.01, 0.146, 0.174, 1.28, wood, -0.8 * t)
    }
    put(s * 3.42, 3.77, 0, 0.19, 0.23, 5.12, dark)
    put(0, 3.47, s * 1.66, 7.72, 0.28, 0.3, dark)
    put(s * 2.09, 0.55, -0.88, 0.25, 0.7, 0.79, wood)
    put(s * 2.09, 0.544, -1.082, 0.141, 0.994, 0.142, 0x674737, -0.594)
    put(s * 2.09, 1.103, -1.356, 0.126, 0.916, 0.112, dark)
    put(s * 2.09, 0.305, -0.88, 0.297, 0.126, 0.93, 0x554539, 0, 'steelwork')
    for (const h of [1.617, 3.019]) put(s * 1.47, h, -1.429, 2.764, 0.076, 0.143, 0x896e53)
    for (let i = 0; i < 4; i++)
      put(s * 2.09, 0.968, -1.21 + 0.231 * i, 0.028, 0.012, 0.028, 0x645547, 0, 'peg')
    for (const t of [-1, 1]) {
      put(s * 1.47 + 1.328 * t, 2.32, -1.429, 0.088, 1.33, 0.143, 0x906e51)
      for (const h of [1.616, 3.017])
        put(s * 1.47 + 1.333 * t, h, -1.356, 0.041, 0.018, 0.041, steel, Math.PI / 2, 'peg')
    }
    put(s * 2.863, 3.13, 1.651, 0.131, 1.436, 0.132, wood, 0, 'framing', 0.974 * s)

    put(s * 1.47, 2.32, -1.55, 2.76, 1.48, 0.13, dark)
    put(s * 1.47, 2.32, -1.47, 2.6, 1.32, 1, 0xfff9ea, 0, s < 0 ? 'bulletin' : 'schedule')
  }
  put(0, 1.94, -1.55, 0.21, 3.34, 0.18, wood)
  for (let i = 0; i < 4; i++) put(0, 0.91, -1.21 + 0.23 * i, 5.92, 0.118, 0.213, 0x866755)
  put(0, 1.36, -1.36, 5.92, 0.27, 0.098, wood)
  ivy(put, 3.407, 1.803, 0.25, 3.572, -2.047)
  // Two-sided faded roadside bus marker.
  const base = props.cover.terrain.elevation(559, 756)
  props.contact(559, 756, 0.81, 0.81)
  props.place('drainPipe', 559, base + 0.353, 756, 0.208, 0.186, 0.208, 0x6a483d)
  props.place('pole', 559, base + 0.14, 756, 0.78, 0.35, 0.78, 0x736b5f)
  props.place('drainPipe', 559, base + 1.51, 756, 0.099, 2.84, 0.099, 0xc3bba4)
  const normal = new V(-0.77, 0, 0.64).normalize()
  props.place(
    'pole',
    559,
    base + 2.82,
    756,
    1.06,
    0.128,
    1.06,
    0x4a574e,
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
    props.place('drainPipe', 559, base + h, 756, 0.111, 0.12, 0.111, 0x894834)
}

// Freestanding letter box on the stone verge at the lake lane junction.
export function postbox(props: Props) {
  const x = 393.3,
    z = 757.9
  const put = elevation(props, x, props.cover.terrain.elevation(x, z), z, 2.78, undefined, 'casing')
  castShade(x, z, 1.07, 0.7)
  props.contact(x, z, 0.76, 0.645, 2.78)
  put(0, 0.11, 0, 0.68, 0.45, 0.53, 0x978d7c, 0, 'footing')
  for (const h of [0.373, 0.94]) put(0, h, 0, 0.338, 0.084, 0.338, 0x674e40, 0, 'drainPipe')
  for (const s of [-1, 1]) {
    put(0.383 * s, 1.383, 0.276, 0.034, 0.819, 0.032, 0x902821)
    put(0, 1.924, 0.283 * s, 0.842, 0.081, 0.037, 0x91241f)
    for (const h of [1.16, 1.644]) {
      put(-0.361, h, 0.291, 0.054, 0.096, 0.062, 0x77271e, 0, 'drainPipe')
      put(0.351 * s, h, 0.303, 0.027, 0.02, 0.027, 0x996c49, Math.PI / 2, 'peg')
    }
    for (const t of [-1, 1]) put(s * 0.228, 0.357, t * 0.136, 0.058, 0.043, 0.058, 0x644d34, 0, 'peg')
  }
  put(0.274, 1.199, 0.302, 0.073, 0.039, 0.073, 0xc9a775, Math.PI / 2, 'peg')
  put(0.274, 1.199, 0.324, 0.012, 0.038, 0.007, 0x291e1a, 0, 'fitting')
  put(0, 0.68, 0, 0.23, 1.16, 0.23, 0x493d35, 0, 'drainPipe')
  put(0, 1.44, 0, 0.82, 0.94, 0.54, 0xb63220)
  put(0, 1.93, 0, 0.88, 0.076, 0.62, 0xbf3c24)
  put(0, 1.41, 0.277, 0.748, 0.814, 0.027, 0xd13b25)
  put(0, 1.73, 0.304, 0.62, 0.087, 0.033, 0x231914, 0, 'fitting')
  put(0, 1.79, 0.344, 0.68, 0.04, 0.164, 0x9e2b1d, 0.29, 'steelwork')
  for (const h of [1.47, 1.55]) put(0, h, 0.298, 0.23, 0.037, 0.019, 0xfff1dc)
  put(0, 1.4, 0.298, 0.04, 0.14, 0.02, 0xfff1dc)
  put(0, 1.16, 0.31, 0.392, 0.148, 0.031, 0x9e8164, 0, 'steelwork')
  put(0, 1.16, 0.329, 0.367, 0.118, 0.012, 0xefe9d4, 0, 'fitting')
  for (const s of [-1, 1]) {
    put(s * 0.091, 1.187, 0.338, 0.143, 0.029, 0.006, 0x8e3727, 0, 'fitting')
    for (const h of [1.136, 1.155]) put(s * 0.089, h, 0.338, 0.112, 0.012, 0.006, 0x616056, 0, 'fitting')
  }
}
