import { elevation, type Panel, type Wall } from './buildings.ts'
import { approaches, doorOffset, farmPoint, farms, hasLeanTo, isWorkshop, shedSide, type Farm } from './farmLots.ts'
import { farmRoof, sheetRoof } from './farmRoof.ts'
import { coil, crate, leanTo, slidingDoor, workBay } from './farmWork.ts'
import { Props, random, V } from './geometry.ts'
import { aerial, condenser, cylinders } from './household.ts'
import { castShade } from './light.ts'
import { ground, inPaddy, nearby } from './map.ts'

const frame = 0x916e55,
  wood = 0xb39472,
  charred = 0x755847,
  plaster = 0xe7d9be

// A timber reveal projects beyond the glass. The door tracks sit inside
// the jambs, with the two sliding pairs meeting at a deeper central post.
function opening(wall: Wall, kind: Panel, u: number, bottom: number, v: number, w: number, h: number) {
  const y = bottom + h / 2
  wall(u, y, v + 0.033, w + 0.08, h + 0.093, 0.059, 0x27211a)
  wall(u, y, v + 0.076, w, h, 1, kind === 'paper' ? 0xe9d9c4 : 0xfff9f1, 0, kind)
  for (const s of [-1, 1]) {
    wall(u + (s * w) / 2, y, v + 0.144, 0.141, h + 0.22, 0.182, frame, 0, 'board')
    wall(u, y + (s * h) / 2, v + 0.148, w + 0.33, 0.122, 0.31, wood, 0, 'board')
  }
  wall(u, y, v + 0.128, 0.124, h, 0.109, charred, 0, 'board')
  if (kind === 'glass' || kind === 'display') {
    const rail = kind === 'glass' ? 0.307 : 0.38
    wall(u, bottom + h * rail, v + 0.138, w, 0.092, 0.146, wood, 0, 'joinery')
    for (let i = -3; i <= 3; i++)
      if (i !== 0)
        wall(
          u + (i * w) / 8,
          bottom + h * (0.5 + 0.5 * rail),
          v + 0.111,
          0.052,
          h * (1 - rail),
          0.059,
          frame,
          0,
          'joinery'
        )
  } else if (kind === 'curtain' || kind === 'paper') {
    for (const s of [-1, 1]) wall(u + s * w * 0.25, y, v + 0.126, 0.076, h, 0.096, frame, 0, 'joinery')
  }
}

function screen(wall: Wall, x: number, y: number, z: number, width: number, height: number) {
  const count = Math.ceil(width / 0.172)
  for (let i = 0; i <= count; i++)
    wall(x + width * (i / count - 0.5), y, z, 0.067, height, 0.091, i % 4 ? wood : frame, 0, 'joinery')
  for (const s of [-1, 1])
    wall(x, y + s * height * 0.396, z - 0.055, width + 0.14, 0.094, 0.093, charred, 0, 'board')
}

// Partially rolled sudare. Tied reeds are separated at the bottom and
// gathered around a bamboo tube, with dark cords in front of the weave.
function blind(wall: Wall, x: number, top: number, z: number, width: number, drop: number) {
  const count = Math.ceil(drop / 0.043)
  wall(x, top, z, width + 0.21, 0.086, 0.084, 0xd7b880, 0, 'board')
  for (let i = 0; i < count; i++) {
    const bow = Math.sin((i / count) * Math.PI) * 0.046
    wall(
      x,
      top - (drop * (i + 0.5)) / count,
      z + bow,
      width + 0.031 * Math.sin(i * 1.173),
      (drop * 0.94) / count,
      0.034,
      [0xf8d28f, 0xdec290, 0xffdb9c, 0xedc584, 0xc7ab75][i % 5],
      0,
      'joinery'
    )
  }
  wall(x, top - drop, z + 0.051, 0.158, width + 0.121, 0.158, 0xd5b481, 0, 'peg', Math.PI / 2)
  for (const s of [-1, 1]) {
    const u = x + s * width * 0.367
    wall(u, top - drop / 2, z + 0.076, 0.023, drop, 0.026, 0x4e3e2e, 0, 'fitting')
    wall(u, top - drop, z + 0.051, 0.173, 0.058, 0.176, 0x59462f, 0, 'peg', Math.PI / 2)
    wall(u, top + 0.066, z - 0.227, 0.052, 0.059, 0.605, 0x5c4d3e, 0, 'fitting')
  }
}

function wallsOf(lot: Farm, walls: Wall[]) {
  const { width: w, depth: d, eave: h, variant, kind } = lot
  const work = isWorkshop(lot),
    store = kind === 'granary'
  const finish = [0xe3c7ac, 0xe5d1b9, 0xc0ad9b, 0xead8bc][variant % 4]
  const [front] = walls
  // Closed plinth, apron and a raised sill. Keep the centre hollow in
  // open workshops so the doors can slide across a real opening.
  front(0, -0.409, 0, w + 0.27, 1.26, d + 0.27, 0x847b6b)
  if (!work) front(0, 0.229, 0, w + 0.39, 0.125, d + 0.39, 0xa59c8b)
  for (const [i, wall] of walls.entries()) {
    const end = i % 2 === 1,
      width = end ? d : w,
      v = (end ? w : d) / 2
    if (i === 0 && work) continue
    const lime = store || (end && !work)
    const belt = store ? h * 0.51 : kind === 'loft' ? 3.63 : 1.53
    wall(0, h / 2 + 0.11, v - 0.09, width, h - 0.22, 0.18, lime ? plaster : finish, 0, lime ? 'plaster' : 'board')
    if (lime) wall(0, belt * 0.5 + 0.165, v + 0.021, width + 0.06, belt - 0.263, 0.065, 0x947d6c, 0, 'board')
    for (const y of lime ? [0.36, belt, h - 0.145] : [0.36, h - 0.145])
      wall(0, y, v + 0.072, width + 0.2, 0.159, 0.143, charred, 0, 'board')
    if (work) {
      // Narrow battens, knee rail and a boarded service hatch at the back.
      for (let j = 1; j < width; j++)
        wall(j - width / 2, h * 0.5 + 0.17, v + 0.041, 0.055, h - 0.48, 0.069, frame, 0, 'joinery')
      wall(0, 1.12, v + 0.104, width, 0.117, 0.103, wood, 0, 'board')
      if (!end) opening(wall, 'shutters', variant % 2 ? -1.32 : 1.32, 1.41, v + 0.15, 5.25, 2.1)
    } else if (i !== 0) {
      if (store) {
        const count = end ? 1 : 2
        for (let j = 0; j < count; j++) {
          const u = (j - 0.5 * (count - 1)) * width * 0.48
          wall(u, h - 1.42, v + 0.09, 2.17, 1.28, 0.19, 0x302a23)
          screen(wall, u, h - 1.42, v + 0.246, 2.09, 1.45)
          wall(u, h - 0.687, v + 0.43, 2.81, 0.108, 1.06, 0x927c6a, 0.246, 'board')
        }
      } else {
        const span = width * (end ? 0.47 : 0.42)
        const u = end ? (i === 1 ? -0.61 : 0.91) : width * 0.172
        opening(wall, end ? 'display' : 'glass', u, 1.68, v + 0.036, span, 1.594)
        wall(u, 3.456, v + 0.417, span + 0.56, 0.147, 1.12, 0xbaa28f, 0.252, 'board')
        if (!end) opening(wall, 'shutters', -width * 0.301, 0.635, v + 0.04, width * 0.304, 2.53)
        if (kind === 'loft') {
          opening(wall, end ? 'shutters' : 'curtain', 0, 4.055, v + 0.02, width * 0.6, h - 4.614)
          if (end)
            for (const side of [-1, 1])
              wall(side * width * 0.38, h * 0.5, v + 0.084, 0.18, h, 0.174, frame, 0, 'board')
        }
      }
    }
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      front(
        sx * (w / 2 - 0.022),
        h * 0.5 + 0.123,
        sz * (d / 2 - 0.022),
        0.258,
        h - 0.141,
        0.253,
        charred,
        0,
        'board'
      )
}

function loft(lot: Farm, front: Wall) {
  const { width: w, depth: d, eave: h, variant } = lot
  const z = d / 2,
    level = 3.895
  const upper = h - level - 0.412
  const flip = variant === 3 ? -1 : 1
  for (const s of [-1, 1])
    opening(front, s === flip ? 'curtain' : 'glass', s * w * 0.235, level + 0.168, z, w * 0.45, upper)
  // Two overlapping runs of weatherboards form a balcony, with a
  // shallow drip roof and exposed outriggers tucked directly underneath.
  sheetRoof(front, 0, z, level - 0.172, w + 0.78, 2.14, 0.186, variant + 4)
  front(0, level - 0.002, z + 0.704, w - 0.17, 0.13, 1.54, wood, 0, 'board')
  front(0, level - 0.101, z + 1.489, w - 0.06, 0.176, 0.169, charred, 0, 'board')
  for (let i = 0; i < 5; i++) {
    const u = (i / 4 - 0.5) * (w - 0.51)
    front(u, level + 0.643, z + 1.398, 0.115, 1.22, 0.114, frame, 0, 'board')
    front(u, level - 0.783, z + 0.867, 0.138, 0.145, 1.94, wood, 0.18, 'board')
    front(u, level - 1.166, z + 0.68, 0.114, 0.117, 1.423, frame, -0.691, 'board')
    if (i === 0 || i === 4) {
      front(u, (level + h) * 0.5, z + 1.31, 0.148, h - level, 0.149, frame, 0, 'board')
      for (const y of [0.22, 0.684, 1.191]) front(u, level + y, z + 0.735, 0.092, 0.091, 1.434, wood, 0, 'board')
    }
  }
  for (const y of [0.22, 0.684, 1.191]) front(0, level + y, z + 1.415, w - 0.26, 0.088, 0.127, wood, 0, 'board')
  const count = Math.floor(w / 0.32)
  for (let i = 1; i < count; i++)
    front((i / count - 0.5) * (w - 0.51), level + 0.697, z + 1.4, 0.046, 0.967, 0.052, wood, 0, 'joinery')
  if (variant === 3) {
    blind(front, -w * 0.276, h - 0.33, z + 0.569, w * 0.308, upper * 0.758)
  } else {
    if (variant === 11) blind(front, -w * 0.342, h - 0.306, z + 0.51, w * 0.212, upper * 0.536)
    const rail = level + upper * 0.79
    front(0.52, rail, z + 1.065, w * 0.64, 0.049, 0.048, 0x857867, 0, 'fitting')
    for (const s of [-1, 1]) front(0.52 + s * w * 0.313, rail, z + 0.58, 0.052, 0.059, 1.2, 0x756857, 0, 'fitting')
    for (let i = 0; i < (variant === 1 ? 3 : 2); i++) {
      const u = 0.68 + (i - 1) * 1.13,
        drop = 1.28 + 0.17 * Math.sin(i + variant)
      front(
        u,
        rail - drop / 2,
        z + 1.071,
        0.85 + 0.092 * i,
        drop,
        0.73,
        (variant === 1 ? [0xd9cbb8, 0x8cabc3, 0xfaefdb] : [0x435d81, 0xd6c6b5])[i],
        0,
        'towel'
      )
      for (const s of [-1, 1]) front(u + s * 0.28, rail, z + 1.083, 0.049, 0.15, 0.058, 0x8e8d75, 0, 'fitting')
    }
  }
}

function dwelling(lot: Farm, walls: Wall[]) {
  const { width: w, depth: d, variant, kind } = lot
  const [front] = walls,
    z = d / 2
  const deck = kind === 'cottage'
  const flip = variant === 3 || variant === 10 ? -1 : 1
  const bottom = deck ? 0.619 : 0.451,
    h = deck ? 2.98 : 2.813
  const door = -flip * w * 0.231
  opening(front, deck ? 'paper' : 'entry', door, bottom, z, 0.446 * w, h)
  opening(front, variant === 10 ? 'curtain' : 'glass', -door, bottom, z, 0.446 * w, h)
  if (deck) {
    // The veranda sits up on stones. Gaps under its fascia reveal the
    // short piers, joists and light on the ground behind the outer row.
    for (let i = 0; i <= 6; i++) {
      const u = (i / 6 - 0.5) * (w - 0.55)
      front(u, 0.17, z + 1.34, 0.399, 0.48, 0.41, 0x918978)
      front(u, 0.401, z + 0.81, 0.179, 0.213, 1.585, frame, 0, 'board')
      if (i % 3 === 0) {
        front(u, 2.21, z + 1.34, 0.173, 3.74, 0.178, wood, 0, 'board')
        front(u, 3.608, z + 0.916, 0.118, 0.141, 1.225, frame, 0.685, 'board')
      }
    }
    for (let k = 0; k < 7; k++) front(0, 0.535, z + 0.13 + 0.221 * k, w - 0.31, 0.091, 0.213, 0xf8dbb5, 0, 'board')
    front(0, 0.466, z + 1.543, w - 0.27, 0.174, 0.084, wood, 0, 'board')
    front(0, 4.01, z + 1.346, w + 0.04, 0.221, 0.243, frame, 0, 'board')
    screen(front, door - flip * w * 0.136, 2.116, z + 0.363, w * 0.165, 3.134)
    if (variant !== 10) blind(front, w * 0.336, 3.975, z + 1.546, w * 0.221, variant === 13 ? 1.194 : 1.885)
  } else loft(lot, front)
  const step = doorOffset(lot)
  front(step, 0.148, z + (deck ? 1.914 : 0.702), 3.29, 0.373, 1.046, 0xb3a38e)
  front(step, 0.061, z + (deck ? 2.505 : 1.342), 3.49, 0.192, 0.542, 0x978978)
}

function granary(lot: Farm, front: Wall) {
  const z = lot.depth / 2
  front(0, 2.047, z + 0.109, 5.471, 3.632, 0.129, 0x231e19)
  for (const s of [-1, 1]) {
    slidingDoor(front, s * 1.35, 0.337, z + 0.235, 2.676, 3.4, 0xa69179)
    front(s * 2.849, 2.04, z + 0.114, 0.245, 3.74, 0.312, charred, 0, 'board')
    front(s * 2.64, 3.61, z + 0.82, 0.138, 0.152, 1.747, wood, -0.55, 'board')
  }
  front(0, 3.935, z + 0.28, 6.118, 0.191, 0.228, frame, 0, 'board')
  sheetRoof(front, 0, z, 4.41, 7.44, 1.91, 0.261, lot.variant)
  front(0, 0.169, z + 0.987, 5.729, 0.252, 2.22, 0x988b76)
  for (const s of [-1, 1]) {
    front(s * 2.83, lot.eave - 0.854, z + 0.041, 1.588, 0.783, 0.09, 0x25231e)
    screen(front, s * 2.83, lot.eave - 0.854, z + 0.16, 1.59, 0.861)
  }
  crate(front, -2.16, 0.295, z + 1.112, 0xedc191)
}

function yard(props: Props, lot: Farm, walls: Wall[]) {
  const { width: w, depth: d, variant, kind, yaw } = lot
  const terrain = props.cover.terrain
  const work = isWorkshop(lot)
  const [front, right] = walls
  const potX = variant === 3 || variant === 10 || variant === 4 || variant === 8 ? -1 : 1
  const v = d / 2 + (kind === 'cottage' ? 2.16 : 1.29)
  const pots = kind === 'granary' ? 2 : work ? 1 + (variant % 3) : 3 + (variant % 4)
  for (let i = 0; i < pots; i++) {
    const u = potX * (w / 2 - 0.56 - i * 0.861)
    const [x, z] = farmPoint(lot, u, v + 0.192 * Math.sin(variant + i * 3.7))
    const y = terrain.elevation(x, z)
    const r = 0.277 + 0.108 * Math.cos(variant + i * 4.827)
    props.place(
      'planter',
      x,
      y + r,
      z,
      2 * r,
      2 * r,
      2 * r,
      [0x9a543b, 0x505751, 0x385478, 0xc48557][(variant + i) % 4]
    )
    props.place('peg', x, y + 1.782 * r, z, r * 1.82, 0.064, r * 1.82, 0x31261a)
    const bloom = i === 1 && variant % 4 !== 2
    props.place(
      bloom ? 'hydrangea' : (i + variant) % 2 ? 'swordFern' : 'satsukiBuds',
      x,
      y + (bloom ? 3.09 : 1.79) * r,
      z,
      r * 4.39,
      r * 4.73,
      r * 4.23,
      0xfffcf6,
      i + variant
    )
    props.contact(x, z, r * 2.17, r * 2.03)
  }
  if (hasLeanTo(lot)) {
    const side = shedSide(lot)
    const [x, z] = farmPoint(lot, side * (w / 2 + 1.65), 0)
    terrain.clear(x, z, 2.21, d * 0.39, yaw, true)
    props.planting.reserve(x, z, d * 0.46)
    props.contact(x, z, 3.42, d * 0.63, yaw, 0.76)
    const u = side * (w / 2 - 0.93)
    if (work && variant !== 8) coil(front, u, 2.256, d / 2 + 0.498, 0.967, variant === 5 ? 0x506671 : 0xab905f)
  }
  if (!work && kind !== 'granary' && (!hasLeanTo(lot) || shedSide(lot) < 0)) {
    const [x, z] = farmPoint(lot, w / 2, -d * 0.329)
    const p = new V(x, ground(x, z), z)
    if (variant % 3 === 1) cylinders(props, p, yaw + Math.PI / 2, 1)
    else condenser(props, p, yaw + Math.PI / 2)
    const u = -d * 0.344
    right(u, 1.84, w / 2 + 0.18, 0.481, 0.737, 0.277, 0x867969, 0, 'casing')
    right(u, 1.91, w / 2 + 0.331, 0.451, 0.525, 1, 0xd1c9bc, 0, 'powerMeter')
    right(u, 2.94, w / 2 + 0.141, 0.05, 1.92, 0.051, 0x8e897b, 0, 'peg')
  }
  // A low edge of fieldstone below the sill. The access path runs
  // through the gap between the two patches of stone and moss.
  if (!work)
    for (let j = 0; j < 20; j++) {
      const t = j * 5.31 + variant * 3.48
      const u = (j / 19 - 0.5) * w
      if (Math.abs(u - doorOffset(lot)) < 2.1 || Math.cos(t) < -0.61) continue
      const [x, z] = farmPoint(lot, u, d / 2 + (kind === 'cottage' ? 1.81 : 0.41) + Math.sin(t) * 0.12)
      const y = terrain.elevation(x, z)
      const width = 0.68 + 0.219 * Math.cos(t * 3.26),
        h = 0.363 + 0.167 * Math.sin(t * 0.655)
      props.place('pebble', x, y + 0.067, z, width, h, 0.63 * width, 0xc5b69d, t)
      if (j % 3 === 0) props.place('swordFern', x, y + 0.027, z, width * 0.88, h * 1.36, width * 0.71, 0xd1daa2, t)
    }
  // Break the line of the plinth with clumps in the undisturbed bank.
  for (let i = -9; i <= 9; i++) {
    const [x, z] = farmPoint(lot, (i * w) / 18, -d / 2 - 1.16 - 0.58 * Math.cos(i * 1.116))
    if (inPaddy(x, z) || !terrain.canPlant(x, z, 0.43) || nearby(x, z).d < 8) continue
    const size = 1.39 + 0.73 * Math.sin(i * 1.82 + variant)
    props.place(
      i % 3 ? 'scrub' : 'woodFern',
      x,
      terrain.elevation(x, z) + size * 0.31,
      z,
      size * 1.53,
      size,
      size * 1.43,
      0xcdd8ad,
      i
    )
    castShade(x, z, size * 0.88, 0.63)
  }
}

// Where a terrace cuts across the approach, bed the treads into the
// actual land triangles. The flatter parts of the lane remain bare soil.
function steps(props: Props, { samples, radius }: (typeof approaches)[number]) {
  const { terrain } = props.cover
  for (const [i, [x, z]] of samples.entries()) {
    terrain.clear(x, z, radius * 0.88, radius * 0.88)
    props.planting.reserve(x, z, radius + 0.27)
    if (!i) continue
    const [a, b] = samples[i - 1]
    const run = Math.hypot(x - a, z - b)
    const rise = Math.abs(terrain.elevation(x, z) - terrain.elevation(a, b))
    if (rise < 0.39 * run || run < 0.1) continue
    const yaw = Math.atan2(x - a, z - b)
    const count = Math.ceil(rise / 0.268)
    for (let j = 0; j < count; j++) {
      const t = (j + 0.5) / count
      const u = a + (x - a) * t,
        v = b + (z - b) * t
      const y = terrain.elevation(u, v)
      const phase = 3.12 * x + z + 4.74 * j
      const width = radius * 1.25 + 0.083 * Math.cos(phase)
      const h = 0.63
      props.place(
        'fitting',
        u,
        y + 0.041 + rise / (2 * count) - h / 2,
        v,
        width,
        h,
        run / count + 0.043,
        j % 2 === 0 ? 0xb9ac98 : 0xafa492,
        yaw + 0.018 * Math.sin(phase)
      )
      if (j !== 0) continue
      const sign = i % 2 === 0 ? 1 : -1
      const px = u + sign * width * 0.53 * Math.cos(yaw),
        pz = v - sign * width * 0.53 * Math.sin(yaw)
      props.place('pebble', px, terrain.elevation(px, pz) + 0.046, pz, 0.492, 0.385, 0.651, 0xb7af97, phase)
    }
  }
}

export function farmHouses(props: Props) {
  for (const path of approaches) steps(props, path)
  for (const lot of farms) {
    // Retain the former roof and wall draws in the shared scenery seed.
    random()
    random()
    const { x, z, level, yaw, width: w, depth: d, variant } = lot
    const walls = Array.from({ length: 4 }, (_, i) => elevation(props, x, level, z, yaw + (i * Math.PI) / 2, lot))
    const [a, b] = farmPoint(lot, 0, 1.32)
    props.cover.terrain.clear(a, b, w / 2 + 0.61, d / 2 + 1.99, yaw, true)
    props.planting.reserve(x, z, Math.hypot(w / 2, d / 2) + 2.02)
    castShade(x, z, Math.hypot(w, d) * 0.78, 0.82)
    props.contact(x, z, w * 0.782, d * 0.916, yaw, 0.92)
    wallsOf(lot, walls)
    const { peak, slope } = farmRoof(lot, walls)
    if (hasLeanTo(lot)) leanTo(props, lot, walls)
    if (isWorkshop(lot)) workBay(props, lot, walls)
    else if (lot.kind === 'granary') granary(lot, walls[0])
    else {
      dwelling(lot, walls)
      if (variant === 1 || variant === 11 || variant === 13) {
        const [u, v] = farmPoint(lot, w * 0.24, 0)
        aerial(props, new V(u, level + peak + (lot.tile ? 0.68 : 0.173), v), 0.95, yaw, d / 2, slope)
      }
    }
    yard(props, lot, walls)
  }
}
