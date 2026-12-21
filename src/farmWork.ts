import type { Wall } from './buildings.ts'
import type { Props } from './geometry.ts'
import { farmPoint, isWorkshop, shedRun, shedSide, type Farm } from './farmLots.ts'
import { sheetRoof } from './farmRoof.ts'

const iron = 0x4c4941,
  wood = 0xb5977b,
  beam = 0x967964,
  split = 0xd5bf9e

export function crate(wall: Wall, u: number, y: number, v: number, tint: number) {
  wall(u, y + 0.285, v, 1.08, 0.57, 0.79, 0x443425, 0, 'fitting')
  for (const sign of [-1, 1]) {
    const z = v + sign * 0.41
    for (let j = 0; j < 3; j++) {
      wall(u, y + 0.108 + j * 0.195, z, 1.12, 0.166, 0.057, tint, 0, 'joinery')
      wall(u + 0.55 * sign, y + 0.108 + j * 0.195, v, 0.056, 0.166, 0.816, tint, 0, 'joinery')
    }
    for (const side of [-1, 1]) wall(u + side * 0.473, y + 0.3, z, 0.09, 0.6, 0.128, tint, 0, 'joinery')
    wall(u, y + 0.486, z + sign * 0.031, 0.313, 0.056, 0.02, 0x32281f, 0, 'fitting')
  }
}

// A two-wheel carrier. The iron tyres touch the floor, with its bed
// supported by the axle and two feet under the handles.
function cart(wall: Wall, x: number, y: number, v: number, shade: Shade) {
  const blue = 0x578ba8
  shade(x - 0.44, v, 1.94, 1.07, 0.59)
  wall(x, y + 0.488, v, 0.16, 1.49, 0.16, iron, Math.PI / 2, 'peg')
  wall(x - 0.09, y + 0.64, v, 2.14, 0.136, 1.07, 0x645542, 0, 'fitting')
  for (const side of [-1, 1]) {
    const z = v + 0.67 * side
    shade(x, z, 0.42, 0.217, 0.85)
    shade(x - 0.94, v + 0.37 * side, 0.22, 0.21, 0.77)
    wall(x, y + 0.48, z, 1, 1, 1, 0x352f28, 0, 'hose')
    wall(x, y + 0.48, z, 0.923, 0.923, 0.79, 0x988576, 0, 'hose')
    for (let i = 0; i < 7; i++) wall(x, y + 0.48, z, 0.028, 0.865, 0.028, 0xa69378, 0, 'peg', (i * Math.PI) / 7)
    wall(x, y + 0.48, z, 0.162, 0.21, 0.162, iron, Math.PI / 2, 'peg')
    wall(x - 0.092, y + 1.01, v + 0.486 * side, 2.09, 0.61, 0.077, blue, 0, 'casing')
    wall(x - 0.09 + side * 1.03, y + 1.01, v, 0.079, 0.61, 1.08, 0x516f7a, 0, 'casing')
    for (let j = -2; j <= 2; j++)
      wall(x - 0.09 + j * 0.5, y + 1, v + 0.548 * side, 0.054, 0.7, 0.062, 0x7d7770, 0, 'fitting')
    for (const h of [0.73, 1.33]) wall(x - 0.09, y + h, v + 0.541 * side, 2.196, 0.06, 0.073, iron, 0, 'fitting')
    wall(x - 0.94, y + 0.31, v + 0.37 * side, 0.071, 0.62, 0.071, iron, 0, 'fitting')
    wall(x - 1.83, y + 0.851, v + 0.424 * side, 1.84, 0.086, 0.084, 0x817462, 0, 'fitting', -0.25)
    wall(x - 2.6, y + 1.05, v + 0.424 * side, 0.427, 0.1, 0.104, 0x393631, 0, 'fitting', -0.25)
  }
}

function firewood(wall: Wall, x: number, y: number, z: number) {
  for (const sign of [-1, 1]) wall(x + 1.18 * sign, y + 1.09, z, 0.145, 2.19, 1.14, wood, 0, 'board')
  for (let row = 0; row < 2; row++) {
    wall(x, y + 0.08 + row * 1.03, z, 2.39, 0.133, 1.22, beam, 0, 'board')
    wall(x, y + 0.57 + row * 1.03, z - 0.5, 2.26, 0.94, 0.13, 0x35271c)
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 9 - (j % 2); i++) {
        const t = i * 47.6 + j * 2.15 + row * 19.7
        const u = (i - 4 + 0.5 * (j % 2)) * 0.247
        const width = 0.245 + 0.024 * Math.cos(t)
        wall(
          x + u,
          y + 0.27 + row * 1.03 + j * 0.22 + 0.017 * Math.sin(2 * t),
          z + 0.056 * Math.cos(t * 0.34),
          width,
          1.04 + 0.094 * Math.sin(t),
          0.223,
          i % 3 ? 0xf3ddbc : 0xcbb397,
          Math.PI / 2 + 0.033 * Math.sin(t),
          'firewood'
        )
      }
  }
}

function ladder(wall: Wall, x: number, y: number, z: number) {
  for (const s of [-1, 1]) wall(x + s * 0.36, y + 1.65, z + 0.49, 0.089, 3.44, 0.095, split, -0.25, 'joinery')
  for (let i = 1; i <= 9; i++) wall(x, y + i * 0.337, z + 0.91 - i * 0.086, 0.837, 0.081, 0.078, wood, 0, 'joinery')
}

// A sliding door is built up in layers on an exterior iron runner.
// Move both leaves independently to vary how much of the bay is open.
export function slidingDoor(wall: Wall, x: number, base: number, z: number, w: number, h: number, tint: number) {
  wall(x, base + h / 2, z, w, h, 0.106, tint, 0, 'board')
  for (const s of [-1, 1]) {
    wall(x + s * (w / 2 - 0.06), base + h / 2, z + 0.076, 0.127, h, 0.092, wood, 0, 'board')
    wall(x + s * w * 0.31, base + h + 0.06, z + 0.042, 0.092, 0.29, 0.086, iron, 0, 'fitting')
    wall(x + s * w * 0.31, base + h + 0.18, z + 0.086, 0.134, 0.074, 0.134, iron, Math.PI / 2, 'peg')
  }
  for (const f of [0.043, 0.694, 0.96]) {
    wall(x, base + h * f, z + 0.091, w, 0.136, 0.065, beam, 0, 'board')
    for (const s of [-1, 1])
      wall(x + s * (w / 2 - 0.082), base + h * f, z + 0.134, 0.051, 0.041, 0.051, iron, Math.PI / 2, 'peg')
  }
  wall(x - w / 2 + 0.244, base + 1.36, z + 0.13, 0.049, 0.35, 0.08, iron, 0, 'fitting')
  for (const f of [1.207, 1.515])
    wall(x - w / 2 + 0.244, base + f, z + 0.099, 0.058, 0.048, 0.118, iron, 0, 'fitting')
}

type Shade = (x: number, z: number, rx: number, rz: number, opacity: number) => void

// Rope coils hang over pegs in the tie beam, with a binding around the
// upper arc. Offset the turns in depth to keep them distinct edge-on.
export function coil(wall: Wall, u: number, y: number, v: number, size: number, tint: number) {
  wall(u, y, v + 0.154, 0.08, 0.374, 0.08, iron, Math.PI / 2, 'peg')
  wall(u, y + 0.041, v + 0.338, 0.074, 0.136, 0.075, iron, 0, 'peg')
  for (let i = 0; i < 3; i++) {
    const span = size * (1 - 0.067 * i)
    wall(u + 0.021 * Math.sin(i), y - 0.503 * span, v + 0.094 + i * 0.065, span, 1.22 * span, 1.08, tint, 0, 'hose')
  }
  for (const s of [-1, 1]) wall(u + s * 0.089, y - 0.052, v + 0.166, 0.048, 0.207, 0.261, 0x765d3b, 0, 'fitting')
}

// A pair of spades with iron blades, sockets and a wooden D grip.
function spades(wall: Wall, x: number, y: number, z: number) {
  for (const sign of [-1, 1]) {
    const u = x + sign * 0.264
    wall(u, y + 0.276, z, 0.38, 0.469, 0.074, 0x796c5d, -0.28, 'casing')
    wall(u, y + 0.091, z + 0.061, 0.374, 0.063, 0.151, 0x988474, Math.PI / 2, 'peg')
    wall(u, y + 0.494, z - 0.038, 0.12, 0.306, 0.116, 0x615849, -0.21, 'peg')
    wall(u, y + 1.182, z - 0.191, 0.075, 1.42, 0.075, split, -0.21, 'peg')
    for (const s of [-1, 1])
      wall(u + s * 0.081, y + 1.948, z - 0.356, 0.049, 0.294, 0.051, iron, -0.21, 'peg', -s * 0.451)
    wall(u, y + 2.068, z - 0.384, 0.338, 0.064, 0.071, split, 0, 'joinery')
  }
}

// Set the shed against the gable seen first on the approach.
export function leanTo(props: Props, lot: Farm, walls: Wall[]) {
  const { width: w, depth: d, eave: h, variant, kind } = lot
  const [front, right, back, left] = walls
  const mirror = shedSide(lot)
  const side = mirror > 0 ? right : left,
    along = w / 2
  const span = d * 0.71,
    run = shedRun(lot)
  const high = Math.min(4.05, h - 0.35),
    low = high - run * 0.263
  const under: Shade = (u, v, rx, rz, k) =>
    props.contact(...farmPoint(lot, v * mirror, -u * mirror), rx, rz, lot.yaw + Math.PI / 2, k, lot.level + 0.115)
  sheetRoof(side, 0, along - 0.08, high, span + 0.56, run, 0.263, variant)
  side(0, low - 0.29, along + run - 0.42, span + 0.41, 0.251, 0.221, wood, 0, 'board')
  for (const s of [-1, 1]) {
    const u = s * (span / 2 - 0.17)
    side(u, low / 2 - 0.11, along + run - 0.43, 0.217, low + 0.16, 0.223, wood, 0, 'board')
    side(u, 0.04, along + run - 0.43, 0.45, 0.69, 0.458, 0x999687)
    side(u - 0.38 * s, low - 0.72, along + run - 0.43, 0.146, 1.106, 0.151, wood, 0, 'joinery', s * 0.79)
  }
  side(0, -0.485, along + run * 0.48, span, 1.2, run - 0.05, 0xe3d1ba, 0, 'floor')
  if (!isWorkshop(lot)) {
    // The rear half is an enclosed tool cupboard. In front, a half
    // stack and spades sit inside the diagonal braces beneath the eave.
    const u = mirror * span * 0.24,
      v = along + run - 0.47
    back(-mirror * (along + run * 0.45), 1.58, span / 2 - 0.14, run - 0.29, 3.04, 0.142, 0xcebba8, 0, 'board')
    side(u, low * 0.47, v, span * 0.475, low - 0.29, 0.127, 0xd5c0ab, 0, 'board')
    slidingDoor(side, u, 0.161, v + 0.136, span * 0.427, low - 0.666, 0xfde5cb)
    side(u, low - 0.349, v + 0.162, span * 0.49, 0.089, 0.092, iron, 0, 'fitting')
    front(mirror * (along + run * 0.454), 1.54, 0.063, run - 0.33, 2.88, 0.124, 0xb59576, 0, 'board')
    const roll = mirror * Math.atan(0.263)
    front(mirror * (along + run * 0.454), 3.06, 0.063, run - 0.22, 0.864, 0.111, wood, 0, 'board', -roll)
    back(-mirror * (along + run * 0.454), 3.06, span / 2 - 0.14, run - 0.22, 0.864, 0.124, wood, 0, 'board', roll)
    if (mirror < 0) {
      firewood(side, -u, 0.115, v - 0.87)
      under(-u, v - 0.87, 1.48, 1.09, 0.89)
      spades(front, -along - 0.813, 0.115, 0.568)
    } else {
      ladder(side, -u, 0.115, along + 0.328)
      for (let i = 0; i < 2; i++) crate(side, -u - 0.482, 0.115 + i * 0.601, v - 0.593, 0xd6ac60)
      under(-u - 0.482, v - 0.593, 1.08, 0.788, 0.79)
      spades(side, -u + 0.849, 0.115, along + 0.709)
    }
    coil(side, u, low - 0.82, v + 0.361, 0.812, 0xb39c71)
  } else if (variant === 9 || kind === 'boathouse') {
    // At the sunflower bend and the landing the end of the lean-to is
    // seen first. Turn the loaded rack out towards the path.
    firewood(front, along + 1.674, 0.115, span / 2 - 0.982)
    under(-span / 2 + 0.982, along + 1.674, 0.975, 1.57, 0.82)
    ladder(side, span * 0.23, 0.115, along + 0.27)
  } else {
    firewood(side, span * 0.21, 0.115, along + run - 1.05)
    under(span * 0.21, along + run - 1.05, 1.64, 0.96, 0.85)
    ladder(side, -span * 0.31, 0.115, along + 0.28)
    spades(side, -span * 0.103, 0.115, along + 0.61)
  }
  for (const s of [-1, 1]) under(s * (span / 2 - 0.265), along + run - 0.43, 0.32, 0.38, 0.87)
}

export function workBay(props: Props, lot: Farm, walls: Wall[]) {
  const { width: w, depth: d, eave: h, variant, kind } = lot
  const [front] = walls
  const mirror = shedSide(lot)
  const z = d / 2,
    floor = 0.263,
    top = h - 0.94,
    rear = z - 3.16,
    bay = -mirror * w * 0.18
  const shade: Shade = (u, v, rx, rz, k) =>
    props.contact(...farmPoint(lot, u, v), rx, rz, lot.yaw, k, lot.level + floor)
  // Recessed floor, side returns and a shaded wall of tools at the back.
  front(0, floor - 0.5, z - 1.41, w + 0.06, 1, 3.91, 0xe4d6c1, 0, 'floor')
  front(0, (floor + top) / 2, rear, w - 0.32, top - floor, 0.193, 0x766452, 0, 'board')
  const panel = kind === 'boathouse' ? 'nets' : variant === 8 ? 'shutters' : 'tools'
  front(-mirror * w * 0.245, (floor + top) / 2, rear + 0.112, w * 0.457, top - floor, 1, 0xfffcf4, 0, panel)
  front(0, top - 0.134, rear + 0.26, w - 0.45, 0.253, 0.28, wood, 0, 'board')
  for (const s of [-1, 1]) front(s * (w / 2 - 0.27), top / 2, rear + 0.23, 0.161, top, 0.26, beam, 0, 'board')
  front(0, top + 0.51, z, w, 1.06, 0.185, 0x97795d, 0, 'board')
  front(0, top + 0.105, z + 0.115, w + 0.62, 0.255, 0.292, beam, 0, 'board')
  front(0, top + 0.164, z + 0.34, w + 0.41, 0.076, 0.085, iron, 0, 'box')
  for (let i = -1; i <= 1; i++) {
    const u = i * (w * 0.5 - 0.19)
    front(u, top * 0.5 + 0.145, z, 0.248, top - 0.12, 0.246, beam, 0, 'board')
    front(u, 0.32, z, 0.347, 0.44, 0.349, 0x8b8477)
    shade(u * 0.979, z, 0.426, 0.478, 0.87)
    for (const s of [-1, 1])
      if (i * s <= 0) {
        front(u + s * 0.445, top - 0.443, z - 0.107, 0.171, 1.32, 0.157, wood, 0, 'joinery', -s * 0.795)
      }
  }
  // Loft vents and tracks continue beyond the sliding leaves.
  const vent = w * 0.32
  front(bay, top + 0.518, z + 0.108, vent, 0.52, 0.056, 0x281f18)
  for (let i = 0; i <= 16; i++)
    front(bay + vent * (i / 16 - 0.5), top + 0.523, z + 0.17, 0.072, 0.6, 0.122, wood, 0, 'joinery')
  front(bay, top + 0.826, z + 0.133, vent + 0.23, 0.088, 0.24, beam, 0, 'board')
  for (let i = 0; i < 2; i++) {
    const u = mirror * w * (0.121 + i * 0.243)
    slidingDoor(front, u, floor, z + 0.318, w * 0.242, top - floor - 0.033, i ? 0xf7dfc6 : 0xe9d8c6)
  }
  if (variant === 9 || variant === 5) {
    cart(front, bay - 0.34, floor, z - (variant === 9 ? 0.728 : 1.418), shade)
    if (variant === 5) crate(front, bay - 0.73, floor + 1.308, z - 1.405, 0xdeb47c)
  } else if (kind === 'boathouse') {
    front(bay, top - 0.208, z - 0.31, w * 0.342, 0.226, 0.194, wood, 0, 'board')
    for (let i = 0; i < 2; i++)
      coil(front, bay + 0.85 - 1.255 * i, top - 0.217, z - 0.212, 1.09 - 0.196 * i, 0xc0a679)
    ladder(front, bay - 1.37, floor, rear + 0.28)
    spades(front, bay - 0.4, floor, rear + 0.71)
  } else {
    firewood(front, bay + 0.397, floor, z - 1.34)
    shade(bay + 0.397, z - 1.34, 1.58, 1.06, 0.81)
  }
  const count = variant === 4 || variant === 5 ? 3 : variant === 9 ? 2 : 1
  const stack = -0.864 * mirror
  for (let i = 0; i < count; i++)
    crate(front, stack - 0.037 * mirror * i, floor + 0.602 * i, z - 0.158, i === 1 ? 0xd6ac60 : 0xf7dbab)
  shade(stack, z - 0.158, 0.873, 0.694, 0.91)
  const poles = -mirror * (w * 0.5 - 0.92)
  const height = Math.min(2.94, top - floor - 0.25)
  for (let i = 0; i < 5; i++) {
    const size = height + 0.24 * Math.sin(i)
    front(
      poles - 0.172 * (i - 2),
      floor + size * 0.48,
      z - 0.794,
      0.14,
      size,
      0.124,
      split,
      -0.25,
      'joinery',
      0.07 * mirror
    )
  }
  shade(poles, z - 0.454, 0.787, 0.516, 0.79)
  if (variant === 5 || variant === 8) {
    // A second roof covers the open half of the threshold.
    const u = -mirror * w * 0.245
    sheetRoof(front, u, z + 0.01, top + 0.414, w * 0.53, 2.83, 0.224, variant + 3)
    for (const s of [-1, 1]) {
      const x = u + s * (w * 0.244 - 0.174)
      front(x, top / 2 - 0.27, z + 2.35, 0.181, top - 0.213, 0.19, wood, 0, 'board')
      front(x, -0.027, z + 2.35, 0.395, 0.52, 0.388, 0x867c6c)
      front(x - 0.307 * s, top - 0.75, z + 2.35, 0.119, 0.94, 0.135, wood, 0, 'joinery', s * 0.765)
    }
  }
}
